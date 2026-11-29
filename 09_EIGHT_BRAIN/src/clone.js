// Clone AI：本人の発言（speakerType === 'self'）だけから
//   教育観(belief)・判断基準(criterion)・実践(practice)・発信の特徴(style)・価値観の変化(change)
// を抽出する。すべての抽出結果は根拠となる発言ID（録音ID・日時つき）を持つ。
// 既定はオフラインで動く規則ベースのエンジン。LLM（Claude）エンジンは llm.js で差し替え可能。

export const CATEGORIES = {
  belief: '教育観',
  criterion: '判断基準',
  practice: '実践',
  style: '発信の特徴',
  change: '価値観の変化',
};

/** 話題タグ（検索・矛盾検出・偏り検出に使う） */
export const TOPICS = {
  homework: ['宿題', '家庭学習'],
  assessment: ['評価', 'テスト', '点数', '振り返り', 'ルーブリック'],
  dialogue: ['対話', '話し合', 'ペア', 'グループ', '発表', '聴き合'],
  ict: ['ICT', 'タブレット', '端末', 'AI', '生成AI', 'オンライン', 'デジタル'],
  classroom: ['学級', 'クラス', '学級開き', '学級経営', '居場所', '安心'],
  math: ['算数', '数学', '関数', '比例', '一次関数', 'グラフ', '式', '図形', 'データ'],
  boardwork: ['板書', 'ノート', '黒板'],
  parents: ['保護者', '家庭', '面談', '懇談'],
  questioning: ['発問', '問い', '問いかけ', '質問'],
  mistakes: ['間違', '誤答', 'つまず', '失敗'],
  communication: ['話し方', '伝え', '発信', '配信', '言葉'],
};

const CUES = {
  change: /(以前は|昔は|前は|最初の頃は|今は|今では|変わ(った|りました)|考えが変|ようになりました|ようにしています.*以前|やめました)/,
  criterion: /(ときは|時は|場合は|なら(、|ば)|かどうか|基準|判断|迷ったら|まず.{0,12}(見|確認)|したら.{0,10}(する|します))/,
  belief: /(大切|大事|べき|と思(う|います|っています)|信じ|目指|願い|本質|子ども(は|たち)は)/,
  practice: /(しています|やっています|取り入れ|させています|毎(朝|時間|回|日)|授業で|実践|使っています|続けています|ています。?$)/,
};

export function topicsOf(text) {
  return Object.entries(TOPICS)
    .filter(([, words]) => words.some((w) => text.includes(w)))
    .map(([k]) => k);
}

/** 否定・反対の向き（矛盾検出用）。+1 推進 / -1 抑制 / 0 不明 */
export function polarityOf(text) {
  if (/(べきではない|しない(ように|方が)|やめ(た|ました)|出しすぎない|しすぎない|控え|減らし|必要はない|ではありません|ないようにしています)/.test(text)) return -1;
  if (/(べき|大切|大事|必ず|毎日|増や|続け|しています|します)/.test(text)) return 1;
  return 0;
}

function sentences(text) {
  return String(text)
    .split(/(?<=[。！？!?])\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);
}

/**
 * @param {Array} utterances 本人の発言（隔離・却下を除く）
 * @returns {Array} insights（未承認 pending の状態で返す）
 */
export function extractInsightsLocal(utterances) {
  const self = utterances.filter((u) => u.speakerType === 'self' && u.status !== 'quarantined' && u.approval !== 'rejected');
  const insights = [];
  for (const u of self) {
    for (const s of sentences(u.text)) {
      // 1文につき最も具体的な分類を1つだけ付ける（変化 > 判断基準 > 教育観 > 実践）
      const cat = ['change', 'criterion', 'belief', 'practice'].find((c) => CUES[c].test(s));
      if (!cat) continue;
      insights.push({
        category: cat,
        statement: s,
        topics: topicsOf(s),
        polarity: polarityOf(s),
        evidence: [u.id],
        schoolLevel: u.schoolLevel,
        recordedAt: u.recordedAt,
        origin: 'clone_ai_local',
      });
    }
  }
  const style = extractStyle(self);
  if (style) insights.push(style);
  return insights;
}

/** 発信の特徴：文の長さ・問いかけ・よく使う言い回し・比喩・一人称 */
export function extractStyle(selfUtterances) {
  if (selfUtterances.length === 0) return null;
  const all = selfUtterances.map((u) => u.text);
  const sents = all.flatMap(sentences);
  const avgLen = Math.round(sents.reduce((a, s) => a + s.length, 0) / Math.max(1, sents.length));
  const questions = sents.filter((s) => /[？?]$|でしょうか|ませんか/.test(s)).length;
  const metaphors = sents.filter((s) => /のように|みたいな|例えると|たとえば/.test(s)).length;
  const phraseCount = {};
  for (const s of sents) {
    for (const p of ['子どもたち', '一緒に', 'まず', '大切', '問い', '楽しい', 'なぜ', '自分の言葉']) {
      if (s.includes(p)) phraseCount[p] = (phraseCount[p] || 0) + 1;
    }
  }
  const top = Object.entries(phraseCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([p, n]) => `「${p}」${n}回`);
  const parts = [`1文の平均は約${avgLen}字`];
  if (questions) parts.push(`問いかけの文が${questions}文`);
  if (metaphors) parts.push(`例え・具体例の導入が${metaphors}文`);
  if (top.length) parts.push(`よく使う言葉：${top.join('、')}`);
  return {
    category: 'style',
    statement: `話し方の傾向（${sents.length}文から集計）：${parts.join('／')}`,
    topics: ['communication'],
    polarity: 0,
    evidence: selfUtterances.map((u) => u.id),
    schoolLevel: 'common',
    recordedAt: selfUtterances.map((u) => u.recordedAt).sort().at(-1),
    origin: 'clone_ai_local',
  };
}

/** LLMエンジン用のシステムプロンプト（llm.js から使用） */
export const CLONE_SYSTEM_PROMPT = `あなたは「Clone AI」です。教師本人の録音の文字起こしから、本人の
教育観・判断基準・実践・発信の特徴・価値観の変化を抽出します。
厳守事項:
- speakerType が "self" の発言だけを根拠にする。他者の発言を本人の考えとして扱わない。
- 抽出した各項目に、根拠となる発言ID（evidence）を必ず付ける。根拠のない一般論や推測を書かない。
- statement は本人の言葉に近い形で短く書く。誇張しない（「いつも」「必ず」を付け足さない）。
- 価値観の変化は、日時の異なる発言を比べて根拠がある場合だけ書く。
- 学校機密・児童生徒の個人情報に当たる内容は抽出しない。`;

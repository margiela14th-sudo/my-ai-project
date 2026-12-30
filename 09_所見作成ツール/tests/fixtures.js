// 架空のデータだけを使うテスト用の記録
const C = require('../src/core.js'), dict = require('../src/dict.json');
const R = (cat, term, o) => Object.assign(C.newRec(cat, term), { card: true }, o);
const samples = [
  R('study', '3学期', { name: '数学', theme: '一次関数', ep: '解き方を友達に説明した' }), R('study', '3学期', { name: '国語', ep: '登場人物の気持ちを読み取り、ノートにまとめました' }), R('study', '1学期', { name: '理科', ep: '実験の手順を自分で考えた。' }), R('study', '3学期', { ep: '朝の時間に計算練習を続けた' }), R('study', '3学期', { name: '英語', kws: ['粘り強さ'] }), R('study', '3学期', { kws: ['発表'] }),
  R('behav', '年間', { kws: ['責任感'], ep: '清掃の時間に、棚の裏まで拭いた' }), R('person', '3学期', { kws: ['思いやり'], ep: '困っている友達に声を掛けた' }), R('person', '3学期', { kws: ['協調性'] }),
  R('tokkatsu', '年間', { kws: ['学級委員'], ep: '話合いの進行を担当した' }), R('tokkatsu', '年間', { kws: ['学級委員'] }), R('tokkatsu', '2学期', { kws: ['専門委員会'], name: '図書委員会', role: '委員長' }), R('tokkatsu', '2学期', { kws: ['専門委員会'], name: '図書委員会', role: '委員長', ep: '新しい本の紹介を書いた' }), R('tokkatsu', '2学期', { kws: ['文化祭'], role: '照明係', ep: '本番の操作を行った' }), R('tokkatsu', '2学期', { kws: ['体育祭・運動会'], ep: '応援の旗を作った' }), R('tokkatsu', '2学期', { kws: ['学級活動'], theme: '学級目標づくり', ep: '全員の意見を黒板に書いた' }), R('tokkatsu', '2学期', { kws: ['係活動'], name: '黒板係' }), R('tokkatsu', '2学期', { kws: ['合唱'] }),
  R('club', '年間', { name: 'サッカー部', role: '副部長', ep: '練習の準備を続けた' }), R('club', '2学期', { name: 'サッカー部', theme: '市新人大会', result: '第3位' }), R('club', '2学期', { name: '吹奏楽部', role: '部長' }), R('club', '年間', { name: '美術部' }), R('club', '年間', { name: '陸上競技部', theme: '県大会' }),
  R('award', '2学期', { kws: ['資格・検定'], theme: '漢字検定', result: '3級', date: '令和8年10月', ok: true }), R('award', '2学期', { kws: ['表彰'], theme: '読書感想文コンクール', result: '優秀賞', ok: true }), R('award', '2学期', { kws: ['大会'], theme: '市陸上大会', result: '優勝', ok: true }), R('award', '2学期', { kws: ['表彰'], theme: '善行賞', ok: false }),
  R('sogo', '2学期', { theme: '地域の防災', ep: '避難所の場所を調べた' }), R('career', '2学期', { kws: ['職場体験'], name: '保育園', ep: '園児に絵本を読み聞かせた' }), R('career', '年間', { kws: ['進路学習'], theme: '高校調べ', ep: '三つの学校の特色を比べた' }),
  R('sped', '年間', { kws: ['支援方法と本人の変容'], theme: '手順カードの提示', ep: '一人で身支度を終えた' }), R('sped', '年間', { kws: ['個別の目標'], theme: '時間を見て行動する', ep: '自分から次の活動の準備をした' }), R('sped', '年間', { kws: ['自立活動'], theme: 'コミュニケーション', ep: '困ったときに先生に伝えた' }), R('sped', '年間', { kws: ['効果のあった配慮'], theme: '座席の配置', card: false }), R('sped', '年間', { kws: ['交流及び共同学習'], name: '2年1組', ep: '音楽の合奏に参加した' }),
  R('growth', '3学期', { name: '1学期', theme: '発表をためらっていた', ep: '自分から手を挙げて発表した' }), R('result', '年間', { ep: '1年間、花の水やりを続けた' })
];
module.exports = { C, dict, R, samples };
if (require.main === module) {
  // Excel版との照合用：1人1記録で文を作り、期待値を書き出す
  const e = C.Engine(dict), out = [];
  for (const school of ['中', '小']) samples.forEach((r, i) => {
    const cls = C.defaultClass({ school }); Object.assign(cls.set, { cardMode: 3, recMode: 2, cardLimit: 9999, recLimit: 9999 });
    const row = [1, '', r.term, C.C[r.cat], r.kws.join('／'), r.name, r.theme, r.role, r.ep, r.result, r.date, r.card ? '○' : '', '○', '', r.ok ? '○' : ''], T = { card: [], rec: [] };
    for (const no of [1, 2, 3, 4, 5, 6]) { const s = C.newStudent(no, 'x'); if (r.cat === 'behav') s.behav[r.kws[0]] = { on: true, ep: r.ep, term: r.term }; else s.recs = [r]; for (const k of ['card', 'rec']) for (const v of [0, 1]) T[k].push(e.generate(s, cls, k, v).text); }
    out.push({ school, row, card: [...new Set(T.card)], rec: [...new Set(T.rec)] });
  });
  console.log(JSON.stringify(out));
}

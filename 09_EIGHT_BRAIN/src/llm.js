// Claude を使う Clone AI / AI提案 エンジン（任意）。
// 使うには: npm install @anthropic-ai/sdk、ANTHROPIC_API_KEY を設定し、EIGHT_BRAIN_ENGINE=claude で起動する。
// 外部AIに渡すのは「本人・隔離なし・個人情報を伏せ字にした」発言だけ（brain.analyze が絞り込んでから呼ぶ）。
// 戻り値の根拠IDは brain 側で実在の本人発言かを再確認し、作り話の根拠は捨てる。

import { CLONE_SYSTEM_PROMPT, topicsOf, polarityOf } from './clone.js';

const MODEL = process.env.EIGHT_BRAIN_MODEL || 'claude-opus-5-5';

const INSIGHT_SCHEMA = {
  type: 'object',
  properties: {
    insights: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: ['belief', 'criterion', 'practice', 'change'] },
          statement: { type: 'string' },
          evidence: { type: 'array', items: { type: 'string' } },
        },
        required: ['category', 'statement', 'evidence'],
        additionalProperties: false,
      },
    },
  },
  required: ['insights'],
  additionalProperties: false,
};

export async function createClaudeEngine() {
  let Anthropic;
  try {
    ({ default: Anthropic } = await import('@anthropic-ai/sdk'));
  } catch {
    throw new Error('@anthropic-ai/sdk が見つかりません。npm install @anthropic-ai/sdk を実行してください');
  }
  const client = new Anthropic();

  async function call({ system, user, schema, effort = 'medium', maxTokens = 16000 }) {
    const params = {
      model: MODEL,
      max_tokens: maxTokens,
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { effort, ...(schema ? { format: { type: 'json_schema', schema } } : {}) },
      // 安全分類で断られたときは、サーバー側で既定のフォールバックモデルに切り替える
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    };
    let res;
    try {
      res = await client.beta.messages.create(params);
    } catch (err) {
      if (err instanceof Anthropic.RateLimitError) throw new Error('Claude API の利用上限に達しました。時間をおいて再実行してください');
      if (err instanceof Anthropic.AuthenticationError) throw new Error('Claude API の認証に失敗しました（ANTHROPIC_API_KEY を確認）');
      if (err instanceof Anthropic.APIError) throw new Error(`Claude API エラー ${err.status}: ${err.message}`);
      throw err;
    }
    if (res.stop_reason === 'refusal') throw new Error('Claude が応答を控えました（refusal）');
    if (res.stop_reason === 'max_tokens') throw new Error('出力が上限で切れました');
    return res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  }

  return {
    name: `claude:${MODEL}`,

    async extractInsights(utterances) {
      if (utterances.length === 0) return [];
      const lines = utterances.map((u) => JSON.stringify({ id: u.id, recordedAt: u.recordedAt, schoolLevel: u.schoolLevel, text: u.text }));
      const text = await call({
        system: CLONE_SYSTEM_PROMPT,
        user: `次は教師本人(self)の発言です（1行1件、JSON）。教育観(belief)・判断基準(criterion)・実践(practice)・価値観の変化(change)を抽出してください。\n${lines.join('\n')}`,
        schema: INSIGHT_SCHEMA,
        effort: 'high',
      });
      const parsed = JSON.parse(text);
      const byId = new Map(utterances.map((u) => [u.id, u]));
      return parsed.insights.map((i) => {
        const ev = i.evidence.map((id) => byId.get(id)).filter(Boolean);
        return {
          ...i,
          topics: topicsOf(i.statement),
          polarity: polarityOf(i.statement),
          schoolLevel: ev.length && ev.every((u) => u.schoolLevel === ev[0].schoolLevel) ? ev[0].schoolLevel : 'common',
          recordedAt: ev.map((u) => u.recordedAt).sort().at(-1) || null,
          origin: `clone_ai_${MODEL}`,
        };
      });
    },

    async suggest({ question, modeLabel, learner, selfPractice, external }) {
      return call({
        system: `あなたは0→1LAB「オンライン副担任」のAI提案係です。${modeLabel}の先生に向けて、${learner}を対象にした短い提案（200字以内）を書きます。
- 「本人の実践」は先生本人が承認した発言です。言い換えて本人の考えとして書かない。新しい本人の発言を作らない。
- 「外部資料」に無い内容を出典として書かない。
- 実証されていない効果（成績が上がる等）を断定しない。`,
        user: JSON.stringify({ question, selfPractice: selfPractice.map((s) => s.statement), external: external.map((e) => ({ title: e.title, excerpt: e.excerpt })) }),
        effort: 'low',
        maxTokens: 2000,
      });
    },
  };
}

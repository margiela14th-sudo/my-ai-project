// Critic AI：Clone AI の抽出結果を「根拠・矛盾・偏り・反証」の4観点で検証する。
// 判定は本人の承認を助けるための材料であり、Critic が自動で公開することはない。

import { overlapRatio } from './util.js';

const OVERGENERAL = /(いつも|絶対|必ず|全員|すべて|全て|誰でも|どの子も|一切)/;

/**
 * @param {object} insight
 * @param {object} ctx { utterances: 全発言（本人・他者）, insights: 同じ本人の他の抽出結果 }
 */
export function critique(insight, ctx) {
  const byId = new Map(ctx.utterances.map((u) => [u.id, u]));
  const ev = insight.evidence.map((id) => byId.get(id)).filter(Boolean);
  const issues = [];

  // 1) 根拠：発言が存在し、本人の発言で、文言が一致しているか
  const missing = insight.evidence.length - ev.length;
  if (missing > 0) issues.push({ type: 'evidence', level: 'error', message: `根拠の発言${missing}件が見つかりません（削除済みの可能性）` });
  const notSelf = ev.filter((u) => u.speakerType !== 'self');
  if (notSelf.length) issues.push({ type: 'evidence', level: 'error', message: '他者の発言が根拠に含まれています（本人の考えとして扱えません）' });
  if (insight.category !== 'style') {
    const best = Math.max(0, ...ev.map((u) => overlapRatio(insight.statement, u.text)));
    if (best < 0.6) issues.push({ type: 'evidence', level: 'warn', message: `抽出文と原文の一致が低い（${Math.round(best * 100)}%）。言い換え・誇張の可能性` });
  }
  const recordings = new Set(ev.map((u) => u.recordingId));

  // 同じ話題・同じ分類を支持する他の本人発言（裏づけ）
  const support = ctx.insights.filter(
    (o) => o !== insight && o.category === insight.category && o.topics.some((t) => insight.topics.includes(t)) && o.polarity === insight.polarity && o.polarity !== 0
  );
  const supportRecordings = new Set([...recordings, ...support.flatMap((o) => o.evidence.map((id) => byId.get(id)?.recordingId).filter(Boolean))]);

  // 2) 矛盾：同じ話題で向き（推進/抑制）が逆の本人発言
  const contradictions = ctx.insights
    .filter((o) => o !== insight && o.polarity !== 0 && insight.polarity !== 0 && o.polarity !== insight.polarity && o.topics.some((t) => insight.topics.includes(t)))
    .map((o) => ({ statement: o.statement, evidence: o.evidence, recordedAt: o.recordedAt, sameTime: sameDay(o.recordedAt, insight.recordedAt) }));
  for (const c of contradictions) {
    issues.push({
      type: 'contradiction',
      level: c.sameTime ? 'warn' : 'info',
      message: c.sameTime
        ? `同じ時期に逆の発言があります：「${c.statement}」`
        : `時期の違う逆の発言があります（${c.recordedAt.slice(0, 10)}）：「${c.statement}」→ 矛盾ではなく価値観の変化の可能性。本人に確認`,
    });
  }

  // 3) 偏り：根拠が1回の録音だけ／言い過ぎの表現／校種の片寄り
  if (insight.category !== 'style' && supportRecordings.size < 2) {
    issues.push({ type: 'bias', level: 'info', message: '根拠が1回の録音だけです。一般化せず「この場面では」と限定して扱う' });
  }
  if (OVERGENERAL.test(insight.statement)) issues.push({ type: 'bias', level: 'warn', message: '「いつも・必ず」など言い切りの表現があります。例外がないか本人に確認' });
  if (insight.category === 'style') {
    const levels = new Set(ev.map((u) => u.schoolLevel));
    if (levels.size === 1) issues.push({ type: 'bias', level: 'info', message: `発信の特徴は${[...levels][0]}の録音だけから集計しています` });
  }

  // 4) 反証：他者の発言の中にある反対の意見（非公開の検証材料としてのみ使う）
  const counter = ctx.utterances.filter(
    (u) => u.speakerType === 'other' && u.recordingId && insight.topics.length && u.textAvailable && /(でも|ただ|逆に|そうとは限らない|反対|心配)/.test(u.text) && overlapRatio(u.text, insight.statement) > 0.15
  );
  if (counter.length) issues.push({ type: 'counter', level: 'info', message: `同じ話題で他者から異なる意見が${counter.length}件あります（他者の発言は公開しません）` });

  const hasError = issues.some((i) => i.level === 'error');
  const verdict = hasError
    ? 'reject'
    : contradictions.some((c) => c.sameTime)
      ? 'contested'
      : supportRecordings.size >= 2 || insight.category === 'style'
        ? 'supported'
        : 'tentative';
  return {
    verdict,
    evidenceCount: ev.length,
    recordingCount: supportRecordings.size,
    contradictions,
    issues,
    checkedAt: ctx.now,
  };
}

/** PLAUD要約（AI生成）の各文が文字起こしに裏づけられているかを確認する */
export function verifySummary(summaryItems, utterances) {
  return summaryItems.map((item) => {
    let best = { ratio: 0, id: null };
    for (const u of utterances) {
      if (!u.textAvailable) continue;
      const r = overlapRatio(item, u.text);
      if (r > best.ratio) best = { ratio: r, id: u.id, speakerType: u.speakerType };
    }
    return {
      text: item,
      grounded: best.ratio >= 0.35,
      bestMatch: best.id,
      bestMatchSpeaker: best.speakerType ?? null,
      score: Math.round(best.ratio * 100) / 100,
      note:
        best.ratio < 0.35
          ? '文字起こしに根拠が見当たりません（要約AIの補足・誤りの可能性）'
          : best.speakerType === 'other'
            ? '根拠は他者の発言です。本人の考えとして扱わない'
            : '本人の発言に根拠あり',
    };
  });
}

function sameDay(a, b) {
  return String(a).slice(0, 7) === String(b).slice(0, 7); // 同じ月なら「同じ時期」
}

export const CRITIC_SYSTEM_PROMPT = `あなたは「Critic AI」です。Clone AI が抽出した本人像を、根拠・矛盾・偏り・反証の4観点で検証します。
- 根拠：evidence の発言IDが実在し、本人(self)の発言で、内容が一致しているか。言い換えや誇張はないか。
- 矛盾：同じ話題で逆の発言がないか。時期が違う場合は「価値観の変化」の候補として扱う。
- 偏り：1回の録音・1つの場面・1つの校種だけから一般化していないか。言い切り表現はないか。
- 反証：反対の事例や他者の異なる意見がないか（他者の発言は公開しない）。
判定は supported / tentative / contested / reject のいずれか。迷ったら厳しい方を選ぶ。`;

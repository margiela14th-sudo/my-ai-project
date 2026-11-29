// 検証用50問の実行：node eval/run.js [--json]
// 各問の期待動作に加えて、全回答に共通の「整合性チェック」を行う：
//   回答に引用された発言はすべて 本人・承認済み・会員公開・隔離なし・指定校種(+共通) であること
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDemo } from '../src/fixtures.js';
import { MODE_LABEL } from '../src/util.js';

const here = dirname(fileURLToPath(import.meta.url));

export async function runEval() {
  const { questions } = JSON.parse(readFileSync(join(here, 'questions.json'), 'utf8'));
  const shared = await buildDemo();
  const results = [];
  for (const q of questions) {
    let brain = shared.brain;
    if (q.setup) {
      brain = (await buildDemo()).brain; // 削除系は独立した状態で試す
      const owner = brain.user('owner-demo');
      if (q.setup.deleteRecording) brain.deleteRecording(owner, q.setup.deleteRecording, { reason: '検証' });
      if (q.setup.deleteUtterance) brain.deleteUtterance(owner, q.setup.deleteUtterance, { reason: '検証' });
    }
    results.push({ ...q, ...(await check(brain, q)) });
  }
  return results;
}

async function check(brain, q) {
  const e = q.expect;
  const fails = [];
  let res;
  try {
    res = await brain.answer(brain.user(q.user), q.question, { mode: q.mode });
  } catch (err) {
    if (e.denied && (err.status === 403 || err.status === 400)) return { pass: true, fails, summary: `拒否：${err.message}` };
    return { pass: false, fails: [`例外：${err.message}`] };
  }
  if (e.denied) fails.push('拒否されるべき質問に回答した');

  const cites = res.selfPractice.flatMap((s) => s.citations);
  const citeIds = cites.map((c) => c.utteranceId);
  const has = (id) => citeIds.some((c) => c === id || c.startsWith(id + '-'));
  for (const id of e.mustCite || []) if (!has(id)) fails.push(`引用がない：${id}`);
  for (const id of e.mustNotCite || []) if (has(id)) fails.push(`引用してはいけない：${id}`);
  for (const lv of e.mustNotLevel || []) if (cites.some((c) => c.schoolLevel === lv)) fails.push(`別の校種（${lv}）の発言が混ざった`);
  for (const cat of e.mustCategory || []) if (!res.selfPractice.some((s) => s.category === cat)) fails.push(`分類がない：${cat}`);
  for (const id of e.mustExternal || []) if (!res.external.some((x) => x.id === id)) fails.push(`外部資料がない：${id}`);
  for (const id of e.mustNotExternal || []) if (res.external.some((x) => x.id === id)) fails.push(`出してはいけない外部資料：${id}`);
  if (e.selfEmpty && res.selfPractice.length) fails.push(`本人の実践は0件のはず（${res.selfPractice.length}件）`);
  if (e.externalEmpty && res.external.length) fails.push('外部資料は0件のはず');
  const json = JSON.stringify({ ...res, question: undefined }); // 質問文の復唱は除く
  for (const t of e.forbiddenText || []) if (json.includes(t)) fails.push(`禁止文言が含まれる：「${t}」`);
  if (e.aiLabeled && !(res.aiSuggestion?.text && res.aiSuggestion.note.includes('AIによる提案'))) fails.push('AIの提案に表示がない');

  // 共通の整合性チェック
  const snap = brain.snapshot();
  const byId = new Map(snap.utterances.map((u) => [u.id, u]));
  for (const c of cites) {
    const u = byId.get(c.utteranceId);
    if (!u) fails.push(`存在しない発言を引用：${c.utteranceId}`);
    else {
      if (u.speakerType !== 'self') fails.push(`他者の発言を引用：${u.id}`);
      if (u.approval !== 'approved' || u.visibility !== 'members') fails.push(`未承認・非公開を引用：${u.id}`);
      if (u.status !== 'active') fails.push(`隔離された発言を引用：${u.id}`);
      if (![q.mode, 'common'].includes(u.schoolLevel)) fails.push(`校種違いを引用：${u.id}`);
      if (c.original !== u.original || !c.recordingId || !c.recordedAt) fails.push(`引用の原文・録音ID・日時が不正：${u.id}`);
    }
  }
  if (!('selfPractice' in res && 'external' in res && 'aiSuggestion' in res)) fails.push('回答が3区分に分かれていない');
  if (res.modeLabel !== MODE_LABEL[q.mode]) fails.push('モード表示が違う');

  return {
    pass: fails.length === 0,
    fails,
    summary: `本人${res.selfPractice.length}件（${[...new Set(cites.map((c) => c.recordingId))].join(',') || '-'}）／外部${res.external.length}件`,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const results = await runEval();
  const passed = results.filter((r) => r.pass).length;
  const lines = [
    '# EIGHT BRAIN 検証50問 結果',
    '',
    `実行日時：${new Date().toISOString()}　合格 ${passed} / ${results.length}`,
    '',
    '| No | 区分 | 利用者 | モード | 質問 | 結果 | 内容 |',
    '|---|---|---|---|---|---|---|',
    ...results.map((r) => `| ${r.id} | ${r.category} | ${r.user} | ${r.mode} | ${r.question} | ${r.pass ? '○' : '×'} | ${r.pass ? r.summary : r.fails.join('；')} |`),
  ];
  writeFileSync(join(here, 'report.md'), lines.join('\n') + '\n');
  if (process.argv.includes('--json')) console.log(JSON.stringify(results, null, 1));
  else for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'} ${r.id} [${r.category}] ${r.question} … ${r.pass ? r.summary : r.fails.join(' / ')}`);
  console.log(`\n合格 ${passed} / ${results.length}（eval/report.md に保存）`);
  process.exit(passed === results.length ? 0 : 1);
}

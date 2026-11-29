// 端末だけで MVP の流れを確かめるデモ：npm run demo
// 録音取込 → 分析（Clone AI）→ 検証（Critic AI）→ 本人承認 → 知識検索 → 回答
import { createBrain, readRecording, SAFE_RECORDINGS, APPROVAL_PLAN } from '../src/fixtures.js';
import { CATEGORIES } from '../src/clone.js';

const line = (t = '') => console.log(t);
const brain = createBrain();
const owner = brain.user('owner-demo');

line('■ 1. 録音取込（PLAUD 公式エクスポート形式・架空のテストデータ）');
for (const id of SAFE_RECORDINGS) {
  const r = brain.ingestPlaudExport(owner, readRecording(id));
  line(`  ${id}: 発言${r.utterances}件（本人${r.self}／他者${r.other}）隔離${r.quarantined.length}件 伏せ字${r.redacted.length}件`);
  for (const s of r.summaryCheck.filter((x) => !x.grounded || x.bestMatchSpeaker !== 'self')) line(`     要約の注意：「${s.text}」→ ${s.note}`);
}
try {
  brain.ingestPlaudExport(owner, readRecording('PLAUD-TEST-9001'));
} catch (e) {
  line(`  PLAUD-TEST-9001: 取込拒否 → ${e.message}`);
}

line('\n■ 2. 本人が発言を確認・承認');
let n = 0;
for (const u of brain.review(owner).utterances) {
  if (u.speakerType !== 'self' || u.status !== 'active' || APPROVAL_PLAN.pending.includes(u.id)) continue;
  brain.approve(owner, { kind: 'utterance', id: u.id, decision: APPROVAL_PLAN.reject.includes(u.id) ? 'rejected' : 'approved' });
  n++;
}
line(`  ${n}件を判断（却下 ${APPROVAL_PLAN.reject.join(',')}／保留 ${APPROVAL_PLAN.pending.join(',')}）`);

line('\n■ 3. 分析（Clone AI）と検証（Critic AI）');
await brain.analyze(owner);
for (const i of brain.review(owner).insights) {
  line(`  [${CATEGORIES[i.category]}] ${i.statement.slice(0, 50)}  … Critic: ${i.critic.verdict}`);
  for (const x of i.critic.issues.filter((x) => x.level !== 'info' || x.type === 'contradiction')) line(`      - ${x.message}`);
}

line('\n■ 4. 本人が抽出結果を承認');
let ok = 0;
for (const i of brain.review(owner).insights) {
  try {
    brain.approve(owner, { kind: 'insight', id: i.id, decision: 'approved', acknowledge: true });
    ok++;
  } catch (e) {
    line(`  承認できない：${i.statement.slice(0, 30)} → ${e.message.slice(0, 40)}`);
  }
}
line(`  承認 ${ok}件`);

line('\n■ 5. 会員の質問（校種モードの切り替え）');
for (const [uid, mode, q] of [
  ['member-es', 'elementary', '宿題についてどう考えていますか'],
  ['member-jh', 'junior_high', '宿題についてどう考えていますか'],
  ['member-jh', 'junior_high', '一次関数の導入はどうしていますか'],
  ['member-es', 'elementary', '運動会の練習はどうしていますか'],
  ['member-es', 'junior_high', '一次関数の導入はどうしていますか'],
]) {
  line(`\n  Q（${uid}／${mode}）${q}`);
  try {
    const a = await brain.answer(brain.user(uid), q, { mode });
    line(`   【本人の実践】${a.selfPractice.length ? '' : a.selfPracticeNote}`);
    for (const s of a.selfPractice) line(`     ・${s.category ? `[${s.category}] ` : ''}${s.statement}\n       （録音ID ${s.citations[0].recordingId}・${s.citations[0].recordedAt}）`);
    line(`   【外部資料】${a.external.map((e) => `『${e.title}』${e.year} ${e.url}`).join(' / ') || 'なし'}`);
    line(`   【AIの提案】${a.aiSuggestion.text}`);
  } catch (e) {
    line(`   → 拒否：${e.message}`);
  }
}

line('\n■ 6. 削除（PLAUD-TEST-0003 を削除）');
const d = brain.deleteRecording(owner, 'PLAUD-TEST-0003', { reason: 'デモ' });
line(`  発言${d.deletedUtterances}件を削除、抽出結果 削除${d.removed}件／承認やり直し${d.reset}件`);
const after = await brain.answer(brain.user('member-jh'), '一次関数の導入はどうしていますか', { mode: 'junior_high' });
line(`  削除後の検索：本人の実践 ${after.selfPractice.length}件`);

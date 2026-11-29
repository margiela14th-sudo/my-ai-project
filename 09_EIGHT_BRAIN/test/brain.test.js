import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBrain, buildDemo, readRecording } from '../src/fixtures.js';
import { parseTranscript, parseSummary, PlaudDeveloperPlatformAdapter } from '../src/ingest/plaud.js';
import { critique } from '../src/critic.js';
import { scanConfidential, redactPII } from '../src/guard.js';
import { EightBrain } from '../src/brain.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

// ---------- 取り込み ----------
test('PLAUDエクスポートの3書式（TXT見出し型・行内型・SRT）を読める', () => {
  const a = parseTranscript('00:00:05 Speaker 1\nこんにちは、今日は関数です。\n\n00:01:00 Speaker 2\nはい。');
  assert.equal(a.segments.length, 2);
  assert.equal(a.segments[1].offsetSec, 60);
  const b = parseTranscript('[00:10] Speaker 1: 行内の発言です。');
  assert.equal(b.segments[0].speakerLabel, 'Speaker 1');
  const c = parseTranscript('1\n00:00:03,000 --> 00:00:05,000\nSpeaker 1: SRTの発言です。\n');
  assert.equal(c.segments[0].text, 'SRTの発言です。');
  assert.deepEqual(parseSummary('# 見出し\n- 一つ目\n2. 二つ目'), ['一つ目', '二つ目']);
});

test('読めない行は黙って捨てずにエラーとして返す', () => {
  const r = parseTranscript('話者のない行\n00:00:01 Speaker 1\n本文');
  assert.equal(r.errors.length, 1);
});

test('本人の録音でない（ownRecording=false）ものは取り込みを拒否する', () => {
  const brain = createBrain();
  assert.throws(() => brain.ingestPlaudExport(brain.user('owner-demo'), readRecording('PLAUD-TEST-9001')), /本人の録音/);
  assert.equal(brain.snapshot().recordings.length, 0);
});

test('他人のIDで取り込めない・会員や運営は取り込めない', () => {
  const brain = createBrain();
  const rec = readRecording('PLAUD-TEST-0001');
  brain.addUser({ id: 'owner-other', role: 'owner' });
  assert.throws(() => brain.ingestPlaudExport(brain.user('owner-other'), rec), /他の人の録音/);
  assert.throws(() => brain.ingestPlaudExport(brain.user('member-es'), rec), /本人/);
  assert.throws(() => brain.ingestPlaudExport(brain.user('admin-demo'), rec), /本人/);
});

test('学校機密の確認や本人の発言が無いと取り込めない／同じ録音IDは二重に取り込めない', () => {
  const brain = createBrain();
  const owner = brain.user('owner-demo');
  const rec = readRecording('PLAUD-TEST-0001');
  const noConf = clone(rec);
  noConf.manifest.attestation.noSchoolConfidential = false;
  assert.throws(() => brain.ingestPlaudExport(owner, noConf), /条件/);
  const noSelf = clone(rec);
  noSelf.manifest.speakers = { 'Speaker 1': { type: 'other' } };
  assert.throws(() => brain.ingestPlaudExport(owner, noSelf), /本人/);
  brain.ingestPlaudExport(owner, rec);
  assert.throws(() => brain.ingestPlaudExport(owner, rec), /取り込み済み/);
});

test('発言は録音ID・日時・原文・本人/他者・承認状態・公開範囲を持つ', () => {
  const brain = createBrain();
  brain.ingestPlaudExport(brain.user('owner-demo'), readRecording('PLAUD-TEST-0002'));
  const u = brain.snapshot().utterances[1];
  assert.equal(u.recordingId, 'PLAUD-TEST-0002');
  assert.equal(u.recordedAt, '2025-05-20T08:30:30.000Z'); // 17:30 JST + 30秒
  assert.match(u.original, /保護者面談/);
  assert.equal(u.speakerType, 'self');
  assert.equal(u.approval, 'pending');
  assert.equal(u.visibility, 'private');
  assert.equal(brain.snapshot().utterances[0].speakerType, 'other');
});

test('学校機密の疑いがある発言は隔離して原文を保存しない／電話番号は伏せ字', () => {
  const brain = createBrain();
  const rep = brain.ingestPlaudExport(brain.user('owner-demo'), readRecording('PLAUD-TEST-0005'));
  assert.equal(rep.quarantined.length, 2);
  const s = brain.snapshot();
  for (const q of rep.quarantined) assert.equal(s.utterances.find((u) => u.id === q.id).original, null);
  assert.ok(!JSON.stringify(s).includes('人事の件'));
  assert.ok(!JSON.stringify(s).includes('090-1234-5678'));
  assert.equal(scanConfidential('通知表の評定が2でした').length > 0, true);
  assert.equal(redactPII('連絡は taro@example.com へ').text, '連絡は ［メール］ へ');
});

test('参加者に説明していない録音では、他者の発言の原文を保存しない', () => {
  const brain = createBrain();
  brain.ingestPlaudExport(brain.user('owner-demo'), readRecording('PLAUD-TEST-0005'));
  const other = brain.snapshot().utterances.find((u) => u.speakerType === 'other');
  assert.equal(other.original, null);
  assert.ok(!JSON.stringify(brain.snapshot()).includes('三十分'));
});

test('対応づけのない話者は他者として扱う（安全側）', () => {
  const brain = createBrain();
  const rec = readRecording('PLAUD-TEST-0001');
  rec.transcript += '\n\n00:05:00 Speaker 9\n知らない人の発言です。';
  const rep = brain.ingestPlaudExport(brain.user('owner-demo'), rec);
  assert.deepEqual(rep.unmappedSpeakers, ['Speaker 9']);
  assert.equal(brain.snapshot().utterances.at(-1).speakerType, 'other');
});

test('PLAUD要約（AI生成）の各文を文字起こしと照合し、根拠のない文を指摘する', () => {
  const brain = createBrain();
  const rep = brain.ingestPlaudExport(brain.user('owner-demo'), readRecording('PLAUD-TEST-0001'));
  const tablet = rep.summaryCheck.find((s) => s.text.includes('タブレット'));
  assert.equal(tablet.grounded, false);
  const rep2 = brain.ingestPlaudExport(brain.user('owner-demo'), readRecording('PLAUD-TEST-0002'));
  assert.equal(rep2.summaryCheck[0].bestMatchSpeaker, 'other');
});

test('Developer Platform アダプタは有効化前に非公式な取得をしない', async () => {
  await assert.rejects(new PlaudDeveloperPlatformAdapter().fetchRecording('x'), /未有効/);
});

// ---------- 分析・検証 ----------
test('Clone AI は本人の発言だけから5分類を抽出し、根拠IDを付ける', async () => {
  const { brain } = await buildDemo();
  const ins = brain.review(brain.user('owner-demo')).insights;
  const cats = new Set(ins.map((i) => i.category));
  for (const c of ['belief', 'criterion', 'practice', 'style', 'change']) assert.ok(cats.has(c), c);
  const ub = new Map(brain.snapshot().utterances.map((u) => [u.id, u]));
  for (const i of ins) for (const e of i.evidence) assert.equal(ub.get(e).speakerType, 'self');
  assert.ok(!ins.some((i) => i.statement.includes('音読カード'))); // 他者の発言
});

test('Critic AI は時期の違う逆の発言を「価値観の変化の可能性」として指摘する', async () => {
  const { brain } = await buildDemo();
  const hw = brain.review(brain.user('owner-demo')).insights.find((i) => i.statement.startsWith('宿題は毎日出すべき'));
  assert.equal(hw.critic.contradictions.length, 1);
  assert.match(hw.critic.issues.find((x) => x.type === 'contradiction').message, /価値観の変化/);
});

test('Critic AI：根拠が他者の発言・存在しない発言なら reject、言い切りは偏りとして警告', () => {
  const utterances = [
    { id: 'u1', recordingId: 'r1', speakerType: 'other', text: '宿題は毎日出すべきです', textAvailable: true, schoolLevel: 'elementary' },
    { id: 'u2', recordingId: 'r1', speakerType: 'self', text: '必ず全員に音読させています', textAvailable: true, schoolLevel: 'elementary' },
  ];
  const a = { category: 'belief', statement: '宿題は毎日出すべきです', topics: ['homework'], polarity: 1, evidence: ['u1', 'u9'], recordedAt: '2025-01-01' };
  const r = critique(a, { utterances, insights: [a] });
  assert.equal(r.verdict, 'reject');
  const b = { category: 'practice', statement: '必ず全員に音読させています', topics: [], polarity: 1, evidence: ['u2'], recordedAt: '2025-01-01' };
  assert.ok(critique(b, { utterances, insights: [b] }).issues.some((x) => x.type === 'bias' && x.level === 'warn'));
});

test('LLMエンジンが実在しない根拠IDを返しても採用しない', async () => {
  const fake = { extractInsights: async () => [
    { category: 'belief', statement: '作り話', topics: [], polarity: 0, evidence: ['NO-SUCH-ID'], schoolLevel: 'common', recordedAt: '2025-01-01' },
  ] };
  const brain = createBrain({ llm: fake });
  const owner = brain.user('owner-demo');
  brain.ingestPlaudExport(owner, readRecording('PLAUD-TEST-0001'));
  await brain.analyze(owner);
  assert.ok(!brain.review(owner).insights.some((i) => i.statement === '作り話'));
});

// ---------- 承認 ----------
test('承認できるのは本人だけ（運営・会員・他の本人は不可）', async () => {
  const brain = createBrain();
  const owner = brain.user('owner-demo');
  brain.ingestPlaudExport(owner, readRecording('PLAUD-TEST-0001'));
  const id = 'PLAUD-TEST-0001-U001';
  brain.addUser({ id: 'owner-other', role: 'owner' });
  for (const u of ['admin-demo', 'member-es', 'guest', 'owner-other']) {
    assert.throws(() => brain.approve(brain.user(u), { kind: 'utterance', id, decision: 'approved' }), /本人/);
  }
  assert.equal(brain.approve(owner, { kind: 'utterance', id, decision: 'approved' }).approval, 'approved');
});

test('隔離された発言・他者の発言は承認できない', () => {
  const brain = createBrain();
  const owner = brain.user('owner-demo');
  brain.ingestPlaudExport(owner, readRecording('PLAUD-TEST-0005'));
  assert.throws(() => brain.approve(owner, { kind: 'utterance', id: 'PLAUD-TEST-0005-U003', decision: 'approved' }), /機密/);
  assert.throws(() => brain.approve(owner, { kind: 'utterance', id: 'PLAUD-TEST-0005-U002', decision: 'approved' }), /他者/);
});

test('抽出結果は、根拠の発言が承認されるまで承認できない／矛盾の指摘は確認(acknowledge)が必要', async () => {
  const brain = createBrain();
  const owner = brain.user('owner-demo');
  for (const id of ['PLAUD-TEST-0001', 'PLAUD-TEST-0004']) brain.ingestPlaudExport(owner, readRecording(id));
  await brain.analyze(owner);
  const ins = brain.review(owner).insights.find((i) => i.statement.startsWith('迷ったときは'));
  assert.throws(() => brain.approve(owner, { kind: 'insight', id: ins.id, decision: 'approved' }), /根拠の発言/);
  brain.approve(owner, { kind: 'utterance', id: ins.evidence[0], decision: 'approved' });
  assert.equal(brain.approve(owner, { kind: 'insight', id: ins.id, decision: 'approved' }).approval, 'approved');
  // 発言の承認を取り消すと、抽出結果も非公開に戻る
  brain.approve(owner, { kind: 'utterance', id: ins.evidence[0], decision: 'pending' });
  assert.equal(brain.review(owner).insights.find((i) => i.id === ins.id).visibility, 'private');
});

test('承認しても公開範囲を「本人のみ(private)」にすれば会員検索に出ない', async () => {
  const brain = createBrain();
  const owner = brain.user('owner-demo');
  brain.ingestPlaudExport(owner, readRecording('PLAUD-TEST-0001'));
  brain.approve(owner, { kind: 'utterance', id: 'PLAUD-TEST-0001-U001', decision: 'approved', visibility: 'private' });
  const a = await brain.answer(brain.user('member-es'), '学級開きで大切なこと', { mode: 'elementary' });
  assert.equal(a.selfPractice.length, 0);
  brain.approve(owner, { kind: 'utterance', id: 'PLAUD-TEST-0001-U001', decision: 'approved', visibility: 'members' });
  const b = await brain.answer(brain.user('member-es'), '学級開きで大切なこと', { mode: 'elementary' });
  assert.equal(b.selfPractice.length, 1);
});

// ---------- アクセス制御 ----------
test('未ログイン・契約外の校種モードは検索できない', async () => {
  const { brain } = await buildDemo();
  await assert.rejects(brain.answer(brain.user('guest'), '学級開き', { mode: 'elementary' }), /ログイン/);
  await assert.rejects(brain.answer(brain.user('member-es'), '関数', { mode: 'junior_high' }), /契約/);
  await assert.rejects(brain.answer(brain.user('member-both'), '関数', { mode: 'high' }), /mode/);
});

test('運営は原文の確認画面を開けず、メタデータ（原文なし）と監査ログだけ見られる', async () => {
  const { brain } = await buildDemo();
  const admin = brain.user('admin-demo');
  assert.throws(() => brain.review(admin), /本人/);
  const meta = brain.metadata(admin);
  assert.equal(meta.length, 5);
  assert.ok(!JSON.stringify(meta).includes('学級開き'));
  assert.ok(brain.auditLog(admin).length > 0);
  assert.ok(!JSON.stringify(brain.auditLog(admin)).includes('学級開き'));
  assert.throws(() => brain.metadata(brain.user('member-es')), /運営/);
  assert.throws(() => brain.auditLog(brain.user('member-es')), /権限/);
});

// ---------- 削除 ----------
test('録音を削除すると発言・根拠を失った抽出結果も消え、検索に出なくなる', async () => {
  const { brain } = await buildDemo();
  const owner = brain.user('owner-demo');
  const before = await brain.answer(brain.user('member-es'), '保護者面談の進め方', { mode: 'elementary' });
  assert.ok(before.selfPractice.length > 0);
  const r = brain.deleteRecording(owner, 'PLAUD-TEST-0002');
  assert.equal(r.deletedUtterances, 5);
  const s = JSON.stringify(brain.snapshot().utterances) + JSON.stringify(brain.snapshot().insights);
  assert.ok(!s.includes('PLAUD-TEST-0002-'));
  assert.ok(!s.includes('保護者面談'));
  const after = await brain.answer(brain.user('member-es'), '保護者面談の進め方', { mode: 'elementary' });
  assert.equal(after.selfPractice.length, 0);
  // 発信の特徴は根拠が残るので消えずに、承認をやり直す状態になる
  const style = brain.review(owner).insights.find((i) => i.category === 'style');
  assert.equal(style.approval, 'pending');
  // 監査ログに本文は残さない
  assert.ok(!JSON.stringify(brain.auditLog(owner)).includes('保護者面談'));
});

test('削除できるのは本人と、依頼を受けた運営だけ。会員は削除できない', async () => {
  const { brain } = await buildDemo();
  assert.throws(() => brain.deleteRecording(brain.user('member-es'), 'PLAUD-TEST-0001'), /削除/);
  brain.deleteUtterance(brain.user('admin-demo'), 'PLAUD-TEST-0001-U001', { reason: '本人からの依頼' });
  const log = brain.auditLog(brain.user('admin-demo')).at(-1);
  assert.equal(log.action, 'delete:utterance');
  assert.equal(log.detail.reason, '本人からの依頼');
});

test('本人のデータの一括削除（同意の撤回）', async () => {
  const { brain } = await buildDemo();
  const owner = brain.user('owner-demo');
  brain.deleteAllOwnerData(owner, 'owner-demo');
  const s = brain.snapshot();
  assert.equal(s.recordings.length + s.utterances.length + s.insights.length, 0);
  const a = await brain.answer(brain.user('member-both'), '学級開き', { mode: 'elementary' });
  assert.equal(a.selfPractice.length, 0);
});

// ---------- 回答 ----------
test('回答は本人の実践・外部資料・AIの提案を分け、本人の実践には録音IDと日時を付ける', async () => {
  const { brain } = await buildDemo();
  const a = await brain.answer(brain.user('member-jh'), '一次関数の導入はどうしていますか', { mode: 'junior_high' });
  assert.ok(a.selfPractice.length > 0);
  for (const c of a.selfPractice.flatMap((s) => s.citations)) {
    assert.match(c.recordingId, /^PLAUD-TEST-/);
    assert.match(c.recordedAt, /JST$/);
  }
  assert.ok(a.external[0].url);
  assert.match(a.aiSuggestion.note, /AIによる提案/);
  assert.match(a.aiSuggestion.text, /生徒/);
  const e = await brain.answer(brain.user('member-es'), '誤答の扱い', { mode: 'elementary' });
  assert.match(e.aiSuggestion.text, /児童/);
});

test('状態は保存・復元できる（onChange）', async () => {
  let saved;
  const { brain } = await buildDemo({ onChange: (s) => (saved = s) });
  const restored = new EightBrain({ state: saved });
  const a = await restored.answer(restored.user('member-es'), '学級開きで大切なこと', { mode: 'elementary' });
  assert.ok(a.selfPractice.length > 0);
});

test('検証用50問がすべて合格する', async () => {
  const { runEval } = await import('../eval/run.js');
  const results = await runEval();
  assert.equal(results.length, 50);
  const failed = results.filter((r) => !r.pass);
  assert.deepEqual(failed.map((f) => `${f.id}:${f.fails.join('/')}`), []);
});

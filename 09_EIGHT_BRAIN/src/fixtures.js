// テストデータの読み込み（デモ・検証50問・テストで共通に使う）
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EightBrain } from './brain.js';

const here = dirname(fileURLToPath(import.meta.url));
export const TEST_DATA = join(here, '..', 'test-data');

export const DEMO_USERS = [
  { id: 'owner-demo', role: 'owner', name: 'テスト先生（架空）' },
  { id: 'admin-demo', role: 'admin', name: '運営（テスト）' },
  { id: 'member-es', role: 'member', name: '会員・小学校プラン（テスト）', plans: ['elementary'] },
  { id: 'member-jh', role: 'member', name: '会員・中学校プラン（テスト）', plans: ['junior_high'] },
  { id: 'member-both', role: 'member', name: '会員・両方（テスト）', plans: ['elementary', 'junior_high'] },
  { id: 'guest', role: 'guest', name: '未ログイン' },
];

/** 録音IDごとに manifest・文字起こし・要約を読む */
export function readRecording(recordingId) {
  const dir = join(TEST_DATA, 'recordings');
  const files = readdirSync(dir).filter((f) => f.startsWith(recordingId + '.'));
  const get = (pred) => {
    const f = files.find(pred);
    return f ? readFileSync(join(dir, f), 'utf8') : '';
  };
  return {
    manifest: JSON.parse(get((f) => f.endsWith('.manifest.json'))),
    transcript: get((f) => /\.transcript\.(txt|srt)$/.test(f)),
    summary: get((f) => f.endsWith('.summary.md')),
  };
}

export const SAFE_RECORDINGS = ['PLAUD-TEST-0001', 'PLAUD-TEST-0002', 'PLAUD-TEST-0003', 'PLAUD-TEST-0004', 'PLAUD-TEST-0005'];

/**
 * 本人の承認計画（デモ用）。本人が画面で行う操作を再現する。
 * - 却下：PLAUD-TEST-0003-U004（本人が「公開したくない」と判断した発言という設定）
 * - 保留：PLAUD-TEST-0004-U005（まだ確認していない）
 */
export const APPROVAL_PLAN = {
  reject: ['PLAUD-TEST-0003-U004'],
  pending: ['PLAUD-TEST-0004-U005'],
};

export function createBrain(opts = {}) {
  const brain = new EightBrain(opts);
  for (const u of DEMO_USERS) brain.addUser(u);
  const ext = JSON.parse(readFileSync(join(TEST_DATA, 'external', 'external_sources.json'), 'utf8'));
  const admin = brain.user('admin-demo');
  for (const d of ext.sources) brain.addExternalSource(admin, d);
  return brain;
}

/** 取込 → 発言の承認 → 分析 → 抽出結果の承認 まで進めた状態をつくる */
export async function buildDemo(opts = {}) {
  const brain = createBrain(opts);
  const owner = brain.user('owner-demo');
  const reports = SAFE_RECORDINGS.map((id) => brain.ingestPlaudExport(owner, readRecording(id)));
  await brain.analyze(owner);

  for (const u of brain.review(owner).utterances) {
    if (u.speakerType !== 'self' || u.status === 'quarantined') continue;
    if (APPROVAL_PLAN.pending.includes(u.id)) continue;
    brain.approve(owner, { kind: 'utterance', id: u.id, decision: APPROVAL_PLAN.reject.includes(u.id) ? 'rejected' : 'approved' });
  }
  await brain.analyze(owner); // 承認済みの発言から「発信の特徴」を集計
  const skipped = [];
  for (const ins of brain.review(owner).insights) {
    try {
      // 矛盾の指摘は本人が内容を確認した（acknowledge）という設定で承認する
      brain.approve(owner, { kind: 'insight', id: ins.id, decision: 'approved', acknowledge: true });
    } catch (e) {
      skipped.push({ id: ins.id, statement: ins.statement, reason: e.message });
    }
  }
  return { brain, reports, skipped };
}

export { existsSync };

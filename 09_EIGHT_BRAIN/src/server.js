// EIGHT BRAIN MVP サーバー（Node 標準の http のみ）
//   npm start → http://127.0.0.1:8787
// 注意：MVPでは利用者の切り替えを X-User-Id ヘッダーで行う（デモ用）。
//       本番では 0→1LAB のログイン（OIDC 等）に置き換え、サーバー側でセッションから利用者を決める。

import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EightBrain } from './brain.js';
import { createBrain, readRecording, SAFE_RECORDINGS, DEMO_USERS } from './fixtures.js';

const here = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.EIGHT_BRAIN_DATA || join(here, '..', 'data');
const STATE = join(DATA_DIR, 'state.json');
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';

function persist(s) {
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(STATE, JSON.stringify(s, null, 1));
}

async function makeBrain() {
  let llm = null;
  if (process.env.EIGHT_BRAIN_ENGINE === 'claude') {
    const { createClaudeEngine } = await import('./llm.js');
    llm = await createClaudeEngine();
  }
  if (existsSync(STATE)) return new EightBrain({ state: JSON.parse(readFileSync(STATE, 'utf8')), onChange: persist, llm });
  return createBrain({ onChange: persist, llm });
}

let brain = await makeBrain();

const routes = [
  ['GET', /^\/api\/users$/, () => DEMO_USERS],
  ['GET', /^\/api\/test-recordings$/, () => [...SAFE_RECORDINGS, 'PLAUD-TEST-9001']],
  ['POST', /^\/api\/ingest$/, (u, b) => brain.ingestPlaudExport(u, b.testRecordingId ? readRecording(b.testRecordingId) : b)],
  ['POST', /^\/api\/analyze$/, (u) => brain.analyze(u)],
  ['GET', /^\/api\/review$/, (u) => brain.review(u)],
  ['POST', /^\/api\/approve$/, (u, b) => brain.approve(u, b)],
  ['POST', /^\/api\/answer$/, (u, b) => brain.answer(u, b.question, { mode: b.mode })],
  ['DELETE', /^\/api\/recordings\/([\w-]+)$/, (u, b, m) => brain.deleteRecording(u, m[1], b)],
  ['DELETE', /^\/api\/utterances\/([\w-]+)$/, (u, b, m) => brain.deleteUtterance(u, m[1], b)],
  ['DELETE', /^\/api\/insights\/([\w-]+)$/, (u, b, m) => brain.deleteInsight(u, m[1])],
  ['DELETE', /^\/api\/owners\/([\w-]+)$/, (u, b, m) => brain.deleteAllOwnerData(u, m[1], b)],
  ['GET', /^\/api\/metadata$/, (u) => brain.metadata(u)],
  ['GET', /^\/api\/audit$/, (u) => brain.auditLog(u)],
  [
    'POST',
    /^\/api\/reset$/,
    async () => {
      brain = createBrain({ onChange: persist, llm: brain.llm });
      persist(brain.snapshot());
      return { reset: true };
    },
  ],
];

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(readFileSync(join(here, '..', 'public', 'index.html')));
    }
    const route = routes.find(([m, re]) => m === req.method && re.test(url.pathname));
    if (!route) return send(res, 404, { error: 'not found' });
    const body = await readBody(req);
    const user = brain.user(req.headers['x-user-id'] || 'guest');
    const out = await route[2](user, body, url.pathname.match(route[1]));
    send(res, 200, out);
  } catch (err) {
    send(res, err.status || 500, { error: err.message, details: err.details });
  }
});

function send(res, status, obj) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > 5 * 1024 * 1024) throw Object.assign(new Error('データが大きすぎます（5MBまで）'), { status: 413 });
    chunks.push(c);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('JSON が不正です'), { status: 400 });
  }
}

server.listen(PORT, HOST, () => console.log(`EIGHT BRAIN MVP: http://${HOST}:${PORT}  （エンジン: ${brain.llm?.name || 'オフライン規則エンジン'}）`));

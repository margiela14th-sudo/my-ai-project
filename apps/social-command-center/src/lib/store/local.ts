// ローカル保存（JSONファイル）。サーバー側専用。デモと実データは別ファイル（demo.json / live.json）。
// 本番（複数端末・サーバーレス）では Supabase を使う（docs/SPEC.md §5）。
import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { addDays, todayJst } from "../dates";
import { generateDemoDataset } from "../demo/seed";
import type { AuditLog, Dataset, Mode } from "../types";
import { initialLiveDataset, newId, nowIso } from "./initial";

function dataDir(): string {
  return path.resolve(process.cwd(), process.env.DATA_DIR || ".data");
}

function fileFor(mode: Mode): string {
  return path.join(dataDir(), `${mode}.json`);
}

// Next.js はルートハンドラーと Server Action でこのモジュールを別々に読み込むことがあるため、
// キャッシュと書き込みロックは globalThis で共有する（共有しないと古いデータを読む）。
// さらにファイルの更新時刻を確認し、別プロセスが書き換えた場合も読み直す。
type Entry = { ds: Dataset; mtimeMs: number };
const g = globalThis as unknown as { __sccStore?: { cache: Map<string, Entry>; lock: Promise<unknown> } };
const shared = (g.__sccStore ??= { cache: new Map(), lock: Promise.resolve() });

async function mtime(file: string): Promise<number | null> {
  try {
    return (await fs.stat(file)).mtimeMs;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

async function load(mode: Mode): Promise<Dataset> {
  const file = fileFor(mode);
  const m = await mtime(file);
  const hit = shared.cache.get(file);
  if (hit && m !== null && hit.mtimeMs === m) return hit.ds;
  let ds: Dataset;
  if (m === null) {
    ds = mode === "demo" ? generateDemoDataset(addDays(todayJst(), -1)) : initialLiveDataset();
    await save(ds);
    return ds;
  }
  ds = JSON.parse(await fs.readFile(file, "utf8")) as Dataset;
  if (ds.mode !== mode) throw new Error(`データファイルのモードが一致しません: ${mode}`);
  shared.cache.set(file, { ds, mtimeMs: m });
  return ds;
}

async function save(ds: Dataset): Promise<void> {
  await fs.mkdir(dataDir(), { recursive: true });
  const file = fileFor(ds.mode);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(ds), { mode: 0o600 });
  await fs.rename(tmp, file);
  shared.cache.set(file, { ds, mtimeMs: (await mtime(file)) ?? 0 });
}

export async function getDataset(mode: Mode): Promise<Dataset> {
  return load(mode);
}

/** 変更は直列に実行し、監査ログを残してから保存する。失敗したらメモリ上の変更も捨てる */
export async function mutate<T>(
  mode: Mode,
  audit: Omit<AuditLog, "id" | "at" | "actor"> & { actor?: string },
  fn: (ds: Dataset) => T,
): Promise<T> {
  const run = shared.lock.then(async () => {
    const current = await load(mode);
    const draft = structuredClone(current);
    const result = fn(draft);
    draft.audit_logs.push({ id: newId(), at: nowIso(), actor: audit.actor ?? "admin", action: audit.action, entity: audit.entity, entity_id: audit.entity_id, detail: audit.detail });
    if (draft.audit_logs.length > 2000) draft.audit_logs = draft.audit_logs.slice(-2000);
    await save(draft);
    return result;
  });
  shared.lock = run.catch(() => undefined);
  return run;
}

/** デモデータを作り直す（実データには触れない） */
export async function resetDemo(): Promise<void> {
  const run = shared.lock.then(() => save(generateDemoDataset(addDays(todayJst(), -1))));
  shared.lock = run.catch(() => undefined);
  await run;
}

/** テスト用：キャッシュを消す */
export function _clearCache() {
  shared.cache.clear();
}

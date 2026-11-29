// 共通ユーティリティ（外部依存なし）
import { randomUUID } from 'node:crypto';

export const SCHOOL_LEVELS = ['elementary', 'junior_high', 'common'];
export const MODES = ['elementary', 'junior_high'];
export const MODE_LABEL = { elementary: '小学校', junior_high: '中学校', common: '共通' };

export function newId(prefix) {
  return `${prefix}_${randomUUID().slice(0, 8)}`;
}

export function nowIso(clock) {
  return (clock ? clock() : new Date()).toISOString();
}

/** "HH:MM:SS" / "MM:SS" / SRT "HH:MM:SS,mmm" → 秒 */
export function parseOffset(str) {
  const m = String(str).trim().replace(',', '.').split(':').map(Number);
  if (m.some((n) => Number.isNaN(n))) return null;
  if (m.length === 3) return m[0] * 3600 + m[1] * 60 + m[2];
  if (m.length === 2) return m[0] * 60 + m[1];
  return null;
}

export function formatOffset(sec) {
  const s = Math.floor(sec);
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function addSeconds(iso, sec) {
  return new Date(new Date(iso).getTime() + Math.round(sec * 1000)).toISOString();
}

/** 日本語向けの文字バイグラム（空白・記号を除く） */
export function bigrams(text) {
  const t = String(text)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s、。，．・「」『』（）()［］\[\]！？!?：:；;…ー〜~\-]/g, '');
  const out = [];
  for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2));
  if (t.length === 1) out.push(t);
  return out;
}

export function overlapRatio(a, b) {
  const A = new Set(bigrams(a));
  const B = new Set(bigrams(b));
  if (A.size === 0) return 0;
  let hit = 0;
  for (const g of A) if (B.has(g)) hit++;
  return hit / A.size;
}

export function deepClone(o) {
  return JSON.parse(JSON.stringify(o));
}

/** 表示用：日本時間 "YYYY-MM-DD HH:MM" */
export function toJst(iso) {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return d.toISOString().slice(0, 16).replace('T', ' ') + ' JST';
}

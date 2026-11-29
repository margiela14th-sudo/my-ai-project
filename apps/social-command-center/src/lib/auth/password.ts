// パスワード照合（scrypt）。Node 専用。
import { scryptSync, timingSafeEqual } from "node:crypto";

/** 形式: scrypt:<salt>:<hash>（scripts/hash-password.mjs で作成） */
export function verifyPassword(password: string, stored: string | undefined): boolean {
  if (!stored) return false;
  const [alg, salt, hash] = stored.split(":");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const actual = scryptSync(password, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** ログイン試行の制限（同じIPから15分に10回まで）。単一サーバー前提のメモリ実装 */
const attempts = new Map<string, { count: number; first: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

export function rateLimitLogin(ip: string, now = Date.now()): boolean {
  const a = attempts.get(ip);
  if (!a || now - a.first > WINDOW_MS) {
    attempts.set(ip, { count: 1, first: now });
    return true;
  }
  a.count++;
  return a.count <= MAX_ATTEMPTS;
}

export function resetLoginAttempts(ip: string) {
  attempts.delete(ip);
}

// セッショントークン（HS256 署名の JWT、HttpOnly Cookie）。Edge（middleware）でも Node でも動く。
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "scc_session";
export const SESSION_TTL_SEC = 60 * 60 * 12; // 12時間

function key(): Uint8Array | null {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) return null;
  return new TextEncoder().encode(s);
}

export function authConfigured(): boolean {
  return key() !== null && !!process.env.ADMIN_PASSWORD_HASH;
}

export async function createSessionToken(sub = "admin"): Promise<string> {
  const k = key();
  if (!k) throw new Error("SESSION_SECRET が未設定です（32文字以上）");
  return new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SEC}s`)
    .setIssuer("eight-social-command-center")
    .sign(k);
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  const k = key();
  if (!k || !token) return false;
  try {
    const { payload } = await jwtVerify(token, k, { issuer: "eight-social-command-center", algorithms: ["HS256"] });
    return payload.role === "admin";
  } catch {
    return false;
  }
}

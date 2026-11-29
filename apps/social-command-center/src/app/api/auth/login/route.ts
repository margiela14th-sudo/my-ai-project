import { NextResponse, type NextRequest } from "next/server";
import { rateLimitLogin, resetLoginAttempts, verifyPassword } from "@/lib/auth/password";
import { SESSION_COOKIE, SESSION_TTL_SEC, authConfigured, createSessionToken } from "@/lib/auth/session";
import { mutate } from "@/lib/store/local";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!authConfigured()) {
    return NextResponse.json({ error: "not_configured", message: "ADMIN_PASSWORD_HASH と SESSION_SECRET が未設定です（README参照）" }, { status: 503 });
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!rateLimitLogin(ip)) {
    return NextResponse.json({ error: "rate_limited", message: "試行回数が多すぎます。15分後にもう一度お試しください" }, { status: 429 });
  }
  let password = "";
  try {
    const body = (await req.json()) as { password?: unknown };
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  if (!verifyPassword(password, process.env.ADMIN_PASSWORD_HASH)) {
    return NextResponse.json({ error: "invalid", message: "パスワードが違います" }, { status: 401 });
  }
  resetLoginAttempts(ip);
  await mutate("live", { action: "login", entity: "session", entity_id: null, detail: `ip=${ip}` }, () => undefined);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SEC,
  });
  return res;
}

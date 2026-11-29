// サーバー側の共通処理：認証の確認とモード（デモ／実データ）の取得
import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySessionToken } from "./auth/session";
import { getDataset } from "./store/local";
import type { Mode } from "./types";

export const MODE_COOKIE = "scc_mode";

export async function getMode(): Promise<Mode> {
  const c = await cookies();
  return c.get(MODE_COOKIE)?.value === "demo" ? "demo" : "live";
}

/** Server Action・Route Handler の先頭で必ず呼ぶ（middleware に加えた二重の確認） */
export async function requireAdmin(): Promise<void> {
  const c = await cookies();
  if (!(await verifySessionToken(c.get(SESSION_COOKIE)?.value))) redirect("/login");
}

export async function isAdmin(): Promise<boolean> {
  const c = await cookies();
  return verifySessionToken(c.get(SESSION_COOKIE)?.value);
}

export async function loadCurrent() {
  await requireAdmin();
  const mode = await getMode();
  const ds = await getDataset(mode);
  return { mode, ds };
}

import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { isAdmin } from "./server";

/** API の共通チェック：ログイン確認と、別サイトからの POST の拒否 */
export async function guard(req: NextRequest): Promise<NextResponse | null> {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized", message: "ログインが必要です" }, { status: 401 });
  if (req.method !== "GET") {
    const origin = req.headers.get("origin");
    if (origin && origin !== req.nextUrl.origin) {
      return NextResponse.json({ error: "forbidden_origin" }, { status: 403 });
    }
  }
  return null;
}

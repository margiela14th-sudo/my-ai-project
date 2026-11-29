import { NextResponse, type NextRequest } from "next/server";
import { guard } from "@/lib/api";
import { IMPORT_KINDS, templateCsv, type ImportKind } from "@/lib/csv";

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const kind = req.nextUrl.searchParams.get("kind") as ImportKind;
  if (!IMPORT_KINDS.includes(kind)) return NextResponse.json({ error: "bad_kind" }, { status: 400 });
  return new NextResponse("﻿" + templateCsv(kind), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="template_${kind}.csv"` },
  });
}

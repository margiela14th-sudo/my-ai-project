import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { guard } from "@/lib/api";
import { IMPORT_KINDS, MAX_CSV_BYTES, applyImport } from "@/lib/csv";
import { getMode } from "@/lib/server";
import { getDataset, mutate } from "@/lib/store/local";

export const runtime = "nodejs";

const body = z.object({
  kind: z.enum(IMPORT_KINDS),
  csv: z.string().max(MAX_CSV_BYTES, "ファイルが大きすぎます（2MBまで）"),
  commit: z.boolean().default(false),
  filename: z.string().max(200).optional(),
});

/** POST /api/v1/import  { kind, csv, commit }  commit=false でプレビュー（保存しない） */
export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  let input: z.infer<typeof body>;
  try {
    input = body.parse(await req.json());
  } catch (e) {
    return NextResponse.json({ error: "bad_request", message: e instanceof z.ZodError ? e.issues[0].message : "リクエストが不正です" }, { status: 400 });
  }
  const mode = await getMode();
  if (!input.commit) {
    const ds = structuredClone(await getDataset(mode));
    return NextResponse.json({ mode, preview: true, report: applyImport(ds, input.kind, input.csv) });
  }
  try {
    const report = await mutate(mode, { action: "csv_import", entity: input.kind, entity_id: null, detail: input.filename ?? "" }, (ds) => {
      const r = applyImport(ds, input.kind, input.csv);
      if (r.fatal) throw new Error(r.fatal); // 致命的エラーなら何も保存しない
      return r;
    });
    return NextResponse.json({ mode, preview: false, report });
  } catch (e) {
    return NextResponse.json({ error: "import_failed", message: (e as Error).message }, { status: 422 });
  }
}

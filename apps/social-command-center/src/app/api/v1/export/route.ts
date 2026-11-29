import Papa from "papaparse";
import { NextResponse, type NextRequest } from "next/server";
import { guard } from "@/lib/api";
import { addDays, isValidYmd, toJstDate, todayJst } from "@/lib/dates";
import { buildPostRows } from "@/lib/metrics";
import { getMode } from "@/lib/server";
import { getDataset } from "@/lib/store/local";
import { POST_METRICS } from "@/lib/types";

export const runtime = "nodejs";

/** GET /api/v1/export?type=posts|daily|conversions&from=YYYY-MM-DD&to=YYYY-MM-DD */
export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const sp = req.nextUrl.searchParams;
  const type = sp.get("type") ?? "posts";
  const to = sp.get("to") && isValidYmd(sp.get("to")!) ? sp.get("to")! : addDays(todayJst(), -1);
  const from = sp.get("from") && isValidYmd(sp.get("from")!) ? sp.get("from")! : addDays(to, -27);
  const mode = await getMode();
  const ds = await getDataset(mode);
  const accName = new Map(ds.social_accounts.map((a) => [a.id, a.display_name]));
  const blank = (v: number | null) => (v === null ? "未取得" : v);
  let rows: Record<string, unknown>[] = [];

  if (type === "posts") {
    rows = buildPostRows(ds)
      .filter((r) => {
        const d = toJstDate(r.post.posted_at);
        return d >= from && d <= to;
      })
      .map((r) => ({
        data_mode: mode,
        posted_at: r.post.posted_at,
        account: accName.get(r.post.account_id),
        format: r.post.format,
        genre: r.post.genre,
        title: r.post.title,
        url: r.post.url ?? "",
        measured_on: r.measured_on ?? "未取得",
        ...Object.fromEntries(POST_METRICS.map((m) => [m, blank(r.values[m])])),
        save_rate_pct: r.save_rate === null ? "算出不可" : r.save_rate.toFixed(2),
        engagement_rate_pct: r.engagement_rate === null ? "算出不可" : r.engagement_rate.toFixed(2),
      }));
  } else if (type === "daily") {
    rows = ds.account_daily_metrics
      .filter((m) => m.date >= from && m.date <= to)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((m) => ({ data_mode: mode, date: m.date, account: accName.get(m.account_id), metric: m.metric, period: m.period, value: blank(m.value), unit: m.unit, source: m.source, fetched_at: m.fetched_at }));
  } else if (type === "conversions") {
    const camp = new Map(ds.campaigns.map((c) => [c.id, c.code]));
    rows = ds.conversion_events
      .filter((e) => e.date >= from && e.date <= to)
      .map((e) => ({ data_mode: mode, date: e.date, campaign: camp.get(e.campaign_id ?? "") ?? "", stage: e.stage, count: e.count, revenue_jpy: e.revenue_jpy ?? "", measurement: e.measurement, source: e.source, note: e.note }));
  } else {
    return NextResponse.json({ error: "bad_type" }, { status: 400 });
  }
  const csv = "﻿" + Papa.unparse(rows.length ? rows : [{ data_mode: mode, message: "該当データなし" }]);
  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${mode}_${type}_${from}_${to}.csv"`,
      "cache-control": "no-store",
    },
  });
}

import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";
import { addDays, dateRange, monthEnd, toJstDate, todayJst, weekStart } from "@/lib/dates";
import { FORMAT_LABELS, STATUS_LABELS } from "@/lib/definitions";
import { loadCurrent } from "@/lib/server";
import { Board } from "./Board";

export default async function EditorialPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { ds } = await loadCurrent();
  const view = sp.view === "calendar" ? "calendar" : "board";
  const accounts = ds.social_accounts.filter((a) => !a.is_hidden).map((a) => ({ id: a.id, display_name: a.display_name, color: a.color }));
  const tab = (v: string, l: string) => (
    <Link href={`?view=${v}`} className={`rounded-full px-4 py-2 text-sm font-bold ${view === v ? "bg-navy-800 text-gold-300" : "border border-navy-100 bg-white text-navy-700"}`}>{l}</Link>
  );

  return (
    <div className="space-y-4">
      <PageHeader en="EDITORIAL" title="企画・制作管理">
        {tab("board", "カンバン")}
        {tab("calendar", "カレンダー")}
      </PageHeader>
      {view === "board" ? <Board plans={ds.content_plans} accounts={accounts} /> : <Calendar ds={ds} month={sp.m} />}
    </div>
  );
}

function Calendar({ ds, month }: { ds: Awaited<ReturnType<typeof loadCurrent>>["ds"]; month?: string }) {
  const today = todayJst();
  const m = month && /^\d{4}-\d{2}$/.test(month) ? month : today.slice(0, 7);
  const first = `${m}-01`;
  const last = monthEnd(first);
  const gridStart = weekStart(first);
  const gridEnd = addDays(weekStart(last), 6);
  const days = dateRange(gridStart, gridEnd);
  const color = new Map(ds.social_accounts.map((a) => [a.id, a.color]));
  type Item = { key: string; label: string; color: string; kind: "plan" | "post"; time: string };
  const byDay = new Map<string, Item[]>();
  const push = (d: string, it: Item) => byDay.set(d, [...(byDay.get(d) ?? []), it]);
  for (const p of ds.content_plans) {
    if (p.scheduled_at) push(toJstDate(p.scheduled_at), { key: p.id, label: `${STATUS_LABELS[p.status]}｜${p.title}`, color: color.get(p.account_id ?? "") ?? "#64748b", kind: "plan", time: p.scheduled_at.slice(11, 16) });
  }
  for (const p of ds.posts) {
    const d = toJstDate(p.posted_at);
    if (d >= gridStart && d <= gridEnd) push(d, { key: p.id, label: `公開｜${p.title || FORMAT_LABELS[p.format]}`, color: color.get(p.account_id) ?? "#64748b", kind: "post", time: p.posted_at.slice(11, 16) });
  }
  const prevM = addDays(first, -1).slice(0, 7);
  const nextM = addDays(last, 1).slice(0, 7);

  return (
    <Card
      title={`${m.replace("-", "年")}月`}
      right={
        <div className="flex gap-2">
          <Link href={`?view=calendar&m=${prevM}`} className="btn-ghost">← 前月</Link>
          <Link href={`?view=calendar&m=${nextM}`} className="btn-ghost">次月 →</Link>
        </div>
      }
    >
      {/* PC：月のマス目 */}
      <div className="hidden grid-cols-7 gap-px overflow-hidden rounded-lg bg-navy-100 sm:grid">
        {["月", "火", "水", "木", "金", "土", "日"].map((w) => <div key={w} className="bg-navy-50 py-1 text-center text-xs font-bold">{w}</div>)}
        {days.map((d) => (
          <div key={d} className={`min-h-24 bg-white p-1 ${d.slice(0, 7) !== m ? "opacity-40" : ""} ${d === today ? "ring-2 ring-inset ring-gold-500" : ""}`}>
            <p className="text-[11px] font-bold">{Number(d.slice(8))}</p>
            <ul className="space-y-0.5">
              {(byDay.get(d) ?? []).sort((a, b) => a.time.localeCompare(b.time)).slice(0, 4).map((it) => (
                <li key={it.key} className={`truncate rounded px-1 text-[10px] ${it.kind === "post" ? "bg-navy-50" : "bg-gold-100"}`} style={{ borderLeft: `3px solid ${it.color}` }} title={it.label}>{it.time} {it.label}</li>
              ))}
              {(byDay.get(d)?.length ?? 0) > 4 && <li className="text-[10px] text-gray-500">ほか{byDay.get(d)!.length - 4}件</li>}
            </ul>
          </div>
        ))}
      </div>
      {/* スマホ：日付ごとのリスト */}
      <ul className="space-y-2 sm:hidden">
        {dateRange(first, last).filter((d) => byDay.has(d)).map((d) => (
          <li key={d} className={`rounded-lg border p-2 ${d === today ? "border-gold-500" : "border-navy-100"}`}>
            <p className="text-xs font-bold">{d.slice(5).replace("-", "/")}</p>
            <ul className="mt-1 space-y-1">
              {byDay.get(d)!.map((it) => <li key={it.key} className="text-xs" style={{ borderLeft: `3px solid ${it.color}`, paddingLeft: 6 }}>{it.time} {it.label}</li>)}
            </ul>
          </li>
        ))}
        {!dateRange(first, last).some((d) => byDay.has(d)) && <li className="text-sm text-gray-500">この月の予定・投稿はありません</li>}
      </ul>
      <p className="mt-2 text-[11px] text-gray-500">金色＝投稿予定の企画、灰色＝公開済みの投稿（POSTS に登録されたもの）。Ver.1 ではSNSへの自動投稿はしません。</p>
    </Card>
  );
}

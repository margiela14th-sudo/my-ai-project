import Link from "next/link";
import { LineChart } from "@/components/charts";
import { AccountDot, Badge, Card, Empty, Kpi, Note, PageHeader } from "@/components/ui";
import { addDays, fmtDateTimeJp, fmtYmdJp, todayJst } from "@/lib/dates";
import { ACCOUNT_METRIC_DEFS, CALC_DEFS, PLATFORM_LABELS, STAGE_LABELS } from "@/lib/definitions";
import { fmtJpy, fmtNum, fmtPct } from "@/lib/format";
import { summarizeFunnel } from "@/lib/funnel";
import { accountPeriodSummary, compare, comparePeriods, indexDaily, latestDataDate, series } from "@/lib/metrics";
import { loadCurrent } from "@/lib/server";
import { todos, visibleAccounts } from "@/lib/views";

const CONN: Record<string, { t: string; tone: "gray" | "green" | "red" | "gold" }> = {
  manual: { t: "未連携（手入力・CSV）", tone: "gray" },
  connected: { t: "API連携中", tone: "green" },
  expired: { t: "トークン期限切れ", tone: "red" },
  error: { t: "連携エラー", tone: "red" },
};

export default async function Home() {
  const { mode, ds } = await loadCurrent();
  const today = todayJst();
  const base = addDays(today, -1); // 基準日＝前日
  const idx = indexDaily(ds.account_daily_metrics);
  const accounts = visibleAccounts(ds);
  const latest = latestDataDate(ds.account_daily_metrics);
  const list = todos(ds, today);
  const funnel = summarizeFunnel(ds.conversion_events, null, addDays(base, -6), base);
  const insights = ds.ai_insights.filter((i) => i.status === "proposed").slice(0, 2);

  return (
    <div className="space-y-5">
      <PageHeader en="HOME" title={`${fmtYmdJp(today)} の編集会議`}>
        <Link href="/settings#import" className="btn-ghost">CSV取込</Link>
        <Link href="/accounts" className="btn-primary">数値を入力</Link>
      </PageHeader>
      <p className="-mt-3 text-xs text-gray-600">
        基準日：{fmtYmdJp(base)}（前日）・最新データ日：{latest ? fmtYmdJp(latest) : "なし"}
        {latest && latest < base && <span className="ml-1 font-bold text-down">（前日分が未取得）</span>}
      </p>

      {accounts.length === 0 ? (
        <Empty title="表示中のアカウントがありません">ACCOUNTS でアカウントを追加するか、非表示を解除してください。</Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {accounts.map((a) => {
            const day = accountPeriodSummary(ds, idx, a.id, base, base);
            const dayPrev = accountPeriodSummary(ds, idx, a.id, addDays(base, -1), addDays(base, -1));
            const wk = accountPeriodSummary(ds, idx, a.id, addDays(base, -6), base);
            const wkPrev = accountPeriodSummary(ds, idx, a.id, addDays(base, -13), addDays(base, -7));
            const cw = comparePeriods(wk, wkPrev);
            const c = CONN[a.connection_status];
            return (
              <Card
                key={a.id}
                title={
                  <span className="flex items-center gap-2">
                    <AccountDot color={a.color} />
                    {a.display_name}
                  </span>
                }
                right={<Badge tone={c.tone}>{c.t}</Badge>}
              >
                <div className="grid grid-cols-2 gap-2">
                  <Kpi label="フォロワー数" value={day.followers.end} display={fmtNum(day.followers.end)} def={ACCOUNT_METRIC_DEFS.followers.definition} deltas={[{ d: compare(day.followers.end, dayPrev.followers.end), label: "前日比" }]} />
                  <Kpi label="7日間の増減" value={wk.followers.growth} display={fmtNum(wk.followers.growth)} sub={wk.followers.growthRate !== null ? `増加率 ${fmtPct(wk.followers.growthRate)}` : undefined} def={`${CALC_DEFS.follower_growth.definition}。${CALC_DEFS.follower_growth.caution}`} deltas={[{ d: cw.followerGrowth, label: "前週比" }]} />
                  <Kpi label="リーチ（前日）" value={day.daily.reach.value} display={fmtNum(day.daily.reach.value)} def={`${ACCOUNT_METRIC_DEFS.reach.definition} ${ACCOUNT_METRIC_DEFS.reach.caution}`} deltas={[{ d: compare(day.daily.reach.value, dayPrev.daily.reach.value), label: "前日比" }]} />
                  <Kpi label="投稿数（7日）" value={wk.postCount} display={`${wk.postCount}本`} sub={`頻度 ${wk.postFrequency.toFixed(1)}本/週`} deltas={[{ d: cw.postCount, label: "前週比" }]} />
                </div>
                <div className="mt-3">
                  <LineChart title={`${a.display_name} フォロワー推移`} zeroBased={false} series={[{ name: "フォロワー数（28日）", color: a.color, points: series(idx, a.id, "followers", addDays(base, -27), base) }]} height={120} />
                </div>
                <p className="mt-2 text-[11px] text-gray-500">
                  {PLATFORM_LABELS[a.platform]}
                  {a.handle && ` @${a.handle}`} ・ 最終同期 {fmtDateTimeJp(a.last_synced_at)}
                  {a.last_sync_error && <span className="text-down"> ・ {a.last_sync_error}</span>}
                </p>
              </Card>
            );
          })}
        </div>
      )}
      <Note>アカウントごとに表示しています。異なるアカウント・媒体のリーチは同じ人を重複して数えるため、合算してユニーク人数としては扱いません。</Note>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="今日やること" className="lg:col-span-2" right={<Badge tone="gold">{list.length}件</Badge>}>
          {list.length === 0 ? (
            <Empty title="今日の対応事項はありません" />
          ) : (
            <ul className="divide-y divide-navy-50">
              {list.slice(0, 12).map((t, i) => (
                <li key={i}>
                  <Link href={t.href} className="flex items-start gap-2 py-2.5 text-sm hover:text-navy-600">
                    <span className={`mt-0.5 shrink-0 rounded px-1.5 text-[10px] font-bold ${t.kind === "overdue" ? "bg-red-100 text-red-700" : t.kind === "publish" ? "bg-gold-100 text-gold-600" : "bg-navy-100 text-navy-700"}`}>
                      {{ overdue: "期限切れ", due: "期限", publish: "投稿", input: "入力", measure: "計測" }[t.kind]}
                    </span>
                    {t.text}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="AI編集長の提案" right={<Link href="/ai-editor" className="text-xs font-bold text-gold-600">すべて見る →</Link>}>
          {insights.length === 0 ? (
            <Empty title="未確認の提案はありません">
              <Link href="/ai-editor" className="font-bold text-navy-700 underline">AI EDITOR</Link> で分析を作成できます。
            </Empty>
          ) : (
            <ul className="space-y-3">
              {insights.map((i) => (
                <li key={i.id} className="rounded-lg bg-navy-50 p-3">
                  <p className="text-sm font-bold">{i.title}</p>
                  <p className="mt-1 line-clamp-3 whitespace-pre-line text-xs text-gray-700">{i.body}</p>
                  <p className="mt-1 text-[10px] text-gray-500">根拠：{i.evidence.period.from}〜{i.evidence.period.to}・投稿{i.evidence.post_ids.length}件</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="集客・収益（直近7日・実測のみ）" right={<Link href="/funnel" className="text-xs font-bold text-gold-600">FUNNEL →</Link>}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {(["link_click", "material_download", "line_signup", "member_signup"] as const).map((s) => (
            <Kpi key={s} label={STAGE_LABELS[s]} value={funnel.stages[s].measured} display={fmtNum(funnel.stages[s].measured)} sub={funnel.stages[s].estimated !== null ? `推定 ${fmtNum(funnel.stages[s].estimated)}（別枠）` : undefined} />
          ))}
          <Kpi label="売上（実測）" value={funnel.revenueMeasured} display={fmtJpy(funnel.revenueMeasured)} />
        </div>
      </Card>
      <p className="text-center text-[10px] text-gray-400">表示データ：{mode === "demo" ? "DEMO（架空）" : "実データ"}</p>
    </div>
  );
}

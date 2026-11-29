import Link from "next/link";
import { LineChart } from "@/components/charts";
import { AccountDot, Card, DeltaBadge, Empty, Note, PageHeader, Val } from "@/components/ui";
import { addDays, periodPair, todayJst } from "@/lib/dates";
import { ACCOUNT_METRIC_DEFS, CALC_DEFS } from "@/lib/definitions";
import { fmtNum, fmtPct } from "@/lib/format";
import { accountPeriodSummary, comparePeriods, indexDaily, series } from "@/lib/metrics";
import { loadCurrent } from "@/lib/server";
import { ACCOUNT_METRICS, type AccountMetricKey } from "@/lib/types";
import { visibleAccounts } from "@/lib/views";

const KINDS = { day: "日次（前日）", week: "週次（直近7日）", month: "月次（直近28日）" } as const;
const RANGES = [28, 90] as const;

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { ds } = await loadCurrent();
  const kind = (sp.kind && sp.kind in KINDS ? sp.kind : "week") as keyof typeof KINDS;
  const metric = (ACCOUNT_METRICS as readonly string[]).includes(sp.metric ?? "") ? (sp.metric as AccountMetricKey) : "followers";
  const range = RANGES.includes(Number(sp.range) as 28 | 90) ? Number(sp.range) : 28;
  const end = addDays(todayJst(), -1);
  const { current, previous } = periodPair(kind, end);
  const idx = indexDaily(ds.account_daily_metrics);
  const accounts = visibleAccounts(ds);
  const q = (o: Record<string, string | number>) => "?" + new URLSearchParams({ kind, metric, range: String(range), ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)])) }).toString();
  const chip = (active: boolean) => `rounded-full px-3 py-1.5 text-xs font-bold ${active ? "bg-navy-800 text-gold-300" : "bg-white text-navy-700 border border-navy-100"}`;

  return (
    <div className="space-y-5">
      <PageHeader en="ANALYTICS" title="KPIと推移" />
      <div className="flex flex-wrap gap-2">
        {(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((k) => (
          <Link key={k} href={q({ kind: k })} className={chip(k === kind)}>{KINDS[k]}</Link>
        ))}
      </div>

      {accounts.length === 0 ? (
        <Empty title="表示中のアカウントがありません" />
      ) : (
        <Card title={`${current.label}（${current.from}〜${current.to}）と ${previous.label} の比較`}>
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>アカウント</th>
                  <th className="text-right">フォロワー（期末）</th>
                  <th className="text-right">増減</th>
                  <th className="text-right">増加率</th>
                  <th className="text-right">リーチ※</th>
                  <th className="text-right">閲覧・再生</th>
                  <th className="text-right">プロフィール</th>
                  <th className="text-right">リンク</th>
                  <th className="text-right">投稿数</th>
                  <th className="text-right">頻度/週</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => {
                  const cur = accountPeriodSummary(ds, idx, a.id, current.from, current.to);
                  const prev = accountPeriodSummary(ds, idx, a.id, previous.from, previous.to);
                  const c = comparePeriods(cur, prev);
                  const cell = (k: "reach" | "views" | "profile_visits" | "link_clicks") => (
                    <td className="text-right align-top">
                      <Val v={cur.daily[k].value} text={fmtNum(cur.daily[k].value)} />
                      {cur.daily[k].value !== null && !cur.daily[k].complete && <div className="text-[10px] text-gray-500">{cur.daily[k].coveredDays}/{cur.daily[k].days}日分</div>}
                      <div><DeltaBadge d={c.daily[k]} label="比" /></div>
                    </td>
                  );
                  return (
                    <tr key={a.id}>
                      <td className="align-top font-bold"><span className="flex items-center gap-1.5"><AccountDot color={a.color} />{a.display_name}</span></td>
                      <td className="text-right align-top"><Val v={cur.followers.end} text={fmtNum(cur.followers.end)} /><div><DeltaBadge d={c.followers} label="比" /></div></td>
                      <td className="text-right align-top"><Val v={cur.followers.growth} text={fmtNum(cur.followers.growth)} /><div><DeltaBadge d={c.followerGrowth} label="比" /></div></td>
                      <td className="text-right align-top">{fmtPct(cur.followers.growthRate)}</td>
                      {cell("reach")}
                      {cell("views")}
                      {cell("profile_visits")}
                      {cell("link_clicks")}
                      <td className="text-right align-top num">{cur.postCount}<div><DeltaBadge d={c.postCount} label="比" /></div></td>
                      <td className="text-right align-top num">{cur.postFrequency.toFixed(1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Note>
            ※ リーチ・閲覧などは日次値の期間合計です（ユニーク人数ではありません）。欠けた日がある期間は「n/m日分」と表示し、前期間との比較は行いません。比＝{previous.label}（{previous.from}〜{previous.to}）との比較。
          </Note>
        </Card>
      )}

      <Card title="推移グラフ">
        <div className="mb-3 flex flex-wrap gap-2">
          {ACCOUNT_METRICS.map((m) => (
            <Link key={m} href={q({ metric: m })} className={chip(m === metric)}>{ACCOUNT_METRIC_DEFS[m].label}</Link>
          ))}
          <span className="mx-1 border-l border-navy-100" />
          {RANGES.map((r) => (
            <Link key={r} href={q({ range: r })} className={chip(r === range)}>{r}日</Link>
          ))}
        </div>
        <LineChart
          title={`${ACCOUNT_METRIC_DEFS[metric].label}の推移`}
          zeroBased={metric !== "followers"}
          series={accounts.map((a) => ({ name: a.display_name, color: a.color, points: series(idx, a.id, metric, addDays(end, -(range - 1)), end) }))}
          height={240}
        />
        <Note>{ACCOUNT_METRIC_DEFS[metric].definition} {ACCOUNT_METRIC_DEFS[metric].caution ?? ""}</Note>
      </Card>

      <Card title="指標の定義（分母・測定期間）">
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr><th>指標</th><th>単位</th><th>測定期間</th><th>定義・分母</th></tr>
            </thead>
            <tbody>
              {Object.values(ACCOUNT_METRIC_DEFS).map((d) => (
                <tr key={d.label}><td className="font-bold">{d.label}</td><td>{d.unit}</td><td>{d.period === "snapshot" ? "その日時点" : "1日"}</td><td className="whitespace-normal text-xs">{d.definition} {d.caution}</td></tr>
              ))}
              {Object.values(CALC_DEFS).map((d) => (
                <tr key={d.label}><td className="font-bold">{d.label}</td><td>{d.unit}</td><td>選択期間</td><td className="whitespace-normal text-xs">{d.definition}（分母：{d.denominator}）{"caution" in d ? ` ${d.caution}` : ""}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

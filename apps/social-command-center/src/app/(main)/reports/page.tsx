import Link from "next/link";
import { AccountDot, Card, DeltaBadge, Note, PageHeader, Val } from "@/components/ui";
import { PrintButton } from "@/components/PrintButton";
import { addDays, fmtDateTimeJp, toJstDate, todayJst } from "@/lib/dates";
import { STAGE_LABELS } from "@/lib/definitions";
import { fmtJpy, fmtNum, fmtPct } from "@/lib/format";
import { summarizeFunnel } from "@/lib/funnel";
import { accountPeriodSummary, buildPostRows, comparePeriods, indexDaily, rankPosts } from "@/lib/metrics";
import { loadCurrent } from "@/lib/server";
import { visibleAccounts } from "@/lib/views";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { ds, mode } = await loadCurrent();
  const type = sp.type === "monthly" ? "monthly" : "weekly";
  const yesterday = addDays(todayJst(), -1);
  let from: string, to: string, pFrom: string, pTo: string;
  if (type === "weekly") {
    to = yesterday;
    from = addDays(to, -6);
    pTo = addDays(from, -1);
    pFrom = addDays(pTo, -6);
  } else {
    // 前月（暦月）。比較は前々月
    const lastMonthEnd = addDays(`${todayJst().slice(0, 7)}-01`, -1);
    to = lastMonthEnd;
    from = `${to.slice(0, 7)}-01`;
    pTo = addDays(from, -1);
    pFrom = `${pTo.slice(0, 7)}-01`;
  }
  const idx = indexDaily(ds.account_daily_metrics);
  const accounts = visibleAccounts(ds);
  const rows = buildPostRows(ds).filter((r) => {
    const d = toJstDate(r.post.posted_at);
    return d >= from && d <= to && accounts.some((a) => a.id === r.post.account_id);
  });
  const top = rankPosts(rows, "engagement_rate").ranked.slice(0, 5);
  const funnel = summarizeFunnel(ds.conversion_events, null, from, to);
  const accName = new Map(ds.social_accounts.map((a) => [a.id, a.display_name]));

  return (
    <div className="space-y-5">
      <PageHeader en="REPORTS" title={type === "weekly" ? "週間レポート" : "月次レポート"}>
        <Link href="?type=weekly" className={type === "weekly" ? "btn-primary" : "btn-ghost"}>週間</Link>
        <Link href="?type=monthly" className={type === "monthly" ? "btn-primary" : "btn-ghost"}>月次</Link>
        <PrintButton />
      </PageHeader>

      <div className="rounded-2xl bg-navy-900 p-5 text-white">
        <p className="text-[10px] font-bold tracking-[0.25em] text-gold-400">EIGHT SOCIAL COMMAND CENTER REPORT</p>
        <p className="mt-1 text-lg font-extrabold">{type === "weekly" ? "週間" : "月次"}報告書 {from} 〜 {to}</p>
        <p className="text-xs text-navy-100">比較期間 {pFrom} 〜 {pTo} ・ 作成 {fmtDateTimeJp(new Date().toISOString())} ・ データ：{mode === "demo" ? "DEMO（架空・実績ではない）" : "実データ"}</p>
      </div>

      <Card title="アカウント別サマリー">
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>アカウント</th><th className="text-right">フォロワー（期末）</th><th className="text-right">増減</th><th className="text-right">増加率</th><th className="text-right">リーチ（日次合計）</th><th className="text-right">投稿数</th></tr></thead>
            <tbody>
              {accounts.map((a) => {
                const cur = accountPeriodSummary(ds, idx, a.id, from, to);
                const prev = accountPeriodSummary(ds, idx, a.id, pFrom, pTo);
                const c = comparePeriods(cur, prev);
                return (
                  <tr key={a.id}>
                    <td className="font-bold"><span className="flex items-center gap-1.5"><AccountDot color={a.color} />{a.display_name}</span></td>
                    <td className="text-right"><Val v={cur.followers.end} text={fmtNum(cur.followers.end)} /></td>
                    <td className="text-right"><Val v={cur.followers.growth} text={fmtNum(cur.followers.growth)} /><div><DeltaBadge d={c.followerGrowth} label="前期比" /></div></td>
                    <td className="text-right">{fmtPct(cur.followers.growthRate)}</td>
                    <td className="text-right"><Val v={cur.daily.reach.value} text={fmtNum(cur.daily.reach.value)} />{!cur.daily.reach.complete && cur.daily.reach.value !== null && <div className="text-[10px] text-gray-500">{cur.daily.reach.coveredDays}/{cur.daily.reach.days}日分</div>}<div><DeltaBadge d={c.daily.reach} label="前期比" /></div></td>
                    <td className="text-right num">{cur.postCount}<div><DeltaBadge d={c.postCount} label="前期比" /></div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Note>リーチは日次値の合計でユニーク人数ではありません。アカウント間で合算していません。</Note>
      </Card>

      <Card title="エンゲージメント率 上位5投稿">
        {top.length === 0 ? <p className="text-sm text-gray-500">期間内に算出できる投稿がありません（未取得）。</p> : (
          <ol className="space-y-1 text-sm">
            {top.map((r, i) => <li key={r.post.id}>{i + 1}. {r.post.title || "（無題）"} — {accName.get(r.post.account_id)} ・ ER {fmtPct(r.engagement_rate)} ・ 保存率 {fmtPct(r.save_rate)}</li>)}
          </ol>
        )}
      </Card>

      <Card title="集客・収益（実測）">
        <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          {(["link_click", "material_download", "line_signup", "member_signup", "purchase"] as const).map((s) => (
            <li key={s} className="rounded bg-navy-50 p-2"><span className="block text-[11px] text-gray-600">{STAGE_LABELS[s]}</span><Val v={funnel.stages[s].measured} text={fmtNum(funnel.stages[s].measured)} className="font-bold" /></li>
          ))}
          <li className="rounded bg-gold-100 p-2"><span className="block text-[11px] text-gray-600">売上</span><Val v={funnel.revenueMeasured} text={fmtJpy(funnel.revenueMeasured)} className="font-bold" /></li>
        </ul>
      </Card>

      <Card title="CSVエクスポート" className="no-print">
        <div className="flex flex-wrap gap-2">
          <a className="btn-ghost" href={`/api/v1/export?type=posts&from=${from}&to=${to}`}>投稿と指標</a>
          <a className="btn-ghost" href={`/api/v1/export?type=daily&from=${from}&to=${to}`}>日次KPI</a>
          <a className="btn-ghost" href={`/api/v1/export?type=conversions&from=${from}&to=${to}`}>コンバージョン</a>
        </div>
        <Note>CSVの各行に data_mode（demo / live）を出力し、デモと実データが混ざらないようにしています。PDFは「PDF保存・印刷」からブラウザの印刷機能で保存します。</Note>
      </Card>
    </div>
  );
}

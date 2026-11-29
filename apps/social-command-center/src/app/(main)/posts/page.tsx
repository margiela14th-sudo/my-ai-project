import Link from "next/link";
import { ActionButton } from "@/components/ActionForm";
import { deletePostAction } from "@/app/actions";
import { AccountDot, Badge, Card, Empty, Note, PageHeader, Val } from "@/components/ui";
import { addDays, fmtDateTimeJp, toJstDate, todayJst } from "@/lib/dates";
import { CALC_DEFS, FORMAT_LABELS, POST_METRIC_DEFS } from "@/lib/definitions";
import { fmtNum, fmtPct } from "@/lib/format";
import { buildPostRows, rankPosts, type PostRow, type RankKey } from "@/lib/metrics";
import { loadCurrent } from "@/lib/server";
import { POST_FORMATS, POST_METRICS } from "@/lib/types";
import { visibleAccounts } from "@/lib/views";
import { PostForm } from "./PostForm";

const SORTS: { key: RankKey; label: string }[] = [
  { key: "engagement_rate", label: "エンゲージメント率" },
  { key: "save_rate", label: "保存率" },
  { key: "views", label: "再生・閲覧" },
  { key: "reach", label: "リーチ" },
  { key: "saves", label: "保存" },
  { key: "shares", label: "シェア" },
  { key: "follows", label: "フォロー" },
];

export default async function PostsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { ds } = await loadCurrent();
  const accounts = visibleAccounts(ds);
  const accById = new Map(ds.social_accounts.map((a) => [a.id, a]));
  const today = todayJst();
  const days = sp.days === "all" ? "all" : sp.days === "90" ? "90" : "28";
  const from = days === "all" ? "0000-00-00" : addDays(today, -Number(days));
  const sort = (SORTS.find((s) => s.key === sp.sort)?.key ?? "engagement_rate") as RankKey;
  const account = sp.account ?? "";
  const format = sp.format ?? "";
  const missing = sp.missing === "1";

  let rows = buildPostRows(ds).filter((r) => {
    const a = accById.get(r.post.account_id);
    if (!a || a.is_hidden) return false;
    if (account && r.post.account_id !== account) return false;
    if (format && r.post.format !== format) return false;
    if (toJstDate(r.post.posted_at) < from) return false;
    return true;
  });
  if (missing) rows = rows.filter((r) => r.measured_on === null);
  const { ranked, unranked } = rankPosts(rows, sort);
  const q = (o: Record<string, string>) => "?" + new URLSearchParams({ days, sort, account, format, ...o }).toString();
  const chip = (active: boolean) => `shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold ${active ? "bg-navy-800 text-gold-300" : "bg-white text-navy-700 border border-navy-100"}`;

  const MobileCard = ({ r, rank }: { r: PostRow; rank: number | null }) => {
    const a = accById.get(r.post.account_id)!;
    return (
      <li className="rounded-xl border border-navy-100 bg-white p-3">
        <div className="flex items-start gap-2">
          <span className={`num flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${rank && rank <= 3 ? "bg-gold-500 text-navy-950" : "bg-navy-100 text-navy-700"}`}>{rank ?? "—"}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{r.post.url ? <a href={r.post.url} target="_blank" rel="noopener noreferrer" className="underline decoration-navy-100">{r.post.title || "（無題）"}</a> : r.post.title || "（無題）"}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-gray-600">
              <AccountDot color={a.color} /> {a.display_name} ・ {fmtDateTimeJp(r.post.posted_at)} ・ <Badge>{FORMAT_LABELS[r.post.format]}</Badge> {r.post.genre && <Badge tone="gold">{r.post.genre}</Badge>}
            </p>
          </div>
        </div>
        <dl className="mt-2 grid grid-cols-4 gap-1 text-center text-[11px]">
          {(["views", "reach", "saves", "shares"] as const).map((m) => (
            <div key={m} className="rounded bg-navy-50 py-1">
              <dt className="text-gray-500">{POST_METRIC_DEFS[m].label}</dt>
              <dd className="font-bold"><Val v={r.values[m]} text={fmtNum(r.values[m])} /></dd>
            </div>
          ))}
          <div className="col-span-2 rounded bg-gold-100 py-1">
            <dt className="text-gray-600">保存率</dt>
            <dd className="font-bold">{fmtPct(r.save_rate)}</dd>
          </div>
          <div className="col-span-2 rounded bg-gold-100 py-1">
            <dt className="text-gray-600">ER</dt>
            <dd className="font-bold">{fmtPct(r.engagement_rate)}</dd>
          </div>
        </dl>
        <p className="mt-1 text-[10px] text-gray-500">計測日：{r.measured_on ?? "未取得"}</p>
      </li>
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader en="POSTS" title="投稿分析とランキング">
        <a href={`/api/v1/export?type=posts&from=${days === "all" ? "2000-01-01" : from}&to=${today}`} className="btn-ghost">CSV出力</a>
      </PageHeader>

      <div className="space-y-2">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {[["28", "28日"], ["90", "90日"], ["all", "全期間"]].map(([k, l]) => <Link key={k} href={q({ days: k })} className={chip(days === k)}>{l}</Link>)}
          <span className="mx-1 border-l border-navy-100" />
          <Link href={q({ account: "" })} className={chip(!account)}>全アカウント</Link>
          {accounts.map((a) => <Link key={a.id} href={q({ account: a.id })} className={chip(account === a.id)}>{a.display_name}</Link>)}
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <Link href={q({ format: "" })} className={chip(!format)}>全形式</Link>
          {POST_FORMATS.map((f) => <Link key={f} href={q({ format: f })} className={chip(format === f)}>{FORMAT_LABELS[f]}</Link>)}
        </div>
        <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <span className="shrink-0 text-xs font-bold text-navy-700">並べ替え：</span>
          {SORTS.map((s) => <Link key={s.key} href={q({ sort: s.key })} className={chip(sort === s.key)}>{s.label}</Link>)}
          {missing && <Link href={q({})} className="text-xs font-bold text-down underline">「指標未登録のみ」を解除</Link>}
        </div>
      </div>

      {rows.length === 0 ? (
        <Empty title="該当する投稿がありません">下の「投稿を登録」か、SETTINGS の CSV取込で投稿を追加できます。</Empty>
      ) : (
        <Card title={`ランキング（${SORTS.find((s) => s.key === sort)!.label}順・${ranked.length}件）`}>
          <ul className="space-y-2 lg:hidden">
            {ranked.map((r, i) => <MobileCard key={r.post.id} r={r} rank={i + 1} />)}
            {unranked.map((r) => <MobileCard key={r.post.id} r={r} rank={null} />)}
          </ul>
          <div className="table-wrap hidden lg:block">
            <table className="tbl">
              <thead>
                <tr>
                  <th>順位</th><th>投稿日時</th><th>アカウント</th><th>形式</th><th>ジャンル</th><th>タイトル</th>
                  {POST_METRICS.map((m) => <th key={m} className="text-right">{POST_METRIC_DEFS[m].label}</th>)}
                  <th className="text-right">保存率</th><th className="text-right">ER</th><th>計測日</th><th />
                </tr>
              </thead>
              <tbody>
                {[...ranked.map((r, i) => [r, i + 1] as const), ...unranked.map((r) => [r, null] as const)].map(([r, rank]) => {
                  const a = accById.get(r.post.account_id)!;
                  return (
                    <tr key={r.post.id} className={rank && rank <= 3 ? "bg-gold-100/40" : ""}>
                      <td className="num font-bold">{rank ?? <span className="text-xs text-gray-400">順位なし</span>}</td>
                      <td className="text-xs">{fmtDateTimeJp(r.post.posted_at)}</td>
                      <td><span className="flex items-center gap-1"><AccountDot color={a.color} /><span className="max-w-32 truncate">{a.display_name}</span></span></td>
                      <td>{FORMAT_LABELS[r.post.format]}</td>
                      <td>{r.post.genre}</td>
                      <td className="max-w-56 truncate">{r.post.url ? <a href={r.post.url} target="_blank" rel="noopener noreferrer" className="underline">{r.post.title || "（無題）"}</a> : r.post.title}</td>
                      {POST_METRICS.map((m) => <td key={m} className="text-right"><Val v={r.values[m]} text={fmtNum(r.values[m])} /></td>)}
                      <td className="text-right num">{fmtPct(r.save_rate)}</td>
                      <td className="text-right num">{fmtPct(r.engagement_rate)}</td>
                      <td className="text-xs">{r.measured_on ?? "未取得"}</td>
                      <td><ActionButton className="text-xs text-down underline" confirm="この投稿と指標の履歴を削除しますか？" action={deletePostAction} args={[r.post.id]}>削除</ActionButton></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Note>
            保存率＝{CALC_DEFS.save_rate.definition}、ER（エンゲージメント率）＝{CALC_DEFS.engagement_rate.definition}。分母は{CALC_DEFS.engagement_rate.denominator}。{CALC_DEFS.engagement_rate.caution}
            並べ替えの指標が未取得の投稿は「順位なし」として末尾に表示します。数値は最新の計測日の値です。
          </Note>
        </Card>
      )}

      <Card title="投稿を登録（手入力）">
        {accounts.length ? <PostForm accounts={accounts} today={today} /> : <p className="text-sm">先にアカウントを登録してください。</p>}
      </Card>
    </div>
  );
}

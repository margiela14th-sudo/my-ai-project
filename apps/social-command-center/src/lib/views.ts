// 画面用の集計（HOME の「今日やること」など）
import { addDays, toJstDate } from "./dates";
import { STATUS_LABELS } from "./definitions";
import { buildPostRows, indexDaily } from "./metrics";
import type { Dataset } from "./types";

export interface Todo {
  kind: "overdue" | "due" | "publish" | "measure" | "input";
  text: string;
  href: string;
}

export function visibleAccounts(ds: Dataset) {
  return ds.social_accounts.filter((a) => !a.is_hidden).sort((a, b) => a.sort_order - b.sort_order);
}

export function todos(ds: Dataset, today: string): Todo[] {
  const out: Todo[] = [];
  const accName = new Map(ds.social_accounts.map((a) => [a.id, a.display_name]));
  for (const p of ds.content_plans) {
    if (p.status === "published") continue;
    if (p.due_date && p.due_date < today) out.push({ kind: "overdue", text: `期限切れ：「${p.title}」（${STATUS_LABELS[p.status]}・期限 ${p.due_date}）`, href: "/editorial" });
    else if (p.due_date === today) out.push({ kind: "due", text: `今日が制作期限：「${p.title}」（${STATUS_LABELS[p.status]}）`, href: "/editorial" });
    if (p.scheduled_at && toJstDate(p.scheduled_at) === today) out.push({ kind: "publish", text: `今日投稿予定：「${p.title}」 ${p.scheduled_at.slice(11, 16)}`, href: "/editorial" });
  }
  // 公開から7日以上たっても指標が未登録の投稿
  const rows = buildPostRows(ds);
  const stale = rows.filter((r) => r.measured_on === null && toJstDate(r.post.posted_at) <= addDays(today, -7));
  if (stale.length) out.push({ kind: "measure", text: `指標が未登録の投稿が ${stale.length} 件（公開から7日以上）`, href: "/posts?missing=1" });
  // 昨日の日次KPIが未入力のアカウント
  const idx = indexDaily(ds.account_daily_metrics);
  const y = addDays(today, -1);
  for (const a of visibleAccounts(ds)) {
    if (!idx.get(`${a.id}|followers|${y}`)) out.push({ kind: "input", text: `${accName.get(a.id)}：昨日（${y}）のフォロワー数が未取得`, href: "/accounts" });
  }
  const order = { overdue: 0, due: 1, publish: 2, input: 3, measure: 4 };
  return out.sort((a, b) => order[a.kind] - order[b.kind]);
}

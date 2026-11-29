// 一意キーによる upsert。DB（Supabase）の一意制約と同じキーをここでも使い、再取込で重複を作らない。
import type {
  AccountDailyMetric,
  Campaign,
  ConversionEvent,
  Post,
  PostMetric,
  Target,
} from "../types";

export const uniqueKeys = {
  account_daily_metrics: (m: Pick<AccountDailyMetric, "account_id" | "date" | "metric" | "period">) =>
    `${m.account_id}|${m.date}|${m.metric}|${m.period}`,
  post_metrics: (m: Pick<PostMetric, "post_id" | "metric" | "measured_on">) => `${m.post_id}|${m.metric}|${m.measured_on}`,
  /** 外部IDがあれば外部ID、無ければURLで同一投稿を判定。どちらも無ければ一意判定しない */
  posts: (p: Pick<Post, "account_id" | "external_id" | "url">) =>
    p.external_id ? `${p.account_id}|ext:${p.external_id}` : p.url ? `${p.account_id}|url:${normalizeUrl(p.url)}` : null,
  conversion_events: (e: Pick<ConversionEvent, "date" | "campaign_id" | "stage" | "measurement" | "source">) =>
    `${e.date}|${e.campaign_id ?? "-"}|${e.stage}|${e.measurement}|${e.source}`,
  campaigns: (c: Pick<Campaign, "code">) => c.code.toLowerCase(),
  targets: (t: Pick<Target, "account_id" | "metric" | "month">) => `${t.account_id ?? "all"}|${t.metric}|${t.month}`,
};

export function normalizeUrl(u: string): string {
  try {
    const url = new URL(u.trim());
    url.hash = "";
    url.search = "";
    // ホスト名だけ小文字にする（Instagram の投稿IDなどパスは大文字・小文字を区別する）
    return (url.host.toLowerCase() + url.pathname).replace(/\/+$/, "");
  } catch {
    return u.trim();
  }
}

export interface UpsertResult {
  inserted: number;
  updated: number;
  unchanged: number;
}

/**
 * rows を target に upsert する（target を直接変更）。
 * same(old, new) が true のものは unchanged。更新時は id と created_at を保つ。
 */
export function upsertBy<T extends { id: string }>(
  target: T[],
  rows: T[],
  key: (r: T) => string | null,
  same: (a: T, b: T) => boolean,
): UpsertResult {
  const index = new Map<string, number>();
  target.forEach((r, i) => {
    const k = key(r);
    if (k) index.set(k, i);
  });
  const res: UpsertResult = { inserted: 0, updated: 0, unchanged: 0 };
  for (const row of rows) {
    const k = key(row);
    const at = k ? index.get(k) : undefined;
    if (at === undefined) {
      target.push(row);
      if (k) index.set(k, target.length - 1);
      res.inserted++;
    } else if (same(target[at], row)) {
      res.unchanged++;
    } else {
      const old = target[at] as T & { created_at?: string };
      target[at] = { ...row, id: old.id, ...(old.created_at ? { created_at: old.created_at } : {}) };
      res.updated++;
    }
  }
  return res;
}

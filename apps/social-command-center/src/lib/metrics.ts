// 数値計算。未取得（null）を 0 として扱わないことを最優先にする。
import { addDays, dateRange, diffDays, toJstDate } from "./dates";
import type {
  AccountDailyMetric,
  AccountMetricKey,
  Dataset,
  Post,
  PostMetric,
  PostMetricKey,
} from "./types";
import { POST_METRICS } from "./types";

export type Num = number | null;

/** 割り算。分子・分母のどちらかが未取得、または分母が0なら null（算出不可） */
export function safeRatio(num: Num, den: Num): Num {
  if (num === null || den === null || den === 0) return null;
  return num / den;
}

export function pct(num: Num, den: Num): Num {
  const r = safeRatio(num, den);
  return r === null ? null : r * 100;
}

/** 合計。1つでも未取得があれば null（部分合計で過小評価しない） */
export function strictSum(values: Num[]): Num {
  let s = 0;
  for (const v of values) {
    if (v === null) return null;
    s += v;
  }
  return s;
}

// ---------- 投稿 ----------

export type PostMetricValues = Record<PostMetricKey, Num>;

/** 投稿ごとに、各指標の最新の計測値（measured_on が最も新しいもの）を取り出す */
export function latestPostMetrics(all: PostMetric[]): Map<string, { values: PostMetricValues; measured_on: string | null }> {
  const best = new Map<string, Map<PostMetricKey, PostMetric>>();
  for (const m of all) {
    let byKey = best.get(m.post_id);
    if (!byKey) best.set(m.post_id, (byKey = new Map()));
    const cur = byKey.get(m.metric);
    if (!cur || m.measured_on > cur.measured_on) byKey.set(m.metric, m);
  }
  const out = new Map<string, { values: PostMetricValues; measured_on: string | null }>();
  for (const [postId, byKey] of best) {
    const values = Object.fromEntries(POST_METRICS.map((k) => [k, byKey.get(k)?.value ?? null])) as PostMetricValues;
    let measured: string | null = null;
    for (const m of byKey.values()) if (!measured || m.measured_on > measured) measured = m.measured_on;
    out.set(postId, { values, measured_on: measured });
  }
  return out;
}

export function emptyPostValues(): PostMetricValues {
  return Object.fromEntries(POST_METRICS.map((k) => [k, null])) as PostMetricValues;
}

export function saveRate(v: PostMetricValues): Num {
  return pct(v.saves, v.reach);
}

export function engagementRate(v: PostMetricValues): Num {
  return pct(strictSum([v.likes, v.comments, v.saves, v.shares]), v.reach);
}

export interface PostRow {
  post: Post;
  values: PostMetricValues;
  measured_on: string | null;
  save_rate: Num;
  engagement_rate: Num;
}

export function buildPostRows(ds: Pick<Dataset, "posts" | "post_metrics">): PostRow[] {
  const latest = latestPostMetrics(ds.post_metrics);
  return ds.posts.map((post) => {
    const l = latest.get(post.id);
    const values = l?.values ?? emptyPostValues();
    return {
      post,
      values,
      measured_on: l?.measured_on ?? null,
      save_rate: saveRate(values),
      engagement_rate: engagementRate(values),
    };
  });
}

export type RankKey = PostMetricKey | "save_rate" | "engagement_rate";

/** ランキング。値が未取得の投稿は順位を付けず末尾に回す */
export function rankPosts(rows: PostRow[], key: RankKey): { ranked: PostRow[]; unranked: PostRow[] } {
  const get = (r: PostRow): Num => (key === "save_rate" || key === "engagement_rate" ? r[key] : r.values[key]);
  const ranked = rows.filter((r) => get(r) !== null).sort((a, b) => (get(b) as number) - (get(a) as number));
  const unranked = rows.filter((r) => get(r) === null);
  return { ranked, unranked };
}

// ---------- アカウント日次 ----------

export interface SeriesPoint {
  date: string;
  value: Num;
}

/** (account, metric, date) → 値 の索引 */
export function indexDaily(metrics: AccountDailyMetric[]): Map<string, AccountDailyMetric> {
  const idx = new Map<string, AccountDailyMetric>();
  for (const m of metrics) idx.set(`${m.account_id}|${m.metric}|${m.date}`, m);
  return idx;
}

export function series(
  idx: Map<string, AccountDailyMetric>,
  accountId: string,
  metric: AccountMetricKey,
  from: string,
  to: string,
): SeriesPoint[] {
  return dateRange(from, to).map((date) => ({
    date,
    value: idx.get(`${accountId}|${metric}|${date}`)?.value ?? null,
  }));
}

export interface DailySum {
  value: Num; // 取得できた日の合計（1日も無ければ null）
  days: number;
  coveredDays: number;
  complete: boolean; // 全日そろっているか
}

/** 日次値の期間合計。欠けた日があれば complete=false（比較に使わない） */
export function sumDaily(points: SeriesPoint[]): DailySum {
  let s = 0;
  let covered = 0;
  for (const p of points) {
    if (p.value !== null) {
      s += p.value;
      covered++;
    }
  }
  return {
    value: covered === 0 ? null : s,
    days: points.length,
    coveredDays: covered,
    complete: covered === points.length && points.length > 0,
  };
}

export interface Delta {
  diff: Num;
  pct: Num;
  comparable: boolean;
  reason: string | null;
}

/** 比較。比較可能なデータがあるときだけ差と増減率を返す */
export function compare(current: Num, previous: Num, bothComplete = true): Delta {
  if (current === null || previous === null) {
    return { diff: null, pct: null, comparable: false, reason: "比較期間のデータが未取得" };
  }
  if (!bothComplete) {
    return { diff: null, pct: null, comparable: false, reason: "欠けている日があるため比較しない" };
  }
  return { diff: current - previous, pct: pct(current - previous, previous), comparable: true, reason: null };
}

export interface FollowerChange {
  start: Num; // 期間開始前日の値
  end: Num; // 期間最終日の値
  growth: Num;
  growthRate: Num;
}

export function followerChange(idx: Map<string, AccountDailyMetric>, accountId: string, from: string, to: string): FollowerChange {
  const start = idx.get(`${accountId}|followers|${addDays(from, -1)}`)?.value ?? null;
  const end = idx.get(`${accountId}|followers|${to}`)?.value ?? null;
  const growth = start === null || end === null ? null : end - start;
  return { start, end, growth, growthRate: pct(growth, start) };
}

export function postsInPeriod(posts: Post[], accountId: string | null, from: string, to: string): Post[] {
  return posts.filter((p) => {
    if (accountId && p.account_id !== accountId) return false;
    const d = toJstDate(p.posted_at);
    return d >= from && d <= to;
  });
}

export function postFrequencyPerWeek(postCount: number, from: string, to: string): number {
  const days = diffDays(from, to) + 1;
  return postCount / (days / 7);
}

export interface AccountPeriodSummary {
  accountId: string;
  from: string;
  to: string;
  followers: FollowerChange;
  daily: Record<Exclude<AccountMetricKey, "followers">, DailySum>;
  postCount: number;
  postFrequency: number;
}

export function accountPeriodSummary(ds: Dataset, idx: Map<string, AccountDailyMetric>, accountId: string, from: string, to: string): AccountPeriodSummary {
  const keys = ["reach", "views", "profile_visits", "link_clicks"] as const;
  const daily = Object.fromEntries(keys.map((k) => [k, sumDaily(series(idx, accountId, k, from, to))])) as AccountPeriodSummary["daily"];
  const postCount = postsInPeriod(ds.posts, accountId, from, to).length;
  return {
    accountId,
    from,
    to,
    followers: followerChange(idx, accountId, from, to),
    daily,
    postCount,
    postFrequency: postFrequencyPerWeek(postCount, from, to),
  };
}

/** 2期間の要約を比較（フォロワー増減・日次合計・投稿数） */
export function comparePeriods(cur: AccountPeriodSummary, prev: AccountPeriodSummary) {
  const daily = Object.fromEntries(
    (Object.keys(cur.daily) as (keyof AccountPeriodSummary["daily"])[]).map((k) => [
      k,
      compare(cur.daily[k].value, prev.daily[k].value, cur.daily[k].complete && prev.daily[k].complete),
    ]),
  ) as Record<keyof AccountPeriodSummary["daily"], Delta>;
  return {
    followerGrowth: compare(cur.followers.growth, prev.followers.growth),
    followers: compare(cur.followers.end, prev.followers.end),
    daily,
    postCount: compare(cur.postCount, prev.postCount),
  };
}

/** データが存在する最新日（全アカウント・全指標） */
export function latestDataDate(metrics: AccountDailyMetric[]): string | null {
  let max: string | null = null;
  for (const m of metrics) if (m.value !== null && (!max || m.date > max)) max = m.date;
  return max;
}

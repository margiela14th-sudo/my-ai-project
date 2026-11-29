import { describe, expect, it } from "vitest";
import {
  accountPeriodSummary,
  buildPostRows,
  compare,
  comparePeriods,
  engagementRate,
  emptyPostValues,
  followerChange,
  indexDaily,
  latestPostMetrics,
  pct,
  postFrequencyPerWeek,
  rankPosts,
  safeRatio,
  saveRate,
  strictSum,
  sumDaily,
} from "@/lib/metrics";
import { emptyDataset } from "@/lib/store/initial";
import type { AccountDailyMetric, Post, PostMetric } from "@/lib/types";

const m = (account_id: string, date: string, metric: AccountDailyMetric["metric"], value: number | null): AccountDailyMetric => ({
  id: `${account_id}${date}${metric}`,
  account_id,
  date,
  metric,
  period: metric === "followers" ? "snapshot" : "day",
  value,
  unit: "",
  source: "manual",
  fetched_at: "",
});

describe("基本の計算", () => {
  it("分母が0・未取得なら算出しない", () => {
    expect(safeRatio(5, 0)).toBeNull();
    expect(safeRatio(null, 10)).toBeNull();
    expect(safeRatio(5, null)).toBeNull();
    expect(pct(1, 4)).toBe(25);
  });
  it("strictSum は未取得を含むと null（0として足さない）", () => {
    expect(strictSum([1, 2, 3])).toBe(6);
    expect(strictSum([1, null, 3])).toBeNull();
    expect(strictSum([0, 0])).toBe(0);
  });
});

describe("投稿の指標", () => {
  it("保存率＝保存÷リーチ、ER＝(いいね+コメント+保存+シェア)÷リーチ", () => {
    const v = { ...emptyPostValues(), reach: 1000, saves: 30, likes: 50, comments: 5, shares: 15 };
    expect(saveRate(v)).toBeCloseTo(3);
    expect(engagementRate(v)).toBeCloseTo(10);
  });
  it("ERの構成要素が1つでも未取得なら算出しない", () => {
    const v = { ...emptyPostValues(), reach: 1000, saves: 30, likes: 50, comments: 5, shares: null };
    expect(engagementRate(v)).toBeNull();
  });
  it("0 は 0 として計算する（未取得とは別）", () => {
    const v = { ...emptyPostValues(), reach: 100, saves: 0, likes: 0, comments: 0, shares: 0 };
    expect(saveRate(v)).toBe(0);
    expect(engagementRate(v)).toBe(0);
  });
  it("最新の計測日の値を使う", () => {
    const pm: PostMetric[] = [
      { id: "1", post_id: "p", metric: "reach", value: 100, measured_on: "2026-11-01", source: "csv", fetched_at: "" },
      { id: "2", post_id: "p", metric: "reach", value: 300, measured_on: "2026-11-07", source: "csv", fetched_at: "" },
      { id: "3", post_id: "p", metric: "saves", value: 9, measured_on: "2026-11-03", source: "csv", fetched_at: "" },
    ];
    const l = latestPostMetrics(pm).get("p")!;
    expect(l.values.reach).toBe(300);
    expect(l.values.saves).toBe(9);
    expect(l.values.likes).toBeNull();
    expect(l.measured_on).toBe("2026-11-07");
  });
  it("ランキングは未取得を順位なしで末尾に回す", () => {
    const ds = emptyDataset("live");
    const post = (id: string): Post => ({ id, account_id: "a", external_id: id, posted_at: "2026-11-01T07:00:00+09:00", format: "reel", genre: "", title: id, url: null, plan_id: null, source: "csv", created_at: "", updated_at: "" });
    ds.posts = [post("x"), post("y"), post("z")];
    ds.post_metrics = [
      { id: "1", post_id: "x", metric: "views", value: 10, measured_on: "2026-11-02", source: "csv", fetched_at: "" },
      { id: "2", post_id: "y", metric: "views", value: 50, measured_on: "2026-11-02", source: "csv", fetched_at: "" },
    ];
    const { ranked, unranked } = rankPosts(buildPostRows(ds), "views");
    expect(ranked.map((r) => r.post.id)).toEqual(["y", "x"]);
    expect(unranked.map((r) => r.post.id)).toEqual(["z"]);
  });
});

describe("アカウントの期間集計と比較", () => {
  const metrics = [
    m("a", "2026-11-01", "followers", 100),
    m("a", "2026-11-04", "followers", 130),
    m("a", "2026-11-07", "followers", 160),
    ...["2026-11-02", "2026-11-03", "2026-11-04"].map((d) => m("a", d, "reach", 10)),
    ...["2026-11-05", "2026-11-06"].map((d) => m("a", d, "reach", 20)), // 11-07 は未取得
  ];
  const idx = indexDaily(metrics);

  it("フォロワー増減は期間開始前日と最終日の差", () => {
    const f = followerChange(idx, "a", "2026-11-02", "2026-11-04");
    expect(f).toEqual({ start: 100, end: 130, growth: 30, growthRate: 30 });
  });
  it("どちらかの日が未取得なら増減は算出しない", () => {
    expect(followerChange(idx, "a", "2026-11-03", "2026-11-04").growth).toBeNull();
  });
  it("日次合計：欠けた日があれば complete=false", () => {
    const ds = emptyDataset("live");
    const cur = accountPeriodSummary(ds, idx, "a", "2026-11-05", "2026-11-07");
    expect(cur.daily.reach).toEqual({ value: 40, days: 3, coveredDays: 2, complete: false });
    const prev = accountPeriodSummary(ds, idx, "a", "2026-11-02", "2026-11-04");
    expect(prev.daily.reach.complete).toBe(true);
    const c = comparePeriods(cur, prev);
    expect(c.daily.reach.comparable).toBe(false); // 欠けがあるので比較しない
    expect(c.followerGrowth.comparable).toBe(true);
    expect(c.followerGrowth.diff).toBe(0); // 30 vs 30
  });
  it("1日もデータが無い期間は null（0ではない）", () => {
    const s = sumDaily([{ date: "x", value: null }]);
    expect(s.value).toBeNull();
  });
  it("前期が0のとき増減率は算出不可だが差は出す", () => {
    const d = compare(5, 0);
    expect(d.diff).toBe(5);
    expect(d.pct).toBeNull();
    expect(compare(null, 3).comparable).toBe(false);
  });
  it("投稿頻度＝投稿数÷(日数÷7)", () => {
    expect(postFrequencyPerWeek(6, "2026-11-01", "2026-11-14")).toBe(3);
  });
});

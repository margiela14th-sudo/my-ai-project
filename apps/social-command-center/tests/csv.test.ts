import { describe, expect, it } from "vitest";
import { applyImport, parseCount, parseDateTimeJst, templateCsv } from "@/lib/csv";
import { emptyDataset, makeAccount } from "@/lib/store/initial";
import type { Dataset } from "@/lib/types";

function ds(): Dataset {
  const d = emptyDataset("live");
  d.social_accounts = [makeAccount({ platform: "instagram", display_name: "教育", handle: "edu_acc" }, 0)];
  d.campaigns = [{ id: "c1", name: "LP", code: "kansu-lp", account_id: null, post_id: null, destination_url: "https://example.com", utm_source: "", utm_medium: "", utm_campaign: "kansu-lp", utm_content: "", created_at: "" }];
  return d;
}

describe("セルの解釈", () => {
  it("空欄・未取得は null、0 は 0", () => {
    expect(parseCount("", "x")).toBeNull();
    expect(parseCount("未取得", "x")).toBeNull();
    expect(parseCount("-", "x")).toBeNull();
    expect(parseCount("0", "x")).toBe(0);
    expect(parseCount("1,234", "x")).toBe(1234);
    expect(parseCount("１２", "x")).toBe(12);
  });
  it("不正な値・負の値はエラー", () => {
    expect(parseCount("abc", "x")).toBeInstanceOf(Error);
    expect(parseCount("-5", "x")).toBeInstanceOf(Error);
  });
  it("投稿日時は東京時間として解釈。タイムゾーンなしのISOは拒否", () => {
    expect(parseDateTimeJst("2026-11-27 07:00")).toBe("2026-11-27T07:00:00+09:00");
    expect(parseDateTimeJst("2026/11/27")).toBe("2026-11-27T00:00:00+09:00");
    expect(parseDateTimeJst("2026-11-27T07:00:00Z")).toBe("2026-11-27T07:00:00.000Z");
    expect(parseDateTimeJst("2026-11-27T07:00:00")).toBeNull();
    expect(parseDateTimeJst("2026-11-27 25:00")).toBeNull();
  });
});

describe("アカウント日次KPIの取込", () => {
  const csv = "日付,アカウント,フォロワー数,リーチ,閲覧,プロフィールアクセス,リンククリック\n2026-11-27,@edu_acc,1500,800,1600,,0\n2026-11-28,@edu_acc,1510,820,1700,30,2\n";

  it("プレビューは元データを変更しない（複製に対して実行）", () => {
    const d = ds();
    const r = applyImport(structuredClone(d), "account_metrics", csv);
    expect(r.counts.insert).toBe(2);
    expect(d.account_daily_metrics).toHaveLength(0);
  });
  it("空欄は取り込まず未取得のまま。0 は保存する", () => {
    const d = ds();
    const r = applyImport(d, "account_metrics", csv);
    expect(r.unobtainedCells).toBe(1);
    expect(d.account_daily_metrics.find((m) => m.date === "2026-11-27" && m.metric === "profile_visits")).toBeUndefined();
    expect(d.account_daily_metrics.find((m) => m.date === "2026-11-27" && m.metric === "link_clicks")?.value).toBe(0);
    expect(d.account_daily_metrics.find((m) => m.metric === "followers")?.period).toBe("snapshot");
  });
  it("同じファイルの再取込で重複を作らない", () => {
    const d = ds();
    applyImport(d, "account_metrics", csv);
    const n = d.account_daily_metrics.length;
    const r2 = applyImport(d, "account_metrics", csv);
    expect(r2.counts).toMatchObject({ insert: 0, update: 0, unchanged: 2 });
    expect(d.account_daily_metrics).toHaveLength(n);
  });
  it("値が変わった再取込は更新になる", () => {
    const d = ds();
    applyImport(d, "account_metrics", csv);
    const r = applyImport(d, "account_metrics", csv.replace("1510", "1511"));
    expect(r.counts.update).toBe(1);
    expect(d.account_daily_metrics.filter((m) => m.metric === "followers" && m.date === "2026-11-28")).toHaveLength(1);
  });
  it("ファイル内の重複・不正な日付・未登録アカウントはエラー行になり、他の行は取り込む", () => {
    const d = ds();
    const bad = "date,account,followers\n2026-11-27,edu_acc,1\n2026-11-27,edu_acc,2\n2026-13-01,edu_acc,3\n2026-11-26,nobody,4\n2026-11-25,edu_acc,abc\n";
    const r = applyImport(d, "account_metrics", bad);
    expect(r.counts.insert).toBe(1);
    expect(r.counts.error).toBe(4);
    expect(r.rows[1].messages[0]).toContain("重複");
    expect(d.account_daily_metrics).toHaveLength(1);
  });
  it("必須列がなければ全体をエラーにする", () => {
    const r = applyImport(ds(), "account_metrics", "foo,bar\n1,2\n");
    expect(r.fatal).toContain("必須の列");
  });
});

describe("投稿の取込", () => {
  const csv = "posted_at,account,format,genre,title,url,external_id,measured_on,views,reach,likes,comments,saves,shares,profile_visits,follows\n" +
    "2026-11-20 07:00,edu_acc,リール,授業,板書,https://www.instagram.com/p/AAA/?igsh=1,,2026-11-27,3000,2000,100,5,40,10,,\n";

  it("投稿と指標を登録し、計測日ごとに履歴を残す", () => {
    const d = ds();
    applyImport(d, "posts", csv);
    expect(d.posts).toHaveLength(1);
    expect(d.posts[0].format).toBe("reel");
    expect(d.post_metrics).toHaveLength(6); // 空欄2つは未取得
    applyImport(d, "posts", csv.replace("2026-11-27,3000", "2026-11-28,3500"));
    expect(d.posts).toHaveLength(1); // URL（クエリ無視）で同一投稿と判定
    expect(d.post_metrics.filter((m) => m.metric === "views").map((m) => m.value).sort()).toEqual([3000, 3500]);
  });
  it("url も external_id も無い行はエラー", () => {
    const r = applyImport(ds(), "posts", "posted_at,account,format\n2026-11-20 07:00,edu_acc,reel\n");
    expect(r.counts.error).toBe(1);
  });
  it("計測日が投稿日より前ならエラー", () => {
    const r = applyImport(ds(), "posts", "posted_at,account,format,url,measured_on\n2026-11-20 07:00,edu_acc,reel,https://x.com/1,2026-11-19\n");
    expect(r.rows[0].messages.join()).toContain("計測日");
  });
});

describe("コンバージョンの取込", () => {
  it("実測・推定を区別して保存し、再取込で重複しない", () => {
    const d = ds();
    const csv = "date,campaign,stage,count,revenue_jpy,measurement\n2026-11-28,kansu-lp,line_signup,5,,measured\n2026-11-28,kansu-lp,line_signup,8,,estimated\n2026-11-28,kansu-lp,purchase,1,2980,measured\n";
    expect(applyImport(d, "conversions", csv).counts.insert).toBe(3);
    expect(applyImport(d, "conversions", csv).counts.unchanged).toBe(3);
    expect(d.conversion_events).toHaveLength(3);
  });
  it("count が空欄はエラー（0件は0と書く）", () => {
    const r = applyImport(ds(), "conversions", "date,campaign,stage,count\n2026-11-28,kansu-lp,line_signup,\n");
    expect(r.counts.error).toBe(1);
  });
});

it("テンプレートCSVは見出し行と例を含む", () => {
  expect(templateCsv("posts").split("\n")[0]).toContain("posted_at");
});

it("投稿URLの重複判定：クエリは無視し、パスの大文字・小文字は区別する", async () => {
  const { normalizeUrl } = await import("@/lib/store/upsert");
  expect(normalizeUrl("https://WWW.Instagram.com/p/AbC/?igsh=1")).toBe("www.instagram.com/p/AbC");
  expect(normalizeUrl("https://www.instagram.com/p/abc/")).not.toBe(normalizeUrl("https://www.instagram.com/p/AbC/"));
});

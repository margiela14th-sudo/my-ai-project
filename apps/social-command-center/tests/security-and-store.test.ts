import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { beforeAll, describe, expect, it } from "vitest";
import { rateLimitLogin, verifyPassword } from "@/lib/auth/password";
import { createSessionToken, verifySessionToken } from "@/lib/auth/session";
import { generateInsights, MIN_POSTS_FOR_ANALYSIS } from "@/lib/ai/rules";
import { generateDemoDataset } from "@/lib/demo/seed";
import { summarizeFunnel, buildUtmUrl } from "@/lib/funnel";
import { initialLiveDataset } from "@/lib/store/initial";

describe("認証", () => {
  const hash = execFileSync("node", [path.resolve(__dirname, "../scripts/hash-password.mjs"), "correct-horse-battery"], { encoding: "utf8" }).trim();
  it("ハッシュは平文を含まず、正しいパスワードだけ通る", () => {
    expect(hash).not.toContain("correct-horse");
    expect(hash).not.toContain("$"); // .env の変数展開で壊れない
    expect(verifyPassword("correct-horse-battery", hash)).toBe(true);
    expect(verifyPassword("wrong-password!!", hash)).toBe(false);
    expect(verifyPassword("x", undefined)).toBe(false);
    expect(verifyPassword("x", "plain-text")).toBe(false);
  });
  it("セッショントークン：正しい鍵で検証でき、改ざん・別の鍵は拒否", async () => {
    process.env.SESSION_SECRET = "a".repeat(40);
    const t = await createSessionToken();
    expect(await verifySessionToken(t)).toBe(true);
    expect(await verifySessionToken(t.slice(0, -2) + "xx")).toBe(false);
    expect(await verifySessionToken(undefined)).toBe(false);
    process.env.SESSION_SECRET = "b".repeat(40);
    expect(await verifySessionToken(t)).toBe(false);
  });
  it("秘密鍵が短いと発行しない", async () => {
    process.env.SESSION_SECRET = "short";
    await expect(createSessionToken()).rejects.toThrow();
    expect(await verifySessionToken("anything")).toBe(false);
  });
  it("ログイン試行は15分に10回まで", () => {
    const ip = "203.0.113.9";
    for (let i = 0; i < 10; i++) expect(rateLimitLogin(ip, 1000)).toBe(true);
    expect(rateLimitLogin(ip, 1000)).toBe(false);
    expect(rateLimitLogin(ip, 1000 + 16 * 60 * 1000)).toBe(true);
  });
});

describe("デモと実データの分離・保存", () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), "scc-"));
    process.env.DATA_DIR = dir;
  });

  it("デモデータはすべて source=demo で、名前に DEMO が付く", () => {
    const d = generateDemoDataset("2026-11-28");
    expect(d.mode).toBe("demo");
    expect(d.account_daily_metrics.every((m) => m.source === "demo")).toBe(true);
    expect(d.post_metrics.every((m) => m.source === "demo")).toBe(true);
    expect(d.social_accounts.every((a) => a.display_name.includes("DEMO"))).toBe(true);
  });
  it("実データの初期状態は初期3アカウントのみで数値は空", () => {
    const d = initialLiveDataset();
    expect(d.social_accounts.map((a) => a.category)).toEqual(["教育・先生向け", "起業・独立", "フォロワーシップコーチ（運動・脳トレ）"]);
    expect(d.account_daily_metrics).toHaveLength(0);
  });
  it("demo.json と live.json は別ファイルで、片方の変更がもう片方に及ばない", async () => {
    const { getDataset, mutate, _clearCache } = await import("@/lib/store/local");
    _clearCache();
    await getDataset("demo");
    await mutate("live", { action: "t", entity: "x", entity_id: null, detail: "" }, (ds) => {
      ds.social_accounts[0].display_name = "変更";
    });
    const live = JSON.parse(readFileSync(path.join(dir, "live.json"), "utf8"));
    const demo = JSON.parse(readFileSync(path.join(dir, "demo.json"), "utf8"));
    expect(live.social_accounts[0].display_name).toBe("変更");
    expect(demo.social_accounts[0].display_name).not.toBe("変更");
    expect(live.audit_logs.at(-1).action).toBe("t");
  });
  it("変更中に失敗したら保存しない（ロールバック）", async () => {
    const { getDataset, mutate } = await import("@/lib/store/local");
    const before = (await getDataset("live")).social_accounts.length;
    await expect(
      mutate("live", { action: "t", entity: "x", entity_id: null, detail: "" }, (ds) => {
        ds.social_accounts = [];
        throw new Error("失敗");
      }),
    ).rejects.toThrow("失敗");
    expect((await getDataset("live")).social_accounts.length).toBe(before);
    expect(existsSync(path.join(dir, "live.json"))).toBe(true);
  });
});

describe("AI編集長（ルールベース）", () => {
  it("データが無ければ「データ不足」を返し、推測しない", () => {
    const out = generateInsights(initialLiveDataset());
    expect(out[0].kind).toBe("data_gap");
    expect(out.some((i) => i.kind === "top_common")).toBe(false);
    expect(out[0].body).toContain(String(MIN_POSTS_FOR_ANALYSIS));
  });
  it("十分なデータがあれば、すべての提案に期間とKPIの根拠が付く", () => {
    const d = generateDemoDataset("2026-11-28");
    const out = generateInsights(d);
    const kinds = out.map((i) => i.kind);
    expect(kinds).toContain("top_common");
    expect(kinds).toContain("weekly_review");
    for (const i of out) {
      expect(i.evidence.period.from <= i.evidence.period.to).toBe(true);
      expect(i.evidence.kpis.length).toBeGreaterThan(0);
    }
    const top = out.find((i) => i.kind === "top_common")!;
    const ids = new Set(d.posts.map((p) => p.id));
    expect(top.evidence.post_ids.every((id) => ids.has(id))).toBe(true); // 実在する投稿だけを根拠にする
  });
});

describe("集客ファネル", () => {
  it("実測と推定を合算せず、移行率は両方実測のときだけ", () => {
    const ev = (stage: "link_click" | "material_download" | "line_signup", count: number, measurement: "measured" | "estimated") =>
      ({ id: stage + measurement, date: "2026-11-28", campaign_id: "c", stage, count, revenue_jpy: null, measurement, source: "manual", note: "", created_at: "" }) as const;
    const s = summarizeFunnel([ev("link_click", 100, "measured"), ev("material_download", 25, "measured"), ev("line_signup", 10, "estimated")], null, "2026-11-01", "2026-11-30");
    expect(s.stages.link_click.measured).toBe(100);
    expect(s.stepRates.material_download).toBe(25);
    expect(s.stages.line_signup.measured).toBeNull();
    expect(s.stages.line_signup.estimated).toBe(10);
    expect(s.stepRates.line_signup).toBeNull();
    expect(s.revenueMeasured).toBeNull();
  });
  it("UTM付きURLを作る", () => {
    const u = buildUtmUrl({ destination_url: "https://example.com/lp?a=1", utm_source: "instagram", utm_medium: "social", utm_campaign: "", utm_content: "reel_1", code: "kansu" });
    expect(u).toBe("https://example.com/lp?a=1&utm_source=instagram&utm_medium=social&utm_campaign=kansu&utm_content=reel_1");
    expect(buildUtmUrl({ destination_url: "not a url", utm_source: "", utm_medium: "", utm_campaign: "", utm_content: "", code: "x" })).toBeNull();
  });
});

// 画面の通し確認（Playwright）。起動中のアプリに対して実行する。
//   BASE_URL=http://localhost:3100 E2E_PASSWORD='...' npm run test:e2e
// 確認内容：未ログインの拒否／ログイン／全画面の表示（スマホ・PC）／横スクロールなし／
//           コンソールエラーなし／DEMO表示／CSV取込のプレビュー・本取込・再取込で重複なし／カンバンの移動
import { createRequire } from "node:module";
// Playwright はプロジェクトの依存に入れていれば import、無ければ環境のものを使う
const { chromium, devices } = createRequire(import.meta.url)("playwright");
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const PW = process.env.E2E_PASSWORD;
if (!PW) {
  console.error("E2E_PASSWORD を指定してください");
  process.exit(1);
}
const SHOTS = new URL("./screenshots/", import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });
const PAGES = ["/", "/accounts", "/analytics", "/posts", "/editorial", "/editorial?view=calendar", "/funnel", "/ai-editor", "/reports", "/settings"];
let failures = 0;
const check = (cond, msg) => {
  console.log(`${cond ? "✓" : "✗"} ${msg}`);
  if (!cond) failures++;
};

const browser = await chromium.launch();

// 1. 未ログイン
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(BASE + "/posts");
  check(page.url().endsWith("/login"), "未ログインは /login へ転送");
  const api = await ctx.request.get(BASE + "/api/v1/export?type=posts");
  check(api.status() === 401, "未ログインの API は 401");
  const bad = await ctx.request.post(BASE + "/api/auth/login", { data: { password: "wrong-password" } });
  check(bad.status() === 401, "間違ったパスワードは 401");
  await ctx.close();
}

async function login(ctx) {
  const page = await ctx.newPage();
  await page.goto(BASE + "/login");
  await page.fill("#password", PW);
  await page.click("button[type=submit]");
  await page.waitForURL(BASE + "/");
  return page;
}

for (const [name, opts] of [["mobile", devices["iPhone 13"]], ["desktop", { viewport: { width: 1440, height: 900 } }]]) {
  const ctx = await browser.newContext({ ...opts, locale: "ja-JP", timezoneId: "Asia/Tokyo" });
  const page = await login(ctx);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  // DEMO に切り替え
  await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: "DEMO" }).click()]);
  await page.getByText("DEMO 表示中").waitFor();
  check(true, `[${name}] DEMO バナー表示`);

  for (const p of PAGES) {
    const res = await page.goto(BASE + p, { waitUntil: "networkidle" });
    check(res.status() === 200, `[${name}] ${p} が表示される`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 1, `[${name}] ${p} 横スクロールなし（はみ出し ${overflow}px）`);
    await page.screenshot({ path: `${SHOTS}${name}_${p.replace(/[/?=]/g, "_") || "home"}.png`, fullPage: false });
  }
  const unob = await page.goto(BASE + "/accounts").then(() => page.locator(".unobtained").count());
  check(unob > 0, `[${name}] 欠損データが「未取得」と表示される（${unob}箇所）`);
  check(errors.length === 0, `[${name}] コンソールエラーなし ${errors.slice(0, 3).join(" | ")}`);
  await ctx.close();
}

// 実データモードで CSV取込と企画の移動
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await login(ctx);
  // 新しいブラウザは実データが既定。念のため明示的に切り替え、再読み込みの完了を待つ
  await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: "実データ" }).click()]);
  await page.locator('button[aria-pressed="true"]', { hasText: "実データ" }).waitFor();
  // アカウントのハンドルを設定
  await page.goto(BASE + "/accounts");
  await page.locator("details summary", { hasText: "アカウント情報を編集" }).first().click();
  const form = page.locator("details[open] form").first();
  await form.locator("input[name=handle]").fill("e2e_edu");
  await form.getByRole("button", { name: "変更を保存" }).click();
  await page.locator("details[open] form[data-result=ok]").first().waitFor();

  const csv = "日付,アカウント,フォロワー数,リーチ\n2026-11-01,@e2e_edu,100,50\n2026-11-02,@e2e_edu,105,\n2026-11-02,@e2e_edu,106,1\n";
  const r1 = await ctx.request.post(BASE + "/api/v1/import", { data: { kind: "account_metrics", csv, commit: false }, headers: { origin: BASE } });
  const p1 = await r1.json();
  check(p1.preview && p1.report.counts.insert === 2 && p1.report.counts.error === 1, "CSVプレビュー：新規2・ファイル内重複エラー1");
  const r2 = await ctx.request.post(BASE + "/api/v1/import", { data: { kind: "account_metrics", csv, commit: true }, headers: { origin: BASE } });
  check((await r2.json()).report.counts.insert === 2, "CSV本取込：2行保存");
  const r3 = await ctx.request.post(BASE + "/api/v1/import", { data: { kind: "account_metrics", csv, commit: true }, headers: { origin: BASE } });
  check((await r3.json()).report.counts.unchanged === 2, "同じCSVの再取込は重複しない（変更なし2）");
  const r4 = await ctx.request.post(BASE + "/api/v1/import", { data: { kind: "account_metrics", csv, commit: true }, headers: { origin: "https://evil.example" } });
  check(r4.status() === 403, "別サイトからの取込は 403");

  // UIからのCSVプレビュー
  await page.goto(BASE + "/settings");
  await page.setInputFiles("input[type=file]", { name: "t.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByText("プレビュー（まだ保存していません）").waitFor();
  check(await page.getByText("変更なし（重複） 2").isVisible(), "UIのプレビューに重複判定が表示される");

  // 企画を作ってステータスを変更
  await page.goto(BASE + "/editorial");
  await page.getByRole("button", { name: "＋ 企画を追加" }).click();
  await page.locator("dialog, [role=dialog]").locator("input[name=title]").fill("E2Eテスト企画");
  await page.getByRole("button", { name: "企画を保存" }).click();
  await page.locator("[role=dialog] form[data-result=ok]").waitFor();
  await page.getByRole("button", { name: "閉じる" }).click();
  const card = page.locator("article", { hasText: "E2Eテスト企画" });
  await card.locator("select").selectOption("script");
  await page.waitForTimeout(800);
  await page.reload();
  const col = page.locator("section[aria-label=台本作成]");
  check(await col.getByText("E2Eテスト企画").isVisible(), "企画のステータス変更が保存される");
  await page.locator("article", { hasText: "E2Eテスト企画" }).locator("select").selectOption("published");
  const blocked = await page.getByRole("alert").filter({ hasText: "公開済みにするには" }).waitFor({ timeout: 5000 }).then(() => true, () => false);
  check(blocked && (await col.getByText("E2Eテスト企画").isVisible()), "投稿URLなしで公開済みにできない（元の列に戻る）");
  await ctx.close();
}

await browser.close();
console.log(failures ? `\n${failures}件の失敗` : "\nすべて成功");
process.exit(failures ? 1 : 0);

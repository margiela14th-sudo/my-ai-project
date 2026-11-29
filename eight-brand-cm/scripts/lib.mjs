// 静的ファイル配信と Playwright による PNG 書き出し（preview サーバーと CLI で共用）
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const CONTENT_PATH = path.join(ROOT, "content", "scenes.json");
export const FORMATS = { carousel: { w: 1080, h: 1350 }, reel: { w: 1080, h: 1920 } };

const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".ttf": "font/ttf", ".png": "image/png",
  ".md": "text/markdown; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".csv": "text/csv; charset=utf-8" };

export function loadPlaywright() {
  const require = createRequire(import.meta.url);
  try { return require("playwright"); } catch (e) {
    throw new Error("Playwright が見つかりません。このフォルダで `npm install` と `npx playwright install chromium` を実行してください。");
  }
}

// ROOT 配下の静的ファイルを返す。extra(req,res) が true を返したらそちらで処理済み
export function createServer(extra) {
  return http.createServer(async (req, res) => {
    try {
      if (extra && (await extra(req, res))) return;
      const url = new URL(req.url, "http://localhost");
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith("/")) rel += "index.html";
      const file = path.join(ROOT, path.normalize(rel));
      if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
      const data = await fs.readFile(file);
      res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store" });
      res.end(data);
    } catch (e) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
    }
  });
}

export function listen(server, port = 0) {
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server.address().port)));
}

/**
 * content（scenes.json と同じ形）を PNG に書き出す
 * @param {object} opt { content, baseUrl, formats, ids, write, returnData }
 * @returns [{ format, name, path, width, height, problems, dataUrl? }]
 */
export async function exportImages({ content, baseUrl, formats = ["carousel", "reel"], ids = null, write = true, returnData = false, log = () => {} }) {
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const results = [];
  try {
    for (const format of formats) {
      const { w, h } = FORMATS[format];
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
      await ctx.addInitScript((state) => { window.__EIGHT_STATE__ = state; }, content);
      const page = await ctx.newPage();
      const outDir = path.join(ROOT, "outputs", format);
      if (write) await fs.mkdir(outDir, { recursive: true });
      for (let i = 0; i < content.scenes.length; i++) {
        const scene = content.scenes[i];
        if (ids && !ids.includes(scene.id)) continue;
        const name = String(i + 1).padStart(2, "0") + ".png";
        await page.goto(`${baseUrl}/index.html?render=${format}&id=${scene.id}`);
        await page.waitForFunction(() => window.__EIGHT_READY__ || window.__EIGHT_ERROR__, null, { timeout: 30000 });
        const err = await page.evaluate(() => window.__EIGHT_ERROR__);
        if (err) throw new Error(`SCENE ${scene.id}: ${err}`);
        const check = await page.evaluate(() => window.__EIGHT_CHECK__);
        const buf = await page.locator("#render-frame").screenshot({ type: "png", animations: "disabled" });
        const file = path.join(outDir, name);
        if (write) await fs.writeFile(file, buf);
        const problems = [...check.problems];
        if (!check.fontOk) problems.push("指定フォントで描画できていない可能性");
        results.push({ format, name, path: path.relative(ROOT, file), width: w, height: h, problems, minFontPx: check.minFontPx, shrink: check.fit.shrink,
          ...(returnData ? { dataUrl: "data:image/png;base64," + buf.toString("base64") } : {}) });
        log(`${format}/${name}${problems.length ? "  ⚠ " + problems.join(" / ") : ""}`);
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  // リール素材には CapCut 用のタイムライン（表示時間）を添える
  if (write && formats.includes("reel") && !ids) {
    let t = 0;
    const rows = ["file,scene,start_sec,duration_sec,end_sec,text"];
    content.scenes.forEach((s, i) => {
      const d = Number(s.duration);
      const text = [...s.lines, s.signature || ""].filter(Boolean).join(" ").replace(/"/g, '""');
      rows.push(`${String(i + 1).padStart(2, "0")}.png,${s.id},${t},${d},${t + d},"${text}"`);
      t += d;
    });
    await fs.writeFile(path.join(ROOT, "outputs", "reel", "timeline.csv"), "﻿" + rows.join("\n") + "\n");
  }
  return results;
}

// 全ページを書き出して検証する
//   node scripts/export.mjs                 … カルーセル18枚＋リール18枚
//   node scripts/export.mjs --format reel   … リールだけ
//   node scripts/export.mjs --ids 5,10      … 指定シーンだけ
import fs from "node:fs/promises";
import path from "node:path";
import { ROOT, CONTENT_PATH, FORMATS, createServer, listen, exportImages } from "./lib.mjs";

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const formats = opt("--format") ? [opt("--format")] : ["carousel", "reel"];
const ids = opt("--ids") ? opt("--ids").split(",").map(Number) : null;

const content = JSON.parse(await fs.readFile(CONTENT_PATH, "utf8"));
const server = createServer();
const port = await listen(server);
let failed = false;
try {
  const results = await exportImages({ content, baseUrl: `http://127.0.0.1:${port}`, formats, ids, log: (m) => console.log("  " + m) });
  if (!ids) {
    // 不要な古い連番（シーン数を減らした場合）を削除し、枚数・サイズ・連番を検証
    for (const format of formats) {
      const dir = path.join(ROOT, "outputs", format);
      const want = content.scenes.map((_, i) => String(i + 1).padStart(2, "0") + ".png");
      for (const f of await fs.readdir(dir)) if (/^\d+\.png$/.test(f) && !want.includes(f)) await fs.rm(path.join(dir, f));
      const pngs = (await fs.readdir(dir)).filter((f) => f.endsWith(".png")).sort();
      const sizesOk = await Promise.all(pngs.map(async (f) => {
        const b = await fs.readFile(path.join(dir, f));
        return b.readUInt32BE(16) === FORMATS[format].w && b.readUInt32BE(20) === FORMATS[format].h;
      }));
      const seqOk = JSON.stringify(pngs) === JSON.stringify(want);
      const ok = seqOk && sizesOk.every(Boolean);
      if (!ok) failed = true;
      console.log(`${ok ? "OK" : "NG"} ${format}: ${pngs.length}枚 / 連番${seqOk ? "欠番なし" : "に欠番・余分あり"} / サイズ ${sizesOk.every(Boolean) ? `すべて ${FORMATS[format].w}×${FORMATS[format].h}` : "不一致あり"}`);
    }
  }
  const probs = results.filter((r) => r.problems.length);
  const minFont = Math.min(...results.map((r) => r.minFontPx));
  console.log(`最小の文字サイズ: ${minFont.toFixed(1)}px（1080px 幅）`);
  console.log(probs.length ? `NG はみ出し・重なり: ${probs.length}件` : "OK はみ出し・重なり・フォント: 問題なし");
  if (probs.length) failed = true;
  console.log(`合計 ${results.length} 枚を書き出しました → outputs/`);
} finally {
  server.close();
}
process.exit(failed ? 1 : 0);

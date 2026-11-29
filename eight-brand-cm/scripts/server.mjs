// プレビュー用のローカルサーバー: npm run preview → http://127.0.0.1:5180/
//   POST /api/save   … 編集した原稿を content/scenes.json に保存
//   POST /api/export … Playwright で PNG を書き出す（outputs/ に保存）
import fs from "node:fs/promises";
import { CONTENT_PATH, createServer, listen, exportImages } from "./lib.mjs";

const PORT = Number(process.env.PORT || 5180);
let baseUrl = "";

async function readJson(req) {
  let body = "";
  for await (const chunk of req) { body += chunk; if (body.length > 5e6) throw new Error("too large"); }
  return JSON.parse(body);
}
function valid(content) {
  return content && content.settings && Array.isArray(content.scenes) && content.scenes.every((s) => Array.isArray(s.lines) && Number.isFinite(Number(s.id)));
}
const send = (res, code, obj) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }); res.end(JSON.stringify(obj)); };

let busy = false;
const server = createServer(async (req, res) => {
  if (req.method !== "POST") return false;
  const url = new URL(req.url, "http://localhost");
  try {
    if (url.pathname === "/api/save") {
      const content = await readJson(req);
      if (!valid(content)) return send(res, 400, { error: "原稿の形式が正しくありません" }), true;
      await fs.writeFile(CONTENT_PATH, JSON.stringify(content, null, 2) + "\n");
      send(res, 200, { ok: true });
      return true;
    }
    if (url.pathname === "/api/export") {
      if (busy) return send(res, 409, { error: "書き出し中です。終わるまでお待ちください" }), true;
      const { content, ids, formats, returnData } = await readJson(req);
      if (!valid(content)) return send(res, 400, { error: "原稿の形式が正しくありません" }), true;
      busy = true;
      try {
        const files = await exportImages({ content, baseUrl, ids, formats, returnData, log: (m) => console.log("  " + m) });
        send(res, 200, { files });
      } finally { busy = false; }
      return true;
    }
  } catch (e) {
    send(res, 500, { error: String(e.message || e) });
    return true;
  }
  return false;
});

const port = await listen(server, PORT);
baseUrl = `http://127.0.0.1:${port}`;
console.log(`EIGHT ブランドCM プレビュー: ${baseUrl}/`);
console.log("終了するには Ctrl+C");

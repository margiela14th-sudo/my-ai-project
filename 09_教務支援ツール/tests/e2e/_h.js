// 共通：ブラウザー起動・結果の記録・外部通信とエラーの監視
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const OUT = process.env.OUT || path.join(require('os').tmpdir(), 'kyomu-e2e'); fs.mkdirSync(OUT, { recursive: true });
exports.OUT = OUT; exports.C = require('../../src/core.js');
exports.run = async (name, f, o) => {
  const b = await chromium.launch(), cx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, ...o }), p = await cx.newPage(); let ng = 0, n = 0; const bad = [];
  p.on('pageerror', e => bad.push('ERR ' + e.message)); p.on('request', r => /^(https?|wss?):/.test(r.url()) && bad.push('NET ' + r.url()));
  const ok = (v, m, x) => { n++; if (!v) { ng++; console.log('  NG', m, x === undefined ? '' : JSON.stringify(x)); } };
  const start = async (sample, fy = 2026) => { await p.goto('file://' + path.resolve(__dirname, '../../教務らくらく連動メーカーDX.html')); await p.fill('#n-fy', '' + fy); await p.click(`[data-x=${sample ? 'sample' : 'ok'}]`); await p.waitForSelector('[data-v=month]'); };
  const print = async (file, set) => { await p.click('[data-a=print]'); if (set) await set(); await p.waitForTimeout(100); const q = await p.evaluate(() => window.__pv), w = await p.textContent('#pvw'); const f = path.join(OUT, file + '.pdf'); await p.pdf({ path: f, preferCSSPageSize: true }); await p.click('[data-pv=close]'); return { q, w, f }; };
  try { await f({ p, ok, start, print, b }); } catch (e) { ng++; console.log('  例外', e.message.slice(0, 600)); }
  ok(!bad.length, 'JSエラー・外部通信なし', bad.slice(0, 5)); console.log(`${name}：${n - ng}/${n} 合格`); await b.close(); process.exit(ng ? 1 : 0);
};

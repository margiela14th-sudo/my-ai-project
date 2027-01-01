/* 資料の読み取り（すべて端末内で処理。通信しない） */
(function () {
'use strict';
const C = Core, h = Print.h, $ = s => document.querySelector(s);
const b64 = id => { const s = atob(document.getElementById(id).textContent.trim()), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
const gz = id => Lib.gunzipSync(b64(id)), txt = a => new TextDecoder().decode(a), url = (s, t) => URL.createObjectURL(new Blob([s], { type: t || 'text/javascript' }));
const mkc = (w, hh) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(hh); return c; }, ctx = c => c.getContext('2d', { willReadFrequently: true });
const tick = () => new Promise(r => setTimeout(r, 0));

/* ---------- 画像：二値化・台形補正・罫線 ---------- */
function grayOf(c) { const d = ctx(c).getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(c.width * c.height); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8; return g; }
function binary(g, W, H, lim) { /* 周囲の明るさとの比較なので、影のある写真でも線と文字が残る */
  const S = new Float64Array((W + 1) * (H + 1)); for (let y = 0; y < H; y++) { let r = 0; for (let x = 0; x < W; x++) { r += g[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + r; } }
  const b = new Uint8Array(W * H), n = new Uint8ClampedArray(W * H), s = Math.max(12, Math.round(Math.max(W, H) / 60));
  for (let y = 0; y < H; y++) { const y0 = Math.max(0, y - s), y1 = Math.min(H, y + s + 1); for (let x = 0; x < W; x++) { const x0 = Math.max(0, x - s), x1 = Math.min(W, x + s + 1), m = (S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0]) / ((y1 - y0) * (x1 - x0)), v = g[y * W + x]; b[y * W + x] = v < m * (lim || 0.86) - 3 ? 1 : 0; n[y * W + x] = v / (m * 0.96 + 1) * 250; } } return { b, n };
}
/* いちばん大きくつながった線のかたまり＝表の枠。その四隅を返す */
function corners(b, W, H) {
  const lab = new Int32Array(W * H), st = new Int32Array(W * H); const all = []; let id = 0;
  for (let i = 0; i < b.length; i++) { if (!b[i] || lab[i]) continue; let n = 0, sp = 0; st[sp++] = i; lab[i] = ++id; const q = { x0: W, x1: 0, y0: H, y1: 0, tl: [1e9], tr: [-1e9], br: [-1e9], bl: [1e9] };
    while (sp) { const p = st[--sp], x = p % W, y = (p / W) | 0; n++; if (x < q.x0) q.x0 = x; if (x > q.x1) q.x1 = x; if (y < q.y0) q.y0 = y; if (y > q.y1) q.y1 = y; if (x + y < q.tl[0]) q.tl = [x + y, x, y]; if (x - y > q.tr[0]) q.tr = [x - y, x, y]; if (x + y > q.br[0]) q.br = [x + y, x, y]; if (x - y < q.bl[0]) q.bl = [x - y, x, y]; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const k = Y * W + X; if (b[k] && !lab[k]) { lab[k] = id; st[sp++] = k; } } }
    q.a = (q.x1 - q.x0) * (q.y1 - q.y0); q.n = n; if (n > 400) all.push(q); }
  /* 月ごとに表が離れている様式もあるので、表らしい大きさのかたまりをすべて含む四隅にする */
  const cand = all.filter(q => q.a > W * H * 0.03), tab = cand.filter(q => !cand.some(z => z !== q && z.x0 > q.x0 && z.x1 < q.x1 && z.y0 > q.y0 && z.y1 < q.y1 && z.a > q.a * 0.12)); /* 中に別の表がある＝用紙のふちなので除く */
  const big = Math.max(0, ...tab.map(q => q.a)), use = tab.filter(q => q.a > W * H * 0.03 && q.a > big * 0.12 && q.y1 - q.y0 > H * 0.1); if (!use.length || use.reduce((a, q) => a + q.a, 0) < W * H * 0.12) return null;
  const pk = (k, s) => use.reduce((m, q) => (q[k][0] - m[0]) * s > 0 ? q[k] : m, use[0][k]).slice(1); return [pk('tl', -1), pk('tr', 1), pk('br', 1), pk('bl', -1)];
}
function homography(from, to) { const A = []; from.forEach(([x, y], i) => { const [u, v] = to[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); }); for (let i = 0; i < 8; i++) { let p = i; for (let r = i; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; for (let r = 0; r < 8; r++) { if (r === i) continue; const f = A[r][i] / A[i][i]; for (let c = i; c < 9; c++) A[r][c] -= f * A[i][c]; } } return A.map((r, i) => r[8] / r[i]).concat(1); }
function rectify(c, q) {
  const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); let w = Math.max(D(q[0], q[1]), D(q[3], q[2])), hh = Math.max(D(q[0], q[3]), D(q[1], q[2])); const s = Math.min(2.2, 2700 / Math.max(w, hh)); w *= s; hh *= s;
  const mx = 14, mt = Math.round(hh * 0.11), W = Math.round(w + 2 * mx), H = Math.round(hh + mt + mx), m = homography([[mx, mt], [mx + w, mt], [mx + w, mt + hh], [mx, mt + hh]], q), o = mkc(W, H), src = ctx(c).getImageData(0, 0, c.width, c.height).data, im = ctx(o).createImageData(W, H), d = im.data, cw = c.width, ch = c.height;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const z = m[6] * x + m[7] * y + 1, u = (m[0] * x + m[1] * y + m[2]) / z, v = (m[3] * x + m[4] * y + m[5]) / z, k = (y * W + x) * 4; d[k + 3] = 255; if (u < 0 || v < 0 || u >= cw - 1 || v >= ch - 1) { d[k] = d[k + 1] = d[k + 2] = 245; continue; } const ix = u | 0, iy = v | 0, fx = u - ix, fy = v - iy, p = (iy * cw + ix) * 4; for (let j = 0; j < 3; j++) d[k + j] = (src[p + j] * (1 - fx) + src[p + 4 + j] * fx) * (1 - fy) + (src[p + cw * 4 + j] * (1 - fx) + src[p + cw * 4 + 4 + j] * fx) * fy; }
  ctx(o).putImageData(im, 0, 0); return o;
}
function lineMask(b, W, H, hor) { /* 太さ方向に1画素ゆるめ、長く続く部分だけを線とみなす */
  const N = hor ? H : W, L = hor ? W : H, at = hor ? (i, j) => i * W + j : (i, j) => j * W + i, m = new Uint8Array(W * H), cov = new Float64Array(N), min = Math.max(36, L / 45);
  for (let i = 1; i < N - 1; i++) { let s = -1, last = -9; const end = () => { if (s >= 0 && last - s >= min) { for (let j = s; j <= last; j++) m[at(i, j)] = 1; cov[i] += last - s; } s = -1; }; for (let j = 0; j < L; j++) { if (b[at(i, j)] || b[at(i - 1, j)] || b[at(i + 1, j)]) { if (s < 0) s = j; else if (j - last > 4) { end(); s = j; } last = j; } } end(); } return { m, cov };
}
function peaks(cov, frac, near) { const mx = Math.max(...cov), t = mx * frac, r = []; let s = -1; for (let i = 0; i <= cov.length; i++) { if (i < cov.length && cov[i] >= t) { if (s < 0) s = i; } else if (s >= 0) { let a = 0, w = 0; for (let j = s; j < i; j++) { a += j * cov[j]; w += cov[j]; } const c = a / w; if (r.length && c - r[r.length - 1] < near) r[r.length - 1] = (r[r.length - 1] + c) / 2; else r.push(c); s = -1; } } return r; }
function findGrid(b, W, H) {
  const hz = lineMask(b, W, H, true), vt = lineMask(b, W, H, false), ys = peaks(hz.cov, 0.3, 9), xs = peaks(vt.cov, 0.25, 9); if (xs.length < 3 || ys.length < 6) return null;
  const R = ys.length - 1, K = xs.length - 1, own = Array.from({ length: R * K }, (_, i) => i), find = i => own[i] === i ? i : own[i] = find(own[i]), uni = (a, c) => { a = find(a); c = find(c); own[Math.max(a, c)] = Math.min(a, c); };
  const has = (m, hor, p, a, z) => { a += 4; z -= 4; let n = 0, t = 0; for (let j = Math.round(a); j < z; j += 2) { t++; for (let k = -5; k <= 5; k++) { const q = Math.round(p) + k; if (m[hor ? q * W + j : j * W + q]) { n++; break; } } } return !t || n / t > 0.45; };
  for (let r = 0; r < R; r++) for (let c = 0; c < K; c++) { if (r + 1 < R && !has(hz.m, true, ys[r + 1], xs[c], xs[c + 1])) uni(r * K + c, (r + 1) * K + c); if (c + 1 < K && !has(vt.m, false, xs[c + 1], ys[r], ys[r + 1])) uni(r * K + c, r * K + c + 1); }
  const box = {}; for (let i = 0; i < R * K; i++) { const k = find(i), r = (i / K) | 0, c = i % K, q = box[k] = box[k] || { r0: r, r1: r, c0: c, c1: c }; q.r0 = Math.min(q.r0, r); q.r1 = Math.max(q.r1, r); q.c0 = Math.min(q.c0, c); q.c1 = Math.max(q.c1, c); }
  const cells = Object.values(box).map(q => ({ ...q, rect: [xs[q.c0], ys[q.r0], xs[q.c1 + 1], ys[q.r1 + 1]] })); return { xs, ys, R, K, cells };
}
function toGrid(g, head) { /* セルの結合を反映した表にする。1行目は表の上の文字 */
  const out = Array.from({ length: g.R + 1 }, () => Array.from({ length: g.K }, () => ({ t: '' })));
  (head || []).forEach(w => { const x = (w.rect[0] + w.rect[2]) / 2; let c = g.xs.findIndex((a, i) => x >= a && x < g.xs[i + 1]); if (c < 0 || c >= g.K) c = x < g.xs[0] ? 0 : g.K - 1; const z = out[0][c]; z.t = (z.t ? z.t + ' ' : '') + w.t; });
  g.cells.forEach(q => { for (let r = q.r0; r <= q.r1; r++) for (let c = q.c0; c <= q.c1; c++) out[r + 1][c] = { t: q.t || '', conf: q.conf, fixed: q.fixed, rect: q.rect, covered: q.r0 === q.r1 && q.c0 === q.c1 ? '' : `${q.r0 + 1},${q.c0}`, rs: q.r1 - q.r0 + 1 }; }); return out;
}
/* 罫線のない資料：文字の位置から行と列を組み立てる */
function cluster(ws, W) {
  if (ws.length < 8) return null; const it = [...ws].sort((a, b) => (a.rect[1] + a.rect[3]) - (b.rect[1] + b.rect[3])), hs = it.map(w => w.rect[3] - w.rect[1]).sort((a, b) => a - b), mh = hs[hs.length >> 1], rows = []; it.forEach(w => { const y = (w.rect[1] + w.rect[3]) / 2, l = rows[rows.length - 1]; if (l && Math.abs(l.y - y) < mh * 0.6) { l.w.push(w); l.y = (l.y * (l.w.length - 1) + y) / l.w.length; } else rows.push({ y, w: [w] }); });
  const body = rows.filter(r => r.w.length >= 2), cov = new Uint16Array(Math.ceil(W) + 2); body.forEach(r => r.w.forEach(w => { for (let x = Math.max(0, w.rect[0] | 0); x < w.rect[2] && x < cov.length; x++) cov[x]++; }));
  const lim = Math.max(0, Math.floor(body.length * 0.04)), cols = []; let s = -1, gap = 0; for (let x = 0; x < cov.length; x++) { if (cov[x] > lim) { if (s < 0) s = x; gap = 0; } else if (s >= 0 && ++gap > mh * 0.35) { cols.push([s, x - gap]); s = -1; } } if (s >= 0) cols.push([s, W]); if (cols.length < 2) return null;
  return rows.map(r => { const a = cols.map(() => ({ t: '' })); r.w.sort((x, y) => x.rect[0] - y.rect[0]).forEach(w => { const c = w.rect[0] + Math.min(mh / 2, (w.rect[2] - w.rect[0]) / 2); let k = cols.findIndex(q => c <= q[1]); if (k < 0) k = cols.length - 1; const z = a[k]; if (z.t) { z.t += (w.rect[0] - z.rect[2] > mh ? '  ' : '') + w.t; z.conf = Math.min(z.conf, w.conf); z.rect = [z.rect[0], Math.min(z.rect[1], w.rect[1]), w.rect[2], Math.max(z.rect[3], w.rect[3])]; } else Object.assign(z, { t: w.t, conf: w.conf, rect: w.rect.slice() }); }); return a; });
}

/* ---------- OCR ---------- */
let pool = null;
async function ocrPool() {
  if (pool) return pool; const core = txt(gz('a-core')), wk = txt(gz('a-tw')), data = gz('a-jpn'), u = url(core + '\n;self.TesseractCore=TesseractCore;\n' + wk), n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
  pool = await Promise.all(Array.from({ length: n }, async () => { const w = await Lib.Tesseract.createWorker([{ code: 'jpn', data: data.slice() }], 1, { workerPath: u, workerBlobURL: false, corePath: 'x.js', gzip: false, cacheMethod: 'none' }); w._p = ''; return w; })); return pool;
}
/* OCRが字間に入れる空白を除き、時刻・期間の「～」の読み誤りを直す */
const tidy = s => s.replace(/[|｜]/g, '').replace(/[ \t]+/g, ' ').replace(/(?<![A-Za-z]) | (?![A-Za-z])/g, '').trim();
const wave = s => s.replace(/(\d{1,2}:\d\d)[^\d]{0,3}(\d{1,2}:\d\d)/g, '$1～$2').replace(/([(（])[^\d\n()（）]{1,2}(\d{1,2}[\/月]\d{1,2}|\d{1,2}日)/g, '$1～$2');
async function recog(w, canvas, psm, white, blocks) { const k = psm + white; if (w._p !== k) { await w.setParameters({ tessedit_pageseg_mode: String(psm), tessedit_char_whitelist: white }); w._p = k; } return (await w.recognize(canvas, {}, { text: true, blocks: !!blocks })).data; }
/* 文字のある範囲だけを切り出す */
function crop(pg, r, scale) {
  const { b, norm, W } = pg, x0 = Math.ceil(r[0]) + 5, y0 = Math.ceil(r[1]) + 5, x1 = Math.floor(r[2]) - 5, y1 = Math.floor(r[3]) - 5; if (x1 - x0 < 6 || y1 - y0 < 6) return null; const px = new Uint16Array(x1 - x0), py = new Uint16Array(y1 - y0); let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (b[y * W + x]) { px[x - x0]++; py[y - y0]++; n++; } if (n < 14) return null;
  const e = (a, t) => { let i = 0, j = a.length - 1; while (i < j && a[i] <= t) i++; while (j > i && a[j] <= t) j--; return [i, j]; }, [a, z] = e(px, 0), [c, d] = e(py, 0), w = z - a + 1, hh = d - c + 1; if (w < 3 || hh < 6) return null;
  const P = 14, o = mkc(w * scale + 2 * P, hh * scale + 2 * P), g = ctx(o); g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); g.imageSmoothingQuality = 'high'; g.drawImage(norm, x0 + a, y0 + c, w, hh, P, P, w * scale, hh * scale);
  const segs = []; { let st = 0, g0 = 0; for (let i = a; i <= z; i++) { if (px[i]) g0 = 0; else if (++g0 === Math.round(hh * 0.85)) { segs.push([st, i - a - g0 + 1]); let k = i; while (!px[k]) k++; i = k; st = k - a; g0 = 0; } } segs.push([st, w]); }
  let ln = 0, on = false; for (let i = c; i <= d; i++) { const q = py[i] > 0; if (q && !on) ln++; on = q; } return { o, hh, w, wide: w / (x1 - x0), ln, segs: ln === 1 && segs.length < 6 ? segs : [] , P, scale };
}
/* 1つの欄で大きく離れて書かれた語は、別々に読む */
async function parts(w, im) { const T = [], cf = []; for (const [a, z] of im.segs) { const c = mkc((z - a) * im.scale + 2 * im.P, im.o.height), g = ctx(c); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im.o, im.P + a * im.scale, 0, (z - a) * im.scale, c.height, im.P, 0, (z - a) * im.scale, c.height); const d = await recog(w, c, 7, '', false); T.push(tidy(d.text)); cf.push(d.confidence); } return { text: T.filter(Boolean).join('\n'), confidence: Math.min(...cf) }; }
async function readImage(canvas, say, stop) {
  let c = canvas; const k = Math.min(1, 3000 / Math.max(c.width, c.height)); if (k < 1) { const n = mkc(c.width * k, c.height * k), g = ctx(n); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, n.width, n.height); c = n; }
  say('表の枠を探しています'); await tick(); let bi = binary(grayOf(c), c.width, c.height); const q = corners(bi.b, c.width, c.height); if (q) { c = rectify(c, q); bi = binary(grayOf(c), c.width, c.height); } await tick();
  const W = c.width, H = c.height, norm = mkc(W, H), im = ctx(norm).createImageData(W, H); for (let i = 0; i < bi.n.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = bi.n[i]; im.data[i * 4 + 3] = 255; } ctx(norm).putImageData(im, 0, 0);
  const pg = { canvas: c, b: bi.b, norm, W, H }, g = findGrid(bi.b, W, H); say('文字認識の準備をしています（初回は少し時間がかかります）'); const ws = await ocrPool();
  const wordsOf = (d, dx, dy, s) => (d.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words.map(w => ({ t: w.text.trim(), conf: w.confidence, rect: [w.bbox.x0 / s + dx, w.bbox.y0 / s + dy, w.bbox.x1 / s + dx, w.bbox.y1 / s + dy] }))))).filter(w => w.t);
  if (!g) { say('罫線が見つからないため、ページ全体を読んでいます'); const d = await recog(ws[0], norm, 6, '', true); return { canvas: c, grid: cluster(wordsOf(d, 0, 0, 1), W) || [], lined: false }; }
  const rh = g.ys.slice(1).map((y, i) => y - g.ys[i]).sort((a, b) => a - b)[g.R >> 1], sc = Math.max(1, Math.min(3, 62 / rh)); let head = [];
  if (g.ys[0] > 24) { const hc = mkc(W * 1.2, g.ys[0] * 1.2); ctx(hc).drawImage(norm, 0, 0, W, g.ys[0] - 3, 0, 0, hc.width, hc.height); head = wordsOf(await recog(ws[0], hc, 11, '', true), 0, 0, 1.2); /* 「5」「月」が分かれたときはつなぐ */ const ln = []; head.sort((a, b) => a.rect[0] - b.rect[0]).forEach(w => { const l = ln.find(z => Math.abs((z.rect[1] + z.rect[3]) - (w.rect[1] + w.rect[3])) < (z.rect[3] - z.rect[1]) && w.rect[0] - z.rect[2] < (z.rect[3] - z.rect[1]) * 0.9); if (l) { l.t += w.t; l.rect[2] = w.rect[2]; } else ln.push({ ...w, rect: w.rect.slice() }); }); head = ln; }
  /* 細い列は「日」か「曜」。まず数字として読み、だめなら曜日として読む */
  const colw = g.xs.slice(1).map((x, i) => x - g.xs[i]), jobs = g.cells.map(q => ({ q, im: crop(pg, q.rect, sc), nar: q.c0 === q.c1 && colw[q.c0] < rh * 2.3 && q.r0 === q.r1 })).filter(j => j.im);
  const kind = {}; /* 列の種類を先に決める */
  for (const cno of [...new Set(jobs.filter(j => j.nar).map(j => j.q.c0))]) { const t = jobs.filter(j => j.nar && j.q.c0 === cno); if (t.length < 5) continue; const pick = t.slice(2).filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 7)) === 0).slice(0, 7); let dg = 0, wk = 0; for (const j of pick) { const a = tidy((await recog(ws[0], j.im.o, 7, '', false)).text); if (/^\d{1,2}$/.test(C.nfkc(a))) dg++; if (/^[日月火水木金土]$/.test(a)) wk++; } if (dg >= pick.length * 0.5) kind[cno] = 'd'; else if (wk >= pick.length * 0.4) kind[cno] = 'w'; if (stop()) return null; }
  const key = j => j.nar && kind[j.q.c0] || 't'; jobs.sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0); let i = 0, dn = 0;
  await Promise.all(ws.map(async w => { while (i < jobs.length && !stop()) { const j = jobs[i++], t = key(j), multi = t === 't' && j.im.hh > rh * 0.85; const d = t === 'd' ? await recog(w, j.im.o, 7, '0123456789', false) : t === 'w' ? await recog(w, j.im.o, 10, '日月火水木金土祝', false) : j.im.segs.length > 1 ? await parts(w, j.im) : await recog(w, j.im.o, multi ? 6 : 7, '', false); let s = d.text.split('\n').map(tidy).filter(Boolean); s = s.reduce((a, x) => a && j.im.wide > 0.86 ? a + x : a ? a + '\n' + x : x, ''); const s0 = s; if (t === 't') s = wave(s); j.q.fixed = s !== s0; j.q.t = s || (t === 't' && j.im.w > rh * 0.5 ? '〔読取不可〕' : ''); j.q.conf = s ? d.confidence : 0; dn++; if (dn % 4 === 0) say(`文字を読んでいます ${dn}／${jobs.length}`, dn / jobs.length); } }));
  if (stop()) return null; return { canvas: c, grid: toGrid(g, head), lined: true };
}

/* ---------- PDF ---------- */
let PJ = null, CM = null;
function pdfjs() { if (PJ) return PJ; PJ = Lib.pdfjs; PJ.GlobalWorkerOptions.workerPort = new Worker(url(txt(gz('a-pw')))); CM = JSON.parse(txt(gz('a-cm'))); return PJ; }
class CMF { async fetch({ name }) { const s = CM[name]; if (!s) throw new Error('CMap ' + name); return { cMapData: Uint8Array.from(atob(s), c => c.charCodeAt(0)), isCompressed: true }; } }
async function readPdf(buf, say, stop) {
  const P = pdfjs(), pdf = await P.getDocument({ data: buf, cMapUrl: 'x/', cMapPacked: true, CMapReaderFactory: CMF, useWorkerFetch: false, useSystemFonts: true, isEvalSupported: false }).promise, out = [];
  for (let n = 1; n <= pdf.numPages && !stop(); n++) {
    say(`PDF ${n}／${pdf.numPages}ページを解析しています`, (n - 1) / pdf.numPages); const p = await pdf.getPage(n), v0 = p.getViewport({ scale: 1 }), s = 2600 / Math.max(v0.width, v0.height), v = p.getViewport({ scale: s }), c = mkc(v.width, v.height); ctx(c).fillStyle = '#fff'; ctx(c).fillRect(0, 0, c.width, c.height); await p.render({ canvasContext: ctx(c), viewport: v }).promise;
    const tc = await p.getTextContent(), ws = tc.items.filter(i => i.str && i.str.trim()).map(i => { const m = P.Util.transform(v.transform, i.transform), fh = Math.hypot(m[2], m[3]), w = i.width * s; return { t: i.str, conf: 100, rect: [m[4], m[5] - fh * 0.88, m[4] + w, m[5] + fh * 0.12], rot: Math.abs(m[1]) > Math.abs(m[0]) }; }).filter(w => !w.rot);
    if (ws.length < 12) { const r = await readImage(c, (m, f) => say(`${n}ページ（画像）：${m}`, f), stop); if (r) out.push({ ...r, page: n, ocr: true }); continue; }
    const bi = binary(grayOf(c), c.width, c.height, 0.95), g = findGrid(bi.b, c.width, c.height); let grid;
    if (g) { const head = [], top = g.ys[0]; ws.flatMap(w => splitAt(w, g)).forEach(w => { const x = (w.rect[0] + w.rect[2]) / 2, y = (w.rect[1] + w.rect[3]) / 2; if (y < top) { head.push(w); return; } const q = g.cells.find(q => x >= q.rect[0] && x < q.rect[2] && y >= q.rect[1] && y < q.rect[3]); if (q) (q.w = q.w || []).push(w); });
      g.cells.forEach(q => { if (!q.w) return; const L = []; q.w.sort((a, b) => a.rect[1] - b.rect[1]).forEach(w => { const l = L[L.length - 1]; if (l && Math.abs(l.y - w.rect[1]) < (w.rect[3] - w.rect[1]) * 0.5) l.w.push(w); else L.push({ y: w.rect[1], w: [w] }); }); let s = '', full = false; L.forEach(l => { l.w.sort((a, b) => a.rect[0] - b.rect[0]); let t = ''; l.w.forEach((w, i) => { const gp = i ? w.rect[0] - l.w[i - 1].rect[2] : 0, fh = w.rect[3] - w.rect[1]; t += (gp > fh * 0.9 ? '  ' : '') + w.t; }); s += (s ? (full ? '' : '\n') : '') + t.trim(); const e = l.w[l.w.length - 1].rect; full = (q.rect[2] - e[2]) < (e[3] - e[1]) * 1.6; }); q.t = s; q.conf = 100; }); grid = toGrid(g, head); }
    else grid = cluster(ws, c.width) || []; out.push({ canvas: c, grid, page: n, lined: !!g });
  } return out;
}
function splitAt(w, g) { const xs = g.xs.filter(x => x > w.rect[0] + 6 && x < w.rect[2] - 6); const y = (w.rect[1] + w.rect[3]) / 2, q = g.cells.find(q => w.rect[0] + 3 >= q.rect[0] && w.rect[0] + 3 < q.rect[2] && y >= q.rect[1] && y < q.rect[3]); if (!xs.length || !/\s/.test(w.t.trim()) || (q && q.rect[2] >= w.rect[2] - 6)) return [w]; const cs = [...w.t], u = cs.map(ch => /[\x00-\xff｡-ﾟ]/.test(ch) ? 1 : 2), T = u.reduce((a, b) => a + b, 0), W = w.rect[2] - w.rect[0]; const parts = []; let x = w.rect[0], k = -1; cs.forEach((ch, i) => { const cw = W * u[i] / T, c = xs.filter(z => z <= x + cw / 2).length; if (c !== k) { parts.push({ ...w, t: '', rect: [x, w.rect[1], x, w.rect[3]] }); k = c; } const p = parts[parts.length - 1]; p.t += ch; p.rect[2] = x += cw; }); return parts.filter(p => p.t.trim()); }

/* ---------- Excel ---------- */
function readXls(buf) {
  const X = Lib.XLSX, wb = X.read(buf, { cellDates: false, cellNF: true, cellStyles: false }), E = C.ymd(1899, 12, 30), base = wb.Workbook && wb.Workbook.WBProps && wb.Workbook.WBProps.date1904 ? 1462 : 0;
  const names = wb.SheetNames.includes('行事マスター') ? ['行事マスター'] : wb.SheetNames.filter((_, i) => !(wb.Workbook && wb.Workbook.Sheets && wb.Workbook.Sheets[i] && wb.Workbook.Sheets[i].Hidden));
  return names.map(n => { const ws = wb.Sheets[n]; if (!ws || !ws['!ref']) return null; const r = X.utils.decode_range(ws['!ref']); r.e.r = Math.min(r.e.r, 3000); r.e.c = Math.min(r.e.c, 120); const g = []; for (let i = 0; i <= r.e.r; i++) { g.push([]); for (let j = 0; j <= r.e.c; j++) { const x = ws[X.utils.encode_cell({ r: i, c: j })]; if (!x || x.v == null) { g[i].push({ t: '' }); continue; } const o = { t: x.t === 'n' ? String(x.w != null ? x.w : x.v) : String(x.v) }; if (x.t === 'n' && x.z && X.SSF.is_date(x.z)) { if (x.v >= 20000 && x.v < 80000) { const d = C.add(E, Math.floor(x.v) + base); if (/d|a/i.test(x.z.replace(/\[[^\]]*\]|"[^"]*"/g, '')) ) { if (/^[\[$\-\d\]]*a{3,4}/i.test(x.z) || /^"?[(（]?"?a{3}/i.test(x.z.replace(/\[[^\]]*\]/g, ''))) o.t = C.WD[C.wd(d)]; else if (/^[^dy]*m+[^dy]*$/i.test(x.z.replace(/\[[^\]]*\]|"[^"]*"/g, ''))) o.t = +d.slice(5, 7) + '月'; else o.date = d; } } else if (x.v >= 0 && x.v < 1) o.t = C.m2t(Math.round(x.v * 1440)); } g[i].push(o); } }
    (ws['!merges'] || []).forEach(m => { if (m.s.r > r.e.r || m.s.c > r.e.c) return; const a = g[m.s.r][m.s.c]; if (!a) return; for (let i = m.s.r; i <= Math.min(m.e.r, r.e.r); i++) for (let j = m.s.c; j <= Math.min(m.e.c, r.e.c); j++) g[i][j] = { ...a, covered: `${m.s.r},${m.s.c}`, rs: m.e.r - m.s.r + 1 }; }); return { grid: g, name: n }; }).filter(s => s && s.grid.some(r => r.some(c => c.t)));
}
const decode = buf => { const u = new Uint8Array(buf); try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (e) { return new TextDecoder('shift_jis').decode(u); } };

/* ---------- 画面 ---------- */
const R = { pages: [], rows: [], warn: [], cur: 0, hl: null, busy: null, fy: null, only: false, raw: null };
const S = () => App.S;
function view(tab) { const t = `<div class="bar"><h2>取り込み・繰越</h2></div><div class="tabs"><button data-it="read" class="${tab === 'read' ? 'on' : ''}">① 資料を読み取る</button><button data-it="roll" class="${tab === 'roll' ? 'on' : ''}">② 新年度へ繰り越す</button></div>`; return t + (tab === 'read' ? vRead() : vRoll()); }
function vRead() {
  if (R.fy == null) R.fy = App.doc.fy; const ok = R.rows.filter(r => r.on && ready(r)).length, ng = R.rows.filter(r => r.on && !ready(r)).length;
  return `<div class="bar"><label>資料の年度<input type="number" data-r="fy" value="${R.fy}" style="width:90px"></label><span class="mu">昨年度の予定表なら昨年度の数字にします（曜日の照合に使います）。</span></div>
  <div class="drop" id="drop"><input type="file" id="rf" multiple accept=".xlsx,.xlsm,.xls,.csv,.txt,.pdf,.jpg,.jpeg,.png,image/*"> <button data-ra="paste">Excelの表を貼り付ける</button><div class="mu">Excel・CSV・PDF・写真（JPG/PNG）。ここにドラッグもできます。資料はこの端末の中だけで処理し、外部には送信しません。</div><div id="pa" style="display:none"><textarea id="pt" rows="6" style="width:100%" placeholder="Excelでコピーした範囲をここに貼り付け"></textarea><button class="p" data-ra="pastego">読み取る</button></div></div>
  <div id="bz" style="margin:8px 0;${R.busy ? '' : 'display:none'}"><progress id="bp" max="1"></progress> <span id="bm"></span> <button data-ra="stop">中止</button></div>
  ${R.warn.map(w => `<div class="msg w">${h(w)}</div>`).join('')}
  ${R.pages.length ? `<div class="bar">${R.pages.length > 1 ? `<label>ページ・シート<select data-r="cur">${R.pages.map((p, i) => `<option value="${i}"${i === R.cur ? ' selected' : ''}>${h(p.name)}（${R.rows.filter(r => r.pg === i).length}件）</option>`).join('')}</select></label>` : ''}<span>読み取り <b>${R.rows.length}</b>件　登録できる <b>${ok}</b>件　<span class="${ng ? 'er' : ''}">確認が必要 <b>${ng}</b>件</span></span><label><input type="checkbox" data-r="only"${R.only ? ' checked' : ''}>確認が必要な行だけ</label>${R.pages[R.cur].src ? '<button data-ra="rot">画像を90°回して読み直す</button>' : ''}<span class="sp"></span><button data-ra="addrow">行を追加</button><button class="p" data-ra="reg"${ok ? '' : ' disabled'}>${ok}件を${R.fy}年度に登録</button></div>
  <div class="rv"><div class="src" id="src"></div><div class="sc" style="max-height:74vh"><table class="g"><thead><tr><th>登録</th><th>日付</th><th>曜</th><th>行事名</th><th>終了日</th><th>時刻</th><th>対象</th><th>区分</th><th>注意点／確認済み</th></tr></thead><tbody>${R.rows.map((r, i) => r.pg !== R.cur || (R.only && ready(r)) ? '' : rowHtml(r, i)).join('')}</tbody></table></div></div><p class="mu">行を選ぶと、左の原資料の該当する場所に枠が付きます。赤い行は内容を確かめて「確認済み」に印を付けるまで登録されません。</p>` : ''}
  <details style="margin-top:14px"><summary>読み取りのこつと限界</summary><ul><li>Excel・CSV・文字の入ったPDFは文字をそのまま使うため正確です。写真と画像だけのPDFはOCR（文字認識）なので、必ず原資料と見比べてください。</li><li>写真は、表の外枠がすべて入るように真上から、明るい所で撮ってください。紙の折れ・反り、手書き、縦書きは正しく読めないことがあります。</li><li>対応する様式：縦型の月間一覧、3か月横並び、12か月一覧、月・日・曜・行事が別の列の表。日付が横に並ぶ表には対応していません。</li></ul></details>`;
}
const ready = r => C.valid(r.date) && !!r.title.trim() && !r.title.includes('〔読取不可〕') && r.ok;
function rowHtml(r, i) { const w = C.valid(r.date) ? C.WD[C.wd(r.date)] : '？'; return `<tr data-ri="${i}" class="${r.on && !ready(r) ? 'bad' : ''}${R.hl === i ? ' on2' : ''}"><td class="c"><input type="checkbox" data-rf="on"${r.on ? ' checked' : ''}></td><td><input class="cellin" type="date" data-rf="date" value="${r.date}"></td><td class="c">${w}${r.wd && r.wd !== w ? `<div class="er">資料:${r.wd}</div>` : ''}</td><td><input class="cellin" style="min-width:150px" data-rf="title" value="${h(r.title)}"></td><td><input class="cellin" type="date" data-rf="end" value="${h(r.end)}"></td><td style="white-space:nowrap"><input class="cellin" style="width:52px" data-rf="t1" value="${h(r.t1)}">～<input class="cellin" style="width:52px" data-rf="t2" value="${h(r.t2)}"></td><td><input class="cellin" style="width:74px" data-rf="target" value="${h(r.target || '全校')}"></td><td><select class="cellin" data-rf="cat">${App.opt(C.CATS, r.cat)}</select></td><td style="font-size:13px;min-width:170px">${r.flags.map(f => `<div class="${r.ok ? 'mu' : 'wa'}">${h(f)}</div>`).join('')}${r.need ? `<label><input type="checkbox" data-rf="ok"${r.ok ? ' checked' : ''}> 確認済み</label>` : ''}</td></tr>`; }
function drawSrc() {
  const el = $('#src'), p = R.pages[R.cur]; if (!el || !p) return; const r = R.rows[R.hl];
  if (p.canvas) { el.innerHTML = '<div class="im"></div>'; const im = el.firstChild, big = p.canvas.width > p.canvas.height ? 190 : 130; im.style.width = big + '%'; im.appendChild(p.canvas); if (r && r.rect && r.pg === R.cur) { const k = 100 / p.canvas.width, v = 100 / p.canvas.height, d = document.createElement('div'); d.className = 'hl'; d.style.cssText = `left:${r.rect[0] * k}%;top:${r.rect[1] * v}%;width:${(r.rect[2] - r.rect[0]) * k}%;height:${(r.rect[3] - r.rect[1]) * v}%`; im.appendChild(d); const f = im.clientWidth / p.canvas.width; el.scrollTop = r.rect[1] * f - el.clientHeight / 2; el.scrollLeft = r.rect[0] * f - el.clientWidth / 3; } }
  else { const g = p.grid, n = Math.min(g.length, 400); el.innerHTML = `<table class="g"><tbody>${g.slice(0, n).map((q, i) => `<tr><th class="mu">${i + 1}</th>${q.map((c, j) => `<td${r && r.rect && r.rect[0] === i && r.rect[1] === j ? ' class="hl2"' : ''}>${c.covered && c.covered !== `${i},${j}` ? '' : h(c.date && !/\D/.test(c.t) ? c.date : c.t)}</td>`).join('')}</tr>`).join('')}</tbody></table>`; const x = el.querySelector('.hl2'); if (x) x.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}
const after = () => { drawSrc(); const d = $('#drop'); if (d) { d.ondragover = e => { e.preventDefault(); d.classList.add('ov'); }; d.ondragleave = () => d.classList.remove('ov'); d.ondrop = e => { e.preventDefault(); d.classList.remove('ov'); run([...e.dataTransfer.files]); }; } };
function parsePages(again) {
  if (!again) R.guess = null;
  const known = new Set(((App.years.includes(R.fy) && App.load(R.fy)) || { events: [] }).events.map(e => e.date + C.nfkc(e.title))); R.rows = []; R.warn = []; let last = 0;
  R.pages.forEach((p, i) => { C.parseGrid.guess = null; if (!p.canvas) p.grid.forEach((r, a) => r.forEach((c, b) => c.rect = [a, b])); const x = C.parseGrid(p.grid, { fy: R.fy, ocr: p.ocr, name: p.name, page: i }); if (C.parseGrid.guess) R.guess = C.parseGrid.guess; x.rows.forEach(r => { r.pg = i; if (r.date && known.has(r.date + C.nfkc(r.title))) { r.on = false; r.flags.push('同じ行事が登録済みのため外しました'); } r.status = p.ocr && r.need ? '要確認' : r.status || ''; }); R.rows.push(...x.rows); if (x.rows.length || R.pages.length === 1) x.warn.forEach(w => R.warn.push(R.pages.length > 1 ? `${p.name}：${w}` : w)); if (!p.lined && p.canvas) R.warn.push(`${p.name}：罫線を見つけられなかったため、文字の位置だけで表を組み立てました。列のずれに注意してください。`); });
  if (!again && R.guess && R.guess !== R.fy && !R.fyMan) { R.fy = R.guess; parsePages(true); R.warn.unshift(`資料の表題・曜日から${R.fy}年度の資料と判断して読み取りました（表示中は${App.doc.fy}年度）。違うときは「資料の年度」を直してください。`); return; }
  R.rows = R.rows.filter(r => !(r.flags.some(f => /^期間の終わり/.test(f)) && R.rows.some(x => x !== r && x.title === r.title && x.end === r.date)));
  if (R.warn.length > 8) R.warn = [...R.warn.slice(0, 7), `ほか${R.warn.length - 7}件の知らせがあります（祝日の読み飛ばしなど）。`];
}
async function run(files) {
  if (!files.length || R.busy) return; let halt = false; R.busy = { stop: () => halt = true }; R.pages = []; R.rows = []; R.warn = []; R.cur = 0; R.hl = null; App.render(); const say = (m, f) => { const b = $('#bm'), p = $('#bp'); if (b) b.textContent = m; if (p) { if (f == null) p.removeAttribute('value'); else p.value = f; } }, err = [];
  for (const f of files) { try { const n = f.name, e = n.split('.').pop().toLowerCase(); say(`${n} を開いています`); await tick();
    if (/^xls/.test(e)) readXls(new Uint8Array(await f.arrayBuffer())).forEach(s => R.pages.push({ grid: s.grid, name: s.name }));
    else if (e === 'csv' || e === 'txt') R.pages.push({ grid: C.parseCSV(decode(await f.arrayBuffer())).map(r => r.map(t => ({ t }))), name: n });
    else if (e === 'pdf') (await readPdf(new Uint8Array(await f.arrayBuffer()), say, () => halt)).forEach(p => R.pages.push({ ...p, name: `${n} ${p.page}ページ` }));
    else if (/^(jpe?g|png|webp|bmp|gif)$/.test(e) || f.type.startsWith('image/')) { const b = await createImageBitmap(f), c = mkc(b.width, b.height); ctx(c).drawImage(b, 0, 0); const r = await readImage(c, say, () => halt); if (r) R.pages.push({ ...r, src: c, ocr: true, name: n }); }
    else err.push(`${n}：対応していない形式です`); } catch (x) { console.error(x); err.push(`${f.name}：読み取れませんでした（${x && x.message || x}）`); } }
  R.busy = null; parsePages(); err.forEach(e => R.warn.unshift(e)); if (halt) R.warn.unshift('読み取りを中止しました。'); App.render();
}
function register() {
  const rs = R.rows.filter(r => r.on && ready(r)), fy = R.fy; let d = App.years.includes(fy) ? App.load(fy) : null; const other = fy !== App.doc.fy; if (!d) { d = C.newDoc(fy, App.doc.settings.type); d.settings = { ...JSON.parse(JSON.stringify(App.doc.settings)), terms: d.settings.terms }; d.bells = JSON.parse(JSON.stringify(App.doc.bells)); d.targets = JSON.parse(JSON.stringify(App.doc.targets)); }
  const evs = rs.map(r => { const b = r.bell && C.bellById(d, r.bell), o = { id: C.uid(), date: r.date, end: r.end || '', title: r.title.trim(), cat: r.cat, target: r.target || '全校', open: r.open || (C.INTERNAL.includes(r.cat) ? '校内' : '公開'), status: r.status === '要確認' && !r.ok ? '要確認' : r.src === 'm' ? r.status : '' }; for (const k of ['t1', 't2', 'place', 'cut', 'countAs', 'lunch', 'dismiss', 'note']) if (r[k]) o[k] = r[k]; if (r.bell) o.bell = b ? b.id : r.bell; if (r.sp) o.sp = r.sp; return o; });
  if (other) { d.events.push(...evs); if (!App.saveYear(d)) return App.toast('端末に保存できませんでした'); } else App.commit(x => x.events.push(...evs), { quiet: true });
  R.rows = R.rows.filter(r => !rs.includes(r)); if (!R.rows.length) { R.pages = []; R.warn = []; } if (other && fy < App.doc.fy) { S().rollFrom = fy; S().roll = null; } App.render(); App.toast(`${evs.length}件を${fy}年度に登録しました${other ? '。次は「② 新年度へ繰り越す」で移します' : ''}`, 5000);
}
/* ---------- 繰越 ---------- */
function vRoll() {
  const s = S(), d = App.doc, ys = App.years.filter(y => y !== d.fy); if (!ys.length) return '<div class="msg w">繰り越す元の年度がありません。「① 資料を読み取る」で昨年度の予定表を登録するか、上の「年度」から新しい年度を作ってください。</div>'; if (!ys.includes(s.rollFrom)) s.rollFrom = ys.filter(y => y < d.fy).pop() || ys[0]; s.rollMode = s.rollMode || 'week'; if (!s.roll) s.roll = C.rollover((App.load(s.rollFrom) || { events: [] }).events, d, s.rollMode);
  const r = s.roll, on = r.filter(x => x.on).length, q = r.filter(x => x.on && x.flags.length && !x.ok).length;
  return `<div class="bar"><label>元の年度<select data-ro="from">${App.opt(ys, s.rollFrom)}</select></label><b>→ ${d.fy}年度</b><label>日付の決め方<select data-ro="mode">${App.opt([['week', '同じ曜日・第何週かを維持'], ['date', '同じ月日を維持']], s.rollMode)}</select></label><span>繰り越す <b>${on}</b>件　<span class="${q ? 'wa' : ''}">確認前 <b>${q}</b>件</span></span><span class="sp"></span><button class="p" data-ra="rollgo"${on ? '' : ' disabled'}>${on}件を登録</button></div><div class="msg">祝日・休業日・式典などは日付を自動で確定しません。「確認済み」にしないまま登録すると「要確認」として残り、点検に表示されます。</div><div class="sc h"><table class="g"><thead><tr><th>繰越</th><th>行事名</th><th>区分</th><th>${s.rollFrom}年度</th><th>決め方</th><th>${d.fy}年度</th><th>曜</th><th>終了日</th><th>確認</th></tr></thead><tbody>${r.map((x, i) => `<tr data-oi="${i}"><td class="c"><input type="checkbox" data-of="on"${x.on ? ' checked' : ''}></td><td>${h(x.ev.title)}</td><td>${x.ev.cat}</td><td class="c">${C.md(x.ev.date)}（${C.WD[C.wd(x.ev.date)]}）${x.ev.end ? `～${C.md(x.ev.end)}` : ''}</td><td><select class="cellin" data-of="mode">${App.opt([['week', '同じ曜日'], ['date', '同じ月日'], ['own', '個別に指定']], x.mode)}</select></td><td><input class="cellin" type="date" data-of="date" value="${x.date}"></td><td class="c">${C.valid(x.date) ? C.WD[C.wd(x.date)] : '？'}</td><td><input class="cellin" type="date" data-of="end" value="${x.end}"></td><td style="font-size:13px">${x.flags.map(f => `<div class="${x.ok ? 'mu' : 'wa'}">${h(f)}</div>`).join('')}${x.flags.length ? `<label><input type="checkbox" data-of="ok"${x.ok ? ' checked' : ''}> 確認済み</label>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
}
document.addEventListener('click', e => {
  const t = e.target, it = t.closest('[data-it]'); if (it) { S().itab = it.dataset.it; if (it.dataset.it === 'roll') S().roll = null; return App.render(); }
  const b = t.closest('[data-ra]'); if (b) { const a = b.dataset.ra;
    if (a === 'paste') { $('#pa').style.display = 'block'; $('#pt').focus(); } if (a === 'pastego') { const s = $('#pt').value; if (!s.trim()) return; R.pages = [{ grid: C.parseCSV(s, s.includes('\t') ? '\t' : ',').map(r => r.map(t => ({ t }))), name: '貼り付け' }]; R.cur = 0; R.hl = null; parsePages(); App.render(); }
    if (a === 'stop' && R.busy) R.busy.stop(); if (a === 'reg') register(); if (a === 'addrow') { R.rows.push({ date: '', title: '', cat: '学校行事', wd: '', end: '', flags: ['手で追加した行'], need: false, ok: true, on: true, pg: R.cur }); App.render(); const q = document.querySelectorAll('[data-ri]'); q[q.length - 1].scrollIntoView(); }
    if (a === 'rot') { const s = R.pages[R.cur].src, c = mkc(s.height, s.width), g = ctx(c); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(s, 0, 0); c.toBlob(x => run([new File([x], R.pages[R.cur].name, { type: 'image/png' })])); }
    if (a === 'rollgo') { const ev = C.applyRollover(S().roll), bad = ev.filter(x => !C.valid(x.date)); if (bad.length) return App.toast(`日付が正しくない行事があります：${bad[0].title}`); const src = App.load(S().rollFrom); ev.forEach(x => { if (x.bell && !C.bellById(App.doc, x.bell)) { const o = C.bellById(src, x.bell), m = o && C.bellById(App.doc, o.name); x.bell = m ? m.id : ''; } }); const has = new Set(App.doc.events.map(x => x.date + x.title)), add = ev.filter(x => !has.has(x.date + x.title)); S().roll = null; S().view = 'year'; App.commit(d => d.events.push(...add)); App.toast(`${add.length}件を登録しました${ev.length - add.length ? `（登録済み${ev.length - add.length}件は省略）` : ''}`, 5000); }
    return; }
  const r = t.closest('tr[data-ri]'); if (r && R.hl !== +r.dataset.ri) { R.hl = +r.dataset.ri; document.querySelectorAll('tr.on2').forEach(x => x.classList.remove('on2')); r.classList.add('on2'); drawSrc(); }
});
document.addEventListener('change', e => {
  const t = e.target, D = t.dataset, v = t.type === 'checkbox' ? t.checked : t.value; if (t.id === 'rf') return run([...t.files]);
  if (D.r) { if (D.r === 'fy') { const y = +v; if (!(y >= 2000 && y <= 2098)) return App.toast('年度を西暦で入力してください'); R.fy = y; R.fyMan = true; if (R.pages.length) parsePages(true); } else R[D.r] = D.r === 'cur' ? +v : v; return App.render(); }
  if (D.rf) { const i = +t.closest('tr').dataset.ri, r = R.rows[i]; r[D.rf] = D.rf === 't1' || D.rf === 't2' ? C.normTime(v) : v; if (D.rf === 'date') { r.wd = ''; r.flags = r.flags.filter(f => !/曜日が不一致|月がわかりません|存在しません|日付を読み取れません/.test(f)); r.need = r.flags.some(f => !/^期間「|^1つの欄|^結合セル|手で追加/.test(f)); if (!r.need) r.ok = true; } if (D.rf === 'ok' && v && !C.valid(r.date)) App.toast('先に日付を直してください'); R.hl = i; return App.render(); }
  if (D.ro) { S()[D.ro === 'from' ? 'rollFrom' : 'rollMode'] = D.ro === 'from' ? +v : v; S().roll = null; return App.render(); }
  if (D.of) { const x = S().roll[+t.closest('tr').dataset.oi], n = C.diff(x.ev.date, C.endOf(x.ev)); x[D.of] = v; if (D.of === 'mode' && v !== 'own') { const s = C.shift(x.ev.date, App.doc.fy, v); x.date = s.date; x.note = s.note; x.end = n ? C.add(s.date, n) : ''; } if (D.of === 'date') { x.mode = 'own'; x.note = ''; if (C.valid(v) && n) x.end = C.add(v, n); } if (D.of === 'mode' || D.of === 'date') { x.flags = C.judge(App.doc, x); x.ok = false; } return App.render(); }
});
window.Importer = { view, after, R, run, readImage, readPdf, readXls };
})();

/* 内蔵した Excel 版のひな形に、いまのデータを書き込む（外部通信なし） */
(function (root) {
'use strict';
const L = n => { let s = ''; while (n > 0) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = (n - 1 - (n - 1) % 26) / 26; } return s; };
const serial = d => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5) + 25569;
const x = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '&#10;');
const LIM = { ev: 600, sp: 6, g: 9, cls: 60, bell: 10, bsp: 3, items: 18, plan: 3000, sub: 24, p: 8 };
function build(doc, C, Lib, tpl) {
  const z = Lib.unzipSync(tpl), warn = [], W = {}, set = (sh, ref, v) => { (W[sh] = W[sh] || new Map()).set(ref, v === undefined || v === '' ? null : v); };
  const tm = t => { const m = C.t2m(t); return m == null ? null : m / 1440; }, lo = C.ymd(doc.fy, 4, 1), hi = C.ymd(doc.fy + 1, 3, 31), bn = v => { const b = C.bellById(doc, v); return b ? b.name : ''; };
  const S = doc.settings, clear = (sh, c1, c2, r1, r2) => { for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) set(sh, L(c) + r, null); };
  const over = (n, lim, what) => { if (n > lim) warn.push(`${what}は${lim}までのため、${n - lim}件を書き出せませんでした`); };
  /* 初期設定 */
  const I = '初期設定'; [S.school, doc.fy, S.type, Math.min(8, S.periods), S.lessonMin, S.countBy, '校内用'].forEach((v, i) => set(I, 'C' + (3 + i), v));
  over(S.terms.length, 3, '学期'); for (let i = 0; i < 3; i++) { const t = S.terms[i]; set(I, 'E' + (4 + i), t && t.name); set(I, 'F' + (4 + i), t && serial(t.from)); set(I, 'G' + (4 + i), t && serial(t.to)); }
  for (let w = 1; w <= 6; w++) set(I, L(3 + w) + 14, bn(S.bellWd[w]));
  over(S.special.length, LIM.sp, '特別支援学級'); over(S.grades.length, LIM.g, '学年'); clear(I, 2, 9, 15, 20); clear(I, 2, 3, 24, 32); clear(I, 12, 12, 3, 62);
  const sps = S.special.slice(0, LIM.sp), grs = S.grades.slice(0, LIM.g);
  sps.forEach((s, i) => { set(I, 'B' + (15 + i), s.name); set(I, 'C' + (15 + i), s.grade); for (let w = 1; w <= 6; w++) set(I, L(3 + w) + (15 + i), bn((S.spWd[s.name] || {})[w])); });
  grs.forEach((g, i) => { set(I, 'B' + (24 + i), g.name); set(I, 'C' + (24 + i), g.classes); });
  /* 日課 */
  const spUse = new Set([...Object.values(S.spWd).flatMap(o => Object.values(o || {})), ...Object.values(doc.days).flatMap(d => Object.values(d.bellSp || {}))]), allUse = new Set([...Object.values(S.bellWd), ...doc.events.map(e => e.bell), ...Object.values(doc.days).map(d => d.bell)]);
  const sb = doc.bells.filter(b => !allUse.has(b.id) && (spUse.has(b.id) || /特別支援|特支/.test(b.name))).slice(0, LIM.bsp); let nb = doc.bells.filter(b => !sb.includes(b));
  while (nb.length > LIM.bell && sb.length < LIM.bsp) sb.push(nb.pop()); over(nb.length, LIM.bell, '日課');
  const putBell = (sh, k, b) => {
    const r0 = 3 + Math.floor(k / 5) * (LIM.items + 5), c = 1 + (k % 5) * 5; set(sh, L(c + 1) + r0, b && b.name); set(sh, L(c + 1) + (r0 + 1), b && b.items[0] ? tm(b.items[0].t1) : null); set(sh, L(c + 3) + (r0 + 1), b && b.lunch);
    const it = []; let t = null, bad = false; if (b) b.items.forEach(i => { const a = C.t2m(i.t1), e = C.t2m(i.t2); if (a == null || e == null || e <= a || (t != null && a < t)) { bad = true; if (a == null || e == null || e <= a) return; } if (t != null && a > t) it.push(['休憩', '（間の時間）', a - t]); it.push([i.kind, i.name, e - a]); t = Math.max(t || 0, e); });
    if (bad) warn.push(`日課「${b.name}」に重なりか誤りのある時刻があり、Excel版では順に並べました`); if (it.length > LIM.items) warn.push(`日課「${b.name}」は${LIM.items}項目までを書き出しました`);
    for (let i = 0; i < LIM.items; i++) { const v = it[i] || []; for (let j = 0; j < 3; j++) set(sh, L(c + j) + (r0 + 3 + i), v[j]); }
    set(sh, L(c + 1) + (r0 + 3 + LIM.items), b && C.t2m(b.dismiss) !== t ? tm(b.dismiss) : null);
  };
  for (let k = 0; k < LIM.bell; k++) putBell('日課テンプレート', k, nb[k]); for (let k = 0; k < LIM.bsp; k++) putBell('特別支援学級日課', k, sb[k]);
  /* 行事（列の並びはCSVと同じ。曜日は数式） */
  const M = '行事マスター', ev = [...doc.events].sort(C.sortEv); over(ev.length, LIM.ev, '行事');
  ev.slice(0, LIM.ev).forEach((e, i) => { const r = 4 + i, cut = e.cut && /[-~～〜]/.test(e.cut) && !/^\d+-\d+$/.test(C.nfkc(e.cut)) ? [...C.parseCut(e.cut)].join(',') : C.nfkc(e.cut || ''); const row = C.evRow(doc, e), dt = d => C.valid(d) ? serial(d) : d, t = v => tm(v) == null ? v : tm(v);
    row.forEach((v, c) => { if (c === 2) return; set(M, L(c + 1) + r, c < 2 ? (v ? dt(c ? e.end : e.date) : null) : c === 3 ? t(e.t1) : c === 4 ? t(e.t2) : c === 11 ? cut : c === 14 ? t(e.dismiss) : v); }); });
  /* 日別設定 */
  const D = '日別設定'; Object.keys(doc.days).forEach(d => { if (d < lo || d > hi) return; const r = 4 + C.diff(lo, d), v = doc.days[d]; set(D, 'E' + r, bn(v.bell)); set(D, 'F' + r, v.lunch); set(D, 'G' + r, v.clean); set(D, 'H' + r, tm(v.dismiss)); set(D, 'I' + r, v.asWd ? C.WD[v.asWd] : null); set(D, 'J' + r, v.memo); set(D, 'K' + r, v.contact); sps.forEach((s, i) => set(D, L(13 + i) + r, bn((v.bellSp || {})[s.name]))); });
  Object.keys(doc.weeks).forEach(m => { const d = m < lo ? lo : m; if (d <= hi && doc.weeks[m].note) set(D, 'L' + (4 + C.diff(lo, d)), doc.weeks[m].note); });
  /* 時間割・週案 */
  const cs = C.classesOf({ settings: { grades: grs, special: sps } }); over(cs.length, LIM.cls, '学級');
  cs.slice(0, LIM.cls).forEach((c, i) => { const t = doc.tt[c.id] || {}; for (let p = 1; p <= LIM.p; p++) for (let w = 1; w <= 6; w++) { const v = (t[w] || {})[p]; if (v) { set('時間割', L(2 + w) + (3 + i * LIM.p + p), v.s); if (v.ex) set('時間割', L(9 + w) + (3 + i * LIM.p + p), v.ex); } } });
  const pl = [], ix = C.index(doc); cs.forEach(c => Object.keys(doc.plans[c.id] || {}).sort().forEach(d => { const o = doc.plans[c.id][d]; if (d < lo || d > hi) return; const pn = C.planned(doc, c.id, d, ix); Object.keys(o).forEach(p => { const v = o[p] || {}, q = pn.find(a => a.p === +p), cut = q && q.evCut, s = v.force ? v.s || (q && q.base) : cut ? '' : v.s; if (+p <= LIM.p && (s || v.c)) pl.push([serial(d), c.id, +p, s, v.c, v.s ? v.ex : '']); }); })); pl.sort((a, b) => a[0] - b[0]);
  over(pl.length, LIM.plan, '週案の入力'); pl.slice(0, LIM.plan).forEach((v, i) => v.forEach((y, j) => set('週案入力', L(1 + j) + (4 + i), y)));
  /* 目標時数 */
  const T = '目標時数', ks = [...grs.map(g => g.name), ...sps.map(s => s.name)], subs = [...new Set([...ks.flatMap(k => Object.keys(doc.targets[k] || {})), ...cs.flatMap(c => Object.values(doc.tt[c.id] || {}).flatMap(o => Object.values(o).map(v => v.s))), ...doc.events.map(e => e.countAs), ...pl.map(p => p[3])])].filter(s => s && s !== 'なし');
  over(subs.length, LIM.sub, '教科'); clear(T, 1, 16, 4, 3 + LIM.sub); subs.slice(0, LIM.sub).forEach((s, i) => { set(T, 'A' + (4 + i), s); ks.forEach((k, j) => set(T, L(2 + (j < grs.length ? j : 9 + j - grs.length)) + (4 + i), (doc.targets[k] || {})[s])); });
  if (cs[0]) { set('授業時数集計', 'C3', cs[0].id); set('週案', 'K6', cs[0].id); }
  /* 書き込み */
  const wbx = Lib.strFromU8(z['xl/workbook.xml']), rel = Lib.strFromU8(z['xl/_rels/workbook.xml.rels']), un = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&amp;/g, '&');
  for (const m of wbx.matchAll(/<sheet [^>]*?\/>/g)) {
    const nm = un(/ name="([^"]*)"/.exec(m[0])[1]), id = /r:id="([^"]*)"/.exec(m[0])[1], rl = rel.match(/<Relationship [^>]*>/g).find(r => r.includes(`Id="${id}"`)), f = /Target="([^"]*)"/.exec(rl)[1].replace(/^\/?(xl\/)?/, 'xl/'), w = W[nm] || new Map(), used = new Set();
    let s = Lib.strFromU8(z[f]);
    s = s.replace(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (a, ref, at, inn) => {
      if (w.has(ref)) { used.add(ref); const v = w.get(ref), st = (/ s="\d+"/.exec(at) || [''])[0]; return v == null ? `<c r="${ref}"${st}/>` : typeof v === 'number' ? `<c r="${ref}"${st}><v>${v}</v></c>` : `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`; }
      const fm = inn && /<f[\s>][\s\S]*?<\/f>/.exec(inn); return fm ? `<c r="${ref}"${at.replace(/ t="\w+"/, '')}>${fm[0]}</c>` : a;
    });
    if (nm === '週案' && Math.max(S.periods, ...doc.bells.map(b => C.lessons(b).length)) > 6) s = s.replace(/<row r="1[12]"[^>]*>/g, a => a.replace(/ hidden="\w+"/, ''));
    w.forEach((v, k) => { if (v != null && !used.has(k)) throw new Error(`ひな形に ${nm}!${k} がありません`); });
    z[f] = Lib.strToU8(s);
  }
  return { data: Lib.zipSync(z, { level: 6 }), warn };
}
if (typeof module === 'object' && module.exports) module.exports = { build };
else root.XL = { build: doc => { const b = atob(root.document.getElementById('a-xl').textContent), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return build(doc, root.Core, root.Lib, u); } };
})(typeof self !== 'undefined' ? self : this);

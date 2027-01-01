/* 帳票の組版。用紙寸法(mm)で組み、実測して1枚に収める */
(function (g) {
'use strict';
const C = g.Core, h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DIM = { A4: [210, 297], A3: [297, 420] };
const page = (o, title, body, right, foot) => ({ size: o.size || 'A4', land: !!o.land, title, html: `<header><b>${h(title)}</b><span>${h(right || '')}</span></header><div class="pb">${body}</div>${foot ? `<footer>${h(foot)}</footer>` : ''}` });
const fyName = (doc, o) => `${C.era(doc.fy)}年度`;
const sch = doc => doc.settings.school || '';
const names = (i, col, o) => C.cellEvents(i, col, o).map(e => C.label(e, i.d, { time: o.time, place: o.place }));
/* 「（9:00～10:00）」などは途中で折り返さない */
const nb = x => h(x).replace(/（[\d:～\/]+）/g, m => `<span class="nb">${m}</span>`);
const lines = a => a.map(x => `<div>${nb(x)}</div>`).join('');
const tail = (o, doc) => o.guardian ? '予定は変更になることがあります。' : '';
const ANN = ['学校行事', '学年行事', '校外行事', '休業日', '授業日'];

const P = {
  /* 年間：3か月×4枚 */
  annual(doc, o) {
    o = Object.assign({ size: 'A4', time: false }, o, { land: true }); const ix = C.index(doc), ms = C.monthsOf(doc.fy), cats = o.cats || ANN, out = [];
    for (let k = 0; k < 4; k++) {
      const q = ms.slice(k * 3, k * 3 + 3); let b = `<table class="grow an"><colgroup>${q.map((_, i) => (i ? '<col class="gap">' : '') + '<col class="cd"><col class="cw"><col>').join('')}</colgroup><thead><tr>${q.map((m, i) => (i ? '<td class="gap"></td>' : '') + `<th colspan="3" class="mh">${m.m}月</th>`).join('')}</tr><tr>${q.map((_, i) => (i ? '<td class="gap"></td>' : '') + '<th>日</th><th>曜</th><th>行事</th>').join('')}</tr></thead><tbody>`;
      for (let d = 1; d <= 31; d++) { b += '<tr class="r">' + q.map((m, i) => { const gap = i ? '<td class="gap"></td>' : ''; if (d > C.lastDay(m.y, m.m)) return gap + '<td class="no"></td><td class="no"></td><td class="no"></td>'; const s = C.ymd(m.y, m.m, d), x = C.day(doc, s, ix), c = x.closed ? ' class="off"' : ''; return gap + `<td${c}>${d}</td><td${c}>${C.WD[x.w]}</td><td class="ev${x.closed ? ' off' : ''}">${inline(x.hol, names(x, 'all', { ...o, cats }))}</td>`; }).join('') + '</tr>'; }
      out.push(page(o, `${fyName(doc)}　年間行事予定表`, b + '</tbody></table>', sch(doc), tail(o)));
    }
    return out;
  },
  /* 年間概要：12か月1枚 */
  overview(doc, o) {
    o = Object.assign({ size: 'A3', time: false }, o, { land: true }); const ix = C.index(doc), ms = C.monthsOf(doc.fy), cats = o.cats || ANN;
    let b = `<table class="grow ov"><colgroup><col class="cd">${ms.map(() => '<col class="cw"><col>').join('')}</colgroup><thead><tr><th>日</th>${ms.map(m => `<th colspan="2">${m.m}月</th>`).join('')}</tr></thead><tbody>`;
    for (let d = 1; d <= 31; d++) b += `<tr class="r"><th>${d}</th>${ms.map(m => { if (d > C.lastDay(m.y, m.m)) return '<td class="no"></td><td class="no"></td>'; const x = C.day(doc, C.ymd(m.y, m.m, d), ix), c = x.closed ? ' off' : ''; return `<td class="w${c}">${C.WD[x.w]}</td><td class="ev${c}">${inline(x.hol, names(x, 'all', { ...o, cats }))}</td>`; }).join('')}</tr>`;
    return [page(o, `${fyName(doc)}　年間行事予定表（概要）`, b + '</tbody></table>', sch(doc), tail(o))];
  },
  month(doc, o) {
    o = Object.assign({ size: 'A4', land: false }, o); const ix = C.index(doc), { y, m } = o.ym, cs = monthCols(o), n = C.lastDay(y, m);
    let b = `<table class="grow mo"><colgroup><col class="cd"><col class="cw">${cs.map(c => `<col class="c-${c.k}"${c.w ? ` style="width:${c.w}mm"` : ''}>`).join('')}</colgroup><thead><tr><th>日</th><th>曜</th>${cs.map(c => `<th>${c.n}</th>`).join('')}</tr></thead><tbody>`;
    for (let d = 1; d <= n; d++) { const x = C.day(doc, C.ymd(y, m, d), ix), c = x.closed ? ' off' : ''; b += `<tr class="r"><td class="ce${c}">${d}</td><td class="ce${c}">${C.WD[x.w]}</td>${cs.map(k => `<td class="${k.w ? 'ce' : 'ev'}${c}">${monthCell(doc, x, k.k, o)}</td>`).join('')}</tr>`; }
    return [page(o, `${C.era(m >= 4 ? y : y - 1)}年度　${m}月行事予定表`, b + '</tbody></table>', sch(doc), tail(o))];
  },
  week(doc, o) {
    o = Object.assign({ size: 'A4' }, o); o.land = o.style === 'grid'; const ix = C.index(doc), ds = weekDays(doc, o.mon, ix), cls = o.cls, pn = cls ? maxP(doc, cls, ds, ix) : 0, G = { ...o };
    const I = ds.map(d => C.day(doc, d, ix)), dd = d => doc.days[d] || {}, les = d => C.planned(doc, cls, d, ix), ttl = `週間予定表　${rangeName(ds)}`; let b;
    const sub = x => x ? (x.cut ? `<span class="cut">${x.s ? h(x.s) : '―'}</span>` : `${h(x.s)}${x.ex ? `<small>（交流 ${h(x.ex)}）</small>` : ''}`) : '';
    if (o.style === 'grid') {
      const row = (n, f, c) => `<tr class="r ${c || ''}"><th>${n}</th>${I.map(i => `<td class="${i.closed ? 'off' : ''}">${f(i)}</td>`).join('')}</tr>`;
      b = `<table class="grow wk"><colgroup><col style="width:24mm">${ds.map(() => '<col>').join('')}</colgroup><thead><tr><th></th>${I.map(i => `<th>${C.md(i.d)}（${C.WD[i.w]}）</th>`).join('')}</tr></thead><tbody>` + row('学校行事', i => lines([...(i.hol ? [i.hol] : []), ...names(i, 'school', G), ...names(i, 'out', G)])) + row('学年別行事', i => lines(names(i, 'grade', G))) + (o.guardian ? '' : row('会議・出張', i => lines(names(i, 'meet', G)))) + row('日課', i => bellName(doc, i, cls, ix), 's');
      for (let p = 1; p <= pn; p++) b += row(`${p}校時`, i => sub(les(i.d)[p - 1]), 's');
      b += row('給食・清掃', i => lunchClean(doc, i), 's') + row('下校時刻', i => h(i.dismiss), 's') + (o.guardian ? '' : row('連絡事項', i => h(dd(i.d).contact).replace(/\n/g, '<br>'))) + '</tbody></table>';
    } else {
      b = `<table class="grow wk v"><colgroup><col style="width:13mm"><col><col>${o.guardian ? '' : '<col>'}<col style="width:${pn ? 42 : 21}mm"><col style="width:14mm"><col style="width:14mm">${o.guardian ? '' : '<col>'}</colgroup><thead><tr><th>日付</th><th>学校行事</th><th>学年別行事</th>${o.guardian ? '' : '<th>会議・出張</th>'}<th>${pn ? `日課・授業（${h(cls)}）` : '日課'}</th><th>給食<br>清掃</th><th>下校</th>${o.guardian ? '' : '<th style="width:30mm">連絡事項</th>'}</tr></thead><tbody>` + I.map(i => { const c = i.closed ? ' class="off"' : ''; return `<tr class="r"><th>${C.md(i.d)}<br>（${C.WD[i.w]}）</th><td${c}>${lines([...(i.hol ? [i.hol] : []), ...names(i, 'school', G), ...names(i, 'out', G)])}</td><td${c}>${lines(names(i, 'grade', G))}</td>${o.guardian ? '' : `<td${c}>${lines(names(i, 'meet', G))}</td>`}<td${c}>${bellName(doc, i, cls, ix)}${pn && !i.closed ? `<div class="ls">${les(i.d).filter(x => x.L || x.base).map(x => `<div><i>${x.p}</i>${sub(x)}</div>`).join('')}</div>` : ''}</td><td${c}>${lunchClean(doc, i).replace(' ', '<br>')}</td><td${c}>${h(i.dismiss)}</td>${o.guardian ? '' : `<td${c}>${h(dd(i.d).contact).replace(/\n/g, '<br>')}</td>`}</tr>`; }).join('') + '</tbody></table>';
    }
    return [page(o, ttl, b + bottom(doc, o, ix, '週の連絡'), sch(doc), tail(o))];
  },
  plan(doc, o) {
    o = Object.assign({ size: 'A4' }, o, { land: true }); const ix = C.index(doc), ds = weekDays(doc, o.mon, ix), I = ds.map(d => C.day(doc, d, ix)), L = ds.map(d => C.planned(doc, o.cls, d, ix)), pn = maxP(doc, o.cls, ds, ix), row = (n, f, c) => `<tr class="r ${c || ''}"><th>${n}</th>${I.map((i, k) => `<td class="${i.closed ? 'off' : ''}">${f(i, k)}</td>`).join('')}</tr>`;
    let b = `<table class="grow wk pl"><colgroup><col style="width:22mm">${ds.map(() => '<col>').join('')}</colgroup><thead><tr><th></th>${I.map(i => `<th>${C.md(i.d)}（${C.WD[i.w]}）</th>`).join('')}</tr></thead><tbody>` + row('行事', i => lines([...(i.hol ? [i.hol] : []), ...i.evs.filter(e => !C.INTERNAL.includes(e.cat) && C.label(e, i.d) && clsHit(doc, e, o.cls)).map(e => C.label(e, i.d, { target: false }))]), 's') + row('日課', i => bellName(doc, i, o.cls, ix), 's');
    for (let p = 1; p <= pn; p++) { const t = [...new Set(L.map(x => x[p - 1] && x[p - 1].L ? `${x[p - 1].L.t1}～${x[p - 1].L.t2}` : '').filter(Boolean))]; b += row(`${p}校時${t.length === 1 ? `<br><small>${t[0]}</small>` : ''}`, (i, k) => { const x = L[k][p - 1]; if (!x) return ''; return (t.length > 1 && x.L ? `<small class="tm">${x.L.t1}～${x.L.t2}</small>` : '') + (x.cut ? `<span class="cut">${x.evCut ? `（${h(x.cut)}）` : '―'}</span>` : `<b>${h(x.s)}</b>${x.ex ? `<small>交流 ${h(x.ex)}</small>` : ''}<div>${h(x.c).replace(/\n/g, '<br>')}</div>`); }, 'x'); }
    b += row('給食・清掃', i => lunchClean(doc, i), 's') + row('下校・連絡', i => `${h(i.dismiss)}${(doc.days[i.d] || {}).contact ? '<br>' + h(doc.days[i.d].contact) : ''}`, 's') + '</tbody></table>';
    const cnt = {}; L.flat().forEach(x => { if (x.s) cnt[x.s] = (cnt[x.s] || 0) + x.n; }); const f = n => +n.toFixed(1);
    b += `<table class="sub"><tr><th style="width:22mm">今週の予定時数</th><td>${h(Object.entries(cnt).map(([k, v]) => `${k} ${f(v)}`).join('　')) || '―'}　<b>計 ${f(Object.values(cnt).reduce((a, v) => a + v, 0))}</b></td></tr></table>` + bottom(doc, { ...o, guardian: false }, ix, '反省・引き継ぎ', o.cls);
    const r = page(o, `週案　${o.cls}　${rangeName(ds)}`, b, sch(doc)); if (o.stamp) r.html = r.html.replace('</header>', `<table class="st"><tr>${o.stamp.split(/[,、・]/).map(s => `<td>${h(s)}</td>`).join('')}</tr><tr>${o.stamp.split(/[,、・]/).map(() => '<td class="b"></td>').join('')}</tr></table></header>`); return [r];
  },
  bell(doc, o) {
    o = Object.assign({ size: 'A4', land: true }, o); const bs = doc.bells.filter(b => !o.ids || o.ids.includes(b.id)), n = Math.max(1, ...bs.map(b => b.items.length));
    let b = `<table class="grow be"><thead><tr>${bs.map(x => `<th colspan="2">${h(x.name)}</th>`).join('')}</tr></thead><tbody>`; for (let i = 0; i < n; i++) b += `<tr class="r">${bs.map(x => { const t = x.items[i]; return t ? `<td class="tm">${t.t1}～${t.t2}</td><td class="${t.kind === '授業' ? 'le' : ''}">${h(t.name)}</td>` : '<td class="tm"></td><td></td>'; }).join('')}</tr>`; b += `<tr class="r">${bs.map(x => `<th class="tm">下校</th><td><b>${h(x.dismiss)}</b></td>`).join('')}</tr></tbody></table>`;
    return [page(o, `${fyName(doc)}　日課表`, b, sch(doc))];
  },
  hours(doc, o) {
    o = Object.assign({ size: 'A4' }, o, { land: true }); const H = C.hours(doc, o.cls), ms = C.monthsOf(doc.fy).map(x => x.m), f = n => n ? +n.toFixed(1) : '', s = (k) => H.rows.reduce((a, r) => a + k(r), 0), T = doc.settings.terms;
    const row = (n, a) => `<tr class="r"><th>${h(n)}</th>${a.map(x => `<td class="ce">${x === 0 ? 0 : x || ''}</td>`).join('')}</tr>`, sg = n => { n = +n.toFixed(1); return n > 0 ? `＋${n}` : String(n).replace('-', '－'); };
    const cells = (r, fn) => [fn(r => r.target), fn(r => r.planSum), ...ms.map((_, i) => f(fn(r => r.done[i]))), ...T.map((_, i) => f(fn(r => r.doneT[i]))), +fn(r => r.doneSum).toFixed(1), sg(fn(r => r.doneSum) - fn(r => r.target)), sg(fn(r => r.fore) - fn(r => r.target)), fn(r => r.cut)].map(x => typeof x === 'number' ? +x.toFixed(1) : x);
    const b = `<table class="grow ho"><colgroup><col style="width:28mm"></colgroup><thead><tr><th rowspan="2">教科等</th><th rowspan="2">目標</th><th rowspan="2">予定</th><th colspan="12">実施時数（確定分）</th><th colspan="${T.length}">学期別</th><th rowspan="2">累計</th><th rowspan="2">目標<br>との差</th><th rowspan="2">年度末<br>見込差</th><th rowspan="2">行事<br>カット</th></tr><tr>${ms.map(m => `<th>${m}月</th>`).join('')}${T.map(t => `<th>${h(t.name)}</th>`).join('')}</tr></thead><tbody>${H.rows.map(r => row(r.s, cells(r, k => k(r)))).join('')}${row('合計', cells(null, k => s(k)))}</tbody></table>`;
    return [page(o, `${fyName(doc)}　授業時数集計表　${o.cls}`, b, sch(doc), `授業日数 ${H.days}日／実施確定 ${H.doneDays}日／未確定の授業日 ${H.remain}日`)];
  }
};
const inline = (hol, a) => `${hol ? `<span class="hol">${h(hol)}</span>` : ''}${a.map(x => `<span>${nb(x)}</span>`).join('<wbr>　')}`;
const clsHit = (doc, e, c) => { const k = C.classOf(doc, c); return k && C.hits(e.target, k); };
const MC = [{ k: 'school', n: '学校行事' }, { k: 'grade', n: '学年別行事' }, { k: 'out', n: '校外行事' }, { k: 'meet', n: '職員会議・研修', i: 1 }, { k: 'bell', n: '日課', w: 20 }, { k: 'lunch', n: '給食', w: 10 }, { k: 'dismiss', n: '下校', w: 14 }, { k: 'memo', n: '備考' }];
const monthCols = o => MC.filter(c => (!o.cols || o.cols.includes(c.k)) && !(o.guardian && c.i));
function monthCell(doc, x, k, o) {
  if (C.COLCAT[k]) return lines([...(k === 'school' && x.hol ? [x.hol] : []), ...names(x, k, o)]);
  if (k === 'bell') return x.closed ? '' : h(x.bell ? x.bell.name : ''); if (k === 'lunch') return x.lunch === '有' ? '○' : x.lunch === '無' ? '－' : ''; if (k === 'dismiss') return h(x.dismiss); return h(x.memo).replace(/\n/g, '<br>');
}
const clean = (doc, i) => (doc.days[i.d] || {}).clean || (i.closed ? '' : i.bell && i.bell.items.some(x => x.kind === '清掃') ? '有' : '無');
const lunchClean = (doc, i) => i.closed ? '' : `給食${i.lunch === '有' ? '○' : '－'} 清掃${clean(doc, i) === '有' ? '○' : '－'}`;
function bellName(doc, i, cls, ix) { if (i.closed) return ''; const b = cls ? C.bellFor(doc, i.d, cls, i.evs) : i.bell, n = b ? h(b.name) : ''; return (i.bellChanged ? `<b>${n}</b>` : n) + (i.asWd ? `<br><small>${C.WD[i.asWd]}曜の授業</small>` : ''); }
function weekDays(doc, mon, ix) { const r = []; for (let k = 0; k < 7; k++) { const d = C.add(mon, k); if (k < 5 || !C.day(doc, d, ix).closed) r.push(d); } return r; }
const maxP = (doc, c, ds, ix) => Math.max(1, ...ds.map(d => C.planned(doc, c, d, ix).filter(x => x.L || x.s).length));
const rangeName = ds => `${+ds[0].slice(0, 4)}年${+ds[0].slice(5, 7)}月${+ds[0].slice(8)}日～${+ds[ds.length - 1].slice(5, 7)}月${+ds[ds.length - 1].slice(8)}日`;
function bottom(doc, o, ix, t, cls) {
  const ns = weekDays(doc, C.add(o.mon, 7), ix), w = doc.weeks[o.mon] || {}, note = cls ? (w.review || {})[cls] : w.note;
  const nx = ns.map(d => { const i = C.day(doc, d, ix), a = [...(i.hol ? [i.hol] : []), ...['school', 'grade', 'out', ...(o.guardian || cls ? [] : ['meet'])].flatMap(c => C.cellEvents(i, c, o).filter(e => !cls || clsHit(doc, e, cls)).map(e => C.label(e, d, { target: !cls })))]; return `<td${i.closed ? ' class="off"' : ''}><b>${C.md(d)}（${C.WD[i.w]}）</b> ${h(a.join('、'))}</td>`; }).join('');
  return `<table class="sub nx"><tr><th style="width:22mm">翌週の予定</th>${nx}</tr></table>${o.guardian ? '' : `<table class="sub"><tr><th style="width:22mm">${t}</th><td class="nt">${h(note).replace(/\n/g, '<br>')}</td></tr></table>`}`;
}
/* 文字の大きさと行の高さを実測で決める。はみ出す情報は削らない */
const PT = 96 / 72;
function fit(sec) {
  const pb = sec.querySelector('.pb'), g = pb.querySelector('.grow'), rows = [...g.querySelectorAll('tr.r')], A3 = sec.dataset.size === 'A3';
  const avail = pb.clientHeight - 1.5, total = () => { let s = 0; for (const c of pb.children) s += c.getBoundingClientRect().height / k + 3; return s - 3; }, k = pb.getBoundingClientRect().height / pb.clientHeight || 1;
  const setH = v => rows.forEach(r => r.style.height = v ? v * (r.classList.contains('x') ? 1.7 : 1) + 'px' : ''), setF = v => pb.style.fontSize = v * PT + 'px';
  const wide = () => pb.scrollWidth > pb.clientWidth + 1;
  setH(0); const max = (A3 ? 12.5 : 10.5), fits = f => { setF(f); return total() <= avail && !wide(); }; let f = max;
  if (!fits(max)) { let lo = 2, hi = max; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; fits(m) ? lo = m : hi = m; } f = lo; }
  setF(f); let lo = 0, hi = avail / Math.max(1, rows.length) * 1.7; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; setH(m); total() <= avail ? lo = m : hi = m; } setH(lo);
  return { pt: Math.round(f * 10) / 10, small: f < (sec.dataset.tight ? 5 : 6), over: total() > avail + 1 || wide() };
}
const styleFor = p => { const [w, l] = DIM[p.size]; return p.land ? [l, w] : [w, l]; };
function mount(box, pages) { box.innerHTML = pages.map(p => { const [w, l] = styleFor(p); return `<section class="pg" data-size="${p.size}" style="width:${w}mm;height:${l - 0.4}mm">${p.size === 'A3' ? p.html.replace(/width:([\d.]+)mm/g, (_, n) => `width:${(n * 1.35).toFixed(1)}mm`) : p.html}</section>`; }).join(''); return [...box.children].map(fit); }
g.Print = { P, mount, fit, h, MC, monthCols, weekDays, maxP, ANN, rangeName, lunchClean, clean, styleFor };
})(typeof self !== 'undefined' ? self : this);

/* 教務らくらく連動メーカーDX 計算の中核（画面に依存しない） */
(function (g, f) { typeof module === 'object' && module.exports ? module.exports = f() : g.Core = f(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
const WD = '日月火水木金土';
const CATS = ['学校行事', '学年行事', '校外行事', '会議・研修', '出張', '休業日', '授業日'];
const INTERNAL = ['会議・研修', '出張'];
const KINDS = ['朝の会', '授業', '休憩', '給食', '清掃', '帰りの会', 'その他'];
const FIELDS = [['date', '日付'], ['end', '終了日'], ['wd', '曜日'], ['t1', '開始'], ['t2', '終了'], ['title', '行事名'], ['cat', '区分'], ['target', '対象'], ['place', '場所'], ['open', '公開'], ['bell', '日課'], ['cut', '授業カット'], ['countAs', '時数扱い'], ['lunch', '給食'], ['dismiss', '下校'], ['note', '備考'], ['status', '状態'], ['sp', '特支参加']];

/* ---------- 日付 ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const toD = s => new Date(s + 'T00:00:00Z');
const fromD = d => d.toISOString().slice(0, 10);
const valid = s => /^\d{4}-\d\d-\d\d$/.test(s || '') && !isNaN(toD(s)) && fromD(toD(s)) === s;
const add = (s, n) => { const d = toD(s); d.setUTCDate(d.getUTCDate() + n); return fromD(d); };
const wd = s => toD(s).getUTCDay();
const diff = (a, b) => Math.round((toD(b) - toD(a)) / 864e5);
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const monthsOf = fy => Array.from({ length: 12 }, (_, i) => ({ y: i < 9 ? fy : fy + 1, m: (i + 3) % 12 + 1 }));
const fyOf = s => { const y = +s.slice(0, 4); return +s.slice(5, 7) >= 4 ? y : y - 1; };
const fyDates = fy => { const r = []; for (let d = ymd(fy, 4, 1); d <= ymd(fy + 1, 3, 31); d = add(d, 1)) r.push(d); return r; };
const monday = s => add(s, -((wd(s) + 6) % 7));
const md = s => `${+s.slice(5, 7)}/${+s.slice(8)}`;
const era = y => y >= 2019 ? `令和${y === 2019 ? '元' : y - 2018}` : y >= 1989 ? `平成${y - 1988}` : String(y);
const lite = s => String(s == null ? '' : s).replace(/[^（）～！？]+/g, x => x.normalize('NFKC'));
const nfkc = s => String(s == null ? '' : s).normalize('NFKC');

/* ---------- 時刻 ---------- */
const t2m = t => { const m = /^(\d{1,2}):(\d\d)$/.exec(t || ''); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
const m2t = n => `${Math.floor(n / 60)}:${pad(n % 60)}`;
const normTime = s => { s = nfkc(s).trim().replace(/時(\d+)分?|時/, (_, a) => ':' + (a ? pad(a) : '00')); const n = t2m(s); return n == null ? '' : m2t(n); };

/* ---------- 祝日（2022年以降の現行法。特例法による移動には未対応） ---------- */
const HC = {};
function holidays(y) {
  if (HC[y]) return HC[y];
  const h = {}, nth = (m, n) => { const f = wd(ymd(y, m, 1)); return ymd(y, m, 1 + (8 - f) % 7 + (n - 1) * 7); };
  const spring = Math.floor(20.8431 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
  const autumn = Math.floor(23.2488 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
  [[1, 1, '元日'], [2, 11, '建国記念の日'], [2, 23, '天皇誕生日'], [3, spring, '春分の日'], [4, 29, '昭和の日'], [5, 3, '憲法記念日'], [5, 4, 'みどりの日'], [5, 5, 'こどもの日'], [8, 11, '山の日'], [9, autumn, '秋分の日'], [11, 3, '文化の日'], [11, 23, '勤労感謝の日']].forEach(a => h[ymd(y, a[0], a[1])] = a[2]);
  h[nth(1, 2)] = '成人の日'; h[nth(7, 3)] = '海の日'; h[nth(9, 3)] = '敬老の日'; h[nth(10, 2)] = 'スポーツの日';
  const base = { ...h };
  Object.keys(base).sort().forEach(d => { if (wd(d) === 0) { let e = add(d, 1); while (base[e]) e = add(e, 1); h[e] = '振替休日'; } });
  Object.keys(base).forEach(d => { const m = add(d, 1); if (!h[m] && base[add(d, 2)] && wd(m) !== 0) h[m] = '国民の休日'; });
  return HC[y] = h;
}
const holiday = d => holidays(+d.slice(0, 4))[d] || '';

/* ---------- 標準授業時数（学校教育法施行規則 別表第一・別表第二） ---------- */
const STD = {
  '小学校': { '国語': [306, 315, 245, 245, 175, 175], '社会': [0, 0, 70, 90, 100, 105], '算数': [136, 175, 175, 175, 175, 175], '理科': [0, 0, 90, 105, 105, 105], '生活': [102, 105, 0, 0, 0, 0], '音楽': [68, 70, 60, 60, 50, 50], '図画工作': [68, 70, 60, 60, 50, 50], '家庭': [0, 0, 0, 0, 60, 55], '体育': [102, 105, 105, 105, 90, 90], '外国語': [0, 0, 0, 0, 70, 70], '道徳': [34, 35, 35, 35, 35, 35], '外国語活動': [0, 0, 35, 35, 0, 0], '総合': [0, 0, 70, 70, 70, 70], '特別活動': [34, 35, 35, 35, 35, 35] },
  '中学校': { '国語': [140, 140, 105], '社会': [105, 105, 140], '数学': [140, 105, 140], '理科': [105, 140, 140], '音楽': [45, 35, 35], '美術': [45, 35, 35], '保健体育': [105, 105, 105], '技術・家庭': [70, 70, 35], '外国語': [140, 140, 140], '道徳': [35, 35, 35], '総合': [50, 70, 70], '特別活動': [35, 35, 35] }
};
const SP_SUBJ = ['自立活動', '生活単元学習', '個別学習', '作業学習', '日常生活の指導'];

/* ---------- 日課 ---------- */
let seq = 0;
const uid = () => Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);
function mkBell(name, start, list, o) {
  let t = t2m(start), p = 0; const items = [];
  list.forEach(([kind, min, nm]) => { const it = { kind, name: nm || (kind === '授業' ? `${++p}校時` : kind), t1: m2t(t), t2: m2t(t += min) }; items.push(it); });
  return Object.assign({ id: uid(), name, items, lunch: list.some(x => x[0] === '給食') ? '有' : '無', dismiss: m2t(t) }, o);
}
function defaultBells(type, lm, br) {
  const L = lm || (type === '中学校' ? 50 : 45), B = br || (type === '中学校' ? 10 : 5), jh = type === '中学校';
  const am = n => { const r = []; for (let i = 0; i < n; i++) { r.push(['授業', L]); if (i < n - 1) r.push(['休憩', i === 1 && !jh ? 20 : B]); } return r; };
  const day = (len, n, rest, mid) => { const r = [['朝の会', 15]]; for (let i = 0; i < Math.min(4, n); i++) { r.push(['授業', len]); if (i < Math.min(4, n) - 1) r.push(['休憩', i === 1 && !jh ? mid : rest]); } if (n > 3) { r.push(['休憩', 5], ['給食', 40], ['休憩', 20, '昼休み'], ['清掃', 15], ['休憩', 5]); } for (let i = 4; i < n; i++) { r.push(['授業', len]); if (i < n - 1) r.push(['休憩', rest]); } r.push(['帰りの会', 15]); return r; };
  const full = jh ? 6 : 6, S = '8:15';
  return [
    mkBell('通常日課', S, day(L, full, B, 20)),
    mkBell('短縮日課', S, day(L - 5, full, B, 15)),
    mkBell('5時間日課', S, day(L, 5, B, 20)),
    mkBell('6時間日課', S, day(L, 6, B, 20)),
    mkBell('特別日課', S, [['朝の会', 10], ...am(4), ['休憩', 5], ['給食', 40], ['帰りの会', 15]]),
    mkBell('行事日課', S, [['朝の会', 15], ['その他', 180, '行事'], ['休憩', 10], ['給食', 45], ['休憩', 20, '昼休み'], ['授業', L, '1校時'], ['帰りの会', 15]]),
    mkBell('テスト日課', S, [['朝の会', 15], ['授業', L, '1校時'], ['休憩', 15], ['授業', L, '2校時'], ['休憩', 15], ['授業', L, '3校時'], ['帰りの会', 15]]),
    mkBell('懇談会日課', S, [['朝の会', 10], ...am(4), ['休憩', 5], ['給食', 40], ['帰りの会', 10], ['その他', 180, '懇談会']]),
    mkBell('特別支援学級用日課', S, [['朝の会', 30, '朝の会・日常生活の指導'], ['授業', L], ['休憩', B], ['授業', L], ['休憩', jh ? B : 20], ['授業', L], ['休憩', B], ['授業', L], ['休憩', 5], ['給食', 45], ['休憩', 20, '昼休み'], ['清掃', 15], ['休憩', 5], ['授業', L], ['帰りの会', 20]])
  ].map(b => { if (b.name === '懇談会日課') b.dismiss = b.items.find(i => i.kind === '帰りの会').t2; return b; });
}
const lessons = b => b ? b.items.filter(i => i.kind === '授業') : [];
/* i番目の項目の開始/終了/分数を変えたとき、後の時程を同じだけずらす */
function editBell(b, i, field, val, link) {
  const it = b.items[i]; if (!it) return;
  if (field === 'name' || field === 'kind') { it[field] = val; return; }
  const o1 = t2m(it.t1), o2 = t2m(it.t2); let shift = 0;
  if (field === 'min') { const n = parseInt(nfkc(val), 10); if (!(n > 0)) return; it.t2 = m2t(Math.min(1439, o1 + n)); shift = t2m(it.t2) - o2; }
  else { const v = normTime(val); if (!v) return; if (field === 't1' && link) { shift = t2m(v) - o1; it.t1 = v; it.t2 = m2t(Math.max(0, Math.min(1439, o2 + shift))); } else { it[field] = v; if (field === 't2') shift = t2m(v) - o2; } }
  if (link && shift) {
    for (let j = i + 1; j < b.items.length; j++) { const x = b.items[j]; x.t1 = m2t(Math.max(0, Math.min(1439, t2m(x.t1) + shift))); x.t2 = m2t(Math.max(0, Math.min(1439, t2m(x.t2) + shift))); }
    const d = t2m(b.dismiss); if (d != null) b.dismiss = m2t(Math.max(0, Math.min(1439, d + shift)));
  }
}

/* ---------- 年度データ ---------- */
function newDoc(fy, type, o) {
  o = o || {}; const jh = type === '中学校', bells = defaultBells(type, o.lessonMin, o.breakMin);
  const nG = o.grades || (jh ? 3 : 6), nC = o.classes || 2, grades = [];
  for (let i = 1; i <= nG; i++) grades.push({ name: `${i}年`, classes: nC });
  const terms = o.terms === 2 ? [['前期', ymd(fy, 4, 1), ymd(fy, 10, 9)], ['後期', ymd(fy, 10, 10), ymd(fy + 1, 3, 31)]] : [['1学期', ymd(fy, 4, 1), ymd(fy, 8, 31)], ['2学期', ymd(fy, 9, 1), ymd(fy, 12, 31)], ['3学期', ymd(fy + 1, 1, 1), ymd(fy + 1, 3, 31)]];
  const targets = {};
  grades.forEach((g, i) => { targets[g.name] = {}; for (const s in STD[type]) if (STD[type][s][i]) targets[g.name][s] = STD[type][s][i]; });
  const b0 = bells[0].id;
  return { v: 2, fy, settings: { school: o.school || '', type, terms: terms.map(t => ({ name: t[0], from: t[1], to: t[2] })), grades, special: o.special || [], periods: 6, lessonMin: o.lessonMin || (jh ? 50 : 45), breakMin: o.breakMin || (jh ? 10 : 5), countBy: 'コマ', bellWd: { 1: b0, 2: b0, 3: b0, 4: b0, 5: b0, 6: b0 }, spWd: {}, places: ['体育館', '運動場', '音楽室', '理科室', '図書室', '多目的室'] }, bells, events: [], days: {}, weeks: {}, tt: {}, plans: {}, done: {}, targets };
}
const classesOf = doc => { const r = []; doc.settings.grades.forEach(g => { for (let i = 1; i <= g.classes; i++) r.push({ id: `${g.name}${i}組`, grade: g.name, sp: false }); }); doc.settings.special.forEach(s => r.push({ id: s.name, grade: s.grade || '', sp: true })); return r; };
const classOf = (doc, id) => classesOf(doc).find(c => c.id === id);
const targets = s => nfkc(s || '全校').split(/[,、・\/\s]+/).filter(Boolean);
/* 対象文字列が学級に当てはまるか */
function hits(target, c) { return targets(target).some(t => t === '全校' || t === '全学年' || t === c.id || (c.sp ? t === '特別支援学級' || t === '特支' || (c.grade && t === c.grade) : t === c.grade || (t === '通常学級'))); }
function targetsOverlap(doc, a, b) { const cs = classesOf(doc); return cs.some(c => hits(a, c) && hits(b, c)); }
const endOf = e => e.end && e.end > e.date ? e.end : e.date;
const LONG = 7;
const sortEv = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || ((t2m(a.t1) == null ? -1 : t2m(a.t1)) - (t2m(b.t1) == null ? -1 : t2m(b.t1))) || (CATS.indexOf(a.cat) - CATS.indexOf(b.cat));
/* 日付→行事の索引 */
function index(doc) { const ix = {}; const lo = ymd(doc.fy, 4, 1), hi = ymd(doc.fy + 1, 3, 31); [...doc.events].sort(sortEv).forEach(e => { if (!valid(e.date)) return; const z = endOf(e); for (let d = e.date < lo ? lo : e.date; d <= z && d <= hi; d = add(d, 1)) (ix[d] = ix[d] || []).push(e); }); return ix; }
/* その日に表へ書く名前（7日を超える期間は初日と最終日だけ） */
function label(e, d, o) {
  o = o || {}; const z = endOf(e), n = diff(e.date, z) + 1; let s = e.title;
  if (n > LONG) { if (d === e.date) s += `（～${md(z)}）`; else if (d === z) s += '（終）'; else return ''; }
  if (e.target && e.target !== '全校' && o.target !== false && !e.title.includes(e.target)) s = `${e.target}：${s}`;
  if (e.t1 && o.time !== false) s += `（${e.t1}～${e.t2 || ''}）`;
  if (e.place && o.place) s += `［${e.place}］`;
  return s;
}
const isInternal = e => INTERNAL.includes(e.cat) || e.open === '校内';
const bellById = (doc, v) => doc.bells.find(b => b.id === v) || doc.bells.find(b => b.name === v);
function bellFor(doc, d, cid, evs) {
  const dd = doc.days[d] || {}, w = dd.asWd || wd(d), sp = cid && doc.settings.special.some(s => s.name === cid);
  if (sp) { const o = dd.bellSp && dd.bellSp[cid]; if (o) return bellById(doc, o); const own = doc.settings.spWd[cid] && doc.settings.spWd[cid][w]; if (own) return bellById(doc, own); }
  if (dd.bell) return bellById(doc, dd.bell);
  const e = (evs || []).find(e => e.bell && bellById(doc, e.bell)); if (e) return bellById(doc, e.bell);
  return bellById(doc, doc.settings.bellWd[w]);
}
function day(doc, d, ix) {
  const evs = (ix || index(doc))[d] || [], w = wd(d), hol = holiday(d), open = evs.some(e => e.cat === '授業日' || (e.bell && !INTERNAL.includes(e.cat) && e.cat !== '休業日' && endOf(e) === e.date && bellById(doc, e.bell))), off = evs.find(e => e.cat === '休業日');
  const closed = !open && (w === 0 || w === 6 || !!hol || !!off), dd = doc.days[d] || {}, bell = closed ? null : bellFor(doc, d, null, evs);
  const pick = k => dd[k] || (evs.find(e => e[k]) || {})[k] || (bell ? bell[k] : '') || '';
  const defB = bellById(doc, doc.settings.bellWd[dd.asWd || w]);
  return { d, w, hol, evs, closed, closedBy: closed ? (off ? off.title : hol || WD[w] + '曜') : '', bell, bellChanged: !!bell && !!defB && bell.id !== defB.id, lunch: closed ? '' : pick('lunch'), dismiss: closed ? '' : pick('dismiss'), memo: dd.memo || '', asWd: dd.asWd || 0 };
}
/* 帳票の列ごとの文字列 */
const COLCAT = { school: ['学校行事', '休業日', '授業日'], grade: ['学年行事'], out: ['校外行事'], meet: ['会議・研修', '出張'] };
function cellEvents(info, col, o) { o = o || {}; const cs = col === 'all' ? (o.cats || CATS) : COLCAT[col]; return info.evs.filter(e => cs.includes(e.cat) && !(o.guardian && isInternal(e)) && label(e, info.d)); }
const parseCut = s => { const r = new Set(); nfkc(s).split(/[,、\s]+/).forEach(x => { const m = /^(\d+)(?:[-~〜～](\d+))?/.exec(x); if (m) for (let i = +m[1]; i <= +(m[2] || m[1]) && i < 13; i++) r.add(i); }); return r; };

/* 学級・日付の授業予定。cut はカット理由 */
function planned(doc, cid, d, ix) {
  const c = classOf(doc, cid), info = day(doc, d, ix), out = []; if (!c || info.closed) return out;
  const bell = bellFor(doc, d, cid, info.evs), ls = lessons(bell), w = info.asWd || info.w, tt = (doc.tt[cid] || {})[w] || {}, pl = (doc.plans[cid] || {})[d] || {};
  const evs = info.evs.filter(e => hits(e.target, c) && e.cut && !(c.sp && e.sp && e.sp[cid] && e.sp[cid].join === '不参加'));
  const max = Math.max(doc.settings.periods, ls.length, ...Object.keys(pl).map(Number).filter(p => pl[p].s), 0);
  for (let p = 1; p <= max; p++) {
    const o = pl[p] || {}, t = tt[p] || {}, none = o.s === 'なし', s = none ? '' : o.s != null && o.s !== '' ? o.s : t.s || '', ev = evs.find(e => parseCut(e.cut).has(p)), L = ls[p - 1];
    let cut = ''; if (ev && !o.force) cut = ev.title; else if (!L) cut = '日課'; else if (none) cut = '授業なし';
    const subj = cut ? (ev && ev.countAs && L ? ev.countAs : '') : s;
    const min = L ? t2m(L.t2) - t2m(L.t1) : 0;
    out.push({ p, base: none ? t.s || '' : s, s: subj, cut: cut && (s || subj || none) ? cut : '', evCut: !!(cut && ev), c: o.c || '', ex: o.s ? o.ex || '' : t.ex || '', changed: !!o.s && o.s !== (t.s || ''), L, n: subj ? (doc.settings.countBy === '分' ? min / doc.settings.lessonMin : 1) : 0 });
  }
  return out;
}
const termIdx = (doc, d) => doc.settings.terms.findIndex(t => d >= t.from && d <= t.to);
function hours(doc, cid, ix) {
  ix = ix || index(doc); const c = classOf(doc, cid); if (!c) return null;
  const tg = doc.targets[c.sp ? cid : c.grade] || {}, rows = {}, nt = doc.settings.terms.length;
  const row = s => rows[s] || (rows[s] = { s, target: tg[s] || 0, plan: Array(12).fill(0), done: Array(12).fill(0), planT: Array(nt).fill(0), doneT: Array(nt).fill(0), planSum: 0, doneSum: 0, cut: 0 });
  Object.keys(tg).forEach(row);
  let days = 0, remain = 0, doneDays = 0; const dn = doc.done[cid] || {};
  let last = ''; Object.keys(dn).forEach(d => { if (d > last) last = d; });
  fyDates(doc.fy).forEach((d, _i) => {
    const mi = (+d.slice(5, 7) + 8) % 12, ti = termIdx(doc, d), closed = day(doc, d, ix).closed;
    if (!closed) { days++; if (!dn[d]) remain++; else doneDays++; }
    planned(doc, cid, d, ix).forEach(x => { if (x.cut && x.base && x.base !== x.s) row(x.base).cut++; if (x.s) { const r = row(x.s); r.plan[mi] += x.n; r.planSum += x.n; if (ti >= 0) r.planT[ti] += x.n; } });
    if (dn[d]) Object.values(dn[d]).forEach(x => { if (!x || !x.s) return; const r = row(x.s); r.done[mi] += x.n; r.doneSum += x.n; if (ti >= 0) r.doneT[ti] += x.n; });
  });
  /* 見込み＝確定済みの実施＋未確定日の予定 */
  Object.values(rows).forEach(r => r.fore = r.doneSum);
  fyDates(doc.fy).forEach(d => { if (!dn[d]) planned(doc, cid, d, ix).forEach(x => { if (x.s) rows[x.s].fore += x.n; }); });
  return { rows: Object.values(rows), days, remain, doneDays, last };
}
/* 教師の操作で実施を確定する（予定を自動で実施にはしない） */
function confirmDay(doc, cid, d, ix) { const o = {}; planned(doc, cid, d, ix).forEach(x => { if (x.s) o[x.p] = { s: x.s, n: Math.round(x.n * 1000) / 1000 }; }); (doc.done[cid] = doc.done[cid] || {})[d] = o; }
function unconfirmDay(doc, cid, d) { if (doc.done[cid]) delete doc.done[cid][d]; }

/* ---------- 点検 ---------- */
const nt = s => nfkc(s).replace(/[\s・（）()「」]/g, '');
function bellProblems(b) {
  const r = []; b.items.forEach((x, i) => { const a = t2m(x.t1), z = t2m(x.t2); if (a == null || z == null) r.push(`${x.name}：時刻が正しくありません`); else if (z <= a) r.push(`${x.name}：終了が開始より前（または同じ）です`); b.items.slice(i + 1).forEach(y => { const a2 = t2m(y.t1), z2 = t2m(y.t2); if (a != null && z != null && a2 != null && z2 != null && a < z2 && a2 < z) r.push(`「${x.name}」と「${y.name}」の時間が重なっています`); }); }); return r;
}
function check(doc) {
  const R = [], push = (lv, kind, msg, go) => R.push({ lv, kind, msg, go }), lo = ymd(doc.fy, 4, 1), hi = ymd(doc.fy + 1, 3, 31), ix = index(doc), E = doc.events;
  const ok = E.filter(e => valid(e.date));
  E.forEach(e => {
    const go = { view: 'master', ev: e.id }, n = `${valid(e.date) ? md(e.date) : e.date || '日付なし'} ${e.title || '（名称なし）'}`;
    if (!valid(e.date)) return push('error', '日付', `${n}：日付が正しくありません`, go);
    if (!e.title) push('error', '行事名', `${md(e.date)}：行事名がありません`, go);
    if (e.date < lo || e.date > hi || (e.end && e.end > hi)) push('error', '年度外', `${n}：${doc.fy}年度の範囲外の日付です`, go);
    if (e.end && e.end < e.date) push('error', '日付の逆転', `${n}：終了日が開始日より前です`, go);
    if (e.wd && nfkc(e.wd).trim()[0] !== WD[wd(e.date)]) push('error', '曜日の不一致', `${n}：資料の曜日「${e.wd}」と実際の「${WD[wd(e.date)]}」が違います`, go);
    const a = t2m(e.t1), z = t2m(e.t2);
    if (a != null && z != null && z <= a) push('error', '時刻の逆転', `${n}：終了時刻が開始時刻より前です`, go);
    if (e.bell && !bellById(doc, e.bell)) push('error', '日課', `${n}：日課「${e.bell}」が登録されていません`, go);
    if (e.status === '要確認') push('warn', '未確認', `${n}：「要確認」のままです`, go);
    targets(e.target).forEach(t => { if (!['全校', '全学年', '特別支援学級', '特支', '通常学級'].includes(t) && !classesOf(doc).some(c => c.id === t || c.grade === t)) push('warn', '対象', `${n}：対象「${t}」が学級構成にありません`, go); });
    if (e.date >= lo && e.date <= hi && ['学校行事', '学年行事', '会議・研修'].includes(e.cat)) { let c = ''; for (let d = e.date; d <= endOf(e) && !c; d = add(d, 1)) { const i = day(doc, d, ix); if (i.closed) c = `${md(d)}は${i.closedBy}`; } if (c) push('warn', '休業日と行事', `${n}：${c}です（授業をする日なら、この行事に日課を付けるか、区分「授業日」を登録）`, go); }
    if (e.cut && e.cat !== '休業日') { const i = day(doc, e.date, ix), m = Math.max(0, ...parseCut(e.cut)), L = lessons(i.bell).length; if (i.bell && m > L) push('warn', '授業カット', `${n}：カット「${e.cut}」が日課「${i.bell.name}」の${L}コマを超えています`, go); }
    if (e.sp) for (const c in e.sp) { const s = e.sp[c], b = t2m(s.t1), y = t2m(s.t2); if (b != null && y != null && y <= b) push('error', '時刻の逆転', `${n}：${c}の参加時間が逆転しています`, go); if (s.join !== '不参加' && ((a != null && b != null && b < a) || (z != null && y != null && y > z))) push('warn', '特別支援学級', `${n}：${c}の参加時間が行事の時間からはみ出しています`, go); }
  });
  Object.keys(ix).forEach(d => {
    const es = ix[d];
    es.forEach((a, i) => es.slice(i + 1).forEach(b => {
      if (d !== (a.date > b.date ? a.date : b.date)) return;
      const go = { view: 'master', ev: b.id }, same = nt(a.title) === nt(b.title), ta = targets(a.target).sort().join(), tb = targets(b.target).sort().join();
      if (same) push(ta === tb ? 'error' : 'warn', '重複登録', `${md(d)}：「${a.title}」が2件あります${ta === tb ? '' : '（対象が違います）'}`, go);
      const a1 = t2m(a.t1), a2 = t2m(a.t2), b1 = t2m(b.t1), b2 = t2m(b.t2); if (a1 == null || b1 == null) { if (a.place && a.place === b.place && !same) push('warn', '場所の重複', `${md(d)}：${a.place}を「${a.title}」と「${b.title}」で使います（時刻が未入力のため確認）`, go); return; }
      if (a1 < (b2 == null ? b1 + 1 : b2) && b1 < (a2 == null ? a1 + 1 : a2)) {
        if (a.place && a.place === b.place) push('error', '場所の重複', `${md(d)}：${a.place}を「${a.title}」と「${b.title}」が同じ時間に使います`, go);
        if (!same && targetsOverlap(doc, a.target, b.target)) push(ta === tb ? 'error' : 'warn', '時間の重複', `${md(d)}：「${a.title}」と「${b.title}」の時間が重なっています`, go);
      }
    }));
  });
  doc.bells.forEach(b => bellProblems(b).forEach(m => push('error', '日課の時程', `${b.name}：${m}`, { view: 'bell', bell: b.id })));
  const cs = classesOf(doc), sp = doc.settings.special, gap = {};
  for (let w = 1; w <= 5; w++) { const over = {}; cs.forEach(c => { const own = c.sp && doc.settings.spWd[c.id] && doc.settings.spWd[c.id][w], b = bellById(doc, own || doc.settings.bellWd[w]), L = lessons(b).length, t = (doc.tt[c.id] || {})[w] || {}; Object.keys(t).forEach(p => { if (t[p].s && +p > L) (over[`${b ? b.name : '日課なし'}|${p}`] = over[`${b ? b.name : '日課なし'}|${p}`] || []).push(c.id); }); }); for (const k in over) { const [bn, p] = k.split('|'); push('error', '時間割と日課', `${WD[w]}曜：「${bn}」には${p}校時がありませんが、時間割に授業があります（${over[k].slice(0, 3).join('、')}${over[k].length > 3 ? ` ほか${over[k].length - 3}学級` : ''}）`, { view: 'hours', tab: 'tt', cls: over[k][0] }); } }
  fyDates(doc.fy).forEach(d => {
    const i = day(doc, d, ix); if (i.closed) return;
    if (i.bellChanged) { const lost = []; cs.forEach(c => { if (c.sp && doc.settings.spWd[c.id]) return; const x = planned(doc, c.id, d, ix).filter(x => x.cut === '日課' && x.base); if (x.length) lost.push(`${c.id} ${x.map(y => y.p + '校時' + y.base).join('・')}`); }); if (lost.length) push('warn', '日課変更と時間割', `${md(d)} ${i.bell.name}：行えない授業があります（${lost.slice(0, 2).join('／')}${lost.length > 2 ? ` ほか${lost.length - 2}学級` : ''}）`, { view: 'week', date: d }); }
    sp.forEach(s => {
      const own = doc.settings.spWd[s.name] && doc.settings.spWd[s.name][i.w], chg = (doc.days[d] || {}).bellSp && doc.days[d].bellSp[s.name];
      if (i.bellChanged && own && !chg) push('warn', '特別支援学級', `${md(d)}：全校は「${i.bell.name}」ですが、${s.name}は「${(bellFor(doc, d, s.name, i.evs) || {}).name}」のままです`, { view: 'week', date: d });
      planned(doc, s.name, d, ix).forEach(x => {
        if (!x.ex || x.cut) return; const o = planned(doc, x.ex, d, ix), go = { view: 'plan', date: d, cls: s.name };
        if (!classOf(doc, x.ex)) return push('error', '交流', `${md(d)} ${s.name} ${x.p}校時：交流学級「${x.ex}」がありません`, go);
        const y = o.find(y => y.L && x.L && t2m(y.L.t1) < t2m(x.L.t2) && t2m(x.L.t1) < t2m(y.L.t2) && (y.s || y.cut));
        const key = `${s.name} ${WD[i.w]}曜${x.p}校時`;
        if (!y) return push('warn', '交流', `${md(d)} ${key}：交流先${x.ex}に同じ時間の授業がありません`, go);
        if (y.cut) return push('warn', '交流', `${md(d)} ${key}：交流先${x.ex}は「${y.cut}」で授業がありません`, go);
        if (nt(x.s) !== nt(y.s)) return push('warn', '交流', `${md(d)} ${key}：「${x.s}」ですが、交流先${x.ex}の同じ時間は「${y.s}」です`, go);
        if (x.L.t1 !== y.L.t1 || x.L.t2 !== y.L.t2) { const k = `${s.name}|${x.ex}`, g = gap[k] = gap[k] || { d, go, s: new Set() }; g.s.add(`${WD[i.w]}${x.p}`); }
      });
    });
  });
  for (const k in gap) { const [a, b] = k.split('|'); push('warn', '交流', `${a}：交流先${b}と授業の開始・終了時刻がずれる時間があります（${[...gap[k].s].sort((x, y) => WD.indexOf(x[0]) - WD.indexOf(y[0]) || x.localeCompare(y)).map(x => `${x[0]}曜${x.slice(1)}校時`).join('、')}）`, gap[k].go); }
  /* 毎週くり返す同じ交流の指摘は1件にまとめる */
  const seen = {}, out = []; R.forEach(r => { if (r.kind === '交流' || (r.kind === '特別支援学級' && r.go.view === 'week')) { const k = r.msg.replace(/^\d+\/\d+\s*：?/, ''); if (seen[k]) { seen[k].n = (seen[k].n || 1) + 1; return; } seen[k] = r; } out.push(r); });
  out.forEach(r => { if (r.n) r.msg += `　※同じ内容がほか${r.n - 1}日`; });
  return out.sort((a, b) => (a.lv === b.lv ? 0 : a.lv === 'error' ? -1 : 1));
}

/* ---------- 新年度への繰越 ---------- */
const WATCH = /祝日|振替|休業|休み|入学式|卒業式|卒業証書|始業式|終業式|修了式|離任式|着任式|新任式|入試|代休/;
const HOLN = /^(元日|成人の日|建国記念の日|天皇誕生日|春分の日|昭和の日|憲法記念日|みどりの日|こどもの日|海の日|山の日|敬老の日|秋分の日|スポーツの日|文化の日|勤労感謝の日|振替休日|国民の休日)$/;
function shift(d, toFy, mode) {
  const m = +d.slice(5, 7), y = m >= 4 ? toFy : toFy + 1, dd = +d.slice(8);
  if (mode === 'week') { const w = wd(d), n = Math.ceil(dd / 7), f = wd(ymd(y, m, 1)); let x = 1 + (w - f + 7) % 7 + (n - 1) * 7, note = ''; if (x > lastDay(y, m)) { x -= 7; note = `第${n}${WD[w]}曜がないため最終${WD[w]}曜`; } return { date: ymd(y, m, x), note }; }
  const L = lastDay(y, m); return dd > L ? { date: ymd(y, m, L), note: `${m}月${dd}日がないため${L}日` } : { date: ymd(y, m, dd), note: '' };
}
function judge(doc, r) {
  const f = [], e = r.ev; if (r.note) f.push(r.note);
  if (!valid(r.date)) return ['日付が正しくありません'];
  if (fyOf(r.date) !== doc.fy) f.push('年度外の日付');
  const h = holiday(r.date), w = wd(r.date);
  if (HOLN.test(nfkc(e.title).trim())) f.push('祝日は自動表示されます（登録すると二重になります）');
  else if (WATCH.test(e.title) || e.cat === '休業日' || e.cat === '授業日') f.push('日付の確定が必要な行事');
  if (h) f.push(`${h}に当たります`); else if ((w === 0 || w === 6) && !(w === wd(e.date))) f.push(`${WD[w]}曜に当たります`);
  return f;
}
function rollover(src, doc, mode) { return [...src].filter(e => valid(e.date)).sort(sortEv).map(e => { const s = shift(e.date, doc.fy, mode), len = diff(e.date, endOf(e)), r = { ev: e, mode, date: s.date, end: len ? add(s.date, len) : '', note: s.note }; r.flags = judge(doc, r); r.on = !HOLN.test(nfkc(e.title).trim()); r.ok = false; return r; }); }
function applyRollover(rows) { return rows.filter(r => r.on).map(r => { const e = JSON.parse(JSON.stringify(r.ev)); delete e.wd; return Object.assign(e, { id: uid(), date: r.date, end: r.end || '', status: r.flags.length && !r.ok ? '要確認' : '' }); }); }

/* ---------- CSV ---------- */
const spOut = sp => Object.entries(sp || {}).map(([k, v]) => `${k}=${v.join === '不参加' ? '不参加' : `${v.t1 || ''}-${v.t2 || ''}`}`).join(';');
const spIn = s => { const o = {}; String(s || '').split(';').forEach(x => { const [k, v] = x.split('='); if (!k || !v) return; if (v.trim() === '不参加') o[k.trim()] = { join: '不参加' }; else { const [a, b] = v.split('-'); o[k.trim()] = { join: '時間変更', t1: normTime(a), t2: normTime(b) }; } }); return Object.keys(o).length ? o : undefined; };
const evRow = (doc, e) => FIELDS.map(([k]) => k === 'wd' ? (valid(e.date) ? WD[wd(e.date)] : '') : k === 'sp' ? spOut(e.sp) : k === 'bell' ? ((bellById(doc, e.bell) || {}).name || e.bell || '') : k === 'open' ? e.open || (INTERNAL.includes(e.cat) ? '校内' : '公開') : e[k] || '');
/* 表計算で開いたとき数式として動かないようにする */
const q = s => { s = String(s); if (/^[=+@\-\t]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toCSV = doc => '\uFEFF' + [FIELDS.map(f => f[1]), ...[...doc.events].sort(sortEv).map(e => evRow(doc, e))].map(r => r.map(q).join(',')).join('\r\n') + '\r\n';
function parseCSV(s, sep) {
  s = s.replace(/^\uFEFF/, ''); sep = sep || (s.split('\n')[0].includes('\t') ? '\t' : ','); const rows = [[]]; let c = '', inq = false;
  for (let i = 0; i < s.length; i++) { const ch = s[i]; if (inq) { if (ch === '"') { if (s[i + 1] === '"') { c += '"'; i++; } else inq = false; } else c += ch; } else if (ch === '"' && c === '') inq = true; else if (ch === sep) { rows[rows.length - 1].push(c); c = ''; } else if (ch === '\n') { rows[rows.length - 1].push(c.replace(/\r$/, '')); c = ''; rows.push([]); } else c += ch; }
  rows[rows.length - 1].push(c.replace(/\r$/, '')); return rows.filter(r => r.some(x => x !== ''));
}

/* ---------- 表の解釈（Excel・CSV・PDF・写真に共通） ----------
   grid[r][c] = {t:文字, conf:0-100, rect, date?:'YYYY-MM-DD'} */
const HEAD = { date: /^(日付|年月日|月日|期日|開始日)$/, title: /^(行事名?|行事予定|予定|内容|件名|名称)$/, end: /^(終了日|最終日)$/, t1: /^(開始|開始時刻)$/, t2: /^(終了|終了時刻)$/, wd: /^(曜日?|曜)$/, cat: /^(区分|種類|種別|分類)$/, target: /^(対象|学年)$/, place: /^(場所|会場|使用場所)$/, open: /^(公開|公開範囲)$/, bell: /^(日課|日課の種類)$/, cut: /^(授業カット|カット)$/, countAs: /^時数扱い$/, lunch: /^給食$/, dismiss: /^(下校|下校時刻)$/, note: /^(備考|メモ)$/, status: /^状態$/, sp: /^特支参加$/ };
function catFromHead(h) { h = nfkc(h); if (/校外|対外|大会|関連/.test(h)) return '校外行事'; if (/会議|研修|職員/.test(h)) return '会議・研修'; if (/出張/.test(h)) return '出張'; if (/学年|\d年/.test(h)) return '学年行事'; return '学校行事'; }
function guessCat(t, dflt) { if (/休業|振替休|代休|閉庁|週休/.test(t)) return '休業日'; if (/土曜授業|登校日/.test(t)) return '授業日'; if (/職員会|研修|部会|委員会\(職|企画会|学年会|校内研/.test(t)) return '会議・研修'; if (/出張/.test(t)) return '出張'; return dflt || '学校行事'; }
const dayNum = t => { t = nfkc(t).replace(/\s/g, ''); let m = /^(\d{1,2})日?$/.exec(t) || (!/^\d{1,2}月$/.test(t) && /^(\d{1,2})日?[(（]?[日月火水木金土][)）]?$/.exec(t)); return m && +m[1] >= 1 && +m[1] <= 31 ? +m[1] : 0; };
const fullDate = (t, fy) => { t = nfkc(t).replace(/\s/g, ''); let m = /^(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})日?/.exec(t); if (m) return ymd(+m[1], +m[2], +m[3]); m = /^(?:令和|R)(\d{1,2}|元)[年.\/](\d{1,2})[月.\/](\d{1,2})/.exec(t); if (m) return ymd(2018 + (m[1] === '元' ? 1 : +m[1]), +m[2], +m[3]); m = /^(\d{1,2})[\/月](\d{1,2})日?/.exec(t); if (m && +m[1] <= 12 && +m[2] <= 31) return ymd(+m[1] >= 4 ? fy : fy + 1, +m[1], +m[2]); return ''; };
const wdOf = t => { const m = /^[(（]?([日月火水木金土])(曜日?)?[)）]?$/.exec(nfkc(t).replace(/\s/g, '')) || /^\d{1,2}日?[(（]?([日月火水木金土])[)）]?$/.exec(nfkc(t).replace(/\s/g, '')); return m ? m[1] : ''; };
const monOf = t => { const m = /(?:^|[^\d])(1[0-2]|[1-9])\s*月(?!\s*\d)/.exec(nfkc(t)); return m ? +m[1] : 0; };
function splitEvents(t) { const depth = s => (s.match(/[(（]/g) || []).length - (s.match(/[)）]/g) || []).length; return lite(t).replace(/\u3000/g, '  ').split(/\n|\s{2,}|(?<=[)）])\s+/).reduce((a, s) => { s = s.trim(); const p = a[a.length - 1]; if (p && s && (depth(p) > 0 || /^[(（]?\d{1,2}[:時]/.test(s) || /^[)）~〜～]/.test(s) || /[~〜～・、]$/.test(p))) a[a.length - 1] = p + s; else a.push(s); return a; }, []).map(s => s.trim()).filter(s => s && !/^[-－―・.,、。|｜\/]+$/.test(s)); }
/* 「（～21日）」「(～7/31)」から終了日を補う */
function rangeEnd(t, date) { const m = /[(（]?[~〜～]\s*(?:(\d{1,2})[\/月])?(\d{1,2})日?(?!:|時|\d)[)）]?/.exec(nfkc(t)); if (!m || /\d\s*[:時]\s*\d*\s*[~〜～]/.test(nfkc(t))) return ''; const y = +date.slice(0, 4), mo = m[1] ? +m[1] : +date.slice(5, 7), e = ymd(mo < +date.slice(5, 7) ? y + 1 : y, mo, +m[2]); return valid(e) && e > date && diff(date, e) < 70 ? e : ''; }
function times(t) { const m = /(\d{1,2}[:時]\d{0,2}分?)\s*[~〜～\-]\s*(\d{1,2}[:時]\d{0,2}分?)?/.exec(nfkc(t)); return m ? [normTime(m[1]), normTime(m[2] || '')] : ['', '']; }

function parseGrid(grid, o) {
  o = Object.assign({ fy: 2026, ocr: false, name: '' }, o); const nR = grid.length, nC = Math.max(0, ...grid.map(r => r.length)), T = (r, c) => { const x = grid[r] && grid[r][c]; return x ? nfkc(x.t).trim() : ''; }, X = (r, c) => (grid[r] && grid[r][c]) || { t: '' };
  const out = [], warn = []; let usedCols = [];
  const mk = (date, title, cell, ex) => Object.assign({ date, title, cat: '学校行事', wd: '', conf: cell.conf == null ? 100 : Math.round(cell.conf), rect: cell.rect, page: o.page || 0, flags: [] }, ex);
  /* A. 見出しつきの一覧（CSV・行事マスター） */
  for (let r = 0; r < Math.min(nR, 15); r++) {
    const h = {}; for (let c = 0; c < nC; c++) for (const k in HEAD) if (h[k] == null && HEAD[k].test(T(r, c).replace(/\s/g, ''))) { h[k] = c; break; }
    if (h.date == null || h.title == null) continue;
    let n = 0; for (let i = r + 1; i < nR; i++) if (X(i, h.date).date || fullDate(T(i, h.date), o.fy)) n++;
    if (!n) continue;
    for (let i = r + 1; i < nR; i++) {
      const title = lite(X(i, h.title).t).trim(), raw = T(i, h.date), date = X(i, h.date).date || fullDate(raw, o.fy); if (!title && !raw) continue; if (!title) { if (date) warn.push(`${i + 1}行目：行事名が空のため読み飛ばしました`); continue; }
      const g = k => h[k] == null ? '' : T(i, h[k]).replace(/^'(?=[=+@\-])/, ''), e = mk(date, title.replace(/^'(?=[=+@\-])/, ''), X(i, h.title), { wd: wdOf(g('wd')), cat: CATS.includes(g('cat')) ? g('cat') : guessCat(title), end: h.end != null ? X(i, h.end).date || fullDate(g('end'), o.fy) : '', t1: normTime(g('t1')), t2: normTime(g('t2')), target: g('target'), place: g('place'), open: g('open'), bell: g('bell'), cut: g('cut'), countAs: g('countAs'), lunch: g('lunch'), dismiss: g('dismiss'), note: g('note'), status: g('status'), sp: spIn(g('sp')) });
      if (!date) e.flags.push(`日付を読み取れません（${raw || '空欄'}）`); out.push(e);
    }
    return { rows: finish(out), warn, mode: '一覧表' };
  }
  /* B. 日付が縦に並ぶ表 */
  const dayCols = [];
  for (let c = 0; c < nC; c++) {
    const hit = []; for (let r = 0; r < nR; r++) { const x = X(r, c), n = x.date ? +x.date.slice(8) : dayNum(x.t) || (fullDate(x.t, o.fy) ? +fullDate(x.t, o.fy).slice(8) : 0); if (n) hit.push([r, n, x.date || fullDate(x.t, o.fy)]); }
    if (hit.length < 5) continue; let seqn = 0; for (let i = 1; i < hit.length; i++) { const d = hit[i][1] - hit[i - 1][1]; if (d === 1 || d === 0 || (hit[i][1] === 1 && hit[i - 1][1] >= 28) || (o.ocr && d === hit[i][0] - hit[i - 1][0])) seqn++; }
    if (seqn / (hit.length - 1) >= (o.ocr ? 0.45 : 0.6)) dayCols.push({ c, hit });
  }
  /* 「1〜31」の列と通し番号などが隣り合うときは左を採る */
  const cols = dayCols.filter((d, i) => !(i && d.c - dayCols[i - 1].c === 1 && d.hit.length <= dayCols[i - 1].hit.length));
  if (!cols.length) return { rows: [], warn: ['日付の列を見つけられませんでした。列の並びを確認するか、表の部分だけを貼り付けてください。'], mode: '不明' };
  const nameMon = monOf(o.name);
  cols.forEach((dc, k) => {
    const r0 = dc.hit[0][0], c2 = k + 1 < cols.length ? cols[k + 1].c : nC;
    /* 日付の列の左にある月の列 */
    let monCol = -1; for (const c of [dc.c - 1, dc.c - 2]) { if (c < 0 || (k && c <= cols[k - 1].c)) continue; let n = 0, bad = 0; for (let r = r0; r < nR; r++) { const t = T(r, c); if (!t) continue; if (/^(1[0-2]|[1-9])月?$/.test(t)) n++; else bad++; } if (n && bad <= n * 0.2) { monCol = c; break; } }
    let cEnd = c2; if (k + 1 < cols.length) { const c = c2 - 1; if (c > dc.c + 1) { let n = 0, bad = 0; for (let r = r0; r < nR; r++) { const t = T(r, c); if (!t) continue; /^(1[0-2]|[1-9])月?$/.test(t) ? n++ : bad++; } if (n && !bad) cEnd = c; } }
    const headMon = c => { for (let r = r0 - 1; r >= 0; r--) { const m = monOf(T(r, c)) || (/^(1[0-2]|[1-9])$/.test(T(r, c)) && monOf(T(r, c + 1)) === 0 && T(r, c + 1) === '月' ? +T(r, c) : 0); if (m) return m; } return 0; };
    const head = c => { const s = []; for (let r = Math.max(0, r0 - 3); r < r0; r++) { const t = T(r, c); if (t && !monOf(t) && t.length < 16) s.push(t); } return s[s.length - 1] || ''; };
    /* 列ごとの月（12か月一覧：日の列が1つで月の列が並ぶ） */
    const cm = {}; for (let c = dc.c + 1; c < cEnd; c++) cm[c] = headMon(c); const ms = [...new Set(Object.values(cm).filter(Boolean))], multi = ms.length > 1;
    const isWdCol = c => { let n = 0, a = 0; for (let r = r0; r < nR; r++) { const t = T(r, c); if (!t) continue; a++; if (wdOf(t) || t === '祝') n++; } return a > 2 && n / a > 0.6; };
    const wdCols = []; for (let c = dc.c + 1; c < cEnd; c++) if (isWdCol(c)) wdCols.push(c); if (!wdCols.length && dc.c > 0 && isWdCol(dc.c - 1)) wdCols.push(dc.c - 1);
    const evCols = []; for (let c = dc.c + 1; c < cEnd; c++) { if (wdCols.includes(c) || c === monCol) continue; let n = 0, num = 0; for (let r = r0; r < nR; r++) { const t = T(r, c); if (!t) continue; n++; if (/^[\d:.\/~〜～\-\s]+$/.test(t)) num++; } if (n && num / n < 0.7) evCols.push(c); }
    const skip = evCols.filter(c => /^(日課(の種類)?|給食|下校(時刻)?|清掃|時数|校時|\d校時)$/.test(head(c).replace(/\s/g, ''))); if (skip.length) { warn.push(`「${skip.map(head).join('」「')}」の列は行事ではないため読み込みません`); skip.forEach(c => evCols.splice(evCols.indexOf(c), 1)); }
    usedCols.push([dc.c, ...evCols]);
    /* 行→日 */
    const R = []; const at = {}; dc.hit.forEach(h => at[h[0]] = h);
    if (o.ocr) { /* 並びから補正：行番号-日 の多数決 */
      const votes = {}; dc.hit.forEach(([r, n]) => votes[r - n] = (votes[r - n] || 0) + 1); const best = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0];
      if (best != null && votes[best] >= Math.max(4, dc.hit.length * 0.4)) { for (let r = 0; r < nR; r++) { const n = r - best; if (n < 1 || n > 31) continue; if (r < r0 && !evCols.some(c => T(r, c))) continue; const seen = at[r] && at[r][1]; R[r] = { n, fix: seen === n ? '' : seen ? `日付を並びから補正（読み取り「${T(r, dc.c)}」→${n}日）` : `日付を並びから補完（${n}日）` }; } }
      else dc.hit.forEach(([r, n]) => R[r] = { n, fix: '日付の並びが不規則です' });
    } else dc.hit.forEach(([r, n, full]) => R[r] = { n, full });
    let mon = multi ? 0 : (monCol < 0 ? headMon(dc.c) || Object.values(cm).find(Boolean) || (wdCols[0] != null ? headMon(wdCols[0]) : 0) || (cols.length === 1 ? nameMon : 0) : 0), prev = 0, cur = null, unknown = false;
    if (!mon && !multi && monCol < 0) { /* 表題など上の行から */ for (let r = r0 - 1; r >= 0 && !mon; r--) for (let c = (k ? cols[k - 1].c + 1 : 0); c < cEnd && !mon; c++) mon = monOf(T(r, c)); }
    for (let r = Math.min(r0, R.findIndex(Boolean)); r < nR; r++) {
      const x = R[r];
      if (monCol >= 0) { const m = /^(1[0-2]|[1-9])月?$/.exec(T(r, monCol)); if (m && x) { mon = +m[1]; prev = 0; } }
      if (x) { if (x.full) mon = +x.full.slice(5, 7); else if (prev && x.n < prev && !multi && mon) mon = mon % 12 + 1; prev = x.n; cur = x; }
      if (!cur) continue;
      evCols.forEach(c => {
        const cell = X(r, c), txt = cell.t; if (!T(r, c)) return; if (cell.covered && cell.covered !== `${r},${c}`) return;
        const m = multi ? cm[c] : mon, ps = splitEvents(txt); if (!ps.length) return;
        if (!x && /^[※*■●◎]|備考|^\(注/.test(ps[0])) { warn.push(`表の外の注記とみなして読み飛ばしました：「${ps.join(' ').slice(0, 40)}」`); return; }
        const w = multi ? wdCols.filter(q => q < c).pop() : wdCols.filter(q => q < c).pop() ?? wdCols[0], wt = x ? (w != null ? wdOf(T(r, w)) : wdOf(T(r, dc.c))) : '';
        const y = m ? (m >= 4 ? o.fy : o.fy + 1) : 0, date = cur.full || (m ? ymd(y, m, cur.n) : ''), h = head(c);
        ps.forEach(p => { if (o.ocr && valid(date) && holiday(date) && p.length <= holiday(date).length + 2 && [...holiday(date)].filter(z => p.includes(z)).length >= holiday(date).length * 0.6) { warn.push(`${md(date)}「${p}」は${holiday(date)}とみなして読み飛ばしました`); return; } if (HOLN.test(p.trim()) || /^週休日$/.test(p)) { if (valid(date) && (holiday(date) || [0, 6].includes(wd(date)))) { warn.push(`${md(date)}「${p}」は自動表示のため読み飛ばしました`); return; } }
          const e = mk(date, p, cell, { wd: wt, cat: guessCat(p, catFromHead(h)) }); if (valid(date)) { e.end = rangeEnd(p, date); if (e.end) { e.title = p.replace(/[(（]\s*[~〜～][^)）]*[)）]/, '').trim() || p; e.flags.push(`期間「～${md(e.end)}」と判断`); } } [e.t1, e.t2] = times(p); if (e.t1) { const s = e.title.replace(/[(（][^)）]*\d{1,2}[:時][^)）]*[)）]/, '').trim(); if (s) e.title = s; }
          const tg = /^((?:\d年(?:\d組)?|特別支援学級|特支)(?:[・,、](?:\d年(?:\d組)?|特別支援学級|特支))*)[:：]\s*(.+)$/.exec(e.title); if (tg) { e.target = tg[1]; e.title = tg[2]; if (e.cat === '学校行事') e.cat = '学年行事'; } if (/^備考/.test(h)) e.flags.push('備考欄の内容（行事として登録するか確認）');
          if (cell.rs > 1 && R[r + cell.rs - 1] && !multi && m && !e.end && R[r + cell.rs - 1].n > cur.n) { e.end = ymd(y, m, R[r + cell.rs - 1].n); e.flags.push(`結合セルから期間「～${md(e.end)}」と判断`); }
          if (cell.fixed) e.flags.push('時刻・期間の記号を補正しました（数字を確認）');
          if (!m && !cur.full) e.flags.push('月がわかりません'); else if (!valid(date)) e.flags.push(`${m}月${cur.n}日は存在しません`);
          if (cur.fix) e.flags.push(cur.fix); if (!x) e.flags.push('日付欄が空のため上の行の日付と判断'); if (ps.length > 1) e.flags.push('1つの欄を複数の行事に分割'); out.push(e); });
      });
    }
  });
  return { rows: finish(joinDays(out)), warn, mode: cols.length >= 2 ? `${cols.length}か月横並び` : '縦型の一覧', cols: usedCols };
  /* 毎日くり返し書かれた同じ行事を1つの期間にまとめる */
  function joinDays(rows) { const r = [], k = e => nt(e.title) + '|' + (e.target || '') + '|' + e.cat, last = {}; [...rows].map((e, i) => [e, i]).sort((a, b) => a[0].date < b[0].date ? -1 : a[0].date > b[0].date ? 1 : a[1] - b[1]).forEach(([e]) => { if (!valid(e.date)) return r.push(e); const z = /^(.+?)[(（]終[)）]$/.exec(e.title); if (z) { const q = last[nt(z[1]) + '|' + (e.target || '') + '|' + e.cat]; if (q && q.end === e.date) return; e.title = z[1]; e.flags.push('期間の終わりの表示（始まりの日を確認）'); } const q = last[k(e)]; if (q && !e.t1 && add(endOf(q), 1) === e.date && !e.flags.some(f => /不規則/.test(f))) { q.conf = Math.min(q.conf, e.conf); if (e.flags.some(f => /並びから/.test(f)) && !q.flags.some(f => /並びから/.test(f))) q.flags.push('日付を並びから補正した行を含む'); q.end = endOf(e); q.flags = q.flags.filter(f => !/^期間/.test(f)).concat(`期間「～${md(q.end)}」と判断（同じ行事が連日）`); return; } last[k(e)] = e; r.push(e); }); return r; }
  function finish(rows) {
    /* 曜日が別の年度とよく合うなら知らせる */
    const ws = rows.filter(e => e.wd && valid(e.date)); if (ws.length >= 5) { const sc = f => ws.filter(e => { const d = shift(e.date, f, 'date').date; return WD[wd(d)] === e.wd; }).length; const now = sc(o.fy) / ws.length; if (now < 0.6) for (let f = o.fy + 2; f >= o.fy - 12; f--) if (sc(f) / ws.length > 0.9) { warn.unshift(`曜日の並びは${f}年度と一致します。資料の年度を確認してください。`); parseGrid.guess = f; break; } }
    /* 表題に書かれた年度（曜日の一致が今より悪くなるときは採らない） */
    if (!parseGrid.guess) { const q = nfkc(grid.slice(0, 4).map(r => r.map(c => c.t || '').join(' ')).join(' ') + ' ' + (o.name || '')).replace(/\s+/g, ''), m = /(令和|平成)(元|\d{1,2})年(度|(\d{1,2})月)|(20\d\d)年(度|(\d{1,2})月)/.exec(q);
      if (m) { const y = m[5] ? +m[5] : (m[1] === '令和' ? 2018 : 1988) + (m[2] === '元' ? 1 : +m[2]), mo = +(m[4] || m[7] || 0), f = mo && mo < 4 ? y - 1 : y, hit = z => ws.filter(e => WD[wd(shift(e.date, z, 'date').date)] === e.wd).length; if (f !== o.fy && f >= 2000 && f <= 2098 && hit(f) >= hit(o.fy)) { parseGrid.guess = f; warn.unshift(`資料に${f}年度と書かれています。資料の年度を確認してください。`); } } }
    rows.forEach(e => { if (e.wd && valid(e.date) && WD[wd(e.date)] !== e.wd) e.flags.push(`曜日が不一致（資料「${e.wd}」／実際「${WD[wd(e.date)]}」）`); if (e.conf < (o.ocr ? 82 : 70)) e.flags.push(`文字の信頼度が低い（${e.conf}%）`); e.need = e.flags.some(f => !/^期間「|^1つの欄|^結合セル/.test(f)); e.ok = !e.need; e.on = true; });
    return rows;
  }
}

/* ---------- 架空の見本（○○市立みほん小学校） ---------- */
function sample(fy) {
  const doc = newDoc(fy, '小学校', { school: '見本市立みほん小学校', classes: 2, special: [{ name: 'なかよし1組', grade: '3年' }, { name: 'なかよし2組', grade: '5年' }] });
  const b = n => doc.bells.find(x => x.name === n).id, near = (m, d) => { let s = ymd(m >= 4 ? fy : fy + 1, m, d); while ([0, 6].includes(wd(s)) || holiday(s)) s = add(s, 1); return s; }, nth = (m, w, n) => { const y = m >= 4 ? fy : fy + 1, f = wd(ymd(y, m, 1)); return ymd(y, m, 1 + (w - f + 7) % 7 + (n - 1) * 7); };
  const ev = (date, title, cat, o) => doc.events.push(Object.assign({ id: uid(), date, title, cat: cat || '学校行事', target: '全校' }, o));
  ev(ymd(fy, 4, 1), '学年始休業', '休業日', { end: add(near(4, 8), -1) }); ev(near(4, 8), '着任式・始業式', '', { bell: b('特別日課'), cut: '1-2', countAs: '特別活動', t1: '8:40', t2: '9:30', place: '体育館' });
  ev(near(4, 9), '入学式', '', { t1: '10:00', t2: '11:30', place: '体育館', bell: b('特別日課'), cut: '1-4', countAs: '特別活動' }); ev(near(4, 14), '1年生を迎える会', '', { cut: '2', t1: '9:25', t2: '10:10', place: '体育館', countAs: '特別活動' });
  ev(near(4, 16), '全国学力・学習状況調査', '学年行事', { target: '6年', cut: '1-3' }); ev(near(4, 20), '身体測定', '学年行事', { target: '1年・2年' }); ev(near(4, 21), '身体測定', '学年行事', { target: '3年・4年' }); ev(near(4, 22), '授業参観・学級懇談会', '', { bell: b('懇談会日課'), t1: '13:30', t2: '15:00' }); ev(near(4, 24), '避難訓練（火災）', '', { cut: '3', t1: '10:30', t2: '11:15', place: '運動場', countAs: '特別活動' });
  ev(near(5, 8), '遠足', '', { cut: '1-5', bell: b('5時間日課'), lunch: '無', countAs: '特別活動' }); ev(near(5, 14), '内科検診', '学年行事', { target: '1年・3年・5年', t1: '13:30', t2: '15:00', place: '保健室' });
  const und = nth(5, 6, 4); ev(und, '運動会', '', { t1: '8:45', t2: '12:00', place: '運動場', cut: '1-4', countAs: '特別活動', bell: b('特別日課'), lunch: '無', dismiss: '13:00', sp: { 'なかよし1組': { join: '時間変更', t1: '8:45', t2: '11:00' } } }); ev(add(und, 2), '運動会の振替休業日', '休業日'); ev(add(und, 7), '運動会予備日', '校外行事');
  ev(near(6, 3), '歯科検診', '学年行事', { target: '2年・4年・6年', t1: '9:00', t2: '11:00', place: '保健室' }); ev(near(6, 10), 'プール開き', '', { cut: '2', countAs: '体育' }); ev(near(6, 18), '自然体験活動', '学年行事', { target: '5年', end: add(near(6, 18), 1), cut: '1-6' }); ev(near(7, 7), '七夕集会', '', { cut: '1', countAs: '特別活動', place: '体育館' }); ev(near(7, 13), '個人懇談会', '', { end: add(near(7, 13), 3), bell: b('懇談会日課') }); { let z = ymd(fy, 7, 17); while ([0, 6].includes(wd(z))) z = add(z, -1); ev(z, '1学期終業式', '', { cut: '1', bell: b('特別日課'), countAs: '特別活動', place: '体育館' }); }
  ev(ymd(fy, 7, 18), '夏季休業', '休業日', { end: ymd(fy, 8, 31) }); ev(near(8, 24), '校内研修（2学期準備）', '会議・研修', { t1: '9:00', t2: '12:00', place: '図書室' }); ev(near(9, 1), '2学期始業式', '', { cut: '1', bell: b('特別日課'), countAs: '特別活動', place: '体育館' }); ev(near(9, 2), '引き渡し訓練', '', { t1: '13:30', t2: '14:10', cut: '5', countAs: '特別活動' }); ev(near(9, 17), '陸上記録会', '校外行事', { target: '6年', cut: '1-4' });
  ev(near(10, 8), '社会科見学', '学年行事', { target: '3年', cut: '1-4', countAs: '社会' }); ev(near(10, 9), '社会科見学', '学年行事', { target: '4年', cut: '1-4', countAs: '社会' }); ev(near(10, 22), '修学旅行', '学年行事', { target: '6年', end: add(near(10, 22), 1), cut: '1-6', countAs: '特別活動', lunch: '' }); ev(near(10, 28), '就学時健康診断', '', { bell: b('5時間日課'), t1: '13:30', t2: '15:30' });
  const gk = nth(11, 6, 2); ev(gk, '学習発表会', '', { t1: '9:00', t2: '12:00', place: '体育館', cut: '1-4', bell: b('特別日課'), countAs: '特別活動', lunch: '無' }); ev(add(gk, 2), '学習発表会の振替休業日', '休業日'); ev(near(11, 19), '持久走大会', '', { cut: '2-3', countAs: '体育', place: '運動場' }); ev(near(12, 4), '人権集会', '', { cut: '1', countAs: '特別活動', place: '体育館' }); ev(near(12, 14), '個人懇談会', '', { end: add(near(12, 14), 3), bell: b('懇談会日課') }); ev(near(12, 24), '2学期終業式', '', { cut: '1', bell: b('特別日課'), countAs: '特別活動', place: '体育館' });
  ev(add(near(12, 24), 1), '冬季休業', '休業日', { end: add(near(1, 7), -1) }); ev(near(1, 7), '3学期始業式', '', { cut: '1', bell: b('特別日課'), countAs: '特別活動', place: '体育館' }); ev(near(1, 8), '書き初め会', '', { cut: '2-3', countAs: '国語' }); ev(near(1, 20), '避難訓練（地震）', '', { cut: '3', countAs: '特別活動' }); ev(near(2, 3), '新入生体験入学', '', { target: '1年', cut: '3-4', countAs: '生活' }); ev(near(2, 10), '授業参観・学級懇談会', '', { bell: b('懇談会日課') }); ev(near(2, 26), '6年生を送る会', '', { cut: '3-4', countAs: '特別活動', place: '体育館' });
  ev(near(3, 16), '卒業式予行', '', { cut: '3-4', countAs: '特別活動', place: '体育館' }); ev(near(3, 18), '卒業証書授与式', '', { cut: '1-4', countAs: '特別活動', t1: '9:30', t2: '11:30', place: '体育館', bell: b('特別日課'), lunch: '無', dismiss: '12:30' }); ev(near(3, 24), '修了式', '', { cut: '1', bell: b('特別日課'), countAs: '特別活動', place: '体育館' }); ev(add(near(3, 24), 1), '学年末休業', '休業日', { end: ymd(fy + 1, 3, 31) });
  monthsOf(fy).forEach(({ m }) => { if (m === 8) return; ev(nth(m, 3, 2), '職員会議', '会議・研修', { t1: '15:30', t2: '16:40', place: '会議室' }); ev(nth(m, 3, 3), '校内研修', '会議・研修', { t1: '15:30', t2: '16:40', place: '図書室' }); if (![1, 3].includes(m)) ev(nth(m, 2, 3), '教務主任会', '出張', { t1: '14:30', t2: '16:30', place: '市役所' }); });
  const P = { '1年': { 国語: 9, 算数: 4, 生活: 3, 音楽: 2, 図画工作: 2, 体育: 3, 道徳: 1, 特別活動: 1 }, '2年': { 国語: 9, 算数: 5, 生活: 3, 音楽: 2, 図画工作: 2, 体育: 3, 道徳: 1, 特別活動: 1 }, '3年': { 国語: 7, 社会: 2, 算数: 5, 理科: 3, 音楽: 2, 図画工作: 2, 体育: 3, 道徳: 1, 外国語活動: 1, 総合: 2, 特別活動: 1 }, '4年': { 国語: 7, 社会: 3, 算数: 5, 理科: 3, 音楽: 2, 図画工作: 2, 体育: 3, 道徳: 1, 外国語活動: 1, 総合: 2, 特別活動: 1 }, '5年': { 国語: 5, 社会: 3, 算数: 5, 理科: 3, 音楽: 1, 図画工作: 2, 家庭: 2, 体育: 3, 外国語: 2, 道徳: 1, 総合: 2, 特別活動: 1 }, '6年': { 国語: 5, 社会: 3, 算数: 5, 理科: 3, 音楽: 1, 図画工作: 2, 家庭: 2, 体育: 3, 外国語: 2, 道徳: 1, 総合: 2, 特別活動: 1 } };
  doc.settings.grades.forEach((g, gi) => { for (let c = 1; c <= g.classes; c++) { const left = { ...P[g.name] }, tt = doc.tt[`${g.name}${c}組`] = {}; for (let p = 1; p <= 6; p++) for (let w = 1; w <= 5; w++) { const lim = gi < 2 ? 5 : w === 3 ? 5 : 6; tt[w] = tt[w] || {}; if (p > lim) continue; const used = Object.values(tt[w]).map(x => x.s), ks = Object.keys(left).filter(k => left[k] > 0).sort((a, z) => (used.includes(a) - used.includes(z)) || left[z] - left[a] || ((a.charCodeAt(0) + c) % 7 - (z.charCodeAt(0) + c) % 7)); if (!ks.length) break; tt[w][p] = { s: ks[0] }; left[ks[0]]--; } } });
  ['なかよし1組', 'なかよし2組'].forEach((n, i) => { const ex = i ? '5年1組' : '3年1組', tt = doc.tt[n] = {}, sb = b('特別支援学級用日課'); doc.settings.spWd[n] = {}; for (let w = 1; w <= 5; w++) { doc.settings.spWd[n][w] = i ? sb : b('通常日課'); tt[w] = { 1: { s: '自立活動' }, 2: { s: '国語' }, 3: { s: '算数' }, 4: { s: w % 2 ? '生活単元学習' : '個別学習' }, 5: { s: '生活単元学習' } }; Object.entries(doc.tt[ex][w]).forEach(([p, x]) => { if (+p <= 5 && ['音楽', '体育', '図画工作'].includes(x.s)) tt[w][p] = { s: x.s, ex }; }); } doc.targets[n] = { 自立活動: 175, 国語: 140, 算数: 140, 生活単元学習: 210 }; });
  doc.settings.bellWd[3] = b('5時間日課');
  return doc;
}
return { WD, CATS, INTERNAL, KINDS, FIELDS, STD, SP_SUBJ, COLCAT, LONG, pad, ymd, valid, add, wd, diff, lastDay, monthsOf, fyOf, fyDates, monday, md, era, nfkc, t2m, m2t, normTime, holidays, holiday, uid, mkBell, defaultBells, lessons, editBell, bellProblems, newDoc, classesOf, classOf, targets, hits, endOf, sortEv, index, label, isInternal, bellById, bellFor, day, cellEvents, parseCut, planned, hours, confirmDay, unconfirmDay, termIdx, check, shift, judge, rollover, applyRollover, evRow, spIn, spOut, toCSV, parseCSV, parseGrid, guessCat, catFromHead, fullDate, dayNum, wdOf, sample };
});

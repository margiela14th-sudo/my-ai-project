/**
 * 係決めボード：スプレッドシート連携
 * @OnlyCurrentDoc  （このスプレッドシート以外のファイルには触れません）
 *
 * ・先生の「係決めボード.html」とは、接続コードを知っているときだけやり取りします
 * ・子どものタブレットは、受付中のQRコードからだけ入れます（ログイン不要）
 * 名前の最後に _ が付いた関数は、外から呼び出せません
 */
var DATA = '_データ', REC = '記録', OBS = '所見';

function onOpen() {
  SpreadsheetApp.getUi().createMenu('係決めボード').addItem('接続コードを表示', 'showCode').addItem('接続コードを作り直す', 'resetCode').addToUi();
}
function showCode() {
  SpreadsheetApp.getUi().alert('接続コード（先生だけが使います）', prop_('teacher') || newKey_('teacher'), SpreadsheetApp.getUi().ButtonSet.OK);
}
function resetCode() {
  var ui = SpreadsheetApp.getUi();
  if (ui.alert('今の接続コードは使えなくなります。作り直しますか？', ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) return;
  newKey_('teacher'); showCode();
}

/* ---- 入口 ---- */
function doGet(e) {
  var k = e && e.parameter && e.parameter.k;
  if (!kidOk_(k)) return HtmlService.createHtmlOutput('<p style="font:22px sans-serif;padding:2em">今は受付をしていません。先生に、新しいQRコードを出してもらってください。</p>').setTitle('係決めボード').addMetaTag('viewport', 'width=device-width, initial-scale=1');
  var html = HtmlService.createHtmlOutputFromFile('index').getContent().replace('<head>', function () { return '<head><script>window.NET=' + JSON.stringify({ k: k }) + '</script>'; });
  return HtmlService.createHtmlOutput(html).setTitle('係決めボード').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function doPost(e) { // 先生の係決めボードから
  var out;
  try { out = teacher_(JSON.parse(e.postData.contents)); } catch (x) { out = { err: 'error', msg: String(x) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
function api(text) { // 子どものタブレットから
  try { return JSON.stringify(kid_(JSON.parse(text))); } catch (x) { return JSON.stringify({ err: 'error' }); }
}

/* ---- 先生 ---- */
function teacher_(q) {
  var key = prop_('teacher');
  if (!key || q.t !== key) return { err: 'code' };
  return locked_(function () {
    if (q.act === 'open') { if (!prop_('kid') || q.fresh) newKey_('kid'); setProp_('until', String(Date.now() + 2 * 3600 * 1000)); }
    if (q.act === 'close') setProp_('until', '0');
    var d = load_(), res = {};
    if (q.act === 'sync') {
      if (q.state && (q.force || q.rev === d.rev)) { d = { rev: d.rev + 1, state: q.state }; save_(d); res.saved = true; }
      else if (q.rev !== d.rev) res.state = d.state;
      if (q.tables && !res.state) tables_(q.tables);
    }
    if (q.act === 'load') res.state = d.state;
    res.rev = d.rev; res.has = !!d.state; res.kid = prop_('kid'); res.until = Number(prop_('until') || 0);
    return res;
  });
}

/* ---- 子ども ---- */
function kidOk_(k) { return !!k && k === prop_('kid') && Date.now() < Number(prop_('until') || 0); }
function kid_(q) {
  if (!kidOk_(q.k)) return { err: 'closed' };
  if (!q.ops) {
    var d = load_();
    return q.rev === d.rev ? { rev: d.rev } : { rev: d.rev, state: kidState_(d.state) };
  }
  return locked_(function () {
    var d = load_(), S = JSON.parse(d.state), n = 0, ng = 0;
    q.ops.slice(0, 200).forEach(function (o) { if (kidOp_(S, o)) n++; else ng++; });
    if (n) { d = { rev: d.rev + 1, state: JSON.stringify(S) }; save_(d); }
    return { rev: d.rev, state: kidState_(d.state), ng: ng };
  });
}
function kidState_(text) { // 所見・見取りと、ほかの学期の記録はタブレットへ送らない
  var S = JSON.parse(text);
  delete S.obs;
  S.terms = S.terms.map(function (t, i) { return i === S.cur ? t : { name: t.name, boards: null }; });
  return S;
}
function kidOp_(S, o) { // 先生が許した操作だけを受け付ける
  if (!o || o.t !== S.cur) return false;
  var K = S.kids || {}, own = Object.prototype.hasOwnProperty;
  var b = S.terms[S.cur].boards.filter(function (x) { return x.id === o.b; })[0], key = S.cur + '/' + o.b;
  if (!b || (K.off || []).indexOf(b.id) >= 0 || (S.done && S.done[key])) return false;
  var slot = function (id) { return b.slots.filter(function (x) { return x.id === id; })[0]; };
  if (o.o === 'put') {
    if (b.kind === 'group' || !S.roster.some(function (p) { return p.id === o.p; })) return false;
    if (o.s === null) delete b.place[o.p]; else if (slot(o.s)) b.place[o.p] = o.s; else return false;
    return true;
  }
  if (o.o === 'all') {
    var han = S.terms[S.cur].boards.filter(function (x) { return x.kind === 'han'; })[0], ok = {}, place = {};
    if (b.kind !== 'group' || !han || !Array.isArray(o.e)) return false;
    han.slots.forEach(function (h) { ok[h.id] = 1; });
    if (!o.e.every(function (x) { return Array.isArray(x) && own.call(ok, x[0]) && slot(x[1]); })) return false;
    o.e.forEach(function (x) { place[x[0]] = x[1]; }); b.place = place; return true;
  }
  if (o.o === 'text') {
    var s = slot(o.s);
    if (K.job === false || !s || (o.k !== 'job' && o.k !== 'goal') || typeof o.v !== 'string') return false;
    s[o.k] = o.v.slice(0, o.k === 'goal' ? 60 : 500); return true;
  }
  if (o.o === 'prop') {
    var x = o.x; S.props = S.props || [];
    if (K.prop === false || b.kind || !x || typeof x.name !== 'string' || !x.name.trim() || S.props.length >= 40) return false;
    S.props.push({ id: 'i' + Utilities.getUuid().slice(0, 8), t: S.cur, b: b.id, name: x.name.trim().slice(0, 20), cap: Math.min(40, Math.max(1, Math.floor(Number(x.cap)) || 1)), job: String(x.job || '').slice(0, 500) });
    return true;
  }
  if (o.o === 'sent') { S.done = S.done || {}; S.done[key] = 'sent'; return true; }
  return false;
}

/* ---- シートで所見を直したら、係決めボードにも反映する ---- */
function onEdit(e) {
  var r = e.range, sh = r.getSheet();
  if (sh.getName() !== OBS) return;
  var r0 = r.getRow(), c0 = r.getColumn(), v = r.getValues(), last = c0 + v[0].length - 1;
  var keys = sh.getRange(1, 1, 1, last).getValues()[0], ids = sh.getRange(1, 1, r0 + v.length - 1, 1).getValues();
  locked_(function () {
    var d = load_(); if (!d.state) return;
    var S = JSON.parse(d.state), n = 0; S.obs = S.obs || {};
    v.forEach(function (row, i) {
      row.forEach(function (x, j) {
        var m = /^所見:(\d+|y)$/.exec(keys[c0 + j - 1]), id = ids[r0 + i - 1][0];
        if (!m || r0 + i < 3 || !S.roster.some(function (p) { return p.id === id; })) return;
        var t = S.obs[m[1]] = S.obs[m[1]] || {}, o = t[id] = t[id] || {};
        if (String(x).trim()) o.text = String(x); else delete o.text;
        n++;
      });
    });
    if (n) save_({ rev: d.rev + 1, state: JSON.stringify(S) });
  });
}

/* ---- 保存 ---- */
function tables_(t) {
  write_(REC, t.rec); write_(OBS, t.obs);
  var sh = SpreadsheetApp.getActive().getSheetByName(OBS);
  sh.hideRows(1); sh.hideColumns(1); sh.setFrozenRows(2);
  sh.getRange(1, 4, t.obs.length, t.obs[0].length - 3).setWrap(true);
  sh.setColumnWidths(4, t.obs[0].length - 3, 360);
}
function write_(name, rows) {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(name) || ss.insertSheet(name), w = rows[0].length;
  sh.getRange(1, 1, Math.max(sh.getLastRow(), rows.length), w).clearContent();
  var g = sh.getRange(1, 1, rows.length, w); g.setNumberFormat('@');
  g.setValues(rows.map(function (r) { return r.map(function (x) { x = String(x); return /^[=+\-@']/.test(x) ? "'" + x : x; }); })); // 数式として動かさない
}
function load_() {
  var c = CacheService.getScriptCache().get('data');
  if (c) return JSON.parse(c);
  var sh = SpreadsheetApp.getActive().getSheetByName(DATA), d = { rev: 0, state: '' };
  if (sh && sh.getLastRow() > 1) {
    var v = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(function (r) { return String(r[0]); });
    d = { rev: Number(v[0]), state: v.slice(1).map(function (x) { return x.slice(1); }).join('') };
  }
  cache_(d); return d;
}
function save_(d) {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(DATA), rows = [[String(d.rev)]];
  if (!sh) { sh = ss.insertSheet(DATA); sh.hideSheet(); }
  for (var i = 0; i < d.state.length; i += 40000) rows.push(['#' + d.state.slice(i, i + 40000)]); // 1つのセルに入る量に分ける
  if (sh.getLastRow() > rows.length) sh.getRange(rows.length + 1, 1, sh.getLastRow() - rows.length, 1).clearContent();
  var g = sh.getRange(1, 1, rows.length, 1); g.setNumberFormat('@'); g.setValues(rows);
  SpreadsheetApp.flush(); cache_(d);
}
function cache_(d) { var c = CacheService.getScriptCache(); try { c.put('data', JSON.stringify(d), 21600); } catch (x) { c.remove('data'); } }
function locked_(f) { var l = LockService.getScriptLock(); l.waitLock(20000); try { return f(); } finally { l.releaseLock(); } }
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function setProp_(k, v) { PropertiesService.getScriptProperties().setProperty(k, v); }
function newKey_(k) { var v = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, k === 'kid' ? 20 : 40); setProp_(k, v); return v; }

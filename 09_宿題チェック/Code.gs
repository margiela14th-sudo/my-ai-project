/**
 * 宿題チェック（Google Apps Script 版）
 *
 * スプレッドシートに「設定」「記録」の2つのシートを作り、
 *   生徒画面：Webアプリの URL
 *   先生画面：Webアプリの URL の後ろに ?view=teacher
 * で使う。設置のしかたは README.md を参照。
 */
var LOG = '記録';
var CFG = '設定';
var LOG_HEAD = ['日付', '番号', '名前', '終わった宿題', '送信時刻', 'アカウント'];

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('宿題チェック')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function book_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function tz_() { return Session.getScriptTimeZone() || 'Asia/Tokyo'; }
function today_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }
function now_() { return Utilities.formatDate(new Date(), tz_(), 'HH:mm'); }
function clean_(t) { return String(t == null ? '' : t).replace(/[、,\t\n]/g, ' ').trim(); }

/** 最初に1回、エディタから実行する。シートが無ければ作る。 */
function setup() {
  var ss = book_();
  var c = ss.getSheetByName(CFG);
  if (!c) {
    c = ss.insertSheet(CFG);
    c.getRange('B1:B2').setNumberFormat('@');
    c.getRange('A1:B2').setValues([
      ['クラス名', '1年1組'],
      ['先生用パスコード', String(Math.floor(100000 + Math.random() * 900000))]
    ]);
    c.getRange('A4').setValue('宿題');
    c.getRange('A5:A7').setValues([['計算'], ['漢字'], ['音読']]);
    c.getRange('C4:D4').setValues([['番号', '名前']]);
    c.getRange('C5:D7').setNumberFormat('@').setValues([['1', '児童1'], ['2', '児童2'], ['3', '児童3']]);
  }
  var l = ss.getSheetByName(LOG);
  if (!l) {
    l = ss.insertSheet(LOG);
    l.getRange('A:B').setNumberFormat('@');
    l.appendRow(LOG_HEAD);
    l.setFrozenRows(1);
  }
  return { cfg: c, log: l };
}

function readCfg_() {
  var sh = book_().getSheetByName(CFG) || setup().cfg;
  var v = sh.getDataRange().getDisplayValues();
  var get = function (r, c) { return String((v[r] && v[r][c]) || '').trim(); };
  var items = [], students = [];
  for (var r = 4; r < v.length; r++) {
    if (get(r, 0)) items.push(get(r, 0));
    if (get(r, 2)) students.push({ no: get(r, 2), name: get(r, 3) });
  }
  return { className: get(0, 1), pass: get(1, 1), items: items, students: students };
}

function readLog_() {
  var sh = book_().getSheetByName(LOG) || setup().log;
  var v = sh.getDataRange().getDisplayValues();
  var out = [];
  for (var i = 1; i < v.length; i++) {
    if (!v[i][0]) continue;
    out.push({
      row: i + 1,
      date: String(v[i][0]).trim(),
      no: String(v[i][1]).trim(),
      done: String(v[i][3] || '').split('、').filter(function (x) { return x; }),
      time: String(v[i][4] || '')
    });
  }
  return out;
}

function auth_(pass) {
  var c = readCfg_();
  if (!c.pass || String(pass == null ? '' : pass).trim() !== c.pass) throw new Error('パスコードがちがいます');
  return c;
}

function pub_(c) { return { className: c.className, items: c.items, students: c.students }; }

/* ---------- 生徒画面から呼ぶ ---------- */

function getConfig() { return pub_(readCfg_()); }

function getMine(no) {
  var d = today_();
  var hit = readLog_().filter(function (x) { return x.date === d && x.no === String(no); })[0];
  return { date: d, done: hit ? hit.done : null, time: hit ? hit.time : '' };
}

function submit(no, done) {
  var c = readCfg_();
  var st = c.students.filter(function (s) { return s.no === String(no); })[0];
  if (!st) throw new Error('番号が名簿にありません');
  done = done || [];
  var list = c.items.filter(function (i) { return done.indexOf(i) >= 0; });
  var d = today_(), t = now_(), email = '';
  try { email = Session.getActiveUser().getEmail() || ''; } catch (e) { email = ''; }
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = book_().getSheetByName(LOG) || setup().log;
    var row = [d, st.no, st.name, list.join('、'), t, email];
    var hit = readLog_().filter(function (x) { return x.date === d && x.no === st.no; })[0];
    if (hit) sh.getRange(hit.row, 1, 1, row.length).setValues([row]);
    else sh.appendRow(row);
  } finally {
    lock.releaseLock();
  }
  return { date: d, done: list, time: t };
}

/* ---------- 先生画面から呼ぶ（パスコードが必要） ---------- */

function teacherData(pass, dates) {
  var c = auth_(pass);
  var want = {};
  (dates || []).forEach(function (d) { want[String(d)] = true; });
  var rows = readLog_().filter(function (x) { return want[x.date]; }).map(function (x) {
    return { date: x.date, no: x.no, done: x.done, time: x.time };
  });
  var out = pub_(c);
  out.rows = rows;
  return out;
}

function normCfg_(n) {
  n = n || {};
  var items = [];
  (n.items || []).forEach(function (t) { t = clean_(t); if (t && items.indexOf(t) < 0) items.push(t); });
  items = items.slice(0, 10);
  if (!items.length) throw new Error('宿題を1つ以上入れてください');
  var seen = {}, students = [];
  (n.students || []).forEach(function (s) {
    var no = clean_(s && s.no);
    if (!no) return;
    if (seen[no]) throw new Error('番号 ' + no + ' が2回あります');
    seen[no] = true;
    students.push({ no: no, name: clean_(s.name) });
  });
  return { className: clean_(n.className), items: items, students: students };
}

function saveConfig(pass, n) {
  auth_(pass);
  var v = normCfg_(n);
  var sh = book_().getSheetByName(CFG);
  var last = Math.max(sh.getLastRow(), 5);
  sh.getRange(5, 1, last - 4, 1).clearContent();
  sh.getRange(5, 3, last - 4, 2).clearContent();
  sh.getRange('B1').setValue(v.className);
  sh.getRange(5, 1, v.items.length, 1).setValues(v.items.map(function (i) { return [i]; }));
  if (v.students.length) {
    sh.getRange(5, 3, v.students.length, 2).setNumberFormat('@')
      .setValues(v.students.map(function (s) { return [s.no, s.name]; }));
  }
  return getConfig();
}

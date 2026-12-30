/**
 * クラス提出チェック Ver.1.0（Google Apps Script）
 * 子ども：WebアプリのURL ／ 先生：URLの最後に ?view=teacher
 * 子どもが「出した」を入力し、先生が実物を見て確定する。設置方法は「設置ガイド.html」。
 * 下の行は、このスプレッドシート以外のファイルを読み書きしないための指定。
 * @OnlyCurrentDoc
 */
var CFG = '設定', DAYS = '課題', LOG = '記録', TZ = 'Asia/Tokyo';
var HEAD = ['日付', '番号', '名前', '本人：出した', '本人：まだ', '本人：もう一度出した',
  '先生：確認', '先生：まだ', '先生：欠席', '先生：対象外', '本人の入力', '先生の確認', 'アカウント'];
var C_COL = { done: 3, not: 4, re: 5 }, T_COL = { ok: 6, ng: 7, ab: 8, na: 9 };

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), s = ss.getSheetByName(CFG);
  if (!s) {
    s = ss.insertSheet(CFG);
    s.getRange(1, 1, 300, 6).setNumberFormat('@');
    s.getRange(1, 1, 2, 2).setValues([['クラス名', '1年1組'], ['先生用パスコード', String(Math.floor(100000 + Math.random() * 900000))]]);
    s.getRange(4, 1, 1, 6).setValues([['いつもの課題', '', '番号', '名前', 'あいことば（なくてもよい）', 'メール（なくてもよい）']]);
    s.getRange(5, 1, 3, 1).setValues([['計算'], ['漢字'], ['音読カード']]);
    s.getRange(5, 3, 3, 2).setValues([['1', '児童1'], ['2', '児童2'], ['3', '児童3']]);
  }
  if (!ss.getSheetByName(DAYS)) mk_(ss, DAYS, ['日付', '課題']);
  if (!ss.getSheetByName(LOG)) mk_(ss, LOG, HEAD);
  try { ss.toast('準備ができました。「設定」シートのB2が先生用パスコードです。', '提出チェック', 20); } catch (e) {}
}
function doGet() {
  return HtmlService.createHtmlOutput(PAGE_()).setTitle('クラス提出チェック')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function onOpen() {
  SpreadsheetApp.getUi().createMenu('提出チェック').addItem('はじめの準備をする', 'setup').addToUi();
}
function mk_(ss, name, head) {
  var s = ss.insertSheet(name);
  s.getRange(1, 1, 1000, head.length).setNumberFormat('@');
  s.getRange(1, 1, 1, head.length).setValues([head]);
  s.setFrozenRows(1);
}
function sh_(n) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName(n)) setup();
  return ss.getSheetByName(n);
}
/** 行が足りなければ増やす（新しいシートは1000行まで） */
function room_(s, last) { var m = s.getMaxRows(); if (last > m) s.insertRowsAfter(m, last - m + 500); }
function vals_(n) { return sh_(n).getDataRange().getDisplayValues(); }
function fmt_(f) { return Utilities.formatDate(new Date(), TZ, f); }
function today_() { return fmt_('yyyy-MM-dd'); }
function clean_(t) { return String(t == null ? '' : t).replace(/[、,\t\r\n]/g, ' ').trim().slice(0, 40); }
function num_(t) { return clean_(t).normalize('NFKC'); }
function split_(t) { return String(t || '').split('、').filter(String); }
function date_(d) { d = String(d); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('日付が正しくありません'); return d; }
function back_(d, n) { var p = d.split('-'); return new Date(Date.UTC(+p[0], p[1] - 1, p[2] - n)).toISOString().slice(0, 10); }
function weekend_(d) { var p = d.split('-'), w = new Date(Date.UTC(+p[0], p[1] - 1, +p[2])).getUTCDay(); return w === 0 || w === 6; }
function email_() { try { return String(Session.getActiveUser().getEmail() || '').toLowerCase(); } catch (e) { return ''; } }
function locked_(fn) {
  var l = LockService.getScriptLock();
  l.waitLock(30000);
  try { var r = fn(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); }
}

function cfg_() {
  var v = vals_(CFG), g = function (r, c) { return String((v[r] && v[r][c]) || '').trim(); }, items = [], st = [];
  for (var r = 4; r < v.length; r++) {
    if (g(r, 0)) items.push(clean_(g(r, 0)));
    if (g(r, 2)) st.push({ no: num_(g(r, 2)), name: g(r, 3), pin: num_(g(r, 4)), mail: g(r, 5).toLowerCase() });
  }
  return { className: g(0, 1), pass: g(1, 1), items: items, students: st };
}
/** 保存ずみの課題 {日付: [課題]} */
function days_() { var o = {}; vals_(DAYS).slice(1).forEach(function (r) { if (r[0]) o[r[0]] = split_(r[1]); }); return o; }
function itemsOf_(d, days, cfg) { return days[d] || (weekend_(d) ? [] : cfg.items); }
function saveDay_(d, items) {
  var v = vals_(DAYS), at = v.length + 1;
  for (var i = 1; i < v.length; i++) if (v[i][0] === d) at = i + 1;
  room_(sh_(DAYS), at);
  sh_(DAYS).getRange(at, 1, 1, 2).setNumberFormat('@').setValues([[d, items.join('、')]]);
}
/** 1行（1人1日）→ {課題: {c:本人, t:先生}} */
function cells_(r) {
  var o = {}, k;
  for (k in C_COL) split_(r[C_COL[k]]).forEach(function (i) { (o[i] = o[i] || { c: '', t: '' }).c = k; });
  for (k in T_COL) split_(r[T_COL[k]]).forEach(function (i) { (o[i] = o[i] || { c: '', t: '' }).t = k; });
  return o;
}
function cell_(o, i) { return o[i] || { c: '', t: '' }; }
/** changes: {番号: function(cells)} を1日分まとめて書く。ロックの中で呼ぶ */
function write_(d, byNo, who, cfg) {
  // 子どもの送信は1行だけ読み書きして、待ち時間を短くする
  var s = sh_(LOG), one = who === 'S', v = one ? s.getRange(1, 1, Math.max(s.getLastRow(), 1), 2).getDisplayValues() : vals_(LOG);
  var next = v.length + 1, at = {}, now = fmt_('MM/dd HH:mm');
  room_(s, next + cfg.students.length);
  for (var i = 1; i < v.length; i++) if (v[i][0] === d) at[v[i][1]] = i;
  cfg.students.forEach(function (st) {
    if (!byNo[st.no]) return;
    var i = at[st.no], r = i ? (one ? s.getRange(i + 1, 1, 1, HEAD.length).getDisplayValues()[0] : v[i].slice(0, HEAD.length)) : HEAD.map(function () { return ''; }), o = cells_(r), k;
    byNo[st.no](o);
    r[0] = d; r[1] = st.no; r[2] = st.name;
    for (k in C_COL) r[C_COL[k]] = Object.keys(o).filter(function (x) { return o[x].c === k; }).join('、');
    for (k in T_COL) r[T_COL[k]] = Object.keys(o).filter(function (x) { return o[x].t === k; }).join('、');
    if (who === 'T') r[11] = now; else { r[10] = now; r[12] = email_(); }
    s.getRange(i ? i + 1 : next++, 1, 1, HEAD.length).setNumberFormat('@').setValues([r]);
  });
}

/* ===== 子どもの画面 ===== */
function studentInfo() {
  var c = cfg_(), m = email_(), me = m && c.students.filter(function (s) { return s.mail === m; })[0];
  return { className: c.className, date: today_(), me: me ? me.no : '',
    list: c.students.map(function (s) { return { no: s.no, pin: !!s.pin, mail: !!s.mail }; }) };
}
function who_(c, no, pin) {
  var s = c.students.filter(function (x) { return x.no === String(no); })[0], m = email_();
  if (!s) throw new Error('番号が名簿にありません');
  if (s.mail && s.mail === m) return { s: s, sure: true };
  if (s.mail && !s.pin) throw new Error('自分のアカウントで開いてください');
  if (s.pin && num_(pin) !== s.pin) { Utilities.sleep(1000); throw new Error('あいことばがちがいます'); }
  return { s: s, sure: !!s.pin };
}
function studentList_(c, st) {
  var t = today_(), days = days_(), from = back_(t, 14), mine = {}, out = [];
  vals_(LOG).slice(1).forEach(function (r) { if (r[1] === st.no) mine[r[0]] = cells_(r); });
  Object.keys(days).filter(function (d) { return d < t; }).sort().forEach(function (d) {
    days[d].forEach(function (i) {
      var x = cell_(mine[d] || {}, i);
      if (x.t === 'ok' || x.t === 'na' || (!x.t && x.c === 'done')) return;
      if (!x.c && !x.t && d < from) return;
      out.push({ date: d, item: i, c: x.c, t: x.t });
    });
  });
  itemsOf_(t, days, c).forEach(function (i) { var x = cell_(mine[t] || {}, i); out.push({ date: t, item: i, c: x.c, t: x.t }); });
  return out;
}
function studentOpen(no, pin) {
  var c = cfg_(), w = who_(c, no, pin);
  return { date: today_(), name: w.sure ? w.s.name : '', list: studentList_(c, w.s) };
}
/** list: [{date,item,done}] */
function studentSend(no, pin, list) {
  var c = cfg_(), w = who_(c, no, pin), can = {};
  studentList_(c, w.s).forEach(function (x) { can[x.date + '|' + x.item] = true; });
  locked_(function () {
    var t = today_(), days = days_(), by = {};
    (list || []).forEach(function (x) { if (can[x.date + '|' + x.item]) (by[x.date] = by[x.date] || []).push(x); });
    if (by[t] && !days[t]) saveDay_(t, itemsOf_(t, days, c));
    Object.keys(by).forEach(function (d) {
      var f = {};
      f[w.s.no] = function (o) {
        by[d].forEach(function (x) {
          var y = o[x.item] = cell_(o, x.item);
          if (y.t === 'ok' || y.t === 'na') return;                    // 先生が確定した分は変えられない
          if (y.t) { y.c = x.done ? 're' : 'not'; return; }
          y.c = x.done ? 'done' : 'not';
        });
      };
      write_(d, f, 'S', c);
    });
  });
  return { time: fmt_('HH:mm'), list: studentList_(c, w.s) };
}

/* ===== 先生の画面（パスコードが必要） ===== */
function auth_(pass) {
  var c = cfg_();
  if (!c.pass || num_(pass) !== c.pass) { Utilities.sleep(1000); throw new Error('パスコードがちがいます'); }
  return c;
}
function names_(c) { return c.students.map(function (s) { return { no: s.no, name: s.name }; }); }
function teacherDay(pass, d) {
  var c = auth_(pass), rows = {};
  d = d ? date_(d) : today_();
  vals_(LOG).slice(1).forEach(function (r) { if (r[0] === d) rows[r[1]] = cells_(r); });
  return { className: c.className, today: today_(), date: d, items: itemsOf_(d, days_(), c), students: names_(c), rows: rows };
}
/** marks: [{date,no,item,t}]  t = ok/ng/ab/na/''(消す) */
function teacherMark(pass, marks) {
  var c = auth_(pass);
  return locked_(function () {
    var days = days_(), by = {};
    (marks || []).forEach(function (m) {
      var d = date_(m.date);
      if ((m.t && !T_COL[m.t]) || itemsOf_(d, days, c).indexOf(m.item) < 0) return;
      ((by[d] = by[d] || {})[m.no] = by[d][m.no] || []).push(m);
    });
    Object.keys(by).forEach(function (d) {
      if (!days[d]) saveDay_(d, itemsOf_(d, days, c));
      var f = {};
      Object.keys(by[d]).forEach(function (no) {
        f[no] = function (o) {
          by[d][no].forEach(function (m) {
            var y = o[m.item] = cell_(o, m.item);
            y.t = m.t || '';
            if (y.c === 're') y.c = 'done';                            // 見直しが終わった
          });
        };
      });
      write_(d, f, 'T', c);
    });
    return true;
  });
}
function list_(a, max) {
  var o = [];
  (a || []).forEach(function (t) { t = clean_(t); if (t && o.indexOf(t) < 0) o.push(t); });
  if (o.length > max) throw new Error('課題は' + max + '個までです');
  return o;
}
function teacherItems(pass, d, items) {
  auth_(pass);
  locked_(function () { saveDay_(date_(d), list_(items, 10)); });
  return teacherDay(pass, d);
}
/** まだ・欠席・もう一度出した、をすべての日から集める */
function teacherLeft(pass) {
  var c = auth_(pass), days = days_(), t = today_(), ok = {}, out = [];
  c.students.forEach(function (s) { ok[s.no] = true; });
  vals_(LOG).slice(1).forEach(function (r) {
    if (!ok[r[1]] || r[0] > t) return;
    var o = cells_(r);
    (days[r[0]] || []).forEach(function (i) {
      var x = cell_(o, i);
      if (x.t === 'ng' || x.t === 'ab' || (!x.t && x.c === 'not')) out.push({ date: r[0], no: r[1], item: i, c: x.c, t: x.t });
    });
  });
  out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  return { students: names_(c), list: out };
}
function teacherSum(pass, from, to) {
  var c = auth_(pass), days = days_(), all = 0, by = {};
  from = date_(from); to = date_(to);
  Object.keys(days).forEach(function (d) { if (d >= from && d <= to) all += days[d].length; });
  c.students.forEach(function (s) { by[s.no] = { no: s.no, name: s.name, ok: 0, ng: 0, ab: 0, na: 0 }; });
  vals_(LOG).slice(1).forEach(function (r) {
    if (!by[r[1]] || r[0] < from || r[0] > to) return;
    var o = cells_(r);
    (days[r[0]] || []).forEach(function (i) { var t = cell_(o, i).t; if (t) by[r[1]][t]++; });
  });
  return { all: all, rows: c.students.map(function (s) { var x = by[s.no]; x.yet = all - x.ok - x.ng - x.ab - x.na; return x; }) };
}
function teacherConfig(pass) {
  var c = auth_(pass), url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { url = ''; }
  return { className: c.className, items: c.items, students: c.students, url: url };
}
function teacherSave(pass, n) {
  auth_(pass);
  var items = list_(n.items, 10), seen = {}, st = [];
  (n.students || []).forEach(function (s) {
    var no = num_(s.no);
    if (!no) return;
    if (seen[no]) throw new Error('番号 ' + no + ' が2回あります');
    seen[no] = true;
    st.push([no, clean_(s.name), num_(s.pin), String(s.mail || '').trim().toLowerCase()]);
  });
  if (!st.length) throw new Error('名簿に1人以上入れてください');
  locked_(function () {
    var s = sh_(CFG), rows = Math.max(s.getLastRow() - 4, 1);
    s.getRange(5, 1, rows, 1).clearContent();
    s.getRange(5, 3, rows, 4).clearContent();
    s.getRange(1, 2, 1, 1).setNumberFormat('@').setValues([[clean_(n.className)]]);
    if (items.length) s.getRange(5, 1, items.length, 1).setNumberFormat('@').setValues(items.map(function (i) { return [i]; }));
    s.getRange(5, 3, st.length, 4).setNumberFormat('@').setValues(st);
  });
  return teacherConfig(pass);
}

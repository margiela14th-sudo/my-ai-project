// Code.gs を模擬スプレッドシートで動かすテスト（node --test で実行）
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function fakeBook() {
  const sheets = {};
  const a1 = s => { // "A1:B2" / "A5" / "A:B"
    const p = s.split(':').map(x => { const m = x.match(/^([A-Z]+)(\d*)$/); return { c: m[1].charCodeAt(0) - 64, r: m[2] ? +m[2] : null }; });
    const e = p[1] || p[0];
    return [p[0].r || 1, p[0].c, (e.r || 1000) - (p[0].r || 1) + 1, e.c - p[0].c + 1];
  };
  function sheet() {
    const g = []; // g[r][c] 0始まり
    const self = {
      g,
      getRange(r, c, nr = 1, nc = 1) {
        if (typeof r === 'string') [r, c, nr, nc] = a1(r);
        const rng = {
          setValues(v) { v.forEach((row, i) => row.forEach((x, j) => { (g[r - 1 + i] ||= [])[c - 1 + j] = String(x); })); return rng; },
          setValue(x) { return rng.setValues([[x]]); },
          setNumberFormat() { return rng; },
          clearContent() { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (g[r - 1 + i]) g[r - 1 + i][c - 1 + j] = ''; return rng; }
        };
        return rng;
      },
      appendRow(row) { g[self.getLastRow()] = row.map(String); },
      getLastRow() { let n = 0; g.forEach((row, i) => { if (row && row.some(x => x)) n = i + 1; }); return n; },
      setFrozenRows() {},
      getDataRange() {
        const n = self.getLastRow(), w = Math.max(1, ...Array.from(g, r => (r ? r.length : 0)));
        return { getDisplayValues: () => Array.from({ length: n }, (_, i) => Array.from({ length: w }, (_, j) => (g[i] && g[i][j]) || '')) };
      }
    };
    return self;
  }
  return {
    sheets,
    getSheetByName: n => sheets[n] || null,
    insertSheet: n => (sheets[n] = sheet())
  };
}

function load(clock = { d: '2026-12-21', t: '16:05' }) {
  const book = fakeBook();
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => book },
    Session: { getScriptTimeZone: () => 'Asia/Tokyo', getActiveUser: () => ({ getEmail: () => '' }) },
    Utilities: { formatDate: (_d, _tz, f) => (f === 'yyyy-MM-dd' ? clock.d : clock.t) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    HtmlService: {},
    Math
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8'), ctx);
  const pass = () => book.sheets['設定'].g[1][1];
  return { ctx, book, clock, pass };
}

test('setup でシートと初期設定ができる', () => {
  const { ctx, pass } = load();
  ctx.setup();
  const c = ctx.getConfig();
  assert.deepStrictEqual([...c.items], ['計算', '漢字', '音読']);
  assert.strictEqual(c.students.length, 3);
  assert.match(pass(), /^\d{6}$/);
  assert.strictEqual(c.pass, undefined, '生徒に見える設定にパスコードを入れない');
});

test('送信すると記録され、同じ日にもう一度送ると上書きされる', () => {
  const { ctx, book, pass } = load();
  ctx.setup();
  let r = ctx.submit('2', ['計算']);
  assert.deepStrictEqual([...r.done], ['計算']);
  r = ctx.submit('2', ['漢字', '計算', 'ないもの']);
  assert.deepStrictEqual([...r.done], ['計算', '漢字'], '設定の順に並び、設定にない項目は捨てる');
  assert.strictEqual(book.sheets['記録'].getLastRow(), 2, '1人1日1行');
  assert.deepStrictEqual([...ctx.getMine('2').done], ['計算', '漢字']);
  assert.strictEqual(ctx.getMine('1').done, null);
  const d = ctx.teacherData(pass(), ['2026-12-21']);
  assert.strictEqual(d.rows.length, 1);
  assert.strictEqual(d.rows[0].no, '2');
});

test('日付が変わると別の行になる', () => {
  const { ctx, book, clock, pass } = load();
  ctx.setup();
  ctx.submit('1', ['計算']);
  clock.d = '2026-12-22';
  ctx.submit('1', ['漢字']);
  assert.strictEqual(book.sheets['記録'].getLastRow(), 3);
  const w = ctx.teacherData(pass(), ['2026-12-21', '2026-12-22']);
  assert.strictEqual(w.rows.length, 2);
  assert.strictEqual(ctx.teacherData(pass(), ['2026-12-22']).rows[0].done[0], '漢字');
});

test('名簿にない番号は送れない', () => {
  const { ctx } = load();
  ctx.setup();
  assert.throws(() => ctx.submit('99', ['計算']), /名簿にありません/);
});

test('先生用の関数はパスコードがちがうと使えない', () => {
  const { ctx } = load();
  ctx.setup();
  assert.throws(() => ctx.teacherData('x', []), /パスコード/);
  assert.throws(() => ctx.saveConfig('', { items: ['a'] }), /パスコード/);
});

test('設定の保存：項目と名簿を入れ替え、重複番号はエラー', () => {
  const { ctx, pass } = load();
  ctx.setup();
  const c = ctx.saveConfig(pass(), { className: '2年3組', items: ['ドリル', 'ドリル', '日記'],
    students: [{ no: '1', name: 'A' }, { no: '2', name: '' }, { no: '3', name: 'C' }, { no: '4', name: 'D' }] });
  assert.strictEqual(c.className, '2年3組');
  assert.deepStrictEqual([...c.items], ['ドリル', '日記']);
  assert.strictEqual(c.students.length, 4);
  const c2 = ctx.saveConfig(pass(), { className: '2年3組', items: ['ドリル'], students: [{ no: '1', name: 'A' }] });
  assert.strictEqual(c2.students.length, 1, '名簿を短くすると古い行は消える');
  assert.deepStrictEqual([...c2.items], ['ドリル']);
  assert.throws(() => ctx.saveConfig(pass(), { items: ['x'], students: [{ no: '1' }, { no: '1' }] }), /2回/);
  assert.throws(() => ctx.saveConfig(pass(), { items: [] }), /1つ以上/);
});

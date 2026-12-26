// 実行: node 09_学級ツール/test/スプレッドシート連携.test.js [画面画像の保存先フォルダ]
// Code.gs を、Google の機能をまねた模擬環境で動かす（実際の Google には接続しない）
const { chromium } = require('playwright');
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm'), http = require('http'), crypto = require('crypto');
const out = process.argv[2], dir = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(dir, '係決めボード.html'), 'utf8');
let jsQR, PNG; try { jsQR = require('jsqr'); PNG = require('pngjs').PNG; } catch (e) {} // あれば QR を実際に読み取る

function mockGas() {
  const props = {}, cache = {}, sheets = {}; let clock = 0;
  const sheet = name => {
    const g = []; // 1始まりのセルを g[r][c] に持つ
    const sh = { g, getName: () => name, hideSheet() {}, hideRows() {}, hideColumns() {}, setFrozenRows() {}, setColumnWidths() {},
      getLastRow: () => { for (let r = g.length - 1; r > 0; r--) if (g[r] && g[r].some(x => x !== undefined && x !== '')) return r; return 0; },
      getRange: (r, c, h = 1, w = 1) => ({ getSheet: () => sh, getRow: () => r, getColumn: () => c, setNumberFormat() {}, setWrap() {},
        clearContent() { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (g[r + i]) g[r + i][c + j] = ''; },
        getValues: () => [...Array(h)].map((_, i) => [...Array(w)].map((_, j) => g[r + i]?.[c + j] ?? '')),
        setValues(v) { assert.equal(v.length, h); v.forEach((row, i) => { assert.equal(row.length, w); row.forEach((x, j) => { assert.ok(String(x).length <= 50000); assert.ok(!/^=/.test(x), '数式が入った'); (g[r + i] ??= [])[c + j] = String(x).replace(/^'/, ''); }); }); } }) };
    return sh;
  };
  const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => sheets[n] = sheet(n) };
  const page = t => ({ t, getContent: () => t, setTitle() { return this; }, addMetaTag() { return this; } });
  const box = { console, JSON, Date: class extends Date { static now() { return Date.now() + clock; } },
    SpreadsheetApp: { getActive: () => ss, flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { if (Buffer.byteLength(v) > 100000) throw Error('big'); cache[k] = v; }, remove: k => delete cache[k] }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { getUuid: () => crypto.randomUUID() },
    HtmlService: { createHtmlOutput: page, createHtmlOutputFromFile: () => page(html) },
    ContentService: { MimeType: {}, createTextOutput: t => ({ t, setMimeType() { return this; } }) } };
  vm.createContext(box); vm.runInContext(fs.readFileSync(path.join(dir, 'スプレッドシート連携', 'Code.gs'), 'utf8'), box);
  return { box, props, cache, sheets, later: ms => { clock += ms; } };
}

(async () => {
  const G = mockGas(), token = G.box.newKey_('teacher');
  const shim = `<script>window.google={script:{get run(){let ok,ng;const o={withSuccessHandler(f){ok=f;return o},withFailureHandler(f){ng=f;return o},api(x){fetch('/run',{method:'POST',body:x}).then(r=>r.text()).then(ok,ng)}};return o}}}</script>`;
  const server = http.createServer((q, a) => {
    let b = ''; q.on('data', d => b += d); q.on('end', () => {
      const u = new URL(q.url, 'http://x'); a.setHeader('Access-Control-Allow-Origin', '*'); a.setHeader('Content-Type', 'text/html; charset=utf-8');
      if (u.pathname === '/run') return a.end(G.box.api(b));
      if (q.method === 'POST') return a.end(G.box.doPost({ postData: { contents: b } }).t);
      a.end(shim + G.box.doGet({ parameter: Object.fromEntries(u.searchParams) }).t);
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const URL0 = `http://127.0.0.1:${server.address().port}/exec`;
  const browser = await chromium.launch(), errors = [];
  const open = async (w, h) => { const c = await browser.newContext({ viewport: { width: w, height: h } }), p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); return p; };
  const shot = (p, n) => out && p.screenshot({ path: path.join(out, n + '.png') });
  const slot = (p, n) => p.locator('.slot', { has: p.locator('h2 button', { hasText: n }) });
  const has = (p, s, m) => slot(p, s).locator('.mag', { hasText: m }).waitFor({ timeout: 15000 });
  const until = async (f, m) => { for (let i = 0; i < 60; i++) { if (await f()) return; await new Promise(r => setTimeout(r, 250)); } throw Error('待っても変わらない: ' + m); };
  const cells = n => (G.sheets[n]?.g || []).filter(Boolean).map(r => r.slice(1));

  const t = await open(1366, 768); await t.goto('file://' + path.join(dir, '係決めボード.html'));
  // 所見：記録だけなら事実だけ。先生が選んだ様子を足す。手直しと作り直し
  await t.click('[data-v=obs]');
  const row = n => t.locator('.ob', { has: t.locator('h3', { hasText: n }) });
  assert.equal(await row('青木').locator('.txt').inputValue(), '1学期は黒板係として、「授業のあとに黒板を消す」「日付・日直を書く」などの仕事を担当しました。掃除では、1班の一員として、場所を交代しながら清掃を担当しました。');
  assert.equal(await row('石川').locator('.txt').inputValue(), '掃除では、1班の一員として、場所を交代しながら清掃を担当しました。');
  await row('青木').locator('[data-g=k][data-k=seki]').click(); await row('青木').locator('[data-g=k][data-k=kyo]').click(); await row('青木').locator('[data-g=c][data-k=tei]').click();
  let v = await row('青木').locator('.txt').inputValue();
  assert.ok(v.includes('仕事を担当し、責任をもって取り組み、友達と協力して進めました。') && v.endsWith('交代しながら清掃を担当し、一つ一つ丁寧に行いました。'), v);
  await row('青木').locator('.memo').fill('チョークの補充にも気付いていました'); await row('石川').locator('.memo').focus();
  assert.ok((await row('青木').locator('.txt').inputValue()).endsWith('チョークの補充にも気付いていました。'));
  await row('石川').locator('.txt').fill('先生が書いた文'); await row('石川').locator('.memo').focus(); await shot(t, '所見');
  await t.selectOption('#oKind', 'y'); v = await row('青木').locator('.txt').inputValue();
  assert.ok(/^学級では、1学期は.+を務め、責任をもって取り組み、友達と協力して進めた。清掃活動では、一つ一つ丁寧に行った。$/.test(v), v); await shot(t, '所見_要録');
  await t.selectOption('#oKind', 't'); assert.equal(await row('石川').locator('.txt').inputValue(), '先生が書いた文');

  // つなぐ（コードちがい → 正しいコード）。名前は送らない設定が最初
  await t.locator('#obs .net').click(); await t.fill('#nUrl', URL0); await t.fill('#nTok', 'ちがう'); await t.click('#nOk'); await t.locator('#nMsg', { hasText: 'ちがいます' }).waitFor();
  await t.fill('#nTok', token); await shot(t, '連携の設定'); await t.click('#nOk'); await until(() => G.sheets['所見'] && G.sheets['記録'], 'シートへの書き出し');
  const all = () => JSON.stringify(Object.values(G.sheets).map(s => s.g));
  assert.ok(!all().includes('青木') && all().includes('1番'));
  assert.equal(cells('所見')[2][1], '1'); assert.ok(cells('所見')[2][3].includes('責任をもって')); assert.equal(cells('所見')[3][3], '先生が書いた文');

  // QRコード
  await t.click('#kids'); await t.click('#kQr'); await t.locator('#qr svg').waitFor(); await shot(t, 'QR');
  const kidUrl = await t.locator('#qu').innerText();
  if (jsQR) { const g = PNG.sync.read(await t.locator('#qr').screenshot()); assert.equal(jsQR(new Uint8ClampedArray(g.data), g.width, g.height).data, kidUrl); console.log('QRの読み取りも確認'); }
  await t.click('#qNo'); await t.click('[data-v="0"]');

  // タブレット2台：自分を選んで、自分の磁石だけ動かす
  const a = await open(1080, 810), b = await open(390, 800);
  await Promise.all([a.goto(kidUrl), b.goto(kidUrl)]);
  await a.locator('#wb .btn').first().waitFor(); await shot(a, 'タブレット_自分を選ぶ');
  await a.locator('#wb .btn', { hasText: /^2番$/ }).click(); await b.locator('#wb .btn', { hasText: /^4番$/ }).click();
  assert.equal(await a.locator('#set,#leave,#doPrint').filter({ visible: true }).count(), 0); assert.ok(!(await a.content()).includes('先生が書いた文'));
  const put = async (p, m, s) => { await p.locator('.mag', { hasText: m }).click(); await slot(p, s).locator('h2 button').click(); };
  await Promise.all([put(a, /^2番$/, '国語係'), put(b, /^4番$/, '社会係'), (async () => { await put(t, '木村', '理科係'); })()]); // 3台同時
  await Promise.all([has(t, '国語係', '石川'), has(t, '社会係', '江口'), has(a, '社会係', /^4番$/), has(a, '理科係', /^7番$/), has(b, '国語係', /^2番$/)]);
  await put(a, /^7番$/, '英語係'); assert.equal(await slot(a, '英語係').locator('.mag').count(), 0); // ほかの人は動かせない
  await shot(a, 'タブレット_係'); await shot(b, 'スマホ_係');
  assert.ok(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // 自分の係の仕事・めあてを書く（数式に見える文字も、シートでただの文字になる）
  assert.equal(await slot(a, '社会係').locator('.job:not([disabled])').count(), 0);
  await slot(a, '国語係').locator('.job').click(); await a.fill('#jg', '=1+1'); await a.click('#jOk');
  await slot(t, '国語係').locator('.job b', { hasText: '=1+1' }).waitFor({ timeout: 15000 });
  // 班の磁石は自分の班だけ、提案
  await a.click('[data-v="2"]'); await put(a, '1班', '廊下'); await t.click('[data-v="2"]'); await has(t, '廊下', '1班');
  await b.click('#idea', { trial: true }).catch(() => {}); await b.click('#idea'); await b.fill('#pn', 'かざり係'); await b.click('#pOk');
  await t.locator('#inbox [data-i=add]').waitFor({ timeout: 15000 }); await t.click('#inbox [data-i=add]'); await slot(b, 'かざり係').waitFor({ timeout: 15000 });

  // シートで所見を直す → 係決めボードに入る。空にすると下書きに戻る
  await t.click('[data-v=obs]'); await until(() => cells('記録')[2]?.[2] === '国語係', '記録シート');
  const edit = (r, c, x) => { const sh = G.sheets['所見']; sh.getRange(r, c).setValues([[x]]); G.box.onEdit({ range: sh.getRange(r, c) }); };
  edit(5, 4, 'シートで直した文'); await until(async () => await row('上田').locator('.txt').inputValue() === 'シートで直した文', 'シート→ボード');
  edit(4, 4, ''); await until(async () => (await row('石川').locator('.txt').inputValue()).startsWith('1学期は国語係として、「=1+1」をめあてに、'), '下書きに戻る');
  await until(() => String(cells('所見')[3][3]).startsWith('1学期は国語係'), 'ボード→シート');
  assert.equal(cells('所見')[4][3], 'シートで直した文');
  G.cache.data = undefined; assert.equal(G.box.load_().rev > 0 && JSON.parse(G.box.load_().state).v, 1); // 保存シートから読み直せる

  // 受付プログラムは、許していない操作を受け付けない
  const k = new URL(kidUrl).searchParams.get('k'), S = () => JSON.parse(G.box.load_().state), kid = o => JSON.parse(G.box.api(JSON.stringify({ k, ops: [o] })));
  const [kb, hb, cb] = S().terms[0].boards, pid = S().roster[8].id;
  for (const o of [{ o: 'obs', t: 0, p: pid, v: 'x' }, { o: 'put', t: 1, b: kb.id, p: pid, s: null }, { o: 'put', t: 0, b: kb.id, p: '__proto__', s: kb.slots[0].id }, { o: 'put', t: 0, b: kb.id, p: pid, s: 'x' }, { o: 'text', t: 0, b: kb.id, s: kb.slots[0].id, k: 'cap', v: '99' }, { o: 'all', t: 0, b: cb.id, e: [['__proto__', cb.slots[0].id]] }, { o: 'prop', t: 0, b: hb.id, x: { name: 'a' } }, null]) assert.equal(kid(o).ng, 1, JSON.stringify(o));
  assert.equal(JSON.parse(G.box.api(JSON.stringify({ k: 'x' }))).err, 'closed'); assert.equal(kid(null).state.obs, undefined);
  assert.equal(G.box.teacher_({ t: k, act: 'load' }).err, 'code');
  await t.click('#kids'); await t.locator('#kb input').nth(0).uncheck(); await t.click('#kSave');
  await until(() => S().kids.off.length === 1, '許可の変更'); assert.equal(kid({ o: 'put', t: 0, b: kb.id, p: pid, s: null }).ng, 1);

  // 開き直してもつながったまま。その間の子どもの操作も入る
  await t.goto('about:blank'); await a.click('[data-v="2"]'); await put(a, '1班', '理科室'); await until(() => { const s = S(); return s.terms[0].boards[2].place[s.terms[0].boards[1].slots[0].id] === s.terms[0].boards[2].slots[3].id; }, 'タブレットの保存');
  await t.goto('file://' + path.join(dir, '係決めボード.html')); await t.click('[data-v="2"]'); await has(t, '理科室', '1班');
  // 別のPC：シートの内容を読み込む
  const t2 = await open(1366, 768); await t2.goto('file://' + path.join(dir, '係決めボード.html')); await t2.click('[data-v=rec]'); await t2.locator('#rec .net').click();
  await t2.fill('#nUrl', URL0); await t2.fill('#nTok', token); await t2.click('#nOk'); await t2.click('#nSheet'); await until(async () => (await t2.locator('#recTable').innerText()).includes('国語係'), '別のPC'); await t2.close();

  // 受付を終わる・2時間で終わる
  await t.click('#kids'); await t.click('#kQr'); await t.locator('#qr svg').waitFor(); await t.click('#qEnd'); await a.locator('#toast', { hasText: '受付は終わりました' }).waitFor({ timeout: 15000 });
  assert.ok(G.box.doGet({ parameter: { k } }).t.includes('受付をしていません'));
  G.box.teacher_({ t: token, act: 'open' }); assert.ok(G.box.kidOk_(k)); G.later(2 * 3600e3 + 1000); assert.equal(G.box.kidOk_(k), false);
  const k2 = G.box.teacher_({ t: token, act: 'open', fresh: true }).kid; assert.notEqual(k2, k); assert.equal(G.box.kidOk_(k), false);
  // 設定ガイドに入れたプログラムが最新
  const guide = fs.readFileSync(path.join(dir, 'スプレッドシート連携', '設定ガイド.html'), 'utf8');
  const pg = await open(1100, 900); await pg.goto('file://' + path.join(dir, 'スプレッドシート連携', '設定ガイド.html'));
  assert.equal(await pg.evaluate(() => document.getElementById('c1').value), fs.readFileSync(path.join(dir, 'スプレッドシート連携', 'Code.gs'), 'utf8')); assert.equal(await pg.evaluate(() => document.getElementById('c2').value), html);
  if (out) await pg.screenshot({ path: path.join(out, 'ガイド.png'), fullPage: true });
  assert.deepEqual(errors, []);
  await browser.close(); server.close(); console.log('スプレッドシート連携：すべて合格（模擬環境）');
})().catch(e => { console.error(e); process.exit(1); });

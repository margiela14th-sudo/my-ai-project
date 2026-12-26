// 実行: node 09_学級ツール/test/所見.test.js [画面画像・Excelの保存先フォルダ]
const { chromium } = require('playwright');
const assert = require('assert'), fs = require('fs'), path = require('path');
const out = process.argv[2];
(async () => {
  const browser = await chromium.launch({ env: { ...process.env, LC_ALL: "C.UTF-8" } }), errors = [], requests = [];
  const t = await browser.newPage({ viewport: { width: 1366, height: 768 } }); t.on('pageerror', e => errors.push(e.message));
  t.on('request', q => { if (!/^(file|blob|data):/.test(q.url())) requests.push(q.url()); });
  await t.goto('file://' + path.join(__dirname, '..', '係決めボード.html')); await t.click('[data-v=obs]');
  const row = n => t.locator('.ob', { has: t.locator('h3', { hasText: n }) }), txt = n => row(n).locator('.txt').inputValue();
  // 記録だけなら事実だけ。先生が選んだ様子と、書いた姿を足す
  assert.equal(await txt('青木'), '1学期は黒板係として、「授業のあとに黒板を消す」「日付・日直を書く」などの仕事を担当しました。掃除では、1班の一員として、場所を交代しながら清掃を担当しました。');
  assert.equal(await txt('石川'), '掃除では、1班の一員として、場所を交代しながら清掃を担当しました。');
  for (const [g, k] of [['k', 'seki'], ['k', 'kyo'], ['c', 'tei']]) await row('青木').locator(`[data-g=${g}][data-k=${k}]`).click();
  await row('青木').locator('.memo').fill('チョークの補充にも気付いていました'); await row('石川').locator('.memo').focus();
  const want = '仕事を担当し、責任をもって取り組み、友達と協力して進めました。掃除では、1班の一員として、場所を交代しながら清掃を担当し、一つ一つ丁寧に行いました。チョークの補充にも気付いていました。';
  assert.ok((await txt('青木')).endsWith(want), await txt('青木'));
  // 手直し、記録から作り直す、要録
  await row('石川').locator('.txt').fill('=1+1 <b>&"手直し"\n2行目'); await row('石川').locator('.memo').focus();
  await row('上田').locator('.txt').fill('仮'); await row('上田').locator('.memo').focus(); await row('上田').locator('[data-re]').click(); assert.ok((await txt('上田')).startsWith('1学期は学級委員として'));
  await t.evaluate(() => scrollTo(0, 0)); if (out) await t.screenshot({ path: path.join(out, '所見.png') });
  await t.selectOption('#oKind', 'y');
  const y = '学級では、1学期は黒板係を務め、責任をもって取り組み、友達と協力して進めた。清掃活動では、一つ一つ丁寧に行った。'; assert.equal(await txt('青木'), y);
  // 2学期にも記録を作り、Excel に全部入る
  await t.selectOption('#term', '1');
  const get = async sel => { const [d] = await Promise.all([t.waitForEvent('download'), t.click(sel)]); return d; };
  const d = await get('#obs .xl'); assert.equal(d.suggestedFilename(), '1年1組_所見と記録.xlsx');
  const file = await d.path(), x = fs.readFileSync(file, 'utf8'); if (out) fs.copyFileSync(file, path.join(out, '所見と記録.xlsx'));
  assert.equal(x.slice(0, 2), 'PK');
  for (const s of ['name="通知表 1学期"', 'name="通知表 2学期"', 'name="要録"', 'name="名簿順の記録"', want, y, '=1+1 &#60;b&#62;&#38;&#34;手直し&#34;\n2行目', '<f>LEN(D2)</f>']) assert.ok(x.includes(s), s);
  await t.click('[data-v=rec]'); await get('#rec .xl');
  // 子ども用の画面に所見は出ない。通信もしない
  await t.click('#kids'); await t.click('#kGo'); assert.equal(await t.locator('[data-v=obs]').count(), 0); assert.equal(await t.locator('#obs').isVisible(), false);
  assert.deepEqual(requests, []); assert.deepEqual(errors, []);
  await browser.close(); console.log('所見：すべて合格');
})().catch(e => { console.error(e); process.exit(1); });

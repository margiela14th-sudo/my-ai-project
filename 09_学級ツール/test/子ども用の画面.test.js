// 実行: node 09_学級ツール/test/子ども用の画面.test.js [画面画像の保存先フォルダ]
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const out = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const t = await ctx.newPage(), errors = [];
  ctx.on('page', q => q.on('pageerror', e => errors.push(e.message))); t.on('pageerror', e => errors.push(e.message));
  const url = 'file://' + path.join(__dirname, '..', '係決めボード.html');
  await t.goto(url);
  const shot = (p, n) => out && p.screenshot({ path: path.join(out, n + '.png') });
  const slot = (p, n) => p.locator('.slot', { has: p.locator('h2 button', { hasText: n }) });
  const put = async (p, m, s) => { await p.locator('.mag', { hasText: m }).click(); await slot(p, s).locator('h2 button').click(); };
  const has = (p, s, m) => slot(p, s).locator('.mag', { hasText: m }).waitFor({ timeout: 4000 });

  // 別の画面で開く：先生用と子ども用が連動する
  await t.click('#kids'); await shot(t, '先生_子ども用の設定'); await t.fill('#kPin', '1234');
  const [k] = await Promise.all([ctx.waitForEvent('page'), t.click('#kWin')]);
  await k.setViewportSize({ width: 1366, height: 768 }); await k.locator('.slot').first().waitFor();
  for (const id of ['set', 'kids', 'doPrint', 'clear', 'leave']) assert.equal(await k.locator('#' + id).isVisible(), false, id);
  assert.equal(await k.locator('[data-v=rec]').count(), 0); assert.ok(await k.locator('#term').isDisabled());
  await shot(k, '子ども_係');
  await put(k, '石川', '国語係'); await has(t, '国語係', '石川');
  await put(t, '江口', '社会係'); await has(k, '社会係', '江口');
  assert.ok(await k.locator('#undo').isDisabled()); // 子どもは先生の操作を取り消せない
  await t.click('#undo'); await t.click('#undo'); // 先生は子どもの操作も取り消せる
  assert.equal(await slot(t, '国語係').locator('.mag').count(), 0);
  await k.waitForFunction(() => !document.querySelector('[data-s] .mag') || ![...document.querySelectorAll('.slot .mag')].some(m => m.textContent.includes('石川')));

  // 仕事・めあてを書く、班のめあて
  await slot(k, '黒板係').locator('.job').click(); await k.fill('#jg', '<i>ぴかぴか</i>にする'); await k.fill('#jx', '黒板を消す'); await shot(k, '子ども_仕事を書く'); await k.click('#jOk');
  await slot(t, '黒板係').locator('.job b', { hasText: '<i>ぴかぴか</i>にする' }).waitFor();
  await k.click('[data-v="1"]'); await slot(k, '1班').locator('.job').click(); assert.equal(await k.locator('#jw').isVisible(), false);
  await k.fill('#jg', '助け合う'); await k.click('#jOk'); await shot(k, '子ども_班');
  await k.click('[data-v="0"]');

  // 提案 → 先生が加える
  await k.click('#idea'); await k.fill('#pn', '<b>かざり係</b>'); await k.fill('#pj', '季節のかざりを作る'); await k.click('#pOk');
  assert.ok((await k.locator('#wait').innerText()).includes('<b>かざり係</b>'));
  await t.locator('#inbox [data-i=add]').waitFor(); await shot(t, '先生_提案が届く'); await t.click('#inbox [data-i=add]');
  await slot(k, 'かざり係').waitFor(); assert.equal(await t.locator('#inbox').isVisible(), false);

  // 先生が設定を開いている間に子どもが動かしても消えない
  await t.click('#set'); await put(k, '石川', '国語係'); await slot(k, '国語係').locator('.job').click(); await k.fill('#jx', '新しい仕事'); await k.click('#jOk');
  await t.fill('#fClass', '1年2組'); await t.click('#ok');
  await has(t, '国語係', '石川'); assert.ok((await slot(t, '国語係').locator('.job').innerText()).includes('新しい仕事'));

  // 全員決まる → 知らせる → 子どもは変えられない → 先生が決定／やり直し
  await t.evaluate(() => { const key = 'kakari-board-v1', s = JSON.parse(localStorage[key]), b = s.terms[0].boards[0]; let i = 0; b.place = {};
    b.slots.forEach(x => { for (let n = 0; n < x.cap && i < 30; n++) b.place[s.roster[i++].id] = x.id; }); localStorage[key] = JSON.stringify(s); });
  await k.locator('#send').waitFor(); await shot(k, '子ども_全員決まった'); await k.click('#send');
  await t.locator('#inbox [data-i=ok]').waitFor(); await shot(t, '先生_できました');
  const placed = () => slot(k, '国語係').locator('.mag').allInnerTexts();
  const before = await placed(); await k.locator('.mag', { hasText: '青木' }).click(); await slot(k, '国語係').locator('h2 button').click(); assert.deepEqual(await placed(), before);
  await t.click('#inbox [data-i=re]'); await k.locator('#send').waitFor(); await k.click('#send');
  await t.click('#inbox [data-i=ok]'); await k.locator('#sent', { hasText: '先生が確認しました' }).waitFor();
  // 印刷にめあてが載る
  await t.click('#doPrint'); assert.ok((await t.locator('#sheet').innerText()).includes('めあて：<i>ぴかぴか</i>にする')); await t.click('#pvClose');

  // 表・抽選・仕事・提案をそれぞれ止められる
  await t.click('#kids'); await t.locator('#kb input').nth(0).check(); await t.locator('#kb input').nth(2).uncheck();
  await t.uncheck('#kJob'); await t.uncheck('#kDraw'); await t.uncheck('#kProp'); await t.click('#kSave');
  await k.locator('#send').waitFor(); assert.equal(await k.locator('#idea').isVisible(), false);
  assert.equal(await k.locator('.job:not([disabled])').count(), 0);
  await put(k, '青木', '黒板係'); assert.equal(await slot(k, '黒板係').locator('.draw').count(), 0); assert.equal(await slot(t, '黒板係').locator('.draw').count(), 1);
  await k.click('[data-v="2"]'); assert.ok((await k.locator('#hint').innerText()).includes('見るだけ'));
  await k.close();

  // この画面を子ども用にする：開き直しても続き、番号で戻る
  await t.click('#kids'); await t.click('#kGo'); await t.reload();
  assert.equal(await t.locator('#set').isVisible(), false);
  await t.click('#leave'); await t.fill('#lPin', '9999'); await t.click('#lOk'); assert.ok((await t.locator('#lErr').innerText()).includes('ちがいます'));
  await t.fill('#lPin', '１２３４'); await t.keyboard.press('Enter'); assert.ok(await t.locator('#set').isVisible());
  // 番号を忘れたとき
  await t.click('#kids'); await t.click('#kGo'); await t.goto('about:blank'); await t.goto(url + '#sensei'); assert.ok(await t.locator('#set').isVisible());
  // タイマー
  await t.click('#tm'); await t.click('[data-m="3"]'); assert.ok(['3:00', '2:59'].includes(await t.locator('#tt').innerText())); await shot(t, 'タイマー');
  await t.click('[data-m="0"]'); assert.equal(await t.locator('#timer').isVisible(), false);
  assert.deepEqual(errors, []);
  await browser.close(); console.log('子ども用：すべて合格');
})().catch(e => { console.error(e); process.exit(1); });

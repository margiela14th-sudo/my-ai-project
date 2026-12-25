// 実行: node 09_学級ツール/test/係決めボード.test.js [画面画像の保存先フォルダ]
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const out = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => { window.print = () => {}; });
  await p.goto('file://' + path.join(__dirname, '..', '係決めボード.html'));
  const shot = n => out && p.screenshot({ path: path.join(out, n + '.png') });
  const mag = n => p.locator(`.mag:not(.ghost)`, { hasText: n });
  const slot = n => p.locator('.slot', { has: p.locator('h2 button', { hasText: n }) });
  const left = () => p.locator('#left').innerText();
  const center = async l => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  await shot('1_係');

  // ドラッグで置く・戻す
  await p.mouse.move(...await center(mag('上田'))); await p.mouse.down();
  await p.mouse.move(...await center(slot('国語係')), { steps: 5 }); await p.mouse.up();
  assert.equal(await slot('国語係').locator('.mag').count(), 1);
  await p.mouse.move(...await center(mag('上田'))); await p.mouse.down();
  await p.mouse.move(...await center(p.locator('#left')), { steps: 5 }); await p.mouse.up();
  assert.equal(await slot('国語係').locator('.mag').count(), 0);
  // タップで選んで置く（空き場所／すでに磁石がある場所）
  await mag('上田').click(); await slot('社会係').locator('h2 button').click();
  assert.equal(await slot('社会係').locator('.mag').count(), 1);
  await mag('江口').click(); await mag('上田').click();
  assert.equal(await slot('社会係').locator('.mag').count(), 2);
  // キーボード
  await mag('木村').focus(); await p.keyboard.press('Enter');
  await slot('理科係').locator('h2 button').focus(); await p.keyboard.press('Enter');
  assert.equal(await slot('理科係').locator('.mag').count(), 1);
  // 2本の指で同時に動かす
  const cdp = await ctx.newCDPSession(p);
  const [a, b, c, d] = [await center(mag('久保')), await center(mag('斉藤')), await center(slot('英語係')), await center(slot('音楽係'))];
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await touch('touchStart', [a, b]);
  await touch('touchMove', [[a[0] - 30, a[1]], [b[0] - 30, b[1]]]);
  await touch('touchMove', [c, d]);
  await touch('touchEnd', []);
  assert.equal(await slot('英語係').locator('.mag').count(), 1);
  assert.equal(await slot('音楽係').locator('.mag').count(), 1);
  // 定員オーバーの抽選と「元に戻す」
  assert.equal(await slot('数学係').locator('.mag').count(), 3);
  await slot('数学係').locator('.draw').click();
  assert.equal(await slot('数学係').locator('.mag').count(), 2);
  await shot('2_抽選後');
  await p.click('#undo');
  assert.equal(await slot('数学係').locator('.mag').count(), 3);
  // 再読み込みしても残る
  const l = await left(); await p.reload(); assert.equal(await left(), l);

  // 名簿を入れ替えると見本の配置は消える。番号と名前が分かれた列にも対応
  await p.click('#set'); await shot('3_設定');
  await p.fill('#fRoster', '1\t山田\t一\n２　佐藤 二\n4\t<b>鈴木</b>'); await p.click('#ok');
  assert.equal(await left(), 'まだの人　3人');
  assert.equal(await p.locator('#sample').isVisible(), false);
  await mag('佐藤 二').click(); await slot('黒板係').locator('h2 button').click();
  // 名前の訂正では配置が残る
  await p.click('#set'); await p.fill('#fRoster', '1 山田 一\n2 佐藤 次\n4 <b>鈴木</b>'); await p.click('#ok');
  assert.equal(await slot('黒板係').locator('.mag').innerText(), '佐藤 次');
  // 2学期に変えても1学期の記録が残る
  await p.selectOption('#term', '1');
  assert.equal(await left(), 'まだの人　3人');
  await mag('佐藤 次').click(); await slot('掲示係').locator('h2 button').click();
  await p.click('[data-v=rec]');
  const rows = await p.locator('#recTable tr').allInnerTexts();
  assert.equal(rows[0], '番号\t名前\t1学期 係\t2学期 係\t2学期 掃除');
  assert.equal(rows[2], '2\t佐藤 次\t黒板係\t掲示係\t未定');
  assert.ok(rows[3].startsWith('4\t<b>鈴木</b>'));
  const [dlf] = await Promise.all([p.waitForEvent('download'), p.click('#csv')]);
  assert.ok(require('fs').readFileSync(await dlf.path(), 'utf8').includes('"2","佐藤 次","黒板係","掲示係",""'));

  // 印刷（見本を全員配置した状態で A4 1枚に収まる）
  await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.evaluate(() => { const k = 'kakari-board-v1'; document.querySelector('#clear').click();
    const s = JSON.parse(localStorage[k]); s.terms[0].boards.forEach(b => { let i = 0; b.slots.forEach(x => { for (let n = 0; n < x.cap; n++) b.place[s.roster[i++].id] = x.id; }); }); localStorage[k] = JSON.stringify(s); });
  await p.reload();
  assert.equal(await p.locator('#done').isVisible(), true);
  await shot('4_完成');
  for (const [v, n] of [['0', '係'], ['1', '掃除'], ['rec', '記録']]) {
    await p.click(`[data-v="${v}"]`); await p.click('#doPrint');
    const pdf = await p.pdf({ preferCSSPageSize: true, path: out && path.join(out, `印刷_${n}.pdf`) });
    assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 1, n + 'が1枚に収まらない');
  }
  await shot('5_記録');
  await p.setViewportSize({ width: 390, height: 800 }); await p.click('[data-v="0"]'); await shot('6_スマホ');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  await browser.close(); console.log('すべて合格');
})().catch(e => { console.error(e); process.exit(1); });

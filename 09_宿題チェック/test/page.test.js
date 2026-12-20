// index.html を体験版として開き、生徒の送信が先生画面に出るかを確かめる（node --test で実行）
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { chromium } = require('playwright');

const url = 'file://' + path.join(__dirname, '..', 'index.html');

test('生徒が送ると先生画面に反映される', async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto(url + '#student');
    await page.selectOption('#sNo', '1');
    await page.click('.item:has-text("計算")');
    await page.click('.item:has-text("音読")');
    await page.click('#sSend');
    await page.waitForSelector('#sMsg.ok');
    assert.match(await page.textContent('#sMsg'), /計算・音読/);

    await page.goto(url + '#teacher');
    await page.fill('#tPass', '0000');
    await page.click('#tLoginForm button');
    assert.match(await page.textContent('#tErr'), /パスコード/);
    await page.fill('#tPass', '1234');
    await page.click('#tLoginForm button');
    await page.waitForSelector('#dBody table');
    const row = await page.textContent('#dBody tbody tr:first-child');
    assert.match(row, /1あおい✓×✓\d\d:\d\d/);

    await page.click('[data-tab=week]');
    await page.waitForSelector('#wBody table');
    await page.click('[data-tab=set]');
    await page.fill('#cItems', '計算\n漢字\n音読\n日記');
    await page.click('#setForm button');
    await page.waitForSelector('#setMsg.ok');

    await page.goto(url + '#student');
    await page.reload();
    await page.waitForSelector('.item:has-text("日記")');
    assert.deepStrictEqual(errors, []);
  } finally {
    await browser.close();
  }
});

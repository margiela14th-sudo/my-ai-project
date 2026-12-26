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
  await p.clock.setFixedTime(new Date(2027, 0, 13, 10)); // 水曜日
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
  assert.equal(rows[0], '番号\t名前\t1学期 係\t2学期 係\t2学期 班');
  assert.equal(rows[2], '2\t佐藤 次\t黒板係\t掲示係\t未定');
  assert.ok(rows[3].startsWith('4\t<b>鈴木</b>'));
  const [dlf] = await Promise.all([p.waitForEvent('download'), p.click('#csv')]);
  assert.ok(require('fs').readFileSync(await dlf.path(), 'utf8').includes('"2","佐藤 次","黒板係","掲示係",""'));

  // 印刷（見本を全員配置した状態で A4 1枚に収まる）
  await p.evaluate(() => localStorage.clear()); await p.reload();
  await p.evaluate(() => { const k = 'kakari-board-v1'; document.querySelector('#clear').click();
    const s = JSON.parse(localStorage[k]); s.terms[0].boards.filter(b => b.kind !== 'group').forEach(b => { let i = 0; b.slots.forEach(x => { for (let n = 0; n < x.cap; n++) b.place[s.roster[i++].id] = x.id; }); }); localStorage[k] = JSON.stringify(s); });
  await p.reload();
  assert.equal(await p.locator('#done').isVisible(), true);
  await shot('4_完成');
  for (const [v, n] of [['0', '係'], ['1', '班'], ['2', '掃除'], ['rec', '記録']]) {
    await p.click(`[data-v="${v}"]`); await p.click('#doPrint');
    await p.waitForTimeout(100); await shot('プレビュー_' + n);
    assert.ok((await p.locator('#sheet').innerText()).includes('1年1組')); await p.click('#goPrint');
    const pdf = await p.pdf({ preferCSSPageSize: true, path: out && path.join(out, `印刷_${n}.pdf`) });
    assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 1, n + 'が1枚に収まらない');
  }
  await p.click('[data-v="2"]'); await p.click('#doPrint'); await p.click('[value=simple]'); await p.click('#goPrint');
  const simple = await p.pdf({ preferCSSPageSize: true, path: out && path.join(out, '印刷_掃除_シンプル.pdf') });
  assert.equal((simple.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 1);
  // 名前の磁石の色なし：名前は全員同じ色、班の磁石は色つきのまま。読み込み直しても残る
  const colors = () => p.locator('.mag').evaluateAll(a => new Set(a.map(m => m.style.getPropertyValue('--m'))).size);
  const setColor = async v => { await p.click('#set'); if (v === 'plain') await shot('設定_色'); await p.click(`[value=${v}]`); await p.click('#ok'); };
  await p.click('[data-v="0"]'); assert.ok(await colors() > 1);
  await setColor('plain'); await p.reload(); assert.equal(await colors(), 1); await shot('色なし');
  await p.click('[data-v="2"]'); assert.equal(await colors(), 6);
  await setColor('color'); await p.click('[data-v="0"]'); assert.ok(await colors() > 1);
  // 仕事の内容：表の上で書く、設定で書く、印刷に載る／載せない
  await p.click('[data-v="0"]'); await slot('黒板係').locator('.job').click();
  await p.fill('#jx', '黒板を消す\n<b>日付</b>を書く'); await shot('仕事を書く'); await p.click('#jOk');
  assert.equal(await slot('黒板係').locator('.job').innerText(), '黒板を消す\n<b>日付</b>を書く');
  await p.click('#set'); await p.locator('[data-b="2"] [data-j="0"] [data-k=job]').fill('机を運ぶ');
  await p.locator('[data-b="2"]').scrollIntoViewIfNeeded(); await shot('設定_仕事'); await p.click('#ok');
  await p.click('[data-v="2"]'); assert.equal(await slot('教室').locator('.job').innerText(), '机を運ぶ');
  await p.click('#doPrint'); await p.click('[value=poster]'); assert.ok((await p.locator('#sheet').innerText()).includes('机を運ぶ'));
  await p.uncheck('#withJob'); assert.ok(!(await p.locator('#sheet').innerText()).includes('机を運ぶ')); await p.check('#withJob');
  await p.click('#pvClose'); await p.click('[data-v="0"]'); await p.click('#jobs');
  assert.equal(await p.locator('.job').count(), 0); await shot('仕事をかくす'); await p.click('#jobs');
  // 用紙：すべての大きさ・向きで、指定した寸法の1枚になる
  const mm = { A3: [297, 420], B4: [257, 364], A4: [210, 297], B5: [182, 257] };
  const saved = await p.evaluate(() => localStorage['kakari-board-v1']);
  await Promise.all(['0', '1', '2', 'rec'].map(async v => { // 表ごとに別の画面で並行して確かめる
  const c = await browser.newContext({ viewport: { width: 1366, height: 768 } }), p = await c.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.clock.setFixedTime(new Date(2027, 0, 13, 10));
  await p.addInitScript(o => { window.print = () => {}; localStorage['kakari-board-v1'] ??= o; }, saved);
  await p.goto('file://' + path.join(__dirname, '..', '係決めボード.html'));
  for (const st of v === 'rec' ? [''] : ['simple', 'poster']) for (const d of ['l', 'p']) for (const z of ['A3', 'B4', 'B5', 'A4']) {
    await p.click(`[data-v="${v}"]`); await p.click('#doPrint'); if (st) await p.click(`[value=${st}]`);
    await p.selectOption('#size', z); await p.selectOption('#dir', d);
    if (d === 'l' && z === 'A3') { if (out) await p.screenshot({ path: path.join(out, `よこ_${v}${st}.png`) }); }
    await p.click('#goPrint');
    const f = (await p.pdf({ preferCSSPageSize: true, printBackground: true, path: out && path.join(out, `用紙_${v}${st}_${d}_${z}.pdf`) })).toString('latin1');
    const name = [v, st, d, z].join(' ');
    assert.equal((f.match(/\/Type\s*\/Page\b/g) || []).length, 1, name + ' が1枚に収まらない');
    const box = f.match(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/).slice(1).map(x => x / 72 * 25.4), want = d === 'l' ? [...mm[z]].reverse() : mm[z];
    assert.ok(Math.abs(box[0] - want[0]) < 1 && Math.abs(box[1] - want[1]) < 1, name + ' ' + box);
  }
  await c.close(); }));

  // 40人・係20個・8班・掃除8か所でも、掲示物は A4 1枚に収まる
  const keep = await p.evaluate(() => { const k = 'kakari-board-v1', old = localStorage[k], s = JSON.parse(old), id = i => 'x' + i;
    s.paper = 'poster'; s.roster = [...Array(40)].map((_, i) => ({ id: id(i), no: i + 1, name: '佐々木 けんたろう' }));
    const [a, b, c] = s.terms[0].boards;
    const fill = (bd, n, cap, name) => { bd.slots = [...Array(n)].map((_, i) => ({ id: bd.id + i, name: name(i), cap, job: '次の授業の持ち物を聞く\n授業の連絡を書く\n教材の準備・片付け' })); };
    fill(a, 20, 2, i => '保健体育係' + i); fill(b, 8, 5, i => i + 1 + '班'); fill(c, 8, 1, i => '階段・昇降口' + i);
    a.place = {}; b.place = {}; c.place = {};
    s.roster.forEach((r, i) => { a.place[r.id] = a.slots[i >> 1].id; b.place[r.id] = b.slots[Math.floor(i / 5)].id; });
    b.slots.forEach((h, i) => { c.place[h.id] = c.slots[i].id; });
    localStorage[k] = JSON.stringify(s); return old; });
  await p.reload();
  for (const v of [0, 1, 2]) {
    await p.click(`[data-v="${v}"]`); await p.click('#doPrint'); await p.click('#goPrint');
    const big = await p.pdf({ preferCSSPageSize: true, path: out && path.join(out, `40人_${v}.pdf`) });
    assert.equal((big.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 1, `40人の表${v}が1枚に収まらない`);
  }
  await p.evaluate(o => { localStorage['kakari-board-v1'] = o; }, keep); await p.reload();
  for (const t of ['sky', 'cork', 'board']) { await p.click('#set'); await p.click(`[value=${t}]`); await p.click('#ok'); await p.click('[data-v="0"]'); await shot('デザイン_' + t); }
  await p.click('[data-v=rec]'); await shot('5_記録');

  // 班の磁石と自動交代
  const duty = () => p.locator('.slot').evaluateAll(a => a.map(x => [...x.querySelectorAll('.mag')].map(m => m.textContent).join('+')).join(' '));
  const at = async (m, d) => { await p.clock.setFixedTime(new Date(2027, m - 1, d, 10)); await p.reload(); await p.click('[data-v="2"]'); };
  await at(1, 17); assert.equal(await duty(), '1班 2班 3班 4班 5班 6班'); // 日曜まで同じ
  assert.equal(await p.locator('#wk').innerText(), '1/11〜1/15 の担当');
  assert.ok((await slot('教室').innerText()).includes('青木 はるか'));
  await at(1, 18); assert.equal(await duty(), '6班 1班 2班 3班 4班 5班'); // 月曜に自動で交代
  await shot('7_掃除');
  await p.click('#next'); assert.equal(await duty(), '5班 6班 1班 2班 3班 4班');
  await p.click('#prev'); await p.click('#prev'); assert.equal(await duty(), '1班 2班 3班 4班 5班 6班');
  assert.ok(await p.locator('#prev').isDisabled()); await p.click('#now');
  await p.click('#back1'); assert.equal(await duty(), '1班 2班 3班 4班 5班 6班'); await p.click('#undo');
  // 交代した後の週に磁石を動かしても、その週は見たとおりになり、次の週はそこから1つ進む
  await mag('6班').click(); await p.locator('#left').click();
  assert.equal(await duty(), ' 1班 2班 3班 4班 5班'); assert.equal(await left(), 'まだの班　1班');
  await mag('1班').click(); await slot('教室').locator('h2 button').click();
  await mag('6班').click(); await slot('廊下').locator('h2 button').click();
  assert.equal(await duty(), '1班 6班 2班 3班 4班 5班');
  await p.click('#next'); assert.equal(await duty(), '5班 1班 6班 2班 3班 4班');
  // 1か所に2つの班がいても、何週ずれていても、動かした結果がそのまま出る
  await at(2, 1); await mag('1班').click(); await slot('廊下').locator('h2 button').click();
  assert.ok((await slot('廊下').innerText()).includes('1班')); assert.equal(await slot('廊下').locator('.mag').count(), 2);
  await slot('廊下').locator('.draw').click(); assert.equal(await slot('廊下').locator('.mag').count(), 1);
  // 2週間ごと・交代しない
  const every = async v => { await p.click('#set'); await p.locator('[data-b="2"] [data-k=every]').selectOption(v); await shot('8_設定'); await p.click('#ok'); };
  await p.click('#clear'); await p.click('#now');
  for (const [h, s] of [['1班', '教室'], ['2班', '廊下']]) { await mag(h).click(); await slot(s).locator('h2 button').click(); }
  await every('0'); assert.equal(await p.locator('#week').isVisible(), false);
  await p.click('[data-v=rec]'); assert.ok((await p.locator('#recTable tr').first().innerText()).includes('1学期 掃除'));
  await p.click('[data-v="2"]'); await every('2');
  assert.equal(await p.locator('#wk').innerText(), '1/25〜2/5 の担当');

  // 前の版で保存した自分のクラスのデータを引き継ぐ
  await p.evaluate(() => { localStorage['kakari-board-v1'] = JSON.stringify({ v: 1, sample: false, cls: '2年3組', cur: 0, roster: [{ id: 'a', no: 1, name: '見本 一' }],
    terms: [{ name: '1学期', boards: [{ id: 'k', name: '係', place: { a: 's' }, slots: [{ id: 's', name: '黒板係', cap: 2 }] }, { id: 'c', name: '掃除', place: {}, slots: [{ id: 't', name: '教室', cap: 6 }] }] }, { name: '2学期', boards: null }] }); });
  await p.reload();
  assert.equal(await slot('黒板係').locator('.mag').innerText(), '見本 一');
  await p.click('[data-v="2"]'); assert.equal(await left(), 'まだの班　6班');
  await p.evaluate(() => localStorage.clear()); await p.reload();

  await p.setViewportSize({ width: 390, height: 800 }); await p.click('[data-v="0"]'); await shot('6_スマホ');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  await browser.close(); console.log('すべて合格');
})().catch(e => { console.error(e); process.exit(1); });

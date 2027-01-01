// 年間↔月間↔週間の連動、元に戻す、削除、点検からの移動、バックアップと復元、うるう年の年度作成
const { run, OUT } = require('./_h'), fs = require('fs');
run('連動編集', async ({ p, ok, start }) => {
  await start(false); const cell = (d, c) => p.locator(`[data-add="${d}"]${c ? `[data-col="${c}"]` : ''}`).first(), type = async t => { await p.keyboard.type(t); await p.keyboard.press('Enter'); }, txt = s => p.locator(s).first().innerText();
  // 年間で入力
  await p.click('[data-v=year]'); await p.click('[data-q="0"]'); await cell('2026-04-15').click(); await type('春の遠足'); ok(await p.evaluate(() => App.doc.events.length) === 1, '年間で1件登録');
  await p.click('[data-v=month]'); await p.selectOption('[data-a=ym]', '2026-4'); ok((await cell('2026-04-15', 'school').innerText()).includes('春の遠足'), '月間に反映');
  // 月間で名称変更
  await p.locator('[data-add="2026-04-15"] [data-ev]').first().click(); await p.keyboard.press('Control+A'); await type('全校遠足');
  await p.click('[data-v=week]'); await p.fill('[data-a=wkd]', '2026-04-15'); await p.keyboard.press('Tab'); ok((await cell('2026-04-15', 'school').innerText()).includes('全校遠足'), '月間の変更が週間に反映');
  // 週間で会議を追加
  await cell('2026-04-16', 'meet').click(); await type('職員会議'); await p.click('[data-v=month]'); ok((await cell('2026-04-16', 'meet').innerText()).includes('職員会議'), '週間の追加が月間に反映');
  await p.click('[data-v=year]'); ok(await p.evaluate(() => App.doc.events.length) === 2 && (await p.evaluate(() => document.querySelector('#main').innerText)).includes('全校遠足'), '年間に反映・二重登録なし');
  // 詳細で日付変更
  await p.evaluate(() => { App.S.sel = App.doc.events.find(e => e.title === '全校遠足').id; App.render(); }); await p.locator('[data-e=date]').fill('2026-04-22'); await p.keyboard.press('Tab');
  await p.click('[data-v=week]'); await p.fill('[data-a=wkd]', '2026-04-22'); await p.keyboard.press('Tab'); ok((await cell('2026-04-22', 'school').innerText()).includes('全校遠足'), '日付変更が週間に反映');
  await p.click('[data-a=undo]'); ok(await p.evaluate(() => App.doc.events.some(e => e.date === '2026-04-15')), '元に戻す'); await p.click('[data-a=redo]'); ok(await p.evaluate(() => App.doc.events.some(e => e.date === '2026-04-22')), 'やり直す');
  // 同じ日に複数
  await p.click('[data-v=month]'); for (const t of ['身体測定', '避難訓練', '集金日']) { await cell('2026-04-22', 'school').click({ position: { x: 3, y: 3 } }); const ed = await p.evaluate(() => document.activeElement.value || ''); if (ed) { await p.keyboard.press('Escape'); await p.evaluate(t => App.commit(d => d.events.push(App.newEv('2026-04-22', '学校行事', { title: t }))), t); } else await type(t); }
  const s = await cell('2026-04-22', 'school').innerText(); ok(['全校遠足', '身体測定', '避難訓練', '集金日'].every(x => s.includes(x)), '同日4件', s);
  // 保護者版で会議が消える
  await p.evaluate(() => { App.S.guardian = true; App.render(); }); ok(!(await p.evaluate(() => document.querySelector('#main table').innerText)).includes('職員会議'), '保護者版で会議を除外'); await p.evaluate(() => { App.S.guardian = false; App.render(); });
  // 点検：わざと矛盾を作る
  await p.evaluate(() => App.commit(d => { const N = App.newEv; d.events.push(N('2026-05-12', '学校行事', { title: '集会A', t1: '9:00', t2: '10:00', place: '体育館' }), N('2026-05-12', '学校行事', { title: '集会B', t1: '9:30', t2: '10:30', place: '体育館' }), N('2026-05-13', '学校行事', { title: '逆転', t1: '11:00', t2: '10:00' }), N('2026-05-14', '学校行事', { title: '重なり' }), N('2026-05-14', '学校行事', { title: '重なり' }), N('2027-05-14', '学校行事', { title: '年度外' }), N('2026-08-15', '学校行事', { title: '土曜の行事' }), N('2026-05-15', '学校行事', { title: '曜日違い', wd: '月' })); }));
  await p.click('[data-v=check]'); const ck = await p.evaluate(() => Core.check(App.doc).map(x => x.lv + ':' + x.kind + ':' + x.msg)), has = re => ck.some(x => re.test(x));
  for (const [n, re] of [['場所の重複', /場所/], ['時刻の逆転', /逆転.*時刻|時刻.*逆転|終了.*前/], ['重複登録', /重複/], ['年度外', /年度外/], ['休日の行事', /warn:.*土曜の行事/], ['曜日の不一致', /曜日の不一致/]]) ok(has(re), '点検：' + n, ck.slice(0, 20));
  await p.locator('[data-go]').first().click(); ok(await p.evaluate(() => App.S.view !== 'check' && !!App.S.sel), '点検から該当行事へ移動');
  // 再読み込みで残る
  await p.waitForTimeout(600); const n0 = await p.evaluate(() => App.doc.events.length); await p.reload(); await p.waitForSelector('[data-v=month]'); ok(await p.evaluate(() => App.doc.events.length) === n0, '再読み込み後も保存されている');
  // バックアップ→全削除→復元
  await p.click('[data-a=data]'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-x=json]')]); await dl.saveAs(OUT + '/bk.json'); ok(JSON.parse(fs.readFileSync(OUT + '/bk.json')).years[0].events.length === n0, 'JSONバックアップ');
  await p.evaluate(() => App.commit(d => { d.events = []; })); await p.click('[data-a=data]'); await p.setInputFiles('#rst', OUT + '/bk.json'); await p.click('[data-x=rest]'); await p.click('[data-x=ok]'); ok(await p.evaluate(() => App.doc.events.length) === n0, '復元');
  fs.writeFileSync(OUT + '/bad.json', '{"a":1}'); await p.click('[data-a=data]'); await p.setInputFiles('#rst', OUT + '/bad.json'); await p.click('[data-x=rest]'); await p.waitForTimeout(200); ok((await txt('#toast')).includes('バックアップファイルではありません'), '別のJSONは拒否'); await p.keyboard.press('Escape');
  // 新年度（うるう年 2027年度＝2028/2/29）
  await p.selectOption('[data-a=fy]', 'new'); await p.fill('#n-fy', '2027'); await p.click('[data-x=ok]'); await p.click('[data-v=month]'); await p.selectOption('[data-a=ym]', '2028-2'); ok(await cell('2028-02-29', 'school').count() === 1 && await p.locator('[data-add="2028-02-30"]').count() === 0, 'うるう年 2/29 がある');
  await p.selectOption('[data-a=fy]', '2026'); ok(await p.evaluate(() => App.doc.fy === 2026 && App.doc.events.length) === n0, '年度の切り替え');
});

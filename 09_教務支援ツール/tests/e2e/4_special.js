// 日課の連動、特支日課、時数の確定、週案の変更、画面幅
const { run, OUT } = require('./_h');
run('日課・特支・時数・画面幅', async ({ p, ok, start, b }) => {
  await start(true, 2026); const ev = f => p.evaluate(f);
  // 日課：1時間目を40分にすると後が5分早まる
  await p.click('[data-v=bell]'); const t0 = await ev(() => { const x = App.doc.bells.find(z => z.id === App.S.bell); return [x.items.findIndex(i => i.kind === '授業'), x.items.map(i => i.t2), x.dismiss]; }); const m = p.locator(`[data-bi="${t0[0]}|min"]`); await m.fill('40'); await p.keyboard.press('Tab'); const t1 = await ev(() => { const x = App.doc.bells.find(z => z.id === App.S.bell); return [x.items.map(i => i.t2), x.dismiss]; }); const mm = s => +s.split(':')[0] * 60 + +s.split(':')[1]; ok(mm(t0[1].at(-1)) - mm(t1[0].at(-1)) === 5 && mm(t0[2]) - mm(t1[1]) === 5, '時程の連動', [t0, t1]); await p.click('[data-a=undo]');
  // その日だけの特支日課
  await p.click('[data-v=week]'); await p.fill('[data-a=wkd]', '2026-05-13'); await p.keyboard.press('Tab'); await p.click('[data-a=daysp][data-d="2026-05-13"]'); await p.locator('#ds0').selectOption({ label: '特別支援学級用日課' }); await p.click('#dlg [data-x=ok]'); const sp = await ev(() => { const d = App.doc, ix = Core.index(d), n = c => Core.bellFor(d, '2026-05-13', c, ix['2026-05-13'] || []).name; return [n('なかよし1組'), n('3年1組'), Core.bellFor(d, '2026-05-20', 'なかよし1組', []).name]; }); ok(sp[0] === '特別支援学級用日課' && sp[1] !== sp[0] && sp[2] !== sp[0], '特支だけ・その日だけ日課を変更', sp);
  // 週だけ一括
  await p.click('[data-v=bell]'); await p.fill('#bf', '2026-06-08'); await p.fill('#bt', '2026-06-12'); await p.locator('#bb').selectOption({ label: '短縮日課' }); await p.click('[data-a=bulk]'); ok(await ev(() => ['2026-06-08', '2026-06-12'].every(x => Core.day(App.doc, x).bell.name === '短縮日課') && Core.day(App.doc, '2026-06-15').bell.name !== '短縮日課'), '1週間だけ短縮日課');
  // 日課変更と交流の矛盾を点検
  ok(await ev(() => Core.check(App.doc).some(x => /交流/.test(x.kind + x.msg))), '交流学級との時刻のずれを知らせる');
  // 時数：予定だけでは実施0、確定で増える、取り消しで戻る
  const H = () => ev(() => { const h = Core.hours(App.doc, '5年1組'); return [h.rows.reduce((a, r) => a + r.doneSum, 0), h.remain, h.rows.reduce((a, r) => a + r.cut, 0)]; }); await ev(() => { App.S.cls = '5年1組'; App.S.mon = '2026-04-13'; App.render(); }); ok((await H())[0] === 0, '予定は実施に数えない'); const r0 = (await H())[1]; await p.click('[data-v=plan]');
  await p.locator('[data-pl="2026-04-13|1|s"]').fill('なし'); await p.keyboard.press('Tab'); await p.locator('[data-pl="2026-04-13|2|c"]').fill('小数のかけ算'); await p.keyboard.press('Tab');
  await p.click('[data-a=confw]'); await p.click('#dlg [data-x=ok]'); const h1 = await H(), exp = await ev(() => ['13', '14', '15', '16', '17'].reduce((a, d) => a + Core.planned(App.doc, '5年1組', '2026-04-' + d).filter(x => x.s).length, 0)); ok(h1[0] === exp && h1[1] === r0 - 5, '確定した分だけ実施に入る', [h1, exp, r0]);
  await p.locator('[data-a=unconf]').first().click(); ok((await H())[0] < h1[0], '確定の取り消し'); await p.click('[data-v=hours]'); await p.screenshot({ path: OUT + '/hours.png' });
  ok((await H())[2] > 0, '行事カット時数を集計');
  // 画面幅
  for (const [n, w, h] of [['phone', 390, 844], ['tablet', 820, 1180], ['pc', 1440, 900]]) { await p.setViewportSize({ width: w, height: h }); for (const v of ['year', 'month', 'week', 'plan', 'bell', 'hours', 'master', 'import', 'check', 'set']) { await p.click(`[data-v=${v}]`); const o = await ev(() => document.documentElement.scrollWidth - innerWidth); ok(o <= 1, `${n} ${v} 横はみ出しなし`, o); if (n === 'phone' && ['month', 'week', 'plan'].includes(v)) await p.screenshot({ path: `${OUT}/${n}-${v}.png` }); if (n === 'tablet' && v === 'week') await p.screenshot({ path: `${OUT}/${n}-${v}.png` }); } }
});

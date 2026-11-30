/* 各デザインの代表的なコマを PNG に描き出す（見た目の確認用、録画はしない） */
const h = require('./helpers'); const fs = require('fs');
(async () => {
  const { browser, page, errors } = await h.open();
  await h.addPhotos(page, h.photoFiles(+(process.argv[2] || 9)));
  await page.click('.advanced summary');
  await page.fill('#schoolInput', '架空市立エイト中学校'); await page.fill('#classInput', '2年1組');
  for (const d of ['emotional', 'fresh', 'trailer', 'pop', 'simple']) {
    const shots = await page.evaluate(async (d) => {
      const { Templates, Timeline, Renderer, app } = window.ESM;
      const tl = Timeline.build({ count: app.images.count, design: Templates.getDesign(d), duration: 60, opening: true, ending: true, captions: ['何気ない毎日も、大切な思い出。', '一人ひとりが、物語の主人公。'] });
      app.state.design = d;
      const env = app.makeEnv(d); env.design = d;
      await app.images.ensure([...Array(app.images.count).keys()].slice(0, 12));
      const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const ctx = c.getContext('2d');
      const segs = tl.segments; const ts = [];
      ts.push(segs[0].start + segs[0].dur * 0.7);
      segs.filter(s => s.type === 'slide').slice(0, 4).forEach(s => ts.push(s.start + s.dur * 0.55));
      const card = segs.find(s => s.type === 'card'); if (card) ts.push(card.start + card.dur / 2);
      const sl = segs.find(s => s.caption && s.type === 'slide'); if (sl) ts.push(sl.start + sl.dur * 0.5);
      const tr = segs[2]; if (tr) ts.push(tr.start + tr.trIn * 0.5);
      const e = segs[segs.length - 1]; ts.push(e.start + e.dur * 0.6);
      return ts.map(t => { Renderer.drawFrame(ctx, 1280, 720, tl, t, env); return c.toDataURL('image/jpeg', 0.85); });
    }, d);
    shots.forEach((u, i) => fs.writeFileSync(`${h.OUT}/frame_${d}_${i}.jpg`, Buffer.from(u.split(',')[1], 'base64')));
  }
  console.log('errors', errors);
  await browser.close();
})();

const h = require('./helpers');
(async () => {
  const { browser, page, requests, errors } = await h.open();
  console.log('loaded photos:', await h.addPhotos(page, h.photoFiles(3)));
  await page.click('input[name="duration"][value="30"]', { force: true });
  await page.waitForTimeout(400);
  console.log('plan:', await page.textContent('#planInfo'));
  console.log('format:', await page.textContent('#formatInfo'));
  const t0 = Date.now();
  const r = await h.exportVideo(page, 'smoke_3photos_30s');
  console.log('export took', (Date.now() - t0) / 1000, 's', r.suggested);
  console.log(JSON.stringify(h.probe(r.file)));
  h.frameAt(r.file, 3, h.OUT + '/smoke_t3.png'); h.frameAt(r.file, 12, h.OUT + '/smoke_t12.png');
  await page.screenshot({ path: h.OUT + '/smoke_page.png', fullPage: true });
  console.log('errors:', errors);
  console.log('non-file requests:', requests.filter(u => !u.startsWith('file:') && !u.startsWith('blob:') && !u.startsWith('data:')));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });

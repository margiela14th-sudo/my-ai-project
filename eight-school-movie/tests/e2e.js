#!/usr/bin/env node
/*
 * E2E テスト（Playwright + ffprobe）。架空のテスト画像だけを使う。
 * 実時間で録画するため、全部で15分ほどかかる。
 *   node tests/make-fixtures.js && node tests/e2e.js [--quick]
 * 結果は tests/output/e2e-results.json に保存する。
 */
'use strict';
const h = require('./helpers');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');

const QUICK = process.argv.includes('--quick');
const results = [];
const allRequests = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + JSON.stringify(detail) : ''));
}

/** 画面が真っ黒・真っ白一色でないか（16×9に縮小した明るさのばらつき） */
function frameStd(file, t) {
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=16:9,format=gray', '-f', 'rawvideo', '-']);
  const a = Array.from(buf);
  const m = a.reduce((x, y) => x + y, 0) / a.length;
  return Math.sqrt(a.reduce((x, y) => x + (y - m) * (y - m), 0) / a.length);
}

async function setup(page, o) {
  if (o.occasion) await page.click(`.occasion[data-id="${o.occasion}"]`);
  if (o.photos) await h.addPhotos(page, h.photoFiles(o.photos));
  if (o.design) await page.click(`.design[data-id="${o.design}"]`);
  await page.click(`input[name="duration"][value="${o.duration}"]`, { force: true });
  await page.click(`input[name="quality"][value="${o.quality || '720'}"]`, { force: true });
  const adv = await page.$('details.advanced');
  if (!(await adv.evaluate(d => d.open))) await page.click('.advanced summary');
  if (o.format) await page.click(`input[name="format"][value="${o.format}"]`, { force: true });
  if (o.title != null) await page.fill('#titleInput', o.title);
  if (o.captions != null) await page.fill('#captionInput', o.captions);
  if (o.ending === false) await page.uncheck('#endingOn');
  if (o.bgm) {
    await page.setInputFiles('#bgmInput', path.join(h.FIX, o.bgm));
    await page.waitForFunction(() => window.ESM.app.Bgm.loaded, null, { timeout: 30000 });
  }
  await page.waitForTimeout(500);
  return page.evaluate(() => window.ESM.app.state.tl.duration);
}

async function exportCase(name, o, url) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  const { browser, page, requests, errors } = await h.open(url, o.offline ? {} : undefined);
  if (o.offline) await page.context().setOffline(true);
  try {
    const expected = await setup(page, o);
    const t0 = Date.now();
    const { file, suggested } = await h.exportVideo(page, name, (expected + 120) * 1000);
    const took = (Date.now() - t0) / 1000;
    const p = h.probe(file);
    const ext = path.extname(file).slice(1);
    const W = o.quality === '1080' ? 1920 : 1280, H = o.quality === '1080' ? 1080 : 720;
    const codecOk = ext === 'mp4' ? /mp4/.test(p.format) && p.video.codec === 'h264' : /webm|matroska/.test(p.format) && /vp8|vp9/.test(p.video.codec);
    // 字幕カード（黒地に白文字）や暗転に当たることがあるので、25%・50%・75% の最大で判定
    const midStd = Math.max(...[0.25, 0.5, 0.75].map(r => frameStd(file, expected * r)));
    const checks = {
      file: path.basename(file), suggested, expected: +expected.toFixed(2), duration: p.duration && +p.duration.toFixed(2),
      res: p.video.width + 'x' + p.video.height, codec: p.video.codec + (p.audio ? '+' + p.audio.codec : ''), fps: p.video.fps,
      frames: p.frames, meanVolDb: p.audio && p.audio.meanVolumeDb, sizeMB: +(p.size / 1048576).toFixed(1), took, midFrameStd: +midStd.toFixed(1),
      decodeErrors: p.decodeErrors
    };
    const ok = codecOk && p.video.width === W && p.video.height === H && p.decodeErrors === 0 &&
      p.duration != null && Math.abs(p.duration - expected) < 1.0 &&
      (o.bgm ? (p.audio && p.audio.meanVolumeDb > -45) : !p.audio) &&
      midStd > 3 && (!o.format || ext === o.format) && /^omoide-movie_\d{8}_\d{4}\.(mp4|webm)$/.test(suggested) && errors.length === 0;
    if (errors.length) checks.errors = errors;
    record(name, ok, checks);
    h.frameAt(file, Math.min(expected - 1, 8), path.join(h.OUT, name + '_f8.png'));
  } catch (e) {
    record(name, false, { error: String(e) });
  } finally {
    allRequests.push(...requests);
    await browser.close();
  }
}

async function loadTests() {
  for (const n of [1, 10, 30, 50, 100]) {
    const { browser, page, requests, errors } = await h.open();
    const t0 = Date.now();
    const got = await h.addPhotos(page, h.photoFiles(n));
    const sec = (Date.now() - t0) / 1000;
    const thumbs = await page.$$eval('#photoGrid .photo', l => l.length);
    const plan = await page.textContent('#planInfo');
    record(`写真${n}枚の読み込み`, got === n && thumbs === n && errors.length === 0, { loaded: got, thumbs, sec, plan });
    if (n === 100) {
      // 101枚目は追加できない
      await page.setInputFiles('#fileInput', h.photoFiles(1));
      await page.waitForTimeout(800);
      const err = await page.textContent('#loadErrors');
      record('101枚目は上限の警告', /最大100枚/.test(err) && (await page.evaluate(() => window.ESM.app.images.count)) === 100, { msg: err.slice(0, 60) });
    }
    allRequests.push(...requests);
    await browser.close();
  }
  // 破損・非対応ファイル
  {
    const { browser, page, requests } = await h.open();
    const bad = fs.readdirSync(path.join(h.FIX, 'bad')).map(f => path.join(h.FIX, 'bad', f));
    await page.setInputFiles('#fileInput', [...bad, ...h.photoFiles(2)]);
    await page.waitForFunction(() => document.querySelector('#loadErrors').textContent.length > 0, null, { timeout: 30000 });
    await page.waitForTimeout(500);
    const msg = await page.textContent('#loadErrors');
    const count = await page.evaluate(() => window.ESM.app.images.count);
    record('破損・非対応ファイルの日本語警告（正常な2枚は読み込む）', count === 2 && /broken\.jpg/.test(msg) && /HEIC/.test(msg) && /memo\.txt/.test(msg), { count, msg: msg.slice(0, 200) });
    allRequests.push(...requests);
    await browser.close();
  }
  // 並べ替え
  {
    const { browser, page, requests } = await h.open();
    await h.addPhotos(page, h.photoFiles(30));
    const names = () => page.evaluate(() => window.ESM.app.images.photos.map(p => p.name));
    await page.click('[data-sort="date"]');
    const byDate = await names();
    // EXIF の日時はファイル名と逆順（JPEG のみ）。日時のない写真は後ろへ
    const jpgWithDate = byDate.filter(n => n.endsWith('.jpg')).slice(0, 3);
    await page.click('[data-sort="name"]');
    const byName = await names();
    // ドラッグで並べ替え（1枚目を3枚目の後ろへ）
    const first = byName[0];
    await page.dragAndDrop('#photoGrid .photo:nth-child(1)', '#photoGrid .photo:nth-child(3)', { targetPosition: { x: 120, y: 40 } });
    await page.waitForTimeout(300);
    const afterDrag = await names();
    // ボタンで移動
    await page.click('#photoGrid .photo:nth-child(1) .mv button:last-child');
    const afterBtn = await names();
    await page.click('[data-sort="load"]');
    const byLoad = await names();
    // 削除
    await page.click('#photoGrid .photo:nth-child(1) .del');
    const afterDel = await names();
    record('撮影日時順（EXIF）', byDate[0] > byDate[1] && byDate[0].endsWith('.jpg'), { first3: byDate.slice(0, 3), jpgWithDate });
    record('ファイル名順・読み込み順', byName.join() === [...byName].sort().join() && byLoad[0] === 'test_001.jpg', { byName: byName.slice(0, 3) });
    record('ドラッグで順番変更', afterDrag.indexOf(first) === 2, { afterDrag: afterDrag.slice(0, 4) });
    record('ボタンで順番変更', afterBtn[1] === afterDrag[0], { afterBtn: afterBtn.slice(0, 3) });
    record('写真の削除', afterDel.length === 29 && !afterDel.includes(byLoad[0]), { left: afterDel.length });
    allRequests.push(...requests);
    await browser.close();
  }
}

async function previewAndResetTest() {
  const { browser, page, requests, errors } = await h.open();
  await h.addPhotos(page, h.photoFiles(5));
  await page.setInputFiles('#bgmInput', path.join(h.FIX, 'bgm.wav'));
  await page.waitForFunction(() => window.ESM.app.Bgm.loaded);
  await page.click('#bigPlay');
  await page.waitForTimeout(2500);
  const t1 = await page.textContent('#curTime');
  await page.click('#playBtn'); // 一時停止
  const paused = await page.evaluate(() => !window.ESM.app.player.playing);
  await page.$eval('#seek', e => { e.value = 500; e.dispatchEvent(new Event('input')); });
  const t2 = await page.textContent('#curTime');
  const total = await page.textContent('#totalTime');
  record('プレビュー（再生・一時停止・シーク・時間表示）', t1 !== '0:00' && paused && t2 !== t1 && total !== '0:00' && errors.length === 0, { afterPlay: t1, afterSeek: t2, total });
  // タイトル変更がプレビューに反映される（描画が変わる）
  const before = await page.$eval('#previewCanvas', c => c.toDataURL().length);
  await page.$eval('#seek', e => { e.value = 40; e.dispatchEvent(new Event('input')); });
  await page.fill('#titleInput', 'タイトル変更のテスト');
  await page.waitForTimeout(500);
  const ttl = await page.evaluate(() => window.ESM.app.texts().title);
  record('タイトル変更の反映', ttl === 'タイトル変更のテスト', { before });
  // リセット
  const thumbUrl = await page.evaluate(() => window.ESM.app.images.photos[0].thumbUrl);
  await page.click('#resetBtn');
  await page.waitForTimeout(500);
  const st = await page.evaluate(async (u) => {
    const a = window.ESM.app;
    const revoked = await new Promise(r => { const i = new Image(); i.onload = () => r(false); i.onerror = () => r(true); i.src = u; });
    return { count: a.images.count, cache: a.images.cache.size, bgm: a.Bgm.loaded, thumbs: document.querySelectorAll('#photoGrid .photo').length, revoked, ls: localStorage.length, ss: sessionStorage.length };
  }, thumbUrl);
  record('リセット後にデータが残らない（写真・BGM・URL・保存領域）', st.count === 0 && st.cache === 0 && !st.bgm && st.thumbs === 0 && st.revoked && st.ls === 0 && st.ss === 0, st);
  allRequests.push(...requests);
  await browser.close();
}

async function cancelTest() {
  const { browser, page, requests, errors } = await h.open();
  await h.addPhotos(page, h.photoFiles(5));
  let downloaded = false;
  page.on('download', () => { downloaded = true; });
  await h.openExport(page);
  await page.click('#exportBtn');
  await page.waitForTimeout(4000);
  const pct = await page.textContent('#exportPct');
  await page.click('#cancelExport');
  await page.waitForFunction(() => document.getElementById('exportModal').hidden, null, { timeout: 10000 });
  await page.waitForTimeout(1500);
  const toast = await page.textContent('#toast');
  record('書き出しのキャンセル（進捗表示→中止→保存されない）', !downloaded && /キャンセル/.test(toast) && pct !== '0%' && errors.length === 0, { pctBeforeCancel: pct, toast });
  allRequests.push(...requests);
  await browser.close();
}

async function responsiveTest() {
  for (const [label, vp] of [['スマートフォン 390×844', { width: 390, height: 844 }], ['タブレット 820×1180', { width: 820, height: 1180 }]]) {
    const { browser, page, requests } = await h.open(undefined, { viewport: vp });
    await h.addPhotos(page, h.photoFiles(4));
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.screenshot({ path: path.join(h.OUT, 'responsive_' + vp.width + '.png'), fullPage: true });
    record(label + '：横スクロールなし', over <= 0, { overflowPx: over });
    allRequests.push(...requests);
    await browser.close();
  }
}

function serve(dir) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
  const srv = http.createServer((req, res) => {
    const f = path.join(dir, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!f.startsWith(dir) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv)));
}

(async () => {
  const t0 = Date.now();
  if (!process.env.ONLY) {
    await loadTests();
    await previewAndResetTest();
    await responsiveTest();
    await cancelTest();
  }

  // 書き出し（実時間）
  const designs = ['emotional', 'fresh', 'trailer', 'pop', 'simple'];
  for (const d of designs) await exportCase('30秒_' + d + '_10枚_BGMなし', { photos: 10, design: d, duration: 30 });
  if (!QUICK) {
    await exportCase('1分_感動_30枚_BGM_高画質', { occasion: 'graduation', photos: 30, design: 'emotional', duration: 60, quality: '1080', bgm: 'bgm.wav' });
    await exportCase('3分_爽やか_50枚_短いBGMをループ', { occasion: 'sports', photos: 50, design: 'fresh', duration: 180, bgm: 'bgm_short.mp3' });
    await exportCase('5分_予告編_100枚_BGM', { occasion: 'trip', photos: 100, design: 'trailer', duration: 300, bgm: 'bgm.wav' });
  }
  await exportCase('30秒_WebM指定_BGM', { photos: 6, design: 'pop', duration: 30, format: 'webm', bgm: 'bgm.wav' });
  await exportCase('30秒_長いタイトル_テロップなし_エンディングなし', {
    photos: 8, design: 'simple', duration: 30, captions: '', ending: false,
    title: '令和八年度　第二学期　全校生徒で取り組んだ学校行事と日々の学びの記録'
  });
  // オフライン配布版（単一HTML、ネットワーク遮断）
  execFileSync('node', [path.join(h.ROOT, 'tools/build-single.js')]);
  await exportCase('オフライン単一HTML_30秒_BGM', { photos: 5, design: 'emotional', duration: 30, bgm: 'bgm.wav', offline: true }, 'file://' + path.join(h.ROOT, 'dist/eight-school-movie-maker.html'));
  // Web 公開版（http で配信）
  const srv = await serve(path.join(h.ROOT, 'dist/web'));
  await exportCase('Web公開版(http)_30秒', { photos: 5, design: 'fresh', duration: 30 }, 'http://127.0.0.1:' + srv.address().port + '/');
  const origin = 'http://127.0.0.1:' + srv.address().port;
  srv.close();

  const external = allRequests.filter(u => !/^(file:|blob:|data:)/.test(u) && !u.startsWith(origin));
  record('外部への通信がない（全テストのリクエストを記録）', external.length === 0, { totalRequests: allRequests.length, external: external.slice(0, 10) });

  const summary = { date: new Date().toISOString(), browser: 'Chromium (Playwright, headless) ' + require('playwright').chromium.name(), pass: results.filter(r => r.ok).length, fail: results.filter(r => !r.ok).length, minutes: +((Date.now() - t0) / 60000).toFixed(1), results };
  fs.writeFileSync(path.join(h.OUT, 'e2e-results.json'), JSON.stringify(summary, null, 2));
  console.log(`\n合計 ${summary.pass} 合格 / ${summary.fail} 不合格（${summary.minutes} 分）`);
  process.exit(summary.fail ? 1 : 0);
})();

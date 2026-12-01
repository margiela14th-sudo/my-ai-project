#!/usr/bin/env node
/*
 * 上映モード（Aモード：動画ファイルを作らずにブラウザで上映）の E2E テスト。架空の素材のみ使用。約3分。
 *   node tests/make-fixtures.js && node tests/e2e-screening.js
 * 確認すること：上映の開始・操作・くり返し・終了画面、上映中の描画速度、
 *               オフライン（読み込み後に回線を切断）での上映、動画保存に非対応のブラウザでも上映できること、
 *               写真・音楽の読み込み〜上映で外部への通信がないこと。
 * 結果は tests/output/e2e-screening-results.json
 */
'use strict';
const h = require('./helpers');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execFileSync } = require('child_process');

const results = [];
const allRequests = [];
let serverOrigin = '';
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + JSON.stringify(detail) : ''));
}
const state = page => page.evaluate(() => {
  const a = window.ESM.app;
  return {
    open: a.theater.open, playing: a.player.playing, t: +a.player.time.toFixed(2), D: +a.player.duration.toFixed(2),
    cw: document.getElementById('theaterCanvas').width, ch: document.getElementById('theaterCanvas').height,
    endShown: !document.getElementById('thEnd').hidden, fullscreen: !!document.fullscreenElement
  };
});

async function prepare(page, n, bgm) {
  await h.addPhotos(page, h.photoFiles(n));
  if (bgm) {
    await page.setInputFiles('#bgmInput', path.join(h.FIX, 'bgm.wav'));
    await page.waitForFunction(() => window.ESM.app.Bgm.loaded, null, { timeout: 30000 });
  }
  await page.waitForTimeout(400);
}

/** 上映中に1秒あたり何コマ描けているか */
function measureFps(page, ms) {
  return page.evaluate(ms => new Promise(res => {
    let n = 0; window.ESM.app.player.onUpdate(() => { n++; });
    setTimeout(() => res(+(n / (ms / 1000)).toFixed(1)), ms);
  }), ms);
}

async function screeningTest() {
  for (const [label, vp] of [['1600×900', { width: 1600, height: 900 }], ['1920×1080', { width: 1920, height: 1080 }]]) {
    const { browser, page, requests, errors } = await h.open(undefined, { viewport: vp });
    await prepare(page, 20, true);
    await page.click('#theaterBtn');
    await page.waitForTimeout(2500);
    const s1 = await state(page);
    const fps = await measureFps(page, 4000);
    const s2 = await state(page);
    await page.screenshot({ path: path.join(h.OUT, 'screening_' + vp.width + '.png') });
    record(`上映の開始（全画面・画面に合わせた解像度 ${label}）`, s1.open && s1.playing && s1.fullscreen && s1.cw === Math.min(1920, vp.width) && s2.t > s1.t + 3 && errors.length === 0,
      { start: s1, after4s: s2.t, canvas: s1.cw + 'x' + s1.ch });
    record(`上映中の描画速度 ${label}`, fps >= 20, { fps, note: 'GPU のないクラウド環境で測定' });
    if (vp.width === 1600) {
      // 操作バーは上映中に自動で隠れる
      const idle = await page.evaluate(() => document.getElementById('theater').classList.contains('idle'));
      await page.keyboard.press('Space'); await page.waitForTimeout(200);
      const paused = !(await state(page)).playing;
      const t0 = (await state(page)).t;
      await page.keyboard.press('ArrowRight'); const tR = (await state(page)).t;
      await page.keyboard.press('ArrowLeft'); const tL = (await state(page)).t;
      await page.keyboard.press('Space'); await page.waitForTimeout(500);
      const resumed = (await state(page)).playing;
      record('上映中の操作（操作バーの自動非表示・スペース・←→）', idle && paused && Math.abs(tR - t0 - 10) < 0.2 && Math.abs(tL - t0) < 0.2 && resumed, { idle, paused, t0, tR, tL, resumed });
      // 終了画面（くり返しなし）
      const D = (await state(page)).D;
      await page.evaluate(D => window.ESM.app.player.seek(D - 1.5), D);
      await page.waitForTimeout(2500);
      const se = await state(page);
      record('最後まで上映すると「もう一度上映」画面', !se.playing && se.endShown && se.t >= D - 0.01, se);
      await page.click('#thAgain'); await page.waitForTimeout(800);
      const sa = await state(page);
      record('もう一度上映', sa.playing && sa.t < 2 && !sa.endShown, sa);
      await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      const sx = await state(page);
      record('Esc で上映を終わる（プレビューに戻る）', !sx.open && !sx.playing && !sx.fullscreen, sx);
      // くり返し上映
      await page.check('#loopOn');
      await page.click('#theaterBtn'); await page.waitForTimeout(1500);
      await page.evaluate(() => window.ESM.app.player.seek(window.ESM.app.player.duration - 1));
      await page.waitForTimeout(2500);
      const sl = await state(page);
      record('くり返し上映（最後まで行くと最初から）', sl.playing && sl.t < 3 && !sl.endShown, sl);
      await page.mouse.move(400, 300); await page.mouse.move(420, 320); await page.waitForTimeout(300);
      await page.click('#thClose'); await page.waitForTimeout(300);
      record('マウスを動かすと操作バーが出て「終わる」で上映を終わる', !(await state(page)).open);
    }
    allRequests.push(...requests);
    await browser.close();
  }
}

/** 動画保存（MediaRecorder）がないブラウザでも上映できる */
async function noRecorderTest() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('request', r => allRequests.push(r.url()));
  await page.addInitScript(() => { delete window.MediaRecorder; });
  await page.goto('file://' + path.join(h.ROOT, 'index.html'));
  await page.waitForFunction(() => window.ESM && window.ESM.app);
  await prepare(page, 5, true);
  await page.click('#theaterBtn'); await page.waitForTimeout(2500);
  const s = await state(page);
  const msg = await page.textContent('#formatInfo');
  const disabled = await page.$eval('#exportBtn', b => b.disabled);
  record('動画保存に非対応のブラウザでも上映できる', s.playing && s.t > 1 && disabled && /対応していません/.test(msg) && errors.length === 0, { playing: s.playing, t: s.t, exportDisabled: disabled });
  await browser.close();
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

/** 読み込んだ後に回線を切っても上映できる */
async function offlineTests() {
  execFileSync('node', [path.join(h.ROOT, 'tools/build-single.js')]);
  const srv = await serve(path.join(h.ROOT, 'dist/web'));
  serverOrigin = 'http://127.0.0.1:' + srv.address().port;
  const cases = [
    ['Web公開版：読み込み後に回線を切断して上映', serverOrigin + '/'],
    ['オフライン単一HTML：回線なしで上映', 'file://' + path.join(h.ROOT, 'dist/eight-school-movie-maker.html')]
  ];
  for (const [label, url] of cases) {
    const { browser, context, page, requests, errors } = await h.open(url.startsWith('file:') ? 'about:blank' : url, { noWait: url.startsWith('file:') });
    if (url.startsWith('file:')) { await context.setOffline(true); await page.goto(url); await page.waitForFunction(() => window.ESM && window.ESM.app); }
    else await context.setOffline(true); // ページを読み込んだあとで切断
    const before = requests.length;
    await prepare(page, 8, true);
    await page.click('#theaterBtn'); await page.waitForTimeout(3000);
    const s = await state(page);
    const fps = await measureFps(page, 2000);
    const after = requests.slice(before).filter(u => !/^(blob:|data:)/.test(u));
    record(label, s.playing && s.t > 2 && fps > 10 && errors.length === 0 && after.length === 0, { t: s.t, fps, requestsAfterOffline: after });
    allRequests.push(...requests);
    await browser.close();
  }
  srv.close();
}

(async () => {
  const t0 = Date.now();
  await screeningTest();
  await noRecorderTest();
  await offlineTests();
  const external = allRequests.filter(u => !/^(file:|blob:|data:|about:)/.test(u) && !(serverOrigin && u.startsWith(serverOrigin)));
  record('外部への通信がない（写真・音楽の読み込み〜上映）', external.length === 0, { totalRequests: allRequests.length, external: external.slice(0, 10) });
  const summary = { date: new Date().toISOString(), pass: results.filter(r => r.ok).length, fail: results.filter(r => !r.ok).length, minutes: +((Date.now() - t0) / 60000).toFixed(1), results };
  fs.writeFileSync(path.join(h.OUT, 'e2e-screening-results.json'), JSON.stringify(summary, null, 2));
  console.log(`\n合計 ${summary.pass} 合格 / ${summary.fail} 不合格（${summary.minutes} 分）`);
  process.exit(summary.fail ? 1 : 0);
})();

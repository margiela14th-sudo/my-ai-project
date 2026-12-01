/* テスト共通：Playwright で画面を開き、写真を読み込み、書き出し、ffprobe で確認する */
'use strict';
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FIX = path.join(__dirname, 'fixtures');
const OUT = path.join(__dirname, 'output');
fs.mkdirSync(OUT, { recursive: true });

function photoFiles(n) {
  return fs.readdirSync(path.join(FIX, 'photos')).sort().slice(0, n).map(f => path.join(FIX, 'photos', f));
}

async function open(url, opts) {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ acceptDownloads: true, viewport: (opts && opts.viewport) || { width: 1280, height: 900 } });
  const page = await context.newPage();
  const requests = [];
  const errors = [];
  page.on('request', r => requests.push(r.url()));
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto(url || 'file://' + path.join(ROOT, 'index.html'));
  if (!(opts && opts.noWait)) await page.waitForFunction(() => window.ESM && window.ESM.app);
  return { browser, context, page, requests, errors };
}

async function addPhotos(page, files) {
  await page.setInputFiles('#fileInput', files);
  await page.waitForFunction(n => window.ESM.app.images.count >= n, files.length, { timeout: 300000 }).catch(() => { });
  await page.waitForTimeout(300);
  return page.evaluate(() => window.ESM.app.images.count);
}

/** 設定して書き出し、保存されたファイルのパスを返す */
async function exportVideo(page, name, timeoutMs) {
  await page.waitForTimeout(300);
  await openExport(page);
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: timeoutMs || 400000 }),
    page.click('#exportBtn')
  ]);
  const suggested = dl.suggestedFilename();
  const ext = path.extname(suggested);
  const file = path.join(OUT, name + ext);
  await dl.saveAs(file);
  return { file, suggested };
}

/** 動画保存（オプション）の欄を開く */
async function openExport(page) {
  await page.evaluate(() => { document.getElementById('exportSection').open = true; });
}

function probe(file) {
  const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate:format=duration,format_name,size', '-of', 'json', file]).toString());
  const v = j.streams.find(s => s.codec_type === 'video');
  const a = j.streams.find(s => s.codec_type === 'audio');
  // 実際に最後までデコードできるか（エラーがないか）と、フレーム数
  let decodeErr = '';
  let frames = 0;
  try {
    const out = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:v:0', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
    decodeErr = out.toString();
  } catch (e) { decodeErr = String(e.stderr || e); }
  try {
    frames = +execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', file]).toString().trim();
  } catch (e) { /* ignore */ }
  // 音声の大きさ（BGMが入っているか）
  let meanVol = null;
  if (a) {
    try {
      execFileSync('ffmpeg', ['-v', 'info', '-i', file, '-map', '0:a:0', '-af', 'volumedetect', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) { /* ignore */ }
    const r = require('child_process').spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-map', '0:a:0', '-af', 'volumedetect', '-f', 'null', '-']);
    const m = /mean_volume: (-?[\d.]+) dB/.exec(r.stderr.toString());
    meanVol = m ? +m[1] : null;
  }
  return {
    format: j.format.format_name,
    duration: +j.format.duration || null,
    size: +j.format.size,
    video: v ? { codec: v.codec_name, width: v.width, height: v.height, fps: v.avg_frame_rate } : null,
    audio: a ? { codec: a.codec_name, meanVolumeDb: meanVol } : null,
    frames,
    decodeErrors: decodeErr.trim().split('\n').filter(Boolean).length
  };
}

/** 動画の t 秒目を PNG に書き出す（映像が表示されているかの確認用） */
function frameAt(file, t, png) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', file, '-frames:v', '1', png]);
  return png;
}

module.exports = { ROOT, FIX, OUT, photoFiles, open, addPhotos, exportVideo, openExport, probe, frameAt };

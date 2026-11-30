#!/usr/bin/env node
/*
 * テスト用の「架空の」素材を作る（実在の児童生徒の写真は使わない）
 *   tests/fixtures/photos/  … ffmpeg で生成したグラデーション＋番号の画像 100枚（横長・縦長・正方形・パノラマ、JPEG/PNG/WebP）
 *   tests/fixtures/bad/     … 破損ファイル・非対応ファイル
 *   tests/fixtures/bgm.wav  … 生成した和音のテスト音（著作権のない自作音）
 * 開発用ツール（利用者には不要）。ffmpeg が必要。
 */
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, 'fixtures');
const PH = path.join(OUT, 'photos');
const BAD = path.join(OUT, 'bad');
fs.mkdirSync(PH, { recursive: true });
fs.mkdirSync(BAD, { recursive: true });

const FONT = ['/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf', '/usr/share/fonts/truetype/fonts-japanese-gothic.ttf']
  .find(f => fs.existsSync(f));

const SIZES = [
  [1600, 1200, 'jpg'], // 横長 4:3
  [1200, 1600, 'jpg'], // 縦長 3:4
  [1920, 1080, 'png'], // 16:9
  [1080, 1080, 'webp'], // 正方形
  [4000, 3000, 'jpg'], // 大きい写真
  [2400, 900, 'jpg'],  // パノラマ
  [900, 1600, 'png']   // スマホ縦
];
const COLORS = ['0x14283E', '0xC5A05B', '0x2E86DE', '0xE07A5F', '0x3D9970', '0x8E6C8A', '0xF2C14E', '0x5DA9E9'];

function ff(args) { execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args]); }

/** JPEG に EXIF の撮影日時（DateTimeOriginal）を書き込む */
function addExifDate(file, date) {
  const jpg = fs.readFileSync(file);
  const s = date.getFullYear() + ':' + String(date.getMonth() + 1).padStart(2, '0') + ':' + String(date.getDate()).padStart(2, '0') + ' ' +
    String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0') + ':00';
  const tiff = Buffer.alloc(64);
  tiff.write('MM', 0, 'ascii'); tiff.writeUInt16BE(42, 2); tiff.writeUInt32BE(8, 4);
  tiff.writeUInt16BE(1, 8); // IFD0：1項目
  tiff.writeUInt16BE(0x8769, 10); tiff.writeUInt16BE(4, 12); tiff.writeUInt32BE(1, 14); tiff.writeUInt32BE(26, 18);
  tiff.writeUInt32BE(0, 22);
  tiff.writeUInt16BE(1, 26); // Exif IFD：1項目
  tiff.writeUInt16BE(0x9003, 28); tiff.writeUInt16BE(2, 30); tiff.writeUInt32BE(20, 32); tiff.writeUInt32BE(44, 36);
  tiff.writeUInt32BE(0, 40);
  tiff.write(s + '\0', 44, 'ascii');
  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'binary'), tiff]);
  const seg = Buffer.alloc(4); seg.writeUInt16BE(0xFFE1, 0); seg.writeUInt16BE(payload.length + 2, 2);
  fs.writeFileSync(file, Buffer.concat([jpg.subarray(0, 2), seg, payload, jpg.subarray(2)]));
}

const N = +(process.argv[2] || 100);
for (let i = 1; i <= N; i++) {
  const [w, h, ext] = SIZES[(i - 1) % SIZES.length];
  const name = 'test_' + String(i).padStart(3, '0') + '.' + ext;
  const file = path.join(PH, name);
  if (fs.existsSync(file)) continue;
  const c0 = COLORS[i % COLORS.length], c1 = COLORS[(i * 3 + 1) % COLORS.length];
  const fs1 = Math.round(Math.min(w, h) * 0.22), fs2 = Math.round(Math.min(w, h) * 0.05);
  let vf = '';
  if (FONT) {
    vf = `drawtext=fontfile=${FONT}:text='${String(i).padStart(3, '0')}':fontcolor=white:fontsize=${fs1}:x=(w-text_w)/2:y=(h-text_h)/2-${fs2}:shadowx=4:shadowy=4,` +
      `drawtext=fontfile=${FONT}:text='架空のテスト画像 ${w}x${h}':fontcolor=white@0.9:fontsize=${fs2}:x=(w-text_w)/2:y=h*0.68,` +
      `drawbox=x=0:y=0:w=iw:h=ih:color=white@0.8:t=${Math.max(4, Math.round(w / 200))}`;
  }
  const args = ['-f', 'lavfi', '-i', `gradients=s=${w}x${h}:c0=${c0}:c1=${c1}:x0=0:y0=0:x1=${w}:y1=${h}:d=1`, '-frames:v', '1'];
  if (vf) args.push('-vf', vf);
  if (ext === 'jpg') args.push('-q:v', '3');
  args.push(file);
  ff(args);
  // JPEG の一部に撮影日時（ファイル名と逆の順番）を入れる → 撮影日時順の並べ替えテスト用
  if (ext === 'jpg' && i <= 30) addExifDate(file, new Date(2026, 8, 1, 8, 0 + (N - i)));
}

// 破損・非対応ファイル
fs.writeFileSync(path.join(BAD, 'broken.jpg'), Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(2000, 7)]));
fs.writeFileSync(path.join(BAD, 'memo.txt'), 'これは画像ではありません');
fs.writeFileSync(path.join(BAD, 'iphone.heic'), Buffer.alloc(500, 1));

// BGM：自作の和音（C-G-Am-F を 2 秒ずつ、40 秒）
const bgm = path.join(OUT, 'bgm.wav');
if (!fs.existsSync(bgm)) {
  const chords = [[261.6, 329.6, 392], [196, 246.9, 293.7], [220, 261.6, 329.6], [174.6, 220, 261.6]];
  const expr = chords.map((c, k) => `(between(mod(t,8),${k * 2},${k * 2 + 2})*(${c.map(f => `sin(2*PI*${f}*t)`).join('+')}))`).join('+').replace(/,/g, '\\,');
  ff(['-f', 'lavfi', '-i', `aevalsrc=0.18*(${expr})|0.18*(${expr}):s=44100:d=40`, bgm]);
}
// 短い BGM（ループ確認用、12 秒）
const shortBgm = path.join(OUT, 'bgm_short.mp3');
if (!fs.existsSync(shortBgm)) {
  try { ff(['-i', bgm, '-t', '12', '-b:a', '128k', shortBgm]); } catch (e) { console.warn('mp3 を作れませんでした（libmp3lame なし）'); }
}
console.log('fixtures ready:', OUT);

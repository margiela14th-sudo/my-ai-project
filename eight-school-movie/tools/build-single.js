#!/usr/bin/env node
/*
 * 配布用ファイルを作る（開発者用。利用者は Node.js 不要）
 *   dist/eight-school-movie-maker.html … CSS・JavaScript・アイコンを1つにまとめた単一HTML（オフライン配布用）
 *   dist/web/                          … Webサイト公開用（GitHub Pages などにそのまま置ける）
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

let html = read('index.html');
const css = read('css/style.css');
const icon = 'data:image/svg+xml;base64,' + Buffer.from(read('assets/icon.svg')).toString('base64');

// スクリプトを埋め込む（</script> が中に含まれないことを確認）
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
  const code = read(src);
  if (/<\/script/i.test(code)) throw new Error(src + ' に </script> が含まれています');
  return '<script>\n/* ' + src + ' */\n' + code + '\n</script>';
});
html = html.replace('<link rel="stylesheet" href="css/style.css">', () => '<style>\n' + css + '\n</style>');
html = html.split('assets/icon.svg').join(icon);
// 単一HTMLでは埋め込みスクリプトを許可する（外部通信の禁止 connect-src 'none' はそのまま）
html = html.replace("script-src 'self'", "script-src 'unsafe-inline'");
if (/<script src=|<link rel="stylesheet"/.test(html)) throw new Error('埋め込めていないファイルがあります');

fs.mkdirSync(DIST, { recursive: true });
const single = path.join(DIST, 'eight-school-movie-maker.html');
fs.writeFileSync(single, html);

// Web 公開用：必要なファイルだけをコピー
const WEB = path.join(DIST, 'web');
fs.rmSync(WEB, { recursive: true, force: true });
for (const f of ['index.html', 'css/style.css', 'assets/icon.svg', ...fs.readdirSync(path.join(ROOT, 'js')).map(f => 'js/' + f)]) {
  fs.mkdirSync(path.dirname(path.join(WEB, f)), { recursive: true });
  fs.copyFileSync(path.join(ROOT, f), path.join(WEB, f));
}
const kb = f => (fs.statSync(f).size / 1024).toFixed(0) + ' KB';
console.log('単一HTML :', path.relative(ROOT, single), kb(single));
console.log('Web公開用:', path.relative(ROOT, WEB) + '/');

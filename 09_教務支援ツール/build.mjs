// 使い方: node build.mjs <node_modules のある場所>  … 1つのHTMLにまとめる
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { createRequire } from 'module';
const here = import.meta.dirname, lib = path.resolve(process.argv[2] || here), nm = path.join(lib, 'node_modules'), { build } = createRequire(path.join(lib, 'x.js'))('esbuild');
const rd = f => fs.readFileSync(f), src = f => rd(path.join(here, 'src', f)).toString(), b64gz = b => zlib.gzipSync(b, { level: 9 }).toString('base64');
const one = async (stdin, o) => (await build({ stdin: { contents: stdin, resolveDir: lib }, bundle: true, write: false, minify: true, legalComments: 'none', format: 'iife', target: 'es2020', logLevel: 'error', ...o })).outputFiles[0].text;
const empty = { 'import.meta.url': '"http://localhost/"' };
const libjs = await one(`import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';import * as XLSX from '@e965/xlsx/xlsx.mjs';import * as cptable from '@e965/xlsx/dist/cpexcel.full.mjs';import {gunzipSync,unzipSync,zipSync,strToU8,strFromU8} from 'fflate';XLSX.set_cptable(cptable);globalThis.Lib={pdfjs,XLSX,gunzipSync,unzipSync,zipSync,strToU8,strFromU8};`, { define: empty });
const pw = await one(`import 'pdfjs-dist/legacy/build/pdf.worker.mjs';`, { define: empty });
const cm = {}; for (const f of fs.readdirSync(path.join(nm, 'pdfjs-dist/cmaps'))) if (/^(UniJIS|90|78|83|Adobe-Japan1|EUC|Ext|Add|RKSJ|H\.|V\.|Hankaku|Hiragana|Katakana|Roman)/.test(f)) cm[f.replace('.bcmap', '')] = rd(path.join(nm, 'pdfjs-dist/cmaps', f)).toString('base64');
// 言語データを直接渡すと言語名の代わりにデータが使われてしまうライブラリの不具合を直す
const tw0 = rd(path.join(nm, 'tesseract.js/dist/worker.min.js')).toString(), tw = tw0.replace('"string"==typeof t?t:t.data})).join("+")', '"string"==typeof t?t:t.code})).join("+")'); if (tw === tw0) throw new Error('tesseract.js の修正箇所が見つかりません');
const asset = { 'a-core': b64gz(rd(path.join(nm, 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js'))), 'a-tw': b64gz(Buffer.from(tw)), 'a-jpn': rd(path.join(nm, '@tesseract.js-data/jpn/4.0.0_best_int/jpn.traineddata.gz')).toString('base64'), 'a-pw': b64gz(pw), 'a-cm': b64gz(JSON.stringify(cm)) };
const tpl = path.join(here, 'excel', 'template.xlsx'); if (fs.existsSync(tpl)) asset['a-xl'] = rd(tpl).toString('base64');
const esc = s => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const tess = rd(path.join(nm, 'tesseract.js/dist/tesseract.min.js')).toString();
const html = `<!DOCTYPE html>
<!-- 内蔵部品: tesseract.js, Tesseract jpn data, PDF.js, SheetJS CE (Apache-2.0 https://www.apache.org/licenses/LICENSE-2.0) / fflate (MIT, Copyright (c) 2023 Arjun Barrett) -->
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' 'unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src blob: data:; font-src data: blob:; connect-src blob: data:">
<title>教務らくらく連動メーカーDX</title><style>${src('style.css')}</style></head>
<body><div id="app"><div id="top"></div><nav id="nav"></nav><div id="wrap"><main id="main"></main><aside id="side"></aside></div></div><div id="pv"><div id="pvbar"></div><div id="pvbox"></div></div><div id="dlg"></div><div id="toast" role="status"></div>
${Object.entries(asset).map(([k, v]) => `<script type="text/plain" id="${k}">${v}</script>`).join('\n')}
<script>${esc(libjs)}</script><script>${esc(tess)}
;Lib.Tesseract=Tesseract;</script>
${['core.js', 'print.js', 'xl.js', 'reader.js', 'ui.js'].filter(f => fs.existsSync(path.join(here, 'src', f))).map(f => `<script>\n${esc(src(f))}\n</script>`).join('\n')}
</body></html>`;
fs.writeFileSync(path.join(here, '教務らくらく連動メーカーDX.html'), html); console.log((html.length / 1e6).toFixed(1) + 'MB', Object.entries(asset).map(([k, v]) => k + ':' + (v.length / 1e6).toFixed(2)).join(' '));

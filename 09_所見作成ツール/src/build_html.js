'use strict';
const fs = require('fs'), p = require('path'), r = f => fs.readFileSync(p.join(__dirname, f), 'utf8');
const js = s => s.replace(/<\/script/gi, '<\\/script');
const html = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>学年末所見・指導要録連動メーカーDX</title><style>${r('style.css')}</style></head><body>
<header><h1>学年末所見・指導要録連動メーカーDX</h1><label id="clsw">学級 <select id="cls"></select></label><span id="save" role="status"></span><button class="s" data-a="detail">くわしい画面</button><button class="s" data-v="home">かんたん画面へ</button></header>
<div id="banner" role="alert"></div>
<nav aria-label="作業の手順"><button data-v="roster">1 名簿登録</button><button data-v="work">2 入力・作成</button><button data-v="all">3 一覧・出力</button><button data-v="set">設定・バックアップ</button></nav>
<main></main><div id="toast" role="status"></div><div id="print"></div>
<script type="application/json" id="dict">${JSON.stringify(JSON.parse(r('dict.json'))).replace(/</g, '\\u003c')}</script>
<script>${js(r('core.js'))}</script><script>${js(r('ui.js').replace('/*WIZARD*/', () => r('wizard.js')))}</script></body></html>
`;
fs.writeFileSync(p.join(__dirname, '..', '学年末所見・指導要録連動メーカーDX.html'), html); console.log('html', (html.length / 1024 | 0) + 'KB');

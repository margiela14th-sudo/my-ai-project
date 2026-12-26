// 設定ガイド.html を作り直す: node 09_学級ツール/スプレッドシート連携/build_guide.js（Code.gs か 係決めボード.html を変えたら実行）
const fs = require('fs'), path = require('path');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const page = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>スプレッドシート連携 設定ガイド</title>
<style>
body{margin:0;background:#e6f6ff;color:#1d2b36;font:18px/1.75 "UD デジタル 教科書体 NK-R","BIZ UDPGothic","Hiragino Maru Gothic ProN","Yu Gothic UI",sans-serif}
main{max-width:820px;margin:auto;padding:28px 20px 60px}
h1{font-size:32px;line-height:1.3;margin:0 0 8px}h2{font-size:23px;margin:0 0 8px}
section{background:#fff;border-radius:14px;padding:18px 24px;margin:18px 0}
ol{padding-left:1.4em;margin:0}li{margin:8px 0}
b{background:#fff1c2;padding:0 4px;border-radius:4px}
button{font:inherit;font-weight:bold;min-height:48px;padding:6px 22px;border:0;border-radius:24px;background:#c93c26;color:#fff;cursor:pointer}
textarea{position:absolute;left:-9999px}
.warn{background:#fff6d6}
</style></head><body><main>
<h1>スプレッドシート連携 設定ガイド</h1>
<p>最初の1回だけの準備です。終わると、QRコードでの参加と、「記録」「所見」シートへの自動書き出しが使えます。</p>
<section class="warn"><h2>始める前に、学校で確かめること</h2><ol>
<li>児童生徒の係・班・所見の内容が、先生のGoogleドライブに保存されます。学校・教育委員会のきまりで使ってよいか、管理職に確かめてください。</li>
<li>名前は、最初は<b>番号だけ</b>が送られます。名前の対応は先生のPCの中だけに残ります。</li>
<li>QRコードを読んだ人は、受付中ならだれでも入れます。授業中だけ開き、終わったら「受付を終わる」を押してください。2時間たつと自動でも終わります。</li></ol></section>
<section><h2>1. スプレッドシートにプログラムを入れる</h2><ol>
<li>Googleスプレッドシートを新しく作ります。名前は「係決めボード 1年1組」などにします。</li>
<li>メニューの<b>拡張機能 → Apps Script</b>を開きます。</li>
<li>最初からある「コード.gs」の中身を全部消し、下のボタンでコピーしたものを貼り付けます。<br><button data-c="c1">① 受付プログラムをコピー</button></li>
<li>左の「ファイル」の横の<b>＋ → HTML</b>を選び、名前を <b>index</b> にします（小文字で、.html は付けません）。中身を全部消し、下のボタンでコピーしたものを貼り付けます。<br><button data-c="c2">② 画面のプログラムをコピー</button></li>
<li>上の<b>保存</b>（フロッピーの絵）を押します。2つのファイルとも保存してください。</li></ol></section>
<section><h2>2. 公開する</h2><ol>
<li>右上の<b>デプロイ → 新しいデプロイ</b>を押します。</li>
<li>歯車の絵から<b>ウェブアプリ</b>を選びます。</li>
<li>「次のユーザーとして実行」は<b>自分</b>、「アクセスできるユーザー」は<b>全員</b>にします。「Googleアカウントを持つ全員」ではありません。</li>
<li>「デプロイ」を押し、アクセスを承認します。「確認されていないアプリ」と出たら、自分で貼り付けたプログラムであることを確かめてから、「詳細」から進みます。</li>
<li>出てきた<b>ウェブアプリのURL</b>（/exec で終わるもの）をコピーします。</li></ol>
<p>「全員」が選べないときは、学校のアカウントで制限されています。管理している方に相談してください。</p></section>
<section><h2>3. 係決めボードとつなぐ</h2><ol>
<li>スプレッドシートに戻って開き直すと、メニューに<b>係決めボード</b>が増えます。<b>接続コードを表示</b>を押し、出てきたコードをコピーします。承認を求められたら、承認してからもう一度押してください。</li>
<li>先生のPCで係決めボードを開き、<b>所見 → スプレッドシート連携</b>を押します。</li>
<li>URLと接続コードを貼り付け、「つなぐ」を押します。</li></ol>
<p>接続コードは先生だけのものです。児童生徒に見せないでください。知られたときは、同じメニューの「接続コードを作り直す」で変えられます。</p></section>
<section><h2>4. 使う</h2><ol>
<li><b>子ども用 → タブレットで開く（QRコード）</b>で、QRコードが出ます。電子黒板に映して読み取らせてください。</li>
<li>子どもは自分の番号を選び、自分の磁石を動かします。先生のPCで係決めボードを開いている間、数秒で反映されます。</li>
<li>所見は、係決めボードでもスプレッドシートの「所見」シートでも直せます。直した文は、もう一方にも入ります。文を空にすると、記録から作った下書きに戻ります。</li></ol>
<p>「記録」シートは自動で上書きされます。メモを書きたいときは、別のシートを使ってください。</p></section>
<section><h2>係決めボードが新しくなったら</h2><p>①②を貼り直して保存し、<b>デプロイ → デプロイを管理 → 鉛筆の絵 → バージョン「新バージョン」→ デプロイ</b>と進みます。URLは変わりません。</p></section>
<textarea id="c1" readonly tabindex="-1" aria-hidden="true">\n${esc(read('Code.gs'))}</textarea><textarea id="c2" readonly tabindex="-1" aria-hidden="true">\n${esc(read('../係決めボード.html'))}</textarea>
</main><script>
document.querySelectorAll('[data-c]').forEach(b=>b.onclick=async()=>{const t=document.getElementById(b.dataset.c),old=b.textContent;let ok=true;try{await navigator.clipboard.writeText(t.value)}catch(e){t.select();ok=document.execCommand('copy')}b.textContent=ok?'コピーしました':'コピーできませんでした';setTimeout(()=>b.textContent=old,2500)});
</script></body></html>
`;
fs.writeFileSync(path.join(__dirname, '設定ガイド.html'), page);

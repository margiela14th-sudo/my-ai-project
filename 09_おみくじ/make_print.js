// 印刷物を作り直す： node make_print.js （先に npm install qrcode-generator）
// 1) 掲示用のQRコード（画像とPDF）  2) 紙のおみくじ
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),qrcode=require('qrcode-generator');
const URL_='https://claude.ai/artifact/SDMNdyzX3TFv9R911PyDej';// 生徒が開くページ
const at=f=>path.join(__dirname,f),src=fs.readFileSync(at('新年おみくじ.html'),'utf8');
const pick=re=>src.match(re)[0];
const {KUJI,slip}=new Function(pick(/const KUJI=\[[\s\S]*?\n\];/)+pick(/const slip=.*/)+';return{KUJI,slip}')();
const css=[...src.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n'),sheep=pick(/<symbol id="sheep"[\s\S]*?<\/symbol>/);
const q=qrcode(0,'H');q.addData(URL_);q.make();const svg=q.createSvgTag({cellSize:4,margin:16,scalable:true});
const doc=(style,body)=>`<!DOCTYPE html><html lang="ja"><meta charset="utf-8"><style>${css}
@page{size:A4 portrait;margin:0}html,body{height:auto;overflow:visible;background:#fff}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
${style}</style><body><svg width="0" height="0" style="position:absolute">${sheep}</svg>${body}</body></html>`;
(async()=>{
const b=await chromium.launch(),p=await b.newPage({viewport:{width:1000,height:1000}});
const pdf=async(f,html)=>{await p.setContent(html);await p.evaluate(()=>document.fonts.ready);await p.pdf({path:at(f),preferCSSPageSize:true,printBackground:true})};
await p.setContent(`<style>body{margin:0}svg{display:block;width:1000px;height:1000px}</style>${svg}`);
await p.screenshot({path:at('おみくじQRコード.png')});
await pdf('おみくじQRコード_掲示用.pdf',doc(`.po{width:210mm;height:296mm;background:#c9301c;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:18mm 12mm 14mm;text-align:center;color:#fff}
.po h1{font-size:25mm}.po .t{font-size:9mm;margin:0;line-height:1.5}.po .q{background:#fff;border-radius:6mm;padding:4mm;width:134mm}.po .q svg{display:block;width:100%;height:auto}
.po .s{display:flex;align-items:center;gap:8mm}.po .s svg{width:38mm;height:31mm}`,
`<div class="po"><h1>新年おみくじ</h1><p class="t">タブレットで読み取ろう</p><div class="q">${svg}</div><div class="s"><svg><use href="#sheep"/></svg><p class="t">出席番号をえらんで引く<br>1人1回だけ</p></div></div>`));
let s='';for(let i=0;i<KUJI.length;i+=6)s+=`<section class="page">${KUJI.slice(i,i+6).map((_,k)=>slip(i+k)).join('')}</section>`;
await pdf('新年おみくじ_印刷用.pdf',doc(`.page{width:210mm;height:296mm;display:grid;grid-template-columns:repeat(3,64mm);grid-template-rows:repeat(2,140.2mm);place-content:center;break-after:page}
.page:last-child{break-after:auto}.page .slip{background:#fff;font-size:3.3684mm;outline:.2mm dashed #999}`,s));
await b.close();console.log('OK',KUJI.length);
})().catch(e=>{console.error(e);process.exit(1)});

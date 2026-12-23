// 印刷物を作り直す： node make_print.js （先に npm install qrcode-generator）
// 1) 1人1枚配るQRコードのカード  2) 紙のおみくじ
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),qrcode=require('qrcode-generator');
const URL_='https://claude.ai/artifact/SDMNdyzX3TFv9R911PyDej';// 生徒が開くページ
const at=f=>path.join(__dirname,f),src=fs.readFileSync(at('新年おみくじ.html'),'utf8');
const pick=re=>src.match(re)[0];
const {KUJI,slip,code}=new Function(pick(/const KUJI=\[[\s\S]*?\n\];/)+pick(/const code=.*/)+pick(/const slip=.*/)+';return{KUJI,slip,code}')();
const css=[...src.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m=>m[1]).join('\n'),sheep=pick(/<symbol id="sheep"[\s\S]*?<\/symbol>/);
const make=u=>{const q=qrcode(0,'M');q.addData(u);q.make();return q.createSvgTag({cellSize:4,margin:16,scalable:true})};
const doc=(style,body)=>`<!DOCTYPE html><html lang="ja"><meta charset="utf-8"><style>${css}
@page{size:A4 portrait;margin:0}html,body{height:auto;overflow:visible;background:#fff}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
${style}</style><body><svg width="0" height="0" style="position:absolute">${sheep}</svg>${body}</body></html>`;
(async()=>{
const b=await chromium.launch(),p=await b.newPage({viewport:{width:1000,height:1000}});
const pdf=async(f,html)=>{await p.setContent(html);await p.evaluate(()=>document.fonts.ready);await p.pdf({path:at(f),preferCSSPageSize:true,printBackground:true})};
// 運勢が固まって並ばないよう、合言葉の順に並べる
const cards=KUJI.map((_,i)=>code(i).slice(2)).sort();
let c='';for(let i=0;i<cards.length;i+=15)c+=`<section class="sheet">${cards.slice(i,i+15).map(x=>`<div class="card"><b>新年おみくじ</b>${make(URL_+'#o-'+x)}<span>読み取って「引く」を押そう<br>1人1回だけ引けます</span></div>`).join('')}</section>`;
await pdf('おみくじQRカード_30人分.pdf',doc(`.sheet{width:210mm;height:296mm;display:grid;grid-template-columns:repeat(3,64mm);grid-template-rows:repeat(5,56mm);place-content:center;break-after:page}
.sheet:last-child{break-after:auto}.card{outline:.2mm dashed #999;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#2b1512;font-size:3.1mm;line-height:1.35}
.card b{font-size:5mm;color:#c9301c}.card svg{width:37mm;height:37mm}`,c));
let s='';for(let i=0;i<KUJI.length;i+=6)s+=`<section class="page">${KUJI.slice(i,i+6).map((_,k)=>slip(i+k)).join('')}</section>`;
await pdf('新年おみくじ_印刷用.pdf',doc(`.page{width:210mm;height:296mm;display:grid;grid-template-columns:repeat(3,64mm);grid-template-rows:repeat(2,140.2mm);place-content:center;break-after:page}
.page:last-child{break-after:auto}.page .slip{background:#fff;font-size:3.3684mm;outline:.2mm dashed #999}`,s));
await b.close();console.log('OK',KUJI.length);
})().catch(e=>{console.error(e);process.exit(1)});

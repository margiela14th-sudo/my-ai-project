// 新年おみくじの動作確認と印刷用PDFの作成： node test_omikuji.js [画面写真の保存先]
const {chromium}=require('playwright'),path=require('path'),assert=require('assert');
const url='file://'+path.join(__dirname,'新年おみくじ.html'),shots=process.argv[2];
(async()=>{
const b=await chromium.launch();
const p=await b.newPage({reducedMotion:'reduce',viewport:{width:1280,height:720}});
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('request',r=>{if(/^http/.test(r.url()))errs.push('外部通信 '+r.url())});
await p.goto(url);
const seen=new Set(),grades={};
for(let i=0;i<30;i++){
 if(i===10)await p.reload();// 途中で開き直しても続きから
 await p.click(i%2?'#draw':'#tube');await p.waitForSelector('#view:not([hidden])');
 seen.add(await p.textContent('#slot .no'));const g=await p.textContent('#slot .g');grades[g]=(grades[g]||0)+1;
 await p.click('#again');}
assert.equal(seen.size,30,'30枚が重複なしで出る');
assert(!Object.keys(grades).some(g=>g.includes('凶')));
await p.click('#draw');await p.waitForSelector('#view:not([hidden])');await p.keyboard.press('Escape');
assert.match(await p.textContent('#left'),/29枚/);
await p.click('#reset');assert.match(await p.textContent('#left'),/30枚／30枚/);
for(const[w,h]of[[360,640],[390,844],[720,800],[1280,720],[1920,1080]]){
 await p.setViewportSize({width:w,height:h});await p.click('#draw');await p.waitForSelector('#view:not([hidden])');
 const o=await p.evaluate(()=>{const r=e=>document.querySelector(e).getBoundingClientRect(),s=r('#slot .slip'),a=r('#again');return s.left>=0&&s.right<=innerWidth&&s.top>=0&&a.bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth});
 assert(o,`${w}x${h} で画面に収まる`);
 if(shots)await p.screenshot({path:`${shots}/slip_${w}.png`});
 await p.click('#again');if(shots)await p.screenshot({path:`${shots}/top_${w}.png`});}
await p.emulateMedia({media:'print'});await p.evaluate(()=>document.fonts.ready);
const over=await p.evaluate(()=>[...document.querySelectorAll('#sheets .v')].flatMap((v,i)=>{const B=v.getBoundingClientRect();return [...v.children].some(c=>{const r=c.getBoundingClientRect();return r.left<B.left-1||r.right>B.right+1||r.bottom>B.bottom+1})||v.scrollWidth>v.clientWidth+1?[i+1]:[]}));
assert.deepEqual(over,[],'紙からはみ出す番号');
assert.deepEqual(errs,[]);
await p.pdf({path:path.join(__dirname,'新年おみくじ_印刷用.pdf'),preferCSSPageSize:true,printBackground:true});
await b.close();console.log('OK',grades);
})().catch(e=>{console.error(e);process.exit(1)});

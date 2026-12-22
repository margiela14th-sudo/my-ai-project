// 新年おみくじの動作確認と印刷用PDFの作成： node test_omikuji.js [画面写真の保存先]
const {chromium}=require('playwright'),path=require('path'),assert=require('assert');
const url='file://'+path.join(__dirname,'新年おみくじ.html'),shots=process.argv[2];
(async()=>{
const b=await chromium.launch();
const p=await b.newPage({reducedMotion:'reduce',viewport:{width:1280,height:720}});
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('request',r=>{if(/^http/.test(r.url()))errs.push('外部通信 '+r.url())});
await p.goto(url);
const links={},seen=new Set(),grades={};
for(let i=0;i<30;i++){
 if(i===10)await p.reload();// 途中で開き直しても続きから
 await p.click(i%2?'#draw':'#tube');await p.waitForSelector('#view:not([hidden])');
 seen.add(await p.textContent('#slot .w'));links[await p.getAttribute('#qr','data-url')]=await p.textContent('#slot .v');const g=await p.textContent('#slot .g');grades[g]=(grades[g]||0)+1;
 await p.click('#again');}
assert.equal(seen.size,30,'30枚が重複なしで出る');
assert(!Object.keys(grades).some(g=>g.includes('凶')));
await p.click('#draw');await p.waitForSelector('#view:not([hidden])');await p.keyboard.press('Escape');
assert(await p.isHidden('#view'));
assert(!/\d+枚|残り|のこり|番/.test(await p.evaluate(()=>document.body.innerText)),'枚数の手がかりを出さない');
// QRコードの行き先で、同じ1枚だけが開く
assert.equal(Object.keys(links).length,30,'QRコードがすべて別のもの');
const m=await b.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
for(const[u,v]of Object.entries(links)){await m.goto('about:blank');await m.goto(url+u.slice(u.indexOf('#')));assert.equal(await m.textContent('#slot .v'),v);assert(await m.isHidden('#again'));assert.equal(await m.locator('#qr').count(),0);}
if(shots)await m.screenshot({path:`${shots}/got.png`});
await m.goto('about:blank');await m.goto(url+'#k-xxx');assert.match(await m.textContent('#slot'),/見つかりません/);
// みんなで引く：1つのQRコードから、1台につき1回だけ
await p.click('#all');const hiku=await p.getAttribute('#qr','data-url');assert(hiku.endsWith('#hiku'));
for(const[w,h]of[[360,640],[1280,720],[1920,1080]]){await p.setViewportSize({width:w,height:h});
 assert(await p.evaluate(()=>{const q=document.querySelector('#qr').getBoundingClientRect(),a=document.querySelector('#again').getBoundingClientRect();return q.top>=0&&q.left>=0&&q.right<=innerWidth&&a.bottom<=innerHeight}),`共通QR ${w}x${h}`);
 if(shots)await p.screenshot({path:`${shots}/all_${w}.png`});}
await p.click('#again');assert.equal(await p.locator('#view').isHidden(),true);
const got=new Set();
for(let n=0;n<12;n++){// 別々のスマホ12台
 const c=await b.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),s=await c.newPage();
 const open=async h=>{await s.goto('about:blank');await s.goto(url+h)};
 await open('#hiku');assert(await s.isHidden('#all'));assert(await s.isVisible('#once'));
 if(shots&&!n)await s.screenshot({path:`${shots}/hiku.png`});
 await s.click('#draw');await s.waitForSelector('#view:not([hidden])');const v=await s.textContent('#slot .v');got.add(v);
 assert(await s.isHidden('#again'));
 await s.keyboard.press('Escape');assert(await s.isVisible('#view'));
 await s.reload();assert.equal(await s.textContent('#slot .v'),v,'開き直しても同じ');
 for(let k=0;k<3;k++){await open('#hiku');assert(await s.isVisible('#view'));assert.equal(await s.textContent('#slot .v'),v,'読み取り直しても同じ');}
 if(shots&&!n)await s.screenshot({path:`${shots}/mine.png`});
 await c.close();}
assert(got.size>1,'人によってちがう');
// 公開ページ（枠の中）は、#hiku がなくても1人1回。#sensei なら何回でも
const c=await b.newContext(),f=await c.newPage(),fs=require('fs');
await c.route('http://omikuji.test/**',r=>r.fulfill({contentType:'text/html',body:r.request().url().includes('inner')?fs.readFileSync(path.join(__dirname,'新年おみくじ.html'),'utf8'):'<iframe src="/inner" width=900 height=700></iframe><iframe src="/inner#sensei" width=900 height=700></iframe>'}));
await f.goto('http://omikuji.test/');await f.waitForLoadState();
const[f1,f2]=f.frames().slice(1);assert(await f1.isVisible('#once'));assert(await f2.isVisible('#all'));
await c.close();
for(const[w,h]of[[360,640],[390,844],[720,800],[1280,720],[1920,1080]]){
 await p.setViewportSize({width:w,height:h});await p.click('#draw');await p.waitForSelector('#view:not([hidden])');
 const o=await p.evaluate(()=>{const r=e=>document.querySelector(e).getBoundingClientRect(),s=r('#slot .slip'),a=r('#again'),q=r('#qr');return q.left>=s.right&&q.right<=innerWidth&&q.top>=0&&q.bottom<=innerHeight&&s.left>=0&&s.right<=innerWidth&&s.top>=0&&a.bottom<=innerHeight&&document.documentElement.scrollWidth<=innerWidth});
 assert(o,`${w}x${h} で画面に収まる`);
 if(shots)await p.screenshot({path:`${shots}/slip_${w}.png`});
 await p.click('#again');if(shots)await p.screenshot({path:`${shots}/top_${w}.png`});}
await p.emulateMedia({media:'print'});await p.evaluate(()=>{dispatchEvent(new Event('beforeprint'));return document.fonts.ready});
assert.equal(await p.locator('#sheets .slip').count(),30);
const over=await p.evaluate(()=>[...document.querySelectorAll('#sheets .v')].flatMap((v,i)=>{const B=v.getBoundingClientRect();return [...v.children].some(c=>{const r=c.getBoundingClientRect();return r.left<B.left-1||r.right>B.right+1||r.bottom>B.bottom+1})||v.scrollWidth>v.clientWidth+1?[i+1]:[]}));
assert.deepEqual(over,[],'紙からはみ出す番号');
assert.deepEqual(errs,[]);
await p.pdf({path:path.join(__dirname,'新年おみくじ_印刷用.pdf'),preferCSSPageSize:true,printBackground:true});
await b.close();console.log('OK',grades);
})().catch(e=>{console.error(e);process.exit(1)});

// 新年おみくじの動作確認： node test_omikuji.js [画面写真の保存先]
const {chromium}=require('playwright'),path=require('path'),assert=require('assert');
const url='file://'+path.join(__dirname,'新年おみくじ.html'),shots=process.argv[2];
(async()=>{
const b=await chromium.launch(),errs=[],got=new Set();
const phone=async(o={})=>{const c=await b.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',...o}),s=await c.newPage();
 s.on('pageerror',e=>errs.push(e.message));s.on('request',r=>{if(/^http/.test(r.url()))errs.push('外部通信 '+r.url())});
 return{c,s,open:async(h='')=>{await s.goto('about:blank');await s.goto(url+h)}}};
const src=require('fs').readFileSync(path.join(__dirname,'新年おみくじ.html'),'utf8');
const cards=new Function(src.match(/const KUJI=\[[\s\S]*?\n\];/)[0]+src.match(/const code=.*/)[0]+";return KUJI.map((_,i)=>'#o-'+code(i).slice(2))")();
assert.equal(new Set(cards).size,30);
const text=s=>s.textContent('#slot .v'),shown=s=>s.waitForSelector('#view:not([hidden])');
for(let n=0;n<30;n++){// 30人が別々のカードを自分のスマホで読み取る
 const{c,s,open}=await phone();await open(cards[n]);
 assert.deepEqual(await s.locator('button:visible').evaluateAll(a=>a.map(e=>e.id)),['tube','draw'],'引く以外のボタンがない');
 assert.equal(await s.locator('a,input,select').count(),0);
 await s.click(n%2?'#tube':'#draw');await shown(s);const v=await text(s);got.add(v);
 assert(await s.evaluate(()=>document.querySelector('#stage').inert),'引いた後は操作できない');
 await s.keyboard.press('Escape');await s.keyboard.press('Tab');await s.keyboard.press('Enter');assert.equal(await text(s),v);
 await s.reload();assert.equal(await text(s),v,'開き直しても同じ');
 const h=await s.evaluate(()=>location.hash);
 for(const x of['',cards[n],cards[(n+1)%30]]){await open(x);assert.equal(await text(s),v,'読み取り直しても、人のカードを読み取っても同じ');}
 if(!n){if(shots)await s.screenshot({path:`${shots}/mine.png`});
  await s.evaluate(()=>localStorage.clear());await open(h);assert.equal(await text(s),v,'記録が消えても開き直せば同じ');}
 await c.close();}
assert.equal(got.size,30,'30人全員ちがう');
{// 別のブラウザで引き直しても、同じカードなら同じ結果
 const r=[];for(let k=0;k<2;k++){const{c,s,open}=await phone();await open(cards[5]);await s.click('#draw');await shown(s);r.push(await text(s));await c.close()}assert.equal(r[0],r[1]);}
for(const h of['','#o-xxx']){// カードなしでは引けない
 const{c,s,open}=await phone();await open(h);assert(await s.isHidden('#draw'));assert(await s.isDisabled('#tube'));assert.match(await s.textContent('#once'),/配られたカード/);await c.close();}
{// 揺れている途中で開き直しても引き直せない
 const{c,s,open}=await phone({reducedMotion:'no-preference'});await open(cards[0]);if(shots)await s.screenshot({path:`${shots}/top.png`});
 await s.click('#draw');const m=await s.evaluate(()=>localStorage.getItem('omikuji2027-mine'));assert(m);
 await open();assert(await s.isVisible('#view'));assert.equal(await s.evaluate(()=>localStorage.getItem('omikuji2027-mine')),m);await c.close();}
for(const[w,h]of[[320,568],[360,640],[390,844],[844,390],[768,1024],[1280,720]]){
 const{c,s,open}=await phone({viewport:{width:w,height:h}});await open(cards[2]);await s.click('#draw');await shown(s);
 assert(await s.evaluate(()=>{const r=e=>document.querySelector(e).getBoundingClientRect(),a=r('.slip'),t=r('#hint');return a.left>=0&&a.right<=innerWidth&&a.top>=0&&t.bottom<=innerHeight}),`${w}x${h} で画面に収まる`);await c.close();}
{// 全部の紙で文字がはみ出さない
 const{c,s,open}=await phone();
 const slips=new Function(src.match(/const KUJI=\[[\s\S]*?\n\];/)[0]+src.match(/const slip=.*/)[0]+';return KUJI.map((_,i)=>slip(i))')();
 assert.equal(new Set(slips).size,30);assert(!slips.join().includes('凶'));await open();
 const bad=await s.evaluate(async L=>{document.querySelector('#view').hidden=false;await document.fonts.ready;return L.flatMap((x,i)=>{document.querySelector('#slot').innerHTML=x;const v=document.querySelector('#slot .v'),B=v.getBoundingClientRect();return[...v.children].some(e=>{const r=e.getBoundingClientRect();return r.left<B.left-1||r.right>B.right+1||r.bottom>B.bottom+1})?[i+1]:[]})},slips);
 assert.deepEqual(bad,[],'はみ出す紙');await c.close();}
assert.deepEqual(errs,[]);await b.close();console.log('OK 30人で',got.size,'種類');
})().catch(e=>{console.error(e);process.exit(1)});

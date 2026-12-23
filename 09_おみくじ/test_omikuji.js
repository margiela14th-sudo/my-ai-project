// 新年おみくじの動作確認： node test_omikuji.js [画面写真の保存先]
const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),assert=require('assert');
const file=path.join(__dirname,'新年おみくじ.html'),url='file://'+file,src=fs.readFileSync(file,'utf8'),shots=process.argv[2];
(async()=>{
const b=await chromium.launch(),errs=[],got=new Map();
const phone=async(o={})=>{const c=await b.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',...o}),s=await c.newPage();
 s.on('pageerror',e=>errs.push(e.message));s.on('request',r=>{if(/^http/.test(r.url()))errs.push('外部通信 '+r.url())});
 return{c,s,open:async(h='')=>{await s.goto('about:blank');await s.goto(url+h)}}};
const text=s=>s.textContent('#slot .v'),shown=s=>s.waitForSelector('#view:not([hidden])'),choose=(s,n)=>s.click(`#nums button:nth-child(${n})`);
const student=async n=>{const{c,s,open}=await phone();await open();
 assert(await s.isDisabled('#draw')&&await s.isDisabled('#tube'),'番号を選ぶまで引けない');
 assert.equal(await s.locator('a,input,select').count(),0);
 await choose(s,n%40+1);await choose(s,n);// 押しまちがえても選び直せる
 assert.equal(await s.textContent('#draw'),n+'番で引く');
 await s.click(n%2?'#tube':'#draw');await shown(s);const v=await text(s);got.set(n,v);
 assert(await s.evaluate(()=>document.querySelector('#stage').inert),'引いた後は操作できない');
 await s.reload();assert.equal(await text(s),v,'開き直しても同じ');const h=await s.evaluate(()=>location.hash);
 await open();assert.equal(await text(s),v,'読み取り直しても同じ');assert((await s.textContent('#hint')).startsWith(n+'番'));
 if(n===1){if(shots)await s.screenshot({path:`${shots}/mine.png`});await s.evaluate(()=>localStorage.clear());await open(h);assert.equal(await text(s),v,'記録が消えても開き直せば同じ');}
 await c.close();};
for(let i=1;i<=40;i+=8)await Promise.all([...Array(8)].map((_,k)=>student(i+k)));
assert.equal(new Set(got.values()).size,40,'40人全員ちがう');
await Promise.all([
 (async()=>{// 別の端末で引き直しても、同じ番号なら同じ結果
  const{c,s,open}=await phone();await open();await choose(s,5);await s.click('#draw');await shown(s);assert.equal(await text(s),got.get(5));await c.close()})(),
 (async()=>{// 揺れている途中で開き直しても引き直せない
  const{c,s,open}=await phone({reducedMotion:'no-preference'});await open();if(shots)await s.screenshot({path:`${shots}/top.png`});
  await choose(s,7);await s.click('#draw');await open();assert(await s.isVisible('#view'));assert.equal(await text(s),got.get(7));await c.close()})(),
 ...[[320,568],[360,640],[390,844],[844,390],[768,1024],[1024,768],[1280,720]].map(async([w,h])=>{
  const{c,s,open}=await phone({viewport:{width:w,height:h}});await open();
  assert(await s.evaluate(()=>{const d=document.querySelector('#draw').getBoundingClientRect(),n=document.querySelector('#nums').getBoundingClientRect(),o=document.querySelector('#once').getBoundingClientRect(),t=document.querySelector('h1').getBoundingClientRect();return d.bottom<=innerHeight&&n.left>=0&&n.right<=innerWidth&&o.top>=t.bottom}),`番号の画面 ${w}x${h}`);
  await choose(s,40);if(shots)await s.screenshot({path:`${shots}/num_${w}.png`});await s.click('#draw');await shown(s);
  assert(await s.evaluate(()=>{const r=e=>document.querySelector(e).getBoundingClientRect(),a=r('.slip'),t=r('#hint');return a.left>=0&&a.right<=innerWidth&&a.top>=0&&t.bottom<=innerHeight}),`結果の画面 ${w}x${h}`);await c.close()}),
 (async()=>{// 全部の紙で文字がはみ出さない
  const slips=new Function(src.match(/const KUJI=\[[\s\S]*?\n\];/)[0]+src.match(/const slip=.*/)[0]+';return KUJI.map((_,i)=>slip(i))')();
  assert.equal(new Set(slips).size,40);assert(!slips.join().includes('凶'));
  const{c,s,open}=await phone();await open();
  const bad=await s.evaluate(async L=>{document.querySelector('#view').hidden=false;await document.fonts.ready;return L.flatMap((x,i)=>{document.querySelector('#slot').innerHTML=x;const v=document.querySelector('#slot .v'),B=v.getBoundingClientRect();return[...v.children].some(e=>{const r=e.getBoundingClientRect();return r.left<B.left-1||r.right>B.right+1||r.bottom>B.bottom+1})?[i+1]:[]})},slips);
  assert.deepEqual(bad,[],'はみ出す紙');await c.close()})(),
]);
assert.deepEqual(errs,[]);await b.close();console.log('OK 40人で',new Set(got.values()).size,'種類');
})().catch(e=>{console.error(e);process.exit(1)});

// 実行: node 09_授業ツール/発表順抽選/test.js [スクリーンショットの保存先]
const {chromium}=require('playwright'),assert=require('assert'),path=require('path');
const url='file://'+path.join(__dirname,'発表順抽選.html'),shots=process.argv[2];
(async()=>{
  const br=await chromium.launch(),errs=[];
  const open=async o=>{const c=await br.newContext(o),p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));
    await p.route('https://**',r=>r.abort());await p.goto(url);return p};
  const order=p=>p.$$eval('#slots b',a=>a.map(x=>+x.textContent).filter(Boolean));
  const idle=p=>p.waitForFunction(()=>!document.querySelector('#draw').textContent.includes('ガラガラ'),null,{timeout:20000});

  const size=async(p,v)=>{await p.fill('#size',String(v));await p.press('#size','Enter')};
  const p=await open({reducedMotion:'reduce'});
  for(const n of [35,8,99,30]){
    await size(p,n);assert.equal(await p.locator('#slots li').count(),n);
    await p.click('#n3');await p.click('#n7');await p.click('#n7'); // 3番だけ欠席
    await p.click('#draw');await idle(p);assert.equal((await order(p)).length,1);
    await p.click('#undo');assert.equal((await order(p)).length,0);
    await p.click('#draw');await idle(p);const first=(await order(p))[0];
    await p.click('#all');await idle(p);
    const o=await order(p);
    assert.equal(o[0],first);assert.equal(o.length,n-1);assert.equal(new Set(o).size,n-1);
    assert(!o.includes(3)&&o.every(x=>x>=1&&x<=n));
  }
  for(const [v,w] of [['３２',32],['28人',28]]){await size(p,v);assert.equal(await p.locator('#slots li').count(),w)}
  await p.click('#inc');assert.equal(await p.inputValue('#size'),'29');await p.click('#dec');
  for(const v of ['0','100','abc','','-5']){await size(p,v);assert.equal(await p.inputValue('#size'),'28');assert(await p.textContent('#err'))}
  await size(p,35);assert.equal(await p.textContent('#err'),'');
  const o35=await order(p);assert.equal(o35.length,34,'人数を変えて戻しても残る');await p.reload();assert.deepEqual(await order(p),o35,'再読み込みで残る');
  await p.click('#reset');await p.click('#yes');assert.equal((await order(p)).length,0);
  await size(p,30);assert.equal((await order(p)).length,29,'ほかの人数の結果は消えない');
  // 偏りの確認: 30個から30000回（自由度29、χ²の0.1%点は約58.3。余裕を見て70）
  const chi=await p.evaluate(()=>{const c=Array(30).fill(0),a=c.map((_,i)=>i);for(let i=0;i<30000;i++)c[pick(a)]++;return c.reduce((s,x)=>s+(x-1000)**2/1000,0)});
  assert(chi<70,'偏り '+chi);
  await p.evaluate(()=>localStorage.setItem('happyo-garagara-v1','{"size":999,"boards":{"30":{"order":[1,1,99,"x"]}}}'));
  await p.reload();assert.deepEqual(await order(p),[1],'壊れた保存データ');

  // 画面サイズごとの確認は互いに独立なので同時に実行する
  await Promise.all([['wide',{viewport:{width:1280,height:720}}],['pane',{viewport:{width:720,height:800},colorScheme:'dark'}],['phone',{viewport:{width:360,height:740}}]].map(async([name,o])=>{
    const q=await open(o);await size(q,name==='wide'?40:35);await q.click('#l2');
    await q.click('#draw');await q.click('#draw',{force:true});await q.click('#inc',{force:true}); // 回転中の連打・切替は無視
    if(shots){await q.evaluate(()=>scrollTo(0,0));await q.waitForTimeout(700);await q.screenshot({path:`${shots}/${name}-spin.png`});await q.waitForSelector('#ball.beat',{state:'attached'});await q.waitForTimeout(120);await q.screenshot({path:`${shots}/${name}-beat.png`});await q.waitForSelector('#ball.open');await q.waitForTimeout(200);await q.screenshot({path:`${shots}/${name}-open.png`})}
    await idle(q);assert.equal((await order(q)).length,1);assert.equal(await q.locator('#slots li').count(),name==='wide'?40:35);
    assert(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' 横はみ出し');
    if(shots){await q.waitForTimeout(1600);await q.screenshot({path:`${shots}/${name}.png`,fullPage:true})}
    assert(await q.$$eval('#slots li',a=>a.every(x=>x.scrollWidth<=x.clientWidth)),name+' 数字のはみ出し');
  }).concat([(async()=>{ // フェイントが必ず出る条件
    const q=await open({viewport:{width:1280,height:720}});await q.evaluate(()=>{Math.random=()=>.1});await q.click('#draw');
    await q.waitForSelector('#say.on',{timeout:10000});if(shots){await q.waitForTimeout(250);await q.screenshot({path:`${shots}/feint.png`})}
    await idle(q);assert.equal((await order(q)).length,1);
  })(),(async()=>{ // 99人でも表がはみ出さない
    for(const width of [1280,360]){const q=await open({viewport:{width,height:740},reducedMotion:'reduce'});await size(q,99);await q.click('#all');await idle(q);
      assert(await q.$$eval('#slots li',a=>a.every(x=>x.scrollWidth<=x.clientWidth)),'99人 '+width);
      if(shots)await q.screenshot({path:`${shots}/n99-${width}.png`})}
  })()]));
  assert.deepEqual(errs,[]);await br.close();console.log('OK 全テスト合格 χ²=',chi.toFixed(1));
})().catch(e=>{console.error(e);process.exit(1)});

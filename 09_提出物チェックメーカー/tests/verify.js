// 実ブラウザ検証（架空名簿のみ使用）: node tests/verify.js [スクリーンショット等の出力先]
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const F='file://'+encodeURI(path.resolve(__dirname,'../提出物チェックメーカーDX_Ver3.0.html'));
const OUT=process.argv[2]||fs.mkdtempSync(path.join(os.tmpdir(),'chk-'));fs.mkdirSync(OUT,{recursive:true});
let ok=0,ng=0;const T=(n,c,x)=>{c?ok++:ng++;console.log((c?'PASS ':'FAIL ')+n+(c?'':'  → '+JSON.stringify(x)))};
const names=n=>Array.from({length:n},(_,i)=>`${i+1}\t見本${String(i+1).padStart(2,'0')} 架空`).join('\n');
(async()=>{
 const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1280,height:900},acceptDownloads:true});
 const reqs=[],errs=[];const watch=p=>{p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))reqs.push(r.url())});p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())})};
 const p=await ctx.newPage();watch(p);await p.goto(F);
 const ev=(f,a)=>p.evaluate(f,a),act=(a,v)=>p.click(`[data-a="${a}"]${v!=null?`[data-v="${v}"]`:''}`),mb=t=>p.click(`#ov .ma button:has-text("${t}")`),cnt=()=>ev(()=>{const c=cur();return tally(c,[c.tasks.find(t=>t.id===UI.taskId)],studs(c))});
 const addCls=async(g,n,txt)=>{await ev(()=>A.addcls());await p.fill('#cGrade',g);await p.fill('#cName',n);await p.fill('#paste',txt);await mb('確認');await mb('登録する')};
 // 名簿
 await p.fill('#cGrade','5年');await p.fill('#cName','1組');await p.fill('#paste',names(35));await act('newcls');await mb('35人');
 T('初回：35人学級を貼り付け登録',await ev(()=>studs(cur()).length)===35);
 await addCls('5年','2組',names(30));await addCls('6年','1組',Array.from({length:40},(_,i)=>'氏名のみ'+(i+1)).join('\n'));
 T('30人・40人学級／氏名のみで番号自動付与',await ev(()=>D.classes.map(c=>c.students.length).join()+cur().students[39].no)==='35,30,4040');
 const pr=await ev(()=>{const f=(t,s=true)=>parseRoster(t,s).list.map(x=>[x.no,x.name].join(':')).join('|');return[f('出席番号\t氏名\tふりがな\n１\t山田 太郎\tやまだ'),f('1\t山田\t太郎'),f('1\t山田太郎\tやまだたろう'),f('1. 山田太郎\n２　鈴木花子'),f('番号\t姓\t名\n3\t佐藤\t次郎'),f('1\t山田太郎\t男')]});
 T('Excel貼り付けの各形式を認識',JSON.stringify(pr)===JSON.stringify(['1:山田 太郎','1:山田 太郎','1:山田太郎','1:山田太郎|2:鈴木花子','3:佐藤 次郎','1:山田太郎']),pr);
 await ev(()=>A.addcls());await p.fill('#cGrade','X');await p.fill('#paste','1\tあ\n1\tい');await mb('確認');T('番号の重複を登録前に止める',await p.locator('#ov .ma button').count()===1);await mb('戻って');T('「戻って直す」で入力が残る',(await p.inputValue('#paste')).includes('い'));await mb('やめる');
 // 提出物
 const cids=await ev(()=>D.classes.map(c=>c.id));await p.selectOption('#clsSel',cids[0]);T('学級切り替え',await ev(()=>clab(cur()))==='5年1組');
 await p.click('main [data-a="tform"]');await p.fill('#fT','漢字ノート');await p.fill('#fS','国語');await p.selectOption('#fR','w');await p.fill('#fN','4');await mb('登録する');
 T('毎週の繰り返し4件',await ev(()=>{const t=cur().tasks;return t.length===4&&t[1].due===addD(t[0].due,7)}));
 T('毎月の月末補正・うるう日',await ev(()=>reps('2028-01-31','m',3).join())==='2028-01-31,2028-02-29,2028-03-31');
 await ev(()=>taskBulk());await p.fill('#bT','計算ドリル\t算数\t1/15\n観察カード\t理科\t2027/1/20\nプリント');await mb('確認');await mb('3件');T('提出物のまとめ登録',await ev(()=>cur().tasks.length)===7);
 await act('tab','tasks');await p.click('[data-a="tcopy"] >> nth=0');await mb('登録');T('複製して登録',await ev(()=>cur().tasks.length)===8);
 T('別学級には混ざらない',await ev(()=>D.classes[1].tasks.length+D.classes[2].tasks.length)===0);
 // 爆速
 await ev(()=>{A.open(cur().tasks[0].id)});T('登録直後は全員未確認（自動で提出済にしない）',(await cnt()).u===35);
 const box=await p.locator('.sq').evaluateAll(a=>{const r=a.map(e=>e.getBoundingClientRect());return[new Set(r.map(x=>Math.round(x.x))).size,new Set(r.map(x=>Math.round(x.y))).size,Math.abs(r[0].width-r[0].height)<1]});T('35人が7×5の正方形',box.join()==='7,5,true',box);
 for(const n of[3,8,21])await p.click(`.sq >> nth=${n-1}`);let c=await cnt();T('3人だけ未提出・残りは未確認のまま',c.ng===3&&c.u===32&&c.ok===0,c);
 await act('bulk','ok');T('確定前は変更しない／人数を表示',(await cnt()).u===32&&(await p.textContent('#ov')).includes('32人'));await p.screenshot({path:OUT+'/pc_bulk.png'});
 await mb('やめる');T('やめると変更なし',(await cnt()).u===32);await act('bulk','ok');await mb('確認済み');c=await cnt();T('残り32人を一括で提出済',c.ok===32&&c.ng===3&&c.u===0,c);
 await p.click('#undoBtn');c=await cnt();T('一括処理を1回で元に戻す',c.u===32&&c.ng===3,c);await p.click('#undoBtn');c=await cnt();T('続けて1つ前も戻す',c.ng===2,c);
 await act('stamp','ng');await p.click('.sq >> nth=20');await act('bulk','ok');await mb('確認済み');
 // 欠席・対象外・率
 await act('stamp','ab');await p.click('.sq >> nth=0');await act('stamp','na');await p.click('.sq >> nth=1');await act('stamp','re');await p.click('.sq >> nth=3');
 const rr=await ev(()=>{const c=cur(),n=tally(c,[c.tasks[0]],studs(c));return[n,rate(n)]});T('提出率 29/(29+3+1)=87.9%（欠席・対象外を除外）',rr[1]===87.9&&rr[0].ok===29,rr);
 T('全員対象外なら率は「—」',await ev(()=>rtxt({u:0,ok:0,ng:0,re:0,ab:2,na:3}))==='—');T('未確認が残ると暫定表示',await ev(()=>rtxt({u:1,ok:1,ng:0,re:0,ab:0,na:0}))==='50.0%（暫定）');
 // 提出物別・個別期限
 await act('mode','task');await p.click('[data-a="detail"] >> nth=0');const td=await ev(()=>today());await p.fill('#dD',await ev(()=>addD(today(),3)));await mb('保存');
 T('欠席者の個別期限：期限前は出さず、期限後に確認対象',await ev(()=>{const c=cur(),t=c.tasks[0],s=studs(c)[0];const a=info(c,t,[s],today()).abf,b=info(c,t,[s],addD(today(),3)).abf;return a===0&&b===1&&stat(c,t,s)==='ab'}));
 await p.click('.stu >> nth=2 >> .s-ok');T('提出物別で個別変更',(await cnt()).ng===2);
 // 今日
 T('ダッシュボード：期限・優先順位',await ev(()=>{const c=JSON.parse(JSON.stringify(cur()));const s=studs(c)[0],mk=(id,d,pri='n')=>({id,title:id,due:d,term:'',pri,targets:[s.id],note:'',subject:''}),y=addD(today(),-2);c.tasks=[mk('un',y),mk('re',y),mk('late',y),mk('lateH',addD(y,1),'h'),mk('day',today()),mk('fut',addD(today(),3)),mk('ab',y)];const r=k=>({[s.id]:{s:k}});c.records={re:r('re'),late:r('ng'),lateH:r('ng'),ab:r('ab')};return todo(c).map(o=>o.t.id).join()})==='day,lateH,late,re,un,ab');
 // 一覧・個人別
 await act('mode','table');await p.setViewportSize({width:700,height:600});const st=await ev(()=>{const w=document.querySelector('.tw');w.scrollLeft=300;w.scrollTop=300;const a=w.getBoundingClientRect(),n=w.querySelectorAll('tbody th')[12].getBoundingClientRect(),h=w.querySelectorAll('thead th')[4].getBoundingClientRect();return[Math.abs(n.x-a.x)<3,Math.abs(h.y-a.y)<3,w.scrollLeft>0]});T('一覧表：氏名列と見出しを固定',st.every(Boolean),st);await p.setViewportSize({width:1280,height:900});
 await ev(()=>{const c=cur();setRecs('x',c.tasks.slice(0,3).map(t=>[t.id,studs(c)[7].id,{s:'ng'}]));A.stu(studs(c)[7].id)});T('個人別：未提出3件',(await p.textContent('main')).includes('未提出 3件')||(await p.textContent('main')).includes('未提出 3'));
 await p.click('[data-a="jump"] >> nth=0');T('課題からチェック画面へ移動し本人を強調',await p.locator('.sq.hl .n').textContent()==='8');
 // 名簿編集
 await act('tab','roster');const sid=await ev(()=>studs(cur())[7].id);await p.fill(`[data-ed=name][data-s="${sid}"]`,'改名 済');await p.keyboard.press('Tab');T('改名しても記録を維持',await ev(s=>{const c=cur();return c.students.find(x=>x.id===s).name==='改名 済'&&c.records[c.tasks[0].id][s].s==='ng'},sid));
 await p.fill(`[data-ed=no][data-s="${sid}"]`,'9');await p.keyboard.press('Tab');T('番号変更の重複を防止',await ev(s=>cur().students.find(x=>x.id===s).no,sid)===8);
 await p.fill('#aNm','転入 花子');await p.fill('#aDt',await ev(()=>addD(today(),5)));await act('sadd');T('転入前の課題は対象外、以後は未確認',await ev(()=>{const c=cur(),s=studs(c)[35];return stat(c,c.tasks[0],s)==='na'&&stat(c,c.tasks[1],s)==='u'}));
 const rj=()=>ev(()=>JSON.stringify(cur().records));const b4=await rj();await p.click('[data-a="smenu"] >> nth=7');await mb('削除する');T('削除',await ev(s=>!cur().students.some(x=>x.id===s),sid));await act('tab','set');await p.click('details:has([data-a=trest]) summary');await p.click('[data-a="trest"] >> nth=0');T('児童生徒の復元で記録も戻る',await ev(s=>{const c=cur();return c.records[c.tasks[0].id][s].s==='ng'},sid));
 await ev(()=>{const c=cur();A.smenu(studs(c)[4].id)});await mb('転出にする');T('転出：集計から外れ記録は残る',await ev(()=>{const c=cur(),s=c.students.find(x=>!x.active);return!!s&&!studs(c).includes(s)&&!!rec(c,c.tasks[0],s)}));await p.click('#undoBtn');
 await ev(()=>A.tdel(cur().tasks[0].id));await mb('削除する');await ev(()=>restore(D.trash[0].id));T('提出物の削除と復元',await ev(()=>{const c=cur();return c.tasks.length===8&&Object.keys(c.records[c.tasks[7].id]).length>=35}));
 await ev(()=>A.cdel());await mb('学級を削除');T('学級削除',await ev(()=>D.classes.length)===2);await ev(()=>restore(D.trash[0].id));T('学級の復元',await ev(()=>D.classes.length===3&&clab(cur())==='5年1組'));
 await ev(()=>mutate('並べ替え',()=>D.classes.sort((a,b)=>clab(a)<clab(b)?-1:1)));
 // 再起動
 const snap=await ev(()=>JSON.stringify(D));await p.reload();T('再読み込み後もデータ保持',await ev(()=>JSON.stringify(D))===snap);T('起動直後は今日の画面',await ev(()=>UI.tab)==='today');
 // 複数タブ
 const p2=await ctx.newPage();watch(p2);await p2.goto(F);await p.evaluate(()=>{const c=D.classes[0];UI.cid=c.id;setRecs('tab1',[[c.tasks[0].id,c.students[30].id,{s:'re'}]])});await p2.waitForTimeout(200);
 T('別タブの変更を自動で反映',await p2.evaluate(()=>{const c=D.classes[0];return c.records[c.tasks[0].id][c.students[30].id].s})==='re');
 await p2.evaluate(()=>{rev='old'});const r2=await p2.evaluate(()=>{const c=D.classes[0];return setRecs('x',[[c.tasks[0].id,c.students[30].id,{s:'ok'}]])});T('古い画面からの上書きを止める',r2===false&&await p.evaluate(()=>JSON.parse(localStorage.getItem(KEY)).classes[0])!==null&&await p2.evaluate(()=>{const c=D.classes[0];return c.records[c.tasks[0].id][c.students[30].id].s})==='re');await p2.close();
 // JSON
 const save=async f=>{const[d]=await Promise.all([p.waitForEvent('download'),f()]);const q=path.join(OUT,d.suggestedFilename());await d.saveAs(q);return q};
 await act('tab','set');const j=await save(()=>p.click('main [data-a="backup"]'));const before=await ev(()=>JSON.stringify(D.classes));
 await ev(()=>A.wipe());await mb('すべて消す');T('全消去',await ev(()=>D.classes.length)===0);await act('tab','set');await p.setInputFiles('#fileIn',j);await mb('復元する');T('JSONバックアップから完全復元',await ev(()=>JSON.stringify(D.classes))===before);
 await act('tab','set');await p.setInputFiles('#fileIn',j);await mb('今のデータに追加');T('追加読み込み：別IDの学級になる',await ev(()=>D.classes.length===6&&new Set(D.classes.map(c=>c.id)).size===6));await p.click('#undoBtn');
 fs.writeFileSync(OUT+'/bad.json','{"app":"x"');fs.writeFileSync(OUT+'/bad2.json',JSON.stringify({app:'submission-check-dx',version:3,classes:[{id:'"><img src=x onerror=alert(1)>',students:[],tasks:[]}]}));
 for(const f of['bad.json','bad2.json']){await act('tab','set');await p.setInputFiles('#fileIn',OUT+'/'+f);await p.waitForSelector('#ov.show');T('不正ファイルを拒否 '+f,(await p.textContent('#ov')).includes('読み込めません')&&await ev(()=>JSON.stringify(D.classes))===before);await mb('閉じる')}
 // 旧形式（推定・架空の形）
 const lg=await ev(()=>{const r=legacy({students:[{id:'a',no:1,name:'あ'},{id:'b',no:2,name:'い'},{id:'c',no:3,name:'う'},{id:'d',no:4,name:'え'}],tasks:[{id:'t1',name:'課題',deadline:'2027-01-10'}],records:{t1:{a:'提出済',b:'未提出',c:false}}});const c=r.data.classes[0],t=c.tasks[0];return[c.students.map(s=>stat(c,t,s)).join(),c.records[t.id][c.students[2].id].note,r.warn[0]]});T('旧データ推定：未提出と記録なしを区別',lg[0]==='ok,ng,u,u'&&/false/.test(lg[1]),lg);
 // CSV
 await ev(()=>{UI.cid=D.classes[0].id;const c=cur();mutate('n',()=>{c.students[0].name='=HYPERLINK("http://x")';c.students[1].name='@SUM(1)';c.students[2].name='引用"符,カンマ'})});await act('tab','out');
 for(const k of['table','todo','sum','all']){const q=await save(()=>act('csv',k));const t=fs.readFileSync(q);T('CSV '+k+'：BOM・CRLF',t[0]===0xEF&&t[1]===0xBB&&t[2]===0xBF&&t.includes('\r\n'));if(k==='table'){const s=t.toString();T('CSV数式対策・引用符',s.includes(`"'=HYPERLINK(""http://x"")"`)&&s.includes(`"'@SUM(1)"`)&&s.includes('"引用""符,カンマ"'));const cv=cp.spawnSync('libreoffice',['--headless','--convert-to','xlsx','--outdir',OUT,q]);T('CSVを表計算ソフト（LibreOffice）で開ける',cv.status===0)}}
 await p.click('#undoBtn');
 // 大量・長い名前・印刷
 await ev(()=>{mutate('big',()=>{const c=D.classes[2];UI.cid=c.id;const S=['国語','算数','理科','社会','外国語','図工','音楽','家庭','体育'];for(let i=0;i<100;i++)c.tasks.push({id:uid('t'),title:i%9?'課題'+i:'とても長い提出物の名前がついている課題で折り返しと省略を確かめるためのもの第'+i+'回（保護者の確認印が必要）',subject:S[i%9],due:addD(today(),i-60),term:'2学期',pri:'n',note:'',targets:null,made:today()});c.students[0].name='とても長い名前の架空児童アレクサンドラ・エリザベス・山田花子';c.students[1].name='VeryLongNameWithoutAnySpacesForLayoutCheck';c.tasks.forEach((t,i)=>{c.records[t.id]={};if(i<60)c.students.forEach((s,k)=>c.records[t.id][s.id]={s:(k<3||(i*7+k)%11===0)?'ng':(i+k)%23===0?'re':(i+k)%29===0?'ab':'ok',at:today()})})})});
 T('100課題×40人を保存',await ev(()=>!saveErr&&JSON.parse(localStorage.getItem(KEY)).classes[2].tasks.length===100));
 const ms=await ev(()=>{UI.tab='check';UI.mode='table';render();const t=performance.now();const c=cur();setRecs('x',[[c.tasks[70].id,c.students[5].id,{s:'ok'}]]);document.body.offsetHeight;return performance.now()-t});T('100×40の一覧表で1タップ '+Math.round(ms)+'ms（500ms未満）',ms<500,ms);
 for(const k of['p1','p2','p3','p4','p5','p5one','p6']){await ev(k=>openPrint(k.slice(0,2),{ids:cur().tasks.slice(0,3).map(t=>t.id),msg:'出し忘れがないか、いっしょに確認しましょう。',one:k==='p5one'}),k);
  const n=await p.locator('.sheet').count();const over=await p.locator('.sheet').evaluateAll(a=>a.filter(e=>{const r=e.getBoundingClientRect();return r.height>277*96/25.4+1||e.scrollWidth>e.clientWidth+1||[...e.querySelectorAll('.kc')].some(k=>k.scrollHeight>k.clientHeight+2||k.scrollWidth>k.clientWidth+2)}).length);
  await p.pdf({path:`${OUT}/${k}.pdf`,preferCSSPageSize:true,printBackground:true});const inf=cp.execFileSync('pdfinfo',[`${OUT}/${k}.pdf`]).toString(),pg=+inf.match(/Pages:\s+(\d+)/)[1];T(`印刷 ${k}：${n}枚＝PDF ${pg}頁・A4・はみ出しなし`,n===pg&&!over&&/59[45]\.?\d* x 84[12]/.test(inf),{n,pg,over,m:await p.locator('.sheet').first().evaluate(e=>[e.getBoundingClientRect().height*25.4/96,e.scrollWidth,e.clientWidth])});
  if(k==='p5')T('カードに他の児童生徒の氏名なし',await ev(()=>{const N=studs(cur()).map(s=>cut(s.name,30));return[...document.querySelectorAll('.kc')].every(k=>N.filter(x=>{const t=k.textContent;return new RegExp(x.replace(/[^\p{L}\p{N}]/gu,'.')+' さん').test(t)}).length===1&&k.querySelectorAll('.who').length===1)}));
  await ev(()=>A.pvclose())}
 // 画面幅
 for(const[w,h]of[[320,640],[375,667],[390,844],[820,1180],[1280,900]]){await p.setViewportSize({width:w,height:h});const bad=[];for(const[t,m]of[['today'],['check','quick'],['check','task'],['check','table'],['check','person'],['tasks'],['roster'],['out'],['set']]){await ev(([t,m])=>{UI.tab=t;if(m)UI.mode=m;render()},[t,m]);const o=await ev(()=>document.documentElement.scrollWidth-innerWidth);if(o>0)bad.push(t+m+o);if(w===390||w===1280)await p.screenshot({path:`${OUT}/${w}_${t}_${m||''}.png`})}T('横はみ出しなし 幅'+w,!bad.length,bad)}
 await p.setViewportSize({width:390,height:844});await ev(()=>{UI.cid=D.classes[0].id;UI.taskId=null;UI.tab='check';UI.mode='quick';render()});const sq=await p.locator('.sq').first().boundingBox();await p.click('.sq >> nth=0');T('連続タップを通知が妨げない',await ev(()=>!document.querySelector('#toast').classList.contains('show')||document.querySelector('#toast').getBoundingClientRect().bottom<=document.querySelector('.bulk').getBoundingClientRect().top+1));T('スマホのボタン44px以上（'+Math.round(sq.width)+'px）',sq.width>=44);await p.screenshot({path:OUT+'/390_35.png'});
 await ev(()=>taskForm());T('スマホのダイアログ幅',await ev(()=>document.querySelector('.modal').getBoundingClientRect().right<=innerWidth));await p.screenshot({path:OUT+'/390_form.png'});await mb('やめる');
 // 保存不可・破損
 const cx=await b.newContext();const q=await cx.newPage();watch(q);await q.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw new Error('denied')}})});await q.goto(F);T('自動保存できない環境で警告',(await q.textContent('main')).includes('自動保存が使えません'));await q.click('[data-a="demo"]');T('保存不可でも操作とバックアップは可能',await q.evaluate(()=>D.classes.length)===1&&await q.locator('[data-a="backup"]').count()>0);
 const q2=await(await b.newContext()).newPage();await q2.goto(F);await q2.evaluate(()=>localStorage.setItem(KEY,'{壊れ'));await q2.reload();T('破損データを消さず警告',(await q2.textContent('main')).includes('読み取れません')&&await q2.evaluate(()=>{demo();return localStorage.getItem(KEY)})==='{壊れ');
 const q3=await(await b.newContext()).newPage();await q3.goto(F);T('容量不足で保存失敗を表示',await q3.evaluate(()=>{demo();Storage.prototype.setItem=()=>{throw new Error('quota')};setRecs('x',[[cur().tasks[0].id,cur().students[0].id,{s:'ng'}]]);return document.querySelector('#saveSt').textContent})==='保存できません');
 T('外部通信 0件',!reqs.length,reqs);T('画面エラー 0件',!errs.length,errs);
 T('ブランド表記・外部URLなし',!/EITO|エイト|https?:\/\//i.test(fs.readFileSync(path.resolve(__dirname,'../提出物チェックメーカーDX_Ver3.0.html'),'utf8')));
 await b.close();console.log(`\n合計 ${ok+ng}　合格 ${ok}　不合格 ${ng}\n出力先 ${OUT}`);process.exit(ng?1:0)})().catch(e=>{console.error('中断',e);process.exit(2)});

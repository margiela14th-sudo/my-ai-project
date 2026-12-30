// node tests/build_demo.js && node tests/verify.js [スクリーンショットの保存先]
const { chromium } = require('playwright'), path = require('path'), out = process.argv[2];
const url = 'file://' + path.join(__dirname, '..', '..', '体験版.html'); let ok = 0, ng = 0;
const T = (n, c, x) => { c ? ok++ : ng++; console.log((c ? 'PASS ' : 'FAIL ') + n, c ? '' : JSON.stringify(x)); };
(async () => {
  const b = await chromium.launch(), cx = await b.newContext({ viewport: { width: 1180, height: 820 }, timezoneId: 'Asia/Tokyo' }), errs = [], net = [];
  const mk = async (h, vp) => { const p = await cx.newPage(); if (vp) await p.setViewportSize(vp); p.setDefaultTimeout(8000); p.on('pageerror', e => errs.push(e.message)); p.on('request', r => { if (!r.url().startsWith('file:')) net.push(r.url()); }); await p.goto(url + h); return p; };
  const api = (p, f, ...a) => p.evaluate(([f, a]) => new Promise(r => google.script.run.withSuccessHandler(x => r({ v: x })).withFailureHandler(e => r({ e: e.message }))[f](...a)), [f, a]);
  const shot = (p, n) => out && p.screenshot({ path: path.join(out, n + '.png'), fullPage: true });
  try {
    const s = await mk('#student', { width: 390, height: 844 });
    const today = (await api(s, 'studentInfo')).v.date;
    const day = async () => (await api(s, 'teacherDay', '1234', today)).v;
    T('子どもの画面に、ほかの人の名前が出ない', !/青木|池上|遠藤/.test(JSON.stringify((await api(s, 'studentInfo')).v)) && !/青木/.test(await s.locator('#sNo').innerText()));
    await s.selectOption('#sNo', '5'); await s.click('#sOpen'); await s.waitForSelector('#sNow .it');
    await s.click('#sNow .it:nth-child(1)'); await s.click('#sNow .it:nth-child(2)'); await shot(s, '1子ども'); await s.click('#sSend'); await s.waitForSelector('#sMsg.good');
    let r = (await day()).rows['5']; T('子どもの入力は「確認」にならない（申告だけ）', r['計算ドリル'].c === 'done' && !r['計算ドリル'].t && r['音読カード'].c === 'not', r);
    T('スマホ幅で横にはみ出さない（子ども）', await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    // 先生
    const t = await mk('#teacher'); await t.fill('#tPass', '9999'); await t.click('#tLogin button'); await t.waitForFunction(() => document.getElementById('tErr').textContent); T('ちがうパスコードでは開かない', await t.locator('#tApp').isHidden());
    await t.fill('#tPass', '1234'); await t.click('#tLogin button'); await t.waitForSelector('.tile'); await shot(t, '2先生_確認前');
    const say = +(await t.locator('.big strong').innerText()), d0 = await day(), cnt = Object.values(d0.rows).filter(x => x['計算ドリル']?.c === 'done').length; T('「出した」の人数が合う', say === cnt, [say, cnt]);
    let clicks = 0; const c = async q => { clicks++; await t.click(q); };
    await c('.tile[data-no="2"]'); await c('#bAll'); await t.waitForFunction(() => document.getElementById('tSave').textContent === '保存しました');
    let d = await day(); T('実物がない人を1回押すと「まだ」', d.rows['2']['計算ドリル'].t === 'ng'); T('のこりは入力どおりに確定', Object.entries(d0.rows).every(([n, x]) => n === '2' || !x['計算ドリル']?.c || d.rows[n]['計算ドリル'].t === (x['計算ドリル'].c === 'done' ? 'ok' : 'ng')));
    T('未入力の人は自動で確定しない', !d.rows['9'] && await t.locator('.tile[data-no="9"] em').innerText() === '未入力'); T('1課題の確認は2回の操作（1人ちがう場合）', clicks === 2); await shot(t, '3先生_確認後');
    await t.click('#dWall'); T('未入力の番号だけを映せる（名前なし）', await t.locator('#wNos').innerText() === '9　16', await t.locator('#wNos').innerText()); await t.click('#wClose');
    await t.click('#bNone'); await t.click('[data-pen=ab]'); await t.click('.tile[data-no="9"]'); await t.click('[data-pen=na]'); await t.click('.tile[data-no="16"]'); await t.waitForFunction(() => document.getElementById('tSave').textContent === '保存しました'); d = await day(); T('欠席と対象外を別に記録', d.rows['9']['計算ドリル'].t === 'ab' && d.rows['16']['計算ドリル'].t === 'na');
    // 通信エラー
    await t.evaluate(() => window.__fail = 1); await t.click('[data-pen=auto]'); await t.click('.tile[data-no="3"]'); await t.waitForFunction(() => document.getElementById('tSave').textContent === '保存しました'); T('通信エラーのあと、自動でやり直して保存', (await day()).rows['3']['計算ドリル'].t === 'ng'); await t.click('.tile[data-no="3"]'); await t.waitForTimeout(1200);
    // 確定後は変えられない／差し戻し→再提出
    await api(s, 'studentSend', '1', '', [{ date: today, item: '計算ドリル', done: false }]); d = await day(); T('先生が確定した分は、子どもが変えられない', d.rows['1']['計算ドリル'].t !== 'ok' || d.rows['1']['計算ドリル'].c === 'done');
    await api(s, 'studentSend', '3', '', [{ date: today, item: '計算ドリル', done: false }]); T('同上（確認ずみの3番）', (await day()).rows['3']['計算ドリル'].c === 'done', (await day()).rows['3']);
    await s.reload(); await s.selectOption('#sNo', '2'); await s.click('#sOpen'); await s.waitForSelector('#sNow .it'); T('「まだ」が子どもに伝わる', /とどいていません/.test(await s.locator('#sNow .it').first().innerText()));
    await s.click('#sNow .it:nth-child(1)'); await s.click('#sSend'); await s.waitForSelector('#sMsg.good'); d = await day(); T('出し直しても、先生が見るまで「まだ」のまま', d.rows['2']['計算ドリル'].c === 're' && d.rows['2']['計算ドリル'].t === 'ng');
    await t.click('[data-tab=left]'); await t.waitForSelector('.who'); await shot(t, '4まだの人'); const w = t.locator('.who', { hasText: '池上 はると' }).locator('li', { hasText: 'もう一度出した' }); await w.getByText('受け取った').click(); await t.waitForFunction(() => document.getElementById('tSave').textContent === '保存しました'); d = await day(); T('「受け取った」で確定', d.rows['2']['計算ドリル'].t === 'ok' && d.rows['2']['計算ドリル'].c === 'done');
    // きのうの分
    const left = (await api(s, 'teacherLeft', '1234')).v.list.find(x => x.date < today && x.t === 'ng'), l = (await api(s, 'studentOpen', left.no, '')).v.list; T('前の日の「まだ」が子どもの画面に残る', l.some(x => x.date === left.date && x.item === left.item));
    // 課題の変更・集計
    await t.click('[data-tab=day]'); await t.waitForSelector('.tile'); await t.click('#dEdit'); await t.fill('#dItems', '計算ドリル\n漢字ノート\n音読カード\n保護者会の返信'); await t.click('#dForm .pri'); await t.waitForSelector('#dSw button:nth-child(4)'); T('この日だけの課題を足せる', (await api(s, 'studentOpen', '7', '')).v.list.some(x => x.item === '保護者会の返信') && !(await api(s, 'teacherConfig', '1234')).v.items.includes('保護者会の返信'));
    const m = (await api(s, 'teacherSum', '1234', '2000-01-01', today)).v; T('集計：全員の内訳の合計が課題の件数と一致', m.all === 10 && m.rows.every(x => x.ok + x.ng + x.ab + x.na + x.yet === m.all), m.all);
    await t.click('[data-tab=sum]'); await t.waitForSelector('#uBody td');
    // あいことば
    await t.click('[data-tab=set]'); await t.waitForFunction(() => document.getElementById('cList').value); await t.click('#cPin'); await t.click('#cForm .pri'); await t.waitForSelector('#cMsg.good'); await shot(t, '5設定');
    const cf = (await api(s, 'teacherConfig', '1234')).v; T('あいことば：全員ちがう4けた・氏名は元のまま', new Set(cf.students.map(x => x.pin)).size === 20 && cf.students[0].name === '青木 さくら', cf.students[0]);
    T('あいことばがちがうと、見えない・送れない', !!(await api(s, 'studentOpen', '1', '0000')).e && !!(await api(s, 'studentSend', '1', '', [])).e); T('正しいあいことばなら開ける', (await api(s, 'studentOpen', '1', cf.students[0].pin)).v?.name === '青木 さくら');
    T('子ども側に、あいことばやパスコードを渡さない', !/1234"|pass|\d{4}"/.test(JSON.stringify((await api(s, 'studentInfo')).v.list)));
    await t.fill('#cList', '山田 太郎\n川田 花子'); await t.click('#cForm .pri'); await t.waitForFunction(() => document.getElementById('cList').value.startsWith('1　山田')); T('名前だけ貼ると番号が付く', true);
    T('番号の重なりはエラー', !!(await api(s, 'teacherSave', '1234', { items: ['a'], students: [{ no: 1 }, { no: '１' }] })).e);
    T('先生用の機能はパスコードなしで使えない', (await Promise.all(['teacherDay', 'teacherMark', 'teacherItems', 'teacherLeft', 'teacherSum', 'teacherConfig', 'teacherSave'].map(f => api(s, f, '', today, today)))).every(x => /パスコード/.test(x.e)));
    await t.setViewportSize({ width: 390, height: 844 }); await t.click('[data-tab=day]'); await t.waitForSelector('.tile'); T('スマホ幅で横にはみ出さない（先生）', await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    T('外部への通信なし（体験版）', !net.length, net); T('画面のエラーなし', !errs.length, errs);
    // 1000行をこえる記録・同時送信
    await s.evaluate(() => { const k = 'teishutsu-check-demo', b = JSON.parse(localStorage.getItem(k)); while (b['記録'].length < 1000) b['記録'].push(['2020-01-01', '99', '', '', '', '', '', '', '', '', '', '', '']); localStorage.setItem(k, JSON.stringify(b)); });
    await api(s, 'teacherItems', '1234', today, ['計算']); await api(s, 'teacherSave', '1234', { className: 'x', items: ['計算'], students: Array.from({ length: 40 }, (_, i) => ({ no: i + 1, name: '架空' + (i + 1) })) });
    const rs = await Promise.all(Array.from({ length: 40 }, (_, i) => api(s, 'studentSend', String(i + 1), '', [{ date: today, item: '計算', done: true }]))); d = await day(); T('記録が1000行をこえても、40人分が全部残る', rs.every(x => x.v) && Array.from({ length: 40 }, (_, i) => d.rows[i + 1]?.['計算']?.c).every(x => x === 'done'), rs.find(x => x.e));
    await t.evaluate(() => window.print = () => window.__p = [document.querySelectorAll('#cards div').length, document.body.className]); await t.click('[data-tab=set]'); await t.waitForFunction(() => /架空40/.test(document.getElementById('cList').value)); await t.click('#cCard'); T('配るカード：全員分を印刷', JSON.stringify(await t.evaluate(() => window.__p)) === '[40,"pc"]');
    await t.evaluate(() => document.body.classList.add('pc')); const pdf = await t.pdf({ format: 'A4', path: out ? path.join(out, 'cards.pdf') : undefined }); await t.evaluate(() => document.body.classList.remove('pc'));
    // 貼り付け用コードと設置ガイド
    const fs = require('fs'), up = f => path.join(__dirname, '..', '..', f), code = fs.readFileSync(up('貼り付け用コード.txt'), 'utf8'), m2 = {}; const vm = require('vm'); vm.createContext(m2); vm.runInContext(code, m2);
    T('貼り付け用コードがエラーなく読め、画面が元と同じ', m2.PAGE_() === fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').trimEnd() && typeof m2.doGet === 'function'); T('最初の関数が setup（実行するときに選び直さなくてよい）', code.match(/^function (\w+)/m)[1] === 'setup');
    const g = await cx.newPage(); g.on('pageerror', e => errs.push(e.message)); await cx.grantPermissions(['clipboard-read', 'clipboard-write']); await g.goto('file://' + up('設置ガイド.html')); await g.click('#copy'); await g.waitForFunction(() => /コピーしました/.test(document.getElementById('cmsg').textContent)); T('ガイドのコピーボタンで全部コピーできる', await g.evaluate(() => navigator.clipboard.readText()) === code);
    await g.fill('#u', 'https://script.google.com/macros/s/ABC/exec '); T('先生用URLを自動で作る', await g.inputValue('#tu') === 'https://script.google.com/macros/s/ABC/exec?view=teacher'); await shot(g, '6ガイド'); await g.setViewportSize({ width: 390, height: 800 }); T('スマホ幅で横にはみ出さない（ガイド）', await g.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); T('画面のエラーなし（ガイド）', !errs.length, errs);
  } catch (e) { T('最後まで動いた', false, e.message); }
  console.log(`合計 ${ok + ng}　合格 ${ok}　不合格 ${ng}`); await b.close(); process.exit(ng ? 1 : 0);
})();

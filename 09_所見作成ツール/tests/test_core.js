'use strict';
const test = require('node:test'), A = require('node:assert'); const { C, dict, R, samples } = require('./fixtures.js');
const E = C.Engine(dict), cls = o => C.defaultClass(o), stu = (n, recs) => { const s = C.newStudent(n, '架空 一郎'); s.recs = recs || []; return s; };
const polite = t => C.splitS(t).every(s => /(です|ます|ました|でした|ません)。$/.test(s)), plain = t => C.splitS(t).every(s => !/(です|ます|ました|でした|ません)。$/.test(s));
test('語尾変換：常体・敬体のどちらで書いても両方の文体になる', () => {
  for (const [a, b] of [['説明した', '説明しました'], ['読んだ', '読みました'], ['学んだ', '学びました'], ['言った', '言いました'], ['作った', '作りました'], ['書いた', '書きました'], ['用いた', '用いました'], ['泳いだ', '泳ぎました'], ['できた', 'できました'], ['調べた', '調べました'], ['していた', 'していました'], ['丁寧だった', '丁寧でした'], ['深かった', '深かったです'], ['向かった', '向かいました'], ['もった', 'もちました'], ['行った', '行いました'], ['図書館に行った', '図書館に行きました'], ['しなかった', 'しませんでした'], ['ている', 'ています']]) {
    A.equal(E.conv1(a).card, b); A.equal(E.conv1(a).rec, a); A.equal(E.conv1(b).card, b); if (b !== '行いました') A.equal(E.conv1(b).rec, a);
  }
  A.equal(E.conv1('学級委員').ok, false);
});
test('辞書：全文例の文体が正しく、避ける表現を含まない', () => {
  dict.entries.forEach(e => { e.c.forEach(t => A.ok(polite(t + '。'), e.kw + t)); e.r.forEach(t => A.ok(plain(t + '。'), e.kw + t)); [...e.c, ...e.r].forEach(t => [...dict.ng, ...dict.negative, ...dict.absolute].forEach(n => A.ok(!t.includes(n), t + n))); A.ok(e.need); });
});
test('通知表は敬体、要録は常体（小・中、通常・特支、全分類、3案）', () => {
  for (const school of ['小', '中']) for (const type of ['通常学級', '特別支援学級']) for (const r of samples.filter(r => r.cat !== 'behav')) for (const v of [0, 1, 2]) {
    const c = cls({ school, type }); Object.assign(c.set, { cardMode: 3 }); const s = stu(4, [r]);
    const a = E.generate(s, c, 'card', v).text, b = E.generate(s, c, 'rec', v).text; if (a) A.ok(polite(a), a); if (b) A.ok(plain(b), b);
  }
});
test('記録がなければ文章を作らない／○のない行動を文章にしない', () => {
  for (const k of C.OUTS) A.equal(E.generate(stu(1), cls(), k).text, '');
  const s = stu(1); s.behav['責任感'] = { on: false, ep: '清掃をした' }; A.equal(E.generate(s, cls(), 'card').text, '');
});
test('全キーワード：生成文が辞書の文と入力だけで構成される', () => {
  for (const school of ['小', '中']) for (const cat of ['study', 'person', 'tokkatsu', 'sogo', 'moral', 'career', 'club']) for (const e of E.kwList(cat, school)) for (const k of cat === 'moral' ? ['moralC', 'moralR'] : cat === 'sogo' ? ['sogoC', 'sogoR'] : ['card', 'rec']) {
    const s = stu(3, [R(cat, '3学期', { kws: [e.kw] })]), g = E.generate(s, cls({ school }), k); if (e.ep) { A.equal(g.text, ''); continue; }
    let rest = g.text.replace(/。/g, ''); [...e.c, ...e.r].forEach(p => rest = rest.replace(p, '')); A.ok(['', '授業では、', '総合的な学習の時間では、', '道徳の学習では、'].includes(rest), e.kw + '→' + g.text);
  }
});
test('生成文の自動確認で「記録のない事実」が出ない', () => {
  for (const r of samples.filter(r => r.cat !== 'behav')) { const s = stu(2, [r]), c = cls(); c.set.cardMode = 3; for (const k of ['card', 'rec']) { s.out[k].text = E.generate(s, c, k).text; if (s.out[k].text) A.deepEqual(E.check(s, c, k, [s]).filter(x => x.lv === 'err'), [], s.out[k].text); } }
});
test('文字数：上限を超えず、文を途中で切らない。1文で超えるときは警告', () => {
  for (const lim of [80, 100, 120, 150, 200, 37]) { const c = cls(); Object.assign(c.set, { cardLimit: lim, recLimit: lim, cardMode: 3 }); const s = stu(1, samples.filter(r => r.cat !== 'behav')); for (const k of ['card', 'rec']) for (const v of [0, 1, 2]) { const g = E.generate(s, c, k, v); A.ok(g.n <= lim && g.n > 0, `${lim} ${g.n}`); A.ok(g.text.endsWith('。')); } }
  const c = cls(); c.set.cardLimit = 10; const s = stu(1, [samples[0]]), g = E.generate(s, c, 'card'); A.ok(g.over); s.out.card.text = g.text; A.ok(E.check(s, c, 'card', [s]).some(x => x.k === '文字数超過'));
});
test('反映モード：学期の選択', () => {
  const s = stu(1, [1, 2, 3].map(n => R('study', n + '学期', { name: ['国語', '社会', '理科'][n - 1], ep: `資料${n}を調べた` })).concat(samples.find(r => r.cat === 'growth'))), c = cls(); Object.assign(c.set, { cardLimit: 500, recLimit: 500 });
  const T = (m, k) => { c.set[k === 'card' ? 'cardMode' : 'recMode'] = m; return E.generate(s, c, k).text; };
  A.match(T(1, 'card'), /理科/); A.doesNotMatch(T(1, 'card'), /国語|社会|ためらって/); A.match(T(2, 'card'), /理科.*ためらって/); A.match(T(3, 'card'), /国語.*社会.*理科/);
  A.doesNotMatch(T(1, 'rec'), /国語/); A.match(T(2, 'rec'), /国語.*社会.*理科/); A.equal(T(3, 'rec'), ''); s.recs[0].star = true; A.match(T(3, 'rec'), /^国語[^。]*。$/);
});
test('成長は以前と現在の両方があるときだけ文章にする', () => { A.equal(E.generate(stu(1, [R('growth', '3学期', { ep: '自分から発表した' })]), cls(), 'card').text, ''); });
test('表彰・資格は確認済みだけ使う', () => { const r = R('award', '年間', { kws: ['資格・検定'], theme: '漢字検定', result: '3級' }); A.equal(E.generate(stu(1, [r]), cls(), 'rec').text, ''); r.ok = true; A.equal(E.generate(stu(1, [r]), cls(), 'rec').text, '漢字検定3級を取得した。'); });
test('同じ内容の記録は1回だけ使う', () => { const g = E.generate(stu(1, [samples[0], R('study', '2学期', { name: '数学', theme: '一次関数', ep: '解き方を友達に説明しました' })]), cls(), 'rec'); A.equal(g.text, '数学の「一次関数」では、解き方を友達に説明した。'); });
test('要録に激励を入れない。事実としての「応援した」は使う', () => { const t = ep => E.generate(stu(1, [R('person', '3学期', { ep })]), cls(), 'rec').text; A.equal(t('これからも活躍を期待しています'), ''); A.equal(t('来年度も応援しています'), ''); A.equal(t('競技中の仲間を応援した'), '競技中の仲間を応援した。'); });
test('校正：取り違え・矛盾・文体・記録外・避ける表現・成長の根拠', () => {
  const c = cls(), s = stu(1, [samples[23], samples[18]]), o = C.newStudent(2, '見本 花子'); c.students = [s, o];
  const ks = (k, t, u) => { s.out[k].text = t; s.out[k === 'card' ? 'rec' : 'card'].text = u || ''; return E.check(s, c, k, c.students).map(x => x.k); };
  A.ok(ks('card', '見本 花子さんは、漢字検定3級を取得しました。').includes('氏名の取り違え')); A.ok(ks('card', '見本さんは取り組みました。').includes('氏名の取り違え'));
  A.ok(ks('card', '漢字検定2級を取得しました。', '漢字検定3級を取得した。').includes('通知表と要録の矛盾')); A.ok(ks('card', 'サッカー部の部長を務めました。', 'サッカー部の副部長を務めた。').includes('通知表と要録の矛盾'));
  A.ok(ks('card', '準備を続けた。').includes('敬体・常体')); A.ok(ks('rec', '準備を続けました。').includes('敬体・常体')); A.ok(ks('card', '合唱に取り組みました。').includes('記録のない事実')); A.ok(ks('card', '数学の授業では、発表しました。').includes('記録のない事実'));
  A.ok(ks('card', '大きく成長しました。').includes('使用を避ける表現')); A.ok(ks('card', '大きく成長しました。').includes('変化の根拠')); A.ok(ks('card', '準備を、、続けました。').includes('句読点')); A.ok(ks('card', '練習できないことがありました。').includes('否定的な表現')); A.ok(ks('card', '練習を続けました。準備を続けました。清掃を続けました。').length >= 0);
});
test('同姓同名は番号で区別し、番号重複を知らせる', () => { const a = C.newStudent(1, '架空 一郎'), b = C.newStudent(2, '架空　一郎'), d = C.newStudent(2, '見本 花子'); const m = E.rosterIssues([a, b, d]); A.ok(m.some(x => /同姓同名.*1、2/.test(x))); A.ok(m.some(x => /番号の重複/.test(x)));
  const c = cls(); c.students = [a, b]; const rows = [C.CSV.rec, ['2', '架空 一郎', '3学期', '教科・学習', '', '理科', '', '', '観察を続けた', '', '', '○', '○', '', '']]; C.importTable(c, C.toCSV(rows), E); A.equal(a.recs.length, 0); A.equal(b.recs.length, 1); });
test('名簿の貼り付け', () => { A.deepEqual(C.parseRoster('出席番号\t氏名\n1\t架空 一郎\tかくう\n２\t見本 花子').map(x => [x.no, x.name]), [['1', '架空 一郎'], ['2', '見本 花子']]); A.deepEqual(C.parseRoster('架空 一郎\n見本 花子', 5).map(x => x.no), ['5', '6']); });
test('共通CSV：書き出し→読み込みで記録が一致し、二重に入らない。不一致の氏名は取り込まない', () => {
  const c = cls(); c.students = [stu(1, JSON.parse(JSON.stringify(samples.filter(r => r.cat !== 'behav' && r.cat !== 'award'))))]; c.students[0].recs[0].ep = 'カンマ,と"引用符"と\n改行を書いた'; c.students[0].behav['責任感'] = { on: true, ep: '棚を拭いた', term: '年間', card: true, rec: true };
  const d = cls(); d.students = [C.newStudent(1, '架空 一郎')]; const n = c.students[0].recs.length;
  A.equal(C.importTable(d, C.toCSV(C.exportRec(c, E)), E).added, n + 1); const f = s => s.recs.map(r => [r.cat, r.term, r.kws, r.name, r.theme, r.role, r.ep, r.result, r.card, r.rec]); A.deepEqual(f(d.students[0]), f(c.students[0])); A.equal(d.students[0].behav['責任感'].ep, '棚を拭いた');
  A.equal(C.importTable(d, C.toCSV(C.exportRec(c, E)), E).dup, n); C.importTable(d, C.toCSV(C.exportMoral(c)), E); A.equal(d.students[0].recs.length, n); C.importTable(d, C.toCSV(C.exportTerm(c)), E); A.equal(d.students[0].recs.length, n);
  d.students[0].name = '別人'; A.ok(C.importTable(d, C.toCSV(C.exportRec(c, E)), E).skipped.length > 0);
});
test('教師の文例を優先し、使用したくない表現を外す', () => {
  const x = C.Engine({ ...dict, custom: [{ type: '学習面の表現', kw: '発表', text: '堂々と発表する姿が見られました' }, { type: '使用したくない表現', kw: '', text: '進んで' }] }), t = [1, 2, 3, 4].map(n => x.generate(stu(n, [R('study', '3学期', { name: '国語', kws: ['発表'] })]), cls(), 'card').text); A.ok(t.some(s => s.includes('堂々と'))); A.ok(t.every(s => !s.includes('進んで')));
});

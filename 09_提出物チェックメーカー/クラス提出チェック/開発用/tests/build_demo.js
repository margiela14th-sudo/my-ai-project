// 体験版.html・貼り付け用コード.txt・設置ガイド.html を作る：index.html に Code.gs（本物）と、端末内だけの模擬スプレッドシートを組み込む
const fs = require('fs'), path = require('path'), D = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(D, f), 'utf8');
const mock = `<div id="demo" style="background:#fff2cc;padding:8px 16px;display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center;font-size:15px"><b>体験版（架空の名簿・この端末の中だけに保存）</b><a href="#student">子どもの画面</a><a href="#teacher">先生の画面（パスコード 1234）</a><button id="demoReset">はじめにもどす</button></div>
<script>
window.google = (() => {
  const K = 'teishutsu-check-demo'; let mem = null, off = 0;
  const load = () => { try { return JSON.parse(localStorage.getItem(K)) || mem; } catch { return mem; } };
  const save = b => { mem = b; try { localStorage.setItem(K, JSON.stringify(b)); } catch {} };
  let B = null;
  const max = n => (B._max || {})[n] || 1000;
  const sheet = n => ({ getMaxRows: () => max(n), insertRowsAfter(a, k) { (B._max = B._max || {})[n] = max(n) + k; },
    getRange(r, c, h = 1, w = 1) { const g = B[n], R = { getDisplayValues: () => { if (r + h - 1 > max(n)) throw new Error('範囲外です'); return Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => (g[r - 1 + i] || [])[c - 1 + j] || '')); }, setNumberFormat: () => R,
      setValues(v) { if (r + h - 1 > max(n)) throw new Error('範囲外です'); if (v.length !== h || v.some(x => x.length !== w)) throw new Error('範囲の大きさがちがいます'); v.forEach((x, i) => x.forEach((y, j) => { while (g.length < r + i) g.push([]); g[r - 1 + i][c - 1 + j] = String(y); })); return R; },
      clearContent() { for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (g[r - 1 + i]) g[r - 1 + i][c - 1 + j] = ''; return R; } }; return R; },
    getLastRow() { let k = 0; B[n].forEach((x, i) => { if (x.some(Boolean)) k = i + 1; }); return k; }, setFrozenRows() {},
    getDataRange() { const h = this.getLastRow(), w = Math.max(1, ...B[n].map(x => x.length)); return { getDisplayValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => B[n][i][j] || '')) }; } });
  const SpreadsheetApp = { flush() {}, getActiveSpreadsheet: () => ({ getSheetByName: n => B[n] ? sheet(n) : null, insertSheet: n => { B[n] = []; return sheet(n); } }) };
  const Session = { getActiveUser: () => ({ getEmail: () => '' }) }, LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, HtmlService = {};
  const ScriptApp = { getService: () => ({ getUrl: () => '' }) };
  const Utilities = { sleep() {}, formatDate(d, tz, f) { const p = {}; new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(+d - off * 864e5)).forEach(x => p[x.type] = x.value); return f.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute); } };
  const api = (() => {
/*CODE*/
    return { setup, studentInfo, studentOpen, studentSend, teacherDay, teacherMark, teacherItems, teacherLeft, teacherSum, teacherConfig, teacherSave, back_, today_ };
  })();
  function seed() {
    B = {}; api.setup(); B['設定'][1][1] = '1234';
    const n = '青木 さくら,池上 はると,遠藤 ゆい,小野 そうた,木下 ひなた,斉藤 みお,清水 れん,竹内 あおい,中川 りく,橋本 めい,福田 いつき,村上 こはる,山口 みなと,和田 ゆうと,秋山 ひまり,上野 そら,岡本 りこ,川口 はるき,小林 つむぎ,佐々木 あき'.split(',');
    const it = ['計算ドリル', '漢字ノート', '音読カード'];
    api.teacherSave('1234', { className: '4年1組（見本）', items: it, students: n.map((x, i) => ({ no: i + 1, name: x })) });
    for (off = 2; off >= 0; off--) {
      const d = api.today_(); if (off || [0, 6].includes(new Date(d + 'T00:00Z').getUTCDay())) api.teacherItems('1234', d, it);
      n.forEach((_, i) => { if (!off && [4, 8, 15].includes(i)) return; api.studentSend(String(i + 1), '', it.map((x, j) => ({ date: d, item: x, done: (i * 5 + j * 3 + off) % 11 !== 0 }))); });
      if (off) api.teacherMark('1234', n.flatMap((_, i) => it.map((x, j) => ({ date: d, no: String(i + 1), item: x, t: (i * 5 + j * 3 + off) % 11 === 0 ? (off === 1 ? 'ng' : 'ok') : 'ok' }))));
    }
    off = 0; save(B);
  }
  document.getElementById('demoReset').onclick = () => { seed(); location.reload(); };
  addEventListener('hashchange', () => location.reload());
  const runner = (ok, ng) => new Proxy({}, { get: (_, k) => k === 'withSuccessHandler' ? f => runner(f, ng) : k === 'withFailureHandler' ? f => runner(ok, f) : (...a) => setTimeout(() => { let r; try { if (window.__fail > 0) { window.__fail--; throw new Error('通信エラー'); } B = load(); if (!B) seed(); r = JSON.parse(JSON.stringify(api[k](...JSON.parse(JSON.stringify(a))))); save(B); } catch (e) { return ng(e); } ok(r); }, 60) });
  return { script: { run: runner(() => {}, () => {}), url: { getLocation: f => f({ parameter: { view: location.hash === '#teacher' ? 'teacher' : '' } }) } } };
})();
</script>
`;
const at = '<div id="S" hidden>', src = rd('index.html');
if (src.split(at).length !== 2) throw new Error('差し込み位置がありません');
fs.writeFileSync(path.join(D, '..', '体験版.html'), src.replace(at, () => mock.replace('/*CODE*/', () => rd('Code.gs')) + at).replace('<title>クラス提出チェック', '<title>【体験版】クラス提出チェック'));

// 貼り付け用コード（画面も入れて1ファイル）と、設置ガイドを作る
const code = rd('Code.gs') + '\n/* ここから下は画面のデータです。さわらないでください。 */\nfunction PAGE_() {\n  return [\n' + src.trimEnd().split('\n').map(x => JSON.stringify(x)).join(',\n') + "\n  ].join('\\n');\n}\n";
fs.writeFileSync(path.join(D, '..', '貼り付け用コード.txt'), code);
const esc = x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
fs.writeFileSync(path.join(D, '..', '設置ガイド.html'), rd('guide.html').replace('{{CODE}}', () => esc(code)));

/* 画面。データは端末内（localStorage）だけに保存する。 */
(function () {
'use strict';
const K = Core, KEY = 'shoken-dx-v1', $ = s => document.querySelector(s);
const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BASE = JSON.parse($('#dict').textContent), clone = o => JSON.parse(JSON.stringify(o));
const CUSTOM = ['よく使う書き出し', 'よく使う文末', '学習面の表現', '生活面の表現', '特別活動の表現', '指導要録の表現', '使用したくない表現'];
let S, E, ui = { view: 'home', w: { i: 0 }, cat: 'study', pane: 'in', list: 'card', filter: '', dcat: K.C.study }, saveBad = false, timer = 0, mySave = '';

/* ---------- 保存 ---------- */
const fresh = () => { const c = K.defaultClass({ name: '1年1組' }); return { v: 1, classes: [c], cur: c.id, stu: '', dict: null, custom: [], labels: {}, guide: true }; };
function banner(m) { const b = $('#banner'); b.textContent = m || ''; b.classList.toggle('on', !!m); }
function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { S = fresh(); saveBad = true; banner('このブラウザでは自動保存が使えません。作業後に必ず「設定・バックアップ」からJSONを保存してください。'); return; }
  if (!raw) { S = fresh(); return; }
  try { S = sane(JSON.parse(raw)); mySave = raw; } catch (e) {
    try { localStorage.setItem(KEY + '-broken-' + Date.now(), raw); } catch (_) {}
    S = fresh(); banner('保存データを読み込めませんでした。元のデータは別名で残しています。バックアップJSONから復元してください。');
  }
}
// 復元データの形を整える（足りない項目を補い、想定外の値を捨てる）
function sane(d) {
  if (!d || d.v !== 1 || !Array.isArray(d.classes) || !d.classes.length) throw new Error('形式が違います');
  const str = x => typeof x === 'string' ? x : x == null ? '' : String(x);
  d.classes = d.classes.map(c => {
    const b = K.defaultClass(); const n = Object.assign(b, c, { set: Object.assign(b.set, c.set || {}) }); n.name = str(n.name); n.id = str(n.id) || K.uid();
    n.school = n.school === '小' ? '小' : '中'; n.students = (Array.isArray(c.students) ? c.students : []).map(s => {
      const t = K.newStudent(s.no, str(s.name), str(s.kana)); t.id = str(s.id) || t.id; t.memo = str(s.memo); Object.keys(t.terms).forEach(k => t.terms[k] = str((s.terms || {})[k]));
      t.recs = (Array.isArray(s.recs) ? s.recs : []).filter(r => r && K.CATS.includes(r.cat)).map(r => { const q = K.newRec(r.cat); ['id', 'name', 'theme', 'role', 'ep', 'result', 'date'].forEach(k => q[k] = str(r[k]) || q[k]); q.term = K.TERMS.includes(r.term) ? r.term : '3学期'; q.kws = Array.isArray(r.kws) ? r.kws.map(str) : []; ['card', 'rec', 'star', 'ok'].forEach(k => { if (k in r) q[k] = !!r[k]; }); if (typeof r.w === 'string') q.w = r.w; if (r.mix) q.mix = true; return q; });
      Object.entries(s.behav || {}).forEach(([k, v]) => { if (v) t.behav[k] = { on: !!v.on, ep: str(v.ep), term: K.TERMS.includes(v.term) ? v.term : '年間', card: v.card !== false, rec: v.rec !== false, star: !!v.star }; });
      K.OUTS.forEach(k => { const o = (s.out || {})[k]; if (o) t.out[k] = { text: str(o.text), status: ['未作成', '下書き', '確認済み'].includes(o.status) ? o.status : '下書き', edited: !!o.edited, src: Array.isArray(o.src) ? o.src.map(str) : [], hash: str(o.hash), prev: o.prev == null ? null : str(o.prev) }; });
      return t;
    }); return n;
  });
  if (!d.classes.some(c => c.id === d.cur)) d.cur = d.classes[0].id;
  d.custom = (Array.isArray(d.custom) ? d.custom : []).filter(x => x && x.text).map(x => ({ id: str(x.id) || K.uid(), type: CUSTOM.includes(x.type) ? x.type : CUSTOM[2], kw: str(x.kw), text: str(x.text) }));
  d.labels = d.labels && typeof d.labels === 'object' ? d.labels : {}; d.dict = saneDict(d.dict); d.stu = str(d.stu); return d;
}
function saneDict(a) {
  if (!Array.isArray(a)) return null; const L = x => (Array.isArray(x) ? x : []).map(String).filter(Boolean);
  const r = a.filter(e => e && K.NAME2CAT[e.cat] && e.kw).map(e => ({ cat: e.cat, kw: String(e.kw), s: ['小', '中'].includes(e.s) ? e.s : '共通', c: L(e.c), r: L(e.r), need: String(e.need || ''), avoid: L(e.avoid), ep: !!e.ep }));
  return r.length ? r : null;
}
function save(now) {
  clearTimeout(timer); $('#save').textContent = '保存中…';
  const f = () => { try { const j = JSON.stringify(S); localStorage.setItem(KEY, j); if (localStorage.getItem(KEY) !== j) throw new Error('verify'); mySave = j; if (saveBad) { saveBad = false; banner(''); } $('#save').textContent = '自動保存 ' + new Date().toTimeString().slice(0, 5); }
    catch (e) { saveBad = true; $('#save').textContent = '保存できていません'; banner('自動保存に失敗しました。このまま閉じると入力が失われます。「設定・バックアップ」からJSONを保存し、不要な学級を削除してください。'); } };
  if (now) f(); else timer = setTimeout(f, 350);
}
const rebuild = () => { E = K.Engine(Object.assign({}, BASE, { entries: S.dict || BASE.entries, custom: S.custom })); };
const cls = () => S.classes.find(c => c.id === S.cur) || S.classes[0];
const stu = () => { const c = cls(); return c.students.find(s => s.id === S.stu) || c.students[0]; };
const lab = k => S.labels[k] || K.C[k], outLab = k => S.labels['o_' + k] || K.OUT_LABEL[k];
let tt; const toast = m => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(tt); tt = setTimeout(() => t.style.display = 'none', 3800); };
const opt = (a, v) => a.map(x => { const [i, l] = Array.isArray(x) ? x : [x, x]; return `<option value="${h(i)}"${String(i) === String(v) ? ' selected' : ''}>${h(l)}</option>`; }).join('');
const stT = s => `<span class="st ${s}">${s}</span>`;
const subj = c => [...(c.type === '特別支援学級' ? K.SUBJECTS.支 : []), ...K.SUBJECTS[c.school]];

/* ---------- 画面 ---------- */
function draw() {
  const c = cls(); $('#cls').innerHTML = opt(S.classes.map(x => [x.id, x.name || '（名称なし）']), c.id);
  document.querySelectorAll('nav button').forEach(b => b.dataset.v === ui.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  document.body.classList.toggle('simple', ['home', 'pick', 'wiz', 'out'].includes(ui.view)); $('#clsw').hidden = document.body.classList.contains('simple') && S.classes.length < 2;
  $('main').innerHTML = { home: vHome, pick: vPick, wiz: vWiz, out: vOutW, roster: vRoster, work: vWork, all: vAll, set: vSet }[ui.view](c);
}
function vRoster(c) {
  const iss = E.rosterIssues(c.students);
  return `${S.guide ? `<div class="box"><h2>使い方は3ステップ</h2><ol style="margin:4px 0"><li>名簿を貼り付ける（この画面）</li><li>「入力・作成」で、キーワードと具体的な姿を入力する</li><li>通知表所見と指導要録を同時に作り、確かめてから出力する</li></ol>
  <p class="n">入力した内容は、この端末のブラウザの中だけに保存されます。外部へは送信しません。学校の個人情報管理規程に従って使ってください。</p><div class="row"><button data-a="demo">架空のデータで試す</button><button data-a="guide">この案内を閉じる</button></div></div>` : ''}
  <div class="box"><h2>学級の設定</h2><div class="grid">
  <label class="f">学級名<input type="text" data-c="name" value="${h(c.name)}"></label>
  <label class="f">年度<input type="text" data-c="year" value="${h(c.year)}" placeholder="例：令和8年度"></label>
  <label class="f">校種<select data-c="school">${opt([['小', '小学校'], ['中', '中学校']], c.school)}</select></label>
  <label class="f">学年<select data-c="grade">${opt(Array.from({ length: c.school === '小' ? 6 : 3 }, (_, i) => [i + 1, i + 1 + '年']), c.grade)}</select></label>
  <label class="f">学級の種類<select data-c="type">${opt(['通常学級', '特別支援学級'], c.type)}</select></label></div>
  <div class="row" style="margin-top:10px"><button data-a="addcls">学級を追加</button><button data-a="delcls" class="d">この学級を削除</button></div></div>
  <div class="box"><h2>STEP1　名簿登録</h2><p class="n">Excelの「出席番号・氏名（・ふりがな）」の列をコピーして貼り付けます。氏名だけでも登録できます（番号は順に付きます）。姓と名の間に空白を入れると、氏名の取り違えを見つけやすくなります。</p>
  <textarea id="paste" rows="5" placeholder="1&#9;架空 一郎&#10;2&#9;見本 花子"></textarea><div class="row" style="margin-top:8px"><button class="p" data-a="roster">名簿に登録する</button><button data-a="addstu">1人追加</button></div></div>
  <div class="box"><h2>名簿（${c.students.length}人）</h2>${iss.map(x => `<p class="n warn">${h(x)}</p>`).join('')}
  ${c.students.length ? `<div class="tw"><table><thead><tr><th>番号</th><th>氏名</th><th>ふりがな</th><th>メモ</th><th></th></tr></thead><tbody>${c.students.map(s => `<tr><td style="width:80px"><input type="text" inputmode="numeric" aria-label="出席番号" data-sid="${h(s.id)}" data-k="no" value="${h(s.no)}"></td><td style="min-width:150px"><input type="text" aria-label="氏名" data-sid="${h(s.id)}" data-k="name" value="${h(s.name)}"></td><td style="min-width:130px"><input type="text" aria-label="ふりがな" data-sid="${h(s.id)}" data-k="kana" value="${h(s.kana)}"></td><td style="min-width:130px"><input type="text" aria-label="メモ" data-sid="${h(s.id)}" data-k="memo" value="${h(s.memo)}"></td><td style="white-space:nowrap"><button class="s" data-a="open" data-id="${h(s.id)}">入力へ</button> <button class="s d" data-a="delstu" data-id="${h(s.id)}">削除</button></td></tr>`).join('')}</tbody></table></div>` : '<p>まだ登録がありません。</p>'}</div>`;
}
const stuSt = s => { const a = [s.out.card.status, s.out.rec.status]; return a.every(x => x === '確認済み') ? '確認済み' : a.every(x => x === '未作成') ? '未作成' : '下書き'; };
function vWork(c) {
  const s = stu(); if (!s) return `<div class="box"><h2>名簿がありません</h2><p>先に名簿を登録してください。</p><button class="p" data-v="roster">名簿登録へ</button></div>`;
  S.stu = s.id; const i = c.students.indexOf(s), cats = K.CATS.filter(k => k !== 'sped' || c.type === '特別支援学級' || s.recs.some(r => r.cat === 'sped'));
  if (!cats.includes(ui.cat)) ui.cat = 'study';
  return `<div class="row" style="margin-bottom:10px"><button data-a="go" data-d="-1"${i ? '' : ' disabled'}>前の人</button><select id="stu" aria-label="児童生徒" style="width:auto;max-width:260px">${opt(c.students.map(x => [x.id, `${x.no}　${x.name}`]), s.id)}</select><button data-a="go" data-d="1"${i < c.students.length - 1 ? '' : ' disabled'}>次の人</button><button class="p" data-a="both">通知表と指導要録を同時に作成</button></div>
  <div class="mob"><button data-a="pane" data-p="in" aria-pressed="${ui.pane === 'in'}">入力</button><button data-a="pane" data-p="out" aria-pressed="${ui.pane === 'out'}">所見</button></div>
  <div class="work m-${ui.pane}"><div class="box list" id="slist">${sList(c, s)}</div>
  <div class="pane-in"><div class="box"><h2>${h(s.no)}番　${h(s.name)}</h2>
  <div class="tabs">${cats.map(k => { const n = k === 'behav' ? Object.values(s.behav).filter(b => b.on).length : s.recs.filter(r => r.cat === k && K.recFilled(r)).length; return `<button data-a="cat" data-k="${k}" aria-pressed="${ui.cat === k}">${h(lab(k))}${n ? '（' + n + '）' : ''}</button>`; }).join('')}</div><div id="cat">${vCat(c, s)}</div></div>
  <div class="box"><details${ui.terms ? ' open' : ''} data-d="terms"><summary>1・2・3学期の所見・記録から取り込む</summary><p class="n">過去の所見を貼り付けると、文ごとに分けて表示します。使う文と分類は先生が選びます。自動では使いません。</p>
  ${['1学期', '2学期', '3学期'].map(t => `<h3>${t}の所見・記録</h3><textarea rows="3" data-term="${t}" aria-label="${t}の所見・記録">${h(s.terms[t])}</textarea><div class="row"><button class="s" data-a="picksel" data-t="${t}">選択した部分を取り込む</button></div><div id="sent-${t}">${vSent(s, t)}</div>`).join('')}</details></div></div>
  <div class="pane-out" id="outs">${vOuts(c, s)}</div></div>`;
}
const sList = (c, s) => c.students.map(x => `<button data-a="open" data-id="${h(x.id)}" aria-current="${x === s}"><span>${h(x.no)}</span><span>${h(x.name)}</span>${stT(stuSt(x))}</button>`).join('');
const guess = t => /道徳/.test(t) ? 'moral' : /総合的な学習/.test(t) ? 'sogo' : /(部で|部の|大会)/.test(t) ? 'club' : /(委員|係|行事|文化祭|体育祭|運動会|合唱)/.test(t) ? 'tokkatsu' : /(授業|学習)/.test(t) ? 'study' : 'person';
function vSent(s, t) { return K.splitS(s.terms[t]).map((x, i) => { const u = x.replace(/。$/, ''), done = s.recs.some(r => r.term === t && r.ep.includes(u)); return `<div class="sent"><span>${h(x)}</span><select aria-label="分類" data-sel="${i}">${opt(K.CATS.filter(k => !['behav', 'growth', 'award'].includes(k)).map(k => [k, lab(k)]), guess(x))}</select><button class="s" data-a="pick" data-t="${t}" data-i="${i}"${done ? ' disabled' : ''}>${done ? '取込済み' : '取り込む'}</button></div>`; }).join(''); }
const FIELD = {
  study: { name: ['教科名', ''], theme: ['単元名（任意）', '例：一次関数'], ep: '例：解き方を友達に説明した' },
  person: { ep: '例：困っている友達に声を掛け、一緒に片付けをした' },
  tokkatsu: { name: ['活動名（任意）', '例：図書委員会'], theme: ['内容（任意）', '例：学級目標づくり'], role: ['役割（任意）', '例：委員長'], ep: '例：話合いの進行を担当した' },
  club: { name: ['部活動・活動名', '例：サッカー部'], role: ['役職（任意）', '例：副部長'], theme: ['大会名（任意）', '例：市新人大会'], result: ['大会結果（任意）', '例：第3位'], ep: '例：練習の準備を続けた' },
  award: { theme: ['表彰名・大会名・検定名', '例：漢字検定'], result: ['結果・級・段位', '例：3級／優秀賞'], date: ['取得日（任意・要録に記載）', '例：令和8年10月'], ep: '補足があれば入力' },
  sogo: { theme: ['学習テーマ', '例：地域の防災'], ep: '例：避難所の場所を調べ、地図にまとめた' },
  moral: { theme: ['学習した主題', '例：友情、信頼'], ep: '例：相手の立場に立つことの難しさについて考えを書いた' },
  career: { name: ['場所・活動名（任意）', '例：保育園'], theme: ['内容・支援（任意）', '例：手順を示したカード'], ep: '例：園児に絵本を読み聞かせた' },
  sped: { theme: ['目標・支援方法・活動内容', '例：手順カードの提示'], name: ['交流先など（任意）', ''], ep: '例：一人で身支度を終えた' },
  growth: { name: ['以前の時期', '1学期'], theme: ['以前の姿', '例：発表をためらっていた'], ep: '現在の姿　例：自分から手を挙げて発表した' },
  result: { ep: '例：1年間、花の水やりを続けた' }
};
const HINT = {
  study: '教科を選び、キーワードを押します。具体的な姿を入力すると、キーワードより優先して文章に使います。', person: '性格ではなく、見た行動を書くと伝わる文章になります。', tokkatsu: '役割や担当した仕事を書きます。',
  club: '大会名と結果は、記録で確かめたものだけを入力します。', award: '賞状や合格証で確かめたら「事実を確認済み」にチェックします。チェックがない記録は使いません。', sogo: '「総合的な学習」の欄に使います。要録の総合所見にも使えます。',
  moral: '通知表所見や総合所見には入れず、道徳の欄だけに使います。数値評価や他の子との比較は書きません。', career: '必要に応じて入力します。支援・配慮は、初期設定では要録だけに使います。', sped: '様式は学校・自治体で異なります。必要な項目だけ使ってください。',
  growth: '以前の姿と現在の姿の両方がそろったときだけ、変化を文章にします。', result: '年間を通して確かめた活動を、1つの記録に1つずつ書きます。'
};
function vCat(c, s) {
  const k = ui.cat;
  if (k === 'behav') return `${s.recs.filter(r => r.cat === 'behav').map(r => `<div class="sent" data-rec="${h(r.id)}"><span>${r.term}：○ ${h(r.kws.join('・'))}${r.ep ? '（' + h(r.ep) + '）' : ''}</span><span data-pv hidden></span><button class="s d" data-a="delrec">削除</button></div>`).join('')}<p class="n">○を付けた項目を文章の候補にします。具体的な場面を書くと、その内容を優先して使います。○のない項目について、否定的な文は作りません。</p>${E.behavItems().map(e => { const b = s.behav[e.kw] || {}; return `<div class="beh"><button data-a="maru" data-k="${h(e.kw)}" aria-pressed="${!!b.on}">${b.on ? '○' : '　'} ${h(e.kw)}</button><div${b.on ? '' : ' hidden'}><input type="text" data-b="${h(e.kw)}" value="${h(b.ep)}" placeholder="具体的な場面（任意）　例：清掃の時間に、棚の裏まで拭いた" aria-label="${h(e.kw)}の具体的な場面"><div class="row n"><select data-bt="${h(e.kw)}" style="width:auto;min-height:32px;padding:2px 6px" aria-label="時期">${opt(K.TERMS, b.term || '年間')}</select>${chk('bk', e.kw, 'card', b.card !== false, '通知表')}${chk('bk', e.kw, 'rec', b.rec !== false, '指導要録')}${chk('bk', e.kw, 'star', b.star, '重要')}</div></div></div>`; }).join('')}`;
  let L = s.recs.filter(r => r.cat === k); if (!L.length) { const r = K.newRec(k, ['award', 'club', 'tokkatsu', 'result', 'sogo', 'moral', 'career', 'sped'].includes(k) ? '年間' : '3学期'); s.recs.push(r); L = [r]; }
  const low = k === 'sogo' && c.school === '小' && c.grade < 3 ? '<p class="n warn">総合的な学習の時間は、小学校では第3学年からです。</p>' : '';
  return `<p class="n">${HINT[k]}</p>${low}${L.map(r => vRec(c, r)).join('')}<button data-a="addrec">${h(lab(k))}の記録を追加</button>`;
}
const chk = (t, id, f, on, l) => `<label><input type="checkbox" data-${t}="${h(id)}" data-k="${f}"${on ? ' checked' : ''}> ${l}</label>`;
function vRec(c, r) {
  const F = FIELD[r.cat], kws = E.kwList(r.cat, c.school), fl = ['name', 'theme', 'role', 'result', 'date'].filter(x => F[x]), order = r.cat === 'club' ? ['name', 'role', 'theme', 'result'] : fl;
  return `<div class="rec" data-rec="${h(r.id)}">
  ${r.cat === 'study' ? `<div class="kw">${subj(c).map(x => `<button data-a="subj" data-n="${h(x)}" aria-pressed="${r.name === x}">${h(x)}</button>`).join('')}</div>` : ''}
  ${kws.length ? `<div class="kw">${kws.map(e => `<button data-a="kw" data-n="${h(e.kw)}" title="使う条件：${h(e.need)}" aria-pressed="${r.kws.includes(e.kw)}">${h(e.kw)}</button>`).join('')}</div>` : ''}
  <div class="grid">${order.map(x => `<label class="f">${F[x][0]}<input type="text" data-r="${x}" value="${h(r[x])}" placeholder="${h(F[x][1])}"></label>`).join('')}
  <label class="f">時期<select data-r="term">${opt(K.TERMS, r.term)}</select></label>
  <label class="f wide">${r.cat === 'growth' ? '現在の姿' : '具体的なエピソード（1文ずつ。「～した」で終える）'}<textarea rows="2" data-r="ep" placeholder="${h(F.ep)}">${h(r.ep)}</textarea></label></div>
  <div class="row" style="margin-top:8px">${r.cat === 'moral' ? '' : r.cat === 'sogo' ? chk('rk', r.id, 'card', r.card, '通知表所見にも使う') + chk('rk', r.id, 'rec', r.rec, '要録の総合所見にも使う') : chk('rk', r.id, 'card', r.card, '通知表') + chk('rk', r.id, 'rec', r.rec, '指導要録')}${r.cat === 'moral' ? '' : chk('rk', r.id, 'star', r.star, '重要（優先して使う）')}${r.cat === 'award' ? chk('rk', r.id, 'ok', r.ok, '事実を確認済み') : ''}<button class="s d" data-a="delrec">削除</button></div>
  <div class="pv" data-pv>${pv(c, r)}</div></div>`;
}
function pv(c, r) {
  if (!K.recFilled(r)) return '<span class="n">入力すると、ここに文章の例が出ます。</span>';
  const t = K.defaultClass({ school: c.school, set: Object.assign({}, c.set, { cardMode: 3, recMode: 2, cardLimit: 9999, recLimit: 9999, moralLimit: 9999, sogoLimit: 9999, recStyle: '文章', opener: '', closer: '' }) }), x = K.newStudent(stu().no, ''); x.recs = [Object.assign({}, r, { card: true, rec: true })];
  const m = r.cat === 'moral' ? ['moralC', 'moralR'] : r.cat === 'sogo' ? ['sogoC', 'sogoR'] : ['card', 'rec'], a = E.generate(x, t, m[0]), b = E.generate(x, t, m[1]);
  const w = [...new Set([...a.issues, ...b.issues].map(i => i.msg))].map(i => i === '文末を述語に' ? 'エピソードの文末を「～した」「～していた」の形にしてください。' : i === '以前の姿の文末を述語に' ? '以前の姿の文末を「～していた」の形にしてください。' : i + '。');
  return `<b>通知表</b>　${h(a.text) || '—'}<br><b>要録</b>　${h(b.text) || '—'}${w.map(i => `<br><span class="warn">${h(i)}</span>`).join('')}`;
}
function vOut(c, s, k) {
  const o = s.out[k], n = K.count(o.text), lim = +(k.startsWith('moral') ? c.set.moralLimit : k.startsWith('sogo') ? c.set.sogoLimit : c.set[(k === 'rec' ? 'rec' : 'card') + 'Limit']), lock = o.status === '確認済み';
  return `<section class="out ${K.isRecOut(k) ? 'rec-o' : 'card-o'}" data-out="${k}"><div class="row"><h2 style="margin:0;flex:1">${h(outLab(k))}</h2><span class="cnt${n > lim ? ' over' : ''}">${n}／${lim}字</span>${stT(o.status)}</div>
  <textarea data-t="${k}" aria-label="${h(outLab(k))}" placeholder="「同時に作成」を押すか、下の文案から選びます。直接入力もできます。"${lock ? ' readonly' : ''}>${h(o.text)}</textarea>
  <div class="row" style="margin-top:6px">${lock ? `<button class="s" data-a="unlock">確認を解除して直す</button>` : `<button class="s p" data-a="confirm"${o.text ? '' : ' disabled'}>確認済みにする</button>`}<button class="s" data-a="copy"${o.text ? '' : ' disabled'}>コピー</button>${o.prev != null && !lock ? '<button class="s" data-a="undo">1つ前の文章に戻す</button>' : ''}</div>
  <div data-chk>${vChk(c, s, k)}</div><div data-cand>${vCand(c, s, k)}</div></section>`;
}
const vChk = (c, s, k) => { if (!s.out[k].text) return ''; const L = E.check(s, c, k, c.students); return L.length ? `<ul class="chk">${L.map(x => `<li class="${x.lv}">${h(x.k)}：${h(x.m)}</li>`).join('')}</ul>` : '<p class="n ok">自動確認で気になる点はありません。事実と合っているかは、先生が確かめてください。</p>'; };
function vCand(c, s, k) {
  const g = [0, 1, 2].map(v => ({ v, ...E.generate(s, c, k, v) })).filter((x, i, a) => x.text && a.findIndex(y => y.text === x.text) === i);
  const iss = E.generate(s, c, k, 0).issues, lock = s.out[k].status === '確認済み';
  if (!g.length) return `<p class="n">使える記録がありません。${iss.length ? h(iss.map(i => i.label + '…' + i.msg).join('／')) : k === 'rec' && c.set.recMode === 3 ? '「重要」を付けた記録だけを使う設定です。' : '入力した記録の時期と、作成の条件を確かめてください。'}</p>`;
  return `<details${ui['cd_' + k] === false ? '' : ' open'} data-d="cd_${k}"><summary>文案（${g.length}案・入力に合わせて変わります）</summary>${g.map(x => `<div class="cand">${h(x.text)}\n<div class="row"><button class="s" data-a="use" data-n="${x.v}"${lock ? ' disabled' : ''}>この案を使う</button><span class="cnt${x.over ? ' over' : ''}">${x.n}字${x.over ? '（字数を超えています）' : ''}</span></div></div>`).join('')}
  <p class="n">使った記録：${h(g[0].used.join('、'))}${g[0].dropped.length ? `<br>字数に入らなかった記録：${h(g[0].dropped.join('、'))}` : ''}${g[0].dup.length ? `<br>似ているため省いた記録：${h(g[0].dup.join('、'))}` : ''}${iss.length ? `<br><span class="warn">${h(iss.map(i => i.label + '…' + i.msg).join('／'))}</span>` : ''}</p></details>`;
}
const CM = [[1, '3学期中心'], [2, '3学期中心＋年間の成長'], [3, '年間総括型']], RM = [[1, '3学期の記録を中心に作成'], [2, '1・2・3学期の記録を統合'], [3, '「重要」を付けた事項のみ']];
function limitSel(k, v) { const std = [80, 100, 120, 150, 200, 250, 300]; return `<select data-lim="${k}">${opt([...std.map(x => [x, x + '字']), ['free', '自由設定']], std.includes(+v) ? v : 'free')}</select>${std.includes(+v) ? '' : `<input type="number" min="10" max="2000" data-set="${k}" value="${h(v)}" aria-label="自由設定の字数">`}`; }
function cond(c) {
  const s = c.set, op = [...BASE.openers, ...S.custom.filter(x => x.type === 'よく使う書き出し').map(x => x.text)];
  return `<div class="grid"><label class="f">通知表に使う記録<select data-set="cardMode">${opt(CM, s.cardMode)}</select></label><label class="f">通知表の字数${limitSel('cardLimit', s.cardLimit)}</label><label class="f">指導要録に使う記録<select data-set="recMode">${opt(RM, s.recMode)}</select></label><label class="f">指導要録の字数${limitSel('recLimit', s.recLimit)}</label><label class="f">指導要録の形式<select data-set="recStyle">${opt(['文章', '箇条書き'], s.recStyle)}</select></label><label class="f">道徳の字数${limitSel('moralLimit', s.moralLimit)}</label><label class="f">総合の字数${limitSel('sogoLimit', s.sogoLimit)}</label>
  <label class="f">通知表の書き出し<select data-set="opener">${opt([['', 'なし'], ...op], s.opener)}</select></label><label class="f">通知表の結び<select data-set="closer">${opt([['', 'なし'], ...BASE.closers], s.closer)}</select></label></div>
  <p class="row"><label><input type="checkbox" data-setc="recHead"${s.recHead ? ' checked' : ''}> 箇条書きに分類の見出しを付ける</label><label><input type="checkbox" data-setc="maruOnly"${s.maruOnly ? ' checked' : ''}> 具体的な場面のない○も文案に使う</label></p>
  <p class="n">「3学期」と「年間」の記録が、3学期中心の対象です。2学期までの記録は、年間総括型と要録の統合で使います。</p>`;
}
const vOuts = (c, s) => `<details class="box"${ui.cond ? ' open' : ''} data-d="cond"><summary>作成の条件（対象の学期・字数・形式）</summary>${cond(c)}</details><details${ui.trm ? ' open' : ''} data-d="trm"><summary>1学期・2学期の所見</summary>${vOut(c, s, 't1')}${vOut(c, s, 't2')}</details>${vOut(c, s, 'card')}${vOut(c, s, 'rec')}<details${ui.sub ? ' open' : ''} data-d="sub"><summary>道徳・総合的な学習の時間</summary>${['moralC', 'moralR', 'sogoC', 'sogoR'].map(k => vOut(c, s, k)).join('')}</details>`;

function vAll(c) {
  const k = ui.list, L = c.students.filter(s => !ui.filter || s.out[k].status === ui.filter), ct = { 未作成: 0, 下書き: 0, 確認済み: 0 }; c.students.forEach(s => ct[s.out[k].status]++);
  const sim = E.classCheck(c, k);
  return `<div class="box"><h2>STEP3　学級全体の作成・確認・出力</h2><div class="row"><button class="p" data-a="bulk">全員分の下書きを作成</button><label><input type="checkbox" id="redo"> 手直ししていない下書きは作り直す</label></div><p class="n">手直しした文章と「確認済み」の文章は上書きしません。確認済みにするのは、1人ずつ先生が行います。</p></div>
  <div class="box"><div class="tabs">${K.OUTS.map(x => `<button data-a="kind" data-k="${x}" aria-pressed="${x === k}">${h(outLab(x))}</button>`).join('')}</div>
  <div class="row"><span>未作成 ${ct.未作成}人　下書き ${ct.下書き}人　確認済み ${ct.確認済み}人</span><label>表示 <select id="filter" style="width:auto">${opt([['', '全員'], '未作成', '下書き', '確認済み'], ui.filter)}</select></label></div>
  <div class="row" style="margin:10px 0"><button data-a="cp3">番号・氏名・所見をコピー</button><button data-a="cp1">所見の列だけコピー</button><button data-a="csv">CSV</button><button data-a="xlsx">Excel（全種類）</button><button data-a="print">印刷・PDF</button><button data-a="printp">個人別記録の印刷</button></div>
  <p class="n">校務支援システムへは、コピーした内容を貼り付けて転記します（直接の連携機能はありません）。</p>
  ${sim.length ? `<details open><summary class="warn">文章がよく似ている組合せ（${sim.length}組）</summary><p class="n">${sim.slice(0, 40).map(([a, b, d]) => `${h(a.no)}番 ${h(a.name)} と ${h(b.no)}番 ${h(b.name)}（${Math.round(d * 100)}%）`).join('<br>')}${sim.length > 40 ? '<br>ほか' + (sim.length - 40) + '組' : ''}</p><p class="n">事実が同じなら、そのままで構いません。具体的な姿を足すと違いが出ます。</p></details>` : ''}
  <div class="tw"><table><thead><tr><th>番号</th><th>氏名</th><th>${h(outLab(k))}</th><th>字数</th><th>状態</th><th>確認事項</th><th></th></tr></thead><tbody>${L.map(s => { const q = s.out[k].text ? E.check(s, c, k, c.students).filter(x => x.lv !== 'info') : []; return `<tr><td>${h(s.no)}</td><td style="white-space:nowrap">${h(s.name)}</td><td class="t">${h(s.out[k].text)}</td><td>${K.count(s.out[k].text)}</td><td>${stT(s.out[k].status)}</td><td style="min-width:150px" class="n">${q.map(x => `<span class="${x.lv}">${h(x.k)}</span>`).join('<br>')}</td><td><button class="s" data-a="open" data-id="${h(s.id)}">開く</button></td></tr>`; }).join('')}</tbody></table></div></div>`;
}
function vSet(c) {
  const D = S.dict || BASE.entries;
  return `<div class="box"><h2>作成の条件（${h(c.name)}）</h2>${cond(c)}</div>
  <div class="box"><h2>バックアップ</h2><p class="n">入力はこのブラウザの中だけに保存されます。別の端末やブラウザからは見えません。作業の区切りにJSONを保存してください。JSONには氏名と記録がそのまま入ります。学校の規程に従って保管してください。</p>
  <div class="row"><button class="p" data-a="bk">JSONバックアップを保存</button><button data-a="rs">JSONから復元</button><button class="d" data-a="wipe">この端末のデータをすべて消去</button></div></div>
  <div class="box"><h2>Excel版とのデータ引継ぎ（共通CSV）</h2><p class="n">自動では同期しません。Excel版の表を見出しごとコピーして下に貼るか、CSVを読み込みます。出席番号と氏名の両方が名簿と一致した人だけに反映します。</p>
  <textarea id="ctext" rows="4" placeholder="Excel版の③④⑤⑧の表（見出しを含む）を貼り付け"></textarea><div class="row" style="margin:8px 0"><button data-a="ctake">貼り付けた表を取り込む</button><button data-a="cfile">CSVファイルを読み込む</button></div>
  <div class="row"><button data-a="cx" data-k="roster">名簿CSV（②用）</button><button data-a="cx" data-k="term">学期別記録CSV（③用）</button><button data-a="cx" data-k="matrix">キーワード・行動CSV（④用）</button><button data-a="cx" data-k="rec">エピソードCSV（⑤用）</button><button data-a="cx" data-k="moral">道徳・総合CSV（⑧用）</button></div></div>
  <div class="box"><h2>先生の文例辞書</h2><p class="n">自分の過去の文例を、氏名などを消してから登録します。キーワードを選ぶと、そのキーワードの文案に優先して使います。「使用したくない表現」は文案から外し、確認でも知らせます。</p>
  <div class="grid"><label class="f">種類<select id="ct">${opt(CUSTOM, ui.ct || CUSTOM[2])}</select></label><label class="f">対応するキーワード（任意）<select id="ck">${opt([['', 'なし'], ...[...new Set(D.map(e => e.kw))]], '')}</select></label><label class="f wide">文例<input type="text" id="cx" placeholder="例：自分の考えを堂々と発表する姿が見られました"></label></div><button data-a="cadd" style="margin-top:8px">登録する</button>
  ${S.custom.length ? `<div class="tw" style="margin-top:10px"><table><thead><tr><th>種類</th><th>キーワード</th><th>文例</th><th></th></tr></thead><tbody>${S.custom.map(x => `<tr data-cu="${h(x.id)}"><td>${h(x.type)}</td><td>${h(x.kw)}</td><td><input type="text" data-cuk="text" value="${h(x.text)}" aria-label="文例"></td><td><button class="s d" data-a="cdel">削除</button></td></tr>`).join('')}</tbody></table></div>` : ''}
  <p class="n">「学習面・生活面・特別活動の表現」は通知表用（です・ます）、「指導要録の表現」は常体で、述語まで書いてください。キーワードを選ばない文例は、この一覧からコピーして使います。「よく使う文末」は「姿が～」で始まる形にすると、文案の文末に使います。</p></div>
  <div class="box"><h2>標準の文例辞書</h2><p class="n">行動の記録の項目名を学校の様式に合わせるときも、ここで直します。文例は「／」で区切ると複数登録できます。</p>
  <div class="row"><select id="dcat" style="width:auto" aria-label="分類">${opt(K.CATS.filter(k => !['growth', 'result'].includes(k)).map(k => K.C[k]), ui.dcat)}</select><button data-a="dadd">キーワードを追加</button><button data-a="dex">辞書を書き出す</button><button data-a="dim">辞書を読み込む</button><button class="d" data-a="dreset">標準に戻す</button></div>
  <details data-d="dic"${ui.dic ? ' open' : ''}><summary>${h(ui.dcat)}の文例を編集する</summary><div class="tw"><table><thead><tr><th>キーワード</th><th>校種</th><th>通知表用文例</th><th>指導要録用文例</th><th>使用に必要な事実</th><th>避ける組合せ</th><th></th></tr></thead><tbody>${D.map((e, i) => e.cat !== ui.dcat ? '' : `<tr data-de="${i}"><td style="min-width:140px"><input type="text" data-dk="kw" value="${h(e.kw)}" aria-label="キーワード"></td><td style="min-width:90px"><select data-dk="s" aria-label="校種">${opt(['共通', '小', '中'], e.s)}</select></td>${['c', 'r'].map(f => `<td style="min-width:260px"><textarea rows="3" data-dk="${f}" aria-label="文例">${h(e[f].join('／'))}</textarea></td>`).join('')}<td style="min-width:180px"><textarea rows="3" data-dk="need" aria-label="必要な事実">${h(e.need)}</textarea></td><td style="min-width:130px"><input type="text" data-dk="avoid" value="${h(e.avoid.join('／'))}" aria-label="避ける組合せ"></td><td><button class="s d" data-a="ddel">削除</button></td></tr>`).join('')}</tbody></table></div></details></div>
  <div class="box"><details data-d="lab"${ui.lab ? ' open' : ''}><summary>項目名を変える</summary><div class="grid">${[...K.CATS.map(k => [k, K.C[k]]), ...K.OUTS.map(k => ['o_' + k, K.OUT_LABEL[k]])].map(([k, l]) => `<label class="f">${h(l)}<input type="text" data-lab="${k}" value="${h(S.labels[k] || '')}" placeholder="${h(l)}"></label>`).join('')}</div></details></div>
  <div class="box"><h2>参考資料と注意</h2><p class="n">文部科学省「小学校、中学校、高等学校及び特別支援学校等における児童生徒の学習評価及び指導要録の改善等について」<br>https://www.mext.go.jp/b_menu/hakusho/nc/1415169.htm<br>小学校の記載事項：https://www.mext.go.jp/b_menu/hakusho/nc/attach/1415186.htm<br>中学校の記載事項：https://www.mext.go.jp/b_menu/hakusho/nc/attach/1415198.htm</p><p class="n">学校・自治体の様式と記載方針を優先してください。指導要録に記すすべての事項を埋める必要はありません。文案は登録された文例と入力から組み立てたもので、AIは使っていません。</p></div>`;
}

/* ---------- 操作 ---------- */
let rt; const live = () => { clearTimeout(rt); rt = setTimeout(refresh, 220); };
function refresh() { // 入力欄を作り直さずに、右側だけ更新する
  if (ui.view !== 'work') return; const c = cls(), s = stu(); if (!s) return;
  document.querySelectorAll('[data-out]').forEach(x => { const k = x.dataset.out; x.querySelector('[data-chk]').innerHTML = vChk(c, s, k); x.querySelector('[data-cand]').innerHTML = vCand(c, s, k); });
  document.querySelectorAll('[data-rec]').forEach(x => { const r = s.recs.find(q => q.id === x.dataset.rec); if (r) x.querySelector('[data-pv]').innerHTML = pv(c, r); });
}
const reOuts = () => { if (!$('#outs')) return; $('#outs').innerHTML = vOuts(cls(), stu()); $('#slist').innerHTML = sList(cls(), stu()); };
const reCat = () => { const y = scrollY; $('#cat').innerHTML = vCat(cls(), stu()); reOuts(); document.querySelectorAll('.tabs [data-a=cat]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === ui.cat)); scrollTo(0, y); };
function setOut(c, s, k, v) { const g = E.generate(s, c, k, v); if (!g.text) return false; const o = s.out[k]; if (o.text && o.text !== g.text) o.prev = o.text; Object.assign(o, { text: g.text, status: '下書き', edited: false, src: g.src, hash: E.hash(s, c, k) }); return true; }
function dl(name, data, type) { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([data], { type })); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
function copy(t) { const done = () => toast('コピーしました'); const old = () => { const x = document.createElement('textarea'); x.value = t; document.body.appendChild(x); x.select(); const ok = document.execCommand('copy'); x.remove(); ok ? done() : toast('コピーできませんでした。文章を選択してコピーしてください。'); }; if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, old); else old(); }
const cell = v => /[\t\n"]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
function file(accept, cb) { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = async () => { const f = i.files[0]; if (!f) return; const b = await f.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { t = new TextDecoder('shift_jis').decode(b); } cb(t); }; i.click(); }
const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`; };
function take(text) { const c = cls(), r = K.importTable(c, text, E); save(); draw(); alert((r.kind === 'error' ? '取り込めませんでした。' : `${r.kind}として取り込みました：${r.added}件`) + (r.dup ? `\n同じ内容のため省いた記録：${r.dup}件` : '') + (r.skipped.length ? '\n\n取り込まなかった行：\n' + r.skipped.slice(0, 15).join('\n') + (r.skipped.length > 15 ? `\nほか${r.skipped.length - 15}件` : '') : '')); }
const editDict = f => { if (!S.dict) S.dict = clone(BASE.entries); f(S.dict); rebuild(); save(); };
const YK = ['t1', 't2', 'card', 'rec'], yText = (s, k) => s.out[k].text || (K.TERM_OUT[k] ? s.terms[K.TERM_OUT[k]] : ''), yearRows = c => [['出席番号', '氏名', '1学期の所見', '2学期の所見', '学年末の所見', '指導要録'], ...c.students.map(s => [s.no, s.name, ...YK.map(k => yText(s, k))])];
function printYear() { const c = cls(), R = yearRows(c); $('#print').innerHTML = `<h2>${h(c.year)} ${h(c.name)}　年間一覧</h2><table><thead><tr>${R[0].map(x => `<th>${h(x)}</th>`).join('')}</tr></thead><tbody>${R.slice(1).map(r => `<tr>${r.map((x, i) => `<td class="${i > 1 ? 'pre' : ''}">${h(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`; window.print(); }
function printList() { const c = cls(), k = ui.list; $('#print').innerHTML = `<h2>${h(c.year)} ${h(c.name)}　${h(outLab(k))}一覧</h2><table><thead><tr><th>番号</th><th>氏名</th><th>所見</th><th>字数</th><th>状態</th></tr></thead><tbody>${c.students.map(s => `<tr><td>${h(s.no)}</td><td>${h(s.name)}</td><td class="pre">${h(s.out[k].text)}</td><td>${K.count(s.out[k].text)}</td><td>${s.out[k].status}</td></tr>`).join('')}</tbody></table>`; window.print(); }
function printPersonal() { const c = cls(); $('#print').innerHTML = c.students.map(s => `<div class="pg"><h2>${h(c.year)} ${h(c.name)}　${h(s.no)}番　${h(s.name)}</h2><table><tbody>${K.OUTS.filter(k => s.out[k].text).map(k => `<tr><th>${h(outLab(k))}</th><td class="pre">${h(s.out[k].text)}（${K.count(s.out[k].text)}字・${s.out[k].status}）</td></tr>`).join('')}<tr><th>行動の記録</th><td>${h(E.behavItems().filter(e => (s.behav[e.kw] || {}).on).map(e => '○' + e.kw + (s.behav[e.kw].ep ? '（' + s.behav[e.kw].ep + '）' : '')).join('、'))}</td></tr>${s.recs.filter(K.recFilled).map(r => `<tr><th>${h(lab(r.cat))}<br>${r.term}</th><td>${h([r.kws.join('・'), r.name, r.theme, r.role, r.ep, r.result, r.date].filter(Boolean).join('／'))}</td></tr>`).join('')}${['1学期', '2学期', '3学期'].filter(t => s.terms[t]).map(t => `<tr><th>${t}の所見</th><td class="pre">${h(s.terms[t])}</td></tr>`).join('')}</tbody></table></div>`).join(''); window.print(); }

const A = {
  guide() { S.guide = false; draw(); },
  demo() { const c = demo(); S.classes.push(c); S.cur = c.id; S.stu = c.students[0].id; S.guide = false; const e = S.classes.find(x => x !== c && !x.students.length); if (e && S.classes.length === 2) S.classes = [c]; goW('home'); },
  addcls() { const n = prompt('学級名', '新しい学級'); if (!n) return; const o = cls(), c = K.defaultClass({ name: n, school: o.school, grade: o.grade, year: o.year, set: clone(o.set) }); S.classes.push(c); S.cur = c.id; S.stu = ''; ui.view = 'roster'; draw(); },
  delcls() { const c = cls(); if (!confirm(`「${c.name}」と${c.students.length}人分の記録・所見をすべて削除します。元に戻せません。削除しますか？`)) return; S.classes = S.classes.filter(x => x !== c); if (!S.classes.length) S.classes.push(K.defaultClass({ name: '1年1組' })); S.cur = S.classes[0].id; S.stu = ''; draw(); },
  roster() {
    const c = cls(), L = K.parseRoster($('#paste').value, Math.max(0, ...c.students.map(s => +s.no || 0)) + 1); if (!L.length) return toast('名簿を貼り付けてください');
    const nos = {}; L.forEach(x => (nos[x.no] = nos[x.no] || []).push(x.name)); const d = Object.entries(nos).filter(([, v]) => v.length > 1); if (d.length) return alert('同じ出席番号が2回以上あります。直してから登録してください。\n' + d.map(([n, v]) => `${n}番：${v.join('、')}`).join('\n'));
    const diff = L.map(x => [x, c.students.find(s => K.norm(s.no) === K.norm(x.no))]).filter(([x, s]) => s && K.norm(s.name) !== K.norm(x.name));
    if (diff.length && !confirm('登録済みの番号と氏名が違う行があります。\n' + diff.slice(0, 10).map(([x, s]) => `${x.no}番：${s.name} → ${x.name}`).join('\n') + '\n\n氏名の訂正として上書きしますか？（記録はその番号に残ります。別の人の場合はキャンセルしてください）')) return;
    let a = 0; L.forEach(x => { const s = c.students.find(q => K.norm(q.no) === K.norm(x.no)); if (s) { s.name = x.name; if (x.kana) s.kana = x.kana; } else { c.students.push(K.newStudent(x.no, x.name, x.kana)); a++; } });
    c.students.sort((x, y) => (+x.no || 1e9) - (+y.no || 1e9)); draw(); if (ui.view === 'roster') toast(`${a}人を登録しました（合計${c.students.length}人）`);
  },
  addstu() { const c = cls(); c.students.push(K.newStudent(Math.max(0, ...c.students.map(s => +s.no || 0)) + 1, '')); draw(); },
  delstu(b) { const c = cls(), s = c.students.find(x => x.id === b.dataset.id); if (!confirm(`${s.no}番 ${s.name || '（氏名なし）'} の記録と所見を削除します。元に戻せません。削除しますか？`)) return; c.students = c.students.filter(x => x !== s); draw(); },
  open(b) { S.stu = b.dataset.id; ui.view = 'work'; draw(); if (innerWidth < 820) scrollTo(0, 0); },
  go(b) { const L = cls().students, i = L.indexOf(stu()) + +b.dataset.d; if (L[i]) { S.stu = L[i].id; draw(); } },
  pane(b) { ui.pane = b.dataset.p; draw(); },
  cat(b) { ui.cat = b.dataset.k; reCat(); },
  addrec() { const s = stu(), L = s.recs.filter(r => r.cat === ui.cat), l = L[L.length - 1]; s.recs.push(K.newRec(ui.cat, l ? l.term : '3学期')); reCat(); },
  delrec(b, r) { if (K.recFilled(r) && !confirm('この記録を削除しますか？')) return; const s = stu(); s.recs = s.recs.filter(x => x !== r); reCat(); },
  subj(b, r) { r.name = r.name === b.dataset.n ? '' : b.dataset.n; reCat(); },
  kw(b, r) { const n = b.dataset.n, one = ['tokkatsu', 'award', 'career', 'sped'].includes(r.cat); if (r.kws.includes(n)) r.kws = r.kws.filter(x => x !== n); else r.kws = one ? [n] : [...r.kws, n]; if (K.HAIRYO.includes(n)) r.card = !r.kws.includes(n); reCat(); },
  maru(b) { const s = stu(), k = b.dataset.k; s.behav[k] = Object.assign({ on: false, ep: '', term: '年間', card: true, rec: true }, s.behav[k]); s.behav[k].on = !s.behav[k].on; reCat(); },
  pick(b) { const s = stu(), t = b.dataset.t, x = K.splitS(s.terms[t])[+b.dataset.i], cat = b.parentNode.querySelector('select').value; addPick(s, t, cat, x); },
  picksel(b) { const s = stu(), t = b.dataset.t, a = document.querySelector(`[data-term="${t}"]`), x = a.value.slice(a.selectionStart, a.selectionEnd).trim(); if (!x) return toast('使う部分をなぞって選択してから押してください'); addPick(s, t, guess(x), x); },
  both() { const c = cls(), s = stu(); let done = 0, hold = []; ['card', 'rec'].forEach(k => { const o = s.out[k]; if (o.status === '確認済み') return hold.push(outLab(k) + '（確認済み）'); if (o.edited && !confirm(`${outLab(k)}は手直しされています。新しい文案に置き換えますか？\n（「1つ前の文章に戻す」で戻せます）`)) return hold.push(outLab(k) + '（手直しあり）'); if (setOut(c, s, k, 0)) done++; else hold.push(outLab(k) + '（使える記録なし）'); }); if (innerWidth <= 820) { ui.pane = 'out'; draw(); } else reOuts(); toast((done ? `${done}つの所見を作成しました` : '作成しませんでした') + (hold.length ? '\n変更なし：' + hold.join('、') : '')); },
  use(b, r, k) { const s = stu(), o = s.out[k]; if (o.status === '確認済み') return; if (o.edited && !confirm('手直しした文章を、この案に置き換えますか？')) return; setOut(cls(), s, k, +b.dataset.n); reOuts(); },
  undo(b, r, k) { const o = stu().out[k], t = o.text; o.text = o.prev; o.prev = t; o.edited = true; o.status = o.text ? '下書き' : '未作成'; reOuts(); },
  confirm(b, r, k) { const s = stu(), c = cls(), L = E.check(s, c, k, c.students).filter(x => x.lv === 'err'); if (L.length && !confirm('要修正の項目が残っています。\n' + L.map(x => `・${x.k}：${x.m}`).join('\n') + '\n\n内容を確かめたうえで、確認済みにしますか？')) return; s.out[k].status = '確認済み'; if (K.TERM_OUT[k]) s.terms[K.TERM_OUT[k]] = s.out[k].text; reOuts(); },
  unlock(b, r, k) { stu().out[k].status = '下書き'; reOuts(); },
  copy(b, r, k) { copy(stu().out[k].text); },
  kind(b) { ui.list = b.dataset.k; draw(); },
  bulk() { const c = cls(), redo = $('#redo').checked; let n = 0, keep = 0, none = new Set(); c.students.forEach(s => K.OUTS.forEach(k => { const o = s.out[k]; if (o.status === '確認済み' || o.edited || (o.text && !redo)) { keep++; return; } if (setOut(c, s, k, 0)) n++; else if (k === 'card' || k === 'rec') none.add(`${s.no}番 ${s.name}`); })); draw(); alert(`下書きを${n}件作成しました。\n変更しなかった文章：${keep}件` + (none.size ? `\n\n記録が足りず作成できなかった人：\n${[...none].join('、')}` : '')); },
  cp3() { const k = ui.list; copy(cls().students.map(s => [s.no, s.name, s.out[k].text].map(cell).join('\t')).join('\n')); },
  cp1() { const k = ui.list; copy(cls().students.map(s => cell(s.out[k].text)).join('\n')); },
  csv() { const k = ui.list, c = cls(); dl(`${c.name}_${outLab(k)}_${stamp()}.csv`, K.toCSV([['出席番号', '氏名', '所見'], ...c.students.map(s => [s.no, s.name, s.out[k].text])]), 'text/csv'); },
  xlsx() { const c = cls(); dl(`${c.name}_所見一覧_${stamp()}.xlsx`, K.xlsx([{ name: '年間一覧', w: [9, 16, 45, 45, 45, 45], rows: yearRows(c) }, ...K.OUTS.map(k => ({ name: outLab(k).replace(/[\\/?*[\]:]/g, ''), w: [9, 16, 80, 8, 10], rows: [['出席番号', '氏名', '所見', '字数', '状態'], ...c.students.map(s => [s.no, s.name, s.out[k].text, K.count(s.out[k].text), s.out[k].status])] })), { name: '個人別記録', w: [9, 16, 8, 18, 20, 16, 18, 12, 50], rows: K.exportRec(c, E) }]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); },
  cpy() { copy(yearRows(cls()).map(r => r.map(x => cell(String(x))).join('\t')).join('\n')); }, prty: printYear, print: printList, printp: printPersonal,
  bk() { dl(`所見DX_バックアップ_${stamp()}.json`, JSON.stringify(S, null, 1), 'application/json'); toast('保存先を確認し、校内の規程に従って保管してください'); },
  rs() { file('.json', t => { let d; try { d = sane(JSON.parse(t)); } catch (e) { return alert('復元できませんでした。このツールのバックアップJSONか確かめてください。現在のデータは変わっていません。'); } if (!confirm(`バックアップには${d.classes.length}学級・${d.classes.reduce((a, c) => a + c.students.length, 0)}人分が入っています。\n現在のデータをすべて置き換えます。よろしいですか？`)) return; S = d; rebuild(); save(true); draw(); toast('復元しました'); }); },
  wipe() { if (!confirm('この端末のブラウザに保存した名簿・記録・所見・文例を、すべて消去します。元に戻せません。続けますか？')) return; if (!confirm('本当に消去しますか？バックアップを保存済みか確かめてください。')) return; try { Object.keys(localStorage).filter(k => k.startsWith(KEY)).forEach(k => localStorage.removeItem(k)); } catch (e) {} S = fresh(); rebuild(); goW('home'); },
  ctake() { const t = $('#ctext').value; if (!t.trim()) return toast('表を貼り付けてください'); take(t); }, cfile() { file('.csv,.txt,.tsv', take); },
  cx(b) { const c = cls(), k = b.dataset.k, r = { roster: () => [['出席番号', '氏名', 'ふりがな', '備考'], ...c.students.map(s => [s.no, s.name, s.kana, s.memo])], term: () => K.exportTerm(c), matrix: () => K.exportMatrix(c, E), rec: () => K.exportRec(c, E), moral: () => K.exportMoral(c) }[k](); dl(`${c.name}_共通CSV_${{ roster: '②名簿', term: '③学期別', matrix: '④キーワード', rec: '⑤エピソード', moral: '⑧道徳総合' }[k]}.csv`, K.toCSV(r), 'text/csv'); },
  cadd() { const t = $('#cx').value.trim().replace(/。$/, ''); if (!t) return toast('文例を入力してください'); ui.ct = $('#ct').value; S.custom.push({ id: K.uid(), type: ui.ct, kw: $('#ck').value, text: ui.ct === 'よく使う書き出し' && !/[、。]$/.test(t) ? t + '、' : t }); rebuild(); draw(); },
  cdel(b) { const id = b.closest('[data-cu]').dataset.cu; S.custom = S.custom.filter(x => x.id !== id); rebuild(); draw(); },
  dadd() { editDict(d => { const i = d.map(e => e.cat).lastIndexOf(ui.dcat); d.splice(i + 1, 0, { cat: ui.dcat, kw: '新しい項目', s: '共通', c: [], r: [], need: '', avoid: [], ep: false }); }); ui.dic = true; draw(); },
  ddel(b) { const i = +b.closest('[data-de]').dataset.de, e = (S.dict || BASE.entries)[i]; if (!confirm(`「${e.kw}」を辞書から削除しますか？`)) return; editDict(d => d.splice(i, 1)); draw(); },
  dex() { dl(`文例辞書_${stamp()}.json`, JSON.stringify({ kind: 'shoken-dict', v: 1, entries: S.dict || BASE.entries, custom: S.custom }, null, 1), 'application/json'); },
  dim() { file('.json', t => { let d, e; try { d = JSON.parse(t); e = saneDict(d.entries); if (!e) throw 0; } catch (_) { return alert('文例辞書として読み込めませんでした。'); } if (!confirm(`文例${e.length}件と、先生の文例${(d.custom || []).length}件を読み込みます。標準辞書は置き換え、先生の文例は追加します。よろしいですか？`)) return; S.dict = e; const add = sane({ v: 1, classes: [K.defaultClass()], custom: d.custom }).custom; add.forEach(x => { if (!S.custom.some(y => y.type === x.type && y.text === x.text && y.kw === x.kw)) S.custom.push(Object.assign(x, { id: K.uid() })); }); rebuild(); save(); draw(); }); },
  dreset() { if (!confirm('標準の文例辞書への変更をすべて取り消します。先生の文例は残ります。よろしいですか？')) return; S.dict = null; rebuild(); draw(); }
};
function addPick(s, t, cat, x) { const r = K.newRec(cat, t); r.ep = x.replace(/。$/, ''); const L = s.recs.filter(q => q.cat === cat); if (L.length === 1 && !K.recFilled(L[0])) s.recs = s.recs.filter(q => q !== L[0]); s.recs.push(r); ui.cat = cat; ui.terms = true; reCat(); document.querySelectorAll('[id^="sent-"]').forEach(d => d.innerHTML = vSent(s, d.id.slice(5))); toast(`「${lab(cat)}」に取り込みました`); }

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.v) { ui.view = b.dataset.v; if (ui.view === 'home') { ui.w = { i: 0 }; pushW(); } draw(); scrollTo(0, 0); return; }
  const a = b.dataset.a; if (!A[a]) return; const rc = b.closest('[data-rec]'), oc = b.closest('[data-out]');
  A[a](b, rc && stu().recs.find(r => r.id === rc.dataset.rec), oc && oc.dataset.out); save();
});
document.addEventListener('toggle', e => { const d = e.target.dataset && e.target.dataset.d; if (d) ui[d] = e.target.open; }, true);
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset, c = cls();
  if (d.wt) { const s = stu(), p = ui.w.p, r = p === 'ep' ? studyR(s, true) : p === 'actd' ? actR(s) : tagged(s, 'add-' + ui.w.a); r[d.wt] = t.value; if (d.wt === 'ep' && $('#wtext')) { $('#wn').textContent = endNote(t.value); document.querySelectorAll('[data-a=wex]').forEach(x => x.setAttribute('aria-pressed', x.dataset.n === t.value)); } }
  else if (t.id === 'wfix') { const c2 = cls(), k = ui.w.p === 'fix' ? flow() : 'rec', o = stu().out[k]; o.text = t.value; o.edited = !!t.value; o.status = t.value.trim() ? '下書き' : '未作成'; $('#wc').textContent = K.count(t.value) + '字'; $('#wchk').innerHTML = wChk(c2, stu(), k); }
  else if (d.c && t.tagName === 'INPUT') { c[d.c] = t.value; if (d.c === 'name') $('#cls').selectedOptions[0].textContent = t.value; }
  else if (d.sid) { const s = c.students.find(x => x.id === d.sid); s[d.k] = t.value; }
  else if (d.r) { const r = stu().recs.find(x => x.id === t.closest('[data-rec]').dataset.rec); r[d.r] = t.value; live(); }
  else if (d.b) { stu().behav[d.b].ep = t.value; live(); }
  else if (d.term) { stu().terms[d.term] = t.value; $('#sent-' + d.term).innerHTML = vSent(stu(), d.term); }
  else if (d.t) { const o = stu().out[d.t]; o.text = t.value; o.edited = !!t.value; o.status = t.value.trim() ? '下書き' : '未作成'; const x = t.closest('[data-out]'), n = K.count(o.text), cn = x.querySelector('.cnt'), lim = +cn.textContent.split('／')[1].replace('字', ''); cn.textContent = `${n}／${lim}字`; cn.classList.toggle('over', n > lim); const st = x.querySelector('.st'); st.textContent = o.status; st.className = 'st ' + o.status; x.querySelectorAll('[data-a=confirm],[data-a=copy]').forEach(b => b.disabled = !o.text.trim()); live(); }
  else if (d.set && t.type === 'number') { const v = +t.value; if (v >= 10) { c.set[d.set] = v; live(); } }
  else if (d.lab) { if (t.value.trim()) S.labels[d.lab] = t.value.trim(); else delete S.labels[d.lab]; }
  else if (d.cuk) { S.custom.find(x => x.id === t.closest('[data-cu]').dataset.cu).text = t.value; rebuild(); }
  else return; save();
});
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset, c = cls(), redraw = () => ui.view === 'work' ? reOuts() : draw();
  if (t.id === 'cls') { S.cur = t.value; S.stu = ''; if (document.body.classList.contains('simple')) goW('home'); else draw(); }
  else if (t.id === 'stu') { S.stu = t.value; draw(); }
  else if (t.id === 'filter') { ui.filter = t.value; draw(); }
  else if (t.id === 'dcat') { ui.dcat = t.value; draw(); }
  else if (d.c && t.tagName === 'SELECT') { c[d.c] = d.c === 'grade' ? +t.value : t.value; if (d.c === 'school') c.grade = Math.min(c.grade, t.value === '小' ? 6 : 3); draw(); }
  else if (d.sid && (d.k === 'no' || d.k === 'name')) { draw(); }
  else if (d.lim) { c.set[d.lim] = t.value === 'free' ? 180 : +t.value; redraw(); }
  else if (d.set) { c.set[d.set] = /Mode$/.test(d.set) ? +t.value : t.type === 'number' ? Math.max(10, +t.value || 100) : t.value; redraw(); }
  else if (d.setc) { c.set[d.setc] = t.checked; redraw(); }
  else if (d.rk) { stu().recs.find(r => r.id === d.rk)[d.k] = t.checked; live(); }
  else if (d.bk) { stu().behav[d.bk][d.k] = t.checked; live(); }
  else if (d.bt) { stu().behav[d.bt].term = t.value; live(); }
  else if (d.dk) { const i = +t.closest('[data-de]').dataset.de; editDict(D => { const e = D[i], v = t.value.trim(); if (d.dk === 'kw') { if (!v) return; const old = e.kw; e.kw = v; if (e.cat === K.C.behav) S.classes.forEach(q => q.students.forEach(s => { if (s.behav[old]) { s.behav[v] = s.behav[old]; delete s.behav[old]; K.OUTS.forEach(o => s.out[o].src = s.out[o].src.map(z => z === 'b:' + old ? 'b:' + v : z)); } })); else S.classes.forEach(q => q.students.forEach(s => s.recs.forEach(r => { if (K.C[r.cat] === e.cat) r.kws = r.kws.map(z => z === old ? v : z); }))); } else if (d.dk === 's' || d.dk === 'need') e[d.dk] = v; else e[d.dk] = v.split(/[／\n]/).map(x => x.trim().replace(/。$/, '')).filter(Boolean); if (d.dk === 'c' || d.dk === 'r') e.ep = !e.c.length && !e.r.length && e.cat !== K.C.behav; }); }
  else return; save();
});
addEventListener('storage', e => { if (e.key === KEY && e.newValue !== mySave) banner('別のタブで、このツールのデータが変更されました。片方のタブを閉じ、このページを再読み込みしてください。このまま入力すると、別のタブの変更を上書きします。'); });
addEventListener('pagehide', () => save(true));

/*WIZARD*/
/* ---------- 架空の見本 ---------- */
function demo() {
  const c = K.defaultClass({ name: '見本学級（架空）', school: '中', grade: 2, year: '令和8年度' });
  const add = (n, name, recs, beh, terms) => { const s = K.newStudent(n, name); recs.forEach(([cat, t, o]) => s.recs.push(Object.assign(K.newRec(cat, t), o))); Object.entries(beh || {}).forEach(([k, ep]) => s.behav[k] = { on: true, ep, term: '年間', card: true, rec: true }); Object.assign(s.terms, terms || {}); c.students.push(s); };
  add(1, '架空 一郎', [['study', '3学期', { name: '数学', theme: '一次関数', ep: '解き方を友達に説明した' }], ['tokkatsu', '年間', { kws: ['学級委員'], ep: '話合いの進行を担当した' }], ['growth', '3学期', { name: '1学期', theme: '発表をためらっていた', ep: '自分から手を挙げて発表した' }], ['moral', '3学期', { theme: '友情、信頼', kws: ['他者の考えからの気付き'] }], ['sogo', '2学期', { theme: '地域の防災', kws: ['情報収集', '発表・表現'] }]], { 責任感: '' }, { '1学期': '国語の授業では、音読に繰り返し取り組みました。図書委員会では、本の整理を担当しました。' });
  add(2, '見本 花子', [['study', '1学期', { name: '国語', ep: '音読を続けた' }], ['study', '3学期', { name: '英語', kws: ['話し合い', '粘り強さ'] }], ['club', '2学期', { name: '吹奏楽部', role: '副部長', ep: '練習の計画を立てた', theme: '地区コンクール', result: '銀賞' }], ['career', '2学期', { kws: ['職場体験'], name: '保育園', ep: '園児に絵本を読み聞かせた' }]], { '勤労・奉仕': '清掃の時間に、棚の裏まで拭いた' });
  add(3, '例示 太郎', [['study', '3学期', { name: '理科', kws: ['意欲的な学習', '振り返り'] }], ['award', '2学期', { kws: ['資格・検定'], theme: '漢字検定', result: '3級', date: '令和8年10月', ok: true }]], { '思いやり・協力': '' });
  return c;
}
Object.assign(A, WA); load(); rebuild(); try { history.replaceState({ v: 'home', w: { i: 0 } }, ''); } catch (e) {} draw(); if (!saveBad) $('#save').textContent = '自動保存 有効';
if (typeof window.__test !== 'undefined') window.__app = { get S() { return S; } };
})();

/* かんたん画面：1ページに質問を1つだけ出す。ui.js の中に差し込む（K, S, E, ui, h, cls, stu などを共用） */
const EX_STUDY = ['友達に考えを説明した', '自分の考えを発表した', 'ノートに分かりやすくまとめた', '難しい問題に繰り返し取り組んだ', '分からないところを質問した', '友達の意見を聞いて考えを深めた', '資料を詳しく調べた', '作品を工夫して仕上げた'];
const EX_ACT = ['話合いの進行を担当した', '準備を進んで行った', '仲間に声を掛けた', '毎日の仕事を続けた', '練習に繰り返し取り組んだ', '後片付けまで取り組んだ'];
const ADD = [['award', '表彰・資格・検定'], ['club', '部活動・校外活動'], ['tokkatsu', '委員会・係・行事'], ['past', '1・2学期の学習'], ['sogo', '総合的な学習の時間'], ['career', '進路・職場体験'], ['care', '効果のあった支援・配慮'], ['growth', '1年間での変化']];
const wz = () => ui.w, tagged = (s, w, cat, make) => { let r = s.recs.find(x => x.w === w); if (!r && make) { r = s.recs.find(x => !x.w && x.cat === cat && !K.recFilled(x)); if (!r) { r = K.newRec(cat); s.recs.push(r); } Object.assign(r, { w, mix: true, cat, term: isT(flow()) ? FL[flow()] : cat === 'study' ? '3学期' : '年間' }); } return r; };
// 今つくっている所見：t1＝1学期、t2＝2学期、card＝学年末、rec＝指導要録
const FL = { t1: '1学期', t2: '2学期', card: '学年末', rec: '指導要録' }, isT = f => f === 't1' || f === 't2';
const flow = () => (ui.w && FL[ui.w.f] ? ui.w.f : 'card'), pre = () => isT(flow()) ? flow() : '';
const studyR = (s, make) => tagged(s, pre() + 'study' + wz().i, 'study', make), actR = s => s.recs.find(x => x.w === pre() + 'act');
const behR = (s, n) => s.recs.find(x => x.w === pre() + 'beh-' + n), behN = s => isT(flow()) ? s.recs.filter(x => (x.w || '').startsWith(pre() + 'beh-')).length : Object.values(s.behav).filter(x => x.on).length;
const okT = (s, k) => s.out[k].status === '確認済み' || (isT(k) && !s.out[k].text && !!s.terms[FL[k]].trim());
const done = (c, k) => c.students.filter(s => okT(s, k)).length;
const CARDQ = ['subject', 'kw', 'ep', 'behav', 'act', 'actd', 'pick', 'fix'], RECQ = ['sel', 'add', 'addd', 'rpick', 'rfix'];
function pushW() { try { history.pushState({ v: ui.view, w: clone(ui.w), st: S.stu }, ''); } catch (e) {} }
function goW(v, w) { ui.view = v; ui.w = Object.assign({ i: 0 }, w); pushW(); $('#toast').style.display = 'none'; draw(); scrollTo(0, 0); const t = $('.wz h2'); if (t) t.focus({ preventScroll: true }); }
const page = (p, o) => goW('wiz', Object.assign({}, ui.w, { p }, o));
const big = (a, l, sub, at) => `<button class="big" data-a="${a}" ${at || ''}><b>${l}</b>${sub ? `<span>${sub}</span>` : ''}</button>`;
const choice = (L, a, on) => `<div class="ch">${L.map(x => { const [v, l] = Array.isArray(x) ? x : [x, x]; return `<button data-a="${a}" data-n="${h(v)}" aria-pressed="${on(v)}">${h(l)}</button>`; }).join('')}</div>`;
const foot = (next, back = true, l = '次へ') => `<div class="foot">${back ? '<button data-a="wback">戻る</button>' : ''}${next ? `<button class="p" data-a="${next}">${l}</button>` : ''}</div>`;
const wrap = (t, sub, body, ft) => `<section class="wz"><h2 tabindex="-1">${t}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}${body}${ft || ''}</section>`;
const who = (s, q, n) => `<div class="who"><span>${h(s.no)}番　${h(s.name)}</span>${n ? `<span>${q} / ${n}</span>` : ''}</div>${n ? `<div class="bar"><i style="width:${q / n * 100}%"></i></div>` : ''}`;

function vHome(c) {
  if (!c.students.length) return vSetup(c);
  const n = c.students.length, a = done(c, 'card'), r = done(c, 'rec');
  const t = k => { const d = done(c, k); return big('hterm', `${FL[k]}の所見`, d ? `${d} / ${n}人 入力済み` : '未入力', `data-n="${k}"`); };
  return wrap(h(c.name), `${n}人の学級です`, `<h3>1・2学期（入力しなくても進めます）</h3><div class="steps two">${t('t1')}${t('t2')}</div><h3>学年末</h3><div class="steps">${big('hcard', '学年末の所見をつくる', `${a} / ${n}人 できました`, a < n ? 'data-now' : '')}${big('hrec', '指導要録をつくる', a ? `${r} / ${n}人 できました` : '学年末の所見ができてから進みます', (a ? '' : 'disabled') + (a === n && r < n ? ' data-now' : ''))}${big('hout', 'まとめて取り出す', '学期ごと・年間一覧をコピー、Excel、印刷', a === n && r === n ? 'data-now' : '')}</div>`);
}
function vSetup(c) {
  const p = (ui.w && ui.w.set) || 1;
  if (p === 1) return wrap('どちらの学校ですか', '', `<div class="steps">${big('s1', '小学校', '', 'data-n="小"')}${big('s1', '中学校', '', 'data-n="中"')}</div><p class="alt"><button data-a="demo">架空のデータで試す</button></p><p class="n">入力した内容は、この端末の中だけに保存されます。外部へは送りません。</p>`);
  if (p === 2) return wrap('何年生ですか', '', choice(Array.from({ length: c.school === '小' ? 6 : 3 }, (_, i) => [i + 1, i + 1 + '年生']), 's2', () => false), foot('', true));
  if (p === 3) return wrap('学級の種類を選んでください', '', `<div class="steps">${big('s3', '通常学級', '', 'data-n="通常学級"')}${big('s3', '特別支援学級', '', 'data-n="特別支援学級"')}</div>`, foot('', true));
  return wrap('名簿を貼り付けてください', 'Excelの「番号」と「氏名」の列をコピーして、下に貼り付けます。氏名だけでも使えます。', `<textarea id="paste" rows="9" aria-label="名簿" placeholder="1　架空 一郎&#10;2　見本 花子"></textarea>`, foot('s4', true, '登録する'));
}
function vPick(c) {
  const k = flow(), L = c.students, nx = L.find(s => !okT(s, k) && (k !== 'rec' || s.out.card.status === '確認済み'));
  return wrap(k === 'rec' ? '指導要録をつくる人を選んでください' : `${FL[k]}の所見：だれから始めますか`, '', (nx ? `<div class="steps">${big('wopen', `${h(nx.no)}番　${h(nx.name)}`, 'ここから始める', `data-id="${h(nx.id)}" data-now`)}</div>` : '<p class="ok">全員分できました。</p>')
    + `<div class="names">${L.map(s => { const lock = k === 'rec' && s.out.card.status !== '確認済み', d = okT(s, k); return `<button data-a="wopen" data-id="${h(s.id)}"${lock ? ' disabled' : ''}><span>${h(s.no)}　${h(s.name)}</span><i class="${d ? 'ok' : ''}">${d ? 'できました' : lock ? '所見がまだ' : s.out[k].text ? '途中' : ''}</i></button>`; }).join('')}</div>`, foot('', true) + (isT(k) ? '<p class="alt"><button data-a="wpaste">もう書いた所見をまとめて貼り付ける</button></p>' : ''));
}
function vPaste() { return wrap(`${FL[flow()]}の所見を貼り付けてください`, 'Excelの「番号・氏名・所見」の3列をコピーして貼り付けます。番号と氏名が名簿と同じ人にだけ入ります。', `<textarea id="wpt" rows="9" aria-label="所見の一覧"></textarea>`, foot('wptake', true, '取り込む')); }
// 1年間の記録から、要録に入れるものを選ぶ
function yearItems(c, s) {
  const L = [], one = (x, b) => { const t = K.defaultClass({ school: c.school, set: Object.assign({}, c.set, { recMode: 2, recLimit: 9999, recStyle: '文章' }) }), q = K.newStudent(s.no, ''); if (x) q.recs = [Object.assign({}, x, { rec: true, w: '' })]; else q.behav = b; return E.generate(q, t, 'rec', 0).text; };
  s.recs.filter(r => K.recFilled(r) && r.cat !== 'moral' && !/^past/.test(r.w || '')).forEach(r => { const t = one(r); if (t) L.push({ g: ['1学期', '2学期'].includes(r.term) ? r.term : '学年末', id: r.id, t, on: r.rec }); });
  Object.entries(s.behav).filter(([, b]) => b.on).forEach(([k, b]) => { const t = one(null, { [k]: { ...b, rec: true } }); if (t) L.push({ g: ['1学期', '2学期'].includes(b.term) ? b.term : '学年末', id: 'b:' + k, t, on: b.rec !== false }); });
  // 貼り付けた所見は、文ごとに選べるようにする（初めは選ばない）。このツールで作った所見は、元の記録が上に出るので除く
  ['1学期', '2学期'].forEach(g => { if (s.out[g === '1学期' ? 't1' : 't2'].src.length) return; K.splitS(s.terms[g]).forEach((t, i) => L.push({ g, id: `p:${g}:${i}`, t, on: s.recs.some(r => r.w === 'past' && r.term === g && r.ep === t.replace(/。$/, '')) })); });
  return L;
}
const hasYear = (c, s) => yearItems(c, s).some(x => x.g !== '学年末');
function vSel(c, s) {
  const L = yearItems(c, s);
  return wrap('1年間の記録から、要録に入れるものを選んでください', '濃い色のものが入ります。', ['1学期', '2学期', '学年末'].filter(g => L.some(x => x.g === g)).map(g => `<h3>${g}</h3><div class="ch one">${L.filter(x => x.g === g).map(x => `<button data-a="wsel" data-id="${h(x.id)}" aria-pressed="${!!x.on}">${h(x.t)}</button>`).join('')}</div>`).join(''), foot('wselok'));
}
const pastBox = (s, k) => { const L = (k === 't2' ? ['t1'] : k === 'card' || k === 'rec' ? ['t1', 't2'] : []).map(x => [FL[x], yText(s, x)]).concat(k === 'rec' ? [['学年末', s.out.card.text]] : []).filter(x => x[1]); return L.length ? `<details><summary>これまでの所見を見る</summary>${L.map(([l, t]) => `<h3>${l}</h3><p>${h(t)}</p>`).join('')}</details>` : ''; };
const endNote = v => { const t = v.trim(); return t && !E.conv(t).every(c => c.ok) ? '「～した」で終わる文にしてください。' : ''; };
function vWiz(c) {
  const s = stu(), w = ui.w, p = w.p; if (!s) return vHome(c);
  const q = n => who(s, n, 6);
  if (p === 'sel') return who(s) + vSel(c, s);
  if (p === 'subject') { const r = studyR(s); return q(1) + wrap(w.i ? 'ほかに、よかった教科は何ですか' : 'よかった教科を1つ選んでください', '', choice(subj(c), 'wsubj', v => !!r && r.name === v), `${foot('', true)}<p class="alt"><button data-a="wskips">教科のことは書かない</button></p>`); }
  if (p === 'kw') { const r = studyR(s, true); return q(2) + wrap(`${h(r.name) || '授業'}で、どんな姿が見られましたか`, '実際に見た姿を、2つまで選べます。', choice(E.kwList('study', c.school).map(e => e.kw), 'wkw', v => r.kws.includes(v)), foot('wnext')); }
  if (p === 'ep') { const r = studyR(s, true); return q(3) + wrap('具体的には、何をしていましたか', '近いものを選ぶか、自分の言葉で書きます。書かずに進んでも構いません。', `<textarea id="wtext" data-wt="ep" rows="3" aria-label="具体的な姿" placeholder="例：解き方を友達に説明した">${h(r.ep)}</textarea><p class="n warn" id="wn">${endNote(r.ep)}</p>${choice(EX_STUDY, 'wex', v => r.ep === v)}`, foot('wnext') + (w.i < 2 ? '<p class="alt"><button data-a="wmore">別の教科も足す</button></p>' : '')); }
  if (p === 'behav') return q(4) + wrap('学校生活で、よかったことは何ですか', '行動の記録に○を付ける項目を、2つまで選べます。', choice(E.behavItems().map(e => e.kw), 'wbeh', v => isT(flow()) ? !!behR(s, v) : !!(s.behav[v] || {}).on), foot('wnext'));
  if (p === 'act') { const r = actR(s), cur = r ? r.cat === 'club' ? '部活動' : r.kws[0] : ''; return q(5) + wrap('活躍した活動はありますか', '', choice([...E.kwList('tokkatsu', c.school).map(e => e.kw), '部活動'], 'wact', v => v === cur), foot('') + '<p class="alt"><button data-a="wnoact">特に書かない</button></p>'); }
  if (p === 'actd') { const r = actR(s), t = r.cat === 'club' ? '部活動' : r.kws[0], nm = ['係活動', '専門委員会', '児童会・生徒会', '学校行事', '部活動', 'ボランティア'].includes(t); return q(6) + wrap(`${h(t)}で、何をしていましたか`, '分かるところだけで構いません。', `${nm ? `<label class="f">${t === '部活動' ? '部の名前' : '活動の名前'}<input type="text" data-wt="name" value="${h(r.name)}" placeholder="${{ 部活動: '例：サッカー部', 係活動: '例：黒板係', 専門委員会: '例：図書委員会' }[t] || ''}"></label>` : ''}${t === '学級委員' ? '' : `<label class="f">役割<input type="text" data-wt="role" value="${h(r.role)}" placeholder="例：${t === '部活動' ? '部長' : t === '専門委員会' ? '委員長' : 'リーダー'}"></label>`}<label class="f">していたこと<textarea id="wtext" data-wt="ep" rows="2" placeholder="例：話合いの進行を担当した">${h(r.ep)}</textarea></label><p class="n warn" id="wn">${endNote(r.ep)}</p>${choice(EX_ACT, 'wex', v => r.ep === v)}`, foot('wnext', true, '所見をつくる')); }
  if (p === 'pick' || p === 'rpick') {
    const k = p === 'pick' ? flow() : 'rec', g = [0, 1, 2].map(v => ({ v, ...E.generate(s, c, k, v) })).filter((x, i, a) => x.text && a.findIndex(y => y.text === x.text) === i);
    if (!g.length) return who(s) + wrap('まだ文章にできません', '前の質問で、姿や活動を1つ以上選んでください。', '', foot('wfirst', true, '最初の質問へ'));
    return who(s) + wrap(k !== 'rec' ? `${FL[k]}の所見を選んでください` : '指導要録の文を選んでください', '選んだあとで直せます。', `<div class="steps">${g.map(x => `<button class="big txt" data-a="wuse" data-n="${x.v}"><b>${h(x.text)}</b><span>${x.n}字${x.over ? '　字数を超えています' : ''}</span></button>`).join('')}</div>${g[0].dropped.length ? `<p class="n">字数に入らなかったこと：${h(g[0].dropped.join('、'))}</p>` : ''}`, foot('', true));
  }
  if (p === 'fix' || p === 'rfix') {
    const k = p === 'fix' ? flow() : 'rec', o = s.out[k], ok = o.status === '確認済み';
    return who(s) + wrap(ok ? `${k === 'rec' ? '指導要録' : FL[k] + 'の所見'}ができました` : '事実と合っているか確かめてください', ok ? '' : '文章はここで直せます。', `<textarea id="wfix" rows="7" aria-label="文章"${ok ? ' readonly' : ''}>${h(o.text)}</textarea><p class="cnt" id="wc">${K.count(o.text)}字</p><div id="wchk">${wChk(c, s, k)}</div>${pastBox(s, k)}`,
      ok ? wDone(c, s, k) : foot('wok', true, 'これで決定'));
  }
  if (p === 'add') return who(s) + wrap('指導要録に足すことはありますか', 'これまでに入力した内容は、もう入っています。', choice(ADD.filter(([v]) => v !== 'sogo' || c.school === '中' || c.grade > 2).map(([v, l]) => [v, l + (K.recFilled(tagged(s, 'add-' + v) || {}) ? '　入力済み' : '')]), 'wadd', v => K.recFilled(tagged(s, 'add-' + v) || {})), foot('wadone', true, '足さずに進む'.replace('足さずに', s.recs.some(r => /^add-/.test(r.w || '') && K.recFilled(r)) ? '次へ' : '足さずに').replace('次へ進む', '次へ')));
  if (p === 'paste') return vPaste();
  if (p === 'addd') return who(s) + vAdd(c, s);
  return vHome(c);
}
const wChk = (c, s, k) => { const L = E.check(s, c, k, c.students).filter(x => x.lv !== 'info').slice(0, 3); return L.length ? `<ul class="chk">${L.map(x => `<li class="${x.lv}">${h(x.m)}</li>`).join('')}</ul>` : ''; };
function wDone(c, s, k) {
  const L = c.students, i = L.indexOf(s), rest = [...L.slice(i + 1), ...L.slice(0, i)].find(x => !okT(x, k) && (k !== 'rec' || x.out.card.status === '確認済み'));
  return `<div class="steps">${rest ? big('wopen', `次の人へ　${h(rest.no)}番　${h(rest.name)}`, '', `data-id="${h(rest.id)}" data-now`) : isT(k) ? big('whome', `全員の${FL[k]}の所見ができました`, '最初の画面へ', 'data-now') : !L.every(x => okT(x, k)) ? big('hcard', 'ほかの人の学年末の所見をつくる', '', 'data-now') : k === 'card' ? big('hrec', '全員できました。指導要録へ進む', '', 'data-now') : big('hout', '全員できました。まとめて取り出す', '', 'data-now')}</div><div class="foot free"><button data-a="wedit">直す</button>${k === 'card' && rest ? '<button data-a="wrec">この人の指導要録へ</button>' : ''}<button data-a="whome">最初の画面</button></div>`;
}
const AF = {
  award: [['theme', '名前', '例：漢字検定／読書感想文コンクール'], ['result', '結果・級', '例：3級／優秀賞']], club: [['name', '部の名前', '例：サッカー部'], ['role', '役職', '例：副部長'], ['theme', '大会名', '例：市新人大会'], ['result', '結果', '例：第3位']],
  tokkatsu: [['name', '活動の名前', '例：図書委員会'], ['role', '役割', '例：委員長'], ['ep', 'していたこと', '例：本の紹介を書いた']], past: [['name', '教科', '例：国語'], ['ep', 'していたこと', '例：音読を続けた']],
  sogo: [['theme', '学習のテーマ', '例：地域の防災'], ['ep', 'していたこと', '例：避難所の場所を調べた']], career: [['name', '職場体験の場所', '例：保育園'], ['ep', 'していたこと', '例：園児に絵本を読み聞かせた']],
  care: [['theme', '効果のあった支援', '例：手順を示したカード']], growth: [['theme', '1学期の姿', '例：発表をためらっていた'], ['ep', '今の姿', '例：自分から手を挙げて発表した']]
};
function vAdd(c, s) {
  const v = ui.w.a, r = tagged(s, 'add-' + v), l = ADD.find(x => x[0] === v)[1];
  return wrap(h(l), '分かるところだけで構いません。', `${v === 'award' ? choice(['表彰', '大会', '資格・検定'], 'wawk', x => r.kws[0] === x) : ''}${AF[v].map(([f, t, ph]) => `<label class="f">${t}<input type="text" data-wt="${f}" value="${h(r[f])}" placeholder="${ph}"></label>`).join('')}<p class="n warn" id="wn"></p>${v === 'award' ? `<p><label><input type="checkbox" id="wokk"${r.ok ? ' checked' : ''}> 賞状や合格証で確かめました</label></p>` : ''}`, foot('waddok', true, '足す'));
}
function vOutW(c) {
  const L = [['t1', '1学期の所見'], ['t2', '2学期の所見'], ['card', '学年末の所見'], ['rec', '指導要録']], n = k => c.students.filter(s => yText(s, k)).length, dr = k => c.students.filter(s => s.out[k].text && s.out[k].status !== '確認済み').length;
  if (!ui.w.k) return wrap('何を取り出しますか', '', `<div class="steps">${big('wk', '年間一覧', '1学期・2学期・学年末・指導要録を並べた表', 'data-n="year"')}${L.map(([k, l]) => big('wk', l, `${n(k)}人分${dr(k) ? `（うち確認前 ${dr(k)}人）` : ''}`, `data-n="${k}"${n(k) ? '' : ' disabled'}`)).join('')}</div>`, foot('', true));
  const y = ui.w.k === 'year'; return wrap(`${y ? '年間一覧' : L.find(x => x[0] === ui.w.k)[1]}を取り出します`, y ? '番号・氏名と、4つの所見の一覧です。' : '番号・氏名・所見の一覧です。', `<div class="steps">${big(y ? 'cpy' : 'cp3', 'コピーする', '校務支援システムやExcelに貼り付けます')}${big('xlsx', 'Excelファイルにする', '年間一覧と、すべての所見が入ります')}${big(y ? 'prty' : 'print', '印刷・PDFにする')}</div>`, foot('', true));
}
function backW() {
  const w = ui.w || {}, s = stu(), p = w.p;
  if (ui.view === 'home') { ui.w = { i: 0, set: Math.max(1, (w.set || 1) - 1) }; return draw(); }
  if (ui.view === 'out') return w.k ? goW('out', {}) : goW('home');
  if (ui.view === 'pick') return goW('home');
  if (p === 'subject') return w.i ? page('ep', { i: w.i - 1 }) : goW('pick', { f: flow() });
  if (p === 'paste') return goW('pick', { f: flow() });
  if (p === 'behav') return page((studyR(s) || {}).name ? 'ep' : 'subject');
  if (p === 'pick') return page(actR(s) ? 'actd' : 'act');
  if (p === 'sel' || (p === 'add' && !hasYear(cls(), s))) return goW('pick', { f: 'rec' });
  if (p === 'rpick') return page('add');
  const Q = CARDQ.includes(p) ? CARDQ : RECQ; page(Q[Q.indexOf(p) - 1]);
}
function wUse(k, n) { const s = stu(), o = s.out[k]; if (o.edited && o.text && !confirm('直した文章を、この文に置き換えますか？')) return; if (!setOut(cls(), s, k, n)) return; page(k === 'rec' ? 'rfix' : 'fix'); }
function startRec(s) { goW('wiz', { f: 'rec', p: s.out.rec.text ? 'rfix' : hasYear(cls(), s) ? 'sel' : 'add' }); }
const WA = {
  detail() { ui.view = cls().students.length ? 'work' : 'roster'; draw(); }, whome() { goW('home'); }, wback: backW,
  hterm(b) { goW('pick', { f: b.dataset.n }); }, wpaste() { goW('wiz', { f: flow(), p: 'paste' }); },
  wptake() {
    const c = cls(), k = flow(), rows = K.parseTable($('#wpt').value).filter(r => !r.includes('氏名')); let n = 0; const bad = [], keep = []; if (!rows.length) return toast('所見の一覧を貼り付けてください');
    rows.forEach(r => { const s = c.students.find(x => K.norm(x.no) === K.norm(r[0]) && K.norm(x.name) === K.norm(r[1])), t = r.slice(2).filter(Boolean).pop(); if (!s || !t) return bad.push(`${r[0] || ''} ${r[1] || ''}`); if (yText(s, k)) return keep.push(s.name); s.terms[FL[k]] = t; Object.assign(s.out[k], { text: t, status: '確認済み', edited: true, src: [], hash: '' }); n++; });
    alert(`${n}人の所見を取り込みました。` + (keep.length ? `\nもう入力があるため変えなかった人：${keep.join('、')}` : '') + (bad.length ? `\n名簿と合わない、または所見がない行：${bad.slice(0, 10).join('、')}` : '')); if (n) goW('home');
  },
  wsel(b) {
    const s = stu(), id = b.dataset.id; if (id.startsWith('b:')) { const q = s.behav[id.slice(2)]; q.rec = q.rec === false; }
    else if (id.startsWith('p:')) { const [, g, i] = id.split(':'), t = K.splitS(s.terms[g])[+i].replace(/。$/, ''), r = s.recs.find(x => x.w === 'past' && x.term === g && x.ep === t); if (r) s.recs = s.recs.filter(x => x !== r); else s.recs.push(Object.assign(K.newRec(guess(t), g), { ep: t, card: false, w: 'past' })); }
    else { const r = s.recs.find(x => x.id === id); r.rec = !r.rec; } draw();
  },
  wselok() { page('add'); },
  hcard() { goW('pick', { f: 'card' }); }, hrec() { goW('pick', { f: 'rec' }); }, hout() { goW('out', {}); }, wk(b) { if (b.dataset.n !== 'year') ui.list = b.dataset.n; goW('out', { k: b.dataset.n }); },
  s1(b) { const c = cls(); c.school = b.dataset.n; c.grade = 1; ui.w = { i: 0, set: 2 }; draw(); }, s2(b) { const c = cls(); c.grade = +b.dataset.n; if (c.name === '1年1組') c.name = c.grade + '年1組'; ui.w = { i: 0, set: 3 }; draw(); }, s3(b) { cls().type = b.dataset.n; ui.w = { i: 0, set: 4 }; draw(); },
  s4() { A.roster(); if (cls().students.length) goW('home'); },
  wopen(b) { S.stu = b.dataset.id; const s = stu(), k = flow(), o = s.out[k]; if (k === 'rec') return startRec(s); if (isT(k) && !o.text && s.terms[FL[k]].trim()) Object.assign(o, { text: s.terms[FL[k]], status: '確認済み', edited: true }); goW('wiz', { f: k, p: o.text ? 'fix' : 'subject' }); },
  wrec() { ui.w.f = 'rec'; startRec(stu()); },
  wsubj(b) { studyR(stu(), true).name = b.dataset.n; page('kw'); },
  wskips() { const s = stu(), r = studyR(s); if (r) s.recs = s.recs.filter(x => x !== r); page('behav', { i: Math.max(0, wz().i - 1) }); },
  wkw(b) { const r = studyR(stu(), true), n = b.dataset.n; if (r.kws.includes(n)) r.kws = r.kws.filter(x => x !== n); else if (r.kws.length < 2) r.kws.push(n); else return toast('2つまで選べます'); draw(); },
  wbeh(b) { const s = stu(), n = b.dataset.n, on = behN(s); if (isT(flow())) { const r = behR(s, n); if (r) s.recs = s.recs.filter(x => x !== r); else { if (on >= 2) return toast('2つまで選べます'); s.recs.push(Object.assign(K.newRec('behav', FL[flow()]), { kws: [n], w: pre() + 'beh-' + n })); } return draw(); }
    const q = s.behav[n] || {}; if (!q.on && on >= 2) return toast('2つまで選べます'); s.behav[n] = Object.assign({ ep: '', term: '年間', card: true, rec: true }, q, { on: !q.on }); draw(); },
  wact(b) { const s = stu(), n = b.dataset.n, club = n === '部活動', r = actR(s) || tagged(s, pre() + 'act', club ? 'club' : 'tokkatsu', true), same = club ? r.cat === 'club' : r.cat === 'tokkatsu' && r.kws[0] === n; if (!same) Object.assign(r, { cat: club ? 'club' : 'tokkatsu', kws: club ? [] : [n], name: '', role: '', ep: '', theme: '', result: '' }); page('actd'); },
  wnoact() { const s = stu(); s.recs = s.recs.filter(r => r.w !== pre() + 'act'); page('pick'); },
  wex(b) { const t = $('#wtext'), r = wz().p === 'ep' ? studyR(stu(), true) : actR(stu()); r.ep = r.ep === b.dataset.n ? '' : b.dataset.n; t.value = r.ep; $('#wn').textContent = ''; document.querySelectorAll('[data-a=wex]').forEach(x => x.setAttribute('aria-pressed', x.dataset.n === r.ep)); },
  wmore() { page('subject', { i: wz().i + 1 }); },
  wnext() { const p = wz().p, s = stu(); if ((p === 'ep' || p === 'actd') && $('#wn').textContent) return $('#wtext').focus(); if (p === 'kw') return page('ep'); if (p === 'ep') return page('behav'); if (p === 'behav') return page('act'); page('pick'); },
  wfirst() { page('subject', { i: 0 }); },
  wuse(b) { wUse(wz().p === 'pick' ? flow() : 'rec', +b.dataset.n); },
  wok() { const k = wz().p === 'fix' ? flow() : 'rec'; A.confirm(null, null, k); draw(); scrollTo(0, 0); }, wedit() { stu().out[wz().p === 'fix' ? flow() : 'rec'].status = '下書き'; draw(); },
  wadd(b) { const v = b.dataset.n, cat = { past: 'study', care: 'career' }[v] || v, r = tagged(stu(), 'add-' + v, cat, true); if (!K.recFilled(r)) { r.card = false; r.mix = false; r.term = v === 'past' ? '2学期' : v === 'growth' ? '3学期' : '年間'; if (v === 'care') r.kws = ['効果のあった支援・配慮']; if (v === 'career') r.kws = ['職場体験']; if (v === 'award') r.kws = ['資格・検定']; if (v === 'growth') r.name = '1学期'; } page('addd', { a: v }); },
  wawk(b) { tagged(stu(), 'add-award').kws = [b.dataset.n]; draw(); },
  waddok() {
    const s = stu(), v = wz().a, r = tagged(s, 'add-' + v), empty = !AF[v].some(([f]) => r[f].trim()), n = $('#wn'); if (empty) { s.recs = s.recs.filter(x => x !== r); return page('add'); }
    if (v === 'award') { r.ok = $('#wokk').checked; if (!r.ok) return void (n.textContent = '賞状や合格証で確かめたら、下の欄にチェックを入れてください。'); }
    if (v === 'growth' && !(r.theme.trim() && r.ep.trim())) return void (n.textContent = '1学期の姿と今の姿の両方を書いてください。');
    if (['past', 'sogo'].includes(v) && !r.ep.trim()) return void (n.textContent = 'していたことを書いてください。');
    const m = endNote(r.ep) || (v === 'growth' ? endNote(r.theme) : ''); if (m) return void (n.textContent = m); page('add');
  },
  wadone() { page('rpick'); }
};
addEventListener('popstate', e => { const x = e.state; ui.w = x && x.w ? x.w : { i: 0 }; ui.view = x ? x.v : 'home'; if (x && x.st) S.stu = x.st; draw(); });

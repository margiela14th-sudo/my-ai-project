/* 所見作成エンジン（画面に依存しない部分）。外部通信は一切行わない。 */
(function (root) {
'use strict';
const TERMS = ['1学期', '2学期', '3学期', '年間'];
const C = { study: '教科・学習', behav: '行動の記録', person: '人物・長所', tokkatsu: '特別活動', club: '部活動・校外活動', award: '表彰・資格・検定', sogo: '総合的な学習の時間', moral: '道徳', career: '進路指導・その他', sped: '特別支援', growth: '年間の成長', result: '年間の活動実績' };
const CATS = Object.keys(C);
const NAME2CAT = Object.fromEntries(CATS.map(k => [C[k], k]));
// 指導要録の並び（文科省の参考事項の分類）
const REC_CLASS = { study: '各教科・総合的な学習の時間', sogo: '各教科・総合的な学習の時間', tokkatsu: '特別活動の事実及び所見', behav: '行動に関する事項', person: '特徴・特技・部活動・表彰等', career: '進路指導に関する事項', club: '特徴・特技・部活動・表彰等', award: '特徴・特技・部活動・表彰等', growth: '年間の成長に関する事項', result: '年間の成長に関する事項', sped: '必要な指導上の配慮' };
const REC_ORDER = ['study', 'sogo', 'tokkatsu', 'behav', 'career', 'person', 'club', 'award', 'growth', 'result', 'sped'];
const CARD_ORDER = ['study', 'sogo', 'sped', 'tokkatsu', 'behav', 'person', 'club', 'award', 'career', 'result', 'growth'];
const BASE = { study: 20, growth: 19, sped: 18, tokkatsu: 15, award: 14, career: 13, behav: 12, club: 12, sogo: 11, result: 10, person: 8 };
const HAIRYO = ['効果のあった支援・配慮', '効果のあった配慮'];

const z2h = s => String(s == null ? '' : s).replace(/[０-９Ａ-Ｚａ-ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
const norm = s => z2h(s).replace(/[\s　]/g, '');
const count = s => [...String(s || '').replace(/[\r\n]/g, '')].length;
const splitS = s => String(s || '').replace(/\r/g, '').split(/(?<=。)|\n/).map(x => x.trim()).filter(Boolean);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function defaultClass(o) {
  return Object.assign({
    id: uid(), name: '', school: '中', grade: 1, type: '通常学級', year: '',
    set: { cardLimit: 150, recLimit: 200, moralLimit: 100, sogoLimit: 100, cardMode: 2, recMode: 2, recStyle: '文章', recHead: false, maruOnly: true, opener: '', closer: '' },
    students: []
  }, o || {});
}
const newOut = () => ({ text: '', status: '未作成', edited: false, src: [], hash: '', prev: null });
const TERM_OUT = { t1: '1学期', t2: '2学期' };
const OUTS = ['t1', 't2', 'card', 'rec', 'moralC', 'moralR', 'sogoC', 'sogoR'];
const OUT_LABEL = { t1: '1学期の所見', t2: '2学期の所見', card: '学年末の所見（通知表）', rec: '指導要録 総合所見', moralC: '道徳所見（通知表）', moralR: '道徳所見（要録）', sogoC: '総合的な学習（通知表）', sogoR: '総合的な学習（要録）' };
const isRecOut = k => k === 'rec' || k === 'moralR' || k === 'sogoR';
function newStudent(no, name, kana) {
  const out = {}; for (const k of OUTS) out[k] = newOut();
  return { id: uid(), no: String(no == null ? '' : no), name: name || '', kana: kana || '', memo: '', terms: { '1学期': '', '2学期': '', '3学期': '' }, recs: [], behav: {}, out };
}
function newRec(cat, term) {
  return { id: uid(), cat, term: term || '3学期', kws: [], name: '', theme: '', role: '', ep: '', result: '', date: '', card: !['sogo'].includes(cat), rec: true, star: false, ok: false };
}
const recFilled = r => !!((r.kws && r.kws.length) || r.name || r.theme || r.role || r.ep || r.result);

/* ---------- エンジン ---------- */
function Engine(dict) {
  const morph = new Map(dict.morph.map(m => [m[0], m]));
  const maxLen = Math.max(...dict.morph.map(m => m[0].length));

  // 文末を常体・敬体・「〜姿」・連用形へ。判定できないときは ok:false（勝手に補わない）
  function conv1(s) {
    s = s.trim().replace(/[。．.]+$/, '');
    const quoted = s.match(/こと$/) ? null : s;
    if (quoted) for (let n = Math.min(maxLen, s.length); n > 0; n--) {
      const m = morph.get(s.slice(-n));
      if (m) { const h = s.slice(0, -n); return { ok: true, rec: h + m[1], card: h + m[2], sugata: m[3] ? h + m[3] : null, ren: h + m[4] }; }
    }
    return { ok: false, rec: s, card: s, sugata: null, ren: s };
  }
  const conv = t => splitS(t).map(conv1);

  function entry(cat, kw, school) {
    const c = C[cat] || cat;
    return dict.entries.find(e => e.cat === c && e.kw === kw && e.s === school) || dict.entries.find(e => e.cat === c && e.kw === kw && e.s === '共通') || dict.entries.find(e => e.cat === c && e.kw === kw);
  }
  const banned = t => [...dict.ng, ...((dict.custom || []).filter(x => x.type === '使用したくない表現').map(x => x.text))].some(n => n && t.includes(n));
  function phrases(cat, kw, target, school) {
    const e = entry(cat, kw, school); if (!e) return [];
    const mine = (dict.custom || []).filter(x => x.kw === kw && x.text && x.type !== '使用したくない表現' && ((x.type === '指導要録の表現') === (target === 'rec'))).map(x => x.text.replace(/。$/, ''));
    return [...mine, ...(target === 'rec' ? e.r : e.c)].filter(t => t && !banned(t));
  }
  const kwList = (cat, school) => { const seen = new Set(); return dict.entries.filter(e => e.cat === C[cat] && (e.s === '共通' || e.s === school)).filter(e => !seen.has(e.kw) && seen.add(e.kw)); };
  const behavItems = () => { const seen = new Set(); return dict.entries.filter(e => e.cat === C.behav && !seen.has(e.kw) && seen.add(e.kw)); };

  // 2つのキーワードを1文につなぐときの前半（「姿が見られました」は使わない）
  const renSrc = a => { const b = a.filter(x => !/姿が/.test(x) && conv1(x).ok).map(x => conv1(x).rec); return b.find(x => !/ていた$/.test(x)) || b[0]; };
  // 結果の語を述語にする（書かれた結果だけを使う）
  function resultPred(theme, result, kw) {
    const t = theme.trim(), r = result.trim().replace(/。$/, '');
    if (kw === '資格・検定') return (t || r) ? `${t}${r}を取得した` : '';
    if (!r) return !t ? '' : kw === '表彰' ? `${t}で表彰を受けた` : `${t}に出場した`;
    const p = t ? t + 'で' : '';
    const c = conv1(r);
    if (/(優勝|入賞|入選)$/.test(r)) return p + r + 'した';
    if (/賞$/.test(r)) return p + r + 'を受賞した';
    if (/(\d|[０-９一二三四五六七八九十])(位|等)$/.test(r)) return p + r + 'となった';
    if (/(出場|参加)$/.test(r)) return t ? t + 'に' + r + 'した' : r + 'した';
    if (c.ok) return p + c.rec;
    return p + r + 'の成績を収めた';
  }
  const bodyKai = l => /(委員会|児童会|生徒会|部|係|班|クラブ)$/.test(l);

  // 1つの記録 → 文の材料（units）。入力に無い事実は加えない。
  function recUnits(r, target, env) {
    const card = target === 'card', school = env.school, S = [], flags = [];
    let scene = ''; const cat = r.cat, name = (r.name || '').trim(), theme = (r.theme || '').trim().replace(/^[「『]|[」』]$/g, ''), role = (r.role || '').trim();
    const eps = conv(r.ep), kws = r.kws || [], kw = kws[0] || '';
    const pushEp = () => eps.forEach(c => { S.push({ c }); if (!c.ok) flags.push('文末を述語に'); });
    if (cat === 'growth') {
      if (!theme || !eps.length) return { units: [], flags: ['以前の姿と現在の姿の両方が必要'] };
      const b = conv1(theme), from = name || '1学期', to = r.term === '年間' ? '年度末' : r.term;
      const h = card ? `${from}は${b.card}が、${to}には` : `${from}は${b.rec}が、${to}には`;
      if (!b.ok) flags.push('以前の姿の文末を述語に');
      const u = eps.map((c, i) => ({ scene: i ? '' : h, preds: [{ c: { ...c, sugata: null } }] })); if (!eps[0].ok) flags.push('文末を述語に');
      return { units: [{ scene: h, preds: u.map(x => x.preds[0]), noMerge: true }], flags };
    }
    if (cat === 'study') {
      if (name) scene = theme ? (card ? `${name}の「${theme}」の学習では、` : `${name}の「${theme}」では、`) : `${name}の授業では、`;
      else if (theme) scene = `「${theme}」の学習では、`;
      else if (!eps.length) scene = '授業では、';
      if (name && eps.length && eps[0].rec.startsWith(name)) scene = '';
    } else if (cat === 'tokkatsu' || cat === 'club') {
      const dflt = { '体育祭・運動会': school === '小' ? '運動会' : '体育祭', '児童会・生徒会': school === '小' ? '児童会' : '生徒会', '専門委員会': school === '小' ? '委員会活動' : '専門委員会', 'ボランティア': 'ボランティア活動', '合唱': '合唱' };
      const label = name || (cat === 'tokkatsu' ? (dflt[kw] || kw) : ''), th = theme && cat === 'tokkatsu' ? `「${theme}」` : '';
      const selfRole = label === '学級委員';
      const roleText = selfRole ? (role || '学級委員') : role;
      const pre = selfRole ? '' : !label ? '' : bodyKai(label) && !th ? label + 'の' : label + th + 'では、';
      const roleInEp = roleText && eps.length && eps[0].rec.includes(roleText);
      if (eps.length) scene = roleText && !roleInEp ? `${pre}${roleText}として、` : roleInEp ? (selfRole || !label || eps[0].rec.includes(label) ? '' : label + th + 'では、') : label && !eps[0].rec.startsWith(label) ? `${label}${th}では、` : '';
      else if (roleText) S.push({ c: conv1(`${pre}${roleText}を務めた`) });
      else if (name && cat === 'tokkatsu') S.push({ c: conv1(bodyKai(name) ? `${name}の活動に取り組んだ` : `${name}${th}に取り組んだ`) });
      else if (name && cat === 'club' && !r.result && !theme && !kws.length) S.push({ c: conv1(`${name}に所属した`) });
      else if (cat === 'club' && name && kws.includes('活動への取組')) scene = `${name}では、`;
      if (cat === 'club' && (theme || r.result)) {
        const p = resultPred(theme, r.result || '', '大会');
        pushEp(); if (p) S.push({ c: { ...conv1(p), sugata: null } });
        if (!eps.length && name && !roleText) scene = `${name}では、`;
        return { units: S.length ? [{ scene, preds: S }] : [], flags };
      }
    } else if (cat === 'award') {
      if (!r.ok) return { units: [], flags: ['「事実を確認済み」にチェックが必要'] };
      const p = resultPred(theme || name, r.result || '', kw || '表彰');
      if (p) S.push({ c: { ...conv1((!card && r.date ? r.date + 'に、' : '') + p), sugata: null } });
      pushEp(); return { units: S.length ? [{ scene: '', preds: S }] : [], flags };
    } else if (cat === 'sogo') {
      const head = env.separate ? '' : '総合的な学習の時間では、';
      scene = theme ? `${head}「${theme}」をテーマに、` : head;
    } else if (cat === 'moral') scene = theme ? (card ? `「${theme}」について考える学習では、` : `「${theme}」の学習では、`) : '道徳の学習では、';
    else if (cat === 'career') {
      if (HAIRYO.includes(kw)) { if (theme) S.push({ c: conv1(`${theme}が効果的だった`) }); pushEp(); return { units: S.length ? [{ scene: '', preds: S }] : [], flags }; }
      if (kw === '職場体験') scene = name ? `${name}での職場体験では、` : eps.length ? '職場体験では、' : '';
      else if (kw === '進路学習') scene = theme ? `「${theme}」の進路学習では、` : eps.length ? '進路学習では、' : '';
      if (!eps.length && name && kw === '職場体験') { return { units: [{ scene: '', preds: [{ c: conv1(`${name}での職場体験に参加した`) }] }], flags }; }
    } else if (cat === 'sped') {
      if (HAIRYO.includes(kw)) { if (theme) S.push({ c: conv1(`${theme}が効果的だった`) }); pushEp(); return { units: S.length ? [{ scene: '', preds: S }] : [], flags }; }
      if (kw === '個別の目標') scene = theme ? `「${theme}」を目標に、` : '';
      else if (kw === '支援方法と本人の変容') scene = theme ? `${theme}により、` : '';
      else if (kw === '自立活動') scene = theme ? `自立活動の「${theme}」では、` : '自立活動では、';
      else if (kw === '交流及び共同学習') scene = name ? `${name}での交流及び共同学習では、` : '交流及び共同学習では、';
      if (!eps.length) return { units: [], flags: ['本人の姿の入力が必要'] };
    }
    if (eps.length) {
      // エピソード自体が場面から始まるときは、場面を重ねない
      if (!name && !theme && /^[^、]{1,24}(では|には|として|時は|時には)、/.test(eps[0].rec)) scene = '';
      pushEp();
      // かんたん画面：選んだキーワードをエピソードの前に1つだけ添える（内容が重なるときは添えない）
      if (r.mix && !env.v && cat === 'study' && eps[0].ok) { const src = (k, f) => { const x = renSrc(f); return x && !/[てで]い[たる]$/.test(x) ? x : entry(cat, k, school).r[0]; }, k = kws.find(k => { const e = entry(cat, k, school), f = phrases(cat, k, target, school); return e && !e.ep && f.length && !eps[0].rec.includes(k.slice(0, 2)) && dice(src(k, f), eps[0].rec) < 0.3; });
        if (k) { const f = conv1(src(k, phrases(cat, k, target, school))).ren + '、', c = S[0].c; S[0] = { c: { ...c, rec: f + c.rec, card: f + c.card, sugata: null, ren: f + c.ren } }; } }
      return { units: [{ scene, preds: S }], flags };
    }
    if (S.length) return { units: [{ scene: '', preds: S }], flags };
    // キーワードのみ：辞書の「事実を広げない」表現を使う。相性の悪い組合せは同じ文に入れない
    const usable = kws.filter(k => { const e = entry(cat, k, school); if (e && e.ep) { flags.push(`「${k}」は具体的な内容の入力が必要`); return false; } return phrases(cat, k, target, school).length; });
    const used = [], units = [];
    for (const k of usable) { if (used.some(o => (entry(cat, o, school).avoid || []).includes(k) || (entry(cat, k, school).avoid || []).includes(o))) { flags.push(`「${k}」は似た表現があるため省略`); continue; } used.push(k); }
    for (let i = 0; i < used.length; i += 2) {
      units.push({ scene, preds: [], kwPreds: used.slice(i, i + 2).map(k => ({ p: phrases(cat, k, target, school), ren: renSrc(phrases(cat, k, target, school)) || phrases(cat, k, 'rec', school)[0] || '' })), kwOnly: true });
    }
    return { units, flags };
  }

  function modeOk(mode, r) {
    if (mode === 1) return r.cat !== 'growth' && (r.term === '3学期' || r.term === '年間');
    if (mode === 2) return r.term === '3学期' || r.term === '年間' || r.cat === 'growth';
    return true;
  }
  function recModeOk(mode, r) { return mode === 1 ? (r.term === '3学期' || r.term === '年間') : mode === 3 ? !!r.star : true; }

  // 児童生徒1人の材料をすべて集める
  function collect(stu, cls, target, only, v, term) {
    const env = { school: cls.school, v, separate: !!only }, units = [], issues = [];
    const mode = target === 'card' ? cls.set.cardMode : cls.set.recMode;
    const add = (r, label, extra) => {
      const { units: us, flags } = recUnits(r, target, env);
      flags.forEach(f => issues.push({ id: r.id, label, msg: f }));
      us.forEach((u, i) => units.push(Object.assign(u, { id: r.id + (i ? '#' + i : ''), rid: r.id, cat: r.cat, term: r.term, label, star: r.star,
        score: BASE[r.cat] + (r.star ? 100 : 0) + (u.kwOnly ? 0 : 30) + (r.term === '3学期' ? 5 : 0) - (u.kwOnly && r.cat === 'person' ? 5 : 0) - i * 12 }, extra)));
    };
    for (const r of stu.recs) {
      if (!recFilled(r)) continue;
      const label = `${C[r.cat]}：${[r.name, r.theme, (r.kws || []).join('・')].filter(Boolean)[0] || (r.ep || '').slice(0, 12)}`;
      if (only) { if (r.cat === only) add(r, label); continue; }
      if (r.cat === 'moral') continue;
      if (!r[target]) continue;
      if (term) { if (r.term === term && r.cat !== 'growth') add(r, label, r.cat === 'behav' && !r.ep ? { maru: true } : {}); continue; }
      if (!(target === 'card' ? modeOk(mode, r) : recModeOk(mode, r))) continue;
      add(r, label, r.cat === 'behav' && !r.ep ? { maru: true } : {});
    }
    if (!only) for (const e of behavItems()) {
      const b = stu.behav[e.kw]; if (!b || !b.on || b[target] === false) continue;
      const r = { id: 'b:' + e.kw, cat: 'behav', term: b.term || '年間', kws: [e.kw], ep: b.ep || '', star: !!b.star };
      if (term ? r.term !== term : !(target === 'card' ? modeOk(mode, r) : recModeOk(mode, r))) continue;
      if (!b.ep && !cls.set.maruOnly) continue;
      if (!b.ep && !e.c.length) { issues.push({ id: r.id, label: e.kw, msg: '文例が未登録のため、具体的な場面の入力が必要' }); continue; }
      add(r, `行動の記録○：${e.kw}`, b.ep ? {} : { maru: true });
    }
    // 要録に通知表特有の呼びかけ・激励を入れない
    if (target === 'rec') for (let i = units.length - 1; i >= 0; i--) if (units[i].preds.some(p => ENCOURAGE.test(p.c.rec))) { issues.push({ id: units[i].rid, label: units[i].label, msg: '激励・呼びかけの表現を含むため要録には使わない' }); units.splice(i, 1); }
    units.forEach(u => { if (u.maru) u.score -= 10; });
    return { units, issues };
  }
  const ENCOURAGE = /(期待し|楽しみ(です|だ|にして)|ください|ましょう|でしょう|てほしい|願って|頑張ろう|がんばろう|(これからも|今後|来年度も?|次の学年).*応援|応援してい(る|ます)(。|$))/;

  const big = s => { const t = norm(s).replace(/[、。「」・]/g, ''), a = new Set(); for (let i = 0; i < t.length - 1; i++) a.add(t.slice(i, i + 2)); return a; };
  function dice(a, b) { const A = a instanceof Set ? a : big(a), B = b instanceof Set ? b : big(b); if (!A.size || !B.size) return 0; let n = 0; A.forEach(x => { if (B.has(x)) n++; }); return 2 * n / (A.size + B.size); }
  const plain = u => u.scene + (u.preds.map(p => p.c.rec).join('') || u.kwPreds.map(k => k.ren).join(''));

  const endOf = s => /姿が見られました$/.test(s) ? 'sugata' : /ています$/.test(s) ? 'teiru' : /ていました$/.test(s) ? 'teita' : 'mashita';
  // 選んだ材料を文章にする
  function render(units, target, v, seed, o) {
    const card = target === 'card', out = []; let prevEnd = '', prevScene = null, conn = 0, prevUsed = new Set();
    const endings = card ? [...(dict.endings || []), ...((dict.custom || []).filter(x => x.type === 'よく使う文末' && x.text && !x.kw).map(x => x.text.replace(/^[〜～]/, '').replace(/。$/, '')))].filter(e => /^姿/.test(e)) : [];
    units.forEach((u, idx) => {
      let sents = [];
      if (u.kwPreds) {
        const last = u.kwPreds[u.kwPreds.length - 1], n = last.p.length; let pick = last.p[(seed + v + idx) % n];
        for (let i = 0; i < n; i++) { const c = last.p[(seed + v + idx + i) % n]; if (endOf(c) !== prevEnd && !prevUsed.has(c)) { pick = c; break; } }
        prevUsed.add(pick);
        const head = u.kwPreds.length > 1 ? conv1(u.kwPreds[0].ren).ren + '、' : '';
        sents = [head + pick];
      } else u.preds.forEach((p, i) => {
        if (!card) return sents.push(p.c.rec);
        const canS = p.c.ok && p.c.sugata && endings.length && ['study', 'behav', 'person', 'sogo'].includes(u.cat) && i === u.preds.length - 1;
        sents.push(canS && prevEnd !== 'sugata' && (seed + v + idx) % 2 === 0 ? p.c.sugata + endings[(seed + v) % endings.length] : p.c.card);
      });
      const prev = out[out.length - 1];
      const same = prev && prev.scene && !(o.bullets && prev.sents[0].includes('、') && count(prev.scene + prev.renBase + sents[0]) > 75) && prev.scene === u.scene && !u.noMerge && !prev.noMerge;
      if (same && prev.sents.length === 1 && prev.renBase && count(prev.scene + prev.renBase + sents[0]) <= 75) {
        prev.sents = [prev.renBase + '、' + sents[0], ...sents.slice(1)]; prev.renBase = ''; prev.src.push(u.rid);
      } else {
        let scene = u.scene;
        if (same && !o.bullets) { scene = ''; if (card && !conn) { scene = 'また、'; conn++; } }
        else if (card && !same && !scene && idx > 0 && !conn && !u.noMerge) { const c = (dict.connectors.card || [])[0] || ''; scene = c; if (c) conn++; }
        const ren = u.kwPreds ? conv1(u.kwPreds.map((k, i) => i < u.kwPreds.length - 1 ? conv1(k.ren).ren + '、' : k.ren).join('')) : u.preds[0].c;
        out.push({ scene, sents, cat: u.cat, src: [u.rid], noMerge: u.noMerge, renBase: ren.ok && sents.length === 1 && !(u.kwPreds && u.kwPreds.length > 1) ? ren.ren : '' });
        if (same) out[out.length - 1].scene = scene;
      }
      prevEnd = endOf(sents[sents.length - 1]);
    });
    const items = out.map(x => ({ cat: x.cat, src: x.src, text: x.scene + x.sents.join('。') + '。' }));
    let text;
    if (!card && o.bullets) {
      const lines = []; let h = '';
      items.forEach(i => { const c = REC_CLASS[i.cat]; if (o.head && c && c !== h) { lines.push('【' + c + '】'); h = c; } lines.push('・' + i.text); });
      text = lines.join('\n');
    } else text = (card && o.opener ? o.opener : '') + items.map(i => i.text).join('');
    return { text, items };
  }

  // 所見を1案つくる。outKey: card/rec/moralC/... v: 案の番号(0,1,2)
  function generate(stu, cls, outKey, v = 0) {
    const target = isRecOut(outKey) ? 'rec' : 'card', only = outKey.startsWith('moral') ? 'moral' : outKey.startsWith('sogo') ? 'sogo' : null;
    const set = cls.set, limit0 = +(only ? set[only + 'Limit'] : set[target + 'Limit']) || 9999, { units, issues } = collect(stu, cls, target, only, v, TERM_OUT[outKey]);
    // 案3は短めの案
    const limit = v === 2 ? Math.min(Math.floor(limit0 * 0.7), units.length > 1 ? Math.floor(generate(stu, cls, outKey, 0).n * 0.8) : limit0) : limit0;
    const seed = parseInt(z2h(stu.no), 10) || 0, order = target === 'card' ? CARD_ORDER : REC_ORDER;
    const o = { bullets: target === 'rec' && !only && set.recStyle === '箇条書き', head: set.recHead, opener: only ? '' : set.opener };
    // 分類→学期の順。同じ教科・活動の文は隣り合わせにする
    const ti = u => TERMS.indexOf(u.term), sort = a => { const m = {}; a.forEach(u => { const k = u.cat + u.scene; m[k] = Math.min(m[k] === undefined ? 9 : m[k], ti(u)); }); return a.slice().sort((x, y) => (order.indexOf(x.cat) - order.indexOf(y.cat)) || (m[x.cat + x.scene] - m[y.cat + y.scene]) || (x.scene < y.scene ? -1 : x.scene > y.scene ? 1 : 0) || (ti(x) - ti(y))); };
    const pool = units.map((u, i) => ({ ...u, sc: u.score + (v && !u.star ? ((i + v) % 3) * 16 : 0), g: big(plain(u)) }));
    const chosen = [], dropped = [], dup = [];
    while (pool.length) {
      pool.sort((a, b) => (b.sc - 14 * chosen.filter(c => c.cat === b.cat).length) - (a.sc - 14 * chosen.filter(c => c.cat === a.cat).length));
      const u = pool.shift();
      if (chosen.some(c => dice(c.g, u.g) >= 0.72)) { dup.push(u); continue; }
      const t = render(sort([...chosen, u]), target, v, seed, o);
      if (count(t.text) <= limit) chosen.push(u); else dropped.push(u);
    }
    let over = false;
    if (!chosen.length && dropped.length) { chosen.push(dropped.shift()); over = chosen[0] && count(render(chosen, target, v, seed, o).text) > limit0; }
    const r = render(sort(chosen), target, v, seed, o); let text = chosen.length ? r.text : '';
    if (text && target === 'card' && !only && set.closer && count(text + set.closer) <= limit) text += set.closer;
    return { text, items: r.items, src: [...new Set(chosen.map(c => c.rid))], used: chosen.map(c => c.label), dropped: dropped.map(c => c.label), dup: dup.map(c => c.label), maru: chosen.filter(c => c.maru).map(c => c.label), over, issues, n: count(text), limit: limit0 };
  }
  // 文章の種類ごとに、使う記録だけで変更を見分ける
  const usedBy = (key, cls, r) => TERM_OUT[key] ? r.term === TERM_OUT[key] && r.card !== false : key.startsWith('moral') ? r.cat === 'moral' : key.startsWith('sogo') ? r.cat === 'sogo' : r.cat !== 'moral' && (key === 'rec' ? r.rec !== false : r.card !== false && modeOk(cls.set.cardMode, r));
  const hash = (stu, cls, key) => { const both = /^(moral|sogo)/.test(key), s = JSON.stringify([stu.recs.filter(r => recFilled(r) && usedBy(key, cls, r)).map(r => [r.cat, r.term, r.kws, r.name, r.theme, r.role, r.ep, r.result, r.date, both && !!r.card, both && !!r.rec, !!r.star, !!r.ok]), Object.keys(stu.behav).filter(k => stu.behav[k].on && usedBy(key, cls, { cat: 'behav', term: '年間', ...stu.behav[k] })).sort().map(k => { const b = stu.behav[k]; return [k, b.ep || '', b.term || '年間', !!b.star]; })]); let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return 'b' + '-' + h.toString(36); };

  /* ---------- 確認・校正 ---------- */
  const ROLES = ['副委員長', '委員長', '副部長', '部長', '学級委員', '副班長', '班長', '副会長', '生徒会長', '児童会長', '会長', '書記', '会計', 'キャプテン', 'リーダー', '実行委員', '指揮者', '伴奏者', '司会'];
  const GROWTH = /(成長し|向上し|上達し|伸び(まし|た|て)|高まり|深まり|ようになり|ようになっ)/;
  const NUM = /([0-9]+|[一二三四五六七八九十]+|準)(級|位|段|等賞|冠)/g;
  function facts(stu, key) {
    const p = []; stu.recs.forEach(r => { if (recFilled(r)) p.push(C[r.cat], r.name, r.theme, r.role, r.ep, r.result, r.date, ...(r.kws || [])); });
    Object.entries(stu.behav).forEach(([k, b]) => { if (b && b.on) p.push(k, b.ep); });
    return norm(p.join('｜') + '｜' + Object.keys(stu.terms).filter(t => t !== TERM_OUT[key] || !stu.recs.some(r => recFilled(r) && r.term === t)).map(t => stu.terms[t]).join('｜'));
  }
  const surname = n => { const m = String(n).trim().split(/[\s　]+/); return m.length > 1 ? m[0] : ''; };
  function check(stu, cls, outKey, roster) {
    const o = stu.out[outKey], t = o.text || '', res = [], rec = isRecOut(outKey), only = outKey.startsWith('moral') ? 'moral' : outKey.startsWith('sogo') ? 'sogo' : null;
    const add = (lv, k, m) => res.push({ lv, k, m });
    if (!t.trim()) { add('info', '未入力', '文章がまだありません。'); return res; }
    const limit = +(only ? cls.set[only + 'Limit'] : cls.set[(rec ? 'rec' : 'card') + 'Limit']) || 9999, n = count(t);
    if (n > limit) add('err', '文字数超過', `${n}字です。設定の${limit}字を${n - limit}字超えています（文章は切断していません）。`);
    // 氏名
    const nt = norm(t), own = norm(stu.name);
    for (const s of roster) {
      if (s.id === stu.id || norm(s.name) === own) continue;
      const f = norm(s.name), sn = norm(surname(s.name));
      if (f && nt.includes(f)) add('err', '氏名の取り違え', `他の児童生徒の氏名「${s.name}」が含まれています。`);
      else if (sn && sn !== norm(surname(stu.name)) && ((sn.length >= 2 && new RegExp(sn + '(さん|くん|君|ちゃん|様)').test(nt)) || (sn.length === 1 && new RegExp('(^|[、。])' + sn + '(さん|くん|君)').test(nt)))) add('err', '氏名の取り違え', `「${sn}さん」は他の児童生徒の可能性があります。`);
    }
    // 文体
    const ss = splitS(t.replace(/【[^】]*】/g, '')).map(s => s.replace(/^・/, ''));
    const bad = ss.filter(s => { const e = s.replace(/[。！!？?」]+$/, ''); const polite = /(です|ます|ました|でした|ません|ましょう|ください|でしょう)$/.test(e); return rec ? polite : !polite; });
    if (bad.length) add('err', '敬体・常体', (rec ? '敬体（です・ます）の文があります：' : '敬体になっていない文があります：') + bad.map(s => '「' + s.slice(-14) + '」').join(''));
    if (rec && ENCOURAGE.test(t)) add('err', '要録の表現', '激励・呼びかけの表現が含まれています。');
    // 繰り返し
    const ends = {}; ss.forEach(s => { const e = s.replace(/。$/, '').slice(-7); if (e.length === 7) ends[e] = (ends[e] || 0) + 1; });
    Object.entries(ends).filter(([, c]) => c >= 3).forEach(([e, c]) => add('warn', '同一表現の繰り返し', `文末「${e}」が${c}回あります。`));
    for (const c of ['また、', 'さらに、', 'そして、', '特に、']) { const k = t.split(c).length - 1; if (k >= 2) add('warn', '接続詞の多用', `「${c}」が${k}回あります。`); }
    const nb = norm(t.replace(/【[^】]*】/g, '。').replace(/・/g, '。')), seen = new Set(), rep = new Set(); for (let i = 0; i + 9 <= nb.length; i++) { const g = nb.slice(i, i + 9); if (/[。、]/.test(g)) continue; if (seen.has(g)) rep.add(g); seen.add(g); }
    const reps = [...rep].filter(g => !ends[g.slice(-7)]); if (reps.length) add('warn', '同じ活動の重複', `同じ語句が2回以上あります：「${reps[0]}」`);
    for (let i = 0; i < ss.length; i++) for (let j = i + 1; j < ss.length; j++) if (count(ss[i]) > 12 && dice(ss[i], ss[j]) >= 0.72) add('warn', '同じ活動の重複', `${i + 1}文目と${j + 1}文目の内容が似ています。`);
    // 表現
    const myNg = (dict.custom || []).filter(x => x.type === '使用したくない表現' && x.text).map(x => x.text);
    [...new Set([...dict.ng, ...myNg])].filter(x => t.includes(x)).forEach(x => add('warn', '使用を避ける表現', `「${x}」が含まれています。`));
    dict.negative.filter(x => t.includes(x)).forEach(x => add('warn', '否定的な表現', `「${x}」が含まれています。`));
    dict.absolute.filter(x => t.includes(x)).forEach(x => add('warn', '断定的な表現', `「${x}」が含まれています。`));
    if (/[、,]{2}|[。]{2}|、。|。、|^[、。]|「」/.test(t)) add('err', '句読点', '句読点の連続や、空のかぎ括弧があります。');
    if (!/[。」】]$/.test(t.trim())) add('warn', '句読点', '文章の最後に「。」がありません。');
    ss.forEach((s, i) => { if (count(s) > 85) add('warn', '句読点', `${i + 1}文目が${count(s)}字と長くなっています。`); else if (count(s) > 45 && !s.includes('、')) add('warn', '句読点', `${i + 1}文目に読点がありません。`); });
    // 記録のない事実
    const F = facts(stu, outKey), miss = new Set();
    for (const m of t.matchAll(/「([^」]+)」/g)) if (!F.includes(norm(m[1]))) miss.add(m[1]);
    for (const m of nt.matchAll(NUM)) if (!F.includes(m[0])) miss.add(m[0]);
    let nt2 = nt; ROLES.forEach(r => { if (nt2.includes(r)) { if (!F.includes(r)) miss.add(r); nt2 = nt2.split(r).join('□'); } });
    for (const s of SUBJECTS.all) if (new RegExp('(^|[、。・はも】])' + s + '(の授業|では|の学習|の「|において)').test(nt) && !F.includes(s)) miss.add(s);
    for (const m of nt.matchAll(/[ァ-ヶー一-龠]{2,}(部|委員会|係|大会|検定|コンクール|賞)(?=[のでにをがはと、])/g)) if (!F.includes(m[0]) && !/(全部|一部|内部|外部|本部|関係|専門委員会|大会)$/.test(m[0])) miss.add(m[0]);
    for (const [w, re] of [['合唱', /合唱/], ['文化祭', /文化祭/], ['職場体験', /職場体験/], ['体育祭', /体育祭/], ['運動会', /運動会/], ['ボランティア', /ボランティア/], ['生徒会', /生徒会/], ['児童会', /児童会/]]) if (re.test(nt) && !F.includes(w)) miss.add(w);
    if (miss.size) add('err', '記録のない事実', `入力した記録に見当たらない語があります：${[...miss].map(x => '「' + x + '」').join('')}`);
    const growthRec = stu.recs.some(r => r.cat === 'growth' && r.theme && r.ep);
    if (GROWTH.test(t) && !growthRec) add('warn', '変化の根拠', '「成長した」「～ようになった」などの表現があります。「年間の成長」に以前の姿と現在の姿を記録すると、根拠を残せます。');
    if (o.hash && /^b-/.test(o.hash) && o.hash !== hash(stu, cls, outKey)) add('warn', '記録の変更', '文章を作成した後に、記録が変更されています。');
    if (o.src && o.src.some(id => id.startsWith('b:') && !(stu.behav[id.slice(2)] || {}).on)) add('err', '行動の記録', '○を外した項目が文章に使われています。');
    if (o.src && o.src.some(id => id.startsWith('b:') && !(stu.behav[id.slice(2)] || {}).ep)) add('info', '○のみの項目', '具体的な場面の入力がない「○」の項目を使っています。実際の姿と合うか確かめてください。');
    // 前の学期と同じ文になっていないか
    if (['t2', 'card'].includes(outKey)) for (const [k, tm] of Object.entries(TERM_OUT)) if (k !== outKey) { const b = stu.out[k].text || stu.terms[tm]; if (b && dice(b, t) >= 0.8) add('warn', '前の学期との重複', `${tm}の所見とよく似ています。`); }
    // 通知表と要録の矛盾
    const pair = { card: 'rec', rec: 'card', moralC: 'moralR', moralR: 'moralC', sogoC: 'sogoR', sogoR: 'sogoC' }[outKey], q = pair ? norm(stu.out[pair].text) : '';
    if (q) {
      const A = [...nt.matchAll(NUM)], B = [...q.matchAll(NUM)];
      A.forEach(a => { if (B.length && !q.includes(a[0])) { const b = B.find(x => x[2] === a[2] && !nt.includes(x[0])); if (b) add('err', '通知表と要録の矛盾', `この文章は「${a[0]}」、もう一方は「${b[0]}」です。`); } });
      for (const base of ['部長', '委員長', '班長', '会長']) { const f = s => s.includes('副' + base) ? '副' + base : s.includes(base) ? base : ''; const a = f(nt), b = f(q); if (a && b && a !== b) add('err', '通知表と要録の矛盾', `この文章は「${a}」、もう一方は「${b}」です。`); }
    }
    return res;
  }
  // 学級全体：酷似・同姓同名・未入力
  function classCheck(cls, outKey) {
    const L = cls.students.filter(s => (s.out[outKey].text || '').trim()).map(s => ({ s, g: big(s.out[outKey].text) })), sim = [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const d = dice(L[i].g, L[j].g); if (d >= 0.8) sim.push([L[i].s, L[j].s, d]); }
    return sim.sort((a, b) => b[2] - a[2]);
  }
  function rosterIssues(students) {
    const nm = {}, no = {}, r = [];
    students.forEach(s => { (nm[norm(s.name)] = nm[norm(s.name)] || []).push(s); (no[norm(s.no)] = no[norm(s.no)] || []).push(s); });
    Object.values(nm).filter(a => a.length > 1 && a[0].name).forEach(a => r.push(`同姓同名：${a[0].name}（出席番号 ${a.map(s => s.no).join('、')}）。出席番号で区別しています。`));
    Object.values(no).filter(a => a.length > 1).forEach(a => r.push(`出席番号の重複：${a[0].no || '（空欄）'}番（${a.map(s => s.name).join('、')}）`));
    return r;
  }
  return { conv1, conv, entry, kwList, behavItems, generate, check, classCheck, rosterIssues, hash, dice, recUnits, dict };
}

const SUBJECTS = {
  小: ['国語', '社会', '算数', '理科', '生活', '音楽', '図画工作', '家庭', '体育', '外国語', '外国語活動'],
  中: ['国語', '社会', '数学', '理科', '音楽', '美術', '保健体育', '技術・家庭', '英語'],
  支: ['日常生活の指導', '生活単元学習', '作業学習', '自立活動']
};
SUBJECTS.all = [...new Set([...SUBJECTS.小, ...SUBJECTS.中, ...SUBJECTS.支, '図工', '道徳'])];

/* ---------- CSV（共通仕様） ---------- */
const CSV = {
  rec: ['出席番号', '氏名', '学期', '分類', 'キーワード', '教科・活動名', '単元・テーマ', '役割', '具体的エピソード', '結果', '日付', '通知表', '指導要録', '重要', '確認済'],
  term: ['出席番号', '氏名', '1学期の所見・記録', '2学期の所見・記録', '3学期の所見・記録', '以前の時期', '以前の姿', '現在の姿', '年間の活動実績'],
  matrix: ['出席番号', '氏名', '教科1', '学習キーワード1', '教科2', '学習キーワード2', '人物キーワード', '特別活動', '役割'],
  moral: ['出席番号', '氏名', '道徳の主題', '道徳キーワード', '道徳エピソード', '総合のテーマ', '総合キーワード', '総合エピソード']
};
const esc = v => { v = String(v == null ? '' : v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const toCSV = rows => '\ufeff' + rows.map(r => r.map(esc).join(',')).join('\r\n') + '\r\n';
function parseTable(text) {
  text = String(text).replace(/^\ufeff/, ''); const d = text.split('\n')[0].includes('\t') || (text.includes('\t') && !text.includes(',')) ? '\t' : ',';
  const rows = []; let row = [], c = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"' && c === '') q = true;
    else if (ch === d) { row.push(c); c = ''; }
    else if (ch === '\n') { row.push(c); rows.push(row); row = []; c = ''; }
    else if (ch !== '\r') c += ch;
  }
  if (c !== '' || row.length) { row.push(c); rows.push(row); }
  return rows.map(r => r.map(x => x.trim())).filter(r => r.some(x => x));
}
const behavOut = b => b.ep || '';
function exportRec(cls, eng) {
  const rows = [CSV.rec];
  cls.students.forEach(s => {
    s.recs.filter(recFilled).forEach(r => rows.push([s.no, s.name, r.term, C[r.cat], (r.kws || []).join('／'), r.name, r.theme, r.role, r.ep, r.result, r.date, r.card ? '○' : '', r.rec ? '○' : '', r.star ? '○' : '', r.ok ? '○' : '']));
    eng.behavItems().forEach(e => { const b = s.behav[e.kw]; if (b && b.on && b.ep) rows.push([s.no, s.name, b.term || '年間', C.behav, e.kw, '', '', '', behavOut(b), '', '', b.card === false ? '' : '○', b.rec === false ? '' : '○', b.star ? '○' : '', '']); });
  });
  return rows;
}
const exportTerm = cls => [CSV.term, ...cls.students.map(s => { const g = s.recs.find(r => r.cat === 'growth' && r.theme) || {}; return [s.no, s.name, s.terms['1学期'], s.terms['2学期'], s.terms['3学期'], g.theme ? g.name || '1学期' : '', g.theme || '', g.ep || '', s.recs.filter(r => r.cat === 'result').map(r => r.ep).join('')]; })];
// ④は「エピソードのないキーワードだけの記録」と○を載せる（エピソードは⑤に載るため二重にしない）
function exportMatrix(cls, eng) {
  const B = eng.behavItems().map(e => e.kw);
  return [[...CSV.matrix, ...B], ...cls.students.map(s => {
    const now = s.recs.filter(r => !['1学期', '2学期'].includes(r.term)), k = now.filter(r => r.cat === 'study' && r.kws.length && !r.ep), p = now.find(r => r.cat === 'person' && r.kws.length && !r.ep), t = now.find(r => r.cat === 'tokkatsu' && r.kws.length && !r.ep);
    return [s.no, s.name, k[0] ? k[0].name : '', k[0] ? k[0].kws[0] : '', k[1] ? k[1].name : '', k[1] ? k[1].kws[0] : '', p ? p.kws[0] : '', t ? t.kws[0] : '', t ? t.role : '', ...B.map(b => (s.behav[b] || {}).on ? '○' : '')];
  })];
}
const exportMoral = cls => [CSV.moral, ...cls.students.map(s => { const m = s.recs.find(r => r.cat === 'moral') || {}, g = s.recs.find(r => r.cat === 'sogo') || {}; return [s.no, s.name, m.theme, (m.kws || [])[0], m.ep, g.theme, (g.kws || [])[0], g.ep]; })];

const yes = v => /^(○|◯|〇|1|true|TRUE|はい|レ|✓)$/.test(v || '');
// 共通CSVの読み込み。見出し行で種類を自動判別し、番号と氏名の両方が一致した人だけに反映する
function importTable(cls, text, eng) {
  const rows = parseTable(text), rep = { kind: '', added: 0, skipped: [], dup: 0 };
  const hi = rows.findIndex(r => r.includes('出席番号') && r.includes('氏名') && r.length > 2);
  if (hi < 0) { rep.kind = 'error'; rep.skipped.push('見出し行（出席番号・氏名…）が見つかりません。見出しを含めて貼り付けてください。'); return rep; }
  const H = rows[hi], ix = h => H.indexOf(h), g = (r, h) => ix(h) < 0 ? '' : (r[ix(h)] || '');
  rep.kind = ix('分類') >= 0 ? '記録（⑤）' : ix('以前の姿') >= 0 || ix('1学期の所見・記録') >= 0 ? '学期別記録（③）' : ix('学習キーワード1') >= 0 ? 'キーワード・行動の記録（④）' : ix('道徳の主題') >= 0 ? '道徳・総合（⑧）' : 'error';
  if (rep.kind === 'error') { rep.skipped.push('対応していない見出しです。'); return rep; }
  const sig = r => JSON.stringify([r.cat, r.term, r.kws, r.name, r.theme, r.role, r.ep, r.result]);
  const push = (s, r) => { if (!recFilled(r)) return; if (s.recs.some(x => sig(x) === sig(r))) { rep.dup++; return; } s.recs.push(r); rep.added++; };
  const mk = (cat, term, o) => Object.assign(newRec(cat, term), o);
  const valid = (cat, kw) => kw.split(/[／/]/).map(x => x.trim()).filter(Boolean).filter(k => eng.dict.entries.some(e => e.cat === C[cat] && e.kw === k));
  rows.slice(hi + 1).forEach((r, i) => {
    const no = norm(g(r, '出席番号')).replace(/\.0$/, ''), name = norm(g(r, '氏名')); if (!no) return;
    const has = r.some((v, k) => k !== ix('出席番号') && k !== ix('氏名') && v); if (!has) return;
    const s = cls.students.find(x => norm(x.no) === no && norm(x.name) === name);
    if (!s) { rep.skipped.push(`${hi + i + 2}行目：${g(r, '出席番号')}番「${g(r, '氏名')}」は名簿と一致しません。`); return; }
    if (rep.kind.startsWith('記録')) {
      const cat = NAME2CAT[g(r, '分類')]; if (!cat) { rep.skipped.push(`${hi + i + 2}行目：分類「${g(r, '分類')}」が不明です。`); return; }
      const term = TERMS.includes(g(r, '学期')) ? g(r, '学期') : '3学期';
      if (cat === 'behav') { const k = g(r, 'キーワード'); if (!eng.behavItems().some(e => e.kw === k)) { rep.skipped.push(`${hi + i + 2}行目：行動の記録「${k}」が不明です。`); return; } if (term === '1学期' || term === '2学期') { push(s, mk('behav', term, { kws: [k], ep: g(r, '具体的エピソード'), card: yes(g(r, '通知表')), rec: yes(g(r, '指導要録')), star: yes(g(r, '重要')) })); return; } s.behav[k] = Object.assign(s.behav[k] || {}, { on: true, ep: g(r, '具体的エピソード'), term, card: yes(g(r, '通知表')), rec: yes(g(r, '指導要録')), star: yes(g(r, '重要')) }); rep.added++; return; }
      push(s, mk(cat, term, { kws: valid(cat, g(r, 'キーワード')), name: g(r, '教科・活動名'), theme: g(r, '単元・テーマ'), role: g(r, '役割'), ep: g(r, '具体的エピソード'), result: g(r, '結果'), date: g(r, '日付'), card: yes(g(r, '通知表')), rec: yes(g(r, '指導要録')), star: yes(g(r, '重要')), ok: yes(g(r, '確認済')) }));
    } else if (rep.kind.startsWith('学期')) {
      ['1学期', '2学期', '3学期'].forEach(t => { const v = g(r, t + 'の所見・記録'); if (v && v !== s.terms[t]) { if (s.terms[t]) s.terms[t] += '\n' + v; else s.terms[t] = v; rep.added++; } });
      if (g(r, '以前の姿') && g(r, '現在の姿')) push(s, mk('growth', '3学期', { name: g(r, '以前の時期') || '1学期', theme: g(r, '以前の姿'), ep: g(r, '現在の姿') }));
      if (g(r, '年間の活動実績')) push(s, mk('result', '年間', { ep: g(r, '年間の活動実績') }));
    } else if (rep.kind.startsWith('キー')) {
      [1, 2].forEach(n => { const k = valid('study', g(r, '学習キーワード' + n)); if (k.length) push(s, mk('study', '3学期', { name: g(r, '教科' + n), kws: k })); });
      const p = valid('person', g(r, '人物キーワード')); if (p.length) push(s, mk('person', '3学期', { kws: p }));
      const t = valid('tokkatsu', g(r, '特別活動')); if (t.length) push(s, mk('tokkatsu', '年間', { kws: t, role: g(r, '役割') }));
      eng.behavItems().forEach(e => { if (yes(g(r, e.kw)) && !(s.behav[e.kw] || {}).on) { s.behav[e.kw] = Object.assign({ term: '年間' }, s.behav[e.kw], { on: true }); rep.added++; } });
    } else {
      if (!s.recs.some(x => x.cat === 'moral' && x.theme === g(r, '道徳の主題') && x.ep === g(r, '道徳エピソード'))) push(s, mk('moral', '年間', { theme: g(r, '道徳の主題'), kws: valid('moral', g(r, '道徳キーワード')), ep: g(r, '道徳エピソード') }));
      if (!s.recs.some(x => x.cat === 'sogo' && x.theme === g(r, '総合のテーマ') && x.ep === g(r, '総合エピソード'))) push(s, mk('sogo', '年間', { theme: g(r, '総合のテーマ'), kws: valid('sogo', g(r, '総合キーワード')), ep: g(r, '総合エピソード') }));
    }
  });
  return rep;
}
// 名簿の貼り付け：「番号 氏名（ふりがな）」または「氏名のみ」
function parseRoster(text, start) {
  const rows = parseTable(text); let n = start || 1; const out = [];
  rows.forEach(r => {
    if (r.some(x => /^(出席)?番号$|^No\.?$/i.test(x)) || r.some(x => /^(氏名|名前)$/.test(x))) return;
    if (r.length === 1) { const m = r[0].match(/^([0-9０-９]+)[\s　.．、]+(.+)$/); if (m) r = [m[1], m[2]]; }
    const c = r.filter(x => x !== ''); if (!c.length) return;
    if (/^[0-9０-９]+$/.test(c[0])) { if (c[1]) { out.push({ no: z2h(c[0]).replace(/^0+(?=\d)/, ''), name: c[1], kana: c[2] || '' }); n = +z2h(c[0]) + 1; } }
    else out.push({ no: String(n++), name: c[0], kana: c[1] || '' });
  });
  return out;
}

/* ---------- 最小限の xlsx 書き出し（無圧縮zip） ---------- */
const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files) {
  const te = new TextEncoder(), parts = [], cen = []; let off = 0;
  const h = (sig, a) => { const n = a.reduce((s, x) => s + x[1], 4), d = new DataView(new ArrayBuffer(n)); d.setUint32(0, sig, true); let p = 4; a.forEach(([v, l]) => { l === 2 ? d.setUint16(p, v, true) : d.setUint32(p, v, true); p += l; }); return new Uint8Array(d.buffer); };
  files.forEach(([name, s]) => {
    const nb = te.encode(name), b = te.encode(s), c = crc(b), com = [[0x0800, 2], [0, 2], [0, 2], [0x21, 2], [c, 4], [b.length, 4], [b.length, 4], [nb.length, 2], [0, 2]];
    const l = h(0x04034b50, [[20, 2], ...com]); parts.push(l, nb, b);
    cen.push(h(0x02014b50, [[20, 2], [20, 2], ...com, [0, 2], [0, 2], [0, 2], [0, 4], [off, 4]]), nb); off += l.length + nb.length + b.length;
  });
  const cl = cen.reduce((s, x) => s + x.length, 0); parts.push(...cen, h(0x06054b50, [[0, 2], [0, 2], [files.length, 2], [files.length, 2], [cl, 4], [off, 4], [0, 2]]));
  const out = new Uint8Array(parts.reduce((s, x) => s + x.length, 0)); let p = 0; parts.forEach(x => { out.set(x, p); p += x.length; }); return out;
}
function xlsx(sheets) {
  const X = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = i => { let s = ''; i++; while (i) { s = String.fromCharCode(65 + (i - 1) % 26) + s; i = (i - 1) / 26 | 0; } return s; };
  const hd = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rn = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const f = [['[Content_Types].xml', hd + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>'],
    ['_rels/.rels', hd + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rn}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', hd + `<workbook xmlns="${ns}" xmlns:r="${rn}"><sheets>` + sheets.map((s, i) => `<sheet name="${X(s.name).slice(0, 31)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', hd + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="${rn}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${sheets.length + 1}" Type="${rn}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', hd + `<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="游ゴシック"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="游ゴシック"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F3A5F"/></patternFill></fill></fills><borders count="2"><border/><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" xfId="0" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`]];
  sheets.forEach((s, i) => f.push([`xl/worksheets/sheet${i + 1}.xml`, hd + `<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>` + s.rows[0].map((_, c) => `<col min="${c + 1}" max="${c + 1}" width="${(s.w || [])[c] || 16}" customWidth="1"/>`).join('') + '</cols><sheetData>' + s.rows.map((r, ri) => `<row r="${ri + 1}">` + r.map((v, c) => { const st = ri ? 1 : 2, ref = col(c) + (ri + 1); return ri && typeof v === 'number' || (ri && c === 0 && /^\d{1,6}$/.test(v)) ? `<c r="${ref}" s="${st}"><v>${v}</v></c>` : `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`; }).join('') + '</row>').join('') + '</sheetData></worksheet>']));
  return zip(f);
}

const api = { TERM_OUT, TERMS, C, CATS, NAME2CAT, REC_CLASS, OUTS, OUT_LABEL, HAIRYO, SUBJECTS, CSV, isRecOut, defaultClass, newStudent, newRec, newOut, recFilled, Engine, count, norm, z2h, splitS, uid, toCSV, parseTable, parseRoster, exportRec, exportTerm, exportMatrix, exportMoral, importTable, xlsx };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(typeof window !== 'undefined' ? window : this);

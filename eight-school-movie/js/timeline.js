/*
 * timeline.js — 動画の自動構成（オープニング → 写真 → エンディング）
 * 写真の枚数・動画時間・デザインから、各場面の開始時刻と長さを計算する。
 * DOM を使わない純粋な計算なので、Node.js のテストからも読み込める。
 *
 * 重なりモデル：場面 i の次の場面は「i の終わり − 切り替え時間」から始まる（クロスフェード）。
 *   全体の長さ = Σ(場面の長さ) − (場面数 − 1) × 切り替え時間
 * 写真の場面1つあたりの「はっきり見える時間」v = 場面の長さ − 切り替え時間 として扱う。
 */
(function (root) {
  'use strict';

  const MAX_AUTO = 300;       // おまかせの上限（秒）
  const MIN_VISIBLE_ABS = 1.5; // これより短いと写真が見えにくい（秒）
  const MAX_PER_SLOT = 4;     // 1画面に並べる最大枚数

  const MOTIONS = {
    emotional: ['zoomIn', 'zoomOut', 'panRight', 'zoomIn', 'panLeft', 'zoomOut'],
    fresh: ['panRight', 'zoomIn', 'panLeft', 'zoomOut'],
    trailer: ['zoomIn', 'panLeft', 'zoomIn', 'zoomOut', 'panRight'],
    pop: ['none'],
    simple: ['zoomIn', 'zoomOut']
  };

  /** n 個を S 個のかたまりに、なるべく均等に（枚数の多い画面が固まらないよう）分ける */
  function distribute(n, s) {
    const sizes = [];
    if (s <= 0) return sizes;
    const base = Math.floor(n / s), extra = n % s;
    for (let i = 0; i < s; i++) {
      const plus = Math.floor((i + 1) * extra / s) - Math.floor(i * extra / s);
      sizes.push(base + plus);
    }
    return sizes;
  }

  function fmt(sec) {
    sec = Math.round(sec);
    if (sec < 60) return sec + '秒';
    const m = Math.floor(sec / 60), s = sec % 60;
    return s ? m + '分' + s + '秒' : m + '分';
  }

  /**
   * @param {object} o
   *   count     写真の枚数
   *   design    Templates.getDesign() の戻り値
   *   duration  秒 または 'auto'
   *   opening   オープニングを入れるか
   *   ending    エンディングを入れるか
   *   captions  テロップ（文字列の配列）
   *   durationOptions 提案に使う時間の候補（秒）
   */
  function build(o) {
    const T = o.design.timing;
    const N = Math.max(0, o.count | 0);
    const tr = T.tr;
    const warnings = [];
    const isAuto = o.duration === 'auto';
    let open = o.opening ? T.open : 0;
    let end = o.ending ? T.end : 0;
    if (!isAuto && o.duration <= 30) { open *= 0.75; end *= 0.75; }
    const caps = (o.captions || []).map(s => String(s).trim()).filter(Boolean);
    const cardMode = T.captionMode === 'card';
    const nOpenEnd = (open ? 1 : 0) + (end ? 1 : 0);

    // 1画面あたりの見える時間 v = A / S となる「写真に使える時間」A を求める
    function budget(D, nCards) {
      const nOther = nCards + nOpenEnd;
      return D - open - end - nCards * T.cardDur + (nOther - 1) * tr;
    }
    // 逆算：A と S から全体の長さ D
    function durationFor(A, nCards) {
      const nOther = nCards + nOpenEnd;
      return A + open + end + nCards * T.cardDur - (nOther - 1) * tr;
    }

    // 字幕カード（映画予告編）の数：写真画面の半分まで・全体の1/4まで
    function cardCount(D, S) {
      if (!cardMode || !caps.length || S < 2) return 0;
      let k = Math.min(caps.length, Math.floor(S / 2));
      while (k > 0 && k * T.cardDur > D * 0.25) k--;
      return k;
    }

    // 写真の画面数 S を決める
    function planSlots(A) {
      if (N === 0) return 0;
      if (T.groupPref) {
        let S = Math.round(A / T.ideal);
        S = Math.min(Math.max(S, Math.ceil(N / MAX_PER_SLOT)), Math.max(1, Math.ceil(N / 2)));
        if (A / S < T.minGroup) S = Math.max(Math.ceil(N / MAX_PER_SLOT), Math.floor(A / T.minGroup));
        return Math.max(1, Math.min(S, N));
      }
      if (A / N >= T.minSingle) return N;
      const S = Math.max(Math.ceil(N / MAX_PER_SLOT), Math.min(N, Math.floor(A / T.minGroup)));
      return Math.max(1, S);
    }

    let D, S, nCards, A;
    if (isAuto) {
      S = N === 0 ? 0 : (T.groupPref ? Math.max(1, Math.ceil(N / 3)) : N);
      nCards = cardMode ? Math.min(caps.length, Math.floor(S / 2)) : 0;
      D = durationFor(S * T.ideal, nCards);
      if (D > MAX_AUTO) {
        D = MAX_AUTO;
      } else {
        D = Math.max(Math.round(D), 10);
      }
    } else {
      D = o.duration;
    }
    // 固定の長さ（おまかせで上限に達した場合も含む）
    A = budget(D, 0);
    S = planSlots(A);
    nCards = cardCount(D, S);
    if (nCards) { A = budget(D, nCards); S = planSlots(A); nCards = Math.min(nCards, Math.floor(S / 2)); A = budget(D, nCards); }

    let v = S ? A / S : 0;
    const sizes = distribute(N, S);
    const multi = sizes.filter(k => k > 1).length;

    // ── 警告・提案 ──
    if (N > 0) {
      const tooShort = v < MIN_VISIBLE_ABS || v < (multi ? T.minGroup : T.minSingle) * 0.75;
      if (tooShort || A <= 0) {
        const needA = Math.ceil(N / MAX_PER_SLOT) * T.minGroup;
        const needD = durationFor(needA, nCards);
        const opts = (o.durationOptions || [60, 120, 180, 300]).filter(x => x >= needD);
        const maxPhotos = Math.floor(budget(300, 0) / T.minGroup) * MAX_PER_SLOT;
        let msg = '写真の枚数に対して動画時間が短いため、1画面あたり約' + Math.max(0, v).toFixed(1) + '秒になり、写真が見えにくくなります。';
        if (opts.length) msg += '動画時間を「' + fmt(opts[0]) + '」以上にするか、写真を減らすことをおすすめします。';
        else msg += '写真を約' + maxPhotos + '枚以下に減らすことをおすすめします。';
        warnings.push({ level: 'warn', code: 'too-short', message: msg, suggest: opts[0] || null });
      } else if (v > 15) {
        warnings.push({ level: 'info', code: 'too-long', message: '写真の枚数に対して動画時間が長いため、1枚が約' + Math.round(v) + '秒ずつ表示されます。「おまかせ」にすると、ちょうどよい長さになります。', suggest: 'auto' });
      }
      if (multi && !T.groupPref) {
        warnings.push({ level: 'info', code: 'grouped', message: 'すべての写真を入れるため、' + multi + '画面で2〜4枚の写真を同時に表示します。' });
      }
      if (isAuto && D >= MAX_AUTO && durationFor(S * T.ideal, nCards) > MAX_AUTO) {
        warnings.push({ level: 'info', code: 'auto-cap', message: '写真が多いため、おまかせの長さを上限の5分にしました。' });
      }
    }
    if (!cardMode && caps.length > S && S > 0) {
      warnings.push({ level: 'info', code: 'captions-dropped', message: 'テロップが写真の画面数より多いため、' + (caps.length - S) + '個は表示されません。' });
    }
    if (cardMode && caps.length > nCards && N > 0) {
      warnings.push({ level: 'info', code: 'cards-dropped', message: '動画時間に合わせて、テロップは' + nCards + '個まで表示します（' + (caps.length - nCards) + '個は表示されません）。' });
    }

    // ── 場面の並びを作る ──
    const segs = [];
    if (open) segs.push({ type: 'opening', dur: open });
    // 写真の画面の長さ（緩急つき、合計は S × d を保つ）
    const d = v + tr;
    const rh = T.rhythm && T.rhythm.length > 1 ? T.rhythm : [1];
    const raw = sizes.map((_, i) => rh[i % rh.length]);
    const mean = raw.length ? raw.reduce((a, b) => a + b, 0) / raw.length : 1;
    // 緩急で短くなりすぎないよう、最短の見える時間を確保
    const durs = raw.map(r => d * r / mean);
    const cardAfter = new Set();
    for (let j = 0; j < nCards; j++) cardAfter.add(Math.floor((j + 1) * S / (nCards + 1)) - 1);
    const captionAt = {};
    if (!cardMode && caps.length && S) {
      const C = Math.min(caps.length, S);
      for (let j = 0; j < C; j++) captionAt[Math.min(S - 1, Math.floor((j + 0.5) * S / C))] = caps[j];
    }
    const motions = MOTIONS[o.design.id] || ['zoomIn'];
    let p = 0, cardIdx = 0;
    for (let i = 0; i < S; i++) {
      const photos = [];
      for (let k = 0; k < sizes[i]; k++) photos.push(p++);
      segs.push({ type: 'slide', dur: durs[i], photos, caption: captionAt[i] || '', motion: photos.length > 1 ? 'none' : motions[i % motions.length], slot: i });
      if (cardAfter.has(i) && cardIdx < nCards) segs.push({ type: 'card', dur: T.cardDur, caption: caps[cardIdx++] });
    }
    if (end) segs.push({ type: 'ending', dur: end });
    if (!segs.length) segs.push({ type: 'blank', dur: 3 });

    let t = 0;
    segs.forEach((s, i) => {
      s.index = i;
      s.start = t;
      s.trIn = i > 0 ? tr : 0;
      s.trOut = i < segs.length - 1 ? tr : 0;
      t += s.dur - (i < segs.length - 1 ? tr : 0);
    });
    const total = t;

    return {
      duration: total,
      requested: isAuto ? 'auto' : o.duration,
      segments: segs,
      warnings,
      stats: { photos: N, slots: S, multiSlots: multi, visiblePerSlot: v, cards: nCards, captions: caps.length }
    };
  }

  /** 時刻 t に表示中の場面（最大2つ：切り替え中）を返す */
  function activeAt(tl, t) {
    const out = [];
    const segs = tl.segments;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (t >= s.start && t < s.start + s.dur) out.push(s);
      else if (s.start > t) break;
    }
    if (!out.length && segs.length) out.push(t <= 0 ? segs[0] : segs[segs.length - 1]);
    return out;
  }

  const api = { build, activeAt, distribute, fmt, MAX_AUTO };
  root.ESM = root.ESM || {};
  root.ESM.Timeline = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

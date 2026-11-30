/*
 * renderer.js — 共通の映像描画エンジン
 * drawFrame(ctx, W, H, timeline, t, env) は「時刻 t の1コマ」を描く純粋な関数。
 * プレビューと書き出しで同じ関数を使うので、見た目が一致する。
 *
 * env = {
 *   design: 'emotional' | 'fresh' | 'trailer' | 'pop' | 'simple',
 *   photo(i): { img, w, h, bg } | null   // i 番目の写真（描画できる画像）
 *   texts: { title, subtitle, info, org, ending },
 *   fit: 'contain'（写真全体）| 'cover'（画面いっぱい）
 * }
 * 激しい点滅・大きな回転は使わない（回転はポップの写真の傾き ±6°以内のみ）。
 */
(function (root) {
  'use strict';

  const SERIF = '"Yu Mincho","YuMincho","Hiragino Mincho ProN","Hiragino Mincho Pro","BIZ UDPMincho","Noto Serif JP","Noto Serif CJK JP","IPAMincho","IPAPMincho",serif';
  const SANS = '"BIZ UDPGothic","Yu Gothic","YuGothic","Hiragino Sans","Hiragino Kaku Gothic ProN","Meiryo","Noto Sans JP","Noto Sans CJK JP","IPAPGothic","IPAGothic",sans-serif';
  const ROUND = '"Hiragino Maru Gothic ProN","BIZ UDPGothic","Yu Gothic","YuGothic","Meiryo","Noto Sans JP","IPAPGothic",sans-serif';

  // ───────── 基本の計算 ─────────
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, p) => a + (b - a) * p;
  const ease = p => { p = clamp(p, 0, 1); return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; };
  const easeSine = p => { p = clamp(p, 0, 1); return -(Math.cos(Math.PI * p) - 1) / 2; };
  const easeOut = p => { p = clamp(p, 0, 1); return 1 - Math.pow(1 - p, 3); };
  const prog = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  /** a から din 秒でフェードイン、b の dout 秒前からフェードアウト */
  const win = (t, a, b, din, dout) => Math.min(prog(t, a, a + din), 1 - prog(t, b - dout, b));

  // 場面ごとの透明度（クロスフェード中の掛け算）
  let SEG_A = 1;
  function alpha(ctx, a) { ctx.globalAlpha = clamp(SEG_A * a, 0, 1); }

  // ───────── 文字 ─────────
  const NO_START = '、。，．・：；？！ー」』）】〉》〕｝ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ…‥!?),.';
  const fitCache = new Map();

  function measureSpaced(ctx, s, sp) {
    const chars = Array.from(s);
    if (!sp) return ctx.measureText(s).width;
    let w = 0;
    for (const c of chars) w += ctx.measureText(c).width;
    return w + sp * Math.max(0, chars.length - 1);
  }

  /** 日本語の折り返し（「、」の後ろで折りやすく、行頭の句読点を避ける） */
  function wrapJa(ctx, text, maxW, sp) {
    const lines = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const ch of Array.from(para)) {
        const test = line + ch;
        if (line && measureSpaced(ctx, test, sp) > maxW) {
          if (NO_START.includes(ch)) { line = test; continue; } // 句読点はぶら下げ
          const arr = Array.from(line);
          let cut = -1;
          for (let k = arr.length - 1; k >= Math.ceil(arr.length / 2); k--) {
            if ('、。 　'.includes(arr[k])) { cut = k + 1; break; }
          }
          if (cut > 0 && cut < arr.length) {
            lines.push(arr.slice(0, cut).join(''));
            line = arr.slice(cut).join('') + ch;
          } else {
            lines.push(line);
            line = ch;
          }
        } else line = test;
      }
      lines.push(line);
    }
    return lines;
  }

  /** 決められた幅・行数に収まる文字サイズと行を求める（結果はキャッシュ） */
  function fit(ctx, text, maxW, maxLines, font, size, minSize, sp) {
    const key = [text, maxW | 0, maxLines, font, size | 0, minSize | 0, sp || 0].join('|');
    let r = fitCache.get(key);
    if (r) return r;
    let s = size, lines;
    for (; ;) {
      ctx.font = font(s);
      lines = wrapJa(ctx, text, maxW, sp ? sp * s : 0);
      const widest = Math.max(...lines.map(l => measureSpaced(ctx, l, sp ? sp * s : 0)));
      if ((lines.length <= maxLines && widest <= maxW) || s <= minSize) break;
      s = Math.max(minSize, s * 0.92);
    }
    r = { lines, size: s };
    if (fitCache.size > 300) fitCache.clear();
    fitCache.set(key, r);
    return r;
  }

  function drawSpaced(ctx, s, x, y, sp, align) {
    if (!sp) { ctx.textAlign = align || 'center'; ctx.fillText(s, x, y); return; }
    const w = measureSpaced(ctx, s, sp);
    let cx = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
    ctx.textAlign = 'left';
    for (const c of Array.from(s)) { ctx.fillText(c, cx, y); cx += ctx.measureText(c).width + sp; }
  }

  /** 複数行の文字を、cy を中心に縦に並べて描く。描いた範囲を返す */
  function textBlock(ctx, text, o) {
    const r = fit(ctx, text, o.maxW, o.maxLines || 2, o.font, o.size, o.min || o.size * 0.45, o.sp || 0);
    ctx.font = o.font(r.size);
    ctx.textBaseline = 'middle';
    const lh = r.size * (o.lh || 1.45);
    const top = o.cy - (lh * (r.lines.length - 1)) / 2;
    r.lines.forEach((l, i) => drawSpaced(ctx, l, o.x, top + i * lh, (o.sp || 0) * r.size, o.align || 'center'));
    const w = Math.max(...r.lines.map(l => measureSpaced(ctx, l, (o.sp || 0) * r.size)));
    return { top: top - lh / 2, bottom: top + lh * (r.lines.length - 0.5), w, size: r.size, lines: r.lines.length };
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ───────── 写真の配置 ─────────
  function containRect(pw, ph, r) {
    const s = Math.min(r.w / pw, r.h / ph);
    const w = pw * s, h = ph * s;
    return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h };
  }

  /** 画面いっぱい表示のときの切り抜き（顔が上の方にあることが多いので、縦は上寄り 40% を中心に） */
  function coverSrc(iw, ih, r) {
    const ra = r.w / r.h, ia = iw / ih;
    if (ia > ra) { const sw = ih * ra; return { sx: (iw - sw) / 2, sy: 0, sw, sh: ih }; }
    const sh = iw / ra;
    return { sx: 0, sy: clamp(ih * 0.4 - sh / 2, 0, ih - sh), sw: iw, sh };
  }

  function motionOf(m, p, amt) {
    const e = easeSine(p);
    switch (m) {
      case 'zoomIn': return { s: 1 + amt * e, dx: 0 };
      case 'zoomOut': return { s: 1 + amt * (1 - e), dx: 0 };
      case 'panRight': return { s: 1 + amt, dx: (e - 0.5) * amt * 0.9 };
      case 'panLeft': return { s: 1 + amt, dx: (0.5 - e) * amt * 0.9 };
      default: return { s: 1, dx: 0 };
    }
  }

  function placeholder(ctx, r) {
    const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
    g.addColorStop(0, '#c9d3df'); g.addColorStop(1, '#8a9bb0');
    ctx.fillStyle = g;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.font = '600 ' + Math.round(r.h * 0.08) + 'px ' + SANS;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('PHOTO', r.x + r.w / 2, r.y + r.h / 2);
  }

  /** ぼかし背景（小さな画像を拡大して描く） */
  function blurBg(ctx, ph, r, dark, tint) {
    if (ph && ph.bg) {
      const s = coverSrc(ph.bg.width, ph.bg.height, r);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(ph.bg, s.sx, s.sy, s.sw, s.sh, r.x - r.w * 0.04, r.y - r.h * 0.04, r.w * 1.08, r.h * 1.08);
    } else {
      ctx.fillStyle = '#333'; ctx.fillRect(r.x, r.y, r.w, r.h);
    }
    if (dark) { ctx.fillStyle = tint || 'rgba(0,0,0,' + dark + ')'; ctx.fillRect(r.x, r.y, r.w, r.h); }
  }

  /**
   * 1枚の写真を矩形 r に描く
   * o: { fit, motion, p, amt, blur(暗さ), frame:'none'|'border'|'thin', hug(写真の形に合わせる) }
   */
  function photoIn(ctx, ph, r, o) {
    if (!ph) { placeholder(ctx, r); return r; }
    const img = ph.img, iw = img.width, ih = img.height;
    const mv = motionOf(o.motion, o.p || 0, o.amt || 0);
    let dest, src;
    if (o.fit === 'cover') {
      dest = r; src = coverSrc(iw, ih, r);
    } else {
      dest = containRect(ph.w, ph.h, r); src = { sx: 0, sy: 0, sw: iw, sh: ih };
      if (o.blur != null && (dest.w < r.w - 2 || dest.h < r.h - 2)) blurBg(ctx, ph, r, o.blur);
    }
    if (o.frame === 'border') {
      const b = Math.max(4, dest.w * 0.018);
      ctx.save();
      ctx.shadowColor = 'rgba(20,40,62,.28)'; ctx.shadowBlur = b * 3; ctx.shadowOffsetY = b;
      ctx.fillStyle = '#fff';
      ctx.fillRect(dest.x - b, dest.y - b, dest.w + 2 * b, dest.h + 2 * b);
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(dest.x, dest.y, dest.w, dest.h);
    ctx.clip();
    const cx = dest.x + dest.w / 2, cy = dest.y + dest.h / 2;
    ctx.translate(cx + mv.dx * dest.w, cy);
    ctx.scale(mv.s, mv.s);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, src.sx, src.sy, src.sw, src.sh, -dest.w / 2, -dest.h / 2, dest.w, dest.h);
    ctx.restore();
    if (o.frame === 'thin') {
      ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 1;
      ctx.strokeRect(dest.x + 0.5, dest.y + 0.5, dest.w - 1, dest.h - 1);
    }
    return dest;
  }

  /** 2〜4枚を並べるマス目 */
  function cells(k, r, gap, photos) {
    const out = [];
    if (k <= 1) return [r];
    if (k === 2) {
      const w = (r.w - gap) / 2;
      out.push({ x: r.x, y: r.y, w, h: r.h }, { x: r.x + w + gap, y: r.y, w, h: r.h });
    } else if (k === 3) {
      // 1枚目が縦長なら左を細めに
      const p0 = photos && photos[0];
      const lw = (p0 && p0.h > p0.w ? 0.42 : 0.58) * (r.w - gap);
      const rh = (r.h - gap) / 2;
      out.push({ x: r.x, y: r.y, w: lw, h: r.h },
        { x: r.x + lw + gap, y: r.y, w: r.w - lw - gap, h: rh },
        { x: r.x + lw + gap, y: r.y + rh + gap, w: r.w - lw - gap, h: rh });
    } else {
      const w = (r.w - gap) / 2, h = (r.h - gap) / 2;
      out.push({ x: r.x, y: r.y, w, h }, { x: r.x + w + gap, y: r.y, w, h },
        { x: r.x, y: r.y + h + gap, w, h }, { x: r.x + w + gap, y: r.y + h + gap, w, h });
    }
    return out;
  }

  /** 複数枚の同時表示（少しずつ順番に現れる） */
  function multi(ctx, env, seg, lt, r, gap, o) {
    const phs = seg.photos.map(i => env.photo(i));
    const cs = cells(seg.photos.length, r, gap, phs);
    const z = 1 + 0.025 * easeSine(lt / seg.dur); // 画面全体をごくゆっくり寄せる
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2); ctx.scale(z, z); ctx.translate(-r.x - r.w / 2, -r.y - r.h / 2);
    cs.forEach((c, i) => {
      alpha(ctx, easeOut(prog(lt, 0.05 + i * 0.16, 0.6 + i * 0.16)));
      if (o.cellBg) { ctx.fillStyle = o.cellBg; ctx.fillRect(c.x, c.y, c.w, c.h); }
      photoIn(ctx, phs[i], c, { fit: env.fit, frame: o.frame, blur: o.blur });
    });
    ctx.restore();
    alpha(ctx, 1);
  }

  // ───────── デザインごとの描き方 ─────────
  // 各デザインは bg / slide / caption / opening / ending /（card）と切り替え方 trans を持つ。

  const STYLES = {};

  // DESIGN 01 感動・思い出：黒に近い温かい背景、ゆっくりのフェードとズーム、明朝の温かい文字
  STYLES.emotional = {
    trans: 'cross', fade: '#000',
    bg(ctx, W, H) {
      const g = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.1, W / 2, H / 2, W * 0.75);
      g.addColorStop(0, '#2a2420'); g.addColorStop(1, '#0b0908');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    },
    vignette(ctx, W, H) {
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.72);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,170,90,.05)'; ctx.fillRect(0, 0, W, H); // ほんのり暖色
    },
    slide(ctx, env, seg, lt, W, H) {
      const full = { x: 0, y: 0, w: W, h: H };
      if (seg.photos.length === 1) {
        photoIn(ctx, env.photo(seg.photos[0]), full, { fit: env.fit, motion: seg.motion, p: lt / seg.dur, amt: 0.07, blur: 0.55 });
      } else {
        const m = H * 0.06;
        multi(ctx, env, seg, lt, { x: m, y: m, w: W - 2 * m, h: H - 2 * m }, H * 0.018, { frame: 'none' });
      }
      this.vignette(ctx, W, H);
    },
    caption(ctx, text, a, W, H, u) {
      const g = ctx.createLinearGradient(0, H * 0.62, 0, H);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)');
      alpha(ctx, a); ctx.fillStyle = g; ctx.fillRect(0, H * 0.62, W, H * 0.38);
      ctx.fillStyle = '#f7eedf';
      ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 12 * u;
      textBlock(ctx, text, { x: W / 2, cy: H * 0.86 - (1 - a) * 8 * u, maxW: W * 0.8, maxLines: 2, size: 54 * u, font: s => '500 ' + s + 'px ' + SERIF, sp: 0.08 });
      ctx.shadowBlur = 0;
    },
    opening(ctx, env, seg, lt, W, H, u) {
      const ph = env.photo(0);
      if (ph) { // 1枚目をぼかして暗く敷く（タイトルを読みやすく）
        const z = 1 + 0.06 * easeSine(lt / seg.dur);
        ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
        blurBg(ctx, ph, { x: 0, y: 0, w: W, h: H }, 0.62);
        ctx.restore();
      }
      this.vignette(ctx, W, H);
      const t = env.texts;
      const a1 = ease(prog(lt, 0.6, 2.2));
      alpha(ctx, a1);
      ctx.fillStyle = '#f7eedf';
      const tb = textBlock(ctx, t.title || ' ', { x: W / 2, cy: H * 0.46 - (1 - a1) * 14 * u, maxW: W * 0.82, maxLines: 2, size: 104 * u, font: s => '600 ' + s + 'px ' + SERIF, sp: 0.06 });
      const lw = W * 0.18 * ease(prog(lt, 1.6, 3.0));
      alpha(ctx, 1);
      ctx.fillStyle = '#C5A05B';
      ctx.fillRect(W / 2 - lw / 2, tb.bottom + 26 * u, lw, 2 * u);
      alpha(ctx, ease(prog(lt, 2.2, 3.4)));
      ctx.fillStyle = '#e9dcc4';
      if (t.subtitle) textBlock(ctx, t.subtitle, { x: W / 2, cy: tb.bottom + 78 * u, maxW: W * 0.8, maxLines: 1, size: 44 * u, font: s => '400 ' + s + 'px ' + SERIF, sp: 0.1 });
      alpha(ctx, ease(prog(lt, 2.8, 4)) * 0.85);
      ctx.fillStyle = '#C5A05B';
      if (t.info) textBlock(ctx, t.info, { x: W / 2, cy: H * 0.22, maxW: W * 0.8, maxLines: 1, size: 34 * u, font: s => '500 ' + s + 'px ' + SERIF, sp: 0.25 });
      alpha(ctx, 1);
    },
    ending(ctx, env, seg, lt, W, H, u) {
      const ph = env.photo(env.count - 1);
      if (ph) {
        const z = 1.06 - 0.06 * easeSine(lt / seg.dur);
        ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
        blurBg(ctx, ph, { x: 0, y: 0, w: W, h: H }, 0.64);
        ctx.restore();
      }
      this.vignette(ctx, W, H);
      const t = env.texts;
      alpha(ctx, ease(prog(lt, 0.5, 2)));
      ctx.fillStyle = '#f7eedf';
      if (t.ending) textBlock(ctx, t.ending, { x: W / 2, cy: H * 0.45, maxW: W * 0.82, maxLines: 3, size: 76 * u, font: s => '500 ' + s + 'px ' + SERIF, sp: 0.06, lh: 1.7 });
      alpha(ctx, ease(prog(lt, 1.8, 3.2)));
      ctx.fillStyle = '#C5A05B';
      if (t.org) textBlock(ctx, t.org, { x: W / 2, cy: H * 0.78, maxW: W * 0.8, maxLines: 1, size: 38 * u, font: s => '500 ' + s + 'px ' + SERIF, sp: 0.2 });
      alpha(ctx, 1);
    }
  };

  // DESIGN 02 青春・爽やか：白と青、白フチの写真、横に流れる軽快な切り替え
  STYLES.fresh = {
    trans: 'slide', fade: '#ffffff',
    bg(ctx, W, H) {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#eef6ff'); g.addColorStop(1, '#cfe5ff');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(46,134,222,.08)';
      ctx.beginPath(); ctx.moveTo(W * 0.62, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H * 0.55); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(46,134,222,.12)';
      ctx.beginPath(); ctx.moveTo(0, H * 0.78); ctx.lineTo(W * 0.3, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    },
    slide(ctx, env, seg, lt, W, H) {
      const m = H * 0.07;
      const r = { x: m * 1.4, y: m, w: W - m * 2.8, h: H - m * 2 };
      if (seg.photos.length === 1) {
        photoIn(ctx, env.photo(seg.photos[0]), r, { fit: env.fit, motion: seg.motion, p: lt / seg.dur, amt: 0.05, frame: 'border' });
      } else {
        multi(ctx, env, seg, lt, r, H * 0.035, { frame: 'border' });
      }
    },
    caption(ctx, text, a, W, H, u) {
      alpha(ctx, a);
      ctx.font = '700 ' + 46 * u + 'px ' + SANS;
      const r = fit(ctx, text, W * 0.6, 1, s => '700 ' + s + 'px ' + SANS, 46 * u, 26 * u, 0.04);
      ctx.font = '700 ' + r.size + 'px ' + SANS;
      const w = measureSpaced(ctx, r.lines[0], 0.04 * r.size) + 70 * u;
      const x = W * 0.06 - (1 - a) * 30 * u, y = H * 0.8, h = r.size * 1.9;
      ctx.save(); ctx.shadowColor = 'rgba(20,40,62,.25)'; ctx.shadowBlur = 18 * u;
      ctx.fillStyle = 'rgba(255,255,255,.95)'; rr(ctx, x, y, w, h, 8 * u); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#2E86DE'; ctx.fillRect(x, y, 10 * u, h);
      ctx.fillStyle = '#14283E'; ctx.textBaseline = 'middle';
      drawSpaced(ctx, r.lines[0], x + 40 * u, y + h / 2, 0.04 * r.size, 'left');
    },
    opening(ctx, env, seg, lt, W, H, u) {
      const t = env.texts;
      const sw = ease(prog(lt, 0.2, 1.2));
      ctx.fillStyle = '#2E86DE';
      const sy = H * 0.74;
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(W * sw, sy - W * sw * 0.1); ctx.lineTo(W * sw, sy - W * sw * 0.1 + 14 * u); ctx.lineTo(0, sy + 14 * u); ctx.closePath(); ctx.fill();
      const ph = env.photo(0);
      if (ph) {
        alpha(ctx, ease(prog(lt, 0.6, 1.6)));
        const r = { x: W * 0.6, y: H * 0.12, w: W * 0.32, h: H * 0.42 };
        photoIn(ctx, ph, r, { fit: 'cover', motion: 'zoomIn', p: lt / seg.dur, amt: 0.05, frame: 'border' });
      }
      const a = ease(prog(lt, 0.5, 1.5));
      alpha(ctx, a);
      ctx.fillStyle = '#14283E';
      const x = W * 0.08 - (1 - a) * 40 * u;
      const tb = textBlock(ctx, t.title || ' ', { x, cy: H * 0.4, maxW: W * (ph ? 0.5 : 0.84), maxLines: 2, size: 96 * u, font: s => '800 ' + s + 'px ' + SANS, sp: 0.02, align: 'left', lh: 1.3 });
      alpha(ctx, ease(prog(lt, 1.2, 2.2)));
      ctx.fillStyle = '#2E86DE';
      if (t.subtitle) textBlock(ctx, t.subtitle, { x: W * 0.08, cy: Math.max(tb.bottom + 40 * u, H * 0.56), maxW: W * 0.5, maxLines: 1, size: 40 * u, font: s => '700 ' + s + 'px ' + SANS, align: 'left' });
      if (t.info) {
        alpha(ctx, ease(prog(lt, 1.6, 2.6)));
        ctx.font = '700 ' + 30 * u + 'px ' + SANS;
        const r = fit(ctx, t.info, W * 0.8, 1, s => '700 ' + s + 'px ' + SANS, 30 * u, 18 * u, 0.1);
        ctx.font = '700 ' + r.size + 'px ' + SANS;
        const w = measureSpaced(ctx, r.lines[0], 0.1 * r.size) + 48 * u;
        ctx.fillStyle = '#14283E'; rr(ctx, W * 0.08, H * 0.76, w, r.size * 1.9, r.size); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
        drawSpaced(ctx, r.lines[0], W * 0.08 + 24 * u, H * 0.76 + r.size * 0.95, 0.1 * r.size, 'left');
      }
      alpha(ctx, 1);
    },
    ending(ctx, env, seg, lt, W, H, u) {
      const t = env.texts;
      const a = ease(prog(lt, 0.4, 1.4));
      alpha(ctx, a);
      ctx.fillStyle = '#14283E';
      if (t.ending) textBlock(ctx, t.ending, { x: W / 2, cy: H * 0.44 - (1 - a) * 16 * u, maxW: W * 0.84, maxLines: 3, size: 80 * u, font: s => '800 ' + s + 'px ' + SANS, lh: 1.5 });
      alpha(ctx, ease(prog(lt, 1.4, 2.4)));
      ctx.fillStyle = '#2E86DE';
      ctx.fillRect(W / 2 - 50 * u, H * 0.66, 100 * u, 6 * u);
      ctx.fillStyle = '#14283E';
      if (t.org) textBlock(ctx, t.org, { x: W / 2, cy: H * 0.75, maxW: W * 0.8, maxLines: 1, size: 40 * u, font: s => '700 ' + s + 'px ' + SANS, sp: 0.08 });
      alpha(ctx, 1);
    }
  };

  // DESIGN 03 映画予告編：黒背景・シネマスコープの黒帯・白い文字・字幕カード・暗転の切り替え
  STYLES.trailer = {
    trans: 'dip', fade: '#000',
    bars: true,
    band(W, H) { const bh = Math.round((H - W / 2.39) / 2); return { x: 0, y: bh, w: W, h: H - 2 * bh }; },
    bg(ctx, W, H) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); },
    slide(ctx, env, seg, lt, W, H) {
      const r = this.band(W, H);
      if (seg.photos.length === 1) {
        photoIn(ctx, env.photo(seg.photos[0]), r, { fit: env.fit, motion: seg.motion, p: lt / seg.dur, amt: 0.09, blur: 0.72 });
      } else {
        multi(ctx, env, seg, lt, { x: r.x + W * 0.04, y: r.y + r.h * 0.04, w: r.w - W * 0.08, h: r.h * 0.92 }, H * 0.012, { frame: 'none' });
      }
      // 色調をやや落ち着かせる
      ctx.fillStyle = 'rgba(10,20,30,.12)'; ctx.fillRect(r.x, r.y, r.w, r.h);
    },
    caption(ctx, text, a, W, H, u) { // 予告編では使わない（字幕カードで表示）
      alpha(ctx, a); ctx.fillStyle = '#fff';
      textBlock(ctx, text, { x: W / 2, cy: H * 0.82, maxW: W * 0.8, maxLines: 1, size: 40 * u, font: s => '500 ' + s + 'px ' + SERIF, sp: 0.15 });
    },
    card(ctx, env, seg, lt, W, H, u) {
      const a = win(lt, 0.25, seg.dur - 0.2, 0.7, 0.6);
      alpha(ctx, a);
      ctx.fillStyle = '#fff';
      const z = 1 + 0.03 * prog(lt, 0, seg.dur);
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2);
      textBlock(ctx, seg.caption, { x: W / 2, cy: H / 2, maxW: W * 0.78, maxLines: 2, size: 66 * u, font: s => '500 ' + s + 'px ' + SERIF, sp: 0.18, lh: 1.6 });
      ctx.restore();
      alpha(ctx, 1);
    },
    opening(ctx, env, seg, lt, W, H, u) {
      const t = env.texts;
      const d = seg.dur;
      if (t.info) {
        alpha(ctx, win(lt, 0.3, 2.6, 0.7, 0.6) * 0.9);
        ctx.fillStyle = '#d8d8d8';
        textBlock(ctx, t.info, { x: W / 2, cy: H / 2, maxW: W * 0.7, maxLines: 1, size: 36 * u, font: s => '500 ' + s + 'px ' + SERIF, sp: 0.4 });
      }
      const st = t.info ? 2.9 : 0.6;
      const a = win(lt, st, d + 1, 1.0, 0.1);
      const z = 1.06 - 0.06 * easeOut(prog(lt, st, d));
      alpha(ctx, a);
      ctx.save(); ctx.translate(W / 2, H * 0.47); ctx.scale(z, z); ctx.translate(-W / 2, -H * 0.47);
      ctx.fillStyle = '#ffffff';
      const tb = textBlock(ctx, t.title || ' ', { x: W / 2, cy: H * 0.47, maxW: W * 0.8, maxLines: 2, size: 112 * u, font: s => '600 ' + s + 'px ' + SERIF, sp: 0.14, lh: 1.35 });
      ctx.restore();
      alpha(ctx, win(lt, st + 0.9, d + 1, 0.9, 0.1) * 0.85);
      ctx.fillStyle = '#c9c9c9';
      if (t.subtitle) textBlock(ctx, t.subtitle, { x: W / 2, cy: Math.min(H * 0.82, tb.bottom + 70 * u), maxW: W * 0.7, maxLines: 1, size: 36 * u, font: s => '400 ' + s + 'px ' + SERIF, sp: 0.3 });
      alpha(ctx, 1);
    },
    ending(ctx, env, seg, lt, W, H, u) {
      const t = env.texts;
      alpha(ctx, win(lt, 0.3, seg.dur + 1, 1, 0.1));
      ctx.fillStyle = '#fff';
      if (t.ending) textBlock(ctx, t.ending, { x: W / 2, cy: H * 0.44, maxW: W * 0.8, maxLines: 3, size: 64 * u, font: s => '500 ' + s + 'px ' + SERIF, sp: 0.16, lh: 1.75 });
      alpha(ctx, win(lt, 2.0, seg.dur + 1, 1, 0.1) * 0.85);
      ctx.fillStyle = '#bdbdbd';
      const credit = [t.org, t.info].filter(Boolean).join('　');
      if (credit) textBlock(ctx, credit, { x: W / 2, cy: H * 0.74, maxW: W * 0.8, maxLines: 1, size: 30 * u, font: s => '500 ' + s + 'px ' + SERIF, sp: 0.3 });
      alpha(ctx, 1);
    }
  };

  // DESIGN 04 ポップ・アルバム：クリーム色の紙・水玉・ポラロイド風の写真・マスキングテープ
  const POP_COLORS = ['#F7B7A3', '#9ED2C6', '#FFD56B', '#A7C7E7', '#F4A6C6'];
  const POP_LAYOUT = {
    1: [[0.5, 0.5, 0.62, 0.84, -2]],
    2: [[0.29, 0.5, 0.42, 0.8, -4], [0.71, 0.52, 0.42, 0.8, 3.5]],
    3: [[0.2, 0.47, 0.34, 0.66, -5], [0.5, 0.53, 0.34, 0.66, 2.5], [0.8, 0.46, 0.34, 0.66, -3]],
    4: [[0.29, 0.27, 0.36, 0.46, -3], [0.71, 0.28, 0.36, 0.46, 4], [0.3, 0.73, 0.36, 0.46, 3], [0.7, 0.72, 0.36, 0.46, -4]]
  };
  function polaroid(ctx, ph, cx, cy, bw, bh, rot, u, tape, fitMode) {
    const pad = Math.min(bw, bh) * 0.05, bottom = pad * 3.2;
    const inner = { w: bw - 2 * pad, h: bh - pad - bottom };
    let pw = inner.w, phh = inner.h;
    if (ph && fitMode !== 'cover') { const c = containRect(ph.w, ph.h, { x: 0, y: 0, w: inner.w, h: inner.h }); pw = c.w; phh = c.h; }
    const fw = pw + 2 * pad, fh = phh + pad + bottom;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(rot * Math.PI / 180);
    ctx.save();
    ctx.shadowColor = 'rgba(60,40,20,.28)'; ctx.shadowBlur = 22 * u; ctx.shadowOffsetY = 8 * u;
    ctx.fillStyle = '#fffdf8'; ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
    ctx.restore();
    photoIn(ctx, ph, { x: -fw / 2 + pad, y: -fh / 2 + pad, w: pw, h: phh }, { fit: fitMode === 'cover' ? 'cover' : 'contain' });
    if (tape) {
      ctx.fillStyle = tape; ctx.globalAlpha *= 0.8;
      ctx.rotate(-rot * 1.5 * Math.PI / 180);
      ctx.fillRect(-fw * 0.16, -fh / 2 - 14 * u, fw * 0.32, 30 * u);
    }
    ctx.restore();
  }
  function confetti(ctx, W, H, u, seed) {
    for (let i = 0; i < 26; i++) {
      const x = ((i * 0.618 + seed * 0.13) % 1) * W, y = ((i * 0.377 + seed * 0.29) % 1) * H;
      ctx.fillStyle = POP_COLORS[i % POP_COLORS.length];
      ctx.globalAlpha = 0.35 * SEG_A;
      ctx.beginPath(); ctx.arc(x, y, (6 + (i % 4) * 4) * u, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = SEG_A;
  }
  STYLES.pop = {
    trans: 'page', fade: '#fdf6e9',
    bg(ctx, W, H, u) {
      ctx.fillStyle = '#fdf6e9'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(197,160,91,.16)';
      const step = 44 * u;
      for (let y = step / 2; y < H; y += step) for (let x = (Math.round(y / step) % 2) * step / 2; x < W; x += step) { ctx.beginPath(); ctx.arc(x, y, 2.6 * u, 0, Math.PI * 2); ctx.fill(); }
    },
    slide(ctx, env, seg, lt, W, H, u) {
      confetti(ctx, W, H, u, seg.slot || 0);
      const k = seg.photos.length;
      const lay = POP_LAYOUT[Math.min(4, k)];
      const flip = (seg.slot || 0) % 2 ? -1 : 1;
      const top = H * 0.04, area = { x: W * 0.05, y: top, w: W * 0.9, h: H * 0.92 };
      seg.photos.forEach((pi, i) => {
        const L = lay[i];
        const pIn = easeOut(prog(lt, 0.1 + i * 0.18, 0.75 + i * 0.18));
        alpha(ctx, pIn);
        const cx = area.x + area.w * L[0]; // 並び順は保つ（傾きだけ左右反転）
        const cy = area.y + area.h * L[1] - (1 - pIn) * 24 * u;
        const sc = 1.06 - 0.06 * pIn;
        polaroid(ctx, env.photo(pi), cx, cy, area.w * L[2] * sc, area.h * L[3] * sc, L[4] * flip, u, POP_COLORS[(pi + i) % POP_COLORS.length], env.fit);
      });
      alpha(ctx, 1);
    },
    caption(ctx, text, a, W, H, u) {
      alpha(ctx, a);
      ctx.save();
      ctx.translate(W * 0.5, H * 0.9 + (1 - a) * 20 * u); ctx.rotate(-1.5 * Math.PI / 180);
      const r = fit(ctx, text, W * 0.62, 1, s => '700 ' + s + 'px ' + ROUND, 44 * u, 24 * u, 0.05);
      ctx.font = '700 ' + r.size + 'px ' + ROUND;
      const w = measureSpaced(ctx, r.lines[0], 0.05 * r.size) + 80 * u, h = r.size * 2;
      ctx.shadowColor = 'rgba(60,40,20,.22)'; ctx.shadowBlur = 14 * u; ctx.shadowOffsetY = 5 * u;
      ctx.fillStyle = '#FFE28A'; rr(ctx, -w / 2, -h / 2, w, h, 10 * u); ctx.fill();
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.fillStyle = '#14283E'; ctx.textBaseline = 'middle';
      drawSpaced(ctx, r.lines[0], 0, 2 * u, 0.05 * r.size, 'center');
      ctx.restore();
    },
    titleCard(ctx, W, H, u, a, main, sub, size) {
      ctx.save();
      ctx.translate(W / 2, H * 0.47 + (1 - a) * 30 * u); ctx.rotate(-1.2 * Math.PI / 180);
      const r = fit(ctx, main || ' ', W * 0.62, 2, s => '800 ' + s + 'px ' + ROUND, size * u, 40 * u, 0.04);
      ctx.font = '800 ' + r.size + 'px ' + ROUND;
      const tw = Math.max(...r.lines.map(l => measureSpaced(ctx, l, 0.04 * r.size)));
      const cw = Math.max(tw + 140 * u, W * 0.5), ch = r.size * 1.4 * r.lines.length + (sub ? 120 : 80) * u;
      ctx.shadowColor = 'rgba(60,40,20,.25)'; ctx.shadowBlur = 26 * u; ctx.shadowOffsetY = 10 * u;
      ctx.fillStyle = '#fffdf8'; ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.fillStyle = 'rgba(247,183,163,.85)'; ctx.fillRect(-cw / 2 - 20 * u, -ch / 2 - 12 * u, 150 * u, 34 * u);
      ctx.fillStyle = 'rgba(158,210,198,.85)'; ctx.fillRect(cw / 2 - 130 * u, ch / 2 - 22 * u, 150 * u, 34 * u);
      ctx.fillStyle = '#14283E'; ctx.textBaseline = 'middle';
      const lh = r.size * 1.4, top = -ch / 2 + 40 * u + lh / 2;
      r.lines.forEach((l, i) => drawSpaced(ctx, l, 0, top + i * lh, 0.04 * r.size, 'center'));
      if (sub) {
        ctx.fillStyle = '#E07A5F';
        textBlock(ctx, sub, { x: 0, cy: ch / 2 - 46 * u, maxW: cw - 80 * u, maxLines: 1, size: 36 * u, font: s => '700 ' + s + 'px ' + ROUND });
      }
      ctx.restore();
    },
    opening(ctx, env, seg, lt, W, H, u) {
      confetti(ctx, W, H, u, 7);
      // 背景にポラロイドを数枚
      for (let i = 0; i < Math.min(3, env.count); i++) {
        const pIn = easeOut(prog(lt, 0.1 + i * 0.25, 0.9 + i * 0.25));
        alpha(ctx, pIn * 0.95);
        const pos = [[0.16, 0.3, -7], [0.84, 0.32, 6], [0.82, 0.78, -4]][i];
        polaroid(ctx, env.photo(i), W * pos[0], H * pos[1] - (1 - pIn) * 20 * u, W * 0.24, H * 0.42, pos[2], u, POP_COLORS[i], 'cover');
      }
      const a = easeOut(prog(lt, 0.5, 1.4));
      alpha(ctx, a);
      this.titleCard(ctx, W, H, u, a, env.texts.title, env.texts.subtitle, 92);
      if (env.texts.info) {
        alpha(ctx, ease(prog(lt, 1.4, 2.3)));
        ctx.fillStyle = '#14283E';
        textBlock(ctx, env.texts.info, { x: W / 2, cy: H * 0.13, maxW: W * 0.6, maxLines: 1, size: 34 * u, font: s => '700 ' + s + 'px ' + ROUND, sp: 0.1 });
      }
      alpha(ctx, 1);
    },
    ending(ctx, env, seg, lt, W, H, u) {
      confetti(ctx, W, H, u, 3);
      const a = easeOut(prog(lt, 0.3, 1.2));
      alpha(ctx, a);
      this.titleCard(ctx, W, H, u, a, env.texts.ending || ' ', env.texts.org, 72);
      alpha(ctx, 1);
    }
  };

  // DESIGN 05 シンプル・上品：明るいグレーの余白、写真が主役、細い文字、自然なフェード
  STYLES.simple = {
    trans: 'cross', fade: '#f2f1ee',
    bg(ctx, W, H) { ctx.fillStyle = '#f2f1ee'; ctx.fillRect(0, 0, W, H); },
    area(W, H) { return { x: W * 0.06, y: H * 0.06, w: W * 0.88, h: H * 0.78 }; },
    slide(ctx, env, seg, lt, W, H) {
      const r = this.area(W, H);
      if (seg.photos.length === 1) {
        photoIn(ctx, env.photo(seg.photos[0]), r, { fit: env.fit, motion: seg.motion, p: lt / seg.dur, amt: 0.035, frame: 'thin' });
      } else {
        multi(ctx, env, seg, lt, r, H * 0.02, { frame: 'thin' });
      }
    },
    caption(ctx, text, a, W, H, u) {
      alpha(ctx, a);
      ctx.fillStyle = '#3a3a3a';
      textBlock(ctx, text, { x: W / 2, cy: H * 0.92, maxW: W * 0.84, maxLines: 1, size: 38 * u, font: s => '500 ' + s + 'px ' + SANS, sp: 0.12 });
    },
    opening(ctx, env, seg, lt, W, H, u) {
      const t = env.texts;
      const a = ease(prog(lt, 0.5, 1.8));
      alpha(ctx, a);
      ctx.fillStyle = '#1f1f1f';
      const tb = textBlock(ctx, t.title || ' ', { x: W / 2, cy: H * 0.45, maxW: W * 0.8, maxLines: 2, size: 84 * u, font: s => '500 ' + s + 'px ' + SANS, sp: 0.1, lh: 1.45 });
      const lw = W * 0.08 * ease(prog(lt, 1.2, 2.4));
      ctx.fillStyle = '#8c8c8c'; ctx.fillRect(W / 2 - lw / 2, tb.bottom + 24 * u, lw, 1.5 * u);
      alpha(ctx, ease(prog(lt, 1.6, 2.8)));
      ctx.fillStyle = '#6b6b6b';
      if (t.subtitle) textBlock(ctx, t.subtitle, { x: W / 2, cy: tb.bottom + 74 * u, maxW: W * 0.8, maxLines: 1, size: 36 * u, font: s => '400 ' + s + 'px ' + SANS, sp: 0.14 });
      if (t.info) textBlock(ctx, t.info, { x: W / 2, cy: H * 0.88, maxW: W * 0.8, maxLines: 1, size: 28 * u, font: s => '500 ' + s + 'px ' + SANS, sp: 0.3 });
      alpha(ctx, 1);
    },
    ending(ctx, env, seg, lt, W, H, u) {
      const t = env.texts;
      alpha(ctx, ease(prog(lt, 0.4, 1.6)));
      ctx.fillStyle = '#1f1f1f';
      if (t.ending) textBlock(ctx, t.ending, { x: W / 2, cy: H * 0.45, maxW: W * 0.8, maxLines: 3, size: 64 * u, font: s => '500 ' + s + 'px ' + SANS, sp: 0.08, lh: 1.7 });
      alpha(ctx, ease(prog(lt, 1.6, 2.8)));
      ctx.fillStyle = '#6b6b6b';
      if (t.org) textBlock(ctx, t.org, { x: W / 2, cy: H * 0.8, maxW: W * 0.8, maxLines: 1, size: 32 * u, font: s => '500 ' + s + 'px ' + SANS, sp: 0.2 });
      alpha(ctx, 1);
    }
  };

  // ───────── 場面の描画 ─────────
  function drawSeg(ctx, env, st, seg, t, W, H, u, a) {
    SEG_A = a;
    ctx.globalAlpha = a;
    st.bg(ctx, W, H, u);
    const lt = t - seg.start;
    if (seg.type === 'slide') {
      st.slide(ctx, env, seg, lt, W, H, u);
      if (seg.caption && env.captions !== false) {
        const ca = win(lt, Math.min(0.6, seg.dur * 0.2), seg.dur - seg.trOut * 0.4, 0.6, 0.5);
        if (ca > 0) st.caption(ctx, seg.caption, ca, W, H, u);
      }
    } else if (seg.type === 'opening') st.opening(ctx, env, seg, lt, W, H, u);
    else if (seg.type === 'ending') st.ending(ctx, env, seg, lt, W, H, u);
    else if (seg.type === 'card' && st.card) st.card(ctx, env, seg, lt, W, H, u);
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.shadowColor = 'transparent';
    SEG_A = 1;
    ctx.globalAlpha = 1;
  }

  /**
   * 時刻 t（秒）の1コマを描く
   */
  function drawFrame(ctx, W, H, tl, t, env) {
    const st = STYLES[env.design] || STYLES.simple;
    const u = H / 1080;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'middle';
    st.bg(ctx, W, H, u);
    const act = root.ESM.Timeline.activeAt(tl, t);
    if (act.length === 1) {
      drawSeg(ctx, env, st, act[0], t, W, H, u, 1);
    } else if (act.length >= 2) {
      const A = act[0], B = act[1];
      const p = ease((t - B.start) / Math.max(0.01, B.trIn));
      switch (st.trans) {
        case 'dip': // 暗転（予告編）
          if (p < 0.5) drawSeg(ctx, env, st, A, t, W, H, u, 1 - p * 2);
          else drawSeg(ctx, env, st, B, t, W, H, u, (p - 0.5) * 2);
          break;
        case 'slide': // 右からすっと入る（爽やか）
          drawSeg(ctx, env, st, A, t, W, H, u, 1);
          ctx.save(); ctx.translate((1 - p) * W * 0.06, 0);
          drawSeg(ctx, env, st, B, t, W, H, u, p);
          ctx.restore();
          break;
        case 'page': // ページをめくるように左へ（ポップ）
          drawSeg(ctx, env, st, B, t, W, H, u, 1);
          ctx.save(); ctx.translate(-p * W * 0.12, 0);
          drawSeg(ctx, env, st, A, t, W, H, u, 1 - p);
          ctx.restore();
          break;
        default: // クロスフェード
          drawSeg(ctx, env, st, A, t, W, H, u, 1);
          drawSeg(ctx, env, st, B, t, W, H, u, p);
      }
    }
    if (st.bars) { // シネマスコープの黒帯
      const b = st.band(W, H);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, b.y); ctx.fillRect(0, b.y + b.h, W, H - b.y - b.h);
    }
    // 全体のフェードイン（最初 0.8 秒）とフェードアウト（最後 1.6 秒）
    const D = tl.duration;
    const f = Math.max(1 - prog(t, 0, 0.8), prog(t, D - 1.6, D - 0.15));
    if (f > 0) { ctx.globalAlpha = f; ctx.fillStyle = st.fade; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }

  /** 書き出し中に、少し先の写真を先に読み込んでおくための一覧 */
  function photosAround(tl, t, ahead) {
    const out = new Set();
    for (const s of tl.segments) {
      if (s.start > t + ahead) break;
      if (s.start + s.dur < t) continue;
      if (s.photos) s.photos.forEach(i => out.add(i));
    }
    return Array.from(out);
  }

  const api = { drawFrame, photosAround, STYLES, wrapJa, fonts: { SERIF, SANS, ROUND } };
  root.ESM = root.ESM || {};
  root.ESM.Renderer = api;
})(typeof window !== 'undefined' ? window : globalThis);

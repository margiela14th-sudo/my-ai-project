/*
 * app.js — 画面の操作（5つのステップ）をまとめる
 */
(function () {
  'use strict';
  const { Templates, Timeline, ImageManager, Renderer, Bgm, Exporter } = window.ESM;
  const $ = id => document.getElementById(id);
  const fmtTime = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  const images = new ImageManager();
  const state = {
    occasion: 'term2',
    design: 'emotional',
    designTouched: false,
    duration: 120,
    durationTouched: false,
    tl: null,
    resultUrl: null
  };

  // ───────── 共通 ─────────
  let toastTimer = 0;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
  }
  function el(tag, attrs, children) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    }
    (children || []).forEach(c => e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
    return e;
  }
  function alertBox(level, html) {
    const d = el('div', { class: 'alert ' + level });
    d.innerHTML = html;
    return d;
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ───────── STEP1 用途 ─────────
  function renderOccasions() {
    const box = $('occasionList');
    box.innerHTML = '';
    const groups = [];
    Templates.OCCASIONS.forEach(o => { let g = groups.find(x => x.name === o.group); if (!g) groups.push(g = { name: o.group, items: [] }); g.items.push(o); });
    groups.forEach(g => {
      const row = el('div', { class: 'occ-row' });
      g.items.forEach(o => row.appendChild(el('button', { type: 'button', class: 'occasion', 'data-id': o.id, 'aria-pressed': String(o.id === state.occasion), text: o.label, onclick: () => applyOccasion(o.id) })));
      box.appendChild(el('div', { class: 'occ-group' }, [el('h3', { text: g.name }), row]));
    });
  }

  function applyOccasion(id, silent) {
    const o = Templates.getOccasion(id);
    state.occasion = o.id;
    document.querySelectorAll('.occasion').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === o.id)));
    $('titleInput').value = o.titles[0] || '';
    $('subtitleInput').value = o.subtitles[0] || '';
    $('endingInput').value = o.endings[0] || '';
    $('captionInput').value = o.captions.join('\n');
    $('eventInput').value = o.event;
    chips('titleChips', o.titles, v => { $('titleInput').value = v; changed(); });
    chips('subtitleChips', o.subtitles.filter(Boolean), v => { $('subtitleInput').value = v; changed(); });
    chips('endingChips', o.endings.filter(Boolean), v => { $('endingInput').value = v; changed(); });
    chips('captionChips', o.captions, v => {
      const cur = $('captionInput').value.split('\n').map(s => s.trim()).filter(Boolean);
      if (!cur.includes(v)) cur.push(v);
      $('captionInput').value = cur.join('\n'); changed();
    });
    if (!state.designTouched) setDesign(o.design, false);
    if (!state.durationTouched) setDuration(o.duration, false);
    if (!silent) toast('「' + o.label + '」用のタイトルと言葉を入れました。STEP4 で自由に変えられます。');
    changed();
  }

  function chips(id, list, onPick) {
    const box = $(id);
    box.innerHTML = '';
    list.forEach(v => box.appendChild(el('button', { type: 'button', class: 'chip', text: v.replace(/\n/g, ' / '), title: 'この言葉を使う', onclick: () => onPick(v) })));
  }

  // ───────── STEP2 写真 ─────────
  let loadingPhotos = false;
  async function addFiles(files) {
    if (!files || !files.length || loadingPhotos) return;
    loadingPhotos = true;
    const prog = $('loadProgress'), bar = prog.querySelector('i'), label = prog.querySelector('.label');
    prog.hidden = false;
    $('loadErrors').innerHTML = '';
    const res = await images.addFiles(files, (i, n) => {
      bar.style.width = (n ? i / n * 100 : 100) + '%';
      label.textContent = i < n ? '写真を読み込んでいます… ' + i + ' / ' + n : '読み込み完了';
    });
    loadingPhotos = false;
    setTimeout(() => { prog.hidden = true; }, 800);
    if (res.errors.length) {
      const items = res.errors.slice(0, 12).map(e => '<li><b>' + esc(e.name) + '</b>：' + esc(e.reason) + '</li>').join('');
      const more = res.errors.length > 12 ? '<li>ほか ' + (res.errors.length - 12) + ' 件</li>' : '';
      $('loadErrors').appendChild(alertBox('error', '読み込めなかったファイルが ' + res.errors.length + ' 件あります。<ul>' + items + more + '</ul>'));
    }
    if (res.added) toast(res.added + ' 枚の写真を追加しました。');
    renderPhotos();
    changed();
  }

  function renderPhotos() {
    const grid = $('photoGrid');
    grid.innerHTML = '';
    const n = images.count;
    $('photoTools').hidden = n === 0;
    $('reorderHint').hidden = n < 2;
    $('photoCount').textContent = n;
    images.photos.forEach((p, i) => {
      const li = el('li', { class: 'photo', draggable: 'true', 'data-id': p.id, title: p.name });
      li.appendChild(el('img', { src: p.thumbUrl, alt: (i + 1) + '枚目：' + p.name, loading: 'lazy' }));
      li.appendChild(el('span', { class: 'no', text: String(i + 1) }));
      li.appendChild(el('button', { type: 'button', class: 'del', 'aria-label': (i + 1) + '枚目を削除', title: '削除', text: '×', onclick: () => { images.remove(p.id); renderPhotos(); changed(); } }));
      const left = el('button', { type: 'button', 'aria-label': '前へ', title: '前へ', text: '◀', onclick: () => { images.move(p.id, i - 1); renderPhotos(); changed(); } });
      const right = el('button', { type: 'button', 'aria-label': '後ろへ', title: '後ろへ', text: '▶', onclick: () => { images.move(p.id, i + 1); renderPhotos(); changed(); } });
      if (i === 0) left.disabled = true;
      if (i === n - 1) right.disabled = true;
      li.appendChild(el('span', { class: 'mv' }, [left, right]));
      grid.appendChild(li);
    });
    updateStepper();
  }

  function setupPhotoDnD() {
    const grid = $('photoGrid');
    let dragId = null;
    const clearMarks = () => grid.querySelectorAll('.drop-before,.drop-after').forEach(x => x.classList.remove('drop-before', 'drop-after'));
    grid.addEventListener('dragstart', e => {
      const li = e.target.closest('.photo'); if (!li) return;
      dragId = li.dataset.id;
      li.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/x-photo-id', dragId);
    });
    grid.addEventListener('dragend', e => { const li = e.target.closest('.photo'); if (li) li.classList.remove('dragging'); clearMarks(); dragId = null; });
    grid.addEventListener('dragover', e => {
      if (!dragId) return;
      e.preventDefault();
      const li = e.target.closest('.photo'); clearMarks();
      if (!li || li.dataset.id === dragId) return;
      const r = li.getBoundingClientRect();
      li.classList.add(e.clientX < r.left + r.width / 2 ? 'drop-before' : 'drop-after');
    });
    grid.addEventListener('drop', e => {
      if (!dragId) return; // ファイルのドロップは下の処理へ
      e.preventDefault(); e.stopPropagation();
      const li = e.target.closest('.photo');
      if (li && li.dataset.id !== dragId) {
        const r = li.getBoundingClientRect();
        const after = e.clientX >= r.left + r.width / 2;
        let to = images.photos.findIndex(p => p.id === li.dataset.id) + (after ? 1 : 0);
        const from = images.photos.findIndex(p => p.id === dragId);
        if (from < to) to--;
        images.move(dragId, to);
        renderPhotos(); changed();
      }
      clearMarks();
    });

    // ファイルのドラッグ＆ドロップ
    const dz = $('dropzone');
    const card = $('step2');
    const isFiles = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    card.addEventListener('dragover', e => { if (isFiles(e)) { e.preventDefault(); dz.classList.add('over'); } });
    card.addEventListener('dragleave', e => { if (!card.contains(e.relatedTarget)) dz.classList.remove('over'); });
    card.addEventListener('drop', e => { if (isFiles(e)) { e.preventDefault(); dz.classList.remove('over'); addFiles(e.dataTransfer.files); } });
    // 枠の外に落としたときにブラウザが写真を開いてしまうのを防ぐ
    window.addEventListener('dragover', e => { if (isFiles(e)) e.preventDefault(); });
    window.addEventListener('drop', e => { if (isFiles(e)) e.preventDefault(); });

    const input = $('fileInput');
    dz.addEventListener('click', () => input.click());
    dz.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
    $('addMoreBtn').addEventListener('click', () => input.click());
    input.addEventListener('change', () => { addFiles(Array.from(input.files)); input.value = ''; });
    $('clearPhotosBtn').addEventListener('click', () => {
      if (!confirm('読み込んだ写真をすべて削除しますか？（元の写真ファイルは消えません）')) return;
      images.clear(); renderPhotos(); changed();
    });
    document.querySelectorAll('[data-sort]').forEach(b => b.addEventListener('click', () => {
      const missing = images.sort(b.dataset.sort);
      renderPhotos(); changed();
      if (b.dataset.sort === 'date') {
        toast(missing ? '撮影日時が分からない写真が ' + missing + ' 枚あったので、後ろにまとめました。' : '撮影日時の順に並べました。');
      } else toast(b.textContent + 'に並べました。');
    }));
  }

  // ───────── STEP3 デザイン ─────────
  function renderDesigns() {
    const box = $('designList');
    box.innerHTML = '';
    Templates.DESIGNS.forEach(d => {
      const c = el('canvas', { width: '384', height: '216', 'aria-hidden': 'true' });
      const b = el('button', { type: 'button', class: 'design', 'data-id': d.id, 'aria-pressed': String(d.id === state.design), onclick: () => { state.designTouched = true; setDesign(d.id, true); } }, [
        c, el('div', { class: 'd-body' }, [el('div', { class: 'd-no', text: 'DESIGN ' + d.no }), el('div', { class: 'd-name', text: d.name }), el('div', { class: 'd-desc', text: d.short })])
      ]);
      box.appendChild(b);
    });
  }
  let thumbTimer = 0;
  function drawDesignThumbs() {
    clearTimeout(thumbTimer);
    thumbTimer = setTimeout(() => {
      document.querySelectorAll('.design').forEach(b => {
        const d = Templates.getDesign(b.dataset.id);
        const c = b.querySelector('canvas');
        const tl = Timeline.build({ count: images.count, design: d, duration: 60, opening: true, ending: true, captions: [] });
        const env = makeEnv(d.id, true);
        Renderer.drawFrame(c.getContext('2d'), c.width, c.height, tl, Math.min(d.timing.open - 0.6, 4.4), env);
      });
    }, 200);
  }
  function setDesign(id, user) {
    state.design = id;
    document.querySelectorAll('.design').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
    if (user) { toast('デザイン「' + Templates.getDesign(id).name + '」にしました。'); changed(); }
  }

  // ───────── STEP4 設定 ─────────
  function renderDurations() {
    const box = $('durationButtons');
    box.innerHTML = '';
    Templates.DURATIONS.forEach(d => {
      const lab = el('label', { class: 'seg' });
      const inp = el('input', { type: 'radio', name: 'duration', value: String(d.value) });
      inp.addEventListener('change', () => { state.durationTouched = true; setDuration(d.value, true); });
      lab.appendChild(inp);
      lab.appendChild(el('span', { text: d.label }));
      box.appendChild(lab);
    });
  }
  function setDuration(v, user) {
    state.duration = v;
    document.querySelectorAll('input[name="duration"]').forEach(i => { i.checked = i.value === String(v); });
    if (user) changed();
  }
  const radio = name => (document.querySelector('input[name="' + name + '"]:checked') || {}).value;

  function texts() {
    const year = $('yearInput').value.trim(), event = $('eventInput').value.trim();
    return {
      title: $('titleInput').value.trim(),
      subtitle: $('subtitleInput').value.trim(),
      info: [year, event].filter(Boolean).join('　'),
      org: [$('schoolInput').value.trim(), $('classInput').value.trim()].filter(Boolean).join('　'),
      ending: $('endingInput').value.trim()
    };
  }
  function captions() { return $('captionInput').value.split('\n').map(s => s.trim()).filter(Boolean); }

  function makeEnv(designId, thumbs) {
    return {
      design: designId || state.design,
      count: images.count,
      photo: i => (i >= 0 && i < images.count ? (thumbs ? thumbOnly(i) : images.drawable(i)) : null),
      texts: texts(),
      fit: radio('fit') || 'contain'
    };
  }
  function thumbOnly(i) { const p = images.photos[i]; return { img: p.thumb, w: p.w, h: p.h, bg: p.bg }; }

  function rebuild() {
    const design = Templates.getDesign(state.design);
    state.tl = Timeline.build({
      count: images.count, design, duration: state.duration,
      opening: $('openingOn').checked, ending: $('endingOn').checked,
      captions: captions(), durationOptions: [60, 120, 180, 300]
    });
    const tl = state.tl, s = tl.stats;
    // 構成の説明
    let info = '';
    if (!images.count) info = '写真を追加すると、動画の長さと1枚あたりの表示時間がここに出ます。';
    else {
      info = '動画の長さ <b>' + fmtTime(tl.duration) + '</b>（' + Timeline.fmt(tl.duration) + '）／ 写真 ' + s.photos + '枚 ／ ';
      info += s.multiSlots ? '写真の画面 ' + s.slots + '個（1画面 約' + s.visiblePerSlot.toFixed(1) + '秒）' : '1枚あたり 約' + s.visiblePerSlot.toFixed(1) + '秒';
    }
    $('planInfo').innerHTML = info;
    const w = $('planWarnings'); w.innerHTML = '';
    tl.warnings.forEach(x => {
      const box = alertBox(x.level === 'warn' ? 'warn' : 'info', esc(x.message));
      if (x.suggest) {
        const label = x.suggest === 'auto' ? '「おまかせ」にする' : '「' + Timeline.fmt(x.suggest) + '」にする';
        box.appendChild(el('div', {}, [el('button', { type: 'button', class: 'btn btn-sm', text: label, onclick: () => { state.durationTouched = true; setDuration(x.suggest, true); } })]));
      }
      w.appendChild(box);
    });
    $('endingInput').disabled = !$('endingOn').checked;
    updateFormatInfo();
    player.timelineChanged();
    drawDesignThumbs();
    updateStepper();
  }
  let changeTimer = 0;
  function changed() { clearTimeout(changeTimer); changeTimer = setTimeout(rebuild, 120); }

  // ───────── BGM ─────────
  let audioCtx = null;
  function getAC() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }
  function setupBgm() {
    const input = $('bgmInput');
    $('bgmPick').addEventListener('click', () => input.click());
    input.addEventListener('change', async () => {
      const f = input.files[0]; input.value = '';
      if (!f) return;
      $('bgmName').textContent = '読み込んでいます…';
      try {
        await Bgm.load(f, getAC());
        toast('BGM「' + f.name + '」を読み込みました。');
      } catch (e) {
        Bgm.clear();
        updateBgmUi();
        $('bgmName').textContent = '⚠ ' + e.message;
        return;
      }
      updateBgmUi(); changed();
    });
    $('bgmClear').addEventListener('click', () => { Bgm.clear(); updateBgmUi(); changed(); });
    $('bgmVolume').addEventListener('input', e => { Bgm.volume = e.target.value / 100; $('bgmVolumeOut').textContent = e.target.value; player.audioChanged(); });
    $('bgmOffset').addEventListener('input', e => { Bgm.offset = +e.target.value; $('bgmOffsetOut').textContent = fmtTime(Bgm.offset); player.audioChanged(); });
    $('bgmFadeIn').addEventListener('change', e => { Bgm.fadeIn = e.target.checked; player.audioChanged(); });
    $('bgmFadeOut').addEventListener('change', e => { Bgm.fadeOut = e.target.checked; player.audioChanged(); });
    $('bgmLoop').addEventListener('change', e => { Bgm.loop = e.target.checked; player.audioChanged(); });
  }
  function updateBgmUi() {
    const on = Bgm.loaded;
    $('bgmName').textContent = on ? '♪ ' + Bgm.name + '（' + fmtTime(Bgm.length) + '）' : 'BGMなし';
    $('bgmClear').hidden = !on;
    $('bgmVolRow').hidden = !on;
    $('bgmAdvanced').hidden = !on;
    if (on) {
      $('bgmOffset').max = Math.max(0, Math.floor(Bgm.length - 1));
      $('bgmOffset').value = Bgm.offset;
      $('bgmOffsetOut').textContent = fmtTime(Bgm.offset);
    }
  }

  // ───────── STEP5 上映（プレビューと全画面上映は同じ再生エンジン） ─────────
  const player = (function () {
    const preview = $('previewCanvas');
    let canvas = preview, ctx = preview.getContext('2d', { alpha: false });
    let poster = true; // まだ再生していないときは、タイトルが見える場面を表示
    let cur = 0, playing = false, perf0 = 0, t0 = 0, handle = null, gainNode = null, raf = 0, redrawQueued = false;
    let onEnd = null;
    const D = () => (state.tl ? state.tl.duration : 0);
    const listeners = [];

    function draw() {
      if (!state.tl) return;
      const env = makeEnv();
      const s0 = state.tl.segments[0];
      const tt = poster && cur === 0 && s0 ? Math.min(s0.dur * 0.6, 3.5) : cur;
      images.ensure(Renderer.photosAround(state.tl, tt, canvas === preview ? 3 : 6));
      Renderer.drawFrame(ctx, canvas.width, canvas.height, state.tl, tt, env);
      listeners.forEach(f => f(cur, D(), playing));
    }
    function startAudio() {
      stopAudio();
      if (!Bgm.loaded) return;
      const ac = getAC();
      if (!gainNode) { gainNode = ac.createGain(); gainNode.connect(ac.destination); }
      gainNode.gain.value = $('previewVol').value / 100;
      handle = Bgm.schedule(ac, gainNode, cur, D(), ac.currentTime + 0.02);
    }
    function stopAudio() { if (handle) { handle.stop(); handle = null; } }
    function loop() {
      if (!playing) return;
      cur = t0 + (performance.now() - perf0) / 1000;
      if (cur >= D()) {
        cur = D(); draw();
        if (onEnd && onEnd() === 'loop') { cur = 0; perf0 = performance.now(); t0 = 0; startAudio(); raf = requestAnimationFrame(loop); return; }
        pause(); return;
      }
      draw();
      raf = requestAnimationFrame(loop);
    }
    function play() {
      if (!state.tl) return;
      if (cur >= D() - 0.05) cur = 0;
      poster = false; playing = true; perf0 = performance.now(); t0 = cur;
      startAudio();
      loop();
      listeners.forEach(f => f(cur, D(), playing));
    }
    function pause() {
      playing = false; cancelAnimationFrame(raf); stopAudio();
      listeners.forEach(f => f(cur, D(), playing));
    }
    function seek(t) {
      poster = false;
      cur = Math.max(0, Math.min(D(), t));
      if (playing) { perf0 = performance.now(); t0 = cur; startAudio(); }
      draw();
    }
    images.onCacheUpdate = () => {
      if (playing || redrawQueued || exporting) return;
      redrawQueued = true;
      requestAnimationFrame(() => { redrawQueued = false; draw(); });
    };
    return {
      play, pause, seek, draw,
      get playing() { return playing; },
      get time() { return cur; },
      get duration() { return D(); },
      onUpdate(f) { listeners.push(f); },
      setOnEnd(f) { onEnd = f; },
      /** 描く先の画面を切り替える（プレビュー ⇔ 上映画面） */
      attach(c) { canvas = c || preview; ctx = canvas.getContext('2d', { alpha: false }); draw(); },
      setVolume(v) { if (gainNode) gainNode.gain.value = v; },
      timelineChanged() {
        if (cur > D()) cur = D();
        if (playing) { perf0 = performance.now(); t0 = cur; startAudio(); }
        else draw();
        listeners.forEach(f => f(cur, D(), playing));
      },
      audioChanged() { if (playing) { perf0 = performance.now(); t0 = cur; startAudio(); } },
      reset() { pause(); cur = 0; poster = true; draw(); }
    };
  })();

  // プレビューの操作
  (function () {
    player.onUpdate((cur, D, playing) => {
      $('curTime').textContent = fmtTime(cur);
      $('totalTime').textContent = fmtTime(D);
      $('seek').value = D ? Math.round(cur / D * 1000) : 0;
      $('playBtn').textContent = playing ? '❚❚' : '▶';
      $('playBtn').setAttribute('aria-label', playing ? '一時停止' : '再生');
      $('bigPlay').hidden = playing || theater.open;
    });
    $('playBtn').addEventListener('click', () => (player.playing ? player.pause() : player.play()));
    $('bigPlay').addEventListener('click', () => player.play());
    $('previewCanvas').addEventListener('click', () => (player.playing ? player.pause() : player.play()));
    $('restartBtn').addEventListener('click', () => { player.seek(0); if (!player.playing) player.play(); });
    $('seek').addEventListener('input', e => player.seek(e.target.value / 1000 * player.duration));
    $('previewVol').addEventListener('input', e => player.setVolume(e.target.value / 100));
    $('fullBtn').addEventListener('click', () => theater.start(false));
  })();

  // ───────── 全画面上映 ─────────
  const theater = (function () {
    const box = $('theater'), cv = $('theaterCanvas');
    let open = false, idleTimer = 0, wakeLock = null;

    function sizeCanvas() {
      // 画面の解像度に合わせて描く（重くなりすぎないよう 1920×1080 まで）
      const dpr = window.devicePixelRatio || 1;
      const w = Math.min(window.innerWidth, window.innerHeight * 16 / 9) * dpr;
      const W = Math.max(640, Math.min(1920, Math.round(w / 16) * 16));
      const H = Math.round(W * 9 / 16);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      if (open) player.draw();
    }
    function showBar() {
      box.classList.remove('idle');
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => { if (player.playing) box.classList.add('idle'); }, 2500);
    }
    async function requestWake() {
      try { if (navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { wakeLock = null; }
    }
    async function start(fromStart) {
      if (!images.count) { toast('先に写真を追加してください（STEP2）。'); location.hash = '#step2'; return; }
      if (exporting) return;
      rebuild(); clearTimeout(changeTimer);
      player.pause();
      open = true;
      box.hidden = false;
      $('thEnd').hidden = true;
      try {
        if (box.requestFullscreen) await box.requestFullscreen();
        else if (box.webkitRequestFullscreen) box.webkitRequestFullscreen();
      } catch (e) { /* 全画面にできなくても、画面いっぱいの表示で上映する */ }
      sizeCanvas();
      player.attach(cv);
      // 最初の場面の写真を読み込んでから始める（最大2秒）
      const t = fromStart === false ? player.time : 0;
      $('thWait').hidden = false;
      await Promise.race([images.ensure(Renderer.photosAround(state.tl, t, 8)), new Promise(r => setTimeout(r, 2000))]);
      $('thWait').hidden = true;
      if (!open) return;
      player.seek(t >= player.duration - 0.05 ? 0 : t);
      player.play();
      requestWake();
      showBar();
    }
    function stop() {
      if (!open) return;
      open = false;
      player.pause();
      box.hidden = true;
      clearTimeout(idleTimer);
      if (wakeLock) { wakeLock.release().catch(() => { }); wakeLock = null; }
      if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
      player.attach(null);
    }
    player.setOnEnd(() => {
      if (!open) return 'stop';
      if ($('loopOn').checked) return 'loop';
      $('thEnd').hidden = false;
      box.classList.remove('idle');
      return 'stop';
    });
    player.onUpdate((cur, D, playing) => {
      if (!open) return;
      $('thCur').textContent = fmtTime(cur);
      $('thTotal').textContent = fmtTime(D);
      $('thSeek').value = D ? Math.round(cur / D * 1000) : 0;
      $('thPlay').textContent = playing ? '❚❚' : '▶';
      $('thPlay').setAttribute('aria-label', playing ? '一時停止' : '再生');
      if (playing) $('thEnd').hidden = true;
    });
    const toggle = () => { if (player.playing) { player.pause(); showBar(); } else { $('thEnd').hidden = true; player.play(); showBar(); } };
    $('theaterBtn').addEventListener('click', () => start(true));
    $('thPlay').addEventListener('click', toggle);
    cv.addEventListener('click', toggle);
    $('thRestart').addEventListener('click', () => { player.seek(0); player.play(); showBar(); });
    $('thAgain').addEventListener('click', () => { player.seek(0); player.play(); showBar(); });
    $('thSeek').addEventListener('input', e => { player.seek(e.target.value / 1000 * player.duration); showBar(); });
    $('thClose').addEventListener('click', stop);
    $('thClose2').addEventListener('click', stop);
    box.addEventListener('mousemove', showBar);
    box.addEventListener('touchstart', showBar, { passive: true });
    window.addEventListener('resize', () => { if (open) sizeCanvas(); });
    document.addEventListener('fullscreenchange', () => { if (open && !document.fullscreenElement) stop(); });
    document.addEventListener('visibilitychange', () => { if (open && !document.hidden && player.playing) requestWake(); });
    document.addEventListener('keydown', e => {
      if (!open) return;
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'k') { e.preventDefault(); toggle(); }
      else if (e.key === 'ArrowRight') { player.seek(player.time + 10); showBar(); }
      else if (e.key === 'ArrowLeft') { player.seek(player.time - 10); showBar(); }
      else if (e.key === 'Home') { player.seek(0); showBar(); }
      else if (e.key === 'Escape') stop();
    });
    return { start, stop, get open() { return open; } };
  })();

  // ───────── 書き出し ─────────
  function currentFormat() { return Exporter.pickFormat(Bgm.loaded, radio('format')); }
  function updateFormatInfo() {
    const f = currentFormat();
    const box = $('formatInfo');
    const q = radio('quality') === '1080' ? '1920×1080' : '1280×720';
    if (!f) {
      box.innerHTML = '<div class="alert error">このブラウザは動画の書き出しに対応していません。Windows・Mac の <b>Google Chrome</b> または <b>Microsoft Edge</b> の最新版でお使いください（プレビューは利用できます）。</div>';
      $('exportBtn').disabled = true;
      return;
    }
    $('exportBtn').disabled = images.count === 0;
    box.innerHTML = '保存形式：<b>' + esc(f.label) + '</b> ／ ' + q + ' ／ 30fps' + (state.tl ? ' ／ 約' + Timeline.fmt(state.tl.duration) : '') +
      (images.count ? '' : '<br>写真を1枚以上追加すると保存できます。') +
      (f.note ? '<div class="alert info" style="margin-top:8px;text-align:left">' + esc(f.note) + '</div>' : '');
  }

  let exporting = null;
  async function startExport() {
    if (!images.count) { toast('先に写真を追加してください（STEP2）。'); location.hash = '#step2'; return; }
    const fmt = currentFormat();
    if (!fmt) return;
    theater.stop();
    player.pause();
    rebuild(); clearTimeout(changeTimer);
    const tl = state.tl;
    const hd = radio('quality') === '1080';
    const W = hd ? 1920 : 1280, H = hd ? 1080 : 720;
    if (state.resultUrl) { URL.revokeObjectURL(state.resultUrl); state.resultUrl = null; }
    $('exportResult').hidden = true;

    const modal = $('exportModal');
    modal.hidden = false;
    $('exportTotal').textContent = fmtTime(tl.duration);
    $('exportWarn').hidden = true;
    const ac = new AbortController();
    exporting = ac;
    const onVis = () => {
      if (document.hidden) {
        $('exportWarn').hidden = false;
        $('exportWarn').textContent = '書き出し中に別の画面に切り替えると、動画がカクついたり止まったりすることがあります。この画面を表示したままにしてください。';
      }
    };
    document.addEventListener('visibilitychange', onVis);
    const env = makeEnv();
    let result = null, error = null;
    try {
      result = await Exporter.record({
        width: W, height: H, fps: 30, duration: tl.duration, format: fmt,
        canvas: $('exportCanvas'),
        bgm: Bgm,
        signal: ac.signal,
        draw: (ctx, w, h, t) => Renderer.drawFrame(ctx, w, h, tl, t, env),
        prepare: (t, ahead) => images.ensure(Renderer.photosAround(tl, t, ahead)),
        onProgress: p => {
          const pct = Math.min(100, Math.floor(p.t / p.duration * 100));
          $('exportBar').style.width = pct + '%';
          $('exportPct').textContent = pct + '%';
          $('exportElapsed').textContent = fmtTime(p.elapsed);
          $('exportStatus').textContent = p.status;
        }
      });
    } catch (e) {
      error = e;
    }
    document.removeEventListener('visibilitychange', onVis);
    exporting = null;
    modal.hidden = true;
    const box = $('exportResult');
    if (error) {
      box.hidden = false;
      box.innerHTML = '<h4>書き出しに失敗しました</h4><p>' + esc(error.message || String(error)) + '</p><p class="note">「標準画質」にする、写真を減らす、ほかのアプリを閉じる、などをお試しください。</p>';
      return;
    }
    if (!result) { toast('書き出しをキャンセルしました。'); return; }
    const url = URL.createObjectURL(result.blob);
    state.resultUrl = url;
    // ファイル名は半角英数字にする（日本語名は一部のブラウザで無視され、拡張子が付かないことがあるため）
    const d = new Date(), p2 = n => String(n).padStart(2, '0');
    const name = 'omoide-movie_' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '_' + p2(d.getHours()) + p2(d.getMinutes()) + '.' + result.ext;
    const a = el('a', { href: url, download: name, class: 'btn btn-primary btn-lg', text: '動画ファイルをもう一度保存' });
    box.hidden = false;
    box.innerHTML = '<h4>動画ができました</h4><p>ダウンロードフォルダに保存されました。保存されない場合は下のボタンを押してください。</p>' +
      '<dl><dt>ファイル名</dt><dd>' + esc(name) + '</dd><dt>保存形式</dt><dd>' + esc(fmt.label) + '</dd>' +
      '<dt>画面の大きさ</dt><dd>' + W + '×' + H + '</dd><dt>動画の長さ</dt><dd>' + fmtTime(tl.duration) + '</dd>' +
      '<dt>ファイルの大きさ</dt><dd>' + (result.blob.size / 1048576).toFixed(1) + ' MB</dd><dt>かかった時間</dt><dd>' + fmtTime(result.elapsed) + '</dd></dl>';
    box.appendChild(a); // ページ内に置いてからクリック（ファイル名を正しく付けるため）
    if (result.slowRatio > 0.12) {
      box.appendChild(alertBox('warn', 'パソコンの処理が追いつかず、動画が少しカクついている可能性があります。' + (hd ? '「標準画質（1280×720）」で書き出すと改善することがあります。' : 'ほかのアプリやタブを閉じてから、もう一度お試しください。')));
    }
    a.click();
    toast('動画を保存しました。');
  }

  // ───────── リセット・その他 ─────────
  function resetAll(ask) {
    if (typeof theater !== 'undefined') theater.stop();
    if (ask && !confirm('読み込んだ写真・音楽と入力内容をすべて消して、最初からやり直しますか？\n（元の写真・音楽ファイルは消えません）')) return;
    player.reset();
    images.clear();
    Bgm.clear();
    if (state.resultUrl) { URL.revokeObjectURL(state.resultUrl); state.resultUrl = null; }
    $('exportResult').hidden = true; $('exportResult').innerHTML = '';
    $('loadErrors').innerHTML = '';
    state.designTouched = false; state.durationTouched = false;
    $('yearInput').value = Templates.schoolYearLabel();
    $('schoolInput').value = ''; $('classInput').value = '';
    $('endingOn').checked = true; $('openingOn').checked = true;
    document.querySelector('input[name="quality"][value="720"]').checked = true;
    document.querySelector('input[name="fit"][value="contain"]').checked = true;
    document.querySelector('input[name="format"][value="auto"]').checked = true;
    Bgm.volume = 0.8; $('bgmVolume').value = 80; $('bgmVolumeOut').textContent = '80';
    updateBgmUi();
    renderPhotos();
    applyOccasion('term2', true);
    if (ask) { window.scrollTo(0, 0); toast('最初の状態に戻しました。'); }
  }

  function updateStepper() {
    const lis = document.querySelectorAll('.stepper li');
    if (!lis.length) return;
    lis[0].classList.add('done');
    lis[1].classList.toggle('done', images.count > 0);
    lis[2].classList.add('done');
    lis[3].classList.toggle('done', images.count > 0 && !!$('titleInput').value.trim());
    lis[4].classList.toggle('done', images.count > 0);
  }

  function setupLinks() {
    const cfg = (window.EIGHT_CONFIG || {}).links || {};
    const box = $('socialLinks');
    const list = [['instagram', 'Instagram'], ['line', '公式LINE']].filter(([k]) => /^https:\/\//.test(cfg[k] || ''));
    list.forEach(([k, label]) => box.appendChild(el('a', { href: cfg[k], target: '_blank', rel: 'noopener noreferrer', text: label })));
    box.hidden = list.length === 0;
  }

  function init() {
    renderOccasions();
    renderDesigns();
    renderDurations();
    setupPhotoDnD();
    setupBgm();
    setupLinks();
    ['titleInput', 'subtitleInput', 'endingInput', 'captionInput', 'yearInput', 'eventInput', 'schoolInput', 'classInput'].forEach(id => $(id).addEventListener('input', changed));
    ['endingOn', 'openingOn'].forEach(id => $(id).addEventListener('change', changed));
    document.querySelectorAll('input[name="quality"],input[name="fit"],input[name="format"]').forEach(i => i.addEventListener('change', changed));
    $('exportBtn').addEventListener('click', startExport);
    $('cancelExport').addEventListener('click', () => { if (exporting) exporting.abort(); });
    $('resetBtn').addEventListener('click', () => resetAll(true));
    window.addEventListener('beforeunload', e => { if (images.count || exporting) { e.preventDefault(); e.returnValue = ''; } });
    resetAll(false);
  }

  // テスト・確認用（外部送信はしない）
  window.ESM.app = { images, state, Bgm, rebuild, texts, makeEnv, player, theater };
  init();
})();

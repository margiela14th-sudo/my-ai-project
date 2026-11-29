/* =========================================================
   EIGHT ブランドCM — 描画とプレビュー
   ・原稿とデザインは content/scenes.json
   ・renderFrame() がプレビューと書き出しの両方で使う唯一の描画関数
   ========================================================= */
(function () {
  "use strict";

  // ---------- 版ごとの寸法と安全範囲（px） ----------
  // carousel: 4:5。プロフィールのグリッドは 3:4 に切り取られるため左右に余裕をとる
  // reel: 9:16。上部（アカウント名等）・下部（キャプション）・右側（いいね等のボタン）を避ける
  const FORMATS = {
    carousel: { label: "カルーセル", w: 1080, h: 1350, base: 58, pageNumber: true,
      safe: { top: 150, right: 130, bottom: 170, left: 130 } },
    reel: { label: "リール", w: 1080, h: 1920, base: 62, pageNumber: false,
      safe: { top: 290, right: 170, bottom: 540, left: 120 } },
  };
  const FONT_STACK = (name) => `"${name}", "KleeOne", "IPAPGothic", sans-serif`;
  const pad2 = (n) => String(n).padStart(2, "0");
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ---------- チョーク質感 ----------
  function applyChalk(strength) {
    const s = clamp(Number(strength) || 0, 0, 1);
    const set = (id, attr, v) => { const el = document.getElementById(id); if (el) el.setAttribute(attr, v); };
    set("chalkDisp", "scale", (0.4 + 3.2 * s).toFixed(2));
    const k = (3.2 * s).toFixed(3), b = (1 + 1.35 * s).toFixed(3);
    set("chalkGrain", "values", `0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -${k} 0 0 0 ${b}`);
    set("chalkDust", "stdDeviation", (0.5 + 1.3 * s).toFixed(2));
    set("chalkDustA", "slope", (0.15 + 0.5 * s).toFixed(2));
  }

  // ---------- 1枚分の描画 ----------
  // frame を DOM に追加したあと fitFrame() で大きさと位置を決める
  function renderFrame(scene, formatKey, settings, pageIndex, total) {
    const f = FORMATS[formatKey];
    const frame = document.createElement("div");
    frame.className = "cm-frame";
    frame.style.width = f.w + "px";
    frame.style.height = f.h + "px";
    frame.style.setProperty("--safe-top", f.safe.top + "px");
    frame.style.setProperty("--safe-right", f.safe.right + "px");
    frame.style.setProperty("--safe-bottom", f.safe.bottom + "px");
    frame.style.setProperty("--safe-left", f.safe.left + "px");
    frame.dataset.format = formatKey;
    frame.dataset.scene = scene.id;

    const layout = scene.layout || {};
    const chalkOn = Number(settings.chalk) > 0;
    const block = document.createElement("div");
    block.className = "cm-block" + (chalkOn ? " cm-chalk" : "");
    block.style.fontFamily = FONT_STACK(settings.font);
    block.style.letterSpacing = settings.letterSpacing + "em";
    const lh = layout.lineHeight ? layout.lineHeight * (settings.lineHeight / 1.85) : settings.lineHeight; // シーン固有の行間は全体設定に比例させる
    block.style.lineHeight = String(lh);
    block.style.textAlign = layout.x || "left";
    const size = f.base * settings.fontScale * (scene.scale || 1);
    block.style.fontSize = size + "px";
    block.dataset.size = size;

    (scene.lines || []).forEach((text, i) => {
      const st = (scene.lineStyles || [])[i] || {};
      const line = document.createElement("span");
      line.className = "cm-line";
      line.textContent = text === "" ? " " : text;
      if (st.scale) line.style.fontSize = st.scale + "em";
      if (st.gap) line.style.marginTop = (st.gap / (st.scale || 1)) + "em";
      block.appendChild(line);
    });
    frame.appendChild(block);

    if (scene.signature) {
      const sig = document.createElement("div");
      sig.className = "cm-signature" + (chalkOn ? " cm-chalk" : "");
      sig.textContent = scene.signature;
      const sigSize = f.base * 0.82 * settings.fontScale;
      sig.style.fontFamily = FONT_STACK(settings.font);
      sig.style.fontSize = sigSize + "px";
      sig.style.letterSpacing = "0.6em";
      sig.style.paddingLeft = "0.6em"; // 字間の分だけ左右を釣り合わせる
      sig.style.top = (f.safe.top + (f.h - f.safe.top - f.safe.bottom) * 0.84 - sigSize / 2) + "px";
      frame.appendChild(sig);
    }

    if (f.pageNumber && total) {
      const pn = document.createElement("div");
      pn.className = "cm-pageno";
      pn.textContent = `${pad2(pageIndex + 1)} / ${pad2(total)}`;
      pn.style.fontSize = "22px";
      pn.style.right = "64px";
      pn.style.bottom = "56px";
      frame.appendChild(pn);
    }
    return frame;
  }

  // 安全範囲に収まるよう縮小し、配置を決める。結果（検査用の数値）を返す
  function fitFrame(frame, scene) {
    const f = FORMATS[frame.dataset.format];
    const block = frame.querySelector(".cm-block");
    const sig = frame.querySelector(".cm-signature");
    const safeW = f.w - f.safe.left - f.safe.right;
    let safeH = f.h - f.safe.top - f.safe.bottom;
    if (sig) safeH = sig.offsetTop - f.safe.top - 40; // ブランド名の上に収める
    let size = Number(block.dataset.size);
    let shrink = 1;
    for (let i = 0; i < 6; i++) {
      const w = block.offsetWidth, h = block.offsetHeight;
      const k = Math.min(1, safeW / w, safeH / h);
      if (k >= 0.999) break;
      size *= k * 0.985; shrink *= k * 0.985;
      block.style.fontSize = size + "px";
    }
    if (sig) sig.style.left = Math.round(f.safe.left + (safeW - sig.offsetWidth) / 2) + "px";
    const w = block.offsetWidth, h = block.offsetHeight;
    const layout = scene.layout || {};
    const x = layout.x || "left";
    let left = f.safe.left;
    if (x === "center") left = f.safe.left + (safeW - w) / 2;
    if (x === "right") left = f.safe.left + safeW - w;
    const fullH = f.h - f.safe.top - f.safe.bottom;
    const y = layout.y == null ? 0.5 : layout.y;
    let top = f.safe.top + fullH * y - h / 2;
    top = clamp(top, f.safe.top, f.safe.top + safeH - h);
    block.style.left = Math.round(left) + "px";
    block.style.top = Math.round(top) + "px";
    return { shrink, block: { left, top, w, h }, safeW, safeH };
  }

  // ---------- 検査（書き出し時に Playwright から呼ぶ） ----------
  function inspectFrame(frame) {
    const f = FORMATS[frame.dataset.format];
    const fr = frame.getBoundingClientRect();
    const k = fr.width / f.w || 1; // プレビューでは縮小表示されているので原寸に戻す
    const rel = (el) => { const r = el.getBoundingClientRect(); return { l: (r.left - fr.left) / k, t: (r.top - fr.top) / k, r: (r.right - fr.left) / k, b: (r.bottom - fr.top) / k }; };
    const items = [...frame.querySelectorAll(".cm-line, .cm-signature, .cm-pageno")].map((el) => ({ cls: el.className.split(" ")[0], text: el.textContent, ...rel(el) }));
    const problems = [];
    const textItems = items.filter((i) => i.cls !== "cm-pageno");
    // ページ番号は余白に置くので安全範囲の検査から外す
    for (const it of textItems) {
      if (it.l < f.safe.left - 1 || it.r > f.w - f.safe.right + 1 || it.t < f.safe.top - 1 || it.b > f.h - f.safe.bottom + 1)
        problems.push(`安全範囲の外: 「${it.text}」`);
    }
    for (const it of items) {
      if (it.l < 0 || it.t < 0 || it.r > f.w || it.b > f.h) problems.push(`画像の外: 「${it.text}」`);
    }
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l), oy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
      if (ox > 0 && oy > 2) problems.push(`文字の重なり: 「${a.text}」と「${b.text}」`);
    }
    const sizes = [...frame.querySelectorAll(".cm-line")].map((el) => parseFloat(getComputedStyle(el).fontSize));
    return { items, problems, minFontPx: Math.min(...sizes) };
  }

  async function ensureFonts(settings, content) {
    const text = content.scenes.map((s) => s.lines.join("") + (s.signature || "")).join("") + "0123456789/ ";
    try { await document.fonts.load(`40px "${settings.font}"`, text); await document.fonts.load(`22px "KleeOne"`, "0123456789/ "); } catch (e) { /* 代替フォントで続行 */ }
    await document.fonts.ready;
  }

  async function loadContent() {
    const res = await fetch("content/scenes.json", { cache: "no-store" });
    if (!res.ok) throw new Error("content/scenes.json を読み込めません");
    return res.json();
  }

  const api = { FORMATS, renderFrame, fitFrame, inspectFrame, applyChalk };
  window.EIGHT = api;

  // =========================================================
  // 書き出し専用モード: index.html?render=carousel&id=5
  // =========================================================
  const params = new URLSearchParams(location.search);
  if (params.get("render")) {
    document.body.classList.add("render-mode");
    (async () => {
      const content = window.__EIGHT_STATE__ || (await loadContent());
      const formatKey = params.get("render");
      const id = Number(params.get("id"));
      const idx = content.scenes.findIndex((s) => s.id === id);
      const scene = content.scenes[idx];
      applyChalk(content.settings.chalk);
      await ensureFonts(content.settings, content);
      const frame = renderFrame(scene, formatKey, content.settings, idx, content.scenes.length);
      frame.id = "render-frame";
      document.body.appendChild(frame);
      const fit = fitFrame(frame, scene);
      window.__EIGHT_CHECK__ = { fit, ...inspectFrame(frame), fontOk: document.fonts.check(`40px "${content.settings.font}"`, scene.lines.join("")) };
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      window.__EIGHT_READY__ = true;
    })().catch((e) => { window.__EIGHT_ERROR__ = String(e); });
    return;
  }

  // =========================================================
  // プレビュー画面
  // =========================================================
  const DRAFT_KEY = "eight-brand-cm:draft";
  const UI_KEY = "eight-brand-cm:ui";
  const $ = (id) => document.getElementById(id);
  let content = null;
  let ui = { format: "carousel", view: "grid", current: 0, guides: false };
  try { Object.assign(ui, JSON.parse(localStorage.getItem(UI_KEY) || "{}")); } catch (e) { /* 既定値 */ }

  const saveUi = () => { try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch (e) { /* 無視 */ } };
  const saveDraft = () => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(content)); } catch (e) { /* 無視 */ } };
  const status = (msg) => { $("status").textContent = msg; };

  function scaledHolder(frame, width) {
    const f = FORMATS[frame.dataset.format];
    const k = width / f.w;
    const holder = document.createElement("div");
    holder.className = "holder";
    holder.style.width = width + "px";
    holder.style.height = Math.round(f.h * k) + "px";
    frame.style.transform = `scale(${k})`;
    holder.appendChild(frame);
    return holder;
  }

  function drawStage() {
    const stage = $("stage");
    stage.innerHTML = "";
    stage.classList.toggle("guides", ui.guides);
    applyChalk(content.settings.chalk);
    const total = content.scenes.length;
    if (ui.view === "grid") {
      const grid = document.createElement("div");
      grid.className = "grid";
      stage.appendChild(grid);
      const colW = ui.format === "reel" ? 180 : 210;
      grid.style.gridTemplateColumns = `repeat(auto-fill, minmax(${colW}px, 1fr))`;
      content.scenes.forEach((scene, i) => {
        const cell = document.createElement("div");
        cell.className = "thumb" + (i === ui.current ? " current" : "");
        grid.appendChild(cell);
        const width = cell.clientWidth || colW;
        const frame = renderFrame(scene, ui.format, content.settings, i, total);
        cell.appendChild(scaledHolder(frame, width));
        fitFrame(frame, scene);
        const cap = document.createElement("div");
        cap.className = "cap";
        cap.innerHTML = `<span>SCENE ${pad2(scene.id)}</span><span>${scene.mood || ""}・${scene.duration}秒</span>`;
        cell.appendChild(cap);
        cell.addEventListener("click", () => { ui.current = i; ui.view = "single"; saveUi(); refresh(); });
      });
    } else {
      const scene = content.scenes[ui.current];
      const wrap = document.createElement("div");
      wrap.className = "single";
      stage.appendChild(wrap);
      const f = FORMATS[ui.format];
      const availH = window.innerHeight - 120;
      const availW = stage.clientWidth - 10;
      const width = Math.max(240, Math.min(availW, availH * f.w / f.h, f.w));
      const frame = renderFrame(scene, ui.format, content.settings, ui.current, total);
      wrap.appendChild(scaledHolder(frame, width));
      const fit = fitFrame(frame, scene);
      const check = inspectFrame(frame);
      const meta = document.createElement("div");
      meta.className = "meta";
      meta.textContent = `SCENE ${pad2(scene.id)} / ${pad2(total)}　${scene.mood || ""}　${f.label} ${f.w}×${f.h}` +
        (fit.shrink < 0.999 ? `　（安全範囲に収めるため ${Math.round(fit.shrink * 100)}% に縮小）` : "") +
        (check.problems.length ? `\n⚠ ${check.problems.join(" / ")}` : "");
      meta.style.whiteSpace = "pre-line";
      wrap.appendChild(meta);
    }
  }

  function bindSceneEditor() {
    const scene = content.scenes[ui.current];
    $("sceneLabel").textContent = `SCENE ${pad2(scene.id)}（${scene.mood || ""}）— 1行ずつ入力`;
    if (document.activeElement !== $("sceneText")) $("sceneText").value = scene.lines.join("\n");
    if (document.activeElement !== $("signature")) $("signature").value = scene.signature || "";
    $("sceneScale").value = scene.scale || 1;
    $("layoutX").value = (scene.layout || {}).x || "left";
    $("layoutY").value = (scene.layout || {}).y == null ? 0.5 : scene.layout.y;
    syncOutputs();
  }

  function syncOutputs() {
    document.querySelectorAll("output[data-for]").forEach((o) => {
      const v = Number($(o.dataset.for).value);
      o.textContent = o.dataset.for === "fontScale" || o.dataset.for === "sceneScale" ? Math.round(v * 100) + "%" : v.toFixed(2);
    });
  }

  function drawDurations() {
    const box = $("durations");
    box.innerHTML = "";
    content.scenes.forEach((s) => {
      const lab = document.createElement("label");
      lab.innerHTML = `${pad2(s.id)} <input type="number" min="1" max="30" step="0.5" value="${s.duration}">`;
      lab.querySelector("input").addEventListener("change", (e) => {
        s.duration = clamp(Number(e.target.value) || 5, 1, 30);
        changed(false);
      });
      box.appendChild(lab);
    });
    updateTotal();
  }
  function updateTotal() {
    const t = content.scenes.reduce((a, s) => a + Number(s.duration), 0);
    $("totalTime").textContent = `合計 ${t} 秒（目安 90 秒）`;
  }

  function refresh() {
    document.querySelectorAll("[data-format]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.format === ui.format)));
    document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === ui.view)));
    $("guides").checked = ui.guides;
    bindSceneEditor();
    drawStage();
    updateTotal();
  }

  let redrawTimer = 0;
  function changed(redraw = true) {
    saveDraft();
    updateTotal();
    if (redraw) { clearTimeout(redrawTimer); redrawTimer = setTimeout(drawStage, 60); }
  }

  function bindControls() {
    const s = () => content.settings;
    for (const key of ["fontScale", "letterSpacing", "lineHeight", "chalk"]) {
      $(key).value = s()[key];
      $(key).addEventListener("input", (e) => { s()[key] = Number(e.target.value); syncOutputs(); changed(); });
    }
    $("font").value = s().font;
    $("font").addEventListener("change", async (e) => { s().font = e.target.value; await ensureFonts(s(), content); changed(); });
    $("animation").value = s().animation || "fade";
    $("animation").addEventListener("change", (e) => { s().animation = e.target.value; changed(false); });

    $("sceneText").addEventListener("input", (e) => {
      const scene = content.scenes[ui.current];
      scene.lines = e.target.value.replace(/\r/g, "").split("\n");
      while (scene.lines.length > 1 && scene.lines[scene.lines.length - 1] === "") scene.lines.pop();
      changed();
    });
    $("signature").addEventListener("input", (e) => {
      const scene = content.scenes[ui.current];
      if (e.target.value.trim()) scene.signature = e.target.value; else delete scene.signature;
      changed();
    });
    $("sceneScale").addEventListener("input", (e) => { content.scenes[ui.current].scale = Number(e.target.value); syncOutputs(); changed(); });
    $("layoutX").addEventListener("change", (e) => { const sc = content.scenes[ui.current]; sc.layout = { ...(sc.layout || {}), x: e.target.value }; changed(); });
    $("layoutY").addEventListener("input", (e) => { const sc = content.scenes[ui.current]; sc.layout = { ...(sc.layout || {}), y: Number(e.target.value) }; syncOutputs(); changed(); });

    document.querySelectorAll("[data-format]").forEach((b) => b.addEventListener("click", () => { ui.format = b.dataset.format; saveUi(); refresh(); }));
    document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => { ui.view = b.dataset.view; saveUi(); refresh(); }));
    const go = (d) => { ui.current = (ui.current + d + content.scenes.length) % content.scenes.length; saveUi(); refresh(); };
    $("prev").addEventListener("click", () => go(-1));
    $("next").addEventListener("click", () => go(1));
    $("guides").addEventListener("change", (e) => { ui.guides = e.target.checked; saveUi(); drawStage(); });
    document.addEventListener("keydown", (e) => {
      if (e.target.matches("textarea, input, select")) return;
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "Escape") stopPlayer();
    });
    window.addEventListener("resize", () => { clearTimeout(redrawTimer); redrawTimer = setTimeout(drawStage, 150); });

    $("saveBtn").addEventListener("click", async () => {
      try {
        const res = await fetch("api/save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(content) });
        if (!res.ok) throw new Error(await res.text());
        status("content/scenes.json に保存しました。");
      } catch (e) { status("保存できませんでした。npm run preview で起動したプレビューから操作してください。\n" + e.message); }
    });
    $("resetBtn").addEventListener("click", async () => {
      if (!confirm("編集中の内容を捨てて、content/scenes.json の状態に戻しますか？")) return;
      try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* 無視 */ }
      location.reload();
    });
    $("exportOne").addEventListener("click", () => doExport([content.scenes[ui.current].id], [ui.format], true));
    $("exportAll").addEventListener("click", () => doExport(null, ["carousel", "reel"], false));
    $("playBtn").addEventListener("click", startPlayer);
    $("playerClose").addEventListener("click", stopPlayer);
  }

  async function doExport(ids, formats, download) {
    status("書き出し中…（Playwright で 1080px の原寸を撮影しています）");
    try {
      const res = await fetch("api/export", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content, ids, formats, returnData: download }) });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || res.statusText);
      if (download) for (const f of out.files) {
        const a = document.createElement("a");
        a.href = f.dataUrl; a.download = `eight_${f.format}_${f.name}`; a.click();
      }
      const probs = out.files.flatMap((f) => f.problems.map((p) => `${f.format}/${f.name}: ${p}`));
      status(`${out.files.length} 枚を outputs/ に書き出しました。` + (probs.length ? `\n⚠ ${probs.join("\n")}` : "\n検査：はみ出し・重なりなし"));
    } catch (e) {
      status("書き出しできませんでした。npm run preview で起動したプレビューから操作してください。\n" + e.message);
    }
  }

  // ---------- リール再生プレビュー ----------
  let play = null;
  function startPlayer() {
    stopPlayer();
    const p = $("player");
    p.classList.add("open");
    const f = FORMATS.reel;
    const h = window.innerHeight - 90;
    const width = Math.min(h * f.w / f.h, window.innerWidth - 20);
    const total = content.scenes.reduce((a, s) => a + Number(s.duration), 0);
    const startAt = content.scenes.slice(0, ui.current).reduce((a, s) => a + Number(s.duration), 0);
    play = { timers: [], raf: 0, t0: performance.now() - startAt * 1000, total };
    applyChalk(content.settings.chalk);
    const showScene = (i) => {
      if (!play) return;
      if (i >= content.scenes.length) { play.timers.push(setTimeout(stopPlayer, 600)); return; }
      const scene = content.scenes[i];
      const dur = Number(scene.duration) * 1000;
      const frame = renderFrame(scene, "reel", content.settings, i, 0);
      const mode = content.settings.animation === "line" ? "anim-line" : "anim-fade";
      frame.classList.add(mode);
      const holderBox = $("playerHolder");
      holderBox.innerHTML = "";
      const holder = scaledHolder(frame, width);
      holderBox.appendChild(holder);
      fitFrame(frame, scene);
      $("playerScene").textContent = `SCENE ${pad2(scene.id)}`;
      void frame.offsetWidth;
      if (mode === "anim-fade") {
        play.timers.push(setTimeout(() => frame.classList.add("show"), 250));
      } else {
        const parts = [...frame.querySelectorAll(".cm-line, .cm-signature")];
        const step = Math.min(900, (dur - 2200) / Math.max(1, parts.length));
        parts.forEach((el, k) => play.timers.push(setTimeout(() => el.classList.add("on"), 300 + k * step)));
      }
      play.timers.push(setTimeout(() => frame.classList.add("fade-out"), dur - 850));
      play.timers.push(setTimeout(() => showScene(i + 1), dur));
    };
    const tick = () => {
      if (!play) return;
      const t = (performance.now() - play.t0) / 1000;
      $("playerProgress").value = Math.min(1, t / total);
      $("playerTime").textContent = `${t.toFixed(1)} / ${total} 秒`;
      play.raf = requestAnimationFrame(tick);
    };
    showScene(ui.current);
    tick();
  }
  function stopPlayer() {
    if (play) { play.timers.forEach(clearTimeout); cancelAnimationFrame(play.raf); }
    play = null;
    $("player").classList.remove("open");
    $("playerHolder").innerHTML = "";
  }

  (async () => {
    try {
      const saved = await loadContent();
      let draft = null;
      try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch (e) { /* 無視 */ }
      content = draft && draft.scenes ? draft : saved;
      ui.current = clamp(ui.current, 0, content.scenes.length - 1);
      await ensureFonts(content.settings, content);
      bindControls();
      drawDurations();
      refresh();
      if (draft) status("前回の編集内容（未保存の下書き）を読み込みました。");
    } catch (e) {
      $("stage").innerHTML = `<p style="padding:20px;line-height:1.8">原稿を読み込めませんでした。<br>このフォルダで <code>npm run preview</code> を実行し、表示された URL を開いてください。<br><small>${e.message}</small></p>`;
    }
  })();
})();

/*
 * exporter.js — 動画ファイルの書き出し（ブラウザ標準の MediaRecorder を使用）
 * ・Canvas の映像と Web Audio の BGM を合成して録画する（実時間で録画するため、動画の長さと同じくらい時間がかかる）
 * ・保存形式は実行時に MediaRecorder.isTypeSupported で判定する。MP4 を優先し、使えなければ WebM。
 * ・拡張子だけを変えることはしない（実際の形式と拡張子を一致させる）
 */
(function (root) {
  'use strict';

  // 互換性の高い順（H.264 + AAC の MP4 が最も多くの再生機器で再生できる）
  const MP4_AV = [
    'video/mp4;codecs=avc1.640028,mp4a.40.2',
    'video/mp4;codecs=avc1.4d0028,mp4a.40.2',
    'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4;codecs="avc1,mp4a"'
  ];
  const MP4_V = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1'];
  const MP4_OPUS = ['video/mp4;codecs=avc1.640028,opus', 'video/mp4;codecs=avc1,opus'];
  const WEBM_AV = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const WEBM_V = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

  function supported(t) {
    try { return typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t); } catch (e) { return false; }
  }

  /**
   * 保存形式を決める
   * @param {boolean} hasAudio BGM があるか
   * @param {'auto'|'webm'} pref
   * @returns {{mime:string, ext:string, label:string, note:string}|null}
   */
  function pickFormat(hasAudio, pref) {
    if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
    const first = l => l.find(supported);
    let m;
    if (pref !== 'webm') {
      m = first(hasAudio ? MP4_AV : MP4_V);
      if (m) return { mime: m, ext: 'mp4', label: hasAudio ? 'MP4（H.264 映像＋AAC 音声）' : 'MP4（H.264 映像）', note: '' };
      if (hasAudio) {
        m = first(MP4_OPUS);
        if (m) return { mime: m, ext: 'mp4', label: 'MP4（H.264 映像＋Opus 音声）', note: 'このブラウザは MP4 の AAC 音声に対応していないため、Opus 音声の MP4 になります。古い再生ソフトやテレビでは音が出ないことがあります。その場合は Windows・Mac の Chrome 最新版で書き出してください。' };
      }
    }
    m = first(hasAudio ? WEBM_AV : WEBM_V);
    if (m) {
      return {
        mime: m, ext: 'webm', label: 'WebM（' + (/vp9/.test(m) ? 'VP9' : 'VP8') + (hasAudio ? '＋Opus' : '') + '）',
        note: pref === 'webm' ? '' : 'このブラウザは MP4 での録画に対応していないため、WebM 形式で保存します。WebM は Chrome・Edge・Firefox で再生できます。テレビや一部の再生ソフトで再生できない場合は、Windows・Mac の Chrome 最新版で書き出してください。'
      };
    }
    return null;
  }

  // ───────── WebM の長さ情報を書き込む ─────────
  // MediaRecorder の WebM には「動画の長さ」が入らず、再生ソフトでシークできないことがあるため補う。
  function readVint(b, p) {
    const first = b[p];
    let len = 1, mask = 0x80;
    while (len <= 8 && !(first & mask)) { len++; mask >>= 1; }
    if (len > 8) return null;
    let v = first & (mask - 1);
    for (let i = 1; i < len; i++) v = v * 256 + b[p + i];
    return { len, value: v };
  }
  function findId(b, id, from, to) {
    outer: for (let i = from; i <= to - id.length; i++) {
      for (let k = 0; k < id.length; k++) if (b[i + k] !== id[k]) continue outer;
      return i;
    }
    return -1;
  }
  async function fixWebmDuration(blob, durationMs) {
    try {
      const head = new Uint8Array(await blob.slice(0, Math.min(blob.size, 64 * 1024)).arrayBuffer());
      const INFO = [0x15, 0x49, 0xA9, 0x66];
      const pos = findId(head, INFO, 0, head.length);
      if (pos < 0) return blob;
      const sz = readVint(head, pos + 4);
      if (!sz) return blob;
      const dataStart = pos + 4 + sz.len, dataEnd = dataStart + sz.value;
      if (dataEnd > head.length) return blob;
      if (findId(head, [0x44, 0x89], dataStart, dataEnd) >= 0) return blob; // すでにある
      let scale = 1000000;
      const ts = findId(head, [0x2A, 0xD7, 0xB1], dataStart, dataEnd);
      if (ts >= 0) {
        const s = readVint(head, ts + 3);
        let v = 0;
        for (let i = 0; i < s.value; i++) v = v * 256 + head[ts + 3 + s.len + i];
        if (v > 0) scale = v;
      }
      const dur = new Uint8Array(11);
      dur[0] = 0x44; dur[1] = 0x89; dur[2] = 0x88;
      new DataView(dur.buffer).setFloat64(3, durationMs * 1e6 / scale);
      const newSize = sz.value + dur.length;
      const hdr = new Uint8Array(12);
      hdr.set(INFO, 0);
      hdr[4] = 0x01; // 8バイトの長さ表現
      let x = newSize;
      for (let i = 11; i >= 5; i--) { hdr[i] = x % 256; x = Math.floor(x / 256); }
      return new Blob([head.subarray(0, pos), hdr, head.subarray(dataStart, dataEnd), dur, blob.slice(dataEnd)], { type: blob.type });
    } catch (e) {
      return blob;
    }
  }

  /** バックグラウンドのタブでも止まりにくいタイマー（Web Worker）。使えなければ setInterval */
  function makeTicker(fps, fn) {
    try {
      const src = 'let h;onmessage=e=>{clearInterval(h);if(e.data>0)h=setInterval(()=>postMessage(0),e.data)}';
      const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      const w = new Worker(url);
      URL.revokeObjectURL(url);
      w.onmessage = fn;
      w.postMessage(1000 / fps);
      return { stop() { w.postMessage(0); w.terminate(); } };
    } catch (e) {
      const h = setInterval(fn, 1000 / fps);
      return { stop() { clearInterval(h); } };
    }
  }

  /**
   * 動画を書き出す
   * @param {object} o
   *   width,height,fps,duration
   *   draw(ctx, W, H, t)   1コマ描く
   *   prepare(t)           t 付近の写真を先読み（Promise を返してよい）
   *   bgm                  ESM.Bgm（読み込み済みなら音声を合成）
   *   format               pickFormat() の戻り値
   *   onProgress({t, duration, elapsed, fps, status})
   *   signal               AbortSignal（キャンセル）
   *   canvas               描画先（省略時は新規作成）
   * @returns {Promise<{blob, mime, ext, elapsed, avgFps, slowRatio}>}
   */
  async function record(o) {
    const fmt = o.format;
    if (!fmt) throw new Error('このブラウザは動画の書き出しに対応していません。Windows・Mac の Google Chrome または Microsoft Edge の最新版をお使いください。');
    const W = o.width, H = o.height, D = o.duration, fps = o.fps || 30;
    const canvas = o.canvas || document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d', { alpha: false });

    // 最初の場面の写真を読み込んでから開始
    if (o.onProgress) o.onProgress({ t: 0, duration: D, elapsed: 0, status: '写真を準備しています…' });
    await o.prepare(0, 8);
    o.draw(ctx, W, H, 0);

    const stream = canvas.captureStream(fps);
    let ac = null, bgmHandle = null;
    const hasAudio = o.bgm && o.bgm.loaded;
    if (hasAudio) {
      ac = new (root.AudioContext || root.webkitAudioContext)();
      if (ac.state === 'suspended') await ac.resume();
      const dest = ac.createMediaStreamDestination();
      // 無音を常に流しておく（音声データが届くまで録画が始まらないブラウザがあるため）
      const keep = ac.createConstantSource();
      const mute = ac.createGain(); mute.gain.value = 0;
      keep.connect(mute).connect(dest); keep.start();
      o.bgm._dest = dest;
      dest.stream.getAudioTracks().forEach(tr => stream.addTrack(tr));
    }
    const vbps = H >= 1080 ? 10000000 : 5000000;
    const rec = new MediaRecorder(stream, { mimeType: fmt.mime, videoBitsPerSecond: vbps, audioBitsPerSecond: 192000 });
    const chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise((resolve, reject) => {
      rec.onstop = resolve;
      rec.onerror = e => reject(e.error || new Error('録画中にエラーが発生しました。'));
    });

    let ticker = null, cancelled = false;
    const cleanup = () => {
      if (ticker) ticker.stop();
      if (bgmHandle) bgmHandle.stop();
      stream.getTracks().forEach(tr => tr.stop());
      if (ac) ac.close();
    };

    // start イベントを待つ（来ない環境でも 1.5 秒で先へ進む）
    const started = new Promise(r => { rec.onstart = r; setTimeout(r, 1500); });
    rec.start(1000);
    await started;
    const t0 = performance.now();
    if (hasAudio) bgmHandle = o.bgm.schedule(ac, o.bgm._dest, 0, D, ac.currentTime);

    let frames = 0, slow = 0, lastTick = t0, done = false, lastPrefetch = -1, drawError = null;
    const finish = new Promise(resolve => {
      const tick = () => {
        if (done) return;
        if (o.signal && o.signal.aborted) { cancelled = true; done = true; resolve(); return; }
        const now = performance.now();
        const t = (now - t0) / 1000;
        if (now - lastTick > 1000 / fps * 1.8) slow++;
        lastTick = now;
        const tt = Math.min(t, D);
        try {
          o.draw(ctx, W, H, tt);
        } catch (e) { // 描画で問題が起きたら、止まったままにせず失敗として終える
          drawError = e; done = true; resolve(); return;
        }
        frames++;
        if (Math.floor(tt) !== lastPrefetch) { lastPrefetch = Math.floor(tt); o.prepare(tt, 6); }
        if (o.onProgress) o.onProgress({ t: tt, duration: D, elapsed: t, fps: frames / Math.max(0.001, t), status: '録画しています…' });
        if (t >= D + 0.15) { done = true; resolve(); }
      };
      ticker = makeTicker(fps, tick);
    });
    await finish;
    if (rec.state !== 'inactive') rec.stop();
    try { await stopped; } finally { cleanup(); }
    if (cancelled) return null;
    if (drawError) throw new Error('動画の描画中に問題が発生しました（' + (drawError.message || drawError) + '）。');

    const elapsed = (performance.now() - t0) / 1000;
    let blob = new Blob(chunks, { type: fmt.mime.split(';')[0] });
    if (fmt.ext === 'webm') {
      if (o.onProgress) o.onProgress({ t: D, duration: D, elapsed, status: '仕上げています…' });
      blob = await fixWebmDuration(blob, D * 1000);
    }
    return { blob, mime: rec.mimeType || fmt.mime, ext: fmt.ext, elapsed, avgFps: frames / elapsed, slowRatio: frames ? slow / frames : 0 };
  }

  root.ESM = root.ESM || {};
  root.ESM.Exporter = { pickFormat, record, fixWebmDuration, supported };
})(typeof window !== 'undefined' ? window : globalThis);

/*
 * audio.js — BGM（端末内の音楽ファイルのみ。外部送信・埋め込みなし）
 * プレビューと書き出しで同じ schedule() を使い、音量・開始位置・フェード・ループを再現する。
 */
(function (root) {
  'use strict';

  const OK_EXT = /\.(mp3|wav|m4a|aac|ogg|oga|opus|webm)$/i;

  const Bgm = {
    buffer: null,
    name: '',
    volume: 0.8,   // 0〜1
    offset: 0,     // 曲のどこから流すか（秒）
    fadeIn: true,
    fadeOut: true,
    loop: true,

    get loaded() { return !!this.buffer; },
    get length() { return this.buffer ? this.buffer.duration : 0; },

    /** 音楽ファイルを読み込む（AudioContext は呼び出し側から渡す） */
    async load(file, ac) {
      if (!file) return;
      if (!/^audio\//.test(file.type) && !OK_EXT.test(file.name)) {
        throw new Error('音楽ファイル（MP3・WAV・M4A）を選んでください。');
      }
      const data = await file.arrayBuffer();
      let buf;
      try {
        buf = await new Promise((resolve, reject) => {
          const p = ac.decodeAudioData(data, resolve, reject);
          if (p && p.then) p.then(resolve, reject);
        });
      } catch (e) {
        throw new Error('この音楽ファイルは、お使いのブラウザでは読み込めませんでした。MP3 か WAV をお試しください。');
      }
      this.buffer = buf;
      this.name = file.name;
      this.offset = 0;
    },

    clear() { this.buffer = null; this.name = ''; this.offset = 0; },

    /** 動画の時刻 vt における音量（0〜1）。フェードと曲の終わりを考慮 */
    gainAt(vt, D) {
      let g = this.volume;
      if (this.fadeIn) g *= Math.min(1, vt / 2);
      if (this.fadeOut) g *= Math.min(1, Math.max(0, (D - vt) / 3));
      if (!this.loop && this.buffer) {
        const left = this.buffer.duration - this.offset - vt; // 曲が先に終わる場合は 1.5 秒で消す
        g *= Math.min(1, Math.max(0, left / 1.5));
      }
      return Math.max(0, g);
    },

    /**
     * 動画の時刻 videoT から BGM を鳴らす
     * @param {AudioContext} ac
     * @param {AudioNode} dest 出力先
     * @param {number} videoT 動画のどの時刻から再生するか
     * @param {number} D 動画全体の長さ
     * @param {number} [when] ac.currentTime 基準の開始時刻
     * @returns {{stop:Function}|null}
     */
    schedule(ac, dest, videoT, D, when) {
      if (!this.buffer || videoT >= D) return null;
      const start = when != null ? when : ac.currentTime + 0.05;
      const buf = this.buffer;
      const off = Math.min(this.offset, Math.max(0, buf.duration - 0.5));
      const playable = buf.duration - off;
      let pos = off + videoT;
      if (this.loop) pos = off + (videoT % playable);
      else if (pos >= buf.duration) return null;

      const src = ac.createBufferSource();
      src.buffer = buf;
      if (this.loop) { src.loop = true; src.loopStart = off; src.loopEnd = buf.duration; }
      const gain = ac.createGain();
      // 音量の変化を曲線で指定（20点/秒）
      const remain = D - videoT;
      const n = Math.max(2, Math.ceil(remain * 20) + 1);
      const curve = new Float32Array(n);
      for (let i = 0; i < n; i++) curve[i] = this.gainAt(videoT + remain * i / (n - 1), D);
      gain.gain.setValueAtTime(curve[0], start);
      try { gain.gain.setValueCurveAtTime(curve, start, remain); } catch (e) { /* 古いブラウザ：音量は一定 */ }
      src.connect(gain).connect(dest);
      src.start(start, pos);
      src.stop(start + remain + 0.1);
      return {
        stop() {
          try { src.stop(); } catch (e) { /* 既に停止 */ }
          src.disconnect(); gain.disconnect();
        }
      };
    }
  };

  root.ESM = root.ESM || {};
  root.ESM.Bgm = Bgm;
})(typeof window !== 'undefined' ? window : globalThis);

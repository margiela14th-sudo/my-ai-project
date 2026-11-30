/*
 * image-manager.js — 写真の読み込み・縮小・並べ替え・メモリ管理
 * ・元の写真ファイルは読むだけで、変更・上書きしない
 * ・読み込み時に長辺1920pxのJPEGへ縮小してメモリに保持（外部送信なし）
 * ・描画用の ImageBitmap は必要な分だけ作り、使い終わったら解放（LRU）
 */
(function (root) {
  'use strict';

  const MAX_PHOTOS = 100;
  const WORK_LONG = 1920;   // 動画用の長辺
  const THUMB_LONG = 360;   // 一覧・予備表示用
  const BITMAP_CACHE = 12;  // 同時に保持する高解像度画像の数
  const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const OK_EXT = /\.(jpe?g|png|webp)$/i;

  let seq = 0;

  function canvasOf(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function toBlob(canvas, type, q) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error('toBlob failed'))), type, q);
    });
  }

  /** 画像を読み込む（createImageBitmap が使えなければ <img>） */
  async function decode(blob) {
    if (root.createImageBitmap) {
      try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (e) { /* fallthrough */ }
    }
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** JPEG の EXIF から撮影日時（DateTimeOriginal）を読む。取れなければ null */
  async function readExifDate(file) {
    try {
      if (!/jpe?g$/i.test(file.type) && !/\.jpe?g$/i.test(file.name)) return null;
      const buf = await file.slice(0, 256 * 1024).arrayBuffer();
      const v = new DataView(buf);
      if (v.getUint16(0) !== 0xFFD8) return null;
      let off = 2;
      while (off + 4 < v.byteLength) {
        const marker = v.getUint16(off);
        const len = v.getUint16(off + 2);
        if (marker === 0xFFE1 && v.getUint32(off + 4) === 0x45786966) { // "Exif"
          const t = off + 10;
          const le = v.getUint16(t) === 0x4949;
          const u16 = o => v.getUint16(t + o, le);
          const u32 = o => v.getUint32(t + o, le);
          const readIfd = (ifd, wanted) => {
            const n = u16(ifd);
            for (let i = 0; i < n; i++) {
              const e = ifd + 2 + i * 12;
              if (t + e + 12 > v.byteLength) return null;
              if (u16(e) === wanted) return { type: u16(e + 2), count: u32(e + 4), value: u32(e + 8) };
            }
            return null;
          };
          const ifd0 = u32(4);
          const exifPtr = readIfd(ifd0, 0x8769);
          let ent = exifPtr ? readIfd(exifPtr.value, 0x9003) : null; // DateTimeOriginal
          if (!ent) ent = readIfd(ifd0, 0x0132); // DateTime
          if (!ent || ent.count < 19) return null;
          let s = '';
          for (let i = 0; i < 19; i++) s += String.fromCharCode(v.getUint8(t + ent.value + i));
          const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(s);
          if (!m || m[1] === '0000') return null;
          return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
        }
        if ((marker & 0xFF00) !== 0xFF00 || marker === 0xFFDA) break;
        off += 2 + len;
      }
    } catch (e) { /* 読めない EXIF は無視 */ }
    return null;
  }

  function checkType(file) {
    if (OK_TYPES.includes(file.type) || OK_EXT.test(file.name)) return null;
    if (/\.(heic|heif)$/i.test(file.name) || /heic|heif/i.test(file.type)) {
      return 'iPhone の HEIC 形式には対応していません。JPEG に変換してから読み込んでください。';
    }
    if (/^video\//.test(file.type)) return '動画ファイルは読み込めません（写真のみ対応）。';
    return '対応していない形式です（JPEG・PNG・WebP のみ対応）。';
  }

  class ImageManager {
    constructor() {
      this.photos = [];
      this.cache = new Map();   // id -> ImageBitmap/Image（高解像度）
      this.loading = new Map(); // id -> Promise
      this.onCacheUpdate = null;
    }

    get count() { return this.photos.length; }
    get max() { return MAX_PHOTOS; }

    /**
     * 写真をまとめて追加する
     * @returns {Promise<{added:number, errors:{name:string, reason:string}[]}>}
     */
    async addFiles(fileList, onProgress, signal) {
      const files = Array.from(fileList || []);
      const errors = [];
      let added = 0;
      for (let i = 0; i < files.length; i++) {
        if (signal && signal.aborted) break;
        const f = files[i];
        if (onProgress) onProgress(i, files.length, f.name);
        const bad = checkType(f);
        if (bad) { errors.push({ name: f.name, reason: bad }); continue; }
        if (this.photos.length >= MAX_PHOTOS) {
          errors.push({ name: f.name, reason: '写真は最大' + MAX_PHOTOS + '枚までです。' });
          continue;
        }
        try {
          this.photos.push(await this._prepare(f));
          added++;
        } catch (e) {
          errors.push({ name: f.name, reason: '画像を読み込めませんでした。ファイルが壊れているか、対応していない画像です。' });
        }
        // 大量読み込み時に画面が固まらないよう、少し譲る
        await new Promise(r => setTimeout(r, 0));
      }
      if (onProgress) onProgress(files.length, files.length, '');
      return { added, errors };
    }

    async _prepare(file) {
      const date = await readExifDate(file);
      const img = await decode(file);
      const w0 = img.width || img.naturalWidth, h0 = img.height || img.naturalHeight;
      if (!w0 || !h0) throw new Error('empty image');
      // 動画用（長辺1920px以下）
      const s = Math.min(1, WORK_LONG / Math.max(w0, h0));
      const work = canvasOf(w0 * s, h0 * s);
      const wctx = work.getContext('2d');
      wctx.fillStyle = '#ffffff'; // 透過PNGは白背景に
      wctx.fillRect(0, 0, work.width, work.height);
      wctx.imageSmoothingQuality = 'high';
      wctx.drawImage(img, 0, 0, work.width, work.height);
      if (img.close) img.close();
      const blob = await toBlob(work, 'image/jpeg', 0.92);
      // サムネイル（一覧表示・予備の描画用）
      const ts = THUMB_LONG / Math.max(work.width, work.height);
      const thumb = canvasOf(work.width * ts, work.height * ts);
      const tctx = thumb.getContext('2d');
      tctx.imageSmoothingQuality = 'high';
      tctx.drawImage(work, 0, 0, thumb.width, thumb.height);
      const thumbUrl = URL.createObjectURL(await toBlob(thumb, 'image/jpeg', 0.8));
      // 背景ぼかし用の小さな画像（縮小→拡大でぼかす。どのブラウザでも動く）
      const tiny = canvasOf(24, 24 * thumb.height / thumb.width);
      tiny.getContext('2d').drawImage(thumb, 0, 0, tiny.width, tiny.height);
      const bg = canvasOf(96, 96 * thumb.height / thumb.width);
      const bctx = bg.getContext('2d');
      bctx.imageSmoothingQuality = 'high';
      bctx.drawImage(tiny, 0, 0, bg.width, bg.height);
      work.width = work.height = 1; // 解放
      return {
        id: 'p' + (++seq),
        name: file.name,
        order: seq,
        date,
        w: w0 * s,
        h: h0 * s,
        blob,
        thumb,
        thumbUrl,
        bg
      };
    }

    remove(id) {
      const i = this.photos.findIndex(p => p.id === id);
      if (i < 0) return;
      this._release(this.photos[i]);
      this.photos.splice(i, 1);
    }

    move(id, toIndex) {
      const i = this.photos.findIndex(p => p.id === id);
      if (i < 0) return;
      const [p] = this.photos.splice(i, 1);
      this.photos.splice(Math.max(0, Math.min(toIndex, this.photos.length)), 0, p);
    }

    /** @returns {number} 撮影日時が取れなかった枚数（mode==='date' のとき） */
    sort(mode) {
      const coll = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });
      if (mode === 'name') this.photos.sort((a, b) => coll.compare(a.name, b.name));
      else if (mode === 'load') this.photos.sort((a, b) => a.order - b.order);
      else if (mode === 'date') {
        // 日時がない写真は後ろへ（読み込み順を保つ）
        this.photos.sort((a, b) => {
          if (a.date == null && b.date == null) return a.order - b.order;
          if (a.date == null) return 1;
          if (b.date == null) return -1;
          return a.date - b.date || a.order - b.order;
        });
        return this.photos.filter(p => p.date == null).length;
      }
      return 0;
    }

    /** 描画用：高解像度があればそれ、なければサムネイル（読み込みを開始する） */
    drawable(index) {
      const p = this.photos[index];
      if (!p) return null;
      const hi = this.cache.get(p.id);
      if (hi) {
        // LRU：最近使ったものを後ろへ
        this.cache.delete(p.id);
        this.cache.set(p.id, hi);
        return { img: hi, w: p.w, h: p.h, bg: p.bg, hi: true };
      }
      this.request(index);
      return { img: p.thumb, w: p.w, h: p.h, bg: p.bg, hi: false };
    }

    /** 高解像度画像を読み込む（非同期） */
    request(index) {
      const p = this.photos[index];
      if (!p) return Promise.resolve();
      if (this.cache.has(p.id)) return Promise.resolve();
      if (this.loading.has(p.id)) return this.loading.get(p.id);
      const pr = decode(p.blob).then(img => {
        this.loading.delete(p.id);
        if (!this.photos.includes(p)) { if (img.close) img.close(); return; }
        this.cache.set(p.id, img);
        while (this.cache.size > BITMAP_CACHE) {
          const [oldId, oldImg] = this.cache.entries().next().value;
          this.cache.delete(oldId);
          if (oldImg.close) oldImg.close();
        }
        if (this.onCacheUpdate) this.onCacheUpdate();
      }).catch(() => { this.loading.delete(p.id); });
      this.loading.set(p.id, pr);
      return pr;
    }

    ensure(indices) {
      return Promise.all(indices.map(i => this.request(i)));
    }

    _release(p) {
      const hi = this.cache.get(p.id);
      if (hi && hi.close) hi.close();
      this.cache.delete(p.id);
      if (p.thumbUrl) URL.revokeObjectURL(p.thumbUrl);
      p.thumb.width = p.thumb.height = 1;
      p.bg.width = p.bg.height = 1;
      p.blob = null;
    }

    /** すべての写真データを破棄する（リセット） */
    clear() {
      this.photos.forEach(p => this._release(p));
      this.photos = [];
      this.cache.forEach(img => img.close && img.close());
      this.cache.clear();
      this.loading.clear();
    }
  }

  ImageManager.MAX_PHOTOS = MAX_PHOTOS;
  root.ESM = root.ESM || {};
  root.ESM.ImageManager = ImageManager;
})(typeof window !== 'undefined' ? window : globalThis);

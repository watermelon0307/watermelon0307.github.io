/* 看圖的共用工具（WARMTH OS · WarmthSee）
   所有「圖進來」的地方都走這一支：聊天傳照片、表情包、相機、舊版聊天的縮圖、之後通話的鏡頭畫面。
   - sniff(blob)：看檔頭判斷格式（不信 file.type：iPad 有時給空字串，HEIC 也可能被標成 image/jpeg）
   - prep(圖, { purpose })：一律重新編碼（JPEG 白底；表情包保留透明），順便拿掉 EXIF（包含 GPS）
       purpose：chat（長邊 1600）、doc（2400，讀字用）、sticker（320）、frame（768）
       表情包（sticker）：GIF、動態 WebP、APNG 一律不重新編碼（保留動畫和透明），3MB 以內照原檔，超過就回真話請她先壓小；
       靜態 PNG／WebP 夠小（長邊 320 以內、1MB 以內、沒有 EXIF）照原檔，要縮的話輸出 WebP（不支援就 PNG），保留透明、不會變 JPEG；JPG 照舊是 JPEG
   - anim(blob)：看檔頭判斷是不是動圖（GIF、VP8X 動畫旗標的 WebP、有 acTL 的 APNG）
       也可以自己給 maxSide、quality、type、alpha（舊版聊天的縮圖用）
       回 { ok:true, blob, w, h, bytes, from, type, ext } 或 { ok:false, code, text }（text 是給她看的真話）
   - frame(video, { maxSide })：從 <video> 截一張（不鏡像），附 sig（32×32 灰階簽名）、luma（平均亮度）、sharp（清楚程度）
   - diff(sigA, sigB)：0–1 的畫面變化量
   - native()：原生 App 的離線讀字／看圖（YWNative.ocr／see；caps() 說有才算有，網頁版一律沒有）
   載入：iframe 裡的 App 用 top.WarmthSee；還沒有就往最上層文件插一次這支（不加 <script> 標籤、不改 warmth-os.js）。
   HEIC：這台瀏覽器解不開時（Android、電腦的 Chrome），才延遲載入 heic-to（jsDelivr，版本釘死）。 */
(function () {
  'use strict';
  if (window.WarmthSee) return;

  var HEIC_LIB = 'https://cdn.jsdelivr.net/npm/heic-to@1.6.7/dist/iife/heic-to.js';   // 約 3.2MB，只有解不開 HEIC 時才下載
  var MAX_BYTES = 60 * 1024 * 1024;
  var PURPOSE = {
    chat: { max: 1600, q: 0.85, animSoft: 5 * 1024 * 1024 },   // 聊天照片：動圖 5MB 以內照原檔（會動），更大才變成靜態
    doc: { max: 2400, q: 0.9 },
    sticker: { max: 320, q: 0.9, alpha: true, animKeep: 3 * 1024 * 1024, keepStatic: 1024 * 1024 },
    frame: { max: 768, q: 0.7 }
  };
  var LABEL = { heic: 'HEIC', avif: 'AVIF', webp: 'WebP', png: 'PNG', gif: 'GIF', jpeg: 'JPG' };

  // ---------- 格式 ----------
  function sniffBytes(u) {
    if (!u || u.length < 12) return 'unknown';
    if (u[0] === 0xFF && u[1] === 0xD8 && u[2] === 0xFF) return 'jpeg';
    if (u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4E && u[3] === 0x47) return 'png';
    if (u[0] === 0x47 && u[1] === 0x49 && u[2] === 0x46 && u[3] === 0x38) return 'gif';
    var s = function (a, b) { var t = ''; for (var i = a; i < b && i < u.length; i++) t += String.fromCharCode(u[i]); return t; };
    if (s(0, 4) === 'RIFF' && s(8, 12) === 'WEBP') return 'webp';
    if (s(4, 8) === 'ftyp') {
      // ftyp 盒子：主品牌＋相容品牌。有 avif／avis 就是 AVIF；heic、heix、hevc、hevx、heim、heis、mif1、msf1 算 HEIC
      var size = ((u[0] << 24) | (u[1] << 16) | (u[2] << 8) | u[3]) >>> 0, end = Math.min(u.length, Math.max(16, Math.min(size || 32, 64)));
      var brands = [s(8, 12)];
      for (var i = 16; i + 4 <= end; i += 4) brands.push(s(i, i + 4));
      if (brands.some(function (b) { return b === 'avif' || b === 'avis'; })) return 'avif';
      if (brands.some(function (b) { return /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(b); })) return 'heic';
    }
    return 'unknown';
  }
  function headOf(blob, n) {
    var part = blob.slice(0, n || 64);
    if (part.arrayBuffer) return part.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return new Promise(function (res) {
      var fr = new FileReader();
      fr.onload = function () { res(new Uint8Array(fr.result)); };
      fr.onerror = function () { res(new Uint8Array(0)); };
      fr.readAsArrayBuffer(part);
    });
  }
  function sniff(blob) {
    if (!blob || typeof blob.slice !== 'function') return Promise.resolve('unknown');
    return headOf(blob, 64).then(sniffBytes, function () { return 'unknown'; });
  }
  var MIME = { jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' };
  // 檔頭細節：動圖（GIF 一律當動圖處理；WebP 看 VP8X 的動畫旗標；PNG 在 IDAT 之前有 acTL 就是 APNG）、有沒有 EXIF
  function inspect(u, fmt) {
    var r = { anim: false, exif: false }, s = function (a, b) { var t = ''; for (var i = a; i < b && i < u.length; i++) t += String.fromCharCode(u[i]); return t; };
    if (fmt === 'gif') r.anim = true;
    else if (fmt === 'webp') {
      if (s(12, 16) === 'VP8X' && u.length > 20) { r.anim = (u[20] & 2) !== 0; r.exif = (u[20] & 8) !== 0; }
    } else if (fmt === 'png') {
      for (var o = 8; o + 8 <= u.length;) {
        var len = ((u[o] << 24) | (u[o + 1] << 16) | (u[o + 2] << 8) | u[o + 3]) >>> 0, ty = s(o + 4, o + 8);
        if (ty === 'acTL') r.anim = true;
        if (ty === 'eXIf') r.exif = true;
        if (ty === 'IEND') break;
        o += 12 + len;
      }
    }
    return r;
  }
  function anim(blob) {
    return sniff(blob).then(function (f) {
      if (f === 'gif') return true;
      if (f !== 'png' && f !== 'webp') return false;
      return headOf(blob, f === 'png' ? Math.min(blob.size, 4 * 1024 * 1024) : 64).then(function (u) { return inspect(u, f).anim; });
    }, function () { return false; });
  }

  // ---------- 解碼 ----------
  function viaImg(blob) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), im = new Image();
      im.decoding = 'async';
      im.onload = function () { res({ src: im, w: im.naturalWidth || 0, h: im.naturalHeight || 0, done: function () { URL.revokeObjectURL(url); } }); };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('decode')); };
      im.src = url;
    });
  }
  function decode(blob) {
    var ok = function (d) { if (!d.w || !d.h) { d.done(); throw new Error('decode'); } return d; };
    if (typeof createImageBitmap === 'function') {
      var p;
      try { p = createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (e) { p = Promise.reject(e); }
      return p.then(function (bm) { return { src: bm, w: bm.width, h: bm.height, done: function () { try { if (bm.close) bm.close(); } catch (e) { /* 略過 */ } } }; })
        .then(ok)
        .catch(function () { return viaImg(blob).then(ok); });
    }
    return viaImg(blob).then(ok);
  }
  var heicLoading = null;
  function heicLib() {
    if (window.HeicTo) return Promise.resolve(window.HeicTo);
    if (heicLoading) return heicLoading;
    heicLoading = new Promise(function (res, rej) {
      var s = document.createElement('script'), to = setTimeout(function () { fail(new Error('timeout')); }, 45000);
      function fail(e) { clearTimeout(to); heicLoading = null; rej(e); }
      s.src = HEIC_LIB; s.async = true; s.crossOrigin = 'anonymous';
      s.onload = function () { clearTimeout(to); if (typeof window.HeicTo === 'function') res(window.HeicTo); else fail(new Error('heic-to 沒有載入')); };
      s.onerror = function () { fail(new Error('下載不到 HEIC 轉檔程式')); };
      (document.head || document.documentElement).appendChild(s);
    });
    return heicLoading;
  }

  // ---------- 畫到畫布 ----------
  function canvasOf(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
  function fit(w, h, max) { var k = Math.min(1, max / Math.max(w, h)); return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }; }
  function draw(d, max, bg) {
    var z = fit(d.w, d.h, max), c = canvasOf(z.w, z.h), g = c.getContext('2d');
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, z.w, z.h); }
    g.imageSmoothingEnabled = true;
    try { g.imageSmoothingQuality = 'high'; } catch (e) { /* 略過 */ }
    g.drawImage(d.src, 0, 0, z.w, z.h);
    return c;
  }
  function hasAlpha(c) {
    try {
      var px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, step = Math.max(4, Math.floor(px.length / 4 / 4000) * 4);
      for (var i = 3; i < px.length; i += step) if (px[i] < 250) return true;
    } catch (e) { /* 讀不到像素就當不透明 */ }
    return false;
  }
  function toBlob(c, type, q) {
    return new Promise(function (res, rej) {
      var fromURL = function () {
        try {
          var d = c.toDataURL(type, q), b = atob(d.slice(d.indexOf(',') + 1)), u = new Uint8Array(b.length);
          for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
          res(new Blob([u], { type: d.slice(5, d.indexOf(';')) }));
        } catch (e) { rej(e); }
      };
      if (!c.toBlob) { fromURL(); return; }
      c.toBlob(function (b) { if (b) res(b); else fromURL(); }, type, q);
    });
  }
  function err(code, text) { return { ok: false, code: code, text: text }; }

  /** 準備一張要送出去的圖。永遠 resolve，不 reject：失敗時回 { ok:false, code, text } */
  function prep(file, opt) {
    opt = opt || {};
    var P = PURPOSE[opt.purpose] || PURPOSE.chat;
    var max = +opt.maxSide || P.max, q = +opt.quality || P.q, want = opt.type || '', alpha = 'alpha' in opt ? !!opt.alpha : !!P.alpha;
    if (!file || typeof file.slice !== 'function' || !file.size) return Promise.resolve(err('empty', '沒有選到圖片'));
    if (file.size > MAX_BYTES) return Promise.resolve(err('big', '這張圖太大了（超過 60MB），請先縮小再傳'));
    var fmt = 'unknown', info = { anim: false, exif: false }, stk = !!P.animKeep, soft = +P.animSoft || 0;
    var MB = function (n) { return (Math.round(n / 1024 / 1024 * 10) / 10) + 'MB'; };
    return sniff(file).then(function (f) {
      fmt = f;
      var t = String(file.type || '').toLowerCase();
      if (fmt === 'unknown' && t && !/^image\//.test(t)) return { stop: err('type', stk ? '這不是圖片檔：表情包可以用 GIF、PNG、WebP、JPG' : '這不是圖片檔，請選一張照片') };
      if (stk && fmt === 'unknown' && /\.(gif|png|webp|jpe?g)$/i.test(String(file.name || ''))) return { stop: err('type', '這個檔案看起來不是真的圖片（副檔名是圖片，內容不是）') };
      if (!(stk || soft) || (fmt !== 'png' && fmt !== 'webp' && fmt !== 'gif')) return {};
      return headOf(file, fmt === 'png' ? Math.min(file.size, 4 * 1024 * 1024) : 64).then(function (u) { info = inspect(u, fmt); return {}; });
    }).then(function (r) {
      if (r.stop) return r;
      // 表情包的動圖：GIF、動態 WebP、APNG 不重新編碼（畫布只畫得出第一格，也會吃掉透明），照原檔存
      if (stk && info.anim) {
        if (file.size > P.animKeep) return { stop: err('big', '這張動圖有 ' + MB(file.size) + '，表情包的動圖最多 ' + MB(P.animKeep) + '：請先壓小（減少格數或尺寸）再上傳') };
        return { keep: true };
      }
      // 聊天照片的動圖：夠小又沒有 EXIF 就照原檔（會動）；太大才照舊變成靜態 JPEG
      if (soft && info.anim && !info.exif && file.size <= soft) return { keep: true };
      return decode(file).catch(function (e) {
        if (fmt !== 'heic') throw e;
        // 這台瀏覽器解不開 HEIC：載入 heic-to 轉成 JPEG 再解
        return heicLib().then(function (H) { return H({ blob: file, type: 'image/jpeg', quality: 0.92 }); }).then(decode);
      }).then(function (d) {
        // 靜態 PNG／WebP 夠小又沒有 EXIF：照原檔（像素圖不會糊掉、透明不會變）
        if (stk && (fmt === 'png' || fmt === 'webp') && !info.exif && file.size <= P.keepStatic && Math.max(d.w, d.h) <= max) { d.done(); return { keep: true }; }
        return { d: d };
      });
    }).then(function (r) {
      if (r.stop) return r.stop;
      if (r.keep) {
        var mt = MIME[fmt] || file.type || 'image/png';
        return { ok: true, blob: file.type === mt ? file : new Blob([file], { type: mt }), w: 0, h: 0, bytes: file.size, from: fmt, type: mt, ext: fmt === 'jpeg' ? 'jpg' : fmt, anim: !!info.anim, kept: true };
      }
      var d = r.d, c;
      try { c = draw(d, max, alpha ? null : '#FFFFFF'); } finally { d.done(); }
      var type = want || 'image/jpeg', qq = q;
      if (!want && alpha && fmt !== 'jpeg' && hasAlpha(c)) type = 'image/webp';
      // 表情包：PNG／WebP 縮小後一律 WebP（不支援就 PNG），不會變成沒有透明的 JPEG
      if (!want && stk && (fmt === 'png' || fmt === 'webp' || fmt === 'gif')) type = 'image/webp';
      return toBlob(c, type, qq).then(function (b) {
        // 不支援 WebP 輸出（舊 Safari 會默默給 PNG）就用 PNG
        if (type === 'image/webp' && !/webp/.test(b.type)) return toBlob(c, 'image/png');
        return b;
      }).then(function (b) {
        var bt = b.type || type, ext = /png/.test(bt) ? 'png' : /webp/.test(bt) ? 'webp' : 'jpg';
        return { ok: true, blob: b, w: c.width, h: c.height, bytes: b.size, from: fmt, type: bt, ext: ext };
      });
    }).catch(function () {
      if (fmt === 'heic') return err('heic', '這張是 HEIC，這台裝置解不開，請先轉成 JPG');
      if (fmt === 'avif') return err('avif', '這張是 AVIF，這台裝置解不開，請先轉成 JPG');
      if (fmt === 'unknown') return err('decode', '這張圖讀不出來，可能不是圖片，或格式這台裝置不支援');
      return err('decode', '這張 ' + (LABEL[fmt] || '圖') + ' 讀不出來，檔案可能壞了');
    });
  }

  // ---------- 畫面：截一張、簽名、亮度、清楚程度 ----------
  function stats(c) {
    var out = { sig: null, luma: 0, sharp: 0 };
    try {
      var s = canvasOf(32, 32), g = s.getContext('2d');
      g.drawImage(c, 0, 0, 32, 32);
      var px = g.getImageData(0, 0, 32, 32).data, sig = new Uint8Array(1024), sum = 0;
      for (var i = 0; i < 1024; i++) { var v = Math.round(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]); sig[i] = v; sum += v; }
      out.sig = sig; out.luma = sum / 1024 / 255;
      // 清楚程度：縮到長邊 128 的灰階，拉普拉斯的變異數（越糊越小）
      var z = fit(c.width, c.height, 128), m = canvasOf(z.w, z.h), mg = m.getContext('2d');
      mg.drawImage(c, 0, 0, z.w, z.h);
      var p = mg.getImageData(0, 0, z.w, z.h).data, W = z.w, H = z.h, gray = new Float32Array(W * H);
      for (var k = 0; k < W * H; k++) gray[k] = 0.299 * p[k * 4] + 0.587 * p[k * 4 + 1] + 0.114 * p[k * 4 + 2];
      var n = 0, mean = 0, m2 = 0;
      for (var y = 1; y < H - 1; y++) for (var x = 1; x < W - 1; x++) {
        var o = y * W + x, L = 4 * gray[o] - gray[o - 1] - gray[o + 1] - gray[o - W] - gray[o + W];
        n++; var dl = L - mean; mean += dl / n; m2 += dl * (L - mean);
      }
      out.sharp = n > 1 ? m2 / (n - 1) : 0;
    } catch (e) { /* 讀不到像素（跨來源）就只回圖 */ }
    return out;
  }
  /** 從 <video>（或畫布、圖片）截一張；同步回傳。只放記憶體，不寫檔 */
  function frame(v, opt) {
    opt = opt || {};
    var vw = v && (v.videoWidth || v.naturalWidth || v.width), vh = v && (v.videoHeight || v.naturalHeight || v.height);
    if (!vw || !vh) return { ok: false, code: 'nodata' };
    var c;
    try { c = draw({ src: v, w: vw, h: vh }, +opt.maxSide || PURPOSE.frame.max, null); } catch (e) { return { ok: false, code: 'draw' }; }
    var st = stats(c), url = '';
    try { url = c.toDataURL('image/jpeg', +opt.quality || PURPOSE.frame.q); } catch (e) { return { ok: false, code: 'tainted' }; }
    return { ok: true, mime: 'image/jpeg', data: url.slice(url.indexOf(',') + 1), w: c.width, h: c.height, sig: st.sig, luma: st.luma, sharp: st.sharp, at: Date.now() };
  }
  function diff(a, b) {
    if (!a || !b || a.length !== b.length || !a.length) return 1;
    var s = 0;
    for (var i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
    return s / (a.length * 255);
  }

  // ---------- 原生 App 的離線讀字／看圖（wt-app 的 Apple Vision、wt-mllm 都交同一個介面） ----------
  // caps() 每次都問（App 回到前景時能力可能變了）；回 Promise 的話用上一次的答案，最多 5 秒問一次
  var capsAsync = { v: null, at: 0 };
  function native() {
    var N = null;
    try { N = (window.top && window.top.YWNative) || window.YWNative || null; } catch (e) { N = window.YWNative || null; }
    if (!N || typeof N.caps !== 'function') return { ocr: null, see: null };
    var c = null;
    try {
      var r = N.caps();
      if (r && typeof r.then === 'function') {
        if (Date.now() - capsAsync.at > 5000) { capsAsync.at = Date.now(); r.then(function (x) { capsAsync.v = x || {}; }, function () { capsAsync.v = {}; }); }
        c = capsAsync.v;
      } else c = r;
    } catch (e) { c = null; }
    c = c || {};
    return {
      ocr: c.ocr === true && typeof N.ocr === 'function' ? function (b, o) { return Promise.resolve(N.ocr(b, o || {})); } : null,
      see: c.see === true && typeof N.see === 'function' ? function (b, o) { return Promise.resolve(N.see(b, o || {})); } : null
    };
  }

  window.WarmthSee = {
    v: 1,
    sniff: sniff,
    sniffBytes: sniffBytes,
    anim: anim,
    prep: prep,
    frame: frame,
    diff: diff,
    stats: stats,
    native: native,
    PURPOSE: PURPOSE,
    HEIC_LIB: HEIC_LIB
  };
})();

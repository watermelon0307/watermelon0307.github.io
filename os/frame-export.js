/* WARMTH 頭像框匯出：PNG（內含可再編輯的設定）、WebP、向量 SVG、APNG、GIF、動態 WebP、JSON。
   全部在這台裝置上算，不會上傳。尺寸 128～2048；可以只匯出框（中間透明）或連頭像一起。 */
(function () {
  'use strict';
  var FK = window.FrameKit; if (!FK) return;
  var mk = FK.util.mk;

  // ---------------------------------------------------------------- PNG 區塊
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(bytes, start, end) { var c = 0xFFFFFFFF; for (var i = start; i < end; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function u32(v) { return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; }
  function u16(v) { return [(v >>> 8) & 255, v & 255]; }
  function chunk(type, data) {
    var out = new Uint8Array(12 + data.length), i;
    out.set(u32(data.length), 0); for (i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8); var c = crc32(out, 4, 8 + data.length); out.set(u32(c), 8 + data.length); return out;
  }
  function concat(parts) { var n = 0; parts.forEach(function (p) { n += p.length; }); var o = new Uint8Array(n), off = 0; parts.forEach(function (p) { o.set(p, off); off += p.length; }); return o; }
  function utf8(s) { return new TextEncoder().encode(s); }
  // iTXt：把設定 JSON 存在圖片裡，之後可以從 PNG 匯入回來繼續編輯
  function itxt(key, text) { return chunk('iTXt', concat([utf8(key), new Uint8Array([0, 0, 0, 0, 0]), utf8(text)])); }
  function pngChunks(bytes) { var o = [], p = 8; while (p < bytes.length) { var len = (bytes[p] << 24 | bytes[p + 1] << 16 | bytes[p + 2] << 8 | bytes[p + 3]) >>> 0, type = String.fromCharCode(bytes[p + 4], bytes[p + 5], bytes[p + 6], bytes[p + 7]); o.push({ type: type, start: p, len: len, data: bytes.subarray(p + 8, p + 8 + len) }); p += 12 + len; } return o; }
  function addText(pngBytes, key, text) {
    var ch = pngChunks(pngBytes), iend = ch[ch.length - 1];
    return concat([pngBytes.subarray(0, iend.start), itxt(key, text), pngBytes.subarray(iend.start)]);
  }
  FK.readPngConfig = function (buf) {
    var b = new Uint8Array(buf); if (b[0] !== 0x89 || b[1] !== 0x50) return null;
    var ch = pngChunks(b);
    for (var i = 0; i < ch.length; i++) if (ch[i].type === 'iTXt') {
      var d = ch[i].data, z = d.indexOf(0); if (new TextDecoder().decode(d.subarray(0, z)) !== 'warmth-frame') continue;
      var p = z + 3; p = d.indexOf(0, p) + 1; p = d.indexOf(0, p) + 1;
      try { return JSON.parse(new TextDecoder().decode(d.subarray(p))); } catch (e) { return null; }
    }
    return null;
  };
  function deflate(bytes) {
    if (!window.CompressionStream) return Promise.reject(new Error('這個瀏覽器不能壓縮動圖（需要較新的 Chrome、Safari 或 Firefox）'));
    var cs = new CompressionStream('deflate'), w = cs.writable.getWriter(); w.write(bytes); w.close();
    return new Response(cs.readable).arrayBuffer().then(function (a) { return new Uint8Array(a); });
  }
  function rawRows(data, W, H) { var o = new Uint8Array((W * 4 + 1) * H); for (var y = 0; y < H; y++) { o[y * (W * 4 + 1)] = 0; o.set(data.subarray(y * W * 4, (y + 1) * W * 4), y * (W * 4 + 1) + 1); } return o; }

  // ---------------------------------------------------------------- GIF（中位切割調色盤＋LZW）
  function medianCut(samples, n) {
    var boxes = [samples];
    while (boxes.length < n) {
      var bi = -1, bs = 0, ch = 0;
      boxes.forEach(function (b, i) { if (b.length < 2) return; for (var c = 0; c < 3; c++) { var mn = 255, mx = 0; for (var j = 0; j < b.length; j++) { var v = b[j][c]; if (v < mn) mn = v; if (v > mx) mx = v; } if ((mx - mn) * Math.log(b.length + 1) > bs) { bs = (mx - mn) * Math.log(b.length + 1); bi = i; ch = c; } } });
      if (bi < 0) break;
      var box = boxes[bi].sort(function (a, b) { return a[ch] - b[ch]; }), mid = box.length >> 1;
      boxes.splice(bi, 1, box.slice(0, mid), box.slice(mid));
    }
    return boxes.map(function (b) { var r = 0, g = 0, bl = 0; b.forEach(function (p) { r += p[0]; g += p[1]; bl += p[2]; }); return [Math.round(r / b.length), Math.round(g / b.length), Math.round(bl / b.length)]; });
  }
  function lzw(indices, minCode) {
    var out = [], cur = 0, bits = 0, clear = 1 << minCode, eoi = clear + 1, size = minCode + 1, next = eoi + 1, dict = new Map();
    function put(code) { cur |= code << bits; bits += size; while (bits >= 8) { out.push(cur & 255); cur >>>= 8; bits -= 8; } }
    put(clear);
    var prefix = indices[0];
    for (var i = 1; i < indices.length; i++) {
      var k = indices[i], key = prefix * 4096 + k;
      if (dict.has(key)) { prefix = dict.get(key); continue; }
      put(prefix);
      if (next < 4096) { dict.set(key, next++); if (next > (1 << size) && size < 12) size++; }
      else { put(clear); dict.clear(); size = minCode + 1; next = eoi + 1; }
      prefix = k;
    }
    put(prefix); put(eoi); if (bits > 0) out.push(cur & 255);
    var blocks = []; for (var p = 0; p < out.length; p += 255) { var n = Math.min(255, out.length - p); blocks.push(n); for (var q = 0; q < n; q++) blocks.push(out[p + q]); }
    blocks.push(0);
    return blocks;
  }

  // ---------------------------------------------------------------- 逐格算圖
  function frames(cfg, size, opt, each) {
    var c = FK.normalize(cfg), L = opt.L || c.anim.L, fps = opt.fps || 20, n = Math.max(1, Math.round(L * fps));
    return FK.prepare(c, size, { avatar: opt.withAvatar ? opt.avatar : null, frameOnly: !opt.withAvatar, cache: new Map() }).then(function (P) {
      var cv = mk(size, size), x = cv.getContext('2d', { willReadFrequently: true }), i = 0;
      return new Promise(function (res, rej) {
        function step() {
          try {
            var t0 = performance.now();
            while (i < n && performance.now() - t0 < 40) { FK.draw(x, P, i / fps, { auto: true, now: 0 }); each(x, cv, i, n); i++; if (opt.onProgress) opt.onProgress(i / n); }
            if (i < n) setTimeout(step, 0); else res(n);
          } catch (e) { rej(e); }
        }
        step();
      });
    });
  }
  function still(cfg, size, opt) {
    var c = FK.normalize(cfg);
    return FK.prepare(c, size, { avatar: opt.withAvatar ? opt.avatar : null, frameOnly: !opt.withAvatar, cache: new Map() }).then(function (P) {
      var cv = mk(size, size); FK.draw(cv.getContext('2d'), P, c.anim.L * 0.3, { auto: true, now: 0, still: !c.fx.length }); return cv;
    });
  }
  function blobOf(cv, type, q) { return new Promise(function (res) { cv.toBlob(function (b) { res(b); }, type, q); }); }
  function confText(cfg) { return JSON.stringify({ app: 'WARMTH Avatar Frame', v: 1, cfg: FK.normalize(cfg) }); }
  FK.webpOK = function () { var c = mk(2, 2); return c.toDataURL('image/webp').indexOf('data:image/webp') === 0; };

  var EXP = {};
  EXP.png = function (cfg, opt) { return still(cfg, opt.size, opt).then(function (cv) { return blobOf(cv, 'image/png'); }).then(function (b) { return b.arrayBuffer(); }).then(function (a) { return new Blob([addText(new Uint8Array(a), 'warmth-frame', confText(cfg))], { type: 'image/png' }); }); };
  EXP.webp = function (cfg, opt) { if (!FK.webpOK()) return Promise.reject(new Error('這個瀏覽器不能存 WebP，請改用 PNG')); return still(cfg, opt.size, opt).then(function (cv) { return blobOf(cv, 'image/webp', 0.95); }); };
  EXP.apng = function (cfg, opt) {
    var size = opt.size, chunks = [], seq = 0, fps = opt.fps || 20, delay = [1, fps], count = 0;
    var jobs = [];
    return frames(cfg, size, opt, function (x, cv, i, n) {
      count = n; var data = x.getImageData(0, 0, size, size).data;
      jobs.push(deflate(rawRows(data, size, size)).then(function (z) { return { i: i, z: z }; }));
    }).then(function () { return Promise.all(jobs); }).then(function (zs) {
      zs.sort(function (a, b) { return a.i - b.i; });
      var ihdr = chunk('IHDR', new Uint8Array([].concat(u32(size), u32(size), [8, 6, 0, 0, 0])));
      chunks.push(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), ihdr, chunk('acTL', new Uint8Array([].concat(u32(count), u32(0)))), itxt('warmth-frame', confText(cfg)));
      zs.forEach(function (f, i) {
        chunks.push(chunk('fcTL', new Uint8Array([].concat(u32(seq++), u32(size), u32(size), u32(0), u32(0), u16(delay[0]), u16(delay[1]), [0, 0]))));
        if (i === 0) chunks.push(chunk('IDAT', f.z));
        else chunks.push(chunk('fdAT', concat([new Uint8Array(u32(seq++)), f.z])));
      });
      chunks.push(chunk('IEND', new Uint8Array(0)));
      return new Blob([concat(chunks)], { type: 'image/apng' });
    });
  };
  EXP.gif = function (cfg, opt) {
    var size = opt.size, fps = opt.fps || 20, all = [], samples = [];
    return frames(cfg, size, opt, function (x, cv, i, n) {
      var d = x.getImageData(0, 0, size, size).data; all.push(new Uint8ClampedArray(d));
      var stepS = Math.max(1, Math.floor(size * size / 2500));
      for (var p = (i * 7) % stepS; p < size * size; p += stepS) if (d[p * 4 + 3] > 127) samples.push([d[p * 4], d[p * 4 + 1], d[p * 4 + 2]]);
    }).then(function () {
      var pal = medianCut(samples.length ? samples : [[255, 255, 255]], 255); while (pal.length < 255) pal.push([0, 0, 0]);
      var TR = 255, cache = new Map();
      function idx(r, g, b) { var key = (r >> 2) << 12 | (g >> 2) << 6 | (b >> 2); var v = cache.get(key); if (v != null) return v; var best = 0, bd = 1e9; for (var j = 0; j < 255; j++) { var c = pal[j], dd = (c[0] - r) * (c[0] - r) * 2 + (c[1] - g) * (c[1] - g) * 4 + (c[2] - b) * (c[2] - b) * 3; if (dd < bd) { bd = dd; best = j; } } cache.set(key, best); return best; }
      var out = [71, 73, 70, 56, 57, 97].concat(u16(size).reverse(), u16(size).reverse(), [0xF7, 0, 0]);
      pal.forEach(function (c) { out.push(c[0], c[1], c[2]); }); out.push(0, 0, 0);
      out.push(0x21, 0xFF, 0x0B); 'NETSCAPE2.0'.split('').forEach(function (ch) { out.push(ch.charCodeAt(0)); }); out.push(3, 1, 0, 0, 0);
      var dl = Math.max(2, Math.round(100 / fps));
      all.forEach(function (d) {
        out.push(0x21, 0xF9, 4, (2 << 2) | 1, dl & 255, dl >> 8, TR, 0);
        out.push(0x2C, 0, 0, 0, 0, size & 255, size >> 8, size & 255, size >> 8, 0, 8);
        var ind = new Uint8Array(size * size);
        for (var p = 0; p < size * size; p++) ind[p] = d[p * 4 + 3] > 127 ? idx(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]) : TR;
        var b = lzw(ind, 8); for (var q = 0; q < b.length; q++) out.push(b[q]);
      });
      out.push(0x3B);
      return new Blob([new Uint8Array(out)], { type: 'image/gif' });
    });
  };
  // 動態 WebP：每一格用瀏覽器編好的 WebP，再包成 ANMF 動畫
  function riffChunks(bytes) { var o = [], p = 12; while (p + 8 <= bytes.length) { var t = String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]), len = bytes[p + 4] | bytes[p + 5] << 8 | bytes[p + 6] << 16 | bytes[p + 7] << 24; o.push({ t: t, raw: bytes.subarray(p, p + 8 + len + (len & 1)) }); p += 8 + len + (len & 1); } return o; }
  function le(v, n) { var o = []; for (var i = 0; i < n; i++) o.push((v >>> (8 * i)) & 255); return o; }
  function rchunk(t, data) { var len = data.length, o = new Uint8Array(8 + len + (len & 1)); for (var i = 0; i < 4; i++) o[i] = t.charCodeAt(i); o.set(le(len, 4), 4); o.set(data, 8); return o; }
  EXP.webpa = function (cfg, opt) {
    if (!FK.webpOK()) return Promise.reject(new Error('這個瀏覽器不能存 WebP，請改用 APNG 或 GIF'));
    var size = opt.size, fps = opt.fps || 20, jobs = [];
    return frames(cfg, size, opt, function (x, cv, i) { var c2 = mk(size, size); c2.getContext('2d').drawImage(cv, 0, 0); jobs.push(blobOf(c2, 'image/webp', 0.9).then(function (b) { return b.arrayBuffer(); }).then(function (a) { return { i: i, b: new Uint8Array(a) }; })); }).then(function () { return Promise.all(jobs); }).then(function (fs) {
      fs.sort(function (a, b) { return a.i - b.i; });
      var dur = Math.round(1000 / fps), parts = [];
      fs.forEach(function (f) {
        var body = riffChunks(f.b).filter(function (c) { return c.t === 'ALPH' || c.t === 'VP8 ' || c.t === 'VP8L'; }).map(function (c) { return c.raw; });
        var head = new Uint8Array([].concat(le(0, 3), le(0, 3), le(size - 1, 3), le(size - 1, 3), le(dur, 3), [2]));
        parts.push(rchunk('ANMF', concat([head].concat(body))));
      });
      var vp8x = rchunk('VP8X', new Uint8Array([0x12, 0, 0, 0].concat(le(size - 1, 3), le(size - 1, 3)))), anim = rchunk('ANIM', new Uint8Array([0, 0, 0, 0, 0, 0]));
      var body2 = concat([utf8('WEBP'), vp8x, anim].concat(parts));
      return new Blob([concat([utf8('RIFF'), new Uint8Array(le(body2.length, 4)), body2])], { type: 'image/webp' });
    });
  };
  EXP.json = function (cfg) {
    var c = FK.normalize(cfg), ids = c.decos.filter(function (d) { return d.asset && !/^pk:/.test(d.asset); }).map(function (d) { return d.asset; });   // 素材包的圖 App 裡本來就有，不用包進去
    return Promise.all(ids.map(function (id) { return FK.db.asset(id).catch(function () { return null; }); })).then(function (as) {
      var assets = {}; as.forEach(function (a, i) { if (a) assets[ids[i]] = a; });
      return new Blob([JSON.stringify({ app: 'WARMTH Avatar Frame', v: 1, cfg: c, assets: assets }, null, 1)], { type: 'application/json' });
    });
  };

  // ---------------------------------------------------------------- 向量 SVG：用一個「假的畫布」把畫框飾、花紋、文字的指令錄成 SVG
  function mul(m, n) { return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; }
  function f2(v) { return Math.round(v * 100) / 100; }
  var esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function Rec(defs) {
    this.defs = defs; this.out = []; this.maskOut = []; this.st = []; this.m = [1, 0, 0, 1, 0, 0]; this.d = ''; this.fillStyle = '#000'; this.strokeStyle = '#000'; this.lineWidth = 1; this.globalAlpha = 1;
    this.globalCompositeOperation = 'source-over'; this.lineCap = 'butt'; this.lineJoin = 'miter'; this.font = '10px sans-serif'; this.textAlign = 'start'; this.textBaseline = 'alphabetic'; this.shadowBlur = 0; this.imageSmoothingEnabled = true;
    this._mc = mk(4, 4).getContext('2d');
  }
  Rec.prototype = {
    save: function () { this.st.push([this.m.slice(), this.fillStyle, this.strokeStyle, this.lineWidth, this.globalAlpha, this.globalCompositeOperation, this.lineCap, this.lineJoin, this.font, this.textAlign, this.textBaseline]); },
    restore: function () { var s = this.st.pop(); if (!s) return; this.m = s[0]; this.fillStyle = s[1]; this.strokeStyle = s[2]; this.lineWidth = s[3]; this.globalAlpha = s[4]; this.globalCompositeOperation = s[5]; this.lineCap = s[6]; this.lineJoin = s[7]; this.font = s[8]; this.textAlign = s[9]; this.textBaseline = s[10]; },
    setTransform: function (a, b, c, d, e, f) { this.m = [a, b, c, d, e, f]; },
    transform: function (a, b, c, d, e, f) { this.m = mul(this.m, [a, b, c, d, e, f]); },
    translate: function (x, y) { this.m = mul(this.m, [1, 0, 0, 1, x, y]); },
    rotate: function (a) { var c = Math.cos(a), s = Math.sin(a); this.m = mul(this.m, [c, s, -s, c, 0, 0]); },
    scale: function (x, y) { this.m = mul(this.m, [x, 0, 0, y, 0, 0]); },
    _p: function (x, y) { var m = this.m; return f2(m[0] * x + m[2] * y + m[4]) + ' ' + f2(m[1] * x + m[3] * y + m[5]); },
    beginPath: function () { this.d = ''; },
    moveTo: function (x, y) { this.d += 'M' + this._p(x, y); },
    lineTo: function (x, y) { this.d += 'L' + this._p(x, y); },
    closePath: function () { this.d += 'Z'; },
    quadraticCurveTo: function (a, b, x, y) { this.d += 'Q' + this._p(a, b) + ' ' + this._p(x, y); },
    bezierCurveTo: function (a, b, c, d, x, y) { this.d += 'C' + this._p(a, b) + ' ' + this._p(c, d) + ' ' + this._p(x, y); },
    arc: function (x, y, r, a0, a1, ccw) { this.ellipse(x, y, r, r, 0, a0, a1, ccw); },
    ellipse: function (x, y, rx, ry, rot, a0, a1, ccw) {
      var span = a1 - a0; if (ccw) { if (span > 0) span -= Math.PI * 2; } else if (span < 0) span += Math.PI * 2; if (Math.abs(a1 - a0) >= Math.PI * 2) span = ccw ? -Math.PI * 2 : Math.PI * 2;
      var n = Math.max(12, Math.ceil(Math.abs(span) * Math.max(rx, ry) / 3)), cr = Math.cos(rot), sr = Math.sin(rot);
      for (var i = 0; i <= n; i++) { var a = a0 + span * i / n, px = Math.cos(a) * rx, py = Math.sin(a) * ry, X = x + px * cr - py * sr, Y = y + px * sr + py * cr; this.d += (i === 0 ? (this.d ? 'L' : 'M') : 'L') + this._p(X, Y); }
    },
    rect: function (x, y, w, h) { this.d += 'M' + this._p(x, y) + 'L' + this._p(x + w, y) + 'L' + this._p(x + w, y + h) + 'L' + this._p(x, y + h) + 'Z'; },
    arcTo: function (x1, y1, x2, y2) { this.lineTo(x1, y1); this.lineTo(x2, y2); },
    fillRect: function (x, y, w, h) { var d = this.d; this.d = ''; this.rect(x, y, w, h); this.fill(); this.d = d; },
    clearRect: function () {},
    _paint: function (p) {
      if (p && typeof p === 'object' && p._svg) { var id = 'g' + this.defs.length; this.defs.push(p._svg(id, this.m)); return 'url(#' + id + ')'; }
      return esc(p || '#000');
    },
    _emit: function (el) { (this.globalCompositeOperation === 'destination-out' ? this.maskOut : this.out).push(el); },
    fill: function (a, rule) {
      var op = this.globalAlpha < 1 ? ' opacity="' + f2(this.globalAlpha) + '"' : '';
      if (a && typeof a === 'object' && a._d != null) { this._emit('<path d="' + esc(a._d) + '" transform="matrix(' + this.m.map(f2).join(' ') + ')" fill="' + this._paint(this.fillStyle) + '"' + (rule === 'evenodd' ? ' fill-rule="evenodd"' : '') + op + '/>'); return; }
      if (!this.d) return;
      this._emit('<path d="' + this.d + '" fill="' + this._paint(this.fillStyle) + '"' + ((rule || a) === 'evenodd' ? ' fill-rule="evenodd"' : '') + op + '/>');
    },
    stroke: function (a) {
      var sc = Math.sqrt(Math.abs(this.m[0] * this.m[3] - this.m[1] * this.m[2])), op = this.globalAlpha < 1 ? ' opacity="' + f2(this.globalAlpha) + '"' : '', cap = ' stroke-linecap="' + this.lineCap + '" stroke-linejoin="' + this.lineJoin + '"';
      if (a && typeof a === 'object' && a._d != null) { this._emit('<path d="' + esc(a._d) + '" transform="matrix(' + this.m.map(f2).join(' ') + ')" fill="none" stroke="' + this._paint(this.strokeStyle) + '" stroke-width="' + f2(this.lineWidth) + '"' + cap + op + '/>'); return; }
      if (!this.d) return;
      this._emit('<path d="' + this.d + '" fill="none" stroke="' + this._paint(this.strokeStyle) + '" stroke-width="' + f2(this.lineWidth * sc) + '"' + cap + op + '/>');
    },
    clip: function () {},
    measureText: function (t) { this._mc.font = this.font; return this._mc.measureText(t); },
    _text: function (t, x, y, how) {
      var anchor = this.textAlign === 'center' ? 'middle' : this.textAlign === 'right' || this.textAlign === 'end' ? 'end' : 'start', base = this.textBaseline === 'middle' ? 'central' : 'alphabetic';
      var fm = /(\d+(?:\.\d+)?)px\s+(.*)$/.exec(this.font) || [0, 10, 'sans-serif'], wgt = /^(\d{3}|bold)/.exec(this.font);
      this._emit('<text x="' + f2(x) + '" y="' + f2(y) + '" transform="matrix(' + this.m.map(f2).join(' ') + ')" font-size="' + fm[1] + '" font-family="' + esc(fm[2]) + '"' + (wgt ? ' font-weight="' + wgt[1] + '"' : '') + ' text-anchor="' + anchor + '" dominant-baseline="' + base + '" ' + how + (this.globalAlpha < 1 ? ' opacity="' + f2(this.globalAlpha) + '"' : '') + '>' + esc(t) + '</text>');
    },
    fillText: function (t, x, y) { this._text(t, x, y, 'fill="' + this._paint(this.fillStyle) + '"'); },
    strokeText: function (t, x, y) { this._text(t, x, y, 'fill="none" stroke="' + this._paint(this.strokeStyle) + '" stroke-width="' + f2(this.lineWidth) + '" stroke-linejoin="round"'); },
    drawImage: function () {},
    createLinearGradient: function (x0, y0, x1, y1) { return grad('linearGradient', 'x1="' + f2(x0) + '" y1="' + f2(y0) + '" x2="' + f2(x1) + '" y2="' + f2(y1) + '"'); },
    createRadialGradient: function (x0, y0, r0, x1, y1, r1) { return grad('radialGradient', 'fx="' + f2(x0) + '" fy="' + f2(y0) + '" cx="' + f2(x1) + '" cy="' + f2(y1) + '" r="' + f2(r1) + '"'); }
  };
  function grad(tag, attrs) {
    var stops = [];
    return { addColorStop: function (o, c) { stops.push('<stop offset="' + f2(o) + '" stop-color="' + esc(c) + '"/>'); }, _svg: function (id, m) { return '<' + tag + ' id="' + id + '" gradientUnits="userSpaceOnUse" ' + attrs + ' gradientTransform="matrix(' + m.map(f2).join(' ') + ')">' + stops.join('') + '</' + tag + '>'; } };
  }
  function partsSvg(m, pal, defs) {
    var col = function (r) { return FK.roleColor(r, pal); }, out = '';
    var parts = typeof m.parts === 'function' ? m.parts(pal) : m.parts;
    parts.forEach(function (q) {
      var tr = q.tr ? ' transform="translate(' + (q.tr[0] || 0) + ' ' + (q.tr[1] || 0) + ')' + (q.tr[2] ? ' rotate(' + q.tr[2] + ')' : '') + (q.tr[3] != null ? ' scale(' + q.tr[3] + ' ' + (q.tr[4] == null ? q.tr[3] : q.tr[4]) + ')' : '') + '"' : '', op = q.o != null ? ' opacity="' + q.o + '"' : '';
      if (q.t) { out += '<text' + tr + ' x="0" y="0" font-size="' + (q.fs || 14) + '" font-weight="700" font-family="' + esc((FK.FONTS[q.font] || FK.FONTS.serif).f) + '" text-anchor="middle" dominant-baseline="central" fill="' + col(q.f) + '"' + op + '>' + esc(q.t) + '</text>'; return; }
      var fill = 'none';
      if (q.f) {
        fill = col(q.f);
        if (q.g) { var id = 'm' + defs.length, bb = q.bb || [-50, -50, 50, 50]; defs.push(q.g === 'r' ? '<radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + (bb[0] + bb[2]) / 2 + '" cy="' + (bb[1] + bb[3]) / 2 + '" fx="' + f2(bb[0] + (bb[2] - bb[0]) * 0.36) + '" fy="' + f2(bb[1] + (bb[3] - bb[1]) * 0.3) + '" r="' + f2(Math.max(bb[2] - bb[0], bb[3] - bb[1]) * 0.62) + '"><stop offset="0" stop-color="' + FK.color.shift(fill, 0.2) + '"/><stop offset="1" stop-color="' + FK.color.shift(fill, -0.12) + '"/></radialGradient>' : '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="0" y1="' + bb[1] + '" x2="0" y2="' + bb[3] + '"><stop offset="0" stop-color="' + FK.color.shift(fill, 0.14) + '"/><stop offset="1" stop-color="' + FK.color.shift(fill, -0.14) + '"/></linearGradient>'); fill = 'url(#' + id + ')'; }
      }
      out += '<path d="' + esc(q.d) + '"' + tr + ' fill="' + fill + '"' + (q.eo ? ' fill-rule="evenodd"' : '') + (q.s ? ' stroke="' + col(q.s) + '" stroke-width="' + (q.w || 2) + '" stroke-linecap="round" stroke-linejoin="round"' : '') + op + '/>';
    });
    return out;
  }
  EXP.svg = function (cfgIn, opt) {
    var c = FK.normalize(cfgIn), ol = FK.outline(c.shape), R = c.shape.R, w = c.shape.w, defs = [], body = [], P2 = window.Path2D;
    // 讓素材裡 new Path2D('M…') 的路徑也能被錄下來
    window.Path2D = function (d) { var p = new P2(d); p._d = typeof d === 'string' ? d : ''; return p; };
    try {
      var assets = {};
      return Promise.all(c.decos.filter(function (d) { return d.asset; }).map(function (d) { return FK.assetData(d.asset).then(function (u) { if (u) assets[d.asset] = u; }); })).then(function () {
        return (opt.withAvatar && opt.avatar ? toDataUrl(opt.avatar) : Promise.resolve(null)).then(function (av) {
          window.Path2D = function (d) { var p = new P2(d); p._d = typeof d === 'string' ? d : ''; return p; };
          try { return build(av); } finally { window.Path2D = P2; }
        });
      });
    } finally { window.Path2D = P2; }
    function build(av) {
      var col = function (r) { return FK.roleColor(r, c.pal); }, L = c.layers;
      defs.push('<filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + f2(4 + c.glow.size * 18) + '"/></filter>');
      defs.push('<clipPath id="out"><path d="' + ol.d + '"/></clipPath>');
      defs.push('<clipPath id="avc"><path d="' + (ol.inner ? ol.di : ol.d) + '"/></clipPath>');
      var bandMask = ol.inner ? '<path d="' + ol.d + ol.di + '" fill-rule="evenodd" fill="#fff"/>' : '<path d="' + ol.d + '" fill="none" stroke="#fff" stroke-width="' + w * 2 + '" clip-path="url(#out)"/>';
      defs.push('<mask id="band" maskUnits="userSpaceOnUse" x="-256" y="-256" width="512" height="512">' + bandMask + '</mask>');
      if (L.glow && c.glow.str > 0.01) body.push('<path d="' + ol.d + '" fill="none" stroke="' + col(c.glow.col) + '" stroke-width="' + f2(w * 0.9) + '" filter="url(#glow)" opacity="' + f2(c.glow.str) + '"/>');
      function decos(layer) {
        c.decos.forEach(function (dc) {
          if (dc.layer !== layer || dc.hide) return;
          var unit = R * 0.0062, m = dc.m ? FK.MOT[dc.m] : null, an = m && m.an ? m.an : [0, 0], s = unit * dc.s;
          var g = '<g transform="translate(' + f2(dc.x * R) + ' ' + f2(dc.y * R) + ') rotate(' + f2(dc.r) + ') scale(' + f2((dc.flip ? -1 : 1) * s) + ' ' + f2(s) + ') translate(' + (-an[0]) + ' ' + (-an[1]) + ')"' + (dc.op < 1 ? ' opacity="' + dc.op + '"' : '') + (dc.mask === 'inside' ? '' : '') + '>';
          if (m) g += partsSvg(m, dc.col || c.pal, defs);
          else if (assets[dc.asset]) g += '<image href="' + assets[dc.asset] + '" x="-50" y="-50" width="100" height="100" preserveAspectRatio="xMidYMid meet"/>';
          body.push(g + '</g>');
        });
      }
      if (L.back) decos('back');
      if (L.avatar && av) body.push('<image href="' + av + '" x="' + f2(-R * c.av.z + c.av.x * R) + '" y="' + f2(-R * c.av.z + c.av.y * R) + '" width="' + f2(R * 2 * c.av.z) + '" height="' + f2(R * 2 * c.av.z) + '" preserveAspectRatio="xMidYMid slice" clip-path="url(#avc)"/>');
      if (L.frame) {
        var rb = new Rec(defs); rb.fillStyle = bandFillRec(rb); var band = '<g mask="url(#band)"><rect x="-256" y="-256" width="512" height="512" fill="' + rb._paint(rb.fillStyle) + '"/>';
        if (c.pat.id !== 'none' && FK.PAT[c.pat.id]) { var rp = new Rec(defs); FK.PAT[c.pat.id].draw(rp, { R: R, w: w, ol: ol }, col(c.pat.col), c.pat.scale); band += '<g opacity="' + f2(c.pat.op) + '">' + rp.out.join('') + '</g>'; }
        defs.push('<linearGradient id="gloss" x1="0" y1="-1" x2="0.4" y2="0.6"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient>');
        band += '<rect x="-' + R + '" y="-' + R + '" width="' + R * 2 + '" height="' + R * 2 + '" fill="url(#gloss)"/></g>';
        body.push(band);
      }
      if (L.orn) c.orn.forEach(function (on, i) {
        var O = FK.ORN[on.id]; if (!O) return; var ro = new Rec(defs);
        O.draw(ro, { R: R, w: w, ol: ol, pal: c.pal, k: 1 }, on, col);
        if (ro.maskOut.length) { var mid = 'om' + i; defs.push('<mask id="' + mid + '" maskUnits="userSpaceOnUse" x="-256" y="-256" width="512" height="512"><rect x="-256" y="-256" width="512" height="512" fill="#fff"/>' + ro.maskOut.join('').replace(/fill="[^"]*"/g, 'fill="#000"').replace(/stroke="[^"]*"/g, 'stroke="#000"') + '</mask>'); body.push('<g mask="url(#' + mid + ')">' + ro.out.join('') + '</g>'); }
        else body.push('<g>' + ro.out.join('') + '</g>');
      });
      if (L.front) decos('front');
      if (L.text && c.text.on && c.text.v) { var rt = new Rec(defs); FK.drawText(rt, c); body.push('<g>' + rt.out.join('') + '</g>'); }
      var size = opt.size || 512;
      var svg = '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="-256 -256 512 512" width="' + size + '" height="' + size + '">\n<!-- WARMTH 頭像框：' + esc(c.name) + '（向量版：材質光影簡化成漸層） -->\n<metadata>' + esc(confText(c)) + '</metadata>\n<defs>' + defs.join('') + '</defs>\n' + body.join('\n') + '\n</svg>';
      return new Blob([svg], { type: 'image/svg+xml' });
      function bandFillRec(rec) {
        var p = c.pal, ang = p.ang * Math.PI / 180;
        if (p.grad === 'solid') return p.a;
        if (p.grad === 'radial') { var g = rec.createRadialGradient(0, 0, R - w, 0, 0, R + 2); g.addColorStop(0, p.c); g.addColorStop(0.5, p.a); g.addColorStop(1, p.b); return g; }
        var vx = Math.cos(ang) * R, vy = Math.sin(ang) * R, g2 = rec.createLinearGradient(-vx, -vy, vx, vy);
        if (p.grad === 'irid') ['#FFD1E8', p.a, '#C9F2FF', p.b, '#E6D4FF', p.c].forEach(function (s, i, l) { g2.addColorStop(i / (l.length - 1), s); });
        else { g2.addColorStop(0, p.a); g2.addColorStop(0.5, p.b); g2.addColorStop(1, p.c); }
        return g2;
      }
    }
  };
  function toDataUrl(src) {
    if (typeof src !== 'string') return Promise.resolve(null);
    if (/^data:/.test(src)) return Promise.resolve(src);
    return FK.loadImage(src).then(function (im) { if (!im) return null; var c = mk(512, 512), x = c.getContext('2d'), s = Math.min(im.naturalWidth || im.width, im.naturalHeight || im.height); x.drawImage(im, ((im.naturalWidth || im.width) - s) / 2, ((im.naturalHeight || im.height) - s) / 2, s, s, 0, 0, 512, 512); try { return c.toDataURL('image/png'); } catch (e) { return null; } });
  }

  FK.FORMATS = [
    { id: 'png', n: 'PNG', d: '透明背景，內含設定，可以再匯入編輯', anim: false, ext: 'png' },
    { id: 'webp', n: 'WebP', d: '比 PNG 小，透明背景', anim: false, ext: 'webp' },
    { id: 'svg', n: 'SVG 向量', d: '形狀、裝飾、框飾與文字都是向量；材質光影簡化成漸層', anim: false, ext: 'svg' },
    { id: 'apng', n: 'APNG 動圖', d: '完整透明度，畫質最好', anim: true, ext: 'png' },
    { id: 'gif', n: 'GIF 動圖', d: '到處都能用；透明邊緣會比較硬，顏色最多 255 色', anim: true, ext: 'gif' },
    { id: 'webpa', n: '動態 WebP', d: '檔案小、透明度完整', anim: true, ext: 'webp' },
    { id: 'json', n: '設定檔 JSON', d: '所有圖層與動畫參數，含匯入的素材', anim: false, ext: 'json' }
  ];
  // opt：{ fmt, size, withAvatar, avatar, fps, L, onProgress }
  FK.exportFrame = function (cfg, opt) {
    var f = EXP[opt.fmt]; if (!f) return Promise.reject(new Error('不支援的格式'));
    var name = (FK.normalize(cfg).name || 'frame').replace(/[\\/:*?"<>|]/g, '_') + (opt.fmt === 'json' ? '' : '_' + opt.size), F = FK.FORMATS.filter(function (x) { return x.id === opt.fmt; })[0];
    return f(cfg, opt).then(function (blob) { return { blob: blob, name: name + (opt.fmt === 'json' ? '.frame.json' : '.' + F.ext) }; });
  };
  FK.estimate = function (cfg, opt) {
    var F = FK.FORMATS.filter(function (x) { return x.id === opt.fmt; })[0] || {}, n = F.anim ? Math.round((opt.L || FK.normalize(cfg).anim.L) * (opt.fps || 20)) : 1, px = opt.size * opt.size;
    var per = opt.fmt === 'gif' ? px * 0.35 : opt.fmt === 'apng' ? px * 0.9 : opt.fmt === 'webpa' ? px * 0.25 : opt.fmt === 'svg' || opt.fmt === 'json' ? 20000 : px * 0.8;
    return { frames: n, bytes: Math.round(per * n) };
  };
})();

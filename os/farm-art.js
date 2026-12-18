/* 小小田園 PIXEL FARM · 像素美術（window.FarmArt）
 *
 * 這個遊戲沒有圖片檔：所有圖塊、物件、作物、圖示、人物、特效都在這裡用程式一格一格畫到 <canvas> 上。
 * 風格：精緻 32-bit 日系像素。一組有限色盤、每種材質 3–4 階明暗、帶色的深色描邊（不用純黑）、光從左上來。
 * 不用漸層、不用模糊、不用抗鋸齒；只有整數像素。草叢、石子的位置用固定種子的亂數排，所以每次畫出來都一樣。
 *
 * 檔案順序：色盤 → 畫布工具 → 圖塊 → 物件 → 作物 → 圖示 → 人物（分層） → 特效 → 對外介面。
 * 資料（有哪些作物、物品、外觀）在 os/farm-data.js；這裡每一個 id 都要有圖，tools/farm-test/art.test.js 會檢查。
 */
(function (root) {
  'use strict';

  var T = 32;

  /* ───────────── 色盤 ───────────── */
  var PALETTE = {
    ink: '#2b2233', inkBrown: '#4a2c2a', void: '#17131f',
    // 草、葉
    g0: '#2c5746', g1: '#3f7a4c', g2: '#5f9e52', g3: '#86b85c', g4: '#b4d873', g5: '#dcee9c',
    // 秋天的草
    ol1: '#6f7040', ol2: '#8f8f48', ol3: '#aeab58', ol4: '#d0c870',
    // 泥土
    e0: '#4b3230', e1: '#6e4a3a', e2: '#93684a', e3: '#b88a5e', e4: '#d9b57f',
    // 沙
    sd1: '#c2a06e', sd2: '#dfc48c', sd3: '#f1e0ae',
    // 石頭
    r0: '#48445a', r1: '#6c697c', r2: '#9694a0', r3: '#bfbdc0', r4: '#e2e0d8',
    // 水
    w0: '#2c4a7c', w1: '#3d70a6', w2: '#5a9cc8', w3: '#8ccadc', w4: '#d0f0ee',
    // 雪（陰影偏藍紫）
    n1: '#8f9fd0', n2: '#bccbe8', n3: '#e3ecf5', n4: '#fbfdff',
    // 木頭
    wd0: '#3e2a2c', wd1: '#5e3f33', wd2: '#86593c', wd3: '#b07d4b', wd4: '#d6a868',
    // 紅、橘
    rd0: '#7a2f3d', rd1: '#b5443f', rd2: '#dd6a4c', rd3: '#f29a6d',
    // 粉
    pk0: '#9a4a72', pk1: '#cc6f8e', pk2: '#eea0b4', pk3: '#fad0d6',
    // 黃
    y1: '#c98a2e', y2: '#edb93f', y3: '#f9e07a', cream: '#fff3cf',
    // 紫
    pu0: '#3d2f5c', pu1: '#5b4580', pu2: '#8a69b0', pu3: '#b99ad6',
    // 藍、青
    b1: '#3b4f8f', b2: '#5c7fd0', b3: '#93b4ec', tl1: '#2f7d78', tl2: '#4fa79b'
  };

  /* 顏色在內部用 32 位元整數（記憶體順序 RGBA），直接寫進 ImageData */
  var hexCache = {};
  function hex(h, a) {
    var k = a == null ? h : h + a;
    var v = hexCache[k];
    if (v !== undefined) return v;
    var s = h.charAt(0) === '#' ? h.slice(1) : h;
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    var n = parseInt(s, 16);
    if (isNaN(n)) n = 0xff00ff;
    v = rgba((n >> 16) & 255, (n >> 8) & 255, n & 255, a == null ? 255 : a);
    hexCache[k] = v;
    return v;
  }
  function rgba(r, g, b, a) { return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0; }
  function alphaOf(c) { return c >>> 24; }
  function withA(c, a) { return ((c & 0xffffff) | (a << 24)) >>> 0; }
  var P = {};
  Object.keys(PALETTE).forEach(function (k) { P[k] = hex(PALETTE[k]); });
  var MAGENTA = hex('#ff00ff');

  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), h = 0, s = 0, l = (mx + mn) / 2, d = mx - mn;
    if (d > 0) {
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (mx === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    return [h, s, l];
  }
  function hsl2rgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }
  function hueToward(h, target, amt) {
    var d = ((target - h + 540) % 360) - 180;
    return h + d * amt;
  }
  /* 調明暗：amt < 0 變暗（色相往藍紫偏、飽和高一點），amt > 0 變亮（色相往暖黃偏） */
  var shadeCache = {};
  function shade(c, amt) {
    var k = c + ':' + amt, v = shadeCache[k];
    if (v !== undefined) return v;
    var hs = rgb2hsl(c & 255, (c >> 8) & 255, (c >> 16) & 255), h = hs[0], s = hs[1], l = hs[2];
    if (amt < 0) { h = hueToward(h, 265, Math.min(0.5, -amt * 0.55)); s = Math.min(1, s * (1 + -amt * 0.18) + (s > 0.04 ? -amt * 0.05 : 0)); l = l * (1 + amt); }
    else { h = hueToward(h, 48, Math.min(0.4, amt * 0.5)); s = s * (1 - amt * 0.25); l = l + (1 - l) * amt; }
    var o = hsl2rgb(h, Math.max(0, Math.min(1, s)), Math.max(0, Math.min(1, l)));
    v = rgba(o[0], o[1], o[2], c >>> 24);
    shadeCache[k] = v;
    return v;
  }
  /* 由一個主色生成四階色階：[深影, 影, 主色, 亮]；.o＝描邊色 */
  function ramp(c) {
    if (typeof c === 'string') c = hex(c);
    var r = [shade(c, -0.42), shade(c, -0.2), c, shade(c, 0.32)];
    r.o = outlineOf(c);
    return r;
  }
  /* 描邊色：先變暗，再往墨色靠一點（淺色才不會變成很鮮豔的中間色） */
  var outCache = {};
  function outlineOf(c) {
    var v = outCache[c];
    if (v === undefined) v = outCache[c] = mix(rgba((c & 255) * 0.5, ((c >> 8) & 255) * 0.46, ((c >> 16) & 255) * 0.5, 255), P.ink, 0.42);
    return v;
  }
  function R4(a, b, c, d, o) { var r = [a, b, c, d]; r.o = o == null ? shade(a, -0.35) : o; return r; }
  function mix(c1, c2, t) {
    var r = (c1 & 255) + ((c2 & 255) - (c1 & 255)) * t, g = ((c1 >> 8) & 255) + (((c2 >> 8) & 255) - ((c1 >> 8) & 255)) * t, b = ((c1 >> 16) & 255) + (((c2 >> 16) & 255) - ((c1 >> 16) & 255)) * t;
    return rgba(Math.round(r), Math.round(g), Math.round(b), 255);
  }

  /* 固定種子亂數（mulberry32） */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ───────────── 畫布工具：像素緩衝區 ───────────── */
  function Buf(w, h) { this.w = w; this.h = h; this.d = new Uint32Array(w * h); }
  Buf.prototype.px = function (x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; };
  Buf.prototype.get = function (x, y) { return (x >= 0 && y >= 0 && x < this.w && y < this.h) ? this.d[y * this.w + x] : 0; };
  Buf.prototype.rect = function (x, y, w, h, c) {
    x |= 0; y |= 0; w |= 0; h |= 0;
    var x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(this.w, x + w), y1 = Math.min(this.h, y + h), i, j;
    for (j = y0; j < y1; j++) for (i = x0; i < x1; i++) this.d[j * this.w + i] = c;
  };
  /* 一橫列，x0..x1 都包含 */
  Buf.prototype.row = function (y, x0, x1, c) { this.rect(x0, y, x1 - x0 + 1, 1, c); };
  Buf.prototype.col = function (x, y0, y1, c) { this.rect(x, y0, 1, y1 - y0 + 1, c); };
  Buf.prototype.line = function (x0, y0, x1, y1, c, th) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    th = th || 1;
    var dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx - dy, e2, o = (th - 1) >> 1;
    for (;;) {
      if (th === 1) this.px(x0, y0, c); else this.rect(x0 - o, y0 - o, th, th, c);
      if (x0 === x1 && y0 === y1) break;
      e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x0 += sx; }
      if (e2 < dx) { err += dx; y0 += sy; }
    }
  };
  /* 實心橢圓：中心 (cx,cy)、半徑 (rx,ry)，座標是連續的（像素中心在 +0.5） */
  Buf.prototype.ell = function (cx, cy, rx, ry, c) {
    var x, y, nx, ny;
    for (y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      nx = (x + 0.5 - cx) / rx; ny = (y + 0.5 - cy) / ry;
      if (nx * nx + ny * ny <= 1) this.px(x, y, c);
    }
  };
  /* 有明暗的球／橢圓：光從左上。rp＝色階（深→亮）。opt.flat 讓暗面少一點，opt.spec 加一顆高光 */
  Buf.prototype.ball = function (cx, cy, rx, ry, rp, opt) {
    opt = opt || {};
    var x, y, nx, ny, v, r2, i, n = rp.length;
    for (y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      nx = (x + 0.5 - cx) / rx; ny = (y + 0.5 - cy) / ry; r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;
      v = -(nx * 0.6 + ny * 0.8) + (opt.bias || 0);
      if (n === 4) i = v > 0.5 && r2 < 0.82 ? 3 : v > -0.12 ? 2 : v > -0.62 ? 1 : 0;
      else if (n === 3) i = v > 0.35 ? 2 : v > -0.4 ? 1 : 0;
      else i = v > -0.1 ? 1 : 0;
      if (opt.dither && ((x + y) & 1)) { var v2 = v + 0.14; var j = n === 4 ? (v2 > 0.5 && r2 < 0.82 ? 3 : v2 > -0.12 ? 2 : v2 > -0.62 ? 1 : 0) : i; i = j; }
      this.px(x, y, rp[i]);
    }
    if (opt.spec) { this.px(Math.round(cx - rx * 0.45), Math.round(cy - ry * 0.5), opt.spec); }
  };
  /* 多邊形填色（掃描線），pts＝[x0,y0,x1,y1,...] */
  Buf.prototype.poly = function (pts, c) {
    var n = pts.length / 2, y, i, j, minY = 1e9, maxY = -1e9, xs, k, a, b;
    for (i = 0; i < n; i++) { minY = Math.min(minY, pts[i * 2 + 1]); maxY = Math.max(maxY, pts[i * 2 + 1]); }
    for (y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      xs = [];
      for (i = 0, j = n - 1; i < n; j = i++) {
        var yi = pts[i * 2 + 1], yj = pts[j * 2 + 1], xi = pts[i * 2], xj = pts[j * 2], yy = y + 0.5;
        if ((yi <= yy && yj > yy) || (yj <= yy && yi > yy)) xs.push(xi + (yy - yi) / (yj - yi) * (xj - xi));
      }
      xs.sort(function (p, q) { return p - q; });
      for (k = 0; k + 1 < xs.length; k += 2) { a = Math.round(xs[k]); b = Math.round(xs[k + 1]) - 1; if (b >= a) this.row(y, a, b, c); }
    }
  };
  /* 把另一塊緩衝區貼上來（半透明會混色） */
  Buf.prototype.blit = function (src, dx, dy, flip) {
    var x, y, c, a, tx, ty, o, ia;
    dx |= 0; dy |= 0;
    for (y = 0; y < src.h; y++) {
      ty = y + dy; if (ty < 0 || ty >= this.h) continue;
      for (x = 0; x < src.w; x++) {
        c = src.d[y * src.w + (flip ? src.w - 1 - x : x)]; a = c >>> 24;
        if (!a) continue;
        tx = x + dx; if (tx < 0 || tx >= this.w) continue;
        if (a === 255) { this.d[ty * this.w + tx] = c; continue; }
        o = this.d[ty * this.w + tx];
        if (!(o >>> 24)) { this.d[ty * this.w + tx] = c; continue; }
        ia = 255 - a;
        this.d[ty * this.w + tx] = rgba(((c & 255) * a + (o & 255) * ia) / 255 | 0, (((c >> 8) & 255) * a + ((o >> 8) & 255) * ia) / 255 | 0, (((c >> 16) & 255) * a + ((o >> 16) & 255) * ia) / 255 | 0, Math.max(a, o >>> 24));
      }
    }
  };
  /* 在一個像素上疊半透明色 */
  Buf.prototype.tint = function (x, y, c) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    var o = this.d[y * this.w + x], a = c >>> 24, ia = 255 - a;
    if (!(o >>> 24)) { this.d[y * this.w + x] = c; return; }
    this.d[y * this.w + x] = rgba(((c & 255) * a + (o & 255) * ia) / 255 | 0, (((c >> 8) & 255) * a + ((o >> 8) & 255) * ia) / 255 | 0, (((c >> 16) & 255) * a + ((o >> 16) & 255) * ia) / 255 | 0, Math.max(a, o >>> 24));
  };
  /* 描邊：透明而且上下左右有不透明像素的地方填 c；c 省略＝用鄰居顏色變暗（帶色描邊） */
  Buf.prototype.outline = function (c, amt) {
    var w = this.w, h = this.h, d = this.d, out = new Uint32Array(d), x, y, n, i;
    amt = amt == null ? -0.55 : amt;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x;
      if (d[i] >>> 24) continue;
      n = 0;
      if (y + 1 < h && (d[i + w] >>> 24) === 255) n = d[i + w];
      else if (x > 0 && (d[i - 1] >>> 24) === 255) n = d[i - 1];
      else if (x + 1 < w && (d[i + 1] >>> 24) === 255) n = d[i + 1];
      else if (y > 0 && (d[i - w] >>> 24) === 255) n = d[i - w];
      if (n) out[i] = c == null ? outlineOf(n) : c;
    }
    this.d = out;
    return this;
  };
  /* 用字串畫小圖：rows＝每列一個字串，map＝字元→顏色，其他字元透明 */
  Buf.prototype.stamp = function (x, y, rows, map, flip) {
    var i, j, r, c;
    for (j = 0; j < rows.length; j++) { r = rows[j]; for (i = 0; i < r.length; i++) { c = map[r.charAt(flip ? r.length - 1 - i : i)]; if (c !== undefined) this.px(x + i, y + j, c); } }
  };
  /* 對每個不透明像素套函式（回傳新顏色） */
  Buf.prototype.map = function (fn) {
    var x, y, i, c;
    for (y = 0; y < this.h; y++) for (x = 0; x < this.w; x++) { i = y * this.w + x; c = this.d[i]; if (c >>> 24) this.d[i] = fn(c, x, y); }
    return this;
  };
  Buf.prototype.clone = function () { var b = new Buf(this.w, this.h); b.d.set(this.d); return b; };
  Buf.prototype.flipped = function () { var b = new Buf(this.w, this.h); b.blit(this, 0, 0, true); return b; };
  Buf.prototype.empty = function () { for (var i = 0; i < this.d.length; i++) if (this.d[i] >>> 24) return false; return true; };
  Buf.prototype.toCanvas = function () {
    var cv = root.document.createElement('canvas');
    cv.width = this.w; cv.height = this.h;
    var ctx = cv.getContext('2d'), im = ctx.createImageData(this.w, this.h);
    new Uint32Array(im.data.buffer).set(this.d);
    ctx.putImageData(im, 0, 0);
    return cv;
  };

  var warned = {};
  function placeholder(w, h, key) {
    if (!warned[key]) { warned[key] = 1; if (root.console) root.console.warn('[FarmArt] 沒有這張圖：' + key); }
    var b = new Buf(w, h), x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) b.px(x, y, ((x >> 2) + (y >> 2)) & 1 ? MAGENTA : P.ink);
    return b;
  }

  /* 四季的顏色：草、樹葉、櫻花樹、松樹、灌木 */
  var SEASONS = {
    spring: { id: 'spring', seed: 11, snow: false,
      grass: R4(P.g1, P.g2, P.g3, P.g4), leaf: R4(P.g1, P.g2, P.g3, P.g4, P.g0), sakura: R4(P.pk0, P.pk1, P.pk2, P.pk3, hex('#6e3558')),
      pine: R4(P.g0, P.g1, P.g2, P.g3, hex('#1f3d38')), bush: R4(P.g1, P.g2, P.g3, P.g4, P.g0) },
    summer: { id: 'summer', seed: 23, snow: false,
      grass: R4(P.g0, P.g1, P.g2, P.g3), leaf: R4(P.g0, P.g1, P.g2, P.g3, hex('#1f3d38')), sakura: R4(P.g0, P.g1, P.g2, P.g4, hex('#1f3d38')),
      pine: R4(hex('#234a40'), P.g0, P.g1, P.g2, hex('#1a3232')), bush: R4(P.g0, P.g1, P.g2, P.g3, hex('#1f3d38')) },
    fall: { id: 'fall', seed: 37, snow: false,
      grass: R4(P.ol1, P.ol2, P.ol3, P.ol4), leaf: R4(P.rd0, P.rd1, P.rd2, P.y2, hex('#54222f')), sakura: R4(hex('#8a4a2e'), P.y1, P.y2, P.y3, hex('#5e3324')),
      pine: R4(P.g0, P.g1, P.g2, P.g3, hex('#1f3d38')), bush: R4(P.ol1, P.y1, P.rd2, P.y2, hex('#5a3a2a')) },
    winter: { id: 'winter', seed: 53, snow: true,
      grass: R4(P.n1, P.n2, P.n3, P.n4), leaf: null, sakura: null,
      pine: R4(hex('#234a40'), P.g0, P.g1, P.g2, hex('#1a3232')), bush: R4(hex('#234a40'), P.g0, P.g1, P.g2, hex('#1a3232')) }
  };
  var SNOW = R4(P.n1, P.n2, P.n3, P.n4, hex('#6f7db3'));
  var WOOD = R4(P.wd1, P.wd2, P.wd3, P.wd4, P.wd0);
  var STONE = R4(P.r0, P.r1, P.r2, P.r3, hex('#34304a'));
  var STONE_L = R4(P.r1, P.r2, P.r3, P.r4, P.r0);
  function seasonOf(s) { return SEASONS[s] || SEASONS.spring; }

  /* ───────────── 圖塊 ───────────── */
  function wpx(b, x, y, c) { b.px(((x % T) + T) % T, ((y % T) + T) % T, c); }
  /* 在 32×32 裡排 n 個點，彼此至少隔 gap（會繞回邊界，所以圖塊自己就無縫） */
  function scatter(r, n, gap) {
    var pts = [], tries = 0, i, x, y, ok, dx, dy;
    while (pts.length < n && tries++ < 400) {
      x = (r() * T) | 0; y = (r() * T) | 0; ok = true;
      for (i = 0; i < pts.length; i++) {
        dx = Math.abs(pts[i][0] - x); dy = Math.abs(pts[i][1] - y);
        dx = Math.min(dx, T - dx); dy = Math.min(dy, T - dy);
        if (dx * dx + dy * dy < gap * gap) { ok = false; break; }
      }
      if (ok) pts.push([x, y]);
    }
    return pts;
  }
  // 草叢的幾種筆畫：[dx, dy, 色階]
  var TUFTS = [
    [[0, 0, 3], [2, 0, 3], [1, 1, 3], [1, 2, 1]],
    [[0, 1, 3], [1, 0, 3], [3, 1, 3], [1, 2, 1], [2, 2, 1]],
    [[0, 0, 3], [0, 1, 3], [2, 1, 3], [1, 2, 1]],
    [[1, 0, 3], [0, 1, 1], [2, 1, 1]],
    [[0, 0, 1], [1, 1, 1], [3, 0, 1]],
    [[0, 0, 1], [1, 0, 1]]
  ];
  function tuft(b, x, y, g, k) { var t = TUFTS[k % TUFTS.length], i; for (i = 0; i < t.length; i++) wpx(b, x + t[i][0], y + t[i][1], g[t[i][2]]); }

  function grassTile(b, S, v) {
    var g = S.grass, r = rng(S.seed * 97 + v * 13 + 5), pts, i, x, y;
    b.rect(0, 0, T, T, g[2]);
    if (S.snow) return snowTile(b, v, r);
    pts = scatter(r, [7, 11, 8, 9][v], 6);
    for (i = 0; i < pts.length; i++) tuft(b, pts[i][0], pts[i][1], g, (i + v) % (v === 1 ? 3 : 6));
    if (v === 0) return;
    pts = scatter(rng(S.seed * 31 + v), v === 1 ? 2 : S.id === 'summer' ? 2 : 3, 11);
    for (i = 0; i < pts.length; i++) {
      x = pts[i][0]; y = pts[i][1];
      if (S.id === 'spring') {
        // 小花：白或粉的四瓣
        var pc = (i + v) % 2 ? P.pk3 : P.n4, pd = (i + v) % 2 ? P.pk2 : P.n2;
        if (v === 1) { wpx(b, x, y, pc); wpx(b, x, y + 1, g[1]); continue; }
        wpx(b, x + 1, y, pc); wpx(b, x, y + 1, pc); wpx(b, x + 2, y + 1, pd); wpx(b, x + 1, y + 2, pd); wpx(b, x + 1, y + 1, P.y2); wpx(b, x + 1, y + 3, g[0]);
      } else if (S.id === 'summer') {
        // 三葉草
        if (v === 1) { wpx(b, x, y, g[3]); wpx(b, x + 1, y, g[3]); wpx(b, x, y + 1, g[0]); continue; }
        wpx(b, x, y, g[3]); wpx(b, x + 2, y, P.g4); wpx(b, x + 1, y + 1, g[1]); wpx(b, x, y + 2, P.g4); wpx(b, x + 2, y + 2, g[3]);
        if (v === 3 && i === 0) { wpx(b, x + 5, y + 3, P.n4); wpx(b, x + 5, y + 4, g[0]); }
      } else {
        // 落葉
        var lc = [P.rd2, P.y2, P.rd1, P.y1][(i + v) % 4], ld = [P.rd1, P.y1, P.rd0, P.e2][(i + v) % 4];
        if (v === 1) { wpx(b, x, y, lc); wpx(b, x + 1, y, ld); continue; }
        wpx(b, x, y, lc); wpx(b, x + 1, y, lc); wpx(b, x + 1, y + 1, lc); wpx(b, x + 2, y + 1, ld); wpx(b, x, y + 1, ld); wpx(b, x + 3, y + 2, g[0]);
      }
    }
  }
  function snowTile(b, v, r) {
    var pts = scatter(r, [5, 7, 5, 6][v], 7), i, x, y, n;
    // 雪面上淡淡的藍影（短橫線）和亮點
    for (i = 0; i < pts.length; i++) {
      x = pts[i][0]; y = pts[i][1]; n = 3 + (i % 3);
      for (var k = 0; k < n; k++) wpx(b, x + k, y, P.n2);
      wpx(b, x + 1, y + 1, P.n2); if (n > 3) wpx(b, x + 2, y + 1, P.n2);
      wpx(b, x + n, y - 1, P.n4); wpx(b, x + n - 1, y - 1, P.n4);
    }
    pts = scatter(rng(900 + v), v < 2 ? 0 : v === 2 ? 1 : 2, 12);
    for (i = 0; i < pts.length; i++) {
      // 從雪裡冒出來的枯草
      x = pts[i][0]; y = pts[i][1];
      wpx(b, x, y, P.ol2); wpx(b, x + 2, y, P.ol3); wpx(b, x + 1, y + 1, P.ol1); wpx(b, x + 1, y + 2, P.ol1);
      wpx(b, x, y + 3, P.n1); wpx(b, x + 1, y + 3, P.n1); wpx(b, x + 2, y + 3, P.n2);
      if (v === 3) wpx(b, x + 3, y + 1, P.ol2);
    }
  }
  function dirtTile(b, S, v) {
    var r = rng(301 + v), pts, i, x, y;
    // 冬天的泥土結霜，顏色冷一點
    var e2 = S.snow ? mix(P.e2, P.n1, 0.3) : P.e2, e3 = S.snow ? mix(P.e3, P.n2, 0.32) : P.e3, e4 = S.snow ? mix(P.e4, P.n3, 0.4) : P.e4;
    b.rect(0, 0, T, T, e3);
    pts = scatter(r, 9 + v * 2, 6);
    for (i = 0; i < pts.length; i++) {
      x = pts[i][0]; y = pts[i][1];
      if (i % 3 === 0) { wpx(b, x, y, e4); wpx(b, x + 1, y, e4); wpx(b, x, y + 1, e2); wpx(b, x + 1, y + 1, e2); }
      else if (i % 3 === 1) { wpx(b, x, y, e2); wpx(b, x + 1, y, e2); wpx(b, x + 2, y + 1, e2); }
      else { wpx(b, x, y, e4); wpx(b, x + 1, y + 1, e2); }
    }
    if (S.snow) { pts = scatter(rng(77 + v), 4, 9); for (i = 0; i < pts.length; i++) { x = pts[i][0]; y = pts[i][1]; wpx(b, x, y, P.n3); wpx(b, x + 1, y, P.n4); wpx(b, x + 2, y, P.n3); wpx(b, x + 1, y + 1, P.n2); } }
  }
  function sandTile(b, S, v) {
    var r = rng(401 + v), pts = scatter(r, 8, 7), i, x, y;
    b.rect(0, 0, T, T, P.sd2);
    for (i = 0; i < pts.length; i++) {
      x = pts[i][0]; y = pts[i][1];
      if (i % 2) { wpx(b, x, y, P.sd1); wpx(b, x + 1, y, P.sd1); wpx(b, x + 2, y, P.sd1); wpx(b, x + 3, y - 1, P.sd1); wpx(b, x + 1, y - 1, P.sd3); wpx(b, x + 2, y - 1, P.sd3); }
      else { wpx(b, x, y, P.sd3); wpx(b, x + 1, y + 1, P.sd1); }
    }
    if (v === 1) { b.stamp(20, 9, ['.ww.', 'wpsw', '.ss.'], { w: P.n4, p: P.pk3, s: P.sd1 }); b.px(8, 22, P.r3); b.px(9, 22, P.r2); b.px(8, 23, P.sd1); b.px(9, 23, P.sd1); }
  }
  function floorTile(b) {
    var j, joints = [10, 26, 4, 20], y0, r = rng(5);
    for (j = 0; j < 4; j++) {
      y0 = j * 8;
      b.rect(0, y0, T, 8, P.wd3);
      b.row(y0, 0, 31, P.wd4);
      b.row(y0 + 7, 0, 31, P.wd2);
      b.col(joints[j], y0 + 1, y0 + 6, P.wd2);
      b.col(joints[j] + 1, y0 + 1, y0 + 6, P.wd4);
      // 木紋
      var gx = (joints[j] + 6 + ((r() * 6) | 0)) % 28;
      b.row(y0 + 3, gx, gx + 4, P.wd2); b.row(y0 + 4, gx + 2, gx + 7, hex('#a3703f'));
      gx = (gx + 15) % 26; b.row(y0 + 5, gx, gx + 3, hex('#a3703f'));
      b.px((joints[j] + 3) % 32, y0 + 2, P.wd1);
    }
  }
  function tatamiTile(b) {
    var x, y, base = hex('#cfc47a'), dk = hex('#b3aa62'), lt = hex('#e2d98f');
    b.rect(0, 0, T, T, base);
    for (y = 0; y < 28; y++) for (x = 0; x < T; x++) {
      if (x % 4 === 3) b.px(x, y, dk);
      else if (x % 4 === 0 && (y + (x >> 2)) % 6 === 0) b.px(x, y, lt);
    }
    // 疊緣（布邊）
    b.rect(0, 28, T, 4, P.g0); b.row(28, 0, 31, P.g1); b.row(31, 0, 31, hex('#1f3d38'));
    for (x = 2; x < T; x += 8) { b.px(x, 29, P.y1); b.px(x + 1, 30, P.y1); b.px(x + 4, 30, P.g1); }
  }
  function wallTile(b) {
    var x;
    b.rect(0, 0, T, 17, P.cream);
    b.rect(0, 0, T, 2, P.sd2); b.row(2, 0, 31, P.sd3);
    for (x = 3; x < T; x += 11) { b.px(x, 7 + (x % 5), P.sd3); b.px(x + 5, 11 - (x % 3), P.sd3); }
    b.rect(0, 17, T, 2, P.wd2); b.row(17, 0, 31, P.wd4);
    b.rect(0, 19, T, 10, P.wd3);
    for (x = 0; x < T; x += 8) { b.col(x, 19, 28, P.wd2); b.col(x + 1, 19, 28, P.wd4); b.px(x + 4, 22, P.wd2); b.px(x + 5, 25, P.wd2); }
    b.rect(0, 29, T, 3, P.wd1); b.row(29, 0, 31, P.wd2); b.row(31, 0, 31, P.wd0);
  }
  function wallTopTile(b) {
    b.rect(0, 0, T, T, hex('#2e2430'));
    b.rect(0, 28, T, 4, P.wd0); b.row(28, 0, 31, P.wd1);
    for (var x = 5; x < T; x += 13) { b.px(x, 9 + (x % 7), P.wd0); b.px(x + 1, 9 + (x % 7), P.wd0); b.px(x + 6, 20 - (x % 4), P.wd0); }
  }
  // 水波：[x, y, 相位]
  var WAVES = [[3, 4, 0], [19, 2, 2], [11, 10, 1], [26, 13, 3], [4, 18, 2], [17, 21, 0], [27, 26, 1], [9, 28, 3]];
  function waterTile(b, f, sea, S) {
    var base = sea ? P.w1 : P.w2, lt = sea ? P.w2 : P.w3, dk = sea ? P.w0 : P.w1, sp = sea ? P.w3 : P.w4, i, wv, ph, len, x, y, k;
    b.rect(0, 0, T, T, base);
    for (i = 0; i < WAVES.length; i++) {
      wv = WAVES[i]; ph = (f + wv[2]) % 4; len = [5, 8, 6, 3][ph]; x = wv[0] + [0, 1, 2, 3][ph]; y = wv[1];
      for (k = 0; k < len; k++) wpx(b, x + k, y + (k === 0 || k === len - 1 ? 1 : 0), lt);
      for (k = 1; k < len - 1; k++) wpx(b, x + k + 1, y + 2, dk);
      if (ph === 1) { wpx(b, x + 2, y, sp); wpx(b, x + 3, y, sp); }
      if (sea && ph === 2) { wpx(b, x + 1, y, sp); }
    }
    if (sea) for (i = 0; i < 4; i++) { x = [14, 30, 6, 22][i]; y = [6, 17, 14, 30][i]; if ((f + i) % 4 < 2) { wpx(b, x, y, dk); wpx(b, x + 1, y, dk); wpx(b, x + 2, y, dk); } }
    if (S.snow && !sea) for (i = 0; i < 3; i++) { x = [7, 22, 14][i]; y = [8, 16, 25][i]; if ((f + i) % 4 === 0) { wpx(b, x, y, P.n4); } }
  }
  // 岩壁：一層一層的岩層（橫的層理線）和層與層之間的直裂紋 [x, 第幾層]
  var CLIFF_STRATA = [4, 12, 20, 27];
  var CLIFF_CRACKS = [[5, 0], [17, 0], [27, 0], [10, 1], [22, 1], [2, 2], [14, 2], [25, 2], [8, 3], [19, 3], [30, 3]];
  function cliffTile(b, S) {
    var i, c, x, y, y0, y1, s;
    b.rect(0, 0, T, T, P.r2);
    for (s = 0; s < CLIFF_STRATA.length; s++) {
      for (x = 0; x < T; x++) {
        y = CLIFF_STRATA[s] + WOB[(x + s * 9) % T];
        // 層理：上一層的底是暗的，下一層的頂受光
        b.px(x, y - 1, P.r1); b.px(x, y, P.r0); b.px(x, y + 1, S.snow && s > 0 && (x + s * 5) % 11 < 6 ? P.n3 : P.r4); b.px(x, y + 2, P.r3);
        if ((x + s * 3) % 7 === 0) b.px(x, y + 3, P.r3);
      }
    }
    for (i = 0; i < CLIFF_CRACKS.length; i++) {
      c = CLIFF_CRACKS[i]; x = c[0]; s = c[1];
      y0 = CLIFF_STRATA[s] + WOB[(x + s * 9) % T] + 1; y1 = (s + 1 < CLIFF_STRATA.length ? CLIFF_STRATA[s + 1] + WOB[(x + (s + 1) * 9) % T] : T + 4) - 1;
      for (y = y0; y <= y1; y++) { var xx = x + (y - y0 > 3 ? 1 : 0); wpx(b, xx, y, y - y0 < 1 ? P.r1 : P.r0); if (y > y0 + 1) wpx(b, xx - 1, y, P.r1); if (y > y0 && y < y1) wpx(b, xx + 1, y, P.r3); }
    }
    // 幾處小凹痕
    b.px(12, 8, P.r1); b.px(13, 8, P.r1); b.px(23, 16, P.r1); b.px(6, 24, P.r1); b.px(7, 24, P.r1); b.px(29, 9, P.r3); b.px(16, 24, P.r3); b.px(3, 16, P.r3);
    // 最上面一道受光的稜線
    b.rect(0, 0, T, 3, P.r3); b.row(0, 0, 31, S.snow ? P.n4 : P.r4); b.row(1, 0, 31, S.snow ? P.n3 : P.r4);
    if (!S.snow) { b.px(5, 2, S.grass[1]); b.px(6, 2, S.grass[2]); b.px(6, 3, S.grass[1]); b.px(20, 2, S.grass[1]); b.px(21, 3, S.grass[1]); b.px(27, 2, S.grass[2]); b.px(13, 1, S.grass[2]); }
    else for (x = 2; x < T; x += 7) { b.px(x, 2, P.n3); b.px(x + 1, 2, P.n2); b.px(x + 1, 3, P.n3); }
  }
  function cliffTopTile(b, S) {
    var r = rng(611), pts = scatter(r, 7, 7), i, x, y;
    b.rect(0, 0, T, T, P.r3);
    for (i = 0; i < pts.length; i++) {
      x = pts[i][0]; y = pts[i][1];
      if (i % 3 === 0) { wpx(b, x, y, P.r2); wpx(b, x + 1, y + 1, P.r2); wpx(b, x + 2, y + 1, P.r2); wpx(b, x + 3, y + 2, P.r1); wpx(b, x + 1, y, P.r4); }
      else if (i % 3 === 1) { wpx(b, x, y, P.r4); wpx(b, x + 1, y, P.r4); wpx(b, x, y + 1, P.r2); wpx(b, x + 1, y + 1, P.r2); }
      else if (S.snow) { wpx(b, x, y, P.n4); wpx(b, x + 1, y, P.n3); wpx(b, x + 2, y, P.n4); wpx(b, x + 1, y + 1, P.n2); }
      else { wpx(b, x, y, S.grass[2]); wpx(b, x + 2, y, S.grass[2]); wpx(b, x + 1, y + 1, S.grass[1]); }
    }
  }
  function bridgeTile(b, vert) {
    var i, o, bb = new Buf(T, T);
    // 先畫成「左右走」的橋（木板直的、欄杆在上下），直橋再轉 90 度
    bb.rect(0, 0, T, T, P.w2);
    bb.row(1, 0, 31, P.w1); bb.row(30, 0, 31, P.w1); bb.row(31, 0, 31, P.w1);
    bb.rect(0, 5, T, 22, P.wd3);
    for (i = 0; i < T; i += 8) { bb.col(i, 5, 26, P.wd1); bb.col(i + 1, 5, 26, P.wd4); bb.px(i + 4, 9 + (i % 5), P.wd2); bb.px(i + 5, 19 - (i % 3), P.wd2); bb.px(i + 3, 14, P.wd2); }
    bb.row(6, 0, 31, P.wd2);
    // 欄杆
    bb.rect(0, 2, T, 4, P.wd2); bb.row(2, 0, 31, P.wd4); bb.row(5, 0, 31, P.wd0);
    bb.rect(0, 26, T, 4, P.wd2); bb.row(26, 0, 31, P.wd4); bb.row(29, 0, 31, P.wd0);
    for (i = 3; i < T; i += 16) { bb.rect(i, 1, 4, 5, P.wd1); bb.row(1, i, i + 3, P.wd3); bb.rect(i, 25, 4, 5, P.wd1); bb.row(25, i, i + 3, P.wd3); }
    if (!vert) { b.blit(bb, 0, 0); return; }
    for (i = 0; i < T; i++) for (o = 0; o < T; o++) b.px(o, i, bb.get(i, o));
    // 直橋的光還是從左上來：左欄杆亮、右欄杆暗
    b.col(2, 0, 31, P.wd4); b.col(5, 0, 31, P.wd0); b.col(26, 0, 31, P.wd4); b.col(29, 0, 31, P.wd0);
  }

  /* 邊緣的小起伏（沿著邊的位置 → 往內多 0/±1 像素），頭尾是 0 才能接到隔壁 */
  var WOB = [0, 0, 0, 1, 1, 1, 1, 0, 0, 0, -1, -1, -1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, -1, -1, 0, 0, 1, 1, 1, 0, 0];
  /* 離「有標記的邊」多遠（像素）；mask：N=1 E=2 S=4 W=8。兩邊都有標記的角落會變圓 */
  function edgeDist(mask, x, y, wob) {
    var d = 99, dn, de, ds, dw, w = wob ? 1 : 0;
    dn = (mask & 1) ? y - w * WOB[x] : 99;
    de = (mask & 2) ? (T - 1 - x) - w * WOB[y] : 99;
    ds = (mask & 4) ? (T - 1 - y) - w * WOB[(x + 11) % T] : 99;
    dw = (mask & 8) ? x - w * WOB[(y + 7) % T] : 99;
    d = Math.min(dn, de, ds, dw);
    return d;
  }
  // 鋪石：一列一列的石塊 [列高起點, [每塊寬…], 位移]
  var COBBLE = [[0, [9, 7, 10, 6], 0], [8, [8, 10, 6, 8], -4], [16, [7, 9, 8, 8], 2], [24, [10, 6, 9, 7], -3]];
  var cobbleBuf = null;
  function cobble() {
    if (cobbleBuf) return cobbleBuf;
    var b = new Buf(T, T), i, k, x, w, y, rowDef, n = 0, st;
    b.rect(0, 0, T, T, P.r1);
    for (i = 0; i < COBBLE.length; i++) {
      rowDef = COBBLE[i]; y = rowDef[0]; x = rowDef[2];
      for (k = 0; k < rowDef[1].length; k++) {
        w = rowDef[1][k]; st = n++ % 5;
        var base = st === 1 ? hex('#aeacb4') : st === 3 ? hex('#c9c3bd') : P.r3, xx, yy;
        for (yy = 0; yy < 7; yy++) for (xx = 0; xx < w - 1; xx++) {
          if ((xx === 0 || xx === w - 2) && (yy === 0 || yy === 6)) continue;   // 圓角
          var c = base;
          if (yy === 0 || (xx === 0 && yy < 5)) c = P.r4;
          else if (yy === 6 || xx === w - 2) c = P.r2;
          wpx(b, x + xx, y + yy, c);
        }
        if (st === 2) { wpx(b, x + 2, y + 3, P.r2); wpx(b, x + 3, y + 4, P.r2); }
        if (st === 4) wpx(b, x + w - 4, y + 2, P.r4);
        x += w;
      }
    }
    cobbleBuf = b;
    return b;
  }
  function pathTile(b, S, mask, grassBuf) {
    var x, y, d, cb = cobble(), open = (~mask) & 15, g = S.grass;
    b.blit(grassBuf, 0, 0);
    for (y = 0; y < T; y++) for (x = 0; x < T; x++) {
      d = edgeDist(open, x, y, true);
      // 外角修圓
      var cx = (open & 8) && x < 8 ? 7 - x : (open & 2) && x > 23 ? x - 24 : -1, cy = (open & 1) && y < 8 ? 7 - y : (open & 4) && y > 23 ? y - 24 : -1;
      if (cx >= 0 && cy >= 0 && cx + cy >= 7) d = Math.min(d, 10 - (cx + cy) - 1);
      if (d < 3) continue;
      if (d === 3) { b.px(x, y, S.snow ? P.n1 : g[0]); continue; }
      b.px(x, y, cb.get(x, y));
    }
    if (S.snow) { var pts = scatter(rng(41 + mask), 5, 8), i; for (i = 0; i < pts.length; i++) { x = pts[i][0]; y = pts[i][1]; if (edgeDist(open, x, y, false) > 6 && edgeDist(open, x + 3, y, false) > 6) { b.px(x, y, P.n3); b.px(x + 1, y, P.n4); b.px(x + 2, y, P.n4); b.px(x + 1, y + 1, P.n2); b.px(x + 2, y + 1, P.n3); } } }
  }
  /* 水邊的岸：畫在水的圖塊上，mask＝哪幾邊是陸地 */
  function bankTile(b, S, mask, sand) {
    var x, y, dn, de, ds, dw, c, g = S.grass, top = sand ? [P.sd3, P.sd2, P.sd1] : [g[3], g[2], g[1]], earth = sand ? [P.sd1, hex('#a5855c')] : [P.e2, P.e1], sh = hex('#2c4a7c', 150), sh2 = hex('#2c4a7c', 80);
    if (!mask) return;
    for (y = 0; y < T; y++) for (x = 0; x < T; x++) {
      dn = (mask & 1) ? y - WOB[x] : 99;
      de = (mask & 2) ? (T - 1 - x) - WOB[y] : 99;
      ds = (mask & 4) ? (T - 1 - y) - WOB[(x + 11) % T] : 99;
      dw = (mask & 8) ? x - WOB[(y + 7) % T] : 99;
      c = 0;
      // 北岸看得到土壁，所以比較厚；其他三邊只有一道草緣
      if (dn < 2) c = top[dn < 1 ? 1 : 2];
      else if (dw < 3) c = top[dw < 1 ? 1 : dw < 2 ? 0 : 2];
      else if (de < 3) c = top[de < 1 ? 1 : de < 2 ? 1 : 2];
      else if (ds < 3) c = top[ds < 1 ? 1 : ds < 2 ? 0 : 2];
      else if (dn < 5) c = earth[dn < 4 ? 0 : 1];
      else if (dn < 7) c = dn < 6 ? sh : sh2;
      else if (dw < 4 || de < 4) c = earth[1];
      else if (dw < 5) c = sh2;
      else if (ds < 4) c = sand ? earth[0] : g[0];
      else if ((ds === 4 && x % 6 < 3) || (de === 4 && y % 7 < 3) || (dw === 5 && y % 6 < 2)) c = hex('#d0f0ee', 120);
      if (c) b.px(x, y, c);
    }
    // 北岸土壁上的小石子
    if (mask & 1) for (x = 5; x < T - 3; x += 9) { if ((mask & 8) && x < 5) continue; b.px(x, 3 - WOB[x] + WOB[x], sand ? P.sd3 : P.e3); }
  }
  /* 泥土邊長進來的草 */
  function dirtEdgeTile(b, S, mask) {
    var x, y, d, g = S.grass;
    if (!mask) return;
    for (y = 0; y < T; y++) for (x = 0; x < T; x++) {
      d = edgeDist(mask, x, y, true);
      // 草尖：每隔幾格伸長一點
      var jag = ((x * 7 + y * 13) % 5 === 0) ? 2 : ((x * 3 + y * 5) % 4 === 0) ? 1 : 0;
      if (d < 2) b.px(x, y, g[2]);
      else if (d < 3 + jag) b.px(x, y, d === 2 ? g[2] : g[1]);
      else if (d === 3 + jag && jag === 0 && ((x + y) % 3 === 0)) b.px(x, y, S.snow ? P.n1 : P.e2);
    }
  }
  var SOIL_DRY = [P.e0, hex('#5f4036'), hex('#7b5440'), P.e2, P.e3];
  var SOIL_WET = [hex('#2a2030'), hex('#3d2c3a'), hex('#523a44'), hex('#6c5058'), hex('#8e7a86')];
  /* 耕過的田：mask＝哪幾邊也是田（田埂會接起來） */
  function soilTile(b, mask, wet) {
    var x, y, d, c, s = wet ? SOIL_WET : SOIL_DRY, open = (~mask) & 15, r = rng(wet ? 71 : 70), clod = {}, i, pts = scatter(r, 9, 5);
    for (i = 0; i < pts.length; i++) clod[pts[i][0] + ',' + pts[i][1]] = 1 + (i % 2);
    for (y = 0; y < T; y++) for (x = 0; x < T; x++) {
      d = edgeDist(open, x, y, false);
      var cx = (open & 8) && x < 4 ? 3 - x : (open & 2) && x > 27 ? x - 28 : -1, cy = (open & 1) && y < 4 ? 3 - y : (open & 4) && y > 27 ? y - 28 : -1;
      if (cx >= 0 && cy >= 0 && cx + cy >= 5) continue;
      if (cx >= 0 && cy >= 0 && cx + cy === 4) d = 1;
      if (d < 1) continue;
      if (d === 1) { b.px(x, y, s[0]); continue; }
      if (d === 2) {
        // 田埂：上、左受光，下、右背光
        var lit = ((open & 1) && y <= 3) || ((open & 8) && x <= 3);
        b.px(x, y, lit ? s[3] : s[1]); continue;
      }
      // 壟溝：每 8 像素一道
      var m = y % 8;
      c = m === 1 ? s[3] : m === 2 || m === 3 ? s[2] : m === 0 || m === 4 ? s[2] : m === 5 ? s[1] : m === 6 ? s[0] : s[1];
      if (m === 1 && (x * 5 + y) % 7 === 0) c = wet ? s[4] : s[4];
      if (m === 0 && (x + y * 3) % 6 < 2) c = s[3];
      if (clod[x + ',' + y] === 1) c = s[1];
      else if (clod[x + ',' + y] === 2 && m !== 6) c = s[3];
      b.px(x, y, c);
    }
    if (wet) {
      // 水光
      var gl = [[6, 10], [21, 4], [13, 20], [25, 26], [8, 27], [17, 12]];
      for (i = 0; i < gl.length; i++) { x = gl[i][0]; y = gl[i][1]; if (b.get(x, y) && edgeDist(open, x, y, false) > 3) { b.px(x, y, hex('#9aa6cc')); b.px(x + 1, y, hex('#7f86ad')); } }
    }
  }
  function cursorTile(b, bad) {
    var c = bad ? P.rd2 : P.cream, s = bad ? P.rd0 : P.inkBrown, i, q;
    var corners = [[0, 0, 1, 1], [31, 0, -1, 1], [0, 31, 1, -1], [31, 31, -1, -1]];
    for (q = 0; q < 4; q++) {
      var x0 = corners[q][0], y0 = corners[q][1], sx = corners[q][2], sy = corners[q][3];
      for (i = 0; i < 10; i++) { b.px(x0 + sx * i, y0, s); b.px(x0, y0 + sy * i, s); b.px(x0 + sx * i, y0 + sy * 3, s); b.px(x0 + sx * 3, y0 + sy * i, s); }
      b.px(x0 + sx * 9, y0 + sy, s); b.px(x0 + sx * 9, y0 + sy * 2, s); b.px(x0 + sx, y0 + sy * 9, s); b.px(x0 + sx * 2, y0 + sy * 9, s);
      for (i = 1; i < 9; i++) { b.px(x0 + sx * i, y0 + sy, c); b.px(x0 + sx * i, y0 + sy * 2, c); b.px(x0 + sx, y0 + sy * i, c); b.px(x0 + sx * 2, y0 + sy * i, c); }
    }
  }

  var tilesetCache = {};
  function buildTileset(season) {
    var S = seasonOf(season), keys = [], bufs = [], i, cols = 16;
    function add(key, fn) { var b = new Buf(T, T); fn(b); keys.push(key); bufs.push(b); return b; }
    var g0;
    for (i = 0; i < 4; i++) (function (v) { var b = add('grass.' + v, function (b) { grassTile(b, S, v); }); if (!v) g0 = b; })(i);
    add('dirt.0', function (b) { dirtTile(b, S, 0); }); add('dirt.1', function (b) { dirtTile(b, S, 1); });
    add('sand.0', function (b) { sandTile(b, S, 0); }); add('sand.1', function (b) { sandTile(b, S, 1); });
    add('floor.0', floorTile); add('tatami.0', tatamiTile);
    add('void.0', function (b) { b.rect(0, 0, T, T, P.void); });
    add('wall.0', wallTile); add('wall.top', wallTopTile);
    for (i = 0; i < 4; i++) (function (f) { add('water.' + f, function (b) { waterTile(b, f, false, S); }); })(i);
    for (i = 0; i < 4; i++) (function (f) { add('sea.' + f, function (b) { waterTile(b, f, true, S); }); })(i);
    add('cliff.0', function (b) { cliffTile(b, S); }); add('cliff.top', function (b) { cliffTopTile(b, S); });
    add('bridge.h', function (b) { bridgeTile(b, false); }); add('bridge.v', function (b) { bridgeTile(b, true); });
    add('cursor', function (b) { cursorTile(b, false); }); add('cursor.bad', function (b) { cursorTile(b, true); });
    for (i = 0; i < 16; i++) (function (m) {
      add('path.' + m, function (b) { pathTile(b, S, m, g0); });
    })(i);
    for (i = 0; i < 16; i++) (function (m) { add('bank.' + m, function (b) { bankTile(b, S, m, false); }); })(i);
    for (i = 0; i < 16; i++) (function (m) { add('sandbank.' + m, function (b) { bankTile(b, S, m, true); }); })(i);
    for (i = 0; i < 16; i++) (function (m) { add('dirtedge.' + m, function (b) { dirtEdgeTile(b, S, m); }); })(i);
    for (i = 0; i < 16; i++) (function (m) { add('soil.' + m, function (b) { soilTile(b, m, false); }); })(i);
    for (i = 0; i < 16; i++) (function (m) { add('soilwet.' + m, function (b) { soilTile(b, m, true); }); })(i);
    var rows = Math.ceil(keys.length / cols), atlas = new Buf(cols * T, rows * T), index = {};
    for (i = 0; i < keys.length; i++) { atlas.blit(bufs[i], (i % cols) * T, ((i / cols) | 0) * T); index[keys[i]] = i; }
    return { canvas: atlas.toCanvas(), cols: cols, index: index };
  }
  function tileset(season) {
    var s = seasonOf(season).id;
    return tilesetCache[s] || (tilesetCache[s] = buildTileset(s));
  }

  /* ───────────── 物件 ───────────── */
  function spr(w, h, draw, ax, ay) { var b = new Buf(w, h); draw(b); return { buf: b, ax: ax || 0, ay: ay == null ? h : ay }; }
  /* 一片葉子：從 (x0,y0) 長到 (x1,y1)，最寬 wd；受光那側亮 */
  function leaf(b, x0, y0, x1, y1, wd, rp) {
    var dx = x1 - x0, dy = y1 - y0, L = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / L, ny = dx / L, n = Math.ceil(L * 2), i, t, hw, k, x, y, lit;
    for (i = 0; i <= n; i++) {
      t = i / n; hw = wd * Math.sin(Math.PI * Math.pow(t, 0.75)); x = x0 + dx * t; y = y0 + dy * t;
      for (k = -hw; k <= hw; k += 0.5) {
        lit = -(nx * k * 0.6 + ny * k * 0.8);
        b.px(Math.round(x + nx * k), Math.round(y + ny * k), lit > hw * 0.35 ? rp[3] : lit > -hw * 0.3 ? rp[2] : rp[1]);
      }
    }
  }
  /* 一團葉叢：lvl 0＝在暗處、1＝一般、2＝受光 */
  function clump(b, cx, cy, rx, ry, rp, lvl) {
    var r = lvl === 0 ? [rp.o, rp[0], rp[1], rp[2]] : lvl === 2 ? [rp[1], rp[2], rp[3], rp[3]] : rp;
    b.ball(cx, cy, rx, ry, r);
  }
  /* 葉叢上的葉片筆觸：亮處加亮弧、暗處加暗弧 */
  function leafMarks(b, rp, seed, n, x0, y0, x1, y1) {
    var r = rng(seed), i, x, y, c, idx, all = [rp.o, rp[0], rp[1], rp[2], rp[3]];
    for (i = 0; i < n; i++) {
      x = (x0 + r() * (x1 - x0)) | 0; y = (y0 + r() * (y1 - y0)) | 0;
      c = b.get(x, y); idx = all.indexOf(c);
      if (idx < 1 || b.get(x - 2, y) !== c || b.get(x + 3, y + 1) !== c || b.get(x, y - 2) !== c || b.get(x + 1, y + 3) !== c) continue;
      if (i % 2 && idx < 4) { b.px(x, y + 1, all[idx + 1]); b.px(x + 1, y, all[idx + 1]); b.px(x + 2, y, all[idx + 1]); b.px(x + 3, y + 1, all[idx + 1]); }
      else { b.px(x, y, all[idx - 1]); b.px(x + 1, y + 1, all[idx - 1]); b.px(x + 2, y + 1, all[idx - 1]); if (idx > 1) b.px(x + 3, y, all[idx - 1]); }
    }
  }
  var BARK = R4(P.wd0, P.wd1, P.wd2, P.wd3, hex('#2a1c22'));
  function trunk(b, cx, top, bot, hw, bark) {
    var y, w, t;
    for (y = top; y <= bot; y++) {
      t = (y - top) / (bot - top); w = hw + (t > 0.8 ? Math.round((t - 0.8) * 5 * 4) : 0) + (t < 0.15 ? 1 : 0);
      b.row(y, cx - w, cx + w - 1, bark[1]);
      b.row(y, cx - w, cx - w + 1, bark[2]); b.px(cx - w + 2, y, y % 5 === 0 ? bark[1] : bark[2]);
      b.row(y, cx + w - 3, cx + w - 1, bark[0]);
      if (y % 7 === 3) b.px(cx - 1, y, bark[0]); if (y % 9 === 5) { b.px(cx + 1, y, bark[0]); b.px(cx + 1, y + 1, bark[0]); }
      if (y % 6 === 1) b.px(cx - w + 1, y, bark[3]);
    }
  }
  /* 光禿禿的樹枝（冬天），snow＝枝上積雪 */
  function branches(b, x, y, ang, len, th, depth, bark, r) {
    var x1 = x + Math.cos(ang) * len, y1 = y + Math.sin(ang) * len;
    b.line(x, y, x1, y1, bark[th > 2 ? 1 : 0], th);
    if (th > 2) b.line(x - 1, y, x1 - 1, y1, bark[2], 1);
    if (depth <= 0) return;
    var spread = 0.45 + r() * 0.25;
    branches(b, x1, y1, ang - spread, len * 0.72, Math.max(1, th - 1), depth - 1, bark, r);
    branches(b, x1, y1, ang + spread * (0.8 + r() * 0.4), len * 0.7, Math.max(1, th - 1), depth - 1, bark, r);
    if (depth > 1 && r() < 0.7) branches(b, x + (x1 - x) * 0.5, y + (y1 - y) * 0.5, ang + (r() < 0.5 ? -1 : 1) * 0.9, len * 0.5, 1, depth - 2, bark, r);
  }
  function snowOnTop(b, x0, y0, x1, y1, every) {
    var x, y, c;
    for (x = x0; x <= x1; x++) for (y = y0; y <= y1; y++) {
      c = b.get(x, y);
      if (!(c >>> 24)) continue;
      if (c !== P.n3 && c !== P.n4 && c !== P.n2 && !(b.get(x, y - 1) >>> 24) && ((x * 7 + (y >> 2) * 3) % every) < every - 2) { b.px(x, y - 1, P.n4); b.px(x, y, P.n3); if ((x + y) % 3 === 0) b.px(x, y - 2, P.n4); }
      break;
    }
  }
  var TREE_CLUMPS = [[48, 60, 40, 34, 0], [24, 70, 20, 18, 0], [72, 70, 21, 18, 0], [50, 82, 28, 15, 0], [66, 50, 24, 22, 1], [30, 50, 24, 22, 1], [48, 34, 24, 20, 1], [36, 66, 18, 14, 1], [60, 72, 18, 12, 1], [40, 44, 18, 14, 2], [26, 60, 11, 9, 2], [56, 30, 12, 9, 2], [58, 58, 12, 9, 2]];
  var SAKURA_CLUMPS = [[48, 58, 44, 28, 0], [20, 66, 18, 15, 0], [76, 66, 18, 15, 0], [48, 76, 30, 12, 0], [68, 46, 24, 19, 1], [28, 46, 24, 19, 1], [48, 34, 24, 17, 1], [34, 64, 19, 12, 1], [64, 68, 18, 11, 1], [38, 42, 18, 12, 2], [20, 58, 11, 8, 2], [60, 32, 12, 8, 2], [62, 56, 12, 8, 2], [80, 58, 8, 6, 1]];
  function treeSprite(S, kind) {
    var rp = kind === 'sakura' ? S.sakura : S.leaf, clumps = kind === 'sakura' ? SAKURA_CLUMPS : TREE_CLUMPS, bark = kind === 'sakura' ? R4(hex('#33222e'), hex('#523640'), hex('#7a5252'), hex('#a57a6c'), hex('#241824')) : BARK;
    return spr(96, 128, function (b) {
      var i, c, r = rng(kind === 'sakura' ? 808 : 707);
      trunk(b, 48, 78, 123, kind === 'sakura' ? 5 : 6, bark);
      if (!rp) {
        // 冬天：枯枝和積雪
        branches(b, 48, 80, -Math.PI / 2 - 0.5, 22, 4, 3, bark, r);
        branches(b, 48, 80, -Math.PI / 2 + 0.45, 24, 4, 3, bark, r);
        branches(b, 48, 78, -Math.PI / 2, 26, 3, 3, bark, r);
        b.outline(bark.o);
        snowOnTop(b, 0, 0, 95, 100, 7);
        b.row(124, 40, 56, P.n3); b.row(123, 42, 53, P.n4); b.row(125, 42, 54, P.n2);
        return;
      }
      // 樹幹分岔露出一點
      b.line(44, 84, 36, 74, bark[1], 3); b.line(52, 84, 60, 74, bark[0], 3);
      for (i = 0; i < clumps.length; i++) { c = clumps[i]; clump(b, c[0], c[1], c[2], c[3], rp, c[4]); }
      leafMarks(b, rp, kind === 'sakura' ? 21 : 9, 520, 6, 12, 90, 96);
      if (kind === 'sakura' && S.id === 'spring') { for (i = 0; i < 26; i++) { var x = (10 + r() * 76) | 0, y = (18 + r() * 70) | 0; if (b.get(x, y) === rp[2] || b.get(x, y) === rp[3]) { b.px(x, y, P.n4); b.px(x + 1, y, P.pk3); } } }
      if (kind !== 'sakura' && S.id === 'fall') { for (i = 0; i < 30; i++) { var x2 = (10 + r() * 76) | 0, y2 = (18 + r() * 70) | 0; if (b.get(x2, y2) === rp[2]) { b.px(x2, y2, P.y2); b.px(x2 + 1, y2 + 1, P.y1); } } }
      b.outline(null, -0.5);
      // 樹根旁的草
      var g = S.grass;
      b.px(38, 123, g[1]); b.px(39, 122, g[3]); b.px(40, 124, g[1]); b.px(57, 123, g[1]); b.px(56, 124, g[3]); b.px(58, 124, g[1]);
    }, 32);
  }
  function pineSprite(S) {
    var rp = S.pine;
    return spr(64, 112, function (b) {
      var tiers = [[10, 40, 15], [26, 60, 20], [44, 80, 25], [62, 98, 29]], i, t, x, y, hw, cx = 32, bot;
      trunk(b, 32, 92, 107, 4, BARK);
      for (i = tiers.length - 1; i >= 0; i--) {
        t = tiers[i];
        for (x = cx - t[2]; x <= cx + t[2]; x++) {
          bot = t[1] - [0, 1, 3, 1, 0, 2][((x - cx) + 60) % 6] - Math.round(Math.abs(x - cx) / t[2] * 3);
          for (y = t[0]; y <= bot; y++) {
            hw = (y - t[0]) / (t[1] - t[0]) * t[2] + 2;
            if (Math.abs(x - cx + 0.5) > hw) continue;
            var c = x < cx - hw * 0.25 ? rp[2] : x < cx + hw * 0.3 ? rp[1] : rp[0];
            if (y > bot - 2) c = x < cx ? rp[1] : rp.o;
            if (x < cx - hw * 0.45 && ((x + y * 2) % 7 === 0)) c = rp[3];
            if (x > cx - hw * 0.2 && ((x * 3 + y * 2) % 9 === 0)) c = x < cx + hw * 0.3 ? rp[0] : rp.o;
            if (i < 3 && y < t[0] + 5 + (tiers[i][0] > 12 ? 0 : -5) && y >= tiers[i][0] && i > 0 && y < tiers[i - 1][1] - 6) c = rp[0];
            b.px(x, y, c);
          }
        }
      }
      b.px(31, 8, rp[2]); b.px(32, 8, rp[1]); b.px(31, 9, rp[2]); b.px(32, 9, rp[1]);
      b.outline(rp.o);
      if (S.snow) {
        // 每一層上緣積雪
        for (i = 0; i < tiers.length; i++) { t = tiers[i]; for (x = cx - t[2] * 0.7; x <= cx + t[2] * 0.55; x++) { x |= 0; y = Math.round(t[0] + Math.abs(x - cx + 0.5) / t[2] * (t[1] - t[0]) * 0.92) - 1; var d = 2 + ((x * 5) % 3); b.rect(x, y, 1, d, P.n3); b.px(x, y, P.n4); if (x > cx + 2) b.px(x, y + d - 1, P.n2); if (x % 4 === 0) b.px(x, y + d, P.n2); } }
        b.rect(30, 7, 4, 3, P.n4); b.row(106, 26, 38, P.n3); b.row(107, 27, 37, P.n2);
      }
    }, 16);
  }
  function rockSprite(S, big) {
    if (big) return spr(64, 60, function (b) {
      b.poly([6, 54, 3, 38, 8, 22, 20, 10, 36, 6, 50, 12, 60, 28, 61, 46, 56, 56, 12, 57], P.r2);
      b.poly([8, 22, 20, 10, 36, 6, 50, 12, 44, 22, 30, 26, 16, 28], P.r3);
      b.poly([50, 12, 60, 28, 61, 46, 56, 56, 46, 57, 44, 22], P.r1);
      b.poly([30, 26, 44, 22, 46, 57, 34, 57], hex('#84828f'));
      b.poly([54, 40, 61, 46, 56, 56, 48, 57], P.r0);
      b.line(20, 11, 35, 7, P.r4); b.line(9, 22, 19, 12, P.r4); b.line(16, 28, 30, 26, P.r1); b.line(16, 29, 14, 44, P.r1); b.line(30, 27, 33, 40, P.r1);
      b.px(22, 16, P.r4); b.px(23, 16, P.r4); b.px(12, 40, P.r3); b.px(13, 41, P.r3); b.px(38, 34, P.r1); b.px(39, 35, P.r1); b.px(22, 46, P.r1); b.px(23, 47, P.r1);
      b.row(56, 12, 54, P.r1);
      if (S.snow) { b.poly([10, 20, 20, 9, 36, 5, 50, 11, 46, 17, 36, 14, 28, 19, 20, 17, 14, 24], P.n3); b.line(20, 9, 36, 5, P.n4); b.line(12, 19, 20, 10, P.n4); b.line(16, 23, 20, 18, P.n2); b.line(38, 15, 46, 17, P.n2); }
      else { b.px(8, 52, S.grass[2]); b.px(9, 51, S.grass[3]); b.px(10, 53, S.grass[1]); b.px(40, 55, S.grass[2]); b.px(41, 54, S.grass[3]); b.px(26, 24, P.g1); b.px(27, 24, P.g2); b.px(28, 25, P.g1); }
      b.outline(STONE.o);
    });
    return spr(32, 28, function (b) {
      b.poly([4, 24, 3, 16, 8, 8, 16, 5, 24, 8, 28, 15, 28, 24, 22, 26, 9, 26], P.r2);
      b.poly([8, 8, 16, 5, 24, 8, 21, 13, 10, 14], P.r3);
      b.poly([24, 8, 28, 15, 28, 24, 22, 26, 21, 13], P.r1);
      b.line(9, 8, 16, 5, P.r4); b.px(12, 9, P.r4); b.line(10, 14, 21, 13, P.r1); b.px(8, 19, P.r3); b.px(15, 20, P.r1); b.px(16, 21, P.r1); b.row(25, 9, 22, P.r1); b.px(25, 22, P.r0); b.px(26, 23, P.r0);
      if (S.snow) { b.poly([8, 8, 16, 5, 24, 8, 22, 11, 16, 9, 11, 12], P.n3); b.line(9, 8, 16, 5, P.n4); b.px(20, 10, P.n2); b.px(12, 11, P.n2); }
      b.outline(STONE.o);
    });
  }
  function weedSprite(S, v) {
    return spr(32, 32, function (b) {
      var g = S.snow ? R4(P.ol1, P.ol2, P.ol3, P.ol4, hex('#4d4530')) : R4(S.grass[0], S.grass[1], shade(S.grass[2], -0.08), S.grass[3], shade(S.grass[0], -0.3));
      if (S.id === 'fall') g = R4(P.ol1, hex('#8a7a3a'), P.ol2, P.ol4, hex('#4d4530'));
      if (v === 0) { leaf(b, 16, 27, 8, 14, 2, g); leaf(b, 16, 27, 24, 12, 2, g); leaf(b, 16, 27, 15, 8, 2.2, g); leaf(b, 16, 27, 5, 22, 1.6, g); leaf(b, 16, 27, 27, 21, 1.6, g); }
      else if (v === 1) { leaf(b, 15, 27, 9, 16, 3, g); leaf(b, 17, 27, 23, 15, 3, g); leaf(b, 16, 27, 16, 12, 2.5, g); b.px(16, 10, P.y3); b.px(15, 11, P.y2); b.px(17, 11, P.y2); b.px(16, 9, P.cream); }
      else { leaf(b, 12, 27, 7, 17, 1.6, g); leaf(b, 12, 27, 14, 13, 1.8, g); leaf(b, 20, 27, 19, 15, 1.8, g); leaf(b, 20, 27, 26, 18, 1.6, g); leaf(b, 16, 27, 16, 19, 1.5, g); b.px(14, 12, P.pu3); b.px(19, 14, P.pu3); b.px(14, 11, P.pu2); }
      b.outline(g.o);
      if (S.snow) { b.row(27, 10, 22, P.n3); b.row(28, 11, 21, P.n2); b.px(15, 8 + v * 3, P.n4); }
    });
  }
  function flowerSprite(S, v) {
    var cols = { spring: [[P.pk2, P.pk3, P.y2], [P.n3, P.n4, P.y2], [P.y2, P.y3, P.rd2], [P.pu2, P.pu3, P.y3]], summer: [[P.y2, P.y3, P.wd2], [P.b2, P.b3, P.cream], [P.rd2, P.rd3, P.y3], [P.n3, P.n4, P.y2]], fall: [[P.rd1, P.rd2, P.y2], [P.y1, P.y2, P.wd1], [P.pu1, P.pu2, P.y3], [P.pk1, P.pk2, P.y3]], winter: [[P.rd1, P.rd2, P.y3], [P.n3, P.n4, P.y2], [P.b2, P.b3, P.n4], [P.pk1, P.pk2, P.cream]] }[S.id][v];
    return spr(32, 32, function (b) {
      var g = S.snow ? SEASONS.summer.grass : S.id === 'fall' ? SEASONS.summer.grass : S.grass, pos = [[[10, 16], [20, 13], [16, 21]], [[9, 19], [16, 13], [23, 18]], [[12, 14], [21, 20]], [[8, 14], [15, 19], [23, 13], [22, 22]]][v], i, x, y;
      for (i = 0; i < pos.length; i++) {
        x = pos[i][0]; y = pos[i][1];
        b.line(x, y + 2, x + (i % 2 ? 1 : -1), 27, g[1]);
        b.px(x - 2, y + 5, g[2]); b.px(x - 1, y + 6, g[2]); b.px(x + 2, y + 6, g[1]); b.px(x + 1, y + 7, g[1]);
        if (v % 2 === 0) { b.rect(x - 1, y - 2, 3, 5, cols[0]); b.rect(x - 2, y - 1, 5, 3, cols[0]); b.px(x - 1, y - 2, cols[1]); b.px(x, y - 2, cols[1]); b.px(x - 2, y - 1, cols[1]); b.px(x - 2, y, cols[1]); b.px(x - 1, y - 1, cols[1]); b.rect(x, y, 1, 1, cols[2]); b.px(x - 1, y, cols[2]); b.px(x, y - 1, cols[2]); }
        else { b.rect(x - 1, y - 2, 3, 4, cols[0]); b.px(x - 2, y - 1, cols[0]); b.px(x + 2, y - 1, cols[0]); b.px(x - 1, y - 2, cols[1]); b.px(x - 1, y - 1, cols[1]); b.px(x, y - 3, cols[1]); b.px(x, y, cols[2]); }
      }
      b.outline(null, -0.5);
      if (S.snow) { b.row(27, 7, 25, P.n3); b.row(28, 9, 23, P.n2); }
    });
  }
  function bushSprite(S) {
    var rp = S.bush;
    return spr(32, 30, function (b) {
      clump(b, 16, 18, 13, 9, rp, 0); clump(b, 10, 16, 8, 8, rp, 1); clump(b, 21, 15, 8, 8, rp, 1); clump(b, 15, 11, 8, 6, rp, 1); clump(b, 12, 12, 5, 4, rp, 2);
      leafMarks(b, rp, 33, 40, 3, 6, 28, 24);
      if (S.id === 'summer') { b.px(9, 17, P.rd2); b.px(20, 13, P.rd2); b.px(23, 20, P.rd1); b.px(14, 21, P.rd2); }
      if (S.id === 'spring') { b.px(9, 15, P.n4); b.px(20, 12, P.n4); b.px(23, 19, P.pk3); b.px(14, 20, P.n4); }
      b.outline(rp.o);
      if (S.snow) { b.ell(15, 8, 8, 3.2, P.n3); b.row(5, 11, 17, P.n4); b.row(6, 9, 15, P.n4); b.row(10, 12, 21, P.n2); b.ell(24, 12, 4, 2, P.n3); b.ell(7, 13, 3, 2, P.n3); b.px(5, 12, P.n4); b.px(22, 11, P.n4); }
    });
  }
  function stumpSprite(S) {
    return spr(32, 26, function (b) {
      b.rect(7, 10, 18, 12, BARK[1]); b.rect(7, 10, 3, 12, BARK[2]); b.rect(21, 10, 4, 12, BARK[0]);
      b.rect(5, 20, 22, 3, BARK[1]); b.rect(5, 20, 3, 3, BARK[2]); b.rect(23, 20, 4, 3, BARK[0]); b.row(23, 7, 24, BARK[0]);
      b.col(12, 13, 20, BARK[0]); b.col(17, 12, 19, BARK[0]); b.px(14, 16, BARK[2]);
      b.ell(16, 9.5, 10, 4.5, P.wd4); b.ell(16, 9.5, 7, 3, P.wd3); b.ell(16, 9.5, 4.5, 1.8, P.wd4); b.px(15, 9, P.wd2); b.px(16, 9, P.wd2);
      b.row(13, 9, 22, P.wd2);
      if (S.snow) { b.ell(15, 8.5, 8, 3.2, P.n3); b.row(6, 10, 17, P.n4); b.row(10, 12, 21, P.n2); }
      b.outline(BARK.o);
    });
  }
  function logSprite(S) {
    return spr(32, 24, function (b) {
      b.rect(5, 9, 22, 11, BARK[1]); b.row(9, 5, 26, BARK[3]); b.row(10, 5, 26, BARK[2]); b.rect(5, 17, 22, 3, BARK[0]);
      b.row(13, 9, 14, BARK[0]); b.row(15, 16, 22, BARK[0]); b.px(12, 11, BARK[2]); b.px(20, 12, BARK[2]);
      b.ell(26, 14.5, 4, 5.5, P.wd4); b.ell(26, 14.5, 2.5, 3.5, P.wd3); b.px(26, 14, P.wd2);
      b.ell(5.5, 14.5, 2.5, 5.5, BARK[0]);
      b.line(15, 8, 17, 5, BARK[1]); b.px(18, 5, S.snow ? P.n4 : P.g3);
      if (S.snow) { b.row(8, 7, 23, P.n4); b.row(9, 6, 24, P.n3); b.row(10, 9, 20, P.n2); }
      b.outline(BARK.o);
    });
  }
  /* 木箱的共用畫法 */
  function crate(b, x, y, w, h, rp) {
    b.rect(x, y, w, h, rp[2]);
    b.rect(x, y, w, 2, rp[3]); b.rect(x + w - 2, y, 2, h, rp[1]); b.rect(x, y + h - 2, w, 2, rp[1]); b.rect(x, y, 2, h, rp[3]);
    for (var i = y + 6; i < y + h - 3; i += 6) { b.row(i, x + 2, x + w - 3, rp[1]); b.row(i + 1, x + 2, x + w - 3, rp[3]); }
  }
  function binSprite(S) {
    return spr(32, 36, function (b) {
      crate(b, 3, 14, 26, 19, WOOD);
      // 掀開一點的蓋子
      b.poly([2, 14, 6, 5, 30, 5, 30, 14], P.wd3); b.poly([2, 14, 6, 5, 9, 5, 5, 14], P.wd4); b.row(5, 6, 29, P.wd4); b.row(13, 3, 29, P.wd1); b.row(9, 6, 29, P.wd2);
      b.rect(14, 12, 4, 4, P.r2); b.row(12, 14, 17, P.r4); b.px(15, 14, P.r0);
      b.rect(3, 18, 2, 12, P.wd1); b.rect(27, 18, 2, 12, P.wd0);
      b.stamp(12, 21, ['..g..', '.ggg.', 'g.g.g', '..g..', '..g..'], { g: P.cream });
      if (S.snow) { b.row(4, 7, 28, P.n4); b.row(5, 6, 29, P.n3); b.row(6, 8, 24, P.n2); }
      b.outline(WOOD.o);
    });
  }
  function chestSprite() {
    return spr(32, 30, function (b) {
      var m = R4(P.y1, P.y1, P.y2, P.y3);
      b.rect(4, 13, 24, 14, P.wd2); b.rect(4, 13, 2, 14, P.wd3); b.rect(25, 13, 3, 14, P.wd1); b.row(26, 4, 27, P.wd1);
      b.row(18, 6, 24, P.wd1); b.row(22, 6, 24, P.wd1);
      // 圓拱蓋
      b.rect(4, 6, 24, 7, P.wd3); b.row(5, 6, 25, P.wd3); b.row(4, 8, 23, P.wd4); b.row(5, 6, 12, P.wd4); b.row(6, 4, 8, P.wd4); b.rect(25, 7, 3, 6, P.wd2); b.row(12, 4, 27, P.wd1); b.row(9, 6, 24, P.wd2);
      b.rect(8, 4, 3, 23, m[2]); b.col(8, 5, 26, m[3]); b.col(10, 5, 26, m[0]); b.rect(21, 4, 3, 23, m[2]); b.col(21, 5, 26, m[3]); b.col(23, 5, 26, m[0]);
      b.rect(14, 11, 4, 5, m[2]); b.row(11, 14, 17, m[3]); b.px(15, 13, P.inkBrown); b.px(16, 13, P.inkBrown); b.px(15, 14, P.inkBrown);
      b.outline(WOOD.o);
    });
  }
  function sprinklerSprite() {
    return spr(32, 30, function (b) {
      var m = R4(P.r0, P.r1, P.r2, P.r4);
      b.ell(16, 24, 8, 3, m[1]); b.row(22, 10, 21, m[2]); b.row(21, 11, 17, m[3]);
      b.rect(14, 12, 4, 11, m[2]); b.col(14, 12, 22, m[3]); b.col(17, 12, 22, m[1]);
      b.rect(9, 9, 14, 4, P.b2); b.row(9, 10, 21, P.b3); b.row(12, 9, 22, P.b1); b.rect(7, 10, 3, 2, m[2]); b.rect(22, 10, 3, 2, m[2]); b.px(7, 10, m[3]);
      b.rect(15, 6, 2, 3, m[2]); b.px(15, 6, m[3]);
      b.outline(STONE.o);
      // 水珠
      b.px(4, 8, P.w4); b.px(5, 6, P.w3); b.px(27, 8, P.w4); b.px(26, 6, P.w3); b.px(3, 12, P.w3); b.px(28, 12, P.w3); b.px(16, 3, P.w4);
    });
  }
  function scarecrowSprite(S) {
    return spr(32, 62, function (b) {
      var st = R4(P.y1, hex('#d9a53a'), P.y2, P.y3), cl = ramp(P.rd1);
      b.rect(15, 28, 3, 31, P.wd2); b.col(15, 28, 58, P.wd3); b.col(17, 28, 58, P.wd1);
      b.rect(3, 26, 26, 3, P.wd2); b.row(26, 3, 28, P.wd3);
      // 衣服
      b.rect(8, 25, 16, 18, cl[2]); b.rect(8, 25, 3, 18, cl[3]); b.rect(20, 25, 4, 18, cl[1]); b.rect(4, 25, 5, 6, cl[2]); b.rect(23, 25, 5, 6, cl[1]); b.row(25, 4, 27, cl[3]);
      b.rect(12, 30, 3, 3, P.y2); b.px(12, 30, P.y3); b.rect(17, 36, 3, 3, P.b2); b.col(16, 26, 42, cl[1]);
      for (var x = 8; x < 24; x += 2) b.px(x, 43 + (x % 4 ? 0 : 1), cl[1]);
      // 稻草手
      b.rect(1, 25, 3, 5, st[2]); b.px(0, 26, st[1]); b.px(0, 29, st[1]); b.px(1, 30, st[1]); b.rect(28, 25, 3, 5, st[1]); b.px(31, 27, st[1]); b.px(30, 30, st[0]);
      // 頭
      b.ball(16, 17, 7.5, 7.5, R4(hex('#b09266'), P.sd1, P.sd2, P.sd3));
      b.px(13, 16, P.inkBrown); b.px(13, 17, P.inkBrown); b.px(19, 16, P.inkBrown); b.px(19, 17, P.inkBrown); b.row(20, 14, 18, P.inkBrown); b.px(13, 19, P.inkBrown); b.px(19, 19, P.inkBrown); b.px(12, 19, P.rd3); b.px(20, 19, P.rd3);
      b.rect(10, 23, 12, 2, st[2]); b.px(9, 24, st[1]); b.px(22, 24, st[1]);
      // 草帽
      b.ell(16, 11, 12, 3, st[2]); b.row(9, 6, 20, st[3]); b.row(13, 8, 26, st[0]);
      b.poly([10, 11, 12, 3, 20, 3, 22, 11], st[2]); b.rect(12, 3, 3, 7, st[3]); b.rect(19, 4, 3, 7, st[1]); b.rect(10, 8, 12, 2, P.rd1); b.row(8, 10, 14, P.rd2);
      if (S.snow) { b.row(2, 12, 19, P.n4); b.row(3, 12, 20, P.n3); b.row(8, 5, 9, P.n4); b.row(8, 22, 26, P.n3); }
      b.outline(null, -0.55);
    });
  }

  /* ── 房子、商店 ── */
  var ROOFS = {
    house: R4(hex('#39405f'), hex('#4f5a82'), hex('#6d7aa3'), hex('#97a6c6'), hex('#262a44')),
    seed: R4(hex('#6a2f33'), hex('#9a4a3c'), hex('#c06a4a'), hex('#e09a6c'), hex('#48222c')),
    tackle: R4(hex('#1f4f55'), P.tl1, P.tl2, hex('#86cdb9'), hex('#173a44'))
  };
  function windowBox(b, x, y, w, h, lit) {
    var pane = lit ? P.cream : hex('#e9cf8a'), pane2 = lit ? P.y3 : hex('#d6b36c'), i, j;
    b.rect(x - 2, y - 2, w + 4, h + 4, P.wd1); b.row(y - 2, x - 2, x + w + 1, P.wd3); b.col(x - 2, y - 2, y + h + 1, P.wd2);
    b.rect(x, y, w, h, pane);
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) if (j > h * 0.55 || i > w * 0.7) b.px(x + i, y + j, pane2);
    if (!lit) { b.line(x + 2, y + 6, x + 6, y + 2, P.cream); b.line(x + 3, y + 9, x + 9, y + 3, P.cream); }
    else { b.rect(x + 2, y + 2, w - 4, 3, P.n4); }
    // 格子窗
    b.rect(x + (w >> 1) - 1, y, 2, h, P.wd2); b.rect(x, y + (h >> 1) - 1, w, 1, P.wd2);
    if (w > 20) { b.col(x + (w >> 2), y, y + h - 1, P.wd2); b.col(x + w - (w >> 2), y, y + h - 1, P.wd2); }
    b.row(y, x, x + w - 1, P.wd0);
    // 窗台
    b.rect(x - 4, y + h + 2, w + 8, 3, P.wd3); b.row(y + h + 2, x - 4, x + w + 3, P.wd4); b.row(y + h + 4, x - 4, x + w + 3, P.wd1);
    b.row(y + h + 5, x - 2, x + w + 1, P.sd1);
  }
  function roofRows(b, x0, x1, yTop, yBot, insetTop, rf, snow) {
    var x, y, t, xl, xr, r, ly, lx, c;
    for (y = yTop; y <= yBot; y++) {
      t = (y - yTop) / (yBot - yTop); xl = Math.round(x0 + insetTop * (1 - t)); xr = Math.round(x1 - insetTop * (1 - t));
      r = ((y - yTop) / 8) | 0; ly = (y - yTop) % 8;
      for (x = xl; x <= xr; x++) {
        lx = (x + (r & 1) * 4 + 800) % 8;
        c = rf[2];
        if (lx === 0) c = rf[1]; else if (lx === 1) c = rf[3];
        if (ly === 7) c = rf[0]; else if (ly === 6 && lx !== 1) c = rf[1]; else if (ly === 0 && lx > 1 && lx < 5) c = rf[3];
        if (x - xl < 2 || xr - x < 2) c = x - xl < 2 ? rf[1] : rf[0];
        if (x - xl === 2) c = rf[3];
        b.px(x, y, c);
      }
    }
    if (snow) {
      // 屋頂上半積雪，下緣高高低低
      for (y = yTop; y <= yBot; y++) {
        t = (y - yTop) / (yBot - yTop); xl = Math.round(x0 + insetTop * (1 - t)); xr = Math.round(x1 - insetTop * (1 - t));
        for (x = xl; x <= xr; x++) {
          var edge = yTop + (yBot - yTop) * 0.52 + [0, 2, 4, 5, 4, 2, 0, -2, -3, -2][((x >> 1) + 100) % 10] + ((x % 23) < 4 ? 6 : 0);
          if (y > edge) continue;
          c = P.n3;
          if (y > edge - 2) c = P.n1; else if (y > edge - 5) c = P.n2;
          else if ((x + y * 3) % 17 === 0 || y < yTop + 4) c = P.n4;
          if (x - xl < 3) c = P.n4;
          b.px(x, y, c);
        }
      }
    }
  }
  /* 鄉下小屋的共用畫法。o：wt 幾格寬、roof 屋瓦色階、lit 晚上亮燈、doorX 門的左邊、deco(b) 各家自己的裝飾 */
  function cottage(o, S) {
    var W = o.wt * T, H = 208, rf = o.roof, snow = S.snow, lit = o.lit;
    return spr(W, H, function (b) {
      var x, y, wl = 8, wr = W - 9, wt = 112, dx = o.doorX, i;
      // 牆：上半灰泥、下半木板
      b.rect(wl, wt, wr - wl + 1, 60, P.cream);
      b.rect(wl, wt, wr - wl + 1, 6, P.sd1); b.rect(wl, wt + 6, wr - wl + 1, 3, P.sd2); b.row(wt + 9, wl, wr, P.sd3);
      for (x = wl + 9; x < wr - 6; x += 17) { b.px(x, 136 + (x % 7), P.sd3); b.px(x + 1, 136 + (x % 7), P.sd3); b.px(x + 7, 158 - (x % 5), P.sd3); }
      b.rect(wl, 172, wr - wl + 1, 27, P.wd3);
      for (x = wl; x <= wr; x += 7) { b.col(x, 174, 198, P.wd2); b.col(x + 1, 174, 198, P.wd4); if (x % 3 === 0) b.px(x + 4, 182, P.wd2); if (x % 2) b.px(x + 3, 190, P.wd2); }
      b.rect(wl, 170, wr - wl + 1, 4, P.wd2); b.row(170, wl, wr, P.wd4); b.row(173, wl, wr, P.wd1);
      // 柱子
      var posts = [wl, wr - 4].concat(o.posts || []);
      for (i = 0; i < posts.length; i++) { b.rect(posts[i], wt, 5, 87, P.wd2); b.col(posts[i], wt, 198, P.wd3); b.col(posts[i] + 4, wt, 198, P.wd1); b.px(posts[i] + 2, 130 + i * 9, P.wd1); b.px(posts[i] + 2, 160 - i * 5, P.wd1); }
      // 石基
      b.rect(wl - 2, 198, wr - wl + 5, 8, P.r2); b.row(198, wl - 2, wr + 2, P.r4); b.row(199, wl - 2, wr + 2, P.r3); b.row(205, wl - 2, wr + 2, P.r0); b.row(204, wl - 2, wr + 2, P.r1);
      for (x = wl + 6; x < wr; x += 13) { b.col(x, 200, 204, P.r1); b.px(x + 1, 200, P.r3); }
      // 門
      b.rect(dx + 1, 152, 30, 48, P.wd1); b.row(152, dx + 1, dx + 30, P.wd3); b.col(dx + 1, 152, 199, P.wd2);
      if (o.door !== false) {
        b.rect(dx + 4, 156, 24, 44, P.wd3);
        b.rect(dx + 6, 158, 20, 20, lit ? P.y3 : hex('#efe2bd')); if (lit) b.rect(dx + 7, 159, 18, 6, P.cream);
        for (x = dx + 10; x < dx + 26; x += 5) b.col(x, 158, 177, P.wd2);
        b.row(164, dx + 6, dx + 25, P.wd2); b.row(171, dx + 6, dx + 25, P.wd2);
        b.rect(dx + 6, 181, 20, 16, P.wd2); b.row(181, dx + 6, dx + 25, P.wd1); b.row(196, dx + 6, dx + 25, P.wd4);
        for (x = dx + 9; x < dx + 26; x += 4) b.col(x, 182, 195, P.wd1);
        b.col(dx + 16, 156, 199, P.wd1); b.col(dx + 4, 156, 199, P.wd4);
        b.rect(dx + 13, 178, 2, 4, P.inkBrown); b.rect(dx + 18, 178, 2, 4, P.inkBrown);
      }
      // 踏石
      b.rect(dx - 3, 199, 38, 8, P.r3); b.row(199, dx - 3, dx + 34, P.r4); b.rect(dx - 3, 204, 38, 3, P.r2); b.row(206, dx - 3, dx + 34, P.r1); b.px(dx + 8, 202, P.r2); b.px(dx + 22, 201, P.r2);
      if (o.deco) o.deco(b, W, lit);
      b.outline(P.wd0);
      // 屋頂
      var rb = new Buf(W, H);
      roofRows(rb, 0, W - 1, 28, 108, 18, rf, snow);
      // 屋簷
      rb.rect(0, 108, W, 5, rf[0]); rb.row(108, 0, W - 1, rf[1]); rb.row(112, 1, W - 2, rf.o);
      for (x = 2; x < W; x += 8) { rb.px(x, 109, rf[2]); rb.px(x + 1, 109, rf[2]); rb.px(x, 110, rf[1]); rb.px(x + 1, 110, rf[1]); }
      if (snow) for (x = 0; x < W; x++) { if ((x % 29) < 17) { rb.px(x, 107, P.n4); rb.px(x, 108, P.n3); if ((x % 29) > 2 && (x % 29) < 14) rb.px(x, 109, P.n2); if (x % 29 === 6 || x % 29 === 11) { rb.px(x, 110, P.n3); rb.px(x, 111, P.n4); } } }
      // 屋脊
      rb.rect(14, 20, W - 28, 9, rf[1]); rb.row(20, 15, W - 16, rf[3]); rb.row(21, 14, W - 15, rf[2]); rb.row(28, 14, W - 15, rf[0]); rb.row(27, 14, W - 15, rf[0]);
      for (x = 18; x < W - 16; x += 8) { rb.col(x, 22, 27, rf[0]); rb.col(x + 1, 22, 26, rf[2]); }
      rb.rect(10, 17, 6, 13, rf[1]); rb.col(10, 18, 29, rf[3]); rb.row(17, 11, 14, rf[3]); rb.rect(W - 16, 17, 6, 13, rf[0]); rb.row(17, W - 15, W - 12, rf[2]);
      if (snow) { rb.rect(15, 18, W - 30, 3, P.n3); rb.row(17, 17, W - 18, P.n4); rb.row(18, 15, W - 30, P.n4); rb.row(21, 20, W - 18, P.n2); rb.rect(10, 15, 6, 3, P.n4); rb.rect(W - 16, 15, 6, 3, P.n3); }
      // 煙囪
      if (o.chimney) {
        var cx = W - 50;
        rb.rect(cx, 8, 16, 42, P.rd1); rb.rect(cx, 8, 3, 42, P.rd2); rb.rect(cx + 12, 8, 4, 42, P.rd0);
        for (y = 14; y < 50; y += 5) { rb.row(y, cx, cx + 15, P.rd0); for (x = cx + ((y % 2) ? 3 : 7); x < cx + 16; x += 8) rb.col(x, y - 4, y - 1, P.rd0); }
        rb.rect(cx - 2, 4, 20, 5, P.r2); rb.row(4, cx - 2, cx + 17, P.r4); rb.row(8, cx - 2, cx + 17, P.r0); rb.rect(cx + 14, 5, 4, 3, P.r1);
        rb.rect(cx + 3, 2, 10, 2, P.r0);
        if (snow) { rb.rect(cx - 2, 2, 20, 3, P.n3); rb.row(1, cx, cx + 15, P.n4); rb.row(2, cx - 2, cx + 10, P.n4); rb.row(49, cx - 1, cx + 16, P.n3); rb.row(50, cx - 2, cx + 17, P.n4); }
      }
      if (o.roofDeco) o.roofDeco(rb, W, lit, snow);
      rb.outline(rf.o);
      b.blit(rb, 0, 0);
      // 屋簷在牆上的影子已經畫在牆裡；門上的小屋簷
      if (o.porch) {
        var pb = new Buf(W, H);
        roofRows(pb, dx - 9, dx + 40, 138, 149, 5, rf, false);
        pb.rect(dx - 9, 150, 50, 2, rf[0]);
        if (snow) { pb.rect(dx - 5, 136, 42, 3, P.n3); pb.row(135, dx - 3, dx + 34, P.n4); pb.row(139, dx - 6, dx + 30, P.n2); }
        pb.outline(rf.o);
        b.blit(pb, 0, 0);
        b.row(153, dx + 2, dx + 29, P.wd0);
      }
    }, 0, 208);
  }
  function houseSprite(S, lit) {
    return cottage({ wt: 5, roof: ROOFS.house, lit: lit, doorX: 64, chimney: true, porch: true, posts: [56, 99],
      deco: function (b, W, lit) {
        windowBox(b, 20, 136, 26, 22, lit);
        windowBox(b, 114, 136, 26, 22, lit);
        // 窗下的花箱
        var g = S.snow ? SNOW : SEASONS.spring.grass;
        b.rect(17, 163, 32, 6, P.wd2); b.row(163, 17, 48, P.wd4); b.row(168, 17, 48, P.wd1);
        for (var x = 19; x < 48; x += 5) { b.px(x, 162, g[2]); b.px(x + 1, 161, g[3]); b.px(x + 2, 162, g[1]); if (!S.snow) b.px(x + 1, 160, [P.pk2, P.y2, P.rd2][(x / 5 | 0) % 3]); }
        // 門牌
        b.rect(104, 150, 7, 12, P.wd4); b.col(110, 150, 161, P.wd2); b.px(106, 153, P.inkBrown); b.px(107, 153, P.inkBrown); b.px(106, 156, P.inkBrown); b.px(107, 157, P.inkBrown); b.px(106, 158, P.inkBrown);
      } }, S);
  }
  function seedShopSprite(S, lit) {
    return cottage({ wt: 5, roof: ROOFS.seed, lit: lit, doorX: 64, posts: [56, 99],
      deco: function (b, W, lit) {
        var x, y;
        windowBox(b, 114, 140, 26, 20, lit);
        // 左邊：木架上的種子袋和小苗
        b.rect(14, 176, 40, 22, P.wd2); b.row(176, 14, 53, P.wd4); b.rect(14, 186, 40, 2, P.wd1); b.col(14, 176, 197, P.wd3); b.col(53, 176, 197, P.wd0);
        var sack = R4(hex('#a5855c'), P.sd1, P.sd2, P.sd3);
        b.ball(24, 168, 8, 8, sack); b.rect(18, 160, 12, 3, P.e1); b.row(160, 19, 28, P.y2); b.px(21, 159, P.y3); b.px(25, 159, P.y3); b.px(23, 168, P.g1); b.px(24, 167, P.g2); b.px(25, 168, P.g1); b.px(24, 169, P.g1);
        b.ball(43, 169, 8, 7, sack); b.rect(37, 162, 12, 3, P.e1); b.row(162, 38, 47, P.rd2); b.px(40, 161, P.rd3); b.px(45, 161, P.rd3); b.px(42, 170, P.rd1); b.px(43, 169, P.rd2); b.px(44, 170, P.rd1);
        for (x = 18; x < 52; x += 9) { b.rect(x, 190, 6, 6, P.rd1); b.row(190, x, x + 5, P.rd3); b.px(x + 2, 188, P.g2); b.px(x + 3, 187, P.g4); b.px(x + 4, 188, P.g2); b.px(x + 3, 189, P.g1); }
        // 綠白條紋遮陽棚
        for (x = 10; x < W - 10; x++) {
          var st = ((x - 10) / 10 | 0) % 2, c = st ? P.cream : P.g2, cd = st ? P.sd2 : P.g1, cl = st ? P.n4 : P.g3, bot = 143 + [0, 1, 2, 2, 2, 2, 2, 2, 1, 0][(x - 10) % 10];
          for (y = 124; y <= bot; y++) b.px(x, y, y < 126 ? cl : y > bot - 2 ? cd : (x - 10) % 10 === 9 ? cd : c);
          b.px(x, bot + 1, P.g0); if (!lit) { b.px(x, bot + 2, P.sd1); b.px(x, bot + 3, P.sd2); }
        }
        b.rect(10, 122, W - 20, 2, P.wd1);
      },
      roofDeco: function (rb, W, lit, snow) {
        // 招牌：木板上一株小苗
        var x0 = (W >> 1) - 24;
        rb.rect(x0, 56, 48, 30, P.wd1); rb.rect(x0 + 2, 58, 44, 26, P.cream); rb.rect(x0 + 2, 80, 44, 4, P.sd2); rb.row(56, x0, x0 + 47, P.wd3);
        rb.col(x0 + 23, 68, 79, P.g1); rb.col(x0 + 24, 68, 79, P.g1);
        leaf(rb, x0 + 23, 70, x0 + 12, 62, 3.5, SEASONS.spring.grass); leaf(rb, x0 + 24, 70, x0 + 36, 61, 3.5, SEASONS.spring.grass);
        rb.rect(x0 + 16, 79, 16, 3, P.e2); rb.row(79, x0 + 17, x0 + 30, P.e3);
        rb.rect(x0 + 6, 86, 3, 8, P.wd1); rb.rect(x0 + 39, 86, 3, 8, P.wd1);
        if (snow) { rb.row(54, x0 + 2, x0 + 45, P.n4); rb.row(55, x0, x0 + 47, P.n3); }
      } }, S);
  }
  function tackleShopSprite(S, lit) {
    return cottage({ wt: 4, roof: ROOFS.tackle, lit: lit, doorX: 32, door: false, posts: [24, 67],
      deco: function (b, W, lit) {
        var x, y, i;
        windowBox(b, 82, 140, 26, 20, lit);
        // 門口：裡面暗暗的（晚上透出燈光），掛藍色暖簾
        b.rect(36, 156, 24, 44, lit ? P.y1 : P.wd0); if (lit) b.rect(38, 176, 20, 24, P.y2); else b.rect(38, 184, 20, 16, hex('#4d3530'));
        for (i = 0; i < 3; i++) {
          x = 35 + i * 9;
          b.rect(x, 154, 8, 22, P.b1); b.col(x, 154, 175, P.b2); b.col(x + 1, 154, 173, P.b2); b.col(x + 7, 154, 175, hex('#2b3970')); b.row(175 + (i % 2), x, x + 7, hex('#2b3970'));
        }
        b.rect(34, 152, 28, 3, P.wd2); b.row(152, 34, 61, P.wd4);
        // 暖簾上的白魚
        b.stamp(41, 161, ['..www...w', '.wwwww.ww', 'wwbwwwwww', '.wwwww.ww', '..www...w'], { w: P.n4, b: P.b1 });
        // 左邊：木桶和釣竿
        b.line(13, 197, 19, 132, P.y1, 1); b.line(18, 197, 12, 138, P.wd2, 1); b.px(19, 131, P.rd2); b.px(20, 133, P.n4); b.px(20, 134, P.n4);
        b.rect(10, 180, 13, 18, P.wd3); b.col(10, 180, 197, P.wd4); b.rect(20, 180, 3, 18, P.wd1); b.row(183, 10, 22, P.r1); b.row(193, 10, 22, P.r1); b.row(180, 10, 22, P.wd4);
        // 右邊窗下：浮標和小魚簍
        b.ball(96, 190, 8, 7, R4(P.wd1, P.wd2, P.wd3, P.wd4)); b.row(184, 91, 100, P.wd1); b.px(93, 189, P.wd1); b.px(97, 191, P.wd1); b.px(100, 188, P.wd1); b.px(94, 193, P.wd1);
        b.rect(110, 190, 4, 4, P.rd2); b.rect(110, 194, 4, 3, P.n4); b.col(112, 185, 189, P.inkBrown);
      },
      roofDeco: function (rb, W, lit, snow) {
        // 招牌：魚形木牌
        var x0 = (W >> 1) - 24, f = R4(P.b1, P.b2, P.b3, P.n4);
        rb.rect(x0, 58, 48, 28, P.wd1); rb.rect(x0 + 2, 60, 44, 24, P.cream); rb.rect(x0 + 2, 80, 44, 4, P.sd2); rb.row(58, x0, x0 + 47, P.wd3);
        rb.ball(x0 + 21, 72, 12, 6.5, f); rb.poly([x0 + 31, 72, x0 + 40, 64, x0 + 40, 80], f[1]); rb.px(x0 + 14, 70, P.ink); rb.px(x0 + 14, 71, P.ink); rb.px(x0 + 13, 70, P.n4);
        rb.px(x0 + 20, 73, f[0]); rb.px(x0 + 21, 74, f[0]); rb.px(x0 + 24, 72, f[0]); rb.px(x0 + 25, 73, f[0]);
        rb.rect(x0 + 6, 86, 3, 8, P.wd1); rb.rect(x0 + 39, 86, 3, 8, P.wd1);
        if (snow) { rb.row(56, x0 + 2, x0 + 45, P.n4); rb.row(57, x0, x0 + 47, P.n3); }
      } }, S);
  }

  /* ── 室內家具 ── */
  function bedSprite() {
    return spr(64, 76, function (b) {
      var q = ramp(P.rd2), sh = R4(P.sd2, P.n3, P.n4, P.n4);
      // 床頭板
      b.rect(4, 4, 56, 22, P.wd2); b.rect(4, 4, 56, 3, P.wd4); b.rect(4, 4, 3, 22, P.wd3); b.rect(56, 4, 4, 22, P.wd1); b.rect(10, 10, 44, 12, P.wd3); b.row(10, 10, 53, P.wd1); b.col(10, 10, 21, P.wd1); b.col(31, 11, 21, P.wd2);
      // 床架
      b.rect(4, 24, 56, 46, P.wd2); b.rect(4, 66, 56, 5, P.wd1); b.col(4, 24, 70, P.wd3); b.rect(57, 24, 3, 46, P.wd1);
      // 床墊、枕頭
      b.rect(7, 22, 50, 44, sh[1]); b.rect(7, 22, 50, 2, sh[2]);
      b.rect(11, 24, 18, 10, P.n4); b.row(33, 11, 28, P.n2); b.col(28, 25, 33, P.n2); b.rect(35, 24, 18, 10, P.n4); b.row(33, 35, 52, P.n2); b.col(52, 25, 33, P.n2); b.px(12, 25, P.n3); b.px(36, 25, P.n3);
      // 被子（格紋）
      b.rect(7, 38, 50, 28, q[2]); b.rect(7, 38, 50, 4, P.cream); b.row(41, 7, 56, P.sd2); b.rect(7, 42, 3, 24, q[3]); b.rect(53, 42, 4, 24, q[1]); b.rect(7, 62, 50, 4, q[1]);
      for (var x = 14; x < 54; x += 10) b.col(x, 42, 65, q[1]);
      for (var y = 48; y < 64; y += 8) b.row(y, 7, 56, q[1]);
      for (x = 14; x < 54; x += 10) for (y = 48; y < 64; y += 8) b.px(x, y, q[0]);
      b.outline(WOOD.o);
    }, 0, 76);
  }
  function stoveSprite() {
    return spr(32, 50, function (b) {
      var m = R4(P.r0, P.r1, P.r2, P.r3);
      b.rect(2, 18, 28, 29, m[2]); b.rect(2, 18, 3, 29, m[3]); b.rect(26, 18, 4, 29, m[1]); b.row(46, 2, 29, m[0]); b.rect(2, 16, 28, 4, m[3]); b.row(16, 2, 29, P.r4); b.row(19, 2, 29, m[1]);
      // 爐門、火
      b.rect(8, 28, 16, 13, P.ink); b.rect(9, 29, 14, 11, P.wd0); b.stamp(11, 31, ['...y......', '..yy...y..', '.yoy..yy..', '.ooyyyoy..', 'ooryoorooy', 'orrroorroo', '.rrrrrrrr.'], { y: P.y3, o: P.y2, r: P.rd2 });
      b.rect(7, 23, 4, 2, P.rd2); b.rect(14, 23, 4, 2, m[0]); b.rect(21, 23, 4, 2, m[0]);
      // 鍋子
      b.rect(8, 7, 16, 9, hex('#4a4f66')); b.rect(8, 7, 3, 9, hex('#6a7090')); b.rect(21, 7, 3, 9, hex('#33364c')); b.row(15, 9, 22, hex('#33364c'));
      b.rect(7, 5, 18, 3, hex('#6a7090')); b.row(5, 8, 23, hex('#9aa0bd')); b.rect(14, 3, 4, 2, P.wd2); b.rect(5, 9, 3, 2, P.wd2); b.rect(24, 9, 3, 2, P.wd1);
      b.outline(STONE.o);
      b.px(12, 1, hex('#ffffff', 150)); b.px(13, 0, hex('#ffffff', 100)); b.px(19, 1, hex('#ffffff', 130));
    });
  }
  function benchSprite() {
    return spr(32, 44, function (b) {
      b.rect(3, 22, 4, 19, P.wd2); b.col(3, 22, 40, P.wd3); b.rect(25, 22, 4, 19, P.wd1); b.rect(7, 32, 18, 3, P.wd1); b.row(32, 7, 24, P.wd2);
      b.rect(1, 14, 30, 8, P.wd3); b.rect(1, 14, 30, 4, P.wd4); b.row(14, 1, 30, hex('#e6c080')); b.row(21, 1, 30, P.wd1); b.col(10, 15, 17, P.wd3); b.col(21, 15, 17, P.wd3);
      // 鋸子、槌子、木塊
      b.rect(4, 9, 8, 5, P.wd2); b.row(9, 4, 11, P.wd4); b.px(11, 13, P.wd1);
      b.rect(16, 6, 3, 8, P.wd2); b.rect(13, 4, 9, 4, P.r2); b.row(4, 13, 21, P.r4); b.row(7, 13, 21, P.r0);
      b.line(23, 13, 29, 7, P.r3); b.line(24, 13, 29, 8, P.r1); b.rect(22, 12, 3, 2, P.rd1);
      b.outline(WOOD.o);
    });
  }
  function tableSprite() {
    return spr(64, 44, function (b) {
      b.rect(5, 20, 5, 21, P.wd2); b.col(5, 20, 40, P.wd3); b.rect(54, 20, 5, 21, P.wd1); b.rect(10, 24, 44, 3, P.wd1);
      b.rect(1, 8, 62, 13, P.wd3); b.rect(1, 8, 62, 9, P.wd4); b.row(8, 1, 62, hex('#e6c080')); b.row(20, 1, 62, P.wd1); b.row(17, 1, 62, P.wd2);
      for (var x = 12; x < 60; x += 14) { b.row(11, x, x + 6, P.wd3); b.row(14, x - 6, x - 2, P.wd3); }
      // 桌上的茶杯和小花瓶
      b.rect(14, 5, 6, 6, P.n3); b.row(5, 14, 19, P.n4); b.col(19, 6, 10, P.n2); b.row(6, 15, 18, hex('#8cae5a')); b.px(20, 7, P.n3); b.px(21, 8, P.n3); b.px(20, 9, P.n3);
      b.rect(42, 4, 5, 8, P.b2); b.col(42, 4, 11, P.b3); b.col(46, 4, 11, P.b1); b.px(44, 2, P.g2); b.px(43, 1, P.pk2); b.px(45, 0, P.pk2); b.px(44, 3, P.g1); b.px(46, 2, P.y2);
      b.outline(WOOD.o);
    }, 0, 44);
  }
  function shelfSprite() {
    return spr(32, 58, function (b) {
      b.rect(2, 3, 28, 52, P.wd1); b.rect(2, 3, 28, 2, P.wd4); b.col(2, 3, 54, P.wd3); b.rect(27, 3, 3, 52, P.wd0);
      var y, cols = [P.rd1, P.b2, P.g2, P.y2, P.pu2, P.tl2, P.rd2, P.cream];
      for (y = 0; y < 3; y++) {
        var y0 = 7 + y * 16; b.rect(5, y0, 22, 12, hex('#33232a')); b.rect(4, y0 + 12, 24, 3, P.wd3); b.row(y0 + 12, 4, 27, P.wd4);
        if (y < 2) { for (var x = 6, i = 0; x < 25; i++) { var w = 2 + ((i + y) % 2), h = 8 + ((i * 3 + y) % 3), c = cols[(i + y * 3) % 8]; b.rect(x, y0 + 12 - h, w, h, c); b.col(x, y0 + 12 - h, y0 + 11, shade(c, 0.25)); b.px(x + w - 1, y0 + 14 - h, shade(c, -0.25)); x += w + ((i % 3 === 2) ? 2 : 1); } }
        else { b.ball(10, y0 + 7, 4, 5, ramp(P.tl2)); b.rect(8, y0 + 1, 4, 2, P.tl1); b.rect(16, y0 + 5, 8, 7, P.sd2); b.row(y0 + 5, 16, 23, P.sd3); b.row(y0 + 8, 16, 23, P.rd1); }
      }
      b.outline(WOOD.o);
    });
  }
  function plantSprite() {
    return spr(32, 50, function (b) {
      var g = SEASONS.summer.leaf, pot = ramp(P.rd2);
      leaf(b, 16, 30, 6, 14, 3.5, g); leaf(b, 16, 30, 26, 13, 3.5, g); leaf(b, 16, 30, 15, 5, 3.5, g); leaf(b, 16, 32, 4, 25, 3, g); leaf(b, 16, 32, 28, 24, 3, g); leaf(b, 16, 30, 10, 8, 2.5, g); leaf(b, 16, 30, 22, 8, 2.5, g);
      b.outline(g.o);
      var p = new Buf(32, 50);
      p.poly([8, 33, 24, 33, 22, 46, 10, 46], pot[2]); p.poly([8, 33, 12, 33, 13, 46, 10, 46], pot[3]); p.poly([20, 33, 24, 33, 22, 46, 19, 46], pot[1]);
      p.rect(7, 31, 18, 4, pot[2]); p.row(31, 7, 24, pot[3]); p.row(34, 8, 23, pot[1]); p.rect(22, 32, 3, 2, pot[1]); p.row(46, 10, 21, pot[0]);
      p.outline(pot.o);
      b.blit(p, 0, 0);
    });
  }
  function rugSprite() {
    return spr(96, 64, function (b) {
      var x, y, a = P.rd1, c = P.cream, d = P.rd0, e = P.y2;
      b.rect(4, 6, 88, 52, a); b.rect(4, 6, 88, 1, P.rd2); b.rect(4, 57, 88, 1, d);
      b.rect(8, 10, 80, 44, c); b.rect(10, 12, 76, 40, a); b.rect(12, 14, 72, 36, hex('#c9584a'));
      // 菱形花紋
      for (x = 0; x < 3; x++) { var cx = 24 + x * 24; for (y = -10; y <= 10; y++) { var w = 10 - Math.abs(y); b.row(32 + y, cx - w, cx + w, c); } for (y = -6; y <= 6; y++) { var w2 = 6 - Math.abs(y); b.row(32 + y, cx - w2, cx + w2, e); } b.rect(cx - 1, 31, 3, 3, a); }
      for (x = 14; x < 84; x += 6) { b.px(x, 16, e); b.px(x + 1, 16, e); b.px(x, 47, e); b.px(x + 1, 47, e); }
      // 流蘇
      for (y = 7; y < 58; y += 3) { b.row(y, 1, 3, c); b.row(y, 92, 94, P.sd2); }
      b.outline(hex('#5a2630'));
    }, 0, 64);
  }
  function lampSprite(lit) {
    return spr(32, 60, function (b) {
      var sh = lit ? R4(P.y2, P.y3, P.cream, P.n4) : R4(P.sd1, P.sd2, P.sd3, P.cream);
      b.rect(15, 24, 2, 30, P.wd1); b.col(15, 24, 53, P.wd3); b.ell(16, 55, 6, 2.5, P.wd2); b.row(53, 12, 19, P.wd3); b.row(56, 12, 20, P.wd1);
      // 和紙燈罩
      b.poly([10, 6, 22, 6, 26, 25, 6, 25], sh[2]); b.poly([10, 6, 13, 6, 11, 25, 6, 25], sh[3]); b.poly([19, 6, 22, 6, 26, 25, 20, 25], sh[1]);
      b.row(6, 10, 21, P.wd2); b.row(25, 6, 25, P.wd2); b.row(15, 8, 23, lit ? P.y2 : P.sd1); b.line(16, 7, 16, 24, lit ? P.y2 : P.sd1);
      b.outline(lit ? P.y1 : WOOD.o);
      if (lit) { b.outline(hex('#f9e07a', 120)); }
    });
  }
  function fenceSprite(S) {
    return spr(32, 34, function (b) {
      b.rect(0, 13, 32, 4, P.wd3); b.row(13, 0, 31, P.wd4); b.row(16, 0, 31, P.wd1);
      b.rect(0, 22, 32, 4, P.wd3); b.row(22, 0, 31, P.wd4); b.row(25, 0, 31, P.wd1);
      for (var i = 0; i < 2; i++) { var x = 5 + i * 16; b.rect(x, 7, 6, 25, P.wd2); b.col(x, 7, 31, P.wd4); b.col(x + 1, 8, 31, P.wd3); b.col(x + 5, 7, 31, P.wd1); b.rect(x + 1, 5, 4, 2, P.wd3); b.px(x + 1, 5, P.wd4); b.px(x + 3, 18, P.wd1); b.px(x + 2, 28, P.wd1); if (S.snow) { b.rect(x, 4, 6, 3, P.n3); b.row(3, x + 1, x + 4, P.n4); b.row(6, x + 2, x + 5, P.n2); } }
      if (S.snow) { b.row(12, 0, 4, P.n4); b.row(12, 11, 20, P.n4); b.row(12, 27, 31, P.n4); b.row(13, 12, 19, P.n3); }
      b.outline(WOOD.o);
    });
  }
  function signSprite(S) {
    return spr(32, 38, function (b) {
      b.rect(14, 20, 4, 15, P.wd2); b.col(14, 20, 34, P.wd3); b.col(17, 20, 34, P.wd1);
      b.rect(3, 6, 26, 16, P.wd3); b.rect(3, 6, 26, 2, P.wd4); b.rect(3, 20, 26, 2, P.wd1); b.col(3, 6, 21, P.wd4); b.col(28, 6, 21, P.wd1);
      b.rect(6, 9, 20, 10, P.sd3); b.row(18, 6, 25, P.sd2);
      b.row(11, 8, 22, P.inkBrown); b.row(13, 8, 19, P.wd1); b.row(15, 8, 23, P.wd1);
      if (S.snow) { b.row(5, 4, 27, P.n4); b.row(6, 3, 28, P.n3); b.row(7, 6, 20, P.n2); }
      b.outline(WOOD.o);
    });
  }
  function wellSprite(S) {
    return spr(32, 56, function (b) {
      var rf = ROOFS.seed;
      // 石井身
      b.rect(3, 34, 26, 19, P.r2); b.rect(3, 34, 3, 19, P.r3); b.rect(25, 34, 4, 19, P.r1); b.row(52, 3, 28, P.r0);
      for (var y = 38; y < 52; y += 5) { b.row(y, 3, 28, P.r1); for (var x = 6 + ((y % 2) ? 4 : 0); x < 28; x += 8) b.col(x, y - 4, y - 1, P.r1); }
      b.ell(16, 34, 13, 4.5, P.r3); b.ell(16, 34, 10, 3, P.w0); b.row(34, 9, 15, P.w1); b.px(11, 33, P.w3); b.row(30, 8, 23, P.r4);
      // 柱子、屋頂、水桶
      b.rect(4, 12, 3, 22, P.wd2); b.col(4, 12, 33, P.wd3); b.rect(25, 12, 3, 22, P.wd1);
      b.rect(6, 16, 20, 2, P.wd1); b.col(16, 18, 25, P.sd1); b.rect(13, 24, 7, 6, P.wd3); b.row(24, 13, 19, P.wd4); b.row(27, 13, 19, P.r1); b.col(19, 25, 29, P.wd1);
      b.poly([0, 13, 8, 3, 24, 3, 32, 13], rf[2]); b.poly([0, 13, 8, 3, 12, 3, 5, 13], rf[3]); b.poly([24, 3, 32, 13, 26, 13, 20, 3], rf[1]); b.row(13, 0, 31, rf[0]); b.row(12, 1, 30, rf[1]); b.row(8, 5, 26, rf[1]);
      if (S.snow) { b.poly([3, 9, 8, 2, 24, 2, 29, 9], P.n3); b.row(2, 8, 23, P.n4); b.row(3, 7, 18, P.n4); b.row(9, 6, 27, P.n2); b.row(29, 9, 22, P.n4); }
      b.outline(STONE.o);
    });
  }
  function lanternSprite(S, lit) {
    return spr(32, 56, function (b) {
      var s = STONE_L, glow = lit ? P.y3 : hex('#5a5468');
      b.rect(8, 48, 16, 5, s[1]); b.row(48, 8, 23, s[3]); b.row(52, 8, 23, s[0]); b.rect(10, 44, 12, 4, s[2]); b.row(44, 10, 21, s[3]);
      b.rect(13, 28, 6, 16, s[2]); b.col(13, 28, 43, s[3]); b.col(18, 28, 43, s[1]); b.rect(10, 25, 12, 4, s[2]); b.row(25, 10, 21, s[3]); b.row(28, 10, 21, s[1]);
      // 火袋
      b.rect(9, 15, 14, 10, s[2]); b.col(9, 15, 24, s[3]); b.rect(20, 15, 3, 10, s[1]);
      b.rect(12, 17, 8, 6, glow); if (lit) { b.rect(13, 18, 6, 3, P.cream); b.px(15, 21, P.y2); b.px(16, 21, P.y2); } else { b.col(15, 17, 22, s[1]); b.row(20, 12, 19, s[1]); }
      // 笠
      b.poly([3, 15, 10, 7, 22, 7, 29, 15], s[2]); b.poly([3, 15, 10, 7, 14, 7, 9, 15], s[3]); b.poly([22, 7, 29, 15, 24, 15, 19, 7], s[1]); b.row(15, 3, 28, s[0]); b.row(14, 4, 27, s[1]);
      b.rect(14, 3, 4, 4, s[2]); b.px(14, 3, s[3]); b.px(15, 2, s[2]); b.px(16, 2, s[1]);
      if (S.snow) { b.poly([6, 11, 10, 6, 22, 6, 26, 11], P.n3); b.row(6, 10, 21, P.n4); b.row(7, 9, 16, P.n4); b.row(11, 8, 25, P.n2); b.rect(14, 1, 4, 2, P.n4); b.row(47, 9, 22, P.n3); }
      else { b.px(9, 50, P.g2); b.px(10, 51, P.g1); b.px(21, 46, P.g2); b.px(14, 36, P.g1); }
      b.outline(STONE.o);
      if (lit) { var x, y; for (y = 16; y <= 23; y++) { b.tint(8, y, hex('#f9e07a', 150)); b.tint(23, y, hex('#f9e07a', 110)); } for (x = 12; x < 20; x++) b.tint(x, 24, hex('#f9e07a', 120)); }
    });
  }
  function doorMat(exit) {
    return spr(32, 32, function (b) {
      var a = exit ? P.g1 : P.wd2, c = exit ? P.g3 : P.wd4, m = exit ? P.cream : P.sd3;
      b.rect(3, 10, 26, 18, a); b.rect(5, 12, 22, 14, c); b.rect(5, 24, 22, 2, exit ? P.g2 : P.wd3);
      if (exit) { b.stamp(10, 13, ['.....mm.....', '....mmmm....', '...mmmmmm...', '..mmmmmmmm..', '.mmmmmmmmmm.', '....mmmm....', '....mmmm....', '....mmmm....', '....mmmm....', '....mmmm....'], { m: m }, false); var t = b.clone(), x, y; for (y = 13; y < 24; y++) for (x = 8; x < 24; x++) b.px(x, y, t.get(x, 36 - y)); }
      else { b.rect(8, 14, 16, 10, m); b.rect(10, 16, 12, 6, c); b.row(15, 9, 22, P.sd2); for (var i = 9; i < 23; i += 3) b.col(i, 16, 21, P.wd3); }
      for (var x2 = 4; x2 < 28; x2 += 2) { b.px(x2, 9, a); b.px(x2, 28, a); }
      b.outline(exit ? P.g0 : P.wd0);
    });
  }
  function mailboxSprite(S) {
    return spr(32, 48, function (b) {
      var m = ramp(P.rd1);
      b.rect(14, 24, 4, 21, P.wd2); b.col(14, 24, 44, P.wd3); b.col(17, 24, 44, P.wd1);
      b.rect(6, 12, 20, 13, m[2]); b.rect(6, 12, 20, 3, m[3]); b.row(10, 9, 22, m[3]); b.row(11, 7, 24, m[3]); b.rect(22, 13, 4, 12, m[1]); b.row(24, 6, 25, m[0]);
      b.rect(9, 17, 12, 2, P.ink); b.rect(10, 20, 6, 3, P.cream); b.px(11, 21, m[1]);
      // 小旗
      b.rect(26, 8, 2, 10, P.wd1); b.rect(28, 8, 3, 4, P.y2); b.px(28, 8, P.y3);
      if (S.snow) { b.row(9, 9, 22, P.n4); b.row(10, 7, 24, P.n3); b.row(11, 8, 20, P.n2); }
      b.outline(null, -0.55);
    });
  }
  function forageSprite(S, id) {
    // 地上的採集物：把物品圖示縮在地面上
    if (id) return spr(32, 32, function (b) { var ic = buildIcon(id); if (ic) { b.blit(ic, 0, 2); } b.blit(buildFx('shadowSmall'), 6, 25); var t = new Buf(32, 32); t.blit(buildFx('shadowSmall'), 6, 25); if (ic) t.blit(ic, 0, 1); b.d.set(t.d); });
    return spr(32, 32, function (b) {
      var g = S.snow ? SEASONS.summer.grass : S.grass;
      leaf(b, 16, 27, 9, 18, 2.5, g); leaf(b, 16, 27, 23, 18, 2.5, g); leaf(b, 16, 27, 16, 14, 2.5, g);
      b.px(15, 12, P.y3); b.px(16, 11, P.cream); b.px(17, 12, P.y3); b.px(16, 13, P.y2);
      b.outline(null, -0.5);
    });
  }
  function npcSprite(kind) {
    var look = kind === 'npc_seed' ? { skin: 1, hair: 7, hairColor: 2, eyes: 1, top: 2, topColor: 4, bottom: 0, bottomColor: 2, hat: 6, hatColor: 3 } : { skin: 3, hair: 11, hairColor: 8, eyes: 6, top: 4, topColor: 6, bottom: 0, bottomColor: 1, hat: 1, hatColor: 0 };
    var sheet = buildCharacter(look), b = new Buf(48, 64), x, y;
    for (y = 0; y < 64; y++) for (x = 0; x < 48; x++) b.px(x, y, sheet.get(x, y));
    return { buf: b, ax: 8, ay: 62 };
  }

  var OBJECT_KEYS = ['tree', 'sakuratree', 'pine', 'stump', 'rock', 'bigrock', 'weed.0', 'weed.1', 'weed.2', 'log', 'bin', 'chest', 'sprinkler', 'scarecrow',
    'house', 'house.night', 'shop_seed', 'shop_seed.night', 'shop_tackle', 'shop_tackle.night', 'bed', 'stove', 'bench', 'table', 'shelf', 'plant', 'rug', 'lamp', 'lamp.night',
    'fence', 'sign', 'well', 'lantern', 'lantern.night', 'flower.0', 'flower.1', 'flower.2', 'flower.3', 'bush', 'door', 'exit', 'mailbox', 'forage', 'npc_seed', 'npc_tackle'];
  function buildObject(key, S) {
    var night = /\.night$/.test(key), k = night ? key.slice(0, -6) : key, m;
    switch (k) {
      case 'tree': return treeSprite(S, 'tree');
      case 'sakuratree': return treeSprite(S, 'sakura');
      case 'pine': return pineSprite(S);
      case 'stump': return stumpSprite(S);
      case 'rock': return rockSprite(S, false);
      case 'bigrock': return rockSprite(S, true);
      case 'log': return logSprite(S);
      case 'bin': return binSprite(S);
      case 'chest': return chestSprite();
      case 'sprinkler': return sprinklerSprite();
      case 'scarecrow': return scarecrowSprite(S);
      case 'house': return houseSprite(S, night);
      case 'shop_seed': return seedShopSprite(S, night);
      case 'shop_tackle': return tackleShopSprite(S, night);
      case 'bed': return bedSprite();
      case 'stove': return stoveSprite();
      case 'bench': return benchSprite();
      case 'table': return tableSprite();
      case 'shelf': return shelfSprite();
      case 'plant': return plantSprite();
      case 'rug': return rugSprite();
      case 'lamp': return lampSprite(night);
      case 'fence': return fenceSprite(S);
      case 'sign': return signSprite(S);
      case 'well': return wellSprite(S);
      case 'lantern': return lanternSprite(S, night);
      case 'bush': return bushSprite(S);
      case 'door': return doorMat(false);
      case 'exit': return doorMat(true);
      case 'mailbox': return mailboxSprite(S);
      case 'weed': return weedSprite(S, 0);
      case 'flower': return flowerSprite(S, 0);
      case 'forage': return forageSprite(S, null);
      case 'npc_seed': case 'npc_tackle': return npcSprite(k);
    }
    if ((m = /^weed\.(\d)$/.exec(k)) && +m[1] < 3) return weedSprite(S, +m[1]);
    if ((m = /^flower\.(\d)$/.exec(k)) && +m[1] < 4) return flowerSprite(S, +m[1]);
    if ((m = /^forage\.(.+)$/.exec(k)) && root.FarmData && root.FarmData.ITEMS[m[1]]) return forageSprite(S, m[1]);
    return null;
  }

  /* ───────────── 作物（32×48，根部在下方中央 y=44） ───────────── */
  var LEAF = R4(P.g0, P.g1, P.g2, P.g3, hex('#1f3d38'));
  var LEAF_L = R4(P.g1, P.g2, P.g3, P.g4, P.g0);
  var LEAF_D = R4(hex('#234a40'), P.g0, P.g1, P.g2, hex('#1a3232'));
  var WHITE = R4(P.n1, P.n2, P.n3, P.n4, hex('#6f7db3'));
  var RED = R4(P.rd0, P.rd1, P.rd2, P.rd3, hex('#54222f'));
  var ORANGE = R4(hex('#a3502e'), hex('#d27a35'), hex('#ee9d45'), hex('#f9c56a'), hex('#6e3528'));
  var YELLOW = R4(hex('#a36a2a'), P.y1, P.y2, P.y3, hex('#6e4526'));
  var PURPLE = R4(P.pu0, P.pu1, P.pu2, P.pu3, hex('#2a2044'));
  var BLUE = R4(hex('#2b3970'), P.b1, P.b2, P.b3, hex('#1f2a55'));
  var PINK = R4(P.pk0, P.pk1, P.pk2, P.pk3, hex('#6e3558'));
  var TAN = R4(hex('#8a6a45'), P.sd1, P.sd2, P.sd3, hex('#5e4530'));
  /* 一圈葉子：從 (cx,cy) 往 a0..a1 的角度散開（-90 度是正上方） */
  function fan(b, cx, cy, n, len, wd, rp, a0, a1, jit) {
    var i, a, order = [], l;
    for (i = 0; i < n; i++) order.push(i);
    // 先畫兩側，再畫中間，中間的蓋在上面
    order.sort(function (p, q) { return Math.abs(q - (n - 1) / 2) - Math.abs(p - (n - 1) / 2); });
    for (i = 0; i < n; i++) {
      a = (a0 + (a1 - a0) * (n === 1 ? 0.5 : order[i] / (n - 1))) * Math.PI / 180;
      l = len * (1 - (jit || 0) * ((order[i] * 7) % 3) / 3);
      leaf(b, cx, cy, cx + Math.cos(a) * l, cy + Math.sin(a) * l, wd, rp);
    }
  }
  function stalk(b, x0, y0, x1, y1, rp, th) {
    b.line(x0, y0, x1, y1, rp[1], th || 2);
    b.line(x0, y0, x1, y1, rp[2], 1);
  }
  function berry(b, cx, cy, r, rp) { b.ball(cx, cy, r, r, rp); if (r >= 2) b.px(Math.round(cx - r * 0.5), Math.round(cy - r * 0.5), rp[3]); }
  function seedsStage(b, c) {
    var pts = [[11, 42], [16, 40], [20, 43], [14, 44]], i;
    for (i = 0; i < pts.length; i++) { b.px(pts[i][0], pts[i][1], c); b.px(pts[i][0] + 1, pts[i][1], shade(c, -0.2)); b.px(pts[i][0], pts[i][1] + 1, P.e0); b.px(pts[i][0] + 1, pts[i][1] + 1, P.e0); }
  }
  function sproutStage(b, rp) {
    b.col(16, 39, 43, rp[1]); b.px(15, 43, rp[0]);
    leaf(b, 16, 39, 11, 35, 1.8, rp); leaf(b, 16, 39, 21, 34, 1.8, rp);
    b.outline(rp.o);
  }
  /* 地上爬的藤（西瓜、南瓜、冬瓜、地瓜） */
  function vines(b, st, rp, big) {
    var n = st === 2 ? 3 : 5;
    if (st >= 3) { b.line(5, 42, 27, 42, rp[0], 1); b.line(6, 41, 12, 38, rp[1], 1); b.line(26, 41, 21, 38, rp[1], 1); }
    if (st >= 3) { leaf(b, 8, 41, 3, 34, big ? 3.6 : 3, rp); leaf(b, 24, 41, 29, 34, big ? 3.6 : 3, rp); }
    leaf(b, 14, 42, 9, 36 - (st > 2 ? 2 : 0), big ? 3.6 : 3, rp); leaf(b, 18, 42, 23, 35 - (st > 2 ? 2 : 0), big ? 3.6 : 3, rp);
    leaf(b, 16, 42, 16, 34 - (st > 2 ? 3 : 0), big ? 3.4 : 2.8, rp);
    if (n > 3) { leaf(b, 12, 43, 5, 42, 2.4, rp); leaf(b, 20, 43, 27, 42, 2.4, rp); }
  }
  var CROP_DRAW = {
    turnip: function (b, st) {
      var W2 = R4(P.n2, P.n3, P.n4, P.n4, hex('#6f7db3'));
      if (st === 4) { b.ball(16, 39.5, 7.5, 6, W2); b.row(34, 13, 18, P.pk2); b.row(35, 11, 20, P.pk2); b.row(36, 10, 14, P.pk3); b.row(36, 15, 22, P.pk2); b.px(22, 37, P.pk1); b.px(23, 38, P.pk1); b.px(11, 38, P.n4); b.px(16, 46, P.n2); }
      fan(b, 16, st === 4 ? 34 : 43, st === 2 ? 3 : 5, st === 2 ? 8 : st === 3 ? 13 : 14, st === 2 ? 2 : 2.6, LEAF_L, -150, -30, 0.2);
    },
    potato: function (b, st) {
      if (st === 2) { clump(b, 16, 38, 6, 5, LEAF, 1); clump(b, 13, 37, 3, 3, LEAF, 2); }
      else { clump(b, 16, 35, 10, 8, LEAF, 0); clump(b, 11, 34, 6, 6, LEAF, 1); clump(b, 21, 33, 6, 6, LEAF, 1); clump(b, 16, 29, 6, 5, LEAF, 1); clump(b, 13, 30, 4, 3, LEAF, 2); leafMarks(b, LEAF, 5, 24, 6, 24, 26, 42); }
      if (st === 4) {
        b.stamp(9, 28, ['.w.', 'wyw', '.w.'], { w: P.n4, y: P.y2 }); b.stamp(19, 26, ['.w.', 'wyw', '.w.'], { w: P.n4, y: P.y2 }); b.stamp(15, 33, ['.w.', 'wyw', '.w.'], { w: P.pu3, y: P.y2 });
        b.ball(9, 43, 3.5, 2.8, TAN); b.ball(23, 43.5, 3.2, 2.5, TAN); b.px(8, 42, P.sd3); b.px(10, 44, TAN[0]);
      }
    },
    tulip: function (b, st) {
      var cols = [RED, PINK, YELLOW], xs = [9, 16, 23], hs = [24, 20, 26], i;
      fan(b, 16, 44, st === 2 ? 3 : 5, st === 2 ? 9 : 14, 2.2, LEAF_L, -140, -40, 0.25);
      if (st >= 3) for (i = 0; i < 3; i++) {
        stalk(b, 16 + (xs[i] - 16) * 0.3, 43, xs[i], hs[i] + 3, LEAF_L, 1);
        if (st === 3) { b.rect(xs[i] - 1, hs[i], 3, 4, P.g3); b.px(xs[i], hs[i] - 1, P.g4); b.px(xs[i] + 1, hs[i] + 2, P.g1); }
        else { var c = cols[i]; b.rect(xs[i] - 2, hs[i] - 2, 5, 6, c[2]); b.px(xs[i] - 2, hs[i] - 3, c[2]); b.px(xs[i], hs[i] - 3, c[3]); b.px(xs[i] + 2, hs[i] - 3, c[1]); b.col(xs[i] - 2, hs[i] - 2, hs[i] + 2, c[3]); b.col(xs[i] + 2, hs[i] - 1, hs[i] + 3, c[1]); b.px(xs[i] - 2, hs[i] + 3, 0); b.px(xs[i] + 2, hs[i] + 3, 0); b.px(xs[i], hs[i], c[1]); b.px(xs[i], hs[i] + 1, c[1]); }
      }
    },
    strawberry: function (b, st) {
      if (st === 2) { fan(b, 16, 43, 3, 8, 2.8, LEAF, -150, -30); return; }
      fan(b, 16, 43, 5, 12, 3.4, LEAF, -170, -10, 0.2); fan(b, 16, 42, 3, 10, 3, LEAF_L, -130, -50);
      if (st === 3) { b.stamp(8, 33, ['.w.', 'wyw', '.w.'], { w: P.n4, y: P.y2 }); b.stamp(20, 31, ['.w.', 'wyw', '.w.'], { w: P.n4, y: P.y2 }); b.stamp(14, 28, ['.w.', 'wyw', '.w.'], { w: P.n4, y: P.y2 }); }
      if (st === 4) {
        var pos = [[7, 39], [13, 41], [20, 40], [25, 37], [16, 34]], i;
        for (i = 0; i < pos.length; i++) { var x = pos[i][0], y = pos[i][1]; b.stamp(x - 2, y - 2, ['.ggg.', 'rRrrd', 'rRrrd', '.rrd.', '..r..'], { g: P.g3, r: P.rd2, R: P.rd3, d: P.rd1 }); b.px(x, y, P.y3); b.px(x - 1, y + 1, P.y3); }
      }
      if (st === 5) { b.stamp(20, 33, ['.w.', 'wyw', '.w.'], { w: P.n4, y: P.y2 }); }
    },
    cabbage: function (b, st) {
      var D2 = R4(P.g0, P.g1, P.g2, P.g3, hex('#1f3d38')), H = R4(P.g2, P.g3, P.g4, P.g5, P.g1);
      if (st === 2) { fan(b, 16, 43, 4, 8, 3, D2, -160, -20); return; }
      fan(b, 16, 43, 5, st === 3 ? 12 : 14, 4.4, D2, -175, -5);
      if (st === 3) { fan(b, 16, 42, 3, 9, 3.6, LEAF_L, -130, -50); b.ball(16, 38, 4, 3.5, H); }
      else { b.ball(16, 35, 9, 8, H); b.line(16, 28, 15, 41, P.g3); b.line(11, 31, 9, 38, P.g3); b.line(21, 31, 23, 39, P.g2); b.px(13, 30, P.g5); b.px(12, 31, P.g5); b.px(18, 36, P.g3); leaf(b, 9, 43, 4, 36, 2.6, D2); leaf(b, 23, 43, 28, 37, 2.6, D2); }
    },
    tomato: function (b, st) {
      var h = st === 2 ? 14 : 32, ys, i;
      b.rect(15, 44 - h, 2, h, P.wd3); b.col(16, 44 - h, 43, P.wd1);
      if (st === 2) { fan(b, 17, 41, 3, 8, 2.4, LEAF, -150, -30); return; }
      // 沿著支柱一層一層的葉子
      b.line(18, 43, 18, 16, P.g1, 1);
      ys = [40, 33, 26, 19];
      for (i = 0; i < ys.length; i++) { leaf(b, 18, ys[i], 6 + i, ys[i] - 4 + (i % 2), 3.2 - i * 0.2, i % 2 ? LEAF_L : LEAF); leaf(b, 18, ys[i] - 2, 27 - i, ys[i] - 7 + (i % 2), 3.2 - i * 0.2, i % 2 ? LEAF : LEAF_L); }
      leaf(b, 18, 16, 17, 9, 2.4, LEAF_L); leaf(b, 18, 37, 12, 41, 2, LEAF); leaf(b, 18, 30, 25, 34, 2, LEAF);
      if (st === 4) { berry(b, 10, 39, 3.6, RED); berry(b, 23, 35, 3.6, RED); berry(b, 12, 28, 3.2, RED); berry(b, 22, 23, 2.8, ORANGE); b.px(10, 35, P.g3); b.px(23, 31, P.g3); b.px(12, 24, P.g3); b.px(22, 20, P.g3); }
      if (st === 5) { berry(b, 22, 24, 2, LEAF_L); berry(b, 11, 37, 2.2, LEAF_L); b.stamp(22, 33, ['.y.', 'yoy', '.y.'], { y: P.y3, o: P.y1 }); }
    },
    blueberry: function (b, st) {
      var L = LEAF_D;
      if (st === 2) { stalk(b, 16, 43, 16, 36, TAN, 1); clump(b, 16, 35, 5, 4, L, 1); return; }
      b.line(16, 43, 13, 36, P.wd1, 2); b.line(16, 43, 20, 36, P.wd1, 1);
      clump(b, 16, 30, 11, 9, L, 0); clump(b, 10, 30, 6, 6, L, 1); clump(b, 22, 29, 6, 6, L, 1); clump(b, 16, 24, 7, 6, L, 1); clump(b, 13, 23, 4, 3, L, 2);
      leafMarks(b, L, 44, 26, 5, 17, 27, 38);
      if (st === 4) { var pos = [[8, 31], [11, 33], [9, 35], [21, 27], [24, 29], [22, 31], [15, 26], [17, 34], [15, 36], [19, 36]], i; for (i = 0; i < pos.length; i++) { b.rect(pos[i][0], pos[i][1], 2, 2, P.b2); b.px(pos[i][0], pos[i][1], P.b3); b.px(pos[i][0] + 1, pos[i][1] + 1, P.b1); } }
    },
    sunflower: function (b, st) {
      var h = st === 2 ? 12 : st === 3 ? 26 : 30, top = 44 - h;
      stalk(b, 16, 43, 16, top, LEAF_L, 2);
      leaf(b, 16, 38, 9, 33, 3, LEAF); leaf(b, 17, 36, 24, 31, 3, LEAF);
      if (st >= 3) { leaf(b, 16, 30, 8, 25, 3.2, LEAF); leaf(b, 17, 27, 25, 22, 3.2, LEAF); }
      if (st === 2) { leaf(b, 16, top, 13, top - 3, 1.5, LEAF_L); leaf(b, 16, top, 20, top - 3, 1.5, LEAF_L); }
      if (st === 3) { b.ball(16, top - 1, 4, 4, LEAF_L); b.px(14, top - 5, P.g3); b.px(18, top - 5, P.g2); b.px(16, top - 6, P.g4); }
      if (st === 4) {
        var cx = 16, cy = 12, i, a;
        for (i = 0; i < 14; i++) { a = i / 14 * Math.PI * 2; leaf(b, cx + Math.cos(a) * 4, cy + Math.sin(a) * 4, cx + Math.cos(a) * 10.5, cy + Math.sin(a) * 10.5, 1.7, YELLOW); }
        b.ball(cx, cy, 5.5, 5.5, R4(P.wd0, P.wd1, P.wd2, P.wd3)); b.px(14, 10, P.wd3); b.px(17, 13, P.wd0); b.px(15, 14, P.wd0); b.px(18, 10, P.wd1); b.px(13, 13, P.wd3);
      }
    },
    corn: function (b, st) {
      var h = st === 2 ? 14 : 34, top = 44 - h;
      stalk(b, 16, 43, 16, top, LEAF_L, 2);
      if (st === 2) { leaf(b, 16, 38, 9, 31, 2, LEAF_L); leaf(b, 16, 36, 23, 29, 2, LEAF_L); return; }
      leaf(b, 16, 38, 6, 34, 2.4, LEAF); leaf(b, 16, 34, 27, 30, 2.4, LEAF); leaf(b, 16, 28, 5, 22, 2.4, LEAF_L); leaf(b, 16, 24, 27, 18, 2.4, LEAF_L); leaf(b, 16, 18, 9, 11, 2, LEAF_L); leaf(b, 16, 16, 23, 10, 2, LEAF_L);
      if (st === 4) {
        // 玉米穗：黃色顆粒、綠色苞葉
        var ear = function (x, y, fl) { b.rect(x, y, 5, 10, P.y2); b.col(x + (fl ? 4 : 0), y, y + 9, fl ? P.y1 : P.y3); b.row(y, x + 1, x + 3, P.y3); for (var k = 1; k < 10; k += 2) { b.px(x + 1, y + k, P.y1); b.px(x + 3, y + k + 1, P.y1); } b.rect(x - 1, y + 6, 7, 5, P.g3); b.px(x + 2, y + 5, P.g3); b.row(y + 10, x, x + 4, P.g1); b.px(x + 2, y - 1, P.cream); b.px(x + (fl ? 1 : 3), y - 2, P.sd2); };
        ear(8, 22, false); ear(19, 27, true);
      }
      if (st >= 4) { b.px(16, top - 1, P.y3); b.px(15, top - 2, P.y2); b.px(17, top - 3, P.y3); b.px(16, top - 4, P.y2); b.px(14, top, P.y2); b.px(18, top - 1, P.y2); }
    },
    melon: function (b, st) {
      vines(b, st, LEAF, true);
      if (st === 4) {
        var M = R4(hex('#1f4a3a'), hex('#2f6b45'), P.g2, P.g4, hex('#173430'));
        b.ball(16, 36, 10, 8.5, M);
        var x, y, c; for (y = 27; y < 45; y++) for (x = 6; x < 27; x++) { c = b.get(x, y); if (c === M[2] || c === M[1] || c === M[3] || c === M[0]) { var u = (x - 16) / 10, v = (y - 36) / 8.5, s = Math.round((u / Math.sqrt(Math.max(0.05, 1 - v * v))) * 3.2 + 8 + ((y % 3 === 0) ? 0.5 : 0)); if (s % 2 === 0) b.px(x, y, c === M[3] ? M[2] : c === M[2] ? M[0] : c === M[1] ? M[0] : M.o); } }
        b.px(12, 31, P.g5); b.px(11, 32, P.g5); b.px(16, 27, P.wd2); b.px(17, 26, P.g2);
        leaf(b, 6, 44, 1, 39, 2.6, LEAF); leaf(b, 26, 44, 31, 40, 2.6, LEAF);
      }
    },
    eggplant: function (b, st) {
      if (st === 2) { stalk(b, 16, 43, 16, 37, PURPLE, 1); fan(b, 16, 38, 3, 8, 2.6, LEAF, -150, -30); return; }
      stalk(b, 16, 43, 16, 20, PURPLE, 2);
      leaf(b, 16, 36, 5, 31, 3.8, LEAF); leaf(b, 16, 34, 27, 29, 3.8, LEAF); leaf(b, 16, 28, 6, 22, 3.6, LEAF_L); leaf(b, 16, 26, 26, 20, 3.6, LEAF); leaf(b, 16, 21, 11, 13, 3, LEAF_L); leaf(b, 16, 21, 21, 13, 3, LEAF); leaf(b, 16, 20, 16, 11, 2.6, LEAF_L);
      b.line(16, 36, 8, 32, P.pu1); b.line(16, 34, 24, 30, P.pu1); b.line(16, 28, 9, 24, P.pu1);
      var egg = function (x, y) { b.ball(x, y + 4, 3, 5, PURPLE); b.px(x - 2, y + 2, P.pu3); b.px(x - 2, y + 3, P.pu3); b.rect(x - 2, y - 2, 4, 2, P.g3); b.px(x - 1, y - 3, P.g1); b.px(x, y, P.g2); };
      if (st === 4) { egg(9, 34); egg(23, 33); egg(15, 30); }
      if (st === 5) { b.stamp(20, 30, ['.p.', 'pyp', '.p.'], { p: P.pu3, y: P.y2 }); b.stamp(9, 33, ['.p.', 'pyp', '.p.'], { p: P.pu3, y: P.y2 }); }
    },
    sweetpotato: function (b, st) {
      var L = R4(hex('#2c4a46'), P.g1, hex('#6a9a5a'), P.g3, hex('#1f3338'));
      vines(b, st, L, false);
      if (st >= 3) { b.px(9, 36, P.pu2); b.px(23, 35, P.pu2); b.px(16, 33, P.pu2); b.px(4, 36, P.pu2); }
      if (st === 4) { var SP = R4(hex('#6e2f4a'), hex('#9a4460'), hex('#c06078'), hex('#e08f98'), hex('#4a2238')); b.ball(11, 43, 4.5, 3, SP); b.ball(21, 43.5, 4, 2.6, SP); b.px(8, 42, SP[3]); b.px(15, 43, SP[0]); b.px(19, 44, SP[0]); b.px(14, 44, P.wd1); }
    },
    grape: function (b, st) {
      // 棚架
      b.rect(5, 16, 2, 28, P.wd2); b.col(5, 16, 43, P.wd3); b.rect(25, 16, 2, 28, P.wd1); b.col(25, 16, 43, P.wd2); b.rect(3, 15, 26, 2, P.wd2); b.row(15, 3, 28, P.wd4);
      if (st === 2) { stalk(b, 8, 43, 8, 30, TAN, 1); leaf(b, 8, 34, 12, 30, 2, LEAF); leaf(b, 8, 30, 5, 26, 2, LEAF); return; }
      b.line(8, 43, 9, 18, P.wd1, 1); b.line(9, 18, 26, 17, P.wd1, 1);
      clump(b, 10, 15, 6, 5, LEAF, 1); clump(b, 18, 14, 6, 5, LEAF, 1); clump(b, 25, 16, 5, 4, LEAF, 0); clump(b, 14, 12, 5, 3, LEAF, 2); clump(b, 8, 22, 4, 4, LEAF, 0);
      leafMarks(b, LEAF, 72, 14, 4, 9, 29, 20);
      if (st === 4) { var bunch = function (x, y) { var rows = [[-2, 2], [-3, 3], [-2, 2], [-1, 1], [0, 0]], j, i; for (j = 0; j < rows.length; j++) for (i = rows[j][0]; i <= rows[j][1]; i++) b.rect(x + i, y + j * 2, 1, 2, ((i + j) & 1) ? P.pu2 : P.pu1); b.px(x - 2, y, P.pu3); b.px(x - 1, y + 2, P.pu3); b.px(x + 2, y + 4, P.pu0); b.px(x, y + 8, P.pu0); b.px(x, y - 1, P.wd1); };
        bunch(11, 21); bunch(20, 20); bunch(15, 26); }
    },
    pumpkin: function (b, st) {
      vines(b, st, LEAF, true);
      if (st === 4) {
        b.ball(16, 37, 10.5, 7.5, ORANGE);
        var x, y, c; for (y = 29; y < 45; y++) for (x = 5; x < 28; x++) { c = b.get(x, y); if (c === ORANGE[2] || c === ORANGE[3] || c === ORANGE[1]) { var u = (x - 16) / 10.5, v = (y - 37) / 7.5, s = u / Math.sqrt(Math.max(0.05, 1 - v * v)); if (Math.abs(Math.abs(s) - 0.36) < 0.07 || Math.abs(Math.abs(s) - 0.78) < 0.05) b.px(x, y, c === ORANGE[1] ? ORANGE[0] : ORANGE[1]); } }
        b.px(11, 32, hex('#fde2a0')); b.px(10, 33, hex('#fde2a0')); b.rect(15, 27, 3, 3, P.g1); b.px(15, 27, P.g3); b.px(18, 26, P.g1); b.px(19, 25, P.g2);
        leaf(b, 5, 44, 1, 39, 2.6, LEAF); leaf(b, 27, 44, 31, 40, 2.6, LEAF);
      }
    },
    spinach: function (b, st) {
      var L = LEAF_D;
      fan(b, 16, 44, st === 2 ? 3 : st === 3 ? 5 : 7, st === 2 ? 8 : st === 3 ? 12 : 16, st === 4 ? 3.6 : 2.8, L, -165, -15, 0.2);
      if (st === 4) { fan(b, 16, 43, 3, 12, 3.2, LEAF, -125, -55); b.line(16, 42, 16, 33, P.g3); b.line(15, 42, 10, 34, P.g2); b.line(17, 42, 22, 34, P.g2); }
    },
    daikon: function (b, st) {
      var base = st === 4 ? 35 : 43;
      if (st === 4) { b.poly([11, 36, 13, 33, 20, 33, 22, 36, 21, 46, 12, 46], P.n4); b.poly([18, 33, 20, 33, 22, 36, 21, 46, 18, 46], P.n3); b.col(21, 37, 45, P.n2); b.row(33, 13, 19, P.g4); b.row(34, 12, 20, hex('#cfe6b0')); b.row(35, 12, 15, hex('#e6f2d0')); b.px(14, 39, P.n3); b.px(15, 39, P.n3); b.px(13, 42, P.n3); b.px(17, 43, P.n2); }
      var n = st === 2 ? 3 : 5, len = st === 2 ? 9 : 15, i, a;
      for (i = 0; i < n; i++) {
        a = (-150 + 120 * (n === 1 ? 0.5 : i / (n - 1))) * Math.PI / 180;
        var x1 = 16 + Math.cos(a) * len, y1 = base + Math.sin(a) * len, k;
        b.line(16, base, x1, y1, P.g3, 1);
        for (k = 0.35; k <= 1; k += 0.2) { var px = 16 + Math.cos(a) * len * k, py = base + Math.sin(a) * len * k; b.rect(Math.round(px) - 1, Math.round(py) - 1, 3, 2, i % 2 ? P.g2 : P.g3); b.px(Math.round(px) + 1, Math.round(py), P.g1); }
      }
    },
    snowdrop: function (b, st) {
      var L = R4(hex('#2c5a58'), hex('#3f7f6c'), hex('#5fa07c'), hex('#8fc59a'), hex('#1f3d44'));
      fan(b, 16, 44, st === 2 ? 3 : 5, st === 2 ? 9 : 13, 1.6, L, -140, -40, 0.2);
      if (st >= 3) {
        var xs = [9, 16, 23], hs = [27, 22, 26], i;
        for (i = 0; i < 3; i++) {
          b.line(16 + (xs[i] - 16) * 0.3, 43, xs[i], hs[i], L[2], 1); b.px(xs[i] + 1, hs[i], L[2]); b.px(xs[i] + 2, hs[i] + 1, L[1]);
          if (st === 3) { b.rect(xs[i] + 1, hs[i] + 2, 2, 3, P.n3); b.px(xs[i] + 1, hs[i] + 2, P.n4); }
          else { b.stamp(xs[i], hs[i] + 2, ['.gg..', 'wwww.', 'wwwnn', 'wwwnn', 'w.w.n'], { g: L[3], w: P.n4, n: P.n2 }); }
        }
      }
    },
    wintermelon: function (b, st) {
      var L = R4(hex('#2c5a58'), hex('#3f7f6c'), hex('#5fa07c'), hex('#8fc59a'), hex('#1f3d44'));
      vines(b, st, L, true);
      if (st === 4) {
        var M = R4(hex('#4a7a6a'), hex('#6fa588'), hex('#9cc9a4'), hex('#d5ecd0'), hex('#2c4f4c'));
        b.ball(16, 38, 12, 6.5, M); b.row(33, 9, 16, P.n4); b.px(8, 34, P.n4); b.px(7, 35, P.n4); b.px(19, 34, M[3]); b.px(21, 35, M[3]); b.px(12, 37, M[3]); b.px(24, 40, M[0]);
        b.rect(3, 36, 2, 3, P.wd2); b.px(2, 35, L[2]); b.px(3, 34, L[2]);
      }
    }
  };
  var SEED_COL = { turnip: P.sd3, potato: P.sd2, tulip: P.wd3, strawberry: P.y3, cabbage: P.sd3, tomato: P.y3, blueberry: P.pu3, sunflower: P.r4, corn: P.y2, melon: P.r3, eggplant: P.sd3, sweetpotato: P.pk2, grape: P.pu3, pumpkin: P.cream, spinach: P.g4, daikon: P.sd3, snowdrop: P.n4, wintermelon: P.cream };
  function buildCrop(id, stage) {
    var fn = CROP_DRAW[id], b, data = root.FarmData && root.FarmData.CROPS[id];
    if (!fn) return null;
    if (stage < 0) stage = 0;
    if (stage > 5 || (stage === 5 && data && !data.regrow)) stage = 4;
    b = new Buf(32, 48);
    if (stage === 0) { seedsStage(b, SEED_COL[id] || P.sd3); return b; }
    if (stage === 1) { sproutStage(b, id === 'spinach' || id === 'blueberry' ? LEAF_D : id === 'snowdrop' || id === 'wintermelon' ? R4(hex('#2c5a58'), hex('#3f7f6c'), hex('#5fa07c'), hex('#8fc59a'), hex('#1f3d44')) : LEAF_L); if (id === 'grape') { b.rect(5, 26, 2, 18, P.wd2); b.col(5, 26, 43, P.wd3); b.px(4, 44, P.wd0); } return b; }
    fn(b, stage);
    b.outline(null, -0.55);
    return b;
  }

  /* ───────────── 物品圖示（32×32，透明底，主體約 24×24） ───────────── */
  var METAL = R4(P.r0, P.r1, P.r3, P.r4, hex('#34304a'));
  function handle(b, x0, y0, x1, y1) { b.line(x0, y0, x1, y1, P.wd2, 3); b.line(x0 - 1, y0 - 1, x1 - 1, y1 - 1, P.wd4, 1); b.line(x0 + 1, y0 + 1, x1 + 1, y1 + 1, P.wd1, 1); }
  /* 碗：soup＝湯色（色階），top(b)＝加料 */
  function bowl(b, soup, rp, top, steam) {
    rp = rp || R4(hex('#7a3a3a'), P.rd1, hex('#c9584a'), P.rd3, hex('#4a2230'));
    b.poly([4, 15, 28, 15, 24, 26, 8, 26], rp[2]); b.poly([4, 15, 9, 15, 11, 26, 8, 26], rp[3]); b.poly([22, 15, 28, 15, 24, 26, 20, 26], rp[1]);
    b.rect(10, 26, 12, 2, rp[1]); b.row(27, 10, 21, rp[0]); b.row(20, 9, 22, rp[1]);
    b.ell(16, 14.5, 12.5, 4.5, rp[3]); b.ell(16, 14.5, 11, 3.4, soup[2]); b.row(12, 8, 18, soup[3]); b.row(17, 12, 24, soup[1]);
    if (top) top(b);
    if (steam) { b.px(11, 6, P.n4); b.px(12, 5, P.n4); b.px(12, 4, P.n3); b.px(11, 3, P.n4); b.px(20, 7, P.n4); b.px(21, 6, P.n4); b.px(21, 5, P.n3); b.px(20, 4, P.n4); }
  }
  function plate(b) { b.ell(16, 21, 13.5, 6.5, P.n2); b.ell(16, 20, 13.5, 6.5, P.n4); b.ell(16, 20, 10, 4.4, P.n3); b.row(16, 10, 20, P.n4); }
  /* 魚（頭朝左）。o：len 身長、h 半高、top 背色階、belly 腹色、tail、dorsal、mark(b, x0, x1, cy) */
  function fishShape(b, o) {
    var len = Math.min(24, Math.round(o.len * 1.14)), h = o.noScale ? o.h : Math.min(8, o.h * 1.2 + 0.3), cy = o.cy || 16, x0 = Math.round(15 - (len + 5) / 2), x1 = x0 + len, x, y, t, hh, v, top = o.top, belly = o.belly || P.n4, bellyD = o.bellyD || shade(belly, -0.14), c;
    // 尾巴
    var tw = o.tailW || 6, th = o.tailH || h * 0.95, tc = o.tailC || top[1];
    if (o.tail === 'fan') { b.poly([x1 - 2, cy, x1 + tw, cy - th - 1, x1 + tw + 1, cy, x1 + tw, cy + th + 1], tc); b.line(x1, cy, x1 + tw, cy - th + 1, shade(tc, 0.25)); b.line(x1, cy, x1 + tw, cy, shade(tc, -0.2)); }
    else if (o.tail === 'moon') { b.poly([x1 - 2, cy, x1 + tw, cy - th - 2, x1 + tw - 2, cy, x1 + tw, cy + th + 2], tc); }
    else { b.poly([x1 - 2, cy, x1 + tw, cy - th, x1 + tw - 2, cy, x1 + tw, cy + th], tc); b.line(x1, cy - 1, x1 + tw - 1, cy - th + 1, shade(tc, 0.25)); }
    // 背鰭、腹鰭
    var fc = o.finC || top[1];
    if (o.dorsal !== 0) { var dx0 = x0 + len * 0.38, dl = len * (o.dorsal || 0.3); b.poly([dx0, cy - h + 1, dx0 + dl * 0.35, cy - h - (o.dorsalH || 3), dx0 + dl, cy - h + 2], fc); }
    b.poly([x0 + len * 0.5, cy + h - 1, x0 + len * 0.62, cy + h + 2, x0 + len * 0.7, cy + h - 2], fc);
    for (x = x0; x <= x1; x++) {
      t = (x - x0) / len;
      hh = h * Math.pow(Math.sin(Math.PI * Math.pow(t, o.nose || 0.6)), 0.7) + (o.ped || 1) * t + 0.4;
      for (y = Math.floor(cy - hh); y <= Math.ceil(cy + hh); y++) {
        v = (y + 0.5 - cy) / hh;
        if (v < -1 || v > 1) continue;
        c = v < -0.5 ? top[1] : v < 0.05 ? top[2] : v < 0.6 ? belly : bellyD;
        if (v < -0.2 && v > -0.5 && t > 0.15 && t < 0.7 && ((x + y) % 2 === 0)) c = top[3];
        b.px(x, y, c);
      }
    }
    if (o.mark) o.mark(b, x0, x1, cy, h);
    // 眼睛、鰓、胸鰭
    b.px(x0 + 3, cy - 1, P.ink); b.px(x0 + 3, cy - 2, o.eyeC || P.n4); b.px(x0 + 2, cy - 1, o.eyeC || P.n4);
    if (len > 14) { b.px(x0 + Math.round(len * 0.27), cy, top[1]); b.px(x0 + Math.round(len * 0.27), cy + 1, top[1]); b.px(x0 + Math.round(len * 0.27) - 1, cy - 1, top[1]); }
    b.px(x0 + Math.round(len * 0.36), cy + 1, fc); b.px(x0 + Math.round(len * 0.36) + 1, cy + 2, fc);
  }
  var FISH_DEF = {
    crucian: { len: 18, h: 5.5, top: R4(hex('#4a5540'), hex('#66704c'), hex('#8f9868'), hex('#b9bf8a')), belly: P.cream, tail: 'fork' },
    minnow: { len: 16, h: 3, top: R4(P.r0, hex('#56708a'), hex('#86a6b6'), P.w3), belly: P.n4, tailH: 3.5, mark: function (b, x0, x1, cy) { b.row(cy, x0 + 4, x1 - 1, hex('#3d4f6a')); } },
    goldfish: { len: 12, h: 5, top: R4(P.rd0, P.rd1, P.rd2, hex('#f6b06a')), belly: hex('#fbd9a0'), tail: 'fan', tailW: 9, tailH: 7, tailC: P.rd2, finC: P.rd2, dorsalH: 4 },
    koi: { len: 20, h: 5, top: R4(P.n1, P.n2, P.n4, P.n4), belly: P.n4, bellyD: P.n2, tailC: P.n2, finC: P.n2, mark: function (b, x0, x1, cy) { b.ell(x0 + 7, cy - 2, 3.4, 2.6, P.rd2); b.ell(x0 + 14, cy - 1, 3, 3.2, hex('#ee9d45')); b.px(x0 + 6, cy - 3, P.rd3); b.rect(x0 + 17, cy - 3, 2, 2, P.ink); b.px(x0 + 10, cy + 1, P.ink); b.px(x1 + 3, cy - 2, P.rd2); b.px(x1 + 4, cy - 3, P.rd2); } },
    trout: { len: 20, h: 4.5, top: R4(hex('#3a4a48'), hex('#58705e'), hex('#84a07a'), hex('#b4c99a')), belly: P.n3, mark: function (b, x0, x1, cy) { b.row(cy, x0 + 5, x1 - 2, P.pk2); b.row(cy + 1, x0 + 7, x1 - 4, P.pk3); var i; for (i = 0; i < 6; i++) b.px(x0 + 6 + i * 2 + (i % 2), cy - 2 - (i % 2), hex('#33403a')); } },
    ayu: { len: 19, h: 3.5, top: R4(hex('#4a5238'), hex('#6f7848'), hex('#a3a862'), hex('#d0d28a')), belly: P.cream, mark: function (b, x0, x1, cy) { b.rect(x0 + 6, cy - 1, 3, 2, P.y2); b.px(x0 + 7, cy - 1, P.y3); }, finC: P.y1 },
    catfish: { len: 21, h: 5, nose: 0.42, ped: 0.3, top: R4(hex('#2e2a36'), hex('#4a4350'), hex('#6c6470'), hex('#8f8890')), belly: hex('#d9cfc0'), tail: 'fan', tailW: 4, tailH: 3, dorsal: 0.15, mark: function (b, x0, x1, cy) { b.line(x0, cy + 1, x0 - 3, cy + 4, P.inkBrown); b.line(x0, cy - 1, x0 - 3, cy - 4, P.inkBrown); b.line(x0 + 1, cy + 2, x0 - 1, cy + 6, P.inkBrown); b.px(x0 + 9, cy - 2, hex('#2e2a36')); b.px(x0 + 13, cy - 1, hex('#2e2a36')); } },
    salmon: { len: 22, h: 5, top: R4(hex('#3d4660'), hex('#5f6a86'), hex('#96a0b4'), P.n3), belly: hex('#f4d0c8'), bellyD: P.pk2, mark: function (b, x0, x1, cy) { var i; for (i = 0; i < 5; i++) b.px(x0 + 7 + i * 3, cy - 3 + (i % 2), hex('#2e3550')); b.row(cy + 1, x0 + 6, x1 - 3, hex('#f0a898')); } },
    smelt: { len: 14, h: 2.6, top: R4(hex('#6a6a58'), hex('#9a9a78'), hex('#cfcba0'), P.cream), belly: P.n4, tailH: 3, mark: function (b, x0, x1, cy) { b.row(cy, x0 + 4, x1 - 1, P.n3); } },
    icefish: { len: 17, h: 3.5, top: R4(P.n1, hex('#a9c4e8'), hex('#cfe4f6'), P.n4), belly: P.n4, bellyD: P.n2, tailC: hex('#a9c4e8'), finC: hex('#a9c4e8'), mark: function (b, x0, x1, cy) { b.px(x0 + 8, cy - 1, P.n4); b.px(x0 + 9, cy, P.w3); b.px(x0 + 12, cy - 1, P.w3); b.px(x0 + 6, cy - 6, P.n4); b.px(x0 + 5, cy - 5, P.n4); b.px(x0 + 7, cy - 5, P.n4); b.px(x0 + 6, cy - 4, P.n4); } },
    sardine: { len: 16, h: 3, top: R4(hex('#24386a'), P.b1, hex('#5a78b8'), P.b3), belly: P.n4, tailH: 3.5, mark: function (b, x0, x1, cy) { var i; for (i = 0; i < 5; i++) b.px(x0 + 5 + i * 2, cy, hex('#24386a')); } },
    mackerel: { len: 20, h: 4, top: R4(hex('#1f4a55'), hex('#2f7078'), hex('#4f9a9a'), hex('#8fcfc0')), belly: P.n4, mark: function (b, x0, x1, cy) { var i; for (i = 0; i < 7; i++) { b.px(x0 + 5 + i * 2, cy - 3 + (i % 2), hex('#173844')); b.px(x0 + 6 + i * 2, cy - 2 + (i % 2), hex('#173844')); } } },
    seabream: { len: 17, h: 7, nose: 0.5, top: R4(P.rd0, hex('#c0504a'), hex('#e8807a'), hex('#f8b8a8')), belly: hex('#fbe0d8'), bellyD: P.pk3, dorsal: 0.5, dorsalH: 3, finC: P.rd1, tailC: P.rd1, mark: function (b, x0, x1, cy) { b.px(x0 + 8, cy - 3, P.b3); b.px(x0 + 11, cy - 4, P.b3); b.px(x0 + 12, cy - 1, P.b3); } },
    tuna: { len: 23, h: 6.5, nose: 0.55, ped: 0.2, top: R4(hex('#1a2448'), hex('#28386a'), hex('#3f5490'), hex('#6a84b8')), belly: P.n3, bellyD: P.r3, tail: 'moon', tailW: 5, tailH: 6, tailC: hex('#28386a'), dorsalH: 4, mark: function (b, x0, x1, cy, h) { var i; for (i = 0; i < 3; i++) { b.px(x1 - 3 - i * 2, cy - 2 + (i > 1 ? -1 : 0), P.y2); b.px(x1 - 3 - i * 2, cy + 2 + (i > 1 ? 1 : 0), P.y2); } b.row(cy, x0 + 6, x1 - 5, hex('#8fa8d0')); } },
    sakurafish: { len: 20, h: 4.5, top: R4(hex('#5a4a66'), hex('#8a7494'), hex('#c4a8c0'), P.pk3), belly: P.n4, bellyD: P.pk3, finC: P.pk1, tailC: P.pk1, mark: function (b, x0, x1, cy) { var i; for (i = 0; i < 4; i++) { b.rect(x0 + 6 + i * 4, cy - 1, 2, 3, P.pk2); b.px(x0 + 6 + i * 4, cy - 1, P.pk1); } } },
    moonkoi: { len: 20, h: 5, top: R4(hex('#3d4f8f'), hex('#6c84c8'), hex('#a9c0f0'), P.n4), belly: P.n4, bellyD: hex('#cfe0fa'), tailC: hex('#8fa8e0'), finC: hex('#8fa8e0'), tail: 'fan', tailW: 7, tailH: 6, eyeC: P.y3, mark: function (b, x0, x1, cy) { b.stamp(x0 + 9, cy - 3, ['.yy.', 'yy..', 'yy..', '.yy.'], { y: P.y3 }); b.px(x0 + 15, cy, P.y3); b.px(x0 + 4, cy - 7, P.cream); b.px(x1 + 4, cy + 7, P.cream); b.px(x0 + 17, cy - 7, P.y3); } }
  };
  var ICONS = {
    /* 工具 */
    hoe: function (b) { handle(b, 6, 27, 22, 9); b.poly([18, 4, 27, 9, 26, 12, 23, 11, 17, 17, 14, 14, 20, 8, 17, 6], METAL[2]); b.line(18, 5, 26, 9, METAL[3]); b.line(15, 15, 20, 10, METAL[3]); b.line(17, 16, 22, 11, METAL[1]); },
    can: function (b) {
      var m = R4(hex('#2f5f78'), hex('#4a86a0'), hex('#6fb0c0'), hex('#a8dcdc'), hex('#1f3d55'));
      b.rect(9, 12, 13, 14, m[2]); b.rect(9, 12, 3, 14, m[3]); b.rect(19, 12, 3, 14, m[1]); b.row(25, 9, 21, m[0]); b.rect(8, 11, 15, 2, m[3]); b.row(12, 9, 21, m[1]); b.row(18, 12, 18, m[1]);
      b.line(22, 20, 28, 11, m[1], 2); b.line(22, 19, 27, 11, m[2], 1); b.rect(26, 8, 4, 3, m[2]); b.row(8, 26, 29, m[3]); b.px(30, 7, P.w3); b.px(29, 5, P.w4); b.px(31, 10, P.w3);
      b.line(9, 14, 4, 12, m[1], 1); b.line(4, 12, 4, 20, m[1], 1); b.line(4, 20, 9, 22, m[1], 1); b.line(5, 13, 5, 19, m[3], 1);
      b.line(11, 11, 14, 6, m[1], 1); b.line(14, 6, 19, 6, m[2], 1); b.line(19, 6, 21, 11, m[1], 1);
    },
    axe: function (b) { handle(b, 7, 27, 21, 8); b.poly([16, 5, 24, 3, 28, 9, 27, 16, 22, 13, 19, 12], METAL[2]); b.poly([24, 3, 28, 9, 27, 16, 25, 10], METAL[3]); b.line(17, 6, 23, 4, METAL[3]); b.line(19, 12, 22, 13, METAL[1]); b.line(20, 8, 23, 10, METAL[1]); },
    pick: function (b) { handle(b, 7, 27, 20, 10); b.poly([8, 8, 14, 5, 22, 6, 27, 11, 28, 17, 24, 12, 19, 10, 13, 9], METAL[2]); b.line(9, 8, 14, 5, METAL[3]); b.line(14, 5, 22, 6, METAL[3]); b.line(22, 7, 27, 12, METAL[3]); b.line(13, 9, 19, 10, METAL[1]); b.line(19, 10, 24, 12, METAL[1]); b.px(28, 17, METAL[1]); b.px(8, 8, METAL[3]); },
    scythe: function (b) { handle(b, 9, 28, 17, 8); b.poly([15, 6, 22, 4, 28, 7, 30, 13, 26, 10, 21, 9, 16, 10], METAL[2]); b.line(16, 6, 22, 4, METAL[3]); b.line(22, 4, 28, 7, METAL[3]); b.line(17, 10, 21, 9, METAL[1]); b.line(21, 9, 26, 10, METAL[1]); b.px(30, 13, METAL[3]); b.rect(15, 11, 4, 2, P.wd0); },
    rod: function (b) {
      b.line(4, 28, 26, 4, hex('#a3852e'), 2); b.line(4, 27, 25, 4, P.y2, 1); b.line(4, 28, 9, 23, P.wd1, 3); b.line(4, 27, 8, 23, P.wd3, 1);
      b.px(12, 19, P.g1); b.px(17, 14, P.g1); b.px(22, 8, P.g1);
      b.col(27, 4, 18, P.n2); b.px(26, 4, P.n2); b.rect(26, 19, 3, 3, P.rd2); b.rect(26, 22, 3, 2, P.n4); b.px(26, 19, P.rd3); b.px(27, 24, P.ink); b.px(27, 25, P.ink);
      b.ell(9, 21, 2.5, 2.5, P.r2); b.px(8, 20, P.r4); b.px(9, 21, P.r0);
    },
    /* 資源 */
    wood: function (b) {
      var lg = function (x, y) { b.rect(x, y, 16, 7, BARK[2]); b.row(y, x, x + 15, BARK[3]); b.rect(x, y + 5, 16, 2, BARK[1]); b.row(y + 3, x + 3, x + 9, BARK[1]); b.ell(x + 16, y + 3.5, 3, 3.5, P.wd4); b.ell(x + 16, y + 3.5, 1.6, 2, P.wd3); b.px(x + 16, y + 3, P.wd2); b.ell(x, y + 3.5, 1.5, 3.5, BARK[1]); };
      lg(5, 19); lg(11, 19); lg(8, 11); b.rect(5, 19, 6, 7, 0); lg(4, 19); lg(15, 19); lg(9, 11);
    },
    stone: function (b) { b.poly([4, 25, 4, 18, 9, 12, 17, 12, 20, 18, 19, 25], P.r2); b.poly([9, 12, 17, 12, 15, 16, 8, 17], P.r3); b.poly([17, 12, 20, 18, 19, 25, 15, 25, 15, 16], P.r1); b.line(9, 12, 16, 12, P.r4);
      b.poly([15, 26, 15, 16, 19, 9, 25, 8, 29, 15, 28, 26], P.r3); b.poly([19, 9, 25, 8, 24, 13, 18, 15], P.r4); b.poly([25, 8, 29, 15, 28, 26, 24, 26, 24, 13], P.r2); b.px(20, 20, P.r2); b.px(21, 21, P.r2); b.px(8, 21, P.r1); },
    fiber: function (b) { var g = LEAF_L; leaf(b, 16, 28, 6, 6, 2.2, g); leaf(b, 16, 28, 26, 7, 2.2, g); leaf(b, 16, 28, 11, 3, 2.2, LEAF); leaf(b, 16, 28, 21, 3, 2.2, LEAF); leaf(b, 16, 28, 16, 2, 2.4, g); b.rect(12, 20, 9, 3, P.sd2); b.row(20, 12, 20, P.sd3); b.row(22, 12, 20, P.sd1); b.px(21, 23, P.sd2); b.px(22, 24, P.sd1); },
    sap: function (b) { var a = R4(hex('#8a4a1e'), hex('#c97a2a'), hex('#eeaa3f'), hex('#fbdc8a'), hex('#5e3324')); b.ball(16, 19, 8, 8, a); b.poly([16, 3, 22, 14, 10, 14], a[2]); b.poly([16, 3, 17, 14, 10, 14], a[3]); b.poly([18, 8, 22, 14, 19, 14], a[1]); b.rect(12, 15, 2, 5, P.cream); b.px(13, 13, P.cream); b.px(19, 23, a[0]); },
    fert: function (b) { sackIcon(b, R4(hex('#6a4a35'), hex('#8f6a48'), hex('#b08a5e'), hex('#d0ae80'), hex('#3e2a2c')), function () { leaf(b, 16, 22, 11, 15, 2.2, LEAF_L); leaf(b, 16, 22, 21, 15, 2.2, LEAF_L); b.col(16, 18, 23, P.g1); }); },
    fert2: function (b) { sackIcon(b, R4(P.pu0, P.pu1, P.pu2, P.pu3, hex('#2a2044')), function () { b.stamp(12, 14, ['....y....', '....y....', '.yyyyyyy.', '..yyyyy..', '..yy.yy..', '.yy...yy.'], { y: P.y3 }); b.px(16, 17, P.cream); }); b.px(6, 8, P.y3); b.px(26, 12, P.y3); },
    sprinkler: function (b) { b.blit(sprinklerSprite().buf, 0, 1); },
    chest: function (b) { b.blit(chestSprite().buf, 0, 1); },
    scarecrow: function (b) { var s = scarecrowSprite(SEASONS.spring).buf, x, y; for (y = 0; y < 31; y++) for (x = 0; x < 32; x++) b.px(x, y + 1, s.get(x, y)); },
    bait: function (b) {
      var t = R4(hex('#2f5f78'), hex('#4a86a0'), hex('#6fb0c0'), hex('#a8dcdc'), hex('#1f3d55')), w = R4(P.pk0, P.pk1, P.pk2, P.pk3);
      b.rect(6, 15, 20, 12, t[2]); b.rect(6, 15, 3, 12, t[3]); b.rect(22, 15, 4, 12, t[1]); b.row(26, 7, 24, t[0]); b.px(6, 26, 0); b.px(25, 26, 0);
      b.ell(16, 15, 10, 3.6, t[3]); b.ell(16, 15, 8.6, 2.6, P.e1); b.row(14, 10, 15, P.e2);
      b.rect(10, 19, 12, 5, P.cream); b.row(23, 10, 21, P.sd2); b.stamp(12, 20, ['.ww...w', 'wwwwwww', '.ww...w'], { w: t[1] });
      // 兩條蚯蚓
      b.line(12, 14, 10, 8, w[2], 2); b.line(10, 8, 13, 5, w[2], 2); b.px(10, 7, w[3]); b.px(12, 11, w[1]); b.px(11, 13, w[3]);
      b.line(20, 15, 22, 10, w[2], 2); b.line(22, 10, 20, 7, w[2], 2); b.px(22, 9, w[3]); b.px(21, 13, w[1]);
    },
    /* 採集物 */
    wildonion: function (b) { leaf(b, 15, 20, 8, 4, 1.8, LEAF_L); leaf(b, 16, 20, 17, 2, 1.8, LEAF); leaf(b, 17, 20, 25, 5, 1.8, LEAF_L); b.ball(16, 23, 5.5, 5, WHITE); b.row(19, 14, 18, P.g5); b.px(13, 22, P.n4); b.px(15, 28, P.sd2); b.px(17, 29, P.sd2); b.px(16, 28, P.sd1); b.px(14, 29, P.sd1); },
    dandelion: function (b) { leaf(b, 16, 28, 5, 22, 2.5, LEAF); leaf(b, 16, 28, 27, 22, 2.5, LEAF); stalk(b, 16, 27, 16, 15, LEAF_L, 1); var i, a; for (i = 0; i < 12; i++) { a = i / 12 * 6.283; b.line(16, 11, 16 + Math.cos(a) * 7, 11 + Math.sin(a) * 7, i % 2 ? P.y2 : P.y3); } b.ell(16, 11, 4.5, 4.5, P.y2); b.ell(15.5, 10.5, 2.5, 2.5, P.y3); b.px(17, 13, P.y1); b.px(18, 12, P.y1); },
    sakura: function (b) { var i, a; for (i = 0; i < 5; i++) { a = (i / 5 * 360 - 90) * Math.PI / 180; var x = 16 + Math.cos(a) * 7, y = 16 + Math.sin(a) * 7; b.ball(x, y, 5, 5, R4(P.pk1, P.pk2, P.pk3, hex('#fff0f2'))); b.px(Math.round(16 + Math.cos(a) * 11.5), Math.round(16 + Math.sin(a) * 11.5), 0); } b.ell(16, 16, 2.5, 2.5, P.pk1); b.px(15, 15, P.y3); b.px(17, 16, P.y3); b.px(16, 17, P.y2); for (i = 0; i < 5; i++) { a = (i / 5 * 360 - 90) * Math.PI / 180; b.px(Math.round(15.5 + Math.cos(a) * 4.5), Math.round(15.5 + Math.sin(a) * 4.5), P.pk1); } },
    wildberry: function (b) { leaf(b, 16, 10, 7, 5, 3, LEAF); leaf(b, 17, 10, 26, 6, 3, LEAF); b.col(16, 6, 11, P.g1); var pos = [[13, 14], [19, 14], [10, 18], [16, 18], [22, 18], [13, 22], [19, 22], [16, 26]], i; for (i = 0; i < pos.length; i++) berry(b, pos[i][0], pos[i][1], 3.2, RED); },
    shell: function (b) { var s = R4(P.pk1, P.pk2, P.pk3, hex('#fff4f0'), hex('#8a4a66')); b.poly([16, 27, 3, 16, 5, 9, 11, 5, 21, 5, 27, 9, 29, 16], s[2]); b.poly([16, 27, 3, 16, 5, 9, 11, 5, 14, 5], s[3]); b.poly([16, 27, 29, 16, 27, 9, 24, 7], s[1]); var i; for (i = 0; i < 5; i++) b.line(16, 26, 6 + i * 5, 7 + Math.abs(i - 2) * 2, i > 2 ? s[0] : s[1]); b.rect(12, 25, 8, 4, s[2]); b.row(25, 12, 19, s[3]); b.row(28, 12, 19, s[1]); },
    mushroom: function (b) { var c = R4(hex('#5a3a2e'), hex('#86563a'), hex('#b07d4b'), hex('#d6a868'), hex('#3e2a2c')); b.ball(16, 14, 12, 8.5, c); b.rect(3, 16, 26, 8, 0); b.ell(16, 15.5, 12, 2.6, P.sd2); b.row(16, 6, 25, P.sd1); b.row(17, 9, 22, P.sd1);
      b.rect(13, 17, 7, 10, P.sd3); b.col(13, 17, 26, P.cream); b.col(14, 17, 26, P.cream); b.rect(18, 17, 2, 10, P.sd2); b.row(27, 14, 18, P.sd1); b.row(17, 13, 19, P.sd1);
      b.px(10, 8, c[3]); b.px(11, 7, c[3]); b.px(12, 7, c[3]); b.px(19, 10, c[1]); b.px(21, 9, c[1]); b.px(14, 11, c[1]); b.px(23, 11, c[0]); },
    chestnut: function (b) { var c = R4(hex('#4a2a24'), hex('#74402e'), hex('#9a5a36'), hex('#c98a52'), hex('#33201f')); b.ball(16, 18, 10, 9, c); b.poly([16, 4, 21, 11, 11, 11], c[2]); b.px(16, 3, c[1]); b.px(15, 6, c[3]); b.ell(16, 25, 7.5, 3, P.sd2); b.row(24, 10, 21, P.sd3); b.px(11, 14, c[3]); b.px(12, 13, c[3]); b.px(12, 15, c[3]); },
    mapleleaf: function (b) { var m = RED, i, a, pts = [[-90, 12], [-38, 11], [-150, 11], [10, 9], [170, 9], [55, 7], [125, 7]]; for (i = 0; i < pts.length; i++) { a = pts[i][0] * Math.PI / 180; leaf(b, 16, 17, 16 + Math.cos(a) * pts[i][1], 17 + Math.sin(a) * pts[i][1], 3, i === 0 || i === 2 || i === 4 ? R4(m[0], m[1], m[2], P.rd3) : R4(m[0], m[0], m[1], m[2])); } b.ell(16, 17, 4, 4, m[2]); b.line(16, 17, 16, 7, m[1]); b.line(16, 17, 9, 11, m[1]); b.line(16, 17, 23, 11, m[0]); b.line(16, 20, 17, 29, P.wd1); b.px(15, 14, P.rd3); },
    wintermint: function (b) { var L = R4(hex('#2c5a58'), hex('#3f8f80'), hex('#6fbfa4'), hex('#b4e6cc'), hex('#1f3d44')); stalk(b, 16, 28, 16, 8, L, 1); leaf(b, 16, 24, 7, 20, 3, L); leaf(b, 16, 24, 25, 20, 3, L); leaf(b, 16, 18, 8, 13, 2.8, L); leaf(b, 16, 18, 24, 13, 2.8, L); leaf(b, 16, 12, 11, 6, 2.4, L); leaf(b, 16, 12, 21, 6, 2.4, L); leaf(b, 16, 9, 16, 3, 2, L); b.px(8, 19, P.n4); b.px(23, 12, P.n4); b.px(12, 6, P.n4); b.px(27, 23, P.n4); },
    snowberry: function (b) { b.line(8, 28, 16, 14, P.rd0, 1); b.line(16, 14, 24, 6, P.rd0, 1); b.line(16, 14, 9, 9, P.rd0, 1); b.line(13, 20, 22, 20, P.rd0, 1); var pos = [[9, 8, 4], [23, 7, 4.2], [16, 13, 4.5], [23, 20, 4.5], [11, 21, 4]], i; for (i = 0; i < pos.length; i++) { b.ball(pos[i][0], pos[i][1], pos[i][2], pos[i][2], WHITE); b.px(pos[i][0], pos[i][1] + 2, P.ink); } leaf(b, 8, 28, 4, 24, 1.8, LEAF_D); },
    /* 料理 */
    grilledfish: function (b) { plate(b); var f = R4(hex('#6a4028'), hex('#a06a3a'), hex('#d09a55'), hex('#f0c880')); fishShape(b, { len: 17, h: 4, noScale: true, cy: 17, top: f, belly: hex('#f3dca0'), bellyD: f[2], tailC: f[1], mark: function (b, x0, x1, cy) { b.line(x0 + 6, cy - 2, x0 + 8, cy + 2, f[0]); b.line(x0 + 10, cy - 2, x0 + 12, cy + 2, f[0]); b.line(x0 + 14, cy - 2, x0 + 15, cy + 1, f[0]); } }); b.ell(26, 22, 2.5, 2, P.n4); b.px(25, 21, P.g3); b.px(8, 23, P.y2); b.px(9, 23, P.y3); b.px(9, 24, P.y1); },
    salad: function (b) { bowl(b, R4(P.g1, P.g2, P.g3, P.g4), R4(P.wd0, P.wd1, P.wd3, P.wd4, P.wd0), function (b) { clump(b, 11, 11, 5, 4, LEAF_L, 1); clump(b, 20, 10, 6, 5, LEAF_L, 1); clump(b, 16, 8, 5, 4, LEAF_L, 2); berry(b, 12, 13, 2.4, RED); berry(b, 21, 14, 2.2, RED); b.rect(15, 11, 4, 2, P.y2); b.px(15, 11, P.y3); b.px(8, 13, P.pu2); b.px(24, 12, P.pu2); b.row(15, 13, 19, P.n4); }); },
    vegsoup: function (b) { bowl(b, R4(hex('#a3502e'), hex('#d27a35'), hex('#ee9d45'), hex('#f9c56a')), null, function (b) { b.rect(10, 13, 3, 2, P.g3); b.rect(18, 15, 3, 2, P.g3); b.rect(14, 12, 3, 3, P.rd2); b.px(14, 12, P.rd3); b.rect(20, 12, 3, 2, P.cream); b.px(12, 16, P.cream); b.px(16, 16, P.g2); }, true); },
    jam: function (b) { var j = R4(P.rd0, P.rd1, hex('#d24a50'), P.rd3); b.rect(8, 12, 16, 16, j[2]); b.rect(8, 12, 3, 16, hex('#f4a0a0')); b.rect(21, 12, 3, 16, j[1]); b.row(27, 9, 22, j[0]); b.px(8, 27, 0); b.px(23, 27, 0); b.rect(11, 16, 10, 8, P.cream); b.row(23, 11, 20, P.sd2); b.stamp(14, 17, ['.gg.', 'rrrr', 'rrrr', '.rr.'], { g: P.g2, r: P.rd2 });
      b.rect(7, 6, 18, 6, P.pk2); b.row(6, 8, 23, P.pk3); b.rect(21, 7, 4, 5, P.pk1); for (var x = 8; x < 24; x += 4) { b.px(x, 8, P.n4); b.px(x + 2, 10, P.n4); } b.px(6, 12, P.pk2); b.px(25, 12, P.pk1); b.px(10, 13, P.pk2); b.px(18, 13, P.pk1); b.row(11, 7, 24, P.sd1); },
    cornsoup: function (b) { bowl(b, R4(P.y1, hex('#e0b050'), hex('#f6d878'), P.cream), R4(hex('#2f5f78'), hex('#4a86a0'), hex('#6fb0c0'), hex('#a8dcdc'), hex('#1f3d55')), function (b) { b.px(11, 14, P.y2); b.px(12, 14, P.y2); b.px(19, 13, P.y2); b.px(21, 15, P.y2); b.px(15, 16, P.y2); b.row(13, 14, 17, P.n4); b.px(18, 14, P.n4); b.px(15, 12, P.g2); b.px(16, 14, P.g2); }, true); },
    bakedpotato: function (b) { var SP = R4(hex('#6e2f4a'), hex('#9a4460'), hex('#c06078'), hex('#e08f98'), hex('#4a2238')), Y = R4(P.y1, P.y2, P.y3, P.cream); b.ball(11, 20, 8, 6, SP); b.ball(22, 17, 8, 6, SP); b.ell(16, 18.5, 4.5, 5.5, Y[2]); b.ell(15.5, 17.5, 3, 3.5, Y[3]); b.px(18, 21, Y[1]); b.px(17, 22, Y[1]); b.px(6, 18, SP[3]); b.px(25, 13, SP[3]); b.px(9, 23, hex('#33201f')); b.px(24, 20, hex('#33201f')); b.px(15, 9, P.n4); b.px(16, 8, P.n4); b.px(16, 6, P.n3); b.px(15, 5, P.n4); },
    pumpkinpie: function (b) { plate(b); var cr = R4(hex('#8a5a2e'), hex('#c08a45'), hex('#e0b068'), hex('#f6d898')); b.poly([5, 19, 26, 10, 27, 20, 8, 23], ORANGE[2]); b.poly([5, 19, 26, 10, 26, 12, 6, 20], ORANGE[3]); b.poly([8, 23, 27, 20, 27, 22, 9, 25], cr[1]); b.poly([24, 8, 29, 10, 29, 22, 26, 22, 26, 11], cr[2]); b.col(24, 9, 11, cr[3]); b.px(25, 8, cr[3]); b.col(29, 11, 21, cr[1]); b.ball(15, 14, 3.5, 3, WHITE); b.px(15, 11, P.n4); b.px(16, 10, P.n3); },
    fishsoup: function (b) { bowl(b, R4(hex('#7a5230'), hex('#b0803f'), hex('#d0a058'), hex('#ecc888')), R4(P.ink, hex('#3d3040'), hex('#5a4658'), hex('#8a7088'), P.ink), function (b) { b.rect(10, 12, 7, 4, P.n3); b.row(12, 10, 16, P.n4); b.row(15, 11, 16, P.pk2); b.col(9, 12, 15, P.r1); b.rect(19, 13, 3, 3, P.cream); b.px(19, 13, P.n4); b.px(18, 16, P.g3); b.px(22, 12, P.g3); b.px(14, 17, P.g2); b.px(23, 15, P.g2); }, true); },
    berrytea: function (b) { var c = R4(P.n1, P.n2, P.n3, P.n4, hex('#6f7db3')); b.rect(8, 13, 14, 12, c[2]); b.rect(8, 13, 3, 12, c[3]); b.rect(19, 13, 3, 12, c[1]); b.row(24, 9, 20, c[1]); b.px(8, 24, 0); b.px(21, 24, 0); b.ell(15, 13, 7.5, 2.8, c[3]); b.ell(15, 13, 6, 1.8, hex('#d05a70')); b.row(12, 11, 15, P.pk2); b.px(17, 13, P.rd1);
      b.line(22, 15, 25, 15, c[2]); b.line(25, 15, 25, 20, c[1]); b.line(25, 20, 22, 21, c[1]); b.px(26, 16, c[2]); b.px(26, 19, c[1]); b.row(17, 11, 18, P.pk2); b.row(18, 11, 18, P.pk1);
      b.ell(15, 27, 11, 2, c[1]); b.row(26, 6, 24, c[3]); b.px(12, 8, P.n4); b.px(13, 7, P.n4); b.px(13, 5, P.n3); b.px(12, 4, P.n4); b.px(18, 8, P.n4); b.px(17, 6, P.n4); b.rect(26, 25, 3, 3, P.rd2); b.px(26, 25, P.rd3); b.px(28, 24, P.g2); },
    hotpot: function (b) { var k = R4(hex('#3a2c30'), hex('#5e4640'), hex('#8a6a55'), hex('#b8957a'), hex('#241c22')); b.poly([3, 14, 29, 14, 26, 26, 6, 26], k[2]); b.poly([3, 14, 8, 14, 10, 26, 6, 26], k[3]); b.poly([23, 14, 29, 14, 26, 26, 22, 26], k[1]); b.row(26, 7, 25, k[0]); b.rect(1, 15, 3, 3, k[1]); b.rect(28, 15, 3, 3, k[0]); b.ell(16, 13.5, 13.5, 4.5, k[3]); b.ell(16, 13.5, 12, 3.5, hex('#d0a058')); b.row(19, 8, 24, k[1]); b.px(10, 21, P.n4); b.px(11, 22, P.n4); b.px(20, 21, P.n4);
      b.rect(8, 11, 5, 4, P.n4); b.row(14, 8, 12, P.n2); b.rect(14, 10, 5, 3, P.g2); b.row(10, 14, 18, P.g3); b.rect(20, 11, 5, 4, P.pk2); b.row(11, 20, 24, P.pk3); b.rect(15, 14, 4, 3, P.sd3); b.px(15, 14, P.wd2); b.px(18, 16, P.wd2); b.px(12, 16, P.rd2); b.px(22, 16, P.g3);
      b.px(10, 6, P.n4); b.px(11, 5, P.n4); b.px(11, 3, P.n3); b.px(16, 6, P.n4); b.px(17, 4, P.n4); b.px(22, 6, P.n4); b.px(21, 4, P.n3); },
    mushroomrice: function (b) { bowl(b, R4(P.sd1, P.sd2, P.sd3, P.cream), R4(hex('#24386a'), P.b1, hex('#5a78b8'), P.b3, hex('#1f2a55')), function (b) { b.ell(16, 12, 10, 5, P.sd3); b.ell(15, 10.5, 8, 3.5, P.cream); b.row(8, 12, 18, P.n4); b.rect(10, 10, 4, 2, P.wd2); b.px(10, 10, P.wd3); b.rect(18, 9, 4, 2, P.wd2); b.px(18, 9, P.wd3); b.rect(15, 13, 3, 2, P.wd1); b.px(13, 13, P.g2); b.px(21, 12, P.g2); b.px(16, 8, P.g3); b.px(20, 14, P.rd2); b.px(11, 13, P.rd2); }, true); },
    sashimi: function (b) { plate(b); var i; for (i = 0; i < 3; i++) { var x = 6 + i * 6; b.poly([x, 20, x + 3, 13, x + 9, 13, x + 6, 20], i === 1 ? hex('#f0a898') : P.rd2); b.line(x + 3, 13, x + 9, 13, i === 1 ? hex('#fbd0c8') : P.rd3); b.line(x + 2, 17, x + 7, 17, P.n4); b.line(x + 1, 19, x + 6, 20, i === 1 ? P.pk2 : P.rd1); } leaf(b, 22, 22, 28, 14, 3, LEAF_L); b.ell(9, 23, 3, 1.6, P.g4); b.px(8, 22, P.g5); b.ell(24, 23, 2.2, 1.5, P.n3); b.px(24, 22, P.rd3); },
    /* 作物 */
    turnip: function (b) { fan(b, 16, 13, 5, 11, 2.8, LEAF_L, -150, -30, 0.2); b.ball(16, 19, 9, 8, WHITE); b.row(12, 12, 20, P.pk2); b.row(13, 10, 22, P.pk2); b.row(14, 8, 14, P.pk3); b.row(14, 15, 23, P.pk2); b.row(15, 20, 24, P.pk1); b.px(16, 27, P.n2); b.px(16, 28, P.n2); b.px(17, 29, P.n1); },
    potato: function (b) { b.ball(16, 17, 11, 8.5, TAN); b.ball(11, 19, 6, 6, R4(TAN[0], TAN[1], TAN[2], TAN[2])); b.px(12, 13, TAN[0]); b.px(19, 15, TAN[0]); b.px(20, 15, TAN[0]); b.px(15, 20, TAN[0]); b.px(22, 20, TAN[0]); b.px(9, 18, TAN[1]); b.px(10, 12, P.cream); b.px(11, 11, P.cream); },
    tulip: function (b) { stalk(b, 16, 29, 16, 15, LEAF_L, 2); leaf(b, 16, 28, 8, 17, 3, LEAF); leaf(b, 17, 28, 25, 19, 3, LEAF); b.poly([10, 4, 13, 7, 16, 3, 19, 7, 22, 4, 23, 12, 20, 16, 12, 16, 9, 12], RED[2]); b.poly([10, 4, 13, 7, 13, 16, 12, 16, 9, 12], RED[3]); b.poly([22, 4, 23, 12, 20, 16, 19, 16, 19, 7], RED[1]); b.line(16, 5, 16, 14, RED[1]); b.px(11, 7, P.rd3); },
    strawberry: function (b) { b.poly([6, 11, 26, 11, 27, 17, 21, 25, 16, 29, 11, 25, 5, 17], RED[2]); b.poly([6, 11, 12, 11, 10, 17, 11, 25, 5, 17], RED[3]); b.poly([22, 11, 26, 11, 27, 17, 21, 25, 16, 29, 20, 20], RED[1]); var s = [[10, 15], [15, 14], [20, 15], [12, 19], [17, 19], [22, 18], [14, 23], [19, 23], [16, 26]], i; for (i = 0; i < s.length; i++) { b.px(s[i][0], s[i][1], P.y3); b.px(s[i][0], s[i][1] + 1, RED[0]); } b.px(8, 13, hex('#fbd0c8')); b.px(9, 13, hex('#fbd0c8')); b.px(8, 14, hex('#fbd0c8'));
      leaf(b, 16, 10, 6, 6, 2.4, LEAF_L); leaf(b, 16, 10, 26, 6, 2.4, LEAF_L); leaf(b, 16, 10, 11, 13, 2, LEAF_L); leaf(b, 16, 10, 21, 13, 2, LEAF); leaf(b, 16, 11, 16, 3, 2, LEAF_L); },
    cabbage: function (b) { var H = R4(P.g2, P.g3, P.g4, P.g5, P.g1); b.ball(16, 17, 12, 11, H); leaf(b, 16, 28, 4, 14, 4, LEAF); leaf(b, 16, 28, 28, 15, 4, LEAF); b.ball(16, 16, 9, 9, H); b.line(16, 8, 15, 24, P.g3); b.line(11, 10, 8, 19, P.g3); b.line(21, 10, 24, 20, P.g2); b.line(16, 12, 20, 16, P.g3); b.px(12, 10, P.g5); b.px(11, 11, P.g5); },
    tomato: function (b) { b.ball(16, 18, 11, 10, RED); b.px(10, 13, hex('#fbd0c8')); b.px(11, 12, hex('#fbd0c8')); b.px(10, 14, hex('#fbd0c8')); leaf(b, 16, 9, 9, 8, 1.8, LEAF_L); leaf(b, 16, 9, 23, 8, 1.8, LEAF); leaf(b, 16, 9, 12, 13, 1.6, LEAF_L); leaf(b, 16, 9, 20, 13, 1.6, LEAF); b.rect(15, 4, 2, 5, P.g1); b.px(15, 4, P.g3); },
    blueberry: function (b) { leaf(b, 15, 9, 7, 4, 3, LEAF_D); leaf(b, 17, 9, 26, 5, 3, LEAF_D); b.ball(11, 16, 6, 6, BLUE); b.ball(21, 15, 6, 6, BLUE); b.ball(16, 23, 6.5, 6.5, BLUE); b.px(10, 13, P.pu0); b.px(12, 13, P.pu0); b.px(11, 12, P.pu0); b.px(21, 12, P.pu0); b.px(20, 11, P.pu0); b.px(22, 11, P.pu0); b.px(13, 20, P.n4); b.px(18, 12, P.n4); b.px(8, 14, P.n4); },
    sunflower: function (b) { var i, a; for (i = 0; i < 16; i++) { a = i / 16 * 6.283; leaf(b, 16 + Math.cos(a) * 5, 16 + Math.sin(a) * 5, 16 + Math.cos(a) * 13.5, 16 + Math.sin(a) * 13.5, 2, YELLOW); } b.ball(16, 16, 7, 7, R4(P.wd0, P.wd1, P.wd2, P.wd3)); var d = [[13, 13], [16, 12], [19, 14], [12, 17], [15, 16], [18, 18], [14, 20], [20, 17], [17, 21]]; for (i = 0; i < d.length; i++) b.px(d[i][0], d[i][1], i % 2 ? P.wd0 : P.wd3); },
    corn: function (b) { var x, y; b.poly([13, 3, 19, 3, 22, 8, 22, 22, 19, 26, 13, 26, 10, 22, 10, 8], P.y2); for (y = 4; y < 26; y += 2) for (x = 10; x < 23; x += 2) { if (b.get(x, y) === P.y2) { b.px(x, y, x < 14 ? P.y3 : x > 19 ? P.y1 : P.y2); b.px(x + 1, y + 1, x > 18 ? hex('#a36a2a') : P.y1); } } b.col(11, 6, 20, P.y3); b.col(12, 4, 22, P.cream);
      leaf(b, 16, 29, 5, 12, 4, LEAF_L); leaf(b, 16, 29, 27, 12, 4, LEAF); b.rect(13, 25, 6, 4, P.g2); b.row(29, 14, 17, P.g1); b.px(16, 1, P.sd2); b.px(15, 2, P.sd2); b.px(17, 2, P.sd1); },
    melon: function (b) { var M = R4(hex('#1f4a3a'), hex('#2f6b45'), P.g2, P.g4, hex('#173430')), x, y, c; b.ball(16, 17, 12.5, 11.5, M); for (y = 5; y < 30; y++) for (x = 3; x < 30; x++) { c = b.get(x, y); if (!c) continue; var u = (x - 15.5) / 12.5, v = (y - 16.5) / 11.5, s = Math.round((u / Math.sqrt(Math.max(0.04, 1 - v * v))) * 3.6 + 9 + (y % 4 === 0 ? 0.45 : y % 4 === 2 ? -0.45 : 0)); if (s % 2 === 0) b.px(x, y, c === M[3] ? M[2] : c === M[2] ? M[0] : c === M[1] ? M[0] : M.o); } b.px(10, 10, P.g5); b.px(9, 11, P.g5); b.px(11, 9, P.g5); b.rect(15, 3, 2, 3, P.wd2); b.px(17, 3, P.g2); b.px(18, 2, P.g3); },
    eggplant: function (b) { var x, t; for (t = 0; t <= 1; t += 0.04) { x = 1 - t; b.ball(9 + t * 12, 24 - t * 13, 4 + x * 3.5, 4 + x * 3.5, PURPLE); } b.px(7, 20, P.pu3); b.px(8, 19, P.pu3); b.px(7, 21, P.pu3); b.px(13, 14, P.pu3); leaf(b, 23, 9, 16, 9, 2.2, LEAF_L); leaf(b, 23, 9, 23, 16, 2.2, LEAF); leaf(b, 23, 9, 18, 13, 2, LEAF_L); b.line(23, 9, 27, 4, P.g1, 2); b.px(26, 4, P.g3); },
    sweetpotato: function (b) { var SP = R4(hex('#6e2f4a'), hex('#9a4460'), hex('#c06078'), hex('#e08f98'), hex('#4a2238')), t; for (t = 0; t <= 1; t += 0.04) { var w = 2 + Math.sin(Math.PI * t) * 5.5; b.ball(5 + t * 22, 23 - t * 14, w, w, SP); } b.px(11, 16, SP[3]); b.px(12, 15, SP[3]); b.px(16, 19, SP[0]); b.px(17, 19, SP[0]); b.px(20, 13, SP[0]); b.px(12, 21, SP[0]); b.px(28, 8, P.wd2); b.px(4, 24, P.wd2); },
    grape: function (b) { leaf(b, 16, 8, 6, 5, 3.4, LEAF); leaf(b, 16, 8, 25, 4, 3, LEAF_L); b.rect(15, 3, 2, 6, P.wd2); var pos = [[10, 12], [16, 11], [22, 12], [13, 16], [19, 16], [10, 19], [16, 20], [22, 19], [13, 23], [19, 23], [16, 27]], i; for (i = 0; i < pos.length; i++) berry(b, pos[i][0], pos[i][1], 3.4, PURPLE); },
    pumpkin: function (b) { var x, y, c; b.ball(16, 18, 13, 10, ORANGE); for (y = 7; y < 29; y++) for (x = 2; x < 30; x++) { c = b.get(x, y); if (c === ORANGE[2] || c === ORANGE[3] || c === ORANGE[1]) { var u = (x - 15.5) / 13, v = (y - 17.5) / 10, s = u / Math.sqrt(Math.max(0.05, 1 - v * v)); if (Math.abs(Math.abs(s) - 0.33) < 0.055 || Math.abs(Math.abs(s) - 0.74) < 0.045) b.px(x, y, c === ORANGE[1] ? ORANGE[0] : ORANGE[1]); } } b.px(9, 12, hex('#fde2a0')); b.px(8, 13, hex('#fde2a0')); b.px(10, 11, hex('#fde2a0')); b.rect(14, 5, 4, 5, P.g1); b.col(14, 5, 9, P.g3); b.px(18, 4, P.g1); b.px(19, 3, P.g2); b.px(13, 9, P.g1); b.px(18, 9, P.g0); },
    spinach: function (b) { fan(b, 16, 27, 7, 22, 4.4, LEAF_D, -150, -30, 0.15); fan(b, 16, 27, 3, 18, 3.6, LEAF, -115, -65); b.line(16, 26, 16, 10, P.g3); b.line(15, 26, 9, 12, P.g2); b.line(17, 26, 23, 12, P.g2); b.rect(13, 23, 7, 3, P.rd1); b.row(23, 13, 19, P.rd3); b.rect(14, 26, 5, 3, P.pk2); b.px(14, 26, P.pk3); },
    daikon: function (b) { fan(b, 20, 10, 5, 9, 2.4, LEAF_L, -160, -10, 0.2); var t; for (t = 0; t <= 1; t += 0.04) { var w = 5.2 - t * 3.6; b.ball(20 - t * 12, 12 + t * 14, w, w, WHITE); } b.px(18, 9, P.g4); b.px(22, 9, P.g4); b.row(8, 18, 22, hex('#cfe6b0')); b.px(15, 16, P.n2); b.px(16, 16, P.n2); b.px(12, 20, P.n2); b.px(13, 21, P.n2); b.px(7, 27, P.n2); b.px(6, 28, P.n2); },
    snowdrop: function (b) { var L = R4(hex('#2c5a58'), hex('#3f7f6c'), hex('#5fa07c'), hex('#8fc59a'), hex('#1f3d44')); leaf(b, 15, 29, 7, 12, 2, L); leaf(b, 17, 29, 26, 14, 2, L); b.line(16, 29, 16, 8, L[2], 1); b.line(16, 8, 19, 5, L[2], 1); b.line(19, 5, 21, 7, L[2], 1); b.rect(19, 8, 4, 2, L[3]); b.poly([16, 10, 26, 10, 27, 20, 24, 17, 21, 21, 18, 17, 15, 20], P.n4); b.poly([22, 10, 26, 10, 27, 20, 24, 17], P.n2); b.px(21, 20, P.n3); b.px(17, 11, P.n4); b.px(20, 15, P.n3); b.px(21, 22, P.g3); },
    wintermelon: function (b) { var M = R4(hex('#4a7a6a'), hex('#6fa588'), hex('#9cc9a4'), hex('#d5ecd0'), hex('#2c4f4c')); b.ball(16, 17, 13.5, 8.5, M); b.row(10, 9, 19, P.n4); b.row(11, 6, 12, P.n4); b.px(5, 13, P.n4); b.px(21, 11, M[3]); b.px(24, 12, M[3]); b.px(12, 15, M[3]); b.px(18, 14, M[3]); b.px(10, 20, M[1]); b.px(20, 22, M[0]); b.px(25, 19, M[0]); b.rect(1, 15, 2, 3, P.wd2); b.px(0, 14, P.g2); }
  };
  function sackIcon(b, rp, mark) {
    b.poly([6, 12, 26, 12, 28, 27, 4, 27], rp[2]); b.poly([6, 12, 10, 12, 9, 27, 4, 27], rp[3]); b.poly([22, 12, 26, 12, 28, 27, 23, 27], rp[1]); b.row(27, 5, 27, rp[0]); b.row(28, 6, 26, rp[0]);
    b.poly([9, 12, 23, 12, 25, 5, 20, 7, 16, 4, 12, 7, 7, 5], rp[2]); b.poly([9, 12, 12, 12, 12, 7, 7, 5], rp[3]); b.poly([20, 7, 25, 5, 23, 12, 20, 12], rp[1]);
    b.rect(9, 10, 14, 2, P.sd2); b.row(10, 9, 22, P.cream); b.px(23, 12, P.sd2); b.px(24, 13, P.sd1);
    b.rect(10, 14, 12, 11, P.cream); b.row(24, 10, 21, P.sd2);
    mark();
  }
  // 種子袋上的小圖：[形狀, 色階]
  var MINI = { turnip: ['round', WHITE, P.pk2], potato: ['round', TAN], tulip: ['flower', RED], strawberry: ['heart', RED], cabbage: ['round', R4(P.g2, P.g3, P.g4, P.g5)], tomato: ['round', RED], blueberry: ['cluster', BLUE], sunflower: ['flower', YELLOW, P.wd2], corn: ['long', YELLOW], melon: ['round', R4(hex('#1f4a3a'), hex('#2f6b45'), P.g2, P.g4), P.g0], eggplant: ['long', PURPLE], sweetpotato: ['long', R4(hex('#6e2f4a'), hex('#9a4460'), hex('#c06078'), hex('#e08f98'))], grape: ['cluster', PURPLE], pumpkin: ['round', ORANGE, hex('#d27a35')], spinach: ['leafy', LEAF_D], daikon: ['long', WHITE], snowdrop: ['flower', WHITE, P.g3], wintermelon: ['round', R4(hex('#4a7a6a'), hex('#6fa588'), hex('#9cc9a4'), hex('#d5ecd0'))] };
  function miniCrop(b, cx, cy, id) {
    var m = MINI[id] || ['round', LEAF], rp = m[1];
    if (m[0] === 'round') { b.ball(cx, cy + 1, 5, 4.5, rp); if (m[2]) { if (id === 'turnip') b.row(cy - 3, cx - 2, cx + 1, m[2]); else { b.col(cx - 2, cy - 2, cy + 4, m[2]); b.col(cx + 1, cy - 3, cy + 5, m[2]); } } b.px(cx, cy - 5, P.g2); b.px(cx + 1, cy - 6, P.g3); b.px(cx - 1, cy - 4, P.g1); }
    else if (m[0] === 'heart') { b.poly([cx - 5, cy - 2, cx + 5, cy - 2, cx + 4, cy + 2, cx, cy + 6, cx - 4, cy + 2], rp[2]); b.col(cx - 4, cy - 2, cy + 1, rp[3]); b.px(cx - 1, cy, P.y3); b.px(cx + 2, cy + 1, P.y3); b.px(cx, cy + 3, P.y3); b.row(cy - 3, cx - 3, cx + 2, P.g2); b.px(cx, cy - 4, P.g3); }
    else if (m[0] === 'long') { var t; for (t = 0; t <= 1; t += 0.1) b.ball(cx - 4 + t * 8, cy + 4 - t * 8, 2.6, 2.6, rp); b.px(cx + 4, cy - 6, P.g2); b.px(cx + 5, cy - 5, P.g3); b.px(cx + 3, cy - 6, P.g1); }
    else if (m[0] === 'cluster') { var p = [[-3, -2], [1, -2], [-1, 1], [3, 1], [-3, 2], [1, 4]], i; for (i = 0; i < p.length; i++) { b.rect(cx + p[i][0], cy + p[i][1], 3, 3, rp[2]); b.px(cx + p[i][0], cy + p[i][1], rp[3]); b.px(cx + p[i][0] + 2, cy + p[i][1] + 2, rp[1]); } b.px(cx, cy - 4, P.g2); b.px(cx + 1, cy - 5, P.g3); }
    else if (m[0] === 'flower') { b.col(cx, cy + 1, cy + 6, P.g2); b.px(cx - 1, cy + 4, P.g3); b.px(cx + 1, cy + 3, P.g1); b.ell(cx + 0.5, cy - 1.5, 4.5, 4.5, rp[2]); b.ell(cx, cy - 2, 2.5, 2.5, rp[3]); if (m[2]) b.rect(cx - 1, cy - 3, 3, 3, m[2]); else { b.px(cx - 4, cy - 6, 0); b.px(cx + 4, cy - 6, 0); b.col(cx, cy - 5, cy - 3, rp[1]); } }
    else { leaf(b, cx, cy + 6, cx - 5, cy - 4, 2.2, rp); leaf(b, cx, cy + 6, cx + 5, cy - 4, 2.2, rp); leaf(b, cx, cy + 6, cx, cy - 6, 2.4, LEAF); }
  }
  function seedPacket(b, id) {
    var m = MINI[id] || ['round', LEAF], rp = m[1], band = id === 'turnip' || id === 'daikon' || id === 'snowdrop' ? R4(P.b1, P.b2, P.b3, P.n4) : rp;
    b.rect(6, 5, 20, 24, P.cream); b.rect(6, 5, 2, 24, P.n4); b.rect(24, 5, 2, 24, P.sd2); b.row(28, 6, 25, P.sd1);
    // 上緣摺口和色帶
    b.rect(6, 3, 20, 3, P.sd2); b.row(3, 6, 25, P.sd3); b.row(5, 6, 25, P.sd1); for (var x = 7; x < 26; x += 3) b.px(x, 2, P.sd2);
    b.rect(6, 7, 20, 4, band[2]); b.row(7, 6, 25, band[3]); b.row(10, 6, 25, band[1]);
    b.rect(8, 25, 16, 2, band[2]); b.row(26, 8, 23, band[1]);
    miniCrop(b, 16, 18, id);
  }
  function buildIcon(id) {
    var b = new Buf(32, 32), D = root.FarmData, m;
    if (ICONS[id]) { ICONS[id](b); }
    else if (FISH_DEF[id]) { fishShape(b, FISH_DEF[id]); }
    else if (SPECIAL_FISH[id]) { SPECIAL_FISH[id](b); }
    else if ((m = /^seed_(.+)$/.exec(id)) && (CROP_DRAW[m[1]] || MINI[m[1]])) { seedPacket(b, m[1]); b.outline(P.inkBrown); return b; }
    else return null;
    b.outline(null, -0.58);
    return b;
  }
  var SPECIAL_FISH = {
    eel: function (b) {
      var top = R4(hex('#2a2c3a'), hex('#404658'), hex('#5f6a78'), hex('#8a96a0')), t, x, y, w, pts = [];
      for (t = 0; t <= 1.001; t += 0.01) { x = 5 + t * 23; y = 16 + Math.sin(t * Math.PI * 2 + 0.6) * 6; w = 3.3 - t * 2.2; pts.push([x, y, w]); b.ell(x, y, w, w, top[1]); }
      // 背上的亮線、肚子的淺色
      for (t = 0; t < pts.length; t++) { x = pts[t][0]; y = pts[t][1]; w = pts[t][2]; if (w > 1.2) { b.px(Math.round(x), Math.round(y - w * 0.4), top[2]); if (t < 72) b.px(Math.round(x), Math.round(y + w - 0.9), P.cream); } }
      b.ell(6, 20, 3.4, 2.8, top[1]); b.row(19, 4, 7, top[2]); b.row(22, 4, 8, P.cream); b.px(5, 20, P.n4); b.px(5, 21, P.ink); b.px(3, 21, top[0]);
      b.px(11, 17, top[0]); b.px(12, 16, top[0]);
    },
    squid: function (b) {
      var s = R4(hex('#8a4a55'), hex('#c07a80'), hex('#e8b0a8'), hex('#fbe0d8'), hex('#5e3344'));
      b.poly([16, 2, 22, 9, 22, 19, 10, 19, 10, 9], s[2]); b.poly([16, 2, 13, 6, 12, 19, 10, 19, 10, 9], s[3]); b.poly([19, 6, 22, 9, 22, 19, 19, 19], s[1]);
      b.poly([10, 9, 4, 12, 10, 14], s[1]); b.poly([22, 9, 28, 12, 22, 14], s[1]); b.px(5, 12, s[2]);
      var i; for (i = 0; i < 5; i++) { var x = 10 + i * 3; b.line(x, 19, x + (i - 2), 26 + (i % 2) * 3, i > 2 ? s[1] : s[2], 2); b.px(x + (i - 2), 27 + (i % 2) * 3, s[1]); }
      b.rect(12, 15, 2, 3, P.n4); b.rect(18, 15, 2, 3, P.n4); b.px(13, 16, P.ink); b.px(19, 16, P.ink); b.px(13, 17, P.ink); b.px(19, 17, P.ink); b.px(15, 8, s[1]); b.px(17, 11, s[1]); b.px(14, 12, P.rd3);
    },
    flounder: function (b) {
      var f = R4(hex('#5a4630'), hex('#8a6e48'), hex('#b09460'), hex('#d0b880'), hex('#3e3028'));
      b.poly([24, 16, 30, 11, 29, 16, 30, 21], f[1]);
      b.ell(14, 16, 12, 9, f[1]); b.ball(14, 16, 10.5, 6.5, f);
      var x; for (x = 5; x < 24; x += 2) { b.px(x, 16 - Math.round(Math.sqrt(Math.max(0, 1 - Math.pow((x - 14) / 12, 2))) * 8), f[0]); b.px(x, 16 + Math.round(Math.sqrt(Math.max(0, 1 - Math.pow((x - 14) / 12, 2))) * 8), f[0]); }
      b.px(10, 14, f[0]); b.px(15, 12, f[0]); b.px(18, 17, f[0]); b.px(13, 19, f[0]); b.px(20, 14, f[3]); b.px(11, 18, f[3]); b.px(16, 15, f[3]);
      b.rect(6, 13, 2, 2, P.n4); b.px(7, 14, P.ink); b.rect(8, 16, 2, 2, P.n4); b.px(9, 17, P.ink); b.px(4, 17, f[0]); b.px(5, 18, f[0]);
    },
    puffer: function (b) {
      var top = R4(hex('#5a4a3a'), hex('#8a7450'), hex('#b8a068'), hex('#dcc890'), hex('#3e3028')), i, a;
      for (i = 0; i < 14; i++) { a = i / 14 * 6.283; b.line(15 + Math.cos(a) * 9, 16 + Math.sin(a) * 9, 15 + Math.cos(a) * 12, 16 + Math.sin(a) * 12, Math.sin(a) > 0.2 ? P.sd2 : top[1]); }
      b.ball(15, 16, 10, 9.5, R4(P.sd2, P.cream, P.n4, P.n4)); 
      var x, y; for (y = 6; y < 17; y++) for (x = 4; x < 27; x++) { var u = (x + 0.5 - 15) / 10, v = (y + 0.5 - 16) / 9.5; if (u * u + v * v <= 1 && v < 0.05 - u * u * 0.25) b.px(x, y, v < -0.55 ? top[3] : top[2]); }
      b.px(11, 10, top[0]); b.px(16, 9, top[0]); b.px(20, 11, top[0]); b.px(13, 13, top[0]); b.px(19, 14, top[0]); b.px(23, 14, top[0]);
      b.poly([24, 16, 30, 12, 29, 16, 30, 20], top[1]); b.px(28, 16, top[2]);
      b.rect(8, 13, 3, 3, P.n4); b.rect(9, 14, 2, 2, P.ink); b.px(9, 13, P.n4); b.px(5, 18, P.rd2); b.px(6, 18, P.rd2); b.px(5, 19, P.rd1); b.px(12, 20, P.pk2); b.px(13, 20, P.pk2);
      b.poly([17, 18, 21, 22, 17, 21], top[1]);
    }
  };

  /* ───────────── 人物（分層） ─────────────
   * 一格 48×64，8 列方向 × 9 欄動作。視角只真的畫 5 種：0 正面、1 右前、2 右側、3 右後、4 背面；左邊三個方向是鏡射。
   * 每一格由這幾層疊起來（各層各自上色、各自描邊）：後髮 → 身體 → 下身 → 上衣 → 手臂 → 臉 → 前髮 → 帽子。
   * 顏色都是從 look 選的那一色自動生出四階色階（暗部偏藍紫、亮部偏暖）。 */
  var CHAR_LAYERS = ['hairBack', 'body', 'bottom', 'top', 'arms', 'face', 'hairFront', 'hat'];
  var FW = 48, FH = 64;
  // 頭的輪廓：y=18..36 每列的 [x0, x1]（正面，未位移）
  var HEAD_ROWS = [[18, 29], [16, 31], [15, 32], [14, 33], [13, 34], [13, 34], [13, 34], [13, 34], [13, 34], [13, 34], [13, 34], [13, 34], [13, 34], [13, 34], [14, 33], [15, 32], [16, 31], [17, 30], [19, 28]];
  var HSHIFT = [0, 1, 1, 1, 0];
  // 頭髮蓋住的輪廓：y=16..36
  var CAP_ROWS = [[19, 28], [17, 30], [16, 31], [14, 33], [13, 34], [12, 35], [12, 35], [12, 35], [12, 35], [12, 35], [12, 35], [12, 35], [12, 35], [12, 35], [12, 35], [12, 35], [13, 34], [14, 33], [15, 32], [16, 31], [18, 29]];
  /* 髮型：fr＝瀏海髮際線（正面 x=16..31 每一欄到哪一列）、side＝鬢角長度、nape＝後腦勺長度、
     straight＝兩側直直垂下、vol＝蓬度、spikes＝頭頂翹起、back＝長髮長度、extra＝馬尾／雙馬尾／丸子 */
  var HAIR = {
    short: { fr: [26, 25, 24, 24, 25, 24, 23, 24, 24, 23, 24, 25, 24, 24, 25, 26], side: 29, nape: 35 },
    bob: { fr: [26, 25, 25, 25, 25, 24, 25, 25, 25, 25, 24, 25, 25, 25, 25, 26], side: 35, nape: 36, straight: true, vol: 1 },
    long: { fr: [26, 26, 25, 25, 24, 23, 22, 21, 21, 22, 23, 24, 25, 25, 26, 26], side: 32, nape: 36, straight: true, back: 47 },
    twin: { fr: [26, 25, 25, 24, 25, 25, 24, 25, 25, 24, 25, 25, 24, 25, 25, 26], side: 29, nape: 35, extra: 'twin' },
    pony: { fr: [25, 25, 25, 25, 24, 24, 24, 23, 23, 23, 22, 22, 22, 23, 25, 26], side: 28, nape: 35, extra: 'pony' },
    spiky: { fr: [26, 24, 25, 23, 25, 24, 22, 24, 25, 23, 25, 24, 23, 25, 24, 26], side: 28, nape: 35, spikes: [0, 1, 3, 1, 0, 2, 4, 2, 0, 1, 3, 5, 3, 1, 0, 2, 4, 2, 0, 1, 3, 1, 0, 0] },
    side: { fr: [22, 22, 22, 23, 23, 23, 24, 24, 24, 25, 25, 25, 26, 26, 26, 26], side: 29, nape: 35 },
    bun: { fr: [25, 24, 24, 23, 23, 23, 22, 22, 22, 22, 23, 23, 23, 24, 24, 25], side: 28, nape: 34, extra: 'bun' },
    wavy: { fr: [26, 26, 25, 24, 23, 22, 22, 22, 23, 24, 25, 25, 26, 26, 26, 26], side: 33, nape: 36, straight: true, vol: 1, back: 45, wavy: true },
    hime: { fr: [25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25], side: 36, nape: 36, straight: true, back: 48 },
    messy: { fr: [26, 24, 25, 25, 23, 25, 24, 24, 22, 24, 25, 23, 25, 25, 24, 26], side: 30, nape: 35, spikes: [0, 2, 0, 1, 0, 2, 1, 0, 0, 2, 0, 1, 0, 0, 3, 1, 0, 0, 2, 0, 1, 0, 1, 0], extra: 'ahoge', flick: true },
    buzz: { fr: [23, 22, 22, 21, 21, 21, 21, 21, 21, 21, 21, 21, 21, 22, 22, 23], side: 25, nape: 33, tight: true }
  };
  function hairline(H, v, hi) {
    if (v === 0) return (hi < 3 || hi > 18) ? H.side : H.fr[hi - 3];
    if (v === 1) return hi < 5 ? H.side : hi < 6 ? H.fr[0] + 1 : hi > 20 ? H.fr[15] + 1 : H.fr[Math.min(15, hi - 6)];
    if (v === 2) return hi < 9 ? H.nape : hi < 12 ? Math.max(H.side, 29) : Math.min(26, H.fr[Math.min(15, hi - 8)]);
    if (v === 3) return hi < 18 ? H.nape : Math.min(H.side, 28);
    return H.nape;
  }
  /* 頭髮上色：左上受光、右側和下緣暗、頭頂一道光澤 */
  function shadeHair(b, rp, hx, longStrands) {
    var x, y, c;
    for (y = 0; y < b.h; y++) for (x = 0; x < b.w; x++) {
      if (!(b.d[y * b.w + x] >>> 24)) continue;
      c = rp[2];
      if (x >= 31 + hx) c = rp[1];
      if (y > 23 && !(b.get(x, y + 1) >>> 24)) c = rp[1];
      if (longStrands && y > 30 && ((x - hx) % 5 === 2) && (y % 7 !== 0)) c = rp[1];
      if (longStrands && y > 33 && y < 37 && x < 29 + hx && ((x - hx) % 5 !== 2) && ((x + y) % 2 === 0)) c = rp[3];
      if (y === 19 && x >= 16 + hx && x <= 27 + hx && (x % 6 !== 3)) c = rp[3];
      if (y === 20 && x >= 15 + hx && x <= 25 + hx && (x % 3 === 0)) c = rp[3];
      if (y === 18 && x >= 19 + hx && x <= 24 + hx) c = rp[3];
      b.d[y * b.w + x] = c;
    }
  }
  function shadeRound(b, rp) {
    var x, y, c, t = b.clone();
    for (y = 0; y < b.h; y++) for (x = 0; x < b.w; x++) {
      if (!(t.get(x, y) >>> 24)) continue;
      c = rp[2];
      if (!(t.get(x + 1, y) >>> 24) || !(t.get(x, y + 1) >>> 24)) c = rp[1];
      else if (!(t.get(x - 1, y) >>> 24) && (t.get(x, y - 1) >>> 24)) c = rp[3];
      b.px(x, y, c);
    }
  }
  /* 前髮（蓋在頭上的那一整片） */
  function layerHairFront(b, v, style, rp, covered) {
    var H = HAIR[style] || HAIR.short, hx = HSHIFT[v], x, y, r, x0, x1, hi, vol = H.vol || 0, colTop = {}, i;
    for (y = H.tight ? 17 : 16; y <= 36; y++) {
      r = CAP_ROWS[y - 16];
      x0 = r[0]; x1 = r[1];
      if (H.tight) { x0 = Math.max(x0 + 1, 13); x1 = Math.min(x1 - 1, 34); }
      if (H.straight && y > 31) { x0 = 12; x1 = 35; }
      if (vol && y >= 21) { x0 -= vol; x1 += vol; }
      for (x = x0; x <= x1; x++) {
        hi = Math.max(0, Math.min(21, x - 13));
        if (y > hairline(H, v, hi)) continue;
        b.px(x + hx, y, rp[2]);
        if (colTop[x] == null) colTop[x] = y;
      }
    }
    if (H.spikes && !covered) for (x = 12; x <= 35; x++) { if (colTop[x] == null) continue; for (i = 1; i <= H.spikes[x - 12]; i++) b.px(x + hx, colTop[x] - i, rp[2]); }
    if (H.flick && !covered) { b.px(11 + hx, 27, rp[2]); b.px(10 + hx, 26, rp[2]); b.px(36 + hx, 29, rp[2]); b.px(37 + hx, 28, rp[2]); b.px(11 + hx, 31, rp[2]); }
    if (H.spikes && style === 'spiky' && v !== 4) { b.px(11 + hx, 25, rp[2]); b.px(36 + hx, 25, rp[2]); b.px(10 + hx, 24, rp[2]); b.px(37 + hx, 24, rp[2]); }
    // 髮尾的直角修圓
    var snap = b.clone();
    for (y = 28; y <= 36; y++) for (x = 10; x <= 38; x++) { if ((snap.get(x, y) >>> 24) && !(snap.get(x, y + 1) >>> 24) && (!(snap.get(x - 1, y) >>> 24) || !(snap.get(x + 1, y) >>> 24))) b.px(x, y, 0); }
    shadeHair(b, rp, hx, v >= 3 && (H.back || H.straight));
    // 背面：髮旋
    if (v === 4) { b.px(23, 20, rp[1]); b.px(24, 21, rp[1]); b.px(25, 21, rp[1]); }
    b.outline(rp.o);
  }
  function tailShape(b, x0, y0, x1, y1, w0, w1, bend) {
    var t, x, y, w;
    for (t = 0; t <= 1; t += 0.04) { x = x0 + (x1 - x0) * t + Math.sin(t * Math.PI) * (bend || 0); y = y0 + (y1 - y0) * t; w = w0 + (w1 - w0) * t; b.ell(x, y, w, w, MAGENTA); }
  }
  /* 後髮（長髮、馬尾）和蓋在最上面的髮束（雙馬尾、丸子）：回傳 { under, over } */
  function layerHairBack(v, style, rp, covered) {
    var H = HAIR[style] || HAIR.short, hx = HSHIFT[v], under = null, over = null, b, x, y, vol = H.vol || 0;
    if (H.back) {
      b = new Buf(FW, FH);
      var xa = 12 - vol + hx, xb = 35 + vol + hx, y0 = v >= 3 ? 30 : 24;
      if (v === 2) { xa = 11; xb = 25; } if (v === 1) { xa = 11; xb = 33; } if (v === 3) { xa = 13; xb = 36; }
      for (y = y0; y <= H.back; y++) for (x = xa; x <= xb; x++) {
        var wob = H.wavy ? Math.round(Math.sin(y * 0.9) * 1.2) : 0, inset = y > H.back - 2 ? (H.back - y === 0 ? 2 : 1) : 0;
        if (x < xa + inset - wob || x > xb - inset + wob) continue;
        if (y === H.back && H.wavy && (x % 4 === 0)) continue;
        if (y === H.back && style === 'long' && (x % 5 === 1)) continue;
        b.px(x, y, MAGENTA);
      }
      shadeRound(b, rp);
      b.map(function (c, x, y) { return (c === rp[2] && (x - hx) % 5 === 2 && y % 6 !== 0) ? rp[1] : (c === rp[2] && y > 35 && y < 39 && (x - hx) % 5 !== 2 && (x + y) % 2 === 0 && x < xb - 4) ? rp[3] : c; });
      b.outline(rp.o);
      if (v >= 3) over = b; else under = b;
    }
    if (H.extra === 'twin') {
      b = new Buf(FW, FH);
      if (v === 0 || v === 4) { tailShape(b, 10.5, 26, 9.5, 42, 3.2, 1.6, -1); tailShape(b, 37.5, 26, 38.5, 42, 3.2, 1.6, 1); }
      else if (v === 1) { tailShape(b, 11.5, 26, 10, 42, 3.4, 1.6, -1); tailShape(b, 38, 27, 39, 40, 2.4, 1.4, 1); }
      else if (v === 2) { tailShape(b, 17, 26, 15, 43, 3.4, 1.6, -1.5); }
      else { tailShape(b, 12, 26, 11, 42, 3.2, 1.6, -1); tailShape(b, 36.5, 26, 37.5, 41, 2.8, 1.5, 1); }
      shadeRound(b, rp);
      // 髮圈
      var tie = function (x, y) { b.rect(x - 2, y, 5, 2, P.rd2); b.px(x - 2, y, P.rd3); b.px(x + 2, y + 1, P.rd1); };
      if (v === 0 || v === 4) { tie(11, 25); tie(37, 25); } else if (v === 1) { tie(12, 25); tie(38, 26); } else if (v === 2) tie(17, 25); else { tie(12, 25); tie(36, 25); }
      b.outline(rp.o);
      over = b;
    }
    if (H.extra === 'pony') {
      b = new Buf(FW, FH);
      if (v === 0) { tailShape(b, 33, 17, 37, 26, 3.2, 1.5, 2); }
      else if (v === 1) { tailShape(b, 13, 20, 9, 37, 3.6, 1.5, -2); }
      else if (v === 2) { tailShape(b, 13, 21, 9, 40, 3.8, 1.5, -2.5); }
      else if (v === 3) { tailShape(b, 19, 22, 17, 42, 3.8, 1.6, -1.5); }
      else { tailShape(b, 24, 22, 24, 43, 3.8, 1.6, 0); }
      shadeRound(b, rp);
      if (v >= 3) { var tx = v === 3 ? 19 : 24; b.rect(tx - 3, 22, 7, 2, P.rd2); b.px(tx - 3, 22, P.rd3); }
      b.outline(rp.o);
      if (v >= 3) over = b; else under = b;
    }
    if (H.extra === 'bun' && !covered) {
      b = new Buf(FW, FH);
      var bp = [[24, 13.5], [22.5, 13.5], [16, 16], [20, 14.5], [24, 14.5]][v];
      b.ball(bp[0], bp[1], 5, 4.6, rp);
      b.px(Math.round(bp[0]) - 1, Math.round(bp[1]) + 1, rp[1]); b.px(Math.round(bp[0]) + 1, Math.round(bp[1]) - 1, rp[1]);
      b.outline(rp.o);
      if (v === 0 || v === 1) under = b; else over = b;
    }
    if (H.extra === 'ahoge' && !covered) {
      over = new Buf(FW, FH);
      var ax = 23 + hx; over.px(ax, 15, rp[2]); over.px(ax, 14, rp[2]); over.px(ax + 1, 13, rp[2]); over.px(ax + 2, 12, rp[3]); over.px(ax + 3, 12, rp[2]); over.px(ax + 4, 13, rp[1]);
      over.outline(rp.o);
    }
    return { under: under, over: over };
  }
  /* 頭（皮膚）：算在「身體」這一層 */
  function layerHead(b, v, sk) {
    var hx = HSHIFT[v], y, r;
    b.rect(21 + hx, 36, 6, 3, sk[1]);
    for (y = 18; y <= 36; y++) {
      r = HEAD_ROWS[y - 18];
      b.row(y, r[0] + hx, r[1] + hx, sk[2]);
      if (y >= 22) b.px(r[1] + hx, y, sk[1]);
      if (y === 36) b.row(y, r[0] + hx + 3, r[1] + hx, sk[1]);
    }
    b.px(14 + hx, 31, sk[3]); b.px(14 + hx, 30, sk[3]);
    // 耳朵
    if (v === 0 || v === 4) { b.rect(12, 27, 1, 4, sk[2]); b.rect(35, 27, 1, 4, sk[1]); }
    else if (v === 1) { b.rect(13, 27, 1, 4, sk[2]); b.px(15, 28, sk[1]); b.px(15, 29, sk[1]); }
    else if (v === 2) { b.rect(22, 27, 2, 4, sk[1]); b.px(22, 28, sk[0]); b.px(22, 29, sk[0]); b.px(36, 30, sk[2]); }
    else if (v === 3) { b.rect(30, 27, 2, 4, sk[1]); b.px(31, 28, sk[0]); }
    b.outline(sk.o);
  }
  /* 臉：眼睛（上睫毛、虹膜、高光）、腮紅、嘴 */
  function layerFace(b, v, sk, eyeCol) {
    var dark = mix(P.ink, eyeCol, 0.25), lite = shade(eyeCol, 0.35), blush = mix(sk[2], hex('#f0808a'), 0.5), mouth = mix(sk[2], hex('#93403f'), 0.62);
    function eye(x, y, w, hiLeft) {
      b.row(y, x, x + w - 1, dark);
      b.rect(x, y + 1, w, 2, eyeCol); b.row(y + 3, x, x + w - 1, lite);
      b.px(hiLeft ? x : x + w - 1, y + 1, P.n4);
      if (w > 2) { b.px(x + 1, y + 2, dark); b.px(hiLeft ? x + 2 : x, y + 1, dark); }
      else b.px(hiLeft ? x + 1 : x, y + 2, dark);
    }
    if (v === 0) { eye(17, 27, 3, true); eye(28, 27, 3, true); b.row(31, 15, 16, blush); b.row(31, 31, 32, blush); b.row(33, 23, 24, mouth); b.px(16, 26, dark); b.px(31, 26, dark); }
    else if (v === 1) { eye(20, 27, 3, true); eye(31, 27, 2, true); b.row(31, 18, 19, blush); b.px(34, 31, blush); b.row(33, 26, 27, mouth); b.px(19, 26, dark); }
    else if (v === 2) { eye(31, 27, 2, true); b.row(31, 28, 29, blush); b.px(34, 33, mouth); b.px(30, 26, dark); }
    else if (v === 3) { b.px(35, 28, dark); b.px(35, 29, dark); }
  }
  // 每一欄的姿勢。正面／背面用 F，側面用 S
  var POSE_F = [
    { bob: 0 }, { bob: 1 },
    { bob: 0, liftR: 2, hl: [0, -1], hr: [0, 1] }, { bob: -1 }, { bob: 0, liftL: 2, hl: [0, 1], hr: [0, -1] }, { bob: -1 },
    { bob: 0, hl: [-5, -13], hr: [5, -13], armsTop: true }, { bob: 1, hl: [5, -2], hr: [-5, -2], front: true }, { bob: 2, hl: [6, 0], hr: [-6, 0], front: true }
  ];
  var POSE_S = [
    { bob: 0, hn: [23, 47], hf: [25, 47] }, { bob: 1, hn: [23, 47], hf: [25, 47] },
    { bob: 0, near: [4, 0], far: [-4, 1], hn: [20, 46], hf: [28, 46] }, { bob: -1, far: [1, 2], hn: [23, 47], hf: [25, 47] },
    { bob: 0, near: [-4, 1], far: [4, 0], hn: [27, 46], hf: [21, 46] }, { bob: -1, near: [1, 2], hn: [23, 47], hf: [25, 47] },
    { bob: 0, hn: [16, 31], hf: [19, 30], armsTop: true }, { bob: 1, hn: [32, 43], hf: [33, 41] }, { bob: 1, hn: [30, 47], hf: [31, 46] }
  ];
  // 各視角的身體位置：軀幹 x0..x1、左右腿的 x、左右肩的 x
  var BODY = [
    { x0: 17, x1: 30, lx: 18, rx: 25, sl: 15, sr: 32 },
    { x0: 18, x1: 30, lx: 19, rx: 25, sl: 16, sr: 32 },
    { x0: 19, x1: 28, lx: 21, rx: 22, sl: 23, sr: 25 },
    { x0: 17, x1: 29, lx: 18, rx: 24, sl: 15, sr: 31 },
    { x0: 17, x1: 30, lx: 18, rx: 25, sl: 15, sr: 32 }
  ];
  function legGeom(v, p) {
    var B = BODY[v], hip = 47 + p.bob;
    if (v === 2) return [{ x: B.rx, dx: (p.far || [0, 0])[0], lift: (p.far || [0, 0])[1], hip: hip, far: true }, { x: B.lx, dx: (p.near || [0, 0])[0], lift: (p.near || [0, 0])[1], hip: hip }];
    return [{ x: B.lx, dx: 0, lift: p.liftL || 0, hip: hip }, { x: B.rx, dx: 0, lift: p.liftR || 0, hip: hip }];
  }
  function drawLeg(b, g, rp, rows, dark) {
    var y, foot = 57 - g.lift, n = foot - g.hip, x, k = 0;
    for (y = g.hip; y < foot && (rows == null || k < rows); y++, k++) {
      x = g.x + Math.round(g.dx * (y - g.hip) / Math.max(1, n));
      b.rect(x, y, 5, 1, dark ? rp[1] : rp[2]); if (!dark) { b.px(x, y, rp[3]); b.px(x + 4, y, rp[1]); }
    }
  }
  var SHOE = R4(P.wd0, P.wd1, P.wd2, P.wd3, hex('#2a1c22'));
  /* 身體層：腿、鞋（側面時遠的那隻手也在這裡先畫） */
  function layerBody(b, v, p, sk) {
    var legs = legGeom(v, p), i, g, x, y;
    for (i = 0; i < legs.length; i++) {
      g = legs[i]; drawLeg(b, g, sk, null, g.far);
      x = g.x + g.dx; y = 57 - g.lift;
      // 鞋
      if (v === 2) { b.rect(x, y, 7, 3, SHOE[2]); b.row(y, x, x + 5, SHOE[3]); b.row(y + 2, x, x + 6, SHOE[0]); if (g.far) b.rect(x, y, 7, 2, SHOE[1]); }
      else if (v >= 3) { b.rect(x, y, 5, 3, SHOE[1]); b.row(y, x, x + 4, SHOE[2]); b.row(y + 2, x, x + 4, SHOE[0]); }
      else { var ox = i === 0 ? -1 : 0; b.rect(x + ox, y, 6, 3, SHOE[2]); b.row(y, x + ox + 1, x + ox + 4, SHOE[3]); b.row(y + 2, x + ox, x + ox + 5, SHOE[0]); }
    }
    b.outline(null, -0.5);
  }
  /* 下身：長褲、短褲、裙子 */
  function layerBottom(b, v, p, kind, rp) {
    var B = BODY[v], legs = legGeom(v, p), hip = 47 + p.bob, i, y, x0 = B.x0, x1 = B.x1;
    if (kind === 'skirt') {
      for (y = hip - 1; y <= hip + 6; y++) {
        var w = Math.min(2, ((y - hip + 2) / 3) | 0), a = x0 - w + (v === 2 ? 0 : 0), z = x1 + w;
        b.row(y, a, z, rp[2]); b.px(a, y, rp[3]); b.row(y, z - 1, z, rp[1]);
        if (y > hip) for (i = a + 3; i < z - 1; i += 4) b.px(i, y, rp[1]);
      }
      b.row(hip + 6, x0 - 2, x1 + 2, rp[1]); b.row(hip - 1, x0, x1, rp[1]);
    } else {
      var len = kind === 'shorts' ? 5 : null;
      for (i = 0; i < legs.length; i++) {
        var g = { x: legs[i].x, dx: legs[i].dx, lift: legs[i].lift + (len ? 0 : 1), hip: hip };
        if (!len && legs[i].lift === 0) { g.dx = legs[i].dx * (9 / 10); }
        drawLeg(b, g, rp, len, legs[i].far);
      }
      b.rect(x0 + 1, hip - 1, x1 - x0 - 1, 3, rp[2]); b.px(x0 + 1, hip - 1, rp[3]); b.rect(x1 - 2, hip - 1, 2, 3, rp[1]);
      if (v !== 2) { b.px((B.lx + 5 + B.rx) >> 1, hip + 2, rp[1]); b.px(((B.lx + 5 + B.rx) >> 1) - (B.rx - B.lx - 5 > 1 ? 1 : 0), hip + 2, rp[1]); }
    }
    b.outline(null, -0.5);
  }
  var CREAM_R = R4(P.sd1, P.sd2, hex('#f4ecd8'), P.n4, hex('#7a6a5a'));
  var SLEEVE = { tee: 0.42, shirt: 1, overalls: 0.42, hoodie: 1, kimono: 0.72, sweater: 1 };
  /* 上衣（軀幹）。六種：T 恤、襯衫、吊帶工作服、連帽衫、作務衣、毛衣 */
  function layerTop(b, v, p, kind, rp, sk) {
    var B = BODY[v], x0 = B.x0, x1 = B.x1, y0 = 37 + p.bob, y1 = 48 + p.bob, y, cx = (x0 + x1 + 1) >> 1, base = kind === 'overalls' ? CREAM_R : rp, front = v <= 1, back = v >= 3, i;
    for (y = y0; y <= y1; y++) { var ins = y === y0 ? 1 : 0; b.row(y, x0 + ins, x1 - ins, base[2]); b.px(x0 + ins, y, base[3]); b.row(y, x1 - 2, x1 - ins, base[1]); }
    b.row(y1, x0, x1, base[1]);
    if (v === 1) cx += 1; if (v === 3) cx -= 0;
    if (kind === 'tee') {
      if (front) { b.row(y0, cx - 2, cx + 1, sk[1]); b.px(cx - 3, y0, rp[3]); b.px(cx + 2, y0, rp[1]); }
      else b.row(y0, cx - 2, cx + 1, rp[1]);
      if (front) { b.rect(cx + 2, y0 + 4, 3, 3, rp[3]); b.row(y0 + 4, cx + 2, cx + 4, rp[1]); }
    } else if (kind === 'shirt') {
      if (front) { b.row(y0, cx - 1, cx, sk[1]); b.row(y0, cx - 4, cx - 2, rp[3]); b.row(y0, cx + 1, cx + 3, rp[3]); b.px(cx - 2, y0 + 1, rp[3]); b.px(cx + 1, y0 + 1, rp[3]); b.col(cx, y0 + 2, y1, rp[1]); b.px(cx - 1, y0 + 4, P.n4); b.px(cx - 1, y0 + 7, P.n4); b.px(cx - 1, y0 + 10, P.n4); b.rect(cx + 2, y0 + 4, 3, 2, rp[1]); }
      else if (back) { b.row(y0, cx - 4, cx + 3, rp[3]); b.row(y0 + 1, cx - 3, cx + 2, rp[1]); }
      else { b.row(y0, x1 - 3, x1 - 1, rp[3]); b.col(x1 - 1, y0 + 2, y1, rp[1]); }
    } else if (kind === 'overalls') {
      if (front) {
        b.row(y0, cx - 2, cx + 1, sk[1]);
        b.rect(x0 + 2, y0 + 4, x1 - x0 - 3, y1 - y0 - 3, rp[2]); b.row(y0 + 4, x0 + 2, x1 - 2, rp[3]); b.col(x1 - 2, y0 + 5, y1, rp[1]); b.row(y1, x0, x1, rp[1]); b.row(y1 - 2, x0, x0 + 1, rp[2]); b.row(y1 - 1, x0, x0 + 1, rp[2]); b.row(y1 - 2, x1 - 1, x1, rp[1]); b.row(y1 - 1, x1 - 1, x1, rp[1]);
        b.rect(x0 + 2, y0, 2, 5, rp[2]); b.rect(x1 - 3, y0, 2, 5, rp[1]); b.px(x0 + 3, y0 + 4, P.y3); b.px(x1 - 3, y0 + 4, P.y3);
        b.rect(cx - 2, y0 + 6, 4, 3, rp[1]); b.row(y0 + 7, cx - 1, cx, rp[2]); b.row(y0 + 8, cx - 1, cx, rp[2]);
      } else if (back) {
        b.line(x0 + 2, y0, cx, y0 + 6, rp[2], 2); b.line(x1 - 3, y0, cx - 1, y0 + 6, rp[1], 2);
        b.rect(x0 + 2, y0 + 6, x1 - x0 - 3, y1 - y0 - 5, rp[2]); b.col(x1 - 2, y0 + 7, y1, rp[1]); b.row(y1, x0, x1, rp[1]); b.row(y0 + 6, x0 + 2, x1 - 2, rp[3]);
      } else { b.rect(x0 + 1, y0 + 4, x1 - x0 - 1, y1 - y0 - 3, rp[2]); b.rect(x0 + 3, y0, 2, 5, rp[2]); b.row(y0 + 4, x0 + 1, x1 - 1, rp[3]); b.col(x1 - 1, y0 + 5, y1, rp[1]); b.px(x1 - 2, y0 + 4, P.y3); b.row(y1, x0, x1, rp[1]); }
    } else if (kind === 'hoodie') {
      // 兜帽堆在肩上
      b.row(y0 - 1, x0 + 1, x1 - 1, rp[2]); b.row(y0 - 1, x0 + 1, x0 + 4, rp[3]); b.row(y0, x0 + 1, x1 - 1, rp[3]); b.row(y0 + 1, x0 + 2, x1 - 2, rp[1]);
      if (front) { b.row(y0, cx - 2, cx + 1, sk[1]); b.row(y0 + 1, cx - 2, cx + 1, rp[0]); b.col(cx - 2, y0 + 2, y0 + 5, P.n4); b.col(cx + 1, y0 + 2, y0 + 4, P.n4); b.row(y0 + 7, x0 + 3, x1 - 3, rp[1]); b.px(x0 + 3, y0 + 8, rp[1]); b.px(x1 - 3, y0 + 8, rp[1]); b.px(x0 + 2, y0 + 9, rp[1]); b.px(x1 - 2, y0 + 9, rp[1]); }
      else if (back) { b.ell(cx, y0 + 2.5, 6, 4, rp[1]); b.ell(cx - 0.5, y0 + 2, 5, 3, rp[2]); b.row(y0, cx - 4, cx + 1, rp[3]); }
      b.row(y1, x0, x1, rp[0]); b.row(y1 - 1, x0, x1, rp[1]);
    } else if (kind === 'kimono') {
      if (front) {
        b.row(y0, cx - 1, cx, sk[1]); b.px(cx, y0 + 1, sk[1]);
        b.line(x0 + 3, y0, cx + 2, y0 + 6, P.n4, 1); b.line(x0 + 4, y0, cx + 3, y0 + 6, rp[1], 1); b.line(x1 - 3, y0, cx + 1, y0 + 3, P.n4, 1);
      } else if (back) { b.row(y0, cx - 3, cx + 2, P.n4); b.col(cx, y0 + 2, y0 + 7, rp[1]); }
      else { b.line(x1 - 2, y0, x1 - 1, y0 + 6, P.n4, 1); }
      b.rect(x0, y0 + 8, x1 - x0 + 1, 2, rp[0]); b.row(y0 + 8, x0, x1 - 3, shade(rp[0], 0.2));
      if (front) { b.rect(cx + 2, y0 + 8, 2, 3, rp[0]); b.px(cx + 4, y0 + 10, rp[0]); }
      b.row(y1, x0, x1, rp[1]);
    } else if (kind === 'sweater') {
      b.row(y0 - 1, cx - 3, cx + 2, rp[3]); b.row(y0, cx - 4, cx + 3, rp[3]); b.row(y0 + 1, cx - 3, cx + 2, rp[1]);
      for (i = x0 + 1; i < x1; i++) { if ((i - x0) % 2 === 0) b.px(i, y0 + 4, P.n4); else b.px(i, y0 + 5, P.n4); if ((i - x0) % 4 === 1) b.px(i, y0 + 7, rp[3]); }
      b.row(y0 + 3, x0 + 1, x1 - 1, rp[1]); b.row(y0 + 6, x0 + 1, x1 - 1, rp[1]);
      for (i = x0; i <= x1; i++) { b.px(i, y1, (i % 2) ? rp[0] : rp[1]); b.px(i, y1 - 1, (i % 2) ? rp[1] : rp[2]); }
    }
    b.outline(null, -0.5);
  }
  /* 手臂：袖子（上衣顏色）加露出來的手 */
  function armLine(b, sx, sy, hx, hy, frac, rp, sk, thick, dim) {
    var n = Math.max(Math.abs(hx - sx), Math.abs(hy - sy)), i, t, x, y, c;
    for (i = 0; i <= n; i++) {
      t = n ? i / n : 0; x = Math.round(sx + (hx - sx) * t); y = Math.round(sy + (hy - sy) * t);
      if (t <= frac && i < n - 1) { c = dim ? rp[1] : rp[2]; b.rect(x - 1, y - 1, thick, 3, c); if (!dim) { b.px(x - 1, y - 1, rp[3]); b.px(x + thick - 2, y + 1, rp[1]); } }
      else { b.rect(x - 1, y - 1, 3, 3, dim ? sk[1] : sk[2]); if (!dim) b.px(x + 1, y + 1, sk[1]); }
    }
    if (frac >= 1 && !dim) { x = Math.round(sx + (hx - sx) * ((n - 2) / Math.max(1, n))); y = Math.round(sy + (hy - sy) * ((n - 2) / Math.max(1, n))); b.rect(x - 1, y, thick, 1, rp[1]); }
  }
  function layerArms(b, v, p, kind, rp, sk, which) {
    var B = BODY[v], sy = 39 + p.bob, frac = SLEEVE[kind] == null ? 1 : SLEEVE[kind], sl = kind === 'overalls' ? CREAM_R : rp, th = kind === 'kimono' ? 4 : 3;
    if (v === 2) {
      if (which === 'far') armLine(b, B.sr, sy, p.hf[0], p.hf[1] + p.bob, frac, sl, sk, 3, true);
      else armLine(b, B.sl, sy, p.hn[0], p.hn[1] + p.bob, frac, sl, sk, th, false);
    } else {
      var hl = p.hl || [0, 0], hr = p.hr || [0, 0];
      armLine(b, B.sl, sy, B.sl + hl[0], 46 + p.bob + hl[1], frac, sl, sk, 3, false);
      armLine(b, B.sr, sy, B.sr + hr[0], 46 + p.bob + hr[1], frac, sl, sk, 3, false);
    }
    b.outline(null, -0.5);
  }
  // 帽子的圓頂：[y, 半寬]
  var DOME = [[13, 5], [14, 8], [15, 9], [16, 10], [17, 11], [18, 12], [19, 12], [20, 13], [21, 13], [22, 13]];
  /* 帽子／髮飾：草帽、棒球帽、毛帽、蝴蝶結、花飾、頭巾 */
  function layerHat(b, v, kind, rp) {
    var cx = 24 + HSHIFT[v], i, y, hw, x;
    function dome(yA, yB, fn) { for (i = 0; i < DOME.length; i++) { y = DOME[i][0]; hw = DOME[i][1]; if (y < yA || y > yB) continue; for (x = cx - hw; x < cx + hw; x++) b.px(x, y, fn(x, y, hw)); } }
    function domeCol(x, y, hw) { var u = (x - cx) / hw; return u > 0.55 ? rp[1] : (u < -0.35 && y < 18) ? rp[3] : rp[2]; }
    if (kind === 'straw') {
      var st = rp, band = ramp(P.rd1);
      b.ell(cx, 21, 18, 4, st[1]); b.ell(cx, 20, 18, 3.6, st[2]);
      for (x = cx - 16; x < cx + 2; x++) if ((x & 1) === 0) b.px(x, 19, st[3]);
      b.row(18, cx - 13, cx + 2, st[3]);
      for (y = 9; y <= 19; y++) { hw = y === 9 ? 6 : y === 10 ? 8 : 9; for (x = cx - hw; x < cx + hw; x++) b.px(x, y, (x - cx) > hw * 0.5 ? st[1] : ((x - cx) < -hw * 0.3 && y < 14) ? st[3] : ((x + y) % 4 === 0 ? st[3] : st[2])); }
      b.rect(cx - 9, 16, 18, 3, band[2]); b.row(16, cx - 9, cx + 3, band[3]); b.rect(cx + 5, 16, 4, 3, band[1]);
      if (v === 4 || v === 3) { b.rect(cx - 2, 18, 3, 5, band[2]); b.rect(cx + 2, 18, 2, 4, band[1]); }
      b.outline(st.o);
    } else if (kind === 'cap') {
      dome(13, 21, domeCol);
      b.px(cx - 1, 12, rp[3]); b.px(cx, 12, rp[1]);
      for (i = 0; i < 3; i++) b.px(cx - 6 + i, 20 - i * 3, rp[1]);
      if (v === 0) { b.rect(cx - 10, 22, 20, 3, rp[1]); b.row(22, cx - 10, cx + 9, rp[2]); b.row(24, cx - 8, cx + 7, rp[0]); b.px(cx - 10, 24, 0); b.px(cx + 9, 24, 0); b.rect(cx - 2, 16, 4, 3, P.n4); b.px(cx + 1, 18, P.n2); }
      else if (v === 1) { b.rect(cx - 5, 22, 19, 3, rp[1]); b.row(22, cx - 5, cx + 13, rp[2]); b.row(24, cx - 3, cx + 12, rp[0]); b.px(cx + 13, 24, 0); b.rect(cx + 2, 16, 4, 3, P.n4); }
      else if (v === 2) { b.rect(cx + 6, 20, 12, 3, rp[1]); b.row(20, cx + 6, cx + 17, rp[2]); b.row(22, cx + 6, cx + 16, rp[0]); b.px(cx + 17, 22, 0); b.rect(cx + 8, 16, 3, 3, P.n4); }
      else if (v === 3) { b.rect(cx + 10, 20, 5, 2, rp[1]); b.row(22, cx - 13, cx + 9, rp[1]); }
      else { b.row(22, cx - 13, cx + 12, rp[1]); b.rect(cx - 3, 20, 6, 2, rp[0]); b.row(21, cx - 2, cx + 1, 0); }
      b.outline(rp.o);
    } else if (kind === 'beanie') {
      dome(12, 19, function (x, y, hw) { var c = domeCol(x, y, hw); return ((x - cx + 40) % 4 === 0) ? (c === rp[3] ? rp[2] : rp[1]) : c; });
      for (x = cx - 5; x < cx + 5; x++) b.px(x, 12, rp[2]);
      for (y = 19; y <= 22; y++) for (x = cx - 13; x < cx + 13; x++) b.px(x, y, ((x - cx + 40) % 3 === 0) ? rp[2] : (x - cx > 7 ? rp[2] : rp[3]));
      b.row(22, cx - 13, cx + 12, rp[1]);
      b.outline(rp.o);
      var pom = new Buf(FW, FH); pom.ball(cx, 9.5, 4, 4, R4(P.n1, P.n2, P.n3, P.n4)); pom.px(cx - 2, 11, P.n2); pom.px(cx + 1, 8, P.n2); pom.outline(SNOW.o); b.blit(pom, 0, 0);
    } else if (kind === 'ribbon') {
      var bx = [cx + 7, cx + 4, cx - 9, cx - 4, cx][v], by = [16, 15, 17, 15, 15][v], s = v === 0 || v === 4 ? 6 : 5;
      b.poly([bx, by, bx - s, by - 4, bx - s - 1, by, bx - s, by + 5], rp[2]); b.poly([bx, by, bx + s, by - 4, bx + s + 1, by, bx + s, by + 5], rp[2]);
      b.line(bx - s, by - 3, bx - 2, by - 1, rp[3]); b.line(bx + 2, by + 1, bx + s - 1, by + 4, rp[1]); b.line(bx + s, by - 3, bx + s, by + 3, rp[1]); b.line(bx - 2, by + 1, bx - s + 1, by + 3, rp[1]);
      b.rect(bx - 1, by - 2, 3, 5, rp[3]); b.col(bx + 1, by - 1, by + 2, rp[1]);
      if (v >= 3) { b.line(bx - 1, by + 3, bx - 3, by + 8, rp[2], 2); b.line(bx + 1, by + 3, bx + 3, by + 8, rp[1], 2); }
      b.outline(rp.o);
    } else if (kind === 'flower') {
      var fx = [cx - 9, cx - 10, cx - 3, cx - 10, cx + 8][v], fy = [21, 21, 20, 21, 21][v], a;
      for (i = 0; i < 5; i++) { a = (i / 5 * 360 - 90) * Math.PI / 180; b.ell(fx + 0.5 + Math.cos(a) * 3.2, fy + 0.5 + Math.sin(a) * 3.2, 2.3, 2.3, i < 2 || i === 4 ? rp[3] : rp[2]); }
      b.px(fx + 3, fy + 3, rp[1]); b.px(fx + 2, fy + 4, rp[1]);
      b.rect(fx, fy, 2, 2, P.y3); b.px(fx + 1, fy + 1, P.y1);
      b.px(fx - 3, fy + 4, P.g2); b.px(fx - 4, fy + 5, P.g3); b.px(fx - 3, fy + 5, P.g1);
      b.outline(rp.o);
    } else if (kind === 'bandana') {
      dome(14, 21, function (x, y, hw) { var c = domeCol(x, y, hw); return ((x - cx + 40) % 4 === 1 && y % 3 === 0) ? P.n4 : c; });
      b.row(21, cx - 13, cx + 12, rp[1]); b.row(20, cx - 13, cx - 4, rp[3]);
      if (v === 0 || v === 1) { b.rect(cx + 11, 22, 3, 4, rp[1]); b.px(cx + 13, 26, rp[1]); }
      else if (v === 2) { b.rect(cx - 15, 19, 3, 3, rp[2]); b.line(cx - 15, 22, cx - 17, 27, rp[1], 2); b.line(cx - 13, 22, cx - 13, 26, rp[2], 2); }
      else { var kx = v === 3 ? cx - 5 : cx; b.rect(kx - 2, 21, 4, 3, rp[3]); b.line(kx - 2, 24, kx - 4, 29, rp[2], 2); b.line(kx + 1, 24, kx + 3, 28, rp[1], 2); }
      b.outline(rp.o);
    }
  }
  function pick(list, i, def) { i = i == null ? (def || 0) : i | 0; return list[((i % list.length) + list.length) % list.length]; }
  function resolveLook(look) {
    var L = (root.FarmData && root.FarmData.LOOKS) || {}, hc = look.hairColor;
    return {
      skin: skinRamp(pick(L.skin || ['#F6D3B5'], look.skin)),
      hair: pick(L.hair || ['short'], look.hair),
      hairRp: hairRamp(typeof hc === 'string' && /^#?[0-9a-f]{3,6}$/i.test(hc) ? hc : pick(L.hairColor || ['#4A3428'], hc)),
      eyes: hex(pick(L.eyes || ['#3A2A22'], look.eyes)),
      top: pick(L.top || ['tee'], look.top), topRp: ramp(pick(L.topColor || ['#5C8FD6'], look.topColor)),
      bottom: pick(L.bottom || ['pants'], look.bottom), bottomRp: ramp(pick(L.bottomColor || ['#4A5A7A'], look.bottomColor)),
      hat: pick(L.hat || ['none'], look.hat), hatRp: ramp(pick(L.hatColor || ['#E3C77A'], look.hatColor))
    };
  }
  function hairRamp(h) { var c = hex(h), r = [shade(c, -0.4), shade(c, -0.2), c, shade(c, 0.28)]; r.o = mix(shade(c, -0.55), P.ink, 0.45); return r; }
  // 皮膚的暗部往紅棕偏，不要發灰
  function skinRamp(h) {
    var c = hex(h), r = [mix(c, hex('#7a3f3c'), 0.5), mix(c, hex('#c0705e'), 0.36), c, mix(c, hex('#fff6e8'), 0.5)];
    r.o = mix(mix(c, hex('#6a3530'), 0.72), P.ink, 0.3);
    return r;
  }
  var HAT_COVERS = { straw: 1, cap: 1, beanie: 1, bandana: 1 };
  /* 一個視角的頭：{ under 後髮, head 頭＋臉＋前髮, over 髮束, hat } */
  function buildHeadParts(L, v) {
    var covered = !!HAT_COVERS[L.hat], hb = layerHairBack(v, L.hair, L.hairRp, covered), head = new Buf(FW, FH), t = new Buf(FW, FH), hat = null;
    layerHead(head, v, L.skin);
    layerFace(head, v, L.skin, L.eyes);
    layerHairFront(t, v, L.hair, L.hairRp, covered);
    head.blit(t, 0, 0);
    if (L.hat !== 'none') { hat = new Buf(FW, FH); layerHat(hat, v, L.hat, L.hatRp); }
    return { under: hb.under, head: head, over: hb.over, hat: hat };
  }
  function buildFrame(L, v, col, hp) {
    var p = (v === 2 ? POSE_S : POSE_F)[col], f = new Buf(FW, FH), t, back = v >= 3;
    function layer(fn) { t = new Buf(FW, FH); fn(t); f.blit(t, 0, 0); }
    function arms(which) { layer(function (b) { layerArms(b, v, p, L.top, L.topRp, L.skin, which); }); }
    if (!back && hp.under) f.blit(hp.under, 0, p.bob);
    if (v === 2) arms('far');
    if (back && p.front) arms();
    layer(function (b) { layerBody(b, v, p, L.skin); });
    layer(function (b) { layerBottom(b, v, p, L.bottom, L.bottomRp); });
    layer(function (b) { layerTop(b, v, p, L.top, L.topRp, L.skin); });
    if (!p.armsTop && !(back && p.front)) arms();
    f.blit(hp.head, 0, p.bob);
    if (back && hp.under) f.blit(hp.under, 0, p.bob);
    if (hp.over) f.blit(hp.over, 0, p.bob);
    if (hp.hat) f.blit(hp.hat, 0, p.bob);
    if (p.armsTop) arms();
    return f;
  }
  function buildCharacter(look) {
    var L = resolveLook(look), sheet = new Buf(FW * 9, FH * 8), v, col, hp, f, mirror = { 1: 7, 2: 6, 3: 5 };
    for (v = 0; v < 5; v++) {
      hp = buildHeadParts(L, v);
      for (col = 0; col < 9; col++) {
        f = buildFrame(L, v, col, hp);
        sheet.blit(f, col * FW, v * FH);
        if (mirror[v]) sheet.blit(f, col * FW, mirror[v] * FH, true);
      }
    }
    return sheet;
  }
  function buildPortrait(look) {
    var L = resolveLook(look), f = buildFrame(L, 0, 0, buildHeadParts(L, 0)), b = new Buf(48, 48), x, y;
    for (y = 0; y < 48; y++) for (x = 0; x < 48; x++) b.px(x, y, f.get(x, y + 5));
    return b;
  }

  /* ───────────── 特效 ───────────── */
  var STAR_ROWS = ['....aa....', '....aa....', '...abba...', 'aaaabbaaaa', '.abbbbbba.', '..abbbba..', '..abbbba..', '.abbaabba.', '.aba..aba.', '.a......a.'];
  var FX_KEYS = ['shadow', 'rain', 'snow', 'petal', 'leaf', 'firefly', 'splash.0', 'splash.1', 'splash.2', 'splash.3', 'bobber', 'star.1', 'star.2', 'star.3', 'drop', 'heart', 'note', 'zzz', 'sparkle.0', 'sparkle.1', 'sparkle.2', 'light'];
  function buildFx(key) {
    var b, x, y, i, m;
    switch (key) {
      case 'shadow': b = new Buf(28, 10); b.ell(14, 5, 14, 5, hex('#1c1830', 46)); b.ell(14, 5, 11.5, 3.6, hex('#1c1830', 84)); return b;
      case 'shadowSmall': b = new Buf(20, 6); b.ell(10, 3, 10, 3, hex('#1c1830', 46)); b.ell(10, 3, 7.5, 2, hex('#1c1830', 80)); return b;
      case 'rain': b = new Buf(2, 10); for (y = 0; y < 10; y++) { b.px(y < 5 ? 1 : 0, y, hex('#d0f0ee', y < 3 ? 90 : y < 7 ? 150 : 210)); } return b;
      case 'snow': b = new Buf(4, 4); b.rect(1, 0, 2, 4, P.n4); b.rect(0, 1, 4, 2, P.n4); b.px(2, 2, P.n2); b.px(3, 2, P.n2); b.px(2, 3, P.n2); return b;
      case 'petal': b = new Buf(6, 6); b.stamp(0, 0, ['..ll..', '.lppl.', 'lpppp.', 'pppdp.', '.pdd..', '..d...'], { l: P.pk3, p: P.pk2, d: P.pk1 }); return b;
      case 'leaf': b = new Buf(6, 6); b.stamp(0, 0, ['...ll.', '..lool', '.loood', 'loodd.', 'odd...', 'w.....'], { l: P.y2, o: P.rd2, d: P.rd1, w: P.wd1 }); return b;
      case 'firefly': b = new Buf(8, 8); b.ell(4, 4, 4, 4, hex('#f9e07a', 50)); b.ell(4, 4, 2.6, 2.6, hex('#f9e07a', 130)); b.rect(3, 3, 2, 2, P.cream); b.px(3, 3, P.n4); return b;
      case 'bobber': b = new Buf(10, 12); b.col(4, 0, 2, P.inkBrown); b.col(5, 0, 2, P.inkBrown); b.ball(5, 6, 3.6, 3.6, RED); b.rect(1, 6, 8, 5, 0); b.rect(2, 6, 6, 2, P.n4); b.rect(3, 8, 4, 2, P.n3); b.px(7, 7, P.n2); b.px(6, 9, P.n2); b.px(4, 10, P.r2); b.px(5, 10, P.r2); b.outline(P.ink); return b;
      case 'drop': b = new Buf(8, 10); b.ball(4, 6, 3, 3, R4(P.w1, P.w2, P.w3, P.w4)); b.poly([4, 0, 6, 5, 2, 5], P.w3); b.px(3, 2, P.w3); b.px(4, 1, P.w3); b.px(3, 5, P.w4); b.px(3, 6, P.w4); b.outline(P.w0); return b;
      case 'heart': b = new Buf(12, 12); b.stamp(1, 1, ['.ll..rr...', 'lwlrrrrd..', 'llrrrrrd..', 'lrrrrrrd..', '.rrrrrd...', '..rrrd....', '...rd.....', '....d.....'], { l: P.pk2, w: P.n4, r: hex('#e8566a'), d: P.rd1 }); b.outline(P.rd0); return b;
      case 'note': b = new Buf(12, 12); b.rect(5, 1, 2, 8, P.b2); b.rect(7, 1, 3, 2, P.b2); b.px(9, 3, P.b2); b.px(10, 3, P.b1); b.ell(4.5, 9, 2.6, 2, P.b2); b.px(3, 8, P.b3); b.px(5, 1, P.b3); b.outline(P.ink); return b;
      case 'zzz': b = new Buf(16, 12); b.stamp(1, 5, ['zzzzz', '...z.', '..z..', '.z...', 'zzzzz'], { z: P.n4 }); b.stamp(8, 2, ['zzzz', '..z.', '.z..', 'zzzz'], { z: P.n3 }); b.stamp(13, 0, ['zz', '.z', 'zz'], { z: P.n2 }); b.outline(P.b1); return b;
      case 'light':
        // 暖色的燈光：一圈一圈往外變淡，圈和圈之間用格點過渡
        b = new Buf(128, 128);
        for (y = 0; y < 128; y++) for (x = 0; x < 128; x++) {
          var d = Math.sqrt((x - 63.5) * (x - 63.5) + (y - 63.5) * (y - 63.5)) / 64, lv, fr;
          if (d >= 1) continue;
          lv = (1 - d) * 6; fr = lv - Math.floor(lv); lv = Math.floor(lv);
          if (fr > 0.72 && ((x + y) & 1)) lv += 1; else if (fr > 0.9) lv += 1;
          if (lv <= 0) { if (fr > 0.45 && ((x & 1) === 0 && (y & 1) === 0)) lv = 1; else continue; }
          b.px(x, y, hex(lv > 4 ? '#fff0c0' : '#ffd98a', [0, 22, 44, 70, 100, 135, 170][Math.min(6, lv)]));
        }
        return b;
    }
    if ((m = /^star\.([123])$/.exec(key))) {
      b = new Buf(10, 10);
      var q = +m[1], a = q === 1 ? P.r3 : q === 2 ? P.y2 : P.pk2, c = q === 1 ? P.n4 : q === 2 ? P.y3 : P.cream;
      b.stamp(0, 0, STAR_ROWS, { a: a, b: c });
      if (q === 3) b.map(function (col, x, y) { var k = x + y; return col === c ? (k < 8 ? P.cream : P.n4) : (k < 6 ? P.pk2 : k < 9 ? P.y2 : k < 12 ? P.g4 : k < 15 ? P.w3 : P.pu3); });
      else { b.px(2, 3, q === 1 ? P.r2 : P.y1); b.px(8, 4, q === 1 ? P.r2 : P.y1); b.px(6, 7, q === 1 ? P.r2 : P.y1); b.px(7, 8, q === 1 ? P.r2 : P.y1); b.px(8, 9, q === 1 ? P.r1 : P.y1); }
      b.outline(q === 1 ? P.r0 : q === 2 ? hex('#7a4a1e') : P.pu1);
      return b;
    }
    if ((m = /^splash\.([0-3])$/.exec(key))) {
      b = new Buf(16, 16); i = +m[1];
      var rx = 2.5 + i * 1.6, ry = 1.2 + i * 0.7, t, al = [255, 230, 180, 110][i];
      for (t = 0; t < 6.283; t += 0.08) b.px(Math.round(8 + Math.cos(t) * rx - 0.5), Math.round(11 + Math.sin(t) * ry - 0.5), withA(Math.sin(t) < 0 ? P.w4 : P.w3, al));
      if (i < 3) { var up = [3, 6, 4][i]; b.px(8, 10 - up, P.w4); b.px(8, 11 - up, P.w3); b.px(5 - i, 9 - up + i * 2, P.w4); b.px(11 + i, 9 - up + i * 2, P.w4); if (i === 0) { b.px(7, 9, P.w4); b.px(9, 9, P.w4); b.px(8, 8, P.n4); } if (i === 1) { b.px(6, 6, P.w3); b.px(10, 5, P.w3); } }
      return b;
    }
    if ((m = /^sparkle\.([0-2])$/.exec(key))) {
      b = new Buf(12, 12); i = +m[1];
      var n = [1, 3, 5][i];
      b.rect(6 - n, 5, n * 2 + 1, 1, P.y3); b.rect(6, 5 - n, 1, n * 2 + 1, P.y3); b.px(6, 5, P.n4);
      if (i > 0) { b.px(5, 5, P.n4); b.px(7, 5, P.n4); b.px(6, 4, P.n4); b.px(6, 6, P.n4); b.px(5, 4, P.y3); b.px(7, 4, P.y3); b.px(5, 6, P.y3); b.px(7, 6, P.y3); }
      if (i === 2) { b.px(2, 1, P.cream); b.px(10, 9, P.cream); b.px(10, 1, P.y2); b.px(2, 9, P.y2); }
      return b;
    }
    return null;
  }
  var buildObject = buildObject || function () { return null; }, buildCrop = buildCrop || function () { return null; }, buildIcon = buildIcon || function () { return null; };
  var buildCharacter = buildCharacter || function () { return placeholder(432, 512, 'char'); }, buildPortrait = buildPortrait || function () { return placeholder(48, 48, 'p'); }, buildFx = buildFx || function () { return null; };
  var CHAR_LAYERS = CHAR_LAYERS || [], OBJECT_KEYS = OBJECT_KEYS || [], FX_KEYS = FX_KEYS || [];

  /* ───────────── 對外介面（全部同步、有快取、第一次要用才畫） ───────────── */
  var objCache = {}, cropCache = {}, iconCache = {}, charCache = {}, portraitCache = {}, fxCache = {};
  function object(key, season) {
    var S = seasonOf(season), k = key + '|' + S.id, o = objCache[k], r;
    if (o) return o;
    try { r = buildObject(String(key), S); } catch (e) { r = null; if (root.console) root.console.warn('[FarmArt] object ' + key, e); }
    if (!r) { r = { buf: placeholder(T, T, 'object:' + key), ax: 0, ay: T }; }
    o = objCache[k] = { canvas: r.buf.toCanvas(), ax: r.ax, ay: r.ay };
    return o;
  }
  function crop(id, stage) {
    var k = id + '|' + stage, c = cropCache[k], b;
    if (c) return c;
    try { b = buildCrop(String(id), stage | 0); } catch (e) { b = null; if (root.console) root.console.warn('[FarmArt] crop ' + id, e); }
    if (!b) b = placeholder(32, 48, 'crop:' + id + '.' + stage);
    return (cropCache[k] = b.toCanvas());
  }
  function icon(id) {
    var c = iconCache[id], b;
    if (c) return c;
    try { b = buildIcon(String(id)); } catch (e) { b = null; if (root.console) root.console.warn('[FarmArt] icon ' + id, e); }
    if (!b) b = placeholder(32, 32, 'icon:' + id);
    return (iconCache[id] = b.toCanvas());
  }
  function lookKey(look) {
    look = look || {};
    return [look.skin, look.hair, look.hairColor, look.eyes, look.top, look.topColor, look.bottom, look.bottomColor, look.hat, look.hatColor].join(',');
  }
  function character(look) {
    var k = lookKey(look);
    return charCache[k] || (charCache[k] = buildCharacter(look || {}).toCanvas());
  }
  function portrait(look) {
    var k = lookKey(look);
    return portraitCache[k] || (portraitCache[k] = buildPortrait(look || {}).toCanvas());
  }
  function fx(key) {
    var c = fxCache[key], b;
    if (c) return c;
    try { b = buildFx(String(key)); } catch (e) { b = null; }
    if (!b) b = placeholder(16, 16, 'fx:' + key);
    return (fxCache[key] = b.toCanvas());
  }

  root.FarmArt = {
    T: T, PALETTE: PALETTE,
    tileset: tileset, object: object, crop: crop, icon: icon, character: character, portrait: portrait, fx: fx,
    layers: CHAR_LAYERS,
    FRAME_W: 48, FRAME_H: 64, DIRS: 8, COLS: 9,
    objectKeys: OBJECT_KEYS, fxKeys: FX_KEYS
  };
})(typeof window !== 'undefined' ? window : this);

/* WARMTH 頭像框引擎 FrameKit
   形狀輪廓 → 每個圖層各自畫好、用材質打光（在 CPU 上算法線與光影）→ 每一格依時間合成，加上動態特效。
   同一套程式負責：工坊的即時預覽、列表縮圖、聊天／朋友圈上的頭像框、匯出的每一格。
   設計座標：512×512，中心 (0,0)；頭像框外徑 R（預設 176）。所有動畫都是「循環長度 L 秒」的週期函數，所以匯出的動圖能無縫循環。 */
(function () {
  'use strict';
  var S = 512;
  var FK = window.FrameKit = window.FrameKit || {};
  FK.S = S;
  // 素材包圖片的位置：跟這個檔案同一層的 frame-pack/（工坊、聊天、朋友圈都從 os/ 載入）
  var PACK_BASE = (function () { try { return new URL('frame-pack/', (document.currentScript && document.currentScript.src) || location.href).href; } catch (e) { return 'frame-pack/'; } })();

  // ---------------------------------------------------------------- 小工具
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function frac(x) { return x - Math.floor(x); }
  function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967296; }
  function h2(x, y, s) { return hash((Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0); }
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
  function vnoise(x, y, s) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s, o) { var t = 0, a = 0.5, f = 1, n = 0; for (var i = 0; i < o; i++) { t += a * vnoise(x * f, y * f, s + i * 17); n += a; a *= 0.5; f *= 2.03; } return t / n; }
  function mk(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function ctx2(c, read) { return c.getContext('2d', read ? { willReadFrequently: true } : undefined); }
  var TAU = Math.PI * 2, RAD = Math.PI / 180;
  FK.util = { clamp: clamp, lerp: lerp, sstep: sstep, frac: frac, hash: hash, h2: h2, rng: rng, vnoise: vnoise, fbm: fbm, mk: mk };

  // ---------------------------------------------------------------- 顏色
  function hexRGB(h) {
    h = String(h || '#000').trim(); if (h[0] === '#') h = h.slice(1);
    if (h.length === 3) h = h.replace(/./g, function (m) { return m + m; });
    var n = parseInt(h.slice(0, 6), 16); if (!isFinite(n)) n = 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbHex(r, g, b) { return '#' + [r, g, b].map(function (v) { v = clamp(Math.round(v), 0, 255); return (v < 16 ? '0' : '') + v.toString(16); }).join('').toUpperCase(); }
  function rgbHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255; var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
    if (d) { s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [h, s, l];
  }
  function hslRgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360;
    if (!s) return [l * 255, l * 255, l * 255];
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    function f(t) { t = t < 0 ? t + 1 : t > 1 ? t - 1 : t; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }
    return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
  }
  function shift(hex, dl, ds, dh) { var c = hexRGB(hex), h = rgbHsl(c[0], c[1], c[2]); var o = hslRgb(h[0] + (dh || 0), clamp(h[1] + (ds || 0), 0, 1), clamp(h[2] + (dl || 0), 0, 1)); return rgbHex(o[0], o[1], o[2]); }
  function mix(a, b, t) { var x = hexRGB(a), y = hexRGB(b); return rgbHex(lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)); }
  function lum(hex) { var c = hexRGB(hex).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  FK.color = { hexRGB: hexRGB, rgbHex: rgbHex, rgbHsl: rgbHsl, hslRgb: hslRgb, shift: shift, mix: mix, lum: lum };

  // 調色盤角色：a 主色、b 輔色、c 點綴；後面加 + 變亮、- 變暗；其餘是固定的素材色
  var FIXED = {
    w: '#FFFFFF', k: '#1B1622', g: '#E8C26A', s: '#D9DFEA', r: '#E23D5A', gr: '#5FAE6E', y: '#FFD65C', p: '#FF9EB8', pk: '#FFC6D6',
    ck: '#D9A066', cr: '#FFF4E2', br: '#7A4A2A', bl: '#4C7BD9', em: '#1FA67A', sa: '#2F5BD8', ru: '#D0244A', jd: '#79C9A2', sk: '#9FD6FF',
    or: '#FF9F45', pu: '#9B7BFF', ink: '#20242F', rd: '#C8283C', cy: '#5EF2FF', mg: '#FF4FD8', lm: '#B6FF5C', gy: '#8A8FA3', pe: '#F4EEF8'
  };
  FK.FIXED = FIXED;
  function roleColor(role, pal) {
    if (!role) return pal.a;
    if (role[0] === '#') return role;
    var m = /^([a-z]+)([+-]*)$/.exec(role); if (!m) return pal.a;
    var base = (m[1] === 'a' || m[1] === 'b' || m[1] === 'c') ? pal[m[1]] : FIXED[m[1]] || pal.a;
    var d = 0; for (var i = 0; i < m[2].length; i++) d += m[2][i] === '+' ? 0.16 : -0.16;
    return d ? shift(base, d) : base;
  }
  FK.roleColor = roleColor;

  // ---------------------------------------------------------------- 材質（規格 03 的 18 種＋霧面、平面）
  // k：著色模型；p：選這個材質時建議的參數
  var MATS = {
    glass: { n: 'Liquid Glass', d: '液態折射、透明高光、背景扭曲', k: 'glass', shin: 140, p: { rough: 0.12, op: 0.5, refl: 0.6, refr: 0.7, glow: 0.05, tex: 0.1, thick: 0.75 } },
    crystal: { n: '水晶', d: '多面切割、透光、稜角反射', k: 'glass', facet: 9, shin: 220, p: { rough: 0.1, op: 0.6, refl: 0.7, refr: 0.45, glow: 0.08, tex: 0.2, thick: 0.7 } },
    diamond: { n: '鑽石', d: '色散、璀璨閃光、多角度反射', k: 'glass', facet: 16, disp: 1, shin: 300, p: { rough: 0.05, op: 0.62, refl: 0.9, refr: 0.6, glow: 0.12, tex: 0.3, thick: 0.75 } },
    pearl: { n: '珍珠', d: '柔和虹彩、細膩珠光', k: 'pearl', shin: 36, p: { rough: 0.45, op: 1, refl: 0.45, refr: 0, glow: 0.05, tex: 0.4, thick: 0.75 } },
    silk: { n: '絲綢', d: '柔軟褶皺、方向性光澤', k: 'silk', shin: 46, p: { rough: 0.35, op: 1, refl: 0.5, refr: 0, glow: 0, tex: 0.55, thick: 0.5 } },
    lace: { n: '蕾絲', d: '精細鏤空、布料編織紋理', k: 'lace', shin: 12, p: { rough: 0.8, op: 1, refl: 0.1, refr: 0, glow: 0, tex: 0.7, thick: 0.25 } },
    velvet: { n: '絲絨', d: '柔和絨面、深淺色變化', k: 'velvet', shin: 8, p: { rough: 0.85, op: 1, refl: 0.2, refr: 0, glow: 0, tex: 0.5, thick: 0.55 } },
    plush: { n: '毛絨', d: '細密纖維、蓬鬆立體感', k: 'plush', shin: 6, p: { rough: 0.95, op: 1, refl: 0.05, refr: 0, glow: 0, tex: 0.7, thick: 0.7 } },
    metal: { n: '金屬', d: '金、銀、銅、鉑金、拉絲效果', k: 'metal', shin: 90, p: { rough: 0.3, op: 1, refl: 0.8, refr: 0, glow: 0, tex: 0.35, thick: 0.7 } },
    lmetal: { n: '液態金屬', d: '流動反光、不規則表面', k: 'metal', blob: 1, shin: 140, p: { rough: 0.12, op: 1, refl: 0.95, refr: 0, glow: 0, tex: 0.7, thick: 0.85 } },
    jelly: { n: '果凍', d: '半透明、柔軟、彈性形變', k: 'jelly', shin: 70, p: { rough: 0.25, op: 0.85, refl: 0.5, refr: 0.3, glow: 0.12, tex: 0.2, thick: 0.9 } },
    enamel: { n: '琺瑯', d: '彩色釉面、金屬包邊', k: 'enamel', shin: 160, p: { rough: 0.15, op: 1, refl: 0.6, refr: 0, glow: 0, tex: 0.6, thick: 0.55 } },
    ceramic: { n: '陶瓷', d: '光滑釉面、細微冰裂紋', k: 'ceramic', shin: 180, p: { rough: 0.12, op: 1, refl: 0.55, refr: 0, glow: 0, tex: 0.45, thick: 0.6 } },
    holo: { n: '全息', d: '彩虹反射、視角變色', k: 'holo', shin: 90, p: { rough: 0.22, op: 1, refl: 0.7, refr: 0, glow: 0.15, tex: 0.5, thick: 0.55 } },
    paper: { n: '復古紙張', d: '紙纖維、印刷顆粒、燙金', k: 'paper', shin: 6, p: { rough: 0.9, op: 1, refl: 0.1, refr: 0, glow: 0, tex: 0.65, thick: 0.25 } },
    resin: { n: '樹脂', d: '透明封裝、內嵌花瓣與亮片', k: 'resin', shin: 170, p: { rough: 0.12, op: 0.8, refl: 0.6, refr: 0.35, glow: 0.05, tex: 0.6, thick: 0.8 } },
    ice: { n: '冰晶', d: '霧面結霜、透明冰層', k: 'ice', facet: 6, shin: 200, p: { rough: 0.2, op: 0.7, refl: 0.6, refr: 0.4, glow: 0.05, tex: 0.6, thick: 0.6 } },
    pixel: { n: '像素', d: '像素網格、限定色盤', k: 'pixel', p: { rough: 0.5, op: 1, refl: 0.3, refr: 0, glow: 0, tex: 0.5, thick: 0.5 } },
    matte: { n: '霧面', d: '柔和漫射、低反光', k: 'matte', shin: 12, p: { rough: 0.8, op: 1, refl: 0.15, refr: 0, glow: 0, tex: 0.2, thick: 0.55 } },
    flat: { n: '平面', d: '不打光，保留原本的顏色', k: 'flat', p: { rough: 0.5, op: 1, refl: 0, refr: 0, glow: 0, tex: 0, thick: 0 } }
  };
  FK.MATS = MATS;

  // ---------------------------------------------------------------- 形狀輪廓
  var SHAPES = {
    circle: { n: '圓形' }, square: { n: '方形' }, heart: { n: '愛心' }, octagon: { n: '八角形' }, hexagon: { n: '六角形' },
    scallop: { n: '花邊圓' }, star: { n: '星形' }, crescent: { n: '月牙形' }, camera: { n: '相機形' }, bunny: { n: '兔耳形' },
    cat: { n: '貓耳形' }, cloud: { n: '雲朵形' }, stamp: { n: '郵票形' }, gem: { n: '寶石形' }, blob: { n: '不規則' },
    custom: { n: '自訂 SVG' }, draw: { n: '手繪遮罩' }
  };
  FK.SHAPES = SHAPES;

  function polar(fn, n) { var o = []; for (var i = 0; i < n; i++) { var t = -Math.PI / 2 + TAU * i / n, r = fn(t); o.push([r * Math.cos(t), r * Math.sin(t)]); } return o; }
  function supEll(a, b, p, n) { var o = []; for (var i = 0; i < n; i++) { var t = -Math.PI / 2 + TAU * i / n, c = Math.cos(t), s = Math.sin(t); o.push([a * Math.sign(c) * Math.pow(Math.abs(c), 2 / p), b * Math.sign(s) * Math.pow(Math.abs(s), 2 / p)]); } return o; }
  function regPoly(n, r, rot) { var o = []; for (var i = 0; i < n; i++) { var t = rot - Math.PI / 2 + TAU * i / n; o.push([r * Math.cos(t), r * Math.sin(t)]); } return o; }
  function chaikin(p, it) { for (var k = 0; k < it; k++) { var q = []; for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length]; q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } p = q; } return p; }
  function densify(p, step) { var o = []; for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / step)); for (var j = 0; j < n; j++) o.push([lerp(a[0], b[0], j / n), lerp(a[1], b[1], j / n)]); } return o; }
  function resample(p, n) {
    var L = [0], tot = 0, i;
    for (i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length]; tot += Math.hypot(b[0] - a[0], b[1] - a[1]); L.push(tot); }
    if (!n) n = clamp(Math.round(tot / 3), 64, 900);
    var o = [], j = 0;
    for (i = 0; i < n; i++) {
      var d = tot * i / n; while (L[j + 1] < d) j++;
      var s = (d - L[j]) / Math.max(1e-6, L[j + 1] - L[j]), A = p[j], B = p[(j + 1) % p.length];
      o.push([lerp(A[0], B[0], s), lerp(A[1], B[1], s)]);
    }
    return o;
  }
  function pathOf(p) { var s = 'M' + p[0][0].toFixed(1) + ' ' + p[0][1].toFixed(1); for (var i = 1; i < p.length; i++) s += 'L' + p[i][0].toFixed(1) + ' ' + p[i][1].toFixed(1); return s + 'Z'; }
  FK.geo = { polar: polar, chaikin: chaikin, resample: resample, pathOf: pathOf, regPoly: regPoly };

  // 把任意填色的形狀描成一條輪廓（Moore 鄰點追蹤）——兔耳、貓耳、雲朵、相機、郵票、自訂路徑、手繪都走這裡
  function traceMask(draw) {
    var G = 240, cv = mk(G, G), x = ctx2(cv, true), sc = G / S;
    x.setTransform(sc, 0, 0, sc, G / 2, G / 2); x.fillStyle = '#000'; x.strokeStyle = '#000';
    draw(x);
    var dd = x.getImageData(0, 0, G, G).data, B = new Uint8Array(G * G), i, sx = -1, sy = -1;
    for (i = 0; i < G * G; i++) B[i] = dd[i * 4 + 3] > 127 ? 1 : 0;
    for (i = 0; i < G * G && sx < 0; i++) if (B[i]) { sx = i % G; sy = (i / G) | 0; }
    if (sx < 0) return null;
    var DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
    function on(x0, y0) { return x0 >= 0 && y0 >= 0 && x0 < G && y0 < G && B[y0 * G + x0] === 1; }
    var out = [[sx, sy]], cx = sx, cy = sy, back = 4, guard = G * G * 2;
    while (guard-- > 0) {
      var found = -1;
      for (var k = 1; k <= 8; k++) { var dI = (back + k) % 8; if (on(cx + DX[dI], cy + DY[dI])) { found = dI; break; } }
      if (found < 0) break;
      var px = cx + DX[(found + 7) % 8], py = cy + DY[(found + 7) % 8];
      cx += DX[found]; cy += DY[found];
      var bx = px - cx, by = py - cy; back = 0;
      for (var q = 0; q < 8; q++) if (DX[q] === bx && DY[q] === by) { back = q; break; }
      if (cx === sx && cy === sy) break;
      out.push([cx, cy]);
    }
    if (out.length < 8) return null;
    var pts = out.map(function (p) { return [(p[0] + 0.5 - G / 2) / sc, (p[1] + 0.5 - G / 2) / sc]; });
    return chaikin(chaikin(pts, 1), 1);
  }
  function rr(x, X, Y, W, H, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); }
  FK.rr = rr;

  var OL = new Map();
  function outlineOf(sh) {
    var key = JSON.stringify([sh.id, sh.R, sh.w, sh.round, sh.seed, sh.id === 'custom' ? sh.path : 0, sh.id === 'draw' ? sh.pts : 0]);
    if (OL.has(key)) return OL.get(key);
    var R = sh.R, w = sh.w, it = Math.round(clamp(sh.round, 0, 1) * 4), pts = null, inner = null;
    switch (sh.id) {
      case 'square': pts = supEll(R * 0.93, R * 0.93, lerp(16, 2.8, clamp(sh.round, 0, 1)), 320); break;
      case 'octagon': pts = chaikin(densify(regPoly(8, R, Math.PI / 8), 40), it); break;
      case 'hexagon': pts = chaikin(densify(regPoly(6, R * 1.03, 0), 40), it); break;
      case 'star': pts = chaikin(densify((function () { var o = []; for (var i = 0; i < 12; i++) { var t = -Math.PI / 2 + TAU * i / 12, r = i % 2 ? R * 0.8 : R * 1.06; o.push([r * Math.cos(t), r * Math.sin(t)]); } return o; })(), 30), it + 1); break;
      case 'gem': pts = chaikin(densify([[0, -1.1], [0.84, -0.48], [0.84, 0.48], [0, 1.1], [-0.84, 0.48], [-0.84, -0.48]].map(function (p) { return [p[0] * R, p[1] * R]; }), 40), Math.max(1, it)); break;
      case 'scallop': pts = polar(function (t) { return R * (0.955 + 0.045 * Math.cos(14 * t + Math.PI)); }, 420); break;
      case 'blob': pts = polar(function (t) { return R * (0.86 + 0.26 * (fbm(Math.cos(t) * 1.4 + 9, Math.sin(t) * 1.4 + 9, sh.seed | 0, 3) - 0.35)); }, 360); break;
      case 'heart': pts = (function () { var o = [], s = R / 16.2; for (var i = 0; i < 360; i++) { var t = TAU * i / 360; o.push([16 * Math.pow(Math.sin(t), 3) * s, (-(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) - 2.6) * s]); } return o; })(); break;
      case 'crescent': pts = polar(function () { return R; }, 300); inner = (function () { var d = clamp(w * 0.9, 10, 46), r = clamp(R - w * 0.55 - d, R * 0.5, R - 8); return polar(function () { return r; }, 240).map(function (p) { return [p[0] + d * 0.62, p[1] - d * 0.62]; }); })(); break;
      case 'camera': pts = traceMask(function (x) { rr(x, -R * 1.02, -R * 0.64, R * 2.04, R * 1.44, R * 0.2); x.fill(); rr(x, -R * 0.72, -R * 0.88, R * 0.5, R * 0.4, R * 0.07); x.fill(); rr(x, R * 0.42, -R * 0.8, R * 0.32, R * 0.3, R * 0.05); x.fill(); });
        inner = polar(function () { return clamp(R * 0.66 - w * 0.6, R * 0.38, R * 0.62); }, 240).map(function (p) { return [p[0], p[1] + R * 0.07]; }); break;
      case 'bunny': pts = traceMask(function (x) { x.beginPath(); x.arc(0, R * 0.1, R * 0.9, 0, TAU); x.fill(); [-1, 1].forEach(function (s) { x.beginPath(); x.ellipse(s * R * 0.36, -R * 0.84, R * 0.2, R * 0.46, s * 14 * RAD, 0, TAU); x.fill(); }); }); break;
      case 'cat': pts = traceMask(function (x) { x.beginPath(); x.arc(0, R * 0.08, R * 0.92, 0, TAU); x.fill(); x.lineJoin = 'round'; x.lineWidth = R * 0.12; [-1, 1].forEach(function (s) { x.beginPath(); x.moveTo(s * R * 0.86, -R * 0.14); x.lineTo(s * R * 0.66, -R * 1.02); x.lineTo(s * R * 0.12, -R * 0.74); x.closePath(); x.fill(); x.stroke(); }); }); break;
      case 'cloud': pts = traceMask(function (x) { x.beginPath(); x.arc(0, 0, R * 0.76, 0, TAU); x.fill(); for (var i = 0; i < 9; i++) { var t = TAU * i / 9 - Math.PI / 2; x.beginPath(); x.arc(Math.cos(t) * R * 0.66, Math.sin(t) * R * 0.66, R * 0.36, 0, TAU); x.fill(); } }); break;
      case 'stamp': pts = traceMask(function (x) { rr(x, -R * 0.92, -R * 0.92, R * 1.84, R * 1.84, R * 0.06); x.fill(); x.globalCompositeOperation = 'destination-out'; var n = 11, step = R * 1.84 / n; for (var i = 0; i <= n; i++) { var p = -R * 0.92 + i * step; [[p, -R * 0.92], [p, R * 0.92], [-R * 0.92, p], [R * 0.92, p]].forEach(function (c) { x.beginPath(); x.arc(c[0], c[1], step * 0.3, 0, TAU); x.fill(); }); } x.globalCompositeOperation = 'source-over'; }); break;
      case 'custom': pts = sh.path ? traceCustom(sh.path, R) : null; break;
      case 'draw': pts = sh.pts && sh.pts.length > 5 ? traceMask(function (x) { x.beginPath(); for (var i = 0; i < sh.pts.length; i += 2) x[i ? 'lineTo' : 'moveTo'](sh.pts[i] * R, sh.pts[i + 1] * R); x.closePath(); x.fill(); }) : null; break;
    }
    if (!pts) pts = polar(function () { return R; }, 240);
    pts = resample(pts);
    var o = { pts: pts, inner: inner ? resample(inner) : null, d: pathOf(pts), di: inner ? pathOf(resample(inner)) : null };
    o.nrm = normals(pts);
    if (OL.size > 40) OL.clear();
    OL.set(key, o);
    return o;
  }
  function normals(p) {
    var n = p.length, o = [];
    for (var i = 0; i < n; i++) {
      var a = p[(i - 1 + n) % n], b = p[(i + 1) % n], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1, nx = ty / l, ny = -tx / l;
      if (nx * p[i][0] + ny * p[i][1] < 0) { nx = -nx; ny = -ny; }
      o.push([nx, ny]);
    }
    return o;
  }
  // 自訂 SVG 路徑：只接受路徑指令與數字，先量出大小再縮放到框內
  function traceCustom(d, R) {
    if (!/^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]+$/.test(d) || d.length > 20000) return null;
    var p; try { p = new Path2D(d); } catch (e) { return null; }
    var G = 512, cv = mk(G, G), x = ctx2(cv, true), best = null;
    [1, 0.25, 4, 0.05, 20].some(function (sc) {
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, G, G); x.setTransform(sc, 0, 0, sc, G / 2, G / 2); x.fill(p);
      var dd = x.getImageData(0, 0, G, G).data, x0 = G, y0 = G, x1 = -1, y1 = -1;
      for (var i = 0; i < G * G; i++) if (dd[i * 4 + 3] > 100) { var X = i % G, Y = (i / G) | 0; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
      if (x1 < 0 || x0 <= 0 || y0 <= 0 || x1 >= G - 1 || y1 >= G - 1 || (x1 - x0) < 20) return false;
      best = { sc: sc, cx: ((x0 + x1) / 2 - G / 2) / sc, cy: ((y0 + y1) / 2 - G / 2) / sc, w: (x1 - x0) / sc, h: (y1 - y0) / sc };
      return true;
    });
    if (!best) return null;
    var f = (R * 2) / Math.max(best.w, best.h);
    return traceMask(function (y) { y.save(); y.scale(f, f); y.translate(-best.cx, -best.cy); y.fill(p); y.restore(); });
  }
  FK.outline = outlineOf;

  // ---------------------------------------------------------------- 模糊（用來算立體高度）
  function boxBlur(src, W, H, r, tmp) {
    var out = tmp || new Float32Array(W * H), P = new Float64Array(Math.max(W, H) + 1), inv = 1 / (2 * r + 1), x, y, i;
    var mid = new Float32Array(W * H);
    for (y = 0; y < H; y++) {
      var o = y * W; P[0] = 0; for (x = 0; x < W; x++) P[x + 1] = P[x] + src[o + x];
      for (x = 0; x < W; x++) mid[o + x] = (P[Math.min(W, x + r + 1)] - P[Math.max(0, x - r)]) * inv;
    }
    for (x = 0; x < W; x++) {
      P[0] = 0; for (y = 0; y < H; y++) P[y + 1] = P[y] + mid[y * W + x];
      for (y = 0; y < H; y++) out[y * W + x] = (P[Math.min(H, y + r + 1)] - P[Math.max(0, y - r)]) * inv;
    }
    return out;
  }
  function blur3(A, W, H, sigma) { var r = Math.max(1, Math.round(sigma * 0.7)); return boxBlur(boxBlur(boxBlur(A, W, H, r), W, H, r), W, H, r); }

  // ---------------------------------------------------------------- 材質打光（每個圖層各算一次，結果是一張畫布）
  // o: { bevel(px), ppu(每設計單位幾 px), ring:[cx,cy] 以中心為準的環形紋理, bg:畫布(折射用), pal:{a,b,c}, seed }
  function shadeCanvas(cv, matId, mp, o) {
    var M = MATS[matId] || MATS.matte; if (M.k === 'flat') return cv;
    if (M.k === 'pixel') return pixelate(cv, mp, o);
    var W = cv.width, H = cv.height, x2 = ctx2(cv, true), img = x2.getImageData(0, 0, W, H), d = img.data, N = W * H, i;
    var A = new Float32Array(N), any = 0;
    for (i = 0; i < N; i++) { A[i] = d[i * 4 + 3] / 255; if (d[i * 4 + 3]) any = 1; }
    if (!any) return cv;
    var u = o.ppu || 1, seed = o.seed | 0, tex = mp.tex, rough = mp.rough, cx = o.ring ? o.ring[0] : W / 2, cy = o.ring ? o.ring[1] : H / 2;
    var bev = Math.max(1, o.bevel * (0.3 + mp.thick * 0.95));
    var Hm = blur3(A, W, H, bev);
    var x, y, p, ang, rad, nv;
    // 高度紋理：液態金屬的流動表面、絲綢褶皺、毛絨纖維、絲絨絨面、紙纖維
    if (M.blob || M.k === 'silk' || M.k === 'plush' || M.k === 'velvet' || M.k === 'paper' || M.k === 'ice') {
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        p = y * W + x; if (A[p] < 0.01) continue;
        var X = x / u, Y = y / u;
        if (M.blob) nv = (fbm(X / 34, Y / 34, seed, 3) - 0.5) * 1.3 * tex;
        else if (M.k === 'silk') { ang = Math.atan2(y - cy, x - cx); nv = Math.sin((o.ring ? ang * 11 : X / 9) + fbm(X / 40, Y / 40, seed, 2) * 5) * 0.16 * tex; }
        else if (M.k === 'plush') nv = (h2(x, y, seed) - 0.5) * 0.35 * tex + (fbm(X / 6, Y / 6, seed, 2) - 0.5) * 0.3 * tex;
        else if (M.k === 'velvet') nv = (fbm(X / 3, Y / 3, seed, 2) - 0.5) * 0.12 * tex;
        else if (M.k === 'paper') nv = (vnoise(X / 1.2, Y / 9, seed) - 0.5) * 0.06 * tex;
        else nv = (fbm(X / 5, Y / 5, seed, 2) - 0.5) * 0.12 * tex;
        Hm[p] += nv * A[p];
      }
    }
    // 毛絨：邊緣長出細毛
    if (M.k === 'plush' && tex > 0.05) {
      var A2 = blur3(A, W, H, Math.max(1, u * 1.6));
      for (p = 0; p < N; p++) if (A[p] < 0.98 && A2[p] > 0.05) { var hr = h2(p % W, (p / W) | 0, seed + 3); if (hr < A2[p] * 1.4 * tex) { A[p] = Math.max(A[p], A2[p] * (0.6 + hr)); if (!d[p * 4 + 3]) { var q = p + (hr < 0.5 ? 2 : -2) * W; q = clamp(q, 0, N - 1); d[p * 4] = d[q * 4] || d[(p - 1) * 4] || 200; d[p * 4 + 1] = d[q * 4 + 1] || 200; d[p * 4 + 2] = d[q * 4 + 2] || 200; } } }
    }
    var bg = null; if (o.bg && M.k !== 'metal') { try { bg = ctx2(o.bg, true).getImageData(0, 0, W, H).data; } catch (e) { bg = null; } }
    var pal = o.pal || { a: '#FFFFFF', b: '#DDDDDD', c: '#888888' }, PA = hexRGB(pal.a), PB = hexRGB(pal.b), PC = hexRGB(pal.c);
    var Lx = -0.5, Ly = -0.64, Lz = 0.58, ll = Math.hypot(Lx, Ly, Lz); Lx /= ll; Ly /= ll; Lz /= ll;
    var Hx = Lx, Hy = Ly, Hz = Lz + 1, hl = Math.hypot(Hx, Hy, Hz); Hx /= hl; Hy /= hl; Hz /= hl;
    var shin = 3 + (M.shin || 40) * Math.pow(1 - rough, 1.4) * 1.6, refl = mp.refl, op = mp.op, glow = mp.glow;
    var str = (1.1 + 3.2 * mp.thick) * bev * 0.9, facet = M.facet || 0, fstep = facet ? TAU / facet : 0;
    var refr = (mp.refr || 0) * bev * 2.4, k = M.k;
    var out = new Uint8ClampedArray(N * 4);
    function cell(X, Y) { var xi = Math.floor(X), yi = Math.floor(Y), f1 = 9, f2 = 9, id = 0; for (var j = -1; j <= 1; j++) for (var q = -1; q <= 1; q++) { var gx = xi + q, gy = yi + j, px = gx + h2(gx, gy, seed + 5), py = gy + h2(gx, gy, seed + 9), dd = (px - X) * (px - X) + (py - Y) * (py - Y); if (dd < f1) { f2 = f1; f1 = dd; id = (gx * 7 + gy * 13) & 1023; } else if (dd < f2) f2 = dd; } return [Math.sqrt(f2) - Math.sqrt(f1), id]; }
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        p = y * W + x; var a = A[p];
        if (a < 0.004) continue;
        var hL = x > 0 ? Hm[p - 1] : 0, hR = x < W - 1 ? Hm[p + 1] : 0, hU = y > 0 ? Hm[p - W] : 0, hD = y < H - 1 ? Hm[p + W] : 0;
        var nx = -(hR - hL) * 0.5 * str, ny = -(hD - hU) * 0.5 * str, nz = 1, nl = Math.sqrt(nx * nx + ny * ny + 1);
        nx /= nl; ny /= nl; nz /= nl;
        if (facet) { var th = Math.atan2(ny, nx), sl = Math.sqrt(nx * nx + ny * ny); th = Math.round(th / fstep) * fstep + fstep * 0.25; sl = sl > 0.6 ? 0.78 : sl > 0.22 ? 0.5 : sl > 0.06 ? 0.22 : 0; nx = Math.cos(th) * sl; ny = Math.sin(th) * sl; nz = Math.sqrt(Math.max(0, 1 - sl * sl)); }
        var r = d[p * 4] / 255, g = d[p * 4 + 1] / 255, b = d[p * 4 + 2] / 255;
        var dif = nx * Lx + ny * Ly + nz * Lz; if (dif < 0) dif = 0;
        var ndh = nx * Hx + ny * Hy + nz * Hz; if (ndh < 0) ndh = 0;
        var sp = Math.pow(ndh, shin), fr = Math.pow(1 - nz, 2.6), R0, G0, B0, al = a * op;
        var X2 = x / u, Y2 = y / u;
        if (k === 'enamel') {
          var ce = cell(X2 / 11, Y2 / 11), line = ce[0] < 0.11 + 0.08 * (1 - tex);
          if (line) { var e1 = 0.75 + 0.45 * dif + sp * 1.4; R0 = 0.91 * e1; G0 = 0.76 * e1; B0 = 0.42 * e1; }
          else { var cc = ce[1] % 3 === 0 ? PA : ce[1] % 3 === 1 ? PB : PC, w2 = 0.35 + 0.35 * tex; r = lerp(r, cc[0] / 255, w2); g = lerp(g, cc[1] / 255, w2); b = lerp(b, cc[2] / 255, w2); R0 = r * (0.5 + 0.55 * dif) + sp * 1.2 * refl; G0 = g * (0.5 + 0.55 * dif) + sp * 1.2 * refl; B0 = b * (0.5 + 0.55 * dif) + sp * 1.2 * refl; }
        } else if (k === 'metal') {
          var rx = 2 * nz * nx, ry = 2 * nz * ny, t = ry;
          var env = t < -0.2 ? 0.75 + 0.35 * sstep(-0.2, -0.95, t) : t < 0.15 ? lerp(0.16, 0.75, sstep(0.15, -0.2, t)) : 0.2 + 0.4 * sstep(0.15, 0.95, t);
          env += 0.5 * Math.exp(-((rx + 0.55) * (rx + 0.55) + (ry + 0.5) * (ry + 0.5)) * 9);
          if (tex > 0.02 && !M.blob) { var aa = o.ring ? Math.atan2(y - cy, x - cx) : 0, rd = o.ring ? Math.hypot(x - cx, y - cy) / u : Y2; env *= 1 + (vnoise(aa * 22, rd * 1.8, seed) - 0.5) * 0.55 * tex; }
          var m2 = 0.55 + 0.75 * refl;
          R0 = r * env * m2 + sp * 0.9 + r * fr * 0.25; G0 = g * env * m2 + sp * 0.9 + g * fr * 0.25; B0 = b * env * m2 + sp * 0.9 + b * fr * 0.25;
        } else if (k === 'glass' || k === 'jelly' || k === 'resin' || k === 'ice') {
          var sx = 0, sy2 = 0, bR = 0.12, bG = 0.14, bB = 0.2;
          if (bg) {
            var ox = Math.round(x + nx * refr), oy = Math.round(y + ny * refr);
            ox = clamp(ox, 0, W - 1); oy = clamp(oy, 0, H - 1); var q2 = (oy * W + ox) * 4, ba = bg[q2 + 3] / 255;
            if (M.disp) { var o2 = clamp(Math.round(x + nx * refr * 1.35), 0, W - 1), q3 = (oy * W + o2) * 4, o3 = clamp(Math.round(x + nx * refr * 0.7), 0, W - 1), q4 = (oy * W + o3) * 4; bR = lerp(bR, bg[q3] / 255, bg[q3 + 3] / 255); bG = lerp(bG, bg[q2 + 1] / 255, ba); bB = lerp(bB, bg[q4 + 2] / 255, bg[q4 + 3] / 255); }
            else { bR = lerp(bR, bg[q2] / 255, ba); bG = lerp(bG, bg[q2 + 1] / 255, ba); bB = lerp(bB, bg[q2 + 2] / 255, ba); }
          } else { var ev = 0.5 + 0.42 * sstep(0.4, -0.7, ny); bR = bG = bB = ev; }
          var thick = Hm[p], tint = k === 'jelly' ? 0.75 : k === 'resin' ? 0.5 : k === 'ice' ? 0.35 : 0.28;
          var tr = k === 'jelly' ? 0.35 : 0.72;
          R0 = lerp(bR, bR * r, tint) * tr + r * (1 - tr) * (0.55 + 0.5 * dif);
          G0 = lerp(bG, bG * g, tint) * tr + g * (1 - tr) * (0.55 + 0.5 * dif);
          B0 = lerp(bB, bB * b, tint) * tr + b * (1 - tr) * (0.55 + 0.5 * dif);
          if (k === 'jelly') { var de = 1.15 - 0.35 * thick; R0 *= de; G0 *= de; B0 *= de; sp = sp + Math.pow(ndh, 24) * 0.22; }
          if (k === 'ice') { var fz = fbm(X2 / 2.2, Y2 / 2.2, seed + 1, 3); if (fz > 0.62 - 0.12 * tex) { var fa = (fz - 0.5) * 1.6 * tex; R0 += fa; G0 += fa; B0 += fa; } }
          if (k === 'resin') { var gx2 = Math.floor(X2 / 5), gy2 = Math.floor(Y2 / 5), hh = h2(gx2, gy2, seed + 7); if (hh > 1 - 0.07 * tex) { var dx = X2 / 5 - gx2 - 0.5, dy = Y2 / 5 - gy2 - 0.5, dr = dx * dx + dy * dy; if (dr < 0.05) { var fc = hh > 1 - 0.025 * tex ? PC : [255, 250, 230]; R0 = lerp(R0, fc[0] / 255, 0.85); G0 = lerp(G0, fc[1] / 255, 0.85); B0 = lerp(B0, fc[2] / 255, 0.85); } } }
          var edge = facet ? Math.abs(nx) + Math.abs(ny) : 0;
          R0 += sp * (1.05 + refl) + fr * 0.55 + edge * 0.08; G0 += sp * (1.05 + refl) + fr * 0.55 + edge * 0.08; B0 += sp * (1.05 + refl) + fr * 0.6 + edge * 0.1;
          var cau = Math.max(0, -(nx * Lx + ny * Ly)) * 0.22; R0 += cau * r; G0 += cau * g; B0 += cau * b;
          al = a * clamp(op + (1 - op) * (fr * 1.4 + sp * 1.2) + (k === 'jelly' ? 0.25 * thick : 0), 0, 1);
          if (M.disp && sp > 0.4) { var tw = h2(x >> 2, y >> 2, seed + 11); if (tw > 0.93) { R0 += 0.6; G0 += 0.6; B0 += 0.7; } }
        } else if (k === 'pearl' || k === 'holo') {
          var hue = (1 - nz) * 260 + (o.ring ? Math.atan2(y - cy, x - cx) / RAD * (k === 'holo' ? 1.5 : 0.5) : X2 * 1.4) + nx * 80;
          var ir = hslRgb(hue + 200, k === 'holo' ? 0.85 : 0.5, k === 'holo' ? 0.62 : 0.82), im = k === 'holo' ? 0.62 : 0.28 * (0.5 + tex);
          r = lerp(r, ir[0] / 255, im); g = lerp(g, ir[1] / 255, im); b = lerp(b, ir[2] / 255, im);
          var sh = k === 'pearl' ? 0.62 + 0.42 * dif : 0.55 + 0.55 * dif;
          R0 = r * sh + sp * (0.55 + 0.6 * refl) + fr * 0.3; G0 = g * sh + sp * (0.55 + 0.6 * refl) + fr * 0.3; B0 = b * sh + sp * (0.55 + 0.6 * refl) + fr * 0.34;
          if (k === 'pearl') { var sp2 = Math.pow(ndh, 8) * 0.18; R0 += sp2; G0 += sp2; B0 += sp2; }
        } else if (k === 'silk') {
          var tx2, ty2; if (o.ring) { var dxr = x - cx, dyr = y - cy, dl = Math.hypot(dxr, dyr) || 1; tx2 = -dyr / dl; ty2 = dxr / dl; } else { tx2 = 1; ty2 = 0; }
          var th2 = tx2 * Hx + ty2 * Hy, sinT = Math.sqrt(Math.max(0, 1 - th2 * th2)), an = Math.pow(sinT, shin * 0.6) * (0.4 + 0.6 * refl);
          R0 = r * (0.5 + 0.55 * dif) + an * lerp(1, r, 0.4); G0 = g * (0.5 + 0.55 * dif) + an * lerp(1, g, 0.4); B0 = b * (0.5 + 0.55 * dif) + an * lerp(1, b, 0.4);
        } else if (k === 'velvet') {
          var sv = Math.pow(1 - nz, 1.6) * 1.1 * (0.6 + refl), nn = (h2(x, y, seed) - 0.5) * 0.08 * tex;
          R0 = r * (0.28 + 0.5 * dif) + sv * Math.min(1, r * 1.6 + 0.15) + nn; G0 = g * (0.28 + 0.5 * dif) + sv * Math.min(1, g * 1.6 + 0.15) + nn; B0 = b * (0.28 + 0.5 * dif) + sv * Math.min(1, b * 1.6 + 0.15) + nn;
        } else if (k === 'plush') {
          var fu = 0.85 + (h2(x, y, seed + 2) - 0.5) * 0.3 * tex;
          R0 = r * (0.55 + 0.5 * dif) * fu; G0 = g * (0.55 + 0.5 * dif) * fu; B0 = b * (0.55 + 0.5 * dif) * fu;
        } else {
          var amb = 0.52, kd = 0.55, ks = k === 'ceramic' ? 1.25 : k === 'paper' ? 0.04 : k === 'lace' ? 0.06 : 0.22;
          if (k === 'paper') { var fib = (vnoise(X2 / 1.1, Y2 / 7, seed + 4) - 0.5) * 0.16 * tex + (h2(x, y, seed) - 0.5) * 0.1 * tex; r += fib; g += fib; b += fib * 0.9; }
          if (k === 'ceramic' && tex > 0.03) { var cr = cell(X2 / 16, Y2 / 16); if (cr[0] < 0.035 * tex + 0.004) { r *= 0.82; g *= 0.82; b *= 0.84; } r = lerp(r, r * (0.9 + 0.2 * Hm[p]), 0.6); }
          if (k === 'lace') {
            var lx = o.ring ? Math.atan2(y - cy, x - cx) * (Math.hypot(x - cx, y - cy) / u) / 7 : X2 / 7, ly = o.ring ? Math.hypot(x - cx, y - cy) / u / 7 : Y2 / 7;
            var fx2 = frac(lx) - 0.5, fy2 = frac(ly + (Math.floor(lx) & 1) * 0.5) - 0.5, hole = fx2 * fx2 + fy2 * fy2;
            if (hole < 0.045 + 0.04 * tex) al *= 0.05; else if (hole < 0.075 + 0.04 * tex) { r *= 0.8; g *= 0.8; b *= 0.8; }
            var th3 = (Math.sin(X2 * 2.6) * Math.sin(Y2 * 2.6)) * 0.06 * tex; r += th3; g += th3; b += th3;
          }
          R0 = r * (amb + kd * dif) + sp * ks * (0.5 + refl); G0 = g * (amb + kd * dif) + sp * ks * (0.5 + refl); B0 = b * (amb + kd * dif) + sp * ks * (0.5 + refl);
          if (k === 'ceramic') { R0 += fr * 0.12; G0 += fr * 0.12; B0 += fr * 0.12; }
        }
        if (glow > 0) { R0 += r * glow * 0.9; G0 += g * glow * 0.9; B0 += b * glow * 0.9; }
        var j = p * 4;
        out[j] = R0 * 255; out[j + 1] = G0 * 255; out[j + 2] = B0 * 255; out[j + 3] = al * 255;
      }
    }
    img.data.set(out);
    var res = mk(W, H); ctx2(res).putImageData(img, 0, 0);
    return res;
  }
  // 像素材質：縮小、限定色盤、一格一格的立體邊
  function pixelate(cv, mp, o) {
    var W = cv.width, H = cv.height, cell = Math.max(2, Math.round((o.ppu || 1) * (3.5 + 6 * mp.tex))), w = Math.ceil(W / cell), h = Math.ceil(H / cell);
    var sm = mk(w, h), sx = ctx2(sm, true); sx.imageSmoothingEnabled = true; sx.drawImage(cv, 0, 0, w, h);
    var im = sx.getImageData(0, 0, w, h), d = im.data, lv = 4, i, x, y;
    var A = new Uint8Array(w * h); for (i = 0; i < w * h; i++) A[i] = d[i * 4 + 3] > 110 ? 1 : 0;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x; if (!A[i]) { d[i * 4 + 3] = 0; continue; }
      var up = y > 0 && A[i - w], lf = x > 0 && A[i - 1], dn = y < h - 1 && A[i + w], rt = x < w - 1 && A[i + 1], m = 1;
      if (!up || !lf) m = 1.28; else if (!dn || !rt) m = 0.66;
      for (var c = 0; c < 3; c++) { var v = d[i * 4 + c] / 255 * m; d[i * 4 + c] = Math.round(clamp(v, 0, 1) * lv) / lv * 255; }
      d[i * 4 + 3] = 255 * mp.op;
    }
    sx.putImageData(im, 0, 0);
    var out = mk(W, H), ox = ctx2(out); ox.imageSmoothingEnabled = false; ox.drawImage(sm, 0, 0, w * cell, h * cell);
    return out;
  }
  FK.shade = shadeCanvas;

  // ---------------------------------------------------------------- 預設值與整理
  FK.defaults = function () {
    return {
      v: 1, name: '我的頭像框', series: 'diy', src: null,
      shape: { id: 'circle', R: 176, w: 22, round: 0.35, seed: 7, path: '', pts: null },
      pal: { a: '#F6B8CF', b: '#FFF3F7', c: '#D9779C', grad: 'linear', ang: 135 },
      mat: { id: 'pearl', rough: 0.45, op: 1, refl: 0.45, refr: 0, glow: 0.05, tex: 0.4, thick: 0.75 },
      pat: { id: 'none', col: 'b', scale: 1, op: 0.45 },
      orn: [],
      glow: { col: 'a', str: 0.45, size: 0.5 },
      hl: { str: 0.5, ang: -135 },
      decos: [],
      fx: [],
      text: { on: false, v: '', font: 'round', size: 0.5, col: 'c', pos: 'bottom', sp: 0.12 },
      anim: { L: 3, still: false },
      av: { z: 1, x: 0, y: 0 },
      layers: { glow: 1, back: 1, avatar: 1, frame: 1, orn: 1, hl: 1, front: 1, fx: 1, text: 1 }
    };
  };
  function num(v, d, a, b) { v = Number(v); if (!isFinite(v)) v = d; return clamp(v, a, b); }
  function colr(v, d) { return /^#[0-9a-fA-F]{6}$/.test(v || '') ? String(v).toUpperCase() : d; }
  function role(v, d) { return typeof v === 'string' && (/^[a-z]{1,3}[+-]{0,2}$/.test(v) || /^#[0-9A-Fa-f]{6}$/.test(v)) ? v : d; }
  FK.normalize = function (c) {
    var D = FK.defaults(); c = c && typeof c === 'object' ? c : {};
    var o = { v: 1, name: String(c.name || D.name).slice(0, 40), series: String(c.series || 'diy').slice(0, 20), src: c.src ? String(c.src).slice(0, 40) : null };
    var sh = c.shape || {};
    o.shape = { id: SHAPES[sh.id] ? sh.id : 'circle', R: num(sh.R, 176, 120, 200), w: num(sh.w, 22, 4, 64), round: num(sh.round, 0.35, 0, 1), seed: num(sh.seed, 7, 0, 9999) | 0, path: String(sh.path || '').slice(0, 20000), pts: Array.isArray(sh.pts) ? sh.pts.slice(0, 1600).map(Number).filter(isFinite) : null };
    var p = c.pal || {};
    o.pal = { a: colr(p.a, D.pal.a), b: colr(p.b, D.pal.b), c: colr(p.c, D.pal.c), grad: ['solid', 'linear', 'radial', 'conic', 'irid'].indexOf(p.grad) >= 0 ? p.grad : 'linear', ang: num(p.ang, 135, -360, 360) };
    var m = c.mat || {}, mid = MATS[m.id] && m.id !== 'flat' ? m.id : 'pearl', mp = MATS[mid].p;
    o.mat = { id: mid, rough: num(m.rough, mp.rough, 0, 1), op: num(m.op, mp.op, 0.1, 1), refl: num(m.refl, mp.refl, 0, 1), refr: num(m.refr, mp.refr, 0, 1), glow: num(m.glow, mp.glow, 0, 1), tex: num(m.tex, mp.tex, 0, 1), thick: num(m.thick, mp.thick, 0, 1) };
    var pt = c.pat || {};
    o.pat = { id: FK.PAT && FK.PAT[pt.id] ? pt.id : 'none', col: role(pt.col, 'b'), scale: num(pt.scale, 1, 0.4, 2.5), op: num(pt.op, 0.45, 0, 1) };
    o.orn = (Array.isArray(c.orn) ? c.orn : []).slice(0, 4).filter(function (x) { return x && FK.ORN && FK.ORN[x.id]; }).map(function (x) { return { id: x.id, col: role(x.col, 'b'), col2: role(x.col2, 'c'), n: num(x.n, 1, 0.3, 3), size: num(x.size, 1, 0.4, 4), side: ['out', 'on', 'in'].indexOf(x.side) >= 0 ? x.side : 'out', arc: ['full', 'top', 'bottom', 'sides'].indexOf(x.arc) >= 0 ? x.arc : 'full', mat: x.mat && MATS[x.mat] ? x.mat : 'inherit' }; });
    var g = c.glow || {}; o.glow = { col: role(g.col, 'a'), str: num(g.str, 0.45, 0, 1), size: num(g.size, 0.5, 0, 1) };
    var h = c.hl || {}; o.hl = { str: num(h.str, 0.5, 0, 1), ang: num(h.ang, -135, -360, 360) };
    o.decos = (Array.isArray(c.decos) ? c.decos : []).slice(0, 24).filter(function (x) { return x && (x.asset || (FK.MOT && FK.MOT[x.m])); }).map(function (x, i) {
      var mo = x.mo || {};
      return { id: String(x.id || ('d' + i + Date.now().toString(36))).slice(0, 24), m: x.asset ? null : x.m, asset: x.asset ? String(x.asset).slice(0, 40) : null, layer: x.layer === 'back' ? 'back' : 'front', x: num(x.x, 0, -2.2, 2.2), y: num(x.y, -1, -2.2, 2.2), s: num(x.s, 1, 0.15, 6), r: num(x.r, 0, -360, 360), flip: !!x.flip, op: num(x.op, 1, 0.05, 1), mask: ['none', 'inside', 'avatar'].indexOf(x.mask) >= 0 ? x.mask : 'none', mat: x.mat === 'inherit' || (x.mat && MATS[x.mat]) ? x.mat : 'inherit', col: x.col && typeof x.col === 'object' ? { a: colr(x.col.a, o.pal.a), b: colr(x.col.b, o.pal.b), c: colr(x.col.c, o.pal.c) } : null, mo: { id: String(mo.id || 'none'), amp: num(mo.amp, 0.5, 0, 1), spd: num(mo.spd, 1, 0.25, 4), delay: num(mo.delay, 0, 0, 30), dur: mo.dur == null ? null : num(mo.dur, 3, 0.1, 30) }, kf: (Array.isArray(x.kf) ? x.kf : []).slice(0, 12).map(function (k) { return { t: num(k.t, 0, 0, 1), x: num(k.x, 0, -2.2, 2.2), y: num(k.y, 0, -2.2, 2.2), r: num(k.r, 0, -720, 720), s: num(k.s, 1, 0.1, 6), o: num(k.o, 1, 0, 1) }; }).sort(function (a, b) { return a.t - b.t; }), hide: !!x.hide, lock: !!x.lock, name: x.name ? String(x.name).slice(0, 20) : '' };
    });
    o.fx = (Array.isArray(c.fx) ? c.fx : []).slice(0, 3).filter(function (x) { return x && EFX[x.id]; }).map(function (x) { return { id: x.id, spd: num(x.spd, 1, 0.25, 4), n: num(x.n, 0.5, 0.05, 1), amp: num(x.amp, 0.5, 0, 1), dir: x.dir === -1 ? -1 : 1, delay: num(x.delay, 0, 0, 30), dur: x.dur == null ? null : num(x.dur, 3, 0.1, 30), loop: ['loop', 'pingpong', 'once'].indexOf(x.loop) >= 0 ? x.loop : 'loop', when: ['always', 'tap', 'view'].indexOf(x.when) >= 0 ? x.when : 'always', col: role(x.col, 'c') }; });
    var tx = c.text || {}; o.text = { on: !!tx.on, v: String(tx.v || '').slice(0, 40), font: FONTS[tx.font] ? tx.font : 'round', size: num(tx.size, 0.5, 0.1, 1), col: role(tx.col, 'c'), pos: ['top', 'bottom', 'ribbon'].indexOf(tx.pos) >= 0 ? tx.pos : 'bottom', sp: num(tx.sp, 0.12, 0, 0.6) };
    var an = c.anim || {}; o.anim = { L: num(an.L, 3, 1, 10), still: !!an.still };
    var av = c.av || {}; o.av = { z: num(av.z, 1, 0.6, 3), x: num(av.x, 0, -1, 1), y: num(av.y, 0, -1, 1) };
    var ly = c.layers || {}; o.layers = {}; Object.keys(D.layers).forEach(function (k2) { o.layers[k2] = ly[k2] === 0 || ly[k2] === false ? 0 : 1; });
    return o;
  };

  // ---------------------------------------------------------------- 文字字型（工坊頁面會載入網路字型；其他頁面會退回系統字）
  var FONTS = {
    round: { n: '圓體', f: '"Huninn","jf open 粉圓","PingFang TC","Noto Sans TC",sans-serif' },
    kai: { n: '楷書', f: '"LXGW WenKai TC","Kaiti TC","BiauKai",serif' },
    serif: { n: '明體', f: '"Noto Serif TC","Songti TC","PMingLiU",serif' },
    sans: { n: '黑體', f: '-apple-system,"PingFang TC","Noto Sans TC",sans-serif' },
    hand: { n: '手寫', f: '"Iansui","Huninn",cursive' },
    display: { n: '古典', f: '"Cinzel","Noto Serif TC",serif' },
    pixel: { n: '像素', f: '"DotGothic16","Courier New",monospace' }
  };
  FK.FONTS = FONTS;

  // ---------------------------------------------------------------- 圖片（頭像、匯入素材）
  var IMG = new Map();
  FK.loadImage = function (src) {
    if (!src) return Promise.resolve(null);
    if (IMG.has(src)) return IMG.get(src);
    var pr = new Promise(function (res) {
      var im = new Image(); im.decoding = 'async';
      if (!/^(data:|blob:)/.test(src)) im.crossOrigin = 'anonymous';
      im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = src;
    });
    if (IMG.size > 60) IMG.clear();
    IMG.set(src, pr); return pr;
  };

  // ---------------------------------------------------------------- 圖層建構
  function bandFill(x, pal, R, w) {
    var a = pal.a, b = pal.b, c = pal.c, g, ang = pal.ang * RAD;
    if (pal.grad === 'solid') return a;
    if ((pal.grad === 'conic' || pal.grad === 'irid') && x.createConicGradient) {
      g = x.createConicGradient(ang, 0, 0);
      if (pal.grad === 'irid') { ['#FFD1E8', a, '#C9F2FF', b, '#E6D4FF', c, '#FFF3C4', '#FFD1E8'].forEach(function (s, i, l) { g.addColorStop(i / (l.length - 1), s); }); }
      else { g.addColorStop(0, a); g.addColorStop(0.33, b); g.addColorStop(0.66, c); g.addColorStop(1, a); }
      return g;
    }
    if (pal.grad === 'radial') { g = x.createRadialGradient(0, 0, Math.max(1, R - w * 1.1), 0, 0, R + 2); g.addColorStop(0, c); g.addColorStop(0.5, a); g.addColorStop(1, b); return g; }
    var vx = Math.cos(ang) * R, vy = Math.sin(ang) * R;
    g = x.createLinearGradient(-vx, -vy, vx, vy); g.addColorStop(0, a); g.addColorStop(0.5, b); g.addColorStop(1, c); return g;
  }
  function bandPath(x, ol, sh, mode) {
    // mode 'fill'：畫出整個框體區域
    var P = new Path2D(ol.d);
    if (ol.inner) { var Q = new Path2D(ol.d + ol.di); x.fill(Q, 'evenodd'); return; }
    x.save(); x.clip(P); x.lineWidth = sh.w * 2; x.lineJoin = 'round'; x.stroke(P); x.restore();
  }
  // 頭像會被裁在這個範圍內（框體會蓋住邊緣）
  function avatarPath(ol) { return new Path2D(ol.inner ? ol.di : ol.d); }
  FK.avatarPath = avatarPath;

  function drawParts(x, parts, colorOf, t) {
    for (var i = 0; i < parts.length; i++) {
      var q = parts[i]; if (!q) continue;
      x.save();
      if (q.tr) { x.translate(q.tr[0] || 0, q.tr[1] || 0); if (q.tr[2]) x.rotate(q.tr[2] * RAD); if (q.tr[3] != null) x.scale(q.tr[3], q.tr[4] == null ? q.tr[3] : q.tr[4]); }
      if (q.o != null) x.globalAlpha *= q.o;
      if (q.t) {
        x.font = (q.fw || 700) + ' ' + (q.fs || 14) + 'px ' + (FONTS[q.font] || FONTS.serif).f; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillStyle = colorOf(q.f); x.fillText(q.t, 0, 0);
      } else {
        var P = q._p || (q._p = new Path2D(q.d)), fill = q.f ? colorOf(q.f) : null;
        if (fill && q.g) {
          var bb = q.bb || [-50, -50, 50, 50], gr;
          if (q.g === 'r') { gr = x.createRadialGradient(lerp(bb[0], bb[2], 0.36), lerp(bb[1], bb[3], 0.3), 0, (bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2, Math.max(bb[2] - bb[0], bb[3] - bb[1]) * 0.62); gr.addColorStop(0, shift(fill, 0.2)); gr.addColorStop(1, shift(fill, -0.12)); }
          else { gr = x.createLinearGradient(0, bb[1], 0, bb[3]); gr.addColorStop(0, shift(fill, 0.14)); gr.addColorStop(1, shift(fill, -0.14)); }
          fill = gr;
        }
        if (fill) { x.fillStyle = fill; x.fill(P, q.eo ? 'evenodd' : 'nonzero'); }
        if (q.s) { x.strokeStyle = colorOf(q.s); x.lineWidth = q.w || 2; x.lineCap = 'round'; x.lineJoin = 'round'; x.stroke(P); }
      }
      x.restore();
    }
  }
  FK.drawParts = drawParts;
  function motifParts(m, pal) { return typeof m.parts === 'function' ? (m._c && m._ck === pal ? m._c : (m._ck = pal, m._c = m.parts(pal))) : m.parts; }

  // 一個裝飾的點陣（已打光），會依 素材×配色×材質×解析度 快取
  function decoBitmap(cfg, dc, ppu, assets) {
    var pal = dc.col || cfg.pal, mt = dc.mat === 'inherit' ? cfg.mat.id : dc.mat;
    var co = function (r) { return roleColor(r, pal); };
    if (dc.asset) {
      var im = assets && assets[dc.asset]; if (!im) return null;
      var base = 100, iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, sc = base / Math.max(iw, ih);
      var W = Math.ceil((iw * sc + 16) * ppu), H = Math.ceil((ih * sc + 16) * ppu), c = mk(W, H), x = ctx2(c, true);
      x.drawImage(im, 8 * ppu, 8 * ppu, iw * sc * ppu, ih * sc * ppu);
      var out = mt && mt !== 'flat' && dc.mat !== 'inherit' ? shadeCanvas(c, mt, cfg.mat, { bevel: 2.4 * ppu, ppu: ppu, pal: pal, seed: 3 }) : c;
      return { c: out, ox: W / 2, oy: H / 2, an: [0, 0] };
    }
    var m = FK.MOT[dc.m]; if (!m) return null;
    var box = m.box || [100, 100], pad = 12, W2 = Math.ceil((box[0] + pad * 2) * ppu), H2 = Math.ceil((box[1] + pad * 2) * ppu);
    var c2 = mk(W2, H2), x2 = ctx2(c2, true);
    x2.setTransform(ppu, 0, 0, ppu, W2 / 2, H2 / 2);
    drawParts(x2, motifParts(m, pal), co);
    var mat = mt === 'inherit' ? cfg.mat.id : mt;
    if (m.mat && dc.mat === 'inherit' && m.lockMat) mat = m.mat;
    var mp = Object.assign({}, cfg.mat); if (mat !== cfg.mat.id) mp = Object.assign({}, MATS[mat] ? MATS[mat].p : cfg.mat, { op: Math.max(0.55, MATS[mat] ? MATS[mat].p.op : 1) });
    var shaded = mat === 'flat' ? c2 : shadeCanvas(c2, mat, mp, { bevel: (m.bev || 3.2) * ppu, ppu: ppu, pal: pal, seed: (dc.m || '').length * 7 });
    return { c: shaded, ox: W2 / 2, oy: H2 / 2, an: m.an || [0, 0] };
  }

  // ---------------------------------------------------------------- 準備（把設定變成一疊點陣圖層）
  // px：輸出畫布邊長；opt：{ avatar: 圖片或網址, frameOnly: 中間透明, cache: Map, assets: {id: Image} }
  FK.prepare = function (cfgIn, px, opt) {
    opt = opt || {};
    var cfg = FK.normalize(cfgIn), k = px / S, cache = opt.cache || new Map();
    var need = [];
    var avSrc = opt.frameOnly ? null : opt.avatar;
    need.push(typeof avSrc === 'string' ? FK.loadImage(avSrc) : Promise.resolve(avSrc || null));
    var ids = cfg.decos.filter(function (d) { return d.asset; }).map(function (d) { return d.asset; });
    need.push(Promise.all(ids.map(function (id) { return (opt.assets && opt.assets[id]) ? Promise.resolve([id, opt.assets[id]]) : FK.assetImage(id).then(function (im) { return [id, im]; }); })));
    if (cfg.text.on && cfg.text.v && document.fonts && document.fonts.load) need.push(document.fonts.load('700 30px ' + FONTS[cfg.text.font].f, cfg.text.v).catch(function () {}));
    return Promise.all(need).then(function (r) {
      var assets = {}; (r[1] || []).forEach(function (p) { if (p[1]) assets[p[0]] = p[1]; });
      return build(cfg, px, k, r[0], assets, cache, opt);
    });
  };
  function memo(cache, key, fn) { if (cache.has(key)) { var v = cache.get(key); cache.delete(key); cache.set(key, v); return v; } var o = fn(); cache.set(key, o); if (cache.size > 48) cache.delete(cache.keys().next().value); return o; }

  function build(cfg, px, k, avatar, assets, cache, opt) {
    var sh = cfg.shape, ol = outlineOf(sh), R = sh.R, P = { cfg: cfg, px: px, k: k, ol: ol, av: avatar, frameOnly: !!opt.frameOnly, assets: assets };
    P.avPath = avatarPath(ol); P.outer = new Path2D(ol.d);
    var avKey = avatar ? (avatar.src || 'img') + '|' + cfg.av.z + cfg.av.x + cfg.av.y : 'none';
    // 頭像（折射要用到）
    var avCanvas = null;
    function avatarCanvas() {
      if (avCanvas) return avCanvas;
      avCanvas = mk(px, px); var x = ctx2(avCanvas, true); x.setTransform(k, 0, 0, k, px / 2, px / 2); drawAvatar(x, P); return avCanvas;
    }
    var mkey = JSON.stringify([sh, cfg.pal, cfg.mat, cfg.pat, px]);
    P.band = memo(cache, 'band' + mkey + (cfg.mat.refr > 0 ? avKey : ''), function () {
      var c = mk(px, px), x = ctx2(c, true); x.setTransform(k, 0, 0, k, px / 2, px / 2);
      x.fillStyle = bandFill(x, cfg.pal, R, sh.w); x.strokeStyle = x.fillStyle; bandPath(x, ol, sh);
      if (cfg.pat.id !== 'none' && FK.PAT[cfg.pat.id]) {
        var pc = mk(px, px), px2 = ctx2(pc); px2.setTransform(k, 0, 0, k, px / 2, px / 2);
        FK.PAT[cfg.pat.id].draw(px2, { R: R, w: sh.w, ol: ol }, roleColor(cfg.pat.col, cfg.pal), cfg.pat.scale);
        px2.setTransform(1, 0, 0, 1, 0, 0); px2.globalCompositeOperation = 'destination-in'; px2.drawImage(c, 0, 0);
        x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = cfg.pat.op; x.drawImage(pc, 0, 0); x.globalAlpha = 1;
      }
      return shadeCanvas(c, cfg.mat.id, cfg.mat, { bevel: Math.max(1.5, sh.w * 0.42) * k, ppu: k, ring: [px / 2, px / 2], bg: cfg.mat.refr > 0 && avatar && !opt.frameOnly ? avatarCanvas() : null, pal: cfg.pal, seed: sh.seed });
    });
    P.orn = cfg.orn.length ? memo(cache, 'orn' + JSON.stringify([sh, cfg.pal, cfg.mat, cfg.orn, px]), function () {
      var all = mk(px, px), ax = ctx2(all);
      cfg.orn.forEach(function (on, i) {
        var O = FK.ORN[on.id]; if (!O) return;
        var c = mk(px, px), x = ctx2(c, true); x.setTransform(k, 0, 0, k, px / 2, px / 2);
        O.draw(x, { R: R, w: sh.w, ol: ol, pal: cfg.pal, k: k }, on, function (r) { return roleColor(r, cfg.pal); });
        var mt = on.mat === 'inherit' ? (O.mat || cfg.mat.id) : on.mat;
        var mp = mt === cfg.mat.id ? cfg.mat : Object.assign({}, MATS[mt] ? MATS[mt].p : cfg.mat);
        ax.drawImage(shadeCanvas(c, mt, mp, { bevel: (O.bev || 2.2) * k * on.size, ppu: k, ring: O.ring ? [px / 2, px / 2] : null, pal: cfg.pal, seed: 13 + i }), 0, 0);
      });
      return all;
    }) : null;
    P.glow = cfg.glow.str > 0.01 ? memo(cache, 'glow' + JSON.stringify([sh, cfg.glow, cfg.pal, px]), function () {
      var c = mk(px, px), x = ctx2(c), off = px * 4;
      x.setTransform(k, 0, 0, k, px / 2 - off, px / 2);
      x.shadowColor = roleColor(cfg.glow.col, cfg.pal); x.shadowBlur = (8 + cfg.glow.size * 46) * k; x.shadowOffsetX = off;
      x.lineWidth = sh.w * 0.9; x.strokeStyle = '#000'; x.stroke(new Path2D(ol.d));
      x.shadowBlur = (4 + cfg.glow.size * 18) * k; x.stroke(new Path2D(ol.d));
      return c;
    }) : null;
    P.hl = cfg.hl.str > 0.01 && cfg.mat.id !== 'pixel' ? memo(cache, 'hl' + JSON.stringify([sh, cfg.hl, px]), function () {
      var c = mk(px, px), x = ctx2(c); x.setTransform(k, 0, 0, k, px / 2, px / 2);
      var a = cfg.hl.ang * RAD, f = Math.max(0.5, 1 - sh.w * 0.5 / R);
      x.save(); x.scale(f, f); x.lineWidth = Math.max(1.2, sh.w * 0.2); x.strokeStyle = '#FFFFFF'; x.lineCap = 'round'; x.stroke(new Path2D(ol.d)); x.restore();
      x.globalCompositeOperation = 'destination-in';
      var g = x.createRadialGradient(Math.cos(a) * R, Math.sin(a) * R, 0, Math.cos(a) * R, Math.sin(a) * R, R * 1.25);
      g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.55, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(-S / 2, -S / 2, S, S);
      return c;
    }) : null;
    P.text = cfg.text.on && cfg.text.v ? memo(cache, 'tx' + JSON.stringify([sh.R, sh.w, cfg.text, cfg.pal, px, ol.d.length]), function () { return textLayer(cfg, px, k, ol); }) : null;
    // 裝飾：位置／旋轉在合成時才算，點陣只看外觀與大小
    P.decos = cfg.decos.map(function (dc) {
      var unit = R * 0.0062, ppu = Math.max(0.2, unit * Math.max(0.6, Math.round(dc.s * 4) / 4) * k);
      var key = 'deco' + JSON.stringify([dc.m, dc.asset, dc.col, dc.mat, dc.mat === 'inherit' ? cfg.mat : 0, dc.col ? 0 : cfg.pal, Math.round(ppu * 100)]);
      var bm = memo(cache, key, function () { return decoBitmap(cfg, dc, ppu, assets); });
      return { d: dc, bm: bm, ppu: ppu, unit: unit, sRes: Math.max(0.6, Math.round(dc.s * 4) / 4), m: dc.m ? FK.MOT[dc.m] : null };
    });
    P.R = R; P.w = sh.w;
    return P;
  }
  function drawAvatar(x, P) {
    var im = P.av, R = P.cfg.shape.R, av = P.cfg.av;
    x.save(); x.clip(P.avPath);
    if (im) {
      var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, sc = (R * 2 * av.z) / Math.min(iw, ih);
      x.drawImage(im, -iw * sc / 2 + av.x * R, -ih * sc / 2 + av.y * R, iw * sc, ih * sc);
    }
    x.restore();
  }
  FK.drawAvatar = drawAvatar;
  function textLayer(cfg, px, k, ol) {
    var c = mk(px, px), x = ctx2(c);
    x.setTransform(k, 0, 0, k, px / 2, px / 2);
    drawText(x, cfg);
    return c;
  }
  // 文字層（設計座標、中心在 0,0）；匯出向量 SVG 時也用同一段
  function drawText(x, cfg) {
    var T = cfg.text, R = cfg.shape.R, fs = 14 + T.size * 30, col = roleColor(T.col, cfg.pal), c = null;
    x.font = '700 ' + fs + 'px ' + FONTS[T.font].f; x.textBaseline = 'middle'; x.textAlign = 'center';
    var chars = Array.from(T.v), dark = lum(col) > 0.5 ? 'rgba(20,16,30,.55)' : 'rgba(255,255,255,.6)';
    if (T.pos === 'ribbon') {
      var tw = Math.min(R * 2.1, x.measureText(T.v).width * (1 + T.sp) + 40), y = R * 0.86, h = fs * 1.45;
      x.fillStyle = shift(cfg.pal.c, -0.12);
      x.beginPath(); x.moveTo(-tw / 2 - 18, y - h * 0.3); x.lineTo(-tw / 2 + 6, y - h * 0.3); x.lineTo(-tw / 2 + 6, y + h * 0.62); x.lineTo(-tw / 2 - 18, y + h * 0.62); x.lineTo(-tw / 2 - 8, y + h * 0.16); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(tw / 2 + 18, y - h * 0.3); x.lineTo(tw / 2 - 6, y - h * 0.3); x.lineTo(tw / 2 - 6, y + h * 0.62); x.lineTo(tw / 2 + 18, y + h * 0.62); x.lineTo(tw / 2 + 8, y + h * 0.16); x.closePath(); x.fill();
      var g = x.createLinearGradient(0, y - h / 2, 0, y + h / 2); g.addColorStop(0, shift(cfg.pal.c, 0.12)); g.addColorStop(1, shift(cfg.pal.c, -0.06));
      x.fillStyle = g; rr(x, -tw / 2, y - h / 2, tw, h, h * 0.18); x.fill();
      x.fillStyle = lum(cfg.pal.c) > 0.45 ? '#2A1F33' : '#FFFFFF';
      var w0 = 0; chars.forEach(function (ch) { w0 += x.measureText(ch).width * (1 + T.sp); });
      var cx0 = -w0 / 2; chars.forEach(function (ch) { var cw = x.measureText(ch).width * (1 + T.sp); x.fillText(ch, cx0 + cw / 2, y + 1); cx0 += cw; });
      return;
    }
    var top = T.pos === 'top', rad = R + fs * 0.62, tot = 0, ws = chars.map(function (ch) { var w = x.measureText(ch).width * (1 + T.sp); tot += w; return w; });
    var span = tot / rad, a0 = (top ? -Math.PI / 2 : Math.PI / 2) + (top ? -span / 2 : span / 2);
    x.lineWidth = Math.max(2, fs * 0.16); x.lineJoin = 'round'; x.strokeStyle = dark; x.fillStyle = col;
    chars.forEach(function (ch, i) {
      var half = ws[i] / 2 / rad, a = top ? a0 + half : a0 - half;
      x.save(); x.translate(Math.cos(a) * rad, Math.sin(a) * rad); x.rotate(top ? a + Math.PI / 2 : a - Math.PI / 2);
      x.strokeText(ch, 0, 0); x.fillText(ch, 0, 0); x.restore();
      a0 = top ? a0 + half * 2 : a0 - half * 2;
    });
  }
  FK.drawText = drawText;

  // ---------------------------------------------------------------- 裝飾動作（每個都是循環長度的週期函數）
  var MOTION = {
    none: { n: '不動' }, float: { n: '漂浮' }, sway: { n: '搖擺' }, spin: { n: '旋轉' }, pulse: { n: '脈動' },
    flap: { n: '拍翅' }, wiggle: { n: '抖動' }, bounce: { n: '彈跳' }, orbit: { n: '繞圈' }, twinkle: { n: '閃爍' }
  };
  FK.MOTION = MOTION;
  function cyc(L, spd, base) { return Math.max(1, Math.round(L * spd / base)); }
  function windowEnv(t, L, delay, dur) {
    if (dur == null || dur >= L) return 1;
    var q = ((t - delay) % L + L) % L, e = Math.min(0.25, dur / 4);
    if (q > dur) return 0;
    return Math.min(1, q / e, (dur - q) / e);
  }
  function motionAt(dc, t, L, extra) {
    var mo = dc.mo, o = { dx: 0, dy: 0, r: 0, sx: 1, sy: 1, op: 1 };
    var base = { x: dc.x, y: dc.y, r: dc.r, s: dc.s, o: dc.op };
    if (dc.kf && dc.kf.length) {
      var u = ((t / L) % 1 + 1) % 1, K = dc.kf, a = K[K.length - 1], b = K[0], ta = a.t - 1, tb = b.t;
      for (var i = 0; i < K.length; i++) { if (K[i].t <= u) { a = K[i]; ta = K[i].t; b = K[(i + 1) % K.length]; tb = i + 1 < K.length ? K[i + 1].t : K[0].t + 1; } }
      if (u < K[0].t) { a = K[K.length - 1]; ta = a.t - 1; b = K[0]; tb = b.t; }
      var f = K.length === 1 ? 0 : sstep(0, 1, (u - ta) / Math.max(1e-4, tb - ta));
      base = { x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), r: lerp(a.r, b.r, f), s: lerp(a.s, b.s, f), o: lerp(a.o, b.o, f) };
    }
    var env = windowEnv(t, L, mo.delay, mo.dur), amp = mo.amp * env, id = mo.id;
    if (id !== 'none' && amp > 0) {
      var c = cyc(L, mo.spd, id === 'spin' || id === 'orbit' ? 4 : 1.6), ph = TAU * ((t - mo.delay) / L * c), s = Math.sin(ph);
      if (id === 'float') o.dy = s * 0.05 * amp;
      else if (id === 'sway') o.r = s * 14 * amp;
      else if (id === 'spin') o.r = (ph / TAU) * 360 * (dc.flip ? -1 : 1);
      else if (id === 'pulse') { o.sx = o.sy = 1 + s * 0.08 * amp; }
      else if (id === 'flap') { o.sx = 1 - (0.5 + 0.5 * s) * 0.32 * amp; }
      else if (id === 'wiggle') { var w = Math.sin(ph * 2) * Math.pow(Math.max(0, Math.sin(ph / 2)), 6); o.r = w * 16 * amp; }
      else if (id === 'bounce') { var bq = Math.abs(Math.sin(ph / 2)); o.dy = -bq * 0.08 * amp; o.sy = 1 + (1 - bq) * 0.1 * amp - 0.04 * amp; o.sx = 2 - o.sy; }
      else if (id === 'orbit') { var rr0 = Math.hypot(base.x, base.y), a0 = Math.atan2(base.y, base.x) + ph * 0.25 * amp * 4 / 4; o.dx = Math.cos(a0) * rr0 - base.x; o.dy = Math.sin(a0) * rr0 - base.y; }
      else if (id === 'twinkle') { o.op = 0.55 + 0.45 * (0.5 + 0.5 * s); o.sx = o.sy = 1 + 0.06 * s * amp; }
    }
    if (extra) { o.dx += extra.dx || 0; o.dy += extra.dy || 0; o.r += extra.r || 0; o.sx *= extra.sx || 1; o.sy *= extra.sy || 1; }
    return { x: base.x + o.dx, y: base.y + o.dy, r: base.r + o.r, s: base.s, sx: o.sx, sy: o.sy, o: base.o * o.op };
  }
  FK.motionAt = motionAt;

  // ---------------------------------------------------------------- 動態特效（規格 05：12 類 × 3）
  // z：back 畫在頭像後面、front 最上層、glow 調光暈、band 改框體、global 整體變形、deco 改裝飾、layer 視差
  var CATS = [['light', '光效'], ['particle', '粒子'], ['weather', '天氣'], ['magic', '魔法'], ['tech', '科技'], ['fluid', '流體'], ['plant', '植物'], ['animal', '動物'], ['jewel', '珠寶'], ['music', '音樂'], ['depth', '立體'], ['touch', '互動']];
  FK.FXCATS = CATS;
  var EFX = {};
  FK.EFX = EFX;
  function fxPhase(f, t, L, base) {
    var c = cyc(L, f.spd, base || 1.5), q = ((t - f.delay) / L) * c, p = frac(q), env = windowEnv(t, L, f.delay, f.dur);
    if (f.loop === 'pingpong') p = 1 - Math.abs(1 - 2 * p);
    if (f.loop === 'once') { var lq = ((t - f.delay) % L + L) % L; if (lq > L / c) { env = 0; } }
    return { p: p, c: c, env: env, u: frac(t / L) };
  }
  function eachP(n, seed, fn) { for (var i = 0; i < n; i++) fn(i, hash(i * 7 + seed), hash(i * 13 + seed * 3 + 1), hash(i * 29 + seed * 5 + 2)); }
  function pQ(u, c, h) { return frac(u * c + h); }
  function count(f, base) { return Math.max(1, Math.round(base * (0.25 + f.n * 1.5))); }
  function col(f, P) { return roleColor(f.col, P.cfg.pal); }
  function sparkle(x, X, Y, r, c, a) {
    x.globalAlpha = a; x.fillStyle = c;
    x.beginPath(); x.moveTo(X, Y - r); x.quadraticCurveTo(X, Y, X + r, Y); x.quadraticCurveTo(X, Y, X, Y + r); x.quadraticCurveTo(X, Y, X - r, Y); x.quadraticCurveTo(X, Y, X, Y - r); x.fill();
    x.globalAlpha = a * 0.5; x.beginPath(); x.arc(X, Y, r * 0.35, 0, TAU); x.fill();
  }
  var PETAL = new Path2D('M0 -9 C5 -9 8 -4 6 2 C4 7 1 9 0 7 C-1 9 -4 7 -6 2 C-8 -4 -5 -9 0 -9Z M0 -9 L-1.4 -6.4 L0 -7.2 L1.4 -6.4Z');
  var LEAF = new Path2D('M0 -10 C7 -6 8 4 0 10 C-8 4 -7 -6 0 -10Z');
  var FEATHER = new Path2D('M0 -14 C6 -10 7 2 1 13 L0 15 L-1 13 C-7 2 -6 -10 0 -14Z');
  var NOTE = new Path2D('M2 -10 L9 -12 L9 4 A3.4 2.6 -20 1 1 7 1.2 L7 -7.6 L4 -6.8 L4 6 A3.4 2.6 -20 1 1 2 3.2Z');
  var FLAKE = (function () { var s = ''; for (var i = 0; i < 6; i++) { var a = i * 60 * RAD, c = Math.cos(a), sn = Math.sin(a); s += 'M0 0L' + (c * 8).toFixed(2) + ' ' + (sn * 8).toFixed(2) + 'M' + (c * 5).toFixed(2) + ' ' + (sn * 5).toFixed(2) + 'L' + (c * 5 + Math.cos(a + 0.8) * 2.6).toFixed(2) + ' ' + (sn * 5 + Math.sin(a + 0.8) * 2.6).toFixed(2) + 'M' + (c * 5).toFixed(2) + ' ' + (sn * 5).toFixed(2) + 'L' + (c * 5 + Math.cos(a - 0.8) * 2.6).toFixed(2) + ' ' + (sn * 5 + Math.sin(a - 0.8) * 2.6).toFixed(2); } return new Path2D(s); })();
  var BFLY = new Path2D('M0 0 C-4 -9 -13 -11 -12 -3 C-11 2 -5 2 0 0Z M0 0 C-3 5 -10 9 -9 3 C-8 0 -4 0 0 0Z');
  function atOutline(P, a) { var pts = P.ol.pts, n = pts.length, i = Math.floor(frac(a) * n) % n; return [pts[i], P.ol.nrm[i], i]; }

  function def(id, cat, n, z, draw, base, d) { EFX[id] = { id: id, cat: cat, n: n, z: z, draw: draw, base: base || 1.5, d: d || '' }; }
  // 光效
  def('breath', 'light', '呼吸光', 'glow', function (x, P, f, ph) { return 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(TAU * ph.p)) * (0.5 + f.amp); }, 2.5, '光暈一亮一暗');
  def('ringflow', 'light', '環形流光', 'front', function (x, P, f, ph) {
    var pts = P.ol.pts, n = pts.length, len = Math.round(n * (0.12 + 0.18 * f.amp)), head = Math.floor(frac(ph.p * f.dir) * n), c = col(f, P);
    x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
    for (var s = 0; s < 2; s++) for (var j = 0; j < len; j += 2) {
      var i0 = (head - j + n * 4) % n, i1 = (head - j - 2 + n * 4) % n, a = 1 - j / len;
      x.globalAlpha = a * a * ph.env; x.strokeStyle = s ? '#FFFFFF' : c; x.lineWidth = (s ? 2 : 6) * (0.6 + a * 0.6);
      var k0 = s ? 0.6 : 0.5, nn = P.ol.nrm[i0], ins = P.w * k0;
      x.beginPath(); x.moveTo(pts[i0][0] - nn[0] * ins, pts[i0][1] - nn[1] * ins); x.lineTo(pts[i1][0] - P.ol.nrm[i1][0] * ins, pts[i1][1] - P.ol.nrm[i1][1] * ins); x.stroke();
    }
  }, 2, '一道光沿著框跑');
  def('edgeglow', 'light', '邊緣發光', 'back', function (x, P, f, ph) {
    var fl = 0.65 + 0.35 * Math.sin(TAU * ph.p) + 0.12 * Math.sin(TAU * ph.p * 7.3);
    x.globalAlpha = clamp(fl, 0, 1) * ph.env * (0.5 + f.amp * 0.5); x.strokeStyle = col(f, P); x.lineWidth = 3; x.shadowColor = col(f, P); x.shadowBlur = 18 * P.k * (0.5 + f.amp);
    x.stroke(P.outer); x.stroke(P.outer);
  }, 1.2, '霓虹般的外框光');
  // 粒子
  def('stardust', 'particle', '星塵', 'front', function (x, P, f, ph) {
    var c = col(f, P), R = P.R; x.globalCompositeOperation = 'lighter';
    eachP(count(f, 22), 11, function (i, h1, h2b, h3) { var q = pQ(ph.u, ph.c * (1 + (i % 2)), h1), o = atOutline(P, h2b), d = q * R * (0.12 + 0.3 * f.amp); var X = o[0][0] + o[1][0] * (d + 4), Y = o[0][1] + o[1][1] * (d + 4) - q * 10; sparkle(x, X, Y, 2 + h3 * 3.5, h3 > 0.6 ? '#FFFFFF' : c, Math.sin(Math.PI * q) * ph.env); });
  }, 3, '細碎的星光從框邊飄出');
  def('petals', 'particle', '花瓣', 'front', function (x, P, f, ph) {
    var c = col(f, P), R = P.R;
    eachP(count(f, 12), 21, function (i, h1, h2b, h3) { var q = pQ(ph.u, ph.c, h1), X = (h2b * 2 - 1) * R * 1.25 + Math.sin(TAU * (q * 2 + h3)) * R * 0.12 * (0.5 + f.amp), Y = lerp(-R * 1.35, R * 1.35, q) * f.dir; x.save(); x.translate(X, Y); x.rotate(TAU * (q * 1.5 + h3) * f.dir); x.scale(0.8 + h3 * 0.6, 0.8 + h3 * 0.6); x.globalAlpha = Math.sin(Math.PI * q) * ph.env; x.fillStyle = h3 > 0.5 ? c : shift(c, 0.18); x.fill(PETAL, 'evenodd'); x.restore(); });
  }, 4, '花瓣飄落');
  def('feathers', 'particle', '羽毛', 'front', function (x, P, f, ph) {
    var c = col(f, P), R = P.R;
    eachP(count(f, 7), 31, function (i, h1, h2b, h3) { var q = pQ(ph.u, ph.c, h1), X = (h2b * 2 - 1) * R * 1.2 + Math.sin(TAU * (q + h3)) * R * 0.2, Y = lerp(-R * 1.3, R * 1.3, q) * f.dir; x.save(); x.translate(X, Y); x.rotate(Math.sin(TAU * (q * 1.2 + h3)) * 0.9); x.globalAlpha = Math.sin(Math.PI * q) * ph.env * 0.9; x.fillStyle = c; x.fill(FEATHER); x.strokeStyle = shift(c, -0.2); x.lineWidth = 0.7; x.beginPath(); x.moveTo(0, -12); x.lineTo(0, 15); x.stroke(); x.restore(); });
  }, 5, '羽毛慢慢落下');
  def('sequins', 'particle', '亮片', 'front', function (x, P, f, ph) {
    var R = P.R, c = col(f, P);
    eachP(count(f, 16), 41, function (i, h1, h2b, h3) { var a = TAU * (h1 + ph.u * f.dir * (1 + (i % 3))), r = R * (1.04 + h2b * 0.22), fl = Math.pow(0.5 + 0.5 * Math.sin(TAU * (ph.u * ph.c * 2 + h3)), 6); x.save(); x.translate(Math.cos(a) * r, Math.sin(a) * r); x.rotate(a * 2); x.globalAlpha = (0.35 + 0.65 * fl) * ph.env; var hc = hslRgb(h3 * 360 + ph.u * 360, 0.8, 0.75); x.fillStyle = i % 2 ? c : rgbHex(hc[0], hc[1], hc[2]); x.beginPath(); for (var j = 0; j < 6; j++) { var aa = j * Math.PI / 3; x[j ? 'lineTo' : 'moveTo'](Math.cos(aa) * 3.6, Math.sin(aa) * 3.6); } x.fill(); x.restore(); if (fl > 0.8) sparkle(x, Math.cos(a) * r, Math.sin(a) * r, 7, '#FFFFFF', fl * ph.env); });
  }, 2, '繞著框閃閃的亮片');
  // 天氣
  def('snow', 'weather', '飄雪', 'front', function (x, P, f, ph) {
    var R = P.R; x.strokeStyle = '#FFFFFF'; x.lineCap = 'round';
    eachP(count(f, 26), 51, function (i, h1, h2b, h3) { var q = pQ(ph.u, ph.c, h1), X = (h2b * 2 - 1) * R * 1.3 + Math.sin(TAU * (q * 2 + h3)) * 10, Y = lerp(-R * 1.4, R * 1.4, q); x.globalAlpha = Math.min(1, Math.sin(Math.PI * q) * 1.6) * ph.env * 0.95; if (h3 > 0.7) { x.save(); x.translate(X, Y); x.rotate(q * 3); x.scale(0.7 + h3 * 0.5, 0.7 + h3 * 0.5); x.lineWidth = 1.2; x.stroke(FLAKE); x.restore(); } else { x.fillStyle = '#FFFFFF'; x.beginPath(); x.arc(X, Y, 1.2 + h3 * 2.4, 0, TAU); x.fill(); } });
  }, 5, '雪花');
  def('rain', 'weather', '細雨', 'front', function (x, P, f, ph) {
    var R = P.R; x.strokeStyle = 'rgba(200,225,255,.85)'; x.lineCap = 'round'; x.lineWidth = 1.3;
    eachP(count(f, 30), 61, function (i, h1, h2b, h3) { var q = pQ(ph.u, ph.c * 3, h1), X = (h2b * 2 - 1) * R * 1.4 + q * 30, Y = lerp(-R * 1.4, R * 1.4, q); x.globalAlpha = Math.sin(Math.PI * q) * ph.env * 0.8; x.beginPath(); x.moveTo(X, Y); x.lineTo(X - 4, Y - 14 - h3 * 8); x.stroke(); });
  }, 3, '斜斜的雨絲');
  def('lightning', 'weather', '雷光', 'front', function (x, P, f, ph) {
    var R = P.R, c = col(f, P), n = Math.max(1, Math.round(1 + f.n * 3));
    for (var b = 0; b < n; b++) {
      var st = (b + 0.5) / n, dt = frac(ph.p - st), fl = dt < 0.06 ? 1 - dt / 0.06 : 0; if (!fl) continue;
      var r0 = rng(b * 97 + Math.floor(ph.p * 9) + 3), a = r0() * TAU, X = Math.cos(a) * R, Y = Math.sin(a) * R;
      x.globalAlpha = fl * ph.env; x.strokeStyle = '#FFFFFF'; x.shadowColor = c; x.shadowBlur = 16 * P.k; x.lineWidth = 2.2; x.lineJoin = 'round';
      x.beginPath(); x.moveTo(X, Y); for (var j = 1; j < 7; j++) { var rr2 = R * (1 + j * 0.07 * (0.6 + f.amp)); x.lineTo(Math.cos(a + (r0() - 0.5) * 0.18) * rr2, Math.sin(a + (r0() - 0.5) * 0.18) * rr2); } x.stroke();
      x.globalAlpha = fl * 0.18 * ph.env; x.fillStyle = c; x.beginPath(); x.arc(0, 0, R * 1.3, 0, TAU); x.fill();
    }
  }, 1.5, '偶爾閃過的電光');
  def('rainbow', 'weather', '彩虹', 'back', function (x, P, f, ph) {
    var R = P.R, cs = ['#FF6B6B', '#FFB24D', '#FFE45C', '#6BE38A', '#5CC8FF', '#7B8CFF', '#C38BFF'], a = (0.55 + 0.45 * Math.sin(TAU * ph.p)) * ph.env;
    x.lineWidth = 5 + f.amp * 4; x.lineCap = 'round';
    cs.forEach(function (c, i) { x.globalAlpha = a * 0.8; x.strokeStyle = c; x.beginPath(); x.arc(0, R * 0.25, R * (1.1 + i * 0.045 * (1 + f.amp)), Math.PI * 1.08, Math.PI * 1.92); x.stroke(); });
  }, 3, '框後面的彩虹');
  // 魔法
  function runeGlyph(x, seed, s) { var r = rng(seed + 1); x.beginPath(); var n = 2 + Math.floor(r() * 3); for (var i = 0; i < n; i++) { var x0 = (r() - 0.5) * s, y0 = (r() - 0.5) * s * 1.4, x1 = (r() - 0.5) * s, y1 = (r() - 0.5) * s * 1.4; x.moveTo(x0, y0); x.lineTo(x1, y1); } x.moveTo(0, -s * 0.7); x.lineTo(0, s * 0.7); x.stroke(); }
  def('runes', 'magic', '符文旋轉', 'front', function (x, P, f, ph) {
    var R = P.R, n = count(f, 14), c = col(f, P), rr2 = R + 16 + f.amp * 10;
    x.strokeStyle = c; x.lineWidth = 1.6; x.lineCap = 'round'; x.shadowColor = c; x.shadowBlur = 8 * P.k; x.globalAlpha = 0.85 * ph.env;
    for (var i = 0; i < n; i++) { var a = TAU * (i / n + ph.p * f.dir / Math.max(1, ph.c)); x.save(); x.translate(Math.cos(a) * rr2, Math.sin(a) * rr2); x.rotate(a + Math.PI / 2); runeGlyph(x, i * 31, 9); x.restore(); }
  }, 6, '一圈發光符文');
  def('circle', 'magic', '魔法陣', 'back', function (x, P, f, ph) {
    var R = P.R * (1.18 + f.amp * 0.12), c = col(f, P), rot = TAU * ph.p * f.dir / Math.max(1, ph.c);
    x.save(); x.rotate(rot); x.strokeStyle = c; x.lineWidth = 1.6; x.shadowColor = c; x.shadowBlur = 10 * P.k; x.globalAlpha = (0.55 + 0.35 * Math.sin(TAU * ph.u * 2)) * ph.env;
    [1, 0.93, 0.74].forEach(function (k2) { x.beginPath(); x.arc(0, 0, R * k2, 0, TAU); x.stroke(); });
    for (var tri = 0; tri < 2; tri++) { x.beginPath(); for (var i = 0; i <= 3; i++) { var a = -Math.PI / 2 + tri * Math.PI + i * TAU / 3; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93); } x.stroke(); }
    for (var j = 0; j < 24; j++) { var b = TAU * j / 24; x.save(); x.translate(Math.cos(b) * R * 0.965, Math.sin(b) * R * 0.965); x.rotate(b + Math.PI / 2); runeGlyph(x, j * 7, 5); x.restore(); }
    x.restore();
  }, 8, '框後面慢慢轉的魔法陣');
  def('startrail', 'magic', '星軌', 'back', function (x, P, f, ph) {
    var R = P.R, c = col(f, P); x.lineCap = 'round';
    eachP(count(f, 24), 71, function (i, h1, h2b, h3) { var r = R * (1.04 + h2b * 0.42), a0 = TAU * (h1 + ph.u * f.dir * (1.4 - h2b)), len = 0.2 + h3 * 0.5; var g = x.createLinearGradient(Math.cos(a0) * r, Math.sin(a0) * r, Math.cos(a0 - len) * r, Math.sin(a0 - len) * r); g.addColorStop(0, h3 > 0.5 ? '#FFFFFF' : c); g.addColorStop(1, 'rgba(255,255,255,0)'); x.strokeStyle = g; x.lineWidth = 1 + h3 * 1.4; x.globalAlpha = 0.85 * ph.env; x.beginPath(); x.arc(0, 0, r, a0 - len * f.dir, a0, f.dir < 0); x.stroke(); });
  }, 8, '長曝光一樣的星軌');
  // 科技
  def('scan', 'tech', '數據掃描', 'front', function (x, P, f, ph) {
    var R = P.R, c = col(f, P), y = lerp(-R * 1.1, R * 1.1, ph.p);
    x.save(); x.beginPath(); x.rect(-R * 1.3, -R * 1.3, R * 2.6, R * 2.6); x.clip();
    var g = x.createLinearGradient(0, y - 40, 0, y + 4); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, c);
    x.globalAlpha = 0.28 * ph.env; x.fillStyle = g; x.fillRect(-R * 1.2, y - 40, R * 2.4, 44);
    x.globalAlpha = 0.9 * ph.env; x.fillStyle = '#FFFFFF'; x.fillRect(-R * 1.2, y, R * 2.4, 1.4);
    x.globalAlpha = 0.5 * ph.env; x.fillStyle = c; for (var i = -6; i <= 6; i++) x.fillRect(i * R * 0.18 - 1, y - 6, 2, 12);
    x.restore();
  }, 2.5, '掃描線上下掃過');
  def('pixelate', 'tech', '像素解構', 'front', function (x, P, f, ph) {
    var c = col(f, P), k = Math.sin(Math.PI * ph.p);
    eachP(count(f, 40), 81, function (i, h1, h2b, h3) { var o = atOutline(P, h1), d = k * (6 + h2b * 40 * (0.4 + f.amp)), s = 4 + h3 * 5; x.globalAlpha = (1 - k * 0.6) * ph.env; x.fillStyle = h3 > 0.5 ? c : shift(c, 0.2); x.fillRect(o[0][0] + o[1][0] * d - s / 2, o[0][1] + o[1][1] * d - s / 2, s, s); });
  }, 3, '框邊碎成像素又拼回來');
  def('glitch', 'tech', '故障閃爍', 'band', function (x, P, f, ph, draw) {
    var on = frac(ph.p * 3) < 0.12 * (0.5 + f.amp);
    if (!on) { draw(); return; }
    var r0 = rng(Math.floor(ph.p * 30) + 7), px = P.px, k = P.k;
    for (var s = 0; s < 6; s++) { var y0 = r0() * px, h = (8 + r0() * 30) * k, dx = (r0() - 0.5) * 26 * k * (0.5 + f.amp); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.beginPath(); x.rect(0, y0, px, h); x.clip(); x.globalAlpha = 0.9; x.drawImage(P.band, dx, 0); x.restore(); }
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.5; x.filter && (x.filter = 'none'); x.drawImage(P.band, 3 * k, 0); x.globalAlpha = 0.35; x.drawImage(P.band, -3 * k, 0); x.restore();
    draw(0.6);
  }, 3, '偶爾出現的錯位與色偏');
  // 流體
  def('ripple', 'fluid', '水波', 'back', function (x, P, f, ph) {
    var c = col(f, P); x.strokeStyle = c;
    for (var i = 0; i < 3; i++) { var q = frac(ph.p + i / 3), s = 1 + q * (0.18 + 0.25 * f.amp); x.save(); x.scale(s, s); x.globalAlpha = (1 - q) * 0.7 * ph.env; x.lineWidth = 2.2 / s; x.stroke(P.outer); x.restore(); }
  }, 2, '一圈圈往外擴散');
  def('liquid', 'fluid', '液態玻璃', 'band', function (x, P, f, ph, draw) {
    var px = P.px, k = P.k, n = 28, h = px / n, A = (2 + f.amp * 5) * k;
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
    for (var i = 0; i < n; i++) { var dx = Math.sin(TAU * (ph.p + i / n * 1.5)) * A; x.drawImage(P.band, 0, i * h, px, h + 1, dx, i * h, px, h + 1); }
    x.restore();
  }, 2.2, '框體像液體一樣晃動');
  def('jelly', 'fluid', '果凍晃動', 'global', function (x, P, f, ph) { var s = Math.sin(TAU * ph.p) * 0.045 * (0.4 + f.amp); return { sx: 1 + s, sy: 1 - s }; }, 1.2, '整個框 Q 彈地晃');
  // 植物
  function flower(x, r, c, c2) { x.fillStyle = c; for (var i = 0; i < 5; i++) { x.save(); x.rotate(i * TAU / 5); x.beginPath(); x.ellipse(0, -r * 0.55, r * 0.36, r * 0.55, 0, 0, TAU); x.fill(); x.restore(); } x.fillStyle = c2; x.beginPath(); x.arc(0, 0, r * 0.28, 0, TAU); x.fill(); }
  def('bloom', 'plant', '花朵綻放', 'front', function (x, P, f, ph) {
    var c = col(f, P);
    eachP(count(f, 9), 91, function (i, h1, h2b, h3) { var q = frac(ph.p + h2b), s = Math.sin(Math.PI * q), o = atOutline(P, (i + 0.5) / count(f, 9) + h1 * 0.04); x.save(); x.translate(o[0][0] + o[1][0] * 2, o[0][1] + o[1][1] * 2); x.rotate(h3 * TAU + q); x.scale(s * (0.8 + f.amp * 0.6), s * (0.8 + f.amp * 0.6)); x.globalAlpha = ph.env; flower(x, 9, h3 > 0.5 ? c : shift(c, 0.2), '#FFE07A'); x.restore(); });
  }, 3, '框上的小花開了又收');
  def('vine', 'plant', '藤蔓生長', 'front', function (x, P, f, ph) {
    var pts = P.ol.pts, n = pts.length, g = sstep(0, 0.7, ph.p) * (ph.p > 0.92 ? (1 - ph.p) / 0.08 : 1), m = Math.floor(n * g), c = col(f, P);
    if (m < 2) return; x.strokeStyle = shift(c, -0.1); x.lineWidth = 2.4; x.lineCap = 'round'; x.globalAlpha = ph.env;
    x.beginPath(); for (var i = 0; i < m; i++) { var j = (i * f.dir + n * 4) % n, w2 = Math.sin(i * 0.25) * 4, nn = P.ol.nrm[j]; x[i ? 'lineTo' : 'moveTo'](pts[j][0] + nn[0] * (2 + w2), pts[j][1] + nn[1] * (2 + w2)); } x.stroke();
    x.fillStyle = c; for (var q = 8; q < m; q += 14) { var jj = (q * f.dir + n * 4) % n, nn2 = P.ol.nrm[jj]; x.save(); x.translate(pts[jj][0] + nn2[0] * 6, pts[jj][1] + nn2[1] * 6); x.rotate(Math.atan2(nn2[1], nn2[0]) + (q % 28 ? 0.6 : -0.6)); x.scale(0.7, 0.7); x.fill(LEAF); x.restore(); }
  }, 4, '藤蔓沿著框長出來');
  def('leaves', 'plant', '落葉', 'front', function (x, P, f, ph) {
    var c = col(f, P), R = P.R;
    eachP(count(f, 9), 101, function (i, h1, h2b, h3) { var q = pQ(ph.u, ph.c, h1), X = (h2b * 2 - 1) * R * 1.2 + Math.sin(TAU * (q * 1.5 + h3)) * R * 0.18, Y = lerp(-R * 1.35, R * 1.35, q); x.save(); x.translate(X, Y); x.rotate(TAU * q * (h3 > 0.5 ? 1 : -1) + h3 * 3); x.scale(Math.cos(TAU * q * 2), 1); x.globalAlpha = Math.sin(Math.PI * q) * ph.env; x.fillStyle = h3 > 0.66 ? '#E9A23B' : h3 > 0.33 ? c : '#C8643B'; x.fill(LEAF); x.restore(); });
  }, 5, '葉子翻轉著落下');
  // 動物
  def('catear', 'animal', '貓耳晃動', 'deco', function (dc, P, f, ph) { if (!dc.m || !FK.MOT[dc.m] || (FK.MOT[dc.m].tags || []).indexOf('ear') < 0) return null; var tw = Math.pow(Math.max(0, Math.sin(TAU * ph.p)), 10); return { r: Math.sin(TAU * ph.p * 6) * tw * 14 * (0.5 + f.amp) * (dc.x < 0 ? -1 : 1) }; }, 2.5, '耳朵偶爾抖一下（需要有耳朵裝飾）');
  def('bunnyhop', 'animal', '兔耳彈動', 'deco', function (dc, P, f, ph) { if (!dc.m || !FK.MOT[dc.m] || (FK.MOT[dc.m].tags || []).indexOf('ear') < 0) return null; var b = Math.abs(Math.sin(TAU * ph.p)); return { sy: 1 + (b - 0.5) * 0.12 * (0.5 + f.amp), r: (b - 0.5) * 6 * (dc.x < 0 ? -1 : 1) }; }, 1.5, '耳朵上下彈（需要有耳朵裝飾）');
  def('butterfly', 'animal', '蝴蝶飛舞', 'front', function (x, P, f, ph) {
    var c = col(f, P), R = P.R;
    eachP(Math.max(1, Math.round(1 + f.n * 3)), 111, function (i, h1, h2b, h3) { var a = TAU * (ph.u * f.dir * (1 + i % 2) + h1), r = R * (1.12 + 0.12 * Math.sin(TAU * (ph.u * 2 + h2b))), X = Math.cos(a) * r, Y = Math.sin(a) * r * 0.92, fl = Math.abs(Math.sin(TAU * ph.u * ph.c * 6 + h3 * 6)); x.save(); x.translate(X, Y); x.rotate(a + Math.PI / 2 * f.dir + 0.3); x.globalAlpha = ph.env; x.fillStyle = i % 2 ? c : shift(c, 0.2); x.save(); x.scale(0.3 + 0.7 * fl, 1); x.fill(BFLY); x.restore(); x.save(); x.scale(-(0.3 + 0.7 * fl), 1); x.fill(BFLY); x.restore(); x.fillStyle = '#2A2233'; x.fillRect(-0.8, -6, 1.6, 10); x.restore(); });
  }, 4, '蝴蝶繞著框飛');
  // 珠寶
  def('twinkle', 'jewel', '寶石閃耀', 'front', function (x, P, f, ph) {
    x.globalCompositeOperation = 'lighter';
    eachP(count(f, 7), 121, function (i, h1, h2b, h3) { var q = frac(ph.p + h2b), fl = Math.pow(Math.max(0, Math.sin(Math.PI * q)), 8), o = atOutline(P, h1), ins = P.w * (0.3 + h3 * 0.5); if (fl < 0.02) return; var X = o[0][0] - o[1][0] * ins, Y = o[0][1] - o[1][1] * ins; x.globalAlpha = fl * ph.env; x.strokeStyle = '#FFFFFF'; x.lineWidth = 1.2; var L2 = 8 + 14 * f.amp * fl; x.beginPath(); x.moveTo(X - L2, Y); x.lineTo(X + L2, Y); x.moveTo(X, Y - L2); x.lineTo(X, Y + L2); x.stroke(); sparkle(x, X, Y, 4 * fl + 1, '#FFFFFF', fl * ph.env); });
  }, 2, '框上隨機的十字閃光');
  def('sweep', 'jewel', '金屬掃光', 'band', function (x, P, f, ph, draw) {
    draw();
    var t = P._tmp || (P._tmp = mk(P.px, P.px)), tx = ctx2(t), px = P.px, p = lerp(-0.4, 1.4, ph.p);
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.globalCompositeOperation = 'source-over'; tx.clearRect(0, 0, px, px); tx.drawImage(P.band, 0, 0); if (P.orn) tx.drawImage(P.orn, 0, 0);
    tx.globalCompositeOperation = 'source-atop';
    var g = tx.createLinearGradient(px * (p - 0.25), px * (p - 0.45), px * (p + 0.05), px * (p - 0.15)); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,' + (0.55 + 0.4 * f.amp) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
    tx.fillStyle = g; tx.fillRect(0, 0, px, px);
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'lighter'; x.globalAlpha = ph.env; x.drawImage(t, 0, 0); x.restore();
  }, 2.5, '一道光斜斜掃過框體');
  def('irid', 'jewel', '虹彩變化', 'band', function (x, P, f, ph, draw) {
    draw();
    var t = P._tmp || (P._tmp = mk(P.px, P.px)), tx = ctx2(t), px = P.px;
    tx.setTransform(1, 0, 0, 1, 0, 0); tx.globalCompositeOperation = 'source-over'; tx.clearRect(0, 0, px, px); tx.drawImage(P.band, 0, 0);
    tx.globalCompositeOperation = 'source-atop';
    if (tx.createConicGradient) { var g = tx.createConicGradient(TAU * ph.p * f.dir, px / 2, px / 2); ['#FF7AB6', '#FFD36E', '#7CF5C8', '#6FB8FF', '#C59BFF', '#FF7AB6'].forEach(function (c, i) { g.addColorStop(i / 5, c); }); tx.fillStyle = g; } else tx.fillStyle = '#C59BFF';
    tx.fillRect(0, 0, px, px);
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'soft-light'; x.globalAlpha = (0.45 + 0.5 * f.amp) * ph.env; x.drawImage(t, 0, 0); x.globalCompositeOperation = 'screen'; x.globalAlpha = 0.18 * ph.env; x.drawImage(t, 0, 0); x.restore();
  }, 4, '框體的顏色像彩虹一樣流動');
  // 音樂
  def('wave', 'music', '音頻波形', 'back', function (x, P, f, ph) {
    var pts = P.ol.pts, n = pts.length, bars = count(f, 56), c = col(f, P); x.lineCap = 'round'; x.lineWidth = 3;
    for (var i = 0; i < bars; i++) { var j = Math.floor(i / bars * n), o = pts[j], nn = P.ol.nrm[j], v = 0.25 + 0.75 * Math.abs(Math.sin(TAU * (ph.p * 2 + i * 0.13)) * Math.sin(TAU * (ph.u * 3 + i * 0.05))), L2 = (6 + 22 * f.amp) * v; x.globalAlpha = (0.5 + 0.5 * v) * ph.env; x.strokeStyle = i % 2 ? c : shift(c, 0.2); x.beginPath(); x.moveTo(o[0] + nn[0] * 4, o[1] + nn[1] * 4); x.lineTo(o[0] + nn[0] * (4 + L2), o[1] + nn[1] * (4 + L2)); x.stroke(); }
  }, 1.5, '框外一圈跳動的音頻條');
  def('beat', 'music', '節奏跳動', 'global', function (x, P, f, ph) { var e = Math.exp(-frac(ph.p) * 7); var s = 1 + e * 0.05 * (0.4 + f.amp); return { sx: s, sy: s }; }, 0.5, '跟著拍子跳');
  def('notes', 'music', '音符漂浮', 'front', function (x, P, f, ph) {
    var c = col(f, P), R = P.R;
    eachP(count(f, 7), 131, function (i, h1, h2b, h3) { var q = pQ(ph.u, ph.c, h1), o = atOutline(P, h2b), X = o[0][0] + o[1][0] * (8 + q * 30) + Math.sin(TAU * (q + h3)) * 8, Y = o[0][1] + o[1][1] * (8 + q * 30) - q * R * 0.5; x.save(); x.translate(X, Y); x.rotate(Math.sin(TAU * q) * 0.3); x.globalAlpha = Math.sin(Math.PI * q) * ph.env; x.fillStyle = h3 > 0.5 ? c : '#FFFFFF'; x.fill(NOTE); x.restore(); });
  }, 4, '音符從框邊冒出來');
  // 立體
  def('parallax', 'depth', '視差旋轉', 'layer', function (x, P, f, ph, st) { var ax = st && st.px != null ? st.px : Math.cos(TAU * ph.p), ay = st && st.py != null ? st.py : Math.sin(TAU * ph.p) * 0.7; return { x: ax * (6 + 14 * f.amp), y: ay * (6 + 14 * f.amp) }; }, 4, '前後景分開移動（手指或游標控制）');
  def('float', 'depth', '懸浮裝飾', 'deco', function (dc, P, f, ph, i) { return { dy: Math.sin(TAU * (ph.p + i * 0.17)) * 0.05 * (0.4 + f.amp) }; }, 2.5, '裝飾輕輕浮動');
  def('depth', 'depth', '深度變化', 'deco', function (dc, P, f, ph, i) { var s = Math.sin(TAU * (ph.p + i * 0.23)) * 0.08 * (0.4 + f.amp); return { sx: 1 + s, sy: 1 + s }; }, 3, '裝飾一前一後地呼吸');
  // 互動（匯出時改成自動播放）
  def('tapripple', 'touch', '點擊漣漪', 'front', function (x, P, f, ph, st) {
    var taps = (st && st.taps) || [], c = col(f, P), now = st && st.now;
    if (!taps.length && (!st || st.auto)) taps = [{ x: 0, y: P.R * 0.9, t: frac(ph.p) * 1.2 }].map(function (q) { return { x: q.x, y: q.y, age: q.t }; });
    taps.forEach(function (tp) { var age = tp.age != null ? tp.age : (now - tp.t) / 1000; if (age > 1.2 || age < 0) return; for (var i = 0; i < 3; i++) { var q = age - i * 0.12; if (q < 0) continue; x.globalAlpha = Math.max(0, 1 - q / 1) * ph.env; x.strokeStyle = i ? '#FFFFFF' : c; x.lineWidth = 2; x.beginPath(); x.arc(tp.x, tp.y, 6 + q * 70 * (0.5 + f.amp), 0, TAU); x.stroke(); } });
  }, 1.2, '點一下出現漣漪');
  def('follow', 'touch', '滑鼠跟隨', 'front', function (x, P, f, ph, st) {
    var R = P.R, tx2, ty2, c = col(f, P);
    if (st && st.px != null && st.inside) { tx2 = st.px * R * 1.2; ty2 = st.py * R * 1.2; } else { tx2 = Math.cos(TAU * ph.p) * R * 1.12; ty2 = Math.sin(TAU * ph.p * 2) * R * 0.5; }
    x.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 8; i++) { var lag = i * 0.03, X = tx2 - (st && st.inside ? 0 : Math.cos(TAU * (ph.p - lag)) * R * 1.12 - tx2) * 0 - i * 2, Y = ty2 + i * 1.5; sparkle(x, X + Math.sin(i * 2.1 + ph.p * 9) * 6, Y + Math.cos(i * 1.7 + ph.p * 9) * 6, 5 - i * 0.45, i % 2 ? c : '#FFFFFF', (1 - i / 8) * ph.env); }
  }, 3, '閃光跟著手指或游標');
  def('bounce', 'touch', '觸碰回彈', 'global', function (x, P, f, ph, st) {
    var age = st && st.lastTap ? (st.now - st.lastTap) / 1000 : (st && st.auto !== false ? frac(ph.p) * 1.6 : 9);
    if (age > 1.2) return { sx: 1, sy: 1 };
    var e = Math.exp(-age * 5) * Math.cos(age * 22) * 0.08 * (0.5 + f.amp); return { sx: 1 + e, sy: 1 - e };
  }, 1.6, '點一下會 Q 彈回來');

  // ---------------------------------------------------------------- 合成一格
  // st：{ now(ms), px/py(-1~1 指標位置), inside, taps:[{x,y,t}], lastTap, auto(匯出或沒有互動時自動播放), still }
  FK.draw = function (x, P, t, st) {
    var cfg = P.cfg, L = cfg.anim.L, k = P.k, px = P.px, Ly = cfg.layers;
    st = st || {};
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, px, px);
    var still = cfg.anim.still || st.still;
    var fxs = (Ly.fx && !still) ? cfg.fx.map(function (f) { return { f: f, E: EFX[f.id], ph: fxPhase(f, t, L, EFX[f.id] ? EFX[f.id].base : 1.5) }; }).filter(function (e) { return e.E && (e.f.when === 'always' || st.auto || active(e.f, st, t, L)); }) : [];
    var glob = { sx: 1, sy: 1 }, par = null, glowMul = 1;
    fxs.forEach(function (e) {
      if (e.E.z === 'global') { var g = e.E.draw(null, P, e.f, e.ph, st); glob.sx *= lerp(1, g.sx, e.ph.env); glob.sy *= lerp(1, g.sy, e.ph.env); }
      else if (e.E.z === 'layer') par = e.E.draw(null, P, e.f, e.ph, st);
      else if (e.E.z === 'glow') glowMul *= lerp(1, e.E.draw(null, P, e.f, e.ph), e.ph.env);
    });
    function base(ox, oy) { x.setTransform(k * glob.sx, 0, 0, k * glob.sy, px / 2 + (ox || 0) * k, px / 2 + (oy || 0) * k); }
    function plx(m) { return par ? [par.x * m, par.y * m] : [0, 0]; }
    function layerImg(img, m, alpha) { var o = plx(m); x.save(); x.setTransform(glob.sx, 0, 0, glob.sy, px / 2 * (1 - glob.sx) + o[0] * k, px / 2 * (1 - glob.sy) + o[1] * k); if (alpha != null) x.globalAlpha = alpha; x.drawImage(img, 0, 0); x.restore(); }
    // 1 光暈
    if (Ly.glow && P.glow) layerImg(P.glow, -0.4, clamp(cfg.glow.str * glowMul, 0, 1));
    // 2 後景特效
    fxs.forEach(function (e) { if (e.E.z === 'back') { x.save(); var o = plx(-0.6); base(o[0], o[1]); e.E.draw(x, P, e.f, e.ph, st); x.restore(); } });
    // 3 後景裝飾
    if (Ly.back) drawDecos(x, P, t, st, fxs, 'back', glob, plx(-0.8));
    // 4 頭像
    if (Ly.avatar && P.av && !P.frameOnly) { x.save(); var oa = plx(-0.25); base(oa[0], oa[1]); drawAvatar(x, P); x.restore(); }
    // 5 框體＋框飾
    if (Ly.frame) {
      var bandFx = fxs.filter(function (e) { return e.E.z === 'band'; });
      var drawBand = function (alpha) { layerImg(P.band, 0, alpha == null ? 1 : alpha); };
      if (bandFx.length) { var run = drawBand; bandFx.forEach(function (e) { var inner = run; run = function (a) { if (e.ph.env < 0.02) { inner(a); return; } x.save(); x.setTransform(glob.sx, 0, 0, glob.sy, px / 2 * (1 - glob.sx), px / 2 * (1 - glob.sy)); e.E.draw(x, P, e.f, e.ph, function (aa) { x.restore(); inner(aa); x.save(); x.setTransform(glob.sx, 0, 0, glob.sy, px / 2 * (1 - glob.sx), px / 2 * (1 - glob.sy)); }); x.restore(); }; }); run(); }
      else drawBand();
    }
    if (Ly.orn && P.orn) layerImg(P.orn, 0.1);
    // 6 高光
    if (Ly.hl && P.hl) { x.save(); x.globalCompositeOperation = 'screen'; layerImg(P.hl, 0.15, cfg.hl.str); x.restore(); }
    // 7 前景裝飾
    if (Ly.front) drawDecos(x, P, t, st, fxs, 'front', glob, plx(0.7));
    // 8 文字
    if (Ly.text && P.text) layerImg(P.text, 0.35);
    // 9 前景特效
    fxs.forEach(function (e) { if (e.E.z === 'front') { x.save(); var o = plx(1); base(o[0], o[1]); e.E.draw(x, P, e.f, e.ph, st); x.restore(); } });
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  };
  function active(f, st, t, L) {
    if (f.when === 'tap') return st.lastTap && (st.now - st.lastTap) / 1000 < L;
    if (f.when === 'view') return st.viewAt != null && (st.now - st.viewAt) / 1000 < L;
    return true;
  }
  function drawDecos(x, P, t, st, fxs, layer, glob, off) {
    var cfg = P.cfg, L = cfg.anim.L, k = P.k, px = P.px, R = P.R, still = cfg.anim.still || st.still;
    var dfx = fxs.filter(function (e) { return e.E.z === 'deco'; });
    P.decos.forEach(function (D, i) {
      var dc = D.d; if (dc.layer !== layer || dc.hide || !D.bm) return;
      var extra = { dx: 0, dy: 0, r: 0, sx: 1, sy: 1 };
      dfx.forEach(function (e) { var m = e.E.draw(dc, P, e.f, e.ph, i); if (m) { extra.dx += (m.dx || 0) * e.ph.env; extra.dy += (m.dy || 0) * e.ph.env; extra.r += (m.r || 0) * e.ph.env; extra.sx *= lerp(1, m.sx || 1, e.ph.env); extra.sy *= lerp(1, m.sy || 1, e.ph.env); } });
      var M = still ? { x: dc.x, y: dc.y, r: dc.r, s: dc.s, sx: 1, sy: 1, o: dc.op } : motionAt(dc, t, L, extra);
      var sc = M.s / D.sRes, f = D.unit * D.sRes / D.ppu;
      x.save();
      x.setTransform(k * glob.sx, 0, 0, k * glob.sy, px / 2 + off[0] * k, px / 2 + off[1] * k);
      if (dc.mask === 'inside') x.clip(P.outer);
      else if (dc.mask === 'avatar') { var cut = new Path2D(); cut.rect(-S, -S, S * 2, S * 2); cut.addPath(P.avPath); x.clip(cut, 'evenodd'); }
      x.translate(M.x * R, M.y * R); x.rotate(M.r * RAD); x.scale((dc.flip ? -1 : 1) * sc * M.sx * f, sc * M.sy * f);
      x.globalAlpha = M.o;
      var bm = D.bm;
      x.drawImage(bm.c, -(bm.ox + bm.an[0] * D.ppu), -(bm.oy + bm.an[1] * D.ppu));
      x.restore();
    });
  }
  // 點選裝飾：回傳最上面那個（設計座標）
  FK.hitDeco = function (P, X, Y, t) {
    var L = P.cfg.anim.L, R = P.R;
    for (var i = P.decos.length - 1; i >= 0; i--) {
      var D = P.decos[i], dc = D.d; if (dc.hide || !D.bm) continue;
      var M = motionAt(dc, t || 0, L), sc = (M.s / D.sRes) * (D.unit * D.sRes / D.ppu), dx = X - M.x * R, dy = Y - M.y * R, a = -M.r * RAD;
      var lx = (dx * Math.cos(a) - dy * Math.sin(a)) / sc, ly = (dx * Math.sin(a) + dy * Math.cos(a)) / sc;
      if (dc.flip) lx = -lx;
      var bx = lx + D.bm.ox + D.bm.an[0] * D.ppu, by = ly + D.bm.oy + D.bm.an[1] * D.ppu;
      if (bx >= 0 && by >= 0 && bx < D.bm.c.width && by < D.bm.c.height) {
        try { var a2 = ctx2(D.bm.c, true).getImageData(Math.floor(bx), Math.floor(by), 1, 1).data[3]; if (a2 > 20) return i; } catch (e) { return i; }
      }
    }
    return -1;
  };
  // 裝飾在畫面上的外框（給選取框用，設計座標）
  FK.decoBox = function (P, i, t) {
    var D = P.decos[i]; if (!D || !D.bm) return null;
    var dc = D.d, M = motionAt(dc, t || 0, P.cfg.anim.L), sc = (M.s / D.sRes) * (D.unit * D.sRes / D.ppu), w = D.bm.c.width * sc, h = D.bm.c.height * sc;
    var cx = -D.bm.an[0] * D.ppu * sc, cy = -D.bm.an[1] * D.ppu * sc;
    return { x: M.x * P.R, y: M.y * P.R, r: M.r, w: w, h: h, cx: dc.flip ? -cx : cx, cy: cy };
  };

  // ---------------------------------------------------------------- 稀有度：照設定的實際內容判斷（不是隨便標）
  var PREMIUM = { glass: 1, crystal: 1, diamond: 1, pearl: 1, metal: 1, lmetal: 1, holo: 1, enamel: 1, resin: 1, ice: 1, jelly: 1, silk: 1, velvet: 1 };
  FK.RARITY = [['N', '普通', '基礎靜態造型'], ['R', '精緻', '多色彩、細節裝飾'], ['SR', '稀有', '高品質材質、立體光影'], ['SSR', '華麗', '多圖層動畫、粒子特效'], ['UR', '幻彩', '即時光影、視差、複合動畫'], ['EX', '特典', '原創設計、特殊互動效果'], ['DIY', '自訂', '自己做的']];
  FK.rarity = function (c, diy) {
    if (diy) return 'DIY';
    c = FK.normalize(c);
    var anim = c.fx.length + c.decos.filter(function (d) { return d.mo.id !== 'none' || d.kf.length; }).length;
    var touch = c.fx.some(function (f) { return EFX[f.id] && EFX[f.id].cat === 'touch'; });
    var par = c.fx.some(function (f) { return f.id === 'parallax' || f.id === 'depth'; });
    var layers = c.decos.length + c.orn.length + (c.pat.id !== 'none' ? 1 : 0) + (c.text.on ? 1 : 0);
    if (touch && layers >= 3) return 'EX';
    if ((par && anim >= 2) || (anim >= 3 && PREMIUM[c.mat.id])) return 'UR';
    if (c.fx.length && layers >= 2) return 'SSR';
    if (PREMIUM[c.mat.id] && c.mat.thick > 0.45) return 'SR';
    if (layers >= 1 || c.pal.grad !== 'solid') return 'R';
    return 'N';
  };

  // ---------------------------------------------------------------- 即時元件（工坊、個人頁）
  // opt：{ size(CSS px), avatar, frameOnly, interactive, auto, dprCap, onReady }
  var LIVE = [];
  FK.mount = function (host, cfg, opt) {
    opt = opt || {};
    var cv = document.createElement('canvas'), x = ctx2(cv), dpr = Math.min(opt.dprCap || 3, window.devicePixelRatio || 1);
    cv.className = 'fk-canvas'; cv.style.width = '100%'; cv.style.height = '100%'; cv.style.display = 'block'; cv.setAttribute('aria-hidden', 'true');
    host.appendChild(cv);
    var M = { canvas: cv, P: null, cfg: cfg, t0: performance.now(), raf: 0, visible: true, paused: false, cache: new Map(), st: { taps: [], px: null, py: null, inside: false, auto: opt.auto !== false, viewAt: null, now: 0 }, seek: null, onFrame: null };
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var lowPower = false; try { lowPower = localStorage.getItem('warmth.lowpower') === '1'; } catch (e) {}
    var token = 0, quickTimer = 0;
    function size() { var r = host.getBoundingClientRect(), css = opt.size || Math.max(32, Math.min(r.width || 120, r.height || r.width || 120)); var sc = r.width && host.offsetWidth ? r.width / host.offsetWidth : 1; return Math.min(opt.maxPx || 1024, Math.max(64, Math.round(css * dpr * (sc || 1)))); }
    function render(c, quick) {
      var my = ++token, px = size(), q = quick ? Math.min(px, 384) : px;
      return FK.prepare(c, q, { avatar: opt.avatar, frameOnly: opt.frameOnly, cache: M.cache }).then(function (P) {
        if (my !== token) return;
        M.P = P; if (cv.width !== q || cv.height !== q) { cv.width = q; cv.height = q; }
        frame(); if (opt.onReady) opt.onReady(M);
        if (quick) { clearTimeout(quickTimer); quickTimer = setTimeout(function () { if (my === token) render(M.cfg, false); }, 260); }
      });
    }
    function frame() {
      if (!M.P) return;
      var now = performance.now(); M.st.now = now;
      var t = M.seek != null ? M.seek : (now - M.t0) / 1000;
      FK.draw(x, M.P, t, Object.assign({}, M.st, { still: reduced || lowPower || opt.still }));
      if (M.onFrame) M.onFrame(t);
    }
    function loop() { M.raf = 0; if (opt.once || !M.visible || M.paused || document.hidden) return; frame(); M.raf = requestAnimationFrame(loop); }
    function kick() { if (!M.raf && M.visible && !M.paused && !document.hidden) M.raf = requestAnimationFrame(loop); }
    M.set = function (c, quick) { M.cfg = c; return render(c, quick); };
    M.setAvatar = function (a) { opt.avatar = a; M.cache.clear(); return render(M.cfg); };
    M.setFrameOnly = function (v) { opt.frameOnly = v; return render(M.cfg); };
    M.pause = function () { M.paused = true; };
    M.play = function () { M.paused = false; kick(); };
    M.redraw = frame;
    M.time = function () { return M.seek != null ? M.seek : (performance.now() - M.t0) / 1000; };
    M.destroy = function () { token++; M.paused = true; if (io) io.disconnect(); cv.remove(); LIVE = LIVE.filter(function (m) { return m !== M; }); };
    // 互動：點一下、指標位置
    if (opt.interactive !== false) {
      host.addEventListener('pointerdown', function (e) { var r = cv.getBoundingClientRect(), X = ((e.clientX - r.left) / r.width - 0.5) * S, Y = ((e.clientY - r.top) / r.height - 0.5) * S; M.st.taps.push({ x: X, y: Y, t: performance.now() }); M.st.taps = M.st.taps.slice(-4); M.st.lastTap = performance.now(); M.st.auto = false; kick(); });
      host.addEventListener('pointermove', function (e) { var r = cv.getBoundingClientRect(); M.st.px = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1); M.st.py = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1); M.st.inside = true; M.st.auto = false; });
      host.addEventListener('pointerleave', function () { M.st.inside = false; M.st.px = null; M.st.py = null; });
    }
    // 離開畫面就停（規格：離開可視範圍時暫停動畫）
    var io = window.IntersectionObserver ? new IntersectionObserver(function (es) { es.forEach(function (e) { var was = M.visible; M.visible = e.isIntersecting; if (M.visible && !was) { M.st.viewAt = performance.now(); kick(); } }); }) : null;
    if (io) io.observe(host);
    document.addEventListener('visibilitychange', kick);
    LIVE.push(M);
    render(cfg).then(function () { if (opt.once) frame(); else kick(); });
    M.kick = kick;
    return M;
  };

  // ---------------------------------------------------------------- 縮圖（列表用：靜態、輕量、有快取）
  var THUMBS = new Map(), TQ = [], TBusy = false, TCache = new Map();
  FK.thumb = function (cfg, px, opt) {
    opt = opt || {};
    var key = JSON.stringify([cfg, px, opt.avatar || '', !!opt.frameOnly, opt.t || 0]);
    if (THUMBS.has(key)) return THUMBS.get(key);
    var pr = new Promise(function (res) { TQ.push({ cfg: cfg, px: px, opt: opt, res: res }); pump(); });
    THUMBS.set(key, pr); if (THUMBS.size > 700) THUMBS.delete(THUMBS.keys().next().value);
    return pr;
  };
  function pump() {
    if (TBusy || !TQ.length) return; TBusy = true;
    var j = TQ.shift();
    FK.prepare(j.cfg, j.px, { avatar: j.opt.avatar, frameOnly: j.opt.frameOnly, cache: TCache }).then(function (P) {
      var c = mk(j.px, j.px); FK.draw(ctx2(c), P, j.opt.t != null ? j.opt.t : P.cfg.anim.L * 0.3, { auto: true, still: !!j.opt.still, now: 0 });
      if (TCache.size > 48) TCache.clear();
      c.toBlob(function (b) { j.res(b ? URL.createObjectURL(b) : c.toDataURL()); TBusy = false; (window.requestIdleCallback || setTimeout)(pump); }, 'image/png');
    }).catch(function () { j.res(null); TBusy = false; setTimeout(pump, 0); });
  }
  FK.cancelThumbs = function () { TQ.length = 0; };

  // ---------------------------------------------------------------- 儲存（IndexedDB：作品、版本、收藏、最近、裝備、匯入素材）
  var DBP = null;
  function db() {
    if (DBP) return DBP;
    DBP = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('這個瀏覽器不能存資料')); return; }
      var r = indexedDB.open('warmth-frames', 1);
      r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); if (!d.objectStoreNames.contains('assets')) d.createObjectStore('assets'); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
    return DBP;
  }
  function tx(store, mode, fn) { return db().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction(store, mode), s = t.objectStore(store), out = fn(s); t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); }; t.onerror = function () { rej(t.error); }; }); }); }
  FK.db = {
    get: function (k) { return tx('kv', 'readonly', function (s) { return s.get(k); }); },
    set: function (k, v) { return tx('kv', 'readwrite', function (s) { s.put(v, k); }); },
    asset: function (id) { return tx('assets', 'readonly', function (s) { return s.get(id); }); },
    putAsset: function (id, v) { return tx('assets', 'readwrite', function (s) { s.put(v, id); }); },
    delAsset: function (id) { return tx('assets', 'readwrite', function (s) { s.delete(id); }); },
    assets: function () { return tx('assets', 'readonly', function (s) { return s.getAll(); }); }
  };
  // 素材包的圖（pk:xxx）放在 frame-pack/；其他是使用者上傳、存在 IndexedDB 的圖
  FK.packUrl = function (id) { return PACK_BASE + String(id).replace(/^pk:/, '').replace(/[^a-z0-9_-]/gi, '') + '.webp'; };
  FK.assetImage = function (id) {
    if (/^pk:/.test(id)) return FK.loadImage(FK.packUrl(id));
    return FK.db.asset(id).then(function (a) { return a && a.data ? FK.loadImage(a.data) : null; }).catch(function () { return null; });
  };
  // 圖片的 data URL（匯出 SVG 要把圖包進檔案裡）
  FK.assetData = function (id) {
    if (!/^pk:/.test(id)) return FK.db.asset(id).then(function (a) { return a && a.data || null; }).catch(function () { return null; });
    return fetch(FK.packUrl(id)).then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) {
      return b ? new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = function () { res(null); }; fr.readAsDataURL(b); }) : null;
    }).catch(function () { return null; });
  };

  // 裝備：其他畫面讀 localStorage，不用開 IndexedDB 就能畫
  var EQK = 'warmth.frames.equip';
  FK.equipped = function () { try { var o = JSON.parse(localStorage.getItem(EQK) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
  FK.equip = function (who, cfg) {
    var o = FK.equipped(); if (!o.chars) o.chars = {};
    if (who === 'me') { if (cfg) o.me = FK.normalize(cfg); else delete o.me; }
    else { if (cfg) o.chars[who] = FK.normalize(cfg); else delete o.chars[who]; }
    o.at = Date.now();
    try { localStorage.setItem(EQK, JSON.stringify(o)); return true; } catch (e) { return false; }
  };
})();

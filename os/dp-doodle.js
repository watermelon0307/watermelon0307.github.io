/* 傳話遊戲・內建畫技：塗鴉小圖庫（os/dp-doodle.js）
 * 一般 <script> 是 window.DPDoodle；Node 可以 require（測試）。不碰 DOM、不連網路、不叫模型。
 *
 * AI 角色沒有語言模型可用（示範、離線）時，靠這裡把題目畫出來：題目裡認得的東西（貓、月亮、拉麵…）
 * 各有一個小畫法，依題目的關係（在…上、騎、拿、戴…）排好，加上場景（夜晚、下雨…）和表情記號（生氣、哭、睡…），
 * 組成一張「圖形稿」（dp-shapes.js 的格式），再交給 DPShapes.toDraw 變成一筆一筆的手繪。
 * 絕對不寫字、不寫數字（你畫我猜不能寫出答案）。
 *
 *   DPDoodle.COMPONENTS             → [{ id, zh, kw:[關鍵字], cat, draw(box, R, o) → shapes }]
 *        box：{ x, y, w, h } 畫布座標（畫布 x 0～100、y 0～75），部件等比例放進去；R：回傳 [0,1) 的亂數；o：{ color, mood }
 *   DPDoodle.compose(prompt, opts)  → { shapes, used:[部件 id], match:'full'|'part'|'cat'|'none' }
 *        opts：{ rng（函式）或 seed（數字）, cat（題目分類，什麼都沒認出時畫這一類的代表） }
 *        full＝題目裡有意義的部分都畫到了；part＝畫到一部分；cat＝只認出分類；none＝什麼都沒認出（畫一個發光的神祕箱）
 *   DPDoodle.find(prompt)           → 題目裡認得的部件 id（不畫）
 *   DPDoodle.count()                → 部件數
 * 同一個題目＋同一個種子，畫出來一模一樣。
 *
 * 部件在自己的座標裡畫（寬 w、高 h），draw 時等比例縮放進 box；lw 是「畫滿畫布時」的線寬，畫小的時候跟著變細一點。
 */
(function (root) {
  'use strict';
  var INK = '#2B2B33', NO = 'none';
  function hyp(a, b) { return Math.sqrt(a * a + b * b); }   // Math.hypot（舊瀏覽器沒有）
  // 暖色、稍微灰一點的色盤（米色紙上好看）
  var K = {
    red: '#D9564A', dred: '#A8413A', pink: '#EE9AA8', lpink: '#F7C6CC', rose: '#E06C84', blush: '#F29AA6',
    orange: '#E8894A', lorange: '#F2B36B', yellow: '#F2C94C', lyellow: '#F8E38C', cream: '#FBF1D3', gold: '#E2AE3C',
    green: '#7BAF5A', dgreen: '#4E8A4A', lgreen: '#A9CF8A', teal: '#4FA39A', mint: '#B5DEC8',
    blue: '#5B8FD0', lblue: '#9CC3E6', sky: '#C4E0F2', navy: '#3D5A88',
    purple: '#8E72C4', lav: '#C9B8E6',
    brown: '#9A6B4C', lbrown: '#C99A6E', tan: '#E2C29A', dbrown: '#6E4A35',
    gray: '#8C8C96', lgray: '#C9C9D0', silver: '#DEDFE4', dgray: '#5A5A66',
    white: '#FFFDF7', black: '#3A3A44', skin: '#F6D2B4', paper: '#F7F1E6'
  };

  // ───────── 小工具 ─────────
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function r2(v) { return Math.round(v * 100) / 100; }
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rn(R, a, b) { return a + (b - a) * R(); }
  function pk(R, a) { return a[Math.floor(R() * a.length) % a.length]; }
  function copy(o) { var c = {}; for (var k in o) c[k] = o[k]; return c; }
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255];
    c = c.map(function (v) { return f < 1 ? v * f : v + (255 - v) * (f - 1); });
    return '#' + c.map(function (v) { return ('0' + Math.round(clamp(v, 0, 255)).toString(16)).slice(-2); }).join('').toUpperCase();
  }
  function dark(hex) { var n = parseInt(String(hex || '#FFFFFF').slice(1), 16); return ((n >> 16 & 255) * 0.299 + (n >> 8 & 255) * 0.587 + (n & 255) * 0.114) < 95; }

  // ───────── 基本圖形（部件自己的座標）。o：字串＝輪廓色（'none' 不畫輪廓）、數字＝線寬、物件＝其他欄位 ─────────
  function ex(s, f, o) {
    if (f) s.fill = f;
    if (typeof o === 'string') s.stroke = o; else if (typeof o === 'number') s.lw = o; else if (o) for (var k in o) s[k] = o[k];
    return s;
  }
  function C(x, y, r, f, o) { return ex({ t: 'circle', cx: x, cy: y, r: r }, f, o); }
  function E(x, y, rx, ry, f, o) { return ex({ t: 'ellipse', cx: x, cy: y, rx: rx, ry: ry }, f, o); }
  function Rt(x0, y0, x1, y1, f, o) { return ex({ t: 'rect', x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1) }, f, o); }
  function L(pts, o) { return ex({ t: 'line', pts: pts }, null, o); }
  function S(pts, o) { return ex({ t: 'line', pts: pts, smooth: true }, null, o); }
  function P(pts, f, o) { return ex({ t: 'poly', pts: pts }, f, o); }
  function A(x, y, r, a0, a1, o) { return ex({ t: 'arc', cx: x, cy: y, r: r, a0: a0, a1: a1 }, null, o); }
  function D(x, y, r, f) { return { t: 'dot', cx: x, cy: y, r: r, fill: f || INK }; }
  function st(c, w) { var o = {}; if (c) o.stroke = c; if (w) o.lw = w; return o; }
  function back(list) { list.forEach(function (s) { s._b = 1; }); return list; }   // 容器的後半（裡面的東西畫在它前面）

  // ───────── 點列 ─────────
  // 橢圓弧上的點（角度：0＝右、順時針，和 dp-shapes 的 arc 一樣）
  function ell(cx, cy, rx, ry, a0, a1, n) {
    n = n || Math.max(3, Math.round(Math.abs(a1 - a0) / 18));
    var out = [];
    for (var i = 0; i <= n; i++) { var a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
    return out;
  }
  function cr(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return [0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)];
  }
  // 封閉的順曲線（給 poly，點數不超過 78）
  function blob(Q, k) {
    var n = Q.length, out = [];
    k = k || clamp(Math.floor(76 / n), 2, 6);
    for (var i = 0; i < n; i++) for (var j = 0; j < k; j++) out.push(cr(Q[(i + n - 1) % n], Q[i], Q[(i + 1) % n], Q[(i + 2) % n], j / k));
    return out;
  }
  // 開放的順曲線（和 dp-shapes 的 smooth 一樣）
  function smooth(Q, k) {
    if (Q.length < 3) return Q.slice();
    var out = [];
    for (var i = 0; i < Q.length - 1; i++) for (var j = 0; j < k; j++) out.push(cr(Q[Math.max(0, i - 1)], Q[i], Q[i + 1], Q[Math.min(Q.length - 1, i + 2)], j / k));
    out.push(Q[Q.length - 1]);
    return out;
  }
  // 圓角矩形
  function rr(x0, y0, x1, y1, r) {
    r = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
    return [].concat(ell(x1 - r, y0 + r, r, r, 270, 360, 3), ell(x1 - r, y1 - r, r, r, 0, 90, 3), ell(x0 + r, y1 - r, r, r, 90, 180, 3), ell(x0 + r, y0 + r, r, r, 180, 270, 3));
  }
  // 多邊形的角磨圓
  function rp(Q, r) {
    var out = [], n = Q.length;
    for (var i = 0; i < n; i++) {
      var p0 = Q[(i + n - 1) % n], p1 = Q[i], p2 = Q[(i + 1) % n], d1 = hyp(p0[0] - p1[0], p0[1] - p1[1]) || 1, d2 = hyp(p2[0] - p1[0], p2[1] - p1[1]) || 1;
      var a = Math.min(r, d1 / 2) / d1, b = Math.min(r, d2 / 2) / d2, s = [p1[0] + (p0[0] - p1[0]) * a, p1[1] + (p0[1] - p1[1]) * a], e = [p1[0] + (p2[0] - p1[0]) * b, p1[1] + (p2[1] - p1[1]) * b];
      for (var j = 0; j <= 2; j++) { var t = j / 2, u = 1 - t; out.push([u * u * s[0] + 2 * u * t * p1[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p1[1] + t * t * e[1]]); }
    }
    return out;
  }
  function rot(Q, cx, cy, deg) { var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return Q.map(function (p) { var x = p[0] - cx, y = p[1] - cy; return [cx + x * c - y * s, cy + x * s + y * c]; }); }
  function mv(list, dx, dy) {
    return list.map(function (s) {
      var o = copy(s);
      if (o.cx != null) { o.cx += dx; o.cy += dy; }
      if (o.t === 'rect') { o.x0 += dx; o.x1 += dx; o.y0 += dy; o.y1 += dy; }
      if (o.pts) o.pts = o.pts.map(function (p) { return [p[0] + dx, p[1] + dy]; });
      return o;
    });
  }
  function star(cx, cy, r1, r2, n, rot0) {
    var out = [], a0 = rot0 == null ? -90 : rot0;
    for (var i = 0; i < n * 2; i++) { var a = (a0 + i * 180 / n) * Math.PI / 180, r = i % 2 ? r2 : r1; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return out;
  }
  // 愛心（寬 w，高約 0.9w，以 (cx, cy) 為中心）
  function heart(cx, cy, w) {
    var s = w / 32, out = [];
    for (var i = 0; i < 30; i++) { var t = i / 30 * Math.PI * 2; out.push([cx + 16 * Math.pow(Math.sin(t), 3) * s, cy - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) * s]); }
    return out;
  }
  // 水滴（尖的在上面），寬 w、高 h
  function drop(cx, cy, w, h) { var r = w / 2; return [[cx, cy - h / 2]].concat(ell(cx, cy + h / 2 - r, r, r, -35, 215, 9)); }
  // 雲（寬 w、高約 0.85h）
  function cloud(cx, cy, w, h) {
    var hw = w / 2, hh = h / 2, out = [];
    [[-0.62, 0.3, 0.38, 0.55, 90, 270], [-0.2, -0.15, 0.42, 0.7, 190, 320], [0.3, -0.05, 0.38, 0.6, 240, 350], [0.65, 0.3, 0.35, 0.55, 270, 450]].forEach(function (b) {
      out = out.concat(ell(cx + b[0] * hw, cy + b[1] * hh, b[2] * hw, b[3] * hh, b[4], b[5], 6));
    });
    return out;
  }
  // 一圈小鼓包（綿羊、樹冠、鬃毛）：n 個鼓包，a＝凹進去多少
  function fluff(cx, cy, rx, ry, n, a) {
    a = a == null ? 0.12 : a;
    var out = [], m = Math.min(78, n * 5);
    for (var i = 0; i < m; i++) { var t = i / m * Math.PI * 2, k = 1 - a + a * Math.abs(Math.sin(t * n / 2)); out.push([cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k]); }
    return out;
  }
  // 花瓣形（n 瓣）
  function petals(cx, cy, r, n, a) {
    a = a == null ? 0.38 : a;
    var out = [], m = Math.min(78, n * 8);
    for (var i = 0; i < m; i++) { var t = i / m * Math.PI * 2, k = 1 - a + a * Math.abs(Math.cos(t * n / 2)); out.push([cx + Math.cos(t) * r * k, cy + Math.sin(t) * r * k]); }
    return out;
  }
  function wave(x0, x1, y, amp, n) { var out = [], m = n * 4; for (var i = 0; i <= m; i++) out.push([x0 + (x1 - x0) * i / m, y + Math.sin(i / m * n * Math.PI * 2) * amp]); return out; }
  function zig(x0, y0, x1, y1, amp, n) {
    var out = [], dx = x1 - x0, dy = y1 - y0, len = hyp(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    for (var i = 0; i <= n; i++) { var s = i === 0 || i === n ? 0 : (i % 2 ? amp : -amp); out.push([x0 + dx * i / n + nx * s, y0 + dy * i / n + ny * s]); }
    return out;
  }
  // 沿著中線的帶子（尾巴、象鼻、手臂、蛇），寬度 w0 → w1，兩頭圓
  function band(Q, w0, w1) {
    var M = smooth(Q, 4), n = M.length, Lf = [], Rg = [];
    if (w1 == null) w1 = w0;
    for (var i = 0; i < n; i++) {
      var a = M[Math.max(0, i - 1)], b = M[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = hyp(dx, dy) || 1, w = (w0 + (w1 - w0) * i / (n - 1)) / 2;
      Lf.push([M[i][0] - dy / d * w, M[i][1] + dx / d * w]); Rg.push([M[i][0] + dy / d * w, M[i][1] - dx / d * w]);
    }
    var ae = Math.atan2(M[n - 1][1] - M[n - 2][1], M[n - 1][0] - M[n - 2][0]) * 180 / Math.PI, as = Math.atan2(M[1][1] - M[0][1], M[1][0] - M[0][0]) * 180 / Math.PI;
    var capE = ell(M[n - 1][0], M[n - 1][1], w1 / 2, w1 / 2, ae + 90, ae - 90, 4).slice(1, 4), capS = ell(M[0][0], M[0][1], w0 / 2, w0 / 2, as - 90, as - 270, 4).slice(1, 4);
    return Lf.concat(capE, Rg.reverse(), capS);
  }
  // 橢圓裡 xa～xb 那一條（蜜蜂、斑馬的條紋）
  function slice(cx, cy, rx, ry, xa, xb) {
    var top = [], bot = [];
    for (var i = 0; i <= 4; i++) { var x = xa + (xb - xa) * i / 4, u = clamp((x - cx) / rx, -1, 1), h = ry * Math.sqrt(1 - u * u); top.push([x, cy - h]); bot.unshift([x, cy + h]); }
    return top.concat(bot);
  }
  // 直線和橢圓的交點（鳳梨、玉米的格紋）
  function chord(cx, cy, rx, ry, x0, y0, x1, y1) {
    var dx = x1 - x0, dy = y1 - y0, ax = (x0 - cx) / rx, ay = (y0 - cy) / ry, bx = dx / rx, by = dy / ry;
    var a = bx * bx + by * by, b = 2 * (ax * bx + ay * by), c = ax * ax + ay * ay - 1, d = b * b - 4 * a * c;
    if (d <= 0) return null;
    var t0 = (-b - Math.sqrt(d)) / (2 * a), t1 = (-b + Math.sqrt(d)) / (2 * a);
    return [[x0 + dx * t0, y0 + dy * t0], [x0 + dx * t1, y0 + dy * t1]];
  }
  function spiral(cx, cy, r, turns, n) { var out = []; n = n || 28; for (var i = 1; i <= n; i++) { var t = i / n, a = t * turns * Math.PI * 2; out.push([cx + Math.cos(a) * r * t, cy + Math.sin(a) * r * t]); } return out; }
  // 葉子：從 (x0, y0) 長到 (x1, y1)，最寬 w
  function leaf(x0, y0, x1, y1, w) {
    var dx = x1 - x0, dy = y1 - y0, len = hyp(dx, dy) || 1, nx = -dy / len, ny = dx / len, a = [], b = [];
    for (var i = 0; i <= 6; i++) { var t = i / 6, h = w / 2 * Math.pow(Math.sin(Math.PI * t), 0.8); a.push([x0 + dx * t + nx * h, y0 + dy * t + ny * h]); if (i > 0 && i < 6) b.unshift([x0 + dx * t - nx * h, y0 + dy * t - ny * h]); }
    return a.concat(b);
  }
  // 月牙：外圓 (cx, cy, r)，開口朝右，最厚 th；tip＝尖角的角度
  function crescent(cx, cy, r, th, tip) {
    tip = tip || 52;
    var ta = tip * Math.PI / 180, tx = cx + Math.cos(ta) * r, ty = Math.sin(ta) * r, m = cx - r + th;
    var xc = (m * m - tx * tx - ty * ty) / (2 * (m - tx)), rho = xc - m, ai = Math.atan2(ty, tx - xc) * 180 / Math.PI;
    return ell(cx, cy, r, r, -tip, -360 + tip, 16).concat(ell(xc, cy, rho, rho, ai, 360 - ai, 12));
  }

  // ───────── 臉 ─────────
  // (x, y)＝兩眼中間，s＝眼距的一半。mood：happy sad cry angry sleep surprised cute love cold sick tired
  // opt：{ nose:'cat'|'dog'|'dot', ny, my（鼻子、嘴巴往下幾個 s）, er（眼睛大小）, hl（眼睛反光）, blush, eyeC, mouth:false }
  function face(x, y, s, mood, opt) {
    opt = opt || {}; mood = mood || '';
    var out = [], er = s * (opt.er || 0.27), ec = opt.eyeC || INK, lw = opt.lw || 0.55, sw = st(opt.eyeC && opt.eyeC !== INK ? opt.eyeC : null, lw);
    var nose = opt.nose, ny = y + s * (opt.ny || (nose === 'dog' ? 0.62 : 0.4)), my = y + s * (opt.my || (nose === 'dog' ? 1.05 : nose ? 0.78 : 0.72));
    [x - s, x + s].forEach(function (e, i) {
      var sg = i ? 1 : -1;
      if (mood === 'sleep') out.push(A(e, y - er * 0.7, er * 1.25, 25, 155, sw));
      else if (mood === 'happy') out.push(A(e, y + er * 0.8, er * 1.25, 205, 335, sw));
      else if (mood === 'love') out.push(P(heart(e, y, er * 3), K.red, NO));
      else if (mood === 'tired' || mood === 'sick') out.push(L([[e - er * 1.2, y], [e + er * 1.2, y + er * 0.2]], sw));
      else if (mood === 'surprised') { out.push(C(e, y, er * 1.5, K.white, lw)); out.push(D(e, y, er * 0.65, ec)); }
      else { out.push(D(e, y, er, ec)); if (opt.hl) out.push(D(e + er * 0.35, y - er * 0.38, er * 0.4, ec === INK ? K.white : INK)); }
      if (mood === 'angry') out.push(L([[e + sg * er * 1.6, y - er * 2.7], [e - sg * er * 1.3, y - er * 1.6]], st(null, lw * 1.4)));
      if (mood === 'sad' || mood === 'cry' || mood === 'cold') out.push(L([[e + sg * er * 1.4, y - er * 1.6], [e - sg * er * 1.2, y - er * 2.6]], st(null, lw)));
    });
    if (nose === 'cat') out.push(P([[x - s * 0.17, ny], [x + s * 0.17, ny], [x, ny + s * 0.18]], K.pink, lw));
    else if (nose === 'dog') out.push(E(x, ny, s * 0.26, s * 0.18, INK, NO));
    else if (nose === 'dot') out.push(D(x, ny, s * 0.1));
    if (opt.mouth !== false) {
      if (mood === 'sick') out.push(P(rr(x - s * 0.8, my - s * 0.38, x + s * 0.8, my + s * 0.38, s * 0.2), K.white, lw));
      else if (mood === 'happy' || mood === 'love') out.push(P(ell(x, my - s * 0.1, s * 0.4, s * 0.38, 0, 180, 8), K.red, lw));
      else if (mood === 'sad' || mood === 'cry' || mood === 'angry') out.push(A(x, my + s * 0.34, s * 0.34, 212, 328, lw));
      else if (mood === 'surprised' || mood === 'sleep') out.push(E(x, my, s * 0.15, s * 0.19, K.dred, lw));
      else if (mood === 'cold' || mood === 'tired') out.push(L(zig(x - s * 0.34, my, x + s * 0.34, my, s * 0.07, 6), lw));
      else if (nose) out.push(S([[x - s * 0.34, my - s * 0.1], [x - s * 0.17, my + s * 0.06], [x, my - s * 0.1], [x + s * 0.17, my + s * 0.06], [x + s * 0.34, my - s * 0.1]], lw));
      else out.push(A(x, my - s * 0.32, s * 0.34, 30, 150, lw));
    }
    if (opt.blush || mood === 'cute' || mood === 'love' || mood === 'happy') {
      out.push(E(x - s * 1.3, y + s * 0.48, s * 0.26, s * 0.15, K.blush, NO)); out.push(E(x + s * 1.3, y + s * 0.48, s * 0.26, s * 0.15, K.blush, NO));
    }
    if (mood === 'cry') { out.push(P(drop(x - s, y + er * 2.8, er * 1.2, er * 2.4), K.lblue, 0.4)); out.push(P(drop(x + s, y + er * 2.8, er * 1.2, er * 2.4), K.lblue, 0.4)); }
    return out;
  }
  // 側面的一隻眼睛（朝右）
  function eye1(x, y, r, mood, hl, ec) {
    ec = ec || INK;
    var sw = st(ec !== INK ? ec : null, 0.55);
    if (mood === 'sleep') return [A(x, y - r * 0.7, r * 1.3, 25, 155, sw)];
    if (mood === 'happy') return [A(x, y + r * 0.8, r * 1.3, 205, 335, sw)];
    if (mood === 'love') return [P(heart(x, y, r * 3), K.red, NO)];
    if (mood === 'tired' || mood === 'sick') return [L([[x - r * 1.2, y], [x + r * 1.2, y]], sw)];
    if (mood === 'surprised') return [C(x, y, r * 1.5, K.white, 0.5), D(x, y, r * 0.65)];
    var o = [D(x, y, r, ec)];
    if (hl) o.push(D(x + r * 0.35, y - r * 0.38, r * 0.4, K.white));
    if (mood === 'angry') o.push(L([[x - r * 1.7, y - r * 2.4], [x + r * 1.5, y - r * 1.3]], 0.75));
    if (mood === 'sad' || mood === 'cry') o.push(L([[x - r * 1.5, y - r * 1.4], [x + r * 1.4, y - r * 2.3]], 0.55));
    if (mood === 'cry') o.push(P(drop(x, y + r * 2.8, r * 1.2, r * 2.4), K.lblue, 0.4));
    return o;
  }

  // ───────── Q 版人物（寬 60、高 100；頭 (30, 26) 半徑 17，頭頂 y 9） ─────────
  // p：{ skin, hair:'short'|'long'|'twin'|'bun'|'spiky'|'old'|'none', hairC, top, bottom, dress, arms:'down'|'hold'|'up'|'wave'|'out'|'run'|'front',
  //      legs:'run', mood, under（畫在最後面）, hat, prop, beard, faceFn（自己畫臉） }
  var ARMS = {
    down: [[[19, 50], [11, 66]], [[41, 50], [49, 66]]], hold: [[[19, 50], [11, 66]], [[41, 50], [53, 57]]], up: [[[19, 49], [8, 33]], [[41, 49], [52, 33]]],
    wave: [[[19, 50], [11, 66]], [[41, 49], [52, 33]]], out: [[[19, 50], [6, 52]], [[41, 50], [54, 52]]], run: [[[19, 50], [8, 59]], [[41, 50], [51, 41]]],
    front: [[[19, 50], [6, 47]], [[41, 50], [54, 47]]], both: [[[19, 50], [22, 62]], [[41, 50], [38, 62]]]
  };
  function hair(p, hc) {
    var h = p.hair || 'short', out = { back: [], front: [] };
    var cap = ell(30, 26, 18.5, 19, 180, 360, 10).concat([[47.5, 24], [42, 18.5], [36, 21.5], [30, 17], [24, 21], [18, 18.5], [12.5, 24]]);
    if (h === 'long') { out.back.push(P(rr(11.5, 14, 48.5, 56, 13), hc)); out.front.push(P(cap, hc)); }
    else if (h === 'twin') { out.back.push(P(blob([[13, 20], [5, 28], [3, 46], [8, 54], [14, 40]]), hc), P(blob([[47, 20], [55, 28], [57, 46], [52, 54], [46, 40]]), hc)); out.front.push(P(cap, hc)); }
    else if (h === 'bun') { out.back.push(C(30, 8, 6.5, hc)); out.front.push(P(cap, hc)); }
    else if (h === 'spiky') out.front.push(P([[11.5, 27], [9, 14], [17, 16], [18, 5], [25, 11], [31, 2], [36, 11], [43, 5], [43, 16], [51, 14], [48.5, 27], [42, 19], [36, 22], [30, 18], [24, 22], [18, 19]], hc));
    else if (h === 'old') { out.front.push(P(blob([[12, 22], [16, 18], [17, 30], [13, 33]]), hc), P(blob([[48, 22], [44, 18], [43, 30], [47, 33]]), hc)); }
    else if (h === 'short') out.front.push(P(cap, hc));
    return out;
  }
  function person(R, o, p) {
    p = p || {}; o = o || {};
    var skin = p.skin || K.skin, top = o.color || p.top || pk(R, [K.blue, K.red, K.green, K.yellow, K.purple, K.orange, K.teal]), bot = p.bottom || K.navy;
    var hc = p.hairC || pk(R, [K.dbrown, K.black, K.brown]), mood = o.mood || p.mood || '', out = [], hr = hair(p, hc);
    if (p.under) out = out.concat(p.under);
    if (p.legs === 'run') { out.push(P(band([[26, 72], [21, 84], [12, 90]], 7, 6.5), bot)); out.push(P(band([[34, 72], [40, 84], [44, 96]], 7, 6.5), bot)); }
    else if (p.dress) { out.push(L([[25, 80], [25, 96]], 1.4)); out.push(L([[35, 80], [35, 96]], 1.4)); }
    else out.push(P([[19, 70], [41, 70], [41, 96], [32.5, 96], [30, 80], [27.5, 96], [19, 96]], bot));
    (ARMS[p.arms || 'down']).forEach(function (a) { out.push(P(band(a, 6.5, 6), p.sleeve || skin)); });
    out = out.concat(hr.back);
    out.push(P(p.dress ? rp([[20, 45], [40, 45], [50, 82], [10, 82]], 3) : rp([[18, 45], [42, 45], [45, 73], [15, 73]], 3), top));
    out.push(C(30, 26, 17, skin));
    if (p.beard) out.push(P(blob([[15, 30], [30, 36], [45, 30], [42, 46], [30, 52], [18, 46]]), p.beard));
    out = out.concat(hr.front);
    out = out.concat(p.faceFn ? p.faceFn(mood) : face(30, 29, 6, mood, { simple: 1 }));
    if (p.hat) out = out.concat(p.hat);
    if (p.prop) out = out.concat(p.prop);
    return out;
  }
  // 帽子（人物座標，頭頂 y 9，頭寬 13～47）
  var HAT = {
    chef: function () { return [P(cloud(30, -3, 36, 20), K.white), P(rr(16, 3, 44, 13, 2), K.white)]; },
    police: function () { return [P([[14, 12], [17, 1], [43, 1], [46, 12]], K.navy), P(rr(11, 10, 49, 15, 2.5), K.black), D(30, 6, 2.2, K.gold)]; },
    fire: function () { return [P(ell(30, 15, 20, 15, 180, 360, 10).concat([[52, 15], [8, 15]]), K.red), P([[25, 4], [35, 4], [33, 13], [27, 13]], K.gold)]; },
    crown: function () { return [P([[15, 13], [14, -1], [22, 6], [30, -5], [38, 6], [46, -1], [45, 13]], K.yellow), D(30, 7, 1.8, K.red)]; },
    witch: function () { return [E(30, 10, 25, 4.5, K.black), P([[17, 9], [26, -10], [40, -22], [36, -8], [43, 9]], K.black), P([[18.5, 6], [41.5, 6], [42.5, 9], [17.5, 9]], K.purple)]; },
    wizard: function () { return [P([[12, 12], [33, -24], [48, 12]], K.purple), P(rp(star(31, -2, 4.5, 2, 5), 0.6), K.yellow), E(30, 12, 21, 3.5, K.purple)]; },
    top: function () { return [P(rr(18, -14, 42, 9, 1.5), K.black), Rt(18, 2, 42, 6, K.red), P(rr(9, 7, 51, 11, 2), K.black)]; },
    santa: function () { return [P(blob([[13, 15], [22, 2], [34, -6], [46, 2], [47, 15]]), K.red), C(49, 2, 4.5, K.white), P(rr(10, 11, 50, 18, 3.5), K.white)]; },
    cowboy: function () { return [P(rp([[18, 9], [20, -5], [30, -2], [40, -5], [42, 9]], 3), K.brown), P(blob([[2, 9], [30, 13], [58, 9], [52, 14], [30, 17], [8, 14]]), K.brown)]; },
    straw: function () { return [P(ell(30, 12, 16, 12, 180, 360, 8), K.tan), Rt(14, 8, 46, 12, K.red), E(30, 13, 28, 4.5, K.tan)]; },
    beret: function () { return [E(27, 10, 18, 6.5, K.red), L([[27, 3.5], [28, 0]], 1.2)]; },
    grad: function () { return [P(rr(17, 5, 43, 14, 2), K.black), P([[4, 5], [30, -4], [56, 5], [30, 13]], K.black), L([[30, 4], [50, 7], [50, 18]], st(K.gold, 0.9))]; },
    helmet: function () { return [P(ell(30, 15, 19, 14, 180, 360, 10).concat([[53, 15], [7, 15]]), K.yellow), L([[30, 1], [30, 14]], 0.6)]; },
    nurse: function () { return [P(rr(17, 4, 43, 13, 2), K.white), P([[28.5, 5.5], [31.5, 5.5], [31.5, 7.5], [33.5, 7.5], [33.5, 10], [31.5, 10], [31.5, 12], [28.5, 12], [28.5, 10], [26.5, 10], [26.5, 7.5], [28.5, 7.5]], K.red, NO)]; },
    halo: function () { return [E(30, 2, 12, 3, null, st(K.gold, 1.4))]; },
    horns: function () { return [P([[16, 14], [13, 2], [22, 10]], K.red), P([[44, 14], [47, 2], [38, 10]], K.red)]; },
    bandana: function () { return [P(ell(30, 24, 18.5, 17, 180, 360, 10).concat([[49, 22], [11, 22]]), K.red), P([[46, 18], [56, 22], [53, 28]], K.red)]; },
    cap: function (c) { return [P(ell(30, 17, 18, 13, 180, 360, 8), c || K.blue), P(blob([[30, 14], [52, 15], [54, 18], [32, 18]]), c || K.blue)]; },
    tiara: function () { return [P([[19, 11], [22, 4], [26, 8], [30, 1], [34, 8], [38, 4], [41, 11]], K.yellow), D(30, 6.5, 1.4, K.pink)]; }
  };
  var HATH = { chef: 13, police: 0, fire: 0, crown: 6, witch: 23, wizard: 25, top: 15, santa: 7, cowboy: 6, straw: 1, beret: 0, grad: 5, helmet: 0, nurse: 0, halo: 2, horns: 0, bandana: 0, cap: 0, tiara: 0 };

  // ───────── 部件登記與擺放 ─────────
  // m：{ w, h（自己的座標大小）, sz（1 很小～7 巨大）, live（有生命，會拿東西、戴東西）, faces（自然朝向 'left'|'right'）, sky（在天上）,
  //      head:[x, y頂, 寬]、eyes:[x, y, 寬]、hand:[x, y]、mouth:[x, y]（都是 0～1 的比例，朝右時）,
  //      top（上面可以放東西的高度比例）、topX:[左, 右]、inside:[x0, 杯緣 y, x1, 底 y, 'peek'|'over']、under:[x0, y0, x1, y1]、seat:[x, y]、seatH,
  //      wear:'head'|'face'|'neck'、hold:'over'|'up'、kv:{ 關鍵字: 選項 }、hint（只算部分符合的關鍵字） }
  var SPECS = [], BY = {};
  function words(s) { return Array.isArray(s) ? s.slice() : String(s || '').split(/\s+/).filter(Boolean); }
  function def(id, zh, cat, kw, m, art) {
    var sp = { id: id, zh: zh, cat: cat, w: 100, h: 100, sz: 3 };
    for (var k in m) sp[k] = m[k];
    sp.kw = words(kw); sp.hint = words(m.hint); sp.art = art;
    if (sp.kv) for (var w in sp.kv) if (sp.kw.indexOf(w) < 0) sp.kw.push(w);
    SPECS.push(sp); BY[id] = sp;
    return sp;
  }
  // 部件座標 → 畫布：x' = ox + x·k（fw 不是 0 就左右翻轉）
  function tf(s, k, ox, oy, fw, lk) {
    var o = copy(s);
    function X(x) { return r2(ox + (fw ? fw - x : x) * k); }
    function Y(y) { return r2(oy + y * k); }
    if (s.cx != null) { o.cx = X(s.cx); o.cy = Y(s.cy); }
    if (s.r != null) o.r = r2(Math.max(s.t === 'arc' ? 0.5 : 0.3, s.r * k));
    if (s.rx != null) { o.rx = r2(Math.max(0.3, s.rx * k)); o.ry = r2(Math.max(0.3, s.ry * k)); }
    if (s.t === 'rect') {
      var a = X(s.x0), b = X(s.x1), y0 = Y(s.y0), y1 = Y(s.y1), x0 = Math.min(a, b), x1 = Math.max(a, b);
      if (x1 - x0 < 0.4) { var mx = (x0 + x1) / 2; x0 = r2(mx - 0.2); x1 = r2(mx + 0.2); }
      if (y1 - y0 < 0.4) { var my = (y0 + y1) / 2; y0 = r2(my - 0.2); y1 = r2(my + 0.2); }
      o.x0 = x0; o.x1 = x1; o.y0 = y0; o.y1 = y1;
    }
    if (s.pts) o.pts = s.pts.map(function (p) { return [X(p[0]), Y(p[1])]; });
    if (s.t === 'arc' && fw) { o.a0 = 180 - s.a0; o.a1 = 180 - s.a1; }
    if (s.lw) o.lw = r2(clamp(s.lw * (lk || 1), 0.3, 4));
    return o;
  }
  /** 把部件畫進 box；info 會記下縮放、位置、有沒有翻轉（算錨點用） */
  function place(sp, box, R, o, info) {
    o = o || {};
    var shapes = sp.art(R, o) || [];
    var k = Math.min(box.w / sp.w, box.h / sp.h) * (o.exact ? 1 : 0.9 + R() * 0.1);
    var W = sp.w * k, H = sp.h * k, ox = box.x + (box.w - W) / 2;
    var oy = o.align === 'bottom' ? box.y + box.h - H : o.align === 'top' ? box.y : box.y + (box.h - H) / 2;
    var flip = typeof o.flip === 'boolean' ? o.flip : sp.faces ? (o.face ? o.face !== sp.faces : R() < 0.5) : sp.rf ? R() < 0.5 : false;
    var lk = clamp(k / Math.min(80 / sp.w, 62 / sp.h), 0.55, 1);
    if (info) { info.sp = sp; info.k = k; info.ox = ox; info.oy = oy; info.W = W; info.H = H; info.flip = flip; info.o = o; }
    return shapes.map(function (s) { return tf(s, k, ox, oy, flip ? sp.w : 0, lk); });
  }
  /** 錨點（比例）→ 畫布座標 */
  function anchor(info, a) {
    if (!a) return null;
    var x = info.flip ? 1 - a[0] : a[0];
    return [info.ox + x * info.W, info.oy + a[1] * info.H, a[2] != null ? a[2] * info.W : 0];
  }
  function facing(info) { var f = info.sp.faces; if (!f) return info.flip ? 'left' : 'right'; return info.flip ? (f === 'left' ? 'right' : 'left') : f; }
  function clean(list) {
    return list.map(function (s) { if (!s._b) return s; var c = {}; for (var k in s) if (k !== '_b') c[k] = s[k]; return c; });
  }
  function sbounds(s) {
    var b = [1e9, 1e9, -1e9, -1e9];
    function add(x, y) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
    if (s.t === 'circle' || s.t === 'dot') { add(s.cx - s.r, s.cy - s.r); add(s.cx + s.r, s.cy + s.r); }
    else if (s.t === 'ellipse') { add(s.cx - s.rx, s.cy - s.ry); add(s.cx + s.rx, s.cy + s.ry); }
    else if (s.t === 'rect') { add(s.x0, s.y0); add(s.x1, s.y1); }
    else if (s.t === 'arc') { for (var i = 0; i <= 24; i++) { var a = (s.a0 + (s.a1 - s.a0) * i / 24) * Math.PI / 180; add(s.cx + Math.cos(a) * s.r, s.cy + Math.sin(a) * s.r); } }
    else if (s.pts) (s.t === 'line' && s.smooth ? smooth(s.pts, 6) : s.pts).forEach(function (p) { add(p[0], p[1]); });
    return b;
  }
  function bounds(list) {
    var b = [1e9, 1e9, -1e9, -1e9];
    list.forEach(function (s) { var q = sbounds(s); b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; });
    return b;
  }

  // ═════════ 部件：動物 ═════════
  // 四隻腳的動物：腳畫在身體後面，上緣貼著身體下緣（填色不是全不透明，重疊太多會透出來）
  function legU(bot, x0, x1, y1, f, o) { var xm = (x0 + x1) / 2; return P([[x0, bot(x0) - 0.8], [xm, bot(xm) - 0.8], [x1, bot(x1) - 0.8], [x1, y1], [x0, y1]], f, o); }
  function botE(cx, cy, rx, ry) { return function (x) { var t = Math.min(1, Math.abs(x - cx) / rx); return cy + ry * Math.sqrt(1 - t * t); }; }
  function botR(x0, x1, y1, r) { return function (x) { var c = Math.max(x0 + r, Math.min(x1 - r, x)), d = Math.min(r, Math.abs(x - c)); return y1 - r + Math.sqrt(r * r - d * d); }; }
  function botL(Q) { return function (x) { for (var i = 0; i + 1 < Q.length; i++) if (x <= Q[i + 1][0]) { var t = (x - Q[i][0]) / ((Q[i + 1][0] - Q[i][0]) || 1); return Q[i][1] + (Q[i + 1][1] - Q[i][1]) * Math.max(0, Math.min(1, t)); } return Q[Q.length - 1][1]; }; }
  def('cat', '貓', 'animal', '貓 貓咪 小貓 喵 喵星人 橘貓 黑貓 白貓 花貓 三花貓 波斯貓 招財貓 虎斑貓 野貓 魔法貓 太空貓 小黑貓', { w: 80, h: 100, sz: 3, live: 1, rf: 1, head: [0.5, 0.16, 0.55], eyes: [0.5, 0.38, 0.3], hand: [0.64, 0.9], mouth: [0.5, 0.44],
    kv: { 黑貓: { color: K.black }, 小黑貓: { color: K.black }, 白貓: { color: K.white }, 橘貓: { color: K.orange } }, hint: '貓耳 貓掌 貓抓板 貓眼 笑臉貓 黑貓魔女 貓咪咖啡廳' }, function (R, o) {
    var c = o.color || pk(R, [K.orange, K.lorange, K.gray, K.tan, K.white]), d = dark(c);
    var s = [P(band(R() < 0.5 ? [[56, 92], [70, 88], [75, 74], [70, 62]] : [[56, 95], [69, 95], [76, 88]], 7, 5), c), E(40, 74, 21, 23, c),
      P([[20, 30], [21, 8], [37, 19]], c), P([[43, 19], [59, 8], [60, 30]], c), C(40, 38, 22, c)];
    s = s.concat(face(40, 38, 8, o.mood, { nose: 'cat', eyeC: d ? K.lyellow : null }));
    [[16, 42, 28, 44], [16, 48, 28, 47], [64, 42, 52, 44], [64, 48, 52, 47]].forEach(function (q) { s.push(L([[q[0], q[1]], [q[2], q[3]]], st(d ? K.lgray : null, 0.45))); });
    return s;
  });
  def('dog', '狗', 'animal', '狗 小狗 狗狗 汪汪 柴犬 哈士奇 臘腸狗 貴賓狗 柯基 吉娃娃 牧羊犬 斑點狗 黃金獵犬 鬥牛犬 狗勾 機器狗 太空狗 警犬 小白狗', { w: 84, h: 100, sz: 3, live: 1, rf: 1, head: [0.5, 0.18, 0.52], eyes: [0.5, 0.37, 0.3], hand: [0.62, 0.92], mouth: [0.5, 0.5], hint: '狗屋 遛狗 啃骨頭的狗' }, function (R, o) {
    var c = o.color || pk(R, [K.tan, K.lbrown, K.white, K.cream, K.lorange]), ec = pk(R, [K.brown, K.dbrown, K.lbrown]);
    var s = [P(band([[58, 88], [70, 80], [73, 67]], 6, 4), c), E(42, 76, 21, 21, c), C(42, 40, 22, c)];
    if (R() < 0.5) s.push(E(51, 35, 7, 6.5, ec, NO));
    s.push(P(blob([[25, 22], [14, 28], [10, 46], [15, 57], [23, 52], [27, 36]]), ec), P(blob([[59, 22], [70, 28], [74, 46], [69, 57], [61, 52], [57, 36]]), ec), E(42, 49, 10, 7.5, K.cream));
    s = s.concat(face(42, 37, 8, o.mood, { nose: 'dog', ny: 0.9, my: 1.4, eyeC: dark(c) ? K.white : null }));
    if (!o.mood || o.mood === 'happy') s.push(P(blob([[39.5, 50.5], [44.5, 50.5], [45, 55], [42, 57.5], [39, 55]]), K.pink, 0.45));
    return s;
  });
  def('rabbit', '兔子', 'animal', '兔子 兔 小白兔 兔兔 小兔子 白兔 玉兔 兔寶寶', { w: 70, h: 100, sz: 2, live: 1, head: [0.5, 0.3, 0.5], eyes: [0.5, 0.47, 0.3], hand: [0.66, 0.86], mouth: [0.5, 0.54], hint: '兔耳 兔子洞' }, function (R, o) {
    var c = o.color || pk(R, [K.white, K.white, K.lgray, K.tan]), t = rn(R, -4, 10);
    function ear(x, a) { return [P(rot(ell(x, 20, 6.5, 17, 0, 360, 16), x, 34, a), c), P(rot(ell(x, 21, 3.2, 12, 0, 360, 12), x, 34, a), K.lpink, NO)]; }
    return ear(27, -6).concat(ear(43, t), [E(35, 77, 19, 20, c), C(35, 47, 17, c), E(27, 96, 7, 3.5, c), E(43, 96, 7, 3.5, c)], face(35, 47, 6.5, o.mood, { nose: 'cat', blush: 1 }));
  });
  def('bear', '熊', 'animal', '熊 小熊 泰迪熊 棕熊 北極熊 黑熊 灰熊 熊熊 冬眠的熊 小熊維尼', { w: 90, h: 100, sz: 4, live: 1, head: [0.5, 0.16, 0.55], eyes: [0.5, 0.38, 0.3], hand: [0.74, 0.72], mouth: [0.5, 0.5],
    kv: { 北極熊: { color: K.white }, 黑熊: { color: K.black }, 泰迪熊: { color: K.lbrown }, 冬眠的熊: { mood: 'sleep' } } }, function (R, o) {
    var c = o.color || pk(R, [K.brown, K.lbrown, K.brown]), i = c === K.white ? K.cream : dark(c) ? K.lbrown : K.tan;
    var s = [E(45, 76, 25, 23, c), E(45, 80, 14, 13, i, NO), C(24, 18, 9, c), C(66, 18, 9, c), C(24, 18, 4.5, i, NO), C(66, 18, 4.5, i, NO), C(45, 40, 24, c), E(45, 49, 10, 7.5, i)];
    return s.concat(face(45, 38, 8.5, o.mood, { nose: 'dog', ny: 0.85, my: 1.3, eyeC: dark(c) ? K.white : null }));
  });
  def('panda', '熊貓', 'animal', '熊貓 貓熊 大貓熊 大熊貓 胖達', { w: 90, h: 100, sz: 4, live: 1, head: [0.5, 0.16, 0.55], eyes: [0.5, 0.39, 0.3], hand: [0.74, 0.72], mouth: [0.5, 0.5], hint: '小熊貓' }, function (R, o) {
    var B = K.black, W = K.white;
    var s = [E(29, 92, 11, 7, B), E(61, 92, 11, 7, B), E(45, 72, 25, 23, W), P(rot(ell(22, 68, 7, 13, 0, 360, 14), 22, 68, 22), B), P(rot(ell(68, 68, 7, 13, 0, 360, 14), 68, 68, -22), B),
      C(24, 18, 9, B), C(66, 18, 9, B), C(45, 40, 24, W), P(rot(ell(35, 39, 6, 8.5, 0, 360, 12), 35, 39, 35), B, NO), P(rot(ell(55, 39, 6, 8.5, 0, 360, 12), 55, 39, -35), B, NO)];
    return s.concat(face(45, 38.5, 9.5, o.mood, { eyeC: W, er: 0.2, nose: 'dog', ny: 0.85, my: 1.25 }));
  });
  def('koala', '無尾熊', 'animal', '無尾熊 樹袋熊 考拉', { w: 92, h: 96, sz: 3, live: 1, head: [0.5, 0.21, 0.55], eyes: [0.5, 0.41, 0.3], hand: [0.72, 0.78], mouth: [0.5, 0.58] }, function (R, o) {
    var c = o.color || K.lgray;
    var s = [E(46, 74, 24, 21, c), E(46, 78, 12, 12, K.white, NO), P(fluff(18, 30, 15, 15, 10, 0.1), c), P(fluff(74, 30, 15, 15, 10, 0.1), c), C(18, 31, 8.5, K.lpink, NO), C(74, 31, 8.5, K.lpink, NO),
      E(46, 42, 25, 22, c), E(46, 46, 6, 8.5, K.black, NO)];
    return s.concat(face(46, 39, 10, o.mood, { my: 1.8 }));
  });
  def('pig', '豬', 'animal', '豬 小豬 豬豬 粉紅豬 山豬 野豬 豬寶寶 三隻小豬', { w: 100, h: 70, sz: 3, live: 1, faces: 'right', head: [0.8, 0.27, 0.3], eyes: [0.85, 0.43, 0.08], hand: [0.9, 0.85], mouth: [0.9, 0.58], top: 0.28, topX: [0.25, 0.7], seat: [0.45, 0.3], kv: { 三隻小豬: { n: 3 } }, hint: '存錢筒 小豬撲滿' }, function (R, o) {
    var c = o.color || K.pink;
    var b = botE(48, 40, 34, 21), s = [legU(b, 22, 30, 66, c), legU(b, 34, 42, 68, c), legU(b, 58, 66, 68, c), legU(b, 70, 78, 66, c), S([[15, 37], [8, 33], [6, 27], [10, 24], [13, 28], [9, 31]], 0.8),
      E(48, 40, 34, 21, c), P([[71, 23], [74, 8], [84, 20]], c), C(80, 34, 15, c), E(94, 37, 4, 6.5, K.lpink), D(93.6, 34.8, 0.9), D(93.6, 39.4, 0.9), E(81, 41.5, 3.2, 1.9, K.blush, NO), A(87, 41, 3, 40, 120, 0.55)];
    return s.concat(eye1(85, 30, 1.7, o.mood));
  });
  def('cow', '牛', 'animal', '牛 乳牛 母牛 公牛 小牛 水牛 犛牛 牛牛 鬥牛 黃牛 牛群', { w: 100, h: 76, sz: 5, live: 1, faces: 'right', head: [0.86, 0.25, 0.22], eyes: [0.88, 0.38, 0.08], mouth: [0.9, 0.6], top: 0.24, topX: [0.2, 0.7], seat: [0.45, 0.26], hint: '牛車 牛仔 外星人抓乳牛' }, function (R, o) {
    var W = o.color || K.white, B = K.black;
    var b = botR(12, 80, 56, 13), s = [legU(b, 20, 28, 72, W), legU(b, 32, 40, 74, W), legU(b, 56, 64, 74, W), legU(b, 68, 76, 72, W), L([[13, 28], [8, 42], [7, 52]], 0.9),
      P(rr(12, 18, 80, 56, 13), W), P(blob([[24, 23], [36, 21], [41, 31], [32, 39], [22, 34]]), B, NO), P(blob([[52, 36], [64, 33], [70, 43], [61, 51], [50, 47]]), B, NO),
      P([[80, 22], [77, 11], [85, 19]], K.tan), P([[89, 19], [93, 10], [94, 21]], K.tan), E(86, 32, 11, 13, W), E(88, 44, 10, 7, K.lpink)];
    return s.concat(eye1(88, 29, 1.6, o.mood));
  });
  def('sheep', '綿羊', 'animal', '羊 綿羊 小羊 山羊 羊駝 羊咩咩 白羊 黑羊 羔羊 羊毛', { w: 100, h: 76, sz: 3, live: 1, faces: 'right', head: [0.84, 0.25, 0.2], eyes: [0.87, 0.41, 0.06], top: 0.2, topX: [0.25, 0.7], seat: [0.48, 0.22], kv: { 黑羊: { color: K.dgray } }, hint: '數羊 牧羊人' }, function (R, o) {
    var W = o.color || K.white, F = K.dgray;
    var b = botE(48, 38, 31.3, 20.9), s = [legU(b, 26, 31, 74, F), legU(b, 36, 41, 75, F), legU(b, 58, 63, 75, F), legU(b, 68, 73, 74, F), C(12, 34, 5, W), P(fluff(48, 38, 36, 24, 12, 0.13), W),
      E(77, 27, 5.5, 2.6, F), E(84, 34, 9, 11.5, F), P(fluff(83, 23, 6, 4, 6, 0.15), W)];
    return s.concat(eye1(87, 31, 1.6, o.mood, 0, K.white));
  });
  function equine(R, o, zebra) {
    var c = zebra ? K.white : (o.color || pk(R, [K.brown, K.lbrown, K.dbrown, K.white])), m = o.mane || (zebra ? K.black : (c === K.white ? K.lgray : K.dbrown));
    var b = botE(48, 44, 31, 15), s = [legU(b, 22, 28, 84, c), legU(b, 32, 38, 85, c), legU(b, 60, 66, 85, c), legU(b, 70, 76, 84, c), P(blob([[19, 38], [10, 48], [7, 66], [12, 70], [16, 54], [22, 44]]), m),
      E(48, 44, 31, 15, c), P([[63, 38], [70, 14], [82, 12], [80, 44]], c), P(blob([[72, 10], [82, 4], [90, 9], [97, 20], [96, 27], [89, 28], [82, 20], [74, 18]]), c),
      P([[76.5, 7.5], [78.5, 0.5], [82, 6]], c), P(blob([[70, 9], [76, 4], [75, 13], [69, 26], [64, 36], [62, 30]]), m)];
    if (zebra) {
      [[28, 32], [40, 44], [53, 57]].forEach(function (q) { s.push(P(slice(48, 44, 31, 15, q[0], q[1]), K.black, NO)); });
    } else s.push(D(94, 22, 0.9));
    return s.concat(eye1(86, 12, 1.5, o.mood));
  }
  def('horse', '馬', 'animal', '馬 小馬 駿馬 白馬 小馬駒 黑馬 野馬 戰馬 驢子', { w: 100, h: 86, sz: 5, live: 1, faces: 'right', head: [0.84, 0.03, 0.18], eyes: [0.86, 0.14, 0.06], mouth: [0.95, 0.28], seat: [0.46, 0.34], seatH: 0.85, top: 0.34, topX: [0.25, 0.65],
    kv: { 白馬: { color: K.white }, 黑馬: { color: K.dbrown } }, hint: '騎馬 馬車 旋轉木馬 搖搖馬 飛馬 木馬' }, function (R, o) { return equine(R, o, false); });
  def('zebra', '斑馬', 'animal', '斑馬 小斑馬', { w: 100, h: 86, sz: 5, live: 1, faces: 'right', head: [0.84, 0.03, 0.18], eyes: [0.86, 0.14, 0.06], seat: [0.46, 0.34], seatH: 0.85, top: 0.34, hint: '斑馬線' }, function (R, o) { return equine(R, o, true); });
  def('chicken', '雞', 'animal', '雞 母雞 公雞 火雞 雞媽媽 土雞 大公雞', { w: 84, h: 86, sz: 2, live: 1, faces: 'right', head: [0.71, 0.18, 0.28], eyes: [0.75, 0.29, 0.06], mouth: [0.9, 0.34], top: 0.36, seat: [0.45, 0.36], hint: '母雞孵蛋 炸雞 雞排 雞塊 雞翅' }, function (R, o) {
    var c = o.color || pk(R, [K.white, K.cream, K.lbrown]);
    var s = [L([[34, 66], [34, 82], [28, 85], [34, 82], [40, 85]], st(K.orange, 1)), L([[46, 66], [46, 82], [40, 85], [46, 82], [52, 85]], st(K.orange, 1)),
      P([[18, 44], [4, 26], [14, 30], [10, 16], [22, 30], [24, 40]], c), E(40, 50, 26, 21, c), P(blob([[54, 18], [56, 9], [60, 13], [63, 6], [66, 13], [71, 10], [69, 20]]), K.red),
      C(60, 28, 12, c), P([[71, 26], [80, 29], [71, 32]], K.orange), E(70, 35.5, 2.5, 4, K.red), S([[30, 46], [40, 56], [53, 50]], 0.6)];
    return s.concat(eye1(63, 25, 1.6, o.mood));
  });
  def('chick', '小雞', 'animal', '小雞 雞仔 小雞仔 黃色小雞 小黃雞', { w: 70, h: 74, sz: 1, live: 1, head: [0.5, 0.18, 0.6], eyes: [0.5, 0.47, 0.3], hand: [0.8, 0.6], hint: '老鷹抓小雞' }, function (R, o) {
    var c = o.color || K.yellow;
    var s = [L([[27, 62], [27, 71], [22, 73], [27, 71], [32, 73]], st(K.orange, 0.9)), L([[43, 62], [43, 71], [38, 73], [43, 71], [48, 73]], st(K.orange, 0.9)),
      C(35, 38, 25, c), S([[33, 13.5], [31, 7], [36, 9], [37, 3]], 0.6), P(blob([[12, 36], [5, 44], [10, 52], [15, 46]]), c), P(blob([[58, 36], [65, 44], [60, 52], [55, 46]]), c),
      P([[31, 41], [39, 41], [35, 46]], K.orange)];
    return s.concat(face(35, 35, 7, o.mood, { mouth: false, blush: 1, hl: 1 }));
  });
  def('duck', '鴨子', 'animal', '鴨子 鴨 小鴨 黃色小鴨 鴨鴨 唐老鴨 醜小鴨 鴨嘴獸 鵝 大白鵝 小鴨子', { w: 92, h: 74, sz: 2, live: 1, faces: 'right', head: [0.67, 0.16, 0.3], eyes: [0.72, 0.31, 0.08], mouth: [0.88, 0.4], top: 0.55, seat: [0.4, 0.55],
    kv: { 鵝: { color: K.white }, 大白鵝: { color: K.white } } }, function (R, o) {
    var c = o.color || K.yellow;
    var s = [S(wave(4, 28, 71, 1, 2), st(K.blue, 0.6)), S(wave(62, 88, 71, 1, 2), st(K.blue, 0.6)), P(blob([[8, 40], [22, 46], [46, 46], [62, 41], [79, 45], [83, 55], [70, 67], [36, 69], [15, 61]]), c),
      C(62, 27, 15, c), P(blob([[74, 28], [89, 27], [90, 33], [76, 35]]), K.orange), P(blob([[30, 50], [46, 51], [56, 55], [42, 60]]), shade(c, 0.9)), E(68, 34, 2.8, 1.7, K.blush, NO)];
    return s.concat(eye1(66, 23, 1.8, o.mood, 1));
  });
  def('bird', '小鳥', 'animal', '鳥 小鳥 麻雀 鳥兒 鴿子 燕子 藍鵲 喜鵲 翠鳥 烏鴉 啄木鳥 蜂鳥 青鳥 和平鴿 雀鳥', { w: 80, h: 64, sz: 1, live: 1, faces: 'right', head: [0.65, 0.22, 0.3], eyes: [0.68, 0.44, 0.08], mouth: [0.85, 0.52],
    kv: { 烏鴉: { color: K.black }, 鴿子: { color: K.lgray }, 和平鴿: { color: K.white }, 藍鵲: { color: K.blue } }, hint: '鳥巢 鳥籠 烏鴉信使 黑羽毛 羽毛' }, function (R, o) {
    var c = o.color || pk(R, [K.blue, K.lblue, K.red, K.yellow, K.teal, K.lbrown]);
    var s = [P([[18, 30], [3, 22], [7, 33], [3, 44], [18, 38]], shade(c, 0.85)), L([[36, 50], [34, 61], [30, 62], [34, 61], [38, 62]], st(K.orange, 0.8)), L([[45, 50], [44, 61], [40, 62], [44, 61], [48, 62]], st(K.orange, 0.8)),
      E(40, 34, 24, 18, c), E(46, 41, 13, 8.5, K.cream, NO), P(blob([[25, 28], [44, 30], [39, 43], [24, 38]]), shade(c, 0.85)), P([[62, 30], [72, 33.5], [62, 37]], K.orange)];
    return s.concat(eye1(54, 28, 1.8, o.mood, !dark(c), dark(c) ? K.white : null));
  });
  def('owl', '貓頭鷹', 'animal', '貓頭鷹 夜梟 鴞', { w: 80, h: 100, sz: 2, live: 1, head: [0.5, 0.14, 0.7], eyes: [0.5, 0.4, 0.6], hand: [0.85, 0.65] }, function (R, o) {
    var c = o.color || pk(R, [K.brown, K.lbrown]), d = shade(c, 0.85);
    var s = [P([[14, 30], [11, 6], [30, 20]], c), P([[66, 30], [69, 6], [50, 20]], c), P(blob([[40, 14], [64, 22], [72, 52], [64, 84], [40, 96], [16, 84], [8, 52], [16, 22]]), c),
      P(blob([[12, 46], [6, 64], [14, 80], [20, 60]]), d), P(blob([[68, 46], [74, 64], [66, 80], [60, 60]]), d), E(40, 73, 16, 17, K.tan, NO),
      C(28, 40, 11, K.cream), C(52, 40, 11, K.cream), P([[36.5, 50], [43.5, 50], [40, 57]], K.orange)];
    return s.concat(face(40, 40, 12, o.mood, { er: 0.42, hl: 1, mouth: false }));
  });
  def('penguin', '企鵝', 'animal', '企鵝 小企鵝 國王企鵝', { w: 80, h: 100, sz: 2, live: 1, head: [0.5, 0.06, 0.6], eyes: [0.5, 0.38, 0.3], hand: [0.85, 0.62], hint: '南極' }, function (R, o) {
    var B = K.black;
    var s = [E(30, 96, 9, 3.5, K.orange), E(50, 96, 9, 3.5, K.orange), P(blob([[15, 46], [5, 64], [9, 70], [17, 60]]), B), P(blob([[65, 46], [75, 64], [71, 70], [63, 60]]), B),
      P(blob([[40, 6], [62, 18], [68, 50], [64, 84], [40, 96], [16, 84], [12, 50], [18, 18]]), B),
      P(blob([[40, 32], [52, 24], [60, 34], [60, 56], [56, 80], [40, 90], [24, 80], [20, 56], [20, 34], [28, 24]]), K.white), P([[35, 44], [45, 44], [40, 50]], K.orange)];
    return s.concat(face(40, 38, 8, o.mood, { mouth: false, blush: 1, hl: 1 }));
  });
  def('fish', '魚', 'animal', '魚 小魚 金魚 魚兒 鯉魚 小丑魚 熱帶魚 鯛魚 大魚 魚群 鮭魚 鮪魚 旗魚', { w: 100, h: 64, sz: 2, live: 1, faces: 'right', head: [0.78, 0.2, 0.25], eyes: [0.78, 0.4, 0.1], mouth: [0.9, 0.55],
    kv: { 金魚: { color: K.orange }, 小丑魚: { color: K.orange, v: 1 }, 鯉魚: { color: K.red } }, hint: '撈金魚 釣魚 鯉魚旗 鯉魚躍龍門 生魚片 魚丸' }, function (R, o) {
    var c = o.color || pk(R, [K.orange, K.lorange, K.blue, K.yellow, K.red]);
    var s = [P([[24, 32], [6, 13], [11, 32], [6, 51]], shade(c, 0.88)), P(blob([[44, 17], [56, 5], [68, 15]]), shade(c, 0.88)), P(blob([[22, 32], [40, 15], [68, 13], [90, 30], [72, 50], [42, 50]]), c)];
    if (o.v === 1) s.push(P(slice(56, 32, 34, 18, 40, 46), K.white), P(slice(56, 32, 34, 18, 62, 68), K.white));
    else s.push(A(50, 26, 5, 40, 140, 0.5), A(50, 38, 5, 40, 140, 0.5));
    s.push(A(66, 32, 10, -50, 50, 0.6), A(88, 31, 3.5, 60, 150, 0.55), C(96, 14, 2.2, K.sky, 0.4), C(92, 6, 1.5, K.sky, 0.4));
    return s.concat(eye1(78, 26, 2.2, o.mood, 1));
  });
  def('shark', '鯊魚', 'animal', '鯊魚 大白鯊 鯨鯊 虎鯊', { w: 100, h: 62, sz: 5, live: 1, faces: 'right', head: [0.85, 0.3, 0.2], eyes: [0.82, 0.42, 0.06], top: 0.3, seat: [0.5, 0.3] }, function (R, o) {
    var c = o.color || K.gray;
    var s = [P([[20, 31], [3, 10], [9, 31], [3, 50]], c), P(blob([[45, 20], [52, 3], [64, 18]]), c), P([[54, 39], [47, 54], [64, 41]], c),
      P(blob([[14, 31], [38, 19], [70, 16], [97, 30], [80, 41], [42, 44]]), c), P(blob([[34, 38], [62, 35], [92, 33], [80, 41], [48, 43]]), K.white, NO),
      L(zig(76, 37.5, 93, 33.5, 1.4, 8), 0.55), L([[66, 26], [64, 33]], 0.5), L([[70, 26], [68, 33]], 0.5)];
    return s.concat(eye1(82, 26, 1.6, o.mood));
  });
  def('whale', '鯨魚', 'animal', '鯨魚 藍鯨 大鯨魚 虎鯨 座頭鯨 抹香鯨 殺人鯨 鯨', { w: 100, h: 72, sz: 6, live: 1, faces: 'right', head: [0.8, 0.35, 0.3], eyes: [0.8, 0.61, 0.08], top: 0.36, topX: [0.3, 0.8], seat: [0.56, 0.34], seatH: 0.6,
    kv: { 虎鯨: { color: K.black }, 殺人鯨: { color: K.black } } }, function (R, o) {
    var c = o.color || pk(R, [K.blue, K.navy, K.lblue]);
    var s = [S([[50, 22], [47, 10], [41, 4]], st(K.lblue, 1)), S([[50, 22], [50, 9], [50, 2]], st(K.lblue, 1)), S([[50, 22], [53, 10], [59, 4]], st(K.lblue, 1)),
      P(blob([[20, 44], [10, 34], [3, 22], [12, 26], [16, 16], [22, 30], [28, 42]]), c), P(blob([[16, 46], [32, 28], [62, 24], [88, 34], [96, 50], [82, 64], [42, 66], [22, 60]]), c),
      P(blob([[40, 58], [70, 55], [90, 52], [82, 64], [44, 66]]), K.sky, NO), P(blob([[50, 52], [60, 50], [55, 62]]), shade(c, 0.85)), A(84, 49, 5, 30, 110, 0.6)];
    return s.concat(eye1(80, 44, 1.8, o.mood, !dark(c), dark(c) ? K.white : null));
  });
  def('octopus', '章魚', 'animal', '章魚 八爪魚 小章魚', { w: 92, h: 92, sz: 3, live: 1, head: [0.5, 0.05, 0.58], eyes: [0.5, 0.41, 0.3], hand: [0.88, 0.85], hint: '章魚燒 觸手怪 海怪' }, function (R, o) {
    var c = o.color || pk(R, [K.purple, K.rose, K.red, K.orange]);
    var s = [[[24, 50], [16, 66], [8, 76], [10, 84]], [[34, 54], [30, 72], [24, 84], [30, 88]], [[42, 56], [42, 74], [38, 86]], [[50, 56], [50, 74], [54, 86]], [[58, 54], [62, 72], [68, 84], [62, 88]], [[68, 50], [76, 66], [84, 76], [82, 84]]]
      .map(function (q) { return P(band(q, 7, 3), c); });
    s.push(E(46, 32, 27, 28, c), C(36, 18, 3, shade(c, 1.3), NO));
    return s.concat(face(46, 38, 8, o.mood, { blush: 1 }));
  });
  def('crab', '螃蟹', 'animal', '螃蟹 蟹 大閘蟹 寄居蟹 小螃蟹', { w: 100, h: 72, sz: 2, live: 1, head: [0.5, 0.3, 0.4], eyes: [0.5, 0.5, 0.3], hand: [0.83, 0.25] }, function (R, o) {
    var c = o.color || K.red;
    var s = [L([[30, 50], [16, 52], [10, 62]], 1.1), L([[32, 56], [20, 62], [16, 70]], 1.1), L([[70, 50], [84, 52], [90, 62]], 1.1), L([[68, 56], [80, 62], [84, 70]], 1.1),
      P(band([[34, 42], [26, 32], [21, 25]], 5, 4.5), c), P(band([[66, 42], [74, 32], [79, 25]], 5, 4.5), c),
      P(ell(17, 17, 10, 10, -20, 280, 12).concat([[17, 17]]), c), P(ell(83, 17, 10, 10, 260, 560, 12).concat([[83, 17]]), c), E(50, 48, 26, 16, c)];
    return s.concat(face(50, 38, 8, o.mood, { my: 1.25 }));
  });
  def('turtle', '烏龜', 'animal', '烏龜 龜 海龜 小烏龜 陸龜', { w: 100, h: 66, sz: 2, live: 1, faces: 'right', head: [0.86, 0.45, 0.2], eyes: [0.89, 0.56, 0.06], top: 0.25, topX: [0.3, 0.66], seat: [0.48, 0.28], seatH: 0.75 }, function (R, o) {
    var c = o.color || K.green, sk = K.lgreen;
    var s = [E(30, 56, 7, 8, sk), E(66, 56, 7, 8, sk), P([[14, 48], [4, 52], [14, 55]], sk), C(86, 40, 10.5, sk), P(ell(48, 50, 35, 34, 180, 360, 14), c), P(rr(11, 46, 85, 55, 4.5), K.tan),
      P(ell(48, 33, 10, 8, 0, 360, 6), shade(c, 0.85)), L([[38, 33], [22, 38]], 0.5), L([[58, 33], [74, 38]], 0.5), A(90, 42, 3, 30, 110, 0.5)];
    return s.concat(eye1(89, 37, 1.6, o.mood));
  });
  def('frog', '青蛙', 'animal', '青蛙 蛙 田雞 樹蛙 蟾蜍 小青蛙 青蛙王子', { w: 90, h: 80, sz: 1, live: 1, head: [0.5, 0.17, 0.7], eyes: [0.5, 0.3, 0.5], hand: [0.7, 0.92], mouth: [0.5, 0.42], hint: '被魔法變成青蛙 蝌蚪' }, function (R, o) {
    var c = o.color || K.green, m = o.mood;
    var s = [P(blob([[18, 50], [6, 60], [8, 74], [22, 72], [26, 60]]), shade(c, 0.88)), P(blob([[72, 50], [84, 60], [82, 74], [68, 72], [64, 60]]), shade(c, 0.88)),
      E(45, 52, 30, 24, c), E(45, 60, 17, 13, K.lgreen, NO), C(28, 24, 11, c), C(62, 24, 11, c), C(28, 24, 7, K.white), C(62, 24, 7, K.white), E(33, 76, 6, 3, c), E(57, 76, 6, 3, c)];
    s = s.concat(face(45, 24, 17, m, { er: 0.2, mouth: false }));
    s.push(m === 'sad' || m === 'cry' || m === 'angry' ? A(45, 48, 10, 215, 325, 0.7) : A(45, 30, 13, 35, 145, 0.7));
    return s;
  });
  def('snake', '蛇', 'animal', '蛇 小蛇 蟒蛇 眼鏡蛇 響尾蛇 青蛇 白蛇 貪吃蛇', { w: 100, h: 66, sz: 2, live: 1, faces: 'right', head: [0.84, 0.38, 0.2], eyes: [0.87, 0.44, 0.06], hint: '蛇蛻皮' }, function (R, o) {
    var c = o.color || pk(R, [K.green, K.lgreen, K.yellow, K.orange]), d = shade(c, 0.7);
    var s = [L([[90, 36], [96, 37], [99, 34], [96, 37], [99, 40]], st(K.red, 0.8)), P(band([[8, 52], [24, 60], [42, 52], [50, 36], [64, 26], [78, 28]], 9, 9), c), E(84, 32, 10, 7.5, c),
      L([[23, 55.5], [25, 64.5]], st(d, 1.1)), L([[38.5, 49], [45.5, 55]], st(d, 1.1)), L([[60, 22.5], [63, 31.5]], st(d, 1.1))];
    return s.concat(eye1(87, 29, 1.5, o.mood));
  });
  def('butterfly', '蝴蝶', 'animal', '蝴蝶 彩蝶 花蝴蝶 蝶', { w: 100, h: 80, sz: 1, live: 1, sky: 1, head: [0.5, 0.2, 0.1], hint: '蛾' }, function (R, o) {
    var c1 = o.color || pk(R, [K.orange, K.pink, K.lblue, K.yellow, K.lav]), c2 = shade(c1, 0.85), dc = pk(R, [K.white, K.yellow, K.lpink]);
    return [P(blob([[48, 36], [36, 14], [18, 4], [5, 12], [8, 30], [22, 42], [46, 42]]), c1), P(blob([[52, 36], [64, 14], [82, 4], [95, 12], [92, 30], [78, 42], [54, 42]]), c1),
      P(blob([[47, 44], [28, 46], [14, 58], [20, 72], [36, 70], [47, 52]]), c2), P(blob([[53, 44], [72, 46], [86, 58], [80, 72], [64, 70], [53, 52]]), c2),
      C(24, 22, 5.5, dc), C(76, 22, 5.5, dc), E(50, 44, 3.5, 20, K.black), C(50, 21, 4.5, K.black),
      S([[48, 18], [44, 10], [40, 6]], 0.6), S([[52, 18], [56, 10], [60, 6]], 0.6), D(40, 6, 1.4), D(60, 6, 1.4)];
  });
  def('bee', '蜜蜂', 'animal', '蜜蜂 蜂 小蜜蜂 蜂蜂 黃蜂 虎頭蜂', { w: 92, h: 70, sz: 1, live: 1, faces: 'right', sky: 1, head: [0.7, 0.3, 0.25], eyes: [0.7, 0.57, 0.15], hint: '蜂窩 蜂蜜 養蜂人' }, function (R, o) {
    var s = [E(38, 16, 10, 13, K.sky, 0.5), E(52, 14, 10, 13, K.sky, 0.5), P([[10, 40], [2, 42], [10, 45]], K.black), E(44, 42, 30, 21, K.yellow),
      P(slice(44, 42, 30, 21, 26, 33), K.black, NO), P(slice(44, 42, 30, 21, 40, 47), K.black, NO),
      S([[64, 24], [68, 12], [74, 9]], 0.6), S([[70, 26], [78, 16], [84, 15]], 0.6)];
    return s.concat(face(64, 40, 5.5, o.mood, { blush: 1 }));
  });
  def('ant', '螞蟻', 'animal', '螞蟻 蟻 小螞蟻 螞蟻搬家 工蟻', { w: 100, h: 60, sz: 1, live: 1, faces: 'right', head: [0.7, 0.28, 0.2], eyes: [0.74, 0.42, 0.06] }, function (R, o) {
    var c = o.color || K.dbrown;
    var s = [L([[48, 34], [40, 46], [36, 56]], 0.9), L([[50, 35], [52, 47], [50, 57]], 0.9), L([[52, 34], [62, 44], [66, 56]], 0.9),
      E(24, 34, 18, 13, c), E(50, 32, 9, 7, c), C(70, 27, 10, c), S([[72, 18], [76, 8], [84, 4]], 0.6), S([[76, 20], [84, 12], [92, 12]], 0.6), C(74, 25, 3, K.white, NO)];
    return s.concat(eye1(74.5, 25, 1.5, o.mood));
  });
  def('ladybug', '瓢蟲', 'animal', '瓢蟲 七星瓢蟲 小瓢蟲 金龜子', { w: 80, h: 82, sz: 1, live: 1, sky: 1 }, function (R, o) {
    var c = o.color || K.red;
    return [L([[6, 36], [74, 36]], 1), L([[4, 50], [76, 50]], 1), L([[6, 64], [74, 64]], 1), S([[35, 8], [31, 3], [27, 1]], 0.6), S([[45, 8], [49, 3], [53, 1]], 0.6),
      C(40, 16, 11, K.black), C(40, 48, 30, c), L([[40, 19], [40, 78]], 0.7), D(28, 38, 4), D(54, 36, 4.5), D(26, 58, 4.5), D(53, 61, 5), D(36, 13, 1.5, K.white), D(44, 13, 1.5, K.white)];
  });
  def('snail', '蝸牛', 'animal', '蝸牛 小蝸牛 蛞蝓', { w: 100, h: 72, sz: 1, live: 1, faces: 'right', head: [0.88, 0.2, 0.15], top: 0.2, topX: [0.3, 0.6] }, function (R, o) {
    var c = o.color || pk(R, [K.lorange, K.lbrown, K.pink, K.lav]);
    var s = [P(blob([[6, 64], [16, 56], [70, 56], [84, 40], [92, 32], [97, 40], [94, 54], [86, 64]]), K.tan), L([[86, 38], [82, 19]], 0.8), L([[92, 36], [96, 19]], 0.8),
      C(46, 36, 25, c), S(spiral(46, 37, 20, 2.4, 26), 0.8), A(91, 44, 3, 20, 140, 0.55)];
    return s.concat(eye1(82, 17, 2, o.mood), eye1(96, 17, 2, o.mood));
  });
  def('spider', '蜘蛛', 'animal', '蜘蛛 小蜘蛛 毒蜘蛛 黑寡婦', { w: 90, h: 92, sz: 1, live: 1, head: [0.5, 0.33, 0.35], eyes: [0.5, 0.5, 0.2] }, function (R, o) {
    var s = [L([[45, 0], [45, 34]], 0.5), L([[4, 34], [14, 26], [45, 44], [76, 26], [86, 34]], 1.1), L([[2, 50], [14, 40], [45, 48], [76, 40], [88, 50]], 1.1),
      L([[4, 66], [16, 56], [45, 50], [74, 56], [86, 66]], 1.1), L([[10, 80], [20, 66], [45, 52], [70, 66], [80, 80]], 1.1), C(45, 48, 17, K.black),
      C(39, 46, 4, K.white, NO), C(51, 46, 4, K.white, NO), P([[41, 57], [43.5, 57], [42.2, 61]], K.white, NO), P([[46.5, 57], [49, 57], [47.8, 61]], K.white, NO)];
    return s.concat(face(45, 46.5, 6, o.mood, { er: 0.33, mouth: false }));
  });
  def('elephant', '大象', 'animal', '大象 象 小象 長毛象 小飛象 象寶寶', { w: 100, h: 82, sz: 6, live: 1, faces: 'right', head: [0.78, 0.2, 0.34], eyes: [0.85, 0.34, 0.08], mouth: [0.86, 0.6], hand: [0.88, 0.88], seat: [0.42, 0.2], seatH: 0.75, top: 0.2, topX: [0.2, 0.62] }, function (R, o) {
    var c = o.color || pk(R, [K.lgray, K.gray]), d = shade(c, 0.85);
    var b = botE(44, 38, 32, 23), s = [legU(b, 33, 44, 78, d), legU(b, 62, 73, 77, d), legU(b, 19, 30, 79, c), legU(b, 50, 61, 80, c), L([[13, 34], [7, 46], [6, 50]], 0.9), E(44, 38, 32, 23, c), C(78, 33, 17, c),
      P(band([[87, 42], [92, 55], [92, 66], [87, 72]], 10, 6), c), P(blob([[64, 22], [76, 20], [80, 34], [74, 50], [62, 46], [58, 34]]), d), P([[84, 47], [92, 56], [85, 53]], K.white)];
    return s.concat(eye1(85, 28, 1.6, o.mood));
  });
  def('giraffe', '長頸鹿', 'animal', '長頸鹿 小長頸鹿', { w: 80, h: 100, sz: 6, live: 1, faces: 'right', head: [0.8, 0.05, 0.3], eyes: [0.82, 0.11, 0.06], mouth: [0.95, 0.17], seat: [0.38, 0.5], top: 0.5 }, function (R, o) {
    var c = K.yellow, sp = K.lbrown;
    var b = botE(31, 60, 23, 11), s = [legU(b, 14, 19, 98, c), legU(b, 22, 27, 98, c), legU(b, 36, 41, 98, c), legU(b, 44, 49, 98, c), L([[9, 58], [4, 72]], 0.8), E(31, 60, 23, 11, c), P([[42, 54], [53, 56], [65, 15], [57, 12]], c),
      L([[59, 8], [58, 1.5]], 1.4), L([[65, 8], [66, 1.5]], 1.4), P(blob([[54, 10], [62, 5], [72, 8], [78, 15], [74, 20], [62, 18]]), c),
      P(blob([[18, 56], [24, 54], [26, 60], [20, 63]]), sp, NO), P(blob([[32, 58], [38, 55], [41, 61], [35, 65]]), sp, NO), P(blob([[54, 30], [58, 28], [59, 34], [55, 36]]), sp, NO)];
    return s.concat(eye1(66, 11, 1.4, o.mood));
  });
  def('lion', '獅子', 'animal', '獅子 獅 公獅 母獅 小獅子 獅王 雄獅', { w: 92, h: 100, sz: 4, live: 1, rf: 1, head: [0.5, 0.08, 0.6], eyes: [0.5, 0.38, 0.3], hand: [0.7, 0.92], mouth: [0.5, 0.5], hint: '舞獅 獅鷲' }, function (R, o) {
    var c = K.yellow, m = pk(R, [K.orange, K.lbrown, K.brown]);
    var s = [P(band([[64, 92], [78, 90], [84, 78]], 4, 3), c), C(85, 76, 4, m), E(46, 76, 22, 22, c), P(fluff(46, 38, 32, 31, 13, 0.14), m), C(30, 22, 5.5, c), C(62, 22, 5.5, c),
      C(46, 40, 20, c), E(46, 48, 8, 6, K.cream)];
    return s.concat(face(46, 38, 7.5, o.mood, { nose: 'dog', ny: 0.95, my: 1.45 }));
  });
  def('tiger', '老虎', 'animal', '老虎 虎 小老虎 白老虎 東北虎 虎姑婆 獵豹 花豹 雪豹 豹', { w: 90, h: 100, sz: 4, live: 1, rf: 1, head: [0.5, 0.19, 0.55], eyes: [0.5, 0.37, 0.3], hand: [0.7, 0.92], mouth: [0.5, 0.5], kv: { 白老虎: { color: K.white } } }, function (R, o) {
    var c = o.color || K.orange, B = K.black;
    var s = [P(band([[60, 92], [72, 88], [78, 76], [74, 66]], 6, 4.5), c), E(45, 76, 21, 22, c), P([[23, 28], [24, 10], [39, 20]], c), P([[51, 20], [66, 10], [67, 28]], c),
      E(45, 40, 24, 21, c), E(45, 48, 11, 7, K.white), L([[45, 20], [45, 27]], st(B, 1.2)),
      L([[21, 40], [28, 41]], st(B, 1.1)), L([[69, 40], [62, 41]], st(B, 1.1))];
    return s.concat(face(45, 37, 7.5, o.mood, { nose: 'cat', ny: 1.0, my: 1.4 }));
  });
  def('monkey', '猴子', 'animal', '猴子 猴 小猴子 猩猩 黑猩猩 大猩猩 獼猴 狒狒 金剛 孫悟空', { w: 92, h: 100, sz: 3, live: 1, rf: 1, head: [0.5, 0.16, 0.48], eyes: [0.5, 0.38, 0.3], hand: [0.68, 0.9], mouth: [0.5, 0.49] }, function (R, o) {
    var c = o.color || pk(R, [K.brown, K.lbrown]), f = K.tan;
    var s = [P(band([[60, 90], [76, 88], [84, 74], [78, 62], [70, 66]], 4.5, 4), c), E(46, 76, 20, 22, c), E(46, 80, 11, 12, f, NO), C(20, 38, 9, c), C(72, 38, 9, c), C(20, 38, 5, f, NO), C(72, 38, 5, f, NO),
      C(46, 38, 22, c), P(blob([[30, 34], [38, 27], [46, 31], [54, 27], [62, 34], [62, 46], [54, 56], [38, 56], [30, 46]]), f)];
    return s.concat(face(46, 38, 7, o.mood, { nose: 'dot', ny: 1.0, my: 1.55 }));
  });
  def('mouse', '老鼠', 'animal', '老鼠 鼠 小老鼠 倉鼠 天竺鼠 鼠鼠 小白鼠', { w: 84, h: 92, sz: 1, live: 1, rf: 1, head: [0.5, 0.29, 0.45], eyes: [0.5, 0.47, 0.3], hand: [0.66, 0.85], mouth: [0.5, 0.56], hint: '貓抓老鼠 老鼠大軍 土撥鼠 鼴鼠' }, function (R, o) {
    var c = o.color || pk(R, [K.lgray, K.gray, K.white, K.tan]);
    var s = [S([[56, 86], [70, 88], [78, 80], [74, 72]], st(K.pink, 1)), E(42, 70, 18, 19, c), C(20, 26, 14, c), C(64, 26, 14, c), C(20, 27, 8.5, K.lpink, NO), C(64, 27, 8.5, K.lpink, NO),
      E(42, 44, 19, 17, c), P(rr(39.4, 53.4, 44.6, 58.4, 0.8), K.white, 0.4), L([[18, 47], [28, 48]], 0.45), L([[66, 47], [56, 48]], 0.45)];
    return s.concat(face(42, 43, 6.5, o.mood, { nose: 'cat', ny: 0.75, my: 1.25 }));
  });

  // ═════════ 部件：更多動物 ═════════
  // 狐狸、狼：坐著的正面，尾巴翹在旁邊
  function canid(R, o, wolf) {
    var c = o.color || (wolf ? K.gray : K.orange), w = wolf ? K.silver : K.white, ie = wolf ? K.dgray : K.dbrown;
    var s = [P(blob(wolf ? [[52, 94], [68, 96], [80, 86], [82, 66], [74, 58], [70, 72], [60, 84]] : [[50, 94], [66, 97], [80, 86], [83, 64], [76, 50], [70, 62], [70, 78], [58, 86]]), c),
      P(blob(wolf ? [[82, 66], [80, 58], [74, 58], [76, 66]] : [[83, 62], [80, 50], [74, 52], [76, 62]]), w, NO), E(40, 76, 19, 22, c), P(blob([[40, 60], [50, 70], [46, 92], [34, 92], [30, 70]]), w, NO),
      P([[18, 32], [20, 6], [37, 20]], c), P([[22, 27], [23, 13], [32, 21]], ie, NO), P([[43, 20], [60, 6], [62, 32]], c), P([[48, 21], [57, 13], [58, 27]], ie, NO),
      P(blob(wolf ? [[14, 36], [22, 22], [40, 18], [58, 22], [66, 36], [60, 46], [52, 50], [40, 56], [28, 50], [20, 46]] : [[16, 34], [24, 22], [40, 18], [56, 22], [64, 34], [56, 48], [40, 56], [24, 48]]), c),
      P(blob([[26, 43], [40, 40], [54, 43], [48, 52], [40, 56], [32, 52]]), w, NO)];
    return s.concat(face(40, 37, 7.5, o.mood, { nose: 'dog', ny: 1.95, my: 2.25, eyeC: wolf && o.mood === 'angry' ? K.yellow : null }));
  }
  def('fox', '狐狸', 'animal', '狐狸 小狐狸 九尾狐 赤狐 北極狐 狐狸精 火狐狸', { w: 84, h: 100, sz: 3, live: 1, rf: 1, head: [0.48, 0.12, 0.6], eyes: [0.48, 0.37, 0.36], hand: [0.6, 0.92], mouth: [0.48, 0.54], kv: { 北極狐: { color: K.white } }, hint: '狐狸面具 狐獴' }, function (R, o) { return canid(R, o, false); });
  def('wolf', '狼', 'animal', '狼 大野狼 野狼 狼人 灰狼 狼群 狼外婆 大灰狼 小狼 孤狼', { w: 84, h: 100, sz: 3, live: 1, rf: 1, head: [0.48, 0.12, 0.62], eyes: [0.48, 0.37, 0.36], hand: [0.6, 0.92], mouth: [0.48, 0.54], kv: { 狼人: { mood: 'angry', color: K.brown }, 大野狼: { mood: 'angry' } } }, function (R, o) { return canid(R, o, true); });
  def('deer', '鹿', 'animal', '鹿 小鹿 梅花鹿 馴鹿 麋鹿 斑比 鹿角 羚羊 長毛象', { w: 96, h: 100, sz: 4, live: 1, faces: 'right', head: [0.8, 0.12, 0.2], eyes: [0.8, 0.24, 0.06], mouth: [0.94, 0.3], seat: [0.42, 0.38], top: 0.38,
    kv: { 馴鹿: { v: 1 }, 麋鹿: { v: 1 }, 梅花鹿: { spots: 1 }, 斑比: { spots: 1 } } }, function (R, o) {
    var c = o.color || K.lbrown, d = shade(c, 0.85), a = st(K.dbrown, 1.4);
    var b = botE(40, 50, 28, 14), s = [legU(b, 24, 29, 97, d), legU(b, 52, 57, 97, d), legU(b, 30, 35, 98, c), legU(b, 58, 63, 98, c), P([[16, 46], [8, 38], [18, 42]], c), E(40, 50, 28, 14, c),
      P([[56, 46], [64, 22], [74, 22], [70, 50]], c), L([[68, 14], [65, 7], [58, 1], [65, 7], [70, 2]], a), L([[74, 14], [77, 7], [84, 1], [77, 7], [73, 2]], a),
      P(leaf(64, 20, 54, 12, 7), c), P(blob([[62, 18], [72, 12], [84, 14], [94, 22], [90, 28], [76, 30], [64, 26]]), c)];
    if (o.spots) [[30, 44], [42, 42], [52, 46], [36, 52]].forEach(function (q) { s.push(D(q[0], q[1], 1.8, K.white)); });
    s.push(o.v ? C(93, 23, 2.6, K.red) : D(93, 23, 1.3));
    return s.concat(eye1(78, 19, 1.5, o.mood, 1));
  });
  def('squirrel', '松鼠', 'animal', '松鼠 小松鼠 花栗鼠 飛鼠', { w: 80, h: 100, sz: 1, live: 1, faces: 'right', head: [0.68, 0.28, 0.3], eyes: [0.74, 0.38, 0.06], hand: [0.8, 0.6], mouth: [0.82, 0.44], hint: '橡實 松果' }, function (R, o) {
    var c = o.color || K.orange, d = shade(c, 0.85);
    var s = [P(blob([[30, 90], [12, 84], [4, 60], [8, 30], [22, 12], [36, 16], [30, 30], [22, 46], [26, 66], [38, 80]]), d), E(46, 70, 16, 22, c), E(52, 74, 8, 14, K.cream, NO), E(48, 93, 9, 4, c),
      P([[48, 30], [49, 18], [57, 27]], c), C(55, 40, 13, c), E(60, 45, 2.5, 1.5, K.blush, NO), D(67, 41, 1.3), E(62, 61, 5, 6, K.brown), P(ell(62, 57, 6, 3, 180, 360, 6), K.dbrown)];
    return s.concat(eye1(60, 37, 1.8, o.mood, 1));
  });
  def('hedgehog', '刺蝟', 'animal', '刺蝟 小刺蝟 豪豬 刺蝟寶寶', { w: 100, h: 70, sz: 1, live: 1, faces: 'right', head: [0.78, 0.45, 0.2], eyes: [0.8, 0.63, 0.06], mouth: [0.92, 0.75] }, function (R, o) {
    var q = [];
    for (var i = 0; i <= 22; i++) { var a = (165 + i * 175 / 22) * Math.PI / 180, r = i % 2 ? 1 : 1.17; q.push([44 + Math.cos(a) * 36 * r, 46 + Math.sin(a) * 28 * r]); }
    return [E(36, 64, 6, 3.5, K.tan), E(62, 64, 6, 3.5, K.tan), P(q.concat([[76, 60], [20, 62]]), o.color || K.brown), P(blob([[68, 32], [82, 37], [96, 50], [90, 57], [76, 60], [66, 54]]), K.tan), D(96, 50, 1.7), E(84, 52, 2.6, 1.5, K.blush, NO)]
      .concat(eye1(80, 44, 1.6, o.mood, 1));
  });
  def('crocodile', '鱷魚', 'animal', '鱷魚 短吻鱷 大鱷魚 小鱷魚 科摩多龍', { w: 100, h: 44, sz: 4, live: 1, faces: 'right', head: [0.78, 0.3, 0.2], eyes: [0.65, 0.36, 0.05], mouth: [0.9, 0.62], top: 0.35, seat: [0.45, 0.4], hint: '蜥蜴 壁虎 變色龍 蠑螈' }, function (R, o) {
    var c = o.color || K.green, d = shade(c, 0.82);
    var s = [P(band([[3, 30], [16, 27], [30, 25]], 2.5, 11), c), legU(botE(46, 27, 22, 9.5), 28, 35, 42, d), legU(botE(46, 27, 22, 9.5), 56, 63, 42, d), E(46, 27, 22, 9.5, c), P(rp([[58, 18], [96, 22], [97, 30], [60, 33]], 3), c),
      P(zig(66, 27, 94, 26.5, 1.4, 10).concat([[94, 28.5], [66, 29]]), K.white, 0.4), L([[64, 28], [96, 27]], 0.6), C(65, 17, 4.2, c), D(95, 21.5, 0.9),
      A(36, 20, 3, 200, 340, st(d, 0.8)), A(46, 18.5, 3, 200, 340, st(d, 0.8)), A(56, 19.5, 3, 200, 340, st(d, 0.8))];
    return s.concat(eye1(65.5, 16, 1.4, o.mood));
  });
  def('dinosaur', '恐龍', 'animal', '恐龍 暴龍 霸王龍 三角龍 腕龍 劍龍 小恐龍 恐龍化石 長頸龍 迅猛龍 恐龍寶寶', { w: 100, h: 80, sz: 6, live: 1, faces: 'right', head: [0.88, 0.04, 0.14], eyes: [0.88, 0.12, 0.05], mouth: [0.94, 0.18], seat: [0.45, 0.4], top: 0.38,
    kv: { 暴龍: { v: 1 }, 霸王龍: { v: 1 }, 迅猛龍: { v: 1 } }, hint: '翼龍 恐龍蛋' }, function (R, o) {
    var c = o.color || pk(R, [K.green, K.lgreen, K.teal, K.orange]), d = shade(c, 0.82);
    if (o.v) return [P(band([[34, 60], [16, 66], [3, 76]], 14, 3), c), P(band([[46, 64], [46, 78]], 10, 9), d), P(band([[58, 62], [62, 78]], 10, 9), c), P(blob([[30, 56], [38, 34], [54, 24], [66, 30], [68, 50], [62, 68], [44, 70]]), c),
      P(blob([[56, 28], [58, 12], [70, 4], [90, 6], [98, 14], [96, 24], [80, 26], [68, 32]]), c), L(zig(76, 21, 96, 21, 1.2, 8), st(K.white, 0.9)), L([[74, 22], [97, 21]], 0.6),
      P(band([[64, 40], [72, 46], [74, 42]], 4, 3), d), E(52, 54, 9, 12, K.lyellow, NO), D(95, 10, 0.9)].concat(eye1(80, 11, 1.6, o.mood || 'angry'));
    var b = botL([[3, 51], [14, 55], [30, 57], [56, 57], [76, 49], [80, 29]]);
    return [legU(b, 30, 39, 78, d), legU(b, 56, 65, 78, d), legU(b, 22, 31, 79, c), legU(b, 64, 73, 79, c),
      P(blob([[3, 52], [20, 40], [40, 30], [58, 32], [70, 26], [76, 12], [86, 5], [97, 9], [93, 16], [82, 16], [80, 30], [76, 50], [56, 58], [30, 58], [14, 56]]), c),
      D(40, 40, 3.2, d), D(52, 38, 2.6, d), D(30, 45, 2.3, d), A(91, 11, 3, 40, 110, 0.6)].concat(eye1(88, 9, 1.4, o.mood, 1));
  });
  def('bat', '蝙蝠', 'animal', '蝙蝠 蝙蝠群 吸血蝙蝠 小蝙蝠', { w: 100, h: 60, sz: 1, live: 1, sky: 1, head: [0.5, 0.18, 0.18], eyes: [0.5, 0.33, 0.07], mouth: [0.5, 0.42] }, function (R, o) {
    var c = o.color || pk(R, [K.purple, K.dgray, K.black]);
    var wl = [[44, 24], [30, 14], [14, 12], [2, 22], [10, 28], [14, 36], [22, 32], [28, 40], [36, 34], [44, 38]];
    return [P(wl, c), P(wl.map(function (p) { return [100 - p[0], p[1]]; }), c), E(50, 33, 9, 13, c), P([[42, 17], [42, 5], [48, 13]], c), P([[58, 17], [58, 5], [52, 13]], c), C(50, 21, 9, c),
      P([[47, 26], [48.5, 26], [47.7, 28.5]], K.white, NO), P([[51.5, 26], [53, 26], [52.3, 28.5]], K.white, NO)].concat(face(50, 20, 3.5, o.mood, { eyeC: K.lyellow, mouth: false, er: 0.32 }));
  });
  def('jellyfish', '水母', 'animal', '水母 海月水母 僧帽水母 小水母', { w: 70, h: 100, sz: 1, live: 1, head: [0.5, 0.06, 0.8], eyes: [0.5, 0.28, 0.3], mouth: [0.5, 0.34] }, function (R, o) {
    var c = o.color || pk(R, [K.pink, K.lav, K.lblue]), q = ell(35, 34, 30, 28, 180, 360, 12);
    for (var k = 3; k >= 0; k--) q = q.concat(ell(12.5 + 15 * k, 34, 7.5, 3.2, 0, 180, 4).slice(1));
    var s = [[14, 37], [26, 38], [38, 38], [50, 38], [58, 37]].map(function (p, i) { var x = p[0]; return S([[x, p[1]], [x - 4, p[1] + 16], [x + 3, p[1] + 34], [x - 3, p[1] + 52 - i * 3]], st(shade(c, 0.8), 1.3)); });
    s.push(P(q, c), E(24, 18, 6, 3.5, shade(c, 1.35), NO));
    return s.concat(face(35, 28, 6, o.mood, { blush: 1 }));
  });
  def('dolphin', '海豚', 'animal', '海豚 小海豚 粉紅海豚 白海豚', { w: 100, h: 60, sz: 3, live: 1, faces: 'right', head: [0.82, 0.35, 0.18], eyes: [0.82, 0.48, 0.05], mouth: [0.92, 0.58], kv: { 粉紅海豚: { color: K.pink }, 白海豚: { color: K.lgray } } }, function (R, o) {
    var c = o.color || K.lblue, d = shade(c, 0.85);
    return [P([[12, 40], [2, 26], [6, 40], [2, 54], [12, 46]], c), P([[46, 23], [52, 5], [60, 22]], d), P(blob([[8, 42], [20, 32], [40, 23], [62, 20], [78, 23], [90, 30], [98, 34], [90, 37], [78, 37], [60, 41], [40, 45], [20, 47]]), c),
      P(blob([[40, 43], [60, 39], [78, 37], [90, 37], [76, 41], [56, 46]]), K.white, NO), P([[56, 40], [48, 54], [64, 42]], d), S([[86, 35], [91, 36.5], [96, 35.5]], 0.6)].concat(eye1(82, 29, 1.6, o.mood, 1));
  });
  def('shrimp', '蝦子', 'animal', '蝦子 蝦 龍蝦 小蝦 蝦仁 炸蝦 甜蝦 草蝦 大龍蝦 小龍蝦', { w: 90, h: 80, sz: 1, live: 1, faces: 'right', head: [0.82, 0.12, 0.2], eyes: [0.84, 0.2, 0.05], kv: { 龍蝦: { v: 1, color: K.red }, 大龍蝦: { v: 1, color: K.red }, 小龍蝦: { v: 1, color: K.red } }, hint: '天婦羅' }, function (R, o) {
    var c = o.color || K.lorange, d = shade(c, 0.82);
    var s = [S([[82, 14], [70, 4], [50, 2]], st(d, 0.8)), S([[84, 16], [76, 8], [64, 8]], st(d, 0.8)), L([[64, 50], [62, 60]], 0.7), L([[56, 56], [52, 64]], 0.7), L([[48, 60], [42, 68]], 0.7),
      P([[40, 66], [26, 60], [24, 74], [34, 78]], c), P(band([[78, 18], [82, 34], [76, 50], [62, 62], [44, 68]], 22, 9), c)];
    [[66, 30, 22], [68, 48, 18], [56, 58, 14]].forEach(function (q) { s.push(A(q[0] - 14, q[1] - 6, q[2], -30, 40, st(d, 0.7))); });
    if (o.v) s.push(P(blob([[70, 28], [86, 22], [90, 30], [84, 30], [86, 36], [74, 36]]), c), P(blob([[66, 36], [80, 40], [80, 48], [76, 44], [72, 50], [64, 44]]), c));
    return s.concat(eye1(84, 16, 1.6, o.mood));
  });
  def('hippo', '河馬', 'animal', '河馬 小河馬 河馬寶寶 犀牛', { w: 100, h: 70, sz: 5, live: 1, faces: 'right', head: [0.82, 0.22, 0.3], eyes: [0.76, 0.34, 0.06], mouth: [0.9, 0.6], top: 0.28, seat: [0.42, 0.3], kv: { 犀牛: { color: K.gray, v: 1 } } }, function (R, o) {
    var c = o.color || K.lav, d = shade(c, 0.85);
    var b = botE(42, 40, 34, 22), s = [legU(b, 18, 28, 68, d), legU(b, 56, 66, 68, d), legU(b, 26, 36, 69, c), legU(b, 46, 56, 69, c), E(42, 40, 34, 22, c), C(69, 17, 3.6, c), C(80, 16, 3.6, c),
      P(rr(64, 16, 98, 52, 12), c), D(91, 27, 1.3), D(96, 28, 1.1), L([[76, 43], [97, 42]], 0.6), Rt(88, 42, 92, 47, K.white, 0.4)];
    if (o.v) s.push(P([[86, 18], [92, 2], [95, 20]], K.white));
    return s.concat(eye1(76, 25, 1.7, o.mood), [E(80, 34, 3, 1.8, K.blush, NO)]);
  });
  def('kangaroo', '袋鼠', 'animal', '袋鼠 小袋鼠 袋鼠寶寶 袋鼠媽媽', { w: 70, h: 100, sz: 3, live: 1, faces: 'right', head: [0.68, 0.11, 0.35], eyes: [0.72, 0.2, 0.06], hand: [0.8, 0.46], mouth: [0.9, 0.26] }, function (R, o) {
    var c = o.color || K.lbrown, d = shade(c, 0.85);
    return [P(band([[26, 80], [12, 92], [2, 98]], 10, 4), c), P(leaf(40, 16, 36, 2, 7), c), P(leaf(46, 15, 48, 1, 7), c), P(blob([[24, 40], [38, 28], [48, 40], [50, 62], [46, 82], [30, 88], [20, 72], [18, 54]]), c),
      P([[30, 84], [56, 92], [58, 97], [26, 97]], d), P(blob([[34, 30], [36, 18], [46, 12], [58, 16], [66, 22], [60, 29], [46, 31]]), c), P(band([[46, 42], [54, 46], [57, 44]], 4, 3.5), d),
      P(ell(40, 64, 10, 8, 0, 180, 8), K.tan), C(40, 60, 5, c), D(38.5, 59, 0.7), D(41.5, 59, 0.7), D(65, 21, 1.1)].concat(eye1(52, 19, 1.5, o.mood, 1));
  });
  def('camel', '駱駝', 'animal', '駱駝 單峰駱駝 雙峰駱駝 小駱駝', { w: 100, h: 86, sz: 5, live: 1, faces: 'right', head: [0.84, 0.13, 0.2], eyes: [0.82, 0.2, 0.05], seat: [0.4, 0.2], seatH: 0.8, top: 0.24 }, function (R, o) {
    var c = o.color || K.tan, d = shade(c, 0.85);
    var b = botL([[12, 46], [20, 55], [40, 54], [60, 51], [64, 42]]);
    return [legU(b, 22, 27, 84, d), legU(b, 52, 57, 84, d), legU(b, 28, 33, 85, c), legU(b, 58, 63, 85, c), L([[13, 40], [9, 52]], 0.8),
      P(blob([[12, 44], [18, 30], [28, 18], [38, 28], [46, 18], [56, 28], [64, 38], [62, 52], [18, 56]]), c), P([[60, 40], [74, 22], [80, 25], [68, 48]], c),
      P(blob([[72, 16], [84, 12], [97, 16], [97, 23], [80, 26]]), c), P(leaf(76, 14, 72, 7, 4), c), D(96, 18, 0.9)].concat(eye1(83, 16, 1.4, o.mood));
  });
  def('peacock', '孔雀', 'animal', '孔雀 孔雀開屏 藍孔雀 白孔雀', { w: 100, h: 90, sz: 2, live: 1, head: [0.5, 0.29, 0.14], eyes: [0.5, 0.38, 0.07], kv: { 白孔雀: { color: K.white } } }, function (R, o) {
    var c = o.color || K.teal, b = o.color === K.white ? K.white : K.blue, s = [P(ell(50, 70, 48, 62, 180, 360, 16).concat([[98, 70], [2, 70]]), c)];
    for (var k = 0; k < 7; k++) { var a = (195 + k * 25) * Math.PI / 180; s.push(C(50 + Math.cos(a) * 38, 70 + Math.sin(a) * 50, 4.6, b, st(K.yellow, 1.2))); }
    return s.concat([P(blob([[50, 40], [58, 52], [58, 76], [50, 88], [42, 76], [42, 52]]), b), P([[47, 29], [44, 19], [48, 23], [50, 17], [52, 23], [56, 19], [53, 29]], b), C(50, 34, 7, b),
      P([[48.5, 37], [51.5, 37], [50, 40]], K.orange, 0.4)], face(50, 33.5, 2.8, o.mood, { mouth: false, er: 0.35 }));
  });
  def('parrot', '鸚鵡', 'animal', '鸚鵡 金剛鸚鵡 鸚哥 巨嘴鳥 學說話的鸚鵡', { w: 64, h: 100, sz: 1, live: 1, faces: 'right', head: [0.6, 0.11, 0.4], eyes: [0.69, 0.22, 0.06], mouth: [0.88, 0.26] }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.green, K.blue]), w2 = c === K.blue ? K.yellow : K.blue;
    return [P([[28, 72], [22, 97], [32, 97], [37, 74]], w2), Rt(2, 80, 62, 85, K.brown), P(blob([[30, 30], [44, 34], [50, 52], [44, 70], [32, 77], [22, 64], [22, 44]]), c), P(blob([[25, 44], [40, 46], [42, 66], [30, 71]]), w2),
      L([[32, 77], [30, 82]], st(K.dgray, 1)), L([[40, 75], [40, 82]], st(K.dgray, 1)), C(38, 24, 13, c), E(45, 23, 6, 5.5, K.white, NO), P(blob([[48, 18], [58, 20], [61, 29], [56, 34], [53, 28], [48, 28]]), K.dgray)]
      .concat(eye1(44, 22, 1.7, o.mood, 1));
  });
  def('eagle', '老鷹', 'animal', '老鷹 鷹 禿鷹 獵鷹 雄鷹 鷲 貓頭鷹寶寶', { w: 100, h: 64, sz: 2, live: 1, sky: 1, head: [0.5, 0.22, 0.16], eyes: [0.5, 0.33, 0.06], mouth: [0.53, 0.42] }, function (R, o) {
    var c = o.color || K.brown, wl = [[42, 30], [30, 20], [14, 16], [2, 20], [8, 26], [4, 30], [12, 32], [8, 36], [18, 36], [30, 38], [42, 41]];
    return [P(wl, c), P(wl.map(function (p) { return [100 - p[0], p[1]]; }), c), P([[44, 50], [56, 50], [61, 62], [39, 62]], c), E(50, 38, 10, 16, c), C(50, 22, 8, K.white), P([[50, 24], [57, 25.5], [52, 30]], K.yellow, 0.5)]
      .concat(face(49, 21, 3, o.mood, { mouth: false, er: 0.35 }));
  });
  def('caterpillar', '毛毛蟲', 'animal', '毛毛蟲 蠶寶寶 蟲 蟲子 小蟲 蚯蚓 青蟲 蠶', { w: 100, h: 50, sz: 1, live: 1, faces: 'right', head: [0.84, 0.1, 0.22], eyes: [0.84, 0.48, 0.12], mouth: [0.85, 0.58], kv: { 蠶寶寶: { color: K.white }, 蠶: { color: K.white }, 蚯蚓: { color: K.pink } } }, function (R, o) {
    var c = o.color || K.lgreen, d = shade(c, 0.88), s = [];
    [[12, 37], [26, 31], [40, 35], [54, 29], [68, 33]].forEach(function (p, i) { s.push(C(p[0], p[1], 9, i % 2 ? c : d)); });
    s.push(S([[80, 15], [76, 6], [72, 3]], 0.6), S([[88, 15], [90, 6], [95, 3]], 0.6), C(84, 25, 11, c));
    return s.concat(face(84, 24, 3.6, o.mood, { blush: 1 }));
  });
  def('dragonfly', '蜻蜓', 'animal', '蜻蜓 紅蜻蜓 豆娘 螢火蟲', { w: 100, h: 70, sz: 1, live: 1, sky: 1, head: [0.5, 0.06, 0.12], eyes: [0.5, 0.17, 0.08], kv: { 螢火蟲: { v: 1 } } }, function (R, o) {
    var c = o.color || pk(R, [K.teal, K.red, K.blue]);
    var s = [E(28, 24, 22, 5.5, K.sky, 0.5), E(72, 24, 22, 5.5, K.sky, 0.5), E(31, 34, 19, 5, K.sky, 0.5), E(69, 34, 19, 5, K.sky, 0.5), P(band([[50, 18], [50, 68]], 6, 2.6), c), C(50, 12, 6, c)];
    if (o.v) s.push(C(50, 60, 6, K.lyellow, st(K.gold, 0.8)), L([[40, 60], [36, 60]], st(K.gold, 0.8)), L([[60, 60], [64, 60]], st(K.gold, 0.8)));
    return s.concat(face(50, 11.5, 2.6, o.mood, { mouth: false, er: 0.4 }));
  });
  def('swan', '天鵝', 'animal', '天鵝 白天鵝 黑天鵝 天鵝湖 天鵝船', { w: 90, h: 80, sz: 2, live: 1, faces: 'right', head: [0.78, 0.06, 0.14], eyes: [0.82, 0.14, 0.04], kv: { 黑天鵝: { color: K.black } } }, function (R, o) {
    var c = o.color || K.white;
    return [S(wave(2, 88, 72, 1.2, 3), st(K.blue, 0.7)), P(blob([[6, 50], [16, 40], [40, 42], [60, 48], [66, 58], [52, 68], [24, 68], [10, 60]]), c), S([[22, 50], [36, 54], [50, 52]], 0.6), S([[26, 58], [40, 61], [54, 58]], 0.6),
      P(band([[58, 52], [66, 38], [62, 24], [66, 14], [72, 11]], 7, 5.5), c), C(73, 12, 5.5, c), P([[77, 9.5], [88, 13], [77, 16]], K.orange, 0.5), P([[76, 9], [79, 9], [79, 16], [76, 15]], K.black, NO)]
      .concat(eye1(73, 11, 1.1, o.mood, 0, c === K.black ? K.white : null));
  });
  def('seal', '海豹', 'animal', '海豹 海獅 小海豹 海象 海狗 海獺 水獺', { w: 100, h: 64, sz: 3, live: 1, faces: 'right', head: [0.82, 0.14, 0.22], eyes: [0.82, 0.28, 0.06], mouth: [0.94, 0.4], kv: { 海象: { v: 1, color: K.lbrown }, 海獺: { color: K.brown }, 水獺: { color: K.brown } } }, function (R, o) {
    var c = o.color || K.gray, d = shade(c, 0.85);
    var s = [P([[10, 54], [2, 46], [4, 58], [2, 62], [12, 58]], d), P(blob([[8, 55], [20, 47], [44, 45], [62, 31], [66, 17], [78, 10], [90, 13], [95, 23], [87, 30], [77, 46], [70, 58], [40, 61]]), c),
      P(leaf(62, 52, 76, 61, 7), d), D(94.5, 22, 1.5), L([[86, 25], [80, 24]], 0.4), L([[86, 27], [80, 28]], 0.4)];
    if (o.v) s.push(L([[90, 28], [90, 38]], st(K.white, 1.6)), L([[93, 28], [94, 37]], st(K.white, 1.6)));
    return s.concat(eye1(84, 18, 1.8, o.mood, 1));
  });
  def('starfish', '海星', 'animal', '海星 小海星 派大星 海膽', { w: 100, h: 96, sz: 1, live: 1, eyes: [0.5, 0.54, 0.2], mouth: [0.5, 0.62], kv: { 派大星: { color: K.pink } } }, function (R, o) {
    var c = o.color || pk(R, [K.orange, K.lorange, K.pink]), s = [P(rp(star(50, 52, 47, 22, 5), 6), c)];
    [[50, 22], [26, 46], [74, 46], [36, 74], [64, 74]].forEach(function (p) { s.push(D(p[0], p[1], 2, shade(c, 1.3))); });
    return s.concat(face(50, 52, 7, o.mood || 'happy', { blush: 1 }));
  });
  def('unicorn', '獨角獸', 'fantasy', '獨角獸 彩虹小馬 獨角馬 飛馬 天馬 彩虹獨角獸', { w: 100, h: 96, sz: 5, live: 1, faces: 'right', head: [0.84, 0.12, 0.18], eyes: [0.86, 0.22, 0.06], mouth: [0.95, 0.35], seat: [0.46, 0.4], seatH: 0.85, top: 0.4,
    kv: { 飛馬: { wings: 1 }, 天馬: { wings: 1 } } }, function (R, o) {
    var s = mv(equine(R, { color: o.color || K.white, mane: pk(R, [K.pink, K.lav, K.lblue]), mood: o.mood }, false), 0, 10);
    s.push(P([[80, 13], [87, 0], [84.5, 15]], K.yellow, 0.6), L([[82, 9], [85.5, 8]], 0.5));
    if (o.wings) s.push(P(blob([[40, 44], [30, 26], [40, 18], [48, 30], [56, 22], [58, 36], [52, 46]]), K.white));
    return s;
  });
  def('dragon', '龍', 'fantasy', '龍 飛龍 火龍 冰龍 惡龍 巨龍 小龍 龍寶寶 神龍 噴火龍 睡著的巨龍 青龍 西方龍 魔龍', { w: 100, h: 90, sz: 6, live: 1, faces: 'right', head: [0.72, 0.06, 0.4], eyes: [0.72, 0.25, 0.08], mouth: [0.9, 0.36], hand: [0.68, 0.64], seat: [0.42, 0.48], top: 0.42,
    kv: { 冰龍: { color: K.lblue }, 惡龍: { color: K.dred, mood: 'angry' }, 魔龍: { color: K.purple, mood: 'angry' }, 睡著的巨龍: { mood: 'sleep' }, 火龍: { color: K.red }, 噴火龍: { color: K.orange } }, hint: '龍蛋 龍騎士 屠龍勇者 龍的寶藏' }, function (R, o) {
    var c = o.color || pk(R, [K.green, K.teal, K.red, K.purple]), d = shade(c, 0.82), sp = K.lyellow;
    var s = [P([[38, 38], [20, 8], [27, 25], [8, 22], [24, 39], [12, 46], [36, 50]], d), P([[28, 60], [20, 52], [30, 51], [28, 43], [38, 44], [40, 35], [50, 38], [40, 48], [32, 56]], K.orange),
      P(band([[32, 80], [14, 84], [5, 74], [9, 63]], 9, 3), c), P([[9, 63], [3, 57], [14, 58]], c), P(blob([[30, 86], [26, 62], [34, 44], [50, 38], [62, 48], [64, 70], [58, 86]]), c),
      P(blob([[40, 84], [38, 64], [46, 50], [56, 56], [58, 74], [52, 86]]), sp, NO), E(36, 87, 8, 3.6, c), E(56, 87, 8, 3.6, c), P(band([[56, 56], [64, 62], [68, 58]], 4.5, 3.5), c),
      P([[58, 14], [54, 2], [63, 11]], sp), P([[66, 11], [67, 0], [72, 10]], sp), P(blob([[48, 30], [52, 16], [64, 10], [78, 14], [92, 22], [95, 31], [84, 36], [66, 38], [54, 38]]), c)];
    return s.concat(eye1(72, 22, 2.1, o.mood, 1));
  });

  // ═════════ 部件：人物 ═════════
  // 人物部件：戴帽子的話畫框往上長 HATH，錨點跟著算
  var PKEYS = ['hair', 'hairC', 'dress', 'beard', 'skin', 'top', 'bottom', 'sleeve', 'baby'];
  function human(id, zh, cat, kw, m, p) {
    var hh = p.hat ? (HATH[p.hat] || 0) : 0, H = 100 + hh;
    m.w = 60; m.h = H; m.sz = m.sz || 3; m.live = 1; m.person = 1;
    m.head = [0.5, (9 + hh) / H, 0.57]; m.eyes = [0.5, (29 + hh) / H, 0.4]; m.mouth = [0.5, (35 + hh) / H];
    m.hand = [53 / 60, (57 + hh) / H]; m.handUp = [52 / 60, (33 + hh) / H]; m.neck = 0.95;
    if (p.hat) m.hatY = 0.05;
    return def(id, zh, cat, kw, m, function (R, o) {
      var q = copy(p), ps = o.pose || p.arms || 'down';
      PKEYS.forEach(function (k) { if (o[k] != null) q[k] = o[k]; });
      q.arms = ARMS[ps] ? ps : 'down';
      if (ps === 'run') q.legs = 'run';
      if (p.hat) q.hat = HAT[p.hat](p.hatC);
      if (p.propFn) q.prop = p.propFn(R, o, q);
      if (p.underFn) q.under = p.underFn(R, o, q);
      var s = person(R, o, q);
      return hh ? mv(s, 0, hh) : s;
    });
  }
  human('person', '人', 'player', '人 男生 女生 男孩 女孩 小孩 小朋友 朋友 我 你 他 她 大人 媽媽 爸爸 爺爺 奶奶 阿嬤 阿公 哥哥 姊姊 姐姐 弟弟 妹妹 老人 路人 人類 少年 少女 同學 小男孩 小女孩 男人 女人 家人 主人 客人 老爺爺 老奶奶', {
    kv: { 女生: { hair: 'long', dress: 1 }, 女孩: { hair: 'twin', dress: 1 }, 小女孩: { hair: 'twin', dress: 1 }, 媽媽: { hair: 'long' }, 女人: { hair: 'long', dress: 1 }, 她: { hair: 'long' },
      爺爺: { hair: 'old', hairC: K.lgray, beard: K.white }, 老爺爺: { hair: 'old', hairC: K.lgray, beard: K.white }, 奶奶: { hair: 'bun', hairC: K.lgray }, 老奶奶: { hair: 'bun', hairC: K.lgray },
      阿嬤: { hair: 'bun', hairC: K.lgray }, 阿公: { hair: 'old', hairC: K.lgray }, 老人: { hair: 'old', hairC: K.lgray }, 姊姊: { hair: 'long', dress: 1 }, 姐姐: { hair: 'long', dress: 1 },
      妹妹: { hair: 'twin', dress: 1 }, 少女: { hair: 'long', dress: 1 }, 爸爸: { hair: 'short' }, 男生: { hair: 'short' }, 男孩: { hair: 'spiky' } } }, {});
  human('runner', '跑步的人', 'action', '跑者 跑步的人 馬拉松選手 慢跑者', { hint: '馬拉松' }, { arms: 'run', legs: 'run', top: K.orange, hair: 'short' });

  // ═════════ 部件：天空、自然 ═════════
  def('face', '表情', 'abstract', '表情 臉 笑臉 哭臉 鬼臉 表情符號 心情 情緒 圓臉 臉蛋', { w: 100, h: 100, sz: 3, live: 1, head: [0.5, 0.04, 0.62], eyes: [0.5, 0.44, 0.36], mouth: [0.5, 0.62] }, function (R, o) {
    return [C(50, 50, 46, o.color || K.yellow)].concat(face(50, 44, 18, o.mood || 'happy', { er: 0.24, lw: 1.1, blush: 1 }));
  });
  def('sun', '太陽', 'nature', '太陽 艷陽 夕陽 烈日 太陽公公 日頭', { w: 100, h: 100, sz: 4, sky: 1, head: [0.5, 0.2, 0.6], eyes: [0.5, 0.47, 0.19], mouth: [0.5, 0.57], kv: { 夕陽: { color: K.orange } } }, function (R, o) {
    var c = o.color || K.yellow;
    return [P(star(50, 50, 48, 34, 12, R() * 30), K.orange, 0.6), C(50, 50, 29, c)].concat(face(50, 47, 9.5, o.mood || pk(R, ['happy', '', 'cute']), { blush: 1 }));
  });
  def('moon', '月亮', 'nature', '月亮 彎月 滿月 新月 明月 月球 半月 月牙 月亮姐姐', { w: 80, h: 100, sz: 4, sky: 1, head: [0.25, 0.2, 0.4], kv: { 滿月: { v: 1 }, 月球: { v: 1 } } }, function (R, o) {
    if (o.v) return [C(40, 50, 38, o.color || K.lyellow), C(26, 36, 7, K.yellow, 0.5), C(52, 64, 9, K.yellow, 0.5), C(54, 32, 4.5, K.yellow, 0.5), C(24, 64, 3.5, K.yellow, 0.5)];
    var s = [P(crescent(44, 50, 42, 24, 50), o.color || K.lyellow)];
    if (o.mood === 'happy' || o.mood === 'cute') s.push(A(19, 46, 3.5, 205, 335, 0.7)); else s.push(A(19, 42, 3.5, 20, 160, 0.7));
    s.push(E(15, 53, 3, 1.8, K.blush, NO), A(23, 52, 2.6, 40, 140, 0.6));
    return s;
  });
  def('star', '星星', 'nature', '星星 小星星 星形 五角星 星光 幸運星 流星 許願星 一閃一閃', { w: 100, h: 96, sz: 2, sky: 1, eyes: [0.5, 0.55, 0.2], kv: { 流星: { v: 1 } } }, function (R, o) {
    var c = o.color || K.yellow;
    if (o.v) return [L([[50, 46], [6, 70]], st(K.lyellow, 2.2)), L([[46, 38], [2, 54]], st(K.lyellow, 1.4)), L([[54, 56], [16, 86]], st(K.lyellow, 1.4)), P(rp(star(68, 38, 30, 13, 5, -80), 2), c)];
    var s = [P(rp(star(50, 52, 47, 20, 5), 2.5), c)];
    if (o.mood || R() < 0.5) s = s.concat(face(50, 54, 8, o.mood || 'happy', { blush: 1 }));
    return s;
  });
  def('cloud', '雲', 'nature', '雲 雲朵 白雲 烏雲 雲彩 雲層 棉花雲 一朵雲', { w: 100, h: 64, sz: 4, sky: 1, top: 0.12, topX: [0.3, 0.7], eyes: [0.5, 0.56, 0.24], kv: { 烏雲: { color: K.gray, v: 1 } } }, function (R, o) {
    var c = o.color || K.white;
    if (o.v) return [P(cloud(50, 24, 98, 54), c), P(drop(30, 56, 4, 8), K.lblue, 0.45), P(drop(50, 58, 4, 8), K.lblue, 0.45), P(drop(70, 56, 4, 8), K.lblue, 0.45)];
    var s = [P(cloud(50, 32, 98, 74), c), A(30, 40, 8, 100, 170, st(K.lgray, 0.8)), A(72, 42, 7, 10, 80, st(K.lgray, 0.8))];
    if (o.mood || R() < 0.35) s = s.concat(face(50, 36, 7, o.mood || 'happy', { blush: 1 }));
    return s;
  });
  def('rainbow', '彩虹', 'nature', '彩虹 雙彩虹 七彩彩虹 彩虹橋', { w: 100, h: 58, sz: 5, sky: 1 }, function (R, o) {
    var s = [];
    [K.red, K.orange, K.yellow, K.green, K.blue, K.purple].forEach(function (c, i) { var r0 = 46 - i * 5, r1 = r0 - 5; s.push(P(ell(50, 52, r0, r0, 180, 360, 14).concat(ell(50, 52, r1, r1, 360, 180, 14)), c, 0.4)); });
    return s.concat([P(cloud(12, 50, 22, 13), K.white), P(cloud(88, 50, 22, 13), K.white)]);
  });
  def('tree', '樹', 'nature', '樹 大樹 樹木 小樹 樹葉 松樹 椰子樹 果樹 蘋果樹 老樹 樹枝 神木 櫻花樹 聖誕樹 榕樹 一棵樹 爬樹', { w: 80, h: 100, sz: 5, under: [0.55, 0.42, 1, 1], uf: 1, top: 0.06, topX: [0.4, 0.6],
    kv: { 松樹: { v: 1 }, 聖誕樹: { v: 1, xmas: 1 }, 椰子樹: { v: 2 }, 蘋果樹: { fruit: K.red }, 果樹: { fruit: K.orange }, 櫻花樹: { color: K.lpink } }, hint: '樹屋 森林' }, function (R, o) {
    var g = o.color || pk(R, [K.green, K.dgreen, K.lgreen]), s;
    if (o.v === 1) {
      s = [Rt(35, 82, 45, 98, K.brown), P([[40, 3], [62, 32], [52, 32], [70, 56], [57, 56], [76, 82], [4, 82], [23, 56], [10, 56], [28, 32], [18, 32]], K.dgreen)];
      s.push(L([[38, 10], [27, 27]], st(K.green, 1.4)), L([[34, 37], [20, 52]], st(K.green, 1.4)));
      if (o.xmas) s.push(P(rp(star(40, 7, 7, 3, 5), 0.6), K.yellow), D(30, 44, 2.5, K.red), D(52, 62, 2.5, K.blue), D(28, 70, 2.5, K.yellow), D(46, 30, 2.2, K.pink));
      return s;
    }
    if (o.v === 2) {
      s = [P(band([[38, 98], [36, 74], [40, 46], [46, 26]], 8, 5.5), K.lbrown)];
      [[4, 30], [14, 14], [46, 4], [76, 16], [78, 36]].forEach(function (q) { s.push(P(leaf(46, 24, q[0], q[1], 11), K.green)); });
      return s.concat([C(42, 30, 4, K.brown), C(50, 31, 4, K.brown)]);
    }
    s = [P([[33, 98], [35, 70], [36, 64], [44, 64], [45, 70], [47, 98]], K.brown), P(fluff(40, 36, 38, 33, 9, 0.12), g), L([[40, 68], [40, 76]], st(K.dbrown, 0.6))];
    if (o.fruit) [[24, 30], [52, 22], [58, 46], [30, 52], [42, 38]].forEach(function (q) { s.push(C(q[0], q[1], 3.5, o.fruit, 0.5)); });
    else s.push(A(24, 30, 6, 200, 290, st(shade(g, 0.75), 0.8)), A(52, 44, 6, 200, 290, st(shade(g, 0.75), 0.8)), A(46, 22, 5, 200, 290, st(shade(g, 0.75), 0.8)));
    return s;
  });
  def('flower', '花', 'nature', '花 花朵 小花 一朵花 鮮花 玫瑰 玫瑰花 向日葵 鬱金香 櫻花 菊花 蓮花 雛菊 太陽花 野花 花兒 薰衣草', { w: 60, h: 100, sz: 2, eyes: [0.5, 0.28, 0.25],
    kv: { 向日葵: { v: 1 }, 太陽花: { v: 1 }, 鬱金香: { v: 2 }, 玫瑰: { v: 3, color: K.red }, 玫瑰花: { v: 3, color: K.red }, 櫻花: { color: K.lpink }, 薰衣草: { color: K.purple }, 蓮花: { color: K.pink } }, hint: '花園 花瓶 花束 開花 種花' }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.pink, K.yellow, K.purple, K.orange, K.lblue]);
    var s = [S([[30, 98], [31, 72], [29, 46]], st(K.dgreen, 1.6)), P(leaf(31, 82, 52, 68, 10), K.green), P(leaf(30, 74, 8, 62, 9), K.green)];
    if (o.v === 1) s.push(P(petals(30, 28, 27, 14, 0.25), K.yellow), C(30, 28, 11, K.brown), D(27, 25, 1.2, K.dbrown), D(33, 30, 1.2, K.dbrown));
    else if (o.v === 2) s.push(P(rp([[13, 12], [21, 22], [30, 8], [39, 22], [47, 12], [46, 34], [38, 46], [22, 46], [14, 34]], 2), c));
    else if (o.v === 3) s.push(P(fluff(30, 30, 19, 18, 7, 0.1), c), S(spiral(30, 29, 11, 1.6, 16), st(shade(c, 0.7), 0.7)), P(leaf(26, 44, 12, 52, 6), K.green));
    else s.push(P(petals(30, 28, 25, 5, 0.42), c), C(30, 28, 8, K.yellow));
    return s;
  });
  def('mountain', '山', 'nature', '山 高山 大山 山峰 雪山 富士山 玉山 群山 山脈 登山 山頂 山坡', { w: 100, h: 64, sz: 7, place: 1, top: 0.08, topX: [0.3, 0.38], hint: '爬山' }, function (R, o) {
    var c = o.color || pk(R, [K.green, K.teal, K.lbrown, K.gray]);
    return [P([[42, 64], [72, 14], [99, 64]], shade(c, 0.85)), P([[64, 28], [72, 14], [80, 28], [76, 31], [72, 27], [68, 31]], K.white, 0.5),
      P([[1, 64], [34, 5], [68, 64]], c), P([[24, 23], [34, 5], [44, 23], [39, 27], [34, 22], [29, 27]], K.white, 0.5)];
  });

  // ═════════ 部件：日常物品 ═════════
  def('umbrella', '雨傘', 'daily', '雨傘 傘 陽傘 撐傘 打傘 洋傘 小雨傘 一把傘', { w: 90, h: 100, sz: 2, hold: 'over', grip: [0.6, 0.97], kv: { 撐傘: { by: 'hold' }, 打傘: { by: 'hold' } }, hint: '忘記帶傘' }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.yellow, K.purple, K.pink, K.teal]), q = ell(45, 41, 43, 36, 180, 360, 14);
    for (var k = 3; k >= 0; k--) q = q.concat(ell(12.75 + 21.5 * k, 41, 10.75, 5, 0, -180, 5).slice(1));
    return [L([[45, 1], [45, 6]], 1.2), P(q, c), S([[45, 6], [33, 20], [23.5, 37]], st(shade(c, 0.75), 0.6)), S([[45, 6], [57, 20], [66.5, 37]], st(shade(c, 0.75), 0.6)),
      S([[45, 40], [45, 86], [46.5, 93], [52, 96], [56, 91]], st(K.dbrown, 1.6))];
  });
  def('hat', '帽子', 'daily', '帽子 帽 小帽子 毛帽 草帽 禮帽 魔術帽 高帽 紳士帽 棒球帽 鴨舌帽 漁夫帽 遮陽帽 生日帽 派對帽 戴帽子', { w: 100, h: 64, sz: 1, wear: 'head', ww: 1.25, fy: 0.82,
    kv: { 草帽: { v: 'straw' }, 遮陽帽: { v: 'straw' }, 禮帽: { v: 'top' }, 魔術帽: { v: 'top' }, 高帽: { v: 'top' }, 紳士帽: { v: 'top' }, 棒球帽: { v: 'cap' }, 鴨舌帽: { v: 'cap' }, 毛帽: { v: 'beanie' }, 生日帽: { v: 'party' }, 派對帽: { v: 'party' }, 戴帽子: { by: 'wear' } } }, function (R, o) {
    var v = o.v || pk(R, ['', 'top', 'cap', 'beanie', 'straw']), c = o.color || pk(R, [K.red, K.blue, K.brown, K.purple, K.green]);
    if (v === 'top') return [P(rr(28, 2, 72, 50, 2), K.black), Rt(28, 38, 72, 46, K.red), E(50, 51, 46, 8, K.black)];
    if (v === 'straw') return [E(50, 50, 48, 11, K.tan), P(ell(50, 46, 26, 34, 180, 360, 10), K.tan), Rt(24, 38, 76, 46, K.red)];
    if (v === 'cap') return [P(blob([[48, 46], [88, 47], [96, 56], [52, 56]]), shade(c, 0.85)), P(ell(46, 52, 34, 40, 180, 360, 10), c), D(46, 13, 3, shade(c, 0.8))];
    if (v === 'beanie') return [P(ell(50, 54, 36, 38, 180, 360, 10), c), P(rr(12, 44, 88, 60, 4), shade(c, 0.85)), C(50, 12, 8, K.white)];
    if (v === 'party') return [P([[22, 60], [50, 6], [78, 60]], c), D(42, 40, 3, K.yellow), D(56, 28, 2.6, K.white), D(58, 50, 3, K.white), C(50, 7, 5.5, K.yellow)];
    return [P(rp([[24, 50], [27, 14], [50, 6], [73, 14], [76, 50]], 6), c), Rt(25, 38, 75, 47, K.black), E(50, 51, 48, 9, c)];
  });
  def('glasses', '眼鏡', 'daily', '眼鏡 墨鏡 太陽眼鏡 老花眼鏡 戴眼鏡 近視眼鏡 圓眼鏡', { w: 100, h: 36, sz: 1, wear: 'face', ww: 1.05, kv: { 墨鏡: { v: 1 }, 太陽眼鏡: { v: 1 }, 戴眼鏡: { by: 'wear' } } }, function (R, o) {
    var f = o.v ? K.black : null, c = o.v ? INK : (o.color || pk(R, [INK, K.red, K.brown, K.blue]));
    return [L([[11, 14], [2, 10]], st(c, 1.2)), L([[89, 14], [98, 10]], st(c, 1.2)), C(26, 18, 14, f, st(c, 1.4)), C(74, 18, 14, f, st(c, 1.4)), A(50, 21, 8, 205, 335, st(c, 1.4))];
  });
  def('crown', '皇冠', 'fantasy', '皇冠 王冠 后冠 戴皇冠 寶冠', { w: 100, h: 64, sz: 1, wear: 'head', ww: 0.9, fy: 0.92, kv: { 戴皇冠: { by: 'wear' } } }, function (R, o) {
    return [P([[10, 60], [7, 18], [30, 36], [50, 9], [70, 36], [93, 18], [90, 60]], o.color || K.yellow), C(7, 15, 4, K.yellow), C(50, 6, 4, K.yellow), C(93, 15, 4, K.yellow),
      D(50, 46, 4.5, K.red), D(27, 48, 3.2, K.blue), D(73, 48, 3.2, K.green)];
  });
  def('book', '書', 'school', '書 書本 一本書 故事書 繪本 課本 字典 看書 讀書 小說 日記 魔法書 漫畫 漫畫書 筆記本 百科全書', { w: 100, h: 70, sz: 1, hold: 1,
    kv: { 魔法書: { color: K.purple, v: 1 }, 看書: { by: 'hold' }, 讀書: { by: 'hold' } }, hint: '圖書館 書店 書櫃 情書 唸書' }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.green, K.orange, K.purple]);
    var s = [P(rr(3, 12, 97, 68, 3), c), P([[50, 16], [28, 7], [7, 11], [7, 62], [28, 58], [50, 65]], K.white), P([[50, 16], [72, 7], [93, 11], [93, 62], [72, 58], [50, 65]], K.white)];
    [24, 34, 44].forEach(function (y) { s.push(L([[14, y - 4], [42, y]], st(K.lgray, 0.8)), L([[58, y], [86, y - 4]], st(K.lgray, 0.8))); });
    if (o.v) s.push(sparkle(50, 6, 6), sparkle(86, 4, 3.5));
    return s;
  });
  def('table', '桌子', 'daily', '桌子 桌 餐桌 書桌 茶几 木桌 長桌', { w: 100, h: 64, sz: 4, top: 0.22, topX: [0.2, 0.8], under: [0.17, 0.4, 0.83, 0.97] }, function (R, o) {
    var c = o.color || pk(R, [K.brown, K.lbrown, K.tan]), d = shade(c, 0.8);
    return [Rt(20, 22, 25, 54, d), Rt(75, 22, 80, 54, d), Rt(8, 21, 14, 62, c), Rt(86, 21, 92, 62, c), P(rr(2, 14, 98, 23, 2), c)];
  });
  def('chair', '椅子', 'daily', '椅子 椅 板凳 凳子 搖椅 木椅 小椅子', { w: 64, h: 100, sz: 3, top: 0.52, topX: [0.2, 0.8] }, function (R, o) {
    var c = o.color || pk(R, [K.brown, K.lbrown, K.red, K.blue]), d = shade(c, 0.8);
    return [Rt(12, 6, 17, 56, d), Rt(47, 6, 52, 56, d), P(rr(8, 4, 56, 18, 3), c), Rt(17, 24, 47, 29, d), Rt(9, 60, 14, 98, c), Rt(50, 60, 55, 98, c), P([[3, 52], [61, 52], [57, 62], [7, 62]], c)];
  });
  def('box', '箱子', 'daily', '箱子 紙箱 盒子 紙盒 箱 盒 紙箱子 大箱子 包裹', { w: 100, h: 84, sz: 3, inside: [0.14, 0.36, 0.86, 0.72, 'peek'], top: 0.34, topX: [0.25, 0.75] }, function (R, o) {
    var c = o.color || K.tan, d = shade(c, 0.78);
    return back([P([[10, 31], [90, 31], [83, 18], [17, 18]], d), P([[17, 18], [83, 18], [76, 4], [24, 4]], c)]).concat([
      P([[10, 31], [17, 18], [6, 8], [1, 22]], shade(c, 0.9)), P([[90, 31], [83, 18], [94, 8], [99, 22]], shade(c, 0.9)), P(rr(10, 30, 90, 82, 1.5), c), L([[50, 30], [50, 46]], st(K.brown, 1.4)), L([[22, 70], [34, 70]], st(d, 0.8))]);
  });
  def('bed', '床', 'daily', '床 床鋪 被窩 雙人床 嬰兒床 上下舖 彈簧床 單人床 床上', { w: 100, h: 64, sz: 4, inside: [0.16, 0.5, 0.46, 0.66, 'peek'], top: 0.47, topX: [0.35, 0.7], hint: '起床 鋪床' }, function (R, o) {
    var c = o.color || pk(R, [K.lblue, K.pink, K.yellow, K.mint, K.lav]), wd = K.lbrown;
    return back([Rt(2, 10, 12, 62, wd), Rt(8, 34, 94, 48, K.white), E(24, 31, 12, 6.5, K.white)]).concat([P(rr(32, 30, 94, 52, 3), c), L([[40, 40], [86, 40]], st(shade(c, 0.85), 0.8)), Rt(90, 26, 98, 62, wd)]);
  });
  def('cup', '杯子', 'daily', '杯子 杯 馬克杯 茶杯 咖啡杯 水杯 咖啡 熱可可 紅茶 綠茶 熱茶 喝咖啡 喝茶 喝水 一杯水', { w: 80, h: 80, sz: 1, hold: 1, inside: [0.16, 0.28, 0.74, 0.62, 'peek'],
    kv: { 咖啡: { tea: K.brown }, 咖啡杯: { tea: K.brown }, 喝咖啡: { tea: K.brown, by: 'eat' }, 熱可可: { tea: K.dbrown }, 紅茶: { tea: K.orange }, 綠茶: { tea: K.lgreen }, 喝茶: { tea: K.orange, by: 'eat' }, 喝水: { tea: K.sky, by: 'eat' }, 一杯水: { tea: K.sky } } }, function (R, o) {
    var c = o.color || pk(R, [K.white, K.lblue, K.pink, K.yellow, K.mint]), t = o.tea || pk(R, [K.brown, K.orange, K.sky]);
    return back([S([[28, 14], [24, 8], [30, 3]], st(K.lgray, 0.8)), S([[44, 14], [40, 8], [46, 2]], st(K.lgray, 0.8)), E(36, 22, 26, 6, K.white), E(36, 23, 22, 4.2, t, NO)]).concat([
      P(band([[60, 32], [74, 34], [74, 52], [60, 56]], 6, 6), c), P(ell(36, 22, 26, 6, 0, 180, 8).concat([[14, 76], [58, 76]]), c)]);
  });
  def('mystery', '神秘箱', 'abstract', '神秘 秘密 謎 未知 神秘箱 盲盒 驚喜盒 謎題 未解之謎', { w: 100, h: 90, sz: 3 }, function (R, o) {
    var c = o.color || pk(R, [K.purple, K.blue, K.teal, K.rose]), s = [];
    for (var k = 0; k < 5; k++) { var a = (-160 + k * 35) * Math.PI / 180; s.push(L([[50 + Math.cos(a) * 34, 46 + Math.sin(a) * 30], [50 + Math.cos(a) * 46, 46 + Math.sin(a) * 40]], st(K.gold, 1))); }
    return s.concat([Rt(24, 44, 76, 88, c), Rt(20, 36, 80, 46, shade(c, 0.85)), Rt(46, 36, 54, 88, K.yellow), P(blob([[50, 36], [38, 24], [34, 32], [44, 36]]), K.yellow), P(blob([[50, 36], [62, 24], [66, 32], [56, 36]]), K.yellow),
      sparkle(14, 66, 6), sparkle(86, 70, 5), sparkle(88, 30, 4)]);
  });

  // ═════════ 部件：地方、交通 ═════════
  def('house', '房子', 'place', '房子 房屋 小屋 屋子 木屋 我家 回家 老家 家裡 別墅 民宿 小房子 平房', { w: 100, h: 90, sz: 6, place: 1, top: 0.07, topX: [0.47, 0.53], hint: '搬家 鬼屋 樹屋' }, function (R, o) {
    var wc = o.color || pk(R, [K.cream, K.lyellow, K.lpink, K.white, K.mint]), rc = pk(R, [K.red, K.dred, K.brown, K.blue]);
    return [Rt(66, 10, 76, 30, K.brown), P([[3, 42], [50, 6], [97, 42]], rc), Rt(12, 40, 88, 88, wc), Rt(42, 58, 58, 88, K.brown), D(54, 74, 1.2, K.gold),
      Rt(18, 50, 34, 64, K.sky), L([[26, 50], [26, 64]], 0.5), L([[18, 57], [34, 57]], 0.5), Rt(66, 50, 82, 64, K.sky), L([[74, 50], [74, 64]], 0.5), L([[66, 57], [82, 57]], 0.5)];
  });
  def('castle', '城堡', 'place', '城堡 王宮 宮殿 皇宮 古堡 魔王城 沙堡 城牆 魔法城堡', { w: 100, h: 90, sz: 7, place: 1, top: 0.38, topX: [0.4, 0.6], kv: { 魔王城: { color: K.dgray }, 古堡: { color: K.gray }, 沙堡: { color: K.tan } } }, function (R, o) {
    var c = o.color || pk(R, [K.lgray, K.cream, K.lpink, K.lav]), r = pk(R, [K.red, K.blue, K.purple]);
    var s = [L([[15, 8], [15, 1]], 0.6), P([[15, 1], [24, 3.5], [15, 6]], K.yellow, 0.4), L([[85, 8], [85, 1]], 0.6), P([[85, 1], [94, 3.5], [85, 6]], K.yellow, 0.4),
      P([[22, 88], [22, 40], [30, 40], [30, 34], [38, 34], [38, 40], [46, 40], [46, 34], [54, 34], [54, 40], [62, 40], [62, 34], [70, 34], [70, 40], [78, 40], [78, 88]], c),
      Rt(5, 30, 25, 88, c), Rt(75, 30, 95, 88, c), P([[2, 32], [15, 7], [28, 32]], r), P([[72, 32], [85, 7], [98, 32]], r),
      P(ell(50, 70, 9, 10, 180, 360, 8).concat([[59, 88], [41, 88]]), K.brown), P(ell(15, 50, 3.5, 4, 180, 360, 5).concat([[18.5, 58], [11.5, 58]]), K.navy), P(ell(85, 50, 3.5, 4, 180, 360, 5).concat([[88.5, 58], [81.5, 58]]), K.navy)];
    return s;
  });
  def('car', '汽車', 'transport', '汽車 車子 轎車 小汽車 計程車 跑車 賽車 警車 小車 老爺車 玩具車 開車 坐車 拋錨 倒車入庫 違規停車 司機 計程車司機 賽車手 自駕車 電動車 飛天車 吉普車 敞篷車 古董車 痛車 塞車 汽車導航 遙控車 兜風', { w: 100, h: 60, sz: 4, faces: 'right', seat: [0.6, 0.5], seatH: 0.45, seatIn: 1, top: 0.14, topX: [0.35, 0.65],
    kv: { 計程車: { color: K.yellow }, 警車: { color: K.white, siren: 1 }, 跑車: { color: K.red }, 賽車: { color: K.red }, 開車: { by: 'ride' }, 坐車: { by: 'ride' } }, hint: '塞車 停車場 洗車' }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.yellow, K.green, K.orange, K.teal]);
    var s = back([P(rp([[22, 31], [31, 9], [67, 9], [80, 31]], 3), K.sky, 0.6)]);
    s.push(L([[22, 31], [31, 9], [67, 9], [80, 31]], st(shade(c, 0.85), 2.4)), P(rp([[3, 30], [96, 31], [97, 47], [3, 47]], 5), c), L([[50, 33], [50, 45]], 0.5), L([[56, 37], [62, 37]], 0.7),
      E(93, 36, 2.5, 2, K.lyellow), C(24, 48, 9.5, K.dgray), C(24, 48, 4, K.lgray), C(76, 48, 9.5, K.dgray), C(76, 48, 4, K.lgray));
    if (o.siren) s.push(P(rr(44, 2, 56, 9, 2), K.red));
    return s;
  });
  def('bicycle', '腳踏車', 'transport', '腳踏車 單車 自行車 鐵馬 騎腳踏車 騎車 三輪車 小單車', { w: 100, h: 64, sz: 4, faces: 'right', seat: [0.35, 0.27], seatH: 0.75, kv: { 騎腳踏車: { by: 'ride' }, 騎車: { by: 'ride' } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.teal, K.orange, K.green]), f = st(c, 1.8);
    return [C(20, 46, 16, null, 1.6), D(20, 46, 2.2), C(80, 46, 16, null, 1.6), D(80, 46, 2.2), L([[20, 46], [44, 46], [62, 22], [32, 22], [20, 46]], f), L([[44, 46], [32, 22]], f), L([[30, 16], [32, 22]], f),
      L([[80, 46], [70, 12]], f), L([[64, 10], [74, 12]], st(INK, 1.8)), P(rr(24, 13, 40, 18, 2.5), K.black), C(44, 46, 3.5, K.lgray)];
  });
  def('boat', '船', 'transport', '船 小船 帆船 輪船 遊艇 獨木舟 划船 搭船 坐船 海盜船 紙船 漁船 木船 郵輪 渡輪 橡皮艇 竹筏 天鵝船 龍舟 划龍舟 遊船 救生艇 諾亞方舟', { w: 100, h: 70, sz: 5, faces: 'right', seat: [0.3, 0.64], seatH: 0.62, seatIn: 1, top: 0.6, topX: [0.15, 0.45],
    kv: { 划船: { by: 'ride', v: 2 }, 搭船: { by: 'ride' }, 坐船: { by: 'ride' }, 海盜船: { sail: K.black }, 紙船: { v: 1 }, 獨木舟: { v: 2 } }, hint: '船長 開船' }, function (R, o) {
    var c = o.color || pk(R, [K.brown, K.red, K.blue, K.white]);
    if (o.v === 1) return [P([[8, 44], [92, 44], [74, 66], [26, 66]], K.white), P([[30, 44], [50, 8], [70, 44]], K.white), L([[50, 8], [50, 44]], 0.6)];
    var s = o.v === 2 ? [] : back([L([[50, 6], [50, 46]], 1.4), P([[53, 8], [53, 42], [86, 42]], o.sail || K.white), P([[47, 14], [47, 42], [24, 42]], o.sail || K.white), P([[50, 2], [60, 4], [50, 7]], K.red, 0.4)]);
    s = s.concat([P([[3, 44], [97, 44], [84, 66], [16, 66]], c), L([[10, 52], [90, 52]], st(shade(c, 0.8), 1))]);
    if (o.v === 2) s.push(L([[54, 22], [70, 52]], st(K.tan, 1.6)), P(rot(ell(73, 58, 4, 8, 0, 360, 12), 73, 58, -28), K.tan));
    return s;
  });
  def('airplane', '飛機', 'transport', '飛機 客機 噴射機 戰鬥機 紙飛機 坐飛機 搭飛機 小飛機 飛機場 飛行員 機長 遙控飛機 無人機', { w: 100, h: 56, sz: 5, faces: 'right', sky: 1, kv: { 紙飛機: { v: 1 } }, hint: '機場' }, function (R, o) {
    var c = o.color || pk(R, [K.white, K.lblue, K.red, K.yellow]);
    if (o.v) return [P([[4, 30], [96, 14], [36, 36]], K.white), P([[36, 36], [96, 14], [44, 50]], K.silver), L([[36, 36], [96, 14]], 0.5)];
    return [P([[44, 22], [56, 22], [50, 3], [40, 3]], shade(c, 0.85)), P([[9, 26], [4, 6], [16, 6], [26, 22]], K.red), P(blob([[6, 27], [20, 20], [78, 20], [96, 27], [80, 35], [20, 35]]), c),
      P([[40, 31], [58, 31], [44, 54], [32, 54]], shade(c, 0.85)), P(blob([[84, 23], [92, 25], [92, 28], [84, 27]]), K.sky, 0.5), C(36, 27, 2.2, K.sky, 0.45), C(48, 27, 2.2, K.sky, 0.45), C(60, 27, 2.2, K.sky, 0.45), C(72, 27, 2.2, K.sky, 0.45)];
  });
  def('rocket', '火箭', 'scifi', '火箭 太空船 發射 火箭升空 宇宙飛船 太空梭 火箭發射 星際旅行 太空站 時空旅行 太空艙 太空電梯 發射台 噴射背包', { w: 60, h: 100, sz: 5, hint: '太空人' }, function (R, o) {
    var c = o.color || pk(R, [K.white, K.silver, K.lblue]);
    return [P([[22, 78], [38, 78], [36, 88], [30, 99], [24, 88]], K.orange, 0.6), P([[25, 78], [35, 78], [30, 92]], K.yellow, NO), P([[16, 50], [3, 76], [5, 86], [18, 76]], K.red), P([[44, 50], [57, 76], [55, 86], [42, 76]], K.red),
      P(blob([[30, 2], [42, 18], [46, 46], [44, 78], [16, 78], [14, 46], [18, 18]]), c), P(ell(30, 22, 12.5, 20, 200, 340, 8).concat([[30, 2]]), K.red, NO), C(30, 40, 8, K.sky, 1), Rt(26, 76, 34, 80, K.gray)];
  });

  // ═════════ 部件：食物 ═════════
  def('apple', '蘋果', 'food', '蘋果 青蘋果 紅蘋果 毒蘋果 一顆蘋果 吃蘋果 大蘋果', { w: 80, h: 90, sz: 1, hold: 1, eyes: [0.5, 0.54, 0.4], kv: { 青蘋果: { color: K.lgreen }, 毒蘋果: { color: K.purple, v: 1 }, 吃蘋果: { by: 'eat' } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.red, K.lgreen]);
    var s = [S([[40, 22], [41, 12], [45, 4]], st(K.dbrown, 1.6)), P(leaf(43, 14, 64, 6, 9), K.green), P(blob([[40, 22], [52, 14], [68, 18], [76, 38], [70, 68], [56, 84], [40, 80], [24, 84], [10, 68], [4, 38], [12, 18], [28, 14]]), c),
      E(22, 38, 4, 7, shade(c, 1.4), NO)];
    if (o.v) s.push(P(drop(58, 58, 6, 11), K.green, 0.4));
    return s;
  });
  def('cake', '蛋糕', 'food', '蛋糕 生日蛋糕 草莓蛋糕 巧克力蛋糕 杯子蛋糕 婚禮蛋糕 慶生 生日快樂 生日 切蛋糕 鮮奶油蛋糕 起司蛋糕 小蛋糕 吃蛋糕', { w: 90, h: 96, sz: 2, hold: 1, top: 0.3, topX: [0.3, 0.7], eyes: [0.5, 0.68, 0.36],
    kv: { 巧克力蛋糕: { color: K.brown }, 杯子蛋糕: { v: 1 }, 吃蛋糕: { by: 'eat' } }, hint: '派對' }, function (R, o) {
    var c = o.color || pk(R, [K.lpink, K.cream, K.tan]), f = c === K.brown ? K.dbrown : pk(R, [K.white, K.pink, K.cream]), s = [];
    if (o.v === 1) return [P([[16, 54], [74, 54], [66, 94], [24, 94]], pk(R, [K.lblue, K.pink, K.mint])), L([[34, 56], [37, 92]], 0.5), L([[56, 56], [53, 92]], 0.5),
      P(blob([[12, 54], [16, 38], [30, 30], [38, 18], [52, 22], [62, 30], [76, 40], [78, 54]]), f), C(44, 14, 6, K.red)];
    [30, 45, 60].forEach(function (x) { s.push(Rt(x - 2.2, 14, x + 2.2, 32, pk(R, [K.lblue, K.pink, K.lyellow]), 0.5), P(drop(x, 9, 4.4, 9), K.orange, 0.5)); });
    return s.concat([E(45, 91, 43, 4, K.white), P(rr(8, 30, 82, 90, 4), c), P(rp([[8, 30], [82, 30], [82, 41], [77, 48], [72, 41], [64, 50], [56, 41], [46, 47], [38, 41], [28, 50], [20, 41], [14, 47], [8, 40]], 2), f),
      L([[10, 66], [80, 66]], st(K.rose, 1.2)), C(20, 30, 4, K.red), C(70, 30, 4, K.red)]);
  });
  def('ramen', '拉麵', 'food', '拉麵 麵條 泡麵 牛肉麵 湯麵 吃麵 烏龍麵 炒麵 一碗麵 陽春麵 麵線 涼麵 擔仔麵 米粉 湯 一碗湯 碗 吃拉麵', { w: 100, h: 80, sz: 2, hold: 1, inside: [0.12, 0.42, 0.88, 0.62, 'peek'],
    kv: { 吃麵: { by: 'eat' }, 吃拉麵: { by: 'eat' } }, hint: '吃飯' }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.white, K.teal]);
    var s = back([L([[58, 32], [90, 2]], st(K.tan, 1.8)), L([[64, 34], [96, 6]], st(K.tan, 1.8)), E(50, 36, 44, 9, K.lorange)]);
    s = s.concat(back([S([[14, 37], [22, 33], [30, 38], [38, 33], [46, 38]], st(K.lyellow, 1.6)), S([[30, 40], [38, 35], [46, 40], [54, 35], [62, 40]], st(K.lyellow, 1.6)),
      E(70, 34, 7, 4.5, K.white), C(70, 34, 2.6, K.yellow, NO), C(30, 33, 4.5, K.white), S(spiral(30, 33, 3, 1.5, 10), st(K.rose, 0.6))]));
    return s.concat([P(ell(50, 36, 46, 40, 0, 180, 14), c), L(wave(14, 86, 50, 1.6, 4), st(K.white, 1)), Rt(36, 74, 64, 79, c)]);
  });
  def('icecream', '冰淇淋', 'food', '冰淇淋 霜淇淋 甜筒 冰棒 雪糕 冰淇淋甜筒 吃冰 冰品 聖代', { w: 50, h: 100, sz: 1, hold: 'up', grip: [0.5, 0.86], kv: { 冰棒: { v: 1 }, 雪糕: { v: 1 }, 吃冰: { by: 'eat' } } }, function (R, o) {
    var c1 = o.color || pk(R, [K.pink, K.lyellow, K.mint, K.brown]), c2 = pk(R, [K.white, K.pink, K.lyellow, K.mint]);
    if (o.v) return [Rt(22, 66, 28, 98, K.tan), P(rr(10, 6, 40, 70, 13), c1), L([[18, 20], [18, 54]], st(shade(c1, 1.3), 1.4))];
    return [P([[8, 46], [42, 46], [25, 98]], K.tan), L([[14, 56], [33, 80]], st(K.lbrown, 0.6)), L([[36, 56], [17, 80]], st(K.lbrown, 0.6)), C(25, 40, 15, c1), C(25, 20, 12, c2), C(25, 5, 4, K.red)];
  });
  def('pizza', '披薩', 'food', '披薩 比薩 pizza 一片披薩 吃披薩 薄餅', { w: 100, h: 80, sz: 1, hold: 1, kv: { 吃披薩: { by: 'eat' } } }, function (R, o) {
    return [P([[6, 12], [94, 12], [50, 78]], K.lyellow), P(rr(2, 4, 98, 17, 6), K.lbrown), C(36, 28, 6, K.red), C(62, 30, 6, K.red), C(50, 52, 5, K.red), P(drop(70, 22, 4, 8), K.lyellow, NO)];
  });
  def('pumpkin', '南瓜', 'festival', '南瓜 南瓜燈 傑克南瓜 萬聖節 萬聖節南瓜 傑克燈', { w: 100, h: 86, sz: 2, eyes: [0.5, 0.52, 0.4], kv: { 南瓜燈: { v: 1 }, 傑克南瓜: { v: 1 }, 萬聖節: { v: 1 }, 萬聖節南瓜: { v: 1 }, 傑克燈: { v: 1 } } }, function (R, o) {
    var c = o.color || K.orange, d = shade(c, 0.85);
    var s = [P(leaf(52, 12, 72, 4, 8), K.green), Rt(46, 4, 54, 20, K.dgreen), E(30, 52, 26, 32, d), E(70, 52, 26, 32, d), E(50, 52, 24, 34, c)];
    if (o.v) s.push(P([[30, 40], [40, 40], [35, 30]], K.dbrown, NO), P([[60, 40], [70, 40], [65, 30]], K.dbrown, NO), P([[24, 56], [34, 62], [42, 56], [50, 64], [58, 56], [66, 62], [76, 56], [66, 72], [34, 72]], K.dbrown, NO));
    return s;
  });

  // ═════════ 部件：抽象、節慶、樂器、科幻、恐怖、運動 ═════════
  def('heart', '愛心', 'abstract', '愛心 心形 紅心 一顆心 心臟 破碎的心 兩顆心 愛的力量 大愛心', { w: 100, h: 92, sz: 2, eyes: [0.5, 0.42, 0.4], kv: { 破碎的心: { v: 1 } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.rose, K.pink]), s = [P(heart(50, 47, 96), c), E(28, 26, 7, 5, shade(c, 1.45), NO), D(20, 38, 2.2, shade(c, 1.45))];
    if (o.v) s.push(L([[50, 14], [44, 30], [56, 44], [46, 60], [52, 72], [50, 88]], st(K.white, 1.6)));
    return s;
  });
  def('gift', '禮物', 'festival', '禮物 禮物盒 禮盒 驚喜 生日禮物 聖誕禮物 送禮 拆禮物 送禮物 收禮物', { w: 90, h: 90, sz: 2, hold: 1 }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.purple, K.green, K.pink]), r = pk(R, [K.yellow, K.white, K.gold]);
    return [Rt(9, 38, 81, 88, c), Rt(4, 28, 86, 40, shade(c, 0.88)), Rt(39, 28, 51, 88, r), P(blob([[45, 28], [28, 10], [22, 22], [36, 28]]), r), P(blob([[45, 28], [62, 10], [68, 22], [54, 28]]), r), C(45, 27, 4, r)];
  });
  def('balloon', '氣球', 'festival', '氣球 汽球 一顆氣球 紅氣球 一串氣球 熱氣球 飄走的氣球 水球', { w: 50, h: 100, sz: 1, hold: 'up', grip: [0.5, 0.98], kv: { 一串氣球: { v: 3 }, 熱氣球: { v: 2 } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.yellow, K.pink, K.green, K.purple]);
    if (o.v === 2) return [L([[14, 62], [19, 82]], 0.6), L([[36, 62], [31, 82]], 0.6), P(blob([[25, 2], [44, 12], [47, 34], [36, 58], [25, 64], [14, 58], [3, 34], [6, 12]]), c), S([[25, 3], [18, 30], [25, 63]], st(shade(c, 0.8), 0.6)), S([[25, 3], [32, 30], [25, 63]], st(shade(c, 0.8), 0.6)), Rt(16, 82, 34, 96, K.lbrown)];
    if (o.v === 3) return [S([[14, 44], [20, 70], [25, 98]], 0.5), S([[36, 42], [30, 70], [25, 98]], 0.5), S([[25, 56], [25, 98]], 0.5), E(14, 24, 12, 15, c), E(36, 22, 12, 15, pk(R, [K.yellow, K.lblue, K.pink])), E(25, 42, 12, 15, pk(R, [K.green, K.orange, K.purple]))];
    return [S([[25, 58], [21, 70], [29, 84], [25, 98]], 0.6), P([[21.5, 59], [28.5, 59], [25, 54]], c, 0.5), E(25, 29, 22, 27, c), E(16, 19, 4, 7, shade(c, 1.45), NO)];
  });
  def('snowman', '雪人', 'festival', '雪人 堆雪人 雪寶 雪人寶寶', { w: 80, h: 100, sz: 3, live: 1, head: [0.5, 0.16, 0.45], eyes: [0.5, 0.3, 0.3], hand: [0.95, 0.5], mouth: [0.5, 0.38] }, function (R, o) {
    var s = [L([[18, 60], [3, 46]], st(K.brown, 1.3)), L([[62, 60], [77, 46]], st(K.brown, 1.3)), C(40, 72, 26, K.white), C(40, 34, 18, K.white), P(rr(22, 47, 58, 54, 3), K.red), Rt(44, 51, 50, 64, K.red), D(40, 70, 1.8), D(40, 80, 1.8)];
    s = s.concat(face(40, 30, 6, o.mood, { mouth: !!o.mood }));
    s.push(P([[39, 33], [53, 36], [39, 38]], K.orange, 0.5));
    if (!o.mood) s.push(D(35, 40.5, 1), D(40, 42, 1), D(45, 40.5, 1));
    return s;
  });
  def('guitar', '吉他', 'music', '吉他 彈吉他 電吉他 烏克麗麗 貝斯 木吉他', { w: 100, h: 44, sz: 2, hold: 1, grip: [0.4, 0.5], kv: { 彈吉他: { by: 'hold' }, 烏克麗麗: { color: K.lbrown } }, hint: '樂團' }, function (R, o) {
    var c = o.color || pk(R, [K.orange, K.red, K.lbrown]);
    return [Rt(54, 19, 90, 25, K.dbrown), P(rr(88, 14, 99, 30, 2), K.brown), P(blob([[6, 22], [10, 8], [24, 6], [34, 12], [44, 9], [56, 14], [58, 22], [56, 30], [44, 35], [34, 32], [24, 38], [10, 36]]), c),
      C(37, 22, 5, K.dbrown), Rt(14, 17, 18, 27, K.dbrown), L([[16, 22], [95, 22]], st(K.lgray, 0.4))];
  });
  def('note', '音符', 'music', '音符 音樂符號 旋律 歌曲 樂譜', { w: 70, h: 100, sz: 2, hint: '音樂課' }, function (R, o) {
    var c = o.color || INK;
    return [P(rot(ell(17, 82, 12, 9, 0, 360, 12), 17, 82, -20), c), P(rot(ell(53, 74, 12, 9, 0, 360, 12), 53, 74, -20), c), Rt(26, 22, 29.5, 80, c), Rt(62, 14, 65.5, 72, c), P([[26, 22], [65.5, 12], [65.5, 24], [26, 34]], c)];
  });
  def('soccer', '足球', 'sport', '足球 踢足球 踢球 世界盃 足球賽 射門', { w: 100, h: 100, sz: 1, hold: 1, kv: { 踢足球: { by: 'hold' }, 踢球: { by: 'hold' } }, hint: '足球場 守門員' }, function (R, o) {
    var s = [C(50, 50, 47, K.white), P(ell(50, 50, 14, 14, -90, 270, 5).slice(0, 5), K.black, NO)];
    for (var k = 0; k < 5; k++) {
      var a = -90 + k * 72;
      s.push(L([ell(50, 50, 14, 14, a, a, 1)[0], ell(50, 50, 31, 31, a, a, 1)[0]], 0.9));
      s.push(P([ell(50, 50, 31, 31, a - 15, a - 15, 1)[0], ell(50, 50, 31, 31, a + 15, a + 15, 1)[0]].concat(ell(50, 50, 46.5, 46.5, a + 24, a - 24, 4)), K.black, NO));
    }
    return s;
  });
  def('ghost', '鬼', 'spooky', '鬼 幽靈 鬼魂 小鬼 阿飄 鬼怪 白衣鬼 怨靈', { w: 80, h: 90, sz: 3, live: 1, sky: 0, head: [0.5, 0.04, 0.72], eyes: [0.5, 0.4, 0.45], hand: [0.9, 0.56], mouth: [0.5, 0.55], hint: '鬼屋 鬼故事 見鬼' }, function (R, o) {
    var c = o.color || K.white;
    var s = [P(blob([[13, 46], [3, 52], [6, 60], [15, 56]]), c), P(blob([[67, 46], [77, 52], [74, 60], [65, 56]]), c),
      P(blob([[40, 4], [60, 10], [70, 30], [71, 60], [76, 84], [65, 77], [57, 87], [48, 78], [40, 88], [32, 78], [23, 87], [15, 77], [4, 84], [9, 60], [10, 30], [20, 10]]), c)];
    s = s.concat(face(40, 36, 9, o.mood, { er: 0.42, mouth: false, blush: 1 }));
    s.push(o.mood === 'happy' || o.mood === 'cute' ? A(40, 46, 4, 20, 160, 0.7) : E(40, 49, 3.2, 4.2, K.dgray, 0.5));
    return s;
  });
  def('robot', '機器人', 'scifi', '機器人 機械人 鋼彈 人工智慧 ai 電子人 仿生人 機器人大戰 機甲', { w: 80, h: 100, sz: 3, live: 1, head: [0.5, 0.1, 0.65], eyes: [0.5, 0.26, 0.5], hand: [0.94, 0.66], mouth: [0.5, 0.36], hint: '掃地機器人' }, function (R, o) {
    var c = o.color || pk(R, [K.silver, K.lblue, K.lgray]), d = shade(c, 0.85);
    var s = [L([[40, 10], [40, 3]], 1), C(40, 3, 2.6, K.red), Rt(26, 82, 36, 98, d), Rt(44, 82, 54, 98, d), P(band([[14, 54], [6, 68]], 6, 6), d), P(band([[66, 54], [75, 66]], 6, 6), d),
      P(rr(14, 48, 66, 84, 5), c), Rt(28, 58, 52, 72, K.lblue), D(40, 65, 2.2, K.red), Rt(34, 44, 46, 49, d), P(rr(12, 10, 68, 45, 7), c), Rt(28, 34, 52, 38, d, 0.5)];
    return s.concat(face(40, 26, 10, o.mood, { er: 0.42, eyeC: K.blue, mouth: false }));
  });
  def('lightbulb', '燈泡', 'object', '燈泡 電燈泡 電燈 好主意 點子 靈感', { w: 64, h: 100, sz: 1, hold: 1, eyes: [0.5, 0.38, 0.4] }, function (R, o) {
    var s = [];
    [[-150, 0], [-110, 0], [-70, 0], [-30, 0], [-190, 0], [10, 0]].forEach(function (q) { var a = q[0] * Math.PI / 180; s.push(L([[32 + Math.cos(a) * 28, 36 + Math.sin(a) * 28], [32 + Math.cos(a) * 31, 36 + Math.sin(a) * 33]], st(K.gold, 1.2))); });
    return s.concat([P(ell(32, 36, 22, 22, 140, 400, 16).concat([[44, 66], [20, 66]]), o.color || K.lyellow), L(zig(25, 46, 39, 46, 3, 5), st(K.orange, 0.9)), L([[25, 46], [23, 64]], 0.6), L([[39, 46], [41, 64]], 0.6),
      P(rr(20, 66, 44, 84, 2), K.gray), L([[20, 72], [44, 72]], 0.6), L([[20, 78], [44, 78]], 0.6), P(ell(32, 84, 7, 6, 0, 180, 6), K.dgray)]);
  });

  // ═════════ 部件：更多食物 ═════════
  def('banana', '香蕉', 'food', '香蕉 一串香蕉 香蕉皮 剝香蕉 吃香蕉 芭蕉 踩到香蕉皮', { w: 100, h: 64, sz: 1, hold: 1, eyes: [0.5, 0.55, 0.22], kv: { 香蕉皮: { v: 1 }, 踩到香蕉皮: { v: 1 }, 吃香蕉: { by: 'eat' } } }, function (R, o) {
    var c = o.color || K.yellow;
    if (o.v) return [P(blob([[50, 30], [30, 26], [8, 40], [26, 42], [36, 50], [22, 62], [44, 58], [52, 50], [62, 60], [82, 62], [70, 48], [76, 38], [94, 36], [72, 26]]), c), P(blob([[50, 32], [40, 40], [50, 48], [60, 40]]), K.cream, NO), Rt(47, 18, 53, 30, K.brown)];
    return [P(ell(50, 6, 46, 46, 30, 150, 14).concat(ell(50, -4, 40, 40, 150, 30, 12)), c), S(ell(50, 0, 43, 43, 140, 40, 8), st(shade(c, 0.85), 0.8)), L([[86, 20], [95, 9]], st(K.brown, 3)), D(13, 25, 2, K.dbrown)];
  });
  def('watermelon', '西瓜', 'food', '西瓜 一片西瓜 吃西瓜 小玉西瓜 西瓜汁 哈密瓜', { w: 100, h: 60, sz: 1, hold: 1, eyes: [0.5, 0.35, 0.3], kv: { 吃西瓜: { by: 'eat' }, 哈密瓜: { v: 1 } } }, function (R, o) {
    var f = o.v ? K.lorange : K.red, s = [P(ell(50, 6, 46, 50, 0, 180, 14), o.v ? K.lgreen : K.green), P(ell(50, 6, 41, 45, 0, 180, 14), o.v ? K.lyellow : K.white, NO), P(ell(50, 6, 38, 42, 0, 180, 14), f, NO)];
    if (!o.v) [[30, 18], [44, 28], [58, 22], [70, 14], [50, 40], [36, 34]].forEach(function (q) { s.push(P(drop(q[0], q[1], 2.6, 4.4), K.black, NO)); });
    return s;
  });
  def('strawberry', '草莓', 'food', '草莓 小草莓 草莓園 吃草莓 野莓 覆盆子 莓果', { w: 80, h: 90, sz: 1, hold: 1, eyes: [0.5, 0.5, 0.36], kv: { 吃草莓: { by: 'eat' } } }, function (R, o) {
    var s = [P(blob([[40, 87], [17, 64], [8, 38], [20, 22], [40, 20], [60, 22], [72, 38], [63, 64]]), o.color || K.red), P([[24, 22], [32, 10], [40, 18], [48, 8], [56, 22], [44, 26], [36, 26]], K.green), Rt(38, 2, 42, 12, K.dgreen)];
    [[26, 40], [40, 36], [54, 40], [32, 56], [48, 56], [40, 70]].forEach(function (q) { s.push(P(drop(q[0], q[1], 2, 3.4), K.lyellow, NO)); });
    return s;
  });
  def('grapes', '葡萄', 'food', '葡萄 一串葡萄 葡萄串 紫葡萄 綠葡萄 巨峰葡萄 麝香葡萄 藍莓', { w: 70, h: 100, sz: 1, hold: 1, kv: { 綠葡萄: { color: K.lgreen }, 麝香葡萄: { color: K.lgreen }, 藍莓: { color: K.navy } } }, function (R, o) {
    var c = o.color || K.purple, s = [L([[35, 18], [37, 4]], st(K.brown, 1.6)), P(leaf(37, 10, 60, 4, 10), K.green)];
    [[17, 28], [35, 26], [53, 28], [26, 44], [44, 44], [17, 60], [35, 60], [53, 60], [26, 76], [44, 76], [35, 91]].forEach(function (q, i) { if (i !== 5 && i !== 7) s.push(C(q[0], q[1], 9.5, i % 3 === 1 ? shade(c, 1.12) : c)); });
    return s;
  });
  def('pineapple', '鳳梨', 'food', '鳳梨 菠蘿 鳳梨汁 一顆鳳梨 旺來', { w: 64, h: 100, sz: 1, hold: 1, eyes: [0.5, 0.62, 0.4], hint: '鳳梨酥' }, function (R, o) {
    var s = [P([[32, 36], [18, 22], [24, 20], [16, 6], [28, 14], [32, 2], [36, 14], [48, 6], [40, 20], [46, 22]], K.green), E(32, 66, 25, 32, K.yellow)];
    [[-30, 40], [-14, 30], [2, 30], [18, 40]].forEach(function (d) { var a = chord(32, 66, 25, 32, 32 + d[0], 40, 32 + d[0] + 40, 96); if (a) s.push(L(a, st(K.orange, 0.8))); var b = chord(32, 66, 25, 32, 32 - d[0], 40, 32 - d[0] - 40, 96); if (b) s.push(L(b, st(K.orange, 0.8))); });
    return s;
  });
  def('orange', '橘子', 'food', '橘子 柳丁 柳橙 橙子 柑橘 蜜柑 椪柑 金桔 葡萄柚 柚子 文旦 橘子汁', { w: 80, h: 80, sz: 1, hold: 1, eyes: [0.5, 0.55, 0.4], kv: { 葡萄柚: { color: K.rose }, 柚子: { color: K.lyellow }, 文旦: { color: K.lyellow }, 金桔: { color: K.yellow } }, hint: '柚子帽' }, function (R, o) {
    var c = o.color || K.orange;
    return [C(40, 45, 33, c), P(leaf(41, 13, 62, 6, 9), K.green), Rt(38, 8, 42, 14, K.brown), D(28, 32, 1, shade(c, 0.8)), D(52, 52, 1, shade(c, 0.8)), D(34, 62, 1, shade(c, 0.8)), E(26, 36, 4, 6, shade(c, 1.4), NO)];
  });
  def('lemon', '檸檬', 'food', '檸檬 檸檬片 酸 檸檬汁 青檸', { w: 90, h: 64, sz: 1, hold: 1, eyes: [0.5, 0.55, 0.32], kv: { 青檸: { color: K.lgreen } } }, function (R, o) {
    var c = o.color || K.yellow;
    return [P(blob([[4, 34], [12, 26], [30, 14], [50, 12], [70, 16], [82, 26], [88, 34], [80, 42], [62, 54], [42, 56], [22, 50], [10, 42]]), c), P(leaf(52, 13, 70, 3, 8), K.green), E(30, 26, 6, 3, shade(c, 1.35), NO)];
  });
  def('cherry', '櫻桃', 'food', '櫻桃 一對櫻桃 車厘子 紅櫻桃', { w: 80, h: 90, sz: 1, hold: 1 }, function (R, o) {
    var c = o.color || K.red;
    return [S([[22, 66], [30, 34], [48, 6]], st(K.dgreen, 1.3)), S([[60, 62], [56, 34], [48, 6]], st(K.dgreen, 1.3)), P(leaf(48, 6, 72, 12, 10), K.green), C(22, 70, 16, c), C(60, 66, 16, c), E(16, 64, 3, 5, shade(c, 1.45), NO), E(54, 60, 3, 5, shade(c, 1.45), NO)];
  });
  def('carrot', '紅蘿蔔', 'food', '紅蘿蔔 胡蘿蔔 蘿蔔 拔蘿蔔 白蘿蔔 蘿蔔頭', { w: 50, h: 100, sz: 1, hold: 1, eyes: [0.5, 0.45, 0.5], kv: { 白蘿蔔: { color: K.white } }, hint: '蘿蔔糕' }, function (R, o) {
    var c = o.color || K.orange;
    return [P(leaf(25, 30, 12, 3, 9), K.green), P(leaf(25, 30, 26, 1, 9), K.green), P(leaf(25, 30, 40, 4, 9), K.green), P(rp([[7, 28], [43, 28], [26, 98], [24, 98]], 6), c),
      L([[12, 44], [20, 44]], st(shade(c, 0.8), 0.8)), L([[30, 58], [37, 58]], st(shade(c, 0.8), 0.8)), L([[18, 72], [24, 72]], st(shade(c, 0.8), 0.8))];
  });
  def('tomato', '番茄', 'food', '番茄 蕃茄 小番茄 聖女番茄 番茄醬 西紅柿', { w: 80, h: 76, sz: 1, hold: 1, eyes: [0.5, 0.58, 0.4] }, function (R, o) {
    return [E(40, 44, 36, 30, o.color || K.red), P(rp(star(40, 17, 13, 5, 6), 1), K.green), Rt(38.5, 4, 41.5, 14, K.dgreen), E(24, 34, 5, 7, shade(K.red, 1.4), NO)];
  });
  def('corn', '玉米', 'food', '玉米 烤玉米 玉米粒 玉米棒 爆玉米', { w: 50, h: 100, sz: 1, hold: 1, hint: '玉米濃湯' }, function (R, o) {
    var s = [E(25, 44, 15, 40, K.yellow)];
    [18, 32].forEach(function (x) { for (var y = 14; y <= 70; y += 14) s.push(D(x + (y % 28 ? 3.5 : 0), y, 1.6, K.gold)); });
    return s.concat([P([[10, 96], [6, 70], [10, 46], [22, 66], [25, 96]], K.green), P([[40, 96], [44, 70], [40, 46], [28, 66], [25, 96]], K.lgreen)]);
  });
  def('mushroom', '蘑菇', 'nature', '蘑菇 香菇 菇 毒菇 魔法蘑菇 菌菇 杏鮑菇 毒蘑菇 小蘑菇', { w: 80, h: 80, sz: 1, hold: 1, eyes: [0.5, 0.66, 0.3], kv: { 毒菇: { color: K.purple }, 毒蘑菇: { color: K.purple }, 香菇: { color: K.brown, plain: 1 }, 杏鮑菇: { color: K.tan, plain: 1 } }, hint: '金針菇' }, function (R, o) {
    var c = o.color || K.red, s = [P(rr(26, 36, 54, 78, 8), K.cream), P(ell(40, 42, 38, 36, 180, 360, 14).concat([[78, 44], [2, 44]]), c)];
    if (!o.plain) s.push(C(24, 24, 5, K.white, NO), C(48, 16, 6, K.white, NO), C(62, 32, 4.5, K.white, NO), C(36, 34, 3.5, K.white, NO));
    else s.push(A(40, 44, 28, 215, 262, st(shade(c, 1.35), 2)), S([[12, 44], [40, 48], [68, 44]], st(shade(c, 0.75), 0.8)));
    return s;
  });
  def('egg', '雞蛋', 'food', '雞蛋 蛋 荷包蛋 煎蛋 水煮蛋 茶葉蛋 蛋殼 彩蛋 復活節彩蛋 母雞孵蛋 一顆蛋 生雞蛋', { w: 100, h: 72, sz: 1, hold: 1, eyes: [0.5, 0.5, 0.25],
    kv: { 雞蛋: { v: 1 }, 蛋: { v: 1 }, 水煮蛋: { v: 1 }, 一顆蛋: { v: 1 }, 生雞蛋: { v: 1 }, 茶葉蛋: { v: 1, color: K.lbrown }, 蛋殼: { v: 1 }, 彩蛋: { v: 2 }, 復活節彩蛋: { v: 2 }, 母雞孵蛋: { v: 1 } }, hint: '蛋塔 蛋餅 皮蛋 打蛋' }, function (R, o) {
    if (o.v) {
      var c = o.color || (o.v === 2 ? pk(R, [K.pink, K.lblue, K.lyellow, K.mint]) : K.cream), s = [P(blob([[50, 2], [66, 14], [72, 40], [64, 64], [50, 70], [36, 64], [28, 40], [34, 14]]), c), E(42, 22, 4, 7, K.white, NO)];
      if (o.v === 2) s.push(L(zig(30, 40, 70, 40, 4, 8), st(K.purple, 1.4)), D(42, 54, 2.5, K.red), D(58, 54, 2.5, K.blue));
      else s.unshift(E(50, 68, 22, 3, K.lgray, NO));
      return s;
    }
    return [P(blob([[50, 6], [72, 10], [94, 26], [90, 52], [70, 66], [40, 68], [12, 58], [6, 34], [22, 14]]), K.white), C(52, 38, 16, K.yellow), E(46, 32, 4, 3, K.lyellow, NO)];
  });
  def('bread', '麵包', 'food', '麵包 吐司 土司 法國麵包 菠蘿麵包 燒焦的吐司 早餐 貝果 麵包店 麵包師傅 牛角麵包 可頌', { w: 80, h: 80, sz: 1, hold: 1, eyes: [0.5, 0.55, 0.36],
    kv: { 麵包: { v: 1 }, 法國麵包: { v: 2 }, 菠蘿麵包: { v: 1 }, 麵包店: { v: 1 }, 麵包師傅: { v: 1 }, 燒焦的吐司: { color: K.dbrown }, 牛角麵包: { v: 3 }, 可頌: { v: 3 } } }, function (R, o) {
    if (o.v === 1) return [P(blob([[6, 64], [8, 36], [24, 18], [40, 14], [56, 18], [72, 36], [74, 64]]), K.lbrown), Rt(6, 56, 74, 70, K.lbrown), S([[22, 30], [28, 40]], st(K.cream, 1.6)), S([[38, 26], [44, 38]], st(K.cream, 1.6)), S([[54, 30], [58, 40]], st(K.cream, 1.6))];
    if (o.v === 2) return [P(rot(rr(4, 30, 76, 50, 10), 40, 40, -30), K.lbrown), L([[20, 54], [26, 46]], st(K.cream, 1.4)), L([[36, 45], [42, 37]], st(K.cream, 1.4)), L([[52, 36], [58, 28]], st(K.cream, 1.4))];
    if (o.v === 3) return [P(blob([[4, 60], [14, 30], [40, 18], [66, 30], [76, 60], [60, 52], [40, 46], [20, 52]]), K.gold), S([[24, 28], [28, 50]], st(K.brown, 0.7)), S([[40, 20], [40, 46]], st(K.brown, 0.7)), S([[56, 28], [52, 50]], st(K.brown, 0.7))];
    var c = o.color || K.lbrown;
    return [P(blob([[10, 76], [8, 40], [4, 26], [12, 10], [30, 6], [40, 12], [50, 6], [68, 10], [76, 26], [72, 40], [70, 76]]), c), P(blob([[16, 70], [15, 38], [12, 26], [18, 16], [30, 13], [40, 18], [50, 13], [62, 16], [68, 26], [65, 38], [64, 70]]), o.color === K.dbrown ? K.brown : K.cream, NO), P(rot(rr(30, 34, 50, 48, 3), 40, 41, 12), K.lyellow)];
  });
  def('burger', '漢堡', 'food', '漢堡 漢堡包 起司漢堡 大麥克 速食 吃漢堡 牛肉堡', { w: 100, h: 80, sz: 1, hold: 1, kv: { 吃漢堡: { by: 'eat' } } }, function (R, o) {
    return [P(rr(8, 60, 92, 76, 7), K.gold), P(rr(6, 46, 94, 60, 6), K.dbrown), P([[8, 46], [92, 46], [86, 54], [76, 48], [62, 56], [50, 48], [38, 56], [24, 48], [14, 54]], K.yellow), P(wave(4, 96, 42, 2.2, 6).concat([[96, 46], [4, 46]]), K.green),
      P(ell(50, 40, 46, 34, 180, 360, 14), K.gold), D(34, 18, 1.4, K.cream), D(50, 12, 1.4, K.cream), D(66, 18, 1.4, K.cream), D(42, 26, 1.4, K.cream), D(58, 26, 1.4, K.cream)];
  });
  def('fries', '薯條', 'food', '薯條 炸薯條 一包薯條 洋芋片', { w: 70, h: 100, sz: 1, hold: 1, eyes: [0.5, 0.72, 0.36], kv: { 洋芋片: { v: 1 } } }, function (R, o) {
    if (o.v) return [P(rp([[10, 10], [60, 10], [64, 96], [6, 96]], 4), K.blue), P(rp([[14, 14], [56, 14], [56, 22], [14, 22]], 1), K.lblue, NO), C(35, 56, 16, K.yellow), C(35, 56, 9, K.gold, NO)];
    var s = [];
    [[14, 22, -8], [22, 10, -4], [31, 16, 0], [40, 6, 3], [49, 14, 6], [56, 24, 9]].forEach(function (q) { s.push(P(rot(rr(q[0] - 3.5, q[1], q[0] + 3.5, 60, 1), q[0], 60, q[2]), K.yellow)); });
    return s.concat([P([[6, 44], [64, 44], [56, 98], [14, 98]], K.red), P(ell(35, 44, 29, 6, 0, 180, 8), K.red, NO), S([[24, 70], [30, 64], [35, 70], [40, 64], [46, 70]], st(K.yellow, 1.6))]);
  });
  def('hotdog', '熱狗', 'food', '熱狗 熱狗堡 香腸 烤香腸 大腸包小腸 熱狗麵包 德國香腸', { w: 100, h: 56, sz: 1, hold: 1, kv: { 香腸: { v: 1 }, 烤香腸: { v: 1 }, 德國香腸: { v: 1 } } }, function (R, o) {
    if (o.v) return [L([[10, 50], [24, 36]], st(K.tan, 2.4)), P(rot(rr(18, 18, 94, 38, 10), 56, 28, -8), K.red), S([[30, 28], [40, 23]], st(K.white, 1)), S([[54, 26], [66, 22]], st(K.white, 1))];
    return [P(rr(4, 26, 96, 50, 12), K.gold), P(rr(2, 18, 98, 34, 8), K.red), L(zig(12, 24, 88, 24, 2.4, 14), st(K.yellow, 1.6)), P(rr(6, 30, 94, 52, 11), K.lbrown)];
  });
  def('donut', '甜甜圈', 'food', '甜甜圈 多拿滋 波堤 甜甜圈店', { w: 90, h: 90, sz: 1, hold: 1, eyes: [0.5, 0.35, 0.3] }, function (R, o) {
    var c = o.color || pk(R, [K.pink, K.brown, K.lyellow, K.mint]), s = [C(45, 45, 40, K.tan), P(fluff(45, 44, 36, 35, 10, 0.08), c), C(45, 45, 12, K.paper)];
    [[24, 28, 30], [58, 20, -20], [68, 50, 60], [30, 64, -40], [52, 70, 10], [20, 46, 80]].forEach(function (q, i) { var a = q[2] * Math.PI / 180; s.push(L([[q[0] - Math.cos(a) * 3, q[1] - Math.sin(a) * 3], [q[0] + Math.cos(a) * 3, q[1] + Math.sin(a) * 3]], st([K.blue, K.yellow, K.red, K.green, K.white, K.purple][i], 1.6))); });
    return s;
  });
  def('sushi', '壽司', 'food', '壽司 握壽司 鮭魚壽司 手卷 迴轉壽司 生魚片 鮪魚壽司 吃壽司', { w: 100, h: 64, sz: 1, hold: 1, kv: { 吃壽司: { by: 'eat' } } }, function (R, o) {
    return [P(rr(10, 30, 90, 60, 12), K.white), P(blob([[4, 30], [20, 16], [50, 10], [82, 14], [97, 26], [88, 34], [50, 32], [12, 36]]), K.lorange), S([[24, 20], [32, 30]], st(K.white, 1.4)), S([[46, 16], [52, 30]], st(K.white, 1.4)), S([[68, 16], [72, 30]], st(K.white, 1.4))];
  });
  def('riceball', '飯糰', 'food', '飯糰 御飯糰 三角飯糰 飯團 鮪魚飯糰', { w: 90, h: 90, sz: 1, hold: 1, eyes: [0.5, 0.52, 0.32] }, function (R, o) {
    var s = [P(rp([[45, 4], [88, 84], [2, 84]], 14), K.white), P(rr(26, 62, 64, 86, 2), K.black)];
    if (o.mood || R() < 0.5) s = s.concat(face(45, 48, 6, o.mood || 'happy', { blush: 1 }));
    return s;
  });
  def('dumpling', '包子', 'food', '包子 肉包 小籠包 叉燒包 饅頭 水餃 餃子 煎餃 鍋貼 燒賣 湯包 菜包', { w: 100, h: 72, sz: 1, hold: 1, eyes: [0.5, 0.62, 0.24],
    kv: { 水餃: { v: 1 }, 餃子: { v: 1 }, 煎餃: { v: 1 }, 鍋貼: { v: 1 }, 饅頭: { plain: 1 } }, hint: '湯圓 蒸籠' }, function (R, o) {
    if (o.v) return [P(ell(50, 40, 46, 28, 180, 360, 14).concat(ell(50, 40, 46, 22, 0, 180, 10)), K.cream), S([[16, 26], [22, 34]], 0.7), S([[30, 18], [34, 30]], 0.7), S([[48, 14], [50, 28]], 0.7), S([[66, 16], [64, 28]], 0.7), S([[82, 24], [77, 32]], 0.7)];
    var s = [P(blob([[50, 8], [72, 18], [92, 40], [90, 60], [50, 68], [10, 60], [8, 40], [28, 18]]), K.white)];
    if (!o.plain) s.push(S([[50, 10], [44, 22]], 0.7), S([[50, 10], [56, 22]], 0.7), S([[50, 10], [36, 24]], 0.6), S([[50, 10], [64, 24]], 0.6));
    else s.push(A(50, 30, 36, 40, 140, st(K.lgray, 1.4)), D(50, 14, 2.4, K.lgray));
    return s;
  });
  def('candy', '糖果', 'food', '糖果 棒棒糖 軟糖 硬糖 牛奶糖 拐杖糖 水果糖 糖葫蘆 吃糖', { w: 100, h: 60, sz: 1, hold: 1, kv: { 棒棒糖: { v: 1 }, 拐杖糖: { v: 2 }, 糖葫蘆: { v: 3 } }, hint: '糖果屋 糖果陷阱 魔法糖果' }, function (R, o) {
    var c = o.color || pk(R, [K.pink, K.red, K.purple, K.orange, K.teal]);
    if (o.v === 1) return [Rt(48, 32, 52, 60, K.white), C(50, 22, 21, c), S(spiral(50, 22, 18, 2.2, 22), st(K.white, 1.6))];
    if (o.v === 2) return [P(band([[56, 58], [56, 18], [48, 8], [40, 12], [40, 18]], 7, 7), K.white), L([[53, 50], [59, 46]], st(K.red, 1.8)), L([[53, 38], [59, 34]], st(K.red, 1.8)), L([[53, 26], [59, 22]], st(K.red, 1.8))];
    if (o.v === 3) return [L([[50, 2], [50, 59]], st(K.tan, 1.6)), C(50, 12, 8, K.red), C(50, 28, 8, K.red), C(50, 44, 8, K.red), E(47, 9, 2, 1.4, K.white, NO)];
    return [P([[30, 30], [10, 16], [14, 30], [10, 44]], c), P([[70, 30], [90, 16], [86, 30], [90, 44]], c), E(50, 30, 22, 16, c), S([[38, 24], [50, 30], [62, 36]], st(K.white, 1.2))];
  });
  def('cookie', '餅乾', 'food', '餅乾 曲奇 巧克力餅乾 夾心餅乾 動物餅乾 鬆餅 格子鬆餅 蘇打餅乾 吃餅乾', { w: 80, h: 80, sz: 1, hold: 1, eyes: [0.5, 0.48, 0.4], kv: { 鬆餅: { v: 1 }, 格子鬆餅: { v: 1 }, 吃餅乾: { by: 'eat' } } }, function (R, o) {
    if (o.v) { var s = [P(rr(6, 6, 74, 74, 8), K.gold)]; [24, 40, 56].forEach(function (v) { s.push(L([[v, 8], [v, 72]], st(K.brown, 0.8)), L([[8, v], [72, v]], st(K.brown, 0.8))); }); return s.concat([P(rr(28, 26, 50, 42, 4), K.lyellow)]); }
    return [P(fluff(40, 40, 36, 35, 9, 0.05), K.tan), D(26, 28, 3.4, K.dbrown), D(48, 22, 3, K.dbrown), D(58, 44, 3.4, K.dbrown), D(30, 54, 3, K.dbrown), D(46, 62, 2.6, K.dbrown)];
  });
  def('milk', '牛奶', 'food', '牛奶 鮮奶 一瓶牛奶 豆漿 過期牛奶 優酪乳 優格 奶瓶 打翻的牛奶 喝牛奶', { w: 64, h: 100, sz: 1, hold: 1, eyes: [0.5, 0.62, 0.4],
    kv: { 豆漿: { color: K.tan }, 奶瓶: { v: 1 }, 打翻的牛奶: { v: 2 }, 喝牛奶: { by: 'eat' } } }, function (R, o) {
    if (o.v === 1) return [P(rr(14, 34, 50, 96, 8), K.white), Rt(14, 26, 50, 36, K.pink), P(ell(32, 26, 9, 14, 180, 360, 8), K.lyellow), L([[18, 56], [26, 56]], 0.6), L([[18, 70], [26, 70]], 0.6), L([[18, 84], [26, 84]], 0.6)];
    if (o.v === 2) return [P(blob([[4, 92], [10, 80], [30, 82], [50, 76], [62, 86], [56, 96], [20, 98]]), K.white), P(rot(rr(10, 40, 40, 80, 3), 25, 60, -70), K.lblue), C(8, 74, 3, K.white, 0.5)];
    var c = o.color || K.white;
    return [P([[8, 34], [32, 10], [56, 34], [56, 96], [8, 96]], c), P([[8, 34], [32, 10], [56, 34]], shade(c, 0.92)), Rt(26, 4, 38, 12, c), Rt(8, 50, 56, 74, K.lblue), P(drop(32, 62, 7, 12), c, 0.5)];
  });
  def('bubbletea', '珍珠奶茶', 'food', '珍珠奶茶 奶茶 手搖飲 珍奶 波霸奶茶 冬瓜茶 飲料 紅茶拿鐵 喝飲料 喝奶茶 拿鐵 冰沙', { w: 64, h: 100, sz: 1, hold: 1, eyes: [0.5, 0.56, 0.4], kv: { 冬瓜茶: { color: K.tan }, 喝飲料: { by: 'eat' }, 喝奶茶: { by: 'eat' } }, hint: '手搖飲店' }, function (R, o) {
    var c = o.color || K.tan, s = [L([[34, 30], [42, 2]], st(K.pink, 3.4)), P([[8, 30], [56, 30], [50, 96], [14, 96]], c), P(ell(32, 30, 24, 10, 180, 360, 8), K.white), Rt(6, 28, 58, 33, K.white)];
    [[20, 88], [30, 90], [40, 88], [25, 80], [36, 81], [46, 84]].forEach(function (q) { s.push(D(q[0], q[1], 2.8, K.dbrown)); });
    return s;
  });
  def('juice', '果汁', 'food', '果汁 柳橙汁 汽水 可樂 蘋果汁 冷飲 雪碧 冰塊 檸檬水 汽水罐 飲料杯 喝果汁 喝汽水', { w: 64, h: 100, sz: 1, hold: 1,
    kv: { 可樂: { tea: K.dbrown }, 汽水: { tea: K.sky }, 雪碧: { tea: K.mint }, 檸檬水: { tea: K.lyellow, lemon: 1 }, 冰塊: { tea: K.sky, ice: 1 }, 柳橙汁: { tea: K.orange, lemon: 1 }, 喝果汁: { by: 'eat' }, 喝汽水: { by: 'eat', tea: K.sky } } }, function (R, o) {
    var t = o.tea || pk(R, [K.orange, K.red, K.lgreen, K.purple]);
    var s = [L([[36, 40], [46, 4], [54, 4]], st(K.red, 2.2)), P([[8, 26], [56, 26], [50, 96], [14, 96]], K.white), P([[10, 40], [54, 40], [50, 94], [14, 94]], t, NO), C(22, 60, 2, K.white, 0.4), C(36, 76, 1.6, K.white, 0.4)];
    if (o.ice) s.push(P(rot(rr(18, 44, 30, 56, 2), 24, 50, 15), K.white, 0.5), P(rot(rr(32, 48, 44, 60, 2), 38, 54, -10), K.white, 0.5));
    if (o.lemon) s.push(C(12, 28, 9, K.yellow), C(12, 28, 6, K.lyellow, NO));
    return s;
  });
  def('drumstick', '雞腿', 'food', '雞腿 炸雞 雞翅 烤雞 炸雞腿 肉 雞肉 牛排 烤肉 豬排 雞塊 肯德基 吃肉', { w: 80, h: 90, sz: 1, hold: 1, eyes: [0.42, 0.36, 0.36], kv: { 牛排: { v: 1 }, 豬排: { v: 1 }, 烤肉: { v: 1 }, 吃肉: { by: 'eat' } }, hint: '雞排 鹽酥雞 中秋烤肉' }, function (R, o) {
    if (o.v) return [P(blob([[8, 40], [20, 18], [50, 12], [72, 24], [74, 52], [58, 74], [26, 76], [10, 62]]), K.brown), P(blob([[24, 34], [44, 28], [54, 44], [40, 54], [24, 50]]), K.white, NO), L([[30, 62], [56, 34]], st(K.dbrown, 0.8))];
    return [P(band([[46, 52], [62, 72]], 7, 7), K.white), C(64, 80, 6, K.white), C(72, 72, 6, K.white), P(blob([[10, 30], [20, 12], [40, 8], [56, 18], [60, 38], [50, 56], [34, 62], [16, 52]]), K.lbrown), S([[22, 24], [30, 20]], st(K.cream, 1.4))];
  });
  def('popcorn', '爆米花', 'food', '爆米花 一桶爆米花 看電影', { w: 70, h: 100, sz: 1, hold: 1, hint: '電影院' }, function (R, o) {
    var s = [];
    [[16, 30], [28, 22], [42, 24], [54, 32], [22, 40], [36, 36], [48, 42]].forEach(function (q) { s.push(P(fluff(q[0], q[1], 9, 8, 5, 0.25), K.cream, 0.5)); });
    return s.concat([P([[8, 40], [62, 40], [54, 98], [16, 98]], K.white), P([[20, 40], [30, 40], [29, 98], [22, 98]], K.red, NO), P([[40, 40], [50, 40], [48, 98], [41, 98]], K.red, NO)]);
  });
  def('pudding', '布丁', 'food', '布丁 焦糖布丁 果凍 奶酪 茶碗蒸 雞蛋布丁', { w: 80, h: 80, sz: 1, hold: 1, eyes: [0.5, 0.58, 0.36], kv: { 果凍: { color: K.red, plain: 1 } } }, function (R, o) {
    var c = o.color || K.lyellow;
    var s = [E(40, 72, 38, 6, K.white), P(rp([[20, 16], [60, 16], [70, 72], [10, 72]], 6), c)];
    if (!o.plain) s.push(P(rp([[20, 16], [60, 16], [62, 26], [52, 30], [44, 24], [34, 32], [26, 26], [18, 28]], 3), K.brown));
    return s.concat([E(28, 44, 3, 8, shade(c, 1.3), NO)]);
  });
  def('bento', '便當', 'food', '便當 便當盒 午餐 營養午餐 鐵路便當 吃便當', { w: 100, h: 72, sz: 1, hold: 1, kv: { 吃便當: { by: 'eat' } } }, function (R, o) {
    return [P(rr(2, 6, 98, 70, 8), K.red), P(rr(8, 12, 56, 64, 4), K.white), D(32, 38, 5, K.red), P(rr(60, 12, 92, 36, 3), K.lyellow), S(spiral(68, 24, 5, 1.4, 10), st(K.gold, 0.7)),
      P(fluff(70, 52, 8, 8, 5, 0.25), K.green), P(rr(80, 42, 94, 60, 3), K.rose)];
  });
  def('ricebowl', '白飯', 'food', '白飯 飯 米飯 一碗飯 滷肉飯 咖哩飯 炒飯 吃飯 晚餐 豬排飯 燉飯 石鍋拌飯 蛋包飯 丼飯 稀飯 粥', { w: 100, h: 80, sz: 1, hold: 1,
    kv: { 滷肉飯: { top: K.brown }, 咖哩飯: { top: K.gold }, 炒飯: { rice: K.lyellow }, 豬排飯: { top: K.lbrown }, 蛋包飯: { rice: K.yellow }, 吃飯: { by: 'eat' }, 稀飯: { rice: K.cream }, 粥: { rice: K.cream } }, hint: '年夜飯 飯店' }, function (R, o) {
    var c = o.color || pk(R, [K.blue, K.white, K.red, K.teal]);
    var s = [L([[60, 26], [92, 2]], st(K.brown, 1.8)), L([[66, 28], [97, 6]], st(K.brown, 1.8)), P(blob([[10, 40], [20, 24], [40, 16], [60, 16], [80, 24], [90, 40]]), o.rice || K.white)];
    if (o.top) s.push(P(blob([[24, 34], [36, 24], [52, 22], [66, 28], [74, 38]]), o.top));
    return s.concat([P(ell(50, 38, 46, 38, 0, 180, 14), c), L(wave(14, 86, 50, 1.6, 4), st(K.white, 1)), Rt(36, 74, 64, 79, c)]);
  });
  def('chocolate', '巧克力', 'food', '巧克力 巧克力棒 黑巧克力 可可 白巧克力 巧克力磚', { w: 100, h: 64, sz: 1, hold: 1, kv: { 白巧克力: { color: K.cream } }, hint: '巧克力噴泉' }, function (R, o) {
    var c = o.color || K.brown, s = [P(rr(4, 6, 70, 58, 3), c)];
    [26, 48].forEach(function (x) { s.push(L([[x, 8], [x, 56]], st(shade(c, 0.75), 1))); });
    s.push(L([[6, 24], [68, 24]], st(shade(c, 0.75), 1)), L([[6, 40], [68, 40]], st(shade(c, 0.75), 1)), P([[60, 4], [97, 4], [97, 60], [60, 60], [66, 48], [58, 32], [66, 16]], pk(R, [K.red, K.blue, K.gold])));
    return s;
  });

  // ═════════ 部件：職業、角色（人物座標：寬 60，頭 (30, 26) 半徑 17，右手拿東西在 (53, 57)） ═════════
  function specs2() { return [C(24, 29, 4.6, null, 0.8), C(36, 29, 4.6, null, 0.8), L([[28.6, 29], [31.4, 29]], 0.7)]; }
  function cape(c, y1) { return function () { return [P([[13, 46], [47, 46], [56, y1 || 97], [4, y1 || 97]], c)]; }; }
  human('chef', '廚師', 'job', '廚師 大廚 主廚 料理 做菜 煮菜 烹飪 甜點師 煮飯 料理鼠王 小當家 麵包師傅 早餐店老闆', { hint: '廚房 美食節目' }, { hat: 'chef', top: K.white, bottom: K.dgray, hair: 'none', arms: 'hold',
    propFn: function () { return [L([[52, 57], [55, 43]], st(K.brown, 1.6)), P(rr(50, 32, 60, 43, 2), K.silver)]; } });
  human('doctor', '醫生', 'job', '醫生 醫師 看醫生 看病 牙醫 獸醫 外科醫生 白袍 科學家 藥劑師 營養師 天文學家 考古學家', { kv: { 科學家: { sci: 1, hair: 'spiky', hairC: K.lgray }, 天文學家: { sci: 1 }, 考古學家: { sci: 1 } }, hint: '診所 藥局' }, { top: K.white, bottom: K.lblue, hair: 'short',
    propFn: function (R, o) { if (o.sci) return [P([[49, 42], [53, 42], [53, 49], [58, 60], [44, 60], [49, 49]], K.mint)]; return [S([[21, 46], [22, 57], [30, 61], [38, 57], [39, 46]], st(K.dgray, 1)), C(30, 62, 2.4, K.silver)]; } });
  human('nurse', '護理師', 'job', '護理師 護士 白衣天使 打針 量體溫', { hint: '醫院 保健室 體溫計' }, { hat: 'nurse', dress: 1, top: K.white, hair: 'bun', hairC: K.brown });
  human('police', '警察', 'job', '警察 警官 警員 員警 交通警察 抓小偷 巡邏 保全 警衛 女警', { kv: { 女警: { hair: 'long' } }, hint: '警察局 小偷 封鎖線' }, { hat: 'police', top: K.navy, bottom: K.navy, sleeve: K.navy, hair: 'short', hairC: K.black,
    propFn: function () { return [P(rp(star(23, 53, 3.4, 1.7, 6), 0.4), K.gold)]; } });
  human('firefighter', '消防員', 'job', '消防員 消防隊員 打火英雄 救火 滅火 消防隊 救難隊員', { hint: '消防局 火災 滅火器' }, { hat: 'fire', top: K.red, bottom: K.red, sleeve: K.red, hair: 'none', arms: 'hold',
    propFn: function () { return [L([[16, 64], [44, 64]], st(K.yellow, 2.2)), P(band([[52, 57], [56, 50], [58, 42]], 4, 3), K.dgray)]; } });
  human('teacher', '老師', 'job', '老師 教師 教授 校長 班導 導師 講課 上課 家教 教官 寫黑板 被老師點名', { kv: { 校長: { hair: 'old', hairC: K.lgray }, 教授: { hair: 'old', hairC: K.lgray }, 教官: { top: K.green } }, hint: '補習班 講台 點名' }, { top: K.green, hair: 'bun', hairC: K.dbrown, arms: 'hold',
    propFn: function () { return specs2().concat([L([[53, 57], [59, 34]], st(K.brown, 1.3))]); } });
  human('student', '學生', 'school', '學生 小學生 中學生 國中生 高中生 大學生 上學 放學 轉學生 值日生 班長 學長 學姊 學弟 學妹 新生 水手服 制服 學生會 學生會長', { kv: { 水手服: { dress: 1, hair: 'long' }, 學姊: { dress: 1, hair: 'long' }, 學妹: { dress: 1, hair: 'twin' } }, hint: '下課 早自習 學生證' }, { top: K.white, bottom: K.navy, hair: 'short',
    underFn: function () { return [P(rr(11, 46, 49, 72, 5), K.red)]; }, propFn: function () { return [L([[21, 46], [19, 70]], st(K.dred, 1.6)), L([[39, 46], [41, 70]], st(K.dred, 1.6))]; } });
  human('king', '國王', 'fantasy', '國王 皇帝 君王 老國王 沒有臉的國王 魔王 國王的新衣', { kv: { 魔王: { top: K.black, skin: K.lav } }, hint: '王座 皇宮 權杖 王冠上的裂痕' }, { hat: 'crown', top: K.red, beard: K.lbrown, hair: 'old', hairC: K.lbrown, underFn: cape(K.dred) });
  human('queen', '皇后', 'fantasy', '皇后 女王 王后 邪惡皇后 壞皇后 冰雪女王 雪后', { kv: { 邪惡皇后: { top: K.purple, mood: 'angry' }, 壞皇后: { top: K.purple, mood: 'angry' }, 冰雪女王: { top: K.lblue, hairC: K.white } } }, { hat: 'crown', dress: 1, top: K.purple, hair: 'long', hairC: K.dbrown, underFn: cape(K.dred) });
  human('princess', '公主', 'fantasy', '公主 小公主 白雪公主 睡美人 灰姑娘 長髮公主 公主抱 冰雪奇緣 艾莎 公主救騎士', { kv: { 白雪公主: { top: K.blue, hairC: K.black }, 灰姑娘: { top: K.lblue }, 睡美人: { mood: 'sleep' }, 艾莎: { top: K.lblue, hairC: K.lyellow }, 冰雪奇緣: { top: K.lblue, hairC: K.lyellow } }, hint: '玻璃鞋 南瓜馬車 百年沉睡 沉睡魔咒' }, { hat: 'tiara', dress: 1, top: K.pink, hair: 'long', hairC: K.yellow });
  human('prince', '王子', 'fantasy', '王子 小王子 白馬王子 青蛙王子 被詛咒的王子 王子殿下', {}, { hat: 'crown', top: K.blue, hair: 'short', hairC: K.gold, underFn: cape(K.red, 90) });
  human('knight', '騎士', 'fantasy', '騎士 武士 勇者 勇士 戰士 劍士 士兵 軍人 黑騎士 龍騎士 屠龍勇者 迷路的勇者 無頭騎士 盔甲 英雄', { kv: { 黑騎士: { top: K.black, sleeve: K.black, bottom: K.black }, 無頭騎士: { top: K.black, sleeve: K.black, bottom: K.black }, 軍人: { top: K.green, sleeve: K.green, bottom: K.green }, 士兵: { top: K.green, sleeve: K.green, bottom: K.green } } }, { top: K.silver, sleeve: K.silver, bottom: K.gray, hair: 'none', arms: 'hold',
    propFn: function () { return [P(ell(30, 25, 18.5, 17.5, 180, 360, 10).concat([[48.5, 27], [11.5, 27]]), K.silver), P([[51.5, 55], [51.5, 30], [53, 26], [54.5, 30], [54.5, 55]], K.white), L([[48, 55], [58, 55]], st(K.brown, 1.8)), P([[2, 50], [20, 50], [20, 61], [11, 71], [2, 61]], K.blue), L([[11, 52], [11, 67]], st(K.yellow, 1.4))]; } });
  human('witch', '女巫', 'spooky', '女巫 巫婆 魔女 黑貓魔女 老巫婆 萬聖節女巫 黑魔法', { kv: { 巫婆: { skin: K.lgreen }, 老巫婆: { skin: K.lgreen } }, hint: '詛咒 魔法掃帚失控' }, { hat: 'witch', dress: 1, top: K.purple, hair: 'long', hairC: K.dgray });
  human('wizard', '魔法師', 'fantasy', '魔法師 巫師 法師 魔術師 老巫師 魔法學徒 吟遊詩人 鍊金術師 哈利波特 甘道夫 梅林 燈神', { kv: { 燈神: { skin: K.lblue, top: K.blue } }, hint: '魔法學院 變魔術 咒語 火球術' }, { hat: 'wizard', dress: 1, top: K.purple, beard: K.white, hair: 'none', arms: 'hold',
    propFn: function () { return [P(band([[53, 60], [56, 32], [54, 27]], 2.2, 2.2), K.brown)]; } });
  human('pirate', '海盜', 'fantasy', '海盜 海賊 海盜船長 船長 虎克船長 海賊王 傑克船長 水手', { kv: { 水手: { eye: 0 } }, hint: '藏寶圖 海盜船' }, { hat: 'bandana', top: K.white, bottom: K.dbrown, hair: 'none',
    propFn: function (R, o) { var s = [L([[17, 54], [43, 54]], st(K.blue, 1.6)), L([[16, 63], [44, 63]], st(K.blue, 1.6))]; if (o.eye !== 0) s.push(L([[13, 25], [47, 22]], 0.7), E(36, 29, 3.6, 3.2, K.black)); return s; } });
  human('ninja', '忍者', 'anime', '忍者 忍術 火影忍者 鳴人 卡卡西 手裡劍 隱身術 刺客', {}, { top: K.black, bottom: K.black, sleeve: K.black, skin: K.dgray, hair: 'none',
    faceFn: function () { return [P(rr(14, 22, 46, 34, 5), K.skin, NO), D(24, 28, 1.7), D(36, 28, 1.7), L([[20, 24.5], [27, 26]], 0.8), L([[40, 24.5], [33, 26]], 0.8)]; },
    propFn: function () { return [P([[46, 20], [57, 15], [55, 22], [58, 27], [46, 24]], K.red), P(star(52, 66, 5.5, 1.8, 4, 0), K.silver)]; } });
  human('astronaut', '太空人', 'scifi', '太空人 航天員 宇航員 太空漫步 登月 太空服 太空衣 太空頭盔 登陸月球 零重力', { hint: '太空站 月球基地' }, { top: K.white, bottom: K.white, sleeve: K.white, hair: 'none',
    underFn: function () { return [C(30, 25, 22, K.white), P(rr(8, 46, 52, 70, 4), K.silver)]; }, propFn: function () { return [A(30, 25, 19.5, 200, 250, st(K.lblue, 1.6)), P(rr(24, 52, 36, 60, 1.5), K.lblue), D(27, 56, 1, K.red)]; } });
  human('farmer', '農夫', 'job', '農夫 農民 種田 種菜 農場主人 園丁 牧羊人 養蜂人 漁夫 稻草人 會走路的稻草人', { kv: { 稻草人: { top: K.tan, skin: K.lyellow }, 會走路的稻草人: { top: K.tan, skin: K.lyellow } }, hint: '稻田 菜園 果園 麥田' }, { hat: 'straw', top: K.blue, bottom: K.navy, hair: 'none', arms: 'hold',
    propFn: function () { return [L([[53, 50], [53, 92]], st(K.brown, 1.6)), P([[47, 91], [59, 91], [58, 98], [48, 98]], K.silver)]; } });
  human('cowboy', '牛仔', 'job', '牛仔 西部牛仔 警長 牛仔帽 套索 馴獸師', {}, { hat: 'cowboy', top: K.red, bottom: K.blue, hair: 'short', hairC: K.brown,
    propFn: function () { return [P([[22, 45], [38, 45], [30, 53]], K.yellow)]; } });
  human('santa', '聖誕老人', 'festival', '聖誕老人 聖誕老公公 耶誕老人 聖誕老爺爺 聖誕報佳音 聖誕節 耶誕節', { hint: '煙囪 聖誕禮物' }, { hat: 'santa', top: K.red, bottom: K.red, sleeve: K.red, beard: K.white, hair: 'none',
    propFn: function () { return [Rt(15, 62, 45, 66, K.black), Rt(27, 61, 33, 67, K.gold)]; } });
  human('angel', '天使', 'fantasy', '天使 小天使 守護天使 邱比特 愛神 墮天使 長出翅膀', { kv: { 墮天使: { top: K.black, wing: K.dgray } } }, { hat: 'halo', dress: 1, top: K.white, hair: 'short', hairC: K.gold,
    underFn: function (R, o) { var c = o.wing || K.white; return [P(blob([[22, 52], [6, 34], [0, 46], [4, 62], [16, 66]]), c), P(blob([[38, 52], [54, 34], [60, 46], [56, 62], [44, 66]]), c)]; } });
  human('clown', '小丑', 'job', '小丑 丑角 馬戲團小丑 雜技演員 雜耍 街頭藝人 特技演員', { hint: '馬戲團' }, { top: K.yellow, bottom: K.blue, hair: 'twin', hairC: K.orange,
    faceFn: function (m) { return face(30, 28, 6, m || '', { my: 1.15 }); }, propFn: function () { return [P(petals(30, 45, 9, 8, 0.3), K.white), C(30, 31.2, 2.4, K.red)]; } });
  def('baby', '嬰兒', 'player', '嬰兒 寶寶 小寶寶 小嬰兒 新生兒 baby 尿布 奶嘴 外星寶寶', { w: 80, h: 90, sz: 2, live: 1, head: [0.5, 0.07, 0.62], eyes: [0.5, 0.42, 0.35], mouth: [0.5, 0.56], hand: [0.86, 0.68], kv: { 外星寶寶: { skin: K.lgreen } }, hint: '保母 搖籃 嬰兒車' }, function (R, o) {
    var sk = o.skin || K.skin;
    return [E(24, 84, 10, 6, sk), E(56, 84, 10, 6, sk), P(blob([[18, 56], [62, 56], [66, 76], [54, 88], [26, 88], [14, 76]]), o.color || K.white), E(12, 66, 6, 9, sk), E(68, 66, 6, 9, sk), C(40, 34, 27, sk), S([[38, 8], [42, 3], [47, 6], [44, 11]], 0.9)]
      .concat(face(40, 38, 7, o.mood || '', { mouth: false, blush: 1 }), [E(40, 50, 5, 3.5, K.lblue), C(40, 50, 1.6, K.pink, NO)]);
  });
  human('singer', '歌手', 'music', '歌手 歌星 明星 偶像 主唱 偶像團體 直播主 網紅 主持人 主播 記者 氣象主播 配音員 唱歌的人 演員', { kv: { 記者: { hair: 'short' }, 主播: { hair: 'short' }, 主持人: { hair: 'short' } }, hint: '演唱會 應援棒 虛擬主播' }, { top: K.purple, hair: 'long', hairC: K.dbrown, arms: 'hold',
    propFn: function () { return [P(rr(51, 47, 55, 60, 1.2), K.dgray), C(53, 44, 3.6, K.silver)]; } });
  human('painter', '畫家', 'job', '畫家 藝術家 漫畫家 插畫家 畫畫 畫圖 繪畫 美術課 動畫師 設計師 雕刻家 陶藝家', { hint: '美術館 畫架' }, { hat: 'beret', top: K.teal, hair: 'none', arms: 'hold',
    propFn: function () { return [L([[53, 57], [57, 44]], st(K.brown, 1.2)), P(blob([[0, 58], [8, 52], [18, 56], [16, 64], [6, 66]]), K.tan), D(6, 58, 1.4, K.blue), D(11, 56, 1.4, K.red)]; } });
  human('detective', '偵探', 'job', '偵探 名偵探 柯南 福爾摩斯 推理 查案 警探 密室推理 怪盜 嫌疑人 真相', { kv: { 怪盜: { top: K.white } }, hint: '指紋 不在場證明 謎團 預告信 消失的腳印' }, { hat: 'cap', hatC: K.brown, top: K.lbrown, hair: 'short', arms: 'hold',
    propFn: function () { return [L([[54, 55], [51, 62]], st(K.dbrown, 2)), C(54.5, 50, 5, K.sky, 1)]; } });
  human('mermaid', '美人魚', 'fantasy', '美人魚 人魚 小美人魚 人魚公主 美人魚公主 海上泡沫', {}, { top: K.pink, hair: 'long', hairC: K.red,
    propFn: function () { return [P(blob([[16, 66], [44, 66], [43, 80], [36, 90], [48, 99], [30, 95], [12, 99], [24, 90], [17, 80]]), K.teal), A(30, 76, 6, 30, 150, st(K.mint, 0.8))]; } });
  human('fairy', '仙女', 'fantasy', '仙女 小仙女 仙子 小仙子 精靈 小精靈 妖精 花仙子 牙仙子 樹精 精靈村 魔法少女 魔法少女變身', { kv: { 魔法少女: { top: K.pink }, 魔法少女變身: { top: K.pink } }, hint: '精靈的耳朵' }, { dress: 1, top: K.mint, hair: 'short', hairC: K.gold, arms: 'hold',
    underFn: function () { return [P(blob([[24, 50], [4, 30], [0, 44], [10, 58]]), K.lav, 0.5), P(blob([[36, 50], [56, 30], [60, 44], [50, 58]]), K.lav, 0.5)]; },
    propFn: function () { return [L([[53, 57], [56, 42]], st(K.brown, 1)), P(rp(star(56.5, 39, 4, 1.8, 5), 0.4), K.yellow)]; } });
  human('zombie', '殭屍', 'spooky', '殭屍 喪屍 活死人 僵屍 縫合怪 殭屍跳舞 科學怪人', {}, { skin: K.lgreen, top: K.gray, bottom: K.dbrown, hair: 'spiky', hairC: K.dgray, arms: 'front', mood: 'tired',
    propFn: function () { return [L([[37, 36], [44, 34]], 0.6), L([[39, 33], [40, 37.5]], 0.5), L([[42, 32.5], [43, 37]], 0.5)]; } });
  human('vampire', '吸血鬼', 'spooky', '吸血鬼 德古拉 伯爵 吸血鬼伯爵', {}, { top: K.white, bottom: K.black, sleeve: K.black, hair: 'short', hairC: K.black, skin: K.lgray,
    underFn: function () { return [P([[10, 40], [4, 34], [12, 46], [6, 97], [54, 97], [48, 46], [56, 34], [50, 40]], K.dred)]; },
    faceFn: function (m) { return face(30, 29, 6, m || '', { mouth: false }).concat([L([[25, 34], [35, 34]], 0.6), P([[26.5, 34], [28.5, 34], [27.5, 37.5]], K.white, 0.5), P([[31.5, 34], [33.5, 34], [32.5, 37.5]], K.white, 0.5)]); } });
  human('mummy', '木乃伊', 'spooky', '木乃伊 埃及木乃伊 乾屍', { hint: '繃帶' }, { skin: K.cream, top: K.cream, bottom: K.cream, sleeve: K.cream, hair: 'none', arms: 'front',
    faceFn: function () { return [L([[13, 22], [47, 18]], st(K.tan, 1.2)), L([[13, 36], [47, 33]], st(K.tan, 1.2)), D(24, 28, 1.8), D(36, 28, 1.8)]; },
    propFn: function () { return [L([[16, 52], [44, 56]], st(K.tan, 1.2)), L([[16, 64], [44, 60]], st(K.tan, 1.2)), L([[20, 82], [40, 86]], st(K.tan, 1.2))]; } });
  human('worker', '工人', 'job', '工人 建築工人 水電工 修理工 修車師傅 木匠 礦工 工程師 搬家工人 鎖匠 工地 伐木工 黑手', { hint: '工具箱 安全帽' }, { hat: 'helmet', top: K.orange, bottom: K.blue, hair: 'none', arms: 'hold',
    propFn: function () { return [L([[53, 60], [53, 40]], st(K.brown, 1.8)), P(rr(47, 34, 60, 41, 1.5), K.gray)]; } });
  human('office', '上班族', 'job', '上班族 加班的上班族 老闆 律師 秘書 業務 社畜 經理 董事長 推銷員 法官 斜槓青年 翻譯 導演', { kv: { 法官: { top: K.black } }, hint: '加班 開會' }, { top: K.navy, bottom: K.navy, hair: 'short', hairC: K.black,
    propFn: function () { return [P([[25, 45], [35, 45], [30, 50]], K.white), P([[29, 49], [31, 49], [32.5, 60], [30, 63], [27.5, 60]], K.red), P(rr(44, 64, 58, 75, 1.5), K.brown)]; } });
  human('waiter', '服務生', 'job', '服務生 店員 收銀員 管家 執事 女僕 空服員 咖啡師 售票員 外送員 快遞員 郵差', { kv: { 女僕: { dress: 1, hair: 'long', top: K.black }, 空服員: { hair: 'bun', top: K.blue } }, hint: '餐廳 咖啡廳' }, { top: K.white, bottom: K.black, hair: 'short', arms: 'hold',
    propFn: function () { return [E(53, 56, 8, 1.6, K.silver), P(ell(53, 55, 6, 6, 180, 360, 8), K.silver), D(53, 48.5, 1, K.silver)]; } });
  def('skull', '骷髏', 'spooky', '骷髏 骷髏頭 頭骨 骸骨 骷顱 骨架 人體模型 海盜旗', { w: 80, h: 84, sz: 2, hold: 1, eyes: [0.5, 0.5, 0.65], top: 0.04 }, function (R, o) {
    return [P(blob([[40, 4], [66, 12], [76, 36], [68, 58], [58, 62], [58, 80], [22, 80], [22, 62], [12, 58], [4, 36], [14, 12]]), o.color || K.white), E(27, 42, 9, 10, K.black), E(53, 42, 9, 10, K.black), P([[40, 52], [36, 60], [44, 60]], K.black), L([[31, 68], [31, 80]], 0.8), L([[40, 68], [40, 80]], 0.8), L([[49, 68], [49, 80]], 0.8)];
  });
  def('bone', '骨頭', 'spooky', '骨頭 狗骨頭 肉骨頭 化石 恐龍化石 啃骨頭', { w: 100, h: 50, sz: 1, hold: 1, kv: { 啃骨頭: { by: 'eat' } } }, function (R, o) {
    return [P(blob([[22, 19], [50, 21], [78, 19], [82, 8], [94, 8], [98, 18], [90, 25], [98, 32], [94, 42], [82, 42], [78, 31], [50, 29], [22, 31], [18, 42], [6, 42], [2, 32], [10, 25], [2, 18], [6, 8], [18, 8]], 3), K.white), A(11, 16, 4, 200, 280, st(K.lgray, 0.9)), L([[30, 23.5], [68, 23.5]], st(K.lgray, 0.9))];
  });

  // ═════════ 部件：生活用品、文具 ═════════
  def('toothbrush', '牙刷', 'daily', '牙刷 牙膏 刷牙 牙線 漱口杯 電動牙刷 牙齒 蛀牙 牙痛 牙套 拔牙', { w: 100, h: 60, sz: 1, hold: 1, eyes: [0.5, 0.43, 0.28],
    kv: { 刷牙: { by: 'hold' }, 牙膏: { v: 1 }, 牙齒: { v: 2 }, 蛀牙: { v: 2, bad: 1 }, 牙痛: { v: 2, bad: 1 }, 拔牙: { v: 2 }, 牙套: { v: 2 } } }, function (R, o) {
    if (o.v === 2) { var s = [P(blob([[30, 6], [50, 10], [70, 6], [86, 16], [82, 34], [72, 56], [62, 54], [50, 38], [38, 54], [28, 56], [18, 34], [14, 16]]), K.white)]; if (o.bad) s.push(C(66, 18, 4.5, K.dbrown, NO)); return s.concat(face(50, 26, 7, o.mood || (o.bad ? 'sad' : 'happy'), {})); }
    if (o.v === 1) return [P([[8, 18], [72, 10], [72, 50], [8, 42]], K.white), P(rr(72, 20, 90, 40, 2), K.red), L([[18, 30], [62, 30]], st(K.lblue, 3.4))];
    return [P(rr(4, 36, 70, 44, 4), o.color || K.blue), P(rr(64, 34, 94, 44, 3), K.white), P([[66, 34], [92, 34], [92, 22], [66, 22]], K.lblue), P(blob([[66, 22], [72, 12], [82, 16], [90, 10], [94, 18], [92, 22]]), K.white)];
  });
  def('mirror', '鏡子', 'daily', '鏡子 照鏡子 魔鏡 鏡中人 鏡子迷宮 手鏡 梳妝台 倒影 化妝鏡', { w: 70, h: 100, sz: 2, hold: 1, eyes: [0.5, 0.36, 0.4], kv: { 照鏡子: { by: 'hold' }, 魔鏡: { color: K.purple } }, hint: '化妝' }, function (R, o) {
    var c = o.color || K.gold;
    return [P(rr(29, 72, 41, 98, 4), c), E(35, 38, 31, 36, c), E(35, 38, 25, 30, K.sky), L([[20, 32], [30, 18]], st(K.white, 2.2)), L([[24, 46], [40, 24]], st(K.white, 1.4))];
  });
  def('pillow', '枕頭', 'daily', '枕頭 抱枕 枕頭大戰 棉被 被子 毯子 睡袋', { w: 100, h: 60, sz: 2, hold: 1, eyes: [0.5, 0.48, 0.25] }, function (R, o) {
    var c = o.color || pk(R, [K.white, K.lblue, K.lpink, K.lyellow]);
    return [P(blob([[6, 10], [50, 16], [94, 10], [88, 30], [94, 50], [50, 44], [6, 50], [12, 30]]), c), A(20, 30, 8, 300, 420, st(shade(c, 0.8), 0.8)), A(80, 30, 8, 120, 240, st(shade(c, 0.8), 0.8))];
  });
  def('sofa', '沙發', 'daily', '沙發 客廳 懶骨頭 沙發床 長沙發 單人沙發', { w: 100, h: 70, sz: 4, top: 0.56, topX: [0.2, 0.8], seat: [0.5, 0.56] }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.teal, K.orange, K.purple, K.green]), d = shade(c, 0.82);
    return [Rt(12, 60, 18, 68, K.dbrown), Rt(82, 60, 88, 68, K.dbrown), P(rr(12, 12, 88, 46, 8), d), P(rr(8, 38, 92, 60, 6), c), P(rr(0, 28, 16, 62, 6), c), P(rr(84, 28, 100, 62, 6), c), L([[50, 40], [50, 58]], st(d, 1))];
  });
  def('lamp', '檯燈', 'daily', '檯燈 燈 夜燈 立燈 桌燈 開燈 關燈 路燈 油燈 吊燈 燈光 停電 神燈 阿拉丁神燈', { w: 70, h: 100, sz: 2, kv: { 路燈: { v: 1 }, 油燈: { v: 2 }, 神燈: { v: 2 }, 阿拉丁神燈: { v: 2 }, 停電: { off: 1 }, 關燈: { off: 1 } }, hint: '停電的走廊 手電筒光' }, function (R, o) {
    if (o.v === 1) return [P([[10, 20], [30, 20], [44, 80], [0, 80]], K.lyellow, NO), Rt(46, 22, 52, 98, K.dgray), S([[49, 24], [42, 8], [24, 8]], st(K.dgray, 2.6)), P(ell(20, 18, 12, 8, 180, 360, 6).concat([[32, 18], [8, 18]]), K.dgray), E(20, 19, 6, 2, K.yellow)];
    if (o.v === 2) return [P(blob([[4, 72], [30, 60], [58, 62], [66, 72], [54, 86], [14, 86]]), K.gold), P(drop(28, 42, 10, 26), K.orange), P(drop(28, 46, 5, 14), K.yellow, NO), S([[58, 66], [68, 58], [64, 78]], st(K.gold, 2))];
    var s = [P(rr(14, 86, 56, 98, 4), K.gray), Rt(33, 44, 37, 88, K.gray), P([[16, 8], [54, 8], [66, 44], [4, 44]], o.off ? K.gray : K.lyellow)];
    if (!o.off) s.push(L([[8, 54], [2, 62]], st(K.gold, 1)), L([[62, 54], [68, 62]], st(K.gold, 1)));
    return s;
  });
  def('clock', '時鐘', 'daily', '時鐘 鬧鐘 鬧鐘響 時間 掛鐘 手錶 懷錶 計時器 碼錶 倒著走的時鐘 午夜鐘聲 午夜十二點 時差 拖延症 智慧手錶 時光機 時間停止 準時', { w: 90, h: 100, sz: 2, hold: 1, eyes: [0.5, 0.55, 0.3],
    kv: { 手錶: { v: 1 }, 智慧手錶: { v: 1, color: K.dgray }, 懷錶: { v: 2 } }, hint: '鐘塔 沙漏' }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.teal, K.orange]);
    if (o.v === 1) return [P(rr(30, 0, 60, 100, 6), K.brown), C(45, 50, 26, c), C(45, 50, 20, K.white), L([[45, 50], [45, 36]], 1.4), L([[45, 50], [55, 54]], 1.4)];
    if (o.v === 2) return [S([[45, 18], [30, 8], [14, 14], [8, 30]], st(K.gold, 1.2)), C(45, 24, 6, null, st(K.gold, 1.6)), C(45, 62, 32, K.gold), C(45, 62, 26, K.white), L([[45, 62], [45, 44]], 1.4), L([[45, 62], [58, 68]], 1.4)];
    return [C(16, 18, 11, c), C(74, 18, 11, c), L([[24, 84], [14, 98]], 2.4), L([[66, 84], [76, 98]], 2.4), C(45, 56, 38, c), C(45, 56, 30, K.white), L([[45, 56], [45, 34]], 1.6), L([[45, 56], [61, 62]], 1.6), D(45, 56, 2.2)];
  });
  def('shoe', '鞋子', 'daily', '鞋子 鞋 運動鞋 球鞋 拖鞋 涼鞋 靴子 高跟鞋 玻璃鞋 紅舞鞋 雨鞋 皮鞋 鞋帶鬆了 綁鞋帶 停不下來的舞鞋 木屐 鞋櫃 布鞋 舞鞋', { w: 100, h: 60, sz: 1, hold: 1,
    kv: { 高跟鞋: { v: 1 }, 玻璃鞋: { v: 1, color: K.lblue }, 紅舞鞋: { v: 1, color: K.red }, 停不下來的舞鞋: { v: 1, color: K.red }, 舞鞋: { v: 1, color: K.pink }, 靴子: { v: 2 }, 雨鞋: { v: 2, color: K.yellow }, 拖鞋: { v: 3 }, 涼鞋: { v: 3 }, 木屐: { v: 3, color: K.lbrown }, 皮鞋: { color: K.dbrown } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.teal, K.orange]);
    if (o.v === 1) return [P([[6, 8], [18, 6], [40, 34], [84, 38], [96, 50], [92, 54], [40, 52], [20, 26], [14, 56], [8, 56]], c), E(80, 44, 8, 3, shade(c, 1.3), NO), L([[12, 8], [16, 14]], st(shade(c, 0.7), 0.8))];
    if (o.v === 2) return [P([[22, 2], [52, 2], [54, 34], [86, 38], [96, 50], [96, 56], [18, 56]], c), Rt(18, 52, 96, 58, K.dbrown), Rt(20, 2, 54, 10, shade(c, 0.85))];
    if (o.v === 3) return [P(blob([[4, 44], [20, 36], [80, 36], [96, 44], [80, 52], [20, 52]]), K.tan), P(ell(62, 44, 20, 18, 180, 360, 8).concat([[82, 44], [42, 44]]), c), L([[52, 30], [72, 30]], st(shade(c, 1.3), 1))];
    return [P(blob([[6, 22], [30, 16], [52, 30], [90, 34], [96, 46], [90, 52], [8, 52], [4, 40]]), c), P(rr(4, 46, 96, 56, 4), K.white), L([[30, 22], [40, 32]], st(K.white, 1.2)), L([[38, 20], [46, 30]], st(K.white, 1.2))];
  });
  def('sock', '襪子', 'daily', '襪子 聖誕襪 襪子破洞 長襪 毛襪 一雙襪子', { w: 64, h: 100, sz: 1, hold: 1, kv: { 聖誕襪: { color: K.red, xmas: 1 }, 襪子破洞: { hole: 1 } } }, function (R, o) {
    var c = o.color || pk(R, [K.blue, K.green, K.purple, K.orange]), s = [P(blob([[14, 6], [42, 6], [42, 56], [58, 70], [56, 90], [36, 94], [12, 78], [12, 56]]), c), P(rr(10, 2, 46, 18, 3), K.white)];
    if (o.hole) s.push(E(44, 80, 5, 4, K.skin)); else s.push(L([[14, 36], [42, 36]], st(K.white, 2)), L([[14, 46], [42, 46]], st(K.white, 2)));
    if (o.xmas) s.push(P(rp(star(28, 66, 7, 3, 5), 0.6), K.yellow));
    return s;
  });
  def('shirt', '衣服', 'daily', '衣服 T恤 上衣 外套 毛衣 睡衣 雨衣 背心 襯衫 洋裝 裙子 婚紗 褲子 衣架 衣櫃 晾衣服 穿衣服 羽絨外套 浴衣 和服 隱形斗篷 斗篷 披風 新衣服 紅斗篷 森林裡的紅斗篷', { w: 100, h: 90, sz: 2, hold: 1,
    kv: { 洋裝: { v: 1 }, 裙子: { v: 1 }, 婚紗: { v: 1, color: K.white }, 褲子: { v: 2, color: K.blue }, 雨衣: { color: K.yellow }, 浴衣: { v: 1, color: K.lblue }, 和服: { v: 1, color: K.red }, 斗篷: { v: 3 }, 披風: { v: 3, color: K.red }, 隱形斗篷: { v: 3, color: K.lgray }, 紅斗篷: { v: 3, color: K.red }, 森林裡的紅斗篷: { v: 3, color: K.red } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.green, K.yellow, K.teal]);
    if (o.v === 1) return [P([[36, 4], [64, 4], [66, 32], [92, 86], [8, 86], [34, 32]], c), L([[34, 32], [66, 32]], st(shade(c, 0.8), 1.2)), L([[38, 4], [40, 0]], 1), L([[62, 4], [60, 0]], 1)];
    if (o.v === 2) return [P([[22, 4], [78, 4], [86, 88], [58, 88], [50, 30], [42, 88], [14, 88]], c), Rt(22, 4, 78, 12, shade(c, 0.8)), D(50, 8, 1.6, K.gold)];
    if (o.v === 3) return [P([[38, 4], [62, 4], [90, 86], [50, 80], [10, 86]], c), P([[34, 4], [66, 4], [60, 14], [40, 14]], shade(c, 0.8)), D(50, 9, 2.4, K.gold)];
    return [P([[30, 6], [42, 12], [58, 12], [70, 6], [96, 24], [84, 40], [74, 34], [74, 86], [26, 86], [26, 34], [16, 40], [4, 24]], c), A(50, 6, 9, 20, 160, st(shade(c, 0.7), 1)), L([[26, 74], [74, 74]], st(shade(c, 0.85), 1))];
  });
  def('money', '錢', 'thing', '錢 硬幣 鈔票 金幣 零錢 數錢 存錢 錢包 薪水 發財 有錢人 金元寶 元寶 財富 中樂透 樂透 賺錢 一塊錢', { w: 100, h: 72, sz: 1, hold: 1,
    kv: { 錢包: { v: 2 }, 金元寶: { v: 1 }, 元寶: { v: 1 }, 金幣: { v: 3 }, 硬幣: { v: 3 }, 零錢: { v: 3 }, 一塊錢: { v: 3 } } }, function (R, o) {
    if (o.v === 1) return [E(50, 30, 22, 16, K.gold), P(blob([[4, 26], [22, 40], [50, 44], [78, 40], [96, 26], [88, 56], [50, 68], [12, 56]]), K.gold), A(50, 46, 30, 20, 160, st(K.orange, 1))];
    if (o.v === 2) return [P(rr(8, 14, 92, 66, 6), K.brown), P(rr(48, 26, 96, 52, 6), K.dbrown), C(82, 39, 3.4, K.gold), P(rot(rr(16, 4, 60, 22, 2), 38, 13, -6), K.lgreen)];
    if (o.v === 3) return [E(30, 58, 22, 9, K.gold), Rt(8, 46, 52, 58, K.gold), E(30, 46, 22, 9, K.gold), C(68, 34, 22, K.gold), C(68, 34, 15, null, st(K.orange, 1.2)), P(rp(star(68, 34, 7, 3, 5), 0.5), K.orange, NO)];
    return [P(rot(rr(30, 8, 96, 46, 3), 63, 27, -8), K.lgreen), E(63, 27, 10, 8, K.green, NO), C(28, 50, 19, K.gold), C(28, 50, 12, null, st(K.orange, 1.2))];
  });
  def('key', '鑰匙', 'thing', '鑰匙 鑰匙圈 魔法鑰匙 生鏽的鑰匙 鑰匙孔 開鎖 備用鑰匙', { w: 100, h: 50, sz: 1, hold: 1, kv: { 生鏽的鑰匙: { color: K.brown }, 魔法鑰匙: { color: K.lav } } }, function (R, o) {
    var c = o.color || K.gold;
    return [Rt(30, 21, 92, 29, c), P([[70, 28], [77, 28], [77, 40], [70, 40]], c), P([[82, 28], [89, 28], [89, 36], [82, 36]], c), C(20, 25, 17, c), C(20, 25, 6, K.paper)];
  });
  def('lock', '鎖', 'thing', '鎖 鎖頭 大鎖 密碼鎖 指紋鎖 上鎖 鎖住 保險箱', { w: 70, h: 90, sz: 1, hold: 1, kv: { 保險箱: { v: 1 } }, hint: '鐵鍊' }, function (R, o) {
    if (o.v === 1) return [P(rr(4, 10, 66, 84, 4), K.gray), P(rr(10, 16, 60, 78, 3), K.silver), C(35, 47, 13, K.gray), L([[35, 47], [35, 36]], 1.6), Rt(8, 84, 16, 88, K.dgray), Rt(54, 84, 62, 88, K.dgray)];
    return [A(35, 36, 18, 180, 360, st(K.gray, 3.2)), L([[17, 36], [17, 42]], st(K.gray, 3.2)), L([[53, 36], [53, 42]], st(K.gray, 3.2)), P(rr(8, 38, 62, 88, 6), o.color || K.gold), C(35, 58, 5, K.black), P([[33, 60], [37, 60], [38.5, 72], [31.5, 72]], K.black)];
  });
  def('bag', '書包', 'school', '書包 背包 後背包 包包 手提包 登山包 購物袋 紙袋 塑膠袋 環保袋 提袋', { w: 80, h: 90, sz: 1, hold: 1,
    kv: { 手提包: { v: 1 }, 包包: { v: 1 }, 購物袋: { v: 2 }, 紙袋: { v: 2, color: K.tan }, 塑膠袋: { v: 2, color: K.white }, 環保袋: { v: 2, color: K.green }, 提袋: { v: 2 } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.yellow, K.teal]);
    if (o.v === 1) return [A(40, 34, 16, 180, 360, st(K.dbrown, 2.4)), P(rp([[14, 34], [66, 34], [74, 86], [6, 86]], 4), c), Rt(34, 40, 46, 48, K.gold)];
    if (o.v === 2) return [P([[12, 28], [68, 28], [72, 88], [8, 88]], c), A(28, 30, 8, 180, 360, st(K.dbrown, 1.4)), A(52, 30, 8, 180, 360, st(K.dbrown, 1.4))];
    return [A(40, 20, 12, 180, 360, st(shade(c, 0.7), 3)), P(rr(8, 18, 72, 88, 12), c), P(ell(40, 18, 32, 26, 0, 180, 10), shade(c, 0.85)), P(rr(20, 56, 60, 80, 5), shade(c, 0.85)), D(40, 44, 2.2, K.gold)];
  });
  def('fridge', '冰箱', 'daily', '冰箱 冰箱裡的怪聲 打開冰箱 冷凍庫 冰櫃', { w: 60, h: 100, sz: 5, eyes: [0.45, 0.22, 0.4] }, function (R, o) {
    return [P(rr(4, 2, 56, 98, 5), o.color || K.white), L([[4, 36], [56, 36]], 1), Rt(45, 14, 49, 28, K.gray), Rt(45, 44, 49, 66, K.gray), C(18, 18, 3.4, K.red), P(rr(12, 50, 26, 62, 1), K.lyellow)];
  });
  def('tv', '電視', 'daily', '電視 電視機 看電視 螢幕 遙控器 找不到遙控器 電視節目 卡通 追劇 新聞 電影 恐怖片 看卡通', { w: 100, h: 84, sz: 4, eyes: [0.5, 0.48, 0.3], kv: { 遙控器: { v: 1 }, 找不到遙控器: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P(rr(34, 4, 66, 82, 12), K.dgray), C(50, 18, 6, K.red), C(42, 36, 4, K.lgray), C(58, 36, 4, K.lgray), C(42, 51, 4, K.lgray), C(58, 51, 4, K.lgray), Rt(42, 62, 58, 68, K.lgray)];
    return [L([[50, 12], [34, 0]], 1.2), L([[50, 12], [66, 0]], 1.2), Rt(40, 72, 60, 82, K.dgray), P(rr(4, 12, 96, 74, 5), K.dgray), P(rr(10, 18, 90, 68, 3), K.sky), L([[18, 26], [28, 26]], st(K.white, 1.8))];
  });
  def('computer', '電腦', 'thing', '電腦 筆電 筆記型電腦 打字 鍵盤 滑鼠 平板 網購 網路 程式設計師 程式碼 駭客 電腦病毒 上網 寫程式 打字機 人工智慧 雲端 無線網路 視訊會議 電子書', { w: 100, h: 70, sz: 2, hold: 1, eyes: [0.5, 0.36, 0.3], kv: { 平板: { v: 1 }, 電子書: { v: 1 }, 打字機: { v: 2 } } }, function (R, o) {
    if (o.v === 1) return [P(rr(20, 2, 80, 68, 6), K.dgray), P(rr(25, 8, 75, 58, 2), K.sky), C(50, 63, 2.4, K.lgray)];
    if (o.v === 2) return [P(rr(26, 4, 74, 30, 2), K.white), P([[4, 64], [96, 64], [88, 26], [12, 26]], K.dgray), D(26, 40, 3, K.lgray), D(40, 40, 3, K.lgray), D(54, 40, 3, K.lgray), D(68, 40, 3, K.lgray), Rt(30, 52, 70, 57, K.lgray)];
    return [P(rr(14, 4, 86, 48, 3), K.dgray), P(rr(19, 9, 81, 43, 2), K.sky), P([[4, 64], [96, 64], [86, 48], [14, 48]], K.silver), Rt(42, 55, 58, 60, K.lgray)];
  });
  def('phone', '手機', 'thing', '手機 智慧型手機 滑手機 自拍 自拍棒 視訊 沒電的手機 邊走邊滑手機 電話 打電話 電話亭 對講機 半夜的電話 傳訊息 簡訊 講電話', { w: 50, h: 100, sz: 1, hold: 1,
    kv: { 滑手機: { by: 'hold' }, 自拍: { by: 'hold' }, 邊走邊滑手機: { by: 'hold' }, 打電話: { by: 'hold' }, 講電話: { by: 'hold' }, 電話: { v: 1 }, 半夜的電話: { v: 1 }, 電話亭: { v: 1 }, 沒電的手機: { dead: 1 } } }, function (R, o) {
    if (o.v === 1) return [P(rr(2, 50, 48, 96, 6), K.red), P(band([[6, 44], [14, 34], [36, 34], [44, 44]], 10, 10), K.red), C(25, 72, 12, K.white), C(25, 72, 4, K.red)];
    return [P(rr(4, 2, 46, 98, 7), K.dgray), P(rr(8, 12, 42, 84, 2), o.dead ? K.dgray : K.sky), C(25, 91, 3, K.lgray), Rt(19, 6, 31, 8, K.black)];
  });
  def('camera', '相機', 'thing', '相機 照相機 拍照 照相 攝影 攝影師 拍立得 監視器 單眼相機 數位相機 拍照留念', { w: 100, h: 72, sz: 1, hold: 1, kv: { 拍照: { by: 'hold' }, 照相: { by: 'hold' }, 拍立得: { color: K.white } } }, function (R, o) {
    var c = o.color || K.dgray;
    return [P(rr(16, 8, 40, 22, 3), c), P(rr(4, 18, 96, 68, 6), c), C(54, 43, 19, K.gray), C(54, 43, 12, K.navy), C(49, 38, 3.4, K.white, NO), Rt(78, 24, 88, 31, K.lyellow)];
  });
  def('scissors', '剪刀', 'school', '剪刀 剪頭髮 理髮師 剪紙 剪刀石頭布 猜拳 美髮師 理髮廳 剪指甲 指甲剪', { w: 100, h: 70, sz: 1, hold: 1, kv: { 剪頭髮: { by: 'hold' }, 剪紙: { by: 'hold' } } }, function (R, o) {
    var c = o.color || K.red;
    return [P([[30, 22], [97, 52], [94, 57], [30, 28]], K.silver), P([[30, 48], [97, 18], [94, 13], [30, 42]], K.silver), C(20, 18, 14, c), C(20, 18, 7, K.paper), C(20, 52, 14, c), C(20, 52, 7, K.paper), D(63, 35, 2.2)];
  });
  def('pencil', '鉛筆', 'school', '鉛筆 原子筆 自動鉛筆 筆 蠟筆 彩色筆 螢光筆 寫字 寫作業 交作業 抄筆記 斷掉的鉛筆 削鉛筆機 鉛筆盒 作家 寫日記 寫功課 寫信 羽毛筆 毛筆 簽名 畫筆', { w: 100, h: 30, sz: 1, hold: 1,
    kv: { 寫字: { by: 'hold' }, 寫作業: { by: 'hold' }, 抄筆記: { by: 'hold' }, 寫日記: { by: 'hold' }, 寫功課: { by: 'hold' }, 蠟筆: { color: K.red, v: 1 }, 彩色筆: { color: K.blue, v: 1 }, 螢光筆: { color: K.lyellow, v: 1 }, 原子筆: { color: K.blue, v: 1 }, 斷掉的鉛筆: { broke: 1 }, 羽毛筆: { v: 2 }, 毛筆: { v: 3 } } }, function (R, o) {
    var c = o.color || K.yellow;
    if (o.v === 1) return [P(rr(4, 6, 80, 24, 4), c), P([[80, 8], [96, 15], [80, 22]], shade(c, 0.8)), Rt(14, 6, 22, 24, K.white)];
    if (o.v === 2) return [P(blob([[20, 26], [40, 10], [70, 2], [98, 2], [80, 12], [50, 22]]), K.white), L([[4, 29], [30, 21]], st(K.dgray, 1.4)), L([[36, 18], [86, 4]], st(K.lgray, 0.8))];
    if (o.v === 3) return [Rt(4, 11, 70, 19, K.brown), P([[70, 8], [84, 8], [98, 15], [84, 22], [70, 22]], K.black), Rt(66, 9, 72, 21, K.gold)];
    var s = [P([[16, 6], [80, 6], [80, 24], [16, 24]], c), P(rr(2, 6, 16, 24, 3), K.pink), Rt(12, 6, 18, 24, K.silver), L([[18, 15], [80, 15]], st(shade(c, 0.8), 0.7))];
    if (!o.broke) s.push(P([[80, 6], [98, 15], [80, 24]], K.tan), P([[93, 12.5], [98, 15], [93, 17.5]], K.black)); else s.push(P([[80, 6], [84, 10], [80, 14], [84, 19], [80, 24]], K.tan));
    return s;
  });
  def('paper', '考卷', 'school', '考卷 試卷 考試 作業 功課 成績單 考一百分 發考卷 紙條 傳紙條 紙 信紙 報告 作文 期末考 段考 模擬考 課堂小考 考滿分 獎狀 畢業證書 證書 臨時抱佛腳 背課文 筆記', { w: 80, h: 100, sz: 1, hold: 1,
    kv: { 獎狀: { v: 1 }, 畢業證書: { v: 1 }, 證書: { v: 1 }, 考一百分: { good: 1 }, 考滿分: { good: 1 } }, hint: '不及格' }, function (R, o) {
    if (o.v === 1) return [P(rr(4, 10, 76, 90, 2), K.cream), P(rr(9, 15, 71, 85, 1), null, st(K.gold, 1.2)), L([[18, 32], [62, 32]], st(K.lgray, 1.6)), L([[18, 44], [62, 44]], st(K.lgray, 1.6)), P([[50, 76], [46, 92], [52, 88], [56, 94], [58, 78]], K.red), C(56, 70, 9, K.red)];
    var s = [P(rr(6, 4, 74, 96, 2), K.white)];
    [22, 36, 50, 64, 78].forEach(function (y) { s.push(L([[14, y], [50, y]], st(K.lgray, 1.4))); });
    if (o.good) s.push(E(40, 50, 30, 36, null, st(K.red, 2)));
    else s.push(L([[54, 22], [58, 26], [66, 16]], st(K.red, 1.4)), L([[54, 50], [58, 54], [66, 44]], st(K.red, 1.4)));
    return s;
  });
  def('eraser', '橡皮擦', 'school', '橡皮擦 擦布 擦掉 立可白 修正帶 修正液', { w: 100, h: 60, sz: 1, hold: 1, eyes: [0.3, 0.5, 0.24] }, function (R, o) {
    return [P(rot(rr(10, 16, 90, 46, 4), 50, 31, -8), K.white), P(rot(rr(44, 14, 90, 48, 2), 50, 31, -8), o.color || K.blue), D(14, 54, 1.6, K.lgray), D(22, 56, 1.2, K.lgray)];
  });
  def('ruler', '尺', 'school', '尺 直尺 三角板 量角器 捲尺 量身高 測量 尺規', { w: 100, h: 30, sz: 1, hold: 1, kv: { 三角板: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P([[6, 2], [6, 28], [60, 28]], K.lblue), P([[14, 14], [14, 24], [34, 24]], K.paper), L([[6, 8], [10, 8]], 0.6)];
    var t = [];
    for (var x = 10; x <= 90; x += 8) t.push([x, 6], [x, x % 16 === 10 ? 15 : 11], [x, 6]);
    return [P(rr(2, 6, 98, 26, 2), o.color || K.lyellow), L(t, 0.6), D(88, 20, 1.4, K.tan)];
  });
  def('blackboard', '黑板', 'school', '黑板 粉筆 黑板擦 寫黑板 教室 講台 課表 粉筆灰 白板 數學 國文 英文 歷史 地理 化學 物理 生物 自然課 數學課 開班會 空無一人的教室 音樂教室 公式 算數', { w: 100, h: 76, sz: 5, place: 1, kv: { 白板: { color: K.white } }, hint: '補習班' }, function (R, o) {
    var c = o.color || K.dgreen, ink = c === K.white ? K.blue : K.white;
    return [P(rr(2, 2, 98, 66, 2), K.brown), Rt(6, 6, 94, 62, c), S([[14, 22], [22, 14], [30, 22], [38, 14], [46, 22]], st(ink, 1)), C(70, 26, 9, null, st(ink, 1)), P([[16, 52], [30, 34], [44, 52]], null, st(ink, 1)), L([[56, 46], [84, 46]], st(ink, 1)), Rt(10, 66, 90, 71, K.brown), Rt(60, 63, 70, 66, K.white)];
  });
  def('globe', '地球儀', 'school', '地球儀 地球 世界 地理課 全世界 環遊世界 地球暖化 世界和平 愛地球 環保', { w: 80, h: 100, sz: 2, eyes: [0.5, 0.42, 0.4],
    kv: { 地球: { v: 1 }, 全世界: { v: 1 }, 地球暖化: { v: 1, mood: 'sick' }, 愛地球: { v: 1, mood: 'happy' }, 世界和平: { v: 1 }, 環保: { v: 1 } } }, function (R, o) {
    var s = [C(40, 42, 33, K.lblue), P(blob([[22, 22], [38, 18], [44, 32], [34, 44], [20, 38]]), K.green, NO), P(blob([[46, 48], [62, 42], [68, 58], [54, 70], [44, 60]]), K.green, NO), P(blob([[52, 16], [62, 14], [64, 24], [56, 26]]), K.green, NO)];
    if (o.v) return mv(o.mood ? s.concat(face(40, 40, 8, o.mood, {})) : s, 0, 8);
    return [P(rr(20, 90, 60, 98, 3), K.brown), Rt(38, 76, 42, 90, K.brown), S(ell(40, 42, 38, 38, 110, 250, 8), st(K.brown, 2))].concat(s);
  });
  def('bell', '鈴鐺', 'thing', '鈴鐺 鐘聲 鈴聲 手搖鈴 門鈴 按電鈴 雪橇鈴鐺 風鈴 鐘 敲鐘 叮噹 聖誕鈴鐺 上課鐘', { w: 80, h: 90, sz: 1, hold: 1 }, function (R, o) {
    var c = o.color || K.gold;
    return [A(40, 12, 6, 180, 360, 1.4), C(40, 82, 6, c), P(ell(40, 44, 26, 32, 180, 360, 10).concat([[70, 74], [10, 74]]), c), P(rr(4, 70, 76, 80, 4), c), S([[26, 30], [24, 50]], st(K.white, 1.6))];
  });
  def('trashcan', '垃圾桶', 'daily', '垃圾桶 垃圾 倒垃圾 撿垃圾 資源回收 滿出來的垃圾桶 回收桶 垃圾袋 丟垃圾 清道夫 清潔員 太空垃圾', { w: 70, h: 90, sz: 2, inside: [0.14, 0.2, 0.86, 0.9, 'peek'], kv: { 滿出來的垃圾桶: { full: 1 }, 垃圾袋: { v: 1 } } }, function (R, o) {
    var c = o.color || K.gray;
    if (o.v === 1) return [P(blob([[12, 40], [30, 30], [58, 36], [64, 70], [50, 88], [16, 86], [6, 66]]), K.black), P([[30, 32], [26, 16], [36, 24], [44, 14], [42, 32]], K.black), L([[30, 30], [42, 30]], st(K.yellow, 1.4))];
    var s = back([E(35, 20, 27, 5, shade(c, 0.6))]).concat([P([[8, 20], [62, 20], [56, 88], [14, 88]], c), L([[24, 30], [26, 80]], st(shade(c, 0.75), 1)), L([[35, 30], [35, 80]], st(shade(c, 0.75), 1)), L([[46, 30], [44, 80]], st(shade(c, 0.75), 1))]);
    if (o.full) s.push(P(blob([[10, 20], [22, 6], [40, 10], [56, 2], [64, 18]]), K.lgreen), P(drop(50, 8, 8, 12), K.yellow));
    return s;
  });
  def('broom', '掃把', 'daily', '掃把 掃帚 掃地 飛天掃帚 魔法掃帚 大掃除 拖把 拖地 魔法掃帚失控 打掃 打掃時間 畚箕', { w: 100, h: 40, sz: 2, hold: 1, seat: [0.4, 0.5], kv: { 掃地: { by: 'hold' }, 拖地: { by: 'hold' }, 打掃: { by: 'hold' }, 大掃除: { by: 'hold' } } }, function (R, o) {
    return [L([[2, 14], [68, 21]], st(K.brown, 2.6)), P([[66, 14], [98, 4], [98, 38], [66, 28]], K.tan), Rt(62, 14, 69, 28, K.red), L([[74, 21], [96, 13]], st(K.gold, 0.8)), L([[74, 23], [96, 31]], st(K.gold, 0.8))];
  });
  def('bucket', '水桶', 'daily', '水桶 桶子 臉盆 澆水壺 澆花 澆水 提水 沙桶', { w: 100, h: 80, sz: 1, hold: 1, inside: [0.22, 0.3, 0.78, 0.92, 'peek'], kv: { 澆水壺: { v: 1 }, 澆花: { v: 1, by: 'hold' }, 澆水: { v: 1, by: 'hold' } } }, function (R, o) {
    var c = o.color || pk(R, [K.lblue, K.red, K.yellow, K.green]);
    if (o.v === 1) return [A(30, 44, 14, 180, 270, st(shade(c, 0.7), 3)), P(rr(16, 34, 60, 78, 6), c), P([[56, 50], [92, 22], [96, 28], [60, 64]], c), E(94, 24, 4, 6, shade(c, 0.8)), P(drop(86, 44, 4, 7), K.lblue, 0.4)];
    return back([E(50, 26, 28, 6, shade(c, 0.65))]).concat([A(50, 28, 28, 180, 360, 1.2), P([[22, 26], [78, 26], [70, 76], [30, 76]], c), S(ell(50, 26, 28, 6, 0, 180, 8), st(INK, 0.9))]);
  });
  def('toilet', '馬桶', 'daily', '馬桶 廁所 上廁所 衛生紙 面紙 衛生紙捲 蹲廁所 公廁 沖馬桶', { w: 70, h: 90, sz: 3, kv: { 衛生紙: { v: 1 }, 面紙: { v: 2 }, 衛生紙捲: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [Rt(10, 30, 60, 74, K.white), E(35, 74, 25, 9, K.white), E(35, 30, 25, 9, K.white), E(35, 30, 8, 3, K.lgray), P([[60, 70], [66, 88], [56, 86]], K.white)];
    if (o.v === 2) return [P(rr(6, 46, 64, 84, 4), K.lblue), P(blob([[26, 48], [30, 26], [40, 18], [44, 32], [46, 48]]), K.white), L([[14, 70], [56, 70]], st(K.white, 1))];
    return [P(rr(10, 4, 60, 34, 4), K.white), Rt(46, 10, 54, 14, K.silver), P([[8, 48], [62, 48], [52, 78], [18, 78]], K.white), Rt(22, 76, 48, 88, K.white), E(35, 46, 30, 8, K.white), E(35, 46, 22, 5, K.lblue)];
  });
  def('bathtub', '浴缸', 'daily', '浴缸 洗澡 泡泡浴 浴室 蓮蓬頭 肥皂 沐浴乳 洗髮精 洗手 洗臉 溫泉 澡盆 泡泡澡', { w: 100, h: 70, sz: 4, inside: [0.08, 0.42, 0.92, 0.8, 'peek'], kv: { 肥皂: { v: 1 }, 洗手: { v: 1 }, 洗臉: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P(rr(16, 22, 84, 58, 14), K.lpink), P(cloud(30, 20, 30, 18), K.white), P(cloud(60, 14, 22, 14), K.white), C(80, 12, 5, K.white)];
    return back([E(50, 30, 44, 6, K.sky), P(cloud(34, 26, 34, 18), K.white), P(cloud(64, 24, 28, 16), K.white)]).concat([L([[90, 30], [90, 6], [80, 6], [80, 12]], st(K.silver, 2.2)), P(rr(4, 30, 96, 60, 12), K.white), C(16, 64, 4.5, K.gold), C(84, 64, 4.5, K.gold)]);
  });
  def('window', '窗戶', 'daily', '窗戶 窗簾 窗外 窗外的人影 窗台 窗 陽台 窗邊 落地窗', { w: 90, h: 90, sz: 4, place: 1, inside: [0.12, 0.12, 0.88, 0.88, 'over'] }, function (R, o) {
    var c = o.color || K.pink;
    return [P(rr(4, 4, 86, 86, 3), K.white), Rt(10, 10, 80, 80, K.sky), L([[45, 8], [45, 82]], 2), L([[8, 45], [82, 45]], 2), P([[2, 0], [28, 0], [16, 40], [24, 90], [2, 90]], c), P([[88, 0], [62, 0], [74, 40], [66, 90], [88, 90]], c)];
  });
  def('door', '門', 'daily', '門 大門 敲門 開門 關門 門口 房門 傳送門 禁忌之門 秘密通道 自己打開的門 任意門 半夜敲門 木門 秘密房間', { w: 60, h: 100, sz: 5, place: 1, kv: { 傳送門: { color: K.purple, glow: 1 }, 任意門: { color: K.pink }, 禁忌之門: { color: K.dred } } }, function (R, o) {
    var c = o.color || K.brown, s = [P(rr(4, 4, 56, 98, 3), c), P(rr(12, 12, 48, 46, 2), shade(c, 1.2), NO), P(rr(12, 54, 48, 90, 2), shade(c, 1.2), NO), C(46, 56, 3, K.gold)];
    if (o.glow) s.push(S(spiral(30, 50, 18, 2.5, 30), st(K.lav, 1.6)));
    return s;
  });
  def('candle', '蠟燭', 'festival', '蠟燭 吹蠟燭 燭光 生日蠟燭 燭台 點蠟燭 許願 燭火', { w: 50, h: 100, sz: 1, hold: 1, kv: { 吹蠟燭: { by: 'hold' } } }, function (R, o) {
    var c = o.color || pk(R, [K.white, K.pink, K.lblue, K.lyellow]);
    return [P(drop(25, 16, 11, 22), K.orange), P(drop(25, 20, 5, 11), K.yellow, NO), L([[25, 26], [25, 32]], 0.8), P(rr(12, 32, 38, 96, 2), c), P(blob([[12, 34], [20, 34], [19, 46], [15, 50], [12, 44]]), c, NO)];
  });
  def('vase', '花瓶', 'daily', '花瓶 插花 盆栽 花藝師 花束 一束花 康乃馨 送花 花盆 花店', { w: 60, h: 100, sz: 2, hold: 1, kv: { 盆栽: { pot: 1 }, 花盆: { pot: 1 }, 康乃馨: { flower: K.pink } } }, function (R, o) {
    var f = o.flower, s = [L([[30, 54], [20, 26]], st(K.green, 1.2)), L([[30, 54], [40, 20]], st(K.green, 1.2)), L([[30, 54], [31, 34]], st(K.green, 1.2)), C(20, 24, 7.5, f || K.red), C(40, 18, 7.5, f || K.yellow), C(31, 33, 6.5, f || K.pink)];
    if (o.pot) s.push(P([[12, 56], [48, 56], [42, 98], [18, 98]], K.lbrown), Rt(10, 52, 50, 60, K.brown));
    else s.push(P(blob([[20, 52], [40, 52], [50, 72], [42, 98], [18, 98], [10, 72]]), o.color || K.blue));
    return s;
  });
  def('photo', '照片', 'thing', '照片 相片 相框 合照 回憶 全家福 靈異照片 明信片 畢業紀念冊 會動的畫像 畫像 畫作 名畫 蒙娜麗莎 海報 圖畫', { w: 100, h: 84, sz: 2, hold: 1,
    kv: { 靈異照片: { ghost: 1 }, 會動的畫像: { v: 1 }, 畫像: { v: 1 }, 名畫: { v: 1 }, 蒙娜麗莎: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P(rr(10, 2, 90, 82, 2), K.gold), Rt(18, 10, 82, 74, K.dgreen), C(50, 34, 12, K.skin), P(ell(50, 74, 20, 22, 180, 360, 8), K.dbrown), P(ell(50, 32, 13, 14, 180, 360, 6).concat([[63, 46], [60, 32], [40, 32], [37, 46]]), K.dbrown)];
    var s = [P(rot(rr(8, 8, 92, 78, 2), 50, 43, -5), K.white), P(rot(rr(16, 16, 84, 62, 1), 50, 43, -5), K.sky), P(rot([[18, 60], [40, 32], [56, 52], [66, 40], [82, 60]], 50, 43, -5), K.green), C(68, 28, 5, K.yellow)];
    if (o.ghost) s.push(P(blob([[40, 24], [48, 30], [48, 50], [32, 50], [32, 30]]), K.white, 0.5), D(37, 34, 1, K.black), D(43, 34, 1, K.black));
    return s;
  });
  def('ring', '戒指', 'thing', '戒指 婚戒 鑽戒 求婚 魔法戒指 訂婚 結婚戒指', { w: 80, h: 90, sz: 1, hold: 1, kv: { 魔法戒指: { gem: K.purple } } }, function (R, o) {
    return [C(40, 60, 27, o.color || K.gold), C(40, 60, 20, K.paper), P([[28, 22], [52, 22], [60, 32], [40, 50], [20, 32]], o.gem || K.lblue), L([[20, 32], [60, 32]], 0.7), L([[34, 22], [40, 32], [46, 22]], 0.7)];
  });
  def('gem', '寶石', 'fantasy', '寶石 鑽石 水晶 紅寶石 藍寶石 綠寶石 寶石項鍊 項鍊 珠寶 魔法石 能量石 礦石', { w: 90, h: 80, sz: 1, hold: 1,
    kv: { 紅寶石: { color: K.red }, 綠寶石: { color: K.green }, 藍寶石: { color: K.blue }, 寶石項鍊: { neck: 1 }, 項鍊: { neck: 1 } } }, function (R, o) {
    var s = [P([[20, 6], [70, 6], [88, 28], [45, 76], [2, 28]], o.color || K.lblue), L([[2, 28], [88, 28]], 0.8), L([[20, 6], [32, 28], [45, 76], [58, 28], [70, 6]], 0.8), L([[24, 12], [28, 20]], st(K.white, 1.6))];
    if (o.neck) s.unshift(S([[6, 0], [14, 28], [45, 40], [76, 28], [84, 0]], st(K.gold, 1)));
    return s;
  });
  def('teapot', '茶壺', 'daily', '茶壺 水壺 熱水壺 泡茶 茶 烏龍茶 茶具 下午茶 保溫瓶 抹茶', { w: 100, h: 80, sz: 2, hold: 1, eyes: [0.48, 0.62, 0.24], kv: { 保溫瓶: { v: 1 } } }, function (R, o) {
    var c = o.color || pk(R, [K.teal, K.white, K.red, K.lblue]);
    if (o.v === 1) return [P(rr(34, 10, 66, 78, 6), c), P(rr(32, 2, 68, 14, 3), K.dgray), Rt(34, 30, 66, 38, shade(c, 0.8))];
    return [A(18, 50, 13, 90, 270, st(shade(c, 0.75), 3)), P([[72, 46], [96, 22], [99, 27], [80, 62]], c), E(48, 52, 32, 26, c), P(ell(48, 28, 16, 8, 180, 360, 6).concat([[64, 28], [32, 28]]), shade(c, 0.85)), C(48, 18, 4, shade(c, 0.85))];
  });
  def('pot', '鍋子', 'daily', '鍋子 鍋 火鍋 煮湯 湯 味噌湯 酸辣湯 玉米濃湯 關東煮 麻辣燙 壽喜燒 電鍋 平底鍋 炒鍋 煮 煎 炒 圍爐 坩堝 魔藥鍋 巫婆的鍋 喝湯', { w: 100, h: 70, sz: 2, hold: 1, inside: [0.14, 0.34, 0.86, 0.9, 'peek'],
    kv: { 平底鍋: { v: 1 }, 煎: { v: 1 }, 坩堝: { cauldron: 1 }, 魔藥鍋: { cauldron: 1 }, 巫婆的鍋: { cauldron: 1 } } }, function (R, o) {
    if (o.v === 1) return [P(rr(70, 34, 99, 42, 3), K.dgray), E(38, 40, 36, 15, K.dgray), E(38, 38, 30, 11, K.gray), E(34, 37, 9, 6, K.white), C(36, 37, 3.4, K.yellow)];
    if (o.cauldron) return back([E(50, 26, 40, 7, K.lgreen)]).concat([C(30, 14, 5, K.lgreen, 0.6), C(62, 10, 4, K.lgreen, 0.6), P(ell(50, 30, 44, 36, 0, 180, 12).concat([[6, 26], [94, 26]]), K.black), L([[24, 62], [18, 70]], 2.4), L([[76, 62], [82, 70]], 2.4)]);
    var c = o.color || pk(R, [K.gray, K.red, K.teal]);
    return back([E(50, 24, 36, 5, shade(c, 0.6))]).concat([S([[36, 14], [40, 8], [36, 2]], st(K.lgray, 1.2)), S([[60, 14], [64, 8], [60, 2]], st(K.lgray, 1.2)), Rt(2, 30, 16, 36, K.dgray), Rt(84, 30, 98, 36, K.dgray), P(rr(14, 24, 86, 64, 6), c), Rt(10, 22, 90, 28, shade(c, 0.8))]);
  });
  def('dishes', '碗盤', 'daily', '盤子 碗 筷子 湯匙 叉子 刀叉 餐具 餐盤 自助餐 吃到飽 刀子 菜刀 砧板 切菜 洗碗 洗碗機 空碗', { w: 100, h: 70, sz: 1, hold: 1,
    kv: { 碗: { v: 1 }, 筷子: { v: 1 }, 洗碗: { v: 1 }, 空碗: { v: 1 }, 菜刀: { v: 2 }, 刀子: { v: 2 }, 砧板: { v: 2 }, 切菜: { v: 2, by: 'hold' } } }, function (R, o) {
    var c = o.color || K.lblue;
    if (o.v === 1) return [L([[52, 30], [90, 4]], st(K.brown, 1.8)), L([[58, 32], [96, 8]], st(K.brown, 1.8)), P(ell(50, 34, 44, 30, 0, 180, 14), c), E(50, 34, 44, 7, K.white), Rt(36, 63, 64, 68, c)];
    if (o.v === 2) return [P(rr(4, 40, 96, 64, 4), K.tan), P([[30, 6], [92, 6], [92, 22], [40, 30]], K.silver), P(rr(4, 14, 32, 24, 3), K.dbrown), L([[40, 26], [88, 14]], st(K.white, 1))];
    return [L([[8, 6], [8, 66]], st(K.silver, 2)), L([[4, 6], [4, 20], [12, 20], [12, 6]], st(K.silver, 1.2)), E(50, 40, 34, 26, K.white), E(50, 40, 22, 16, K.white), L([[92, 6], [92, 66]], st(K.silver, 2.4))];
  });
  def('fan', '電風扇', 'daily', '電風扇 風扇 扇子 冷氣 吹風 涼快 吹風機 團扇 摺扇', { w: 80, h: 100, sz: 2, kv: { 扇子: { v: 1 }, 團扇: { v: 1 }, 摺扇: { v: 1 }, 吹風機: { v: 2 } } }, function (R, o) {
    var c = o.color || pk(R, [K.lblue, K.mint, K.pink]);
    if (o.v === 1) return [P(ell(40, 78, 38, 38, 200, 340, 10).concat([[40, 78]]), c), L([[40, 78], [20, 44]], 0.8), L([[40, 78], [40, 40]], 0.8), L([[40, 78], [60, 44]], 0.8), L([[40, 78], [40, 96]], st(K.brown, 2.4))];
    if (o.v === 2) return [P(rr(4, 24, 60, 50, 12), c), P([[60, 28], [78, 22], [78, 52], [60, 46]], shade(c, 0.85)), P(rr(18, 46, 32, 92, 5), c)];
    return [Rt(37, 70, 43, 90, K.gray), E(40, 94, 22, 5, K.gray), P(petals(40, 36, 28, 3, 0.62), c), C(40, 36, 32, null, st(K.gray, 1)), C(40, 36, 5, K.blue)];
  });
  def('washer', '洗衣機', 'daily', '洗衣機 洗衣服 洗衣店 自助洗衣店 洗衣籃 烘衣機 脫水 洗衣精', { w: 80, h: 90, sz: 4 }, function (R, o) {
    return [P(rr(4, 4, 76, 88, 5), K.white), L([[4, 20], [76, 20]], 0.8), C(62, 12, 4, K.gray), Rt(12, 9, 34, 15, K.lblue), C(40, 54, 25, K.silver), C(40, 54, 19, K.lblue), P(wave(26, 54, 57, 2, 2).concat([[54, 64], [26, 64]]), K.blue, NO)];
  });

  // ═════════ 部件：地點 ═════════
  def('school', '學校', 'place', '學校 校門 操場 小學 國小 中學 大學 校園 校慶 學園祭 園遊會 開學 畢業典禮 運動會 升旗 禮堂 體育館 福利社 宿舍 校外教學 社團 幼稚園', { w: 100, h: 90, sz: 7, place: 1, top: 0.1, topX: [0.45, 0.55] }, function (R, o) {
    return [P(rr(4, 34, 96, 88, 2), K.cream), Rt(38, 20, 62, 88, K.lyellow), P([[34, 22], [50, 8], [66, 22]], K.red), C(50, 32, 6, K.white), L([[50, 28], [50, 32], [53, 33]], 0.8),
      Rt(10, 44, 24, 56, K.sky), Rt(76, 44, 90, 56, K.sky), Rt(10, 66, 24, 78, K.sky), Rt(76, 66, 90, 78, K.sky), P(rr(43, 66, 57, 88, 2), K.brown), L([[50, 8], [50, 0]], 0.9), P([[50, 0], [60, 3], [50, 6]], K.red)];
  });
  def('hospital', '醫院', 'place', '醫院 診所 保健室 廢棄醫院 急診室 病房 住院 動物醫院', { w: 100, h: 90, sz: 7, place: 1 }, function (R, o) {
    return [P(rr(6, 24, 94, 88, 2), K.white), Rt(36, 8, 64, 30, K.white), P([[46, 11], [54, 11], [54, 16], [59, 16], [59, 23], [54, 23], [54, 28], [46, 28], [46, 23], [41, 23], [41, 16], [46, 16]], K.red),
      Rt(14, 38, 28, 50, K.sky), Rt(72, 38, 86, 50, K.sky), Rt(14, 60, 28, 72, K.sky), Rt(72, 60, 86, 72, K.sky), P(rr(40, 62, 60, 88, 2), K.lblue)];
  });
  def('shop', '商店', 'place', '商店 店 超市 便利商店 超商 書店 文具店 玩具店 寵物店 百貨公司 大賣場 菜市場 夜市 早餐店 拉麵店 餐廳 咖啡廳 冰淇淋店 手搖飲店 美食街 攤販 夜市攤販 跳蚤市場 網咖 購物 買東西 逛街 搶購 買菜 銀行 郵局 飯店 旅館 理髮廳 洗衣店 小吃店 貓咪咖啡廳 排隊的餐廳 深夜的便利商店 商場 購物中心 收銀台 自動販賣機 討價還價', { w: 100, h: 90, sz: 6, place: 1,
    kv: { 便利商店: { color: K.green }, 超商: { color: K.green }, 深夜的便利商店: { color: K.green }, 咖啡廳: { color: K.brown }, 貓咪咖啡廳: { color: K.brown }, 銀行: { color: K.navy }, 郵局: { color: K.green }, 夜市: { color: K.orange }, 寵物店: { color: K.teal } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.teal, K.orange]);
    return [Rt(6, 30, 94, 88, K.cream), P(rr(26, 4, 74, 18, 2), K.yellow), P(wave(2, 98, 32, 2.5, 6).concat([[98, 18], [2, 18]]), c), Rt(18, 18, 30, 29, K.white), Rt(42, 18, 54, 29, K.white), Rt(66, 18, 78, 29, K.white), Rt(12, 42, 52, 74, K.sky), Rt(62, 42, 86, 88, K.brown), C(80, 66, 1.6, K.gold)];
  });
  def('tent', '帳篷', 'place', '帳篷 露營 露營區 營地 野營 搭帳篷 秘密基地 馬戲團 馬戲 帳棚', { w: 100, h: 90, sz: 5, place: 1, kv: { 馬戲團: { v: 1 }, 馬戲: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P([[50, 6], [96, 40], [96, 88], [4, 88], [4, 40]], K.white), P([[50, 6], [30, 40], [30, 88], [16, 88], [16, 40]], K.red, NO), P([[50, 6], [70, 40], [70, 88], [84, 88], [84, 40]], K.red, NO), P([[50, 6], [96, 40], [96, 88], [4, 88], [4, 40]], null), P(ell(50, 88, 12, 22, 180, 360, 8), K.dred), L([[50, 6], [50, 0]], 1), P([[50, 0], [60, 3], [50, 6]], K.yellow)];
    var c = o.color || pk(R, [K.orange, K.green, K.blue, K.red]);
    return [P([[50, 8], [98, 88], [2, 88]], c), P([[50, 8], [98, 88], [76, 88]], shade(c, 0.8)), P([[50, 34], [64, 88], [36, 88]], shade(c, 0.6)), L([[50, 8], [50, 2]], 1.2)];
  });
  def('lighthouse', '燈塔', 'place', '燈塔 港口 海岸 海港 碼頭', { w: 60, h: 100, sz: 6, place: 1 }, function (R, o) {
    return [P([[2, 14], [20, 22], [20, 26], [2, 34]], K.lyellow, NO), P([[58, 14], [40, 22], [40, 26], [58, 34]], K.lyellow, NO), P([[18, 32], [42, 32], [48, 96], [12, 96]], K.white), P([[16.5, 48], [43.5, 48], [44.6, 60], [15.4, 60]], K.red), P([[14.1, 74], [45.9, 74], [47, 86], [13, 86]], K.red), Rt(20, 16, 40, 32, K.lyellow), P([[16, 16], [30, 4], [44, 16]], K.red), Rt(14, 30, 46, 34, K.dgray)];
  });
  def('windmill', '風車', 'place', '風車 紙風車 風力發電機 磨坊 荷蘭風車', { w: 90, h: 100, sz: 6, place: 1, kv: { 紙風車: { v: 1 }, 風力發電機: { v: 2 } } }, function (R, o) {
    if (o.v === 1) return [L([[45, 46], [45, 98]], st(K.brown, 2)), P([[45, 46], [45, 10], [62, 28]], K.red), P([[45, 46], [81, 46], [63, 63]], K.blue), P([[45, 46], [45, 82], [28, 64]], K.yellow), P([[45, 46], [9, 46], [27, 29]], K.green), D(45, 46, 2.4, K.white)];
    if (o.v === 2) return [P([[42, 36], [48, 36], [50, 98], [40, 98]], K.white), P(leaf(45, 34, 45, 2, 7), K.white), P(leaf(45, 34, 74, 50, 7), K.white), P(leaf(45, 34, 16, 50, 7), K.white), C(45, 34, 3, K.lgray)];
    var s = [P([[30, 40], [60, 40], [68, 98], [22, 98]], K.lbrown), P([[26, 42], [45, 22], [64, 42]], K.red), P(rr(39, 78, 51, 98, 2), K.dbrown)];
    [30, 120, 210, 300].forEach(function (a) { s.push(P(rot(rr(41, 0, 49, 32, 1), 45, 32, a), K.white)); });
    return s.concat([C(45, 32, 3, K.dgray)]);
  });
  def('bridge', '橋', 'place', '橋 大橋 吊橋 鵲橋 天橋 拱橋 過橋 小橋 石橋 獨木橋 斷橋 地下道', { w: 100, h: 60, sz: 6, place: 1, top: 0.33, topX: [0.2, 0.8], kv: { 吊橋: { v: 1 } } }, function (R, o) {
    var w = P(wave(0, 100, 52, 2, 4).concat([[100, 60], [0, 60]]), K.lblue, NO);
    if (o.v === 1) return [w, L([[16, 4], [16, 40]], st(K.brown, 2.4)), L([[84, 4], [84, 40]], st(K.brown, 2.4)), S([[2, 30], [16, 6], [50, 26], [84, 6], [98, 30]], st(K.brown, 1)), P(rr(2, 32, 98, 38, 1), K.lbrown)];
    var c = o.color || K.lgray;
    return [w, P([[0, 20], [100, 20], [100, 56], [84, 56], [80, 40], [66, 30], [50, 27], [34, 30], [20, 40], [16, 56], [0, 56]], c), Rt(0, 14, 100, 20, shade(c, 0.85)), L([[24, 20], [24, 30]], 0.7), L([[76, 20], [76, 30]], 0.7)];
  });
  def('ferriswheel', '摩天輪', 'place', '摩天輪 遊樂園 夜晚的遊樂園 遊樂場 雲霄飛車 旋轉木馬 碰碰車 主題樂園 迪士尼 海盜船遊樂設施', { w: 100, h: 100, sz: 7, place: 1, kv: { 雲霄飛車: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [S([[2, 80], [16, 20], [30, 70], [46, 40], [62, 76], [80, 12], [98, 60]], st(K.red, 2.4)), L([[16, 22], [16, 98], [16, 22], [30, 70], [30, 98], [30, 70], [46, 42], [46, 98], [46, 42], [62, 76], [62, 98], [62, 76], [80, 14], [80, 98]], st(K.gray, 0.8)), P(rot(rr(70, 2, 90, 14, 3), 80, 8, 20), K.yellow)];
    var s = [L([[50, 46], [30, 98]], st(K.gray, 2)), L([[50, 46], [70, 98]], st(K.gray, 2)), C(50, 46, 40, null, st(K.gray, 1.4))], sp = [];
    for (var i = 0; i < 6; i++) { var a = i * 60 * Math.PI / 180; sp.push([50, 46], [50 + Math.cos(a) * 40, 46 + Math.sin(a) * 40]); }
    s.push(L(sp, st(K.gray, 0.8)));
    [K.red, K.yellow, K.blue, K.green, K.orange, K.purple].forEach(function (c, i) { var a = (i * 60 + 30) * Math.PI / 180; s.push(C(50 + Math.cos(a) * 40, 46 + Math.sin(a) * 40 + 3, 5, c)); });
    return s.concat([C(50, 46, 4, K.dgray)]);
  });
  def('slide', '溜滑梯', 'place', '溜滑梯 滑梯 遊戲場 公園遊樂設施 沙坑 溜下來', { w: 100, h: 80, sz: 5, seat: [0.3, 0.2], seatH: 0.7 }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.yellow]);
    return [L([[14, 20], [14, 78]], st(K.gray, 1.6)), L([[34, 20], [34, 78]], st(K.gray, 1.6)), L([[14, 34], [34, 34], [34, 48], [14, 48], [14, 62], [34, 62]], st(K.gray, 1)), Rt(10, 18, 40, 22, c), P(band([[38, 20], [60, 40], [80, 70], [96, 74]], 7, 7), c)];
  });
  def('swing', '鞦韆', 'place', '鞦韆 盪鞦韆 無人的鞦韆 翹翹板 公園的鞦韆', { w: 100, h: 90, sz: 5, seat: [0.5, 0.74], seatH: 0.7, kv: { 盪鞦韆: { by: 'ride' }, 翹翹板: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P([[50, 54], [62, 86], [38, 86]], K.red), P(rot(rr(4, 48, 96, 56, 2), 50, 52, -12), K.yellow), Rt(8, 44, 12, 52, K.dgray), Rt(88, 58, 92, 66, K.dgray)];
    return [L([[10, 88], [22, 6], [78, 6], [90, 88]], st(K.brown, 2.4)), L([[16, 88], [22, 6]], st(K.brown, 2.4)), L([[84, 88], [78, 6]], st(K.brown, 2.4)), L([[38, 6], [38, 66]], 0.8), L([[62, 6], [62, 66]], 0.8), P(rr(34, 64, 66, 70, 2), K.red)];
  });
  def('pyramid', '金字塔', 'place', '金字塔 埃及 獅身人面像 人面獅身 古埃及 法老', { w: 100, h: 64, sz: 7, place: 1 }, function (R, o) {
    return [P([[70, 20], [98, 60], [48, 60]], K.tan), P([[40, 4], [78, 60], [2, 60]], K.lyellow), P([[40, 4], [78, 60], [46, 60]], K.tan), L([[16, 46], [66, 46]], st(K.gold, 0.7)), L([[26, 32], [56, 32]], st(K.gold, 0.7)), L([[0, 62], [100, 62]], st(K.gold, 1))];
  });
  def('city', '大樓', 'place', '大樓 摩天大樓 公寓 高樓 城市 都市 未來城市 辦公室 公司 工廠 市區 高樓大廈 大廈 頂樓 頂樓花園', { w: 100, h: 100, sz: 7, place: 1, kv: { 未來城市: { color: K.lav }, 工廠: { v: 1 } }, hint: '電梯 樓梯 樓梯間 屋頂' }, function (R, o) {
    if (o.v === 1) return [P([[4, 96], [4, 50], [28, 64], [28, 50], [52, 64], [52, 50], [76, 64], [76, 96]], K.gray), Rt(80, 20, 92, 96, K.dgray), P(cloud(86, 12, 18, 10), K.lgray), Rt(14, 74, 24, 84, K.lyellow), Rt(40, 74, 50, 84, K.lyellow)];
    var c = o.color || K.lblue, s = [Rt(6, 40, 34, 98, shade(c, 0.85)), Rt(36, 8, 66, 98, c), Rt(68, 28, 94, 98, shade(c, 0.75)), L([[51, 8], [51, 0]], 1)];
    [[12, 50], [22, 50], [12, 68], [43, 20], [55, 20], [43, 44], [55, 68], [74, 40], [84, 60]].forEach(function (q) { s.push(Rt(q[0], q[1], q[0] + 6, q[1] + 8, K.lyellow, NO)); });
    return s;
  });
  def('igloo', '冰屋', 'place', '冰屋 愛斯基摩 北極 雪屋 因紐特', { w: 100, h: 64, sz: 5, place: 1 }, function (R, o) {
    return [P(ell(50, 62, 46, 56, 180, 360, 14), K.white), P(ell(78, 62, 14, 20, 180, 360, 8), K.white), P(ell(78, 62, 8, 13, 180, 360, 6), K.dgray), L([[8, 44], [64, 44]], st(K.lblue, 0.8)), L([[20, 26], [80, 26]], st(K.lblue, 0.8)), L([[30, 44], [30, 26], [50, 26], [50, 8]], st(K.lblue, 0.8))];
  });
  def('tower', '高塔', 'place', '高塔 塔 鐘塔 鐵塔 巴黎鐵塔 艾菲爾鐵塔 瞭望塔 天文台 古塔 長髮公主的塔', { w: 50, h: 100, sz: 7, place: 1, kv: { 鐘塔: { clock: 1 }, 鐵塔: { v: 1 }, 巴黎鐵塔: { v: 1 }, 艾菲爾鐵塔: { v: 1 }, 天文台: { v: 2 } } }, function (R, o) {
    if (o.v === 1) return [P([[25, 2], [30, 30], [40, 64], [48, 98], [38, 98], [32, 84], [25, 80], [18, 84], [12, 98], [2, 98], [10, 64], [20, 30]], K.brown), Rt(10, 62, 40, 66, K.dbrown), Rt(17, 30, 33, 33, K.dbrown)];
    if (o.v === 2) return [P(rr(6, 50, 44, 98, 2), K.white), P(ell(25, 50, 19, 19, 180, 360, 10), K.silver), P(rot(rr(24, 22, 44, 30, 2), 34, 26, -30), K.dgray), P(rr(18, 74, 32, 98, 2), K.brown)];
    var s = [P(rr(8, 30, 42, 98, 1), K.lgray), P([[4, 32], [25, 2], [46, 32]], K.purple), P(ell(25, 52, 6, 8, 180, 360, 6).concat([[31, 60], [19, 60]]), K.dgray), P(ell(25, 86, 8, 12, 180, 360, 6).concat([[33, 98], [17, 98]]), K.brown)];
    if (o.clock) s.splice(2, 1, C(25, 50, 9, K.white), L([[25, 44], [25, 50], [29, 52]], 0.9));
    return s;
  });
  def('well', '古井', 'spooky', '古井 井 水井 許願池 許願井 噴水池 噴泉 井底之蛙', { w: 80, h: 90, sz: 4, place: 1, inside: [0.15, 0.6, 0.85, 0.75, 'peek'], kv: { 噴水池: { v: 1 }, 噴泉: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P(rr(4, 66, 76, 88, 6), K.lgray), E(40, 66, 36, 6, K.lblue), Rt(36, 36, 44, 66, K.lgray), S([[40, 36], [26, 20], [14, 40], [10, 60]], st(K.lblue, 2)), S([[40, 36], [54, 20], [66, 40], [70, 60]], st(K.lblue, 2)), S([[40, 36], [40, 10]], st(K.lblue, 2))];
    return back([E(40, 60, 30, 6, K.dgray)]).concat([L([[12, 60], [12, 20]], st(K.brown, 2.2)), L([[68, 60], [68, 20]], st(K.brown, 2.2)), P([[4, 22], [40, 4], [76, 22]], K.red), L([[40, 22], [40, 40]], 0.8), P(rr(30, 40, 50, 50, 2), K.lbrown), P(rr(8, 58, 72, 88, 3), K.lgray), L([[8, 72], [72, 72]], st(K.gray, 0.8))]);
  });
  def('cage', '籠子', 'thing', '籠子 鐵籠 鳥籠 牢房 監獄 地牢 動物園 關起來 囚犯 坐牢 被關', { w: 80, h: 100, sz: 4, inside: [0.14, 0.26, 0.86, 0.88, 'peek'], kv: { 牢房: { v: 1 }, 監獄: { v: 1 }, 地牢: { v: 1 }, 坐牢: { v: 1 } } }, function (R, o) {
    var c = o.v ? K.dgray : (o.color || K.gold), b = [], up = 1;
    for (var x = 10; x <= 70.1; x += 10) { b.push(up ? [x, 90] : [x, 24], up ? [x, 24] : [x, 90]); up = 1 - up; }
    if (o.v === 1) return [Rt(4, 16, 76, 24, c), L(b, st(c, 2)), Rt(4, 88, 76, 96, c)];
    return [S(ell(40, 24, 30, 18, 180, 360, 10), st(c, 1.6)), C(40, 4, 2.4, null, st(c, 1.2)), L([[10, 24], [70, 24]], st(c, 1.4)), L(b, st(c, 1.2)), P(rr(4, 88, 76, 96, 3), c)];
  });
  def('stage', '舞台', 'place', '舞台 演唱會 表演 劇場 戲劇 音樂會 頒獎台 舞台劇 才藝表演 演出 閃亮登場', { w: 100, h: 80, sz: 6, place: 1, top: 0.66, topX: [0.3, 0.7] }, function (R, o) {
    return [P([[40, 10], [60, 10], [76, 52], [24, 52]], K.lyellow, NO), P(rr(2, 52, 98, 78, 2), K.brown), Rt(2, 52, 98, 56, K.dbrown), P([[2, 0], [26, 0], [18, 30], [22, 52], [2, 52]], K.red), P([[98, 0], [74, 0], [82, 30], [78, 52], [98, 52]], K.red), P(wave(0, 100, 10, 2, 5).concat([[100, 0], [0, 0]]), K.dred)];
  });

  // ═════════ 部件：交通工具 ═════════
  def('bus', '公車', 'transport', '公車 巴士 校車 雙層巴士 遊覽車 公車站 等公車 追公車 末班車 下雨的公車站 公車站牌 公車司機 搭公車 坐公車 讓座 博愛座 拉環 客運', { w: 100, h: 72, sz: 6, faces: 'right', seat: [0.45, 0.5], seatH: 0.45, seatIn: 1, top: 0.1, topX: [0.3, 0.7],
    kv: { 校車: { color: K.yellow }, 雙層巴士: { color: K.red, v: 1 }, 遊覽車: { color: K.teal }, 搭公車: { by: 'ride' }, 坐公車: { by: 'ride' } } }, function (R, o) {
    var c = o.color || pk(R, [K.green, K.blue, K.orange]), s = [P(rr(2, o.v ? 4 : 14, 98, 62, 6), c)];
    [10, 30, 50].forEach(function (x) { s.push(Rt(x, o.v ? 30 : 22, x + 16, o.v ? 42 : 36, K.sky)); });
    if (o.v) [10, 30, 50, 70].forEach(function (x) { s.push(Rt(x, 10, x + 16, 22, K.sky)); });
    return s.concat([P(rr(76, o.v ? 30 : 22, 94, 58, 2), K.sky), C(24, 62, 9, K.dgray), C(76, 62, 9, K.dgray), C(24, 62, 3.5, K.lgray), C(76, 62, 3.5, K.lgray), Rt(94, 48, 98, 54, K.lyellow)]);
  });
  def('train', '火車', 'transport', '火車 高鐵 捷運 電車 蒸汽火車 列車 磁浮列車 火車站 月台 列車長 地鐵 人擠人的捷運 捷運站 小火車 火車頭 鐵軌 平交道 搭火車 坐火車 新幹線 子彈列車', { w: 100, h: 70, sz: 6, faces: 'right', seat: [0.3, 0.5], seatH: 0.45, seatIn: 1,
    kv: { 高鐵: { v: 1 }, 捷運: { v: 1 }, 電車: { v: 1 }, 磁浮列車: { v: 1 }, 地鐵: { v: 1 }, 人擠人的捷運: { v: 1 }, 捷運站: { v: 1 }, 新幹線: { v: 1 }, 子彈列車: { v: 1 }, 搭火車: { by: 'ride' }, 坐火車: { by: 'ride' } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.green]);
    if (o.v) return [L([[0, 66], [100, 66]], st(K.gray, 1.2)), P([[2, 20], [70, 20], [92, 32], [98, 50], [98, 58], [2, 58]], K.white), Rt(2, 46, 98, 52, c), Rt(8, 28, 22, 38, K.sky), Rt(28, 28, 42, 38, K.sky), Rt(48, 28, 62, 38, K.sky), P([[70, 24], [86, 32], [88, 38], [70, 38]], K.sky), C(20, 61, 4, K.dgray), C(80, 61, 4, K.dgray)];
    return [L([[0, 68], [100, 68]], st(K.gray, 1.2)), P(rr(4, 14, 40, 58, 3), c), Rt(10, 20, 34, 34, K.sky), P(rr(38, 30, 92, 58, 4), c), Rt(56, 14, 66, 30, K.dgray), P(cloud(68, 8, 18, 10), K.white), P([[92, 44], [99, 58], [92, 58]], K.dgray), C(20, 60, 8, K.dgray), C(48, 60, 7, K.dgray), C(76, 60, 7, K.dgray), D(20, 60, 2.4, K.lgray)];
  });
  function cab(c) { return [P([[68, 18], [86, 18], [98, 34], [98, 52], [68, 52]], c), P([[74, 22], [85, 22], [93, 34], [74, 34]], K.sky), C(20, 54, 8, K.dgray), C(82, 54, 8, K.dgray), C(20, 54, 3, K.lgray), C(82, 54, 3, K.lgray)]; }
  def('truck', '貨車', 'transport', '貨車 卡車 大卡車 垃圾車 水泥車 拖車 快遞車 搬家車 搬家 送貨 冰淇淋車 宅配 物流 吊車 堆高機 露營車 貨運', { w: 100, h: 64, sz: 6, faces: 'right', seat: [0.83, 0.38], seatH: 0.5, seatIn: 1, top: 0.14, topX: [0.1, 0.55],
    kv: { 垃圾車: { color: K.yellow }, 水泥車: { v: 1 }, 冰淇淋車: { color: K.pink }, 露營車: { color: K.white } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.orange, K.teal]);
    var s = o.v ? [Rt(2, 46, 68, 52, K.dgray), E(36, 30, 32, 18, K.lgray), L([[14, 22], [56, 40]], st(K.gray, 1.4)), L([[30, 14], [60, 30]], st(K.gray, 1.4))] : [P(rr(2, 8, 68, 52, 2), K.white), L([[8, 44], [62, 44]], st(c, 2))];
    return s.concat(cab(c));
  });
  def('firetruck', '消防車', 'transport', '消防車 雲梯車 消防局 救火車', { w: 100, h: 64, sz: 6, faces: 'right', seat: [0.83, 0.38], seatH: 0.5, seatIn: 1 }, function (R, o) {
    return [L([[6, 12], [70, 4]], st(K.silver, 2.2)), L([[10, 20], [74, 12]], st(K.silver, 2.2)), L([[20, 18], [22, 10], [34, 16], [36, 8], [48, 14], [50, 6], [62, 12], [64, 4]], st(K.silver, 1)), P(rr(2, 20, 70, 52, 2), K.red), Rt(8, 28, 60, 34, K.white), Rt(76, 12, 84, 18, K.lblue)].concat(cab(K.red).slice(0, 4));
  });
  def('ambulance', '救護車', 'transport', '救護車 急救 叫救護車', { w: 100, h: 64, sz: 6, faces: 'right', seat: [0.83, 0.38], seatH: 0.5, seatIn: 1 }, function (R, o) {
    return [P(rr(2, 10, 72, 52, 3), K.white), P([[30, 16], [42, 16], [42, 24], [50, 24], [50, 36], [42, 36], [42, 44], [30, 44], [30, 36], [22, 36], [22, 24], [30, 24]], K.red), Rt(2, 46, 72, 49, K.red), Rt(76, 12, 84, 18, K.red)].concat(cab(K.white).slice(0, 4));
  });
  def('helicopter', '直升機', 'transport', '直升機 救援直升機 直昇機 竹蜻蜓', { w: 100, h: 64, sz: 5, faces: 'right', sky: 1, kv: { 竹蜻蜓: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [L([[50, 30], [50, 62]], st(K.tan, 3)), P(rot(rr(10, 24, 90, 32, 4), 50, 28, -6), K.yellow), C(50, 28, 3, K.orange)];
    var c = o.color || pk(R, [K.red, K.blue, K.yellow, K.green]);
    return [L([[4, 8], [96, 8]], st(K.dgray, 2)), L([[56, 8], [56, 18]], 1.4), P(band([[40, 34], [20, 28], [6, 22]], 8, 4), c), L([[5, 14], [5, 30]], st(K.dgray, 1.4)), E(58, 36, 28, 18, c), P(ell(66, 34, 14, 12, 270, 450, 8), K.sky), L([[40, 54], [40, 60], [80, 60], [80, 54]], st(K.dgray, 1.4)), L([[30, 60], [90, 60]], st(K.dgray, 1.4))];
  });
  def('motorcycle', '機車', 'transport', '機車 摩托車 機車待轉區 騎機車 重機 速克達 騎摩托車 偉士牌 外送', { w: 100, h: 70, sz: 4, faces: 'right', seat: [0.42, 0.42], seatH: 0.72, kv: { 騎機車: { by: 'ride' }, 騎摩托車: { by: 'ride' } }, hint: '安全帽' }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.teal, K.orange]);
    return [C(18, 54, 14, K.dgray), C(82, 54, 14, K.dgray), C(18, 54, 5, K.lgray), C(82, 54, 5, K.lgray), P([[14, 40], [30, 32], [56, 34], [66, 52], [30, 52]], c), P(rr(26, 26, 56, 33, 3), K.black), L([[66, 52], [76, 20], [86, 18]], st(K.dgray, 2)), Rt(70, 28, 80, 34, K.lyellow)];
  });
  def('submarine', '潛水艇', 'transport', '潛水艇 潛艇 黃色潛水艇 深海探險 探測器', { w: 100, h: 64, sz: 5, faces: 'right', seat: [0.5, 0.55], seatIn: 1 }, function (R, o) {
    var c = o.color || K.yellow;
    return [L([[54, 18], [54, 4], [62, 4]], st(K.dgray, 2)), P(rr(40, 14, 64, 30, 4), c), E(52, 42, 44, 18, c), C(36, 42, 5, K.sky), C(52, 42, 5, K.sky), C(68, 42, 5, K.sky), P([[8, 42], [2, 30], [2, 54]], shade(c, 0.8))];
  });
  def('ufo', '幽浮', 'scifi', '幽浮 飛碟 外星飛船 母艦 飛碟光束 外星人抓乳牛 麥田圈 外星基地 不明飛行物', { w: 100, h: 54, sz: 5, sky: 1, kv: { 飛碟光束: { beam: 1 }, 外星人抓乳牛: { beam: 1 }, 麥田圈: { beam: 1 } } }, function (R, o) {
    var s = o.beam ? [P([[36, 40], [64, 40], [90, 54], [10, 54]], K.lyellow, NO)] : [];
    return s.concat([P(ell(50, 26, 20, 20, 180, 360, 10), K.lblue), E(50, 32, 46, 12, o.color || K.silver), D(22, 32, 3, K.yellow), D(38, 36, 3, K.red), D(62, 36, 3, K.green), D(78, 32, 3, K.yellow), L([[42, 16], [46, 12]], st(K.white, 1.6))]);
  });
  def('alien', '外星人', 'scifi', '外星人 火星人 和外星人握手 外星生物 小綠人 異形 外星朋友', { w: 70, h: 100, sz: 3, live: 1, head: [0.5, 0.04, 0.8], eyes: [0.5, 0.34, 0.6], mouth: [0.5, 0.46], hand: [0.92, 0.7] }, function (R, o) {
    var c = o.color || K.lgreen;
    return [L([[24, 14], [16, 3]], 1), L([[46, 14], [54, 3]], 1), C(16, 3, 2.6, K.yellow), C(54, 3, 2.6, K.yellow), P(rp([[24, 58], [46, 58], [50, 88], [20, 88]], 4), c), P(band([[24, 64], [10, 76]], 5, 4), c), P(band([[46, 64], [60, 74]], 5, 4), c), L([[28, 88], [26, 98]], st(c, 4)), L([[42, 88], [44, 98]], st(c, 4)), P(blob([[35, 6], [58, 16], [64, 32], [50, 56], [35, 62], [20, 56], [6, 32], [12, 16]]), c)]
      .concat(o.mood ? face(35, 34, 9, o.mood, {}) : [E(24, 34, 7, 9, K.black), E(46, 34, 7, 9, K.black), D(22, 31, 2, K.white), A(35, 46, 4, 30, 150, 0.8)]);
  });
  def('trafficlight', '紅綠燈', 'transport', '紅綠燈 交通號誌 斑馬線 過馬路 十字路口 扶老奶奶過馬路 闖紅燈 交通錐 路口 圓環 雙向道 單行道 停車格 停車場 停車收費表 高速公路 收費站 路標 休息站', { w: 50, h: 100, sz: 4, kv: { 交通錐: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P([[25, 10], [36, 86], [14, 86]], K.orange), P([[19.5, 40], [30.5, 40], [32, 52], [18, 52]], K.white), P(rr(6, 84, 44, 94, 2), K.orange)];
    return [Rt(22, 58, 28, 98, K.dgray), P(rr(10, 4, 40, 60, 6), K.dgray), C(25, 16, 6.5, K.red), C(25, 32, 6.5, K.yellow), C(25, 48, 6.5, K.green)];
  });
  def('excavator', '挖土機', 'transport', '挖土機 怪手 推土機 工地 建築工地 施工 施工中 挖洞 建築師', { w: 100, h: 72, sz: 6, faces: 'right', seat: [0.27, 0.36], seatH: 0.5, seatIn: 1 }, function (R, o) {
    return [P(rr(4, 52, 64, 70, 9), K.dgray), C(14, 61, 5, K.gray), C(34, 61, 5, K.gray), C(54, 61, 5, K.gray), P(rr(8, 34, 60, 52, 3), K.yellow), P(rr(14, 14, 40, 36, 3), K.yellow), Rt(18, 18, 34, 30, K.sky), P(band([[48, 38], [64, 8], [86, 18], [92, 40]], 7, 6), K.yellow), P([[84, 38], [100, 40], [96, 56], [82, 52]], K.dgray)];
  });
  def('suitcase', '行李箱', 'transport', '行李箱 行李 旅行 出國 護照 機票 登機證 行李轉盤 旅遊 度假 觀光 導遊 出差 旅客 車票', { w: 70, h: 100, sz: 2, hold: 1, kv: { 護照: { v: 1 }, 機票: { v: 2 }, 登機證: { v: 2 }, 車票: { v: 2 } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.teal, K.purple, K.orange]);
    if (o.v === 1) return [P(rr(12, 14, 58, 86, 4), K.navy), C(35, 44, 10, null, st(K.gold, 1.4)), L([[22, 66], [48, 66]], st(K.gold, 1.4))];
    if (o.v === 2) return [P(rr(4, 30, 66, 70, 3), K.white), L([[46, 30], [46, 70]], st(K.lgray, 1)), P([[18, 44], [32, 50], [18, 56], [22, 50]], K.blue), Rt(52, 38, 60, 62, K.lblue)];
    return [L([[24, 22], [24, 4], [46, 4], [46, 22]], st(K.dgray, 2.4)), P(rr(6, 20, 64, 90, 6), c), L([[24, 26], [24, 84]], st(shade(c, 0.8), 1.2)), L([[46, 26], [46, 84]], st(shade(c, 0.8), 1.2)), C(16, 94, 4, K.dgray), C(54, 94, 4, K.dgray), C(54, 34, 4, K.yellow)];
  });
  def('carriage', '馬車', 'fantasy', '馬車 南瓜馬車 人力車 牛車 灰姑娘的馬車 黃金馬車', { w: 100, h: 84, sz: 5, faces: 'right', seat: [0.5, 0.5], seatH: 0.5, seatIn: 1, kv: { 馬車: { v: 1 }, 人力車: { v: 1 }, 牛車: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P(rr(16, 24, 84, 62, 4), K.lbrown), Rt(24, 32, 46, 48, K.sky), Rt(54, 32, 76, 48, K.sky), P([[10, 24], [50, 8], [90, 24]], K.red), C(26, 68, 13, null, st(K.dbrown, 2.4)), C(74, 68, 13, null, st(K.dbrown, 2.4)), L([[84, 50], [99, 50]], st(K.dbrown, 2))];
    return [S([[50, 10], [52, 4], [58, 2]], st(K.green, 1.6)), E(50, 40, 40, 32, K.orange), S([[30, 14], [24, 40], [30, 66]], st(shade(K.orange, 0.8), 1)), S([[70, 14], [76, 40], [70, 66]], st(shade(K.orange, 0.8), 1)), P(ell(50, 40, 12, 14, 180, 360, 8).concat([[62, 46], [38, 46]]), K.lyellow), C(24, 70, 13, null, st(K.gold, 2.2)), C(76, 70, 13, null, st(K.gold, 2.2))];
  });
  def('sled', '雪橇', 'transport', '雪橇 雪橇犬 聖誕老人的雪橇 滑雪橇 雪車 狗拉雪橇', { w: 100, h: 56, sz: 4, faces: 'right', seat: [0.42, 0.4], seatH: 0.72 }, function (R, o) {
    return [S([[4, 48], [20, 52], [84, 52], [96, 40], [92, 34]], st(K.dgray, 2.2)), L([[24, 40], [24, 52]], 1.2), L([[66, 40], [66, 52]], 1.2), P([[8, 14], [20, 22], [80, 22], [86, 40], [14, 40]], K.red), Rt(14, 34, 86, 40, K.gold)];
  });
  def('tire', '輪胎', 'transport', '輪胎 輪子 爆胎 備胎 方向盤 車輪 煞車 油門 安全帶 後照鏡 汽車喇叭 排氣管', { w: 80, h: 80, sz: 2, hold: 1, kv: { 方向盤: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [C(40, 40, 36, null, st(K.dgray, 4)), L([[6, 40], [74, 40]], st(K.dgray, 3)), L([[40, 40], [40, 74]], st(K.dgray, 3)), C(40, 40, 9, K.gray)];
    return [C(40, 40, 37, K.dgray), C(40, 40, 18, K.silver), C(40, 40, 6, K.gray), A(40, 40, 28, 200, 250, st(K.gray, 1.2))];
  });

  // ═════════ 部件：自然、天氣、宇宙 ═════════
  def('lightning', '閃電', 'nature', '閃電 打雷 雷 雷電 雷雨 落雷 被雷打到 觸電 能量 電力 雷鳥 打雷閃電', { w: 80, h: 100, sz: 4, sky: 1, kv: { 打雷: { cloud: 1 }, 雷雨: { cloud: 1 }, 打雷閃電: { cloud: 1 } } }, function (R, o) {
    var s = [P([[50, 6], [18, 54], [40, 54], [26, 98], [70, 40], [46, 40], [62, 6]], o.color || K.yellow), L([[66, 58], [76, 54]], st(K.gold, 1.2)), L([[10, 30], [4, 24]], st(K.gold, 1.2))];
    if (o.cloud) s.unshift(P(cloud(40, 16, 76, 30), K.gray));
    return s;
  });
  def('fire', '火', 'nature', '火 火焰 火災 營火 篝火 火堆 營火晚會 火球術 鬼火 灰燼 燃燒 著火 失火 烤棉花糖 火柴 打火機 火光 柴火 火海 鳳凰浴火重生 燃燒的眼神 熱血', { w: 80, h: 100, sz: 3,
    kv: { 營火: { camp: 1 }, 篝火: { camp: 1 }, 營火晚會: { camp: 1 }, 烤棉花糖: { camp: 1 }, 柴火: { camp: 1 }, 火堆: { camp: 1 }, 鬼火: { color: K.lblue }, 灰燼: { color: K.gray }, 火柴: { v: 1 }, 打火機: { v: 2 } } }, function (R, o) {
    var c = o.color || K.orange;
    if (o.v === 1) return [L([[40, 46], [40, 98]], st(K.tan, 3)), C(40, 44, 5, K.red), P(drop(40, 26, 12, 24), c), P(drop(40, 30, 6, 12), K.yellow, NO)];
    if (o.v === 2) return [P(rr(22, 50, 58, 98, 4), K.red), Rt(26, 40, 50, 52, K.silver), P(drop(40, 22, 12, 26), c), P(drop(40, 27, 6, 13), K.yellow, NO)];
    var s = [P(blob([[40, 4], [52, 28], [66, 44], [66, 70], [40, 90], [14, 70], [14, 46], [26, 30], [32, 44]]), c), P(blob([[40, 44], [50, 62], [48, 80], [40, 86], [32, 80], [30, 62]]), c === K.orange ? K.yellow : shade(c, 1.4), NO), P(drop(64, 22, 4, 8), c === K.orange ? K.red : c, NO)];
    if (o.camp) s.unshift(P(rot(rr(4, 84, 76, 94, 4), 40, 89, 10), K.brown), P(rot(rr(4, 84, 76, 94, 4), 40, 89, -10), K.dbrown));
    return s;
  });
  def('volcano', '火山', 'nature', '火山 火山爆發 熔岩 岩漿 活火山', { w: 100, h: 84, sz: 7, place: 1 }, function (R, o) {
    return [P(cloud(56, 12, 40, 22), K.lgray), P([[36, 30], [64, 30], [98, 82], [2, 82]], K.brown), P([[36, 30], [64, 30], [60, 40], [56, 54], [52, 44], [46, 60], [42, 42], [38, 40]], K.red), P(ell(50, 30, 14, 4, 180, 360, 6), K.orange), P(drop(30, 18, 6, 10), K.orange), P(drop(72, 22, 5, 8), K.orange)];
  });
  def('cactus', '仙人掌', 'nature', '仙人掌 沙漠 多肉植物 綠洲 沙丘 乾旱 沙子 沙塵暴', { w: 80, h: 100, sz: 3, eyes: [0.5, 0.32, 0.3], kv: { 沙丘: { dune: 1 }, 沙子: { dune: 1 } } }, function (R, o) {
    var s = [P(band([[40, 96], [40, 14]], 20, 20), K.green), P(band([[32, 60], [14, 58], [14, 34]], 11, 11), K.green), P(band([[48, 52], [64, 50], [66, 30]], 11, 11), K.green), L([[40, 20], [40, 90]], st(K.dgreen, 0.8)), C(40, 6, 4.5, K.pink)];
    if (o.dune) s.push(P(ell(40, 100, 44, 12, 180, 360, 10), K.tan));
    return s;
  });
  def('leaf', '葉子', 'nature', '葉子 樹葉 楓葉 落葉 秋天 秋 綠葉 葉 種子 發芽 嫩芽 幼苗 長大 四葉草 幸運草 苜蓿 幸運 種樹 年輪 樹根', { w: 90, h: 100, sz: 1, hold: 1, eyes: [0.5, 0.5, 0.3],
    kv: { 楓葉: { v: 1 }, 落葉: { v: 1 }, 秋天: { v: 1 }, 秋: { v: 1 }, 種子: { v: 2 }, 發芽: { v: 2 }, 嫩芽: { v: 2 }, 幼苗: { v: 2 }, 長大: { v: 2 }, 種樹: { v: 2 }, 四葉草: { v: 3 }, 幸運草: { v: 3 }, 苜蓿: { v: 3 }, 幸運: { v: 3 } } }, function (R, o) {
    if (o.v === 1) return [L([[45, 60], [45, 98]], st(K.brown, 1.6)), P(rp(star(45, 44, 42, 20, 5), 3), o.color || K.orange), L([[45, 60], [45, 14], [45, 44], [18, 30], [45, 44], [72, 30]], st(K.dred, 0.8))];
    if (o.v === 2) return [P(ell(45, 98, 38, 18, 180, 360, 10), K.brown), L([[45, 82], [45, 46]], st(K.green, 2.2)), P(leaf(45, 50, 14, 30, 16), K.lgreen), P(leaf(45, 46, 78, 24, 16), K.green)];
    if (o.v === 3) return [S([[45, 50], [48, 76], [56, 98]], st(K.dgreen, 2)), P(heart(45, 32, 26), K.green), P(heart(45, 68, 26), K.green), P(rot(heart(27, 50, 26), 27, 50, -90), K.green), P(rot(heart(63, 50, 26), 63, 50, 90), K.green)];
    return [P(leaf(14, 92, 82, 8, 44), o.color || K.green), L([[8, 98], [74, 18]], st(K.dgreen, 1)), L([[36, 64], [24, 42]], st(K.dgreen, 0.8)), L([[52, 44], [66, 58]], st(K.dgreen, 0.8))];
  });
  def('wave', '海浪', 'nature', '海浪 浪 大浪 海嘯 衝浪 浪花 漣漪 漩渦 洪水 水坑 波浪 浪潮 衝浪板', { w: 100, h: 90, sz: 6, kv: { 衝浪: { surf: 1 }, 衝浪板: { surf: 1 }, 漩渦: { v: 1 }, 水坑: { v: 2 }, 漣漪: { v: 2 } } }, function (R, o) {
    if (o.v === 1) return [E(50, 50, 46, 30, K.lblue), A(50, 50, 26, 200, 245, st(K.white, 1.6)), A(50, 50, 26, 20, 65, st(K.white, 1.6)), S(spiral(50, 50, 40, 2.6, 34), st(K.blue, 1.6))];
    if (o.v === 2) return [P(blob([[6, 64], [30, 52], [70, 54], [94, 66], [72, 80], [24, 80]]), K.lblue), E(50, 66, 18, 6, null, st(K.white, 1)), E(50, 66, 30, 10, null, st(K.white, 0.8))];
    var s = [P(blob([[4, 90], [8, 58], [24, 30], [50, 14], [78, 14], [96, 30], [90, 44], [76, 36], [62, 40], [60, 54], [72, 66], [56, 74], [40, 90]]), K.blue), P(blob([[58, 16], [80, 14], [94, 28], [86, 34], [74, 28]]), K.white), P(wave(0, 100, 80, 3, 3).concat([[100, 90], [0, 90]]), K.lblue)];
    if (o.surf) s.push(P(rot(rr(20, 52, 70, 60, 4), 45, 56, -15), K.orange));
    return s;
  });
  def('island', '島', 'nature', '島 小島 無人島 荒島 浮空島 寶島 椰子島 孤島 天空之城', { w: 100, h: 80, sz: 7, place: 1, kv: { 浮空島: { v: 1 }, 天空之城: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P([[8, 40], [92, 40], [70, 62], [54, 80], [40, 64], [24, 58]], K.brown), P(rr(4, 32, 96, 44, 6), K.green), P(cloud(14, 50, 24, 12), K.white), P(cloud(86, 54, 22, 12), K.white), P(rr(40, 8, 60, 32, 2), K.cream), P([[36, 10], [50, 0], [64, 10]], K.red)];
    return [P(wave(0, 100, 70, 2.5, 4).concat([[100, 80], [0, 80]]), K.lblue), P(ell(50, 72, 40, 16, 180, 360, 10), K.tan), P(band([[50, 64], [48, 40], [56, 18]], 6, 4), K.lbrown), P(leaf(56, 18, 24, 22, 12), K.green), P(leaf(56, 18, 86, 22, 12), K.green), P(leaf(56, 18, 60, 2, 10), K.green), C(52, 24, 3.4, K.brown)];
  });
  def('rock', '石頭', 'nature', '石頭 岩石 石塊 大石頭 小石頭 磚頭 鵝卵石 攀岩 頑石 消波塊 洞穴 山洞', { w: 100, h: 70, sz: 3, eyes: [0.5, 0.5, 0.3], kv: { 磚頭: { v: 1 }, 洞穴: { cave: 1 }, 山洞: { cave: 1 } } }, function (R, o) {
    if (o.v === 1) return [Rt(4, 20, 50, 42, K.red), Rt(50, 20, 96, 42, K.red), Rt(26, 42, 74, 64, K.red), Rt(4, 42, 26, 64, K.red), Rt(74, 42, 96, 64, K.red)];
    var s = [P(blob([[8, 66], [6, 44], [20, 20], [44, 8], [72, 12], [92, 34], [96, 66]]), o.color || K.gray), L([[60, 22], [54, 34], [62, 44]], st(K.dgray, 0.9)), A(30, 30, 10, 200, 260, st(K.lgray, 1.6))];
    if (o.cave) s.push(P(ell(50, 66, 18, 24, 180, 360, 8), K.black));
    return s;
  });
  def('snowflake', '雪花', 'nature', '雪花 冰柱 霜 冰雹 冰凍魔法 結冰 冰晶 寒流 雪花球 結冰的湖 冰凍', { w: 100, h: 100, sz: 2, sky: 1, kv: { 雪花球: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P([[24, 84], [76, 84], [84, 98], [16, 98]], K.brown), C(50, 46, 40, K.sky), C(50, 70, 9, K.white), C(50, 54, 7, K.white), D(36, 26, 1.6, K.white), D(64, 34, 1.6, K.white), D(42, 40, 1.4, K.white), A(50, 46, 34, 200, 250, st(K.white, 1.6))];
    var c = o.color || K.lblue, p = [], q = [];
    for (var i = 0; i < 6; i++) {
      var a = (i * 60 - 90) * Math.PI / 180, x = 50 + Math.cos(a) * 46, y = 50 + Math.sin(a) * 46, mx = 50 + Math.cos(a) * 30, my = 50 + Math.sin(a) * 30, b1 = a + 0.6, b2 = a - 0.6;
      p.push([50, 50], [x, y], [50, 50]);
      q.push([mx + Math.cos(b1) * 12, my + Math.sin(b1) * 12], [mx, my], [mx + Math.cos(b2) * 12, my + Math.sin(b2) * 12], [mx, my]);
    }
    return [L(p, st(c, 2.4)), L(q, st(c, 1.6)), C(50, 50, 6, K.white)];
  });
  def('tornado', '龍捲風', 'nature', '龍捲風 颱風 風 大風 強風 暴風 颶風 起風 風很大 颱風天 颱風天的海邊', { w: 80, h: 100, sz: 5 }, function (R, o) {
    var c = o.color || K.lgray, s = [];
    [[40, 12, 36, 8], [42, 30, 28, 7], [38, 46, 21, 6], [42, 62, 14, 5], [38, 76, 9, 4], [40, 88, 5, 3]].forEach(function (q) { s.push(E(q[0], q[1], q[2], q[3], c)); });
    return s.concat([P(rot(rr(64, 40, 74, 48, 1), 69, 44, 30), K.brown), D(10, 56, 2.2, K.green)]);
  });
  def('bamboo', '竹子', 'nature', '竹子 竹林 竹筍 竹節 竹葉 竹竿', { w: 80, h: 100, sz: 4, kv: { 竹筍: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P([[40, 6], [62, 92], [18, 92]], K.lbrown), L([[30, 48], [52, 40]], st(K.brown, 1)), L([[24, 70], [58, 60]], st(K.brown, 1)), P(rr(14, 90, 66, 98, 3), K.brown)];
    var s = [];
    [[16, 6], [40, 0], [62, 12]].forEach(function (q) { s.push(P(rr(q[0] - 5, q[1], q[0] + 5, 100, 2), K.lgreen), L([[q[0] - 5, q[1] + 30], [q[0] + 5, q[1] + 30], [q[0] + 5, q[1] + 60], [q[0] - 5, q[1] + 60]], st(K.dgreen, 1))); });
    return s.concat([P(leaf(21, 34, 0, 24, 8), K.green), P(leaf(45, 22, 70, 6, 8), K.green), P(leaf(57, 50, 78, 40, 8), K.green)]);
  });
  def('seashell', '貝殼', 'nature', '貝殼 海螺 珍珠 扇貝 蛤蜊 蚌殼 海貝 撿貝殼', { w: 100, h: 90, sz: 1, hold: 1, kv: { 珍珠: { pearl: 1 }, 海螺: { v: 1 } } }, function (R, o) {
    var c = o.color || K.lpink;
    if (o.v === 1) return [P(blob([[20, 70], [30, 40], [50, 10], [66, 30], [80, 60], [70, 80], [40, 84]]), c), S(spiral(56, 50, 22, 1.6, 16), st(shade(c, 0.75), 1)), P([[60, 78], [90, 84], [70, 70]], c)];
    var s = [P(ell(50, 74, 46, 62, 200, 340, 12).concat([[60, 86], [40, 86]]), c), L([[50, 84], [50, 14], [50, 84], [28, 20], [50, 84], [72, 20], [50, 84], [12, 40], [50, 84], [88, 40]], st(shade(c, 0.75), 0.8)), P(rr(38, 80, 62, 88, 3), shade(c, 0.85))];
    if (o.pearl) s.push(C(50, 70, 9, K.white), D(47, 67, 2, K.lgray));
    return s;
  });
  def('waterfall', '瀑布', 'nature', '瀑布 河流 河 小河 溪流 溪 河川 峽谷 懸崖 湖 湖泊 結冰的湖 水壩', { w: 100, h: 90, sz: 7, place: 1, kv: { 河流: { v: 1 }, 河: { v: 1 }, 小河: { v: 1 }, 溪流: { v: 1 }, 溪: { v: 1 }, 河川: { v: 1 }, 湖: { v: 2 }, 湖泊: { v: 2 }, 結冰的湖: { v: 2, color: K.sky } } }, function (R, o) {
    if (o.v === 1) return [P([[40, 0], [60, 0], [52, 30], [76, 58], [70, 90], [30, 90], [40, 58], [24, 30]], K.lblue), S([[50, 6], [42, 28], [56, 58], [50, 84]], st(K.white, 1.2)), P(fluff(14, 70, 12, 10, 6, 0.2), K.green), P(fluff(88, 30, 10, 9, 6, 0.2), K.green)];
    if (o.v === 2) return [E(50, 56, 46, 22, o.color || K.lblue), S([[20, 52], [34, 50], [46, 54]], st(K.white, 1)), S([[56, 62], [70, 60], [80, 64]], st(K.white, 1)), L([[10, 30], [10, 46], [14, 32], [14, 46]], st(K.green, 1.4)), L([[90, 32], [90, 48], [86, 36], [86, 48]], st(K.green, 1.4))];
    return [P([[0, 10], [36, 10], [36, 90], [0, 90]], K.gray), P([[64, 10], [100, 10], [100, 90], [64, 90]], K.gray), Rt(34, 10, 66, 82, K.lblue), L([[42, 14], [42, 74]], st(K.white, 1)), L([[56, 18], [56, 78]], st(K.white, 1)), P(cloud(50, 82, 52, 14), K.white), P(fluff(18, 8, 18, 6, 6, 0.2), K.green), P(fluff(82, 8, 18, 6, 6, 0.2), K.green)];
  });
  def('grass', '草', 'nature', '草 草叢 小草 雜草 野草 割草 苔蘚 含羞草 捕蠅草 蒲公英 藤蔓 海草 珊瑚 荷花 蓮花 荷葉 魔豆 會說話的樹', { w: 100, h: 70, sz: 1,
    kv: { 蒲公英: { v: 1 }, 珊瑚: { v: 2 }, 捕蠅草: { v: 3 }, 荷花: { v: 4 }, 蓮花: { v: 4 }, 荷葉: { v: 4 }, 魔豆: { v: 5 }, 藤蔓: { v: 5 } } }, function (R, o) {
    if (o.v === 1) return [L([[50, 30], [50, 70]], st(K.green, 1.6)), C(50, 22, 16, K.white, 0.6), D(50, 22, 3, K.lgray), L([[74, 10], [80, 4], [80, 10], [86, 4]], st(K.lgray, 0.6)), D(82, 14, 1.4, K.lgray)];
    if (o.v === 2) return [P(band([[50, 70], [50, 40], [34, 20]], 8, 5), K.rose), P(band([[50, 50], [70, 30], [74, 10]], 6, 4), K.rose), P(band([[40, 60], [20, 46], [14, 30]], 6, 4), K.rose), P(rr(20, 64, 80, 70, 3), K.tan)];
    if (o.v === 3) return [L([[50, 70], [50, 40]], st(K.green, 2)), P([[50, 40], [20, 18], [24, 8], [50, 36]], K.green), P([[50, 40], [80, 18], [76, 8], [50, 36]], K.green), P([[24, 8], [50, 36], [76, 8], [60, 30], [40, 30]], K.red)];
    if (o.v === 4) return [E(50, 56, 46, 12, K.green), P(petals(50, 36, 18, 6, 0.45), K.pink), C(50, 36, 5, K.yellow)];
    if (o.v === 5) return [S([[30, 70], [44, 50], [36, 30], [54, 12], [60, 0]], st(K.green, 3)), P(leaf(42, 46, 66, 40, 12), K.green), P(leaf(38, 32, 14, 22, 12), K.green), P(leaf(54, 12, 78, 10, 10), K.lgreen)];
    var s = [];
    [[14, 70, 8, 26], [30, 70, 22, 6], [46, 70, 44, 18], [62, 70, 68, 4], [78, 70, 90, 22]].forEach(function (q) { s.push(P([[q[0] - 6, q[1]], [q[2], q[3]], [q[0] + 6, q[1]]], K.green)); });
    return s;
  });
  def('planet', '星球', 'scifi', '星球 行星 土星 木星 火星 金星 水星 太陽系 小行星 星雲 超新星 光年 平行宇宙 外星球', { w: 100, h: 80, sz: 4, sky: 1, kv: { 火星: { color: K.orange, nor: 1 }, 金星: { color: K.gold, nor: 1 }, 水星: { color: K.gray, nor: 1 }, 木星: { color: K.tan, band: 1, nor: 1 }, 太陽系: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [C(12, 40, 12, K.yellow), C(36, 40, 5, K.orange), C(54, 40, 7, K.lblue), C(78, 40, 9, K.tan), E(78, 40, 16, 4, null, st(K.gold, 1))];
    var c = o.color || K.lav, s = [];
    if (!o.nor) s.push(P(ell(50, 40, 48, 14, 180, 360, 12).concat(ell(50, 40, 38, 9, 360, 180, 10)), K.gold));
    s.push(C(50, 40, 28, c), C(42, 30, 5, shade(c, 0.85), NO), C(60, 50, 4, shade(c, 0.85), NO));
    if (o.band) s.push(S([[24, 34], [50, 38], [76, 34]], st(K.brown, 1.4)), S([[25, 48], [50, 52], [75, 48]], st(K.brown, 1.4)));
    if (!o.nor) s.push(P(ell(50, 40, 48, 14, 0, 180, 12).concat(ell(50, 40, 38, 9, 180, 0, 10)), K.gold));
    return s;
  });
  def('satellite', '衛星', 'scifi', '衛星 人造衛星 太空望遠鏡 天線 雷達 太陽能板 衛星導航 訊號 太空垃圾', { w: 100, h: 70, sz: 3, sky: 1 }, function (R, o) {
    return [P(rot(rr(2, 26, 34, 44, 1), 18, 35, -8), K.blue), P(rot(rr(66, 26, 98, 44, 1), 82, 35, -8), K.blue), P(rr(36, 22, 64, 48, 3), K.silver), P(ell(50, 22, 12, 8, 180, 360, 8), K.white), L([[50, 14], [50, 4]], 1), D(50, 4, 2, K.red)];
  });
  def('meteor', '隕石', 'scifi', '隕石 彗星 流星雨 隕石坑 火流星 掃把星 撞地球', { w: 100, h: 80, sz: 3, sky: 1 }, function (R, o) {
    return [P([[56, 26], [4, 70], [64, 52]], K.lyellow, NO), P([[58, 30], [14, 74], [62, 46]], K.orange, NO), C(70, 32, 22, K.brown), C(64, 26, 5, K.dbrown, NO), C(78, 38, 6, K.dbrown, NO), C(72, 20, 3, K.dbrown, NO)];
  });
  def('blackhole', '黑洞', 'scifi', '黑洞 蟲洞 時空隧道 時空旅行 異次元 反重力 重力反轉', { w: 100, h: 80, sz: 4, sky: 1 }, function (R, o) {
    return [E(50, 40, 48, 30, K.lav), S(spiral(50, 40, 44, 2.4, 30), st(K.purple, 1.6)), E(50, 40, 16, 11, K.black), C(14, 12, 1.6, K.yellow), C(88, 70, 1.4, K.yellow)];
  });

  // ═════════ 部件：奇幻、節慶、恐怖 ═════════
  def('lantern', '天燈', 'festival', '天燈 放天燈 孔明燈 許願燈 燈籠 紅燈籠 花燈 元宵節 燈會 猜燈謎 提燈籠 河燈 水燈 點燈儀式 燈飾 元宵', { w: 70, h: 100, sz: 2, sky: 1, hold: 'up', grip: [0.5, 0.98],
    kv: { 放天燈: { by: 'hold' }, 燈籠: { v: 1 }, 紅燈籠: { v: 1 }, 提燈籠: { v: 1, by: 'hold' }, 花燈: { v: 1 }, 燈會: { v: 1 }, 猜燈謎: { v: 1 }, 燈飾: { v: 1 }, 元宵節: { v: 1 }, 元宵: { v: 1 } } }, function (R, o) {
    if (o.v === 1) {
      var c = o.color || K.red;
      return [L([[35, 0], [35, 14]], 1), P(rr(22, 12, 48, 20, 2), K.gold), E(35, 50, 30, 32, c), S([[24, 22], [16, 50], [24, 78]], st(shade(c, 0.75), 1)), S([[46, 22], [54, 50], [46, 78]], st(shade(c, 0.75), 1)), P(rr(22, 80, 48, 88, 2), K.gold), L([[35, 88], [35, 99]], st(K.red, 1.6))];
    }
    var p = o.color || K.lyellow;
    return [P(blob([[35, 4], [58, 10], [64, 30], [56, 74], [14, 74], [6, 30], [12, 10]], 5), p), S([[20, 14], [18, 40], [22, 70]], st(K.lorange, 1)), S([[50, 14], [52, 40], [48, 70]], st(K.lorange, 1)), P(rr(14, 72, 56, 78, 2), K.lorange), P(drop(35, 88, 7, 14), K.orange), P(drop(35, 90, 3.5, 7), K.yellow, NO)];
  });
  def('firework', '煙火', 'festival', '煙火 煙花 放煙火 煙火大會 煙火秀 跨年 跨年倒數 新年快樂 元旦 鞭炮 拉炮 爆竹 國慶 慶祝 派對 煙火表演 仙女棒火花', { w: 100, h: 90, sz: 4, sky: 1, kv: { 鞭炮: { v: 1 }, 爆竹: { v: 1 }, 拉炮: { v: 2 }, 派對: { v: 2 } } }, function (R, o) {
    if (o.v === 1) { var s = [S([[50, 2], [48, 20], [52, 40], [48, 60], [50, 80]], st(K.dred, 1))]; [[38, 14], [56, 30], [40, 46], [56, 62]].forEach(function (q) { s.push(P(rot(rr(q[0] - 4, q[1] - 9, q[0] + 4, q[1] + 9, 2), q[0], q[1], q[0] < 50 ? -20 : 20), K.red)); }); return s.concat([P(rp(star(50, 84, 8, 3, 6), 0.5), K.yellow)]); }
    if (o.v === 2) return [P([[20, 86], [36, 54], [52, 70]], K.pink), L([[40, 50], [50, 26]], st(K.blue, 1.4)), L([[46, 56], [76, 40]], st(K.green, 1.4)), D(58, 20, 2.4, K.red), D(80, 30, 2.4, K.yellow), D(70, 12, 2, K.purple), S([[54, 60], [66, 62], [72, 74]], st(K.orange, 1.4))];
    function burst(cx, cy, r, c, n) { var p = []; for (var i = 0; i < n; i++) { var a = i / n * Math.PI * 2; p.push([cx + Math.cos(a) * r * 0.25, cy + Math.sin(a) * r * 0.25], [cx + Math.cos(a) * r, cy + Math.sin(a) * r], [cx + Math.cos(a) * r * 0.25, cy + Math.sin(a) * r * 0.25]); } return [L(p, st(c, 1.6)), D(cx, cy, r * 0.12, c)]; }
    return burst(34, 32, 28, K.red, 12).concat(burst(74, 26, 20, K.yellow, 10), burst(70, 66, 14, K.teal, 8), [S([[34, 88], [32, 70], [34, 60]], st(K.orange, 1))]);
  });
  def('redenvelope', '紅包', 'festival', '紅包 發紅包 壓歲錢 拜年 過年 春節 新年 年貨 守歲 恭喜發財 春聯 貼春聯 福字 年菜 發糕 年糕 除夕 新年願望 金元寶紅包', { w: 70, h: 100, sz: 1, hold: 1, kv: { 春聯: { v: 1 }, 貼春聯: { v: 1 }, 福字: { v: 2 } } }, function (R, o) {
    if (o.v === 1) return [Rt(4, 4, 18, 96, K.red), Rt(52, 4, 66, 96, K.red), Rt(14, 0, 56, 12, K.red), D(11, 30, 2, K.gold), D(59, 60, 2, K.gold)];
    if (o.v === 2) return [P([[35, 4], [68, 50], [35, 96], [2, 50]], K.red), P([[35, 14], [60, 50], [35, 86], [10, 50]], null, st(K.gold, 1.4)), C(35, 50, 8, K.gold)];
    return [P(rr(6, 6, 64, 94, 4), K.red), S([[6, 28], [35, 44], [64, 28]], st(K.dred, 1.2)), C(35, 46, 10, K.gold), C(35, 46, 5, null, st(K.orange, 1)), L([[18, 74], [52, 74]], st(K.gold, 1.4))];
  });
  def('zongzi', '粽子', 'festival', '粽子 包粽子 端午節 端午 肉粽 香包 立蛋', { w: 100, h: 84, sz: 1, hold: 1, eyes: [0.5, 0.56, 0.24] }, function (R, o) {
    return [P(rp([[50, 4], [94, 78], [6, 78]], 8), K.green), L([[50, 6], [30, 76]], st(K.dgreen, 0.9)), L([[60, 22], [76, 76]], st(K.dgreen, 0.9)), L([[14, 52], [86, 52]], st(K.tan, 2.2)), L([[50, 52], [56, 62], [62, 58]], st(K.tan, 1.4))];
  });
  def('mooncake', '月餅', 'festival', '月餅 中秋節 中秋 賞月 蛋黃酥 嫦娥 玉兔 吃月餅', { w: 100, h: 90, sz: 1, hold: 1, eyes: [0.5, 0.5, 0.3], kv: { 嫦娥: { moon: 1 }, 玉兔: { moon: 1 }, 賞月: { moon: 1 } } }, function (R, o) {
    var s = [P(petals(50, 50, 40, 12, 0.12), K.gold), C(50, 50, 28, K.lorange, NO), P(petals(50, 50, 14, 6, 0.4), null, st(K.brown, 1)), D(50, 50, 3, K.brown)];
    if (o.moon) s.unshift(C(82, 14, 12, K.lyellow));
    return s;
  });
  def('mask', '面具', 'festival', '面具 化妝舞會 狐狸面具 假面 臉譜 京劇臉譜 蒙面 舞會 假面舞會 鬼面具 天狗', { w: 100, h: 60, sz: 1, hold: 1, wear: 'face', ww: 1.15, fy: 0.5, kv: { 狐狸面具: { v: 1 }, 天狗: { v: 1, color: K.red } } }, function (R, o) {
    if (o.v === 1) return [P([[50, 58], [14, 40], [10, 14], [18, 2], [30, 14], [50, 12], [70, 14], [82, 2], [90, 14], [86, 40]], o.color || K.white), E(34, 30, 7, 3, K.black), E(66, 30, 7, 3, K.black), P([[22, 10], [26, 16], [20, 18]], K.red), P([[78, 10], [74, 16], [80, 18]], K.red), D(50, 50, 2.4, K.red)];
    var c = o.color || K.purple;
    return [P(blob([[50, 26], [70, 14], [94, 18], [92, 40], [70, 48], [50, 38], [30, 48], [8, 40], [6, 18], [30, 14]]), c), E(30, 30, 9, 6, K.black), E(70, 30, 9, 6, K.black), P(leaf(90, 20, 98, 0, 6), K.pink), D(50, 22, 2, K.gold)];
  });
  def('tombstone', '墓碑', 'spooky', '墓碑 墓地 墳墓 墓園 墳 古墓 公墓 掃墓 清明節 鬼故事 都市傳說', { w: 80, h: 100, sz: 3, eyes: [0.5, 0.4, 0.3] }, function (R, o) {
    return [P(ell(40, 40, 30, 32, 180, 360, 12).concat([[70, 92], [10, 92]]), o.color || K.lgray), L([[40, 22], [40, 52]], st(K.gray, 2.4)), L([[30, 32], [50, 32]], st(K.gray, 2.4)), L([[56, 60], [50, 70], [58, 78]], st(K.gray, 0.8)), P(ell(40, 98, 40, 10, 180, 360, 10), K.green)];
  });
  def('coffin', '棺材', 'spooky', '棺材 玻璃棺材 棺木 吸血鬼的棺材 白雪公主的棺材', { w: 60, h: 100, sz: 4, kv: { 玻璃棺材: { color: K.sky } } }, function (R, o) {
    var c = o.color || K.brown;
    return [P([[20, 2], [40, 2], [56, 26], [46, 98], [14, 98], [4, 26]], c), L([[30, 28], [30, 62]], st(c === K.brown ? K.gold : K.white, 2.4)), L([[20, 38], [40, 38]], st(c === K.brown ? K.gold : K.white, 2.4))];
  });
  def('web', '蜘蛛網', 'spooky', '蜘蛛網 蜘蛛絲 結網 網子 捕蟲網 魚網 網', { w: 100, h: 90, sz: 3, kv: { 捕蟲網: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [L([[10, 88], [52, 44]], st(K.brown, 2)), C(68, 30, 22, K.white, st(K.lgray, 1)), L([[52, 14], [84, 46], [68, 8], [68, 52], [46, 30], [90, 30]], st(K.lgray, 0.6)), C(68, 30, 22, null, st(K.dgray, 1.4))];
    var sp = [], rings = [[], [], []], cx = 50, cy = 40;
    for (var i = 0; i <= 8; i++) {
      var a = (i / 8) * Math.PI * 2, x = cx + Math.cos(a) * 48, y = cy + Math.sin(a) * 40;
      if (i < 8) sp.push([cx, cy], [x, y], [cx, cy]);
      [0.3, 0.6, 0.9].forEach(function (k, j) { rings[j].push([cx + Math.cos(a) * 48 * k, cy + Math.sin(a) * 40 * k]); });
    }
    return [L(sp, st(K.gray, 0.8)), L(rings[0], st(K.gray, 0.8)), L(rings[1], st(K.gray, 0.8)), L(rings[2], st(K.gray, 0.8)), L([[70, 0], [70, 62]], 0.5), C(70, 66, 4.5, K.black)];
  });
  def('wand', '魔法棒', 'fantasy', '魔法棒 魔杖 法杖 仙女棒 魔法 變身 咒語 施魔法 魔法陣 魔法學院 召喚 必殺技 變身手環 變身特寫 許三個願望 魔法契約', { w: 70, h: 100, sz: 1, hold: 1, hint: '魔法失靈 縮小術 隱身術 讀心術 飄浮術 瞬間移動 交換靈魂 巨大化 合體 預言' }, function (R, o) {
    var c = o.color || K.yellow;
    return [L([[10, 96], [40, 40]], st(K.dbrown, 3)), P(rp(star(46, 28, 20, 9, 5, -80), 1.5), c), P(star(14, 18, 6, 1.8, 4), K.lyellow, NO), P(star(62, 62, 5, 1.5, 4), K.lyellow, NO), D(60, 10, 1.6, c)];
  });
  def('sword', '劍', 'fantasy', '寶劍 劍 長劍 武士刀 勇者之劍 光劍 會說話的寶劍 劍道 擊劍 刀 匕首 大刀 石中劍', { w: 40, h: 100, sz: 2, hold: 1, kv: { 光劍: { color: K.lblue }, 武士刀: { v: 1 }, 匕首: { short: 1 } } }, function (R, o) {
    if (o.v === 1) return [P([[16, 70], [18, 30], [24, 6], [26, 30], [24, 70]], K.silver), E(20, 72, 10, 3, K.gold), P(rr(16, 74, 24, 98, 2), K.black)];
    var t = o.short ? 40 : 4;
    return [P([[16, 74], [16, t + 10], [20, t], [24, t + 10], [24, 74]], o.color || K.silver), L([[20, t + 12], [20, 70]], st(K.lgray, 0.8)), P(rr(4, 72, 36, 78, 3), K.gold), Rt(17, 78, 23, 92, K.brown), C(20, 95, 4, K.gold)];
  });
  def('shield', '盾牌', 'fantasy', '盾牌 盾 鎧甲 防護罩 能量罩 防禦 護盾', { w: 80, h: 100, sz: 2, hold: 1 }, function (R, o) {
    var c = o.color || K.blue;
    return [P([[4, 8], [40, 2], [76, 8], [74, 54], [40, 98], [6, 54]], K.silver), P([[12, 14], [40, 9], [68, 14], [66, 52], [40, 88], [14, 52]], c), P(rp(star(40, 44, 16, 7, 5), 1), K.yellow)];
  });
  def('bow', '弓箭', 'fantasy', '弓箭 弓 箭 射箭 弓道 精靈弓箭手 邱比特之箭 一箭穿心 弓箭手 射擊 標槍', { w: 80, h: 100, sz: 2, hold: 1, kv: { 一箭穿心: { heart: 1 }, 邱比特之箭: { heart: 1 } } }, function (R, o) {
    var s = [P(band([[30, 4], [52, 26], [58, 50], [52, 74], [30, 96]], 4, 4), K.brown), L([[30, 4], [30, 96]], 0.7), L([[4, 50], [74, 50]], st(K.dbrown, 1.4)), P([[70, 44], [80, 50], [70, 56]], K.gray), P([[4, 50], [10, 44], [16, 44], [10, 50], [16, 56], [10, 56]], K.red)];
    if (o.heart) s.push(P(heart(62, 50, 14), K.red));
    return s;
  });
  def('chest', '寶箱', 'fantasy', '寶箱 寶藏 藏寶 龍的寶藏 寶箱怪 金銀財寶 海盜寶藏 時光膠囊 百寶箱 尋寶', { w: 100, h: 84, sz: 2, hold: 1, top: 0.2, inside: [0.12, 0.36, 0.88, 0.7, 'peek'], kv: { 寶箱怪: { eyes: 1 } } }, function (R, o) {
    var s = back([P(ell(50, 36, 40, 14, 180, 360, 10), K.gold), C(36, 28, 5, K.yellow), C(60, 26, 5, K.yellow)]).concat([P(rr(10, 36, 90, 82, 3), K.brown), Rt(10, 36, 90, 44, K.dbrown), Rt(24, 36, 32, 82, K.gold), Rt(68, 36, 76, 82, K.gold), P(rr(44, 46, 56, 60, 2), K.gold)]);
    if (o.eyes) s.push(D(34, 52, 3, K.yellow), D(66, 52, 3, K.yellow));
    return s;
  });
  def('potion', '藥水', 'fantasy', '魔法藥水 藥水 毒藥水 縮小藥水 毒藥 試管 燒杯 實驗室 實驗 化學實驗 鍊金術 藥瓶 瓶子 寶特瓶 漂流瓶 玻璃瓶 罐子 吃藥 感冒藥 藥丸 膠囊 果醬', { w: 70, h: 100, sz: 1, hold: 1,
    kv: { 毒藥水: { color: K.purple }, 毒藥: { color: K.purple }, 縮小藥水: { color: K.pink }, 試管: { v: 1 }, 燒杯: { v: 2 }, 實驗室: { v: 2 }, 瓶子: { v: 3 }, 寶特瓶: { v: 3, color: K.sky }, 漂流瓶: { v: 3, note: 1 }, 玻璃瓶: { v: 3 }, 罐子: { v: 3 }, 果醬: { v: 3, color: K.red }, 吃藥: { v: 4 }, 感冒藥: { v: 4 }, 藥丸: { v: 4 }, 膠囊: { v: 4 } } }, function (R, o) {
    var c = o.color || pk(R, [K.green, K.pink, K.lblue, K.purple]);
    if (o.v === 1) return [P(rr(26, 4, 44, 96, 9), K.white), P(rr(27, 50, 43, 95, 8), c, NO), Rt(24, 2, 46, 8, K.lgray), D(33, 60, 2, K.white)];
    if (o.v === 2) return [P([[14, 20], [56, 20], [60, 96], [10, 96]], K.white), P([[12, 56], [58, 56], [60, 95], [10, 95]], c, NO), L([[14, 20], [8, 14]], 1), L([[18, 40], [26, 40], [18, 40], [18, 70], [24, 70]], st(K.lgray, 0.8))];
    if (o.v === 3) { var s = [P(rr(16, 30, 54, 96, 8), K.sky), P(rr(26, 10, 44, 32, 3), K.sky), Rt(24, 4, 46, 12, K.brown)]; if (o.note) s.push(P(rot(rr(24, 44, 46, 80, 1), 35, 62, 12), K.cream)); else s.push(P(rr(18, 56, 52, 94, 7), c, NO)); return s; }
    if (o.v === 4) return [P(rot(rr(10, 30, 60, 54, 12), 35, 42, -30), K.white), P(rot([[35, 30]].concat(ell(48, 42, 12, 12, 270, 450, 8), [[35, 54]]), 35, 42, -30), K.red), C(22, 78, 9, K.white), L([[16, 78], [28, 78]], 0.7)];
    return [P(rr(28, 6, 42, 32, 2), K.white), Rt(26, 2, 44, 10, K.brown), C(35, 64, 30, K.white), P(ell(35, 64, 29, 29, -10, 190, 10), c, NO), C(28, 70, 3, K.white, NO), C(42, 58, 2, K.white, NO)];
  });
  def('crystalball', '水晶球', 'fantasy', '水晶球 預言 占卜 算命 塔羅牌 命運 先知 魔鏡魔鏡', { w: 80, h: 100, sz: 1, hold: 1 }, function (R, o) {
    return [P([[16, 96], [64, 96], [56, 76], [24, 76]], K.gold), C(40, 44, 34, o.color || K.lav), S(spiral(40, 46, 18, 1.5, 14), st(K.white, 1)), A(40, 44, 28, 200, 250, st(K.white, 2)), D(56, 30, 2, K.white)];
  });
  def('slime', '史萊姆', 'fantasy', '史萊姆 果凍怪 黏液 鼻涕 怪物果凍 黏黏的', { w: 100, h: 80, sz: 2, live: 1, head: [0.5, 0.1, 0.6], eyes: [0.5, 0.56, 0.3], mouth: [0.5, 0.7] }, function (R, o) {
    var c = o.color || pk(R, [K.lgreen, K.lblue, K.pink]);
    return [P(blob([[50, 8], [66, 22], [86, 52], [96, 76], [4, 76], [14, 52], [34, 22]]), c), E(40, 30, 6, 9, shade(c, 1.4), NO)].concat(face(50, 54, 8, o.mood || 'happy', {}));
  });
  def('carpet', '魔毯', 'fantasy', '魔毯 飛毯 地毯 阿拉丁 腳踏墊 地墊 野餐墊', { w: 100, h: 50, sz: 4, sky: 1, seat: [0.5, 0.4], seatH: 0.72, kv: { 地毯: { ground: 1, color: K.red }, 腳踏墊: { ground: 1, color: K.tan }, 地墊: { ground: 1 }, 野餐墊: { ground: 1, color: K.red } } }, function (R, o) {
    var c = o.color || K.purple;
    return [P(wave(8, 92, 18, 3, 2).concat(wave(92, 8, 38, 3, 2)), c), P([[50, 22], [60, 28], [50, 34], [40, 28]], K.gold), L([[8, 18], [2, 16], [8, 18], [2, 22]], st(K.gold, 1)), L([[92, 38], [98, 36], [92, 38], [98, 42]], st(K.gold, 1)), S(wave(12, 88, 22, 3, 2), st(K.gold, 0.8))];
  });
  def('map', '地圖', 'fantasy', '地圖 藏寶圖 卷軸 古地圖 世界地圖 指南針 迷路 迷宮 導航 路線圖 羅盤 鏡子迷宮 汽車導航', { w: 100, h: 80, sz: 1, hold: 1, kv: { 指南針: { v: 1 }, 羅盤: { v: 1 }, 迷宮: { v: 2 }, 鏡子迷宮: { v: 2 } } }, function (R, o) {
    if (o.v === 1) return [C(50, 40, 36, K.gold), C(50, 40, 29, K.white), P([[50, 14], [56, 40], [44, 40]], K.red), P([[50, 66], [56, 40], [44, 40]], K.lgray), D(50, 40, 2.4, K.dgray)];
    if (o.v === 2) return [P(rr(10, 4, 90, 76, 2), K.lgreen), L([[18, 12], [82, 12], [82, 68], [26, 68], [26, 22], [72, 22], [72, 58], [36, 58], [36, 32], [62, 32], [62, 48], [46, 48]], st(K.dgreen, 2.4)), D(50, 42, 2.4, K.red)];
    return [P([[6, 8], [94, 4], [96, 74], [4, 78]], K.tan), L([[16, 64], [30, 56], [44, 60], [56, 46], [68, 38]], st(K.brown, 1.2)), P([[62, 32], [70, 22], [80, 30], [78, 38], [70, 44]], K.red, NO), P([[16, 20], [26, 10], [36, 20]], K.green), P(blob([[44, 18], [60, 14], [64, 24], [52, 30]]), K.lblue, NO), S([[6, 8], [4, 2], [12, 4]], st(K.brown, 1))];
  });
  def('monster', '怪物', 'spooky', '怪物 怪獸 妖怪 惡魔 魔鬼 獨眼怪 哥布林 巨魔 巨人 小惡魔 野獸 海怪 年獸 雪怪 牛頭人 最終頭目 反派 大魔王 黑影 影子怪 墨水怪 夢魘 惡作劇 鬼壓床 獨眼巨人 河童', { w: 90, h: 100, sz: 4, live: 1, head: [0.5, 0.12, 0.7], eyes: [0.5, 0.38, 0.4], mouth: [0.5, 0.56], hand: [0.94, 0.62],
    kv: { 惡魔: { color: K.red, horn: 1 }, 魔鬼: { color: K.red, horn: 1 }, 小惡魔: { color: K.red, horn: 1 }, 獨眼怪: { one: 1 }, 獨眼巨人: { one: 1, color: K.tan }, 雪怪: { color: K.white }, 年獸: { color: K.red, horn: 1 }, 黑影: { color: K.dgray }, 影子怪: { color: K.dgray }, 墨水怪: { color: K.black }, 哥布林: { color: K.green }, 河童: { color: K.teal }, 牛頭人: { color: K.brown, horn: 1 } } }, function (R, o) {
    var c = o.color || pk(R, [K.purple, K.green, K.teal, K.orange]), s = [];
    if (o.horn !== 0) s.push(P([[24, 22], [14, 2], [34, 16]], K.cream), P([[66, 22], [76, 2], [56, 16]], K.cream));
    s.push(E(26, 94, 12, 6, c), E(64, 94, 12, 6, c), P(band([[16, 56], [4, 70]], 9, 7), c), P(band([[74, 56], [86, 70]], 9, 7), c), P(fluff(45, 54, 34, 40, 10, 0.1), c));
    if (o.one) s.push(C(45, 38, 11, K.white), D(45, 38, 5)); else s.push(C(32, 38, 7, K.white), C(58, 38, 7, K.white), D(33, 39, 3.2), D(57, 39, 3.2));
    s.push(P([[30, 58], [60, 58], [55, 68], [35, 68]], K.dred), P([[34, 58], [38, 63], [42, 58], [48, 58], [52, 63], [56, 58]], K.white, 0.5));
    return s;
  });
  human('doll', '娃娃', 'thing', '娃娃 洋娃娃 布偶 木偶 斷線木偶 破舊的洋娃娃 會動的娃娃 紙娃娃 玩偶 小木偶 皮諾丘 變長的鼻子 謊言 不倒翁 扭蛋 夾娃娃機 稻草娃娃 吉祥物', { sz: 2, kv: { 皮諾丘: { nose: 1, hat: 1 }, 變長的鼻子: { nose: 1 }, 謊言: { nose: 1 }, 小木偶: { nose: 1, hat: 1 }, 木偶: { nose: 1 } } }, { dress: 1, top: K.red, hair: 'twin', hairC: K.orange,
    faceFn: function (m) { return [D(24, 28, 2.2), D(36, 28, 2.2), E(19, 34, 3, 2, K.blush, NO), E(41, 34, 3, 2, K.blush, NO)]; },
    propFn: function (R, o) { return o.nose ? [P([[30, 30], [52, 29], [30, 34]], K.tan)] : [L([[21, 64], [25, 66], [29, 64]], 0.6)]; } });

  // ═════════ 部件：運動、音樂、玩具、工具 ═════════
  def('basketball', '籃球', 'sport', '籃球 打籃球 籃框 灌籃 三分球 籃球場 投籃 籃球員 nba 球員', { w: 100, h: 100, sz: 1, hold: 1, hs: 0.6, eyes: [0.5, 0.5, 0.3], kv: { 籃框: { hoop: 1 }, 灌籃: { hoop: 1 }, 投籃: { hoop: 1 }, 打籃球: { by: 'hold' } } }, function (R, o) {
    if (o.hoop) return [P(rr(10, 2, 90, 50, 3), K.white), P(rr(36, 22, 64, 42, 1), null, st(K.red, 1.2)), L([[30, 52], [38, 82], [46, 52], [54, 82], [62, 52], [70, 52], [62, 82], [38, 82]], st(K.lgray, 0.8)), E(50, 52, 20, 4, null, st(K.orange, 2)), C(80, 78, 12, K.orange)];
    return [C(50, 50, 46, o.color || K.orange), L([[50, 4], [50, 96]], 1), L([[4, 50], [96, 50]], 1), S([[18, 16], [30, 50], [18, 84]], 1), S([[82, 16], [70, 50], [82, 84]], 1)];
  });
  def('baseball', '棒球', 'sport', '棒球 球棒 全壘打 棒球場 打棒球 棒球手套 投手 打擊 棒球員 打者', { w: 100, h: 100, sz: 1, hold: 1, grip: [0.15, 0.85], kv: { 球棒: { v: 1 }, 棒球手套: { v: 2 }, 打棒球: { v: 1, by: 'hold' }, 打擊: { v: 1, by: 'hold' }, 打者: { v: 1, by: 'hold' } } }, function (R, o) {
    var ball = [C(70, 70, 24, K.white), A(46, 70, 16, 300, 420, st(K.red, 1)), A(94, 70, 16, 120, 240, st(K.red, 1))];
    if (o.v === 2) return [P(blob([[20, 90], [10, 50], [16, 14], [30, 20], [36, 6], [50, 14], [60, 8], [70, 22], [86, 40], [80, 80], [50, 96]]), K.brown), L([[34, 22], [36, 50]], st(K.dbrown, 0.8)), L([[50, 18], [52, 50]], st(K.dbrown, 0.8)), C(60, 66, 14, K.white)];
    var bat = [P(band([[10, 92], [56, 36], [84, 8]], 5, 14), K.tan), C(9, 93, 4.5, K.tan), L([[13, 88], [21, 78]], st(K.dgray, 3))];
    return o.v === 1 ? bat : bat.concat(ball);
  });
  def('racket', '球拍', 'sport', '網球 網球拍 羽毛球 羽毛球拍 桌球 乒乓球 球拍 打網球 打羽毛球 打桌球', { w: 70, h: 100, sz: 1, hold: 1, grip: [0.5, 0.85], kv: { 羽毛球: { v: 1 }, 打羽毛球: { shuttle: 1, by: 'hold' }, 羽毛球拍: { shuttle: 1 }, 桌球: { v: 2 }, 乒乓球: { v: 2 }, 打桌球: { v: 2, by: 'hold' }, 打網球: { by: 'hold' } } }, function (R, o) {
    if (o.v === 1) return [P([[16, 6], [54, 6], [42, 64], [28, 64]], K.white), L([[24, 8], [31, 62], [35, 6], [39, 62], [46, 8]], st(K.lgray, 0.6)), P(ell(35, 64, 8, 10, 0, 180, 8), K.red)];
    if (o.v === 2) return [P(rr(29, 56, 41, 94, 3), K.brown), C(35, 34, 28, K.red), C(60, 84, 7, K.white)];
    var g = [], h = [];
    for (var x = 21; x <= 49; x += 7) { var d = 30 * Math.sqrt(1 - Math.pow((x - 35) / 26, 2)); g.push([x, 34 - d], [x, 34 + d], [x, 34 - d]); }
    for (var y = 16; y <= 52; y += 9) { var e = 26 * Math.sqrt(1 - Math.pow((y - 34) / 30, 2)); h.push([35 - e, y], [35 + e, y], [35 - e, y]); }
    return [L(g, st(K.lgray, 0.6)), L(h, st(K.lgray, 0.6)), E(35, 34, 26, 30, null, st(o.color || K.red, 3)), L([[29, 63], [35, 70], [41, 63]], 1.4), P(rr(31, 68, 39, 98, 2), K.dgray)].concat(o.shuttle ? [P([[54, 76], [66, 76], [63, 88], [57, 88]], K.white), P(ell(60, 88, 3.5, 4, 0, 180, 6), K.red)] : [C(60, 86, 8, K.lgreen)]);
  });
  def('ball', '球', 'sport', '球 排球 躲避球 橄欖球 美式足球 保齡球 高爾夫球 打球 丟球 接球 彈力球 皮球 打排球 打保齡球 打高爾夫 踢球', { w: 100, h: 100, sz: 1, hold: 1, hs: 0.6,
    kv: { 排球: { v: 1 }, 打排球: { v: 1, by: 'hold' }, 丟球: { by: 'hold' }, 接球: { by: 'hold' }, 橄欖球: { v: 2 }, 美式足球: { v: 2 }, 保齡球: { v: 3 }, 打保齡球: { v: 3 }, 高爾夫球: { v: 4 }, 打高爾夫: { v: 4 } } }, function (R, o) {
    if (o.v === 1) return [C(50, 50, 44, K.white), P([[50, 50]].concat(ell(50, 50, 44, 44, 200, 290, 6)), K.lblue, NO), S([[22, 16], [44, 40], [50, 50]], 1), S([[50, 50], [84, 40], [94, 58]], 1), S([[50, 50], [44, 76], [24, 88]], 1)];
    if (o.v === 2) { var r = function (q) { return rot(q, 50, 50, -30); }; return [P(r(ell(50, 50, 46, 27, 0, 360, 24)), K.brown), L(r([[32, 50], [68, 50]]), st(K.white, 1.6)), L(r([[40, 44], [40, 56], [50, 56], [50, 44], [60, 44], [60, 56]]), st(K.white, 1.2))]; }
    if (o.v === 3) return [P(blob([[72, 6], [78, 14], [76, 30], [84, 56], [82, 90], [62, 90], [60, 56], [68, 30], [66, 14]]), K.white), Rt(66, 24, 78, 28, K.red), C(34, 68, 28, K.navy), D(28, 58, 3, K.black), D(38, 56, 3, K.black), D(33, 66, 3, K.black)];
    if (o.v === 4) return [L([[66, 4], [42, 84]], st(K.gray, 1.6)), P([[32, 82], [48, 82], [50, 90], [30, 90]], K.dgray), C(72, 80, 8, K.white), P([[69, 88], [75, 88], [72, 98]], K.red)];
    var c = o.color || K.red;
    return [C(50, 50, 44, c), S([[8, 44], [50, 56], [92, 44]], st(K.white, 2.2)), A(50, 50, 36, 200, 250, st(K.white, 2))];
  });
  def('trophy', '獎盃', 'sport', '獎盃 冠軍 第一名 獎牌 金牌 銀牌 銅牌 頒獎台 頒獎 得獎 優勝 冠軍盃 頒獎典禮 最佳 獎 得冠軍', { w: 80, h: 100, sz: 1, hold: 1, kv: { 獎牌: { v: 1 }, 金牌: { v: 1 }, 銀牌: { v: 1, color: K.silver }, 銅牌: { v: 1, color: K.lbrown }, 頒獎台: { v: 2 } } }, function (R, o) {
    var c = o.color || K.gold;
    if (o.v === 1) return [P([[22, 2], [36, 2], [44, 40], [36, 44]], K.blue), P([[58, 2], [44, 2], [36, 40], [44, 44]], K.red), C(40, 66, 24, c), C(40, 66, 17, null, st(shade(c, 0.8), 1.2)), P(rp(star(40, 66, 10, 4.5, 5), 0.6), shade(c, 0.8), NO)];
    if (o.v === 2) return [Rt(27, 40, 53, 98, K.gold), Rt(2, 58, 27, 98, K.silver), Rt(53, 70, 78, 98, K.lbrown), P(rp(star(40, 24, 12, 5, 5), 0.8), K.yellow)];
    return [A(16, 30, 12, 90, 270, st(c, 3)), A(64, 30, 12, 270, 450, st(c, 3)), P([[14, 8], [66, 8], [62, 34], [50, 52], [30, 52], [18, 34]], c), Rt(36, 52, 44, 70, c), P(rr(22, 70, 58, 80, 2), c), P(rr(16, 80, 64, 96, 2), K.brown), P(rp(star(40, 28, 9, 4, 5), 0.5), K.yellow, NO)];
  });
  def('skateboard', '滑板', 'sport', '滑板 溜滑板 玩滑板 滑板車 懸浮滑板 直排輪 溜冰 溜冰鞋 溜冰場 花式溜冰 滑板少年', { w: 100, h: 50, sz: 2, hold: 1, seat: [0.5, 0.4], seatH: 0.98,
    kv: { 溜滑板: { by: 'ride' }, 玩滑板: { by: 'ride' }, 滑板車: { v: 1 }, 懸浮滑板: { hover: 1 }, 直排輪: { v: 2 }, 溜冰: { v: 2 }, 溜冰鞋: { v: 2 }, 溜冰場: { v: 2 }, 花式溜冰: { v: 2 } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.teal, K.purple, K.orange]);
    if (o.v === 1) return [L([[80, 38], [76, 4]], st(K.dgray, 2.2)), L([[64, 4], [88, 4]], st(K.dgray, 2)), P(rr(12, 34, 84, 40, 2), c), C(16, 43, 5, K.dgray), C(80, 43, 5, K.dgray)];
    if (o.v === 2) return [P([[20, 2], [50, 2], [52, 22], [86, 26], [90, 36], [16, 36]], c), Rt(16, 36, 90, 39, K.dgray), C(26, 44, 5, K.yellow), C(46, 44, 5, K.yellow), C(66, 44, 5, K.yellow), C(84, 44, 5, K.yellow)];
    var s = [P(rr(4, 20, 96, 28, 4), c), L([[14, 24], [86, 24]], st(shade(c, 1.3), 0.8))];
    if (o.hover) s.push(L([[20, 36], [80, 36]], st(K.lblue, 1.6)), L([[30, 42], [70, 42]], st(K.lblue, 1.2))); else s.push(C(22, 34, 6, K.dgray), C(78, 34, 6, K.dgray));
    return s;
  });
  def('swimring', '游泳圈', 'sport', '游泳圈 救生圈 救生員 泳圈 浮板 泳鏡 泳衣 泳帽', { w: 100, h: 100, sz: 2, hold: 1 }, function (R, o) {
    var s = [C(50, 50, 46, o.color || K.red)];
    [[20, 60], [110, 150], [200, 240], [290, 330]].forEach(function (q) { s.push(P(ell(50, 50, 46, 46, q[0], q[1], 4).concat(ell(50, 50, 22, 22, q[1], q[0], 3)), K.white, NO)); });
    return s.concat([C(50, 50, 22, K.paper), C(50, 50, 46, null), A(50, 50, 34, 200, 250, st(K.white, 2))]);
  });
  def('dumbbell', '啞鈴', 'sport', '啞鈴 舉重 健身房 健身 健身教練 肌肉 力量 重訓 槓鈴 深蹲 伏地挺身 仰臥起坐 健身操 運動員 練身體', { w: 100, h: 60, sz: 1, hold: 1, kv: { 舉重: { by: 'hold' } } }, function (R, o) {
    var c = o.color || K.dgray;
    return [Rt(20, 27, 80, 33, K.silver), P(rr(10, 8, 22, 52, 3), c), P(rr(2, 14, 12, 46, 3), c), P(rr(78, 8, 90, 52, 3), c), P(rr(88, 14, 98, 46, 3), c)];
  });
  def('whistle', '哨子', 'sport', '哨子 裁判 犯規 紅牌 黃牌 吹哨 教練 吹口哨 口哨', { w: 100, h: 70, sz: 1, hold: 1, kv: { 紅牌: { v: 1 }, 黃牌: { v: 1, color: K.yellow } } }, function (R, o) {
    if (o.v === 1) return [P(rot(rr(30, 6, 70, 64, 3), 50, 35, 10), o.color || K.red), L([[78, 14], [88, 8]], st(K.dgray, 1)), L([[80, 26], [92, 24]], st(K.dgray, 1))];
    var c = o.color || K.silver;
    return [S([[20, 30], [10, 8], [30, 2], [40, 20]], st(K.red, 1.2)), C(44, 44, 22, c), P(rr(44, 22, 96, 40, 4), c), Rt(56, 22, 64, 30, K.dgray), D(44, 44, 5, K.lgray)];
  });
  def('kite', '風箏', 'thing', '風箏 放風箏 紙鳶 飛風箏', { w: 70, h: 100, sz: 2, sky: 1, hold: 'up', grip: [0.5, 0.98], kv: { 放風箏: { by: 'hold' }, 飛風箏: { by: 'hold' } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.yellow, K.purple]);
    return [S([[35, 64], [28, 76], [40, 86], [34, 98]], 0.8), P([[35, 2], [62, 30], [35, 64], [8, 30]], c), L([[35, 2], [35, 64]], 0.8), L([[8, 30], [62, 30]], 0.8), P([[24, 74], [32, 78], [24, 82]], K.yellow), P([[44, 84], [36, 88], [44, 92]], K.yellow)];
  });
  def('jumprope', '跳繩', 'sport', '跳繩 呼拉圈 扯鈴 踢毽子 毽子 繩子 繩索 走鋼索 拔河', { w: 100, h: 70, sz: 1, hold: 1, kv: { 呼拉圈: { v: 1 }, 扯鈴: { v: 2 }, 踢毽子: { v: 3 }, 毽子: { v: 3 } } }, function (R, o) {
    if (o.v === 1) return [E(50, 40, 46, 22, null, st(K.pink, 3)), L([[20, 22], [24, 28]], st(K.yellow, 3)), L([[76, 56], [80, 60]], st(K.yellow, 3))];
    if (o.v === 2) return [L([[6, 4], [40, 40], [60, 40], [94, 4]], 0.8), L([[6, 4], [4, 26]], st(K.brown, 2.4)), L([[94, 4], [96, 26]], st(K.brown, 2.4)), P([[34, 30], [50, 40], [34, 50]], K.red), P([[66, 30], [50, 40], [66, 50]], K.red)];
    if (o.v === 3) return [C(50, 58, 8, K.red), P([[46, 52], [30, 10], [44, 4], [50, 50]], K.green), P([[54, 52], [70, 10], [56, 4], [50, 50]], K.yellow), P([[50, 50], [44, 4], [56, 4]], K.red)];
    return [S([[14, 14], [20, 50], [50, 66], [80, 50], [86, 14]], st(K.red, 1.4)), P(rr(8, 2, 18, 22, 3), K.blue), P(rr(82, 2, 92, 22, 3), K.blue)];
  });
  def('ski', '滑雪', 'sport', '滑雪 雪板 滑雪板 雪杖 滑雪場 單板滑雪', { w: 100, h: 90, sz: 2, hold: 1 }, function (R, o) {
    return [P(rot(rr(4, 40, 96, 48, 4), 50, 44, -55), K.red), P(rot(rr(4, 40, 96, 48, 4), 50, 44, 55), K.blue), L([[30, 4], [30, 86]], st(K.dgray, 1.4)), L([[70, 4], [70, 86]], st(K.dgray, 1.4)), C(30, 80, 4, null, st(K.dgray, 1)), C(70, 80, 4, null, st(K.dgray, 1))];
  });
  def('boxing', '拳擊', 'sport', '拳擊 拳擊手套 打拳 摔角 柔道 跆拳道 空手道 相撲 武術 功夫 比腕力 拳頭', { w: 80, h: 100, sz: 1, hold: 1 }, function (R, o) {
    var c = o.color || K.red;
    return [P(blob([[20, 60], [10, 34], [18, 10], [44, 4], [66, 14], [70, 40], [60, 62]]), c), P(blob([[8, 38], [4, 52], [14, 62], [22, 54], [18, 40]]), c), P(rr(18, 60, 62, 94, 4), K.white), L([[18, 72], [62, 72]], st(c, 1.2)), A(40, 24, 14, 200, 280, st(shade(c, 1.4), 1.6))];
  });
  def('fishingrod', '釣竿', 'sport', '釣竿 釣魚 魚鉤 釣魚竿 去釣魚 魚餌', { w: 100, h: 100, sz: 2, hold: 'over', grip: [0.08, 0.92], kv: { 釣魚: { by: 'hold' }, 去釣魚: { by: 'hold' } } }, function (R, o) {
    return [L([[4, 96], [70, 6]], st(K.brown, 2)), C(16, 80, 5, K.gray), L([[70, 6], [86, 50]], 0.6), S([[86, 50], [86, 58], [82, 60], [80, 56]], st(K.gray, 1)), P(drop(86, 44, 4, 8), K.red)];
  });
  def('flag', '旗子', 'thing', '旗子 國旗 旗幟 終點線 揮旗 鯉魚旗 錦旗 旗 啦啦隊 加油團', { w: 80, h: 100, sz: 1, hold: 'up', grip: [0.13, 0.97], kv: { 終點線: { v: 1 }, 鯉魚旗: { v: 2 }, 揮旗: { by: 'hold' } } }, function (R, o) {
    var s = [L([[10, 4], [10, 98]], st(K.brown, 2.4)), C(10, 4, 3, K.gold)];
    if (o.v === 2) return s.concat([P(blob([[12, 12], [60, 10], [78, 22], [60, 34], [12, 32]]), K.red), D(58, 20, 3, K.white), S([[30, 16], [36, 22], [30, 28]], st(K.white, 1))]);
    if (o.v === 1) { s.push(P(wave(12, 76, 10, 2, 2).concat(wave(76, 12, 50, 2, 2)), K.white)); [[12, 10], [40, 10], [26, 30], [54, 30]].forEach(function (q) { s.push(Rt(q[0], q[1], q[0] + 14, q[1] + 10, K.black, NO)); }); return s; }
    return s.concat([P(wave(12, 76, 10, 3, 2).concat(wave(76, 12, 50, 3, 2)), o.color || pk(R, [K.red, K.blue, K.green, K.yellow])), P(rp(star(42, 30, 9, 4, 5), 0.5), K.white, NO)]);
  });
  def('piano', '鋼琴', 'music', '鋼琴 彈鋼琴 鋼琴家 半夜的鋼琴聲 電子琴 平台鋼琴 木琴 鋼琴課 琴鍵 手風琴', { w: 100, h: 84, sz: 5, kv: { 木琴: { v: 1 }, 手風琴: { v: 2 } } }, function (R, o) {
    if (o.v === 1) { var s = []; [K.red, K.orange, K.yellow, K.green, K.blue, K.purple].forEach(function (c, i) { s.push(P(rr(8 + i * 14, 20 + i * 4, 20 + i * 14, 70 - i * 4, 2), c)); }); return s.concat([L([[20, 4], [40, 20]], st(K.brown, 1.6)), C(18, 4, 3, K.red)]); }
    if (o.v === 2) return [P(rr(4, 14, 26, 74, 3), K.red), P(rr(74, 14, 96, 74, 3), K.red), P([[26, 18], [74, 18], [74, 70], [26, 70]], K.white), L([[34, 18], [34, 70], [42, 70], [42, 18], [50, 18], [50, 70], [58, 70], [58, 18], [66, 18], [66, 70]], st(K.dgray, 0.8))];
    var c = o.color || K.dbrown;
    return [P(rr(6, 4, 94, 50, 4), c), P(rr(30, 12, 70, 34, 2), K.white), L([[47, 28], [47, 16], [54, 21]], st(K.dgray, 1)), D(45, 28, 2.4, K.dgray), Rt(2, 48, 98, 54, shade(c, 1.25)), Rt(6, 54, 94, 70, K.white), L([[17, 54], [17, 70], [28, 70], [28, 54], [39, 54], [39, 70], [50, 70], [50, 54], [61, 54], [61, 70], [72, 70], [72, 54], [83, 54], [83, 70]], st(K.dgray, 0.6)), Rt(14, 54, 20, 63, K.black), Rt(25, 54, 31, 63, K.black), Rt(47, 54, 53, 63, K.black), Rt(58, 54, 64, 63, K.black), Rt(69, 54, 75, 63, K.black), Rt(8, 70, 14, 84, c), Rt(86, 70, 92, 84, c)];
  });
  def('drum', '鼓', 'music', '鼓 打鼓 爵士鼓 鼓手 鈴鼓 大鼓 小鼓 太鼓 腰鼓 節拍器 敲鑼打鼓 鑼', { w: 100, h: 90, sz: 2, hold: 1, kv: { 鈴鼓: { v: 1 }, 節拍器: { v: 2 }, 打鼓: { by: 'hold' } } }, function (R, o) {
    if (o.v === 1) return [C(50, 46, 40, K.tan), C(50, 46, 32, K.cream), C(18, 30, 5, K.gold), C(82, 30, 5, K.gold), C(30, 80, 5, K.gold), C(70, 80, 5, K.gold)];
    if (o.v === 2) return [P([[36, 6], [64, 6], [84, 86], [16, 86]], K.brown), P([[38, 20], [62, 20], [74, 70], [26, 70]], K.cream), L([[50, 70], [66, 24]], st(K.dgray, 1.6)), D(62, 34, 3, K.gold)];
    var c = o.color || K.red;
    return [E(50, 76, 40, 10, c), P([[10, 40], [90, 40], [90, 76], [10, 76]], c), L([[10, 44], [26, 72], [42, 44], [58, 72], [74, 44], [90, 72]], st(K.gold, 1.2)), E(50, 40, 40, 10, K.white), L([[10, 4], [44, 36]], st(K.tan, 2.4)), L([[90, 4], [56, 36]], st(K.tan, 2.4))];
  });
  def('violin', '小提琴', 'music', '小提琴 大提琴 拉小提琴 二胡 提琴 豎琴 古箏 琵琶', { w: 70, h: 100, sz: 1, hold: 1, kv: { 豎琴: { v: 1 }, 古箏: { v: 1 }, 拉小提琴: { by: 'hold' } } }, function (R, o) {
    if (o.v === 1) return [L([[12, 96], [12, 8], [30, 2], [44, 14], [62, 30], [62, 96], [12, 96]], st(K.gold, 3)), L([[22, 6], [22, 96], [32, 96], [32, 8], [42, 13], [42, 96], [52, 96], [52, 22]], st(K.lgray, 0.6)), Rt(8, 94, 66, 99, K.brown)];
    return [L([[58, 6], [14, 96]], st(K.dbrown, 1)), P(blob([[35, 40], [48, 42], [50, 56], [44, 64], [50, 74], [48, 92], [35, 96], [22, 92], [20, 74], [26, 64], [20, 56], [22, 42]]), K.brown), Rt(32, 8, 38, 48, K.dbrown), C(35, 6, 4, K.dbrown), S([[28, 62], [27, 68], [29, 74]], 0.7), S([[42, 62], [43, 68], [41, 74]], 0.7), Rt(30, 82, 40, 85, K.black)];
  });
  def('microphone', '麥克風', 'music', '麥克風 卡拉ok ktv 大聲公 喇叭 收音機 廣播 錄音帶 黑膠唱片 留聲機 唱片 擴音器 音響', { w: 70, h: 100, sz: 1, hold: 1,
    kv: { 大聲公: { v: 1 }, 擴音器: { v: 1 }, 喇叭: { v: 1 }, 收音機: { v: 2 }, 音響: { v: 2 }, 廣播: { v: 2 }, 錄音帶: { v: 3 }, 黑膠唱片: { v: 4 }, 唱片: { v: 4 }, 留聲機: { v: 5 } }, hint: '聲音 噪音 回音' }, function (R, o) {
    if (o.v === 1) return [P([[10, 40], [56, 18], [56, 78], [10, 60]], K.red), E(56, 48, 6, 30, K.white), P(rr(22, 58, 32, 86, 3), K.dgray), L([[60, 30], [68, 24]], 1), L([[62, 48], [70, 48]], 1)];
    if (o.v === 2) return [L([[50, 30], [62, 2]], 1.2), P(rr(2, 30, 68, 82, 6), K.teal), C(24, 56, 14, K.dgray), C(24, 56, 6, K.gray), Rt(44, 44, 60, 52, K.lyellow), C(52, 66, 4, K.white)];
    if (o.v === 3) return [P(rr(2, 24, 68, 76, 4), K.dgray), Rt(10, 30, 60, 50, K.white), C(22, 58, 7, K.white), C(48, 58, 7, K.white), Rt(26, 54, 44, 62, K.lgray)];
    if (o.v === 4) return [C(35, 50, 33, K.black), A(35, 50, 24, 200, 260, st(K.gray, 0.8)), A(35, 50, 18, 20, 80, st(K.gray, 0.8)), C(35, 50, 10, K.red), D(35, 50, 2, K.paper)];
    if (o.v === 5) return [P(rr(6, 70, 64, 96, 3), K.brown), L([[35, 70], [35, 56], [44, 40]], st(K.gold, 2)), P([[40, 44], [36, 10], [68, 2], [62, 30]], K.gold), E(52, 6, 16, 6, K.lyellow), E(35, 70, 22, 4, K.black)];
    return [P(rr(30, 40, 40, 96, 4), K.dgray), Rt(28, 40, 42, 46, K.silver), C(35, 22, 18, K.silver), L([[22, 14], [48, 30], [22, 30], [48, 14]], st(K.gray, 0.6))];
  });
  def('trumpet', '小號', 'music', '小號 薩克斯風 長笛 直笛 口琴 號角 吹喇叭 管樂 樂團 銅管 法國號 吹直笛 管樂隊', { w: 100, h: 60, sz: 1, hold: 1, kv: { 長笛: { v: 1 }, 直笛: { v: 1 }, 吹直笛: { v: 1, by: 'hold' }, 口琴: { v: 2 }, 薩克斯風: { v: 3 }, 吹喇叭: { by: 'hold' } } }, function (R, o) {
    if (o.v === 1) return [P(rr(4, 26, 96, 34, 4), o.color || K.white), D(30, 30, 1.6), D(42, 30, 1.6), D(54, 30, 1.6), D(66, 30, 1.6)];
    if (o.v === 2) return [P(rr(10, 18, 90, 42, 3), K.silver), Rt(10, 28, 90, 32, K.dgray), L([[22, 28], [22, 32], [34, 32], [34, 28], [46, 28], [46, 32], [58, 32], [58, 28], [70, 28], [70, 32]], st(K.silver, 0.8))];
    if (o.v === 3) return [P(band([[40, 6], [44, 30], [42, 46], [56, 52], [70, 40]], 6, 12), K.gold), E(72, 36, 9, 7, shade(K.gold, 0.8)), L([[40, 6], [30, 4]], st(K.dgray, 2))];
    var c = K.gold;
    return [Rt(4, 28, 70, 33, c), P([[66, 30], [96, 10], [96, 52]], c), E(96, 31, 3, 21, shade(c, 0.85)), P(rr(26, 33, 56, 44, 4), null, st(c, 2)), Rt(32, 18, 36, 28, c), Rt(40, 18, 44, 28, c), Rt(48, 18, 52, 28, c)];
  });
  def('headphones', '耳機', 'music', '耳機 打結的耳機線 耳罩 戴耳機 藍牙耳機 耳麥', { w: 100, h: 90, sz: 1, hold: 1, wear: 'head', ww: 1.25, fy: 0.4, kv: { 戴耳機: { by: 'wear' } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.dgray, K.teal]);
    return [A(50, 50, 38, 180, 360, st(c, 4)), P(rr(4, 46, 24, 82, 6), c), P(rr(76, 46, 96, 82, 6), c), P(rr(16, 52, 26, 76, 3), K.dgray), P(rr(74, 52, 84, 76, 3), K.dgray)];
  });
  def('blocks', '積木', 'thing', '積木 樂高 疊疊樂 堆積木 玩具 玩具箱', { w: 90, h: 90, sz: 1, hold: 1 }, function (R, o) {
    return [P(rr(4, 50, 44, 88, 2), K.red), P(rr(44, 50, 84, 88, 2), K.blue), P(rr(24, 12, 64, 50, 2), K.yellow), D(24, 69, 4, K.white), P([[54, 78], [74, 78], [64, 60]], K.white, NO), C(44, 31, 7, K.orange, NO)];
  });
  def('dice', '骰子', 'thing', '骰子 擲骰子 大富翁 桌遊 擲骰', { w: 90, h: 90, sz: 1, hold: 1 }, function (R, o) {
    return [P([[45, 4], [86, 22], [45, 40], [4, 22]], K.white), P([[4, 22], [45, 40], [45, 86], [4, 68]], K.lgray), P([[86, 22], [45, 40], [45, 86], [86, 68]], K.white), E(45, 22, 6, 3, K.red), D(16, 42, 3), D(32, 66, 3), D(56, 46, 3), D(65, 56, 3), D(75, 66, 3)];
  });
  def('cards', '撲克牌', 'thing', '撲克牌 撲克 紙牌 卡牌 抽卡 抽籤 撲克牌士兵 魔術 卡片 感謝卡 寫賀卡 賀卡 許願卡 生日卡 卡通卡', { w: 90, h: 100, sz: 1, hold: 1, kv: { 感謝卡: { v: 1 }, 寫賀卡: { v: 1 }, 賀卡: { v: 1 }, 許願卡: { v: 1 }, 生日卡: { v: 1 }, 卡片: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P([[10, 30], [80, 20], [86, 86], [16, 96]], K.pink), P([[10, 30], [80, 20], [48, 56]], shade(K.pink, 0.9)), P(heart(50, 66, 22), K.red)];
    return [P(rot(rr(10, 12, 60, 86, 4), 35, 49, -12), K.white), P(rot(rr(30, 10, 80, 84, 4), 55, 47, 10), K.white), P(heart(56, 47, 20), K.red), P(heart(40, 20, 7), K.red, NO), P(heart(72, 76, 7), K.red, NO)];
  });
  function face3(O, U, V) { var f = function (a, b) { return [O[0] + U[0] * a + V[0] * b, O[1] + U[1] * a + V[1] * b]; }; return [f(1 / 3, 0), f(1 / 3, 1), f(2 / 3, 1), f(2 / 3, 0), f(1, 0), f(1, 1 / 3), f(0, 1 / 3), f(0, 2 / 3), f(1, 2 / 3)]; }
  def('puzzle', '拼圖', 'thing', '拼圖 謎題 益智遊戲 魔術方塊 解謎 密室逃脫 暗號 密碼 謎團 猜謎', { w: 90, h: 90, sz: 1, hold: 1, kv: { 魔術方塊: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P([[45, 4], [86, 22], [45, 40], [4, 22]], K.yellow), P([[4, 22], [45, 40], [45, 86], [4, 68]], K.red), P([[86, 22], [45, 40], [45, 86], [86, 68]], K.blue), L(face3([4, 22], [41, -18], [41, 18]), 0.8), L(face3([4, 22], [41, 18], [0, 46]), 0.8), L(face3([45, 40], [41, -18], [0, 46]), 0.8)];
    return [P([[10, 22], [32, 22]].concat(ell(40, 15, 9, 9, 150, 390, 8), [[48, 22], [72, 22], [72, 41]], ell(79, 49, 9, 9, 240, 480, 8), [[72, 57], [72, 82], [10, 82]]), o.color || K.teal), L([[16, 30], [16, 46]], st(K.white, 1.4)), D(60, 70, 1.6, shade(o.color || K.teal, 0.7))];
  });
  def('bubbles', '泡泡', 'thing', '泡泡 吹泡泡 肥皂泡 泡泡水 泡泡機', { w: 100, h: 100, sz: 1, hold: 1, kv: { 吹泡泡: { by: 'hold' } } }, function (R, o) {
    return [L([[10, 96], [30, 66]], st(K.pink, 2.4)), C(36, 56, 10, null, st(K.pink, 2.4)), C(62, 40, 16, K.sky, 0.8), C(84, 18, 10, K.sky, 0.8), C(60, 78, 8, K.sky, 0.8), A(62, 40, 11, 200, 250, st(K.white, 1.6)), A(84, 18, 6, 200, 250, st(K.white, 1.2))];
  });
  def('toytop', '陀螺', 'thing', '陀螺 溜溜球 彈珠 打陀螺 玻璃彈珠', { w: 80, h: 100, sz: 1, hold: 1, kv: { 溜溜球: { v: 1 }, 彈珠: { v: 2 }, 玻璃彈珠: { v: 2 } } }, function (R, o) {
    if (o.v === 1) return [L([[40, 2], [40, 40]], 0.8), C(40, 62, 28, K.red), C(40, 62, 10, K.white), L([[12, 62], [68, 62]], st(K.dred, 1))];
    if (o.v === 2) return [C(22, 70, 16, K.lblue), C(58, 72, 14, K.lgreen), C(42, 40, 14, K.pink), S([[16, 64], [22, 72], [28, 66]], st(K.blue, 1.4)), D(52, 66, 2, K.white)];
    return [L([[40, 2], [40, 20]], st(K.dbrown, 2.4)), P([[6, 34], [74, 34], [44, 96], [36, 96]], K.red), P(ell(40, 34, 34, 14, 180, 360, 10), K.yellow), S([[14, 44], [40, 52], [66, 44]], st(K.white, 1.6))];
  });
  def('tools', '鐵鎚', 'thing', '鐵鎚 鎚子 槌子 釘子 修理 工具 工具箱 扳手 螺絲起子 鉗子 鋸子 斧頭 電鑽 螺絲 木頭 伐木 木材', { w: 100, h: 90, sz: 1, hold: 1,
    kv: { 扳手: { v: 1 }, 鉗子: { v: 1 }, 鋸子: { v: 2 }, 斧頭: { v: 3 }, 伐木: { v: 3 }, 螺絲起子: { v: 4 }, 螺絲: { v: 4 }, 電鑽: { v: 4 }, 工具箱: { v: 5 }, 木頭: { v: 6 }, 木材: { v: 6 } } }, function (R, o) {
    if (o.v === 1) return [P(rot(rr(44, 30, 56, 88, 4), 50, 50, 30), K.silver), C(30, 18, 15, K.silver), P([[24, 2], [36, 2], [33, 16], [27, 16]], K.paper, NO), D(64, 74, 2.4, K.gray)];
    if (o.v === 2) return [P([[4, 30], [74, 30], [74, 50], [4, 58]], K.silver), L(zig(4, 58, 74, 50, 2.4, 14), st(K.dgray, 0.8)), P(rr(72, 24, 96, 56, 6), K.red), E(84, 40, 5, 7, K.paper)];
    if (o.v === 3) return [P(rr(46, 10, 54, 88, 3), K.lbrown), P([[54, 12], [86, 4], [92, 30], [54, 34]], K.silver), L([[60, 14], [84, 8]], st(K.white, 1))];
    if (o.v === 4) return [P(rr(4, 36, 40, 54, 6), K.yellow), Rt(40, 42, 86, 48, K.silver), P([[86, 41], [96, 45], [86, 49]], K.silver)];
    if (o.v === 5) return [A(50, 32, 14, 180, 360, st(K.dgray, 3)), P(rr(6, 32, 94, 82, 4), K.red), Rt(6, 46, 94, 50, K.dred), Rt(44, 44, 56, 54, K.silver)];
    if (o.v === 6) return [P(rr(10, 30, 86, 62, 16), K.lbrown), E(84, 46, 10, 16, K.tan), E(84, 46, 5, 8, null, st(K.brown, 0.8)), L([[24, 40], [60, 40]], st(K.brown, 0.8))];
    return [P(rr(44, 30, 56, 88, 3), K.lbrown), P(rr(14, 10, 86, 32, 3), K.gray), L([[14, 16], [6, 8]], st(K.gray, 2)), L([[88, 60], [88, 86]], st(K.gray, 1.6)), Rt(82, 58, 94, 61, K.gray)];
  });
  def('ladder', '梯子', 'thing', '梯子 爬梯子 樓梯 爬樓梯 階梯 樓梯間 梯 電梯', { w: 60, h: 100, sz: 4, kv: { 樓梯: { v: 1 }, 爬樓梯: { v: 1 }, 階梯: { v: 1 }, 樓梯間: { v: 1 }, 電梯: { v: 2 } } }, function (R, o) {
    if (o.v === 1) return [P([[2, 98], [2, 80], [20, 80], [20, 60], [38, 60], [38, 40], [58, 40], [58, 98]], K.tan), L([[2, 80], [20, 80], [20, 60], [38, 60], [38, 40], [58, 40]], st(K.brown, 1.4)), L([[8, 70], [26, 50], [44, 30], [58, 24]], st(K.brown, 1))];
    if (o.v === 2) return [P(rr(4, 4, 56, 98, 2), K.silver), L([[30, 16], [30, 98]], 1), Rt(24, 6, 36, 12, K.dgray), P([[46, 50], [50, 44], [54, 50]], K.green), P([[46, 56], [50, 62], [54, 56]], K.red)];
    return [L([[14, 2], [14, 98]], st(K.brown, 2)), L([[46, 2], [46, 98]], st(K.brown, 2)), L([[14, 14], [46, 14], [46, 34], [14, 34], [14, 54], [46, 54], [46, 74], [14, 74], [14, 94], [46, 94]], st(K.brown, 1.6))];
  });
  def('flashlight', '手電筒', 'thing', '手電筒 手電筒光 電池 充電器 行動電源 沒電 探照燈', { w: 100, h: 60, sz: 1, hold: 1, kv: { 電池: { v: 1 }, 充電器: { v: 1 }, 行動電源: { v: 1 }, 沒電: { v: 1, low: 1 } } }, function (R, o) {
    if (o.v === 1) return [P(rr(10, 14, 84, 46, 4), K.dgray), Rt(84, 22, 92, 38, K.gray), Rt(14, 18, o.low ? 26 : 70, 42, o.low ? K.red : K.lgreen)];
    return [P([[56, 22], [98, 2], [98, 58], [56, 38]], K.lyellow, NO), P(rr(4, 22, 44, 38, 3), K.blue), P([[42, 18], [58, 14], [58, 46], [42, 42]], K.blue), Rt(18, 20, 26, 22, K.dgray)];
  });
  def('telescope', '望遠鏡', 'thing', '望遠鏡 天文望遠鏡 雙筒望遠鏡 觀星 看星星 放大鏡 顯微鏡', { w: 100, h: 90, sz: 2, hold: 1, kv: { 放大鏡: { v: 1 }, 顯微鏡: { v: 2 }, 雙筒望遠鏡: { v: 3 } } }, function (R, o) {
    if (o.v === 1) return [L([[40, 50], [8, 86]], st(K.dbrown, 4)), C(58, 32, 26, K.sky), C(58, 32, 26, null, st(K.dgray, 3)), A(58, 32, 18, 200, 250, st(K.white, 2))];
    if (o.v === 2) return [P(rr(10, 80, 80, 90, 3), K.dgray), L([[30, 80], [30, 50], [48, 30]], st(K.dgray, 4)), P(rot(rr(40, 4, 56, 50, 3), 48, 27, 25), K.white), Rt(36, 56, 70, 60, K.gray), D(52, 6, 3, K.dgray)];
    if (o.v === 3) return [P(rr(10, 30, 44, 80, 8), K.dgray), P(rr(56, 30, 90, 80, 8), K.dgray), Rt(42, 44, 58, 56, K.gray), C(27, 30, 12, K.sky), C(73, 30, 12, K.sky)];
    return [L([[50, 50], [30, 88]], st(K.brown, 2)), L([[50, 50], [70, 88]], st(K.brown, 2)), L([[50, 50], [50, 88]], st(K.brown, 2)), P(rot(rr(10, 30, 94, 46, 4), 52, 38, -25), K.blue), P(rot(rr(76, 26, 96, 50, 3), 52, 38, -25), K.navy)];
  });
  def('magnet', '磁鐵', 'thing', '磁鐵 吸鐵 磁力 吸鐵石 磁場', { w: 90, h: 90, sz: 1, hold: 1 }, function (R, o) {
    return [P(band([[22, 76], [22, 40], [45, 16], [68, 40], [68, 76]], 18, 18), K.red), Rt(13, 68, 31, 88, K.silver), Rt(59, 68, 77, 88, K.silver), A(45, 42, 10, 200, 340, st(K.white, 1.4))];
  });
  def('envelope', '信封', 'thing', '信封 信 寄信 情書 告白信 郵票 郵筒 信箱 收信 書信 郵件', { w: 100, h: 70, sz: 1, hold: 1, kv: { 情書: { heart: 1 }, 告白信: { heart: 1 }, 郵票: { v: 1 }, 郵筒: { v: 2 }, 信箱: { v: 2 } } }, function (R, o) {
    if (o.v === 1) return [P(rr(26, 6, 74, 64, 1), K.white), P(rr(32, 12, 68, 58, 1), K.lblue), P([[36, 50], [46, 30], [54, 42], [60, 34], [66, 50]], K.green)];
    if (o.v === 2) return [P(ell(50, 24, 22, 18, 180, 360, 8).concat([[72, 66], [28, 66]]), K.green), Rt(36, 22, 64, 26, K.dgray), Rt(46, 66, 54, 70, K.dgray)];
    var s = [P(rr(6, 10, 94, 66, 2), K.white), L([[6, 12], [50, 42], [94, 12]], 1), L([[6, 64], [38, 36]], 0.7), L([[94, 64], [62, 36]], 0.7)];
    if (o.heart) s.push(P(heart(50, 42, 14), K.red));
    return s;
  });
  def('calendar', '月曆', 'daily', '月曆 日曆 行事曆 週末 星期一 假日 放假 暑假 寒假 星期天 禮拜天 截止日 昨天 明天 課表', { w: 90, h: 100, sz: 1, hold: 1 }, function (R, o) {
    var h = [], v = [];
    [44, 57, 70, 83].forEach(function (y) { h.push([10, y], [80, y], [10, y]); });
    [24, 38, 52, 66].forEach(function (x) { v.push([x, 32], [x, 94], [x, 32]); });
    return [P(rr(8, 14, 82, 96, 3), K.white), P(rr(8, 14, 82, 32, 3), K.red), L(h, st(K.lgray, 0.8)), L(v, st(K.lgray, 0.8)), C(59, 63, 6, null, st(K.red, 1.6)), L([[26, 8], [26, 20]], st(K.dgray, 2)), L([[64, 8], [64, 20]], st(K.dgray, 2))];
  });
  def('thermometer', '溫度計', 'daily', '溫度計 體溫計 溫度 高溫 低溫 氣溫 熱浪 測體溫', { w: 50, h: 100, sz: 1, hold: 1, kv: { 低溫: { low: 1 } } }, function (R, o) {
    return [P(rr(17, 4, 33, 80, 8), K.white), C(25, 84, 12, K.red), Rt(22, o.low ? 60 : 20, 28, 80, K.red), L([[33, 20], [38, 20], [33, 20], [33, 36], [38, 36], [33, 36], [33, 52], [38, 52], [33, 52], [33, 68], [38, 68]], 0.6)];
  });
  def('scale', '天平', 'thing', '天平 秤 平衡 公平 正義 體重計 量體重 法院 秤重', { w: 100, h: 90, sz: 2, kv: { 體重計: { v: 1 }, 量體重: { v: 1 } } }, function (R, o) {
    if (o.v === 1) return [P(rr(10, 40, 90, 86, 6), K.white), C(50, 58, 14, K.lyellow), L([[50, 58], [56, 48]], 1.2), Rt(28, 74, 72, 80, K.lgray)];
    return [Rt(47, 12, 53, 82, K.gold), P(rr(26, 80, 74, 88, 3), K.gold), L([[12, 18], [88, 18]], st(K.gold, 2)), L([[12, 18], [4, 50], [12, 18], [20, 50]], 0.7), L([[88, 18], [80, 50], [88, 18], [96, 50]], 0.7), P(ell(12, 50, 12, 8, 0, 180, 8), K.gold), P(ell(88, 50, 12, 8, 0, 180, 8), K.gold), C(50, 10, 4, K.gold)];
  });
  def('hourglass', '沙漏', 'thing', '沙漏 計時 時間沙漏 時光沙漏 倒數 倒數計時', { w: 70, h: 100, sz: 1, hold: 1 }, function (R, o) {
    return [Rt(8, 2, 62, 10, K.brown), Rt(8, 90, 62, 98, K.brown), P([[14, 10], [56, 10], [56, 16], [38, 50], [56, 84], [56, 90], [14, 90], [14, 84], [32, 50], [14, 16]], K.sky), P([[22, 26], [48, 26], [35, 46]], K.tan, NO), P([[18, 88], [52, 88], [35, 70]], K.tan, NO), L([[35, 50], [35, 70]], st(K.tan, 1))];
  });
  def('poop', '大便', 'abstract', '大便 便便 臭 臭臭 狗大便 踩到大便 拉肚子 好臭 放屁 臭味', { w: 100, h: 90, sz: 1, eyes: [0.5, 0.62, 0.3] }, function (R, o) {
    return [P(rr(10, 66, 90, 86, 10), K.brown), P(rr(20, 46, 80, 68, 10), K.brown), P(rr(30, 28, 70, 48, 9), K.brown), P(blob([[44, 30], [50, 8], [58, 14], [56, 30]]), K.brown), S([[20, 20], [16, 12], [20, 4]], st(K.green, 1)), S([[82, 20], [78, 12], [82, 4]], st(K.green, 1))].concat(o.mood ? face(50, 56, 8, o.mood, {}) : []);
  });

  // ═════════ 部件：水果、蔬菜、小東西 ═════════
  def('fruit', '水果', 'food', '水果 水果籃 一籃水果 水果盤 綜合水果 水蜜桃 桃子 蟠桃 仙桃 壽桃 梨子 水梨 西洋梨 芒果 椰子 椰子汁 椰子水 奇異果 酪梨 榴槤 柿子 荔枝 楊桃 石榴 芭樂 木瓜 蓮霧 百香果 釋迦', { w: 100, h: 100, sz: 1, hold: 1, eyes: [0.5, 0.58, 0.3],
    kv: { 水果籃: { v: 17 }, 一籃水果: { v: 17 }, 水蜜桃: { v: 1 }, 桃子: { v: 1 }, 蟠桃: { v: 1 }, 仙桃: { v: 1 }, 壽桃: { v: 1 }, 梨子: { v: 2 }, 水梨: { v: 2 }, 西洋梨: { v: 2 }, 芒果: { v: 3 }, 椰子: { v: 4 }, 椰子汁: { v: 4, straw: 1 }, 椰子水: { v: 4, straw: 1 },
      奇異果: { v: 5 }, 酪梨: { v: 6 }, 榴槤: { v: 7 }, 柿子: { v: 8 }, 荔枝: { v: 9 }, 楊桃: { v: 10 }, 石榴: { v: 11 }, 芭樂: { v: 12 }, 木瓜: { v: 13 }, 蓮霧: { v: 14 }, 百香果: { v: 15 }, 釋迦: { v: 16 } } }, function (R, o) {
    var i, s, a;
    if (o.v === 17) return [A(50, 44, 34, 180, 360, st(K.brown, 3)), C(32, 44, 13, K.red), C(66, 42, 14, K.orange), C(48, 36, 12, K.lgreen), P(blob([[22, 40], [36, 48], [58, 48], [78, 38], [77, 45], [60, 54], [36, 54], [24, 46]]), K.yellow), P([[6, 46], [94, 46], [82, 92], [18, 92]], K.tan), L([[9, 60], [91, 60]], st(K.brown, 1)), L([[12, 74], [88, 74]], st(K.brown, 1)), P(rr(4, 42, 96, 50, 3), K.lbrown)];
    switch (o.v) {
      case 1: return [P(blob([[50, 22], [72, 18], [90, 40], [88, 70], [70, 92], [50, 96], [30, 92], [12, 70], [10, 40], [28, 18]]), K.lpink), C(64, 58, 17, K.pink, NO), S([[50, 24], [44, 52], [50, 84]], st(K.rose, 1.2)), L([[50, 22], [50, 10]], st(K.brown, 2)), P(leaf(50, 14, 78, 6, 9), K.green)];
      case 2: return [P(blob([[50, 20], [60, 24], [64, 40], [80, 62], [78, 86], [50, 96], [22, 86], [20, 62], [36, 40], [40, 24]]), K.lgreen), L([[50, 20], [54, 6]], st(K.brown, 2)), P(leaf(54, 10, 76, 4, 8), K.green), A(50, 72, 18, 200, 250, st(K.white, 1.8))];
      case 3: return [P(blob([[28, 22], [60, 14], [86, 30], [92, 56], [76, 82], [46, 90], [20, 78], [12, 52], [14, 32]]), K.yellow), P(blob([[16, 56], [30, 74], [52, 84], [30, 86], [16, 74]]), K.orange, NO), D(30, 22, 2.6, K.brown), P(leaf(30, 22, 10, 6, 7), K.green)];
      case 4: s = [C(50, 56, 40, K.brown), S([[22, 40], [30, 60], [26, 80]], st(K.dbrown, 0.8)), S([[78, 40], [70, 60], [74, 80]], st(K.dbrown, 0.8)), D(42, 36, 3.6, K.dbrown), D(58, 36, 3.6, K.dbrown), D(50, 48, 3.6, K.dbrown)];
        if (o.straw) s.push(L([[56, 30], [74, 2]], st(K.red, 2.4)));
        return s;
      case 5: s = [C(50, 50, 44, K.brown), C(50, 50, 39, K.lgreen), C(50, 50, 13, K.cream, NO)];
        for (i = 0; i < 8; i++) { a = i * Math.PI / 4; s.push(E(50 + Math.cos(a) * 20, 50 + Math.sin(a) * 20, 1.6, 2.4, K.black, NO)); }
        return s;
      case 6: return [P(blob([[50, 6], [64, 12], [70, 36], [86, 60], [80, 88], [50, 98], [20, 88], [14, 60], [30, 36], [36, 12]]), K.dgreen), P(blob([[50, 14], [60, 20], [64, 40], [78, 62], [72, 84], [50, 92], [28, 84], [22, 62], [36, 40], [40, 20]]), K.lyellow, NO), C(50, 66, 15, K.brown), A(50, 66, 9, 200, 260, st(K.lbrown, 1.4))];
      case 7: s = [];
        for (i = 0; i < 30; i++) { a = i / 30 * Math.PI * 2; var r = i % 2 ? 36 : 43; s.push([50 + Math.cos(a) * r, 56 + Math.sin(a) * r * 0.92]); }
        return [Rt(46, 4, 54, 16, K.brown), P(s, K.lgreen), S([[70, 14], [76, 8], [72, 2]], st(K.green, 1)), S([[82, 22], [88, 16], [84, 10]], st(K.green, 1))];
      case 8: return [P(ell(50, 58, 44, 36, 0, 360, 20), K.orange), P(rp(star(50, 26, 16, 6, 4, 45), 0.5), K.dgreen), L([[50, 22], [50, 12]], st(K.brown, 2.2)), A(50, 58, 30, 200, 250, st(K.lorange, 2))];
      case 9: s = [L([[50, 20], [56, 6]], st(K.dgreen, 1.6)), C(50, 58, 38, K.red)];
        [[36, 44], [56, 38], [66, 58], [44, 64], [56, 78], [32, 76]].forEach(function (q) { s.push(A(q[0], q[1], 5, 200, 340, st(K.dred, 0.8))); });
        return s;
      case 10: return [P(rp(star(50, 52, 46, 22, 5), 0.6), K.yellow), L([[50, 52], [50, 8]], st(K.gold, 0.8)), L([[50, 52], [94, 38]], st(K.gold, 0.8)), L([[50, 52], [6, 38]], st(K.gold, 0.8)), D(50, 52, 4, K.gold)];
      case 11: return [P([[38, 26], [40, 10], [46, 20], [50, 6], [54, 20], [60, 10], [62, 26]], K.red), C(50, 60, 38, K.red), A(50, 60, 28, 200, 250, st(K.pink, 2)), D(62, 70, 2.5, K.dred)];
      case 12: return [C(50, 56, 40, K.lgreen), D(36, 50, 2.4, K.green), D(60, 44, 2.4, K.green), D(56, 72, 2.4, K.green), L([[50, 16], [50, 6]], st(K.brown, 2)), P(leaf(50, 10, 74, 4, 8), K.green)];
      case 13: s = [P(blob([[50, 4], [74, 20], [86, 52], [76, 86], [50, 98], [24, 86], [14, 52], [26, 20]]), K.orange), P(blob([[50, 26], [64, 40], [66, 64], [50, 80], [34, 64], [36, 40]]), K.lorange, NO)];
        [[46, 44], [54, 50], [46, 58], [54, 66], [50, 36]].forEach(function (q) { s.push(D(q[0], q[1], 2.6, K.black)); });
        return s;
      case 14: return [P([[50, 12], [64, 18], [74, 46], [88, 80], [74, 94], [62, 86], [50, 96], [38, 86], [26, 94], [12, 80], [26, 46], [36, 18]], K.red), L([[50, 12], [50, 4]], st(K.brown, 2)), A(40, 50, 14, 200, 250, st(K.pink, 2))];
      case 15: s = [C(50, 52, 44, K.purple), C(50, 52, 36, K.yellow)];
        [[40, 40], [58, 38], [62, 58], [44, 62], [50, 50], [36, 54], [56, 68]].forEach(function (q) { s.push(D(q[0], q[1], 2.4, K.black)); });
        return s;
      case 16: s = [P(blob([[50, 10], [76, 22], [90, 52], [78, 86], [50, 96], [22, 86], [10, 52], [24, 22]]), K.lgreen)];
        [[36, 36], [62, 36], [50, 52], [30, 64], [70, 64], [50, 78]].forEach(function (q) { s.push(A(q[0], q[1], 8, 30, 150, st(K.green, 1))); });
        return s;
    }
    return [P(ell(50, 66, 46, 26, 0, 180, 12).concat([[96, 66], [4, 66]]), K.tan), C(30, 58, 14, K.red), C(68, 56, 15, K.orange), C(50, 48, 13, K.lgreen), P(blob([[18, 50], [34, 58], [60, 58], [80, 47], [79, 54], [62, 64], [34, 64], [20, 56]]), K.yellow), D(18, 52, 1.8, K.brown)];
  });
  def('veggie', '蔬菜', 'food', '蔬菜 青菜 菜園裡的菜 茄子 小黃瓜 黃瓜 辣椒 辣 好辣 很辣 辣死了 洋蔥 大蒜 蒜頭 蒜 馬鈴薯 洋芋 地瓜 番薯 烤地瓜 花椰菜 青花菜 高麗菜 白菜 大白菜 青椒 甜椒 蔥 青蔥 芋頭 苦瓜 蓮藕 蘆筍 菠菜 毛豆 薑 豆芽菜', { w: 100, h: 100, sz: 1, hold: 1,
    kv: { 茄子: { v: 1 }, 小黃瓜: { v: 2 }, 黃瓜: { v: 2 }, 苦瓜: { v: 2, color: K.lgreen, bumps: 1 }, 辣椒: { v: 3 }, 辣: { v: 3, hot: 1 }, 好辣: { v: 3, hot: 1 }, 很辣: { v: 3, hot: 1 }, 辣死了: { v: 3, hot: 1 },
      洋蔥: { v: 4 }, 大蒜: { v: 5 }, 蒜頭: { v: 5 }, 蒜: { v: 5 }, 馬鈴薯: { v: 6 }, 洋芋: { v: 6 }, 薑: { v: 6, color: K.tan }, 芋頭: { v: 6, color: K.lav }, 地瓜: { v: 7 }, 番薯: { v: 7 }, 烤地瓜: { v: 7, hot: 1 },
      花椰菜: { v: 8 }, 青花菜: { v: 8 }, 高麗菜: { v: 9 }, 菠菜: { v: 9 }, 白菜: { v: 10 }, 大白菜: { v: 10 }, 青椒: { v: 11 }, 甜椒: { v: 11, color: K.red }, 蔥: { v: 12 }, 青蔥: { v: 12 }, 蘆筍: { v: 12 }, 豆芽菜: { v: 12 }, 蓮藕: { v: 13 }, 毛豆: { v: 14 } } }, function (R, o) {
    var s, c = o.color;
    function steam(x) { return [S([[x, 20], [x - 4, 12], [x, 4]], st(K.gray, 1)), S([[x + 10, 22], [x + 6, 14], [x + 10, 6]], st(K.gray, 1))]; }
    switch (o.v) {
      case 1: return [P(blob([[40, 24], [56, 22], [70, 40], [88, 70], [80, 92], [56, 94], [40, 76], [32, 50]]), K.purple), P([[34, 26], [48, 14], [62, 26], [54, 36], [48, 28], [40, 36]], K.green), L([[48, 16], [44, 4]], st(K.green, 2.4)), A(64, 72, 14, 200, 260, st(K.lav, 1.8))];
      case 2: s = [P(rot(rr(4, 40, 96, 60, 10), 50, 50, -30), c || K.green), L(rot([[16, 50], [84, 50]], 50, 50, -30), st(shade(c || K.green, 1.3), 1.2)), P(rot([[96, 46], [100, 50], [96, 54]], 50, 50, -30), K.yellow)];
        [[30, 54], [46, 46], [62, 40], [40, 60], [58, 52]].forEach(function (q) { s.push(D(q[0], q[1], o.bumps ? 2.6 : 1.3, shade(c || K.green, 0.75))); });
        return s;
      case 3: s = [P(band([[24, 20], [30, 50], [50, 80], [86, 92]], 12, 2), K.red), P([[14, 16], [24, 10], [36, 16], [30, 26], [18, 26]], K.green), L([[24, 12], [20, 2]], st(K.green, 2.2)), A(36, 56, 10, 160, 230, st(K.pink, 1.6))];
        if (o.hot) s.push(P(drop(74, 30, 7, 14), K.orange), P(drop(74, 34, 3.5, 7), K.yellow, NO));
        return s;
      case 4: return [P(blob([[50, 14], [80, 44], [84, 74], [50, 92], [16, 74], [20, 44]]), c || K.lbrown), S([[50, 16], [36, 50], [44, 88]], st(K.brown, 0.8)), S([[50, 16], [64, 50], [56, 88]], st(K.brown, 0.8)), L([[50, 14], [48, 2], [50, 14], [56, 4]], st(K.green, 1.6)), L([[42, 92], [40, 98], [50, 92], [50, 98], [58, 92], [60, 98]], 0.7)];
      case 5: return [P(blob([[50, 6], [58, 30], [82, 52], [84, 78], [50, 94], [16, 78], [18, 52], [42, 30]]), K.white), S([[50, 30], [38, 60], [44, 92]], st(K.lgray, 1)), S([[50, 30], [62, 60], [56, 92]], st(K.lgray, 1)), L([[40, 94], [60, 94]], st(K.tan, 1.4))];
      case 6: return [P(blob([[20, 34], [50, 20], [82, 30], [90, 58], [70, 80], [36, 82], [12, 64]]), c || K.lbrown), D(36, 44, 2, K.brown), D(64, 40, 2, K.brown), D(56, 64, 2, K.brown), D(30, 64, 1.6, K.brown)].concat(o.hot ? steam(46) : []);
      case 7: return [P(rot(blob([[4, 50], [20, 36], [60, 30], [94, 44], [80, 62], [40, 68], [14, 62]]), 50, 50, -12), K.rose), S(rot([[24, 44], [30, 56]], 50, 50, -12), st(K.dred, 0.8)), S(rot([[54, 38], [60, 52]], 50, 50, -12), st(K.dred, 0.8)), L(rot([[94, 44], [99, 42]], 50, 50, -12), st(K.brown, 1.4))].concat(o.hot ? steam(42) : []);
      case 8: return [P([[40, 56], [60, 56], [64, 96], [36, 96]], K.lgreen), P(fluff(50, 38, 42, 28, 8, 0.15), K.green), A(34, 32, 7, 200, 300, st(K.dgreen, 0.9)), A(62, 28, 7, 200, 300, st(K.dgreen, 0.9)), A(50, 46, 6, 200, 300, st(K.dgreen, 0.9))];
      case 9: return [C(50, 54, 42, c || K.lgreen), P(ell(50, 54, 28, 34, 0, 360, 16), shade(c || K.lgreen, 1.15), NO), S([[50, 92], [50, 54], [40, 30]], st(K.green, 1)), S([[50, 64], [70, 44]], st(K.green, 0.9)), S([[50, 72], [28, 56]], st(K.green, 0.9))];
      case 10: return [P(blob([[30, 98], [24, 60], [32, 30], [50, 4], [68, 30], [76, 60], [70, 98]]), K.lgreen), P(blob([[34, 98], [32, 66], [50, 54], [68, 66], [66, 98]]), K.white), L([[50, 98], [50, 20]], st(K.green, 0.9)), S([[50, 40], [36, 30]], st(K.green, 0.8)), S([[50, 40], [64, 30]], st(K.green, 0.8))];
      case 11: return [P(blob([[20, 30], [50, 24], [80, 30], [88, 60], [76, 92], [58, 86], [50, 96], [42, 86], [24, 92], [12, 60]]), c || K.green), Rt(46, 10, 54, 26, K.dgreen), S([[50, 30], [50, 86]], st(shade(c || K.green, 0.75), 0.8)), A(34, 50, 12, 200, 260, st(K.white, 1.6))];
      case 12: return [P(rr(28, 50, 40, 98, 5), K.white), P(rr(44, 50, 56, 98, 5), K.white), P([[28, 52], [24, 4], [36, 6], [40, 52]], K.green), P([[44, 52], [50, 2], [58, 8], [56, 52]], K.dgreen), L([[30, 98], [28, 100], [34, 98], [34, 100], [50, 98], [50, 100]], 0.6)];
      case 13: s = [C(50, 50, 44, K.cream), C(50, 50, 10, K.white)];
        for (var i = 0; i < 7; i++) { var a = i / 7 * Math.PI * 2; s.push(C(50 + Math.cos(a) * 26, 50 + Math.sin(a) * 26, 7, K.white)); }
        return s;
      case 14: return [P(band([[8, 60], [30, 44], [60, 42], [92, 30]], 14, 10), K.green), C(32, 46, 9, K.lgreen, NO), C(52, 42, 9, K.lgreen, NO), C(72, 36, 8, K.lgreen, NO), L([[92, 30], [98, 24]], st(K.dgreen, 1.6))];
    }
    return [P([[22, 56], [36, 56], [38, 94], [20, 94]], K.lgreen), P(fluff(29, 40, 22, 18, 7, 0.15), K.green), P(blob([[60, 30], [72, 34], [80, 56], [88, 80], [80, 94], [64, 94], [56, 74], [56, 48]]), K.purple), P([[54, 32], [64, 22], [76, 32], [68, 38], [64, 32], [58, 38]], K.green), P(band([[30, 80], [50, 86], [72, 82]], 7, 2), K.red), L([[30, 80], [24, 74]], st(K.green, 2))];
  });
  def('gamepad', '遊戲機', 'thing', '遊戲機 搖桿 打電動 玩電動 電動 電玩 手把 遊戲手把 掌上型遊戲機 電競 玩遊戲 電子寵物 電玩遊戲', { w: 100, h: 70, sz: 1, hold: 1, hs: 0.6,
    kv: { 打電動: { by: 'hold' }, 玩電動: { by: 'hold' }, 玩遊戲: { by: 'hold' }, 掌上型遊戲機: { v: 1 }, 電子寵物: { v: 1, pet: 1 } }, hint: '存檔 遊戲結束 等級提升 生命值 經驗值 新手村 隱藏結局 破關 打怪 關卡' }, function (R, o) {
    if (o.v === 1) {
      var s = [P(o.pet ? blob([[50, 2], [76, 14], [82, 44], [70, 66], [30, 66], [18, 44], [24, 14]]) : rr(28, 2, 72, 68, 6), o.pet ? K.pink : K.lgray), P(rr(36, 10, 64, 34, 2), K.lgreen)];
      if (o.pet) return s.concat([C(38, 50, 4.5, K.yellow), C(50, 54, 4.5, K.yellow), C(62, 50, 4.5, K.yellow), D(46, 20, 1.8, K.dgray), D(54, 20, 1.8, K.dgray)]);
      return s.concat([Rt(34, 44, 46, 48, K.dgray), Rt(38, 40, 42, 52, K.dgray), C(58, 48, 3, K.red), C(64, 43, 3, K.red)]);
    }
    return [P(blob([[22, 18], [78, 18], [94, 46], [92, 64], [76, 66], [64, 50], [36, 50], [24, 66], [8, 64], [6, 46]]), o.color || K.dgray), Rt(18, 31, 34, 37, K.lgray), Rt(23, 26, 29, 42, K.lgray), C(72, 28, 3.5, K.red), C(80, 36, 3.5, K.blue), C(64, 36, 3.5, K.yellow), C(72, 44, 3.5, K.green)];
  });
  def('sandwich', '三明治', 'food', '三明治 潛艇堡 總匯三明治 吐司夾蛋 火腿三明治 起司三明治', { w: 100, h: 84, sz: 1, hold: 1, eyes: [0.5, 0.48, 0.24] }, function (R, o) {
    return [P([[6, 78], [94, 78], [50, 6]], K.lbrown), P([[14, 72], [86, 72], [50, 16]], K.cream), P([[31.3, 44], [68.7, 44], [74, 52], [26, 52]], K.yellow), P([[26, 52], [74, 52], [78, 58], [22, 58]], K.red), L(zig(30, 43, 70, 43, 2.2, 10), st(K.green, 1.8))];
  });
  def('cheese', '起司', 'food', '起司 乳酪 起士 芝士 起司片 一塊起司 乳酪塊', { w: 100, h: 80, sz: 1, hold: 1, eyes: [0.55, 0.72, 0.24] }, function (R, o) {
    return [P([[6, 52], [94, 34], [94, 74], [6, 74]], K.yellow), P([[6, 52], [64, 10], [94, 34]], K.lyellow), C(26, 62, 5, K.gold), C(62, 56, 6, K.gold), C(84, 66, 4, K.gold), E(60, 26, 6, 3, K.gold)];
  });
  def('bug', '蚊子', 'animal', '蚊子 蒼蠅 果蠅 甲蟲 獨角仙 鍬形蟲 金龜子 蟑螂 小強 蚱蜢 蝗蟲 蟋蟀 螳螂 蟬 知了 竹節蟲 被蚊子叮 打蚊子 拍蚊子 蚊子叮 金蒼蠅 大蟑螂', { w: 100, h: 80, sz: 1, live: 1, faces: 'right',
    kv: { 蒼蠅: { v: 1 }, 果蠅: { v: 1 }, 金蒼蠅: { v: 1, color: K.teal }, 甲蟲: { v: 2 }, 獨角仙: { v: 2, horn: 1 }, 鍬形蟲: { v: 2, pincer: 1 }, 金龜子: { v: 2, color: K.teal }, 蟑螂: { v: 3 }, 小強: { v: 3 }, 大蟑螂: { v: 3 },
      蚱蜢: { v: 4 }, 蝗蟲: { v: 4 }, 螳螂: { v: 4 }, 竹節蟲: { v: 4, color: K.tan }, 蟋蟀: { v: 4, color: K.brown }, 蟬: { v: 5 }, 知了: { v: 5 } }, hint: '蚊香 蚊帳 電蚊拍 害蟲 除蟲' }, function (R, o) {
    var legs = function (y, c) { return L([[30, y], [24, y + 14], [30, y], [44, y], [42, y + 16], [44, y], [58, y], [62, y + 16]], st(c || K.dgray, 0.9)); };
    switch (o.v) {
      case 1: return [E(38, 30, 18, 10, K.lblue, 0.6), E(54, 28, 16, 9, K.lblue, 0.6), legs(52), E(44, 46, 22, 13, o.color || K.dgray), C(70, 42, 10, o.color || K.dgray), C(74, 36, 5, K.red), C(66, 36, 5, K.red)];
      case 2: var c2 = o.color || K.brown, s2 = [legs(56, K.dbrown), E(44, 46, 30, 20, c2), L([[44, 26], [44, 66]], st(shade(c2, 0.7), 1)), C(78, 46, 9, shade(c2, 0.7))];
        if (o.horn) s2.push(P([[82, 40], [96, 20], [92, 42]], shade(c2, 0.7)));
        if (o.pincer) s2.push(S([[84, 40], [96, 34], [92, 28]], st(shade(c2, 0.7), 2)), S([[84, 52], [96, 56], [94, 62]], st(shade(c2, 0.7), 2)));
        return s2.concat([A(36, 40, 10, 200, 260, st(shade(c2, 1.4), 1.6))]);
      case 3: return [legs(52, K.dbrown), E(42, 44, 32, 14, K.brown), L([[42, 32], [42, 56]], st(K.dbrown, 0.8)), E(78, 44, 7, 8, K.dbrown), S([[82, 38], [92, 18], [98, 10]], st(K.dbrown, 0.8)), S([[84, 40], [98, 30]], st(K.dbrown, 0.8))];
      case 4: var c4 = o.color || K.green;
        return [L([[30, 50], [18, 26], [6, 58]], st(shade(c4, 0.7), 2.4)), P(blob([[8, 46], [40, 38], [72, 38], [80, 48], [40, 56]]), c4), E(82, 44, 8, 8, c4), D(86, 42, 2, K.black), S([[86, 38], [92, 14], [98, 6]], st(shade(c4, 0.7), 0.8)), L([[56, 52], [60, 66], [68, 52], [72, 66]], st(shade(c4, 0.7), 1))];
      case 5: return [E(34, 34, 28, 13, K.white, 0.6), E(34, 34, 18, 7, null, st(K.lgray, 0.5)), legs(52, K.dbrown), E(50, 44, 22, 14, K.dbrown), C(72, 42, 8, K.dbrown), D(76, 38, 2.6, K.red)];
    }
    return [E(36, 30, 18, 6, K.lblue, 0.6), E(52, 26, 16, 6, K.lblue, 0.6), L([[34, 46], [20, 70], [34, 46], [40, 72], [52, 46], [58, 72], [60, 46], [76, 70]], st(K.dgray, 0.7)), E(42, 44, 24, 6, K.dgray), L([[26, 44], [30, 44]], st(K.white, 1)), C(70, 42, 6, K.dgray), L([[75, 44], [94, 54]], st(K.dgray, 0.9)), D(72, 40, 1.6, K.red)];
  });
  def('scarf', '圍巾', 'daily', '圍巾 圍脖 毛線圍巾 圍圍巾 織圍巾 毛線 毛線球 織毛衣 打毛線', { w: 100, h: 60, sz: 1, hold: 1, wear: 'neck', ww: 1.0, kv: { 毛線: { v: 1 }, 毛線球: { v: 1 }, 織毛衣: { v: 1 }, 打毛線: { v: 1 } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.teal, K.orange, K.purple]);
    if (o.v === 1) return [C(40, 34, 24, c), S([[22, 24], [40, 30], [58, 24]], st(shade(c, 0.75), 0.9)), S([[18, 38], [40, 46], [62, 36]], st(shade(c, 0.75), 0.9)), S([[60, 46], [76, 56], [96, 52]], st(c, 1.2)), L([[54, 2], [86, 40]], st(K.tan, 1.8)), L([[70, 2], [62, 44]], st(K.tan, 1.8))];
    return [P(rr(4, 4, 96, 24, 9), c), P([[60, 16], [80, 16], [84, 52], [64, 52]], c), L([[63, 30], [82, 30]], st(K.white, 1.8)), L([[64, 40], [83, 40]], st(K.white, 1.8)), L([[66, 52], [66, 58], [72, 52], [72, 58], [78, 52], [78, 58], [83, 52], [83, 58]], st(c, 1))];
  });
  def('tie', '領帶', 'daily', '領帶 打領帶 領結 蝴蝶結 紅領帶', { w: 40, h: 100, sz: 1, hold: 1, wear: 'neck', ww: 0.42, ny: 0.04, kv: { 領結: { v: 1 }, 蝴蝶結: { v: 1, color: K.pink }, 紅領帶: { color: K.red } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.navy, K.teal]);
    if (o.v === 1) return [P([[2, 4], [18, 12], [18, 18], [2, 26]], c), P([[38, 4], [22, 12], [22, 18], [38, 26]], c), P(rr(16, 9, 24, 21, 2), shade(c, 0.8))];
    return [P([[12, 2], [28, 2], [25, 12], [15, 12]], shade(c, 0.85)), P([[15, 12], [25, 12], [33, 80], [20, 96], [7, 80]], c), L([[11, 46], [30, 36]], st(shade(c, 1.35), 2)), L([[9, 66], [32, 56]], st(shade(c, 1.35), 2))];
  });
  def('facemask', '口罩', 'daily', '口罩 戴口罩 醫療口罩 防疫 n95', { w: 100, h: 44, sz: 1, hold: 1, wear: 'face', ww: 1.3, fy: -0.25, kv: { 戴口罩: { by: 'wear' } } }, function (R, o) {
    var c = o.color || K.lblue;
    return [S([[18, 8], [4, 20], [18, 34]], st(K.white, 1.4)), S([[82, 8], [96, 20], [82, 34]], st(K.white, 1.4)), P(rr(16, 4, 84, 40, 10), c), L([[22, 15], [78, 15]], st(shade(c, 0.8), 0.7)), L([[20, 23], [80, 23]], st(shade(c, 0.8), 0.7)), L([[22, 31], [78, 31]], st(shade(c, 0.8), 0.7))];
  });
  def('chess', '西洋棋', 'thing', '西洋棋 下棋 象棋 圍棋 跳棋 棋盤 棋子 五子棋 國際象棋 下象棋 下圍棋 將軍', { w: 90, h: 100, sz: 1, hold: 1, kv: { 圍棋: { v: 1 }, 五子棋: { v: 1 }, 下圍棋: { v: 1 }, 象棋: { v: 2 }, 下象棋: { v: 2 }, 將軍: { v: 2 }, 跳棋: { v: 3 } } }, function (R, o) {
    var s, i;
    if (o.v === 1) {
      s = [P(rr(4, 14, 86, 96, 3), K.tan)];
      var g = [];
      for (i = 0; i < 5; i++) { var x = 16 + i * 14.5; g.push([x, 24], [x, 86], [x, 24]); }
      for (i = 0; i < 5; i++) { var y = 24 + i * 15.5; g.push([16, y], [74, y], [16, y]); }
      s.push(L(g, st(K.brown, 0.7)));
      [[30.5, 39.5, 1], [45, 55, 0], [59.5, 39.5, 1], [45, 39.5, 0], [30.5, 70.5, 0], [59.5, 55, 1]].forEach(function (q) { s.push(C(q[0], q[1], 6, q[2] ? K.black : K.white)); });
      return s;
    }
    if (o.v === 2) return [E(45, 70, 34, 10, K.tan), P([[11, 56], [79, 56], [79, 70], [11, 70]], K.tan, NO), E(45, 56, 34, 10, K.cream), E(45, 56, 26, 7, null, st(K.red, 1.4)), L([[11, 56], [11, 70]], 1), L([[79, 56], [79, 70]], 1)];
    if (o.v === 3) { s = [P(rp(star(45, 56, 42, 22, 6, 90), 0.4), K.lyellow)]; [[45, 26, K.red], [62, 50, K.blue], [30, 66, K.green], [48, 78, K.red], [60, 66, K.yellow]].forEach(function (q) { s.push(C(q[0], q[1], 5, q[2])); }); return s; }
    return [P(blob([[24, 86], [26, 66], [34, 52], [22, 46], [18, 34], [30, 20], [38, 6], [46, 16], [58, 20], [68, 38], [64, 56], [62, 70], [66, 86]]), K.dgray), P(rr(14, 84, 76, 96, 3), K.dgray), D(42, 26, 2.4, K.white), S([[52, 22], [60, 30], [62, 48]], st(K.gray, 1.2))];
  });
  def('parachute', '降落傘', 'thing', '降落傘 跳傘 跳降落傘 滑翔翼 飛行傘 玩飛行傘', { w: 100, h: 100, sz: 3, sky: 1, hold: 'up', grip: [0.5, 0.97], kv: { 跳傘: { by: 'hold' }, 跳降落傘: { by: 'hold' }, 滑翔翼: { v: 1 }, 飛行傘: { v: 1, color: K.orange }, 玩飛行傘: { v: 1, color: K.orange, by: 'hold' } } }, function (R, o) {
    var c = o.color || pk(R, [K.red, K.blue, K.orange]);
    if (o.v === 1) return [P([[4, 44], [50, 6], [96, 44], [50, 32]], c), L([[50, 6], [50, 32]], st(shade(c, 0.75), 1)), L([[20, 40], [50, 94], [80, 40]], 0.7), Rt(38, 92, 62, 96, K.dgray)];
    var top = ell(50, 40, 46, 34, 180, 360, 14), bot = [];
    for (var i = 0; i <= 4; i++) bot.push([96 - i * 23, 40], [84.5 - i * 23, 46]);
    return [P(top.concat(bot.slice(0, 9)), c), P(ell(50, 40, 16, 34, 180, 360, 8).concat([[66, 40], [50, 46], [34, 40]]), K.white), L([[4, 40], [44, 92], [27, 44], [48, 92], [50, 46], [52, 92], [73, 44], [56, 92], [96, 40]], 0.6), P(rr(40, 88, 60, 98, 2), K.brown)];
  });
  def('shovel', '鏟子', 'thing', '鏟子 鋤頭 耙子 挖土 挖洞 鏟土 鐵鍬 鐵鏟 掃落葉 園藝 小鏟子', { w: 70, h: 100, sz: 1, hold: 1, grip: [0.5, 0.3], kv: { 鋤頭: { v: 1 }, 耙子: { v: 2 }, 掃落葉: { v: 2 } } }, function (R, o) {
    if (o.v === 1) return [L([[30, 2], [30, 96]], st(K.lbrown, 2.4)), P([[30, 80], [64, 74], [66, 96], [34, 92]], K.silver), Rt(26, 76, 34, 86, K.gray)];
    if (o.v === 2) return [L([[35, 2], [35, 76]], st(K.lbrown, 2.4)), Rt(6, 74, 64, 80, K.gray), L([[10, 80], [10, 96], [22, 96], [22, 80], [34, 80], [34, 96], [46, 96], [46, 80], [58, 80], [58, 96]], st(K.gray, 1.4))];
    return [L([[35, 2], [35, 60]], st(K.lbrown, 2.4)), P(rr(24, 2, 46, 10, 3), K.lbrown), P(blob([[18, 60], [52, 60], [56, 82], [35, 98], [14, 82]]), K.silver), L([[35, 64], [35, 86]], st(K.white, 1.2))];
  });
  def('palette', '調色盤', 'school', '調色盤 水彩 顏料 油漆 油漆刷 刷油漆 畫筆 水彩筆 塗鴉 顏色 色彩 蠟筆 彩色筆 水彩畫 油畫 美術用品 畫具', { w: 100, h: 80, sz: 1, hold: 1, kv: { 油漆: { v: 1 }, 油漆刷: { v: 1 }, 刷油漆: { v: 1 }, 蠟筆: { v: 2 }, 彩色筆: { v: 2 }, 塗鴉: { v: 2 } } }, function (R, o) {
    if (o.v === 1) return [P(rr(10, 30, 60, 78, 3), K.silver), E(35, 30, 25, 6, K.blue), P([[14, 30], [56, 30], [54, 50], [46, 48], [40, 58], [32, 46], [22, 52]], K.blue, NO), A(35, 20, 22, 200, 340, st(K.gray, 1.2)), L([[64, 74], [86, 20]], st(K.lbrown, 3)), P(rot(rr(80, 6, 96, 20, 2), 88, 13, 22), K.blue)];
    if (o.v === 2) { var s = []; [[K.red, -18], [K.blue, 0], [K.yellow, 18], [K.green, 36]].forEach(function (q, i) { s.push(P(rot([[40, 72], [40, 22], [46, 10], [52, 22], [52, 72]], 46, 72, q[1]), q[0])); }); return s; }
    return [P(blob([[8, 40], [30, 8], [70, 6], [94, 30], [90, 60], [64, 76], [50, 60], [36, 76], [12, 66]]), K.tan), E(44, 50, 7, 6, K.paper), C(28, 30, 6, K.red), C(48, 20, 6, K.yellow), C(70, 22, 6, K.blue), C(80, 44, 6, K.green), C(70, 60, 5, K.white)];
  });
  def('basket', '籃子', 'daily', '籃子 菜籃 菜籃子 野餐籃 竹籃 提籃 購物籃 小籃子', { w: 100, h: 84, sz: 2, hold: 1, grip: [0.5, 0.08], inside: [0.1, 0.42, 0.9, 0.9, 'peek'] }, function (R, o) {
    var c = o.color || K.tan;
    return [A(50, 40, 34, 180, 360, st(shade(c, 0.75), 3)), P([[6, 38], [94, 38], [82, 82], [18, 82]], c), L([[9, 50], [91, 50]], st(shade(c, 0.75), 1)), L([[12, 62], [88, 62]], st(shade(c, 0.75), 1)), L([[15, 72], [85, 72]], st(shade(c, 0.75), 1)), P(rr(4, 34, 96, 42, 3), shade(c, 0.85))];
  });

  // ═════════ 舊部件補關鍵字 ═════════
  function more(id, kw, hint, kv) {
    var sp = BY[id];
    if (!sp) return;
    if (kw) words(kw).forEach(function (w) { if (sp.kw.indexOf(w) < 0) sp.kw.push(w); });
    if (hint) words(hint).forEach(function (w) { if (sp.hint.indexOf(w) < 0) sp.hint.push(w); });
    if (kv) { sp.kv = sp.kv || {}; for (var w in kv) { sp.kv[w] = kv[w]; if (sp.kw.indexOf(w) < 0) sp.kw.push(w); } }
  }
  more('bird', null, '海鷗 鴕鳥 白鷺鷥 丹頂鶴 鵜鶘 鴛鴦 黑面琵鷺 鶴 翅膀 自由 鳳凰 候鳥 火鶴 紅鶴');
  more('hotdog', null, '火腿 培根');
  more('octopus', null, '魷魚 烏賊 花枝 小卷');
  more('monkey', null, '樹懶');
  more('hedgehog', null, '犰狳');
  more('fish', null, '海馬 水族館 熱帶魚');
  more('lion', null, '勇氣 勇敢');
  more('owl', null, '智慧 聰明 博學');
  more('star', null, '希望 願望 祝福 星座 北斗七星');
  more('sun', null, '溫暖 暖和', { 日落: { color: K.orange }, 黃昏: { color: K.orange } });
  more('moon', null, '月蝕 日蝕', { 紅月: { color: K.red }, 血月: { color: K.red } });
  more('lightbulb', null, '光 亮光 光線 插座 延長線');
  more('juice', null, '渴 口渴 好渴 解渴 吸管');
  more('candy', null, '甜 好甜 甜甜的 甜食');
  more('flower', null, '香 好香 香味 花香 香水 百合 春天 植物園 母親節 康乃馨');
  more('robot', null, '未來 未來世界 機械手臂 齒輪 彈簧');
  more('rocket', null, '光速');
  more('ring', null, '婚禮 結婚 求婚 新娘 新郎 婚戒 手鐲');
  more('house', null, '薑餅屋 地下室 閣樓 車庫 院子 穀倉 廢墟');
  more('bed', null, '臥室 房間 失眠');
  more('firework', null, '彩帶 拉炮');
  more('flag', null, '遊行');
  more('balloon', null, '兒童節');
  more('tie', null, '父親節');
  more('drumstick', null, '感恩節 火雞');
  more('egg', null, null, { 復活節: { v: 2 } });
  more('heart', null, '七夕 情人節');
  more('dumpling', null, '冬至');
  more('mountain', null, '重陽節 土石流 地平線');
  more('bucket', null, '潑水節 停水 漏水');
  more('leaf', null, '槲寄生 露水');
  more('angel', null, '光環 主角光環');
  more('unicorn', null, '麒麟');
  more('castle', null, '地下城 荊棘 紡車');
  more('dinosaur', null, '博物館');
  more('train', null, '隧道 纜車');
  more('city', null, '巷子 騎樓 老街');
  more('cloud', null, '霧 起霧 陰天 煙 煙霧 霧霾');
  more('rainbow', null, '極光');
  more('face', null, '眼睛 鼻子 嘴巴 耳朵 舌頭 眉毛 頭髮 鬍子 大眼睛 雙眼皮 酒窩 雀斑 黑眼圈 吐舌頭 嘟嘴 眨眼 翻白眼 異色瞳 汗滴 鬼臉');
  more('person', null, '主角 前輩 後輩 師父 徒弟 模特兒 呆毛 三頭身 q版', { 雙馬尾: { hair: 'twin', dress: 1 }, 馬尾: { hair: 'long' }, 辮子: { hair: 'twin' }, 丸子頭: { hair: 'bun' }, 捲髮: { hair: 'long' } });
  more('office', null, '西裝');
  more('mirror', null, '口紅 指甲油 面膜 乳液 防曬乳 化妝品');
  more('broom', null, '吸塵器');
  more('shirt', null, '熨斗 鈕扣 拉鍊 口袋');
  more('chef', null, '圍裙');
  more('paper', null, '便利貼 墊板 迴紋針 圖釘 膠水 名片 發票');
  more('ruler', null, '圓規 量角器');
  more('whistle', null, '體育課 體育老師');
  more('school', null, '走廊 置物櫃');
  more('scissors', null, '裁縫師');
  more('note', null, '指揮家 三角鐵 沙鈴');
  more('computer', null, '印表機 投影機 隨身碟 晶片 電路板 全像投影');
  more('glasses', null, '虛擬實境 vr');
  more('headphones', null, '藍牙');
  more('phone', null, '語音助理 計算機');
  more('alien', null, '外星植物 外星文字');
  more('pirate', null, '眼罩');
  more('doll', null, '手辦');
  more('dog', null, '項圈');
  more('book', null, '雜誌');
  more('car', null, '車牌 搭便車');
  more('soccer', null, '倒掛金鉤');
  more('ghost', null, '怪聲 腳步聲');
  more('pumpkin', '不給糖就搗蛋');
  more('candy', null, '棉花糖');
  more('dumpling', null, '糰子 麻糬 餛飩 抄手');
  more('icecream', null, '剉冰 芒果冰 刨冰');
  more('juice', null, '奶昔');
  more('ramen', null, '義大利麵 千層麵 蕎麥麵');
  more('veggie', null, '沙拉 泡菜 生菜');
  more('bread', null, '燒餅 油條 胡椒餅 刈包');
  more('cake', null, '馬卡龍 泡芙 提拉米蘇 甜點');
  more('bamboo', null, '甘蔗');
  more('mirror', null, '梳子');
  more('ring', null, '耳環');
  more('person', null, '手指 腳趾 肚臍 膝蓋');
  more('box', null, '抽屜');
  more('cup', null, '飲水機');
  more('pot', null, '瓦斯爐');
  more('shirt', null, '曬衣夾');
  more('cat', null, '尾巴 爪子 獸耳');
  more('caterpillar', null, '蜈蚣');
  more('crab', null, '蠍子');
  more('pencil', null, '墨水 硯台');
  more('scissors', null, '縫紉機');
  more('note', null, '指揮');
  more('car', null, '充電樁');
  more('tv', null, '動畫');
  more('ninja', null, '頭巾');
  more('mask', null, '角色扮演');
  more('knight', null, '冒險者公會');

  // ═════════ 題目解析 ═════════
  function hans() {
    var w = typeof window !== 'undefined' ? window : null, g = typeof globalThis !== 'undefined' ? globalThis : null;
    var Y = (w && w.YWHans) || (root && root.YWHans) || (g && g.YWHans);
    return Y && typeof Y.conv === 'function' ? Y : null;
  }
  // 正規化：全形半形統一、小寫、有簡體轉換就轉成簡體（題目和關鍵字都這樣轉，繁簡都認得）
  function norm(s) {
    s = String(s == null ? '' : s);
    try { s = s.normalize('NFKC'); } catch (e) { /* 舊環境 */ }
    s = s.toLowerCase();
    var Y = hans();
    if (Y) { try { var t = Y.conv(s); if (typeof t === 'string') s = t; } catch (e) { /* 轉不了就用原字 */ } }
    return s;
  }
  // 場景（畫在背景）
  var SCENES = {
    night: '夜晚 晚上 夜裡 夜空 深夜 半夜 午夜 黑夜 星空 月光 月夜 夜景 天黑 夜間 今晚 黑暗 漆黑 黑漆漆 伸手不見五指 夜',
    rain: '下雨天 下雨 雨天 大雨 小雨 雨中 淋雨 暴雨 毛毛雨 雷雨 梅雨 雨',
    snow: '下雪天 下雪 雪天 雪地 大雪 雪中 冬天 冬季 雪景 冰天雪地 雪',
    sea: '海邊 海灘 沙灘 大海 海上 海裡 海底 海洋 海浪 海水 河邊 湖邊 河裡 湖裡 水上 水裡 水中 游泳池 池塘 海',
    grass: '草地 草原 公園 草坪 田野 農場 野餐 郊外 牧場 田裡 菜園 山上',
    forest: '森林 樹林 叢林 林中 森林裡',
    sky: '天空 空中 雲上 天上 藍天 白雲 雲端 高空',
    sun: '晴天 大太陽 陽光 白天 早上 早晨 日出 中午 正午 下午',
    space: '太空 宇宙 外太空 銀河 星際 月球上 火星上 外星球'
  };
  // 動作、情緒（臉＋記號）。subj：題目只有這個詞時畫誰
  var ACTS = {
    angry: { kw: '生氣 憤怒 發火 發脾氣 氣噗噗 火大 暴怒 抓狂 不爽 兇巴巴 氣炸 嫉妒 吃醋 起床氣 青筋 氣死', mood: 'angry', marks: ['vein'], subj: 'face' },
    cry: { kw: '哭 大哭 哭泣 流淚 哭哭 爆哭 淚流滿面 眼淚 掉眼淚 感動 失戀', mood: 'cry', marks: ['tears'], subj: 'face' },
    sad: { kw: '難過 傷心 憂鬱 失望 寂寞 孤單 心碎 委屈 沮喪 後悔 失敗 最後一名 霉運 倒楣 煩惱 壓力 道歉 對不起 想家 被罵', mood: 'sad', marks: ['gloom'], subj: 'face' },
    happy: { kw: '開心 快樂 高興 笑 大笑 微笑 哈哈 歡樂 幸福 興奮 好開心 笑嘻嘻 得意 吃飽 好飽 吃到撐 滿足 飽', mood: 'happy', marks: ['sparkle'], subj: 'face' },
    love: { kw: '戀愛 心動 愛 喜歡 浪漫 甜蜜 熱戀 暗戀 一見鍾情', mood: 'love', marks: ['hearts'], subj: 'face', rel: 'love' },
    shy: { kw: '害羞 臉紅 不好意思 尷尬', mood: 'cute', marks: ['shy'], subj: 'face' },
    cute: { kw: '可愛 萌 超可愛 可愛的', mood: 'cute', marks: [], subj: 'face' },
    surprised: { kw: '驚訝 嚇一跳 嚇到 吃驚 震驚 驚嚇 害怕 嚇壞 被嚇 驚喜 好奇 緊張 嚇死', mood: 'surprised', marks: ['shock'], subj: 'face' },
    sleep: { kw: '睡覺 睡著 睡 打瞌睡 打呼 想睡 午睡 熟睡 賴床 睏 冬眠', mood: 'sleep', marks: ['zz'], subj: 'person' },
    dream: { kw: '做夢 作夢 夢', mood: 'sleep', marks: ['zz'], subj: 'person' },
    tired: { kw: '好累 累 疲倦 疲勞 累壞 加班 熬夜 疲累 無聊 懶惰 偷懶 懶洋洋 星期一 拖延症 躺平 發呆 厭世 失眠 打哈欠 伸懶腰', mood: 'tired', marks: ['gloom'], subj: 'person' },
    sick: { kw: '生病 感冒 發燒 咳嗽 頭痛 肚子痛 不舒服 痛 好痛 牙痛 腰痛 落枕 抽筋 癢 好癢 抓癢 打噴嚏 過敏 苦 好苦 中毒', mood: 'sick', marks: ['sweat'], subj: 'person' },
    hot: { kw: '好熱 很熱 熱 炎熱 流汗 中暑 夏天 夏日 曬太陽 熱死', mood: 'tired', marks: ['sweat', 'heat'], subj: 'person' },
    cold: { kw: '好冷 很冷 冷 寒冷 發抖 冷冰冰 冷死 凍僵', mood: 'cold', marks: ['shiver'], subj: 'person' },
    music: { kw: '音樂 唱歌 唱 歌唱 哼歌 卡拉ok 音符 演唱 歌聲 聽音樂', mood: 'happy', marks: ['notes'], subj: 'person' },
    dance: { kw: '跳舞 舞蹈 跳 扭動 轉圈 舞者', mood: 'happy', marks: ['notes', 'swing'], pose: 'up', subj: 'person' },
    run: { kw: '跑步 跑 奔跑 衝刺 快跑 賽跑 逃跑 慢跑 狂奔 趕快 遲到 衝 接力賽 跨欄 速度 超快', marks: ['speed'], pose: 'run', subj: 'person' },
    fly: { kw: '飛翔 飛行 會飛 飛 飄浮 飄', marks: ['wings'], subj: 'bird' },
    swim: { kw: '游泳 潛水 泡澡 戲水 玩水 跳水 浮潛 游', marks: ['water'], subj: 'person' },
    dizzy: { kw: '頭暈 暈 暈倒 昏倒 轉圈圈 迷路 跌倒 滑倒 摔倒 跌跤 撞到頭 混亂', mood: 'tired', marks: ['dizzy'], subj: 'face' },
    shout: { kw: '大叫 尖叫 吼 吶喊 喊 大喊 吵 吵鬧 好吵 噪音 吵死了 摀耳朵', mood: 'surprised', marks: ['shout'], subj: 'face' },
    hungry: { kw: '肚子餓 好餓 餓 流口水 嘴饞', mood: 'surprised', marks: ['drool'], subj: 'face' },
    idea: { kw: '想到 靈感 好主意 點子 想法 發明', marks: ['idea'], subj: 'person' },
    cool: { kw: '好酷 酷 帥 耍帥 帥氣', mood: 'happy', marks: ['sparkle'], subj: 'person' },
    wave: { kw: '揮手 打招呼 你好 再見 嗨 拜拜 敬禮 鞠躬 點頭', mood: 'happy', marks: ['swing'], pose: 'wave', subj: 'person' },
    walk: { kw: '走路 散步 步行 逛街 健行 漫步 走', pose: 'run', marks: [], subj: 'person' },
    gym: { kw: '體操 倒立 翻跟斗 側手翻 雙槓 吊環 韻律操 瑜珈 拉筋 伸展 太極拳 做體操 做運動 暖身', mood: 'happy', marks: ['swing'], pose: 'up', subj: 'person' },
    win: { kw: '勝利 贏了 贏 加油 成功 耶 舉手 歡呼 萬歲 拍手 鼓掌 比讚 按讚 好棒 厲害', mood: 'happy', marks: ['sparkle'], pose: 'up', subj: 'person' }
  };
  // 顏色（只收「X色」，避免「紅綠燈」「白雪公主」這種誤認）
  var COLORS = { 紅色: K.red, 粉紅色: K.pink, 粉紅: K.pink, 粉色: K.pink, 橘色: K.orange, 橙色: K.orange, 黃色: K.yellow, 金色: K.gold, 金黃色: K.gold, 綠色: K.green,
    藍色: K.blue, 天藍色: K.lblue, 水藍色: K.lblue, 深藍色: K.navy, 紫色: K.purple, 咖啡色: K.brown, 棕色: K.brown, 褐色: K.brown, 灰色: K.gray, 銀色: K.silver,
    黑色: K.black, 白色: K.white, 彩色: '*', 七彩: '*', 五顏六色: '*' };
  // 數量：兩隻、三個、一群…
  var CNT = { 一: 1, 兩: 2, 二: 2, 三: 3, 四: 4, 五: 4, 幾: 3, 好幾: 3, 一對: 2, 一雙: 2, 2: 2, 3: 3, 4: 4 };
  var MEAS = '隻 個 顆 條 頭 朵 把 位 名 台 輛 架 艘 本 支 杯 碗 片 塊 根 棵 座 張 匹 尾 株 盒 包 罐 盤 間 群 堆'.split(' ');
  var CNTW = { 一群: 3, 一堆: 3, 很多: 3, 許多: 3, 好多: 3, 成群: 3, 一窩: 3, 一家人: 3, 一家: 3, 大群: 3, 雙胞胎: 2, 兩: 2, 三: 3 };
  // 大小
  var SIZEW = { 巨大: 1.25, 超大: 1.25, 大大: 1.15, 超級大: 1.25, 巨型: 1.25, 大: 1.12, 小: 0.85, 小小: 0.8, 迷你: 0.75, 胖: 1.05, 胖胖: 1.05, 肥: 1.05 };
  // 關係詞
  var RELW = {
    wear: '戴著 戴 穿著 穿 披著 披 頂著 圍著 繫著 綁著',
    hold: '拿著 拿 抱著 抱 舉著 舉 提著 提 握著 握 揹著 揹 背著 捧著 捧 撐著 撐 帶著 拖著 拉著 叼著 叼 扛著 扛 揮著 揮舞 吹著 彈著 彈 玩著 玩 牽著 牽 拎著 拎 用 打著 拿起 撿到 撿',
    eat: '吃著 吃 喝著 喝 咬著 咬 啃著 啃 舔著 舔 吞 偷吃 品嚐 吃掉 喝掉 在吃',
    ride: '騎著 騎在 騎 開著 開 駕駛 駕著 搭著 搭 乘坐 坐著 划著 划 踩著 坐上',
    dream: '夢到 夢見 夢想 想著 想念 想要 想吃 幻想 思念 在想',
    chase: '追著 追趕 追 抓 捉 撲向 跟蹤 抓住',
    fight: '打架 大戰 對決 決鬥 吵架 打 揍 踢 攻擊 對抗 戰鬥 打敗 pk vs',
    love: '愛上 親吻 親 擁抱 約會 嫁給 告白 壁咚 摸頭殺 摸頭',
    friend: '握手 擊掌 和好 好朋友 交朋友 做朋友 一起玩 默契 友情 友誼 合作 互相幫助',
    look: '看著 看見 看到 看 盯著 望著 遇到 遇見 碰到 發現 對著 偷看 瞪著 等待',
    with: '和 跟 與 及 還有 以及 、 , & + 陪 加上 對上 vs.'
  };
  var POSW = { on: '上面 上頭 頂上 頂端 之上 上', in: '裡面 裡頭 之中 當中 中間 裡 中 內', under: '下面 底下 下方 之下 下', beside: '旁邊 旁 附近 隔壁 前面 前 後面 後 對面 邊', above: '上空 上方' };
  var ATW = { on: '坐在 站在 躺在 趴在 停在 爬在 蹲在 跳在 倒在 落在 踩在 爬上 跳上 睡在', in: '住在 躲在 泡在 藏在 待在 擠在 卡在 游在 困在 裝在 掉進 跳進 鑽進 關在 掉到', above: '飛在 飄在 浮在 掛在 飛過', at: '在 位於 來到 去' };
  var ATACT = { 睡在: 'sleep', 飛在: 'fly', 飛過: 'fly', 飄在: 'fly', 游在: 'swim', 跳進: 'run', 跳上: 'run' };
  // 虛字（認得，但不用畫）
  var FILLW = '的 之 了 著 地 得 是 很 好 也 都 就 還 又 再 正在 正 一直 一起 一個 一隻 這 那 這個 那個 這隻 那隻 某 個 隻 些 把 讓 給 來 到 過 會 要 能 可以 想 自己 們 呢 嗎 啊 吧 呀 喔 哦 啦 耶 嘛 唷 嘿 欸 有 有個 有一隻 有一個 突然 終於 偷偷 慢慢 開始 已經 還在 正要 準備 努力 一邊 不停 忽然 剛剛 每天 今天 總是 一樣 像 好像 超 超級 非常 特別 真的 真 最 太 那裡 這裡 一 只 被 從 往 向 朝 對 為 和平'.split(' ');
  // 容易誤認的詞（佔掉位置，當作沒畫到的部分）
  var BLOCKW = '公尺 英尺 尺寸 部門 門票 笨蛋 壞蛋 搗蛋 臉蛋 混蛋 完蛋 滾蛋 熱門 熱鬧 熱情 熱心 上海 海報 海盜 海豚 海星 海豹 海鷗 海綿 海鮮 海苔 海帶 海草 海軍 分鐘 時間 小時 馬上 馬路 馬桶 馬戲團 馬戲 馬拉松 馬卡龍 馬鈴薯 河馬 海馬 羅馬 馬尾 犀牛 牛奶 牛排 牛仔 吹牛 牛頓 牛角 蝸牛 天牛 鴕鳥 菜鳥 花生 花錢 天花板 花椰菜 棉花糖 熊熊 熱狗 熱氣球 冷氣 冷凍 冷靜 冷笑 冰箱 樹懶 鱷魚 美人魚 魷魚 鯊魚 鬼臉 小氣鬼 膽小鬼 吸血鬼 酒鬼 鬼屋 恐龍 龍捲風 龍蝦 水龍頭 龍舟 書包 書桌 筆電 鉛筆 降落傘 雨傘 起床 床單 寶劍 光劍 天使 天鵝 天才 雪花 雪糕 滑雪 白雪公主 雲霄飛車 火山 爬山 山洞 小雞雞 跳繩 跳水 跳棋 跳蚤 跑車 飛機 飛碟 飛鏢 飛彈 飛船 打電動 打電話 打掃 打針 打字 打噴嚏 打工 打開 開門 開會 開車 開花 開學 唱片 大便 大人 大家 大學 大樓 大象 大海 星期 明星 星星 猩猩 金星 火星 水星 衛星 流星 彗星 星球 外星人'.split(' ');
  // 每個題目分類的代表部件（什麼都沒認出時）
  var CATREP = {
    anime: ['animechar', 'ninja', 'cat'], daily: ['toothbrush', 'cup', 'bed', 'umbrella'], animal: ['cat', 'dog', 'rabbit'], food: ['ramen', 'riceball', 'cake', 'apple'],
    school: ['book', 'pencil', 'schoolbag'], fantasy: ['dragon', 'castle', 'wand', 'unicorn'], scifi: ['rocket', 'robot', 'ufo'], spooky: ['ghost', 'pumpkin', 'skull'],
    abstract: ['heart', 'lightbulb', 'star'], festival: ['gift', 'firework', 'lantern', 'cake'], player: ['person', 'face'], darktale: ['apple', 'witch', 'castle'],
    place: ['house', 'castle', 'school'], job: ['chef', 'doctor', 'police', 'person'], sport: ['soccer', 'basketball', 'trophy'], music: ['guitar', 'note', 'piano'],
    nature: ['tree', 'flower', 'mountain', 'sun'], object: ['umbrella', 'key', 'lamp'], transport: ['car', 'bus', 'airplane'], action: ['runner', 'person']
  };
  var CATALIAS = { dark: 'darktale', thing: 'object', objects: 'object', animals: 'animal', places: 'place', jobs: 'job', sports: 'sport', vehicle: 'transport' };

  // 索引：正規化後的詞 → 意思。依「有沒有簡體轉換」各存一份
  var IDX = {};
  function index() {
    var key = hans() ? 'h' : 'p';
    if (IDX[key]) return IDX[key];
    var map = {}, max = 1, dups = [];
    function add(w, e) {
      var n = norm(w);
      if (!n) return;
      if (map[n]) { if (map[n].k === 'c' && e.k === 'c' && map[n].id !== e.id) dups.push(n + ':' + map[n].id + '/' + e.id); return; }
      e.w = n; map[n] = e; if (n.length > max) max = n.length;
    }
    SPECS.forEach(function (sp) {
      if (sp.nokw) return;
      sp.kw.forEach(function (w) { add(w, { k: 'c', id: sp.id, opt: sp.kv && sp.kv[w] }); });
    });
    SPECS.forEach(function (sp) { if (!sp.nokw) sp.hint.forEach(function (w) { add(w, { k: 'c', id: sp.id, part: 1 }); }); });
    Object.keys(SCENES).forEach(function (s) { words(SCENES[s]).forEach(function (w) { add(w, { k: 's', v: s }); }); });
    Object.keys(ATW).forEach(function (p) { words(ATW[p]).forEach(function (w) { add(w, { k: 'r', at: p, act: ATACT[w] }); }); });
    Object.keys(ACTS).forEach(function (a) { words(ACTS[a].kw).forEach(function (w) { add(w, { k: 'a', v: a, rel: ACTS[a].rel }); }); });
    Object.keys(COLORS).forEach(function (c) { add(c, { k: 'col', v: COLORS[c] }); });
    Object.keys(CNTW).forEach(function (c) { add(c, { k: 'n', v: CNTW[c] }); });
    Object.keys(CNT).forEach(function (c) { MEAS.forEach(function (m) { add(c + m, { k: 'n', v: CNT[c] }); }); });
    Object.keys(SIZEW).forEach(function (s) { add(s, { k: 'z', v: SIZEW[s] }); });
    Object.keys(RELW).forEach(function (r) { words(RELW[r]).forEach(function (w) { add(w, { k: 'r', rel: r }); }); });
    Object.keys(POSW).forEach(function (p) { words(POSW[p]).forEach(function (w) { add(w, { k: 'r', pos: p }); }); });
    FILLW.forEach(function (w) { add(w, { k: 'f' }); });
    BLOCKW.forEach(function (w) { add(w, { k: 'x' }); });
    IDX[key] = { map: map, max: max, dups: dups };
    return IDX[key];
  }
  // 從最長的詞開始認，認過的字不再用
  function scan(t) {
    var I = index(), n = t.length, used = [], toks = [];
    for (var L = Math.min(I.max, n); L >= 1; L--) {
      for (var i = 0; i + L <= n; i++) {
        var e = I.map[t.substr(i, L)];
        if (!e) continue;
        var free = true;
        for (var j = i; j < i + L; j++) if (used[j]) { free = false; break; }
        if (!free) continue;
        for (j = i; j < i + L; j++) used[j] = 1;
        toks.push({ i: i, j: i + L, e: e });
        i += L - 1;
      }
    }
    toks.sort(function (a, b) { return a.i - b.i; });
    var left = '';
    for (var p = 0; p < n; p++) if (!used[p]) left += t[p];
    return { toks: toks, left: left.replace(/[\s\u3000-\u303f\uff00-\uff0f!-\/:-@\[-`{-~。，、！？…「」『』（）—～·・]/g, '') };
  }

  /** 題目 → 部件（含數量、顏色、心情）、場景、動作、彼此的關係 */
  function analyze(prompt) {
    var t = norm(prompt), sc = scan(t), toks = sc.toks, comps = [], scenes = [], acts = [], part = !!sc.left, ci = [];
    var color = null, count = 0, size = 0;
    toks.forEach(function (k, n) {
      var e = k.e;
      if (e.k === 'c') {
        var sp = BY[e.id], o = copy(e.opt || {}), m = Math.max(1, count || (o.n || 1));
        if (color) { o.color = color === '*' ? null : color; color = null; }
        if (e.part) part = true;
        for (var r = 0; r < m && comps.length < 4; r++) comps.push({ sp: sp, id: sp.id, o: copy(o), tok: n, i: k.i, j: k.j, scale: size || 1, n: comps.length });
        count = 0; size = 0;
        ci.push(n);
      } else if (e.k === 's') { if (scenes.indexOf(e.v) < 0) scenes.push(e.v); }
      else if (e.k === 'a') acts.push({ v: e.v, tok: n, i: k.i, j: k.j });
      else if (e.k === 'r' && e.act) acts.push({ v: e.act, tok: n, i: k.i, j: k.j, quiet: 1 });
      else if (e.k === 'col') color = e.v;
      else if (e.k === 'n') count = e.v;
      else if (e.k === 'z') size = e.v;
      else if (e.k === 'x') part = true;
    });
    // 「萬聖節的南瓜」：同一個部件被兩個詞認到、中間只隔虛字（的）→ 畫一個就好
    for (var q = comps.length - 1; q > 0; q--) {
      var A0 = comps[q - 1], B0 = comps[q], only = A0.id === B0.id && A0.tok !== B0.tok;
      for (var u = A0.tok + 1; only && u < B0.tok; u++) if (toks[u].e.k !== 'f') only = false;
      if (only) { var mo = copy(B0.o); for (var kk in A0.o) if (A0.o[kk] != null) mo[kk] = A0.o[kk]; A0.o = mo; A0.j = B0.j; A0.scale = Math.max(A0.scale, B0.scale); comps.splice(q, 1); }
    }
    comps.forEach(function (c, i) { c.n = i; });
    if (color && comps.length) { var last = comps[comps.length - 1]; if (!last.o.color) last.o.color = color === '*' ? null : color; }
    // 動作跟著最近的部件：「生氣的貓」→ 後面那隻；「貓在生氣」→ 前面那隻
    acts.forEach(function (a) {
      var best = null;
      comps.forEach(function (c) {
        if (c.i >= a.j) { var gap = between(toks, a.tok, c.tok); if (gap <= 1 && (!best || best.d > 0)) best = { c: c, d: 0 }; }
        else if (c.j <= a.i && (!best || best.d > 0)) best = { c: c, d: 1 };
      });
      a.c = best ? best.c : null;
    });
    return { text: t, toks: toks, comps: comps, scenes: scenes, acts: acts, part: part, left: sc.left };
  }
  // 兩個 token 之間有幾個「有意思」的 token（虛字不算）
  function between(toks, a, b) { var n = 0; for (var i = a + 1; i < b; i++) if (toks[i].e.k !== 'f') n++; return n; }

  // ───────── 關係 ─────────
  function relWords(toks, a, b) {
    var out = { rel: null, pos: null, at: null, de: false, have: false, other: 0 };
    for (var i = a; i < b; i++) {
      var e = toks[i].e;
      if (e.k === 'r') { if (e.rel && !out.rel) out.rel = e.rel; if (e.pos && !out.pos) out.pos = e.pos; if (e.at && !out.at) out.at = e.at; }
      else if (e.k === 'a' && e.rel && !out.rel) out.rel = e.rel;
      else if (e.k === 'f') { if (e.w === norm('的') || e.w === norm('之')) out.de = true; if (e.w.indexOf(norm('有')) === 0) out.have = true; }
      else if (e.k !== 'n' && e.k !== 'col' && e.k !== 'z') out.other++;
    }
    return out;
  }
  // 相鄰兩個部件 A（前）、B（後）的關係
  function relOf(an, A, B) {
    var T = an.toks, prevEnd = A.n > 0 ? an.comps[A.n - 1].tok + 1 : 0, nx = an.comps[B.n + 1], nextStart = nx ? nx.tok : T.length;
    var pre = relWords(T, prevEnd, A.tok), mid = relWords(T, A.tok + 1, B.tok), post = relWords(T, B.tok + 1, nextStart);
    if (A.tok === B.tok) return { t: 'with', a: A, b: B };
    if (mid.pos && (mid.de || mid.have) && !mid.at) return { t: mid.pos, fig: B, base: A };             // 樹上的貓、盒子裡有貓
    if (mid.at) return { t: post.pos || (mid.at === 'at' ? 'beside' : mid.at), fig: A, base: B };       // 貓在樹上、貓坐在椅子上
    var aby = pre.rel || A.o.by;
    if (aby && mid.de && !mid.rel) return { t: aby, sub: B, obj: A };                                   // 戴帽子的貓、騎腳踏車的熊
    if (mid.rel) {
      if (mid.rel === 'with') return { t: post.rel && post.rel !== 'with' ? post.rel : 'with', sub: A, obj: B, mutual: 1 };
      return { t: mid.rel, sub: A, obj: B };
    }
    if (mid.de) return { t: 'own', sub: A, obj: B };                                                     // 貓的帽子
    return { t: 'with', sub: A, obj: B };
  }
  function holdable(item, who) { return item.sp.hold || (!item.sp.live && (item.sp.sz || 3) <= Math.max(3, (who.sp.sz || 3))); }
  function canHold(who) { return !!(who.sp.live || who.sp.hand); }
  // 判斷可不可以這樣擺；不行就退一步
  function settle(r) {
    var t = r.t, s = r.sub, ob = r.obj;
    if (t === 'own') t = ob.sp.wear && canHold(s) ? 'wear' : holdable(ob, s) && canHold(s) ? 'hold' : 'with';
    if (t === 'wear') t = ob.sp.wear && canHold(s) ? 'wear' : holdable(ob, s) && canHold(s) ? 'hold' : 'with';
    if (t === 'hold') t = holdable(ob, s) && canHold(s) ? 'hold' : (ob.sp.live && s.sp.live ? 'love' : 'with');
    if (t === 'eat') t = canHold(s) && (ob.sp.cat === 'food' || (ob.sp.sz || 3) <= 2) ? 'eat' : (s.sp.live ? 'look' : 'with');
    if (t === 'ride') { if (ob.sp.seat) return { t: 'ride', fig: s, base: ob }; if (ob.sp.top != null) return { t: 'on', fig: s, base: ob }; t = 'with'; }
    if (t === 'dream') t = s.sp.live ? 'dream' : 'with';
    if (t === 'wear' || t === 'hold' || t === 'eat') return { t: t, holder: s, item: ob };
    if (t === 'on' || t === 'in' || t === 'under' || t === 'above' || t === 'beside') {
      var f = r.fig || s, b = r.base || ob;
      if ((t === 'under' || t === 'beside') && b.sp.sky && !f.sp.sky) return { t: 'with', a: f, b: b };   // 月亮下的狼：月亮掛在角落，狼畫大
      if (t === 'in' && !b.sp.inside) t = b.sp.place ? 'front' : b.sp.under ? 'under' : 'beside';
      if (t === 'on' && b.sp.top == null && !b.sp.sky) t = b.sp.place ? 'front' : 'stack';
      if (t === 'on' && b.sp.sky) t = 'stack';
      return { t: t, fig: f, base: b };
    }
    return { t: t, a: s || r.a, b: ob || r.b, mutual: r.mutual };
  }

  // ═════════ 排版 ═════════
  // 世界座標：每個部件依大小級別給一個高度，關係排好後整組縮放進畫布
  var SZH = [0, 15, 21, 28, 36, 46, 56, 68];
  function hOf(c) { return SZH[clamp(c.sp.sz || 3, 1, 7)] * (c.scale || 1); }
  function aw(sp, h) { return h * sp.w / sp.h; }
  function wa(pl, a) { var x = pl.flip ? 1 - a[0] : a[0]; return [pl.x + x * pl.w, pl.y + a[1] * pl.h, (a[2] || 0) * pl.w]; }
  function dirOf(sp, flip) { var f = sp.faces || 'right'; return flip ? (f === 'left' ? 'right' : 'left') : f; }
  function turn(c, dir) { if (c.sp.faces) c.flip = c.sp.faces !== dir; }
  function headW(pl) { return pl.c.sp.head ? wa(pl, pl.c.sp.head) : [pl.x + pl.w / 2, pl.y, pl.w * 0.45]; }

  function layout(c, P, x, y, h, z) {
    var pl = { c: c, x: x, y: y, h: h, w: aw(c.sp, h), flip: c.flip, z: z };
    P.push(pl); c.pl = pl;
    var cnt = {}, idx = {};
    c.kids.forEach(function (k) { cnt[k.how] = (cnt[k.how] || 0) + 1; });
    c.kids.forEach(function (k) { var i = idx[k.how] = (idx[k.how] || 0) + 1; put(pl, k, P, i - 1, cnt[k.how]); });
    return pl;
  }
  // 把 k 依關係放到 pl 旁邊
  function put(pl, k, P, ki, kn) {
    ki = ki || 0; kn = kn || 1;
    var c = pl.c, b = c.sp, s = k.sp, how = k.how, hb = pl.h, rt = hOf(k) / hOf(c), z = pl.z + 1, h, w;
    if (how === 'wear') {
      var hd = headW(pl);
      k.flip = pl.flip;
      if (s.wear === 'face') {
        var ey = b.eyes ? wa(pl, b.eyes) : [hd[0], hd[1] + hd[2] * 0.55, hd[2] * 0.7];
        w = ey[2] * (s.ww || 1.3); h = w * s.h / s.w;
        return layout(k, P, ey[0] - w / 2, ey[1] - h * (s.fy != null ? s.fy : 0.5), h, z);
      }
      if (s.wear === 'neck') { w = hd[2] * (s.ww || 0.9); h = w * s.h / s.w; return layout(k, P, hd[0] - w / 2, hd[1] + hd[2] * (b.neck || 0.95) - h * (s.ny != null ? s.ny : 0.35), h, z); }
      w = hd[2] * (s.ww || 1.2); h = w * s.h / s.w;
      return layout(k, P, hd[0] - w / 2, hd[1] + hd[2] * (b.hatY != null ? b.hatY : 0.14) - h * (s.fy != null ? s.fy : 0.85), h, z);
    }
    if (how === 'hold') {
      var up = s.hold === 'up' || s.hold === 'over', hand = (up && b.handUp) || b.hand, g;
      if (b.handUp) c.o.pose = up ? 'wave' : 'hold';
      hand = hand ? wa(pl, hand) : [pl.x + pl.w * (pl.flip ? 0.08 : 0.92), pl.y + hb * 0.62];
      if (up && !b.handUp) { var ht = headW(pl); hand = [hand[0], Math.min(hand[1], ht[1] + ht[2] * 0.6)]; }
      h = (s.hold === 'up' ? clamp(rt * 1.5, 0.42, 0.75) : clamp(rt, 0.3, s.hold === 'over' ? 1 : 0.62)) * hb * (s.hs || 1);
      g = s.grip || (up ? [0.5, 0.96] : [0.5, 0.55]);
      w = aw(s, h); k.flip = pl.flip;
      return layout(k, P, hand[0] - (pl.flip ? 1 - g[0] : g[0]) * w, hand[1] - g[1] * h, h, z);
    }
    if (how === 'eat') {
      h = clamp(rt, 0.2, 0.32) * hb; w = aw(s, h);
      if (b.handUp) { c.o.pose = 'hold'; var hh2 = wa(pl, b.hand); return layout(k, P, hh2[0] - w * (pl.flip ? 0.7 : 0.3), hh2[1] - h * 0.75, h, z); }
      var m = b.mouth ? wa(pl, b.mouth) : [pl.x + pl.w * (pl.flip ? 0.1 : 0.9), pl.y + hb * 0.4], hd3 = headW(pl), fx = pl.flip ? -1 : 1;
      var ex = b.faces ? m[0] + fx * w * 0.45 : hd3[0] + fx * (hd3[2] * 0.5 + w * 0.42);
      return layout(k, P, ex - w / 2, m[1] - h * 0.35, h, z);
    }
    if (how === 'dream') {
      var hd2 = headW(pl), right = !pl.flip, bw = hb * 0.82, bh = bw * 0.72;
      var bx = right ? hd2[0] + hd2[2] * 0.25 : hd2[0] - hd2[2] * 0.25 - bw, by = hd2[1] - bh * 1.05;
      P.push({ bubble: 1, x: bx, y: by, w: bw, h: bh, z: z, from: [hd2[0] + (right ? 1 : -1) * hd2[2] * 0.3, hd2[1] - hd2[2] * 0.05] });
      h = Math.min(bh * 0.58, bw * 0.6 * s.h / s.w); w = aw(s, h);
      return layout(k, P, bx + (bw - w) / 2, by + (bh - h) / 2 + bh * 0.03, h, z + 0.5);
    }
    if (how === 'on') {
      h = clamp(rt, 0.35, 1.3) * hb * (kn > 1 ? 0.85 : 1);
      var tx = b.topX || [0.3, 0.7], top = wa(pl, [kn > 1 ? tx[0] + (tx[1] - tx[0]) * ki / (kn - 1) : (tx[0] + tx[1]) / 2, b.top || 0]);   // 好幾個一起放上去就排開
      return layout(k, P, top[0] - aw(s, h) / 2, top[1] - h * (1 - (s.sit != null ? s.sit : 0.04)), h, z);
    }
    if (how === 'in') {
      var I = b.inside, i0 = wa(pl, [I[0], I[1]]), i1 = wa(pl, [I[2], I[3]]), iw = Math.abs(i1[0] - i0[0]) / kn, ix = Math.min(i0[0], i1[0]) + iw * (ki + 0.5), dp = i1[1] - i0[1], over = I[4] === 'over';
      if (over) h = Math.min(dp * 0.95, iw * 0.9 * s.h / s.w);
      else { h = clamp(iw * 0.85 * s.h / s.w, dp * 1.4, hb * 1.2); if (aw(s, h) > iw * 1.1) h = iw * 1.1 * s.h / s.w; pl.split = 1; }
      return layout(k, P, ix - aw(s, h) / 2, i1[1] - h, h, z);
    }
    if (how === 'under' && b.under) {
      var U = b.under, u0 = wa(pl, [U[0], U[1]]), u1 = wa(pl, [U[2], U[3]]), uw = Math.abs(u1[0] - u0[0]);
      h = Math.min(u1[1] - u0[1], clamp(rt, 0.3, 1) * hb, uw * s.h / s.w);
      return layout(k, P, (u0[0] + u1[0]) / 2 - aw(s, h) / 2, u1[1] - h, h, b.uf ? z : pl.z - 1);
    }
    if (how === 'ride') {
      h = clamp(rt, 0.45, 1.5) * hb;
      var sa = wa(pl, b.seat);
      turn(k, dirOf(b, pl.flip));
      if (b.seatIn) pl.split = 1;
      if (s.handUp && !k.o.pose) k.o.pose = 'front';
      return layout(k, P, sa[0] - aw(s, h) / 2, sa[1] - h * (b.seatH || 0.72), h, z);
    }
    if (how === 'front') {
      h = clamp(rt, 0.3, 0.55) * hb;
      return layout(k, P, pl.x + pl.w * (pl.flip ? 0.15 : 0.85) - aw(s, h) / 2, pl.y + hb * 1.03 - h, h, z);
    }
    h = clamp(rt, 0.35, 1.2) * hb; w = aw(s, h);
    if (how === 'above') return layout(k, P, pl.x + pl.w / 2 - w / 2, pl.y - h - hb * 0.08, h, z);
    if (how === 'under') return layout(k, P, pl.x + pl.w / 2 - w / 2, pl.y + hb * (b.sky ? 1.3 : 1.04), h, z);
    if (how === 'beside') return layout(k, P, pl.x + pl.w + hb * 0.05, pl.y + hb - h, h, z);
    return layout(k, P, pl.x + pl.w / 2 - w / 2, pl.y - h + hb * 0.05, h, z);   // stack：疊在上面
  }
  function ubox(P) {
    var b = [1e9, 1e9, -1e9, -1e9];
    P.forEach(function (p) { b = [Math.min(b[0], p.x), Math.min(b[1], p.y), Math.max(b[2], p.x + p.w), Math.max(b[3], p.y + p.h)]; });
    return b;
  }
  function scaleP(P, k) { P.forEach(function (p) { p.x *= k; p.y *= k; p.w *= k; p.h *= k; if (p.from) p.from = [p.from[0] * k, p.from[1] * k]; }); }
  function shiftP(P, dx, dy) { P.forEach(function (p) { p.x += dx; p.y += dy; if (p.from) p.from = [p.from[0] + dx, p.from[1] + dy]; }); }
  var GAPS = { love: 0.02, fight: 0.05, look: 0.16, chase: 0.24, with: 0.1 };
  function relBetween(pairs, a, b) { for (var i = 0; i < pairs.length; i++) { var p = pairs[i]; if ((p.ra === a && p.rb === b) || (p.ra === b && p.rb === a)) return p; } return null; }

  /** 根部件排成一排（太寬就兩排），天上的東西放到上面的角落 */
  function arrange(roots, pairs) {
    var U = roots.map(function (c) { var P = []; layout(c, P, 0, 0, hOf(c), 0); return { c: c, P: P, b: ubox(P) }; });
    var ground = U.filter(function (u) { return !u.c.sp.sky; }), sky = U.filter(function (u) { return u.c.sp.sky; });
    if (!ground.length) { ground = sky; sky = []; }
    var H = Math.max.apply(null, ground.map(function (u) { return u.b[3] - u.b[1]; }));
    ground.forEach(function (u) { var hh = u.b[3] - u.b[1]; if (hh < H * 0.45) { scaleP(u.P, H * 0.45 / hh); u.b = ubox(u.P); } });
    var tw = 0; ground.forEach(function (u) { tw += u.b[2] - u.b[0] + H * 0.1; });
    var rows = ground.length >= 3 && tw / H > 2.8 ? [ground.slice(0, Math.ceil(ground.length / 2)), ground.slice(Math.ceil(ground.length / 2))] : [ground];
    var y = 0, mw = 0;
    rows.forEach(function (row) {
      var rh = 0, x = 0;
      row.forEach(function (u) { rh = Math.max(rh, u.b[3] - u.b[1]); });
      row.forEach(function (u, i) {
        if (i) { var p = relBetween(pairs, row[i - 1].c, u.c); x += H * (p ? GAPS[p.t] != null ? GAPS[p.t] : 0.1 : 0.1); }
        shiftP(u.P, x - u.b[0], y + rh - u.b[3]); u.b = ubox(u.P); x = u.b[2];
      });
      row.w = x; mw = Math.max(mw, x); y += rh + H * 0.08;
    });
    rows.forEach(function (row) { row.forEach(function (u) { shiftP(u.P, (mw - row.w) / 2, 0); u.b = ubox(u.P); }); });
    sky.forEach(function (u, i) {
      var want = H * 0.36; scaleP(u.P, want / Math.max(1, u.b[3] - u.b[1])); u.b = ubox(u.P);
      var w = u.b[2] - u.b[0], right = i % 2 === 0;
      shiftP(u.P, (right ? mw - w * 0.4 : -w * 0.6) - u.b[0], -want * 1.05 - u.b[1]); u.b = ubox(u.P);
    });
    var all = [];
    U.forEach(function (u) { all = all.concat(u.P); });
    return all;
  }
  // 想像泡泡
  function bubble(b, from) {
    var cx = b.x + b.w / 2, cy = b.y + b.h / 2, ex = cx + (from[0] - cx) * 0.4, ey = b.y + b.h * 0.92;
    return [C(from[0] + (ex - from[0]) * 0.3, from[1] + (ey - from[1]) * 0.3, Math.max(0.6, b.w * 0.03), K.white, 0.5),
      C(from[0] + (ex - from[0]) * 0.62, from[1] + (ey - from[1]) * 0.62, Math.max(0.8, b.w * 0.045), K.white, 0.5), P(cloud(cx, cy, b.w, b.h * 1.08), K.white, 0.6)];
  }
  /** 世界座標 → 畫布，依深度畫出來 */
  function render(P, R, area, ground) {
    var b = ubox(P), bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]), s = Math.min(area.w / bw, area.h / bh);
    var ox = area.x + (area.w - bw * s) / 2 - b[0] * s, oy = (ground ? area.y + area.h - bh * s : area.y + (area.h - bh * s) / 2) - b[1] * s, ch = [];
    P.forEach(function (p, n) {
      var box = { x: ox + p.x * s, y: oy + p.y * s, w: p.w * s, h: p.h * s };
      if (p.bubble) { ch.push({ z: p.z, n: n, s: bubble(box, [ox + p.from[0] * s, oy + p.from[1] * s]) }); return; }
      var o = copy(p.c.o), info = {};
      o.exact = 1; o.flip = !!p.flip;
      var sh = place(p.c.sp, box, R, o, info);
      p.info = info;
      if (p.split) { ch.push({ z: p.z, n: n, s: sh.filter(function (q) { return q._b; }) }); ch.push({ z: p.z + 1.9, n: n, s: sh.filter(function (q) { return !q._b; }) }); }
      else ch.push({ z: p.z, n: n, s: sh });
    });
    ch.sort(function (a, c) { return a.z - c.z || a.n - c.n; });
    var out = [];
    ch.forEach(function (c) { out = out.concat(c.s); });
    return out;
  }

  // ═════════ 記號（表情、動作） ═════════
  function note(x, y, s) {
    return [P(rot(ell(x, y, s * 0.3, s * 0.22, 0, 360, 10), x, y, -20), INK, NO), L([[x + s * 0.27, y - s * 0.05], [x + s * 0.27, y - s]], 0.7), S([[x + s * 0.27, y - s], [x + s * 0.62, y - s * 0.78], [x + s * 0.58, y - s * 0.5]], 0.7)];
  }
  function sparkle(x, y, r, c) { return P(star(x, y, r, r * 0.32, 4), c || K.yellow, 0.45); }
  function wing(x, y, w, side) {
    var q = [[0, 0], [0.45, -0.55], [1, -0.8], [1.05, -0.45], [0.85, -0.15], [0.95, 0.05], [0.6, 0.12], [0.55, 0.3], [0.2, 0.2]];
    return P(blob(q.map(function (p) { return [x + p[0] * w * side, y + p[1] * w]; })), K.white, 0.6);
  }
  /** 記號畫在部件 pl 的頭附近；回傳 { b: 畫在後面的, f: 畫在前面的 } */
  function mark(kind, pl, R) {
    var i = pl.info, sp = pl.c.sp, h = sp.head ? anchor(i, sp.head) : [i.ox + i.W / 2, i.oy, i.W * 0.45];
    var x = h[0], y = h[1], s = clamp(h[2], 5, 30), d = facing(i) === 'left' ? -1 : 1, F = [], B = [];
    var x0 = i.ox, x1 = i.ox + i.W, y1 = i.oy + i.H, my = i.oy + i.H * 0.55, k;
    var mo = sp.mouth ? anchor(i, sp.mouth) : [x + s * 0.3 * d, y + s * 0.75];
    if (kind === 'vein') {
      var vx = x + s * 0.55 * d, vy = y + s * 0.12, r = s * 0.13;
      [[1, -1, 90, 180], [-1, -1, 0, 90], [-1, 1, 270, 360], [1, 1, 180, 270]].forEach(function (q) { F.push(A(vx + q[0] * r * 1.2, vy + q[1] * r * 1.2, r, q[2], q[3], st(K.red, 1))); });
    } else if (kind === 'tears') {
      F.push(P(drop(x - s * 0.8, y + s * 0.6, s * 0.14, s * 0.26), K.lblue, 0.4), P(drop(x + s * 0.82, y + s * 0.72, s * 0.12, s * 0.22), K.lblue, 0.4));
    } else if (kind === 'gloom') {
      F.push(P(cloud(x + s * 0.2 * d, y - s * 0.42, s * 0.75, s * 0.38), K.lgray, 0.5));
      for (k = 0; k < 3; k++) F.push(L([[x + s * (0.2 * d + (k - 1) * 0.2), y - s * 0.18], [x + s * (0.2 * d + (k - 1) * 0.2 - 0.05), y - s * 0.02]], st(K.lblue, 0.7)));
    } else if (kind === 'sparkle') {
      F.push(sparkle(x - s * 0.78, y + s * 0.05, s * 0.16), sparkle(x + s * 0.8, y - s * 0.12, s * 0.2), sparkle(x + s * 0.5 * d, y - s * 0.5, s * 0.12, K.lyellow));
    } else if (kind === 'hearts') {
      F.push(P(heart(x + s * 0.62 * d, y - s * 0.12, s * 0.34), K.red, 0.5), P(heart(x + s * 0.92 * d, y - s * 0.52, s * 0.24), K.pink, 0.5), P(heart(x + s * 0.3 * d, y - s * 0.62, s * 0.18), K.rose, 0.45));
    } else if (kind === 'shy') {
      var e = sp.eyes ? anchor(i, sp.eyes) : [x, y + s * 0.5, s * 0.5];
      [-1, 1].forEach(function (sd) { for (k = 0; k < 3; k++) { var cx = e[0] + sd * e[2] * 0.62 + (k - 1) * e[2] * 0.09, cy = e[1] + e[2] * 0.3; F.push(L([[cx - e[2] * 0.03, cy + e[2] * 0.06], [cx + e[2] * 0.03, cy - e[2] * 0.06]], st(K.red, 0.5))); } });
    } else if (kind === 'shock') {
      for (k = 0; k < 5; k++) { var a = (-150 + k * 30) * Math.PI / 180, cy2 = y + s * 0.42; F.push(L([[x + Math.cos(a) * s * 0.66, cy2 + Math.sin(a) * s * 0.66], [x + Math.cos(a) * s * 0.88, cy2 + Math.sin(a) * s * 0.88]], 0.8)); }
    } else if (kind === 'zz') {
      for (k = 0; k < 3; k++) { var zx = x + s * (0.5 + k * 0.28) * d, zy = y - s * (0.02 + k * 0.3), zw = s * (0.16 + k * 0.06); F.push(L(zig(zx, zy, zx + zw * d, zy - zw * 0.35, zw * 0.28, 4), st(K.navy, 0.75))); }
    } else if (kind === 'sweat') {
      F.push(P(drop(x + s * 0.62 * d, y + s * 0.16, s * 0.15, s * 0.28), K.lblue, 0.45), P(drop(x + s * 0.8 * d, y + s * 0.48, s * 0.1, s * 0.19), K.lblue, 0.4));
    } else if (kind === 'heat') {
      for (k = 0; k < 3; k++) { var hx = x + (k - 1) * s * 0.34; F.push(S([[hx, y - s * 0.12], [hx + s * 0.07, y - s * 0.25], [hx - s * 0.07, y - s * 0.38], [hx, y - s * 0.5]], st(K.orange, 0.7))); }
    } else if (kind === 'shiver') {
      [[x0 - s * 0.1, -1], [x1 + s * 0.1, 1]].forEach(function (q) { F.push(L(zig(q[0], my - s * 0.3, q[0], my + s * 0.3, s * 0.06, 6), st(K.blue, 0.6)), L(zig(q[0] + q[1] * s * 0.16, my - s * 0.2, q[0] + q[1] * s * 0.16, my + s * 0.2, s * 0.05, 4), st(K.blue, 0.6))); });
    } else if (kind === 'notes') {
      F = F.concat(note(x + s * 0.72 * d, y + s * 0.18, s * 0.32), note(x + s * 0.98 * d, y - s * 0.28, s * 0.25));
    } else if (kind === 'swing') {
      F.push(A(x0 - s * 0.02, my, s * 0.32, 145, 215, 0.7), A(x0 - s * 0.16, my, s * 0.4, 150, 210, 0.6), A(x1 + s * 0.02, my, s * 0.32, -35, 35, 0.7), A(x1 + s * 0.16, my, s * 0.4, -30, 30, 0.6));
    } else if (kind === 'speed') {
      var bx = d > 0 ? x0 : x1;
      [[0.32, 0.55], [0.5, 0.85], [0.68, 0.5]].forEach(function (q) { var yy = i.oy + i.H * q[0]; F.push(L([[bx - d * s * 0.08, yy], [bx - d * s * (0.08 + q[1]), yy]], 0.7)); });
      F.push(C(bx - d * s * 0.05, y1 - s * 0.1, s * 0.12, K.lgray, 0.4), C(bx - d * s * 0.3, y1 - s * 0.06, s * 0.08, K.lgray, 0.4));
    } else if (kind === 'wings') {
      var wy = i.oy + i.H * 0.42, ww = Math.min(i.W * 0.45, s * 1.1);
      B.push(wing(x0 + i.W * 0.28, wy, ww, -1), wing(x1 - i.W * 0.28, wy, ww, 1));
      F.push(L([[x0 + i.W * 0.3, y1 + s * 0.08], [x0 + i.W * 0.22, y1 + s * 0.3]], 0.6), L([[x1 - i.W * 0.3, y1 + s * 0.08], [x1 - i.W * 0.22, y1 + s * 0.3]], 0.6));
    } else if (kind === 'water') {
      var wt = i.oy + i.H * 0.7, q2 = wave(x0 - s * 0.35, x1 + s * 0.35, wt, s * 0.06, 3);
      F.push(P(q2.concat([[x1 + s * 0.35, y1 + s * 0.12], [x0 - s * 0.35, y1 + s * 0.12]]), K.sky, st(K.blue, 0.6)), S(wave(x0 - s * 0.1, x0 + (x1 - x0) * 0.4, wt + s * 0.2, s * 0.04, 2), st(K.white, 0.6)),
        P(drop(x0 - s * 0.2, wt - s * 0.25, s * 0.1, s * 0.18), K.lblue, 0.4), P(drop(x1 + s * 0.2, wt - s * 0.3, s * 0.1, s * 0.18), K.lblue, 0.4));
    } else if (kind === 'dizzy') {
      F.push(S(spiral(x, y - s * 0.12, s * 0.24, 2.2, 22), st(K.purple, 0.7)), sparkle(x - s * 0.55, y - s * 0.02, s * 0.12), sparkle(x + s * 0.55, y - s * 0.05, s * 0.12));
    } else if (kind === 'shout') {
      [-28, 0, 28].forEach(function (a) { var r0 = s * 0.22, r1 = s * 0.5, t = a * Math.PI / 180; F.push(L([[mo[0] + d * Math.cos(t) * r0, mo[1] + Math.sin(t) * r0], [mo[0] + d * Math.cos(t) * r1, mo[1] + Math.sin(t) * r1]], 0.8)); });
    } else if (kind === 'drool') {
      F.push(P(drop(mo[0] + s * 0.06 * d, mo[1] + s * 0.18, s * 0.1, s * 0.2), K.lblue, 0.4));
    } else if (kind === 'idea') {
      var lx = x + s * 0.1 * d, ly = y - s * 0.5;
      F.push(Rt(lx - s * 0.08, ly + s * 0.14, lx + s * 0.08, ly + s * 0.26, K.gray, 0.5), C(lx, ly, s * 0.2, K.lyellow, 0.6));
      for (k = 0; k < 5; k++) { var ra = (-180 + k * 45) * Math.PI / 180; F.push(L([[lx + Math.cos(ra) * s * 0.28, ly + Math.sin(ra) * s * 0.28], [lx + Math.cos(ra) * s * 0.4, ly + Math.sin(ra) * s * 0.4]], st(K.gold, 0.7))); }
    }
    return { b: B, f: F };
  }

  // ═════════ 場景（背景） ═════════
  var GROUND = { grass: 1, sea: 1, snow: 1, forest: 1 };
  var SCENEREP = { night: 'moon', rain: 'cloud', snow: 'snowman', sea: 'boat', grass: 'flower', forest: 'tree', sky: 'cloud', sun: 'sun', space: 'planet' };
  function scene(kind, B, R, have) {
    var s = [];
    function free(x, y, r) { return x + r < B[0] - 1 || x - r > B[2] + 1 || y + r < B[1] - 1 || y - r > B[3] + 1; }
    function corner(r) {
      var best = null;
      [[r + 4, r + 4], [96 - r, r + 4]].forEach(function (p) {
        var ok = free(p[0], p[1], r), d = Math.abs(p[0] - (B[0] + B[2]) / 2);
        if (!best || (ok && !best.ok) || (ok === best.ok && d > best.d)) best = { p: p, ok: ok, d: d };
      });
      return best.p;
    }
    function spots(n, y0, y1, r, fn) { for (var t = 0, k = 0; t < n * 10 && k < n; t++) { var x = rn(R, 2 + r, 98 - r), y = rn(R, y0, y1); if (free(x, y, r)) { s.push(fn(x, y)); k++; } } }
    function band(y, c, amp) { return P(wave(0, 100, y, amp || 1.2, 4).concat([[100, 75], [0, 75]]), c, 0.6); }
    var p;
    if (kind === 'night') {
      if (!have.moon) { p = corner(7); s.push(P(crescent(p[0], p[1], 6.5, 3.8, 50), K.lyellow, 0.6)); }
      spots(4, 3, 42, 2.6, function (x, y) { return P(rp(star(x, y, rn(R, 1.8, 2.6), 0.9, 5), 0.3), K.yellow, 0.45); });
      spots(4, 3, 50, 1, function (x, y) { return D(x, y, 0.55, K.gold); });
    } else if (kind === 'rain') {
      if (!have.cloud) { p = corner(9); s.push(P(cloud(p[0], p[1], 24, 13), K.lgray, 0.6)); }
      spots(12, 4, 72, 2, function (x, y) { return P(drop(x, y, 1.6, 3.4), K.lblue, 0.35); });
    } else if (kind === 'snow') {
      s.push(band(69, K.white, 1));
      spots(13, 3, 66, 1.4, function (x, y) { return C(x, y, rn(R, 0.7, 1.3), K.white, st(K.lblue, 0.4)); });
    } else if (kind === 'sea') {
      s.push(band(66, K.lblue, 1.4), S(wave(5, 40, 71, 0.8, 2), st(K.white, 0.8)), S(wave(56, 95, 70, 0.8, 2), st(K.white, 0.8)));
    } else if (kind === 'grass' || kind === 'forest') {
      s.push(band(67, K.lgreen, 0.8));
      for (var k = 0; k < 6; k++) { var gx = 6 + k * 17.6 + rn(R, -3, 3), gy = rn(R, 70.5, 73.5); s.push(L([[gx - 1.6, gy], [gx - 0.7, gy - 2.4], [gx, gy], [gx + 0.9, gy - 2.8], [gx + 1.7, gy]], st(K.dgreen, 0.6))); }
      if (kind === 'forest') [[7, 1], [93, -1]].forEach(function (q) { if (free(q[0], 50, 6)) s.push(Rt(q[0] - 1.5, 52, q[0] + 1.5, 68, K.brown), P(fluff(q[0], 44, 7, 11, 6, 0.12), K.dgreen)); });
      else spots(2, 69, 73, 1.5, function (x, y) { return C(x, y, 1.3, pk(R, [K.pink, K.yellow, K.white]), 0.4); });
    } else if (kind === 'sky') {
      if (!have.cloud) { p = corner(10); s.push(P(cloud(p[0], p[1], 22, 12), K.white, 0.6)); }
      spots(1, 6, 30, 10, function (x, y) { return P(cloud(x, y, 18, 10), K.white, 0.6); });
      spots(2, 5, 34, 3, function (x, y) { return S([[x - 3, y - 0.4], [x - 1.5, y - 1.7], [x, y], [x + 1.5, y - 1.7], [x + 3, y - 0.4]], 0.6); });
    } else if (kind === 'sun') {
      if (!have.sun) { p = corner(8); s.push(P(star(p[0], p[1], 8, 5.8, 10), K.orange, 0.5), C(p[0], p[1], 5, K.yellow, 0.5)); }
    } else if (kind === 'space') {
      if (!have.planet) { p = corner(9); s.push(C(p[0], p[1], 5, K.purple, 0.6), S(ell(p[0], p[1] + 0.5, 9, 2.6, -15, 195, 10), st(K.gold, 1))); }
      spots(6, 3, 72, 2, function (x, y) { return P(star(x, y, rn(R, 1.5, 2.3), 0.6, 4), K.yellow, 0.4); });
      spots(5, 3, 72, 1, function (x, y) { return D(x, y, 0.5, K.gold); });
    }
    return s;
  }

  // ═════════ 組圖 ═════════
  var HOLDS = { wear: 1, hold: 1, eat: 1 }, SPATIAL = { on: 1, in: 1, under: 1, above: 1, beside: 1, ride: 1, front: 1, stack: 1 };
  var MOODMARK = { sleep: 'zz', angry: 'vein', cry: 'tears', love: 'hearts' };
  // 只有關係詞（擁抱、打架、握手、追）：畫兩個人
  var PAIRREL = { love: 1, fight: 1, chase: 1, friend: 1 }, PAIRMOOD = { love: 'cute', fight: 'angry', friend: 'happy' };
  function mk(sp, o) { return { sp: sp, id: sp.id, o: copy(o || {}), scale: 1, tok: -1, marks: [] }; }
  function structure(an, cs, R) {
    cs.forEach(function (c, i) { c.n = i; c.kids = []; c.par = null; c.how = null; c.flip = c.sp.faces || c.sp.rf ? R() < 0.5 : false; });
    function attach(kid, par, how) {
      if (kid === par || kid.par) return false;
      for (var q = par; q; q = q.par) if (q === kid) return false;
      kid.par = par; kid.how = how; par.kids.push(kid); return true;
    }
    function holderOf(c) { while (c.par && HOLDS[c.how]) c = c.par; return c; }
    function rootOf(c) { while (c.par) c = c.par; return c; }
    var pairs = [];
    for (var i = 0; i + 1 < cs.length; i++) {
      var A = cs[i], B = cs[i + 1], r = A.virt ? { t: A.vrel, sub: A, obj: B } : (A.tok < 0 || B.tok < 0) ? { t: 'with', sub: A, obj: B } : relOf(an, A, B);
      if (r.t === 'with' && B.o.by && !r.mutual && A.sp.live) r = { t: B.o.by, sub: A, obj: B };
      r = settle(r);
      if (r.holder) { if (!attach(r.item, r.holder, r.t)) pairs.push({ t: 'with', a: A, b: B }); }
      else if (r.fig) { if (!attach(holderOf(r.fig), r.base, r.t)) pairs.push({ t: 'with', a: A, b: B }); }
      else if (r.t === 'dream') { if (!attach(r.b, r.a, 'dream')) pairs.push({ t: 'with', a: A, b: B }); }
      else pairs.push({ t: r.t, a: r.a || A, b: r.b || B });
    }
    // 「狗和貓在沙發上」：並列的也一起放上去
    pairs.forEach(function (p) { if (p.t === 'with' && !p.a.par && p.b.par && SPATIAL[p.b.how] && attach(p.a, p.b.par, p.b.how)) p.done = 1; });
    var roots = cs.filter(function (c) { return !c.par; });
    pairs = pairs.filter(function (p) { return !p.done; }).map(function (p) { return { t: p.t, ra: rootOf(p.a), rb: rootOf(p.b) }; }).filter(function (p) { return p.ra !== p.rb; });
    pairs.forEach(function (p) {
      var l = roots.indexOf(p.ra) < roots.indexOf(p.rb) ? p.ra : p.rb, rr = l === p.ra ? p.rb : p.ra;
      turn(l, 'right'); turn(rr, p.t === 'chase' ? 'right' : 'left');
    });
    return { roots: roots, pairs: pairs };
  }
  function catRep(cat, R) {
    cat = String(cat || '').toLowerCase(); cat = CATALIAS[cat] || cat;
    var list = (CATREP[cat] || []).filter(function (id) { return BY[id]; });
    return list.length ? BY[pk(R, list)] : null;
  }
  // 整組縮放、移動（不超出畫布）
  function fitAll(list, x0, y0, x1, y1) {
    var b = bounds(list);
    if (!list.length || (b[0] >= x0 && b[1] >= y0 && b[2] <= x1 && b[3] <= y1)) return list;
    var k = Math.min(1, (x1 - x0) / Math.max(1, b[2] - b[0]), (y1 - y0) / Math.max(1, b[3] - b[1]));
    var w = (b[2] - b[0]) * k, h = (b[3] - b[1]) * k, ox = clamp((b[0] + b[2]) / 2 - w / 2, x0, x1 - w), oy = clamp((b[1] + b[3]) / 2 - h / 2, y0, y1 - h);
    return list.map(function (s) { return tf(s, k, ox - b[0] * k, oy - b[1] * k, 0, 1); });
  }

  /** 題目 → 圖形稿 */
  function compose(prompt, opts) {
    opts = opts || {};
    var seed = opts.seed == null ? hash(norm(prompt)) : typeof opts.seed === 'number' ? opts.seed : hash(String(opts.seed));
    var R = typeof opts.rng === 'function' ? opts.rng : rng(seed);
    var an = analyze(prompt), cs = an.comps.slice(), match = an.part ? 'part' : 'full', acts = an.acts, scenes = an.scenes;
    if (!cs.length && !acts.length && !scenes.length && BY.person) {
      var rel0 = null;
      an.toks.forEach(function (k) { if (!rel0 && k.e.k === 'r' && PAIRREL[k.e.rel]) rel0 = k.e.rel; });
      if (rel0) { var pa = mk(BY.person, {}), pb = mk(BY.person, { hair: pk(R, ['long', 'twin', 'bun', 'spiky']) }); pa.virt = 1; pa.vrel = rel0; cs.push(pa, pb); }
    }
    if (!cs.length && (acts.length || scenes.length)) {
      var rid = acts.length ? ACTS[acts[0].v].subj : SCENEREP[scenes[0]];
      if (rid && BY[rid]) cs.push(mk(BY[rid], rid === 'cloud' && scenes[0] === 'rain' ? { color: K.lgray } : {}));
    }
    if (!cs.length) {
      var sp = catRep(opts.cat, R);
      cs.push(mk(sp || BY.mystery, {}));
      match = sp ? 'cat' : 'none'; acts = []; scenes = [];
    }
    cs.forEach(function (c) { c.marks = c.marks || []; });
    // 動詞開頭（吃蛋糕、開車、撐傘）：補一個人來做
    if (cs.length < 4 && BY.person && !cs[0].sp.live && match !== 'cat' && match !== 'none') {
      var pre = cs[0].tok >= 0 ? relWords(an.toks, 0, cs[0].tok) : {}, vr = pre.rel || cs[0].o.by;
      var nextLive = cs[1] && cs[1].sp.live && cs[1].tok >= 0 && relWords(an.toks, cs[0].tok + 1, cs[1].tok).de;
      if (vr && vr !== 'with' && vr !== 'love' && !nextLive) { var p0 = mk(BY.person, {}); p0.virt = 1; p0.vrel = vr; cs.unshift(p0); if (cs.length > 4) cs.pop(); }
    }
    var st0 = structure(an, cs, R), roots = st0.roots, pairs = st0.pairs;
    pairs.forEach(function (p) { var m = PAIRMOOD[p.t]; if (m) [p.ra, p.rb].forEach(function (c) { if (c.sp.live && !c.o.mood) c.o.mood = m; }); });
    var main = null;
    roots.forEach(function (c) { if (!main && (c.sp.live || c.sp.person)) main = c; });
    main = main || roots[0];
    acts.forEach(function (a) {
      var c = a.c && cs.indexOf(a.c) >= 0 ? holderOfC(a.c) : main, A = ACTS[a.v];
      if (A.mood) { if (c.sp.live) c.o.mood = A.mood; else if (c.sp.eyes) c.fmood = A.mood; }
      if (A.pose && c.sp.handUp) c.o.pose = A.pose;
      (A.marks || []).forEach(function (m) { if (m === 'wings' && (c.sp.sky || c.sp.wing)) return; if (c.marks.indexOf(m) < 0) c.marks.push(m); });
    });
    cs.forEach(function (c) { var m = MOODMARK[c.o.mood]; if (m && c.marks.indexOf(m) < 0) c.marks.push(m); });
    pairs.forEach(function (p) { if (p.t === 'chase') { [p.ra, p.rb].forEach(function (c) { if (c.marks.indexOf('speed') < 0) c.marks.push('speed'); }); } });
    // 排版、畫
    var ground = scenes.some(function (s) { return GROUND[s]; }), PL = arrange(roots, pairs);
    var body = render(PL, R, ground ? { x: 8, y: 5, w: 84, h: 63 } : { x: 8, y: 5, w: 84, h: 65 }, ground), backs = [], fronts = [];
    cs.forEach(function (c) {
      if (!c.pl || !c.pl.info) return;
      if (c.fmood && c.sp.eyes) { var e = anchor(c.pl.info, c.sp.eyes); fronts = fronts.concat(face(e[0], e[1], Math.max(1, e[2] / 4), c.fmood, { blush: 1 })); }
      c.marks.forEach(function (m) { var r = mark(m, c.pl, R); backs = backs.concat(r.b); fronts = fronts.concat(r.f); });
    });
    pairs.forEach(function (p) {
      if (!p.ra.pl || !p.rb.pl || (p.t !== 'love' && p.t !== 'fight' && p.t !== 'friend')) return;
      var a = p.ra.pl.info, b = p.rb.pl.info, ha = p.ra.sp.head ? anchor(a, p.ra.sp.head) : [a.ox + a.W / 2, a.oy, a.W * 0.4], hb2 = p.rb.sp.head ? anchor(b, p.rb.sp.head) : [b.ox + b.W / 2, b.oy, b.W * 0.4];
      var mx = (ha[0] + hb2[0]) / 2, my = Math.min(ha[1], hb2[1]) - 1, sz = clamp((ha[2] + hb2[2]) * 0.22, 4, 12);
      if (p.t === 'love') fronts.push(P_(heart(mx, my - sz * 0.2, sz), K.red, 0.6), P_(heart(mx + sz * 0.7, my - sz * 0.9, sz * 0.5), K.pink, 0.5));
      else if (p.t === 'friend') fronts.push(P_(rp(star(mx, my - sz * 0.1, sz * 0.5, sz * 0.18, 4), 0.3), K.yellow, 0.5), P_(rp(star(mx + sz * 0.6, my - sz * 0.8, sz * 0.3, sz * 0.11, 4), 0.2), K.yellow, 0.4));
      else fronts.push(P_(star(mx, my + sz * 0.6, sz * 0.7, sz * 0.32, 8), K.yellow, 0.7), P_(star(mx, my + sz * 0.6, sz * 0.35, sz * 0.16, 8), K.orange, NO));
    });
    var all = fitAll(backs.concat(body, fronts), 1.5, 1.5, 98.5, 73.5);
    var have = {};
    cs.forEach(function (c) { have[c.id] = 1; });
    var bg = [];
    scenes.forEach(function (s) { bg = bg.concat(scene(s, bounds(all), R, have)); });
    if (all.length > 90) all = all.slice(all.length - 90);
    bg = bg.slice(0, Math.max(0, 90 - all.length));
    var used = [];
    cs.forEach(function (c) { if (used.indexOf(c.id) < 0) used.push(c.id); });
    return { shapes: clean(bg.concat(all)), used: used, match: match };
  }
  function holderOfC(c) { while (c.par && HOLDS[c.how]) c = c.par; return c; }
  function P_(pts, f, o) { return P(pts, f, o); }
  function find(prompt) { var out = []; analyze(prompt).comps.forEach(function (c) { if (out.indexOf(c.id) < 0) out.push(c.id); }); return out; }

  // ═════════ 對外 ═════════
  var COMPONENTS = SPECS.map(function (sp) {
    return {
      id: sp.id, zh: sp.zh, kw: sp.kw.slice(), cat: sp.cat, w: sp.w, h: sp.h,
      draw: function (box, R, o) {
        box = box || { x: 0, y: 0, w: 100, h: 75 };
        var bx = { x: +box.x || 0, y: +box.y || 0, w: Math.max(1, +box.w || 100), h: Math.max(1, +box.h || 75) };
        // 畫超出自己框框一點點的部件，整個縮回 box 裡
        return clean(fitAll(place(sp, bx, typeof R === 'function' ? R : rng(hash(sp.id)), copy(o || {})), bx.x, bx.y, bx.x + bx.w, bx.y + bx.h));
      }
    };
  });
  var API = { COMPONENTS: COMPONENTS, compose: compose, find: find, count: function () { return COMPONENTS.length; }, CATS: Object.keys(CATREP), _analyze: analyze, _norm: norm, _index: index, _spec: BY };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.DPDoodle = API;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);

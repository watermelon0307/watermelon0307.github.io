/* 心象美術館 — 24 項情緒的原創符號（IGGlyph）
 * 依 PART 03 每一項的「藝術形態」畫成同一套筆觸的小符號：0.9 的細線、圓頭、淡墨填色、一個白色光點。
 * 每個符號都是數值 v（0–1）的函式：花瓣張開、玻璃垂落、晶柱長高……數值變了就跟著變形（由 gallery-ui.js 補間）。
 * 座標：中心 (0,0)，符號畫在半徑 13 以內；外圈的刻度弧（儀表）在半徑 21 左右，由 dial() 另外畫。
 *
 *   IGGlyph.shape(i, v)  → { s: 線條 path, f: 填色 path, fo: 填色濃度, dots: [[x,y,r,不透明度]], hi: [x,y] 光點 }
 *   IGGlyph.svg(i, v, c, o) → 完整的 <svg> 字串（o.dial：外圈刻度；o.size：像素）
 *   IGGlyph.paint(svgEl, i, v, c) → 就地更新既有的 <svg>（不重建節點，給補間動畫用）
 */
(function () {
  'use strict';
  var PI = Math.PI, TAU = PI * 2;
  function f2(n) { return (Math.round(n * 100) / 100).toString(); }
  function P(x, y) { return f2(x) + ' ' + f2(y); }
  function pol(r, a) { return [Math.cos(a) * r, Math.sin(a) * r]; }
  function cl(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = cl(t, 0, 1); return t * t * (3 - 2 * t); }
  // 平滑閉合曲線（Catmull-Rom → 三次貝茲）
  function smoothClosed(pts) {
    var n = pts.length, d = 'M' + P(pts[0][0], pts[0][1]);
    for (var i = 0; i < n; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      d += 'C' + P(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6) + ' ' + P(p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6) + ' ' + P(p2[0], p2[1]);
    }
    return d + 'Z';
  }
  function smoothOpen(pts) {
    var n = pts.length, d = 'M' + P(pts[0][0], pts[0][1]);
    for (var i = 0; i < n - 1; i++) {
      var p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
      d += 'C' + P(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6) + ' ' + P(p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6) + ' ' + P(p2[0], p2[1]);
    }
    return d;
  }
  function circ(cx, cy, r) { return 'M' + P(cx - r, cy) + 'a' + f2(r) + ' ' + f2(r) + ' 0 1 0 ' + f2(2 * r) + ' 0a' + f2(r) + ' ' + f2(r) + ' 0 1 0 ' + f2(-2 * r) + ' 0Z'; }
  function arc(cx, cy, r, a0, a1) {
    var s = pol(r, a0), e = pol(r, a1), large = Math.abs(a1 - a0) > PI ? 1 : 0;
    if (Math.abs(a1 - a0) >= TAU - 1e-3) return circ(cx, cy, r);
    return 'M' + P(cx + s[0], cy + s[1]) + 'A' + f2(r) + ' ' + f2(r) + ' 0 ' + large + ' 1 ' + P(cx + e[0], cy + e[1]);
  }
  function poly(pts, close) { return pts.map(function (p, k) { return (k ? 'L' : 'M') + P(p[0], p[1]); }).join('') + (close ? 'Z' : ''); }
  function diamond(x, y, r) { return poly([[x, y - r], [x + r * 0.7, y], [x, y + r], [x - r * 0.7, y]], true); }
  // 固定的偽亂數（每個符號都一樣，不會每次重畫就跳動）
  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  var G = [
    // 0 喜悅：向外綻放的暖金色光學花瓣——數值越高，花瓣越長、張得越開
    function (v) {
      var s = '', n = 6, spread = 0.22 + 0.78 * ease(v * 1.1), L = 4.5 + 8 * v, w = 1.1 + 2.5 * v, r0 = 1.4;
      for (var k = 0; k < n; k++) {
        var a = -PI / 2 + (k - (n - 1) / 2) * (TAU / n) * spread, b = pol(r0, a), t = pol(r0 + L, a), m = pol(r0 + L * 0.5, a), px = -Math.sin(a) * w, py = Math.cos(a) * w;
        s += 'M' + P(b[0], b[1]) + 'Q' + P(m[0] + px, m[1] + py) + ' ' + P(t[0], t[1]) + 'Q' + P(m[0] - px, m[1] - py) + ' ' + P(b[0], b[1]) + 'Z';
      }
      return { s: s, f: s, fo: 0.12 + 0.3 * v, dots: [[0, 0, 1.3, 0.9]], hi: [0, 0] };
    },
    // 1 悲傷：藍紫色垂落玻璃——玻璃條越垂越長
    function (v) {
      var s = 'M-12 -11.5H12', f = '', xs = [-7.5, -2.5, 2.5, 7.5], k = [0.72, 1, 0.84, 0.58], w = 1.2 + 0.7 * v;
      xs.forEach(function (x, j) { var L = (3.5 + 18.5 * v) * k[j], p = poly([[x - w, -11.5], [x + w, -11.5], [x + w * 0.45, -11.5 + L * 0.8], [x, -11.5 + L], [x - w * 0.45, -11.5 + L * 0.8]], true); s += p; f += p; });
      var hx = 2.5, hy = -11.5 + (3.5 + 18.5 * v) * 1;
      return { s: s, f: f, fo: 0.1 + 0.3 * v, dots: [], hi: [hx, hy] };
    },
    // 2 憤怒：深紅銳利切面——尖角越長越銳利
    function (v) {
      var n = 7, pts = [], R = rng(7), f = '';
      for (var k = 0; k < n * 2; k++) {
        var a = -PI / 2 + k * PI / n + (R() - 0.5) * 0.22, out = k % 2 === 0, r = out ? (5 + 8 * v) * (0.72 + R() * 0.38) : 2.6 + 0.8 * v;
        pts.push(pol(r, a));
      }
      var s = poly(pts, true); f = s;
      for (var j = 0; j < n * 2; j += 2) s += 'M0 0L' + P(pts[j][0] * 0.55, pts[j][1] * 0.55);
      return { s: s, f: f, fo: 0.14 + 0.32 * v, dots: [], hi: pts[0] };
    },
    // 3 驚訝：瞬間展開的光學稜鏡——一顆切面寶石裂成六片，向外彈開（越驚訝，彈得越遠）
    function (v) {
      var n = 6, gap = 0.7 + 4.6 * ease(v), s = '', rot = -PI / 2 + 0.2;
      for (var k = 0; k < n; k++) {
        var a0 = rot + k * TAU / n + 0.05, a1 = rot + (k + 1) * TAU / n - 0.05, mid = (a0 + a1) / 2, R = 6.6 + 2.4 * ((k * 5) % 3) / 2 + 1.2 * v, o = pol(gap * (0.7 + 0.3 * ((k * 7) % 4) / 3), mid), p0 = pol(R, a0), p1 = pol(R, a1);
        s += poly([o, [o[0] + p0[0], o[1] + p0[1]], [o[0] + p1[0], o[1] + p1[1]]], true);
      }
      return { s: s, f: s, fo: 0.12 + 0.3 * v, dots: [[0, 0, 0.8 + 1.1 * v, 0.95]], hi: [0, 0] };
    },
    // 4 平靜：舒展的半透明絲帶——越平靜，絲帶越長、波紋越緩
    function (v) {
      var s = '', f = '', L = 6 + 7 * v, A = 2.6 - 1.7 * v;
      [-5.2, 0, 5.2].forEach(function (y0, j) {
        var pts = [], pts2 = [];
        for (var k = 0; k <= 10; k++) { var x = -L + 2 * L * k / 10, y = y0 + Math.sin(k / 10 * TAU * 1.1 + j * 1.3) * A * (j === 1 ? 1 : 0.7); pts.push([x, y]); pts2.push([x, y + (j === 1 ? 1.4 : 0)]); }
        s += smoothOpen(pts);
        if (j === 1) { f = smoothOpen(pts) + 'L' + smoothOpen(pts2.slice().reverse()).slice(1) + 'Z'; }
      });
      return { s: s, f: f, fo: 0.12 + 0.3 * v, dots: [], hi: [L, 0] };
    },
    // 5 分享意願：向外飄散的透明碎片——碎片飄得越遠
    function (v) {
      var R = rng(5), s = circ(0, 0, 2.2), f = s, dots = [];
      for (var k = 0; k < 7; k++) {
        var a = k / 7 * TAU + R() * 0.5, d = 4.2 + (3 + 6 * v) * (0.55 + R() * 0.45), sz = 1 + 0.7 * v + R() * 0.4, c = pol(d, a), rot = a + 0.6;
        var q = [[0, -sz], [sz * 0.6, 0], [0, sz], [-sz * 0.6, 0]].map(function (p) { return [c[0] + p[0] * Math.cos(rot) - p[1] * Math.sin(rot), c[1] + p[0] * Math.sin(rot) + p[1] * Math.cos(rot)]; });
        s += poly(q, true); f += poly(q, true);
      }
      dots.push([0, 0, 0.9, 0.9]);
      return { s: s, f: f, fo: 0.12 + 0.28 * v, dots: dots, hi: [0, 0] };
    },
    // 6 交流意願：相互交錯的光波——振幅越大，交會越多
    function (v) {
      var A = 1.6 + 6 * v, a = [], b = [], dots = [];
      for (var k = 0; k <= 24; k++) { var x = -13 + 26 * k / 24, t = k / 24 * TAU * 1; a.push([x, Math.sin(t) * A]); b.push([x, -Math.sin(t) * A * 0.86]); }
      [-13, 0, 13].forEach(function (x) { dots.push([x * 0.99, 0, 0.8 + 0.5 * v, 0.85]); });
      return { s: smoothOpen(a) + smoothOpen(b), f: '', fo: 0, dots: dots, hi: [0, 0] };
    },
    // 7 信任：相互嵌合的雙重結構——兩塊燕尾榫從分開慢慢嵌合，縫越來越細
    function (v) {
      var g = 0.9 + 6.6 * (1 - ease(v)), A = [[-9, -8], [-2, -8], [-2, -3], [1, -4.4], [1, 4.4], [-2, 3], [-2, 8], [-9, 8]], B = [[9, -8], [-2, -8], [-2, -3], [1, -4.4], [1, 4.4], [-2, 3], [-2, 8], [9, 8]];
      var l = poly(A.map(function (p) { return [p[0] - g / 2, p[1]]; }), true), r = poly(B.map(function (p) { return [p[0] + g / 2, p[1]]; }), true);
      return { s: l + r, f: l + r, fo: 0.1 + 0.28 * v, dots: [], hi: [1.3, 0] };
    },
    // 8 熟悉度：層層沉積的年輪紋理——年輪一圈一圈長出來
    function (v) {
      var s = '', dots = [], op = [];
      for (var k = 0; k < 6; k++) {
        var o = cl(v * 6 - k + 0.6, 0, 1); if (o <= 0) continue;
        var R = 2.4 + k * 2.05, pts = [];
        for (var j = 0; j < 14; j++) { var a = j / 14 * TAU, rr = R * (1 + 0.06 * Math.sin(a * 3 + k * 1.7) + 0.03 * Math.sin(a * 5 + k)); pts.push(pol(rr, a)); }
        s += smoothClosed(pts); op.push(o);
      }
      dots.push([0.6, -0.4, 1, 0.9]);
      return { s: s || circ(0, 0, 2.4), f: circ(0.6, -0.4, 2.2), fo: 0.25, dots: dots, hi: [0.6, -0.4] };
    },
    // 9 安全感：圓潤的半透明包覆層——兩層蛋形外殼把核心包起來，越安全，殼口越小
    function (v) {
      function egg(rx, ry, t0, t1, rot, dy) {
        var pts = [], n = 18;
        for (var k = 0; k <= n; k++) { var t = t0 + (t1 - t0) * k / n, x = rx * Math.sin(t) * (1 + 0.1 * Math.cos(t)), y = -ry * Math.cos(t) + dy; pts.push([x * Math.cos(rot) - y * Math.sin(rot), x * Math.sin(rot) + y * Math.cos(rot)]); }
        return pts;
      }
      var g1 = 0.1 + 1.0 * (1 - ease(v)), g2 = 0.12 + 0.9 * (1 - ease(v * 0.9));
      var s = smoothOpen(egg(6.4, 7.8, g1, TAU - g1, 0, 0.6)) + smoothOpen(egg(10.2, 10.6, g2, TAU - g2, 0.42, -0.2));
      var f = smoothClosed(egg(6.4, 7.8, 0, TAU - TAU / 18, 0, 0.6).slice(0, 18));
      return { s: s, f: f, fo: 0.1 + 0.22 * v, dots: [[0, 1, 1.4 + 0.5 * v, 0.9]], hi: [0, 1] };
    },
    // 10 自信：向上生長的立體晶柱——一叢切面水晶從同一個根部向上長高、向兩側展開
    function (v) {
      var cfg = [[-0.5, 0.66, 3.6], [0, 1, 4.2], [0.46, 0.8, 3.4], [-0.9, 0.42, 2.8]], s = '', f = '', top = 0;
      cfg.forEach(function (c, j) {
        var ang = c[0] * (0.4 + 0.6 * v), len = (5 + 16 * v) * c[1], w = c[2], ax = [Math.sin(ang), -Math.cos(ang)], pp = [Math.cos(ang), Math.sin(ang)], b = [(j - 1.2) * 1.4, 11.5];
        var q = function (a, p) { return [b[0] + ax[0] * a + pp[0] * p, b[1] + ax[1] * a + pp[1] * p]; };
        var poly1 = poly([q(0, -w / 2), q(len - 3.2, -w / 2), q(len, 0), q(len - 3.2, w / 2), q(0, w / 2)], true);
        s += poly1 + 'M' + P(q(len, 0)[0], q(len, 0)[1]) + 'L' + P(q(len - 3.2, -w / 2)[0], q(len - 3.2, -w / 2)[1]) + 'M' + P(q(len, 0)[0], q(len, 0)[1]) + 'L' + P(q(0, w * 0.1)[0], q(0, w * 0.1)[1]);
        f += poly1; if (len > top) { top = len; }
      });
      return { s: s, f: f, fo: 0.1 + 0.26 * v, dots: [], hi: [0, 11.5 - (5 + 16 * v)] };
    },
    // 11 焦慮：交疊而不規則的細緻曲面——越焦慮，輪廓越不規則
    function (v) {
      var s = '', a = 0.3 + 3.2 * v;
      [[-1.8, -1, 0], [1.8, 0.6, 2.1], [0, 1.6, 4.2]].forEach(function (c, j) {
        var pts = [];
        for (var k = 0; k < 16; k++) { var t = k / 16 * TAU, r = 7.4 + a * (Math.sin(t * 3 + c[2]) * 0.6 + Math.sin(t * 7 + c[2] * 2.3) * 0.4); pts.push([c[0] + Math.cos(t) * r * (1 - j * 0.08), c[1] + Math.sin(t) * r * (0.9 + j * 0.05)]); }
        s += smoothClosed(pts);
      });
      return { s: s, f: '', fo: 0, dots: [], hi: [-1.8, -8.4] };
    },
    // 12 壓力：相互壓縮的金屬薄片——薄片被越壓越近，越壓越彎
    function (v) {
      var n = 4, H = 20 - 11 * v, A = 0.3 + 3.4 * ease(v), s = '', f = '';
      for (var j = 0; j < n; j++) {
        var y0 = -H / 2 + H * j / (n - 1), top = [], bot = [], th = 0.95;
        for (var k = 0; k <= 8; k++) { var x = -11 + 22 * k / 8, y = y0 + A * Math.sin(k / 8 * PI * 1.25 + j * 1.35) * (j % 2 ? 1 : -1); top.push([x, y - th]); bot.push([x, y + th]); }
        var d = smoothOpen(top) + 'L' + smoothOpen(bot.slice().reverse()).slice(1) + 'Z'; s += d; f += d;
      }
      return { s: s, f: f, fo: 0.08 + 0.26 * v, dots: [], hi: [11, -H / 2] };
    },
    // 13 好奇：分岔與延伸的探索性光帶——一節一節長出去
    function (v) {
      var g = 0.14 + 0.86 * v, s = '', dots = [];
      var seg = [[[-10, 12], [-3, 2], 0, 0.26], [[-3, 2], [-9, -5], 0.2, 0.5], [[-3, 2], [4, -3], 0.24, 0.56], [[4, -3], [2.5, -11.5], 0.5, 0.84], [[4, -3], [11.5, -6], 0.56, 0.9], [[-9, -5], [-6.5, -12], 0.62, 1]];
      seg.forEach(function (q) { var t = cl((g - q[2]) / (q[3] - q[2]), 0, 1); if (t <= 0) return; var x = lerp(q[0][0], q[1][0], t), y = lerp(q[0][1], q[1][1], t), mx = (q[0][0] + x) / 2 + (y - q[0][1]) * 0.12, my = (q[0][1] + y) / 2 - (x - q[0][0]) * 0.12; s += 'M' + P(q[0][0], q[0][1]) + 'Q' + P(mx, my) + ' ' + P(x, y); if (t >= 1 && q[3] > 0.6) dots.push([x, y, 1.05, 0.9]); });
      return { s: s, f: '', fo: 0, dots: dots, hi: dots.length ? [dots[0][0], dots[0][1]] : [-3, 2] };
    },
    // 14 反思：向內迴旋的鏡面結構——迴旋的圈數變多，另一半是鏡像
    function (v) {
      var turns = 0.55 + 1.7 * v, s = '', m = [];
      var pts = [];
      for (var k = 0; k <= 40; k++) { var t = k / 40, a = t * turns * TAU, r = 12.4 * (1 - t * 0.86); pts.push([Math.cos(a) * r, Math.sin(a) * r]); m.push([-Math.cos(a) * r, -Math.sin(a) * r]); }
      s = smoothOpen(pts);
      return { s: s, s2: smoothOpen(m), f: '', fo: 0, dots: [[0, 0, 1, 0.9]], hi: pts[pts.length - 1] };
    },
    // 15 專注：聚集於中心的光學環體——光線向中心收攏，越專注，收得越緊、中心越亮
    function (v) {
      var s = '', ri = 8.6 - 5.6 * ease(v), ro = 13;
      for (var k = 0; k < 12; k++) {
        var a = -PI / 2 + k * TAU / 12, inner = ri + (k % 2 ? 2.6 : 0), p0 = pol(ro - (k % 2 ? 1.8 : 0), a), p1 = pol(inner, a);
        s += 'M' + P(p0[0], p0[1]) + 'L' + P(p1[0], p1[1]);
      }
      var ring = arc(0, 0, ri - 1.6, -PI * 0.82, PI * 0.12) + arc(0, 0, ri - 1.6, PI * 0.28, PI * 1.1);
      return { s: s + ring, f: circ(0, 0, Math.max(1.2, ri - 2.2)), fo: 0.1 + 0.28 * v, dots: [[0, 0, 0.9 + 1.7 * v, 0.95]], hi: [0, 0] };
    },
    // 16 創作靈感：不規則生成的虹彩碎晶——碎晶一片片出現（顏色在 paint 裡做虹彩偏移）
    function (v) {
      var R = rng(16), shards = [];
      for (var k = 0; k < 8; k++) {
        var o = cl(v * 8.5 - k + 1, 0, 1), c = pol(2 + R() * 10, R() * TAU), sz = 2 + 1.6 * v + R(), rot = R() * TAU;
        if (o <= 0) { R(); continue; }
        var tri = [0, 1, 2].map(function (j) { var a = rot + j * TAU / 3 + (j === 1 ? 0.4 : 0); return [c[0] + Math.cos(a) * sz, c[1] + Math.sin(a) * sz * 0.8]; });
        shards.push({ d: poly(tri, true), o: o, h: k });
      }
      return { shards: shards, s: '', f: '', fo: 0, dots: [], hi: shards.length ? [0, 0] : [0, 0] };
    },
    // 17 疲倦：逐漸沉降的霧面柔軟形體——越疲倦，沉得越低、越扁
    function (v) {
      var cy = -3 + 9.5 * v, rx = 6 + 3.4 * v, ry = 6 - 3.2 * v, pts = [];
      for (var k = 0; k < 16; k++) { var a = k / 16 * TAU, sag = Math.sin(a) > 0 ? 1 + 0.12 * v : 1; pts.push([Math.cos(a) * rx, cy + Math.sin(a) * ry * sag]); }
      var body = smoothClosed(pts);
      return { s: body + 'M-12.5 12.4H12.5', ghost: v > 0.1 ? circ(0, -3, 6) : '', f: body, fo: 0.14 + 0.26 * v, dots: [], hi: [-rx * 0.4, cy - ry * 0.55] };
    },
    // 18 活力：持續躍動的暖色液滴——液滴跳得越高
    function (v) {
      var s = 'M-12.5 11H12.5', f = '', xs = [-7, 0, 7], k = [0.62, 1, 0.48], dots = [];
      xs.forEach(function (x, j) {
        var h = (2 + 15 * v) * k[j], cy = 11 - 3.2 - h, r = 2.1;
        var d = 'M' + P(x, cy - r * 1.9) + 'C' + P(x + r * 0.4, cy - r * 1.1) + ' ' + P(x + r, cy - r * 0.4) + ' ' + P(x + r, cy + r * 0.25) + 'A' + r + ' ' + r + ' 0 0 1 ' + P(x - r, cy + r * 0.25) + 'C' + P(x - r, cy - r * 0.4) + ' ' + P(x - r * 0.4, cy - r * 1.1) + ' ' + P(x, cy - r * 1.9) + 'Z';
        s += d; f += d; s += 'M' + P(x - 1.6, 13) + 'L' + P(x - 2.6, 13.8) + 'M' + P(x + 1.6, 13) + 'L' + P(x + 2.6, 13.8);
      });
      return { s: s, f: f, fo: 0.18 + 0.3 * v, dots: dots, hi: [0, 11 - 3.2 - (2 + 15 * v) - 2] };
    },
    // 19 睡意：邊界柔化的半透明霧層——霧一層層加厚
    function (v) {
      var layers = [];
      [-7.5, -2.5, 2.5, 7.5].forEach(function (y, k) {
        var o = cl(v * 4.2 - k + 0.8, 0.12, 1), L = 6 + 6 * cl(v * 1.4 - k * 0.12, 0, 1) - k % 2 * 1.5;
        layers.push({ d: 'M' + P(-L, y) + 'L' + P(L, y), o: o, L: L, y: y });
      });
      return { mist: layers, s: '', f: '', fo: 0, dots: [], hi: [layers[0].L, -7.5] };
    },
    // 20 滿足感：飽滿圓潤的珍珠曲面——珍珠越來越飽滿
    function (v) {
      var r = 4.6 + 7.2 * v, s = circ(0, 0, r), f = s;
      s += arc(0, 0, r * 0.72, PI * 1.05, PI * 1.55);
      return { s: s, f: f, fo: 0.08 + 0.14 * v, inner: circ(-r * 0.18, -r * 0.2, r * 0.62), dots: [[-r * 0.38, -r * 0.42, 0.8 + 0.6 * v, 0.95]], hi: [-r * 0.38, -r * 0.42] };
    },
    // 21 愉悅度：整體色溫——像月相，亮面隨數值變滿，顏色由冷轉暖
    function (v) {
      var r = 10, rx = Math.abs(Math.cos(PI * v)) * r, sweep = v < 0.5 ? 0 : 1;
      var lit = 'M0 ' + -r + 'A' + r + ' ' + r + ' 0 0 1 0 ' + r + 'A' + f2(rx) + ' ' + r + ' 0 0 ' + sweep + ' 0 ' + -r + 'Z';
      return { s: circ(0, 0, r) + 'M0 ' + -r + 'A' + f2(Math.max(0.2, rx)) + ' ' + r + ' 0 0 ' + sweep + ' 0 ' + r, f: lit, fo: 0.3, warm: v, dots: [], hi: [r * 0.5, -r * 0.6] };
    },
    // 22 喚醒度：動畫速度與粒子活動——三條軌道上的光點拖著尾跡，越亢奮，尾跡越長、粒子越多
    function (v) {
      var R = rng(22), s = '', dots = [], radii = [4.4, 8.2, 11.9];
      radii.forEach(function (r, j) {
        var head = -PI / 2 + j * 2.2 + 0.4, len = (0.28 + 1.75 * v * (0.72 + 0.14 * j)) * (j % 2 ? 1 : 1.1);
        s += arc(0, 0, r, head - len, head); var h = pol(r, head); dots.push([h[0], h[1], 1 + 0.35 * j * 0.3, 0.95]);
      });
      var nP = 1 + Math.round(6 * v);
      for (var k = 0; k < nP; k++) { var q = pol(2.5 + R() * 10, R() * TAU); dots.push([q[0], q[1], 0.45 + R() * 0.35, 0.55]); }
      return { s: s, f: '', fo: 0, dots: dots, hi: [dots[0][0], dots[0][1]] };
    },
    // 23 穩定度：對稱性——左右兩半，越穩定越對稱，不穩定時右半邊歪斜、抖動
    function (v) {
      var R = rng(23), u = 1 - ease(v), L = [], Rt = [], ys = [-12, -8, -4, 0, 4, 8, 12];
      ys.forEach(function (y, k) { var w = 3.2 + 4.2 * Math.sin((k + 0.6) / 6.2 * PI) + 1.0 * Math.sin(k * 1.7); L.push([-w, y]); Rt.push([w + (R() - 0.5) * 6.4 * u + 2.2 * u * Math.sin(k * 1.3), y + (R() - 0.5) * 2.2 * u]); });
      var body = smoothClosed(L.concat(Rt.slice().reverse()));
      return { s: body + 'M0 -12.6L0 12.6', ghost: '', f: body, fo: 0.1 + 0.26 * v, dots: [[0, 0, 1, 0.9]], hi: [0, -12] };
    }
  ];

  // 顏色：在深色展館把太深的代表色提亮，在淺色背景壓暗（維持可讀，不改色相）
  function hex(c) { c = c.replace('#', ''); if (c.length === 3) c = c.split('').map(function (x) { return x + x; }).join(''); return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)]; }
  function toHex(a) { return '#' + a.map(function (x) { x = Math.round(cl(x, 0, 255)); return (x < 16 ? '0' : '') + x.toString(16); }).join(''); }
  function mix(a, b, t) { var A = hex(a), B = hex(b); return toHex([lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]); }
  function lum(c) { var a = hex(c).map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }
  function legible(c, light) {
    if (light) { var t = 0; while (lum(mix(c, '#14201B', t)) > 0.16 && t < 0.8) t += 0.08; return mix(c, '#14201B', t); }
    var k = 0; while (lum(mix(c, '#FFFFFF', k)) < 0.3 && k < 0.7) k += 0.06; return mix(c, '#FFFFFF', k);
  }
  var IRIS = ['#D5A6DA', '#91B1E6', '#B1D3CD', '#F1CE89', '#E0ADB9', '#CDB9F4', '#A1BFDF', '#E4D4B9'];

  // 外圈刻度弧：270° 開口朝下，21 格；亮到數值的位置，最前端有一顆光點
  var DA0 = PI * 0.75, DSW = PI * 1.5, DR = 19;
  function dialTicks() {
    var h = '';
    for (var k = 0; k <= 20; k++) { var a = DA0 + DSW * k / 20, maj = k % 5 === 0, o = pol(DR + (maj ? 1.5 : 0.8), a), i = pol(DR - (maj ? 1.5 : 0.8), a); h += '<line class="tk' + (maj ? ' mj' : '') + '" x1="' + f2(i[0]) + '" y1="' + f2(i[1]) + '" x2="' + f2(o[0]) + '" y2="' + f2(o[1]) + '"/>'; }
    return h;
  }
  function dialHead(v) { return pol(DR, DA0 + DSW * cl(v, 0, 1)); }

  function svg(i, v, c, o) {
    o = o || {};
    var vb = o.dial ? '-21.5 -21.5 43 43' : '-15 -15 30 30';
    var h = '<svg class="igg' + (o.dial ? ' dial' : '') + '" viewBox="' + vb + '" aria-hidden="true" focusable="false" style="--gc:' + c + '">';
    if (o.dial) h += '<g class="igg-dial">' + dialTicks() + '<circle class="igg-head" r="1.35"/><circle class="igg-halo" r="3.4"/></g>';
    h += '<g class="igg-art"><path class="igg-ghost"/><path class="igg-f"/><path class="igg-in"/><path class="igg-s"/><path class="igg-s2"/><g class="igg-x"></g><g class="igg-d"></g></g></svg>';
    var wrap = document.createElement('div'); wrap.innerHTML = h; var el = wrap.firstChild;
    paint(el, i, v, c);
    return el;
  }
  function paint(el, i, v, c) {
    if (!el || !G[i]) return;
    v = cl(v, 0, 1);
    var sh = G[i](v), q = function (s) { return el.querySelector(s); };
    if (el._c !== c) { el.style.setProperty('--gc', c); el._c = c; }
    var art = el._art || (el._art = {
      ghost: q('.igg-ghost'), f: q('.igg-f'), inn: q('.igg-in'), s: q('.igg-s'), s2: q('.igg-s2'), x: q('.igg-x'), d: q('.igg-d'),
      head: q('.igg-head'), halo: q('.igg-halo'), tks: el.querySelectorAll('.igg-dial .tk')
    });
    art.s.setAttribute('d', sh.s || '');
    art.s2.setAttribute('d', sh.s2 || '');
    art.f.setAttribute('d', sh.f || '');
    art.f.style.fillOpacity = sh.warm != null ? Math.min(0.3, sh.fo || 0) : Math.min(0.26, (sh.fo || 0) * 0.66);
    art.ghost.setAttribute('d', sh.ghost || '');
    art.inn.setAttribute('d', '');
    if (sh.warm != null) art.f.style.fill = mix('#8FB3E8', '#F1C77F', sh.warm); else if (art.f.style.fill) art.f.style.fill = '';
    // 碎晶、霧層：數量會變的部分
    var xs = '';
    if (sh.shards) xs = sh.shards.map(function (s) { var col = IRIS[s.h % IRIS.length]; return '<path d="' + s.d + '" style="stroke:' + col + ';fill:' + col + ';fill-opacity:' + f2(0.25 * s.o) + ';stroke-opacity:' + f2(s.o) + '"/>'; }).join('');
    if (sh.mist) xs = sh.mist.map(function (m) { return '<path class="mist" d="' + m.d + '" style="stroke-opacity:' + f2(m.o) + '"/><path class="mist-c" d="M' + P(-m.L * 0.55, m.y) + 'L' + P(m.L * 0.55, m.y) + '" style="stroke-opacity:' + f2(m.o * 0.9) + '"/>'; }).join('');
    if (art.x._h !== xs) { art.x.innerHTML = xs; art.x._h = xs; }
    var ds = (sh.dots || []).map(function (d) { return '<circle cx="' + f2(d[0]) + '" cy="' + f2(d[1]) + '" r="' + f2(d[2]) + '" style="opacity:' + f2(d[3]) + '"/>'; }).join('');
    if (art.d._h !== ds) { art.d.innerHTML = ds; art.d._h = ds; }
    if (art.head) {
      var hp = dialHead(v); art.head.setAttribute('cx', f2(hp[0])); art.head.setAttribute('cy', f2(hp[1])); art.halo.setAttribute('cx', f2(hp[0])); art.halo.setAttribute('cy', f2(hp[1]));
      var lit = Math.round(v * 20);
      if (art.lit !== lit) { art.lit = lit; for (var k = 0; k < art.tks.length; k++) art.tks[k].classList.toggle('on', k <= lit && v > 0.004); }
    }
  }

  window.IGGlyph = { count: G.length, shape: function (i, v) { return G[i] ? G[i](cl(v, 0, 1)) : null; }, svg: svg, paint: paint, legible: legible, mix: mix, lum: lum };
})();

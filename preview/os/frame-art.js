/* WARMTH 頭像框素材：手繪的向量裝飾（motif）、沿著框排列的框飾（ornament）、框體花紋（pattern），
   以及 10 個系列 × 50 款的頭像框庫。所有素材都是程式畫的向量路徑，可以改顏色、材質、位置與動畫。
   座標：裝飾在 100 單位的方框內，中心 (0,0)，y 向下。顏色用調色盤角色：a 主色、b 輔色、c 點綴，+/- 變亮變暗，其他見 FrameKit.FIXED。 */
(function () {
  'use strict';
  var FK = window.FrameKit; if (!FK) return;
  var U = FK.util, TAU = Math.PI * 2, RAD = Math.PI / 180;
  function f1(v) { return Math.round(v * 10) / 10; }
  // ---------------------------------------------------------------- 路徑小工具
  function C(cx, cy, r) { return 'M' + f1(cx - r) + ' ' + f1(cy) + 'a' + r + ' ' + r + ' 0 1 0 ' + f1(2 * r) + ' 0a' + r + ' ' + r + ' 0 1 0 ' + f1(-2 * r) + ' 0Z'; }
  function E(cx, cy, rx, ry) { return 'M' + f1(cx - rx) + ' ' + f1(cy) + 'a' + rx + ' ' + ry + ' 0 1 0 ' + f1(2 * rx) + ' 0a' + rx + ' ' + ry + ' 0 1 0 ' + f1(-2 * rx) + ' 0Z'; }
  function RR(x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); return 'M' + f1(x + r) + ' ' + f1(y) + 'h' + f1(w - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + r + 'v' + f1(h - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 ' + (-r) + ' ' + r + 'h' + f1(-(w - 2 * r)) + 'a' + r + ' ' + r + ' 0 0 1 ' + (-r) + ' ' + (-r) + 'v' + f1(-(h - 2 * r)) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + (-r) + 'Z'; }
  function POLY(p) { return 'M' + p.map(function (q) { return f1(q[0]) + ' ' + f1(q[1]); }).join('L') + 'Z'; }
  function STAR(cx, cy, ro, ri, n, rot) { var o = []; for (var i = 0; i < n * 2; i++) { var a = (rot || -90) * RAD + Math.PI * i / n, r = i % 2 ? ri : ro; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return POLY(o); }
  function HEART(cx, cy, s) { return 'M' + f1(cx) + ' ' + f1(cy + s * 0.92) + 'C' + f1(cx - s * 1.35) + ' ' + f1(cy + s * 0.1) + ' ' + f1(cx - s * 0.98) + ' ' + f1(cy - s * 0.98) + ' ' + f1(cx) + ' ' + f1(cy - s * 0.34) + 'C' + f1(cx + s * 0.98) + ' ' + f1(cy - s * 0.98) + ' ' + f1(cx + s * 1.35) + ' ' + f1(cy + s * 0.1) + ' ' + f1(cx) + ' ' + f1(cy + s * 0.92) + 'Z'; }
  // 從底部 (bx,by) 朝 ang 度長出的水滴形花瓣／葉子
  function PET(bx, by, len, wid, ang) {
    var a = ang * RAD, dx = Math.cos(a), dy = Math.sin(a), px = -dy, py = dx, tx = bx + dx * len, ty = by + dy * len;
    return 'M' + f1(bx) + ' ' + f1(by) + 'C' + f1(bx + px * wid * 1.25 + dx * len * 0.2) + ' ' + f1(by + py * wid * 1.25 + dy * len * 0.2) + ' ' + f1(tx - dx * len * 0.3 + px * wid * 0.9) + ' ' + f1(ty - dy * len * 0.3 + py * wid * 0.9) + ' ' + f1(tx) + ' ' + f1(ty) +
      'C' + f1(tx - dx * len * 0.3 - px * wid * 0.9) + ' ' + f1(ty - dy * len * 0.3 - py * wid * 0.9) + ' ' + f1(bx - px * wid * 1.25 + dx * len * 0.2) + ' ' + f1(by - py * wid * 1.25 + dy * len * 0.2) + ' ' + f1(bx) + ' ' + f1(by) + 'Z';
  }
  // 兩個圓相減的月牙
  function CRES(cx, cy, r1, ox, oy, r2) {
    var d = Math.hypot(ox, oy), a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - a * a)), ux = ox / d, uy = oy / d;
    var mx = cx + ux * a, my = cy + uy * a, p1 = [mx - uy * h, my + ux * h], p2 = [mx + uy * h, my - ux * h];
    return 'M' + f1(p1[0]) + ' ' + f1(p1[1]) + 'A' + r1 + ' ' + r1 + ' 0 1 1 ' + f1(p2[0]) + ' ' + f1(p2[1]) + 'A' + r2 + ' ' + r2 + ' 0 1 0 ' + f1(p1[0]) + ' ' + f1(p1[1]) + 'Z';
  }
  function PIX(rows, cell, ox, oy) { var s = ''; rows.forEach(function (r, y) { for (var x = 0; x < r.length; x++) if (r[x] !== '.' && r[x] !== ' ') s += 'M' + (ox + x * cell) + ' ' + (oy + y * cell) + 'h' + cell + 'v' + cell + 'h' + (-cell) + 'Z'; }); return s; }
  function PIXC(rows, cell, ox, oy, ch) { var s = ''; rows.forEach(function (r, y) { for (var x = 0; x < r.length; x++) if (r[x] === ch) s += 'M' + (ox + x * cell) + ' ' + (oy + y * cell) + 'h' + cell + 'v' + cell + 'h' + (-cell) + 'Z'; }); return s; }
  function P(f, d, o) { var q = { f: f, d: d }; if (o) for (var k in o) q[k] = o[k]; return q; }
  function S(s, d, w, o) { var q = { f: null, s: s, d: d, w: w || 2 }; if (o) for (var k in o) q[k] = o[k]; return q; }
  function T(f, t, x, y, fs, o) { var q = { f: f, t: t, tr: [x, y], fs: fs || 14 }; if (o) for (var k in o) q[k] = o[k]; return q; }
  FK.art = { C: C, E: E, RR: RR, POLY: POLY, STAR: STAR, HEART: HEART, PET: PET, CRES: CRES, PIX: PIX };

  // ---------------------------------------------------------------- 裝飾（規格 01 的關鍵字）
  // place：建議擺法；layer：前景／後景；mat：建議材質；tags：ear 會被貓耳／兔耳特效帶動
  var M = {};
  function mot(id, n, cat, o) { o.n = n; o.cat = cat; M[id] = o; }
  // ===== 甜美可愛
  mot('bow', '蝴蝶結', 'sweet', { box: [100, 76], mat: 'silk', place: ['top', 'bottom', 'corner'], parts: [
    P('a', 'M0 0C-14 -26 -48 -30 -46 -4C-45 18 -16 16 0 0Z', { g: 'v', bb: [-48, -30, 0, 18] }), P('a', 'M0 0C14 -26 48 -30 46 -4C45 18 16 16 0 0Z', { g: 'v', bb: [0, -30, 48, 18] }),
    P('a-', 'M-4 -2C-14 -14 -32 -17 -35 -5C-30 -11 -16 -9 -4 -2Z', { o: 0.5 }), P('a-', 'M4 -2C14 -14 32 -17 35 -5C30 -11 16 -9 4 -2Z', { o: 0.5 }),
    P('a', 'M-5 4L-21 37L-12 33L-7 41L2 6Z'), P('a-', 'M5 4L21 37L12 33L7 41L-2 6Z'),
    P('a+', RR(-8, -9, 16, 18, 6), { g: 'v', bb: [-8, -9, 8, 9] }), S('a-', 'M-3 -6Q0 0 -3 6', 1.3, { o: 0.6 })] });
  mot('bunny_ear', '兔耳', 'sweet', { box: [40, 100], an: [0, 44], layer: 'back', mat: 'plush', tags: ['ear'], place: ['ears'], parts: [
    P('b+', E(0, -6, 15, 46), { g: 'v', bb: [-15, -52, 15, 40] }), P('p', E(0, -2, 7.5, 34), { o: 0.9 })] });
  mot('cat_ear', '貓耳', 'sweet', { box: [50, 56], an: [0, 22], layer: 'back', mat: 'velvet', tags: ['ear'], place: ['ears'], parts: [
    P('a', 'M-22 22C-22 2 -14 -18 -4 -26C2 -28 6 -24 9 -18C15 -6 22 8 22 22Z', { g: 'v', bb: [-22, -28, 22, 22] }), P('p', 'M-12 18C-12 4 -7 -10 -2 -16C3 -10 9 2 12 18Z', { o: 0.85 })] });
  mot('strawberry', '草莓', 'sweet', { box: [80, 92], mat: 'ceramic', place: ['corner', 'top', 'bottom'], parts: (function () {
    var o = [P('r', 'M0 38C-27 22 -35 -4 -23 -16C-12 -26 12 -26 23 -16C35 -4 27 22 0 38Z', { g: 'r', bb: [-35, -26, 35, 38] })];
    [[-12, -6], [0, -10], [12, -6], [-17, 6], [-5, 3], [7, 3], [18, 6], [-10, 16], [2, 15], [12, 17], [-3, 26], [7, 26]].forEach(function (p) { o.push(P('y', E(p[0], p[1], 1.6, 2.6), { o: 0.95 })); });
    o.push(P('gr', STAR(0, -20, 19, 7, 6, -90), { g: 'v', bb: [-19, -39, 19, -1] }), P('gr-', RR(-2, -38, 4, 12, 2)), P('w', E(-11, -6, 4.5, 8.5), { o: 0.4, tr: [0, 0, -20] }));
    return o; })() });
  mot('cherries', '櫻桃', 'sweet', { box: [90, 96], mat: 'jelly', place: ['corner', 'top'], parts: [
    S('gr-', 'M-14 16Q-6 -16 10 -34', 3), S('gr-', 'M15 20Q12 -8 10 -34', 3), P('gr', 'M10 -34C22 -46 38 -40 40 -30C27 -26 17 -27 10 -34Z', { g: 'v', bb: [10, -46, 40, -26] }),
    P('r', C(-14, 20, 15), { g: 'r', bb: [-29, 5, 1, 35] }), P('r-', C(15, 24, 15), { g: 'r', bb: [0, 9, 30, 39] }), P('w', E(-19, 14, 3.5, 5.5), { o: 0.5 }), P('w', E(10, 18, 3.5, 5.5), { o: 0.45 })] });
  mot('bear_cookie', '小熊餅乾', 'sweet', { box: [92, 92], mat: 'matte', place: ['corner', 'bottom'], parts: [
    P('ck', C(-25, -22, 13)), P('ck', C(25, -22, 13)), P('ck-', C(-25, -22, 6.5)), P('ck-', C(25, -22, 6.5)),
    P('ck', C(0, 4, 33), { g: 'r', bb: [-33, -29, 33, 37] }), P('cr', E(0, 15, 14, 10.5)), P('br', E(0, 10, 5.5, 3.8)), P('br', C(-12, -2, 3.2)), P('br', C(12, -2, 3.2)),
    S('br', 'M-4.5 18Q0 22 4.5 18', 1.7), P('ck-', C(-20, 16, 1.6), { o: 0.5 }), P('ck-', C(22, 12, 1.4), { o: 0.5 }), P('ck-', C(-6, -18, 1.4), { o: 0.5 }), P('p', E(-21, 9, 4.5, 2.6), { o: 0.45 }), P('p', E(21, 9, 4.5, 2.6), { o: 0.45 })] });
  mot('heart', '愛心', 'sweet', { box: [80, 76], mat: 'jelly', place: ['corner', 'top', 'scatter'], parts: [P('a', HEART(0, 0, 32), { g: 'r', bb: [-36, -32, 36, 30] }), P('w', E(-13, -12, 6, 9), { o: 0.5, tr: [0, 0, -32] })] });
  mot('cake', '奶油蛋糕', 'sweet', { box: [92, 84], mat: 'matte', place: ['bottom', 'corner'], parts: [
    P('k', E(0, 32, 42, 6), { o: 0.12 }), P('ck+', RR(-35, -2, 70, 32, 4), { g: 'v', bb: [-35, -2, 35, 30] }), P('r', RR(-35, 10, 70, 5, 1), { o: 0.85 }),
    P('cr', 'M-37 -2C-37 -15 -20 -19 0 -19C20 -19 37 -15 37 -2L37 2C31 7 27 0 22 5C18 9 14 2 10 6C6 11 2 2 -2 6C-6 11 -10 2 -14 6C-18 10 -22 2 -26 6C-30 10 -34 4 -37 2Z', { g: 'v', bb: [-37, -19, 37, 10] }),
    P('r', 'M0 -14C-10 -21 -11 -33 0 -31C11 -33 10 -21 0 -14Z', { g: 'r', bb: [-11, -33, 11, -14] }), P('gr', PET(0, -30, 9, 3, -120)), P('gr', PET(0, -30, 9, 3, -60))] });
  mot('pudding', '布丁', 'sweet', { box: [92, 88], mat: 'jelly', place: ['bottom', 'corner'], parts: [
    P('w', E(0, 32, 42, 7), { o: 0.92 }), P('y', 'M-26 -6L26 -6L32 28C20 35 -20 35 -32 28Z', { g: 'v', bb: [-32, -6, 32, 34] }),
    P('br', 'M-26 -6C-26 -18 26 -18 26 -6L26 0C22 6 18 -2 14 4C10 10 6 0 2 6C-2 12 -6 0 -10 6C-14 10 -18 0 -22 4C-24 6 -26 2 -26 0Z', { g: 'v', bb: [-26, -18, 26, 10] }),
    P('cr', 'M-9 -16C-12 -27 12 -27 9 -16Z'), P('r', C(0, -28, 4.6), { g: 'r', bb: [-5, -33, 5, -23] })] });
  mot('paw', '小貓肉球', 'sweet', { box: [84, 84], mat: 'jelly', place: ['corner', 'bottom', 'scatter'], parts: [
    P('p', 'M0 27C-19 27 -25 14 -17 4C-10 -4 10 -4 17 4C25 14 19 27 0 27Z', { g: 'r', bb: [-25, -4, 25, 27] }),
    P('p', E(-21, -14, 7.5, 9.5), { tr: [0, 0, 0] }), P('p', E(-7.5, -25, 7.5, 9.5)), P('p', E(7.5, -25, 7.5, 9.5)), P('p', E(21, -14, 7.5, 9.5)), P('w', E(-6, 10, 4, 6), { o: 0.35, tr: [0, 0, -20] })] });
  mot('candy', '糖果', 'sweet', { box: [100, 52], mat: 'jelly', place: ['bottom', 'corner', 'scatter'], parts: [
    P('b', 'M-17 0L-47 -19L-40 0L-47 19Z', { g: 'v', bb: [-47, -19, -17, 19] }), P('b', 'M17 0L47 -19L40 0L47 19Z', { g: 'v', bb: [17, -19, 47, 19] }),
    P('a', E(0, 0, 23, 19), { g: 'r', bb: [-23, -19, 23, 19] }), S('w', 'M-9 -17Q-1 0 -9 17', 4, { o: 0.7 }), S('w', 'M5 -18Q13 0 5 18', 4, { o: 0.7 })] });
  mot('pearl', '珍珠', 'sweet', { box: [30, 30], mat: 'pearl', place: ['scatter'], parts: [P('pe', C(0, 0, 11), { g: 'r', bb: [-11, -11, 11, 11] })] });
  mot('flower', '小花', 'sweet', { box: [70, 70], mat: 'silk', place: ['scatter', 'corner'], parts: (function () { var o = []; for (var i = 0; i < 5; i++) o.push(P('a', E(0, -15, 11, 15), { tr: [0, 0, i * 72], g: 'v', bb: [-11, -30, 11, 0] })); o.push(P('y', C(0, 0, 8), { g: 'r', bb: [-8, -8, 8, 8] })); return o; })() });
  // ===== 哥德地雷
  mot('cross', '十字架', 'gothic', { box: [64, 96], mat: 'metal', place: ['bottom', 'corner', 'top'], parts: [
    P('s', RR(-6.5, -40, 13, 80, 3), { g: 'v', bb: [-7, -40, 7, 40] }), P('s', RR(-27, -22, 54, 13, 3)),
    P('s', C(0, -42, 6.5)), P('s', C(0, 42, 6.5)), P('s', C(-29, -15.5, 6.5)), P('s', C(29, -15.5, 6.5)),
    P('c', C(0, -15.5, 6.5), { g: 'r', bb: [-6.5, -22, 6.5, -9] }), P('w', C(-2, -18, 1.8), { o: 0.7 }), S('s-', 'M0 -34L0 -25M0 -6L0 34M-21 -15.5L-10 -15.5M10 -15.5L21 -15.5', 1.2, { o: 0.6 })] });
  mot('rose', '薔薇', 'gothic', { box: [92, 92], mat: 'velvet', place: ['corner', 'bottom', 'top'], parts: (function () {
    var o = [P('gr-', 'M-8 18C-30 22 -40 34 -45 41C-31 41 -16 35 -8 18Z', { g: 'v', bb: [-45, 18, -8, 41] }), P('gr-', 'M8 18C30 22 40 34 45 41C31 41 16 35 8 18Z', { g: 'v', bb: [8, 18, 45, 41] })];
    for (var i = 0; i < 5; i++) o.push(P('c-', E(0, -15, 17, 15), { tr: [0, 0, i * 72 + 18], g: 'v', bb: [-17, -30, 17, 0] }));
    for (var j = 0; j < 4; j++) o.push(P('c', E(0, -9, 11, 10), { tr: [0, 0, j * 90 + 45], g: 'v', bb: [-11, -19, 11, 1] }));
    o.push(P('c+', C(0, 0, 8)), S('c-', 'M-6 0A6 6 0 1 1 0 6A3.6 3.6 0 1 1 -3.6 2.4', 1.8));
    return o; })() });
  mot('bat_wing', '蝙蝠翅膀', 'gothic', { box: [100, 72], an: [38, 0], layer: 'back', mat: 'velvet', place: ['wings'], parts: [
    P('k', 'M38 0C22 -26 -10 -32 -46 -20C-39 -9 -41 1 -47 8C-37 4 -31 8 -31 17C-23 11 -15 13 -12 22C-6 13 2 11 8 17C14 7 26 3 38 0Z', { g: 'v', bb: [-47, -32, 38, 22] }),
    S('gy', 'M34 0C14 -14 -14 -18 -40 -14M30 2C10 -2 -12 2 -26 12M26 4C14 6 2 10 -6 18', 1.1, { o: 0.45 })] });
  mot('feather_black', '黑羽', 'gothic', { box: [44, 104], mat: 'velvet', place: ['corner', 'side'], parts: [
    P('k', 'M0 -48C15 -31 17 0 7 31L2 46L-2 46C-15 10 -15 -27 0 -48Z', { g: 'v', bb: [-15, -48, 17, 46] }),
    S('gy', 'M2 -30L12 -36M3 -18L14 -22M3 -6L14 -8M2 6L12 6M-1 -30L-10 -36M-1 -18L-12 -22M-1 -6L-12 -6M-1 6L-11 8', 0.8, { o: 0.4 }), S('gy', 'M0 -46Q4 0 0 48', 1.6)] });
  mot('cameo', '人偶浮雕胸針', 'gothic', { box: [72, 90], mat: 'enamel', place: ['bottom', 'top'], parts: [
    P('g', E(0, 0, 31, 39), { g: 'r', bb: [-31, -39, 31, 39] }), P('c', E(0, 0, 24.5, 32), { g: 'v', bb: [-25, -32, 25, 32] }),
    P('w', 'M6 -22C-4 -24 -10 -16 -10 -8C-10 -4 -14 0 -14 2C-12 3 -10 3 -10 5C-11 7 -9 8 -8 9C-9 12 -6 14 -2 14C2 20 0 26 -4 28L14 28C14 18 18 10 18 0C18 -14 14 -20 6 -22Z', { o: 0.92 }), P('w', C(11, -20, 6), { o: 0.92 }),
    S('g+', E(0, 0, 27.5, 35.5), 1.4, { o: 0.7 })] });
  mot('crescent', '月牙', 'gothic', { box: [72, 72], mat: 'pearl', place: ['corner', 'top', 'scatter'], parts: [P('a+', CRES(0, 0, 30, 12, -8, 25), { g: 'r', bb: [-30, -30, 30, 30] }), P('w', STAR(20, 16, 6, 2.2, 4, -90), { o: 0.85 })] });
  mot('gothic_window', '教堂花窗', 'gothic', { box: [96, 118], layer: 'back', mat: 'glass', place: ['backCenter'], parts: (function () {
    var arch = 'M-42 54L-42 -4C-42 -34 -20 -52 0 -58C20 -52 42 -34 42 -4L42 54Z', o = [P('k', arch, { g: 'v', bb: [-42, -58, 42, 54] }), P('c', 'M-34 50L-34 -2C-34 -28 -16 -43 0 -48C16 -43 34 -28 34 -2L34 50Z', { o: 0.75, g: 'v', bb: [-34, -48, 34, 50] })];
    o.push(S('g', C(0, -18, 15), 2.6)); for (var i = 0; i < 6; i++) o.push(S('g', C(Math.cos(i * 60 * RAD) * 9, -18 + Math.sin(i * 60 * RAD) * 9, 5), 1.4));
    o.push(S('g', 'M0 0L0 50M-17 6L-17 50M17 6L17 50M-34 22L34 22', 2.2)); return o; })() });
  mot('horn', '小惡魔角', 'gothic', { box: [40, 50], an: [0, 20], layer: 'back', mat: 'metal', place: ['ears'], tags: ['ear'], parts: [P('k', 'M-12 20C-14 4 -8 -12 6 -22C2 -12 4 0 12 20Z', { g: 'v', bb: [-14, -22, 12, 20] }), P('gy', 'M-6 14C-7 4 -4 -6 3 -14C1 -6 2 2 5 14Z', { o: 0.35 })] });
  // ===== 天使夢幻
  mot('wing', '天使羽翼', 'angel', { box: [100, 84], an: [40, 4], layer: 'back', mat: 'pearl', place: ['wings'], parts: [
    P('w', 'M40 4C22 -26 -10 -38 -47 -32C-37 -23 -39 -15 -45 -7C-35 -6 -33 2 -39 10C-27 8 -23 14 -27 22C-15 18 -9 22 -9 30C1 22 9 22 13 27C15 16 26 11 40 4Z', { g: 'v', bb: [-47, -38, 40, 30] }),
    S('b', 'M32 -1C16 -14 -10 -22 -36 -22M26 7C11 -3 -10 -8 -32 -6M20 15C8 7 -7 5 -19 12', 1.2, { o: 0.55 }),
    P('b+', E(26, -6, 9, 5), { o: 0.5, tr: [0, 0, -30] }), P('b+', E(15, -12, 9, 5), { o: 0.45, tr: [0, 0, -24] })] });
  mot('halo', '光環', 'angel', { box: [100, 36], layer: 'back', mat: 'metal', place: ['halo'], parts: [P('g', 'M-42 0A42 11 0 1 0 42 0A42 11 0 1 0 -42 0ZM-33 0A33 6.5 0 1 1 33 0A33 6.5 0 1 1 -33 0Z', { eo: true, g: 'v', bb: [-42, -11, 42, 11] })] });
  mot('lily', '百合', 'angel', { box: [92, 92], mat: 'silk', place: ['corner', 'bottom'], parts: (function () {
    var o = []; [-90, -30, 30, 90, 150, 210].forEach(function (a, i) { o.push(P(i % 2 ? 'w' : 'b+', PET(0, 0, 40, 12, a), { g: 'v', bb: [-40, -40, 40, 40] })); });
    for (var j = 0; j < 5; j++) { var a2 = (-90 + (j - 2) * 22) * RAD; o.push(S('gr', 'M0 0L' + f1(Math.cos(a2) * 22) + ' ' + f1(Math.sin(a2) * 22), 1.2), P('or', E(Math.cos(a2) * 23, Math.sin(a2) * 23, 2.2, 3.4))); }
    return o; })() });
  mot('feather', '羽毛', 'angel', { box: [44, 104], mat: 'pearl', place: ['corner', 'side', 'scatter'], parts: [
    P('w', 'M0 -48C15 -31 17 0 7 31L2 46L-2 46C-15 10 -15 -27 0 -48Z', { g: 'v', bb: [-15, -48, 17, 46] }), S('b', 'M2 -30L12 -36M3 -18L14 -22M3 -6L14 -8M-1 -30L-10 -36M-1 -18L-12 -22M-1 -6L-12 -6', 0.8, { o: 0.5 }), S('g', 'M0 -46Q4 0 0 48', 1.8)] });
  mot('crystal', '水晶', 'angel', { box: [80, 96], mat: 'crystal', place: ['corner', 'bottom', 'top'], parts: [
    P('a+', POLY([[0, -46], [13, -31], [13, 26], [0, 37], [-13, 26], [-13, -31]]), { g: 'v', bb: [-13, -46, 13, 37] }), P('b', POLY([[0, -46], [13, -31], [0, -24], [-13, -31]]), { o: 0.7 }), P('a-', POLY([[0, -24], [13, -31], [13, 26], [0, 37]]), { o: 0.35 }),
    P('a', POLY([[-24, -20], [-16, -12], [-16, 26], [-24, 33], [-32, 26], [-32, -12]]), { tr: [0, 0, -14], g: 'v', bb: [-32, -20, -16, 33] }), P('a', POLY([[24, -14], [32, -6], [32, 28], [24, 35], [16, 28], [16, -6]]), { tr: [0, 0, 14], g: 'v', bb: [16, -14, 32, 35] })] });
  mot('cloud', '雲朵', 'angel', { box: [92, 60], mat: 'plush', place: ['bottom', 'corner'], parts: [P('w', C(-19, 4, 15)), P('w', C(0, -7, 19)), P('w', C(19, 4, 15)), P('w', RR(-33, 4, 66, 15, 7.5)), P('b', E(-4, 16, 22, 3), { o: 0.3 })] });
  mot('laurel', '月桂枝', 'angel', { box: [60, 100], mat: 'metal', place: ['sidesPair'], parts: (function () {
    var o = [S('g', 'M8 46C-14 22 -16 -10 2 -44', 2.4)];
    for (var i = 0; i < 7; i++) { var t = i / 6, x = 8 - 30 * Math.sin(t * 2.6) * 0.62 + (t > 0.8 ? 6 : 0), y = 46 - t * 88; o.push(P('g', PET(x, y, 14, 4.2, 200 - t * 60), { g: 'v', bb: [-30, -50, 30, 50] }), P('g', PET(x, y, 13, 4, 330 - t * 40), { g: 'v', bb: [-30, -50, 30, 50] })); }
    return o; })() });
  mot('star4', '星芒', 'angel', { box: [64, 64], mat: 'crystal', place: ['scatter', 'corner'], parts: [P('w', 'M0 -31Q4 -4 31 0Q4 4 0 31Q-4 4 -31 0Q-4 -4 0 -31Z', { g: 'r', bb: [-31, -31, 31, 31] })] });
  // ===== 賽博科技
  mot('chip', '電子晶片', 'cyber', { box: [76, 76], mat: 'metal', place: ['corner', 'bottom'], parts: (function () {
    var o = [P('k+', RR(-25, -25, 50, 50, 4)), P('c', RR(-15, -15, 30, 30, 2), { o: 0.9, g: 'v', bb: [-15, -15, 15, 15] }), S('cy', 'M-15 -6L-6 -6L0 0M15 6L6 6L0 0M-6 15L-6 6M6 -15L6 -6', 1.3)];
    for (var i = -2; i <= 2; i++) { o.push(P('s', RR(i * 9 - 2, -34, 4, 9, 1)), P('s', RR(i * 9 - 2, 25, 4, 9, 1)), P('s', RR(-34, i * 9 - 2, 9, 4, 1)), P('s', RR(25, i * 9 - 2, 9, 4, 1))); }
    return o; })() });
  mot('reticle', 'HUD 準心', 'cyber', { box: [80, 80], mat: 'flat', place: ['corner', 'scatter'], parts: [S('cy', C(0, 0, 26), 2.2), S('cy', C(0, 0, 14), 1.2, { o: 0.6 }), S('cy', 'M0 -36L0 -18M0 18L0 36M-36 0L-18 0M18 0L36 0', 2.2), P('c', C(0, 0, 3))] });
  mot('bolt', '閃電', 'cyber', { box: [60, 90], mat: 'holo', place: ['corner', 'scatter'], parts: [P('y', POLY([[8, -42], [-20, 4], [-2, 4], [-10, 42], [20, -8], [2, -8]]), { g: 'v', bb: [-20, -42, 20, 42] })] });
  mot('mecha_ear', '機械耳', 'cyber', { box: [50, 60], an: [0, 24], layer: 'back', mat: 'metal', tags: ['ear'], place: ['ears'], parts: [
    P('gy+', 'M-20 24L-10 -26L20 24Z', { g: 'v', bb: [-20, -26, 20, 24] }), P('k+', 'M-10 18L-4 -8L12 18Z', { o: 0.8 }), P('cy', C(-2, 8, 3)), S('cy', 'M-14 14L10 14', 1.2, { o: 0.7 })] });
  mot('data_tag', '資料標籤', 'cyber', { box: [96, 40], mat: 'flat', place: ['bottom', 'top'], parts: [P('k', 'M-44 -14L36 -14L44 -6L44 14L-36 14L-44 6Z', { o: 0.85 }), S('cy', 'M-44 -14L36 -14L44 -6L44 14L-36 14L-44 6Z', 1.6), T('cy', 'WARMTH.OS', 0, 1, 13, { font: 'pixel' })] });
  // ===== 高級奢華
  mot('crown', '皇冠', 'luxury', { box: [100, 76], an: [0, 22], mat: 'metal', place: ['top'], parts: [
    P('g', 'M-38 10L-45 -22L-22 -5L0 -32L22 -5L45 -22L38 10Z', { g: 'v', bb: [-45, -32, 45, 10] }), P('g', RR(-39, 8, 78, 16, 3), { g: 'v', bb: [-39, 8, 39, 24] }),
    P('g+', C(-45, -24, 5.5)), P('g+', C(0, -35, 6.5)), P('g+', C(45, -24, 5.5)),
    P('ru', C(-21, 16, 4.2), { g: 'r', bb: [-25, 12, -17, 20] }), P('sa', C(0, 16, 5.2), { g: 'r', bb: [-5, 11, 5, 21] }), P('em', C(21, 16, 4.2), { g: 'r', bb: [17, 12, 25, 20] })] });
  mot('diamond', '鑽石', 'luxury', { box: [80, 72], mat: 'diamond', place: ['bottom', 'corner', 'top'], parts: [
    P('w', POLY([[-24, -22], [24, -22], [37, -6], [-37, -6]]), { g: 'v', bb: [-37, -22, 37, -6] }), P('sk+', POLY([[-37, -6], [37, -6], [0, 33]]), { g: 'v', bb: [-37, -6, 37, 33] }),
    S('w', 'M-24 -22L-12 -6L0 -22L12 -6L24 -22M-37 -6L0 33L37 -6M-12 -6L0 33L12 -6', 1, { o: 0.55 })] });
  mot('gem', '寶石', 'luxury', { box: [60, 76], mat: 'crystal', place: ['bottom', 'top', 'scatter'], parts: [
    P('c', POLY([[-14, -34], [14, -34], [26, -22], [26, 22], [14, 34], [-14, 34], [-26, 22], [-26, -22]]), { g: 'v', bb: [-26, -34, 26, 34] }),
    P('c+', POLY([[-9, -22], [9, -22], [15, -14], [15, 14], [9, 22], [-9, 22], [-15, 14], [-15, -14]]), { o: 0.8 }), S('w', 'M-14 -34L-9 -22M14 -34L9 -22M26 -22L15 -14M26 22L15 14M14 34L9 22M-14 34L-9 22M-26 22L-15 14M-26 -22L-15 -14', 1, { o: 0.5 })] });
  mot('scroll', '巴洛克捲飾', 'luxury', { box: [100, 60], mat: 'metal', place: ['bottomPair', 'topPair'], parts: [
    S('g', 'M-42 14C-44 -10 -20 -22 -2 -10C10 -2 6 12 -6 10C-14 8 -12 -2 -5 -2', 5.5), S('g', 'M-2 -10C14 -20 34 -16 44 -2', 4.5), P('g', PET(16, -16, 16, 5, -40), { g: 'v', bb: [10, -30, 30, -10] }), P('g', PET(30, -10, 14, 4.5, -20))] });
  mot('pearl_drop', '珍珠吊墜', 'luxury', { box: [40, 80], an: [0, -34], mat: 'pearl', place: ['bottom'], parts: [S('g', 'M0 -36L0 -12', 2.2), P('g', C(0, -12, 4)), P('pe', 'M0 -8C10 4 14 14 14 22C14 31 8 36 0 36C-8 36 -14 31 -14 22C-14 14 -10 4 0 -8Z', { g: 'r', bb: [-14, -8, 14, 36] })] });
  mot('ribbon_seal', '蠟封', 'luxury', { box: [70, 90], mat: 'enamel', place: ['bottom'], parts: [P('c-', 'M-14 16L-22 44L-10 38L-4 46L2 20Z'), P('c-', 'M14 16L22 44L10 38L4 46L-2 20Z'), P('c', STAR(0, 0, 26, 22, 16, -90), { g: 'r', bb: [-26, -26, 26, 26] }), P('g', C(0, 0, 14), { g: 'r', bb: [-14, -14, 14, 14] }), P('c', STAR(0, 0, 8, 3.4, 5, -90))] });
  // ===== 星空魔法
  mot('magic_circle', '魔法陣', 'magic', { box: [100, 100], layer: 'back', mat: 'flat', place: ['backCenter'], parts: (function () {
    var o = [S('c', C(0, 0, 46), 1.6), S('c', C(0, 0, 41), 1), S('c', C(0, 0, 30), 1.2)], s = '';
    for (var t = 0; t < 2; t++) { var q = []; for (var i = 0; i < 3; i++) { var a = -Math.PI / 2 + t * Math.PI + i * TAU / 3; q.push([Math.cos(a) * 41, Math.sin(a) * 41]); } s += POLY(q); }
    o.push(S('c', s, 1.2)); for (var j = 0; j < 24; j++) { var b = j * TAU / 24; o.push(S('c', 'M' + f1(Math.cos(b) * 42.5) + ' ' + f1(Math.sin(b) * 42.5) + 'L' + f1(Math.cos(b) * 45) + ' ' + f1(Math.sin(b) * 45), 1.4)); }
    return o; })() });
  mot('crystal_ball', '水晶球', 'magic', { box: [76, 92], mat: 'glass', place: ['bottom', 'corner'], parts: [P('g', 'M-22 30L22 30L28 44L-28 44Z', { g: 'v', bb: [-28, 30, 28, 44] }), P('c', C(0, -4, 30), { g: 'r', bb: [-30, -34, 30, 26] }), P('w', STAR(-6, -10, 9, 3, 4, -90), { o: 0.9 }), P('w', E(-12, -18, 6, 9), { o: 0.45, tr: [0, 0, -30] })] });
  mot('comet', '流星', 'magic', { box: [100, 50], mat: 'crystal', place: ['corner', 'scatter'], parts: [P('w', 'M30 -6C10 -4 -22 4 -46 18C-20 8 12 4 30 6Z', { o: 0.55 }), P('y', STAR(32, 0, 13, 5, 5, -90), { g: 'r', bb: [19, -13, 45, 13] })] });
  mot('sun_moon', '日月', 'magic', { box: [96, 76], mat: 'metal', place: ['top', 'bottom'], parts: [P('g', STAR(-12, 0, 32, 22, 12, -90), { g: 'r', bb: [-44, -32, 20, 32] }), P('y', C(-12, 0, 20), { g: 'r', bb: [-32, -20, 8, 20] }), P('s', CRES(18, 2, 22, -10, -6, 18), { g: 'r', bb: [-4, -20, 40, 24] })] });
  mot('star5', '星星', 'magic', { box: [64, 64], mat: 'metal', place: ['scatter', 'corner', 'top'], parts: [P('y', STAR(0, 2, 30, 13, 5, -90), { g: 'r', bb: [-30, -28, 30, 30] })] });
  mot('moon_face', '月相', 'magic', { box: [64, 64], mat: 'pearl', place: ['corner', 'top'], parts: [P('pe', C(0, 0, 28), { g: 'r', bb: [-28, -28, 28, 28] }), P('gy', C(-8, -8, 5), { o: 0.25 }), P('gy', C(8, 10, 7), { o: 0.22 }), P('gy', C(12, -10, 3), { o: 0.25 })] });
  // ===== 日式和風
  mot('sakura', '櫻花', 'wa', { box: [76, 76], mat: 'silk', place: ['corner', 'scatter', 'bottom'], parts: (function () {
    var o = []; for (var i = 0; i < 5; i++) o.push(P('pk', 'M0 0C-12 -6 -14 -22 -6 -30L0 -26L6 -30C14 -22 12 -6 0 0Z', { tr: [0, 0, i * 72], g: 'v', bb: [-14, -30, 14, 0] }));
    o.push(P('p', C(0, 0, 6))); for (var j = 0; j < 5; j++) { var a = (j * 72 + 36) * RAD; o.push(S('p-', 'M0 0L' + f1(Math.cos(a) * 11) + ' ' + f1(Math.sin(a) * 11), 1), P('y', C(Math.cos(a) * 12, Math.sin(a) * 12, 1.6))); }
    return o; })() });
  mot('goldfish', '金魚', 'wa', { box: [96, 60], mat: 'jelly', place: ['corner', 'bottom', 'scatter'], parts: [
    P('or+', 'M16 0C30 -20 46 -16 42 0C46 16 30 20 16 0Z', { o: 0.85, g: 'v', bb: [16, -20, 46, 20] }), P('or', E(-2, 0, 22, 15), { g: 'r', bb: [-24, -15, 20, 15] }),
    P('or+', PET(-4, -12, 12, 4, -110), { o: 0.8 }), P('or+', PET(-2, 12, 10, 3.5, 110), { o: 0.8 }), P('w', C(-13, -3, 3.4)), P('k', C(-13.5, -3, 1.8)), P('w', E(-6, -6, 5, 2.6), { o: 0.4 })] });
  mot('omamori', '御守', 'wa', { box: [56, 92], mat: 'silk', place: ['bottom', 'corner'], parts: [
    S('g', 'M-8 -30C-17 -45 -2 -46 0 -35C2 -46 17 -45 8 -30', 3), P('c', RR(-21, -28, 42, 58, 8), { g: 'v', bb: [-21, -28, 21, 30] }), S('g', RR(-16, -23, 32, 48, 5), 1.2, { o: 0.8 }),
    T('g', '御', 0, -6, 13, { font: 'serif' }), T('g', '守', 0, 11, 13, { font: 'serif' })] });
  mot('torii', '鳥居', 'wa', { box: [96, 84], mat: 'enamel', place: ['bottom', 'top'], parts: [
    P('rd', RR(-28, -16, 8, 56, 1.5), { g: 'v', bb: [-28, -16, -20, 40] }), P('rd', RR(20, -16, 8, 56, 1.5), { g: 'v', bb: [20, -16, 28, 40] }),
    P('k', 'M-46 -32Q0 -41 46 -32L44 -24Q0 -31 -44 -24Z'), P('rd', RR(-37, -22, 74, 7, 1.5)), P('rd', RR(-35, -6, 70, 6, 1.5)), P('rd', RR(-3, -16, 6, 10, 1)), P('k', RR(-31, 38, 12, 4, 1)), P('k', RR(19, 38, 12, 4, 1))] });
  mot('bell', '鈴鐺', 'wa', { box: [60, 100], an: [0, -44], mat: 'metal', place: ['bottom', 'corner'], parts: [
    S('r', 'M0 -44Q6 -36 0 -28', 3), P('g', 'M-19 14C-19 -12 -11 -24 0 -24C11 -24 19 -12 19 14L24 20L-24 20Z', { g: 'v', bb: [-24, -24, 24, 20] }), P('g-', RR(-12, 14, 24, 4, 2)), P('k', C(0, 26, 5)),
    S('g+', 'M-12 -4Q0 -10 12 -4', 1.4, { o: 0.6 }), P('r', 'M-3 30L3 30L5 46L-5 46Z')] });
  mot('mizuhiki', '水引結', 'wa', { box: [96, 56], mat: 'silk', place: ['bottom', 'top'], parts: [S('rd', 'M-36 0C-36 -18 -8 -18 0 0C8 18 36 18 36 0C36 -18 8 -18 0 0C-8 18 -36 18 -36 0', 4.5), S('w', 'M-30 0C-30 -12 -9 -12 0 0C9 12 30 12 30 0C30 -12 9 -12 0 0C-9 12 -30 12 -30 0', 2, { o: 0.9 }), S('rd', 'M-36 0L-48 16M36 0L48 16', 4)] });
  mot('crane_paper', '千紙鶴', 'wa', { box: [96, 72], mat: 'paper', place: ['corner', 'top'], parts: [
    P('w', POLY([[-8, 6], [6, 6], [-2, 22]])), P('b', POLY([[-8, 6], [-46, -24], [-2, 2]]), { o: 0.95 }), P('w-', POLY([[6, 6], [40, -30], [-2, 2]])),
    P('w', POLY([[6, 6], [34, 4], [40, -6]])), P('b', POLY([[-8, 6], [-30, 8], [-38, -4]]), { o: 0.9 }), P('c', POLY([[40, -6], [46, -8], [42, -2]]))] });
  mot('wave_crest', '浮世繪浪', 'wa', { box: [100, 70], mat: 'paper', place: ['bottom'], parts: [
    P('bl', 'M-48 30C-40 0 -16 -26 12 -26C30 -26 40 -14 36 -2C32 8 20 8 16 0C12 -8 20 -14 26 -10C20 -20 0 -16 -10 0C-20 14 -24 26 -22 30Z', { g: 'v', bb: [-48, -26, 40, 30] }),
    P('w', 'M12 -26C22 -30 32 -26 36 -18L30 -20L32 -14L26 -18L26 -12L20 -16Z'), S('w', 'M-40 26C-30 4 -14 -14 6 -18', 1.4, { o: 0.6 })] });
  // ===== 東方仙俠
  mot('jade', '玉佩', 'xianxia', { box: [64, 104], an: [0, -44], mat: 'jelly', place: ['bottom'], parts: [
    S('rd', 'M0 -46L0 -30', 2.6), P('rd', C(0, -30, 3.4)), P('jd', 'M-24 -6A24 24 0 1 0 24 -6A24 24 0 1 0 -24 -6ZM-8 -6A8 8 0 1 1 8 -6A8 8 0 1 1 -8 -6Z', { eo: true, g: 'r', bb: [-24, -30, 24, 18] }),
    S('jd-', 'M-15 -14Q-10 -20 -4 -16M15 2Q10 8 4 4', 1.4, { o: 0.6 }), P('rd', 'M-6 20L6 20L8 48L-8 48Z', { g: 'v', bb: [-8, 20, 8, 48] }), S('rd-', 'M-4 26L-5 46M0 26L0 47M4 26L5 46', 0.8, { o: 0.7 })] });
  mot('xiangyun', '祥雲', 'xianxia', { box: [100, 56], mat: 'metal', place: ['bottom', 'top', 'corner'], parts: [
    P('g', 'M-40 14C-48 4 -40 -10 -28 -8C-26 -20 -8 -24 0 -12C8 -24 28 -20 28 -6C40 -8 48 6 40 14Z', { g: 'v', bb: [-48, -24, 48, 14] }),
    S('g-', 'M-28 -8C-24 0 -14 0 -14 -8C-14 -14 -22 -14 -22 -8M28 -6C24 2 14 2 14 -6C14 -12 22 -12 22 -6M0 -12C0 -2 8 0 8 -6', 1.6, { o: 0.7 })] });
  mot('lotus', '蓮花', 'xianxia', { box: [96, 76], mat: 'silk', place: ['bottom'], parts: [
    P('gr-', 'M-44 28C-20 18 20 18 44 28C20 34 -20 34 -44 28Z'), P('pk', PET(0, 24, 40, 12, -150), { g: 'v', bb: [-40, -16, 0, 24] }), P('pk', PET(0, 24, 40, 12, -30), { g: 'v', bb: [0, -16, 40, 24] }),
    P('pk+', PET(0, 24, 42, 12, -120), { g: 'v', bb: [-30, -20, 10, 24] }), P('pk+', PET(0, 24, 42, 12, -60), { g: 'v', bb: [-10, -20, 30, 24] }), P('pk', PET(0, 24, 46, 13, -90), { g: 'v', bb: [-13, -22, 13, 24] })] });
  mot('crane', '仙鶴', 'xianxia', { box: [100, 64], mat: 'matte', place: ['corner', 'top'], parts: [
    P('w', 'M-6 4C-26 -6 -40 -24 -46 -30C-30 -26 -14 -16 -2 -4Z'), P('k', 'M-46 -30C-42 -26 -36 -22 -32 -20L-34 -26Z'), P('w', 'M4 4C22 -10 34 -26 40 -30C30 -14 20 -2 8 8Z'),
    P('k', 'M40 -30L34 -20L38 -22Z'), P('w', E(0, 6, 14, 7)), S('w', 'M12 4Q24 -2 30 -12', 3), P('r', C(31, -13, 2.4)), P('k', 'M-14 6L-30 14L-12 10Z')] });
  mot('bamboo', '青竹', 'xianxia', { box: [60, 100], mat: 'matte', place: ['side', 'corner'], parts: [
    P('gr', RR(-6, -46, 12, 92, 4), { g: 'v', bb: [-6, -46, 6, 46] }), S('gr-', 'M-6 -16L6 -16M-6 16L6 16', 2), P('gr', PET(6, -16, 24, 5, -30), { g: 'v', bb: [6, -30, 30, -10] }), P('gr-', PET(6, -14, 20, 4.5, 10)), P('gr', PET(-6, 16, 22, 5, 200))] });
  mot('mountains', '山水', 'xianxia', { box: [100, 60], mat: 'paper', place: ['bottom'], parts: [P('ink', 'M-50 28L-30 -6L-18 8L2 -26L20 4L32 -10L50 28Z', { o: 0.75, g: 'v', bb: [-50, -26, 50, 28] }), P('ink', 'M-50 28L-38 12L-26 22L-10 4L8 22L24 12L50 28Z', { o: 0.5 }), P('w', E(0, 16, 40, 4), { o: 0.5 })] });
  mot('phoenix', '鳳羽', 'xianxia', { box: [52, 104], mat: 'silk', place: ['side', 'corner'], parts: [
    P('or', 'M0 48C-6 20 -14 -10 -4 -40C0 -50 8 -50 10 -40C14 -10 6 20 0 48Z', { g: 'v', bb: [-14, -50, 14, 48] }), P('c', E(2, -30, 7, 10)), P('g', E(2, -30, 3.5, 5.5)), S('or-', 'M0 46Q2 0 4 -40', 1.2)] });
  mot('lantern', '宮燈', 'xianxia', { box: [60, 100], an: [0, -44], mat: 'silk', place: ['bottom', 'corner'], parts: [
    S('g', 'M0 -46L0 -34', 2), P('g', RR(-13, -34, 26, 6, 2)), P('r', E(0, -2, 22, 27), { g: 'r', bb: [-22, -29, 22, 25] }), S('r-', 'M-11 -27Q-17 -2 -11 23M0 -29L0 25M11 -27Q17 -2 11 23', 1.2, { o: 0.6 }),
    P('g', RR(-13, 22, 26, 6, 2)), P('r', 'M-4 28L4 28L6 46L-6 46Z')] });
  // ===== 像素復古（格子畫）
  var PH = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  mot('pixel_heart', '像素愛心', 'pixel', { box: [72, 64], mat: 'pixel', place: ['corner', 'scatter', 'top'], parts: [P('r', PIX(PH, 9, -31.5, -27)), P('w', PIXC(['.#.....', '##.....'], 9, -31.5, -27, '#'), { o: 0.6 })] });
  mot('pixel_flower', '像素花朵', 'pixel', { box: [64, 80], mat: 'pixel', place: ['corner', 'bottom'], parts: [P('pk', PIX(['.#.#.', '#####', '.#.#.'], 9, -22.5, -34)), P('y', PIXC(['.....', '..#..', '.....'], 9, -22.5, -34, '#')), P('gr', PIX(['..#..', '#.#..', '.##.#', '..##.', '..#..'], 9, -22.5, -7))] });
  mot('pixel_star', '像素星星', 'pixel', { box: [72, 72], mat: 'pixel', place: ['scatter', 'corner', 'top'], parts: [P('y', PIX(['...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '#.....#'], 9, -31.5, -31.5))] });
  mot('pixel_coin', '像素硬幣', 'pixel', { box: [56, 64], mat: 'pixel', place: ['scatter', 'corner'], parts: [P('g', PIX(['.###.', '##.##', '##.##', '##.##', '##.##', '.###.'], 9, -22.5, -27)), P('g+', PIXC(['.....', '..#..', '..#..', '..#..', '..#..', '.....'], 9, -22.5, -27, '#'))] });
  mot('tamago', '電子寵物', 'pixel', { box: [72, 88], mat: 'jelly', place: ['bottom', 'corner'], parts: [
    P('a', 'M0 -40C20 -40 32 -16 32 6C32 28 18 40 0 40C-18 40 -32 28 -32 6C-32 -16 -20 -40 0 -40Z', { g: 'r', bb: [-32, -40, 32, 40] }), P('lm-', RR(-18, -20, 36, 28, 5)), P('k', PIX(['.##.', '#..#', '####', '.##.'], 4.5, -9, -13)),
    P('b', C(-11, 22, 4.2)), P('b', C(0, 26, 4.2)), P('b', C(11, 22, 4.2))] });
  mot('handheld', '復古掌機', 'pixel', { box: [64, 96], mat: 'matte', place: ['bottom', 'corner'], parts: [
    P('gy+', RR(-27, -42, 54, 84, 8), { g: 'v', bb: [-27, -42, 27, 42] }), P('k+', RR(-21, -35, 42, 34, 4)), P('lm-', RR(-16, -30, 32, 24, 2)), P('k', 'M-18 10h4v-4h4v4h4v4h-4v4h-4v-4h-4Z'), P('r', C(10, 10, 4.2)), P('r', C(19, 4, 4.2)), P('gy', RR(-8, 30, 7, 3, 1.5)), P('gy', RR(3, 30, 7, 3, 1.5))] });
  mot('arcade', '街機搖桿', 'pixel', { box: [80, 76], mat: 'jelly', place: ['bottom', 'corner'], parts: [P('k', RR(-36, 14, 72, 18, 4)), P('s', RR(-15, -12, 5, 28, 2)), P('r', C(-12.5, -16, 9), { g: 'r', bb: [-22, -25, -3, -7] }), P('y', C(8, 22, 6)), P('bl', C(24, 22, 6))] });
  mot('retro_bar', '復古視窗', 'pixel', { box: [100, 28], mat: 'flat', place: ['top'], parts: [
    P('bl', RR(-48, -11, 96, 22, 2), { g: 'v', bb: [-48, -11, 48, 11] }), T('w', 'WARMTH.EXE', -20, 0, 10, { font: 'pixel' }),
    P('gy+', RR(18, -7, 8, 14, 1)), P('gy+', RR(28, -7, 8, 14, 1)), P('gy+', RR(38, -7, 8, 14, 1)), S('k', 'M20 3L24 3M30 -3h4v6h-4ZM40 -3L44 3M44 -3L40 3', 1)] });
  // ===== 液態玻璃
  mot('droplet', '水滴', 'liquid', { box: [52, 72], mat: 'glass', place: ['scatter', 'corner', 'top'], parts: [P('a', 'M0 -34C10 -18 22 -4 22 10C22 24 12 32 0 32C-12 32 -22 24 -22 10C-22 -4 -10 -18 0 -34Z', { g: 'r', bb: [-22, -34, 22, 32] })] });
  mot('bubble', '泡泡', 'liquid', { box: [64, 64], mat: 'glass', place: ['scatter', 'corner'], parts: [P('w', C(0, 0, 29), { o: 0.22 }), S('w', C(0, 0, 28), 1.4, { o: 0.7 }), S('w', 'M-18 -12A20 20 0 0 1 -4 -22', 3, { o: 0.85 }), P('w', C(14, 14, 3), { o: 0.6 })] });
  mot('snowflake', '冰晶', 'liquid', { box: [76, 76], mat: 'ice', place: ['scatter', 'corner', 'top'], parts: (function () { var s = ''; for (var i = 0; i < 6; i++) { var a = i * 60 * RAD, c = Math.cos(a), n = Math.sin(a); s += 'M0 0L' + f1(c * 32) + ' ' + f1(n * 32); [14, 22].forEach(function (r) { s += 'M' + f1(c * r) + ' ' + f1(n * r) + 'L' + f1(c * r + Math.cos(a + 0.75) * 8) + ' ' + f1(n * r + Math.sin(a + 0.75) * 8) + 'M' + f1(c * r) + ' ' + f1(n * r) + 'L' + f1(c * r + Math.cos(a - 0.75) * 8) + ' ' + f1(n * r + Math.sin(a - 0.75) * 8); }); } return [S('w', s, 3.4)]; })() });
  mot('blob', '果凍球', 'liquid', { box: [76, 68], mat: 'jelly', place: ['scatter', 'corner', 'bottom'], parts: [P('a', 'M-26 4C-30 -18 -8 -30 8 -26C26 -22 34 -6 28 10C22 26 2 30 -12 24C-22 20 -24 14 -26 4Z', { g: 'r', bb: [-30, -30, 34, 30] }), P('w', E(-8, -12, 9, 5), { o: 0.55, tr: [0, 0, -24] })] });
  // ===== 共用
  mot('butterfly', '蝴蝶', 'common', { box: [80, 64], mat: 'holo', place: ['corner', 'scatter', 'top'], parts: [
    P('a', 'M-2 -2C-14 -28 -40 -30 -36 -10C-34 2 -16 2 -2 -2Z', { g: 'v', bb: [-40, -30, -2, 2] }), P('a', 'M2 -2C14 -28 40 -30 36 -10C34 2 16 2 2 -2Z', { g: 'v', bb: [2, -30, 40, 2] }),
    P('b', 'M-2 2C-10 18 -28 26 -26 12C-24 4 -12 2 -2 2Z'), P('b', 'M2 2C10 18 28 26 26 12C24 4 12 2 2 2Z'), P('k', RR(-2, -14, 4, 26, 2)), S('k', 'M-1 -14Q-6 -24 -10 -26M1 -14Q6 -24 10 -26', 1)] });
  mot('note', '音符', 'common', { box: [56, 76], mat: 'metal', place: ['scatter', 'corner'], parts: [P('c', 'M-8 -32L22 -40L22 16A8 6 -20 1 1 18 8.5L18 -26L-4 -20L-4 22A8 6 -20 1 1 -8 14.5Z', { g: 'v', bb: [-20, -40, 22, 30] })] });
  mot('leaf', '葉子', 'common', { box: [48, 72], mat: 'matte', place: ['scatter', 'corner'], parts: [P('gr', 'M0 -32C16 -18 18 10 0 32C-18 10 -16 -18 0 -32Z', { g: 'v', bb: [-18, -32, 18, 32] }), S('gr-', 'M0 -28L0 30M0 -6L-9 -14M0 6L9 -2M0 16L-8 10', 1.1, { o: 0.7 })] });
  FK.MOT = M;

  // ---------------------------------------------------------------- 框飾：沿著外框排列（G：{R, w, ol(pts, nrm)}）
  function along(G, on, spacing, fn) {
    var pts = G.ol.pts, nrm = G.ol.nrm, n = pts.length, R = G.R, L = 0, i, acc = 0, idx = 0;
    var len = []; for (i = 0; i < n; i++) { var a = pts[i], b = pts[(i + 1) % n]; len.push(Math.hypot(b[0] - a[0], b[1] - a[1])); L += len[i]; }
    var step = Math.max(2, spacing), count = Math.max(1, Math.round(L / step)), each = L / count, target = 0, k = 0;
    for (i = 0; i < n && k < count; i++) {
      while (acc + len[i] >= target && k < count) {
        var t = (target - acc) / Math.max(1e-6, len[i]), p = pts[i], q = pts[(i + 1) % n], x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t, nx = nrm[i][0], ny = nrm[i][1];
        var ang = Math.atan2(y, x) / RAD, ok = on.arc === 'top' ? (ang > -160 && ang < -20) : on.arc === 'bottom' ? (ang > 20 && ang < 160) : on.arc === 'sides' ? (Math.abs(ang) > 120 || Math.abs(ang) < 60) : true;
        if (ok) { var off = on.side === 'on' ? -G.w / 2 : on.side === 'in' ? -G.w - 4 : 0; fn(x + nx * off, y + ny * off, nx, ny, k, count); }
        k++; target = k * each;
      }
      acc += len[i];
    }
  }
  function orn(id, n, o) { o.n = n; O[id] = o; }
  var O = {};
  orn('pearls', '珍珠串', { mat: 'pearl', bev: 3, draw: function (x, G, on, col) { var r = 4.6 * on.size; x.fillStyle = col(on.col); along(G, on, (r * 2 + 1.2) / Math.max(0.4, on.n), function (X, Y, nx, ny) { var o2 = on.side === 'out' ? r + 0.5 : 0; x.beginPath(); x.arc(X + nx * o2, Y + ny * o2, r, 0, TAU); x.fill(); }); } });
  orn('beads', '像素珠', { mat: 'pixel', bev: 1, draw: function (x, G, on, col) { var r = 5 * on.size; along(G, on, (r * 2 + 3) / on.n, function (X, Y, nx, ny, i) { var o2 = on.side === 'out' ? r + 1 : 0; x.fillStyle = col(i % 2 ? on.col : on.col2); x.fillRect(X + nx * o2 - r, Y + ny * o2 - r, r * 2, r * 2); }); } });
  orn('studs', '寶石鑲嵌', { mat: 'crystal', bev: 2.4, draw: function (x, G, on, col) { var r = 4 * on.size; along(G, on, 24 / on.n, function (X, Y, nx, ny, i) { x.fillStyle = col(i % 2 ? on.col : on.col2); x.save(); x.translate(X - nx * (on.side === 'on' ? 0 : -r), Y - ny * (on.side === 'on' ? 0 : -r)); x.rotate(Math.atan2(ny, nx) + Math.PI / 4); x.beginPath(); x.moveTo(0, -r * 1.3); x.lineTo(r * 1.3, 0); x.lineTo(0, r * 1.3); x.lineTo(-r * 1.3, 0); x.closePath(); x.fill(); x.restore(); }); } });
  orn('lace', '蕾絲花邊', { mat: 'lace', bev: 1.4, draw: function (x, G, on, col) {
    var r = 7 * on.size; x.fillStyle = col(on.col);
    along(G, on, r * 1.45 / on.n, function (X, Y, nx, ny) { x.beginPath(); x.arc(X + nx * r * 0.35, Y + ny * r * 0.35, r, 0, TAU); x.fill(); });
    x.globalCompositeOperation = 'destination-out';
    along(G, on, r * 1.45 / on.n, function (X, Y, nx, ny) { x.beginPath(); x.arc(X + nx * r * 0.75, Y + ny * r * 0.75, r * 0.26, 0, TAU); x.fill(); x.beginPath(); x.arc(X + nx * r * 1.12, Y + ny * r * 1.12, r * 0.12, 0, TAU); x.fill(); });
    x.globalCompositeOperation = 'source-over'; } });
  orn('thorns', '荊棘', { mat: 'velvet', bev: 1.6, draw: function (x, G, on, col) {
    x.strokeStyle = col(on.col); x.fillStyle = col(on.col); x.lineWidth = 2.6 * on.size; x.lineCap = 'round';
    var pts = []; along(G, on, 3, function (X, Y, nx, ny, i) { var w = Math.sin(i * 0.35) * 4 * on.size + 3; pts.push([X + nx * w, Y + ny * w, nx, ny, i]); });
    x.beginPath(); pts.forEach(function (p, i) { x[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); if (on.arc === 'full') x.closePath(); x.stroke();
    pts.forEach(function (p) { if (p[4] % Math.max(3, Math.round(7 / on.n))) return; var s = p[4] % 2 ? 1 : -1, tx = -p[3], ty = p[2]; x.beginPath(); x.moveTo(p[0] - tx * 2.4, p[1] - ty * 2.4); x.lineTo(p[0] + p[2] * 9 * s * on.size + tx * 3, p[1] + p[3] * 9 * s * on.size + ty * 3); x.lineTo(p[0] + tx * 2.4, p[1] + ty * 2.4); x.fill(); }); } });
  orn('drips', '奶油滴落', { mat: 'ceramic', bev: 3, draw: function (x, G, on, col) {
    var r = 6 * on.size; x.fillStyle = col(on.col);
    along(G, Object.assign({}, on, { arc: on.arc === 'full' ? 'top' : on.arc }), r * 1.6 / on.n, function (X, Y, nx, ny, i) { x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill(); var h = (6 + U.hash(i * 31 + 7) * 16) * on.size; if (U.hash(i * 17 + 3) > 0.45) { x.beginPath(); x.moveTo(X - r * 0.55, Y); x.lineTo(X - nx * h - r * 0.4 * -ny * 0, Y - ny * h); x.arc(X - nx * h, Y - ny * h, r * 0.55, 0, TAU); x.lineTo(X + r * 0.55, Y); x.fill(); x.beginPath(); x.arc(X - nx * h, Y - ny * h, r * 0.55, 0, TAU); x.fill(); x.fillRect(Math.min(X, X - nx * h) - r * 0.5, Math.min(Y, Y - ny * h), Math.abs(nx * h) + r, Math.abs(ny * h)); } }); } });
  orn('hud', 'HUD 刻度', { mat: 'flat', ring: 1, draw: function (x, G, on, col) {
    x.strokeStyle = col(on.col); x.lineCap = 'butt';
    along(G, on, 6 / on.n, function (X, Y, nx, ny, i, n) { var long = i % 8 === 0, L2 = (long ? 9 : 4) * on.size, o2 = on.side === 'in' ? -2 : 3; x.lineWidth = long ? 2 : 1.2; x.globalAlpha = long ? 1 : 0.7; x.beginPath(); x.moveTo(X + nx * o2, Y + ny * o2); x.lineTo(X + nx * (o2 + L2), Y + ny * (o2 + L2)); x.stroke(); });
    x.globalAlpha = 1; x.lineWidth = 3; [45, 135, 225, 315].forEach(function (d) { var a = d * RAD, r = G.R + 16 * on.size; x.beginPath(); x.arc(0, 0, r, a - 0.18, a + 0.18); x.stroke(); }); } });
  orn('plates', '機械裝甲', { mat: 'metal', bev: 2.6, draw: function (x, G, on, col) {
    var seg = 26 / on.n, w = 9 * on.size;
    along(G, on, seg, function (X, Y, nx, ny, i) { var tx = -ny, ty = nx, l = seg * 0.42, o2 = on.side === 'out' ? 1 : -w; x.fillStyle = col(i % 3 ? on.col : on.col2); x.beginPath(); x.moveTo(X + nx * o2 - tx * l, Y + ny * o2 - ty * l); x.lineTo(X + nx * o2 + tx * l, Y + ny * o2 + ty * l); x.lineTo(X + nx * (o2 + w) + tx * l * 0.8, Y + ny * (o2 + w) + ty * l * 0.8); x.lineTo(X + nx * (o2 + w) - tx * l * 0.8, Y + ny * (o2 + w) - ty * l * 0.8); x.closePath(); x.fill(); x.fillStyle = col('k+'); x.beginPath(); x.arc(X + nx * (o2 + w / 2), Y + ny * (o2 + w / 2), 1.4, 0, TAU); x.fill(); }); } });
  orn('circuit', '電路', { mat: 'flat', draw: function (x, G, on, col) {
    x.strokeStyle = col(on.col); x.fillStyle = col(on.col); x.lineWidth = 1.5;
    along(G, on, 16 / on.n, function (X, Y, nx, ny, i) { if (U.hash(i * 13) < 0.35) return; var l1 = (6 + U.hash(i * 7) * 14) * on.size, tx = -ny, ty = nx, s = U.hash(i * 5) > 0.5 ? 1 : -1, l2 = 6 * on.size; var ax = X + nx * l1, ay = Y + ny * l1, bx = ax + tx * l2 * s + nx * 4, by = ay + ty * l2 * s + ny * 4; x.beginPath(); x.moveTo(X + nx * 2, Y + ny * 2); x.lineTo(ax, ay); x.lineTo(bx, by); x.stroke(); x.beginPath(); x.arc(bx, by, 2.2, 0, TAU); x.fill(); }); } });
  var ZOD = [[[-1, 0.4], [-0.3, -0.1], [0.4, -0.2], [0.9, 0.1]], [[-1, -0.6], [-0.2, 0.1], [0.3, 0.3], [0.9, -0.5], [0.3, 0.3], [0, 0.8]], [[-0.6, -0.9], [-0.6, 0.9], [0.5, -0.9], [0.5, 0.9]], [[0, -0.8], [0, 0.1], [-0.7, 0.8], [0, 0.1], [0.7, 0.8]], [[0.8, 0.6], [0.2, 0.2], [0.3, -0.4], [-0.2, -0.8], [-0.6, -0.3], [-0.9, 0.5]], [[-0.9, -0.6], [-0.3, -0.2], [0.1, 0.4], [0.7, 0.2], [0.1, 0.4], [-0.2, 0.9]],
    [[-0.9, 0.5], [-0.4, -0.3], [0.4, -0.3], [0.9, 0.5], [0.4, -0.3], [0, -0.9]], [[-0.9, -0.7], [-0.4, -0.3], [0, 0.2], [0.3, 0.7], [0.8, 0.6], [0.9, 0.2]], [[-0.8, 0.4], [-0.3, -0.2], [0.3, -0.2], [0.8, 0.4], [0.3, 0.6], [-0.3, 0.6], [-0.8, 0.4]], [[-0.9, -0.4], [0.9, -0.6], [0.3, 0.7], [-0.9, -0.4]], [[-0.9, 0], [-0.5, -0.4], [-0.1, 0], [0.3, -0.4], [0.7, 0], [0.9, 0.5]], [[-0.9, -0.8], [-0.2, 0.2], [0.9, 0.8], [0.6, 0.4], [-0.2, 0.2]]];
  orn('constellations', '十二星座', { mat: 'flat', draw: function (x, G, on, col) {
    var n = 12; for (var i = 0; i < n; i++) { var a = -Math.PI / 2 + TAU * i / n, r = G.R + 17 * on.size, cx = Math.cos(a) * r, cy = Math.sin(a) * r, s = 8 * on.size, z = ZOD[i];
      x.strokeStyle = col(on.col2); x.globalAlpha = 0.6; x.lineWidth = 0.9; x.beginPath(); z.forEach(function (p, k) { x[k ? 'lineTo' : 'moveTo'](cx + p[0] * s, cy + p[1] * s); }); x.stroke(); x.globalAlpha = 1; x.fillStyle = col(on.col);
      z.forEach(function (p, k) { x.beginPath(); x.arc(cx + p[0] * s, cy + p[1] * s, k % 2 ? 1.4 : 2, 0, TAU); x.fill(); }); } } });
  orn('phases', '月相', { mat: 'pearl', bev: 2.2, draw: function (x, G, on, col) {
    var n = 9, r = 6 * on.size; for (var i = 0; i < n; i++) { var a = (-160 + 140 * i / (n - 1)) * RAD, R2 = G.R + r + 5, cx = Math.cos(a) * R2, cy = Math.sin(a) * R2, ph = i / (n - 1);
      x.fillStyle = col(on.col); x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(cx + (ph - 0.5) * 2.2 * r * 1.2, cy, r * 0.96, 0, TAU); if (ph !== 0.5) x.fill(); x.globalCompositeOperation = 'source-over'; } } });
  orn('ticks', '羅盤刻度', { mat: 'metal', bev: 1.2, ring: 1, draw: function (x, G, on, col) { x.strokeStyle = col(on.col); along(G, Object.assign({}, on, { side: 'on' }), 5 / on.n, function (X, Y, nx, ny, i) { var long = i % 6 === 0, L2 = (long ? G.w * 0.6 : G.w * 0.3); x.lineWidth = long ? 1.8 : 1; x.beginPath(); x.moveTo(X - nx * L2 / 2, Y - ny * L2 / 2); x.lineTo(X + nx * L2 / 2, Y + ny * L2 / 2); x.stroke(); }); } });
  orn('filigree', '雕花', { mat: 'metal', bev: 1.6, draw: function (x, G, on, col) {
    x.strokeStyle = col(on.col); x.lineWidth = 2 * on.size; x.lineCap = 'round';
    along(G, on, 22 / on.n, function (X, Y, nx, ny, i) { var tx = -ny, ty = nx, s = 7 * on.size, b = on.side === 'out' ? 2 : -s * 2; x.beginPath(); x.moveTo(X + nx * b - tx * s, Y + ny * b - ty * s); x.bezierCurveTo(X + nx * (b + s * 1.6) - tx * s, Y + ny * (b + s * 1.6) - ty * s, X + nx * (b + s * 1.6) + tx * s * 0.2, Y + ny * (b + s * 1.6) + ty * s * 0.2, X + nx * (b + s * 0.7) + tx * s * 0.1, Y + ny * (b + s * 0.7) + ty * s * 0.1); x.stroke(); x.beginPath(); x.moveTo(X + nx * b + tx * s, Y + ny * b + ty * s); x.bezierCurveTo(X + nx * (b + s * 1.6) + tx * s, Y + ny * (b + s * 1.6) + ty * s, X + nx * (b + s * 1.6) - tx * s * 0.2, Y + ny * (b + s * 1.6) - ty * s * 0.2, X + nx * (b + s * 0.7) - tx * s * 0.1, Y + ny * (b + s * 0.7) - ty * s * 0.1); x.stroke(); }); } });
  orn('brush', '水墨筆觸', { mat: 'paper', bev: 1, draw: function (x, G, on, col) {
    var pts = G.ol.pts, nrm = G.ol.nrm, n = pts.length, c = col(on.col);
    for (var k = 0; k < 26; k++) { var o2 = (U.hash(k * 3) - 0.3) * 14 * on.size + 4, a0 = Math.floor(U.hash(k * 7) * n * 0.2), a1 = n - Math.floor(U.hash(k * 11) * n * 0.3); x.strokeStyle = c; x.globalAlpha = 0.12 + U.hash(k * 5) * 0.35; x.lineWidth = 0.8 + U.hash(k * 13) * 3.5 * on.size; x.beginPath(); for (var i = a0; i < a1; i += 3) { var p = pts[i], q = nrm[i], j = Math.sin(i * 0.05 + k) * 1.4; x[i === a0 ? 'moveTo' : 'lineTo'](p[0] + q[0] * (o2 + j), p[1] + q[1] * (o2 + j)); } x.stroke(); }
    x.globalAlpha = 1; } });
  orn('petals', '落英', { mat: 'silk', bev: 1.6, draw: function (x, G, on, col) {
    var pp = new Path2D('M0 -7C4 -7 6 -3 5 1C3 5 1 7 0 5C-1 7 -3 5 -5 1C-6 -3 -4 -7 0 -7Z');
    along(G, on, 18 / on.n, function (X, Y, nx, ny, i) { var o2 = (U.hash(i * 9) * 10 - 2) * on.size + (on.side === 'out' ? 6 : 0); x.save(); x.translate(X + nx * o2, Y + ny * o2); x.rotate(U.hash(i * 3) * TAU); x.scale(on.size * (0.8 + U.hash(i) * 0.5), on.size * (0.8 + U.hash(i) * 0.5)); x.fillStyle = col(i % 3 ? on.col : on.col2); x.fill(pp); x.restore(); }); } });
  orn('rope', '注連繩', { mat: 'silk', bev: 1.6, draw: function (x, G, on, col) {
    var w = 6 * on.size; x.lineCap = 'round';
    along(G, on, w * 0.9, function (X, Y, nx, ny, i) { var tx = -ny, ty = nx, o2 = on.side === 'out' ? w / 2 + 1 : 0; x.strokeStyle = col(i % 2 ? on.col : on.col2); x.lineWidth = w * 0.62; x.beginPath(); x.moveTo(X + nx * (o2 - w / 2) - tx * w * 0.4, Y + ny * (o2 - w / 2) - ty * w * 0.4); x.lineTo(X + nx * (o2 + w / 2) + tx * w * 0.4, Y + ny * (o2 + w / 2) + ty * w * 0.4); x.stroke(); }); } });
  orn('chain', '鍊條', { mat: 'metal', bev: 1.4, draw: function (x, G, on, col) { var l = 8 * on.size; x.strokeStyle = col(on.col); x.lineWidth = 2.2 * on.size; along(G, on, l * 1.3, function (X, Y, nx, ny, i) { var o2 = on.side === 'out' ? l * 0.5 + 1 : 0; x.save(); x.translate(X + nx * o2, Y + ny * o2); x.rotate(Math.atan2(ny, nx) + (i % 2 ? 0 : Math.PI / 2)); x.beginPath(); x.ellipse(0, 0, l * 0.75, l * 0.4, 0, 0, TAU); x.stroke(); x.restore(); }); } });
  orn('spikes', '尖刺', { mat: 'metal', bev: 1.6, draw: function (x, G, on, col) { var h = 10 * on.size; x.fillStyle = col(on.col); along(G, on, 15 / on.n, function (X, Y, nx, ny, i) { var tx = -ny, ty = nx, hh = h * (i % 2 ? 0.65 : 1); x.beginPath(); x.moveTo(X - tx * 4, Y - ty * 4); x.lineTo(X + nx * hh, Y + ny * hh); x.lineTo(X + tx * 4, Y + ty * 4); x.fill(); }); } });
  orn('dots', '圓點', { mat: 'jelly', bev: 1.6, draw: function (x, G, on, col) { along(G, on, 13 / on.n, function (X, Y, nx, ny, i) { var r = (i % 2 ? 2.4 : 3.6) * on.size, o2 = on.side === 'out' ? 8 * on.size : 0; x.fillStyle = col(i % 2 ? on.col2 : on.col); x.beginPath(); x.arc(X + nx * o2, Y + ny * o2, r, 0, TAU); x.fill(); }); } });
  orn('sparkles', '星點', { mat: 'crystal', bev: 1.2, draw: function (x, G, on, col) { along(G, on, 20 / on.n, function (X, Y, nx, ny, i) { var r = (3 + U.hash(i * 7) * 5) * on.size, o2 = (6 + U.hash(i * 3) * 14) * on.size; x.fillStyle = col(i % 3 ? on.col : on.col2); var cx = X + nx * o2, cy = Y + ny * o2; x.beginPath(); x.moveTo(cx, cy - r); x.quadraticCurveTo(cx, cy, cx + r, cy); x.quadraticCurveTo(cx, cy, cx, cy + r); x.quadraticCurveTo(cx, cy, cx - r, cy); x.quadraticCurveTo(cx, cy, cx, cy - r); x.fill(); }); } });
  orn('leaves', '葉環', { mat: 'matte', bev: 1.6, draw: function (x, G, on, col) { var lp = new Path2D('M0 -8C5 -5 6 3 0 8C-6 3 -5 -5 0 -8Z'); along(G, on, 11 / on.n, function (X, Y, nx, ny, i) { var o2 = on.side === 'out' ? 5 : 0; x.save(); x.translate(X + nx * o2, Y + ny * o2); x.rotate(Math.atan2(ny, nx) + (i % 2 ? 0.9 : -0.9) + Math.PI / 2); x.scale(on.size, on.size * 1.1); x.fillStyle = col(i % 2 ? on.col : on.col2); x.fill(lp); x.restore(); }); } });
  orn('bubbles', '氣泡', { mat: 'glass', bev: 2, draw: function (x, G, on, col) { along(G, on, 16 / on.n, function (X, Y, nx, ny, i) { var r = (2 + U.hash(i * 5) * 6) * on.size, o2 = (r + 2 + U.hash(i * 9) * 16) * (on.side === 'out' ? 1 : 0.3); x.fillStyle = col(on.col); x.beginPath(); x.arc(X + nx * o2, Y + ny * o2, r, 0, TAU); x.fill(); }); } });
  orn('clouds', '祥雲邊', { mat: 'metal', bev: 2, draw: function (x, G, on, col) { x.fillStyle = col(on.col); along(G, Object.assign({}, on, { arc: on.arc === 'full' ? 'bottom' : on.arc }), 24 / on.n, function (X, Y, nx, ny, i) { var s = 7 * on.size; [[-1, 0, 1], [0, -0.6, 1.25], [1, 0, 1]].forEach(function (c) { x.beginPath(); x.arc(X + nx * (s * 0.9 + c[1] * s) + (-ny) * c[0] * s, Y + ny * (s * 0.9 + c[1] * s) + nx * c[0] * s, s * 0.62 * c[2], 0, TAU); x.fill(); }); }); } });
  FK.ORN = O;

  // ---------------------------------------------------------------- 框體花紋（畫滿整片，之後只留下框體範圍）
  var PT = {};
  function pat(id, n, draw) { PT[id] = { n: n, draw: draw }; }
  function grid(step, fn) { for (var y = -270; y <= 270; y += step) for (var x = -270; x <= 270; x += step) fn(x, y); }
  pat('seigaiha', '青海波', function (x, G, c, s) { var r = 12 * s; x.strokeStyle = c; x.lineWidth = 1.4; for (var row = -24; row <= 24; row++) for (var col = -24; col <= 24; col++) { var cx = col * r * 2 + (row % 2 ? r : 0), cy = row * r * 0.9; if (Math.abs(cx) > 280 || Math.abs(cy) > 280) continue; for (var k = 1; k <= 3; k++) { x.beginPath(); x.arc(cx, cy, r * k / 3, Math.PI, TAU); x.stroke(); } } });
  pat('asanoha', '麻葉', function (x, G, c, s) { var r = 14 * s; x.strokeStyle = c; x.lineWidth = 1.1; for (var row = -14; row <= 14; row++) for (var col = -14; col <= 14; col++) { var cx = col * r * 1.732 + (row % 2 ? r * 0.866 : 0), cy = row * r * 1.5; if (Math.abs(cx) > 290 || Math.abs(cy) > 290) continue; for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3 + Math.PI / 6; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.stroke(); } } });
  pat('shippo', '七寶', function (x, G, c, s) { var r = 10 * s; x.strokeStyle = c; x.lineWidth = 1.2; grid(r * 2, function (X, Y) { x.beginPath(); x.arc(X, Y, r * 1.42, 0, TAU); x.stroke(); }); });
  pat('ichimatsu', '市松', function (x, G, c, s) { var q = 10 * s; x.fillStyle = c; grid(q, function (X, Y) { if ((Math.round(X / q) + Math.round(Y / q)) % 2 === 0) x.fillRect(X, Y, q, q); }); });
  pat('qinghua', '青花纏枝', function (x, G, c, s) { var q = 34 * s; x.strokeStyle = c; x.fillStyle = c; x.lineWidth = 1.6; grid(q, function (X, Y) { x.beginPath(); x.arc(X, Y, q * 0.28, 0.2, 5.4); x.stroke(); x.beginPath(); x.arc(X + q * 0.42, Y + q * 0.08, q * 0.16, 2.6, 7.6); x.stroke(); for (var i = 0; i < 5; i++) { var a = i * TAU / 5; x.beginPath(); x.ellipse(X + Math.cos(a) * q * 0.09, Y + Math.sin(a) * q * 0.09, q * 0.07, q * 0.035, a, 0, TAU); x.fill(); } }); });
  pat('lattice', '回紋', function (x, G, c, s) { var q = 14 * s; x.strokeStyle = c; x.lineWidth = 1.6; grid(q, function (X, Y) { x.beginPath(); x.moveTo(X, Y + q); x.lineTo(X, Y); x.lineTo(X + q * 0.8, Y); x.lineTo(X + q * 0.8, Y + q * 0.6); x.lineTo(X + q * 0.3, Y + q * 0.6); x.lineTo(X + q * 0.3, Y + q * 0.3); x.stroke(); }); });
  pat('stripes', '斜紋', function (x, G, c, s) { x.strokeStyle = c; x.lineWidth = 4 * s; for (var i = -40; i <= 40; i++) { x.beginPath(); x.moveTo(i * 12 * s - 300, -300); x.lineTo(i * 12 * s + 300, 300); x.stroke(); } });
  pat('dots', '波點', function (x, G, c, s) { var q = 11 * s; x.fillStyle = c; grid(q, function (X, Y) { x.beginPath(); x.arc(X + ((Math.round(Y / q) % 2) ? q / 2 : 0), Y, 2.2 * s, 0, TAU); x.fill(); }); });
  pat('plaid', '格紋', function (x, G, c, s) { x.fillStyle = c; var q = 22 * s; for (var i = -30; i <= 30; i++) { x.globalAlpha = 0.5; x.fillRect(i * q, -300, q * 0.3, 600); x.fillRect(-300, i * q, 600, q * 0.3); x.globalAlpha = 0.9; x.fillRect(i * q + q * 0.45, -300, 1, 600); x.fillRect(-300, i * q + q * 0.45, 600, 1); } x.globalAlpha = 1; });
  pat('hexgrid', '蜂巢網格', function (x, G, c, s) { var r = 9 * s; x.strokeStyle = c; x.lineWidth = 1; for (var row = -22; row <= 22; row++) for (var col = -22; col <= 22; col++) { var cx = col * r * 1.732 + (row % 2 ? r * 0.866 : 0), cy = row * r * 1.5; if (Math.abs(cx) > 280 || Math.abs(cy) > 280) continue; x.beginPath(); for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3 + Math.PI / 6; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); x.stroke(); } });
  pat('circuit', '電路板', function (x, G, c, s) { var q = 16 * s; x.strokeStyle = c; x.fillStyle = c; x.lineWidth = 1.2; grid(q, function (X, Y) { var h = U.hash(Math.round(X * 7 + Y * 13)); if (h < 0.4) return; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + (h > 0.7 ? q : 0), Y + (h > 0.7 ? 0 : q)); x.stroke(); if (h > 0.85) { x.beginPath(); x.arc(X, Y, 1.8, 0, TAU); x.fill(); } }); });
  pat('stars', '星空', function (x, G, c, s) { x.fillStyle = c; for (var i = 0; i < 900; i++) { var X = (U.hash(i * 3) - 0.5) * 540, Y = (U.hash(i * 7 + 1) - 0.5) * 540, r = (0.5 + U.hash(i * 11) * 1.6) * s; x.globalAlpha = 0.4 + U.hash(i * 5) * 0.6; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill(); } x.globalAlpha = 1; });
  pat('damask', '錦緞', function (x, G, c, s) { var q = 26 * s; x.fillStyle = c; grid(q, function (X, Y) { var o = (Math.round(Y / q) % 2) ? q / 2 : 0; x.beginPath(); x.moveTo(X + o, Y - q * 0.32); x.quadraticCurveTo(X + o + q * 0.2, Y, X + o, Y + q * 0.32); x.quadraticCurveTo(X + o - q * 0.2, Y, X + o, Y - q * 0.32); x.fill(); x.beginPath(); x.arc(X + o, Y, q * 0.06, 0, TAU); x.fill(); }); });
  FK.PAT = PT;
})();

/* WEATHER BOTTLE｜天氣瓶 — 六款瓶身的造型（os/weather-bottle/wb-shapes.js，window.WBShapes）
   3D（wb-3d.js）和 2D（wb-2d.js）共用同一份輪廓：一條由下往上的 [半徑, 高度] 曲線，3D 拿去旋轉成玻璃，2D 拿去畫剪影。
   單位：瓶身最寬處的半徑大約是 1。裡面的小世界站在 ground.y，四周是水面 waterY，天空一路到 skyTop。 */
(function (root, factory) {
  var S = factory();
  if (typeof module === 'object' && module.exports) module.exports = S;
  if (root) root.WBShapes = S;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  var WALL = 0.045;
  // 控制點 → 平滑曲線（Catmull-Rom），每段切 n 份
  function smooth(P, n) {
    var out = [], i, j;
    for (i = 0; i < P.length - 1; i++) {
      var p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      for (j = 0; j < n; j++) {
        var t = j / n, t2 = t * t, t3 = t2 * t;
        out.push([
          Math.max(0, 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)),
          0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
        ]);
      }
    }
    out.push(P[P.length - 1].slice());
    return out;
  }
  var DEF = {
    // 經典圓形瓶：圓肚、短頸、瓶口一圈唇邊，軟木塞
    classic: {
      ctrl: [[0, -0.93], [0.42, -0.93], [0.64, -0.86], [0.82, -0.68], [0.95, -0.42], [1.0, -0.1], [0.985, 0.2], [0.9, 0.5], [0.74, 0.74], [0.54, 0.9], [0.4, 0.99], [0.345, 1.07], [0.335, 1.2], [0.385, 1.25], [0.395, 1.3], [0.355, 1.335], [0.29, 1.335]],
      waterY: -0.5, ground: { y: -0.36, r: 0.72 }, skyTop: 1.0, fade: [0.86, 1.12], clouds: [0.22, 0.62], sun: [0.2, 0.62], moon: [0.3, 0.5], top: 1.56, bottom: -0.93,
      tint: [0.86, 0.94, 1.0], tintA: 0.07, cap: 'cork', neck: { r: 0.335, y: 1.12, top: 1.335 }
    },
    // 心願瓶：細長的小瓶
    wish: {
      ctrl: [[0, -1.14], [0.36, -1.14], [0.5, -1.09], [0.57, -0.94], [0.58, -0.6], [0.58, 0.1], [0.58, 0.55], [0.54, 0.76], [0.43, 0.9], [0.32, 0.99], [0.295, 1.08], [0.29, 1.2], [0.345, 1.25], [0.35, 1.3], [0.315, 1.335], [0.25, 1.335]],
      waterY: -0.78, ground: { y: -0.66, r: 0.44 }, skyTop: 0.98, fade: [0.8, 1.1], clouds: [0.1, 0.62], sun: [0.1, 0.56], moon: [0.3, 0.4], top: 1.6, bottom: -1.14,
      tint: [0.9, 0.97, 1.0], tintA: 0.06, cap: 'wish', neck: { r: 0.29, y: 1.12, top: 1.335 }
    },
    // 暗夜魔藥瓶：錐形瓶身、細頸、水晶瓶塞
    potion: {
      ctrl: [[0, -0.98], [0.5, -0.98], [0.82, -0.91], [0.98, -0.72], [1.0, -0.52], [0.92, -0.24], [0.7, 0.14], [0.45, 0.5], [0.27, 0.78], [0.215, 0.95], [0.21, 1.18], [0.29, 1.25], [0.3, 1.3], [0.27, 1.33], [0.2, 1.33]],
      waterY: -0.6, ground: { y: -0.47, r: 0.7 }, skyTop: 0.86, fade: [0.62, 1.0], clouds: [-0.08, 0.34], sun: [0.14, 0.3], top: 1.72, bottom: -0.98,
      tint: [0.74, 0.66, 1.0], tintA: 0.2, cap: 'crystal', neck: { r: 0.21, y: 1.1, top: 1.33 }
    },
    // 奶油小熊瓶：矮胖的罐子、奶油色的蓋子上有兩隻耳朵
    bear: {
      ctrl: [[0, -0.96], [0.55, -0.96], [0.86, -0.89], [0.99, -0.64], [1.0, -0.2], [0.985, 0.18], [0.9, 0.46], [0.75, 0.62], [0.655, 0.7], [0.65, 0.78], [0.6, 0.8]],
      waterY: -0.56, ground: { y: -0.42, r: 0.74 }, skyTop: 0.7, fade: [0.74, 0.86], clouds: [0.06, 0.4], sun: [0.24, 0.34], top: 1.4, bottom: -0.96,
      tint: [1.0, 0.96, 0.9], tintA: 0.07, cap: 'bear', neck: { r: 0.65, y: 0.74, top: 0.8 }
    },
    // 日式風鈴瓶：玻璃鐘形，底下掛著舌片與短冊
    furin: {
      ctrl: [[0, -0.56], [0.58, -0.56], [0.8, -0.57], [0.855, -0.5], [0.82, -0.36], [0.9, -0.08], [0.955, 0.22], [0.9, 0.55], [0.73, 0.82], [0.46, 0.99], [0.2, 1.06], [0.1, 1.1], [0, 1.1]],
      waterY: -0.36, ground: { y: -0.25, r: 0.6 }, skyTop: 1.02, fade: [0.96, 1.12], clouds: [0.3, 0.66], sun: [0.18, 0.64], top: 1.46, bottom: -1.86,
      tint: [0.88, 0.98, 0.98], tintA: 0.07, cap: 'furin', neck: { r: 0.1, y: 1.1, top: 1.1 }, hangs: true
    },
    // 星辰沙漏瓶：上下兩顆玻璃球，中間細腰
    hourglass: {
      ctrl: [[0, -1.2], [0.3, -1.2], [0.5, -1.12], [0.61, -0.9], [0.63, -0.62], [0.57, -0.36], [0.37, -0.15], [0.15, -0.035], [0.1, 0], [0.15, 0.035], [0.37, 0.15], [0.57, 0.36], [0.63, 0.62], [0.61, 0.9], [0.5, 1.12], [0.3, 1.2], [0, 1.2]],
      waterY: -0.92, ground: { y: -0.82, r: 0.4 }, skyTop: 1.16, fade: [1.3, 1.4], clouds: [0.5, 0.88], sun: [0.16, 0.74], top: 1.4, bottom: -1.4,
      tint: [1.0, 0.95, 0.84], tintA: 0.06, cap: 'hourglass', neck: { r: 0.1, y: 0, top: 0 }, wide: 0.82
    }
  };
  var cache = {};
  function get(id) {
    if (cache[id]) return cache[id];
    var d = DEF[id] || DEF.classic, prof = smooth(d.ctrl, 6), rMax = 0, i;
    for (i = 0; i < prof.length; i++) rMax = Math.max(rMax, prof[i][0]);
    // 這個高度的瓶內半徑（同一個高度有好幾段時取最寬的）
    function rIn(y) {
      var best = 0;
      for (var k = 0; k < prof.length - 1; k++) {
        var a = prof[k], b = prof[k + 1], lo = Math.min(a[1], b[1]), hi = Math.max(a[1], b[1]);
        if (y < lo - 1e-6 || y > hi + 1e-6) continue;
        var t = hi - lo < 1e-6 ? 1 : (y - a[1]) / (b[1] - a[1]), r = a[0] + (b[0] - a[0]) * Math.max(0, Math.min(1, t));
        if (hi - lo < 1e-6) r = Math.max(a[0], b[0]);
        if (r > best) best = r;
      }
      return Math.max(0, best - WALL);
    }
    var o = { id: DEF[id] ? id : 'classic', prof: prof, rMax: Math.max(rMax, d.wide || 0), rIn: rIn, wall: WALL };
    for (var k2 in d) if (k2 !== 'ctrl') o[k2] = d[k2];
    cache[id] = o;
    return o;
  }
  return { get: get, ids: Object.keys(DEF), WALL: WALL };
});

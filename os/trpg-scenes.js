/* TRPG 跑團大廳：場景美術（2.5D 分層 SVG）
 *
 * 全部用程式畫，不用任何外部圖片：
 *   render(art, { mood, seed, sign, figure, time, focus }) → { back, front, vp:[x,y], light }
 *     back：遠景（牆、地板、天花板、窗、座位……）；front：近景（離鏡頭近的吊環、扶手、桌緣），視差時動得比較多
 *     vp：消失點（1000×600 座標），異常侵蝕的黑暗從這裡長出來
 *   bust(npc, { on }) → 人物半身剪影（依外觀描述選髮型、帽子、制服領子、兔耳、影子……）
 * 座標系固定 1000×600；外層容器保持同樣比例（cover 裁切），熱點用同一套座標。
 * iPad：沒有 SVG 濾鏡、沒有 backdrop-filter；光暈都用放射漸層。
 */
(function (G) {
  'use strict';
  var N = 0;
  function uid() { N = (N + 1) % 1e6; return 'tsc' + N.toString(36); }
  function rng(seed) { var a = (seed >>> 0) || 1; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function r1(n) { return Math.round(n * 10) / 10; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pts(a) { var s = ''; for (var i = 0; i < a.length; i++) s += (i ? ' ' : '') + r1(a[i][0]) + ',' + r1(a[i][1]); return s; }
  function poly(a, fill, x) { return '<polygon points="' + pts(a) + '" fill="' + fill + '"' + (x ? ' ' + x : '') + '/>'; }
  function rect(x, y, w, h, fill, x2) { return '<rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(w) + '" height="' + r1(h) + '" fill="' + fill + '"' + (x2 ? ' ' + x2 : '') + '/>'; }
  function circ(cx, cy, r, fill, x) { return '<circle cx="' + r1(cx) + '" cy="' + r1(cy) + '" r="' + r1(r) + '" fill="' + fill + '"' + (x ? ' ' + x : '') + '/>'; }
  function ell(cx, cy, rx, ry, fill, x) { return '<ellipse cx="' + r1(cx) + '" cy="' + r1(cy) + '" rx="' + r1(rx) + '" ry="' + r1(ry) + '" fill="' + fill + '"' + (x ? ' ' + x : '') + '/>'; }
  function line(a, b, stroke, w, x) { return '<line x1="' + r1(a[0]) + '" y1="' + r1(a[1]) + '" x2="' + r1(b[0]) + '" y2="' + r1(b[1]) + '" stroke="' + stroke + '" stroke-width="' + r1(w) + '"' + (x ? ' ' + x : '') + '/>'; }
  function path(d, fill, x) { return '<path d="' + d + '" fill="' + fill + '"' + (x ? ' ' + x : '') + '/>'; }
  function stops(a) { return a.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>'; }).join(''); }
  function lin(id, x1, y1, x2, y2, st, user) { return '<linearGradient id="' + id + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"' + (user ? ' gradientUnits="userSpaceOnUse"' : '') + '>' + stops(st) + '</linearGradient>'; }
  function rad(id, cx, cy, r, st, user) { return '<radialGradient id="' + id + '" cx="' + cx + '" cy="' + cy + '" r="' + r + '"' + (user ? ' gradientUnits="userSpaceOnUse"' : '') + '>' + stops(st) + '</radialGradient>'; }
  function svg(defs, body, cls) { return '<svg class="' + (cls || '') + '" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><defs>' + defs + '</defs>' + body + '</svg>'; }
  // 顏色
  function hx(c) { c = String(c).replace('#', ''); return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)]; }
  function mix(a, b, t) { var A = hx(a), B = hx(b); return '#' + [0, 1, 2].map(function (i) { var v = Math.max(0, Math.min(255, Math.round(A[i] + (B[i] - A[i]) * t))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function dk(a, t) { return mix(a, '#000000', t); }
  function lt(a, t) { return mix(a, '#ffffff', t); }
  function pick(R, a) { return a[Math.floor(R() * a.length) % a.length]; }

  // 一點透視：X 左右（公尺）、Y 上下（往下為正）、z 深度
  function cam(F, VX, VY) {
    var P = function (X, Y, z) { return [VX + X * F / z, VY + Y * F / z]; };
    return {
      P: P,
      wq: function (X, y1, y2, z1, z2) { return [P(X, y1, z1), P(X, y1, z2), P(X, y2, z2), P(X, y2, z1)]; },     // 側牆上的四邊形
      hq: function (Y, x1, x2, z1, z2) { return [P(x1, Y, z1), P(x2, Y, z1), P(x2, Y, z2), P(x1, Y, z2)]; },     // 地板／天花板上的四邊形
      zq: function (x1, y1, x2, y2, z) { return [P(x1, y1, z), P(x2, y1, z), P(x2, y2, z), P(x1, y2, z)]; },     // 正對鏡頭
      sw: function (z, w) { return Math.max(0.5, w * F / z); }
    };
  }

  // ═════════════════════ 電車車廂 ═════════════════════
  var TRAIN = {
    night: { wall: '#4f6158', ceil: '#6b7d73', cove: '#55675d', floor: '#262e2a', seat: '#7c2a2c', glass: '#09110e', frame: '#8a9a90', door: '#46564e', light: '#effff4', ring: '#b8c4bd', fog: '#0b1411', fogA: 0.86, ad: '#c9d2c8', amb: '#3c7a5a', ambA: 0.12 },
    day: { wall: '#c4c9cd', ceil: '#e6e9eb', cove: '#d3d7da', floor: '#6d6a66', seat: '#7e2d39', glass: '#1b2024', frame: '#a9afb5', door: '#b4b9be', light: '#ffffff', ring: '#e6e8ea', fog: '#9aa1a7', fogA: 0.5, ad: '#f2efe8', amb: '#ffffff', ambA: 0 },
    fog: { wall: '#8d969d', ceil: '#b7bfc5', cove: '#a3acb3', floor: '#4f545a', seat: '#5f2830', glass: '#2c3238', frame: '#9aa2a9', door: '#828b92', light: '#f4f8ff', ring: '#c9cfd4', fog: '#b4bec7', fogA: 0.96, ad: '#d9dde0', amb: '#c8d4e0', ambA: 0.14 },
    red: { wall: '#6e1d22', ceil: '#7d2228', cove: '#6a1b20', floor: '#2a0a0c', seat: '#4d1015', glass: '#120304', frame: '#a1383e', door: '#5e181d', light: '#ff8a80', ring: '#d0555b', fog: '#140203', fogA: 0.9, ad: '#a8444a', amb: '#ff2030', ambA: 0.1 },
    warm: { wall: '#6e5236', ceil: '#7b5d3e', cove: '#6a4e33', floor: '#2e2014', seat: '#8a2a1c', glass: '#120c08', frame: '#a07a50', door: '#5e452d', light: '#ffd27a', ring: '#c49a62', fog: '#1a0f07', fogA: 0.86, ad: '#c9a676', amb: '#ff9a30', ambA: 0.08 },
    dark: { wall: '#1c2527', ceil: '#232d30', cove: '#1e282a', floor: '#0d1213', seat: '#1b2438', glass: '#05080a', frame: '#4a5659', door: '#192124', light: '#a9bcc6', ring: '#5d6a6e', fog: '#030506', fogA: 0.95, ad: '#3a4447', amb: '#4060a0', ambA: 0.06, off: 0.6 }
  };
  var ADC = ['#c0504d', '#4f81bd', '#e0a030', '#5a9a6a', '#8064a2', '#d07a9a'];
  function train(o) {
    var M = TRAIN[o.mood] || TRAIN.night, id = uid(), R = rng(o.seed || 11);
    var F = 430, VX = 500, VY = 280, C = cam(F, VX, VY), P = C.P;
    var HW = 1.45, FL = 1.15, CT = -1.06, CW = -0.8, zn = 0.4, zf = 15.5, DW = 1.3, DOORS = [2.7, 7.9, 13.1];
    var SEGS = [[zn, 2.55], [4.15, 7.75], [9.35, 12.95], [14.55, 15.35]];
    var d = '', b = [], f = [];
    d += lin(id + 'c', 0, 0, 0, VY, [[0, M.ceil], [1, mix(M.ceil, M.fog, 0.82)]], 1);
    d += lin(id + 'f', 0, 600, 0, VY, [[0, M.floor], [1, mix(M.floor, M.fog, 0.75)]], 1);
    d += lin(id + 'l', 0, 0, VX, 0, [[0, M.wall], [1, mix(M.wall, M.fog, 0.8)]], 1);
    d += lin(id + 'r', 1000, 0, VX, 0, [[0, M.wall], [1, mix(M.wall, M.fog, 0.8)]], 1);
    d += lin(id + 'g', 0, 0, 0, 1, [[0, lt(M.glass, 0.1)], [0.5, M.glass], [1, dk(M.glass, 0.3)]]);
    d += rad(id + 'o', 0.5, 0.5, 0.5, [[0, M.light, 0.55], [1, M.light, 0]]);
    d += rad(id + 'z', VX, VY, 330, [[0, M.fog, M.fogA], [0.3, M.fog, M.fogA * 0.62], [1, M.fog, 0]], 1);
    d += lin(id + 'p', 0, 0, 1, 0, [[0, dk(M.ring, 0.55)], [0.42, lt(M.ring, 0.45)], [1, dk(M.ring, 0.45)]]);
    b.push(rect(0, 0, 1000, 600, M.fog));
    // 盡頭的牆與門
    b.push(poly(C.zq(-HW, CW, HW, FL, zf), mix(M.wall, M.fog, 0.72)));
    b.push(poly(C.zq(-0.38, -0.62, 0.38, FL, zf), mix(M.door, M.fog, 0.6)));
    b.push(poly(C.zq(-0.24, -0.48, 0.24, 0.16, zf), mix(M.glass, M.light, 0.08)));
    b.push(poly(C.zq(-0.2, -0.44, 0.2, -0.38, zf), M.light, 'opacity=".25"'));
    // 天花板（中間平、兩側弧面）
    b.push(poly([P(-HW, CW, zn), P(-0.9, CT, zn), P(0.9, CT, zn), P(HW, CW, zn), P(HW, CW, zf), P(0.9, CT, zf), P(-0.9, CT, zf), P(-HW, CW, zf)], 'url(#' + id + 'c)'));
    b.push(poly([P(-HW, CW, zn), P(-0.9, CT, zn), P(-0.9, CT, zf), P(-HW, CW, zf)], dk(M.cove, 0.25), 'opacity=".55"'));
    b.push(poly([P(HW, CW, zn), P(0.9, CT, zn), P(0.9, CT, zf), P(HW, CW, zf)], dk(M.cove, 0.25), 'opacity=".55"'));
    // 地板
    b.push(poly(C.hq(FL, -HW, HW, zn, zf), 'url(#' + id + 'f)'));
    for (var z = 0.9; z < zf; z += 0.7) b.push(line(P(-HW + 0.55, FL, z), P(HW - 0.55, FL, z), dk(M.floor, 0.35), C.sw(z, 0.008), 'opacity=".55"'));
    b.push(line(P(0, FL, zn + 0.2), P(0, FL, zf), dk(M.floor, 0.3), 1, 'opacity=".3"'));
    // 牆
    b.push(poly(C.wq(-HW, CW, FL, zn, zf), 'url(#' + id + 'l)'));
    b.push(poly(C.wq(HW, CW, FL, zn, zf), 'url(#' + id + 'r)'));
    b.push(poly(C.wq(-HW, 0, FL, zn, zf), '#000', 'opacity=".14"'));
    b.push(poly(C.wq(HW, 0, FL, zn, zf), '#000', 'opacity=".14"'));
    // 天花板的燈與冷氣口
    var lights = '';
    [-0.42, 0.42].forEach(function (x) {
      for (var z = 0.9; z < zf - 0.6; z += 1.55) {
        var off = M.off && R() < M.off;
        if (!off) b.push(poly(C.hq(CT + 0.012, x - 0.4, x + 0.4, z - 0.3, z + 1.4), 'url(#' + id + 'o)', 'opacity=".45"'));
        lights += poly(C.hq(CT + 0.01, x - 0.1, x + 0.1, z, z + 1.1), off ? dk(M.light, 0.75) : M.light, off ? 'opacity=".35"' : '');
        if (!off) b.push(poly(C.hq(FL - 0.001, x - 0.07, x + 0.07, z + 0.15, z + 0.95), M.light, 'opacity=".07"'));
      }
    });
    for (z = 2.2; z < zf - 1; z += 3.2) b.push(poly(C.hq(CT + 0.006, -0.13, 0.13, z, z + 0.9), dk(M.ceil, 0.4), 'opacity=".6"'));
    b.push('<g class="lt">' + lights + '</g>');
    // 兩側：行李架、窗、廣告、門
    [-1, 1].forEach(function (s) {
      b.push(poly(C.hq(-0.83, s * HW, s * (HW - 0.34), zn, zf), dk(M.ring, 0.35), 'opacity=".45"'));
      b.push(line(P(s * (HW - 0.34), -0.83, zn + 0.1), P(s * (HW - 0.34), -0.83, zf), M.ring, 1.2, 'opacity=".6"'));
      SEGS.slice().reverse().forEach(function (g) {
        var a = Math.max(g[0], 0.55), e = g[1], n = Math.max(1, Math.round((e - a) / 1.6)), w = (e - a) / n;
        for (var k = n - 1; k >= 0; k--) {
          var za = a + k * w + 0.1, zb = a + (k + 1) * w - 0.1, zm = (za + zb) / 2;
          b.push(poly(C.wq(s * HW, -0.5, -0.04, za, zb), 'url(#' + id + 'g)', 'stroke="' + M.frame + '" stroke-width="' + r1(C.sw(zm, 0.045)) + '" stroke-linejoin="round"'));
          b.push(poly(C.wq(s * HW, -0.45, -0.39, za + 0.12, zb - 0.12), M.light, 'opacity=".07"'));
          if (o.mood !== 'day' && R() < 0.55) { var ly = -0.36 + R() * 0.24; b.push(poly(C.wq(s * HW, ly, ly + 0.025, za + 0.05 + R() * 0.2, zb - 0.05), M.light, 'opacity="' + r1(0.08 + R() * 0.12) + '"')); }
          if (zb - za > 0.5) {
            b.push(poly(C.wq(s * HW, -0.77, -0.58, za + 0.18, zb - 0.18), M.ad, 'opacity=".82"'));
            b.push(poly(C.wq(s * HW, -0.77, -0.71, za + 0.18, zb - 0.18), pick(R, ADC), 'opacity=".5"'));
            b.push(poly(C.wq(s * HW, -0.67, -0.62, za + 0.3, za + 0.3 + (zb - za - 0.6) * (0.4 + R() * 0.5)), dk(M.ad, 0.5), 'opacity=".35"'));
          }
        }
      });
      DOORS.slice().reverse().forEach(function (zd) {
        var zm = zd + DW / 2;
        b.push(poly(C.wq(s * HW, -0.74, FL, zd, zd + DW), M.door, 'stroke="' + dk(M.frame, 0.2) + '" stroke-width="' + r1(C.sw(zm, 0.03)) + '"'));
        b.push(poly(C.wq(s * HW, -0.5, 0.22, zd + 0.12, zd + 0.56), 'url(#' + id + 'g)'));
        b.push(poly(C.wq(s * HW, -0.5, 0.22, zd + 0.74, zd + 1.18), 'url(#' + id + 'g)'));
        b.push(line(P(s * HW, -0.74, zm), P(s * HW, FL, zm), dk(M.door, 0.45), C.sw(zm, 0.012)));
        b.push(poly(C.hq(FL - 0.002, s * HW, s * (HW - 0.22), zd, zd + DW), '#b8a24c', 'opacity=".5"'));
        b.push(poly(C.wq(s * HW, -0.8, -0.75, zd + 0.3, zd + 1.0), '#140a05'));
        b.push(poly(C.wq(s * HW, -0.787, -0.765, zd + 0.4, zd + 0.85), '#ff9d3a', 'opacity=".75"'));
      });
    });
    // 座位（遠到近）
    [-1, 1].forEach(function (s) {
      SEGS.slice().reverse().forEach(function (g) {
        var z1 = Math.max(g[0], zn + 0.05) + 0.05, z2 = g[1] - 0.05;
        b.push(poly([P(s * (HW - 0.03), 0, z1), P(s * (HW - 0.03), 0, z2), P(s * (HW - 0.13), 0.6, z2), P(s * (HW - 0.13), 0.6, z1)], dk(M.seat, 0.24)));
        b.push(poly([P(s * (HW - 0.13), 0.6, z1), P(s * (HW - 0.13), 0.6, z2), P(s * (HW - 0.62), 0.63, z2), P(s * (HW - 0.62), 0.63, z1)], lt(M.seat, 0.06)));
        b.push(poly([P(s * (HW - 0.62), 0.63, z1), P(s * (HW - 0.62), 0.63, z2), P(s * (HW - 0.6), 0.86, z2), P(s * (HW - 0.6), 0.86, z1)], dk(M.seat, 0.38)));
        b.push(poly([P(s * (HW - 0.6), 0.86, z1), P(s * (HW - 0.6), 0.86, z2), P(s * (HW - 0.4), FL, z2), P(s * (HW - 0.4), FL, z1)], dk(M.floor, 0.55)));
        b.push(poly([P(s * (HW - 0.6), 0.628, z1), P(s * (HW - 0.6), 0.628, z2), P(s * (HW - 0.62), 0.66, z2), P(s * (HW - 0.62), 0.66, z1)], lt(M.seat, 0.25), 'opacity=".5"'));
        for (var z = z1 + 0.46; z < z2 - 0.1; z += 0.46) b.push(line(P(s * (HW - 0.13), 0.6, z), P(s * (HW - 0.62), 0.63, z), dk(M.seat, 0.45), C.sw(z, 0.012), 'opacity=".7"'));
        [z1, z2].forEach(function (z) {
          if (z < 0.9 || z > 15) return;
          var tgt = z > 1 ? b : f;
          tgt.push(poly([P(s * HW, 0, z), P(s * (HW - 0.58), 0.05, z), P(s * (HW - 0.6), 0.6, z), P(s * HW, 0.6, z)], M.glass, 'opacity=".22"'));
          tgt.push('<path d="M' + pts([P(s * HW, -0.05, z)]) + ' L' + pts([P(s * (HW - 0.6), 0.02, z)]) + ' L' + pts([P(s * (HW - 0.62), 0.63, z)]) + '" fill="none" stroke="' + M.ring + '" stroke-width="' + r1(C.sw(z, 0.035)) + '" stroke-linecap="round" stroke-linejoin="round"/>');
        });
      });
    });
    // 中吊廣告
    [14, 9.6, 4.4].forEach(function (z) {
      b.push(line(P(-0.5, CT, z), P(-0.5, -1.0, z), M.ring, 1, 'opacity=".6"'));
      b.push(line(P(0.5, CT, z), P(0.5, -1.0, z), M.ring, 1, 'opacity=".6"'));
      b.push(poly(C.zq(-0.56, -1.0, 0.56, -0.66, z), M.ad, 'stroke="' + dk(M.ad, 0.35) + '" stroke-width="' + r1(C.sw(z, 0.01)) + '"'));
      b.push(poly(C.zq(-0.5, -0.96, -0.08, -0.7, z), pick(R, ADC), 'opacity=".55"'));
      b.push(poly(C.zq(0.0, -0.95, 0.48, -0.9, z), dk(M.ad, 0.5), 'opacity=".4"'));
      b.push(poly(C.zq(0.0, -0.86, 0.36, -0.83, z), dk(M.ad, 0.4), 'opacity=".3"'));
      b.push(poly(C.zq(0.02, -0.78, 0.48, -0.7, z), pick(R, ADC), 'opacity=".5"'));
    });
    // 扶手桿、吊環、立柱
    [-1, 1].forEach(function (s) {
      b.push(poly([P(s * 0.7, -0.94, zn + 0.3), P(s * 0.7, -0.94, zf), P(s * 0.7, -0.905, zf), P(s * 0.7, -0.905, zn + 0.3)], M.ring));
      for (var z = zf - 0.5; z > 0.95; z -= 0.62) {
        var tgt = z < 2.4 ? f : b, c = P(s * 0.7, -0.585, z);
        tgt.push(poly([P(s * 0.7 - 0.012, -0.9, z), P(s * 0.7 + 0.012, -0.9, z), P(s * 0.7 + 0.012, -0.665, z), P(s * 0.7 - 0.012, -0.665, z)], dk(M.ring, 0.25)));
        tgt.push(ell(c[0], c[1], 0.05 * F / z, 0.07 * F / z, 'none', 'stroke="' + M.ring + '" stroke-width="' + r1(C.sw(z, 0.016)) + '"'));
      }
      DOORS.forEach(function (zd) {
        [zd - 0.22, zd + DW + 0.22].forEach(function (z) {
          if (z < 1.2) return;
          var x = s * (HW - 0.6), tgt = z < 2.4 ? f : b;
          tgt.push(poly([P(x - 0.02, CW - 0.12, z), P(x + 0.02, CW - 0.12, z), P(x + 0.02, FL, z), P(x - 0.02, FL, z)], 'url(#' + id + 'p)'));
        });
      });
    });
    b.push(rect(0, 0, 1000, 600, M.amb, 'opacity="' + M.ambA + '"'));
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 'z)'));
    var fd = lin(id + 'p', 0, 0, 1, 0, [[0, dk(M.ring, 0.55)], [0.42, lt(M.ring, 0.45)], [1, dk(M.ring, 0.45)]]);
    return { back: svg(d, b.join(''), 'tr-svg'), front: f.length ? svg(fd, f.join(''), 'tr-svg') : '', vp: [VX, VY], light: o.mood === 'day', flicker: o.mood === 'dark' || o.mood === 'red' };
  }

  // ═════════════════════ 月台 ═════════════════════
  function platform(o) {
    var M = TRAIN[o.mood] || TRAIN.fog, id = uid(), R = rng(o.seed || 5);
    var F = 420, VX = 470, VY = 300, C = cam(F, VX, VY), P = C.P, zn = 0.5, zf = 42, FL = 1.5, RF = -1.75;
    var d = '', b = [], f = [];
    var lit = o.mood === 'red' ? '#ff9a8a' : o.mood === 'warm' ? '#ffd890' : '#e8f6ff';
    d += lin(id + 'f', 0, 600, 0, VY, [[0, lt(M.floor, 0.15)], [1, mix(M.floor, M.fog, 0.8)]], 1);
    d += lin(id + 'c', 0, 0, 0, VY, [[0, dk(M.ceil, 0.35)], [1, mix(M.ceil, M.fog, 0.85)]], 1);
    d += lin(id + 'w', 0, 0, VX, 0, [[0, dk(M.wall, 0.2)], [1, mix(M.wall, M.fog, 0.85)]], 1);
    d += lin(id + 't', 1000, 0, VX, 0, [[0, dk(M.door, 0.1)], [1, mix(M.door, M.fog, 0.85)]], 1);
    d += rad(id + 'o', 0.5, 0.5, 0.5, [[0, lit, 0.6], [1, lit, 0]]);
    d += lin(id + 'g', 0, 0, 0, 1, [[0, lit], [0.55, mix(lit, M.wall, 0.25)], [1, mix(lit, M.seat, 0.35)]]);
    d += rad(id + 'z', VX, VY, 360, [[0, M.fog, Math.min(1, M.fogA + 0.04)], [0.35, M.fog, M.fogA * 0.6], [1, M.fog, 0]], 1);
    b.push(rect(0, 0, 1000, 600, M.fog));
    b.push(poly(C.hq(RF, -3.2, 1.05, zn, zf), 'url(#' + id + 'c)'));
    b.push(poly(C.wq(-3.2, RF, FL, zn, zf), 'url(#' + id + 'w)'));
    b.push(poly(C.hq(FL, -3.2, 0.95, zn, zf), 'url(#' + id + 'f)'));
    b.push(poly(C.wq(0.95, FL, 2.6, zn, zf), dk(M.floor, 0.5)));
    b.push(poly(C.hq(2.6, 0.95, 5, zn, zf), dk(M.floor, 0.7)));
    [1.5, 2.55, 3.6].forEach(function (x) { b.push(line(P(x, 2.55, zn + 0.5), P(x, 2.55, zf), lt(M.ring, 0.1), 1.6, 'opacity=".5"')); });
    for (var z = 1; z < zf; z += 0.9) b.push(line(P(1.2, 2.58, z), P(3.9, 2.58, z), dk(M.floor, 0.3), C.sw(z, 0.06), 'opacity=".6"'));
    // 盲道與白線
    b.push(poly(C.hq(FL - 0.001, 0.42, 0.68, zn, zf), '#c8a53a', 'opacity=".72"'));
    for (z = 1; z < 18; z += 0.3) b.push(line(P(0.42, FL, z), P(0.68, FL, z), '#8a6f20', C.sw(z, 0.01), 'opacity=".5"'));
    b.push(poly(C.hq(FL - 0.002, 0.84, 0.93, zn, zf), '#e6e6e6', 'opacity=".45"'));
    // 牆上的海報與長椅
    for (z = 34; z > 2; z -= 7.5) {
      b.push(poly(C.wq(-3.2, -0.95, 0.15, z, z + 1.1), lt(M.ad, 0.1), 'stroke="' + dk(M.frame, 0.3) + '" stroke-width="' + r1(C.sw(z, 0.04)) + '"'));
      b.push(poly(C.wq(-3.2, -0.85, -0.35, z + 0.12, z + 0.98), pick(R, ADC), 'opacity=".45"'));
      b.push(poly(C.wq(-3.2, -0.2, 0.0, z + 0.15, z + 0.8), dk(M.ad, 0.5), 'opacity=".4"'));
      b.push(poly(C.hq(1.02, -3.1, -2.6, z + 2, z + 4.2), dk(M.seat, 0.1)));
      b.push(poly(C.wq(-2.6, 1.02, 1.12, z + 2, z + 4.2), dk(M.seat, 0.45)));
      b.push(poly(C.wq(-3.1, 0.45, 1.02, z + 2, z + 4.2), dk(M.seat, 0.3)));
    }
    // 屋頂的樑與燈
    for (z = zf - 1; z > zn + 0.4; z -= 3) {
      b.push(poly(C.hq(RF + 0.01, -3.2, 1.05, z, z + 0.16), dk(M.ceil, 0.55)));
      b.push(poly(C.hq(RF + 0.02, -1.6, -0.4, z - 0.6, z + 1.8), 'url(#' + id + 'o)', 'opacity=".5"'));
    }
    var lights = '';
    for (z = zf - 2; z > 0.8; z -= 3) lights += poly(C.hq(RF + 0.03, -1.12, -0.88, z, z + 1.3), lit);
    b.push('<g class="lt">' + lights + '</g>');
    // 列車（停在右邊）
    if (o.train !== false) {
      var TX = 1.12;
      b.push(poly(C.wq(TX, -1.3, 1.35, zn, zf), 'url(#' + id + 't)'));
      b.push(poly(C.hq(-1.3, TX, 1.9, zn, zf), dk(M.door, 0.5)));
      for (z = 0.7; z < 34; z += 2.4) {
        var door = Math.round(z / 2.4) % 3 === 0;
        if (door) {
          b.push(poly(C.wq(TX, -0.95, 1.33, z, z + 1.25), dk(M.door, 0.25), 'stroke="' + dk(M.door, 0.5) + '" stroke-width="' + r1(C.sw(z, 0.02)) + '"'));
          [[z + 0.12, z + 0.55], [z + 0.7, z + 1.13]].forEach(function (w) {
            b.push(poly(C.wq(TX, -0.75, -0.05, w[0], w[1]), 'url(#' + id + 'g)', 'opacity=".8"'));
            b.push(poly(C.wq(TX + 0.01, -0.3, -0.05, w[0], w[1]), dk(M.seat, 0.4), 'opacity=".55"'));
            b.push(poly(C.wq(TX + 0.01, -0.75, -0.05, w[0] + (w[1] - w[0]) * 0.42, w[0] + (w[1] - w[0]) * 0.5), dk(M.ring, 0.2), 'opacity=".5"'));
          });
        } else {
          b.push(poly(C.wq(TX, -0.8, -0.1, z, z + 1.7), 'url(#' + id + 'g)', 'opacity=".92"'));
          b.push(poly(C.wq(TX + 0.01, -0.74, -0.7, z + 0.05, z + 1.65), dk(M.ring, 0.3), 'opacity=".45"'));
          b.push(poly(C.wq(TX + 0.01, -0.36, -0.1, z, z + 1.7), dk(M.seat, 0.35), 'opacity=".75"'));
          for (var hs = z + 0.25; hs < z + 1.6; hs += 0.45) b.push(poly(C.wq(TX + 0.01, -0.44, -0.36, hs, hs + 0.22), dk(M.seat, 0.5), 'opacity=".7"'));
          b.push(poly(C.wq(TX, -0.8, -0.1, z, z + 1.7), 'none', 'stroke="' + dk(M.door, 0.4) + '" stroke-width="' + r1(C.sw(z, 0.05)) + '"'));
        }
      }
      b.push(poly(C.wq(TX, 0.2, 0.28, zn, zf), '#a33a3a', 'opacity=".7"'));
    }
    // 柱子（近的放在前景）
    for (z = 36; z > 1; z -= 6) {
      var tgt = z < 3 ? f : b, x1 = -2.0, x2 = -1.84;
      tgt.push(poly(C.wq(x2, RF, FL, z, z + 0.16), dk(M.wall, 0.15)));
      tgt.push(poly(C.zq(x1, RF, x2, FL, z), lt(M.wall, 0.08)));
      tgt.push(poly(C.zq(x1, -0.5, x2, -0.2, z), '#2c5f8a', 'opacity=".7"'));
    }
    // 售票機（貼著左牆）與紅色郵筒
    var mz = 4.6, mz2 = 5.3;
    b.push(poly(C.wq(-2.7, -0.35, FL, mz, mz2), dk(M.door, 0.25)));
    b.push(poly(C.zq(-3.2, -0.35, -2.7, FL, mz), mix('#3d5f7e', M.fog, 0.18)));
    b.push(poly(C.zq(-3.2, -0.35, -2.7, -0.22, mz - 0.01), '#b8403c'));
    b.push(poly(C.zq(-3.1, -0.12, -2.8, 0.3, mz - 0.01), mix(lit, '#7fd0ff', 0.5), 'opacity=".9"'));
    for (var bi = 0; bi < 6; bi++) { var bx = -3.08 + (bi % 3) * 0.1, by = 0.42 + Math.floor(bi / 3) * 0.12; b.push(poly(C.zq(bx, by, bx + 0.07, by + 0.07, mz - 0.01), bi === 5 ? '#e0a030' : lt(M.ring, 0.2), 'opacity=".85"')); }
    b.push(poly(C.zq(-3.06, 0.78, -2.84, 0.84, mz - 0.01), '#0b0f12'));
    b.push(poly(C.zq(-3.06, 1.05, -2.84, 1.25, mz - 0.01), dk(M.door, 0.45)));
    var bz = 3.3, bz2 = 3.62, pb1 = P(-1.5, 0.55, bz), pb2 = P(-1.15, FL, bz);
    b.push(poly(C.wq(-1.15, 0.62, FL, bz, bz2), '#6e1c1a'));
    b.push(poly(C.hq(0.62, -1.5, -1.15, bz, bz2), '#8a2522'));
    b.push(rect(pb1[0], pb1[1], pb2[0] - pb1[0], pb2[1] - pb1[1], '#b8322e', 'rx="' + r1((pb2[0] - pb1[0]) * 0.45) + '"'));
    b.push(rect(pb1[0] + 2, pb1[1] + 3, (pb2[0] - pb1[0]) * 0.28, (pb2[1] - pb1[1]) * 0.8, '#ffffff', 'opacity=".12" rx="3"'));
    var sl = P(-1.45, 0.8, bz - 0.01), sl2 = P(-1.2, 0.84, bz - 0.01);
    b.push(rect(sl[0], sl[1], sl2[0] - sl[0], Math.max(2, sl2[1] - sl[1]), '#1a0606'));
    var lb = P(-1.42, 0.95, bz - 0.01), lb2 = P(-1.23, 1.12, bz - 0.01);
    b.push(rect(lb[0], lb[1], lb2[0] - lb[0], lb2[1] - lb[1], '#f3ead8', 'opacity=".85"'));
    // 站名牌
    var sz = 4, sg = esc(o.sign || '　'), s1 = P(-1.75, -1.45, sz), s2 = P(-0.2, -1.12, sz), cx = (s1[0] + s2[0]) / 2, fs = 0.17 * F / sz;
    b.push(line(P(-1.55, RF, sz), P(-1.55, -1.45, sz), M.ring, 1.4));
    b.push(line(P(-0.4, RF, sz), P(-0.4, -1.45, sz), M.ring, 1.4));
    b.push(rect(s1[0], s1[1], s2[0] - s1[0], s2[1] - s1[1], '#eef1f3', 'rx="2" stroke="#9aa3aa" stroke-width="1.5"'));
    b.push(rect(s1[0], s2[1] - (s2[1] - s1[1]) * 0.2, s2[0] - s1[0], (s2[1] - s1[1]) * 0.2, '#2c5f8a'));
    b.push('<text x="' + r1(cx) + '" y="' + r1(s1[1] + (s2[1] - s1[1]) * 0.6) + '" text-anchor="middle" font-size="' + r1(fs) + '" font-weight="700" fill="#1d2329" font-family="Noto Serif TC, serif" letter-spacing="2">' + sg + '</text>');
    if (o.signSub) b.push('<text x="' + r1(cx) + '" y="' + r1(s2[1] - (s2[1] - s1[1]) * 0.05) + '" text-anchor="middle" font-size="' + r1(fs * 0.35) + '" fill="#fff" font-family="Cinzel, serif" letter-spacing="1">' + esc(o.signSub) + '</text>');
    b.push(rect(0, 0, 1000, 600, M.amb, 'opacity="' + M.ambA + '"'));
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 'z)'));
    return { back: svg(d, b.join(''), 'tr-svg'), front: f.length ? svg('', f.join(''), 'tr-svg') : '', vp: [VX, VY], light: o.mood === 'day', flicker: o.mood === 'dark' };
  }

  // ═════════════════════ 車窗特寫（雨滴、窗外的光、窗外的人影） ═════════════════════
  function trainWindow(o) {
    var M = TRAIN[o.mood] || TRAIN.night, id = uid(), R = rng(o.seed || 3), d = '', b = [], f = [];
    var X = 150, Y = 70, Wd = 700, Ht = 410, RX = 46, out = o.mood === 'red' ? '#2a0608' : o.mood === 'warm' ? '#1c1208' : mix(M.glass, M.wall, 0.35);
    d += '<clipPath id="' + id + 'k"><rect x="' + X + '" y="' + Y + '" width="' + Wd + '" height="' + Ht + '" rx="' + RX + '"/></clipPath>';
    d += lin(id + 'w', 0, 0, 1, 0, [[0, dk(M.wall, 0.45)], [0.5, dk(M.wall, 0.15)], [1, dk(M.wall, 0.5)]]);
    d += lin(id + 'o', 0, 0, 0, 1, [[0, dk(out, 0.2)], [0.55, out], [1, dk(out, 0.5)]]);
    d += lin(id + 'm', 0, 0, 1, 1, [[0, lt(M.frame, 0.35)], [0.5, M.frame], [1, dk(M.frame, 0.4)]]);
    d += lin(id + 'b', 0, 0, 1, 0, [[0, M.light, 0], [0.5, M.light, 0.85], [1, M.light, 0]]);
    d += rad(id + 'g', 0.5, 0.5, 0.5, [[0, M.light, 0.5], [1, M.light, 0]]);
    d += lin(id + 'p', 0, 0, 0, 1, [[0, '#dfe8e4', 0.7], [0.6, '#cfd9d5', 0.45], [1, '#cfd9d5', 0]]);
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 'w)'));
    var o2 = [];
    o2.push(rect(X, Y, Wd, Ht, 'url(#' + id + 'o)'));
    o2.push(rect(X, Y + Ht * 0.62, Wd, Ht * 0.38, dk(out, 0.4)));
    o2.push(rect(X, Y + Ht * 0.6, Wd, 6, lt(out, 0.15), 'opacity=".5"'));
    var pass = '';
    for (var i = 0; i < 7; i++) { var lx = X + R() * Wd, ly = Y + 30 + R() * 140, lw = 90 + R() * 180; pass += rect(lx, ly, lw, 9 + R() * 8, 'url(#' + id + 'b)') + ell(lx + lw / 2, ly + 6, lw * 0.6, 40, 'url(#' + id + 'g)', 'opacity=".35"'); }
    o2.push('<g class="pass">' + pass + '</g>');
    for (i = 0; i < 5; i++) o2.push(rect(X + 40 + R() * (Wd - 80), Y + 200 + R() * 60, 14 + R() * 30, 40 + R() * 60, M.light, 'opacity="' + r1(0.08 + R() * 0.12) + '"'));
    if (o.figure) {
      var fx = X + Wd * 0.68, fy = Y + Ht * 0.26;
      o2.push('<g opacity=".7">' +
        path('M' + (fx - 36) + ' ' + (fy + 78) + 'c8-10 22-14 36-14s28 4 36 14l16 150c-32 12-72 12-104 0z', 'url(#' + id + 'p)') +
        path('M' + (fx - 40) + ' ' + (fy + 86) + 'c-6 30-8 60-6 86l8 2c0-26 4-54 8-80zM' + (fx + 40) + ' ' + (fy + 86) + 'c6 30 8 60 6 86l-8 2c0-26-4-54-8-80z', '#c4cfca', 'opacity=".5"') +
        path('M' + fx + ' ' + (fy - 26) + 'c20 0 30 16 30 36 0 20 6 54 10 76-14 10-66 10-80 0 4-22 10-56 10-76 0-20 10-36 30-36z', '#0d1311') + '</g>');
    }
    // 雨滴與水痕
    var rain = '';
    for (i = 0; i < 46; i++) { var sx = X + R() * Wd, sy = Y + R() * Ht * 0.7, sl = 30 + R() * 110; rain += line([sx, sy], [sx + R() * 4 - 2, sy + sl], '#fff', 0.8 + R() * 1.2, 'opacity="' + r1(0.05 + R() * 0.1) + '" stroke-linecap="round"'); }
    for (i = 0; i < 170; i++) { var dx = X + R() * Wd, dy = Y + R() * Ht, dr = 1 + R() * 2.8; rain += ell(dx, dy, dr, dr * 1.2, '#fff', 'opacity="' + r1(0.06 + R() * 0.14) + '"') + (dr > 2.2 ? circ(dx - dr * 0.3, dy - dr * 0.4, dr * 0.35, '#fff', 'opacity=".45"') : ''); }
    o2.push(rain);
    o2.push(rect(X, Y, Wd, Ht, '#fff', 'opacity=".035"'));
    b.push('<g clip-path="url(#' + id + 'k)">' + o2.join('') + '</g>');
    b.push(rect(X - 11, Y - 11, Wd + 22, Ht + 22, 'none', 'rx="' + (RX + 10) + '" stroke="url(#' + id + 'm)" stroke-width="22"'));
    b.push(rect(X, Y, Wd, Ht, 'none', 'rx="' + RX + '" stroke="#000" stroke-opacity=".45" stroke-width="5"'));
    b.push(rect(X - 30, Y + Ht + 26, Wd + 60, 10, dk(M.frame, 0.2), 'rx="5"'));
    // 近景：吊環與座椅靠背
    f.push(rect(-20, 512, 330, 120, dk(M.seat, 0.25), 'rx="26"'));
    f.push(rect(-20, 512, 330, 16, lt(M.seat, 0.12), 'rx="8" opacity=".5"'));
    [[60, 0], [250, 0]].forEach(function (p) { f.push(rect(p[0] - 4, -10, 8, 60, dk(M.ring, 0.3)) + ell(p[0], 72, 22, 28, 'none', 'stroke="' + M.ring + '" stroke-width="7"')); });
    f.push(rect(930, -10, 22, 620, 'url(#' + id + 'm)'));
    b.push(rect(0, 0, 1000, 600, M.amb, 'opacity="' + M.ambA + '"'));
    return { back: svg(d, b.join(''), 'tr-svg'), front: svg(lin(id + 'm', 0, 0, 1, 1, [[0, lt(M.frame, 0.35)], [0.5, M.frame], [1, dk(M.frame, 0.4)]]), f.join(''), 'tr-svg'), vp: [500, 270], flicker: o.mood === 'dark' };
  }

  // ═════════════════════ 圖書館 ═════════════════════
  var BOOK = ['#5b3a2a', '#3d4a3a', '#6b4a2a', '#4a2e36', '#2f3c4a', '#7a5a3a', '#5a2e2e', '#46402c', '#33463f', '#6a3b3b'];
  function shelfRows(R, x0, x1, y0, y1, rows, wood, out) {
    var rh = (y1 - y0) / rows;
    out.push(rect(x0 - 12, y0 - 14, x1 - x0 + 24, y1 - y0 + 26, dk(wood, 0.3)));
    out.push(rect(x0, y0, x1 - x0, y1 - y0, dk(wood, 0.72)));
    for (var r = 0; r < rows; r++) {
      var by = y0 + (r + 1) * rh - 8, x = x0 + 4;
      while (x < x1 - 8) {
        var w = 7 + R() * 10, h = rh * (0.62 + R() * 0.3), c = pick(R, BOOK);
        if (R() < 0.05) { x += 14 + R() * 18; continue; }
        if (x + w > x1 - 4) break;
        if (R() < 0.05 && x + h * 0.5 < x1 - 6) {
          out.push('<g transform="rotate(-' + r1(14 + R() * 12) + ' ' + r1(x) + ' ' + r1(by) + ')">' + rect(x, by - h, w, h, c) + rect(x, by - h, w, h * 0.14, lt(c, 0.25), 'opacity=".5"') + '</g>');
          x += h * 0.55; continue;
        }
        out.push(rect(x, by - h, w, h, c));
        out.push(rect(x, by - h + h * 0.12, w, 3, lt(c, 0.35), 'opacity=".55"'));
        out.push(rect(x, by - h * 0.32, w, 2, '#d8b46a', 'opacity=".35"'));
        out.push(rect(x + w - 1.5, by - h, 1.5, h, '#000', 'opacity=".25"'));
        x += w + (R() < 0.3 ? 1 : 0.3);
      }
      out.push(rect(x0 - 2, by, x1 - x0 + 4, 9, wood));
      out.push(rect(x0 - 2, by + 9, x1 - x0 + 4, 6, '#000', 'opacity=".35"'));
    }
  }
  function library(o) {
    var id = uid(), R = rng(o.seed || 9), d = '', b = [], f = [], wood = '#5a3a24';
    d += lin(id + 'w', 0, 0, 0, 1, [[0, '#2c1e15'], [1, '#120b07']]);
    d += lin(id + 's', 0, 0, 0, 1, [[0, '#2b3d58'], [1, '#141d2c']]);
    d += rad(id + 'm', 0.5, 0.3, 0.6, [[0, '#cfe0ff', 0.55], [1, '#cfe0ff', 0]]);
    d += rad(id + 'l', 0.5, 0.5, 0.5, [[0, '#ffcf80', 0.55], [1, '#ffcf80', 0]]);
    d += '<clipPath id="' + id + 'k"><path d="M410 440V180A90 90 0 0 1 590 180V440Z"/></clipPath>';
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 'w)'));
    b.push(path('M392 452V176A108 108 0 0 1 608 176V452Z', dk(wood, 0.4)));
    var win = rect(400, 60, 200, 400, 'url(#' + id + 's)') + circ(548, 150, 26, '#f3f1df', 'opacity=".85"') + ell(520, 170, 140, 120, 'url(#' + id + 'm)');
    for (var i = 0; i < 30; i++) { var rx = 405 + R() * 190, ry = 70 + R() * 360; win += line([rx, ry], [rx - 4, ry + 26 + R() * 30], '#cfe0ff', 1, 'opacity=".22"'); }
    b.push('<g clip-path="url(#' + id + 'k)">' + win + '</g>');
    b.push('<path d="M410 440V180A90 90 0 0 1 590 180V440Z M500 92V440 M410 260H590 M410 350H590" fill="none" stroke="#24170f" stroke-width="7"/>');
    b.push(poly([[410, 440], [590, 440], [700, 600], [300, 600]], '#cfe0ff', 'opacity=".05"'));
    shelfRows(R, 26, 372, 40, 520, 6, wood, b);
    shelfRows(R, 628, 974, 40, 520, 6, wood, b);
    b.push(rect(0, 0, 1000, 24, dk(wood, 0.15)));
    b.push(rect(0, 24, 1000, 6, '#000', 'opacity=".4"'));
    b.push(rect(0, 520, 1000, 80, '#2a1b12'));
    for (i = 0; i < 9; i++) b.push(line([0, 530 + i * 9], [1000, 530 + i * 9], '#1a110b', 1.2, 'opacity=".7"'));
    b.push(ell(500, 568, 300, 26, '#5a1f22', 'opacity=".55"'));
    b.push('<g stroke="#3a2416" stroke-width="7" stroke-linecap="round"><line x1="318" y1="36" x2="352" y2="560"/><line x1="356" y1="36" x2="390" y2="560"/></g>');
    for (i = 0; i < 11; i++) { var t = 0.06 + i * 0.087, yy = 36 + t * 524; b.push(line([318 + t * 34, yy], [356 + t * 34, yy], '#3a2416', 5)); }
    b.push(ell(820, 470, 210, 170, 'url(#' + id + 'l)'));
    // 近景：桌緣、燭台
    f.push(rect(560, 548, 460, 70, '#3a2618'));
    f.push(rect(560, 548, 460, 8, '#6a4a30'));
    f.push(rect(700, 512, 70, 36, '#7a2e2e') + rect(700, 512, 70, 6, '#d8c49a', 'opacity=".7"'));
    f.push(rect(858, 480, 10, 68, '#eadcc0') + ell(863, 470, 6, 13, '#ffcf6a') + ell(863, 474, 40, 40, 'url(#' + id + 'l)'));
    return { back: svg(d, b.join(''), 'tr-svg'), front: svg(rad(id + 'l', 0.5, 0.5, 0.5, [[0, '#ffcf80', 0.55], [1, '#ffcf80', 0]]), f.join(''), 'tr-svg'), vp: [500, 300] };
  }

  // ═════════════════════ 檔案室（卡片目錄櫃） ═════════════════════
  function archive(o) {
    var id = uid(), R = rng(o.seed || 4), d = '', b = [], f = [];
    d += lin(id + 'w', 0, 0, 0, 1, [[0, '#23282b'], [1, '#0f1213']]);
    d += lin(id + 'c', 0, 0, 0, 1, [[0, '#4a3c2c'], [1, '#2c2219']]);
    d += lin(id + 'k', 0, 0, 0, 1, [[0, '#ffe7b0', 0.45], [1, '#ffe7b0', 0]]);
    d += rad(id + 'g', 0.5, 0.5, 0.5, [[0, '#ffe2a0', 0.5], [1, '#ffe2a0', 0]]);
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 'w)'));
    [[30, 300], [350, 650], [700, 970]].forEach(function (c, k) {
      var x0 = c[0], x1 = c[1], y0 = 110 + (k === 1 ? -30 : 0), y1 = 520, cols = 5, rows = k === 1 ? 10 : 9, cw = (x1 - x0) / cols, rh = (y1 - y0) / rows;
      b.push(rect(x0 - 10, y0 - 16, x1 - x0 + 20, y1 - y0 + 30, '#1e1712'));
      for (var r = 0; r < rows; r++) for (var q = 0; q < cols; q++) {
        var x = x0 + q * cw + 3, y = y0 + r * rh + 3, out = R() < 0.06 ? 10 : 0;
        b.push(rect(x, y + out * 0.2, cw - 6, rh - 6, 'url(#' + id + 'c)', 'stroke="#140f0b" stroke-width="1.2"'));
        b.push(rect(x + cw / 2 - 15, y + rh * 0.22, 30, 12, '#b8975a', 'opacity=".85"'));
        b.push(rect(x + cw / 2 - 12, y + rh * 0.22 + 2.5, 24, 7, '#efe3c4'));
        b.push(circ(x + cw / 2 - 3, y + rh * 0.68, 3.2, '#c9a668'));
        if (out) b.push(rect(x, y + rh - 6, cw - 6, out, '#000', 'opacity=".35"'));
      }
    });
    b.push(rect(0, 520, 1000, 80, '#141110'));
    b.push(line([500, 0], [500, 70], '#555', 2));
    b.push(path('M470 70h60l16 26h-92z', '#2a2a26'));
    b.push(poly([[456, 96], [544, 96], [760, 600], [240, 600]], 'url(#' + id + 'k)', 'opacity=".55"'));
    b.push(ell(500, 100, 160, 90, 'url(#' + id + 'g)'));
    f.push(rect(-10, 560, 1020, 60, '#2a1f16') + rect(-10, 560, 1020, 6, '#4a3a28'));
    f.push(rect(120, 520, 160, 40, '#d9ccb0', 'transform="rotate(-4 200 540)"') + rect(150, 528, 90, 3, '#7a6a50', 'transform="rotate(-4 200 540)"'));
    return { back: svg(d, b.join(''), 'tr-svg'), front: svg('', f.join(''), 'tr-svg'), vp: [500, 300] };
  }

  // 齒輪
  function gear(cx, cy, r, n, depth) {
    var p = '', k, a, step = Math.PI * 2 / (n * 4);
    for (k = 0; k < n * 4; k++) {
      a = k * step; var rr = (k % 4 === 0 || k % 4 === 1) ? r : r - depth;
      p += (k ? 'L' : 'M') + r1(cx + Math.cos(a) * rr) + ' ' + r1(cy + Math.sin(a) * rr);
    }
    return p + 'Z M' + r1(cx + r * 0.28) + ' ' + r1(cy) + 'A' + r1(r * 0.28) + ' ' + r1(r * 0.28) + ' 0 1 0 ' + r1(cx - r * 0.28) + ' ' + r1(cy) + 'A' + r1(r * 0.28) + ' ' + r1(r * 0.28) + ' 0 1 0 ' + r1(cx + r * 0.28) + ' ' + r1(cy) + 'Z';
  }
  function clockFace(cx, cy, r, hh, mm, ink, roman) {
    var s = '', R = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    for (var i = 0; i < 60; i++) { var a = i / 60 * Math.PI * 2, l = i % 5 ? 0.05 : 0.11; s += line([cx + Math.sin(a) * r * 0.94, cy - Math.cos(a) * r * 0.94], [cx + Math.sin(a) * r * (0.94 - l), cy - Math.cos(a) * r * (0.94 - l)], ink, i % 5 ? r * 0.008 : r * 0.02, 'opacity=".8"'); }
    if (roman) for (i = 0; i < 12; i++) { var b = i / 12 * Math.PI * 2; s += '<text x="' + r1(cx + Math.sin(b) * r * 0.72) + '" y="' + r1(cy - Math.cos(b) * r * 0.72 + r * 0.05) + '" text-anchor="middle" font-family="Cinzel, serif" font-size="' + r1(r * 0.13) + '" fill="' + ink + '">' + R[i] + '</text>'; }
    var ha = ((hh % 12) + mm / 60) / 12 * Math.PI * 2, ma = mm / 60 * Math.PI * 2;
    s += line([cx, cy], [cx + Math.sin(ha) * r * 0.5, cy - Math.cos(ha) * r * 0.5], ink, r * 0.045, 'stroke-linecap="round"');
    s += line([cx, cy], [cx + Math.sin(ma) * r * 0.78, cy - Math.cos(ma) * r * 0.78], ink, r * 0.026, 'stroke-linecap="round"');
    return s + circ(cx, cy, r * 0.05, ink);
  }
  function hm(t, dh, dm) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? [+m[1], +m[2]] : [dh, dm]; }

  // ═════════════════════ 鐘樓內部 ═════════════════════
  function clocktower(o) {
    var id = uid(), d = '', b = [], t = hm(o.time, 11, 59);
    d += lin(id + 'w', 0, 0, 0, 1, [[0, '#1d1a22'], [1, '#09080b']]);
    d += rad(id + 'c', 0.5, 0.5, 0.5, [[0, '#fff3cf'], [0.6, '#e9c98a'], [1, '#a77a3c']]);
    d += rad(id + 'h', 0.5, 0.5, 0.5, [[0, '#ffd890', 0.45], [1, '#ffd890', 0]]);
    d += lin(id + 'r', 0, 0, 0, 1, [[0, '#ffe6b0', 0.3], [1, '#ffe6b0', 0]]);
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 'w)'));
    b.push(ell(500, 250, 420, 330, 'url(#' + id + 'h)'));
    b.push(poly([[360, 330], [640, 330], [860, 600], [140, 600]], 'url(#' + id + 'r)', 'opacity=".5"'));
    b.push(circ(500, 250, 222, '#2a2018'));
    b.push(circ(500, 250, 205, 'url(#' + id + 'c)', 'opacity=".92"'));
    b.push(circ(500, 250, 205, 'none', 'stroke="#3a2a1a" stroke-width="6"'));
    b.push(circ(500, 250, 150, 'none', 'stroke="#3a2a1a" stroke-width="2" opacity=".5"'));
    for (var i = 0; i < 12; i++) { var a = i / 12 * Math.PI * 2; b.push(line([500, 250], [500 + Math.sin(a) * 205, 250 - Math.cos(a) * 205], '#3a2a1a', 2.5, 'opacity=".35"')); }
    b.push(clockFace(500, 250, 205, t[0], t[1], '#2a1c10', true));
    b.push(path('M0 90L380 0H460L0 170Z', '#241a12') + path('M1000 120L600 0H540L1000 200Z', '#241a12'));
    b.push(rect(0, 470, 1000, 18, '#2a1f16') + rect(0, 488, 1000, 112, '#120e0b'));
    b.push('<g class="gear g1" style="transform-origin:150px 440px">' + path(gear(150, 440, 120, 16, 16), '#2c2620', 'stroke="#5a4a36" stroke-width="2"') + '</g>');
    b.push('<g class="gear g2" style="transform-origin:268px 548px">' + path(gear(268, 548, 72, 10, 13), '#25201b', 'stroke="#4a3c2c" stroke-width="2"') + '</g>');
    b.push('<g class="gear g1" style="transform-origin:870px 470px">' + path(gear(870, 470, 150, 20, 18), '#2c2620', 'stroke="#5a4a36" stroke-width="2"') + '</g>');
    b.push('<g class="gear g2" style="transform-origin:770px 320px">' + path(gear(770, 320, 60, 9, 11), '#2a241e', 'stroke="#4a3c2c" stroke-width="2"') + '</g>');
    b.push(line([930, 0], [930, 600], '#5a4a36', 3) + path('M870 20c0-30 50-30 50 0l8 40h-66z', '#3a2e20') + ell(895, 62, 36, 8, '#4a3a28'));
    return { back: svg(d, b.join(''), 'tr-svg'), front: '', vp: [500, 250] };
  }

  // ═════════════════════ 書房 ═════════════════════
  function study(o) {
    var id = uid(), R = rng(o.seed || 2), d = '', b = [], f = [];
    d += lin(id + 'w', 0, 0, 1, 0, [[0, '#2b1d17'], [0.5, '#3d2a1f'], [1, '#2b1d17']]);
    d += lin(id + 's', 0, 0, 0, 1, [[0, '#2c3c5c'], [1, '#111827']]);
    d += rad(id + 'l', 0.5, 0.5, 0.5, [[0, '#ffd690', 0.7], [1, '#ffd690', 0]]);
    d += '<clipPath id="' + id + 'k"><rect x="620" y="70" width="270" height="270"/></clipPath>';
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 'w)'));
    for (var i = 0; i < 8; i++) b.push(rect(i * 125 + 8, 360, 110, 130, 'none', 'stroke="#1e140f" stroke-width="3" opacity=".7"'));
    var win = rect(620, 70, 270, 270, 'url(#' + id + 's)');
    for (i = 0; i < 40; i++) { var x = 620 + R() * 270, y = 70 + R() * 270; win += line([x, y], [x - 3, y + 20 + R() * 24], '#cde', 1, 'opacity=".3"'); }
    win += path('M620 300l40-50 30 30 40-70 40 60 30-20 50 50v40H620z', '#0b0f18');
    b.push('<g clip-path="url(#' + id + 'k)">' + win + '</g>');
    b.push(rect(612, 62, 286, 286, 'none', 'stroke="#1e140f" stroke-width="14"') + line([755, 62], [755, 348], '#1e140f', 8) + line([612, 205], [898, 205], '#1e140f', 8));
    shelfRows(R, 40, 300, 60, 330, 3, '#4a3020', b);
    b.push(ell(300, 400, 260, 200, 'url(#' + id + 'l)'));
    // 書桌
    f.push(poly([[90, 450], [910, 450], [1000, 520], [0, 520]], '#4a3020') + rect(0, 520, 1000, 90, '#2e1d12') + rect(0, 520, 1000, 6, '#6a4a30'));
    f.push(path('M300 450v-80', 'none', 'stroke="#2a2a20" stroke-width="5"') + path('M250 372h100l-18-48h-64z', '#2f5a3a', 'stroke="#1a3020" stroke-width="2"') + ell(300, 372, 50, 5, '#ffe2a0', 'opacity=".8"'));
    f.push(ell(300, 450, 120, 30, 'url(#' + id + 'l)'));
    f.push(path('M430 470l90-14 90 14-90 10z', '#efe4cc') + line([520, 456], [520, 480], '#b8a888', 1.5) + rect(640, 452, 70, 46, '#e8dcc2', 'transform="rotate(8 675 475)"'));
    f.push(rect(740, 440, 26, 22, '#1d2430', 'rx="4"') + line([760, 440], [800, 380], '#e8e0d0', 2));
    return { back: svg(d, b.join(''), 'tr-svg'), front: svg(rad(id + 'l', 0.5, 0.5, 0.5, [[0, '#ffd690', 0.7], [1, '#ffd690', 0]]), f.join(''), 'tr-svg'), vp: [500, 300] };
  }

  // ═════════════════════ 雨夜屋頂／城市 ═════════════════════
  function city(o, storm) {
    var id = uid(), R = rng(o.seed || 8), d = '', b = [];
    d += lin(id + 's', 0, 0, 0, 1, [[0, storm ? '#222a44' : '#1b1f33'], [0.7, storm ? '#0f1322' : '#2a2030'], [1, '#090b12']]);
    d += rad(id + 'g', 0.5, 1, 0.8, [[0, '#ffb070', 0.35], [1, '#ffb070', 0]]);
    d += rad(id + 'c', 0.5, 0.5, 0.5, [[0, '#fff2c8', 0.9], [0.7, '#e8c070', 0.6], [1, '#e8c070', 0]]);
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 's)'));
    for (var i = 0; i < 7; i++) b.push(ell(R() * 1000, 40 + R() * 120, 160 + R() * 200, 30 + R() * 30, '#0c0f1a', 'opacity=".6"'));
    if (storm) b.push('<g class="bolt">' + path('M640 0l-30 90 26 4-40 110 70-130-28-4 36-70z', '#e8f0ff') + rect(0, 0, 1000, 600, '#cfe0ff', 'opacity=".12"') + '</g>');
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 'g)'));
    var layers = [[0.55, '#121624', 0.25], [0.72, '#0b0e18', 0.14]];
    layers.forEach(function (L) {
      var x = -20;
      while (x < 1020) {
        var w = 50 + R() * 110, h = 600 * (1 - L[0]) + R() * 160, top = 600 - h;
        b.push(rect(x, top, w, h, L[1]));
        if (R() < 0.3) b.push(poly([[x, top], [x + w / 2, top - 30 - R() * 30], [x + w, top]], L[1]));
        for (var wy = top + 14; wy < 590; wy += 18) for (var wx = x + 8; wx < x + w - 10; wx += 14) if (R() < L[2]) b.push(rect(wx, wy, 6, 9, R() < 0.8 ? '#ffcf7a' : '#9fd0ff', 'opacity="' + r1(0.5 + R() * 0.5) + '"'));
        x += w + 4;
      }
    });
    b.push(rect(690, 150, 70, 450, '#090b13') + poly([[680, 150], [725, 80], [770, 150]], '#090b13') + circ(725, 200, 24, 'url(#' + id + 'c)'));
    return { back: svg(d, b.join(''), 'tr-svg'), front: '', vp: [500, 300], flicker: false };
  }

  // ═════════════════════ 花園／迷宮（透視的樹籬） ═════════════════════
  function hedge(o, maze) {
    var id = uid(), R = rng(o.seed || 6), d = '', b = [], f = [], C = cam(400, 500, 300), P = C.P;
    var sky = maze ? ['#3b2a3a', '#6a4a52'] : ['#f6eedc', '#dfe9d2'], green = maze ? '#22362a' : '#5f8a5c', FL = 1.3, HW = maze ? 1.2 : 2.4, HT = maze ? -1.6 : -0.6, zf = maze ? 14 : 26;
    d += lin(id + 's', 0, 0, 0, 1, [[0, sky[0]], [1, sky[1]]]);
    d += lin(id + 'l', 0, 0, 500, 0, [[0, dk(green, 0.1)], [1, mix(green, sky[1], 0.6)]], 1);
    d += lin(id + 'r', 1000, 0, 500, 0, [[0, dk(green, 0.2)], [1, mix(green, sky[1], 0.6)]], 1);
    d += lin(id + 'p', 0, 600, 0, 300, [[0, maze ? '#6a5846' : '#d8cdb4'], [1, mix(maze ? '#6a5846' : '#d8cdb4', sky[1], 0.7)]], 1);
    d += rad(id + 'g', 0.5, 0.5, 0.5, [[0, maze ? '#ffd0d8' : '#fff8e0', 0.6], [1, '#fff', 0]]);
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 's)'));
    if (!maze) for (var i = 0; i < 14; i++) b.push(ell(R() * 1000, 260 + R() * 30, 60 + R() * 90, 40 + R() * 40, mix('#7aa37a', sky[1], 0.45)));
    b.push(poly(C.hq(FL, -HW - 3, HW + 3, 0.5, zf), mix(green, maze ? '#2a3a2a' : '#9cc28a', 0.5)));
    b.push(poly(C.hq(FL - 0.001, -0.6, 0.6, 0.5, zf), 'url(#' + id + 'p)'));
    for (i = 0; i < 160; i++) { var z = 0.8 + R() * (zf - 1), x = -0.55 + R() * 1.1, p = P(x, FL, z); b.push(circ(p[0], p[1], Math.max(0.6, 0.025 * 400 / z), dk(maze ? '#6a5846' : '#d8cdb4', 0.25), 'opacity=".5"')); }
    [-1, 1].forEach(function (s) {
      b.push(poly(C.wq(s * HW, HT, FL, 0.5, zf), 'url(#' + id + (s < 0 ? 'l' : 'r') + ')'));
      b.push(poly(C.hq(HT, s * HW, s * (HW + 0.5), 0.5, zf), lt(green, 0.15), 'opacity=".8"'));
      for (var k = 0; k < 220; k++) {
        var z2 = 0.7 + R() * (zf - 0.8), y = HT + R() * (FL - HT), q = P(s * HW, y, z2), rr = Math.max(0.8, 0.07 * 400 / z2);
        b.push(circ(q[0], q[1], rr, R() < 0.5 ? dk(green, 0.25) : lt(green, 0.12), 'opacity=".55"'));
      }
      for (k = 0; k < 70; k++) {
        var z3 = 0.8 + R() * (zf - 1), y3 = HT + 0.1 + R() * (FL - HT - 0.4), q3 = P(s * HW, y3, z3), r3 = Math.max(0.8, 0.045 * 400 / z3);
        b.push(circ(q3[0], q3[1], r3, pick(R, maze ? ['#b8424f', '#d65a6a', '#8e2f3c'] : ['#e86a7a', '#f4a0b0', '#fff0f0', '#d84a5a'])) + circ(q3[0] - r3 * 0.3, q3[1] - r3 * 0.3, r3 * 0.35, '#fff', 'opacity=".35"'));
      }
    });
    // 玫瑰拱門
    var az = maze ? 9 : 8, a1 = P(-0.75, FL, az), a2 = P(0.75, FL, az), top = P(0, -1.4, az), w = a2[0] - a1[0], th = Math.max(4, 0.12 * 400 / az);
    b.push(ell(500, top[1] + 40, w, 140, 'url(#' + id + 'g)'));
    b.push('<path d="M' + r1(a1[0]) + ' ' + r1(a1[1]) + 'V' + r1(top[1] + w / 2) + 'A' + r1(w / 2) + ' ' + r1(w / 2) + ' 0 0 1 ' + r1(a2[0]) + ' ' + r1(top[1] + w / 2) + 'V' + r1(a2[1]) + '" fill="none" stroke="' + dk(green, 0.15) + '" stroke-width="' + r1(th) + '"/>');
    for (i = 0; i < 40; i++) { var t = R() * Math.PI, ax = 500 - Math.cos(t) * w / 2, ay = top[1] + w / 2 - Math.sin(t) * w / 2; b.push(circ(ax + R() * 6 - 3, ay + R() * 6 - 3, th * 0.45, pick(R, ['#e86a7a', '#f4a0b0', '#fff0f0']))); }
    if (!maze) f.push(rect(0, 560, 1000, 40, '#5f8a5c', 'opacity=".6"'));
    return { back: svg(d, b.join(''), 'tr-svg'), front: f.length ? svg('', f.join(''), 'tr-svg') : '', vp: [500, 300], light: !maze };
  }

  // ═════════════════════ 茶會長桌 ═════════════════════
  function tea(o) {
    var id = uid(), R = rng(o.seed || 13), d = '', b = [], f = [], C = cam(420, 500, 250), P = C.P, TY = 0.75, FL = 1.6, zn = 1.1, zf = 12;
    d += lin(id + 's', 0, 0, 0, 1, [[0, '#f8e9ee'], [0.7, '#f1dde2'], [1, '#e9cfd6']]);
    d += lin(id + 't', 0, 600, 0, 250, [[0, '#ffffff'], [1, '#f4e6ea']], 1);
    d += rad(id + 'g', 0.5, 0.5, 0.5, [[0, '#fff6d8', 0.9], [1, '#fff6d8', 0]]);
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 's)'));
    for (var i = 0; i < 16; i++) b.push(ell(i * 66 + R() * 20, 230, 70, 46, mix('#8cb08a', '#f1dde2', 0.35)));
    b.push(rect(0, 236, 1000, 380, mix('#a8c49a', '#f1dde2', 0.45)));
    // 三角旗
    var flags = '';
    for (i = 0; i < 18; i++) { var x = i * 58 + 10, y = 40 + Math.sin(i / 17 * Math.PI) * 30; flags += poly([[x, y], [x + 46, y + 2], [x + 23, y + 40]], pick(R, ['#f4a0b0', '#ffffff', '#c9e4f0', '#f7d77a', '#b8e0c0'])); }
    b.push('<path d="M0 40Q500 110 1000 40" fill="none" stroke="#b07a8a" stroke-width="2"/>' + flags);
    b.push(ell(500, 250, 280, 120, 'url(#' + id + 'g)'));
    // 椅子（兩側）
    var chairs = [];
    for (var z = zf - 1; z > zn; z -= 1.3) [-1, 1].forEach(function (s) { chairs.push([s, z]); });
    chairs.forEach(function (c) {
      var s = c[0], z = c[1], a = P(s * 1.15, -0.25, z), q = P(s * 1.15, FL, z), w = 0.55 * 420 / z;
      b.push(rect(a[0] - w / 2, a[1], w, q[1] - a[1], '#7a4a5a', 'rx="' + r1(w * 0.3) + '" opacity=".95"'));
      b.push(rect(a[0] - w * 0.36, a[1] + w * 0.16, w * 0.72, (q[1] - a[1]) * 0.42, '#c98a9a', 'rx="' + r1(w * 0.24) + '"'));
    });
    // 第十三張椅子（盡頭）
    var e1 = P(-0.42, -0.6, zf + 0.3), e2 = P(0.42, FL, zf + 0.3);
    if (o.focus) b.push(ell((e1[0] + e2[0]) / 2, (e1[1] + e2[1]) / 2, 90, 90, 'url(#' + id + 'g)'));
    b.push(rect(e1[0], e1[1], e2[0] - e1[0], e2[1] - e1[1], '#5a2e3e', 'rx="14"'));
    b.push(rect(e1[0] + 6, e1[1] + 6, e2[0] - e1[0] - 12, (e2[1] - e1[1]) * 0.4, '#e8b4c0', 'rx="10"'));
    // 長桌
    b.push(poly(C.hq(TY, -0.85, 0.85, zn, zf), 'url(#' + id + 't)'));
    b.push(poly(C.wq(-0.85, TY, TY + 0.35, zn, zf), '#f1e2e6'));
    b.push(poly(C.wq(0.85, TY, TY + 0.35, zn, zf), '#efe0e4'));
    for (z = zn + 0.2; z < zf; z += 0.36) [-1, 1].forEach(function (s) { var p = P(s * 0.85, TY + 0.35, z); b.push(circ(p[0], p[1], Math.max(0.8, 0.06 * 420 / z), '#ffffff')); });
    b.push(poly(C.hq(TY - 0.001, -0.08, 0.08, zn, zf), '#e8a0b0', 'opacity=".5"'));
    // 茶具
    for (z = zf - 0.8; z > zn + 0.3; z -= 1.3) [-0.5, 0.5].forEach(function (x) {
      var p = P(x, TY, z), k = 420 / z;
      b.push(ell(p[0], p[1], 0.16 * k, 0.05 * k, '#ffffff', 'stroke="#d8b0b8" stroke-width="1"'));
      b.push(path('M' + r1(p[0] - 0.08 * k) + ' ' + r1(p[1] - 0.09 * k) + 'h' + r1(0.16 * k) + 'l-' + r1(0.02 * k) + ' ' + r1(0.08 * k) + 'h-' + r1(0.12 * k) + 'z', pick(R, ['#ffffff', '#f7d7e0', '#d8ecf4'])));
    });
    var tp = P(0, TY, 4.2), k = 420 / 4.2;
    b.push(ell(tp[0], tp[1] - 0.14 * k, 0.17 * k, 0.15 * k, '#ffffff', 'stroke="#c9909e" stroke-width="2"') + path('M' + r1(tp[0] + 0.15 * k) + ' ' + r1(tp[1] - 0.16 * k) + 'l' + r1(0.14 * k) + ' -' + r1(0.08 * k), 'none', 'stroke="#c9909e" stroke-width="' + r1(0.03 * k) + '"') + ell(tp[0], tp[1] - 0.29 * k, 0.05 * k, 0.03 * k, '#c9909e'));
    var cs = P(0, TY, 7.5), k2 = 420 / 7.5;
    b.push(line([cs[0], cs[1]], [cs[0], cs[1] - 0.6 * k2], '#c9a060', 2) + [0.1, 0.3, 0.5].map(function (h, j) { return ell(cs[0], cs[1] - h * k2, (0.26 - j * 0.06) * k2, 0.04 * k2, '#ffffff', 'stroke="#c9a060" stroke-width="1"') + circ(cs[0] - 0.05 * k2, cs[1] - (h + 0.04) * k2, 0.035 * k2, '#f0a0b0'); }).join(''));
    f.push(path('M-20 600L-20 470Q150 430 260 600Z', '#7a4a5a') + path('M1020 600L1020 470Q850 430 740 600Z', '#7a4a5a'));
    return { back: svg(d, b.join(''), 'tr-svg'), front: svg('', f.join(''), 'tr-svg'), vp: [500, 250], light: true };
  }

  // ═════════════════════ 滿牆的時鐘 ═════════════════════
  function clockRoom(o) {
    var id = uid(), R = rng(o.seed || 21), d = '', b = [], t = hm(o.time, 3, 59);
    d += lin(id + 'w', 0, 0, 0, 1, [[0, '#ead9c8'], [1, '#c4a892']]);
    d += rad(id + 'g', 0.5, 0.5, 0.5, [[0, '#fff4dc', 0.85], [1, '#fff4dc', 0]]);
    d += rad(id + 'f', 0.4, 0.35, 0.7, [[0, '#fffaf0'], [1, '#e6d6bf']]);
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 'w)'));
    for (var i = 0; i < 25; i++) b.push(rect(i * 40, 0, 20, 470, '#d8c2ad', 'opacity=".45"'));
    b.push(ell(500, 220, 380, 260, 'url(#' + id + 'g)'));
    var spots = [];
    for (i = 0; i < 26; i++) {
      var r = 22 + R() * 46, x = 40 + R() * 920, y = 40 + R() * 340, ok = true;
      for (var j = 0; j < spots.length; j++) { var s = spots[j]; if (Math.hypot(s[0] - x, s[1] - y) < s[2] + r + 6) { ok = false; break; } }
      if (!ok || (x > 400 && x < 600)) continue;
      spots.push([x, y, r]);
      var frame = pick(R, ['#7a5230', '#b8945a', '#5a3a28', '#c9a668', '#8a6a4a']), shape = R();
      if (shape < 0.6) b.push(circ(x + 3, y + 4, r + 5, '#000', 'opacity=".18"') + circ(x, y, r + 5, frame) + circ(x, y, r, 'url(#' + id + 'f)'));
      else b.push(rect(x - r - 5, y - r * 1.2 - 5, r * 2 + 10, r * 2.4 + 10, frame, 'rx="' + r1(r * 0.3) + '"') + circ(x, y - r * 0.2, r * 0.85, 'url(#' + id + 'f)'));
      b.push(clockFace(x, shape < 0.6 ? y : y - r * 0.2, shape < 0.6 ? r : r * 0.85, t[0], t[1], '#3a2a1a', false));
    }
    b.push(rect(430, 90, 140, 420, '#5a3a24', 'rx="18"') + rect(445, 110, 110, 110, '#3a2416', 'rx="55"') + circ(500, 165, 48, 'url(#' + id + 'f)') + clockFace(500, 165, 48, t[0], t[1], '#2a1c10', true) + rect(460, 250, 80, 220, '#2a1a10', 'rx="8"') + '<g class="pend" style="transform-origin:500px 255px">' + line([500, 255], [500, 400], '#c9a668', 3) + circ(500, 410, 18, '#d8b470') + '</g>');
    b.push(rect(0, 470, 1000, 130, '#6a4a36') + rect(0, 470, 1000, 8, '#3a2618'));
    return { back: svg(d, b.join(''), 'tr-svg'), front: '', vp: [500, 300], light: true };
  }

  // ═════════════════════ 其他（森林、洞窟、海、夜空、虛空） ═════════════════════
  function forest(o) {
    var id = uid(), R = rng(o.seed || 31), d = '', b = [];
    d += lin(id + 's', 0, 0, 0, 1, [[0, '#2a3a30'], [1, '#0b130c']]);
    d += lin(id + 'r', 0, 0, 0, 1, [[0, '#e8ffd8', 0.35], [1, '#e8ffd8', 0]]);
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 's)'));
    [[0.35, 40, '#1d2b20'], [0.6, 26, '#141f16'], [1, 12, '#0a110b']].forEach(function (L) {
      for (var i = 0; i < L[1]; i++) { var x = R() * 1040 - 20, w = (6 + R() * 16) / L[0] * 0.5; b.push(rect(x, 0, w, 470 + L[0] * 130, L[2])); }
      if (L[0] < 1) b.push(rect(0, 0, 1000, 600, '#9ab89a', 'opacity=".07"'));
    });
    b.push(poly([[560, 0], [640, 0], [760, 600], [480, 600]], 'url(#' + id + 'r)', 'opacity=".6"'));
    b.push(rect(0, 520, 1000, 80, '#0b120c'));
    return { back: svg(d, b.join(''), 'tr-svg'), front: '', vp: [500, 300] };
  }
  function cave(o) {
    var id = uid(), R = rng(o.seed || 41), d = '', b = [];
    d += rad(id + 't', 0.5, 0.65, 0.6, [[0, '#ffb060', 0.5], [1, '#ffb060', 0]]);
    b.push(rect(0, 0, 1000, 600, '#140f0c'));
    b.push(ell(500, 390, 420, 300, 'url(#' + id + 't)'));
    for (var k = 0; k < 4; k++) {
      var inset = k * 70, pl = [], pr = [];
      for (var y = 0; y <= 600; y += 50) { pl.push([inset + R() * 60, y]); pr.push([1000 - inset - R() * 60, y]); }
      var c = mix('#3a2a20', '#140f0c', k * 0.25);
      b.push(poly([[0, 0]].concat(pl).concat([[0, 600]]), c) + poly([[1000, 0]].concat(pr).concat([[1000, 600]]), c));
      b.push(path('M0 0H1000V' + (40 + k * 30) + 'Q500 ' + (150 + k * 40) + ' 0 ' + (40 + k * 30) + 'Z', c));
    }
    b.push(rect(0, 540, 1000, 60, '#0c0907'));
    return { back: svg(d, b.join(''), 'tr-svg'), front: '', vp: [500, 330] };
  }
  function sea(o) {
    var id = uid(), R = rng(o.seed || 51), d = '', b = [];
    d += lin(id + 's', 0, 0, 0, 1, [[0, '#0d1830'], [1, '#1d3a55']]);
    d += rad(id + 'm', 0.5, 0.5, 0.5, [[0, '#fffbe0', 0.6], [1, '#fffbe0', 0]]);
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 's)'));
    for (var i = 0; i < 80; i++) b.push(circ(R() * 1000, R() * 260, R() * 1.4 + 0.3, '#fff', 'opacity="' + r1(0.3 + R() * 0.6) + '"'));
    b.push(ell(700, 140, 160, 160, 'url(#' + id + 'm)') + circ(700, 140, 34, '#fbf6dc'));
    b.push(rect(0, 300, 1000, 300, '#0a1626'));
    for (i = 0; i < 90; i++) { var y = 305 + Math.pow(R(), 1.6) * 295, w = 10 + (y - 300) * 0.35 * R(); b.push(rect(700 - w / 2 + (R() - 0.5) * (y - 280) * 0.9, y, w, 1.6, '#fbf6dc', 'opacity="' + r1(0.15 + R() * 0.45) + '"')); }
    return { back: svg(d, b.join(''), 'tr-svg'), front: '', vp: [500, 300] };
  }
  function night(o) {
    var id = uid(), R = rng(o.seed || 61), d = '', b = [];
    d += lin(id + 's', 0, 0, 0, 1, [[0, '#0a0e22'], [1, '#232a4a']]);
    d += rad(id + 'm', 0.5, 0.5, 0.5, [[0, '#fffbe0', 0.5], [1, '#fffbe0', 0]]);
    b.push(rect(0, 0, 1000, 600, 'url(#' + id + 's)'));
    for (var i = 0; i < 140; i++) b.push(circ(R() * 1000, R() * 420, R() * 1.5 + 0.3, '#fff', 'opacity="' + r1(0.25 + R() * 0.7) + '"'));
    b.push(ell(760, 120, 140, 140, 'url(#' + id + 'm)') + circ(760, 120, 30, '#fbf6dc'));
    b.push(path('M0 460Q200 380 420 450T1000 420V600H0Z', '#141a30') + path('M0 520Q260 470 520 520T1000 500V600H0Z', '#0b0f1e'));
    return { back: svg(d, b.join(''), 'tr-svg'), front: '', vp: [500, 300] };
  }
  function voidArt() {
    var id = uid(), d = rad(id + 'v', 0.5, 0.5, 0.6, [[0, '#3a3046'], [1, '#0a080e']]), b = [rect(0, 0, 1000, 600, 'url(#' + id + 'v)')];
    for (var i = 0; i < 6; i++) b.push(circ(500, 300, 60 + i * 70, 'none', 'stroke="#c9b0e0" stroke-opacity="' + r1(0.12 - i * 0.015) + '" stroke-width="1.5"'));
    return { back: svg(d, b.join(''), 'tr-svg'), front: '', vp: [500, 300] };
  }

  var ARTS = {
    train: train, platform: platform, window: trainWindow, library: library, archive: archive, clocktower: clocktower, study: study,
    storm: function (o) { return city(o, true); }, city: function (o) { return city(o, false); },
    garden: function (o) { return hedge(o, false); }, maze: function (o) { return hedge(o, true); }, tea: tea, clock: clockRoom,
    forest: forest, cave: cave, sea: sea, night: night, void: voidArt
  };
  var MOODS = ['night', 'day', 'fog', 'red', 'warm', 'dark'];
  var MOOD_ZH = { night: '冷光夜車', day: '日常', fog: '濃霧', red: '警示紅光', warm: '昏黃舊燈', dark: '停電' };
  var CACHE = {}, CKEYS = [];
  function render(art, o) {
    o = o || {};
    var fn = ARTS[art] || ARTS.void, key = [art, o.mood || '', o.seed || 0, o.sign || '', o.signSub || '', o.figure ? 1 : 0, o.time || '', o.focus ? 1 : 0, o.train === false ? 0 : 1].join('|');
    if (CACHE[key]) return CACHE[key];
    var out;
    try { out = fn(o); } catch (e) { out = voidArt(); }
    CACHE[key] = out; CKEYS.push(key);
    if (CKEYS.length > 24) delete CACHE[CKEYS.shift()];
    return out;
  }

  // ═════════════════════ 人物半身剪影 ═════════════════════
  function bust(n, o) {
    o = o || {};
    var t = [n.look, n.role, n.name, n.voice].join(' '), h = +n.hue || 0, id = uid();
    var shadow = /影子|黑影|幽靈|剪影|輪廓|不明|異形|鬼/.test(t), bunny = /兔/.test(t), top = /禮帽|高帽|帽匠/.test(t), cap = /制服帽|車掌|乘務|列車長|站務|警帽|鴨舌帽/.test(t);
    var longH = /長髮|黑長|及腰|披肩/.test(t), bun = /婆婆|奶奶|髮髻|老太|盤髮/.test(t), twin = /雙馬尾/.test(t), glasses = /眼鏡/.test(t), child = /少年|少女|女孩|男孩|小孩|孩子|童/.test(t);
    var collar = /制服|西裝|襯衫|乘務|車掌|館長|管家/.test(t), old = /老|婆婆|爺爺|奶奶/.test(t);
    var sc = child ? 0.86 : 1, Y = child ? 18 : 0;
    var body = 'M10 172C13 132 33 116 60 116S107 132 110 172Z', head = 'M60 44c15 0 25 12 25 28 0 18-11 31-25 31S35 90 35 72c0-16 10-28 25-28z';
    var hair = '';
    if (bun) hair += 'M60 40c16 0 27 11 27 28 0 5-1 9-3 12-2-14-11-24-24-24S38 66 36 80c-2-3-3-7-3-12 0-17 11-28 27-28zM60 24a12 11 0 1 1 0 22 12 11 0 1 1 0-22z';
    else if (longH) hair += 'M60 38c18 0 29 13 29 32 0 26 6 44 12 56-16 4-30 0-34-10l-7-48-7 48c-4 10-18 14-34 10 6-12 12-30 12-56 0-19 11-32 29-32z';
    else if (twin) hair += 'M60 40c17 0 27 12 27 30 0 3-1 6-2 8-3-12-12-20-25-20s-22 8-25 20c-1-2-2-5-2-8 0-18 10-30 27-30zM22 62c-10 10-12 32-4 48 4-14 10-22 16-26zM98 62c10 10 12 32 4 48-4-14-10-22-16-26z';
    else if (h % 2) hair += 'M60 40c17 0 27 12 27 30 0 6-1 12-3 16-1-14-6-24-14-28-6 6-18 8-30 6-3 6-4 14-4 22-2-4-3-10-3-16 0-18 10-30 27-30z';
    else hair += 'M60 40c18 0 28 13 28 32 0 10-2 18-4 22l-2-18c-8-2-16-8-20-16-6 8-16 14-26 16l-2 18c-2-4-4-12-4-22 0-19 10-32 30-32z';
    var dark = 'hsl(' + h + ' 28% ' + (shadow ? 8 : 15) + '%)', rim = 'hsl(' + h + ' 70% ' + (shadow ? 85 : 78) + '%)', cloth = 'hsl(' + h + ' 32% 20%)', skin = 'hsl(' + ((h + 20) % 360) + ' 18% 24%)';
    var defs = '<linearGradient id="' + id + 'b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + cloth + '"/><stop offset="1" stop-color="hsl(' + h + ' 35% 7%)"/></linearGradient>' +
      '<radialGradient id="' + id + 'g" cx=".5" cy=".55" r=".5"><stop offset="0" stop-color="' + rim + '" stop-opacity=".35"/><stop offset="1" stop-color="' + rim + '" stop-opacity="0"/></radialGradient>';
    var g = '<ellipse cx="60" cy="110" rx="58" ry="62" fill="url(#' + id + 'g)" class="halo"/>';
    var parts = [];
    if (bunny) parts.push('M44 46c-8-20-8-38 0-42 6 6 8 24 6 42zM76 46c8-20 8-38 0-42-6 6-8 24-6 42z');
    parts.push(body, 'M52 98h16v20H52z', head);
    if (hair) parts.push(hair);
    if (top) parts.push('M30 48h60v6H30zM42 16h36v34H42z');
    if (cap) parts.push('M36 52c2-14 12-20 24-20s22 6 24 20zM34 52h52l8 6H30z');
    if (shadow) {
      g += parts.map(function (p) { return '<path d="' + p + '" fill="hsl(' + h + ' 30% 70% / .06)" stroke="' + rim + '" stroke-opacity=".55" stroke-width="1.3"/>'; }).join('');
    } else {
      g += '<g transform="translate(-2.2 -1.5)" opacity=".75">' + parts.map(function (p) { return '<path d="' + p + '" fill="' + rim + '"/>'; }).join('') + '</g>';
      g += '<path d="' + body + '" fill="url(#' + id + 'b)"/><path d="M52 98h16v20H52z" fill="' + skin + '"/><path d="' + head + '" fill="' + skin + '"/>';
      if (bunny) g += '<path d="M44 46c-8-20-8-38 0-42 6 6 8 24 6 42zM76 46c8-20 8-38 0-42-6 6-8 24-6 42z" fill="' + dark + '"/><path d="M45 40c-4-14-4-26 0-30 2 6 3 18 2 30zM75 40c4-14 4-26 0-30-2 6-3 18-2 30z" fill="hsl(' + h + ' 50% 70% / .35)"/>';
      g += '<path d="' + hair + '" fill="' + dark + '"/>';
      if (collar) g += '<path d="M44 118l16 20 16-20-6-4-10 12-10-12z" fill="hsl(' + h + ' 20% 78% / .8)"/><path d="M58 128h4l2 20h-8z" fill="hsl(' + ((h + 180) % 360) + ' 40% 40%)"/>';
      else g += '<path d="M46 118c4 8 9 12 14 12s10-4 14-12" fill="none" stroke="hsl(' + h + ' 40% 60% / .5)" stroke-width="2"/>';
      if (top) g += '<path d="M30 48h60v6H30zM42 16h36v34H42z" fill="' + dark + '"/><path d="M42 40h36v5H42z" fill="hsl(' + h + ' 60% 55%)"/>';
      if (cap) g += '<path d="M36 52c2-14 12-20 24-20s22 6 24 20z" fill="hsl(' + h + ' 30% 18%)"/><path d="M34 52h52l8 6H30z" fill="hsl(' + h + ' 25% 10%)"/><circle cx="60" cy="42" r="3" fill="#d8b470"/>';
      if (glasses) g += '<g fill="none" stroke="' + rim + '" stroke-opacity=".7" stroke-width="1.6"><circle cx="51" cy="74" r="6"/><circle cx="69" cy="74" r="6"/><path d="M57 74h6"/></g>';
      if (old) g += '<path d="M46 86c4 3 8 3 10 1M64 87c2 2 6 2 10-1" stroke="hsl(' + h + ' 20% 50% / .35)" stroke-width="1" fill="none"/>';
    }
    return '<svg class="tr-bust" viewBox="0 0 120 172" aria-hidden="true" focusable="false"><defs>' + defs + '</defs><g transform="translate(' + r1(60 - 60 * sc) + ' ' + r1(Y + 172 - 172 * sc) + ') scale(' + sc + ')">' + g + '</g></svg>';
  }

  var API = { ARTS: Object.keys(ARTS), MOODS: MOODS, MOOD_ZH: MOOD_ZH, render: render, bust: bust };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.TRPGScenes = API;
})(typeof window !== 'undefined' ? window : this);

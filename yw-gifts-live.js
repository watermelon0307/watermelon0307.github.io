/* 心意禮物的畫面（window.YWGifts）：五檔原創禮物的動畫與靜態圖。
   ── 全部是程式畫的（Canvas 2D），沒有外部圖檔；用到才載，不放進開機清單 ──
   每一檔是一個「時間 → 畫面」的函式 draw(c, w, h, t)，t 從 0 到 1，同一個 t 永遠畫出同一張：
     動畫＝照時間一張一張畫；靜態卡（聊天卡片、商城、減少動態效果時）＝畫 t＝STILL 那一張。
   名稱、說明、價格、檔次由後端給（index.app.js 的 YW_LIVE_GIFTS，GET /api/life/gift-live），這裡只管 id 對應的畫面與長度。
   YWGifts.still(id, w, h) → data URL（會快取）；YWGifts.sheet(…) 是聊天與通話共用的送禮底板（挑、附一句話、送出，帶操作編號）；YWGifts.play(id, { host, title, note, onEnd }) → { stop }。
   點一下或按「跳過」馬上收掉；減少動態效果時只顯示靜態那一張。 */
(function () {
  'use strict';
  if (window.YWGifts) return;
  var TAU = Math.PI * 2;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }
  function out(x) { return 1 - Math.pow(1 - x, 3); }
  function io(x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function back(x) { var c = 1.4; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }
  function mix(a, b, k) { return a + (b - a) * k; }
  function rgb(a, b, k, o) { return 'rgba(' + Math.round(mix(a[0], b[0], k)) + ',' + Math.round(mix(a[1], b[1], k)) + ',' + Math.round(mix(a[2], b[2], k)) + ',' + (o == null ? 1 : o) + ')'; }
  // 固定種子的亂數：同一檔每次都長一樣
  function rnd(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function many(n, seed, fn) { var r = rnd(seed), l = []; for (var i = 0; i < n; i++) l.push(fn(r, i)); return l; }
  function sky(c, w, h, stops) { var g = c.createLinearGradient(0, 0, 0, h); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); c.fillStyle = g; c.fillRect(0, 0, w, h); }
  function glow(c, x, y, r, col, a) {
    if (a <= .004 || r <= 0) return;
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + col + ',' + a + ')'); g.addColorStop(.35, 'rgba(' + col + ',' + a * .42 + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function rr(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function lin(c, x0, y0, x1, y1, stops) { var g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; }

  // ============================================================ 一、一盞小燈
  var MOTES = many(34, 71, function (r) { return { x: r() * 2 - 1, y: r(), s: .4 + r() * 1.1, d: r(), w: r() * TAU }; });
  function lamp(c, w, h, t) {
    var s = Math.min(w * 1.35, h * .98), cx = w / 2, cy = h * .5, on = io(seg(t, .16, .52)), fl = 1 + Math.sin(t * 47) * .035 + Math.sin(t * 91 + 1) * .025;
    sky(c, w, h, [[0, '#10141F'], [.55, '#1B1C2B'], [1, '#2A2028']]);
    // 牆上的暖光、桌面
    c.globalCompositeOperation = 'lighter';
    glow(c, cx, cy + s * .02, s * (.35 + .5 * on) * fl, '255,170,92', .5 * on);
    glow(c, cx, cy + s * .02, s * 1.05 * fl, '214,112,62', .22 * on);
    c.globalCompositeOperation = 'source-over';
    var ty = cy + s * .3;
    c.fillStyle = lin(c, 0, ty, 0, h, [[0, rgb([26, 20, 26], [74, 45, 38], on)], [1, '#120E13']]); c.fillRect(0, ty, w, h - ty);
    c.save(); c.translate(cx, ty + s * .045); c.scale(1, .17); c.globalCompositeOperation = 'lighter'; glow(c, 0, 0, s * .52 * fl, '255,186,112', .75 * on); c.restore();
    c.save(); c.translate(cx, cy); var k = s / 100, up = 1 - out(seg(t, 0, .2)); c.translate(0, up * 6 * k); c.globalAlpha = 1 - up; c.scale(k, k);
    // 影子
    c.fillStyle = 'rgba(8,5,8,.5)'; c.beginPath(); c.ellipse(0, 32, 17, 2.6, 0, 0, TAU); c.fill();
    // 提把
    c.strokeStyle = lin(c, -14, -40, 14, -20, [[0, '#6B5A48'], [.45, '#D9B98A'], [1, '#54453A']]); c.lineWidth = 1.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-10.5, -21); c.bezierCurveTo(-13, -43, 13, -43, 10.5, -21); c.stroke();
    var metal = lin(c, -15, 0, 15, 0, [[0, '#3B312C'], [.28, '#A98A63'], [.42, '#EBCF9F'], [.6, '#8B6E50'], [1, '#2F2723']]);
    c.fillStyle = metal;
    c.beginPath(); c.moveTo(-4.5, -29); c.lineTo(4.5, -29); c.lineTo(5.5, -25.5); c.quadraticCurveTo(12, -24, 13, -19.5); c.lineTo(-13, -19.5); c.quadraticCurveTo(-12, -24, -5.5, -25.5); c.closePath(); c.fill();
    // 玻璃
    c.beginPath(); c.moveTo(-11.5, -19.5); c.bezierCurveTo(-17, -8, -17, 12, -11.5, 23); c.lineTo(11.5, 23); c.bezierCurveTo(17, 12, 17, -8, 11.5, -19.5); c.closePath();
    c.save(); c.clip();
    c.fillStyle = rgb([64, 72, 96], [255, 190, 110], on, .16 + .16 * on); c.fillRect(-20, -22, 40, 48);
    c.globalCompositeOperation = 'lighter'; glow(c, 0, 7, 24 * fl, '255,196,116', .9 * on);
    c.restore();
    // 燭與火
    c.fillStyle = lin(c, -4, 0, 4, 0, [[0, '#B99B7E'], [.4, '#F6E3C7'], [1, '#A58468']]); rr(c, -4, 13, 8, 10, 1.2); c.fill();
    c.strokeStyle = '#4A382D'; c.lineWidth = .7; c.beginPath(); c.moveTo(0, 13); c.lineTo(.3, 10.6); c.stroke();
    if (on > 0) {
      var fh = 11 * on * fl, sw = Math.sin(t * 38) * .9;
      [[1, '#FF9D45', 3.3], [.74, '#FFD27A', 2.3], [.44, '#FFF8E2', 1.3]].forEach(function (f) {
        c.fillStyle = f[1]; c.beginPath(); c.moveTo(0, 11.6); c.bezierCurveTo(-f[2] * 1.35, 10, -f[2], 11 - fh * f[0] * .45, sw * f[0], 11 - fh * f[0]); c.bezierCurveTo(f[2], 11 - fh * f[0] * .45, f[2] * 1.35, 10, 0, 11.6); c.fill();
      });
    }
    // 玻璃的反光與邊
    c.strokeStyle = rgb([150, 165, 195], [255, 222, 176], on, .5); c.lineWidth = .7;
    c.beginPath(); c.moveTo(-11.5, -19.5); c.bezierCurveTo(-17, -8, -17, 12, -11.5, 23); c.moveTo(11.5, -19.5); c.bezierCurveTo(17, -8, 17, 12, 11.5, 23); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.34)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-10.6, -13); c.bezierCurveTo(-13.4, -5, -13.4, 6, -11, 14); c.stroke();
    c.strokeStyle = metal; c.lineWidth = .9; c.beginPath(); c.moveTo(0, -19.5); c.lineTo(0, -15); c.stroke();
    c.fillStyle = metal; rr(c, -14, 22.4, 28, 4, 1.6); c.fill(); rr(c, -16.5, 26, 33, 5.4, 2.4); c.fill();
    c.restore();
    // 飛起來的小光點
    c.globalCompositeOperation = 'lighter';
    MOTES.forEach(function (m) {
      var p = seg(t, .3 + m.d * .3, 1.12 + m.d * .3), a = Math.sin(p * Math.PI) * on;
      glow(c, cx + (m.x * .42 + Math.sin(p * 4 + m.w) * .035) * s, cy + s * .16 - (p * .62 + m.y * .08) * s, s * .012 * m.s * 1.6, '255,206,138', a * .9);
    });
    c.globalCompositeOperation = 'source-over';
  }

  // ============================================================ 二、一罐紙星
  var STAR_C = [['#F4C7B8', '#D98E86'], ['#F5DDA6', '#D9AB62'], ['#BFD8E4', '#7FA9C4'], ['#CFC4E6', '#9685C2'], ['#CFE0C3', '#8DB08A']];
  var STARS = (function () {
    var l = [], r = rnd(913), rows = [[-9, -3, 3, 9], [-12, -6, 0, 6, 12], [-9.5, -3.2, 3.2, 9.5], [-12, -6, 0, 6, 12], [-9, -3, 3, 9.4], [-6, 0, 6.2]];
    rows.forEach(function (row, y) { row.forEach(function (x) { l.push({ x: x + (r() - .5) * 1.6, y: 24.5 - y * 5.4 + (r() - .5) * 1.4, a: r() * TAU, c: STAR_C[Math.floor(r() * 5)], s: 3.7 + r() * .7, o: 0, dx: (r() - .5) * 8, sp: (r() < .5 ? -1 : 1) * (2 + r() * 3) }); }); });
    l.forEach(function (s, i) { s.o = i / l.length; });
    return l;
  })();
  function paperStar(c, x, y, s, a, col, lit) {
    c.save(); c.translate(x, y); c.rotate(a);
    // 摺出來的五角星：圓潤的五個角，每一瓣一亮一暗
    for (var i = 0; i < 5; i++) {
      c.save(); c.rotate(i * TAU / 5);
      c.fillStyle = col[0]; c.beginPath(); c.moveTo(0, 0); c.lineTo(-s * .36, -s * .5); c.quadraticCurveTo(-s * .14, -s * 1.02, 0, -s * 1.04); c.closePath(); c.fill();
      c.fillStyle = col[1]; c.beginPath(); c.moveTo(0, 0); c.lineTo(s * .36, -s * .5); c.quadraticCurveTo(s * .14, -s * 1.02, 0, -s * 1.04); c.closePath(); c.fill();
      c.restore();
    }
    if (lit > 0) { c.globalAlpha *= lit * .5; c.fillStyle = '#FFF6DC'; c.beginPath(); c.arc(0, 0, s * .34, 0, TAU); c.fill(); }
    c.restore();
  }
  var DUST = many(46, 377, function (r) { return { x: r(), y: r(), s: .4 + r(), w: r() * TAU }; });
  function jarPath(c) {
    c.beginPath(); c.moveTo(-10.5, -21); c.lineTo(-10.5, -17); c.bezierCurveTo(-11, -13, -18.5, -12, -18.5, -4); c.lineTo(-18.5, 22); c.quadraticCurveTo(-18.5, 30, -11, 30); c.lineTo(11, 30); c.quadraticCurveTo(18.5, 30, 18.5, 22); c.lineTo(18.5, -4); c.bezierCurveTo(18.5, -12, 11, -13, 10.5, -17); c.lineTo(10.5, -21); c.closePath();
  }
  function stars(c, w, h, t) {
    var s = Math.min(w * 1.35, h * 1.12), cx = w / 2, cy = h * .48, lit = io(seg(t, .62, .9));
    sky(c, w, h, [[0, '#1A2036'], [.6, '#2C3153'], [1, '#4A4168']]);
    c.globalCompositeOperation = 'lighter';
    DUST.forEach(function (d) { glow(c, d.x * w, d.y * h * .86, s * .008 * d.s, '222,226,255', .35 + .35 * Math.sin(t * 9 + d.w)); });
    glow(c, cx, cy + s * .1, s * .78, '255,206,150', .1 + .42 * lit);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = 'rgba(18,16,34,.42)'; c.beginPath(); c.ellipse(cx, cy + s * .315, s * .25, s * .026, 0, 0, TAU); c.fill();
    var k = s / 100, inn = out(seg(t, 0, .12)); c.save(); c.translate(cx, cy + (1 - inn) * 5 * k); c.globalAlpha = inn; c.scale(k, k);
    // 罐子後面
    jarPath(c); c.fillStyle = 'rgba(196,212,240,.13)'; c.fill();
    c.fillStyle = 'rgba(214,226,250,.2)'; c.beginPath(); c.ellipse(0, -21, 10.5, 2.3, 0, 0, TAU); c.fill();
    // 星星一顆一顆掉進來
    STARS.forEach(function (q) {
      var a = .1 + q.o * .46, p = seg(t, a, a + .16); if (p <= 0) return;
      var y, x, land = .72;
      if (p < land) { var f = p / land; y = mix(-62, q.y, f * f); x = mix(q.dx, q.x, f < .5 ? 0 : (f - .5) * 2); if (y < -17) x = Math.max(-6.5, Math.min(6.5, x * .7)); }
      else { var b = (p - land) / (1 - land); y = q.y - Math.sin(b * Math.PI) * 1.7; x = q.x; }
      paperStar(c, x, y, q.s, q.a + (1 - Math.min(1, p / land)) * q.sp, q.c, lit);
    });
    if (lit > 0) { c.save(); jarPath(c); c.clip(); c.globalCompositeOperation = 'lighter'; glow(c, 0, 10, 27, '255,196,120', .3 * lit); STARS.forEach(function (q, i) { glow(c, q.x, q.y, 4.2, '255,214,150', .16 * lit * (.7 + .3 * Math.sin(t * 22 + i))); }); c.restore(); }
    // 罐子前面：邊、反光
    jarPath(c); c.strokeStyle = 'rgba(226,236,255,.62)'; c.lineWidth = .8; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.7; c.lineCap = 'round'; c.beginPath(); c.moveTo(-15.4, -3); c.lineTo(-15.4, 17); c.stroke(); c.lineWidth = 1.2; c.beginPath(); c.moveTo(-15.4, 20.4); c.lineTo(-15.4, 22.4); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(14.6, 0); c.lineTo(14.6, 23); c.stroke();
    // 瓶口的繩子與小吊牌
    c.strokeStyle = '#E2C79C'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(-10.9, -15.6); c.quadraticCurveTo(0, -13.2, 10.9, -15.6); c.stroke(); c.beginPath(); c.moveTo(-10.8, -14.2); c.quadraticCurveTo(0, -11.8, 10.8, -14.2); c.stroke();
    c.lineWidth = .6; c.beginPath(); c.moveTo(7, -13.4); c.quadraticCurveTo(10, -8, 9.4, -4.6); c.stroke();
    c.save(); c.translate(9.4, -4.8); c.rotate(.12 + Math.sin(t * 14) * .05); c.fillStyle = '#F7EBD6'; rr(c, -3.2, 0, 6.4, 8.6, 1); c.fill(); c.fillStyle = '#C9857A'; c.beginPath(); c.moveTo(0, 6); c.bezierCurveTo(-3, 3.8, -1.6, 2, 0, 3.4); c.bezierCurveTo(1.6, 2, 3, 3.8, 0, 6); c.fill(); c.restore();
    // 軟木塞：最後才蓋上
    var cap = out(seg(t, .6, .72)); if (cap > 0) { c.globalAlpha = inn * cap; c.translate(0, (1 - cap) * -12); c.fillStyle = lin(c, -10, 0, 10, 0, [[0, '#9A7650'], [.35, '#D8B384'], [1, '#8A6642']]); rr(c, -9.4, -27.5, 18.8, 8, 1.8); c.fill(); c.fillStyle = 'rgba(255,240,214,.35)'; c.beginPath(); c.ellipse(0, -27, 9, 1.6, 0, 0, TAU); c.fill(); }
    c.restore();
  }

  // ============================================================ 三、雨天的傘
  var RAIN = many(120, 57, function (r) { return { x: r(), y: r(), l: .5 + r() * .8, v: .8 + r() * .6 }; });
  var PETAL = many(54, 219, function (r) { return { x: r(), y: r(), s: .55 + r() * .8, v: .16 + r() * .16, a: r() * TAU, w: 1 + r() * 2, c: r() }; });
  function petal(c, x, y, s, a, col, o) { c.save(); c.translate(x, y); c.rotate(a); c.scale(1, .5 + .5 * Math.abs(Math.cos(a * 1.7))); c.globalAlpha *= o; c.fillStyle = col; c.beginPath(); c.moveTo(0, s); c.bezierCurveTo(-s * 1.1, s * .2, -s * .7, -s, 0, -s * .72); c.bezierCurveTo(s * .7, -s, s * 1.1, s * .2, 0, s); c.fill(); c.restore(); }
  function umbrella(c, w, h, t) {
    var s = Math.min(w * 1.15, h * .95), cx = w / 2, cy = h * .47, op = back(seg(t, .2, .42)), clr = io(seg(t, .46, .78)), k = s / 100;
    var A = [[44, 52, 68], [72, 82, 100], [104, 112, 128]], B = [[240, 196, 180], [246, 220, 200], [214, 224, 228]];
    sky(c, w, h, [[0, rgb(A[0], [128, 150, 186], clr)], [.5, rgb(A[1], B[0], clr)], [1, rgb(A[2], B[1], clr)]]);
    c.globalCompositeOperation = 'lighter'; glow(c, w * .72, h * .2, s * .8, '255,226,184', .34 * clr); c.globalCompositeOperation = 'source-over';
    // 地上的水光
    var gy = cy + s * .43; c.fillStyle = lin(c, 0, gy, 0, h, [[0, rgb([58, 66, 82], [214, 178, 170], clr, .9)], [1, rgb([38, 44, 58], [168, 142, 150], clr)]]); c.fillRect(0, gy, w, h - gy);
    [0, 1, 2, 3].forEach(function (i) { var p = (t * 5 + i * .27) % 1; c.strokeStyle = 'rgba(255,255,255,' + (.34 * (1 - p) * (1 - clr)) + ')'; c.lineWidth = Math.max(1, k * .4); c.beginPath(); c.ellipse(cx + [-34, 26, -14, 40][i] * k, gy + [7, 12, 17, 6][i] * k, (2 + p * 7) * k, (.5 + p * 1.7) * k, 0, 0, TAU); c.stroke(); });
    // 雨：傘下面不下雨；放晴之後停
    var half = 33 * k * Math.max(0, op);
    if (clr < 1) {
      c.strokeStyle = 'rgba(214,226,244,' + .55 * (1 - clr) + ')'; c.lineWidth = Math.max(1, k * .42); c.lineCap = 'round'; c.beginPath();
      RAIN.forEach(function (d) { var y = ((d.y + t * 5.2 * d.v) % 1.12 - .06) * h, x = d.x * w; if (op > .1 && Math.abs(x - cx) < half * .96 && y > cy - 16 * k && y < gy + 5 * k) return; if (y > gy + 14 * k) return; c.moveTo(x, y); c.lineTo(x - k * .8, y + d.l * 6 * k); }); c.stroke();
    }
    // 傘
    c.save(); c.translate(cx, cy); c.scale(k, k); var inn = out(seg(t, .04, .2)); c.globalAlpha = inn; c.translate(0, (1 - inn) * 9 + Math.sin(t * 9) * .5); c.rotate(Math.sin(t * 7) * .02 - .05);
    c.lineCap = 'round';
    c.strokeStyle = lin(c, -1, 0, 1, 0, [[0, '#7A5641'], [.5, '#C49A78'], [1, '#6A4836']]); c.lineWidth = 1.7; c.beginPath(); c.moveTo(0, -24); c.lineTo(0, 30); c.stroke();
    c.lineWidth = 2.4; c.strokeStyle = '#7B4B3B'; c.beginPath(); c.moveTo(0, 26); c.lineTo(0, 34); c.bezierCurveTo(0, 41, -9, 41, -9, 34.4); c.stroke();
    var o = Math.max(.08, op), R = 34 * o, top = -26, dep = mix(34, 25, clamp(o)), by = top + dep, n = 6;
    c.beginPath(); c.moveTo(0, top); c.bezierCurveTo(-R * .62, top + .6, -R * .98, top + dep * .5, -R, by);
    for (var i = 0; i < n; i++) { var x0 = -R + (2 * R) * i / n, x1 = -R + (2 * R) * (i + 1) / n; c.quadraticCurveTo((x0 + x1) / 2, by - 5.4 * clamp(o), x1, by); }
    c.bezierCurveTo(R * .98, top + dep * .5, R * .62, top + .6, 0, top); c.closePath();
    c.fillStyle = lin(c, -R, top, R, by, [[0, '#F0A08E'], [.45, '#DD6F66'], [1, '#A9454E']]); c.fill();
    c.save(); c.clip();
    for (i = 1; i < n; i++) { var x = -R + 2 * R * i / n; if (i % 2) { c.fillStyle = 'rgba(255,238,224,.13)'; c.beginPath(); c.moveTo(0, top); c.quadraticCurveTo(x * .92, top + dep * .3, x, by); c.lineTo(x + 2 * R / n, by); c.quadraticCurveTo((x + 2 * R / n) * .92, top + dep * .3, 0, top); c.fill(); } c.strokeStyle = 'rgba(110,30,42,.34)'; c.lineWidth = .5; c.beginPath(); c.moveTo(0, top); c.quadraticCurveTo(x * .92, top + dep * .3, x, by); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,.24)'; c.beginPath(); c.ellipse(-R * .4, top + dep * .34, R * .32, dep * .1, -.55, 0, TAU); c.fill();
    c.restore();
    c.fillStyle = '#8D4A44'; c.beginPath(); c.arc(0, top - .6, 1.5, 0, TAU); c.fill(); c.strokeStyle = '#8D4A44'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, top - 1); c.lineTo(0, top - 5); c.stroke();
    c.restore();
    // 雨變成花瓣
    if (clr > 0) PETAL.forEach(function (d) {
      var y = ((d.y + (t - .46) * d.v * 6) % 1.1 - .05) * h, x = d.x * w + Math.sin(t * 6 * d.w + d.a) * s * .03;
      petal(c, x, y, k * 2.1 * d.s, d.a + t * 7 * (d.c > .5 ? 1 : -1), d.c > .66 ? '#FFF1EC' : d.c > .33 ? '#F7B9B4' : '#EE938F', clr * .94);
    });
  }

  // ============================================================ 四、會開花的信
  var STEMS = [[-1, -23, -47, 'r', 7.6], [.2, -3, -58, 'w', 8.8], [1, 21, -49, 'y', 7.8], [-.6, -13, -37, 'p', 6], [.8, 11, -36, 'b', 6], [-1.3, -33, -31, 'b', 4.8], [1.3, 33, -33, 'r', 5]];
  var FLOW = { r: ['#F3B0A6', '#D8746F', '#F9E2A6'], w: ['#FFFDF6', '#EFD9C8', '#F0B95C'], y: ['#FBE3A0', '#E9B254', '#B9713E'], p: ['#D9CBEF', '#A48CCB', '#FBE7A8'], b: ['#C6DCEB', '#85AECB', '#FDF0C0'] };
  function flower(c, x, y, s, a, col) {
    if (s <= .05) return; c.save(); c.translate(x, y); c.rotate(a);
    [[1, 0, 8], [.7, TAU / 16, 8]].forEach(function (L) {
      for (var i = 0; i < L[2]; i++) { c.save(); c.rotate(L[1] + i * TAU / L[2]); var R = s * L[0]; c.fillStyle = lin(c, 0, 0, 0, -R, [[0, col[1]], [.75, col[0]], [1, col[0]]]); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-R * .42, -R * .36, -R * .3, -R, 0, -R); c.bezierCurveTo(R * .3, -R, R * .42, -R * .36, 0, 0); c.fill(); c.strokeStyle = 'rgba(120,60,50,.12)'; c.lineWidth = s * .03; c.stroke(); c.restore(); }
    });
    c.fillStyle = col[2]; c.beginPath(); c.arc(0, 0, s * .22, 0, TAU); c.fill(); c.fillStyle = 'rgba(120,70,30,.3)'; for (var j = 0; j < 7; j++) { c.beginPath(); c.arc(Math.cos(j * .9) * s * .12, Math.sin(j * .9) * s * .12, s * .025, 0, TAU); c.fill(); }
    c.restore();
  }
  function bez(p, x1, y1, x2, y2, x3, y3) { var q = 1 - p; return [3 * q * q * p * x1 + 3 * q * p * p * x2 + p * p * p * x3, 3 * q * q * p * y1 + 3 * q * p * p * y2 + p * p * p * y3]; }
  function letter(c, w, h, t) {
    var s = Math.min(w * 1.18, h * .86), cx = w / 2, cy = h * (h > w * 1.3 ? .55 : .63), k = s / 100, open = io(seg(t, .12, .26)), rise = out(seg(t, .22, .4));
    sky(c, w, h, [[0, '#E9D8CC'], [.55, '#EFE4D6'], [1, '#D7BFB2']]);
    glow(c, cx, cy - s * .3, s * .8, '255,250,232', .85);
    PETAL.slice(0, 26).forEach(function (d) { var p = seg(t, .5 + d.x * .2, 1.25); if (p > 0) petal(c, d.x * w, (d.y * .9 + p * .22) * h, k * 1.5 * d.s, d.a + p * 5, d.c > .5 ? '#F3B7AE' : '#FFF6EC', Math.sin(p * Math.PI) * .9); });
    var inn = out(seg(t, 0, .12)); c.save(); c.translate(cx, cy + (1 - inn) * 8 * k); c.globalAlpha = inn; c.scale(k, k);
    c.fillStyle = 'rgba(122,82,68,.22)'; c.beginPath(); c.ellipse(0, 33, 34, 3.4, 0, 0, TAU); c.fill();
    // 信封背面＋打開的封口
    c.fillStyle = '#C98E7E'; rr(c, -33, -13, 66, 44, 2.4); c.fill();
    var fy = mix(1, -1, open), tip = 24;
    if (open > .5) { c.fillStyle = lin(c, 0, -13, 0, -13 + tip * fy, [[0, '#B97C6E'], [1, '#D9A191']]); c.beginPath(); c.moveTo(-32.4, -12.4); c.lineTo(0, -13 + tip * fy); c.lineTo(32.4, -12.4); c.closePath(); c.fill(); }
    // 信紙
    var ly = mix(-8, -30, rise); c.save(); c.beginPath(); c.rect(-50, -90, 100, 117); c.clip();
    c.fillStyle = lin(c, 0, ly, 0, ly + 44, [[0, '#FFFCF4'], [1, '#F3E6D3']]); rr(c, -28, ly, 56, 46, 1.6); c.fill();
    c.strokeStyle = 'rgba(150,110,92,.26)'; c.lineWidth = .55; [8, 13, 18, 23].forEach(function (y, i) { c.beginPath(); c.moveTo(-21, ly + y); c.lineTo(i === 3 ? 4 : 21, ly + y); c.stroke(); });
    c.restore();
    // 花從信裡長出來
    c.lineCap = 'round';
    STEMS.forEach(function (q, i) {
      var g = io(seg(t, .34 + i * .028, .62 + i * .028)), b = back(seg(t, .55 + i * .034, .76 + i * .034)); if (g <= 0) return;
      var x = q[1], y = q[2], bx = q[0] * 7, sw = Math.sin(t * 9 + i) * .7, P = function (p) { var a = bez(p, 0, -14, x * .3 - bx * .2, y * .5, x + sw, y); return [bx * (1 - p) + a[0], -2 + a[1]]; };
      c.strokeStyle = lin(c, 0, 0, x, y, [[0, '#5E7F5C'], [1, '#8BA878']]); c.lineWidth = 1.25; c.beginPath(); for (var j = 0; j <= 18; j++) { var z = P(g * j / 18); if (j) c.lineTo(z[0], z[1]); else c.moveTo(z[0], z[1]); } c.stroke();
      [.5, .72].forEach(function (lp, n) { var lg = seg(g, lp, lp + .24); if (lg <= 0) return; var z = P(lp), d = (i + n) % 2 ? 1 : -1; c.save(); c.translate(z[0], z[1]); c.rotate(d * .95); c.scale(lg, lg); c.fillStyle = n ? '#93B283' : '#6F9569'; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-2.6, -3, -2, -7, 0, -9); c.bezierCurveTo(2, -7, 2.6, -3, 0, 0); c.fill(); c.restore(); });
      var e = P(g); if (b > 0) flower(c, e[0], e[1], q[4] * b, i * .7 + sw * .03, FLOW[q[3]]); else { c.fillStyle = FLOW[q[3]][1]; c.beginPath(); c.arc(e[0], e[1], 1.3, 0, TAU); c.fill(); }
    });
    // 信封正面
    c.fillStyle = lin(c, 0, -13, 0, 31, [[0, '#E9B5A4'], [1, '#D99C8B']]); c.beginPath(); c.moveTo(-33, -11); c.lineTo(0, 11); c.lineTo(33, -11); c.lineTo(33, 28.6); c.quadraticCurveTo(33, 31, 30.6, 31); c.lineTo(-30.6, 31); c.quadraticCurveTo(-33, 31, -33, 28.6); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,236,226,.32)'; c.beginPath(); c.moveTo(-32, 30.6); c.lineTo(0, 7.4); c.lineTo(32, 30.6); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(140,80,66,.26)'; c.lineWidth = .5; c.beginPath(); c.moveTo(-32.6, 30.4); c.lineTo(-2, 8.8); c.moveTo(32.6, 30.4); c.lineTo(2, 8.8); c.stroke();
    if (open <= .5) { c.fillStyle = lin(c, 0, -13, 0, 11, [[0, '#EDBFAF'], [1, '#D6978A']]); c.beginPath(); c.moveTo(-33, -11.6); c.quadraticCurveTo(-33, -13, -31, -13); c.lineTo(31, -13); c.quadraticCurveTo(33, -13, 33, -11.6); c.lineTo(0, -12 + tip * fy); c.closePath(); c.fill(); c.strokeStyle = 'rgba(140,80,66,.3)'; c.stroke(); }
    // 封蠟
    var sx = seg(t, .08, .16), wy = 11.5; c.globalAlpha = inn * (1 - sx * .0); c.save(); c.translate(0, wy); c.scale(1 + Math.sin(sx * Math.PI) * .16, 1 + Math.sin(sx * Math.PI) * .16);
    c.fillStyle = '#9C3F42'; c.beginPath(); for (var a = 0; a < 26; a++) { var rrr = 5.7 + (a % 2 ? .42 : -.1) + Math.sin(a * 1.7) * .24, an = a / 26 * TAU; if (a) c.lineTo(Math.cos(an) * rrr, Math.sin(an) * rrr); else c.moveTo(rrr, 0); } c.closePath(); c.fill();
    c.fillStyle = '#B9555420'; c.strokeStyle = '#C96C67'; c.lineWidth = .55; c.beginPath(); c.arc(0, 0, 4.1, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#E7A69B'; c.beginPath(); c.moveTo(0, 2.4); c.bezierCurveTo(-4, -.5, -2, -3, 0, -1.1); c.bezierCurveTo(2, -3, 4, -.5, 0, 2.4); c.fill(); c.restore();
    c.restore();
  }

  // ============================================================ 五、放滿一整夜的天燈
  var SKY = many(110, 1301, function (r) { return { x: r(), y: Math.pow(r(), 1.3) * .6, s: .5 + r() * 1.1, w: r() * TAU }; });
  var LAN = many(58, 4021, function (r, i) { var z = i / 58; return { x: r() * 1.16 - .08, z: z, d: r() * .42 * (1 - z * .55), w: r() * TAU, v: .72 + r() * .5 }; });
  var HERO = [{ x: .5, d: .05, s: 21, y: .39 }, { x: .2, d: .15, s: 13, y: .5 }, { x: .8, d: .2, s: 14.5, y: .29 }];
  function lantern(c, x, y, s, a, tilt) {
    c.save(); c.translate(x, y); c.rotate(tilt); c.globalAlpha *= a;
    c.save(); c.globalCompositeOperation = 'lighter'; glow(c, 0, 0, s * 1.9, '255,158,82', .42); c.restore();
    c.beginPath(); c.moveTo(-s * .3, s * .5); c.bezierCurveTo(-s * .5, s * .1, -s * .56, -s * .42, -s * .28, -s * .6); c.quadraticCurveTo(0, -s * .74, s * .28, -s * .6); c.bezierCurveTo(s * .56, -s * .42, s * .5, s * .1, s * .3, s * .5); c.closePath();
    var g = c.createRadialGradient(0, s * .34, 0, 0, s * .1, s * .95); g.addColorStop(0, '#FFF3C9'); g.addColorStop(.32, '#FFC871'); g.addColorStop(.72, '#F0884A'); g.addColorStop(1, '#C65A39'); c.fillStyle = g; c.fill();
    if (s > 26) {
      c.strokeStyle = 'rgba(150,62,34,.34)'; c.lineWidth = s * .014; [-.5, 0, .5].forEach(function (q) { c.beginPath(); c.moveTo(q * s * .5, -s * .64); c.quadraticCurveTo(q * s * 1.02, -s * .1, q * s * .58, s * .5); c.stroke(); });
      c.strokeStyle = 'rgba(255,240,205,.6)'; c.lineWidth = s * .022; c.beginPath(); c.moveTo(-s * .34, -s * .42); c.quadraticCurveTo(-s * .47, -s * .1, -s * .36, s * .22); c.stroke();
    }
    c.fillStyle = '#8B3F2A'; c.beginPath(); c.ellipse(0, s * .5, s * .3, s * .05, 0, 0, TAU); c.fill(); c.fillStyle = '#FFF6D8'; c.beginPath(); c.ellipse(0, s * .485, s * .12, s * .035, 0, 0, TAU); c.fill();
    c.restore();
  }
  function hills(c, w, y, a, f, col) { c.fillStyle = col; c.beginPath(); c.moveTo(0, y + a * 3); for (var i = 0; i <= 40; i++) { var x = i / 40; c.lineTo(x * w, y - a * (.55 + .45 * Math.sin(x * f + f)) - a * .4 * Math.sin(x * f * 2.3)); } c.lineTo(w, y + a * 3); c.closePath(); c.fill(); }
  function lanterns(c, w, h, t) {
    var s = Math.min(w, h * .82), wy = h * .72, k = s / 100, up = seg(t, .04, 1);
    sky(c, w, h, [[0, '#0A1026'], [.4, '#1B2145'], [.72, '#4A3A60'], [.722, '#1A1C38'], [1, '#0A0D20']]);
    c.globalCompositeOperation = 'lighter';
    SKY.forEach(function (d) { glow(c, d.x * w, d.y * h, k * 1.05 * d.s, '226,232,255', .55 + .35 * Math.sin(t * 12 + d.w)); });
    glow(c, w / 2, wy, s * 1.05, '255,150,96', .16 + .3 * io(seg(t, .15, .7)));
    c.globalCompositeOperation = 'source-over';
    // 流星
    [[.42, .16, .1], [.7, .72, .06]].forEach(function (m) { var p = seg(t, m[0], m[0] + .1); if (p <= 0 || p >= 1) return; var x = w * m[1] + p * s * .36, y = h * m[2] + p * s * .16, g = lin(c, x - s * .16, y - s * .071, x, y, [[0, 'rgba(255,255,255,0)'], [1, 'rgba(255,250,235,' + Math.sin(p * Math.PI) + ')']]); c.strokeStyle = g; c.lineWidth = k * .5; c.beginPath(); c.moveTo(x - s * .16, y - s * .071); c.lineTo(x, y); c.stroke(); });
    hills(c, w, wy, k * 11, 5.2, '#242447'); hills(c, w, wy + k, k * 6, 8.4, '#161733');
    var W = lin(c, 0, wy, 0, h, [[0, '#2A264A'], [.3, '#181A38'], [1, '#090C1E']]); c.fillStyle = W; c.fillRect(0, wy, w, h - wy);
    var one = function (x, y, sz, a, tilt) {
      if (y < wy) { var ry = wy + (wy - y) * .3; if (ry < h) { c.save(); c.globalCompositeOperation = 'lighter'; c.translate(x + Math.sin(t * 16 + x) * k * .5, ry); c.scale(.5, 1.5); glow(c, 0, 0, sz * .95, '255,160,90', .28 * a); c.restore(); } }
      lantern(c, x, y, sz, a, tilt);
    };
    LAN.forEach(function (l) { var p = seg(up, l.d, 1.25); if (p <= 0) return; var sz = (1.8 + l.z * 6.4) * k, y = wy - out(p) * (.2 + l.v * .62) * wy * (.62 + l.z * .55); one(l.x * w + Math.sin(t * 5 + l.w) * k * 1.6, y, sz, Math.min(1, p * 6), Math.sin(t * 6 + l.w) * .06); });
    HERO.forEach(function (l, i) { var p = out(seg(t, l.d, .78 + i * .06)); if (p <= 0) return; one(l.x * w + Math.sin(t * 4 + i) * k, mix(wy + l.s * k * .1, l.y * h, p) - Math.max(0, t - .75) * k * 6, l.s * k * mix(.62, 1, p), Math.min(1, p * 5), Math.sin(t * 5 + i * 2) * .045); });
    c.strokeStyle = 'rgba(255,196,142,.13)'; c.lineWidth = Math.max(1, k * .3); for (var i = 0; i < 12; i++) { var yy = wy + (h - wy) * (i + 1) / 13, q = Math.sin(i * 5.1 + t * 5) * .14; c.beginPath(); c.moveTo(w * (.22 + q), yy); c.lineTo(w * (.5 + q + i * .012), yy); c.stroke(); }
  }

  var ART = { lamp: { draw: lamp, ms: 2600 }, stars: { draw: stars, ms: 3400 }, umbrella: { draw: umbrella, ms: 4200 }, letter: { draw: letter, ms: 5000 }, lanterns: { draw: lanterns, ms: 6000 } };
  var STILL = .93, cache = {};
  function still(id, w, h) {
    var a = ART[id]; if (!a) return '';
    var key = id + w + 'x' + h; if (cache[key]) return cache[key];
    try { var cv = document.createElement('canvas'); cv.width = w; cv.height = h; a.draw(cv.getContext('2d'), w, h, STILL); return (cache[key] = cv.toDataURL('image/jpeg', .9)); } catch (e) { return ''; }
  }

  function calm() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('warmth.lowpower') === '1'; } catch (e) { return false; } }
  function css() {
    if (document.getElementById('ywg-css')) return;
    var s = document.createElement('style'); s.id = 'ywg-css';
    s.textContent = '.ywg{position:fixed;inset:0;z-index:2147483200;overflow:hidden;background:#0d1020;opacity:0;transition:opacity .28s ease;cursor:pointer;font-family:-apple-system,BlinkMacSystemFont,"PingFang TC","PingFang SC","Noto Sans TC",sans-serif;-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
      '.ywg.in-host{position:absolute}.ywg.on{opacity:1}.ywg canvas{position:absolute;inset:0;width:100%;height:100%;display:block}' +
      '.ywg-t{position:absolute;left:0;right:0;bottom:0;padding:70px 28px calc(env(safe-area-inset-bottom,0px) + 46px);text-align:center;color:#fff;background:linear-gradient(180deg,rgba(10,10,22,0),rgba(10,10,22,.66));opacity:0;transform:translateY(10px);transition:opacity .5s ease .25s,transform .6s cubic-bezier(.2,.8,.2,1) .25s}' +
      '.ywg.on .ywg-t{opacity:1;transform:none}.ywg-t small{display:block;font-size:13px;line-height:1.5;opacity:.86}.ywg-t b{display:block;margin-top:4px;font:600 25px/1.35 "Songti TC","Songti SC","Noto Serif TC",serif;letter-spacing:.05em}' +
      '.ywg-t p{margin:10px auto 0;max-width:22em;font-size:15.5px;line-height:1.65;overflow-wrap:anywhere;text-wrap:pretty}' +
      '.ywg-x{position:absolute;top:calc(env(safe-area-inset-top,0px) + 14px);right:calc(env(safe-area-inset-right,0px) + 14px);min-width:64px;min-height:40px;padding:0 16px;border:0;border-radius:20px;color:#fff;background:rgba(14,14,26,.52);font-family:inherit;font-size:14px;font-weight:600;line-height:1;cursor:pointer}' +
      '.ywg-x:focus-visible{outline:2px solid #fff;outline-offset:3px}@media (prefers-reduced-motion:reduce){.ywg,.ywg-t{transition-duration:.01s;transition-delay:0s}}';
    document.head.appendChild(s);
  }
  var cur = null;
  function play(id, o) {
    o = o || {}; var a = ART[id]; if (!a) { if (o.onEnd) o.onEnd(false); return { stop: function () { /* 沒有這個禮物 */ } }; }
    if (cur) cur.stop(); css();
    var host = o.host && o.host.isConnected ? o.host : document.body, el = document.createElement('div'), cv = document.createElement('canvas'), focus = document.activeElement;
    el.className = 'ywg' + (host === document.body ? '' : ' in-host'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', (o.kicker ? o.kicker + '，' : '') + (o.title || '禮物'));
    var tx = document.createElement('div'); tx.className = 'ywg-t'; tx.setAttribute('role', 'status');
    [['small', o.kicker], ['b', o.title], ['p', o.note]].forEach(function (q) { if (!q[1]) return; var e = document.createElement(q[0]); e.textContent = q[1]; tx.appendChild(e); });
    var x = document.createElement('button'); x.type = 'button'; x.className = 'ywg-x'; x.textContent = '跳過';
    el.appendChild(cv); el.appendChild(tx); el.appendChild(x); host.appendChild(el);
    var c = cv.getContext('2d'), W = 0, H = 0, raf = 0, t0 = 0, still1 = calm(), over = false, tm = 0, spent = 0;
    function size() { var r = el.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); if (r.width * r.height * d * d > 3.2e6) d = Math.sqrt(3.2e6 / (r.width * r.height)); W = r.width; H = r.height; cv.width = Math.max(1, Math.round(W * d)); cv.height = Math.max(1, Math.round(H * d)); c.setTransform(d, 0, 0, d, 0, 0); if (still1 || spent) a.draw(c, W, H, still1 ? STILL : Math.min(1, spent / a.ms)); }
    // 文字在下面：畫面的中心往上挪一點，不蓋到
    function frame(now) { raf = 0; if (over) return; if (!t0) t0 = now - spent; spent = now - t0; a.draw(c, W, H, Math.min(1, spent / a.ms)); if (spent < a.ms) raf = requestAnimationFrame(frame); else tm = setTimeout(stop, 700); }
    function vis() { if (over || still1) return; if (document.hidden) { cancelAnimationFrame(raf); raf = 0; t0 = 0; } else if (!raf && spent < a.ms) raf = requestAnimationFrame(frame); }
    function stop() {
      if (over) return; over = true; cancelAnimationFrame(raf); clearTimeout(tm); if (cur === me) cur = null;
      document.removeEventListener('visibilitychange', vis); window.removeEventListener('resize', size); document.removeEventListener('keydown', key, true);
      el.classList.remove('on'); setTimeout(function () { el.remove(); }, 300);
      try { if (focus && focus.isConnected) focus.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
      if (o.onEnd) o.onEnd(true);
    }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); stop(); } }
    var me = { stop: stop, get el() { return el; } }; cur = me;
    size(); el.addEventListener('click', function (e) { e.stopPropagation(); if (still1 || spent > 350 || e.target === x) stop(); });
    document.addEventListener('visibilitychange', vis); window.addEventListener('resize', size); document.addEventListener('keydown', key, true);
    void el.offsetWidth; el.classList.add('on'); try { x.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    if (still1) tm = setTimeout(stop, 3200); else raf = requestAnimationFrame(frame);
    return me;
  }
  // ============================================================ 挑一份、附一句話、送出去（聊天與通話共用的底板）
  // sheet({ host, dark, name, characterId, callId, pick, api(path, body), onSent(結果), onMore, onClose })
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function opId() { try { return 'g' + crypto.randomUUID().replace(/-/g, ''); } catch (e) { return 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12); } }
  function price(n) { return n > 0 ? n + ' 元' : '免費'; }
  function post(path, body) {
    return fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined).then(function (x) { return x.json().catch(function () { return {}; }).then(function (j) { if (!x.ok) throw new Error(j.error || '沒有送出去，再試一次'); return j; }); });
  }
  function sheetCss() {
    if (document.getElementById('ywg-scss')) return; var s = document.createElement('style'); s.id = 'ywg-scss';
    s.textContent = '.ywgs{--p:#fbfaf8;--i:#2b2724;--d:#6f665f;--l:rgba(70,56,48,.13);--f:rgba(70,56,48,.06);--b:#4b3a34;--bi:#fff;--bad:#ab3f3a;position:fixed;inset:0;z-index:2147483100;display:flex;align-items:flex-end;justify-content:center;font-family:-apple-system,BlinkMacSystemFont,"PingFang TC","PingFang SC","Noto Sans TC",sans-serif;color:var(--i);-webkit-tap-highlight-color:transparent}' +
      '.ywgs.dk{--p:#23262f;--i:#eceef3;--d:#a9b0bd;--l:rgba(214,224,240,.15);--f:rgba(214,224,240,.08);--b:#e9dccb;--bi:#2a211c;--bad:#f0a59b}.ywgs.in-host{position:absolute}' +
      // 在餘溫的頁面裡跟著介面色調走（os/skin/kit.css 的變數）；通話畫面沒有這些變數，用上面的顏色
      '.ywgs:not(.in-host){--p:var(--wk-surface-solid,#fbfaf8);--i:var(--wk-ink,#2b2724);--d:var(--wk-ink-2,#6f665f);--b:var(--wk-btn,#4b3a34);--bi:var(--wk-btn-ink,#fff);--bad:var(--wk-bad,#ab3f3a);--o:var(--wk-acc,#4b3a34)}.ywgs.dk:not(.in-host){--p:var(--wk-surface-solid,#23262f);--i:var(--wk-ink,#eceef3);--d:var(--wk-ink-2,#a9b0bd);--b:var(--wk-btn,#e9dccb);--bi:var(--wk-btn-ink,#2a211c);--o:var(--wk-acc,#e9dccb)}' +
      '.ywgs-dim{position:absolute;inset:0;background:rgba(14,12,18,.5);opacity:0;transition:opacity .26s ease}.ywgs.on .ywgs-dim{opacity:1}' +
      '.ywgs-p{position:relative;width:100%;max-width:520px;max-height:min(94%,720px);overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;padding:10px 16px calc(env(safe-area-inset-bottom,0px) + 18px);border-radius:26px 26px 0 0;background:var(--p);transform:translateY(102%);transition:transform .36s cubic-bezier(.32,.72,0,1)}.ywgs.on .ywgs-p{transform:none}' +
      '@media (min-width:700px){.ywgs:not(.in-host){align-items:center}.ywgs:not(.in-host) .ywgs-p{border-radius:26px;transform:translateY(24px);opacity:0;transition:transform .3s cubic-bezier(.2,.8,.2,1),opacity .22s ease}.ywgs.on:not(.in-host) .ywgs-p{opacity:1;transform:none}}' +
      '.ywgs :is(button,input){font:inherit;color:inherit;margin:0;box-sizing:border-box}.ywgs button{border:0;background:none;padding:0;cursor:pointer}.ywgs button:focus-visible,.ywgs input:focus-visible{outline:2px solid var(--o,var(--b));outline-offset:2px}' +
      '.ywgs-h{display:flex;align-items:center;justify-content:space-between;min-height:44px;margin-bottom:6px}.ywgs-h h2{margin:0;padding-left:4px;font-size:17px;font-weight:650;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ywgs-h button{flex:none;width:44px;height:44px;display:grid;place-items:center;border-radius:22px;color:var(--d)}' +
      '.ywgs-a{position:relative;display:block;width:100%;height:clamp(150px,27vh,216px);border-radius:20px;overflow:hidden;background:#1b1d2b;text-align:left}.ywgs-a canvas{position:absolute;inset:0;width:100%;height:100%}.ywgs-a>span{position:absolute;right:12px;bottom:12px;min-height:32px;display:flex;align-items:center;gap:6px;padding:0 13px 0 10px;border-radius:16px;font-size:13px;font-weight:600;color:#fff;background:rgba(14,14,26,.56)}' +
      '.ywgs-w{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:14px 4px 0}.ywgs-w b{font:600 20px/1.35 "Songti TC","Songti SC","Noto Serif TC",serif;letter-spacing:.03em}.ywgs-w em{flex:none;font-style:normal;font-size:15px;font-weight:650;font-variant-numeric:tabular-nums}.ywgs-s{margin:3px 4px 14px;font-size:13.5px;line-height:1.6;color:var(--d)}' +
      '.ywgs-g{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:0 0 14px}.ywgs-g button{position:relative;aspect-ratio:1/1.06;border-radius:15px;overflow:hidden;background:var(--f) center/cover;opacity:.74;transition:opacity .18s ease,transform .18s ease}.ywgs-g button[aria-checked=true]{opacity:1;box-shadow:0 0 0 2px var(--p),0 0 0 4px var(--o,var(--b))}.ywgs-g button:active{transform:scale(.95)}' +
      '.ywgs-n{width:100%;height:48px;padding:0 16px;border:1px solid var(--l);border-radius:16px;background:var(--f);font-size:16px!important;outline-offset:0}.ywgs-n::placeholder{color:var(--d);opacity:.9}' +
      '.ywgs-e{min-height:0;margin:8px 4px 0;font-size:13.5px;line-height:1.55;color:var(--bad)}.ywgs-e:empty{display:none}.ywgs-f{display:flex;gap:10px;margin-top:12px}.ywgs-f button{min-height:50px;border-radius:17px;font-size:16px;font-weight:650}.ywgs-go{flex:1;color:var(--bi)!important;background:var(--b)!important}.ywgs-go:disabled{opacity:.5;cursor:default}.ywgs-m{flex:none;padding:0 18px!important;background:var(--f)!important}' +
      '.ywgs-z{padding:34px 12px 40px;text-align:center;font-size:14.5px;line-height:1.7;color:var(--d)}.ywgs-z button{display:block;margin:12px auto 0;min-height:44px;padding:0 22px;border-radius:16px;font-weight:650;color:var(--i);background:var(--f)}@media (prefers-reduced-motion:reduce){.ywgs-p,.ywgs-dim,.ywgs-g button{transition-duration:.01s!important}}';
    document.head.appendChild(s);
  }
  var memo = null, shown = null;
  function sheet(o) {
    o = o || {}; if (shown) shown.close(); sheetCss();
    var call = o.api || post, host = o.host && o.host.isConnected ? o.host : document.body, el = document.createElement('div'), focus = document.activeElement, list = null, sel = null, busy = false, op = opId(), raf = 0, over = false, nm = o.name || 'TA';
    el.className = 'ywgs' + (o.dark ? ' dk' : '') + (host === document.body ? '' : ' in-host'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '送 ' + nm + ' 一份禮物');
    el.innerHTML = '<div class="ywgs-dim" data-g="x"></div><div class="ywgs-p"><div class="ywgs-h"><h2>送 ' + esc(nm) + ' 一份禮物</h2><button type="button" data-g="x" aria-label="關閉"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div><div class="ywgs-c"></div></div>';
    host.appendChild(el); var box = el.querySelector('.ywgs-c');
    function q(s) { return el.querySelector(s); }
    function wait() { box.innerHTML = '<div class="ywgs-z" role="status">' + '讀取中…</div>'; }
    function load() {
      if (memo) { list = memo; draw(); } else wait();
      Promise.resolve(call('/api/life/gift-live')).then(function (d) { var first = !list; list = memo = d; if (!over && (first || !sel)) draw(); }, function () { if (!list && !over) box.innerHTML = '<div class="ywgs-z" role="alert">禮物讀不到。<button type="button" data-g="again">再試一次</button></div>'; });
    }
    function draw() {
      sel = list.items.filter(function (g) { return g.id === (sel ? sel.id : o.pick); })[0] || list.items[0];
      box.innerHTML = '<button type="button" class="ywgs-a" data-g="see"><canvas aria-hidden="true"></canvas><span><svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>看動畫</span></button><div class="ywgs-w"><b></b><em></em></div><p class="ywgs-s"></p>' +
        '<div class="ywgs-g" role="radiogroup" aria-label="五份心意禮物">' + list.items.map(function (g) { return '<button type="button" role="radio" data-g="pick" data-id="' + esc(g.id) + '" aria-label="' + esc(g.name) + '，' + price(g.price) + '" style="background-image:url(' + still(g.id, 148, 156) + ')"></button>'; }).join('') + '</div>' +
        '<input class="ywgs-n" maxlength="' + (+list.noteMax || 60) + '" placeholder="附一句話（可以不寫）" aria-label="附一句話" enterkeyhint="send" autocomplete="off"><p class="ywgs-e" role="alert"></p><div class="ywgs-f">' + (o.onMore ? '<button type="button" class="ywgs-m" data-g="more">禮物商城</button>' : '') + '<button type="button" class="ywgs-go" data-g="go">送出</button></div>';
      q('.ywgs-n').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } });
      q('.ywgs-n').addEventListener('input', function () { op = opId(); });
      paint();
    }
    function paint() {
      q('.ywgs-w b').textContent = sel.name; q('.ywgs-w em').textContent = price(sel.price); q('.ywgs-s').textContent = sel.desc.replace(/TA/g, nm);
      q('.ywgs-a').setAttribute('aria-label', '看「' + sel.name + '」的動畫');
      el.querySelectorAll('[role=radio]').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.id === sel.id)); });
      var poor = sel.price > (+list.balance || 0); q('.ywgs-go').disabled = poor || busy; q('.ywgs-go').textContent = busy ? '送出中…' : '送給 ' + nm; if (poor) err('錢包還差 ' + (sel.price - list.balance) + ' 元'); reel();
    }
    function err(t) { var e = q('.ywgs-e'); if (e) e.textContent = t || ''; }
    // 選到哪一份，上面就演一遍，演完停在最後
    function reel() {
      cancelAnimationFrame(raf); var cv = q('.ywgs-a canvas'), r = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1), c = cv.getContext('2d'), a = ART[sel.id], t0 = 0, last = 0, w = r.width || 340, h = r.height || 200; if (!a) return;
      cv.width = Math.round(w * d); cv.height = Math.round(h * d); c.setTransform(d, 0, 0, d, 0, 0);
      if (calm()) { a.draw(c, w, h, STILL); return; } a.draw(c, w, h, .06);
      raf = requestAnimationFrame(function f(now) { if (over || !cv.isConnected) return; if (!t0) t0 = now; if (now - last > 30) { last = now; a.draw(c, w, h, Math.min(1, .06 + (now - t0) / a.ms)); } if (now - t0 < a.ms) raf = requestAnimationFrame(f); });
    }
    function go() {
      if (busy || !sel) return; busy = true; err(''); paint();
      var g = sel, note = q('.ywgs-n').value.trim(), body = { giftId: g.id, characterId: o.characterId, note: note, opId: op }; if (o.callId) body.callId = o.callId;
      Promise.resolve(call('/api/life/gift-live', body)).then(function (r) {
        busy = false; if (memo) memo.balance = r.balance; close();
        play(g.id, { host: o.host, kicker: '送給 ' + nm, title: g.name, note: note, onEnd: function () { if (o.onPlayed) o.onPlayed(r); } });
        if (o.onSent) o.onSent(r);
      }, function (e) { busy = false; if (over) return; paint(); err(e && e.message && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '沒有送出去，再按一次。不會重複送'); });
    }
    function key(e) { if (cur) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return; var l = [].filter.call(el.querySelectorAll('button,input'), function (b) { return !b.disabled && b.offsetParent; }), i = l.indexOf(document.activeElement); if (!l.length) return; if (e.shiftKey ? i <= 0 : i === l.length - 1 || i < 0) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0].focus(); } }
    function close() { if (over) return; over = true; if (shown === me) shown = null; cancelAnimationFrame(raf); document.removeEventListener('keydown', key, true); el.classList.remove('on'); setTimeout(function () { el.remove(); }, calm() ? 0 : 320); try { if (focus && focus.isConnected) focus.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } if (o.onClose) o.onClose(); }
    el.addEventListener('click', function (e) {
      e.stopPropagation(); var b = e.target.closest('[data-g]'); if (!b) return; var k = b.dataset.g;
      if (k === 'x') close(); else if (k === 'again') load(); else if (k === 'go') go();
      else if (k === 'more') { close(); o.onMore(); }
      else if (k === 'see') play(sel.id, { host: o.host, title: sel.name, kicker: '看看動畫，還沒有送出' });
      else if (k === 'pick' && !busy) { sel = list.items.filter(function (g) { return g.id === b.dataset.id; })[0] || sel; op = opId(); err(''); paint(); }
    });
    var me = { close: close, el: el }; shown = me; document.addEventListener('keydown', key, true); void el.offsetWidth; el.classList.add('on'); load(); setTimeout(function () { try { if (!over) q('.ywgs-h button').focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 60);
    return me;
  }

  window.YWGifts = { /* 離開通話：動畫、底板馬上停，不在看不到的地方繼續跑 */ halt: function () { if (shown) shown.close(); if (cur) cur.stop(); }, sheet: sheet, opId: opId, price: price, ids: Object.keys(ART), has: function (id) { return !!ART[id]; }, ms: function (id) { return ART[id] ? ART[id].ms : 0; }, still: still, play: play, draw: function (id, c, w, h, t) { if (ART[id]) ART[id].draw(c, w, h, t); }, get playing() { return !!cur; } };
})();

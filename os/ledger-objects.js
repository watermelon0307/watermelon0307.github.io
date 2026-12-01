/* 歲序簿 MONEY JOURNAL — 功能物件與零件（接在 ledger-art.js 後面）
 *
 * 每一個都是獨立、吃資料的 SVG 元件（不是一張背景圖上蓋透明按鈕），材質用 ledger-art.js 的同一組 class，三套主題整組換膚。
 *   幾何／精密線條／印刷：catMark、cross、ruler、cropMarks、corners、barcode、arcText
 *   金屬部件：gearD、gear、keyWinder、ornFrame            布料：ribbonBand、bow、pearls、laceBand
 *   印章：waxSeal、badge、stamp、mark／foilMark（燙銀品牌標記）／blindMark（壓印）
 *   紙質：vellum（描圖紙／硫酸紙）   框角：cornerSet（裁切標記／雕花／直角）   銀線：thread   虹彩薄膜：iridFilm
 *   透明材質：crystal（3D 多面體投影，yaw／tilt 真的在轉）
 *   功能物件：ticket 票根、musicBox 音樂盒、glasshouse 玻璃花房、pocketWatch 懷錶、envelope 信封、specimenFile 標本檔案、ledgerBook 帳簿
 *   資產構成：totem（生活標本的資產圖騰）、instrument（星序金庫的環形儀器）、cameo（雪青物語的浮雕框）
 */
(function () {
  'use strict';
  var LG = window.LG, A = LG.A, U = A.util, f = U.f, clamp = U.clamp, ease = U.ease, lerp = U.lerp, pol = U.pol, esc = U.esc, rng = U.rng;
  var RAD = Math.PI / 180, uidN = 0;
  function f2(n) { return Math.round(n * 100) / 100; }
  function uid(p) { return (p || 'lg') + (++uidN); }
  function theme() { return (LG.D && LG.D.S && LG.D.S.settings.theme) || 'fragments'; }
  function arcD(cx, cy, r, a0, a1) { // 順時針，角度 0＝正上方
    var s = pol(cx, cy, r, a0), e = pol(cx, cy, r, a1), sweep = a1 - a0;
    if (Math.abs(sweep) >= 359.99) { var m = pol(cx, cy, r, a0 + 180); return 'M' + f(s[0]) + ' ' + f(s[1]) + 'A' + r + ' ' + r + ' 0 1 1 ' + f(m[0]) + ' ' + f(m[1]) + 'A' + r + ' ' + r + ' 0 1 1 ' + f(s[0]) + ' ' + f(s[1]); }
    return 'M' + f(s[0]) + ' ' + f(s[1]) + 'A' + r + ' ' + r + ' 0 ' + (Math.abs(sweep) > 180 ? 1 : 0) + ' ' + (sweep >= 0 ? 1 : 0) + ' ' + f(e[0]) + ' ' + f(e[1]);
  }
  A.arcD = arcD;
  /** 把物件變成純圖（縮圖、放大鏡用）：拿掉裡面零件的鍵盤焦點與角色 */
  A.inert = function (svg) { return String(svg).replace(/ tabindex="0"/g, '').replace(/ role="(slider|button)"( aria-label="[^"]*")?( aria-valuetext="[^"]*")?/g, ''); };
  function cut(s, n) { // 依寬度截字（中日韓字算 2）
    s = String(s || ''); var w = 0, o = '';
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); w += c > 0x2E80 ? 2 : 1; if (w > n) return o + '…'; o += s[i]; }
    return o;
  }
  A.cut = cut;

  // =====================================================================
  //  幾何構成・精密線條・印刷元素
  // =====================================================================
  /** 分類標記：每一類一個幾何構成（圓、三角、菱形、軌道的組合），24×24 */
  var MARKS = {
    food: '<circle cx="12" cy="13.5" r="6.5"/><path d="M3.5 13.5h17"/><circle cx="12" cy="4.2" r="1.1" class="inkl"/>',
    transit: '<path d="M4 18L20 6"/><circle cx="5.5" cy="16.9" r="2.6"/><circle cx="18.5" cy="7.1" r="2.6"/><path d="M9 20h11" class="dash"/>',
    home: '<path d="M4 20V10.5L12 4l8 6.5V20" class="dash"/><rect x="8.5" y="11" width="7" height="9"/><circle cx="12" cy="15.5" r="1.2" class="inkl"/>',
    shopping: '<path d="M12 3l8 9-8 9-8-9z"/><path d="M12 7.5l4 4.5-4 4.5-4-4.5z"/>',
    leisure: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5l7.4 12.8H4.6z"/>',
    health: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3" class="dash"/><path d="M12 3.5v5.5M12 15v5.5M3.5 12H9M15 12h5.5"/>',
    study: '<path d="M3.5 18.5L12 5l8.5 13.5z"/><path d="M7.7 11.8h8.6M5.6 15.2h12.8"/><circle cx="12" cy="5" r="1.2" class="inkl"/>',
    wear: '<path d="M5 6h14M5 6l7 14L19 6"/><path d="M8.5 6l3.5 7 3.5-7" class="dash"/>',
    gift: '<rect x="5" y="5" width="14" height="14" transform="rotate(45 12 12)"/><circle cx="12" cy="12" r="2.6"/><path d="M12 3.5V9.4M12 14.6v5.9" class="dash"/>',
    other: '<circle cx="12" cy="12" r="8.5" class="dash"/><circle cx="12" cy="7.5" r="1.3" class="inkl"/><circle cx="8" cy="14.5" r="1.3" class="inkl"/><circle cx="16" cy="14.5" r="1.3" class="inkl"/>',
    salary: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5.2"/><circle cx="12" cy="12" r="1.6" class="inkl"/>',
    bonus: '<path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"/>',
    invest: '<path d="M3.5 18l5-6 4 3 7.5-9.5"/><circle cx="8.5" cy="12" r="1.3" class="inkl"/><circle cx="12.5" cy="15" r="1.3" class="inkl"/><path d="M3.5 20.5h17" class="dash"/>',
    income: '<path d="M3.5 15h17"/><path d="M5.5 15a6.5 6.5 0 0 1 13 0"/><path d="M12 4v2.5M5.2 7.2l1.6 1.6M18.8 7.2l-1.6 1.6"/>',
    transfer: '<path d="M4 9h14l-3.5-3.5M20 15H6l3.5 3.5"/>',
    saving: '<path d="M12 20.5V10"/><path d="M12 13c-4.5.5-6.5-2.5-6-6 3.5-.5 6 1.5 6 6zM12 10c4 .5 6-2 5.5-5.5-3.5-.5-5.5 1.5-5.5 5.5z"/><path d="M6 20.5h12"/>'
  };
  A.catMark = function (id, size, cls) {
    return '<svg class="lg-mark' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" width="' + (size || 20) + '" height="' + (size || 20) + '" aria-hidden="true"><g class="ln" style="stroke-width:1.1">' + (MARKS[id] || MARKS.other) + '</g></svg>';
  };
  A.catMarkG = function (id) { return MARKS[id] || MARKS.other; };
  A.cross = function (x, y, r, cls) { return '<path class="' + (cls || 'ln2') + '" d="M' + f(x - r) + ' ' + f(y) + 'h' + f(r * 2) + 'M' + f(x) + ' ' + f(y - r) + 'v' + f(r * 2) + '"/>'; };
  A.reg = function (x, y, r) { return '<circle class="ln2" cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r * .55) + '"/>' + A.cross(x, y, r); };
  A.ruler = function (x, y, len, n, vert, major) {
    var d = '', i, t;
    for (i = 0; i <= n; i++) { t = (major && i % major === 0) ? 5 : 2.4; d += vert ? 'M' + f(x) + ' ' + f(y + len * i / n) + 'h' + t : 'M' + f(x + len * i / n) + ' ' + f(y) + 'v' + t; }
    return '<path class="ln3" d="' + d + '"/>';
  };
  /** 四個角的裁切標記 */
  A.cropMarks = function (w, h, len, gap) {
    len = len || 8; gap = gap || 0; var d = '';
    [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]].forEach(function (c) { d += 'M' + f(c[0] + gap * c[2]) + ' ' + f(c[1] - len * c[3] * 0) + 'h' + f(len * c[2]) + 'M' + f(c[0]) + ' ' + f(c[1] + gap * c[3]) + 'v' + f(len * c[3]); });
    return '<path class="ln2" d="' + d + '"/>';
  };
  /** 框角（HTML 容器用的獨立 SVG，鋪滿容器） */
  A.corners = function (len, cls) {
    len = len || 10;
    return '<svg class="lg-corners' + (cls ? ' ' + cls : '') + '" preserveAspectRatio="none" aria-hidden="true"><path class="ln" d="M0 ' + len + 'V0H' + len + '"/></svg><svg class="lg-corners tr' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><path class="ln" d="M0 0H' + len + 'V' + len + '"/></svg><svg class="lg-corners bl' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><path class="ln" d="M0 0V' + len + 'H' + len + '"/></svg><svg class="lg-corners br' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><path class="ln" d="M' + len + ' 0V' + len + 'H0"/></svg>';
  };
  A.barcode = function (x, y, w, h, seed) {
    var r = rng(seed || 7), d = '', px = x;
    while (px < x + w) { var bw = [.6, .6, 1.2, 1.8][Math.floor(r() * 4)]; d += 'M' + f(px) + ' ' + f(y) + 'h' + bw + 'v' + h + 'h-' + bw + 'z'; px += bw + [.8, 1.2, 1.8][Math.floor(r() * 3)]; }
    return '<path class="inkl" d="' + d + '"/>';
  };
  /** 沿著圓弧排的字（SVG TextPath）。a0→a1 順時針；inside＝字頭朝圓心外（下半圈用） */
  A.arcText = function (cx, cy, r, a0, a1, text, cls, opts) {
    opts = opts || {}; var id = uid('arc'), d;
    if (opts.flip) { var s = pol(cx, cy, r, a0), e = pol(cx, cy, r, a1); d = 'M' + f(s[0]) + ' ' + f(s[1]) + 'A' + r + ' ' + r + ' 0 ' + (Math.abs(a1 - a0) > 180 ? 1 : 0) + ' 0 ' + f(e[0]) + ' ' + f(e[1]); }
    else d = arcD(cx, cy, r, a0, a1);
    return '<path id="' + id + '" d="' + d + '" fill="none" stroke="none"/><text class="' + (cls || 't-mono') + '"' + (opts.size ? ' font-size="' + opts.size + '"' : '') + (opts.ls != null ? ' letter-spacing="' + opts.ls + '"' : '') + '><textPath href="#' + id + '" startOffset="' + (opts.offset || '50%') + '" text-anchor="' + (opts.anchor || 'middle') + '">' + esc(text) + '</textPath></text>';
  };

  // =====================================================================
  //  金屬部件
  // =====================================================================
  A.gearD = function (cx, cy, r, n, depth) {
    var d = '', i, a, st = 360 / n, ri = r - (depth || r * .2);
    for (i = 0; i < n; i++) {
      a = i * st; var p1 = pol(cx, cy, ri, a - st * .26), p2 = pol(cx, cy, r, a - st * .15), p3 = pol(cx, cy, r, a + st * .15), p4 = pol(cx, cy, ri, a + st * .26), p5 = pol(cx, cy, ri, a + st * .74);
      d += (i ? 'L' : 'M') + f(p1[0]) + ' ' + f(p1[1]) + 'L' + f(p2[0]) + ' ' + f(p2[1]) + 'L' + f(p3[0]) + ' ' + f(p3[1]) + 'L' + f(p4[0]) + ' ' + f(p4[1]) + 'A' + f(ri) + ' ' + f(ri) + ' 0 0 1 ' + f(p5[0]) + ' ' + f(p5[1]);
    }
    return d + 'Z';
  };
  /** 齒輪（含輪輻與軸心）。cls 可加 g-spin／g-spin-r 讓它轉 */
  A.gear = function (cx, cy, r, n, cls, spokes) {
    var ri = r * .8, hub = r * .22, d = A.gearD(cx, cy, r, n), inner = '', sp = spokes || 5, i;
    // 輪輻之間挖空
    for (i = 0; i < sp; i++) {
      var a0 = i * 360 / sp + 12, a1 = (i + 1) * 360 / sp - 12, o1 = pol(cx, cy, ri * .84, a0), o2 = pol(cx, cy, ri * .84, a1), i1 = pol(cx, cy, hub * 1.7, a1 - 6), i2 = pol(cx, cy, hub * 1.7, a0 + 6);
      inner += 'M' + f(o1[0]) + ' ' + f(o1[1]) + 'A' + f(ri * .84) + ' ' + f(ri * .84) + ' 0 0 1 ' + f(o2[0]) + ' ' + f(o2[1]) + 'L' + f(i1[0]) + ' ' + f(i1[1]) + 'A' + f(hub * 1.7) + ' ' + f(hub * 1.7) + ' 0 0 0 ' + f(i2[0]) + ' ' + f(i2[1]) + 'Z';
    }
    return '<g class="lg-gear ' + (cls || '') + '" style="transform-origin:' + f(cx) + 'px ' + f(cy) + 'px"><path class="mt-silver" fill-rule="evenodd" d="' + d + inner + '"/><path class="tx-h2" fill-rule="evenodd" d="' + d + inner + '"/><circle class="ln3" cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(ri * .92) + '"/><circle class="mt-silver-v" cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(hub) + '"/><circle class="inkl" cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(Math.max(.6, hub * .3)) + '"/></g>';
  };
  /** 發條鑰匙（蝴蝶形），中心在 0,0 */
  A.keyWinder = function () {
    var loop = function (sy) { return 'M0 ' + f(sy * 4) + 'C-12 ' + f(sy * 6) + ' -15 ' + f(sy * 26) + ' 0 ' + f(sy * 30) + 'C15 ' + f(sy * 26) + ' 12 ' + f(sy * 6) + ' 0 ' + f(sy * 4) + 'ZM0 ' + f(sy * 10) + 'C-6 ' + f(sy * 12) + ' -8 ' + f(sy * 22) + ' 0 ' + f(sy * 25) + 'C8 ' + f(sy * 22) + ' 6 ' + f(sy * 12) + ' 0 ' + f(sy * 10) + 'Z'; };
    return '<path class="mt-silver" fill-rule="evenodd" d="' + loop(-1) + loop(1) + '"/><path class="tx-brush" fill-rule="evenodd" d="' + loop(-1) + loop(1) + '"/><path class="tx-h1" fill-rule="evenodd" d="' + loop(-1) + loop(1) + '"/><circle class="mt-silver-v" r="6.5"/><circle class="ln3" r="4"/><path class="lnk ln" style="stroke-width:1.1" d="M-2.6 0h5.2"/><path class="hls" style="stroke-width:.8" d="M-9 -22c-1 -6 3 -11 7 -12M-9 14c-1 5 2 10 6 12"/>';
  };
  /** 雕花邊框：雙線框＋四角卷草 */
  A.ornFrame = function (w, h, o) {
    o = o || {}; var m = o.m == null ? 3 : o.m, s = o.s || 1, id = uid('orn');
    var corner = '<path d="M1 26C1 12 12 1 26 1"/><path d="M5 26C5 17 9 11 15 8C12 13 14 18 19 16C16 14 17 10 21 10C25 10 26 15 22 17"/><path d="M26 5C17 5 11 9 8 15"/><circle cx="6.5" cy="6.5" r="1.6"/><path d="M2 14c3-1 5-3 6-6M14 2c-1 3-3 5-6 6"/>';
    var h1 = '<svg class="lg-orn" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true"><defs><g id="' + id + '" class="ln" style="stroke-width:.8">' + corner + '</g></defs>';
    h1 += '<rect class="ln2" x="' + m + '" y="' + m + '" width="' + (w - m * 2) + '" height="' + (h - m * 2) + '"/><rect class="ln" x="' + (m + 4) + '" y="' + (m + 4) + '" width="' + (w - m * 2 - 8) + '" height="' + (h - m * 2 - 8) + '"/>';
    h1 += '<use href="#' + id + '" transform="translate(' + (m + 4) + ' ' + (m + 4) + ') scale(' + s + ')"/><use href="#' + id + '" transform="translate(' + (w - m - 4) + ' ' + (m + 4) + ') scale(' + (-s) + ' ' + s + ')"/><use href="#' + id + '" transform="translate(' + (m + 4) + ' ' + (h - m - 4) + ') scale(' + s + ' ' + (-s) + ')"/><use href="#' + id + '" transform="translate(' + (w - m - 4) + ' ' + (h - m - 4) + ') scale(' + (-s) + ')"/>';
    return h1 + '</svg>';
  };

  // =====================================================================
  //  布料：緞帶、蝴蝶結、珍珠串、蕾絲
  // =====================================================================
  /** 蝴蝶結（中心 0,0，寬約 2w）。tails＝要不要垂下的帶尾 */
  A.bow = function (w, tails) {
    w = w || 26; var k = w / 26, h = '';
    function S(n) { return f(n * k); }
    if (tails !== false) {
      h += '<path class="mt-ribbon-dark" d="M' + S(-2) + ' ' + S(3) + 'C' + S(-8) + ' ' + S(12) + ' ' + S(-14) + ' ' + S(20) + ' ' + S(-16) + ' ' + S(34) + 'L' + S(-11) + ' ' + S(30) + 'L' + S(-7) + ' ' + S(35) + 'C' + S(-6) + ' ' + S(22) + ' ' + S(-2) + ' ' + S(12) + ' ' + S(2) + ' ' + S(4) + 'Z"/>';
      h += '<path class="mt-ribbon-v" d="M' + S(2) + ' ' + S(3) + 'C' + S(9) + ' ' + S(11) + ' ' + S(13) + ' ' + S(22) + ' ' + S(11) + ' ' + S(38) + 'L' + S(16) + ' ' + S(34) + 'L' + S(20) + ' ' + S(38) + 'C' + S(22) + ' ' + S(22) + ' ' + S(14) + ' ' + S(9) + ' ' + S(-1) + ' ' + S(3) + 'Z"/>';
    }
    [[-1], [1]].forEach(function (s) {
      var x = s[0];
      h += '<path class="mt-ribbon" d="M0 0C' + S(x * 8) + ' ' + S(-14) + ' ' + S(x * 26) + ' ' + S(-17) + ' ' + S(x * 28) + ' ' + S(-4) + 'C' + S(x * 29) + ' ' + S(7) + ' ' + S(x * 14) + ' ' + S(10) + ' 0 ' + S(2) + 'Z"/>';
      h += '<path class="tx-silk" d="M0 0C' + S(x * 8) + ' ' + S(-14) + ' ' + S(x * 26) + ' ' + S(-17) + ' ' + S(x * 28) + ' ' + S(-4) + 'C' + S(x * 29) + ' ' + S(7) + ' ' + S(x * 14) + ' ' + S(10) + ' 0 ' + S(2) + 'Z"/>';
      h += '<path class="ln3" d="M' + S(x * 3) + ' ' + S(0) + 'C' + S(x * 10) + ' ' + S(-7) + ' ' + S(x * 20) + ' ' + S(-9) + ' ' + S(x * 24) + ' ' + S(-4) + 'M' + S(x * 4) + ' ' + S(2) + 'C' + S(x * 11) + ' ' + S(4) + ' ' + S(x * 19) + ' ' + S(3) + ' ' + S(x * 24) + ' ' + S(-1) + '"/>';
      h += '<path class="hls" style="stroke-width:' + S(1.3) + '" d="M' + S(x * 9) + ' ' + S(-9) + 'C' + S(x * 15) + ' ' + S(-12.5) + ' ' + S(x * 21) + ' ' + S(-12) + ' ' + S(x * 24) + ' ' + S(-8) + '"/>';
    });
    h += '<path class="mt-ribbon-v" d="M' + S(-4) + ' ' + S(-4.5) + 'Q0 ' + S(-6.5) + ' ' + S(4) + ' ' + S(-4.5) + 'Q' + S(5.5) + ' ' + S(.5) + ' ' + S(4) + ' ' + S(5.5) + 'Q0 ' + S(7.5) + ' ' + S(-4) + ' ' + S(5.5) + 'Q' + S(-5.5) + ' ' + S(.5) + ' ' + S(-4) + ' ' + S(-4.5) + 'Z"/><path class="ln3" d="M' + S(-1.5) + ' ' + S(-4.6) + 'Q' + S(-.4) + ' ' + S(.5) + ' ' + S(-1.5) + ' ' + S(5.8) + 'M' + S(1.8) + ' ' + S(-4.8) + 'Q' + S(2.8) + ' ' + S(.5) + ' ' + S(1.8) + ' ' + S(5.9) + '"/>';
    return h;
  };
  /** 緞帶段（矩形帶＋絲綢織紋＋邊緣細線） */
  A.ribbonBand = function (x, y, w, h, vert) {
    return '<rect class="' + (vert ? 'mt-ribbon' : 'mt-ribbon-v') + '" x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '"/><rect class="tx-silk" x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '"/>' +
      (vert ? '<path class="ln3" d="M' + f(x + 1.6) + ' ' + f(y) + 'v' + f(h) + 'M' + f(x + w - 1.6) + ' ' + f(y) + 'v' + f(h) + '"/>' : '<path class="ln3" d="M' + f(x) + ' ' + f(y + 1.6) + 'h' + f(w) + 'M' + f(x) + ' ' + f(y + h - 1.6) + 'h' + f(w) + '"/>');
  };
  /** 珍珠串：兩點之間自然垂墜 */
  A.pearls = function (x1, y1, x2, y2, sag, n, r) {
    var h = '', i, t, mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + sag; r = r || 2.4;
    h += '<path class="ln3" d="M' + f(x1) + ' ' + f(y1) + 'Q' + f(mx) + ' ' + f(my) + ' ' + f(x2) + ' ' + f(y2) + '"/>';
    for (i = 0; i <= n; i++) { t = i / n; var u = 1 - t, x = u * u * x1 + 2 * u * t * mx + t * t * x2, y = u * u * y1 + 2 * u * t * my + t * t * y2; h += '<circle class="mt-pearl" cx="' + f(x) + '" cy="' + f(y) + '" r="' + r + '"/><circle class="hl" cx="' + f(x - r * .32) + '" cy="' + f(y - r * .36) + '" r="' + f(r * .26) + '"/>'; }
    return h;
  };
  /** 鏤空蕾絲邊：上緣直、下緣扇貝；每個扇貝一朵鏤空小花，上方兩排細孔（mask：黑＝透空） */
  A.laceBand = function (w, h, cls) {
    var id = uid('lace'), n = Math.round(w / 30), sw = w / n, d = 'M0 0H' + w + 'V' + f(h - 11), i, k, holes = '', lines = '';
    for (i = n; i > 0; i--) d += 'Q' + f(sw * (i - .5)) + ' ' + f(h + 9) + ' ' + f(sw * (i - 1)) + ' ' + f(h - 11);
    d += 'Z';
    for (i = 0; i < n; i++) {
      var cx = sw * (i + .5), cy = h - 10;
      holes += '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="1.5" fill="#000"/>';
      for (k = 0; k < 6; k++) { var p = pol(cx, cy, 4.6, k * 60 + 30); holes += '<ellipse cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" rx="1.7" ry="1.05" transform="rotate(' + (k * 60 + 30) + ' ' + f(p[0]) + ' ' + f(p[1]) + ')" fill="#000"/>'; }
      holes += '<path d="M' + f(sw * i) + ' ' + f(h - 18) + 'l2.2 3.4l-2.2 3.4l-2.2 -3.4z" fill="#000"/>';
      lines += '<path d="M' + f(sw * i + 2.5) + ' ' + f(h - 11) + 'Q' + f(cx) + ' ' + f(h + 5) + ' ' + f(sw * (i + 1) - 2.5) + ' ' + f(h - 11) + '"/><circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="8.2"/>';
    }
    holes += '<path d="M' + w + ' ' + f(h - 18) + 'l2.2 3.4l-2.2 3.4l-2.2 -3.4z" fill="#000"/>';
    for (i = 0; i * 5 < w; i++) holes += '<circle cx="' + f(i * 5 + 2.5) + '" cy="6.4" r="1.05" fill="#000"/>' + (i % 2 ? '' : '<circle cx="' + f(i * 5 + 5) + '" cy="11" r=".75" fill="#000"/>');
    return '<svg class="lg-lace' + (cls ? ' ' + cls : '') + '" viewBox="0 0 ' + w + ' ' + (h + 4) + '" width="' + w + '" height="' + (h + 4) + '" aria-hidden="true"><defs><mask id="' + id + '" maskUnits="userSpaceOnUse" x="0" y="0" width="' + w + '" height="' + (h + 4) + '"><path d="' + d + '" fill="#fff"/>' + holes + '</mask></defs>' +
      '<g mask="url(#' + id + ')"><path class="lace-f" d="' + d + '"/><g class="lace-l" fill="none" stroke="currentColor" stroke-width=".45">' + lines + '<path d="M0 3.4H' + w + 'M0 14H' + w + '"/></g></g></svg>';
  };

  // =====================================================================
  //  印章：火漆、浮雕徽章、郵戳／收訖章、燙銀品牌標記
  // =====================================================================
  /** 火漆印章（-30…30）。inner＝中間壓的圖樣（SVG 片段，座標 -12…12） */
  A.waxSeal = function (inner, seed) {
    var r = rng(seed || 11), n = 11, d = '', i, pts = [];
    for (i = 0; i < n; i++) pts.push(pol(0, 0, 23 + r() * 4.5, i * 360 / n + r() * 10));
    for (i = 0; i < n; i++) { var p = pts[i], q = pts[(i + 1) % n], m = pol(0, 0, 27.5 + r() * 2, (i + .5) * 360 / n); d += (i ? '' : 'M' + f(p[0]) + ' ' + f(p[1])) + 'Q' + f(m[0]) + ' ' + f(m[1]) + ' ' + f(q[0]) + ' ' + f(q[1]); }
    return '<g class="lg-wax"><g filter="url(#lg-f-emboss)"><path class="mt-wax" d="' + d + 'Z"/></g><circle class="wax-ring" cx="0" cy="0" r="16.5"/><circle class="wax-ring" cx="0" cy="0" r="14.6" style="opacity:.5"/><g class="wax-in">' + (inner || '') + '</g><path class="hls" style="stroke-width:1.4;opacity:.45" d="M-17 -12C-13 -19 -5 -23 3 -22"/></g>';
  };
  /** 火漆中間壓的小花（六瓣） */
  A.sealFlower = function () {
    var h = '', i;
    for (i = 0; i < 6; i++) h += '<path class="wax-pet" d="M0 -2.2C-3.6 -5 -3.2 -10.5 0 -12.2C3.2 -10.5 3.6 -5 0 -2.2Z" transform="rotate(' + (i * 60) + ')"/>';
    return h + '<circle class="wax-dot" r="1.9"/>';
  };
  /** 浮雕徽章（銀）：扇貝邊＋環形字 */
  A.badge = function (top, mid, o) {
    o = o || {}; var d = '', n = 16, i;
    for (i = 0; i < n; i++) { var p = pol(0, 0, 26, i * 360 / n), m = pol(0, 0, 29, (i + .5) * 360 / n), q = pol(0, 0, 26, (i + 1) * 360 / n); d += (i ? '' : 'M' + f(p[0]) + ' ' + f(p[1])) + 'Q' + f(m[0]) + ' ' + f(m[1]) + ' ' + f(q[0]) + ' ' + f(q[1]); }
    return '<g class="lg-badge"><g filter="url(#lg-f-emboss)"><path class="mt-silver" d="' + d + 'Z"/></g><path class="tx-brush" d="' + d + 'Z"/><circle class="ln2" r="22"/><circle class="ln3" r="14.5"/>' + A.arcText(0, 0, 16.6, -150, 150, top || '', 't-mono on-silver', { size: 4.4, ls: '.5' }) + '<text class="t-brand on-silver" text-anchor="middle" y="4" font-size="11">' + esc(mid || '') + '</text></g>';
  };
  /** 圓形章（收訖章／郵戳）：雙圈、環形字、中間一行。顏色用 currentColor */
  A.stamp = function (top, mid, bottom, o) {
    o = o || {}; var r = o.r || 24;
    var h = '<g class="lg-stamp"' + (o.rough !== false ? ' filter="url(#lg-f-inkedge)"' : '') + '><circle r="' + r + '" fill="none" stroke="currentColor" stroke-width="1.3"/><circle r="' + f(r - 2.6) + '" fill="none" stroke="currentColor" stroke-width=".5"/><circle r="' + f(r * .56) + '" fill="none" stroke="currentColor" stroke-width=".5"/>';
    h += A.arcText(0, 0, r * .68, -118, 118, top || '', 't-stamp', { size: f(r * .22), ls: '.9' });
    if (bottom) h += A.arcText(0, 0, r * .9, 232, 128, bottom, 't-stamp', { size: f(r * .2), ls: '.6', flip: true });
    h += '<text class="t-stamp-n" text-anchor="middle" y="' + f(r * .12) + '" font-size="' + f(r * .34) + '">' + esc(mid || '') + '</text>';
    h += '<path d="M' + f(-r * .5) + ' ' + f(r * .28) + 'h' + f(r) + '" stroke="currentColor" stroke-width=".4"/>';
    return h + '</g>';
  };
  /** 品牌標記：花、三角、環與十二道刻度（燙銀） */
  A.markG = function (flower) {
    var h = '<circle class="ln" r="27" style="stroke-width:.9"/><circle class="ln3" r="23.5"/>', i;
    for (i = 0; i < 12; i++) { var a = pol(0, 0, 27, i * 30), b = pol(0, 0, i % 3 ? 29.4 : 31.2, i * 30); h += '<path class="ln" style="stroke-width:.7" d="M' + f(a[0]) + ' ' + f(a[1]) + 'L' + f(b[0]) + ' ' + f(b[1]) + '"/>'; }
    h += '<path class="ln2" d="M0 -21L17.5 12.5L-19.5 9Z"/>';
    return h;
  };
  A.mark = function (size, flower) {
    var fl = flower || 'anemone', c = A.BLOOM_C[fl];
    return '<svg class="lg-brandmark" viewBox="-33 -33 66 66" width="' + (size || 44) + '" height="' + (size || 44) + '" aria-hidden="true">' + A.markG() + '<g transform="translate(' + f(-c[0] * .42) + ' ' + f(-c[1] * .42 + 1) + ') scale(.42)">' + A.bloomG(fl) + '</g></svg>';
  };

  // =====================================================================
  //  透明材質：切割晶體（真的 3D：頂點旋轉→投影→逐面打光）
  // =====================================================================
  function ringV(n, rx, rz, y, rot) { var o = [], i; for (i = 0; i < n; i++) { var a = (rot || 0) + i * 2 * Math.PI / n; o.push([Math.cos(a) * rx, y, Math.sin(a) * rz]); } return o; }
  function octV(rx, rz, c, y) { return [[rx - c, y, rz], [rx, y, rz - c], [rx, y, -rz + c], [rx - c, y, -rz], [-rx + c, y, -rz], [-rx, y, -rz + c], [-rx, y, rz - c], [-rx + c, y, rz]]; }
  function stack(layers) {   // layers：[頂點陣列 或 單一頂點]，由上到下；同點數的相鄰環接成四邊形
    var v = [], fs = [], idx = [], i, j;
    layers.forEach(function (L) { var a = []; (Array.isArray(L[0]) ? L : [L]).forEach(function (p) { a.push(v.length); v.push(p); }); idx.push(a); });
    for (i = 0; i < idx.length - 1; i++) {
      var a = idx[i], b = idx[i + 1], n;
      if (a.length === 1) { n = b.length; for (j = 0; j < n; j++) fs.push([a[0], b[j], b[(j + 1) % n]]); }
      else if (b.length === 1) { n = a.length; for (j = 0; j < n; j++) fs.push([a[j], a[(j + 1) % n], b[0]]); }
      else if (a.length === b.length) { n = a.length; for (j = 0; j < n; j++) fs.push([a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]]); }
      else if (b.length === a.length * 2) { n = a.length; for (j = 0; j < n; j++) { fs.push([a[j], b[(2 * j + 2 * n - 1) % (2 * n)], b[2 * j]]); fs.push([a[j], b[2 * j], b[2 * j + 1]]); fs.push([a[j], b[2 * j + 1], a[(j + 1) % n]]); } }
    }
    if (idx[0].length > 2) fs.push(idx[0].slice());
    if (idx[idx.length - 1].length > 2) fs.push(idx[idx.length - 1].slice());
    // 讓每一面的法線朝外
    fs.forEach(function (fc) { var n2 = normal(v, fc), c = cent(v, fc); if (n2[0] * c[0] + n2[1] * c[1] + n2[2] * c[2] < 0) fc.reverse(); });
    return { v: v, f: fs };
  }
  function cent(v, fc) { var c = [0, 0, 0]; fc.forEach(function (i) { c[0] += v[i][0]; c[1] += v[i][1]; c[2] += v[i][2]; }); return [c[0] / fc.length, c[1] / fc.length, c[2] / fc.length]; }
  function normal(v, fc) {
    var a = v[fc[0]], b = v[fc[1]], c = v[fc[2]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    var n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx], l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  }
  var CUTS = {};
  function cutOf(name) {
    if (CUTS[name]) return CUTS[name];
    var m;
    if (name === 'emerald') m = stack([octV(.6, .4, .16, .58), octV(1, .72, .24, .2), octV(1, .72, .24, .06), octV(.64, .44, .16, -.48), octV(.24, .1, .05, -.92)]);
    else if (name === 'baguette') m = stack([ringV(4, .92, .34, .44, Math.PI / 4), ringV(4, 1.32, .58, .12, Math.PI / 4), ringV(4, 1.32, .58, 0, Math.PI / 4), ringV(4, .86, .34, -.4, Math.PI / 4), ringV(4, .5, .08, -.68, Math.PI / 4)]);
    else if (name === 'hex') m = stack([[0, 1.5, 0], ringV(6, .74, .74, .78, 0), ringV(6, .74, .74, -.62, 0), [0, -1.42, 0]]);
    else if (name === 'brilliant') m = stack([ringV(8, .56, .56, .56, Math.PI / 8), ringV(16, 1.04, 1.04, .2, 0), ringV(16, 1.04, 1.04, .1, 0), [0, -1.12, 0]]);
    else if (name === 'octa') m = stack([ringV(5, .46, .4, .92, .3), ringV(5, 1.06, .86, .4, .1), ringV(5, 1.0, .9, -.28, .5), ringV(5, .5, .42, -.98, .2)]);
    else m = stack([[0, 1.36, 0], ringV(4, .96, .96, 0, Math.PI / 4), [0, -1.36, 0]]);
    return (CUTS[name] = m);
  }
  var TONES = { cash: 205, bank: 218, card: 265, ewallet: 188, invest: 238, core: 232 }, crN = 0;
  function star(x, y, r) { var k = r * .16; return 'M' + f(x) + ' ' + f(y - r) + 'L' + f(x + k) + ' ' + f(y - k) + 'L' + f(x + r) + ' ' + f(y) + 'L' + f(x + k) + ' ' + f(y + k) + 'L' + f(x) + ' ' + f(y + r) + 'L' + f(x - k) + ' ' + f(y + k) + 'L' + f(x - r) + ' ' + f(y) + 'L' + f(x - k) + ' ' + f(y - k) + 'Z'; }
  A.starD = star;
  /** 晶體內容（viewBox -60 -70 120 140）。yaw／tilt 是角度；tone＝帳戶類型（決定色相）。
   *  rich＝大尺寸的精細畫法：每一面有自己的明暗漸層、面裡有折射出來的內切面（會跟著轉動閃爍）、
   *  最亮的幾個頂點有星芒、底下有折射到桌面的光斑。小圖示用平塗就好。 */
  A.crystalG = function (cutName, yaw, tilt, tone, th, rich) {
    th = th || theme(); var m = cutOf(cutName), cy = Math.cos(yaw * RAD), sy = Math.sin(yaw * RAD), ct = Math.cos((tilt == null ? 16 : tilt) * RAD), st = Math.sin((tilt == null ? 16 : tilt) * RAD);
    var S = cutName === 'baguette' ? 34 : cutName === 'brilliant' ? 42 : cutName === 'emerald' ? 44 : 40;
    var P = m.v.map(function (p) { var x = p[0] * cy + p[2] * sy, z = -p[0] * sy + p[2] * cy, y = p[1] * ct - z * st, z2 = p[1] * st + z * ct, k = 1 / (1 - z2 * .1); return [x * S * k, -y * S * k, z2]; });
    var L = [-.42, .72, .55], H = [-.24, .42, .88], H2 = [.46, -.18, .87], hue = TONES[tone] || 210, back = '', front = '', glint = '', edge = '', defs = '', inner = '', stars = [], lowY = -99;
    P.forEach(function (q) { if (q[1] > lowY) lowY = q[1]; });
    var faces = m.f.map(function (fc) {
      var a = P[fc[0]], b = P[fc[1]], c = P[fc[2]], nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      // 旋轉後的法線（世界座標）
      var n = normal(m.v, fc), nx = n[0] * cy + n[2] * sy, nz0 = -n[0] * sy + n[2] * cy, ny = n[1] * ct - nz0 * st, nz2 = n[1] * st + nz0 * ct;
      var z = 0; fc.forEach(function (i) { z += P[i][2]; });
      return { fc: fc, front: nz < 0, n: [nx, ny, nz2], z: z / fc.length };
    }).sort(function (a, b) { return a.z - b.z; });
    faces.forEach(function (F) {
      var pts = F.fc.map(function (i) { return f(P[i][0]) + ',' + f(P[i][1]); }).join(' ');
      var lum = clamp(F.n[0] * L[0] + F.n[1] * L[1] + F.n[2] * L[2]), spec = Math.pow(clamp(F.n[0] * H[0] + F.n[1] * H[1] + F.n[2] * H[2]), 26);
      if (!F.front) {
        if (th === 'fragments') back += '<polygon class="cr-b" points="' + pts + '"/>';
        else back += '<polygon class="cr-b" points="' + pts + '" style="fill:hsla(' + f(hue + F.n[0] * 30) + ',' + (th === 'astral' ? 80 : 56) + '%,' + f(th === 'astral' ? 66 + lum * 20 : 70 + lum * 16) + '%,' + (th === 'astral' ? .3 : .5) + ')"/>';
        return;
      }
      // 這一面的中心與大小（漸層、內切面、星芒都要用）
      var cx0 = 0, cy0 = 0, R0 = 0, nP = F.fc.length;
      if (rich) { F.fc.forEach(function (i) { cx0 += P[i][0]; cy0 += P[i][1]; }); cx0 /= nP; cy0 /= nP; F.fc.forEach(function (i) { R0 = Math.max(R0, Math.hypot(P[i][0] - cx0, P[i][1] - cy0)); }); }
      if (th === 'fragments') {
        front += '<polygon class="cr-f" points="' + pts + '"/>';
        var lv = lum < .22 ? 3 : lum < .42 ? 2 : lum < .62 ? 1 : 0; if (lv) front += '<polygon class="tx-h' + lv + '" points="' + pts + '" style="display:block"/>';
      } else {
        var hh, sat, lit, al;
        if (th === 'astral') { hh = hue + F.n[0] * 46 - F.n[1] * 26; sat = 70 + lum * 22; lit = 52 + lum * 44; al = .42 + lum * .5; }
        else { hh = hue + F.n[0] * 16; sat = 52 - lum * 10; lit = 54 + lum * 43; al = .72 + lum * .24; }
        if (rich && R0 > 3) {
          // 朝光的一側亮、背光的一側暗：每一面一條自己的漸層
          var id = 'cg' + (++crN), gx = -.5 * R0, gy = -.86 * R0, d1 = th === 'astral' ? 16 : 7, d2 = th === 'astral' ? 20 : 15;
          defs += '<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + f(cx0 + gx) + '" y1="' + f(cy0 + gy) + '" x2="' + f(cx0 - gx) + '" y2="' + f(cy0 - gy) + '"><stop offset="0" stop-color="hsl(' + f(hh - 8) + ',' + f(sat) + '%,' + f(Math.min(98, lit + d1)) + '%)" stop-opacity="' + f2(Math.min(1, al + .12)) + '"/><stop offset=".55" stop-color="hsl(' + f(hh) + ',' + f(sat) + '%,' + f(lit) + '%)" stop-opacity="' + f2(al) + '"/><stop offset="1" stop-color="hsl(' + f(hh + 14) + ',' + f(Math.min(96, sat + 8)) + '%,' + f(Math.max(8, lit - d2)) + '%)" stop-opacity="' + f2(al) + '"/></linearGradient>';
          front += '<polygon class="cr-f" points="' + pts + '" style="fill:url(#' + id + ')"/>';
        } else front += '<polygon class="cr-f" points="' + pts + '" style="fill:hsla(' + f(hh) + ',' + f(sat) + '%,' + f(lit) + '%,' + f(al) + ')"/>';
      }
      if (rich && R0 > 5) {
        // 內切面：光在晶體裡折射一次之後看到的那一小塊，位置往法線的反方向偏，亮度跟著另一盞燈變
        var fire = Math.pow(clamp(F.n[0] * H2[0] + F.n[1] * H2[1] + F.n[2] * H2[2]), 7), fire2 = Math.pow(clamp(-F.n[0] * .6 + F.n[1] * .1 + F.n[2] * .8), 9), ox = -F.n[0] * R0 * .16, oy = F.n[1] * R0 * .12;
        var ip = F.fc.map(function (i) { return f(cx0 + ox + (P[i][0] - cx0) * .46) + ',' + f(cy0 + oy + (P[i][1] - cy0) * .46); }).join(' ');
        if (th === 'fragments') { if (fire + fire2 > .2) inner += '<polygon class="cr-in" points="' + ip + '"/>'; }
        else if (fire > .04 || fire2 > .04) inner += '<polygon class="cr-in" points="' + ip + '" style="fill:hsla(' + f(hue + (fire > fire2 ? 70 : -50) + F.n[0] * 50) + ',' + (th === 'astral' ? 96 : 80) + '%,' + (th === 'astral' ? 84 : 97) + '%,' + f2(Math.min(.8, Math.max(fire, fire2) * (th === 'astral' ? .85 : .95))) + ')"/>';
      }
      if (spec > .25 && th !== 'fragments') glint += '<polygon class="cr-g" points="' + pts + '" style="opacity:' + f(Math.min(.9, spec)) + '"/>';
      if (th !== 'fragments' && lum > .7) { var a = P[F.fc[0]], b = P[F.fc[1]]; edge += '<path class="cr-d1" d="M' + f(a[0] - .7) + ' ' + f(a[1]) + 'L' + f(b[0] - .7) + ' ' + f(b[1]) + '"/><path class="cr-d2" d="M' + f(a[0] + .7) + ' ' + f(a[1]) + 'L' + f(b[0] + .7) + ' ' + f(b[1]) + '"/>'; }
      if (rich && spec > .12) {
        // 星芒落在這一面最朝光的那個頂點
        var best = null, bv = -1e9; F.fc.forEach(function (i) { var v = -P[i][0] * .5 - P[i][1] * .86; if (v > bv) { bv = v; best = P[i]; } });
        stars.push({ x: best[0], y: best[1], s: spec });
      }
    });
    var out = '';
    if (rich) {
      // 折射到桌面的光斑：位置和顏色跟著轉動的角度走
      var sw = Math.sin(yaw * RAD), cw = Math.cos(yaw * 2 * RAD), gy0 = lowY + 9;
      if (th === 'fragments') out += '<ellipse class="tx-h2" style="display:block" cx="' + f(4 + sw * 3) + '" cy="' + f(gy0) + '" rx="27" ry="3.6"/>';
      else out += '<g class="cr-caus"><ellipse cx="' + f(6 + sw * 9) + '" cy="' + f(gy0) + '" rx="30" ry="4.6" fill="hsla(' + f(hue + sw * 40) + ',' + (th === 'astral' ? '90%,72%,.34' : '70%,62%,.3') + ')"/><ellipse cx="' + f(-10 - cw * 8) + '" cy="' + f(gy0 + 1.5) + '" rx="12" ry="2.2" fill="hsla(' + f(hue + 70 + cw * 30) + ',' + (th === 'astral' ? '96%,80%,.4' : '80%,74%,.34') + ')"/><ellipse cx="' + f(15 + cw * 7) + '" cy="' + f(gy0 - .6) + '" rx="8" ry="1.5" fill="hsla(' + f(hue - 60) + ',' + (th === 'astral' ? '96%,84%,.36' : '80%,80%,.3') + ')"/></g>';
    }
    out += (defs ? '<defs>' + defs + '</defs>' : '') + '<g class="lg-cr-in">' + back + front + inner + edge + glint;
    if (rich) {
      stars.sort(function (a, b) { return b.s - a.s; }); var seenS = [];
      stars.forEach(function (s) {
        if (seenS.length >= 3 || seenS.some(function (q) { return Math.hypot(q.x - s.x, q.y - s.y) < 8; })) return; seenS.push(s);
        var r = 3 + Math.min(1, s.s) * 7;
        out += th === 'fragments' ? '<path class="ln cr-star" style="stroke-width:.6" d="M' + f(s.x - r * .8) + ' ' + f(s.y) + 'h' + f(r * 1.6) + 'M' + f(s.x) + ' ' + f(s.y - r * .8) + 'v' + f(r * 1.6) + '"/>' : '<path class="cr-star" style="opacity:' + f2(Math.min(1, .3 + s.s)) + '" d="' + star(s.x, s.y, r) + '"/><circle class="cr-star" cx="' + f(s.x) + '" cy="' + f(s.y) + '" r="' + f(r * .22) + '" style="opacity:' + f2(Math.min(1, .4 + s.s)) + '"/>';
      });
    }
    return out + '</g>';
  };
  A.crystal = function (cutName, o) {
    o = o || {};
    return '<svg class="lg-crystal' + (o.cls ? ' ' + o.cls : '') + '" viewBox="-60 -70 120 140" ' + (o.size ? 'width="' + o.size + '" height="' + f(o.size * 140 / 120) + '" ' : '') + 'aria-hidden="true">' + A.crystalG(cutName, o.yaw == null ? 24 : o.yaw, o.tilt, o.tone, o.theme, o.rich) + '</svg>';
  };

  // =====================================================================
  //  功能物件
  // =====================================================================
  /** 生活票根：編號、日期、分類、金額、植物線稿、打孔邊、收訖章。300×148 */
  A.ticket = function (t, o) {
    o = o || {}; var D = LG.D, id = uid('tk'), d = new Date(t.at), c = D.CATBY[t.cat], acc = D.accountById(t.account), to = t.toAccount ? D.accountById(t.toAccount) : null, goal = t.goal ? D.goalById(t.goal) : null;
    var zh = c ? c.zh : D.TYPE_ZH[t.type], en = c ? c.en : (t.type === 'transfer' ? 'TRANSFER' : 'SAVINGS'), fl = c ? c.flower : (goal ? goal.flower : 'lily');
    var sign = t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '';
    var title = t.item || t.note || (t.type === 'transfer' ? (acc ? acc.name : '') + ' → ' + (to ? to.name : '') : zh);
    var sub = t.type === 'transfer' ? (acc ? acc.name : '—') + ' → ' + (to ? to.name : '—') : t.type === 'saving' ? (acc ? acc.name : '—') + ' → ' + (goal ? goal.name : '願望') : (acc ? acc.name : '—');
    var W = 300, H = 148, sx = 76, i, holes = '';
    for (i = 0; i < 14; i++) holes += '<circle cx="' + sx + '" cy="' + (17 + i * 8.8) + '" r="1.25" fill="#000"/>';
    var body = 'M6 0H' + (W - 6) + 'Q' + W + ' 0 ' + W + ' 6V' + (H - 6) + 'Q' + W + ' ' + H + ' ' + (W - 6) + ' ' + H + 'H6Q0 ' + H + ' 0 ' + (H - 6) + 'V6Q0 0 6 0Z';
    var h = '<svg class="lg-ticket ' + t.type + (t.demo ? ' is-demo' : '') + (o.cls ? ' ' + o.cls : '') + '" viewBox="0 0 ' + W + ' ' + H + '" ' + (o.w ? 'width="' + o.w + '" ' : '') + 'role="img" aria-label="' + esc(zh + ' ' + title + ' ' + D.fmt(t.amount)) + '">';
    h += '<defs><mask id="' + id + '" maskUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + H + '"><path d="' + body + '" fill="#fff"/><circle cx="' + sx + '" cy="0" r="6.5" fill="#000"/><circle cx="' + sx + '" cy="' + H + '" r="6.5" fill="#000"/>' + holes + '<circle cx="' + (W - 13) + '" cy="13" r="3.2" fill="#000"/></mask><clipPath id="' + id + 'c"><rect x="' + (sx + 1) + '" y="0" width="' + (W - sx - 1) + '" height="' + H + '"/></clipPath></defs>';
    h += '<g mask="url(#' + id + ')"><path class="tk-paper" d="' + body + '"/><path class="tx-paper" d="' + body + '"/>';
    // 植物線稿（壓在右側，章蓋在莖上）
    h += '<g class="tk-flower" clip-path="url(#' + id + 'c)"><g transform="translate(' + (fl === 'valley' ? 196 : 206) + ' ' + (fl === 'valley' ? 0 : fl === 'hydrangea' ? -6 : 6) + ') scale(1.04)">' + A.flowerG(fl, { g: 1 }) + '</g></g>';
    // 存根
    h += '<text class="t-mono" font-size="8.4" transform="translate(14 ' + (H - 12) + ') rotate(-90)">N° ' + D.seqNo(t.no || 0) + '</text>';
    h += '<text class="t-num" x="45" y="62" text-anchor="middle" font-size="34">' + D.pad(d.getDate()) + '</text>';
    h += '<text class="t-mono" x="45" y="27" text-anchor="middle" font-size="8.6">' + A.MONTH_EN[d.getMonth()].slice(0, 3) + ' ' + d.getFullYear() + '</text>';
    h += '<path class="ln2" d="M27 71h36"/><text class="t-zh" x="45" y="85" text-anchor="middle" font-size="8.6">週' + A.WEEK_ZH[d.getDay()] + '</text>';
    h += '<text class="t-mono t-dim" x="45" y="98" text-anchor="middle" font-size="9">' + D.pad(d.getHours()) + ':' + D.pad(d.getMinutes()) + '</text>';
    h += A.barcode(25, 110, 40, 14, (t.no || 1) * 31 + 7) ;
    // 正券
    h += '<g class="tk-mark" transform="translate(91 10) scale(.56)"><g class="ln" style="stroke-width:1.3">' + A.catMarkG(c ? t.cat : t.type) + '</g></g>';
    h += '<text class="t-mono" x="110" y="20" font-size="8.2">' + esc(en) + '</text><path class="ln2" d="M92 27.5h108"/>';
    h += '<text class="t-zh tk-cat" x="92" y="50" font-size="17">' + esc(zh) + '</text>';
    h += '<text class="t-zh t-dim" x="92" y="67" font-size="9.6">' + esc(cut(title, 22)) + '</text>';
    h += '<text class="t-mono t-dim" x="92" y="82" font-size="9">' + esc(cut(sub, 30)) + '</text>';
    h += '<text class="t-num tk-amt" x="92" y="' + (H - 17) + '" font-size="29">' + sign + D.num(t.amount) + '</text>';
    h += '<text class="t-mono t-dim" x="92" y="' + (H - 47) + '" font-size="8">' + esc(D.cur().code) + (t.photo ? '  ·  附照片' : '') + '</text>';
    if (t.demo) h += '<text class="t-mono tk-demo" x="' + (W - 24) + '" y="15" text-anchor="end" font-size="8">示範資料</text>';
    h += '</g>';
    // 收訖章
    if (o.stamp !== false) h += '<g class="tk-stamp" transform="translate(' + (o.stampX || 254) + ' ' + (o.stampY || 108) + ') rotate(-13)">' + A.stamp(t.type === 'income' ? 'RECEIVED · 入帳' : t.type === 'expense' ? 'PAID · 付訖' : t.type === 'transfer' ? 'MOVED · 轉帳' : 'SAVED · 存入', D.pad(d.getMonth() + 1) + '.' + D.pad(d.getDate()), 'LEDGER OF DAYS', { r: 21, rough: o.rough }) + '</g>';
    h += '<path class="ln2 tk-edge" d="' + body + '"/><path class="ln3 dash" d="M' + sx + ' 9V' + (H - 9) + '"/>';
    return h + '</svg>';
  };
  /** 空白票根（新增記帳時從側邊滑出來的那一張的底） */
  A.ticketBlank = function (w) {
    var W = 300, H = 148, sx = 76, id = uid('tb'), i, holes = '';
    for (i = 0; i < 14; i++) holes += '<circle cx="' + sx + '" cy="' + (17 + i * 8.8) + '" r="1.25" fill="#000"/>';
    var body = 'M6 0H' + (W - 6) + 'Q' + W + ' 0 ' + W + ' 6V' + (H - 6) + 'Q' + W + ' ' + H + ' ' + (W - 6) + ' ' + H + 'H6Q0 ' + H + ' 0 ' + (H - 6) + 'V6Q0 0 6 0Z';
    return '<svg class="lg-ticket blank" viewBox="0 0 ' + W + ' ' + H + '" ' + (w ? 'width="' + w + '" ' : '') + 'aria-hidden="true"><defs><mask id="' + id + '" maskUnits="userSpaceOnUse" x="0" y="0" width="' + W + '" height="' + H + '"><path d="' + body + '" fill="#fff"/><circle cx="' + sx + '" cy="0" r="6.5" fill="#000"/><circle cx="' + sx + '" cy="' + H + '" r="6.5" fill="#000"/>' + holes + '</mask></defs><g mask="url(#' + id + ')"><path class="tk-paper" d="' + body + '"/><path class="tx-paper" d="' + body + '"/></g><path class="ln2" d="' + body + '"/></svg>';
  };

  /** 收支音樂盒 360×250。d：{ income, expense, ym, pins:[0–3…]（每天一根針，高度＝當天支出級距） }
   *  可操作的部分：[data-part="key"] 發條、[data-part="body"] 盒身 */
  A.musicBox = function (d, o) {
    o = o || {}; var D = LG.D, p = D.ymParts(d.ym), i, h = '';
    h += '<svg class="lg-musicbox' + (o.cls ? ' ' + o.cls : '') + '" viewBox="0 0 360 250" ' + (o.w ? 'width="' + o.w + '" ' : '') + 'role="img" aria-label="收支音樂盒：' + p.m + ' 月 收入 ' + esc(D.fmt(d.income)) + '，支出 ' + esc(D.fmt(d.expense)) + '">';
    h += '<ellipse class="sh" cx="172" cy="238" rx="150" ry="7"/>';
    // 玻璃罩裡的機芯
    h += '<g class="mb-mech">';
    h += '<rect class="mt-silver-h" x="58" y="108" width="228" height="16" rx="2"/><rect class="tx-brush" x="58" y="108" width="228" height="16" rx="2"/>';
    h += A.gear(78, 88, 22, 14, 'g-spin', 5) + A.gear(110, 62, 12, 10, 'g-spin-r', 4) + A.gear(270, 92, 15, 11, 'g-spin-r', 4) + A.gear(248, 64, 8.5, 8, 'g-spin', 3);
    h += '<rect class="mt-silver-v" x="104" y="76" width="140" height="26" rx="13"/><rect class="tx-brush" x="104" y="76" width="140" height="26" rx="13"/><ellipse class="mt-silver" cx="110" cy="89" rx="5" ry="12.6"/><ellipse class="mt-silver" cx="238" cy="89" rx="5" ry="12.6"/>';
    var pins = d.pins || [], n = Math.max(1, pins.length);
    h += '<g class="mb-pins">';
    for (i = 0; i < pins.length; i++) { if (!pins[i]) continue; h += '<circle class="inkl" cx="' + f(120 + i * (108 / Math.max(1, n - 1))) + '" cy="' + f(98 - pins[i] * 5.4) + '" r="1.05"/>'; }
    h += '</g><path class="ln2" d="M118 83h112M118 89h112M118 95h112" style="opacity:.5"/>';
    var comb = ''; for (i = 0; i < 28; i++) comb += 'M' + f(120 + i * 4) + ' 108v-' + f(3.5 + (i % 7) * .5);
    h += '<path class="ln" style="stroke-width:.7" d="' + comb + '"/>';
    h += '</g>';
    // 玻璃罩
    h += '<path class="mt-glass" d="M40 124C40 62 108 28 172 28C236 28 304 62 304 124Z"/>' + A.iridFilm('M236 50C268 66 288 92 294 121H278C272 96 256 76 228 62Z') + '<path class="hls" style="stroke-width:2.2" d="M66 82C82 56 112 42 146 38"/><path class="hls" style="stroke-width:1" d="M56 104C58 96 60 90 63 86"/><path class="ln3" d="M48 122C50 70 112 36 172 36C232 36 294 70 296 122"/>';
    h += '<circle class="mt-silver" cx="172" cy="22" r="6"/><circle class="hl" cx="170" cy="20" r="1.6"/><path class="ln" d="M172 16v-5" style="stroke-width:1.2"/><circle class="mt-pearl" cx="172" cy="8" r="3.2"/>';
    // 盒身
    h += '<g data-part="body">';
    h += '<circle class="mt-silver" cx="56" cy="230" r="7"/><circle class="mt-silver" cx="288" cy="230" r="7"/>';
    h += '<path class="mt-porc" d="M28 142Q28 130 40 130H304Q316 130 316 142V208Q316 226 298 226H46Q28 226 28 208Z"/><path class="tx-h1" d="M28 190V208Q28 226 46 226H298Q316 226 316 208V190Z"/>';
    h += '<rect class="mt-silver-h" x="22" y="120" width="300" height="13" rx="5"/><rect class="tx-brush" x="22" y="120" width="300" height="13" rx="5"/><path class="ln3" d="M28 124.5h288M28 128.5h288"/>';
    var gar = 'M40 146'; for (i = 0; i < 11; i++) gar += 'q12 10 24 0';
    h += '<path class="ln3" d="' + gar + '"/><path class="ln3" d="M40 214h264"/>';
    for (i = 0; i <= 11; i++) h += '<circle class="mt-pearl" cx="' + (40 + i * 24) + '" cy="146" r="1.5"/>';
    // 兩側的琺瑯牌：收入／支出
    [[92, '收入', 'INCOME', d.income, '+'], [252, '支出', 'EXPENSE', d.expense, '−']].forEach(function (s) {
      h += '<ellipse class="mt-porc-deep" cx="' + s[0] + '" cy="181" rx="50" ry="25"/><ellipse class="ln" cx="' + s[0] + '" cy="181" rx="50" ry="25" style="stroke-width:.7"/><ellipse class="ln3" cx="' + s[0] + '" cy="181" rx="46" ry="21.5"/>';
      h += '<text class="t-zh" x="' + (s[0] - 15) + '" y="173" text-anchor="middle" font-size="8">' + s[1] + '</text><text class="t-mono t-dim" x="' + (s[0] + 12) + '" y="172.6" text-anchor="middle" font-size="5">' + s[2] + '</text>';
      h += '<text class="t-num mb-amt" x="' + s[0] + '" y="192" text-anchor="middle" font-size="' + (D.num(s[3]).length > 7 ? 12.5 : 15) + '">' + (s[3] ? s[4] : '') + D.num(s[3]) + '</text>';
    });
    // 中央月份盤
    h += '<circle class="mt-silver" cx="172" cy="181" r="24"/><circle class="tx-brush" cx="172" cy="181" r="24"/><circle class="mt-porc-r" cx="172" cy="181" r="19.5"/>';
    for (i = 0; i < 12; i++) { var a = pol(172, 181, 19.5, i * 30), b = pol(172, 181, i + 1 === p.m ? 14.5 : 17.2, i * 30); h += '<path class="' + (i + 1 === p.m ? 'ln' : 'ln3') + '" d="M' + f(a[0]) + ' ' + f(a[1]) + 'L' + f(b[0]) + ' ' + f(b[1]) + '"/>'; }
    h += '<text class="t-brand mb-month" x="172" y="184.5" text-anchor="middle" font-size="12.5">' + A.roman(p.m) + '</text><text class="t-mono t-dim" x="172" y="192.5" text-anchor="middle" font-size="4.4">' + p.y + '</text>';
    h += '</g>';
    // 發條
    h += '<g data-part="key" class="mb-key" tabindex="0" role="slider" aria-label="發條：轉動切換月份" aria-valuetext="' + p.y + ' 年 ' + p.m + ' 月"><rect class="mt-silver-v" x="314" y="176" width="18" height="8" rx="1.5"/><g class="mb-keyrot" transform="translate(337 180)"><g class="mb-keyspin">' + A.keyWinder() + '</g></g><circle cx="337" cy="180" r="36" fill="transparent" stroke="none"/></g>';
    return h + '</svg>';
  };

  /** 花房裡植株的變換：進度越低放得越大，讓每個階段在罩內都看得清楚（滿開時約佔罩高七成） */
  A.ghTransform = function (g) { var k = 2.7 - 1.0 * Math.min(1, Math.max(0, g)); return 'translate(' + f(150 - 50 * k) + ' ' + f(305 - 133 * k) + ') scale(' + f(k) + ')'; };
  /** 願望標本的玻璃花房 300×380。goal：{ name, flower }，g＝0–1 進度 */
  A.glasshouse = function (goal, g, o) {
    o = o || {}; var h = '', i, fl = (goal && goal.flower) || 'lily';
    h += '<svg class="lg-glasshouse' + (o.cls ? ' ' + o.cls : '') + '" viewBox="0 0 300 380" ' + (o.w ? 'width="' + o.w + '" ' : '') + 'role="img" aria-label="' + esc(goal ? goal.name + '，進度 ' + Math.round(g * 100) + '%，' + A.STAGES[A.stage(g)] : '玻璃花房') + '">';
    h += '<ellipse class="sh" cx="150" cy="368" rx="128" ry="6"/>';
    // 後方的窗格
    h += '<path class="mt-glass-thin" d="M56 150H244V330H56Z"/><path class="ln3" d="M96 150V330M204 150V330M150 150V330M56 210H244M56 270H244"/>';
    h += '<path class="mt-glass-thin" d="M56 150C56 96 104 58 150 54C196 58 244 96 244 150Z"/><path class="ln3" d="M150 54C122 68 100 108 96 150M150 54C178 68 200 108 204 150M150 54V150M72 108H228"/>';
    // 盆與花
    h += '<clipPath id="ghclip"><path d="M60 332V150C60 100 106 64 150 60C194 64 240 100 240 150V332Z"/></clipPath><g class="gh-sway" clip-path="url(#ghclip)"><g class="gh-plant" transform="' + A.ghTransform(g) + '">' + A.flowerG(fl, { g: g, soil: false }) + '</g></g>';
    if (A.stage(g) === 0) h += '<g transform="' + A.ghTransform(g) + '"><path class="fl-p occ" d="M50 137.5c-3.2 0-4.6-2.2-4.6-4.2 0-2.6 2.2-4.6 4.6-4.6s4.6 2 4.6 4.6c0 2-1.4 4.2-4.6 4.2Z"/></g>';
    h += '<path class="mt-porc" d="M118 306H182L176 331H124Z"/><rect class="mt-porc" x="114" y="300" width="72" height="8" rx="2"/><path class="ln3" d="M124 316h52M126 323h48"/><path class="tx-h1" d="M118 306H182L176 331H124Z"/>';
    // 前方的玻璃與骨架
    h += '<path class="gh-front" d="M56 150C56 96 104 58 150 54C196 58 244 96 244 150V330H56Z"/>';
    h += A.iridFilm('M196 76C222 94 236 120 238 148H226C224 124 212 102 190 86Z');
    h += '<path class="hls" style="stroke-width:2.4" d="M70 128C76 100 96 78 120 68"/><path class="hls" style="stroke-width:1.2" d="M66 300V180M74 250V200"/><path class="hls" style="stroke-width:1" d="M226 310V226"/>';
    h += '<path class="ln" style="stroke-width:1.5" d="M56 150V330M244 150V330M56 150C56 96 104 58 150 54C196 58 244 96 244 150"/>';
    h += '<rect class="mt-silver-h" x="48" y="145" width="204" height="9" rx="2"/><rect class="tx-brush" x="48" y="145" width="204" height="9" rx="2"/>';
    var cr = 'M52 145'; for (i = 0; i < 14; i++) cr += 'q7 -8 14 0'; h += '<path class="ln2" d="' + cr + '"/>';
    h += '<path class="ln" d="M150 54V36" style="stroke-width:1.3"/><circle class="mt-silver" cx="150" cy="44" r="4.6"/><circle class="mt-pearl" cx="150" cy="32" r="3"/><path class="ln2" d="M150 29V20M146.5 23.5h7"/>';
    // 基座與銘牌
    h += '<rect class="mt-silver-h" x="40" y="328" width="220" height="24" rx="3"/><rect class="tx-brush" x="40" y="328" width="220" height="24" rx="3"/><rect class="tx-h1" x="40" y="328" width="220" height="24" rx="3"/><rect class="mt-silver-h" x="30" y="352" width="240" height="11" rx="3"/><path class="ln3" d="M44 333h212M44 347h212"/>';
    if (goal) {
      h += '<rect class="mt-porc" x="92" y="332" width="116" height="16" rx="1.5"/><text class="t-zh" x="150" y="343.6" text-anchor="middle" font-size="8.6">' + esc(cut(goal.name, 20)) + '</text>';
      h += '<text class="t-mono t-dim" x="56" y="360.4" font-size="5">SPECIMEN ' + (LG.D.FLBY[fl] ? LG.D.FLBY[fl].en : '') + '</text><text class="t-mono t-dim" x="244" y="360.4" text-anchor="end" font-size="5">' + Math.round(g * 100) + ' / 100</text>';
    }
    return h + '</svg>';
  };

  /** 時間刻度的懷錶 300×350。d：{ ym, day（選到的日）, days:[每天支出], today } ；[data-part="crown"] 旋鈕、[data-part="bezel"] 月份圈 */
  A.pocketWatch = function (d, o) {
    o = o || {}; var D = LG.D, p = D.ymParts(d.ym), n = D.daysIn(d.ym), cx = 150, cy = 204, i, h = '', max = 1;
    (d.days || []).forEach(function (v) { if (v > max) max = v; });
    h += '<svg class="lg-watch' + (o.cls ? ' ' + o.cls : '') + '" viewBox="0 0 300 350" ' + (o.w ? 'width="' + o.w + '" ' : '') + 'role="img" aria-label="懷錶：' + p.y + ' 年 ' + p.m + ' 月 ' + d.day + ' 日">';
    h += '<ellipse class="sh" cx="150" cy="340" rx="96" ry="5"/>';
    // 錶環與旋鈕
    h += '<path class="mt-silver" fill-rule="evenodd" d="M150 14a20 20 0 1 0 .01 0ZM150 21a13 13 0 1 1 -.01 0Z"/><path class="tx-brush" fill-rule="evenodd" d="M150 14a20 20 0 1 0 .01 0ZM150 21a13 13 0 1 1 -.01 0Z"/>';
    h += '<rect class="mt-silver-h" x="143" y="52" width="14" height="30" rx="2"/>';
    h += '<g data-part="crown" class="w-crown" tabindex="0" role="slider" aria-label="旋鈕：轉動切換日期" aria-valuetext="' + p.m + ' 月 ' + d.day + ' 日"><rect class="mt-silver-h" x="132" y="58" width="36" height="20" rx="5"/><rect class="tx-brush" x="132" y="58" width="36" height="20" rx="5"/><g class="w-knurl">';
    for (i = 0; i < 9; i++) h += '<path class="ln3" d="M' + (136 + i * 3.5) + ' 60v16"/>';
    h += '</g><rect x="110" y="30" width="80" height="66" fill="transparent"/></g>';
    // 錶殼
    h += '<circle class="mt-silver" cx="' + cx + '" cy="' + cy + '" r="128"/><circle class="tx-brush" cx="' + cx + '" cy="' + cy + '" r="128"/><circle class="tx-h1" cx="' + cx + '" cy="' + cy + '" r="128"/><circle class="ln2" cx="' + cx + '" cy="' + cy + '" r="123"/><circle class="ln3" cx="' + cx + '" cy="' + cy + '" r="120.5"/>';
    h += '<circle class="mt-porc-r" cx="' + cx + '" cy="' + cy + '" r="116"/><circle class="ln2" cx="' + cx + '" cy="' + cy + '" r="112"/>';
    // 月份圈（羅馬數字）
    h += '<g data-part="bezel" class="w-months">';
    for (i = 0; i < 12; i++) {
      var on = i + 1 === p.m, mp = pol(cx, cy, 101, i * 30);
      h += '<text class="t-brand w-m' + (on ? ' on' : '') + '" x="' + f(mp[0]) + '" y="' + f(mp[1] + 3.2) + '" text-anchor="middle" font-size="' + (on ? 11 : 8.4) + '" transform="rotate(' + (i * 30) + ' ' + f(mp[0]) + ' ' + f(mp[1]) + ')">' + A.roman(i + 1) + '</text>';
    }
    h += '</g><circle class="ln3" cx="' + cx + '" cy="' + cy + '" r="90"/>';
    // 日刻度：每天一道，長度＝當天支出
    h += '<g class="w-days">';
    for (i = 1; i <= n; i++) {
      var a = (i - 1) * 360 / n, v = (d.days && d.days[i - 1]) || 0, len = 2.4 + (v / max) * 12, p1 = pol(cx, cy, 88, a), p2 = pol(cx, cy, 88 - len, a), sel = i === d.day, fut = d.today && i > d.today;
      h += '<path class="' + (sel ? 'ln w-sel' : fut ? 'ln3' : 'ln') + '" style="stroke-width:' + (sel ? 1.8 : v ? 1 : .5) + '" d="M' + f(p1[0]) + ' ' + f(p1[1]) + 'L' + f(p2[0]) + ' ' + f(p2[1]) + '"/>';
      if (i === 1 || i % 5 === 0) { var lp = pol(cx, cy, 68, a); h += '<text class="t-mono t-dim" x="' + f(lp[0]) + '" y="' + f(lp[1] + 2) + '" text-anchor="middle" font-size="5.4">' + i + '</text>'; }
      if (d.today === i) { var tp = pol(cx, cy, 92.5, a); h += '<circle class="inkl" cx="' + f(tp[0]) + '" cy="' + f(tp[1]) + '" r="1.4"/>'; }
    }
    h += '</g><circle class="ln3 dash" cx="' + cx + '" cy="' + cy + '" r="60"/>';
    // 指針：長針指日、短針指月
    h += '<g class="w-hand-m" style="transform-origin:' + cx + 'px ' + cy + 'px;transform:rotate(' + f((p.m - 1) * 30) + 'deg)"><path class="mt-silver-v" d="M' + cx + ' ' + (cy + 10) + 'L' + (cx - 3.4) + ' ' + (cy - 20) + 'Q' + cx + ' ' + (cy - 30) + ' ' + cx + ' ' + (cy - 52) + 'Q' + cx + ' ' + (cy - 30) + ' ' + (cx + 3.4) + ' ' + (cy - 20) + 'Z"/></g>';
    h += '<g class="w-hand-d" style="transform-origin:' + cx + 'px ' + cy + 'px;transform:rotate(' + f((d.day - 1) * 360 / n) + 'deg)"><path class="ink w-needle" d="M' + (cx - 1.1) + ' ' + (cy + 16) + 'L' + (cx - .5) + ' ' + (cy - 82) + 'L' + cx + ' ' + (cy - 87) + 'L' + (cx + .5) + ' ' + (cy - 82) + 'L' + (cx + 1.1) + ' ' + (cy + 16) + 'Z"/><circle class="ln w-needle-o" cx="' + cx + '" cy="' + (cy - 70) + '" r="3"/></g>';
    h += '<circle class="mt-silver" cx="' + cx + '" cy="' + cy + '" r="5.5"/><circle class="inkl" cx="' + cx + '" cy="' + cy + '" r="1.4"/>';
    h += '<path class="hls" style="stroke-width:3;opacity:.5" d="M66 150C82 116 112 96 146 92"/>';
    return h + '</svg>';
  };

  /** 月末來信的信封 320×240。d：{ ym, to, read }；狀態 class：is-open（緞帶解開、封蓋掀起、信紙升起） */
  A.envelope = function (d, o) {
    o = o || {}; var D = LG.D, p = D.ymParts(d.ym), h = '';
    h += '<svg class="lg-envelope' + (d.open ? ' is-open' : '') + (o.cls ? ' ' + o.cls : '') + '" viewBox="0 0 320 240" ' + (o.w ? 'width="' + o.w + '" ' : '') + 'role="img" aria-label="' + p.y + ' 年 ' + p.m + ' 月的來信' + (d.draft ? '（還在寫）' : '') + '">';
    h += '<ellipse class="sh" cx="160" cy="230" rx="136" ry="5"/>';
    h += '<path class="mt-paper env-back" d="M22 56H298V218Q298 222 294 222H26Q22 222 22 218Z"/>';
    // 信紙
    h += '<g class="env-letter"><rect class="env-sheet" x="36" y="64" width="248" height="150" rx="1"/><rect class="tx-paper" x="36" y="64" width="248" height="150"/><text class="t-hand" x="52" y="96" font-size="24">Dear ' + A.MONTH_EN[p.m - 1].charAt(0) + A.MONTH_EN[p.m - 1].slice(1).toLowerCase() + ',</text><path class="ln3" d="M52 112h200M52 126h200M52 140h160"/></g>';
    // 信封正面（口袋）
    h += '<path class="mt-paper env-front" d="M22 222V56L160 152L298 56V218Q298 222 294 222H26Q22 222 22 218Z"/><path class="tx-paper" d="M22 222V56L160 152L298 56V222Z"/><path class="ln3" d="M22 222L124 128M298 222L196 128"/>';
    h += '<text class="t-mono t-dim" x="36" y="208" font-size="5.6">' + (d.draft ? 'IN WRITING · 還在寫' : 'MONTHLY REPORT') + '</text><text class="t-zh" x="284" y="208" text-anchor="end" font-size="9">給 ' + A.MONTH_ZH[p.m - 1] + '的你</text>';
    // 封蓋
    h += '<g class="env-flap"><path class="mt-paper" d="M22 56L160 152L298 56Z"/><path class="tx-paper" d="M22 56L160 152L298 56Z"/><path class="ln3" d="M34 58L160 144L286 58"/></g>';
    // 郵戳
    h += '<g class="env-post" transform="translate(252 92) rotate(12)" style="color:var(--ob-line)">' + A.stamp(A.MONTH_EN[p.m - 1], D.pad(p.m) + '.' + String(p.y).slice(2), '', { r: 17, rough: false }) + '<path class="ln3" d="M20 -8q5 -4 10 0t10 0M20 0q5 -4 10 0t10 0M20 8q5 -4 10 0t10 0"/></g>';
    // 緞帶
    h += '<g class="env-ribbon" data-part="ribbon"><g class="rb-h">' + A.ribbonBand(22, 176, 276, 15, false) + '</g><g class="rb-v">' + A.ribbonBand(86, 56, 15, 166, true) + '</g><g class="rb-bow" transform="translate(93.5 183.5)">' + A.bow(27, true) + '</g></g>';
    // 火漆
    h += '<g class="env-seal" transform="translate(160 150) scale(.82)">' + A.waxSeal(A.sealFlower(), p.m * 13 + 5) + '</g>';
    return h + '</svg>';
  };

  /** 消費標本室的標本檔案 160×200。d：{ cat, n（件數）, sum } */
  A.specimenFile = function (d, o) {
    o = o || {}; var D = LG.D, c = D.CATBY[d.cat] || D.CATBY.other, h = '';
    h += '<svg class="lg-specimen' + (o.cls ? ' ' + o.cls : '') + '" viewBox="0 0 160 200" ' + (o.w ? 'width="' + o.w + '" ' : '') + 'role="img" aria-label="標本檔案 N° ' + D.pad(c.no) + ' ' + c.zh + '，' + (d.n || 0) + ' 件">';
    h += '<path class="mt-paper sp-folder" d="M8 24H50L57 12H112L119 24H152V194H8Z"/><path class="tx-paper" d="M8 24H50L57 12H112L119 24H152V194H8Z"/><text class="t-mono" x="84.5" y="21.6" text-anchor="middle" font-size="6.2">N° ' + D.pad(c.no) + '</text>';
    h += '<rect class="sp-sheet" x="19" y="34" width="122" height="118"/><rect class="tx-paper" x="19" y="34" width="122" height="118"/>';
    h += '<g transform="translate(41 37) scale(.8)">' + A.flowerG(c.flower, { g: 1 }) + '</g>';
    h += '<g class="sp-vellum">' + A.vellum(88, 34, 53, 118, '', 16) + '</g>';
    h += '<rect class="sp-tape" x="66" y="118" width="26" height="7" transform="rotate(-8 79 121)"/><rect class="sp-tape" x="70" y="84" width="20" height="6" transform="rotate(10 80 87)"/>';
    h += '<path class="ink" style="opacity:.75" d="M19 34h10l-10 10zM141 34h-10l10 10zM19 152h10l-10 -10zM141 152h-10l10 -10z"/>';
    h += '<circle class="ln2" cx="13.5" cy="60" r="2"/><circle class="ln2" cx="13.5" cy="128" r="2"/>' + A.thread('M13.5 60C10 82 17 106 13.5 128') + A.thread('M13.5 128q-4 6 -1.5 12M13.5 128q3.5 5 5 11');
    h += '<path class="ln2" d="M19 160h122"/><text class="t-zh" x="19" y="175" font-size="12">' + esc(c.zh) + '</text><text class="t-mono t-dim" x="19" y="186" font-size="5.4">' + esc(c.en) + '</text>';
    h += '<text class="t-num" x="141" y="175" text-anchor="end" font-size="11">' + (d.n || 0) + '</text><text class="t-mono t-dim" x="141" y="186" text-anchor="end" font-size="5.4">' + (d.n ? 'PIECES · 件' : 'EMPTY · 空') + '</text>';
    return h + '</svg>';
  };

  /** 帳簿（預算）170×130：陶瓷封面、銀角、緞帶書籤。d：{ pct } 書籤的長度跟著預算用掉的比例 */
  A.ledgerBook = function (d, o) {
    o = o || {}; d = d || {}; var pct = clamp(d.pct || 0), h = '';
    h += '<svg class="lg-book' + (o.cls ? ' ' + o.cls : '') + '" viewBox="0 0 170 130" ' + (o.w ? 'width="' + o.w + '" ' : '') + 'role="img" aria-label="帳簿：預算已用 ' + Math.round((d.pct || 0) * 100) + '%">';
    h += '<ellipse class="sh" cx="86" cy="122" rx="70" ry="4"/>';
    h += '<path class="mt-paper" d="M22 26H150V112H22Z"/><path class="ln3" d="M24 106h124M24 109h124M24 103h124"/>';
    h += '<path class="mt-ribbon-v" d="M112 100V' + f(104 + pct * 18) + 'l-4 -4l-4 4V100Z"/>';
    h += '<path class="mt-porc" d="M18 14Q18 10 22 10H146Q152 10 152 16V98Q152 102 148 102H22Q18 102 18 98Z"/><path class="tx-h1" d="M18 60V98Q18 102 22 102H148Q152 102 152 98V60Z"/><path class="ln2" d="M30 10V102"/><path class="ln3" d="M26 10V102"/>';
    h += '<path class="mt-silver" d="M152 10V30L132 10ZM152 102V82L132 102ZM18 102V86L34 102Z"/>';
    h += '<ellipse class="mt-porc-deep" cx="92" cy="54" rx="38" ry="24"/><ellipse class="ln2" cx="92" cy="54" rx="38" ry="24"/><ellipse class="ln3" cx="92" cy="54" rx="34.5" ry="20.5"/>';
    h += '<text class="t-brand" x="92" y="52" text-anchor="middle" font-size="9.5">BUDGET</text><text class="t-num" x="92" y="66" text-anchor="middle" font-size="11">' + (d.set === false ? '—' : Math.round((d.pct || 0) * 100) + '%') + '</text>';
    return h + '</svg>';
  };

  // =====================================================================
  //  資產構成
  // =====================================================================
  /** 生活標本的資產圖騰 320×320。
   *  d：{ ym, income, expense, saving, budget:{set,pct,pace,left}, days:[每天支出], today, flower, g, cats:[{zh,pct}] }
   *  構成跟著資料變：三角形三個頂點的遠近＝收入／支出／儲蓄；外圈每天一道刻度（長度＝當天支出）；
   *  預算軌道的弧長＝預算用掉的比例，軌道上的十字是「今天該走到哪」；兩條橢圓軌道上的小行星＝最吃預算的兩個分類。 */
  A.totem = function (d, o) {
    o = o || {}; var D = LG.D, cx = 160, cy = 160, h = '', i, n = (d.days || []).length || 30, max = 1, p = D.ymParts(d.ym);
    (d.days || []).forEach(function (v) { if (v > max) max = v; });
    var mx = Math.max(d.income || 0, d.expense || 0, d.saving || 0, 1);
    var V = [pol(cx, cy, 58 + 50 * Math.sqrt((d.income || 0) / mx), 22), pol(cx, cy, 58 + 50 * Math.sqrt((d.expense || 0) / mx), 138), pol(cx, cy, 58 + 44 * Math.sqrt((d.saving || 0) / mx), 258)];
    h += '<svg class="lg-totem' + (o.cls ? ' ' + o.cls : '') + '" viewBox="0 0 320 320" ' + (o.w ? 'width="' + o.w + '" ' : '') + 'role="img" aria-label="資產圖騰：' + p.m + ' 月收入 ' + esc(D.fmt(d.income)) + '、支出 ' + esc(D.fmt(d.expense)) + (d.budget && d.budget.set ? '，預算已用 ' + Math.round(d.budget.pct * 100) + '%' : '') + '">';
    // 同心圓與橢圓軌道
    h += '<g class="tt-geo"><circle class="ln3 dr" pathLength="1" style="--i:2" cx="' + cx + '" cy="' + cy + '" r="126"/><circle class="ln3 dash" cx="' + cx + '" cy="' + cy + '" r="92"/><circle class="ln3 dr" pathLength="1" style="--i:6" cx="' + cx + '" cy="' + cy + '" r="56"/>';
    h += '<ellipse class="ln3 dr" pathLength="1" style="--i:8" cx="' + cx + '" cy="' + cy + '" rx="116" ry="44" transform="rotate(-24 ' + cx + ' ' + cy + ')"/><ellipse class="ln3 dr" pathLength="1" style="--i:10" cx="' + cx + '" cy="' + cy + '" rx="108" ry="36" transform="rotate(31 ' + cx + ' ' + cy + ')"/>';
    h += '<path class="ln3" d="M' + cx + ' 8V34M' + cx + ' 286V312M8 ' + cy + 'H34M286 ' + cy + 'H312"/></g>';
    // 外圈日刻度
    h += '<g class="tt-days">';
    for (i = 1; i <= n; i++) {
      var a = (i - 1) * 360 / n, v = d.days[i - 1] || 0, fut = d.today && i > d.today, len = fut ? 1.6 : 3 + (v / max) * 13, p1 = pol(cx, cy, 138, a), p2 = pol(cx, cy, 138 + len, a);
      h += '<path class="' + (fut ? 'ln3' : 'ln') + ' dr" pathLength="1" style="--i:' + (12 + i) + ';stroke-width:' + (fut ? .5 : v ? 1 : .6) + '" d="M' + f(p1[0]) + ' ' + f(p1[1]) + 'L' + f(p2[0]) + ' ' + f(p2[1]) + '"/>';
      if (d.today === i) { var tp = pol(cx, cy, 133.5, a); h += '<path class="inkl tt-today" d="M' + f(tp[0]) + ' ' + f(tp[1]) + 'l-2.4 -4.4h4.8z" transform="rotate(' + f(a + 180) + ' ' + f(tp[0]) + ' ' + f(tp[1]) + ')"/>'; }
    }
    h += '</g>';
    // 預算軌道
    var b = d.budget || {};
    if (b.set) {
      var pc = clamp(b.pct, 0, 1), end = pol(cx, cy, 126, pc * 360), pace = pol(cx, cy, 126, clamp(b.pace) * 360);
      h += '<path class="ln tt-budget dr" pathLength="1" style="--i:20;stroke-width:2.2" d="' + arcD(cx, cy, 126, 0, Math.max(.5, pc * 360)) + '"/>';
      if (b.pct > 1) h += '<path class="tt-over dr" pathLength="1" style="--i:30" d="' + arcD(cx, cy, 131, 0, Math.min(360, (b.pct - 1) * 360)) + '"/>';
      h += '<circle class="tt-node" cx="' + f(end[0]) + '" cy="' + f(end[1]) + '" r="3.4"/>';
      h += A.cross(pace[0], pace[1], 5, 'ln tt-pace');
    }
    // 分類小行星：沿著橢圓軌道較平的那一段走（用得越多走得越遠），不會跑到外圈的環形文字上
    (d.cats || []).slice(0, 2).forEach(function (c, k) {
      var rot = k ? 31 : -24, rx = k ? 108 : 116, ry = k ? 36 : 44, a = ((k ? 218 : 38) + clamp(c.pct, 0, 1.2) / 1.2 * 104) * RAD, r = rot * RAD;
      var ex = Math.cos(a) * rx, ey = Math.sin(a) * ry, x = cx + ex * Math.cos(r) - ey * Math.sin(r), y = cy + ex * Math.sin(r) + ey * Math.cos(r), far = Math.hypot(x - cx, y - cy) > 62, right = (x > cx) !== far;
      h += '<circle class="tt-planet' + (c.pct > 1 ? ' over' : '') + '" cx="' + f(x) + '" cy="' + f(y) + '" r="' + (k ? 2.6 : 3.2) + '"/><text class="t-mono tt-lab" x="' + f(x + (right ? 6 : -6)) + '" y="' + f(y + (k ? -5 : 9)) + '" text-anchor="' + (right ? 'start' : 'end') + '" font-size="7.6">' + esc(c.zh) + ' ' + Math.round(c.pct * 100) + '%</text>';
    });
    // 不規則三角形與座標點
    h += '<path class="ln tt-tri dr" pathLength="1" style="--i:0;stroke-width:1" d="M' + f(V[0][0]) + ' ' + f(V[0][1]) + 'L' + f(V[1][0]) + ' ' + f(V[1][1]) + 'L' + f(V[2][0]) + ' ' + f(V[2][1]) + 'Z"/>';
    h += '<path class="ln3 dr" pathLength="1" style="--i:4" d="M' + f(V[0][0]) + ' ' + f(V[0][1]) + 'L' + cx + ' ' + cy + 'L' + f(V[1][0]) + ' ' + f(V[1][1]) + 'M' + cx + ' ' + cy + 'L' + f(V[2][0]) + ' ' + f(V[2][1]) + '"/>';
    [['IN', d.income, 0], ['OUT', d.expense, 1], ['SAVE', d.saving, 2]].forEach(function (L) {
      var v = V[L[2]], right = v[0] >= cx;
      h += A.reg(v[0], v[1], 4.6) + '<text class="t-mono tt-lab" x="' + f(v[0] + (right ? 8 : -8)) + '" y="' + f(v[1] + (L[2] === 0 ? -7 : 11)) + '" text-anchor="' + (right ? 'start' : 'end') + '" font-size="7.6">' + L[0] + ' ' + D.num(L[1]) + '</text>';
    });
    // 中央的花
    h += '<g class="tt-flower" transform="translate(' + (cx - 62) + ' ' + (cy - 86) + ') scale(1.24)">' + A.flowerG(d.flower || 'anemone', { g: d.g == null ? 1 : d.g }).replace(/--i:(\d+)/g, function (m, k) { return '--i:' + (40 + (+k)); }) + '</g>';
    // 環形文字
    if (b.set) h += A.arcText(cx, cy, 113, 42, 152, 'BUDGET ' + Math.round(b.pct * 100) + '%  ·  ' + (b.left >= 0 ? '餘 ' : '超出 ') + D.fmt(Math.abs(b.left)), 't-mono tt-arc tt-halo', { size: 7.4, ls: '1.2' });
    h += A.arcText(cx, cy, 119, 262, 178, A.MONTH_EN[p.m - 1] + '  ' + A.roman(p.y), 't-mono tt-arc tt-halo', { size: 7, ls: '2.4', flip: true });
    return h + '</svg>';
  };

  /** 星序金庫的環形儀器 360×360。
   *  d：{ budget:{set,pct,pace}, cats:[{zh,pct}], nodes:[{id,zh,en,val}×4], rot }；外圈 120 道刻度亮起的數量＝預算用掉的比例。
   *  [data-part="rotor"] 可旋轉的節點環（--rot 角度），[data-node] 四個水晶節點 */
  A.instrument = function (d, o) {
    o = o || {}; var cx = 180, cy = 180, h = '', i, b = d.budget || {}, N = 120, lit = b.set ? Math.round(clamp(b.pct) * N) : 0, over = b.set && b.pct > 1 ? Math.round(clamp(b.pct - 1) * N) : 0;
    h += '<svg class="lg-instrument' + (o.cls ? ' ' + o.cls : '') + '" viewBox="0 0 360 360" ' + (o.w ? 'width="' + o.w + '" ' : '') + 'role="img" aria-label="環形儀器' + (b.set ? '：預算已用 ' + Math.round(b.pct * 100) + '%' : '') + '">';
    // 銀色錶圈：拉絲漸層的圓環、內外倒角線、刻度字刻在圈上
    var bz = 'M' + (cx - 178) + ' ' + cy + 'a174 174 0 1 0 348 0a174 174 0 1 0 -348 0ZM' + (cx - 165) + ' ' + cy + 'a165 165 0 1 1 330 0a165 165 0 1 1 -330 0Z';
    h += '<path class="in-bezel mt-silver" fill-rule="evenodd" d="' + bz + '"/><path class="tx-brush" fill-rule="evenodd" d="' + bz + '" style="opacity:.8"/><circle class="in-bevel" cx="' + cx + '" cy="' + cy + '" r="172.4"/><circle class="in-bevel" cx="' + cx + '" cy="' + cy + '" r="166.6"/>';
    for (i = 0; i < 4; i++) { var bp = pol(cx, cy, 169.6, i * 90); h += '<text class="t-mono in-pc-b" x="' + f(bp[0]) + '" y="' + f(bp[1] + 2) + '" text-anchor="middle" font-size="5.8">' + (i * 25) + '</text>'; }
    // 外圈刻度：直接對應預算使用比例
    h += '<g class="in-ticks">';
    for (i = 0; i < N; i++) {
      var a = i * 360 / N, on = i < lit, ov = i < over, major = i % 10 === 0, p1 = pol(cx, cy, 162, a), p2 = pol(cx, cy, 162 - (major ? 12 : on ? 9 : 6), a);
      h += '<path class="in-tk' + (on ? ' on' : '') + (ov ? ' over' : '') + '" style="--i:' + i + '" d="M' + f(p1[0]) + ' ' + f(p1[1]) + 'L' + f(p2[0]) + ' ' + f(p2[1]) + '"/>';
    }
    if (b.set) { var pp = pol(cx, cy, 165, clamp(b.pace) * 360); h += '<path class="in-pace" d="M' + f(pp[0]) + ' ' + f(pp[1]) + 'l-3 -6h6z" transform="rotate(' + f(clamp(b.pace) * 360 + 180) + ' ' + f(pp[0]) + ' ' + f(pp[1]) + ')"/>'; }
    h += '</g>';
    // 分類預算的內弧
    (d.cats || []).slice(0, 3).forEach(function (c, k) {
      var r = 104 - k * 9;
      h += '<circle class="ln3" cx="' + cx + '" cy="' + cy + '" r="' + r + '"/><path class="in-arc' + (c.pct > 1 ? ' over' : '') + '" style="--i:' + k + '" pathLength="1" d="' + arcD(cx, cy, r, 0, Math.max(1, clamp(c.pct) * 360)) + '"/>';
    });
    h += '<ellipse class="ln3" cx="' + cx + '" cy="' + cy + '" rx="132" ry="50" transform="rotate(-20 ' + cx + ' ' + cy + ')"/><ellipse class="ln3" cx="' + cx + '" cy="' + cy + '" rx="132" ry="50" transform="rotate(42 ' + cx + ' ' + cy + ')"/>';
    // 轉子：節點環
    h += '<g data-part="rotor" class="in-rotor" style="transform-origin:' + cx + 'px ' + cy + 'px"><circle class="ln2" cx="' + cx + '" cy="' + cy + '" r="126"/><circle class="ln3 dash" cx="' + cx + '" cy="' + cy + '" r="121"/>';
    for (i = 0; i < 24; i++) { var q1 = pol(cx, cy, 126, i * 15), q2 = pol(cx, cy, i % 6 ? 129 : 132, i * 15); h += '<path class="ln3" d="M' + f(q1[0]) + ' ' + f(q1[1]) + 'L' + f(q2[0]) + ' ' + f(q2[1]) + '"/>'; }
    (d.nodes || []).forEach(function (nd, k) {
      var np = pol(cx, cy, 126, k * 90);
      h += '<g class="in-node" data-node="' + nd.id + '" tabindex="0" role="button" aria-label="' + esc(nd.zh + ' ' + (nd.val || '')) + '" transform="translate(' + f(np[0]) + ' ' + f(np[1]) + ')"><g class="in-node-up"><circle class="in-halo" r="25"/><circle class="mt-silver in-seat" r="21.5"/><circle class="in-ring" r="17.4"/>' + [0, 60, 120, 180, 240, 300].map(function (ca) { return '<path class="in-claw" d="M' + f(Math.cos(ca * RAD) * 17) + ' ' + f(Math.sin(ca * RAD) * 17) + 'L' + f(Math.cos((ca + 7) * RAD) * 23.4) + ' ' + f(Math.sin((ca + 7) * RAD) * 23.4) + '"/>'; }).join('') + '<g transform="scale(.3)">' + A.crystalG(['hex', 'brilliant', 'emerald', 'octa'][k], 20 + k * 37, 14, ['ewallet', 'bank', 'card', 'invest'][k], 'astral') + '</g><text class="t-zh in-nlab" y="33" text-anchor="middle" font-size="9.5">' + esc(nd.zh) + '</text><text class="t-mono in-nen" y="-25" text-anchor="middle" font-size="5">' + esc(nd.en || '') + '</text><circle r="27" fill="transparent"/></g></g>';
    });
    h += '</g>';
    // 中央核心
    h += '<g class="in-core"><circle class="mt-silver in-seat" cx="' + cx + '" cy="' + cy + '" r="68"/><circle class="in-core-bg" cx="' + cx + '" cy="' + cy + '" r="62"/>';
    // 切割晶體核心：八個三角刻面，各自一個方向的明暗
    for (i = 0; i < 8; i++) { var f1 = pol(cx, cy, 59, i * 45 - 22.5), f2 = pol(cx, cy, 59, i * 45 + 22.5), fm = pol(cx, cy, 30, i * 45); h += '<path class="in-facet f' + (i % 4) + '" d="M' + cx + ' ' + cy + 'L' + f(f1[0]) + ' ' + f(f1[1]) + 'L' + f(f2[0]) + ' ' + f(f2[1]) + 'Z"/><path class="in-facet2 f' + ((i + 1) % 4) + '" d="M' + f(fm[0]) + ' ' + f(fm[1]) + 'L' + f(f1[0]) + ' ' + f(f1[1]) + 'L' + f(f2[0]) + ' ' + f(f2[1]) + 'Z"/>'; }
    h += '<circle class="ln2" cx="' + cx + '" cy="' + cy + '" r="62"/><circle class="ln3" cx="' + cx + '" cy="' + cy + '" r="59"/><path class="hls" style="stroke-width:2.2;opacity:.55" d="M' + f(pol(cx, cy, 55, -62)[0]) + ' ' + f(pol(cx, cy, 55, -62)[1]) + 'A55 55 0 0 1 ' + f(pol(cx, cy, 55, -20)[0]) + ' ' + f(pol(cx, cy, 55, -20)[1]) + '"/>';
    var oct = ''; for (i = 0; i < 8; i++) { var op = pol(cx, cy, 59, i * 45 + 22.5); oct += (i ? 'L' : 'M') + f(op[0]) + ' ' + f(op[1]); }
    h += '<path class="ln3" d="' + oct + 'Z"/>';
    for (i = 0; i < 8; i++) { var s1 = pol(cx, cy, 59, i * 45 + 22.5), s2 = pol(cx, cy, 64, i * 45 + 22.5); h += '<path class="ln3" d="M' + f(s1[0]) + ' ' + f(s1[1]) + 'L' + f(s2[0]) + ' ' + f(s2[1]) + '"/>'; }
    h += '</g>';
    return h + '</svg>';
  };

  /** 雪青物語的浮雕框（橢圓銀框＋珍珠＋緞帶）260×190，中間留給資產數字 */
  A.cameo = function (o) {
    o = o || {}; var h = '', i;
    h += '<svg class="lg-cameo' + (o.cls ? ' ' + o.cls : '') + '" viewBox="0 0 260 190" ' + (o.w ? 'width="' + o.w + '" ' : '') + 'aria-hidden="true">';
    h += '<ellipse class="sh" cx="130" cy="178" rx="96" ry="5"/>';
    h += '<ellipse class="mt-silver" cx="130" cy="96" rx="118" ry="76"/><ellipse class="tx-brush" cx="130" cy="96" rx="118" ry="76"/><ellipse class="ln2" cx="130" cy="96" rx="113" ry="71"/>';
    for (i = 0; i < 44; i++) { var a = i * 360 / 44 * RAD, x = 130 + Math.cos(a) * 109.5, y = 96 + Math.sin(a) * 67.5; h += '<circle class="mt-pearl" cx="' + f(x) + '" cy="' + f(y) + '" r="2.3"/>'; }
    h += '<ellipse class="mt-porc-r" cx="130" cy="96" rx="104" ry="62"/><ellipse class="ln3" cx="130" cy="96" rx="99" ry="57"/>';
    h += '<path class="hls" style="stroke-width:2.6;opacity:.6" d="M40 70C56 44 90 30 126 28"/>';
    h += '<g transform="translate(130 20)">' + A.bow(20, false) + '</g>';
    return h + '</svg>';
  };

  // =====================================================================
  //  紙質：描圖紙／硫酸紙；布料：銀線；透明材質：虹彩薄膜；印章：燙銀品牌標記；框角
  // =====================================================================
  /** 一張半透明的襯紙（右下角捲起）。kind：'tracing' 描圖紙（透）｜預設是硫酸紙（霧） */
  A.vellum = function (x, y, w, h, kind, curl) {
    var c = curl == null ? Math.min(w, h) * .22 : curl, x2 = x + w, y2 = y + h;
    var d = 'M' + f(x) + ' ' + f(y) + 'H' + f(x2) + 'V' + f(y2 - c) + 'L' + f(x2 - c) + ' ' + f(y2) + 'H' + f(x) + 'Z';
    return '<path class="mt-vellum' + (kind === 'tracing' ? ' tracing' : '') + '" d="' + d + '"/><path class="tx-paper" style="opacity:.45" d="' + d + '"/>' +
      '<path class="mt-vellum-curl" d="M' + f(x2) + ' ' + f(y2 - c) + 'Q' + f(x2 - c * .16) + ' ' + f(y2 - c * .16) + ' ' + f(x2 - c) + ' ' + f(y2) + 'Q' + f(x2 - c * .92) + ' ' + f(y2 - c * .62) + ' ' + f(x2) + ' ' + f(y2 - c) + 'Z"/>';
  };
  /** 銀線：沿著路徑一針一針的縫線（底下一道陰影、上面一段一段的亮面） */
  A.thread = function (d) { return '<path class="th-under" d="' + d + '"/><path class="th-silver" d="' + d + '"/>'; };
  /** 虹彩薄膜：貼在玻璃上的一片會變色的薄膜 */
  A.iridFilm = function (d) { return '<path class="mt-irid" d="' + d + '"/>'; };
  /** 燙銀品牌標記：同一個標記，用銀箔壓出來（浮雕濾鏡） */
  A.foilMark = function (size, flower) { return A.mark(size, flower).replace('class="lg-brandmark"', 'class="lg-brandmark foil"'); };
  /** 壓印（不上墨的鋼印）：只留下凹凸的邊 */
  A.blindMark = function (size, flower) { return A.mark(size, flower).replace('class="lg-brandmark"', 'class="lg-brandmark blind"'); };
  /** 容器四角的框角（HTML 用）。kind：'crop' 裁切標記｜'orn' 雕花卷草｜'L' 直角 */
  A.cornerSet = function (kind, size) {
    var s = size || (kind === 'orn' ? 30 : 14), g;
    if (kind === 'orn') g = '<g class="ln" style="stroke-width:.8"><path d="M1 26C1 12 12 1 26 1"/><path d="M5 26C5 17 9 11 15 8C12 13 14 18 19 16C16 14 17 10 21 10C25 10 26 15 22 17"/><path d="M26 5C17 5 11 9 8 15"/><circle cx="6.5" cy="6.5" r="1.6"/><path d="M2 14c3-1 5-3 6-6M14 2c-1 3-3 5-6 6"/></g>';
    else if (kind === 'crop') g = '<path class="ln" style="stroke-width:.7" d="M9 0V6M0 9H6"/><circle class="ln3" cx="9" cy="9" r="2.4"/><path class="ln3" d="M9 5.4V12.6M5.4 9H12.6"/>';
    else g = '<path class="ln" d="M1 13V1H13"/>';
    var vb = kind === 'orn' ? '0 0 28 28' : '0 0 14 14';
    return ['tl', 'tr', 'bl', 'br'].map(function (c) { return '<svg class="lg-cnr ' + kind + ' ' + c + '" viewBox="' + vb + '" width="' + s + '" height="' + s + '" aria-hidden="true">' + g + '</svg>'; }).join('');
  };

  // =====================================================================
  //  動態粒子
  // =====================================================================
  /** 細碎銀屑：n 顆小亮片（HTML），由 CSS 緩慢飄動 */
  A.dust = function (n, seed) {
    var r = rng(seed || 5), h = '', i;
    for (i = 0; i < n; i++) h += '<i style="left:' + f(r() * 100) + '%;top:' + f(r() * 100) + '%;--s:' + f(1 + r() * 2.2) + 'px;--d:' + f(5 + r() * 9) + 's;--k:' + f(-r() * 9) + 's;--o:' + f(.25 + r() * .6) + '"></i>';
    return '<div class="lg-dust" aria-hidden="true">' + h + '</div>';
  };

  /** 玻璃折射光：n 顆四芒星，輪流閃一下（HTML，位置用百分比） */
  A.glints = function (n, seed) {
    var r = rng(seed || 3), h = '', i;
    for (i = 0; i < n; i++) h += '<i style="left:' + f(8 + r() * 84) + '%;top:' + f(8 + r() * 84) + '%;--s:' + f(7 + r() * 9) + 'px;--d:' + f(2.6 + r() * 3) + 's;--k:' + f(-r() * 5) + 's"></i>';
    return '<div class="lg-glints" aria-hidden="true">' + h + '</div>';
  };
  /** 墨水擴散：一滴墨在紙上暈開（切換主題用的是同一個濾鏡） */
  A.inkBloom = function (size) {
    return '<svg class="lg-inkbloom" viewBox="-50 -50 100 100" width="' + (size || 90) + '" height="' + (size || 90) + '" aria-hidden="true"><g filter="url(#lg-f-inkedge)"><circle class="ib-3" r="34"/><circle class="ib-2" r="24"/><circle class="ib-1" r="13"/><circle class="ib-s" cx="30" cy="-22" r="3"/><circle class="ib-s" cx="-33" cy="18" r="2"/><circle class="ib-s" cx="14" cy="36" r="1.6"/></g></svg>';
  };
})();

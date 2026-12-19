/* 傳話遊戲・手繪圖示（os/dp-art.js）
 * 一般 <script>，要先載入 dp-shapes.js。window.DPArt。
 *
 * 所有圖示都用和 AI 作畫同一套「圖形稿 → 手繪筆畫」（dp-shapes.js）畫出來，再轉成 SVG：
 * 線條有一點抖、轉角稍微畫過頭，和畫冊裡的畫是同一種手感。墨色用 currentColor，深色模式會跟著變亮。
 *
 *   DPArt.icon(name, { size, cls, title })  → '<svg …>'（模式、大廳卡片、空狀態、印章用的圖）
 *   DPArt.svgOf(shapes, { style, seed, box }) → 任意圖形稿畫成 SVG
 *   DPArt.NAMES                               → 有哪些圖示
 */
(function (root) {
  'use strict';
  var S = root.DPShapes;
  var INK = '#2B2B33';
  var C = { pink: '#E9A8B5', rose: '#E8536B', sage: '#8FA98B', leaf: '#6BBF59', butter: '#F3D58A', sun: '#F6D04D', sky: '#9CC6E8', blue: '#4D8FE0', lilac: '#C3B1E1', grape: '#8A6BD6', acc: '#D9826B', orange: '#F4A23C', cream: '#FFF8EA', brown: '#B98A62', teal: '#7FC8C0', white: '#FFFFFF', gray: '#B9B0A4' };

  function r2(v) { return Math.round(v * 100) / 100; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function col(c) { return !c || String(c).toUpperCase() === INK ? 'currentColor' : c; }
  // 筆畫的點連成平滑的路徑（中點二次曲線）
  function pathOf(P) {
    if (!P.length) return '';
    if (P.length === 1) return 'M' + r2(P[0][0]) + ' ' + r2(P[0][1]) + 'h0.01';
    var d = 'M' + r2(P[0][0]) + ' ' + r2(P[0][1]);
    for (var i = 1; i < P.length - 1; i++) { var mx = (P[i][0] + P[i + 1][0]) / 2, my = (P[i][1] + P[i + 1][1]) / 2; d += 'Q' + r2(P[i][0]) + ' ' + r2(P[i][1]) + ' ' + r2(mx) + ' ' + r2(my); }
    var L = P[P.length - 1]; return d + 'L' + r2(L[0]) + ' ' + r2(L[1]);
  }
  /** 畫作 JSON（0～1 座標）→ SVG 內容（100×75 的座標） */
  function bodyOf(draw) {
    var out = [];
    (draw.ops || []).forEach(function (o) {
      var a = o.a == null ? 1 : o.a, op = a < 1 ? ' opacity="' + r2(a) + '"' : '';
      if (o.t === 's') {
        var P = o.pts.map(function (p) { return [p[0] * 100, p[1] * 75]; });
        var w = Math.max(0.35, (o.s || 6) / 10);
        out.push('<path d="' + pathOf(P) + '" fill="none" stroke="' + col(o.c) + '" stroke-width="' + r2(w) + '" stroke-linecap="round" stroke-linejoin="round"' + op + '/>');
      } else if (o.t === 'sh') {
        var f = o.fill ? col(o.c) : 'none', st = o.fill ? '' : ' stroke="' + col(o.c) + '" stroke-width="' + r2(Math.max(0.35, (o.s || 6) / 10)) + '"';
        if (o.k === 'poly') out.push('<polygon points="' + (o.pts || []).map(function (p) { return r2(p[0] * 100) + ',' + r2(p[1] * 75); }).join(' ') + '" fill="' + f + '"' + st + op + '/>');
        else if (o.k === 'rect') out.push('<rect x="' + r2(Math.min(o.x0, o.x1) * 100) + '" y="' + r2(Math.min(o.y0, o.y1) * 75) + '" width="' + r2(Math.abs(o.x1 - o.x0) * 100) + '" height="' + r2(Math.abs(o.y1 - o.y0) * 75) + '" rx="0.6" fill="' + f + '"' + st + op + '/>');
        else if (o.k === 'ellipse') out.push('<ellipse cx="' + r2((o.x0 + o.x1) * 50) + '" cy="' + r2((o.y0 + o.y1) * 37.5) + '" rx="' + r2(Math.abs(o.x1 - o.x0) * 50) + '" ry="' + r2(Math.abs(o.y1 - o.y0) * 37.5) + '" fill="' + f + '"' + st + op + '/>');
        else if (o.k === 'line') out.push('<line x1="' + r2(o.x0 * 100) + '" y1="' + r2(o.y0 * 75) + '" x2="' + r2(o.x1 * 100) + '" y2="' + r2(o.y1 * 75) + '" stroke="' + col(o.c) + '" stroke-width="' + r2(Math.max(0.35, (o.s || 6) / 10)) + '" stroke-linecap="round"' + op + '/>');
      }
    });
    return out.join('');
  }
  var CACHE = {};
  /** 圖形稿 → '<svg>'。box：[x, y, w, h] 的 viewBox（預設正中間的正方形） */
  function svgOf(shapes, o) {
    o = o || {};
    var box = o.box || [12.5, 0, 75, 75];
    var body = '';
    if (S) { try { body = bodyOf(S.toDraw(shapes, Object.assign({}, S.STYLES[o.style || 'neat'], { seed: o.seed || 7 }, o.tune || {}))); } catch (e) { body = ''; } }
    var size = o.size ? ' width="' + o.size + '" height="' + o.size + '"' : '';
    return '<svg class="' + esc(o.cls || 'dp-art') + '" viewBox="' + box.join(' ') + '"' + size + ' role="img" aria-hidden="' + (o.title ? 'false' : 'true') + '"' + (o.title ? ' aria-label="' + esc(o.title) + '"' : '') + ' xmlns="http://www.w3.org/2000/svg">' + body + (o.extra || '') + '</svg>';
  }

  // ───────── 圖示（畫布 100×75，正方形的圖畫在 x 12.5～87.5） ─────────
  function star(cx, cy, R, r, n) { var P = []; n = n || 5; for (var i = 0; i < n * 2; i++) { var a = -Math.PI / 2 + i * Math.PI / n, d = i % 2 ? r : R; P.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d]); } return P; }
  function ring(cx, cy, r, n, a0) { var P = []; for (var i = 0; i < n; i++) { var a = (a0 || 0) + i * Math.PI * 2 / n; P.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return P; }
  var LW = 1.5;
  var DEF = {
    // 經典傳話：對話框＋鉛筆
    classic: function () { return [
      { t: 'poly', pts: [[22, 14], [64, 14], [64, 42], [40, 42], [30, 52], [31, 42], [22, 42]], fill: C.cream, lw: LW },
      { t: 'dot', cx: 33, cy: 28, r: 2.2 }, { t: 'dot', cx: 43, cy: 28, r: 2.2 }, { t: 'dot', cx: 53, cy: 28, r: 2.2 },
      { t: 'poly', pts: [[56, 66], [76, 38], [83, 43], [63, 71]], fill: C.butter, lw: LW }, { t: 'poly', pts: [[56, 66], [63, 71], [54, 73]], fill: C.acc, lw: LW }]; },
    // 極速傳話：閃電＋碼錶
    rush: function () { return [
      { t: 'circle', cx: 46, cy: 42, r: 22, fill: C.cream, lw: LW }, { t: 'rect', x0: 42, y0: 12, x1: 50, y1: 17, fill: C.acc, lw: LW },
      { t: 'line', pts: [[46, 42], [46, 28]], lw: LW }, { t: 'line', pts: [[46, 42], [56, 47]], lw: LW },
      { t: 'poly', pts: [[70, 14], [60, 36], [68, 36], [62, 56], [80, 30], [71, 30], [77, 14]], fill: C.sun, lw: LW }]; },
    // 依樣畫葫蘆：眼睛看一下 → 再畫一張
    copy: function () { return [
      { t: 'rect', x0: 18, y0: 14, x1: 48, y1: 44, fill: C.cream, lw: LW }, { t: 'circle', cx: 33, cy: 29, r: 8, fill: C.pink, lw: LW },
      { t: 'rect', x0: 52, y0: 32, x1: 82, y1: 62, fill: C.cream, lw: LW }, { t: 'circle', cx: 66, cy: 47, r: 7.5, fill: C.pink, lw: LW, stroke: '#8A7F74' },
      { t: 'line', pts: [[40, 54], [48, 60], [44, 64]], lw: LW }, { t: 'line', pts: [[30, 50], [36, 58], [48, 60]], smooth: true, lw: LW }]; },
    // 無限接龍：∞
    endless: function () { return [
      { t: 'line', pts: [[50, 37], [40, 26], [28, 24], [20, 34], [24, 46], [36, 48], [50, 37], [64, 26], [76, 28], [80, 40], [72, 50], [60, 48], [50, 37]], smooth: true, lw: 3, stroke: C.acc },
      { t: 'dot', cx: 28, cy: 58, r: 2 }, { t: 'dot', cx: 50, cy: 62, r: 2 }, { t: 'dot', cx: 72, cy: 58, r: 2 }]; },
    // 動畫接龍：翻頁的小書＋彈跳的球
    anim: function () { return [
      { t: 'rect', x0: 26, y0: 18, x1: 62, y1: 60, fill: C.cream, lw: LW }, { t: 'rect', x0: 32, y0: 14, x1: 68, y1: 56, fill: C.cream, lw: LW }, { t: 'rect', x0: 38, y0: 10, x1: 74, y1: 52, fill: C.cream, lw: LW },
      { t: 'circle', cx: 56, cy: 24, r: 6, fill: C.rose, lw: LW }, { t: 'arc', cx: 56, cy: 40, r: 10, a0: 200, a1: 340, lw: 1, stroke: '#8A7F74' },
      { t: 'line', pts: [[44, 44], [68, 44]], lw: LW }]; },
    // 故事接龍：打開的書
    story: function () { return [
      { t: 'poly', pts: [[50, 22], [26, 16], [18, 20], [18, 58], [26, 54], [50, 60]], fill: C.cream, lw: LW },
      { t: 'poly', pts: [[50, 22], [74, 16], [82, 20], [82, 58], [74, 54], [50, 60]], fill: C.cream, lw: LW },
      { t: 'line', pts: [[26, 28], [42, 31]], lw: 1 }, { t: 'line', pts: [[26, 36], [42, 39]], lw: 1 }, { t: 'line', pts: [[26, 44], [38, 46]], lw: 1 },
      { t: 'circle', cx: 65, cy: 36, r: 7, fill: C.sky, lw: LW }, { t: 'line', pts: [[57, 50], [74, 47]], lw: 1 }]; },
    // 漫畫接龍：四格
    comic: function () { return [
      { t: 'rect', x0: 20, y0: 12, x1: 48, y1: 36, fill: C.cream, lw: LW }, { t: 'rect', x0: 52, y0: 12, x1: 80, y1: 36, fill: C.cream, lw: LW },
      { t: 'rect', x0: 20, y0: 40, x1: 48, y1: 64, fill: C.cream, lw: LW }, { t: 'rect', x0: 52, y0: 40, x1: 80, y1: 64, fill: C.pink, lw: LW },
      { t: 'poly', pts: [[56, 16], [74, 16], [74, 26], [64, 26], [60, 30], [60, 26], [56, 26]], fill: C.white, lw: 1 },
      { t: 'circle', cx: 34, cy: 26, r: 5, fill: C.butter, lw: 1.2 }, { t: 'poly', pts: [[60, 58], [66, 46], [72, 58]], fill: C.sun, lw: 1.2 }]; },
    // 神秘畫布：越畫越淡的線
    mystery: function () { return [
      { t: 'line', pts: [[18, 52], [30, 30], [40, 46]], smooth: true, lw: 2.6 }, { t: 'line', pts: [[40, 46], [50, 26], [60, 44]], smooth: true, lw: 2.2, stroke: '#8A7F74' },
      { t: 'line', pts: [[60, 44], [70, 24], [82, 42]], smooth: true, lw: 1.8, stroke: '#C9BFB3' },
      { t: 'poly', pts: star(74, 58, 7, 3, 4), fill: C.lilac, lw: 1 }, { t: 'poly', pts: star(26, 18, 5, 2, 4), fill: C.lilac, lw: 1 }]; },
    // 缺色挑戰：三滴顏料
    palette: function () { return [
      { t: 'poly', pts: [[30, 20], [22, 36], [24, 44], [30, 48], [36, 44], [38, 36]], fill: C.rose, lw: LW },
      { t: 'poly', pts: [[50, 14], [42, 30], [44, 38], [50, 42], [56, 38], [58, 30]], fill: C.sun, lw: LW },
      { t: 'poly', pts: [[70, 20], [62, 36], [64, 44], [70, 48], [76, 44], [78, 36]], fill: C.blue, lw: LW },
      { t: 'line', pts: [[20, 60], [80, 60]], lw: 1.2 }, { t: 'line', pts: [[30, 66], [70, 66]], lw: 1, stroke: '#8A7F74' }]; },
    // 一筆到底：一條不斷的線
    oneline: function () { return [
      { t: 'line', pts: [[16, 54], [24, 30], [34, 54], [40, 22], [52, 56], [56, 34], [64, 48], [70, 24], [80, 50]], smooth: true, lw: 2.6, stroke: C.acc },
      { t: 'dot', cx: 16, cy: 54, r: 3 }, { t: 'poly', pts: [[80, 50], [74, 44], [84, 42]], fill: C.acc, stroke: C.acc, lw: 1 }]; },
    // AI 異想世界：小機器人＋星星
    aiworld: function () { return [
      { t: 'rect', x0: 32, y0: 24, x1: 66, y1: 52, fill: C.sky, lw: LW }, { t: 'line', pts: [[49, 24], [49, 15]], lw: LW }, { t: 'dot', cx: 49, cy: 13, r: 2.6 },
      { t: 'circle', cx: 41, cy: 36, r: 4, fill: C.white, lw: 1.2 }, { t: 'circle', cx: 57, cy: 36, r: 4, fill: C.white, lw: 1.2 }, { t: 'line', pts: [[43, 45], [55, 45]], lw: 1.2 },
      { t: 'rect', x0: 38, y0: 54, x1: 60, y1: 64, fill: C.lilac, lw: LW },
      { t: 'poly', pts: star(76, 22, 8, 3.5), fill: C.sun, lw: 1.2 }, { t: 'poly', pts: star(22, 54, 6, 2.6), fill: C.pink, lw: 1.2 }]; },
    // 你畫我猜：畫框＋問號
    guess: function () { return [
      { t: 'rect', x0: 18, y0: 14, x1: 70, y1: 54, fill: C.cream, lw: LW }, { t: 'circle', cx: 36, cy: 34, r: 9, fill: C.sun, lw: LW },
      { t: 'poly', pts: [[48, 48], [56, 34], [64, 48]], fill: C.leaf, lw: LW },
      { t: 'circle', cx: 74, cy: 54, r: 12, fill: C.pink, lw: LW }, { t: 'arc', cx: 74, cy: 50, r: 4.5, a0: 180, a1: 400, lw: 1.8 }, { t: 'line', pts: [[75.5, 54], [74, 58]], lw: 1.8 }, { t: 'dot', cx: 74, cy: 62, r: 1.3 }]; },
    // 極速猜畫
    quick: function () { return [
      { t: 'circle', cx: 50, cy: 40, r: 24, fill: C.butter, lw: LW }, { t: 'rect', x0: 45, y0: 9, x1: 55, y1: 15, fill: C.acc, lw: LW },
      { t: 'line', pts: [[50, 40], [50, 24]], lw: 2 }, { t: 'line', pts: [[50, 40], [61, 33]], lw: 2 }, { t: 'dot', cx: 50, cy: 40, r: 2 },
      { t: 'line', pts: [[14, 30], [22, 30]], lw: 1.4 }, { t: 'line', pts: [[12, 40], [22, 40]], lw: 1.4 }, { t: 'line', pts: [[15, 50], [23, 50]], lw: 1.4 }]; },
    // 雙人共畫：兩支筆
    coop: function () { return [
      { t: 'poly', pts: [[22, 60], [52, 16], [60, 22], [30, 66]], fill: C.pink, lw: LW }, { t: 'poly', pts: [[22, 60], [30, 66], [20, 70]], fill: C.acc, lw: LW },
      { t: 'poly', pts: [[78, 60], [48, 16], [40, 22], [70, 66]], fill: C.sky, lw: LW }, { t: 'poly', pts: [[78, 60], [70, 66], [80, 70]], fill: C.blue, lw: LW },
      { t: 'poly', pts: star(50, 58, 6, 2.6), fill: C.sun, lw: 1 }]; },
    // 接力繪畫：兩個箭頭
    relay: function () { return [
      { t: 'arc', cx: 50, cy: 38, r: 22, a0: 200, a1: 340, lw: 2.4, stroke: C.acc }, { t: 'poly', pts: [[70, 30], [74, 22], [64, 24]], fill: C.acc, stroke: C.acc, lw: 1 },
      { t: 'arc', cx: 50, cy: 38, r: 22, a0: 20, a1: 160, lw: 2.4, stroke: C.blue }, { t: 'poly', pts: [[30, 46], [26, 54], [36, 52]], fill: C.blue, stroke: C.blue, lw: 1 },
      { t: 'poly', pts: [[44, 46], [56, 28], [60, 31], [48, 49]], fill: C.butter, lw: 1.2 }]; },
    // 盲畫：蒙著眼
    blind: function () { return [
      { t: 'circle', cx: 50, cy: 38, r: 22, fill: C.cream, lw: LW }, { t: 'poly', pts: [[26, 30], [74, 30], [76, 42], [24, 42]], fill: C.grape, lw: LW },
      { t: 'line', pts: [[76, 36], [86, 30]], lw: LW, stroke: C.grape }, { t: 'line', pts: [[76, 38], [84, 44]], lw: LW, stroke: C.grape },
      { t: 'arc', cx: 50, cy: 46, r: 7, a0: 20, a1: 160, lw: 1.6 }]; },
    // 一筆畫
    gline: function () { return [
      { t: 'line', pts: [[20, 50], [30, 24], [44, 22], [52, 36], [44, 50], [36, 42], [48, 30], [64, 26], [76, 34], [80, 48], [70, 56]], smooth: true, lw: 2.6, stroke: C.blue },
      { t: 'dot', cx: 20, cy: 50, r: 3 }, { t: 'dot', cx: 70, cy: 56, r: 3, fill: C.acc }]; },
    // AI 猜題：你在畫板上畫，小機器人舉手猜
    aiguess: function () { return [
      { t: 'rect', x0: 16, y0: 14, x1: 56, y1: 46, fill: C.cream, lw: LW }, { t: 'poly', pts: [[24, 40], [32, 26], [40, 40]], fill: C.pink, lw: 1.2 }, { t: 'circle', cx: 46, cy: 24, r: 4, fill: C.sun, lw: 1.2 },
      { t: 'line', pts: [[26, 46], [22, 62]], lw: LW }, { t: 'line', pts: [[46, 46], [50, 62]], lw: LW },
      { t: 'rect', x0: 60, y0: 40, x1: 82, y1: 58, fill: C.sky, lw: LW }, { t: 'dot', cx: 66, cy: 48, r: 1.6 }, { t: 'dot', cx: 76, cy: 48, r: 1.6 }, { t: 'line', pts: [[71, 40], [71, 34]], lw: 1.2 }, { t: 'dot', cx: 71, cy: 32, r: 1.8 },
      { t: 'line', pts: [[82, 46], [86, 30]], lw: LW }, { t: 'arc', cx: 80, cy: 20, r: 4, a0: 180, a1: 400, lw: 1.6, stroke: C.acc }, { t: 'dot', cx: 81, cy: 29, r: 1.1, fill: C.acc }]; },
    // ── 大廳 ──
    party: function () { return [
      { t: 'ellipse', cx: 50, cy: 56, rx: 34, ry: 9, fill: C.butter, lw: LW },
      { t: 'circle', cx: 30, cy: 34, r: 10, fill: C.pink, lw: LW }, { t: 'circle', cx: 50, cy: 28, r: 10, fill: C.sky, lw: LW }, { t: 'circle', cx: 70, cy: 34, r: 10, fill: C.sage, lw: LW },
      { t: 'dot', cx: 27, cy: 33, r: 1.2 }, { t: 'dot', cx: 33, cy: 33, r: 1.2 }, { t: 'dot', cx: 47, cy: 27, r: 1.2 }, { t: 'dot', cx: 53, cy: 27, r: 1.2 }, { t: 'dot', cx: 67, cy: 33, r: 1.2 }, { t: 'dot', cx: 73, cy: 33, r: 1.2 },
      { t: 'arc', cx: 50, cy: 30, r: 3.5, a0: 20, a1: 160, lw: 1 }, { t: 'rect', x0: 44, y0: 50, x1: 56, y1: 58, fill: C.white, lw: 1.2 }]; },
    friends: function () { return [
      { t: 'rect', x0: 30, y0: 12, x1: 64, y1: 66, fill: C.sky, lw: LW }, { t: 'rect', x0: 36, y0: 18, x1: 58, y1: 40, fill: C.cream, lw: 1.2 },
      { t: 'dot', cx: 58, cy: 44, r: 2 }, { t: 'circle', cx: 72, cy: 50, r: 6, fill: C.sun, lw: LW }, { t: 'line', pts: [[72, 56], [72, 70]], lw: LW }, { t: 'line', pts: [[72, 64], [77, 64]], lw: LW },
      { t: 'arc', cx: 47, cy: 30, r: 4, a0: 200, a1: 340, lw: 1.2, stroke: C.rose }]; },
    studio: function () { return [
      { t: 'line', pts: [[34, 70], [46, 14]], lw: LW }, { t: 'line', pts: [[66, 70], [54, 14]], lw: LW }, { t: 'line', pts: [[50, 14], [50, 72]], lw: LW },
      { t: 'rect', x0: 26, y0: 20, x1: 74, y1: 52, fill: C.cream, lw: LW }, { t: 'circle', cx: 40, cy: 34, r: 6, fill: C.sun, lw: 1.2 },
      { t: 'poly', pts: [[44, 48], [56, 30], [68, 48]], fill: C.sage, lw: 1.2 }]; },
    works: function () { return [
      { t: 'rect', x0: 22, y0: 50, x1: 78, y1: 62, fill: C.pink, lw: LW }, { t: 'rect', x0: 26, y0: 38, x1: 74, y1: 50, fill: C.sky, lw: LW }, { t: 'rect', x0: 20, y0: 26, x1: 70, y1: 38, fill: C.butter, lw: LW },
      { t: 'poly', pts: [[56, 12], [66, 12], [66, 30], [61, 26], [56, 30]], fill: C.rose, lw: 1.2 }]; },
    words: function () { return [
      { t: 'rect', x0: 26, y0: 12, x1: 70, y1: 66, fill: C.cream, lw: LW }, { t: 'line', pts: [[26, 12], [26, 66]], lw: 3, stroke: C.acc },
      { t: 'line', pts: [[34, 24], [62, 24]], lw: 1.2 }, { t: 'line', pts: [[34, 33], [62, 33]], lw: 1.2 }, { t: 'line', pts: [[34, 42], [56, 42]], lw: 1.2 }, { t: 'line', pts: [[34, 51], [50, 51]], lw: 1.2 },
      { t: 'poly', pts: star(72, 54, 9, 4), fill: C.sun, lw: 1.2 }]; },
    records: function () { return [
      { t: 'poly', pts: [[34, 14], [66, 14], [64, 32], [58, 40], [42, 40], [36, 32]], fill: C.sun, lw: LW },
      { t: 'arc', cx: 34, cy: 22, r: 7, a0: 90, a1: 270, lw: LW }, { t: 'arc', cx: 66, cy: 22, r: 7, a0: -90, a1: 90, lw: LW },
      { t: 'rect', x0: 46, y0: 40, x1: 54, y1: 52, fill: C.butter, lw: LW }, { t: 'rect', x0: 36, y0: 52, x1: 64, y1: 62, fill: C.brown, lw: LW },
      { t: 'poly', pts: star(50, 25, 5, 2.2), fill: C.white, lw: 1 }]; },
    settings: function () { return [
      { t: 'poly', pts: ring(50, 38, 22, 16).map(function (p, i) { var k = i % 2 ? 0.78 : 1; return [50 + (p[0] - 50) * k, 38 + (p[1] - 38) * k]; }), fill: C.lilac, lw: LW },
      { t: 'circle', cx: 50, cy: 38, r: 8, fill: C.cream, lw: LW }]; },
    online: function () { return [
      { t: 'circle', cx: 32, cy: 30, r: 10, fill: C.pink, lw: LW }, { t: 'arc', cx: 32, cy: 60, r: 14, a0: 200, a1: 340, lw: LW },
      { t: 'circle', cx: 68, cy: 30, r: 10, fill: C.sky, lw: LW }, { t: 'arc', cx: 68, cy: 60, r: 14, a0: 200, a1: 340, lw: LW },
      { t: 'line', pts: [[44, 24], [50, 18], [56, 24]], smooth: true, lw: 1.4, stroke: C.acc }, { t: 'line', pts: [[42, 18], [50, 10], [58, 18]], smooth: true, lw: 1.4, stroke: C.acc }]; },
    // ── 空狀態、印章、小圖 ──
    pencil: function () { return [
      { t: 'poly', pts: [[24, 62], [66, 20], [76, 30], [34, 72]], fill: C.butter, lw: LW }, { t: 'poly', pts: [[24, 62], [34, 72], [20, 74]], fill: C.cream, lw: LW }, { t: 'dot', cx: 21.5, cy: 72.5, r: 1.6 },
      { t: 'poly', pts: [[66, 20], [72, 14], [82, 24], [76, 30]], fill: C.pink, lw: LW }]; },
    cat: function () { return [
      { t: 'ellipse', cx: 50, cy: 50, rx: 26, ry: 16, fill: C.orange, lw: LW }, { t: 'circle', cx: 34, cy: 40, r: 12, fill: C.orange, lw: LW },
      { t: 'poly', pts: [[24, 34], [25, 22], [32, 30]], fill: C.orange, lw: LW }, { t: 'poly', pts: [[36, 29], [43, 22], [44, 34]], fill: C.orange, lw: LW },
      { t: 'arc', cx: 30, cy: 41, r: 2.4, a0: 200, a1: 340, lw: 1.2 }, { t: 'arc', cx: 39, cy: 41, r: 2.4, a0: 200, a1: 340, lw: 1.2 },
      { t: 'line', pts: [[74, 50], [84, 40], [80, 30]], smooth: true, lw: 2.4, stroke: C.orange }, { t: 'line', pts: [[76, 22], [80, 20], [78, 26], [82, 24]], lw: 1, stroke: '#8A7F74' }]; },
    book: function () { return [
      { t: 'rect', x0: 26, y0: 12, x1: 72, y1: 64, fill: C.pink, lw: LW }, { t: 'rect', x0: 32, y0: 20, x1: 66, y1: 40, fill: C.cream, lw: 1.2 },
      { t: 'line', pts: [[26, 12], [26, 64]], lw: 3 }, { t: 'poly', pts: star(49, 52, 6, 2.6), fill: C.sun, lw: 1 }]; },
    film: function () { return [
      { t: 'rect', x0: 16, y0: 22, x1: 84, y1: 54, fill: '#5E5348', lw: LW }, { t: 'rect', x0: 22, y0: 28, x1: 40, y1: 48, fill: C.cream, lw: 1 }, { t: 'rect', x0: 41, y0: 28, x1: 59, y1: 48, fill: C.cream, lw: 1 }, { t: 'rect', x0: 60, y0: 28, x1: 78, y1: 48, fill: C.cream, lw: 1 },
      { t: 'circle', cx: 31, cy: 40, r: 3, fill: C.rose, lw: 0.8 }, { t: 'circle', cx: 50, cy: 36, r: 3, fill: C.rose, lw: 0.8 }, { t: 'circle', cx: 69, cy: 33, r: 3, fill: C.rose, lw: 0.8 }]; },
    trophy: function () { return DEF.records(); },
    bulb: function () { return [
      { t: 'circle', cx: 50, cy: 32, r: 16, fill: C.sun, lw: LW }, { t: 'rect', x0: 43, y0: 48, x1: 57, y1: 58, fill: C.gray, lw: LW }, { t: 'line', pts: [[45, 62], [55, 62]], lw: LW },
      { t: 'line', pts: [[50, 8], [50, 12]], lw: 1.4 }, { t: 'line', pts: [[28, 20], [31, 23]], lw: 1.4 }, { t: 'line', pts: [[72, 20], [69, 23]], lw: 1.4 }]; },
    heart: function () { return [{ t: 'poly', pts: [[50, 64], [24, 40], [22, 28], [30, 18], [42, 18], [50, 28], [58, 18], [70, 18], [78, 28], [76, 40]], fill: C.rose, lw: LW }]; },
    sparkle: function () { return [{ t: 'poly', pts: star(50, 38, 26, 7, 4), fill: C.sun, lw: LW }, { t: 'poly', pts: star(74, 18, 7, 2.5, 4), fill: C.pink, lw: 1 }]; }
  };
  // 每個模式的底色（卡片的紙膠帶）
  var TINT = { classic: 'pink', rush: 'butter', copy: 'sky', endless: 'lilac', anim: 'pink', story: 'sage', comic: 'butter', mystery: 'lilac', palette: 'pink', oneline: 'sky', aiworld: 'sky',
    guess: 'butter', quick: 'pink', coop: 'sage', relay: 'sky', blind: 'lilac', gline: 'butter', aiguess: 'sage' };

  function icon(name, o) {
    o = o || {};
    var f = DEF[name] || DEF.sparkle, key = name + '|' + (o.cls || '') + '|' + (o.size || '') + '|' + (o.title || '') + '|' + (o.style || '') + '|' + (o.seed || '');
    if (CACHE[key]) return CACHE[key];
    var out = svgOf(f(), { style: o.style || 'neat', seed: o.seed || (name.length * 13 + 5), cls: o.cls || 'dp-art', size: o.size, title: o.title, tune: { jitter: 0.32 } });
    CACHE[key] = out;
    return out;
  }
  root.DPArt = { icon: icon, svgOf: svgOf, bodyOf: bodyOf, NAMES: Object.keys(DEF), TINT: TINT, C: C };
})(window);

/* 餘溫卡牌俱樂部 · C01 虹色失序 CHROMATIC CHAOS —— 虹色宣言演出（os/chroma-call.js）
 * 一般 <script>：window.ChromaCall。畫布 2D 粒子＋DOM 文字（background-clip:text 漸層），全程 pointer-events:none，不擋操作。
 *
 *   SKINS                              八款宣言造型（id 同時是 ChromaSfx 的音色包）
 *   play(opts) → Promise<bool>         宣言演出；正常播完 true、被取消 false
 *   fail(opts) → Promise<bool>         宣言失效（水晶碎裂＋懲罰牌飛進手牌）
 *   preview(box, skinId, mode, extra?) → { stop() }   設定頁的小框循環預覽（無聲）
 *   cancel()                           立刻結束目前的 play/fail、清乾淨 DOM、promise 解析
 *   opts：host, mode 'full'|'short'|'static', skin, text, sub, from(DOMRect), avatar, particles, sound, reduce, who；
 *         fail 另有 toHand(DOMRect), n（懲罰張數，預設 2）
 */
(function () {
  'use strict';

  var SKINS = [
    { id: 's01', zh: '原初虹光', en: 'PRIMAL PRISM', desc: '七彩水晶與環形光波', free: true },
    { id: 's02', zh: '薔薇夜宴', en: 'ROSE NOCTURNE', desc: '暗紅薔薇、哥德花窗、花瓣飄散' },
    { id: 's03', zh: '星海迴響', en: 'STARSEA ECHO', desc: '星座連線、銀河旋渦、星塵' },
    { id: 's04', zh: '千禧訊號', en: 'MILLENNIUM SIGNAL', desc: '液態銀、電子訊號、金屬折射' },
    { id: 's05', zh: '白兔幻境', en: 'WHITE RABBIT', desc: '白兔剪影、撲克牌、粉色絲帶' },
    { id: 's06', zh: '深海夢遊', en: 'DEEP SEA DREAM', desc: '透明水母、氣泡、深藍色波紋' },
    { id: 's07', zh: '櫻色物語', en: 'SAKURA TALE', desc: '櫻花飛舞、月光、淡粉色光環' },
    { id: 's08', zh: '失序代碼', en: 'DISORDER CODE', desc: '故障藝術、文字解構、紫黑碎片' }
  ];
  var TAU = Math.PI * 2;
  var RB = ['#ff6b8b', '#ffb36b', '#ffe27a', '#6be8a8', '#62c2ff', '#7f86ff', '#c98bff'];
  var FAC = ['#D94359', '#487BD9', '#43AD85', '#E9B84D'];

  // ───────── 小工具：緩動、顏色 ─────────
  function cl(v, a, b) { return v < a ? a : v > b ? b : v; }
  function seg(t, a, b) { return cl((t - a) / (b - a), 0, 1); }
  function eo(x) { x = 1 - x; return 1 - x * x * x; }
  function eio(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function eb(x) { var y = x - 1; return 1 + 2.70158 * y * y * y + 1.70158 * y * y; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function R(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }
  var HX = {};
  function rgb(h) { var c = HX[h]; if (!c) { var n = parseInt(h.slice(1), 16); c = HX[h] = [n >> 16 & 255, n >> 8 & 255, n & 255]; } return c; }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function mix(h, h2, k) {
    var a = rgb(h), b = rgb(h2);
    return '#' + ((1 << 24) | (Math.round(lerp(a[0], b[0], k)) << 16) | (Math.round(lerp(a[1], b[1], k)) << 8) | Math.round(lerp(a[2], b[2], k))).toString(16).slice(1);
  }
  function rm() { try { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
  function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function sty(e, k, v) { if (e['_' + k] !== v) { e['_' + k] = v; e.style[k] = v; } }

  // ───────── 造型 ─────────
  var TOPL = 'linear-gradient(180deg,rgba(255,255,255,.6) 0%,rgba(255,255,255,0) 46%,rgba(10,0,40,.18) 100%)';
  function band(c) { return 'linear-gradient(90deg,' + c + '0) 0%,' + c + '0) 40%,' + c + '.9) 50%,' + c + '0) 60%,' + c + '0) 100%)'; }
  var SHINE = band('rgba(255,255,255,');
  // tx：[背景圖, 1=彩虹流動｜2=亮帶掃過｜0=固定]；由上到下疊
  var ST = {
    s01: { pal: RB, cry: ['#ffb0c4', '#ffe09a', '#a8f5d0', '#9cc8ff', '#d2b4ff', '#ffffff'], ring: 'prism', ma: 0.55, dim: '26,24,60', glow: '#b9a8ff',
      tx: [[TOPL, 0], ['linear-gradient(90deg,#ffb3c7,#ffe39c,#b5f7cf,#9fcbff,#d3b1ff,#ffb3c7)', 1]],
      sh: '0 0 .07em rgba(255,255,255,.55),0 0 .3em rgba(176,160,255,.6)', sub: '#ebe7ff', halo: RB.concat(RB[0]) },
    s02: { pal: ['#d94359', '#a3203f', '#f2c46e', '#ff8fa0', '#7a1430'], cry: ['#ff9aa8', '#f2c46e', '#d94359', '#8a1838', '#ffd9b0', '#ffffff'], ring: 'rose', ma: 0.5, dim: '44,6,20', glow: '#d94359',
      tx: [[band('rgba(255,236,214,'), 2], ['linear-gradient(180deg,#fff1d6 0%,#f2c46e 36%,#e0566c 68%,#8a1838 100%)', 0]],
      sh: '0 0 .07em rgba(255,214,190,.5),0 0 .3em rgba(217,67,89,.7)', sub: '#f2c98a', halo: ['#7a1430', '#d94359', '#f2c46e', '#7a1430', '#d94359', '#f2c46e', '#7a1430'] },
    s03: { pal: ['#ffffff', '#cfd8ff', '#a99bf5', '#8fb0ff', '#e6dcff'], cry: ['#ffffff', '#d8d2ff', '#a99bf5', '#7f8cff', '#cfe3ff', '#f0ecff'], ring: 'star', ma: 1, dim: '10,14,48', glow: '#8f86ff',
      tx: [[TOPL, 0], ['linear-gradient(90deg,#ffffff,#dcd6ff,#a99bf5,#cfe1ff,#ffffff)', 1]],
      sh: '0 0 .07em rgba(255,255,255,.6),0 0 .3em rgba(150,140,255,.6)', sub: '#d9d6ff', halo: ['#ffffff', '#a99bf5', '#5a64d8', '#cfe3ff', '#ffffff'] },
    s04: { pal: ['#ffffff', '#5ef0ff', '#ff5ed6', '#c9d3dc', '#9fe8ff'], cry: ['#ffffff', '#c9d3dc', '#5ef0ff', '#8d99a8', '#ff9ef0', '#e8f6ff'], ring: 'chrome', ma: 0.85, dim: '14,26,40', glow: '#5ef0ff',
      tx: [[SHINE, 2], ['linear-gradient(180deg,#ffffff 0%,#e3eaf2 30%,#8f9bab 48%,#2c3440 52%,#a4b7c8 62%,#d9f7ff 80%,#ffd2f4 100%)', 0]],
      sh: '0 0 .06em rgba(255,255,255,.5),0 0 .28em rgba(94,240,255,.55)', sub: '#c9f5ff', halo: ['#ffffff', '#5ef0ff', '#8d99a8', '#ff5ed6', '#ffffff'] },
    s05: { pal: ['#ffffff', '#ffc2d8', '#f7a9c6', '#f2cf7a', '#ffe7f0'], cry: ['#ffffff', '#ffd6e6', '#f7a9c6', '#f2cf7a', '#ffeef5', '#ffe2a8'], ring: 'ribbon', ma: 0.9, dim: '48,22,40', glow: '#ff9cc0',
      tx: [[SHINE, 2], ['linear-gradient(180deg,#ffffff 0%,#ffe2ee 40%,#f5a3c3 72%,#ecc06a 100%)', 0]],
      sh: '0 0 .07em rgba(255,255,255,.6),0 0 .3em rgba(255,140,186,.6)', sub: '#ffd3e2', halo: ['#ffffff', '#f7a9c6', '#e8b95a', '#ffe0ec', '#ffffff'] },
    s06: { pal: ['#b6f2ff', '#5bd3e6', '#3d9be0', '#9effe0', '#d8fbff'], cry: ['#d8fbff', '#8fe8f2', '#3d9be0', '#2a5fd0', '#9effe0', '#ffffff'], ring: 'ripple', ma: 0.9, dim: '2,24,52', glow: '#3fc4e0',
      tx: [[TOPL, 0], ['linear-gradient(90deg,#eafdff,#94ecf4,#5cb6e8,#bff4ff,#eafdff)', 1]],
      sh: '0 0 .07em rgba(220,255,255,.55),0 0 .3em rgba(70,190,230,.65)', sub: '#bdf1ff', halo: ['#b6f2ff', '#43c6d8', '#2a5fd0', '#8fe8f2', '#b6f2ff'] },
    s07: { pal: ['#fff4f7', '#ffd0de', '#f6a8c2', '#fff1e0', '#ffc0d4'], cry: ['#ffffff', '#ffd3e1', '#f7a9c3', '#fff1e0', '#ffc0d4', '#ffe9f0'], ring: 'halo', ma: 0.6, dim: '40,24,42', glow: '#ffb0c8',
      tx: [[TOPL, 0], ['linear-gradient(90deg,#fff7fa,#ffd3e1,#f7a9c3,#ffeaf1,#fff7fa)', 1]],
      sh: '0 0 .07em rgba(255,255,255,.55),0 0 .3em rgba(240,120,165,.7)', sub: '#ffe0ea', halo: ['#fff6f9', '#f6a8c2', '#ffd2e0', '#fffaf0', '#fff6f9'] },
    s08: { pal: ['#b48cff', '#7cff4f', '#2af0ff', '#ff2a6d', '#6a2fd0'], cry: ['#b48cff', '#6a2fd0', '#2a1050', '#7cff4f', '#ff2a6d', '#e8dcff'], ring: 'glitch', ma: 1, dim: '24,6,40', glow: '#8a4dff',
      tx: [[band('rgba(124,255,79,'), 2], ['linear-gradient(180deg,#ffffff 0%,#eadfff 45%,#b48cff 100%)', 0]],
      sh: '0 0 .06em rgba(200,160,255,.6),0 0 .26em rgba(138,77,255,.6)', sub: '#b9ff7a', halo: ['#b48cff', '#2af0ff', '#7cff4f', '#ff2a6d', '#b48cff'] }
  };
  var GREY = { pal: ['#f4f5f8', '#c9ccd6', '#9ea2b0'], cry: ['#f4f5f8', '#c9ccd6', '#9ea2b0', '#e2e4ea', '#7d8191', '#b9bcc7'], dim: '22,24,32', glow: '#c9ccd6',
    tx: [[SHINE, 2], ['linear-gradient(180deg,#ffffff 0%,#dcdee6 40%,#9a9eab 74%,#c9ccd6 100%)', 0]],
    sh: '0 0 .06em rgba(255,255,255,.4),0 0 .28em rgba(150,155,175,.5)', sub: '#b9bcc7', halo: ['#ffffff', '#9a9eab', '#e2e4ea', '#6d7180', '#ffffff'] };

  // ───────── 樣式（注入一次） ─────────
  var CSS = '.ccx-ov{position:absolute;left:0;top:0;right:0;bottom:0;z-index:60;pointer-events:none;overflow:hidden;border-radius:inherit;-webkit-user-select:none;user-select:none;contain:layout paint}' +
    '.ccx-ov *{pointer-events:none}.ccx-dim{position:absolute;left:0;top:0;right:0;bottom:0;opacity:0}.ccx-cv{position:absolute;left:0;top:0}' +
    '.ccx-tx{position:absolute;left:0;right:0;text-align:center;white-space:nowrap}.ccx-zw{position:relative}' +
    '.ccx-zh{font-family:"Noto Serif TC","Songti TC",serif;font-weight:900;line-height:1.2}.ccx-cp{position:absolute;left:0;right:0;top:0;opacity:0}' +
    '.ccx-c{display:inline-block;position:relative;margin:0 .02em;opacity:0}.ccx-c i,.ccx-c b{display:block;font-style:normal;font-weight:inherit}' +
    '.ccx-c i{position:absolute;left:0;top:0;right:0;color:rgba(255,255,255,.1)}' +
    '.ccx-c b{position:relative;color:transparent;-webkit-text-fill-color:transparent;-webkit-background-clip:text;background-clip:text}' +
    '.ccx-sub{font-family:"Cormorant Garamond",Georgia,serif;font-weight:600;letter-spacing:.42em;padding-left:.42em;opacity:0;margin-top:.3em}' +
    '.ccx-who{font-family:"Noto Serif TC","Songti TC",serif;letter-spacing:.24em;padding-left:.24em;color:rgba(236,236,250,.72);opacity:0;margin-top:.45em}' +
    '.ccx-halo{position:absolute;left:-6px;top:-6px;right:-6px;bottom:-6px;border-radius:50%;pointer-events:none;opacity:0;z-index:5}' +
    '.ccx-halo i{position:absolute;left:0;top:0;right:0;bottom:0;border-radius:50%}' +
    '.ccx-halo .r{-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 calc(100% - 2.5px));mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 calc(100% - 2.5px));animation:ccx-spin 2.4s linear infinite}' +
    '@keyframes ccx-spin{to{transform:rotate(360deg)}}' +
    '.ccx-pill{position:absolute;left:50%;padding:.55em 1.5em .6em;border-radius:999px;text-align:center;white-space:nowrap;opacity:0;' +
    'background:linear-gradient(180deg,rgba(26,28,52,.9),rgba(12,13,26,.9));border:1px solid rgba(225,228,255,.26);box-shadow:0 8px 26px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.12)}' +
    '.ccx-pill .ln{position:absolute;left:18%;right:18%;bottom:-1px;height:1px;opacity:.85}';
  function css() {
    if (document.getElementById('ccx-style')) return;
    var s = el('style'); s.id = 'ccx-style'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s);
  }

  // ───────── 預先畫好的小圖（精靈），全域快取 ─────────
  var SPR = {};
  function cvs(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function sp(key, w, h, fn) { var c = SPR[key]; if (!c) { c = cvs(w, h); fn(c.getContext('2d'), w, h); SPR[key] = c; } return c; }
  function sGlow(col, big) {
    var n = big ? 128 : 64;
    return sp('g' + n + col, n, n, function (x) {
      var r = n / 2, gr = x.createRadialGradient(r, r, 0, r, r, r);
      gr.addColorStop(0, rgba(col, 1)); gr.addColorStop(0.2, rgba(col, 0.55)); gr.addColorStop(0.48, rgba(col, 0.16)); gr.addColorStop(1, rgba(col, 0));
      x.fillStyle = gr; x.fillRect(0, 0, n, n);
    });
  }
  function sStar(col) {
    return sp('st' + col, 64, 64, function (x) {
      x.translate(32, 32);
      var gr = x.createRadialGradient(0, 0, 0, 0, 0, 32);
      gr.addColorStop(0, rgba(col, 0.9)); gr.addColorStop(0.14, rgba(col, 0.32)); gr.addColorStop(0.42, rgba(col, 0.06)); gr.addColorStop(1, rgba(col, 0));
      x.fillStyle = gr; x.fillRect(-32, -32, 64, 64);
      x.fillStyle = mix(col, '#ffffff', 0.75);
      x.beginPath(); x.moveTo(0, -31); x.quadraticCurveTo(1.6, -1.6, 31, 0); x.quadraticCurveTo(1.6, 1.6, 0, 31);
      x.quadraticCurveTo(-1.6, 1.6, -31, 0); x.quadraticCurveTo(-1.6, -1.6, 0, -31); x.fill();
    });
  }
  function poly(x, p) { x.beginPath(); x.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.closePath(); }
  function sDia(col, chrome) {
    return sp('d' + col + (chrome ? 'c' : ''), 32, 48, function (x) {
      var L = mix(col, '#ffffff', 0.6), D = mix(col, '#0b0c16', 0.35);
      if (chrome) { var gr = x.createLinearGradient(0, 0, 0, 48); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.42, '#aab4c0'); gr.addColorStop(0.5, '#3a4250'); gr.addColorStop(0.56, col); gr.addColorStop(1, '#f4f8ff'); L = gr; D = gr; col = gr; }
      x.fillStyle = L; poly(x, [16, 1, 2, 24, 16, 24]); x.fill();
      x.fillStyle = col; poly(x, [16, 1, 30, 24, 16, 24]); x.fill();
      x.fillStyle = chrome ? col : mix(rgbHex(col), '#ffffff', 0.25); poly(x, [2, 24, 16, 47, 16, 24]); x.fill();
      x.fillStyle = D; poly(x, [30, 24, 16, 47, 16, 24]); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.2; poly(x, [16, 1, 30, 24, 16, 47, 2, 24]); x.stroke();
    });
  }
  function rgbHex(c) { return typeof c === 'string' ? c : '#ffffff'; }
  function sPetal(col) {
    return sp('p' + col, 48, 48, function (x) {
      x.translate(24, 24);
      var gr = x.createLinearGradient(0, -21, 0, 21);
      gr.addColorStop(0, mix(col, '#ffffff', 0.35)); gr.addColorStop(0.5, col); gr.addColorStop(1, mix(col, '#1a0008', 0.5));
      x.fillStyle = gr; x.beginPath(); x.moveTo(0, -21); x.bezierCurveTo(18, -17, 19, 9, 0, 21); x.bezierCurveTo(-19, 9, -18, -17, 0, -21); x.fill();
      x.strokeStyle = 'rgba(255,230,230,.35)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(-9, -12); x.quadraticCurveTo(0, -18, 10, -11); x.stroke();
    });
  }
  function sSakura(col) {
    return sp('k' + col, 48, 48, function (x) {
      x.translate(24, 24);
      var gr = x.createLinearGradient(0, 21, 0, -20);
      gr.addColorStop(0, '#f28fb0'); gr.addColorStop(0.45, col); gr.addColorStop(1, '#fff8fa');
      x.fillStyle = gr; x.beginPath(); x.moveTo(0, 21); x.bezierCurveTo(-16, 12, -18, -10, -7, -20); x.lineTo(0, -14); x.lineTo(7, -20);
      x.bezierCurveTo(18, -10, 16, 12, 0, 21); x.fill();
      x.strokeStyle = 'rgba(230,120,160,.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, 18); x.lineTo(0, -6); x.stroke();
    });
  }
  function sSuit(k, col) {
    return sp('u' + k + col, 48, 48, function (x) {
      x.fillStyle = col; x.strokeStyle = '#f2cf7a'; x.lineWidth = 1.6; x.beginPath();
      if (k === 0) { x.moveTo(24, 42); x.bezierCurveTo(8, 30, 2, 20, 10, 12); x.bezierCurveTo(16, 6, 22, 9, 24, 14); x.bezierCurveTo(26, 9, 32, 6, 38, 12); x.bezierCurveTo(46, 20, 40, 30, 24, 42); }
      else if (k === 1) { x.moveTo(24, 4); x.lineTo(39, 24); x.lineTo(24, 44); x.lineTo(9, 24); }
      else if (k === 2) { x.moveTo(24, 4); x.bezierCurveTo(10, 18, 4, 24, 8, 31); x.bezierCurveTo(12, 37, 20, 35, 22, 31); x.lineTo(19, 43); x.lineTo(29, 43); x.lineTo(26, 31); x.bezierCurveTo(28, 35, 36, 37, 40, 31); x.bezierCurveTo(44, 24, 38, 18, 24, 4); }
      else { x.arc(24, 14, 8, 0, TAU); x.moveTo(22, 27); x.arc(14, 27, 8, 0, TAU); x.moveTo(42, 27); x.arc(34, 27, 8, 0, TAU); x.moveTo(22, 28); x.lineTo(19, 43); x.lineTo(29, 43); x.lineTo(26, 28); }
      x.closePath(); x.fill(); x.stroke();
    });
  }
  function sBubble() {
    return sp('bub', 48, 48, function (x) {
      x.translate(24, 24);
      var gr = x.createRadialGradient(0, 0, 0, 0, 0, 21);
      gr.addColorStop(0, 'rgba(180,240,255,0)'); gr.addColorStop(0.7, 'rgba(180,240,255,.08)'); gr.addColorStop(0.95, 'rgba(210,250,255,.42)'); gr.addColorStop(1, 'rgba(210,250,255,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(0, 0, 21, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(225,252,255,.6)'; x.lineWidth = 1.2; x.beginPath(); x.arc(0, 0, 20.4, 0, TAU); x.stroke();
      x.save(); x.rotate(-0.7); x.scale(1, 0.55); x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.arc(-2, -19, 5.5, 0, TAU); x.fill(); x.restore();
      x.fillStyle = 'rgba(255,255,255,.4)'; x.beginPath(); x.arc(8, 9, 1.6, 0, TAU); x.fill();
    });
  }
  var SHP = [[0, -22, 14, 10, -10, 18], [-6, -22, 16, -6, 6, 20, -14, 8], [0, -23, 8, 0, 0, 23, -8, 0], [-18, -10, 20, -4, -4, 18], [-10, -20, 12, -14, 16, 12, -12, 16]];
  function sShard(i, col) {
    return sp('sh' + i + col, 48, 48, function (x) {
      x.translate(24, 24);
      var gr = x.createLinearGradient(-20, -20, 20, 20); gr.addColorStop(0, '#2a1050'); gr.addColorStop(0.6, '#140824'); gr.addColorStop(1, '#5a2aa8');
      x.fillStyle = gr; poly(x, SHP[i]); x.fill();
      x.strokeStyle = col; x.lineWidth = 1.4; x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1; x.beginPath(); x.moveTo(SHP[i][0], SHP[i][1]); x.lineTo(SHP[i][2], SHP[i][3]); x.stroke();
    });
  }
  var GLY = ['0', '1', '0', '1', 'A', 'F', '7', '#', '/', '<', '>', '*', '虹', '色', '序', 'Ø'];
  function sGlyph(ch, col) {
    return sp('y' + ch + col, 32, 32, function (x) {
      x.font = 'bold 22px Menlo,Consolas,"Courier New",monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = rgba(col, 0.35); x.fillText(ch, 17, 17); x.fillStyle = col; x.fillText(ch, 16, 16);
    });
  }
  function sStreak(col) {
    return sp('sk' + col, 128, 6, function (x) {
      var gr = x.createLinearGradient(0, 0, 128, 0);
      gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(0.7, rgba(col, 0.8)); gr.addColorStop(0.96, '#ffffff'); gr.addColorStop(1, rgba(col, 0));
      x.fillStyle = gr; x.fillRect(0, 1, 128, 4); x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(60, 2.5, 66, 1);
    });
  }
  function sRabbit() {
    return sp('rab', 140, 112, function (x) {
      function ell(cx, cy, rx, ry, r) { x.save(); x.translate(cx, cy); x.rotate(r || 0); x.scale(rx, ry); x.moveTo(1, 0); x.arc(0, 0, 1, 0, TAU); x.restore(); }
      var gr = x.createLinearGradient(0, 10, 0, 108); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#ffe1ec');
      x.fillStyle = gr; x.beginPath();
      ell(62, 72, 36, 27, -0.15); ell(46, 74, 24, 24); ell(98, 49, 19, 16, 0.2); ell(85, 22, 7, 22, -0.45); ell(97, 19, 6.5, 21, -0.15);
      ell(23, 64, 9, 9); ell(93, 93, 10, 5, 0.3); ell(52, 98, 20, 6); x.fill();
      x.fillStyle = 'rgba(255,170,200,.85)'; x.beginPath(); ell(86, 23, 3, 15, -0.45); ell(97, 21, 2.6, 14, -0.15); x.fill();
      x.fillStyle = '#c2547a'; x.beginPath(); ell(105, 45, 2, 2.2); x.fill();
      x.fillStyle = '#f79ab8'; x.beginPath(); ell(116, 53, 2, 1.5); x.fill();
    });
  }
  function sJelly(col) {
    return sp('je' + col, 96, 64, function (x) {
      x.beginPath(); x.moveTo(6, 44); x.bezierCurveTo(4, 2, 92, 2, 90, 44);
      for (var i = 0; i < 8; i++) x.quadraticCurveTo(90 - i * 10.5 - 5, 50 + (i % 2) * 2, 90 - (i + 1) * 10.5, 44);
      var gr = x.createRadialGradient(48, 22, 2, 48, 30, 46);
      gr.addColorStop(0, 'rgba(235,255,255,.6)'); gr.addColorStop(0.5, rgba(col, 0.28)); gr.addColorStop(1, rgba(col, 0.08));
      x.fillStyle = gr; x.fill(); x.strokeStyle = 'rgba(220,255,255,.6)'; x.lineWidth = 1.2; x.stroke();
      x.strokeStyle = 'rgba(255,200,230,.35)'; x.lineWidth = 1.4;
      for (var k = 0; k < 4; k++) { x.beginPath(); x.arc(36 + k * 8, 32, 4, 0, TAU); x.stroke(); }
    });
  }
  function sMoon() {
    return sp('moon', 256, 256, function (x) {
      var gr = x.createRadialGradient(128, 128, 96, 128, 128, 128);
      gr.addColorStop(0, 'rgba(255,214,228,.35)'); gr.addColorStop(1, 'rgba(255,214,228,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
      gr = x.createRadialGradient(112, 108, 10, 128, 128, 100);
      gr.addColorStop(0, '#fffdf7'); gr.addColorStop(0.7, '#fbeef2'); gr.addColorStop(1, '#efd6e0');
      x.fillStyle = gr; x.beginPath(); x.arc(128, 128, 100, 0, TAU); x.fill();
      x.fillStyle = 'rgba(214,170,190,.13)';
      [[96, 100, 16], [150, 140, 22], [120, 170, 10], [160, 92, 9], [86, 150, 8]].forEach(function (c) { x.beginPath(); x.arc(c[0], c[1], c[2], 0, TAU); x.fill(); });
    });
  }

  // ───────── 一次演出 ─────────
  var PERF = { frames: 0, ms: 0, max: 0 };

  function Run(o, kind) {
    var me = this;
    me.done = false;
    me.promise = new Promise(function (res) { me.res = res; });
    var host = o.host;
    if (!host || !host.appendChild) { me.done = true; me.res(false); return; }
    css();
    var sk = ST[o.skin] ? o.skin : 's01', fail = kind === 'fail', K = fail ? GREY : ST[sk];
    var mode = (o.reduce != null ? o.reduce : rm()) ? 'static' : (o.mode === 'short' || o.mode === 'static' ? o.mode : 'full');
    var parts = o.particles !== false, short = mode === 'short';
    var W = host.clientWidth, H = host.clientHeight;
    me.snd = !!(o.sound && window.ChromaSfx);
    if (me.snd) { try { if (fail) window.ChromaSfx.callFail(sk); else window.ChromaSfx.sequence(sk, mode); } catch (e) {} }
    if (!(W > 8 && H > 8)) { me.done = true; me.res(true); return; }
    var hr = host.getBoundingClientRect(), kx = hr.width / W || 1, ky = hr.height / H || 1;
    function loc(r) {
      if (!r) return null;
      var l = r.left != null ? r.left : r.x, tp = r.top != null ? r.top : r.y, w = r.width || 0, h = r.height || 0;
      if (!isFinite(l) || !isFinite(tp)) return null;
      return { x: (l + w / 2 - hr.left) / kx, y: (tp + h / 2 - hr.top) / ky, w: w / kx, h: h / ky };
    }
    var S = cl(Math.min(W, H) / 420, 0.45, 1.6), cx = W / 2, cy = H * 0.45;
    var chars = (fail ? '宣言失效' : String(o.text || '虹色宣言')).match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g).slice(0, 12);
    var n = chars.length, fs = Math.max(14, Math.min(W * 0.8 / (n * 1.08), H * 0.2, W * 0.17, 84)), cw = fs * 1.04, tw = n * cw;
    var nCards = fail ? cl(o.n == null ? 2 : +o.n || 0, 0, 8) : 0;
    var T = mode === 'static' ? 1.4 : fail ? (short ? Math.max(0.8, 0.3 + (nCards - 1) * 0.1 + 0.42) : Math.max(1.6, 0.78 + (nCards - 1) * 0.15 + 0.62)) : (short ? 0.8 : 2.6);

    // DOM
    var ov = el('div', 'ccx-ov'), dim = null, cv = null, g = null, dpr = 1, chs = [], sub = null, who = null, cps = [], pill = null, halo = null, restorePos = false;
    if (mode !== 'static') {
      dim = el('div', 'ccx-dim');
      dim.style.background = 'radial-gradient(ellipse at 50% 45%,rgba(' + K.dim + ',.42) 0%,rgba(5,6,14,.7) 62%,rgba(3,3,9,.86) 100%)';
      ov.appendChild(dim);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      if (W * H * dpr * dpr > 2.6e6) dpr = Math.max(1, Math.sqrt(2.6e6 / (W * H)));
      cv = el('canvas', 'ccx-cv'); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      ov.appendChild(cv); g = cv.getContext('2d');
    }
    var whoTxt = o.who && o.who !== '你' ? String(o.who) : '';
    var subTxt = fail ? 'CALL FAILED' : (o.sub == null ? 'CHROMATIC CALL' : String(o.sub));
    var P5 = Math.max(fs * 5, tw + fs * 3);
    function bgImg() { return K.tx.map(function (l) { return l[0]; }).join(','); }
    function bgSize(f) { return K.tx.map(function (l) { return l[1] ? (l[1] === 2 ? P5 : f * 5) + 'px 100%' : '100% 100%'; }).join(','); }
    function charRow(cls, solid) {
      var z = el('div', 'ccx-zh' + (cls ? ' ' + cls : ''));
      for (var i = 0; i < n; i++) {
        var c = el('span', 'ccx-c'), ch = chars[i] === ' ' ? ' ' : chars[i];
        if (solid) { c.textContent = ch; c.style.opacity = 1; c.style.color = solid; }
        else {
          var gl = el('i'), f = el('b');
          gl.textContent = ch; gl.style.textShadow = K.sh; f.textContent = ch;
          f.style.backgroundImage = bgImg(); f.style.backgroundSize = bgSize(fs); f.style.backgroundRepeat = 'repeat-x';
          c.appendChild(gl); c.appendChild(f);
          if (!cls) chs.push({ c: c, f: f, i: i });
        }
        z.appendChild(c);
      }
      return z;
    }
    if (mode === 'static') {
      var pf = cl(W * 0.055, 15, 22);
      pill = el('div', 'ccx-pill'); pill.style.top = Math.max(12, H * 0.09) + 'px';
      var pz = el('div', 'ccx-zh'); pz.style.fontSize = pf + 'px'; pz.style.lineHeight = '1.25';
      var pb = el('b'); pb.textContent = chars.join('');
      pb.style.cssText = 'display:inline-block;color:transparent;-webkit-text-fill-color:transparent;-webkit-background-clip:text;background-clip:text;letter-spacing:.08em;padding-left:.08em';
      var pl = K.tx.filter(function (l) { return l[1] !== 2; });
      pb.style.backgroundImage = pl.map(function (l) { return l[0]; }).join(','); pb.style.backgroundSize = pl.map(function () { return '100% 100%'; }).join(',');
      pz.appendChild(pb); pill.appendChild(pz);
      var ps = el('div', 'ccx-sub'); ps.style.fontSize = Math.max(8, pf * 0.45) + 'px'; ps.style.color = K.sub; ps.style.opacity = 0.9; ps.style.marginTop = '.15em'; ps.textContent = subTxt;
      pill.appendChild(ps);
      if (whoTxt) { var pw = el('div', 'ccx-who'); pw.style.fontSize = Math.max(8, pf * 0.45) + 'px'; pw.style.opacity = 1; pw.style.marginTop = '.2em'; pw.textContent = whoTxt; pill.appendChild(pw); }
      var ln = el('i', 'ln'); ln.style.background = 'linear-gradient(90deg,transparent,' + K.halo.join(',') + ',transparent)'; pill.appendChild(ln);
      ov.appendChild(pill);
    } else {
      var tx = el('div', 'ccx-tx'); tx.style.top = (cy - fs * 0.6) + 'px';
      var zw = el('div', 'ccx-zw'); zw.style.fontSize = fs + 'px';
      if (sk === 's08' && !fail) { cps.push(charRow('ccx-cp', 'rgba(255,42,109,.8)'), charRow('ccx-cp', 'rgba(42,240,255,.8)')); zw.appendChild(cps[0]); zw.appendChild(cps[1]); }
      zw.appendChild(charRow(''));
      if (sk === 's08' && !fail) { cps.push(charRow('ccx-cp', '#e8dcff'), charRow('ccx-cp', '#7cff4f')); zw.appendChild(cps[2]); zw.appendChild(cps[3]); }
      tx.appendChild(zw);
      sub = el('div', 'ccx-sub'); sub.style.fontSize = Math.max(9, fs * 0.2) + 'px'; sub.style.color = K.sub;
      sub.style.textShadow = '0 0 .6em ' + rgba(K.glow, 0.6); sub.textContent = subTxt; tx.appendChild(sub);
      if (whoTxt) { who = el('div', 'ccx-who'); who.style.fontSize = Math.max(9, fs * 0.19) + 'px'; who.textContent = whoTxt; tx.appendChild(who); }
      ov.appendChild(tx);
    }
    var av = o.avatar;
    if (av && av.appendChild) {
      halo = el('div', 'ccx-halo');
      var hg = el('i'), hrg = el('i', 'r');
      hg.style.boxShadow = '0 0 10px 2px ' + rgba(K.glow, 0.55) + ',0 0 24px 6px ' + rgba(K.glow, 0.28);
      hrg.style.background = 'conic-gradient(' + K.halo.join(',') + ')';
      halo.appendChild(hg); halo.appendChild(hrg);
      try { if (getComputedStyle(av).position === 'static') { av.style.position = 'relative'; restorePos = true; } } catch (e) {}
      av.appendChild(halo);
    }
    host.appendChild(ov);

    // ───────── 畫布工具 ─────────
    var PS = [], RINGS = [], SH = [];
    function base() { g.setTransform(dpr, 0, 0, dpr, 0, 0); }
    function spr(im, x, y, s, r, a, sy) {
      if (a <= 0.004 || s <= 0.2) return;
      var k = s * dpr / im.width, c = Math.cos(r) * k, sn = Math.sin(r) * k;
      g.globalAlpha = a > 1 ? 1 : a;
      g.setTransform(c, sn, -sn * sy, c * sy, x * dpr, y * dpr);
      g.drawImage(im, -im.width / 2, -im.height / 2);
    }
    function glow(col, x, y, w, h, a, big) {
      if (a <= 0.004 || w < 1) return;
      var im = sGlow(col, big);
      g.globalAlpha = a > 1 ? 1 : a;
      g.setTransform(w * dpr / im.width, 0, 0, h * dpr / im.height, x * dpr, y * dpr);
      g.drawImage(im, -im.width / 2, -im.height / 2);
    }
    function circ(x, y, r, col, a, lw) {
      if (a <= 0.004 || r <= 0) return;
      g.globalAlpha = a > 1 ? 1 : a; g.strokeStyle = col; g.lineWidth = lw;
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
    }
    function rr(x, y, w, h, r) {
      g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
    }
    function add(im, x, y, vx, vy, b, l, s, ex) {
      var p = { im: im, x: x, y: y, vx: vx, vy: vy, b: b, l: l, s: s, r: R(0, TAU), vr: 0, dr: 0, ay: 0, sw: 0, sf: 0, ph: R(0, TAU), fy: 0, tw: 0, om: 0, add: 0, a: 1, fi: 0.12, fl: 0 };
      if (ex) for (var k in ex) p[k] = ex[k];
      PS.push(p);
    }
    function upd(t, dt) {
      var j = 0;
      for (var i = 0; i < PS.length; i++) {
        var p = PS[i], age = t - p.b;
        if (age > p.l) continue;
        PS[j++] = p;
        if (age < 0) continue;
        if (p.dr) { var f = Math.exp(-p.dr * dt); p.vx *= f; p.vy *= f; }
        p.vy += p.ay * dt;
        p.x += (p.vx + (p.sw ? p.sw * Math.cos(age * p.sf + p.ph) : 0)) * dt;
        p.y += p.vy * dt;
        if (p.om) { var dx = p.x - cx, dy = p.y - cy, c = Math.cos(p.om * dt), s = Math.sin(p.om * dt); p.x = cx + dx * c - dy * s; p.y = cy + dx * s + dy * c; }
        p.r += p.vr * dt;
      }
      PS.length = j;
    }
    function drw(t, lit) {
      g.globalCompositeOperation = lit ? 'lighter' : 'source-over';
      for (var i = 0; i < PS.length; i++) {
        var p = PS[i], age = t - p.b;
        if (age < 0 || !p.add !== !lit) continue;
        var u = age / p.l, a = p.a * (p.fi ? cl(u / p.fi, 0, 1) : 1) * (1 - eio(seg(u, 0.5, 1)));
        if (p.fl && Math.random() < p.fl) a *= 0.2;
        spr(p.im, p.x, p.y, p.s * (p.tw ? 0.55 + 0.45 * Math.sin(age * p.tw + p.ph) : 1), p.r, a, p.fy ? Math.cos(age * p.fy + p.ph) : 1);
      }
    }

    // 水晶（六面雙錐）：中脊左右擺動模擬轉動
    function gem(x, y, s, t, a, cols) {
      if (s < 0.5 || a <= 0.01) return;
      var k = Math.sin(t * 2.4) * 0.42 * 0.62 * s, w = 0.62 * s, m = 0.42 * s, tp = 1.3 * s;
      var V = { T: [0, -tp], UL: [-w, -m], LL: [-w, m], B: [0, tp], LR: [w, m], UR: [w, -m], RT: [k, -m], RB: [k, m] };
      var F = [['T', 'UL', 'RT', 0, 0.9], ['T', 'RT', 'UR', 1, 0.62], ['UL', 'LL', 'RB', 'RT', 2, 0.78], ['RT', 'RB', 'LR', 'UR', 3, 0.5], ['LL', 'B', 'RB', 4, 0.58], ['RB', 'B', 'LR', 5, 0.42]];
      g.setTransform(dpr, 0, 0, dpr, x * dpr, y * dpr);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = a * 0.6; g.fillStyle = '#0c0a22';
      poly(g, [0, -tp, w, -m, w, m, 0, tp, -w, m, -w, -m]); g.fill();
      g.globalCompositeOperation = 'lighter';
      for (var i = 0; i < F.length; i++) {
        var f = F[i], q = f.length === 5 ? 3 : 4, pts = [];
        for (var j = 0; j < q; j++) pts.push(V[f[j]][0], V[f[j]][1]);
        g.globalAlpha = a * f[q + 1] * 0.8; g.fillStyle = cols[f[q]]; poly(g, pts); g.fill();
      }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = a * 0.85; g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(0.6, 0.05 * s);
      poly(g, [0, -tp, w, -m, w, m, 0, tp, -w, m, -w, -m]); g.stroke();
      g.globalAlpha = a * 0.5; g.beginPath(); g.moveTo(-w, -m); g.lineTo(w, -m); g.moveTo(-w, m); g.lineTo(w, m);
      g.moveTo(0, -tp); g.lineTo(k, -m); g.lineTo(k, m); g.lineTo(0, tp); g.stroke();
      g.globalCompositeOperation = 'lighter';
      spr(sStar('#ffffff'), x + k * 0.6 - 0.15 * s, y - 0.75 * s, s * 1.5, 0, a * (0.55 + 0.45 * Math.sin(t * 7)), 1);
    }

    // 卡牌（背面＝暗色玻璃＋銀邊；正面＝全像）
    function face(w, h, a, front, t) {
      var x = -w / 2, y = -h / 2, r = Math.min(w, h) * 0.1;
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = a; rr(x, y, w, h, r);
      var gr = g.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, front ? '#1c1e40' : '#232646'); gr.addColorStop(1, front ? '#0a0b1a' : '#0d0e1d');
      g.fillStyle = gr; g.fill();
      if (!front) {
        var sv = g.createLinearGradient(x, y, x + w, y + h);
        sv.addColorStop(0, '#f5f7fc'); sv.addColorStop(0.5, '#868ca3'); sv.addColorStop(1, '#eef1f8');
        g.strokeStyle = sv; g.lineWidth = Math.max(1, w * 0.02); g.stroke();
        g.globalAlpha = a * 0.3; g.strokeStyle = '#dfe3f2'; g.lineWidth = 0.8; rr(x + w * 0.08, y + w * 0.08, w * 0.84, h - w * 0.16, r * 0.6); g.stroke();
        var d = w * 0.14; g.globalAlpha = a * 0.6; poly(g, [0, -d * 1.3, d, 0, 0, d * 1.3, -d, 0]); g.stroke();
        for (var i = 0; i < 4; i++) { g.globalAlpha = a * 0.9; g.fillStyle = FAC[i]; g.beginPath(); g.arc(Math.cos(i * TAU / 4 - TAU / 4) * d * 2, Math.sin(i * TAU / 4 - TAU / 4) * d * 2.4, Math.max(1, w * 0.025), 0, TAU); g.fill(); }
        return;
      }
      g.save(); rr(x, y, w, h, r); g.clip();
      g.globalCompositeOperation = 'lighter';
      var o2 = (t * 0.9) % 2 - 0.5, sh = g.createLinearGradient(x + w * (o2 - 0.6), y, x + w * (o2 + 0.6), y + h);
      sh.addColorStop(0, 'rgba(255,120,160,0)'); sh.addColorStop(0.3, 'rgba(255,140,170,.26)'); sh.addColorStop(0.45, 'rgba(255,230,140,.26)');
      sh.addColorStop(0.6, 'rgba(120,255,200,.24)'); sh.addColorStop(0.75, 'rgba(120,170,255,.26)'); sh.addColorStop(1, 'rgba(190,120,255,0)');
      g.globalAlpha = a; g.fillStyle = sh; g.fillRect(x, y, w, h); g.restore();
      var an = t * 3.2, ir = g.createLinearGradient(Math.cos(an) * w / 2, Math.sin(an) * h / 2, -Math.cos(an) * w / 2, -Math.sin(an) * h / 2);
      for (var j = 0; j < RB.length; j++) ir.addColorStop(j / (RB.length - 1), RB[j]);
      g.globalCompositeOperation = 'source-over'; g.strokeStyle = ir; g.lineWidth = Math.max(1.2, w * 0.03); rr(x, y, w, h, r); g.stroke();
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * 0.3; g.lineWidth = Math.max(3, w * 0.09); g.stroke();
    }

    // ───────── 依造型準備：爆發、環境粒子、背景圖騰 ─────────
    var pal = K.pal, Rm = Math.min(W, H), q = Math.min(dpr, 1.5), MO = {};
    function burstSprite() {
      var c = pick(pal);
      switch (sk) {
        case 's02': return Math.random() < 0.7 ? [sPetal(pick(['#d94359', '#a3203f', '#ff7d92', '#7a1430'])), 0, 1] : [sStar('#f2c46e'), 1, 0];
        case 's03': return [sStar(c), 1, 0];
        case 's04': return Math.random() < 0.6 ? [sDia(pick(['#5ef0ff', '#ff5ed6', '#c9d3dc']), 1), 0, 0] : [sStar(c), 1, 0];
        case 's05': var u = (Math.random() * 4) | 0; return [sSuit(u, u < 2 ? '#f0668e' : '#fff6ea'), 0, 1];
        case 's06': return [sBubble(), 0, 0];
        case 's07': return [sSakura(pick(['#ffd0de', '#ffc0d4', '#ffe4ec'])), 0, 1];
        case 's08': return Math.random() < 0.65 ? [sShard((Math.random() * 5) | 0, pick(['#7cff4f', '#ff2a6d', '#b48cff', '#2af0ff'])), 0, 0] : [sGlyph(pick(GLY), pick(['#7cff4f', '#b48cff'])), 1, 0];
        default: return [sDia(c), 0, 0];
      }
    }
    function burst(t0, N, sp0, life) {
      for (var i = 0; i < N; i++) {
        var a = R(0, TAU), v = R(0.3, 1) * sp0 * S, b = burstSprite(), sz = R(7, 14) * S * (sk === 's06' ? 1.25 : sk === 's05' || sk === 's08' ? 1.45 : 1);
        add(b[0], cx + Math.cos(a) * 10 * S, cy + Math.sin(a) * 10 * S, Math.cos(a) * v, Math.sin(a) * v, t0, R(0.7, 1) * life, sz,
          { add: b[1], fy: b[2] ? R(3, 7) : 0, vr: R(-5, 5), dr: sk === 's06' ? 3 : 1.9, ay: sk === 's02' || sk === 's07' || sk === 's05' ? 70 * S : sk === 's06' ? -50 * S : 0, fi: 0.02, sw: b[2] ? 30 * S : 0, sf: 4 });
      }
      var sc = pick(pal);
      for (var j = 0; j < N * 0.45; j++) {
        var a2 = R(0, TAU), v2 = R(0.5, 1.2) * sp0 * S;
        add(sGlow(j % 2 ? '#ffffff' : (sc = pick(pal))), cx, cy, Math.cos(a2) * v2, Math.sin(a2) * v2, t0, R(0.35, 0.7) * life, R(5, 11) * S, { add: 1, dr: 2.6, fi: 0.02 });
      }
    }
    function ambient(t0, t1) {
      var i, b, l;
      function life(bb, a, z) { return Math.min(R(a, z), T - 0.05 - bb); }
      switch (sk) {
        case 's02':
          for (i = 0; i < 24; i++) { b = R(t0, t1); add(sPetal(pick(['#d94359', '#a3203f', '#ff7d92', '#7a1430', '#c23a55'])), R(0, W), R(-0.1, 0.35) * H, R(-10, 10) * S, R(55, 110) * S, b, life(b, 1.2, 1.8), R(9, 16) * S, { fy: R(2, 5), vr: R(-2, 2), sw: R(30, 60) * S, sf: R(1.5, 3) }); }
          break;
        case 's03':
          for (i = 0; i < 34; i++) { b = R(t0, t1); add(i % 3 ? sGlow(pick(pal)) : sStar(pick(pal)), cx + R(-0.48, 0.48) * W, cy + R(-0.3, 0.3) * H, R(-12, 12) * S, R(-18, 4) * S, b, life(b, 0.7, 1.3), (i % 3 ? R(3, 7) : R(9, 16)) * S, { add: 1, tw: R(6, 14), r: 0 }); }
          break;
        case 's04':
          for (i = 0; i < 16; i++) { b = R(t0, t1); var dir = i % 2 ? 1 : -1; add(sStreak(pick(['#5ef0ff', '#ff5ed6', '#ffffff'])), dir > 0 ? -60 * S : W + 60 * S, cy + R(-0.32, 0.32) * H, dir * R(500, 900) * S, 0, b, life(b, 0.45, 0.8), R(70, 150) * S, { add: 1, r: dir > 0 ? 0 : Math.PI, fi: 0.05 }); }
          break;
        case 's05':
          for (i = 0; i < 18; i++) { b = R(t0, t1); var u = i % 4; add(sSuit(u, u < 2 ? '#f0668e' : '#fff6ea'), R(0.05, 0.95) * W, H * R(0.6, 1.02), R(-10, 10) * S, -R(40, 80) * S, b, life(b, 1, 1.5), R(14, 22) * S, { fy: R(2, 4), vr: R(-1.5, 1.5), sw: 25 * S, sf: 2.5 }); }
          break;
        case 's06':
          for (i = 0; i < 30; i++) { b = R(t0 - 0.1, t1); add(sBubble(), R(0, W), R(0.35, 1.04) * H, 0, -R(60, 150) * S, b, life(b, 1.1, 1.7), R(5, 16) * S, { sw: R(15, 30) * S, sf: R(3, 6), r: 0, a: 0.9 }); }
          break;
        case 's07':
          for (i = 0; i < 32; i++) { b = R(t0, t1); var an = R(0, TAU), rd = R(0.16, 0.46) * Math.max(W, H); add(sSakura(pick(['#ffd0de', '#ffc0d4', '#ffe4ec', '#fff4f7'])), cx + Math.cos(an) * rd, cy + Math.sin(an) * rd * 0.8, R(-20, 20) * S, R(15, 45) * S, b, life(b, 1.1, 1.6), R(9, 15) * S, { om: R(0.5, 0.9), fy: R(2, 5), vr: R(-2, 2), sw: 20 * S, sf: 2 }); }
          break;
        case 's08':
          var cols = Math.max(8, Math.round(W / (26 * S)));
          for (i = 0; i < 40; i++) { b = R(t0, t1); add(sGlyph(pick(GLY), i % 3 ? '#7cff4f' : '#b48cff'), (((Math.random() * cols) | 0) + 0.5) * W / cols, R(-0.05, 0.45) * H, 0, R(160, 300) * S, b, life(b, 0.6, 1.1), R(14, 20) * S, { add: 1, r: 0, fl: 0.18, a: 0.85 }); }
          break;
        default:
          for (i = 0; i < 26; i++) { b = R(t0, t1); add(sStar(pick(RB)), cx + R(-0.46, 0.46) * W, cy + R(-0.28, 0.28) * H, 0, -R(8, 24) * S, b, life(b, 0.7, 1.1), R(9, 17) * S, { add: 1, tw: R(6, 12), r: 0 }); }
      }
    }
    function sparkles(t0, N) {
      for (var i = 0; i < N; i++) {
        var u = Math.random(), b = t0 + u * 0.28 + R(0, 0.06);
        add(Math.random() < 0.75 ? sStar(pick(pal)) : sGlow('#ffffff'), cx - tw / 2 + u * tw, cy + R(-0.4, 0.4) * fs, R(-20, 20) * S, -R(18, 55) * S, b, R(0.4, 0.7), R(6, 14) * S, { add: 1, tw: R(10, 18), r: 0, dr: 0.8 });
      }
    }
    function prep() {
      var D, x, i;
      if (sk === 's01') {
        D = Rm * 0.5;
        MO.img = sp('m01' + Math.round(D) + q, 2 * D * q, 2 * D * q, function (c) {
          c.scale(q, q); c.translate(D, D);
          for (i = 0; i < 14; i++) { var a = i * TAU / 14, dl = (i % 2 ? 4 : 8) * S / D; c.fillStyle = rgba(RB[i % 7], 0.55); poly(c, [0, 0, Math.cos(a - dl) * D, Math.sin(a - dl) * D, Math.cos(a + dl) * D, Math.sin(a + dl) * D]); c.fill(); }
          c.globalCompositeOperation = 'destination-in';
          var gr = c.createRadialGradient(0, 0, D * 0.1, 0, 0, D); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.3, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = gr; c.fillRect(-D, -D, 2 * D, 2 * D); c.globalCompositeOperation = 'source-over';
          c.strokeStyle = 'rgba(230,232,255,.55)'; c.lineWidth = 1; c.fillStyle = '#ffffff';
          [0.64, 0.4].forEach(function (k, j) {
            var p = []; for (var v = 0; v < 6; v++) p.push(Math.cos(v * TAU / 6 + j * TAU / 12) * D * k, Math.sin(v * TAU / 6 + j * TAU / 12) * D * k);
            poly(c, p); c.stroke(); for (v = 0; v < 12; v += 2) { c.beginPath(); c.arc(p[v], p[v + 1], 1.6, 0, TAU); c.fill(); }
          });
        });
        MO.D = D;
      } else if (sk === 's02') {
        D = Rm * 0.46;
        MO.img = sp('m02' + Math.round(D) + q, 2 * D * q, 2 * D * q, function (c) {
          c.scale(q, q); c.translate(D, D);
          var gr = c.createRadialGradient(0, 0, 0, 0, 0, D); gr.addColorStop(0, 'rgba(217,67,89,.35)'); gr.addColorStop(0.6, 'rgba(122,20,48,.18)'); gr.addColorStop(1, 'rgba(122,20,48,0)');
          c.fillStyle = gr; c.fillRect(-D, -D, 2 * D, 2 * D);
          function ring(r, a, lw) { c.globalAlpha = a; c.lineWidth = lw; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); }
          c.strokeStyle = '#f2c46e'; ring(D * 0.97, 0.75, 1.6); ring(D * 0.9, 0.5, 1); ring(D * 0.52, 0.6, 1.2); ring(D * 0.3, 0.5, 1); ring(D * 0.12, 0.7, 1.2);
          for (i = 0; i < 12; i++) {
            var a = i * TAU / 12;
            c.save(); c.rotate(a);
            c.globalAlpha = 0.5; c.beginPath(); c.moveTo(D * 0.12, 0); c.lineTo(D * 0.52, 0); c.stroke();
            c.save(); c.translate(D * 0.71, 0); c.scale(D * 0.18, D * 0.075); c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.restore();
            c.globalAlpha = 0.34; c.fillStyle = i % 2 ? '#d94359' : '#8a1838'; c.fill(); c.globalAlpha = 0.7; c.lineWidth = 1.1; c.stroke();
            c.save(); c.rotate(TAU / 24); c.translate(D * 0.32, 0); c.scale(D * 0.17, D * 0.05); c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.restore();
            c.globalAlpha = 0.28; c.fillStyle = '#ff8fa0'; c.fill(); c.globalAlpha = 0.5; c.lineWidth = 0.9; c.stroke();
            c.save(); c.rotate(TAU / 24); c.globalAlpha = 0.6; c.beginPath(); c.arc(D * 0.9, 0, D * 0.045, 0, TAU); c.stroke(); c.restore();
            c.restore();
          }
        });
        MO.D = D;
      } else if (sk === 's03') {
        D = Rm * 0.5;
        MO.img = sp('m03' + Math.round(D) + q, 2 * D * q, 2 * D * q, function (c) {
          c.scale(q, q); c.translate(D, D);
          var gr = c.createRadialGradient(0, 0, 0, 0, 0, D * 0.3); gr.addColorStop(0, 'rgba(255,255,255,.7)'); gr.addColorStop(0.3, 'rgba(169,155,245,.35)'); gr.addColorStop(1, 'rgba(90,100,216,0)');
          c.fillStyle = gr; c.fillRect(-D, -D, 2 * D, 2 * D);
          for (i = 0; i < 1500; i++) {
            var u = Math.pow(Math.random(), 0.8), th = (i & 1) * Math.PI + u * TAU * 1.25, r = D * (0.05 + 0.92 * u), sc = (1 - u * 0.5) * D * 0.08;
            var px = Math.cos(th) * r + (Math.random() + Math.random() - 1) * sc, py = Math.sin(th) * r + (Math.random() + Math.random() - 1) * sc, z = R(0.8, 2.3) * (1.2 - u * 0.5);
            c.globalAlpha = (1 - u * 0.7) * R(0.35, 1); c.fillStyle = pick(['#ffffff', '#d8d2ff', '#a99bf5', '#9fc0ff']); c.fillRect(px, py, z, z);
          }
        });
        MO.D = D;
        var rx = Math.max(tw * 0.66, W * 0.36), ry = Math.max(fs * 1.7, H * 0.16);
        MO.pts = []; for (i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * TAU / 10 + R(-0.28, 0.28), k2 = R(0.74, 1.2); MO.pts.push([cx + Math.cos(a) * rx * k2, cy + Math.sin(a) * ry * k2 * 1.1, R(0, TAU)]); }
        MO.ln = []; for (i = 0; i < 10; i++) MO.ln.push([i, (i + 1) % 10]);
        for (i = 1; i < 10; i += 3) { var a3 = -Math.PI / 2 + i * TAU / 10; MO.pts.push([cx + Math.cos(a3) * rx * 1.35, cy + Math.sin(a3) * ry * 1.6, R(0, TAU)]); MO.ln.push([i, MO.pts.length - 1]); }
      } else if (sk === 's06') {
        MO.je = [[0.17, 0.7, 64, 40], [0.83, 0.79, 50, 52], [0.5, 0.97, 80, 46]].map(function (j) { return { x: j[0] * W, y: j[1] * H, s: j[2] * S, v: j[3] * S, ph: R(0, TAU) }; });
        MO.cg = g.createLinearGradient(0, 0, 0, H * 0.85); MO.cg.addColorStop(0, 'rgba(140,225,255,.16)'); MO.cg.addColorStop(1, 'rgba(140,225,255,0)');
      } else if (sk === 's04') {
        x = cvs(4, 4); var c4 = x.getContext('2d'); c4.fillStyle = 'rgba(160,230,255,.5)'; c4.fillRect(0, 0, 4, 1);
        MO.pat = g.createPattern(x, 'repeat');
      } else if (sk === 's08') {
        MO.ev = []; for (i = 0; i < 16; i++) MO.ev.push({ t: R(0.62, T - 0.3), d: R(0.04, 0.12), y: R(0, H), h: R(2, 16) * S, x: R(-0.2, 0.8) * W, w: R(0.2, 0.9) * W, c: pick(['#7cff4f', '#b48cff', '#ff2a6d', '#2af0ff']), a: R(0.12, 0.35) });
      }
      RINGS = []; for (i = 0; i < 6; i++) { var gp = []; for (var j = 0; j < 6; j++) gp.push(R(0, 0.5), R(0.5, 0.9)); RINGS.push(gp); }
    }
    function rotImg(im, D, x, y, rot, sy, a, tilt) {
      if (a <= 0.004) return;
      var k = dpr / q, c = Math.cos(rot), s = Math.sin(rot), ct = Math.cos(tilt || 0), st = Math.sin(tilt || 0);
      var A = c * k, B = s * sy * k, C = -s * k, Dd = c * sy * k;   // 先轉再壓扁，最後整體傾斜
      g.globalAlpha = a > 1 ? 1 : a;
      g.setTransform(ct * A - st * B, st * A + ct * B, ct * C - st * Dd, st * C + ct * Dd, x * dpr, y * dpr);
      g.drawImage(im, -D * q, -D * q);
    }
    function motif(t, a, u) {
      if (a <= 0.004) return;
      a *= K.ma;
      var i, j, x, y;
      switch (sk) {
        case 's01': g.globalCompositeOperation = 'lighter'; rotImg(MO.img, MO.D, cx, cy, t * 0.16, 1, a * 0.7, 0); break;
        case 's02': g.globalCompositeOperation = 'lighter'; rotImg(MO.img, MO.D, cx, cy, t * 0.06, 1, a * (0.8 + 0.2 * eo(u)), 0); break;
        case 's03':
          g.globalCompositeOperation = 'lighter'; rotImg(MO.img, MO.D, cx, cy, t * 0.3, 0.5, a, -0.3); rotImg(MO.img, MO.D, cx, cy, t * 0.3 + 2, 0.5, a * 0.5, -0.3);
          base(); g.strokeStyle = '#d9d6ff'; g.lineWidth = 0.9 * S;
          for (i = 0; i < MO.ln.length; i++) {
            var p = eo(seg(t, (short ? 0.08 : 0.72) + i * (short ? 0.02 : 0.05), (short ? 0.22 : 0.98) + i * (short ? 0.02 : 0.05))); if (p <= 0) continue;
            var A = MO.pts[MO.ln[i][0]], B = MO.pts[MO.ln[i][1]];
            g.globalAlpha = a * 0.5; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(lerp(A[0], B[0], p), lerp(A[1], B[1], p)); g.stroke();
          }
          for (i = 0; i < MO.pts.length; i++) { var P = MO.pts[i], tw2 = 0.6 + 0.4 * Math.sin(t * 9 + P[2]); spr(sStar(i % 3 ? '#ffffff' : '#a99bf5'), P[0], P[1], 13 * S * tw2, 0, a, 1); }
          break;
        case 's04':
          g.globalCompositeOperation = 'source-over'; base(); g.globalAlpha = a * 0.12; g.fillStyle = MO.pat; g.fillRect(0, 0, W, H);
          g.globalCompositeOperation = 'lighter';
          var cols = ['#5ef0ff', '#ff5ed6', '#ffffff'], offs = [-1.45, 1.55, 2.05];
          for (j = 0; j < 3; j++) {
            var xc = W * (-0.2 + 1.4 * ((t * 0.55 + j * 0.33) % 1)), y0 = cy + offs[j] * fs * (j === 0 ? 1 : 0.85);
            g.globalAlpha = a * (j === 2 ? 0.45 : 0.75); g.strokeStyle = cols[j]; g.lineWidth = (j === 2 ? 0.8 : 1.2) * S; g.beginPath();
            for (x = 0; x <= W + 6; x += 6) {
              var e = Math.exp(-Math.pow((x - xc) / (W * 0.22), 2)), amp = (8 + 10 * e) * S * (0.25 + 0.75 * e);
              y = y0 + Math.sin(x * 0.07 / S + t * 13 + j * 2) * amp + Math.sin(x * 0.31 / S + t * 37) * amp * 0.18;
              if (x) g.lineTo(x, y); else g.moveTo(x, y);
            }
            g.stroke();
          }
          var rx2 = Math.min(W * 0.46, tw * 0.62 + fs * 0.9), ry2 = fs * 0.95, an = t * 2.2;
          var gr = g.createLinearGradient(cx + Math.cos(an) * rx2, cy + Math.sin(an) * ry2, cx - Math.cos(an) * rx2, cy - Math.sin(an) * ry2);
          gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.3, '#5ef0ff'); gr.addColorStop(0.5, '#6b7686'); gr.addColorStop(0.7, '#ff5ed6'); gr.addColorStop(1, '#ffffff');
          g.globalCompositeOperation = 'source-over'; g.globalAlpha = a * 0.55; g.strokeStyle = gr; g.lineWidth = 2.4 * S;
          g.beginPath(); g.ellipse(cx, cy, rx2, ry2, -0.1, 0, TAU); g.stroke();
          g.globalAlpha = a * 0.3; g.lineWidth = 0.8 * S; g.beginPath(); g.ellipse(cx, cy, rx2 * 1.08, ry2 * 1.18, -0.1, 0, TAU); g.stroke();
          for (j = 0; j < 2; j++) {
            var sw = seg(t, short ? 0.05 + j * 0.3 : 0.66 + j * 0.85, short ? 0.4 + j * 0.3 : 1.26 + j * 0.85); if (sw <= 0 || sw >= 1) continue;
            var by = j ? H * (1 - eio(sw)) : H * eio(sw), bh = 70 * S, sg = g.createLinearGradient(0, by - bh, 0, by + bh);
            sg.addColorStop(0, 'rgba(94,240,255,0)'); sg.addColorStop(0.5, 'rgba(210,250,255,.4)'); sg.addColorStop(1, 'rgba(255,94,214,0)');
            g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * Math.sin(sw * Math.PI); g.fillStyle = sg; g.fillRect(0, by - bh, W, bh * 2);
          }
          break;
        case 's05':
          g.globalCompositeOperation = 'source-over';
          for (j = 0; j < 2; j++) {   // 緞帶：沿貝茲曲線、寬度帶正負號 → 翻面扭轉
            var y1 = cy + (j ? 1.95 : -1.8) * fs, ph = t * 1.6 + j * 2, rv = eo(seg(u, 0.02, 0.4)), Q = [];
            var X = [-W * 0.1, W * 0.3, W * 0.6, W * 1.1], Y = [y1 + 30 * S * (j ? -1 : 1), y1 + Math.sin(ph) * 40 * S, y1 - Math.cos(ph) * 40 * S, y1 + 20 * S * (j ? 1 : -1)];
            for (i = 0; i <= 30 * rv; i++) {
              var s1 = i / 30, m1 = 1 - s1, b0 = m1 * m1 * m1, b1 = 3 * m1 * m1 * s1, b2 = 3 * m1 * s1 * s1, b3 = s1 * s1 * s1;
              var dx = 3 * m1 * m1 * (X[1] - X[0]) + 6 * m1 * s1 * (X[2] - X[1]) + 3 * s1 * s1 * (X[3] - X[2]), dy = 3 * m1 * m1 * (Y[1] - Y[0]) + 6 * m1 * s1 * (Y[2] - Y[1]) + 3 * s1 * s1 * (Y[3] - Y[2]), dl = Math.sqrt(dx * dx + dy * dy) || 1;
              Q.push([b0 * X[0] + b1 * X[1] + b2 * X[2] + b3 * X[3], b0 * Y[0] + b1 * Y[1] + b2 * Y[2] + b3 * Y[3], -dy / dl, dx / dl, 6 * S * Math.cos(s1 * 8 + t * 2.4 + j * 1.3)]);
            }
            base(); g.globalCompositeOperation = 'source-over';
            for (i = 0; i < Q.length - 1; i++) {
              var A = Q[i], B = Q[i + 1];
              g.globalAlpha = a * (0.35 + 0.4 * Math.abs(A[4]) / (6 * S)); g.fillStyle = A[4] > 0 ? '#ffc6da' : '#d4809f';
              poly(g, [A[0] + A[2] * A[4], A[1] + A[3] * A[4], B[0] + B[2] * B[4], B[1] + B[3] * B[4], B[0] - B[2] * B[4], B[1] - B[3] * B[4], A[0] - A[2] * A[4], A[1] - A[3] * A[4]]); g.fill();
            }
            g.globalAlpha = a * 0.45; g.strokeStyle = '#fff3d6'; g.lineWidth = 0.8 * S; g.beginPath();
            for (i = 0; i < Q.length; i++) { var E = Q[i]; if (i) g.lineTo(E[0] + E[2] * E[4], E[1] + E[3] * E[4]); else g.moveTo(E[0] + E[2] * E[4], E[1] + E[3] * E[4]); }
            g.stroke();
          }
          var hu = seg(u, 0.08, 0.92); if (hu > 0 && hu < 1) {
            var hp = (hu * 3) % 1, rx3 = lerp(-0.14, 1.14, hu) * W, ry3 = H * 0.8 - Math.sin(hp * Math.PI) * 46 * S, sq = 1 - 0.12 * Math.max(0, 1 - Math.min(hp, 1 - hp) * 9);
            g.globalCompositeOperation = 'lighter'; glow('#ff9cc0', rx3, ry3, 150 * S, 110 * S, a * 0.45);
            g.globalCompositeOperation = 'source-over'; spr(sRabbit(), rx3, ry3, 88 * S, (hp - 0.5) * 0.5, a * 0.95, sq);
          }
          break;
        case 's06':
          g.globalCompositeOperation = 'lighter'; base(); g.fillStyle = MO.cg;
          for (j = 0; j < 4; j++) {
            x = W * (0.15 + j * 0.24) + Math.sin(t * 0.8 + j) * 20 * S;
            g.globalAlpha = a * 0.4; poly(g, [x - 16 * S, 0, x + 16 * S, 0, x + 70 * S + j * 10 * S, H * 0.85, x - 40 * S, H * 0.85]); g.fill();
            g.globalAlpha = a * 0.45; poly(g, [x - 6 * S, 0, x + 6 * S, 0, x + 40 * S + j * 10 * S, H * 0.85, x - 14 * S, H * 0.85]); g.fill();
          }
          for (j = 0; j < MO.je.length; j++) {
            var J = MO.je[j], jx = J.x + Math.sin(t * 1.3 + J.ph) * 14 * S, jy = J.y - J.v * t - 6 * S * Math.sin(t * 4 + J.ph), pl = Math.sin(t * 4 + J.ph);
            base(); g.globalAlpha = a * 0.4; g.strokeStyle = '#bff0ff'; g.lineWidth = 1 * S;
            for (i = 0; i < 5; i++) {
              var x0 = jx + (i - 2) * J.s * 0.17; g.beginPath(); g.moveTo(x0, jy + J.s * 0.2);
              for (var kk = 1; kk <= 8; kk++) g.lineTo(x0 + Math.sin(t * 3 + kk * 0.7 + i) * kk * 1.3 * S, jy + J.s * 0.2 + kk * J.s * 0.14);
              g.stroke();
            }
            glow('#43c6d8', jx, jy, J.s * 1.8, J.s * 1.5, a * 0.25); spr(sJelly('#43c6d8'), jx, jy, J.s * (1 - 0.06 * pl), 0, a, 1 + 0.12 * pl);
          }
          break;
        case 's07':
          var mr = Math.min(W * 0.32, fs * 1.85, H * 0.3), mx = cx, my = Math.max(cy - fs * 1.3, mr * 0.85);
          g.globalCompositeOperation = 'lighter'; glow('#ffb0c8', mx, my, mr * 3.4, mr * 3.4, a * 0.3, 1);
          spr(sMoon(), mx, my, mr * 2.56, 0, a * 0.78, 1);
          base(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = a * 0.92; g.strokeStyle = '#1b0f1c'; g.lineCap = 'round';
          g.lineWidth = 4 * S; g.beginPath(); g.moveTo(W + 10, my - mr * 1.05); g.bezierCurveTo(mx + mr * 1.2, my - mr * 0.75, mx + mr * 0.6, my - mr * 0.15, mx - mr * 0.35, my + mr * 0.02); g.stroke();
          g.lineWidth = 2 * S; g.beginPath(); g.moveTo(mx + mr * 0.78, my - mr * 0.52); g.quadraticCurveTo(mx + mr * 0.5, my - mr * 0.88, mx + mr * 0.12, my - mr * 0.98); g.stroke();
          g.lineWidth = 1.6 * S; g.beginPath(); g.moveTo(mx + mr * 0.22, my - mr * 0.14); g.quadraticCurveTo(mx + mr * 0.02, my + mr * 0.22, mx - mr * 0.18, my + mr * 0.36); g.stroke();
          g.lineCap = 'butt';
          var FL = [[0.12, -0.98, 1], [0.5, -0.8, 0.8], [0.78, -0.52, 0.9], [-0.35, 0.02, 1.1], [0.05, -0.33, 0.7], [-0.18, 0.36, 0.85], [1.05, -0.78, 0.75]];
          for (i = 0; i < FL.length; i++) {
            var fx2 = mx + FL[i][0] * mr, fy2 = my + FL[i][1] * mr, fz = 14 * S * FL[i][2] * eb(seg(u, 0.05 + i * 0.03, 0.25 + i * 0.03));
            for (j = 0; j < 5; j++) spr(sSakura('#ffd3e1'), fx2 + Math.cos(j * TAU / 5 + i) * fz * 0.34, fy2 + Math.sin(j * TAU / 5 + i) * fz * 0.34, fz * 0.62, j * TAU / 5 + i + Math.PI / 2, a, 1);
          }
          break;
        case 's08':
          base(); g.globalCompositeOperation = 'lighter';
          for (i = 0; i < MO.ev.length; i++) { var E = MO.ev[i]; if (t < E.t || t > E.t + E.d) continue; g.globalAlpha = a * E.a; g.fillStyle = E.c; g.fillRect(E.x + R(-8, 8) * S, E.y, E.w, E.h); }
          if (Math.random() < 0.3) { g.globalAlpha = a * 0.25; g.fillStyle = '#b48cff'; g.fillRect(0, R(0, H), W, R(1, 3) * S); }
          break;
      }
    }
    // 光環衝擊波
    function ring(r, p, a, k) {
      var lw, i;
      g.globalCompositeOperation = 'lighter'; base();
      switch (K.ring || 'grey') {
        case 'prism': lw = (2.4 * (1 - p) + 0.5) * S; circ(cx, cy, r - 2.4 * S, '#ff6b8b', a, lw); circ(cx, cy, r, '#7dffc0', a, lw); circ(cx, cy, r + 2.4 * S, '#7aa8ff', a, lw); circ(cx, cy, r, '#ffffff', a * 0.1, 12 * S * (1 - p)); break;
        case 'rose': lw = (2 * (1 - p) + 0.5) * S; circ(cx, cy, r, '#f2c46e', a, lw); circ(cx, cy, r - 6 * S, '#d94359', a * 0.8, lw); g.setLineDash([2 * S, 7 * S]); circ(cx, cy, r + 7 * S, '#ffd9b0', a * 0.7, 1.6 * S); g.setLineDash([]); break;
        case 'star': circ(cx, cy, r, '#ffffff', a * 0.9, (1.6 * (1 - p) + 0.4) * S); circ(cx, cy, r - 5 * S, '#a99bf5', a * 0.7, 2 * S * (1 - p) + 0.5); g.setLineDash([1.5 * S, 9 * S]); circ(cx, cy, r + 9 * S, '#cfe3ff', a * 0.8, 1.6 * S); g.setLineDash([]); break;
        case 'chrome': lw = (2.2 * (1 - p) + 0.5) * S; circ(cx - 2 * S, cy, r, '#5ef0ff', a * 0.8, lw); circ(cx + 2 * S, cy, r, '#ff5ed6', a * 0.8, lw); circ(cx, cy, r, '#ffffff', a, lw * 0.7); break;
        case 'ribbon': circ(cx, cy, r, '#f7a9c6', a, (2.4 * (1 - p) + 0.6) * S); g.setLineDash([3 * S, 6 * S]); circ(cx, cy, r - 7 * S, '#f2cf7a', a * 0.8, 1.6 * S); g.setLineDash([]); circ(cx, cy, r, '#ffffff', a * 0.12, 10 * S * (1 - p)); break;
        case 'ripple': for (i = 0; i < 3; i++) circ(cx, cy, r - i * 9 * S, '#bff4ff', a * (0.5 - i * 0.13), 1.2 * S); break;
        case 'halo': circ(cx, cy, r, '#ffb0c8', a * 0.16, 16 * S * (1 - p * 0.5)); circ(cx, cy, r, '#fff0f5', a * 0.8, 1.2 * S); break;
        case 'glitch':
          var G = RINGS[k % RINGS.length], cs = ['#ff2a6d', '#2af0ff', '#b48cff'], dx = [-3, 3, 0];
          for (var c = 0; c < 3; c++) {
            g.globalAlpha = a * 0.8; g.strokeStyle = cs[c]; g.lineWidth = 2 * S;
            for (i = 0; i < 6; i++) { var s0 = i * TAU / 6 + G[i * 2]; g.beginPath(); g.arc(cx + dx[c] * S, cy, r, s0, s0 + TAU / 6 * G[i * 2 + 1]); g.stroke(); }
          }
          break;
        default: circ(cx, cy, r, '#e2e4ea', a * 0.6, 1.4 * S);
      }
    }
    function waves(t, t0, N, gap, dur, rmax) {
      var slow = K.ring === 'ripple';
      for (var k = 0; k < N; k++) {
        var p = seg(t, t0 + k * gap, t0 + k * gap + dur * (slow ? 1.3 : 1));
        if (p <= 0 || p >= 1) continue;
        ring(14 * S + (rmax * (slow ? 0.75 : 1) - 14 * S) * (slow ? Math.sin(p * Math.PI / 2) : eo(p)), p, Math.pow(1 - p, 1.3) * (slow ? 0.9 : 1), k);
      }
    }
    function streak(a, y) {
      if (a <= 0.01) return;
      g.globalCompositeOperation = 'lighter'; base();
      var gr = g.createLinearGradient(0, 0, W, 0);
      gr.addColorStop(0, rgba(K.glow, 0)); gr.addColorStop(0.35, rgba(K.glow, 0.5)); gr.addColorStop(0.5, 'rgba(255,255,255,.95)'); gr.addColorStop(0.65, rgba(K.glow, 0.5)); gr.addColorStop(1, rgba(K.glow, 0));
      g.fillStyle = gr; g.globalAlpha = a; g.fillRect(0, y - 0.8 * S, W, 1.6 * S);
      g.globalAlpha = a * 0.16; g.fillRect(0, y - 10 * S, W, 20 * S);
    }

    // 卡牌位置（從 from 升起到中央）
    var fr = loc(o.from), sx0 = fr ? fr.x : cx, sy0 = fr ? fr.y : cy + 40 * S;
    var CW = 76 * S, CH = 106 * S, cs0 = fr ? cl(fr.w / CW, 0.4, 1.3) : 0.6;
    function cardAt(t) { var p = eo(seg(t, 0, 0.42)); return [lerp(sx0, cx, p), lerp(sy0, cy, p) - Math.sin(p * Math.PI) * 26 * S, lerp(cs0, 1, p)]; }
    var toH = loc(o.toHand), tx0 = toH ? toH.x : cx, ty0 = toH ? toH.y : H - 40 * S;

    // ───────── 時間軸 ─────────
    function drawFull(t, dt) {
      var c = cardAt(t), i;
      motif(t, eo(seg(t, 0.6, 1.15)) * (1 - eio(seg(t, 1.9, 2.5))), seg(t, 0.6, 2.5));
      var ha = eo(seg(t, 0.95, 1.4)) * (1 - eio(seg(t, 1.85, 2.45)));
      g.globalCompositeOperation = 'source-over'; glow('#04030a', cx, cy, tw * 1.6 + fs * 2, fs * 3.4, ha * 0.55, 1);   // 文字底下先壓暗，再打光
      g.globalCompositeOperation = 'lighter'; glow(K.glow, cx, cy, tw * 1.9 + fs * 2, fs * 3.6, ha * 0.4, 1);
      waves(t, 0.65, K.ring === 'ripple' ? 5 : 3, K.ring === 'ripple' ? 0.12 : 0.11, 0.95, Math.sqrt(W * W + H * H) * 0.62);
      var fa2 = seg(t, 0.28, 0.5); if (fa2 > 0 && fa2 < 1) { g.globalCompositeOperation = 'lighter'; glow('#ffffff', c[0], c[1], (20 + 110 * eo(fa2)) * S, (20 + 110 * eo(fa2)) * S, 0.9 * (1 - fa2)); }
      // 卡牌翻轉
      var ca = seg(t, 0, 0.1) * (1 - eo(seg(t, 0.86, 1.2)));
      if (ca > 0.01) {
        var fl = eio(seg(t, 0.3, 0.62)), fx = Math.cos(fl * Math.PI), sc = c[2] * (1 + 0.1 * seg(t, 0.62, 1.2));
        g.setTransform(dpr * sc * Math.max(0.02, Math.abs(fx)), 0, 0, dpr * sc * (1 + 0.06 * Math.sin(fl * Math.PI)), c[0] * dpr, c[1] * dpr);
        face(CW, CH, ca, fx < 0, t);
        if (fl > 0 && fl < 1) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.3 * Math.sin(fl * Math.PI); g.fillStyle = '#ffffff'; rr(-CW / 2, -CH / 2, CW, CH, CW * 0.1); g.fill(); }
      }
      // 四色光球匯聚
      if (t < 0.36) {
        for (i = 0; i < 4; i++) {
          for (var j = 5; j >= 0; j--) {
            var tt = t - j * 0.016, p = seg(tt, 0, 0.32); if (tt < 0) continue;
            var cc = cardAt(tt), an = i * TAU / 4 - TAU / 8 + p * p * 2.4, rad = 150 * S * Math.cos(p * Math.PI / 2);
            var ox = cc[0] + Math.cos(an) * rad, oy = cc[1] + Math.sin(an) * rad, fa = seg(t, 0, 0.08) * (1 - seg(t, 0.3, 0.36));
            g.globalCompositeOperation = 'lighter';
            glow(FAC[i], ox, oy, (j ? 22 - j * 2.5 : 34) * S, (j ? 22 - j * 2.5 : 34) * S, fa * (j ? 0.4 * (1 - j / 6) : 0.95));
            if (!j) glow('#ffffff', ox, oy, 9 * S, 9 * S, fa);
          }
        }
      }
      // 水晶
      if (t > 0.38 && t < 1.25) {
        var cs = 20 * S * eb(seg(t, 0.4, 0.66)) * (1 + 0.3 * eo(seg(t, 0.62, 0.8))) * (1 - eio(seg(t, 0.98, 1.2))), cga = seg(t, 0.4, 0.5);
        g.globalCompositeOperation = 'lighter'; glow(K.glow, cx, cy, cs * 8, cs * 8, cga * 0.7); glow('#ffffff', cx, cy, cs * 3, cs * 3, cga * 0.35);
        gem(cx, cy, cs, t, cga, K.cry);
      }
      var bl = seg(t, 0.64, 1.1); if (bl > 0 && bl < 1) { g.globalCompositeOperation = 'lighter'; glow(K.glow, cx, cy, (40 + 280 * eo(bl)) * S, (40 + 280 * eo(bl)) * S, 0.85 * (1 - bl), 1); glow('#ffffff', cx, cy, (20 + 90 * eo(bl)) * S, (20 + 90 * eo(bl)) * S, 0.9 * (1 - eo(bl))); }
      var cf = seg(t, 1.0, 1.3); if (cf > 0 && cf < 1) { g.globalCompositeOperation = 'lighter'; glow('#ffffff', cx, cy, tw * 1.3 * eo(cf), fs * 1.4 * eo(cf), 0.5 * (1 - cf)); }
      streak(Math.sin(seg(t, 0.64, 1.05) * Math.PI) * 0.9, cy);
      streak(Math.sin(seg(t, 1.12, 1.9) * Math.PI) * 0.35, cy + fs * 0.62);
      if (parts) { upd(t, dt); drw(t, 0); drw(t, 1); }
    }
    function drawShort(t, dt) {
      motif(t, 0.7 * eo(seg(t, 0.04, 0.25)) * (1 - eio(seg(t, 0.5, 0.78))), seg(t, 0.04, 0.78));
      var ha = eo(seg(t, 0.08, 0.25)) * (1 - eio(seg(t, 0.5, 0.78)));
      g.globalCompositeOperation = 'source-over'; glow('#04030a', cx, cy, tw * 1.6 + fs * 2, fs * 3.4, ha * 0.5, 1);
      g.globalCompositeOperation = 'lighter'; glow(K.glow, cx, cy, tw * 1.9 + fs * 2, fs * 3.6, ha * 0.4, 1);
      waves(t, 0.05, K.ring === 'ripple' ? 2 : 1, 0.1, 0.62, Math.sqrt(W * W + H * H) * 0.6);
      var cs = 20 * S * eb(seg(t, 0, 0.14)) * (1 - eio(seg(t, 0.14, 0.3)));
      if (cs > 0.5) { glow(K.glow, cx, cy, cs * 8, cs * 8, 0.7); gem(cx, cy, cs, t + 0.6, 1, K.cry); }
      var bl = seg(t, 0.05, 0.45); if (bl > 0 && bl < 1) { g.globalCompositeOperation = 'lighter'; glow(K.glow, cx, cy, (40 + 240 * eo(bl)) * S, (40 + 240 * eo(bl)) * S, 0.85 * (1 - bl), 1); glow('#ffffff', cx, cy, (20 + 80 * eo(bl)) * S, (20 + 80 * eo(bl)) * S, 0.9 * (1 - eo(bl))); }
      streak(Math.sin(seg(t, 0.05, 0.42) * Math.PI) * 0.85, cy);
      if (parts) { upd(t, dt); drw(t, 0); drw(t, 1); }
    }
    // 失效：水晶裂開碎掉、懲罰牌飛走
    var CR = [], SHN = 0, tShat = short ? 0.24 : 0.6, tCard = short ? 0.3 : 0.78, gapC = short ? 0.1 : 0.15, durC = short ? 0.38 : 0.55;
    if (fail) {
      for (var ci = 0; ci < 7; ci++) {
        var ang = ci * TAU / 7 + R(-0.3, 0.3), pts = [R(-0.08, 0.08), R(-0.12, 0.12)];
        for (var cj = 1; cj < 5; cj++) { ang += R(-0.55, 0.55); var ln = R(0.22, 0.36); pts.push(cl(pts[cj * 2 - 2] + Math.cos(ang) * ln * 0.7, -0.6, 0.6), cl(pts[cj * 2 - 1] + Math.sin(ang) * ln * 1.1, -1.2, 1.2)); }
        CR.push(pts);
      }
    }
    function shatter(t0) {
      var cs = 34 * S, N = parts ? 26 : 9;
      for (var i = 0; i < N; i++) {
        var px = R(-0.55, 0.55) * cs, py = R(-1.1, 1.1) * cs, v = [], k = 3 + (Math.random() < 0.4 ? 1 : 0), z = R(0.25, 0.6) * cs * (parts ? 1 : 1.5);
        for (var j = 0; j < k; j++) { var a = (j / k) * TAU + R(-0.4, 0.4); v.push(Math.cos(a) * z, Math.sin(a) * z); }
        var d = Math.sqrt(px * px + py * py) || 1, sp0 = R(140, 420) * S;
        SH.push({ x: cx + px, y: cy + py, vx: px / d * sp0, vy: py / d * sp0 - R(60, 220) * S, r: R(0, TAU), vr: R(-8, 8), v: v, b: t0, l: R(0.75, 1.05), c: pick(K.cry) });
      }
      if (parts) for (var m = 0; m < 16; m++) { var an = R(0, TAU), sv = R(100, 300) * S; add(sGlow('#e2e4ea'), cx, cy, Math.cos(an) * sv, Math.sin(an) * sv, t0, R(0.3, 0.6), R(4, 9) * S, { add: 1, dr: 2.5, fi: 0.02 }); }
    }
    function drawFail(t, dt) {
      var cs = 34 * S * eb(seg(t, 0, short ? 0.1 : 0.25)), i, j;
      if (t < tShat) {
        var jit = Math.sin(t * 90) * 2.2 * S * seg(t, short ? 0.06 : 0.25, tShat), gx = cx + jit;
        g.globalCompositeOperation = 'lighter'; glow('#c9ccd6', gx, cy, cs * 6, cs * 6, 0.45 + 0.3 * seg(t, 0.3, tShat));
        gem(gx, cy, cs, 0.4, 1, K.cry);
        var pr = seg(t, short ? 0.06 : 0.2, tShat - 0.02) * 4;
        g.setTransform(dpr, 0, 0, dpr, gx * dpr, cy * dpr); g.lineCap = 'round';
        for (j = 0; j < 2; j++) {
          g.globalCompositeOperation = j ? 'source-over' : 'lighter'; g.globalAlpha = j ? 0.95 : 0.4; g.strokeStyle = '#ffffff'; g.lineWidth = (j ? 1.2 : 4) * S;
          for (i = 0; i < CR.length; i++) {
            var P = CR[i], m = Math.min(4, pr); if (m <= 0) continue;
            g.beginPath(); g.moveTo(P[0] * cs, P[1] * cs);
            for (var k = 1; k <= Math.ceil(m); k++) { var f = Math.min(1, m - k + 1); g.lineTo(lerp(P[k * 2 - 2], P[k * 2], f) * cs, lerp(P[k * 2 - 1], P[k * 2 + 1], f) * cs); }
            g.stroke();
          }
        }
        g.lineCap = 'butt';
      } else if (!SHN) { SHN = 1; shatter(tShat); }
      var fl = seg(t, tShat, tShat + 0.25); if (fl > 0 && fl < 1) { g.globalCompositeOperation = 'lighter'; glow('#e2e4ea', cx, cy, (30 + 170 * eo(fl)) * S, (30 + 170 * eo(fl)) * S, 0.7 * (1 - fl), 1); }
      var rp = seg(t, tShat, tShat + 0.55); if (rp > 0 && rp < 1) { g.globalCompositeOperation = 'lighter'; base(); circ(cx, cy, 20 * S + 200 * S * eo(rp), '#e2e4ea', 0.45 * (1 - rp), 1.2 * S); }
      // 碎片
      for (i = 0; i < SH.length; i++) {
        var s = SH[i], age = t - s.b; if (age < 0 || age > s.l) continue;
        var ff = Math.exp(-1.2 * dt); s.vx *= ff; s.vy = s.vy * ff + 720 * S * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.r += s.vr * dt;
        var al = 1 - eio(seg(age / s.l, 0.4, 1)), co = Math.cos(s.r) * dpr, si = Math.sin(s.r) * dpr;
        g.setTransform(co, si, -si, co, s.x * dpr, s.y * dpr); g.globalCompositeOperation = 'source-over';
        poly(g, s.v); g.globalAlpha = al * 0.5; g.fillStyle = s.c; g.fill();
        g.globalAlpha = al; g.strokeStyle = '#ffffff'; g.lineWidth = 1 * S; g.stroke();
      }
      if (parts) { upd(t, dt); drw(t, 1); }
      // 懲罰牌
      var x0 = cx, y0 = cy + fs * 0.2, w = 44 * S, h = 62 * S;
      for (i = 0; i < nCards; i++) {
        var p = seg(t, tCard + i * gapC, tCard + i * gapC + durC); if (p <= 0 || p >= 1) continue;
        var u = eio(p), mx = (x0 + tx0) / 2 + (tx0 > x0 ? -30 : 30) * S, my = Math.min(y0, ty0) - 90 * S;
        var px2 = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * mx + u * u * tx0, py2 = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * my + u * u * ty0;
        var rot = Math.sin(u * Math.PI) * 0.35 * (i % 2 ? 1 : -1) + u * 0.12, sc = 1 - 0.38 * u, a = seg(p, 0, 0.1) * (1 - seg(p, 0.82, 1));
        g.globalCompositeOperation = 'lighter'; glow('#c9ccd6', px2, py2, w * 2 * sc, h * 1.6 * sc, a * 0.3);
        var c2 = Math.cos(rot) * dpr * sc, s2 = Math.sin(rot) * dpr * sc;
        g.setTransform(c2, s2, -s2, c2, px2 * dpr, py2 * dpr); face(w, h, a, false, t);
      }
    }

    // ───────── DOM 文字動畫 ─────────
    var shift0 = 0;
    function textFrame(t) {
      var i, c, p, q2, op, y, sc, x = 0, vis = 0, flow = fs * 1.2 * t;
      var sw = fail ? seg(t, short ? 0.2 : 0.66, short ? 0.55 : 1.25) : short ? seg(t, 0.12, 0.5) : seg(t, 1.15, 1.9);
      var shine = -P5 * 0.5 - fs + sw * (tw + fs * 2);
      for (i = 0; i < chs.length; i++) {
        c = chs[i]; x = 0;
        if (fail) {
          p = seg(t, short ? 0.2 : 0.62, short ? 0.34 : 0.85); q2 = seg(t, T - (short ? 0.24 : 0.4), T - (short ? 0.04 : 0.1));
          op = eo(p) * (1 - q2); sc = 1.12 - 0.12 * eo(p); y = q2 * 6 * S; x = Math.sin(t * 75) * 6 * S * (1 - seg(t, short ? 0.2 : 0.62, short ? 0.48 : 1.05)) * (op > 0 ? 1 : 0);
        } else if (short) {
          p = seg(t, 0.1 + i * 0.015, 0.3 + i * 0.015); q2 = seg(t, 0.56, 0.76);
          op = eo(p) * (1 - q2); sc = (0.7 + 0.3 * eb(p)) * (1 + 0.08 * q2); y = 0;
        } else {
          p = seg(t, 1.1 + i * 0.06, 1.55 + i * 0.06); q2 = seg(t, 1.8 + i * 0.045, 2.2 + i * 0.045);
          op = eo(p) * (1 - eio(q2)); y = (1 - eo(p)) * 14 * S - q2 * 10 * S; sc = (1 + 0.3 * (1 - eo(p))) * (1 + 0.08 * q2);
          if (sk === 's08' && p > 0 && p < 1 && Math.random() < 0.35) op *= 0.1;
        }
        if (sk === 's08' && !fail && op > 0.5 && Math.random() < 0.08) x = R(-4, 4) * S;
        vis += op / chs.length;
        sty(c.c, 'opacity', op.toFixed(3));
        sty(c.c, 'transform', 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + sc.toFixed(3) + ')');
        if (op > 0.01) sty(c.f, 'backgroundPosition', K.tx.map(function (l) { return l[1] === 1 ? (flow - i * cw).toFixed(1) + 'px 0' : l[1] === 2 ? (shine - i * cw).toFixed(1) + 'px 0' : '0 0'; }).join(','));
      }
      var so = fail ? eo(seg(t, short ? 0.26 : 0.72, short ? 0.4 : 0.95)) * (1 - seg(t, T - (short ? 0.24 : 0.4), T - (short ? 0.06 : 0.12)))
        : short ? eo(seg(t, 0.16, 0.34)) * (1 - seg(t, 0.56, 0.74)) : eo(seg(t, 1.35, 1.75)) * (1 - seg(t, 1.85, 2.2));
      sty(sub, 'opacity', so.toFixed(3)); sty(sub, 'transform', 'scaleX(' + (0.86 + 0.14 * so).toFixed(3) + ')');
      if (who) sty(who, 'opacity', (short || fail ? so : eo(seg(t, 1.5, 1.85)) * (1 - seg(t, 1.9, 2.25))).toFixed(3));
      if (cps.length) {   // 失序代碼：RGB 分離＋橫向切片
        var gl = Math.random() < 0.22;
        for (i = 0; i < 4; i++) {
          var e = cps[i], on = i < 2 ? vis * 0.75 : (gl ? vis : 0);
          sty(e, 'opacity', on.toFixed(2));
          if (i < 2) { if (Math.random() < 0.3) sty(e, 'transform', 'translate(' + ((i ? 1 : -1) * R(1, 4) * S).toFixed(1) + 'px,' + R(-1, 1).toFixed(1) + 'px)'); }
          else if (gl) { var tp = R(5, 70) | 0, cp = 'inset(' + tp + '% 0 ' + Math.max(0, 100 - tp - R(8, 22)) + '% 0)'; e.style.webkitClipPath = cp; e.style.clipPath = cp; sty(e, 'transform', 'translateX(' + (R(-10, 10) * S).toFixed(1) + 'px)'); }
        }
      }
    }
    function haloOp(t) {
      if (mode === 'static') return eo(seg(t, 0, 0.2)) * (1 - seg(t, 1.1, 1.4));
      if (fail) return eo(seg(t, 0, short ? 0.12 : 0.25)) * (1 - eio(seg(t, short ? 0.32 : 0.55, short ? 0.6 : 1.0)));
      if (short) return eo(seg(t, 0.08, 0.2)) * (1 - eio(seg(t, 0.5, 0.76)));
      return eo(seg(t, 1.1, 1.35)) * (1 - eio(seg(t, 2.1, 2.55)));
    }
    function dimOp(t) {
      if (fail) return (short ? 0.75 : 0.85) * eo(seg(t, 0, short ? 0.1 : 0.2)) * (1 - eio(seg(t, T - (short ? 0.22 : 0.35), T)));
      if (short) return 0.85 * eo(seg(t, 0, 0.12)) * (1 - eio(seg(t, 0.55, 0.8)));
      return eo(seg(t, 0, 0.3)) * (1 - eio(seg(t, 1.95, 2.6)));
    }

    // ───────── 主迴圈 ─────────
    if (g) {
      sGlow(K.glow, 1); sGlow(K.glow); sGlow('#ffffff', 1); sGlow('#ffffff'); sStar('#ffffff'); FAC.forEach(function (c) { sGlow(c); });   // 先備好常用小圖
      if (!fail) prep();
      if (parts && !fail) {
        if (short) { burst(0.07, 34, 1000, 0.6); sparkles(0.55, 22); }
        else { burst(0.66, 54, 900, 1.3); ambient(0.62, 1.85); sparkles(1.8, 56); }
      }
    }
    var t0 = performance.now(), last = 0, raf = 0;
    function frame() {
      if (me.done) return;
      var t = (performance.now() - t0) / 1000;
      if (t >= T) { me.stop(false); return; }
      var a0 = performance.now(), dt = Math.min(0.05, Math.max(0, t - last)); last = t;
      try {
        if (mode === 'static') {
          var po = eo(seg(t, 0, 0.22)) * (1 - eio(seg(t, 1.1, 1.4)));
          sty(pill, 'opacity', po.toFixed(3)); sty(pill, 'transform', 'translate(-50%,' + ((1 - po) * -6).toFixed(1) + 'px)');
        } else {
          sty(dim, 'opacity', dimOp(t).toFixed(3));
          g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, cv.width, cv.height);
          if (fail) drawFail(t, dt); else if (short) drawShort(t, dt); else drawFull(t, dt);
          textFrame(t);
        }
        if (halo) sty(halo, 'opacity', haloOp(t).toFixed(3));
      } catch (e) { me.stop(false); return; }
      var d = performance.now() - a0; PERF.frames++; PERF.ms += d; if (d > PERF.max) PERF.max = d;
      raf = requestAnimationFrame(frame);
    }
    me.stop = function (cancelled) {
      if (me.done) return;
      me.done = true;
      cancelAnimationFrame(raf); clearTimeout(me.safe);
      if (ov.parentNode) ov.parentNode.removeChild(ov);
      if (halo && halo.parentNode) halo.parentNode.removeChild(halo);
      if (restorePos) av.style.position = '';
      PS.length = 0; SH.length = 0;
      if (cancelled && me.snd && window.ChromaSfx && window.ChromaSfx.hush) { try { window.ChromaSfx.hush(); } catch (e) {} }
      me.res(!cancelled);
    };
    me.safe = setTimeout(function () { me.stop(false); }, (T + 1.5) * 1000);   // 分頁在背景時 rAF 不跑，保證 promise 會解析
    raf = requestAnimationFrame(frame);
  }

  // ───────── 對外 API ─────────
  var cur = null;
  function start(o, kind) {
    if (cur) { var old = cur; cur = null; old.stop(true); }
    var r = new Run(o || {}, kind);
    if (!r.done) { cur = r; r.promise.then(function () { if (cur === r) cur = null; }); }
    return r.promise;
  }
  function preview(box, skin, mode, extra) {
    var st = { off: false, run: null, tm: 0 }, fix = false;
    if (!box || !box.appendChild) return { stop: function () {} };
    try { if (getComputedStyle(box).position === 'static') { box.style.position = 'relative'; fix = true; } } catch (e) {}
    function go() {
      if (st.off) return;
      var o = { host: box, skin: skin, mode: mode || 'full', text: '虹色宣言', sub: 'CHROMATIC CALL', particles: true, sound: false, reduce: false };
      if (extra) for (var k in extra) if (k !== 'host') o[k] = extra[k];
      st.run = new Run(o, 'play');
      st.run.promise.then(function () { if (!st.off) st.tm = setTimeout(go, 600); });
    }
    go();
    return {
      stop: function () {
        if (st.off) return;
        st.off = true; clearTimeout(st.tm);
        if (st.run && st.run.stop) st.run.stop(true);
        if (fix) box.style.position = '';
      }
    };
  }

  window.ChromaCall = {
    SKINS: SKINS,
    play: function (o) { return start(o, 'play'); },
    fail: function (o) { return start(o, 'fail'); },
    preview: preview,
    cancel: function () { if (cur) { var r = cur; cur = null; r.stop(true); } },
    _perf: PERF
  };
})();

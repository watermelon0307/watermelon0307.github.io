/* 失控貓咪 CAT PANIC! · 特效（一般 script，載入後是 window.PanicFx；要先載入 panic-cards.js 才有貓咪插圖）
 *
 * 全部是「不擋操作」的覆蓋層（pointer-events: none），加在 opts.host 裡面（host 要是 position relative/absolute 的桌面層）。
 * 每個函式都回傳 Promise：正常播完 → true；被 cancel() 或被下一個特效取代 → false；不會 throw。
 * 動畫只用 Web Animations 動 transform / opacity（交給合成器，播放時幾乎不吃 JS）；結束靠 setTimeout，背景分頁也會照樣 resolve。
 *
 *   PanicFx.alarm({ host, who, mine, coat, mode })        2.0 s 失控警報
 *   PanicFx.calm({ host, who, coat, mode })               1.5 s 成功安撫
 *   PanicFx.out({ host, who, avatar, coat, mode })        2.0 s 淘汰（avatar＝那位玩家的頭像元素，可為 null）
 *   PanicFx.victory({ host, who, coat, lines, mode })     3.0 s 今日喵皇
 *   PanicFx.use(kind, { host, from, to, mode })           0.5–0.9 s 出牌效果（from / to：DOMRect 或 null）
 *   PanicFx.combo({ host, kind, n, to, mode })            0.9 s 組合技（kind：貓的 id 或 'five'）
 *   PanicFx.stamp(text, { host, tone, mode })             0.9 s 漫畫印章（tone：nope / good / bad / info）
 *   PanicFx.cancel()                                      立刻結束全部、移除 DOM
 * opts.mode：'full'（預設）| 'short'（約 40% 時間）| 'off'（直接 resolve，不顯示）；opts.reduce：只淡入淡出。
 * stamp 走自己的頻道，可以和其他特效疊在一起；其餘特效同時間只會有一個（新的會取代舊的）。
 */
(function () {
  'use strict';
  if (window.PanicFx) return;

  var D = document, O = '#4A3328', PI = Math.PI;
  var FONT = '"Zen Maru Gothic","Kiwi Maru","Noto Sans TC","PingFang TC",sans-serif';
  var COAT = { orange: '#F9B86D', black: '#4B4060', snow: '#FFFFFF', calico: '#FFF9EF', gray: '#B4BCC8' };
  var CATS = ['orange', 'black', 'snow', 'calico', 'gray'];
  var CAT_MOOD = { orange: 'crown', black: 'sly', snow: 'calm', calico: 'wink', gray: 'smart' };
  var POP = 'cubic-bezier(.2,1.5,.4,1)', OUT = 'cubic-bezier(.2,.8,.3,1)', IN = 'cubic-bezier(.5,0,.8,.4)';
  var HAS_WAAPI = typeof Element !== 'undefined' && !!Element.prototype.animate;

  function PC() { return window.PanicCards || null; }
  function catSvg(mood, coat, o) { var p = PC(); try { return p ? p.cat(mood, coat, o) : ''; } catch (e) { return ''; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'; }); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function r1(v) { return Math.round(v * 10) / 10; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* ───────── 樣式（只注入一次） ───────── */
  var CSS = '.pfx{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden;pointer-events:none;z-index:60;font-family:' + FONT + ';color:#4A3328;-webkit-user-select:none;user-select:none;line-height:1;text-align:left;contain:layout style}' +
    '.pfx.pfx-fixed{position:fixed;z-index:2147483000}' +
    '.pfx *{box-sizing:border-box;margin:0;padding:0;pointer-events:none}' +
    '.pfx-full{position:absolute;left:0;top:0;right:0;bottom:0}' +
    '.pfx-a{position:absolute;width:0;height:0}' +
    '.pfx-c{position:absolute}' +
    '.pfx-c>svg{display:block;width:100%;height:100%;overflow:visible}' +
    '.pfx-flip{position:absolute;left:0;top:0;width:100%;height:100%;-webkit-transform-style:preserve-3d;transform-style:preserve-3d}' +
    '.pfx-face{position:absolute;left:0;top:0;-webkit-backface-visibility:hidden;backface-visibility:hidden}' +
    '.pfx-face.pfx-front{transform:rotateY(180deg)}' +
    '.pfx-stamp{display:flex;flex-direction:column;align-items:center;justify-content:center;white-space:nowrap;font-weight:900;letter-spacing:.02em;border-radius:.3em;padding:.14em .46em .18em;border:.085em solid currentColor;box-shadow:0 0 0 .07em #FFF8EC,.07em .1em 0 .07em rgba(74,51,40,.38)}' +
    '.pfx-stamp small{display:block;font-size:.36em;letter-spacing:.32em;margin-top:.14em;font-weight:900}' +
    '.pfx-lab{white-space:nowrap;font-weight:800;text-align:center;padding:.45em .95em .5em;border-radius:2em;background:#FFF8EC;box-shadow:0 0 0 2px #4A3328,0 .22em 0 2px rgba(74,51,40,.25)}' +
    '.pfx-lab b{font-weight:900;color:#D2465A}' +
    '.pfx-big{white-space:nowrap;font-weight:900;text-align:center;letter-spacing:.04em}' +
    '.pfx-dot{position:absolute;left:0;top:0}' +
    '.pfx-panel{display:flex;flex-direction:column;align-items:center;gap:.5em;padding:1em 1.4em;border-radius:1.2em;background:#FFF8EC;box-shadow:0 0 0 2px #4A3328,0 .3em 0 2px rgba(74,51,40,.22);font-weight:900;text-align:center;white-space:nowrap}' +
    '.pfx-panel small{font-weight:700;font-size:.62em;opacity:.85}';
  function css() {
    if (D.getElementById('pfx-css')) return;
    var st = D.createElement('style');
    st.id = 'pfx-css';
    st.textContent = CSS;
    (D.head || D.documentElement).appendChild(st);
  }
  function outline(c, w) {
    var s = [], i, a;
    for (i = 0; i < 12; i++) { a = i / 12 * 2 * PI; s.push(r1(w * Math.cos(a)) + 'px ' + r1(w * Math.sin(a)) + 'px 0 ' + c); }
    return s.join(',');
  }

  /* ───────── 小圖（SVG 字串） ───────── */
  function svg(vb, inner) { return '<svg viewBox="' + vb + '" xmlns="http://www.w3.org/2000/svg"><g stroke-linecap="round" stroke-linejoin="round" stroke="' + O + '">' + inner + '</g></svg>'; }
  var SPARK = 'M0,-6Q1,-1 6,0Q1,1 0,6Q-1,1 -6,0Q-1,-1 0,-6Z';
  var HEART = 'M0,4.2C-7.4,-1 -5.6,-7.6 0,-3.8C5.6,-7.6 7.4,-1 0,4.2Z';
  function sparkSvg(c) { return svg('-7 -7 14 14', '<path d="' + SPARK + '" fill="' + (c || '#FFE58A') + '" stroke-width="1.1"/>'); }
  function heartSvg(c) { return svg('-8 -8 16 13', '<path d="' + HEART + '" fill="' + (c || '#F27B93') + '" stroke-width="1.3"/><ellipse cx="-2.6" cy="-2.4" rx="1.2" ry=".8" fill="#fff" stroke="none"/>'); }
  function fishSvg() { return svg('-13 -7 26 14', '<path d="M-10,0C-6,-6 3,-6.6 7,0C3,6.6 -6,6 -10,0Z" fill="#A9C7DA" stroke-width="1.4"/><path d="M6.4,0L12,-5V5Z" fill="#A9C7DA" stroke-width="1.4"/><circle cx="-5.6" cy="-1" r="1" fill="' + O + '" stroke="none"/>'); }
  function burstSvg(fill, n, flat) {
    var d = '', i, a, r;
    n = n || 14;
    for (i = 0; i < n * 2; i++) { a = i / (n * 2) * 2 * PI - PI / 2; r = i % 2 ? 30 + (i % 3) * 2 : 48 - (i % 4) * 2.4; d += (i ? 'L' : 'M') + r1(r * Math.cos(a)) + ',' + r1(r * Math.sin(a)); }
    return '<svg viewBox="-50 -50 100 100"' + (flat ? ' preserveAspectRatio="none"' : '') + ' xmlns="http://www.w3.org/2000/svg"><path d="' + d + 'Z" fill="' + fill + '" stroke="' + O + '" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
  }
  function raysSvg(c, n) {
    var d = '', i, a, w = PI / n * .5;
    for (i = 0; i < n; i++) { a = i / n * 2 * PI; d += 'M0,0L' + r1(50 * Math.cos(a - w)) + ',' + r1(50 * Math.sin(a - w)) + 'L' + r1(50 * Math.cos(a + w)) + ',' + r1(50 * Math.sin(a + w)) + 'Z'; }
    return svg('-50 -50 100 100', '<path d="' + d + '" fill="' + c + '" stroke="none"/>');
  }
  // 漫畫集中線：從畫面外圍往中心收，中間留白
  function focusSvg(W, H, cx, cy, r0, n, c, op) {
    var R = Math.sqrt(W * W + H * H), d = '', i, a, w, ri;
    for (i = 0; i < n; i++) {
      a = i / n * 2 * PI + rnd(-.05, .05); w = rnd(.004, .016); ri = r0 * rnd(1, 1.45);
      d += 'M' + r1(cx + ri * Math.cos(a)) + ',' + r1(cy + ri * Math.sin(a)) + 'L' + r1(cx + R * Math.cos(a - w)) + ',' + r1(cy + R * Math.sin(a - w)) + 'L' + r1(cx + R * Math.cos(a + w)) + ',' + r1(cy + R * Math.sin(a + w)) + 'Z';
    }
    return '<svg viewBox="0 0 ' + r1(W) + ' ' + r1(H) + '" width="100%" height="100%" style="display:block"><path d="' + d + '" fill="' + c + '" opacity="' + op + '"/></svg>';
  }
  function pawSvg(coat) {
    var f = COAT[coat] || COAT.calico, pk = coat === 'black' ? '#E99AB3' : '#F6A7BC';
    return svg('0 0 100 130', '<path d="M32,70C30,92 30,112 32,134H68C70,112 70,92 68,70Z" fill="' + f + '" stroke-width="3"/>' +
      '<circle cx="27" cy="41" r="10.5" fill="' + f + '" stroke-width="3"/><circle cx="41.6" cy="29" r="11" fill="' + f + '" stroke-width="3"/><circle cx="58.4" cy="29" r="11" fill="' + f + '" stroke-width="3"/><circle cx="73" cy="41" r="10.5" fill="' + f + '" stroke-width="3"/>' +
      '<ellipse cx="50" cy="61" rx="29" ry="25" fill="' + f + '" stroke-width="3.2"/>' +
      '<path d="M37,63C37,53 43,49.6 50,49.6C57,49.6 63,53 63,63C63,72 57,75.6 50,75.6C43,75.6 37,72 37,63Z" fill="' + pk + '" stroke-width="2"/>' +
      '<ellipse cx="27.6" cy="42" rx="4.6" ry="5" fill="' + pk + '" stroke-width="1.6"/><ellipse cx="41.8" cy="30" rx="4.8" ry="5.2" fill="' + pk + '" stroke-width="1.6"/><ellipse cx="58.2" cy="30" rx="4.8" ry="5.2" fill="' + pk + '" stroke-width="1.6"/><ellipse cx="72.4" cy="42" rx="4.6" ry="5" fill="' + pk + '" stroke-width="1.6"/>' +
      '<ellipse cx="44" cy="56" rx="3" ry="1.8" fill="#fff" stroke="none" opacity=".7"/>');
  }
  var CAN_BODY = '<path d="M22,30V86A28,7.5 0 0 0 78,86V30" fill="#E3E9EE" stroke-width="3"/>' +
    '<path d="M22,40V74A28,7.5 0 0 0 78,74V40A28,7.5 0 0 1 22,40Z" fill="#F7A1B4" stroke-width="2.2"/>' +
    '<g transform="translate(51 58) scale(1.3)"><path d="M-10,0C-6,-6 3,-6.6 7,0C3,6.6 -6,6 -10,0Z" fill="#FFF6E2" stroke-width="1.5"/><path d="M6.4,0L12,-5V5Z" fill="#FFF6E2" stroke-width="1.5"/><circle cx="-5.6" cy="-1" r="1" fill="' + O + '" stroke="none"/></g>' +
    '<path d="M27,36V82" fill="none" stroke="#fff" stroke-width="3" opacity=".7"/>' +
    '<ellipse cx="50" cy="30" rx="28" ry="7.5" fill="#D3DCE3" stroke-width="3"/><ellipse cx="50" cy="31" rx="23" ry="5.4" fill="#E9B48A" stroke="none"/>';
  var CAN_LID = '<ellipse cx="50" cy="30" rx="28" ry="7.5" fill="#F3F6F8" stroke-width="3"/><ellipse cx="50" cy="30" rx="22" ry="5.2" fill="none" stroke="#C9D3DB" stroke-width="1.4"/><ellipse cx="60" cy="28.6" rx="5.6" ry="2.6" fill="none" stroke-width="2.2"/>';
  function boxFront(label) {
    return svg('0 0 100 100', '<path d="M10,44H90V92H10Z" fill="#DCA86E" stroke-width="3"/><path d="M10,44H90V50H10Z" fill="#C8945E" stroke="none"/><path d="M10,44H90" fill="none" stroke-width="3"/>' +
      '<rect x="44" y="45.5" width="12" height="45" fill="#F1D7A8" stroke="none" opacity=".7"/>' +
      '<path d="M36,60L50,52L64,60" fill="none" stroke-width="1.3"/><circle cx="50" cy="52" r="1.5" fill="#B9A08F" stroke-width="1"/>' +
      '<g transform="rotate(-3 50 68)"><rect x="22" y="58" width="56" height="20" rx="3.4" fill="#FFF5DF" stroke-width="2.4"/>' +
      '<text x="50" y="72.2" text-anchor="middle" stroke="none" fill="#D2565E" style="font:900 ' + (label.length > 3 ? 11 : 12.5) + 'px ' + FONT.replace(/"/g, "'") + '">' + label + '</text></g>');
  }
  var BOX_BACK = svg('0 0 100 100', '<path d="M24,32L76,32L72,20L28,20Z" fill="#E8BE89" stroke-width="2.4"/><path d="M14,44L22,32H78L86,44Z" fill="#6E4A30" stroke-width="2.4"/>');
  var FLAP_L = svg('0 0 100 100', '<path d="M14,44L22,32H50V44Z" fill="#E8BE89" stroke-width="2.6"/><path d="M20,40H46" fill="none" stroke="#C8945E" stroke-width="1.2"/>');
  var FLAP_R = svg('0 0 100 100', '<path d="M86,44L78,32H50V44Z" fill="#E8BE89" stroke-width="2.6"/><path d="M80,40H54" fill="none" stroke="#C8945E" stroke-width="1.2"/>');
  var BOWL = svg('0 0 100 70', '<path d="M10,24H90C90,48 72,62 50,62C28,62 10,48 10,24Z" fill="#F49AAE" stroke-width="3"/><ellipse cx="50" cy="24" rx="40" ry="8" fill="#D8728A" stroke-width="3"/><ellipse cx="50" cy="25" rx="33" ry="5" fill="#C45F77" stroke="none"/>' +
    '<g transform="translate(50 45)" fill="#fff" stroke="none"><path d="M0,5C-6,1.4 -4.6,-3 0,-1C4.6,-3 6,1.4 0,5Z"/><circle cx="-4.6" cy="-4.6" r="1.9"/><circle cx="0" cy="-7" r="1.9"/><circle cx="4.6" cy="-4.6" r="1.9"/></g>');
  var LENS = svg('0 0 100 100', '<path d="M60,60L86,86" fill="none" stroke-width="13"/><path d="M60,60L86,86" fill="none" stroke="#A77F6A" stroke-width="8"/>' +
    '<circle cx="40" cy="40" r="27" fill="#E9FBF6" fill-opacity=".55" stroke-width="10"/><circle cx="40" cy="40" r="27" fill="none" stroke="#F1C75C" stroke-width="5.4"/>' +
    '<path d="M24,32A18,18 0 0 1 36,20" fill="none" stroke="#fff" stroke-width="4" opacity=".9"/>');
  function arrowsSvg() {
    var arc = function (a0, a1) { var R = 36; return 'M' + r1(50 + R * Math.cos(a0)) + ',' + r1(50 + R * Math.sin(a0)) + 'A' + R + ',' + R + ' 0 0 0 ' + r1(50 + R * Math.cos(a1)) + ',' + r1(50 + R * Math.sin(a1)); };
    var hd = function (a) { var R = 36, x = 50 + R * Math.cos(a), y = 52 + R * Math.sin(a) - 2; return '<g transform="translate(' + r1(x) + ' ' + r1(y) + ') rotate(' + r1(a * 180 / PI - 90) + ')"><path d="M0,-9L10,0L0,9Z" fill="#FFF6E6" stroke-width="2.4"/></g>'; };
    return svg('0 0 100 100', '<path d="' + arc(PI * 1.9, PI * 1.15) + '" fill="none" stroke-width="11"/><path d="' + arc(PI * 1.9, PI * 1.15) + '" fill="none" stroke="#9FD2EE" stroke-width="6.6"/>' +
      '<path d="' + arc(PI * .9, PI * .15) + '" fill="none" stroke-width="11"/><path d="' + arc(PI * .9, PI * .15) + '" fill="none" stroke="#9FD2EE" stroke-width="6.6"/>' + hd(PI * 1.11) + hd(PI * .11));
  }
  var CROWN = svg('-17 -18 34 28', '<path d="M-12,4L-14.4,-11L-6.6,-4.4L0,-14.6L6.6,-4.4L14.4,-11L12,4Z" fill="#F7CB4D" stroke-width="2"/><path d="M-12,4H12V8.4H-12Z" fill="#F1B53A" stroke-width="2"/>' +
    '<circle cx="0" cy="6.2" r="1.6" fill="#E8546A" stroke-width=".9"/><circle cx="-7" cy="6.2" r="1.2" fill="#6FB6E8" stroke-width=".9"/><circle cx="7" cy="6.2" r="1.2" fill="#6FB6E8" stroke-width=".9"/>' +
    '<circle cx="-14.4" cy="-11.4" r="1.8" fill="#FFF3C4" stroke-width="1.2"/><circle cx="0" cy="-15" r="1.9" fill="#FFF3C4" stroke-width="1.2"/><circle cx="14.4" cy="-11.4" r="1.8" fill="#FFF3C4" stroke-width="1.2"/>');
  var RIBBON = svg('0 0 200 54', '<path d="M24,16H2L10,30L2,44H24Z" fill="#C24F5B" stroke-width="2.6"/><path d="M176,16H198L190,30L198,44H176Z" fill="#C24F5B" stroke-width="2.6"/>' +
    '<path d="M16,8H184V40H16Z" fill="#E76D79" stroke-width="2.8"/><path d="M22,13H178" fill="none" stroke="#F7B7BE" stroke-width="1.6"/>');
  var SOFA = svg('0 0 200 100', '<rect x="36" y="82" width="128" height="9" fill="#4E7E78" opacity=".55" stroke="none"/>' +
    '<rect x="12" y="76" width="9" height="16" rx="2.4" fill="#A77F6A" stroke-width="2.4"/><rect x="179" y="76" width="9" height="16" rx="2.4" fill="#A77F6A" stroke-width="2.4"/>' +
    '<path d="M24,46V10Q24,3 31,3H169Q176,3 176,10V46Z" fill="#E39C90" stroke-width="2.8"/><path d="M40,12Q70,8 98,12M102,12Q130,8 160,12" fill="none" stroke="#fff" stroke-width="2" opacity=".55"/>' +
    '<circle cx="66" cy="25" r="1.8" fill="#C98377" stroke="none"/><circle cx="134" cy="25" r="1.8" fill="#C98377" stroke="none"/>' +
    '<path d="M30,56H170V74H30Z" fill="#E39C90" stroke-width="2.8"/>' +
    '<rect x="30" y="38" width="71" height="22" rx="7" fill="#F0B6AB" stroke-width="2.6"/><rect x="99" y="38" width="71" height="22" rx="7" fill="#F0B6AB" stroke-width="2.6"/>' +
    '<rect x="2" y="26" width="34" height="56" rx="13" fill="#E39C90" stroke-width="2.8"/><rect x="164" y="26" width="34" height="56" rx="13" fill="#E39C90" stroke-width="2.8"/>' +
    '<path d="M9,34Q19,30 29,34M171,34Q181,30 191,34" fill="none" stroke="#fff" stroke-width="2" opacity=".5"/>' +
    '<path d="M34,72H166V80Q157,84 148,80Q139,84 130,80Q121,84 112,80Q103,84 94,80Q85,84 76,80Q67,84 58,80Q49,84 40,80Q37,82 34,80Z" fill="#F2C5BA" stroke-width="2.4"/>');
  function cardBack(cw) { var p = PC(); return p ? '<div style="--cw:' + r1(cw) + 'px;--ch:' + r1(cw * 1.4) + 'px">' + p.back('paw') + '</div>' : '<div style="width:' + r1(cw) + 'px;height:' + r1(cw * 1.4) + 'px;border-radius:8px;background:#4B2D60;box-shadow:0 0 0 2px #4A3328"></div>'; }

  /* ───────── 執行框架 ───────── */
  var chans = {};
  var reduceMQ = null;
  try { reduceMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) { reduceMQ = null; }

  function end(run, ok) {
    if (run.done) return;
    run.done = true;
    var i;
    for (i = 0; i < run.timers.length; i++) clearTimeout(run.timers[i]);
    for (i = 0; i < run.anims.length; i++) { try { run.anims[i].cancel(); } catch (e) { } }
    run.anims = [];
    try { if (run.root && run.root.parentNode) run.root.parentNode.removeChild(run.root); } catch (e) { }
    if (chans[run.ch] === run) chans[run.ch] = null;
    try { run.res(ok); } catch (e) { }
  }
  function stop(ch, ok) { var r = chans[ch]; if (r) end(r, ok); }
  // build(run, reduce) 建好 DOM、排好動畫，回傳總長（未縮放的毫秒）
  function begin(ch, opts, base, build) {
    var run = { ch: ch, k: 1, anims: [], timers: [], done: false, res: null, root: null };
    var p = new Promise(function (r) { run.res = r; });
    try {
      opts = opts || {};
      if (opts.mode === 'off') { run.done = true; run.res(true); return p; }
      css();
      stop(ch, false);
      run.k = opts.mode === 'short' ? .4 : 1;
      var reduce = !!opts.reduce || !HAS_WAAPI || !!(reduceMQ && reduceMQ.matches);
      var host = opts.host && opts.host.appendChild ? opts.host : D.body;
      var root = D.createElement('div');
      root.className = 'pfx' + (host === D.body || host === D.documentElement ? ' pfx-fixed' : '');
      root.setAttribute('aria-hidden', 'true');
      host.appendChild(root);
      run.root = root;
      chans[ch] = run;
      var R = root.getBoundingClientRect();
      run.R = R; run.W = R.width || window.innerWidth || 390; run.H = R.height || window.innerHeight || 700;
      run.u = Math.min(run.W, run.H, 640) / 100;
      var total = build(run, reduce, opts) || base;
      run.timers.push(setTimeout(function () { end(run, true); }, Math.round(total * run.k) + 40));
    } catch (e) {
      end(run, false);
    }
    return p;
  }
  // WAAPI：時間全部乘上 run.k（short 模式）。
  // 多個關鍵影格時，緩動套在「每一段」上（整體用 linear），關鍵影格的 offset 才會準。
  function an(run, el, frames, dur, delay, easing, o) {
    if (!el || !HAS_WAAPI || run.done) return null;
    try {
      var ez = easing || 'ease-out', i;
      if (frames.length > 2) {
        var se = ez === POP ? 'cubic-bezier(.25,1.25,.5,1)' : ez;
        for (i = 0; i < frames.length - 1; i++) if (!frames[i].easing) frames[i].easing = se;
        ez = 'linear';
      }
      var t = { duration: Math.max(16, dur * run.k), delay: (delay || 0) * run.k, easing: ez, fill: (o && o.fill) || 'both', iterations: (o && o.it) || 1 };
      if (o && o.dir) t.direction = o.dir;
      var a = el.animate(frames, t);
      run.anims.push(a);
      return a;
    } catch (e) { return null; }
  }
  // 定位點：一個 0×0 的錨點放在 (x,y)，內容置中在錨點上；錨點和內容可以各自做動畫（互不覆蓋 transform）
  function node(par, x, y, w, h, html, cls, style) {
    var a = D.createElement('div'), c = D.createElement('div');
    a.className = 'pfx-a';
    a.style.left = r1(x) + 'px'; a.style.top = r1(y) + 'px';
    c.className = 'pfx-c' + (cls ? ' ' + cls : '');
    if (style) c.style.cssText = style;
    if (w != null) { c.style.width = r1(w) + 'px'; c.style.left = r1(-w / 2) + 'px'; }
    if (h != null) { c.style.height = r1(h) + 'px'; c.style.top = r1(-h / 2) + 'px'; }
    if (html) c.innerHTML = html;
    a.appendChild(c);
    par.appendChild(a);
    if (w == null || h == null) { // 自動大小（文字）：量一次再置中
      if (w == null) c.style.left = r1(-c.offsetWidth / 2) + 'px';
      if (h == null) c.style.top = r1(-c.offsetHeight / 2) + 'px';
    }
    a.c = c;
    return a;
  }
  function full(par, html, style) {
    var d = D.createElement('div');
    d.className = 'pfx-full';
    if (style) d.style.cssText = style;
    if (html) d.innerHTML = html;
    par.appendChild(d);
    return d;
  }
  function pt(run, r) { // DOMRect（或 {left,top,width,height} / {x,y,...}）→ 覆蓋層座標的中心點
    if (!r) return null;
    try {
      if (r.getBoundingClientRect) r = r.getBoundingClientRect();
      var l = r.left != null ? r.left : r.x, t = r.top != null ? r.top : r.y, w = r.width || 0, h = r.height || 0;
      var x = l + w / 2 - run.R.left, y = t + h / 2 - run.R.top;
      if (!isFinite(x) || !isFinite(y)) return null;
      return { x: x, y: y, w: w, h: h };
    } catch (e) { return null; }
  }
  function keep(run, p, mx, my) { return { x: clamp(p.x, mx, Math.max(mx, run.W - mx)), y: clamp(p.y, my, Math.max(my, run.H - my)) }; }
  function inside(run, p, m) { return p && p.x > -m && p.y > -m && p.x < run.W + m && p.y < run.H + m; }
  // 共用：小標籤、退場淡出
  function label(run, par, x, y, html, fs, delay) {
    var n = node(par, x, y, null, null, html, 'pfx-lab', 'font-size:' + r1(fs) + 'px');
    an(run, n, [{ opacity: 0, transform: 'translateY(' + r1(fs * .8) + 'px) scale(.9)' }, { opacity: 1, transform: 'none' }], 320, delay, OUT);
    return n;
  }
  function fadeOut(run, el, at, dur) { an(run, el, [{ opacity: 1 }, { opacity: 0 }], dur || 250, at, 'ease-in'); }
  function sparks(run, par, x, y, n, rad, delay, size, colors) {
    var i, a, s, nn;
    for (i = 0; i < n; i++) {
      a = i / n * 2 * PI + rnd(-.2, .2); s = size * rnd(.7, 1.15);
      nn = node(par, x, y, s, s, sparkSvg(colors ? colors[i % colors.length] : (i % 2 ? '#FFE58A' : '#FFFFFF')));
      an(run, nn, [{ opacity: 0, transform: 'translate(0,0) scale(.3)' }, { opacity: 1, transform: 'translate(' + r1(Math.cos(a) * rad * .6) + 'px,' + r1(Math.sin(a) * rad * .6) + 'px) scale(1.1)', offset: .45 },
        { opacity: 0, transform: 'translate(' + r1(Math.cos(a) * rad) + 'px,' + r1(Math.sin(a) * rad) + 'px) scale(.5) rotate(90deg)' }], 520, delay + i * 12, OUT);
    }
  }
  function popBurst(run, par, x, y, size, fill, delay, ratio) {
    var b = node(par, x, y, size, size * (ratio || 1), burstSvg(fill || '#FFE58A', ratio ? 16 : 14, !!ratio));
    an(run, b, [{ opacity: 0, transform: 'scale(.2) rotate(-20deg)' }, { opacity: 1, transform: 'scale(1.08) rotate(0deg)', offset: .35 }, { opacity: 1, transform: 'scale(1) rotate(4deg)', offset: .7 }, { opacity: 0, transform: 'scale(1.15) rotate(8deg)' }], 520, delay, OUT);
    return b;
  }
  // 減少動態：一張置中的小卡，淡入淡出
  function simple(run, img, title, sub, total) {
    var u = run.u, fs = clamp(u * 5.4, 16, 30), s = clamp(u * 24, 70, 130);
    var n = node(run.root, run.W / 2, run.H * .45, null, null,
      (img ? '<div style="width:' + r1(s) + 'px;height:' + r1(s) + 'px">' + img + '</div>' : '') + '<div>' + title + '</div>' + (sub ? '<small>' + sub + '</small>' : ''), 'pfx-panel', 'font-size:' + r1(fs) + 'px');
    an(run, n, [{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .8 }, { opacity: 0 }], total, 0, 'linear');
    return total;
  }

  /* ───────── 失控警報 ───────── */
  function alarm(o) {
    return begin('main', o, 2000, function (run, reduce, o) {
      var W = run.W, H = run.H, u = run.u, root = run.root, mine = !!o.mine, coat = COAT[o.coat] ? o.coat : 'orange';
      var who = esc(o.who || ''), msg = mine ? '<b>你</b> 抽到了失控貓咪！' : (who ? who + ' 抽到了失控貓咪！' : '有人抽到了失控貓咪！');
      if (reduce) return simple(run, catSvg('panic', coat), '失控警報！', msg.replace(/<\/?b>/g, ''), 2000);
      var cx = W / 2, cy = H * .46, cw = clamp(u * 28, 84, 150), ch = cw * 1.4;
      var vig = full(root, '', 'background:radial-gradient(ellipse at 50% 44%,rgba(231,60,80,0) 34%,rgba(231,60,80,' + (mine ? .62 : .44) + ') 100%)');
      an(run, vig, [{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: .45, offset: .26 }, { opacity: 1, offset: .42 }, { opacity: .45, offset: .58 }, { opacity: 1, offset: .74 }, { opacity: .8, offset: .9 }, { opacity: 0 }], 2000, 0, 'linear');
      var fl = full(root, focusSvg(W, H, cx, cy, cw * .9, mine ? 60 : 46, '#FFF7EC', mine ? .85 : .7));
      an(run, fl, [{ opacity: 0, transform: 'scale(1.3)' }, { opacity: 1, transform: 'scale(1)', offset: .25 }, { opacity: .55, transform: 'scale(1.03)', offset: .5 }, { opacity: 1, transform: 'scale(1)', offset: .7 }, { opacity: 0, transform: 'scale(1.08)' }], 1450, 450, 'linear');
      var stage = full(root);
      if (mine) an(run, stage, [{ transform: 'none' }, { transform: 'translate(-6px,3px)' }, { transform: 'translate(5px,-4px)' }, { transform: 'translate(-4px,-2px)' }, { transform: 'translate(3px,4px)' }, { transform: 'none' }], 380, 880, 'linear', { fill: 'none' });
      // 從卡後面探頭的貓（平常臉）
      var hw = cw * 1.06, hh = hw * 72 / 92;
      var peek = node(stage, cx, cy - ch * .5 - hh * .16, hw, hh, catSvg('idle', coat, { head: true }));
      an(run, peek.c, [{ opacity: 0, transform: 'translateY(' + r1(hh * .55) + 'px)' }, { opacity: 1, transform: 'translateY(' + r1(hh * .55) + 'px)', offset: .3 }, { opacity: 1, transform: 'translateY(0)', offset: .55 }, { opacity: 1, transform: 'translateY(-2px)', offset: .9 }, { opacity: 0, transform: 'translateY(-2px) scale(1.1)' }], 900, 0, OUT);
      // 炸毛的貓衝出來
      var ph = hw * 1.22, phh = ph * 72 / 92, pn = node(stage, cx, cy - ch * .5 - phh * .28, ph, phh, catSvg('panic', coat, { head: true }));
      an(run, pn, [{ opacity: 0, transform: 'scale(.3) translateY(30%)' }, { opacity: 1, transform: 'scale(1.28) translateY(-6%)', offset: .5 }, { opacity: 1, transform: 'scale(1)' }], 300, 880, POP);
      an(run, pn.c, [{ transform: 'rotate(0)' }, { transform: 'rotate(-6deg)' }, { transform: 'rotate(5deg)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(0)' }], 520, 1100, 'linear', { it: 2 });
      // 翻到一半卡住的牌
      var card = node(stage, cx, cy, cw, ch, '<div class="pfx-flip" style="--cw:' + r1(cw) + 'px;--ch:' + r1(ch) + 'px"><div class="pfx-face">' + cardBack(cw) + '</div><div class="pfx-face pfx-front">' + (PC() ? PC().html({ k: 'panic' }, { size: 'm' }) : '') + '</div></div>');
      an(run, card, [{ opacity: 0, transform: 'translateY(' + r1(H * .22) + 'px) scale(.5)' }, { opacity: 1, transform: 'none' }], 320, 0, OUT);
      var flip = card.c.firstChild, PSP = 'perspective(' + r1(cw * 5) + 'px) ';
      an(run, flip, [{ transform: PSP + 'rotateY(0deg)' }, { transform: PSP + 'rotateY(0deg)', offset: .22 }, { transform: PSP + 'rotateY(62deg)', offset: .4 }, { transform: PSP + 'rotateY(55deg) rotateZ(-3deg)', offset: .47 },
        { transform: PSP + 'rotateY(64deg) rotateZ(3deg)', offset: .54 }, { transform: PSP + 'rotateY(56deg) rotateZ(-2deg)', offset: .6 }, { transform: PSP + 'rotateY(62deg)', offset: .64 },
        { transform: PSP + 'rotateY(196deg) rotateZ(4deg)', offset: .74 }, { transform: PSP + 'rotateY(180deg) rotateZ(-5deg)', offset: .8 }, { transform: PSP + 'rotateY(180deg) rotateZ(4deg)', offset: .86 },
        { transform: PSP + 'rotateY(180deg) rotateZ(-3deg)', offset: .92 }, { transform: PSP + 'rotateY(180deg) rotateZ(0deg)' }], 1400, 0, 'linear');
      var i, bx = [[-.78, -.36, -14], [.8, -.42, 16], [.86, .08, 24], [-.84, .12, -22]];
      for (i = 0; i < bx.length; i++) {
        var bn = node(stage, cx + cw * bx[i][0], cy + ch * bx[i][1], u * 7, u * 9, svg('-6 -12 12 22', '<path d="M-2.4,-10H2.4L1.3,2.6H-1.3Z" fill="#EE5B6B" stroke-width="1.4"/><circle cx="0" cy="7" r="2.2" fill="#EE5B6B" stroke-width="1.4"/>'));
        an(run, bn, [{ opacity: 0, transform: 'scale(.2) rotate(' + bx[i][2] + 'deg)' }, { opacity: 1, transform: 'scale(1.2) rotate(' + bx[i][2] + 'deg)', offset: .5 }, { opacity: 1, transform: 'scale(1) rotate(' + bx[i][2] + 'deg)' }], 260, 900 + i * 60, POP);
      }
      // 印章
      var fs = clamp(u * (mine ? 12 : 10.5), 30, mine ? 74 : 64), sy = Math.min(cy + ch * .5 + fs * .62, H - fs * 2.2);
      popBurst(run, stage, cx, sy, Math.min(fs * 7.6, W * .98), '#FFE58A', 980, .52);
      var st = node(stage, cx, sy, null, null, '失控警報！<small>PANIC!</small>', 'pfx-stamp', 'font-size:' + r1(fs) + 'px;color:#D2465A;background:#FFF1EC');
      an(run, st, [{ opacity: 0, transform: 'scale(2.7) rotate(-16deg)' }, { opacity: 1, transform: 'scale(.9) rotate(-6deg)', offset: .55 }, { opacity: 1, transform: 'scale(1.04) rotate(-7deg)', offset: .8 }, { opacity: 1, transform: 'scale(1) rotate(-7deg)' }], 340, 1000, 'cubic-bezier(.3,.6,.4,1)');
      label(run, stage, cx, Math.min(sy + fs * 1.45, H - fs * .6), msg, clamp(u * 4, 13, 20), 1150);
      fadeOut(run, stage, 1760, 240);
      return 2000;
    });
  }

  /* ───────── 成功安撫 ───────── */
  function calm(o) {
    return begin('main', o, 1500, function (run, reduce, o) {
      var W = run.W, H = run.H, u = run.u, root = run.root, coat = COAT[o.coat] ? o.coat : 'orange', who = esc(o.who || '');
      var msg = who ? who + ' 安撫成功！' : '安撫成功！';
      if (reduce) return simple(run, catSvg('calm', coat), '呼嚕～', msg, 1500);
      var cx = W / 2, cy = H * .42, S = clamp(u * 24, 80, 150);
      var glow = full(root, '', 'background:radial-gradient(circle at 50% 44%,rgba(190,236,204,.85) 0,rgba(190,236,204,.35) 28%,rgba(190,236,204,0) 60%)');
      an(run, glow, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .75 }, { opacity: 0 }], 1500, 0, 'linear');
      var stage = full(root);
      var rays = node(stage, cx, cy - S * .2, S * 3.4, S * 3.4, raysSvg('#FFFFFF', 16));
      an(run, rays, [{ opacity: 0, transform: 'scale(.6) rotate(0deg)' }, { opacity: .55, transform: 'scale(1) rotate(12deg)', offset: .4 }, { opacity: 0, transform: 'scale(1.05) rotate(26deg)' }], 1400, 150, 'ease-out');
      var cs = S * 1.5, catY = cy - S * .28;
      var i, a, nn, s, dx;
      for (i = 0; i < 9; i++) {
        s = (i % 3 === 2 ? 1.5 : 1) * clamp(u * 5.4, 16, 32); dx = (i % 2 ? 1 : -1) * rnd(.55, 1.15) * S;
        nn = node(stage, cx + rnd(-S * .15, S * .15), catY - cs * .12, s, i % 3 === 2 ? s * .55 : s * .82, i % 3 === 2 ? fishSvg() : heartSvg(i % 2 ? '#F59AB2' : '#F27B93'));
        an(run, nn, [{ opacity: 0, transform: 'translate(0,0) scale(.3)' }, { opacity: 1, transform: 'translate(' + r1(dx * .6) + 'px,' + r1(-S * .6) + 'px) scale(1) rotate(' + r1(rnd(-20, 20)) + 'deg)', offset: .4 },
          { opacity: 0, transform: 'translate(' + r1(dx) + 'px,' + r1(-S * 1.35) + 'px) scale(.9) rotate(' + r1(rnd(-30, 30)) + 'deg)' }], 900, 330 + i * 55, 'ease-out');
      }
      var pc = node(stage, cx, catY, cs, cs, catSvg('panic', coat));
      an(run, pc, [{ opacity: 1, transform: 'rotate(-4deg)' }, { opacity: 1, transform: 'rotate(4deg)', offset: .3 }, { opacity: 1, transform: 'rotate(-3deg)', offset: .6 }, { opacity: 1, transform: 'scale(.9,1.05)', offset: .85 }, { opacity: 0, transform: 'scale(.9,1.05)' }], 320, 0, 'linear');
      var cc = node(stage, cx, catY, cs, cs, catSvg('calm', coat));
      an(run, cc, [{ opacity: 0, transform: 'scale(1.12,.82)' }, { opacity: 1, transform: 'scale(.95,1.06)', offset: .45 }, { opacity: 1, transform: 'scale(1)' }], 380, 300, POP);
      var canX = cx + S * .5, canY = cy + S * .5, can = node(stage, canX, canY, S * .78, S * .78, svg('0 0 100 100', CAN_BODY));
      an(run, can, [{ opacity: 0, transform: 'translateY(30%) scale(.6)' }, { opacity: 1, transform: 'none' }], 260, 0, POP);
      var lid = node(stage, canX, canY, S * .78, S * .78, svg('0 0 100 100', CAN_LID));
      an(run, lid, [{ opacity: 0, transform: 'translateY(30%) scale(.6)' }, { opacity: 1, transform: 'none', offset: .45 }, { opacity: 1, transform: 'translate(' + r1(S * .1) + 'px,' + r1(-S * .55) + 'px) rotate(-38deg)', offset: .75 }, { opacity: 0, transform: 'translate(' + r1(S * .3) + 'px,' + r1(-S * .3) + 'px) rotate(-70deg)' }], 600, 0, OUT);
      var pop = node(stage, canX + S * .42, canY - S * .42, null, null, '啵！', 'pfx-big', 'font-size:' + r1(clamp(u * 5, 16, 28)) + 'px;color:#3E8E5A;text-shadow:' + outline('#FFF8EC', 2.4));
      an(run, pop, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1.15)', offset: .4 }, { opacity: 1, transform: 'scale(1)', offset: .7 }, { opacity: 0, transform: 'scale(1) translateY(-8px)' }], 520, 240, OUT);
      var pf = clamp(u * 6.4, 20, 38), purr = node(stage, cx + cs * .48, catY - cs * .3, null, null, '呼嚕～', 'pfx-big', 'font-size:' + r1(pf) + 'px;color:#5C9E6C;text-shadow:' + outline('#FFF8EC', pf * .12));
      an(run, purr, [{ opacity: 0, transform: 'translate(-10px,10px) rotate(-8deg) scale(.6)' }, { opacity: 1, transform: 'translate(0,0) rotate(-6deg) scale(1)', offset: .35 }, { opacity: 1, transform: 'translate(6px,-10px) rotate(-4deg)', offset: .8 }, { opacity: 0, transform: 'translate(8px,-16px) rotate(-4deg)' }], 1000, 420, OUT);
      label(run, stage, cx, Math.min(cy + S * 1.12, H - u * 6), msg, clamp(u * 4, 13, 20), 380);
      fadeOut(run, stage, 1260, 240);
      return 1500;
    });
  }

  /* ───────── 淘汰（鑽進紙箱、暫停營業） ───────── */
  function boxScene(run, par, x, y, bs, label, catHtml, catFrom, t0) {
    // 回傳各層，讓呼叫者排動畫：back、cat、front、flapL、flapR
    var g = {};
    g.back = node(par, x, y, bs, bs, BOX_BACK);
    g.cat = catHtml ? node(par, catFrom ? catFrom.x : x, catFrom ? catFrom.y : y, catFrom ? catFrom.s : bs * .7, catFrom ? catFrom.s : bs * .7, catHtml) : null;
    g.front = node(par, x, y, bs, bs, boxFront(label));
    g.fl = node(par, x, y, bs, bs, FLAP_L, null, 'transform-origin:18% 38%');
    g.fr = node(par, x, y, bs, bs, FLAP_R, null, 'transform-origin:82% 38%');
    return g;
  }
  function out(o) {
    return begin('main', o, 2000, function (run, reduce, o) {
      var W = run.W, H = run.H, u = run.u, root = run.root, coat = COAT[o.coat] ? o.coat : 'orange', who = esc(o.who || '');
      var msg = (who ? who + ' ' : '') + '暫停營業…';
      if (reduce) return simple(run, catSvg('sad', coat), '淘汰', msg, 2000);
      var av = o.avatar ? pt(run, o.avatar) : null;
      if (!inside(run, av, 0)) av = null;
      var bs = av ? clamp(u * 27, 92, 140) : clamp(u * 32, 104, 170), ax = W / 2, ay = H * .45;
      if (av) {
        ax = clamp(av.x, bs * .95, W - bs * .95);
        ay = av.y < H * .55 ? av.y + av.h * .5 + bs * .42 : av.y - av.h * .5 - bs * .5;
        ay = clamp(ay, bs * .55, H - bs * .9);
      }
      var stage = full(root);
      var dir = ax - bs * 1.05 < bs * .35 ? 1 : -1; // 貓從哪一側跳進來
      var cs = bs * .74, ground = ay + bs * .42, sx = ax + dir * bs * 1.0, sy = ground - cs * .46;
      var g = boxScene(run, stage, ax, ay, bs, '暫停營業', catSvg('sad', coat), { x: sx, y: sy, s: cs });
      an(run, g.back, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], 260, 0, POP);
      an(run, g.front, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], 260, 0, POP);
      an(run, g.fl, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], 260, 0, POP);
      an(run, g.fr, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], 260, 0, POP);
      // 貓：出現 → 嘆氣 → 跳進箱子 → 縮進去
      var dx = ax - sx, cyIn = ay - bs * .14 - sy;
      an(run, g.cat, [{ opacity: 0, transform: 'translate(0,0) scale(.7)', offset: 0 }, { opacity: 1, transform: 'translate(0,0) scale(1)', offset: .12 },
        { opacity: 1, transform: 'translate(0,' + r1(cs * .04) + 'px) scale(1.04,.92)', offset: .24 }, { opacity: 1, transform: 'translate(0,0) scale(1)', offset: .34 },
        { opacity: 1, transform: 'translate(' + r1(dx * .55) + 'px,' + r1(-bs * .55) + 'px) scale(.92) rotate(' + (dir < 0 ? 8 : -8) + 'deg)', offset: .55 },
        { opacity: 1, transform: 'translate(' + r1(dx) + 'px,' + r1(cyIn) + 'px) scale(.72)', offset: .72 },
        { opacity: 1, transform: 'translate(' + r1(dx) + 'px,' + r1(cyIn + bs * .26) + 'px) scale(.6)', offset: .9 },
        { opacity: 0, transform: 'translate(' + r1(dx) + 'px,' + r1(cyIn + bs * .3) + 'px) scale(.6)' }], 1250, 0, 'ease-in-out');
      // 蓋上
      an(run, g.fl.c, [{ transform: 'rotate(-118deg)' }, { transform: 'rotate(4deg)', offset: .7 }, { transform: 'rotate(-10deg)', offset: .85 }, { transform: 'rotate(0deg)' }], 380, 1120, 'ease-in');
      an(run, g.fr.c, [{ transform: 'rotate(118deg)' }, { transform: 'rotate(-4deg)', offset: .7 }, { transform: 'rotate(10deg)', offset: .85 }, { transform: 'rotate(0deg)' }], 380, 1200, 'ease-in');
      // 蓋好之後箱子抖一下，飄出「…」
      var wob = [{ transform: 'none' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(2.4deg)' }, { transform: 'rotate(-1.2deg)' }, { transform: 'none' }];
      an(run, g.front.c, wob, 360, 1560, 'ease-in-out', { fill: 'none' });
      an(run, g.back.c, wob, 360, 1560, 'ease-in-out', { fill: 'none' });
      var dots = node(stage, ax + bs * .38, ay - bs * .42, null, null, '…', 'pfx-big', 'font-size:' + r1(bs * .3) + 'px;color:#7D8FD0;text-shadow:' + outline('#FFF8EC', 2));
      an(run, dots, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], 260, 1560, OUT);
      label(run, stage, ax, Math.min(ay + bs * .66, H - u * 4), msg, clamp(u * 3.8, 12, 18), 300);
      fadeOut(run, stage, 1760, 240);
      return 2000;
    });
  }

  /* ───────── 最終勝利 ───────── */
  function victory(o) {
    return begin('main', o, 3000, function (run, reduce, o) {
      var W = run.W, H = run.H, u = run.u, root = run.root, coat = COAT[o.coat] ? o.coat : 'orange', who = esc(o.who || '');
      var lines = (o.lines && o.lines.slice ? o.lines.slice(0, 3) : []);
      if (reduce) return simple(run, catSvg('crown', coat), '今日喵皇', who, 3000);
      var cx = W / 2, cs = clamp(u * 44, 130, 250), cy = Math.max(H * .36, cs * .62);
      var glow = full(root, '', 'background:radial-gradient(circle at 50% ' + r1(cy / H * 100) + '%,rgba(255,231,150,.97) 0,rgba(253,240,200,.93) 34%,rgba(251,243,228,.86) 70%,rgba(244,226,196,.8) 100%)');
      an(run, glow, [{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .86 }, { opacity: 0 }], 3000, 0, 'linear');
      var stage = full(root);
      var rays = node(stage, cx, cy, cs * 2.6, cs * 2.6, raysSvg('#FFF3C4', 18));
      an(run, rays, [{ opacity: 0, transform: 'scale(.5) rotate(0deg)' }, { opacity: .9, transform: 'scale(1) rotate(10deg)', offset: .15 }, { opacity: .9, transform: 'scale(1) rotate(30deg)' }], 2700, 100, 'linear');
      // 彩帶
      var cols = ['#F7A1B4', '#9AC8A0', '#9BC9E8', '#F1D581', '#B6A1DB', '#F1AE72', '#E9A9C4', '#7CC5B8'], i, c, s, x, d, del, rot;
      var nconf = W * H > 600000 ? 46 : 34;
      for (i = 0; i < nconf; i++) {
        s = clamp(u * rnd(1.6, 2.6), 6, 16); x = rnd(0, W); d = rnd(1500, 2300); del = rnd(150, 1100); rot = rnd(-540, 540);
        c = D.createElement('div');
        c.className = 'pfx-dot';
        c.style.cssText = 'left:' + r1(x) + 'px;top:' + r1(-s * 2) + 'px;width:' + r1(i % 3 === 0 ? s : s * .62) + 'px;height:' + r1(s) + 'px;background:' + cols[i % cols.length] + ';border-radius:' + (i % 3 === 0 ? '50%' : '2px') + ';box-shadow:0 0 0 1px rgba(74,51,40,.55)';
        stage.appendChild(c);
        an(run, c, [{ transform: 'translate(0,0) rotate(0deg)' }, { transform: 'translate(' + r1(rnd(-W * .12, W * .12)) + 'px,' + r1(H + s * 4) + 'px) rotate(' + r1(rot) + 'deg)' }], d, del, 'cubic-bezier(.3,.1,.6,1)');
      }
      // 貓 → 皇冠掉下來 → 換成得意臉
      var c1 = node(stage, cx, cy, cs, cs, catSvg('idle', coat));
      an(run, c1, [{ opacity: 0, transform: 'scale(.3) translateY(20%)' }, { opacity: 1, transform: 'scale(1.08)', offset: .6 }, { opacity: 1, transform: 'scale(1)' }], 380, 80, POP);
      an(run, c1.c, [{ opacity: 1 }, { opacity: 0 }], 80, 940, 'linear');
      var c2 = node(stage, cx, cy, cs, cs, catSvg('crown', coat));
      an(run, c2.c, [{ opacity: 0, transform: 'scale(1)' }, { opacity: 1, transform: 'scale(1.06,.94)', offset: .3 }, { opacity: 1, transform: 'scale(1)' }], 300, 940, POP);
      var cr = node(stage, cx, cy - cs * .25, cs * .34, cs * .28, CROWN);
      an(run, cr, [{ opacity: 0, transform: 'translateY(' + r1(-cy) + 'px) rotate(-30deg)' }, { opacity: 1, transform: 'translateY(' + r1(-cs * .1) + 'px) rotate(8deg)', offset: .75 }, { opacity: 1, transform: 'translateY(0) rotate(6deg)', offset: .9 }, { opacity: 0, transform: 'translateY(0) rotate(6deg)' }], 480, 480, 'ease-in');
      sparks(run, stage, cx, cy - cs * .3, 10, cs * .75, 950, clamp(u * 5, 14, 30));
      // 標題
      var ft = clamp(u * 12.5, 36, 76), ty = Math.min(cy + cs * .62, H - ft * 2.6);
      var rib = node(stage, cx, ty + ft * .04, ft * 6.4, ft * 1.72, RIBBON);
      an(run, rib, [{ opacity: 0, transform: 'scaleX(.2)' }, { opacity: 1, transform: 'scaleX(1.05)', offset: .6 }, { opacity: 1, transform: 'none' }], 360, 980, OUT);
      var t = node(stage, cx, ty, null, null, '今日喵皇', 'pfx-big', 'font-size:' + r1(ft) + 'px;color:#FFE38A;text-shadow:' + outline('#4A3328', ft * .07) + ',0 ' + r1(ft * .12) + 'px 0 rgba(74,51,40,.35)');
      an(run, t, [{ opacity: 0, transform: 'scale(.2) rotate(-8deg)' }, { opacity: 1, transform: 'scale(1.14) rotate(2deg)', offset: .55 }, { opacity: 1, transform: 'scale(1) rotate(0)' }], 440, 1040, POP);
      var y = ty + ft * 1.15;
      if (who) { label(run, stage, cx, y, who, clamp(u * 5, 15, 28), 1250); y += clamp(u * 5, 15, 28) * 2; }
      var lf = clamp(u * 3.9, 13, 20);
      for (i = 0; i < lines.length; i++) {
        var ln = node(stage, cx, y + i * lf * 1.7, null, null, esc(lines[i]), 'pfx-big', 'font-size:' + r1(lf) + 'px;font-weight:700;color:#4A3328;text-shadow:' + outline('#FFF8EC', 2.2));
        an(run, ln, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 300, 1450 + i * 150, OUT);
      }
      fadeOut(run, stage, 2620, 380);
      return 3000;
    });
  }

  /* ───────── 出牌效果 ───────── */
  var KCOL = { panic: '#E76D79', calm: '#9AC8A0', nope: '#E9A9C4', zoom: '#F1AE72', dayoff: '#9BC9E8', vision: '#B6A1DB', shuffle: '#F1D581', favor: '#F3C9A5', bottom: '#7CC5B8', reverse: '#7FB7D6', fate: '#8E86C9', target: '#F29A85', xray: '#79C29A', clone: '#D3A6D8' };
  var USE_MS = { nope: 800, zoom: 800, dayoff: 850, vision: 900, shuffle: 800, fate: 900, favor: 800, bottom: 850, reverse: 700, target: 900, xray: 800, clone: 800 };
  function use(kind, o) {
    o = o || {};
    var ms = USE_MS[kind] || 600;
    return begin('main', o, ms, function (run, reduce, o) {
      var W = run.W, H = run.H, u = run.u, root = run.root, cx = W / 2, cy = H * .45;
      var from = pt(run, o.from), to = pt(run, o.to), p = PC(), m = p && p.META ? p.META[kind] : null;
      if (reduce) return simple(run, p ? '<div style="color:' + (KCOL[kind] || '#4A3328') + ';width:100%;height:100%">' + p.icon(kind) + '</div>' : '', m ? m.zh : '', '', ms);
      var stage = full(root), i, n, s, a;
      switch (kind) {
        case 'nope': {
          var ps = clamp(u * 44, 130, 260);
          popBurst(run, stage, cx, cy, ps * 1.15, '#FBD7E5', 230);
          var paw = node(stage, cx, cy, ps * .77, ps, pawSvg('calico'));
          an(run, paw, [{ opacity: 1, transform: 'translate(' + r1(W * .5 + ps) + 'px,' + r1(-ps * .2) + 'px) rotate(-40deg)' }, { opacity: 1, transform: 'translate(0,0) rotate(-8deg)', offset: .32 },
            { opacity: 1, transform: 'translate(0,0) rotate(-4deg) scale(1.04,.96)', offset: .52 }, { opacity: 0, transform: 'translate(' + r1(-W * .5 - ps) + 'px,' + r1(ps * .1) + 'px) rotate(-30deg)' }], 800, 0, 'cubic-bezier(.6,0,.3,1)');
          var bam = node(stage, cx - ps * .32, cy - ps * .42, null, null, '啪！', 'pfx-big', 'font-size:' + r1(clamp(u * 10, 30, 60)) + 'px;color:#C2406E;text-shadow:' + outline('#FFF8EC', 3));
          an(run, bam, [{ opacity: 0, transform: 'scale(.3) rotate(-20deg)' }, { opacity: 1, transform: 'scale(1.15) rotate(-12deg)', offset: .4 }, { opacity: 1, transform: 'scale(1) rotate(-12deg)', offset: .75 }, { opacity: 0, transform: 'scale(1) rotate(-12deg)' }], 520, 250, POP);
          break;
        }
        case 'zoom': {
          var rw = clamp(u * 38, 120, 220), rh = rw * 64 / 96, ry = cy;
          for (i = 0; i < 6; i++) {
            n = node(stage, cx, ry - rh * .3 + i * rh * .14, W * .9, Math.max(2, u * .7), '', null, 'background:#fff;border-radius:4px;box-shadow:0 0 0 1px rgba(74,51,40,.25);transform-origin:100% 50%');
            an(run, n.c, [{ opacity: 0, transform: 'scaleX(0)' }, { opacity: .9, transform: 'scaleX(.6)', offset: .5 }, { opacity: 0, transform: 'scaleX(1) translateX(30%)' }], 520, 60 + i * 40, 'ease-out');
          }
          var rc = node(stage, cx, ry, rw, rh, catSvg('wild', 'gray', { pose: 'run' }));
          an(run, rc, [{ transform: 'translate(' + r1(-W * .5 - rw) + 'px,0)' }, { transform: 'translate(' + r1(-W * .1) + 'px,' + r1(-rh * .12) + 'px)', offset: .35 }, { transform: 'translate(' + r1(W * .1) + 'px,0)', offset: .55 }, { transform: 'translate(' + r1(W * .5 + rw) + 'px,' + r1(-rh * .1) + 'px)' }], 800, 0, 'cubic-bezier(.45,.1,.55,.9)');
          for (i = 0; i < 4; i++) {
            s = clamp(u * 7, 22, 40);
            n = node(stage, cx - W * .25 + i * W * .14, ry + rh * .42, s, s * .62, '', null, 'background:#FFF8EA;border-radius:50%;box-shadow:0 0 0 2px #4A3328');
            an(run, n, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1)', offset: .3 }, { opacity: 0, transform: 'scale(1.4) translateY(-6px)' }], 420, 150 + i * 90, OUT);
          }
          break;
        }
        case 'dayoff': {
          var bs = clamp(u * 30, 96, 160), cat = catSvg('sleep', 'snow', { head: true });
          var g = boxScene(run, stage, cx, cy, bs, '休息中', cat, { x: cx, y: cy - bs * .12, s: bs * .62 });
          g.cat.c.style.height = r1(bs * .62 * 72 / 92) + 'px'; g.cat.c.style.top = r1(-bs * .62 * 36 / 92) + 'px';
          [g.back, g.front, g.fl, g.fr].forEach(function (e) { an(run, e, [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'none' }], 220, 0, POP); });
          an(run, g.fl.c, [{ transform: 'rotate(-118deg)' }, { transform: 'rotate(-118deg)', offset: .3 }, { transform: 'rotate(0deg)' }], 520, 0, 'ease-in');
          an(run, g.fr.c, [{ transform: 'rotate(118deg)' }, { transform: 'rotate(118deg)', offset: .35 }, { transform: 'rotate(0deg)' }], 520, 0, 'ease-in');
          an(run, g.cat, [{ opacity: 0, transform: 'translateY(30%)' }, { opacity: 1, transform: 'translateY(0)', offset: .4 }, { opacity: 1, transform: 'translateY(0)', offset: .6 }, { opacity: 1, transform: 'translateY(45%)' }], 460, 0, 'ease-in-out');
          for (i = 0; i < 3; i++) {
            s = clamp(u * (5 + i * 1.6), 16, 40);
            n = node(stage, cx + bs * (.28 + i * .14), cy - bs * (.36 + i * .18), null, null, 'Z', 'pfx-big', 'font-size:' + r1(s) + 'px;color:#6C8FC8;text-shadow:' + outline('#FFF8EC', 2.2));
            an(run, n, [{ opacity: 0, transform: 'translate(-6px,8px) scale(.5)' }, { opacity: 1, transform: 'translate(0,0) scale(1)', offset: .5 }, { opacity: 0, transform: 'translate(6px,-8px) scale(1)' }], 420, 430 + i * 80, OUT);
          }
          an(run, g.front.c, [{ transform: 'none' }, { transform: 'scale(1.04,.95)' }, { transform: 'none' }], 200, 520, 'ease-out', { fill: 'none' });
          break;
        }
        case 'vision': {
          var cw = clamp(u * 15, 50, 92), ob = clamp(u * 34, 110, 210);
          var orb = node(stage, cx, cy + cw * .55, ob, ob, '', null, 'border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.95) 0,rgba(214,196,246,.8) 30%,rgba(182,161,219,.35) 55%,rgba(182,161,219,0) 72%)');
          an(run, orb, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.1)', offset: .3 }, { opacity: .8, transform: 'scale(.95)', offset: .6 }, { opacity: 0, transform: 'scale(1.2)' }], 900, 0, 'ease-out');
          var pos = [[-1.25, -.72, -16], [0, -.98, 0], [1.25, -.72, 16]];
          for (i = 0; i < 3; i++) {
            n = node(stage, cx, cy + cw * .55, cw, cw * 1.4, cardBack(cw));
            an(run, n, [{ opacity: 0, transform: 'translate(0,0) scale(.3) rotate(0deg)' }, { opacity: 1, transform: 'translate(' + r1(pos[i][0] * cw) + 'px,' + r1(pos[i][1] * cw) + 'px) scale(1.05) rotate(' + pos[i][2] + 'deg)', offset: .4 },
              { opacity: 1, transform: 'translate(' + r1(pos[i][0] * cw) + 'px,' + r1(pos[i][1] * cw - 4) + 'px) scale(1) rotate(' + pos[i][2] + 'deg)', offset: .78 }, { opacity: 0, transform: 'translate(' + r1(pos[i][0] * cw) + 'px,' + r1(pos[i][1] * cw - 10) + 'px) scale(1) rotate(' + pos[i][2] + 'deg)' }], 860, 40 + i * 70, OUT);
          }
          sparks(run, stage, cx, cy + cw * .55, 8, ob * .6, 200, clamp(u * 4.4, 12, 26), ['#FFFFFF', '#E7DAFF', '#FFE58A']);
          break;
        }
        case 'shuffle': {
          var rr = clamp(u * 22, 70, 140), ring = node(stage, cx, cy, rr * 2, rr * 2, '');
          var bcol = ['#F7A1B4', '#9AC8A0', '#9BC9E8', '#F1D581', '#B6A1DB', '#F1AE72', '#FFF8EC'];
          for (i = 0; i < 14; i++) {
            a = i / 14 * 2 * PI; s = clamp(u * rnd(3, 5.2), 10, 28);
            var b = D.createElement('div');
            b.className = 'pfx-dot';
            b.style.cssText = 'left:' + r1(rr + Math.cos(a) * rr * rnd(.55, 1) - s * .35) + 'px;top:' + r1(rr + Math.sin(a) * rr * rnd(.55, 1) - s * .5) + 'px;width:' + r1(s * .7) + 'px;height:' + r1(s) + 'px;background:' + bcol[i % bcol.length] + ';border-radius:2px;box-shadow:0 0 0 1.5px #4A3328;transform:rotate(' + r1(a * 57.3) + 'deg)';
            ring.c.appendChild(b);
          }
          an(run, ring.c, [{ opacity: 0, transform: 'scale(.2) rotate(0deg)' }, { opacity: 1, transform: 'scale(1.05) rotate(260deg)', offset: .45 }, { opacity: 1, transform: 'scale(.9) rotate(460deg)', offset: .75 }, { opacity: 0, transform: 'scale(.4) rotate(620deg)' }], 800, 0, 'cubic-bezier(.3,.2,.6,1)');
          var sw = node(stage, cx, cy, rr * 1.2, rr * 1.2, svg('0 0 100 100', '<path d="M50,50m-10,0a10,10 0 1,1 20,0a18,18 0 1,1 -36,0a26,26 0 1,1 52,0a34,34 0 1,1 -68,0" fill="none" stroke="#fff" stroke-width="5" opacity=".9"/>'));
          an(run, sw.c, [{ opacity: 0, transform: 'rotate(0deg) scale(.5)' }, { opacity: 1, transform: 'rotate(-200deg) scale(1)', offset: .5 }, { opacity: 0, transform: 'rotate(-360deg) scale(1.1)' }], 760, 0, 'ease-out');
          break;
        }
        case 'fate': {
          var fw = clamp(u * 15, 50, 92), gap = fw * 1.3, cards = [];
          for (i = 0; i < 3; i++) {
            cards[i] = node(stage, cx + (i - 1) * gap, cy + fw * .3, fw, fw * 1.4, cardBack(fw));
            an(run, cards[i], [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], 220, i * 50, POP);
          }
          an(run, cards[0].c, [{ transform: 'translate(0,0)' }, { transform: 'translate(0,0)', offset: .1 }, { transform: 'translate(' + r1(gap) + 'px,' + r1(-fw * .7) + 'px) rotate(8deg)', offset: .55 }, { transform: 'translate(' + r1(gap * 2) + 'px,0)' }], 520, 260, 'ease-in-out');
          an(run, cards[2].c, [{ transform: 'translate(0,0)' }, { transform: 'translate(0,0)', offset: .1 }, { transform: 'translate(' + r1(-gap) + 'px,' + r1(fw * .5) + 'px) rotate(-8deg)', offset: .55 }, { transform: 'translate(' + r1(-gap * 2) + 'px,0)' }], 520, 260, 'ease-in-out');
          var fg = node(stage, cx, cy - fw * .75, fw * 2.6, fw * 2.6, '', null, 'border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.95) 0,rgba(201,181,242,.6) 35%,rgba(201,181,242,0) 70%)');
          an(run, fg, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)', offset: .4 }, { opacity: 0, transform: 'scale(1.3)' }], 800, 80, 'ease-out');
          var fpaw = node(stage, cx, cy - fw * .95, fw * 1.25, fw * 1.62, pawSvg('snow'));
          an(run, fpaw, [{ opacity: 0, transform: 'translateY(-60%) rotate(180deg)' }, { opacity: 1, transform: 'translateY(0) rotate(180deg)', offset: .3 }, { opacity: 1, transform: 'translateY(6%) rotate(180deg)', offset: .7 }, { opacity: 0, transform: 'translateY(-40%) rotate(180deg)' }], 860, 0, OUT);
          sparks(run, stage, cx, cy + fw * .3, 9, gap * 1.6, 380, clamp(u * 4.4, 12, 26), ['#FFE58A', '#FFFFFF', '#C9B5F2']);
          break;
        }
        case 'favor': {
          var f0 = from || { x: cx - W * .25, y: cy + u * 8 }, f1 = to || { x: cx + W * .25, y: cy - u * 8 };
          var bw = clamp(u * 22, 70, 130), bowl = node(stage, f0.x, f0.y, bw, bw * .7, BOWL);
          var mx = (f1.x - f0.x), my = (f1.y - f0.y);
          an(run, bowl, [{ opacity: 0, transform: 'translate(0,0) scale(.4)' }, { opacity: 1, transform: 'translate(0,0) scale(1)', offset: .18 },
            { opacity: 1, transform: 'translate(' + r1(mx * .5) + 'px,' + r1(my * .5 - bw * .6) + 'px) scale(1.05) rotate(-6deg)', offset: .55 },
            { opacity: 1, transform: 'translate(' + r1(mx) + 'px,' + r1(my) + 'px) scale(1) rotate(0deg)', offset: .82 }, { opacity: 0, transform: 'translate(' + r1(mx) + 'px,' + r1(my) + 'px) scale(1.1)' }], 800, 0, 'ease-in-out');
          var q = node(stage, f1.x + bw * .45, f1.y - bw * .55, null, null, '？', 'pfx-big', 'font-size:' + r1(bw * .42) + 'px;color:#E8875E;text-shadow:' + outline('#FFF8EC', 2.4));
          an(run, q, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1.15)', offset: .5 }, { opacity: 0, transform: 'scale(1)' }], 300, 520, POP);
          break;
        }
        case 'bottom': {
          var sw2 = clamp(u * 60, 220, 380), sh = sw2 * .5, sofaY = cy - sh * .15, kc = sw2 * .17, kh = kc * 1.4;
          var kx = cx - sw2 * .06, ky0 = sofaY + sh * .08, dy = sh * .5 + kh * .62 - sh * .08, pwW = kc * 1.05, pwH = pwW * 1.3, py0 = ky0 - kh * .3 - pwH * .15;
          var fc = node(stage, kx, ky0, kc, kh, cardBack(kc));
          var bp = node(stage, kx, py0, pwW, pwH, pawSvg('orange'), null, 'transform:rotate(180deg)');
          var sofa = node(stage, cx, sofaY, sw2, sh, SOFA);
          an(run, sofa, [{ opacity: 0, transform: 'translateY(-12%) scale(.96)' }, { opacity: 1, transform: 'none', offset: .2 }, { opacity: 1, transform: 'none', offset: .84 }, { opacity: 0, transform: 'none' }], 850, 0, OUT);
          an(run, fc, [{ opacity: 1, transform: 'translateY(0) rotate(0deg)' }, { opacity: 1, transform: 'translateY(0) rotate(0deg)', offset: .25 }, { opacity: 1, transform: 'translateY(' + r1(dy) + 'px) rotate(-10deg)', offset: .58 },
            { opacity: 1, transform: 'translateY(' + r1(dy) + 'px) rotate(-7deg)', offset: .84 }, { opacity: 0, transform: 'translateY(' + r1(dy) + 'px) rotate(-7deg)' }], 850, 0, 'ease-out');
          an(run, bp, [{ transform: 'translateY(0)' }, { transform: 'translateY(0)', offset: .2 }, { transform: 'translateY(' + r1(dy * .82) + 'px)', offset: .55 }, { transform: 'translateY(' + r1(dy * .82) + 'px)', offset: .66 }, { transform: 'translateY(0)', offset: .9 }, { transform: 'translateY(0)' }], 850, 0, 'ease-in-out');
          sparks(run, stage, kx, ky0 + dy, 6, kc * 1.3, 480, clamp(u * 4, 12, 24));
          break;
        }
        case 'reverse': {
          var rs = clamp(u * 38, 120, 230), ar = node(stage, cx, cy, rs, rs, arrowsSvg());
          an(run, ar, [{ opacity: 0, transform: 'scale(.3) rotate(0deg)' }, { opacity: 1, transform: 'scale(1.08) rotate(-200deg)', offset: .5 }, { opacity: 1, transform: 'scale(1) rotate(-330deg)', offset: .8 }, { opacity: 0, transform: 'scale(.9) rotate(-360deg)' }], 700, 0, 'cubic-bezier(.3,.3,.4,1)');
          break;
        }
        case 'target': {
          var tp = to || { x: cx, y: cy }, ts = clamp(u * 24, 76, 140);
          var ringT = node(stage, tp.x, tp.y, ts, ts, svg('-50 -50 100 100', '<circle r="36" fill="none" stroke="#E8546A" stroke-width="6"/><circle r="36" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 8"/><path d="M0,-48V-26M0,48V26M-48,0H-26M48,0H26" fill="none" stroke="#E8546A" stroke-width="6"/>'));
          an(run, ringT, [{ opacity: 0, transform: 'scale(2.6) rotate(90deg)' }, { opacity: 1, transform: 'scale(.92) rotate(0deg)', offset: .4 }, { opacity: 1, transform: 'scale(1.06)', offset: .55 }, { opacity: 1, transform: 'scale(1)', offset: .8 }, { opacity: 0, transform: 'scale(1.1)' }], 900, 0, OUT);
          var fp = from || { x: tp.x < W / 2 ? W + ts : -ts, y: tp.y + ts * .3 }, ang = Math.atan2(tp.y - fp.y, tp.x - fp.x) * 180 / PI + 90;
          var pw = node(stage, tp.x, tp.y, ts * .7, ts * .91, pawSvg('orange'), null, 'transform:rotate(' + r1(ang) + 'deg)');
          var dd = Math.sqrt((tp.x - fp.x) * (tp.x - fp.x) + (tp.y - fp.y) * (tp.y - fp.y)) || 1, ux = (fp.x - tp.x) / dd, uy = (fp.y - tp.y) / dd;
          an(run, pw, [{ opacity: 0, transform: 'translate(' + r1(ux * ts * 2.2) + 'px,' + r1(uy * ts * 2.2) + 'px)' }, { opacity: 1, transform: 'translate(' + r1(ux * ts * .78) + 'px,' + r1(uy * ts * .78) + 'px)', offset: .45 }, { opacity: 1, transform: 'translate(' + r1(ux * ts * .9) + 'px,' + r1(uy * ts * .9) + 'px)', offset: .8 }, { opacity: 0, transform: 'translate(' + r1(ux * ts * 1.4) + 'px,' + r1(uy * ts * 1.4) + 'px)' }], 900, 60, OUT);
          var tf = clamp(u * 7, 22, 40), tx2 = tp.x, ty2 = tp.y - ts * .78;
          if (ty2 < tf * 1.2) { tx2 = clamp(tp.x + (tp.x < W / 2 ? 1 : -1) * (ts * .45 + tf * 2.3), tf * 2.3, W - tf * 2.3); ty2 = tp.y + ts * .66; } // 上面沒位置 → 放旁邊，避開從下面伸來的爪子
          var jt = node(stage, tx2, ty2, null, null, '就是你！', 'pfx-big', 'font-size:' + r1(tf) + 'px;color:#E8546A;text-shadow:' + outline('#FFF8EC', tf * .1));
          an(run, jt, [{ opacity: 0, transform: 'scale(.3) rotate(-10deg)' }, { opacity: 1, transform: 'scale(1.15) rotate(-6deg)', offset: .45 }, { opacity: 1, transform: 'scale(1) rotate(-6deg)', offset: .8 }, { opacity: 0, transform: 'scale(1) rotate(-6deg)' }], 560, 330, POP);
          break;
        }
        case 'xray': {
          var ls = clamp(u * 26, 80, 150), xp = keep(run, to || { x: cx, y: cy }, ls * 1.05, ls * .8);
          var lens = node(stage, xp.x, xp.y, ls, ls, LENS);
          an(run, lens, [{ opacity: 0, transform: 'translate(' + r1(-ls * .9) + 'px,' + r1(-ls * .2) + 'px) rotate(-20deg)' }, { opacity: 1, transform: 'translate(' + r1(-ls * .5) + 'px,' + r1(-ls * .4) + 'px) rotate(-10deg)', offset: .25 },
            { opacity: 1, transform: 'translate(' + r1(ls * .05) + 'px,' + r1(-ls * .25) + 'px) rotate(6deg)', offset: .6 }, { opacity: 1, transform: 'translate(' + r1(ls * .12) + 'px,' + r1(-ls * .2) + 'px) rotate(8deg)', offset: .8 }, { opacity: 0, transform: 'translate(' + r1(ls * .2) + 'px,' + r1(-ls * .1) + 'px) rotate(10deg)' }], 800, 0, 'ease-in-out');
          sparks(run, stage, xp.x - ls * .05, xp.y - ls * .35, 6, ls * .7, 470, clamp(u * 4, 12, 24), ['#FFFFFF', '#BFF0D6', '#FFE58A']);
          break;
        }
        case 'clone': {
          var kw = clamp(u * 17, 56, 100), cp = keep(run, to || { x: cx, y: cy }, kw * 1.05, kw * .85);
          for (i = 0; i < 3; i++) {
            n = node(stage, cp.x, cp.y, kw * 1.6, kw * 1.6, '', null, 'border-radius:50%;box-shadow:0 0 0 3px #D3A6D8,inset 0 0 0 2px #fff');
            an(run, n, [{ opacity: .9, transform: 'scale(.3)' }, { opacity: 0, transform: 'scale(1.6)' }], 620, i * 110, 'ease-out');
          }
          var c0 = node(stage, cp.x, cp.y, kw, kw * 1.4, cardBack(kw));
          an(run, c0, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none', offset: .25 }, { opacity: 1, transform: 'translateX(' + r1(-kw * .4) + 'px) rotate(-6deg)', offset: .6 }, { opacity: 0, transform: 'translateX(' + r1(-kw * .45) + 'px) rotate(-6deg)' }], 800, 0, OUT);
          var gh = node(stage, cp.x, cp.y, kw, kw * 1.4, cardBack(kw));
          an(run, gh, [{ opacity: 0, transform: 'none' }, { opacity: .55, transform: 'none', offset: .25 }, { opacity: .7, transform: 'translateX(' + r1(kw * .4) + 'px) rotate(6deg)', offset: .6 }, { opacity: 0, transform: 'translateX(' + r1(kw * .5) + 'px) rotate(6deg)' }], 800, 0, OUT);
          sparks(run, stage, cp.x, cp.y, 6, kw * 1.1, 360, clamp(u * 4, 12, 24), ['#FFFFFF', '#F3D3F6', '#FFE58A']);
          break;
        }
        default: { // 其他：柔和的小爆開＋圖示
          var ds = clamp(u * 20, 64, 120), col = KCOL[kind] || (m && m.accent) || '#F1D581', pos2 = keep(run, to || { x: cx, y: cy }, ds * .8, ds * .8);
          var rg = node(stage, pos2.x, pos2.y, ds * 1.6, ds * 1.6, '', null, 'border-radius:50%;box-shadow:0 0 0 ' + r1(ds * .06) + 'px ' + col);
          an(run, rg, [{ opacity: .9, transform: 'scale(.3)' }, { opacity: 0, transform: 'scale(1.3)' }], 560, 0, 'ease-out');
          var ic = node(stage, pos2.x, pos2.y, ds, ds, p ? p.icon(kind) : '', null, 'border-radius:50%;padding:' + r1(ds * .2) + 'px;background:' + col + ';color:#FFF9EE;box-shadow:0 0 0 2px #4A3328,0 0 0 ' + r1(ds * .06) + 'px #FFF8EC');
          an(run, ic, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1.12)', offset: .35 }, { opacity: 1, transform: 'scale(1)', offset: .75 }, { opacity: 0, transform: 'scale(1.05)' }], 600, 0, POP);
          sparks(run, stage, pos2.x, pos2.y, 6, ds, 120, clamp(u * 4, 12, 22));
        }
      }
      return ms;
    });
  }

  /* ───────── 組合技 ───────── */
  function combo(o) {
    return begin('main', o, 900, function (run, reduce, o) {
      var W = run.W, H = run.H, u = run.u, root = run.root, kind = o.kind, five = kind === 'five';
      var n = five ? 5 : clamp(+o.n || 2, 1, 5), coats = [], i;
      for (i = 0; i < n; i++) coats.push(five ? CATS[i] : (COAT[kind] ? kind : 'orange'));
      if (reduce) return simple(run, catSvg(CAT_MOOD[coats[0]] || 'sly', coats[0]), five ? '五種不同！' : '組合技！', '', 900);
      var hs = clamp(u * 16, 48, 92), gap = Math.min(hs * 1.02, W * .9 / n), y = H * .45, x0 = W / 2 - (n - 1) * gap / 2;
      var tp = pt(run, o.to) || { x: W / 2, y: H * .12 }, stage = full(root), heads = [];
      var bd = node(stage, W / 2, y - hs * .2, Math.min(W, (n - 1) * gap + hs * 2.6), hs * 2.6, '', null, 'border-radius:50%;background:radial-gradient(closest-side,rgba(255,248,236,.95) 0,rgba(255,248,236,.85) 55%,rgba(255,248,236,0) 100%)');
      an(run, bd, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .65 }, { opacity: 0 }], 900, 0, 'linear');
      var lf = clamp(u * 7.4, 22, 42), lab = node(stage, W / 2, y - hs * 1.02, null, null, five ? '五種不同！' : (n >= 3 ? '三張相同！' : '兩張相同！'), 'pfx-big', 'font-size:' + r1(lf) + 'px;color:#FFB45E;text-shadow:' + outline('#4A3328', Math.max(1.6, lf * .075)) + ',0 ' + r1(lf * .1) + 'px 0 rgba(74,51,40,.3)');
      an(run, lab, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.1)', offset: .5 }, { opacity: 1, transform: 'scale(1)', offset: .8 }, { opacity: 0, transform: 'scale(1) translateY(-6px)' }], 620, 60, POP);
      for (i = 0; i < n; i++) {
        var hx = x0 + i * gap, h = node(stage, hx, y, hs, hs * 72 / 92, catSvg(CAT_MOOD[coats[i]] || 'sly', coats[i], { head: true }));
        heads.push(h);
        an(run, h.c, [{ opacity: 0, transform: 'scale(.2) translateY(30%)' }, { opacity: 1, transform: 'scale(1.1) translateY(-8%)', offset: .5 }, { opacity: 1, transform: 'scale(1)' }], 240, i * 60, POP);
        an(run, h.c, [{ transform: 'translateY(0)' }, { transform: 'translateY(' + r1(-hs * .32) + 'px) rotate(' + (i % 2 ? 6 : -6) + 'deg)', offset: .45 }, { transform: 'translateY(0) scale(1.05,.92)', offset: .85 }, { transform: 'translateY(0)' }], 260, 260 + i * 45, 'ease-in-out', { fill: 'none' });
        an(run, h, [{ opacity: 1, transform: 'translate(0,0) scale(1)' }, { opacity: 0, transform: 'translate(' + r1(tp.x - hx) + 'px,' + r1(tp.y - y) + 'px) scale(.25)' }], 280, 560 + i * 20, IN);
      }
      popBurst(run, stage, tp.x, tp.y, clamp(u * 22, 70, 130), '#FFE58A', 780);
      sparks(run, stage, tp.x, tp.y, 7, clamp(u * 16, 50, 100), 790, clamp(u * 4, 12, 22));
      return 900 + 120;
    });
  }

  /* ───────── 印章 ───────── */
  var TONE = { nope: ['#FCE1EC', '#C2406E', '#FBD7E5'], good: ['#E2F4E5', '#3E8E5A', '#CDEBD3'], bad: ['#FDE3E3', '#C93C4A', '#FBD0D0'], info: ['#ECE6FA', '#6A55B0', '#E2DBF6'] };
  function stamp(text, o) {
    return begin('stamp', o, 900, function (run, reduce, o) {
      var W = run.W, H = run.H, u = run.u, tone = TONE[o.tone] || TONE.info, t = esc(text == null ? '' : text);
      var len = String(text || '').length || 1, fs = Math.min(clamp(u * 11, 28, 68), W * .8 / (len * 1.02 + 1));
      var x = W / 2, y = H * .42;
      if (reduce) {
        var r = node(run.root, x, y, null, null, t, 'pfx-stamp', 'font-size:' + r1(fs) + 'px;color:' + tone[1] + ';background:' + tone[0] + ';transform:rotate(-6deg)');
        an(run, r, [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .8 }, { opacity: 0 }], 900, 0, 'linear');
        return 900;
      }
      popBurst(run, run.root, x, y, Math.min(fs * (len * 1.02 + 1.4) * 1.2, W * .96), tone[2], 40, .5);
      var i, a, ln;
      for (i = 0; i < 6; i++) {
        a = (i / 6) * 2 * PI + .3;
        ln = node(run.root, x + Math.cos(a) * fs * (len * .5 + 1), y + Math.sin(a) * fs * 1.2, fs * .5, Math.max(3, fs * .09), '', null, 'background:' + tone[1] + ';border-radius:4px;transform:rotate(' + r1(a * 57.3) + 'deg)');
        an(run, ln, [{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'scale(1)', offset: .4 }, { opacity: 0, transform: 'translate(' + r1(Math.cos(a) * fs * .5) + 'px,' + r1(Math.sin(a) * fs * .5) + 'px) scale(.6)' }], 420, 200, OUT);
      }
      var s = node(run.root, x, y, null, null, t, 'pfx-stamp', 'font-size:' + r1(fs) + 'px;color:' + tone[1] + ';background:' + tone[0]);
      an(run, s, [{ opacity: 0, transform: 'scale(2.4) rotate(-14deg)' }, { opacity: 1, transform: 'scale(.92) rotate(-5deg)', offset: .3 }, { opacity: 1, transform: 'scale(1.04) rotate(-6deg)', offset: .42 },
        { opacity: 1, transform: 'scale(1) rotate(-6deg)', offset: .78 }, { opacity: 0, transform: 'scale(1.1) rotate(-6deg)' }], 900, 0, 'ease-out');
      return 900;
    });
  }

  function cancel() { stop('main', false); stop('stamp', false); }

  window.PanicFx = {
    alarm: alarm, calm: calm, out: out, victory: victory, use: use, combo: combo, stamp: stamp, cancel: cancel,
    busy: function () { return !!(chans.main || chans.stamp); }
  };
})();

/* 永夜圓桌 ETERNAL NIGHT · 特效（一般 script，載入後是 window.ENFx；先載入 eternal-art.js 的話，發牌與事件牌會用正式牌背）
 *
 * 全部是「不擋操作」的覆蓋層（pointer-events: none），加在 opts.host 裡（host 要是 position relative/absolute；沒給就 fixed 蓋在 body 上）。
 * 每個函式都回傳 Promise<boolean>：正常播完 → true；被 cancel() 或被同頻道的下一個特效取代 → false；不會 throw。
 * 動畫只用 Web Animations 動 transform / opacity；光暈、霧、煙都是放射漸層（沒有 filter、沒有 SVG 濾鏡）；結束靠 setTimeout。
 * 每個特效自己建立的元素都在 90 個以內（發牌、事件牌裡的卡面 SVG 不算，整張牌只是一個圖層）。
 *
 *   ENFx.door({ host })                     1.6 s 兩扇厚重城門朝鏡頭打開，燭光灑進來
 *   ENFx.seat({ host, at })                 0.6 s 在 at 點亮一朵燭火（自己的頻道，可以同時很多個）
 *   ENFx.deal({ host, at })                 0.9 s 身分牌從上方落下、停在 at（結束時 DOM 會移除，請在 resolve 後擺上真正的牌）
 *   ENFx.identity({ host, faction, at })    1.4 s 身分揭曉：'dawn' 金色／'night' 紫色粒子在 at 周圍爆開
 *   ENFx.crown({ host, from, to })          0.8 s 隊長王冠沿弧線從 from 飛到 to
 *   ENFx.lamp({ host, at, ok })             1.6 s ok：星燈點亮＋光環上升；ok:false：燈碎裂、紫黑霧氣滾出
 *   ENFx.judgment({ host, at })             2.4 s 四周燭火逐一熄滅、全場變暗，只剩一道聚光打在 at（沒給就畫面中央）
 *   ENFx.win({ host, side })                3.2 s 'dawn' 日出金光＋「晨曦勝利」；'night' 黑月升起＋紫色日冕＋「永夜降臨」
 *   ENFx.event({ host, html, to })          1.4 s 事件牌（傳入 5:7 卡面 HTML）在中央翻開、停留，再縮小飛向上方（或 to）
 *   ENFx.stamp(text, { host, tone })        0.9 s 蠟封緞帶：tone 'info'｜'good'｜'bad'（自己的頻道，可疊在其他特效上）
 *   ENFx.cancel()                           立刻結束全部、移除 DOM（全部 resolve false）
 *   ENFx.busy()                             是否有特效正在播放
 *
 * at / from / to：DOMRect、{ left, top, width, height }、{ x, y, width, height } 或元素；
 *   會自動換算成 host 內的座標（host 外層被 transform 縮放也沒問題）。
 * 共通 opts：mode 'full'（預設）｜'short'（約 40% 時間）｜'off'（直接 resolve，不顯示）；
 *           reduce（只淡入淡出；系統「減少動態效果」也會自動套用）；theme（主題 id，金色系跟著主題）；noFlash（不做大面積的亮光）。
 */
(function () {
  'use strict';
  if (window.ENFx) return;

  var D = document, PI = Math.PI, TAU = PI * 2;
  var ZH = '"Noto Serif TC","Source Han Serif TC","Songti TC","STSong","PMingLiU",serif';
  var ZHA = "'Noto Serif TC','Source Han Serif TC','Songti TC','STSong','PMingLiU',serif";
  var ENA = "'Cinzel','Cormorant SC','Palatino Linotype',Palatino,'Times New Roman',serif";
  var OUT = 'cubic-bezier(.2,.8,.3,1)', SOFT = 'cubic-bezier(.45,0,.2,1)', HEAVY = 'cubic-bezier(.62,.02,.3,1)', IN = 'cubic-bezier(.5,0,.8,.45)', POP = 'cubic-bezier(.3,1.45,.5,1)';
  var HAS_WAAPI = typeof Element !== 'undefined' && !!Element.prototype.animate;
  // 陣營光色（不隨主題變：晨曦永遠是金色、永夜永遠是紫銀）
  var DAWN = { core: '#FFF8E6', hi: '#FFE2A0', main: '#F2C46E', deep: '#A8742A' };
  var NIGHT = { core: '#F2EDFF', hi: '#D3C4FF', main: '#A88DEE', deep: '#4A2D8C', ink: '#06040B', silver: '#DDE3F2' };
  var WARM = '#FFC978', HOT = '#FFF2D6';
  var FALLBACK = '<div style="width:100%;height:100%;border-radius:5%/3.5%;background:radial-gradient(circle at 50% 40%,#2A2140,#0C0914);box-shadow:inset 0 0 0 2px #D8B26A"></div>';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function r1(v) { return Math.round(v * 10) / 10; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;'; }); }
  function hx(h) {
    h = String(h || '').replace('#', '');
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    var n = parseInt(h, 16);
    return isNaN(n) || h.length !== 6 ? [216, 178, 106] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(h, a) { var c = hx(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.round(clamp(a, 0, 1) * 100) / 100 + ')'; }
  function mixc(a, b, t) { var x = hx(a), y = hx(b), o = '#', i, v; for (i = 0; i < 3; i++) { v = Math.round(x[i] + (y[i] - x[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); } return o; }
  var UID = 0;
  function uid() { UID++; return 'enfx' + UID.toString(36) + '_'; }

  // 主題 → 特效用的金色系（淺色主題的 gold 偏暗，特效改用較亮的 gold2）
  function pal(id) {
    var t = null, v, dark;
    try { t = window.ENArt && window.ENArt.theme ? window.ENArt.theme(id) : null; } catch (e) { t = null; }
    v = t && t.vars ? t.vars : {};
    dark = !t || t.dark !== false;
    var g = v['--en-gold'] || '#D8B26A', g2 = v['--en-gold2'] || '#F2DEAA';
    var acc = dark ? g : g2, hi = dark ? g2 : mixc(g2, '#FFFFFF', .55);
    return { acc: acc, hi: hi, deep: mixc(acc, '#000000', .55) };
  }
  function art(fn, a, b) { var E = window.ENArt; try { return E && E[fn] ? E[fn](a, b) || '' : ''; } catch (e) { return ''; } }

  /* ───────── 樣式（只注入一次） ───────── */
  var CSS = '.enfx{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden;pointer-events:none;z-index:60;font-family:' + ZH + ';-webkit-user-select:none;user-select:none;line-height:1;text-align:left;contain:layout style}' +
    '.enfx.enfx-fixed{position:fixed;z-index:2147483000}' +
    '.enfx *{box-sizing:border-box;margin:0;padding:0;pointer-events:none}' +
    '.enfx-full{position:absolute;left:0;top:0;width:100%;height:100%}' +
    '.enfx-a{position:absolute;width:0;height:0}' +
    '.enfx-c,.enfx-b{position:absolute}' +
    '.enfx-c>svg,.enfx-b>svg,.enfx-full>svg{display:block;width:100%;height:100%;overflow:visible}' +
    '.enfx-g{border-radius:50%}' +
    '.enfx-door{position:absolute;top:0;height:100%;overflow:hidden}' +
    '.enfx-door>svg{position:absolute;left:0;top:0;display:block}' +
    '.enfx-flip{position:absolute;left:0;top:0;width:100%;height:100%;-webkit-transform-style:preserve-3d;transform-style:preserve-3d}' +
    '.enfx-face{position:absolute;left:0;top:0;width:100%;height:100%;-webkit-backface-visibility:hidden;backface-visibility:hidden}' +
    '.enfx-face.enfx-front{-webkit-transform:rotateY(180deg);transform:rotateY(180deg)}' +
    '.enfx-flame{position:absolute;border-radius:50% 0 50% 50%;-webkit-transform:rotate(-45deg);transform:rotate(-45deg);background:radial-gradient(circle at 36% 64%,#FFFDF2 0,#FFE6A0 22%,#FFB64E 46%,rgba(240,110,30,.55) 64%,rgba(240,110,30,0) 80%)}' +
    '.enfx-rib{white-space:nowrap;font-weight:900;letter-spacing:.24em;padding:.46em 1.25em .5em 1.49em;color:#FFF6E2;text-shadow:0 .06em 0 rgba(0,0,0,.5)}' +
    '.enfx-rib>span{position:relative;display:block}' +
    '.enfx-rib>svg{position:absolute;left:0;top:0;overflow:visible}' +
    '.enfx-panel{display:flex;flex-direction:column;align-items:center;gap:.4em;padding:.9em 1.4em;border-radius:.6em;background:rgba(12,9,20,.92);box-shadow:inset 0 0 0 1px rgba(216,178,106,.55);color:#F3E7C9;font-weight:900;text-align:center;white-space:nowrap;letter-spacing:.18em}' +
    '.enfx-panel small{font:700 .42em ' + ENA.replace(/'/g, '"') + ';letter-spacing:.3em;opacity:.85}';
  function css() {
    try {
      if (D.getElementById('enfx-css')) return;
      var st = D.createElement('style');
      st.id = 'enfx-css';
      st.textContent = CSS;
      (D.head || D.documentElement).appendChild(st);
    } catch (e) { }
  }

  /* ───────── 執行框架 ───────── */
  var chans = { main: null, stamp: null }, seats = [];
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
    if (run.ch === 'seat') { i = seats.indexOf(run); if (i >= 0) seats.splice(i, 1); }
    else if (chans[run.ch] === run) chans[run.ch] = null;
    try { run.res(ok); } catch (e) { }
  }
  function stop(ch, ok) {
    if (ch === 'seat') { var list = seats.slice(), i; for (i = 0; i < list.length; i++) end(list[i], ok); return; }
    var r = chans[ch];
    if (r) end(r, ok);
  }
  // build(run, reduce, opts) 建好 DOM、排好動畫，回傳總長（未縮放的毫秒）
  function begin(ch, opts, base, build) {
    var run = { ch: ch, k: 1, anims: [], timers: [], done: false, res: null, root: null };
    var p = new Promise(function (r) { run.res = r; });
    try {
      opts = opts || {};
      if (opts.mode === 'off') { run.done = true; run.res(true); return p; }
      css();
      if (ch !== 'seat') stop(ch, false);
      run.k = opts.mode === 'short' ? .4 : 1;
      var reduce = !!opts.reduce || !HAS_WAAPI || !!(reduceMQ && reduceMQ.matches);
      var host = opts.host && opts.host.appendChild ? opts.host : D.body;
      var root = D.createElement('div');
      root.className = 'enfx' + (host === D.body || host === D.documentElement ? ' enfx-fixed' : '');
      root.setAttribute('aria-hidden', 'true');
      host.appendChild(root);
      run.root = root;
      if (ch === 'seat') seats.push(run); else chans[ch] = run;
      // 外層若被 transform 縮放（例如整頁等比縮放），DOMRect 是螢幕座標，要除回 CSS 像素
      var R = root.getBoundingClientRect(), ow = root.offsetWidth, oh = root.offsetHeight;
      run.R = R;
      run.W = ow || R.width || window.innerWidth || 390;
      run.H = oh || R.height || window.innerHeight || 700;
      run.sx = ow && R.width ? R.width / ow : 1;
      run.sy = oh && R.height ? R.height / oh : 1;
      run.u = Math.min(run.W, run.H, 700) / 100;
      run.p = pal(opts.theme);
      run.nf = !!opts.noFlash;
      var total = build(run, reduce, opts) || base;
      run.timers.push(setTimeout(function () { end(run, true); }, Math.round(total * run.k) + 40));
    } catch (e) {
      end(run, false);
    }
    return p;
  }
  // WAAPI：時間全部乘上 run.k（short 模式）。多個關鍵影格時，緩動套在「每一段」上，offset 才會準。
  // 同一個元素只放一段動畫（fill:both 的第二段會蓋掉第一段），進場、停留、退場寫在同一組關鍵影格裡。
  function an(run, el, frames, dur, delay, easing, o) {
    if (!el || !HAS_WAAPI || run.done) return null;
    try {
      var ez = easing || 'ease-out', i;
      if (frames.length > 2) {
        var se = ez === POP ? 'cubic-bezier(.25,1.3,.5,1)' : ez;
        for (i = 0; i < frames.length - 1; i++) if (!frames[i].easing) frames[i].easing = se;
        ez = 'linear';
      }
      var t = { duration: Math.max(16, dur * run.k), delay: (delay || 0) * run.k, easing: ez, fill: (o && o.fill) || 'both', iterations: (o && o.it) || 1 };
      var a = el.animate(frames, t);
      run.anims.push(a);
      return a;
    } catch (e) { return null; }
  }
  // 錨點：0×0 的定位點放在 (x,y)，內容置中；錨點和內容可以各自做動畫（互不覆蓋 transform）
  function node(par, x, y, w, h, html, cls, style) {
    var a = D.createElement('div'), c = D.createElement('div');
    a.className = 'enfx-a';
    a.style.left = r1(x) + 'px'; a.style.top = r1(y) + 'px';
    c.className = 'enfx-c' + (cls ? ' ' + cls : '');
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
  // 單一元素：置中在 (x,y)，自己做動畫
  function box(par, x, y, w, h, html, cls, style) {
    var d = D.createElement('div');
    d.className = 'enfx-b' + (cls ? ' ' + cls : '');
    d.style.cssText = 'left:' + r1(x - w / 2) + 'px;top:' + r1(y - h / 2) + 'px;width:' + r1(w) + 'px;height:' + r1(h) + 'px;' + (style || '');
    if (html) d.innerHTML = html;
    par.appendChild(d);
    return d;
  }
  function full(par, html, style) {
    var d = D.createElement('div');
    d.className = 'enfx-full';
    if (style) d.style.cssText = style;
    if (html) d.innerHTML = html;
    par.appendChild(d);
    return d;
  }
  function pt(run, r) { // DOMRect／元素 → 覆蓋層座標的中心點與大小
    if (!r) return null;
    try {
      if (r.getBoundingClientRect) r = r.getBoundingClientRect();
      var l = r.left != null ? r.left : r.x, t = r.top != null ? r.top : r.y, w = +r.width || 0, h = +r.height || 0;
      if (l == null || t == null) return null;
      var x = (l + w / 2 - run.R.left) / run.sx, y = (t + h / 2 - run.R.top) / run.sy;
      if (!isFinite(x) || !isFinite(y)) return null;
      return { x: x, y: y, w: w / run.sx, h: h / run.sy };
    } catch (e) { return null; }
  }
  // 柔光：放射漸層的圓／橢圓（取代 blur）
  function glowBg(c, a, mid) { return 'background:radial-gradient(closest-side,' + rgba(c, a) + ',' + rgba(c, a * (mid == null ? .42 : mid)) + ' 45%,' + rgba(c, 0) + ')'; }
  // 只淡入、停留、淡出
  function fade(run, el, total, a, b, peak) { an(run, el, [{ opacity: 0 }, { opacity: peak == null ? 1 : peak, offset: a }, { opacity: peak == null ? 1 : peak, offset: b }, { opacity: 0 }], total, 0, 'linear'); }

  /* ───────── 小圖（SVG 字串） ───────── */
  var SPK = 'M0,-10Q1.7,-1.7 10,0Q1.7,1.7 0,10Q-1.7,1.7 -10,0Q-1.7,-1.7 0,-10Z';
  function spkSvg(c) { return '<svg viewBox="-10 -10 20 20"><path d="' + SPK + '" fill="' + c + '"/></svg>'; }
  function raysSvg(c, n, id, a0, op) {
    var d = '', i, a, w, r;
    for (i = 0; i < n; i++) {
      a = (a0 || 0) + i / n * TAU; w = i % 2 ? .09 : .16; r = i % 2 ? 72 : 100;
      d += 'M' + r1(10 * Math.cos(a - w)) + ',' + r1(10 * Math.sin(a - w)) + 'L' + r1(r * Math.cos(a)) + ',' + r1(r * Math.sin(a)) + 'L' + r1(10 * Math.cos(a + w)) + ',' + r1(10 * Math.sin(a + w)) + 'Z';
    }
    return '<svg viewBox="-100 -100 200 200"><defs><radialGradient id="' + id + '" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="' + c + '" stop-opacity="' + (op == null ? .8 : op) + '"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></radialGradient></defs><path d="' + d + '" fill="url(#' + id + ')"/></svg>';
  }
  function flameSvg(id) {
    return '<svg viewBox="-10 -26 20 34"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF4D0" stop-opacity=".95"/><stop offset=".45" stop-color="#FFC255"/><stop offset="1" stop-color="#F0661C"/></linearGradient></defs>' +
      '<path d="M0,-26C3.2,-18 10,-12.4 10,-3.2C10,3.6 5.4,8 0,8C-5.4,8 -10,3.6 -10,-3.2C-10,-12.4 -3.2,-18 0,-26Z" fill="url(#' + id + ')"/>' +
      '<path d="M0,-15C2.2,-10 5.2,-6.4 5.2,-1.6C5.2,2.6 2.8,5.2 0,5.2C-2.8,5.2 -5.2,2.6 -5.2,-1.6C-5.2,-6.4 -2.2,-10 0,-15Z" fill="#FFFCEE" opacity=".92"/>' +
      '<ellipse cx="0" cy="5" rx="3.4" ry="2.2" fill="#8FB2FF" opacity=".55"/></svg>';
  }
  function crownSvg(P, id) {
    var g = 'url(#' + id + ')', dk = P.deep;
    return '<svg viewBox="-30 -27 60 46"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + P.hi + '"/><stop offset=".55" stop-color="' + P.acc + '"/><stop offset="1" stop-color="' + dk + '"/></linearGradient></defs>' +
      '<path d="M-22,9L-26,-12L-12,-1L0,-21L12,-1L26,-12L22,9Z" fill="' + g + '" stroke="' + dk + '" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<path d="M0,-21L12,-1L26,-12L22,9L0,9Z" fill="' + dk + '" opacity=".3"/>' +
      '<rect x="-23.5" y="7" width="47" height="9" rx="2" fill="' + g + '" stroke="' + dk + '" stroke-width="1.4"/>' +
      '<path d="M-21,9.4H21" stroke="#FFFFFF" stroke-width="1" opacity=".5"/>' +
      '<path d="M-29.2,-12a3.2,3.2 0 1,0 6.4,0a3.2,3.2 0 1,0 -6.4,0M-3.6,-21a3.6,3.6 0 1,0 7.2,0a3.6,3.6 0 1,0 -7.2,0M22.8,-12a3.2,3.2 0 1,0 6.4,0a3.2,3.2 0 1,0 -6.4,0" fill="' + P.hi + '" stroke="' + dk + '" stroke-width="1.1"/>' +
      '<path d="M0,7.6L3.6,11.5L0,15.4L-3.6,11.5Z" fill="#C7303F" stroke="' + dk + '" stroke-width=".9"/>' +
      '<path d="M-15,11.5a2,2 0 1,0 4,0a2,2 0 1,0 -4,0M11,11.5a2,2 0 1,0 4,0a2,2 0 1,0 -4,0" fill="#6E8BE8"/></svg>';
  }
  // 八芒星（點燈的核心）
  function starSvg(C) {
    var d = '', i, a, r;
    for (i = 0; i < 16; i++) { a = -PI / 2 + i * PI / 8; r = i % 2 ? 13 : i % 4 ? 62 : 100; d += (i ? 'L' : 'M') + r1(r * Math.cos(a)) + ',' + r1(r * Math.sin(a)); }
    return '<svg viewBox="-100 -100 200 200"><path d="' + d + 'Z" fill="' + C.hi + '"/><path d="' + SPK.replace(/(-?\d+(\.\d+)?)/g, function (m) { return String(r1(+m * 3.4)); }) + '" fill="#FFFFFF"/></svg>';
  }
  // 陣營徽記：晨曦＝太陽、永夜＝新月
  function sigilSvg(night, C, id) {
    if (night) {
      return '<svg viewBox="-50 -50 100 100"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="' + C.main + '"/></linearGradient></defs>' +
        '<path d="M8,-39A40,40 0 1,0 8,39A48,48 0 0,1 8,-39Z" fill="url(#' + id + ')" stroke="' + C.deep + '" stroke-width="2"/>' +
        '<path d="' + SPK.replace(/(-?\d+(\.\d+)?)/g, function (m) { return String(r1(+m * 1.2)); }) + '" transform="translate(26 -18)" fill="#FFFFFF"/></svg>';
    }
    var d = '', i, a;
    for (i = 0; i < 12; i++) { a = i * PI / 6; d += 'M' + r1(24 * Math.cos(a - .1)) + ',' + r1(24 * Math.sin(a - .1)) + 'L' + r1((i % 2 ? 36 : 47) * Math.cos(a)) + ',' + r1((i % 2 ? 36 : 47) * Math.sin(a)) + 'L' + r1(24 * Math.cos(a + .1)) + ',' + r1(24 * Math.sin(a + .1)) + 'Z'; }
    return '<svg viewBox="-50 -50 100 100"><defs><radialGradient id="' + id + '" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".6" stop-color="' + C.hi + '"/><stop offset="1" stop-color="' + C.main + '"/></radialGradient></defs>' +
      '<path d="' + d + '" fill="' + C.main + '"/><circle r="20" fill="url(#' + id + ')" stroke="' + C.deep + '" stroke-width="2"/></svg>';
  }
  function crackSvg() {
    var d = '', i, k, a, aa, r, x, y;
    for (i = 0; i < 7; i++) {
      a = i / 7 * TAU + rnd(-.25, .25); r = 0; x = 0; y = 0; d += 'M0,0';
      for (k = 0; k < 4; k++) { r += rnd(8, 13); aa = a + rnd(-.32, .32); x = r * Math.cos(aa); y = r * Math.sin(aa); d += 'L' + r1(x) + ',' + r1(y); }
      if (i % 2 === 0) d += 'M' + r1(x * .5) + ',' + r1(y * .5) + 'l' + r1(rnd(-11, 11)) + ',' + r1(rnd(-11, 11));
    }
    return '<svg viewBox="-50 -50 100 100"><path d="' + d + '" fill="none" stroke="#120A22" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="' + d + '" fill="none" stroke="#EFE8FF" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  function shardSvg(c) {
    var a = rnd(0, TAU), d = 'M' + r1(9 * Math.cos(a)) + ',' + r1(9 * Math.sin(a)) + 'L' + r1(8 * Math.cos(a + 2.3)) + ',' + r1(8 * Math.sin(a + 2.3)) + 'L' + r1(5 * Math.cos(a + 3.9)) + ',' + r1(5 * Math.sin(a + 3.9)) + 'Z';
    return '<svg viewBox="-10 -10 20 20"><path d="' + d + '" fill="' + c + '" stroke="#F4F0FF" stroke-width=".8" stroke-linejoin="round"/></svg>';
  }
  // 大標題：SVG 文字＋漸層填色＋深色描邊（不用 background-clip:text，WebKit 動畫時最穩）
  function titleSvg(zh, en, fs, c) {
    var id = uid(), n = zh.length, ls = fs * .14, tw = n * fs + (n - 1) * ls, ef = Math.max(10, r1(fs * .22)), els = r1(ef * .36);
    var ew = en.length * ef * .8 + (en.length - 1) * els;
    var W0 = Math.ceil(Math.max(tw, ew) + fs * .9), H0 = Math.ceil(fs * 1.62 + ef * 1.5), cx = W0 / 2, ty = fs * .98, dy = fs * 1.24;
    var dw = Math.min(W0 * .36, fs * 1.9);
    var s = '<svg viewBox="0 0 ' + W0 + ' ' + H0 + '" width="' + W0 + '" height="' + H0 + '"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + c.top + '"/><stop offset=".55" stop-color="' + c.mid + '"/><stop offset="1" stop-color="' + c.bot + '"/></linearGradient></defs>' +
      '<text x="' + r1(cx + ls / 2) + '" y="' + r1(ty) + '" text-anchor="middle" font-family="' + ZHA + '" font-size="' + r1(fs) + '" font-weight="900" letter-spacing="' + r1(ls) + '" fill="url(#' + id + ')" stroke="' + c.stroke + '" stroke-width="' + r1(fs * .07) + '" stroke-linejoin="round" paint-order="stroke">' + esc(zh) + '</text>' +
      '<path d="M' + r1(cx - dw) + ',' + r1(dy) + 'H' + r1(cx - fs * .16) + 'M' + r1(cx + fs * .16) + ',' + r1(dy) + 'H' + r1(cx + dw) + 'M' + r1(cx) + ',' + r1(dy - fs * .08) + 'l' + r1(fs * .08) + ',' + r1(fs * .08) + 'l' + r1(-fs * .08) + ',' + r1(fs * .08) + 'l' + r1(-fs * .08) + ',' + r1(-fs * .08) + 'Z" stroke="' + c.line + '" stroke-width="' + r1(Math.max(1, fs * .018)) + '" fill="' + c.line + '"/>' +
      '<text x="' + r1(cx + els / 2) + '" y="' + r1(dy + ef * 1.35) + '" text-anchor="middle" font-family="' + ENA + '" font-size="' + ef + '" font-weight="700" letter-spacing="' + els + '" fill="' + c.en + '">' + esc(en) + '</text></svg>';
    return { html: s, w: W0, h: H0 };
  }
  // 粒子：從 (x,y) 往外噴，再上飄（lift>0）或下沉（lift<0）淡出
  function burst(run, par, x, y, n, rad, delay, size, cols, o) {
    o = o || {};
    var i, a, s, dist, ex, ey, d, st, rot, lift = o.lift == null ? rad * .4 : o.lift, dur = o.dur || 900;
    for (i = 0; i < n; i++) {
      a = (o.a0 || 0) + i / n * TAU + rnd(-.22, .22); dist = rad * rnd(.5, 1); s = size * rnd(.6, 1.15);
      st = o.mix ? i % o.mix === 0 : !!o.stars;
      d = st ? box(par, x, y, s * 1.7, s * 1.7, spkSvg(cols[i % cols.length])) : box(par, x, y, s, s, '', 'enfx-g', glowBg(cols[i % cols.length], 1, .7));
      ex = Math.cos(a) * dist; ey = Math.sin(a) * dist * (o.flat || 1); rot = st ? rnd(-140, 140) : 0;
      an(run, d, [{ opacity: 0, transform: 'translate(0px,0px) scale(.3) rotate(0deg)' },
        { opacity: 1, transform: 'translate(' + r1(ex * .6) + 'px,' + r1(ey * .6) + 'px) scale(1) rotate(' + r1(rot * .4) + 'deg)', offset: .22 },
        { opacity: .85, transform: 'translate(' + r1(ex) + 'px,' + r1(ey - lift * .35) + 'px) scale(.8) rotate(' + r1(rot * .7) + 'deg)', offset: .55 },
        { opacity: 0, transform: 'translate(' + r1(ex * 1.05) + 'px,' + r1(ey - lift) + 'px) scale(.35) rotate(' + r1(rot) + 'deg)' }], dur * rnd(.8, 1), delay + rnd(0, 60), OUT);
    }
  }
  // 減少動態：置中的小卡，淡入淡出
  function panel(run, title, sub, total) {
    var fs = clamp(run.u * 6, 18, 36);
    var n = node(run.root, run.W / 2, run.H * .45, null, null, '<div>' + esc(title) + '</div>' + (sub ? '<small>' + esc(sub) + '</small>' : ''), 'enfx-panel', 'font-size:' + r1(fs) + 'px');
    fade(run, n, total, .15, .8);
    return total;
  }

  /* ───────── 1. 城門開啟 ───────── */
  // 一扇門板：直紋木板（CSS 漸層）＋雕金尖拱、鐵鉸鏈、門環（SVG，用實際像素畫，不會變形）
  function doorSvg(dw, H, W, right, P) {
    var x0 = Math.min(dw * .2, W * .09), ya = H * .085, y0 = H * .4, xa = dw, ix = x0 + Math.max(6, dw * .045), g = '', k, j, sy, L;
    function archP(x, top, foot) { return 'M' + r1(x) + ',' + r1(H * .955) + 'L' + r1(x) + ',' + r1(foot) + 'C' + r1(x) + ',' + r1(foot - (foot - top) * .62) + ' ' + r1(xa - (xa - x) * .42) + ',' + r1(top + (foot - top) * .1) + ' ' + r1(xa) + ',' + r1(top); }
    var outer = archP(x0, ya, y0), inner = archP(ix, ya + (ix - x0) * 1.6, y0 + 4);
    g += '<path d="' + outer + 'L' + r1(xa) + ',' + r1(H * .955) + 'Z" fill="#000" opacity=".2"/>';
    g += '<path d="' + outer + '" fill="none" stroke="' + P.acc + '" stroke-width="' + r1(Math.max(1.5, dw * .008)) + '" opacity=".75"/>';
    g += '<path d="' + inner + '" fill="none" stroke="' + P.hi + '" stroke-width="1" opacity=".35"/>';
    var seams = '';
    for (k = 1; k < 4; k++) seams += 'M' + r1(dw * k / 4) + ',0V' + r1(H);
    g += '<path d="' + seams + '" stroke="#120904" stroke-width="2" opacity=".8"/>';
    // 鐵鉸鏈：從門軸往門縫延伸，尖葉收尾，上面一排鉚釘
    var hS = clamp(H * .026, 9, 20), straps = '', hl = '', riv = '', rr = Math.max(1.6, hS * .16);
    for (k = 0; k < 2; k++) {
      sy = H * (k ? .8 : .2); L = dw * .74;
      straps += 'M0,' + r1(sy - hS / 2) + 'H' + r1(L) + 'L' + r1(L + hS * 1.3) + ',' + r1(sy) + 'L' + r1(L) + ',' + r1(sy + hS / 2) + 'H0Z';
      hl += 'M0,' + r1(sy - hS / 2 + 1.4) + 'H' + r1(L);
      for (j = 0; j < 5; j++) riv += 'M' + r1(L * (j + .5) / 5 - rr) + ',' + r1(sy) + 'a' + rr + ',' + rr + ' 0 1,0 ' + r1(rr * 2) + ',0a' + rr + ',' + rr + ' 0 1,0 ' + r1(-rr * 2) + ',0';
    }
    g += '<path d="' + straps + '" fill="#18110B" stroke="#5B4A36" stroke-width="1"/><path d="' + hl + '" stroke="#8A7458" stroke-width="1" opacity=".55"/><path d="' + riv + '" fill="' + P.acc + '" opacity=".8"/>';
    // 門環
    var hx0 = xa - dw * .17, hy = H * .54, hr = clamp(dw * .06, 9, 26);
    g += '<path d="M' + r1(hx0) + ',' + r1(hy - hr * 1.25) + 'L' + r1(hx0 + hr * .8) + ',' + r1(hy) + 'L' + r1(hx0) + ',' + r1(hy + hr * 1.25) + 'L' + r1(hx0 - hr * .8) + ',' + r1(hy) + 'Z" fill="#1E1610" stroke="' + P.acc + '" stroke-width="1.2" opacity=".95"/>';
    g += '<circle cx="' + r1(hx0) + '" cy="' + r1(hy + hr * .95) + '" r="' + r1(hr) + '" fill="none" stroke="' + P.acc + '" stroke-width="' + r1(Math.max(2, hr * .2)) + '"/>';
    // 門縫上的日月徽章（兩扇門各畫一半）
    var mr = clamp(dw * .2, 20, 70), my = H * .27;
    g += '<circle cx="' + r1(xa) + '" cy="' + r1(my) + '" r="' + r1(mr) + '" fill="#000" fill-opacity=".25" stroke="' + P.acc + '" stroke-width="' + r1(Math.max(1.5, mr * .05)) + '"/>';
    g += '<circle cx="' + r1(xa) + '" cy="' + r1(my) + '" r="' + r1(mr * .62) + '" fill="none" stroke="' + P.hi + '" stroke-width="1" opacity=".5"/>';
    return '<svg viewBox="0 0 ' + dw + ' ' + r1(H) + '" width="' + dw + '" height="' + r1(H) + '">' + (right ? '<g transform="translate(' + dw + ' 0) scale(-1 1)">' : '<g>') + g + '</g></svg>';
  }
  function doorLeaf(par, dw, H, W, right, P) {
    var el = D.createElement('div'), pw = Math.max(16, Math.round(dw / 4)), rim = Math.max(14, r1(dw * .14));
    el.className = 'enfx-door';
    el.style.cssText = 'left:' + (right ? r1(W - dw) : 0) + 'px;width:' + dw + 'px;-webkit-transform-origin:' + (right ? '100%' : '0') + ' 50%;transform-origin:' + (right ? '100%' : '0') + ' 50%;' +
      'background:linear-gradient(180deg,rgba(0,0,0,.5),rgba(0,0,0,0) 16%,rgba(0,0,0,0) 72%,rgba(0,0,0,.6)),' +
      'linear-gradient(90deg,rgba(0,0,0,' + (right ? '0' : '.5') + '),rgba(0,0,0,0) 22%,rgba(0,0,0,0) 78%,rgba(0,0,0,' + (right ? '.5' : '0') + ')),' +
      'repeating-linear-gradient(90deg,rgba(255,226,190,.045) 0,rgba(255,226,190,.045) 1px,rgba(0,0,0,0) 1px,rgba(0,0,0,0) 7px,rgba(0,0,0,.08) 7px,rgba(0,0,0,0) 11px),' +
      'repeating-linear-gradient(90deg,#3B2415 0,#3B2415 ' + pw + 'px,#2F1C0F ' + pw + 'px,#2F1C0F ' + pw * 2 + 'px)';
    el.innerHTML = doorSvg(dw, H, W, right, P) +
      '<div class="enfx-full" style="background:linear-gradient(' + (right ? '270deg' : '90deg') + ',rgba(8,4,2,.35),rgba(8,4,2,.8))"></div>' +
      '<div class="enfx-b" style="top:0;height:100%;width:' + rim + 'px;' + (right ? 'left:0' : 'right:0') + ';background:linear-gradient(' + (right ? '270deg' : '90deg') + ',rgba(255,200,120,0),' + rgba(WARM, .16) + ' 55%,' + rgba(HOT, .55) + ')"></div>';
    par.appendChild(el);
    return { el: el, shade: el.childNodes[1], rim: el.childNodes[2] };
  }
  function door(o) {
    return begin('main', o, 1600, function (run, reduce) {
      var W = run.W, H = run.H, P = run.p, nf = run.nf, cy = H * .46, i;
      if (reduce) {
        var dk = full(run.root, '', 'background:#0A0604');
        var gl = full(run.root, '', 'background:radial-gradient(ellipse 70% 55% at 50% 52%,' + rgba(HOT, nf ? .3 : .55) + ',' + rgba(WARM, nf ? .12 : .22) + ' 45%,rgba(0,0,0,0) 78%)');
        an(run, dk, [{ opacity: 1 }, { opacity: 1, offset: .3 }, { opacity: 0 }], 1600, 0, 'linear');
        an(run, gl, [{ opacity: 0 }, { opacity: 1, offset: .4 }, { opacity: 0 }], 1600, 0, 'linear');
        return 1600;
      }
      // 門後：燭光大廳
      full(run.root, '', 'background:radial-gradient(ellipse 80% 65% at 50% 50%,#4A2A12 0%,#221208 50%,#0A0503 100%)');
      var light = full(run.root, '', 'background:radial-gradient(ellipse 58% 50% at 50% 48%,' + rgba(HOT, nf ? .5 : .95) + ' 0%,' + rgba(WARM, nf ? .32 : .6) + ' 28%,' + rgba('#E08A3A', nf ? .12 : .22) + ' 58%,rgba(0,0,0,0) 80%);-webkit-transform-origin:50% ' + r1(cy) + 'px;transform-origin:50% ' + r1(cy) + 'px');
      var id = uid(), RR = Math.sqrt(W * W + H * H), rays = '', a, w2;
      for (i = 0; i < 20; i++) {
        a = i / 20 * TAU + rnd(-.06, .06); w2 = i % 2 ? rnd(.012, .022) : rnd(.03, .05);
        rays += 'M' + r1(W / 2) + ',' + r1(cy) + 'L' + r1(W / 2 + RR * Math.cos(a - w2)) + ',' + r1(cy + RR * Math.sin(a - w2)) + 'L' + r1(W / 2 + RR * Math.cos(a + w2)) + ',' + r1(cy + RR * Math.sin(a + w2)) + 'Z';
      }
      var shafts = full(run.root, '<svg viewBox="0 0 ' + r1(W) + ' ' + r1(H) + '"><defs><radialGradient id="' + id + '" gradientUnits="userSpaceOnUse" cx="' + r1(W / 2) + '" cy="' + r1(cy) + '" r="' + r1(RR * .72) + '">' +
        '<stop offset="0" stop-color="' + HOT + '" stop-opacity="' + (nf ? .2 : .36) + '"/><stop offset=".45" stop-color="' + WARM + '" stop-opacity="' + (nf ? .06 : .12) + '"/><stop offset="1" stop-color="' + WARM + '" stop-opacity="0"/></radialGradient></defs>' +
        '<path d="' + rays + '" fill="url(#' + id + ')"/></svg>', '-webkit-transform-origin:' + r1(W / 2) + 'px ' + r1(cy) + 'px;transform-origin:' + r1(W / 2) + 'px ' + r1(cy) + 'px');
      // 浮塵
      for (i = 0; i < 12; i++) {
        var ds = rnd(2, 5) * Math.max(1, run.u / 4.5), d = box(run.root, W / 2 + rnd(-.3, .3) * W, cy + rnd(-.28, .34) * H, ds, ds, '', 'enfx-g', glowBg('#FFE6B8', .95, .7));
        an(run, d, [{ opacity: 0, transform: 'translate(0px,0px)' }, { opacity: .9, transform: 'translate(' + r1(rnd(-10, 10)) + 'px,' + r1(rnd(-24, -8)) + 'px)', offset: .5 }, { opacity: 0, transform: 'translate(' + r1(rnd(-20, 20)) + 'px,' + r1(rnd(-54, -20)) + 'px)' }], rnd(800, 1050), rnd(420, 560), 'ease-out');
      }
      // 兩扇門（透視、以門軸為中心朝鏡頭轉開）
      var wrap = full(run.root, '', 'perspective:' + r1(Math.max(W, H) * 1.5) + 'px;-webkit-perspective:' + r1(Math.max(W, H) * 1.5) + 'px');
      var dw = Math.ceil(W / 2) + 1, Ld = doorLeaf(wrap, dw, H, W, false, P), Rd = doorLeaf(wrap, dw, H, W, true, P);
      // 門縫透出的一線光
      var seam = box(run.root, W / 2, H / 2, Math.max(10, run.u * 3.2), H * 1.05, '', '', 'background:radial-gradient(closest-side,' + rgba(HOT, nf ? .6 : 1) + ',' + rgba(HOT, nf ? .4 : .75) + ' 35%,' + rgba(WARM, 0) + ')');
      var sg = box(run.root, W / 2, cy, Math.max(60, W * .22), H * 1.1, '', 'enfx-g', glowBg(WARM, nf ? .2 : .4, .35));
      an(run, Ld.el, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-84deg)' }], 1050, 300, HEAVY);
      an(run, Rd.el, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(84deg)' }], 1050, 300, HEAVY);
      an(run, Ld.shade, [{ opacity: 0 }, { opacity: 1 }], 900, 380, 'ease-in');
      an(run, Rd.shade, [{ opacity: 0 }, { opacity: 1 }], 900, 380, 'ease-in');
      an(run, Ld.rim, [{ opacity: 0 }, { opacity: 1, offset: .4 }, { opacity: .3 }], 1000, 280, 'ease-out');
      an(run, Rd.rim, [{ opacity: 0 }, { opacity: 1, offset: .4 }, { opacity: .3 }], 1000, 280, 'ease-out');
      an(run, seam, [{ opacity: 0, transform: 'scaleY(.15)' }, { opacity: 1, transform: 'scaleY(1)', offset: .5 }, { opacity: .9, transform: 'scale(1.5,1)', offset: .78 }, { opacity: 0, transform: 'scale(2.4,1)' }], 700, 40, OUT);
      an(run, sg, [{ opacity: 0, transform: 'scaleX(.3)' }, { opacity: 1, transform: 'scaleX(1)', offset: .5 }, { opacity: 0, transform: 'scaleX(2.6)' }], 900, 80, OUT);
      an(run, light, [{ opacity: 0, transform: 'scale(.55)' }, { opacity: 1, transform: 'scale(1)', offset: .55 }, { opacity: .85, transform: 'scale(1.12)' }], 1000, 360, OUT);
      an(run, shafts, [{ opacity: 0, transform: 'scale(.7) rotate(-4deg)' }, { opacity: 1, transform: 'scale(1) rotate(0deg)', offset: .5 }, { opacity: 0, transform: 'scale(1.15) rotate(3deg)' }], 1100, 420, 'ease-out');
      an(run, run.root, [{ opacity: 0 }, { opacity: 1, offset: .08 }, { opacity: 1, offset: .7 }, { opacity: 0 }], 1600, 0, 'linear');
      return 1600;
    });
  }

  /* ───────── 2. 座位點燭 ───────── */
  function seat(o) {
    return begin('seat', o, 600, function (run, reduce, o) {
      var p = pt(run, o.at) || { x: run.W / 2, y: run.H / 2, w: 0, h: 0 };
      var fh = clamp(Math.min(p.w || 56, p.h || 56) * .62, 22, 64), fw = fh * .59, x = p.x, y = p.y, i;
      var g = box(run.root, x, y - fh * .1, fh * 2.7, fh * 2.7, '', 'enfx-g', glowBg('#FFC46A', run.nf ? .38 : .55, .35));
      var f = box(run.root, x, y, fw, fh, flameSvg(uid()), '', '-webkit-transform-origin:50% 88%;transform-origin:50% 88%');
      if (reduce) { fade(run, g, 600, .3, .7); fade(run, f, 600, .3, .7); return 600; }
      an(run, g, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1.05)', offset: .4 }, { opacity: .75, transform: 'scale(.95)', offset: .75 }, { opacity: 0, transform: 'scale(1.1)' }], 600, 0, OUT);
      an(run, f, [{ opacity: 0, transform: 'scale(.15,.1)' }, { opacity: 1, transform: 'scale(1.12,1.3)', offset: .32 }, { opacity: 1, transform: 'scale(.92,.9)', offset: .5 }, { opacity: 1, transform: 'scale(1.04,1.08)', offset: .7 }, { opacity: 0, transform: 'scale(.9,1.12)' }], 600, 0, OUT);
      for (i = 0; i < 5; i++) {
        var s = rnd(2, 3.6), sp = box(run.root, x + rnd(-fw * .3, fw * .3), y - fh * .3, s, s, '', 'enfx-g', glowBg('#FFE2A0', 1, .8));
        an(run, sp, [{ opacity: 0, transform: 'translate(0px,0px)' }, { opacity: 1, transform: 'translate(' + r1(rnd(-6, 6)) + 'px,' + r1(-fh * .4) + 'px)', offset: .35 }, { opacity: 0, transform: 'translate(' + r1(rnd(-14, 14)) + 'px,' + r1(-fh * rnd(.9, 1.3)) + 'px)' }], 420, 90 + i * 30, 'ease-out');
      }
      return 600;
    });
  }

  /* ───────── 3. 發身分牌 ───────── */
  function deal(o) {
    return begin('main', o, 900, function (run, reduce, o) {
      var W = run.W, H = run.H, P = run.p, p = pt(run, o.at), w, h;
      if (p && p.w > 8 && p.h > 8) { w = p.w; h = p.h; }
      else { w = clamp(Math.min(W * .3, H * .2), 64, 150); h = w * 5 / 3; if (!p) p = { x: W / 2, y: H * .55 }; }
      var html = art('back', 'identity', o.theme) || FALLBACK;
      if (reduce) { var c0 = box(run.root, p.x, p.y, w, h, html); an(run, c0, [{ opacity: 0 }, { opacity: 1 }], 400, 0, 'ease-out'); return 900; }
      var shadow = box(run.root, p.x, p.y + h * .06, w * 1.5, h * 1.25, '', 'enfx-g', glowBg('#000000', .6, .55));
      var ring = box(run.root, p.x, p.y, w * 2.2, h * 1.3, '', 'enfx-g', glowBg(P.hi, run.nf ? .35 : .55, .3));
      var n = node(run.root, p.x, p.y, w, h, html);
      n.style.perspective = r1(Math.max(W, H) * 1.4) + 'px';
      // 金色拖尾（跟著牌一起移動，在牌的後面）
      var tr = D.createElement('div');
      tr.className = 'enfx-b enfx-g';
      tr.style.cssText = 'left:' + r1(-w * .3) + 'px;top:' + r1(-h * 1.6) + 'px;width:' + r1(w * .6) + 'px;height:' + r1(h * 1.25) + 'px;background:linear-gradient(180deg,' + rgba(P.hi, 0) + ',' + rgba(P.hi, .45) + ' 80%,' + rgba(P.hi, 0) + ')';
      n.insertBefore(tr, n.c);
      var sy = -(p.y + h * .8), sx = (W / 2 - p.x) * .35;
      an(run, n, [{ transform: 'translate(' + r1(sx) + 'px,' + r1(sy) + 'px)' }, { transform: 'translate(0px,' + r1(h * .035) + 'px)', offset: .7 }, { transform: 'translate(0px,' + r1(-h * .012) + 'px)', offset: .85 }, { transform: 'translate(0px,0px)' }], 900, 0, OUT);
      an(run, n.c, [{ transform: 'rotateX(50deg) rotateZ(-16deg) scale(1.2)' }, { transform: 'rotateX(-7deg) rotateZ(1.5deg) scale(1)', offset: .7 }, { transform: 'rotateX(2deg) rotateZ(-.4deg) scale(1)', offset: .85 }, { transform: 'rotateX(0deg) rotateZ(0deg) scale(1)' }], 900, 0, OUT);
      an(run, tr, [{ opacity: .95 }, { opacity: 0, offset: .62 }, { opacity: 0 }], 900, 0, 'linear');
      an(run, shadow, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: .85, transform: 'scale(1)', offset: .7 }, { opacity: 0, transform: 'scale(1)' }], 900, 0, OUT);
      an(run, ring, [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1)', offset: .35 }, { opacity: 0, transform: 'scale(1.3)' }], 300, 600, OUT);
      burst(run, run.root, p.x, p.y + h * .46, 8, w * .75, 600, clamp(w * .08, 5, 11), [P.hi, '#FFFFFF', P.acc], { flat: .4, lift: h * .1, dur: 280 });
      return 900;
    });
  }

  /* ───────── 4. 身分揭曉 ───────── */
  function identity(o) {
    return begin('main', o, 1400, function (run, reduce, o) {
      var W = run.W, H = run.H, u = run.u, nf = run.nf, nt = o.faction === 'night', C = nt ? NIGHT : DAWN;
      var p = pt(run, o.at) || { x: W / 2, y: H / 2, w: 0, h: 0 };
      var R0 = clamp((Math.max(p.w, p.h) || u * 40) * .9, 64, Math.min(W, H) * .55);
      var ss = clamp(u * 12, 36, 76), sy = Math.max(ss * .6, p.y - (p.h ? p.h / 2 : R0 * .5) - ss * .62);
      var g1 = box(run.root, p.x, p.y, R0 * 2.5, R0 * 2.5, '', 'enfx-g', glowBg(C.main, nf ? .3 : .5, .36));
      var sig = box(run.root, p.x, sy, ss, ss, sigilSvg(nt, C, uid()));
      if (reduce) { fade(run, g1, 1400, .25, .7); fade(run, sig, 1400, .25, .75); return 1400; }
      var g2 = box(run.root, p.x, p.y, R0 * 1.1, R0 * 1.1, '', 'enfx-g', glowBg(C.core, nf ? .35 : .65, .3));
      var rays = box(run.root, p.x, p.y, R0 * 2.8, R0 * 2.8, raysSvg(C.hi, 20, uid(), 0, nf ? .4 : .7));
      var ring = box(run.root, p.x, p.y, R0 * 1.2, R0 * 1.2, '', 'enfx-g', 'border:' + r1(clamp(u * .5, 1.5, 3)) + 'px solid ' + rgba(C.hi, .85));
      an(run, g1, [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1)', offset: .3 }, { opacity: .8, transform: 'scale(1.05)', offset: .7 }, { opacity: 0, transform: 'scale(1.12)' }], 1400, 0, OUT);
      an(run, g2, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1)', offset: .2 }, { opacity: 0, transform: 'scale(1.3)' }], 900, 60, OUT);
      an(run, rays, [{ opacity: 0, transform: 'scale(.4) rotate(0deg)' }, { opacity: 1, transform: 'scale(1) rotate(18deg)', offset: .35 }, { opacity: 0, transform: 'scale(1.1) rotate(40deg)' }], 1300, 40, 'ease-out');
      an(run, ring, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(.8)', offset: .2 }, { opacity: 0, transform: 'scale(2)' }], 800, 80, OUT);
      burst(run, run.root, p.x, p.y, 24, R0 * 1.05, 100, clamp(u * 3, 6, 15), nt ? [C.hi, C.main, NIGHT.silver, '#FFFFFF'] : [C.hi, C.main, '#FFFFFF', C.core], { mix: 3, lift: nt ? -R0 * .25 : R0 * .6, dur: 1150 });
      an(run, sig, [{ opacity: 0, transform: 'translateY(12px) scale(.5)' }, { opacity: 1, transform: 'translateY(0px) scale(1.08)', offset: .3 }, { opacity: 1, transform: 'translateY(-3px) scale(1)', offset: .75 }, { opacity: 0, transform: 'translateY(-10px) scale(1)' }], 1250, 120, OUT);
      return 1400;
    });
  }

  /* ───────── 5. 王冠移交 ───────── */
  function crown(o) {
    return begin('main', o, 800, function (run, reduce, o) {
      var W = run.W, H = run.H, u = run.u, P = run.p, a = pt(run, o.from), b = pt(run, o.to), i, k;
      if (!b) b = { x: W / 2, y: H * .5 };
      if (!a) a = { x: W / 2, y: H * .12 };
      var s = clamp(u * 11, 34, 66), sh = s * 46 / 60;
      var n = node(run.root, b.x, b.y, s, sh, crownSvg(P, uid()));
      if (reduce) {
        var n0 = node(run.root, a.x, a.y, s, sh, crownSvg(P, uid()));
        an(run, n0, [{ opacity: 1 }, { opacity: 0 }], 300, 0, 'ease-out');
        an(run, n, [{ opacity: 0 }, { opacity: 1 }], 350, 300, 'ease-out');
        return 800;
      }
      // 二次貝茲弧線（相對於終點），取樣成關鍵影格；時間用 smoothstep，起落慢、中段快
      // 弧頂不超出畫面上緣；兩端都太靠上時改成往下彎
      var dx = a.x - b.x, dy = a.y - b.y, dist = Math.sqrt(dx * dx + dy * dy), lift = clamp(dist * .42, 46, H * .3), room = Math.min(a.y, b.y) - sh * 1.1;
      lift = room < 36 ? -clamp(dist * .3, 30, H * .2) : Math.min(lift, room / .8);
      var cx = dx / 2, cy = (lift >= 0 ? Math.min(dy, 0) : Math.max(dy, 0)) - lift * 1.6, N = 10, F = [], t, q, x, y;
      for (i = 0; i <= N; i++) {
        t = i / N; q = t * t * (3 - 2 * t);
        x = (1 - q) * (1 - q) * dx + 2 * q * (1 - q) * cx; y = (1 - q) * (1 - q) * dy + 2 * q * (1 - q) * cy;
        F.push([x, y]);
      }
      function path() { var fr = [], j; for (j = 0; j <= N; j++) fr.push({ transform: 'translate(' + r1(F[j][0]) + 'px,' + r1(F[j][1]) + 'px)' }); return fr; }
      an(run, n, path(), 620, 0, 'linear');
      an(run, n.c, [{ opacity: 0, transform: 'scale(.85) rotate(-12deg)' }, { opacity: 1, transform: 'scale(1.2) rotate(-6deg)', offset: .1 }, { opacity: 1, transform: 'scale(1.38) rotate(5deg)', offset: .42 },
        { opacity: 1, transform: 'scale(1) rotate(0deg)', offset: .76 }, { opacity: 1, transform: 'scale(1.12,.88) rotate(0deg)', offset: .84 }, { opacity: 1, transform: 'scale(1) rotate(0deg)' }], 800, 0, SOFT);
      // 拖尾的星光
      for (k = 0; k < 5; k++) {
        var gh = node(run.root, b.x, b.y, s * (.5 - k * .06), s * (.5 - k * .06), spkSvg(k % 2 ? P.hi : '#FFFFFF'));
        an(run, gh, path(), 620, 40 + k * 34, 'linear');
        an(run, gh.c, [{ opacity: 0 }, { opacity: .9 - k * .12, offset: .15 }, { opacity: .5 - k * .06, offset: .7 }, { opacity: 0 }], 620, 40 + k * 34, 'linear');
      }
      var ring = box(run.root, b.x, b.y, s * 1.5, s * 1.5, '', 'enfx-g', 'border:2px solid ' + rgba(P.hi, .9));
      var gl = box(run.root, b.x, b.y, s * 2.4, s * 2.4, '', 'enfx-g', glowBg(P.hi, run.nf ? .3 : .5, .35));
      an(run, ring, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(.8)', offset: .25 }, { opacity: 0, transform: 'scale(1.6)' }], 300, 600, OUT);
      an(run, gl, [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1)', offset: .3 }, { opacity: 0, transform: 'scale(1.2)' }], 320, 580, OUT);
      burst(run, run.root, b.x, b.y, 8, s * .9, 610, clamp(s * .14, 5, 10), [P.hi, '#FFFFFF', P.acc], { lift: s * .2, dur: 220 });
      return 800;
    });
  }

  /* ───────── 6. 星燈：點亮／碎裂 ───────── */
  function lamp(o) {
    return begin('main', o, 1600, function (run, reduce, o) {
      var W = run.W, H = run.H, u = run.u, p = pt(run, o.at) || { x: W / 2, y: H / 2, w: 0, h: 0 };
      var s = clamp(Math.max(p.w, p.h) || u * 22, 44, Math.min(W, H) * .4);
      return o.ok === false ? lampBreak(run, reduce, p, s) : lampOk(run, reduce, p, s);
    });
  }
  function lampOk(run, reduce, p, s) {
    var C = DAWN, x = p.x, y = p.y, nf = run.nf, i;
    var halo = box(run.root, x, y, s * 3, s * 3, '', 'enfx-g', glowBg(C.main, nf ? .4 : .6, .38));
    var star = box(run.root, x, y, s * 1.5, s * 1.5, starSvg(C));
    if (reduce) { fade(run, halo, 1600, .25, .7); fade(run, star, 1600, .25, .7); return 1600; }
    var core = box(run.root, x, y, s * 1.3, s * 1.3, '', 'enfx-g', glowBg(C.core, nf ? .55 : .95, .35));
    var ring = box(run.root, x, y, s * 1.3, s * 1.3, '', 'enfx-g', 'border:2px solid ' + rgba(C.hi, .9));
    var bh = clamp(y, s * 2.2, run.H * .6), beam = box(run.root, x, y - bh / 2, s * .9, bh, '', '', 'border-radius:' + r1(s * .45) + 'px;background:linear-gradient(0deg,' + rgba(C.hi, nf ? .32 : .5) + ',' + rgba(C.main, .16) + ' 55%,' + rgba(C.main, 0) + ');-webkit-transform-origin:50% 100%;transform-origin:50% 100%');
    var hr = box(run.root, x, y, s * 1.3, s * .4, '', 'enfx-g', 'border:' + r1(clamp(s * .04, 2, 4)) + 'px solid ' + rgba(C.hi, .95));
    an(run, halo, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)', offset: .25 }, { opacity: .7, transform: 'scale(1.06)', offset: .75 }, { opacity: 0, transform: 'scale(1.1)' }], 1600, 0, OUT);
    an(run, core, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1.1)', offset: .3 }, { opacity: 0, transform: 'scale(1.4)' }], 650, 60, OUT);
    an(run, star, [{ opacity: 0, transform: 'scale(.2) rotate(0deg)' }, { opacity: 1, transform: 'scale(1.15) rotate(30deg)', offset: .22 }, { opacity: .95, transform: 'scale(1) rotate(45deg)', offset: .6 }, { opacity: 0, transform: 'scale(.9) rotate(60deg)' }], 1450, 80, OUT);
    an(run, ring, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(.9)', offset: .2 }, { opacity: 0, transform: 'scale(2.4)' }], 700, 100, OUT);
    an(run, beam, [{ opacity: 0, transform: 'scaleY(0)' }, { opacity: 1, transform: 'scaleY(1)', offset: .35 }, { opacity: .7, transform: 'scaleY(1.02)', offset: .7 }, { opacity: 0, transform: 'scaleY(1.05)' }], 1350, 150, OUT);
    an(run, hr, [{ opacity: 0, transform: 'translateY(0px) scale(.5)' }, { opacity: 1, transform: 'translateY(' + r1(-s * .5) + 'px) scale(.9)', offset: .25 }, { opacity: 0, transform: 'translateY(' + r1(-s * 2) + 'px) scale(1.25)' }], 1150, 300, SOFT);
    for (i = 0; i < 12; i++) {
      var m = rnd(2.5, 5.5), d = box(run.root, x + rnd(-s * .5, s * .5), y + rnd(-s * .2, s * .3), m, m, '', 'enfx-g', glowBg(i % 3 ? C.hi : '#FFFFFF', 1, .7));
      an(run, d, [{ opacity: 0, transform: 'translate(0px,0px)' }, { opacity: 1, transform: 'translate(' + r1(rnd(-8, 8)) + 'px,' + r1(-s * rnd(.4, .8)) + 'px)', offset: .3 }, { opacity: 0, transform: 'translate(' + r1(rnd(-18, 18)) + 'px,' + r1(-s * rnd(1.4, 2.6)) + 'px)' }], rnd(900, 1200), 200 + rnd(0, 250), 'ease-out');
    }
    return 1600;
  }
  function lampBreak(run, reduce, p, s) {
    var C = NIGHT, x = p.x, y = p.y, nf = run.nf, i, a;
    var fl = box(run.root, x, y, s * 2.8, s * 2.8, '', 'enfx-g', glowBg('#5A2FA0', nf ? .35 : .55, .4));
    var n = node(run.root, x, y, s * 1.3, s * 1.3, crackSvg());
    if (reduce) { fade(run, fl, 1600, .2, .7); fade(run, n, 1600, .2, .7); return 1600; }
    // 震動（錨點）＋裂痕彈出（內容）
    var j = s * .05;
    an(run, n, [{ transform: 'translate(0px,0px)' }, { transform: 'translate(' + r1(j) + 'px,' + r1(-j * .6) + 'px)', offset: .2 }, { transform: 'translate(' + r1(-j) + 'px,' + r1(j * .4) + 'px)', offset: .4 }, { transform: 'translate(' + r1(j * .6) + 'px,' + r1(j * .5) + 'px)', offset: .6 }, { transform: 'translate(' + r1(-j * .3) + 'px,0px)', offset: .8 }, { transform: 'translate(0px,0px)' }], 380, 60, 'linear');
    an(run, n.c, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.06)', offset: .1 }, { opacity: 1, transform: 'scale(1)', offset: .2 }, { opacity: .9, transform: 'scale(1)', offset: .65 }, { opacity: 0, transform: 'scale(1.05)' }], 1400, 60, OUT);
    an(run, fl, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)', offset: .15 }, { opacity: .6, transform: 'scale(1.1)', offset: .6 }, { opacity: 0, transform: 'scale(1.2)' }], 1600, 40, OUT);
    // 碎片：往外噴、帶重力落下
    for (i = 0; i < 8; i++) {
      a = i / 8 * TAU + rnd(-.3, .3);
      var sz = s * rnd(.13, .22), dx = Math.cos(a) * s * rnd(.7, 1.3), dy = Math.sin(a) * s * rnd(.5, 1), sd = box(run.root, x, y, sz, sz, shardSvg(i % 2 ? '#B9A3F2' : '#6F55B8'));
      an(run, sd, [{ opacity: 0, transform: 'translate(0px,0px) rotate(0deg)' }, { opacity: 1, transform: 'translate(' + r1(dx * .6) + 'px,' + r1(dy * .6 - s * .15) + 'px) rotate(' + r1(rnd(-120, 120)) + 'deg)', offset: .3 },
        { opacity: 0, transform: 'translate(' + r1(dx) + 'px,' + r1(dy + s * .9) + 'px) rotate(' + r1(rnd(-300, 300)) + 'deg)' }], rnd(700, 950), 90, 'cubic-bezier(.3,.6,.6,1)');
    }
    // 紫黑霧氣滾出
    for (i = 0; i < 10; i++) {
      a = i / 10 * TAU + rnd(-.3, .3);
      var fs = s * rnd(1, 1.5), fd = box(run.root, x, y, fs, fs, '', 'enfx-g', 'background:radial-gradient(closest-side,rgba(26,10,44,.88),rgba(52,22,86,.5) 48%,rgba(52,22,86,0))');
      var fx = Math.cos(a) * s * rnd(.9, 1.9), fy = Math.sin(a) * s * rnd(.4, .9) + s * .35;
      an(run, fd, [{ opacity: 0, transform: 'translate(0px,0px) scale(.3)' }, { opacity: .9, transform: 'translate(' + r1(fx * .45) + 'px,' + r1(fy * .45) + 'px) scale(1)', offset: .3 },
        { opacity: 0, transform: 'translate(' + r1(fx) + 'px,' + r1(fy) + 'px) scale(' + r1(rnd(1.7, 2.3)) + ')' }], rnd(1100, 1350), 140 + i * 18, SOFT);
    }
    burst(run, run.root, x, y, 8, s * .9, 80, clamp(s * .07, 4, 9), [C.hi, C.main, NIGHT.silver], { lift: -s * .3, dur: 700 });
    return 1600;
  }

  /* ───────── 7. 終幕裁決 ───────── */
  function judgment(o) {
    return begin('main', o, 2400, function (run, reduce, o) {
      var W = run.W, H = run.H, u = run.u, nf = run.nf, P = run.p, p = pt(run, o.at) || { x: W / 2, y: H / 2, w: 0, h: 0 }, i, a;
      var rr = clamp((Math.max(p.w, p.h) || u * 34) * .62, 46, Math.min(W, H) * .4), ink = '6,4,12';
      var darkA = full(run.root, '', 'background:rgba(' + ink + ',.9)');
      var darkB = full(run.root, '', 'background:radial-gradient(circle at ' + r1(p.x) + 'px ' + r1(p.y) + 'px,rgba(' + ink + ',0) 0,rgba(' + ink + ',0) ' + r1(rr * .8) + 'px,rgba(' + ink + ',.62) ' + r1(rr * 1.2) + 'px,rgba(' + ink + ',.93) ' + r1(rr * 1.95) + 'px)');
      if (reduce) { darkA.style.opacity = '0'; fade(run, darkB, 2400, .25, .85); return 2400; }
      // 聚光：從上方打下來的光錐＋光池
      var id = uid(), top = -10, tw = rr * .22, bw = rr * 1.08;
      var cone = full(run.root, '<svg viewBox="0 0 ' + r1(W) + ' ' + r1(H) + '"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF3DC" stop-opacity="' + (nf ? .2 : .3) + '"/><stop offset="1" stop-color="#FFF3DC" stop-opacity="' + (nf ? .06 : .1) + '"/></linearGradient></defs>' +
        '<path d="M' + r1(p.x - tw) + ',' + top + 'H' + r1(p.x + tw) + 'L' + r1(p.x + bw) + ',' + r1(p.y) + 'A' + r1(bw) + ',' + r1(bw * .3) + ' 0 0,1 ' + r1(p.x - bw) + ',' + r1(p.y) + 'Z" fill="url(#' + id + ')"/></svg>');
      var pool = box(run.root, p.x, p.y, rr * 2.6, rr * 2.6, '', 'enfx-g', glowBg('#FFE9C2', nf ? .2 : .32, .4));
      var ring = box(run.root, p.x, p.y, rr * 1.7, rr * 1.7, '', 'enfx-g', 'border:' + r1(clamp(u * .4, 1.5, 2.5)) + 'px solid ' + rgba(P.hi, .8));
      // 四周的蠟燭（CSS 漸層畫的，元素少）
      var n = 8, ch = clamp(u * 8.5, 24, 58), cw = ch * .3, q = cw * .74;
      for (i = 0; i < n; i++) {
        a = -PI / 2 + PI / n + i * TAU / n;
        var cx = W / 2 + Math.cos(a) * W * .43, cy = H / 2 + Math.sin(a) * H * .42, tOut = 420 + i * 85, tot = tOut + 240;
        var gl = box(run.root, cx, cy - ch * .62, ch * 2.6, ch * 2.6, '', 'enfx-g', glowBg('#FFB95C', .5, .35));
        var bd = box(run.root, cx, cy + ch * .15, cw, ch * 1.15, '', '', 'border-radius:' + r1(cw * .3) + 'px ' + r1(cw * .3) + 'px ' + r1(cw * .12) + 'px ' + r1(cw * .12) + 'px;' +
          'background:linear-gradient(#24170D,#24170D) 50% 0/' + r1(Math.max(1.5, cw * .1)) + 'px 14% no-repeat,linear-gradient(90deg,#8F7F6A,#F3EAD8 32%,#FFFAF0 48%,#D9CCB5 74%,#7D6F5C) 0 100%/100% 86% no-repeat');
        var fl = box(run.root, cx, cy - ch * .64, cw, ch * .5, '<div class="enfx-flame" style="left:' + r1((cw - q) / 2) + 'px;bottom:' + r1(q * .05) + 'px;width:' + r1(q) + 'px;height:' + r1(q) + 'px"></div>', '', '-webkit-transform-origin:50% 100%;transform-origin:50% 100%');
        var sm = box(run.root, cx, cy - ch * .7, cw * 1.6, cw * 1.6, '', 'enfx-g', 'background:radial-gradient(closest-side,rgba(170,160,190,.55),rgba(120,110,140,.25) 50%,rgba(120,110,140,0))');
        an(run, fl, [{ opacity: 0, transform: 'scale(.6,.9)' }, { opacity: 1, transform: 'scale(1,1.5)', offset: 160 / tot }, { opacity: 1, transform: 'scale(.92,1.38)', offset: (160 + (tOut - 160) * .5) / tot },
          { opacity: 1, transform: 'scale(1.04,1.56)', offset: tOut / tot }, { opacity: 0, transform: 'scale(.3,.35)' }], tot, i * 18, SOFT);
        an(run, gl, [{ opacity: 0 }, { opacity: 1, offset: 160 / tot }, { opacity: .85, offset: tOut / tot }, { opacity: 0 }], tot, i * 18, 'linear');
        an(run, bd, [{ opacity: 0 }, { opacity: 1, offset: 160 / tot }, { opacity: 1, offset: tOut / tot }, { opacity: .22 }], tot + 300, i * 18, 'linear');
        an(run, sm, [{ opacity: 0, transform: 'translateY(0px) scale(.4)' }, { opacity: .7, transform: 'translateY(' + r1(-ch * .5) + 'px) scale(1)', offset: .3 }, { opacity: 0, transform: 'translateY(' + r1(-ch * 1.5) + 'px) scale(1.8)' }], 800, tOut + 60, SOFT);
      }
      var tDark = 420 + (n - 1) * 85 + 240;
      an(run, darkA, [{ opacity: 0 }, { opacity: .35, offset: 300 / 1400 }, { opacity: 1, offset: tDark / 1400 }, { opacity: 0 }], 1400, 0, 'linear');
      an(run, darkB, [{ opacity: 0 }, { opacity: 1 }], 260, tDark - 60, 'ease-out');
      an(run, cone, [{ opacity: 0 }, { opacity: 1 }], 220, tDark, 'ease-out');
      an(run, pool, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1)' }], 320, tDark, OUT);
      an(run, ring, [{ opacity: 0, transform: 'scale(.55)' }, { opacity: 1, transform: 'scale(.62)', offset: .2 }, { opacity: 0, transform: 'scale(1.05)' }], 650, tDark + 60, OUT);
      for (i = 0; i < 8; i++) {
        var dm = rnd(2, 4), dd = box(run.root, p.x + rnd(-rr * .7, rr * .7), p.y - rnd(rr * .2, Math.min(p.y, rr * 3)), dm, dm, '', 'enfx-g', glowBg('#FFF3DC', .9, .7));
        an(run, dd, [{ opacity: 0, transform: 'translate(0px,0px)' }, { opacity: .85, transform: 'translate(' + r1(rnd(-6, 6)) + 'px,' + r1(rnd(8, 18)) + 'px)', offset: .5 }, { opacity: 0, transform: 'translate(' + r1(rnd(-12, 12)) + 'px,' + r1(rnd(22, 40)) + 'px)' }], rnd(800, 1000), tDark + rnd(60, 200), 'linear');
      }
      an(run, run.root, [{ opacity: 1 }, { opacity: 1, offset: .85 }, { opacity: 0 }], 2400, 0, 'linear');
      return 2400;
    });
  }

  /* ───────── 8. 勝利 ───────── */
  function win(o) {
    return begin('main', o, 3200, function (run, reduce, o) {
      return o.side === 'night' ? winNight(run, reduce) : winDawn(run, reduce);
    });
  }
  function winTitle(run, zh, en, y, c, fsMax) {
    var fs = Math.min(run.W * .8 / 4.7, run.H * .11, fsMax || 92), t = titleSvg(zh, en, fs, c);
    return { n: node(run.root, run.W / 2, y, t.w, t.h, t.html), fs: fs, h: t.h };
  }
  function winDawn(run, reduce) {
    var W = run.W, H = run.H, u = run.u, nf = run.nf, i, C = DAWN;
    var back = full(run.root, '', 'background:linear-gradient(180deg,rgba(14,8,6,.9) 0%,rgba(30,16,8,.84) 55%,rgba(58,30,10,.86) 100%)');
    var col = { top: '#FFFDF4', mid: '#FFE19A', bot: '#D4973A', stroke: '#2E1806', line: '#E9C67C', en: '#FBE3B0' };
    var hz = H * .7, S = Math.min(W, H) * .56;
    if (reduce) {
      var sg = box(run.root, W / 2, hz, S * 1.6, S * 1.6, '', 'enfx-g', glowBg(C.main, nf ? .35 : .6, .4));
      var t0 = winTitle(run, '晨曦勝利', 'DAWN PREVAILS', H * .3, col);
      fade(run, back, 3200, .12, .88); fade(run, sg, 3200, .2, .85); fade(run, t0.n, 3200, .2, .85);
      return 3200;
    }
    var flood = full(run.root, '', 'background:radial-gradient(ellipse 95% 75% at 50% ' + r1(hz) + 'px,' + rgba('#FFD68C', nf ? .4 : .78) + ',' + rgba('#F2B45A', nf ? .18 : .38) + ' 42%,rgba(242,180,90,0) 78%);-webkit-transform-origin:50% ' + r1(hz) + 'px;transform-origin:50% ' + r1(hz) + 'px');
    // 太陽＋光芒（同一個錨點一起升起）
    var sun = node(run.root, W / 2, hz, S, S, '', 'enfx-g', 'background:radial-gradient(closest-side,#FFFCF2 0,' + rgba('#FFE7A8', 1) + ' 36%,' + rgba('#F6C468', .92) + ' 60%,' + rgba('#F2A850', 0) + ' 100%)');
    var rays = D.createElement('div');
    rays.className = 'enfx-c';
    rays.style.cssText = 'left:' + r1(-S * 1.45) + 'px;top:' + r1(-S * 1.45) + 'px;width:' + r1(S * 2.9) + 'px;height:' + r1(S * 2.9) + 'px';
    rays.innerHTML = raysSvg('#FFE2A0', 22, uid(), 0, nf ? .35 : .6);
    sun.insertBefore(rays, sun.c);
    // 地平線：起伏的山丘與城堡剪影
    var gh = H - hz + 2, gid = uid(), hill = 'M0,' + r1(gh * .16), k, xx;
    for (k = 1; k <= 8; k++) { xx = W * k / 8; hill += 'Q' + r1(xx - W / 16) + ',' + r1(gh * (k % 2 ? .02 : .1)) + ' ' + r1(xx) + ',' + r1(gh * (k % 3 ? .1 : .16)); }
    var cx0 = W * .22, cu = Math.max(8, Math.min(W, H) * .022);
    var castle = 'M' + r1(cx0 - cu * 5) + ',' + r1(gh * .14) + 'V' + r1(-cu * 2) + 'h' + r1(cu * 1.2) + 'v' + r1(-cu * 3.4) + 'l' + r1(cu * .9) + ',' + r1(-cu * 2.2) + 'l' + r1(cu * .9) + ',' + r1(cu * 2.2) + 'v' + r1(cu * 3.4) + 'h' + r1(cu * 1.4) + 'v' + r1(-cu * 1.6) + 'h' + r1(cu * 2) + 'v' + r1(-cu * 3) + 'l' + r1(cu * 1.1) + ',' + r1(-cu * 2.8) + 'l' + r1(cu * 1.1) + ',' + r1(cu * 2.8) + 'v' + r1(cu * 3) + 'h' + r1(cu * 1.6) + 'V' + r1(gh * .14) + 'Z';
    var ground = box(run.root, W / 2, hz + gh / 2 - 1, W, gh, '<svg viewBox="0 ' + r1(-cu * 8) + ' ' + r1(W) + ' ' + r1(gh + cu * 8) + '" preserveAspectRatio="none" style="height:' + r1(gh + cu * 8) + 'px;margin-top:' + r1(-cu * 8) + 'px"><defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A1608"/><stop offset=".35" stop-color="#140A04"/><stop offset="1" stop-color="#0B0603"/></linearGradient></defs>' +
      '<path d="' + hill + 'V' + r1(gh) + 'H0Z" fill="url(#' + gid + ')"/><path d="' + castle + '" fill="#1B0E05"/></svg>');
    var line = box(run.root, W / 2, hz + gh * .1, W * .9, Math.max(10, u * 3), '', 'enfx-g', glowBg('#FFE7B0', nf ? .4 : .75, .35));
    var t = winTitle(run, '晨曦勝利', 'DAWN PREVAILS', H * .28, col);
    var tg = box(run.root, W / 2, H * .28, t.n.c.offsetWidth * 1.5, t.h * 2.2, '', 'enfx-g', glowBg('#FFD68C', nf ? .16 : .3, .4));
    run.root.appendChild(t.n);
    an(run, back, [{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .86 }, { opacity: 0 }], 3200, 0, 'linear');
    an(run, flood, [{ opacity: 0, transform: 'scaleY(.5)' }, { opacity: 1, transform: 'scaleY(1)', offset: .45 }, { opacity: .9, transform: 'scaleY(1.05)', offset: .8 }, { opacity: 0, transform: 'scaleY(1.08)' }], 2800, 400, SOFT);
    an(run, sun, [{ transform: 'translateY(' + r1(S * .75) + 'px)' }, { transform: 'translateY(' + r1(-S * .06) + 'px)' }], 1500, 150, 'cubic-bezier(.25,.6,.3,1)');
    an(run, sun.c, [{ opacity: 0, transform: 'scale(.85)' }, { opacity: 1, transform: 'scale(1)', offset: .25 }, { opacity: 1, transform: 'scale(1.03)', offset: .85 }, { opacity: 0, transform: 'scale(1.05)' }], 3050, 150, 'linear');
    an(run, rays, [{ opacity: 0, transform: 'rotate(0deg) scale(.7)' }, { opacity: 1, transform: 'rotate(8deg) scale(1)', offset: .35 }, { opacity: .85, transform: 'rotate(16deg) scale(1.04)', offset: .85 }, { opacity: 0, transform: 'rotate(19deg) scale(1.06)' }], 2700, 500, 'linear');
    an(run, ground, [{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .88 }, { opacity: 0 }], 3200, 0, 'linear');
    an(run, line, [{ opacity: 0, transform: 'scaleX(.3)' }, { opacity: 1, transform: 'scaleX(1)', offset: .3 }, { opacity: .8, transform: 'scaleX(1)', offset: .8 }, { opacity: 0, transform: 'scaleX(1.05)' }], 2700, 400, SOFT);
    an(run, tg, [{ opacity: 0 }, { opacity: 1, offset: .25 }, { opacity: 1, offset: .8 }, { opacity: 0 }], 2300, 900, 'linear');
    an(run, t.n.c, [{ opacity: 0, transform: 'translateY(' + r1(t.fs * .3) + 'px) scale(.94)' }, { opacity: 1, transform: 'translateY(0px) scale(1)', offset: .27 }, { opacity: 1, transform: 'translateY(0px) scale(1.015)', offset: .82 }, { opacity: 0, transform: 'translateY(' + r1(-t.fs * .12) + 'px) scale(1.02)' }], 2250, 950, SOFT);
    for (i = 0; i < 6; i++) {
      var ss = clamp(t.fs * rnd(.22, .36), 8, 30), sx = W / 2 + (i % 2 ? 1 : -1) * rnd(.3, .55) * t.n.c.offsetWidth, sy = H * .28 + rnd(-.5, .5) * t.h;
      var sp = box(run.root, sx, sy, ss, ss, spkSvg(i % 2 ? '#FFFFFF' : '#FFE2A0'));
      an(run, sp, [{ opacity: 0, transform: 'scale(.2) rotate(0deg)' }, { opacity: 1, transform: 'scale(1) rotate(45deg)', offset: .4 }, { opacity: 0, transform: 'scale(.3) rotate(90deg)' }], 700, 1300 + i * 160, 'ease-out');
    }
    for (i = 0; i < 16; i++) {
      var m = rnd(2.5, 6) * Math.max(1, u / 5), mx = rnd(.05, .95) * W, my = hz + rnd(-.05, .2) * H;
      var md = box(run.root, mx, my, m, m, '', 'enfx-g', glowBg(i % 3 ? '#FFE2A0' : '#FFFFFF', 1, .7));
      an(run, md, [{ opacity: 0, transform: 'translate(0px,0px)' }, { opacity: 1, transform: 'translate(' + r1(rnd(-12, 12)) + 'px,' + r1(-H * rnd(.08, .16)) + 'px)', offset: .4 }, { opacity: 0, transform: 'translate(' + r1(rnd(-24, 24)) + 'px,' + r1(-H * rnd(.25, .4)) + 'px)' }], rnd(1500, 2000), 700 + rnd(0, 600), 'linear');
    }
    return 3200;
  }
  function blackMoonSvg(id) {
    return '<svg viewBox="-50 -50 100 100"><defs><radialGradient id="' + id + '" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#241B3A"/><stop offset=".6" stop-color="#0B0814"/><stop offset="1" stop-color="#030206"/></radialGradient></defs>' +
      '<circle r="49" fill="url(#' + id + ')"/>' +
      '<path d="M33.2,-36A49,49 0 1,1 -36,33.2A49,49 0 0,0 33.2,-36Z" fill="#E6DEFF" opacity=".85"/>' +
      '<circle r="49" fill="none" stroke="#B9A4FF" stroke-width="1.1" opacity=".7"/></svg>';
  }
  function coronaSvg(id) {
    var d = '', i, a, r, w;
    for (i = 0; i < 40; i++) { a = i / 40 * TAU + rnd(-.03, .03); r = 52 + (i % 2 ? rnd(8, 18) : rnd(22, 46)); w = rnd(.012, .03); d += 'M' + r1(46 * Math.cos(a - w * 2)) + ',' + r1(46 * Math.sin(a - w * 2)) + 'L' + r1(r * Math.cos(a)) + ',' + r1(r * Math.sin(a)) + 'L' + r1(46 * Math.cos(a + w * 2)) + ',' + r1(46 * Math.sin(a + w * 2)) + 'Z'; }
    return '<svg viewBox="-100 -100 200 200"><defs><radialGradient id="' + id + '" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse"><stop offset=".45" stop-color="#E4DAFF" stop-opacity=".95"/><stop offset=".7" stop-color="#A88DEE" stop-opacity=".45"/><stop offset="1" stop-color="#7C5CE0" stop-opacity="0"/></radialGradient></defs><path d="' + d + '" fill="url(#' + id + ')"/></svg>';
  }
  function winNight(run, reduce) {
    var W = run.W, H = run.H, u = run.u, nf = run.nf, i;
    var back = full(run.root, '', 'background:radial-gradient(ellipse 90% 70% at 50% 38%,rgba(44,24,86,.86),rgba(12,7,24,.94) 60%,rgba(4,2,9,.97))');
    var col = { top: '#FFFFFF', mid: '#DED3FF', bot: '#9A82E6', stroke: '#120822', line: '#B9A4F2', en: '#D3C9F4' };
    var M = Math.min(W, H) * .44, my = Math.min(H * .45, Math.max(H * .4, M * 1.1));
    var ty = Math.min(H * .86, my + M * .5 + Math.min(W * .8 / 4.7, H * .11, 92) * 1.2);
    if (reduce) {
      var m0 = box(run.root, W / 2, my, M, M, blackMoonSvg(uid()));
      var t0 = winTitle(run, '永夜降臨', 'ETERNAL NIGHT FALLS', ty, col);
      fade(run, back, 3200, .12, .88); fade(run, m0, 3200, .2, .85); fade(run, t0.n, 3200, .2, .85);
      return 3200;
    }
    // 星空
    for (i = 0; i < 9; i++) {
      var ss = rnd(6, 13) * Math.max(1, u / 5), sp = box(run.root, (i + rnd(.15, .85)) / 9 * W, rnd(.03, .66) * H, ss, ss, spkSvg(i % 3 ? '#D9CFFF' : '#FFFFFF'));
      an(run, sp, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1)', offset: .25 }, { opacity: .35, transform: 'scale(.7)', offset: .5 }, { opacity: .9, transform: 'scale(1)', offset: .75 }, { opacity: 0, transform: 'scale(.5)' }], rnd(2000, 2600), rnd(200, 700), 'ease-in-out');
    }
    var mist = box(run.root, W / 2, H * .96, W * 1.5, H * .5, '', 'enfx-g', glowBg('#5B3FA8', .5, .45));
    // 黑月＋日冕（同一個錨點升起）
    var moon = node(run.root, W / 2, my, M * 2.3, M * 2.3, '', 'enfx-g', 'background:radial-gradient(closest-side,rgba(168,141,238,0) 0,rgba(168,141,238,0) 41%,' + rgba('#D8CCFF', nf ? .5 : .9) + ' 44.5%,' + rgba('#A88DEE', nf ? .25 : .45) + ' 52%,' + rgba('#7A58E0', nf ? .08 : .16) + ' 70%,rgba(90,60,200,0) 100%)');
    var cor = D.createElement('div');
    cor.className = 'enfx-c';
    cor.style.cssText = 'left:' + r1(-M * 1.25) + 'px;top:' + r1(-M * 1.25) + 'px;width:' + r1(M * 2.5) + 'px;height:' + r1(M * 2.5) + 'px';
    cor.innerHTML = coronaSvg(uid());
    var disk = D.createElement('div');
    disk.className = 'enfx-c';
    disk.style.cssText = 'left:' + r1(-M / 2) + 'px;top:' + r1(-M / 2) + 'px;width:' + r1(M) + 'px;height:' + r1(M) + 'px';
    disk.innerHTML = blackMoonSvg(uid());
    moon.appendChild(cor); moon.appendChild(disk);
    var t = winTitle(run, '永夜降臨', 'ETERNAL NIGHT FALLS', ty, col);
    var tg = box(run.root, W / 2, ty, t.n.c.offsetWidth * 1.5, t.h * 2.2, '', 'enfx-g', glowBg('#7C5CE0', nf ? .18 : .32, .4));
    run.root.appendChild(t.n);
    an(run, back, [{ opacity: 0 }, { opacity: 1, offset: .14 }, { opacity: 1, offset: .86 }, { opacity: 0 }], 3200, 0, 'linear');
    an(run, mist, [{ opacity: 0, transform: 'scaleX(.7)' }, { opacity: 1, transform: 'scaleX(1)', offset: .4 }, { opacity: .8, transform: 'scaleX(1.05)', offset: .85 }, { opacity: 0, transform: 'scaleX(1.1)' }], 3000, 200, 'linear');
    an(run, moon, [{ transform: 'translateY(' + r1(H * .6) + 'px)' }, { transform: 'translateY(0px)' }], 1500, 100, 'cubic-bezier(.22,.6,.3,1)');
    an(run, moon.c, [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 0, transform: 'scale(.8)', offset: .3 }, { opacity: 1, transform: 'scale(1)', offset: .55 }, { opacity: 1, transform: 'scale(1.03)', offset: .9 }, { opacity: 0, transform: 'scale(1.05)' }], 3100, 100, 'linear');
    an(run, cor, [{ opacity: 0, transform: 'rotate(0deg) scale(.85)' }, { opacity: 0, transform: 'rotate(2deg) scale(.85)', offset: .3 }, { opacity: nf ? .6 : 1, transform: 'rotate(-6deg) scale(1)', offset: .55 }, { opacity: nf ? .5 : .85, transform: 'rotate(-14deg) scale(1.03)', offset: .9 }, { opacity: 0, transform: 'rotate(-16deg) scale(1.04)' }], 3100, 100, 'linear');
    an(run, disk, [{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .9 }, { opacity: 0 }], 3100, 100, 'linear');
    an(run, tg, [{ opacity: 0 }, { opacity: 1, offset: .25 }, { opacity: 1, offset: .8 }, { opacity: 0 }], 2200, 1000, 'linear');
    an(run, t.n.c, [{ opacity: 0, transform: 'translateY(' + r1(-t.fs * .25) + 'px) scale(1.04)' }, { opacity: 1, transform: 'translateY(0px) scale(1)', offset: .28 }, { opacity: 1, transform: 'translateY(0px) scale(.99)', offset: .82 }, { opacity: 0, transform: 'translateY(' + r1(t.fs * .1) + 'px) scale(.98)' }], 2150, 1050, SOFT);
    for (i = 0; i < 10; i++) {
      var m = rnd(2.5, 5.5) * Math.max(1, u / 5), md = box(run.root, rnd(.05, .95) * W, rnd(.02, .5) * H, m, m, '', 'enfx-g', glowBg(i % 2 ? '#C9B8FF' : NIGHT.silver, 1, .7));
      an(run, md, [{ opacity: 0, transform: 'translate(0px,0px)' }, { opacity: .9, transform: 'translate(' + r1(rnd(-10, 10)) + 'px,' + r1(H * rnd(.05, .1)) + 'px)', offset: .45 }, { opacity: 0, transform: 'translate(' + r1(rnd(-24, 24)) + 'px,' + r1(H * rnd(.16, .26)) + 'px)' }], rnd(1600, 2100), 800 + rnd(0, 500), 'linear');
    }
    return 3200;
  }

  /* ───────── 9. 事件牌 ───────── */
  function event(o) {
    return begin('main', o, 1400, function (run, reduce, o) {
      var W = run.W, H = run.H, nf = run.nf, P = run.p;
      var w = clamp(Math.min(W * .56, H * .5 / 1.4), 110, 280), h = w * 1.4, x = W / 2, y = H * .47;
      var back = art('back', 'event', o.theme) || FALLBACK, front = o.html || art('event', {}, o.theme) || back;
      var dim = full(run.root, '', 'background:radial-gradient(ellipse 70% 60% at 50% 47%,rgba(6,4,12,.5),rgba(6,4,12,.76))');
      if (reduce) {
        var c0 = box(run.root, x, y, w, h, front);
        fade(run, dim, 1400, .15, .75); fade(run, c0, 1400, .15, .75);
        return 1400;
      }
      var gl = box(run.root, x, y, w * 2.4, w * 2.4, '', 'enfx-g', glowBg(P.acc, nf ? .3 : .5, .35));
      var rays = box(run.root, x, y, w * 2.9, w * 2.9, raysSvg(P.hi, 18, uid(), 0, nf ? .35 : .55));
      var n = node(run.root, x, y, w, h, '<div class="enfx-flip"><div class="enfx-face">' + back + '</div><div class="enfx-face enfx-front">' + front + '</div></div>', '', 'perspective:' + r1(w * 5) + 'px;-webkit-perspective:' + r1(w * 5) + 'px');
      var flip = n.c.firstChild, tg = pt(run, o.to) || { x: W / 2, y: Math.max(26, H * .06) }, k = clamp(40 / w, .12, .4);
      an(run, dim, [{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .72 }, { opacity: 0 }], 1400, 0, 'linear');
      an(run, gl, [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1)', offset: .4 }, { opacity: .8, transform: 'scale(1.03)', offset: .7 }, { opacity: 0, transform: 'scale(.6)' }], 1400, 0, OUT);
      an(run, rays, [{ opacity: 0, transform: 'scale(.6) rotate(0deg)' }, { opacity: 1, transform: 'scale(1) rotate(10deg)', offset: .42 }, { opacity: .7, transform: 'scale(1) rotate(18deg)', offset: .7 }, { opacity: 0, transform: 'scale(.5) rotate(24deg)' }], 1400, 0, 'ease-out');
      an(run, n, [{ opacity: 0, transform: 'translate(0px,' + r1(H * .26) + 'px) scale(.55)' }, { opacity: 1, transform: 'translate(0px,0px) scale(1)', offset: .2 },
        { opacity: 1, transform: 'translate(0px,0px) scale(1)', offset: .7, easing: IN }, { opacity: .9, transform: 'translate(' + r1((tg.x - x) * .8) + 'px,' + r1((tg.y - y) * .8) + 'px) scale(' + r1(k * 1.5 * 100) / 100 + ')', offset: .93 },
        { opacity: 0, transform: 'translate(' + r1(tg.x - x) + 'px,' + r1(tg.y - y) + 'px) scale(' + r1(k * 100) / 100 + ')' }], 1400, 0, OUT);
      an(run, flip, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(0deg)', offset: .14 }, { transform: 'rotateY(180deg)', offset: .46 }, { transform: 'rotateY(180deg)' }], 1400, 0, 'cubic-bezier(.5,0,.25,1)');
      an(run, n.c, [{ transform: 'scale(1)' }, { transform: 'scale(1)', offset: .14 }, { transform: 'scale(1.1)', offset: .3 }, { transform: 'scale(1)', offset: .46 }, { transform: 'scale(1)' }], 1400, 0, SOFT);
      burst(run, run.root, x, y, 10, w * .95, 600, clamp(w * .08, 8, 16), [P.hi, '#FFFFFF', P.acc], { stars: true, lift: w * .2, dur: 650 });
      return 1400;
    });
  }

  /* ───────── 10. 蠟封緞帶 ───────── */
  var TONE = {
    info: { hi: '#5A47A3', main: '#3A2A78', deep: '#21154A', wax: ['#9C84EC', '#5B3FB2', '#2A1A62'] },
    good: { hi: '#2E8D69', main: '#1D684D', deep: '#0F3C2C', wax: ['#F6DB9E', '#C9962E', '#73500F'] },
    bad: { hi: '#B13A4E', main: '#861E32', deep: '#4C0D1B', wax: ['#E8768A', '#A81F36', '#560A17'] }
  };
  function ribbonSvg(w, h, tn, P, id) {
    var t = h * .95, d = h * .3;
    return '<svg width="' + r1(w) + '" height="' + r1(h) + '" viewBox="0 0 ' + r1(w) + ' ' + r1(h) + '"><defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + tn.hi + '"/><stop offset=".55" stop-color="' + tn.main + '"/><stop offset="1" stop-color="' + tn.deep + '"/></linearGradient></defs>' +
      '<path d="M' + r1(h * .5) + ',' + r1(d) + 'L' + r1(-t) + ',' + r1(d) + 'L' + r1(-t + h * .42) + ',' + r1(d + h * .5) + 'L' + r1(-t) + ',' + r1(d + h) + 'L' + r1(h * .5) + ',' + r1(d + h) + 'Z' +
      'M' + r1(w - h * .5) + ',' + r1(d) + 'L' + r1(w + t) + ',' + r1(d) + 'L' + r1(w + t - h * .42) + ',' + r1(d + h * .5) + 'L' + r1(w + t) + ',' + r1(d + h) + 'L' + r1(w - h * .5) + ',' + r1(d + h) + 'Z" fill="' + tn.deep + '" stroke="' + P.acc + '" stroke-width="1" stroke-opacity=".55"/>' +
      '<path d="M0,' + r1(h) + 'L' + r1(h * .5) + ',' + r1(d + h) + 'L' + r1(h * .5) + ',' + r1(h) + 'ZM' + r1(w) + ',' + r1(h) + 'L' + r1(w - h * .5) + ',' + r1(d + h) + 'L' + r1(w - h * .5) + ',' + r1(h) + 'Z" fill="#000" opacity=".45"/>' +
      '<rect width="' + r1(w) + '" height="' + r1(h) + '" rx="2" fill="url(#' + id + ')" stroke="#000" stroke-opacity=".45"/>' +
      '<rect x="3.5" y="3.5" width="' + r1(w - 7) + '" height="' + r1(h - 7) + '" rx="1" fill="none" stroke="' + P.acc + '" stroke-width="1.2" opacity=".85"/>' +
      '<path d="M5,5.5H' + r1(w - 5) + '" stroke="#FFFFFF" stroke-width="1" opacity=".2"/></svg>';
  }
  function sealSvg(tn, tone, id) {
    var d = '', i, a, r, pts = [], N = 22;
    for (i = 0; i < N; i++) { a = i / N * TAU; r = 45 + (i % 2 ? rnd(-3, 1) : rnd(0, 3.5)); pts.push([r * Math.cos(a), r * Math.sin(a)]); }
    for (i = 0; i < N; i++) { var p0 = pts[i], p1 = pts[(i + 1) % N], mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2; d += (i ? '' : 'M' + r1((pts[N - 1][0] + p0[0]) / 2) + ',' + r1((pts[N - 1][1] + p0[1]) / 2)) + 'Q' + r1(p0[0]) + ',' + r1(p0[1]) + ' ' + r1(mx) + ',' + r1(my); }
    var em = tone === 'good' ? 'M-17,9L-20,-8L-9,0L0,-14L9,0L20,-8L17,9Z' : tone === 'bad' ? 'M4,-16.5A17,17 0 1,0 4,16.5A21,21 0 0,1 4,-16.5Z' : SPK.replace(/(-?\d+(\.\d+)?)/g, function (m) { return String(r1(+m * 1.8)); });
    return '<svg viewBox="-50 -50 100 100"><defs><radialGradient id="' + id + '" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="' + tn.wax[0] + '"/><stop offset=".5" stop-color="' + tn.wax[1] + '"/><stop offset="1" stop-color="' + tn.wax[2] + '"/></radialGradient></defs>' +
      '<path d="' + d + 'Z" fill="url(#' + id + ')"/>' +
      '<circle r="31" fill="none" stroke="' + tn.wax[2] + '" stroke-width="3" opacity=".6"/><circle cx="-.8" cy="-.8" r="31" fill="none" stroke="' + tn.wax[0] + '" stroke-width="1" opacity=".55"/>' +
      '<path d="' + em + '" fill="' + tn.wax[2] + '" opacity=".75" transform="translate(.8 .8)"/><path d="' + em + '" fill="' + tn.wax[0] + '" opacity=".6"/></svg>';
  }
  function stamp(text, o) {
    return begin('stamp', o, 900, function (run, reduce, o) {
      var W = run.W, H = run.H, u = run.u, P = run.p, tone = TONE[o.tone] ? o.tone : 'info', tn = TONE[tone];
      var str = String(text == null ? '' : text), len = Math.max(1, str.length);
      var fs = Math.min(clamp(u * 6.4, 18, 42), W * .7 / (len * 1.24 + 3.4)), x = W / 2, y = H * .42;
      var n = node(run.root, x, y, null, null, '<span>' + esc(str) + '</span>', 'enfx-rib', 'font-size:' + r1(fs) + 'px');
      var c = n.c, rw = c.offsetWidth, rh = c.offsetHeight;
      c.insertAdjacentHTML('afterbegin', ribbonSvg(rw, rh, tn, P, uid()));
      var ss = rh * 1.5, sy = y - rh * .5 - ss * .32;
      var seal = box(run.root, x, sy, ss, ss, sealSvg(tn, tone, uid()));
      if (reduce) { fade(run, n, 900, .2, .8); fade(run, seal, 900, .2, .8); return 900; }
      an(run, n, [{ opacity: 0, transform: 'translateY(0px) scaleX(.08)' }, { opacity: 1, transform: 'translateY(0px) scaleX(1.04)', offset: .28 }, { opacity: 1, transform: 'translateY(0px) scaleX(1)', offset: .38 }, { opacity: 1, transform: 'translateY(0px) scaleX(1)', offset: .8 }, { opacity: 0, transform: 'translateY(-8px) scaleX(1)' }], 900, 0, OUT);
      an(run, seal, [{ opacity: 0, transform: 'translateY(0px) scale(2.6) rotate(-28deg)' }, { opacity: 0, transform: 'translateY(0px) scale(2.6) rotate(-28deg)', offset: .14 }, { opacity: 1, transform: 'translateY(0px) scale(.9) rotate(-2deg)', offset: .36 }, { opacity: 1, transform: 'translateY(0px) scale(1.05) rotate(0deg)', offset: .44 },
        { opacity: 1, transform: 'translateY(0px) scale(1) rotate(0deg)', offset: .8 }, { opacity: 0, transform: 'translateY(-8px) scale(1) rotate(0deg)' }], 900, 0, OUT);
      var ring = box(run.root, x, sy, ss * 1.1, ss * 1.1, '', 'enfx-g', 'border:2px solid ' + rgba(tn.wax[0], .9));
      an(run, ring, [{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(.8)', offset: .2 }, { opacity: 0, transform: 'scale(1.5)' }], 320, 320, OUT);
      burst(run, run.root, x, sy, 7, ss * .9, 320, clamp(ss * .08, 4, 8), [tn.wax[0], tn.wax[1], P.hi], { lift: -ss * .2, dur: 380 });
      return 900;
    });
  }

  function cancel() { stop('main', false); stop('stamp', false); stop('seat', false); }

  window.ENFx = {
    door: door, seat: seat, deal: deal, identity: identity, crown: crown, lamp: lamp, judgment: judgment, win: win, event: event, stamp: stamp,
    cancel: cancel,
    busy: function () { return !!(chans.main || chans.stamp || seats.length); }
  };
})();

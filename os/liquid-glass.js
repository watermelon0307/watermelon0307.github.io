/* 餘溫・液態玻璃（window.WarmthGlass）── 樣式在 os/liquid-glass.css
   ──────────────────────────────────────────────────────────────
   - 濃度：0＝超透明、1＝全著色（像 iOS 27「設定 › 外觀 › Liquid Glass」那條滑桿）。存在 localStorage「warmth.glass.v1」。
     系統開了「降低透明度」（prefers-reduced-transparency）或「增加對比」時，自動當作全著色。
   - 光：高光角度與光斑位置跟著手指（電腦是滑鼠）與手機傾斜慢慢移動；沒有輸入時自己緩緩飄。
   - 折射：Chromium 系瀏覽器（Android App、電腦 Chrome／Edge）用 SVG 位移濾鏡真的把背後的畫面在邊緣彎折，
     紅綠藍三色偏移一點點（色散）。每種尺寸產生一張位移圖（在這台裝置上用 canvas 算，不連網），快取起來。
     Safari／iPhone 的 backdrop-filter 不吃 SVG 濾鏡，退回 CSS 的模糊＋飽和＋邊緣高光。
   API：
     WarmthGlass.mount(root?)        找出 root 底下的 .lg[data-lg] 加上折射（新加的元素再呼叫一次就好）
     WarmthGlass.level() / level(k)  讀／設濃度 0..1（會發 window 事件 'warmthglass:change'）
     WarmthGlass.refract             這台瀏覽器有沒有真折射 */
(function () {
  'use strict';
  if (window.WarmthGlass) return;
  var KEY = 'warmth.glass.v1', DEF = 0.32;
  var html = document.documentElement;
  var ua = navigator.userAgent || '';
  var isApple = /iPhone|iPad|iPod|Macintosh/.test(ua) && !/Chrome|Chromium|CriOS|Edg\//.test(ua);
  var REFRACT = (!!window.chrome || /Chrome\/|Chromium|HeadlessChrome|Edg\//.test(ua)) && !/CriOS|FxiOS|Firefox/.test(ua) && !/iPhone|iPad|iPod/.test(ua);
  var mq = function (q) { try { return matchMedia(q).matches; } catch (e) { return false; } };
  var REDUCE_MOTION = mq('(prefers-reduced-motion: reduce)');

  function stored() { try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && typeof v.k === 'number' ? Math.max(0, Math.min(1, v.k)) : DEF; } catch (e) { return DEF; } }
  function solid() { return mq('(prefers-reduced-transparency: reduce)') || mq('(prefers-contrast: more)'); }
  var K = stored();
  function apply() {
    var k = solid() ? 1 : K;
    html.style.setProperty('--lg-k', k.toFixed(3));
    html.classList.toggle('lg-solid', solid());
    html.classList.toggle('lg-refract', REFRACT && k < 0.97);
    rebuildAll();
  }

  /* ---------- 光 ---------- */
  var light = { x: 0.3, y: 0.2, tx: 0.3, ty: 0.2, idle: 0 };
  function setLight() {
    var ang = Math.atan2(light.y - 0.5, light.x - 0.5) * 180 / Math.PI + 90;
    html.style.setProperty('--lg-ang', ang.toFixed(1) + 'deg');
    html.style.setProperty('--lg-lx', (light.x * 100).toFixed(1) + '%');
    html.style.setProperty('--lg-ly', (light.y * 100).toFixed(1) + '%');
  }
  function aim(x, y) { light.tx = Math.max(0, Math.min(1, x)); light.ty = Math.max(0, Math.min(1, y)); light.idle = 0; }
  window.addEventListener('pointermove', function (e) { aim(e.clientX / innerWidth, e.clientY / innerHeight); }, { passive: true });
  window.addEventListener('deviceorientation', function (e) {
    if (e.gamma == null || e.beta == null) return;
    aim(0.5 + Math.max(-30, Math.min(30, e.gamma)) / 60, 0.5 + Math.max(-30, Math.min(30, e.beta - 45)) / 60);
  }, { passive: true });
  var t0 = performance.now();
  (function loop(now) {
    light.idle += 1;
    if (light.idle > 240 && !REDUCE_MOTION) {   // 四秒沒有輸入：光自己慢慢繞
      var s = (now - t0) / 9000;
      light.tx = 0.5 + Math.cos(s) * 0.32; light.ty = 0.3 + Math.sin(s * 1.3) * 0.18;
    }
    var dx = light.tx - light.x, dy = light.ty - light.y;
    if (Math.abs(dx) + Math.abs(dy) > 0.0015) { light.x += dx * 0.08; light.y += dy * 0.08; setLight(); }
    requestAnimationFrame(loop);
  })(t0);
  setLight();

  /* ---------- 折射：位移圖 ---------- */
  var defs = null, maps = {}, filters = {}, seq = 0;
  function svgRoot() {
    if (defs) return defs;
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('width', '0'); s.setAttribute('height', '0'); s.setAttribute('aria-hidden', 'true');
    s.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
    defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    s.appendChild(defs);
    (document.body || html).appendChild(s);
    return defs;
  }
  /* 圓角矩形的位移圖：邊緣一圈「玻璃斜面」往內取樣（凸透鏡的樣子），中間平的不動。R、G 存 x、y 位移。 */
  function mapFor(w, h, r, bezel) {
    var key = w + 'x' + h + 'r' + r + 'b' + bezel;
    if (maps[key]) return maps[key];
    var S = 2;   // 縮小一半算，夠用也快
    var cw = Math.max(2, Math.round(w / S)), ch = Math.max(2, Math.round(h / S));
    var c = document.createElement('canvas'); c.width = cw; c.height = ch;
    var g = c.getContext('2d'), img = g.createImageData(cw, ch), d = img.data;
    var hw = w / 2, hh = h / 2, rr = Math.min(r, hw, hh);
    for (var j = 0; j < ch; j++) for (var i = 0; i < cw; i++) {
      var px = (i + 0.5) * S - hw, py = (j + 0.5) * S - hh;
      // 到圓角矩形邊的距離（往內為正）與往外的法線
      var qx = Math.abs(px) - (hw - rr), qy = Math.abs(py) - (hh - rr), nx, ny, dist;
      if (qx > 0 && qy > 0) { var L = Math.sqrt(qx * qx + qy * qy) || 1; dist = rr - L; nx = qx / L * Math.sign(px); ny = qy / L * Math.sign(py); }
      else if (qx > qy) { dist = rr - qx; nx = Math.sign(px); ny = 0; }
      else { dist = rr - qy; nx = 0; ny = Math.sign(py); }
      var o = (j * cw + i) * 4, m = 0;
      if (dist > 0 && dist < bezel) { var t = 1 - dist / bezel; m = Math.pow(t, 1.8); }
      else if (dist <= 0) m = 1;
      d[o] = Math.round(128 - nx * m * 127);       // 往內取樣
      d[o + 1] = Math.round(128 - ny * m * 127);
      d[o + 2] = 128; d[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return (maps[key] = c.toDataURL('image/png'));
  }
  function filterFor(w, h, r, kind) {
    var k = solid() ? 1 : K;
    var bezel = kind === 'circle' ? Math.min(w, h) / 2 : kind === 'pill' ? Math.min(h / 2, 18) : Math.min(r, 22);
    var scale = Math.round((kind === 'circle' ? 34 : 26) * (1 - k * 0.55));
    var blur = (0.6 + k * 9).toFixed(2), sat = (1.9 - k * 0.55).toFixed(2);
    var id = 'lgf' + (++seq);
    var NS = 'http://www.w3.org/2000/svg';
    var f = document.createElementNS(NS, 'filter');
    f.setAttribute('id', id);
    ['x', 'y'].forEach(function (a) { f.setAttribute(a, '0'); });
    f.setAttribute('width', w); f.setAttribute('height', h);
    f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('primitiveUnits', 'userSpaceOnUse');
    f.setAttribute('color-interpolation-filters', 'sRGB');
    var ch = function (n, v) { return '<feColorMatrix in="d' + n + '" type="matrix" values="' + v + '" result="c' + n + '"/>'; };
    f.innerHTML =
      '<feGaussianBlur in="SourceGraphic" stdDeviation="' + blur + '" result="b"/>' +
      '<feImage href="' + mapFor(w, h, r, bezel) + '" x="0" y="0" width="' + w + '" height="' + h + '" preserveAspectRatio="none" result="m"/>' +
      '<feDisplacementMap in="b" in2="m" scale="' + scale + '" xChannelSelector="R" yChannelSelector="G" result="d0"/>' +
      '<feDisplacementMap in="b" in2="m" scale="' + Math.round(scale * 0.92) + '" xChannelSelector="R" yChannelSelector="G" result="d1"/>' +
      '<feDisplacementMap in="b" in2="m" scale="' + Math.round(scale * 0.84) + '" xChannelSelector="R" yChannelSelector="G" result="d2"/>' +
      ch(0, '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0') + ch(1, '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0') + ch(2, '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0') +
      '<feBlend in="c0" in2="c1" mode="screen" result="c01"/><feBlend in="c01" in2="c2" mode="screen" result="rgb"/>' +
      '<feColorMatrix in="rgb" type="saturate" values="' + sat + '"/>';
    svgRoot().appendChild(f);
    return id;
  }

  var tracked = [];
  var ro = window.ResizeObserver ? new ResizeObserver(function (list) { list.forEach(function (e) { build(e.target); }); }) : null;
  function build(el) {
    if (!REFRACT || !el.isConnected) return;
    var w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
    if (w < 8 || h < 8 || w > 1400 || h > 2400) return;
    var kind = el.getAttribute('data-lg') || 'panel';
    var r = kind === 'circle' ? Math.min(w, h) / 2 : kind === 'pill' ? h / 2 : parseFloat(getComputedStyle(el).borderTopLeftRadius) || 20;
    var k = solid() ? 1 : K;
    var sig = w + 'x' + h + ':' + r + ':' + k.toFixed(2);
    if (el.__lgSig === sig) return;
    if (k >= 0.97) { el.removeAttribute('data-lg-f'); el.style.backdropFilter = ''; el.__lgSig = sig; return; }
    var fk = kind + sig, id = filters[fk] || (filters[fk] = filterFor(w, h, r, kind));   // 同尺寸的共用一個濾鏡
    el.setAttribute('data-lg-f', id);
    el.style.backdropFilter = 'url(#' + id + ')';
    el.__lgSig = sig;
  }
  function rebuildAll() { tracked = tracked.filter(function (el) { return el.isConnected; }); tracked.forEach(function (el) { el.__lgSig = ''; build(el); }); }
  function mount(root) {
    if (!REFRACT) return;
    (root || document).querySelectorAll('.lg[data-lg]').forEach(function (el) {
      if (el.parentElement && el.parentElement.closest('.lg')) return;   // 玻璃裡的玻璃不折射（CSS 給內層樣式）
      if (tracked.indexOf(el) < 0) { tracked.push(el); if (ro) ro.observe(el); }
      build(el);
    });
  }

  ['(prefers-reduced-transparency: reduce)', '(prefers-contrast: more)'].forEach(function (q) {
    try { matchMedia(q).addEventListener('change', apply); } catch (e) { /* 舊瀏覽器 */ }
  });
  window.addEventListener('storage', function (e) { if (e.key === KEY) { K = stored(); apply(); } });

  window.WarmthGlass = {
    refract: REFRACT,
    mount: mount,
    solid: solid,
    level: function (k) {
      if (k == null) return K;
      K = Math.max(0, Math.min(1, +k || 0));
      try { localStorage.setItem(KEY, JSON.stringify({ k: K })); } catch (e) { /* 略過 */ }
      clearTimeout(this._t);
      html.style.setProperty('--lg-k', (solid() ? 1 : K).toFixed(3));   // 樣式馬上跟；折射濾鏡等手停了再重算
      this._t = setTimeout(apply, 120);
      try { window.dispatchEvent(new CustomEvent('warmthglass:change', { detail: { k: K } })); } catch (e) { /* 略過 */ }
      return K;
    },
  };
  apply();
})();

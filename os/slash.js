/* 餘溫 WARMTH OS · 頁內斜切轉場（slash.js；動效庫 fx.js 是另一支，別搞混）
 *
 * 跟手機外殼換 App 時同一套「斜切色帶」：三道斜切色帶掃過，蓋住的瞬間換內容。
 *   WarmthFX.slash({ label:'沈硯', dir:1, hue:224, lite:false, mid:function(){ 換內容 } })
 *     dir  1＝往前（右→左）、-1＝返回（左→右）
 *     lite 只有色帶掠過、不整個蓋住（分頁切換這種小動作用）
 *     mid  畫面被蓋住的那一刻呼叫；使用者關了動態效果時會立刻呼叫、不播動畫
 */
(function (root) {
  'use strict';
  var CSS =
    '.wfx-slash{position:fixed;inset:0;z-index:2147482500;overflow:hidden;pointer-events:none;contain:strict}' +
    '.wfx-slash.rev{transform:scaleX(-1)}' +
    '.wfx-slash i{position:absolute;top:-12%;bottom:-12%;left:0;will-change:transform;transform:translate3d(115%,0,0) skewX(-17deg)}' +
    '.wfx-slash .a{width:200%;background:linear-gradient(100deg,#101A3C 0%,#0A1026 38%,#070B1C 100%);box-shadow:-3px 0 0 hsl(var(--fxh,220),78%,82%),-9px 0 0 hsla(var(--fxh,220),78%,82%,.28);animation:wfxA .66s cubic-bezier(.7,0,.2,1) forwards}' +
    '.wfx-slash .b{width:44%;background:linear-gradient(180deg,hsl(var(--fxh,220),80%,88%),hsl(var(--fxh,220),62%,72%));animation:wfxB .5s cubic-bezier(.6,0,.3,1) .05s forwards}' +
    '.wfx-slash .c{width:7%;background:#E8D6B0;animation:wfxB .46s cubic-bezier(.6,0,.3,1) .13s forwards}' +
    '.wfx-slash b{position:absolute;left:0;right:0;top:40%;text-align:center;white-space:nowrap;color:#fff;font:italic 900 56px/1 "Noto Sans TC","PingFang TC",-apple-system,system-ui,sans-serif;letter-spacing:.04em;' +
      'text-shadow:4px 4px 0 hsl(var(--fxh,220),58%,58%),-2px -2px 0 rgba(232,214,176,.85);opacity:0;transform:translate3d(46%,0,0) skewX(-12deg);animation:wfxT .66s cubic-bezier(.2,.9,.2,1) forwards}' +
    '.wfx-slash.rev b{transform:none;animation-name:wfxTr}' +
    '.wfx-slash.lite .a{display:none}.wfx-slash.lite .b{width:26%;opacity:.9}.wfx-slash.lite b{font-size:34px;top:44%;animation-duration:.46s}' +
    '@keyframes wfxA{0%{transform:translate3d(115%,0,0) skewX(-17deg)}38%,52%{transform:translate3d(-25%,0,0) skewX(-17deg)}100%{transform:translate3d(-165%,0,0) skewX(-17deg)}}' +
    '@keyframes wfxB{0%{transform:translate3d(330%,0,0) skewX(-17deg)}100%{transform:translate3d(-520%,0,0) skewX(-17deg)}}' +
    '@keyframes wfxT{0%{opacity:0;transform:translate3d(46%,0,0) skewX(-12deg)}30%{opacity:1;transform:translate3d(3%,0,0) skewX(-12deg)}58%{opacity:1;transform:translate3d(-3%,0,0) skewX(-12deg)}100%{opacity:0;transform:translate3d(-60%,0,0) skewX(-12deg)}}' +
    '@keyframes wfxTr{0%{opacity:0;transform:scaleX(-1) translate3d(-46%,0,0) skewX(-12deg)}30%{opacity:1;transform:scaleX(-1) translate3d(-3%,0,0) skewX(-12deg)}58%{opacity:1;transform:scaleX(-1) translate3d(3%,0,0) skewX(-12deg)}100%{opacity:0;transform:scaleX(-1) translate3d(60%,0,0) skewX(-12deg)}}';
  function still() {
    try { if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return true; } catch (e) { /* 略過 */ }
    return false;
  }
  function slash(o) {
    o = o || {};
    var doc = root.document, mid = typeof o.mid === 'function' ? o.mid : null;
    if (!doc || !doc.body || still()) { if (mid) mid(); return 0; }
    if (!doc.getElementById('wfx-css')) { var st = doc.createElement('style'); st.id = 'wfx-css'; st.textContent = CSS; doc.head.appendChild(st); }
    var el = doc.createElement('div');
    el.className = 'wfx-slash' + (o.dir < 0 ? ' rev' : '') + (o.lite ? ' lite' : '');
    el.setAttribute('aria-hidden', 'true');
    if (o.hue != null) el.style.setProperty('--fxh', String(+o.hue || 220));
    el.innerHTML = '<i class="a"></i><i class="b"></i><i class="c"></i><b></b>';
    el.lastChild.textContent = String(o.label || '');
    doc.body.appendChild(el);
    var cover = o.lite ? 120 : 250, total = o.lite ? 460 : 660;
    if (mid) setTimeout(function () { try { mid(); } catch (e) { /* 內容換失敗也要把色帶收掉 */ } }, cover);
    setTimeout(function () { try { el.remove(); } catch (e) { /* 略過 */ } }, total + 40);
    return total;
  }
  var API = { slash: slash };
  root.WarmthFX = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

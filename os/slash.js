/* 餘溫 WARMTH OS · 頁內光幕轉場（slash.js；動效庫 fx.js 是另一支，別搞混）
 *
 * 跟手機外殼換 App 時同一套「光幕」：一片深空藍的柔邊幕從側邊掠過，前緣帶一道細光和一顆星，蓋住的瞬間換內容。
 *   WarmthFX.slash({ label:'沈硯', dir:1, hue:224, lite:false, mid:function(){ 換內容 } })
 *     dir  1＝往前（右→左）、-1＝返回（左→右）
 *     hue  細光的色相（跟著角色或主題走）
 *     lite 只有一道細光掠過、不蓋住畫面（分頁切換這種小動作用）
 *     mid  畫面被蓋住的那一刻呼叫；使用者關了動態效果時會立刻呼叫、不播動畫
 */
(function (root) {
  'use strict';
  var CSS = '.wfx-slash { position: fixed; inset: 0; z-index: 2147482500; overflow: hidden; pointer-events: none; contain: strict; } .wfx-slash.rev { transform: scaleX(-1); } .wfx-slash i { position: absolute; display: block; will-change: transform; } .wfx-slash .a { top: 0; bottom: 0; left: 0; width: 240%; background: radial-gradient(34% 30% at 50% 42%, rgba(126, 146, 230, .2), rgba(126, 146, 230, 0) 70%), linear-gradient(90deg, rgba(8, 13, 30, 0) 0%, rgba(8, 13, 30, .55) 9%, rgba(9, 14, 32, .93) 17%, #0A1024 22%, #0A1024 78%, rgba(9, 14, 32, .93) 83%, rgba(8, 13, 30, .55) 91%, rgba(8, 13, 30, 0) 100%); transform: translate3d(42%, 0, 0); animation: wfxVeilA .66s cubic-bezier(.45, 0, .2, 1) forwards; } .wfx-slash .b, .wfx-slash .c { inset: 0; transform: translate3d(104%, 0, 0); } .wfx-slash .b { animation: wfxVeilB .3s cubic-bezier(.4, 0, .3, 1) forwards; } .wfx-slash .c { animation: wfxVeilB .34s cubic-bezier(.5, 0, .2, 1) .33s forwards; opacity: .75; } .wfx-slash .b::before, .wfx-slash .c::before { content: ""; position: absolute; top: 5%; bottom: 5%; left: 0; width: 1.5px; border-radius: 2px; background: linear-gradient(180deg, rgba(236, 241, 248, 0), #D1B991 18%, #F4F7FF 46%, hsl(var(--fxh, 215), 46%, 78%) 78%, rgba(236, 241, 248, 0)); box-shadow: 0 0 10px rgba(236, 241, 248, .75), 0 0 28px rgba(167, 184, 208, .5); } .wfx-slash .b::after { content: ""; position: absolute; left: -5.5px; top: 41%; width: 12px; height: 12px; background: #fff; clip-path: polygon(50% 0, 60% 40%, 100% 50%, 60% 60%, 50% 100%, 40% 60%, 0 50%, 40% 40%); filter: drop-shadow(0 0 5px rgba(255, 255, 255, .95)); } .wfx-slash b { position: absolute; left: 0; right: 0; top: 43%; text-align: center; white-space: nowrap; color: #ECF1F8; font: 600 23px / 1.2 "Cormorant Garamond", "Noto Serif TC", "Songti TC", "PingFang TC", serif; letter-spacing: .36em; text-indent: .36em; opacity: 0; transform: translate3d(0, 9px, 0); animation: wfxVeilT .66s ease forwards; } .wfx-slash b::after { content: ""; display: block; width: 34px; height: 1px; margin: 14px auto 0; background: linear-gradient(90deg, rgba(209, 185, 145, 0), #D1B991, rgba(209, 185, 145, 0)); } .wfx-slash.rev b { animation-name: wfxVeilTr; } .wfx-slash.lite .a, .wfx-slash.lite .c, .wfx-slash.lite b { display: none; } .wfx-slash.lite .b { animation-duration: .44s; } @keyframes wfxVeilA { 0% { transform: translate3d(42%, 0, 0); } 38%, 52% { transform: translate3d(-29.2%, 0, 0); } 100% { transform: translate3d(-100%, 0, 0); } } @keyframes wfxVeilB { 0% { transform: translate3d(104%, 0, 0); } 100% { transform: translate3d(-6%, 0, 0); } } @keyframes wfxVeilT { 0%, 22% { opacity: 0; transform: translate3d(0, 9px, 0); } 40%, 56% { opacity: 1; transform: translate3d(0, 0, 0); } 82%, 100% { opacity: 0; transform: translate3d(0, -5px, 0); } } @keyframes wfxVeilTr { 0%, 22% { opacity: 0; transform: scaleX(-1) translate3d(0, 9px, 0); } 40%, 56% { opacity: 1; transform: scaleX(-1) translate3d(0, 0, 0); } 82%, 100% { opacity: 0; transform: scaleX(-1) translate3d(0, -5px, 0); } } @media (prefers-reduced-motion: reduce) { .wfx-slash { display: none; } }';
  function still() {
    try { if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return true; } catch (e) { /* 略過 */ }
    try { var m = root.localStorage.getItem('warmth.fx.trans'); if (m === 'off' || m === 'classic') return true; } catch (e) { /* 略過 */ }   // 設定裡沒選光幕：頁內也不播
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
  var API = { slash: slash, veil: slash };
  root.WarmthFX = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

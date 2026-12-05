/* 徽章（目前只有新人見面禮送的「新人紀念徽章」badge-hello）
   - 擁有：後端 warmth_entitlements 的 sku（商城「我的」讀訂單時存到 localStorage 的 warmth.owned）。
   - 顯示：商城「我的 → 已擁有」按「顯示在個人頁」，存在 warmth.badge.show；個人頁（Me）名字旁邊會出現這枚徽章。
   - window.WarmthBadge：get(sku)、svg(sku, size)、owned(sku)、shown()、show(sku|null) */
(function () {
  'use strict';
  if (window.WarmthBadge) return;
  var KEY = 'warmth.badge.show';
  var LIST = {
    'badge-hello': { sku: 'badge-hello', name: '新人紀念徽章', desc: 'HELLO WARMTH · 新人見面禮', c1: '#F6E3B4', c2: '#C9A266', ink: '#5A3F12', mark: 'HELLO' }
  };
  function get(sku) { return LIST[sku] || null; }
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function owned(sku) { try { return (JSON.parse(ls('warmth.owned') || '[]') || []).indexOf(sku) >= 0; } catch (e) { return false; } }
  function shown() { var s = ls(KEY); return s && LIST[s] && owned(s) ? s : null; }
  function show(sku) {
    try { if (sku && LIST[sku]) localStorage.setItem(KEY, sku); else localStorage.removeItem(KEY); } catch (e) { /* 略過 */ }
    try { window.dispatchEvent(new CustomEvent('warmth-badge', { detail: { sku: sku || null } })); } catch (e) { /* 略過 */ }
  }
  // 圓形獎章：金色外圈、星芒、HELLO 字樣
  function svg(sku, size) {
    var b = LIST[sku]; if (!b) return '';
    var s = size || 24, id = 'wb' + Math.random().toString(36).slice(2, 7);
    return '<svg class="wb-svg" width="' + s + '" height="' + s + '" viewBox="0 0 48 48" role="img" aria-label="' + b.name + '">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + b.c1 + '"/><stop offset="1" stop-color="' + b.c2 + '"/></linearGradient></defs>' +
      '<circle cx="24" cy="24" r="22" fill="url(#' + id + ')"/><circle cx="24" cy="24" r="18.5" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.2"/>' +
      '<path d="M24 9.5l2.6 6.4 6.9.5-5.3 4.4 1.7 6.7L24 23.8l-5.9 3.7 1.7-6.7-5.3-4.4 6.9-.5z" fill="#fff" fill-opacity=".92"/>' +
      '<text x="24" y="37.5" text-anchor="middle" font-family="ui-sans-serif,system-ui,sans-serif" font-size="7.4" font-weight="800" letter-spacing=".6" fill="' + b.ink + '">' + b.mark + '</text></svg>';
  }
  window.WarmthBadge = { list: LIST, get: get, svg: svg, owned: owned, shown: shown, show: show };

  // 個人頁（Me）：名字旁邊放顯示中的徽章（畫面會重繪，所以一直看著）
  var page = (document.currentScript && document.currentScript.getAttribute('data-page')) || '';
  if (page !== 'Me') return;
  function place() {
    var sku = shown(), name = document.querySelector('[style*="700 20px/26px"]');
    var cur = document.querySelector('.wb-on-name');
    if (!sku || !name) { if (cur) cur.remove(); return; }
    if (cur && cur.parentNode === name && cur.getAttribute('data-sku') === sku) return;
    if (cur) cur.remove();
    var el = document.createElement('span');
    el.className = 'wb-on-name'; el.setAttribute('data-sku', sku); el.title = get(sku).name;
    el.style.cssText = 'display:inline-block;vertical-align:-4px;margin-left:6px;line-height:0';
    el.innerHTML = svg(sku, 22);
    name.appendChild(el);
  }
  var t = 0;
  function soon() { clearTimeout(t); t = setTimeout(place, 60); }
  function start() { place(); try { new MutationObserver(soon).observe(document.body, { childList: true, subtree: true }); } catch (e) { /* 略過 */ } }
  window.addEventListener('warmth-badge', soon);
  window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === 'warmth.owned') soon(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

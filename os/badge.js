/* 徽章（目前只有新人見面禮送的「新人紀念徽章」badge-hello）
   - 擁有：後端 warmth_entitlements 的 sku（商城「我的」讀訂單時存到 localStorage 的 warmth.owned）。
   - 顯示：商城「我的 → 已擁有」按「顯示在個人頁」，存在 warmth.badge.show；個人頁（Me）名字旁邊會出現這枚徽章。
   - window.WarmthBadge：get(sku)、svg(sku, size)、owned(sku)、shown()、show(sku|null) */
(function () {
  'use strict';
  if (window.WarmthBadge) return;
  var KEY = 'warmth.badge.show';
  var LIST = {
    'badge-hello': { sku: 'badge-hello', name: '新人紀念徽章', motif: '餘溫之心', desc: 'HELLO WARMTH · 新人見面禮', c1: '#F6E3B4', c2: '#C9A266', ink: '#5A3F12', mark: 'HELLO' }
  };
  function get(sku) { return LIST[sku] || null; }
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function owned(sku) { try { return (JSON.parse(ls('warmth.owned') || '[]') || []).indexOf(sku) >= 0; } catch (e) { return false; } }
  function shown() { var s = ls(KEY); return s && LIST[s] && owned(s) ? s : null; }
  function show(sku) {
    try { if (sku && LIST[sku]) localStorage.setItem(KEY, sku); else localStorage.removeItem(KEY); } catch (e) { /* 略過 */ }
    try { window.dispatchEvent(new CustomEvent('warmth-badge', { detail: { sku: sku || null } })); } catch (e) { /* 略過 */ }
  }
  // 新人紀念徽章「餘溫之心」：彩虹玻璃花邊外圈＋香檳金邊框＋深暮色玻璃球，裡面一顆發著餘溫的心、兩顆星光。
  // 小尺寸（< 28）只畫外圈、玻璃球和心；72 以上多一條「HELLO WARMTH」緞帶。
  function rosette(cx, cy, n, r1, r2) {
    var d = '', i, a, r;
    for (i = 0; i <= n * 2; i++) { a = Math.PI * i / n - Math.PI / 2; r = i % 2 ? r2 : r1; d += (i ? 'L' : 'M') + (cx + r * Math.cos(a)).toFixed(2) + ' ' + (cy + r * Math.sin(a)).toFixed(2); }
    return d + 'Z';
  }
  var ROSE = rosette(32, 32, 18, 31, 28.6);
  function svg(sku, size) {
    var b = LIST[sku]; if (!b) return '';
    var s = size || 24, u = 'wb' + Math.random().toString(36).slice(2, 7), id = function (k) { return u + k; }, url = function (k) { return 'url(#' + u + k + ')'; };
    var big = s >= 28, huge = s >= 72;
    return '<svg class="wb-svg" width="' + s + '" height="' + s + '" viewBox="0 0 64 64" role="img" aria-label="' + b.name + '">' +
      '<defs>' +
        '<linearGradient id="' + id('ir') + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE9B8"/><stop offset=".28" stop-color="#F9B9A6"/><stop offset=".52" stop-color="#D8B7F4"/><stop offset=".76" stop-color="#A8D9F6"/><stop offset="1" stop-color="#FFE3A6"/></linearGradient>' +
        '<linearGradient id="' + id('au') + '" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#FFF8E6"/><stop offset=".45" stop-color="#EBC783"/><stop offset="1" stop-color="#A9782F"/></linearGradient>' +
        '<radialGradient id="' + id('gl') + '" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#4B3C86"/><stop offset=".6" stop-color="#26215A"/><stop offset="1" stop-color="#151236"/></radialGradient>' +
        '<radialGradient id="' + id('em') + '" cx=".5" cy=".55" r=".5"><stop offset="0" stop-color="#FFB46E" stop-opacity=".75"/><stop offset="1" stop-color="#FF7A8A" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="' + id('ht') + '" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#FFF4DC"/><stop offset=".45" stop-color="#FFB86E"/><stop offset="1" stop-color="#EE5F86"/></radialGradient>' +
        '<linearGradient id="' + id('sh') + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
        (huge ? '<linearGradient id="' + id('rb') + '" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#E9789A"/><stop offset=".5" stop-color="#F49A86"/><stop offset="1" stop-color="#B98BE8"/></linearGradient>' : '') +
      '</defs>' +
      '<path d="' + ROSE + '" fill="' + url('ir') + '" stroke="' + url('ir') + '" stroke-width="1.6" stroke-linejoin="round"/>' +
      (big ? '<path d="' + ROSE + '" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width=".6" stroke-linejoin="round"/>' : '') +
      '<circle cx="32" cy="32" r="25.6" fill="' + url('au') + '"/>' +
      '<circle cx="32" cy="32" r="22.4" fill="' + url('gl') + '"/>' +
      (big ? '<circle cx="32" cy="32" r="22.4" fill="none" stroke="#2A1E06" stroke-opacity=".35" stroke-width=".8"/>' : '') +
      '<circle cx="32" cy="34" r="17" fill="' + url('em') + '"/>' +
      '<path d="M32 44.6c-.6 0-1.2-.2-1.7-.6-6.3-5-10.8-9-10.8-14.5 0-3.9 3-6.9 6.7-6.9 2.4 0 4.5 1.2 5.8 3.1 1.3-1.9 3.4-3.1 5.8-3.1 3.7 0 6.7 3 6.7 6.9 0 5.5-4.5 9.5-10.8 14.5-.5.4-1.1.6-1.7.6z" fill="' + url('ht') + '"/>' +
      (big ? '<ellipse cx="26.4" cy="27.6" rx="2.6" ry="1.6" transform="rotate(-35 26.4 27.6)" fill="#fff" fill-opacity=".75"/>' +
        '<path d="M44.5 17.5l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9z" fill="#FFF3D6"/>' +
        '<path d="M20.2 39.6l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5z" fill="#fff" fill-opacity=".85"/>' +
        '<circle cx="40.6" cy="42.4" r=".7" fill="#fff" fill-opacity=".7"/>' : '') +
      '<path d="M13.8 27.5A18.6 18.6 0 0 1 45.8 19.6a20 14 0 0 0-32 7.9z" fill="' + url('sh') + '"/>' +
      (huge ? '<path d="M7 47.6h50l-3.2 3.7 3.2 3.7H7l3.2-3.7z" fill="' + url('rb') + '"/><path d="M7 47.6h50" stroke="#fff" stroke-opacity=".55" stroke-width=".5"/>' +
        '<text x="32" y="52.9" text-anchor="middle" font-family="ui-sans-serif,system-ui,-apple-system,sans-serif" font-size="4" font-weight="800" letter-spacing=".5" fill="#fff">HELLO WARMTH</text>' : '') +
      '</svg>';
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

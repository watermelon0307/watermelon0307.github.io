/* 琴譜小組件（os/nocturne-widget.js；由 os/Home.dc.html 載入）
   Home owns placement. Removed and covered widgets must not scan unrelated DOM.
   顯示正在彈的（或最近聽的）那一首的一小節五線譜與那句歌詞，資料是 os/nocturne.js 的收藏；沒有就照實說還沒有。
   主畫面沒有放這個小組件時，譜的程式一個都不載。 */
(function () {
  'use strict';
  var here = document.currentScript && document.currentScript.src || '', BASE = here.replace(/[^/]*$/, ''), t = 0, ld = null;
  function css() {
    if (document.getElementById('wnc-css')) return; var s = document.createElement('style'); s.id = 'wnc-css';
    s.textContent = '.wnc{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;color:var(--wi,#27313D);font-family:var(--wk-sans,-apple-system,"PingFang TC",sans-serif)}.wnc-in{position:absolute;inset:0;display:flex;flex-direction:column;padding:12px 14px 12px}.wnc-h{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.wnc-h b{font:600 14px/1.35 var(--wk-serif,serif);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wnc-h small{flex:none;font:400 11px/1.3 var(--wk-sans,sans-serif);color:var(--ws,#5D6B7B)}.wnc-s{flex:1;min-height:0;position:relative;margin:2px 0}.wnc-s svg.ns{position:absolute;inset:0;width:100%;height:100%;overflow:visible;color:inherit}.wnc .hb,.wnc .no,.wnc .ly{display:none}.wnc-w{font:400 12.5px/1.35 var(--wk-serif,serif);color:var(--wi,#27313D);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-height:17px;text-align:center}.wnc[data-nc-size="s"] .wnc-in{padding:11px 11px}.wnc[data-nc-size="s"] .wnc-h small{display:none}.wnc-e{display:flex;flex-direction:column;justify-content:center;gap:5px;height:100%}.wnc-e svg{width:100%;height:30px;stroke:currentColor;opacity:.28;margin-bottom:4px}.wnc-e b{font:600 14px/1.4 var(--wk-serif,serif)}.wnc-e small{font:400 12px/1.5 var(--wk-sans,sans-serif);color:var(--ws,#5D6B7B)}';
    document.head.appendChild(s);
  }
  function load() {
    if (window.WarmthStaff) return Promise.resolve(); if (ld) return ld;
    var one = function (f) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = BASE + f; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); };
    ld = one('nocturne.js').then(function () { return one('nocturne-staff.js'); }); ld.catch(function () { ld = null; }); return ld;
  }
  function esc(v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function draw(el) {
    var N = window.WarmthNocturne, size = el.getAttribute('data-nc-size') === 'm' ? 'm' : 's', now = N.store.now(), L = N.store.list(), s = (now && N.store.get(now.id)) || L[0], live = !!(s && now && now.id === s.id && now.on && Date.now() - now.at < 15000);
    var key = s ? [s.id, s.title, s.bars.length, now && now.id === s.id ? now.bar : 0, live, size].join('|') : 'none|' + size; if (el.__k === key) return; el.__k = key;
    var box = el.querySelector('.wnc-in'); if (!box) { box = document.createElement('div'); box.className = 'wnc-in'; el.appendChild(box); }   // 只加自己的節點：el 由主畫面（React）管
    if (!s) { box.innerHTML = '<div class="wnc-e"><svg viewBox="0 0 160 30" preserveAspectRatio="none" aria-hidden="true"><path d="M0 3h160M0 9h160M0 15h160M0 21h160M0 27h160" stroke-width=".8"/></svg><b>還沒有琴譜</b><small>' + (size === 'm' ? '點開，請 TA 寫一首給你' : '請 TA 寫一首') + '</small></div>'; return; }
    var bar = Math.min(s.bars.length - 1, Math.max(0, now && now.id === s.id ? now.bar | 0 : 0)), n = Math.min(s.bars.length, size === 'm' ? 2 : 1), from = Math.max(0, Math.min(bar - bar % n, s.bars.length - n)), word = '';
    for (var i = bar; i >= 0 && !word; i--) word = s.bars[i].w; if (!word) word = s.words || '';
    var one = { fifths: s.fifths, beats: s.beats, bars: s.bars.map(function (b) { return { r: b.r, l: b.l, w: '', v: '' }; }) }, svg = window.WarmthStaff.render(one, size === 'm' ? 330 : 240, { from: from, to: from + n, per: n, melody: size === 'm' }).html.split('</svg>')[0] + '</svg>';
    box.innerHTML = '<div class="wnc-h"><b>' + esc(s.title) + '</b><small>' + (live ? '正在彈' : esc((s.byName || 'TA') + ' 寫的')) + '</small></div><div class="wnc-s">' + svg.replace(/viewBox="[^"]*"/, size === 'm' ? 'viewBox="-2 18 334 80"' : 'viewBox="-6 14 288 180"') + '</div><div class="wnc-w">' + esc(word) + '</div>';
    if (live) window.WarmthStaff.light(box, bar, -1);
  }
  function scan() {
    t = 0; var els = [].filter.call(document.querySelectorAll('.wnc[data-nc]'), function (e) { return !e.closest('x-dc'); }); if (!els.length) return;
    css(); load().then(function () { if (!active || window.WOS?.isCurrentProfile?.() === false) return; if (window.WarmthStaff && !document.getElementById('wnc-st')) { var s = document.createElement('style'); s.id = 'wnc-st'; s.textContent = window.WarmthStaff.CSS; document.head.insertBefore(s, document.getElementById('wnc-css')); } els.forEach(function (e) { if (e.isConnected) draw(e); }); }, function () { /* 載不到就留空，不影響主畫面 */ });
  }
  var observer, active = false;
  function later() { if (active && !t) t = setTimeout(scan, 90); }
  function storageChange(e) { if (!e.key || /nocturne/.test(e.key)) later(); }
  window.WarmthNocturneWidget = function (on) {
    if (active === on) return;
    active = on;
    if (!on) {
      if (observer) observer.disconnect();
      window.removeEventListener('storage', storageChange);
      document.removeEventListener('wos:shown', later);
      clearTimeout(t); t = 0;
      return;
    }
    try { observer = observer || new MutationObserver(later); observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-nc-size'] }); } catch (e) { /* 略過 */ }
    window.addEventListener('storage', storageChange);
    document.addEventListener('wos:shown', later);
    later();
  };
  if (!document.currentScript?.hasAttribute('data-wos-src')) window.WarmthNocturneWidget(true);
})();

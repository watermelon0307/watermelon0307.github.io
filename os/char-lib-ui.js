/* 餘溫 WARMTH OS · 聊天列表裡的「角色庫」入口
 * 入口：聊天列表上方「＋新角色」旁邊的「角色庫」。按下去打開角色庫 App 的「社群」分頁（Library.html#community）：
 * 瀏覽玩家上傳、經過審核的角色，上傳自己的角色、看「我的上傳」都在那裡（library-community.js、docs/community-library.md）。
 * 以前這裡是一個疊在聊天上的小角色庫（直接公開、不用審核），已經整個搬進角色庫 App。
 */
(function () {
  'use strict';
  if (window.__ywLibUI) return; window.__ywLibUI = true;
  var W = window.WOS || null;
  function T(k, zh) { try { return window.WarmthI18n && window.WarmthI18n.t ? window.WarmthI18n.t(k, zh) : zh; } catch (e) { return zh; } }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var LIB = 'M4 5.5h4v13H4zM10 5.5h4v13h-4zM16.2 6.2l3.6-1 3 12.6-3.6 1z';

  function css() {
    if (document.getElementById('ylb-css')) return;
    var s = document.createElement('style'); s.id = 'ylb-css';
    s.textContent = [
      '.ylb-entry{flex:none;width:64px;display:flex;flex-direction:column;align-items:center;gap:8px;font-size:12.5px;color:var(--c-ink-2,#AEBCDC);background:none;border:0;padding:0;cursor:pointer;font-family:inherit}',
      '.ylb-entry>span{width:60px;height:60px;border-radius:30px;display:flex;align-items:center;justify-content:center;color:var(--c-acc,#9FCAFF);background:linear-gradient(150deg,rgba(174,200,245,.22),rgba(205,181,138,.16));box-shadow:inset 0 0 0 1px rgba(232,237,246,.28),0 6px 18px rgba(9,14,25,.18)}',
      '.ylb-entry svg{fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}'
    ].join('');
    document.head.appendChild(s);
  }
  /** where：'community'（瀏覽）、'mine'（我的上傳）、'upload'（上傳我的角色） */
  function open(where) {
    var href = 'Library.html#' + (/^(mine|upload)$/.test(where || '') ? where : 'community');
    if (W && W.go) W.go(href); else location.href = href;
  }
  function close() { /* 舊的疊層已經拿掉，留著給舊呼叫用 */ }

  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('.ylb-entry') : null;
    if (!b) return;
    e.preventDefault(); open('community');
  });

  // ---------- 入口：聊天列表「＋新角色」旁邊 ----------
  function mount() {
    css();
    var rows = document.querySelectorAll('.ns');
    for (var k = 0; k < rows.length; k++) {
      var row = rows[k], first = row.firstElementChild;
      if (!first || !/新角色/.test(first.textContent || '')) continue;
      if (row.querySelector('.ylb-entry')) return true;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'ylb-entry';
      b.setAttribute('aria-label', T('lib.open', '打開角色庫的社群角色'));
      b.innerHTML = '<span><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="' + LIB + '"/></svg></span>' + esc(T('lib.title', '角色庫'));
      first.insertAdjacentElement('afterend', b);
      return true;
    }
    return false;
  }
  var tries = 0;
  (function wait() { if (!mount() && ++tries < 40) setTimeout(wait, 250); })();
  try { new MutationObserver(function () { if (!document.querySelector('.ylb-entry')) mount(); }).observe(document.body, { childList: true, subtree: true }); } catch (e) { /* 略過 */ }
  window.WarmthCharLibUI = { open: open, close: close };
})();

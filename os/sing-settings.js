/* 設定 › 連線與服務 › 唱歌服務（WARMTH OS · 2026-12-12）
   在「網易雲音樂」那一列下面加一列，點了打開 Sing.html（填網址、服務密碼、測試連線）。
   這一列只讀這台裝置的 warmth.sing.server 看「有沒有填好」，不連網路、不碰密碼內容。
   分類（連線與服務）在 settings-hub.js 的 BY_ID：sing → service。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt) return;
  var ICON = 'M12 4a2.8 2.8 0 0 1 2.8 2.8v4.4a2.8 2.8 0 0 1-5.6 0V6.8A2.8 2.8 0 0 1 12 4zM6.5 11a5.5 5.5 0 0 0 11 0M12 16.5V20M9 20h6';
  var CHEV = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--wk-ink-3)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"></path></svg>';

  function T(k, zh) { try { return window.WarmthI18n ? window.WarmthI18n.t(k, zh) : zh; } catch (e) { return zh; } }
  function sub() {
    var c = null; try { c = JSON.parse(localStorage.getItem('warmth.sing.server') || 'null'); } catch (e) { c = null; }
    if (c && c.url && c.token) {
      return T('set.ai.set', '已設定');
    }
    return T('set.sing.sub', '本機 GPU 部署');
  }
  function make() {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'row'; b.setAttribute('data-wos', 'sing');
    b.setAttribute('data-sh-keys', '唱歌 唱歌服務 翻唱 RVC sing cover');
    b.innerHTML = '<span class="tile"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="' + ICON + '"></path></svg></span>' +
      '<span style="flex:1;min-width:0"><span class="rt"></span><span class="rs"></span></span>' + CHEV;
    b.querySelector('.rt').textContent = T('set.sing', '唱歌服務');
    b.querySelector('.rs').textContent = sub();
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); W.go('Sing.html', b); });
    return b;
  }

  W.adapt('Settings', function () {
    var root = W.root(), sc = root && (root.querySelector('#stmain') || root.querySelector('.ns'));
    if (!sc || sc.__sing) return;
    sc.__sing = true;
    var tries = 0;
    (function put() {
      if (sc.querySelector('button.row[data-wos="sing"]')) return;
      // 接在「網易雲音樂」後面（adapters.js 加的那張卡片）；沒有的話接在「系統」卡片（AI 服務、萬物互聯那張）最後
      var at = sc.querySelector('button.row[data-wos="music"]'), card = at ? at.parentNode : null;
      if (!card) { var m = sc.querySelector('button.row[data-wos="mcp"]'); card = m ? m.parentNode : null; at = null; }
      if (!card) { if (++tries < 20) setTimeout(put, 150); return; }
      var dv = document.createElement('div'); dv.className = 'dv';
      var r = make();
      if (at) { card.insertBefore(dv, at.nextSibling); card.insertBefore(r, dv.nextSibling); }
      else { card.appendChild(dv); card.appendChild(r); }
    })();
    // 從 Sing.html 回來時更新「已設定」
    window.addEventListener('pageshow', function () { var r = sc.querySelector('button.row[data-wos="sing"] .rs'); if (r) r.textContent = sub(); });
    document.addEventListener('visibilitychange', function () { var r = sc.querySelector('button.row[data-wos="sing"] .rs'); if (r && !document.hidden) r.textContent = sub(); });
  });
})();

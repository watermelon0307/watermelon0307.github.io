// 第一個畫面出現前先套好主題，避免閃一下白色。其餘在 core/theme.mjs。
(function () {
  var s = {}, d = document.documentElement, q = new URLSearchParams(location.search);
  try { s = JSON.parse(localStorage.getItem('chizu.settings') || '{}') || {}; } catch (e) { /* 讀不到就用預設 */ }
  // Chromium 請鍵盤縮小可排版範圍。WebKit 不接受這個 viewport 參數，沿用 visualViewport。
  var viewport = document.querySelector('meta[name="viewport"]');
  if (viewport && 'virtualKeyboard' in navigator && !/interactive-widget/.test(viewport.content))
    viewport.content += ', interactive-widget=resizes-content';
  // 「自動」：在餘溫裡跟著餘溫的霧／夜，單獨打開時跟著系統
  if(d.hasAttribute('data-money')){
    window.addEventListener('beforeinstallprompt',function(ev){ev.preventDefault();window.czMoneyInstall=ev;});
    window.addEventListener('appinstalled',function(){delete window.czMoneyInstall;});
  }
  var night = function () { try { if (window.top !== window) return localStorage.getItem('warmth.ui.tone') === 'night'; } catch (e) { /* 跨網域嵌入 */ } return matchMedia('(prefers-color-scheme: dark)').matches; };
  var mode = s['theme.mode'] || 'auto', dark = mode === 'dark' || (mode === 'auto' && night());
  var id = (dark && s['theme.night']) || s['theme.id'] || 'origin', mine = (s['theme.mine'] || []).filter(function (t) { return t.id === id; })[0];
  if (id === 'midnight') dark = true;                                         // 午夜只有深色
  d.dataset.theme = id; d.dataset.mode = dark ? 'dark' : 'light';
  if (mine) for (var c in mine.k) d.style.setProperty('--k-' + c, mine.k[c]);
  ['icons', 'paper', 'turn', 'live', 'style', 'density', 'head'].forEach(function (k) { if (s['theme.' + k]) d.dataset[k] = s['theme.' + k]; });
  if (s['theme.motion'] === 'off') d.dataset.motion = 'off';
  if (s['theme.glass'] === false) d.dataset.glass = 'off'; if (s['theme.contrast']) d.dataset.contrast = 'more'; if (s['theme.dense']) d.dataset.density = 'compact';
  var r = s['theme.r'] != null ? s['theme.r'] : { sharp: 6, soft: 22 }[s['theme.round']]; if (r != null) d.style.setProperty('--r', r + 'px');
  if (s['theme.scale']) d.style.setProperty('--scale', s['theme.scale']);
  // 簡體：用餘溫共用的轉換，畫面上的字跟著換（語言和餘溫同一個設定）
  var l = ''; try { l = localStorage.getItem('warmth.lang') || ''; } catch (e) { /* 讀不到就看瀏覽器 */ }
  if (/^zh(-?(hans|cn|sg)|$)/i.test(l || (navigator.languages || [navigator.language])[0] || '')) { d.lang = 'zh-Hans'; var hs = document.createElement('script'); hs.src = '../yw-hans.js'; hs.async = false; document.head.appendChild(hs); }
  var v = s['theme.vars'] || {}; for (var k in v) if (/^--[\w-]+$/.test(k)) d.style.setProperty(k, v[k]);
  var solo = d.dataset.solo || q.get('solo'); if (solo && /^[\w-]+$/.test(solo)) { d.dataset.solo = solo; if (!location.hash) location.hash = '#/' + solo; }
  // 餘溫的捷徑會開啟一般芝芝頁面。只在直達錢包時提早請求需要的資源。
  if (/^#\/ledger(?:[/?]|$)/.test(location.hash)) {
    d.dataset.ledgerLaunch = '';
    if (!d.hasAttribute('data-money')) {
      ['module.mjs','view.mjs','style.css','chizu-cards.webp'].forEach(function (name) {
        var link = document.createElement('link');
        link.href = 'modules/ledger/' + name;
        if (name.endsWith('.mjs')) link.rel = 'modulepreload';
        else { link.rel = 'preload'; link.as = name.endsWith('.css') ? 'style' : 'image'; }
        document.head.appendChild(link);
      });
    }
    // WebKit 重新整理後可能沿用失敗的模組預載。重試時先更新同源入口的快取，
    // 成功後再從原網址重建模組圖，保留捷徑、分享參數與分頁。
    window.addEventListener('error', function (e) {
      if (e.target?.tagName !== 'SCRIPT' || e.target.src !== new URL('shell/main.mjs', location.href).href) return;
      var view = document.querySelector('#app > .le-start');
      if (!view) return;
      var entry = e.target.src;
      view.textContent = '小金庫尚未載入，請確認連線。';
      var again = document.createElement('button');
      again.type = 'button'; again.textContent = '重新載入';
      again.onclick = async function () {
        if (again.disabled) return;
        again.disabled = true; again.textContent = '正在重新連線…';
        var controller = new AbortController();
        var timeout = setTimeout(function () { controller.abort(); }, 15000);
        try {
          var response = await fetch(entry, { cache: 'reload', signal: controller.signal });
          if (!response.ok) throw Error();
          await response.arrayBuffer();
          location.reload();
        } catch (err) {
          again.disabled = false; again.textContent = '重新載入'; again.focus();
        } finally { clearTimeout(timeout); }
      };
      view.appendChild(again);
    }, true);
  }
  try { if (window.top !== window) d.dataset.framed = ''; } catch (e) { d.dataset.framed = ''; }
  // 太舊的瀏覽器：照實說，不要留一片空白
  if (!('noModule' in document.createElement('script')) || !window.indexedDB || !CSS.supports('color', 'color-mix(in srgb, red, blue)') || !CSS.supports('container-type', 'inline-size')) d.dataset.old = '';
})();

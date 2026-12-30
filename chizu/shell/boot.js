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
  // WebKit 可能在整頁重新載入時重用預載失敗的結果。記下失敗的連結，等使用者確認後再取。
  window.addEventListener('error', function (e) {
    var link = e.target;
    if (link?.tagName === 'LINK' && link.rel === 'modulepreload') link.dataset.czRetry = '';
  }, true);
  // 影像工具直達頁與芝芝共用入口。重新開啟其他分頁時也要從芝芝取檔。
  var imageEntry = d.hasAttribute('data-image-entry'), appPath = imageEntry ? '../chizu/' : '';
  // 在畫面載入前顯示即將開啟的工具。預取固定的模組，不帶入查詢內容或附件。
  var scanPage = /^#\/scan(?:[?]|$)/.test(location.hash);
  if (scanPage || (imageEntry && !location.hash)) {
    var stitch = (scanPage ? new URLSearchParams(location.hash.slice(7)) : q).get('tool') === 'stitch';
    var language = /^(en|ja|ko)\b/i.exec(l || navigator.language || '')?.[1].toLowerCase();
    var names = {en:['Image Tools','Long Stitch'],ja:['画像ツール','画像の連結'],ko:['이미지 도구','긴 이미지 연결']}[language] ||
      (d.lang === 'zh-Hans' ? ['影像工具','长图拼接'] : ['影像工具','長圖拼接']);
    document.addEventListener('readystatechange', function () {
      if (document.readyState !== 'interactive') return;
      var start = document.querySelector('#app > .le-start:not([data-failed])');
      if (start) {
        start.textContent = names[stitch ? 1 : 0];
        d.dataset.scanLaunch = '';
      }
    });
    // 直達頁在檢查舊版時先取回影像工具。一般進入芝芝的其他頁面不預載編輯器。
    var images = ['view', 'board', 'draft'];
    if (stitch) images.push('stitch/view', 'stitch/tools', 'stitch/viewport', 'stitch/layout', 'stitch/panels');
    images.forEach(function (name) {
      var hint = document.createElement('link');
      hint.rel = 'modulepreload';
      hint.href = appPath + 'modules/scan/' + name + '.mjs';
      document.head.appendChild(hint);
    });
  }
  // 只在直接打開備忘錄時提早取回這一頁。網址中的文字不進入資源請求。
  if (/^#\/notes\?/.test(location.hash) && new URLSearchParams(location.hash.slice(8)).get('view') === 'memo') {
    ['view','data','types','memo','memo-view','folders','tools'].forEach(function (name) {
      var hint = document.createElement('link');
      hint.rel = 'modulepreload';
      hint.href = appPath + 'modules/notes/' + name + '.mjs';
      document.head.appendChild(hint);
    });
  }
  // 餘溫的捷徑會開啟一般芝芝頁面。只在直達錢包時提早請求需要的資源。
  if (/^#\/ledger(?:[/?]|$)/.test(location.hash)) {
    d.dataset.ledgerLaunch = '';
    // 基本樣式已在前面，主程式還沒執行。提早載入小金庫和它引用的樣式，
    // 讓開啟提示可以先顯示。載入失敗時由 loadCSS 重新取一次。
    document.addEventListener('readystatechange', function () {
      if (document.readyState !== 'interactive') return;
      var css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = appPath + 'modules/ledger/style.css';
      css.dataset.czStyle = 'pending';
      css.onload = function () { css.dataset.czStyle = 'ready'; };
      css.onerror = function () { css.remove(); };
      document.head.appendChild(css);
    }, { once: true });
    // 頁面名稱只查白名單。帳戶、帳本編號和查詢字串不進入檔案網址。
    var page = location.hash.split('?')[0].split('/')[2] || '';
    var files = d.hasAttribute('data-money') ? [] : ['module.mjs','view.mjs'];
    // 共用畫面的直接相依項。瀏覽器不一定會沿著 modulepreload 找到下一層。
    files.push('data.mjs','home.mjs','form.mjs','capture.mjs');
    var detail = new Map([
      ['library','report-gallery'],['map','places'],['widgets','widget-gallery'],['usage','wallet-usage'],
      ['invoices','vouchers'],['giftcard','vouchers'],['bills','planned'],['income','planned'],
      ['forecast','year'],['match','bank-match'],['room','bank-room'],['acc','accounts'],['book','books']
    ]).get(page);
    if (['stats','budget','bank','accounts','credit','dues','review','fixed','journal','orders','funds','books',
      'items','costs','desk','rules','closing','recycle','audit','security'].includes(page)) detail = page;
    // 預載只提早抓檔。仍由錢包完成解鎖及權限檢查後才開啟頁面。
    if (detail) files.push(detail + '.mjs');
    if (['','bank','accounts','acc'].includes(page)) files.push('chizu-cards.webp');
    files.forEach(function (name) {
      var link = document.createElement('link');
      link.href = appPath + 'modules/ledger/' + name;
      if (name.endsWith('.mjs')) link.rel = 'modulepreload';
      else { link.rel = 'preload'; link.as = 'image'; }
      document.head.appendChild(link);
    });
  }
  // 只有入口的整份模組圖載入失敗才會走到這裡。功能頁已開啟後不重載，以免覆蓋正在編輯的內容。
  window.addEventListener('error', function (e) {
    if (e.target?.tagName !== 'SCRIPT' || e.target.src !== new URL(imageEntry ? './start.mjs' : 'shell/main.mjs', location.href).href) return;
    var view = document.querySelector('#app > .le-start');
    if (!view || d.hasAttribute('data-old') || view.hasAttribute('data-failed')) return;
    view.dataset.failed = '';
    var entry = e.target.src, root = new URL('../', entry).href;
    var key = /^(ja|ko|en)\b/i.exec(l || navigator.language || '')?.[1].toLowerCase();
    var wallet = d.hasAttribute('data-ledger-launch');
    var labels = {
      en: ["Couldn't open Chizu.", "Couldn't open Cheese Money.", 'Reload', 'Reconnecting…'],
      ja: ['チーズーを開けませんでした。', 'お財布を開けませんでした。', '再読み込み', '再接続中…'],
      ko: ['치즈를 열 수 없어요.', '지갑을 열 수 없어요.', '새로고침', '다시 연결 중…']
    }[key] || (d.lang === 'zh-Hans' ?
      ['芝芝尚未载入，请确认连接。', '小金库尚未载入，请确认连接。', '重新载入', '正在重新连接…'] :
      ['芝芝尚未載入，請確認連線。', '小金庫尚未載入，請確認連線。', '重新載入', '正在重新連線…']);
    view.textContent = labels[wallet ? 1 : 0];
    var again = document.createElement('button'), auto;
    again.type = 'button'; again.textContent = labels[2];
    view.appendChild(again);
    // 只重取這次載入時已經請求、確知暫時失敗的本站程式，不參考路由參數或使用者輸入。
    function missing() {
      var broken = new Set();
      for (var r of performance.getEntriesByType('resource')) {
        if (broken.size >= 4) break;
        if (![500,502,503,504].includes(r.responseStatus) || !r.name.startsWith(root)) continue;
        if (/^(?:vendor|core|shell|lang|modules)\/[\w/-]+\.mjs$/.test(r.name.slice(root.length))) broken.add(r.name);
      }
      return broken;
    }
    var visible = function () { return view.isConnected && !d.hasAttribute('data-ready'); };
    // WebKit 重新整理時可能沿用失敗的預載。先更新快取，取回後再從原網址載入。
    async function retry() {
      clearTimeout(auto);
      if (again.disabled || !visible()) return;
      again.disabled = true; again.textContent = labels[3];
      var controller = new AbortController();
      var timeout = setTimeout(function () { controller.abort(); }, 15000);
      try {
        var files = missing();
        files.add(entry);
        await Promise.all(Array.from(files, async function (url) {
          var response = await fetch(url, { cache: 'reload', signal: controller.signal, mode: 'same-origin' });
          if (!response.ok) throw Error();
          await response.arrayBuffer();
        }));
        if (visible()) location.reload();
      } catch (err) {
        controller.abort();
        again.disabled = false; again.textContent = labels[2]; again.focus();
      } finally { clearTimeout(timeout); }
    }
    again.onclick = retry;
    // 只在新開啟的頁面嘗試一次。重新整理、返回和離線都由使用者決定。
    if (performance.getEntriesByType('navigation')[0]?.type === 'navigate') {
      auto = setTimeout(function () {
        if (visible() && navigator.onLine && missing().size) retry();
      }, 800);
    }
  }, true);
  try { if (window.top !== window) d.dataset.framed = ''; } catch (e) { d.dataset.framed = ''; }
  // 太舊的瀏覽器：照實說，不要留一片空白
  if (!('noModule' in document.createElement('script')) || !window.indexedDB || !CSS.supports('color', 'color-mix(in srgb, red, blue)') || !CSS.supports('container-type', 'inline-size')) d.dataset.old = '';
})();

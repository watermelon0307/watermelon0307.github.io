/* 我的 App 的執行頁（os/MyApp.html#<id>）：讀出 APP 工坊存的 HTML，放進沙盒執行。存放與沙盒見 os/myapps.js。 */
(function () {
  'use strict';
  var W = window.WOS || {}, A = window.YWApps, $ = function (id) { return document.getElementById(id); };
  var revision = 0;
  var runner = null, cur = '', resetArm = false;
  function toast(t) { try { if (W.toast) W.toast(t); } catch (e) { /* 略過 */ } }
  function go(p) { try { if (W.go) W.go(p); else location.href = p; } catch (e) { location.href = p; } }
  function msg(t) { $('ma-msg').hidden = !t; $('ma-msgt').textContent = t || ''; }
  function menu(on) { $('ma-menu').hidden = !on; $('ma-more').setAttribute('aria-expanded', String(!!on)); }
  function load() {
    var id = decodeURIComponent(location.hash.replace(/^#/, '')), app = A.get(id);
    if (runner) { runner.stop(); runner = null; }
    const cycle=++revision;
    $('ma-stage').replaceChildren();
    $('ma-stage').classList.toggle('sdk',!!app?.sdk);
    $('ma').classList.toggle('sdk-active',!!app?.sdk);
    $('ma-stage').toggleAttribute('data-no-hans',!!app?.sdk);
    $('ma-name').toggleAttribute('data-no-hans',!!app?.sdk);
    $('ma-more').hidden=!!app?.sdk;
    $('ma-bug').hidden = true; menu(false); resetArm = false;
    cur = app ? id : '';
    if (!app) { $('ma-name').textContent = '我的 App'; document.title = '我的 App'; msg('找不到這個 App，可能已經刪掉了。'); return; }
    msg('');
    $('ma-name').textContent = app.name; document.title = app.name;
    $('ma-menu').querySelector('[data-m="home"]').textContent = app.home ? '從主畫面拿掉' : '放到主畫面';
    if (app.sdk) {
      $('ma-stage').textContent='SDK …';
      import('./developer/player.mjs').then(({launch})=>{
        if(cycle===revision)runner=launch($('ma-stage'),id);
      }).catch(()=>{if(cycle===revision)msg('無法載入 SDK。請重新開啟。');});
      return;
    }
    runner = A.run($('ma-stage'), app.html, {
      id: id, title: app.name,
      onError: function (m) { $('ma-bugt').textContent = '這個 App 出錯了：' + m + '。可以到 APP 工坊請 AI 修好。'; $('ma-bug').hidden = false; },
      onBlocked: function (u) { $('ma-bugt').textContent = '這個 App 想連網（' + (u || '外部網址') + '），已經擋掉了。'; $('ma-bug').hidden = false; }
    });
  }
  $('ma-back').addEventListener('click', function () { if (W.back) W.back(); else history.back(); });
  $('ma-more').addEventListener('click', function (e) { e.stopPropagation(); menu($('ma-menu').hidden); });
  document.addEventListener('click', function (e) { if (!e.target.closest('#ma-menu')) menu(false); });
  $('ma-menu').addEventListener('click', function (e) {
    var b = e.target.closest('[data-m]'); if (!b || !cur) return;
    var m = b.getAttribute('data-m'), app = A.meta(cur);
    if (m === 'edit') { menu(false); go('AppLab.html#edit=' + encodeURIComponent(cur)); }
    else if (m === 'home' && app) { A.patch(cur, { home: !app.home }); toast(app.home ? '已從主畫面拿掉' : '已放到主畫面'); b.textContent = app.home ? '放到主畫面' : '從主畫面拿掉'; menu(false); }
    else if (m === 'reload' && runner) { menu(false); runner.reload(); }
    else if (m === 'reset' && runner) {
      if (!resetArm) { resetArm = true; b.textContent = '再按一次：真的清掉'; return; }
      resetArm = false; b.textContent = '清掉這個 App 存的資料'; menu(false); runner.reset(); toast('已清掉這個 App 存的資料');
    }
  });
  $('ma-bugx').addEventListener('click', function () { $('ma-bug').hidden = true; });
  $('ma-lab').addEventListener('click', function () { go('AppLab.html#mine'); });
  window.addEventListener('hashchange', load);
  window.addEventListener('pagehide', function () { revision++; if (runner) runner.stop(); });
  window.addEventListener('pageshow',function(e){if(e.persisted)load();});
  load();
})();

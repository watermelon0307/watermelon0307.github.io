/* WARMTH OS bridge（每個 .dc.html 畫面最先載入）
   1. 把 390×844 的設計稿畫面等比縮放填滿任何手機（寬度對齊、高度延伸，底部列仍貼底）
   2. 提供 window.WOS：透過外層 App（同源 parent）呼叫真正的 /api 後端、事件、跳回舊介面
   3. 頁面自己的資料仍存在 localStorage 的 warmth.* 鍵；接上真資料的畫面由 adapters 負責
   單獨打開 os/Xxx.dc.html（沒有外層 App）時，WOS.live 為 false，畫面照原型模式運作。 */
(function () {
  'use strict';
  var script = document.currentScript;
  var PAGE = (script && script.getAttribute('data-page')) || (location.pathname.split('/').pop() || '').replace(/\.dc\.html$/, '');
  var DESIGN_W = 390, DESIGN_H = 844, MIN_H = 640;

  // ---------- 外層 App ----------
  var host = null;
  try { if (window.parent !== window && window.parent.WarmthOS && window.parent.location.origin === location.origin) host = window.parent.WarmthOS; } catch (e) { host = null; }

  // ---------- 等比縮放 ----------
  var root = null;
  function fit() {
    var W = window.innerWidth || DESIGN_W, H = window.innerHeight || DESIGN_H, s, h, x = 0;
    if (W >= 600) { // 平板／電腦：維持手機比例置中
      s = Math.min(W / DESIGN_W, H / DESIGN_H); h = DESIGN_H; x = (W - DESIGN_W * s) / 2;
    } else {
      s = W / DESIGN_W; h = H / s;
      if (h < MIN_H) { s = H / MIN_H; h = MIN_H; x = (W - DESIGN_W * s) / 2; }
    }
    var st = document.documentElement.style;
    st.setProperty('--wos-s', String(s));
    st.setProperty('--wos-h', h.toFixed(2) + 'px');
    st.setProperty('--wos-x', x.toFixed(2) + 'px');
    st.setProperty('--wos-vh', h.toFixed(2));
  }
  function findRoot() {
    if (root && root.isConnected) return root;
    var all = document.body ? document.body.querySelectorAll('div') : [];
    for (var i = 0; i < all.length && i < 400; i++) {
      var el = all[i];
      if (el.offsetWidth === DESIGN_W && el.offsetHeight === DESIGN_H) { root = el; break; }
    }
    // DC 執行環境外面還包了 #dc-root／.sc-host，往裡找到設計稿真正的根元素
    var guard = 0;
    while (root && guard++ < 6 && (root.id === 'dc-root' || root.classList.contains('sc-host'))) {
      var next = null;
      for (var c = root.firstElementChild; c; c = c.nextElementSibling) {
        if (c.tagName === 'DIV' && c.offsetWidth === DESIGN_W) { next = c; break; }
      }
      if (!next) break;
      root = next;
    }
    if (root && (root.id === 'dc-root' || root.classList.contains('sc-host'))) root = null; // 還沒畫好，等下一次
    if (!root) { var own = document.querySelector('body > div[data-wos-root]'); if (own) root = own; }
    if (root) {
      root.classList.add('wos-fit');
      try {
        var bg = getComputedStyle(root).backgroundColor;
        if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') document.documentElement.style.setProperty('--wos-bg', bg);
      } catch (e) {}
      fit();
      document.dispatchEvent(new CustomEvent('wos:mounted', { detail: { root: root } }));
      if (host && host.screenReady) try { host.screenReady(PAGE, document.title); } catch (e) {}
    }
    return root;
  }
  fit();
  window.addEventListener('resize', fit);
  var mo = new MutationObserver(function () { if (findRoot()) mo.disconnect(); });
  function watch() { if (!findRoot()) mo.observe(document.body, { childList: true, subtree: true }); }
  if (document.body) watch(); else document.addEventListener('DOMContentLoaded', watch);

  // 根元素的 class 會被 React 重新寫入（例如主畫面的 {{wall.cls}}），補回來
  setInterval(function () { if (root && root.isConnected && !root.classList.contains('wos-fit')) root.classList.add('wos-fit'); else if (root && !root.isConnected) { root = null; findRoot(); } }, 400);

  // ---------- 小提示 ----------
  var toastEl = null, toastT = 0;
  function toast(msg) {
    if (!document.body) return;
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'wos-toast'; document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600);
  }

  // ---------- 呼叫真後端 ----------
  function api(path, opts) {
    if (!host) return Promise.reject(new Error('offline'));
    opts = opts || {};
    var init = { method: opts.method || (opts.body !== undefined ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json' } };
    if (opts.body !== undefined) init.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    return host.fetch(path, init).then(function (res) {
      return res.text().then(function (txt) {
        var data = null; try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
        if (!res.ok) { var err = new Error((data && data.error) || ('HTTP ' + res.status)); err.status = res.status; err.data = data; throw err; }
        return data;
      });
    });
  }

  // 換頁時讓外殼淡出，避免看到半畫好的畫面
  window.addEventListener('pagehide', function () { if (host && host.navStart) try { host.navStart(); } catch (e) {} });

  // ---------- 畫面元件與資料轉接器 ----------
  // 每個 .dc.html 的 Component 建構時會呼叫 WOS.attach(this)；畫面第一次畫好後執行 adapters.js 裡登記的轉接器
  var inst = null, adapters = [], ranAdapters = false;
  function runAdapters() {
    if (ranAdapters || !inst) return;
    ranAdapters = true;
    adapters.forEach(function (fn) {
      try { fn(inst, window.WOS); } catch (e) { console.warn('[WOS] adapter failed', PAGE, e); }
    });
  }
  document.addEventListener('wos:mounted', function () { setTimeout(runAdapters, 0); });

  window.WOS = {
    /** 由各畫面的 Component 建構子呼叫 */
    attach: function (i) { if (!inst) inst = i; return true; },
    /** 登記轉接器：WOS.adapt('Home', function (inst, WOS) {...}) */
    adapt: function (page, fn) { if (page === PAGE && typeof fn === 'function') { adapters.push(fn); if (ranAdapters && inst) try { fn(inst, window.WOS); } catch (e) { console.warn(e); } } },
    instance: function () { return inst; },
    /** 重畫畫面（改了元件上的常數表之後用） */
    refresh: function () { if (inst && inst.setState) try { inst.setState({ __wosTick: Date.now() }); } catch (e) {} },
    page: PAGE,
    live: !!host,
    host: host,
    api: api,
    toast: toast,
    fit: fit,
    root: function () { return findRoot(); },
    /** 訂閱後端即時事件（message／typing／refresh…），回傳取消函式 */
    on: function (fn) { return host && host.subscribe ? host.subscribe(fn) : function () {}; },
    /** 跳到舊版 App 的某個路由（例：'#/chat/xxx'），外層會收起桌面 */
    openApp: function (route) { if (host && host.openApp) host.openApp(route); else toast('請從 /preview/ 打開完整 App'); },
    /** 改用舊介面（之後開 App 直接是舊介面，右下角可再回來） */
    classic: function () { if (host && host.classic) host.classic(); else toast('請從 /preview/ 打開完整 App'); },
    go: function (name) { location.href = name + '.dc.html'; }
  };
  document.dispatchEvent(new CustomEvent('wos:ready'));
})();

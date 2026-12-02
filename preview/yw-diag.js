/* 錯誤回報用的診斷資訊（外殼這一層）
 * 記下最近 20 個程式錯誤（外殼和各 App 的都算；各 App 的由 os/bridge.js 轉過來）、最近開過的畫面。
 * 使用者送出錯誤回報時，經他同意才附上 YWDiag.snapshot()：版本、裝置、畫面、最近的錯誤、用的是哪一家模型。
 * 不會附上：任何金鑰、聊天內容、角色資料、帳號密碼。
 */
(function () {
  'use strict';
  if (window.YWDiag) return;
  var KEY = 'warmth.diag.errors', list = [], pages = [];
  try { list = JSON.parse(sessionStorage.getItem(KEY) || '[]') || []; } catch (e) { list = []; }
  function clean(s, n) { return String(s == null ? '' : s).replace(/(sk|pk|rk|whsec|sb_secret)[-_][A-Za-z0-9_-]{8,}/g, '$1_…').replace(/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]').slice(0, n || 300); }
  function push(e) {
    if (!e || !e.m) return;
    var last = list[list.length - 1];
    if (last && last.m === e.m && Date.now() - last.t < 3000) { last.n = (last.n || 1) + 1; return; }   // 同一個錯誤一直跳：記一次就好
    list.push({ t: Date.now(), m: clean(e.m), s: clean(String(e.s || '').replace(location.origin, ''), 160), l: e.l || 0, p: clean(e.p || '', 30) });
    if (list.length > 20) list = list.slice(-20);
    try { sessionStorage.setItem(KEY, JSON.stringify(list)); } catch (er) { /* 略過 */ }
  }
  window.addEventListener('error', function (e) { push({ m: e.message || (e.error && e.error.message) || '資源載入失敗', s: e.filename || (e.target && (e.target.src || e.target.href)) || '', l: e.lineno, p: cur() }); }, true);
  window.addEventListener('unhandledrejection', function (e) { var r = e.reason; push({ m: 'Promise：' + (r && (r.message || r)) , s: r && r.stack ? String(r.stack).split('\n')[1] : '', p: cur() }); });
  function cur() { try { return (window.WarmthOS && window.WarmthOS.current) || ''; } catch (e) { return ''; } }
  // 最近開過的畫面（每 2 秒看一次）
  setInterval(function () { var c = cur(); if (c && pages[pages.length - 1] !== c) { pages.push(c); if (pages.length > 8) pages.shift(); } }, 2000);
  function snapshot() {
    var m = document.querySelector('meta[name="yw-build"]'), sc = window.screen || {};
    var s = {
      build: m ? m.getAttribute('content') : '', at: new Date().toISOString(), ua: navigator.userAgent, lang: navigator.language,
      screen: (sc.width || 0) + '×' + (sc.height || 0) + ' @' + (window.devicePixelRatio || 1), viewport: innerWidth + '×' + innerHeight,
      tz: (function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ''; } })(),
      standalone: !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true,
      online: navigator.onLine, page: cur(), pages: pages.slice(), errors: list.slice()
    };
    try { var O = window.YWOfficial; if (O) s.official = { base: !!O.base, signedIn: !!O.signedIn, usage: O.usage || null }; } catch (e) { /* 略過 */ }
    // 用的是哪一家模型（只記名稱、模型、網址的主機，不記金鑰）
    var prov = (window.WarmthOS && window.WarmthOS.fetch ? window.WarmthOS.fetch('/api/providers').then(function (r) { return r.json(); }) : Promise.resolve(null)).then(function (j) {
      if (!j || !j.providers) return null;
      var d = j.providers.filter(function (p) { return p.id === j.defaultId; })[0];
      return d ? { name: d.name, kind: d.kind, model: d.model, host: (function () { try { return new URL(d.baseUrl).host; } catch (e) { return ''; } })() } : { name: '還沒有設定' };
    }).catch(function () { return null; });
    return Promise.race([prov, new Promise(function (r) { setTimeout(function () { r(null); }, 1500); })]).then(function (p) { if (p) s.ai = p; return s; });
  }
  window.YWDiag = { push: push, snapshot: snapshot, get errors() { return list.slice(); } };
})();

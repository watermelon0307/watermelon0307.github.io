/* 錯誤回報用的診斷資訊（外殼這一層）
 * 記下最近 20 個程式錯誤（外殼和各 App 的都算；各 App 的由 os/bridge.js 轉過來）、最近開過的畫面。
 * 使用者送出錯誤回報時，經他同意才附上 YWDiag.snapshot()：版本、裝置、畫面、最近的錯誤、用的是哪一家模型。
 * 不會附上：任何金鑰、聊天內容、角色資料、帳號密碼。
 * 版本：網頁版本＝index.html 的 <meta name="yw-build">（跟 sw.js 的 VERSION 一樣，node tools/app-bundle/split.mjs --check 會擋）；
 *       App 版另外有 App 的建置編號（GitHub Actions 的第幾次建置＝發行版 android-bNN／ios-bNN 的 NN），向 Capacitor 的 App.getInfo() 問。
 *       YWDiag.build() → { web, app: { platform, build, version } | null, channel }；YWDiag.label(b) → { web: '網頁版本 …', app: 'App 第 NN 版（Android）' }。
 * CHANNEL：內測期間是 'beta'——設定的「內測版」標籤與最上面的回報列、第一次登入的內測歡迎卡（warmth-os.js）都看這個；正式上線改成 ''。
 */
(function () {
  'use strict';
  if (window.YWDiag) return;
  var CHANNEL = 'beta';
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
  // 版本：網頁＋（App 裡才有的）App 建置編號
  function web() { var m = document.querySelector('meta[name="yw-build"]'); return m ? m.getAttribute('content') || '' : ''; }
  var appP = null;
  function app() {
    if (appP) return appP;
    appP = new Promise(function (ok) {
      var C = window.Capacitor, pf = '', A = null, done = false;
      try { if (!C || typeof C.isNativePlatform !== 'function' || !C.isNativePlatform()) { ok(null); return; } pf = C.getPlatform(); A = C.Plugins && C.Plugins.App; } catch (e) { ok(null); return; }
      var end = function (i) { if (done) return; done = true; ok({ platform: pf, build: i && i.build != null ? String(i.build) : '', version: i && i.version != null ? String(i.version) : '' }); };
      if (!A || typeof A.getInfo !== 'function') { end(null); return; }
      setTimeout(function () { end(null); }, 1500);
      try { A.getInfo().then(end, function () { end(null); }); } catch (e) { end(null); }
    });
    return appP;
  }
  function build() { return app().then(function (a) { return { web: web(), app: a, channel: CHANNEL }; }); }
  function label(b) {
    var a = b && b.app, pn = a ? ({ android: 'Android', ios: 'iPhone' }[a.platform] || a.platform || '') : '';
    return { web: b && b.web ? '網頁版本 ' + b.web : '', app: a ? (a.build ? 'App 第 ' + a.build + ' 版（' + pn + '）' : pn + ' App') : '' };
  }
  // 回報「剛剛在哪個畫面」：最近開過的畫面（含現在這個），跳過 skip 裡的（例如設定、內測說明、錯誤回報本身）
  function lastPage(skip) {
    var l = pages.slice(), c = cur();
    if (c && l[l.length - 1] !== c) l.push(c);
    for (var i = l.length - 1; i >= 0; i--) if (!skip || skip.indexOf(l[i]) < 0) return l[i];
    return '';
  }
  function snapshot() {
    var sc = window.screen || {};
    var s = {
      build: web(), channel: CHANNEL, at: new Date().toISOString(), ua: navigator.userAgent, lang: navigator.language,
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
    return Promise.all([Promise.race([prov, new Promise(function (r) { setTimeout(function () { r(null); }, 1500); })]), app()]).then(function (r) {
      if (r[0]) s.ai = r[0];
      if (r[1]) s.app = r[1];   // App 版：{ platform: 'android'|'ios', build: 建置編號, version }
      return s;
    });
  }
  window.YWDiag = { push: push, snapshot: snapshot, build: build, label: label, lastPage: lastPage, channel: CHANNEL, get errors() { return list.slice(); }, get pages() { return pages.slice(); } };
})();

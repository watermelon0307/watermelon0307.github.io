/* 訪問人數（營運後台「訪問人數」分頁的資料來源）
   - 每台裝置第一次打開時產生一串隨機代號（localStorage 的 yowen_vid，所有身分共用），跟帳號、Email 都沒有關係。
   - 打開網頁／App 時送一次；在 App 裡打開各個頁面（os/*.html）時也送一次頁名（同一頁 30 秒內只算一次）。
   - 送的只有：隨機代號、頁名、網頁版／Android／iPhone／加到主畫面、第一次從哪個網站點進來（只有網域）、語言。
   - 不送：帳號、聊天、網址參數、裝置型號；伺服器也不存 IP。
   - 不送的情況：瀏覽器開了「不要追蹤」或「全球隱私控制」、自動化測試（navigator.webdriver）、本機開發（localhost，但 App 本身例外）。
   - 用 sendBeacon 送，不等回應、不擋畫面；失敗就算了。 */
(function () {
  'use strict';
  if (window.YWVisit) return;
  var W = window, N = navigator || {};
  var cfg = W.YOWEN_AUTH_CONFIG || {};
  var SB = String(cfg.supabaseUrl || '').replace(/\/+$/, '');
  var URL_HIT = SB ? SB + '/functions/v1/llm/hit' : '';
  var C = W.Capacitor, native = false;
  try { native = !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform()); } catch (e) { native = false; }
  var host = location.hostname;
  var off = !URL_HIT || N.webdriver || N.doNotTrack === '1' || W.doNotTrack === '1' || N.globalPrivacyControl === true ||
    location.protocol === 'file:' || (!native && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(host));
  W.YWVisit = { off: !!off, page: function () {} };
  if (off) return;

  function vid() {
    var k = 'yowen_vid', v = '';
    try { v = localStorage.getItem(k) || ''; } catch (e) { v = ''; }
    if (/^[a-z0-9]{16,40}$/.test(v)) return v;
    var a = new Uint8Array(12);
    try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); }
    v = Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    try { localStorage.setItem(k, v); } catch (e) { /* 存不了就每次都是新訪客 */ }
    return v;
  }
  function platform() {
    if (native) { try { var p = C.getPlatform(); if (p === 'android' || p === 'ios') return p; } catch (e) { /* 略過 */ } }
    try { if (N.standalone || (W.matchMedia && W.matchMedia('(display-mode: standalone)').matches)) return 'pwa'; } catch (e) { /* 略過 */ }
    return 'web';
  }
  function ref() {
    try {
      if (sessionStorage.getItem('yw.visit.ref')) return '';
      sessionStorage.setItem('yw.visit.ref', '1');
    } catch (e) { /* 略過 */ }
    try { var r = document.referrer ? new URL(document.referrer).hostname : ''; return r && r !== host ? r.replace(/^www\./, '') : ''; } catch (e) { return ''; }
  }
  var V = vid(), PF = platform(), LANG = String(N.language || '').slice(0, 16), recent = {};
  function send(page) {
    var now = Date.now();
    if (recent[page] && now - recent[page] < 30000) return;
    recent[page] = now;
    var body = JSON.stringify({ v: V, p: page, pf: PF, r: ref(), l: LANG });
    try {
      if (N.sendBeacon && N.sendBeacon(URL_HIT, new Blob([body], { type: 'text/plain;charset=UTF-8' }))) return;
    } catch (e) { /* 換 fetch */ }
    try { fetch(URL_HIT, { method: 'POST', body: body, mode: 'no-cors', keepalive: true, credentials: 'omit' }).catch(function () {}); } catch (e) { /* 算了 */ }
  }
  function nameOf(src) {
    var m = /\/os\/([A-Za-z0-9_-]+)(?:\.dc)?\.html/.exec(String(src || ''));
    return m ? m[1] : '';
  }
  W.YWVisit.page = function (p) { if (/^[A-Za-z0-9_.\/-]{1,60}$/.test(p)) send(p); };

  // 這一頁本身：首頁（App）或介紹頁
  var self = /\/intro\//.test(location.pathname) ? 'intro' : nameOf(location.pathname) || 'app';
  var go = function () { send(self); };
  if (document.readyState === 'complete') setTimeout(go, 1500); else W.addEventListener('load', function () { setTimeout(go, 1500); }, { once: true });

  // App 裡打開的頁面：視窗管理器把每個頁面放在 <iframe> 裡，看新加進來的 iframe 是哪一頁（不改視窗管理器本身）
  if (self !== 'app' || !W.MutationObserver) return;
  // 同一個 iframe 換成另一頁（或收起來之後重新載入）才再算；about:blank 不算
  var last = typeof WeakMap === 'function' ? new WeakMap() : null;
  function look(f) {
    if (!f || f.tagName !== 'IFRAME') return;
    var src = f.getAttribute('src') || '', n = nameOf(src);
    if (!n || (last && last.get(f) === src)) return;
    if (last) last.set(f, src);
    send(n);
  }
  new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.type === 'attributes') { look(m.target); continue; }
      for (var j = 0; j < m.addedNodes.length; j++) {
        var el = m.addedNodes[j];
        if (el.nodeType !== 1) continue;
        if (el.tagName === 'IFRAME') look(el);
        else if (el.getElementsByTagName) { var fs = el.getElementsByTagName('iframe'); for (var k = 0; k < fs.length; k++) look(fs[k]); }
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
})();

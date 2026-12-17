/* 共用的網易雲用戶端（WARMTH OS · 2026-12-17）—— window.YWNcmClient（頁面裡還沒有 YWNcm 時，也叫 window.YWNcm）
   以前只有音樂 App 的 adapter（os/adapters.js）會跟網易雲說話；之後的電台、音樂房、TA 手機的試聽也要用，所以抽成這一支。
   外殼的 window.YWNcm（yw-ncm.js，「WARMTH 一起聽」浮動面板）是另一個東西，只在外殼那一層；這一支只給 os/ 裡的頁面用。

   連到哪裡
   ・音樂伺服器的位址照舊讀 ncm_web/public-config.js 的 WARMTH_NCM_PUBLIC_CONFIG.apiBase（相對這一支的位置載入，跟以前 adapter 一樣）：
     github.io 上連擁有者家裡那台（Tailscale Funnel）；自架伺服器（deploy/server）回的是自己的 public-config.js，改走同網域的 /music 轉送，
     中國大陸的使用者走的就是那一條。這裡不寫死任何位址、不加新的網站。
   ・可選的 timeoutMs（1000–120000，預設 15000）：等多久沒回應就算連不上。

   登入
   ・網易雲的登入通行證只在這台裝置的 localStorage「warmth.ncm.auth」（yw-idn.js 會依身分分開），每次請求放在 X-NCM-Auth 標頭；
     不放在網址、不印到 console、不放進錯誤訊息。伺服器說通行證失效（authInvalid）就清掉，通知 onAuthInvalid 的監聽者。
   ・切換帳號／身分（yw:owner-leaving）時：還在路上的請求全部取消，之後不再寫入通行證（不會寫進下一個身分）。

   錯誤（一律是 Error，err.kind 分類，畫面直接顯示 err.message）
   ・offline：連不上、逾時、回應不是 JSON、閘道錯誤 → 訊息以「音樂來源暫時連不上」開頭；err.timeout 表示是逾時
   ・busy：伺服器說太頻繁（HTTP 429），err.status = 429
   ・http：伺服器回的錯誤（d.error 或其他 HTTP 狀態），err.status 照實
   ・abort：呼叫的人取消（opts.signal）或切換身分，err.name === 'AbortError'，畫面不用顯示
   失敗時就是失敗：不會改給別首歌、不會編一個結果。 */
(function () {
  'use strict';
  if (window.YWNcmClient) { if (!window.YWNcm) window.YWNcm = window.YWNcmClient; return; }
  var AUTH = 'warmth.ncm.auth';
  var OFFLINE = '音樂來源暫時連不上';
  var TIMEOUT = 15000, HEALTH_TIMEOUT = 8000, CFG_RETRY = 10000;
  var me = document.currentScript;
  var CONF_SRC = (function () {
    try { return new URL('../ncm_web/public-config.js', (me && me.src) || document.baseURI).href; } catch (e) { return '../ncm_web/public-config.js'; }
  })();

  var leaving = false, live = [], hooks = [];
  function current() { try { var I = window.YWIdn; return !I || typeof I.isCurrent !== 'function' || I.isCurrent(); } catch (e) { return true; } }
  function getAuth() { try { return localStorage.getItem(AUTH) || ''; } catch (e) { return ''; } }
  // 寫入只發生在掃碼登入成功、登出、伺服器說通行證失效；離開這個身分之後一律不寫
  function setAuth(v) {
    if (leaving || !current()) return false;
    try { if (v) localStorage.setItem(AUTH, v); else localStorage.removeItem(AUTH); return true; } catch (e) { return false; }
  }
  function onAuthInvalid(fn) { hooks.push(fn); return function () { hooks = hooks.filter(function (f) { return f !== fn; }); }; }

  // ---------- 設定：public-config.js ----------
  var apiBase = '', timeoutMs = TIMEOUT, cfgP = null, cfgFailAt = 0;
  function readCfg() {
    var c = window.WARMTH_NCM_PUBLIC_CONFIG;
    if (!c) return false;
    apiBase = String(c.apiBase || '').replace(/\/+$/, '');
    var t = +c.timeoutMs;
    timeoutMs = t >= 1000 && t <= 120000 ? t : TIMEOUT;
    return true;
  }
  function load(src) {
    return new Promise(function (ok) {
      var s = document.createElement('script'); s.src = src;
      s.onload = s.onerror = function () { ok(); };
      (document.head || document.documentElement).appendChild(s);
    });
  }
  // 載不到設定（斷線）不記住失敗：過一會兒的下一次呼叫再載一次
  function ready() {
    if (readCfg()) return Promise.resolve(apiBase);
    if (cfgP) return cfgP;
    if (cfgFailAt && Date.now() - cfgFailAt < CFG_RETRY) return Promise.resolve('');
    var p = cfgP = load(CONF_SRC).then(function () {
      if (cfgP === p) cfgP = null;
      if (readCfg()) return apiBase;
      cfgFailAt = Date.now();
      return '';
    });
    return p;
  }

  // ---------- 錯誤 ----------
  function fail(kind, msg, extra) {
    var e = new Error(msg);
    e.kind = kind; e.ncm = true;
    e.name = kind === 'abort' ? 'AbortError' : 'NcmError';
    if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
    if (e.status == null) e.status = 0;
    return e;
  }
  function offline(why, extra) { return fail('offline', OFFLINE + '（' + why + '），過一會兒再試一次', extra); }

  function qs(q) {
    return q ? '?' + Object.keys(q).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); }).join('&') : '';
  }
  function parse(r, txt, a) {
    var d = null;
    try { d = JSON.parse(txt); } catch (e) { d = null; }
    var obj = !!d && typeof d === 'object' && !Array.isArray(d);
    if (r.status === 429) throw fail('busy', (obj && d.error) || '音樂伺服器忙，等一下再試', { status: 429, retryAfter: 20 });
    if (!obj) {
      if (r.ok) throw offline('回應的格式不對，可能被網路攔下來了', { status: r.status });
      if (r.status === 502 || r.status === 503 || r.status === 504) throw offline('音樂伺服器沒有開，或網路不通', { status: r.status });
      throw fail('http', 'HTTP ' + r.status, { status: r.status });
    }
    if (!r.ok || d.error) throw fail('http', d.error || ('HTTP ' + r.status), { status: r.status });
    if (a && d.authInvalid && getAuth() === a) {   // 通行證失效（例如伺服器換了密鑰）：清掉，請重新登入
      setAuth('');
      hooks.slice().forEach(function (f) { try { f(); } catch (e) { /* 略過 */ } });
    }
    return d;
  }

  // ---------- 呼叫：call(路徑, 查詢, { timeout, signal, auth:false }) ----------
  function call(path, q, o) {
    o = o || {};
    return ready().then(function (base) {
      if (leaving) throw fail('abort', '已取消');
      if (o.signal && o.signal.aborted) throw fail('abort', '已取消');
      if (!base) throw offline('還沒拿到音樂伺服器的位址，可能是網路不通');
      var url = base + path + qs(q);
      var h = {}, a = o.auth === false ? '' : getAuth();
      if (a) h['X-NCM-Auth'] = a;
      var ms = o.timeout > 0 ? o.timeout : timeoutMs, timedOut = false;
      var ctl = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = setTimeout(function () { timedOut = true; if (ctl) ctl.abort(); }, ms);
      var outer = ctl && o.signal, onOuter = null;
      if (outer) { onOuter = function () { ctl.abort(); }; outer.addEventListener('abort', onOuter); }
      if (ctl) live.push(ctl);
      function done() {
        clearTimeout(timer);
        if (onOuter) outer.removeEventListener('abort', onOuter);
        var i = live.indexOf(ctl); if (i >= 0) live.splice(i, 1);
      }
      var init = { headers: h, credentials: 'omit', cache: 'no-store' };
      if (ctl) init.signal = ctl.signal;
      // 沒有 AbortController 的舊瀏覽器：照樣有逾時（晚到的回應丟掉）
      var race = new Promise(function (ok, no) {
        fetch(url, init).then(function (r) {
          return r.text().then(function (txt) { return parse(r, txt, a); });
        }).then(ok, no);
        if (!ctl) setTimeout(function () { no(new Error('timeout')); }, ms + 50);
      });
      return race.catch(function (e) {
        if (e && e.ncm) throw e;
        if (timedOut) throw offline('等了 ' + Math.round(ms / 1000) + ' 秒沒有回應', { timeout: true });
        if (leaving || (ctl && ctl.signal.aborted) || (e && e.name === 'AbortError')) throw fail('abort', '已取消');
        throw offline('音樂伺服器沒有回應');
      }).then(function (d) { done(); return d; }, function (e) { done(); throw e; });
    });
  }
  function abortAll() { live.slice().forEach(function (c) { try { c.abort(); } catch (e) { /* 略過 */ } }); }

  // ---------- 常用的三個 ----------
  function search(q, o) {
    o = o || {};
    var kw = String(q == null ? '' : q).trim();
    if (!kw) return Promise.resolve({ songs: [] });
    return call('/api/search', { q: kw, limit: o.limit || 20 }, o);
  }
  function playurl(id, o) {
    o = o || {};
    return call('/api/playurl', o.level ? { id: id, level: o.level } : { id: id }, o);
  }
  function lyric(id, o) { return call('/api/lyric', { id: id }, o); }

  // 連得上嗎（不帶登入通行證）：{ ok, kind?, message, rev? }；30 秒內問過就用上一次的答案
  var hc = null;
  function health(o) {
    o = o || {};
    if (!o.fresh && hc && Date.now() - hc.at < 30000) return Promise.resolve(hc.r);
    return call('/api/health', null, { timeout: o.timeout || HEALTH_TIMEOUT, auth: false, signal: o.signal }).then(function (d) {
      return d && d.ok ? { ok: true, rev: String(d.rev || ''), message: '' } : { ok: false, kind: 'offline', message: OFFLINE };
    }, function (e) {
      if (e.kind === 'abort') throw e;
      return { ok: false, kind: e.kind, message: e.message };
    }).then(function (r) { hc = { at: Date.now(), r: r }; return r; });
  }

  // 放不了的歌：只給歌名和這個連結（「在網易雲打開」），不換成別首
  function songUrl(id) { return 'https://music.163.com/song?id=' + encodeURIComponent(String(id == null ? '' : id).replace(/^-/, '')); }

  try {
    document.addEventListener('yw:owner-leaving', function () { leaving = true; abortAll(); });
  } catch (e) { /* 略過 */ }

  var api = Object.freeze({
    AUTH: AUTH, OFFLINE: OFFLINE,
    ready: ready,
    base: function () { return apiBase; },
    call: call, search: search, playurl: playurl, lyric: lyric, health: health,
    getAuth: getAuth, setAuth: setAuth, onAuthInvalid: onAuthInvalid,
    abortAll: abortAll, songUrl: songUrl,
    isOffline: function (e) { return !!e && e.kind === 'offline'; }
  });
  window.YWNcmClient = api;
  if (!window.YWNcm) window.YWNcm = api;
})();

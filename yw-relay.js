/* 餘溫 WARMTH · 自訂中轉站的保險絲（window.ywFx）
 *
 * 「設定 → 中轉站」填自己的網址時，瀏覽器是直接打過去的。
 * 但大部分中轉站不開跨網域（CORS）——有的只允許它自家的網站——瀏覽器會在真的送出前就擋下來，
 * Safari 丟一句「Load failed」，看起來像網址或金鑰填錯了，其實兩個都沒錯。
 *
 * ywFx 先照舊直接打。只有在那一下是「網路／CORS 層的失敗」（fetch 丟 TypeError，連狀態碼都沒有）時，
 * 才改走自己的 Supabase 函式 relay 轉一手——伺服器對伺服器沒有 CORS 這回事。
 * 某個網域一旦確定要走轉送就記住 15 分鐘，之後直接走，不用每次都先失敗一次；時間到了再直接試一次。
 * （以前是整段使用期間都記住。但網路連續晃兩下也會被當成 CORS：記住之後再也不會直接打，
 *  經過 relay 多出來的登入、次數與時間限制就一直跟著。）
 * 餘溫自己的後端（官方模型）不走 relay：它本來就允許這個網站直接呼叫，轉一手反而帶不到登入憑證，只會一直回「要先登入」。
 *
 * 不改變行為的地方：狀態碼、內容、串流（SSE）都原樣回來，打字機效果照舊；
 * 中途取消（AbortController）照樣取消；金鑰只是換一個標頭帶過去，函式不會記錄它。
 * relay 函式沒部署的話，會回一句看得懂的話，而不是「Load failed」。
 * 偶爾斷一下（12/10）：iPad 切到背景、螢幕鎖起來、網路晃一下，fetch 也會丟同一種 TypeError。
 * 以前這一下就直接改走 relay，而且整段使用期間都記住「這個網域要轉送」；relay 也晃到的話，畫面就說「連不上這家服務商」。
 * 現在：先等畫面回到前面，再直接重打一次；第二次也失敗才當作 CORS 改走 relay，relay 本身也多給一次機會。
 * 等重打的這一段會在請求的 signal 上發 yw-hold、重新送出時發 yw-go：index.app.js 的 ywWait（等服務商開始回應的 120 秒上限）
 * 聽到就暫停／重新計時。不然人還沒回來就先逾時，這裡的重打永遠等不到。
 * relay 只給登入的帳號用（2026-12-09 審計 H2）：沒登入或登入過期時，relay 回 401 並帶 X-Warmth-Relay-Error: login，
 * 這裡把它講清楚（要重新登入），不讓人以為是中轉站的金鑰錯了。
 */
(function () {
  'use strict';
  var KEY = 'warmth.relay.need';
  var need = {};
  try { need = JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; } catch (e) { need = {}; }
  var save = function () { try { sessionStorage.setItem(KEY, JSON.stringify(need)); } catch (e) { /* 略過 */ } };

  function conf() {
    var a = null;
    try { a = window.top !== window && window.top.YOWEN_AUTH_CONFIG ? window.top.YOWEN_AUTH_CONFIG : null; } catch (e) { a = null; }
    a = a || window.YOWEN_AUTH_CONFIG;
    if (!a || !a.supabaseUrl) return null;
    return { url: String(a.supabaseUrl).replace(/\/+$/, '') + '/functions/v1/relay', key: String(a.supabasePublishableKey || a.supabaseAnonKey || '') };
  }
  // 登入憑證：先跟外殼的 YowenID 要（快過期時 Supabase 會自己換新的）；拿不到才讀存著的那份，而且過期的不用。
  // 以前直接讀存著的那份：登入憑證一小時就過期，App 還沒換新的時候 Supabase 會回「Invalid JWT」，
  // 畫面就變成「relay 還沒部署／連不上」，看起來像中轉站的金鑰壞了，其實金鑰沒問題。
  function stored() {
    try {
      var j = JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null');
      var t = (j && (j.access_token || (j.currentSession && j.currentSession.access_token))) || '';
      if (!t) return '';
      var exp = 0;
      try { exp = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp || 0; } catch (e) { exp = 0; }
      return exp && exp * 1000 < Date.now() + 30000 ? '' : t;
    } catch (e) { return ''; }
  }
  function token() {
    var Y = null;
    try { Y = (window.top !== window && window.top.YowenID) || window.YowenID; } catch (e) { Y = window.YowenID; }
    if (!Y || typeof Y.accessToken !== 'function') return Promise.resolve(stored());
    return Promise.race([
      Promise.resolve().then(function () { return Y.accessToken(); }).then(function (t) { return t || stored(); }, stored),
      new Promise(function (r) { setTimeout(function () { r(stored()); }, 4000); })
    ]);
  }
  // 畫面在背景時（iPad 切走、鎖螢幕）先等回到前面再重試；最多等 10 分鐘，使用者按停止就不等
  function visible(sig) {
    if (typeof document === 'undefined' || !document.hidden) return Promise.resolve();   // 沒有畫面的地方（測試、Worker）：不用等
    return new Promise(function (res, rej) {
      var done = function (ok) { document.removeEventListener('visibilitychange', on); clearTimeout(t); if (sig) sig.removeEventListener('abort', ab); ok ? res() : rej(new DOMException('Aborted', 'AbortError')); };
      var on = function () { if (!document.hidden) done(true); };
      var ab = function () { done(false); };
      var t = setTimeout(function () { done(true); }, 600000);
      document.addEventListener('visibilitychange', on);
      if (sig) sig.addEventListener('abort', ab, { once: true });
    });
  }
  function pause(ms, sig) {
    return new Promise(function (res, rej) {
      var t = setTimeout(function () { if (sig) sig.removeEventListener('abort', ab); res(); }, ms);
      var ab = function () { clearTimeout(t); rej(new DOMException('Aborted', 'AbortError')); };
      if (sig) { if (sig.aborted) { ab(); return; } sig.addEventListener('abort', ab, { once: true }); }
    });
  }
  // 告訴等回應的那一方（index.app.js 的 ywWait）：現在手上沒有送出去的請求（等畫面回來、隔一下再試），先別算逾時；重新送出時再開始算
  function tell(sig, type) { try { if (sig && typeof Event === 'function') sig.dispatchEvent(new Event(type)); } catch (e) { /* 沒有 Event 的環境：照舊 */ } }
  function hostOf(u) { try { return new URL(u, location.href).host; } catch (e) { return ''; } }

  var SKIP = { authorization: 1, 'content-type': 1, accept: 1, 'content-length': 1 };
  function viaRelay(url, init) {
    var f = conf();
    if (!f) return null;
    init = init || {};
    var m = String(init.method || 'GET').toUpperCase();
    var src = new Headers(init.headers || {});
    var h = new Headers();
    h.set('X-Relay-To', String(url));
    h.set('X-Relay-Method', m);
    var auth = src.get('authorization'); if (auth) h.set('X-Relay-Key', auth);
    var ct = src.get('content-type'); if (ct) h.set('Content-Type', ct);
    h.set('Accept', src.get('accept') || 'application/json');
    var extra = {}, any = false;
    src.forEach(function (v, k) { if (!SKIP[String(k).toLowerCase()]) { extra[k] = v; any = true; } });
    if (any) h.set('X-Relay-H', JSON.stringify(extra));
    if (f.key) h.set('apikey', f.key);
    var send = function (tok) {
      if (f.key || tok) h.set('Authorization', 'Bearer ' + (tok || f.key));
      return fetch(f.url, {
        method: m === 'GET' ? 'GET' : 'POST',
        headers: h,
        body: m === 'GET' ? undefined : init.body,
        signal: init.signal
      });
    };
    var sendRetry = function (tok) {
      return send(tok).catch(function (e) {
        if (init.signal && init.signal.aborted) throw e;
        tell(init.signal, 'yw-hold');
        return pause(1200, init.signal).then(function () { return visible(init.signal); }).then(function () { tell(init.signal, 'yw-go'); return send(tok); });
      });
    };
    return token().then(function (tok) {
      return sendRetry(tok).then(function (r) {
        // Supabase 擋下的是登入憑證（沒有 x-warmth-relay，代表沒進到 relay）：改用網站的公開金鑰再試一次
        if (tok && f.key && (r.status === 401 || r.status === 403) && !r.headers.get('x-warmth-relay')) return send('');
        return r;
      });
    }).catch(function (e) {
      // relay 本身也連不上（多半是還沒部署：Supabase 回的 404 沒有跨網域標頭，Safari 一樣只說「Load failed」）
      if (init.signal && init.signal.aborted) throw e;
      var e2 = new Error('這個中轉站只允許它自己的網站直接呼叫（CORS），要靠餘溫的「relay」小函式轉一手，但現在連不上 relay。檢查網路後再試一次；一直這樣的話，確認 supabase/functions/relay 有部署。');
      e2.ywRelay = 'unreachable';
      throw e2;
    }).then(function (r) {
      if (!r.headers.get('x-warmth-relay')) {
        var e;
        if (r.status === 401 || r.status === 403) {
          e = new Error('這個中轉站要經過餘溫的 relay 轉一手，但登入已經過期，relay 不讓過。重新整理或重新登入之後再試一次（中轉站的金鑰不用改）。');
          e.ywRelay = 'auth';
        } else if (r.status === 429 || r.status === 408 || r.status >= 500) {
          // 閘道可能先於 relay 回應。保留狀態，不自動重送可能已執行的請求。
          var kind = r.status === 429 ? 'rate' : r.status === 408 || r.status === 504 ? 'timeout' : 'server';
          var msg = { rate: '餘溫轉送服務目前限制請求頻率', timeout: '餘溫轉送服務回應逾時', server: '餘溫轉送服務暫時無法使用' };
          e = new Error(msg[kind] + '，請稍後再試。');
          e.status = r.status;
          e.ywRelay = kind;
        } else if (r.status !== 404) {
          e = new Error('無法確認餘溫轉送服務的回應，請檢查連線後再試。');
          e.status = r.status;
          e.ywRelay = 'unreachable';
        } else {
          e = new Error('這個中轉站不讓瀏覽器直接呼叫（CORS），而餘溫的「relay」小函式還沒部署，所以繞不過去。請部署 supabase/functions/relay，或換一個允許 ' + location.origin + ' 的中轉站。');
          e.ywRelay = 'missing';
        }
        throw e;
      }
      // relay 自己擋下的（不是中轉站回的）：沒登入要講清楚
      if (r.headers.get('x-warmth-relay-error') === 'login') {
        var e5 = new Error('這個中轉站要經過餘溫的 relay 轉一手，relay 只給登入的帳號用。請先登入（或重新登入）餘溫帳號再試一次；中轉站的金鑰不用改。');
        e5.ywRelay = 'auth';
        throw e5;
      }
      return r;
    });
  }

  var TTL = 15 * 60 * 1000;
  // 記的是「什麼時候確定要走轉送」。舊版存的 1 當作已經過期：之前被記住的網域會自己恢復。
  function needs(host) { var t = +need[host] || 0; return t > 1 && Date.now() - t < TTL; }
  function own(url) {
    var f = conf();
    try { return !!f && new URL(url, location.href).host === new URL(f.url).host; } catch (e) { return false; }
  }
  window.ywFx = function ywFx(url, init) {
    var host = hostOf(url), self = own(url);
    if (host && !self && needs(host)) {
      var pre = viaRelay(url, init);
      if (pre) return pre;
    }
    var sig = init && init.signal;
    return fetch(url, init).catch(function (e) {
      if (sig && sig.aborted) throw e;
      if (!(e instanceof TypeError)) throw e;          // 有狀態碼的錯誤是真的 API 錯誤，不要蓋掉
      // 可能只是斷一下（切到背景、網路晃）：等畫面回來、隔一秒，直接再打一次；成功就不用改走 relay
      tell(sig, 'yw-hold');
      return pause(800, sig).then(function () { return visible(sig); }).then(function () { tell(sig, 'yw-go'); return fetch(url, init); }).catch(function (e2) {
        if (sig && sig.aborted) throw e2;
        if (!(e2 instanceof TypeError) || self) throw e2;   // 自己的後端：照實回報連不上，不改走 relay
        return null;
      });
    }).then(function (r) {
      if (r) return r;
      var p = viaRelay(url, init);
      if (!p) {
        var e3 = new Error('這個中轉站不讓瀏覽器直接呼叫（CORS），要經過餘溫的 relay 轉一手，但這一頁讀不到登入設定。重新整理、確認已登入後再試一次。');
        e3.ywRelay = 'noconf';
        throw e3;
      }
      return p.then(function (r) {
        // relay 自己擋下的（網址不允許、次數用完）不代表這個網域要走轉送：不記
        if (host && !r.headers.get('x-warmth-relay-error')) { need[host] = Date.now(); save(); }
        return r;
      });
    });
  };
  // 測試與診斷用
  window.ywFx.need = need;
  window.ywFx.viaRelay = viaRelay;
})();

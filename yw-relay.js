/* 餘溫 WARMTH · 自訂中轉站（window.ywFx）
 *
 * 瀏覽器的 TypeError 無法區分跨網域阻擋、送出前斷線和上游已收件但回程中斷。
 * 讀取模型清單（GET）才自動重試及改走 relay。讀取成功後在此分頁記住轉送路線。
 * 生成、向量化、圖片等付費操作只有一次傳送機會。走直連或已確認的 relay，
 * 收不到回應就保留未確認狀態，不在另一條路線重送。官方模型另有身分及收據核對。
 */
(function () {
  'use strict';
  var KEY = 'warmth.relay.need';
  var need = Object.create(null);
  try {
    var routes = JSON.parse(sessionStorage.getItem(KEY) || '{}');
    if (routes && typeof routes === 'object') Object.keys(routes).forEach(function (host) {
      if (routes[host] === 1) need[host] = 1;
    });
  } catch (e) { /* 無法讀取時先用直連 */ }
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
  function session() {
    try {
      var raw = JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null');
      var auth = raw?.currentSession || raw;
      return { uid: auth?.user?.id || '', token: auth?.access_token || '' };
    } catch (e) { return { uid: '', token: '' }; }
  }
  // 一個頁面只屬於一個帳號與身分。收到切換通知時，連已回傳標頭、仍在讀取的串流也要停止。
  var leaving = null;
  if (typeof document !== 'undefined' && document.addEventListener && typeof AbortController !== 'undefined') {
    var lifetime = new AbortController();
    leaving = lifetime.signal;
    document.addEventListener('yw:owner-leaving', function () { lifetime.abort(); }, { once: true });
  }
  function owned(init) {
    if (!leaving || init?.signal === leaving) return init;
    if (!init?.signal) return Object.assign({}, init, { signal: leaving });
    // 舊版引擎保留原有的取消功能及送出前後身分檢查，避免在每個請求留下常駐監聽。
    if (typeof AbortSignal === 'undefined' || typeof AbortSignal.any !== 'function') return init;
    return Object.assign({}, init, { signal: AbortSignal.any([init.signal, leaving]) });
  }
  function current(owner, live = session()) {
    if (leaving?.aborted || window.YWIdn?.isCurrent?.() === false) return false;
    return owner.uid || live.uid ? owner.uid === live.uid : owner.token === live.token;
  }
  function changed() {
    var e = new Error('登入帳號已變更，這次操作已停止。');
    e.ywRelay = 'account';
    return e;
  }
  // 換證或等待網路期間，原本的請求不得借用另一個帳號。晚到的回應也不交給新帳號。
  function dispatch(url, init, owner, token) {
    var live = session();
    if (!current(owner, live) || (token && live.token && live.token !== token)) return Promise.reject(changed());
    if (init?.signal?.aborted) return Promise.reject(new DOMException('Aborted','AbortError'));
    return fetch(url,init).then(function (response) {
      var active = current(owner);
      // 已知的拒絕保留 HTTP 狀態給上層判斷。停止後不交付成功內容。
      if (active && (!response.ok || !init?.signal?.aborted)) return response;
      response.body?.cancel().catch(function () {});
      if (!active) throw changed();
      throw new DOMException('Aborted','AbortError');
    }, function (e) {
      if (!current(owner)) throw changed();
      throw e;
    });
  }
  function stored() {
    try {
      var t = session().token;
      if (!t) return '';
      var exp = 0;
      try { exp = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp || 0; } catch (e) { exp = 0; }
      return exp && exp * 1000 < Date.now() + 30000 ? '' : t;
    } catch (e) { return ''; }
  }
  function token(sig) {
    if (sig?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
    var Y = null;
    try { Y = (window.top !== window && window.top.YowenID) || window.YowenID; } catch (e) { Y = window.YowenID; }
    if (!Y || typeof Y.accessToken !== 'function') return Promise.resolve(stored());
    var timer, abort;
    var bounded = new Promise(function (resolve, reject) {
      timer = setTimeout(function () { resolve(stored()); }, 4000);
      abort = function () { reject(new DOMException('Aborted', 'AbortError')); };
      sig?.addEventListener('abort', abort, { once: true });
    });
    var refresh = Promise.resolve().then(function () { return sig?.aborted ? '' : Y.accessToken(); })
      .then(function (t) { return t || stored(); }, stored);
    return Promise.race([refresh, bounded]).finally(function () {
      clearTimeout(timer);
      sig?.removeEventListener('abort', abort);
    });
  }
  // 畫面在背景時（iPad 切走、鎖螢幕）先等回到前面再重試；最多等 10 分鐘，使用者按停止就不等
  function visible(sig) {
    if (sig?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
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
  function hostOf(u) { try { return new URL(u, location.href).host; } catch (e) { return ''; } }

  // 每次傳送只產生一次。若瀏覽器在連線重置後重送相同 HTTP 請求，
  // 伺服器看到的仍是同一個識別碼。這裡不使用帳號、對話編號或提示內容。
  function dispatchId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    if (!window.crypto?.getRandomValues) throw new Error('無法建立傳送識別碼，請先檢查瀏覽器是否支援安全亂數。');
    var bytes = window.crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    return Array.from(bytes, function (v,i) {
      return ([4,6,8,10].includes(i) ? '-' : '') + v.toString(16).padStart(2,'0');
    }).join('');
  }
  function unconfirmed() {
    var e = new Error('無法確認服務商是否已收到這次請求，已停止自動重送。請先查看服務商用量。');
    e.ywRelay = 'unconfirmed';
    return e;
  }
  // 與 relay 的 SAFE 保持一致。SDK 診斷欄位、Cookie 等不送進轉送封裝。
  var EXTRA = new Set(['anthropic-version','anthropic-beta','x-api-key','x-goog-api-key',
    'openai-organization','openai-beta','accept-language']);
  function viaRelay(url, init, owner) {
    owner = owner || session();
    if (!current(owner)) return Promise.reject(changed());
    var f = conf();
    if (!f) return null;
    init = owned(init) || {};
    var m = String(init.method || 'GET').toUpperCase();
    var src = new Headers(init.headers || {});
    var h = new Headers();
    h.set('X-Relay-To', String(url));
    h.set('X-Relay-Method', m);
    var auth = src.get('authorization'); if (auth) h.set('X-Relay-Key', auth);
    var ct = src.get('content-type'); if (ct) h.set('Content-Type', ct);
    h.set('Accept', src.get('accept') || 'application/json');
    var extra = {}, any = false;
    src.forEach(function (v, k) { if (EXTRA.has(k)) { extra[k] = v; any = true; } });
    // 沿用現有封裝，舊版 relay 會忽略不在允許清單的欄位。
    if (m === 'POST') { extra['x-warmth-dispatch'] = dispatchId(); any = true; }
    if (any) h.set('X-Relay-H', JSON.stringify(extra));
    if (f.key) h.set('apikey', f.key);
    var send = function (tok) {
      if (f.key || tok) h.set('Authorization', 'Bearer ' + (tok || f.key));
      return dispatch(f.url, {
        method: m === 'GET' ? 'GET' : 'POST',
        headers: h,
        body: m === 'GET' ? undefined : init.body,
        redirect: 'error',
        signal: init.signal
      }, owner, tok);
    };
    var sendRetry = function (tok) {
      return send(tok).catch(function (e) {
        if (e?.ywRelay === 'account' || e?.name === 'AbortError' || init.signal && init.signal.aborted) throw e;
        return pause(1200, init.signal).then(function () { return visible(init.signal); }).then(function () { return send(tok); });
      });
    };
    return token(init.signal).then(function (tok) {
      if (init.signal && init.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      return (m === 'GET' ? sendRetry(tok) : send(tok)).then(function (r) {
        // Supabase 擋下的是登入憑證（沒有 x-warmth-relay，代表沒進到 relay）：改用網站的公開金鑰再試一次
        if (m === 'GET' && tok && f.key && (r.status === 401 || r.status === 403) && !r.headers.get('x-warmth-relay')) {
          r.body?.cancel().catch(function () {});
          return send('');
        }
        return r;
      });
    }).catch(function (e) {
      // relay 本身也連不上（多半是還沒部署：Supabase 回的 404 沒有跨網域標頭，Safari 一樣只說「Load failed」）
      if (!current(owner)) throw changed();
      if (e?.ywRelay === 'account' || (init.signal && init.signal.aborted) || e?.name === 'AbortError') throw e;
      if (m !== 'GET') throw unconfirmed();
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
      var issue = r.headers.get('x-warmth-relay-error');
      if (m === 'POST' && ['upstream','dispatch_unknown','duplicate'].includes(issue)) throw unconfirmed();
      if (issue === 'login') {
        var e5 = new Error('這個中轉站要經過餘溫的 relay 轉一手，relay 只給登入的帳號用。請先登入（或重新登入）餘溫帳號再試一次；中轉站的金鑰不用改。');
        e5.ywRelay = 'auth';
        throw e5;
      }
      return r;
    });
  }

  window.ywFx = function ywFx(url, init) {
    // 官方服務和自訂服務有時共用網域。官方憑證和聊天資料不經過自訂 relay。
    if (window.YWOfficial && window.YWOfficial.is && window.YWOfficial.is(String(url))) return fetch(url, init);
    var host = hostOf(url), owner = session();
    if (init?.signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
    if (host && need[host]) {
      var pre = viaRelay(url, init, owner);
      if (pre) return pre;
    }
    init = owned(init);
    var sig = init && init.signal;
    if (String(init && init.method || url && url.method || 'GET').toUpperCase() !== 'GET') {
      var options = Object.assign({}, init, { redirect: 'error' });
      // 同源可直接帶去重標頭。第三方的 CORS 不一定允許額外標頭，保留呼叫方明確提供的值。
      var endpoint = new URL(url?.url || url, location.href);
      if (endpoint.origin === location.origin) {
        options.headers = new Headers(options.headers || url?.headers);
        if (!options.headers.has('Idempotency-Key')) options.headers.set('Idempotency-Key', dispatchId());
      }
      return dispatch(url, options, owner).catch(function (e) {
        if (e?.ywRelay === 'account' || (sig && sig.aborted) || e?.name === 'AbortError') throw e;
        throw unconfirmed();
      });
    }
    return dispatch(url, init, owner).catch(function (e) {
      if (sig && sig.aborted) throw e;
      if (!(e instanceof TypeError)) throw e;          // 有狀態碼的錯誤是真的 API 錯誤，不要蓋掉
      // 可能只是斷一下（切到背景、網路晃）：等畫面回來、隔一秒，直接再打一次；成功就不用改走 relay
      return pause(800, sig).then(function () { return visible(sig); }).then(function () { return dispatch(url, init, owner); }).catch(function (e2) {
        if (sig && sig.aborted) throw e2;
        if (!(e2 instanceof TypeError)) throw e2;
        return null;
      });
    }).then(function (r) {
      if (r) return r;
      var p = viaRelay(url, init, owner);
      if (!p) {
        var e3 = new Error('這個中轉站不讓瀏覽器直接呼叫（CORS），要經過餘溫的 relay 轉一手，但這一頁讀不到登入設定。重新整理、確認已登入後再試一次。');
        e3.ywRelay = 'noconf';
        throw e3;
      }
      return p.then(function (r) {
        // 有的供應商不提供 /models，仍可在確認轉送到上游後使用已填的模型。
        if (host && !r.headers.get('x-warmth-relay-error')) { need[host] = 1; save(); }
        return r;
      });
    });
  };
  // 測試與診斷用
  window.ywFx.need = need;
  window.ywFx.viaRelay = viaRelay;
})();

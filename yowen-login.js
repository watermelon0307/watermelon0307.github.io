/* 餘溫 · 手機號／微信／QQ 登入的前端接頭（後端是 Supabase Edge Function「auth」，見 supabase/functions/auth）
   這裡沒有任何金鑰：只帶公開的 publishable key。登入成功拿到的是一次性的 token_hash，
   由 supabase.auth.verifyOtp 換成和郵箱登入一模一樣的登入狀態。
   window.YowenLogin：
     info(force)                       → 後端開了哪些登入方式（連不上就回「都沒開」，不丟例外）
     phoneSend(phone, captcha)         → { ok, cooldown, expiresIn, to }
     phoneVerify(phone, code, link)    → { ok, token_hash, isNew, user } 或（綁定）{ ok, linked, label }
     oauthStart(provider, returnTo, link) → { ok, ticket, url, qrcode_content?, expiresIn }；會把 ticket 記在這個分頁
     oauthCheck(ticket, grant)         → { status, token_hash?, isNew?, user?, linked? }
     finish(client, token_hash)        → 換成登入狀態（client＝supabase-js 的 client）
     resume(client)                    → 從微信／QQ 跳回來（網址帶 #warmth_login=…）時把登入做完；沒有就回 null
     identities() / unlink(provider)   → 目前帳號綁了哪些登入方式（要已登入）
     captcha(el)                       → 後端要求人機驗證時，在 el 裡放 Cloudflare Turnstile；回傳 { token(), reset() } */
(function () {
  'use strict';
  if (window.YowenLogin) return;
  var cfg = window.YOWEN_AUTH_CONFIG || {};
  var SB = String(cfg.supabaseUrl || '').replace(/\/+$/, '');
  var BASE = String(cfg.authFunctionUrl || (SB ? SB + '/functions/v1/auth' : '')).replace(/\/+$/, '');
  var KEY = String(cfg.supabasePublishableKey || cfg.supabaseAnonKey || '');
  var PENDING = 'warmth.login.pending';
  var OFF = { ok: false, ready: false, phone: { regions: [] }, wechat: { on: false, qr: false }, qq: { on: false, qr: false }, captcha: null };
  var infoCache = null, infoAt = 0;

  function token() {
    try { var Y = window.YowenID; if (Y && typeof Y.accessToken === 'function') return Promise.resolve(Y.accessToken()).catch(function () { return ''; }); } catch (e) { /* 略過 */ }
    try { var s = JSON.parse(localStorage.getItem('yowen_supabase_auth_v1') || 'null'); return Promise.resolve(String((s && (s.access_token || (s.currentSession && s.currentSession.access_token))) || '')); } catch (e2) { return Promise.resolve(''); }
  }
  function call(method, path, body, auth) {
    if (!BASE) return Promise.reject(new Error('登入服務還沒設定'));
    return (auth ? token() : Promise.resolve('')).then(function (t) {
      var h = { accept: 'application/json' };
      if (KEY) h.apikey = KEY;
      if (body !== undefined) h['content-type'] = 'application/json';
      if (t) h.authorization = 'Bearer ' + t;
      return fetch(BASE + path, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'omit', cache: 'no-store' });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok || d.ok === false) {
          var e = new Error(typeof d.error === 'string' && d.error ? d.error : (r.status === 404 ? '這個登入方式還沒開放' : '登入服務暫時沒有回應，請再試一次'));
          e.code = d.code || ''; e.status = r.status; e.data = d; throw e;
        }
        return d;
      });
    }, function () { throw new Error('連不上登入服務，請檢查網路後再試'); });
  }

  function info(force) {
    if (!BASE) return Promise.resolve(OFF);
    if (infoCache && !force && Date.now() - infoAt < 60000) return Promise.resolve(infoCache);
    return call('GET', '/').then(function (d) {
      infoCache = { ok: true, ready: !!d.ready, phone: { regions: (d.phone && d.phone.regions) || [] }, wechat: { on: !!(d.wechat && d.wechat.on), qr: !!(d.wechat && d.wechat.qr) }, qq: { on: !!(d.qq && d.qq.on), qr: !!(d.qq && d.qq.qr) }, captcha: d.captcha && d.captcha.siteKey ? d.captcha : null };
      infoAt = Date.now(); return infoCache;
    }, function (e) {
      // 後端還沒部署（404）＝這些登入方式都還沒開通；其他錯誤＝連不上
      return e && e.status === 404 ? { ok: true, ready: false, phone: { regions: [] }, wechat: { on: false, qr: false }, qq: { on: false, qr: false }, captcha: null } : OFF;
    });
  }

  function savePending(v) { try { if (v) sessionStorage.setItem(PENDING, JSON.stringify(v)); else sessionStorage.removeItem(PENDING); } catch (e) { /* 略過 */ } }
  function loadPending() { try { var v = JSON.parse(sessionStorage.getItem(PENDING) || 'null'); return v && v.ticket && Date.now() - v.at < 600000 ? v : null; } catch (e) { return null; } }

  function oauthStart(provider, returnTo, link) {
    return call('POST', '/oauth/start', { provider: provider, returnTo: returnTo || (location.origin + location.pathname + location.search), link: link === true }, link === true).then(function (d) {
      savePending({ provider: provider, ticket: d.ticket, at: Date.now(), link: link === true });
      return d;
    });
  }
  function oauthCheck(ticket, grant) { return call('POST', '/oauth/check', grant ? { ticket: ticket, grant: grant } : { ticket: ticket }); }

  function finish(client, tokenHash) {
    return client.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' }).then(function (r) {
      if (r.error || !r.data || !r.data.session) throw new Error('登入沒有完成，請再試一次');
      return r.data;
    });
  }

  /** 從微信／QQ 跳回來：網址是 …#warmth_login=<一次性憑證>。把 # 清掉，再用這個分頁記著的 ticket 換登入。 */
  function resume(client) {
    var m = /(?:^#|&)warmth_login=([\w\-]{16,90})/.exec(location.hash || '');
    if (!m) return Promise.resolve(null);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* 略過 */ }
    var p = loadPending();
    // 這個分頁沒有發起過登入：可能是別人傳來的連結。什麼都不做（後端也不會只憑這個憑證讓人登入）。
    if (!p) return Promise.resolve({ ok: false, reason: 'no_ticket' });
    return oauthCheck(p.ticket, m[1]).then(function (d) {
      savePending(null);
      if (d.status !== 'success') return { ok: false, reason: d.reason || d.status, provider: p.provider };
      if (d.linked) return { ok: true, linked: true, provider: p.provider };
      return finish(client, d.token_hash).then(function () { return { ok: true, isNew: !!d.isNew, user: d.user || null, provider: p.provider }; });
    });
  }

  var tsLoad = null;
  function captcha(el) {
    return info().then(function (i) {
      if (!i.captcha || !el) return { needed: false, token: function () { return ''; }, reset: function () {} };
      if (!tsLoad) tsLoad = new Promise(function (ok, bad) {
        var s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true;
        s.onload = ok; s.onerror = function () { tsLoad = null; bad(new Error('人機驗證載入失敗，請檢查網路後重新整理')); };
        document.head.appendChild(s);
      });
      return tsLoad.then(function () {
        var tok = '', id = window.turnstile.render(el, { sitekey: i.captcha.siteKey, theme: 'dark', callback: function (t) { tok = t; }, 'expired-callback': function () { tok = ''; }, 'error-callback': function () { tok = ''; } });
        return { needed: true, token: function () { return tok; }, reset: function () { tok = ''; try { window.turnstile.reset(id); } catch (e) { /* 略過 */ } } };
      });
    });
  }

  window.YowenLogin = Object.freeze({
    base: BASE, info: info,
    phoneSend: function (phone, cap) { return call('POST', '/phone/send', cap ? { phone: phone, captcha: cap } : { phone: phone }); },
    phoneVerify: function (phone, code, link) { return call('POST', '/phone/verify', { phone: phone, code: code, link: link === true }, link === true); },
    oauthStart: oauthStart, oauthCheck: oauthCheck, finish: finish, resume: resume, pending: loadPending, clearPending: function () { savePending(null); },
    identities: function () { return call('GET', '/identities', undefined, true); },
    unlink: function (provider) { return call('POST', '/unlink', { provider: provider }, true); },
    captcha: captcha,
    /** 這個信箱是不是「沒有郵箱的帳號」在 Supabase 裡用的內部信箱（不顯示給使用者） */
    isInternalEmail: function (email) { return new RegExp('@' + String(cfg.internalEmailDomain || 'id.warmth.invalid').replace(/\./g, '\\.') + '$', 'i').test(String(email || '')); }
  });
})();

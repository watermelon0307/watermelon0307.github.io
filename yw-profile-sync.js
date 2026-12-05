/* 帳號的基本資料跟著帳號走（window.YWProfile）
   問題：剛註冊、在這台填好「我的資料」（名字、暱稱、生日…），換一個瀏覽器登入同一個帳號，又要從頭填一次——
   因為這些資料只存在那個瀏覽器裡（App 的本機資料庫），帳號本身什麼都沒記。
   做法：填好（onboarded）之後，把一小份基本資料寫進 Supabase 帳號的 user_metadata.warmth_profile；
   在新的瀏覽器登入、本機還沒填過時，先去帳號拿這一份帶進來，就不用再填一次。
   - 只同步主身分（小號各自的資料不寫進帳號，跟小號的隔離規則一致）
   - 只放小欄位（名字、暱稱、性別、生日、作息、自我介紹、顯示偏好），頭像、背景、聊天紀錄這些大的不放
     （user_metadata 會跟著登入憑證一起傳，不能放大東西）；角色和聊天要換裝置，用「雲端存檔」
   - 沒登入、沒網路、帳號裡沒有資料：什麼都不做，照原本的流程填
   index.app.js 用到兩個地方：開機讀資料時（還沒填過 → pull）、存「我的資料」時（push）。 */
(function () {
  'use strict';
  var W = window;
  if (W.YWProfile) return;
  var cfg = W.YOWEN_AUTH_CONFIG || {};
  var SB = String(cfg.supabaseUrl || '').replace(/\/+$/, '');
  var KEY = String(cfg.supabasePublishableKey || cfg.supabaseAnonKey || '');
  var FIELDS = ['name', 'nickname', 'gender', 'birthday', 'sleepStart', 'sleepEnd', 'about', 'darkMode', 'skin', 'world', 'chatStyle', 'speechStyle', 'autoRhythm'];
  var SIG = 'warmth.acct.profileSig';

  function primary() { try { var I = W.YWIdn; return !I || !I.scope; } catch (e) { return true; } }
  function pick(u) {
    var o = {};
    FIELDS.forEach(function (k) {
      var v = u && u[k];
      if (v === undefined || v === null || v === '') return;
      if (typeof v === 'string') { if (v.length <= 600) o[k] = v; }
      else if (typeof v === 'boolean' || typeof v === 'number') o[k] = v;
    });
    return o;
  }
  // 登入模組（yowen-id.js）可能比這裡晚好：最多等 4 秒
  function idReady() {
    return new Promise(function (res) {
      var n = 0;
      (function wait() {
        var Y = W.YowenID;
        if (Y && typeof Y.accessToken === 'function') { Promise.resolve(Y.ready ? Y.ready() : null).then(function () { res(Y); }, function () { res(Y); }); return; }
        if (++n > 40) { res(null); return; }
        setTimeout(wait, 100);
      })();
    });
  }
  function token() {
    return idReady().then(function (Y) {
      if (!Y) return '';
      return Promise.resolve().then(function () { return Y.accessToken(); }).then(function (t) { return t || ''; }, function () { return ''; });
    });
  }
  function timeout(p, ms) { return Promise.race([p, new Promise(function (res) { setTimeout(function () { res(null); }, ms); })]); }
  function api(method, body) {
    if (!SB || !KEY || !W.fetch) return Promise.resolve(null);
    return token().then(function (t) {
      if (!t) return null;
      return fetch(SB + '/auth/v1/user', {
        method: method,
        headers: { apikey: KEY, authorization: 'Bearer ' + t, 'content-type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined
      }).then(function (r) { return r.ok ? r.json() : null; }, function () { return null; });
    });
  }
  function lsGet(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }

  /** 本機還沒填過時呼叫：帳號裡有資料就回那一份（給 PUT /api/user 用），沒有回 null。最多等 6 秒 */
  function pull() {
    if (!primary()) return Promise.resolve(null);
    return timeout(api('GET').then(function (u) {
      var p = u && u.user_metadata && u.user_metadata.warmth_profile;
      if (!p || typeof p !== 'object' || !p.onboarded) return null;
      var o = pick(p);
      if (!o.name && !o.nickname) return null;
      lsSet(SIG, JSON.stringify(o));
      return o;
    }).catch(function () { return null; }), 6000);
  }

  var pushT = 0, pending = null;
  /** 存了「我的資料」之後呼叫：填好的才寫，內容沒變不寫，1.5 秒內連續改只寫最後一次 */
  function push(user) {
    if (!user || !user.onboarded || !primary()) return;
    var o = pick(user), sig = JSON.stringify(o);
    if (sig === lsGet(SIG)) return;
    pending = o;
    clearTimeout(pushT);
    pushT = setTimeout(function () {
      var p = pending; pending = null;
      var data = { warmth_profile: Object.assign({}, p, { onboarded: true, v: 1, at: Date.now() }) };
      // 開場頁（intro）用 nick 判斷「名字與頭像」填過沒有
      if (p.nickname || p.name) data.nick = p.nickname || p.name;
      api('PUT', { data: data }).then(function (r) { if (r) lsSet(SIG, JSON.stringify(p)); });
    }, 1500);
  }

  W.YWProfile = { pull: pull, push: push, fields: FIELDS.slice() };
})();

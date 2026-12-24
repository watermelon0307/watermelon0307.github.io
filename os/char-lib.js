/* 餘溫 WARMTH OS · 社群角色庫的資料層（Supabase）
 *
 * 後端：supabase/migrations/20261212_warmth_character_library.sql＋20261215_warmth_community_library.sql（要審核的社群角色庫）。
 *   沒登入：用 publishable key（anon）瀏覽「通過而且上架中」的角色；登入之後才能上傳、喜歡、檢舉、看「我的上傳」。
 *   專案網址與 publishable key：YOWEN_AUTH_CONFIG；登入憑證：外殼（最上層頁面）的 YowenID.accessToken()。
 *   資料表還沒建好（正式環境還沒跑新的遷移）→ code 'not_ready'，畫面照實說「社群角色庫還沒開通」，絕不放假資料。
 *
 *   WarmthCharLib.list({ q, cat, sort: new|adds|likes, limit, offset }) → Promise<{ items, code, msg, more }>
 *   WarmthCharLib.get(id)                       → Promise<row|null>（含 card）
 *   WarmthCharLib.mine()                        → Promise<rows>（自己的每一筆：status、reject_reason、visibility…）
 *   WarmthCharLib.submit(row, id)               → Promise<{ id, status, version }>   沒有 id＝新上傳；有＝修改（回到審核中）
 *   WarmthCharLib.setVisibility(id, 'public'|'private') / remove(id)
 *   WarmthCharLib.like(id, on) → { liked, likes }；liked() → [id]；report(id, kind, reason)；added(id) → 認識人數
 *   WarmthCharLib.signedIn() → Promise<boolean>；account() → { id, nick } | null
 *   WarmthCharLib.publish(rec)                  舊入口（角色創建選「開放」）：改成要到角色庫確認公開內容、勾選聲明才能上傳
 */
(function (root) {
  'use strict';
  if (root.WarmthCharLib && root.WarmthCharLib.v >= 2) return;
  var TABLE = 'warmth_char_library';
  var LIST_COLS = 'id,author_name,name,age,gender,occupation,tags,intro,avatar,romance,category,fan,fan_note,family,adds,likes,version,approved_at,created_at';
  var FULL_COLS = LIST_COLS + ',card,creator_note,rating';

  function T(k, zh) { try { return root.WarmthI18n && root.WarmthI18n.t ? root.WarmthI18n.t(k, zh) : zh; } catch (e) { return zh; } }
  function top() { try { return root.top && root.top.document ? root.top : root; } catch (e) { return root; } }
  function cfg() {
    var c = root.YOWEN_AUTH_CONFIG;
    if (!c || !c.supabaseUrl) try { c = top().YOWEN_AUTH_CONFIG; } catch (e) { c = null; }
    c = c || {};
    return { url: String(c.supabaseUrl || '').replace(/\/+$/, ''), key: String(c.supabasePublishableKey || c.supabaseAnonKey || '') };
  }
  function yid() { try { return top().YowenID || root.YowenID || null; } catch (e) { return root.YowenID || null; } }
  function token() {
    var Y = yid();
    if (!Y || typeof Y.accessToken !== 'function') return Promise.resolve('');
    return Promise.resolve().then(function () { return Y.accessToken(); }).then(function (x) { return x || ''; }, function () { return ''; });
  }
  function account() {
    try { var Y = yid(), a = Y && Y.session ? Y.session() : null; return a && typeof a === 'object' && a.id ? a : null; } catch (e) { return null; }
  }
  function signedIn() { return token().then(function (t) { return !!t; }); }
  function fail(code, msg) { var e = new Error(msg); e.code = code; return e; }
  var MSG = {
    login: function () { return T('lib.need.login', '要登入餘溫帳號才能這樣做'); },
    offline: function () { return T('lib.offline', '連不上社群角色庫，等一下再試'); },
    not_ready: function () { return T('lib.not.ready', '社群角色庫還沒開通：伺服器還沒建好新的資料表'); }
  };
  // 資料庫的錯誤代碼（LIB_XXX: 說明）→ 給畫面看的話
  var LIBERR = { AUTH: 'login', DECLARE: 'declare', RATE: 'rate', MAX: 'max', AVATAR: 'avatar', GONE: 'gone', NONE: 'gone' };

  /** opt：{ method, body, prefer, auth: 'need'（一定要登入）| 'try'（有登入就帶）| 'anon' } */
  function req(path, opt) {
    opt = opt || {};
    var c = cfg();
    if (!c.url || !c.key) return Promise.reject(fail('offline', T('lib.no.cloud', '這個版本沒有連上餘溫雲端，社群角色庫要連上雲端才看得到')));
    var mode = opt.auth || 'try';
    return (mode === 'anon' ? Promise.resolve('') : token()).then(function (tk) {
      if (mode === 'need' && !tk) throw fail('login', MSG.login());
      if (opt.owner && (account()?.id!==opt.owner || root.WOS?.isCurrentProfile?.()===false))
        throw fail('login', T('lib.changed', '帳號已切換，請重新檢查公開內容'));
      var h = { apikey: c.key, 'Content-Type': 'application/json' };
      if (tk) h.Authorization = 'Bearer ' + tk;
      if (opt.prefer) h.Prefer = opt.prefer;
      return fetch(c.url + path, { method: opt.method || 'GET', headers: h, body: opt.body === undefined ? undefined : JSON.stringify(opt.body), cache: 'no-store' })
        .then(function (r) {
          return r.text().then(function (txt) {
            var d = null; try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = txt; }
            if (r.ok) return d;
            var code = d && d.code, msg = String((d && (d.message || d.error)) || ''), m = /(?:LIB|LINK)_([A-Z]+):\s*(.*)$/.exec(msg);
            // 登入過期：讀取改用訪客身分再試一次
            if ((r.status === 401 || code === 'PGRST301' || code === 'PGRST302') && tk && mode === 'try') return req(path, Object.assign({}, opt, { auth: 'anon' }));
            if (m) throw fail(LIBERR[m[1]] || 'bad', m[2]);
            if (r.status === 401 || code === 'PGRST301' || code === 'PGRST302') throw fail('login', MSG.login());
            // 表、欄位、函式還沒建（只跑過 12/12 的舊版、或完全沒跑）→ 還沒開通
            if (r.status === 404 || code === 'PGRST205' || code === 'PGRST202' || code === '42P01' || code === '42703' || code === 'PGRST204' || (code === '42501' && !tk)) throw fail('not_ready', MSG.not_ready());
            if (code === '23505') throw fail('dup', T('lib.dup', '你已經檢舉過了，營運會盡快處理'));
            if (code === '23514') throw fail('bad', T('lib.bad', '資料不符合角色庫的規則') + (msg ? '（' + msg.replace(/^new row .*constraint\s*/, '') + '）' : ''));
            if (code === '42501') throw fail('denied', T('lib.denied', '沒有權限這樣做'));
            throw fail('error', msg || ('HTTP ' + r.status));
          });
        }, function () { throw fail('offline', MSG.offline()); });
    });
  }

  // ---------- 讀 ----------
  function status() {
    return req('/rest/v1/' + TABLE + '?select=id,status&status=eq.approved&limit=1').then(function () { return { ok: true, code: 'ready', msg: '' }; }, function (e) { return { ok: false, code: e.code || 'error', msg: e.message }; });
  }
  function ilike(q) { return '*' + String(q).replace(/[*,()%\\.:"]/g, ' ').trim() + '*'; }
  var ORDER = { 'new': 'approved_at.desc.nullslast,created_at.desc', adds: 'adds.desc,approved_at.desc.nullslast', likes: 'likes.desc,approved_at.desc.nullslast' };
  function list(o) {
    o = o || {};
    var lim = Math.max(1, Math.min(60, o.limit || 24)), off = Math.max(0, o.offset || 0);
    var p = '/rest/v1/' + TABLE + '?select=' + LIST_COLS + '&status=eq.approved&visibility=eq.public&order=' + (ORDER[o.sort] || ORDER['new']) + '&limit=' + (lim + 1) + '&offset=' + off;
    if (o.cat && /^(urban|ancient|fantasy|scifi)$/.test(o.cat)) p += '&category=eq.' + o.cat;
    var q = String(o.q || '').trim().slice(0, 40);
    if (q) { var v = encodeURIComponent(ilike(q)); p += '&or=(name.ilike.' + v + ',intro.ilike.' + v + ',occupation.ilike.' + v + ',author_name.ilike.' + v + ')'; }
    return req(p).then(function (rows) {
      rows = Array.isArray(rows) ? rows : [];
      return { items: rows.slice(0, lim), more: rows.length > lim, code: 'ready', msg: '' };
    }, function (e) { return { items: [], more: false, code: e.code || 'error', msg: e.message }; });
  }
  function get(id) {
    return req('/rest/v1/' + TABLE + '?select=' + FULL_COLS + '&id=eq.' + encodeURIComponent(id) + '&limit=1').then(function (rows) { return Array.isArray(rows) && rows[0] ? rows[0] : null; });
  }
  function mine() {
    return req('/rest/v1/rpc/warmth_lib_mine', { method: 'POST', body: {}, auth: 'need' }).then(function (rows) { return Array.isArray(rows) ? rows : []; });
  }
  function liked() {
    return token().then(function (tk) {
      if (!tk) return [];
      return req('/rest/v1/' + TABLE + '_likes?select=char_id&limit=1000', { auth: 'need' }).then(function (rows) { return (rows || []).map(function (r) { return r.char_id; }); }, function () { return []; });
    });
  }

  // ---------- 寫（上傳者自己） ----------
  var EDIT = ['author_name', 'name', 'age', 'gender', 'occupation', 'tags', 'intro', 'avatar', 'romance', 'card', 'category', 'fan', 'fan_note', 'creator_note', 'rating', 'family', 'decl_own', 'decl_avatar', 'decl_real'];
  function pickRow(row, withSource) {
    var o = {};
    EDIT.forEach(function (k) { if (row[k] !== undefined) o[k] = row[k]; });
    if (withSource && row.source_id) o.source_id = String(row.source_id).slice(0, 80);
    return o;
  }
  function submit(row, id) {
    if (!(row && row.decl_own && row.decl_avatar && row.decl_real)) return Promise.reject(fail('declare', T('lib.declare', '要先勾選三項聲明')));
    var owner = account()?.id;
    if (!owner) return Promise.reject(fail('login', MSG.login()));
    if (id) {
      return req('/rest/v1/' + TABLE + '?id=eq.' + encodeURIComponent(id) + '&select=id,status,version', { method: 'PATCH', body: pickRow(row, false), prefer: 'return=representation', auth: 'need', owner: owner })
        .then(function (d) { var r = Array.isArray(d) ? d[0] : d; if (!r) throw fail('gone', T('lib.gone', '找不到這筆上傳（可能已經刪掉了）')); return r; });
    }
    return req('/rest/v1/' + TABLE + '?select=id,status,version', { method: 'POST', body: pickRow(row, true), prefer: 'return=representation', auth: 'need', owner: owner })
      .then(function (d) { return Array.isArray(d) ? d[0] : d; });
  }
  function setVisibility(id, v) { return req('/rest/v1/' + TABLE + '?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { visibility: v === 'private' ? 'private' : 'public' }, prefer: 'return=minimal', auth: 'need' }); }
  function remove(id) { return req('/rest/v1/' + TABLE + '?id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=minimal', auth: 'need' }); }

  // ---------- 喜歡、檢舉、認識 ----------
  function like(id, on) { return req('/rest/v1/rpc/warmth_lib_like', { method: 'POST', body: { p_id: id, p_on: !!on }, auth: 'need' }); }
  function report(id, kind, reason) {
    return req('/rest/v1/' + TABLE + '_reports', { method: 'POST', body: { char_id: id, kind: kind || 'other', reason: String(reason || '').slice(0, 300) }, prefer: 'return=minimal', auth: 'need' });
  }
  // 沒登入的人認識 TA 不算進人數（沒辦法一人只算一次）
  function added(id) {
    return token().then(function (tk) { if (!tk) return null; return req('/rest/v1/rpc/warmth_char_library_added', { method: 'POST', body: { p_id: id }, auth: 'need' }); }).catch(function () { return null; });
  }

  // ---------- 舊入口：角色創建選「開放」 ----------
  // 以前建好就直接公開；現在要先在角色庫看過公開內容、勾選三項聲明、等審核，所以這裡不再直接上傳。
  function publish() {
    return Promise.reject(fail('declare', T('lib.publish.moved', '還差一步：到「角色搜尋 → 創作者中心 → 上傳我的角色」選 TA，確認公開內容、勾選聲明後送審，審核通過大家就看得到')));
  }
  function ageNum(a) { var m = String(a == null ? '' : a).match(/\d{1,4}/); return m ? Number(m[0]) : null; }
  function okAvatar(a) { a = String(a || ''); return /^data:image\/(png|jpeg|webp);base64,/.test(a) && a.length <= 200000 ? a : ''; }

  root.WarmthCharLib = {
    v: 2, status: status, list: list, get: get, mine: mine, liked: liked, submit: submit, setVisibility: setVisibility, remove: remove,
    like: like, report: report, added: added, publish: publish, signedIn: signedIn, account: account, configured: function () { var c = cfg(); return !!(c.url && c.key); },
    ageNum: ageNum, okAvatar: okAvatar
  };
})(typeof window !== 'undefined' ? window : this);

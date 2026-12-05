/* 餘溫 WARMTH OS · 角色庫（玩家開放的角色）資料層
 *
 * 後端：Supabase 資料表 warmth_char_library（supabase/migrations/20261212_warmth_character_library.sql，RLS：登入的人讀得到開放的、只有作者能改刪自己的）。
 * 登入憑證：外殼（最上層頁面）的 YowenID.accessToken()；專案網址與 publishable key：YOWEN_AUTH_CONFIG。
 *
 *   WarmthCharLib.status()            → Promise<{ ok, code, msg }>  code：ready／login／offline／not_ready
 *   WarmthCharLib.list({ q, limit, offset })  → Promise<{ items, code, msg }>（沒登入、沒連上時 items 是空的，code 說明原因；絕不放假資料）
 *   WarmthCharLib.publish(rec)        → Promise<row>   rec＝{ name, age, gender, occupation, tags, intro, avatar, romance, persona, authorName }
 *   WarmthCharLib.mine()              → Promise<rows>  自己放上去的
 *   WarmthCharLib.setVisibility(id, 'public'|'private') / remove(id) / added(id)
 */
(function (root) {
  'use strict';
  if (root.WarmthCharLib) return;
  var TABLE = 'warmth_char_library';
  var FIELDS = 'id,author_id,author_name,visibility,name,age,gender,occupation,tags,intro,avatar,romance,persona,adds,created_at';

  function T(k, zh) { try { return root.WarmthI18n && root.WarmthI18n.t ? root.WarmthI18n.t(k, zh) : zh; } catch (e) { return zh; } }
  function top() { try { return root.top && root.top.document ? root.top : root; } catch (e) { return root; } }
  function cfg() {
    var c = root.YOWEN_AUTH_CONFIG; if (!c) try { c = top().YOWEN_AUTH_CONFIG; } catch (e) { c = null; }
    c = c || {};
    return { url: String(c.supabaseUrl || '').replace(/\/+$/, ''), key: String(c.supabasePublishableKey || c.supabaseAnonKey || '') };
  }
  function token() {
    var Y = null; try { Y = top().YowenID || root.YowenID || null; } catch (e) { Y = root.YowenID || null; }
    if (!Y || typeof Y.accessToken !== 'function') return Promise.resolve('');
    return Promise.resolve().then(function () { return Y.accessToken(); }).then(function (x) { return x || ''; }, function () { return ''; });
  }
  function account() {
    try { var Y = top().YowenID; var a = Y && Y.session ? Y.session() : null; return a && typeof a === 'object' ? a : null; } catch (e) { return null; }
  }
  function fail(code, msg) { var e = new Error(msg); e.code = code; return e; }
  var MSG = {
    login: function () { return T('lib.need.login', '角色庫需要登入：登入之後才看得到其他玩家開放的角色，也才能放上自己的角色'); },
    offline: function () { return T('lib.offline', '角色庫尚未連線：連不上伺服器，等一下再試'); },
    not_ready: function () { return T('lib.not.ready', '角色庫尚未開通：伺服器還沒建好角色庫的資料表'); }
  };

  function req(path, opt) {
    opt = opt || {};
    var c = cfg();
    if (!c.url || !c.key) return Promise.reject(fail('offline', MSG.offline()));
    return token().then(function (tk) {
      if (!tk) throw fail('login', MSG.login());
      var h = { apikey: c.key, Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' };
      if (opt.prefer) h.Prefer = opt.prefer;
      return fetch(c.url + path, { method: opt.method || 'GET', headers: h, body: opt.body === undefined ? undefined : JSON.stringify(opt.body), cache: 'no-store' })
        .then(function (r) {
          return r.text().then(function (txt) {
            var d = null; try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = txt; }
            if (r.ok) return d;
            var code = d && d.code;
            if (r.status === 401 || code === 'PGRST301' || code === 'PGRST302') throw fail('login', MSG.login());
            if (r.status === 404 || code === 'PGRST205' || code === '42P01' || code === 'PGRST202') throw fail('not_ready', MSG.not_ready());
            if (code === '23514') throw fail('bad', T('lib.bad', '資料不符合角色庫的規則（例如戀愛向角色要填滿 18 歲的年齡）'));
            throw fail('error', (d && (d.message || d.error)) || ('HTTP ' + r.status));
          });
        }, function () { throw fail('offline', MSG.offline()); });
    });
  }

  function status() {
    return req('/rest/v1/' + TABLE + '?select=id&limit=1').then(function () { return { ok: true, code: 'ready', msg: '' }; }, function (e) { return { ok: false, code: e.code || 'error', msg: e.message }; });
  }
  function ilike(q) { return '*' + String(q).replace(/[*,()%\\]/g, ' ').trim() + '*'; }
  function list(o) {
    o = o || {};
    var lim = Math.max(1, Math.min(60, o.limit || 30)), off = Math.max(0, o.offset || 0);
    var p = '/rest/v1/' + TABLE + '?select=' + FIELDS + '&visibility=eq.public&order=created_at.desc&limit=' + lim + '&offset=' + off;
    var q = String(o.q || '').trim().slice(0, 40);
    if (q) { var v = encodeURIComponent(ilike(q)); p += '&or=(name.ilike.' + v + ',intro.ilike.' + v + ',occupation.ilike.' + v + ')'; }
    return req(p).then(function (rows) { return { items: Array.isArray(rows) ? rows : [], code: 'ready', msg: '' }; }, function (e) { return { items: [], code: e.code || 'error', msg: e.message }; });
  }
  function ageNum(a) { var m = String(a == null ? '' : a).match(/\d{1,4}/); return m ? Number(m[0]) : null; }
  function okAvatar(a) {
    a = String(a || '');
    if (/^https:\/\//.test(a) && a.length <= 2000) return a;
    if (/^data:image\/(png|jpeg|webp);base64,/.test(a) && a.length <= 200000) return a;
    return '';   // 本機後端的相對網址、太大的圖：別的玩家看不到，不放
  }
  function publish(rec) {
    rec = rec || {};
    var age = ageNum(rec.age), romance = !!rec.romance;
    if (age === null) return Promise.reject(fail('bad', T('lib.need.age', '開放的角色要填年齡')));
    if (romance && age < 18) return Promise.reject(fail('bad', T('lib.minor.romance', '未滿 18 歲的角色不能標成戀愛向')));
    var a = account();
    var row = {
      author_name: String(rec.authorName || (a && (a.nick || a.name)) || '').slice(0, 40),
      visibility: 'public',
      name: String(rec.name || '').trim().slice(0, 40),
      age: age,
      gender: String(rec.gender || '').slice(0, 20),
      occupation: String(rec.occupation || '').slice(0, 60),
      tags: (Array.isArray(rec.tags) ? rec.tags : []).map(String).slice(0, 12),
      intro: String(rec.intro || '').slice(0, 400),
      avatar: okAvatar(rec.avatar),
      romance: romance,
      persona: rec.persona && typeof rec.persona === 'object' ? rec.persona : {}
    };
    if (!row.name) return Promise.reject(fail('bad', T('lib.need.name', '角色要有名字')));
    return req('/rest/v1/' + TABLE + '?select=' + FIELDS, { method: 'POST', body: row, prefer: 'return=representation' }).then(function (d) { return Array.isArray(d) ? d[0] : d; });
  }
  function mine() {
    return token().then(function () { return req('/auth/v1/user'); }).then(function (u) {
      if (!u || !u.id) return [];
      return req('/rest/v1/' + TABLE + '?select=' + FIELDS + '&author_id=eq.' + encodeURIComponent(u.id) + '&order=created_at.desc&limit=60');
    });
  }
  function setVisibility(id, v) { return req('/rest/v1/' + TABLE + '?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { visibility: v === 'private' ? 'private' : 'public' }, prefer: 'return=minimal' }); }
  function remove(id) { return req('/rest/v1/' + TABLE + '?id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=minimal' }); }
  function added(id) { return req('/rest/v1/rpc/warmth_char_library_added', { method: 'POST', body: { p_id: id } }).catch(function () { return null; }); }

  root.WarmthCharLib = { status: status, list: list, publish: publish, mine: mine, setVisibility: setVisibility, remove: remove, added: added, ageNum: ageNum, okAvatar: okAvatar };
})(typeof window !== 'undefined' ? window : this);

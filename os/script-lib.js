/* 餘溫 WARMTH OS · 社群劇本庫的資料層（Supabase）
 *
 * 後端：supabase/migrations/20261232_warmth_script_library.sql（要審核的社群劇本庫）。規則和社群角色庫（os/char-lib.js）一樣：
 *   沒登入：用 publishable key（anon）瀏覽「通過而且上架中」的劇本；登入之後才能上傳、喜歡、檢舉、看「我的上傳」。
 *   資料表還沒建好（正式環境還沒跑新的遷移）→ code 'not_ready'，畫面照實說「社群劇本庫還沒開通」，絕不放假資料。
 *
 *   WarmthScriptLib.list({ q, genre, sort: new|plays|likes, limit, offset }) → Promise<{ items, code, msg, more }>
 *   WarmthScriptLib.get(id) → Promise<row|null>（含 card）；mine() → Promise<rows>
 *   WarmthScriptLib.submit(row, id) → Promise<{ id, status, version }>   沒有 id＝新上傳；有＝修改（回到審核中）
 *   WarmthScriptLib.setVisibility(id, 'public'|'private') / remove(id)
 *   WarmthScriptLib.like(id, on) → { liked, likes }；liked() → [id]；report(id, kind, reason)；played(id) → 遊玩人數
 *   WarmthScriptLib.signedIn() / account() / configured()
 */
(function (root) {
  'use strict';
  if (root.WarmthScriptLib) return;
  var TABLE = 'warmth_script_library';
  var LIST_COLS = 'id,author_name,title,tagline,intro,cover,genre,tags,romance,modes,fan,fan_note,plays,likes,version,approved_at,created_at,rating';
  var FULL_COLS = LIST_COLS + ',card,creator_note';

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
  function account() { try { var Y = yid(), a = Y && Y.session ? Y.session() : null; return a && typeof a === 'object' && a.id ? a : null; } catch (e) { return null; } }
  function signedIn() { return token().then(function (t) { return !!t; }); }
  function fail(code, msg) { var e = new Error(msg); e.code = code; return e; }
  var MSG = {
    login: '要登入餘溫帳號才能這樣做',
    offline: '連不上社群劇本庫，等一下再試',
    not_ready: '社群劇本庫還沒開通：伺服器還沒建好新的資料表'
  };
  var ERR = { AUTH: 'login', DECLARE: 'declare', RATE: 'rate', MAX: 'max', COVER: 'cover', TEXT: 'text', GONE: 'gone', NONE: 'gone' };

  function req(path, opt) {
    opt = opt || {};
    var c = cfg();
    if (!c.url || !c.key) return Promise.reject(fail('offline', '這個版本沒有連上餘溫雲端，社群劇本庫要連上雲端才看得到'));
    var mode = opt.auth || 'try';
    return (mode === 'anon' ? Promise.resolve('') : token()).then(function (tk) {
      if (mode === 'need' && !tk) throw fail('login', MSG.login);
      var h = { apikey: c.key, 'Content-Type': 'application/json' };
      if (tk) h.Authorization = 'Bearer ' + tk;
      if (opt.prefer) h.Prefer = opt.prefer;
      return fetch(c.url + path, { method: opt.method || 'GET', headers: h, body: opt.body === undefined ? undefined : JSON.stringify(opt.body), cache: 'no-store' })
        .then(function (r) {
          return r.text().then(function (txt) {
            var d = null; try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = txt; }
            if (r.ok) return d;
            var code = d && d.code, msg = String((d && (d.message || d.error)) || ''), m = /(?:SCR|LINK)_([A-Z]+):\s*(.*)$/.exec(msg);
            if ((r.status === 401 || code === 'PGRST301' || code === 'PGRST302') && tk && mode === 'try') return req(path, Object.assign({}, opt, { auth: 'anon' }));
            if (m) throw fail(ERR[m[1]] || 'bad', m[2]);
            if (r.status === 401 || code === 'PGRST301' || code === 'PGRST302') throw fail('login', MSG.login);
            if (r.status === 404 || code === 'PGRST205' || code === 'PGRST202' || code === '42P01' || code === '42703' || code === 'PGRST204' || (code === '42501' && !tk)) throw fail('not_ready', MSG.not_ready);
            if (code === '23505') throw fail('dup', '你已經檢舉過了，營運會盡快處理');
            if (code === '23514') throw fail('bad', '資料不符合劇本庫的規則' + (msg ? '（' + msg.replace(/^new row .*constraint\s*/, '') + '）' : ''));
            if (code === '42501') throw fail('denied', '沒有權限這樣做');
            throw fail('error', msg || ('HTTP ' + r.status));
          });
        }, function () { throw fail('offline', MSG.offline); });
    });
  }

  function ilike(q) { return '*' + String(q).replace(/[*,()%\\.:"]/g, ' ').trim() + '*'; }
  var ORDER = { 'new': 'approved_at.desc.nullslast,created_at.desc', plays: 'plays.desc,approved_at.desc.nullslast', likes: 'likes.desc,approved_at.desc.nullslast' };
  var GENRES = /^(daily|romance|mystery|fantasy|scifi|ancient|horror|comedy)$/;
  function list(o) {
    o = o || {};
    var lim = Math.max(1, Math.min(60, o.limit || 24)), off = Math.max(0, o.offset || 0);
    var p = '/rest/v1/' + TABLE + '?select=' + LIST_COLS + '&status=eq.approved&visibility=eq.public&order=' + (ORDER[o.sort] || ORDER['new']) + '&limit=' + (lim + 1) + '&offset=' + off;
    if (o.genre && GENRES.test(o.genre)) p += '&genre=eq.' + o.genre;
    var q = String(o.q || '').trim().slice(0, 40);
    if (q) { var v = encodeURIComponent(ilike(q)); p += '&or=(title.ilike.' + v + ',tagline.ilike.' + v + ',intro.ilike.' + v + ',author_name.ilike.' + v + ')'; }
    return req(p).then(function (rows) {
      rows = Array.isArray(rows) ? rows : [];
      return { items: rows.slice(0, lim), more: rows.length > lim, code: 'ready', msg: '' };
    }, function (e) { return { items: [], more: false, code: e.code || 'error', msg: e.message }; });
  }
  function get(id) { return req('/rest/v1/' + TABLE + '?select=' + FULL_COLS + '&id=eq.' + encodeURIComponent(id) + '&limit=1').then(function (rows) { return Array.isArray(rows) && rows[0] ? rows[0] : null; }); }
  function mine() { return req('/rest/v1/rpc/warmth_scr_mine', { method: 'POST', body: {}, auth: 'need' }).then(function (rows) { return Array.isArray(rows) ? rows : []; }); }
  function liked() {
    return token().then(function (tk) {
      if (!tk) return [];
      return req('/rest/v1/' + TABLE + '_likes?select=script_id&limit=1000', { auth: 'need' }).then(function (rows) { return (rows || []).map(function (r) { return r.script_id; }); }, function () { return []; });
    });
  }

  var EDIT = ['author_name', 'title', 'tagline', 'intro', 'cover', 'genre', 'tags', 'romance', 'modes', 'card', 'rating', 'creator_note', 'fan', 'fan_note', 'decl_own', 'decl_cover', 'decl_real'];
  function pick(row) { var o = {}; EDIT.forEach(function (k) { if (row[k] !== undefined) o[k] = row[k]; }); return o; }
  function submit(row, id) {
    if (!(row && row.decl_own && row.decl_cover && row.decl_real)) return Promise.reject(fail('declare', '要先勾選三項聲明'));
    if (id) {
      return req('/rest/v1/' + TABLE + '?id=eq.' + encodeURIComponent(id) + '&select=id,status,version', { method: 'PATCH', body: pick(row), prefer: 'return=representation', auth: 'need' })
        .then(function (d) { var r = Array.isArray(d) ? d[0] : d; if (!r) throw fail('gone', '找不到這筆上傳（可能已經刪掉了）'); return r; });
    }
    return req('/rest/v1/' + TABLE + '?select=id,status,version', { method: 'POST', body: pick(row), prefer: 'return=representation', auth: 'need' })
      .then(function (d) { return Array.isArray(d) ? d[0] : d; });
  }
  function setVisibility(id, v) { return req('/rest/v1/' + TABLE + '?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { visibility: v === 'private' ? 'private' : 'public' }, prefer: 'return=minimal', auth: 'need' }); }
  function remove(id) { return req('/rest/v1/' + TABLE + '?id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=minimal', auth: 'need' }); }
  function like(id, on) { return req('/rest/v1/rpc/warmth_scr_like', { method: 'POST', body: { p_id: id, p_on: !!on }, auth: 'need' }); }
  function report(id, kind, reason) {
    return req('/rest/v1/' + TABLE + '_reports', { method: 'POST', body: { script_id: id, kind: kind || 'other', reason: String(reason || '').slice(0, 300) }, prefer: 'return=minimal', auth: 'need' });
  }
  function played(id) {
    return token().then(function (tk) { if (!tk) return null; return req('/rest/v1/rpc/warmth_scr_played', { method: 'POST', body: { p_id: id }, auth: 'need' }); }).catch(function () { return null; });
  }

  root.WarmthScriptLib = {
    list: list, get: get, mine: mine, liked: liked, submit: submit, setVisibility: setVisibility, remove: remove,
    like: like, report: report, played: played, signedIn: signedIn, account: account,
    configured: function () { var c = cfg(); return !!(c.url && c.key); }
  };
})(typeof window !== 'undefined' ? window : this);

/* 餘溫 WARMTH OS · ANGEL TALK 玩家論壇的資料層（連網）
 *
 * 後端：Supabase Edge Function「llm」的 /forum/*（supabase/functions/llm/index.ts），資料表在 supabase/migrations/20261229_warmth_forum.sql。
 *   訪客也能發文、留言、刪自己的。按讚、檢舉、看「回覆我的」要登入。
 *   專案網址：YOWEN_AUTH_CONFIG；登入憑證：外殼（最上層頁面）的 YowenID.accessToken()（跟 os/char-lib.js 一樣）。
 *   後端還沒開通（遷移沒套、llm 沒部署）→ code 'not_ready'；這個版本沒有雲端 → 'nocloud'；連不上 → 'offline'。畫面照實說，絕不放假資料。
 *
 *   WarmthForum.list({ board, kind, sort: new|hot, q, mine, offset, limit }) → Promise<{ list, signedIn }>
 *   WarmthForum.get(id) → { post, comments }
 *   WarmthForum.post({ board, title, body, image, thumb, anon, kind, char_name }) → { id, status, hide_reason }
 *   WarmthForum.comment({ post, body, anon, kind, char_name }) / del({ post } | { comment }) / like(post, on) / report({ post, comment, kind, reason })
 *   WarmthForum.inbox() → { list, stats }；account() → { id, nick } | null；signedIn() → Promise<boolean>
 *   WarmthForum.compress(file) → Promise<{ image, thumb }>（原圖 1080px、縮圖 360px，webp，太大就降畫質）
 *   錯誤：Error，e.code＝login｜not_ready｜nocloud｜offline｜rate｜text｜gone｜dup｜bad，e.message 是可以直接給使用者看的話
 */
(function (root) {
  'use strict';
  if (root.WarmthForum) return;
  function top() { try { return root.top && root.top.document ? root.top : root; } catch (e) { return root; } }
  function cfg() {
    var c = root.YOWEN_AUTH_CONFIG;
    if (!c || !c.supabaseUrl) try { c = top().YOWEN_AUTH_CONFIG; } catch (e) { c = null; }
    c = c || {};
    return { url: String(c.supabaseUrl || '').replace(/\/+$/, '') };
  }
  // 在登入頁開啟的訪客視窗固定使用訪客代號，即使另一頁復原了帳號。
  var publicView = root.frameElement?.id === 'guestForumView';
  function yid() {
    if (publicView) return null;
    try { return top().YowenID || root.YowenID || null; } catch (e) { return root.YowenID || null; }
  }
  function token() {
    var Y = yid();
    if (!Y || typeof Y.accessToken !== 'function') return Promise.resolve('');
    return Promise.resolve().then(function () { return Y.accessToken(); }).then(function (x) { return x || ''; }, function () { return ''; });
  }
  function account() {
    try { var Y = yid(), a = Y && Y.session ? Y.session() : null; return a && typeof a === 'object' && a.id ? a : null; } catch (e) { return null; }
  }
  var guestKey = '';
  function guestToken(create) {
    if (guestKey) return guestKey;
    // warmth.local.* 不隨餘溫的雲端存檔上傳及還原。
    var key = 'warmth.local.forumGuest.v1';
    try { guestKey = localStorage.getItem(key) || ''; } catch (_) {}
    if (/^[a-f0-9]{64}$/.test(guestKey)) return guestKey;
    guestKey = '';
    if (!create) return '';
    var bytes = root.crypto.getRandomValues(new Uint8Array(32));
    guestKey = Array.from(bytes, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    try { localStorage.setItem(key, guestKey); } catch (_) {}
    return guestKey;
  }
  function signedIn() { return token().then(function (t) { return !!t; }); }
  function nick() { var a = account(); return String((a && (a.nick || a.login)) || '').replace(/@.*$/, '').trim().slice(0, 24); }
  function fail(code, msg) { var e = new Error(msg); e.code = code; return e; }
  var CODE = { FORUM_AUTH: 'login', FORUM_RATE: 'rate', FORUM_TEXT: 'text', FORUM_LINK: 'text', FORUM_GONE: 'gone', FORUM_NONE: 'gone', FORUM_DUP: 'dup', FORUM_SELF: 'bad', FORUM_IMAGE: 'bad', not_ready: 'not_ready' };

  /** opt：{ method, body, auth: 'need'（一定要登入）| 'try'（有登入就帶） } */
  function req(path, opt) {
    opt = opt || {};
    var c = cfg();
    if (!c.url) return Promise.reject(fail('nocloud', '這個版本沒有連上餘溫雲端，玩家論壇要連上雲端才看得到'));
    return (opt.noTk ? Promise.resolve('') : token()).then(function (tk) {
      if (opt.auth === 'need' && !tk) throw fail('login', '要登入餘溫帳號才能這樣做（設定 → 帳號與身分）');
      var h = { 'Content-Type': 'application/json' };
      if (tk) h.Authorization = 'Bearer ' + tk;
      else {
        if (opt.method === 'POST' && yid() && yid().mode === 'supabase' && account()) throw fail('login', '登入已過期，請重新登入再送出');
        var guest = guestToken(opt.method === 'POST' || !!opt.mine);
        if (guest) {
          h['x-warmth-forum-guest'] = guest;
          if (opt.body && 'author_name' in opt.body) opt.body.author_name = '';
        }
      }
      return fetch(c.url + '/functions/v1/llm' + path, { method: opt.method || 'GET', headers: h, body: opt.body === undefined ? undefined : JSON.stringify(opt.body), cache: 'no-store' })
        .then(function (r) {
          return r.text().then(function (txt) {
            var d = null; try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = null; }
            if (r.ok) return d;
            var code = d && d.code, msg = String((d && (d.error && d.error.message || d.error)) || '');
            // 登入過期：讀取改用訪客身分再試一次
            if (r.status === 401 && tk && opt.auth !== 'need' && (opt.method || 'GET') === 'GET') return req(path, Object.assign({}, opt, { noTk: true }));
            // 舊版後端（還沒有論壇）把不認得的路徑當成要登入：回 401 但沒有 FORUM_AUTH
            if (r.status === 401 && code !== 'FORUM_AUTH') throw fail('not_ready', '玩家論壇還沒開通：伺服器還沒有論壇的功能（要先更新後端）');
            if (r.status === 401) throw fail('login', '要登入餘溫帳號才能這樣做（設定 → 帳號與身分）');
            if (code && CODE[code]) throw fail(CODE[code], msg || '後端回了錯誤');
            if (r.status === 404 && !code) throw fail('not_ready', '玩家論壇還沒開通：伺服器還沒有論壇的功能（要先更新後端）');
            if (r.status === 503) throw fail('not_ready', msg || '玩家論壇還沒開通');
            if (r.status === 429) throw fail('rate', msg || '太頻繁了，等一下再試');
            throw fail('error', msg || ('後端出錯了（HTTP ' + r.status + '）'));
          });
        }, function () { throw fail('offline', '連不上玩家論壇，檢查網路後再試一次'); });
    });
  }
  function qs(o) {
    var a = [];
    Object.keys(o).forEach(function (k) { var v = o[k]; if (v !== undefined && v !== null && v !== '' && v !== false) a.push(k + '=' + encodeURIComponent(v === true ? '1' : v)); });
    return a.length ? '?' + a.join('&') : '';
  }

  var api = {
    v: 1,
    account: account, signedIn: signedIn, nick: nick,
    list: function (o) { o = o || {}; return req('/forum/list' + qs({ board: o.board, kind: o.kind, sort: o.sort, q: o.q, mine: !!o.mine, offset: o.offset || 0, limit: o.limit || 20 }), { auth: 'try', mine: !!o.mine }); },
    get: function (id) { return req('/forum/post' + qs({ id: id })); },
    post: function (o) { return req('/forum/post', { method: 'POST', auth: 'try', body: Object.assign({ author_name: nick() }, o) }); },
    comment: function (o) { return req('/forum/comment', { method: 'POST', auth: 'try', body: Object.assign({ author_name: nick() }, o) }); },
    del: function (o) { return req('/forum/delete', { method: 'POST', auth: 'try', body: o }); },
    like: function (post, on) { return req('/forum/like', { method: 'POST', auth: 'need', body: { post: post, on: !!on } }); },
    report: function (o) { return req('/forum/report', { method: 'POST', auth: 'need', body: o }); },
    inbox: function () { return req('/forum/inbox', { auth: 'need' }); },
    compress: compress
  };

  // ---------- 圖片：壓成 webp（不支援就 jpeg），原圖 1080px、縮圖 360px ----------
  function draw(img, max, q, type) {
    var s = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    var w = Math.max(1, Math.round((img.naturalWidth || img.width) * s)), h = Math.max(1, Math.round((img.naturalHeight || img.height) * s));
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(img, 0, 0, w, h);
    return cv.toDataURL(type, q);
  }
  function fit(img, max, limit) {
    var type = 'image/webp', out = draw(img, max, 0.82, type);
    if (!/^data:image\/webp/.test(out)) { type = 'image/jpeg'; out = draw(img, max, 0.82, type); }
    var q = 0.82, m = max;
    while (out.length > limit && (q > 0.4 || m > 480)) {
      if (q > 0.4) q -= 0.12; else m = Math.round(m * 0.8);
      out = draw(img, m, q, type);
    }
    if (out.length > limit) throw fail('bad', '這張圖太大了，換一張小一點的');
    return out;
  }
  function compress(file) {
    return new Promise(function (res, rej) {
      if (!file || !/^image\//.test(file.type || '')) { rej(fail('bad', '只能附圖片')); return; }
      if (file.size > 20 * 1024 * 1024) { rej(fail('bad', '圖片超過 20MB，換一張小一點的')); return; }
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        try { var r = { image: fit(img, 1080, 420000), thumb: fit(img, 360, 76000) }; URL.revokeObjectURL(url); res(r); }
        catch (e) { URL.revokeObjectURL(url); rej(e.code ? e : fail('bad', '這張圖讀不出來，換一張試試')); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(fail('bad', '這張圖讀不出來，換一張試試')); };
      img.src = url;
    });
  }

  root.WarmthForum = api;
})(window);

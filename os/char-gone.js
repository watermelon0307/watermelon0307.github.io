/* 餘溫 WARMTH · 刪掉角色之後，把 TA 從其他地方也清掉（外殼＝最上層頁面載入）
 *
 * 頁內後端刪角色（DELETE /api/characters/:id，index.app.js 的 CMA）會清聊天、記憶、信、朋友圈的貼文與留言；
 * 這裡接著清後端碰不到的：
 * 1. 玩家論壇（ANGEL TALK，在雲端）：你用 TA 名字發的貼文和留言 → POST /llm/forum/purge-char { char_name }。
 *    還沒登入、連不上、後端還沒更新：先記在這台裝置（warmth.chargone.forum），之後打開 App 或登入時再補刪（最多留 30 天）。
 *    還有另一位同名的角色就不刪（論壇只認名字）。
 * 2. 這台裝置裡的朋友圈（localStorage「warmth.moments」）：TA 的動態、留言、按讚、通知、分組，一起拿掉，
 *    桌面小工具讀的也是這一份，所以不用等打開朋友圈。
 * 3. 鍵名裡帶著 TA 編號的本機資料（各頁替 TA 存的設定）。
 *
 * window.YWCharGone(id, name, { dup })：後端呼叫；window.YWCharGone.flush()：手動補刪論壇。
 */
(function () {
  'use strict';
  var W = window;
  if (W.YWCharGone) return;
  var QKEY = 'warmth.chargone.forum', MAX_AGE = 30 * 864e5;
  // 朋友圈設計稿內建的角色代號（os/adapters.js 的 slotKey 用同一套）
  var SLOT = { '沈硯': 'yan', '江逾白': 'bai', '顧聞舟': 'zhou', '玄': 'xuan', '喬安': 'qiao' };
  function slotKey(id, name) { return SLOT[name] || ('c' + String(id).replace(/[^\w]/g, '').slice(-12)); }

  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 空間不夠就算了 */ } }

  // ---------- 1. 論壇 ----------
  function queue() { var q = lsGet(QKEY, []); return Array.isArray(q) ? q.filter(function (x) { return x && x.name && Date.now() - (x.at || 0) < MAX_AGE; }) : []; }
  function cfgUrl() { var c = W.YOWEN_AUTH_CONFIG || {}; return String(c.supabaseUrl || '').replace(/\/+$/, ''); }
  function token() {
    var Y = W.YowenID;
    if (!Y || typeof Y.accessToken !== 'function') return Promise.resolve('');
    return Promise.resolve().then(function () { return Y.accessToken(); }).then(function (t) { return t || ''; }, function () { return ''; });
  }
  var busy = false;
  function flush() {
    if (busy) return Promise.resolve(false);
    var q = queue(), url = cfgUrl();
    lsSet(QKEY, q);
    if (!q.length || !url) return Promise.resolve(true);
    busy = true;
    return token().then(function (tk) {
      if (!tk) return false;   // 沒登入：登入後再補
      var left = [];
      return q.reduce(function (p, x) {
        return p.then(function () {
          return fetch(url + '/functions/v1/llm/forum/purge-char', {
            method: 'POST', cache: 'no-store',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk },
            body: JSON.stringify({ char_name: x.name })
          }).then(function (r) {
            // 200：刪好了；400：名字不合法，留著也沒用。其他（還沒登入、後端還沒更新、伺服器忙）下次再試
            if (!(r.ok || r.status === 400)) left.push(x);
          }, function () { left.push(x); });
        });
      }, Promise.resolve()).then(function () {
        // 刪的時候可能又多了新的
        var now = queue().filter(function (x) { return !q.some(function (y) { return y.name === x.name && y.at === x.at; }); });
        lsSet(QKEY, left.concat(now));
        return !left.length;
      });
    }).then(function (ok) { busy = false; return ok; }, function () { busy = false; return false; });
  }

  // ---------- 2. 朋友圈（本機） ----------
  function pruneMoments(key) {
    var m = lsGet('warmth.moments', null);
    if (!m || !Array.isArray(m.posts)) return;
    var gone = function (k) { return k === key; }, keep = function (k) { return !gone(k); };
    m.posts = m.posts.filter(function (p) { return p && !gone(p.by); }).map(function (p) {
      var o = Object.assign({}, p);
      ['likes', 'seen', 'hide', 'men'].forEach(function (f) { if (Array.isArray(o[f])) o[f] = o[f].filter(keep); });
      if (Array.isArray(o.comments)) o.comments = o.comments.filter(function (c) { return c && !gone(c.by) && !gone(c.to); });
      if (o.poll && Array.isArray(o.poll.o)) o.poll = Object.assign({}, o.poll, { o: o.poll.o.map(function (x) { return Object.assign({}, x, { v: (x.v || []).filter(keep) }); }) });
      if (o.qa && Array.isArray(o.qa.qs)) o.qa = Object.assign({}, o.qa, { qs: o.qa.qs.filter(function (x) { return x && !gone(x.by); }) });
      return o;
    });
    if (Array.isArray(m.notes)) m.notes = m.notes.filter(function (n) { return n && !gone(n.by); });
    if (Array.isArray(m.groups)) m.groups = m.groups.map(function (g) { return Object.assign({}, g, { mem: (g.mem || []).filter(keep) }); });
    ['muted', 'lastBy', 'usedAt'].forEach(function (f) { if (m[f] && typeof m[f] === 'object') delete m[f][key]; });
    if (m.cfg && m.cfg.per) delete m.cfg.per[key];
    lsSet('warmth.moments', m);
  }

  // ---------- 3. 鍵名帶著 TA 編號的本機資料 ----------
  function pruneKeys(id) {
    id = String(id || '');
    if (id.length < 6) return;   // 太短的編號可能撞到別的鍵，不動
    var ks = [];
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(id) >= 0) ks.push(k); } } catch (e) { return; }
    ks.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) { /* 略過 */ } });
  }

  function gone(id, name, opt) {
    name = String(name || '').trim();
    opt = opt || {};
    try { pruneMoments(slotKey(id, name)); } catch (e) { console.warn('[char-gone] moments', e); }
    try { pruneKeys(id); } catch (e) { /* 略過 */ }
    if (name && !opt.dup) {
      var q = queue().filter(function (x) { return x.name !== name; });
      q.push({ name: name.slice(0, 24), at: Date.now() });
      lsSet(QKEY, q);
      setTimeout(flush, 300);
    }
    try { W.dispatchEvent(new CustomEvent('yw-char-gone', { detail: { id: String(id), name: name } })); } catch (e) { /* 略過 */ }
  }
  gone.flush = flush;
  gone.pending = function () { return queue().map(function (x) { return x.name; }); };
  gone.slotKey = slotKey;
  W.YWCharGone = gone;

  // 打開 App、登入之後、回到前景：把還沒刪成的論壇內容補刪
  setTimeout(flush, 8000);
  W.addEventListener('storage', function (e) { if (e.key === 'yowen_supabase_auth_v1' && e.newValue) setTimeout(flush, 1500); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && queue().length) setTimeout(flush, 1500); });
})();

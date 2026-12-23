/* 餘溫 WARMTH · 刪掉角色之後，把 TA 從其他地方也清掉（外殼＝最上層頁面載入）
 *
 * 頁內後端刪角色（DELETE /api/characters/:id，index.app.js 的 CMA）會清聊天、記憶、信、朋友圈的貼文與留言；
 * 這裡接著清後端碰不到的：
 * 1. 玩家論壇（ANGEL TALK，在雲端）：你用 TA 名字發的貼文和留言 → POST /llm/forum/purge-char { char_name }。
 *    還沒登入、連不上、後端還沒更新：先記在這台裝置（warmth.chargone.forum），之後打開 App 或登入時再補刪（最多留 30 天）。
 *    還有另一位同名的角色就不刪（論壇只認名字）。
 * 2. 這台裝置裡的朋友圈（localStorage「warmth.moments」）：TA 的動態、留言、按讚、通知、分組，一起拿掉，
 *    桌面小工具讀的也是這一份，所以不用等打開朋友圈。
 * 3. 依角色完整編號存放的本機設定，不比對帳號或其他角色的部分名稱。
 * 4. 只給這位的聊天外觀：專屬氣泡、背景、頭像裝飾，介面工作室的專屬設定。
 *
 * window.YWCharGone(id, name, { dup, ownsSlot })：後端呼叫；window.YWCharGone.flush()：手動補刪論壇。
 */
(function () {
  'use strict';
  var W = window;
  if (W.YWCharGone) return;
  var QKEY = 'warmth.chargone.forum', MAX_AGE = 30 * 864e5;
  // 朋友圈設計稿內建的角色代號（os/adapters.js 的 slotKey 用同一套）
  var SLOT = { '沈硯': 'yan', '江逾白': 'bai', '顧聞舟': 'zhou', '玄': 'xuan', '喬安': 'qiao' };
  function slotKey(id, name) { return Object.prototype.hasOwnProperty.call(SLOT,name) ? SLOT[name] : ('c' + String(id).replace(/[^\w]/g, '').slice(-12)); }

  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 空間不夠就算了 */ } }

  // ---------- 1. 論壇 ----------
  function queue(q = lsGet(QKEY, [])) {
    return Array.isArray(q) ? q.filter(function (x) {
      return x && typeof x.name === 'string' && x.name && Date.now() - (x.at || 0) < MAX_AGE;
    }) : [];
  }
  function cfgUrl() { var c = W.YOWEN_AUTH_CONFIG || {}; return String(c.supabaseUrl || '').replace(/\/+$/, ''); }
  function token() {
    var Y = W.YowenID;
    if (!Y || typeof Y.accessToken !== 'function') return Promise.resolve('');
    return Promise.resolve().then(function () { return Y.accessToken(); }).then(function (t) { return t || ''; }, function () { return ''; });
  }
  // 取回舊存檔後，同名角色可能已經回來。只在原本的帳號及可寫分頁補送，
  // 確認每一筆前再核對一次本機名單。未送出的工作繼續留在原裝置。
  function subject(tk) {
    try {
      var payload = tk.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(payload)).sub;
    } catch (e) { return ''; }
  }
  var active = null;
  function stop() {
    if (active) active.abort();
    active = null;
  }
  ['yw:owner-leaving', 'yw:writer-paused', 'yowen:logout'].forEach(function (event) {
    document.addEventListener(event, stop);
  });
  async function flush() {
    if (active) return false;
    var owner = W.YWIdn, account = owner?.account, scope = owner?.scope;
    function current() {
      return owner && owner === W.YWIdn && owner.account === account && owner.scope === scope &&
        owner.isCurrent?.() !== false && W.ywLock?.writable?.() !== false;
    }
    if (!current()) return false;
    var raw = lsGet(QKEY, []), q = queue(raw), url = cfgUrl();
    if (Array.isArray(raw) && raw.length !== q.length) lsSet(QKEY, q);
    if (!q.length) return true;
    if (!url || !owner.account || !W.__yuwenLocal?.ok) return false;
    var ctl = active = new AbortController(), signal = ctl.signal;
    try {
      var tk = await token();
      if (!tk || subject(tk) !== owner.account || !current() || signal.aborted) return false;
      for (const item of q) {
        if (!current() || signal.aborted) return false;
        const timer = setTimeout(function () { ctl.abort(); }, 15000);
        try {
          const res = await fetch('/api/characters?view=labels', { signal: signal });
          if (!res.ok) return false;
          const labels = await res.json();
          if (!Array.isArray(labels) || !current() || signal.aborted) return false;
          if (labels.some(function (row) { return String(row.name || '').trim().slice(0, 24) === item.name; })) continue;
          const matches = function (x) { return x.name === item.name && x.at === item.at; };
          if (!queue().some(matches)) continue;
          const reply = await fetch(url + '/functions/v1/llm/forum/purge-char', {
            method: 'POST', cache: 'no-store', signal: signal,
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk },
            body: JSON.stringify({ char_name: item.name })
          });
          const invalid = reply.status === 400 && (await reply.json())?.code === 'FORUM_CHAR';
          if (!current() || signal.aborted) return false;
          // 只移除剛完成的那筆，不覆寫等待時加入或重新排程的項目。
          if (reply.ok || invalid) lsSet(QKEY, queue().filter(function (x) { return !matches(x); }));
        } finally { clearTimeout(timer); }
      }
      return queue().length === 0;
    } catch (e) { return false; }
    finally { if (active === ctl) active = null; }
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

  // ---------- 3. 只清除這位角色的設定 ----------
  function pruneKeys(id) {
    id = String(id || '');
    if (!id) return;
    // Local storage also holds the active account, offline install markers,
    // per-room settings and other characters. An id can be a prefix of
    // another id. Let the identity wrapper scope these exact keys.
    var keys = [
      'warmth.aff.',
      'warmth.together.', 'warmth.chat.look.character.', 'warmth.state.ev.',
      'warmth.mem.eyes.', 'warmth.mem.meta.'
    ].map(function (prefix) { return prefix + id; });
    try { keys.push('warmth.local.wake.v1.' + encodeURIComponent(id)); } catch (e) { /* invalid imported id */ }
    // Older bond keys have overlapping names ("chk.x" may itself
    // be a role id). Delete only unambiguous preferences.
    var db = W.YWVecMemApp && W.YWVecMemApp.db;
    try {
      if (db) {
        var ids = new Set(db.all('SELECT id FROM characters').map(function (row) { return row.id; }));
        if (!/^(chk|inv)\./.test(id) || !ids.has(id.slice(4))) keys.push('warmth.bond.' + id);
        if (!ids.has('chk.' + id)) keys.push('warmth.bond.chk.' + id);
        if (!ids.has('inv.' + id)) keys.push('warmth.bond.inv.' + id);
        // Chat wallpapers use the same shortened id regardless of name.
        var slot = slotKey(id, '');
        if (localStorage.getItem('warmth.chat.wallimg.' + slot) !== null &&
            !Array.from(ids).some(function (other) { return slotKey(other,'') === slot; }))
          keys.push('warmth.chat.wallimg.' + slot);
      }
    } catch (e) { /* keep ambiguous keys */ }
    // 行跡（os/travel-steps.js）：給過 TA 看的那幾行地點跟著拿掉，行跡本身是使用者的，不動
    try {
      var steps = lsGet('warmth.local.travel.share', null);
      if (steps && steps.by && Object.prototype.hasOwnProperty.call(steps.by, id)) { delete steps.by[id]; lsSet('warmth.local.travel.share', steps); }
    } catch (e) { /* 略過 */ }
    keys.forEach(function (key) { try { localStorage.removeItem(key); } catch (e) { /* 略過 */ } });
  }

  // 只給這一位的外觀：聊天室的專屬氣泡、背景、頭像裝飾（warmth.chat.look），介面工作室的「專屬設定」
  function pruneLook(slot) {
    var has = function (o) { return !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, slot); };
    var L = lsGet('warmth.chat.look', null), k = lsGet('warmth.os.skin', null), ch = false;
    if (L && slot !== 'all' && slot !== 'me') ['bub', 'wall', 'deco'].forEach(function (f) { if (has(L[f])) { delete L[f][slot]; ch = true; } });
    if (ch) lsSet('warmth.chat.look', L);
    if (k && has(k.who)) { delete k.who[slot]; lsSet('warmth.os.skin', k); }
    ['warmth.tokens', 'warmth.bubbles'].forEach(function (key) { var t = lsGet(key, null); if (t && has(t.binds)) { delete t.binds[slot]; lsSet(key, t); } });
  }

  function gone(id, name, opt) {
    name = String(name || '').trim();
    opt = opt || {};
    try { if (opt.ownsSlot !== false) pruneMoments(slotKey(id, name)); } catch (e) { console.warn('[char-gone] moments', e); }
    try { pruneKeys(id); } catch (e) { /* 略過 */ }
    try { if (opt.ownsSlot !== false) pruneLook(slotKey(id, name)); } catch (e) { /* 略過 */ }
    if (name && !opt.dup) {
      name = name.slice(0, 24);
      var q = queue().filter(function (x) { return x.name !== name; });
      q.push({ name: name, at: Date.now() });
      lsSet(QKEY, q);
      setTimeout(flush, 300);
    }
    try { W.dispatchEvent(new CustomEvent('yw-char-gone', { detail: { id: String(id), name: name, ownsSlot: opt.ownsSlot !== false } })); } catch (e) { /* 略過 */ }
  }
  // The legacy timeline identifies the first visible role per slot.
  // Resolve that owner BEFORE deleting any rows, in the same order as
  // /api/characters and moments-live.applyChars. No private data is read.
  gone.ownsSlot = function (db,id) {
    try {
      var roles = db.all("SELECT id,name FROM characters WHERE kind <> 'npc' ORDER BY pinned DESC, kind = 'official', created_at");
      var seen = new Set();
      for (var i = 0; i < roles.length; i++) {
        var role = roles[i];
        if (!role.id || !role.name) continue;
        var key = slotKey(role.id,role.name);
        if (role.id === id) return !seen.has(key);
        seen.add(key);
      }
    } catch (e) { /* preserve a slot whose owner cannot be checked */ }
    return false;
  };
  gone.flush = flush;
  gone.pending = function () { return queue().map(function (x) { return x.name; }); };
  gone.slotKey = slotKey;
  W.YWCharGone = gone;

  // 打開 App、登入之後、回到前景：把還沒刪成的論壇內容補刪
  setTimeout(flush, 8000);
  W.addEventListener('storage', function (e) { if (e.key === 'yowen_supabase_auth_v1' && e.newValue) setTimeout(flush, 1500); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && queue().length) setTimeout(flush, 1500); });
})();

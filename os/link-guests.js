/* 聯機好友 · 你帶進聊天室的 AI 角色，在背景照樣回話（window.WarmthGuests）
 *
 * 只在最外層的外殼（index.html）跑。角色的人設留在這台裝置，回話由你自己設定的模型產生（POST /api/link/reply），
 * 再用角色的名義發到聊天室（WarmthLink.send，kind 'bot'）。以前這件事在聊天室那一頁（os/link.js）做，離開聊天室角色就安靜；
 * 放在外殼之後，只要這台裝置開著 WARMTH，離開聊天室、去別的 App，角色都照樣回話。
 * App 關掉、放到背景（手機會暫停背景的網頁）就停；回到前景時，離開不到 5 分鐘的補回，超過 5 分鐘的那段不回了（太舊）。
 *
 * 盯哪些聊天室：這台裝置記著帶了角色的聊天室（localStorage warmth.link.guest.<我的聯機 id>＝{ 聊天室 id: { key, charId, name, every } }，
 * 由 link.js 帶角色進來時寫、請 TA 離開時刪）。每個聊天室用 WarmthLink.watchRoom 收新訊息（即時通知＋輪詢補抓）。
 * 同一台裝置開了好幾個分頁時只有一個分頁負責（navigator.locks），不會重複回。
 *
 * 聊天室那一頁（os/link.js）用：
 *   sync()             帶角色進來、請 TA 離開之後：照新的設定盯（localStorage 改了也會自己發現；「每句都回」每次都重新讀）
 *   nudge(room, msg)   自己剛送出一句：不用等輪詢就決定要不要接
 *   typing(room)       正在打字的角色名字（沒有就是 ''）
 * 外殼的 window 上的事件：warmth:guest-typing { room, name }、warmth:guest-sent { room, msg }（剛用角色名義送出的那一則）、
 *   warmth:guest-note { room, text }（例如還沒設定 AI：聊天室開著就提示一下）
 */
(function () {
  'use strict';
  if (window.WarmthGuests) return;
  try { if (window.top !== window) return; } catch (e) { return; }
  var L = window.WarmthLink;
  if (!L) return;

  /* 帶來的角色什麼時候接話
     - 真人的文字，或「別人帶來的角色」說的話，叫到 TA 的名字（或開了「每句都回」）就接；自己帶來的角色說的話不接。
     - 角色之間可以互相接話，但沒有真人插話時，所有角色加起來最多連著說 BOT_RUN 句，之後安靜等真人（伺服器那邊的回話函式也會再擋一次）。
     - 好幾個角色要接同一句時照順序來：名字先被叫到的先說，後面的晚一點開始；排在前面、又被叫到名字的角色（一定會回）
       還沒說話時先等 TA 說完，最多 BOT_HOLD（TA 的主人可能沒開 App），這樣才看得到 TA 說了什麼，不會搶話。
     - 像真人打字：模型寫好之後照字數算打字的時間（一個字 BOT_TYPE＝0.75～1.2 秒，每一則隨機挑一個速度，模型寫的時間算在裡面），打完才送出。
       伺服器擋同一個角色 6 秒內說第二句，所以很短的句子最少也等到 BOT_GAP；剛好被伺服器說太快，就等一下再送，不把回好的話丟掉。
     - 打字的時候別的角色先說了話，或又有人叫 TA：像真人一樣看完再改寫一次（只改一次），不各說各的；送出前也會再看一眼有沒有新的話。
     - 授權還沒讀到、App 在背景時先記著，之後補回；收到超過 BOT_STALE 還沒回的就不回了。一批新訊息最多回一次。 */
  var BOT_GAP = 6200, BOT_RUN = 4, BOT_TURN = 2000, BOT_HOLD = 30000, BOT_STALE = 5 * 60000, BOT_TYPE = [750, 1200], AWAY = 5 * 60000, KEEP = 160;
  var rooms = {}, ignored = {}, me = null, acct = null, gen = 0, jobs = 0, hiddenAt = document.hidden ? Date.now() : 0;

  function noop() {}
  function delay(ms) { return new Promise(function (ok) { setTimeout(ok, Math.max(0, ms)); }); }
  function emit(name, detail) { try { window.dispatchEvent(new CustomEvent('warmth:guest-' + name, { detail: detail })); } catch (e) { /* 略過 */ } }
  function each(fn) { Object.keys(rooms).forEach(function (id) { fn(rooms[id]); }); }
  function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function store() { return (me && me.id && read('warmth.link.guest.' + me.id)) || {}; }
  /** 這台裝置帶過角色嗎（還不知道自己的聯機 id 時用；沒帶過就不用跟伺服器打招呼） */
  function anyStored() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i), v = k && k.indexOf('warmth.link.guest.') === 0 ? read(k) : null;
        if (v && Object.keys(v).length) return true;
      }
    } catch (e) { /* 略過 */ }
    return false;
  }
  /** 這個聊天室裡我帶來的角色在這台裝置的設定（請 TA 離開了、換了一個角色就是 null）：每次都重新讀，「每句都回」改了馬上算數 */
  function cfgOf(R) { var c = store()[R.id]; return c && R.mine && c.key === R.mine.key && c.charId ? c : null; }
  function gone(R) { return R.dead || !R.mine || !cfgOf(R); }
  function lastId(R) { return R.msgs.length ? R.msgs[R.msgs.length - 1].id : 0; }
  /** 打這一句要多久（毫秒）：空白不算，一個字 0.75～1.2 秒 */
  function typingMs(text) { var n = Array.from(String(text || '').replace(/\s+/g, '')).length; return Math.round(n * (BOT_TYPE[0] + Math.random() * (BOT_TYPE[1] - BOT_TYPE[0]))); }
  function own(R, m) { return m.kind === 'bot' && (m.sender === (me && me.id) || !!(m.meta && R.mine && m.meta.key === R.mine.key)); }
  /** 這一句會讓我帶來的角色接話嗎（叫到名字，或開了「每句都回」） */
  function calls(R, m, cfg) {
    if (!cfg || m.recalled || (m.kind !== 'text' && m.kind !== 'bot') || own(R, m)) return false;   // 系統訊息、圖片、表情不觸發
    return !!cfg.every || String(m.body || '').toLowerCase().indexOf(String(R.mine.name).toLowerCase()) >= 0;
  }
  function setTyping(R, name) { if (R.typing === name) return; R.typing = name; emit('typing', { room: R.id, name: name }); }
  function note(R, kind, text) { if (R.told[kind]) return; R.told[kind] = 1; emit('note', { room: R.id, text: text }); }

  /** 最後一句真人的文字之後，連著有幾句是角色說的（系統訊息、圖片、表情不算數，跟伺服器給模型看的範圍一樣只看文字） */
  function botRun(R) {
    var n = 0;
    for (var i = R.msgs.length - 1; i >= 0; i--) {
      var m = R.msgs[i];
      if (m.recalled || (m.kind !== 'text' && m.kind !== 'bot')) continue;
      if (m.kind !== 'bot') break;
      n++;
    }
    return n;
  }
  /** 好幾個角色要接這一句時的順序：先被叫到名字的先，其餘照代號排（每台裝置算出來都一樣）。
      回傳我帶來的排第幾，和排在我前面、被叫到名字的角色代號（TA 們會先說，要等） */
  function order(R, m) {
    var t = String(m.body || '').toLowerCase(), at = function (g) { var n = String(g.name || '').toLowerCase(), i = n ? t.indexOf(n) : -1; return i < 0 ? 1e9 : i; };
    var gs = ((R.info && R.info.guests) || []).filter(function (g) { return !(m.kind === 'bot' && m.meta && m.meta.key === g.key); });
    gs.sort(function (a, b) { return at(a) - at(b) || (String(a.key) < String(b.key) ? -1 : String(a.key) > String(b.key) ? 1 : 0); });
    var i = 0; while (i < gs.length && !(R.mine && gs[i].key === R.mine.key)) i++;
    if (i >= gs.length) i = 0;
    return { rank: i, before: gs.slice(0, i).filter(function (g) { return at(g) < 1e9; }).map(function (g) { return g.key; }) };
  }

  // ---------- 收到新訊息 ----------
  function incoming(R, list, res) {
    if (R.dead) return;
    var have = {}, added = [];
    R.msgs.forEach(function (m) { have[m.id] = m; });
    (list || []).forEach(function (m) {
      if (!m || !m.id || have[m.id]) return;
      if (m.kind === 'system' && m.meta && m.meta.recall && have[m.meta.recall]) { var o = have[m.meta.recall]; o.recalled = true; o.body = ''; }
      R.msgs.push(m); have[m.id] = m; added.push(m);
    });
    if (!added.length) return;
    R.msgs.sort(function (a, b) { return a.id - b.id; });
    if (R.msgs.length > KEEP) R.msgs.splice(0, R.msgs.length - KEEP);
    if (R.skip) return;                                    // App 剛從背景回來：還在確認哪些是離開時的舊話
    var P = R.pending;
    if (P && !P.revised && fresher(R, P.seen)) revise(R, P);
    consider(R, added);
  }
  /** 有新訊息：我帶來的角色要不要接話 */
  function consider(R, added) {
    var cfg = cfgOf(R), hit = null;
    if (!cfg) return;
    added.forEach(function (m) { if (m.id > R.done && calls(R, m, cfg)) hit = m; });
    if (!hit) return;
    if (hit.kind === 'bot' && botRun(R) >= BOT_RUN) return;   // 角色已經連著聊好幾句了：等真人
    var o = order(R, hit);
    R.want = hit.id; R.wait = 600 + o.rank * BOT_TURN; R.after = o.before; R.wantAt = Date.now();   // 用這台收到的時間算，不受裝置時鐘快慢影響
    soon(R);
  }
  function soon(R) {
    if (R.dead || R.job || !R.want) return;
    clearTimeout(R.t); R.t = setTimeout(function () { speak(R); }, R.wait || 600);   // 打字的時間和 BOT_GAP 在模型寫好之後算
  }
  function speak(R) {
    if (R.dead || R.job || !R.want) return;
    if (!cfgOf(R) || R.want <= R.done || Date.now() - (R.wantAt || 0) > BOT_STALE) { R.want = 0; return; }   // 請 TA 離開了、已經回過、收到太久了
    if (document.hidden || !R.scope || !R.scope.enabled) return;   // 先記著：回到前景、讀到授權時再試
    var w0 = R.want, wait = (R.after || []).filter(function (k) { return !R.msgs.some(function (m) { return m.id > w0 && m.kind === 'bot' && m.meta && m.meta.key === k; }); });
    if (wait.length && Date.now() - R.wantAt < BOT_HOLD) { clearTimeout(R.t); R.t = setTimeout(function () { speak(R); }, 400); return; }   // 先被叫到的角色還沒說：再等一下
    var want = R.want;
    R.want = 0; R.done = Math.max(R.done, want, lastId(R));   // 一批最多回一次：這之前的都算回過了
    R.job = ++jobs;
    write(R, R.job, want, false);
  }
  /** 請模型寫一句（revised：打字到一半看到新的話，重寫的那一次） */
  function write(R, job, target, revised) {
    var cfg = cfgOf(R), g = R.mine, t0 = Date.now();
    if (!cfg || !R.scope) return finish(R, job);
    setTyping(R, g.name);                                  // 聊天室標題下面顯示「… 正在輸入…」
    reply({ characterId: cfg.charId, roomId: R.id, messageId: target, owner: String((me && me.nickname) || ''), epoch: R.scope.epoch }).then(function (r) {
      if (R.job !== job) return;
      if (gone(R)) return finish(R, job);                    // 這段時間請 TA 離開了
      if (!r || !r.text) { if (r && r.mock) note(R, 'mock', '還沒設定 AI，' + g.name + ' 沒辦法回話'); return finish(R, job); }
      var seen = Math.max(Number(r.seen) || 0, target);
      if (seen > R.done) R.done = seen;                      // 模型已經看過的話（例如剛好先到的其他角色那句）算回過了
      if (R.want && R.want <= R.done) R.want = 0;
      var P = R.pending = { job: job, target: target, text: String(r.text).slice(0, 2000), epoch: r.epoch, seen: seen, revised: revised, t: 0 };
      if (!revised && fresher(R, seen)) return revise(R, P);  // 寫的時候就有人先說了
      P.t = setTimeout(function () { ready(R, P); }, Math.max(typingMs(P.text) - (Date.now() - t0), R.at + BOT_GAP - Date.now(), 0));
    }, function (e) {
      if (R.job !== job) return;
      if (e && /找不到這個角色|拉黑/.test(e.message || '')) note(R, 'err', g.name + ' 沒辦法回話：' + e.message);
      finish(R, job);
    });
  }
  /** 模型寫好之後才有的新話：別的角色說的，或又叫到我帶來的角色的 */
  function fresher(R, seen) { var cfg = cfgOf(R); return R.msgs.some(function (m) { return m.id > seen && !m.recalled && (m.kind === 'bot' ? !own(R, m) : calls(R, m, cfg)); }); }
  function revise(R, P) {
    clearTimeout(P.t); if (R.pending === P) R.pending = null;
    var cfg = cfgOf(R), to = P.target;
    R.msgs.forEach(function (m) { if (m.id > P.seen && !m.recalled && (m.kind === 'bot' ? !own(R, m) : calls(R, m, cfg))) to = m.id; });
    if (R.msgs.some(function (m) { return m.id === to && m.kind === 'bot'; }) && botRun(R) >= BOT_RUN) return finish(R, P.job);   // 角色們已經說夠多了
    write(R, P.job, to, true);
  }
  /** 打完了：送出前再看一眼有沒有新的話（有就改寫），沒有就送 */
  function ready(R, P) {
    if (R.pending !== P || R.job !== P.job) return;
    if (gone(R)) return finish(R, P.job);
    L.messages(R.id, { after: lastId(R), limit: 50 }).then(function (res) { incoming(R, (res && res.messages) || []); }, noop).then(function () {
      if (R.pending !== P || R.job !== P.job) return;         // 看到新的話，正在改寫
      R.pending = null;
      if (gone(R)) return finish(R, P.job);
      return send(R, P.text, P.epoch, L.clientId(), 0).catch(noop).then(function () { finish(R, P.job); });
    });
  }
  function finish(R, job) {
    if (R.job !== job) return;
    R.job = 0; if (R.pending) { clearTimeout(R.pending.t); R.pending = null; }
    setTyping(R, '');
    if (R.want) soon(R);
  }
  /** 放下正在寫、正在打的那一句（App 在背景太久、角色離開了） */
  function abandon(R) {
    clearTimeout(R.t); R.want = 0;
    if (R.pending) clearTimeout(R.pending.t);
    R.pending = null; R.job = 0; setTyping(R, '');
  }
  /** 用角色的名義送出去；伺服器說太快（LINK_RATE）就等一下再送一次（同一個 client id，不會重複） */
  function send(R, text, epoch, cid, tries) {
    return L.send(R.id, 'bot', text, { epoch: epoch }, cid).then(function (m) {
      R.at = Date.now();
      if (!m || !m.id) return;
      incoming(R, [m]);
      emit('sent', { room: R.id, msg: m });
    }, function (e) {
      if (e && e.code === 'LINK_RATE' && !tries) return delay(BOT_GAP).then(function () { if (!gone(R)) return send(R, text, epoch, cid, 1); });
      throw e;
    });
  }
  /** 你自己的模型寫一句（頁內後端；人設只在這台裝置組成提示詞） */
  function reply(body) {
    return window.fetch('/api/link/reply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (res) {
      return res.text().then(function (s) {
        var j = null; try { j = s ? JSON.parse(s) : null; } catch (e) { j = null; }
        if (!res.ok) throw new Error((j && j.error) || ('HTTP ' + res.status));
        return j;
      });
    });
  }

  // ---------- 盯哪些聊天室 ----------
  function watch(id, key, my) {
    var R = rooms[id] = { id: id, key: key, msgs: [], info: null, mine: null, scope: null, watcher: null, done: 0, want: 0, wantAt: 0, wait: 600, after: [],
      job: 0, pending: null, at: 0, t: 0, told: {}, typing: '', skip: false, dead: false };
    Promise.all([L.room(id), L.messages(id, { limit: 40 })]).then(function (r) {
      if (R.dead || my !== gen) return;
      if (!setInfo(R, r[0])) return;
      R.msgs = (r[1].messages || []).slice(-KEEP);
      R.done = Math.max(lastId(R), Number(r[1].last_id) || 0);   // 開始盯之前的話不回
      loadScope(R);
      R.watcher = L.watchRoom(id, { after: lastId(R), rev: r[0].rev, cleared: r[1].cleared, first: 1500,
        onMessages: function (list, res) { incoming(R, list, res); },
        onRev: function () { refresh(R); },
        onClear: function (upto) { R.msgs = R.msgs.filter(function (m) { return m.id > upto; }); },
        onGone: function () { forget(R); } });
    }, function (e) {
      if (R.dead) return;
      if (e && e.code === 'LINK_FORBIDDEN') return forget(R);   // 不在這個聊天室了
      drop(R); later(20000);                                    // 連不上：等一下再試
    });
  }
  /** 讀到聊天室資料：我帶來的角色還在嗎 */
  function setInfo(R, info) {
    R.info = info || null; R.mine = null;
    ((info && info.guests) || []).forEach(function (g) { if (g.mine) R.mine = g; });
    if (R.mine && R.mine.key === R.key) return true;
    forget(R);                                                  // 角色被請出去了，或在別的地方換了一個：這台裝置的設定用不上了
    return false;
  }
  function refresh(R) {
    L.room(R.id).then(function (info) { if (!R.dead && setInfo(R, info)) loadScope(R); }, function (e) { if (!R.dead && e && e.code === 'LINK_FORBIDDEN') forget(R); });
  }
  function loadScope(R) {
    return L.rpc('ai', { p_room: R.id }).then(function (s) { if (R.dead) return; R.scope = s || null; if (R.want && !R.job) soon(R); }, noop);
  }
  function drop(R) {
    if (R.dead) return;
    abandon(R); R.dead = true;
    if (R.watcher) R.watcher.stop();
    if (rooms[R.id] === R) delete rooms[R.id];
  }
  function forget(R) { ignored[R.id] = R.key; drop(R); }
  function stopAll() { gen++; each(drop); rooms = {}; ignored = {}; me = null; }

  var syncing = null, again = false, laterT = 0;
  function later(ms) { clearTimeout(laterT); laterT = setTimeout(sync, ms); }
  /** 照這台裝置的設定，決定要盯哪些聊天室（同時叫很多次只做一次） */
  function sync() {
    if (syncing) { again = true; return syncing; }
    syncing = run().catch(noop).then(function () { syncing = null; if (again) { again = false; return sync(); } });
    return syncing;
  }
  function run() {
    var Y = window.YowenID;
    if (!Y) return Promise.resolve();
    return Promise.resolve(Y.ready ? Y.ready() : null).catch(noop).then(function () {
      Y = window.YowenID;
      var s = L.session(), a = (s && s.id) || '';
      if (!Y || Y.mode !== 'supabase' || !a) { if (acct) stopAll(); acct = ''; return; }
      if (a !== acct) { stopAll(); L.bindInbox(); acct = a; }    // 換了帳號：前一個帳號的聊天室都不盯了
      if (!me && !anyStored()) return;
      var my = gen;
      return lock().then(function () { return my === gen ? L.ready() : null; }).then(function (st) {
        if (my !== gen || !st) return;
        if (st.state !== 'ok' || !st.me) { if (st.state === 'offline') later(30000); return; }
        me = st.me;
        var want = store(), keep = {};
        Object.keys(want).forEach(function (id) {
          var c = want[id]; if (!c || !c.key || !c.charId) return;
          keep[id] = 1;
          if (ignored[id] === c.key) return;
          var R = rooms[id];
          if (R && R.key !== c.key) { drop(R); R = null; }
          if (!R) watch(id, c.key, my);
        });
        each(function (R) { if (!keep[R.id]) drop(R); });
      });
    });
  }
  /** 同一台裝置開了好幾個分頁：只有一個分頁讓角色回話（其他分頁等它關掉再接手） */
  var lockP = null;
  function lock() {
    if (lockP) return lockP;
    var M = navigator.locks;
    if (!M || typeof M.request !== 'function') return (lockP = Promise.resolve());
    lockP = new Promise(function (ok) { M.request('warmth.link.guests', function () { ok(); return new Promise(noop); }).catch(function () { ok(); }); });
    return lockP;
  }

  // App 到背景再回來：不到 5 分鐘就補回剛剛記著的；超過 5 分鐘，離開時的話都不回了（太舊），打到一半的那句也不送了
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    var away = hiddenAt && Date.now() - hiddenAt > AWAY; hiddenAt = 0;
    each(function (R) {
      if (!away) { if (R.want && !R.job) { R.wait = 600; soon(R); } return; }
      abandon(R); R.skip = true;
      L.messages(R.id, { limit: 1 }).then(function (res) { R.done = Math.max(R.done, Number(res && res.last_id) || 0, lastId(R)); }, function () { R.done = Math.max(R.done, lastId(R)); }).then(function () {
        if (R.dead) return;
        R.skip = false;
        consider(R, R.msgs.filter(function (m) { return m.id > R.done; }));
      });
    });
  });
  // 登入、登出、換帳號；聊天室那一頁改了設定（同一個網站的其他頁框寫 localStorage 時，這裡會收到 storage 事件）
  document.addEventListener('yowen:logout', function () { stopAll(); acct = ''; });
  document.addEventListener('yowen:authenticated', function () { L.bindInbox(); sync(); });
  window.addEventListener('storage', function (e) { if (!e.key || e.key.indexOf('warmth.link.guest.') >= 0) sync(); });

  window.WarmthGuests = {
    sync: sync,
    nudge: function (room, m) {
      var R = rooms[room]; if (!R || R.dead || !m || !m.id) return;
      try { m = JSON.parse(JSON.stringify(m)); } catch (e) { return; }
      if (R.skip) { R.skip = false; R.done = Math.max(R.done, m.id - 1); }
      incoming(R, [m]);
      if (R.watcher) R.watcher.now();
    },
    typing: function (room) { var R = rooms[room]; return (R && !R.dead && R.typing) || ''; }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { sync(); }, { once: true }); else sync();
})();

/* 聯機好友 · 你帶進聊天室的 AI 角色，在背景照樣回話（window.WarmthGuests）
 *
 * 只在最外層的外殼（index.html）跑。角色的人設留在這台裝置，回話由你自己設定的模型產生（POST /api/link/reply），
 * 再用角色的名義發到聊天室（WarmthLink.send，kind 'bot'）。以前這件事在聊天室那一頁（os/link.js）做，離開聊天室角色就安靜；
 * 放在外殼之後，只要這台裝置開著 WARMTH，離開聊天室、去別的 App，角色都照樣回話。
 * App 關掉、放到背景（手機會暫停背景的網頁）就停；回到前景時，離開不到 5 分鐘的補回，超過 5 分鐘的那段不回了（太舊）。
 *
 * 主人不在時也能說話（預設開；資料庫 supabase/migrations/20270113_warmth_link_away.sql，後端 supabase/functions/llm 的 /link/away）：
 *   這台裝置把你帶來的角色的角色卡（人設 1200 字內、每句都回）存到伺服器，只有後端讀得到；App 開著、這台會回話時每 25 秒報一次「我在」，
 *   放到背景馬上報「不在」。你不在的時候，叫到 TA 的成員的 App 請官方模型代 TA 說話，費用扣叫 TA 的那個人。
 *   反過來，別人帶來的角色主人不在時，你說的話（或你帶來的角色說的話）叫到 TA，這台就請官方模型代說，扣你自己的對話額度。
 *
 * 盯哪些聊天室：這台裝置記著帶了角色的聊天室（localStorage warmth.link.guest.<我的聯機 id>＝{ 聊天室 id: { key, charId, name, every, away } }，
 * 由 link.js 帶角色進來時寫、請 TA 離開時刪）。away＝「我不在時也能聊」：新帶進來的預設 true；這個開關出現之前帶進來的沒有這一項，
 * 當成關著（當時說好只傳名字、頭像和說出來的話），主人在角色的小卡裡打開才存角色卡。每個聊天室用 WarmthLink.watchRoom 收新訊息（即時通知＋輪詢補抓）。
 * 同一台裝置開了好幾個分頁時只有一個分頁負責（navigator.locks），不會重複回。
 *
 * 聊天室那一頁（os/link.js）用：
 *   sync()                   帶角色進來、請 TA 離開、改了開關之後：照新的設定盯（localStorage 改了也會自己發現；「每句都回」每次都重新讀）
 *   nudge(room, msg, hint)   自己剛送出一句：不用等輪詢就決定要不要接；hint.replyKey＝引用的是哪個角色說的話
 *   typing(room)             正在打字的角色名字（沒有就是 ''；包括正在代說的別人的角色）
 * 外殼的 window 上的事件：warmth:guest-typing { room, name }、warmth:guest-sent { room, msg }（剛用角色名義送出、或代說貼出的那一則）、
 *   warmth:guest-note { room, text }（例如還沒設定 AI、代說時額度用完：聊天室開著就提示一下）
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
     - 授權還沒讀到、App 在背景時先記著，之後補回；收到超過 BOT_STALE 還沒回的就不回了。一批新訊息最多回一次。
     - 你不在時別人的 App 已經請官方模型替 TA 回了（client_id 'away:…'）：那之前的話都算回過了，這台不再回一次。 */
  var BOT_GAP = 6200, BOT_RUN = 4, BOT_TURN = 2000, BOT_HOLD = 30000, BOT_STALE = 5 * 60000, BOT_TYPE = [750, 1200], AWAY = 5 * 60000, KEEP = 160;
  var ALIVE_EVERY = 25000, AWAY_RETRY = 3, AWAY_SHOW = 1200;   // 主人的裝置 60 秒內報過「我在」就等它回：每 20 秒再問一次，最多 3 次（突然關掉、沒報到「不在」也接得上）
  var rooms = {}, ignored = {}, me = null, acct = null, gen = 0, jobs = 0, hiddenAt = document.hidden ? Date.now() : 0;
  var cardOff = false, aliveT = 0, lastTok = '';
  var away = { off: false, cards: {}, info: {}, asked: {}, typing: {}, told: {} };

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
  /** 代說貼出的那一則（client_id 'away:觸發的那則:模型看到哪一則'）：回傳模型看到的最後一則，不是代說的就是 0 */
  function awaySeen(m) { var x = /^away:(\d+):(\d+)$/.exec(String((m && m.cid) || '')); return x ? Number(x[2]) : 0; }
  /** 這一句會讓我帶來的角色接話嗎（叫到名字、引用 TA 說的話，或開了「每句都回」） */
  function calls(R, m, cfg) {
    if (!cfg || m.recalled || (m.kind !== 'text' && m.kind !== 'bot') || own(R, m)) return false;   // 系統訊息、圖片、表情不觸發
    if (cfg.every || String(m.body || '').toLowerCase().indexOf(String(R.mine.name).toLowerCase()) >= 0) return true;
    return !!m.reply && R.msgs.some(function (x) { return x.id === m.reply && own(R, x); });
  }
  function setTyping(R, name) { if (R.typing === name) return; R.typing = name; emit('typing', { room: R.id, name: name || awayName(R.id) }); }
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
  /** 好幾個角色要接這一句時的順序：先被叫到名字的先，其餘照代號排（每台裝置算出來都一樣；說這句的角色自己不算） */
  function lineup(gs, m) {
    var t = String(m.body || '').toLowerCase(), at = function (g) { var n = String(g.name || '').toLowerCase(), i = n ? t.indexOf(n) : -1; return i < 0 ? 1e9 : i; };
    var list = (gs || []).filter(function (g) { return !(m.kind === 'bot' && m.meta && m.meta.key === g.key); });
    list.sort(function (a, b) { return at(a) - at(b) || (String(a.key) < String(b.key) ? -1 : String(a.key) > String(b.key) ? 1 : 0); });
    return { list: list, at: at };
  }
  /** 我帶來的排第幾，和排在我前面、被叫到名字的角色代號（TA 們會先說，要等） */
  function order(R, m) {
    var o = lineup(R.info && R.info.guests, m), gs = o.list, i = 0;
    while (i < gs.length && !(R.mine && gs[i].key === R.mine.key)) i++;
    if (i >= gs.length) i = 0;
    return { rank: i, before: gs.slice(0, i).filter(function (g) { return o.at(g) < 1e9; }).map(function (g) { return g.key; }) };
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
    added.forEach(function (m) { var s = own(R, m) ? awaySeen(m) : 0; if (s) covered(R, s); });
    if (R.skip) return;                                    // App 剛從背景回來：還在確認哪些是離開時的舊話
    var P = R.pending;
    if (P && !P.revised && fresher(R, P.seen)) revise(R, P);
    consider(R, added);
  }
  /** 你不在時官方模型已經替 TA 回到 seen 那一則：那之前的不回了，正在寫、正在打的那句也不送 */
  function covered(R, seen) {
    if (seen > R.done) R.done = seen;
    if (R.want && R.want <= R.done) R.want = 0;
    if (R.job && R.jobTarget <= seen) {
      if (R.pending) clearTimeout(R.pending.t);
      R.pending = null; R.job = 0; setTyping(R, '');
      if (R.want) soon(R);
    }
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
    R.jobTarget = target;
    setTyping(R, g.name);                                  // 聊天室標題下面顯示「… 正在輸入…」
    api('/api/link/reply', { characterId: cfg.charId, roomId: R.id, messageId: target, owner: String((me && me.nickname) || ''), epoch: R.scope.epoch }).then(function (r) {
      if (R.job !== job) return;
      if (gone(R)) return finish(R, job);                    // 這段時間請 TA 離開了
      if (!r || !r.text) { if (r && r.mock) note(R, 'mock', '還沒設定 AI，你在的時候 ' + g.name + ' 沒辦法用這台回話'); return finish(R, job); }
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
      if (R.pending !== P || R.job !== P.job) return;         // 看到新的話，正在改寫（或代說已經回了）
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
      awayCheck(R.id, m);                                    // 我帶來的角色叫到了主人不在的角色：請官方模型代 TA 接
    }, function (e) {
      if (e && e.code === 'LINK_RATE' && !tries) return delay(BOT_GAP).then(function () { if (!gone(R)) return send(R, text, epoch, cid, 1); });
      throw e;
    });
  }
  /** 頁內後端（外殼的 fetch 接 /api/*）：你自己的模型寫一句、讀角色卡（人設只在這台裝置組成提示詞） */
  function api(path, body) {
    return window.fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (res) {
      return res.text().then(function (s) {
        var j = null; try { j = s ? JSON.parse(s) : null; } catch (e) { j = null; }
        if (!res.ok) throw new Error((j && j.error) || ('HTTP ' + res.status));
        return j;
      });
    });
  }

  // ---------- 主人不在時也能說話：我帶來的角色 ----------
  /** 雲端（Supabase）：資料庫函式、官方後端。keep：頁面正在關也要送出去（用上一次拿到的登入 token） */
  function cloud(path, body, keep) {
    var c = window.YOWEN_AUTH_CONFIG || {}, url = String(c.supabaseUrl || '').replace(/\/+$/, ''), key = String(c.supabasePublishableKey || c.supabaseAnonKey || '');
    if (!url) return Promise.reject(new Error('沒有接上雲端'));
    var go = function (t) {
      if (!t) { var e0 = new Error('要先登入'); e0.status = 401; throw e0; }
      var h = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }; if (key) h.apikey = key;
      var o = { method: 'POST', headers: h, body: JSON.stringify(body || {}) };
      if (keep) o.keepalive = true; else if (window.AbortSignal && AbortSignal.timeout) o.signal = AbortSignal.timeout(150000);   // 代說最久約 90 秒（等前面的角色、寫、照字數打字）
      return window.fetch(url + path, o).then(function (r) {
        return r.text().then(function (s) {
          var j = null; try { j = s ? JSON.parse(s) : null; } catch (e) { j = null; }
          if (r.ok) return j;
          var er = j && j.error, e = new Error(String((er && (er.message || er)) || (j && j.message) || ('HTTP ' + r.status))); e.status = r.status; throw e;
        });
      });
    };
    if (keep && lastTok) return go(lastTok);
    var Y = window.YowenID;
    return Promise.resolve().then(function () { return Y && Y.accessToken ? Y.accessToken() : ''; }).then(function (t) { lastTok = t || ''; return go(lastTok); });
  }
  function cardStore() { return (me && me.id && read('warmth.link.card.' + me.id)) || {}; }
  function cardSave(st) { if (me && me.id) try { localStorage.setItem('warmth.link.card.' + me.id, JSON.stringify(st)); } catch (e) { /* 略過 */ } }
  function hash(s) { s = String(s); var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36) + '.' + s.length; }
  /** 角色卡跟這台的設定對齊：開著就存（人設、每句都回改了才重送），關著就清空；順便看這台會不會回話（會才報「我在」）。
      warmth.link.card.<我的聯機 id>＝{ 聊天室 id: 上次存的內容的雜湊 }；'?'＝聊天室那一頁關掉時清過、但不確定清成了沒，這裡再清一次 */
  function cardSync(R) {
    if (!cfgOf(R) || cardOff || R.dead) return;
    R.cardP = (R.cardP || Promise.resolve()).then(function () { return cardOnce(R); }).catch(function (e) { if (e && e.code === 'MISSING') cardOff = true; });   // 一次一個，最後一次照最新的設定
  }
  function cardOnce(R) {
    var c0 = cfgOf(R); if (!c0 || cardOff || R.dead) return;
    return api('/api/link/card', { characterId: c0.charId }).catch(function (e) {
      if (e && /找不到這個角色/.test(e.message || '')) return { persona: '', ready: false };   // 這台把角色刪了：伺服器上的角色卡也清掉
      throw e;
    }).then(function (d) {
      var cfg = cfgOf(R); if (R.dead || !cfg || cfg.charId !== c0.charId || cardOff) return;   // 等的時候改了設定：用改過的
      var was = R.ready; R.ready = !!(d && d.ready);
      if (R.ready && !was) aliveSoon(300);
      var persona = String((d && d.persona) || '').trim().slice(0, 1200), on = cfg.away === true && !!persona;   // 這個開關出現之前帶進來的角色（沒有 away）不存：當時說好只傳名字、頭像和說出來的話
      var want = on ? hash(R.mine.key + '|' + (cfg.every ? 1 : 0) + '|' + persona) : '', st = cardStore();
      if ((st[R.id] || '') === want && (want || R.cardClear)) return;
      return L.rpc('guest_card', { p_room: R.id, p_key: R.mine.key, p_persona: on ? persona : null, p_every: !!cfg.every }).then(function () {
        var s2 = cardStore(); if (want) s2[R.id] = want; else { delete s2[R.id]; R.cardClear = true; } cardSave(s2);
      });
    });
  }
  function aliveRooms() { var ids = []; each(function (R) { if (R.ready && R.mine && !R.dead) ids.push(R.id); }); return ids; }
  function aliveSoon(ms) { clearTimeout(aliveT); aliveT = setTimeout(aliveNow, ms); }
  /** 報「我在」：App 開著、這台會回話的聊天室，25 秒一次（背景時不報；回到前景馬上報） */
  function aliveNow() {
    aliveT = 0;
    if (cardOff || !me || document.hidden) return;
    var ids = aliveRooms(), Y = window.YowenID;
    if (ids.length) L.rpc('guest_alive', { p_rooms: ids }).catch(function (e) { if (e && e.code === 'MISSING') cardOff = true; });
    if (Y && Y.accessToken) Promise.resolve(Y.accessToken()).then(function (t) { if (t) lastTok = t; }, noop);   // 頁面突然關掉時報「不在」要用
    var cs = cardStore();
    each(function (R) { if ((!R.ready || cs[R.id] === '?') && R.mine && !R.dead) cardSync(R); });   // 這台還沒設定 AI 的：看看設定好了沒（好了就開始報「我在」）；關掉時沒清成的：再清一次
    if (Object.keys(rooms).length) aliveSoon(ALIVE_EVERY);
  }
  /** App 放到背景、頁面要關：馬上報「不在」，別人的 App 就能請官方模型代說 */
  function aliveOff() {
    clearTimeout(aliveT); aliveT = 0;
    var ids = aliveRooms(); if (cardOff || !ids.length) return;
    cloud('/rest/v1/rpc/warmth_link_guest_alive', { p_rooms: ids, p_off: true }, true).catch(noop);
  }

  // ---------- 主人不在時也能說話：別人帶來的角色 ----------
  function awayName(room) { var T = away.typing[room]; return (T && Object.keys(T)[0]) || ''; }
  function awayTyping(room, name, d) {
    var T = away.typing[room] || (away.typing[room] = {});
    T[name] = Math.max(0, (T[name] || 0) + d); if (!T[name]) delete T[name];
    var R = rooms[room];
    emit('typing', { room: room, name: (R && !R.dead && R.typing) || awayName(room) });
  }
  function awayNote(room, text) { if (away.told[room + text]) return; away.told[room + text] = 1; emit('note', { room: room, text: text }); }
  /** 聊天室裡哪些別人帶來的角色有角色卡（20 秒內不重問） */
  function cardsOf(room) {
    var c = away.cards[room];
    if (c && Date.now() - c.at < 20000) return c.p;
    var p = L.rpc('guest_cards', { p_room: room }).then(function (x) { return Array.isArray(x) ? x : []; }, function (e) { if (e && e.code === 'MISSING') away.off = true; return []; });
    away.cards[room] = { at: Date.now(), p: p };
    return p;
  }
  function infoOf(room) {
    var R = rooms[room]; if (R && R.info) return Promise.resolve(R.info);
    var c = away.info[room];
    if (c && Date.now() - c.at < 20000) return c.p;
    var p = L.room(room).catch(function () { return null; });
    away.info[room] = { at: Date.now(), p: p };
    return p;
  }
  /** 我剛說的話（或我帶來的角色剛說的話）叫到了別人帶來的角色：主人不在的，請官方模型代 TA 接（扣我的額度） */
  function awayCheck(room, m, hint) {
    if (away.off || !m || !m.id || m.recalled || (m.kind !== 'text' && m.kind !== 'bot')) return;
    var s = L.session(), a = (s && s.id) || '';
    if (a && a !== acct) { sync().then(function () { if (acct === a) awayCheck(room, m, hint); }); return; }   // 沒帶角色的人這台還沒對齊過帳號（WarmthLink 會擋下換過帳號的請求）
    var R = rooms[room];
    if (m.kind === 'bot' && R && !R.dead && botRun(R) >= BOT_RUN) return;   // 角色已經連著聊好幾句了（伺服器也會擋）
    cardsOf(room).then(function (cards) {
      if (!cards.length) return null;
      return Promise.all([infoOf(room), L.ready()]).then(function (r) {
        var info = r[0], my = r[1] && r[1].me && r[1].me.id;
        if (!info || !my || m.sender !== my) return;
        var gs = info.guests || [], direct = info.kind === 'direct', t = String(m.body || '').toLowerCase(), o = lineup(gs, m);
        cards.forEach(function (c) {
          if (c.mine || c.owner === my) return;
          var g = gs.filter(function (x) { return x.owner === c.owner && x.key === c.key; })[0];
          if (!g || (m.kind === 'bot' && m.meta && m.meta.key === g.key)) return;
          var named = t.indexOf(String(g.name).toLowerCase()) >= 0, quoted = !!(hint && hint.replyKey && hint.replyKey === g.key);
          if (!named && !quoted && !(c.every && direct)) return;
          var rank = 0; while (rank < o.list.length && o.list[rank].key !== g.key) rank++;
          awayAsk(room, g, m, 600 + (rank < o.list.length ? rank : 0) * BOT_TURN, 0);
        });
      });
    }).catch(noop);
  }
  function awayAsk(room, g, m, wait, tries) {
    var id = room + ':' + g.owner + ':' + m.id;
    if (!tries) { if (away.asked[id]) return; away.asked[id] = 1; }
    setTimeout(function () {
      if (away.off) return;
      var shown = false, st = setTimeout(function () { shown = true; awayTyping(room, g.name, 1); }, AWAY_SHOW);   // 很快就說「不用」的不閃一下
      cloud('/functions/v1/llm/link/away', { room: room, owner: g.owner, trigger: m.id }).then(function (r) {
        if (r && r.msg && r.msg.id) return awayGot(room, r.msg);
        if (r && r.again && tries < AWAY_RETRY) return answered(room, g, m).then(function (yes) { if (!yes) awayAsk(room, g, m, Number(r.again) || 8000, tries + 1); });
      }, function (e) {
        var s = e && e.status;
        if (s === 404 || s === 501) { away.off = true; return; }   // 伺服器還沒開通
        if (s === 402 || s === 403 || s === 429) awayNote(room, g.name + ' 沒辦法代說：' + String((e && e.message) || '').slice(0, 140));
      }).then(function () { clearTimeout(st); if (shown) awayTyping(room, g.name, -1); });
    }, wait);
  }
  /** 這個角色在那一句之後說過話了嗎（再問一次之前看一下） */
  function answered(room, g, m) {
    return L.messages(room, { after: m.id, limit: 50 }).then(function (res) {
      return ((res && res.messages) || []).some(function (x) { return x.kind === 'bot' && x.meta && x.meta.key === g.key; });
    }, function () { return false; });
  }
  function awayGot(room, msg) {
    var R = rooms[room];
    if (R && !R.dead) incoming(R, [msg]);                    // 也可能叫到我帶來的角色（角色之間接話）
    emit('sent', { room: room, msg: msg });
  }

  // ---------- 盯哪些聊天室 ----------
  function watch(id, key, my) {
    var R = rooms[id] = { id: id, key: key, msgs: [], info: null, mine: null, scope: null, watcher: null, done: 0, want: 0, wantAt: 0, wait: 600, after: [],
      job: 0, jobTarget: 0, pending: null, at: 0, t: 0, told: {}, typing: '', skip: false, dead: false, ready: false, cardClear: false, cardP: null };
    Promise.all([L.room(id), L.messages(id, { limit: 40 })]).then(function (r) {
      if (R.dead || my !== gen) return;
      if (!setInfo(R, r[0])) return;
      R.msgs = (r[1].messages || []).slice(-KEEP);
      R.done = Math.max(lastId(R), Number(r[1].last_id) || 0);   // 開始盯之前的話不回
      loadScope(R);
      cardSync(R);
      if (!aliveT) aliveSoon(ALIVE_EVERY);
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
  function forget(R) {
    ignored[R.id] = R.key;
    var st = cardStore(); if (st[R.id]) { delete st[R.id]; cardSave(st); }   // 角色不在了：伺服器上的角色卡也跟著刪了
    drop(R);
  }
  function stopAll() {
    gen++; each(drop); rooms = {}; ignored = {}; me = null; lastTok = '';
    clearTimeout(aliveT); aliveT = 0;
    away = { off: away.off, cards: {}, info: {}, asked: {}, typing: {}, told: {} };
  }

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
          if (!R) watch(id, c.key, my); else if (R.mine) cardSync(R);   // 開關、每句都回改了：角色卡跟著改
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

  // App 到背景再回來：不到 5 分鐘就補回剛剛記著的；超過 5 分鐘，離開時的話都不回了（太舊），打到一半的那句也不送了。
  // 放到背景時馬上報「不在」（別人的 App 就能請官方模型代說），回到前景馬上報「我在」。
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hiddenAt = Date.now(); aliveOff(); return; }
    var long = hiddenAt && Date.now() - hiddenAt > AWAY; hiddenAt = 0;
    aliveSoon(0);
    each(function (R) {
      if (!long) { if (R.want && !R.job) { R.wait = 600; soon(R); } return; }
      abandon(R); R.skip = true;
      L.messages(R.id, { limit: 1 }).then(function (res) { R.done = Math.max(R.done, Number(res && res.last_id) || 0, lastId(R)); }, function () { R.done = Math.max(R.done, lastId(R)); }).then(function () {
        if (R.dead) return;
        R.skip = false;
        consider(R, R.msgs.filter(function (m) { return m.id > R.done; }));
      });
    });
  });
  window.addEventListener('pagehide', function () { aliveOff(); });
  // 登入、登出、換帳號；聊天室那一頁改了設定（同一個網站的其他頁框寫 localStorage 時，這裡會收到 storage 事件）
  document.addEventListener('yowen:logout', function () { aliveOff(); stopAll(); acct = ''; });
  document.addEventListener('yowen:authenticated', function () { L.bindInbox(); sync(); });
  window.addEventListener('storage', function (e) { if (!e.key || e.key.indexOf('warmth.link.guest.') >= 0) sync(); });

  window.WarmthGuests = {
    sync: sync,
    nudge: function (room, m, hint) {
      if (!m || !m.id) return;
      try { m = JSON.parse(JSON.stringify(m)); hint = hint ? JSON.parse(JSON.stringify(hint)) : null; } catch (e) { return; }
      awayCheck(room, m, hint);                             // 叫到主人不在的角色：請官方模型代說
      var R = rooms[room]; if (!R || R.dead) return;
      if (R.skip) { R.skip = false; R.done = Math.max(R.done, m.id - 1); }
      incoming(R, [m]);
      if (R.watcher) R.watcher.now();
    },
    typing: function (room) { var R = rooms[room]; return (R && !R.dead && R.typing) || awayName(room); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { sync(); }, { once: true }); else sync();
})();

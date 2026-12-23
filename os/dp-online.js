/* 傳話遊戲・和朋友聯機（os/dp-online.js）
 * 用 WARMTH 雲端帳號開房間、用房間碼加入，和真人朋友一起玩傳話與你畫我猜（AI 角色可以一起坐）。
 * 規則、計時、判答、計分都在伺服器（supabase/migrations/20270117_warmth_link_party.sql 的 warmth_link_party_*）。
 * 這裡大約每秒問一次房間的狀態（Realtime 有通知就馬上問），翻成回合畫面認得的「司機」：
 * DP.SCREENS.chain、guess、album 是本機和聯機共用的同一套畫面（dp-chain.js、dp-guess.js、dp-album.js 開頭有司機的介面）。
 * 拿不到不該看的東西：傳話只拿得到自己這一頁的上一頁；你畫我猜時，猜的人拿不到答案和候選詞，只拿得到提示格子。
 * AI 角色由房主的裝置代為出手（看的資料和真人一樣：AI 猜的人只拿公開的提示），伺服器確認是房主送的才收。
 * 畫面：DP.SCREENS.online（聯機大廳：開房間、房間碼、我的房間）、DP.SCREENS.oroom（房間：座位、準備、設定、邀請、聊天）。
 * 網址 #join=房間碼：打開就直接加入。
 */
(function () {
  'use strict';
  var DP = window.DP; if (!DP) return;
  var E = DP.E, C = DP.C, AI = DP.AI, esc = DP.esc, $ = DP.$, $$ = DP.$$, ic = DP.ic, BG = DP.BG;
  var CODE_RE = /^[2-9A-HJ-NP-Z]{6}$/;
  var KIND_WORD = { write: '寫題目', draw: '畫畫', guess: '看圖猜', copy: '憑記憶重畫', frame: '畫下一幀', story: '接故事', panel: '畫漫畫' };
  var STATE_TXT = { signedOut: '要先登入', notDeployed: '還沒開通', offline: '連不上' };

  function WL() { return window.WarmthLink || null; }
  function rpc(name, args) {
    var W = WL(); if (!W) return Promise.reject(Object.assign(new Error('聯機元件沒有載入，重新打開傳話遊戲再試一次'), { code: 'MISSING' }));
    return W.rpc('party_' + name, args || {});
  }
  function msgOf(e, d) { return (e && e.message) || d || '沒有成功，等一下再試'; }
  function noop() {}
  function cleanCode(s) { return String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 6); }
  function hidden() { var W = WL(); try { return W && W.hidden ? W.hidden() : document.hidden; } catch (e) { return false; } }
  function screenName() { return DP.root.getAttribute('data-screen') || ''; }
  function copyOp(o) { var c = {}; for (var k in o) if (k !== '_live') c[k] = o[k]; if (Array.isArray(o.pts)) c.pts = o.pts.map(function (p) { return p.slice(); }); return c; }
  function packOp(o) { return C.pack({ ops: [o] }).ops[0]; }
  function unpackOp(o) { return C.unpack({ ops: [o] }).ops[0]; }
  function mapLimit(arr, n, fn) {
    var out = new Array(arr.length), i = 0;
    function worker() { if (i >= arr.length) return Promise.resolve(); var k = i++; return fn(arr[k], k).then(function (v) { out[k] = v; return worker(); }); }
    var ws = []; for (var j = 0; j < Math.min(n, arr.length); j++) ws.push(worker());
    return Promise.all(ws).then(function () { return out; });
  }
  /** AI 角色在伺服器上的 id：只能用英數，太長或有其他字就換成雜湊 */
  function aiKey(person) { var id = String((person && (person.id || person.name)) || ''); return /^[A-Za-z0-9_:.-]{1,40}$/.test(id) ? id : 'h' + E.seedOf(id).toString(36); }
  /** 角色頭像縮成小圖（別人的裝置沒有這位角色，要靠這張圖認人）；縮不了就不帶 */
  function smallAvatar(src) {
    var W = WL(); if (!src || !W || !W.avatarFrom) return Promise.resolve('');
    var real = BG && BG.avatarURL ? BG.avatarURL(src) : Promise.resolve(BG && BG.avatarSrc ? BG.avatarSrc(src) : '');
    return Promise.resolve(real).then(function (u) { return u ? W.avatarFrom(u, 36 * 1024) : ''; }).then(function (x) { return x || ''; }, function () { return ''; });
  }

  // ═════════ 房間連線（一次只在一個房間裡） ═════════
  var S = null;
  function Session(room, code) {
    var s = {
      room: room, code: code || '', st: null, off: 0, rtt: 0, offAt: 0, have: -1, cur: { chat: 0, ops: 0, fx: 0 },
      chat: [], chatIds: {}, fx: [], fxIds: {}, faces: {}, facesKey: '', aiPeople: {}, seatCache: {},
      timer: 0, busy: false, again: false, stopped: false, attached: 0, L: [], fails: 0, game: '', parked: '', unlisten: null
    };
    function emit(ev) { s.L.slice().forEach(function (f) { try { f(ev); } catch (e) { try { console.warn('[party]', e && e.message); } catch (x) { /* 略過 */ } } }); }
    s.on = function (f) { s.L.push(f); return function () { s.L = s.L.filter(function (x) { return x !== f; }); }; };
    s.localMs = function (ms) { return ms ? ms - s.off : 0; };
    s.serverNow = function () { return Date.now() + s.off; };
    s.isHost = function () { return !!(s.st && s.st.me.host); };
    s.mySeat = function () { return s.st ? s.st.me.seat : -1; };
    s.watching = function () { return !!(s.st && s.st.me.watch); };
    function interval() {
      var st = s.st; if (!st) return 1200;
      if (hidden()) return 6000;
      var r = st.room;
      if (r.phase === 'lobby') return 1800;
      if (r.phase === 'play' && r.fam === 'guess') return r.sub === 'draw' ? 700 : 900;
      if (r.phase === 'play') return s.localMs(r.deadline) - Date.now() < 5000 ? 600 : 1200;
      if (r.phase === 'reveal') return 1300;
      return 2500;
    }
    function plan(ms) { clearTimeout(s.timer); if (!s.stopped) s.timer = setTimeout(poll, ms); }
    function poll() {
      if (s.stopped) return;
      if (s.busy) { s.again = true; return; }
      clearTimeout(s.timer); s.busy = true;
      var t0 = Date.now();
      rpc('state', { p_room: s.room, p_rev: s.st ? s.st.rev : 0, p_have: s.have, p_chat: s.cur.chat, p_ops: s.cur.ops, p_fx: s.cur.fx }).then(function (st) {
        s.busy = false; if (s.stopped || !st) return;
        var t1 = Date.now(), rtt = t1 - t0, sample = st.now - (t0 + t1) / 2;
        // 時鐘差：用往返最快的那幾次（網路忽快忽慢時不會跳來跳去）
        if (!s.offAt || rtt <= s.rtt * 1.3 || t1 - s.offAt > 20000) { s.off = sample; s.rtt = rtt; s.offAt = t1; }
        s.fails = 0;
        apply(st);
        var more = s.again || st.opsMore; s.again = false;
        plan(more ? 60 : interval());
      }, function (e) {
        s.busy = false; if (s.stopped) return;
        if (e.code === 'LINK_FORBIDDEN') { gone('你已經不在這個房間了'); return; }
        if (e.code === 'LINK_NOT_FOUND') { gone('這個房間已經關閉了'); return; }
        if (e.code === 'AUTH' || e.code === 'LINK_AUTH') { gone(msgOf(e)); return; }
        s.fails = Math.min(5, s.fails + 1);
        emit({ type: 'net', error: e, fails: s.fails });
        plan(Math.min(15000, 900 * Math.pow(2, s.fails)));
      });
    }
    s.poke = function (ms) { if (s.stopped) return; if (s.busy) { s.again = true; return; } plan(ms || 0); };
    function apply(st) {
      var prev = s.st;
      if (st.closed) { s.st = prev || st; gone('房主把房間關掉了'); return; }
      s.st = st;
      if (st.me && st.me.left) { gone('你已經離開這個房間了，可以用房間碼重新加入'); return; }
      if ('task' in st || 'ai_tasks' in st) s.have = st.room.step;
      (st.chat || []).forEach(function (c) { if (c.id > s.cur.chat) s.cur.chat = c.id; if (!s.chatIds[c.id]) { s.chatIds[c.id] = 1; s.chat.push(c); } });
      if (s.chat.length > 500) { s.chat.sort(function (a, b) { return a.id - b.id; }); s.chat.splice(0, s.chat.length - 400); }
      (st.fx || []).forEach(function (f) { if (f.id > s.cur.fx) s.cur.fx = f.id; if (!s.fxIds[f.id]) { s.fxIds[f.id] = 1; s.fx.push(f); } });
      if (st.ops && st.ops.length) s.cur.ops = Math.max(s.cur.ops, st.ops[st.ops.length - 1].id);
      var key = st.seats.map(function (x) { return x.seat + ':' + (x.pid || (x.ai && x.ai.id) || ''); }).join(',');
      if (key !== s.facesKey) { s.facesKey = key; loadFaces(); }
      var r = st.room, game = r.phase === 'lobby' ? '' : String(r.started || '');
      if (game !== s.game) {
        s.game = game; s.fx = []; s.fxIds = {}; s.cur.fx = 0;
        if (game && r.fam === 'guess') { s.cur.ops = 0; }
      }
      emit({ type: 'state', prev: prev });
      route();
    }
    function loadFaces() {
      rpc('faces', { p_room: s.room }).then(function (list) {
        (list || []).forEach(function (f) { if (f && f.avatar) s.faces[f.seat] = f.avatar; else if (f) delete s.faces[f.seat]; });
        emit({ type: 'faces' });
      }, noop);
    }
    /** 座位（遊戲中只有玩家；大廳是全部玩家座位） */
    s.seatList = function () {
      var st = s.st, out = []; if (!st) return out;
      var r = st.room;
      st.seats.forEach(function (x) {
        if (x.seat >= 100) return;
        if (r.phase !== 'lobby' && x.seat >= r.size) return;
        out[x.seat] = s.seatObj(x);
      });
      return out;
    };
    s.seatObj = function (x) {
      var key = x.seat + ':' + (x.pid || (x.ai && x.ai.id) || ''), o = s.seatCache[key];
      if (!o) {
        if (x.ai) {
          var person = s.aiPeople[x.ai.id] || { id: x.ai.id, name: x.ai.name, avatar: '' };
          o = DP.aiSeat(person, x.ai.persona || ''); o.key = x.ai.id;
        } else o = { id: x.pid || ('seat' + x.seat), pid: x.pid, name: x.name, avatar: '', ai: false };
        s.seatCache[key] = o;
      }
      o.name = x.ai ? x.ai.name : (x.name || '朋友'); o.seat = x.seat; o.online = !!x.online; o.left = !!x.left; o.ready = !!x.ready;
      o.me = !!(s.st && x.seat === s.st.me.seat);
      var av = s.faces[x.seat];
      if (av && o.avatar !== av) { o.avatar = av; if (o.person) o.person = Object.assign({}, o.person, { avatar: av }); }
      return o;
    };
    /** AI 座位（房主的裝置拿來想事情用）：有這位角色就用角色本人的資料 */
    s.aiSeat = function (seat) {
      var x = s.st && s.st.seats.filter(function (q) { return q.seat === seat; })[0];
      return x && x.ai ? s.seatObj(x) : null;
    };
    s.seatRow = function (seat) { return s.st ? s.st.seats.filter(function (q) { return q.seat === seat; })[0] || null : null; };
    s.nameOf = function (seat) { var row = s.seatRow(seat); return row ? (row.ai ? row.ai.name : row.name || '朋友') : ''; };
    // ── 換畫面：跟著房間的階段走 ──
    var GAME = ['oroom', 'chain', 'guess', 'album'];
    function go(name, params) { DP.show(name, params, { replace: GAME.indexOf(screenName()) >= 0 }); }
    function route() {
      if (!s.attached || s.stopped) return;
      var r = s.st.room, ph = r.phase, cur = screenName();
      if (ph === 'lobby') { s.parked = ''; if (cur !== 'oroom') go('oroom', { sess: s }); return; }
      if (s.parked && s.parked === s.game && (ph === 'reveal' || ph === 'done')) { if (cur !== 'oroom') go('oroom', { sess: s }); return; }
      if (r.fam === 'chain') {
        if (ph === 'play' && cur !== 'chain') { go('chain', { drv: s.chain() }); return; }
        if (ph === 'reveal' && cur !== 'chain' && cur !== 'album') { openAlbum(); return; }
      } else if (cur !== 'guess') { go('guess', { drv: s.guess() }); }
    }
    s.go = go;
    var albumBusy = false;
    function openAlbum() {
      if (albumBusy) return; albumBusy = true;
      var drv = s.chain();
      drv.books().then(function (books) {
        albumBusy = false;
        if (s.stopped || !s.st || s.st.room.phase !== 'reveal' || screenName() === 'album') return;
        var v = drv.view();
        var album = DP.albumFrom({ mode: v.mode, cfg: v.cfg, seats: drv.seats, books: books, online: true });
        go('album', { album: album, fresh: true, drv: drv });
      }, function (e) { albumBusy = false; DP.toast(msgOf(e, '畫冊讀不出來')); });
    }
    s.park = function () { s.parked = s.game; go('oroom', { sess: s }); };
    s.unpark = function () { s.parked = ''; route(); };
    s.attach = function () { s.attached++; };
    s.detach = function () {
      s.attached = Math.max(0, s.attached - 1);
      setTimeout(function () { if (!s.attached && !s.stopped) s.end(true); }, 0);
    };
    s.end = function (leave) {
      if (s.stopped) return;
      s.stopped = true; clearTimeout(s.timer);
      if (s.unlisten) { try { s.unlisten(); } catch (e) { /* 略過 */ } }
      emit({ type: 'end' }); s.L = [];
      if (leave) rpc('leave', { p_room: s.room }).then(noop, noop);
      if (S === s) S = null;
      document.removeEventListener('visibilitychange', wake);
    };
    function gone(msg) {
      var wasIn = s.attached > 0;
      s.end(false);
      DP.toast(msg, { ms: 2600 });
      if (wasIn && GAME.indexOf(screenName()) >= 0) DP.show('online', {}, { replace: true });
    }
    s.gone = gone;
    function wake() { if (!document.hidden) s.poke(30); }
    document.addEventListener('visibilitychange', wake);
    var W = WL();
    if (W && W.listen) { try { s.unlisten = W.listen(function (topic) { if (topic === 'party' || topic === 'sync') s.poke(60); }); } catch (e) { s.unlisten = null; } }
    DP.cast().then(function (people) { (people || []).forEach(function (p) { s.aiPeople[aiKey(p)] = p; }); s.seatCache = {}; emit({ type: 'faces' }); });
    s.chain = function () { if (!s._chain || s._chain.dead || s._chain.game !== s.game) s._chain = chainDrv(s); return s._chain; };
    s.guess = function () { if (!s._guess || s._guess.dead || s._guess.game !== s.game) s._guess = guessDrv(s); return s._guess; };
    s.start = function (first) { if (first) apply(first); poll(); };
    return s;
  }
  /** 進房間（建好或加入之後）：先拿一次狀態，再照階段開畫面 */
  function enter(room, code) {
    if (S && S.room !== room) S.end(true);
    if (!S || S.room !== room) S = Session(room, code);
    var s = S;
    DP.toast('連線中…', { ms: 900 });
    return rpc('state', { p_room: room }).then(function (st) {
      if (s.stopped) return;
      s.attach();                                    // 先占著，route() 才會開畫面；畫面自己會 attach
      s.start(st);
      setTimeout(function () { s.detach(); }, 0);
    }, function (e) { s.end(false); DP.toast(msgOf(e, '進不去這個房間')); });
  }

  // ═════════ 傳話的司機（聯機） ═════════
  function paletteFor(seed, step, seat, n, N) {
    var rng = E.rng(((seed >>> 0) + step * 977) >>> 0), pal = null;
    for (var i = 0; i < N; i++) { var x = E.shuffle(E.PALETTE, rng).slice(0, n); if (i === seat) pal = x; }
    return pal || E.PALETTE.slice(0, n);
  }
  var secretCache = {};
  /** 依樣畫葫蘆、動畫、漫畫第一頁的秘密題目：大家用同一顆種子算，只有拿到那本畫冊的人看得到 */
  function secretFor(r, b) {
    var m = E.mode(r.mode); if (!m || (m.flow !== 'copy' && m.flow !== 'frames' && m.flow !== 'panels')) return '';
    var key = r.seed + ':' + r.mode + ':' + r.size;
    if (!secretCache[key]) {
      var rng = E.rng(r.seed >>> 0), out = [], Wd = DP.words();
      for (var i = 0; i < r.size; i++) {
        if (m.flow === 'copy') { var w = Wd && Wd.pick ? Wd.pick(1, { rng: rng, minor: !!(DP.SET.minor || r.minor), cats: r.cfg.cats && r.cfg.cats.length ? r.cfg.cats : null })[0] : null; out.push(w ? w.w : E.ANIM_THEMES[i % E.ANIM_THEMES.length]); }
        else if (m.flow === 'frames') out.push(E.ANIM_THEMES[Math.floor(rng() * E.ANIM_THEMES.length)]);
        else out.push(E.COMIC_THEMES[Math.floor(rng() * E.COMIC_THEMES.length)]);
      }
      secretCache[key] = out;
    }
    return secretCache[key][b] || '';
  }
  function chainDrv(s) {
    var L = [], stopped = false, myTask = null, lastStep = -1, lastPhase = '', lastDone = false, lastWait = '', lines = [], lineSeen = 0;
    var pending = null, draftT = 0, draftAt = 0, jobs = {}, booksP = null, timer = 0, pace = { slow: 1.35, normal: 1, fast: 0.6 }[DP.SET.aiPace] || 1;
    var token = BG && BG.token ? BG.token() : { cancelled: false, cancel: noop };
    var budget = BG && BG.budget ? BG.budget(24 + 8 * 8) : null;
    var r0 = s.st.room;
    function emit(ev) { L.slice().forEach(function (f) { try { f(ev || {}); } catch (e) { /* 略過 */ } }); }
    function room() { return s.st.room; }
    function taskOf(t, seat) {
      if (!t) return null;
      var r = room(), m = E.mode(r.mode), kind = t.kind, rules = {};
      if (m.rule && m.rule.fade && E.isDrawKind(kind)) rules.fade = true;
      if (m.rule && m.rule.oneStroke && E.isDrawKind(kind)) rules.oneStroke = true;
      if (m.rule && m.rule.palette && E.isDrawKind(kind)) rules.palette = paletteFor(r.seed, t.step, seat, m.rule.palette, r.size);
      if (kind === 'copy') rules.peek = r.cfg.peek;
      var prev = null;
      if (t.prev) {
        prev = { step: t.prev.step, kind: t.prev.kind };
        if (t.prev.text != null) prev.text = t.prev.text;
        if (t.prev.draw) prev.draw = C.unpack(t.prev.draw);
        if (t.prev.auto) prev.auto = true;
        if (kind === 'frame') rules.onion = true;
      }
      var o = { step: t.step, steps: t.steps, book: t.book, kind: kind, secs: t.secs, deadline: s.localMs(t.deadline), prev: prev, rules: rules, done: !!t.done };
      if (t.step === 0) { var sec = secretFor(r, t.book); if (sec) o.secret = sec; }
      return o;
    }
    var drv = {
      game: s.game, online: true, me: s.mySeat(), seats: s.seatList(),
      view: function () {
        var r = room();
        return { phase: r.phase === 'reveal' || r.phase === 'done' ? 'reveal' : 'play', mode: r.mode, cfg: r.cfg, step: r.step, steps: r.steps, deadline: s.localMs(r.deadline), paused: false,
          task: myTask && myTask.step === r.step ? myTask : null, waiting: s.st.waiting || [], lines: lines.slice(-6), watch: s.watching(), net: s.fails };
      },
      submit: function (p) {
        var t = myTask; if (!t || t.done || room().phase !== 'play') return Promise.resolve(false);
        var args = { p_room: s.room, p_step: t.step };
        if (p.text != null) args.p_txt = p.text;
        if (p.draw) args.p_draw = C.pack(p.draw);
        if (t.step === 0 && t.secret) args.p_title = t.secret;
        clearTimeout(draftT); draftT = 0; pending = null;
        return rpc('submit', args).then(function (r) {
          if (r && (r.ok || r.state === 'done' || r.state === 'stale')) { t.done = true; s.poke(30); return true; }
          return false;
        }, function (e) { DP.toast(msgOf(e, '交不出去')); return false; });
      },
      draft: function (p) {
        if (!myTask || myTask.done) return;
        pending = { step: myTask.step, p: p };
        if (!draftT) draftT = setTimeout(sendDraft, Math.max(300, 2000 - (Date.now() - draftAt)));
      },
      endNow: function () {
        rpc('end', { p_room: s.room }).then(function () { s.poke(0); }, function (e) { DP.toast(msgOf(e, '收不了尾')); });
        return true;
      },
      books: function () {
        if (booksP) return booksP;
        booksP = rpc('album', { p_room: s.room }).then(function (meta) {
          var idx = []; for (var b = 0; b < meta.books; b++) idx.push(b);
          return mapLimit(idx, 3, function (b) { return rpc('album', { p_room: s.room, p_book: b }); }).then(function (list) {
            return list.map(function (x) {
              return { owner: x.owner, title: x.title || '', pages: (x.pages || []).map(function (pg) {
                var q = { seat: pg.seat, kind: pg.kind, step: pg.step };
                if (pg.text != null) q.text = pg.text; if (pg.draw) q.draw = pg.draw; if (pg.auto) q.auto = true;
                return q;
              }) };
            });
          });
        });
        booksP.then(null, function () { booksP = null; });
        return booksP;
      },
      on: function (f) { L.push(f); return function () { L = L.filter(function (x) { return x !== f; }); }; },
      stop: function () {
        if (stopped) return; stopped = true; drv.dead = true;
        clearInterval(timer); clearTimeout(draftT); off(); L = [];
        try { token.cancel(); } catch (e) { /* 略過 */ }
        if (drv.album) drv.album.stop();
        s.detach();
      },
      again: function () { goAgain(s); }
    };
    Object.defineProperty(drv, 'host', { get: function () { return s.isHost(); }, enumerable: true });
    function sendDraft() {
      draftT = 0; var d = pending; pending = null;
      if (!d || stopped || !myTask || myTask.step !== d.step || myTask.done) return;
      draftAt = Date.now();
      var args = { p_room: s.room, p_step: d.step };
      if (d.p.text != null) args.p_txt = d.p.text;
      if (d.p.draw) args.p_draw = C.pack(d.p.draw);
      rpc('draft', args).then(function (r) { if (r && r.state === 'fast' && !pending) { pending = d; draftT = setTimeout(sendDraft, 1600); } }, noop);
    }
    // ── AI 角色（房主的裝置） ──
    function fallback(kind) { return kind === 'write' ? '（沒有寫）' : kind === 'story' ? '（故事在這裡斷了一下）' : '（想不出來）'; }
    function runAI(list) {
      var r = room();
      (list || []).forEach(function (x) {
        if (!x || !x.task || x.task.done) return;
        var key = s.game + ':' + x.task.step + ':' + x.seat; if (jobs[key]) return;
        var seat = s.aiSeat(x.seat); if (!seat) return;
        var t = taskOf(x.task, x.seat), secs = t.secs, now = Date.now(), dl = t.deadline || now + secs * 1000;
        var tempo = (seat.persona && seat.persona.tempo) || 1, frac = DP.clamp((0.28 + Math.random() * 0.4) * tempo * pace, 0.12, 0.85);
        var job = jobs[key] = { seat: x.seat, t: t, ready: false, payload: null, at: Math.min(dl - 2500, (dl - secs * 1000) + frac * secs * 1000), sent: false };
        var tmo = Math.max(8000, Math.min(45000, dl - now - 4000));
        AI.chainStep(seat, t, { mode: r.mode, minor: !!(DP.SET.minor || r.minor), cats: r.cfg.cats && r.cfg.cats.length ? r.cfg.cats : null, token: token, budget: budget, timeoutMs: tmo }).then(function (p) {
          job.payload = p || { text: fallback(t.kind) }; job.ready = true;
        }, function () { job.payload = { text: fallback(t.kind) }; job.ready = true; });
      });
    }
    function aiTick() {
      if (stopped || !s.isHost()) return;
      var r = room(); if (r.phase !== 'play') return;
      var now = Date.now();
      Object.keys(jobs).forEach(function (k) {
        var j = jobs[k]; if (j.sent || !j.ready || j.t.step !== r.step) return;
        if (now < j.at) return;
        j.sent = true;
        var p = j.payload || {}, args = { p_room: s.room, p_step: j.t.step, p_seat: j.seat };
        if (p.text != null) args.p_txt = p.text;
        if (p.draw) args.p_draw = C.pack(p.draw);
        if (j.t.step === 0 && j.t.secret) args.p_title = j.t.secret;
        rpc('submit', args).then(function () { s.poke(50); if (Math.random() < 0.28) say(j.seat, 'done'); }, function () { j.sent = false; j.at = Date.now() + 1500; });
      });
    }
    var spoke = 0;
    function say(seat, ev) {
      var a = s.aiSeat(seat); if (!a || !DP.SET.lines || DP.SET.mute[a.key || '']) return;
      var useLLM = spoke < 2 && DP.aiState() === 'ai'; spoke++;
      AI.say(a, ev, { llm: useLLM, token: token, budget: budget, situation: '傳話遊戲第 ' + (room().step + 1) + ' 頁' }).then(function (x) {
        if (stopped || !x || !x.text) return;
        rpc('line', { p_room: s.room, p_seat: seat, p_text: x.text, p_demo: !!x.demo }).then(noop, noop);
      });
    }
    // ── 狀態 → 畫面 ──
    function onState(ev) {
      if (ev.type === 'faces') { drv.seats = s.seatList(); emit({ type: 'sub' }); return; }
      if (ev.type === 'end') { emit({ type: 'end' }); return; }
      if (ev.type !== 'state') return;
      var st = s.st, r = st.room; if (r.fam !== 'chain' || String(r.started || '') !== drv.game) return;
      drv.me = st.me.seat; drv.seats = s.seatList();
      if ('task' in st) {
        myTask = taskOf(st.task, st.me.seat);
        if (myTask && st.draft) { myTask.draft = { text: st.draft.text }; if (st.draft.draw) myTask.draft.draw = C.unpack(st.draft.draw); }
      }
      if (myTask && myTask.step === r.step) myTask.done = !!st.done;
      if (s.isHost() && st.ai_tasks) runAI(st.ai_tasks);
      // 角色說的話
      s.chat.forEach(function (c) {
        if (c.id <= lineSeen) return; lineSeen = c.id;
        if (c.kind !== 'line') return;
        var x = { seat: c.seat, text: c.text, demo: !!c.demo, at: s.localMs(c.at) || Date.now() };
        lines.push(x); if (lines.length > 30) lines.shift();
        emit({ type: 'line', seat: c.seat, text: c.text, demo: !!c.demo });
      });
      var ph = r.phase === 'play' ? 'play' : 'reveal';
      if (ph === 'reveal' && lastPhase !== 'reveal') { lastPhase = ph; emit({ type: 'reveal' }); return; }
      lastPhase = ph;
      if (r.step !== lastStep) {
        var first = lastStep < 0; lastStep = r.step;
        if (!first && !lastDone && !s.watching()) emit({ type: 'timeup' });
        lastDone = myTask ? !!myTask.done : false; lastWait = JSON.stringify(st.waiting || []);
        if (!first) emit({ type: 'step' });
        return;
      }
      var w = JSON.stringify(st.waiting || []), dn = myTask ? !!myTask.done : false;
      if (w !== lastWait || dn !== lastDone) { lastWait = w; lastDone = dn; emit({ type: 'sub' }); }
    }
    var off = s.on(onState);
    s.attach();
    lastStep = r0.step; lastPhase = r0.phase === 'play' ? 'play' : 'reveal';
    // 第一次：手上沒有題目就馬上要
    s.have = -1; s.poke(0);
    timer = setInterval(function () {
      aiTick();
      // 時間快到：草稿趕快送出去（伺服器時間到會用草稿補交）
      if (pending && !draftT && myTask && !myTask.done) sendDraft();
      if (pending && draftT && myTask && myTask.deadline - Date.now() < 2600 && Date.now() - draftAt > 1600) { clearTimeout(draftT); sendDraft(); }
    }, 400);
    drv.album = albumCtl(s, drv);
    return drv;
  }

  // ═════════ 畫冊的表情、留言、投票、翻頁（聯機同步） ═════════
  function albumCtl(s, drv) {
    var L = [], A = null, applied = 0, lastPos = '', off = null;
    function emit(ev) { L.slice().forEach(function (f) { try { f(ev); } catch (e) { /* 略過 */ } }); }
    function findA() { return A; }
    /** 從伺服器的紀錄重算一次（自己的動作先照做，伺服器回來的會蓋過去） */
    function rebuild() {
      if (!A) return;
      var fx = { reacts: {}, comments: {}, votes: { best: {}, fun: {} } };
      s.fx.slice().sort(function (a, b) { return a.id - b.id; }).forEach(function (f) {
        if (f.kind === 'react' || f.kind === 'unreact') {
          var rr = fx.reacts[f.k] || (fx.reacts[f.k] = {}), arr = rr[f.v] || (rr[f.v] = []), i = arr.indexOf(f.seat);
          if (f.kind === 'react' && i < 0) arr.push(f.seat); else if (f.kind === 'unreact' && i >= 0) arr.splice(i, 1);
        } else if (f.kind === 'comment') {
          (fx.comments[f.k] || (fx.comments[f.k] = [])).push({ seat: f.seat, text: f.v, at: f.id, demo: !!f.demo });
        } else if (f.kind === 'vote') {
          var v = fx.votes[f.k]; if (!v) return;
          if (!f.v) delete v[f.seat]; else v[f.seat] = f.k === 'fun' ? Number(f.v) : f.v;
        }
      });
      A.fx.reacts = fx.reacts; A.fx.comments = fx.comments; A.fx.votes = fx.votes;
    }
    function send(kind, k, v, seat, demo) {
      var args = { p_room: s.room, p_kind: kind, p_k: k, p_v: v == null ? '' : String(v) };
      if (seat != null && seat !== s.mySeat()) args.p_seat = seat;
      if (demo) args.p_demo = true;
      rpc('fx_add', args).then(function () { s.poke(40); }, function (e) { DP.toast(msgOf(e, '沒有送出去')); s.poke(0); });
    }
    var ctl = {
      online: true,
      nameOf: function (i) { return s.nameOf(i); },
      bind: function (album) { A = album; rebuild(); },
      react: function (key, emo, seat) {
        seat = seat == null ? s.mySeat() : seat;
        var rr = A.fx.reacts[key] || (A.fx.reacts[key] = {}), arr = rr[emo] || (rr[emo] = []), i = arr.indexOf(seat);
        if (i >= 0) arr.splice(i, 1); else arr.push(seat);
        send(i >= 0 ? 'unreact' : 'react', key, emo, seat);
      },
      comment: function (key, text, seat, demo) {
        var t = DP.clip(text, 80); if (!t) return false;
        seat = seat == null ? s.mySeat() : seat;
        (A.fx.comments[key] || (A.fx.comments[key] = [])).push({ seat: seat, text: t, at: Date.now(), demo: !!demo });
        send('comment', key, t, seat, demo); return true;
      },
      vote: function (cat, val, seat) {
        seat = seat == null ? s.mySeat() : seat;
        var v = A.fx.votes[cat], off2 = v[seat] === val;
        if (off2) delete v[seat]; else v[seat] = val;
        send('vote', cat, off2 ? '' : val, seat);
      },
      turn: function (pos) {
        if (!s.isHost()) return;
        var args = { p_room: s.room }; if (pos) { args.p_b = pos.b; args.p_p = pos.p; }
        rpc('reveal', args).then(noop, noop);
      },
      on: function (f) {
        L.push(f);
        // 剛打開畫冊：照房主現在翻到的地方
        setTimeout(function () { var r = s.st && s.st.room; if (r && r.phase === 'reveal') emit({ type: 'turn', pos: r.pos || null, init: true }); }, 60);
        return function () { L = L.filter(function (x) { return x !== f; }); };
      },
      stop: function () { L = []; if (off) { off(); off = null; } }
    };
    Object.defineProperty(ctl, 'host', { get: function () { return s.isHost(); }, enumerable: true });
    Object.defineProperty(ctl, 'me', { get: function () { return s.mySeat(); }, enumerable: true });
    off = s.on(function (ev) {
      if (ev.type !== 'state' || !A) return;
      var r = s.st.room; if (r.phase !== 'reveal') return;
      if (s.fx.length !== applied) { applied = s.fx.length; rebuild(); emit({ type: 'fx' }); }
      var pk = JSON.stringify(r.pos || null);
      if (pk !== lastPos) { lastPos = pk; if (!s.isHost()) emit({ type: 'turn', pos: r.pos || null }); }
    });
    void findA;
    return ctl;
  }

  // ═════════ 你畫我猜的司機（聯機） ═════════
  function guessDrv(s) {
    var L = [], stopped = false, drawing = C.empty(DP.SET.paper), turnN = -2, lastKey = '', sig = '', chatSeen = 0, lineList = [];
    var queues = {}, sending = false, flushT = 0, tooBig = false, turnsCache = {}, gallerySeen = '', choicesSent = {}, chooseJobs = {}, feeds = {}, ctl = null, ctlN = -1;
    var refetch = false, spoke = 0, timer = 0, lastTick = Date.now(), knewIt = false, nobodySaid = {}, endSaid = false, uc = 0;
    var token = BG && BG.token ? BG.token() : { cancelled: false, cancel: noop };
    var budget = BG && BG.budget ? BG.budget(40) : null;
    var Wd = DP.words(), toSimp = DP.toSimp(), pace0 = { slow: 1.35, normal: 1, fast: 0.65 }[DP.SET.aiPace] || 1;
    function emit(ev) { L.slice().forEach(function (f) { try { f(ev || {}); } catch (e) { /* 略過 */ } }); }
    function room() { return s.st.room; }
    function turn() { return s.st.turn || null; }
    function phase() { var r = room(); return r.phase === 'done' ? 'done' : r.phase === 'play' ? (r.sub || 'choose') : 'done'; }
    function mode() { return E.mode(room().mode) || E.MODES.guess; }
    function activeDrawer(t, now) {
      var m = mode(); if (!t || !t.drawers) return -1;
      if (!(m.rule && m.rule.relay) || t.drawers.length < 2 || !t.drawAt) return t.drawers[0];
      var k = Math.floor(((now || Date.now()) - s.localMs(t.drawAt)) / (m.rule.relay * 1000));
      return t.drawers[((k % 2) + 2) % 2];
    }
    function meDrawing() { var t = turn(); return !!t && phase() === 'draw' && t.drawers.indexOf(s.mySeat()) >= 0; }
    function scores() { var o = {}; s.st.seats.forEach(function (x) { if (x.seat < room().size) o[x.seat] = x.score || 0; }); return o; }
    function ranking() {
      var sc = scores();
      return Object.keys(sc).map(function (k) { return { seat: Number(k), score: sc[k] }; }).sort(function (a, b) { return b.score - a.score || a.seat - b.seat; })
        .map(function (x, k, arr) { x.rank = k > 0 && arr[k - 1].score === x.score ? arr[k - 1].rank : k + 1; return x; });
    }
    function answersOf(w, alts) { return [w].concat(alts || []).map(function (x) { return E.match.norm(x, toSimp); }).filter(Boolean).slice(0, 12); }
    function pastWords() { var o = {}; Object.keys(turnsCache).forEach(function (k) { if (turnsCache[k].word) o[turnsCache[k].word] = 1; }); return o; }
    function candidates(custom) {
      var r = room(), cfg = r.cfg, ex = new Set(Object.keys(pastWords())), out = [];
      var list = Wd && Wd.pick ? Wd.pick(8, { minor: !!(DP.SET.minor || r.minor), cats: cfg.cats && cfg.cats.length ? cfg.cats : null, lv: cfg.lv, exclude: ex }) : [];
      list.forEach(function (e) { out.push({ w: e.w, cat: e.cat || '', lv: e.lv || 2, alts: (e.alts || []).slice(0, 8), ans: answersOf(e.w, e.alts) }); });
      if (custom) out.unshift({ w: custom, ans: answersOf(custom, []) });
      if (!out.length) out = ['蘋果', '雨傘', '月亮'].map(function (w) { return { w: w, ans: answersOf(w, []) }; });
      return out;
    }
    function sendChoices(t, seat) {
      var key = t.n + ':' + seat; if (choicesSent[key]) return; choicesSent[key] = true;
      var args = { p_room: s.room, p_n: t.n, p_choices: candidates(t.custom) };
      if (seat !== s.mySeat()) args.p_seat = seat;
      rpc('choices', args).then(function (x) {
        if (x && x.choices && s.st.turn && s.st.turn.n === t.n && seat === s.mySeat()) { s.st.turn.choices = x.choices; emit({ type: 'turn' }); }
        s.poke(30);
      }, function (e) { choicesSent[key] = false; if (e.code !== 'LINK_FORBIDDEN') DP.toast(msgOf(e, '題目出不來')); });
    }
    // ── 畫家的筆畫：每 0.2 秒整批送出（照順序，一次只送一批） ──
    function queueOf(seat) { return queues[seat] || (queues[seat] = { items: [], live: null, liveDirty: false }); }
    function scheduleFlush() { if (!flushT) flushT = setTimeout(flush, 200); }
    function flush() {
      flushT = 0; if (stopped || sending || tooBig) return;
      var t = turn(); if (!t || phase() !== 'draw') { queues = {}; return; }
      var seats = Object.keys(queues).filter(function (k) { var q = queues[k]; return q.items.length || q.liveDirty; });
      if (!seats.length) return;
      var seat = Number(seats[0]), q = queues[seat], body = [], bytes = 0;
      while (q.items.length && body.length < 300) {
        var it = q.items[0], b = JSON.stringify(it).length;
        if (body.length && bytes + b > 56000) break;
        body.push(q.items.shift()); bytes += b;
      }
      if (q.liveDirty && !q.items.length) { if (q.live) body.push({ k: 'partial', op: q.live }); q.liveDirty = false; }
      if (!body.length) { scheduleFlush(); return; }
      sending = true;
      var args = { p_room: s.room, p_n: t.n, p_body: body }; if (seat !== s.mySeat()) args.p_seat = seat;
      rpc('ink', args).then(function (r) {
        sending = false;
        if (r && r.state === 'stale') queues = {};
        if (Object.keys(queues).some(function (k) { return queues[k].items.length || queues[k].liveDirty; })) scheduleFlush();
      }, function (e) {
        sending = false;
        if (e.code === 'LINK_TOO_BIG') { tooBig = true; DP.toast(msgOf(e)); return; }
        if (e.code === 'LINK_RATE') { setTimeout(scheduleFlush, 1500); body.reverse().forEach(function (x) { q.items.unshift(x); }); return; }
        body.reverse().forEach(function (x) { if (x.k !== 'partial') q.items.unshift(x); });
        setTimeout(scheduleFlush, 1200);
      });
    }
    var sentX = {};
    function pushMine(seat, item) {
      item.x = (++uc).toString(36) + Math.random().toString(36).slice(2, 6); sentX[item.x] = 1;
      var q = queueOf(seat); q.items.push(item); if (item.k !== 'partial') { q.live = null; q.liveDirty = false; } scheduleFlush();
    }
    // ── 別人的筆畫（伺服器的順序就是大家看到的順序） ──
    function applyOps(rows) {
      var me = s.mySeat(), partials = {}, drawingNow = meDrawing();
      rows.forEach(function (row) {
        var own = row.seat === me && drawingNow;
        (row.body || []).forEach(function (it) {
          if (!it || !it.k) return;
          // 自己這次送出去的已經在畫板上了；重新整理之前畫的（沒有記號）要補回來
          if (own && (it.k === 'partial' || (it.x && sentX[it.x]))) return;
          if (it.k === 'add' || it.k === 'redo') {
            if (!it.op) return;
            var op = unpackOp(it.op); drawing.ops.push(op); delete partials[row.seat];
            emit({ type: 'partial', op: null, seat: row.seat }); emit({ type: 'op', op: op, seat: row.seat });
          } else if (it.k === 'undo') {
            if (!dropOp(it.u)) { if (it.u != null) return; if (drawing.ops.length) drawing.ops.pop(); }
            emit({ type: 'undo', seat: row.seat, u: it.u });
          } else if (it.k === 'partial' && it.op) partials[row.seat] = it.op;
        });
      });
      Object.keys(partials).forEach(function (k) { emit({ type: 'partial', op: partials[k], seat: Number(k) }); });
    }
    function dropOp(u) {
      if (u == null) return false;
      for (var i = drawing.ops.length - 1; i >= 0; i--) if (drawing.ops[i].u === u) { drawing.ops.splice(i, 1); return true; }
      return false;
    }
    function tag(o, seat) { if (o.u == null) o.u = seat + '.' + (++uc).toString(36) + Math.random().toString(36).slice(2, 5); return o; }
    // ── AI 畫家（房主的裝置替它畫） ──
    function place(d, k, dx, dy) { return DP.guessPlace ? DP.guessPlace(d, k, dx, dy) : d; }
    function startFeed(t, seat, k) {
      var key = t.n + ':' + seat; if (feeds[key]) return;
      var a = s.aiSeat(seat); if (!a) return;
      var m = mode(), secs = room().cfg.secs.draw, relay = m.rule && m.rule.relay, pair = t.drawers.length > 1;
      var feed = feeds[key] = { n: t.n, seat: seat, draw: null, clock: 0, k: 0, partialAt: 0, delay: pair && !relay ? 2500 + k * 1500 : 700 };
      AI.drawWord(a, { w: t.word, cat: t.cat }, { token: token, budget: budget, salt: t.n + ':' + seat, rules: { oneStroke: m.rule && m.rule.oneStroke }, timeoutMs: DP.clamp(secs * 350, 8000, 30000) }).then(function (r) {
        if (stopped || !turn() || turn().n !== t.n || phase() !== 'draw') return;
        var d = r.draw;
        if (pair && !relay) { var other = t.drawers.filter(function (x) { return x !== seat; })[0], humanPartner = other != null && !(s.seatRow(other) || {}).ai; d = place(d, 0.6, (humanPartner ? 'right' : (k === 0 ? 'left' : 'right')) === 'left' ? 0.02 : 0.38, 0.2); }
        var tempo = (a.persona && a.persona.tempo) || 1, active = relay ? secs * 500 : secs * 1000;
        feed.draw = DP.guessPace ? DP.guessPace(d, DP.clamp(active * (0.42 + Math.random() * 0.22) * Math.min(1.25, tempo) * pace0, 6000, active * 0.85)) : d;
      }, function () { feed.draw = { v: 1, bg: 'cream', layers: [{ id: 1 }], ops: [] }; });
    }
    function feedTick(dt) {
      var t = turn(); if (!t || phase() !== 'draw') return;
      var now = Date.now(), m = mode();
      Object.keys(feeds).forEach(function (key) {
        var f = feeds[key]; if (!f.draw || f.n !== t.n) return;
        if (m.rule && m.rule.relay && activeDrawer(t, now) !== f.seat) return;
        if (f.delay > 0) { f.delay -= dt; return; }
        f.clock += dt;
        var ops = f.draw.ops;
        while (f.k < ops.length) {
          var op = ops[f.k], dur = op.t === 's' && op.pts && op.pts.length ? op.pts[op.pts.length - 1][2] : 0;
          if (op.at > f.clock) break;
          if (op.t === 's' && op.at + dur > f.clock) {
            if (now - f.partialAt > 380) {
              f.partialAt = now;
              var el = f.clock - op.at, n = 0; while (n < op.pts.length && op.pts[n][2] <= el) n++;
              var part = copyOp(op); part.pts = op.pts.slice(0, Math.max(1, n));
              var q = queueOf(f.seat); q.live = packOp(part); q.liveDirty = true; scheduleFlush();
            }
            return;
          }
          f.k++; pushMine(f.seat, { k: 'add', op: packOp(tag(copyOp(op), f.seat)) });
        }
      });
    }
    // ── AI 猜的人（房主的裝置；只拿公開的提示） ──
    function aiHint(i) {
      var t = turn(); if (!t || !t.len) return null;
      var got = (t.guessed || []).some(function (g) { return g.seat === i; });
      return { len: t.len, cat: t.cat, mask: got ? (t.mask || t.pub) : (t.pub || []), open: got };
    }
    function wrongGuesses() { var t = turn(); return s.chat.filter(function (c) { return c.kind === 'guess' && t && c.n === t.n; }).map(function (c) { return c.text; }); }
    function startGuessers(t) {
      if (ctl && ctlN === t.n) return;
      if (ctl) ctl.stop(); ctl = null; ctlN = t.n;
      var size = room().size, list = [];
      for (var i = 0; i < size; i++) {
        var row = s.seatRow(i); if (!row || !row.ai || t.drawers.indexOf(i) >= 0) continue;
        var a = s.aiSeat(i); if (a) list.push({ idx: i, seat: a });
      }
      if (!list.length || !AI.guessTurn) return;
      ctl = AI.guessTurn({
        seats: list, start: s.localMs(t.drawAt) || Date.now(), drawSecs: room().cfg.secs.draw,
        drawing: function () { return drawing; }, hint: aiHint, wrong: wrongGuesses,
        submit: function (i, w) {
          var args = { p_room: s.room, p_text: w, p_seat: i }; if (toSimp) args.p_norm = E.match.norm(w, toSimp);
          rpc('say', args).then(function (x) { s.poke(30); if (x && x.kind === 'correct') line(i, 'correct'); }, noop);
          return 'guess';
        },
        words: Wd, token: token, budget: budget, catZh: DP.catZh
      });
    }
    function line(i, ev, situation) {
      if (!s.isHost()) return;
      var a = s.aiSeat(i); if (!a || !DP.SET.lines || DP.SET.mute[a.key || '']) return;
      var useLLM = spoke < 3 && DP.aiState() === 'ai' && (ev === 'win' || ev === 'lose' || ev === 'gotit' || ev === 'nobody');
      if (useLLM) spoke++;
      AI.say(a, ev, { llm: useLLM, token: token, budget: budget, situation: situation }).then(function (x) {
        if (stopped || !x || !x.text) return;
        rpc('line', { p_room: s.room, p_seat: i, p_text: x.text, p_demo: !!x.demo }).then(noop, noop);
      });
    }
    function hostWork(t) {
      if (!s.isHost() || !t) return;
      var ph = phase(), me = s.mySeat();
      if (ph === 'choose' && t.helper === me) {
        t.drawers.forEach(function (d, k) {
          var row = s.seatRow(d); if (!row || !row.ai) return;
          if (!t.choices) { if (k === 0) sendChoices(t, d); return; }
          var key = t.n + ':' + d; if (chooseJobs[key] || k !== 0) return;
          var a = s.aiSeat(d), tempo = (a && a.persona && a.persona.tempo) || 1;
          chooseJobs[key] = setTimeout(function () {
            var cur = turn(); if (stopped || !cur || cur.n !== t.n || phase() !== 'choose' || !cur.choices) return;
            var i = AI.chooseWord && a ? AI.chooseWord(a, cur.choices) : 0;
            rpc('choose', { p_room: s.room, p_n: t.n, p_i: i, p_seat: d }).then(function () { s.poke(30); }, function () { s.poke(0); });
          }, (1200 + Math.random() * 2600) * tempo);
        });
      }
      if (ph === 'draw' && t.word && t.helper === me) t.drawers.forEach(function (d, k) { var row = s.seatRow(d); if (row && row.ai) startFeed(t, d, k); });
      if (ph === 'draw') startGuessers(t);
    }
    // ── 狀態 → 畫面 ──
    function viewTurn() {
      var t = turn(); if (!t) return null;
      var o = { n: t.n, round: Math.floor(t.n / Math.max(1, room().size)), drawers: t.drawers.slice(), active: activeDrawer(t), cat: t.cat || '', guessed: (t.guessed || []).slice(), all: !!t.all, reported: t.reported || '', by: t.by, lv: t.lv, helper: t.helper };
      if (t.choices && phase() === 'choose' && t.drawers.indexOf(s.mySeat()) >= 0) o.choices = t.choices;
      if (t.word) o.word = t.word;
      return o;
    }
    function chatList() {
      var t = turn();
      return s.chat.filter(function (c) { return c.kind !== 'line'; }).slice(-80).map(function (c) { return { seat: c.seat, text: c.text || '', kind: c.kind, at: s.localMs(c.at) || 0, pts: c.pts, order: c.order, n: c.n }; })
        .filter(function (c) { return !(t && c.kind === 'known' && c.n === t.n && !t.open); });
    }
    var drv = {
      game: s.game, online: true, me: s.mySeat(), seats: s.seatList(), nameOf: function (i) { return s.nameOf(i); },
      view: function () {
        var r = room(), t = turn(), ph = phase();
        return { phase: ph, mode: r.mode, cfg: r.cfg, turn: viewTurn(), hint: t && t.len ? { len: t.len, cat: t.cat, mask: t.mask || [], open: !!t.open } : null,
          deadline: s.localMs(r.deadline), scores: scores(), T: r.total, paused: false, chat: chatList(), lines: lineList.slice(-20), ranking: ph === 'done' ? ranking() : null, watch: s.watching(), net: s.fails };
      },
      choose: function (i) {
        var t = turn(); if (!t || phase() !== 'choose' || t.drawers.indexOf(s.mySeat()) < 0) return false;
        rpc('choose', { p_room: s.room, p_n: t.n, p_i: i }).then(function () { s.poke(0); }, function (e) { DP.toast(msgOf(e, '選不了')); s.poke(0); });
        return true;
      },
      say: function (text) {
        var args = { p_room: s.room, p_text: text }; if (toSimp) args.p_norm = E.match.norm(text, toSimp);
        return rpc('say', args).then(function (x) { s.poke(30); return x; }, function (e) { DP.toast(msgOf(e, '沒有送出去')); return null; });
      },
      op: function (o, kind) {
        if (!meDrawing() || !o) return;
        var me = s.mySeat();
        if (kind === 'undo') { if (!dropOp(o.u) && drawing.ops.length) drawing.ops.pop(); pushMine(me, { k: 'undo', u: o.u }); return; }
        tag(o, me);                                  // 畫板上的那一筆也記住編號，之後復原、重做才對得上
        var c = copyOp(o); drawing.ops.push(c);
        pushMine(me, { k: kind === 'redo' ? 'redo' : 'add', op: packOp(c) });
      },
      live: function (part) {
        if (!meDrawing()) return;
        var q = queueOf(s.mySeat()); q.live = part ? packOp(copyOp(part)) : null; q.liveDirty = !!part; if (part) scheduleFlush();
      },
      drawing: function () { return drawing; },
      report: function (reason) {
        var t = turn(); if (!t || phase() !== 'draw') return Promise.resolve('over');
        return rpc('report', { p_room: s.room, p_reason: reason, p_n: t.n }).then(function (x) { s.poke(0); return x && x.state; }, function (e) { DP.toast(msgOf(e)); return 'error'; });
      },
      turns: function () { return Object.keys(turnsCache).map(Number).sort(function (a, b) { return a - b; }).map(function (k) { return turnsCache[k]; }).filter(function (x) { return x.word; }); },
      on: function (f) { L.push(f); return function () { L = L.filter(function (x) { return x !== f; }); }; },
      stop: function () {
        if (stopped) return; stopped = true; drv.dead = true;
        clearInterval(timer); clearTimeout(flushT); off(); L = [];
        if (ctl) ctl.stop();
        Object.keys(chooseJobs).forEach(function (k) { clearTimeout(chooseJobs[k]); });
        try { token.cancel(); } catch (e) { /* 略過 */ }
        s.detach();
      },
      again: function () { goAgain(s); }
    };
    Object.defineProperty(drv, 'host', { get: function () { return s.isHost(); }, enumerable: true });
    function cacheTurn(t) {
      if (!t || !t.word) return;
      turnsCache[t.n] = { n: t.n, word: t.word, drawers: t.drawers.slice(), guessed: (t.guessed || []).slice(), draw: JSON.parse(JSON.stringify(drawing)), reported: t.reported || '' };
    }
    function loadGallery(from) {
      rpc('gallery', { p_room: s.room, p_from: from || 0, p_limit: 20 }).then(function (g) {
        (g.turns || []).forEach(function (x) { turnsCache[x.n] = { n: x.n, word: x.word, drawers: x.drawers || [], guessed: x.guessed || [], draw: x.draw ? C.unpack(x.draw) : null, reported: x.reported || '' }; });
        if (g.more && g.turns.length) loadGallery(g.turns[g.turns.length - 1].n + 1);
      }, noop);
    }
    function onState(ev) {
      if (ev.type === 'faces') { drv.seats = s.seatList(); emit({ type: 'chat' }); return; }
      if (ev.type === 'end') { emit({ type: 'end' }); return; }
      if (ev.type !== 'state') return;
      var st = s.st, r = st.room; if (r.fam !== 'guess' || String(r.started || '') !== drv.game) return;
      drv.me = st.me.seat; drv.seats = s.seatList();
      var t = turn(), n = t ? t.n : -1, ph = phase();
      if (n !== turnN) {
        if (ctl) { ctl.stop(); ctl = null; }
        turnN = n; drawing = C.empty(DP.SET.paper); queues = {}; tooBig = false; knewIt = false;
      }
      // 剛猜中（或這一輪結束）：補拿之前只有知道答案的人看得到的話
      if (t && t.open && !knewIt) { knewIt = true; if (t.chat0 != null && s.cur.chat > t.chat0) { s.cur.chat = t.chat0; refetch = true; } }
      if (st.ops && st.ops.length) applyOps(st.ops);
      // 角色的台詞與猜中
      var correct = null;
      s.chat.forEach(function (c) {
        if (c.id <= chatSeen) return; chatSeen = c.id;
        if (c.kind === 'line') { var x = { seat: c.seat, text: c.text, demo: !!c.demo, at: s.localMs(c.at) || Date.now() }; lineList.push(x); if (lineList.length > 40) lineList.shift(); emit({ type: 'line', line: x }); }
        if (c.kind === 'correct' && t && c.n === t.n) {
          correct = c.seat;
          if (s.isHost()) t.drawers.forEach(function (d) { var row = s.seatRow(d); if (row && row.ai && Math.random() < 0.5) line(d, 'gotit'); });
        }
      });
      var key = ph + ':' + n;
      if (key !== lastKey) {
        var newTurn = lastKey.split(':')[1] !== String(n);
        lastKey = key;
        if (ph === 'reveal' && t) {
          if (ctl) { ctl.stop(); ctl = null; }
          cacheTurn(t);
          if (s.isHost() && !(t.guessed || []).length && !nobodySaid[n]) { nobodySaid[n] = 1; t.drawers.forEach(function (d) { var row = s.seatRow(d); if (row && row.ai) line(d, 'nobody'); }); }
        }
        if (ph === 'done') {
          if (gallerySeen !== drv.game) { gallerySeen = drv.game; loadGallery(0); }
          if (s.isHost() && !endSaid) { endSaid = true; var rk = ranking(); rk.forEach(function (x) { var row = s.seatRow(x.seat); if (row && row.ai && Math.random() < 0.6) line(x.seat, rk[0].seat === x.seat ? 'win' : 'lose'); }); }
        }
        hostWork(t);
        emit({ type: newTurn ? 'turn' : 'phase' });
        sig = '';
      } else hostWork(t);
      if (correct != null) emit({ type: 'chat', correct: correct });
      var g2 = JSON.stringify([scores(), t && t.guessed, t && t.mask, t && t.all, t && t.choices && t.choices.length, s.chat.length, st.seats.map(function (x) { return x.online ? 1 : 0; }).join(''), s.fails]);
      if (g2 !== sig) { sig = g2; emit({ type: 'chat' }); }
      if (refetch) { refetch = false; s.poke(40); }
      if (!s.isHost() && t && ph === 'choose' && t.drawers.indexOf(s.mySeat()) >= 0 && !t.choices) sendChoices(t, s.mySeat());
      if (s.isHost() && t && ph === 'choose' && t.drawers.indexOf(s.mySeat()) >= 0 && !t.choices) sendChoices(t, s.mySeat());
    }
    var off = s.on(onState);
    s.attach();
    timer = setInterval(function () {
      if (stopped) return;
      var now = Date.now(), dt = now - lastTick; lastTick = now;
      if (!s.isHost()) return;
      feedTick(dt);
      if (ctl && phase() === 'draw') ctl.tick(now);
    }, 120);
    // 一開始：從這一輪的第一筆拿起（中途加入也看得到整張畫）
    s.cur.ops = 0; s.poke(0);
    setTimeout(function () {
      if (!s.isHost() || stopped) return;
      var ai = s.st.seats.filter(function (x) { return x.ai && x.seat < room().size; });
      if (ai.length && room().phase === 'play' && (turn() || {}).n === 0) line(ai[Math.floor(Math.random() * ai.length)].seat, 'join');
    }, 900);
    return drv;
  }

  function goAgain(s) {
    if (s.isHost()) {
      rpc('again', { p_room: s.room }).then(function () { s.parked = ''; s.poke(0); }, function (e) { DP.toast(msgOf(e, '開不了下一局')); });
    } else s.park();
  }

  // ═════════ 聯機大廳 ═════════
  var LAST_KEY = 'warmth.drawparty.online';
  DP.SCREENS.online = function (p) {
    var scr = document.createElement('div'); scr.className = 'dp-scr dp-online'; DP.view().appendChild(scr);
    var saved = DP.ls(LAST_KEY) || {}, mode = E.mode(p.mode || saved.mode || 'classic') || E.MODES.classic, ready = null, mine = null, busy = false, dead = false;
    function card(t, small, body) { return '<section class="dp-card"><div class="dp-card-h"><b>' + esc(t) + '</b>' + (small ? '<small>' + esc(small) + '</small>' : '') + '</div>' + body + '</section>'; }
    function paint() {
      var h = DP.head('和朋友聯機', { kicker: '傳話遊戲' }) + '<div class="dp-room dp-onl">';
      if (!ready) h += '<div class="dp-onl-wait">' + DP.art('pencil', 'lg') + '<p>正在確認帳號…</p></div>';
      else if (ready.state !== 'ok') {
        h += '<section class="dp-card dp-onl-off"><div class="dp-card-h"><b>' + esc(STATE_TXT[ready.state] || '用不了') + '</b></div><p class="dp-p">' + esc(ready.msg || '現在用不了聯機。') + '</p>' +
          '<div class="dp-row"><button type="button" class="dp-btn" data-a="retry">' + ic('refresh') + '再試一次</button></div>' +
          '<p class="dp-note">不用聯機也能玩：回到大廳按「和角色一起玩」，和 AI 角色在這台裝置上玩。</p></section>';
      } else {
        var me = ready.me || {};
        h += '<div class="dp-onl-me">' + DP.face({ name: me.nickname || '我', avatar: me.avatar || '' }, 40) + '<span><b>' + esc(me.nickname || '我') + '</b><small>用你的好友暱稱和頭像進房間</small></span></div>';
        h += card('開一個房間', '朋友用房間碼加入',
          '<button type="button" class="dp-modepick t-' + ((DP.ART && DP.ART.TINT[mode.id]) || 'pink') + '" data-a="mode">' + DP.art(mode.id, 'md') + '<span><small>玩法 ・ 點一下換</small><b>' + esc(mode.zh) + '</b><em>' + esc(mode.desc) + ' ・ ' + mode.min + '–' + mode.max + ' 人</em></span>' + ic('next') + '</button>' +
          '<label class="dp-field"><span>房間密碼<small>可以不設；設了要密碼才能進來</small></span><input class="dp-in dp-pass" data-k="pass" maxlength="24" autocomplete="off" placeholder="不設密碼"></label>' +
          '<label class="dp-toggle"><span><b>全年齡房間</b><small>題庫只出適合所有年齡的題目；未滿 18 歲的帳號只能進全年齡房間</small></span><input type="checkbox" data-k="minor"' + (saved.minor ? ' checked' : '') + '><i></i></label>' +
          '<div class="dp-row"><button type="button" class="dp-btn pri" data-a="create"' + (busy ? ' disabled' : '') + '>' + ic('plus') + '開房間</button></div>');
        h += card('用房間碼加入', '六個英數字',
          '<form class="dp-joinform" data-k="joinform"><input class="dp-in big dp-code" data-k="code" maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="例如 7K2PQX" value="' + esc(p.code || '') + '">' +
          '<div class="dp-row"><button type="submit" class="dp-btn pri"' + (busy ? ' disabled' : '') + '>' + ic('users') + '加入</button><button type="button" class="dp-btn" data-a="watch"' + (busy ? ' disabled' : '') + '>' + ic('eye') + '觀戰</button></div></form>');
        h += card('我的房間', mine == null ? '讀取中…' : mine.length ? '還沒結束的房間' : '目前沒有',
          (mine || []).map(function (x) {
            var m = E.mode(x.mode) || {};
            return '<button type="button" class="dp-onl-room" data-a="rejoin" data-code="' + esc(x.code) + '">' + DP.art(x.mode, 'sm') + '<span><b>' + esc(m.zh || x.mode) + ' ・ ' + esc(x.code) + '</b><small>' + esc((x.host ? '你是房主' : '房主 ' + (x.hostName || '')) + ' ・ ' + x.players + ' 人 ・ ' + ({ lobby: '在大廳', play: '遊戲中', reveal: '看畫冊', done: '結算' }[x.phase] || '')) + (x.left ? ' ・ 你離開了' : '') + '</small></span>' + ic('next') + '</button>';
          }).join('') || (mine ? '<p class="dp-note">開好的房間、加入過還沒結束的房間會在這裡。</p>' : ''));
        h += '<p class="dp-foot">畫作、文字和聊天只傳給同一個房間的人。房間結束兩天後，伺服器會清掉這一局的內容。可以在房間裡檢舉、封鎖或靜音別人。</p>';
      }
      h += '</div>';
      scr.innerHTML = h; DP.hydrate(scr);
    }
    function check(force) {
      var W = WL();
      if (!W) { ready = { state: 'notDeployed', msg: '這個版本沒有接上聯機元件。' }; paint(); return; }
      W.ready(force).then(function (r) {
        if (dead) return; ready = r; paint();
        if (r.state === 'ok') loadMine();
      }, function () { if (!dead) { ready = { state: 'offline', msg: '現在連不上伺服器。' }; paint(); } });
    }
    function loadMine() { rpc('mine').then(function (list) { if (dead) return; mine = list || []; paint(); }, function () { if (dead) return; mine = []; paint(); }); }
    function create() {
      var pass = ($('[data-k=pass]', scr) || {}).value || '', minor = !!(($('[data-k=minor]', scr) || {}).checked);
      var room = DP.room.loadRoom(mode.id), cfg = JSON.parse(JSON.stringify(room.cfg));
      if (mode.fam === 'guess' && cfg.custom) cfg.words = DP.customWords();
      busy = true; paint();
      DP.ls(LAST_KEY, { mode: mode.id, minor: minor });
      rpc('create', { p_mode: mode.id, p_cfg: cfg, p_pass: pass || null, p_minor: minor }).then(function (x) {
        busy = false; DP.sfx('join'); enter(x.room, x.code);
      }, function (e) { busy = false; paint(); DP.toast(msgOf(e, '開不了房間')); });
    }
    function join(code, watch, pass) {
      code = cleanCode(code);
      if (!CODE_RE.test(code)) { DP.toast('房間碼是六個英數字（沒有 0、1、O、I）'); return; }
      busy = true; paint();
      rpc('join', { p_code: code, p_pass: pass || null, p_watch: !!watch }).then(function (x) {
        busy = false;
        if (!x || x.state === 'not_found') { paint(); DP.toast('找不到這個房間，確認一下房間碼'); return; }
        if (x.state === 'password') {
          paint();
          DP.prompt(x.wrong ? '密碼不對，再輸入一次' : '這個房間要密碼', { ph: '房間密碼', max: 24, ok: '進去' }).then(function (v) { if (v != null && v !== '') join(code, watch, v); });
          return;
        }
        DP.sfx('join');
        if (x.watch && !watch) DP.toast('玩家座位滿了或遊戲已經開始，先幫你安排觀戰');
        enter(x.room, x.code);
      }, function (e) { busy = false; paint(); DP.toast(msgOf(e, '進不去這個房間')); });
    }
    function pickMode() {
      function block(title, arr) { return '<div class="dp-sub">' + title + '</div><div class="dp-modegrid">' + arr.map(function (m) { return '<button type="button" class="dp-mode t-' + ((DP.ART && DP.ART.TINT[m.id]) || 'pink') + (m.id === mode.id ? ' on' : '') + '" data-m="' + m.id + '">' + DP.art(m.id, 'sm') + '<span class="dp-mode-t"><b>' + esc(m.zh) + '</b><small>' + esc(m.desc) + '</small><em>' + m.min + '–' + m.max + ' 人</em></span></button>'; }).join('') + '</div>'; }
      var sh = DP.sheet(block('畫畫傳話', E.CHAIN) + block('你畫我猜', E.GUESS), { title: '換玩法', wide: true });
      sh.el.onclick = function (e) { var b = e.target.closest('[data-m]'); if (!b) return; mode = E.mode(b.dataset.m); DP.ls(LAST_KEY, Object.assign(DP.ls(LAST_KEY) || {}, { mode: mode.id })); sh.close(); DP.sfx('page'); paint(); };
    }
    scr.onclick = function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return;
      var a = b.dataset.a;
      if (a === 'back') { DP.back(); return; }
      DP.sfx('tap');
      if (a === 'retry') { ready = null; paint(); check(true); }
      else if (a === 'mode') pickMode();
      else if (a === 'create') create();
      else if (a === 'watch') join(($('[data-k=code]', scr) || {}).value, true);
      else if (a === 'rejoin') join(b.dataset.code, false);
    };
    scr.addEventListener('submit', function (e) { e.preventDefault(); join(($('[data-k=code]', scr) || {}).value, false); });
    scr.addEventListener('input', function (e) { if (e.target.dataset.k === 'code') { var v = cleanCode(e.target.value); if (v !== e.target.value) e.target.value = v; } });
    paint(); check(false);
    // 從邀請連結（#join=）打開：只自動加入一次。從房間按返回回到這裡時不會又加回去
    var autoCode = !p.joined && p.code && CODE_RE.test(cleanCode(p.code)) ? p.code : '';
    p.joined = true;
    if (autoCode) setTimeout(function () { if (ready && ready.state === 'ok') join(autoCode, false); else { var W = WL(); if (W) W.ready().then(function (r) { if (r.state === 'ok' && !dead) join(autoCode, false); }); } }, 50);
    return { leave: function () { dead = true; } };
  };

  // ═════════ 房間（大廳階段；遊戲結束後也可以回來等） ═════════
  var PLAYER_REPORT = ['騷擾', '不當內容', '洗版', '作弊', '其他'];
  DP.SCREENS.oroom = function (p) {
    var s = p.sess; if (!s || s.stopped) { setTimeout(function () { DP.show('online', {}, { replace: true }); }, 0); return {}; }
    s.attach();
    var scr = document.createElement('div'); scr.className = 'dp-scr dp-oroom'; DP.view().appendChild(scr);
    var cfgT = 0, cfgDraft = null, lastSig = '', chatOpen = true, dead = false;
    function st() { return s.st; }
    function room() { return s.st.room; }
    function m() { return E.mode(room().mode) || E.MODES.classic; }
    function cfgNow() { return cfgDraft || room().cfg; }
    function seatHTML(x) {
      var o = s.seatObj(x), r = room(), host = r.host === x.seat, me = x.seat === st().me.seat, pe = x.ai ? (AI.PERSONA[x.ai.persona] || null) : null;
      var tag = x.ai ? '<em class="dp-tag">AI</em>' : host ? '<em class="dp-tag host">' + ic('crown') + '房主</em>' : '';
      var sub = me ? '你' + (host ? ' ・ 房主' : '') : x.ai ? (pe ? pe.zh : '依個性') : (x.online ? (x.ready || host ? '準備好了' : '還沒準備') : '離線');
      return '<button type="button" class="dp-seat' + (me ? ' me' : '') + (x.ready || host || x.ai ? ' ok' : '') + (x.online || x.ai ? '' : ' off') + '" data-a="seat" data-s="' + x.seat + '" style="' + DP.pcs(x.seat) + '">' + DP.face(o, 52) + '<b>' + esc(o.name) + '</b><small>' + esc(sub) + '</small>' + tag +
        (!x.ai ? '<i class="dp-dot' + (x.online ? ' on' : '') + '" aria-label="' + (x.online ? '在線上' : '離線') + '"></i>' : '') + '</button>';
    }
    function cfgSummary(c) {
      var mm = m(), sx = c.secs, a = [];
      if (mm.fam === 'guess') a.push('選題 ' + sx.choose + ' 秒', '畫 ' + sx.draw + ' 秒', (mm.rule && mm.rule.solo ? '畫 ' : '每人當畫家 ') + c.rounds + (mm.rule && mm.rule.solo ? ' 張' : ' 次'));
      else { if (sx.text) a.push('文字 ' + sx.text + ' 秒'); if (sx.draw) a.push('畫畫 ' + sx.draw + ' 秒'); if (sx.frame) a.push('每幀 ' + sx.frame + ' 秒'); if (sx.panel) a.push('每格 ' + sx.panel + ' 秒'); }
      if (c.cats && c.cats.length) a.push('分類：' + c.cats.map(DP.catZh).join('、'));
      a.push('難度：' + ({ mix: '混合', 1: '簡單', 2: '普通', 3: '困難' }[c.lv] || '混合'));
      if (mm.fam === 'guess' && c.custom && c.words_n) a.push('房主的題目 ' + c.words_n + ' 個');
      if (c.limit && c.limit.brushes) a.push('限定筆刷 ' + c.limit.brushes.length + ' 種');
      if (c.limit && c.limit.colors) a.push('色盤 ' + c.limit.colors + ' 色');
      if (c.limit && c.limit.layers === false) a.push('不能開圖層');
      return '<ul class="dp-cfgsum">' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    }
    /** 還不能開始的原因（按鈕下面寫的、按了之後提示的，都是同一份） */
    function blockers() {
      var x = st(), r = room(), mm = m(), players = x.seats.filter(function (q) { return q.seat < 100; });
      var wait = players.filter(function (q) { return !q.ai && !q.ready && q.seat !== r.host && q.online; }), out = [];
      if (players.length < mm.min) out.push({ k: 'need', t: '還差 ' + (mm.min - players.length) + ' 人', toast: '還差 ' + (mm.min - players.length) + ' 人，可以請 AI 角色補位' });
      if (wait.length) out.push({ k: 'wait', t: wait.length + ' 人還沒準備', toast: '還在等 ' + wait.map(function (q) { return q.name; }).join('、') + ' 按準備' });
      if (mm.needAI && !players.some(function (q) { return q.ai; })) out.push({ k: 'ai', t: '要有 AI 角色', toast: 'AI 異想世界要有 AI 角色一起玩' });
      return out;
    }
    function chatHTML() {
      var list = s.chat.filter(function (c) { return c.kind === 'chat' || c.kind === 'sys' || c.kind === 'line'; }).slice(-40);
      return list.map(function (c) {
        var row = s.seatRow(c.seat), nm = row ? (row.ai ? row.ai.name : row.name) : '';
        if (c.kind === 'sys') return '<p class="dp-cl sys">' + esc(c.text) + '</p>';
        return '<p class="dp-cl' + (c.kind === 'line' ? ' line' : '') + '"><b>' + esc(nm) + '</b><span>' + esc(c.text) + '</span>' + (c.demo ? '<small class="dp-demo">示範</small>' : '') + '</p>';
      }).join('') || '<p class="dp-cl sys">在這裡和房間裡的人聊天。開始之後就專心玩囉。</p>';
    }
    function paint() {
      if (!s.st) return;
      var x = st(), r = room(), mm = m(), host = x.me.host, watch = x.me.watch, players = x.seats.filter(function (q) { return q.seat < 100; }), watchers = x.seats.filter(function (q) { return q.seat >= 100; });
      var mine = x.seats.filter(function (q) { return q.seat === x.me.seat; })[0] || {}, n = players.length, wait = players.filter(function (q) { return !q.ai && !q.ready && q.seat !== r.host && q.online; }).length;
      var away = players.filter(function (q) { return !q.ai && !q.online && q.seat !== r.host; }).length;
      var over = r.phase === 'reveal' || r.phase === 'done';
      var h = DP.head('房間 ' + r.code, { kicker: (mm.fam === 'guess' ? '你畫我猜' : '畫畫傳話') + ' ・ 聯機', right: '<div class="dp-hbtns"><button type="button" class="dp-ib" data-a="howto" aria-label="怎麼玩">' + ic('info') + '</button><button type="button" class="dp-ib" data-a="share" aria-label="邀請朋友">' + ic('share') + '</button></div>' }) +
        '<div class="dp-room dp-oroomb">';
      if (s.fails >= 2) h += '<p class="dp-warn">連線不太穩，正在重新連上…</p>';
      if (over) h += '<section class="dp-card dp-onl-over"><p class="dp-p">' + (r.phase === 'reveal' ? '這一局還在看畫冊。' : '這一局結算好了。') + (host ? '按「再來一局」大家就會回到房間。' : '房主按「再來一局」之後，大家會回到這裡。') + '</p><div class="dp-row">' +
        (host ? '<button type="button" class="dp-btn pri" data-a="again">' + ic('refresh') + '再來一局</button>' : '') + '<button type="button" class="dp-btn" data-a="unpark">' + ic(r.phase === 'reveal' ? 'book' : 'image') + (r.phase === 'reveal' ? '回去看畫冊' : '回去看結算') + '</button></div></section>';
      h += '<section class="dp-card dp-codecard"><div><small>房間碼</small><b class="dp-bigcode">' + esc(r.code) + '</b>' + (r.locked ? '<em class="dp-tag">' + ic('lock') + '有密碼</em>' : '') + (r.minor ? '<em class="dp-tag">全年齡</em>' : '') + '</div>' +
        '<div class="dp-row tight"><button type="button" class="dp-btn sm" data-a="copy">' + ic('copy') + '複製邀請</button><button type="button" class="dp-btn sm" data-a="invite">' + ic('users') + '邀請好友</button></div></section>';
      h += '<button type="button" class="dp-modepick t-' + ((DP.ART && DP.ART.TINT[mm.id]) || 'pink') + '" data-a="mode"' + (host && !over ? '' : ' disabled') + '>' + DP.art(mm.id, 'md') + '<span><small>' + (host && !over ? '玩法 ・ 點一下換' : '玩法') + '</small><b>' + esc(mm.zh) + '</b><em>' + esc(mm.desc) + '</em></span>' + (host && !over ? ic('next') : '') + '</button>';
      h += '<section class="dp-card"><div class="dp-card-h"><b>玩家</b><small>' + n + ' / ' + mm.max + ' 人 ・ 最少 ' + mm.min + ' 人</small></div><div class="dp-seats">' +
        players.map(seatHTML).join('') +
        (host && !over && n < mm.max ? '<button type="button" class="dp-seat add" data-a="addai">' + ic('plus') + '<b>請 AI 角色</b><small>由你的裝置替它出手</small></button>' : '') + '</div>' +
        (n < mm.min ? '<p class="dp-warn">還差 ' + (mm.min - n) + ' 人。可以邀請朋友，或請 AI 角色補位。</p>' : '') +
        (mm.needAI && !players.some(function (q) { return q.ai; }) ? '<p class="dp-warn">AI 異想世界要有 AI 角色一起玩。</p>' : '') +
        (players.some(function (q) { return q.ai; }) ? '<p class="dp-note">AI 角色由房主的裝置替它們畫、猜、說話；它們看到的東西和真人一樣多。</p>' : '') +
        (watchers.length ? '<div class="dp-sub">觀戰<small>' + watchers.length + ' 人</small></div><div class="dp-watchers">' + watchers.map(function (q) { var o = s.seatObj(q); return '<button type="button" class="dp-wch" data-a="seat" data-s="' + q.seat + '">' + DP.face(o, 28) + '<span>' + esc(o.name) + '</span></button>'; }).join('') + '</div>' : '') +
        '</section>';
      h += '<section class="dp-card dp-ochat"><div class="dp-card-h"><b>聊天</b><small>開始之後就專心玩</small></div><div class="dp-chat sm" data-k="chat" aria-live="polite">' + chatHTML() + '</div>' +
        '<form class="dp-guessform" data-k="chatform"><input class="dp-in" data-k="msg" maxlength="60" autocomplete="off" enterkeyhint="send" placeholder="說點什麼…"><button type="submit" class="dp-btn pri" aria-label="送出">' + ic('send') + '</button></form></section>';
      if (host && !over) {
        h += '<section class="dp-card"><div class="dp-card-h"><b>房間</b><small>只有房主能改</small></div>' +
          '<div class="dp-field"><span>密碼<small>' + (r.locked ? '現在有密碼' : '現在沒有密碼') + '</small></span><div class="dp-row tight"><button type="button" class="dp-btn sm" data-a="pass">' + ic('lock') + (r.locked ? '換密碼' : '設密碼') + '</button>' + (r.locked ? '<button type="button" class="dp-btn sm ghost" data-a="nopass">拿掉密碼</button>' : '') + '</div></div>' +
          '<label class="dp-toggle"><span><b>全年齡房間</b><small>題庫只出適合所有年齡的題目</small></span><input type="checkbox" data-k="minorroom"' + (r.minor ? ' checked' : '') + '><i></i></label>' +
          '<div class="dp-row"><button type="button" class="dp-btn sm" data-a="cfgcode">' + ic('copy') + '複製房間配置</button><button type="button" class="dp-btn sm" data-a="cfgpaste">' + ic('paste') + '貼上配置</button></div></section>';
        h += '<div class="dp-cfg" data-k="cfg">' + DP.room.cfgHTML(cfgNow(), { online: true }) + '</div>';
      } else {
        h += '<section class="dp-card"><div class="dp-card-h"><b>規則</b><small>房主設定的</small></div>' + cfgSummary(r.cfg) + '<div class="dp-row"><button type="button" class="dp-btn sm" data-a="cfgcode">' + ic('copy') + '複製房間配置</button></div></section>';
      }
      if (!over) {
        h += '<div class="dp-startbar">';
        var bl = host ? blockers() : [];
        if (host) h += '<button type="button" class="dp-btn pri big" data-a="start"' + (bl.length ? ' aria-disabled="true" aria-describedby="dpwhy"' : '') + '>' + ic('play') + (wait ? '等 ' + wait + ' 人準備' : '開始') + '</button>' +
          (bl.length ? '<p class="dp-startwhy" id="dpwhy">還不能開始：' + esc(bl.map(function (q) { return q.t; }).join(' ・ ')) + '</p>' : '');
        else if (watch) h += '<button type="button" class="dp-btn big" data-a="towatch" data-v="0">' + ic('users') + '換到玩家座位</button>';
        else h += '<button type="button" class="dp-btn ' + (mine.ready ? '' : 'pri ') + 'big" data-a="ready">' + ic(mine.ready ? 'check' : 'play') + (mine.ready ? '準備好了（再按取消）' : '我準備好了') + '</button>';
        h += '</div>';
        if (host && away) h += '<p class="dp-note dp-center">有 ' + away + ' 位朋友離線了：開始時他們的頁面會自動補交。</p>';
      }
      h += '</div>';
      var y = DP.view().scrollTop, focus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.k : '', typed = ($('[data-k=msg]', scr) || {}).value || '';
      scr.innerHTML = h; DP.hydrate(scr); DP.view().scrollTop = y;
      var inp = $('[data-k=msg]', scr); if (inp) { inp.value = typed; if (focus === 'msg') try { inp.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
      var ch = $('[data-k=chat]', scr); if (ch) ch.scrollTop = ch.scrollHeight;
    }
    function sigOf() { var x = st(); return JSON.stringify([x.room, x.seats, x.me, s.chat.length, s.fails, Object.keys(s.faces).length]); }
    var off = s.on(function (ev) {
      if (dead) return;
      if (ev.type === 'state' || ev.type === 'faces' || ev.type === 'net') {
        if (cfgDraft && ev.type === 'state' && !cfgT) cfgDraft = null;
        var sg = sigOf(); if (sg === lastSig && ev.type !== 'faces') return; lastSig = sg; paint();
      }
    });
    function setCfg(cfg) {
      cfgDraft = cfg; paint();
      clearTimeout(cfgT);
      cfgT = setTimeout(function () {
        cfgT = 0; var c = cfgDraft; if (!c) return;
        var send = JSON.parse(JSON.stringify(c)); delete send.words_n;
        if (m().fam === 'guess' && send.custom) send.words = DP.customWords(); else delete send.words;
        rpc('set', { p_room: s.room, p_cfg: send }).then(function () { s.poke(0); }, function (e) { cfgDraft = null; DP.toast(msgOf(e, '改不了設定')); s.poke(0); });
      }, 500);
    }
    DP.room.bindCfg(scr, function () { return cfgNow(); }, function (cfg) { if (s.isHost()) setCfg(cfg); });
    function inviteText() { var r = room(), mm = m(); return '來玩傳話遊戲「' + mm.zh + '」！\n房間碼：' + r.code + (r.locked ? '（有密碼，問我）' : '') + '\n打開 WARMTH 的「傳話遊戲」→「找朋友聯機」→ 輸入房間碼'; }
    function invite() {
      var W = WL(); if (!W) return;
      var sh = DP.sheet('<p class="dp-note">選好友，會在聊天裡傳房間碼給對方。</p><div class="dp-people" data-k="fr"><p class="dp-note">讀取好友中…</p></div>', { title: '邀請好友', wide: true });
      W.friends().then(function (list) {
        var box = $('[data-k=fr]', sh.el); if (!box) return;
        if (!list.length) { box.innerHTML = '<p class="dp-note">還沒有好友。可以先到聊天的「通訊錄」加好友，或直接把房間碼傳給對方。</p>'; return; }
        box.innerHTML = list.map(function (f) { return '<button type="button" class="dp-person" data-id="' + esc(f.id) + '">' + DP.face({ name: f.remark || f.nickname, avatar: f.avatar }, 40) + '<span><b>' + esc(f.remark || f.nickname || '朋友') + '</b><small>' + esc(f.remark ? f.nickname : '') + '</small></span>' + ic('send', 'dp-i ck') + '</button>'; }).join('');
        DP.hydrate(box);
      }, function (e) { var box = $('[data-k=fr]', sh.el); if (box) box.innerHTML = '<p class="dp-note">' + esc(msgOf(e, '讀不到好友')) + '</p>'; });
      sh.el.onclick = function (e) {
        var b = e.target.closest('[data-id]'); if (!b || b.disabled) return;
        b.disabled = true;
        W.direct(b.dataset.id).then(function (rid) { return W.send(rid, 'text', inviteText(), {}); }).then(function () { b.classList.add('on'); DP.toast('邀請送出了'); DP.sfx('submit'); }, function (er) { b.disabled = false; DP.toast(msgOf(er, '送不出去')); });
      };
    }
    function addAI() {
      var used = {}; st().seats.forEach(function (q) { if (q.ai) used[q.ai.id] = 1; });
      DP.cast().then(function (people) {
        if (!people.length) { DP.toast('沒有可以邀請的角色'); return; }
        var sh = DP.sheet('<p class="dp-note">AI 角色會由你的裝置替它畫、猜、說話。點一下請它入座。</p><div class="dp-people">' + people.map(function (x) {
          var k = aiKey(x); return '<button type="button" class="dp-person' + (used[k] ? ' on' : '') + '" data-id="' + esc(x.id) + '"' + (used[k] ? ' disabled' : '') + '>' + DP.face({ ai: true, person: x, name: x.name }, 44) + '<span><b>' + esc(x.name) + '</b><small>' + esc(x.occupation || x.tagline || (x.persona || '').slice(0, 24)) + '</small></span>' + ic('check', 'dp-i ck') + '</button>';
        }).join('') + '</div>', { title: '請 AI 角色', wide: true });
        sh.el.onclick = function (e) {
          var b = e.target.closest('[data-id]'); if (!b || b.disabled) return;
          var person = people.filter(function (x) { return String(x.id) === b.dataset.id; })[0]; if (!person) return;
          b.disabled = true;
          var key = aiKey(person); s.aiPeople[key] = person;
          smallAvatar(person.avatar).then(function (av) {
            return rpc('ai_add', { p_room: s.room, p_ai: { id: key, name: DP.clip(person.name || '角色', 24), persona: AI.personaFor(person), avatar: av || null } });
          }).then(function () { b.classList.add('on'); DP.sfx('join'); s.poke(0); }, function (er) { b.disabled = false; DP.toast(msgOf(er, '請不進來')); });
        };
      });
    }
    function seatSheet(seat) {
      var x = s.seatRow(seat); if (!x) return;
      var o = s.seatObj(x), r = room(), host = s.isHost(), me = seat === st().me.seat, over = r.phase === 'reveal' || r.phase === 'done';
      var muted = !!DP.SET.mute[x.ai ? x.ai.id : x.pid], acts = [];
      if (!me && x.ai && host && !over) {
        acts.push('<div class="dp-sub">遊戲個性<small>決定畫風、猜得多快、多敢猜</small></div><div class="dp-personas">' + AI.PERSONAS.map(function (pe) { return '<button type="button" class="dp-pers' + (x.ai.persona === pe.id ? ' on' : '') + '" data-p="' + pe.id + '">' + esc(pe.zh) + '<small>' + esc(pe.tag) + '</small></button>'; }).join('') + '</div>');
      }
      if (!me) acts.push('<label class="dp-toggle"><span><b>靜音' + (x.ai ? '這位角色' : '這個人') + '</b><small>不顯示' + (x.ai ? '它' : '他') + '在遊戲裡說的話（只影響你自己）</small></span><input type="checkbox" data-k="mute"' + (muted ? ' checked' : '') + '><i></i></label>');
      var btns = [];
      if (host && !me && !over) btns.push('<button type="button" class="dp-btn sm bad ghost" data-k="kick">' + (x.ai ? '請離座位' : '請離房間') + '</button>');
      if (host && !me && !x.ai && x.online) btns.push('<button type="button" class="dp-btn sm" data-k="host">' + ic('crown') + '交給他當房主</button>');
      if (!me && !x.ai) btns.push('<button type="button" class="dp-btn sm ghost" data-k="report">' + ic('flag') + '檢舉</button><button type="button" class="dp-btn sm ghost" data-k="block">封鎖</button>');
      if (me && !host && !over) btns.push('<button type="button" class="dp-btn sm" data-k="watchme">' + ic(seat >= 100 ? 'users' : 'eye') + (seat >= 100 ? '換到玩家座位' : '改成觀戰') + '</button>');
      var sh = DP.sheet('<div class="dp-seathead">' + DP.face(o, 56) + '<div><b>' + esc(o.name) + '</b><small>' + esc(x.ai ? 'AI 角色 ・ 由房主的裝置出手' : (me ? '你' : (x.online ? '在線上' : '離線'))) + '</small></div></div>' + acts.join('') + (btns.length ? '<div class="dp-row end">' + btns.join('') + '</div>' : ''), { title: seat >= 100 ? '觀戰' : '座位' });
      sh.el.onclick = function (e) {
        var b = e.target.closest('[data-p],[data-k]'); if (!b || b.tagName === 'INPUT') return;
        if (b.dataset.p != null) {
          rpc('ai_add', { p_room: s.room, p_seat: seat, p_ai: { id: x.ai.id, name: x.ai.name, persona: b.dataset.p, avatar: s.faces[seat] || null } }).then(function () { s.seatCache = {}; s.poke(0); }, function (er) { DP.toast(msgOf(er)); });
          $$('.dp-pers', sh.el).forEach(function (q) { q.classList.toggle('on', q === b); }); DP.sfx('tap'); return;
        }
        var k = b.dataset.k;
        if (k === 'kick') { sh.close(); DP.confirm(x.ai ? '請離座位' : '請離房間', x.ai ? '這位角色會離開座位。' : '請離之後，' + o.name + ' 不能再用房間碼回來。', '請離', true).then(function (ok) { if (ok) rpc('kick', { p_room: s.room, p_seat: seat }).then(function () { s.poke(0); }, function (er) { DP.toast(msgOf(er)); }); }); }
        else if (k === 'host') { sh.close(); rpc('host_set', { p_room: s.room, p_seat: seat }).then(function () { DP.toast('房主交給 ' + o.name + ' 了'); s.poke(0); }, function (er) { DP.toast(msgOf(er)); }); }
        else if (k === 'report') { sh.close(); reportSheet(seat, o.name); }
        else if (k === 'block') { sh.close(); DP.confirm('封鎖 ' + o.name, '封鎖後你看不到他的聊天和留言，他也不能再加入你在的房間。可以在聊天的「通訊錄 → 黑名單」解除封鎖。', '封鎖', true).then(function (ok) { if (ok && WL()) WL().block(x.pid).then(function () { DP.toast('封鎖了'); s.poke(0); }, function (er) { DP.toast(msgOf(er)); }); }); }
        else if (k === 'watchme') { sh.close(); rpc('watch', { p_room: s.room, p_watch: seat < 100 }).then(function () { s.poke(0); }, function (er) { DP.toast(msgOf(er)); }); }
      };
      sh.el.onchange = function (e) {
        if (e.target.dataset.k !== 'mute') return;
        var id = x.ai ? x.ai.id : x.pid; if (e.target.checked) DP.SET.mute[id] = 1; else delete DP.SET.mute[id]; DP.saveSet();
      };
    }
    function reportSheet(seat, name) {
      var sh = DP.sheet('<p class="dp-p">檢舉會連同他最近在房間裡說的幾句話一起送給 WARMTH 的管理員看，不會通知對方。</p><div class="dp-acts">' + PLAYER_REPORT.map(function (r) { return '<button type="button" class="dp-act" data-r="' + r + '">' + ic('flag') + '<b>' + r + '</b></button>'; }).join('') + '</div>', { title: '檢舉 ' + name });
      sh.el.onclick = function (e) { var b = e.target.closest('[data-r]'); if (!b) return; sh.close(); rpc('report', { p_room: s.room, p_reason: b.dataset.r, p_seat: seat }).then(function () { DP.toast('檢舉送出了，謝謝你'); }, function (er) { DP.toast(msgOf(er)); }); };
    }
    function pickMode() {
      function block(title, arr) { return '<div class="dp-sub">' + title + '</div><div class="dp-modegrid">' + arr.map(function (mm) { return '<button type="button" class="dp-mode t-' + ((DP.ART && DP.ART.TINT[mm.id]) || 'pink') + (mm.id === room().mode ? ' on' : '') + '" data-m="' + mm.id + '">' + DP.art(mm.id, 'sm') + '<span class="dp-mode-t"><b>' + esc(mm.zh) + '</b><small>' + esc(mm.desc) + '</small><em>' + mm.min + '–' + mm.max + ' 人</em></span></button>'; }).join('') + '</div>'; }
      var sh = DP.sheet(block('畫畫傳話', E.CHAIN) + block('你畫我猜', E.GUESS), { title: '換玩法', wide: true });
      sh.el.onclick = function (e) {
        var b = e.target.closest('[data-m]'); if (!b) return;
        var id = b.dataset.m, local = DP.room.loadRoom(id), cfg = JSON.parse(JSON.stringify(local.cfg));
        if (E.mode(id).fam === 'guess' && cfg.custom) cfg.words = DP.customWords();
        sh.close(); DP.sfx('page');
        rpc('set', { p_room: s.room, p_mode: id, p_cfg: cfg }).then(function () { cfgDraft = null; s.poke(0); }, function (er) { DP.toast(msgOf(er, '換不了玩法')); });
      };
    }
    function codeSheet() {
      var code = DP.room.cfgCode(room().cfg);
      var sh = DP.sheet('<p class="dp-note">房間配置碼記著玩法、時間、題庫和畫具限制。貼給朋友，或下次開房時貼回來。</p><textarea class="dp-in code" rows="3" readonly>' + esc(code) + '</textarea>' +
        '<div class="dp-row"><button type="button" class="dp-btn" data-k="copy">' + ic('copy') + '複製配置</button></div>', { title: '房間配置' });
      sh.el.onclick = function (e) { var b = e.target.closest('[data-k]'); if (!b) return; DP.room.copyText(code).then(function (ok) { if (ok) DP.toast('複製好了'); else { var t = $('textarea', sh.el); t.focus(); t.select(); DP.toast('已經選好了，用系統的複製'); } }); };
    }
    function start() {
      var x = st(), r = room(), mm = m(), players = x.seats.filter(function (q) { return q.seat < 100; });
      var bl = blockers();
      if (bl.length) { DP.toast(bl.map(function (q) { return q.toast; }).join('；')); return; }
      DP.sfx('start'); DP.buzz(12);
      var send = Promise.resolve();
      if (cfgT) { clearTimeout(cfgT); cfgT = 0; var c = JSON.parse(JSON.stringify(cfgDraft || r.cfg)); delete c.words_n; if (mm.fam === 'guess' && c.custom) c.words = DP.customWords(); else delete c.words; send = rpc('set', { p_room: s.room, p_cfg: c }); }
      send.then(function () { return rpc('start', { p_room: s.room }); }).then(function () { s.poke(0); }, function (e) { DP.toast(msgOf(e, '開始不了')); s.poke(0); });
    }
    scr.onclick = function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return;
      var a = b.dataset.a;
      if (a === 'back') { leave(); return; }
      DP.sfx('tap');
      if (a === 'seat') seatSheet(Number(b.dataset.s));
      else if (a === 'ready') { var mine = st().seats.filter(function (q) { return q.seat === st().me.seat; })[0] || {}; rpc('ready', { p_room: s.room, p_ready: !mine.ready }).then(function () { s.poke(0); }, function (er) { DP.toast(msgOf(er)); }); }
      else if (a === 'towatch') rpc('watch', { p_room: s.room, p_watch: b.dataset.v === '1' }).then(function () { s.poke(0); }, function (er) { DP.toast(msgOf(er)); });
      else if (a === 'start') start();
      else if (a === 'addai') addAI();
      else if (a === 'mode') { if (s.isHost()) pickMode(); }
      else if (a === 'copy' || a === 'share') DP.room.copyText(inviteText()).then(function (ok) { DP.toast(ok ? '邀請複製好了，貼給朋友吧' : '房間碼是 ' + room().code); });
      else if (a === 'invite') invite();
      else if (a === 'howto') DP.howto(room().mode);
      else if (a === 'pass') DP.prompt('房間密碼', { ph: '最多 24 個字', max: 24, ok: '設定' }).then(function (v) { if (v == null) return; rpc('set', { p_room: s.room, p_pass: v }).then(function () { DP.toast(v ? '設好密碼了' : '拿掉密碼了'); s.poke(0); }, function (er) { DP.toast(msgOf(er)); }); });
      else if (a === 'nopass') rpc('set', { p_room: s.room, p_pass: '' }).then(function () { DP.toast('拿掉密碼了'); s.poke(0); }, function (er) { DP.toast(msgOf(er)); });
      else if (a === 'cfgcode') codeSheet();
      else if (a === 'cfgpaste') DP.prompt('貼上配置', { area: true, ph: 'DP1.…', ok: '套用', max: 4000 }).then(function (v) {
        if (v == null) return; var o = DP.room.parseCode(v); if (!o) { DP.toast('看不懂這個配置碼'); return; }
        var cfg = JSON.parse(JSON.stringify(o.cfg)); if (E.mode(cfg.mode).fam === 'guess' && cfg.custom) cfg.words = DP.customWords();
        rpc('set', { p_room: s.room, p_mode: cfg.mode, p_cfg: cfg }).then(function () { cfgDraft = null; DP.toast('套用好了'); s.poke(0); }, function (er) { DP.toast(msgOf(er)); });
      });
      else if (a === 'again') goAgain(s);
      else if (a === 'unpark') s.unpark();
    };
    scr.addEventListener('change', function (e) {
      if (e.target.dataset.k === 'minorroom') rpc('set', { p_room: s.room, p_minor: e.target.checked }).then(function () { s.poke(0); }, function (er) { e.target.checked = !e.target.checked; DP.toast(msgOf(er)); });
    });
    scr.addEventListener('submit', function (e) {
      e.preventDefault();
      var inp = $('[data-k=msg]', scr), txt = DP.clip(inp.value, 60); if (!txt) return;
      inp.value = '';
      rpc('say', { p_room: s.room, p_text: txt }).then(function () { s.poke(0); }, function (er) { inp.value = txt; DP.toast(msgOf(er, '沒有送出去')); });
    });
    function leave() {
      var r = room();
      DP.confirm('離開房間', r.phase === 'lobby' ? (s.isHost() ? '你是房主：離開後房主會交給下一位。' : '離開後可以用房間碼再回來。') : '離開後可以用房間碼再回來。', '離開', true).then(function (ok) { if (ok) { dead = true; DP.back(); } });
    }
    lastSig = sigOf(); paint();
    if (room().phase === 'lobby' && s.attached === 1) s.poke(0);
    return {
      back: function () { if (dead) return true; leave(); return false; },
      leave: function () { dead = true; clearTimeout(cfgT); off(); s.detach(); }
    };
  };

  DP.online = {
    open: function (modeId) { DP.show('online', { mode: modeId }); },
    join: function (code) { DP.show('online', { code: cleanCode(code) }); },
    session: function () { return S; },
    _aiKey: aiKey, _secretFor: secretFor, _paletteFor: paletteFor
  };
})();

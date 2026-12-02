/* 餘溫・桌遊俱樂部 — 對局執行器 BGPlay（os/bg-play.js）
 * 一般 <script>（碰 DOM）。要先載入 bg-engine、bg-registry、bg-store、tabletop-ai、bg-ai-core、bg-ui、遊戲檔。配 bg.css＋bg-play.css。
 *
 * BGPlay 是「唯一拿著 match 的人」：建立／還原對局、輪到 AI 席位時跑 BGAI.turn、每接受一個行動就存檔、結束時重跑驗證再記戰績。
 * 牌桌畫面（遊戲的 mountTable）只拿到席位把手 port；這裡在它上面疊一層 HUD：席位（頭像、名字、回合狀態、一句話）、狀態列、操作列、結果。
 *
 *   const session = BGPlay.start(container, {
 *     gameId, options, seed?, seats:[{ seatId, name, controller:'human'|'bot'|'llm', ownerId, person, characterId, difficulty }],
 *     humanSeat:'s1'（watch 模式可省略）, mode:'play'|'watch'|'practice', resume: matchId?, speed:1, talk:true, title?
 *   })
 *   session.on('end'|'exit'|'save'|'ready'|'error', fn)   session.pause()／resume()／save()／park()／unpark()／dispose()／matchId
 *   BGPlay.replay(container, { matchId } | { log }) → 同樣形狀的 session（只讀、可以一步一步看、跳回開頭）
 *
 * 席位可以帶 profile（BGAI.profile 算好的那一筆）；沒帶就用 BGAI.profile(person, difficulty, BGPlay.SALT)——和俱樂部開房精靈推人格用同一個 salt，
 *   所以精靈上看到的人格＝牌桌上的人格，續玩時也一樣。
 * 練習模式（mode:'practice'）：操作列有「提示」（用這款遊戲的 AI 策略，在你的合法行動裡挑一步給你看，不會替你走）與「悔棋」
 *   （用紀錄重跑到你上一次行動之前；骰子與發牌照種子，重來還是同樣的結果）；練習局不記入戰績。
 * 停放：外殼在 window 發 wos:park／wos:unpark、在 document 發 wos:hidden／wos:shown；兩種都接，重複收到只做一次。
 *
 * 畫面拿到的 ctx（ARCH g.2）：{ seats, humanSeat, mode, host:{ pause, resume, resign, save, speed, canUndo, undo?, hint? }, say, quality, reduced, toast, onExit,
 *                               status(text)（狀態列）, insets:{ top, bottom }（HUD 佔掉的高度，鏡頭要避開）, view2d（一開始要不要 2D）, replay（重播中） }
 * 畫面回傳 ctl：{ park, unpark, resize, dispose, view2d?(on), onEvent? }
 */
(function (root) {
  'use strict';
  var doc = root.document;
  var E = root.BGEngine, BG = root.BG;
  function S() { return root.BGStore || null; }
  function AI() { return root.BGAI || null; }
  function UI() { return root.BGUI || null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function icon(n) { var U = UI(); return U ? U.icon(n) : ''; }
  function reduced() { var U = UI(); return U ? U.reduced() : false; }
  function prefGet(k, d) { try { var v = root.localStorage.getItem('warmth.boardgame.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function prefSet(k, v) { try { root.localStorage.setItem('warmth.boardgame.' + k, JSON.stringify(v)); } catch (e) { /* 私密模式 */ } }
  function later(fn, ms) { return root.setTimeout(fn, ms || 0); }

  var CODE_ZH = {
    STALE_STATE: '局面剛變了，再看一次。', WRONG_TURN: '還沒輪到你。', ILLEGAL_ACTION: '這一步不合規則。',
    UNAUTHORIZED: '這個席位現在不是你在控制。', MATCH_ENDED: '這局已經結束了。', INVALID_PAYLOAD: '這一步的內容不對。', BUDGET_EXCEEDED: '這局的步數到上限了。'
  };
  var REASON_ZH = {
    FIVE_IN_ROW: '連成五子', BOARD_FULL: '棋盤下滿', NO_MOVES_LEFT: '雙方都無子可下', HAND_EMPTY: '手牌出完',
    STALEMATE_FEWEST: '牌都抽光，比剩下的點數', TIME_UP: '回合到上限，比剩下的點數', RESIGNED: '認輸', ABANDONED: '中途離開'
  };
  var DIFF_ZH = { easy: '新手', normal: '普通', hard: '困難', expert: '專家' };
  /** 推遊戲人格的 salt：俱樂部（開房精靈、角色卡）與牌桌共用，同一位角色＋同一個難度＝同一種人格 */
  var SALT = 'club';

  /** 每款遊戲在席位牌上顯示的一行（只用公開觀測） */
  var META = {
    gomoku: function (pub, id) { return pub.colors ? (pub.colors.black === id ? '執黑' : '執白') : ''; },
    othello: function (pub, id) { if (!pub.colors) return ''; var b = pub.colors.black === id; return (b ? '黑 ' + pub.counts.BLACK : '白 ' + pub.counts.WHITE) + ' 顆'; },
    emberline: function (pub, id) { var n = pub.handCounts ? pub.handCounts[id] : 0; return n + ' 張' + (n === 1 ? '・最後一盞' : ''); }
  };
  var STONE = {
    gomoku: function (pub, id) { return pub.colors ? (pub.colors.black === id ? 'black' : 'white') : ''; },
    othello: function (pub, id) { return pub.colors ? (pub.colors.black === id ? 'black' : 'white') : ''; }
  };

  // ───────── 小事件匯流排 ─────────
  function bus() {
    var L = {};
    return {
      on: function (t, fn) { (L[t] = L[t] || []).push(fn); return function () { var a = L[t] || [], i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); }; },
      emit: function (t, d) { (L[t] || []).slice().forEach(function (fn) { try { fn(d); } catch (e) { if (root.console) console.error(e); } }); }
    };
  }

  // ───────── 角色 ─────────
  function personFor(seat, castList) {
    if (seat.person) return seat.person;
    var A = AI();
    if (seat.controller === 'human' || seat.ownerId === 'user') return A ? A.USER : { id: 'user', name: seat.name || '你' };
    var hit = (castList || []).filter(function (p) { return p.id === seat.characterId; })[0];
    return hit || { id: seat.characterId || seat.seatId, name: seat.name || '玩家', guest: true };
  }

  // ═══════════════════ HUD ═══════════════════
  function buildShell(container, o) {
    var el = doc.createElement('div');
    el.className = 'bgp-root bg-root' + (o.replay ? ' is-replay' : '');
    el.innerHTML =
      '<div class="bgp-stage" aria-label="牌桌"></div>' +
      '<div class="bgp-hud">' +
        '<header class="bgp-top">' +
          '<button class="bg-ic bgp-exit" type="button" aria-label="返回：離開牌桌">' + icon('back') + '</button>' +
          '<div class="bgp-title"><b class="bgp-name"></b><span class="bgp-sub"></span></div>' +
          '<button class="bg-ic bgp-more" type="button" aria-label="對局選單">' + icon('more') + '</button>' +
        '</header>' +
        '<div class="bgp-seats" role="list" aria-label="席位"></div>' +
        '<div class="bgp-bottom">' +
          '<p class="bgp-status" role="status" aria-live="polite"></p>' +
          '<nav class="bgp-dock" aria-label="對局操作"></nav>' +
        '</div>' +
      '</div>' +
      '<div class="bgp-result" hidden></div>';
    container.appendChild(el);
    return el;
  }

  function seatPlate(seat, person, game) {
    var A = AI(), li = doc.createElement('div');
    li.className = 'bgp-seat'; li.setAttribute('role', 'listitem'); li.dataset.seat = seat.seatId;
    var face = A ? A.face(person, 38) : '<span class="bg-face">' + esc((person.name || '?')[0]) + '</span>';
    li.innerHTML =
      '<span class="bgp-face">' + face + '<i class="bgp-stone" data-c=""></i></span>' +
      '<span class="bgp-who"><b>' + esc(seat.name || person.name || seat.seatId) + '</b><small class="bgp-meta"></small></span>' +
      '<span class="bgp-turn" aria-hidden="true"></span>' +
      '<div class="bgp-say" hidden><p></p></div>';
    if (A && A.hydrate) A.hydrate(li);
    void game;
    return li;
  }

  // ═══════════════════ 對局 ═══════════════════
  function start(container, opts) {
    opts = opts || {};
    var B = bus(), session = { on: B.on };
    var entry = BG && BG.games.get(opts.gameId);
    if (!entry) { later(function () { B.emit('error', { code: 'UNKNOWN_GAME', message: '找不到這款遊戲：' + opts.gameId }); }); return Object.assign(session, { dispose: function () {} }); }
    var adapter = entry.adapter(opts.options || {}), M = entry.manifest;
    var el = buildShell(container, opts);
    var $ = function (s) { return el.querySelector(s); };
    var stageEl = $('.bgp-stage'), statusEl = $('.bgp-status'), seatsEl = $('.bgp-seats'), dockEl = $('.bgp-dock'), resultEl = $('.bgp-result');
    $('.bgp-name').textContent = M.name;
    var match = null, ctl = null, humanPort = null, viewPort = null, persons = {}, profiles = {}, castList = [];
    var mode = opts.mode || 'play', humanSeat = mode === 'watch' ? null : (opts.humanSeat || null);
    var speed = opts.speed || prefGet('play.speed', 1), talkOn = opts.talk !== false && prefGet('play.talk', true) !== false;
    var view2d = !!prefGet('play.view2d', false);
    var disposed = false, parked = false, busy = {}, tokens = {}, saveTimer = 0, ended = false, unsub = null;
    var mountGen = 0, mounting = false, child = null;   // mount 的世代號（悔棋連點）、結果卡開的重播（由這個 session 負責收）
    var talkBudget = AI() ? AI().budget(24) : null, lastTalk = {}, talkN = 0, statusOverride = '', bubbleTimers = {}, undos = 0, hintN = 0;

    function toast(text, kind) { var U = UI(); if (U) U.toast(el, text, { kind: kind || 'info' }); }
    function setStatus(text) { statusOverride = text || ''; renderStatus(); }

    // ── 建立或還原 ──
    var ready = Promise.resolve().then(function () {
      var A = AI();
      return A && A.cast ? A.cast().catch(function () { return []; }) : [];
    }).then(function (list) {
      castList = list || [];
      if (opts.resume && S()) return S().matches.load(opts.resume);
      return null;
    }).then(function (saved) {
      if (disposed) return;
      if (saved && saved.snapshot) {
        match = E.restore(adapter, saved.snapshot);
        humanSeat = saved.head.humanSeat || humanSeat;
        mode = humanSeat ? (saved.head.mode === 'practice' ? 'practice' : 'play') : 'watch';
        undos = saved.head.undos | 0;
      } else if (opts.resume) {
        throw Object.assign(new Error('找不到這局的存檔（可能已經結束或被刪掉）'), { code: 'NO_SAVE' });
      } else {
        var seats = (opts.seats || []).map(function (s, i) {
          return { seatId: s.seatId || 's' + (i + 1), name: s.name || (entry.seatNames && entry.seatNames[i]) || ('席位 ' + (i + 1)), controller: s.controller || 'bot', ownerId: s.ownerId || (s.controller === 'human' ? 'user' : undefined), characterId: s.characterId || (s.person && s.person.id) || null, difficulty: s.difficulty || 'normal' };
        });
        if (!seats.length) seats = E.seats(M.minSeats).map(function (s, i) { return { seatId: s.seatId, name: entry.seatNames ? entry.seatNames[i] : s.seatId, controller: 'bot', difficulty: 'normal' }; });
        seats.forEach(function (s) { if (s.ownerId === undefined) delete s.ownerId; });
        match = E.create(adapter, { seed: opts.seed != null && opts.seed !== '' ? opts.seed : (S() ? S().id('seed') : 'seed-' + Math.floor(Math.random() * 1e9)), seats: seats, options: entry.cleanOptions(opts.options || {}), matchId: S() ? S().id('m') : undefined, meta: { title: opts.title || M.name } });
      }
      var given = {}; (opts.seats || []).forEach(function (s, i) { given[s.seatId || 's' + (i + 1)] = s; });
      match.seats().forEach(function (s) {
        var g = given[s.seatId] || {};
        var p = personFor({ seatId: s.seatId, name: s.name, controller: s.controller, characterId: s.characterId, person: g.person, ownerId: s.seatId === humanSeat ? 'user' : null }, castList);
        persons[s.seatId] = p;
        var A = AI();
        profiles[s.seatId] = g.profile && g.profile.styles ? g.profile : (A ? A.profile(p.user ? { id: 'user', name: p.name, guest: true } : p, s.difficulty || g.difficulty || 'normal', SALT) : null);
      });
      session.matchId = match.id;
      mount();
    }).catch(function (e) {
      if (disposed) return;
      el.querySelector('.bgp-stage').innerHTML = UI() ? UI().state({ kind: 'error', title: '這局開不起來', text: e.message || String(e) }) : esc(e.message);
      B.emit('error', { code: e.code || 'START_FAILED', message: e.message || String(e) });
    });

    function seatList() { return match.seats().map(function (s) { var pr = profiles[s.seatId], A = AI(); return { seatId: s.seatId, name: s.name, controller: s.controller, person: persons[s.seatId], profile: pr, persona: A && pr ? A.persona(pr) : null, color: s.color || null }; }); }

    // 給畫面的把手：真正的 port 會在接管／交還時換新（租約變了），這個代理永遠指到目前那一個
    function proxyPort() {
      var P = {};
      ['observe', 'legal', 'act', 'events', 'on', 'seats', 'isOver', 'result', 'valid', 'fx'].forEach(function (k) {
        P[k] = function () { var p = humanPort || viewPort; return p[k].apply(p, arguments); };
      });
      P.seatId = humanSeat; P.viewer = humanSeat || 'spectator'; P.matchId = match.id; P.manifest = viewPort.manifest;
      return P;
    }

    function mount() {
      viewPort = match.port(null);
      humanPort = humanSeat ? match.port(humanSeat) : null;
      // 席位
      seatsEl.innerHTML = '';
      seatsEl.dataset.n = String(match.seats().length);
      match.seats().forEach(function (s) { var li = seatPlate(s, persons[s.seatId], M.id); if (s.seatId === humanSeat) li.classList.add('is-me'); seatsEl.appendChild(li); });
      // 操作列
      renderDock();
      var ctx = {
        seats: seatList(), humanSeat: humanSeat, mode: mode, game: M.id,
        host: { pause: pause, resume: resume, resign: resign, save: saveNow, speed: setSpeed, canUndo: mode === 'practice', undo: mode === 'practice' ? undo : null, hint: mode === 'practice' ? hint : null },
        say: say, quality: root.W3D ? root.W3D.quality : null, reduced: reduced(), toast: toast, onExit: exit,
        status: setStatus, insets: insets(), view2d: view2d, replay: false
      };
      unsub = match.host.subscribe(onCommit);
      var gen = ++mountGen; mounting = true;
      Promise.resolve().then(function () { return entry.mountTable(stageEl, proxyPort(), ctx); }).then(function (c) {
        // 已經關掉，或在載入中又悔了一次棋（換了新的世代）：這個牌桌不要了
        if (disposed || gen !== mountGen) { if (c && c.dispose) try { c.dispose(); } catch (e) { /* 略過 */ } return; }
        mounting = false;
        ctl = c || {};
        render();
        if (mode === 'practice') renderDock();
        B.emit('ready', { matchId: match.id });
        greet();
        if (match.isOver()) finish(); else pump();
        saveSoon();
      }, function (e) {
        if (disposed || gen !== mountGen) return;
        mounting = false;
        stageEl.innerHTML = UI() ? UI().state({ kind: 'error', title: '牌桌載入失敗', text: (e && e.message) || String(e) }) : '';
        B.emit('error', { code: 'MOUNT_FAILED', message: (e && e.message) || String(e) });
      });
    }
    function insets() {
      var top = $('.bgp-top').offsetHeight + seatsEl.offsetHeight, bottom = $('.bgp-bottom').offsetHeight;
      return { top: top || 118, bottom: bottom || 120 };
    }

    // ── 每次提交之後（同步被叫；不能在這裡直接 execute） ──
    function onCommit(events, info) {
      if (disposed) return;
      later(function () {
        if (disposed) return;
        render();
        if (mode === 'practice') renderDock();
        events.forEach(react);
        saveSoon();
        if (info.over) finish(); else pump();
      });
    }

    // ── AI 席位 ──
    function pump() {
      if (disposed || parked || !match || match.isOver()) return;
      var god = match.host.observe();
      if (god.paused) return;
      god.current.forEach(function (id) {
        var seat = match.seats().filter(function (s) { return s.seatId === id; })[0];
        if (!seat || (seat.controller !== 'bot' && seat.controller !== 'llm') || busy[id]) return;
        runBot(id, seat);
      });
    }
    function runBot(id, seat) {
      var A = AI();
      if (!A) return;
      busy[id] = true;
      var tk = A.token(); tokens[id] = tk;
      renderSeats();
      var base = M.category === 'abstract' ? 520 : 760;
      var think = A.DIFFICULTY && root.TabletopAI ? undefined : base;
      A.turn(match.port(id), {
        profile: profiles[id], rng: match.rng.bot(id), gameId: M.id, source: entry.source, token: tk, speed: speed,
        thinkMs: think, llm: seat.controller === 'llm' && M.category !== 'abstract' ? { topK: 3 } : false
      }).then(function (r) {
        // 被取消（暫停、悔棋、託管切換）之後晚回來的舊回合：busy／tokens 已經交給新的回合，什麼都不要動
        if (tokens[id] !== tk) return;
        busy[id] = false; delete tokens[id];
        if (disposed) return;
        if (!r.ok && ['CANCELLED', 'LEASE', 'MATCH_ENDED', 'PAUSED', 'NOT_MY_TURN'].indexOf(r.reason) < 0) {
          // 策略出錯也不能卡住：用保底那一步
          var L = match.port(id).legal(), d = L.actions.filter(function (a) { return a.isDefault; })[0] || L.actions[0];
          if (d) match.port(id).act(d.legalActionId);
        }
        renderSeats();
        later(pump, 30);
      });
    }
    function cancelBots() { Object.keys(tokens).forEach(function (k) { tokens[k].cancel(); }); tokens = {}; busy = {}; }

    // ── 角色說話 ──
    function say(seatId, text, o) {
      var li = seatsEl.querySelector('[data-seat="' + seatId + '"]');
      if (!li || !text) return;
      var b = li.querySelector('.bgp-say');
      b.querySelector('p').innerHTML = esc(text) + (o && o.demo ? ' <span class="bg-tag" data-s="demo">示範回覆</span>' : '');
      b.hidden = false; b.classList.remove('is-out');
      clearTimeout(bubbleTimers[seatId]);
      bubbleTimers[seatId] = later(function () { b.classList.add('is-out'); bubbleTimers[seatId] = later(function () { b.hidden = true; }, 320); }, 4600 / Math.max(1, Math.min(2, speed)));
    }
    function talk(seatId, event, c) {
      var A = AI(), seat = match.seats().filter(function (s) { return s.seatId === seatId; })[0];
      if (!A || !talkOn || !seat || seat.controller === 'human' || !profiles[seatId]) return;
      var now = match.stateVersion(), last = lastTalk[seatId];
      if (last != null && now - last < 6 && event !== 'win' && event !== 'lose') return;
      lastTalk[seatId] = now;
      var rng = match.rng.fx('talk|' + seatId + '|' + (++talkN));
      A.talk({ profile: profiles[seatId], event: event, ctx: c || {}, game: M.name, rng: rng, budget: talkBudget }).then(function (r) {
        if (!disposed && r && r.text) say(seatId, r.text, { demo: r.demo });
      }, function () {});
    }
    function greet() {
      var bots = match.seats().filter(function (s) { return s.controller !== 'human'; });
      bots.slice(0, bots.length > 1 && match.seats().length > 2 ? 1 : 2).forEach(function (s, i) { later(function () { if (!disposed && match.stateVersion() < 4) talk(s.seatId, 'join'); }, 700 + i * 1500); });
    }
    function nameOf(id) { var s = match.seats().filter(function (x) { return x.seatId === id; })[0]; return s ? s.name : id; }
    function react(e) {
      var p = e.payload || {};
      if (e.type === 'DISC_PLACED' && p.flipped && p.flipped.length >= 5) talk(p.seatId, 'gain', { amount: p.flipped.length });
      if (e.type === 'DISC_PLACED' && p.flipped && p.flipped.length >= 5) match.seats().forEach(function (s) { if (s.seatId !== p.seatId) talk(s.seatId, 'loss', { name: nameOf(p.seatId) }); });
      if (e.type === 'TURN_PASSED') talk(p.seatId, 'pass');
      if (e.type === 'TURN_SKIPPED' && p.drew) talk(p.seatId, 'bad', { amount: p.drew });
      if (e.type === 'LAST_EMBER') { talk(p.seatId, 'good'); toast(nameOf(p.seatId) + '：最後一盞'); }
      if (e.type === 'STONE_PLACED' && p.n === 1) talk(p.seatId, 'turn');
    }

    // ── 畫面 ──
    function render() { renderSeats(); renderStatus(); renderSub(); }
    function renderSub() {
      var god = match.host.observe(), txt;
      if (god.over) txt = '對局結束';
      else if (god.paused) txt = '暫停中';
      else if (M.id === 'othello') txt = '第 ' + (god.public.moveCount + 1) + ' 手';
      else if (M.id === 'gomoku') txt = '第 ' + (god.public.moveCount + 1) + ' 手';
      else if (M.id === 'emberline') txt = '牌庫 ' + god.public.deckCount + ' 張・' + (god.public.dir > 0 ? '順時針' : '逆時針');
      else txt = god.phase || '';
      $('.bgp-sub').textContent = txt + (mode === 'watch' ? '・觀戰' : mode === 'practice' ? '・練習' : '') + (speed !== 1 ? '・×' + speed : '');
    }
    function renderSeats() {
      if (!match) return;
      var obs = match.host.observe(), pub = obs.public || {}, cur = obs.current;
      match.seats().forEach(function (s) {
        var li = seatsEl.querySelector('[data-seat="' + s.seatId + '"]');
        if (!li) return;
        var turn = cur.indexOf(s.seatId) >= 0 && !obs.over && !obs.paused;
        li.classList.toggle('is-turn', turn);
        var meta = META[M.id] ? META[M.id](pub, s.seatId) : '';
        var ctrl = s.controller === 'human' ? '' : s.controller === 'none' ? '・離席' : (s.seatId === humanSeat ? '・託管中' : '');
        li.querySelector('.bgp-meta').textContent = meta + ctrl;
        var st = STONE[M.id] ? STONE[M.id](pub, s.seatId) : '';
        li.querySelector('.bgp-stone').dataset.c = st;
        var tEl = li.querySelector('.bgp-turn');
        tEl.textContent = turn ? (busy[s.seatId] ? '思考中' : (s.seatId === humanSeat && s.controller === 'human' ? '輪到你' : '輪到')) : '';
        var f = li.querySelector('.bg-face'); if (f) f.classList.toggle('is-turn', turn);
        if (obs.over && obs.result) li.classList.toggle('is-win', (obs.result.winners || []).indexOf(s.seatId) >= 0);
      });
    }
    function renderStatus() {
      if (!match) return;
      var god = match.host.observe(), t;
      if (god.over) t = '對局結束';
      else if (god.paused) t = '暫停中・按「繼續」接著下';
      else if (statusOverride && humanSeat && god.current.indexOf(humanSeat) >= 0) t = statusOverride;
      else if (humanSeat && god.current.indexOf(humanSeat) >= 0 && humanCtl() === 'human') t = '輪到你了';
      else t = god.current.map(nameOf).join('、') + (god.current.some(function (id) { return busy[id]; }) ? ' 正在想…' : ' 的回合');
      statusEl.textContent = t;
    }
    function humanCtl() { var s = humanSeat && match.seats().filter(function (x) { return x.seatId === humanSeat; })[0]; return s ? s.controller : null; }

    function btn(id, ic, label, extra) { return '<button class="bgp-btn" type="button" data-a="' + id + '"' + (extra || '') + '>' + icon(ic) + '<span>' + esc(label) + '</span></button>'; }
    function renderDock() {
      if (!match) return;
      var god = match.host.observe();
      var h = '';
      if (god.over) {
        // 對局結束：只留還有作用的（不放按了沒反應的暫停、託管、認輸）
        h += btn('view2d', 'board', view2d ? '3D' : '2D', ' aria-pressed="' + (view2d ? 'true' : 'false') + '" aria-label="' + (view2d ? '切回 3D 牌桌' : '切到 2D 平面圖') + '"');
        if (ended) h += btn('result', 'trophy', '結果', ' aria-label="再看一次結果"');
        h += btn('replay', 'replay', '看重播');
        h += btn('leave', 'back', '離開', ' aria-label="離開牌桌"');
        dockEl.innerHTML = h;
        return;
      }
      h += god.paused ? btn('resume', 'play', '繼續') : btn('pause', 'pause', '暫停');
      h += btn('speed', 'clock', '×' + speed, ' aria-label="倍速，現在 ' + speed + ' 倍"');
      h += btn('view2d', 'board', view2d ? '3D' : '2D', ' aria-pressed="' + (view2d ? 'true' : 'false') + '" aria-label="' + (view2d ? '切回 3D 牌桌' : '切到 2D 平面圖') + '"');
      if (mode === 'practice') {
        var mine = humanSeat && !god.over && god.current.indexOf(humanSeat) >= 0;
        h += btn('hint', 'info', '提示', ' aria-label="提示：看 AI 會怎麼走（不會替你走）"' + (mine ? '' : ' disabled'));
        h += btn('undo', 'replay', '悔棋', ' aria-label="悔棋：回到你上一次行動之前"' + (lastHumanAt() >= 0 && !god.over && !mounting ? '' : ' disabled'));
      } else if (humanSeat) h += btn('auto', 'ai', humanCtl() === 'human' ? '託管' : '接回', ' aria-pressed="' + (humanCtl() !== 'human') + '" aria-label="' + (humanCtl() === 'human' ? '把我的席位交給 AI 託管' : '取回我的席位') + '"');
      // 認輸／結束觀戰收在「…」選單裡（第一層不放會被誤認成「關閉」的按鈕）
      dockEl.innerHTML = h;
    }
    dockEl.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b || !match) return;
      var a = b.dataset.a;
      if (a === 'pause') pause();
      else if (a === 'resume') resume();
      else if (a === 'speed') setSpeed(speed === 1 ? 2 : speed === 2 ? 4 : 1);
      else if (a === 'view2d') { view2d = !view2d; prefSet('play.view2d', view2d); if (ctl && ctl.view2d) ctl.view2d(view2d); renderDock(); }
      else if (a === 'auto') takeover();
      else if (a === 'hint') hint();
      else if (a === 'undo') undo();
      else if (a === 'resign') resign();
      else if (a === 'result') { if (resultEl.innerHTML) { resultEl.hidden = false; requestAnimationFrame(function () { resultEl.classList.add('is-in'); }); } }
      else if (a === 'replay') openReplay();
      else if (a === 'leave') exit();
    });
    $('.bgp-exit').addEventListener('click', function () { exit(); });
    $('.bgp-more').addEventListener('click', function () { menu(); });

    function pause() { if (!match || match.isOver()) return; cancelBots(); match.host.pause(); renderDock(); render(); saveSoon(); }
    function resume() { if (!match || match.isOver()) return; match.host.resume(); renderDock(); render(); pump(); }
    function setSpeed(x) { speed = [1, 2, 4].indexOf(x) >= 0 ? x : 1; prefSet('play.speed', speed); renderDock(); renderSub(); if (ctl && ctl.speed) ctl.speed(speed); }
    function takeover() {
      if (!humanSeat || match.isOver()) return;
      var to = humanCtl() === 'human' ? 'bot' : 'human';
      if (tokens[humanSeat]) { tokens[humanSeat].cancel(); delete tokens[humanSeat]; }
      var r = match.setController(humanSeat, to, 'user');
      if (!r.ok) { toast(CODE_ZH[r.code] || '沒辦法切換', 'error'); return; }
      busy[humanSeat] = false;
      humanPort = match.port(humanSeat);   // 新租約：舊把手之後的行動一律被拒
      toast(to === 'bot' ? '已交給 AI 託管，隨時可以接回' : '你接回了自己的席位');
      renderDock(); render(); pump();
    }
    // ── 練習模式：悔棋與提示 ──
    function lastHumanAt() {
      if (!match || !humanSeat) return -1;
      var ent = match.host.log().entries;
      for (var i = ent.length - 1; i >= 0; i--) if (ent[i].k === 'A' && ent[i].seat === humanSeat) return i;
      return -1;
    }
    function undo() {
      if (mode !== 'practice' || !match || disposed) return;
      if (mounting) return;   // 上一次悔棋的牌桌還在擺：不要疊兩個
      var cut = lastHumanAt();
      if (cut < 0) { toast('你還沒有下過任何一步，沒有可以悔的。'); return; }
      if (match.isOver()) { toast('這局已經結束，不能悔棋了。'); return; }
      var m2;
      try { m2 = E.replay(adapter, match.host.log(), { upto: cut }); } catch (e) { toast('這一步悔不回去（' + (e.code || e.message) + '）', 'error'); return; }
      cancelBots();
      if (unsub) { unsub(); unsub = null; }
      if (ctl && ctl.dispose) try { ctl.dispose(); } catch (e) { /* 略過 */ }
      ctl = null; stageEl.innerHTML = '';
      resultEl.hidden = true; resultEl.classList.remove('is-in'); resultEl.innerHTML = '';
      ended = false; statusOverride = ''; match = m2; undos++;
      mount();
      saveSoon();
      toast('悔了一步：回到你上一次行動之前（骰子與發牌照種子，重來還是一樣）');
    }
    function hint() {
      if (mode !== 'practice' || !match || !humanPort || disposed) return;
      var L = humanPort.legal(), A = AI();
      if (!L.actions.length) { toast('現在還沒輪到你。'); return; }
      var fn = A && A.policy ? A.policy.get(M.id, entry.source) : null;
      var prof = A ? A.profile({ id: 'user', name: '提示', guest: true }, 'hard', SALT) : null;
      var c = { seatId: humanSeat, gameId: M.id, profile: prof, persona: A && prof ? A.persona(prof) : null, difficulty: 'hard', rng: match.rng.fx('hint|' + match.stateVersion() + '|' + (++hintN)), T: root.TabletopAI || null, hint: true };
      var v0 = match.stateVersion();
      Promise.resolve().then(function () { return fn ? fn(humanPort.observe(), L.actions, c) : null; }).then(function (res) {
        if (disposed || match.stateVersion() !== v0) return;
        var id = res && typeof res === 'object' ? res.legalActionId : res;
        var la = L.actions.filter(function (a) { return a.legalActionId === id; })[0] || L.actions.filter(function (a) { return a.isDefault; })[0] || L.actions[0];
        var n = L.actions.length;
        var msg = '提示：' + la.label + (n > 1 ? '（你有 ' + n + ' 種走法）' : '（現在只有這一種走法）');
        setStatus(msg); toast(msg);
        if (ctl && typeof ctl.hint === 'function') try { ctl.hint(la); } catch (e) { /* 畫面沒有標示提示也沒關係 */ }
      }, function () { toast('這一步想不出提示。'); });
    }
    function resign() {
      if (!match || match.isOver()) return;
      var U = UI();
      var go = function () { if (match.isOver()) return; cancelBots(); match.host.end(humanSeat ? 'RESIGNED' : 'ABANDONED'); };
      if (!U) return go();
      U.confirm(el, { title: humanSeat ? '要認輸嗎？' : '要結束這場觀戰嗎？', text: humanSeat ? '這局會記成放棄，不算勝負。' : '對局會停在這裡。', ok: humanSeat ? '認輸' : '結束', cancel: '再想想', danger: true }).then(function (y) { if (y) go(); });
    }
    function menu() {
      var U = UI(); if (!U) return;
      var A = AI(), n = A ? A.notice() : null;
      var rules = (entry.rules || []).map(function (r) { return '<div class="bgp-rule"><b>' + esc(r.title) + '</b><p>' + esc(r.text) + '</p></div>'; }).join('');
      var body = '<div class="bgp-menu">' +
        (n && n.state !== 'ai' ? '<div class="bg-notice"><b>' + esc(n.title || '') + '</b> ' + esc(n.text || '') + '</div>' : '') +
        '<div class="bgp-menu-row">' +
          '<button class="bg-btn" type="button" data-m="save">' + icon('save') + '存檔</button>' +
          '<button class="bg-btn" type="button" data-m="talk" aria-pressed="' + talkOn + '">' + icon('voice') + (talkOn ? '角色說話：開' : '角色說話：關') + '</button>' +
        '</div>' +
        (match.isOver() ? '' : '<div class="bgp-menu-row"><button class="bg-btn is-danger" type="button" data-m="resign">' + icon('flag') + (humanSeat ? (mode === 'practice' ? '結束練習' : '認輸（這局不算勝負）') : '結束這場觀戰') + '</button></div>') +
        '<div class="bgp-menu-meta"><span>規則版本 ' + esc(M.rulesVersion) + '</span><span>種子 ' + esc(String(match.host.snapshot({ lite: true }).cfg.seed)) + '</span><span>' + (S() && S().mode && S().mode() === 'memory' ? '這次的存檔關掉就沒了' : '每一步自動存檔') + '</span></div>' +
        '<h3 class="bg-h2">規則</h3>' + rules + '</div>';
      var d = U.drawer(el, { title: M.name + '・對局選單', body: body });
      d.body.addEventListener('click', function (e) {
        var b = e.target.closest('[data-m]'); if (!b) return;
        if (b.dataset.m === 'save') { saveNow().then(function () { toast('已存檔'); }); }
        if (b.dataset.m === 'resign') { if (d && d.close) d.close(); resign(); }
        if (b.dataset.m === 'talk') { talkOn = !talkOn; prefSet('play.talk', talkOn); b.setAttribute('aria-pressed', String(talkOn)); b.lastChild.textContent = talkOn ? '角色說話：開' : '角色說話：關'; }
      });
    }

    // ── 存檔 ──
    function saveSoon() { if (!S() || !match || opts.ephemeral) return; clearTimeout(saveTimer); saveTimer = later(saveNow, 120); }
    function saveNow() {
      clearTimeout(saveTimer);
      if (!S() || !match || opts.ephemeral) return Promise.resolve(null);   // 試玩（工坊）：不寫存檔
      return S().matches.save(match, { humanSeat: humanSeat, title: opts.title || M.name, options: opts.options || undefined, demo: AI() ? AI().state() !== 'ai' : true, mode: mode, undos: undos }).then(function (r) { B.emit('save', { matchId: match.id }); return r; });
    }

    // ── 結束 ──
    function finish() {
      if (ended) return; ended = true;
      cancelBots();
      var res = match.result(), log = match.host.log();
      var v = E.verify(adapter, log, res.resultHash);
      renderDock(); render();
      var forced = !!res.forced || ['RESIGNED', 'ABANDONED'].indexOf(res.reason) >= 0;
      if (v.ok && !forced && mode !== 'practice' && S()) {
        var entries = match.seats().map(function (s) {
          var p = persons[s.seatId] || {}, out = !res.winners.length ? 'draw' : res.winners.indexOf(s.seatId) >= 0 ? 'win' : 'loss';
          return { id: s.seatId === humanSeat ? 'user' : (p.id || s.seatId), name: s.name, outcome: out };
        });
        S().profiles.settle(match.id, M.id, entries);
      }
      saveNow();
      // 說一句
      match.seats().forEach(function (s) { if (s.controller !== 'human' && res.winners.length) talk(s.seatId, res.winners.indexOf(s.seatId) >= 0 ? 'win' : 'lose'); });
      // 先讓牌桌演完最後一拍（連成的五子、翻完的盤面、最後一盞燈），再升起結果
      later(function () { if (!disposed) showResult(res, v, forced); }, reduced() ? 60 : 1700);
      B.emit('end', { matchId: match.id, result: res, verified: v.ok });
    }
    function showResult(res, v, forced) {
      var youWin = humanSeat && res.winners.indexOf(humanSeat) >= 0, draw = !res.winners.length && !forced;
      var head = forced ? (res.reason === 'RESIGNED' ? '你認輸了' : '對局結束') : draw ? '和局' : humanSeat ? (youWin ? '你贏了' : nameOf(res.winners[0]) + ' 贏了') : res.winners.map(nameOf).join('、') + ' 贏了';
      var rows = match.seats().map(function (s) {
        var sc = res.scores && res.scores[s.seatId] != null ? res.scores[s.seatId] : '—';
        return '<li' + (res.winners.indexOf(s.seatId) >= 0 ? ' class="is-win"' : '') + '><span class="bgp-face">' + (AI() ? AI().face(persons[s.seatId], 30) : '') + '</span><b>' + esc(s.name) + '</b><span class="bgp-score">' + esc(String(sc)) + '</span></li>';
      }).join('');
      // 每款用自己的材質收尾：五子棋＝榧木名牌、黑白棋＝黃銅計分牌、餘燼接龍＝蠟封信紙；從底部升起，上面留著終局的棋盤
      var LOOKR = { gomoku: ['is-kaya', 'Five in a row'], othello: ['is-brass', 'Final count'], emberline: ['is-letter', 'The last ember'] }, lk = LOOKR[M.id];
      resultEl.classList.toggle('is-bar', !!lk);
      resultEl.innerHTML =
        '<div class="bgp-card ' + (lk ? lk[0] : 'bg-paper') + '" role="dialog" aria-modal="false" aria-label="對局結果">' + (lk && lk[0] === 'is-letter' ? '<i class="bgp-seal" aria-hidden="true"></i>' : '') +
          '<p class="bgp-kicker">' + esc(lk ? lk[1] : 'Result') + '</p><h2 class="bg-h1">' + esc(head) + '</h2>' +
          '<p class="bgp-why">' + esc(REASON_ZH[res.reason] || res.reason || '') + '・共 ' + esc(String(match.host.counts().accepted)) + ' 步</p>' +
          '<ul class="bgp-scores">' + rows + '</ul>' +
          '<p class="bgp-verify">' + (v.ok ? '<span class="bgp-ok">' + icon('check') + '已用種子重跑驗證</span>' : '<span class="bgp-bad">' + icon('warn') + '重跑驗證沒有通過（' + esc(v.error || '') + '）</span>') + (forced ? '・不計入戰績' : mode === 'practice' ? '・練習局不計入戰績' + (undos ? '（悔棋 ' + undos + ' 次）' : '') : v.ok ? '・已記入戰績' : '') + '</p>' +
          '<div class="bgp-actions"><button class="bg-btn" type="button" data-r="replay">' + icon('replay') + '看重播</button><button class="bg-btn" type="button" data-r="board">' + icon('eye') + '看棋盤</button><button class="bg-btn is-primary" type="button" data-r="exit">離開牌桌</button></div>' +
        '</div>';
      resultEl.hidden = false;
      requestAnimationFrame(function () { resultEl.classList.add('is-in'); });
      resultEl.onclick = function (e) {
        var b = e.target.closest('[data-r]'); if (!b) return;
        if (b.dataset.r === 'exit') exit();
        if (b.dataset.r === 'board') { resultEl.classList.remove('is-in'); resultEl.hidden = true; }
        if (b.dataset.r === 'replay') openReplay();
      };
      var first = resultEl.querySelector('.is-primary'); if (first) first.focus({ preventScroll: true });
    }
    function exit() { saveNow(); B.emit('exit', { matchId: match && match.id }); }
    function openReplay() {
      if (!match || !match.isOver() || child) return;
      // 牌桌收掉、在同一個容器開重播；重播 session 由這個 session 負責：外層 dispose／park／unpark 都轉過去
      var log = match.host.log(), c = container;
      disposeSelf();
      child = BGPlay.replay(c, { log: log, title: opts.title });
      child.on('exit', function () { B.emit('exit', {}); });
      PARK_EV.forEach(function (x) { x[0].addEventListener(x[1], x[2]); });   // 外殼停放照樣轉給重播
    }

    // ── 停放 ──
    function park() { if (child) { child.park(); return; } if (parked || disposed) return; parked = true; cancelBots(); if (ctl && ctl.park) ctl.park(); }
    function unpark() { if (child) { child.unpark(); return; } if (!parked || disposed) return; parked = false; if (ctl && ctl.unpark) ctl.unpark(); if (match) { render(); renderDock(); pump(); } }
    // 外殼：window 上的 wos:park／wos:unpark、document 上的 wos:hidden／wos:shown（bridge.js 收到前者會再發後者）——兩種都接，parked 旗標讓重複的只做一次
    var onPark = function () { park(); }, onUnpark = function () { unpark(); };
    var PARK_EV = [[root, 'wos:park', onPark], [root, 'wos:unpark', onUnpark], [doc, 'wos:hidden', onPark], [doc, 'wos:shown', onUnpark], [doc, 'wos:park', onPark], [doc, 'wos:unpark', onUnpark]];
    PARK_EV.forEach(function (x) { x[0].addEventListener(x[1], x[2]); });
    function dispose() {
      if (child) { var ch = child; child = null; try { ch.dispose(); } catch (e) { /* 略過 */ } }
      disposeSelf();
      PARK_EV.forEach(function (x) { x[0].removeEventListener(x[1], x[2]); });
    }
    function disposeSelf() {
      if (disposed) return; disposed = true;
      cancelBots(); clearTimeout(saveTimer);
      Object.keys(bubbleTimers).forEach(function (k) { clearTimeout(bubbleTimers[k]); });
      PARK_EV.forEach(function (x) { x[0].removeEventListener(x[1], x[2]); });
      if (unsub) unsub();
      if (ctl && ctl.dispose) try { ctl.dispose(); } catch (e) { /* 略過 */ }
      el.remove();
    }
    Object.assign(session, {
      pause: pause, resume: resume, save: saveNow, park: park, unpark: unpark, dispose: dispose, ready: ready,
      speed: setSpeed, takeover: takeover,
      /** 測試用：主持端的唯讀資訊（不給畫面） */
      _debug: function () { return { matchId: match && match.id, over: match && match.isOver(), stateVersion: match && match.stateVersion(), controller: humanCtl(), seats: match && match.seats(), personas: Object.keys(profiles).reduce(function (o, k) { var A = AI(); o[k] = A && profiles[k] ? A.persona(profiles[k]).zh : null; return o; }, {}) }; }
    });
    // 不讓除錯程式碼直接摸到 match（隱藏資訊）：只在測試頁明確打開時才給
    if (opts._exposeMatch) { session._match = function () { return match; }; session._ctl = function () { return ctl; }; }
    return session;
  }

  // ═══════════════════ 重播 ═══════════════════
  function replay(container, opts) {
    opts = opts || {};
    var B = bus(), session = { on: B.on };
    var el = buildShell(container, { replay: true }), $ = function (s) { return el.querySelector(s); };
    var stageEl = $('.bgp-stage'), statusEl = $('.bgp-status'), seatsEl = $('.bgp-seats'), dockEl = $('.bgp-dock');
    var log = null, entry = null, adapter = null, match = null, ctl = null, idx = 0, playing = true, timer = 0, disposed = false, speed = prefGet('play.speed', 1), view2d = !!prefGet('play.view2d', false), unsub = null, castList = [];
    var get = opts.log ? Promise.resolve({ log: opts.log }) : (S() ? S().matches.load(opts.matchId) : Promise.resolve(null));
    Promise.all([get, AI() && AI().cast ? AI().cast().catch(function () { return []; }) : []]).then(function (r) {
      var saved = r[0]; castList = r[1] || [];
      if (disposed) return;
      if (!saved || !(saved.log || saved.snapshot)) throw new Error('找不到這局的紀錄');
      log = saved.log || null;
      if (!log && saved.snapshot) throw new Error('這局還沒結束，請從房間繼續玩');
      entry = BG.games.get(log.gameId);
      if (!entry) throw new Error('這款遊戲還沒載入：' + log.gameId);
      adapter = entry.adapter(log.cfg.options || {});
      $('.bgp-name').textContent = entry.manifest.name + '・重播';
      build(0);
    }).catch(function (e) { stageEl.innerHTML = UI() ? UI().state({ kind: 'error', title: '沒辦法重播', text: e.message }) : esc(e.message); });

    var acts = function () { return log.entries.filter(function (e) { return e.k === 'A' || e.k === 'E'; }); };
    var buildGen = 0;
    function build(upto) {
      var gen = ++buildGen;
      if (ctl && ctl.dispose) ctl.dispose(); ctl = null;
      if (unsub) unsub();
      stageEl.innerHTML = '';
      match = E.create(adapter, log.cfg);
      idx = 0;
      var list = log.entries;
      // 先無動畫地跑到 upto
      while (idx < list.length && countA(idx) < upto) step(true);
      seatsEl.innerHTML = ''; seatsEl.dataset.n = String(match.seats().length);
      match.seats().forEach(function (s) { seatsEl.appendChild(seatPlate(s, personFor({ seatId: s.seatId, name: s.name, controller: s.controller, characterId: s.characterId }, castList), entry.manifest.id)); });
      unsub = match.host.subscribe(function () { later(renderAll); });
      var port = match.port(null);
      Promise.resolve(entry.mountTable(stageEl, port, {
        seats: match.seats().map(function (s) { return { seatId: s.seatId, name: s.name, controller: s.controller, person: null }; }),
        humanSeat: null, mode: 'watch', game: entry.manifest.id, host: { pause: function () {}, resume: function () {}, resign: function () {}, save: function () {}, speed: function () {}, canUndo: false },
        say: function () {}, quality: root.W3D ? root.W3D.quality : null, reduced: reduced(), toast: function (t) { if (UI()) UI().toast(el, t); }, onExit: function () { B.emit('exit', {}); },
        status: function () {}, insets: { top: $('.bgp-top').offsetHeight + seatsEl.offsetHeight || 118, bottom: $('.bgp-bottom').offsetHeight || 120 }, view2d: view2d, replay: true
      })).then(function (c) {
        if (disposed || gen !== buildGen) { if (c && c.dispose) try { c.dispose(); } catch (e) { /* 略過 */ } return; }
        ctl = c || {}; renderAll(); schedule();
      });
    }
    function countA(upto) { var n = 0; for (var i = 0; i < upto; i++) if (log.entries[i].k === 'A') n++; return n; }
    function step(silent) {
      var e = log.entries[idx++]; if (!e) return false;
      if (e.k === 'A') match.execute(e.seat, e.env);
      else if (e.k === 'C') match.setController(e.seat, e.controller, e.by);
      else if (e.k === 'P') { /* 暫停不重演 */ }
      else if (e.k === 'E') match.host.end(e.reason);
      void silent; return true;
    }
    function schedule() {
      clearTimeout(timer);
      if (!playing || disposed || idx >= log.entries.length) { renderAll(); return; }
      timer = later(function () { step(); schedule(); }, (entry.manifest.category === 'abstract' ? 900 : 1100) / speed);
    }
    function renderAll() {
      if (!match) return;
      var obs = match.host.observe(), total = acts().length, done = countA(idx);
      statusEl.textContent = '重播 ' + done + ' / ' + log.entries.filter(function (e) { return e.k === 'A'; }).length + ' 步' + (obs.over ? '・終局' : '');
      $('.bgp-sub').textContent = (playing ? '播放中' : '已暫停') + '・×' + speed;
      match.seats().forEach(function (s) {
        var li = seatsEl.querySelector('[data-seat="' + s.seatId + '"]'); if (!li) return;
        var pub = obs.public || {};
        li.classList.toggle('is-turn', obs.current.indexOf(s.seatId) >= 0);
        li.querySelector('.bgp-meta').textContent = META[entry.manifest.id] ? META[entry.manifest.id](pub, s.seatId) : '';
        li.querySelector('.bgp-stone').dataset.c = STONE[entry.manifest.id] ? STONE[entry.manifest.id](pub, s.seatId) : '';
      });
      dockEl.innerHTML =
        '<button class="bgp-btn" type="button" data-a="restart">' + icon('replay') + '<span>從頭</span></button>' +
        (playing ? '<button class="bgp-btn" type="button" data-a="stop">' + icon('pause') + '<span>暫停</span></button>' : '<button class="bgp-btn" type="button" data-a="play">' + icon('play') + '<span>播放</span></button>') +
        '<button class="bgp-btn" type="button" data-a="step"' + (idx >= log.entries.length ? ' disabled' : '') + '>' + icon('chevron') + '<span>下一步</span></button>' +
        '<button class="bgp-btn" type="button" data-a="speed">' + icon('clock') + '<span>×' + speed + '</span></button>' +
        '<button class="bgp-btn" type="button" data-a="view2d" aria-pressed="' + view2d + '">' + icon('board') + '<span>' + (view2d ? '3D' : '2D') + '</span></button>';
      void total;
    }
    dockEl.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b || !log) return;
      var a = b.dataset.a;
      if (a === 'restart') { playing = false; clearTimeout(timer); build(0); }
      if (a === 'stop') { playing = false; clearTimeout(timer); renderAll(); }
      if (a === 'play') { playing = true; if (idx >= log.entries.length) build(0); else schedule(); renderAll(); }
      if (a === 'step') { playing = false; clearTimeout(timer); step(); renderAll(); }
      if (a === 'speed') { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; prefSet('play.speed', speed); renderAll(); }
      if (a === 'view2d') { view2d = !view2d; prefSet('play.view2d', view2d); if (ctl && ctl.view2d) ctl.view2d(view2d); renderAll(); }
    });
    $('.bgp-exit').addEventListener('click', function () { B.emit('exit', {}); });
    $('.bgp-more').hidden = true;
    function dispose() { if (disposed) return; disposed = true; clearTimeout(timer); if (unsub) unsub(); if (ctl && ctl.dispose) ctl.dispose(); el.remove(); }
    Object.assign(session, { dispose: dispose, park: function () { playing = false; clearTimeout(timer); if (ctl && ctl.park) ctl.park(); }, unpark: function () { if (ctl && ctl.unpark) ctl.unpark(); renderAll(); }, pause: function () { playing = false; clearTimeout(timer); }, resume: function () { playing = true; schedule(); } });
    return session;
  }

  var BGPlay = { version: '1.1.0', start: start, replay: replay, CODE_ZH: CODE_ZH, REASON_ZH: REASON_ZH, DIFF_ZH: DIFF_ZH, SALT: SALT };
  root.BGPlay = BGPlay;
})(window);

/* 餘溫・桌遊俱樂部 BOARD GAME CLUB — 對局核心（os/bg-engine.js）
 * 一般 <script> 載入後是 window.BGEngine；Node 可以直接 require（tools/boardgame-test/engine.test.js）。不碰 DOM、不用 Math.random、不用 Date.now。
 *
 * 這個檔案是「唯一能改對局狀態的人」。一款遊戲寫一個轉接器（adapter，純規則、同步、不碰 DOM），交給這裡建立對局：
 *   const match = BGEngine.create(adapter, cfg)          // 新對局
 *   const match = BGEngine.restore(adapter, snapshot)    // 從快照接著玩
 *   const match = BGEngine.replay(adapter, log, { upto }) // 用「種子＋依序的行動」重跑一遍
 *
 * 轉接器（完整契約見 ARCH.md b 節）：
 *   manifest                        { id, name, category, minSeats, maxSeats, rulesVersion, actionTypes[]… }
 *   setup(cfg, rng, emit) → state    cfg＝{ seats:[{ seatId, name, controller… }], options, seed }；state 必須是純 JSON
 *   current(state) → seatId｜seatId[]｜null      現在輪到誰（可以同時好幾位）
 *   phase(state) → string（可省略）
 *   legal(state, seatId) → [{ legalActionId, type, payload, label, input?, isDefault?, target?, group? }]   純函式，不可改 state
 *   apply(state, action, ctx) → events[]｜undefined   action＝{ seatId, legalActionId, type, payload }；ctx＝{ rng, emit, charge, seats, options }
 *                                    直接改 state 就好：核心給的是草稿副本，丟例外或預算用完整份丟掉，什麼都不會留下
 *   view(state, viewer) → { public, private? }   viewer＝seatId｜'spectator'｜'god'；隱藏資訊在這裡過濾
 *   isOver(state) → bool            result(state) → { winners:[seatId], scores:{ seatId:n }, reason }
 *   secrets(state, viewer) → string[]（可省略，給 audit.leaks 用）   migrate(snapshot) → snapshot｜null（可省略）
 *
 * 對局（match）——只有「主持端」（執行器、存檔、測試室、重播）可以拿：
 *   match.observe(viewer) / legal(seatId) / execute(seatId, envelope) / eventsFor(viewer, afterSeq) / subscribe(viewer, fn)
 *   match.port(seatId｜null)        給畫面與機器人的「席位把手」：只看得到那個席位的投影，租約在建立當下就固定
 *   match.setController(seatId, controller, by)   接管／交還託管 → 新租約，舊租約的行動一律 UNAUTHORIZED
 *   match.isOver() / result()
 *   match.rng.bot(seatId) / match.rng.fx(tag)     機器人亂數流、外觀亂數流（都不會動到引擎亂數流）
 *   match.host.{ lease, snapshot, log, hash, observe, events, subscribe, pause, resume, end, counts }
 *
 * execute 是同步的，檢查順序固定（測試依賴這個順序）：
 *   1 信封形狀 INVALID_PAYLOAD → 2 租約 UNAUTHORIZED → 3 冪等（同 id 同內容回原結果；同 id 不同內容 INVALID_PAYLOAD）
 *   → 4 已結束 MATCH_ENDED → 5 暫停中 WRONG_TURN(PAUSED) → 6 版本 STALE_STATE → 7 輪次 WRONG_TURN
 *   → 8 type 白名單 INVALID_PAYLOAD → 9 合法行動 ILLEGAL_ACTION → 10 payload INVALID_PAYLOAD → 11 行動上限 BUDGET_EXCEEDED
 *   → 12 在草稿上 apply（預算用完 BUDGET_EXCEEDED、轉接器出錯 ILLEGAL_ACTION(ADAPTER_ERROR)，草稿丟掉）→ 13 提交
 * 被拒絕的行動不改任何東西：狀態、亂數、stateVersion、eventSeq、事件、紀錄都不動。
 */
(function (root) {
  'use strict';

  var VERSION = '1.0.0';
  var SDK = 1;   // 快照／紀錄格式與檢查順序的版本；不相容的改動才加一
  var CODES = ['ILLEGAL_ACTION', 'STALE_STATE', 'WRONG_TURN', 'UNAUTHORIZED', 'MATCH_ENDED', 'INVALID_PAYLOAD', 'BUDGET_EXCEEDED'];
  var CONTROLLERS = ['human', 'bot', 'llm', 'none'];
  var EV = {
    START: 'MATCH_STARTED', ACCEPT: 'ACTION_ACCEPTED', TURN: 'TURN_STARTED', END: 'MATCH_COMPLETED',
    CONTROL: 'SEAT_CONTROL_CHANGED', PAUSE: 'MATCH_PAUSED', RESUME: 'MATCH_RESUMED'
  };
  var LIMITS = { maxActions: 5000, maxSteps: 10000, maxEvents: 2000, maxSeats: 16, idLen: 96 };
  var CATEGORIES = ['card', 'deduction', 'party', 'bluff', 'abstract', 'mystery', 'rpg', 'economy', 'workshop'];
  var SPECTATOR = 'spectator', GOD = 'god';

  // ───────── 雜湊、標準 JSON、複製 ─────────
  function fnv(s, h) { h >>>= 0; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function hashStr(s) { return fnv(String(s), 2166136261); }
  function hex8(n) { return ('00000000' + (n >>> 0).toString(16)).slice(-8); }
  /** 鍵排序過的 JSON：同樣的內容一定得到同一個字串（雜湊用） */
  function canon(v) {
    if (v === null || v === undefined) return 'null';
    if (typeof v !== 'object') return JSON.stringify(typeof v === 'number' && !isFinite(v) ? null : v) || 'null';
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; }).map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
  }
  function hashOf(v) { var s = canon(v); return hex8(fnv(s, 2166136261)) + hex8(fnv(s, 0x9747b28c)); }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function isId(s) { return typeof s === 'string' && s.length > 0 && s.length <= LIMITS.idLen; }
  function seedOf(seed) { return typeof seed === 'number' && isFinite(seed) ? (Math.floor(seed) >>> 0) : hashStr(seed == null ? 'warmth' : seed); }

  // ───────── 亂數（mulberry32；整個狀態就是一個 uint32，所以可以存進快照） ─────────
  /** rng() → [0,1)；另有 int／range／pick／shuffle／chance／weighted／roll／state。onDraw 每抽一次回報新的內部狀態。 */
  function makeRng(a, onDraw) {
    a = a >>> 0;
    function next() {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      if (onDraw) onDraw(a);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    next.next = next;
    next.state = function () { return a; };
    /** 0 … n-1 的整數 */
    next.int = function (n) { n = Math.floor(n); return n > 0 ? Math.floor(next() * n) : 0; };
    /** lo … hi（含兩端）的整數 */
    next.range = function (lo, hi) { lo = Math.floor(lo); hi = Math.floor(hi); return hi <= lo ? lo : lo + next.int(hi - lo + 1); };
    next.pick = function (arr) { return arr && arr.length ? arr[next.int(arr.length)] : undefined; };
    /** 原地洗牌，回傳同一個陣列 */
    next.shuffle = function (arr) { for (var i = arr.length - 1; i > 0; i--) { var j = next.int(i + 1), t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; };
    /** 千分之 permille 的機率 */
    next.chance = function (permille) { return next.int(1000) < permille; };
    /** 整數權重抽一個，回傳索引（全部是 0 或空的回傳 -1）；只抽一次亂數 */
    next.weighted = function (weights) {
      var tot = 0, i;
      for (i = 0; i < weights.length; i++) tot += Math.max(0, Math.floor(weights[i]) || 0);
      if (tot <= 0) return -1;
      var r = next.int(tot);
      for (i = 0; i < weights.length; i++) { r -= Math.max(0, Math.floor(weights[i]) || 0); if (r < 0) return i; }
      return weights.length - 1;
    };
    /** 擲一顆骰子：1 … sides；給 weights（每一面的整數權重）就是非均等骰 */
    next.roll = function (sides, weights) { return weights && weights.length ? next.weighted(weights) + 1 : next.int(sides) + 1; };
    return next;
  }
  /** 引擎亂數流：主流＋具名子流（rng.stream('dice')）。R＝{ main, streams }，抽的時候直接寫回 R。 */
  function engineRng(R, seedN) {
    var main = makeRng(R.main, function (a) { R.main = a; }), subs = {};
    main.stream = function (name) {
      name = String(name);
      if (!subs[name]) {
        if (typeof R.streams[name] !== 'number') R.streams[name] = hashStr(seedN + '|stream|' + name);
        subs[name] = makeRng(R.streams[name], function (a) { R.streams[name] = a; });
      }
      return subs[name];
    };
    return main;
  }

  // ───────── 錯誤 ─────────
  /** 轉接器在 apply 裡丟這個＝預算用完：整個行動回滾，回 BUDGET_EXCEEDED（detail＝reason） */
  function BudgetError(reason) { this.name = 'BudgetError'; this.message = reason || 'BUDGET'; this.reason = reason || 'BUDGET'; }
  BudgetError.prototype = Object.create(Error.prototype);
  function fail(code, msg) { var e = new Error(msg ? code + ': ' + msg : code); e.code = code; return e; }

  // ───────── manifest ─────────
  /** 檢查並補齊 manifest；不合格就丟錯（code＝'MANIFEST'）。回傳一份新的物件。 */
  function manifest(m) {
    if (!isObj(m)) throw fail('MANIFEST', '沒有 manifest');
    var id = m.id || m.gameId;
    if (!isId(id) || !/^[a-z0-9][a-z0-9_.-]*$/i.test(id)) throw fail('MANIFEST', 'id 必須是英數字、底線、點或連字號');
    if (typeof m.name !== 'string' || !m.name) throw fail('MANIFEST', id + ' 沒有 name');
    var min = m.minSeats, max = m.maxSeats;
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min || max > LIMITS.maxSeats) throw fail('MANIFEST', id + ' 的 minSeats／maxSeats 不對（1…' + LIMITS.maxSeats + '）');
    if (typeof m.rulesVersion !== 'string' || !m.rulesVersion) throw fail('MANIFEST', id + ' 沒有 rulesVersion');
    if (!Array.isArray(m.actionTypes) || !m.actionTypes.length || m.actionTypes.some(function (t) { return typeof t !== 'string' || !t; })) throw fail('MANIFEST', id + ' 的 actionTypes 必須是非空的字串陣列');
    var out = clone(m);
    out.id = id;
    out.category = CATEGORIES.indexOf(m.category) >= 0 ? m.category : 'workshop';
    out.gameVersion = typeof m.gameVersion === 'string' && m.gameVersion ? m.gameVersion : '1.0.0';
    out.sdkVersion = SDK;
    out.mode = m.mode || 'TURN_BASED';
    out.estMinutes = Array.isArray(m.estMinutes) ? m.estMinutes.slice(0, 2) : (typeof m.estMinutes === 'number' ? [m.estMinutes, m.estMinutes] : null);
    out.difficulty = Math.max(1, Math.min(5, Math.round(m.difficulty) || 1));
    out.publicInfo = Array.isArray(m.publicInfo) ? m.publicInfo.map(String) : [];
    out.privateInfo = Array.isArray(m.privateInfo) ? m.privateInfo.map(String) : [];
    out.voice = !!m.voice;
    out.ai = !!m.ai;
    out.aiLevel = /^L[0-4]$/.test(m.aiLevel) ? m.aiLevel : (m.ai ? 'L2' : 'L0');
    out.dice = m.dice === 'uniform' || m.dice === 'weighted' ? m.dice : 'none';
    out.secretTurns = !!m.secretTurns;
    out.maxActions = Number.isInteger(m.maxActions) && m.maxActions > 0 ? m.maxActions : LIMITS.maxActions;
    return out;
  }
  function checkAdapter(a) {
    if (!a) throw fail('ADAPTER', '沒有轉接器');
    ['setup', 'legal', 'apply', 'view', 'isOver', 'result', 'current'].forEach(function (k) { if (typeof a[k] !== 'function') throw fail('ADAPTER', '轉接器少了 ' + k + '()'); });
  }
  /** 產生預設席位：seats(3) → s1…s3；base 可以帶每席的名字、控制者、擁有者 */
  function seats(n, base) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var b = (Array.isArray(base) ? base[i] : base) || {};
      out.push(Object.assign({ seatId: 's' + (i + 1), name: (i + 1) + ' 號', controller: 'bot', ownerId: null }, b));
    }
    return out;
  }

  // ───────── 建立對局 ─────────
  function build(adapter, cfg, snap) {
    checkAdapter(adapter);
    var M = manifest(adapter.manifest);
    var S;                // 權威狀態（只活在這個閉包裡）
    var pend = [];        // 這次提交要寫入的事件
    var subs = [];        // 訂閱者
    var busy = false;     // 正在 apply（擋住重入）
    var draftRng = null;  // 這次 dispatch 用的亂數工作副本

    function seatIds() { return S.cfg.seats.map(function (s) { return s.seatId; }); }
    function hasSeat(id) { return Object.prototype.hasOwnProperty.call(S.leases, id); }
    function publicSeats() { return S.cfg.seats.map(function (s) { var o = clone(s); delete o.ownerId; o.controller = S.leases[s.seatId].controller; return o; }); }

    // ── 事件 ──
    function normVis(vis) {
      if (vis === undefined || vis === null || vis === 'public') return 'public';
      if (vis === GOD) return GOD;
      var arr = Array.isArray(vis) ? vis : [vis], out = [];
      for (var i = 0; i < arr.length; i++) {
        var v = arr[i];
        if (typeof v !== 'string' || v.indexOf('seat:') !== 0 || !hasSeat(v.slice(5))) throw fail('ADAPTER_ERROR', '事件可見性不對：' + JSON.stringify(v));
        if (out.indexOf(v) < 0) out.push(v);
      }
      if (!out.length) throw fail('ADAPTER_ERROR', '事件可見性是空的');
      return out.length === 1 ? out[0] : out;
    }
    function emit(type, payload, vis) {
      if (typeof type !== 'string' || !type || type.length > 64) throw fail('ADAPTER_ERROR', '事件 type 不對');
      if (pend.length >= LIMITS.maxEvents) throw new BudgetError('EVENT_CAP');
      pend.push({ type: type, vis: normVis(vis), payload: payload === undefined ? {} : payload });
    }
    function sees(e, viewer) {
      if (e.vis === 'public') return true;
      if (viewer === GOD) return true;
      if (e.vis === GOD) return false;
      var tag = 'seat:' + viewer;
      return Array.isArray(e.vis) ? e.vis.indexOf(tag) >= 0 : e.vis === tag;
    }
    function project(list, viewer) { return clone(list.filter(function (e) { return sees(e, viewer); })); }
    function viewerOf(v) { return typeof v === 'string' && hasSeat(v) ? v : SPECTATOR; }

    function commit(cause) {
      S.stateVersion++;
      var out = pend.splice(0).map(function (e) { return { seq: ++S.eventSeq, v: S.stateVersion, type: e.type, vis: e.vis, payload: clone(e.payload) }; });
      for (var i = 0; i < out.length; i++) S.events.push(out[i]);
      notify(out, cause);
      return out;
    }
    function notify(out, cause) {
      if (!subs.length) return;
      var info = { stateVersion: S.stateVersion, eventSeq: S.eventSeq, cause: cause, over: over() };
      subs.slice().forEach(function (s) {
        var list = project(out, s.viewer);
        try { s.fn(list, clone(info)); } catch (e) { /* 訂閱者自己的錯不影響對局 */ }
      });
    }

    // ── 讀狀態 ──
    function over() { return !!S.forced || !!adapter.isOver(S.state); }
    function currentOf(state) {
      var c = adapter.current(state);
      if (c == null) return [];
      return (Array.isArray(c) ? c : [c]).filter(function (id, i, a) { return typeof id === 'string' && hasSeat(id) && a.indexOf(id) === i; });
    }
    function phaseOf(state) { return typeof adapter.phase === 'function' ? String(adapter.phase(state) || '') : ''; }
    function publicResult() {
      if (S.forced) return { winners: [], scores: {}, reason: S.forced.reason, forced: true };
      var r = adapter.result(S.state) || {};
      return { winners: Array.isArray(r.winners) ? r.winners.filter(hasSeat) : [], scores: isObj(r.scores) ? clone(r.scores) : {}, reason: String(r.reason || '') };
    }
    function moveList() {
      var out = [];
      S.log.forEach(function (e) {
        if (e.k === 'A') out.push({ s: e.seat, l: e.env.legalActionId, p: e.p === undefined ? null : e.p });
        else if (e.k === 'E') out.push({ e: e.reason });
      });
      return out;
    }
    /** 結果。resultHash 只涵蓋：遊戲與規則版本＋種子＋選項＋席位＋依序的行動＋結果（不含 actionId、租約、暫停與接管）。 */
    function result() {
      if (!over()) return { over: false, winners: [], scores: {}, reason: '' };
      var r = publicResult();
      r.over = true;
      r.seed = S.cfg.seed;
      r.resultHash = hashOf({ g: M.id, r: M.rulesVersion, sdk: SDK, seed: S.cfg.seed, options: S.cfg.options || null, seats: seatIds(), moves: moveList(), result: { winners: r.winners, scores: r.scores, reason: r.reason } });
      return r;
    }
    function observe(viewer) {
      var vw = viewer === GOD ? GOD : viewerOf(viewer);
      var v = adapter.view(S.state, vw) || {};
      var isOver = over(), cur = isOver || S.paused ? [] : currentOf(S.state);
      if (M.secretTurns && vw !== GOD) cur = cur.filter(function (id) { return id === vw; });
      var o = {
        matchId: S.cfg.matchId, gameId: M.id, rulesVersion: M.rulesVersion, viewer: vw,
        stateVersion: S.stateVersion, eventSeq: S.eventSeq, phase: phaseOf(S.state), current: cur,
        paused: !!S.paused, over: isOver, seats: publicSeats(), public: v.public === undefined ? {} : v.public
      };
      if (v.private !== undefined && vw !== SPECTATOR) o.private = v.private;
      if (isOver) { o.result = publicResult(); }
      return clone(o);
    }
    function legalRaw(state, seatId) {
      var list = adapter.legal(state, seatId);
      return Array.isArray(list) ? list : [];
    }
    function legal(seatId) {
      var actions = [];
      if (hasSeat(seatId) && !over() && !S.paused && currentOf(S.state).indexOf(seatId) >= 0) actions = clone(legalRaw(S.state, seatId));
      return { stateVersion: S.stateVersion, actions: actions };
    }

    // ── 唯一的寫入口 ──
    function reject(env, code, detail) {
      S.rejected++;
      var r = { accepted: false, actionId: env && typeof env.actionId === 'string' ? env.actionId : null, code: code, stateVersion: S.stateVersion, eventSeq: S.eventSeq, events: [] };
      if (detail) r.detail = detail;
      return r;
    }
    function checkInput(la, env) {
      // 回傳 { ok, payload }；payload＝真正交給 apply 的內容
      var base = la.payload === undefined ? {} : la.payload, given = env.payload, inp = la.input;
      if (!inp) {
        if (given !== undefined && given !== null && canon(given) !== canon(base)) return { ok: false };
        return { ok: true, payload: clone(base) };
      }
      if (!isObj(given)) return { ok: false };
      var out = isObj(base) ? clone(base) : {};
      if (inp.kind === 'int') {
        var v = given.value, step = Number.isInteger(inp.step) && inp.step > 0 ? inp.step : 1;
        if (!Number.isInteger(v) || v < inp.min || v > inp.max || (v - inp.min) % step !== 0) return { ok: false };
        if (Object.keys(given).some(function (k) { return k !== 'value'; })) return { ok: false };
        out.value = v; return { ok: true, payload: out };
      }
      if (inp.kind === 'pick') {
        var p = given.picked, from = Array.isArray(inp.from) ? inp.from : [];
        var min = Number.isInteger(inp.min) ? inp.min : 1, max = Number.isInteger(inp.max) ? inp.max : min;
        if (!Array.isArray(p) || p.length < min || p.length > max) return { ok: false };
        for (var i = 0; i < p.length; i++) if (typeof p[i] !== 'string' || from.indexOf(p[i]) < 0 || p.indexOf(p[i]) !== i) return { ok: false };
        if (Object.keys(given).some(function (k) { return k !== 'picked'; })) return { ok: false };
        out.picked = p.slice(); return { ok: true, payload: out };
      }
      return { ok: false };
    }
    function storedResult(seatId, rec, actionId) {
      var evts = S.events.filter(function (e) { return e.v === rec.v; });
      return { accepted: true, actionId: actionId, stateVersion: rec.v, eventSeq: rec.q, events: project(evts, seatId) };
    }

    function execute(seatId, env) {
      if (busy) throw fail('REENTRANT', 'apply 進行中不可以再呼叫 execute');
      // 1 信封形狀
      if (!isObj(env) || !isId(env.actionId) || !isId(env.legalActionId) || !Number.isInteger(env.expectedStateVersion) || typeof env.leaseId !== 'string' ||
          (env.type !== undefined && typeof env.type !== 'string')) return reject(env, 'INVALID_PAYLOAD', 'ENVELOPE');
      // 2 租約
      var L = hasSeat(seatId) ? S.leases[seatId] : null;
      if (!L || L.controller === 'none' || L.id !== env.leaseId) return reject(env, 'UNAUTHORIZED');
      // 3 冪等（鍵＝席位＋actionId）
      var key = seatId + '|' + env.actionId, h = hashOf({ l: env.legalActionId, t: env.type || null, p: env.payload === undefined ? null : env.payload });
      var prev = S.actions[key];
      if (prev) return prev.h === h ? storedResult(seatId, prev, env.actionId) : reject(env, 'INVALID_PAYLOAD', 'ACTION_ID_REUSED');
      // 4 已結束、5 暫停、6 版本、7 輪次
      if (over()) return reject(env, 'MATCH_ENDED');
      if (S.paused) return reject(env, 'WRONG_TURN', 'PAUSED');
      if (env.expectedStateVersion !== S.stateVersion) return reject(env, 'STALE_STATE');
      if (currentOf(S.state).indexOf(seatId) < 0) return reject(env, 'WRONG_TURN');
      // 8 type 白名單
      if (env.type !== undefined && M.actionTypes.indexOf(env.type) < 0) return reject(env, 'INVALID_PAYLOAD', 'TYPE');
      // 9 合法行動（在草稿上查，轉接器就算不小心改到 state 也不會污染正式狀態）
      var draft = clone(S.state), la = null, list;
      try { list = legalRaw(draft, seatId); } catch (e0) { return reject(env, 'ILLEGAL_ACTION', 'ADAPTER_ERROR: ' + String(e0 && e0.message || e0).slice(0, 160)); }
      for (var i = 0; i < list.length; i++) if (list[i] && list[i].legalActionId === env.legalActionId) { la = list[i]; break; }
      if (!la) return reject(env, 'ILLEGAL_ACTION');
      // 10 payload
      if (M.actionTypes.indexOf(la.type) < 0) return reject(env, 'ILLEGAL_ACTION', 'ADAPTER_ERROR: 合法行動的 type 不在 manifest.actionTypes');
      if (env.type !== undefined && env.type !== la.type) return reject(env, 'INVALID_PAYLOAD', 'TYPE');
      var inp = checkInput(la, env);
      if (!inp.ok) return reject(env, 'INVALID_PAYLOAD', 'PAYLOAD');
      // 11 行動上限
      var B = S.cfg.budget || {}, cap = Number.isInteger(B.maxActions) ? B.maxActions : M.maxActions;
      if (S.accepted >= cap) return reject(env, 'BUDGET_EXCEEDED', 'MAX_ACTIONS');
      // 12 在草稿上執行
      var R = { main: S.rng.main, streams: clone(S.rng.streams) }, steps = 0, maxSteps = Number.isInteger(B.maxSteps) ? B.maxSteps : LIMITS.maxSteps;
      var rng = engineRng(R, S.seedN), isOver, cur, res = null, phase;
      var ctx = {
        rng: rng, emit: emit, seatId: seatId, seats: publicSeats(), options: clone(S.cfg.options || {}), stateVersion: S.stateVersion,
        /** 規則解譯器每跑一個節點呼叫一次；超過每次行動的步數上限就整個回滾 */
        charge: function (n) { steps += (n === undefined ? 1 : Math.max(0, n)); if (steps > maxSteps) throw new BudgetError('STEP_CAP'); return steps; },
        steps: function () { return steps; }
      };
      pend.length = 0;
      busy = true;
      try {
        emit(EV.ACCEPT, { seatId: seatId, actionId: env.actionId }, M.secretTurns ? 'seat:' + seatId : 'public');
        var ret = adapter.apply(draft, { seatId: seatId, legalActionId: la.legalActionId, type: la.type, payload: inp.payload }, ctx);
        if (Array.isArray(ret)) ret.forEach(function (e) { if (e && e.type) emit(e.type, e.payload, e.vis); });
        isOver = !!adapter.isOver(draft);
        if (isOver) { res = adapter.result(draft) || {}; }
        else {
          cur = currentOf(draft); phase = phaseOf(draft);
          if (!cur.length) throw fail('ADAPTER_ERROR', '行動之後沒有人可以行動，對局也沒有結束');
        }
        JSON.stringify(draft);   // 循環參照之類的壞狀態在這裡就會丟錯
      } catch (e1) {
        busy = false; pend.length = 0;
        if (e1 instanceof BudgetError) return reject(env, 'BUDGET_EXCEEDED', e1.reason);
        return reject(env, 'ILLEGAL_ACTION', 'ADAPTER_ERROR: ' + String(e1 && e1.message || e1).slice(0, 160));
      }
      busy = false;
      // 13 提交
      S.state = draft; S.rng.main = R.main; S.rng.streams = R.streams; S.accepted++;
      if (isOver) emit(EV.END, { winners: Array.isArray(res.winners) ? res.winners.filter(hasSeat) : [], scores: isObj(res.scores) ? res.scores : {}, reason: String(res.reason || '') });
      else if (M.secretTurns) { emit(EV.TURN, { phase: phase }); cur.forEach(function (id) { emit(EV.TURN, { phase: phase, seats: [id] }, 'seat:' + id); }); }
      else emit(EV.TURN, { seats: cur, phase: phase });
      S.log.push({ k: 'A', seat: seatId, env: clone(env), p: inp.payload });
      var rec = { h: h, v: S.stateVersion + 1, q: 0 };
      S.actions[key] = rec;
      // 先把紀錄寫好再提交：commit 會同步通知訂閱者，訂閱者在回呼裡重送同一個信封時必須已經查得到
      rec.q = S.eventSeq + pend.length;
      var out = commit(isOver ? 'end' : 'action');
      return { accepted: true, actionId: env.actionId, stateVersion: S.stateVersion, eventSeq: S.eventSeq, events: project(out, seatId) };
    }

    // ── 控制權、暫停、強制結束 ──
    function newLease(seatId) { return 'L' + (++S.leaseN) + ':' + seatId; }
    /** 接管／交還託管。只有這個席位的擁有者（cfg.seats[i].ownerId）可以；成功就換新租約、版本加一。 */
    function setController(seatId, controller, by) {
      if (busy) throw fail('REENTRANT');
      if (!hasSeat(seatId)) return { ok: false, code: 'UNAUTHORIZED' };
      if (CONTROLLERS.indexOf(controller) < 0) return { ok: false, code: 'INVALID_PAYLOAD' };
      var L = S.leases[seatId];
      if (L.ownerId == null || L.ownerId !== by) return { ok: false, code: 'UNAUTHORIZED' };
      L.controller = controller; L.id = newLease(seatId);
      pend.length = 0;
      emit(EV.CONTROL, { seatId: seatId, controller: controller });
      S.log.push({ k: 'C', seat: seatId, controller: controller, by: by });
      commit('control');
      return { ok: true, leaseId: L.id, stateVersion: S.stateVersion };
    }
    function setPaused(on) {
      if (busy) throw fail('REENTRANT');
      on = !!on;
      if (!!S.paused === on || over()) return { ok: false, stateVersion: S.stateVersion };
      S.paused = on;
      pend.length = 0;
      emit(on ? EV.PAUSE : EV.RESUME, {});
      if (!on) { var cur = currentOf(S.state); if (M.secretTurns) emit(EV.TURN, { phase: phaseOf(S.state) }); else emit(EV.TURN, { seats: cur, phase: phaseOf(S.state) }); }
      S.log.push({ k: 'P', on: on });
      commit(on ? 'pause' : 'resume');
      return { ok: true, stateVersion: S.stateVersion };
    }
    /** 強制結束（放棄、行動上限、卡死）：沒有贏家，reason 照給的寫。已經結束就不動。 */
    function forceEnd(reason) {
      if (busy) throw fail('REENTRANT');
      if (over()) return { ok: false, stateVersion: S.stateVersion };
      reason = String(reason || 'ABANDONED').slice(0, 40);
      S.forced = { reason: reason }; S.paused = false;
      pend.length = 0;
      emit(EV.END, { winners: [], scores: {}, reason: reason, forced: true });
      S.log.push({ k: 'E', reason: reason });
      commit('end');
      return { ok: true, stateVersion: S.stateVersion };
    }

    // ── 訂閱、席位把手 ──
    function subscribe(viewer, fn) {
      if (typeof fn !== 'function') return function () {};
      var rec = { viewer: viewer === GOD ? SPECTATOR : viewerOf(viewer), fn: fn };
      subs.push(rec);
      return function () { var i = subs.indexOf(rec); if (i >= 0) subs.splice(i, 1); };
    }
    function hostSubscribe(fn) {
      if (typeof fn !== 'function') return function () {};
      var rec = { viewer: GOD, fn: fn };
      subs.push(rec);
      return function () { var i = subs.indexOf(rec); if (i >= 0) subs.splice(i, 1); };
    }
    /** 席位把手：畫面、機器人、語言模型只拿這個。seatId＝null 或 'spectator' 是觀戰（不能行動）。
     *  租約在建立當下固定：之後這個席位被接管，舊把手的 act 一律 UNAUTHORIZED。 */
    function port(seatId) {
      var me = seatId == null || seatId === SPECTATOR ? null : seatId;
      if (me !== null && !hasSeat(me)) throw fail('UNKNOWN_SEAT', String(seatId));
      var leaseId = me ? S.leases[me].id : '', seenV = -1;
      var viewer = me || SPECTATOR;
      return {
        seatId: me, viewer: viewer, matchId: S.cfg.matchId, manifest: clone(M),
        observe: function () { return observe(viewer); },
        legal: function () { var l = me ? legal(me) : { stateVersion: S.stateVersion, actions: [] }; seenV = l.stateVersion; return l; },
        /** act('place_7_8')、act(legalAction)、act(id, { payload, stateVersion, actionId })
         *  stateVersion 沒給就用這個把手上一次 legal() 看到的版本——「看到什麼版本就對什麼版本行動」。 */
        act: function (action, opts) {
          opts = opts || {};
          var id = isObj(action) ? action.legalActionId : action;
          if (!me) return reject({ actionId: null }, 'UNAUTHORIZED');
          // 自動產生的 actionId 要跳過已經用過的：用紀錄重跑出來的對局（悔棋、BGEngine.replay）沒有經過 port.act，計數器是 0，
          // 不跳過的話新行動會撞到紀錄裡的舊 id → 回 ACTION_ID_REUSED，或內容剛好相同時被當成「重送」而什麼都沒做
          var aid = null;
          if (!isId(opts.actionId)) { do { aid = 'p' + (++S.aidN); } while (S.actions[me + '|' + aid]); }
          var env = {
            actionId: isId(opts.actionId) ? opts.actionId : aid,
            legalActionId: id,
            expectedStateVersion: Number.isInteger(opts.stateVersion) ? opts.stateVersion : (seenV >= 0 ? seenV : S.stateVersion),
            leaseId: leaseId
          };
          if (opts.payload !== undefined) env.payload = opts.payload;
          return execute(me, env);
        },
        events: function (afterSeq) { return eventsFor(viewer, afterSeq); },
        on: function (fn) { return subscribe(viewer, fn); },
        seats: function () { return publicSeats(); },
        isOver: over,
        result: result,
        /** 這個把手的租約還有沒有效（被接管之後是 false） */
        valid: function () { return !me || S.leases[me].id === leaseId; },
        fx: function (tag) { return fxRng(tag); }
      };
    }
    /** seq 大於 a 的事件（S.events 照 seq 遞增排；用二分搜尋找起點，只切需要的那一段，不掃整條事件史） */
    function eventsAfter(a) {
      var ev = S.events, lo = 0, hi = ev.length;
      a = a > 0 ? a : 0;
      while (lo < hi) { var mid = (lo + hi) >> 1; if (ev[mid].seq > a) hi = mid; else lo = mid + 1; }
      return lo ? ev.slice(lo) : ev.slice();
    }
    function eventsFor(viewer, afterSeq) {
      return project(eventsAfter(afterSeq), viewerOf(viewer));
    }

    // ── 另外兩條亂數流（都不會動到引擎那一條） ──
    function botRng(seatId) {
      var k = String(seatId);
      if (typeof S.rng.bots[k] !== 'number') S.rng.bots[k] = hashStr(S.seedN + '|bot|' + k);
      return makeRng(S.rng.bots[k], function (a) { S.rng.bots[k] = a; });
    }
    function fxRng(tag) { return makeRng(hashStr(S.seedN + '|fx|' + String(tag == null ? '' : tag))); }

    // ── 主持端：快照、紀錄、雜湊 ──
    function snapshot(opts) {
      var lite = !!(opts && opts.lite);
      return clone({
        fmt: 'bg-snapshot', v: 1, sdk: SDK, gameId: M.id, gameVersion: M.gameVersion, rulesVersion: M.rulesVersion,
        cfg: S.cfg, seedN: S.seedN, stateVersion: S.stateVersion, eventSeq: S.eventSeq, state: S.state, rng: S.rng,
        leases: S.leases, leaseN: S.leaseN, aidN: S.aidN, actions: S.actions, log: S.log,
        events: lite ? [] : S.events, eventsFrom: lite ? S.eventSeq : S.eventsFrom,
        accepted: S.accepted, rejected: S.rejected, paused: !!S.paused, forced: S.forced || null
      });
    }
    function exportLog() {
      return clone({ fmt: 'bg-log', v: 1, sdk: SDK, gameId: M.id, gameVersion: M.gameVersion, rulesVersion: M.rulesVersion, cfg: S.cfg, entries: S.log });
    }
    /** 狀態雜湊：規則狀態＋引擎亂數＋版本＋事件序號＋租約＋暫停／強制結束。不含 actionId 計數、機器人亂數、拒絕次數。 */
    function stateHash() {
      return hashOf({ state: S.state, rng: { main: S.rng.main, streams: S.rng.streams }, v: S.stateVersion, q: S.eventSeq, leases: S.leases, paused: !!S.paused, forced: S.forced || null });
    }

    // ── 初始化 ──
    if (snap) {
      if (!isObj(snap) || snap.fmt !== 'bg-snapshot') throw fail('SNAPSHOT_INVALID', '不是對局快照');
      if (snap.sdk !== SDK || snap.gameId !== M.id || snap.rulesVersion !== M.rulesVersion) {
        var mig = typeof adapter.migrate === 'function' ? adapter.migrate(clone(snap)) : null;
        if (!mig || mig.sdk !== SDK || mig.gameId !== M.id || mig.rulesVersion !== M.rulesVersion) throw fail('SNAPSHOT_VERSION_MISMATCH', '快照是 ' + snap.gameId + '@' + snap.rulesVersion + '，現在的規則是 ' + M.id + '@' + M.rulesVersion);
        snap = mig;
      }
      var c = clone(snap);
      S = {
        cfg: c.cfg, seedN: c.seedN >>> 0, stateVersion: c.stateVersion, eventSeq: c.eventSeq, state: c.state,
        rng: { main: c.rng.main >>> 0, streams: c.rng.streams || {}, bots: c.rng.bots || {} },
        leases: c.leases, leaseN: c.leaseN, aidN: c.aidN || 0, actions: c.actions || {}, log: c.log || [],
        events: c.events || [], eventsFrom: c.eventsFrom || 0, accepted: c.accepted || 0, rejected: c.rejected || 0, paused: !!c.paused, forced: c.forced || null
      };
      if (!isObj(S.cfg) || !Array.isArray(S.cfg.seats) || !isObj(S.leases) || !Number.isInteger(S.stateVersion) || !Number.isInteger(S.eventSeq)) throw fail('SNAPSHOT_INVALID', '快照內容不完整');
    } else {
      if (!isObj(cfg)) throw fail('CONFIG', '沒有對局設定');
      var list = Array.isArray(cfg.seats) ? cfg.seats : null;
      if (!list || list.length < M.minSeats || list.length > M.maxSeats) throw fail('SEAT_COUNT', M.name + ' 需要 ' + M.minSeats + '–' + M.maxSeats + ' 個席位');
      var seen = {};
      var normSeats = list.map(function (s, i) {
        var o = isObj(s) ? clone(s) : {};
        o.seatId = isId(o.seatId) ? o.seatId : 's' + (i + 1);
        if (!/^[A-Za-z0-9_-]+$/.test(o.seatId) || o.seatId === SPECTATOR || o.seatId === GOD || seen[o.seatId]) throw fail('CONFIG', '席位 id 不對或重複：' + o.seatId);
        seen[o.seatId] = 1;
        o.name = typeof o.name === 'string' && o.name ? o.name.slice(0, 24) : (i + 1) + ' 號';
        o.controller = CONTROLLERS.indexOf(o.controller) >= 0 ? o.controller : 'bot';
        o.ownerId = o.ownerId == null ? null : String(o.ownerId);
        return o;
      });
      var seedN = seedOf(cfg.seed);
      S = {
        cfg: { matchId: isId(cfg.matchId) ? cfg.matchId : 'm_' + hex8(seedN), seed: cfg.seed == null ? seedN : cfg.seed, seats: normSeats, options: isObj(cfg.options) ? clone(cfg.options) : {}, budget: isObj(cfg.budget) ? clone(cfg.budget) : {}, meta: isObj(cfg.meta) ? clone(cfg.meta) : {} },
        seedN: seedN, stateVersion: 0, eventSeq: 0, state: null,
        rng: { main: seedN, streams: {}, bots: {} },
        leases: {}, leaseN: 0, aidN: 0, actions: {}, log: [], events: [], eventsFrom: 0, accepted: 0, rejected: 0, paused: false, forced: null
      };
      normSeats.forEach(function (s) { S.leases[s.seatId] = { id: newLease(s.seatId), controller: s.controller, ownerId: s.ownerId }; });
      var R0 = { main: S.rng.main, streams: {} }, rng0 = engineRng(R0, seedN);
      pend.length = 0;
      emit(EV.START, { gameId: M.id, gameVersion: M.gameVersion, rulesVersion: M.rulesVersion, seats: publicSeats() });
      busy = true;
      try {
        var setupCfg = { matchId: S.cfg.matchId, seed: S.cfg.seed, seats: publicSeats(), options: clone(S.cfg.options) };
        S.state = adapter.setup(setupCfg, rng0, emit);
        if (S.state === undefined || S.state === null) throw fail('ADAPTER_ERROR', 'setup 沒有回傳狀態');
        S.state = clone(S.state);
      } finally { busy = false; }
      S.rng.main = R0.main; S.rng.streams = R0.streams;
      if (adapter.isOver(S.state)) { var r0 = adapter.result(S.state) || {}; emit(EV.END, { winners: r0.winners || [], scores: r0.scores || {}, reason: String(r0.reason || '') }); }
      else {
        var cur0 = currentOf(S.state);
        if (!cur0.length) throw fail('ADAPTER_ERROR', 'setup 之後沒有人可以行動');
        if (M.secretTurns) { emit(EV.TURN, { phase: phaseOf(S.state) }); cur0.forEach(function (id) { emit(EV.TURN, { phase: phaseOf(S.state), seats: [id] }, 'seat:' + id); }); }
        else emit(EV.TURN, { seats: cur0, phase: phaseOf(S.state) });
      }
      commit('start');
    }

    var match = {
      id: S.cfg.matchId, manifest: clone(M),
      observe: function (viewer) { return observe(viewer === GOD ? SPECTATOR : viewer); },
      legal: legal, execute: execute, eventsFor: eventsFor, subscribe: subscribe, port: port,
      setController: setController, isOver: over, result: result,
      seats: publicSeats, stateVersion: function () { return S.stateVersion; }, eventSeq: function () { return S.eventSeq; },
      rng: { bot: botRng, fx: fxRng },
      /** 主持端專用：不可以把這裡拿到的東西交給畫面元件、語言模型提示詞或觀戰者 */
      host: {
        lease: function (seatId) { return hasSeat(seatId) ? S.leases[seatId].id : null; },
        snapshot: snapshot, log: exportLog, hash: stateHash,
        observe: function () { return observe(GOD); },
        events: function (afterSeq) { return clone(eventsAfter(afterSeq)); },
        /** 只要目前的規則狀態（複本）：給稽核用，不像 snapshot 會連行動紀錄一起複製 */
        state: function () { return clone(S.state); },
        subscribe: hostSubscribe,
        pause: function () { return setPaused(true); }, resume: function () { return setPaused(false); },
        end: forceEnd,
        counts: function () { return { accepted: S.accepted, rejected: S.rejected, events: S.eventSeq }; },
        adapter: adapter
      }
    };
    return match;
  }

  function create(adapter, cfg) { return build(adapter, cfg, null); }
  function restore(adapter, snapshot) { return build(adapter, null, snapshot); }
  /** 用紀錄重跑一遍：任何一步被拒絕就丟 REPLAY_DIVERGED。opts.upto＝只重跑前幾筆（重播定位、悔棋）。 */
  function replay(adapter, log, opts) {
    if (!isObj(log) || log.fmt !== 'bg-log' || !Array.isArray(log.entries)) throw fail('LOG_INVALID', '不是對局紀錄');
    var m = build(adapter, log.cfg, null), M = m.manifest;
    if (log.sdk !== SDK || log.gameId !== M.id || log.rulesVersion !== M.rulesVersion) throw fail('LOG_VERSION_MISMATCH', '紀錄是 ' + log.gameId + '@' + log.rulesVersion + '，現在的規則是 ' + M.id + '@' + M.rulesVersion);
    var n = opts && Number.isInteger(opts.upto) ? Math.max(0, Math.min(opts.upto, log.entries.length)) : log.entries.length;
    for (var i = 0; i < n; i++) {
      var e = log.entries[i], ok = true;
      if (e.k === 'A') ok = m.execute(e.seat, e.env).accepted;
      else if (e.k === 'C') ok = m.setController(e.seat, e.controller, e.by).ok;
      else if (e.k === 'P') ok = (e.on ? m.host.pause() : m.host.resume()).ok;
      else if (e.k === 'E') ok = m.host.end(e.reason).ok;
      else ok = false;
      if (!ok) { var err = fail('REPLAY_DIVERGED', '第 ' + i + ' 筆（' + e.k + '）重跑失敗'); err.index = i; throw err; }
    }
    return m;
  }
  /** 驗證一份紀錄：重跑後的 resultHash 是不是 expected。回傳 { ok, over, resultHash, error? }（不會丟錯）。 */
  function verify(adapter, log, expected) {
    try {
      var r = replay(adapter, log).result();
      return { ok: !!r.over && (expected == null || r.resultHash === expected), over: !!r.over, resultHash: r.resultHash || null };
    } catch (e) { return { ok: false, over: false, resultHash: null, error: e.code || String(e.message || e) }; }
  }

  // ───────── 畫面端的事件接收器：擋重複、發現缺號就重新同步 ─────────
  /** const rx = BGEngine.reducer({ onEvent(e), onResync(obs), observe: () => port.observe() });  port.on(rx.push)
   *  事件一定照 seq 一個一個交給 onEvent；重複的丟掉；中間缺號或亂序 → 呼叫 observe() 重拿整份觀測交給 onResync，從它的 eventSeq 接著收。 */
  function reducer(o) {
    var last = (o && o.from) || 0, resyncs = 0;
    function resync() {
      resyncs++;
      var obs = o.observe ? o.observe() : null;
      if (obs) { last = obs.eventSeq; if (o.onResync) o.onResync(obs); }
    }
    return {
      push: function (events) {
        (events || []).forEach(function (e) {
          if (!e || e.seq <= last) return;
          if (e.seq !== last + 1 && !o.sparse) { resync(); return; }
          last = e.seq;
          if (o.onEvent) o.onEvent(e);
        });
      },
      resync: resync,
      last: function () { return last; },
      resyncs: function () { return resyncs; }
    };
  }

  // ───────── 稽核工具（測試與工坊測試室用） ─────────
  function leaves(v, out, depth) {
    if (depth > 12) return out;
    if (typeof v === 'string') { if (v.length >= 2) out.push(v); }
    else if (Array.isArray(v)) v.forEach(function (x) { leaves(x, out, depth + 1); });
    else if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { leaves(v[k], out, depth + 1); });
    return out;
  }
  /** 隱藏資訊外洩檢查。對每個觀看者（每個席位＋觀戰者），把「觀測＋事件＋合法行動」串成字串，找不該出現的字。
   *  不該出現的字從哪裡來：
   *   - 轉接器有 secrets(state, viewer) → 用它回傳的字串（原樣比對，想比對帶引號的就自己加引號）。
   *   - 沒有 → 通用規則：「其他席位 private 裡的每個字串葉節點」（自己 private 裡也有的不算），比對時帶引號（整個字串相等才算）。
   *     所以 private 只能放真正私有的東西，隱藏物件要有唯一的字串 id；數字查不到（用事件可見性與專屬測試補）。
   *  事件預設只查「最近一次提交」產生的那幾筆——每走一步查一次，就等於每筆事件都在它發出的當下查過；
   *  這樣「以前公開打出過、後來洗回牌庫又被別人抽走的牌」不會被誤判。opts.allEvents＝true 改查整條事件流（沒有洗回的遊戲可以用）。
   *  對局結束後照規則揭露，所以結束後不檢查。回傳 [{ viewer, token, where }]，空陣列＝沒有外洩。 */
  function leaks(match, opts) {
    var out = [], ad = match.host.adapter, god = match.host.observe();
    if (god.over) return out;
    var state = null;   // 只有轉接器自己有 secrets() 時才需要（懶得複製就不複製）
    var ids = god.seats.map(function (s) { return s.seatId; }), viewers = ids.concat([SPECTATOR]);
    var priv = {}, custom = typeof ad.secrets === 'function', sinceSeq = 0;
    if (!(opts && opts.allEvents)) {
      // 只看最近一次提交（v＝現在的 stateVersion）的事件：從事件史的尾巴往前取，取到 v 不同為止——不再每次複製整條事件史（以前是局長的平方）
      var k = 16, hv, i;
      for (;;) {
        hv = match.host.events(Math.max(0, god.eventSeq - k));
        if (!hv.length || hv[0].v !== god.stateVersion || god.eventSeq - k <= 0) break;
        k *= 4;
      }
      sinceSeq = god.eventSeq;
      for (i = hv.length - 1; i >= 0 && hv[i].v === god.stateVersion; i--) sinceSeq = hv[i].seq - 1;
    }
    var obsOf = {};   // 每個觀看者的觀測只算一次（以前私人資訊與比對各算一次）
    ids.forEach(function (id) { obsOf[id] = match.observe(id); priv[id] = obsOf[id].private; });
    viewers.forEach(function (vw) {
      var tokens;
      if (custom) { if (!state) state = match.host.state ? match.host.state() : match.host.snapshot({ lite: true }).state; tokens = (ad.secrets(state, vw) || []).map(String); }
      else {
        tokens = [];
        var own = vw === SPECTATOR ? '' : JSON.stringify(priv[vw] === undefined ? null : priv[vw]);
        ids.forEach(function (id) {
          if (id === vw || priv[id] === undefined) return;
          leaves(priv[id], [], 0).forEach(function (t) {
            var q = JSON.stringify(t);
            if (own.indexOf(q) < 0 && tokens.indexOf(q) < 0) tokens.push(q);
          });
        });
      }
      if (!tokens.length) return;
      var parts = { observe: JSON.stringify(obsOf[vw] || match.observe(vw)), events: JSON.stringify(match.eventsFor(vw, sinceSeq)), legal: vw === SPECTATOR ? '' : JSON.stringify(match.legal(vw)) };
      // 先在三段接起來的字串裡找一次（絕大多數 token 都找不到），找到了才回頭看是哪一段。
      // 帶引號的 token（"k12"）＝整個 JSON 字串相等：把所有字串字面值掃一遍放進 Set，查表就好，不用每個 token 各掃一次整段文字
      var all = parts.observe + '\u0001' + parts.events + '\u0001' + parts.legal, lits = null;
      tokens.forEach(function (t) {
        if (!t) return;
        if (t.length > 1 && t.charAt(0) === '"' && t.charAt(t.length - 1) === '"') {
          if (!lits) { lits = new Set(); var re = /"(?:[^"\\]|\\.)*"/g, mm; while ((mm = re.exec(all))) lits.add(mm[0]); }
          if (!lits.has(t)) return;
        } else if (all.indexOf(t) < 0) return;
        Object.keys(parts).forEach(function (w) { if (parts[w].indexOf(t) >= 0) out.push({ viewer: vw, token: t, where: w }); });
      });
    });
    return out;
  }
  /** 找出不是純 JSON 的值（NaN、Infinity、undefined、函式、Date、Map…）；回傳路徑陣列 */
  function jsonSafe(v, path, out) {
    out = out || []; path = path || '$';
    if (out.length > 20) return out;
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return out;
    if (typeof v === 'number') { if (!isFinite(v)) out.push(path); return out; }
    if (Array.isArray(v)) { v.forEach(function (x, i) { jsonSafe(x, path + '[' + i + ']', out); }); return out; }
    if (typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) { Object.keys(v).forEach(function (k) { jsonSafe(v[k], path + '.' + k, out); }); return out; }
    out.push(path); return out;
  }
  function randomPayload(la, rnd) {
    var inp = la.input;
    if (!inp) return undefined;
    if (inp.kind === 'int') { var step = inp.step > 0 ? inp.step : 1, n = Math.floor((inp.max - inp.min) / step); return { value: inp.min + step * rnd.int(n + 1) }; }
    if (inp.kind === 'pick') { var from = rnd.shuffle(inp.from.slice()), min = Number.isInteger(inp.min) ? inp.min : 1, max = Number.isInteger(inp.max) ? inp.max : min; return { picked: from.slice(0, rnd.range(min, Math.min(max, from.length))) }; }
    return undefined;
  }
  /** 契約測試：拿一個轉接器隨機下很多局，檢查它有沒有遵守 ARCH.md 的每一條。每款遊戲的測試都應該呼叫一次。
   *  opts：{ seeds=12（幾局）, seatCounts（預設 min…max 輪流）, options（或 (seed) => options）, maxActions（每局最多幾步，預設 manifest.maxActions）,
   *          choose(port, actions, rnd) → 合法行動（預設隨機）, leakEvery=1, needOver=true（每一局都要在上限內結束） }
   *  回傳 { ok, games, actions, over, failures:[字串…], stats:{ avgActions, reasons:{} } }。 */
  function auditRun(adapter, opts) {
    opts = opts || {};
    var fails = [], checks = 0;
    function ok(c, msg) { checks++; if (!c && fails.length < 60 && fails.indexOf(msg) < 0) fails.push(msg); return !!c; }
    var M;
    try { M = manifest(adapter.manifest); checkAdapter(adapter); } catch (e) { return { ok: false, games: 0, actions: 0, over: 0, checks: 1, failures: [String(e.message)], stats: {} }; }
    var counts = opts.seatCounts || [], total = 0, overN = 0, reasons = {};
    if (!counts.length) for (var n = M.minSeats; n <= M.maxSeats; n++) counts.push(n);
    var seedsN = opts.seeds || 12;
    try { create(adapter, { seed: 1, seats: seats(M.minSeats - 1) }); ok(false, 'manifest：席位比 minSeats 少也建得起來'); } catch (e2) { ok(e2.code === 'SEAT_COUNT' || M.minSeats === 1, 'manifest：席位太少應該丟 SEAT_COUNT'); }
    try { create(adapter, { seed: 1, seats: seats(M.maxSeats + 1) }); ok(false, 'manifest：席位比 maxSeats 多也建得起來'); } catch (e3) { ok(e3.code === 'SEAT_COUNT', 'manifest：席位太多應該丟 SEAT_COUNT'); }
    for (var g = 1; g <= seedsN; g++) {
      var seed = (opts.seedBase || 1000) + g, nSeats = counts[(g - 1) % counts.length];
      var options = typeof opts.options === 'function' ? opts.options(seed) : (opts.options || {});
      var cfg = { matchId: 'audit_' + M.id + '_' + seed, seed: seed, seats: seats(nSeats, { ownerId: 'tester' }), options: options };
      var m, rnd = makeRng(hashStr('audit|' + seed)), cap = opts.maxActions || M.maxActions, steps = 0, snapAt = null, tail = [];
      try { m = create(adapter, cfg); } catch (e4) { ok(false, '建立對局失敗（seed ' + seed + '）：' + e4.message); continue; }
      ok(jsonSafe(m.host.snapshot().state).length === 0, 'setup 的狀態不是純 JSON：' + jsonSafe(m.host.snapshot().state).join(', '));
      ok(create(adapter, cfg).host.hash() === m.host.hash(), '同一個種子建立兩次，狀態不一樣（setup 用了引擎以外的亂數？）');
      var ids = m.seats().map(function (s) { return s.seatId; });
      var cutAt = 3 + rnd.int(12);
      while (!m.isOver() && steps < cap) {
        var h0 = m.host.hash(), god = m.host.observe(), cur = god.current, v0 = m.stateVersion(), q0 = m.eventSeq();
        if (!ok(cur.length > 0, '還沒結束卻沒有人可以行動')) break;
        // 純函式：legal／view 不可以改狀態
        var byLegal = {}; ids.forEach(function (id) { m.observe(id); byLegal[id] = m.legal(id).actions; }); m.observe(SPECTATOR);
        ok(m.host.hash() === h0, 'legal()／view() 改到了狀態（必須是純函式）');
        var acting = cur.filter(function (id) { return byLegal[id].length > 0; });
        if (!ok(acting.length > 0, '輪到的席位沒有任何合法行動（卡死）')) break;
        ids.forEach(function (id) {
          var acts = byLegal[id], seenIds = {};
          if (cur.indexOf(id) < 0) return;
          acts.forEach(function (a) {
            ok(isId(a.legalActionId) && !seenIds[a.legalActionId], 'legalActionId 重複或不是字串：' + a.legalActionId); seenIds[a.legalActionId] = 1;
            ok(M.actionTypes.indexOf(a.type) >= 0, '合法行動的 type 不在 manifest.actionTypes：' + a.type);
            ok(typeof a.label === 'string' && a.label.length > 0, '合法行動沒有 label（給人看的字）：' + a.legalActionId);
          });
        });
        if ((opts.leakEvery || 1) > 0 && steps % (opts.leakEvery || 1) === 0) { var lk = leaks(m); ok(lk.length === 0, '隱藏資訊外洩：' + JSON.stringify(lk.slice(0, 3))); }
        // 沒輪到的席位、亂寫的行動、舊版本：都要被拒絕而且什麼都不變
        var idle = ids.filter(function (id) { return cur.indexOf(id) < 0; })[0];
        if (idle && steps % 3 === 0) ok(m.port(idle).act(byLegal[acting[0]][0].legalActionId).code === 'WRONG_TURN', '沒輪到的席位行動，應該回 WRONG_TURN');
        if (steps % 4 === 0) {
          var px = m.port(acting[0]); px.legal();
          ok(px.act('__no_such_action__').code === 'ILLEGAL_ACTION', '不存在的 legalActionId 應該回 ILLEGAL_ACTION');
          ok(px.act(byLegal[acting[0]][0].legalActionId, { stateVersion: v0 - 1 }).code === 'STALE_STATE', '舊版本應該回 STALE_STATE');
        }
        ok(m.host.hash() === h0 && m.stateVersion() === v0 && m.eventSeq() === q0, '被拒絕的行動改到了狀態、版本或事件序號');
        // 選一步合法的走
        var seat = acting[rnd.int(acting.length)], pt = m.port(seat), acts2 = pt.legal().actions;
        var la = opts.choose ? opts.choose(pt, acts2, rnd) : acts2[rnd.int(acts2.length)];
        var pl = randomPayload(la, rnd), r = pt.act(la, pl === undefined ? undefined : { payload: pl });
        if (!ok(r.accepted, '合法行動被拒絕：' + la.legalActionId + ' → ' + r.code + (r.detail ? '（' + r.detail + '）' : ''))) break;
        tail.push(1); steps++; total++;
        ok(m.stateVersion() === v0 + 1, '接受一個行動之後 stateVersion 應該剛好加一');
        ok(m.eventSeq() > q0, '接受一個行動之後 eventSeq 應該增加');
        ok(r.events.every(function (e) { return e.vis === 'public' || e.vis === 'seat:' + seat || (Array.isArray(e.vis) && e.vis.indexOf('seat:' + seat) >= 0); }), '行動結果裡混進了別的席位或上帝視角的事件');
        if (steps === cutAt) snapAt = { snap: JSON.parse(JSON.stringify(m.host.snapshot())), hash: m.host.hash(), at: m.host.log().entries.length };
      }
      var res = m.result(), log = m.host.log();
      if (m.isOver()) {
        overN++; reasons[res.reason] = (reasons[res.reason] || 0) + 1;
        ok(Array.isArray(res.winners) && res.winners.every(function (w) { return ids.indexOf(w) >= 0; }), 'result.winners 必須是席位 id');
        ok(isObj(res.scores) && Object.keys(res.scores).every(function (k) { return ids.indexOf(k) >= 0 && typeof res.scores[k] === 'number' && isFinite(res.scores[k]); }), 'result.scores 必須是 { 席位: 數字 }');
        ok(typeof res.reason === 'string' && res.reason.length > 0, 'result.reason 不可以是空的');
        ok(m.port(ids[0]).act('x').code === 'MATCH_ENDED', '結束後的行動應該回 MATCH_ENDED');
      } else ok(!opts.needOver && opts.needOver !== undefined, '走了 ' + cap + ' 步還沒結束（seed ' + seed + '）');
      // 重播
      try {
        var m2 = replay(adapter, log);
        ok(m2.host.hash() === m.host.hash(), '重播之後的狀態雜湊不一樣（規則裡用了不可重現的東西？）');
        ok(m2.result().resultHash === res.resultHash, '重播之後的 resultHash 不一樣');
      } catch (e5) { ok(false, '重播失敗：' + e5.message); }
      // 快照還原後接著走同樣的行動
      if (snapAt) {
        try {
          var m3 = restore(adapter, snapAt.snap);
          ok(m3.host.hash() === snapAt.hash, '快照還原之後狀態雜湊不一樣');
          log.entries.slice(snapAt.at).forEach(function (e) { if (e.k === 'A') m3.execute(e.seat, e.env); });
          ok(m3.host.hash() === m.host.hash() && m3.result().resultHash === res.resultHash, '從快照接著玩，結局和不中斷的對局不一樣（亂數狀態或待決選擇沒有進快照？）');
        } catch (e6) { ok(false, '快照還原失敗：' + e6.message); }
      }
    }
    return { ok: fails.length === 0, games: seedsN, actions: total, over: overN, checks: checks, failures: fails, stats: { avgActions: seedsN ? Math.round(total / seedsN * 10) / 10 : 0, reasons: reasons } };
  }

  var API = {
    version: VERSION, SDK: SDK, CODES: CODES, CONTROLLERS: CONTROLLERS, EVENTS: EV, LIMITS: LIMITS, CATEGORIES: CATEGORIES,
    SPECTATOR: SPECTATOR,
    create: create, restore: restore, replay: replay, verify: verify,
    manifest: manifest, seats: seats, reducer: reducer,
    BudgetError: BudgetError,
    rng: makeRng, hash: hashStr, hashOf: hashOf, canon: canon, clone: clone, seedOf: seedOf,
    audit: { run: auditRun, leaks: leaks, jsonSafe: jsonSafe }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.BGEngine = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

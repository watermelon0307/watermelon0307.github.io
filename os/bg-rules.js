/* 餘溫・桌遊工坊 — 規則引擎（os/bg-rules.js）
 * 一般 <script> 載入後是 window.BGRules；Node 可以 require。要先載入 bg-engine.js、bg-nodes.js（bg-validate.js 有就先驗證）。
 * 不碰 DOM；不用 Math.random、Date.now、eval、new Function；不對真實物件做字串屬性查找（所有查表都先 hasOwnProperty）。
 *
 * 把「專案」（ARCH.md d 節）解譯成 BGEngine 的轉接器（ARCH.md b 節）：
 *   const adapter = BGRules.adapter(project)       // project 先經過 BGValidate.project（有載入的話）；不合格丟錯 code='PROJECT_INVALID'
 *   const match = BGEngine.create(adapter, { seed, seats })
 *   BGRules.register(project, { mountTable? })    // 向 BG.games 登錄（source:'project'）；沒有牌桌畫面 → 目錄顯示「製作中」
 *   BGRules.manifestOf(project)                    // 引擎 manifest（id、rulesVersion＝<id>@<專案雜湊前 8 碼>、actionTypes 由規則推導）
 *   BGRules.compile(project)                       // 編好的索引（測試、AI 用）
 *   BGRules.evaluate(compiled, state, expr, ctx)   // 在某個狀態上算一個運算式（純函式；測試室的「條件預覽」用）
 *
 * ── 執行模型 ──
 *   一次行動（apply）：付 on.action 的費用 → 從那條規則的觸發節點開始跑（或：把答案交給暫停中的選擇節點，從那裡接著跑）。
 *   工作堆疊：每個「活化」＝{ 規則, 下一個節點, 情境, 迴圈框 }。節點觸發了事件（抵達地塊、打出卡牌、資源改變…）時，
 *   符合的規則照 priority（大的先）、再照規則順序，一個個疊在目前的活化上面「先跑完」，再回到原來那條規則的下一個節點。
 *   回合流程（結束回合 → 下一位 → 一輪結束／開始）也是堆疊上的系統框，所以「回合結束」的規則一定在換人之前跑完。
 *   選擇節點：把整個堆疊（純資料）存進 state.pending，變成那位玩家的合法行動；回答後從同一個地方接著跑。快照裡就有續行。
 *   跑完之後如果輪到的人沒有任何合法行動，就自動結束他的回合（連續 500 次 → 平局 stalled）。超過 maxRounds 一定結束。
 *
 * ── 隱藏資訊 ──
 *   卡牌在對局裡是「實例」：k1、k2…（setup 時依宣告順序建立、洗進牌庫）。view() 對看不到的區域只給數量，
 *   連實例 id 都不給；secrets() 回傳這位觀看者不該看到的實例 id（給 BGEngine.audit.leaks）。
 *   抽牌事件：公開的只有「誰抽了幾張」，牌面只用 seat:<id> 發給本人。
 *
 * ── 事件（ARCH.md e.4 的名稱；畫面照表轉成 BGBoard3D 呼叫）──
 *   TILE_OWNER_CHANGED { tileId, owner, from }、TILE_BUILT { tileId, asset, level }、TILE_LEVEL_CHANGED { tileId, from, to }、TILE_REVEALED { tileId }、
 *   TILE_FLAG { tileId, flag, value }、ENV_CHANGED { key, value, from, env }、PIECE_MOVED { pieceId, path, via, from, to }、PIECE_REMOVED { pieceId }、
 *   DICE_ROLLED { dice:[{ die, value }], sum, seatId }、MOD_ADDED { id, scope, of, stat, op, value, until, n }、MOD_REMOVED { id }、
 *   RES_CHANGED { seatId, res, delta, value }、CARD_DRAWN { seatId, zone, n }（＋本人 { card:{ k, id } }）、CARD_PLAYED { seatId, card:{ k, id }, cardType, name }、
 *   CARDS_MOVED、DECK_SHUFFLED、CHOICE_REQUESTED { seatId, kind, prompt }（選項只發給本人）、CHOICE_MADE、PHASE_CHANGED、TURN_ENDED、ROUND_STARTED、
 *   SEAT_OUT、VAR_CHANGED、TIMER_SET／TIMER_FIRED、SCORE_TABLE、LOG { text }、FX／SOUND／CAMERA／BANNER（視覺節點；跳過不影響結果）。
 */
(function (root) {
  'use strict';

  function req(name, file) { return root[name] || (typeof require === 'function' ? (function () { try { return require(file); } catch (e) { return null; } })() : null); }
  var E = req('BGEngine', './bg-engine.js');
  var N = req('BGNodes', './bg-nodes.js');
  function V() { return req('BGValidate', './bg-validate.js'); }
  var L = N.LIMITS;
  var WORK = L.work || 200000;
  var own = Object.prototype.hasOwnProperty;
  function has(o, k) { return !!o && typeof o === 'object' && own.call(o, k); }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function int(v) { v = typeof v === 'number' && isFinite(v) ? Math.trunc(v) : (v === true ? 1 : 0); return v > 2147483647 ? 2147483647 : v < -2147483648 ? -2147483648 : v; }
  function fail(code, msg) { var e = new Error(msg ? code + ': ' + msg : code); e.code = code; return e; }
  function budget(reason, where) { return new E.BudgetError(reason + (where ? '@' + where : '')); }

  // ───────── 編譯：建索引（只讀；同一份專案只編一次） ─────────
  function compile(project) {
    var P = project, C = { P: P, rules: [], ruleById: {}, byEvent: {}, actions: [], tiles: [], tileById: {}, next: {}, cards: {}, res: {}, vars: {}, zones: {}, dice: {}, phases: [], phaseById: {}, districts: {}, primary: null };
    (P.resources || []).forEach(function (r) { C.res[r.id] = r; });
    C.primary = P.manifest && P.manifest.currency && C.res[P.manifest.currency] ? P.manifest.currency : ((P.resources || [])[0] || {}).id || null;
    (P.variables || []).forEach(function (v) { C.vars[v.id] = v; });
    (P.zones || []).forEach(function (z) { C.zones[z.id] = z; });
    (P.dice || []).forEach(function (d) { C.dice[d.id] = d; });
    (P.cards || []).forEach(function (c) { C.cards[c.id] = c; });
    (P.phases || []).forEach(function (ph) { C.phases.push(ph); C.phaseById[ph.id] = ph; });
    var B = (P.boards || [])[0] || { tiles: [], districts: [] };
    C.board = B;
    (B.districts || []).forEach(function (d) { C.districts[d.id] = d; });
    (B.tiles || []).forEach(function (t, i) { C.tiles.push(t); C.tileById[t.tileId] = { def: t, i: i }; });
    C.tiles.forEach(function (t, i) {
      var nx = null;
      (t.adjacent || []).forEach(function (a) { if (!nx && a && a.kind !== 'portal' && C.tileById[a.to]) nx = a.to; });
      C.next[t.tileId] = nx || (C.tiles[(i + 1) % C.tiles.length] || t).tileId;
    });
    C.start = (C.tiles.filter(function (t) { return t.type === 'START'; })[0] || C.tiles[0] || {}).tileId || null;
    (P.rules || []).forEach(function (r, ri) {
      if (r.enabled === false) return;
      var R = { id: r.id, name: r.name || r.id, i: ri, priority: int(r.priority), once: r.once || 'none', trigger: r.trigger, nodes: {}, edges: {}, src: r };
      (r.nodes || []).forEach(function (n) { R.nodes[n.id] = n; });
      (r.edges || []).forEach(function (e) { if (!R.edges[e.from]) R.edges[e.from] = {}; R.edges[e.from][e.port] = e.to; });
      var tn = R.nodes[R.trigger], td = tn && N.get(tn.type);
      if (!td || td.family !== 'trigger') return;
      R.tnode = tn; R.tdef = td; R.event = td.event;
      C.rules.push(R); C.ruleById[R.id] = R;
      (C.byEvent[R.event] = C.byEvent[R.event] || []).push(R);
      if (R.event === 'action') C.actions.push(R);
    });
    Object.keys(C.byEvent).forEach(function (k) { C.byEvent[k].sort(function (a, b) { return b.priority - a.priority || a.i - b.i; }); });
    C.actionTypes = [];
    C.actions.forEach(function (R) { var t = (R.tnode.params || {}).type || 'ACT'; if (C.actionTypes.indexOf(t) < 0) C.actionTypes.push(t); });
    if (C.actionTypes.indexOf(N.CHOOSE) < 0) C.actionTypes.push(N.CHOOSE);
    C.hash = E.hashOf(P);
    return C;
  }

  // ───────── 狀態的讀寫原語（rt）：節點與運算式只透過這裡碰狀態 ─────────
  /** mode：'apply'（可寫、有引擎 ctx）｜'setup'｜'pure'（legal／view／AI 用：寫入就丟錯） */
  function runtime(C, S, ectx, mode, setupRng, setupEmit) {
    var rt = { C: C, S: S, ctx: {}, mode: mode, frame: null, viewer: null };
    // 預覽（合法行動的 hint）是給某一位看的：rt.viewer 有值時，讀到那一位看不到的東西（隱藏／別人的變數與資源、
    // 非公開區域、看不到的牌）就丟 HIDDEN_READ，預覽改成「算不出來」(open)，數字不會出現在按鈕或 AI 的合法行動上。
    function hidden() { var e = new Error('HIDDEN_READ'); e.code = 'HIDDEN_READ'; return e; }
    var steps = 0, reentry = {}, choices = 0;
    var emitFn = ectx ? ectx.emit : (setupEmit || function () {});
    var stack = [];
    rt.stack = stack;
    function where() { var f = rt.frame; return f ? (f.r || 'sys') + '/' + (f.n || '-') : ''; }
    // 「工作量」：運算式與地塊掃描的次數（所有模式都算，純函式模式也算）。
    // 引擎的步數只算節點；集合篩選裡再放集合（巢狀 count／tiles）會讓一次 legal()／view() 變成「格數的 k 次方」，
    // 所以另外記工作量，超過 L.work 就丟 WORK_CAP（套用時整個行動回滾；legal 時那個行動當成不可用）。
    var work = 0;
    function spend(n) { work += n; if (work > WORK) throw budget('WORK_CAP', where()); }
    rt.spend = spend;
    rt.resetWork = function () { work = 0; };
    rt.workUsed = function () { return work; };
    function charge(n) {
      if (mode === 'pure') return;
      n = n === undefined ? 1 : n;
      if (ectx) { try { ectx.charge(n); } catch (e) { if (e instanceof E.BudgetError && e.reason === 'STEP_CAP') throw budget('STEP_CAP', where()); throw e; } }
      else { steps += n; if (steps > L.steps) throw budget('STEP_CAP', where()); }
    }
    rt.charge = charge;
    function writable() { if (mode === 'pure') throw fail('PURE', '純函式模式不能改狀態'); }
    rt.rng = function (stream) { writable(); var r = ectx ? ectx.rng : setupRng; return stream ? r.stream(stream) : r; };
    rt.emit = function (type, payload, vis) { writable(); emitFn(type, payload, vis); };

    // ── 實體 ──
    function kindOf(id) {
      if (typeof id !== 'string') return null;
      if (has(S.seats, id)) return 'seat';
      if (has(C.tileById, id)) return 'tile';
      if (has(S.cards, id)) return 'card';
      if (has(S.pieces, id)) return 'piece';
      return null;
    }
    rt.kindOf = kindOf;
    function tdef(id) { return has(C.tileById, id) ? C.tileById[id].def : null; }
    function tst(id) { return has(S.tiles, id) ? S.tiles[id] : null; }
    function activeSeat() { return S.over ? null : S.order[S.active] || null; }
    rt.activeSeat = activeSeat;
    function alive() { return S.order.filter(function (s) { return !S.seats[s].out; }); }
    rt.seatList = function (order, onlyAlive) {
      var list = onlyAlive ? alive() : S.order.slice();
      if (order === 'fromActor' && rt.ctx.actor) { var i = list.indexOf(rt.ctx.actor); if (i > 0) list = list.slice(i).concat(list.slice(0, i)); }
      return list;
    };
    function modsFor(stat, tileId) {
      var t = tdef(tileId), st = tst(tileId), out = [];
      S.mods.forEach(function (m) {
        if (m.stat !== stat) return;
        if (m.scope === 'global' || (m.scope === 'tileType' && t && t.type === m.of) || (m.scope === 'district' && t && t.districtId === m.of) ||
            (m.scope === 'tile' && m.of === tileId) || (m.scope === 'seat' && st && st.owner && st.owner === m.of)) out.push(m);
      });
      return out;
    }
    /** 帶修正值的地塊數值：props[name]（陣列就照等級取）→ 依序套用 mod */
    function tileStat(id, name) {
      var t = tdef(id), st = tst(id);
      if (!t) return 0;
      var raw = has(t.props, name) ? t.props[name] : 0;
      var v = Array.isArray(raw) ? int(raw[Math.max(0, Math.min(raw.length - 1, st ? st.level : 0))]) : int(raw);
      modsFor(name, id).forEach(function (m) { v = m.op === 'add' ? v + m.value : Math.floor(v * m.value / 1000); });
      return Math.max(0, int(v));
    }
    rt.tileStat = tileStat;
    function cardDef(k) { return has(S.cards, k) && has(C.cards, S.cards[k]) ? C.cards[S.cards[k]] : null; }
    rt.cardDef = cardDef;
    function prop(id, name) {
      var kind = kindOf(id);
      if (!kind || typeof name !== 'string') return null;
      if (kind === 'tile') {
        var t = tdef(id), st = tst(id);
        switch (name) {
          case 'type': return t.type; case 'district': return t.districtId || null; case 'owner': return st.owner || null;
          case 'level': return st.level; case 'maxLevel': return int(t.maxLevel || 10); case 'built': return !!st.built; case 'asset': return st.asset || null;
          case 'revealed': return st.revealed !== false; case 'index': return C.tileById[id].i;
          case 'price': case 'rent': case 'income': case 'build': return tileStat(id, name);
          case 'value': return int(has(t.props, 'price') ? t.props.price : 0) + st.level * int(has(t.props, 'build') ? t.props.build : 0);
        }
        if (name.indexOf('flag:') === 0) return !!(st.flags && has(st.flags, name.slice(5)) && st.flags[name.slice(5)]);
        if (name.indexOf('prop:') === 0) return tileStat(id, name.slice(5));
        return null;
      }
      if (kind === 'seat') {
        var s = S.seats[id];
        switch (name) {
          case 'index': return s.idx; case 'out': return !!s.out; case 'team': return s.team || null; case 'piece': return s.piece || null;
          case 'pos': return s.piece && has(S.pieces, s.piece) ? S.pieces[s.piece].tile : null;
          case 'handCount': return handCount(id);
        }
        return null;
      }
      if (kind === 'card') {
        if (rt.viewer && !cardVisible(id, rt.viewer)) throw hidden();
        var c = cardDef(id);
        if (!c) return null;
        switch (name) {
          case 'type': return c.type; case 'faction': return c.faction && c.faction.id || null; case 'rarity': return c.rarity || null; case 'def': return c.id;
        }
        if (name.indexOf('cost:') === 0) { var res = name.slice(5), amt = 0; (c.cost || []).forEach(function (x) { if (x.res === res) amt += int(x.amount); }); return amt; }
        if (name.indexOf('stat:') === 0) return c.stats && has(c.stats, name.slice(5)) ? int(c.stats[name.slice(5)]) : 0;
        if (name.indexOf('tag:') === 0) return (c.tags || []).indexOf(name.slice(4)) >= 0;
        return null;
      }
      if (kind === 'piece') {
        var pc = S.pieces[id];
        switch (name) { case 'owner': return pc.owner || null; case 'tile': return pc.tile || null; case 'kind': return pc.kind || null; }
      }
      return null;
    }
    rt.prop = prop;
    function handCount(seat) {
      var n = 0;
      Object.keys(C.zones).forEach(function (z) { var Z = C.zones[z]; if (Z.kind === 'hand' && Z.owner === 'perSeat' && S.zones[z] && has(S.zones[z], seat)) n += S.zones[z][seat].length; });
      return n;
    }
    function netWorth(seat) {
      if (!has(S.seats, seat)) return 0;
      var v = C.primary ? rt.resGet(seat, C.primary) : 0;
      C.tiles.forEach(function (t) { var st = S.tiles[t.tileId]; if (st.owner === seat) v += prop(t.tileId, 'value'); });
      return int(v);
    }
    rt.netWorth = netWorth;
    function distance(a, b) {
      if (!has(C.tileById, a) || !has(C.tileById, b)) return 0;
      var cur = a, n = 0;
      while (cur !== b && n <= C.tiles.length) { cur = C.next[cur]; n++; }
      return n > C.tiles.length ? 0 : n;
    }

    // ── 運算式（全函式：查不到回 0／null／空集合） ──
    function ev(e, want) {
      if (++work > WORK) throw budget('WORK_CAP', where());
      if (e === null || e === undefined) return want === 'set' ? [] : null;
      if (typeof e !== 'object' || Array.isArray(e)) return want === 'set' ? [] : (typeof e === 'number' ? int(e) : (typeof e === 'boolean' || typeof e === 'string' ? e : null));
      var keys = Object.keys(e);
      if (keys.length !== 1) return want === 'set' ? [] : null;
      var k = keys[0], a = e[k];
      switch (k) {
        case 'lit': return typeof a === 'number' ? int(a) : (Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : a);
        case 'ctx': return typeof a === 'string' && has(rt.ctx, a) ? rt.ctx[a] : null;
        case 'var': return Array.isArray(a) ? rt.varGet(a[0], a[1] == null ? null : ev(a[1]), a[2]) : null;
        case 'res': return Array.isArray(a) ? rt.resGet(ev(a[0]), a[1]) : 0;
        case 'prop': return Array.isArray(a) ? prop(ref(a[0]), a[1]) : null;
        case 'op': return Array.isArray(a) ? op(a[0], num(a[1]), num(a[2]), num(a[3])) : 0;
        case 'cmp': return Array.isArray(a) ? rt.compare(a[0], ev(a[1]), ev(a[2])) : false;
        case 'bool':
          if (!Array.isArray(a)) return false;
          if (a[0] === 'not') return !truthy(ev(a[1]));
          if (a[0] === 'and') { for (var i = 1; i < a.length; i++) if (!truthy(ev(a[i]))) return false; return true; }
          if (a[0] === 'or') { for (var j = 1; j < a.length; j++) if (truthy(ev(a[j]))) return true; return false; }
          return false;
        case 'if': return Array.isArray(a) ? (truthy(ev(a[0])) ? ev(a[1], want) : ev(a[2], want)) : null;
        case 'has': return Array.isArray(a) ? rt.resGet(ev(a[0]), a[1]) >= num(a[2]) : false;
        case 'env': return typeof a === 'string' && has(S.env, a) ? S.env[a] : null;
        case 'sys':
          switch (a) {
            case 'round': return S.round; case 'turn': return S.turn; case 'seatCount': return S.order.length; case 'alive': return alive().length;
            case 'activeSeat': return activeSeat(); case 'phase': return S.phase; case 'maxRounds': return int(C.P.manifest.maxRounds);
          }
          return null;
        case 'count': return set(a).length;
        case 'sum': if (!Array.isArray(a)) return 0; return set(a[0]).reduce(function (s, id) { return s + int(prop(id, a[1])); }, 0);
        case 'first': var f = set(a); return f.length ? f[0] : null;
        case 'eval':
          if (!Array.isArray(a)) return 0;
          spend(C.tiles.length);
          if (a[0] === 'netWorth') return netWorth(ev(a[1]));
          if (a[0] === 'handCount') return handCount(ev(a[1]));
          if (a[0] === 'ownedCount') { var who = ev(a[1]); return C.tiles.filter(function (t) { return who && S.tiles[t.tileId].owner === who; }).length; }
          if (a[0] === 'distance') return distance(ev(a[1]), ev(a[2]));
          if (a[0] === 'nextOfType') { var from = ev(a[1]), ty = ev(a[2]), cur = from, g = 0; if (!has(C.tileById, from)) return null; do { cur = C.next[cur]; g++; } while (cur !== from && g <= C.tiles.length && tdef(cur).type !== ty); return cur !== from && tdef(cur).type === ty ? cur : null; }
          return 0;
        case 'tiles': case 'seats': case 'zone': case 'pieces': case 'list': case 'top': return set(e);
      }
      return want === 'set' ? [] : null;
    }
    function truthy(v) { return v === true || (typeof v === 'number' && v !== 0) || (typeof v === 'string' && v.length > 0); }
    function num(e) { return int(ev(e)); }
    function ref(x) { return typeof x === 'string' ? (x.indexOf('ctx:') === 0 ? (has(rt.ctx, x.slice(4)) ? rt.ctx[x.slice(4)] : null) : x) : ev(x); }
    function op(name, a, b, c) {
      switch (name) {
        case 'add': return int(a + b); case 'sub': return int(a - b); case 'mul': return int(a * b);
        case 'div': return b === 0 ? 0 : int(Math.floor(a / b)); case 'mod': return b === 0 ? 0 : int(((a % b) + b) % b);
        case 'min': return Math.min(a, b); case 'max': return Math.max(a, b); case 'neg': return -a; case 'abs': return Math.abs(a);
        case 'clamp': return Math.max(b, Math.min(c, a)); case 'permille': return int(Math.floor(a * b / 1000));
      }
      return 0;
    }
    rt.compare = function (o, a, b) {
      if (typeof a === 'number' && typeof b === 'number') {
        switch (o) { case 'eq': return a === b; case 'ne': return a !== b; case 'lt': return a < b; case 'le': return a <= b; case 'gt': return a > b; case 'ge': return a >= b; }
        return false;
      }
      if (o === 'eq') return a === b || (a == null && b == null);
      if (o === 'ne') return !(a === b || (a == null && b == null));
      return false;
    };
    function set(e) {
      if (!isObj(e)) return [];
      var k = Object.keys(e)[0], a = e[k], out;
      if (k === 'tiles') { spend(C.tiles.length); out = C.tiles.filter(function (t) { return rt.tileMatches(t.tileId, a); }).map(function (t) { return t.tileId; }); }
      else if (k === 'seats') {
        a = isObj(a) ? a : {};
        var not = has(a, 'not') ? ev(a.not) : null;
        out = S.order.filter(function (s) { return (a.alive === false || !S.seats[s].out) && !(a.notActor && s === rt.ctx.actor) && s !== not; });
      } else if (k === 'zone') out = Array.isArray(a) ? rt.zoneList(a[0], a[1] == null ? null : ev(a[1])).slice() : [];
      else if (k === 'pieces') {
        a = isObj(a) ? a : {};
        var ow = has(a, 'owner') ? ev(a.owner) : undefined, tl = has(a, 'tile') ? ev(a.tile) : undefined;
        out = Object.keys(S.pieces).sort().filter(function (id) { var pc = S.pieces[id]; return (ow === undefined || pc.owner === ow) && (tl === undefined || pc.tile === tl); });
      } else if (k === 'list') out = Array.isArray(a) ? a.map(function (x) { return ev(x); }).filter(function (x) { return typeof x === 'string'; }) : [];
      else if (k === 'top') out = Array.isArray(a) ? set(a[0]).slice(0, Math.max(0, num(a[1]))) : [];
      else if (k === 'ctx') { var v = ev(e); out = Array.isArray(v) ? v.slice() : (typeof v === 'string' ? [v] : []); }
      else out = [];
      charge(Math.ceil(out.length / L.setChunk));
      return out;
    }
    rt.ev = ev; rt.set = set;
    /** 地塊篩選（集合的 tiles、tile.is 條件共用） */
    rt.tileMatches = function (id, f) {
      var t = tdef(id), st = tst(id);
      if (!t) return false;
      f = isObj(f) ? f : {};
      if (has(f, 'type') && (Array.isArray(f.type) ? f.type.indexOf(t.type) < 0 : f.type !== t.type)) return false;
      if (has(f, 'district') && (Array.isArray(f.district) ? f.district.indexOf(t.districtId) < 0 : f.district !== t.districtId)) return false;
      if (has(f, 'ids') && Array.isArray(f.ids) && f.ids.indexOf(id) < 0) return false;
      if (has(f, 'notIds') && Array.isArray(f.notIds) && f.notIds.indexOf(id) >= 0) return false;
      if (has(f, 'built') && !!st.built !== !!f.built) return false;
      if (has(f, 'levelMin') && st.level < num(f.levelMin)) return false;
      if (has(f, 'levelMax') && st.level > num(f.levelMax)) return false;
      if (has(f, 'flag') && !(st.flags && has(st.flags, f.flag) && st.flags[f.flag])) return false;
      if (has(f, 'revealed') && (st.revealed !== false) !== !!f.revealed) return false;
      if (has(f, 'owner')) {
        var o = f.owner;
        if (o === 'self') { if (!st.owner || st.owner !== rt.ctx.actor) return false; }
        else if (o === 'other') { if (!st.owner || st.owner === rt.ctx.actor) return false; }
        else if (o === 'none') { if (st.owner) return false; }
        else if (o === 'any') { if (!st.owner) return false; }
        else if (isObj(o)) { var w = ev(o); if (!w || st.owner !== w) return false; }
      }
      return true;
    };

    // ── 資源與變數 ──
    rt.resGet = function (seat, res) {
      if (rt.viewer && seat !== rt.viewer && C.res[res] && C.res[res].visible === 'owner') throw hidden();
      return has(S.res, seat) && has(S.res[seat], res) ? S.res[seat][res] : 0; };
    function resVis(res, seat) { var R = C.res[res]; return R && R.visible === 'owner' ? 'seat:' + seat : 'public'; }
    /** 回傳實際變動量（被上下限夾住之後） */
    rt.resAdd = function (seat, res, amount, why) {
      writable();
      if (!has(S.res, seat) || !has(C.res, res)) return 0;
      var R = C.res[res], cur = rt.resGet(seat, res), next = int(cur + int(amount));
      next = Math.max(int(R.min === undefined ? 0 : R.min), Math.min(int(R.max === undefined ? 999999 : R.max), next));
      var d = next - cur;
      if (!d) return 0;
      S.res[seat][res] = next;
      rt.emit('RES_CHANGED', { seatId: seat, res: res, delta: d, value: next, why: why || '' }, resVis(res, seat));
      rt.fire('resChanged', { seat: seat, res: res, amount: d });
      return d;
    };
    rt.pay = function (from, to, res, amount, onShort) {
      writable();
      amount = Math.max(0, int(amount));
      var have = rt.resGet(from, res), R = C.res[res], floor = int(R && R.min !== undefined ? R.min : 0), can = Math.max(0, have - floor);
      if (can < amount && onShort === 'fail') return { failed: true, short: amount - can, paid: 0 };
      var pay = Math.min(can, amount);
      if (pay > 0) { rt.resAdd(from, res, -pay, 'pay'); if (to && has(S.seats, to) && to !== from) rt.resAdd(to, res, pay, 'receive'); }
      return { failed: false, short: amount - pay, paid: pay };
    };
    function varDecl(name) { return has(C.vars, name) ? C.vars[name] : null; }
    function varBox(scope, of, name, make) {
      var D = varDecl(name);
      if (!D || (D.scope || 'game') !== scope) return null;
      if (scope === 'game') return S.vars.game;
      var key = scope === 'seat' ? 'seat' : 'tile';
      if (typeof of !== 'string' || (scope === 'seat' ? !has(S.seats, of) : !has(C.tileById, of))) return null;
      if (!has(S.vars[key], of)) { if (!make) return null; S.vars[key][of] = {}; }
      return S.vars[key][of];
    }
    rt.varGet = function (scope, of, name) {
      var D = varDecl(name), box = varBox(scope, of, name, false);
      if (!D) return null;
      if (rt.viewer && (D.visible || 'public') !== 'public' && !(D.visible === 'owner' && scope === 'seat' && of === rt.viewer)) throw hidden();
      return box && has(box, name) ? box[name] : clone(D.init === undefined ? (D.type === 'bool' ? false : D.type === 'list' ? [] : D.type === 'enum' ? (D.values || [])[0] || null : 0) : D.init);
    };
    rt.varSet = function (scope, of, name, value) {
      writable();
      var D = varDecl(name), box = varBox(scope, of, name, true);
      if (!D || !box) return;
      if (D.type === 'int') { value = int(value); if (D.min !== undefined) value = Math.max(int(D.min), value); if (D.max !== undefined) value = Math.min(int(D.max), value); }
      else if (D.type === 'bool') value = !!value;
      else if (D.type === 'enum') { if ((D.values || []).indexOf(value) < 0) return; }
      else if (D.type === 'list') { value = Array.isArray(value) ? value.slice(0, Math.min(64, D.maxLen || 64)) : []; }
      var old = rt.varGet(scope, of, name);
      if (E.canon(old) === E.canon(value)) return;
      box[name] = value;
      var vis = D.visible === 'owner' && scope === 'seat' ? 'seat:' + of : D.visible === 'hidden' ? 'god' : 'public';
      rt.emit('VAR_CHANGED', { scope: scope, of: of || null, name: name, value: value }, vis);
    };

    // ── 地塊 ──
    rt.tileGet = function (id, k) { var st = tst(id); return st ? st[k] : null; };
    rt.tileSet = function (id, patch) {
      writable();
      var st = tst(id), t = tdef(id);
      if (!st) return;
      var max = int(t.maxLevel || 10);
      if (has(patch, 'owner')) {
        var o = patch.owner && has(S.seats, patch.owner) ? patch.owner : null;
        if (st.owner !== o) { var was = st.owner; st.owner = o; rt.emit('TILE_OWNER_CHANGED', { tileId: id, owner: o, from: was }); rt.fire('tileChanged', { tile: id, what: 'owner', old: was, new: o, actor: rt.ctx.actor || null }); }
      }
      if (has(patch, 'level')) {
        var lv = Math.max(0, Math.min(max, int(patch.level)));
        if (st.level !== lv) { var from = st.level; st.level = lv; rt.emit('TILE_LEVEL_CHANGED', { tileId: id, from: from, to: lv }); rt.fire('tileChanged', { tile: id, what: 'level', old: from, new: lv, actor: rt.ctx.actor || null }); }
      }
      if (has(patch, 'revealed') && patch.revealed && st.revealed === false) { st.revealed = true; rt.emit('TILE_REVEALED', { tileId: id }); rt.fire('tileChanged', { tile: id, what: 'revealed', old: false, new: true, actor: rt.ctx.actor || null }); }
    };
    rt.build = function (id, asset, level) {
      writable();
      var st = tst(id), t = tdef(id);
      if (!st) return;
      var a = typeof asset === 'string' && /^bld:[a-z0-9_]{1,40}$/.test(asset) ? asset : (typeof t.building === 'string' ? t.building : 'bld:workshop');
      var lv = Math.max(1, Math.min(int(t.maxLevel || 10), int(level) || 1));
      var wasBuilt = !!st.built;
      st.built = true; st.asset = a;
      if (st.level < lv) st.level = lv;
      rt.emit('TILE_BUILT', { tileId: id, asset: a, level: st.level });
      if (!wasBuilt) rt.fire('tileChanged', { tile: id, what: 'built', old: false, new: true, actor: rt.ctx.actor || null });
    };
    rt.tileFlag = function (id, flag, v) {
      writable();
      var st = tst(id);
      if (!st || typeof flag !== 'string' || !/^[a-z][a-z0-9_]{0,31}$/.test(flag)) return;
      if (!!(has(st.flags, flag) && st.flags[flag]) === v) return;
      if (v) st.flags[flag] = true; else delete st.flags[flag];
      rt.emit('TILE_FLAG', { tileId: id, flag: flag, value: v });
    };
    rt.envSet = function (key, value) {
      writable();
      if (N.ENV_KEYS.indexOf(key) < 0) return;
      var opts = C.P.env && C.P.env.options && Array.isArray(C.P.env.options[key]) ? C.P.env.options[key] : [];
      if (value !== null && opts.indexOf(value) < 0) return;
      if (S.env[key] === value) return;
      var old = S.env[key];
      S.env[key] = value;
      rt.emit('ENV_CHANGED', { key: key, value: value, from: old, env: clone(S.env) });
      rt.fire('envChanged', { key: key, old: old, new: value });
    };
    rt.modAdd = function (m) {
      writable();
      if (m.id) rt.modRemove(m.id, true);
      var rec = { id: m.id || 'm' + (++S.seq), scope: m.scope, of: m.of, stat: m.stat, op: m.op, value: int(m.value), until: m.until, left: m.until === 'permanent' ? null : Math.max(1, int(m.n)) };
      S.mods.push(rec);
      rt.emit('MOD_ADDED', { id: rec.id, scope: rec.scope, of: rec.of, stat: rec.stat, op: rec.op, value: rec.value, until: rec.until, n: rec.left });
    };
    rt.modRemove = function (id, quiet) {
      writable();
      var n = S.mods.length;
      S.mods = S.mods.filter(function (m) { return m.id !== id; });
      if (S.mods.length !== n && !quiet) rt.emit('MOD_REMOVED', { id: id });
    };

    // ── 區域與卡牌 ──
    function zoneArr(z, seat, make) {
      if (!has(C.zones, z) || !has(S.zones, z)) return null;
      var Z = C.zones[z];
      if (Z.owner === 'perSeat') { if (typeof seat !== 'string' || !has(S.zones[z], seat)) return null; return S.zones[z][seat]; }
      return S.zones[z].shared;
    }
    rt.zoneList = function (z, seat) {
      if (rt.viewer && has(C.zones, z) && !zoneVisibleTo(z, C.zones[z].owner === 'perSeat' ? seat : 'shared', rt.viewer)) throw hidden();
      var a = zoneArr(z, seat); return a ? a : [];
    };
    function findCard(k) {
      var zs = Object.keys(S.zones).sort();
      for (var i = 0; i < zs.length; i++) {
        var parts = S.zones[zs[i]], ks = Object.keys(parts).sort();
        for (var j = 0; j < ks.length; j++) { var at = parts[ks[j]].indexOf(k); if (at >= 0) return { zone: zs[i], part: ks[j], arr: parts[ks[j]], at: at }; }
      }
      return null;
    }
    rt.findCard = findCard;
    function cardPub(k) { var d = cardDef(k); return { k: k, id: d ? d.id : null }; }
    function zoneVisibleTo(z, part, viewer) {
      var Z = C.zones[z];
      if (!Z) return false;
      if (viewer === 'god') return true;
      if (Z.visibility === 'public') return true;
      if (Z.visibility === 'owner') return Z.owner === 'perSeat' && part === viewer;
      return false;
    }
    rt.zoneVisibleTo = zoneVisibleTo;
    function cardEventVis(z, part) {
      var Z = C.zones[z];
      if (Z && Z.visibility === 'public') return 'public';
      if (Z && Z.visibility === 'owner' && Z.owner === 'perSeat' && has(S.seats, part)) return 'seat:' + part;
      return 'god';
    }
    rt.draw = function (seat, from, to, n, refill) {
      writable();
      var got = [];
      n = Math.max(0, Math.min(64, int(n)));
      for (var i = 0; i < n; i++) {
        var src = zoneArr(from, seat), dst = zoneArr(to, seat);
        if (!src || !dst) break;
        if (!src.length && refill) {
          var back = zoneArr(refill, seat);
          if (back && back.length) { while (back.length) src.push(back.shift()); rt.rng('shuffle').shuffle(src); rt.emit('DECK_SHUFFLED', { zone: from, count: src.length }); }
        }
        if (!src.length) break;
        var k = src.shift();
        dst.push(k); got.push(k);
        charge(1);
        var vis = cardEventVis(to, C.zones[to].owner === 'perSeat' ? seat : 'shared');
        if (vis === 'public') rt.emit('CARD_DRAWN', { seatId: seat, zone: to, n: 1, card: cardPub(k) });
        else { rt.emit('CARD_DRAWN', { seatId: seat, zone: to, n: 1 }); if (vis !== 'god') rt.emit('CARD_SEEN', { seatId: seat, zone: to, card: cardPub(k) }, vis); }
        rt.fire('cardDrawn', { actor: seat, card: k, zone: from });
      }
      return got;
    };
    rt.play = function (k, to) {
      writable();
      var at = findCard(k), d = cardDef(k);
      if (!at || !d || !has(C.zones, to)) return;
      at.arr.splice(at.at, 1);
      var dst = zoneArr(to, rt.ctx.actor);
      if (!dst) dst = S.zones[to].shared || [];
      dst.push(k);
      rt.emit('CARD_PLAYED', { seatId: rt.ctx.actor || null, card: cardPub(k), cardType: d.type, name: nameOf(d.name), zone: to });
      rt.fire('cardPlayed', { actor: rt.ctx.actor || null, card: k, cardType: d.type, cardDef: d.id, ruleRef: d.skill && d.skill.ruleRef || null });
    };
    rt.moveCards = function (ks, to, seat, pos) {
      writable();
      var dst = zoneArr(to, seat);
      if (!dst) return;
      var moved = [];
      (ks || []).slice().forEach(function (k) {
        var at = findCard(k);
        if (!at || (at.arr === dst)) return;
        at.arr.splice(at.at, 1);
        if (pos === 'bottom') dst.push(k); else if (pos === 'random') dst.splice(rt.rng('shuffle').int(dst.length + 1), 0, k); else dst.unshift(k);
        moved.push({ k: k, from: at.zone, part: at.part });
        charge(1);
      });
      if (!moved.length) return;
      var toPart = C.zones[to].owner === 'perSeat' ? seat : 'shared', vis = cardEventVis(to, toPart);
      rt.emit('CARDS_MOVED', { zone: to, seatId: toPart === 'shared' ? null : toPart, n: moved.length, cards: vis === 'public' ? moved.map(function (m) { return cardPub(m.k); }) : undefined });
    };
    rt.shuffleZone = function (z, seat) {
      writable();
      var a = zoneArr(z, seat);
      if (!a) return;
      rt.rng('shuffle').shuffle(a);
      rt.emit('DECK_SHUFFLED', { zone: z, count: a.length });
    };

    // ── 棋子與移動 ──
    rt.movePiece = function (pid, o) {
      writable();
      if (!has(S.pieces, pid)) return;
      var pc = S.pieces[pid], from = pc.tile, path = [from], actor = pc.owner || rt.ctx.actor || null;
      if (o.to != null) {
        if (!has(C.tileById, o.to)) return;
        if (o.via === 'teleport') path.push(o.to);
        else { var cur = from, guard = 0; while (cur !== o.to && guard++ <= C.tiles.length) { cur = C.next[cur]; path.push(cur); } }
      } else {
        var n = Math.max(0, Math.min(99, int(o.steps)));
        var c2 = from; for (var i = 0; i < n; i++) { c2 = C.next[c2]; path.push(c2); }
      }
      if (path.length < 2) { rt.ctx.tile = from; rt.ctx.steps = 0; return; }
      var dest = path[path.length - 1];
      pc.tile = dest;
      charge(Math.ceil(path.length / 8));
      rt.emit('PIECE_MOVED', { pieceId: pid, path: path, via: o.via === 'teleport' ? 'teleport' : 'walk', from: from, to: dest, seatId: actor });
      rt.ctx.tile = dest; rt.ctx.steps = path.length - 1;
      if (!o.fire) return;
      // 執行順序：經過的格子依序（第一格最先）→ 停下的那格。堆疊是後進先出，所以先疊「停下」、再從最後一格經過的往回疊。
      var steps = path.length - 1;
      rt.fire('pieceEnter', { actor: actor, piece: pid, tile: dest, steps: steps, mode: 'land', tileType: tdef(dest).type, district: tdef(dest).districtId || null });
      if (o.via !== 'teleport') for (var j = path.length - 2; j >= 1; j--) rt.fire('pieceEnter', { actor: actor, piece: pid, tile: path[j], steps: steps, mode: 'pass', tileType: tdef(path[j]).type, district: tdef(path[j]).districtId || null });
    };

    // ── 骰子 ──
    rt.roll = function (dieId, n, bonus) {
      writable();
      var D = has(C.dice, dieId) ? C.dice[dieId] : { id: dieId, sides: 6, weights: null };
      var r = rt.rng('dice'), vals = [], sum = 0;
      for (var i = 0; i < n; i++) { var v = r.roll(int(D.sides) || 6, Array.isArray(D.weights) && D.weights.length ? D.weights : null); vals.push(v); sum += v; }
      sum += int(bonus);
      var dbl = n >= 2 && vals.every(function (v) { return v === vals[0]; });
      rt.ctx.dice = vals; rt.ctx.sum = sum; rt.ctx.doubles = dbl;
      S.dice = { seatId: rt.ctx.actor || null, values: vals, sum: sum, die: D.id };
      rt.emit('DICE_ROLLED', { seatId: rt.ctx.actor || null, dice: vals.map(function (v) { return { die: D.id, value: v }; }), sum: sum, doubles: dbl });
      rt.fire('diceRolled', { actor: rt.ctx.actor || null, dice: vals, sum: sum, doubles: dbl, match: dbl ? 'doubles' : 'any' });
    };

    // ── 回合 ──
    rt.seatMark = function (seat, k, n) { writable(); if (has(S.seats, seat)) S.seats[seat][k] = Math.min(9, (S.seats[seat][k] | 0) + int(n)); };
    rt.phaseGo = function (ph) {
      writable();
      if (!has(C.phaseById, ph) || S.phase === ph) return;
      S.phase = ph;
      rt.emit('PHASE_CHANGED', { phase: ph, seatId: activeSeat() });
    };
    rt.endTurn = function () {
      writable();
      if (S.over || S.ending) return;
      S.ending = true;
      var who = activeSeat();
      // 放在堆疊最底下：手上還沒跑完的效果先跑完，再跑「某人結束回合」的規則，最後才換人
      var made = rt.fire('turnEnd', { actor: who }, 'collect') || [];
      stack.unshift({ sys: 'advance', from: who, ctx: {}, loops: [], d: 0 });
      for (var i = made.length - 1; i >= 0; i--) stack.splice(1, 0, made[i]);
    };
    rt.seatOut = function (seat, release) {
      writable();
      if (!has(S.seats, seat) || S.seats[seat].out) return;
      S.seats[seat].out = true;
      if (release) C.tiles.forEach(function (t) { var st = S.tiles[t.tileId]; if (st.owner === seat) { st.owner = null; st.level = 0; st.built = false; st.asset = t.state && t.state.asset || null; rt.emit('TILE_OWNER_CHANGED', { tileId: t.tileId, owner: null, from: seat }); rt.emit('TILE_LEVEL_CHANGED', { tileId: t.tileId, from: -1, to: 0 }); } });
      var pid = S.seats[seat].piece;
      if (pid && has(S.pieces, pid)) { delete S.pieces[pid]; rt.emit('PIECE_REMOVED', { pieceId: pid }); }
      rt.emit('SEAT_OUT', { seatId: seat });
      rt.fire('seatOut', { seat: seat });
      if (alive().length === 0) rt.end([], '全部出局');
      // 輪到的人出局：等這次的效果跑完，settle 發現他沒有合法行動就會自動換人
    };
    rt.log = function (text, vis) {
      writable();
      rt.emit('LOG', { text: rt.fmt(text, vis === 'public' ? 'public' : rt.ctx.actor), seatId: rt.ctx.actor || null }, vis === 'actor' && rt.ctx.actor ? 'seat:' + rt.ctx.actor : vis === 'god' ? 'god' : 'public');
    };
    rt.fx = function (type, payload) { writable(); rt.emit(type, payload); };

    // ── 計時 ──
    rt.timerAdd = function (id, count, unit) {
      writable();
      S.timers = S.timers.filter(function (t) { return t.id !== id; });
      S.timers.push({ id: String(id).slice(0, 48), left: Math.max(1, int(count)), unit: unit === 'turn' ? 'turn' : 'round', owner: rt.ctx.actor || null });
      rt.emit('TIMER_SET', { id: id, left: count, unit: unit });
    };
    rt.timerCancel = function (id) { writable(); S.timers = S.timers.filter(function (t) { return t.id !== id; }); };
    rt.delay = function (node, until) {
      writable();
      var f = rt.frame, to = f && C.ruleById[f.r] && C.ruleById[f.r].edges[node.id] ? C.ruleById[f.r].edges[node.id].later : null;
      if (!to) return;
      if (S.delays.length >= 64) throw budget('CREATE_CAP', where());
      S.delays.push({ until: until, frame: { r: f.r, n: to, ctx: clone(rt.ctx), loops: [], d: 0 } });
    };
    function tick(unit) {
      // 回合／輪的邊界：修正值與計時器倒數；到了就觸發
      S.mods = S.mods.filter(function (m) {
        if (m.left == null || (unit === 'round' ? m.until !== 'rounds' : m.until !== 'turns')) return true;
        m.left--;
        if (m.left > 0) return true;
        rt.emit('MOD_REMOVED', { id: m.id }); return false;
      });
      var due = [];
      S.timers = S.timers.filter(function (t) { if (t.unit !== unit) return true; t.left--; if (t.left > 0) return true; due.push(t); return false; });
      due.forEach(function (t) { rt.emit('TIMER_FIRED', { id: t.id }); rt.fire('timer', { timer: t.id, owner: t.owner }); });
    }
    function runDelays(until) {
      var keep = [], go = [];
      S.delays.forEach(function (d) { (d.until === until ? go : keep).push(d); });
      S.delays = keep;
      for (var i = go.length - 1; i >= 0; i--) push(go[i].frame);
    }

    // ── 勝負 ──
    function scores() { var out = {}; S.order.forEach(function (s) { out[s] = netWorth(s); }); return out; }
    rt.end = function (winners, reason) {
      writable();
      if (S.over) return;
      S.over = { winners: (winners || []).filter(function (w, i, a) { return has(S.seats, w) && a.indexOf(w) === i; }), scores: scores(), reason: String(reason || '').slice(0, 80) || '對局結束' };
      stack.length = 0;
      S.pending = null;
    };
    rt.rank = function (byExpr, reason) {
      writable();
      var best = null, win = [], sc = {}, save = rt.ctx.it;
      S.order.forEach(function (s) {
        rt.ctx.it = s;
        var v = int(ev(byExpr)); sc[s] = v;
        if (S.seats[s].out) return;
        if (best === null || v > best) { best = v; win = [s]; } else if (v === best) win.push(s);
      });
      rt.ctx.it = save;
      rt.end(win, reason);
      if (S.over) S.over.scores = sc;
    };
    rt.score = function (rows, into) {
      writable();
      var table = [], save = rt.ctx.it;
      S.order.forEach(function (s) {
        rt.ctx.it = s;
        var line = { seatId: s, rows: [], total: 0 };
        (rows || []).slice(0, 16).forEach(function (r) { var v = int(ev(r.expr)); line.rows.push({ label: String(r.label || '').slice(0, 40), value: v }); line.total += v; });
        table.push(line);
        rt.varSet('seat', s, into, line.total);
      });
      rt.ctx.it = save;
      rt.emit('SCORE_TABLE', { table: table });
    };
    rt.checks = function () {
      if (S.over) return;
      if (alive().length <= 1 && S.order.length > 1) rt.end(alive(), '只剩一位');
    };

    // ── 文字（只認白名單的 {佔位}；看不到的牌只寫「一張牌」） ──
    function nameOf(n) { return isObj(n) ? String(n['zh-Hant'] || n.en || '') : String(n || ''); }
    rt.nameOf = nameOf;
    function cardVisible(k, audience) {
      var at = findCard(k);
      if (!at) return audience === 'god';
      return zoneVisibleTo(at.zone, at.part, audience) || (C.zones[at.zone].visibility === 'topOnly' && at.at === 0);
    }
    rt.display = function (id, audience) {
      var kind = kindOf(id);
      if (kind === 'tile') return nameOf(tdef(id).name) || id;
      if (kind === 'seat') return S.seats[id].name || id;
      if (kind === 'card') return cardVisible(id, audience || 'public') ? nameOf(cardDef(id).name) : '一張牌';
      if (kind === 'piece') return '棋子';
      return id == null ? '' : String(id);
    };
    rt.fmt = function (text, audience) {
      return String(text || '').slice(0, L.text).replace(/\{(actor|tile|card|target|amount|sum|value|picked|seat|short|paid|it|index|round)\}/g, function (m, k) {
        var v = has(rt.ctx, k) ? rt.ctx[k] : null;
        if (typeof v === 'number') return String(v);
        return rt.display(v, audience || 'public');
      });
    };

    // ── 觸發與堆疊 ──
    function push(f) {
      if (stack.length >= 256) throw budget('DEPTH', where());
      stack.push(f);
    }
    rt.push = push;
    /** 事件 → 符合的規則各一個活化，疊在堆疊最上面（priority 大的最先跑）。how＝'collect' 時只回傳不疊。 */
    rt.fire = function (kind, evd, how) {
      if (S.over || mode === 'pure') return [];
      var list = C.byEvent[kind];
      if (!list || !list.length) return [];
      var parentD = rt.frame ? rt.frame.d || 0 : 0, frames = [];
      list.forEach(function (R) {
        var P = R.tnode.params || {};
        if (R.tdef.match ? !R.tdef.match(P, evd, R) : !defaultMatch(R, P, evd)) return;
        if (!onceOk(R)) return;
        frames.push(R);
      });
      if (!frames.length) return [];
      var made = frames.map(function (R) {
        if (parentD + 1 > L.depth) throw budget('CHAIN_DEPTH', R.id + '/' + R.trigger);
        reentry[R.id] = (reentry[R.id] || 0) + 1;
        if (reentry[R.id] > L.reentry) throw budget('RULE_REENTRY', R.id + '/' + R.trigger);
        markOnce(R);
        S.stats.fires[R.id] = (S.stats.fires[R.id] || 0) + 1;
        var cx = {};
        Object.keys(R.tdef.provides).forEach(function (k) { if (has(evd, k)) cx[k] = clone(evd[k]); });
        if (!has(cx, 'actor') && rt.ctx.actor) cx.actor = rt.ctx.actor;
        return { r: R.id, n: (R.edges[R.trigger] || {}).then || null, ctx: cx, loops: [], d: parentD + 1 };
      });
      if (how === 'collect') return made;
      for (var i = made.length - 1; i >= 0; i--) push(made[i]);
      return made;
    };
    function defaultMatch(R, P, evd) {
      if (R.event === 'diceRolled') return !P.match || P.match === 'any' || P.match === evd.match;
      return true;
    }
    function onceOk(R) {
      if (R.once === 'none') return true;
      var f = has(S.fired, R.id) ? S.fired[R.id] : null;
      if (!f) return true;
      if (R.once === 'perGame') return false;
      if (R.once === 'perRound') return f.round !== S.round;
      if (R.once === 'perTurn') return f.turn !== S.turn;
      return true;
    }
    function markOnce(R) { if (R.once !== 'none') S.fired[R.id] = { turn: S.turn, round: S.round }; }
    rt.onceOk = onceOk;

    // ── 參數求值 ──
    function params(node, D) {
      var out = {}, raw = node.params || {};
      Object.keys(D.params).forEach(function (name) {
        var spec = D.params[name], given = has(raw, name) ? raw[name] : undefined;
        var v = given === undefined ? spec.def : given;
        switch (spec.k) {
          case 'int': out[name] = v === undefined ? 0 : num(v); break;
          case 'bool': out[name] = v === undefined ? false : truthy(ev(v)); break;
          case 'seat': case 'tile': case 'card': case 'piece': case 'id': case 'val': out[name] = v === undefined ? null : ev(v); break;
          case 'set': out[name] = v === undefined ? [] : set(v); break;
          case 'num': out[name] = v === undefined ? undefined : int(v); break;
          case 'raw': out[name] = v; break;
          default: out[name] = v;
        }
      });
      return out;
    }
    rt.params = params;

    // ── 選擇：建立請求 ──
    rt.request = function (kind, seat, node, Pm) {
      if (++choices > L.choices) throw budget('CHOICE_CAP', where());
      if (!seat || !has(S.seats, seat)) seat = activeSeat();
      var req = { kind: kind, seat: seat, prompt: rt.fmt(Pm.prompt, seat), promptPublic: rt.fmt(Pm.prompt, 'public') };
      if (kind === 'options') {
        req.options = [];
        (Array.isArray(Pm.options) ? Pm.options : []).slice(0, 16).forEach(function (o) {
          if (!o || typeof o.id !== 'string') return;
          if (has(o, 'if') && !truthy(ev(o.if))) return;
          req.options.push({ id: o.id, label: rt.fmt(o.label || o.id, seat) });
        });
        req.default = req.options.some(function (o) { return o.id === Pm.default; }) ? Pm.default : (req.options[0] || {}).id || null;
      } else if (kind === 'pick') {
        req.from = Pm.from.slice(0, 64); req.min = Math.max(0, int(Pm.min === undefined ? 1 : Pm.min)); req.max = Math.max(1, Math.min(16, int(Pm.max || 1)));
        req.labels = req.from.map(function (id) { return rt.display(id, seat); });
        req.default = Pm.default === 'none' && req.min === 0 ? null : req.from[0];
      } else if (kind === 'confirm') { req.yes = String(Pm.yes || '好').slice(0, 40); req.no = String(Pm.no || '不要').slice(0, 40); req.default = Pm.default === 'yes' ? 'yes' : 'no'; }
      else if (kind === 'number') {
        var step = Math.max(1, int(Pm.step || 1)), mn = int(Pm.min), mx = Math.max(mn, int(Pm.max));
        mx = mn + Math.floor((mx - mn) / step) * step;
        req.min = mn; req.max = mx; req.step = step; req.default = Math.max(mn, Math.min(mx, mn + Math.round((int(Pm.default) - mn) / step) * step));
      }
      return req;
    };

    // ── 執行 ──
    function edgeOf(rid, nid, port) { var R = C.ruleById[rid]; return R && has(R.edges, nid) && has(R.edges[nid], port) ? R.edges[nid][port] : null; }
    function edge(f, port) { return edgeOf(f.r, f.n, port); }
    function step() {
      var f = stack[stack.length - 1];
      rt.frame = f; rt.ctx = f.ctx;
      if (f.sys) { stack.pop(); sysFrame(f); return; }
      if (f.n == null) {
        if (!f.loops.length) { stack.pop(); return; }
        var Lp = f.loops[f.loops.length - 1];
        Lp.i++;
        return loopNext(f, Lp);
      }
      var R = C.ruleById[f.r], node = R && R.nodes[f.n], D = node && N.get(node.type);
      if (!D) { stack.pop(); return; }
      charge(D.cost || 1);
      if (D.family === 'loop' && !D.isBreak) {
        var Pm = params(node, D), max = Math.min(L.loopHard, int(Pm.max || L.loop));
        var items = D.whileLoop ? null : (D.items(rt, Pm) || []);
        if (items && items.length > max) throw budget('LOOP_CAP', f.r + '/' + f.n);
        var fr = { n: f.n, items: items, i: 0, max: max, w: !!D.whileLoop };
        f.loops.push(fr);
        return loopNext(f, fr);
      }
      if (D.isBreak) {
        if (!f.loops.length) { f.n = null; return; }
        var lb = f.loops.pop(); f.n = edgeOf(f.r, lb.n, 'done'); return;
      }
      var out = D.run(rt, params(node, D), node);
      if (out && typeof out === 'object' && out.wait) { suspend(f, out.wait); return; }
      f.n = out == null ? null : edge(f, out);
    }
    function loopNext(f, Lp) {
      var R = C.ruleById[f.r], node = R.nodes[Lp.n];
      var go;
      if (Lp.w) {
        if (Lp.i >= Lp.max) { if (truthy(ev(node.params.cond))) throw budget('LOOP_CAP', f.r + '/' + Lp.n); go = false; }
        else go = truthy(ev(node.params.cond));
      } else go = Lp.i < Lp.items.length;
      if (Lp.i > 0) charge(1);
      if (!go) { f.loops.pop(); f.n = edgeOf(f.r, Lp.n, 'done'); return; }
      f.ctx.it = Lp.w ? Lp.i : Lp.items[Lp.i]; f.ctx.index = Lp.i;
      f.n = edgeOf(f.r, Lp.n, 'body');
    }
    function suspend(f, req) {
      req.stack = clone(stack);
      req.at = { r: f.r, n: f.n };
      S.pending = req;
      stack.length = 0;
      rt.emit('CHOICE_REQUESTED', { seatId: req.seat, kind: req.kind, prompt: req.promptPublic });
      var priv = { seatId: req.seat, kind: req.kind, prompt: req.prompt };
      if (req.options) priv.options = req.options; if (req.from) { priv.from = req.from; priv.labels = req.labels; }
      rt.emit('CHOICE_OPTIONS', priv, 'seat:' + req.seat);
    }
    /** 系統框：回合流程 */
    function sysFrame(f) {
      if (S.over) return;
      if (f.sys === 'advance') {
        S.ending = false;
        rt.emit('TURN_ENDED', { seatId: f.from, round: S.round });
        var who = f.from, me = has(S.seats, who) ? S.seats[who] : null, i = S.active, n = S.order.length, wrapped = false;
        if (me && !me.out && me.extra > 0) me.extra--;
        else {
          var guard = 0;
          do { i = (i + 1) % n; if (i === 0) wrapped = true; guard++; } while (S.seats[S.order[i]].out && guard <= n);
          if (guard > n) { rt.end([], '全部出局'); return; }
        }
        // 執行順序：回合計時 → 延遲到回合結束的 → （一輪結束時）每輪結束的規則 → 延遲到一輪結束的 → 換人／新的一輪
        push(wrapped ? { sys: 'round', idx: i, ctx: {}, loops: [], d: 0 } : { sys: 'start', idx: i, ctx: {}, loops: [], d: 0 });
        if (wrapped) { runDelays('endOfRound'); rt.ctx = { round: S.round }; rt.fire('roundEnd', { round: S.round }); }
        runDelays('endOfTurn');
        tick('turn');
        return;
      }
      if (f.sys === 'round') {
        S.round++;
        if (S.round > int(C.P.manifest.maxRounds)) { S.round--; rt.rank({ eval: ['netWorth', { ctx: 'it' }] }, '已達最多回合數，比較總資產'); return; }
        rt.emit('ROUND_STARTED', { round: S.round });
        push({ sys: 'start', idx: f.idx, ctx: {}, loops: [], d: 0 });
        rt.ctx = { round: S.round };
        rt.fire('roundStart', { round: S.round });
        tick('round');
        return;
      }
      if (f.sys === 'start') {
        S.active = f.idx; S.turn++;
        S.phase = (C.phases[0] || { id: 'main' }).id;
        var s = S.order[S.active], seat = S.seats[s];
        if (seat.skip > 0) {
          seat.skip--;
          rt.emit('TURN_SKIPPED', { seatId: s });
          S.stall++;
          if (S.stall > L.stall) { rt.end([], 'stalled'); return; }
          S.ending = true;
          push({ sys: 'advance', from: s, ctx: {}, loops: [], d: 0 });
          return;
        }
        runDelays('nextTurn');
        rt.emit('TURN_BEGAN', { seatId: s, round: S.round, phase: S.phase });
        rt.ctx = { actor: s };
        rt.fire('turnStart', { actor: s });
      }
    }
    rt.drain = function () {
      var guard = 0;
      while (stack.length && !S.over && !S.pending) {
        if (++guard > 200000) throw budget('STEP_CAP', where());
        step();
      }
      if (S.over) { stack.length = 0; S.pending = null; }
    };
    /** 選擇的回答 → 接回堆疊 */
    rt.resume = function (answer) {
      var req = S.pending;
      S.pending = null;
      var st = clone(req.stack);
      st.forEach(function (f) { stack.push(f); });
      var f = stack[stack.length - 1];
      rt.frame = f; rt.ctx = f.ctx;
      var port;
      if (req.kind === 'options') { f.ctx.picked = answer.c; port = answer.c; }
      else if (req.kind === 'pick') {
        var all = Array.isArray(answer.picked) ? answer.picked : (answer.c ? [answer.c] : []);
        f.ctx.pickedAll = all.slice(); f.ctx.picked = all[0] || null; port = all.length ? 'next' : 'none';
      } else if (req.kind === 'confirm') { f.ctx.answer = answer.c === 'yes'; port = f.ctx.answer ? 'yes' : 'no'; }
      else { f.ctx.amount = int(answer.value); port = 'next'; }
      rt.emit('CHOICE_MADE', { seatId: req.seat, kind: req.kind });
      f.n = edge(f, port);
    };
    /** 一個 on.action 規則開始 */
    rt.start = function (R, actor, target) {
      var cx = { actor: actor };
      if (target != null) cx.target = target;
      reentry[R.id] = (reentry[R.id] || 0) + 1;
      markOnce(R);
      S.stats.fires[R.id] = (S.stats.fires[R.id] || 0) + 1;
      push({ r: R.id, n: (R.edges[R.trigger] || {}).then || null, ctx: cx, loops: [], d: 0 });
    };
    /** 自動結束的回合各算一次「行動」：同規則重入、選擇數、開局步數的計數歸零（引擎的步數上限照算） */
    rt.resetCounters = function () { reentry = {}; choices = 0; steps = 0; };
    rt.fireRoot = function (kind, evd) { rt.frame = null; rt.ctx = {}; rt.fire(kind, evd); };
    return rt;
  }

  // ───────── 合法行動 ─────────
  /** 預覽：從某個節點往下走（只算確定的部分：條件照實際狀態判斷，遇到選擇、隨機、迴圈就停），
   *  估計這一步對 actor 的資源、總資產、手牌數的影響。純函式。給 AI 與測試室的「條件預覽」用。 */
  function preview(rt, rid, start, cx, extra) {
    var C = rt.C, R = C.ruleById[rid], out = { res: {}, worth: 0, asset: 0, cards: 0, moves: 0, env: 0, open: false };
    if (extra) Object.keys(extra).forEach(function (k) { out.res[k] = (out.res[k] || 0) + extra[k]; });
    var save = rt.ctx, saveViewer = rt.viewer; rt.ctx = clone(cx);
    var actor = rt.ctx.actor, n = start, guard = 0;
    rt.viewer = actor || 'spectator';
    try {
      while (n && R && guard++ < 32) {
        var node = R.nodes[n], D = node && N.get(node.type);
        if (!D) break;
        var Pm = rt.params(node, D), port = 'next';
        if (D.family === 'condition') port = D.run(rt, Pm, node);
        else if (node.type === 'res.pay') {
          var have = rt.resGet(Pm.from, Pm.res) + (Pm.from === actor ? (out.res[Pm.res] || 0) : 0), amt = Math.max(0, Pm.amount), paid = Math.min(Math.max(0, have), amt);
          if (Pm.onShort !== 'allIn' && have < amt) port = 'fail';
          else { if (Pm.from === actor) out.res[Pm.res] = (out.res[Pm.res] || 0) - paid; if (Pm.to === actor && Pm.from !== actor) out.res[Pm.res] = (out.res[Pm.res] || 0) + paid; if (paid < amt) port = 'short'; }
        } else if (node.type === 'res.add' || node.type === 'item.give') { var rs = node.type === 'res.add' ? Pm.res : Pm.item, am = node.type === 'res.add' ? Pm.amount : Pm.n; if (Pm.seat === actor) out.res[rs] = (out.res[rs] || 0) + am; }
        else if (node.type === 'tile.setOwner') { var v = rt.prop(Pm.tile, 'value') || 0, was = rt.prop(Pm.tile, 'owner'); if (Pm.seat === actor && was !== actor) out.asset += v; else if (was === actor && Pm.seat !== actor) out.asset -= v; rt.ctx.tile = Pm.tile; }
        else if (node.type === 'tile.build' || node.type === 'tile.setLevel') {
          var cur = rt.prop(Pm.tile, 'level') || 0, mx = rt.prop(Pm.tile, 'maxLevel') || 10, bu = rt.tileStat(Pm.tile, 'build');
          var to = node.type === 'tile.build' ? Math.max(cur, Math.max(1, Pm.level)) : (Pm.mode === 'set' ? Pm.value : cur + Pm.value);
          to = Math.max(0, Math.min(mx, to));
          if (rt.prop(Pm.tile, 'owner') === actor) out.asset += (to - cur) * bu;
        } else if (node.type === 'card.draw' || node.type === 'zone.deal') { if (Pm.seat === actor || node.type === 'zone.deal') out.cards += Math.max(0, Pm.n); }
        else if (node.type === 'piece.move') { out.moves++; out.open = true; break; }
        else if (node.type === 'env.set' || node.type === 'mod.add') out.env++;
        else if (D.family === 'variable' || D.family === 'visual' || node.type === 'log.write' || node.type === 'phase.go' || node.type === 'card.play' || node.type === 'card.move') { /* 不影響估計 */ }
        else { out.open = true; break; }
        n = port == null ? null : (R.edges[n] && has(R.edges[n], port) ? R.edges[n][port] : null);
      }
    } catch (e) { out.open = true; }
    rt.ctx = save; rt.viewer = saveViewer;
    var prim = C.primary;
    out.worth = (prim ? (out.res[prim] || 0) : 0) + out.asset;
    return out;
  }
  function actionCost(rt, R) {
    var c = (R.tnode.params || {}).cost;
    return Array.isArray(c) ? c.slice(0, 8).map(function (x) { return { res: x && x.res, amount: Math.max(0, int(rt.ev(x && x.amount))) }; }).filter(function (x) { return has(rt.C.res, x.res); }) : [];
  }
  function affordable(rt, seat, cost) { return cost.every(function (c) { return rt.resGet(seat, c.res) >= c.amount; }); }
  function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 40); }
  function isWorkCap(e) { return e instanceof E.BudgetError && String(e.reason || '').indexOf('WORK_CAP') === 0; }
  /** strict：在 settle 裡用——工作量超過上限就丟出去（行動回滾／開局失敗），不要默默當成「沒有行動」而一直自動結束回合 */
  function legalFor(C, S, seat, strict) {
    if (S.over) return [];
    var rt = runtime(C, S, null, 'pure');
    if (S.pending) {
      var q = S.pending;
      if (q.seat !== seat) return [];
      var top = q.stack[q.stack.length - 1];
      rt.ctx = top ? top.ctx : {};
      var out = [];
      var R0 = top ? C.ruleById[top.r] : null;
      function hint(port, add) { if (!R0) return undefined; var to = R0.edges[top.n] && has(R0.edges[top.n], port) ? R0.edges[top.n][port] : null; var cx = Object.assign(clone(top.ctx), add || {}); return compact(preview(rt, top.r, to, cx)); }
      if (q.kind === 'options') q.options.forEach(function (o) { out.push({ legalActionId: 'opt_' + slug(o.id), type: N.CHOOSE, payload: { c: o.id }, label: o.label, isDefault: o.id === q.default, group: '選擇', hint: hint(o.id, { picked: o.id }) }); });
      else if (q.kind === 'confirm') { out.push({ legalActionId: 'yes', type: N.CHOOSE, payload: { c: 'yes' }, label: q.yes, isDefault: q.default === 'yes', group: '選擇', hint: hint('yes', { answer: true }) }); out.push({ legalActionId: 'no', type: N.CHOOSE, payload: { c: 'no' }, label: q.no, isDefault: q.default !== 'yes', group: '選擇', hint: hint('no', { answer: false }) }); }
      else if (q.kind === 'pick') {
        if (q.max <= 1) {
          q.from.forEach(function (id, i) { var kind = rt.kindOf(id); out.push({ legalActionId: 'pick_' + slug(id), type: N.CHOOSE, payload: { c: id }, label: q.labels[i], isDefault: id === q.default, target: kind ? { kind: kind === 'tile' ? 'tile' : kind, id: id } : undefined, group: '選擇', hint: hint('next', { picked: id, pickedAll: [id] }) }); });
          if (q.min === 0) out.push({ legalActionId: 'pick_none', type: N.CHOOSE, payload: { c: null }, label: '都不要', isDefault: q.default == null, group: '選擇' });
        } else out.push({ legalActionId: 'pick', type: N.CHOOSE, payload: {}, label: q.prompt, input: { kind: 'pick', from: q.from.slice(), min: q.min, max: Math.min(q.max, q.from.length), default: q.from.slice(0, Math.max(q.min, 0)) }, isDefault: true, group: '選擇' });
      } else if (q.kind === 'number') out.push({ legalActionId: 'num', type: N.CHOOSE, payload: {}, label: q.prompt, input: { kind: 'int', min: q.min, max: q.max, step: q.step, default: q.default }, isDefault: true, group: '選擇' });
      return out.map(function (a) { if (a.target === undefined) delete a.target; if (a.hint === undefined) delete a.hint; return a; });
    }
    if (rt.activeSeat() !== seat || !has(S.seats, seat) || S.seats[seat].out) return [];
    var list = [], capped = null;
    C.actions.forEach(function (R) {
      if (capped) return;
      try { oneAction(R); } catch (e) { if (!isWorkCap(e)) throw e; capped = e; }
    });
    if (capped && strict) throw capped;
    function oneAction(R) {
      var P = R.tnode.params || {};
      if (Array.isArray(P.phases) && P.phases.length && P.phases.indexOf(S.phase) < 0) return;
      if (!rt.onceOk(R)) return;
      rt.ctx = { actor: seat };
      if (P.enabledIf !== undefined && P.enabledIf !== null && !truthyV(rt.ev(P.enabledIf))) return;
      var tg = isObj(P.target) ? P.target : null, targets = [null];
      if (tg && tg.kind && tg.kind !== 'none') targets = rt.set(tg.from);
      targets.slice(0, 64).forEach(function (t) {
        rt.ctx = { actor: seat };
        if (t !== null) rt.ctx.target = t;
        if (t !== null && P.targetIf !== undefined && P.targetIf !== null && !truthyV(rt.ev(P.targetIf))) return;
        var cost = actionCost(rt, R);
        if (!affordable(rt, seat, cost)) return;
        var id = slug(P.actionId || R.id) + (t !== null ? '_' + slug(t) : '');
        var label = String(P.label || P.actionId || R.name).slice(0, 80).replace(/\{target\}/g, t !== null ? rt.display(t, seat) : '');
        var la = { legalActionId: id, type: P.type || 'ACT', payload: { r: R.id, t: t }, label: label, group: P.group || undefined, cost: cost.length ? cost : undefined };
        if (t !== null) la.target = { kind: rt.kindOf(t) || 'zone', id: t };
        var costRes = {}; cost.forEach(function (c) { costRes[c.res] = (costRes[c.res] || 0) - c.amount; });
        la.hint = compact(preview(rt, R.id, (R.edges[R.trigger] || {}).then || null, rt.ctx, costRes));
        if (P.isDefault) la.isDefault = true;
        Object.keys(la).forEach(function (k) { if (la[k] === undefined) delete la[k]; });
        list.push(la);
      });
    }
    if (list.length && !list.some(function (a) { return a.isDefault; })) list[list.length - 1].isDefault = true;
    return list;
  }
  /** 預覽縮成給合法行動帶的小物件（只有數字，沒有任何 id） */
  function compact(pv) {
    var o = { worth: pv.worth, asset: pv.asset };
    Object.keys(pv.res).forEach(function (k) { if (pv.res[k]) o[k] = pv.res[k]; });
    if (pv.cards) o.cards = pv.cards; if (pv.moves) o.moves = pv.moves; if (pv.env) o.env = pv.env; if (pv.open) o.open = 1;
    return o;
  }
  function truthyV(v) { return v === true || (typeof v === 'number' && v !== 0) || (typeof v === 'string' && v.length > 0); }

  /** 跑完之後：沒有人能做決定就自動結束回合；超過上限就平局 */
  function settle(C, S, rt) {
    var guard = 0;
    while (!S.over && !S.pending) {
      var who = rt.activeSeat();
      if (who && legalFor(C, S, who, true).length) return;
      if (++guard > L.stall || ++S.stall > L.stall) { rt.end([], 'stalled'); return; }
      rt.frame = null; rt.ctx = { actor: who };
      rt.resetCounters();
      rt.endTurn();
      rt.drain();
    }
  }

  // ───────── 轉接器 ─────────
  function prepare(project) {
    var Vd = V();
    if (Vd && typeof Vd.project === 'function') {
      var r = Vd.project(project);
      if (!r.ok) { var e = fail('PROJECT_INVALID', r.errors.slice(0, 3).map(function (x) { return x.path + '：' + x.msg; }).join('；')); e.errors = r.errors; throw e; }
      return r.project;
    }
    return clone(project);
  }
  function manifestOf(project, C) {
    C = C || compile(project);
    var M = project.manifest || {};
    var dice = (project.dice || []).some(function (d) { return Array.isArray(d.weights) && d.weights.length; }) ? 'weighted' : ((project.dice || []).length ? 'uniform' : 'none');
    return {
      id: M.id, name: M.name, nameEn: M.nameEn || '', category: M.category || 'economy', minSeats: project.seats.min, maxSeats: project.seats.max,
      rulesVersion: M.id + '@' + C.hash.slice(0, 8), gameVersion: M.gameVersion || '1.0.0', actionTypes: C.actionTypes.slice(),
      estMinutes: M.estMinutes || [20, 40], difficulty: M.difficulty || 2, publicInfo: M.publicInfo || [], privateInfo: M.privateInfo || [],
      voice: false, ai: true, aiLevel: M.aiLevel || 'L3', dice: dice, secretTurns: false, maxActions: Math.min(E.LIMITS.maxActions, int(M.maxActions) || 4000),
      direction: M.direction || 'custom', projectHash: C.hash
    };
  }
  function nameOf(n) { return isObj(n) ? String(n['zh-Hant'] || n.en || '') : String(n || ''); }

  function adapter(project, opts) {
    var P = prepare(project), C = compile(P), M = manifestOf(P, C);
    opts = opts || {};
    function setup(cfg, rng, emit) {
      var seats = cfg.seats, S = {
        v: 1, round: 1, turn: 1, active: 0, order: seats.map(function (s) { return s.seatId; }), phase: (C.phases[0] || { id: 'main' }).id,
        seats: {}, res: {}, vars: { game: {}, seat: {}, tile: {} }, tiles: {}, pieces: {}, zones: {}, cards: {}, env: {}, mods: [], timers: [], delays: [],
        fired: {}, pending: null, dice: null, over: null, stall: 0, seq: 0, ending: false, stats: { fires: {} }
      };
      var decl = (P.seats && P.seats.list) || [];
      function init0(D) { return D.init !== undefined ? clone(D.init) : (D.type === 'bool' ? false : D.type === 'list' ? [] : D.type === 'enum' ? (D.values || [])[0] || null : 0); }
      (P.variables || []).forEach(function (D) { if ((D.scope || 'game') === 'game') S.vars.game[D.id] = init0(D); });
      seats.forEach(function (s, i) {
        var d = decl[i] || {};
        S.seats[s.seatId] = { idx: i, name: String(s.name || d.name || s.seatId).slice(0, 24), color: d.color || null, team: d.team || null, out: false, skip: 0, extra: 0, piece: null };
        S.res[s.seatId] = {};
        (P.resources || []).forEach(function (r) { S.res[s.seatId][r.id] = int(r.init); });
        S.vars.seat[s.seatId] = {};
        (P.variables || []).forEach(function (D) { if (D.scope === 'seat') S.vars.seat[s.seatId][D.id] = init0(D); });
      });
      C.tiles.forEach(function (t) {
        var st0 = t.state || {};
        S.tiles[t.tileId] = { owner: t.owner && has(S.seats, t.owner) ? t.owner : null, level: Math.max(0, Math.min(int(t.maxLevel || 10), int(t.level))), built: !!st0.built, asset: st0.asset || null, revealed: st0.revealed !== false, flags: isObj(st0.flags) ? clone(st0.flags) : {} };
      });
      var seatPieces = (P.pieces || []).filter(function (pc) { return pc.owner === 'seat'; });
      S.order.forEach(function (sid, i) {
        var pd = seatPieces.length ? seatPieces[i % seatPieces.length] : { id: 'pawn', kind: 'token', assetRef: 'pawn:cat' };
        var pid = 'p_' + sid;
        S.pieces[pid] = { owner: sid, tile: C.start, kind: pd.kind || 'token', asset: pd.assetRef || null, def: pd.id };
        S.seats[sid].piece = pid;
      });
      (P.zones || []).forEach(function (z) {
        if (z.owner === 'perSeat') { S.zones[z.id] = {}; S.order.forEach(function (sid) { S.zones[z.id][sid] = []; }); }
        else S.zones[z.id] = { shared: [] };
      });
      var deck = (P.zones || []).filter(function (z) { return z.kind === 'deck' && z.owner !== 'perSeat'; })[0], kn = 0;
      if (deck) {
        (P.cards || []).forEach(function (c) { var n = Math.max(0, Math.min(64, int(c.count === undefined ? 1 : c.count))); for (var i = 0; i < n; i++) { var k = 'k' + (++kn); S.cards[k] = c.id; S.zones[deck.id].shared.push(k); } });
        rng.stream('shuffle').shuffle(S.zones[deck.id].shared);
      }
      var env = P.env || {};
      N.ENV_KEYS.forEach(function (k) { S.env[k] = has(env, k) ? env[k] : null; });
      var rt = runtime(C, S, null, 'setup', rng, emit);
      Object.keys(S.pieces).sort().forEach(function (pid) { emit('PIECE_SPAWNED', { pieceId: pid, assetRef: S.pieces[pid].asset, tileId: S.pieces[pid].tile, owner: S.pieces[pid].owner }); });
      rt.fireRoot('gameStart', {});
      rt.drain();
      if (!S.over && !S.pending) {
        // 第一輪：第一位玩家的回合開始
        rt.emit('ROUND_STARTED', { round: 1 });
        rt.push({ sys: 'start', idx: 0, ctx: {}, loops: [], d: 0 });
        rt.fireRoot('roundStart', { round: 1 });
        S.turn = 0;
        rt.drain();
      }
      settle(C, S, rt);
      return S;
    }
    function apply(S, action, ctx) {
      var rt = runtime(C, S, ctx, 'apply');
      var seat = action.seatId, pl = action.payload || {};
      if (S.pending) {
        if (S.pending.seat !== seat) throw fail('WRONG_SEAT');
        rt.resume(action.type === N.CHOOSE ? pl : {});
      } else {
        var R = has(C.ruleById, pl.r) ? C.ruleById[pl.r] : null;
        if (!R || R.event !== 'action') throw fail('NO_RULE');
        rt.ctx = { actor: seat };
        if (pl.t != null) rt.ctx.target = pl.t;
        var cost = actionCost(rt, R);
        if (!affordable(rt, seat, cost)) throw fail('COST');
        S.stall = 0;
        cost.forEach(function (c) { if (c.amount) rt.resAdd(seat, c.res, -c.amount, 'cost'); });
        rt.start(R, seat, pl.t == null ? null : pl.t);
      }
      S.stall = 0;
      rt.drain();
      settle(C, S, rt);
    }
    function current(S) {
      if (S.over) return null;
      if (S.pending) return S.pending.seat;
      return S.order[S.active] || null;
    }
    function view(S, viewer) {
      var rt = runtime(C, S, null, 'pure');
      var god = viewer === 'god';
      var pub = {
        round: S.round, maxRounds: int(P.manifest.maxRounds), turn: S.over ? null : S.order[S.active], phase: S.phase, order: S.order.slice(),
        seats: {}, tiles: {}, env: clone(S.env), mods: S.mods.map(function (m) { return { id: m.id, scope: m.scope, of: m.of, stat: m.stat, op: m.op, value: m.value, until: m.until, left: m.left }; }),
        pieces: clone(S.pieces), zones: {}, dice: clone(S.dice), vars: {}, timers: S.timers.map(function (t) { return { id: t.id, left: t.left, unit: t.unit }; }),
        pending: S.pending ? { seat: S.pending.seat, kind: S.pending.kind, prompt: S.pending.promptPublic } : null,
        over: S.over ? clone(S.over) : null
      };
      S.order.forEach(function (sid) {
        var s = S.seats[sid], r = {};
        (P.resources || []).forEach(function (R) { if (R.visible !== 'owner') r[R.id] = S.res[sid][R.id]; });
        var sv = {};
        (P.variables || []).forEach(function (D) { if ((D.scope || 'game') === 'seat' && (D.visible || 'public') === 'public') sv[D.id] = rt.varGet('seat', sid, D.id); });
        pub.seats[sid] = { name: s.name, out: s.out, pos: s.piece && has(S.pieces, s.piece) ? S.pieces[s.piece].tile : null, piece: s.piece, hand: rt.prop(sid, 'handCount'), res: r, vars: sv, worth: rt.netWorth(sid), skip: s.skip };
      });
      C.tiles.forEach(function (t) {
        var st = S.tiles[t.tileId];
        pub.tiles[t.tileId] = { owner: st.owner, level: st.level, built: st.built, asset: st.asset || null, base: t.assetRef || null, plan: t.building || null, revealed: st.revealed !== false, flags: clone(st.flags),
          mods: S.mods.filter(function (m) { return (m.scope === 'tile' && m.of === t.tileId) || (m.scope === 'tileType' && m.of === t.type) || (m.scope === 'district' && m.of === t.districtId) || m.scope === 'global'; }).map(function (m) { return m.id; }),
          price: rt.tileStat(t.tileId, 'price'), rent: rt.tileStat(t.tileId, 'rent'), income: rt.tileStat(t.tileId, 'income'), build: rt.tileStat(t.tileId, 'build') };
      });
      (P.variables || []).forEach(function (D) { if ((D.scope || 'game') === 'game' && (D.visible || 'public') === 'public') pub.vars[D.id] = rt.varGet('game', null, D.id); });
      var priv = god ? { seats: {} } : undefined;
      (P.zones || []).forEach(function (Z) {
        var parts = S.zones[Z.id], names = Z.owner === 'perSeat' ? S.order : ['shared'];
        var zp = {};
        names.forEach(function (part) {
          var arr = parts[part] || [];
          var entry = { count: arr.length };
          if (Z.visibility === 'public') entry.cards = arr.map(cardPubOf);
          else if (Z.visibility === 'topOnly' && arr.length) entry.top = cardPubOf(arr[0]);
          zp[part] = entry;
          if (Z.visibility === 'owner' && Z.owner === 'perSeat') {
            if (god) { priv.seats[part] = priv.seats[part] || { zones: {} }; priv.seats[part].zones[Z.id] = arr.map(cardPubOf); }
            else if (viewer === part) { priv = priv || { zones: {} }; priv.zones = priv.zones || {}; priv.zones[Z.id] = arr.map(cardPubOf); }
          }
        });
        pub.zones[Z.id] = Z.owner === 'perSeat' ? zp : zp.shared;
      });
      if (typeof viewer === 'string' && has(S.seats, viewer)) {
        priv = priv || {};
        priv.zones = priv.zones || {};
        var ro = {};
        (P.resources || []).forEach(function (R) { if (R.visible === 'owner') ro[R.id] = S.res[viewer][R.id]; });
        priv.res = ro;
        var vo = {};
        (P.variables || []).forEach(function (D) { if ((D.scope || 'game') === 'seat' && D.visible === 'owner') vo[D.id] = rt.varGet('seat', viewer, D.id); });
        priv.vars = vo;
        if (S.pending && S.pending.seat === viewer) { var q = S.pending; priv.choice = { kind: q.kind, prompt: q.prompt, options: q.options || undefined, from: q.from || undefined, labels: q.labels || undefined, min: q.min, max: q.max, default: q.default }; }
      }
      if (god) { priv.pending = clone(S.pending); priv.stats = clone(S.stats); priv.cards = clone(S.cards); priv.res = clone(S.res); priv.delays = clone(S.delays); }
      return priv === undefined ? { public: pub } : { public: pub, private: priv };
      function cardPubOf(k) { var d = rt.cardDef(k); return { k: k, id: d ? d.id : null }; }
    }
    function secrets(S, viewer) {
      if (viewer === 'god') return [];
      var out = [];
      (P.zones || []).forEach(function (Z) {
        var parts = S.zones[Z.id];
        Object.keys(parts).forEach(function (part) {
          var arr = parts[part];
          arr.forEach(function (k, i) {
            var vis = Z.visibility === 'public' || (Z.visibility === 'owner' && Z.owner === 'perSeat' && part === viewer) || (Z.visibility === 'topOnly' && i === 0);
            if (!vis) out.push(JSON.stringify(k));
          });
        });
      });
      return out;
    }
    var ad = {
      manifest: M,
      setup: setup, current: current, legal: function (S, seat) { return legalFor(C, S, seat); }, apply: apply, view: view, secrets: secrets,
      phase: function (S) { return S.pending ? 'choice:' + S.pending.kind : S.phase; },
      isOver: function (S) { return !!S.over; },
      result: function (S) { return S.over ? { winners: S.over.winners.slice(), scores: clone(S.over.scores), reason: S.over.reason } : { winners: [], scores: {}, reason: '' }; },
      project: P, compiled: C
    };
    return ad;
  }

  /** 在某個狀態上算運算式（純函式） */
  function evaluate(C, S, expr, ctx) { var rt = runtime(C, S, null, 'pure'); rt.ctx = ctx || {}; return rt.ev(expr); }

  /** 向 BG.games 登錄（模板檔在載入時呼叫）。extra.mountTable 可以之後用 BG.games.attach 補。 */
  function register(project, extra) {
    var BG = req('BG', './bg-registry.js');
    if (!BG) throw fail('NO_REGISTRY', '要先載入 bg-registry.js');
    var ad = adapter(project), P = ad.project;
    extra = extra || {};
    return BG.games.register({
      manifest: ad.manifest, adapter: ad, source: 'project',
      seatNames: (P.seats.list || []).map(function (s) { return s.name; }),
      blurb: P.manifest.blurb || '', rules: (P.meta && Array.isArray(P.meta.howto) ? P.meta.howto : []).map(function (r) { return { title: String(r.title || ''), text: String(r.text || '') }; }),
      mountTable: typeof extra.mountTable === 'function' ? extra.mountTable : undefined,
      extra: { project: P, projectHash: ad.compiled.hash, templateId: P.meta && P.meta.templateId || null, archived: !!extra.archived }
    });
  }

  var API = { version: '1.0.0', compile: compile, preview: function (C, S, rid, start, cx) { return preview(runtime(C, S, null, 'pure'), rid, start, cx); }, adapter: adapter, manifestOf: function (p) { return manifestOf(prepare(p)); }, evaluate: evaluate, register: register, legalFor: legalFor, _runtime: runtime };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.BGRules = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

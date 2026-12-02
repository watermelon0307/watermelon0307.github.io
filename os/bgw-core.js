/* 餘溫・桌遊工坊 — 工坊的純邏輯（os/bgw-core.js）
 * 一般 <script> 載入後是 window.BGWorkshop（model／ops／history／locate／text／lab）；Node 可以 require（tools/boardgame-test/workshop.test.js）。
 * 不碰 DOM、不用 eval／new Function、不執行企劃裡的任何東西：企劃是純資料，規則一律交給 BGRules 解譯（節點白名單）。
 * 要先載入：bg-engine.js、bg-nodes.js、bg-validate.js、bg-rules.js（測試室的 AI 要 bg-ai.js）。
 *
 *   BGWorkshop.model    fromTemplate(tpl)、blank(name)、summary(p)、tile/card/rule/node 查詢、defaultParams(type, p)、gameIdFor(projectId, n)、asGame(p, id, name)
 *   BGWorkshop.ops      每一種編輯動作（直接改傳進來的企劃；不合法丟 { code, msg }）。畫面與測試走同一條路。
 *   BGWorkshop.history(project, { limit }) → { project, apply(label, fn), undo(), redo(), canUndo(), canRedo(), dirty(), markSaved(), version, peek() }
 *   BGWorkshop.locate(path) → { tab, ruleId, nodeId, cardId, tileId, field }       驗證錯誤的 path → 要跳到哪裡
 *   BGWorkshop.text     expr(e, p)、node(n, p)、blocks(rule, p)、port(name)、names(p)  給人讀的繁體中文（積木檢視）
 *   BGWorkshop.lab      start(p, cfg)、aiPick(match, seat, p, diff)、step(lab)、merge(reports)、registerVersions(store, rules, BG)
 */
(function (root) {
  'use strict';

  function req(name, file) { return root[name] || (typeof require === 'function' ? (function () { try { return require(file); } catch (e) { return null; } })() : null); }
  function N() { return req('BGNodes', './bg-nodes.js'); }
  function V() { return req('BGValidate', './bg-validate.js'); }
  function E() { return req('BGEngine', './bg-engine.js'); }
  function R() { return req('BGRules', './bg-rules.js'); }
  function AI() { return req('BGProjectAI', './bg-ai.js'); }
  var own = Object.prototype.hasOwnProperty;
  function has(o, k) { return !!o && typeof o === 'object' && own.call(o, k); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function fail(code, msg) { var e = new Error(msg); e.code = code; e.msg = msg; return e; }
  var ID = /^[a-z][a-z0-9_]{0,47}$/;
  var TYPE_ASSET = { START: 'tile:start', LAND: 'tile:land', SHOP: 'tile:shop', EVENT: 'tile:event', CHEST: 'tile:chest', STATION: 'tile:station', REST: 'tile:rest', PORTAL: 'tile:portal' };

  // ═════════════════════════════ 查詢 ═════════════════════════════
  function board(p) { return (p && p.boards && p.boards[0]) || null; }
  function tile(p, id) { var b = board(p); return b ? (b.tiles || []).filter(function (t) { return t.tileId === id; })[0] || null : null; }
  function card(p, id) { return (p.cards || []).filter(function (c) { return c.id === id; })[0] || null; }
  function rule(p, id) { return (p.rules || []).filter(function (r) { return r.id === id; })[0] || null; }
  function node(r, id) { return r ? (r.nodes || []).filter(function (n) { return n.id === id; })[0] || null : null; }
  function mustRule(p, id) { var r = rule(p, id); if (!r) throw fail('NO_RULE', '找不到這條規則'); return r; }
  function mustNode(r, id) { var n = node(r, id); if (!n) throw fail('NO_NODE', '找不到這個節點'); return n; }
  function freshId(prefix, taken) { for (var i = 1; i < 100000; i++) { var id = prefix + i; if (!taken[id]) return id; } throw fail('NO_ID', '名稱用完了'); }
  function taken(list, key) { var o = {}; (list || []).forEach(function (x) { if (x) o[x[key || 'id']] = 1; }); return o; }
  function nameOf(n) { return isObj(n) ? String(n['zh-Hant'] || n.en || '') : String(n == null ? '' : n); }

  // ═════════════════════════════ 企劃 ═════════════════════════════
  function fromTemplate(tpl) {
    var p = clone(tpl);
    p.meta = p.meta || {};
    p.meta.templateId = p.meta.templateId || (p.manifest && p.manifest.id) || null;
    p.meta.createdWith = 'warmth-workshop';
    return p;
  }
  /** 一份最小但「真的能玩」的空白企劃：16 格環形道路、擲骰前進、經過起點領錢、最後一輪比總資產。 */
  function blank(name) {
    var tiles = [];
    for (var i = 0; i < 16; i++) {
      var side = Math.floor(i / 4), k = i % 4, x = side === 0 ? k : side === 1 ? 4 : side === 2 ? 4 - k : 0, z = side === 0 ? 0 : side === 1 ? k : side === 2 ? 4 : 4 - k;
      var type = i === 0 ? 'START' : (i % 4 === 2 ? 'EVENT' : 'LAND');
      var id = 't' + (i < 10 ? '0' : '') + i, nx = 't' + ((i + 1) % 16 < 10 ? '0' : '') + ((i + 1) % 16);
      tiles.push({ tileId: id, type: type, position: { x: x, z: z, floor: 'f0', yaw: 0, zone: 'z0' }, adjacent: [{ to: nx, kind: 'road' }], ruleRef: 'tile:' + type, assetRef: TYPE_ASSET[type],
        name: type === 'START' ? '起點' : type === 'EVENT' ? '事件 ' + (i >> 2) : '空地 ' + i, props: type === 'START' ? { salary: 200 } : type === 'LAND' ? { price: 100 + i * 10, rent: [20 + i * 2], build: 50 } : {},
        level: 0, maxLevel: type === 'LAND' ? 10 : 0, state: { built: false, revealed: true, flags: {} } });
    }
    tiles[0].name = '起點';
    function lit(v) { return { lit: v }; }
    var A = { ctx: 'actor' };
    return {
      schemaVersion: 1,
      manifest: { id: 'my-game', name: String(name || '我的桌遊').slice(0, 40), category: 'workshop', direction: 'property', estMinutes: [15, 30], difficulty: 2, voice: false, aiLevel: 'L3', dice: 'uniform', maxRounds: 12, currency: 'coin', blurb: '' },
      seats: { min: 2, max: 4, list: [{ id: 's1', name: '玫瑰', color: '#C96A5A' }, { id: 's2', name: '黃銅', color: '#C9AE7C' }, { id: 's3', name: '鼠尾草', color: '#8FA487' }, { id: 's4', name: '夜藍', color: '#6E7FA8' }] },
      phases: [{ id: 'roll', name: '擲骰', actions: ['roll'] }, { id: 'act', name: '行動', actions: ['end'] }],
      resources: [{ id: 'coin', name: '金幣', icon: 'coin', init: 1000, min: 0, max: 999999, visible: 'public', kind: 'currency' }],
      variables: [], zones: [], dice: [{ id: 'd6', name: '六面骰', sides: 6, faces: ['1', '2', '3', '4', '5', '6'] }],
      rarities: [{ id: 'common', name: '平凡', color: '#BDB9A6', weight: 70 }], cards: [],
      pieces: [{ id: 'pawn_cat', name: '黑貓', kind: 'animal', assetRef: 'pawn:cat', owner: 'seat' }, { id: 'pawn_rabbit', name: '白兔', kind: 'animal', assetRef: 'pawn:rabbit', owner: 'seat' }],
      boards: [{ id: 'ring', name: '環形道路', shape: 'ring', floors: [{ id: 'f0', name: '地面', y: 0 }], districts: [], zones: [{ id: 'z0', floor: 'f0', bbox: [0, 0, 4, 4] }], tiles: tiles, portals: [], subBoards: [] }],
      env: { time: 'day', weather: 'clear', season: 'spring', options: { time: ['day', 'dusk', 'night'], weather: ['clear', 'rain', 'snow', 'fog'], season: ['spring', 'summer', 'autumn', 'winter'], festival: [] } },
      statuses: [],
      rules: [
        { id: 'r_roll', name: '擲骰前進', enabled: true, trigger: 'n1', priority: 0, once: 'none', timing: 'after',
          nodes: [{ id: 'n1', type: 'on.action', params: { actionId: 'roll', label: '擲骰', type: 'ROLL_DICE', phases: ['roll'], isDefault: 1 }, x: 0, y: 0 },
            { id: 'n2', type: 'rand.roll', params: { die: 'd6', n: 2 }, x: 0, y: 0 }, { id: 'n3', type: 'piece.move', params: { steps: { ctx: 'sum' } }, x: 0, y: 0 }, { id: 'n4', type: 'phase.go', params: { phase: 'act' }, x: 0, y: 0 }],
          edges: [{ from: 'n1', port: 'then', to: 'n2' }, { from: 'n2', port: 'next', to: 'n3' }, { from: 'n3', port: 'next', to: 'n4' }] },
        { id: 'r_end', name: '結束回合', enabled: true, trigger: 'n1', priority: 0, once: 'none', timing: 'after',
          nodes: [{ id: 'n1', type: 'on.action', params: { actionId: 'end', label: '結束回合', type: 'END_TURN', phases: ['act'], isDefault: 1 }, x: 0, y: 0 }, { id: 'n2', type: 'turn.end', params: {}, x: 0, y: 0 }],
          edges: [{ from: 'n1', port: 'then', to: 'n2' }] },
        { id: 'r_start', name: '經過起點：領錢', enabled: true, trigger: 'n1', priority: 0, once: 'none', timing: 'after',
          nodes: [{ id: 'n1', type: 'on.pieceEnter', params: { tileType: 'START', mode: 'any' }, x: 0, y: 0 }, { id: 'n2', type: 'res.add', params: { seat: A, res: 'coin', amount: { prop: ['ctx:tile', 'prop:salary'] } }, x: 0, y: 0 }],
          edges: [{ from: 'n1', port: 'then', to: 'n2' }] },
        { id: 'r_last_round', name: '最後一輪：比總資產', enabled: true, trigger: 'n1', priority: 0, once: 'none', timing: 'after',
          nodes: [{ id: 'n1', type: 'on.roundEnd', params: {}, x: 0, y: 0 }, { id: 'n2', type: 'cmp', params: { a: { ctx: 'round' }, op: 'ge', b: { sys: 'maxRounds' } }, x: 0, y: 0 },
            { id: 'n3', type: 'end.rank', params: { by: { eval: ['netWorth', { ctx: 'it' }] }, reason: '比較總資產' }, x: 0, y: 0 }],
          edges: [{ from: 'n1', port: 'then', to: 'n2' }, { from: 'n2', port: 'yes', to: 'n3' }] }
      ],
      meta: { author: '', createdWith: 'warmth-workshop', templateId: null, notes: '' }
    };
  }
  function summary(p) {
    var b = board(p) || { tiles: [] }, cards = p.cards || [], nodes = 0;
    (p.rules || []).forEach(function (r) { nodes += (r.nodes || []).length; });
    return { tiles: (b.tiles || []).length, cardKinds: cards.length, cards: cards.reduce(function (a, c) { return a + (c.count === undefined ? 1 : c.count | 0); }, 0), rules: (p.rules || []).length, nodes: nodes,
      seats: p.seats ? p.seats.min + '–' + p.seats.max : '', maxRounds: p.manifest ? p.manifest.maxRounds : 0 };
  }
  /** 引擎 manifest id（ARCH d.2：只能英數字、_ . -；不能有 : 或 @） */
  function gameIdFor(projectId, n) { return String(projectId || 'prj').toLowerCase().replace(/[^a-z0-9_.-]/g, '_').replace(/^[^a-z0-9]+/, '').slice(0, 52) + (n ? '.v' + n : '.draft'); }
  /** 把企劃換成可以登錄成一款遊戲的版本（換 id 與名字；其他不動） */
  function asGame(p, gameId, name) {
    var q = clone(p);
    q.manifest.id = gameId;
    if (name) q.manifest.name = String(name).slice(0, 40);
    q.manifest.category = q.manifest.category || 'workshop';
    return q;
  }

  /** 每個節點「這裡有哪些情境值可以用」：{ nodeId: { key: 型別 } }（與 bg-validate 同樣的算法：沿著拓撲順序取交集） */
  function scope(r) {
    var byId = {}, adj = {}, out = {};
    (r.nodes || []).forEach(function (n) { byId[n.id] = n; });
    (r.edges || []).forEach(function (e) { (adj[e.from] = adj[e.from] || {})[e.port] = e.to; });
    var tn = byId[r.trigger], td = tn && N().get(tn.type); if (!td) return out;
    var order = [], seen = {}, onStack = {};
    (function topo(id) { if (seen[id] || onStack[id]) return; onStack[id] = 1; var o = adj[id] || {}; Object.keys(o).forEach(function (pt) { if (byId[o[pt]]) topo(o[pt]); }); onStack[id] = 0; seen[id] = 1; order.unshift(id); })(r.trigger);
    out[r.trigger] = Object.assign({}, td.provides);
    order.forEach(function (id) {
      var cur = out[id] || {}, d = byId[id] && N().get(byId[id].type), give = Object.assign({}, cur, d ? d.provides : {});
      if (d && d.type === 'rand.roll') { give.dice = 'list'; give.sum = 'int'; }
      var o = adj[id] || {};
      Object.keys(o).forEach(function (pt) {
        var to = o[pt], g2 = give;
        if (d && d.family === 'loop' && pt === 'done') { g2 = Object.assign({}, give); delete g2.it; delete g2.index; }
        if (!out[to]) out[to] = Object.assign({}, g2); else Object.keys(out[to]).forEach(function (k) { if (!has(g2, k)) delete out[to][k]; });
      });
    });
    return out;
  }

  // ═════════════════════════════ 預設參數 ═════════════════════════════
  function firstRef(p, ref) {
    var b = board(p) || {};
    var list = ref === 'tiles' ? (b.tiles || []).map(function (t) { return t.tileId; }) : ref === 'districts' ? (b.districts || []).map(function (d) { return d.id; }) : (p[ref] || []).map(function (x) { return x.id; });
    return list[0] || null;
  }
  var RAW_DEF = {
    cond: { cmp: ['ge', { res: [{ ctx: 'actor' }, 'coin'] }, { lit: 100 }] },
    enabledIf: undefined, targetIf: undefined,
    filter: { owner: 'any' },
    target: { kind: 'none' },
    cost: [],
    options: [{ id: 'a', label: '選項一' }, { id: 'b', label: '選項二' }],
    branches: [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }],
    rows: [{ label: '總資產', expr: { eval: ['netWorth', { ctx: 'it' }] } }],
    by: { eval: ['netWorth', { ctx: 'it' }] }
  };
  function defaultParams(type, p, taken0) {
    var d = N().get(type);
    if (!d) throw fail('NO_TYPE', '沒有這種節點');
    var out = {};
    Object.keys(d.params).forEach(function (k) {
      var s = d.params[k];
      if (s.def !== undefined) { out[k] = clone(s.def); return; }
      if (!s.req) return;
      switch (s.k) {
        case 'enum': out[k] = s.values[0]; break;
        case 'ref': { var f = firstRef(p || {}, s.ref); if (f) out[k] = f; break; }
        case 'text': out[k] = k === 'actionId' ? freshId('act', taken0 || {}) : k === 'label' ? '新的行動' : k === 'prompt' ? '要這樣做嗎？' : k === 'name' ? 'my_event' : k === 'timerId' || k === 'id' ? 'timer1' : k === 'value' ? '' : '說明'; break;
        case 'num': out[k] = s.min || 1; break;
        case 'bool': out[k] = { lit: true }; break;
        case 'set': out[k] = { tiles: { owner: 'self' } }; break;
        case 'ids': out[k] = []; break;
        case 'raw': if (RAW_DEF[k] !== undefined) out[k] = clone(RAW_DEF[k]); break;
        default: out[k] = { lit: k === 'amount' ? 100 : k === 'max' ? 10 : 1 };
      }
    });
    if (type === 'choice.options') out.default = 'a';
    if (type === 'env.set') out.value = (p && p.env && p.env.options && p.env.options[out.key || 'time'] || ['day'])[0];
    return out;
  }

  // ═════════════════════════════ 編輯動作 ═════════════════════════════
  function actionIds(p) { var o = {}; (p.rules || []).forEach(function (r) { (r.nodes || []).forEach(function (n) { if (n.type === 'on.action' && n.params && n.params.actionId) o[n.params.actionId] = 1; }); }); return o; }
  function wouldCycle(r, from, to) {
    // 從 to 出發走得到 from → 加這條邊會形成環
    var adj = {}; (r.edges || []).forEach(function (e) { (adj[e.from] = adj[e.from] || []).push(e.to); });
    var seen = {}, st = [to];
    while (st.length) { var x = st.pop(); if (x === from) return true; if (seen[x]) continue; seen[x] = 1; (adj[x] || []).forEach(function (y) { st.push(y); }); }
    return false;
  }
  var TILE_KEYS = ['name', 'type', 'districtId', 'building', 'blurb', 'maxLevel'];
  var ops = {
    rename: function (p, name) { name = String(name || '').trim().slice(0, 40); if (!name) throw fail('EMPTY', '名字不能是空的'); p.manifest.name = name; },
    manifest: function (p, key, value) {
      if (['blurb', 'maxRounds', 'difficulty', 'direction', 'estMinutes'].indexOf(key) < 0) throw fail('FIELD', '這個欄位不能在這裡改');
      if (key === 'maxRounds' && !(Number.isInteger(value) && value >= 1 && value <= 999)) throw fail('RANGE', '最多回合數要在 1…999');
      p.manifest[key] = value;
    },
    seats: function (p, min, max) { if (!(min >= 1 && max <= 16 && min <= max && max <= (p.seats.list || []).length)) throw fail('RANGE', '人數要在 1…' + Math.min(16, (p.seats.list || []).length) + '，而且最少不超過最多'); p.seats.min = min; p.seats.max = max; },
    env: function (p, key, value) { p.env = p.env || {}; if ((N().ENV_KEYS || []).indexOf(key) < 0) throw fail('FIELD', '沒有這種環境'); if (value === null) p.env[key] = null; else p.env[key] = String(value); },
    tile: function (p, id, patch) {
      var t = tile(p, id); if (!t) throw fail('NO_TILE', '找不到這一格');
      Object.keys(patch || {}).forEach(function (k) {
        if (TILE_KEYS.indexOf(k) < 0) throw fail('FIELD', '地塊沒有「' + k + '」這個欄位');
        var v = patch[k];
        if (k === 'name') { v = String(v || '').slice(0, 80); if (!v.trim()) throw fail('EMPTY', '地塊要有名字'); t.name = v; return; }
        if (k === 'type') {
          var tt = N().TILE_TYPES.filter(function (x) { return x.id === v; })[0];
          if (!tt) throw fail('TYPE', '沒有這種地塊');
          if (!tt.slice) throw fail('NOT_READY', '「' + tt.zh + '」尚未接入');
          t.type = v; t.ruleRef = 'tile:' + v; t.assetRef = TYPE_ASSET[v] || 'tile:land';
          if (v === 'LAND') { t.maxLevel = t.maxLevel || 10; t.props = t.props || {}; if (t.props.price === undefined) t.props.price = 150; if (t.props.rent === undefined) t.props.rent = [Math.round((t.props.price | 0) / 4)]; if (t.props.build === undefined) t.props.build = 80; }
          else { t.maxLevel = 0; t.level = 0; }
          if (v === 'SHOP') { t.props = t.props || {}; if (t.props.price === undefined) t.props.price = 160; if (t.props.income === undefined) t.props.income = 40; }
          if (v === 'START') { t.props = t.props || {}; if (t.props.salary === undefined) t.props.salary = 200; }
          if (v === 'REST') { t.props = t.props || {}; if (t.props.rest === undefined) t.props.rest = 50; }
          return;
        }
        if (k === 'districtId') { if (v == null || v === '') { delete t.districtId; return; } var b = board(p); if (!(b.districts || []).some(function (d) { return d.id === v; })) throw fail('REF', '沒有這個分區'); t.districtId = v; return; }
        if (k === 'building') { if (v == null || v === '') { delete t.building; return; } if (!/^bld:[a-z0-9_]{1,40}$/.test(v)) throw fail('ASSET', '建築要是 bld:名稱'); t.building = v; if (t.state && t.state.built) t.state.asset = v; return; }
        if (k === 'blurb') { v = String(v || '').slice(0, 300); if (v) t.blurb = v; else delete t.blurb; return; }
        if (k === 'maxLevel') { if (!(Number.isInteger(v) && v >= 0 && v <= 10)) throw fail('RANGE', '最高等級要在 0…10'); t.maxLevel = v; }
      });
    },
    /** 地塊數值：value＝整數、整數清單（依等級，≤11 個）、或 null（刪掉） */
    tileProp: function (p, id, key, value) {
      var t = tile(p, id); if (!t) throw fail('NO_TILE', '找不到這一格');
      if (!ID.test(key)) throw fail('FIELD', '數值名稱只能用小寫英數字與底線');
      t.props = t.props || {};
      if (value === null || value === undefined) { delete t.props[key]; return; }
      if (Array.isArray(value)) {
        if (value.some(function (x) { return Number.isInteger(x) && x > 9999999; })) throw fail('RANGE', '最多 9,999,999');
        if (!value.length || value.length > 11 || !value.every(function (x) { return Number.isInteger(x) && x >= 0; })) throw fail('RANGE', '要是 0 以上的整數');
        t.props[key] = value.slice(); return;
      }
      if (Number.isInteger(value) && value > 9999999) throw fail('RANGE', '最多 9,999,999');
      if (!Number.isInteger(value) || value < 0) throw fail('RANGE', '要是 0 以上的整數');
      t.props[key] = value;
    },
    cardAdd: function (p, base) {
      p.cards = p.cards || [];
      var tk = taken(p.cards), id = base && base.id && !tk[base.id] && ID.test(base.id) ? base.id : freshId('c_new', tk);
      var deckZone = (p.zones || []).some(function (z) { return z.kind === 'deck' && z.owner === 'shared'; });
      if (!deckZone) { p.zones = p.zones || []; p.zones.push({ id: freshId('deck', taken(p.zones)), name: '牌庫', kind: 'deck', owner: 'shared', visibility: 'hidden', ordered: true, capacity: 200 }); }
      var c = Object.assign({
        id: id, name: { 'zh-Hant': '新的卡牌', en: '' }, type: 'event', faction: { id: 'neutral', beats: [], weakTo: [] }, rarity: ((p.rarities || [])[0] || {}).id || 'common',
        cost: [], stats: {}, skill: { text: '' }, timing: 'onPlay', target: { kind: 'none' }, duration: { kind: 'instant' }, limit: { perDeck: 4 }, visibility: { kind: 'owner' },
        tags: [], count: 1, size: 'standard', look: 'emboss-gold', art: { kind: 'procedural', seed: Object.keys(tk).length + 1 }
      }, clone(base || {}));
      c.id = id;
      if (!c.name || !nameOf(c.name)) c.name = { 'zh-Hant': '新的卡牌' };
      p.cards.push(c);
      return id;
    },
    cardDuplicate: function (p, id) {
      var c = card(p, id); if (!c) throw fail('NO_CARD', '找不到這張牌');
      var cp = clone(c); delete cp.id; cp.name = clone(c.name); if (isObj(cp.name)) cp.name['zh-Hant'] = (nameOf(c.name) + '（副本）').slice(0, 80);
      var nid = ops.cardAdd(p, cp);
      var list = p.cards, a = list.map(function (x) { return x.id; }).indexOf(id), b = list.length - 1;
      list.splice(a + 1, 0, list.splice(b, 1)[0]);
      return nid;
    },
    cardRemove: function (p, id) {
      var i = (p.cards || []).map(function (c) { return c.id; }).indexOf(id);
      if (i < 0) throw fail('NO_CARD', '找不到這張牌');
      p.cards.splice(i, 1);
    },
    /** 改卡牌的一個欄位：path＝['name','zh-Hant']、['cost']、['faction','beats']…；value＝undefined 就刪掉 */
    cardSet: function (p, id, path, value) {
      var c = card(p, id); if (!c) throw fail('NO_CARD', '找不到這張牌');
      if (!Array.isArray(path) || !path.length) throw fail('FIELD', '欄位不對');
      path.forEach(function (k) { if (k === '__proto__' || k === 'constructor' || k === 'prototype') throw fail('FIELD', '不允許的欄位'); });
      if (path[0] === 'id') {
        if (!ID.test(value)) throw fail('BAD_ID', 'id 要小寫英文開頭，只能用小寫英數字與底線');
        if (value !== id && card(p, value)) throw fail('DUP_ID', '已經有這個 id 的卡牌');
        c.id = value; return;
      }
      var o = c;
      for (var i = 0; i < path.length - 1; i++) { var k = path[i]; if (!isObj(o[k])) o[k] = {}; o = o[k]; }
      var last = path[path.length - 1];
      if (value === undefined) delete o[last]; else o[last] = clone(value);
    },
    cardMove: function (p, id, dir) {
      var list = p.cards || [], i = list.map(function (c) { return c.id; }).indexOf(id), j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return;
      list.splice(j, 0, list.splice(i, 1)[0]);
    },
    ruleAdd: function (p, o) {
      o = o || {};
      p.rules = p.rules || [];
      var id = o.id && ID.test(o.id) && !rule(p, o.id) ? o.id : freshId('r_new', taken(p.rules));
      var tt = o.trigger || 'on.cardPlayed';
      var d = N().get(tt); if (!d || d.family !== 'trigger') throw fail('TYPE', '規則要從一個「觸發」節點開始');
      var r = { id: id, name: String(o.name || '新的規則').slice(0, 80), enabled: true, trigger: 'n1', nodes: [{ id: 'n1', type: tt, params: defaultParams(tt, p, actionIds(p)), x: 0, y: 0 }], edges: [], priority: 0, once: 'none', timing: 'after' };
      if (tt === 'on.cardPlayed' && o.byRef !== false) r.nodes[0].params.byRef = 1;
      p.rules.push(r);
      return id;
    },
    ruleRemove: function (p, id) {
      var i = (p.rules || []).map(function (r) { return r.id; }).indexOf(id);
      if (i < 0) throw fail('NO_RULE', '找不到這條規則');
      p.rules.splice(i, 1);
      (p.cards || []).forEach(function (c) { if (c.skill && c.skill.ruleRef === id) delete c.skill.ruleRef; });
    },
    ruleDuplicate: function (p, id) {
      var r = mustRule(p, id), cp = clone(r);
      cp.id = freshId(id.slice(0, 40) + '_', taken(p.rules)); cp.name = (r.name + '（副本）').slice(0, 80);
      cp.nodes.forEach(function (n) { if (n.type === 'on.action' && n.params) n.params.actionId = freshId('act', actionIds(p)); });
      p.rules.splice(p.rules.indexOf(r) + 1, 0, cp);
      return cp.id;
    },
    ruleSet: function (p, id, patch) {
      var r = mustRule(p, id);
      Object.keys(patch || {}).forEach(function (k) {
        var v = patch[k];
        if (k === 'name') { v = String(v || '').trim().slice(0, 80); if (!v) throw fail('EMPTY', '規則要有名字'); r.name = v; }
        else if (k === 'enabled') r.enabled = !!v;
        else if (k === 'priority') { if (!Number.isInteger(v) || v < -99 || v > 99) throw fail('RANGE', '優先權要在 −99…99'); r.priority = v; }
        else if (k === 'once') { if (['none', 'perTurn', 'perRound', 'perGame'].indexOf(v) < 0) throw fail('RANGE', '不認得的次數限制'); r.once = v; }
        else if (k === 'note') { v = String(v || '').slice(0, 300); if (v) r.note = v; else delete r.note; }
        else throw fail('FIELD', '規則沒有「' + k + '」這個欄位');
      });
    },
    ruleMove: function (p, id, dir) {
      var list = p.rules || [], i = list.map(function (r) { return r.id; }).indexOf(id), j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return;
      list.splice(j, 0, list.splice(i, 1)[0]);
    },
    /** 加一個節點。o.from＝{ node, port }：從那個輸出埠接過來（原本接著的節點改接到新節點後面＝插入） */
    nodeAdd: function (p, ruleId, type, o) {
      o = o || {};
      var r = mustRule(p, ruleId), d = N().get(type);
      if (!d) throw fail('NO_TYPE', '沒有這種節點');
      if (d.family === 'trigger') throw fail('TRIGGER', '一條規則只能有一個觸發節點；要換觸發就改那個節點的種類');
      if (!d.slice) throw fail('NOT_READY', '「' + d.zh + '」研究中，還不能用');
      if ((r.nodes || []).length >= 120) throw fail('LIMIT', '一條規則最多 120 個節點');
      var id = freshId('n', taken(r.nodes));
      var n = { id: id, type: type, params: defaultParams(type, p, actionIds(p)), x: Math.round(o.x || 0), y: Math.round(o.y || 0) };
      // 觸發沒有提供「行動的人」、但有「那位玩家」（資源改變、有人出局）：預設的對象改用它
      var tn = node(r, r.trigger), td = tn && N().get(tn.type);
      if (td && !td.provides.actor && td.provides.seat) Object.keys(n.params).forEach(function (k) { var v = n.params[k]; if (isObj(v) && v.ctx === 'actor') n.params[k] = { ctx: 'seat' }; });
      r.nodes.push(n);
      if (o.from) {
        var fromN = mustNode(r, o.from.node), port = o.from.port;
        if (N().ports(fromN).indexOf(port) < 0) throw fail('PORT', '那個節點沒有這個輸出');
        var old = (r.edges || []).filter(function (e) { return e.from === o.from.node && e.port === port; })[0];
        r.edges = (r.edges || []).filter(function (e) { return e !== old; });
        r.edges.push({ from: o.from.node, port: port, to: id });
        var outs = N().ports(n);
        if (old && outs.length) r.edges.push({ from: id, port: outs[0], to: old.to });
      }
      return id;
    },
    /** 刪節點（觸發節點不能刪）。heal：前一個節點原本接到它、它的第一個輸出又接到下一個 → 直接接起來 */
    nodeRemove: function (p, ruleId, nodeId, heal) {
      var r = mustRule(p, ruleId), n = mustNode(r, nodeId);
      if (nodeId === r.trigger) throw fail('TRIGGER', '觸發節點不能刪：整條規則就是從它開始的');
      var ins = (r.edges || []).filter(function (e) { return e.to === nodeId; });
      var outs = N().ports(n), next = (r.edges || []).filter(function (e) { return e.from === nodeId && e.port === outs[0]; })[0];
      r.nodes = r.nodes.filter(function (x) { return x.id !== nodeId; });
      r.edges = (r.edges || []).filter(function (e) { return e.from !== nodeId && e.to !== nodeId; });
      if (heal !== false && next && ins.length) ins.forEach(function (e) { if (!wouldCycle(r, e.from, next.to)) r.edges.push({ from: e.from, port: e.port, to: next.to }); });
    },
    /** 換觸發節點的種類（或任何節點換成同家族的另一種）；參數保留同名的 */
    nodeType: function (p, ruleId, nodeId, type) {
      var r = mustRule(p, ruleId), n = mustNode(r, nodeId), d = N().get(type), d0 = N().get(n.type);
      if (!d) throw fail('NO_TYPE', '沒有這種節點');
      if (!d.slice) throw fail('NOT_READY', '「' + d.zh + '」研究中，還不能用');
      if (nodeId === r.trigger && d.family !== 'trigger') throw fail('TRIGGER', '規則的第一個節點一定要是「觸發」');
      if (nodeId !== r.trigger && d.family === 'trigger') throw fail('TRIGGER', '一條規則只能有一個觸發節點');
      var np = defaultParams(type, p, actionIds(p));
      Object.keys(n.params || {}).forEach(function (k) { if (has(d.params, k)) np[k] = n.params[k]; });
      n.type = type; n.params = np;
      var ports = N().ports(n);
      r.edges = (r.edges || []).filter(function (e) { return e.from !== nodeId || ports.indexOf(e.port) >= 0; });
      if (d0 && d0.family === 'trigger' && ports.length === 1) r.edges.forEach(function (e) { if (e.from === nodeId) e.port = ports[0]; });
    },
    /** 改一個參數。value＝undefined 刪掉（回到預設）。只接受節點 schema 裡有的參數名。 */
    param: function (p, ruleId, nodeId, key, value) {
      var r = mustRule(p, ruleId), n = mustNode(r, nodeId), d = N().get(n.type);
      if (!d || !has(d.params, key)) throw fail('FIELD', '這個節點沒有「' + key + '」這個參數');
      n.params = n.params || {};
      if (value === undefined) delete n.params[key]; else n.params[key] = clone(value);
      // 多選一／隨機分支的埠改了：拿掉指向不存在的埠的邊
      if (key === 'options' || key === 'branches') { var ports = N().ports(n); r.edges = (r.edges || []).filter(function (e) { return e.from !== nodeId || ports.indexOf(e.port) >= 0; }); }
      if (n.type === 'on.action' && key === 'actionId') {
        if (!/^[a-z][a-z0-9_]{0,31}$/.test(value)) throw fail('BAD_ID', '行動 id 只能用小寫英數字與底線');
        var others = 0; (p.rules || []).forEach(function (rr) { (rr.nodes || []).forEach(function (nn) { if (nn !== n && nn.type === 'on.action' && nn.params && nn.params.actionId === value) others++; }); });
        if (others) throw fail('DUP_ID', '已經有別的行動用了這個 id');
      }
    },
    nodeMove: function (p, ruleId, nodeId, x, y) { var n = mustNode(mustRule(p, ruleId), nodeId); n.x = Math.round(x); n.y = Math.round(y); },
    /** 一次寫回整條規則的座標：{ nodeId: [x, y] } */
    layout: function (p, ruleId, pos) { var r = mustRule(p, ruleId); r.nodes.forEach(function (n) { if (pos[n.id]) { n.x = Math.round(pos[n.id][0]); n.y = Math.round(pos[n.id][1]); } }); },
    edgeAdd: function (p, ruleId, from, port, to) {
      var r = mustRule(p, ruleId), a = mustNode(r, from); mustNode(r, to);
      if (N().ports(a).indexOf(port) < 0) throw fail('PORT', '那個節點沒有「' + port + '」這個輸出');
      if (to === r.trigger) throw fail('TRIGGER', '觸發節點沒有輸入：它是整條規則的起點');
      if (from === to) throw fail('CYCLE', '不能接回自己');
      var rest = (r.edges || []).filter(function (e) { return !(e.from === from && e.port === port); });
      if (wouldCycle({ edges: rest }, from, to)) throw fail('CYCLE', '這樣接會繞成一個圈（要重複執行請用「循環」節點）');
      r.edges = rest.concat([{ from: from, port: port, to: to }]);
    },
    edgeRemove: function (p, ruleId, from, port) {
      var r = mustRule(p, ruleId), n0 = (r.edges || []).length;
      r.edges = (r.edges || []).filter(function (e) { return !(e.from === from && e.port === port); });
      if (r.edges.length === n0) throw fail('NO_EDGE', '這裡沒有連線');
    }
  };

  // ═════════════════════════════ 復原／重做 ═════════════════════════════
  function history(project, o) {
    o = o || {};
    var limit = o.limit || 60, past = [], future = [], cur = clone(project), version = 0, saved = 0;
    var H = {
      get project() { return cur; },
      get version() { return version; },
      /** 做一個編輯：fn(project) 直接改；丟錯就整個復原（不留半套），而且不進歷史 */
      apply: function (label, fn) {
        var before = JSON.stringify(cur), res;
        try { res = fn(cur); } catch (e) { cur = JSON.parse(before); throw e; }
        if (JSON.stringify(cur) === before) return res;
        past.push({ label: label, s: before }); if (past.length > limit) past.shift();
        future = []; version++;
        return res;
      },
      undo: function () { if (!past.length) return null; var x = past.pop(); future.push({ label: x.label, s: JSON.stringify(cur) }); cur = JSON.parse(x.s); version++; return x.label; },
      redo: function () { if (!future.length) return null; var x = future.pop(); past.push({ label: x.label, s: JSON.stringify(cur) }); cur = JSON.parse(x.s); version++; return x.label; },
      canUndo: function () { return past.length > 0; },
      canRedo: function () { return future.length > 0; },
      undoLabel: function () { return past.length ? past[past.length - 1].label : ''; },
      redoLabel: function () { return future.length ? future[future.length - 1].label : ''; },
      reset: function (p) { cur = clone(p); past = []; future = []; version++; saved = version; },
      dirty: function () { return version !== saved; },
      markSaved: function (v) { saved = v === undefined ? version : v; },
      peek: function () { return clone(cur); }
    };
    return H;
  }

  // ═════════════════════════════ 錯誤定位 ═════════════════════════════
  /** '$.rules[3](r_land_rent).nodes[2](n3).params.amount' → { tab:'rules', ruleId:'r_land_rent', nodeId:'n3', field:'params.amount' } */
  function locate(path) {
    var out = { tab: 'project', ruleId: null, nodeId: null, cardId: null, tileId: null, field: '' };
    if (typeof path !== 'string') return out;
    path = path.replace(/^\$?\.?/, '.');
    var re = /\.([A-Za-z_$][\w$-]*)|\[(\d+)\](?:\(([^)]*)\))?/g, m, steps = [];
    while ((m = re.exec(path))) steps.push(m[1] !== undefined ? { k: m[1] } : { i: +m[2], id: m[3] || null });
    var top = steps[0] && steps[0].k;
    if (top === 'rules') { out.tab = 'rules'; if (steps[1]) out.ruleId = steps[1].id; if (steps[2] && steps[2].k === 'nodes' && steps[3]) { out.nodeId = steps[3].id; out.field = steps.slice(4).map(function (s) { return s.k || '[' + s.i + ']'; }).join('.'); } else out.field = steps.slice(2).map(function (s) { return s.k || '[' + s.i + ']'; }).join('.'); }
    else if (top === 'cards') { out.tab = 'cards'; if (steps[1]) out.cardId = steps[1].id; out.field = steps.slice(2).map(function (s) { return s.k || '[' + s.i + ']'; }).join('.'); }
    else if (top === 'boards') { out.tab = 'board'; if (steps[2] && steps[2].k === 'tiles' && steps[3]) { out.tileId = steps[3].id; out.field = steps.slice(4).map(function (s) { return s.k || '[' + s.i + ']'; }).join('.'); } }
    else if (top === 'env') out.tab = 'board';
    else out.field = steps.map(function (s) { return s.k || '[' + s.i + ']'; }).join('.');
    return out;
  }
  /** 把驗證結果整理成「每條規則／每個節點／每張卡／每一格」有幾個錯誤與警告 */
  function marks(res) {
    var m = { rules: {}, nodes: {}, cards: {}, tiles: {}, project: [] };
    function add(list, kind) {
      (list || []).forEach(function (e) {
        var L = locate(e.path), item = { code: e.code, msg: e.msg, path: e.path, kind: kind, at: L };
        if (L.ruleId) { (m.rules[L.ruleId] = m.rules[L.ruleId] || []).push(item); if (L.nodeId) (m.nodes[L.ruleId + '/' + L.nodeId] = m.nodes[L.ruleId + '/' + L.nodeId] || []).push(item); }
        else if (L.cardId) (m.cards[L.cardId] = m.cards[L.cardId] || []).push(item);
        else if (L.tileId) (m.tiles[L.tileId] = m.tiles[L.tileId] || []).push(item);
        else m.project.push(item);
      });
    }
    add(res && res.errors, 'error'); add(res && res.warnings, 'warn');
    return m;
  }

  // ═════════════════════════════ 給人讀的文字 ═════════════════════════════
  var CTX_ZH = { actor: '行動的人', seat: '那位玩家', owner: '擁有者', target: '選的目標', tile: '這一格', card: '這張牌', piece: '這枚棋子', from: '出發的地方', to: '目的地',
    picked: '選中的', pickedAll: '選中的全部', amount: '選的數字', value: '抽到的數', answer: '回答', it: '這一位／這一項', index: '第幾次', dice: '骰子', sum: '骰子點數和', doubles: '擲出相同點數',
    steps: '走的步數', old: '原本的值', new: '新的值', key: '哪一項', res: '資源', short: '不足的金額', paid: '付了多少', timer: '計時器', name: '事件名稱', payload: '附帶的值', round: '這一輪', branch: '抽到的分支', zone: '區域' };
  var PROP_ZH = { type: '類型', district: '分區', owner: '擁有者', level: '等級', maxLevel: '最高等級', built: '有建築', asset: '建築', revealed: '已揭露', price: '地價', rent: '租金', income: '收入', build: '建築費', value: '價值', index: '順序',
    out: '已出局', team: '隊伍', pos: '所在的格子', piece: '棋子', handCount: '手牌數', faction: '陣營', rarity: '稀有度', def: '卡牌種類', kind: '種類' };
  var CMP_ZH = { eq: '等於', ne: '不等於', lt: '小於', le: '不超過', gt: '大於', ge: '至少' };
  var OP_ZH = { add: '＋', sub: '－', mul: '×', div: '÷', mod: '除以後的餘數', min: '較小的', max: '較大的', neg: '負的', abs: '絕對值', clamp: '夾在範圍內', permille: '×‰' };
  var SYS_ZH = { round: '目前第幾輪', turn: '第幾個回合', seatCount: '玩家人數', alive: '還在場的人數', activeSeat: '正在行動的人', phase: '目前的階段', maxRounds: '最多回合數' };
  var ENV_ZH = { time: '時間', weather: '天氣', season: '季節', festival: '節慶', day: '白天', dusk: '黃昏', night: '夜晚', clear: '晴天', rain: '下雨', snow: '下雪', fog: '起霧', spring: '春', summer: '夏', autumn: '秋', winter: '冬', rose_night: '薔薇夜' };
  var PORT_ZH = { then: '接著', next: '然後', yes: '是', no: '否', body: '每一次', done: '全部做完', short: '錢不夠', fail: '失敗', empty: '牌抽完了', none: '沒有可選的', later: '稍後', dyn: '分支' };
  var TILE_ZH = {}; var CARDTYPE_ZH = {};
  function tables() { if (!TILE_ZH.START && N()) { N().TILE_TYPES.forEach(function (t) { TILE_ZH[t.id] = t.zh; }); N().CARD_TYPES.forEach(function (c) { CARDTYPE_ZH[c.id] = c.zh; }); } }
  function names(p) {
    tables();
    var b = board(p) || {}, o = { tiles: {}, cards: {}, resources: {}, zones: {}, phases: {}, districts: {}, variables: {}, dice: {}, rules: {} };
    (b.tiles || []).forEach(function (t) { o.tiles[t.tileId] = t.name; });
    (b.districts || []).forEach(function (d) { o.districts[d.id] = d.name; });
    ['cards', 'resources', 'zones', 'phases', 'variables', 'dice', 'rules'].forEach(function (k) { (p[k] || []).forEach(function (x) { o[k][x.id] = nameOf(x.name); }); });
    return o;
  }
  function num(v) { return typeof v === 'number' ? (Math.abs(v) >= 10000 ? v.toLocaleString('en-US') : String(v)) : String(v); }
  function q(s) { return '「' + s + '」'; }
  function litText(v, nm) {
    if (v === null || v === undefined) return '（沒有）';
    if (v === true) return '是'; if (v === false) return '否';
    if (typeof v === 'number') return num(v);
    if (typeof v === 'string') {
      if (nm) { var k = ['tiles', 'cards', 'resources', 'zones', 'phases', 'districts', 'variables', 'dice', 'rules']; for (var i = 0; i < k.length; i++) if (has(nm[k[i]], v)) return q(nm[k[i]][v]); }
      if (TILE_ZH[v]) return TILE_ZH[v]; if (CARDTYPE_ZH[v]) return CARDTYPE_ZH[v]; if (ENV_ZH[v]) return ENV_ZH[v];
      if (/^s\d+$/.test(v)) return '第 ' + v.slice(1) + ' 位';
      return q(v);
    }
    return '…';
  }
  function ofText(of, nm) { return of === 'ctx:tile' ? '這一格' : of === 'ctx:card' ? '這張牌' : exprText(of, nm); }
  /** 中文句子裡不要半形空格夾著中文（「前進 〈骰子點數和〉 步」→「前進〈骰子點數和〉步」）；數字兩邊的空格留著（「走 3 步」） */
  var CJK = '[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]';
  var SP_RE = new RegExp('(' + CJK + ')\\s+(?=' + CJK + ')', 'g');
  function tidy(s) { return String(s).replace(SP_RE, '$1'); }
  function exprText(e, nm, d) {
    if (!d) return tidy(exprText0(e, nm, 0));
    return exprText0(e, nm, d);
  }
  function exprText0(e, nm, d) {
    d = (d || 0) + 1;
    if (d > 8) return '…';
    if (e === undefined) return '（預設）';
    if (!isObj(e)) return litText(e, nm);
    var k = Object.keys(e)[0], v = e[k];
    switch (k) {
      case 'lit': return litText(v, nm);
      case 'ctx': return '〈' + (CTX_ZH[v] || v) + '〉';   // 情境值像嵌在句子裡的小晶片
      case 'var': return (v[0] === 'seat' ? ofText(v[1], nm, d) + '的' : v[0] === 'tile' ? ofText(v[1], nm, d) + '的' : '') + q((nm && nm.variables[v[2]]) || v[2]);
      case 'res': return ofText(v[0], nm, d) + '的' + ((nm && nm.resources[v[1]]) || v[1]);
      case 'prop': { var pn = String(v[1]); var pz = pn.indexOf('prop:') === 0 ? pn.slice(5) : pn.indexOf('stat:') === 0 ? '數值 ' + pn.slice(5) : pn.indexOf('cost:') === 0 ? '費用（' + ((nm && nm.resources[pn.slice(5)]) || pn.slice(5)) + '）' : pn.indexOf('flag:') === 0 ? '標記 ' + pn.slice(5) : pn.indexOf('tag:') === 0 ? '標籤 ' + pn.slice(4) : (PROP_ZH[pn] || pn);
        var PZ = { salary: '薪水', rest: '休息回饋', rent: '租金', price: '地價', income: '收入', build: '建築費', level: '等級', levels: '升級數' };
        return ofText(v[0], nm, d) + '的' + (PZ[pz] || pz); }
      case 'op': { var a = exprText(v[1], nm, d), b = v[2] !== undefined ? exprText(v[2], nm, d) : '';
        if (v[0] === 'neg') return '負的 ' + a; if (v[0] === 'abs') return a + ' 的絕對值'; if (v[0] === 'min' || v[0] === 'max') return a + ' 和 ' + b + ' 中' + OP_ZH[v[0]];
        if (v[0] === 'clamp') return a + '（夾在 ' + b + '…' + exprText(v[3], nm, d) + '）'; if (v[0] === 'permille') return a + ' × ' + b + '‰';
        return a + ' ' + (OP_ZH[v[0]] || v[0]) + ' ' + b; }
      case 'cmp': return exprText(v[1], nm, d) + ' ' + (CMP_ZH[v[0]] || v[0]) + ' ' + exprText(v[2], nm, d);
      case 'bool': return v[0] === 'not' ? '不是（' + exprText(v[1], nm, d) + '）' : v.slice(1).map(function (x) { return exprText(x, nm, d); }).join(v[0] === 'and' ? '，而且 ' : '，或 ');
      case 'if': return '如果 ' + exprText(v[0], nm, d) + ' 就是 ' + exprText(v[1], nm, d) + '，否則 ' + exprText(v[2], nm, d);
      case 'has': return ofText(v[0], nm, d) + '有至少 ' + exprText(v[2], nm, d) + ' ' + ((nm && nm.resources[v[1]]) || v[1]);
      case 'env': return '目前的' + (ENV_ZH[v] || v);
      case 'sys': return '〈' + (SYS_ZH[v] || v) + '〉';
      case 'count': return setText(v, nm, d) + '的數量';
      case 'sum': return setText(v[0], nm, d) + '的' + (PROP_ZH[v[1]] || v[1]) + '總和';
      case 'first': return setText(v, nm, d) + '的第一個';
      case 'eval': { var ev = N() && N().EVALS[v[0]]; var args = v.slice(1).map(function (x) { return exprText(x, nm, d); }); return ev ? (v[0] === 'nextOfType' ? args[0] + '前方最近的' + args[1] : args.join('、') + '的' + ev.zh) : v[0]; }
      default: if (has({ tiles: 1, seats: 1, zone: 1, pieces: 1, list: 1, top: 1 }, k)) return setText(e, nm, d); return '…';
    }
  }
  function filterText(f, nm, d) {
    if (!isObj(f)) return '所有地塊';
    var bits = [];
    var own0 = f.owner;
    if (own0 === 'self') bits.push('你擁有的'); else if (own0 === 'other') bits.push('別人擁有的'); else if (own0 === 'none') bits.push('沒人擁有的'); else if (isObj(own0)) bits.push(exprText(own0, nm, d) + '擁有的');
    if (f.built === true) bits.push('有建築的'); if (f.built === false) bits.push('還沒蓋的');
    if (f.levelMin !== undefined) bits.push('至少 ' + exprText(f.levelMin, nm, d) + ' 級的'); if (f.levelMax !== undefined) bits.push('不超過 ' + exprText(f.levelMax, nm, d) + ' 級的');
    if (f.district) bits.push((nm && nm.districts[f.district]) ? q(nm.districts[f.district]) + '裡的' : '分區裡的');
    if (f.flag) bits.push('有標記 ' + f.flag + ' 的');
    return bits.join('') + (f.type ? (TILE_ZH[f.type] || f.type) : '地塊') + (Array.isArray(f.ids) && f.ids.length ? '（' + f.ids.map(function (x) { return litText(x, nm); }).join('、') + '）' : '');
  }
  function setText(e, nm, d) {
    if (!isObj(e)) return '（集合）';
    var k = Object.keys(e)[0], v = e[k];
    if (k === 'tiles') return filterText(v, nm, d);
    if (k === 'seats') return (v && v.notActor ? '其他' : '') + (v && v.alive ? '還在場的' : '') + '玩家';
    if (k === 'zone') return (v[1] ? ofText(v[1], nm, d) + '的' : '') + ((nm && nm.zones[v[0]]) || v[0]);
    if (k === 'pieces') return '棋子';
    if (k === 'list') return v.map(function (x) { return exprText(x, nm, d); }).join('、');
    if (k === 'top') return setText(v[0], nm, d) + '最上面 ' + exprText(v[1], nm, d) + ' 張';
    return exprText(e, nm, d);
  }
  var TPL_ZH = { actor: '行動的人', tile: '這一格', card: '這張牌', amount: '數量', target: '目標', picked: '選中的', it: '這一位', round: '第幾輪', seat: '那位玩家', owner: '擁有者' };
  /** 規則文字裡的 {actor} 之類換成看得懂的〈行動的人〉（只是顯示；存的還是原文） */
  function tplText(s) { return String(s == null ? '' : s).replace(/\{([a-z]+)\}/g, function (m, k) { return TPL_ZH[k] ? '〈' + TPL_ZH[k] + '〉' : m; }); }
  /** 一個節點的一句話（不含「當／如果／就」） */
  function nodeText(n, p, nm) { return tidy(nodeText0(n, p, nm)); }
  function isActorPiece(e) { return isObj(e) && Array.isArray(e.prop) && isObj(e.prop[0]) && e.prop[0].ctx === 'actor' && e.prop[1] === 'piece'; }
  function nodeText0(n, p, nm) {
    nm = nm || names(p);
    var d = N().get(n.type); if (!d) return '不認得的節點「' + n.type + '」';
    var P = n.params || {};
    function x(k) { return exprText(P[k] === undefined ? d.params[k] && d.params[k].def : P[k], nm); }
    function r(k) { return P[k] === undefined ? '（未選）' : litText(P[k], nm); }
    switch (n.type) {
      case 'on.gameStart': return '遊戲開始時';
      case 'on.roundStart': return '每一輪開始時';
      case 'on.roundEnd': return '每一輪結束時';
      case 'on.turnStart': return '輪到某人時';
      case 'on.turnEnd': return '某人結束回合時';
      case 'on.action': return '玩家按下' + q(tplText(P.label || P.actionId || '行動')) + (P.phases && P.phases.length ? '（' + P.phases.map(function (ph) { return (nm.phases[ph] || ph); }).join('、') + '階段）' : '') + (P.cost && P.cost.length ? '，付 ' + P.cost.map(function (c) { return exprText(c.amount, nm) + ' ' + (nm.resources[c.res] || c.res); }).join('、') : '');
      case 'on.diceRolled': return P.match === 'doubles' ? '擲出相同點數時' : '擲骰之後';
      case 'on.pieceEnter': return '棋子' + ({ land: '停在', pass: '經過', any: '經過或停在' }[P.mode || 'land']) + (P.tileId ? r('tileId') : P.district ? r('district') + '的地塊' : P.tileType ? (TILE_ZH[P.tileType] || P.tileType) : '任何地塊') + '時';
      case 'on.cardPlayed': return '打出' + (P.cardId ? r('cardId') : P.cardType ? (CARDTYPE_ZH[P.cardType] || P.cardType) : '卡牌') + (P.byRef ? '（綁定這條規則的卡）' : '') + '時';
      case 'on.cardDrawn': return '抽到牌時' + (P.zone ? '（從' + r('zone') + '）' : '');
      case 'on.tileChanged': return '地塊的' + ({ owner: '擁有者', level: '等級', built: '建築', revealed: '揭露狀態', any: '狀態' }[P.what || 'any']) + '改變時';
      case 'on.resChanged': return (P.res ? r('res') : '資源') + ({ gain: '增加', loss: '減少', any: '改變' }[P.dir || 'any']) + '時';
      case 'on.envChanged': return (P.key ? ENV_ZH[P.key] : '環境') + '改變時';
      case 'on.timer': return '計時器 ' + q(P.timerId || '') + ' 到了時';
      case 'on.seatOut': return '有人出局時';
      case 'on.event': return '收到自訂事件 ' + q(P.name || '') + ' 時';
      case 'if': return x('cond');
      case 'cmp': return x('a') + ' ' + (CMP_ZH[P.op || 'eq']) + ' ' + x('b');
      case 'has': return x('seat') + '有至少 ' + x('amount') + ' ' + (nm.resources[P.res] || P.res || '');
      case 'tile.is': return x('tile') + '是' + filterText(P.filter, nm);
      case 'is.turnOf': return '輪到' + x('seat');
      case 'zone.count': return (P.seat ? x('seat') + '的' : '') + r('zone') + '的牌數' + (CMP_ZH[P.op || 'ge']) + ' ' + x('n');
      case 'card.draw': return x('seat') + '從' + r('from') + '抽 ' + x('n') + ' 張到' + r('to');
      case 'card.play': return '把' + x('card') + '打出到' + r('to');
      case 'card.move': return '把' + setText(P.cards, nm) + '移到' + r('to');
      case 'card.shuffle': return '洗' + r('zone');
      case 'piece.move': {
        var who = P.piece === undefined || isActorPiece(P.piece) ? '〈行動的人〉' : x('piece');
        return P.to !== undefined ? who + (P.via === 'teleport' ? '傳送到 ' : '走到 ') + x('to') : who + '往前走 ' + x('steps') + ' 步'; }
      case 'res.add': return x('seat') + (P.amount && P.amount.lit < 0 ? '失去 ' : '得到 ') + x('amount') + ' ' + (nm.resources[P.res] || P.res || '');
      case 'res.pay': return x('from') + '付 ' + x('amount') + ' ' + (nm.resources[P.res] || P.res || '') + ' 給' + (P.to && !(isObj(P.to) && P.to.lit === null) ? x('to') : '銀行');
      case 'item.give': return '給' + x('seat') + ' ' + x('n') + ' 個' + r('item');
      case 'item.use': return x('seat') + '用掉 ' + x('n') + ' 個' + r('item');
      case 'tile.setOwner': return x('tile') + '改歸' + x('seat');
      case 'tile.setLevel': return x('tile') + (P.mode === 'set' ? '等級設成 ' : '升 ') + x('value') + (P.mode === 'set' ? '' : ' 級');
      case 'tile.build': return '在' + x('tile') + '蓋' + (P.asset ? litText(P.asset) : '它的建築') + '（從 ' + x('level') + ' 級起）';
      case 'tile.reveal': return '揭露' + x('tile');
      case 'tile.setFlag': return '在' + x('tile') + '標記 ' + q(P.flag || '') + ' ＝ ' + x('value');
      case 'env.set': return '把全場的' + (ENV_ZH[P.key] || P.key) + '改成' + (ENV_ZH[P.value] || q(P.value || ''));
      case 'mod.add': { var st = (N().STATS.filter(function (s) { return s.id === P.stat; })[0] || {}).zh || P.stat;
        var sc = { global: '全場', tileType: (isObj(P.of) && P.of.lit ? (TILE_ZH[P.of.lit] || P.of.lit) : '某類地塊'), district: '分區', tile: x('of'), seat: x('of') }[P.scope || 'global'];
        var how = (P.op || 'mul') === 'mul' ? '× ' + (P.value && typeof P.value.lit === 'number' ? (P.value.lit / 1000) : x('value')) : '＋ ' + x('value');
        return sc + '的' + st + ' ' + how + '（' + (P.until === 'permanent' ? '永久' : (P.n || 1) + (P.until === 'turns' ? ' 個回合' : ' 輪')) + '）'; }
      case 'mod.remove': return '拿掉修正值 ' + q(P.id || '');
      case 'turn.end': return '結束這個回合';
      case 'turn.skip': return x('seat') + '下次跳過 ' + (P.n || 1) + ' 回合';
      case 'turn.extra': return x('seat') + '再行動一回合';
      case 'phase.go': return '進入' + r('phase') + '階段';
      case 'seat.out': return x('seat') + '出局';
      case 'log.write': return '寫進紀錄：' + q(tplText(P.text));
      case 'event.emit': return '發出事件 ' + q(P.name || '');
      case 'choice.options': return '讓' + x('seat') + '選：' + q(P.prompt || '') + '（' + (P.options || []).map(function (o) { return o.label; }).join('／') + '）';
      case 'choice.pick': return '讓' + x('seat') + '從' + setText(P.from, nm) + '選 ' + (P.max || 1) + ' 個';
      case 'choice.confirm': return '問' + x('seat') + '：' + q(tplText(P.prompt));
      case 'choice.number': return '讓' + x('seat') + '選一個數字（' + x('min') + '…' + x('max') + '）';
      case 'rand.roll': return '擲 ' + (P.n || 2) + ' 顆' + r('die') + (P.bonus && P.bonus.lit ? '，加 ' + x('bonus') : '');
      case 'rand.branch': return '隨機抽一條分支（' + (P.branches || []).map(function (b) { return b.id + ' ×' + b.weight; }).join('、') + '）';
      case 'rand.pick': return '從' + setText(P.from, nm) + '隨機抽 1 個';
      case 'rand.chance': return '千分之 ' + x('permille') + ' 的機率';
      case 'rand.int': return '抽一個 ' + x('min') + '…' + x('max') + ' 的整數';
      case 'var.set': return '把' + exprText({ var: [P.scope || 'game', P.of, P.name] }, nm) + '設成 ' + x('value');
      case 'var.add': return exprText({ var: [P.scope || 'game', P.of, P.name] }, nm) + ' 加 ' + x('value');
      case 'var.toggle': return '切換' + exprText({ var: [P.scope || 'game', P.of, P.name] }, nm);
      case 'timer.turns': return '開始數 ' + (P.count || 1) + (P.unit === 'turn' ? ' 個回合' : ' 輪') + '（計時器 ' + q(P.id || '') + '）';
      case 'timer.delay': return '等到' + ({ endOfTurn: '這個回合結束', nextTurn: '下一個回合', endOfRound: '這一輪結束' }[P.until || 'endOfTurn']);
      case 'timer.cancel': return '取消計時器 ' + q(P.id || '');
      case 'loop.repeat': return '重複 ' + x('times') + ' 次';
      case 'loop.eachSeat': return '對每一位' + (P.alive === 0 ? '' : '還在場的') + '玩家';
      case 'loop.eachTile': return '對每一個' + setText(P.set, nm);
      case 'loop.eachCard': return '對每一張' + setText(P.set, nm);
      case 'loop.while': return '當 ' + x('cond') + ' 時重複（最多 ' + (P.max || '?') + ' 次）';
      case 'loop.break': return '跳出迴圈';
      case 'zone.deal': return '從' + r('from') + '發每人 ' + x('n') + ' 張到' + r('to');
      case 'zone.refill': return '把' + r('from') + '洗回' + r('to');
      case 'zone.moveAll': return '把' + r('from') + '整疊移到' + r('to');
      case 'resolve.checks': return '立刻檢查勝負與上限';
      case 'resolve.score': return '照計分表算分（' + (P.rows || []).map(function (rw) { return rw.label; }).join('、') + '）';
      case 'resolve.halt': return '這次到這裡為止';
      case 'fx.anim': return '在' + x('target') + '播放動畫';
      case 'fx.sound': return '播放音效';
      case 'fx.camera': return '鏡頭移到' + (P.to === undefined ? '全景' : x('to'));
      case 'fx.banner': return '畫面出現一句：' + q(tplText(P.text));
      case 'fx.wait': return '停一下';
      case 'end.win': return setText(P.winners || { list: [{ ctx: 'actor' }] }, nm) + '獲勝（' + (P.reason || '達成勝利條件') + '）';
      case 'end.draw': return '平局（' + (P.reason || '平局') + '）';
      case 'end.rank': return '比 ' + x('by') + '，最高的獲勝';
      case 'end.coop': return '合作任務' + (P.result === 'fail' ? '失敗' : '成功');
      default: return d.zh;
    }
  }
  function portLabel(n, port) {
    if (n && n.type === 'choice.options') { var o = (n.params.options || []).filter(function (x) { return x.id === port; })[0]; if (o) return '選了' + q(o.label); }
    if (n && n.type === 'rand.branch') return '抽到 ' + port;
    if (n && n.type === 'choice.confirm') return port === 'yes' ? '說好' : '說不要';
    var SP = { 'res.pay': { next: '付得起', short: '錢不夠', fail: '付不起' }, 'card.draw': { next: '抽到了', empty: '牌抽完了' }, 'choice.pick': { next: '選好了', none: '沒有可選的' }, 'item.use': { next: '有', fail: '沒有' }, 'timer.delay': { next: '先往下', later: '時間到了' }, 'rand.pick': { next: '抽到了', none: '沒有可抽的' } };
    if (n && SP[n.type] && SP[n.type][port]) return SP[n.type][port];
    return PORT_ZH[port] || port;
  }
  /** 一條規則 → 積木（當／如果／就）的樹。分支以外的直線鏈攤平成一句接一句。 */
  function blocks(r, p, nm) {
    nm = nm || names(p);
    var byId = {}, out = {}; (r.nodes || []).forEach(function (n) { byId[n.id] = n; });
    (r.edges || []).forEach(function (e) { (out[e.from] = out[e.from] || {})[e.port] = e.to; });
    var seen = {};
    function famOf(n) { var d = N().get(n.type); return d ? d.family : 'unknown'; }
    function walk(id, depth) {
      var steps = [];
      while (id && byId[id]) {
        var n = byId[id];
        if (seen[id]) { steps.push({ id: id, kind: 'ref', text: '接到上面的「' + nodeText(n, p, nm) + '」' }); break; }
        seen[id] = 1;
        var fam = famOf(n), ports = N().ports(n), conn = ports.filter(function (pt) { return out[id] && out[id][pt]; });
        var st = { id: id, type: n.type, family: fam, kind: fam === 'condition' ? 'cond' : fam === 'loop' ? 'loop' : fam === 'choice' ? 'choice' : fam === 'victory' ? 'end' : 'act', text: nodeText(n, p, nm), branches: [] };
        steps.push(st);
        if (depth > 24) break;
        if (fam === 'condition') {
          if (conn.length === 1 && conn[0] === 'yes') { id = out[id].yes; continue; }
          if (conn.length === 1 && conn[0] === 'no') { st.negate = true; id = out[id].no; continue; }
          conn.forEach(function (pt) { st.branches.push({ port: pt, label: pt === 'yes' ? '是的話' : '不是的話', steps: walk(out[id][pt], depth + 1) }); });
          break;
        }
        if (fam === 'loop' && conn.indexOf('body') >= 0) {
          st.branches.push({ port: 'body', label: portLabel(n, 'body'), steps: walk(out[id].body, depth + 1) });
          id = out[id].done || null; if (id) st.after = 'done'; continue;
        }
        var main = ports[0];
        if (conn.length === 1 && conn[0] === main) { id = out[id][main]; continue; }
        if (!conn.length) break;
        conn.forEach(function (pt) { st.branches.push({ port: pt, label: portLabel(n, pt), steps: walk(out[id][pt], depth + 1) }); });
        break;
      }
      return steps;
    }
    var trig = byId[r.trigger];
    var first = trig && out[r.trigger] ? out[r.trigger].then || out[r.trigger][Object.keys(out[r.trigger])[0]] : null;
    if (trig) seen[r.trigger] = 1;
    var flow = walk(first, 0);
    var loose = (r.nodes || []).filter(function (n) { return !seen[n.id]; }).map(function (n) { return { id: n.id, type: n.type, family: famOf(n), text: nodeText(n, p, nm) }; });
    return { trigger: trig ? { id: trig.id, type: trig.type, text: nodeText(trig, p, nm) } : null, flow: flow, loose: loose };
  }

  // ═════════════════════════════ 測試室 ═════════════════════════════
  var DIFF = { easy: { zh: '新手', err: 5 }, normal: { zh: '普通', err: 1 }, hard: { zh: '困難', err: 0.25 } };
  /** 開一局：cfg＝{ seed, seats:[{ controller:'human'|'bot', difficulty }] } → { adapter, match, project, seats } */
  function start(project, cfg) {
    cfg = cfg || {};
    var Rr = R(), Ee = E();
    var ad = Rr.adapter(project);   // 不合格會丟 PROJECT_INVALID（errors 在 e.errors）
    var list = (cfg.seats && cfg.seats.length ? cfg.seats : [{ controller: 'bot' }, { controller: 'bot' }]).slice(0, ad.manifest.maxSeats);
    while (list.length < ad.manifest.minSeats) list.push({ controller: 'bot' });
    var decl = (ad.project.seats && ad.project.seats.list) || [];
    var seats = Ee.seats(list.length, list.map(function (s, i) { return { name: (decl[i] && decl[i].name) || ('第 ' + (i + 1) + ' 位'), controller: s.controller === 'human' ? 'human' : 'bot', ownerId: 'user', difficulty: s.difficulty || 'normal' }; }));
    var match = Ee.create(ad, { seed: cfg.seed == null ? 1 : cfg.seed, seats: seats });
    return { adapter: ad, match: match, project: ad.project, seats: seats, steps: 0, lastFires: {} };
  }
  function payloadFor(la) { return la.input ? (la.input.kind === 'int' ? { value: la.input.default !== undefined ? la.input.default : la.input.min } : { picked: (la.input.default || la.input.from.slice(0, la.input.min || 1)).slice() }) : undefined; }
  function aiPick(match, seat, project, diff) {
    var port = match.port(seat), L = port.legal();
    if (!L.actions.length) return null;
    var lean = { risk: 0, depth: 0, err: (DIFF[diff] || DIFF.normal).err, collect: 0, story: 0, coop: 0, compete: 0 };
    var pick = AI() ? AI().choose(port.observe(), L.actions, { project: project, persona: { lean: lean }, rng: match.rng.bot(seat) }) : { legalActionId: (L.actions.filter(function (a) { return a.isDefault; })[0] || L.actions[0]).legalActionId };
    return L.actions.filter(function (a) { return a.legalActionId === pick.legalActionId; })[0] || L.actions[0];
  }
  function current(lab) { var o = lab.match.host.observe(); return o.over ? null : (o.current && o.current[0]) || null; }
  /** 走一步：輪到 AI 就替它走；輪到真人就回 { human:true, seat, actions } 不動。choice＝真人選的 legalActionId（可省略） */
  function step(lab, choice) {
    var m = lab.match;
    if (m.isOver()) return { over: true };
    var seat = current(lab);
    if (!seat) return { over: true };
    var s = lab.seats.filter(function (x) { return x.seatId === seat; })[0] || {};
    var port = m.port(seat), la;
    if (choice) la = port.legal().actions.filter(function (a) { return a.legalActionId === choice; })[0];
    else if (s.controller === 'human') return { human: true, seat: seat, actions: port.legal().actions };
    else la = aiPick(m, seat, lab.project, s.difficulty);
    if (!la) return { stuck: true, seat: seat };
    var before = firesOf(lab);
    var pl = payloadFor(la);
    var res = port.act(la.legalActionId, pl ? { payload: pl } : undefined);
    lab.steps++;
    var after = firesOf(lab), fired = [];
    Object.keys(after).forEach(function (k) { var dlt = after[k] - (before[k] || 0); if (dlt > 0) fired.push({ id: k, n: dlt }); });
    lab.lastFires = after;
    return { seat: seat, action: la, result: res, fired: fired, over: m.isOver() };
  }
  function firesOf(lab) { var g = lab.match.host.observe(); return (g.private && g.private.stats && g.private.stats.fires) || {}; }
  /** 跑完整局（測試與無頭批次用） */
  function runToEnd(lab, cap) { var n = 0, r; cap = cap || 4000; while (!lab.match.isOver() && n < cap) { r = step(lab); if (r.human || r.stuck) return r; if (r.result && !r.result.accepted) return r; n++; } return { over: lab.match.isOver(), steps: n }; }
  /** 把好幾份 BGProjectAI.batch 的報告（每份可能只有 1 局）合成一份 */
  function merge(reps, meta) {
    meta = meta || {};
    var s = { games: 0, finished: 0, avgRounds: 0, avgActions: 0, maxRounds: 0, minRounds: 0, winRateBySeat: {}, winsBySeat: {}, draws: 0, reasons: {}, ruleFires: {}, neverFired: [], budgetPeak: 0, rejected: 0, topRules: [] };
    var seeds = [], failures = [], rounds = 0, acts = 0, mins = [], bySeatCount = {}, hash = '';
    (reps || []).forEach(function (r) {
      if (!r) return;
      var t = r.stats; hash = r.rulesHash || hash;
      seeds = seeds.concat(r.seeds || []); failures = failures.concat(r.failures || []);
      s.games += t.games; s.finished += t.finished; s.draws += t.draws; s.rejected += t.rejected; s.budgetPeak = Math.max(s.budgetPeak, t.budgetPeak);
      rounds += t.avgRounds * t.finished; acts += t.avgActions * t.finished;
      if (t.finished) { s.maxRounds = Math.max(s.maxRounds, t.maxRounds); mins.push(t.minRounds); }
      Object.keys(t.reasons).forEach(function (k) { s.reasons[k] = (s.reasons[k] || 0) + t.reasons[k]; });
      Object.keys(t.ruleFires).forEach(function (k) { s.ruleFires[k] = (s.ruleFires[k] || 0) + t.ruleFires[k]; });
      Object.keys(t.winsBySeat).forEach(function (k) { s.winsBySeat[k] = (s.winsBySeat[k] || 0) + t.winsBySeat[k]; });
      // 每份報告的「幾人局」局數：從勝率反推不準，所以另外記
      Object.keys(r._seatGames || {}).forEach(function (k) { bySeatCount[k] = (bySeatCount[k] || 0) + r._seatGames[k]; });
    });
    s.avgRounds = s.finished ? Math.round(rounds / s.finished * 10) / 10 : 0;
    s.avgActions = s.finished ? Math.round(acts / s.finished * 10) / 10 : 0;
    s.minRounds = mins.length ? Math.min.apply(null, mins) : 0;
    Object.keys(s.winsBySeat).forEach(function (k) { var tot = bySeatCount[k.split('/')[1]] || 1; s.winRateBySeat[k] = Math.round(s.winsBySeat[k] / tot * 1000) / 10; });
    var rules = meta.rules || [];
    s.neverFired = rules.filter(function (r) { return r.enabled !== false && !s.ruleFires[r.id]; }).map(function (r) { return r.id; });
    s.topRules = Object.keys(s.ruleFires).sort(function (a, b) { return s.ruleFires[b] - s.ruleFires[a] || (a < b ? -1 : 1); }).slice(0, 8).map(function (id) { return { id: id, name: ((rules.filter(function (r) { return r.id === id; })[0]) || {}).name || id, fires: s.ruleFires[id] }; });
    return { projectId: meta.projectId || null, versionId: meta.versionId || null, seed: seeds[0] == null ? null : seeds[0], seeds: seeds, rulesHash: hash, games: s.games, stats: s, failures: failures.slice(0, 50), cancelled: !!meta.cancelled };
  }
  /** 一局的批次報告（給 Worker 與主執行緒分批共用）：在 BGProjectAI.batch 的結果上補「幾人局」的局數 */
  function batchOne(project, seed, nSeats) {
    var r = AI().batch(project, { games: 1, seedBase: seed, seats: nSeats });
    r._seatGames = {}; if (r.stats.finished) r._seatGames[nSeats] = 1;
    return r;
  }
  /** 把凍結版本登錄成俱樂部可以開桌的遊戲（俱樂部頁載入本檔與規則引擎後呼叫）→ Promise<[gameId]>
   *  每份企劃最新的版本：遊戲庫可以開新桌。比較舊、但還有存檔（進行中或已結束）引用的版本：也登錄，標 archived——
   *  遊戲庫不列，但房間可以續玩、可以重播（凍結的承諾：之後再改企劃，不會改到用這一版開的對局與存檔）。 */
  function registerVersions(store, rules, BG) {
    if (!store || !rules || !BG) return Promise.resolve([]);
    var ml = store.matches && typeof store.matches.list === 'function' ? store.matches.list({}) : Promise.resolve([]);
    return Promise.all([store.projects.list(), ml]).then(function (r) {
      var list = r[0] || [], saved = {}, want = [];
      (r[1] || []).forEach(function (m) { if (m && /\.v\d+$/.test(m.gameId || '')) saved[m.gameId] = 1; });
      list.forEach(function (p) {
        for (var n = 1; n <= (p.published | 0); n++) {
          var gid = gameIdFor(p.id, n), latest = n === p.published;
          if (latest || saved[gid]) want.push({ pid: p.id, n: n, gid: gid, latest: latest });
          delete saved[gid];
        }
      });
      // 企劃已經刪掉、但還有存檔的版本：用 gameId 反推（版本表不會跟著企劃刪）
      Object.keys(saved).forEach(function (gid) { var mm = /^(.*)\.v(\d+)$/.exec(gid); if (mm) want.push({ pid: mm[1], n: +mm[2], gid: gid, latest: false }); });
      return Promise.all(want.map(function (w) {
        var have = BG.games.get(w.gid);
        if (have) {
          var arch = !!(have.extra && have.extra.archived);
          if (arch === w.latest) try { BG.games.attach(w.gid, { extra: { archived: !w.latest } }); } catch (e) { /* 略過 */ }
          return w.gid;
        }
        return store.versions.get(w.pid + '@' + w.n).then(function (v) {
          if (!v || !v.data) return null;
          try { rules.register(asGame(v.data, w.gid, v.name + ' v' + v.n), { archived: !w.latest }); return w.gid; } catch (e) { return null; }
        });
      }));
    }).then(function (ids) { return ids.filter(Boolean); });
  }

  var API = {
    version: '1.0.0',
    model: { scope: scope, fromTemplate: fromTemplate, blank: blank, summary: summary, board: board, tile: tile, card: card, rule: rule, node: node, defaultParams: defaultParams, gameIdFor: gameIdFor, asGame: asGame, nameOf: nameOf, TYPE_ASSET: TYPE_ASSET },
    ops: ops, history: history, locate: locate, marks: marks,
    text: { expr: exprText, set: setText, filter: filterText, node: nodeText, blocks: blocks, port: portLabel, names: names, CTX_ZH: CTX_ZH, PROP_ZH: PROP_ZH, CMP_ZH: CMP_ZH, ENV_ZH: ENV_ZH, PORT_ZH: PORT_ZH, OP_ZH: OP_ZH, SYS_ZH: SYS_ZH },
    lab: { start: start, step: step, current: current, aiPick: aiPick, runToEnd: runToEnd, merge: merge, batchOne: batchOne, registerVersions: registerVersions, DIFF: DIFF, payloadFor: payloadFor }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.BGWorkshop = Object.assign(root.BGWorkshop || {}, API);
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this)));

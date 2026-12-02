/* 餘溫・桌遊工坊 — 專案驗證（os/bg-validate.js）
 * 一般 <script> 載入後是 window.BGValidate；Node 可以 require。要先載入 bg-nodes.js。不碰 DOM、不執行任何專案內容。
 *
 *   BGValidate.project(p, { strict }) → { ok, errors:[{ code, msg, path }], warnings:[…], project（正規化後的新物件） }
 *   BGValidate.migrate(p) → { ok, project, from, errors }      schemaVersion 1 是目前版本；更新的版本一律拒絕，不猜
 *   BGValidate.parse(text) → { ok, doc, errors }                匯入檔的安全解析（大小、危險鍵、外層格式）；BGStore.importProject 也會做同樣的事
 *   BGValidate.rule(rule, project) → { errors, warnings }       單條規則的靜態檢查（工坊編輯器逐條即時檢查用）
 *   BGValidate.SCHEMA_VERSION、BGValidate.LIMITS
 *
 * 匯入的檔案一律先過這裡；驗證不過的檔案不渲染任何內容。檢查項目：
 *   1 結構：只接受已知欄位（不認得的丟掉並警告）、型別與範圍、id 格式 ^[a-z][a-z0-9_]{0,47}$、同類不重複、
 *     上限（規則 ≤400、每條規則節點 ≤120、變數 ≤256、區域 ≤128、卡牌種類 ≤2,000、地塊 ≤2,000、字串 ≤2,000 字、陣列 ≤4,096、巢狀 ≤32 層）、
 *     __proto__／constructor／prototype 這類鍵直接拒絕。
 *   2 參照：每個 id 都指得到東西（資源、區域、階段、分區、地塊、卡牌、規則、骰子、變數）。
 *   3 規則：節點 type 在白名單、參數照 schema、運算式結構與型別、必填參數、選擇節點有預設、loop.while 有 max、
 *     輸出埠存在、同一個埠最多一條邊、執行圖無環（循環檢測）、到不了的節點（警告）、情境鍵在這裡有沒有值。
 *   4 事件因果：規則 A 產生的事件會觸發規則 B…形成環 →「可能互相觸發」警告（執行時有上限擋著）。
 *   5 公平：任何骰子有 weights → manifest.dice＝'weighted'（公開對局要標示）。
 *   6 終局：至少一個勝負節點（strict 時是錯誤，平常是警告）；manifest.maxRounds 必填（最後的保底）。
 * 錯誤訊息是繁體中文，path 指得出位置：例如 rules[3](r_land_rent).nodes[2](n3).params.amount。
 */
(function (root) {
  'use strict';

  var N = root.BGNodes || (typeof require === 'function' ? require('./bg-nodes.js') : null);
  var SCHEMA_VERSION = 1;
  var COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  var LIMITS = { rules: 400, nodesPerRule: 120, variables: 256, zones: 128, cards: 2000, tiles: 2000, str: 2000, arr: 4096, depth: 32, bytes: 2 * 1024 * 1024, resources: 64, phases: 32, dice: 16, pieces: 64, statuses: 64, rarities: 16, districts: 64, edges: 400 };
  var ID = /^[a-z][a-z0-9_]{0,47}$/;
  var RESERVED = /^(s\d+|k\d+|p_.*|spectator|god)$/;
  var DANGER = { __proto__: 1, constructor: 1, prototype: 1 };
  var own = Object.prototype.hasOwnProperty;
  function has(o, k) { return !!o && typeof o === 'object' && own.call(o, k); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  var CATEGORIES = ['card', 'deduction', 'party', 'bluff', 'abstract', 'mystery', 'rpg', 'economy', 'workshop'];
  var DIRECTIONS = ['hand', 'tcg', 'dbg', 'faction', 'property', 'chess', 'dungeon', 'worker', 'railway', 'tile', 'story', 'auction', 'asymmetric', 'custom'];
  var SHAPES = ['ring', 'grid', 'hex', 'spiral', 'islands', 'multilevel', 'modular', 'none'];
  var SIDES = [4, 6, 8, 10, 12, 20, 24, 100];
  var EDGE_KINDS = ['road', 'rail', 'bridge', 'stairs', 'portal'];
  var LOOKS = ['foil-holo', 'emboss-gold', 'glass', 'parchment', 'velvet-silver', 'pearl-candy', 'stardust', 'aurora', 'liquid-metal', 'crystal', 'glitch', 'ink-flow', 'embroidery', 'woodcut', 'ceramic', 'petals', 'ripple'];
  var SIZES = ['standard', 'jp-small', 'tarot', 'mini', 'square', 'hero', 'event-long', 'digital', 'round', 'hex', 'custom-shape'];

  // ───────── 0 原始資料的安全檢查（在任何其他事情之前） ─────────
  function scan(v, path, depth, out) {
    if (out.length > 20) return;
    if (depth > LIMITS.depth) { out.push(err('LIMIT', '巢狀太深（上限 ' + LIMITS.depth + ' 層）', path)); return; }
    if (v === null || typeof v === 'boolean') return;
    if (typeof v === 'number') { if (!isFinite(v)) out.push(err('SCHEMA', '數字不合法', path)); return; }
    if (typeof v === 'string') { if (v.length > LIMITS.str) out.push(err('LIMIT', '文字太長（上限 ' + LIMITS.str + ' 字）', path)); return; }
    if (Array.isArray(v)) { if (v.length > LIMITS.arr) { out.push(err('LIMIT', '清單太長（上限 ' + LIMITS.arr + ' 項）', path)); return; } v.forEach(function (x, i) { scan(x, path + '[' + i + ']', depth + 1, out); }); return; }
    if (typeof v === 'object') {
      var proto = Object.getPrototypeOf(v);
      if (proto !== Object.prototype && proto !== null) { out.push(err('SCHEMA', '不是純資料物件', path)); return; }
      var keys = Object.getOwnPropertyNames(v);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (own.call(DANGER, k) || k === '__proto__') { out.push(err('DANGEROUS_KEY', '不允許的欄位名稱「' + k + '」', path)); return; }
        if (k.length > 64) { out.push(err('SCHEMA', '欄位名稱太長', path)); return; }
        scan(v[k], path + '.' + k, depth + 1, out);
      }
      return;
    }
    out.push(err('SCHEMA', '不是 JSON 可以表示的值（' + typeof v + '）', path));
  }
  function err(code, msg, path) { return { code: code, msg: msg, path: path || '$' }; }

  function parse(text) {
    if (typeof text !== 'string') return { ok: false, errors: [err('NOT_TEXT', '檔案內容讀不出來。')] };
    if (text.length > LIMITS.bytes) return { ok: false, errors: [err('TOO_LARGE', '檔案太大（上限 2 MB）。')] };
    var doc;
    try { doc = JSON.parse(text, function (k, v) { if (k === '__proto__' || k === 'constructor' || k === 'prototype') throw new Error('danger:' + k); return v; }); }
    catch (e) { return { ok: false, errors: [/^danger:/.test(e.message) ? err('DANGEROUS_KEY', '檔案裡有不允許的欄位名稱（' + e.message.slice(7) + '）。') : err('NOT_JSON', '這不是有效的 JSON 檔。')] }; }
    if (!isObj(doc) || doc.fmt !== 'warmth-boardgame-project' || !isObj(doc.project)) return { ok: false, errors: [err('NOT_PROJECT', '這不是桌遊工坊的企劃檔。')] };
    return { ok: true, doc: doc, errors: [] };
  }

  // ───────── 1 版本遷移 ─────────
  /** 舊檔一律先遷移再驗證；新版本（比這支程式知道的還新）拒絕。n → n+1 的步驟加在 STEPS。 */
  var STEPS = {};
  function migrate(p) {
    if (!isObj(p)) return { ok: false, errors: [err('SCHEMA', '企劃不是物件')] };
    var v = p.schemaVersion === undefined ? 1 : p.schemaVersion, from = v, out = clone(p);
    if (!Number.isInteger(v) || v < 1) return { ok: false, errors: [err('VERSION', 'schemaVersion 不對（' + JSON.stringify(v) + '）', '$.schemaVersion')] };
    if (v > SCHEMA_VERSION) return { ok: false, errors: [err('VERSION', '這個企劃是用比較新的工坊做的（格式第 ' + v + ' 版），這裡只認得到第 ' + SCHEMA_VERSION + ' 版。', '$.schemaVersion')] };
    while (v < SCHEMA_VERSION) { if (!STEPS[v]) return { ok: false, errors: [err('VERSION', '沒有第 ' + v + ' 版的升級步驟')] }; out = STEPS[v](out); v++; }
    out.schemaVersion = SCHEMA_VERSION;
    return { ok: true, project: out, from: from, errors: [] };
  }

  // ───────── 2 結構（已知欄位、型別、範圍） ─────────
  /* 欄位描述：'id' 'str' 'text'（≤2000）'int' 'bool' 'any'（交給後面專門檢查） ['enum', 值…] { o: 欄位表 } { a: 項目, max } { opt: 描述 }（可以省略或 null） */
  function O(f) { return { o: f }; }
  function A(item, max) { return { a: item, max: max || LIMITS.arr }; }
  function opt(d) { return { opt: d }; }
  function en() { return ['enum'].concat(Array.prototype.slice.call(arguments)); }
  var NAME = { any: 1 };   // 卡名：字串或 { 'zh-Hant', en }
  var S = {
    manifest: O({ id: 'gid', name: 'str', nameEn: opt('str'), nameI18n: opt('any'), category: ['enum'].concat(CATEGORIES), direction: ['enum'].concat(DIRECTIONS), minSeats: opt('int'), maxSeats: opt('int'), rulesVersion: opt('str'), gameVersion: opt('str'),
      estMinutes: opt(A('int', 2)), difficulty: opt('int'), publicInfo: opt(A('str', 32)), privateInfo: opt(A('str', 32)), voice: opt('bool'), aiLevel: opt('str'), dice: opt('str'), maxRounds: 'int', maxActions: opt('int'), blurb: opt('text'), cover: opt('str'), currency: opt('id') }),
    seats: O({ min: 'int', max: 'int', list: A(O({ id: 'id', name: 'str', color: opt('color'), team: opt('str'), roleDeck: opt('str') }), 16) }),
    phases: A(O({ id: 'id', name: 'str', actions: opt(A('str', 64)), auto: opt('bool'), next: opt('id') }), LIMITS.phases),
    resources: A(O({ id: 'id', name: 'str', icon: opt('str'), init: 'int', min: opt('int'), max: opt('int'), visible: opt(en('public', 'owner')), kind: opt(en('currency', 'point', 'item', 'token')) }), LIMITS.resources),
    variables: A(O({ id: 'id', name: 'str', scope: en('game', 'seat', 'tile', 'card', 'piece'), type: en('int', 'bool', 'enum', 'list'), init: opt('any'), min: opt('int'), max: opt('int'), values: opt(A('str', 64)), maxLen: opt('int'), visible: opt(en('public', 'owner', 'hidden')) }), LIMITS.variables),
    zones: A(O({ id: 'id', name: 'str', kind: en('deck', 'hand', 'discard', 'market', 'display', 'bank', 'tableau'), owner: en('shared', 'perSeat'), visibility: en('public', 'owner', 'hidden', 'topOnly'), ordered: opt('bool'), capacity: opt('int') }), LIMITS.zones),
    dice: A(O({ id: 'id', name: 'str', sides: 'int', faces: opt(A('str', 100)), weights: opt(A('int', 100)) }), LIMITS.dice),
    rarities: A(O({ id: 'id', name: 'str', color: opt('color'), weight: opt('int') }), LIMITS.rarities),
    cards: A(O({ id: 'id', name: NAME, type: ['enum'].concat(N.CARD_TYPES.map(function (c) { return c.id; })), faction: opt(O({ id: 'id', beats: opt(A('id', 16)), weakTo: opt(A('id', 16)) })), rarity: opt('id'),
      cost: opt(A(O({ res: 'id', amount: 'int' }), 8)), stats: opt('any'), skill: opt(O({ ruleRef: opt('id'), text: opt('text') })), timing: opt(en('onDraw', 'onPlay', 'onTurnStart', 'onTurnEnd', 'onDiscard', 'passive')),
      target: opt(O({ kind: en('self', 'seat', 'otherSeat', 'piece', 'tile', 'none'), filter: opt('any') })), duration: opt('any'), limit: opt(O({ perDeck: opt('int') })), visibility: opt('any'), tags: opt(A('str', 32)),
      count: opt('int'), size: opt(['enum'].concat(SIZES)), look: opt(['enum'].concat(LOOKS)), art: opt(O({ kind: en('procedural', 'upload', 'asset'), seed: opt('int'), assetRef: opt('str'), assetId: opt('str') })), flavor: opt('text') }), LIMITS.cards),
    pieces: A(O({ id: 'id', name: 'str', kind: en('person', 'animal', 'vehicle', 'building', 'token', 'marker', 'chip'), assetRef: opt('str'), owner: en('seat', 'none'), color: opt('color') }), LIMITS.pieces),
    boards: A(O({ id: 'id', name: 'str', shape: ['enum'].concat(SHAPES), floors: opt(A(O({ id: 'id', name: 'str', y: opt('int') }), 8)), districts: opt(A(O({ id: 'id', name: 'str', color: opt('color'), theme: opt('str'), blurb: opt('text') }), LIMITS.districts)),
      zones: opt(A(O({ id: 'id', floor: opt('id'), bbox: opt(A('int', 4)) }), 64)),
      tiles: A(O({ tileId: 'id', districtId: opt('id'), type: ['enum'].concat(N.TILE_TYPES.map(function (t) { return t.id; })), position: O({ x: 'int', z: 'int', floor: opt('id'), yaw: opt('int'), zone: opt('id') }),
        adjacent: opt(A(O({ to: 'id', kind: ['enum'].concat(EDGE_KINDS) }), 8)), ruleRef: opt('str'), assetRef: opt('str'), building: opt('str'), name: 'str', blurb: opt('text'), props: opt('any'), level: opt('int'), maxLevel: opt('int'), owner: opt('id'),
        state: opt(O({ built: opt('bool'), revealed: opt('bool'), flags: opt('any'), asset: opt('str') })) }), LIMITS.tiles),
      portals: opt(A('any', 0)), subBoards: opt(A('any', 0)) }), 4),
    env: O({ time: opt('str'), weather: opt('str'), season: opt('str'), festival: opt('str'), options: opt(O({ time: opt(A('str', 16)), weather: opt(A('str', 16)), season: opt(A('str', 16)), festival: opt(A('str', 16)) })) }),
    statuses: A(O({ id: 'id', name: 'str', icon: opt('str'), stack: opt('bool') }), LIMITS.statuses),
    rules: A(O({ id: 'id', name: 'str', enabled: opt('bool'), trigger: 'id', nodes: A(O({ id: 'id', type: 'str', params: opt('any'), x: opt('int'), y: opt('int'), note: opt('text') }), LIMITS.nodesPerRule),
      edges: A(O({ from: 'id', port: 'str', to: 'id' }), LIMITS.edges), priority: opt('int'), once: opt(en('none', 'perTurn', 'perRound', 'perGame')), timing: opt(en('after', 'before', 'instead')), note: opt('text') }), LIMITS.rules),
    meta: O({ author: opt('str'), createdWith: opt('str'), templateId: opt('str'), notes: opt('text'), howto: opt(A(O({ title: 'str', text: 'text' }), 16)), credits: opt('text') })
  };
  var ROOT = { schemaVersion: 'int', manifest: S.manifest, seats: S.seats, phases: S.phases, resources: S.resources, variables: opt(S.variables), zones: opt(S.zones), dice: opt(S.dice), rarities: opt(S.rarities),
    cards: opt(S.cards), pieces: opt(S.pieces), boards: S.boards, env: opt(S.env), statuses: opt(S.statuses), rules: S.rules, meta: opt(S.meta) };

  function shape(v, d, path, ctx) {
    if (d && d.opt) { if (v === undefined || v === null) return undefined; d = d.opt; }
    if (v === undefined) { ctx.e('SCHEMA', '少了必填欄位', path); return undefined; }
    if (d === 'any') return clone(v);
    if (d === NAME) {
      if (typeof v === 'string') return clean(v, 80);
      if (isObj(v) && typeof v['zh-Hant'] === 'string') { var o = { 'zh-Hant': clean(v['zh-Hant'], 80) }; if (typeof v.en === 'string') o.en = clean(v.en, 80); return o; }
      ctx.e('SCHEMA', '名稱要是文字，或 { "zh-Hant": 中文名 }', path); return undefined;
    }
    if (d === 'id' || d === 'gid') {
      if (typeof v !== 'string' || !(d === 'gid' ? /^[a-z0-9][a-z0-9_.-]{0,63}$/ : ID).test(v)) { ctx.e('BAD_ID', 'id 格式不對（小寫英文開頭，只能用小寫英數字與底線，48 字內）：' + JSON.stringify(String(v).slice(0, 40)), path); return undefined; }
      return v;
    }
    if (d === 'color') {
      // 顏色只收 #rgb／#rrggbb（含透明度）：顏色會放進 style 與 SVG 屬性，外來的字串不能帶 url()、引號或角括號
      if (typeof v !== 'string' || !COLOR.test(v)) { ctx.e('BAD_COLOR', '顏色要寫成 #RRGGBB（例：#C96A5A）：' + JSON.stringify(String(v).slice(0, 24)), path); return undefined; }
      return v;
    }
    if (d === 'str' || d === 'text') { if (typeof v !== 'string') { ctx.e('SCHEMA', '要是文字', path); return undefined; } return clean(v, d === 'str' ? 200 : LIMITS.str); }
    if (d === 'int') { if (!Number.isInteger(v) || Math.abs(v) > 2147483647) { ctx.e('SCHEMA', '要是整數（不能有小數；倍率請用千分比）', path); return undefined; } return v; }
    if (d === 'bool') { if (typeof v !== 'boolean') { ctx.e('SCHEMA', '要是 true 或 false', path); return undefined; } return v; }
    if (Array.isArray(d) && d[0] === 'enum') { if (d.slice(1).indexOf(v) < 0) { ctx.e('SCHEMA', '不認得的值 ' + JSON.stringify(v) + '（可以用：' + d.slice(1).join('、') + '）', path); return undefined; } return v; }
    if (d.a) {
      if (!Array.isArray(v)) { ctx.e('SCHEMA', '要是清單', path); return undefined; }
      if (v.length > d.max) { ctx.e('LIMIT', '太多項（上限 ' + d.max + '）', path); return undefined; }
      return v.map(function (x, i) { return shape(x, d.a, path + '[' + i + ']' + label(x), ctx); }).filter(function (x) { return x !== undefined; });
    }
    if (d.o) {
      if (!isObj(v)) { ctx.e('SCHEMA', '要是物件', path); return undefined; }
      var out = {};
      Object.keys(v).forEach(function (k) { if (!has(d.o, k)) ctx.w('UNKNOWN_FIELD', '不認得的欄位「' + k + '」，已略過', path + '.' + k); });
      Object.keys(d.o).forEach(function (k) { var r = shape(v[k], d.o[k], path + '.' + k, ctx); if (r !== undefined) out[k] = r; });
      return out;
    }
    return undefined;
  }
  function clean(s, max) { return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, max); }
  function label(x) { return isObj(x) ? (typeof x.id === 'string' ? '(' + x.id.slice(0, 48) + ')' : typeof x.tileId === 'string' ? '(' + x.tileId.slice(0, 48) + ')' : '') : ''; }

  // ───────── 3 運算式 ─────────
  var SETKEYS = { tiles: 'set:tile', seats: 'set:seat', zone: 'set:card', pieces: 'set:piece', list: 'set:id', top: 'set' };
  var TILE_FILTER = { type: 1, district: 1, owner: 1, built: 1, levelMin: 1, levelMax: 1, ids: 1, notIds: 1, flag: 1, revealed: 1 };
  var IDISH = { seat: 1, tile: 1, card: 1, piece: 1, id: 1, str: 1, any: 1, null: 1 };
  function propType(name) {
    if (typeof name !== 'string') return null;
    var kinds = Object.keys(N.PROPS);
    for (var i = 0; i < kinds.length; i++) {
      var tbl = N.PROPS[kinds[i]];
      if (has(tbl, name)) return tbl[name];
      var pre = name.indexOf(':') > 0 ? name.slice(0, name.indexOf(':') + 1) : null;
      if (pre && has(tbl, pre) && /^[a-z][a-z0-9_]{0,47}$/.test(name.slice(pre.length))) return tbl[pre];
    }
    return null;
  }
  /** 回傳型別字串；有問題就記錯誤。scope＝這裡可以用的情境鍵 */
  function expr(e, path, X) {
    if (e === null) return 'null';
    if (typeof e === 'number') { if (!Number.isInteger(e)) X.e('EXPR', '數字要是整數', path); return 'int'; }
    if (typeof e === 'boolean') return 'bool';
    if (typeof e === 'string') return 'id';
    if (!isObj(e)) { X.e('EXPR', '運算式要是 { 種類: 內容 } 的物件', path); return 'any'; }
    var keys = Object.keys(e);
    if (keys.length !== 1) { X.e('EXPR', '運算式只能有一個鍵（現在是：' + keys.join('、') + '）', path); return 'any'; }
    var k = keys[0], a = e[k], p = path + '.' + k;
    switch (k) {
      case 'lit':
        if (typeof a === 'number') { if (!Number.isInteger(a)) X.e('EXPR', '數字要是整數（倍率用千分比）', p); return 'int'; }
        if (typeof a === 'boolean') return 'bool';
        if (a === null) return 'null';
        if (typeof a === 'string') { if (a.length > 200) X.e('EXPR', '字面文字太長', p); return 'id'; }
        if (Array.isArray(a) && a.every(function (x) { return typeof x === 'string'; })) return 'set:id';
        X.e('EXPR', '字面值只能是整數、真假、文字或 null', p); return 'any';
      case 'ctx':
        if (typeof a !== 'string' || !has(N.CTX, a)) { X.e('EXPR', '不認得的情境鍵 ' + JSON.stringify(a) + '（可以用：' + Object.keys(N.CTX).join('、') + '）', p); return 'any'; }
        if (X.scope && !has(X.scope, a)) X.e('CTX', '情境「' + a + '」在這裡沒有值（觸發或上游節點沒有提供）', p);
        return N.CTX[a] === 'list' ? 'list' : N.CTX[a];
      case 'var':
        if (!Array.isArray(a) || a.length !== 3) { X.e('EXPR', 'var 要寫成 [範圍, 對象, 名稱]', p); return 'any'; }
        if (['game', 'seat', 'tile'].indexOf(a[0]) < 0) X.e('EXPR', '變數範圍只能是 game、seat、tile', p);
        var D = X.ids.variables[a[2]];
        if (!D) { X.e('REF', '沒有這個變數：' + JSON.stringify(a[2]), p); return 'any'; }
        if ((D.scope || 'game') !== a[0]) X.e('EXPR', '變數「' + a[2] + '」的範圍是 ' + (D.scope || 'game') + '，不是 ' + a[0], p);
        if (a[0] !== 'game') expr(a[1], p + '[1]', X); else if (a[1] !== null) X.e('EXPR', 'game 範圍的對象要填 null', p);
        return D.type === 'int' ? 'int' : D.type === 'bool' ? 'bool' : D.type === 'list' ? 'list' : 'str';
      case 'res':
        if (!Array.isArray(a) || a.length !== 2) { X.e('EXPR', 'res 要寫成 [席位, 資源 id]', p); return 'int'; }
        want(expr(a[0], p + '[0]', X), 'seat', p + '[0]', X);
        if (!X.ids.resources[a[1]]) X.e('REF', '沒有這個資源：' + JSON.stringify(a[1]), p);
        return 'int';
      case 'prop':
        if (!Array.isArray(a) || a.length !== 2) { X.e('EXPR', 'prop 要寫成 [對象, 屬性]', p); return 'any'; }
        if (typeof a[0] === 'string') {
          if (a[0].indexOf('ctx:') !== 0) X.e('EXPR', '對象要是運算式，或 "ctx:鍵" 的簡寫', p);
          else expr({ ctx: a[0].slice(4) }, p + '[0]', X);
        } else expr(a[0], p + '[0]', X);
        var pt = propType(a[1]);
        if (!pt) { X.e('EXPR', '不認得的屬性 ' + JSON.stringify(a[1]), p); return 'any'; }
        return pt;
      case 'op':
        if (!Array.isArray(a) || N.OPS.indexOf(a[0]) < 0) { X.e('EXPR', '算式要寫成 [名稱, a, b]（名稱：' + N.OPS.join('、') + '）', p); return 'int'; }
        var ar = a[0] === 'neg' || a[0] === 'abs' ? 1 : a[0] === 'clamp' ? 3 : 2;
        if (a.length - 1 !== ar) X.e('EXPR', a[0] + ' 需要 ' + ar + ' 個參數', p);
        for (var i = 1; i < a.length; i++) want(expr(a[i], p + '[' + i + ']', X), 'int', p + '[' + i + ']', X);
        return 'int';
      case 'cmp':
        if (!Array.isArray(a) || a.length !== 3 || N.CMPS.indexOf(a[0]) < 0) { X.e('EXPR', '比較要寫成 [eq|ne|lt|le|gt|ge, a, b]', p); return 'bool'; }
        var ta = expr(a[1], p + '[1]', X), tb = expr(a[2], p + '[2]', X);
        if (['lt', 'le', 'gt', 'ge'].indexOf(a[0]) >= 0) { want(ta, 'int', p + '[1]', X); want(tb, 'int', p + '[2]', X); }
        return 'bool';
      case 'bool':
        if (!Array.isArray(a) || ['and', 'or', 'not'].indexOf(a[0]) < 0 || (a[0] === 'not' ? a.length !== 2 : a.length < 2)) { X.e('EXPR', '邏輯要寫成 [and|or|not, …]', p); return 'bool'; }
        for (var j = 1; j < a.length; j++) want(expr(a[j], p + '[' + j + ']', X), 'bool', p + '[' + j + ']', X);
        return 'bool';
      case 'if':
        if (!Array.isArray(a) || a.length !== 3) { X.e('EXPR', 'if 要寫成 [條件, 是, 否]', p); return 'any'; }
        want(expr(a[0], p + '[0]', X), 'bool', p + '[0]', X);
        var t1 = expr(a[1], p + '[1]', X), t2 = expr(a[2], p + '[2]', X);
        return t1 === t2 ? t1 : 'any';
      case 'has':
        if (!Array.isArray(a) || a.length !== 3) { X.e('EXPR', 'has 要寫成 [席位, 資源, 數量]', p); return 'bool'; }
        want(expr(a[0], p + '[0]', X), 'seat', p + '[0]', X);
        if (!X.ids.resources[a[1]]) X.e('REF', '沒有這個資源：' + JSON.stringify(a[1]), p);
        want(expr(a[2], p + '[2]', X), 'int', p + '[2]', X);
        return 'bool';
      case 'env': if (N.ENV_KEYS.indexOf(a) < 0) X.e('EXPR', '環境只能是 ' + N.ENV_KEYS.join('、'), p); return 'str';
      case 'sys': if (!has(N.SYS, a)) { X.e('EXPR', '不認得的內建值 ' + JSON.stringify(a), p); return 'any'; } return N.SYS[a];
      case 'count': setExpr(a, p, X); return 'int';
      case 'sum': if (!Array.isArray(a) || a.length !== 2) { X.e('EXPR', 'sum 要寫成 [集合, 屬性]', p); return 'int'; } setExpr(a[0], p + '[0]', X); if (!propType(a[1])) X.e('EXPR', '不認得的屬性 ' + JSON.stringify(a[1]), p); return 'int';
      case 'first': return setExpr(a, p, X).replace('set:', '').replace(/^set$/, 'id');
      case 'eval':
        if (!Array.isArray(a) || !has(N.EVALS, a[0])) { X.e('EXPR', '原生計算只能用：' + Object.keys(N.EVALS).join('、'), p); return 'int'; }
        var ev = N.EVALS[a[0]];
        if (a.length - 1 !== ev.args.length) X.e('EXPR', a[0] + ' 需要 ' + ev.args.length + ' 個參數', p);
        for (var m = 1; m < a.length; m++) want(expr(a[m], p + '[' + m + ']', X), ev.args[m - 1], p + '[' + m + ']', X);
        return ev.out;
    }
    if (has(SETKEYS, k)) return setExpr(e, path, X);
    X.e('EXPR', '不認得的運算式種類「' + k + '」', p);
    return 'any';
  }
  function setExpr(e, path, X) {
    if (isObj(e) && Object.keys(e).length === 1 && Object.keys(e)[0] === 'ctx') { var t = expr(e, path, X); return t === 'list' || t === 'any' || t === 'id' ? 'set:id' : (IDISH[t] ? 'set:' + t : t); }
    if (!isObj(e) || Object.keys(e).length !== 1 || !has(SETKEYS, Object.keys(e)[0])) { X.e('EXPR', '要是集合：tiles、seats、zone、pieces、list、top 其中一種', path); return 'set'; }
    var k = Object.keys(e)[0], a = e[k], p = path + '.' + k;
    if (k === 'tiles') { tileFilter(a, p, X); return 'set:tile'; }
    if (k === 'seats') {
      if (!isObj(a)) { X.e('EXPR', '席位篩選要是物件', p); return 'set:seat'; }
      Object.keys(a).forEach(function (q) { if (['alive', 'notActor', 'not'].indexOf(q) < 0) X.e('EXPR', '席位篩選不認得「' + q + '」', p); });
      if (has(a, 'not')) want(expr(a.not, p + '.not', X), 'seat', p + '.not', X);
      if (a.notActor && X.scope && !has(X.scope, 'actor')) X.e('CTX', 'notActor 需要情境 actor', p);
      return 'set:seat';
    }
    if (k === 'zone') {
      if (!Array.isArray(a) || a.length < 1 || a.length > 2) { X.e('EXPR', 'zone 要寫成 [區域 id, 席位?]', p); return 'set:card'; }
      var Z = X.ids.zones[a[0]];
      if (!Z) X.e('REF', '沒有這個區域：' + JSON.stringify(a[0]), p);
      else if (Z.owner === 'perSeat' && (a.length < 2 || a[1] === null)) X.e('EXPR', '個人區域「' + a[0] + '」要指定是誰的', p);
      if (a.length === 2 && a[1] !== null) want(expr(a[1], p + '[1]', X), 'seat', p + '[1]', X);
      return 'set:card';
    }
    if (k === 'pieces') { if (!isObj(a)) X.e('EXPR', '棋子篩選要是物件', p); else { if (has(a, 'owner')) expr(a.owner, p + '.owner', X); if (has(a, 'tile')) expr(a.tile, p + '.tile', X); } return 'set:piece'; }
    if (k === 'list') { if (!Array.isArray(a) || a.length > 64) { X.e('EXPR', 'list 要是 64 項以內的清單', p); return 'set:id'; } a.forEach(function (x, i) { want(expr(x, p + '[' + i + ']', X), 'id', p + '[' + i + ']', X); }); return 'set:id'; }
    if (k === 'top') { if (!Array.isArray(a) || a.length !== 2) { X.e('EXPR', 'top 要寫成 [集合, n]', p); return 'set'; } var st = setExpr(a[0], p + '[0]', X); want(expr(a[1], p + '[1]', X), 'int', p + '[1]', X); return st; }
    return 'set';
  }
  /** 這個運算式裡有沒有「掃整個集合」的部分（集合、count／sum／first、原生計算）。
   *  地塊篩選的 levelMin／levelMax／owner 會對每一格各算一次；裡面再放集合＝格數的 k 次方，所以不允許。 */
  var SCANS = { tiles: 1, seats: 1, zone: 1, pieces: 1, list: 1, top: 1, count: 1, sum: 1, first: 1, eval: 1 };
  function scans(v, d) {
    if (d > 40 || v === null || typeof v !== 'object') return false;
    if (Array.isArray(v)) return v.some(function (x) { return scans(x, d + 1); });
    return Object.keys(v).some(function (k) { return has(SCANS, k) || scans(v[k], d + 1); });
  }
  function tileFilter(a, p, X) {
    if (!isObj(a)) { X.e('EXPR', '地塊篩選要是物件', p); return; }
    ['levelMin', 'levelMax', 'owner'].forEach(function (q) { if (has(a, q) && isObj(a[q]) && scans(a[q], 0)) X.e('LIMIT', '地塊篩選的「' + q + '」不能再放集合或計數（每一格都要算一次，會讓規則跑不完）', p + '.' + q); });
    Object.keys(a).forEach(function (q) {
      if (!has(TILE_FILTER, q)) { X.e('EXPR', '地塊篩選不認得「' + q + '」', p); return; }
      var v = a[q];
      if (q === 'type') (Array.isArray(v) ? v : [v]).forEach(function (t) { if (!N.TILE_TYPES.some(function (x) { return x.id === t; })) X.e('REF', '沒有這種地塊類型：' + JSON.stringify(t), p + '.type'); });
      if (q === 'district') (Array.isArray(v) ? v : [v]).forEach(function (t) { if (!X.ids.districts[t]) X.e('REF', '沒有這個分區：' + JSON.stringify(t), p + '.district'); });
      if (q === 'ids' || q === 'notIds') { if (!Array.isArray(v)) X.e('EXPR', q + ' 要是地塊 id 清單', p); else v.forEach(function (t) { if (!X.ids.tiles[t]) X.e('REF', '沒有這個地塊：' + JSON.stringify(t), p + '.' + q); }); }
      if (q === 'owner' && typeof v === 'string' && ['self', 'other', 'none', 'any'].indexOf(v) < 0) X.e('EXPR', 'owner 只能是 self、other、none、any 或一個席位運算式', p);
      if (q === 'owner' && (v === 'self' || v === 'other') && X.scope && !has(X.scope, 'actor')) X.e('CTX', 'owner:"' + v + '" 需要情境 actor', p);
      if (q === 'owner' && isObj(v)) want(expr(v, p + '.owner', X), 'seat', p + '.owner', X);
      if (q === 'levelMin' || q === 'levelMax') want(expr(v, p + '.' + q, X), 'int', p + '.' + q, X);
      if ((q === 'built' || q === 'revealed') && typeof v !== 'boolean') X.e('EXPR', q + ' 要是 true 或 false', p);
    });
  }
  function want(t, w, path, X) {
    if (t === 'any' || w === 'any') return;
    if (w === 'int') { if (t !== 'int' && t !== 'null') X.e('TYPE', '這裡要數字，給的是' + TN(t), path); return; }
    if (w === 'bool') { if (t !== 'bool' && t !== 'int') X.e('TYPE', '這裡要真假，給的是' + TN(t), path); return; }
    if (w === 'set') { if (t.indexOf('set') !== 0 && t !== 'list') X.e('TYPE', '這裡要集合，給的是' + TN(t), path); return; }
    if (has(IDISH, w)) {
      if (!has(IDISH, t)) { X.e('TYPE', '這裡要' + TN(w) + '，給的是' + TN(t), path); return; }
      if (w !== 'id' && t !== 'id' && t !== 'str' && t !== 'null' && t !== w) X.e('TYPE', '這裡要' + TN(w) + '，給的是' + TN(t), path);
    }
  }
  function TN(t) { return { int: '數字', bool: '真假', seat: '玩家', tile: '地塊', card: '卡牌', piece: '棋子', id: 'id', str: '文字', list: '清單', null: '空值' }[t] || (String(t).indexOf('set') === 0 ? '集合' : String(t)); }

  // ───────── 4 規則 ─────────
  var PRODUCES = {
    'res.add': ['resChanged'], 'res.pay': ['resChanged'], 'item.give': ['resChanged'], 'item.use': ['resChanged'],
    'tile.setOwner': ['tileChanged'], 'tile.setLevel': ['tileChanged'], 'tile.build': ['tileChanged'], 'tile.reveal': ['tileChanged'],
    'piece.move': ['pieceEnter'], 'card.draw': ['cardDrawn'], 'zone.deal': ['cardDrawn'], 'card.play': ['cardPlayed'], 'env.set': ['envChanged'],
    'seat.out': ['seatOut'], 'rand.roll': ['diceRolled'], 'turn.end': ['turnEnd', 'turnStart', 'roundEnd', 'roundStart'], 'timer.turns': ['timer']
  };
  function checkRule(r, ri, X) {
    var base = 'rules[' + ri + '](' + r.id + ')', out = { produces: [], event: null, custom: null, emits: [], ends: false };
    var byId = {}, nodes = r.nodes || [];
    nodes.forEach(function (n, i) {
      var p = base + '.nodes[' + i + '](' + n.id + ')';
      if (has(byId, n.id)) X.e('DUP_ID', '節點 id 重複：' + n.id, p);
      byId[n.id] = { n: n, i: i, p: p };
    });
    var tn = byId[r.trigger];
    if (!tn) { X.e('NO_TRIGGER', '規則的 trigger 指向不存在的節點「' + r.trigger + '」', base + '.trigger'); return out; }
    var td = N.get(tn.n.type);
    if (!td || td.family !== 'trigger') { X.e('NO_TRIGGER', '規則的 trigger 必須是「觸發」家族的節點', base + '.trigger'); return out; }
    var trig = nodes.filter(function (n) { var d = N.get(n.type); return d && d.family === 'trigger'; });
    if (trig.length > 1) X.e('NO_TRIGGER', '一條規則只能有一個觸發節點（現在有 ' + trig.length + ' 個）', base);
    if (r.timing && r.timing !== 'after') X.w('RESEARCH', 'timing「' + r.timing + '」研究中，目前一律當作 after', base + '.timing');
    if (r.priority !== undefined && (r.priority < -99 || r.priority > 99)) X.e('SCHEMA', 'priority 要在 −99…99', base + '.priority');
    out.event = td.event;
    if (td.event === 'custom') out.custom = tn.n.params && tn.n.params.name;
    // 邊
    var adj = {}, indeg = {};
    (r.edges || []).forEach(function (e, i) {
      var p = base + '.edges[' + i + ']', a = byId[e.from], b = byId[e.to];
      if (!a) { X.e('EDGE', '邊的起點「' + e.from + '」不存在', p); return; }
      if (!b) { X.e('EDGE', '邊的終點「' + e.to + '」不存在', p); return; }
      var ports = N.ports(a.n);
      if (ports.indexOf(e.port) < 0) { X.e('PORT', '節點「' + e.from + '」沒有輸出埠「' + e.port + '」（有：' + (ports.join('、') || '沒有') + '）', p); return; }
      var bd = N.get(b.n.type);
      if (bd && !bd.in) { X.e('EDGE', '不能連到觸發節點「' + e.to + '」', p); return; }
      adj[e.from] = adj[e.from] || {};
      if (has(adj[e.from], e.port)) { X.e('EDGE', '節點「' + e.from + '」的輸出埠「' + e.port + '」連了兩條線（一個埠只能接一條；要做好幾件事請串成一條鏈）', p); return; }
      adj[e.from][e.port] = e.to;
      indeg[e.to] = (indeg[e.to] || 0) + 1;
    });
    // 環
    var color = {}, cyc = null;
    function dfs(id, trail) {
      if (cyc) return;
      color[id] = 1; trail.push(id);
      var o = adj[id] || {};
      Object.keys(o).forEach(function (port) { var to = o[port]; if (cyc) return; if (color[to] === 1) cyc = trail.slice(trail.indexOf(to)).concat([to]); else if (!color[to]) dfs(to, trail); });
      trail.pop(); color[id] = 2;
    }
    nodes.forEach(function (n) { if (!color[n.id]) dfs(n.id, []); });
    if (cyc) X.e('CYCLE', '執行圖有環：' + cyc.join(' → ') + '（要重複請用「循環」節點：▶body 走完會自動回來，不要畫回頭的線）', base + '.edges');
    // 可達性與情境範圍（只在無環時算；沿著拓撲順序取交集）
    var scope = {}, reach = {};
    if (!cyc) {
      var order = [], seen = {};
      (function topo(id) { if (seen[id]) return; seen[id] = 1; var o = adj[id] || {}; Object.keys(o).forEach(function (pt) { topo(o[pt]); }); order.unshift(id); })(r.trigger);
      order.forEach(function (id) { reach[id] = 1; });
      scope[r.trigger] = Object.assign({}, td.provides);
      order.forEach(function (id) {
        var cur = scope[id] || {}, d = N.get(byId[id].n.type), give = Object.assign({}, cur, d ? d.provides : {});
        if (d && d.type === 'rand.roll') { give.dice = 'list'; give.sum = 'int'; }
        var o = adj[id] || {};
        Object.keys(o).forEach(function (pt) {
          var to = o[pt];
          var g2 = give;
          if (d && d.family === 'loop' && pt === 'done') { g2 = Object.assign({}, give); delete g2.it; delete g2.index; }
          if (!scope[to]) scope[to] = Object.assign({}, g2);
          else Object.keys(scope[to]).forEach(function (k) { if (!has(g2, k)) delete scope[to][k]; });
        });
      });
      // 迴圈的 body 裡：情境 it 在整條 body 鏈都有
    }
    nodes.forEach(function (n) {
      var info = byId[n.id], d = N.get(n.type), p = info.p;
      if (!d) { X.e('NODE_TYPE', '不在白名單的節點種類「' + String(n.type).slice(0, 40) + '」', p + '.type'); return; }
      if (!d.slice) X.w('RESEARCH', '「' + d.zh + '」研究中：目前不會有任何效果', p + '.type');
      if (!cyc && !reach[n.id]) X.w('UNREACHABLE', '這個節點從觸發節點走不到，永遠不會執行', p);
      if (d.family === 'victory') out.ends = true;
      (PRODUCES[n.type] || []).forEach(function (ev) { if (out.produces.indexOf(ev) < 0) out.produces.push(ev); });
      if (n.type === 'event.emit' && n.params && typeof n.params.name === 'string') out.emits.push(n.params.name);
      checkParams(n, d, p, X, cyc ? null : (scope[n.id] || {}));
    });
    return out;
  }
  function checkParams(n, d, p, X, sc) {
    var P = isObj(n.params) ? n.params : (n.params === undefined ? {} : null);
    if (!P) { X.e('PARAM', 'params 要是物件', p + '.params'); return; }
    X.scope = sc;
    Object.keys(P).forEach(function (k) { if (!has(d.params, k)) X.w('UNKNOWN_FIELD', '「' + d.zh + '」沒有參數「' + k + '」，已略過', p + '.params.' + k); });
    Object.keys(d.params).forEach(function (k) {
      var spec = d.params[k], v = P[k], pp = p + '.params.' + k;
      if (v === undefined) {
        if (spec.req) { X.e('PARAM', '「' + d.zh + '」少了必填參數「' + spec.zh + '」（' + k + '）', pp); return; }
        // 預設值也要在這裡有效（例：預設的「對象」是情境 actor）
        if (spec.def !== undefined && ['int', 'bool', 'seat', 'tile', 'card', 'piece', 'id', 'val', 'set'].indexOf(spec.k) >= 0) {
          var probe = { e: function (code, msg) { if (code === 'CTX') X.e('CTX', '參數「' + spec.zh + '」沒填，預設值用的情境在這裡沒有值（' + msg + '）', pp); }, w: function () {}, ids: X.ids, scope: sc };
          if (spec.k === 'set') setExpr(spec.def, pp, probe); else expr(spec.def, pp, probe);
        }
        return;
      }
      switch (spec.k) {
        case 'int': case 'bool': case 'seat': case 'tile': case 'card': case 'piece': case 'id': case 'val':
          want(expr(v, pp, X), spec.k === 'val' ? 'any' : spec.k, pp, X); break;
        case 'set': setExpr(v, pp, X); break;
        case 'enum': if (spec.values.indexOf(v) < 0) X.e('PARAM', '「' + spec.zh + '」不認得 ' + JSON.stringify(v) + '（可以用：' + spec.values.join('、') + '）', pp); break;
        case 'num': if (!Number.isInteger(v) || (spec.min !== undefined && v < spec.min) || (spec.max !== undefined && v > spec.max)) X.e('PARAM', '「' + spec.zh + '」要是 ' + spec.min + '…' + spec.max + ' 的整數', pp); break;
        case 'text': if (typeof v !== 'string' || v.length > N.LIMITS.text) X.e('PARAM', '「' + spec.zh + '」要是 ' + N.LIMITS.text + ' 字以內的文字', pp); break;
        case 'ref': if (!X.refOk(spec.ref, v)) X.e('REF', '「' + spec.zh + '」指向不存在的' + refName(spec.ref) + '：' + JSON.stringify(v), pp); break;
        case 'ids': if (!Array.isArray(v) || v.some(function (x) { return !X.refOk(spec.ref, x); })) X.e('REF', '「' + spec.zh + '」裡有不存在的' + refName(spec.ref), pp); break;
        case 'raw': rawParam(n.type, k, v, pp, X, sc); break;
      }
    });
    // 個別節點的額外規定
    if (n.type === 'on.action') {
      if (typeof P.actionId === 'string' && !/^[a-z][a-z0-9_]{0,31}$/.test(P.actionId)) X.e('PARAM', '行動 id 只能用小寫英數字與底線（32 字內）', p + '.params.actionId');
      if (typeof P.label === 'string' && /\{(?!target\})[^}]*\}/.test(P.label)) X.w('PARAM', '按鈕文字只認得 {target}', p + '.params.label');
    }
    if (n.type === 'env.set' && typeof P.value === 'string' && N.ENV_KEYS.indexOf(P.key) >= 0) {
      var opts = X.env && X.env.options && X.env.options[P.key];
      if (!Array.isArray(opts) || opts.indexOf(P.value) < 0) X.e('REF', '環境「' + P.key + '」沒有宣告「' + P.value + '」這個值（在 env.options 裡加上）', p + '.params.value');
    }
    if (n.type === 'piece.move' && P.steps === undefined && P.to === undefined) X.e('PARAM', '「移動」要填步數或目的地其中一個', p + '.params');
    if (n.type === 'piece.move' && P.steps !== undefined && P.to !== undefined) X.e('PARAM', '「移動」的步數和目的地只能填一個', p + '.params');
    if (n.type === 'tile.build' && typeof P.asset === 'string' && P.asset && !/^bld:[a-z0-9_]{1,40}$/.test(P.asset)) X.e('PARAM', '建築的資產鍵要是 bld:名稱', p + '.params.asset');
    if (n.type === 'mod.add' && P.scope && P.scope !== 'global' && P.of === undefined) X.e('PARAM', '範圍不是全場時要填「範圍的對象」', p + '.params.of');
    if (n.type === 'choice.pick' && Number.isInteger(P.min) && Number.isInteger(P.max) && P.min > P.max) X.e('PARAM', '至少不能大於最多', p + '.params');
    if (n.type === 'rand.roll' && typeof P.die === 'string' && X.ids.dice[P.die] && X.ids.dice[P.die].sides !== 6) X.w('RESEARCH', '非六面骰研究中（Slice 1 只實作 D6；擲出來的點數照宣告的面數，但畫面還沒有對應的骰子）', p + '.params.die');
    X.scope = null;
  }
  function refName(r) { return { resources: '資源', zones: '區域', phases: '階段', tiles: '地塊', districts: '分區', cards: '卡牌', variables: '變數', dice: '骰子', rules: '規則' }[r] || r; }
  function rawParam(type, k, v, pp, X, sc) {
    if (type === 'on.action') {
      var sc2 = Object.assign({}, sc || {}, { target: 'id' });
      if (k === 'target') {
        if (!isObj(v) || ['none', 'card', 'tile', 'seat'].indexOf(v.kind) < 0) { X.e('PARAM', '目標要寫成 { kind: none|card|tile|seat, from: 集合 }', pp); return; }
        if (v.kind !== 'none') { var sv = X.scope; X.scope = sc; setExpr(v.from, pp + '.from', X); X.scope = sv; }
      } else if (k === 'cost') {
        if (!Array.isArray(v) || v.length > 8) { X.e('PARAM', '費用要是 [{ res, amount }] 清單', pp); return; }
        v.forEach(function (c, i) { if (!isObj(c) || !X.ids.resources[c.res]) X.e('REF', '費用的資源不存在', pp + '[' + i + ']'); else { var s1 = X.scope; X.scope = sc2; want(expr(c.amount, pp + '[' + i + '].amount', X), 'int', pp + '[' + i + '].amount', X); X.scope = s1; } });
      } else { var s3 = X.scope; X.scope = k === 'targetIf' ? sc2 : sc; want(expr(v, pp, X), 'bool', pp, X); X.scope = s3; }
      return;
    }
    if (type === 'choice.options') {
      if (!Array.isArray(v) || !v.length || v.length > 16) { X.e('PARAM', '選項要是 1–16 項的清單', pp); return; }
      var seen = {};
      v.forEach(function (o, i) {
        if (!isObj(o) || typeof o.id !== 'string' || !/^[a-z][a-z0-9_]{0,31}$/.test(o.id)) { X.e('PARAM', '選項要有 id（小寫英數字與底線）', pp + '[' + i + ']'); return; }
        if (seen[o.id]) X.e('DUP_ID', '選項 id 重複：' + o.id, pp + '[' + i + ']'); seen[o.id] = 1;
        if (typeof o.label !== 'string') X.e('PARAM', '選項要有 label', pp + '[' + i + ']');
        if (has(o, 'if')) want(expr(o.if, pp + '[' + i + '].if', X), 'bool', pp + '[' + i + '].if', X);
      });
      return;
    }
    if (type === 'rand.branch') {
      if (!Array.isArray(v) || !v.length || v.length > 16) { X.e('PARAM', '分支要是 1–16 項的清單', pp); return; }
      var tot = 0, sb = {};
      v.forEach(function (b, i) {
        if (!isObj(b) || typeof b.id !== 'string' || !/^[a-z][a-z0-9_]{0,31}$/.test(b.id)) { X.e('PARAM', '分支要有 id', pp + '[' + i + ']'); return; }
        if (sb[b.id]) X.e('DUP_ID', '分支 id 重複：' + b.id, pp + '[' + i + ']'); sb[b.id] = 1;
        if (!Number.isInteger(b.weight) || b.weight < 0 || b.weight > 100000) X.e('PARAM', '權重要是 0…100000 的整數', pp + '[' + i + '].weight'); else tot += b.weight;
      });
      if (tot <= 0) X.e('PARAM', '權重加起來要大於 0', pp);
      return;
    }
    if (type === 'resolve.score') {
      if (!Array.isArray(v) || v.length > 16) { X.e('PARAM', '計分列要是 16 項以內的清單', pp); return; }
      var s4 = X.scope; X.scope = Object.assign({}, sc || {}, { it: 'id' });
      v.forEach(function (r, i) { if (!isObj(r)) { X.e('PARAM', '計分列要是 { label, expr }', pp + '[' + i + ']'); return; } want(expr(r.expr, pp + '[' + i + '].expr', X), 'int', pp + '[' + i + '].expr', X); });
      X.scope = s4; return;
    }
    if (type === 'end.rank') { var s5 = X.scope; X.scope = Object.assign({}, sc || {}, { it: 'id' }); want(expr(v, pp, X), 'int', pp, X); X.scope = s5; return; }
    if (type === 'tile.is') { var s6 = X.scope; X.scope = sc; tileFilter(v, pp, X); X.scope = s6; return; }
    if (type === 'loop.while') { want(expr(v, pp, X), 'bool', pp, X); return; }
    want(expr(v, pp, X), 'any', pp, X);
  }

  // ───────── 5 整份專案 ─────────
  function project(input, o) {
    o = o || {};
    var errors = [], warnings = [];
    var X = {
      e: function (code, msg, path) { if (errors.length < 200) errors.push(err(code, msg, path)); },
      w: function (code, msg, path) { if (warnings.length < 200) warnings.push(err(code, msg, path)); }
    };
    var raw = [];
    scan(input, '$', 0, raw);
    if (raw.length) return { ok: false, errors: raw, warnings: [], project: null };
    var mg = migrate(input);
    if (!mg.ok) return { ok: false, errors: mg.errors, warnings: [], project: null };
    var p = shape(mg.project, O(ROOT), '$', X);
    if (!p || errors.length) return { ok: false, errors: errors, warnings: warnings, project: null };

    // id 索引與重複
    var ids = { resources: {}, zones: {}, phases: {}, tiles: {}, districts: {}, cards: {}, variables: {}, dice: {}, rules: {}, rarities: {}, pieces: {}, statuses: {} };
    function index(list, kind, key, path) {
      (list || []).forEach(function (x, i) {
        var id = x[key || 'id'];
        if (has(ids[kind], id)) X.e('DUP_ID', '重複的 id：' + id, path + '[' + i + ']');
        ids[kind][id] = x;
      });
    }
    ['resources', 'zones', 'phases', 'cards', 'variables', 'dice', 'rules', 'rarities', 'pieces', 'statuses'].forEach(function (k) { index(p[k], k, 'id', '$.' + k); });
    if (!p.boards.length) X.e('SCHEMA', '至少要有一張棋盤', '$.boards');
    p.boards.forEach(function (b, bi) {
      var bp = '$.boards[' + bi + '](' + b.id + ')';
      index(b.districts, 'districts', 'id', bp + '.districts');
      index(b.tiles, 'tiles', 'tileId', bp + '.tiles');
      if ((b.portals || []).length || (b.subBoards || []).length) X.e('RESEARCH', '跨棋盤傳送門與子棋盤研究中：portals、subBoards 必須是空的', bp);
      if (bi > 0) X.w('RESEARCH', '多張棋盤研究中：只會用第一張', bp);
      if (['ring', 'grid', 'none'].indexOf(b.shape) < 0) X.w('RESEARCH', '「' + b.shape + '」形狀的棋盤研究中', bp + '.shape');
    });
    if (Object.keys(ids.tiles).length > LIMITS.tiles) X.e('LIMIT', '地塊太多（上限 ' + LIMITS.tiles + '）', '$.boards');
    Object.keys(ids.tiles).forEach(function (t) { if (RESERVED.test(t)) X.e('BAD_ID', '地塊 id「' + t + '」和系統保留的 id 衝突（s數字、k數字、p_…）', '$.boards'); });
    X.ids = ids;
    X.env = p.env || {};
    X.refOk = function (kind, v) { return typeof v === 'string' && has(ids[kind], v); };

    // manifest、席位、階段、資源
    var M = p.manifest;
    if (!Number.isInteger(M.maxRounds) || M.maxRounds < 1 || M.maxRounds > 999) X.e('SCHEMA', 'manifest.maxRounds 必填，1…999（對局一定會結束的保底）', '$.manifest.maxRounds');
    if (M.difficulty !== undefined && (M.difficulty < 1 || M.difficulty > 5)) X.e('SCHEMA', '難度要是 1…5', '$.manifest.difficulty');
    if (M.currency !== undefined && !ids.resources[M.currency]) X.e('REF', '主要貨幣不是宣告過的資源', '$.manifest.currency');
    var st = p.seats;
    if (st.min < 1 || st.max > 16 || st.min > st.max) X.e('SCHEMA', '人數要在 1…16 而且 min ≤ max', '$.seats');
    var seenSeat = {};
    st.list.forEach(function (s, i) { if (seenSeat[s.id]) X.e('DUP_ID', '席位 id 重複：' + s.id, '$.seats.list[' + i + ']'); seenSeat[s.id] = 1; });
    M.minSeats = st.min; M.maxSeats = st.max;
    if (!p.phases.length) X.e('SCHEMA', '至少要有一個階段', '$.phases');
    p.phases.forEach(function (ph, i) { if (ph.next !== undefined && !ids.phases[ph.next]) X.e('REF', '下一個階段不存在：' + ph.next, '$.phases[' + i + '].next'); if (ph.auto) X.w('RESEARCH', '自動階段研究中：目前由規則的「切換階段」決定', '$.phases[' + i + '].auto'); });
    p.resources.forEach(function (r, i) {
      var lo = r.min === undefined ? 0 : r.min, hi = r.max === undefined ? 999999 : r.max;
      if (lo > hi || r.init < lo || r.init > hi) X.e('SCHEMA', '資源「' + r.name + '」的初始值要在上下限之間', '$.resources[' + i + ']');
    });
    (p.variables || []).forEach(function (v, i) {
      var vp = '$.variables[' + i + '](' + v.id + ')';
      if (['card', 'piece'].indexOf(v.scope) >= 0) X.w('RESEARCH', '卡牌與棋子範圍的變數研究中', vp + '.scope');
      if (v.type === 'enum' && (!v.values || !v.values.length)) X.e('SCHEMA', 'enum 變數要列出可能的值', vp + '.values');
      if (v.type === 'int' && v.init !== undefined && !Number.isInteger(v.init)) X.e('SCHEMA', '整數變數的初始值要是整數', vp + '.init');
      if (v.type === 'list' && v.maxLen !== undefined && (v.maxLen < 1 || v.maxLen > 64)) X.e('SCHEMA', '清單變數最長 64', vp + '.maxLen');
    });
    // 骰子
    var weighted = false;
    (p.dice || []).forEach(function (d, i) {
      var dp = '$.dice[' + i + '](' + d.id + ')';
      if (SIDES.indexOf(d.sides) < 0) X.e('SCHEMA', '骰子的面數只能是 ' + SIDES.join('、'), dp + '.sides');
      else if (d.sides !== 6) X.w('RESEARCH', 'D' + d.sides + ' 研究中（Slice 1 只實作 D6）', dp + '.sides');
      if (d.faces && d.faces.length !== d.sides) X.e('SCHEMA', '面的數量要等於面數', dp + '.faces');
      if (d.weights) {
        if (d.weights.length !== d.sides || d.weights.some(function (w) { return w < 0; }) || d.weights.reduce(function (a, b) { return a + b; }, 0) <= 0) X.e('SCHEMA', '權重要每一面一個非負整數，加起來大於 0', dp + '.weights');
        else weighted = true;
      }
    });
    M.dice = weighted ? 'weighted' : ((p.dice || []).length ? 'uniform' : 'none');
    // 卡牌
    (p.cards || []).forEach(function (c, i) {
      var cp = '$.cards[' + i + '](' + c.id + ')';
      if (typeof c.name === 'string') c.name = { 'zh-Hant': c.name };
      if (!c.name['zh-Hant']) X.e('SCHEMA', '卡名要有繁體中文', cp + '.name');
      if (c.rarity && (p.rarities || []).length && !ids.rarities[c.rarity]) X.e('REF', '稀有度不存在：' + c.rarity, cp + '.rarity');
      (c.cost || []).forEach(function (x, j) { if (!ids.resources[x.res]) X.e('REF', '費用的資源不存在：' + x.res, cp + '.cost[' + j + ']'); if (x.amount < 0) X.e('SCHEMA', '費用不能是負的', cp + '.cost[' + j + ']'); });
      if (c.skill && c.skill.ruleRef && !ids.rules[c.skill.ruleRef]) X.e('REF', '技能綁定的規則不存在：' + c.skill.ruleRef, cp + '.skill.ruleRef');
      if (c.stats !== undefined) { if (!isObj(c.stats) || Object.keys(c.stats).some(function (k) { return !ID.test(k) || !Number.isInteger(c.stats[k]); })) X.e('SCHEMA', '數值要是 { 名稱: 整數 }', cp + '.stats'); }
      var cnt = c.count === undefined ? 1 : c.count, per = c.limit && c.limit.perDeck;
      if (cnt < 0 || cnt > 64) X.e('SCHEMA', '張數要在 0…64', cp + '.count');
      if (per !== undefined && cnt > per) X.e('SCHEMA', '張數（' + cnt + '）超過每副牌的上限（' + per + '）', cp + '.count');
      var ct = N.CARD_TYPES.filter(function (t) { return t.id === c.type; })[0];
      if (ct && !ct.slice) X.w('RESEARCH', '「' + ct.zh + '」的棋盤效果研究中', cp + '.type');
      if (c.look && LOOKS.indexOf(c.look) > 2) X.w('RESEARCH', '材質「' + c.look + '」研究中', cp + '.look');
      if (/[<>]/.test(c.name['zh-Hant'])) X.w('SCHEMA', '卡名裡有 < 或 >，畫面會原樣顯示成文字', cp + '.name');
    });
    if ((p.cards || []).length && !(p.zones || []).some(function (z) { return z.kind === 'deck' && z.owner === 'shared'; })) X.e('SCHEMA', '有卡牌時要宣告一個共用的牌庫區域（kind:deck, owner:shared）', '$.zones');
    // 棋盤
    p.boards.forEach(function (b, bi) {
      var bp = '$.boards[' + bi + '](' + b.id + ')';
      b.tiles.forEach(function (t, ti) {
        var tp = bp + '.tiles[' + ti + '](' + t.tileId + ')';
        if (t.districtId && !ids.districts[t.districtId]) X.e('REF', '分區不存在：' + t.districtId, tp + '.districtId');
        (t.adjacent || []).forEach(function (a, ai) { if (!ids.tiles[a.to]) X.e('REF', '相鄰的地塊不存在：' + a.to, tp + '.adjacent[' + ai + ']'); });
        var tt = N.TILE_TYPES.filter(function (x) { return x.id === t.type; })[0];
        if (tt && !tt.slice) X.w('RESEARCH', '地塊類型「' + tt.zh + '」尚未接入：目前當作普通地塊', tp + '.type');
        if (t.level !== undefined && (t.level < 0 || t.level > 10)) X.e('SCHEMA', '等級要在 0…10', tp + '.level');
        if (t.maxLevel !== undefined && (t.maxLevel < 0 || t.maxLevel > 10)) X.e('SCHEMA', '最高等級要在 0…10', tp + '.maxLevel');
        if (t.owner !== undefined) X.w('SCHEMA', '地塊的初始擁有者要在開局後由規則決定，已略過', tp + '.owner');
        delete t.owner;
        if (t.props !== undefined && (!isObj(t.props) || Object.keys(t.props).some(function (k) { var v = t.props[k]; return !ID.test(k) || !(Number.isInteger(v) || (Array.isArray(v) && v.length <= 11 && v.every(Number.isInteger))); }))) X.e('SCHEMA', 'props 要是 { 名稱: 整數 或 11 個以內的整數清單 }', tp + '.props');
        if (t.building !== undefined && !/^bld:[a-z0-9_]{1,40}$/.test(t.building)) X.e('SCHEMA', 'building 要是 bld:名稱', tp + '.building');
      });
      if (b.tiles.length && b.shape === 'ring') {
        var start = b.tiles.filter(function (t) { return t.type === 'START'; });
        if (!start.length) X.w('SCHEMA', '環形棋盤沒有起點：棋子會從第一格開始', bp);
      }
    });
    // 環境
    var env = p.env || {};
    N.ENV_KEYS.forEach(function (k) {
      if (env[k] === undefined || env[k] === null) return;
      var opts = env.options && env.options[k];
      if (!Array.isArray(opts) || opts.indexOf(env[k]) < 0) X.e('REF', '環境「' + k + '」的初始值「' + env[k] + '」沒有列在 env.options.' + k, '$.env.' + k);
    });
    if (env.festival) X.w('RESEARCH', '節慶場景研究中', '$.env.festival');
    // 區域
    (p.zones || []).forEach(function (z, i) { if (z.visibility === 'owner' && z.owner !== 'perSeat') X.w('SCHEMA', '共用區域設成「本人可見」等於沒有人看得到', '$.zones[' + i + ']'); });

    // 規則
    var infos = p.rules.map(function (r, ri) { return checkRule(r, ri, X); });
    // 事件因果圖（規則 A 產生的事件會觸發規則 B）
    var trig = {};
    p.rules.forEach(function (r, i) { var inf = infos[i]; if (inf.event) (trig[inf.event] = trig[inf.event] || []).push(i); });
    var g = p.rules.map(function (r, i) {
      var out = [];
      infos[i].produces.forEach(function (ev) { (trig[ev] || []).forEach(function (j) { if (out.indexOf(j) < 0) out.push(j); }); });
      infos[i].emits.forEach(function (name) { p.rules.forEach(function (r2, j) { if (infos[j].custom === name && out.indexOf(j) < 0) out.push(j); }); });
      return out;
    });
    var col = {}, warned = {};
    function dfs2(i, trail) {
      col[i] = 1; trail.push(i);
      g[i].forEach(function (j) {
        if (col[j] === 1) {
          var loop = trail.slice(trail.indexOf(j)).concat([j]).map(function (k) { return p.rules[k].id; });
          var key = loop.slice().sort().join('|');
          var guarded = loop.some(function (id) { var r = ids.rules[id]; return r.once && r.once !== 'none'; });
          if (!warned[key] && !guarded) { warned[key] = 1; X.w('MAYBE_LOOP', '可能互相觸發：' + loop.join(' → ') + '（執行時有次數上限擋著；可以用「只觸發一次」或條件避免）', '$.rules'); }
        } else if (!col[j]) dfs2(j, trail);
      });
      trail.pop(); col[i] = 2;
    }
    p.rules.forEach(function (r, i) { if (!col[i]) dfs2(i, []); });
    p.rules.forEach(function (r, i) {
      if (infos[i].event === 'custom' && !infos.some(function (inf) { return inf.emits.indexOf(infos[i].custom) >= 0; })) X.w('NEVER_FIRES', '沒有任何規則發出「' + infos[i].custom + '」事件，這條規則永遠不會觸發', '$.rules[' + i + '](' + r.id + ')');
    });
    if (!infos.some(function (inf) { return inf.event === 'action'; })) X.e('SCHEMA', '至少要有一條「玩家行動」規則（不然沒有人能做任何事）', '$.rules');
    if (!infos.some(function (inf) { return inf.ends; })) (o.strict ? X.e : X.w)('NO_END', '沒有任何勝負節點：對局只會在最多回合數到了時比較總資產結束', '$.rules');
    return { ok: errors.length === 0, errors: errors, warnings: warnings, project: errors.length ? null : p };
  }
  /** 單條規則的檢查（給編輯器）：拿整份專案當參照 */
  function rule(r, proj) {
    var res = project(Object.assign({}, proj, { rules: [r].concat((proj.rules || []).filter(function (x) { return x && x.id !== r.id; })) }));
    var pre = 'rules[0](' + r.id + ')';
    function mine(e) { return e.path.indexOf(pre) >= 0 || e.path === '$.rules'; }
    return { errors: res.errors.filter(mine), warnings: res.warnings.filter(mine) };
  }

  var API = { version: '1.0.0', SCHEMA_VERSION: SCHEMA_VERSION, LIMITS: LIMITS, project: project, migrate: migrate, parse: parse, rule: rule, _expr: expr };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.BGValidate = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

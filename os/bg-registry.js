/* 餘溫・桌遊俱樂部 — 遊戲登錄（os/bg-registry.js）
 * 一般 <script> 載入後是 window.BG；Node 可以 require。要先載入 bg-engine.js（用它檢查 manifest）。
 *
 * 兩張表：
 *   BG.games     真的接上引擎、可以開局的遊戲。每款遊戲的檔案自己呼叫 BG.games.register({...})。
 *   BG.catalog   遊戲庫要陳列的全部條目（使用者列的九類三十一款＋工坊）。由俱樂部的 bg-catalog.js 用 BG.catalog.define() 填。
 *                條目的狀態一律老實：有登錄、有牌桌畫面 →「可遊玩」；其餘照條目寫的「研究中／尚未接入／原型／獨立頁面」。
 *                只有 BG.games 裡真的有的遊戲會變成可遊玩——寫在目錄裡不會讓它變成可遊玩。
 *
 * 登錄一款遊戲：
 *   BG.games.register({
 *     manifest: { id, name, category, minSeats, maxSeats, rulesVersion, actionTypes, estMinutes, difficulty, publicInfo, privateInfo, voice, ai, aiLevel, dice },
 *     adapter,                        // 轉接器；規則會跟著開房選項變的話改給 makeAdapter(options) → adapter
 *     options: [{ key, label, kind:'choice'|'toggle'|'int', choices:[{ value, label, note }], min, max, default }],   // 開房精靈照這個畫
 *     seatNames: ['黑方', '白方'],     // 可省略：席位的稱呼
 *     blurb: '一句話介紹', rules: [{ title, text }],   // 開局前的規則預覽
 *     mountTable(container, port, opts) → { park(), unpark(), dispose() }   // 牌桌畫面；可以之後用 BG.games.attach(id, { mountTable }) 補上
 *   })
 */
(function (root) {
  'use strict';

  var E = root.BGEngine || (typeof require === 'function' ? (function () { try { return require('./bg-engine.js'); } catch (e) { return null; } })() : null);

  /** 九個分類：使用者原文的名稱與順序 */
  var CATEGORIES = [
    { id: 'card', zh: '卡牌', en: 'CARDS' },
    { id: 'deduction', zh: '身份推理', en: 'DEDUCTION' },
    { id: 'party', zh: '派對遊戲', en: 'PARTY' },
    { id: 'bluff', zh: '心理博弈', en: 'BLUFF' },
    { id: 'abstract', zh: '棋類', en: 'ABSTRACT' },
    { id: 'mystery', zh: '劇情推理', en: 'MYSTERY' },
    { id: 'rpg', zh: '角色扮演', en: 'ROLEPLAY' },
    { id: 'economy', zh: '經營競爭', en: 'ECONOMY' },
    { id: 'workshop', zh: '原創工坊', en: 'WORKSHOP' }
  ];
  /** 狀態的用字只有這幾種（bg.css 的 .bg-tag[data-s] 與這裡的 id 一一對應） */
  var STATUS = {
    playable: { zh: '可遊玩', note: '接上規則引擎，可以完整下完一局' },
    external: { zh: '獨立頁面', note: '已經做好，在自己的頁面裡玩' },
    prototype: { zh: '原型', note: '早期版本，規則與畫面都還會改' },
    building: { zh: '製作中', note: '正在做，還不能玩' },
    research: { zh: '研究中', note: '規則與做法還在設計，沒有可以玩的東西' },
    planned: { zh: '尚未接入', note: '列在清單上，還沒有引擎' },
    demo: { zh: '示範回覆', note: '還沒設定 AI，角色說的話是固定句子' }
  };
  var AI_LEVELS = {
    L0: '尚未支援 AI 操作', L1: 'AI 可以看公開狀態並解說', L2: 'AI 可以執行有限的合法行動',
    L3: 'AI 可以獨立下完整局、存檔與重播', L4: '支援多位 AI、實況與批次測試'
  };

  var games = {}, order = [], entries = {}, entryOrder = [], listeners = {}, pending = [];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function on(type, fn) { (listeners[type] = listeners[type] || []).push(fn); return function () { var l = listeners[type] || [], i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); }; }
  function emit(type, detail) { (listeners[type] || []).slice().forEach(function (fn) { try { fn(detail); } catch (e) { /* 聽的人自己的錯 */ } }); }

  function normOptions(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (o) { return o && typeof o.key === 'string' && o.key; }).map(function (o) {
      var kind = ['choice', 'toggle', 'int'].indexOf(o.kind) >= 0 ? o.kind : 'choice';
      var out = { key: o.key, label: String(o.label || o.key), kind: kind, note: o.note ? String(o.note) : '' };
      if (kind === 'choice') {
        out.choices = (Array.isArray(o.choices) ? o.choices : []).map(function (c) { return typeof c === 'object' && c ? { value: c.value, label: String(c.label == null ? c.value : c.label), note: c.note ? String(c.note) : '' } : { value: c, label: String(c), note: '' }; });
        out.default = o.default !== undefined ? o.default : (out.choices[0] ? out.choices[0].value : null);
      } else if (kind === 'toggle') out.default = !!o.default;
      else { out.min = Number.isInteger(o.min) ? o.min : 0; out.max = Number.isInteger(o.max) ? o.max : 99; out.step = Number.isInteger(o.step) && o.step > 0 ? o.step : 1; out.default = Number.isInteger(o.default) ? o.default : out.min; }
      return out;
    });
  }
  /** 把使用者在開房精靈選的值整理成合法的 options（不認得的鍵丟掉、超出範圍的拉回預設） */
  function cleanOptions(entry, given) {
    var out = {}; given = given || {};
    entry.options.forEach(function (o) {
      var v = given[o.key];
      if (o.kind === 'choice') out[o.key] = o.choices.some(function (c) { return c.value === v; }) ? v : o.default;
      else if (o.kind === 'toggle') out[o.key] = typeof v === 'boolean' ? v : o.default;
      else out[o.key] = Number.isInteger(v) && v >= o.min && v <= o.max ? v : o.default;
    });
    return out;
  }

  var G = {
    /** 登錄（同一個 id 再登錄一次會整個換掉）。manifest 不合格會丟錯。回傳整理過的條目。 */
    register: function (def) {
      if (!def || typeof def !== 'object') throw new Error('BG.games.register：沒有內容');
      var raw = def.manifest || (def.adapter && def.adapter.manifest) || def;
      if (!E) throw new Error('BG.games.register：要先載入 bg-engine.js');
      var M = E.manifest(raw);
      var make = typeof def.makeAdapter === 'function' ? def.makeAdapter : (def.adapter ? function () { return def.adapter; } : null);
      if (!make) throw new Error('BG.games.register：' + M.id + ' 沒有 adapter');
      var entry = {
        id: M.id, manifest: M, source: def.source || 'native',
        options: normOptions(def.options),
        seatNames: Array.isArray(def.seatNames) ? def.seatNames.map(String) : null,
        blurb: String(def.blurb || ''), rules: Array.isArray(def.rules) ? clone(def.rules) : [],
        mountTable: typeof def.mountTable === 'function' ? def.mountTable : null,
        extra: def.extra && typeof def.extra === 'object' ? def.extra : {},
        /** 拿轉接器。options 會先整理過（見 cleanOptions） */
        adapter: function (options) { return make(cleanOptions(entry, options)); },
        cleanOptions: function (options) { return cleanOptions(entry, options); },
        get playable() { return !!entry.mountTable; }
      };
      if (!games[M.id]) order.push(M.id);
      games[M.id] = entry;
      emit('games:change', { id: M.id });
      return entry;
    },
    /** 之後補上牌桌畫面或其他欄位（規則檔與畫面檔分開載入時用）：BG.games.attach('gomoku', { mountTable }) */
    attach: function (id, part) {
      var e = games[id];
      if (!e) throw new Error('BG.games.attach：還沒登錄 ' + id);
      if (part && typeof part.mountTable === 'function') e.mountTable = part.mountTable;
      if (part && Array.isArray(part.rules)) e.rules = clone(part.rules);
      if (part && part.blurb) e.blurb = String(part.blurb);
      if (part && part.options) e.options = normOptions(part.options);
      if (part && part.extra) Object.keys(part.extra).forEach(function (k) { e.extra[k] = part.extra[k]; });
      emit('games:change', { id: id });
      return e;
    },
    get: function (id) { return games[id] || null; },
    has: function (id) { return !!games[id]; },
    /** q＝{ category, playable } */
    list: function (q) {
      q = q || {};
      return order.map(function (id) { return games[id]; }).filter(function (e) { return (!q.category || e.manifest.category === q.category) && (q.playable === undefined || e.playable === !!q.playable); });
    },
    remove: function (id) { if (!games[id]) return false; delete games[id]; order.splice(order.indexOf(id), 1); emit('games:change', { id: id }); return true; },
    /** 遊戲檔案是非同步載入的話，把那個 Promise 交給這裡；BG.ready() 會等它 */
    pending: function (p) { if (p && typeof p.then === 'function') pending.push(p.then(function () {}, function () {})); return p; }
  };

  var C = {
    /** 俱樂部的 bg-catalog.js 呼叫一次：define([{ id, name, en, category, status, blurb, seats:[min,max], minutes:[lo,hi], href, hint }])
     *  status 只能是 research｜planned｜building｜prototype｜external；寫 playable 沒有用（可不可以玩只看 BG.games）。 */
    define: function (list) {
      (Array.isArray(list) ? list : []).forEach(function (x) {
        if (!x || typeof x.id !== 'string' || !x.id || typeof x.name !== 'string') return;
        var st = ['research', 'planned', 'building', 'prototype', 'external'].indexOf(x.status) >= 0 ? x.status : 'planned';
        if (!entries[x.id]) entryOrder.push(x.id);
        entries[x.id] = {
          id: x.id, name: x.name, en: x.en ? String(x.en) : '', category: CATEGORIES.some(function (c) { return c.id === x.category; }) ? x.category : 'workshop',
          status: st, blurb: String(x.blurb || ''), hint: String(x.hint || ''), reference: String(x.reference || ''),
          seats: Array.isArray(x.seats) ? x.seats.slice(0, 2) : null, minutes: Array.isArray(x.minutes) ? x.minutes.slice(0, 2) : null,
          href: typeof x.href === 'string' && /^[A-Za-z0-9_-]+(\.dc)?\.html([#?].*)?$/.test(x.href) ? x.href : null
        };
      });
      emit('catalog:change', {});
    },
    categories: function () { return clone(CATEGORIES); },
    /** 合併後的條目：目錄寫的＋真的登錄的。q＝{ category, status } */
    list: function (q) {
      q = q || {};
      var ids = entryOrder.slice();
      // archived（工坊比較舊的凍結版本）：只為了續玩與重播而登錄，遊戲庫不列
      order.forEach(function (id) { if (ids.indexOf(id) < 0 && !(games[id].extra && games[id].extra.archived)) ids.push(id); });
      return ids.map(C.get).filter(function (e) { return e && (!q.category || e.category === q.category) && (!q.status || e.status === q.status); });
    },
    get: function (id) {
      var c = entries[id], g = games[id];
      if (!c && !g) return null;
      var M = g ? g.manifest : null;
      var status = g && g.playable ? 'playable' : (g ? 'building' : c.status);
      return {
        id: id, name: M ? M.name : c.name, en: (c && c.en) || (M && M.nameEn) || '', category: M ? M.category : c.category,
        status: status, statusLabel: STATUS[status].zh, statusNote: STATUS[status].note, playable: status === 'playable',
        blurb: (g && g.blurb) || (c && c.blurb) || '', hint: (c && c.hint) || '', reference: (c && c.reference) || '',
        seats: M ? [M.minSeats, M.maxSeats] : (c.seats || null), minutes: M ? M.estMinutes : (c.minutes || null),
        difficulty: M ? M.difficulty : null, rulesVersion: M ? M.rulesVersion : null,
        voice: M ? M.voice : false, ai: M ? M.ai : false, aiLevel: M ? M.aiLevel : 'L0', aiLabel: AI_LEVELS[M ? M.aiLevel : 'L0'],
        publicInfo: M ? M.publicInfo.slice() : [], privateInfo: M ? M.privateInfo.slice() : [], dice: M ? M.dice : 'none',
        href: status === 'playable' ? null : ((c && c.href) || null), manifest: M ? clone(M) : null
      };
    },
    /** 每個分類有幾款、幾款可以在俱樂部直接開桌 → [{ id, zh, en, total, playable, external, prototype }]
     *  playable 只算「有登錄＋有牌桌畫面」的（和 catalog.get().playable 同一個定義）；在自己頁面的（external）與原型（prototype）另外算，不混進可玩數。 */
    summary: function () {
      var all = C.list();
      return CATEGORIES.map(function (c) {
        var mine = all.filter(function (e) { return e.category === c.id; });
        var n = function (st) { return mine.filter(function (e) { return e.status === st; }).length; };
        return { id: c.id, zh: c.zh, en: c.en, total: mine.length, playable: n('playable'), external: n('external'), prototype: n('prototype') };
      });
    }
  };

  /** 依序載入幾個一般 script；不存在的檔案不會讓後面的卡住。回傳 { loaded:[…], missing:[…] }。Node 裡全部算 missing。 */
  function load(urls) {
    urls = Array.isArray(urls) ? urls : [urls];
    var out = { loaded: [], missing: [] };
    if (typeof document === 'undefined') { out.missing = urls.slice(); return Promise.resolve(out); }
    var chain = Promise.resolve();
    urls.forEach(function (u) {
      chain = chain.then(function () {
        return new Promise(function (res) {
          var s = document.createElement('script');
          s.src = u; s.async = false;
          s.onload = function () { out.loaded.push(u); res(); };
          s.onerror = function () { out.missing.push(u); res(); };
          document.head.appendChild(s);
        });
      });
    });
    var p = chain.then(function () { return out; });
    G.pending(p);
    return p;
  }
  /** 等所有「還在載入的遊戲檔」都有結果了再畫清單 */
  function ready() { var n = pending.length; return Promise.all(pending).then(function () { return pending.length > n ? ready() : true; }); }

  var API = {
    version: '1.0.0',
    CATEGORIES: CATEGORIES, STATUS: STATUS, AI_LEVELS: AI_LEVELS,
    games: G, catalog: C,
    load: load, ready: ready, on: on, emit: emit, esc: esc,
    category: function (id) { for (var i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].id === id) return CATEGORIES[i]; return null; },
    /** 測試用：全部清空 */
    _reset: function () { games = {}; order = []; entries = {}; entryOrder = []; pending = []; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.BG = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

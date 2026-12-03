/* 餘溫・世界大富翁 — 規則引擎（os/tycoon-engine.js）
 *
 * 純邏輯、可重現：所有亂數都來自存在狀態裡的種子（S.r），同一個種子＋同一串動作一定得到同一局。
 * 不碰畫面、不等動畫：每個動作回傳一串事件，畫面照事件演出就好（演出不會改變結果）。
 * 瀏覽器是 window.TycoonEngine（要先載入 tycoon-data.js）；Node 可以 require（tools/tycoon-test/run.js 用來自我對戰）。
 *
 * ── 用法 ───────────────────────────────────────────────────────────────
 *   const S = TycoonEngine.create({ world:'ocean', mode:'single'|'linked', players:[{ name, kind:'human'|'ai', color }...],
 *                                   rounds:40（0＝不限）, goal:'wealth'|…, bankrupt:'out'|'rebuild', seed });
 *   TycoonEngine.actor(S)      現在該誰做決定（玩家編號；可能不是輪到的人，例如交易對象要回覆、被收租的人要變賣）
 *   TycoonEngine.legal(S)      現在合法的選項：[{ id, type, label, ...資料 }]；有 args 的選項，動作要帶 arg 且必須在 args 裡
 *   TycoonEngine.act(S, { id, arg?, offer? }) → { ok, err?, ev:[事件…] }   不合法就 ok:false、狀態完全不變
 *   事件（ev[].t）：turn round dice move land buy build sell mortgage rent pay cash card event antique creature crystal clue
 *                  item goods trade broke phase prosperity eco job skip travel hidden series log over
 *
 * ── 一個回合 ───────────────────────────────────────────────────────────
 *   phase 'roll'：可以用道具、管理資產（抵押／贖回／賣建築／加蓋一次／提議交易），然後擲骰
 *   擲骰 → 移動 → 停在格子上結算（可能出現 pending：買不買、升幾級、搭不搭車、答題、變賣…，由 actor 回答）
 *   雙數再擲一次（最多三次）；結算完進 phase 'end'：同樣可以管理資產，最後 'end' 結束回合
 *
 * ── 錢守恆 ─────────────────────────────────────────────────────────────
 *   所有金錢移動都走 xfer（玩家↔玩家、玩家↔銀行），S.bank 記銀行的淨流出入：Σ 玩家現金 + S.bank 永遠等於 S.money0。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./tycoon-data.js'));
  else root.TycoonEngine = factory(root.TycoonData);
})(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';
  const { byKey, LV, ITEMS, ANTIQUES, CREATURES, JOBS, DECKS, MYSTERY, TIDE_EVENTS, BIZ_EVENTS, TIDES, GOODS, GOALS, HIDDEN, CITY } = D;
  const GOOD = {}; GOODS.forEach((g) => { GOOD[g.id] = g; });
  const COLORS = ['#ff6b8b', '#ffc35c', '#5ed6c9', '#9aa5ff', '#c58bff', '#7fe08a', '#ff9f6b', '#6bc7ff', '#e8e2d0', '#f07bd8', '#b6e36b', '#8fb0ff', '#ffd6a0', '#c0a0ff', '#7fd6b0', '#ff8f8f'];
  const MAX_ITEMS = 4, MAX_GOODS = 3, TRAVEL_FEE = 1500, GATE_FEE = 1000, UP_MAX = 3;
  const $n = (n) => '$' + Math.round(n).toLocaleString('en-US');
  const r10 = (n) => Math.round(n / 10) * 10;

  // ── 亂數（mulberry32，狀態存在 S.r） ──────────────────────────────
  function rnd(S) { const a = (S.r = (S.r + 0x6D2B79F5) | 0); let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  const ri = (S, n) => Math.floor(rnd(S) * n);
  const pick = (S, a) => a[ri(S, a.length)];
  function perm(S, n) { const a = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = ri(S, i + 1); const x = a[i]; a[i] = a[j]; a[j] = x; } return a; }

  // ── 查詢 ─────────────────────────────────────────────────────────
  const W = (wk) => byKey[wk];
  const tile = (wk, i) => byKey[wk].board[i];
  const cur = (S) => S.players[S.turn];
  const active = (S) => S.players.filter((p) => !p.out);
  function owned(S, pid, wk) {
    const out = [];
    (wk ? [wk] : S.worlds).forEach((w) => { const own = S.B[w].own; for (let i = 0; i < own.length; i++) if (own[i] === pid) out.push({ w, i }); });
    return out;
  }
  function sameDistrict(S, wk, i, o) { const d = tile(wk, i).d, own = S.B[wk].own; let n = 0; W(wk).board.forEach((t) => { if (t.t === 'land' && t.d === d && own[t.i] === o) n++; }); return n; }
  function districtSize(wk, d) { return W(wk).board.filter((t) => t.t === 'land' && t.d === d).length; }
  function modMult(S, wk, tag, t, o) {
    let m = 1;
    for (const x of S.mods) {
      if (x.until < S.round || (x.w && x.w !== wk)) continue;
      if (tag) { if (x.tag === tag) m *= x.mult; } else if (t && (x.tag === 'all' || x.tag === 'd:' + t.d || (t.ind && x.tag === 'ind:' + t.ind) || (x.tag === 'pd:' + t.d && x.pid === o))) m *= x.mult;
    }
    return m;
  }
  function rentOf(S, wk, i) {
    const t = tile(wk, i), B = S.B[wk], o = B.own[i];
    if (o < 0 || B.mort[i]) return 0;
    let r = t.base * LV[B.lv[i]] * (1 + 0.12 * (sameDistrict(S, wk, i, o) - 1));
    if (wk === 'ocean') r *= TIDES[S.ws.ocean.tide % 4].rent;
    if (wk === 'rose' && S.ws.rose.midnight && t.d === 0) r *= 1.5;
    if (wk === 'neon') {
      const N = S.ws.neon, part = W('neon').dayParts[N.part % 4], p = S.players[o];
      r *= 1 + 0.06 * N.prosperity;
      if (t.ind && part.mods[t.ind]) r *= part.mods[t.ind];
      if (p.job >= 0 && JOBS[p.job].ind === t.ind) r *= 1.12 + 0.04 * p.jobLv;
    }
    r *= modMult(S, wk, '', t, o);
    return Math.max(10, r10(r));
  }
  const upCost = (S, wk, i) => r10(tile(wk, i).price * 0.5 * (wk === 'neon' ? modMult(S, wk, 'upcost') : 1));
  const mortValue = (wk, i) => r10(tile(wk, i).price * 0.5);
  const redeemCost = (wk, i) => r10(tile(wk, i).price * 0.55);
  const lvRefund = (S, wk, i) => r10(tile(wk, i).price * 0.25);
  function landValue(S, wk, i) { const t = tile(wk, i), B = S.B[wk]; return B.mort[i] ? t.price - redeemCost(wk, i) : t.price + B.lv[i] * t.price * 0.5; }
  function antValue(a) { const b = ANTIQUES[a.id]; return r10(b.val * (0.6 + 0.1 * a.cond) * (a.known ? (a.real ? 1 : 0.1) : 0.86) * (a.ex ? 1.1 : 1)); }
  const seriesDone = (p) => [0, 1, 2, 3, 4, 5].filter((s) => [0, 1, 2, 3].every((k) => p.antiques.some((a) => a.id === s * 4 + k && a.known && a.real)));
  const habitatsDone = (p) => [0, 1, 2, 3, 4, 5].filter((h) => [0, 1, 2, 3].every((k) => p.codex[h * 4 + k]));
  function worth(S, pid) {
    const p = S.players[pid]; if (p.out) return 0;
    let v = p.cash - p.debt;
    owned(S, pid).forEach((x) => { v += landValue(S, x.w, x.i); });
    p.antiques.forEach((a) => { v += antValue(a); });
    v += seriesDone(p).length * 4000 + habitatsDone(p).length * 4000 + p.crystals * 600;
    p.goods.forEach((g) => { v += GOOD[g.id].price; });
    return Math.round(v);
  }
  function goalOf(S) { return (GOALS[S.mode === 'linked' ? 'linked' : S.worlds[0]] || []).find((g) => g.k === S.goal) || { k: 'wealth', name: '財富', text: '' }; }
  function metric(S, pid) {
    const p = S.players[pid];
    switch (S.goal) {
      case 'collect': return seriesDone(p).length;
      case 'landmark': return owned(S, pid).filter((x) => S.B[x.w].lv[x.i] === 5).length;
      case 'secret': return p.clues;
      case 'explore': return Object.keys(p.codex).length;
      case 'crystal': return p.crystals;
      case 'eco': return p.ecoTotal;
      case 'empire': return S.B.neon ? owned(S, pid, 'neon').reduce((s, x) => s + S.B.neon.lv[x.i] + 1, 0) : 0;
      case 'builder': return p.pubN;
      case 'tri': return S.worlds.filter((w) => owned(S, pid, w).some((x) => S.B[w].lv[x.i] === 5)).length;
      default: return worth(S, pid);
    }
  }
  function goalReached(S, pid) {
    const g = goalOf(S); if (!g.instant) return false;
    if (S.goal === 'builder') return metric(S, pid) >= g.instant && S.ws.neon.prosperity >= 4;
    return metric(S, pid) >= g.instant;
  }
  const transClosed = (S, wk) => S.mods.some((m) => m.w === wk && m.tag === 'trans' && m.mult === 0 && m.until >= S.round) || (wk === 'ocean' && TIDES[S.ws.ocean.tide % 4].k === 'low');
  const transFree = (S, p) => p.pass >= S.round || S.mods.some((m) => m.w === p.w && m.tag === 'freetrans' && m.until >= S.round);

  // ── 事件與紀錄 ───────────────────────────────────────────────────
  function ev(S, e) { (S._ev || (S._ev = [])).push(e); return e; }
  function log(S, text, kind) { S.log.push({ r: S.round, text, kind: kind || '' }); if (S.log.length > 240) S.log.splice(0, S.log.length - 240); ev(S, { t: 'log', text, kind: kind || '' }); }
  /** 錢的唯一出入口。from／to：玩家編號，-1＝銀行 */
  function xfer(S, from, to, n, why) {
    n = Math.round(n); if (!(n > 0)) return 0;
    if (from >= 0) S.players[from].cash -= n; else S.bank -= n;
    if (to >= 0) S.players[to].cash += n; else S.bank += n;
    if (from >= 0) ev(S, { t: 'cash', pid: from, n: -n, bal: S.players[from].cash, why: why || '', other: to });
    if (to >= 0) { const q = S.players[to]; if (q.cash > q.st.maxCash) q.st.maxCash = q.cash; ev(S, { t: 'cash', pid: to, n, bal: q.cash, why: why || '', other: from }); }
    return n;
  }
  const bankPays = (S, pid, n, why) => xfer(S, -1, pid, n, why);

  // ── 建立新局 ─────────────────────────────────────────────────────
  function newPlayer(p, i, wk) {
    return {
      id: i, name: String(p.name || '玩家' + (i + 1)).slice(0, 16), kind: p.kind === 'human' ? 'human' : 'ai', color: p.color || COLORS[i % COLORS.length],
      look: p.look || null, ai: p.ai || null, w: wk, pos: 0, cash: 0, skip: 0, out: false, rank: 0, rebuilt: 0, debt: 0,
      items: [], antiques: [], codex: {}, crystals: 0, clues: 0, job: -1, jobLv: 0, shifts: 0, eco: 0, ecoTotal: 0, pub: 0, pubN: 0,
      rare: false, pass: 0, sd: 0, hd: 0, goods: [], hid: {},
      st: { rentPaid: 0, rentGot: 0, bought: 0, built: 0, cards: 0, laps: 0, trades: 0, maxCash: 0 }
    };
  }
  function create(opt) {
    opt = opt || {};
    const linked = opt.mode === 'linked';
    const worlds = linked ? ['rose', 'ocean', 'neon'] : [byKey[opt.world] ? opt.world : 'ocean'];
    const start = linked && byKey[opt.start] ? opt.start : worlds[0];
    const seed = (opt.seed == null ? Math.floor(Math.random() * 4294967296) : Number(opt.seed)) >>> 0;
    const goals = GOALS[linked ? 'linked' : worlds[0]];
    const S = {
      v: 3, mode: linked ? 'linked' : 'single', worlds, start, seed, r: seed, round: 1, turn: 0, dbl: 0, built: false, traded: 0,
      maxRounds: opt.rounds == null ? 40 : Math.max(0, opt.rounds | 0), goal: goals.some((g) => g.k === opt.goal) ? opt.goal : 'wealth',
      bankrupt: opt.bankrupt === 'rebuild' ? 'rebuild' : 'out', endWhenHumansOut: opt.endWhenHumansOut !== false,
      phase: 'roll', pending: null, q: [], over: false, winner: -1, reason: '', log: [], last: [0, 0], bank: 0, money0: 0,
      B: {}, ws: {}, decks: {}, mods: [], hid: {}, players: [], t0: opt.now || 0
    };
    worlds.forEach((wk) => { const n = W(wk).n; S.B[wk] = { own: Array(n).fill(-1), lv: Array(n).fill(0), mort: Array(n).fill(0) }; S.decks[wk] = { o: perm(S, DECKS[wk].length), p: 0 }; });
    S.ws.rose = { midnight: false };
    S.ws.ocean = { tide: 0, tideNext: -1, glow: false, eco: 0, bonus: 0 };
    S.ws.neon = { prosperity: 0, pubN: 0, part: 0, city: {} };
    CITY.forEach((c) => { S.ws.neon.city[c.k] = 0; });
    const list = (opt.players && opt.players.length ? opt.players : [{ name: '你', kind: 'human' }, { name: 'AI', kind: 'ai' }]).slice(0, 16);
    S.players = list.map((p, i) => newPlayer(p, i, start));
    const cash = opt.cash || W(start).cash, cards = opt.cards == null ? 3 : opt.cards;
    S.players.forEach((p) => {
      p.cash = cash; p.st.maxCash = cash;
      const pool = perm(S, W(start).items.length).map((k) => W(start).items[k]);
      for (let k = 0; k < Math.min(cards, MAX_ITEMS); k++) p.items.push(pool[k % pool.length]);
      if (worlds.indexOf('neon') >= 0 && (start === 'neon' || linked)) { p.job = ri(S, JOBS.length); p.jobLv = 1; }
    });
    S.money0 = S.players.reduce((s, p) => s + p.cash, 0);
    S._ev = [];
    return S;
  }

  // ── 待決定事項 ───────────────────────────────────────────────────
  const pend = (S, P) => { S.pending = P; return P; };
  function pendingOptions(S, P) {
    const p = S.players[P.pid], out = [];
    const add = (o) => { out.push(o); return o; };
    switch (P.k) {
      case 'buy':
        if (p.cash >= P.price) add({ id: 'buy', type: 'buy', label: '買下 ' + $n(P.price) });
        add({ id: 'pass', type: 'pass', label: '不買' }); break;
      case 'up':
        for (let n = 1; n <= P.max; n++) if (p.cash >= P.cost * n) add({ id: 'up:' + n, type: 'up', n, label: (n === 1 ? '加蓋一級 ' : '連升 ' + n + ' 級 ') + $n(P.cost * n) });
        add({ id: 'pass', type: 'pass', label: '先不蓋' }); break;
      case 'ride':
        P.dests.forEach((d, k) => { if (p.cash >= d.fee) add({ id: 'ride:' + k, type: 'ride', k, label: d.label + (d.fee ? ' ' + $n(d.fee) : '（免費）') }); });
        add({ id: 'pass', type: 'pass', label: P.via === 'secret' ? '不走密道' : '不搭' }); break;
      case 'travel':
        P.dests.forEach((wk) => { if (p.cash >= P.fee) add({ id: 'travel:' + wk, type: 'travel', w: wk, label: '前往' + W(wk).name + ' ' + $n(P.fee) }); });
        add({ id: 'pass', type: 'pass', label: '留在' + W(p.w).name }); break;
      case 'shop':
        if (!P.bought && p.items.length < MAX_ITEMS) P.offer.forEach((id, k) => { if (p.cash >= ITEMS[id].price) add({ id: 'shop:' + k, type: 'shop', k, item: id, label: ITEMS[id].name + ' ' + $n(ITEMS[id].price) }); });
        if (S.mode === 'linked') {
          p.goods.forEach((g, k) => { if (g.w !== p.w) add({ id: 'gsell:' + k, type: 'gsell', k, label: '賣出' + GOOD[g.id].name + ' ' + $n(goodsSell(g, p.w)) }); });
          if (p.goods.length < MAX_GOODS) W(p.w).goodsShop.forEach((gid) => { if (p.cash >= GOOD[gid].price) add({ id: 'gbuy:' + gid, type: 'gbuy', g: gid, label: '進貨' + GOOD[gid].name + ' ' + $n(GOOD[gid].price) }); });
        }
        add({ id: 'pass', type: 'pass', label: '離開商店' }); break;
      case 'antique': {
        const a = p.antiques[P.idx];
        if (a && !a.known && p.cash >= P.fee) add({ id: 'appraise', type: 'appraise', label: '鑑定 ' + $n(P.fee) });
        if (a && a.cond < 5 && p.cash >= P.fix) add({ id: 'restore', type: 'restore', label: '修復 ' + $n(P.fix) });
        if (a) add({ id: 'sellAnt', type: 'sellAnt', label: '賣給古董商 ' + $n(antValue(a) * 0.6) });
        add({ id: 'keep', type: 'keep', label: '收進收藏' }); break;
      }
      case 'auction':
        if (p.cash >= P.price) add({ id: 'abuy', type: 'abuy', label: '競標一件稀有古董 ' + $n(P.price) });
        p.antiques.forEach((a, k) => add({ id: 'asell:' + k, type: 'asell', k, label: '拍賣' + ANTIQUES[a.id].name }));
        add({ id: 'pass', type: 'pass', label: '只是看看' }); break;
      case 'puzzle':
        P.pz.opts.forEach((o, k) => add({ id: 'ans:' + k, type: 'ans', k, label: String(o) })); break;
      case 'eco':
        if (p.cash >= P.cost) add({ id: 'fund', type: 'fund', label: '出資 ' + $n(P.cost) });
        add({ id: 'pass', type: 'pass', label: '下次吧' }); break;
      case 'public':
        if (p.cash >= P.cost) CITY.forEach((c) => add({ id: 'pub:' + c.k, type: 'pub', c: c.k, label: '投資' + c.name + ' ' + $n(P.cost) }));
        add({ id: 'pass', type: 'pass', label: '下次吧' }); break;
      case 'job':
        P.opts.forEach((j, k) => add({ id: 'job:' + k, type: 'job', k, label: JOBS[j].name + '・' + JOBS[j].field })); break;
      case 'raise':
        manage(S, p, out, 'raise');
        add({ id: 'bankrupt', type: 'bankrupt', label: '宣告破產' }); break;
      case 'trade':
        add({ id: 'accept', type: 'accept', label: '接受交易' });
        add({ id: 'reject', type: 'reject', label: '拒絕' }); break;
    }
    return out;
  }
  /** 資產管理選項（回合中、或被要求變賣時） */
  function manage(S, p, out, mode) {
    owned(S, p.id).forEach(({ w, i }) => {
      const B = S.B[w], t = tile(w, i), key = w + ':' + i;
      if (B.lv[i] > 0) out.push({ id: 'sellLv:' + key, type: 'sellLv', w, i, label: '拆掉' + t.name + '一級 +' + $n(lvRefund(S, w, i)) });
      else if (!B.mort[i]) out.push({ id: 'mort:' + key, type: 'mort', w, i, label: '抵押' + t.name + ' +' + $n(mortValue(w, i)) });
      if (mode !== 'raise' && B.mort[i] && p.cash >= redeemCost(w, i)) out.push({ id: 'redeem:' + key, type: 'redeem', w, i, label: '贖回' + t.name + ' ' + $n(redeemCost(w, i)) });
      if (mode !== 'raise' && !S.built && !B.mort[i] && B.lv[i] < 5 && w === p.w && p.cash >= upCost(S, w, i) && sameDistrict(S, w, i, p.id) >= 2) out.push({ id: 'build:' + key, type: 'build', w, i, label: '在' + t.name + '加蓋 ' + $n(upCost(S, w, i)) });
    });
    if (mode === 'raise') {
      p.antiques.forEach((a, k) => out.push({ id: 'sellAnt:' + k, type: 'sellAntK', k, label: '賣掉' + ANTIQUES[a.id].name + ' +' + $n(antValue(a) * 0.6) }));
      p.goods.forEach((g, k) => out.push({ id: 'dump:' + k, type: 'dump', k, label: '便宜賣掉' + GOOD[g.id].name + ' +' + $n(GOOD[g.id].price * 0.5) }));
    } else {
      if (S.worlds.indexOf('rose') >= 0 && owned(S, p.id, 'rose').length) p.antiques.forEach((a, k) => { if (a.known && a.real && !a.ex) out.push({ id: 'exhibit:' + k, type: 'exhibit', k, label: '展出' + ANTIQUES[a.id].name }); });
      if (S.traded < 2 && p.id === S.turn) active(S).forEach((q) => { if (q.id !== p.id) out.push({ id: 'trade:' + q.id, type: 'trade', to: q.id, label: '和' + q.name + '交易' }); });
    }
  }
  /** 變賣能湊到多少（判斷是不是只能破產） */
  function raiseable(S, p) {
    let v = 0;
    owned(S, p.id).forEach(({ w, i }) => { const B = S.B[w]; v += B.lv[i] * lvRefund(S, w, i); if (!B.mort[i]) v += mortValue(w, i); });
    p.antiques.forEach((a) => { v += r10(antValue(a) * 0.6); });
    p.goods.forEach((g) => { v += r10(GOOD[g.id].price * 0.5); });
    return v;
  }
  function legal(S) {
    if (!S || S.over) return [];
    if (S.pending) return pendingOptions(S, S.pending);
    const p = cur(S), out = [];
    if (S.phase === 'roll') {
      out.push({ id: 'roll', type: 'roll', label: '擲骰子' });
      p.items.forEach((id, k) => { const o = itemOption(S, p, k); if (o) out.push(o); });
    } else out.push({ id: 'end', type: 'end', label: '結束回合' });
    manage(S, p, out, S.phase);
    return out;
  }
  const actor = (S) => (S.over ? -1 : S.pending ? S.pending.pid : S.turn);

  // ── 道具 ─────────────────────────────────────────────────────────
  function itemOption(S, p, k) {
    const id = p.items[k], it = ITEMS[id]; if (!it) return null;
    const base = { id: 'item:' + k, type: 'item', k, item: id, label: '使用' + it.name };
    switch (it.kind) {
      case 'free': return null;                                              // 付過路費時自動使用
      case 'ctrl': return Object.assign(base, { args: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], label: '使用' + it.name + '（指定步數）' });
      case 'appraise': { const a = p.antiques.map((x, j) => (x.known ? -1 : j)).filter((j) => j >= 0); return a.length ? Object.assign(base, { args: a }) : null; }
      case 'upgrade': { const a = owned(S, p.id).filter((x) => !S.B[x.w].mort[x.i] && S.B[x.w].lv[x.i] < 5).map((x) => x.w + ':' + x.i); return a.length ? Object.assign(base, { args: a }) : null; }
      case 'boost': return it.d === 'own' && !owned(S, p.id, p.w).length ? null : (it.d !== 'own' && p.w !== 'rose') ? null : base;
      case 'tide': return S.worlds.indexOf('ocean') >= 0 ? Object.assign(base, { args: [0, 1, 2, 3] }) : null;
      default: return base;
    }
  }
  function give(S, p, id) {
    if (p.items.length >= MAX_ITEMS) { const n = r10(ITEMS[id].price * 0.5); bankPays(S, p.id, n, 'item'); log(S, `${p.name} 道具滿了，${ITEMS[id].name} 換成 ${$n(n)}`); return; }
    p.items.push(id); ev(S, { t: 'item', pid: p.id, item: id, act: 'gain' }); log(S, `${p.name} 得到道具：${ITEMS[id].name}`, 'good');
  }
  function useItem(S, p, k, arg) {
    const id = p.items[k], it = ITEMS[id];
    p.items.splice(k, 1);
    ev(S, { t: 'item', pid: p.id, item: id, act: 'use', arg });
    log(S, `${p.name} 使用道具：${it.name}`, 'card');
    switch (it.kind) {
      case 'ctrl': {
        const n = arg; let a = Math.max(1, Math.min(6, Math.floor(n / 2))); if (n - a > 6) a = n - 6;
        S.last = [a, n - a]; ev(S, { t: 'dice', pid: p.id, d: S.last.slice(), ctrl: true });
        S.phase = 'move';
        S.q.push({ k: 'move', pid: p.id, steps: n, kind: 'walk' }, { k: 'after', pid: p.id, dbl: false });
        break;
      }
      case 'antique': S.q.push({ k: 'antique', pid: p.id, rare: !!it.rare }); break;
      case 'appraise': { const a = p.antiques[arg]; a.known = true; ev(S, { t: 'antique', pid: p.id, act: 'appraise', a: Object.assign({}, a) }); log(S, `鑑定結果：${ANTIQUES[a.id].name} 是${a.real ? '真品！' : '贗品……'}`, a.real ? 'good' : 'bad'); series(S, p); break; }
      case 'boost': {
        let d = it.d;
        if (d === 'own') { const c = {}; owned(S, p.id, p.w).forEach((x) => { const dd = tile(x.w, x.i).d; c[dd] = (c[dd] || 0) + 1; }); d = +Object.keys(c).sort((a, b) => c[b] - c[a])[0]; }
        S.mods.push({ w: p.w, tag: 'pd:' + d, pid: p.id, mult: it.mult, until: S.round + it.rounds - 1 });
        log(S, `${W(p.w).districts[d].name}裡 ${p.name} 的地過路費 ×${it.mult}，持續 ${it.rounds} 輪`, 'good'); break;
      }
      case 'steal': active(S).forEach((q) => { if (q.id !== p.id) { const n = r10(Math.max(0, q.cash) * it.pct); if (n > 0) S.q.push({ k: 'pay', pid: q.id, to: p.id, n, why: it.name }); } }); break;
      case 'tide': S.ws.ocean.tideNext = arg; log(S, `下一輪潮汐指定為${TIDES[arg].name}`, 'good'); break;
      case 'rare': p.rare = true; break;
      case 'pass': p.pass = S.round + it.rounds - 1; break;
      case 'upgrade': { const [w, i] = String(arg).split(':'); const ii = +i; S.B[w].lv[ii]++; ev(S, { t: 'build', pid: p.id, w, i: ii, lv: S.B[w].lv[ii], n: 1, free: true }); log(S, `${tile(w, ii).name} 升級成${W(w).levels[S.B[w].lv[ii]]}`, 'good'); hiddenBuild(S, p, w, ii); break; }
      case 'jobup': if (p.job < 0) { p.job = ri(S, JOBS.length); p.jobLv = 1; } else p.jobLv = Math.min(5, p.jobLv + 1); ev(S, { t: 'job', pid: p.id, job: p.job, lv: p.jobLv }); log(S, `${p.name} 成為 Lv.${p.jobLv} ${JOBS[p.job].name}`, 'good'); break;
    }
  }

  // ── 收藏 ─────────────────────────────────────────────────────────
  function newAntique(S, rare) {
    const pool = ANTIQUES.filter((a) => (rare ? a.r >= 2 : true)), w = pool.map((a) => (rare ? 1 : a.r === 1 ? 6 : a.r === 2 ? 3 : 1));
    let x = rnd(S) * w.reduce((a, b) => a + b, 0), k = 0; while ((x -= w[k]) > 0 && k < pool.length - 1) k++;
    return { id: pool[k].id, cond: 1 + ri(S, 5), real: rnd(S) < 0.82, known: false, ex: false };
  }
  function series(S, p) {
    const n = seriesDone(p).length;
    if (n > p.sd) { p.sd = n; bankPays(S, p.id, 6000, 'series'); ev(S, { t: 'series', pid: p.id, n }); log(S, `${p.name} 集滿一整套古董！獎勵 $6,000`, 'good'); }
  }
  function gainAntique(S, p, rare) {
    const a = newAntique(S, rare), b = ANTIQUES[a.id];
    p.antiques.push(a);
    ev(S, { t: 'antique', pid: p.id, act: 'gain', a: Object.assign({}, a) });
    log(S, `${p.name} 得到古董：${b.name}（${a.cond} 星品相）`, 'good');
    pend(S, { k: 'antique', pid: p.id, idx: p.antiques.length - 1, fee: r10(b.val * 0.06), fix: r10(b.val * 0.08) });
  }
  function newCreature(S, p) {
    const low = TIDES[S.ws.ocean.tide % 4].k === 'low', r = rnd(S);
    let rar = r < (low ? 0.45 : 0.6) ? 1 : r < (low ? 0.8 : 0.9) ? 2 : 3;
    if (p.rare) { rar = 3; p.rare = false; }
    return pick(S, CREATURES.filter((c) => c.r === rar));
  }
  function photo(S, p, quiet) {
    const c = newCreature(S, p), fresh = !p.codex[c.id];
    p.codex[c.id] = (p.codex[c.id] || 0) + 1;
    const n = (fresh ? [800, 2000, 5000][c.r - 1] : 300) * (S.ws.ocean.glow ? 2 : 1);
    ev(S, { t: 'creature', pid: p.id, id: c.id, fresh, n, quiet: !!quiet });
    bankPays(S, p.id, n, 'creature');
    log(S, `${p.name} 拍到${c.name}${fresh ? '（新圖鑑！）' : ''}，得 ${$n(n)}`, fresh ? 'good' : '');
    const deep = p.w === 'ocean' && W('ocean').depth[tile('ocean', p.pos).d] === 2;
    if (deep && rnd(S) < 0.4) { p.crystals++; ev(S, { t: 'crystal', pid: p.id, n: p.crystals }); log(S, `${p.name} 在深海找到一片水晶碎片（${p.crystals} 片）`, 'good'); }
    const h = habitatsDone(p).length;
    if (h > p.hd) { p.hd = h; bankPays(S, p.id, 6000, 'habitat'); ev(S, { t: 'series', pid: p.id, n: h, kind: 'codex' }); log(S, `${p.name} 完成一整區圖鑑！獎勵 $6,000`, 'good'); }
  }
  function ecoAdd(S, pts) {
    const O = S.ws.ocean;
    O.eco += pts; ev(S, { t: 'eco', v: Math.min(100, O.eco) });
    if (O.eco >= 100) {
      const live = active(S), tot = live.reduce((s, q) => s + q.eco, 0) || 1, pot = 24000;
      live.forEach((q) => { const n = r10(pot * q.eco / tot); if (n) bankPays(S, q.id, n, 'eco'); q.eco = 0; });
      O.eco = 0; O.bonus++; ev(S, { t: 'eco', v: 0, bonus: true });
      log(S, `生態指數達到 100%！依出資比例發放 ${$n(pot)} 生態紅利`, 'good');
    }
  }

  // ── 解謎（題目由引擎出、答案由引擎判） ───────────────────────────
  function genPuzzle(S) {
    const kind = ri(S, 4);
    const shuffle = (ans, wrong) => { const opts = [ans]; wrong.forEach((w) => { if (opts.indexOf(w) < 0 && opts.length < 3) opts.push(w); }); let x = 1; while (opts.length < 3) { const v = typeof ans === 'number' ? ans + x * 2 + 1 : ans + "'"; if (opts.indexOf(v) < 0) opts.push(v); x++; } const o = perm(S, opts.length).map((k) => opts[k]); return { opts: o, a: o.indexOf(ans) }; };
    if (kind === 0) {
      const h = 1 + ri(S, 11), m = [0, 15, 30, 45][ri(S, 4)], add = [25, 40, 45, 70, 95][ri(S, 5)], tot = h * 60 + m + add;
      const fmt = (t) => `${((Math.floor(t / 60) - 1 + 120) % 12) + 1}:${String(((t % 60) + 60) % 60).padStart(2, '0')}`;
      const s = shuffle(fmt(tot), [fmt(tot + 15), fmt(tot - 15), fmt(tot + 60), fmt(tot - 30)]);
      return { title: '第十三聲鐘響', q: `鐘樓的指針停在 ${h}:${String(m).padStart(2, '0')}。機關說：「再過 ${add} 分鐘，門就會打開。」門會在幾點打開？`, opts: s.opts, a: s.a };
    }
    if (kind === 1) {
      const a = 2 + ri(S, 9), d = 2 + ri(S, 7), seq = [a, a + d, a + 2 * d, a + 3 * d], ans = a + 4 * d;
      const s = shuffle(ans, [ans + d, ans - 1, ans + 2]);
      return { title: '樂譜上的數字', q: `手抄樂譜的頁碼被撕掉一角：${seq.join('、')}、？ 下一頁是第幾頁？`, opts: s.opts, a: s.a };
    }
    if (kind === 2) {
      const from = 1 + ri(S, 6), to = from + 2 + ri(S, 4); let sum = 0; for (let x = from; x <= to; x++) sum += x;
      const s = shuffle(sum, [sum + to, sum - from, sum + 1]);
      return { title: '整點的鐘聲', q: `鐘樓整點敲鐘，幾點就敲幾下。從 ${from} 點到 ${to} 點（兩頭都算），一共敲了幾下？`, opts: s.opts, a: s.a };
    }
    const sIdx = ri(S, 6), other = (sIdx + 1 + ri(S, 5)) % 6, ks = perm(S, 4).slice(0, 3);
    const odd = ANTIQUES[other * 4 + ri(S, 4)].name, same = ks.map((k) => ANTIQUES[sIdx * 4 + k].name);
    const o = perm(S, 4).map((k) => same.concat([odd])[k]);
    return { title: '哪一件不一樣', q: '收藏室裡擺了四件古董，其中一件不屬於同一個系列。是哪一件？', opts: o, a: o.indexOf(odd) };
  }

  // ── 每一步的結算 ─────────────────────────────────────────────────
  function run(S, st) {
    const p = st.pid != null ? S.players[st.pid] : null;
    switch (st.k) {
      case 'move': return stMove(S, p, st);
      case 'land': return stLand(S, p, st.opt || {});
      case 'tileFx': { const t = tile(p.w, p.pos), h = T_[t.t]; if (h) h(S, p, t, st.opt || {}); return; }
      case 'after': return stAfter(S, p, st);
      case 'pay': return stPay(S, p, st);
      case 'fx': return effect(S, p, st.c, st.mult || 1);
      case 'antique': return gainAntique(S, p, st.rare);
      case 'photo': return photo(S, p, st.quiet);
      case 'card': return drawCard(S, p);
      case 'eco': return ecoAdd(S, st.pts);
      case 'ecoFund': p.eco += st.n; p.ecoTotal += st.n; return ecoAdd(S, st.pts);
      case 'travelOffer': {
        if (S.mode !== 'linked' || p.out) return;
        const dests = S.worlds.filter((w) => w !== p.w);
        if (p.cash >= TRAVEL_FEE) pend(S, { k: 'travel', pid: p.id, dests, fee: TRAVEL_FEE });
        return;
      }
      case 'secret': {
        const w = W(p.w), ahead = []; for (let k = 1; k < w.n && ahead.length < 2; k++) { const t = w.board[(p.pos + k) % w.n]; if (t.t === 'mystery') ahead.push({ to: t.i, steps: k, fee: 0, label: '密道通往' + w.districts[t.d].name }); }
        if (ahead.length) pend(S, { k: 'ride', pid: p.id, via: 'secret', dests: ahead });
        return;
      }
      case 'warp': {                                                   // 直接傳送（隱藏水道、特殊探索的通道）
        const from = p.pos; p.pos = st.to; ev(S, { t: 'move', pid: p.id, w: p.w, from, to: st.to, steps: 0, kind: 'teleport' });
        S.q.unshift({ k: 'land', pid: p.id, opt: { noGate: true, noRide: true } }); return;
      }
    }
  }
  function stMove(S, p, st) {
    const w = W(p.w), from = p.pos, steps = st.steps;
    p.pos = (((from + steps) % w.n) + w.n) % w.n;
    const passGo = steps > 0 && from + steps >= w.n;
    ev(S, { t: 'move', pid: p.id, w: p.w, from, to: p.pos, steps, kind: st.kind || 'walk' });
    if (passGo) { p.st.laps++; bankPays(S, p.id, w.go, 'go'); log(S, `${p.name} 經過起點，領 ${$n(w.go)}`, 'good'); }
    const next = [{ k: 'land', pid: p.id, opt: st.opt || {} }];
    if (passGo && S.mode === 'linked') next.push({ k: 'travelOffer', pid: p.id });
    S.q.unshift.apply(S.q, next);
  }
  function stLand(S, p, opt) {
    const t = tile(p.w, p.pos);
    ev(S, { t: 'land', pid: p.id, w: p.w, i: p.pos, tt: t.t });
    hiddenLand(S, p, t);
    if (S.pending) { S.q.unshift({ k: 'tileFx', pid: p.id, opt }); return; }        // 隱藏事件先演，格子本身的效果（例如過路費）等它結束再算
    const h = T_[t.t]; if (h) h(S, p, t, opt);
  }
  function stAfter(S, p, st) {
    if (S.over) return;
    if (p.out) { nextTurn(S); return; }
    if (st.dbl && S.dbl < 3 && !p.skip) { S.phase = 'roll'; log(S, `${p.name} 擲出雙數，再擲一次`); ev(S, { t: 'again', pid: p.id }); }
    else S.phase = 'end';
  }
  function stPay(S, p, st) {
    if (!(st.n > 0) || p.out) return;
    if (st.to >= 0 && S.players[st.to].out) st.to = -1;
    if (p.cash < st.n) {
      S.q.unshift(st);
      if (raiseable(S, p) + p.cash >= st.n) { pend(S, { k: 'raise', pid: p.id, amt: st.n, to: st.to, why: st.why }); ev(S, { t: 'raise', pid: p.id, amt: st.n }); }
      else { S.q.shift(); bankrupt(S, p, st.to); }
      return;
    }
    xfer(S, p.id, st.to, st.n, st.why);
    if (st.why === 'rent') {
      const o = S.players[st.to]; p.st.rentPaid += st.n; if (o) o.st.rentGot += st.n;
      ev(S, { t: 'rent', pid: p.id, to: st.to, w: st.w, i: st.i, n: st.n });
      log(S, `${p.name} 付給 ${o ? o.name : '銀行'} ${$n(st.n)}（${tile(st.w, st.i).name}）`, 'rent');
    }
  }
  function bankrupt(S, p, to) {
    const cred = to >= 0 && !S.players[to].out ? S.players[to] : null;
    owned(S, p.id).forEach(({ w, i }) => { const B = S.B[w]; if (cred) B.own[i] = cred.id; else { B.own[i] = -1; B.lv[i] = 0; B.mort[i] = 0; } });
    if (p.cash > 0) xfer(S, p.id, cred ? cred.id : -1, p.cash, 'broke');
    if (cred) cred.antiques.push.apply(cred.antiques, p.antiques.map((a) => Object.assign(a, { ex: false })));
    p.antiques = []; p.items = []; p.goods = [];
    if (S.bankrupt === 'rebuild' && !p.rebuilt) {
      p.rebuilt = 1; p.debt += 15000; bankPays(S, p.id, 15000, 'rebuild');
      ev(S, { t: 'broke', pid: p.id, to: cred ? cred.id : -1, mode: 'rebuild' });
      log(S, `${p.name} 破產了${cred ? `，資產歸 ${cred.name}` : ''}。重建模式：銀行貸款 $15,000 讓 TA 東山再起`, 'bad');
      return;
    }
    p.out = true; p.rank = active(S).length + 1;
    S.q = S.q.filter((s) => s.pid !== p.id || s.k === 'after');
    if (S.pending && S.pending.pid === p.id) S.pending = null;
    if (S.pending && S.pending.k === 'trade' && S.pending.from === p.id) S.pending = null;
    ev(S, { t: 'broke', pid: p.id, to: cred ? cred.id : -1, mode: 'out' });
    log(S, `${p.name} 破產了${cred ? `，資產歸 ${cred.name}` : ''}`, 'bad');
    const live = active(S);
    if (live.length <= 1) finish(S, 'last');
    else if (S.endWhenHumansOut && S.players.some((q) => q.kind === 'human') && !live.some((q) => q.kind === 'human')) finish(S, 'humans');
  }

  // ── 格子 ─────────────────────────────────────────────────────────
  const T_ = {
    land(S, p, t) {
      const B = S.B[p.w], o = B.own[t.i];
      if (o < 0) {
        if (p.cash >= t.price) pend(S, { k: 'buy', pid: p.id, w: p.w, i: t.i, price: t.price });
        else log(S, `${p.name} 想買${t.name}，可惜錢不夠`);
      } else if (o === p.id) {
        if (B.mort[t.i]) { log(S, `${t.name} 還在抵押中，先贖回才能加蓋`); return; }
        if (B.lv[t.i] >= 5) { log(S, `${t.name} 已經是${W(p.w).levels[5]}`); return; }
        const cost = upCost(S, p.w, t.i), max = Math.min(5 - B.lv[t.i], UP_MAX, Math.floor(p.cash / cost));
        if (max >= 1) pend(S, { k: 'up', pid: p.id, w: p.w, i: t.i, cost, max });
      } else {
        if (B.mort[t.i]) { log(S, `${t.name} 抵押中，這次不用付過路費`); return; }
        const r = rentOf(S, p.w, t.i), fk = p.items.findIndex((k) => ITEMS[k].kind === 'free');
        if (fk >= 0 && r >= 800) { const id = p.items.splice(fk, 1)[0]; ev(S, { t: 'item', pid: p.id, item: id, act: 'use', auto: true }); log(S, `${p.name} 用了${ITEMS[id].name}，免付 ${$n(r)}`, 'good'); return; }
        S.q.unshift({ k: 'pay', pid: p.id, to: o, n: r, why: 'rent', w: p.w, i: t.i });
      }
    },
    go(S, p) { log(S, `${p.name} 停在${S.mode === 'linked' ? W(p.w).hub : '起點'}`); },
    rest(S, p) { log(S, `${p.name} 在休息格喘口氣`); },
    trans(S, p, t, opt) {
      const w = W(p.w);
      if (opt.noRide) return;
      if (transClosed(S, p.w)) { log(S, `${w.trans}暫停營運`); ev(S, { t: 'notice', pid: p.id, text: `${w.trans}暫停營運，這次搭不了` }); return; }
      const fee = transFree(S, p) ? 0 : w.transFee, dests = [];
      let k = 1; while (w.board[(p.pos + k) % w.n].t !== 'trans') k++;
      const nx = w.board[(p.pos + k) % w.n];
      dests.push({ to: nx.i, steps: k, fee, label: `搭${w.trans}到${w.districts[nx.d].name}` });
      if (p.w === 'ocean' && TIDES[S.ws.ocean.tide % 4].k === 'high') {              // 漲潮：深海直達車開放
        for (let j = k + 1; j < w.n; j++) { const x = w.board[(p.pos + j) % w.n]; if (x.t === 'trans' && w.depth[x.d] === 2 && w.depth[nx.d] !== 2) { dests.push({ to: x.i, steps: j, fee: fee ? fee + 500 : 0, label: `深海直達車到${w.districts[x.d].name}` }); break; } }
      }
      pend(S, { k: 'ride', pid: p.id, via: 'trans', dests });
    },
    shop(S, p) {
      const w = W(p.w), offer = perm(S, w.items.length).slice(0, 3).map((k) => w.items[k]);
      if (p.items.length >= MAX_ITEMS && S.mode !== 'linked') { log(S, `${p.name} 的道具已經滿了`); return; }
      pend(S, { k: 'shop', pid: p.id, offer, bought: false });
    },
    fate(S, p) { drawCard(S, p); },
    func(S, p) { drawCard(S, p); },
    antique(S, p) { gainAntique(S, p, S.ws.rose.midnight && rnd(S) < 0.5); },
    mystery(S, p, t, opt) {
      const e = pick(S, MYSTERY), mid = S.ws.rose.midnight && p.w === 'rose', m = mid ? 2 : 1;
      ev(S, { t: 'event', pid: p.id, kind: 'mystery', title: e.t, text: e.d + (mid ? '。午夜時分，獎勵加倍！' : '') });
      log(S, `${p.name} 遇到神秘事件：${e.t}${mid ? '（午夜加倍）' : ''}`, 'card');
      const next = [{ k: 'fx', pid: p.id, c: e, mult: m }];
      if (mid) { p.clues++; ev(S, { t: 'clue', pid: p.id, n: p.clues }); log(S, `${p.name} 在午夜找到一條線索（${p.clues} 條）`, 'good'); if (!opt.noSecret) next.push({ k: 'secret', pid: p.id }); }
      S.q.unshift.apply(S.q, next);
    },
    auction(S, p) { pend(S, { k: 'auction', pid: p.id, price: 3200 }); },
    puzzle(S, p) { pend(S, { k: 'puzzle', pid: p.id, pz: genPuzzle(S), mult: S.ws.rose.midnight ? 2 : 1 }); },
    explore(S, p) { photo(S, p); },
    tide(S, p) {
      const e = pick(S, TIDE_EVENTS);
      ev(S, { t: 'event', pid: p.id, kind: 'tide', title: e.t, text: e.d }); log(S, `潮汐事件：${e.t}`, 'card');
      S.q.unshift({ k: 'fx', pid: p.id, c: e });
    },
    eco(S, p) { if (p.cash >= 2000) pend(S, { k: 'eco', pid: p.id, cost: 2000, pts: 12 }); },
    job(S, p) {
      if (p.job < 0) { pend(S, { k: 'job', pid: p.id, opts: perm(S, JOBS.length).slice(0, 3) }); return; }
      work(S, p);
    },
    biz(S, p) {
      const e = pick(S, BIZ_EVENTS);
      ev(S, { t: 'event', pid: p.id, kind: 'biz', title: e.t, text: e.d }); log(S, `商業事件：${e.t}`, 'card');
      S.q.unshift({ k: 'fx', pid: p.id, c: e });
    },
    public(S, p) { const N = S.ws.neon; if (p.cash >= 4000 && N.prosperity < 5) pend(S, { k: 'public', pid: p.id, cost: 4000 }); else log(S, N.prosperity >= 5 ? '城市已經繁榮到頂了' : `${p.name} 現金不夠出資公共建設`); },
    xplore(S, p) {
      const w = W(p.w), r = rnd(S);
      if (r < 0.45) { const n = 2000 + ri(S, 5) * 1000; ev(S, { t: 'event', pid: p.id, kind: 'xplore', title: '特殊探索', text: `你在巷弄深處找到 ${$n(n)}` }); bankPays(S, p.id, n, 'xplore'); log(S, `${p.name} 特殊探索得 ${$n(n)}`, 'good'); }
      else if (r < 0.8) { const id = pick(S, w.items); ev(S, { t: 'event', pid: p.id, kind: 'xplore', title: '特殊探索', text: `你撿到一張${ITEMS[id].name}` }); give(S, p, id); }
      else { const g = pick(S, w.board.filter((t) => t.t === 'gate')); ev(S, { t: 'event', pid: p.id, kind: 'xplore', title: '特殊探索', text: `一條祕密通道把你帶到${w.districts[g.d].name}` }); S.q.unshift({ k: 'warp', pid: p.id, to: g.i }); }
    },
    gate(S, p, t, opt) {
      const w = W(p.w);
      if (opt.noGate || p.cash < GATE_FEE) return;
      const dests = w.board.filter((x) => x.t === 'gate' && x.i !== t.i).map((g) => ({ to: g.i, steps: (g.i - p.pos + w.n) % w.n, fee: GATE_FEE, label: `傳送到${w.districts[g.d].name}`, warp: true }));
      pend(S, { k: 'ride', pid: p.id, via: 'gate', dests });
    }
  };
  function work(S, p) {
    const wage = 1500 + 700 * p.jobLv;
    p.shifts++; bankPays(S, p.id, wage, 'job');
    log(S, `${p.name} 以${JOBS[p.job].name}身分上班，薪水 ${$n(wage)}`, 'good');
    if (p.shifts % 2 === 0 && p.jobLv < 5) { p.jobLv++; ev(S, { t: 'job', pid: p.id, job: p.job, lv: p.jobLv }); log(S, `${p.name} 升為 Lv.${p.jobLv} ${JOBS[p.job].name}`, 'good'); }
  }
  function drawCard(S, p) {
    const dk = S.decks[p.w], deck = DECKS[p.w], c = deck[dk.o[dk.p % dk.o.length]];
    dk.p++; p.st.cards++;
    ev(S, { t: 'card', pid: p.id, w: p.w, deck: p.w === 'rose' ? 'fate' : 'func', title: c.t });
    log(S, `${p.name} 抽到${p.w === 'rose' ? '命運卡' : '功能卡'}：${c.t}`, 'card');
    S.q.unshift({ k: 'fx', pid: p.id, c });
  }
  function effect(S, p, c, mult) {
    const w = W(p.w);
    switch (c.e) {
      case 'cash': if (c.n > 0) bankPays(S, p.id, c.n * mult, 'card'); else S.q.unshift({ k: 'pay', pid: p.id, to: -1, n: -c.n, why: 'card' }); break;
      case 'goto': { const to = c.i != null ? c.i : w.board.find((x) => x.name === c.name).i; S.q.unshift({ k: 'move', pid: p.id, steps: (to - p.pos + w.n) % w.n || w.n, kind: 'walk' }); break; }
      case 'trans': { let k = 1; while (w.board[(p.pos + k) % w.n].t !== 'trans') k++; S.q.unshift({ k: 'move', pid: p.id, steps: k, kind: 'walk' }); break; }
      case 'back': S.q.unshift({ k: 'move', pid: p.id, steps: -c.n, kind: 'back' }); break;
      case 'item': give(S, p, c.id); break;
      case 'each': {
        const steps = [];
        active(S).forEach((q) => { if (q.id === p.id) return; if (c.n > 0) steps.push({ k: 'pay', pid: q.id, to: p.id, n: c.n * mult, why: 'card' }); else steps.push({ k: 'pay', pid: p.id, to: q.id, n: -c.n, why: 'card' }); });
        S.q.unshift.apply(S.q, steps); break;
      }
      case 'all': active(S).forEach((q) => bankPays(S, q.id, c.n * mult, 'card')); break;
      case 'repair': { const lv = owned(S, p.id).reduce((s, x) => s + S.B[x.w].lv[x.i], 0); if (lv) S.q.unshift({ k: 'pay', pid: p.id, to: -1, n: lv * c.n, why: 'repair' }); else log(S, `${p.name} 沒有建築，不用付修繕費`); break; }
      case 'antique': gainAntique(S, p, mult > 1); break;
      case 'creature': photo(S, p); break;
      case 'skip': p.skip = 1; ev(S, { t: 'skip', pid: p.id, later: true }); break;
      case 'portrait': { const has = S.B.rose && owned(S, p.id, 'rose').some((x) => tile('rose', x.i).d === 3); bankPays(S, p.id, (has ? 4000 : 1500) * mult, 'card'); if (S.ws.rose.midnight) { p.clues++; ev(S, { t: 'clue', pid: p.id, n: p.clues }); } break; }
      case 'musicbox': bankPays(S, p.id, (p.antiques.some((a) => ANTIQUES[a.id].s === 2) ? 5000 : 500) * mult, 'card'); break;
      case 'reveal': { const a = p.antiques.find((x) => !x.known); if (a) { a.known = true; ev(S, { t: 'antique', pid: p.id, act: 'appraise', a: Object.assign({}, a) }); log(S, `${ANTIQUES[a.id].name} 是${a.real ? '真品！' : '贗品……'}`, a.real ? 'good' : 'bad'); series(S, p); } else log(S, '你手上沒有未鑑定的古董'); break; }
      case 'collector': {
        if (!p.antiques.length) { log(S, '可惜你手上沒有古董'); break; }
        const a = p.antiques.slice().sort((x, y) => antValue(y) - antValue(x))[0];
        a.known = true; const n = a.real ? Math.round(antValue(a) * 1.6) : Math.round(antValue(a) * 0.5);
        p.antiques.splice(p.antiques.indexOf(a), 1); bankPays(S, p.id, n, 'antique');
        ev(S, { t: 'antique', pid: p.id, act: 'sold', a: Object.assign({}, a) });
        log(S, `收藏家買走${ANTIQUES[a.id].name}（${a.real ? '真品' : '被識破是贗品'}），付 ${$n(n)}`, a.real ? 'good' : 'bad'); break;
      }
      case 'mod': S.mods.push({ w: p.w, tag: c.tag, mult: c.mult, until: S.round + c.rounds - 1 }); ev(S, { t: 'mod', w: p.w, tag: c.tag, mult: c.mult }); break;
      case 'mods': c.tags.forEach((tag) => S.mods.push({ w: p.w, tag, mult: c.mult, until: S.round + c.rounds - 1 })); ev(S, { t: 'mod', w: p.w, tag: c.tags.join(','), mult: c.mult }); break;
      case 'glow': S.ws.ocean.glow = true; ev(S, { t: 'phase', w: 'ocean', k: 'glow' }); break;
      case 'allcreature': active(S).forEach((q) => photo(S, q, true)); break;
      case 'eco': if (p.cash >= c.n) S.q.unshift({ k: 'pay', pid: p.id, to: -1, n: c.n, why: 'eco' }, { k: 'ecoFund', pid: p.id, n: c.n, pts: c.pts }); break;
      case 'ecoall': ecoAdd(S, c.pts); break;
    }
  }

  // ── 隱藏事件 ─────────────────────────────────────────────────────
  function hidden(S, p, key) {
    const h = HIDDEN[key]; if (!h) return false;
    if (h.once === 'game' ? S.hid[key] : p && p.hid[key]) return false;
    if (h.once === 'game') S.hid[key] = 1; else p.hid[key] = 1;
    ev(S, { t: 'hidden', pid: p ? p.id : -1, key, w: h.w, title: h.title, text: h.text });
    log(S, `隱藏事件：${h.title}`, 'card');
    return true;
  }
  function hiddenLand(S, p, t) {
    if (p.w === 'rose') {
      if (S.ws.rose.midnight && t.d === 1 && p.antiques.length >= 3 && hidden(S, p, 'roseBell')) { p.clues++; ev(S, { t: 'clue', pid: p.id, n: p.clues }); gainAntique(S, p, true); return; }
      if (owned(S, p.id, 'rose').filter((x) => tile('rose', x.i).d === 3).length >= 3 && p.antiques.some((a) => a.ex) && hidden(S, p, 'rosePortrait')) bankPays(S, p.id, 8000, 'hidden');
    } else if (p.w === 'ocean') {
      const O = W('ocean');
      if (O.depth[t.d] === 2 && TIDES[S.ws.ocean.tide % 4].k === 'low' && Object.keys(p.codex).length >= 10 && hidden(S, p, 'oceanWhale')) { p.crystals += 2; ev(S, { t: 'crystal', pid: p.id, n: p.crystals }); bankPays(S, p.id, 5000, 'hidden'); }
      if (t.t === 'land' && t.name === '古代遺跡' && S.B.ocean.own[t.i] === p.id && hidden(S, p, 'oceanRuins')) {
        p.crystals++; ev(S, { t: 'crystal', pid: p.id, n: p.crystals });
        const pal = O.board.find((x) => x.t === 'land' && x.d === 2); if (pal) S.q.unshift({ k: 'warp', pid: p.id, to: pal.i });
      }
    } else if (p.w === 'neon') {
      if (t.d === 4 && W('neon').dayParts[S.ws.neon.part % 4].k === 'night' && p.job >= 0 && (JOBS[p.job].ind === 'art' || JOBS[p.job].ind === 'ent') && hidden(S, p, 'neonGig')) bankPays(S, p.id, 5000, 'hidden');
    }
  }
  function hiddenBuild(S, p, w, i) {
    if (w === 'neon' && S.B.neon.lv[i] === 5 && hidden(S, p, 'neonLegend')) bankPays(S, p.id, 10000, 'hidden');
  }

  // ── 回合與輪 ─────────────────────────────────────────────────────
  function startTurn(S) {
    for (let guard = 0; guard < S.players.length * 2; guard++) {
      const p = cur(S);
      S.dbl = 0; S.built = false; S.traded = 0; S.phase = 'roll';
      ev(S, { t: 'turn', pid: p.id, round: S.round });
      if (p.skip > 0) { p.skip--; ev(S, { t: 'skip', pid: p.id }); log(S, `${p.name} 休息一回合`); if (!advance(S)) return; continue; }
      return;
    }
  }
  /** 換下一位；回傳 false 表示遊戲在換輪時結束了 */
  function advance(S) {
    const n = S.players.length; let k = S.turn, wrapped = false;
    for (let s = 0; s < n; s++) { k = (k + 1) % n; if (k === 0) wrapped = true; if (!S.players[k].out) break; }
    if (k <= S.turn) wrapped = true;
    S.turn = k;
    if (wrapped) {
      S.round++;
      if (S.maxRounds && S.round > S.maxRounds) { S.round = S.maxRounds; finish(S, 'time'); return false; }
      newRound(S);
      if (S.over) return false;
    }
    return true;
  }
  function nextTurn(S) {
    if (S.over) return;
    S.pending = null; S.q.length = 0;
    if (!advance(S)) return;
    startTurn(S);
  }
  function newRound(S) {
    S.mods = S.mods.filter((m) => m.until >= S.round);
    ev(S, { t: 'round', round: S.round });
    const has = (w) => S.worlds.indexOf(w) >= 0;
    if (has('rose')) {
      const R = S.ws.rose, was = R.midnight; R.midnight = S.round % 5 === 0;
      if (R.midnight && !was) { ev(S, { t: 'phase', w: 'rose', k: 'midnight' }); log(S, '午夜鐘聲響起：神秘事件與解謎獎勵加倍，劇院區過路費 ×1.5，神秘事件格會打開密道', 'card'); }
      if (!R.midnight && was) { ev(S, { t: 'phase', w: 'rose', k: 'dawn' }); log(S, '天亮了，午夜階段結束'); }
      if (R.midnight) {
        const full = active(S).find((q) => W('rose').districts.some((_, d) => owned(S, q.id, 'rose').filter((x) => tile('rose', x.i).d === d).length >= districtSize('rose', d)));
        if (full && hidden(S, full, 'roseFeast')) { bankPays(S, full.id, 10000, 'hidden'); active(S).forEach((q) => { if (q.id !== full.id) bankPays(S, q.id, 1000, 'hidden'); }); }
      }
      // 展出中的古董：門票收入（每件每輪 3% 價值）
      active(S).forEach((q) => { const n = r10(q.antiques.filter((a) => a.ex).reduce((s, a) => s + antValue(a) * 0.03, 0)); if (n > 0) bankPays(S, q.id, n, 'exhibit'); });
    }
    if (has('ocean')) {
      const O = S.ws.ocean; O.glow = false;
      O.tide = O.tideNext >= 0 ? O.tideNext : (O.tide + 1) % 4; O.tideNext = -1;
      const td = TIDES[O.tide];
      ev(S, { t: 'phase', w: 'ocean', k: 'tide', tide: O.tide, name: td.name });
      log(S, `潮汐轉為${td.name}${td.k === 'high' ? '：觀光收益 +25%，深海直達車開放' : td.k === 'low' ? '：海底列車停駛，稀有生物比較容易出現' : ''}`, 'card');
      if (O.eco >= 60 && td.k === 'high' && hidden(S, null, 'oceanGlow')) { O.glow = true; ev(S, { t: 'phase', w: 'ocean', k: 'glow' }); }
    }
    if (has('neon')) {
      const N = S.ws.neon; N.part = (S.round - 1) % 4;
      const part = W('neon').dayParts[N.part];
      ev(S, { t: 'phase', w: 'neon', k: 'part', part: N.part, name: part.name });
      log(S, `新霓市進入${part.name}：${part.text}`);
    }
    if (S.mode === 'linked') {                                       // 不在場的世界，地照樣在賺錢
      active(S).forEach((q) => {
        let n = 0; owned(S, q.id).forEach((x) => { if (x.w !== q.w) n += rentOf(S, x.w, x.i) * 0.2; });
        n = r10(n); if (n > 0) { bankPays(S, q.id, n, 'remote'); ev(S, { t: 'remote', pid: q.id, n }); }
      });
    }
  }
  function finish(S, reason, winner) {
    if (S.over) return;
    S.over = true; S.phase = 'over'; S.pending = null; S.q.length = 0; S.reason = reason || 'time';
    const live = active(S).sort((a, b) => (winner === a.id ? -1 : winner === b.id ? 1 : 0) || (metric(S, b.id) - metric(S, a.id)) || (worth(S, b.id) - worth(S, a.id)));
    live.forEach((q, k) => { q.rank = k + 1; });
    S.winner = live.length ? live[0].id : -1;
    ev(S, { t: 'over', winner: S.winner, reason: S.reason, goal: S.goal, ranks: S.players.map((q) => q.rank), worth: S.players.map((q) => worth(S, q.id)) });
    if (live[0]) log(S, `${live[0].name} 獲勝！`, 'good');
  }
  function checkGoals(S) {
    if (S.over) return;
    const g = goalOf(S); if (!g.instant) return;
    const hit = active(S).find((p) => goalReached(S, p.id));
    if (hit) { ev(S, { t: 'goal', pid: hit.id, goal: g.k, name: g.name }); log(S, `${hit.name} 達成「${g.name}」！`, 'good'); finish(S, 'goal', hit.id); }
  }

  // ── 交易 ─────────────────────────────────────────────────────────
  function cleanOffer(o) {
    o = o || {}; const side = (x) => ({ cash: Math.max(0, Math.round(+((x && x.cash) || 0))), lands: ((x && x.lands) || []).map((l) => ({ w: String(l.w), i: l.i | 0 })), antiques: ((x && x.antiques) || []).map((k) => k | 0) });
    return { give: side(o.give), get: side(o.get) };
  }
  function validTrade(S, from, to, offer) {
    if (from === to || !S.players[to] || S.players[to].out) return false;
    const o = cleanOffer(offer), P = S.players[from], Q = S.players[to];
    const okLands = (side, pid) => side.lands.every((l) => S.B[l.w] && S.B[l.w].own[l.i] === pid) && new Set(side.lands.map((l) => l.w + ':' + l.i)).size === side.lands.length;
    const okAnt = (side, p) => side.antiques.every((k) => k >= 0 && k < p.antiques.length) && new Set(side.antiques).size === side.antiques.length;
    if (o.give.cash > P.cash || o.get.cash > Q.cash) return false;
    if (!okLands(o.give, from) || !okLands(o.get, to) || !okAnt(o.give, P) || !okAnt(o.get, Q)) return false;
    const empty = (s) => !s.cash && !s.lands.length && !s.antiques.length;
    return !(empty(o.give) && empty(o.get));
  }
  function doTrade(S, from, to, o) {
    const P = S.players[from], Q = S.players[to];
    const move = (side, a, b) => {
      if (side.cash) xfer(S, a.id, b.id, side.cash, 'trade');
      side.lands.forEach((l) => { S.B[l.w].own[l.i] = b.id; });
      const got = side.antiques.slice().sort((x, y) => y - x).map((k) => a.antiques.splice(k, 1)[0]);
      got.forEach((x) => { x.ex = false; b.antiques.push(x); });
    };
    move(o.give, P, Q); move(o.get, Q, P);
    P.st.trades++; Q.st.trades++;
  }

  // ── 執行動作 ─────────────────────────────────────────────────────
  function apply(S, o, a) {
    const P = S.pending, p = S.players[actor(S)];
    if (P) {
      switch (P.k) {
        case 'buy':
          if (o.type === 'buy') { xfer(S, p.id, -1, P.price, 'buy'); S.B[P.w].own[P.i] = p.id; S.B[P.w].lv[P.i] = 0; p.st.bought++; ev(S, { t: 'buy', pid: p.id, w: P.w, i: P.i, price: P.price }); log(S, `${p.name} 買下${tile(P.w, P.i).name}（${$n(P.price)}）`, 'buy'); }
          else { ev(S, { t: 'pass', pid: p.id, k: 'buy', w: P.w, i: P.i }); log(S, `${p.name} 沒有買${tile(P.w, P.i).name}`); }
          S.pending = null; return;
        case 'up':
          S.pending = null;
          if (o.type === 'up') {
            xfer(S, p.id, -1, P.cost * o.n, 'build'); const from = S.B[P.w].lv[P.i]; S.B[P.w].lv[P.i] += o.n; p.st.built += o.n;
            ev(S, { t: 'build', pid: p.id, w: P.w, i: P.i, lv: S.B[P.w].lv[P.i], from, n: o.n });
            log(S, `${p.name} 把${tile(P.w, P.i).name}升級成${W(P.w).levels[S.B[P.w].lv[P.i]]}${o.n > 1 ? `（連升 ${o.n} 級）` : ''}`, 'buy');
            hiddenBuild(S, p, P.w, P.i);
          }
          return;
        case 'ride': {
          S.pending = null;
          if (o.type !== 'ride') return;
          const d = P.dests[o.k], steps = [];
          if (d.fee) steps.push({ k: 'pay', pid: p.id, to: -1, n: d.fee, why: 'ride' });
          if (d.warp || P.via === 'gate') steps.push({ k: 'warp', pid: p.id, to: d.to });
          else steps.push({ k: 'move', pid: p.id, steps: d.steps, kind: P.via === 'secret' ? 'secret' : 'ride', opt: { noRide: true, noSecret: true } });
          log(S, `${p.name} ${d.label}`);
          S.q.unshift.apply(S.q, steps); return;
        }
        case 'travel':
          S.pending = null;
          if (o.type !== 'travel') return;
          xfer(S, p.id, -1, P.fee, 'travel');
          { const from = p.w; p.w = o.w; p.pos = 0; ev(S, { t: 'travel', pid: p.id, from, to: o.w }); log(S, `${p.name} 從${W(from).name}出發，抵達${W(o.w).name}`, 'card'); }
          return;
        case 'shop':
          if (o.type === 'shop') { xfer(S, p.id, -1, ITEMS[o.item].price, 'shop'); p.items.push(o.item); P.bought = true; ev(S, { t: 'item', pid: p.id, item: o.item, act: 'buy' }); log(S, `${p.name} 買了道具：${ITEMS[o.item].name}`, 'buy'); }
          else if (o.type === 'gbuy') { xfer(S, p.id, -1, GOOD[o.g].price, 'goods'); p.goods.push({ id: o.g, w: p.w }); ev(S, { t: 'goods', pid: p.id, g: o.g, act: 'buy' }); log(S, `${p.name} 進了一批${GOOD[o.g].name}`, 'buy'); }
          else if (o.type === 'gsell') { const g = p.goods.splice(o.k, 1)[0], n = goodsSell(g, p.w); bankPays(S, p.id, n, 'goods'); ev(S, { t: 'goods', pid: p.id, g: g.id, act: 'sell', n }); log(S, `${p.name} 在${W(p.w).name}賣出${GOOD[g.id].name}，得 ${$n(n)}`, 'good'); }
          else S.pending = null;
          if (S.pending && !pendingOptions(S, P).some((x) => x.type !== 'pass')) S.pending = null;
          return;
        case 'antique': {
          S.pending = null;
          const an = p.antiques[P.idx], b = ANTIQUES[an.id];
          if (o.type === 'appraise') { xfer(S, p.id, -1, P.fee, 'appraise'); an.known = true; ev(S, { t: 'antique', pid: p.id, act: 'appraise', a: Object.assign({}, an) }); log(S, `鑑定結果：${b.name} 是${an.real ? '真品！' : '贗品……'}`, an.real ? 'good' : 'bad'); series(S, p); }
          else if (o.type === 'restore') { xfer(S, p.id, -1, P.fix, 'restore'); an.cond = Math.min(5, an.cond + 2); ev(S, { t: 'antique', pid: p.id, act: 'restore', a: Object.assign({}, an) }); log(S, `${p.name} 修復了${b.name}（${an.cond} 星品相）`, 'good'); }
          else if (o.type === 'sellAnt') { const n = r10(antValue(an) * 0.6); p.antiques.splice(P.idx, 1); bankPays(S, p.id, n, 'antique'); ev(S, { t: 'antique', pid: p.id, act: 'sold', a: Object.assign({}, an) }); log(S, `${p.name} 把${b.name}賣給古董商，得 ${$n(n)}`); }
          return;
        }
        case 'auction':
          S.pending = null;
          if (o.type === 'abuy') { S.q.unshift({ k: 'pay', pid: p.id, to: -1, n: P.price, why: 'auction' }, { k: 'antique', pid: p.id, rare: true }); }
          else if (o.type === 'asell') {
            const an = p.antiques[o.k]; an.known = true; const n = Math.round(antValue(an) * (an.real ? 1.3 : 1));
            p.antiques.splice(o.k, 1); bankPays(S, p.id, n, 'auction'); ev(S, { t: 'antique', pid: p.id, act: 'sold', a: Object.assign({}, an) });
            log(S, `${p.name} 拍賣${ANTIQUES[an.id].name}（${an.real ? '真品' : '贗品'}），成交 ${$n(n)}`, an.real ? 'good' : 'bad');
          }
          return;
        case 'puzzle': {
          S.pending = null;
          const ok = o.k === P.pz.a;
          ev(S, { t: 'puzzle', pid: p.id, ok, a: P.pz.a, k: o.k });
          if (ok) {
            bankPays(S, p.id, 3000 * P.mult, 'puzzle'); p.clues++; ev(S, { t: 'clue', pid: p.id, n: p.clues });
            log(S, `${p.name} 解開謎題！得到 ${$n(3000 * P.mult)} 和一條線索`, 'good');
            if (rnd(S) < 0.35) gainAntique(S, p, false);
          } else log(S, `${p.name} 沒有解開謎題（答案是 ${P.pz.opts[P.pz.a]}）`);
          return;
        }
        case 'eco':
          S.pending = null;
          if (o.type === 'fund') { S.q.unshift({ k: 'pay', pid: p.id, to: -1, n: P.cost, why: 'eco' }, { k: 'ecoFund', pid: p.id, n: P.cost, pts: P.pts }); log(S, `${p.name} 出資生態任務，生態指數 +${P.pts}`, 'good'); }
          return;
        case 'public':
          S.pending = null;
          if (o.type === 'pub') {
            xfer(S, p.id, -1, P.cost, 'public'); p.pub += P.cost; p.pubN++;
            const N = S.ws.neon; N.pubN++; N.city[o.c] = Math.min(5, (N.city[o.c] || 0) + 1);
            ev(S, { t: 'public', pid: p.id, c: o.c, v: N.city[o.c] });
            log(S, `${p.name} 出資公共建設（${CITY.find((c) => c.k === o.c).name}）`, 'good');
            if (N.pubN % 3 === 0 && N.prosperity < 5) {
              N.prosperity++; ev(S, { t: 'prosperity', lv: N.prosperity }); log(S, `新霓市繁榮度提升到 ${N.prosperity} 級，全城過路費 +${N.prosperity * 6}%`, 'good');
              if (N.prosperity === 5 && hidden(S, p, 'neonHeart')) active(S).forEach((q) => { if (q.pubN) bankPays(S, q.id, 3000 * q.pubN, 'hidden'); });
            }
          }
          return;
        case 'job':
          S.pending = null;
          p.job = P.opts[o.k]; p.jobLv = 1; p.shifts = 0;
          ev(S, { t: 'job', pid: p.id, job: p.job, lv: 1 }); log(S, `${p.name} 成為${JOBS[p.job].name}`, 'good');
          work(S, p); return;
        case 'raise':
          if (o.type === 'bankrupt') { S.pending = null; const st = S.q[0]; if (st && st.k === 'pay' && st.pid === p.id) S.q.shift(); bankrupt(S, p, P.to); return; }
          manageAct(S, p, o);
          if (p.cash >= P.amt) S.pending = null;
          return;
        case 'trade': {
          S.pending = null;
          const from = S.players[P.from];
          if (o.type === 'accept' && validTrade(S, P.from, p.id, P.offer)) { doTrade(S, P.from, p.id, P.offer); ev(S, { t: 'trade', from: P.from, to: p.id, offer: P.offer, ok: true }); log(S, `${from.name} 和 ${p.name} 完成交易`, 'buy'); }
          else { ev(S, { t: 'trade', from: P.from, to: p.id, offer: P.offer, ok: false }); log(S, `${p.name} 拒絕了 ${from.name} 的交易`); }
          return;
        }
      }
      return;
    }
    switch (o.type) {
      case 'roll': {
        const a1 = 1 + ri(S, 6), a2 = 1 + ri(S, 6), dbl = a1 === a2;
        S.last = [a1, a2]; if (dbl) S.dbl++;
        ev(S, { t: 'dice', pid: p.id, d: [a1, a2], dbl });
        S.phase = 'move';
        if (dbl && S.dbl >= 3) { log(S, `${p.name} 連續三次雙數，這次只走完就結束回合`); }
        S.q.push({ k: 'move', pid: p.id, steps: a1 + a2, kind: 'walk' }, { k: 'after', pid: p.id, dbl });
        return;
      }
      case 'end': nextTurn(S); return;
      case 'item': useItem(S, p, o.k, a && a.arg); return;
      case 'trade': {
        const offer = cleanOffer(a && a.offer); S.traded++;
        ev(S, { t: 'offer', from: p.id, to: o.to, offer });
        log(S, `${p.name} 向 ${S.players[o.to].name} 提出交易`);
        pend(S, { k: 'trade', pid: o.to, from: p.id, offer });
        return;
      }
      default: manageAct(S, p, o);
    }
  }
  function manageAct(S, p, o) {
    const B = o.w ? S.B[o.w] : null, t = o.w ? tile(o.w, o.i) : null;
    switch (o.type) {
      case 'sellLv': { const n = lvRefund(S, o.w, o.i); B.lv[o.i]--; bankPays(S, p.id, n, 'sellLv'); ev(S, { t: 'sell', pid: p.id, w: o.w, i: o.i, lv: B.lv[o.i] }); log(S, `${p.name} 拆掉${t.name}一級，拿回 ${$n(n)}`); break; }
      case 'mort': B.mort[o.i] = 1; bankPays(S, p.id, mortValue(o.w, o.i), 'mortgage'); ev(S, { t: 'mortgage', pid: p.id, w: o.w, i: o.i, on: true }); log(S, `${p.name} 抵押${t.name}，拿到 ${$n(mortValue(o.w, o.i))}`); break;
      case 'redeem': xfer(S, p.id, -1, redeemCost(o.w, o.i), 'redeem'); B.mort[o.i] = 0; ev(S, { t: 'mortgage', pid: p.id, w: o.w, i: o.i, on: false }); log(S, `${p.name} 贖回${t.name}`); break;
      case 'build': {
        const c = upCost(S, o.w, o.i), from = B.lv[o.i];
        xfer(S, p.id, -1, c, 'build'); B.lv[o.i]++; S.built = true; p.st.built++;
        ev(S, { t: 'build', pid: p.id, w: o.w, i: o.i, lv: B.lv[o.i], from, n: 1 });
        log(S, `${p.name} 在${t.name}加蓋成${W(o.w).levels[B.lv[o.i]]}`, 'buy');
        hiddenBuild(S, p, o.w, o.i); break;
      }
      case 'sellAntK': { const an = p.antiques[o.k], n = r10(antValue(an) * 0.6); p.antiques.splice(o.k, 1); bankPays(S, p.id, n, 'antique'); ev(S, { t: 'antique', pid: p.id, act: 'sold', a: Object.assign({}, an) }); log(S, `${p.name} 賣掉古董${ANTIQUES[an.id].name}`); break; }
      case 'dump': { const g = p.goods.splice(o.k, 1)[0], n = r10(GOOD[g.id].price * 0.5); bankPays(S, p.id, n, 'goods'); ev(S, { t: 'goods', pid: p.id, g: g.id, act: 'dump', n }); break; }
      case 'exhibit': { const an = p.antiques[o.k]; an.ex = true; ev(S, { t: 'antique', pid: p.id, act: 'exhibit', a: Object.assign({}, an) }); log(S, `${p.name} 把${ANTIQUES[an.id].name}送進美術館展出`, 'good'); break; }
    }
  }
  function goodsSell(g, here) { return g.w === here ? r10(GOOD[g.id].price * 0.8) : r10(GOOD[g.id].price * 1.8); }

  function act(S, a) {
    S._ev = [];
    const done = (ok, err) => { const out = { ok, err, ev: S._ev }; S._ev = []; return out; };
    if (!S || S.over) return done(false, 'over');
    const id = typeof a === 'string' ? a : a && a.id, opts = legal(S), o = opts.find((x) => x.id === id);
    if (!o) return done(false, 'illegal:' + id);
    if (o.args && !o.args.some((v) => v === (a && a.arg))) return done(false, 'bad-arg');
    if (o.type === 'trade' && !validTrade(S, S.turn, o.to, a && a.offer)) return done(false, 'bad-trade');
    apply(S, o, typeof a === 'string' ? {} : a);
    pump(S);
    checkGoals(S);
    return done(true);
  }
  function pump(S) {
    for (let guard = 0; !S.over && !S.pending && S.q.length; guard++) {
      if (guard > 600) throw new Error('tycoon-engine: 結算迴圈超過上限');
      const st = S.q.shift(), p = st.pid != null ? S.players[st.pid] : null;
      if (p && p.out && st.k !== 'after') continue;
      run(S, st);
    }
  }

  // ── 舊存檔（v2，改版前的 os/Tycoon.html）轉成新格式 ─────────────
  function migrate(G, opt) {
    if (!G || G.v !== 2 || !byKey[G.wk]) return null;
    opt = opt || {};
    const S = create({ world: G.wk, players: G.players.map((p) => ({ name: p.name, kind: p.kind, color: p.color, look: p.look, ai: p.persona ? { persona: p.persona, style: p.style } : null })), rounds: G.maxRounds || 0, seed: opt.seed, cards: 0 });
    S.players.forEach((p, k) => {
      const o = G.players[k];
      Object.assign(p, { cash: o.cash, pos: o.pos, skip: o.skip || 0, out: !!o.out, rank: o.rank || 0, items: (o.items || []).filter((id) => ITEMS[id]).slice(0, MAX_ITEMS),
        antiques: (o.antiques || []).map((a) => ({ id: a.id, cond: a.cond, real: !!a.real, known: !!a.known, ex: false })), codex: Object.assign({}, o.codex || {}),
        job: o.job == null ? -1 : o.job, jobLv: o.jobLv || 0, shifts: o.shifts || 0, eco: o.eco || 0, ecoTotal: o.ecoTotal || 0, pub: o.pub || 0, pubN: Math.round((o.pub || 0) / 4000),
        rare: !!o.rare, pass: o.pass || 0, sd: o.sd || 0, hd: o.hd || 0 });
    });
    S.B[G.wk].own = G.own.slice(); S.B[G.wk].lv = G.lv.slice();
    S.decks[G.wk] = { o: (G.deck || []).slice(), p: G.dp || 0 };
    if (!S.decks[G.wk].o.length) S.decks[G.wk].o = perm(S, DECKS[G.wk].length);
    Object.assign(S, { round: G.round || 1, turn: G.turn || 0, mods: (G.mods || []).map((m) => Object.assign({ w: G.wk }, m)), last: (G.last || [0, 0]).slice(), log: (G.log || []).slice(-60) });
    S.ws.rose.midnight = !!G.midnight; Object.assign(S.ws.ocean, { tide: G.tide || 0, tideNext: G.tideNext == null ? -1 : G.tideNext, glow: !!G.glow, eco: G.eco || 0 });
    Object.assign(S.ws.neon, { prosperity: G.prosperity || 0, pubN: G.pubN || 0, part: ((G.round || 1) - 1) % 4 });
    S.money0 = S.players.reduce((s, p) => s + p.cash, 0); S.bank = 0;            // 舊版沒有記銀行流向，從轉換這一刻開始守恆
    if (S.players[S.turn] && S.players[S.turn].out) { const k = S.players.findIndex((p) => !p.out); S.turn = k < 0 ? 0 : k; }
    S.migrated = 2;
    return S;
  }

  /** 測試用：錢是否守恆、狀態是否自洽 */
  function check(S) {
    const sum = S.players.reduce((s, p) => s + p.cash, 0) + S.bank, errs = [];
    if (sum !== S.money0) errs.push('money ' + sum + ' != ' + S.money0);
    S.worlds.forEach((w) => { const B = S.B[w]; B.own.forEach((o, i) => { if (o >= 0 && S.players[o].out) errs.push('out-owner ' + w + ':' + i); if (o < 0 && (B.lv[i] || B.mort[i])) errs.push('orphan ' + w + ':' + i); if (B.lv[i] < 0 || B.lv[i] > 5) errs.push('lv ' + w + ':' + i); if (B.mort[i] && B.lv[i]) errs.push('mort+lv ' + w + ':' + i); if (o >= 0 && tile(w, i).t !== 'land') errs.push('own-nonland ' + w + ':' + i); }); });
    S.players.forEach((p) => { if (!p.out && p.cash < 0) errs.push('neg ' + p.name + ' ' + p.cash); if (p.items.length > MAX_ITEMS) errs.push('items ' + p.name); });
    return errs;
  }

  return {
    version: '3.0.0', D, COLORS, MAX_ITEMS, MAX_GOODS,
    create, legal, actor, act, migrate, check,
    W, tile, owned, active, rentOf, upCost, mortValue, redeemCost, lvRefund, landValue, antValue, worth, metric, goalOf, goalReached,
    seriesDone, habitatsDone, sameDistrict, districtSize, transClosed, validTrade, cleanOffer, goodsSell, raiseable, $n
  };
});

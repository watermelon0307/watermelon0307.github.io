/* 餘溫・桌遊工坊 — 規則圖專案的通用 AI（os/bg-ai.js）
 * 一般 <script> 載入後是 window.BGProjectAI；Node 可以 require。不碰 DOM、不用 Math.random、Date.now。
 * 要先載入 bg-engine.js、bg-nodes.js、bg-rules.js；有 BGAI（bg-ai-core.js）時，載入就自動 BGAI.policy.register('source:project', BGProjectAI.policy)。
 *
 *   BGProjectAI.policy(obs, actions, ctx) → { legalActionId, ranked, weight, why }   BGAI 的策略介面（ctx＝{ seatId, gameId, profile, persona, rng, T }）
 *   BGProjectAI.analyze(project) → 從專案推導出的評分依據（主要貨幣、勝利條件、卡牌類型）
 *   BGProjectAI.choose(obs, actions, o) → 同上（o＝{ project, persona, profile, rng, T }；測試與批次用）
 *   BGProjectAI.batch(project, { games, seedBase, seats, personas, maxActions }) → 測試室報告（ARCH.md i 節 reports 的形狀）
 *   BGProjectAI.report(rep) → 給人看的繁體中文報告文字
 *
 * 公平：AI 只拿 port.observe()（自己那個席位的觀測）、合法行動清單、與公開的專案內容（規則本來就公開）。
 *   不模擬隱藏資訊：沒有讀牌庫順序、別人的手牌、主持端狀態。合法行動上的 hint 是規則引擎用「確定的部分」算出來的預覽（只有數字）。
 *   十種遊戲人格（BGAI.PERSONAS 的 lean）只改變：風險（要留多少現金）、偏好（收藏、競爭、故事）、看幾步（depth）、失誤率（err）。
 *   骰子、發牌、起始資源、看得到的資訊都和人格無關；AI 永遠只會從合法行動裡選。
 *
 * 評分（全部由專案推導）：
 *   總資產＝主要貨幣＋擁有的地塊價值（勝利條件 netWorth 用的同一個算法）。
 *   每個行動的分數＝預覽的總資產變化＋資產偏好（把現金換成會生租金的地）＋現金安全（低於風險水位扣分）＋卡牌類型的估值（依專案裡卡牌的 type、stats 與修正值）＋人格偏好。
 */
(function (root) {
  'use strict';

  function req(name, file) { return root[name] || (typeof require === 'function' ? (function () { try { return require(file); } catch (e) { return null; } })() : null); }
  var E = req('BGEngine', './bg-engine.js');
  var BR = req('BGRules', './bg-rules.js');
  var own = Object.prototype.hasOwnProperty;
  function has(o, k) { return !!o && typeof o === 'object' && own.call(o, k); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // ───────── 從專案推導評分依據 ─────────
  var cache = {}, byObj = typeof WeakMap === 'function' ? new WeakMap() : null;
  function analyze(project) {
    if (byObj && byObj.has(project)) return byObj.get(project);
    var key = E.hashOf(project);
    if (cache[key]) { if (byObj) byObj.set(project, cache[key]); return cache[key]; }
    var A = { key: key, project: project, primary: null, cards: {}, goalVar: null, rank: false, rentTiles: false, shopTiles: false };
    A.primary = project.manifest && project.manifest.currency || ((project.resources || [])[0] || {}).id || null;
    (project.cards || []).forEach(function (c) { A.cards[c.id] = c; });
    (project.rules || []).forEach(function (r) {
      (r.nodes || []).forEach(function (n) {
        var s = JSON.stringify(n.params || {});
        if (/^end\./.test(n.type) && /netWorth/.test(s)) A.rank = true;
        if (n.type === 'cmp' && /netWorth/.test(s)) { var m = /"var":\["game",null,"([a-z0-9_]+)"\]/.exec(s); if (m) A.goalVar = m[1]; }
      });
    });
    var tiles = ((project.boards || [])[0] || {}).tiles || [];
    A.rentTiles = tiles.some(function (t) { return t.props && t.props.rent; });
    A.shopTiles = tiles.some(function (t) { return t.type === 'SHOP'; });
    A.tileDef = {}; tiles.forEach(function (t) { A.tileDef[t.tileId] = t; });
    cache[key] = A;
    if (byObj) byObj.set(project, A);
    return A;
  }
  function projectFor(ctx) {
    if (ctx && ctx.project) return ctx.project;
    var BG = req('BG', './bg-registry.js'), g = BG && BG.games && BG.games.get(ctx && ctx.gameId);
    return g && g.extra && g.extra.project || null;
  }

  // ───────── 評分 ─────────
  function lean(o) { return (o.persona && o.persona.lean) || { risk: 0, depth: 0, err: 1, collect: 0, story: 0, coop: 0, compete: 0 }; }
  /** 這個席位眼中的局面摘要（只用 obs） */
  function situation(obs, A) {
    var me = obs.viewer, P = obs.public || {}, seats = P.seats || {}, tiles = P.tiles || {};
    var prim = A.primary, myCoin = has(seats, me) && seats[me].res ? (seats[me].res[prim] | 0) : 0;
    var maxRent = 0, rentSum = {}, shopInc = {}, ids = Object.keys(tiles);
    ids.forEach(function (id) {
      var t = tiles[id];
      if (t.owner) {
        rentSum[t.owner] = (rentSum[t.owner] || 0) + (t.rent | 0);
        if (t.owner !== me && t.rent > maxRent) maxRent = t.rent;
        if (A.tileDef[id] && A.tileDef[id].type === 'SHOP') shopInc[t.owner] = (shopInc[t.owner] || 0) + (t.income | 0);
      }
    });
    var worth = {}, lead = null, best = -1;
    Object.keys(seats).forEach(function (s) { if (seats[s].out) return; worth[s] = seats[s].worth | 0; if (worth[s] > best) { best = worth[s]; lead = s; } });
    var others = Object.keys(worth).filter(function (s) { return s !== me; });
    var avgOtherRent = others.length ? others.reduce(function (a, s) { return a + (rentSum[s] || 0); }, 0) / others.length : 0;
    var goal = A.goalVar && P.vars && has(P.vars, A.goalVar) ? P.vars[A.goalVar] | 0 : 0;
    var roundsLeft = Math.max(1, (P.maxRounds | 0) - (P.round | 0) + 1);
    return { me: me, coin: myCoin, maxRent: maxRent, myRent: rentSum[me] || 0, avgOtherRent: avgOtherRent, myShop: shopInc[me] || 0, worth: worth, lead: lead, goal: goal, roundsLeft: roundsLeft,
      pos: has(seats, me) ? seats[me].pos : null, tiles: tiles };
  }
  function cardOf(obs, A, k) {
    var z = obs.private && obs.private.zones || {}, found = null;
    Object.keys(z).forEach(function (zid) { (z[zid] || []).forEach(function (c) { if (c && c.k === k) found = A.cards[c.id] || null; }); });
    return found;
  }
  /** 一張牌值多少（依卡牌的 type 與 stats；對照專案裡的修正值是怎麼用的） */
  function cardValue(card, Sx, A, L) {
    var st = card.stats || {}, t = card.type, cost = 0;
    (card.cost || []).forEach(function (c) { if (c.res === A.primary) cost += c.amount | 0; });
    var v = 0;
    if (t === 'building') v = 60 + (st.level | 0) * 45;
    else if (t === 'upgrade') v = 50 + (st.levels | 0) * 45;
    else if (t === 'weather') {
      var txt = JSON.stringify(card.skill || {}) + (card.name && card.name['zh-Hant'] || '');
      var rentUp = /×1\.\d|租金 ×1|下雪/.test(txt), rentDown = /×0\./.test(txt), shop = /商店/.test(txt);
      if (shop) v = Sx.myShop * 2 + 10;
      else if (rentUp) v = (Sx.myRent - Sx.avgOtherRent) * 0.6 + 5;
      else if (rentDown) v = (Sx.avgOtherRent - Sx.myRent) * 0.5 + 5;
      else v = 10;
      v += L.story * 25;
    } else if (t === 'commerce') v = Sx.myShop * 2.5 + (st.need_shop ? 40 : 10);
    else if (t === 'teleport') v = 25 + L.risk * 15;
    else v = 15;
    v += L.collect * 20 - cost * 0.6;
    return v;
  }
  /** 一個合法行動的分數（越高越好） */
  function score(a, obs, A, Sx, L, o) {
    var h = a.hint || {}, prim = A.primary;
    var dCoin = prim && h[prim] ? h[prim] : 0, asset = h.asset | 0, s = 0;
    // 現金水位：至少付得起場上最貴的那筆租金（冒險型留得少、保守型留得多）；破產會失去全部，所以低於水位扣分很重
    var reserve = Math.max(120, Sx.maxRent * (1.4 - 0.6 * L.risk)) * (Sx.roundsLeft <= 2 ? 0.3 : 1);
    var after = Sx.coin + dCoin;
    s += (h.worth | 0);
    s += asset * (0.9 + 0.25 * L.depth / 2 - 0.15 * L.risk * 0 + (Sx.roundsLeft <= 3 ? -0.3 : 0));   // 地能生租金：值得拿現金去換（最後幾輪就不值了）
    if (after < reserve) s -= (reserve - after) * (1.6 - 0.5 * L.risk);
    if (h.cards) s += h.cards * 35;
    if (a.type === 'PLAY_CARD' && a.target) {
      var c = cardOf(obs, A, a.target.id);
      if (c) s += cardValue(c, Sx, A, L);
    }
    if (a.target && a.target.kind === 'tile' && Sx.tiles[a.target.id]) {
      var t = Sx.tiles[a.target.id], def = A.tileDef[a.target.id] || {};
      if (h.moves) {   // 要去的地方：別人的地會被收租、空地可以買、自己的地可以擴建
        if (t.owner && t.owner !== Sx.me) s -= t.rent * (1.2 - 0.5 * L.risk);
        else if (!t.owner && def.type === 'LAND') s += 40 + (t.price | 0) * 0.1;
        else if (t.owner === Sx.me) s += 25;
        else if (def.type === 'START') s += 30;
      } else if (t.owner === Sx.me) s += (t.rent | 0) * 0.3 + (t.price | 0) * 0.05;
    }
    if (a.type === 'END_TURN') s += 0;
    if (a.type === 'ROLL_DICE') s += 5;
    if (L.compete > 0 && Sx.lead && Sx.lead !== Sx.me && a.type === 'PLAY_CARD') s += 8 * L.compete;
    if (h.open && !asset && !dCoin) s += 2;
    return s;
  }
  /** 選一步（純函式：同樣的觀測＋同樣的亂數狀態＝同樣的選擇） */
  function choose(obs, actions, o) {
    o = o || {};
    if (!actions || !actions.length) return null;
    var project = o.project, A = project ? analyze(project) : null;
    if (!A) return { legalActionId: actions[0].legalActionId, why: 'NO_PROJECT' };
    var L = lean(o), Sx = situation(obs, A);
    var vals = actions.map(function (a) { return score(a, obs, A, Sx, L, o); });
    var order = actions.map(function (a, i) { return i; }).sort(function (i, j) { return vals[j] - vals[i] || i - j; });
    var pick;
    if (o.T && o.profile) {
      // TabletopAI 依角色的難度與能力加上雜訊；人格的失誤率再放大或縮小一點
      var idx = o.T.choose(o.profile, actions.map(function (a, i) { return i; }), function (i) { return vals[i]; }, { r: o.rng, sharp: clamp(1 / (L.err || 1), 0.5, 2) });
      pick = actions[idx];
    } else {
      var r = typeof o.rng === 'function' ? o.rng : null, err = clamp(0.04 * (L.err || 1), 0, 0.5);
      pick = r && actions.length > 1 && r() < err ? actions[order[1]] : actions[order[0]];
    }
    var spread = Math.abs(vals[order[0]] - (vals[order[1]] === undefined ? vals[order[0]] : vals[order[1]]));
    return { legalActionId: pick.legalActionId, ranked: order.slice(0, 4).map(function (i) { return actions[i].legalActionId; }), weight: clamp(1 - spread / 200, 0.1, 1), why: 'score' };
  }
  /** BGAI 的策略介面 */
  function policy(obs, actions, ctx) {
    var project = projectFor(ctx);
    return choose(obs, actions, { project: project, persona: ctx && ctx.persona, profile: ctx && ctx.profile, rng: ctx && ctx.rng, T: ctx && ctx.T });
  }

  // ───────── 批次自動對局 → 測試室報告 ─────────
  function batch(project, o) {
    o = o || {};
    var games = clamp(o.games | 0 || 20, 1, 2000), seedBase = o.seedBase == null ? 1 : o.seedBase;
    var ad = BR.adapter(project), P = ad.project, M = ad.manifest;
    var personas = o.personas || [null];
    var stats = { games: 0, finished: 0, avgRounds: 0, avgActions: 0, maxRounds: 0, minRounds: 1e9, winRateBySeat: {}, winsBySeat: {}, draws: 0, reasons: {}, ruleFires: {}, neverFired: [], budgetPeak: 0, rejected: 0 };
    var failures = [], seeds = [], rounds = 0, acts = 0;
    for (var g = 0; g < games; g++) {
      var seed = seedBase + g, nSeats = o.seats ? (Array.isArray(o.seats) ? o.seats[g % o.seats.length] : o.seats) : M.minSeats + (g % (M.maxSeats - M.minSeats + 1));
      seeds.push(seed);
      var m;
      try { m = E.create(ad, { seed: seed, seats: E.seats(nSeats) }); } catch (e0) { failures.push({ seed: seed, at: 0, path: '', limit: '', message: String(e0.message) }); continue; }
      var n = 0, cap = o.maxActions || M.maxActions, ok = true, cur = m.host.observe().current[0], seatIdx = {};
      m.seats().forEach(function (s0, i0) { seatIdx[s0.seatId] = i0; });
      while (!m.isOver() && n < cap) {
        var port = m.port(cur), L = port.legal();
        if (!L.actions.length) { failures.push({ seed: seed, at: n, path: '', limit: '', message: '輪到的席位沒有合法行動' }); ok = false; break; }
        var obs = port.observe(), per = personas[seatIdx[cur] % personas.length];
        var pick = choose(obs, L.actions, { project: P, persona: per, rng: m.rng.bot(cur) });
        var la = L.actions.filter(function (a) { return a.legalActionId === pick.legalActionId; })[0];
        var payload = la.input ? (la.input.kind === 'int' ? { value: la.input.default } : { picked: (la.input.default || la.input.from.slice(0, la.input.min || 1)).slice() }) : undefined;
        var r = port.act(la.legalActionId, payload ? { payload: payload } : undefined);
        if (!r.accepted) {
          stats.rejected++;
          var d = String(r.detail || ''), at = d.indexOf('@');
          failures.push({ seed: seed, at: m.host.log().entries.length, path: at >= 0 ? d.slice(at + 1) : '', limit: at >= 0 ? d.slice(0, at) : r.code, message: r.code + (r.detail ? '（' + r.detail + '）' : '') });
          ok = false; break;
        }
        stats.budgetPeak = Math.max(stats.budgetPeak, r.events.length);
        n++;
        // 下一個輪到誰：看這次結果裡最後一個 TURN_STARTED（省一次完整觀測）
        for (var q = r.events.length - 1; q >= 0; q--) if (r.events[q].type === 'TURN_STARTED') { cur = r.events[q].payload.seats[0]; break; }
      }
      var god = m.host.observe(), res = m.result();
      stats.games++;
      if (!m.isOver()) { if (ok) failures.push({ seed: seed, at: n, path: '', limit: 'MAX_ACTIONS', message: '走了 ' + n + ' 步還沒結束' }); continue; }
      stats.finished++;
      var rd = god.public.round | 0;
      rounds += rd; acts += n;
      stats.maxRounds = Math.max(stats.maxRounds, rd); stats.minRounds = Math.min(stats.minRounds, rd);
      stats.reasons[res.reason] = (stats.reasons[res.reason] || 0) + 1;
      if (!res.winners.length) stats.draws++;
      var seatsN = god.seats.length;
      res.winners.forEach(function (w) { var idx = god.seats.findIndex(function (s) { return s.seatId === w; }) + 1, k = 'p' + idx + '/' + seatsN; stats.winsBySeat[k] = (stats.winsBySeat[k] || 0) + 1 / res.winners.length; });
      var fires = god.private && god.private.stats ? god.private.stats.fires : {};
      Object.keys(fires).forEach(function (k) { stats.ruleFires[k] = (stats.ruleFires[k] || 0) + fires[k]; });
      stats._bySeatCount = stats._bySeatCount || {}; stats._bySeatCount[seatsN] = (stats._bySeatCount[seatsN] || 0) + 1;
    }
    stats.avgRounds = stats.finished ? Math.round(rounds / stats.finished * 10) / 10 : 0;
    stats.avgActions = stats.finished ? Math.round(acts / stats.finished * 10) / 10 : 0;
    if (stats.minRounds === 1e9) stats.minRounds = 0;
    Object.keys(stats.winsBySeat).forEach(function (k) { var tot = stats._bySeatCount[+k.split('/')[1]] || 1; stats.winRateBySeat[k] = Math.round(stats.winsBySeat[k] / tot * 1000) / 10; });
    delete stats._bySeatCount;
    stats.neverFired = (P.rules || []).filter(function (r) { return r.enabled !== false && !stats.ruleFires[r.id]; }).map(function (r) { return r.id; });
    var top = Object.keys(stats.ruleFires).sort(function (a, b) { return stats.ruleFires[b] - stats.ruleFires[a] || (a < b ? -1 : 1); });
    stats.topRules = top.slice(0, 8).map(function (id) { return { id: id, name: ((P.rules || []).filter(function (r) { return r.id === id; })[0] || {}).name || id, fires: stats.ruleFires[id] }; });
    return { projectId: o.projectId || null, versionId: o.versionId || null, seed: seedBase, seeds: seeds, rulesHash: M.rulesVersion, games: stats.games, stats: stats, failures: failures.slice(0, 50) };
  }
  /** 報告 → 給人看的文字（測試室與測試輸出用） */
  function report(rep) {
    var s = rep.stats, lines = [];
    lines.push('規則版本：' + rep.rulesHash + '　種子：' + rep.seeds[0] + '…' + rep.seeds[rep.seeds.length - 1] + '（' + rep.games + ' 局）');
    lines.push('完成：' + s.finished + ' 局　平均 ' + s.avgRounds + ' 輪（' + s.minRounds + '–' + s.maxRounds + '）、' + s.avgActions + ' 個行動　平局 ' + s.draws + ' 局　被拒絕的行動 ' + s.rejected);
    lines.push('結束原因：' + Object.keys(s.reasons).map(function (k) { return k + ' ' + s.reasons[k]; }).join('、'));
    lines.push('各席勝率：' + Object.keys(s.winRateBySeat).sort().map(function (k) { return '第' + k.split('/')[0].slice(1) + '位（' + k.split('/')[1] + '人局）' + s.winRateBySeat[k] + '%'; }).join('、'));
    lines.push('最常觸發的規則：' + s.topRules.map(function (r) { return r.name + ' ' + r.fires; }).join('、'));
    lines.push('從沒觸發的規則：' + (s.neverFired.length ? s.neverFired.join('、') : '沒有'));
    lines.push('單一行動最多事件數：' + s.budgetPeak);
    if (rep.failures.length) lines.push('錯誤重現：' + rep.failures.slice(0, 5).map(function (f) { return '種子 ' + f.seed + ' 第 ' + f.at + ' 筆 ' + f.limit + (f.path ? ' @' + f.path : '') + '：' + f.message; }).join('；'));
    return lines.join('\n');
  }

  var API = { version: '1.0.0', policy: policy, choose: choose, analyze: analyze, batch: batch, report: report, _score: score, _situation: situation };
  var BGAI = req('BGAI', './bg-ai-core.js');
  if (BGAI && BGAI.policy && typeof BGAI.policy.register === 'function') { try { BGAI.policy.register('source:project', policy); } catch (e) { /* 略過 */ } }
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.BGProjectAI = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

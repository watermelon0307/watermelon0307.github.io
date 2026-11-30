/* 餘溫・狼人殺 WEREWOLF V1.0 — 規則引擎（純邏輯，不碰 DOM；瀏覽器掛 window.WWEngine，Node 用 module.exports）
 *
 * 設計：
 *  - 整局流程寫成一個 generator（夜晚 → 警長競選 → 天亮 → 發言 → 投票 → 放逐 → 勝負判定），
 *    每次需要玩家決定時 yield 一個「請求」（request），由外面的驅動器（介面或測試）收集回覆後 submit。
 *  - 所有回覆都經過引擎驗證：不是這個請求的行動者、目標不合法、多用技能、改票……一律拒絕，改用合法的預設行動，並記一筆 rejected（上帝可見）。
 *  - 事件（events）帶可見性：public（所有人）、wolves（狼人陣營）、p:<玩家 id>（只有那位玩家）、god（只有上帝視角與復盤）。
 *  - viewFor(玩家) 只組出那位玩家看得到的東西：自己的身份與私密資訊、狼隊友（狼人才有）、公開事件。AI 只拿得到這個 view。
 *  - 同一個 seed＋同一串回覆會得到完全相同的對局（可以存檔續玩、可以重播）。
 *
 * 預設規則（可在建立房間時調整；身份圖鑑「規則說明」也有列出）：
 *  - 女巫：解藥、毒藥各一瓶；同一晚不能兩瓶都用；只有第一晚可以自救（witchSelfSave: 'first' | 'never' | 'always'）；
 *          解藥用掉之後就看不到當晚的刀口。
 *  - 守衛：每晚守一人，可以自守，不能連續兩晚守同一人；可以空守。守衛擋不了毒藥。
 *  - 同守同救：同一晚被守又被救的人仍然出局（guardWitchClash: 'die' | 'live'）。
 *  - 獵人、狼王：出局時可以開槍帶走一人；被女巫毒死不能開槍。
 *  - 白痴：被放逐時翻牌留在場上，之後不能投票（仍可發言）；若是警長，翻牌時警徽流失。再被放逐就出局。
 *  - 警長：第一天天亮、公布死訊之前競選（昨晚的死者也能上警）；放逐票 1.5 票；決定發言方向並最後發言（歸票）；
 *          出局時可以移交警徽或撕掉。平票 PK 一次，再平票警徽流失。退水的人不能投票。
 *  - 遺言：第一晚死亡的人與白天出局（放逐、被帶走）的人有遺言；之後夜晚死亡沒有遺言。
 *  - 投票：放逐票平票 → PK 發言後由其他人重投（PK 台上的人不投票）；再平票就沒有人出局（平安日）。
 *  - 勝負：屠邊（預設）＝平民全滅或神職全滅狼人獲勝；屠城＝好人全滅狼人獲勝；狼人全滅好人獲勝；
 *          同一刻雙方同時達成 → 平局；第 20 輪結束仍未分出勝負 → 平局。
 */
(function (root) {
  'use strict';

  // ---------- 亂數（可重現） ----------
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    s = String(s);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function shuffle(arr, rnd) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function pick(arr, rnd) { return arr.length ? arr[Math.floor(rnd() * arr.length)] : null; }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }

  // ---------- 身份 ----------
  var ROLES = {
    seer: { id: 'seer', zh: '預言家', en: 'THE SEER', num: 'I', faction: 'good', kind: 'god', night: true,
      skill: '每晚查驗一名玩家的陣營，得知對方是好人還是狼人。', limit: '每晚一次',
      tip: '查到狼人時，通常要在白天公開身份並報出查驗結果（查殺）；查到好人稱為「金水」。',
      lore: '燭火映出的不是臉，而是影子真正的形狀。' },
    witch: { id: 'witch', zh: '女巫', en: 'THE WITCH', num: 'II', faction: 'good', kind: 'god', night: true,
      skill: '一瓶解藥救活當晚被狼人襲擊的人；一瓶毒藥毒死一名玩家。', limit: '兩瓶藥各一次；同一晚只能用一瓶；只有第一晚可以自救',
      tip: '解藥用掉之後就看不到刀口。毒藥要留給把握很高的狼人。',
      lore: '銀色的瓶子救人，黑色的瓶子不問理由。' },
    hunter: { id: 'hunter', zh: '獵人', en: 'THE HUNTER', num: 'III', faction: 'good', kind: 'god', night: false,
      skill: '出局時可以開槍帶走一名玩家。', limit: '被女巫毒死時不能開槍',
      tip: '被懷疑時可以亮出獵人身份自保；開槍前先想清楚誰最像狼。',
      lore: '最後一發子彈，留給最後的真相。' },
    guard: { id: 'guard', zh: '守衛', en: 'THE GUARD', num: 'IV', faction: 'good', kind: 'god', night: true,
      skill: '每晚守護一名玩家，使其免於狼人的襲擊。', limit: '可以自守；不能連續兩晚守同一人；擋不了毒藥；同守同救仍會出局',
      tip: '第一晚常空守，避免和女巫的解藥撞在同一人身上。',
      lore: '長夜裡唯一不睡的人。' },
    idiot: { id: 'idiot', zh: '白痴', en: 'THE IDIOT', num: 'V', faction: 'good', kind: 'god', night: false,
      skill: '被投票放逐時翻牌，留在場上繼續發言。', limit: '翻牌後失去投票權；被狼人襲擊或毒死仍會出局',
      tip: '被大家誤投也不怕，翻牌後用發言繼續幫好人。',
      lore: '他們笑他天真，他把天真當作盔甲。' },
    villager: { id: 'villager', zh: '平民', en: 'THE VILLAGER', num: 'VI', faction: 'good', kind: 'villager', night: false,
      skill: '發言、分析、投票。', limit: '沒有夜間技能',
      tip: '平民的力量在於推理和投票。認真聽每一段發言，找出前後矛盾的人。',
      lore: '沒有魔法的人，手裡只有一張選票，和一顆清醒的心。' },
    wolf: { id: 'wolf', zh: '狼人', en: 'THE WEREWOLF', num: 'VII', faction: 'wolf', kind: 'wolf', night: true,
      skill: '每晚與狼隊友在私密頻道討論，共同選擇襲擊一名玩家。', limit: '每晚一次集體投票',
      tip: '白天要隱藏身份，可以悍跳預言家、帶節奏，把票引到好人身上。',
      lore: '月亮升起時，宴會才真正開始。' },
    wolfking: { id: 'wolfking', zh: '狼王', en: 'THE WOLF KING', num: 'VIII', faction: 'wolf', kind: 'wolf', night: true,
      skill: '與狼人一同行動；出局時可以開槍帶走一名玩家。', limit: '被女巫毒死時不能開槍；每局一次',
      tip: '被放逐時帶走最像神職的人，常能扭轉局勢。',
      lore: '戴著冠冕的獸，倒下時也要拖走一位神明。' }
  };
  var ROLE_ORDER = ['seer', 'witch', 'hunter', 'guard', 'idiot', 'villager', 'wolf', 'wolfking'];
  var FACTIONS = { good: { zh: '好人陣營', en: 'VILLAGE' }, wolf: { zh: '狼人陣營', en: 'WEREWOLVES' }, third: { zh: '第三方', en: 'THIRD PARTY' } };

  // ---------- 板子（企劃 2.1） ----------
  var BOARDS = [
    { id: 'b6', n: 6, zh: '初夜村莊', en: 'FIRST NIGHT VILLAGE', note: '入門小局，兩狼對抗預言家與女巫。', roles: { wolf: 2, seer: 1, witch: 1, villager: 2 } },
    { id: 'b9', n: 9, zh: '經典推理', en: 'CLASSIC DEDUCTION', note: '預女獵三神，節奏適中的標準局。', roles: { wolf: 3, seer: 1, witch: 1, hunter: 1, villager: 3 } },
    { id: 'b12', n: 12, zh: '預女獵白', en: 'SEER · WITCH · HUNTER · IDIOT', note: '十二人標準局，白痴能在放逐時翻牌留場。', roles: { wolf: 4, seer: 1, witch: 1, hunter: 1, idiot: 1, villager: 4 } },
    { id: 'b12g', n: 12, zh: '狼王守衛', en: 'WOLF KING & GUARD', note: '狼王出局能開槍，守衛每晚守護一人。', roles: { wolf: 3, wolfking: 1, seer: 1, witch: 1, hunter: 1, guard: 1, villager: 4 } }
  ];
  function board(id) { for (var i = 0; i < BOARDS.length; i++) if (BOARDS[i].id === id) return BOARDS[i]; return null; }
  function boardRoles(b) {
    var out = [];
    ROLE_ORDER.forEach(function (r) { for (var i = 0; i < (b.roles[r] || 0); i++) out.push(r); });
    return out;
  }

  var DEFAULT_RULES = {
    sheriff: true,             // 警長競選
    lastWords: true,           // 遺言
    revealOnDeath: false,      // 淘汰後公開身份
    allowAbstain: true,        // 允許棄票
    witchSelfSave: 'first',    // 'first' 只有第一晚可以自救 | 'never' | 'always'
    guardWitchClash: 'die',    // 同守同救：'die' 仍出局 | 'live' 存活
    winMode: 'side',           // 'side' 屠邊 | 'all' 屠城
    sheriffWeight: 1.5,
    maxRounds: 20
  };

  // ---------- 建立對局 ----------
  function create(cfg) {
    cfg = cfg || {};
    var b = board(cfg.boardId || 'b9');
    if (!b) throw new Error('unknown board ' + cfg.boardId);
    var seed = (cfg.seed >>> 0) || (hashStr(String(Date.now()) + Math.random()) >>> 0);
    var rnd = mulberry32(seed);
    var rules = Object.assign({}, DEFAULT_RULES, cfg.rules || {});
    var roles = cfg.roles && cfg.roles.length === b.n ? cfg.roles.slice() : shuffle(boardRoles(b), rnd);
    var src = cfg.players || [];
    var players = [];
    for (var i = 0; i < b.n; i++) {
      var p = src[i] || {};
      var r = roles[i];
      players.push({
        id: 'p' + (i + 1), seat: i + 1, name: String(p.name || ((i + 1) + ' 號')).slice(0, 16), avatar: p.avatar || '',
        charId: p.charId || null, guest: !!p.guest, human: !!p.human,
        role: r, faction: ROLES[r].faction,
        alive: true, canVote: true, sheriff: false, revealed: false, idiotFlipped: false, shot: false,
        deathDay: null, deathPhase: null, deathCause: null
      });
    }
    var g = {
      id: cfg.id || ('ww_' + seed.toString(36)), seed: seed, boardId: b.id, board: b, rules: rules,
      players: players, day: 0, phase: 'setup', events: [], seq: 0, reqSeq: 0,
      witch: { antidote: true, poison: true }, guardLast: null, night: null, pendingDeaths: [],
      sheriff: null, badgeGone: false, over: false, winner: null, endReason: null,
      startedAt: cfg.startedAt || Date.now(), log: [], rejected: 0, rnd: rnd, it: null, pending: null
    };
    return new Game(g);
  }

  function Game(g) { this.g = g; }
  var GP = Game.prototype;

  function P(g, id) { for (var i = 0; i < g.players.length; i++) if (g.players[i].id === id) return g.players[i]; return null; }
  function alive(g) { return g.players.filter(function (p) { return p.alive; }); }
  function aliveIds(g) { return alive(g).map(function (p) { return p.id; }); }
  function aliveRole(g, role) { var a = alive(g).filter(function (p) { return p.role === role; }); return a[0] || null; }
  function onBoard(g, role) { return (g.board.roles[role] || 0) > 0; }

  function ev(g, type, vis, data) {
    var e = Object.assign({ seq: ++g.seq, day: g.day, phase: g.phase, type: type, vis: vis }, data || {});
    g.events.push(e);
    return e;
  }
  function request(g, type, actors, extra) {
    var r = Object.assign({ seq: ++g.reqSeq, type: type, actors: actors.slice(), day: g.day, phase: g.phase }, extra || {});
    return r;
  }

  // ---------- 勝負 ----------
  function winCheck(g) {
    var a = alive(g);
    var wolves = a.filter(function (p) { return p.faction === 'wolf'; }).length;
    var gods = a.filter(function (p) { return ROLES[p.role].kind === 'god'; }).length;
    var vill = a.filter(function (p) { return p.role === 'villager'; }).length;
    var goodWin = wolves === 0;
    var wolfWin = g.rules.winMode === 'all' ? (gods + vill === 0) : (gods === 0 || vill === 0);
    if (goodWin && wolfWin) return 'draw';
    if (goodWin) return 'good';
    if (wolfWin) return 'wolf';
    return null;
  }
  function endGame(g, winner, reason) {
    g.over = true; g.winner = winner; g.endReason = reason; g.phase = 'over';
    ev(g, 'game_over', 'public', { winner: winner, reason: reason, roles: g.players.map(function (p) { return { id: p.id, role: p.role }; }) });
  }
  function checkEnd(g) {
    if (g.over) return true;
    var w = winCheck(g);
    if (w) { endGame(g, w, w === 'draw' ? 'simultaneous' : w === 'good' ? 'wolves_out' : (g.rules.winMode === 'all' ? 'good_out' : 'side_out')); return true; }
    return false;
  }

  function kill(g, p, cause) {
    if (!p || !p.alive) return false;
    p.alive = false; p.deathDay = g.day; p.deathPhase = g.phase; p.deathCause = cause;
    return true;
  }
  function revealIfRule(g, p) {
    if (g.rules.revealOnDeath && !p.revealed) { p.revealed = true; ev(g, 'reveal', 'public', { actor: p.id, role: p.role }); }
  }

  // ---------- 投票計算 ----------
  function tally(g, votes, weighted) {
    var t = {}, keys = [];
    Object.keys(votes).forEach(function (voter) {
      var tg = votes[voter];
      if (!tg) return;
      var w = 1;
      if (weighted) { var vp = P(g, voter); if (vp && vp.sheriff) w = g.rules.sheriffWeight; }
      if (!(tg in t)) { t[tg] = 0; keys.push(tg); }
      t[tg] += w;
    });
    var max = 0; keys.forEach(function (k) { if (t[k] > max) max = t[k]; });
    var top = keys.filter(function (k) { return t[k] === max && max > 0; });
    top.sort(function (a, b) { return P(g, a).seat - P(g, b).seat; });
    return { counts: t, top: top, max: max };
  }

  // ---------- 流程 ----------
  function* flow(g) {
    g.phase = 'setup';
    ev(g, 'game_start', 'public', { board: g.boardId, n: g.players.length, rules: publicRules(g.rules) });
    g.players.forEach(function (p) { ev(g, 'assign', 'p:' + p.id, { actor: p.id, role: p.role }); });
    var wolves = g.players.filter(function (p) { return p.faction === 'wolf'; });
    ev(g, 'wolf_team', 'wolves', { ids: wolves.map(function (p) { return p.id; }), roles: wolves.map(function (p) { return p.role; }) });
    while (true) {
      g.day += 1;
      yield* nightPhase(g);
      if (g.day === 1 && g.rules.sheriff) yield* sheriffElection(g);
      yield* dawnPhase(g);
      if (g.over) return;
      yield* dayPhase(g);
      if (g.over) return;
      if (g.day >= g.rules.maxRounds) { endGame(g, 'draw', 'max_rounds'); return; }
    }
  }

  function* nightPhase(g) {
    g.phase = 'night';
    var N = g.night = { guard: null, kill: null, wolfVotes: null, save: null, poison: null, check: null };
    ev(g, 'night', 'public', {});
    // 1. 守衛
    if (onBoard(g, 'guard')) {
      ev(g, 'wake', 'public', { role: 'guard' });
      var gd = aliveRole(g, 'guard');
      if (gd) {
        var opts = aliveIds(g).filter(function (id) { return id !== g.guardLast; });
        var r = yield request(g, 'guard', [gd.id], { options: opts, last: g.guardLast, allowNone: true });
        N.guard = r[gd.id] || null;
        ev(g, 'guard_act', 'p:' + gd.id, { actor: gd.id, target: N.guard });
      }
    }
    // 2. 狼人
    ev(g, 'wake', 'public', { role: 'wolf' });
    var ws = alive(g).filter(function (p) { return p.faction === 'wolf'; });
    if (ws.length) {
      var wr = yield request(g, 'wolf', ws.map(function (p) { return p.id; }), { options: aliveIds(g) });
      var t = tally(g, wr, false), target = null;
      if (t.top.length === 1) target = t.top[0];
      else if (t.top.length > 1) {
        // 平票：座號最小的狼人的選擇優先，否則隨機
        var lead = ws[0] && wr[ws[0].id];
        target = t.top.indexOf(lead) >= 0 ? lead : pick(t.top, g.rnd);
      }
      if (!target) target = pick(alive(g).filter(function (p) { return p.faction !== 'wolf'; }).map(function (p) { return p.id; }), g.rnd);
      N.kill = target; N.wolfVotes = wr;
      ev(g, 'wolf_kill', 'wolves', { target: target, votes: wr });
    }
    // 3. 女巫
    if (onBoard(g, 'witch')) {
      ev(g, 'wake', 'public', { role: 'witch' });
      var wi = aliveRole(g, 'witch');
      if (wi) {
        var victim = g.witch.antidote ? N.kill : null;
        if (victim) ev(g, 'witch_info', 'p:' + wi.id, { actor: wi.id, target: victim });
        var self = victim === wi.id;
        var canSave = !!victim && g.witch.antidote && (!self || g.rules.witchSelfSave === 'always' || (g.rules.witchSelfSave === 'first' && g.day === 1));
        var popts = aliveIds(g).filter(function (id) { return id !== wi.id; });
        var xr = yield request(g, 'witch', [wi.id], { victim: victim, canSave: canSave, canPoison: g.witch.poison, options: popts });
        var a = xr[wi.id] || {};
        if (a.save) { N.save = victim; g.witch.antidote = false; }
        if (a.poison) { N.poison = a.poison; g.witch.poison = false; }
        ev(g, 'witch_act', 'p:' + wi.id, { actor: wi.id, save: N.save, poison: N.poison });
      }
    }
    // 4. 預言家
    if (onBoard(g, 'seer')) {
      ev(g, 'wake', 'public', { role: 'seer' });
      var se = aliveRole(g, 'seer');
      if (se) {
        var sopts = aliveIds(g).filter(function (id) { return id !== se.id; });
        var sr = yield request(g, 'seer', [se.id], { options: sopts });
        var tg = sr[se.id];
        if (tg) { N.check = tg; ev(g, 'seer_result', 'p:' + se.id, { actor: se.id, target: tg, wolf: P(g, tg).faction === 'wolf' }); }
      }
    }
    // 5. 夜間結算
    var deaths = [];
    if (N.kill) {
      var guarded = N.guard === N.kill, saved = N.save === N.kill, dies = true;
      if (guarded && saved) dies = g.rules.guardWitchClash === 'die';
      else if (guarded || saved) dies = false;
      if (dies) deaths.push({ id: N.kill, cause: guarded && saved ? 'clash' : 'wolf' });
    }
    if (N.poison) {
      var ex = deaths.filter(function (d) { return d.id === N.poison; })[0];
      if (ex) ex.cause = 'poison'; else deaths.push({ id: N.poison, cause: 'poison' });
    }
    g.pendingDeaths = deaths;
    g.guardLast = N.guard;
    ev(g, 'night_result', 'god', { guard: N.guard, kill: N.kill, save: N.save, poison: N.poison, check: N.check, deaths: clone(deaths) });
  }

  function* sheriffElection(g) {
    g.phase = 'sheriff';
    ev(g, 'sheriff_start', 'public', {});
    var all = aliveIds(g);
    var rr = yield request(g, 'sheriff_run', all, {});
    var cands = all.filter(function (id) { return rr[id]; });
    ev(g, 'sheriff_run', 'public', { ids: cands });
    if (!cands.length) { g.badgeGone = true; ev(g, 'sheriff_none', 'public', { reason: 'no_candidates' }); return; }
    // 從隨機一位候選人開始，依座號順序發言
    var start = Math.floor(g.rnd() * cands.length);
    var order = cands.slice(start).concat(cands.slice(0, start));
    ev(g, 'sheriff_order', 'public', { ids: order });
    for (var i = 0; i < order.length; i++) yield request(g, 'speech', [order[i]], { ctx: 'sheriff' });
    var wr = yield request(g, 'sheriff_withdraw', cands, {});
    var withdrawn = cands.filter(function (id) { return wr[id]; });
    var remain = cands.filter(function (id) { return !wr[id]; });
    if (withdrawn.length) ev(g, 'sheriff_withdraw', 'public', { ids: withdrawn });
    if (!remain.length) { g.badgeGone = true; ev(g, 'sheriff_none', 'public', { reason: 'all_withdrew' }); return; }
    if (remain.length === 1) { elect(g, remain[0], 'unopposed'); return; }
    var voters = all.filter(function (id) { return cands.indexOf(id) < 0; });
    if (!voters.length) { g.badgeGone = true; ev(g, 'sheriff_none', 'public', { reason: 'no_voters' }); return; }
    var vr = yield request(g, 'sheriff_vote', voters, { options: remain, allowNone: g.rules.allowAbstain });
    var t = tally(g, vr, false);
    ev(g, 'sheriff_vote', 'public', { votes: vr, counts: t.counts, top: t.top });
    if (t.top.length === 1) { elect(g, t.top[0], 'vote'); return; }
    if (!t.top.length) { g.badgeGone = true; ev(g, 'sheriff_none', 'public', { reason: 'no_votes' }); return; }
    var pk = t.top;
    ev(g, 'sheriff_pk', 'public', { ids: pk });
    for (var j = 0; j < pk.length; j++) yield request(g, 'speech', [pk[j]], { ctx: 'sheriff_pk' });
    var vr2 = yield request(g, 'sheriff_vote', voters, { options: pk, allowNone: g.rules.allowAbstain, pk: true });
    var t2 = tally(g, vr2, false);
    ev(g, 'sheriff_vote', 'public', { votes: vr2, counts: t2.counts, top: t2.top, pk: true });
    if (t2.top.length === 1) { elect(g, t2.top[0], 'pk'); return; }
    g.badgeGone = true;
    ev(g, 'sheriff_none', 'public', { reason: 'tie' });
  }
  function elect(g, id, how) {
    var p = P(g, id); p.sheriff = true; g.sheriff = id;
    ev(g, 'sheriff_elected', 'public', { actor: id, how: how });
  }

  function* badgeOnDeath(g, p) {
    if (!p.sheriff) return;
    var opts = aliveIds(g).filter(function (id) { return id !== p.id; });
    var r = yield request(g, 'badge', [p.id], { options: opts, allowNone: true });
    var to = r[p.id];
    p.sheriff = false;
    if (to) { P(g, to).sheriff = true; g.sheriff = to; ev(g, 'badge_pass', 'public', { actor: p.id, target: to }); }
    else { g.sheriff = null; g.badgeGone = true; ev(g, 'badge_torn', 'public', { actor: p.id }); }
  }

  function* shootIfAble(g, p) {
    if (g.over) return;
    if (!(p.role === 'hunter' || p.role === 'wolfking') || p.deathCause === 'poison' || p.shot) return;
    p.shot = true;
    var opts = aliveIds(g).filter(function (id) { return id !== p.id; });
    if (!opts.length) return;
    var r = yield request(g, 'shoot', [p.id], { options: opts, allowNone: true });
    var t = r[p.id];
    if (!t) { ev(g, 'shoot_skip', 'god', { actor: p.id }); return; }
    p.revealed = true;
    var tp = P(g, t);
    ev(g, 'shoot', 'public', { actor: p.id, target: t, role: p.role });
    kill(g, tp, 'shot');
    revealIfRule(g, tp);
    yield* badgeOnDeath(g, tp);
    if (checkEnd(g)) return;
    if (g.rules.lastWords) yield request(g, 'speech', [t], { ctx: 'last', why: 'shot' });
    yield* shootIfAble(g, tp);
  }

  function* dawnPhase(g) {
    g.phase = 'dawn';
    var ds = g.pendingDeaths.slice().sort(function (a, b) { return P(g, a.id).seat - P(g, b.id).seat; });
    g.pendingDeaths = [];
    ds.forEach(function (d) { kill(g, P(g, d.id), d.cause); });
    ev(g, 'dawn', 'public', { deaths: ds.map(function (d) { return d.id; }) });
    ds.forEach(function (d) { revealIfRule(g, P(g, d.id)); });
    for (var i = 0; i < ds.length; i++) yield* badgeOnDeath(g, P(g, ds[i].id));
    if (checkEnd(g)) return;
    for (var j = 0; j < ds.length; j++) {
      var p = P(g, ds[j].id);
      if (g.rules.lastWords && g.day === 1) yield request(g, 'speech', [p.id], { ctx: 'last', why: 'night' });
      yield* shootIfAble(g, p);
      if (g.over) return;
    }
  }

  function* speechOrder(g) {
    var a = alive(g).sort(function (x, y) { return x.seat - y.seat; });
    var n = a.length, sh = a.filter(function (p) { return p.sheriff; })[0];
    var order = [];
    if (sh) {
      var r = yield request(g, 'direction', [sh.id], {});
      var dir = r[sh.id] === 'ccw' ? -1 : 1;
      var si = a.indexOf(sh);
      for (var k = 1; k < n; k++) order.push(a[(si + dir * k + n * 2) % n].id);
      order.push(sh.id);
      ev(g, 'direction', 'public', { actor: sh.id, dir: dir === 1 ? 'cw' : 'ccw' });
    } else {
      // 沒有警長：從昨晚死者（座號最小）的下一位開始；平安夜則依天數輪轉起點
      var lastDawn = null;
      for (var i = g.events.length - 1; i >= 0; i--) { if (g.events[i].type === 'dawn' && g.events[i].day === g.day) { lastDawn = g.events[i]; break; } }
      var startSeat;
      if (lastDawn && lastDawn.deaths.length) startSeat = P(g, lastDawn.deaths[0]).seat + 1;
      else startSeat = ((g.day * 5 + (g.seed % 7)) % g.players.length) + 1;
      var si2 = 0;
      for (var m = 0; m < n; m++) { if (a[m].seat >= startSeat) { si2 = m; break; } if (m === n - 1) si2 = 0; }
      for (var q = 0; q < n; q++) order.push(a[(si2 + q) % n].id);
    }
    return order;
  }

  function* dayPhase(g) {
    g.phase = 'discussion';
    var order = yield* speechOrder(g);
    ev(g, 'discussion', 'public', { order: order });
    for (var i = 0; i < order.length; i++) {
      if (!P(g, order[i]).alive) continue;
      yield request(g, 'speech', [order[i]], { ctx: 'day' });
    }
    g.phase = 'vote';
    var voters = alive(g).filter(function (p) { return p.canVote; }).map(function (p) { return p.id; });
    var opts = aliveIds(g);
    var vr = yield request(g, 'vote', voters, { options: opts, allowNone: g.rules.allowAbstain, noSelf: true });
    var t = tally(g, vr, true);
    ev(g, 'vote', 'public', { votes: vr, counts: t.counts, top: t.top });
    var exiled = null;
    if (t.top.length === 1) exiled = t.top[0];
    else if (t.top.length > 1) {
      var pk = t.top;
      g.phase = 'pk';
      ev(g, 'pk', 'public', { ids: pk });
      for (var j = 0; j < pk.length; j++) yield request(g, 'speech', [pk[j]], { ctx: 'pk' });
      g.phase = 'vote';
      var v2 = alive(g).filter(function (p) { return p.canVote && pk.indexOf(p.id) < 0; }).map(function (p) { return p.id; });
      if (v2.length) {
        var vr2 = yield request(g, 'vote', v2, { options: pk, allowNone: g.rules.allowAbstain, pk: true });
        var t2 = tally(g, vr2, true);
        ev(g, 'vote', 'public', { votes: vr2, counts: t2.counts, top: t2.top, pk: true });
        if (t2.top.length === 1) exiled = t2.top[0];
      }
    }
    if (!exiled) { ev(g, 'no_exile', 'public', {}); return; }
    yield* exile(g, P(g, exiled));
  }

  function* exile(g, p) {
    g.phase = 'exile';
    if (p.role === 'idiot' && !p.idiotFlipped) {
      p.idiotFlipped = true; p.canVote = false; p.revealed = true;
      ev(g, 'idiot_flip', 'public', { actor: p.id });
      if (p.sheriff) { p.sheriff = false; g.sheriff = null; g.badgeGone = true; ev(g, 'badge_torn', 'public', { actor: p.id, why: 'idiot' }); }
      return;
    }
    kill(g, p, 'exile');
    ev(g, 'exile', 'public', { actor: p.id });
    revealIfRule(g, p);
    yield* badgeOnDeath(g, p);
    if (checkEnd(g)) return;
    if (g.rules.lastWords) yield request(g, 'speech', [p.id], { ctx: 'last', why: 'exile' });
    yield* shootIfAble(g, p);
  }

  function publicRules(r) {
    return { sheriff: r.sheriff, lastWords: r.lastWords, revealOnDeath: r.revealOnDeath, allowAbstain: r.allowAbstain, witchSelfSave: r.witchSelfSave, guardWitchClash: r.guardWitchClash, winMode: r.winMode, sheriffWeight: r.sheriffWeight, maxRounds: r.maxRounds };
  }

  // ---------- 驗證 ----------
  function isAliveId(g, id) { var p = P(g, id); return !!(p && p.alive); }
  function validateOne(g, req, actor, a) {
    var p = P(g, actor);
    var opts = req.options || [];
    function inOpts(t) { return typeof t === 'string' && opts.indexOf(t) >= 0; }
    switch (req.type) {
      case 'guard':
        if (a == null || a === '') return { ok: true, v: null };
        return inOpts(a) ? { ok: true, v: a } : { ok: false, v: null, why: 'guard_target' };
      case 'wolf':
        if (inOpts(a)) return { ok: true, v: a };
        return { ok: false, v: pick(opts.filter(function (id) { return P(g, id).faction !== 'wolf'; }), g.rnd) || opts[0], why: 'wolf_target' };
      case 'witch': {
        var out = { save: false, poison: null }, bad = null;
        if (a && typeof a === 'object') {
          if (a.save) { if (req.canSave) out.save = true; else bad = 'save_not_allowed'; }
          if (a.poison) {
            if (!req.canPoison) bad = 'no_poison';
            else if (out.save) bad = 'two_potions';
            else if (!inOpts(a.poison)) bad = 'poison_target';
            else out.poison = a.poison;
          }
        } else if (a != null) bad = 'shape';
        return bad ? { ok: false, v: { save: out.save, poison: bad === 'two_potions' ? null : out.poison }, why: bad } : { ok: true, v: out };
      }
      case 'seer':
        if (inOpts(a)) return { ok: true, v: a };
        return { ok: false, v: pick(opts, g.rnd), why: 'seer_target' };
      case 'sheriff_run': case 'sheriff_withdraw':
        return { ok: typeof a === 'boolean' || a == null, v: !!a, why: 'bool' };
      case 'sheriff_vote': case 'vote':
        if (a == null || a === '') {
          if (req.allowNone) return { ok: true, v: null };
          return { ok: false, v: fallbackVote(g, req, actor), why: 'abstain_not_allowed' };
        }
        if (req.noSelf && a === actor) return { ok: false, v: req.allowNone ? null : fallbackVote(g, req, actor), why: 'self_vote' };
        if (inOpts(a)) return { ok: true, v: a };
        return { ok: false, v: req.allowNone ? null : fallbackVote(g, req, actor), why: 'vote_target' };
      case 'badge': case 'shoot':
        if (a == null || a === '') return { ok: true, v: null };
        return inOpts(a) ? { ok: true, v: a } : { ok: false, v: null, why: req.type + '_target' };
      case 'direction':
        return a === 'cw' || a === 'ccw' ? { ok: true, v: a } : { ok: false, v: 'cw', why: 'direction' };
      case 'speech': {
        if (!p || (!p.alive && req.ctx !== 'last')) return { ok: false, v: { text: '', pass: true }, why: 'dead_speaker' };
        var s = a && typeof a === 'object' ? a : { text: typeof a === 'string' ? a : '' };
        var text = typeof s.text === 'string' ? s.text.replace(/\s+/g, ' ').trim().slice(0, 400) : '';
        var clean = { text: text, pass: !text };
        var cl = cleanClaim(g, s.claim, actor);
        if (cl) clean.claim = cl;
        var st = cleanStance(g, s.stance, actor);
        if (st) clean.stance = st;
        if (s.src === 'llm' || s.src === 'template' || s.src === 'human') clean.src = s.src;
        return { ok: typeof s.text === 'string' || s.pass === true, v: clean, why: 'speech_shape' };
      }
    }
    return { ok: false, v: null, why: 'unknown_request' };
  }
  function fallbackVote(g, req, actor) {
    var o = (req.options || []).filter(function (id) { return id !== actor; });
    return pick(o, g.rnd);
  }
  var CLAIM_ROLES = ['seer', 'witch', 'hunter', 'guard', 'idiot', 'villager'];
  function cleanClaim(g, c, actor) {
    if (!c || typeof c !== 'object' || CLAIM_ROLES.indexOf(c.role) < 0) return null;
    var out = { role: c.role };
    if (c.role === 'seer' && Array.isArray(c.checks)) {
      out.checks = c.checks.filter(function (k) { return k && P(g, k.target) && k.target !== actor; }).slice(0, 12).map(function (k) { return { target: k.target, wolf: !!k.wolf, night: Math.max(1, Math.min(g.day, +k.night || g.day)) }; });
    }
    if (c.role === 'witch') {
      if (c.saved && P(g, c.saved)) out.saved = c.saved;
      if (c.poisoned && P(g, c.poisoned)) out.poisoned = c.poisoned;
    }
    if (c.role === 'guard' && Array.isArray(c.guarded)) out.guarded = c.guarded.filter(function (id) { return P(g, id); }).slice(0, 6);
    return out;
  }
  function cleanStance(g, s, actor) {
    if (!s || typeof s !== 'object') return null;
    function ids(a) { return Array.isArray(a) ? a.filter(function (id) { return P(g, id) && id !== actor; }).slice(0, 4) : []; }
    var out = { suspect: ids(s.suspect), trust: ids(s.trust) };
    if (s.vote && P(g, s.vote) && s.vote !== actor) out.vote = s.vote;
    if (!out.suspect.length && !out.trust.length && !out.vote) return null;
    return out;
  }

  // ---------- 對外 API ----------
  GP.start = function () {
    var g = this.g;
    if (g.it) return this;
    g.it = flow(g);
    this._advance(undefined);
    return this;
  };
  GP._advance = function (val) {
    var g = this.g, r = g.it.next(val);
    if (r.done) { g.pending = null; if (!g.over) endGame(g, 'draw', 'aborted'); }
    else g.pending = r.value;
  };
  Object.defineProperty(GP, 'pending', { get: function () { return this.g.pending; } });
  Object.defineProperty(GP, 'over', { get: function () { return this.g.over; } });
  Object.defineProperty(GP, 'state', { get: function () { return this.g; } });

  /** 提交目前請求的回覆：{ 玩家id: 行動 }。回傳這次新增的事件。 */
  GP.submit = function (resp, meta) {
    var g = this.g, req = g.pending;
    if (!req) return [];
    resp = resp && typeof resp === 'object' ? resp : {};
    var before = g.events.length;
    var clean = {};
    Object.keys(resp).forEach(function (k) {
      if (req.actors.indexOf(k) < 0) { g.rejected++; ev(g, 'rejected', 'god', { actor: k, req: req.type, why: 'not_actor' }); }
    });
    req.actors.forEach(function (id) {
      var has = Object.prototype.hasOwnProperty.call(resp, id);
      var v = validateOne(g, req, id, has ? resp[id] : undefined);
      if (!v.ok) { g.rejected++; ev(g, 'rejected', 'god', { actor: id, req: req.type, why: has ? v.why : 'missing' }); }
      clean[id] = v.v;
    });
    // AI 的結構化決策摘要（復盤用，只有上帝視角看得到）
    if (meta && meta.notes) {
      Object.keys(meta.notes).forEach(function (id) {
        if (req.actors.indexOf(id) >= 0 && meta.notes[id]) ev(g, 'ai_note', 'god', { actor: id, req: req.type, note: clean_note(meta.notes[id]) });
      });
    }
    // 發言、投票等公開事件
    if (req.type === 'speech') {
      var sp = clean[req.actors[0]];
      ev(g, 'speech', 'public', { actor: req.actors[0], ctx: req.ctx, why: req.why || null, text: sp.text, pass: sp.pass, claim: sp.claim || null, stance: sp.stance || null, src: sp.src || null });
    }
    g.log.push(meta && meta.notes ? { t: 's', q: req.seq, r: clean, n: meta.notes } : { t: 's', q: req.seq, r: clean });
    this._advance(clean);
    return g.events.slice(before);
  };
  function clean_note(n) {
    try { var s = JSON.stringify(n); if (s.length > 1400) return { text: String(n.text || '').slice(0, 300) }; return JSON.parse(s); } catch (e) { return null; }
  }

  /** 狼人頻道：狼人行動階段中，活著的狼人可以傳一句話給隊友 */
  GP.chat = function (actor, text) {
    var g = this.g, req = g.pending, p = P(g, actor);
    text = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, 140) : '';
    if (!req || req.type !== 'wolf' || req.actors.indexOf(actor) < 0 || !p || !p.alive || p.faction !== 'wolf' || !text) {
      g.rejected++; ev(g, 'rejected', 'god', { actor: actor, req: 'wolf_chat', why: 'not_allowed' });
      return false;
    }
    ev(g, 'wolf_chat', 'wolves', { actor: actor, text: text });
    g.log.push({ t: 'c', a: actor, x: text });
    return true;
  };

  /** 一位玩家看得到的全部資訊（AI 只拿得到這個） */
  GP.viewFor = function (id) {
    var g = this.g, me = P(g, id);
    if (!me) return null;
    var wolfSide = me.faction === 'wolf';
    var players = g.players.map(function (p) {
      var o = { id: p.id, seat: p.seat, name: p.name, alive: p.alive, sheriff: p.sheriff, canVote: p.canVote, idiotFlipped: p.idiotFlipped };
      if (p.id === id || p.revealed || (wolfSide && p.faction === 'wolf') || g.over) o.role = p.role;
      if (wolfSide && p.faction === 'wolf' && p.id !== id) o.teammate = true;
      return o;
    });
    var events = g.events.filter(function (e) { return e.vis === 'public' || e.vis === 'p:' + id || (wolfSide && e.vis === 'wolves'); }).map(clone);
    var know = {};
    if (me.role === 'seer') know.checks = events.filter(function (e) { return e.type === 'seer_result'; }).map(function (e) { return { night: e.day, target: e.target, wolf: e.wolf }; });
    if (me.role === 'witch') {
      know.potions = { antidote: g.witch.antidote, poison: g.witch.poison };
      know.victims = events.filter(function (e) { return e.type === 'witch_info'; }).map(function (e) { return { night: e.day, target: e.target }; });
      know.used = events.filter(function (e) { return e.type === 'witch_act' && (e.save || e.poison); }).map(function (e) { return { night: e.day, save: e.save, poison: e.poison }; });
    }
    if (me.role === 'guard') know.guarded = events.filter(function (e) { return e.type === 'guard_act'; }).map(function (e) { return { night: e.day, target: e.target }; });
    if (wolfSide) {
      know.teammates = g.players.filter(function (p) { return p.faction === 'wolf' && p.id !== id; }).map(function (p) { return p.id; });
      know.kills = events.filter(function (e) { return e.type === 'wolf_kill'; }).map(function (e) { return { night: e.day, target: e.target }; });
    }
    return {
      gameId: g.id, boardId: g.boardId, n: g.players.length, rules: publicRules(g.rules), day: g.day, phase: g.phase,
      me: { id: me.id, seat: me.seat, name: me.name, role: me.role, faction: me.faction, alive: me.alive, sheriff: me.sheriff, canVote: me.canVote },
      roleCounts: clone(g.board.roles), players: players, events: events, know: know,
      over: g.over, winner: g.over ? g.winner : null
    };
  };
  /** 普通觀眾：只看公開事件 */
  GP.publicView = function () {
    var g = this.g;
    return {
      gameId: g.id, boardId: g.boardId, n: g.players.length, rules: publicRules(g.rules), day: g.day, phase: g.phase, me: null,
      roleCounts: clone(g.board.roles),
      players: g.players.map(function (p) { var o = { id: p.id, seat: p.seat, name: p.name, alive: p.alive, sheriff: p.sheriff, canVote: p.canVote, idiotFlipped: p.idiotFlipped }; if (p.revealed || g.over) o.role = p.role; return o; }),
      events: g.events.filter(function (e) { return e.vis === 'public'; }).map(clone), know: {}, over: g.over, winner: g.over ? g.winner : null
    };
  };
  /** 上帝視角（觀戰、復盤）：全部 */
  GP.godView = function () {
    var g = this.g;
    return {
      gameId: g.id, boardId: g.boardId, n: g.players.length, rules: publicRules(g.rules), day: g.day, phase: g.phase, me: null, god: true,
      roleCounts: clone(g.board.roles),
      players: g.players.map(function (p) { return { id: p.id, seat: p.seat, name: p.name, alive: p.alive, sheriff: p.sheriff, canVote: p.canVote, idiotFlipped: p.idiotFlipped, role: p.role, faction: p.faction }; }),
      events: g.events.map(clone), know: {}, over: g.over, winner: g.winner
    };
  };
  GP.player = function (id) { return P(this.g, id); };
  GP.result = function () {
    var g = this.g;
    return { winner: g.winner, reason: g.endReason, day: g.day, roles: g.players.map(function (p) { return { id: p.id, seat: p.seat, name: p.name, role: p.role, alive: p.alive }; }) };
  };
  GP.exportLog = function () { return clone(this.g.log); };

  /** 用同一個設定＋回覆紀錄重建對局（續玩） */
  function restore(cfg, log) {
    var game = create(cfg);
    game.start();
    (log || []).forEach(function (L) {
      if (L.t === 'c') game.chat(L.a, L.x);
      else if (L.t === 's' && game.pending) game.submit(L.r, L.n ? { notes: L.n } : null);
    });
    return game;
  }

  // ---------- 賽後分析（企劃 10.1） ----------
  function analyze(game, marks) {
    var g = game.g || game;
    var byId = {}; g.players.forEach(function (p) { byId[p.id] = p; });
    var stats = {};
    g.players.forEach(function (p) { stats[p.id] = { id: p.id, seat: p.seat, role: p.role, faction: p.faction, votes: 0, goodVotes: 0, speeches: 0, speechSlots: 0, skillUses: 0, skillGood: 0, skillScore: 0, survived: 0, score: 0, notes: [] }; });
    var lastDay = g.day;
    g.players.forEach(function (p) { stats[p.id].survived = p.alive ? lastDay : Math.max(0, (p.deathDay || 1) - (p.deathPhase === 'night' || p.deathPhase === 'dawn' ? 1 : 0)); });
    g.events.forEach(function (e) {
      if (e.type === 'vote' && e.votes) {
        Object.keys(e.votes).forEach(function (v) {
          var t = e.votes[v]; if (!t || !byId[v] || !byId[t]) return;
          var s = stats[v]; s.votes++;
          var aligned = byId[v].faction === 'good' ? byId[t].faction === 'wolf' : byId[t].faction === 'good';
          if (aligned) s.goodVotes++;
        });
      }
      if (e.type === 'speech' && byId[e.actor]) { stats[e.actor].speechSlots++; if (!e.pass) stats[e.actor].speeches++; }
      if (e.type === 'seer_result') { var s1 = stats[e.actor]; s1.skillUses++; s1.skillGood += e.wolf ? 1 : 0.5; s1.skillScore += e.wolf ? 1.2 : 0.4; }
      if (e.type === 'guard_act' && e.target) { stats[e.actor].skillUses++; }
      if (e.type === 'night_result') {
        var gd = g.players.filter(function (p) { return p.role === 'guard'; })[0];
        if (gd && e.guard && e.guard === e.kill && e.save !== e.kill) { stats[gd.id].skillGood++; stats[gd.id].skillScore += 1.5; stats[gd.id].notes.push('第' + (['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'][e.day] || e.day) + '夜守住刀口'); }
        var wi = g.players.filter(function (p) { return p.role === 'witch'; })[0];
        if (wi && e.save) { stats[wi.id].skillUses++; if (byId[e.save].faction === 'good') { stats[wi.id].skillGood++; stats[wi.id].skillScore += 1; } }
        if (wi && e.poison) { stats[wi.id].skillUses++; if (byId[e.poison].faction === 'wolf') { stats[wi.id].skillGood++; stats[wi.id].skillScore += 1.8; stats[wi.id].notes.push('毒中狼人'); } else stats[wi.id].skillScore -= 1; }
        if (e.kill && byId[e.kill]) {
          var deadOk = (e.deaths || []).some(function (d) { return d.id === e.kill && d.cause !== 'poison'; });
          if (deadOk) g.players.forEach(function (p) { if (p.faction === 'wolf') { stats[p.id].skillUses++; if (byId[e.kill].faction === 'good') { stats[p.id].skillGood++; stats[p.id].skillScore += ROLES[byId[e.kill].role].kind === 'god' ? 0.8 : 0.4; } } });
        }
      }
      if (e.type === 'shoot' && byId[e.target]) {
        var sh = stats[e.actor]; sh.skillUses++;
        var good = byId[e.actor].faction === 'good' ? byId[e.target].faction === 'wolf' : byId[e.target].faction === 'good';
        if (good) { sh.skillGood++; sh.skillScore += 1.6; sh.notes.push('開槍帶走 ' + byId[e.target].seat + ' 號'); } else sh.skillScore -= 1;
      }
      if (e.type === 'idiot_flip') { stats[e.actor].skillUses++; stats[e.actor].skillGood++; stats[e.actor].skillScore += 1; }
      if (e.type === 'sheriff_elected' && byId[e.actor]) stats[e.actor].notes.push('當選警長');
    });
    // MVP：依身份類型給不同權重；平民不因為沒有技能被扣分
    var W = {
      villager: { win: 30, vote: 42, speak: 14, live: 14, skill: 0 },
      seer: { win: 30, vote: 22, speak: 12, live: 8, skill: 28 },
      witch: { win: 30, vote: 22, speak: 10, live: 8, skill: 30 },
      hunter: { win: 30, vote: 28, speak: 12, live: 8, skill: 22 },
      guard: { win: 30, vote: 24, speak: 10, live: 10, skill: 26 },
      idiot: { win: 30, vote: 30, speak: 16, live: 10, skill: 14 },
      wolf: { win: 30, vote: 26, speak: 14, live: 14, skill: 16 },
      wolfking: { win: 30, vote: 24, speak: 12, live: 12, skill: 22 }
    };
    var list = g.players.map(function (p) {
      var s = stats[p.id], w = W[p.role];
      s.voteAcc = s.votes ? s.goodVotes / s.votes : null;
      s.speakRate = s.speechSlots ? s.speeches / s.speechSlots : 0;
      s.skillRate = s.skillUses ? s.skillGood / s.skillUses : null;
      var won = g.winner === p.faction;
      var live = Math.min(1, s.survived / Math.max(1, lastDay));
      var skill = w.skill ? Math.max(0, Math.min(1, 0.5 + s.skillScore / 4)) : 0;
      s.score = Math.round((won ? w.win : g.winner === 'draw' ? w.win / 2 : 0) + w.vote * (s.voteAcc == null ? 0.5 : s.voteAcc) + w.speak * s.speakRate + w.live * live + w.skill * skill);
      s.won = won;
      return s;
    });
    var pool = list.filter(function (s) { return g.winner === 'draw' || s.faction === g.winner; });
    if (!pool.length) pool = list;
    pool.sort(function (a, b) { return b.score - a.score || a.seat - b.seat; });
    var mvp = pool[0] || null;
    var markAcc = null, markN = 0, markOk = 0;
    if (marks) {
      Object.keys(marks).forEach(function (id) {
        var m = marks[id], p = byId[id];
        if (!p || !m || m === 'unknown') return;
        markN++;
        if ((m === 'wolf' && p.faction === 'wolf') || (m === 'good' && p.faction === 'good') || (m === 'god' && ROLES[p.role].kind === 'god')) markOk++;
      });
      markAcc = markN ? markOk / markN : null;
    }
    return { players: list, mvp: mvp, markAcc: markAcc, markN: markN, markOk: markOk };
  }

  // ---------- 文字描述（中立、只描述事件本身；主持人的台詞另外在介面裡） ----------
  function seatName(g, id) { var p = g && g.players ? (g.players.filter(function (x) { return x.id === id; })[0]) : null; return p ? p.seat + ' 號' : '?'; }
  function eventText(e, view) {
    var S = function (id) { return seatName(view, id); };
    switch (e.type) {
      case 'game_start': return '對局開始。';
      case 'night': return '第' + (['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十'][e.day] || e.day) + '夜，天黑請閉眼。';
      case 'dawn': return e.deaths.length ? '天亮了，昨晚出局的是 ' + e.deaths.map(S).join('、') + '。' : '天亮了，昨晚是平安夜。';
      case 'sheriff_start': return '開始警長競選。';
      case 'sheriff_run': return e.ids.length ? '上警：' + e.ids.map(S).join('、') + '。' : '沒有人上警。';
      case 'sheriff_withdraw': return '退水：' + e.ids.map(S).join('、') + '。';
      case 'sheriff_vote': return (e.pk ? '警長 PK 投票：' : '警長投票：') + voteLine(e, S);
      case 'sheriff_pk': return '警長競選平票，' + e.ids.map(S).join('、') + ' 進入 PK。';
      case 'sheriff_elected': return S(e.actor) + ' 當選警長。';
      case 'sheriff_none': return '警徽流失，本局沒有警長。';
      case 'badge_pass': return S(e.actor) + ' 把警徽移交給 ' + S(e.target) + '。';
      case 'badge_torn': return S(e.actor) + (e.why === 'idiot' ? ' 翻牌，警徽流失。' : ' 撕掉了警徽。');
      case 'direction': return '警長 ' + S(e.actor) + ' 決定' + (e.dir === 'cw' ? '從警左（座號遞增）' : '從警右（座號遞減）') + '開始發言。';
      case 'discussion': return '依序發言：' + e.order.map(S).join(' → ') + '。';
      case 'speech': return S(e.actor) + (e.ctx === 'last' ? '（遺言）' : e.ctx === 'pk' || e.ctx === 'sheriff_pk' ? '（PK）' : e.ctx === 'sheriff' ? '（警上）' : '') + '：' + (e.pass ? '（過）' : e.text);
      case 'vote': return (e.pk ? 'PK 投票：' : '放逐投票：') + voteLine(e, S);
      case 'pk': return '平票，' + e.ids.map(S).join('、') + ' 進入 PK。';
      case 'no_exile': return '沒有人被放逐。';
      case 'exile': return S(e.actor) + ' 被放逐出局。';
      case 'idiot_flip': return S(e.actor) + ' 翻牌，是白痴，留在場上但失去投票權。';
      case 'shoot': return S(e.actor) + '（' + ROLES[e.role].zh + '）開槍帶走了 ' + S(e.target) + '。';
      case 'reveal': return S(e.actor) + ' 的身份是 ' + ROLES[e.role].zh + '。';
      case 'game_over': return e.winner === 'good' ? '好人陣營獲勝。' : e.winner === 'wolf' ? '狼人陣營獲勝。' : '平局。';
      case 'seer_result': return '查驗 ' + S(e.target) + '：' + (e.wolf ? '狼人' : '好人') + '。';
      case 'witch_info': return '今晚被襲擊的是 ' + S(e.target) + '。';
      case 'witch_act': return e.save ? '使用解藥救了 ' + S(e.save) + '。' : e.poison ? '使用毒藥毒了 ' + S(e.poison) + '。' : '沒有用藥。';
      case 'guard_act': return e.target ? '守護 ' + S(e.target) + '。' : '空守。';
      case 'wolf_chat': return S(e.actor) + '（狼人頻道）：' + e.text;
      case 'wolf_kill': return '狼人決定襲擊 ' + S(e.target) + '。';
      case 'wolf_team': return '狼隊：' + e.ids.map(S).join('、') + '。';
      case 'assign': return '你的身份：' + ROLES[e.role].zh + '。';
      case 'wake': return ROLES[e.role === 'wolf' ? 'wolf' : e.role].zh + '請睜眼。';
      case 'night_result': return '夜間結算：' + (e.deaths.length ? e.deaths.map(function (d) { return S(d.id) + '（' + ({ wolf: '狼刀', poison: '毒藥', clash: '同守同救' }[d.cause] || d.cause) + '）'; }).join('、') : '無人出局') + '。';
      default: return '';
    }
  }
  function voteLine(e, S) {
    var by = {};
    Object.keys(e.votes || {}).forEach(function (v) { var t = e.votes[v]; var k = t || '_'; (by[k] = by[k] || []).push(v); });
    var parts = Object.keys(by).filter(function (k) { return k !== '_'; }).map(function (k) { return by[k].map(S).join('、') + ' → ' + S(k) + '（' + fmtN(e.counts[k]) + ' 票）'; });
    if (by._) parts.push(by._.map(S).join('、') + ' 棄票');
    return parts.join('；') + '。';
  }
  function fmtN(n) { return Math.round(n * 10) / 10; }

  var API = {
    version: '1.0.0',
    ROLES: ROLES, ROLE_ORDER: ROLE_ORDER, FACTIONS: FACTIONS, BOARDS: BOARDS, DEFAULT_RULES: DEFAULT_RULES,
    board: board, boardRoles: boardRoles, create: create, restore: restore, analyze: analyze, eventText: eventText,
    rng: mulberry32, hash: hashStr, shuffle: shuffle, winCheck: winCheck
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.WWEngine = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

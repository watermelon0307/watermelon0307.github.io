/* 餘溫桌遊俱樂部 · 大心臟 HEART PANIC —— 規則引擎（os/heart-engine.js）
 *
 * 純規則、沒有畫面也沒有計時器：時間由呼叫的人量好再傳進來（拍牌的反應毫秒），所以同一份程式可以直接放到伺服器上當裁判。
 *   setup({ players:[{name}], rules, seed, first }) → state
 *   flip(s, seat)            輪到的人翻開自己牌堆最上面一張（喊數＝s.count）
 *   slap(s, seat, ms)        拍牌；ms＝從這張牌翻開到拍下的毫秒。沒有拍牌事件時拍＝誤拍
 *   close(s)                 拍牌時限到了（或誤拍收集時間到了）→ 判定、收牌、過關
 *   view(s, seat)            公開資訊＋自己的剩餘牌數（任何人都看不到牌堆裡還沒翻的牌，包括自己）
 * 每個動作回傳 { ok, events:[...] }；事件也會依序記在 s.log。
 *
 * 判定：翻出的點數＝喊數、或翻出鬼牌 → 全員搶拍；最後拍、或時限內沒拍的人收走中央牌堆（面朝下放到自己牌堆底部）。
 *   沒有事件卻拍下去＝誤拍：同一段時間內多人誤拍時，依房規「最先／最後／平分」。
 *   牌堆清空的人跳過翻牌，但仍要參與搶拍；空手時每正確拍一次記 1 點，累積到指定次數、而且當下手上沒牌 → 正式過關（受罰拿回牌就要先再出完）。
 *   嚴格過關：要連續 5 次，期間只要誤拍或受罰就歸零。剩最後一人未過關時結束。
 * 加碼房規（預設全關）：雙重心跳、花色共鳴、三明治、逆向循環、嚴格過關（空手後連續 5 次）、鬼牌重置（預設開）。
 * 心跳失序（選用）：加入 12 張原創特殊牌（每種 2 張），特殊牌不參與數字配對。
 */
(function (G) {
  'use strict';

  var SUITS = ['S', 'H', 'D', 'C'];
  var RANK_ZH = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  var SPECIALS = [
    { code: 'beat', zh: '心跳共鳴', note: '翻出就立即全員搶拍' },
    { code: 'mirror', zh: '鏡像心臟', note: '喊數方向反轉' },
    { code: 'fake', zh: '虛假心跳', note: '這張禁止拍擊（拍了算誤拍）' },
    { code: 'warp', zh: '時間錯位', note: '跳過下一個喊數' },
    { code: 'pulse', zh: '雙重脈搏', note: '翻牌的人馬上再翻一張' },
    { code: 'hush', zh: '靜默時刻', note: '接下來三次翻牌不播放喊數語音' }
  ];
  var SP_BY = {}; SPECIALS.forEach(function (x) { SP_BY[x.code] = x; });

  var RULES_DEF = {
    decks: 1, joker: true, clear: 3, mis: 'first', pace: 'standard',
    double: false, suit: false, sandwich: false, jokerReset: true, reverse: false,
    call: 'both',          // both 喊數文字＋語音｜silent 無聲（只有文字）｜memory 記憶挑戰（只有語音）｜full 完全記憶（都沒有）
    strict: false, special: false,
    share: false           // 多人分罰：好幾個人都沒拍時一起平分（預設只罰翻牌者之後第一位）
  };
  var PACE = { casual: { slap: 2600, flip: 1150 }, standard: { slap: 1900, flip: 780 }, fast: { slap: 1300, flip: 480 } };

  function mergeRules(r) {
    var o = {}, k; for (k in RULES_DEF) o[k] = RULES_DEF[k];
    if (r) for (k in r) if (Object.prototype.hasOwnProperty.call(RULES_DEF, k)) o[k] = r[k];
    o.decks = Math.max(1, Math.min(3, +o.decks || 1));
    o.clear = [1, 3, 5].indexOf(+o.clear) >= 0 ? +o.clear : 3;
    if (o.strict) o.clear = 5;
    if (['first', 'last', 'split'].indexOf(o.mis) < 0) o.mis = 'first';
    if (!PACE[o.pace]) o.pace = 'standard';
    if (['both', 'silent', 'memory', 'full'].indexOf(o.call) < 0) o.call = 'both';
    o.joker = !!o.joker; o.double = !!o.double; o.suit = !!o.suit; o.sandwich = !!o.sandwich; o.jokerReset = o.jokerReset !== false; o.reverse = !!o.reverse; o.strict = !!o.strict; o.special = !!o.special; o.share = !!o.share;
    return o;
  }
  function deckSize(r) { r = mergeRules(r); return r.decks * (52 + (r.joker ? 2 : 0)) + (r.special ? 12 : 0); }

  // 小而穩定的亂數（mulberry32）：同一個 seed 每次洗出一樣的牌，方便重播與測試
  function rnd(s) { var t = (s.rng = (s.rng + 0x6D2B79F5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function shuffle(s, a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd(s) * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function buildDeck(r) {
    var cards = [], id = 0, d, k, q;
    for (d = 0; d < r.decks; d++) {
      for (k = 0; k < 4; k++) for (q = 1; q <= 13; q++) cards.push({ id: id++, r: q, s: SUITS[k] });
      if (r.joker) { cards.push({ id: id++, r: 0, s: 'J', joker: 'R' }); cards.push({ id: id++, r: 0, s: 'J', joker: 'B' }); }
    }
    if (r.special) SPECIALS.forEach(function (x) { for (var c = 0; c < 2; c++) cards.push({ id: id++, r: -1, s: 'X', sp: x.code }); });
    return cards;
  }

  function setup(o) {
    o = o || {};
    var ps = o.players || [], n = ps.length;
    if (n < 2 || n > 16) throw new Error('人數要 2～16 人');
    var r = mergeRules(o.rules);
    var s = {
      v: 1, rules: r, n: n, rng: (o.seed == null ? 20261211 : o.seed) >>> 0, step: 0, log: [],
      names: ps.map(function (p, i) { return String((p && p.name) || ('玩家' + (i + 1))); }),
      piles: [], center: [], count: r.reverse ? 13 : 1, dir: r.reverse ? -1 : 1, turn: 0, phase: 'flip', win: null, again: 0, hush: 0,
      clears: [], passed: [], ranks: [], stats: [], last: null, flips: 0, total: 0
    };
    var deck = shuffle(s, buildDeck(r)); s.total = deck.length;
    for (var i = 0; i < n; i++) {
      s.piles.push([]); s.clears.push(0); s.passed.push(0);
      s.stats.push({ fast: 0, sum: 0, hits: 0, correct: 0, miss: 0, last: 0, jokers: 0, combo: 0, maxCombo: 0, maxCards: 0, mostAt: 0, penalties: 0 });
    }
    // 依座位順序一張一張發；除不盡的牌，前面的座位各多一張
    deck.forEach(function (c, k) { s.piles[k % n].push(c); });
    s.turn = o.first != null ? ((+o.first % n) + n) % n : Math.floor(rnd(s) * n);
    trackMost(s, true);
    push(s, [{ t: 'deal', counts: s.piles.map(function (p) { return p.length; }), first: s.turn, total: s.total }]);
    return s;
  }
  function push(s, ev) { ev.forEach(function (e) { e.n = s.step++; s.log.push(e); }); if (s.log.length > 3000) s.log.splice(0, s.log.length - 3000); return ev; }

  function stepCount(s, c) { c += s.dir; if (c > 13) c = 1; if (c < 1) c = 13; return c; }
  function unfinished(s) { var a = []; for (var i = 0; i < s.n; i++) if (!s.passed[i]) a.push(i); return a; }
  function nextWithCards(s, from, incl) {
    for (var k = incl ? 0 : 1; k <= s.n; k++) { var i = (from + k) % s.n; if (!s.passed[i] && s.piles[i].length) return i; }
    return -1;
  }
  function isNormal(c) { return c && c.r >= 1; }
  // 記錄「曾經獨自握有最多牌」（逆風翻盤成就用；剛發完牌時不算）
  function trackMost(s, deal) {
    var mx = 0, cnt = 0, i; for (i = 0; i < s.n; i++) if (!s.passed[i]) mx = Math.max(mx, s.piles[i].length);
    for (i = 0; i < s.n; i++) if (!s.passed[i] && s.piles[i].length === mx) cnt++;
    for (i = 0; i < s.n; i++) {
      var L = s.piles[i].length, st = s.stats[i]; if (L > st.maxCards) st.maxCards = L;
      if (!deal && !s.passed[i] && L === mx && mx > 0 && cnt === 1) st.mostAt = 1;
    }
  }

  /** 這張牌（剛放到中央最上面）有沒有觸發拍牌：回傳原因或 '' */
  function triggerOf(s, card, call) {
    var r = s.rules, c = s.center, L = c.length;
    if (card.joker) return 'joker';
    if (card.sp) return card.sp === 'beat' ? 'beat' : '';
    if (card.r === call) return 'match';
    if (r.double && L >= 2 && isNormal(c[L - 2]) && c[L - 2].r === card.r) return 'double';
    if (r.sandwich && L >= 3 && isNormal(c[L - 3]) && c[L - 3].r === card.r) return 'sandwich';
    if (r.suit && L >= 3 && isNormal(c[L - 2]) && isNormal(c[L - 3]) && c[L - 2].s === card.s && c[L - 3].s === card.s) return 'suit';
    return '';
  }

  function flip(s, seat) {
    if (s.phase !== 'flip' || seat !== s.turn) return { ok: false, why: 'not-your-turn', events: [] };
    var pile = s.piles[seat]; if (!pile.length) return { ok: false, why: 'empty', events: [] };
    var card = pile.shift(), call = s.count, ev = [];
    s.lastCall = call;
    s.center.push(card); s.flips++;
    var silent = s.hush > 0; if (s.hush > 0) s.hush--;
    var why = triggerOf(s, card, call);
    if (card.joker) s.stats[seat].jokers++;
    ev.push({ t: 'flip', seat: seat, card: card, call: call, trigger: why, left: pile.length, hush: silent });
    if (why) {
      s.phase = 'slap';
      s.win = { kind: 'hit', why: why, flipper: seat, call: call, slaps: [], need: unfinished(s) };
      ev.push({ t: 'window', why: why, flipper: seat });
      return { ok: true, events: push(s, ev) };
    }
    // 沒有事件：特殊牌效果，再換下一位
    var again = false;
    if (card.sp === 'mirror') { s.dir = -s.dir; ev.push({ t: 'effect', sp: 'mirror', dir: s.dir }); }
    if (card.sp === 'warp') { s.count = stepCount(s, s.count); ev.push({ t: 'effect', sp: 'warp' }); }
    if (card.sp === 'hush') { s.hush = 3; ev.push({ t: 'effect', sp: 'hush' }); }
    if (card.sp === 'pulse' && pile.length) { again = true; ev.push({ t: 'effect', sp: 'pulse', seat: seat }); }
    if (card.sp === 'fake') ev.push({ t: 'effect', sp: 'fake' });
    s.count = stepCount(s, s.count);
    advance(s, again ? seat : null, ev);
    return { ok: true, events: push(s, ev) };
  }

  // 換人翻牌；沒有任何未過關的人手上有牌 → 中央牌堆重洗、平均發回
  function advance(s, same, ev) {
    var nx = same != null && s.piles[same].length ? same : nextWithCards(s, s.turn, false);
    if (nx < 0) nx = nextWithCards(s, s.turn, true);
    if (nx < 0) {
      var who = unfinished(s);
      if (who.length < 2) return;
      var cards = shuffle(s, s.center.splice(0));
      cards.forEach(function (c, k) { s.piles[who[k % who.length]].push(c); });
      if (s.rules.strict) who.forEach(function (i) { s.clears[i] = 0; });
      ev.push({ t: 'reshuffle', counts: s.piles.map(function (p) { return p.length; }) });
      nx = nextWithCards(s, s.turn, false); if (nx < 0) nx = nextWithCards(s, s.turn, true);
    }
    s.turn = nx; s.phase = 'flip';
    ev.push({ t: 'turn', seat: nx, call: s.count });
  }

  function slap(s, seat, ms) {
    ms = Math.max(0, Math.round(+ms || 0));
    if (s.phase === 'over' || seat < 0 || seat >= s.n || s.passed[seat]) return { ok: false, why: 'out', events: [] };
    if (s.phase === 'slap') {
      var W = s.win;
      if (W.need.indexOf(seat) < 0 || W.slaps.some(function (x) { return x.seat === seat; })) return { ok: false, why: 'dup', events: [] };
      W.slaps.push({ seat: seat, ms: ms });
      var ev = [{ t: 'slap', seat: seat, ms: ms, order: W.slaps.length, ok: true }];
      if (W.slaps.length >= W.need.length) resolveHit(s, ev);
      return { ok: true, events: push(s, ev) };
    }
    if (s.phase === 'flip' || s.phase === 'miss') {
      // 沒有事件卻拍下去＝誤拍：先收集同一段時間內的其他誤拍，再由 close() 判定
      if (s.phase === 'flip') s.win = { kind: 'miss', slaps: [] };
      if (s.win.slaps.some(function (x) { return x.seat === seat; })) return { ok: false, why: 'dup', events: [] };
      s.phase = 'miss';
      s.win.slaps.push({ seat: seat, ms: ms });
      return { ok: true, events: push(s, [{ t: 'slap', seat: seat, ms: ms, order: s.win.slaps.length, ok: false }]) };
    }
    return { ok: false, why: 'phase', events: [] };
  }

  /** 拍牌時限到（hit），或誤拍收集時間到（miss） */
  function close(s) {
    var ev = [];
    if (s.phase === 'slap') resolveHit(s, ev);
    else if (s.phase === 'miss') resolveMiss(s, ev);
    else return { ok: false, events: [] };
    return { ok: true, events: push(s, ev) };
  }

  function give(s, losers, ev, why) {
    if (!losers.length) return;
    var cards = s.center.splice(0), k;
    if (losers.length === 1) for (k = 0; k < cards.length; k++) s.piles[losers[0]].push(cards[k]);
    else for (k = 0; k < cards.length; k++) s.piles[losers[k % losers.length]].push(cards[k]);
    var got = losers.map(function (i) { return Math.floor(cards.length / losers.length) + (losers.indexOf(i) < cards.length % losers.length ? 1 : 0); });
    losers.forEach(function (i) { var st = s.stats[i]; st.combo = 0; st.penalties++; if (s.rules.strict) s.clears[i] = 0; });
    ev.push({ t: 'collect', seats: losers.slice(), got: got, cards: cards.length, why: why });
    trackMost(s);
  }

  function resolveHit(s, ev) {
    var W = s.win, r = s.rules, slapped = W.slaps.slice().sort(function (a, b) { return a.ms - b.ms || a.seat - b.seat; });
    var did = {}; slapped.forEach(function (x) { did[x.seat] = x; });
    var missing = W.need.filter(function (i) { return !did[i]; }), losers;
    if (!missing.length) losers = [slapped[slapped.length - 1].seat];
    else if (missing.length === 1 || r.mis === 'split' || r.share) losers = missing;
    else {
      // 好幾個人都沒拍：從翻牌的人往後數，最先輪到的那位收牌
      var best = null, bd = 99; missing.forEach(function (i) { var d = (i - W.flipper + s.n) % s.n; if (d < bd) { bd = d; best = i; } }); losers = [best];
    }
    var passNow = [];
    slapped.forEach(function (x) {
      if (losers.indexOf(x.seat) >= 0) return;
      var st = s.stats[x.seat]; st.correct++; st.hits++; st.sum += x.ms; if (!st.fast || x.ms < st.fast) st.fast = x.ms;
      st.combo++; if (st.combo > st.maxCombo) st.maxCombo = st.combo;
      if (!s.piles[x.seat].length) { s.clears[x.seat]++; if (s.clears[x.seat] >= r.clear) passNow.push(x.seat); }
    });
    losers.forEach(function (i) { if (did[i]) s.stats[i].last++; });
    ev.push({ t: 'result', kind: 'hit', why: W.why, losers: losers.slice(), missing: missing, order: slapped });
    give(s, losers, ev, W.why);
    passNow.forEach(function (i) { if (!s.piles[i].length) pass(s, i, ev); });
    s.win = null;
    if (endCheck(s, ev)) return;
    var joker = W.why === 'joker';
    if (joker && r.jokerReset) { s.count = s.dir < 0 ? 13 : 1; s.turn = W.flipper; advance(s, W.flipper, ev); ev.push({ t: 'reset', call: s.count }); }
    else { s.count = stepCount(s, W.call); s.turn = W.flipper; advance(s, null, ev); }
  }

  function resolveMiss(s, ev) {
    var W = s.win, r = s.rules, list = W.slaps.slice().sort(function (a, b) { return a.ms - b.ms || a.seat - b.seat; }), losers;
    if (r.mis === 'split') losers = list.map(function (x) { return x.seat; });
    else if (r.mis === 'last') losers = [list[list.length - 1].seat];
    else losers = [list[0].seat];
    list.forEach(function (x) { s.stats[x.seat].miss++; s.stats[x.seat].combo = 0; if (r.strict) s.clears[x.seat] = 0; });
    ev.push({ t: 'result', kind: 'miss', losers: losers.slice(), order: list });
    give(s, losers, ev, 'miss');
    s.win = null; s.phase = 'flip';
    if (endCheck(s, ev)) return;
    // 原本輪到的人如果剛好沒牌（例如被分到 0 張），交給下一位有牌的人
    if (!s.piles[s.turn].length || s.passed[s.turn]) advance(s, null, ev);
    else ev.push({ t: 'turn', seat: s.turn, call: s.count });
  }

  function pass(s, i, ev) {
    if (s.passed[i]) return;
    s.ranks.push(i); s.passed[i] = s.ranks.length;
    ev.push({ t: 'pass', seat: i, rank: s.ranks.length });
  }
  function endCheck(s, ev) {
    var left = unfinished(s);
    if (left.length > 1) return false;
    if (left.length === 1) pass(s, left[0], ev);
    s.phase = 'over'; s.win = null;
    ev.push({ t: 'over', ranks: s.ranks.slice() });
    return true;
  }

  /** 提前結算（全是 AI 在打、快轉太久時用）：剩下的人依「過關進度多、手上牌少」排名 */
  function finish(s) {
    if (s.phase === 'over') return { ok: false, events: [] };
    var ev = [];
    unfinished(s).sort(function (a, b) { return s.clears[b] - s.clears[a] || s.piles[a].length - s.piles[b].length || a - b; })
      .forEach(function (i) { pass(s, i, ev); });
    s.phase = 'over'; s.win = null; ev.push({ t: 'over', ranks: s.ranks.slice(), early: true });
    return { ok: true, events: push(s, ev) };
  }

  function avgOf(st) { return st.hits ? Math.round(st.sum / st.hits) : 0; }
  function view(s, seat) {
    var top = s.center.slice(-3).map(function (c) { return { r: c.r, s: c.s, joker: c.joker || '', sp: c.sp || '' }; });
    return {
      n: s.n, phase: s.phase, turn: s.turn, count: s.count, lastCall: s.lastCall || 0, dir: s.dir, rules: s.rules, names: s.names.slice(),
      counts: s.piles.map(function (p) { return p.length; }), center: s.center.length, top: top,
      window: s.win ? { kind: s.win.kind, why: s.win.why || '', flipper: s.win.flipper, slapped: s.win.slaps.map(function (x) { return x.seat; }) } : null,
      passed: s.passed.slice(), clears: s.clears.slice(), ranks: s.ranks.slice(), me: seat, hush: s.hush,
      stats: s.stats.map(function (st) { return { fast: st.fast, avg: avgOf(st), correct: st.correct, miss: st.miss, jokers: st.jokers, maxCombo: st.maxCombo, last: st.last }; })
    };
  }
  function results(s) {
    var order = s.ranks.slice(); for (var i = 0; i < s.n; i++) if (order.indexOf(i) < 0) order.push(i);
    return order.map(function (i, k) {
      var st = s.stats[i];
      return { seat: i, name: s.names[i], rank: k + 1, cards: s.piles[i].length, fast: st.fast, avg: avgOf(st), correct: st.correct, miss: st.miss, jokers: st.jokers, maxCombo: st.maxCombo, last: st.last, penalties: st.penalties, mostAt: st.mostAt };
    });
  }
  /** 檢查：牌的總數永遠不變（牌堆＋中央） */
  function census(s) { var t = s.center.length; s.piles.forEach(function (p) { t += p.length; }); return t; }
  function label(c) { if (!c) return ''; if (c.joker) return (c.joker === 'R' ? '紅' : '黑') + '鬼牌'; if (c.sp) return SP_BY[c.sp].zh; return ({ S: '♠', H: '♥', D: '♦', C: '♣' })[c.s] + RANK_ZH[c.r]; }
  function callZh(n) { return ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三'][n] || String(n); }

  var API = {
    SUITS: SUITS, RANK_ZH: RANK_ZH, SPECIALS: SPECIALS, RULES_DEF: RULES_DEF, PACE: PACE,
    mergeRules: mergeRules, deckSize: deckSize, setup: setup, flip: flip, slap: slap, close: close,
    view: view, finish: finish, results: results, census: census, label: label, callZh: callZh, triggerOf: triggerOf
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.HPEngine = API;
})(typeof window !== 'undefined' ? window : this);

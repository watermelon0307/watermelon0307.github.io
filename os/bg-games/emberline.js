/* 餘溫・桌遊俱樂部 — 原創手牌競技卡牌「餘燼接龍 EMBERLINE」（os/bg-games/emberline.js）
 * 一般 <script>：載入時向 BG.games 登錄、向 BGAI.policy 登錄策略；Node 可以 require（module.exports = { adapter, entry, ai, deck }）。
 *
 * 世界觀：冬夜的爐邊，大家輪流把手上的「燈」接到桌心那盞燈上；最先把手上的燈全部點完的人贏。
 * 四種燈色：琥珀（爐火）、苔綠（窗台的葉子）、霧藍（窗外的霧）、薔薇（桌上的花）。
 * 一副 58 張（每張的 id 在洗牌之後才編，所以 id 本身查不出牌面）：
 *   每色 0–9 各一張（40）＋每色三張功能牌（12）：熄燈（下一位跳過）、回風（轉向；兩人局等於熄燈）、添柴（下一位抽兩張並跳過）
 *   ＋換燭 ×4（任何時候都能出，指定新的燈色）＋燎原 ×2（指定燈色，下一位抽四張並跳過；只有手上沒有目前燈色的牌時才能出）。
 * 一回合：出一張「同色」或「同數字／同種功能」的牌，或抽一張。抽到的牌能出的話可以馬上出，也可以留著結束回合。
 * 牌庫抽完就把棄牌堆（留最上面那張）洗回去；連洗都沒得洗時抽牌變成略過，所有人連續略過就結束，手牌點數最少的人贏。
 * 手上剩一張時自動公告「最後一盞」（不用喊，也不會被罰）。
 *
 * 隱藏資訊：手牌只在那個席位的 private；別人只知道張數。公開的牌面（桌心、出牌事件）不帶 id。
 *   發牌與抽牌事件只發給本人（'seat:<id>'）；洗牌順序只有上帝視角（'god'）。secrets() 給 audit.leaks 檢查用。
 */
(function (root) {
  'use strict';

  var SCRIPT = (root.document && root.document.currentScript && root.document.currentScript.src) || '';
  var COLORS = ['amber', 'moss', 'mist', 'rose'];
  var COLOR_ZH = { amber: '琥珀', moss: '苔綠', mist: '霧藍', rose: '薔薇' };
  var KIND_ZH = { num: '', skip: '熄燈', rev: '回風', draw2: '添柴', wild: '換燭', wild4: '燎原' };
  var HAND = 7, TURN_CAP = 420;

  /** 一副牌的牌面（還沒有 id，順序固定） */
  function faces() {
    var out = [];
    COLORS.forEach(function (c) {
      for (var n = 0; n <= 9; n++) out.push({ c: c, k: 'num', n: n });
      out.push({ c: c, k: 'skip', n: -1 }, { c: c, k: 'rev', n: -1 }, { c: c, k: 'draw2', n: -1 });
    });
    for (var i = 0; i < 4; i++) out.push({ c: null, k: 'wild', n: -1 });
    out.push({ c: null, k: 'wild4', n: -1 }, { c: null, k: 'wild4', n: -1 });
    return out;
  }
  function faceOf(card) { return { c: card.c, k: card.k, n: card.n }; }
  function nameOf(card) {
    if (!card) return '';
    if (card.k === 'num') return COLOR_ZH[card.c] + '・' + card.n;
    if (card.k === 'wild' || card.k === 'wild4') return KIND_ZH[card.k];
    return COLOR_ZH[card.c] + '・' + KIND_ZH[card.k];
  }
  function points(card) { return card.k === 'num' ? card.n : (card.k === 'wild' || card.k === 'wild4') ? 20 : 10; }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function top(s) { return s.discard[s.discard.length - 1]; }
  function canPlay(s, hand, card) {
    var t = top(s);
    if (card.k === 'wild') return true;
    if (card.k === 'wild4') return !hand.some(function (x) { return x.id !== card.id && x.c === s.color; });
    if (card.c === s.color) return true;
    if (card.k === 'num') return t.k === 'num' && t.n === card.n;
    return card.k === t.k;
  }
  function nextIdx(s, from, steps) { var n = s.seats.length; return (((from + s.dir * steps) % n) + n) % n; }
  /** 抽 k 張給 seat；牌庫空了就洗棄牌堆。回傳實際抽到的牌 */
  function drawCards(s, seatId, k, ctx) {
    var got = [];
    for (var i = 0; i < k; i++) {
      if (!s.deck.length && s.discard.length > 1) {
        var keep = s.discard.pop();
        s.deck = ctx.rng.stream('deck').shuffle(s.discard.splice(0));
        s.discard = [keep]; s.reshuffles++;
        ctx.emit('DECK_RESHUFFLED', { deckCount: s.deck.length });
        ctx.emit('DECK_ORDER', { order: s.deck.map(function (d) { return d.id; }) }, 'god');
      }
      if (!s.deck.length) break;
      var card = s.deck.pop(); s.hands[seatId].push(card); got.push(card);
    }
    if (got.length) {
      ctx.emit('CARD_DRAWN', { cards: got.map(function (c) { return { id: c.id, c: c.c, k: c.k, n: c.n }; }) }, 'seat:' + seatId);
      ctx.emit('HAND_COUNT', { seatId: seatId, count: s.hands[seatId].length, drew: got.length, deckCount: s.deck.length });
    }
    return got;
  }
  function finish(s, winnerIds, reason) { s.over = true; s.winners = winnerIds; s.reason = reason; }
  function fewest(s) {
    var pts = s.seats.map(function (id) { return s.hands[id].reduce(function (a, c) { return a + points(c); }, 0); });
    var min = Math.min.apply(null, pts);
    return s.seats.filter(function (id, i) { return pts[i] === min; });
  }

  var adapter = {
    manifest: {
      id: 'emberline', name: '餘燼接龍', nameEn: 'EMBERLINE', category: 'card',
      minSeats: 2, maxSeats: 4, rulesVersion: 'emberline.v1', gameVersion: '1.0.0',
      actionTypes: ['PLAY_CARD', 'DRAW_CARD', 'END_TURN'], estMinutes: [8, 20], difficulty: 1,
      publicInfo: ['桌心的燈與燈色', '每個人的手牌張數', '牌庫張數', '出牌方向', '輪到誰'], privateInfo: ['自己的手牌'],
      voice: false, ai: true, aiLevel: 'L3', dice: 'none', secretTurns: false, maxActions: 600
    },
    setup: function (cfg, rng, emit) {
      var deck = rng.shuffle(faces()).map(function (f, i) { return { id: 'e' + pad2(i), c: f.c, k: f.k, n: f.n }; });
      var s = { seats: cfg.seats.map(function (x) { return x.seatId; }), hands: {}, deck: deck, discard: [], color: null, dir: 1, turn: 0,
        phase: 'play', drawn: null, passes: 0, turns: 0, reshuffles: 0, recent: [], over: false, winners: [], reason: '' };
      emit('DECK_ORDER', { order: deck.map(function (d) { return d.id; }) }, 'god');
      s.seats.forEach(function (id) {
        s.hands[id] = s.deck.splice(-HAND);
        emit('CARDS_DEALT', { cards: s.hands[id].map(function (c) { return { id: c.id, c: c.c, k: c.k, n: c.n }; }) }, 'seat:' + id);
        emit('HAND_COUNT', { seatId: id, count: HAND, drew: HAND, deckCount: s.deck.length });
      });
      // 第一盞燈：翻到功能牌就塞回牌庫底，直到翻出數字牌
      for (var guard = 0; guard < 80; guard++) { var c = s.deck.pop(); if (c.k === 'num') { s.discard.push(c); break; } s.deck.unshift(c); }
      s.color = top(s).c;
      emit('FIRST_LAMP', { card: faceOf(top(s)), color: s.color, deckCount: s.deck.length });
      return s;
    },
    current: function (s) { return s.over ? null : s.seats[s.turn]; },
    phase: function (s) { return s.over ? 'ENDED' : s.phase === 'drawn' ? 'DRAWN' : 'PLAY'; },
    legal: function (s, seatId) {
      if (s.over || s.seats[s.turn] !== seatId) return [];
      var hand = s.hands[seatId], out = [];
      var list = s.phase === 'drawn' ? hand.filter(function (c) { return c.id === s.drawn; }) : hand;
      list.forEach(function (card) {
        if (!canPlay(s, hand, card)) return;
        if (card.k === 'wild' || card.k === 'wild4') COLORS.forEach(function (col) {
          out.push({ legalActionId: 'play_' + card.id + '_' + col, type: 'PLAY_CARD', payload: { cardId: card.id, color: col }, label: '打出 ' + nameOf(card) + '（指定' + COLOR_ZH[col] + '）', target: { kind: 'card', id: card.id }, group: '出牌' });
        });
        else out.push({ legalActionId: 'play_' + card.id, type: 'PLAY_CARD', payload: { cardId: card.id }, label: '打出 ' + nameOf(card), target: { kind: 'card', id: card.id }, group: '出牌' });
      });
      if (s.phase === 'drawn') out.push({ legalActionId: 'keep', type: 'END_TURN', payload: {}, label: '留著這張，結束回合', isDefault: true, group: '結束回合' });
      else out.push({ legalActionId: 'draw', type: 'DRAW_CARD', payload: {}, label: s.deck.length || s.discard.length > 1 ? '抽一張牌' : '牌庫空了：略過', isDefault: true, target: { kind: 'zone', id: 'deck' }, group: '抽牌' });
      return out;
    },
    apply: function (s, a, ctx) {
      var me = a.seatId, hand = s.hands[me], n = s.seats.length;
      s.turns++;
      if (a.type === 'PLAY_CARD') {
        var at = -1; for (var i = 0; i < hand.length; i++) if (hand[i].id === a.payload.cardId) at = i;
        if (at < 0) throw new Error('NOT_IN_HAND');
        var card = hand.splice(at, 1)[0];
        s.discard.push(card); s.passes = 0; s.phase = 'play'; s.drawn = null;
        s.color = card.c || a.payload.color;
        s.recent.push({ seatId: me, c: card.c, k: card.k, n: card.n, color: s.color }); if (s.recent.length > 6) s.recent.shift();
        ctx.emit('CARD_PLAYED', { seatId: me, card: faceOf(card), color: s.color, handCount: hand.length, name: nameOf(card) });
        if (!hand.length) { finish(s, [me], 'HAND_EMPTY'); return; }
        if (hand.length === 1) ctx.emit('LAST_EMBER', { seatId: me });
        var skip = 0, victim = null, extra = 0;
        if (card.k === 'skip') skip = 1;
        if (card.k === 'rev') { if (n === 2) skip = 1; else { s.dir = -s.dir; ctx.emit('DIRECTION_CHANGED', { dir: s.dir }); } }
        if (card.k === 'draw2') { skip = 1; extra = 2; }
        if (card.k === 'wild4') { skip = 1; extra = 4; }
        if (card.k === 'wild' || card.k === 'wild4') ctx.emit('COLOR_CHOSEN', { seatId: me, color: s.color });
        if (skip) {
          victim = s.seats[nextIdx(s, s.turn, 1)];
          if (extra) drawCards(s, victim, extra, ctx);
          ctx.emit('TURN_SKIPPED', { seatId: victim, by: card.k, drew: extra });
        }
        s.turn = nextIdx(s, s.turn, 1 + skip);
      } else if (a.type === 'DRAW_CARD') {
        var got = drawCards(s, me, 1, ctx);
        if (!got.length) {
          s.passes++;
          ctx.emit('TURN_PASSED', { seatId: me, reason: 'DECK_EMPTY' });
          if (s.passes >= n) { finish(s, fewest(s), 'STALEMATE_FEWEST'); return; }
          s.turn = nextIdx(s, s.turn, 1);
        } else {
          s.passes = 0;
          if (canPlay(s, hand, got[0])) { s.phase = 'drawn'; s.drawn = got[0].id; }
          else s.turn = nextIdx(s, s.turn, 1);
        }
      } else if (a.type === 'END_TURN') {
        s.phase = 'play'; s.drawn = null;
        s.turn = nextIdx(s, s.turn, 1);
      }
      if (!s.over && s.turns >= TURN_CAP) { finish(s, fewest(s), 'TIME_UP'); ctx.emit('TIME_UP', { turns: s.turns }); }
    },
    view: function (s, viewer) {
      var hc = {};
      s.seats.forEach(function (id) { hc[id] = s.hands[id].length; });
      var pub = {
        top: faceOf(top(s)), color: s.color, dir: s.dir, deckCount: s.deck.length, discardCount: s.discard.length,
        handCounts: hc, order: s.seats.slice(), toMove: s.over ? null : s.seats[s.turn], phase: s.over ? 'ENDED' : s.phase,
        lastEmber: s.seats.filter(function (id) { return s.hands[id].length === 1; }), recent: s.recent.slice(), turns: s.turns
      };
      if (s.over) { pub.revealed = {}; s.seats.forEach(function (id) { pub.revealed[id] = s.hands[id].map(faceOf); }); }
      var out = { public: pub };
      if (viewer === 'god') out.private = { hands: JSON.parse(JSON.stringify(s.hands)), deck: s.deck.map(function (d) { return d.id; }) };
      else if (s.hands[viewer]) out.private = { hand: s.hands[viewer].map(function (c) { return { id: c.id, c: c.c, k: c.k, n: c.n }; }), drawn: s.phase === 'drawn' && s.seats[s.turn] === viewer ? s.drawn : null };
      return out;
    },
    isOver: function (s) { return !!s.over; },
    result: function (s) {
      var sc = {}, pts = {};
      s.seats.forEach(function (id) { pts[id] = s.hands[id].reduce(function (a, c) { return a + points(c); }, 0); });
      s.seats.forEach(function (id) {
        if (s.winners.indexOf(id) >= 0 && s.reason === 'HAND_EMPTY') sc[id] = s.seats.reduce(function (a, o) { return o === id ? a : a + pts[o]; }, 0);
        else sc[id] = -pts[id];
      });
      return { winners: s.winners.slice(), scores: sc, reason: s.reason || 'HAND_EMPTY' };
    },
    /** 這個觀看者不該看到的字串：別人手上的牌與牌庫裡每張牌的 id（帶引號，整個字串相等才算） */
    secrets: function (s, viewer) {
      var out = [];
      s.seats.forEach(function (id) { if (id !== viewer) s.hands[id].forEach(function (c) { out.push('"' + c.id + '"', 'play_' + c.id); }); });
      s.deck.forEach(function (c) { out.push('"' + c.id + '"', 'play_' + c.id); });
      return out;
    }
  };

  // ═══════════════════ 機器人 ═══════════════════
  var LEVELS = {
    easy: { err: 0.25, holdWild: 0, attack: 0.2, drawAnyway: 0.12 },
    normal: { err: 0.08, holdWild: 0.6, attack: 0.6, drawAnyway: 0 },
    hard: { err: 0.03, holdWild: 0.85, attack: 0.9, drawAnyway: 0 },
    expert: { err: 0, holdWild: 1, attack: 1, drawAnyway: 0 }
  };
  function choose(obs, actions, level, rng, lean) {
    lean = lean || {};
    var L = LEVELS[level] || LEVELS.normal, pub = obs.public, hand = (obs.private && obs.private.hand) || [];
    var me = obs.viewer, order = pub.order, i = order.indexOf(me), n = order.length;
    var next = order[(((i + pub.dir) % n) + n) % n], nextCount = pub.handCounts[next];
    var danger = Math.min.apply(null, order.filter(function (x) { return x !== me; }).map(function (x) { return pub.handCounts[x]; }));
    var byColor = {}; hand.forEach(function (c) { if (c.c) byColor[c.c] = (byColor[c.c] || 0) + 1 + (c.k === 'num' ? c.n / 20 : 0.3); });
    var bestColor = COLORS.slice().sort(function (a, b) { return (byColor[b] || 0) - (byColor[a] || 0) || COLORS.indexOf(a) - COLORS.indexOf(b); })[0];
    var cardOf = {}; hand.forEach(function (c) { cardOf[c.id] = c; });
    var plays = actions.filter(function (a) { return a.type === 'PLAY_CARD'; });
    var scored = actions.map(function (a) {
      var v;
      if (a.type !== 'PLAY_CARD') v = a.type === 'END_TURN' ? 0.5 : (plays.length ? -5 : 0);
      else {
        var c = cardOf[a.payload.cardId] || { k: 'num', n: 0 };
        v = 10 + (c.k === 'num' ? c.n * 0.3 : 2);                                     // 先把點數大的燈點掉
        if (c.k === 'wild' || c.k === 'wild4') { v -= 6 * L.holdWild * (danger > 2 ? 1 : 0.2); if (a.payload.color === bestColor) v += 3; else v -= 2; }
        if (c.c && (byColor[c.c] || 0) > 1.5) v += 1.5;                               // 留著能接下去的顏色
        var hits = c.k === 'skip' || c.k === 'draw2' || c.k === 'wild4' || (c.k === 'rev' && n === 2);
        if (hits) v += (nextCount <= 2 ? 8 : nextCount <= 4 ? 2 : -0.5) * L.attack * (1 + (lean.compete || 0) * 0.5) - (lean.coop || 0) * 2;
        if (c.k === 'draw2' || c.k === 'wild4') v += (lean.risk || 0) * 1.5;
      }
      return { a: a, v: v };
    });
    scored.sort(function (x, y) { return y.v - x.v || (x.a.legalActionId < y.a.legalActionId ? -1 : 1); });
    var pick = scored[0];
    var err = Math.min(0.6, L.err * (lean.err || 1));
    if (scored.length > 1 && rng() < err) pick = scored[1 + Math.floor(rng() * (scored.length - 1))];
    if (L.drawAnyway && plays.length && rng() < L.drawAnyway) { var d = scored.filter(function (x) { return x.a.type === 'DRAW_CARD'; })[0]; if (d) pick = d; }
    return { legalActionId: pick.a.legalActionId, ranked: scored.slice(0, 4).map(function (x) { return x.a.legalActionId; }), weight: plays.length > 2 ? 0.5 : 0.25 };
  }
  function policy(obs, actions, ctx) {
    if (!obs || !obs.public || !actions.length) return null;
    return choose(obs, actions, (ctx.profile && ctx.profile.diff) || ctx.difficulty || 'normal', ctx.rng, ctx.persona && ctx.persona.lean);
  }
  var ai = { choose: choose, policy: policy, LEVELS: LEVELS };

  // ═══════════════════ 登錄 ═══════════════════
  function viewUrl() { try { return new URL('cards-view.js', SCRIPT || (root.location && root.location.href) || '').href; } catch (e) { return './bg-games/cards-view.js'; } }
  var def = {
    manifest: adapter.manifest, adapter: adapter, source: 'native',
    options: [], seatNames: ['一號座', '二號座', '三號座', '四號座'],
    blurb: '冬夜爐邊的接燈遊戲：同色或同數字就能接上，最先把手上的燈點完的人贏。',
    rules: [
      { title: '接燈', text: '出一張和桌心那盞燈「同色」或「同數字／同一種功能」的牌；接不上就抽一張，抽到能接的可以馬上出。' },
      { title: '功能牌', text: '熄燈：下一位跳過。回風：出牌方向反轉（兩人局等於熄燈）。添柴：下一位抽兩張並跳過。' },
      { title: '換燭與燎原', text: '換燭隨時能出，並指定新的燈色。燎原也指定燈色，下一位抽四張並跳過——但只有手上沒有目前燈色的牌時才能出。' },
      { title: '結束', text: '最先出完手牌的人贏，得到其他人手上的點數（數字＝面值、功能牌 10、換燭與燎原 20）。牌都抽光、大家都接不上時，點數最少的人贏。' },
      { title: '看得到什麼', text: '你只看得到自己的手牌；別人的手牌只有張數。終局時才全部翻開。' }
    ],
    mountTable: function (container, port, ctx) {
      return import(viewUrl()).then(function (m) { return m.mount(container, port, Object.assign({}, ctx, { game: 'emberline' })); });
    },
    extra: { ai: ai, perspective: 'table', COLORS: COLORS, COLOR_ZH: COLOR_ZH, KIND_ZH: KIND_ZH, nameOf: nameOf }
  };
  var entry = null, BG = root.BG || null;
  if (BG && BG.games) { try { entry = BG.games.register(def); } catch (e) { if (root.console) root.console.error('[emberline] 登錄失敗', e); } }
  if (root.BGAI && root.BGAI.policy) root.BGAI.policy.register('emberline', policy);

  var API = { adapter: adapter, entry: entry, def: def, ai: ai, faces: faces, nameOf: nameOf, COLORS: COLORS, COLOR_ZH: COLOR_ZH, KIND_ZH: KIND_ZH, points: points };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

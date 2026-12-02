/* 對局核心（os/bg-engine.js）的測試。node tools/boardgame-test/run.js engine
 *
 * 這裡的四個小遊戲只是測試用的轉接器（正式的五子棋、黑白棋在 os/bg-games/，由遊戲建置者寫）：
 *   Line   ：N 連線（預設 9×9、五連）。公開資訊、輪流下。
 *   Hands  ：手牌配對（40 張不重複的牌、手牌是私人的、牌庫順序誰都看不到；可以開「洗回棄牌堆」用到對局中的亂數）。
 *   Bid    ：同時出價（兩位同時行動、數字輸入、多選輸入、具名亂數流擲骰）。
 *   Night  ：暗中行動（secretTurns：誰在行動也是秘密）。
 * 另外有幾個故意寫壞的轉接器，用來確認核心擋得住。
 */
'use strict';

module.exports = function (t) {
  const E = t.load('os/bg-engine.js');
  const clone = E.clone, canon = E.canon;

  // ───────────────────────── 測試用轉接器 ─────────────────────────
  const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
  function runLen(cells, n, r, c, v) {
    let best = 0, line = null;
    for (const [dr, dc] of DIRS) {
      const pts = [[r, c]];
      for (const sg of [1, -1]) { let y = r + dr * sg, x = c + dc * sg; while (y >= 0 && y < n && x >= 0 && x < n && cells[y * n + x] === v) { pts.push([y, x]); y += dr * sg; x += dc * sg; } }
      if (pts.length > best) { best = pts.length; line = pts; }
    }
    return { best, line };
  }
  const Line = {
    manifest: { id: 'test-line', name: '連線（測試）', category: 'abstract', minSeats: 2, maxSeats: 2, rulesVersion: 'line.v1', actionTypes: ['PLACE'], publicInfo: ['棋盤'], privateInfo: [], ai: true, aiLevel: 'L3', maxActions: 400 },
    setup(cfg) { const n = cfg.options.size || 9; return { n, need: cfg.options.need || 5, cells: new Array(n * n).fill(0), seats: cfg.seats.map((s) => s.seatId), turn: 0, moves: 0, over: false, winner: null, line: null }; },
    current: (s) => (s.over ? null : s.seats[s.turn]),
    phase: (s) => (s.over ? 'ended' : 'play'),
    legal(s) {
      const out = [];
      for (let i = 0; i < s.cells.length; i++) if (!s.cells[i]) { const r = Math.floor(i / s.n), c = i % s.n; out.push({ legalActionId: 'place_' + r + '_' + c, type: 'PLACE', payload: { row: r, col: c }, label: '落子 ' + (r + 1) + '-' + (c + 1), target: { kind: 'cell', id: r + '_' + c } }); }
      return out;
    },
    apply(s, a, ctx) {
      const { row, col } = a.payload, v = s.turn + 1;
      s.cells[row * s.n + col] = v; s.moves++;
      ctx.emit('STONE_PLACED', { seatId: a.seatId, row, col, color: v });
      const w = runLen(s.cells, s.n, row, col, v);
      if (w.best >= s.need) { s.over = true; s.winner = a.seatId; s.line = w.line; } else if (s.moves === s.n * s.n) s.over = true; else s.turn ^= 1;
    },
    view(s) { return { public: { size: s.n, cells: s.cells.join(''), moves: s.moves, line: s.line } }; },
    isOver: (s) => s.over,
    result(s) { const sc = {}; s.seats.forEach((id) => { sc[id] = s.winner ? (id === s.winner ? 1 : 0) : 0.5; }); return { winners: s.winner ? [s.winner] : [], scores: sc, reason: s.winner ? 'LINE' : 'BOARD_FULL' }; }
  };
  // 機器人只看得到觀測與合法行動；用自己的亂數流
  function lineBot(obs, actions, rnd) {
    const n = obs.public.size, cells = obs.public.cells.split('').map(Number), me = obs.public.moves % 2 === 0 ? 1 : 2, W = [0, 1, 10, 100, 1000, 100000];
    let best = null, bv = -1;
    actions.forEach((a) => { const { row, col } = a.payload; const v = W[Math.min(5, runLen(cells, n, row, col, me).best)] * 1.1 + W[Math.min(5, runLen(cells, n, row, col, 3 - me).best)] + rnd() * 0.5; if (v > bv) { bv = v; best = a; } });
    return rnd() < 0.08 ? actions[rnd.int(actions.length)] : best;
  }

  function makeHands(leak) {
    return {
      manifest: { id: leak ? 'test-hands-' + leak : 'test-hands', name: '手牌配對（測試）', category: 'card', minSeats: 2, maxSeats: 4, rulesVersion: 'hands.v1', actionTypes: ['PLAY_CARD', 'DRAW_CARD'], publicInfo: ['桌面最上面那張', '每個人剩幾張'], privateInfo: ['自己的手牌'], ai: true, maxActions: 600 },
      setup(cfg, rng, emit) {
        const faces = []; for (const c of 'RGBY') for (let k = 0; k < 10; k++) faces.push(c + k);
        rng.shuffle(faces);
        const deck = faces.map((f, i) => ({ id: 'c' + ('0' + i).slice(-2), face: f }));
        const s = { seats: cfg.seats.map((x) => x.seatId), hands: {}, deck, discard: [], turn: 0, passes: 0, over: false, winners: [], reshuffle: !!cfg.options.reshuffle };
        emit('DECK_SHUFFLED', { order: deck.map((d) => d.id + ':' + d.face) }, 'god');
        s.seats.forEach((id) => { s.hands[id] = s.deck.splice(-5); emit('CARDS_DEALT', { cards: clone(s.hands[id]) }, 'seat:' + id); emit('HAND_COUNT', { seatId: id, count: 5 }); });
        s.discard.push(s.deck.pop()); emit('TOP_CARD', { card: clone(s.discard[0]) });
        return s;
      },
      current: (s) => (s.over ? null : s.seats[s.turn]),
      legal(s, seat) {
        const top = s.discard[s.discard.length - 1].face;
        const out = s.hands[seat].filter((c) => c.face[0] === top[0] || c.face.slice(1) === top.slice(1)).map((c) => ({ legalActionId: 'play_' + c.id, type: 'PLAY_CARD', payload: { cardId: c.id }, label: '打出 ' + c.face }));
        out.push({ legalActionId: 'draw', type: 'DRAW_CARD', payload: {}, label: '抽一張', isDefault: true });
        return out;
      },
      apply(s, a, ctx) {
        const hand = s.hands[a.seatId], seat = a.seatId;
        if (a.type === 'PLAY_CARD') {
          const card = hand.splice(hand.findIndex((c) => c.id === a.payload.cardId), 1)[0];
          s.discard.push(card); s.passes = 0;
          ctx.emit('CARD_PLAYED', { seatId: seat, card: clone(card), handCount: hand.length });
          if (!hand.length) { s.over = true; s.winners = [seat]; return; }
        } else {
          if (!s.deck.length && s.reshuffle && s.discard.length > 1) {
            const top = s.discard.pop(); s.deck = ctx.rng.shuffle(s.discard.splice(0)); s.discard = [top];
            ctx.emit('DECK_RESHUFFLED', { deckCount: s.deck.length });
          }
          if (s.deck.length) {
            const card = s.deck.pop(); hand.push(card); s.passes = 0;
            ctx.emit('CARD_DRAWN', { card: clone(card) }, leak === 'event' ? 'public' : 'seat:' + seat);
            ctx.emit('HAND_COUNT', { seatId: seat, count: hand.length });
          } else {
            s.passes++; ctx.emit('TURN_PASSED', { seatId: seat });
            if (s.passes >= s.seats.length) { s.over = true; const min = Math.min.apply(null, s.seats.map((id) => s.hands[id].length)); s.winners = s.seats.filter((id) => s.hands[id].length === min); return; }
          }
        }
        s.turn = (s.turn + 1) % s.seats.length;
      },
      view(s, viewer) {
        const hc = {}; s.seats.forEach((id) => { hc[id] = s.hands[id].length; });
        const v = { public: { top: s.discard[s.discard.length - 1], handCounts: hc, deckCount: s.deck.length } };
        if (leak === 'view') v.public.debugHands = s.hands;                       // 故意外洩：把所有手牌放進公開觀測
        if (s.over) v.public.revealed = s.hands;                                    // 終局照規則揭露
        if (viewer === 'god') v.private = { hands: s.hands, deck: s.deck };
        else if (s.hands[viewer]) v.private = { hand: s.hands[viewer] };
        return v;
      },
      isOver: (s) => s.over,
      result(s) { const sc = {}; s.seats.forEach((id) => { sc[id] = -s.hands[id].length; }); return { winners: s.winners, scores: sc, reason: s.passes >= s.seats.length ? 'FEWEST_CARDS' : 'HAND_EMPTY' }; }
    };
  }
  const Hands = makeHands('');
  // 有 secrets() 的版本：明確告訴稽核工具「這位觀看者不該看到哪些字」
  const HandsS = Object.assign({}, Hands, { manifest: Object.assign({}, Hands.manifest, { id: 'test-hands-s' }),
    secrets(s, viewer) { const out = []; s.deck.forEach((c) => out.push('"' + c.id + '"', '"' + c.face + '"', 'play_' + c.id)); s.seats.forEach((id) => { if (id !== viewer) s.hands[id].forEach((c) => out.push('"' + c.id + '"', '"' + c.face + '"', 'play_' + c.id)); }); return out; } });

  const Bid = {
    manifest: { id: 'test-bid', name: '同時出價（測試）', category: 'economy', minSeats: 2, maxSeats: 3, rulesVersion: 'bid.v1', actionTypes: ['BID', 'KEEP', 'ROLL'], dice: 'uniform', ai: true, maxActions: 200 },
    setup(cfg) { const ids = cfg.seats.map((s) => s.seatId), coin = {}; ids.forEach((id) => { coin[id] = 20; }); return { seats: ids, coin, round: 1, step: 'bid', bids: {}, dice: [], kept: [], roller: 0, score: Object.fromEntries(ids.map((id) => [id, 0])), over: false }; },
    current(s) { if (s.over) return null; if (s.step === 'bid') return s.seats.filter((id) => s.bids[id] === undefined); return s.seats[s.roller]; },
    phase: (s) => s.step,
    legal(s, seat) {
      if (s.step === 'bid') return [{ legalActionId: 'bid', type: 'BID', payload: { round: s.round }, label: '出價（0–' + s.coin[seat] + '）', input: { kind: 'int', min: 0, max: s.coin[seat], step: 1 } }];
      if (s.step === 'roll') return [{ legalActionId: 'roll', type: 'ROLL', payload: {}, label: '擲三顆骰子' }];
      return [{ legalActionId: 'keep', type: 'KEEP', payload: {}, label: '留下一到兩顆', input: { kind: 'pick', from: ['d0', 'd1', 'd2'], min: 1, max: 2 } }];
    },
    apply(s, a, ctx) {
      if (a.type === 'BID') {
        s.bids[a.seatId] = a.payload.value;
        ctx.emit('BID_PLACED', { seatId: a.seatId });                                  // 公開：誰出價了；金額是秘密
        ctx.emit('BID_SECRET', { value: a.payload.value }, 'seat:' + a.seatId);
        if (s.seats.every((id) => s.bids[id] !== undefined)) {
          let best = -1, win = 0; s.seats.forEach((id, i) => { if (s.bids[id] > best) { best = s.bids[id]; win = i; } });
          s.seats.forEach((id) => { s.coin[id] -= s.bids[id]; });
          ctx.emit('BIDS_REVEALED', { bids: clone(s.bids), winner: s.seats[win] });
          s.roller = win; s.step = 'roll'; s.bids = {};
        }
      } else if (a.type === 'ROLL') {
        const d = ctx.rng.stream('dice');                                             // 具名亂數流：骰子自己一條
        s.dice = [d.roll(6), d.roll(6), d.roll(6)]; s.step = 'keep';
        ctx.emit('DICE_ROLLED', { seatId: a.seatId, values: s.dice.slice() });
      } else {
        let sum = 0; a.payload.picked.forEach((k) => { sum += s.dice[+k.slice(1)]; });
        s.score[a.seatId] += sum; s.kept = a.payload.picked.slice();
        ctx.emit('DICE_KEPT', { seatId: a.seatId, picked: s.kept, sum });
        s.round++; s.step = 'bid';
        if (s.round > 3) s.over = true;
      }
    },
    view(s, viewer) { const v = { public: { round: s.round, step: s.step, coin: s.coin, score: s.score, dice: s.dice, waiting: s.seats.filter((id) => s.bids[id] === undefined) } }; if (viewer === 'god') v.private = { bids: s.bids }; else if (s.bids[viewer] !== undefined) v.private = { myBid: s.bids[viewer] }; return v; },
    isOver: (s) => s.over,
    result(s) { const top = Math.max.apply(null, s.seats.map((id) => s.score[id])); return { winners: s.seats.filter((id) => s.score[id] === top), scores: clone(s.score), reason: 'ROUNDS' }; }
  };

  const Night = {
    manifest: { id: 'test-night', name: '暗中行動（測試）', category: 'deduction', minSeats: 3, maxSeats: 3, rulesVersion: 'night.v1', actionTypes: ['POINT', 'VOTE'], secretTurns: true, privateInfo: ['身份'], maxActions: 50 },
    setup(cfg, rng) { const ids = cfg.seats.map((s) => s.seatId), wolf = ids[rng.int(ids.length)]; return { seats: ids, wolf, step: 'night', target: null, votes: {}, over: false, caught: false }; },
    current(s) { if (s.over) return null; return s.step === 'night' ? s.wolf : s.seats.filter((id) => s.votes[id] === undefined); },
    phase: (s) => s.step,
    legal(s, seat) { return s.seats.filter((id) => id !== seat).map((id) => ({ legalActionId: (s.step === 'night' ? 'point_' : 'vote_') + id, type: s.step === 'night' ? 'POINT' : 'VOTE', payload: { target: id }, label: (s.step === 'night' ? '指向 ' : '投給 ') + id })); },
    apply(s, a, ctx) {
      if (a.type === 'POINT') { s.target = a.payload.target; s.step = 'day'; ctx.emit('NIGHT_OVER', {}); ctx.emit('WOLF_POINTED', { target: s.target }, 'god'); }
      else { s.votes[a.seatId] = a.payload.target; if (s.seats.every((id) => s.votes[id] !== undefined)) { const n = s.seats.filter((id) => s.votes[id] === s.wolf).length; s.caught = n >= 2; s.over = true; } }
    },
    view(s, viewer) { const v = { public: { step: s.step } }; if (s.over) v.public.wolf = s.wolf; if (viewer === 'god') v.private = { wolf: s.wolf }; else if (viewer !== 'spectator') v.private = { role: viewer === s.wolf ? 'wolf-' + viewer : 'villager-' + viewer }; return v; },
    isOver: (s) => s.over,
    result(s) { const sc = {}; s.seats.forEach((id) => { sc[id] = (id === s.wolf) !== s.caught ? 1 : 0; }); return { winners: s.seats.filter((id) => sc[id] === 1), scores: sc, reason: s.caught ? 'WOLF_CAUGHT' : 'WOLF_ESCAPED' }; }
  };

  // 故意寫壞的規則：可以切換成各種出錯方式
  function makeFaulty() {
    return {
      manifest: { id: 'test-faulty', name: '壞掉的規則（測試）', category: 'workshop', minSeats: 1, maxSeats: 2, rulesVersion: 'f.v1', actionTypes: ['GO'], maxActions: 30 },
      setup(cfg) { return { seats: cfg.seats.map((s) => s.seatId), n: 0, turns: 0, junk: [], over: false }; },
      current: (s) => (s.over ? null : s.seats[0]),
      legal() { return ['ok', 'loop', 'flood', 'throw', 'half', 'stuck', 'rng', 'vis', 'nan'].map((k) => ({ legalActionId: k, type: 'GO', payload: { k }, label: k })); },
      apply(s, a, ctx) {
        const k = a.payload.k;
        s.n++; s.turns++; s.junk.push(k);                                              // 先改一點狀態，再出事——回滾要把這些也丟掉
        ctx.emit('STEP', { n: s.n });
        if (k === 'loop') { for (;;) { ctx.charge(1); s.junk.push('x'); } }            // 無限迴圈，只靠 charge 擋住
        if (k === 'flood') { for (let i = 0; i < 5000; i++) ctx.emit('SPAM', { i }); }
        if (k === 'throw') { ctx.rng(); ctx.rng.stream('dice')(); throw new Error('規則壞了'); }
        if (k === 'half') { s.n += 100; ctx.rng(); throw new E.BudgetError('RULE_REENTRY'); }
        if (k === 'stuck') { s.seats = []; }                                           // 行動之後沒有人可以行動
        if (k === 'rng') { s.n += ctx.rng.int(1000); }
        if (k === 'vis') { ctx.emit('X', {}, 'seat:nobody'); }
        if (k === 'nan') { const a2 = {}; a2.self = a2; s.loop = a2; }                 // 不是純 JSON
        if (s.turns >= 20) s.over = true;
      },
      view(s) { return { public: { n: s.n } }; },
      isOver: (s) => s.over,
      result(s) { return { winners: [], scores: {}, reason: 'DONE' }; }
    };
  }

  // ───────────────────────── 小工具 ─────────────────────────
  const seats2 = (extra) => E.seats(2, extra);
  function lineMatch(seed, opt) { return E.create(Line, Object.assign({ matchId: 'line_' + seed, seed, seats: [{ seatId: 'black', name: '黑', controller: 'human', ownerId: 'user' }, { seatId: 'white', name: '白', controller: 'bot' }], options: { size: 9 } }, opt || {})); }
  function selfPlay(m, bot, upto) {
    let n = 0; const ports = {}, rnds = {};
    while (!m.isOver() && (upto == null || n < upto)) {
      const cur = m.observe('spectator').current, seat = cur[0];
      ports[seat] = ports[seat] && ports[seat].valid() ? ports[seat] : m.port(seat); rnds[seat] = rnds[seat] || m.rng.bot(seat);
      const acts = ports[seat].legal().actions, la = bot ? bot(ports[seat].observe(), acts, rnds[seat]) : acts[rnds[seat].int(acts.length)];
      const r = ports[seat].act(la);
      if (!r.accepted) throw new Error('機器人的行動被拒絕：' + r.code + ' ' + (r.detail || ''));
      n++;
    }
    return m;
  }
  let aid = 0;
  const env = (m, seat, la, over) => Object.assign({ actionId: 'act_' + (++aid), legalActionId: la.legalActionId, type: la.type, payload: la.payload, expectedStateVersion: m.stateVersion(), leaseId: m.host.lease(seat) }, over || {});

  // ───────────────────────── manifest 與建立 ─────────────────────────
  t.section('manifest 與建立對局');
  t.eq(E.CODES.slice().sort(), ['BUDGET_EXCEEDED', 'ILLEGAL_ACTION', 'INVALID_PAYLOAD', 'MATCH_ENDED', 'STALE_STATE', 'UNAUTHORIZED', 'WRONG_TURN'], '結果碼剛好七個');
  {
    const m = E.manifest(Line.manifest);
    t.ok(m.id === 'test-line' && m.sdkVersion === E.SDK && m.gameVersion === '1.0.0' && m.aiLevel === 'L3' && m.dice === 'none' && m.voice === false, 'manifest 補齊預設值');
    t.throws(() => E.manifest({ id: 'x', name: 'x', minSeats: 2, maxSeats: 1, rulesVersion: 'v', actionTypes: ['A'] }), 'MANIFEST', '人數範圍顛倒');
    t.throws(() => E.manifest({ id: 'x', name: 'x', minSeats: 1, maxSeats: 17, rulesVersion: 'v', actionTypes: ['A'] }), 'MANIFEST', '超過 16 席');
    t.throws(() => E.manifest({ id: 'x', name: 'x', minSeats: 1, maxSeats: 2, actionTypes: ['A'] }), 'MANIFEST', '沒有規則版本');
    t.throws(() => E.manifest({ id: 'x', name: 'x', minSeats: 1, maxSeats: 2, rulesVersion: 'v', actionTypes: [] }), 'MANIFEST', '沒有行動種類');
    t.throws(() => E.manifest({ id: 'a b', name: 'x', minSeats: 1, maxSeats: 2, rulesVersion: 'v', actionTypes: ['A'] }), 'MANIFEST', 'id 有空白');
    t.throws(() => E.create(Line, { seed: 1, seats: E.seats(3) }), 'SEAT_COUNT', '五子棋不能三個人');
    t.throws(() => E.create(Line, { seed: 1, seats: E.seats(1) }), 'SEAT_COUNT', '五子棋不能一個人');
    t.throws(() => E.create(Line, { seed: 1, seats: [{ seatId: 'a' }, { seatId: 'a' }] }), 'CONFIG', '席位 id 重複');
    t.throws(() => E.create(Line, { seed: 1, seats: [{ seatId: 'god' }, { seatId: 'b' }] }), 'CONFIG', '席位不能叫 god');
    t.throws(() => E.create({ manifest: Line.manifest }, { seed: 1, seats: seats2() }), 'ADAPTER', '轉接器不完整');
    const a = lineMatch(5), o = a.observe('black');
    t.ok(o.stateVersion === 1 && o.eventSeq === 2 && o.current.join() === 'black' && o.over === false && o.viewer === 'black' && o.gameId === 'test-line', '開局觀測');
    t.ok(o.seats.length === 2 && o.seats[0].name === '黑' && o.seats[0].ownerId === undefined && o.seats[1].controller === 'bot', '席位資料是公開的，但不含擁有者');
    t.eq(a.eventsFor('spectator', 0).map((e) => e.type), ['MATCH_STARTED', 'TURN_STARTED'], '開局事件');
    t.ok(a.observe('nobody').viewer === 'spectator' && a.observe('god').viewer === 'spectator', '不認得的觀看者與 god 一律當觀戰者');
    t.ok(lineMatch(5).host.hash() === a.host.hash() && lineMatch(6).host.hash() !== a.host.hash(), '同種子同狀態、不同種子不同狀態');
    t.ok(E.create(Hands, { seed: 'abc', seats: E.seats(3) }).host.hash() === E.create(Hands, { seed: 'abc', seats: E.seats(3) }).host.hash(), '字串種子也可重現');
  }

  // ───────────────────────── 完整對局（QA-15）與重播（QA-21） ─────────────────────────
  t.section('完整對局與固定種子重播');
  {
    let wins = 0, draws = 0, total = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const m = selfPlay(lineMatch(seed), lineBot), r = m.result(), o = m.observe('spectator');
      t.ok(r.over && o.over && o.current.length === 0, 'QA-15 走到終局');
      t.ok(o.public.moves === m.host.counts().accepted, 'QA-15 棋子數＝被接受的行動數');
      total += o.public.moves;
      if (r.winners.length) { wins++; t.ok(o.public.line.length >= 5, 'QA-15 贏的那條線真的在棋盤上'); } else { draws++; t.ok(o.public.moves === 81, 'QA-15 棋盤下滿才會和局'); }
      t.ok(o.result && o.result.reason === r.reason && r.seed === seed && /^[0-9a-f]{16}$/.test(r.resultHash), '結束後觀測帶結果；結果帶種子與雜湊');
      if (seed <= 25) {
        const m2 = E.replay(Line, m.host.log());
        t.ok(m2.host.hash() === m.host.hash() && m2.result().resultHash === r.resultHash, 'QA-21 重播得到同樣的狀態與 resultHash');
        t.ok(selfPlay(lineMatch(seed), lineBot).result().resultHash === r.resultHash, 'QA-21 同種子＋同機器人＝同一局');
        t.ok(E.verify(Line, m.host.log(), r.resultHash).ok && !E.verify(Line, m.host.log(), '0000000000000000').ok, 'verify 認得對與錯的雜湊');
      }
    }
    t.note('連線：60 局，勝 ' + wins + '、和 ' + draws + '，平均 ' + (total / 60).toFixed(1) + ' 手');
    // 小棋盤下滿＝和局
    const d = E.create(Line, { seed: 3, seats: seats2(), options: { size: 3, need: 5 } });
    selfPlay(d);
    t.ok(d.result().winners.length === 0 && d.result().reason === 'BOARD_FULL' && d.result().scores.s1 === 0.5, '下滿沒有連線＝和局');
    // resultHash 不含 actionId、租約、暫停、接管
    const a = lineMatch(77), b = lineMatch(77);
    const pa = a.port('black');
    for (let i = 0; i < 400 && !a.isOver(); i++) {
      const seat = a.observe('spectator').current[0], acts = a.legal(seat).actions, la = lineBot(a.observe(seat), acts, E.rng(i));
      a.execute(seat, env(a, seat, la, { actionId: 'weird-' + i }));
      if (i === 3) { b.host.pause(); b.host.resume(); b.setController('black', 'bot', 'user'); }
      b.execute(seat, env(b, seat, la));
    }
    t.ok(a.isOver() && b.isOver() && a.result().resultHash === b.result().resultHash, 'resultHash 不受 actionId、暫停、接管影響');
    t.ok(a.host.hash() !== b.host.hash(), '但狀態雜湊含版本與租約，所以不同');
    t.ok(pa.valid(), '沒被接管的把手仍然有效');
    t.ok(E.replay(Line, b.host.log()).host.hash() === b.host.hash(), 'QA-21 含暫停與接管的紀錄也能重播');
    // 改一步就不是同一局
    const log = a.host.log(); const bad = clone(log); bad.entries[2].env.legalActionId = 'place_8_8'; bad.entries[2].env.payload = { row: 8, col: 8 };
    const v = E.verify(Line, bad, a.result().resultHash);
    t.ok(!v.ok, '竄改過的紀錄驗不過（' + (v.error || 'hash 不同') + '）');
    t.throws(() => E.replay(Object.assign({}, Line, { manifest: Object.assign({}, Line.manifest, { rulesVersion: 'line.v2' }) }), log), 'LOG_VERSION_MISMATCH', '規則版本不同的紀錄不重播');
    const half = E.replay(Line, log, { upto: 10 });
    t.ok(half.host.counts().accepted === 10 && !half.isOver(), 'replay upto：定位到第 10 手');
  }

  // ───────────────────────── 冪等（QA-16） ─────────────────────────
  t.section('重送與冪等');
  {
    const m = selfPlay(lineMatch(7), lineBot, 6), seat = m.observe('spectator').current[0], la = m.legal(seat).actions[0], e = env(m, seat, la), h0 = m.host.hash();
    const r1 = m.execute(seat, e), h1 = m.host.hash(), r2 = m.execute(seat, clone(e));
    t.ok(r1.accepted && h1 !== h0, 'QA-16 第一次送出被接受');
    t.ok(!(r1 instanceof Promise) && typeof r1.then !== 'function', 'execute 是同步的');
    t.ok(canon(r1) === canon(r2) && m.host.hash() === h1, 'QA-16 重送回傳原結果，不重複執行');
    t.ok(r2.events.length === r1.events.length && r2.events.length >= 3, '重送的結果連事件都一樣');
    const r3 = m.execute(seat, Object.assign(clone(e), { legalActionId: 'place_8_8', payload: { row: 8, col: 8 } }));
    t.ok(!r3.accepted && r3.code === 'INVALID_PAYLOAD' && r3.detail === 'ACTION_ID_REUSED' && m.host.hash() === h1, 'QA-16 同 id 不同內容被拒絕');
    // 同一個 actionId 在另一個席位是另一把鍵
    const other = m.observe('spectator').current[0], la2 = m.legal(other).actions[0];
    t.ok(other !== seat && m.execute(other, env(m, other, la2, { actionId: e.actionId })).accepted, '冪等鍵的範圍是「席位＋actionId」');
    // 被拒絕的不會被記住：修正之後同一個 id 可以成功
    const s3 = m.observe('spectator').current[0], la3 = m.legal(s3).actions[0], stale = env(m, s3, la3, { actionId: 'retry-1', expectedStateVersion: m.stateVersion() - 1 });
    t.ok(m.execute(s3, stale).code === 'STALE_STATE' && m.execute(s3, Object.assign({}, stale, { expectedStateVersion: m.stateVersion() })).accepted, '被拒絕的行動不佔用 actionId');
    // 最後一手的重送：對局已經結束，仍然回原結果
    const done = selfPlay(lineMatch(9), lineBot), last = done.host.log().entries.filter((x) => x.k === 'A').pop();
    const again = done.execute(last.seat, last.env);
    t.ok(again.accepted && again.stateVersion === done.stateVersion() && again.events.some((x) => x.type === 'MATCH_COMPLETED'), '終局那一手重送，回原結果而不是 MATCH_ENDED');
    // 訂閱者在回呼裡馬上重送：已經查得到紀錄
    const m2 = lineMatch(12); let inner = null, calls = 0;
    const la4 = m2.legal('black').actions[40], e4 = env(m2, 'black', la4);
    const off = m2.subscribe('white', () => { calls++; if (calls === 1) inner = m2.execute('black', clone(e4)); });
    const r4 = m2.execute('black', e4); off();
    t.ok(r4.accepted && inner && canon(inner) === canon(r4) && m2.host.counts().accepted === 1, '提交時同步通知；回呼裡重送不會執行第二次');
  }

  // ───────────────────────── 過期狀態（QA-17）、輪次、非法（QA-22） ─────────────────────────
  t.section('過期狀態、輪次、非法行動不改任何東西');
  {
    const m = selfPlay(lineMatch(21), lineBot, 5), c = m.observe('spectator').current[0], o = c === 'black' ? 'white' : 'black';
    const h0 = m.host.hash(), v0 = m.stateVersion(), q0 = m.eventSeq(), res0 = canon(m.result()), any = m.legal(c).actions[0];
    const stale = m.execute(c, env(m, c, any, { expectedStateVersion: v0 - 1 }));
    t.ok(!stale.accepted && stale.code === 'STALE_STATE' && stale.stateVersion === v0 && stale.events.length === 0, 'QA-17 回 STALE_STATE，並告訴你現在的版本');
    t.ok(m.execute(o, env(m, o, any)).code === 'WRONG_TURN', '沒輪到 → WRONG_TURN');
    t.eq(m.legal(o).actions, [], '沒輪到的席位沒有合法行動');
    const occ = m.host.log().entries[0].env;
    t.ok(m.execute(c, env(m, c, { legalActionId: occ.legalActionId, type: 'PLACE', payload: occ.payload })).code === 'ILLEGAL_ACTION', 'QA-22 已經有子的格子 → ILLEGAL_ACTION');
    t.ok(m.execute(c, env(m, c, { legalActionId: 'place_99_99', type: 'PLACE', payload: { row: 99, col: 99 } })).code === 'ILLEGAL_ACTION', 'QA-22 棋盤外 → ILLEGAL_ACTION');
    t.ok(m.execute(c, env(m, c, any, { type: 'ROLL_DICE' })).code === 'INVALID_PAYLOAD', '沒登記的行動種類 → INVALID_PAYLOAD');
    t.ok(m.execute(c, env(m, c, any, { payload: { row: any.payload.row, col: any.payload.col, score: 999 } })).code === 'INVALID_PAYLOAD', 'payload 多塞東西 → INVALID_PAYLOAD');
    t.ok(m.execute(c, { actionId: 'x2' }).code === 'INVALID_PAYLOAD' && m.execute(c, null).code === 'INVALID_PAYLOAD' && m.execute(c, 'place_0_0').code === 'INVALID_PAYLOAD', '信封壞掉 → INVALID_PAYLOAD');
    t.ok(m.execute(c, env(m, c, any, { actionId: '' })).code === 'INVALID_PAYLOAD' && m.execute(c, env(m, c, any, { actionId: 'x'.repeat(200) })).code === 'INVALID_PAYLOAD', 'actionId 空的或太長');
    t.ok(m.execute('nobody', env(m, c, any)).code === 'UNAUTHORIZED', '不存在的席位 → UNAUTHORIZED');
    t.ok(m.execute(c, env(m, c, any, { leaseId: 'L1:forged' })).code === 'UNAUTHORIZED', '偽造租約 → UNAUTHORIZED');
    t.ok(m.execute(c, env(m, c, any, { leaseId: m.host.lease(o) })).code === 'UNAUTHORIZED', '拿別人的租約 → UNAUTHORIZED');
    // 檢查順序：租約先於版本先於輪次先於合法性
    t.ok(m.execute(o, env(m, o, any, { leaseId: 'bad', expectedStateVersion: 0 })).code === 'UNAUTHORIZED', '順序：租約最先');
    t.ok(m.execute(o, env(m, o, any, { expectedStateVersion: 0 })).code === 'STALE_STATE', '順序：版本先於輪次');
    t.ok(m.execute(o, env(m, o, { legalActionId: 'nope', type: 'PLACE', payload: {} })).code === 'WRONG_TURN', '順序：輪次先於合法性');
    // 亂送 600 個信封
    const fz = E.rng(99); let n = 0;
    for (let i = 0; i < 600; i++) {
      const junk = { actionId: 'fz' + i, legalActionId: ['place_' + (fz.int(6) + 9) + '_' + fz.int(20), 'win', 'draw', occ.legalActionId][fz.int(4)], type: ['PLACE', 'SELECT', 'END_TURN'][fz.int(3)],
        payload: fz() < 0.5 ? { row: fz.int(20) - 2, col: fz.int(20) - 2 } : { winner: c }, expectedStateVersion: v0 + (fz() < 0.2 ? -1 : 0), leaseId: fz() < 0.8 ? m.host.lease(c) : 'L9:forged' };
      const r = m.execute(fz() < 0.7 ? c : o, junk);
      if (!r.accepted && E.CODES.indexOf(r.code) >= 0) n++;
    }
    t.ok(n === 600, '亂送的信封全部被拒絕，而且結果碼都在七個之內（' + n + '/600）');
    t.ok(m.host.hash() === h0 && m.stateVersion() === v0 && m.eventSeq() === q0 && canon(m.result()) === res0, 'QA-22 被拒絕的行動不改狀態、版本、事件序號、結果');
    t.ok(m.eventsFor('spectator', q0).length === 0 && m.host.events(q0).length === 0, '被拒絕的行動不產生任何事件（沒有東西可以解說）');
    t.ok(m.host.counts().rejected >= 600, '拒絕次數另外記（稽核用），不進狀態雜湊');
    t.ok(m.execute(c, env(m, c, any)).accepted, 'QA-17 重新觀測之後成功');
    const done = selfPlay(lineMatch(3), lineBot);
    t.ok(done.execute('black', env(done, 'black', { legalActionId: 'place_0_0', type: 'PLACE', payload: { row: 0, col: 0 } })).code === 'MATCH_ENDED', '結束後 → MATCH_ENDED');
    t.eq(done.legal('black').actions, [], '結束後沒有合法行動');
  }

  // ───────────────────────── 租約與接管（QA-18） ─────────────────────────
  t.section('控制權租約');
  {
    const m = lineMatch(31), botPort = m.port('black'), v0 = m.stateVersion(), oldLease = m.host.lease('black');
    t.ok(m.setController('white', 'human', 'user').code === 'UNAUTHORIZED', 'QA-18 不能接管不是自己的席位');
    t.ok(m.setController('white', 'human', null).code === 'UNAUTHORIZED', '沒有擁有者的席位誰都不能接管');
    t.ok(m.setController('black', 'robot', 'user').code === 'INVALID_PAYLOAD' && m.setController('nobody', 'human', 'user').code === 'UNAUTHORIZED', '控制者或席位不對');
    t.ok(m.stateVersion() === v0, '失敗的接管不改版本');
    const tk = m.setController('black', 'bot', 'user');                                   // 交給託管
    t.ok(tk.ok && tk.leaseId !== oldLease && tk.stateVersion === v0 + 1 && m.host.lease('black') === tk.leaseId, 'QA-18 接管發新租約、版本加一');
    t.ok(m.observe('white').seats[0].controller === 'bot', '控制者的變更是公開的');
    t.ok(m.eventsFor('white', 0).some((e) => e.type === 'SEAT_CONTROL_CHANGED' && e.payload.seatId === 'black' && e.payload.leaseId === undefined), '事件不帶租約');
    // 舊把手（接管前建立的）一律被拒，就算帶最新版本
    botPort.legal();
    const late = botPort.act('place_4_4');
    t.ok(!botPort.valid() && late.code === 'UNAUTHORIZED', 'QA-18 舊租約的行動被拒絕（就算版本是新的）');
    t.ok(m.execute('black', { actionId: 'late2', legalActionId: 'place_4_4', expectedStateVersion: m.stateVersion(), leaseId: oldLease }).code === 'UNAUTHORIZED', 'QA-18 直接帶舊租約也一樣');
    const np = m.port('black'); np.legal();
    t.ok(np.valid() && np.act('place_4_4').accepted, 'QA-18 新租約可以行動');
    t.ok(m.host.counts().accepted === 1, '沒有重複落子');
    // 控制者設成 none：席位凍結
    const fr = m.setController('black', 'none', 'user');
    t.ok(fr.ok && m.execute('black', { actionId: 'z', legalActionId: 'place_0_0', expectedStateVersion: m.stateVersion(), leaseId: fr.leaseId }).code === 'UNAUTHORIZED', '控制者是 none 的席位不能行動');
    // 觀戰把手
    const sp = m.port(null);
    t.ok(sp.seatId === null && sp.viewer === 'spectator' && sp.legal().actions.length === 0 && sp.act('place_0_0').code === 'UNAUTHORIZED' && sp.observe().private === undefined, '觀戰把手不能行動、沒有私人資訊');
    t.throws(() => m.port('nobody'), 'UNKNOWN_SEAT', '不存在的席位拿不到把手');
    // 把手的版本語意：看到什麼版本就對什麼版本行動
    const m2 = lineMatch(32), pb = m2.port('black'), pw = m2.port('white');
    const seen = pb.legal();
    pb.act('place_0_0');
    t.ok(pb.act('place_0_1').code === 'STALE_STATE', '把手沒有重新 legal() 就再行動 → STALE_STATE（看的還是舊版本）');
    pw.legal(); pw.act('place_1_1');
    t.ok(pb.act('place_0_1', { stateVersion: seen.stateVersion }).code === 'STALE_STATE' && pb.act('place_0_1', { stateVersion: m2.stateVersion() }).accepted, '明確帶版本');
  }

  // ───────────────────────── 暫停、強制結束、行動上限 ─────────────────────────
  t.section('暫停／繼續、強制結束、行動上限');
  {
    const m = selfPlay(lineMatch(41), lineBot, 4), c = m.observe('spectator').current[0], p = m.port(c), v0 = m.stateVersion();
    const before = p.legal();
    const pz = m.host.pause();
    t.ok(pz.ok && pz.stateVersion === v0 + 1 && m.observe(c).paused === true && m.observe(c).current.length === 0, '暫停：版本加一、沒有人輪到');
    t.eq(p.legal().actions, [], '暫停中沒有合法行動');
    t.ok(p.act(before.actions[0], { stateVersion: m.stateVersion() }).code === 'WRONG_TURN' && p.act(before.actions[0], { stateVersion: m.stateVersion() }).detail === 'PAUSED', '暫停中行動 → WRONG_TURN（PAUSED）');
    t.ok(!m.host.pause().ok && m.stateVersion() === v0 + 1, '已經暫停再暫停，什麼都不變');
    const rs = m.host.resume();
    t.ok(rs.ok && rs.stateVersion === v0 + 2 && m.observe(c).current[0] === c, '繼續');
    t.ok(p.act(before.actions[0], { stateVersion: before.stateVersion }).code === 'STALE_STATE', '暫停前想好的那一步已經過期（要重新觀測）');
    t.ok(p.act(p.legal().actions[0]).accepted, '重新觀測後可以行動');
    t.eq(m.eventsFor('spectator', 0).filter((e) => /PAUSED|RESUMED/.test(e.type)).map((e) => e.type), ['MATCH_PAUSED', 'MATCH_RESUMED'], '暫停與繼續是公開事件');
    // 強制結束
    const e1 = m.host.end('ABANDONED');
    const r = m.result();
    t.ok(e1.ok && m.isOver() && r.winners.length === 0 && r.reason === 'ABANDONED' && r.forced === true && /^[0-9a-f]{16}$/.test(r.resultHash), '強制結束：沒有贏家、原因照寫');
    t.ok(!m.host.end('AGAIN').ok && p.act('place_0_0', { stateVersion: m.stateVersion() }).code === 'MATCH_ENDED', '結束之後不能再結束、不能行動');
    t.ok(E.replay(Line, m.host.log()).result().resultHash === r.resultHash, '強制結束也進紀錄，可以重播');
    // 行動上限
    const mb = E.create(Line, { seed: 5, seats: seats2(), options: { size: 9 }, budget: { maxActions: 3 } });
    selfPlay(mb, null, 3);
    const s = mb.observe('spectator').current[0], pp = mb.port(s), h = mb.host.hash();
    const rb = pp.act(pp.legal().actions[0]);
    t.ok(rb.code === 'BUDGET_EXCEEDED' && rb.detail === 'MAX_ACTIONS' && mb.host.hash() === h && !mb.isOver(), '超過行動上限 → BUDGET_EXCEEDED，對局不會自己結束');
    t.ok(mb.host.end('ACTION_CAP').ok && mb.result().reason === 'ACTION_CAP', '由主持端決定怎麼收場');
  }

  // ───────────────────────── 壞掉的規則：預算、例外、回滾 ─────────────────────────
  t.section('規則出錯時整個行動回滾');
  {
    const F = makeFaulty(), m = E.create(F, { seed: 8, seats: E.seats(1) }), p = m.port('s1');
    const go = (k) => { p.legal(); return p.act(k); };
    t.ok(go('ok').accepted && go('rng').accepted, '正常的行動');
    const h0 = m.host.hash(), snap0 = canon(m.host.snapshot().rng), v0 = m.stateVersion(), q0 = m.eventSeq(), n0 = m.observe('s1').public.n;
    const loop = go('loop');
    t.ok(loop.code === 'BUDGET_EXCEEDED' && loop.detail === 'STEP_CAP', 'A10 無限迴圈被步數上限擋下 → BUDGET_EXCEEDED');
    const flood = go('flood');
    t.ok(flood.code === 'BUDGET_EXCEEDED' && flood.detail === 'EVENT_CAP', 'A10 事件洪水被事件上限擋下');
    const half = go('half');
    t.ok(half.code === 'BUDGET_EXCEEDED' && half.detail === 'RULE_REENTRY', '規則自己丟 BudgetError，原因照帶');
    const thr = go('throw');
    t.ok(thr.code === 'ILLEGAL_ACTION' && /^ADAPTER_ERROR/.test(thr.detail), '規則丟例外 → 行動被拒，不會炸掉整頁');
    t.ok(/^ADAPTER_ERROR/.test(go('stuck').detail), '行動之後沒有人能行動 → 不提交');
    t.ok(/^ADAPTER_ERROR/.test(go('vis').detail), '事件可見性寫錯 → 不提交');
    t.ok(/^ADAPTER_ERROR/.test(go('nan').detail), '狀態不是純 JSON → 不提交');
    t.ok(m.host.hash() === h0 && m.stateVersion() === v0 && m.eventSeq() === q0 && m.observe('s1').public.n === n0, '以上全部：狀態、版本、事件序號都沒變');
    t.ok(canon(m.host.snapshot().rng) === snap0, '以上全部：亂數狀態也回到原點（抽過的不算）');
    t.ok(m.host.events(q0).length === 0, '沒有任何半套事件留下來');
    // 回滾之後的對局與「從來沒發生過」的對局完全一樣
    const twin = E.create(F, { seed: 8, seats: E.seats(1) }), tp = twin.port('s1');
    tp.legal(); tp.act('ok'); tp.legal(); tp.act('rng');
    go('rng'); tp.legal(); tp.act('rng');
    t.ok(twin.host.hash() === m.host.hash(), '出過錯的對局，後續結果與沒出過錯的一模一樣');
    // 每次行動的步數上限可以由對局設定調整
    const small = E.create(Object.assign({}, F, { apply(s, a, ctx) { s.n++; ctx.charge(50); if (s.n >= 3) s.over = true; } }), { seed: 1, seats: E.seats(1), budget: { maxSteps: 40 } });
    const sp = small.port('s1'); sp.legal();
    t.ok(sp.act('ok').code === 'BUDGET_EXCEEDED', 'budget.maxSteps 生效');
    // apply 進行中不可以重入
    let reent = null;
    const R = Object.assign({}, F, { apply(s, a) { s.n++; try { rm.execute('s1', {}); } catch (e) { reent = e.code; } } });
    const rm = E.create(R, { seed: 1, seats: E.seats(1) }); const rp = rm.port('s1'); rp.legal(); rp.act('ok');
    t.ok(reent === 'REENTRANT', 'apply 裡呼叫 execute 會被擋（REENTRANT）');
    // apply 用回傳陣列交事件也可以
    const Ret = Object.assign({}, F, { apply(s) { s.n++; return [{ type: 'A', payload: { n: s.n } }, { type: 'B', payload: {}, vis: 'god' }]; } });
    const em = E.create(Ret, { seed: 1, seats: E.seats(1) }), ep = em.port('s1'); ep.legal(); const er = ep.act('ok');
    t.eq(er.events.map((e) => e.type), ['ACTION_ACCEPTED', 'A', 'TURN_STARTED'], 'apply 回傳的事件接在 emit 之後；god 事件不會回給席位');
    t.ok(em.host.events(0).some((e) => e.type === 'B' && e.vis === 'god'), '主持端看得到 god 事件');
  }

  // ───────────────────────── 快照與還原（QA-20） ─────────────────────────
  t.section('快照還原');
  {
    const full = selfPlay(lineMatch(11), lineBot), log = full.host.log(), cut = Math.floor(log.entries.length / 2), a = lineMatch(11);
    log.entries.slice(0, cut).forEach((e) => a.execute(e.seat, e.env));
    const snap = JSON.parse(JSON.stringify(a.host.snapshot())), b = E.restore(Line, snap), last = log.entries[cut - 1];
    t.ok(b.host.hash() === a.host.hash() && canon(b.observe('white')) === canon(a.observe('white')) && canon(b.eventsFor('white', 0)) === canon(a.eventsFor('white', 0)), 'QA-20 還原的對局＝原來的對局（觀測、事件都一樣）');
    t.ok(canon(b.execute(last.seat, last.env)) === canon(a.execute(last.seat, last.env)) && b.host.hash() === a.host.hash(), 'QA-20 冪等表跟著快照走（還原後重送不會重複執行）');
    log.entries.slice(cut).forEach((e) => b.execute(e.seat, e.env));
    t.ok(b.host.hash() === full.host.hash() && b.result().resultHash === full.result().resultHash, 'QA-20 接著玩，結局相同');
    t.throws(() => E.restore(Object.assign({}, Line, { manifest: Object.assign({}, Line.manifest, { rulesVersion: 'line.v9' }) }), snap), 'SNAPSHOT_VERSION_MISMATCH', 'QA-20 規則版本不同的快照不能靜靜還原');
    t.throws(() => E.restore(Hands, snap), 'SNAPSHOT_VERSION_MISMATCH', '別款遊戲的快照');
    t.throws(() => E.restore(Line, { hello: 1 }), 'SNAPSHOT_INVALID', '不是快照');
    // 有遷移函式就可以跨版本
    const V2 = Object.assign({}, Line, { manifest: Object.assign({}, Line.manifest, { rulesVersion: 'line.v2' }), migrate(s) { if (s.rulesVersion === 'line.v1') { s.rulesVersion = 'line.v2'; return s; } return null; } });
    t.ok(E.restore(V2, snap).observe('black').rulesVersion === 'line.v2', '轉接器提供 migrate 就能升級舊快照');
    // 還原之後舊把手的租約還有效（租約在快照裡）
    const pa = a.port(a.observe('spectator').current[0] || 'black');
    t.ok(E.restore(Line, a.host.snapshot()).host.lease('black') === a.host.lease('black') && pa.valid(), '租約跟著快照走');
    // 輕量快照：不帶事件
    const lite = a.host.snapshot({ lite: true }), c = E.restore(Line, lite);
    t.ok(lite.events.length === 0 && c.host.hash() === a.host.hash() && c.eventsFor('black', 0).length === 0 && c.eventSeq() === a.eventSeq(), '輕量快照：狀態一樣、舊事件不帶');
    // 對局中的亂數：洗回棄牌堆之後還原要一模一樣
    let reshuffled = 0;
    const mix = (obs, acts, rnd) => (rnd() < 0.6 ? acts[acts.length - 1] : acts[rnd.int(acts.length)]);
    for (let seed = 1; seed <= 40; seed++) {
      const cfg = { matchId: 'h_' + seed, seed, seats: E.seats(3), options: { reshuffle: true } };
      const x = E.create(Hands, cfg); selfPlay(x, mix, 22);
      const sn = JSON.parse(JSON.stringify(x.host.snapshot())), y = E.restore(Hands, sn), q = x.eventSeq();
      selfPlay(x, mix); selfPlay(y, mix);
      if (x.host.events(q).some((e) => e.type === 'DECK_RESHUFFLED')) reshuffled++;
      t.ok(x.isOver() && x.host.hash() === y.host.hash() && x.result().resultHash === y.result().resultHash, 'QA-20 快照帶著亂數狀態與機器人亂數（還原後洗牌結果相同）');
    }
    t.ok(reshuffled >= 8, '「還原之後才洗牌」這條路真的走到了（' + reshuffled + '/40）');
    t.note('手牌配對：40 局裡有 ' + reshuffled + ' 局在還原之後洗牌');
  }

  // ───────────────────────── 隱藏資訊（QA-19） ─────────────────────────
  t.section('隱藏資訊不外洩');
  {
    let probes = 0; const endings = {};
    for (let seed = 1; seed <= 30; seed++) {
      const ids = ['a', 'b', 'c', 'd'].slice(0, 2 + (seed % 3));
      const m = E.create(HandsS, { matchId: 'c_' + seed, seed, seats: ids.map((id) => ({ seatId: id, name: id, controller: 'bot' })) }), br = E.rng(seed * 7 + 1);
      while (!m.isOver()) {
        const st = m.host.snapshot({ lite: true }).state;
        t.eq(E.audit.leaks(m, { allEvents: true }), [], 'QA-19 觀測、整條事件流、合法行動裡找不到別人的牌或牌庫');
        probes += ids.length + 1;
        ids.forEach((id) => { t.ok(canon(m.observe(id).private.hand) === canon(st.hands[id]), 'QA-19 自己的手牌自己看得到'); });
        t.ok(m.observe('spectator').private === undefined, 'QA-19 觀戰者沒有私人資訊');
        const seat = m.observe('spectator').current[0], p = m.port(seat), acts = p.legal().actions, plays = acts.filter((a) => a.type === 'PLAY_CARD');
        const stolen = st.hands[ids.filter((id) => id !== seat)[0]][0];
        if (stolen) t.ok(p.act('play_' + stolen.id).code === 'ILLEGAL_ACTION', 'QA-19 不能打別人手上的牌');
        const r = p.act(plays.length && br() > 0.15 ? plays[br.int(plays.length)] : acts[acts.length - 1], { stateVersion: m.stateVersion() });
        t.ok(r.accepted && r.events.every((e) => e.vis !== 'god' && (e.vis === 'public' || e.vis === 'seat:' + seat)), '行動結果只帶公開事件與自己的私人事件');
      }
      const res = m.result(); endings[res.reason] = (endings[res.reason] || 0) + 1;
      t.ok(canon(m.observe('spectator').public.revealed) === canon(m.host.snapshot().state.hands), 'A7 手牌只在終局揭露');
      t.ok(E.replay(HandsS, m.host.log()).result().resultHash === res.resultHash, 'QA-21 手牌遊戲重播');
    }
    t.note('外洩檢查 ' + probes + ' 個視角；結局 ' + JSON.stringify(endings));
    // 沒有 secrets() 的轉接器：通用規則也查得出來
    const g = E.create(Hands, { seed: 4, seats: E.seats(3) }); selfPlay(g, null, 6);
    t.eq(E.audit.leaks(g), [], '通用規則：正常的轉接器沒有外洩');
    const lv = E.create(makeHands('view'), { seed: 4, seats: E.seats(3) });
    const leak1 = E.audit.leaks(lv);
    t.ok(leak1.length > 0 && leak1.every((x) => x.where === 'observe'), '通用規則：把手牌放進公開觀測 → 被抓到');
    const le = E.create(makeHands('event'), { seed: 4, seats: E.seats(3) });
    for (let i = 0; i < 9 && !le.isOver(); i++) { const s = le.observe('spectator').current[0], p = le.port(s); p.legal(); p.act('draw'); }
    const leak2 = E.audit.leaks(le);
    t.ok(leak2.some((x) => x.where === 'events'), '通用規則：把抽到的牌發成公開事件 → 被抓到');
    // 主持端視角
    t.ok(g.host.observe().viewer === 'god' && g.host.observe().private.deck.length > 0 && g.observe('god').private === undefined, '上帝視角只能從 match.host 拿');
    t.ok(g.host.events(0).some((e) => e.vis === 'god') && g.eventsFor('god', 0).every((e) => e.vis === 'public'), 'god 事件只有主持端讀得到');
    // 訂閱：每位觀看者只收到自己看得到的
    const sm = E.create(Hands, { seed: 6, seats: E.seats(2) }), got = { s1: [], s2: [], spectator: [], host: [] };
    sm.subscribe('s1', (ev) => got.s1.push(...ev)); sm.subscribe('s2', (ev) => got.s2.push(...ev)); sm.port(null).on((ev) => got.spectator.push(...ev)); sm.host.subscribe((ev) => got.host.push(...ev));
    const p1 = sm.port('s1'); p1.legal(); p1.act('draw');
    t.ok(got.s1.some((e) => e.type === 'CARD_DRAWN') && !got.s2.some((e) => e.type === 'CARD_DRAWN') && !got.spectator.some((e) => e.type === 'CARD_DRAWN') && got.host.some((e) => e.type === 'CARD_DRAWN'), '訂閱也經過投影');
    // 同時出價：出價金額在揭曉前是秘密（數字不是字串，通用規則查不到 → 用事件可見性檢查）
    const bm = E.create(Bid, { seed: 3, seats: E.seats(2) }), b1 = bm.port('s1'), b2 = bm.port('s2');
    b1.legal(); b1.act('bid', { payload: { value: 7 } });
    t.ok(bm.observe('s2').private === undefined && bm.observe('s1').private.myBid === 7 && !JSON.stringify(bm.eventsFor('s2', 0)).includes('BID_SECRET'), '同時出價：對手看不到金額');
    t.eq(bm.observe('spectator').current, ['s2'], '同時行動：出過價的人不再輪到');
  }

  // ───────────────────────── 輸入驗證、具名亂數流 ─────────────────────────
  t.section('數字與多選輸入、三條亂數流');
  {
    const m = E.create(Bid, { seed: 3, seats: E.seats(2) }), p1 = m.port('s1'), p2 = m.port('s2');
    const bad = (pl) => { p1.legal(); return p1.act('bid', { payload: pl }).code; };
    t.eq([bad(undefined), bad({}), bad({ value: 21 }), bad({ value: -1 }), bad({ value: 2.5 }), bad({ value: '3' }), bad({ value: 3, extra: 1 }), bad([3])], new Array(8).fill('INVALID_PAYLOAD'), '數字輸入：範圍外、不是整數、多塞欄位都被拒絕');
    p1.legal(); t.ok(p1.act('bid', { payload: { value: 5 } }).accepted, '合法的出價');
    p2.legal(); t.ok(p2.act('bid', { payload: { value: 9 } }).accepted && m.observe('s1').phase === 'roll' && m.observe('s1').current[0] === 's2', '兩人都出價後揭曉，高的人擲骰');
    p2.legal(); const rr = p2.act('roll');
    const dice = rr.events.filter((e) => e.type === 'DICE_ROLLED')[0].payload.values;
    t.ok(dice.length === 3 && dice.every((d) => d >= 1 && d <= 6), '骰子由引擎決定');
    const badPick = (pl) => { p2.legal(); return p2.act('keep', { payload: pl }).code; };
    t.eq([badPick({ picked: [] }), badPick({ picked: ['d0', 'd1', 'd2'] }), badPick({ picked: ['d0', 'd0'] }), badPick({ picked: ['d9'] }), badPick({ picked: 'd0' }), badPick({ picked: ['d0'], value: 6 })], new Array(6).fill('INVALID_PAYLOAD'), '多選輸入：數量、重複、不在名單裡都被拒絕');
    p2.legal(); t.ok(p2.act('keep', { payload: { picked: ['d0', 'd2'] } }).accepted && m.observe('s1').public.score.s2 === dice[0] + dice[2], '分數由引擎照骰子算，不是行動帶進來的');
    // 行動裡指定骰子點數沒有用
    const m2 = E.create(Bid, { seed: 3, seats: E.seats(2) }); const q1 = m2.port('s1'), q2 = m2.port('s2');
    q1.legal(); q1.act('bid', { payload: { value: 5 } }); q2.legal(); q2.act('bid', { payload: { value: 9 } }); q2.legal();
    t.ok(q2.act('roll', { payload: { values: [6, 6, 6] } }).code === 'INVALID_PAYLOAD', 'A4 行動不能自己帶骰子點數');
    q2.legal(); t.eq(q2.act('roll').events.filter((e) => e.type === 'DICE_ROLLED')[0].payload.values, dice, '同種子，骰子一樣');
    // 機器人亂數、外觀亂數怎麼抽，都不影響引擎
    const run = (botDraws, fxDraws) => { const x = E.create(Bid, { seed: 42, seats: E.seats(2) }); const rb = x.rng.bot('s1'), rf = x.rng.fx('confetti'); for (let i = 0; i < botDraws; i++) rb(); for (let i = 0; i < fxDraws; i++) rf(); const a = x.port('s1'), b = x.port('s2'); a.legal(); a.act('bid', { payload: { value: 1 } }); b.legal(); b.act('bid', { payload: { value: 2 } }); b.legal(); return b.act('roll').events.filter((e) => e.type === 'DICE_ROLLED')[0].payload.values.join(); };
    t.ok(run(0, 0) === run(50, 0) && run(0, 0) === run(0, 999) && run(3, 7) === run(0, 0), 'P1 機器人與外觀亂數抽幾次，骰子都一樣');
    const x = E.create(Bid, { seed: 42, seats: E.seats(2) });
    t.ok(x.rng.fx('a')() === x.rng.fx('a')() && x.rng.fx('a')() !== x.rng.fx('b')(), '外觀亂數：同一個標籤每次都從頭、不同標籤不同');
    const b1 = x.rng.bot('s1'), v1 = b1(), b1b = x.rng.bot('s1');
    t.ok(b1b() !== v1 && x.rng.bot('s2')() !== x.rng.bot('s1')(), '機器人亂數：每席一條、接著上次的位置');
    const y = E.restore(Bid, x.host.snapshot());
    t.ok(y.rng.bot('s1')() === x.rng.bot('s1')(), '機器人亂數的位置也在快照裡');
    // 亂數工具
    const r = E.rng(123), counts = [0, 0, 0];
    for (let i = 0; i < 30000; i++) counts[r.weighted([1, 2, 7])]++;
    t.ok(Math.abs(counts[0] / 30000 - 0.1) < 0.012 && Math.abs(counts[1] / 30000 - 0.2) < 0.015 && Math.abs(counts[2] / 30000 - 0.7) < 0.015, '加權抽選符合權重 ' + counts.join('/'));
    t.ok(r.weighted([0, 0]) === -1 && r.weighted([]) === -1 && r.int(0) === 0 && r.range(5, 5) === 5 && r.pick([]) === undefined, '亂數工具的邊界');
    const faces = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 60000; i++) faces[r.roll(6) - 1]++;
    t.ok(faces.every((n) => Math.abs(n / 60000 - 1 / 6) < 0.008), '均等骰每一面約六分之一 ' + faces.join('/'));
    const w = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 60000; i++) w[r.roll(6, [1, 1, 1, 1, 1, 5]) - 1]++;
    t.ok(Math.abs(w[5] / 60000 - 0.5) < 0.012, 'V7 加權骰照權重');
    const s1 = E.rng(7), s2 = E.rng(7); s1(); s1(); const s3 = E.rng(s1.state());
    t.ok(s2() !== s3() && E.rng(s1.state())() === s1(), '亂數狀態可以存下來再接著抽');
    t.eq(E.rng(5).shuffle([1, 2, 3, 4, 5, 6]), E.rng(5).shuffle([1, 2, 3, 4, 5, 6]), '洗牌可重現');
  }

  // ───────────────────────── 暗中行動 ─────────────────────────
  t.section('暗中行動（secretTurns）');
  {
    for (let seed = 1; seed <= 12; seed++) {
      const m = E.create(Night, { seed, seats: E.seats(3) }), wolf = m.host.observe().private.wolf, others = ['s1', 's2', 's3'].filter((id) => id !== wolf);
      t.eq(m.observe('spectator').current, [], '觀戰者看不到晚上輪到誰');
      t.ok(m.observe(wolf).current.join() === wolf && m.observe(others[0]).current.length === 0, '只有狼自己知道輪到自己');
      t.ok(m.eventsFor(others[0], 0).filter((e) => e.type === 'TURN_STARTED').every((e) => e.payload.seats === undefined), '公開的 TURN_STARTED 不帶席位');
      t.ok(m.eventsFor(wolf, 0).some((e) => e.type === 'TURN_STARTED' && e.payload.seats && e.payload.seats[0] === wolf), '狼收到自己的 TURN_STARTED');
      t.eq(E.audit.leaks(m), [], '身份沒有外洩');
      const p = m.port(wolf); const acts = p.legal().actions; const r = p.act(acts[0]);
      t.ok(r.accepted && m.eventsFor(others[0], 0).every((e) => e.type !== 'ACTION_ACCEPTED' && e.type !== 'WOLF_POINTED'), '別人看不到是誰行動、指向誰');
      t.ok(m.eventsFor(wolf, 0).some((e) => e.type === 'ACTION_ACCEPTED'), '行動者自己收得到確認');
      ['s1', 's2', 's3'].forEach((id) => { const q = m.port(id); q.act(q.legal().actions[0]); });
      t.ok(m.isOver() && m.observe('spectator').public.wolf === wolf, 'A7 終局揭露身份');
    }
  }

  // ───────────────────────── 事件接收器（QA-28） ─────────────────────────
  t.section('事件缺序時重新同步');
  {
    const src = selfPlay(lineMatch(41), lineBot, 12), all = src.eventsFor('spectator', 0), view = { stones: 0 };
    const rx = E.reducer({ observe: () => src.observe('spectator'), onEvent(e) { if (e.type === 'STONE_PLACED') view.stones++; }, onResync(o) { view.stones = o.public.moves; } });
    rx.push(all.slice(0, 10)); rx.push(all.slice(8, 10)); rx.push(all.slice(14)); rx.push(all.slice(10, 14));
    t.ok(view.stones === 12 && rx.last() === src.eventSeq() && rx.resyncs() === 1, 'QA-28 重複丟掉、缺號就重拿整份觀測，最後畫面＝權威狀態');
    const seqs = all.map((e) => e.seq);
    t.ok(seqs.every((s, i) => i === 0 || s === seqs[i - 1] + 1) && seqs[0] === 1, '公開遊戲的事件序號從 1 起連續');
    // 席位的事件流會跳號（看不到別人的私人事件）→ 用 sparse
    const h = E.create(Hands, { seed: 2, seats: E.seats(3) }); selfPlay(h, null, 9);
    const mine = h.eventsFor('s1', 0), got = [];
    const rx2 = E.reducer({ sparse: true, onEvent: (e) => got.push(e.seq) });
    rx2.push(mine); rx2.push(mine.slice(-3));
    t.ok(got.length === mine.length && got.every((s, i) => i === 0 || s > got[i - 1]) && mine.length < h.eventSeq(), 'sparse：有私人事件的遊戲，席位看到的序號會跳，但一定遞增');
  }

  // ───────────────────────── 契約稽核 ─────────────────────────
  t.section('契約稽核工具 audit.run');
  {
    const a1 = E.audit.run(Line, { seeds: 6, options: { size: 7, need: 4 } });
    t.ok(a1.ok && a1.over === 6 && a1.actions > 30, 'Line 通過：' + JSON.stringify(a1.failures));
    const a2 = E.audit.run(HandsS, { seeds: 9 });
    t.ok(a2.ok && a2.over === 9, 'Hands（有 secrets）通過：' + JSON.stringify(a2.failures));
    const a3 = E.audit.run(Hands, { seeds: 6, options: { reshuffle: true }, needOver: false });
    t.ok(a3.ok, 'Hands（洗回、通用外洩規則會誤判嗎？）：' + JSON.stringify(a3.failures));
    const a4 = E.audit.run(Bid, { seeds: 8 });
    t.ok(a4.ok && a4.over === 8, 'Bid（同時行動＋輸入）通過：' + JSON.stringify(a4.failures));
    const a5 = E.audit.run(Night, { seeds: 8 });
    t.ok(a5.ok && a5.over === 8, 'Night（暗中行動）通過：' + JSON.stringify(a5.failures));
    t.note('稽核：Line ' + a1.checks + '、Hands ' + a2.checks + '、Bid ' + a4.checks + '、Night ' + a5.checks + ' 項檢查');
    // 抓得到壞東西
    const leaky = E.audit.run(makeHands('view'), { seeds: 2 });
    t.ok(!leaky.ok && leaky.failures.some((f) => /外洩/.test(f)), '外洩的轉接器過不了稽核');
    const impure = Object.assign({}, Line, { legal(s, seat) { s.peeked = (s.peeked || 0) + 1; return Line.legal(s, seat); } });
    const r6 = E.audit.run(impure, { seeds: 1, options: { size: 5, need: 4 } });
    t.ok(!r6.ok && r6.failures.some((f) => /純函式/.test(f)), 'legal() 會改狀態 → 稽核抓到');
    const nolabel = Object.assign({}, Line, { legal(s, seat) { return Line.legal(s, seat).map((a) => { const b = Object.assign({}, a); delete b.label; return b; }); } });
    t.ok(E.audit.run(nolabel, { seeds: 1, options: { size: 5, need: 4 } }).failures.some((f) => /label/.test(f)), '合法行動沒有 label → 稽核抓到');
    const random = Object.assign({}, Line, { apply(s, a, ctx) { Line.apply(s, a, ctx); s.noise = Math.random(); } });   // 測試裡故意的：確認抓得到不可重現的規則
    t.ok(E.audit.run(random, { seeds: 2, options: { size: 5, need: 4 } }).failures.some((f) => /重播|快照/.test(f)), '規則用了 Math.random → 重播對不上，稽核抓到');
    const endless = Object.assign({}, Line, { manifest: Object.assign({}, Line.manifest, { maxActions: 10 }) });
    t.ok(E.audit.run(endless, { seeds: 1 }).failures.some((f) => /還沒結束/.test(f)), '在行動上限內結束不了 → 稽核抓到');
    t.eq(E.audit.jsonSafe({ a: 1, b: [NaN, { c: undefined, d: new Date(0) }] }), ['$.b[0]', '$.b[1].c', '$.b[1].d'], 'jsonSafe 找出不是純 JSON 的值');
  }
};

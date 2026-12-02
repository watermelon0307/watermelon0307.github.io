/* 規則引擎的單元測試：每一種節點、運算式、上限、驗證器、匯入。
 *   node tools/boardgame-test/run.js rules
 * 模板遊戲的整局測試在 rules-games.test.js。 */
'use strict';
module.exports = async function (t) {
  const E = t.load('os/bg-engine.js');
  const N = t.load('os/bg-nodes.js');
  const V = t.load('os/bg-validate.js');
  const BR = t.load('os/bg-rules.js');
  const tested = new Set();
  const A = { ctx: 'actor' };
  const lit = (v) => ({ lit: v });

  // ── 小專案：8 格環形、兩個階段、三種牌、一顆 D6 ──
  function base() {
    const types = ['START', 'LAND', 'SHOP', 'EVENT', 'CHEST', 'STATION', 'REST', 'PORTAL'];
    const tiles = types.map((ty, i) => ({
      tileId: 't' + i, type: ty, districtId: i < 4 ? 'da' : 'db', position: { x: i, z: 0 }, adjacent: [{ to: 't' + ((i + 1) % 8), kind: 'road' }], name: '第' + i + '格',
      props: ty === 'START' ? { salary: 10 } : ty === 'LAND' ? { price: 50, rent: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], build: 20 } : ty === 'SHOP' ? { price: 40, income: 7 } : {},
      maxLevel: ty === 'LAND' ? 10 : 0, building: ty === 'LAND' ? 'bld:theatre' : undefined, state: { revealed: ty !== 'REST' }
    })).map((x) => JSON.parse(JSON.stringify(x)));
    return {
      schemaVersion: 1,
      manifest: { id: 't-mini', name: '測試', category: 'workshop', direction: 'custom', maxRounds: 30, currency: 'coin', maxActions: 600 },
      seats: { min: 1, max: 4, list: [{ id: 's1', name: '甲' }, { id: 's2', name: '乙' }, { id: 's3', name: '丙' }] },
      phases: [{ id: 'main', name: '主要' }, { id: 'two', name: '第二' }],
      resources: [{ id: 'coin', name: '金幣', init: 100, min: 0, max: 500 }, { id: 'gem', name: '寶石', init: 0, kind: 'item', visible: 'owner' }],
      variables: [
        { id: 'g', name: '計數', scope: 'game', type: 'int', init: 0, min: -50, max: 50 },
        { id: 'sv', name: '席位值', scope: 'seat', type: 'int', init: 0 },
        { id: 'flag', name: '開關', scope: 'game', type: 'bool', init: false },
        { id: 'mode', name: '模式', scope: 'game', type: 'enum', values: ['a', 'b'], init: 'a' },
        { id: 'tv', name: '地塊值', scope: 'tile', type: 'int', init: 0 }
      ],
      zones: [
        { id: 'deck', name: '牌庫', kind: 'deck', owner: 'shared', visibility: 'hidden' },
        { id: 'hand', name: '手牌', kind: 'hand', owner: 'perSeat', visibility: 'owner' },
        { id: 'discard', name: '棄牌', kind: 'discard', owner: 'shared', visibility: 'public' },
        { id: 'shown', name: '展示', kind: 'display', owner: 'shared', visibility: 'topOnly' }
      ],
      dice: [{ id: 'd6', name: '六面骰', sides: 6 }],
      cards: [
        { id: 'c_a', name: '甲牌', type: 'weather', count: 3, skill: { ruleRef: 'r_end' } },
        { id: 'c_b', name: '乙牌', type: 'building', count: 2, cost: [{ res: 'coin', amount: 30 }], stats: { level: 3 } },
        { id: 'c_c', name: '丙牌', type: 'commerce', count: 1 }
      ],
      pieces: [{ id: 'pw', name: '棋', kind: 'token', owner: 'seat', assetRef: 'pawn:cat' }],
      boards: [{ id: 'b', name: '環', shape: 'ring', districts: [{ id: 'da', name: '甲區' }, { id: 'db', name: '乙區' }], tiles, portals: [], subBoards: [] }],
      env: { time: 'day', weather: 'clear', options: { time: ['day', 'night'], weather: ['clear', 'snow'] } },
      rules: [R('r_end', [['n1', 'on.action', { actionId: 'end', label: '結束', type: 'END_TURN', isDefault: 1 }], ['n2', 'turn.end']])]
    };
  }
  /** 規則：nodes 依序用每個節點的第一個輸出埠串起來；edges 可以另外給（給了就不自動串） */
  function R(id, nodes, edges, o) {
    const list = nodes.map((n) => ({ id: n[0], type: n[1], params: n[2] || {} }));
    let ed = edges;
    if (!ed) {
      ed = [];
      for (let i = 0; i + 1 < list.length; i++) { const d = N.get(list[i].type); ed.push({ from: list[i].id, port: d ? N.ports(list[i])[0] : 'next', to: list[i + 1].id }); }
    } else ed = ed.map((e) => ({ from: e[0], port: e[1], to: e[2] }));
    nodes.forEach((n) => tested.add(n[1]));
    return Object.assign({ id, name: id, trigger: list[0].id, nodes: list, edges: ed }, o || {});
  }
  /** 一個按鈕 x → 一串節點 */
  function X(nodes, edges, o) { return R('r_x', [['x0', 'on.action', Object.assign({ actionId: 'x', label: '測試' }, (o && o.act) || {})]].concat(nodes), edges ? [['x0', 'then', nodes[0][0]]].concat(edges) : undefined, o && o.rule); }
  function game(p, o) {
    o = o || {};
    const v = V.project(p);
    if (!v.ok) throw new Error('測試專案不合格：' + JSON.stringify(v.errors.slice(0, 3)));
    const ad = BR.adapter(p);
    const m = E.create(ad, { seed: o.seed || 7, seats: E.seats(o.seats || 2) });
    const g = {
      m, ad,
      st: () => m.host.snapshot({ lite: true }).state,
      act(id, payload, seat) { const s = seat || m.host.observe().current[0], pt = m.port(s); pt.legal(); return pt.act(id, payload === undefined ? undefined : { payload }); },
      legal(seat) { return m.legal(seat || m.host.observe().current[0]).actions; },
      ids(seat) { return g.legal(seat).map((a) => a.legalActionId); },
      events: (after) => m.host.events(after || 0),
      types: (after) => m.host.events(after || 0).map((e) => e.type),
      coin: (s) => g.st().res[s].coin
    };
    return g;
  }
  function withRules(...rules) { const p = base(); p.rules = p.rules.concat(rules); return p; }

  // ───────── 白名單本身 ─────────
  t.section('節點白名單：十二家族與中繼資料');
  t.eq(N.FAMILIES.map((f) => f.zh), ['觸發', '條件', '行動', '選擇', '隨機', '變數', '計時', '循環', '區域', '結算', '視覺', '勝負'], '十二個家族照使用者原文的順序');
  N.FAMILIES.forEach((f) => t.ok(N.list({ family: f.id }).length >= 3, f.zh + ' 至少 3 種節點'));
  t.ok(N.list({ slice: 1 }).length >= 45, 'Slice 1 至少 45 種節點（實際 ' + N.list({ slice: 1 }).length + '）');
  N.list().forEach((d) => {
    t.ok(typeof d.zh === 'string' && /[一-鿿]/.test(d.zh), d.type + ' 有中文名稱');
    t.ok(typeof d.help === 'string' && d.help.length >= 4, d.type + ' 有說明');
    Object.keys(d.params).forEach((k) => t.ok(typeof d.params[k].zh === 'string' && d.params[k].k, d.type + '.' + k + ' 參數有中文標籤與種類'));
    t.ok(d.family === 'trigger' ? !d.in : d.in, d.type + ' 輸入埠正確');
  });
  const pal = N.palette();
  t.ok(JSON.stringify(pal).indexOf('function') < 0 && pal.length === 12, 'palette() 是純資料、12 組');
  t.ok(N.TILE_TYPES.length === 15 && N.TILE_TYPES.filter((x) => x.slice).length === 8, '15 種地塊、Slice 1 八種');
  t.ok(N.CARD_TYPES.filter((c) => c.board).length === 12 && N.CARD_TYPES.filter((c) => c.board && c.slice).length === 5, '卡牌改變棋盤 12 種、生效 5 種');
  const src = require('fs').readFileSync(t.root + '/os/bg-rules.js', 'utf8') + require('fs').readFileSync(t.root + '/os/bg-nodes.js', 'utf8') + require('fs').readFileSync(t.root + '/os/bg-ai.js', 'utf8') + require('fs').readFileSync(t.root + '/os/bg-validate.js', 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  t.ok(!/\beval\s*\(|new Function|Math\.random|Date\.now|new Date/.test(code), '規則、節點、AI、驗證的程式沒有 eval／new Function／Math.random／Date');

  // ───────── 觸發 ─────────
  t.section('觸發');
  {
    const g = game(withRules(R('r_gs', [['a', 'on.gameStart'], ['b', 'res.add', { seat: lit('s1'), res: 'coin', amount: lit(5) }]])));
    t.eq(g.coin('s1'), 105, 'on.gameStart：開局跑一次');
  }
  {
    const g = game(withRules(R('r_rs', [['a', 'on.roundStart'], ['b', 'var.add', { name: 'g', value: lit(1) }]]), R('r_re', [['a', 'on.roundEnd'], ['b', 'var.add', { name: 'g', value: lit(10) }]]),
      R('r_ts', [['a', 'on.turnStart'], ['b', 'var.add', { scope: 'seat', of: A, name: 'sv', value: lit(1) }]]), R('r_te', [['a', 'on.turnEnd'], ['b', 'var.add', { scope: 'seat', of: A, name: 'sv', value: lit(100) }]])));
    t.eq(g.st().vars.game.g, 1, 'on.roundStart：第一輪開始');
    t.eq(g.st().vars.seat.s1.sv, 1, 'on.turnStart：第一位的回合開始');
    g.act('end'); g.act('end');
    t.eq(g.st().vars.game.g, 12, 'on.roundEnd＋第二輪 roundStart');
    t.eq([g.st().vars.seat.s1.sv, g.st().vars.seat.s2.sv], [102, 101], 'on.turnEnd 在換人之前、on.turnStart 換人之後');
    t.eq(g.st().round, 2, '一輪後 round＝2');
  }
  {
    const p = withRules(X([['b', 'res.add', { seat: A, res: 'coin', amount: lit(1) }]], null, { act: { cost: [{ res: 'coin', amount: lit(60) }], phases: ['main'], enabledIf: { cmp: ['eq', { var: ['game', null, 'flag'] }, lit(false)] } } }));
    const g = game(p);
    t.ok(g.ids().includes('x'), 'on.action：付得起 → 出現在合法行動');
    t.eq(g.legal().find((a) => a.legalActionId === 'x').cost, [{ res: 'coin', amount: 60 }], '合法行動帶費用');
    t.ok(g.act('x').accepted && g.coin('s1') === 41, '付費用、跑規則（100−60+1）');
    t.ok(!g.ids().includes('x'), '剩 41 付不起 60 → 不列出（資源不足不能買）');
    const h0 = g.m.host.hash(), r = g.act('x');
    t.ok(!r.accepted && r.code === 'ILLEGAL_ACTION' && g.m.host.hash() === h0, '硬送也被拒絕，狀態不變');
  }
  {
    const p = withRules(X([['b', 'log.write', { text: '目標 {target}' }]], null, { act: { target: { kind: 'tile', from: { tiles: { type: ['LAND', 'SHOP'] } } }, label: '選 {target}', targetIf: { cmp: ['ne', { ctx: 'target' }, lit('t2')] } } }));
    const g = game(p);
    t.ok(g.ids().includes('x_t1') && !g.ids().includes('x_t2'), 'on.action 目標展開＋targetIf 過濾');
    t.eq(g.legal().find((a) => a.legalActionId === 'x_t1').label, '選 第1格', 'label 的 {target} 換成名稱');
    t.ok(g.act('x_t1').accepted && g.events().some((e) => e.type === 'LOG' && e.payload.text === '目標 第1格'), '情境 target 傳進規則');
  }
  {
    const g = game(withRules(X([['b', 'phase.go', { phase: 'two' }]]), R('r_only2', [['a', 'on.action', { actionId: 'y', label: 'y', phases: ['two'] }], ['b', 'log.write', { text: 'y' }]])));
    t.ok(!g.ids().includes('y'), 'phases：不在這個階段不列出');
    g.act('x');
    t.ok(g.ids().includes('y') && g.st().phase === 'two', 'phase.go 之後列出');
  }
  {
    const g = game(withRules(X([['b', 'rand.roll', { die: 'd6', n: 2 }]]), R('r_dr', [['a', 'on.diceRolled'], ['b', 'var.set', { name: 'g', value: { ctx: 'sum' } }]]), R('r_db', [['a', 'on.diceRolled', { match: 'doubles' }], ['b', 'var.set', { name: 'flag', value: lit(true) }]])));
    g.act('x');
    const ev = g.events().find((e) => e.type === 'DICE_ROLLED');
    t.ok(ev && ev.payload.dice.length === 2 && ev.payload.dice.every((d) => d.value >= 1 && d.value <= 6), 'rand.roll：兩顆 1…6');
    t.eq(g.st().vars.game.g, ev.payload.sum, 'on.diceRolled 拿得到點數和');
    t.eq(!!g.st().vars.game.flag, ev.payload.dice[0].value === ev.payload.dice[1].value, 'match:doubles 只在對子時觸發');
  }
  {
    const g = game(withRules(X([['b', 'piece.move', { steps: lit(3) }]]),
      R('r_pass', [['a', 'on.pieceEnter', { mode: 'pass' }], ['b', 'log.write', { text: '經過 {tile}' }]]),
      R('r_land', [['a', 'on.pieceEnter', { mode: 'land', tileType: 'EVENT' }], ['b', 'log.write', { text: '停在 {tile}' }]]),
      R('r_dist', [['a', 'on.pieceEnter', { district: 'db' }], ['b', 'log.write', { text: '乙區' }]])));
    g.act('x');
    const logs = g.events().filter((e) => e.type === 'LOG').map((e) => e.payload.text);
    t.eq(logs, ['經過 第1格', '經過 第2格', '停在 第3格'], 'on.pieceEnter：經過的依序、最後停下；tileType 篩選；district 篩選（乙區沒觸發）');
    t.eq(g.st().pieces.p_s1.tile, 't3', '棋子在第 3 格');
    const mv = g.events().find((e) => e.type === 'PIECE_MOVED');
    t.eq(mv.payload.path, ['t0', 't1', 't2', 't3'], 'PIECE_MOVED 的路徑');
  }
  {
    const p = withRules(R('r_gs', [['a', 'on.gameStart'], ['b', 'zone.deal', { from: 'deck', to: 'hand', n: lit(3) }]]),
      R('r_play', [['a', 'on.action', { actionId: 'p', label: '打 {target}', type: 'PLAY_CARD', target: { kind: 'card', from: { zone: ['hand', A] } } }], ['b', 'card.play', { card: { ctx: 'target' }, to: 'discard' }]]),
      R('r_cp', [['a', 'on.cardPlayed', { cardType: 'weather' }], ['b', 'var.add', { name: 'g', value: lit(1) }]]),
      R('r_ref', [['a', 'on.cardPlayed', { byRef: 1 }], ['b', 'var.add', { name: 'g', value: lit(10) }]]),
      R('r_cd', [['a', 'on.cardDrawn'], ['b', 'var.add', { scope: 'seat', of: A, name: 'sv', value: lit(1) }]]));
    p.cards[0].skill.ruleRef = 'r_ref';
    const g = game(p);
    t.eq([g.st().vars.seat.s1.sv, g.st().vars.seat.s2.sv], [3, 3], 'on.cardDrawn：發牌每張觸發一次');
    const hand = g.st().zones.hand.s1, k = hand.find((x) => g.st().cards[x] === 'c_a'), other = hand.find((x) => g.st().cards[x] !== 'c_a');
    if (k) { g.act('p_' + k); t.eq(g.st().vars.game.g, 11, 'on.cardPlayed：cardType 與 byRef（skill.ruleRef）都觸發'); t.ok(g.st().zones.discard.shared.includes(k), 'card.play：牌進棄牌區'); }
    else t.ok(true, '這個種子 s1 沒有甲牌（略過）');
    if (other) { const g0 = g.st().vars.game.g; g.act('p_' + other, undefined, 's1'); t.eq(g.st().vars.game.g, g0, '其他類型、沒綁規則的牌不觸發'); }
  }
  {
    const g = game(withRules(X([['b', 'tile.setOwner', { tile: lit('t1'), seat: A }], ['c', 'res.add', { seat: A, res: 'coin', amount: lit(-5) }], ['d', 'env.set', { key: 'weather', value: 'snow' }], ['e', 'event.emit', { name: 'ping', value: lit(4) }], ['f', 'seat.out', { seat: lit('s2'), release: 1 }]]),
      R('r_tc', [['a', 'on.tileChanged', { what: 'owner' }], ['b', 'var.add', { name: 'g', value: lit(1) }]]),
      R('r_rc', [['a', 'on.resChanged', { res: 'coin', dir: 'loss' }], ['b', 'var.add', { name: 'g', value: lit(10) }]]),
      R('r_ec', [['a', 'on.envChanged', { key: 'weather' }], ['b', 'var.set', { name: 'mode', value: lit('b') }]]),
      R('r_ev', [['a', 'on.event', { name: 'ping' }], ['b', 'var.add', { name: 'g', value: { ctx: 'payload' } }]]),
      R('r_so', [['a', 'on.seatOut'], ['b', 'var.set', { name: 'flag', value: lit(true) }]])));
    g.act('x');
    t.eq(g.st().vars.game.g, 15, 'on.tileChanged(owner)＋on.resChanged(loss)＋on.event 帶 payload');
    t.eq(g.st().vars.game.mode, 'b', 'on.envChanged');
    t.ok(g.st().vars.game.flag === true && g.st().seats.s2.out, 'on.seatOut');
  }
  {
    const g = game(withRules(X([['b', 'timer.turns', { id: 'tm', count: 2, unit: 'turn' }]]), R('r_tm', [['a', 'on.timer', { timerId: 'tm' }], ['b', 'var.add', { name: 'g', value: lit(1) }]])));
    g.act('x'); g.act('end');
    t.eq(g.st().vars.game.g, 0, 'timer.turns：一個回合後還沒到');
    g.act('end');
    t.eq(g.st().vars.game.g, 1, 'on.timer：兩個回合後觸發');
    t.eq(g.st().timers.length, 0, '計時器用完移除');
  }

  // ───────── 條件 ─────────
  t.section('條件');
  {
    const yesNo = (cond) => {
      const g = game(withRules(X([cond, ['y', 'var.set', { name: 'mode', value: lit('b') }]], [[cond[0], 'yes', 'y']])));
      g.act('x');
      return g.st().vars.game.mode === 'b';
    };
    t.ok(yesNo(['c', 'if', { cond: { cmp: ['gt', { res: [A, 'coin'] }, lit(99)] } }]) && !yesNo(['c', 'if', { cond: lit(false) }]), 'if');
    t.ok(yesNo(['c', 'cmp', { a: lit(3), op: 'lt', b: lit(4) }]) && !yesNo(['c', 'cmp', { a: lit(3), op: 'ge', b: lit(4) }]) && yesNo(['c', 'cmp', { a: A, op: 'eq', b: lit('s1') }]), 'cmp（數字與 id）');
    t.ok(yesNo(['c', 'has', { res: 'coin', amount: lit(100) }]) && !yesNo(['c', 'has', { res: 'coin', amount: lit(101) }]), 'has');
    t.ok(yesNo(['c', 'tile.is', { tile: lit('t1'), filter: { type: 'LAND', owner: 'none', built: false } }]) && !yesNo(['c', 'tile.is', { tile: lit('t1'), filter: { owner: 'any' } }]), 'tile.is');
    t.ok(yesNo(['c', 'is.turnOf', {}]) && !yesNo(['c', 'is.turnOf', { seat: lit('s2') }]), 'is.turnOf');
    t.ok(yesNo(['c', 'zone.count', { zone: 'deck', op: 'eq', n: lit(6) }]) && !yesNo(['c', 'zone.count', { zone: 'hand', seat: A, op: 'ge', n: lit(1) }]), 'zone.count');
  }

  // ───────── 行動 ─────────
  t.section('行動：卡牌、棋子、資源、地塊');
  {
    const g = game(withRules(X([['b', 'card.draw', { from: 'deck', to: 'hand', n: lit(4) }], ['c', 'card.move', { cards: { zone: ['hand', A] }, to: 'discard', position: 'bottom' }], ['d', 'card.draw', { from: 'deck', to: 'hand', n: lit(5), refill: 'discard' }], ['e', 'card.shuffle', { zone: 'deck' }]],
      [['b', 'next', 'c'], ['c', 'next', 'd'], ['d', 'next', 'e'], ['d', 'empty', 'e']])));
    g.act('x');
    const st = g.st();
    t.eq(st.zones.hand.s1.length, 5, 'card.draw 抽到不夠時把棄牌洗回（refill）');
    t.eq(st.zones.deck.shared.length + st.zones.discard.shared.length + st.zones.hand.s1.length, 6, '總張數不變');
    t.ok(g.types().includes('DECK_SHUFFLED'), '洗牌事件');
    const pub = g.events().filter((e) => e.type === 'CARD_DRAWN');
    t.ok(pub.every((e) => e.vis === 'public' && e.payload.card === undefined), '抽牌的公開事件不帶牌面');
    t.ok(g.events().filter((e) => e.type === 'CARD_SEEN').every((e) => e.vis === 'seat:s1'), '牌面只發給本人');
  }
  {
    const g = game(withRules(X([['b', 'card.draw', { from: 'deck', to: 'hand', n: lit(1) }], ['c', 'card.move', { cards: { zone: ['hand', A] }, to: 'shown', position: 'top' }]])));
    g.act('x');
    const v1 = g.m.observe('s2').public.zones.shown;
    t.ok(v1.count === 1 && v1.top && v1.top.id, 'card.move 到 topOnly 區：大家看得到最上面那張');
  }
  {
    const g = game(withRules(X([['b', 'piece.move', { to: lit('t6'), via: 'teleport' }]]), R('r_pass', [['a', 'on.pieceEnter', { mode: 'pass' }], ['b', 'var.add', { name: 'g', value: lit(1) }]])));
    g.act('x');
    t.ok(g.st().pieces.p_s1.tile === 't6' && g.st().vars.game.g === 0, 'piece.move 傳送：直接到、不觸發經過');
    t.eq(g.events().find((e) => e.type === 'PIECE_MOVED').payload.via, 'teleport', 'via:teleport');
    const g2 = game(withRules(X([['b', 'piece.move', { to: lit('t2'), via: 'walk' }]])));
    g2.act('x');
    t.eq(g2.events().find((e) => e.type === 'PIECE_MOVED').payload.path, ['t0', 't1', 't2'], 'piece.move 走到指定格：沿路走');
  }
  {
    const g = game(withRules(X([['b', 'res.add', { res: 'coin', amount: lit(1000) }], ['c', 'res.add', { seat: lit('s2'), res: 'coin', amount: lit(-1000) }]])));
    g.act('x');
    t.eq([g.coin('s1'), g.coin('s2')], [500, 0], 'res.add 被上下限夾住（max 500、min 0）');
  }
  {
    const pay = (amount, onShort) => {
      const g = game(withRules(X([['b', 'res.pay', { to: lit('s2'), res: 'coin', amount: lit(amount), onShort }], ['ok', 'var.set', { name: 'mode', value: lit('b') }], ['sh', 'var.set', { name: 'g', value: { ctx: 'short' } }], ['fl', 'var.set', { name: 'flag', value: lit(true) }]],
        [['b', 'next', 'ok'], ['b', 'short', 'sh'], ['b', 'fail', 'fl']])));
      g.act('x');
      const s = g.st();
      return [s.res.s1.coin, s.res.s2.coin, s.vars.game.mode, s.vars.game.g, !!s.vars.game.flag];
    };
    t.eq(pay(30, 'fail'), [70, 130, 'b', 0, false], 'res.pay 付得起 → next');
    t.eq(pay(130, 'fail'), [100, 100, 'a', 0, true], 'res.pay 付不起＋fail → 什麼都不付、走 fail');
    t.eq(pay(130, 'allIn'), [0, 200, 'a', 30, false], 'res.pay 付不起＋allIn → 付光、short＝30');
  }
  {
    const g = game(withRules(X([['b', 'item.give', { item: 'gem', n: lit(2) }], ['c', 'item.use', { item: 'gem', n: lit(3) }], ['d', 'item.use', { item: 'gem', n: lit(2) }]], [['b', 'next', 'c'], ['c', 'fail', 'd']])));
    g.act('x');
    t.eq(g.st().res.s1.gem, 0, 'item.give／item.use：不夠走 fail、夠就扣');
    t.ok(g.events().filter((e) => e.type === 'RES_CHANGED' && e.payload.res === 'gem').every((e) => e.vis === 'seat:s1'), '本人可見的資源只發給本人');
    t.ok(g.m.observe('s2').public.seats.s1.res.gem === undefined, '別人看不到你的寶石數量');
  }
  {
    const g = game(withRules(X([['b', 'tile.setOwner', { tile: lit('t1') }], ['c', 'tile.build', { tile: lit('t1') }], ['d', 'tile.setLevel', { tile: lit('t1'), mode: 'add', value: lit(4) }], ['e', 'tile.setLevel', { tile: lit('t1'), mode: 'add', value: lit(40) }], ['f', 'tile.reveal', { tile: lit('t6') }], ['h', 'tile.setFlag', { tile: lit('t1'), flag: 'lit' }]])));
    g.act('x');
    const ti = g.st().tiles.t1;
    t.eq([ti.owner, ti.built, ti.asset, ti.level, ti.flags.lit], ['s1', true, 'bld:theatre', 10, true], 'tile.setOwner／build（預設建築）／setLevel（夾在 maxLevel）／setFlag');
    t.ok(g.st().tiles.t6.revealed === true && g.types().includes('TILE_REVEALED'), 'tile.reveal');
    t.ok(['TILE_OWNER_CHANGED', 'TILE_BUILT', 'TILE_LEVEL_CHANGED'].every((x) => g.types().includes(x)), '照 ARCH e.4 的事件名稱發');
    t.eq(g.m.observe('s2').public.tiles.t1.rent, 15, '租金照等級表（等級 10）');
  }
  {
    const g = game(withRules(X([['b', 'mod.add', { id: 'snow', scope: 'district', of: lit('da'), stat: 'rent', op: 'mul', value: lit(2000), until: 'rounds', n: 1 }], ['c', 'mod.add', { scope: 'tileType', of: lit('SHOP'), stat: 'income', op: 'add', value: lit(3), until: 'permanent' }], ['d', 'env.set', { key: 'weather', value: 'snow' }]])));
    g.act('x');
    const v = g.m.observe('s1').public;
    t.eq([v.tiles.t1.rent, v.tiles.t2.income, v.env.weather, v.env.time], [10, 10, 'snow', 'day'], 'mod.add（千分比、加法）＋env.set');
    t.ok(v.tiles.t1.mods.includes('snow'), '地塊的 mods 列出生效中的修正值');
    g.act('end'); g.act('end');
    t.eq(g.m.observe('s1').public.tiles.t1.rent, 5, '持續 1 輪的修正值在一輪後移除');
    const ev = g.events().find((e) => e.type === 'ENV_CHANGED');
    t.ok(ev && ev.payload.env.weather === 'snow', 'ENV_CHANGED 帶整份 env');
  }
  {
    const g = game(withRules(X([['b', 'mod.add', { id: 'm1', stat: 'rent', op: 'add', value: lit(5), until: 'permanent' }], ['c', 'mod.remove', { id: 'm1' }]])));
    g.act('x');
    t.eq(g.st().mods.length, 0, 'mod.remove');
  }
  t.section('行動：回合與玩家');
  {
    const g = game(withRules(X([['b', 'turn.skip', { seat: lit('s2') }], ['c', 'turn.end']])), { seats: 3 });
    g.act('x');
    t.eq(g.m.host.observe().current, ['s3'], 'turn.skip：下一位被跳過');
    const g2 = game(withRules(X([['b', 'turn.extra'], ['c', 'turn.end']])));
    g2.act('x');
    t.eq(g2.m.host.observe().current, ['s1'], 'turn.extra：再一回合');
    t.ok(g2.st().turn === 2, '再一回合也算新的回合');
  }
  {
    const g = game(withRules(X([['b', 'tile.setOwner', { tile: lit('t1') }], ['c', 'seat.out']])), { seats: 3 });
    g.act('x');
    t.ok(g.st().seats.s1.out && g.st().tiles.t1.owner === null && !g.st().pieces.p_s1, 'seat.out：地收回、棋子移除');
    t.eq(g.m.host.observe().current, ['s2'], '出局的人回合自動結束');
    g.act('end'); g.act('end');
    t.eq(g.m.host.observe().current, ['s2'], '之後不再輪到出局的人');
  }
  {
    const g = game(withRules(X([['b', 'log.write', { text: '只有我知道', vis: 'actor' }], ['c', 'log.write', { text: '{actor} 好', vis: 'public' }]])));
    g.act('x');
    t.ok(g.m.eventsFor('s2').every((e) => !(e.type === 'LOG' && e.payload.text === '只有我知道')), 'log.write vis:actor 別人收不到');
    t.ok(g.m.eventsFor('s2').some((e) => e.type === 'LOG' && e.payload.text === '1 號 好'), '{actor} 換成名字');
  }

  // ───────── 選擇（暫停、續行、快照） ─────────
  t.section('選擇：暫停成合法行動、續行存進快照');
  {
    const p = withRules(X([['c', 'choice.options', { prompt: '選一個', options: [{ id: 'red', label: '紅' }, { id: 'blue', label: '藍', if: lit(false) }, { id: 'gold', label: '金' }], default: 'gold' }],
      ['r', 'var.set', { name: 'g', value: lit(1) }], ['b2', 'var.set', { name: 'g', value: lit(2) }], ['gd', 'var.set', { name: 'g', value: lit(3) }]], [['c', 'red', 'r'], ['c', 'blue', 'b2'], ['c', 'gold', 'gd']]));
    const g = game(p);
    g.act('x');
    t.eq(g.ids('s1'), ['opt_red', 'opt_gold'], 'choice.options：選項變成合法行動，if 為假的不列');
    t.ok(g.legal('s1').find((a) => a.legalActionId === 'opt_gold').isDefault, '預設選項標 isDefault');
    t.eq(g.m.host.observe().phase, 'choice:options', 'phase 顯示在選擇中');
    const snap = g.m.host.snapshot(), m2 = E.restore(g.ad, JSON.parse(JSON.stringify(snap)));
    t.ok(m2.host.hash() === g.m.host.hash(), '暫停中的快照可以還原');
    g.act('opt_red');
    const p2 = m2.port('s1'); p2.legal(); p2.act('opt_red');
    t.ok(g.st().vars.game.g === 1 && m2.host.hash() === g.m.host.hash(), '回答後從同一個地方接著跑；還原的對局得到同一個結果');
  }
  {
    const g = game(withRules(X([['c', 'choice.pick', { prompt: '選地', from: { tiles: { type: ['LAND', 'SHOP'] } } }], ['d', 'tile.setOwner', { tile: { ctx: 'picked' } }]]),
      R('r_y', [['a', 'on.action', { actionId: 'y', label: 'y' }], ['c', 'choice.pick', { prompt: '空', from: { tiles: { type: 'BANK' } } }], ['d', 'var.set', { name: 'g', value: lit(5) }], ['e', 'var.set', { name: 'g', value: lit(9) }]], [['a', 'then', 'c'], ['c', 'next', 'd'], ['c', 'none', 'e']])));
    g.act('x');
    t.eq(g.ids('s1'), ['pick_t1', 'pick_t2'], 'choice.pick：每個候選一個合法行動');
    t.eq(g.legal('s1')[0].target, { kind: 'tile', id: 't1' }, '帶 target 給畫面標落點');
    g.act('pick_t2');
    t.eq(g.st().tiles.t2.owner, 's1', 'picked 進情境');
    g.act('y');
    t.eq(g.st().vars.game.g, 9, '空集合直接走 none，不暫停');
  }
  {
    const g = game(withRules(X([['c', 'choice.confirm', { prompt: '要嗎？', yes: '要', no: '不要', default: 'yes' }], ['y', 'var.set', { name: 'g', value: lit(1) }], ['n', 'var.set', { name: 'g', value: lit(2) }]], [['c', 'yes', 'y'], ['c', 'no', 'n']]),
      R('r_n', [['a', 'on.action', { actionId: 'n', label: 'n' }], ['c', 'choice.number', { prompt: '出價', min: lit(10), max: lit(55), step: 5, default: lit(20) }], ['d', 'var.set', { name: 'g', value: { ctx: 'amount' } }]])));
    g.act('x');
    t.eq(g.legal('s1').map((a) => [a.legalActionId, a.label, !!a.isDefault]), [['yes', '要', true], ['no', '不要', false]], 'choice.confirm');
    g.act('no');
    t.eq(g.st().vars.game.g, 2, '走 no');
    g.act('n');
    const la = g.legal('s1')[0];
    t.eq(la.input, { kind: 'int', min: 10, max: 55, step: 5, default: 20 }, 'choice.number → input int');
    t.eq(g.act('num', { value: 13 }).code, 'INVALID_PAYLOAD', '不在間隔上的數字被拒絕');
    t.eq(g.act('num', { value: 60 }).code, 'INVALID_PAYLOAD', '超出範圍被拒絕');
    t.ok(g.act('num', { value: 35 }).accepted && g.st().vars.game.g === 35, 'amount 進情境');
  }
  {
    const g = game(withRules(X([['c', 'choice.pick', { prompt: '選兩張', from: { tiles: { type: ['LAND', 'SHOP', 'EVENT'] } }, min: 1, max: 2 }], ['d', 'loop.eachTile', { set: { ctx: 'pickedAll' } }], ['e', 'tile.setOwner', { tile: { ctx: 'it' } }]],
      [['c', 'next', 'd'], ['d', 'body', 'e']])));
    g.act('x');
    t.eq(g.legal('s1')[0].input.kind, 'pick', 'max>1 → input pick');
    t.ok(g.act('pick', { picked: ['t1', 't3'] }).accepted, '多選送出');
    t.eq(['t1', 't2', 't3'].map((x) => g.st().tiles[x].owner), ['s1', null, 's1'], 'pickedAll 交給迴圈');
  }

  // ───────── 隨機 ─────────
  t.section('隨機：只用引擎的種子亂數');
  {
    const run = (seed) => { const g = game(withRules(X([['b', 'rand.roll', { die: 'd6', n: 3, bonus: lit(1) }], ['c', 'rand.int', { min: lit(5), max: lit(9) }], ['d', 'var.set', { name: 'g', value: { ctx: 'value' } }], ['e', 'rand.pick', { from: { tiles: {} } }], ['f', 'tile.setOwner', { tile: { ctx: 'picked' } }]])), { seed }); g.act('x'); return g; };
    const a = run(11), b = run(11);
    const da = a.events().find((e) => e.type === 'DICE_ROLLED').payload, db = b.events().find((e) => e.type === 'DICE_ROLLED').payload;
    t.ok(da.dice.length === 3 && da.sum === da.dice.reduce((s, d) => s + d.value, 0) + 1, 'rand.roll：n 顆＋加值');
    t.eq([da, a.st().vars.game.g], [db, b.st().vars.game.g], '同種子同結果');
    t.ok(a.st().vars.game.g >= 5 && a.st().vars.game.g <= 9, 'rand.int 在範圍內');
    t.ok(Object.keys(a.st().tiles).some((k) => a.st().tiles[k].owner === 's1'), 'rand.pick');
    const vals = new Set(); for (let s = 1; s <= 40; s++) vals.add(run(s).st().vars.game.g);
    t.ok(vals.size === 5, '不同種子會擲出不同結果（rand.int 5…9 都出現過）');
  }
  {
    let zeroHit = false, counts = { a: 0, b: 0 };
    for (let s = 1; s <= 60; s++) {
      const g = game(withRules(X([['b', 'rand.branch', { branches: [{ id: 'aa', weight: 3 }, { id: 'zz', weight: 0 }, { id: 'bb', weight: 1 }] }], ['p', 'var.set', { name: 'mode', value: lit('a') }], ['q', 'var.set', { name: 'flag', value: lit(true) }], ['r', 'var.set', { name: 'mode', value: lit('b') }],
        ['c1', 'rand.chance', { permille: lit(0) }], ['c2', 'var.add', { name: 'g', value: lit(1) }]], [['b', 'aa', 'p'], ['b', 'zz', 'q'], ['b', 'bb', 'r'], ['p', 'next', 'c1'], ['r', 'next', 'c1'], ['c1', 'yes', 'c2']])), { seed: s });
      g.act('x');
      if (g.st().vars.game.flag) zeroHit = true;
      counts[g.st().vars.game.mode]++;
      if (g.st().vars.game.g) zeroHit = true;
    }
    t.ok(!zeroHit, 'rand.branch 權重 0 的分支、rand.chance 0‰ 從不發生');
    t.ok(counts.a > counts.b && counts.b > 0, 'rand.branch 依權重（3:1 → ' + counts.a + ':' + counts.b + '）');
  }

  // ───────── 變數 ─────────
  t.section('變數');
  {
    const g = game(withRules(X([['b', 'var.set', { name: 'g', value: lit(999) }], ['c', 'var.add', { name: 'g', value: lit(-200) }], ['d', 'var.toggle', { name: 'flag' }], ['e', 'var.set', { name: 'mode', value: lit('zzz') }], ['f', 'var.set', { scope: 'tile', of: lit('t1'), name: 'tv', value: lit(4) }]])));
    g.act('x');
    const s = g.st();
    t.eq([s.vars.game.g, s.vars.game.flag, s.vars.game.mode, s.vars.tile.t1.tv], [-50, true, 'a', 4], 'var.set 夾上限、var.add 夾下限、var.toggle、enum 不認得的值不改、tile 範圍');
  }

  // ───────── 計時 ─────────
  t.section('計時');
  {
    const g = game(withRules(X([['b', 'timer.delay', { until: 'endOfTurn' }], ['c', 'var.set', { name: 'mode', value: lit('b') }], ['l', 'var.add', { name: 'g', value: lit(7) }], ['t', 'timer.turns', { id: 'k', count: 1 }], ['u', 'timer.cancel', { id: 'k' }]],
      [['b', 'next', 'c'], ['b', 'later', 'l'], ['c', 'next', 't'], ['t', 'next', 'u']]), R('r_k', [['a', 'on.timer', { timerId: 'k' }], ['b', 'var.add', { name: 'g', value: lit(100) }]])));
    g.act('x');
    t.ok(g.st().vars.game.mode === 'b' && g.st().vars.game.g === 0, 'timer.delay：先往下走，later 先不跑');
    g.act('end');
    t.eq(g.st().vars.game.g, 7, 'later 在回合結束時跑；timer.cancel 取消的計時器不觸發');
    t.ok(N.get('timer.countdown').slice === 0, '倒數（真實秒數）標研究中');
    tested.add('timer.countdown');
  }

  // ───────── 循環 ─────────
  t.section('循環');
  {
    const g = game(withRules(X([['l', 'loop.repeat', { times: lit(4) }], ['b', 'var.add', { name: 'g', value: lit(1) }], ['d', 'var.set', { name: 'mode', value: lit('b') }]], [['l', 'body', 'b'], ['l', 'done', 'd']])));
    g.act('x');
    t.eq([g.st().vars.game.g, g.st().vars.game.mode], [4, 'b'], 'loop.repeat：body 跑 4 次再走 done');
  }
  {
    const g = game(withRules(X([['l', 'loop.eachSeat', { order: 'fromActor' }], ['b', 'log.write', { text: '{it}' }]], [['l', 'body', 'b']])), { seats: 3 });
    g.act('x'); g.act('end');
    g.act('x');
    t.eq(g.events().filter((e) => e.type === 'LOG').map((e) => e.payload.text), ['1 號', '2 號', '3 號', '2 號', '3 號', '1 號'], 'loop.eachSeat fromActor 從行動者開始');
  }
  {
    const g = game(withRules(X([['l', 'loop.eachTile', { set: { tiles: { type: ['LAND', 'SHOP'] } } }], ['b', 'tile.setOwner', { tile: { ctx: 'it' } }]], [['l', 'body', 'b']]),
      R('r_c', [['a', 'on.action', { actionId: 'c', label: 'c' }], ['p', 'card.draw', { from: 'deck', to: 'hand', n: lit(3) }], ['l', 'loop.eachCard', { set: { zone: ['hand', A] } }], ['b', 'var.add', { name: 'g', value: lit(1) }], ['k', 'loop.break']], [['a', 'then', 'p'], ['p', 'next', 'l'], ['l', 'body', 'b'], ['b', 'next', 'k']])));
    g.act('x');
    t.eq([g.st().tiles.t1.owner, g.st().tiles.t2.owner], ['s1', 's1'], 'loop.eachTile');
    g.act('c');
    t.eq(g.st().vars.game.g, 1, 'loop.eachCard＋loop.break：第一圈就跳出');
  }
  {
    const g = game(withRules(X([['l', 'loop.while', { cond: { cmp: ['lt', { var: ['game', null, 'g'] }, lit(5)] }, max: 10 }], ['b', 'var.add', { name: 'g', value: lit(2) }]], [['l', 'body', 'b']])));
    g.act('x');
    t.eq(g.st().vars.game.g, 6, 'loop.while：條件不成立就停');
  }

  // ───────── 區域 ─────────
  t.section('區域');
  {
    const g = game(withRules(X([['d', 'zone.deal', { from: 'deck', to: 'hand', n: lit(2) }], ['m', 'zone.moveAll', { from: 'hand', fromSeat: lit('s2'), to: 'discard' }], ['r', 'zone.refill', { from: 'discard', to: 'deck' }]])));
    g.act('x');
    const s = g.st();
    t.eq([s.zones.hand.s1.length, s.zones.hand.s2.length, s.zones.discard.shared.length, s.zones.deck.shared.length], [2, 0, 0, 4], 'zone.deal／zone.moveAll／zone.refill');
  }

  // ───────── 結算、視覺、勝負 ─────────
  t.section('結算、視覺、勝負');
  {
    const g = game(withRules(X([['s', 'resolve.score', { rows: [{ label: '金幣', expr: { res: [{ ctx: 'it' }, 'coin'] } }, { label: '加分', expr: lit(5) }], into: 'sv' }], ['h', 'resolve.halt'], ['z', 'var.set', { name: 'g', value: lit(1) }]], [['s', 'next', 'h']])));
    g.act('x');
    t.eq([g.st().vars.seat.s1.sv, g.st().vars.game.g], [105, 0], 'resolve.score 存進席位變數；resolve.halt 之後不跑');
    t.ok(g.types().includes('SCORE_TABLE'), '計分表事件');
    const g2 = game(withRules(X([['c', 'seat.out', { seat: lit('s2') }], ['k', 'resolve.checks']])));
    g2.act('x');
    t.ok(g2.m.isOver() && g2.m.result().winners[0] === 's1', 'resolve.checks：只剩一位 → 結束');
  }
  {
    const fxs = [['a1', 'fx.anim', { target: lit('t1'), anim: 'glow' }], ['a2', 'fx.sound', { id: 'bell' }], ['a3', 'fx.camera', { to: lit('t1') }], ['a4', 'fx.banner', { text: '{actor} 好' }], ['a5', 'fx.wait', { ms: 100 }]];
    const g1 = game(withRules(X(fxs.concat([['z', 'res.add', { res: 'coin', amount: lit(3) }]])))), g2 = game(withRules(X([['z', 'res.add', { res: 'coin', amount: lit(3) }]])));
    g1.act('x'); g2.act('x');
    t.ok(['FX', 'SOUND', 'CAMERA', 'BANNER'].every((x) => g1.types().includes(x)), '視覺節點發演出事件');
    const strip = (s) => { const c = JSON.parse(JSON.stringify(s)); c.stats = null; return E.canon(c); };
    t.ok(strip(g1.st()) === strip(g2.st()), '視覺節點不改任何遊戲狀態（拿掉也一樣）');
  }
  {
    const end = (node) => { const g = game(withRules(X([node]))); g.act('x'); return g.m.result(); };
    t.eq(end(['w', 'end.win', { reason: '贏了' }]).winners, ['s1'], 'end.win');
    const d = end(['w', 'end.draw', {}]);
    t.ok(d.over && d.winners.length === 0, 'end.draw');
    t.eq(end(['w', 'end.rank', { by: { op: ['mul', { prop: [{ ctx: 'it' }, 'index'] }, lit(10)] } }]).winners, ['s2'], 'end.rank：分數最高的贏');
    t.eq(end(['w', 'end.coop', { result: 'success' }]).winners, ['s1', 's2'], 'end.coop：一起贏');
    t.eq(end(['w', 'end.coop', { result: 'fail' }]).winners, [], 'end.coop fail：一起輸');
  }
  {
    const p = base(); p.manifest.maxRounds = 2;
    const g = game(p);
    g.act('end'); g.act('end'); g.act('end'); g.act('end');
    t.ok(g.m.isOver() && /最多回合/.test(g.m.result().reason), '超過 maxRounds 一定結束（保底）');
  }

  // ───────── 運算式 ─────────
  t.section('運算式：整數、全函式');
  {
    const g = game(withRules(X([['b', 'tile.setOwner', { tile: lit('t1') }]])));
    g.act('x');
    const C = g.ad.compiled, S = g.st(), ev = (e, cx) => BR.evaluate(C, S, e, cx || { actor: 's1' });
    t.eq(ev({ op: ['div', lit(7), lit(0)] }), 0, '除以 0 得 0');
    t.eq(ev({ op: ['mod', lit(-7), lit(3)] }), 2, 'mod 結果非負');
    t.eq(ev({ op: ['permille', lit(155), lit(800)] }), 124, 'permille');
    t.eq(ev({ op: ['clamp', lit(99), lit(0), lit(10)] }), 10, 'clamp');
    t.eq(ev({ op: ['add', lit(2147483000), lit(9999)] }), 2147483647, '整數溢位夾住');
    t.eq(ev({ prop: ['ctx:nothing', 'owner'] }), null, '查不到回 null');
    t.eq(ev({ prop: [lit('t1'), 'constructor'] }), null, '不在白名單的屬性回 null（不碰真實物件）');
    t.eq(ev({ prop: [lit('__proto__'), 'type'] }), null, '__proto__ 不是實體');
    t.eq(ev({ count: { tiles: { owner: 'self' } } }), 1, 'count tiles owner:self');
    t.eq(ev({ sum: [{ tiles: { type: 'LAND' } }, 'price'] }), 50, 'sum');
    t.eq(ev({ first: { seats: { notActor: true } } }), 's2', 'first seats notActor');
    t.eq(ev({ eval: ['netWorth', A] }), 150, 'netWorth＝金幣＋地價');
    t.eq(ev({ eval: ['distance', lit('t6'), lit('t1')] }), 3, 'distance 繞環');
    t.eq(ev({ eval: ['nextOfType', lit('t1'), lit('PORTAL')] }), 't7', 'nextOfType');
    t.eq(ev({ if: [{ bool: ['and', lit(true), { bool: ['not', lit(false)] }] }, lit(1), lit(2)] }), 1, 'if／bool');
    t.eq([ev({ has: [A, 'coin', lit(100)] }), ev({ has: [A, 'coin', lit(101)] })], [true, false], 'has');
    t.eq(ev({ sys: 'seatCount' }), 2, 'sys');
    t.eq(ev({ env: 'weather' }), 'clear', 'env');
    t.eq(ev({ top: [{ zone: ['deck'] }, lit(2)] }).length, 2, 'top');
    t.eq(ev({ weird: 1 }), null, '不認得的運算式回 null（驗證器會擋）');
  }

  // ───────── 上限：惡意或循環的規則 ─────────
  t.section('上限：惡意／循環規則被擋下而且回滾');
  function limitCase(name, rules, want) {
    const p = withRules(...rules), v = V.project(p);
    const g = game(p), h0 = g.m.host.hash(), v0 = g.m.stateVersion();
    const r = g.act('x');
    t.ok(!r.accepted && r.code === 'BUDGET_EXCEEDED' && new RegExp(want).test(r.detail || ''), name + ' → BUDGET_EXCEEDED ' + want + '（得到 ' + r.code + ' ' + r.detail + '）');
    t.ok(g.m.host.hash() === h0 && g.m.stateVersion() === v0, name + '：整個行動回滾、狀態不變');
    t.ok(/@r_[a-z_]+\/[a-z0-9_]+/.test(r.detail || ''), name + '：錯誤指得出規則與節點（' + r.detail + '）');
    t.ok(g.ids().includes('end'), name + '：之後還能做別的事');
    return v;
  }
  {
    const v = limitCase('自己觸發自己', [X([['b', 'res.add', { res: 'coin', amount: lit(1) }]]), R('r_self', [['a', 'on.resChanged'], ['b', 'res.add', { seat: { ctx: 'seat' }, res: 'coin', amount: lit(-1) }]])], 'RULE_REENTRY|CHAIN_DEPTH');
    t.ok(v.warnings.some((w) => w.code === 'MAYBE_LOOP'), '驗證器先警告「可能互相觸發」');
  }
  {
    const v = limitCase('兩條規則互相發事件', [X([['b', 'event.emit', { name: 'ping' }]]), R('r_ping', [['a', 'on.event', { name: 'ping' }], ['b', 'event.emit', { name: 'pong' }]]), R('r_pong', [['a', 'on.event', { name: 'pong' }], ['b', 'event.emit', { name: 'ping' }]])], 'RULE_REENTRY|CHAIN_DEPTH');
    t.ok(v.warnings.some((w) => w.code === 'MAYBE_LOOP' && /r_ping/.test(w.msg)), '驗證器指出 r_ping ↔ r_pong');
  }
  limitCase('loop.while 永遠成立', [X([['l', 'loop.while', { cond: lit(true), max: 1024 }], ['b', 'var.add', { name: 'g', value: lit(1) }]], [['l', 'body', 'b']])], 'LOOP_CAP');
  limitCase('重複 5000 次', [X([['l', 'loop.repeat', { times: lit(5000) }], ['b', 'var.add', { name: 'g', value: lit(1) }]], [['l', 'body', 'b']])], 'LOOP_CAP');
  limitCase('巢狀迴圈耗盡步數', [X([['l', 'loop.repeat', { times: lit(1000), max: 1024 }], ['m', 'loop.repeat', { times: lit(1000), max: 1024 }], ['b', 'var.add', { name: 'g', value: lit(1) }]], [['l', 'body', 'm'], ['m', 'body', 'b']])], 'STEP_CAP');
  {
    // 每個回合開始就再來一回合、又沒有任何按鈕：不會卡死，會照規則結束
    const p = base(); p.cards[0].skill.ruleRef = 'r_never'; p.rules = [R('r_never', [['a', 'on.action', { actionId: 'z', label: 'z', enabledIf: lit(false) }], ['b', 'turn.end']]), R('r_more', [['a', 'on.turnStart'], ['b', 'turn.extra']])];
    let ok = true, m;
    try { m = E.create(BR.adapter(p), { seed: 1, seats: E.seats(2) }); } catch (e) { ok = false; t.note('建立失敗：' + e.message); }
    t.ok(ok && m.isOver(), '沒有人能行動的專案：自動結束回合直到結束（' + (m && m.result().reason) + '）');
  }

  // ───────── 驗證器 ─────────
  t.section('驗證器：結構、參照、靜態檢查（繁體中文、指得出位置）');
  const bad = (mut, code, label) => {
    const p = base(); mut(p);
    const r = V.project(p);
    const hit = r.errors.find((e) => e.code === code);
    t.ok(!r.ok && hit && /[一-鿿]/.test(hit.msg) && hit.path.length > 1, label + ' → ' + code + (hit ? '（' + hit.path + '：' + hit.msg + '）' : '（得到 ' + JSON.stringify(r.errors.slice(0, 2)) + '）'));
    return r;
  };
  t.ok(V.project(base()).ok, '測試專案本身合格');
  bad((p) => { p.rules[0].nodes.push({ id: 'zz', type: 'js.eval', params: { code: 'alert(1)' } }); p.rules[0].edges.push({ from: 'n2', port: 'next', to: 'zz' }); }, 'NODE_TYPE', '不在白名單的節點');
  bad((p) => { p.rules.push(R('r_bad', [['a', 'on.action', { actionId: 'q', label: 'q' }], ['b', 'res.add', { res: 'gold', amount: lit(1) }]])); }, 'REF', '不存在的資源');
  bad((p) => { p.rules.push(R('r_bad', [['a', 'on.action', { actionId: 'q', label: 'q' }], ['b', 'var.add', { value: lit(1) }]])); }, 'PARAM', '少了必填參數');
  bad((p) => { p.rules.push(R('r_bad', [['a', 'on.action', { actionId: 'q', label: 'q' }], ['b', 'var.set', { name: 'g', value: { lit: 1.5 } }]])); }, 'EXPR', '小數');
  bad((p) => { p.rules.push(R('r_bad', [['a', 'on.action', { actionId: 'q', label: 'q' }], ['b', 'tile.setOwner', {}]])); }, 'CTX', '情境 tile 在這裡沒有值（預設參數）');
  bad((p) => { p.rules.push(R('r_bad', [['a', 'on.gameStart'], ['b', 'res.add', { res: 'coin', amount: lit(1) }]])); }, 'CTX', '開局沒有 actor');
  bad((p) => { p.rules.push(R('r_bad', [['a', 'on.action', { actionId: 'q', label: 'q' }], ['b', 'var.add', { name: 'g', value: lit(1) }], ['c', 'var.add', { name: 'g', value: lit(1) }]], [['a', 'then', 'b'], ['b', 'next', 'c'], ['c', 'next', 'b']])); }, 'CYCLE', '執行圖有環');
  bad((p) => { p.rules.push(R('r_bad', [['a', 'on.action', { actionId: 'q', label: 'q' }], ['b', 'var.add', { name: 'g', value: lit(1) }]], [['a', 'nope', 'b']])); }, 'PORT', '不存在的輸出埠');
  bad((p) => { p.rules.push(R('r_bad', [['a', 'on.action', { actionId: 'q', label: 'q' }], ['b', 'var.add', { name: 'g', value: lit(1) }], ['c', 'var.add', { name: 'g', value: lit(1) }]], [['a', 'then', 'b'], ['a', 'then', 'c']])); }, 'EDGE', '同一個埠接兩條線');
  bad((p) => { p.rules.push(R('r_bad', [['a', 'on.action', { actionId: 'q', label: 'q' }], ['b', 'loop.while', { cond: lit(true) }]])); }, 'PARAM', 'loop.while 沒有 max');
  bad((p) => { p.rules.push(R('r_bad', [['a', 'on.action', { actionId: 'q', label: 'q' }], ['b', 'choice.options', { prompt: '?', options: [{ id: 'a', label: 'a' }] }]])); }, 'PARAM', '選擇沒有預設');
  bad((p) => { p.rules.push(R('r_bad', [['a', 'on.action', { actionId: 'q', label: 'q' }], ['b', 'env.set', { key: 'weather', value: 'lava' }]])); }, 'REF', 'env 沒宣告的值');
  bad((p) => { p.rules.push(R('r_bad', [['a', 'on.action', { actionId: 'q', label: 'q' }], ['b', 'cmp', { a: { op: ['add', lit(1)] }, op: 'lt', b: lit(true) }]])); }, 'EXPR', '算式參數數量');
  bad((p) => { p.rules.push(R('r_bad', [['a', 'on.action', { actionId: 'q', label: 'q' }], ['b', 'res.add', { res: 'coin', amount: { cmp: ['eq', lit(1), lit(1)] } }]])); }, 'TYPE', '型別不合：要數字給真假');
  bad((p) => { p.rules.push(R('r_bad', [['a', 'on.action', { actionId: 'q', label: 'q' }], ['b', 'var.set', { name: 'g', value: { prop: [A, 'secretKey'] } }]])); }, 'EXPR', '不在白名單的屬性');
  bad((p) => { p.rules[0].trigger = 'nope'; }, 'NO_TRIGGER', 'trigger 指向不存在的節點');
  bad((p) => { p.rules.push(JSON.parse(JSON.stringify(p.rules[0]))); }, 'DUP_ID', '規則 id 重複');
  bad((p) => { delete p.manifest.maxRounds; }, 'SCHEMA', 'maxRounds 必填');
  bad((p) => { p.schemaVersion = 2; }, 'VERSION', '更新的格式版本拒絕');
  bad((p) => { p.boards[0].tiles[1].adjacent = [{ to: 'nowhere', kind: 'road' }]; }, 'REF', '相鄰地塊不存在');
  bad((p) => { p.boards[0].tiles[1].tileId = 'k12'; }, 'BAD_ID', '地塊 id 撞到保留 id');
  bad((p) => { p.boards[0].portals = [{ to: 'x' }]; }, 'RESEARCH', '跨棋盤傳送門');
  bad((p) => { p.cards[0].count = 9; p.cards[0].limit = { perDeck: 2 }; }, 'SCHEMA', '張數超過每副上限');
  bad((p) => { p.cards[0].skill.ruleRef = 'r_nope'; }, 'REF', '卡牌綁定的規則不存在');
  bad((p) => { p.manifest.name = 'x'.repeat(2500); }, 'LIMIT', '字串太長');
  bad((p) => { p.meta = { notes: [] }; p.meta.notes.length = 0; p.statuses = new Array(5000).fill({ id: 'a', name: 'a' }); }, 'LIMIT', '陣列太長');
  bad((p) => { let o = {}; const root = o; for (let i = 0; i < 40; i++) { o.a = {}; o = o.a; } p.meta = { notes: '' }; p.manifest.cover = root; }, 'LIMIT', '巢狀太深');
  {
    const p = base(); p.rules.push(R('r_bad', [['a', 'on.action', { actionId: 'q', label: 'q' }], ['b', 'var.add', { name: 'g', value: lit(1) }], ['c', 'var.add', { name: 'g', value: lit(1) }]], [['a', 'then', 'b']]));
    p.manifest.weird = '<script>alert(1)</script>';
    const r = V.project(p);
    t.ok(r.ok && r.warnings.some((w) => w.code === 'UNREACHABLE') && r.warnings.some((w) => w.code === 'UNKNOWN_FIELD'), '到不了的節點、不認得的欄位 → 警告');
    t.ok(r.project.manifest.weird === undefined, '不認得的欄位被丟掉');
    const p2 = base(); p2.dice[0].weights = [1, 1, 1, 1, 1, 5];
    t.eq(V.project(p2).project.manifest.dice, 'weighted', '有權重的骰子 → manifest.dice＝weighted（公平標示）');
    t.eq(BR.manifestOf(p2).dice, 'weighted', '引擎 manifest 也標 weighted');
    const p3 = base(); p3.rules = p3.rules.filter((x) => x.id !== 'r_end');
    t.ok(!V.project(p3).ok, '沒有任何玩家行動 → 拒絕');
    t.ok(V.project(base()).warnings.some((w) => w.code === 'NO_END') && !V.project(base(), { strict: true }).ok, '沒有勝負節點：平常警告、strict 拒絕');
  }
  {
    // 危險鍵：JSON.parse 出來的 __proto__ 是自己的屬性
    const evil = JSON.parse(JSON.stringify(base()).replace('"manifest":{', '"manifest":{"__proto__":{"polluted":1},'));
    const r = V.project(evil);
    t.ok(!r.ok && r.errors[0].code === 'DANGEROUS_KEY', '__proto__ 鍵直接拒絕');
    t.ok(({}).polluted === undefined, '原型沒有被污染');
    const evil2 = JSON.parse(JSON.stringify(base()).replace('"rules"', '"constructor":{"prototype":{}},"rules"'));
    t.ok(!V.project(evil2).ok, 'constructor／prototype 鍵拒絕');
    t.throws(() => BR.adapter(evil), 'PROJECT_INVALID', '轉接器也拒絕不合格的專案');
  }
  t.section('匯入：壞檔一律拒絕');
  {
    const wrap = (p) => JSON.stringify({ fmt: 'warmth-boardgame-project', v: 1, name: '測試', project: p });
    t.eq(V.parse('not json').errors[0].code, 'NOT_JSON', '不是 JSON');
    t.eq(V.parse('{"fmt":"other"}').errors[0].code, 'NOT_PROJECT', '外層格式不對');
    t.eq(V.parse(wrap(base()).replace('"manifest":{', '"manifest":{"__proto__":{"x":1},')).errors[0].code, 'DANGEROUS_KEY', '解析時就擋 __proto__');
    t.eq(V.parse('x'.repeat(2 * 1024 * 1024 + 10)).errors[0].code, 'TOO_LARGE', '超過 2 MB');
    t.ok(V.parse(wrap(base())).ok, '好的檔案通過解析');
    const store = t.load('os/bg-store.js');
    const bads = [
      ['未知節點', (p) => { p.rules[0].nodes[1].type = 'system.exec'; }],
      ['script 字串當節點參數', (p) => { p.rules[0].nodes[1].params = { code: 'fetch("x")' }; p.rules[0].nodes[1].type = 'js'; }],
      ['缺 maxRounds', (p) => { delete p.manifest.maxRounds; }]
    ];
    for (const [label, mut] of bads) {
      const p = base(); mut(p);
      const r = await store.importProject(wrap(p), V.project);
      t.ok(!r.ok && r.errors.length && /[一-鿿]/.test(r.errors[0].msg), '匯入「' + label + '」被拒絕');
    }
    const good = await store.importProject(wrap(Object.assign(base(), { manifest: Object.assign(base().manifest, { name: '<img src=x onerror=alert(1)>' }) })), V.project);
    t.ok(good.ok && good.project && good.project.data.manifest.name === '<img src=x onerror=alert(1)>', '含 HTML 的名稱原樣當文字保存（畫面負責跳脫，不執行）');
    const tpl = t.load('os/bg-templates/rose-nocturne.js');
    const r2 = await store.importProject(wrap(tpl), V.project);
    t.ok(r2.ok, '模板匯出再匯入通過驗證');
  }

  // ───────── 覆蓋率：每一種 Slice 1 節點都有測到 ─────────
  t.section('每一種節點都有單元測試');
  const missing = N.list().filter((d) => !tested.has(d.type)).map((d) => d.type);
  t.eq(missing, [], '沒有測到的節點');
  t.note('節點 ' + N.count() + ' 種（Slice 1 生效 ' + N.list({ slice: 1 }).length + ' 種），每一種都有測試');
};

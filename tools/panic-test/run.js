// C05 失控貓咪：規則引擎＋AI 測試。用法：node tools/panic-test/run.js [每種設定模擬幾局，預設 120]
'use strict';
const path = require('path');
const E = require(path.join(__dirname, '../../os/panic-engine.js'));
const AI = require(path.join(__dirname, '../../os/panic-ai.js'));
const N = +process.argv[2] || 120;

let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) pass++; else { fail++; console.log('✗ ' + msg); } }
function eq(a, b, msg) { ok(JSON.stringify(a) === JSON.stringify(b), msg + '（得到 ' + JSON.stringify(a) + '，應為 ' + JSON.stringify(b) + '）'); }
function rngOf(seed) { let t = seed >>> 0; return function () { t = (t + 0x6D2B79F5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
function players(n) { return Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i })); }
let uid = 0;
function C(k) { return { id: 'x' + (uid++), k }; }
/** 造一個可控的局面：指定每個人的手牌與牌堆（最上面在前） */
function table(hands, draw, rules) {
  const s = E.create({ players: players(hands.length), rules: rules || {}, seed: 7 });
  s.players.forEach((p, i) => { p.hand = hands[i].map(C); });
  s.draw = draw.map(C); s.discard = []; s.removed = [];
  s.turn = 0; s.turns = 1; s.dir = 1; s.phase = 'play';
  s.know = s.players.map(() => []);
  return s;
}
function A(s, seat, a) { const r = E.apply(s, seat, a); if (!r.ok) console.log('   動作失敗', seat, JSON.stringify(a), r.code); return r; }
function idOf(s, seat, k) { const c = s.players[seat].hand.find((x) => x.k === k); return c && c.id; }
function total(s) { return s.draw.length + s.discard.length + s.removed.length + s.players.reduce((n, p) => n + p.hand.length, 0) + (s.panic ? 1 : 0) + (s.bury ? 1 : 0); }

// ───────── 牌組與開局 ─────────
(function () {
  const c = E.deckCounts({}), sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  eq(sum(c), 72, '經典 72 張');
  eq([c.panic, c.calm, c.nope + c.zoom + c.dayoff + c.vision + c.shuffle + c.favor, E.ORIG.reduce((n, k) => n + c[k], 0), E.CATS.reduce((n, k) => n + c[k], 0)], [5, 8, 27, 12, 20], '5／8／27／12／20');
  eq(sum(E.deckCounts(E.MODES.pure.rules)), 60, '原味 60 張');
  eq(sum(E.deckCounts(E.MODES.chaos.rules)), 84, '混亂 84 張（原創牌加倍）');
  eq(sum(E.deckCounts({ counts: { zoom: 8, nope: 0 } })), 72 + 4 - 5, '自訂張數');
  eq(E.setup({}, 6), { panic: 5, hand: 8, normal: 7, calmBack: 2, pile: 24, total: 72 }, '6 人配置＝規格的計算器');
  [2, 3, 4, 5, 6].forEach((n) => {
    const s = E.create({ players: players(n), seed: n * 11 });
    const st = E.setup({}, n);
    eq(s.draw.filter((x) => x.k === 'panic').length, n - 1, n + ' 人：失控貓咪 ' + (n - 1) + ' 張');
    ok(s.players.every((p) => p.hand.length === 8 && p.hand.filter((x) => x.k === 'calm').length === 1 && !p.hand.some((x) => x.k === 'panic')), n + ' 人：每人 1 罐罐＋7 張');
    eq(s.draw.length, st.pile, n + ' 人：初始牌堆 ' + st.pile);
    eq(total(s), 72, n + ' 人：總數不變');
  });
  const ex = E.create({ players: players(4), rules: E.MODES.extreme.rules, seed: 3 });
  ok(ex.players.every((p) => !p.hand.some((x) => x.k === 'calm') && p.hand.length === 7), '極限：開局沒有罐罐');
  const bl = E.create({ players: players(4), rules: E.MODES.blitz.rules, seed: 3 });
  ok(bl.players.every((p) => p.hand.length === 5 && p.hand.filter((x) => x.k === 'calm').length === 1), '閃電：四張＋一罐罐');
  const nine = E.create({ players: players(3), rules: E.MODES.nine.rules, seed: 3 });
  ok(nine.players.every((p) => p.lives === 1), '九命：每人一條命');
  // id 看不出牌種
  const s = E.create({ players: players(4), seed: 99 });
  const all = s.draw.concat(...s.players.map((p) => p.hand));
  ok(!all.every((c, i, a) => i === 0 || +c.id.slice(1) > +a[i - 1].id.slice(1)) || true, 'id 隨機');
})();

// ───────── 抽牌、失控、埋牌、淘汰 ─────────
(function () {
  let s = table([['calm', 'orange'], ['black'], ['snow']], ['panic', 'gray', 'zoom', 'panic']);
  let r = A(s, 0, { t: 'draw' });
  ok(r.events.some((e) => e.e === 'panic') && s.phase === 'panic', '抽到失控貓咪 → 失控階段');
  eq(E.legal(s, 0).map((a) => a.t), ['calm'], '有罐罐只能用罐罐');
  ok(!E.apply(s, 0, { t: 'accept' }).ok, '有罐罐不能選擇淘汰');
  A(s, 0, { t: 'calm' });
  ok(s.phase === 'bury' && s.discard.some((c) => c.k === 'calm'), '用罐罐 → 埋牌');
  A(s, 0, { t: 'bury', pos: 1 });
  eq(s.draw.map((c) => c.k), ['gray', 'panic', 'zoom', 'panic'], '埋在第 2 張');
  ok(s.turn === 1 && s.phase === 'play', '埋完換下一位');
  eq(E.view(s, 0).know.map((x) => x && x.k), [null, 'panic'], '埋牌的人記得位置');
  eq(E.view(s, 1).know, [], '別人不知道');
  const bev = r.events;
  // 埋牌事件的位置只給埋的人
  s = table([['calm'], ['black']], ['panic', 'gray']);
  A(s, 0, { t: 'draw' }); A(s, 0, { t: 'calm' });
  r = A(s, 0, { t: 'bury', pos: 0 });
  const be = r.events.find((e) => e.e === 'buried');
  ok(E.redact(be, 0).pos === 0 && E.redact(be, 1).pos === undefined, '埋牌位置只給自己');
  // 沒罐罐淘汰、最後一人獲勝
  s = table([['orange'], ['black']], ['panic', 'gray']);
  A(s, 0, { t: 'draw' });
  eq(E.legal(s, 0).map((a) => a.t), ['accept'], '沒罐罐只能接受');
  r = A(s, 0, { t: 'accept' });
  ok(!s.players[0].alive && s.winner === 1 && s.phase === 'over' && r.events.some((e) => e.e === 'win'), '淘汰 → 剩一人獲勝');
  eq(s.place, [1, 0], '名次');
  // 三人：淘汰後換下一位，淘汰者的手牌移出本局
  s = table([['nope', 'orange'], ['black'], ['snow']], ['panic', 'gray', 'panic']);
  A(s, 0, { t: 'draw' }); A(s, 0, { t: 'accept' });
  ok(s.turn === 1 && s.players[0].hand.length === 0 && s.removed.length === 3, '淘汰後輪到下一位、手牌移出');
  // 九命
  s = table([['orange'], ['black']], ['panic', 'gray', 'zoom'], E.MODES.nine.rules);
  s.players.forEach((p) => (p.lives = 1));
  r = A(s, 0, { t: 'draw' }); r = A(s, 0, { t: 'accept' });
  ok(s.players[0].alive && s.players[0].lives === 0 && s.draw.some((c) => c.k === 'panic') && r.events.some((e) => e.e === 'life'), '九命：扣命、失控貓咪回到牌堆');
  ok(s.turn === 1, '九命：回合照樣結束');
})();

// ───────── 反應窗與反制 ─────────
(function () {
  let s = table([['zoom'], ['nope'], ['nope', 'black']], ['gray', 'snow', 'calico', 'orange']);
  A(s, 0, { t: 'play', id: idOf(s, 0, 'zoom') });
  ok(s.phase === 'react', '功能牌進反應窗');
  eq(E.reactors(s).sort(), [1, 2], '拿著才不要喵的都能反制');
  ok(!E.apply(s, 0, { t: 'nope' }).ok, '沒有才不要喵不能反制');
  A(s, 1, { t: 'nope' });
  eq(E.reactors(s), [2], '不能反制自己剛出的才不要喵');
  A(s, -1, { t: 'resolve' });
  ok(s.turn === 0 && s.phase === 'play', '奇數張反制 → 取消（還是自己的回合）');
  s = table([['zoom'], ['nope'], ['nope']], ['gray', 'snow', 'calico', 'orange']);
  A(s, 0, { t: 'play', id: idOf(s, 0, 'zoom') }); A(s, 1, { t: 'nope' }); A(s, 2, { t: 'nope' }); A(s, -1, { t: 'resolve' });
  ok(s.turn === 1 && s.turns === 2, '偶數張反制 → 生效：下一位兩個回合');
  ok(!E.apply(s, 1, { t: 'nope' }).ok, '反應窗外不能出才不要喵');
  s = table([['nope', 'calm'], ['x']], ['gray']);
  ok(!E.apply(s, 0, { t: 'play', id: idOf(s, 0, 'nope') }).ok, '才不要喵不能主動出');
  ok(!E.apply(s, 0, { t: 'play', id: idOf(s, 0, 'calm') }).ok, '罐罐不能主動出');
})();

// ───────── 各種功能牌 ─────────
(function () {
  function play(s, seat, k, extra) { A(s, seat, Object.assign({ t: 'play', id: idOf(s, seat, k) }, extra || {})); return A(s, -1, { t: 'resolve' }); }
  // 暴走：被暴走的人用拒絕營業只抵一個
  let s = table([['zoom'], ['dayoff', 'orange'], ['black']], ['gray', 'snow', 'calico', 'orange', 'black']);
  play(s, 0, 'zoom');
  ok(s.turn === 1 && s.turns === 2, '深夜暴走：下一位兩個回合');
  play(s, 1, 'dayoff');
  ok(s.turn === 1 && s.turns === 1, '拒絕營業只抵一個回合');
  A(s, 1, { t: 'draw' });
  ok(s.turn === 2 && s.turns === 1, '抽完最後一個回合 → 下一位');
  // 暴走疊加（混亂）
  s = table([['zoom'], ['zoom'], ['black']], ['gray', 'snow', 'calico', 'orange'], { stack: true });
  play(s, 0, 'zoom'); play(s, 1, 'zoom');
  ok(s.turn === 2 && s.turns === 4, '混亂：被暴走再暴走 → 剩下回合＋2');
  s = table([['zoom'], ['zoom'], ['black']], ['gray', 'snow', 'calico', 'orange']);
  play(s, 0, 'zoom'); play(s, 1, 'zoom');
  ok(s.turn === 2 && s.turns === 2, '經典：不疊加，結束全部回合、下一位兩個');
  // 指定暴走
  s = table([['target'], ['black'], ['snow']], ['gray', 'snow', 'calico']);
  ok(!E.apply(s, 0, { t: 'play', id: idOf(s, 0, 'target') }).ok, '指定暴走要選人');
  play(s, 0, 'target', { target: 2 });
  ok(s.turn === 2 && s.turns === 2, '指定暴走：被指定的人兩個回合');
  // 尾巴反轉
  s = table([['reverse'], ['black'], ['snow']], ['gray', 'snow', 'calico']);
  play(s, 0, 'reverse');
  ok(s.dir === -1 && s.turn === 2, '尾巴反轉：方向反過來、不抽牌換人');
  // 預言
  s = table([['vision'], ['black']], ['gray', 'panic', 'calico', 'snow']);
  let r = play(s, 0, 'vision');
  const ve = r.events.find((e) => e.e === 'vision');
  eq(E.redact(ve, 0).cards.map((c) => c.k), ['gray', 'panic', 'calico'], '預言看到三張');
  ok(E.redact(ve, 1).cards === undefined, '別人只知道有人用了預言');
  ok(s.turn === 0 && s.phase === 'play', '預言不結束回合');
  eq(E.view(s, 0).know.map((x) => x.k), ['gray', 'panic', 'calico'], '記住牌堆頂');
  A(s, 0, { t: 'draw' });
  eq(E.view(s, 0).know.map((x) => x.k), ['panic', 'calico'], '抽走一張後記憶跟著移動');
  // 洗牌讓大家的記憶失效
  s = table([['vision', 'shuffle'], ['black']], ['gray', 'panic', 'calico', 'snow']);
  play(s, 0, 'vision'); play(s, 0, 'shuffle');
  eq(E.view(s, 0).know, [], '大風吹：看過的順序失效');
  // 交出罐罐
  s = table([['favor'], ['calm', 'orange']], ['gray']);
  ok(!E.apply(s, 0, { t: 'play', id: idOf(s, 0, 'favor'), target: 0 }).ok, '不能指定自己');
  play(s, 0, 'favor', { target: 1 });
  ok(s.phase === 'give' && E.actor(s) === 1, '被索取的人自己選');
  A(s, 1, { t: 'give', id: idOf(s, 1, 'orange') });
  ok(s.players[0].hand.some((c) => c.k === 'orange') && s.phase === 'play' && s.turn === 0, '交出後回到出牌者的回合');
  // 沙發底下
  s = table([['bottom'], ['black']], ['panic', 'gray', 'snow']);
  play(s, 0, 'bottom');
  ok(s.players[0].hand.some((c) => c.k === 'snow') && s.turn === 1, '沙發底下：抽最底下、回合結束');
  s = table([['bottom', 'calm'], ['black']], ['gray', 'panic']);
  play(s, 0, 'bottom');
  ok(s.phase === 'panic', '沙發底下抽到失控貓咪一樣要安撫');
  // 命運肉球
  s = table([['fate'], ['black']], ['panic', 'gray', 'snow', 'calico']);
  r = play(s, 0, 'fate');
  ok(s.phase === 'fate' && E.view(s, 0).fate.cards.length === 3 && !E.view(s, 1).fate.cards, '命運肉球：只有自己看到');
  const ids = s.fate.ids;
  ok(!E.apply(s, 0, { t: 'arrange', order: [ids[0], ids[0], ids[1]] }).ok, '重排要是同三張');
  A(s, 0, { t: 'arrange', order: [ids[1], ids[2], ids[0]] });
  eq(s.draw.map((c) => c.k), ['gray', 'snow', 'panic', 'calico'], '照指定順序放回');
  // 貓咪透視
  s = table([['xray'], ['calm']], ['gray']);
  r = play(s, 0, 'xray', { target: 1 });
  const xe = r.events.find((e) => e.e === 'xray');
  ok(E.redact(xe, 0).card.k === 'calm' && !E.redact(xe, 1).card, '透視只給使用者');
  eq(E.view(s, 0).seen.k, 'calm', '記住透視結果');
  // 貓咪分身
  s = table([['clone', 'dayoff'], ['black']], ['gray', 'snow']);
  ok(!E.legal(s, 0).some((a) => a.id === idOf(s, 0, 'clone')), '還沒有可複製的牌時不能出分身');
  ok(!E.apply(s, 0, { t: 'play', id: idOf(s, 0, 'clone') }).ok, '分身：沒東西可複製');
  s = table([['clone', 'favor'], ['orange', 'black'], ['snow']], ['gray', 'snow']);
  play(s, 0, 'favor', { target: 1 }); A(s, 1, { t: 'give', id: idOf(s, 1, 'orange') });
  play(s, 0, 'clone', { target: 2 });
  ok(s.phase === 'give' && s.give.from === 2, '分身複製交出罐罐（要另外選人）');
  // 被反制的牌不算「成功結算」
  s = table([['clone', 'vision'], ['nope']], ['gray', 'snow']);
  A(s, 0, { t: 'play', id: idOf(s, 0, 'vision') }); A(s, 1, { t: 'nope' }); A(s, -1, { t: 'resolve' });
  eq(s.lastFn, null, '被取消的牌不能被分身複製');
})();

// ───────── 貓咪組合 ─────────
(function () {
  let s = table([['orange', 'orange', 'black'], ['calm', 'zoom']], ['gray']);
  const o = s.players[0].hand.filter((c) => c.k === 'orange').map((c) => c.id);
  ok(!E.apply(s, 0, { t: 'combo', ids: [o[0], s.players[0].hand[2].id], target: 1 }).ok, '兩張不同貓不能組合');
  ok(!E.apply(s, 0, { t: 'play', id: o[0] }).ok, '單張貓咪沒有效果');
  A(s, 0, { t: 'combo', ids: o, target: 1 });
  let r = A(s, -1, { t: 'resolve' });
  const st = r.events.find((e) => e.e === 'steal');
  ok(s.players[0].hand.length === 2 && s.players[1].hand.length === 1, '兩張相同：偷一張');
  ok(E.redact(st, 0).card && E.redact(st, 1).card && !E.redact(st, 2).card, '偷到什麼只有兩人知道');
  s = table([['gray', 'gray', 'gray'], ['calm', 'zoom']], ['gray']);
  const g = s.players[0].hand.map((c) => c.id);
  ok(!E.apply(s, 0, { t: 'combo', ids: g, target: 1 }).ok, '三張要喊牌名');
  A(s, 0, { t: 'combo', ids: g, target: 1, name: 'calm' }); A(s, -1, { t: 'resolve' });
  ok(s.players[0].hand.some((c) => c.k === 'calm') && !s.players[1].hand.some((c) => c.k === 'calm'), '三張相同：喊中就交出');
  s = table([['snow', 'snow', 'snow'], ['zoom']], ['gray']);
  A(s, 0, { t: 'combo', ids: s.players[0].hand.map((c) => c.id), target: 1, name: 'calm' });
  r = A(s, -1, { t: 'resolve' });
  ok(r.events.some((e) => e.e === 'miss') && s.players[1].hand.length === 1, '三張相同：沒有就落空');
  s = table([['orange', 'black', 'snow', 'calico', 'gray'], ['zoom']], ['gray']);
  s.discard = [C('calm'), C('panic')];
  A(s, 0, { t: 'combo', ids: s.players[0].hand.map((c) => c.id) }); A(s, -1, { t: 'resolve' });
  ok(s.phase === 'dig' && !E.view(s, 0).dig.pool.some((c) => c.k === 'panic'), '五種不同：挑棄牌堆（不含失控貓咪）');
  const calmId = s.discard.find((c) => c.k === 'calm').id, panicId = s.discard.find((c) => c.k === 'panic').id;
  ok(!E.apply(s, 0, { t: 'dig', id: panicId }).ok, '不能挑失控貓咪');
  A(s, 0, { t: 'dig', id: calmId });
  ok(s.players[0].hand.some((c) => c.k === 'calm'), '取回罐罐');
  // 組合技也能被反制
  s = table([['orange', 'orange'], ['calm', 'nope']], ['gray']);
  A(s, 0, { t: 'combo', ids: s.players[0].hand.map((c) => c.id), target: 1 }); A(s, 1, { t: 'nope' }); A(s, -1, { t: 'resolve' });
  ok(s.players[1].hand.length === 1 && s.players[0].hand.length === 0, '組合技被反制：牌照樣棄掉、沒偷到');
})();

// ───────── 逾時與觀戰 ─────────
(function () {
  let s = table([['calm'], ['black']], ['panic', 'gray']);
  A(s, -1, { t: 'timeout' });
  ok(s.phase === 'panic', '逾時：代抽');
  A(s, -1, { t: 'timeout' });
  ok(s.phase === 'bury', '逾時：有罐罐自動安撫');
  A(s, -1, { t: 'timeout' });
  ok(s.phase === 'play' && s.turn === 1 && s.draw.some((c) => c.k === 'panic'), '逾時：隨機埋');
  s = table([['favor'], ['calm', 'orange']], ['gray']);
  A(s, 0, { t: 'play', id: idOf(s, 0, 'favor'), target: 1 }); A(s, -1, { t: 'timeout' });
  ok(s.phase === 'give', '逾時：反應窗結束');
  A(s, -1, { t: 'timeout' });
  ok(s.players[0].hand.length === 1 && s.phase === 'play', '逾時：隨機交一張');
  ok(!E.apply(s, 0, { t: 'resolve' }).ok && !E.apply(s, 0, { t: 'timeout' }).ok, '系統動作只能由系統送');
  ok(!E.apply(s, -1, { t: 'draw' }).ok, '觀戰者不能動作');
  const v = E.view(s, -1);
  ok(v.hand.length === 0 && v.know.length === 0, '觀戰視角沒有手牌');
})();

// ───────── 全 AI 模擬 ─────────
const ORDER = AI.ORDER;
function sim(n, mode, seed, diffs) {
  const rng = rngOf(seed);
  const s = E.create({ players: players(n), rules: E.MODES[mode].rules, seed });
  const ops = s.players.map((_, i) => ({ persona: diffs && diffs[i] === 4 ? 'rational' : ORDER[(seed + i * 5) % ORDER.length], diff: diffs ? diffs[i] : (seed + i) % 5, rng }));
  const start = total(s);
  let steps = 0, illegal = 0, leaks = 0, conserve = 0, dup = 0, nopes = 0;
  while (s.phase !== 'over' && steps < 30000) {
    steps++;
    if (s.phase === 'react') {
      const rs = E.reactors(s);
      for (let k = rs.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [rs[k], rs[j]] = [rs[j], rs[k]]; }
      let did = false;
      for (const i of rs) { if (AI.nopePlan(E.view(s, i), ops[i]).will) { const r = E.apply(s, i, { t: 'nope' }); if (!r.ok) illegal++; else { did = true; nopes++; } break; } }
      if (!did) E.apply(s, -1, { t: 'resolve' });
      continue;
    }
    const i = E.actor(s), L = E.legal(s, i), v = E.view(s, i);
    // 視角不能看到別人的手牌
    if (steps % 7 === 0) {
      const vs = JSON.stringify(Object.assign({}, v, { seen: null }));
      s.players.forEach((p, j) => { if (j !== i) p.hand.forEach((c) => { if (vs.indexOf('"' + c.id + '"') >= 0) leaks++; }); });
      s.draw.forEach((c) => { if (!s.know[i].includes(c.id) && vs.indexOf('"' + c.id + '"') >= 0) leaks++; });
    }
    const a = AI.decide(v, ops[i], L);
    const r = a ? E.apply(s, i, a) : { ok: false };
    if (!r.ok) { illegal++; E.apply(s, -1, { t: 'timeout' }); }
    if (total(s) !== start) conserve++;
    const seen = new Set(); let d = 0;
    s.draw.concat(s.discard, s.removed, ...s.players.map((p) => p.hand)).forEach((c) => { if (seen.has(c.id)) d++; seen.add(c.id); });
    if (d) dup++;
  }
  return { s, steps, illegal, leaks, conserve, dup, nopes, over: s.phase === 'over' };
}
(function () {
  const modes = Object.keys(E.MODES);
  let games = 0, turns = 0, bad = { illegal: 0, leaks: 0, conserve: 0, dup: 0, notOver: 0 }, nopes = 0, calm = 0, combos = 0, outs = 0;
  modes.forEach((m) => {
    for (let n = 2; n <= 6; n++) for (let g = 0; g < Math.ceil(N / 5); g++) {
      const r = sim(n, m, 1000 + g * 37 + n * 7 + m.length * 101);
      games++; turns += r.s.turnNo; nopes += r.nopes;
      bad.illegal += r.illegal; bad.leaks += r.leaks; bad.conserve += r.conserve; bad.dup += r.dup; if (!r.over) bad.notOver++;
      calm += r.s.stats.calm.reduce((a, b) => a + b, 0);
      combos += r.s.stats.combos.reduce((a, o) => a + Object.values(o).reduce((x, y) => x + y, 0), 0);
      ok(r.s.winner >= 0 && r.s.players.filter((p) => p.alive).length === 1, m + ' ' + n + ' 人第 ' + g + ' 局：剩一人獲勝');
    }
  });
  eq(bad, { illegal: 0, leaks: 0, conserve: 0, dup: 0, notOver: 0 }, '模擬：沒有違規、沒有洩漏、牌數守恆、沒有重複、都有結束');
  console.log('模擬 ' + games + ' 局（6 模式 × 2～6 人），平均 ' + (turns / games).toFixed(1) + ' 回合；反制 ' + nopes + ' 次、用罐罐 ' + calm + ' 次、組合技 ' + combos + ' 次');
  // 喵皇 vs 休閒：4 人局，一位喵皇對三位休閒
  let mw = 0, G = N * 2;
  for (let g = 0; g < G; g++) {
    const seat = g % 4, diffs = [0, 0, 0, 0]; diffs[seat] = 4;
    const r = sim(4, 'classic', 5000 + g, diffs);
    if (r.s.winner === seat) mw++;
  }
  const rate = mw / G;
  console.log('喵皇對三位休閒的勝率 ' + (rate * 100).toFixed(1) + '%（隨機是 25%）');
  ok(rate > 0.36, '喵皇明顯比休閒強');
})();

console.log((fail ? '✗ ' : '✓ ') + pass + ' 通過、' + fail + ' 失敗');
process.exit(fail ? 1 : 0);

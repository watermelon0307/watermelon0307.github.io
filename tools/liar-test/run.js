// 謊言公館 LIAR'S MANOR：規則與 AI 測試（node tools/liar-test/run.js [局數]）
'use strict';
const path = require('path');
const E = require(path.join(__dirname, '../../os/liar-engine.js'));
const AI = require(path.join(__dirname, '../../os/liar-ai.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✘ ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '（得到 ' + JSON.stringify(a) + '，應為 ' + JSON.stringify(b) + '）');
const players = (n) => Array.from({ length: n }, (_, i) => ({ name: 'P' + (i + 1) }));
const throws = (f) => { try { f(); return false; } catch (e) { return true; } };
function sect(t) { console.log('▸ ' + t); }
function seeded(seed) { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
// 直接排好手牌（測試用）
function rig(n, hands, target, first, badges) {
  const s = E.setup({ players: players(n), rules: { badges: badges || 3 }, seed: 7, first: first || 0 });
  let id = 0;
  s.players.forEach((p, i) => { p.hand = (hands[i] || []).map((k) => ({ id: 'x' + (++id), k })); });
  s.round.target = target; s.round.turn = first || 0; s.round.starter = first || 0;
  return s;
}

sect('牌組');
[[2, 20], [3, 20], [4, 20], [5, 27], [6, 30]].forEach(([n, tot]) => {
  const d = E.deckFor(n);
  eq(d.total, tot, n + ' 人牌組總數');
  eq(d.sun === d.moon && d.moon === d.star, true, n + ' 人：三種天體一樣多');
  ok(d.total >= n * 5, n + ' 人：每人 5 張發得完');
});
eq(E.deckFor(4), { sun: 6, moon: 6, star: 6, ill: 2, total: 20 }, '四人標準牌組＝太陽、月亮、星辰各 6＋幻象 2');
ok(throws(() => E.setup({ players: players(1) })), '1 人不能開局');
ok(throws(() => E.setup({ players: players(7) })), '7 人不能開局');
[2, 3, 4, 5, 6].forEach((n) => {
  const s = E.setup({ players: players(n), seed: n });
  ok(s.players.every((p) => p.hand.length === 5), n + ' 人：每人 5 張');
  const ids = new Set(); s.players.forEach((p) => p.hand.forEach((c) => ids.add(c.id)));
  eq(ids.size, n * 5, n + ' 人：沒有重複的牌');
  ok(E.SYMS.indexOf(s.round.target) >= 0, n + ' 人：目標是三種天體之一（不會是幻象）');
  ok(s.players.every((p) => p.badges === 3), '預設 3 枚信譽');
});
eq(E.setup({ players: players(3), rules: { badges: 9 } }).players[0].badges, 5, '信譽最多 5 枚');
eq(E.setup({ players: players(3), rules: { badges: 0 } }).players[0].badges, 3, '信譽 0 → 回到預設 3');
eq(E.setup({ players: players(3), rules: { badges: 1 } }).players[0].badges, 1, '信譽可以設 1 枚');
// 同一個種子＝同一副牌
eq(E.setup({ players: players(4), seed: 42 }).players.map((p) => p.hand.map((c) => c.k)), E.setup({ players: players(4), seed: 42 }).players.map((p) => p.hand.map((c) => c.k)), '同一個種子發出一樣的牌');

sect('出牌');
let s = rig(3, [['moon', 'sun', 'star', 'ill', 'moon'], ['sun', 'sun', 'star', 'star', 'moon'], ['moon', 'moon', 'ill', 'sun', 'star']], 'moon');
eq(E.legal(s, 0), { play: true, challenge: false }, '第一手：只能出牌、不能揭穿');
eq(E.legal(s, 1), { play: false, challenge: false }, '不是你的回合：什麼都不能做');
ok(!E.play(s, 0, []).ok, '至少出 1 張');
ok(!E.play(s, 0, ['x1', 'x2', 'x3', 'x4']).ok, '最多出 3 張');
ok(!E.play(s, 0, ['x6']).ok, '不能出別人的牌');
ok(!E.play(s, 0, ['x1', 'x1']).ok, '同一張不能出兩次');
let r = E.play(s, 0, ['x1', 'x4']);
ok(r.ok && s.round.plays[0].lie === false, '月亮＋幻象宣稱 2 張月亮＝屬實');
eq(s.players[0].hand.length, 3, '出牌後手牌減少');
eq(s.round.turn, 1, '輪到下一位');
eq(E.legal(s, 1), { play: true, challenge: true }, '下一位：可以出牌，也可以揭穿');
r = E.play(s, 1, ['x7']);
ok(r.ok && s.round.plays[1].lie === true, '打出星辰卻宣稱月亮＝說謊');

sect('揭穿');
r = E.challenge(s, 2);
let rv = r.ev.find((e) => e.t === 'reveal');
ok(rv && rv.lie && rv.loser === 1, '揭穿說謊的人：說謊者失去信譽');
eq(s.players[1].badges, 2, '說謊者 3 → 2');
eq(s.players[2].stats.chOk, 1, '揭穿成功記一次');
eq(s.players[0].stats.hidden, 0, '屬實的牌不算騙過');
eq(s.phase, 'reveal', '揭曉之後等下一輪');
ok(!E.play(s, 0, ['x2']).ok, '揭曉時不能出牌');
r = E.nextRound(s);
ok(r.ok && s.round.turn === 1, '下一輪由失去信譽的人先出');
ok(s.players.every((p) => p.hand.length === 5), '下一輪重新發 5 張');
eq(s.round.plays.length, 0, '下一輪桌面清空');
s = rig(3, [['moon', 'moon'], ['sun'], ['star']], 'moon');
E.play(s, 0, ['x1', 'x2']);
r = E.challenge(s, 1); rv = r.ev.find((e) => e.t === 'reveal');
ok(!rv.lie && rv.loser === 1, '全部屬實：揭穿的人失去信譽');
s = rig(3, [['ill', 'ill', 'sun'], ['sun'], ['star']], 'star');
E.play(s, 0, ['x1', 'x2']);
rv = E.challenge(s, 1).ev.find((e) => e.t === 'reveal');
ok(!rv.lie, '兩張幻象宣稱星辰＝屬實（幻象代替任何目標）');
s = rig(3, [['ill', 'sun'], ['sun'], ['star']], 'star');
E.play(s, 0, ['x1', 'x2']);
rv = E.challenge(s, 1).ev.find((e) => e.t === 'reveal');
ok(rv.lie, '幻象＋一張不對的＝還是說謊');
s = rig(3, [['moon'], ['moon', 'sun'], ['star', 'sun']], 'moon');
E.play(s, 0, ['x1']);
ok(!E.challenge(s, 0).ok, '不能揭穿自己');
E.play(s, 1, ['x2']);
eq(E.legal(s, 2).challenge, true, '只能揭穿上一手');
rv = E.challenge(s, 2).ev.find((e) => e.t === 'reveal');
eq(rv.p, 1, '揭穿的是上一手（不是更早的）');

sect('手牌出完與公館開牌');
s = rig(3, [['moon'], ['sun', 'sun'], ['star', 'star']], 'moon');
E.play(s, 0, ['x1']);
E.play(s, 1, ['x2']);
eq(s.round.turn, 2, '出完牌的人這一輪跳過');
r = E.play(s, 2, ['x4']);
eq(s.round.turn, 1, '0 號沒牌了：跳過，輪到 1 號');
r = E.play(s, 1, ['x3']);
eq(s.round.turn, 2, '1 號出完：輪到 2 號');
r = E.play(s, 2, ['x5']);
rv = r.ev.find((e) => e.t === 'reveal');
ok(rv && rv.kind === 'house' && rv.by === -1, '大家都出完：公館親自開最後一手');
ok(rv.lie && rv.loser === 2, '公館開牌：說謊就扣出牌的人');
s = rig(2, [['moon', 'moon'], ['sun']], 'moon');
E.play(s, 0, ['x1']);
r = E.play(s, 1, ['x3']);
eq(s.round.turn, 0, '對手出完最後一張：輪回來');
r = E.play(s, 0, ['x2']);
rv = r.ev.find((e) => e.t === 'reveal');
ok(rv && rv.kind === 'house' && !rv.lie && rv.loser === -1, '只剩自己有牌：公館開牌，屬實就沒有人扣');
eq(s.players[1].stats.hidden, 1, '沒被翻開的謊言算成功騙過');
r = E.nextRound(s);
ok(r.ok && s.round.turn === 1, '公館開牌屬實：換下一位先出');

sect('淘汰與勝負');
s = rig(3, [['sun'], ['moon'], ['star']], 'moon', 0, 1);
E.play(s, 0, ['x1']);
r = E.challenge(s, 1);
ok(s.players[0].out && s.phase === 'reveal', '信譽歸零：退場');
r = E.nextRound(s);
ok(s.players[0].hand.length === 0 && s.round.turn !== 0, '退場的人不再拿牌、不會輪到');
eq(s.round.turn, 1, '退場的人原本要先出：換下一位');
s.round.target = 'moon'; s.players[1].hand = [{ id: 'z1', k: 'sun' }]; s.players[2].hand = [{ id: 'z2', k: 'moon' }];
E.play(s, 1, ['z1']);
r = E.challenge(s, 2);
ok(s.phase === 'over' && s.winner === 2, '最後留下的人獲勝');
ok(r.ev.some((e) => e.t === 'over' && e.winner === 2), '結束事件帶勝利者');
ok(!E.nextRound(s).ok, '結束之後不能開下一輪');

sect('公開資訊（AI 與畫面只看這個）');
s = E.setup({ players: players(4), seed: 3 });
const v = E.view(s, 1);
eq(v.hand.length, 5, '看得到自己的手牌');
ok(JSON.stringify(v.players).indexOf('"k"') < 0, '別人的資料裡沒有牌面');
ok(v.players.every((p) => typeof p.cards === 'number'), '別人只看得到張數');
E.play(s, s.round.turn, [s.players[s.round.turn].hand[0].id]);
const v2 = E.view(s, (s.round.turn + 1) % 4);
ok(JSON.stringify(v2.plays).indexOf('"k"') < 0 && JSON.stringify(v2.plays).indexOf('lie') < 0, '桌上的牌：只有張數，沒有牌面也沒有真假');
ok(JSON.stringify(v2.top).indexOf('lie') < 0, '上一手：看不到真假');
ok(v2.hist.every((h) => 'lie' in h), '揭曉過的結果是公開的');
const vs = JSON.stringify(E.view(s, 2)); ok(vs.indexOf('seed') < 0, '看不到亂數種子（不能預測下一輪）');

sect('AI：機率與算牌');
ok(Math.abs(AI.atLeast(10, 3, 2, 0) - 1) < 1e-9, '超幾何：至少 0 張＝1');
ok(Math.abs(AI.atLeast(10, 3, 2, 1) - (1 - (7 * 6) / (10 * 9))) < 1e-9, '超幾何：至少 1 張');
eq(AI.atLeast(10, 3, 2, 3), 0, '超幾何：抽不到那麼多＝0');
// 我手上 5 張月亮類（4 月亮＋1 幻象），對手宣稱 3 張月亮：整副月亮＋幻象只有 8 張 → 一定說謊
s = rig(3, [['moon', 'moon', 'moon', 'moon', 'ill'], ['sun', 'sun', 'star', 'star', 'sun'], ['star', 'star', 'sun', 'sun', 'sun']], 'moon', 1);
E.play(s, 1, ['x6', 'x7', 'x8']);
let est = AI.pLie(E.view(s, 2), 3);
ok(est.p > 0.3 && !est.certain, '2 號沒有月亮：只能估機率');
eq(est.certain, false, '自己 5 張真牌＋對手宣稱 3 張＝剛好 8 張，還不能確定');
// 我握著 4 張、已經打出 1 張真的；1 號前後一共宣稱 4 張月亮 → 5＋4＞8，一定是他說謊
s = rig(3, [['sun', 'sun', 'star', 'star', 'sun'], ['star', 'sun', 'star', 'star', 'sun'], ['moon', 'moon', 'moon', 'moon', 'ill']], 'moon', 1);
E.play(s, 1, ['x6', 'x7']); E.play(s, 2, ['x11']); E.play(s, 0, ['x1']); E.play(s, 1, ['x8', 'x9']);
est = AI.pLie(E.view(s, 2), 3);
ok(est.certain && est.p === 1, '自己的真牌（手上＋打出去的）＋對手宣稱的超過整副 → 算得出一定說謊');
let d = AI.decide(E.view(s, 2), { persona: 'gentle', lv: 3 }, seeded(1));
eq(d.act, 'challenge', '算得出一定說謊：連保守的溫柔型也會揭穿（困難）');
est = AI.pLie(E.view(s, 2), 1);
ok(!est.certain, '新手不會算牌');
// 一張就宣稱一張，對手手上很多真牌的可能 → 機率低
s = rig(3, [['sun', 'sun', 'sun', 'star', 'star'], ['moon', 'moon', 'sun', 'star', 'ill'], ['sun', 'star', 'star', 'sun', 'sun']], 'moon', 1);
E.play(s, 1, ['x6']);
const pl1 = AI.pLie(E.view(s, 2), 3).p;
s = rig(3, [['sun', 'sun', 'sun', 'star', 'star'], ['moon', 'moon', 'sun', 'star', 'ill'], ['sun', 'star', 'star', 'sun', 'sun']], 'moon', 1);
E.play(s, 1, ['x6', 'x7', 'x8']);
const pl3 = AI.pLie(E.view(s, 2), 3).p;
ok(pl3 > pl1, '宣稱 3 張比宣稱 1 張更可疑（' + pl1.toFixed(2) + ' → ' + pl3.toFixed(2) + '）');

sect('AI：出牌合法、不偷看');
let illegal = 0, decisions = 0;
for (let g = 0; g < 300; g++) {
  const n = 2 + (g % 5), st = E.setup({ players: players(n), seed: 1000 + g });
  const rnd = seeded(g);
  for (let step = 0; step < 400 && st.phase !== 'over'; step++) {
    if (st.phase === 'reveal') { E.nextRound(st); continue; }
    const p = st.round.turn, view = E.view(st, p);
    const dd = AI.decide(view, { persona: AI.PERSONAS[(g + p) % 8].id, lv: 1 + ((g + p) % 4) }, rnd);
    decisions++;
    const res = dd.act === 'challenge' ? E.challenge(st, p) : E.play(st, p, dd.ids);
    if (!res.ok) { illegal++; break; }
    if (dd.act === 'play') {
      // AI 說的 lie 和實際一致
      const last = st.round && st.round.plays.length ? st.round.plays[st.round.plays.length - 1] : null;
      if (st.phase === 'play' && last && last.p === p && last.lie !== dd.lie) { illegal++; break; }
    }
  }
  if (st.phase !== 'over') illegal++;
}
eq(illegal, 0, '300 局全 AI：每一步都合法、每局都會結束（' + decisions + ' 次決定）');
// 偷看測試：把別人的手牌換掉，AI 的決定不能變
let peek = 0;
for (let g = 0; g < 200; g++) {
  const st = E.setup({ players: players(4), seed: 5000 + g });
  E.play(st, st.round.turn, [st.players[st.round.turn].hand[0].id]);
  const p = st.round.turn, a = AI.decide(E.view(st, p), { persona: 'rational', lv: 4 }, seeded(g));
  st.players.forEach((x, i) => { if (i !== p) x.hand = x.hand.map((c) => ({ id: c.id, k: c.k === 'sun' ? 'star' : 'sun' })); });
  st.round.plays.forEach((x) => { x.cards = x.cards.map((c) => ({ id: c.id, k: 'ill' })); x.lie = false; });
  const b = AI.decide(E.view(st, p), { persona: 'rational', lv: 4 }, seeded(g));
  if (JSON.stringify(a) !== JSON.stringify(b)) peek++;
}
eq(peek, 0, '換掉別人的牌與桌上的牌面：AI 的決定完全一樣（沒有偷看）');

sect('AI：人格與難度');
function tally(persona, lv, games) {
  let lies = 0, plays = 0, ch = 0, chances = 0, chOk = 0;
  for (let g = 0; g < games; g++) {
    const st = E.setup({ players: players(4), seed: 9000 + g }), rnd = seeded(g * 3 + 1);
    for (let step = 0; step < 400 && st.phase !== 'over'; step++) {
      if (st.phase === 'reveal') { E.nextRound(st); continue; }
      const p = st.round.turn, view = E.view(st, p);
      const prof = p === 0 ? { persona, lv } : { persona: 'rational', lv: 2 };
      const dd = AI.decide(view, prof, rnd);
      if (p === 0) { if (view.legal.challenge) { chances++; if (dd.act === 'challenge') ch++; } if (dd.act === 'play') { plays++; if (dd.lie) lies++; } }
      const res = dd.act === 'challenge' ? E.challenge(st, p) : E.play(st, p, dd.ids);
      if (p === 0 && dd.act === 'challenge') { const rv2 = res.ev.find((e) => e.t === 'reveal'); if (rv2 && rv2.lie) chOk++; }
    }
  }
  return { lie: lies / Math.max(1, plays), ch: ch / Math.max(1, chances), acc: chOk / Math.max(1, ch) };
}
const honest = tally('puppy', 2, 120), schemer = tally('schemer', 2, 120), aggro = tally('tsundere', 2, 120), safe = tally('gentle', 2, 120);
ok(schemer.lie > honest.lie + 0.15, '腹黑型比犬系型更常說謊（' + honest.lie.toFixed(2) + ' → ' + schemer.lie.toFixed(2) + '）');
ok(aggro.ch > safe.ch + 0.15, '傲嬌型比溫柔型更常揭穿（' + safe.ch.toFixed(2) + ' → ' + aggro.ch.toFixed(2) + '）');
const nov = tally('rational', 1, 150), master = tally('rational', 4, 150);
ok(master.acc > nov.acc, '大師揭穿的準確率比新手高（' + nov.acc.toFixed(2) + ' → ' + master.acc.toFixed(2) + '）');
// 勝率：大師對三個新手
let mw = 0; const MG = +process.argv[2] || 300;
for (let g = 0; g < MG; g++) {
  const st = E.setup({ players: players(4), seed: 20000 + g, first: g % 4 }), rnd = seeded(g + 77);
  for (let step = 0; step < 500 && st.phase !== 'over'; step++) {
    if (st.phase === 'reveal') { E.nextRound(st); continue; }
    const p = st.round.turn, dd = AI.decide(E.view(st, p), p === 0 ? { persona: 'rational', lv: 4 } : { persona: AI.PERSONAS[(g + p) % 8].id, lv: 1 }, rnd);
    if (dd.act === 'challenge') E.challenge(st, p); else E.play(st, p, dd.ids);
  }
  if (st.winner === 0) mw++;
}
ok(mw / MG > 0.3, '大師對三位新手的勝率明顯高於 25%（' + (mw / MG * 100).toFixed(0) + '%）');
console.log('    大師勝率 ' + (mw / MG * 100).toFixed(1) + '%；犬系說謊 ' + honest.lie.toFixed(2) + '、腹黑 ' + schemer.lie.toFixed(2) + '；傲嬌揭穿 ' + aggro.ch.toFixed(2) + '、溫柔 ' + safe.ch.toFixed(2) + '；揭穿準確率 新手 ' + nov.acc.toFixed(2) + '、大師 ' + master.acc.toFixed(2));

sect('AI：表情與台詞不洩漏真假');
// 除了犬系型，表情和真假無關
let tellLie = 0, tellTrue = 0, nl = 0, nt = 0;
for (let g = 0; g < 600; g++) {
  const st = E.setup({ players: players(3), seed: 30000 + g }), p = st.round.turn;
  const dd = AI.decide(E.view(st, p), { persona: 'schemer', lv: 3 }, seeded(g));
  if (dd.act !== 'play') continue;
  if (dd.lie) { nl++; if (dd.mood === 'nervous') tellLie++; } else { nt++; if (dd.mood === 'nervous') tellTrue++; }
}
ok(tellLie === 0 && tellTrue === 0, '腹黑型：表情不會出現「緊張」破綻');
let pt = 0, pf = 0, pn = 0, pm = 0;
for (let g = 0; g < 2000; g++) {
  const st = E.setup({ players: players(3), seed: 40000 + g }), p = st.round.turn;
  const dd = AI.decide(E.view(st, p), { persona: 'puppy', lv: 2 }, seeded(g));
  if (dd.act !== 'play') continue;
  if (dd.lie) { pn++; if (dd.tell) pt++; } else { pm++; if (dd.tell) pf++; }
}
ok(pn > 20 && pt / pn > pf / pm + 0.2, '犬系型說謊時比較容易露餡（說謊 ' + (pt / Math.max(1, pn)).toFixed(2) + '、說真話 ' + (pf / Math.max(1, pm)).toFixed(2) + '）');
ok(pf > 0, '犬系型說真話時也會緊張（不是百分之百的破綻）');
AI.PERSONAS.forEach((P) => {
  ['play', 'challenge', 'caught', 'cleared', 'right', 'wrong', 'out', 'win', 'start'].forEach((k) => {
    const t = AI.line(P.id, k, seeded(3), { t: 'moon', n: 2 });
    ok(typeof t === 'string' && t.length > 0 && !/\{|\}/.test(t), P.zh + '：' + k + ' 台詞');
  });
  const pl = AI.LINES[P.id].play || [];
  ok(pl.every((x) => !/假|騙|說謊|真的|謊/.test(x) || P.id === 'puppy' || P.id === 'schemer'), P.zh + '：出牌台詞不提真假（犬系、腹黑除外，而且他們真假都會這樣說）');
});
eq(AI.guess('外冷內熱，話少、做事精準。', 'x'), 'rational', '人設猜人格：精準 → 理性型');
eq(AI.guess('溫暖、穩重的大狗狗系，直球但不吵。', 'x'), 'puppy', '人設猜人格：大狗狗 → 犬系型');
ok(AI.PERSONAS.some((p) => p.id === AI.guess('', 'abc')), '沒有描述：用 id 決定一個人格');

sect('角色形象：只換外觀、聲音與動畫');
{
  const fs = require('fs');
  const ART = require(path.join(__dirname, '../../os/liar-art.js'));
  const av = fs.readFileSync(path.join(__dirname, '../../os/liar-avatars.js'), 'utf8');
  const ids = ART.LOOKS.map((x) => x.id), list = (name) => JSON.parse(av.match(new RegExp('const ' + name + ' = (\\[[^\\]]*\\]);'))[1].replace(/'/g, '"'));
  eq(ART.LOOKS.length, 12, '12 位角色');
  eq(new Set(ids).size, 12, '角色 id 不重複');
  eq(ids, list('IDS'), '圖鑑與 3D 模型的角色順序一致');
  eq(ART.SKINS.map((x) => x.id), list('SKINS'), '服裝清單一致（經典＋6 套）');
  eq(ART.ACCS.map((x) => x[0]), list('ACC_KEYS'), '配飾清單一致');
  ok(ART.LOOKS.every((x) => x.no && x.zh && x.sp && x.en && x.note && x.idle && x.play && x.ch && /^#[0-9A-F]{6}$/i.test(x.tint)), '每位角色都有編號、名字、介紹、三個專屬動作與代表色');
  // 每位角色的專屬動作都真的有做（SP 裡的 idle／play／ch 都在 ACTS 裡）
  const acts = new Set((av.match(/^\s{2}(\w+): \{ d: /gm) || []).map((x) => x.trim().split(':')[0]));
  const spActs = [...av.matchAll(/idle: '(\w+)', play: '(\w+)', ch: '(\w+)'/g)];
  eq(spActs.length, 12, '12 位角色都設定了專屬動作');
  ok(spActs.every((m) => acts.has(m[1]) && acts.has(m[2]) && acts.has(m[3])), '專屬動作（待機、出牌、質疑）都有動畫');
  ['play', 'challenge', 'win', 'out', 'smile', 'squint', 'surprise'].forEach((k) => ok(acts.has(k) || k === 'challenge', '共用動作：' + k));
  // 公平：規則引擎與 AI 完全不讀形象
  ['liar-engine.js', 'liar-ai.js'].forEach((f) => { const src = fs.readFileSync(path.join(__dirname, '../../os/' + f), 'utf8'); ok(!/\blook\b|LMAv|avatar|skin/i.test(src), f + ' 不讀形象／服裝'); });
  ok(!/騙子酒館|Liar'?s Bar/i.test(av + JSON.stringify(ART.LOOKS)), '沒有出現其他遊戲的名字');
}

console.log((fail ? '✘' : '✔') + ' 謊言公館測試：通過 ' + pass + ' 項，失敗 ' + fail + ' 項');
process.exit(fail ? 1 : 0);

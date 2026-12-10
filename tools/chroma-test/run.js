/* 卡牌俱樂部 · 虹色失序 引擎與 AI 測試：node tools/chroma-test/run.js [模擬局數，預設 1500]
 * - 牌組：108 張的組成、混沌 136、關掉交換 104、7 人以上兩副
 * - 規則：同色／同數字／同符號、時序逆流（含兩人局）、靜默結界、鏡面折射、色彩交換、雙重幻彩（額外牌不再觸發）、
 *   虹色裂隙、虹色共鳴（全員傳牌、傳完才算勝負）、色彩共鳴（連擊／轉色、萬象牌歸零）、虹色宣言（宣言／時間到／指出罰兩張／太早指出）、
 *   抽牌後馬上出、牌堆洗回、逾時、2V2 隊伍獲勝、存檔（JSON）續玩
 * - 全 AI 模擬：每局都正常結束、AI 沒有不合法動作、牌數守恆、沒有重複的牌
 * - 資訊隔離：view(seat) 裡沒有別人手牌的 id
 * - 強度：大師對新手勝率明顯較高
 */
'use strict';
const path = require('path');
const E = require(path.join(__dirname, '../../os/chroma-engine.js'));
const AI = require(path.join(__dirname, '../../os/chroma-ai.js'));

let pass = 0, fail = 0; const failures = [];
function ok(c, m) { if (c) pass++; else { fail++; if (failures.length < 40) failures.push(m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const seats = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const C = (id, c, k, n) => ({ id, c, k, n: n == null ? -1 : n });
// 做一個指定手牌／桌心的局面
function rig(n, hands, topCard, opts) {
  const s = E.create({ players: seats(n), seed: 7, rules: (opts && opts.rules) || {} });
  s.players.forEach((p, i) => { p.hand = (hands[i] || []).map((x) => Object.assign({}, x)); });
  s.discard = [topCard]; s.color = topCard.c || (opts && opts.color) || 'crimson'; s.res = { color: s.color, n: 1 };
  s.turn = (opts && opts.turn) || 0; s.dir = 1; s.phase = 'play'; s.calls = {}; s.lastFn = (opts && opts.lastFn) || null;
  s.draw = (opts && opts.draw) || Array.from({ length: 30 }, (_, i) => C('d' + i, 'azure', 'num', i % 10));
  return s;
}

// ═══ 牌組 ═══
{
  const d = E.deck({}, 4);
  eq(d.length, 108, '一副 108 張');
  eq(d.filter((x) => x.k === 'num').length, 80, '數字牌 80');
  E.COLORS.forEach((c) => eq(d.filter((x) => x.k === 'num' && x.c === c).length, 20, c + ' 數字牌 20'));
  ['rev', 'seal', 'mirror', 'swap', 'double', 'rift', 'echo'].forEach((k) => eq(d.filter((x) => x.k === k).length, 4, k + ' 4 張'));
  eq(d.filter((x) => x.k === 'rift' || x.k === 'echo').every((x) => x.c === null), true, '萬象牌無色');
  for (let n = 0; n <= 9; n++) eq(d.filter((x) => x.k === 'num' && x.c === 'amber' && x.n === n).length, 2, '琥珀 ' + n + ' 兩張');
  eq(E.deck({ chaos: true }, 4).length, 136, '混沌 136');
  eq(E.deck({ swap: false }, 4).length, 104, '不交換 104');
  eq(E.deck({}, 8).length, 216, '8 人兩副');
  const s = E.create({ players: seats(4), seed: 3 });
  eq(s.players.map((p) => p.hand.length), [7, 7, 7, 7], '每人 7 張');
  eq(s.discard[0].k, 'num', '起始牌是數字牌');
  eq(s.draw.length + s.discard.length + 28, 108, '牌數守恆');
  eq(new Set([].concat(s.draw, s.discard, ...s.players.map((p) => p.hand)).map((c) => c.id)).size, 108, 'id 不重複');
  const s5 = E.create({ players: seats(3), seed: 3, rules: E.MODES.speed.rules });
  eq(s5.players[0].hand.length, 5, '極速 5 張');
  const t2 = E.create({ players: seats(4), rules: { teams: true } });
  eq(t2.players.map((p) => p.team), [0, 1, 0, 1], '2V2 隊友坐對面');
  eq(E.create({ players: seats(3), rules: { teams: true } }).rules.teams, false, '不是 4 人就不分隊');
  let threw = false; try { E.create({ players: seats(1) }); } catch (e) { threw = true; } ok(threw, '一人不能開局');
}

// ═══ 出牌規則 ═══
{
  const s = rig(3, [[C('a', 'crimson', 'num', 5), C('b', 'azure', 'num', 3), C('c', 'azure', 'num', 9), C('w', null, 'rift'), C('x', 'verdant', 'seal')], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3));
  const ids = E.legal(s, 0).filter((a) => a.t === 'play').map((a) => a.id).sort();
  eq(ids, ['a', 'b', 'w'], '同色、同數字、萬象牌能出；不同色不同符號不能');
  eq(E.apply(s, 0, { t: 'play', id: 'c' }).code, 'ILLEGAL', '接不上被拒');
  eq(E.apply(s, 1, { t: 'play', id: 'q' }).code, 'WRONG_TURN', '沒輪到被拒');
  eq(E.apply(s, 0, { t: 'play', id: 'w' }).code, 'NEED_COLOR', '萬象牌要指定顏色');
  const r = E.apply(s, 0, { t: 'play', id: 'w', color: 'verdant' });
  ok(r.ok && s.color === 'verdant' && s.turn === 1, '虹色裂隙改色並輪到下一位');
  eq(s.res, { color: 'verdant', n: 0 }, '萬象牌改色共鳴歸零');
  ok(r.events.some((e) => e.e === 'rift'), '裂隙事件');
}
{ // 同符號
  const s = rig(3, [[C('a', 'azure', 'seal')], [C('q', 'amber', 'num', 1)], []], C('t', 'crimson', 'seal'));
  s.players[2].hand = [C('z', 'amber', 'num', 1)];
  s.players[0].hand.push(C('b', 'azure', 'num', 1));
  ok(E.legal(s, 0).some((a) => a.id === 'a'), '同種功能符號能接');
}
// 時序逆流
{
  const s = rig(3, [[C('a', 'crimson', 'rev'), C('b', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3));
  E.apply(s, 0, { t: 'play', id: 'a' });
  ok(s.dir === -1 && s.turn === 2, '三人局逆流：方向反轉，輪到上一位');
  const s2 = rig(2, [[C('a', 'crimson', 'rev'), C('b', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1)]], C('t', 'crimson', 'num', 3));
  E.apply(s2, 0, { t: 'play', id: 'a' });
  ok(s2.turn === 0 && s2.dir === 1, '兩人局逆流：自己再行動');
}
// 靜默結界
{
  const s = rig(4, [[C('a', 'crimson', 'seal'), C('b', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)], [C('u', 'amber', 'num', 3)]], C('t', 'crimson', 'num', 3));
  const r = E.apply(s, 0, { t: 'play', id: 'a' });
  ok(s.turn === 2 && r.events.some((e) => e.e === 'skip' && e.p === 1), '結界：下一位失去出牌機會');
}
// 鏡面折射
{
  const s = rig(4, [[C('a', 'crimson', 'mirror'), C('b', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)], [C('u', 'amber', 'num', 3)]], C('t', 'crimson', 'num', 3), { lastFn: 'seal' });
  const r = E.apply(s, 0, { t: 'play', id: 'a' });
  ok(s.turn === 2 && r.events.some((e) => e.e === 'mirror' && e.copy === 'seal'), '鏡面複製上一張結界');
  eq(s.lastFn, 'seal', '鏡面不會變成「上一張可複製的功能牌」');
  const s2 = rig(3, [[C('a', 'crimson', 'mirror'), C('b', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3));
  E.apply(s2, 0, { t: 'play', id: 'a' });
  ok(s2.turn === 1 && s2.dir === 1, '沒有可複製的功能牌：鏡面只當一張同色牌');
  const s3 = rig(3, [[C('a', 'crimson', 'mirror'), C('b', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1), C('q2', 'amber', 'num', 2)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3), { lastFn: 'swap' });
  eq(E.apply(s3, 0, { t: 'play', id: 'a' }).code, 'NEED_TARGET', '鏡面複製交換也要選對手');
  ok(E.apply(s3, 0, { t: 'play', id: 'a', target: 1 }).ok, '鏡面複製交換');
}
// 色彩交換
{
  const s = rig(3, [[C('a', 'crimson', 'swap'), C('b', 'azure', 'num', 1), C('c', 'azure', 'num', 2)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2), C('r2', 'amber', 'num', 3)]], C('t', 'crimson', 'num', 3));
  eq(E.apply(s, 0, { t: 'play', id: 'a', target: 0 }).code, 'NEED_TARGET', '不能跟自己交換');
  const r = E.apply(s, 0, { t: 'play', id: 'a', target: 1 });
  const ev = r.events.find((e) => e.e === 'swap');
  ok(ev && ev.n === 1, '手牌不足時按較少的一方交換（1 張）');
  eq([s.players[0].hand.length, s.players[1].hand.length], [2, 1], '交換後張數不變');
  ok(s.players[0].hand.some((c) => c.id === 'q'), '拿到對方的牌');
  // 最後一張打交換 → 交換 0 張，直接贏
  const s2 = rig(3, [[C('a', 'crimson', 'swap')], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3));
  E.apply(s2, 0, { t: 'play', id: 'a', target: 1 });
  eq(s2.winner, 0, '最後一張交換：交換 0 張、清空手牌獲勝');
}
// 雙重幻彩
{
  const s = rig(3, [[C('a', 'crimson', 'double'), C('b', 'crimson', 'num', 1), C('c', 'crimson', 'double'), C('d', 'azure', 'num', 4), C('e', 'crimson', 'num', 8)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3));
  E.apply(s, 0, { t: 'play', id: 'a' });
  ok(s.phase === 'extra' && s.turn === 0, '雙重幻彩：可以再出一張');
  ok(!E.legal(s, 0).some((a) => a.id === 'd'), '額外牌也要接得上');
  ok(E.legal(s, 0).some((a) => a.t === 'end'), '額外牌可以不出');
  const r = E.apply(s, 0, { t: 'play', id: 'c' });
  ok(r.events.some((e) => e.e === 'double' && e.fizzle) && s.turn === 1, '額外打出的雙重幻彩不再觸發');
  const s2 = rig(3, [[C('a', 'crimson', 'double'), C('b', 'crimson', 'num', 1), C('x', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3));
  E.apply(s2, 0, { t: 'play', id: 'a' });
  E.apply(s2, 0, { t: 'end' });
  ok(s2.turn === 1 && s2.phase === 'play', '不出額外牌，結束回合');
  const s3 = rig(3, [[C('a', 'crimson', 'double'), C('x', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3));
  E.apply(s3, 0, { t: 'play', id: 'a' });
  ok(s3.turn === 1, '沒有接得上的額外牌就自動結束回合');
}
// 虹色共鳴（傳牌）
{
  const s = rig(3, [[C('a', null, 'echo'), C('b', 'crimson', 'num', 1)], [C('q', 'amber', 'num', 1), C('q2', 'amber', 'num', 2)], [C('r', 'amber', 'num', 2), C('r2', 'amber', 'num', 3)]], C('t', 'crimson', 'num', 3));
  E.apply(s, 0, { t: 'play', id: 'a', color: 'azure' });
  ok(s.phase === 'pass', '虹色共鳴：進入傳牌');
  eq(E.apply(s, 1, { t: 'play', id: 'q' }).code, 'PASSING', '傳牌時不能出牌');
  E.apply(s, 0, { t: 'pick', id: 'b' }); E.apply(s, 1, { t: 'pick', id: 'q' });
  eq(E.apply(s, 1, { t: 'pick', id: 'q2' }).code, 'PICKED', '一人只能選一張');
  const r = E.apply(s, 2, { t: 'pick', id: 'r' });
  ok(r.events.some((e) => e.e === 'passed'), '全部選完才同時傳');
  ok(s.players[1].hand.some((c) => c.id === 'b') && s.players[2].hand.some((c) => c.id === 'q') && s.players[0].hand.some((c) => c.id === 'r'), '照出牌方向傳給下一位');
  ok(s.turn === 1 && s.color === 'azure', '傳完輪到下一位、顏色是指定的');
  // 用最後一張打共鳴：上家傳一張過來 → 沒有清空，不算贏
  const s2 = rig(3, [[C('a', null, 'echo')], [C('q', 'amber', 'num', 1), C('q2', 'amber', 'num', 2)], [C('r', 'amber', 'num', 2), C('r2', 'amber', 'num', 3)]], C('t', 'crimson', 'num', 3));
  E.apply(s2, 0, { t: 'play', id: 'a', color: 'azure' });
  E.apply(s2, 1, { t: 'pick', id: 'q' }); E.apply(s2, 2, { t: 'pick', id: 'r' });
  ok(s2.winner < 0 && s2.players[0].hand.length === 1, '最後一張打共鳴，收到上家的牌就還沒贏');
  ok(s2.calls[0] && s2.calls[0].st === 'open', '剩一張 → 開宣言窗');
}
// 色彩共鳴
{
  const s = rig(3, [[C('a', 'crimson', 'num', 5), C('a2', 'azure', 'num', 1)], [C('q', 'crimson', 'num', 1), C('q1', 'azure', 'num', 7), C('q2', 'crimson', 'num', 6), C('q3', 'crimson', 'num', 9)], [C('r', 'amber', 'num', 2), C('r2', 'amber', 'num', 4)]], C('t', 'crimson', 'num', 3));
  E.apply(s, 0, { t: 'play', id: 'a' });          // 第 2 張緋紅
  eq(s.res.n, 2, '連續兩張同色');
  E.apply(s, 1, { t: 'play', id: 'q' });          // 第 3 張 → 下一位（2）拿共鳴權
  eq(s.resRight, 2, '第三張同色：下一位拿到共鳴權');
  eq(s.res.n, 0, '觸發後計數歸零');
  ok(E.legal(s, 2).some((a) => a.t === 'combo') && E.legal(s, 2).some((a) => a.t === 'tint'), '共鳴權：連擊或轉色');
  eq(E.apply(s, 1, { t: 'combo' }).code, 'WRONG_TURN', '別人不能用');
  E.apply(s, 2, { t: 'tint', color: 'amber' });
  ok(s.color === 'amber' && s.resRight === -1, '共鳴轉色');
  E.apply(s, 2, { t: 'play', id: 'r' });
  eq(s.turn, 0, '轉色之後照常出牌');
  // 連擊
  const s2 = rig(3, [[C('a', 'crimson', 'num', 5), C('b', 'crimson', 'num', 6), C('c', 'azure', 'num', 9)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3));
  s2.resRight = 0;
  E.apply(s2, 0, { t: 'combo' });
  E.apply(s2, 0, { t: 'play', id: 'a' });
  ok(s2.phase === 'extra' && s2.turn === 0, '共鳴連擊：再出一張');
  E.apply(s2, 0, { t: 'play', id: 'b' });
  eq(s2.turn, 1, '連擊後輪到下一位');
  // 共鳴權不能留到下一回合
  const s3 = rig(3, [[C('a', 'crimson', 'num', 5), C('x', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3));
  s3.resRight = 0; E.apply(s3, 0, { t: 'play', id: 'a' });
  eq(s3.resRight, -1, '沒用的共鳴權回合結束就沒了');
  // 共鳴模式：兩張就觸發
  const s4 = rig(3, [[C('a', 'crimson', 'num', 5), C('x', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3), { rules: { resN: 2 } });
  E.apply(s4, 0, { t: 'play', id: 'a' });
  eq(s4.resRight, 1, '共鳴模式兩張就觸發');
  // 關掉共鳴
  const s5 = rig(3, [[C('a', 'crimson', 'num', 5), C('x', 'azure', 'num', 1)], [C('q', 'crimson', 'num', 1), C('q1', 'azure', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3), { rules: { resonance: false } });
  E.apply(s5, 0, { t: 'play', id: 'a' }); E.apply(s5, 1, { t: 'play', id: 'q' });
  eq(s5.resRight, -1, '關掉色彩共鳴就不觸發');
}
// 虹色宣言
{
  const s = rig(3, [[C('a', 'crimson', 'num', 5), C('b', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1), C('q2', 'amber', 'num', 3)], [C('r', 'amber', 'num', 2), C('r2', 'amber', 'num', 4)]], C('t', 'crimson', 'num', 3));
  const r = E.apply(s, 0, { t: 'play', id: 'a' });
  ok(r.events.some((e) => e.e === 'callOpen' && e.p === 0), '剩一張開宣言窗');
  eq(E.apply(s, 1, { t: 'catch', target: 0 }).code, 'TOO_EARLY', '三秒內不能指出');
  ok(E.apply(s, 0, { t: 'call' }).ok, '宣言成功');
  eq(E.apply(s, 1, { t: 'catch', target: 0 }).code, 'ALREADY', '已經宣言就不能指出');
  const s2 = rig(3, [[C('a', 'crimson', 'num', 5), C('b', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1), C('q2', 'amber', 'num', 3)], [C('r', 'amber', 'num', 2), C('r2', 'amber', 'num', 4)]], C('t', 'crimson', 'num', 3));
  E.apply(s2, 0, { t: 'play', id: 'a' });
  E.apply(s2, -1, { t: 'lapse', target: 0 });
  eq(E.apply(s2, 0, { t: 'call' }).code, 'TOO_LATE', '時間到就不能補宣言');
  ok(E.legal(s2, 2).some((a) => a.t === 'catch' && a.target === 0), '別人可以指出');
  const c = E.apply(s2, 2, { t: 'catch', target: 0 });
  ok(c.ok && s2.players[0].hand.length === 3, '被指出：抽兩張懲罰牌');
  eq(s2.turn, 1, '指出不影響回合');
  const s3 = rig(3, [[C('a', 'crimson', 'num', 5), C('b', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1), C('q2', 'amber', 'num', 3)], [C('r', 'amber', 'num', 2), C('r2', 'amber', 'num', 4)]], C('t', 'crimson', 'num', 3));
  E.apply(s3, 0, { t: 'play', id: 'a' }); E.apply(s3, -1, { t: 'lapse', target: 0 });
  E.apply(s3, 1, { t: 'draw' }); if (s3.phase === 'drawn') E.apply(s3, 1, { t: 'pass' });
  E.apply(s3, 2, { t: 'draw' }); if (s3.phase === 'drawn') E.apply(s3, 2, { t: 'pass' });
  ok(!s3.calls[0], '輪回自己之前沒被抓到就安全');
  const s4 = rig(3, [[C('a', 'crimson', 'num', 5), C('b', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3), { rules: { call: false } });
  E.apply(s4, 0, { t: 'play', id: 'a' });
  ok(!s4.calls[0], '關掉虹色宣言就不開窗');
}
// 抽牌、洗牌、逾時
{
  const s = rig(3, [[C('x', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3), { draw: [C('d0', 'verdant', 'num', 4), C('d1', 'crimson', 'num', 7)] });
  E.apply(s, 0, { t: 'draw' });
  ok(s.phase === 'drawn' && s.drawn === 'd1', '抽到能出的牌可以馬上出');
  ok(!E.legal(s, 0).some((a) => a.t === 'play' && a.id !== 'd1'), '抽完只能出剛抽的那張');
  E.apply(s, 0, { t: 'play', id: 'd1' });
  eq(s.turn, 1, '出了剛抽的牌');
  const s2 = rig(3, [[C('x', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3), { draw: [] });
  s2.discard = [C('o1', 'azure', 'num', 1), C('o2', 'verdant', 'num', 2), C('t', 'crimson', 'num', 3)];
  const r = E.apply(s2, 0, { t: 'draw' });
  ok(r.events.some((e) => e.e === 'shuffle') && s2.discard.length === 1 && s2.discard[0].id === 't', '牌堆空了：棄牌洗回、保留最後一張');
  const s3 = rig(3, [[C('x', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1)], [C('r', 'amber', 'num', 2)]], C('t', 'crimson', 'num', 3), { draw: [C('d0', 'verdant', 'num', 4)] });
  E.apply(s3, -1, { t: 'timeout' });
  ok(s3.turn === 1 && s3.players[0].hand.length === 2, '逾時：代抽一張並結束');
}
// 2V2、存檔續玩
{
  const s = rig(4, [[C('a', 'crimson', 'num', 5), C('b', 'azure', 'num', 1)], [C('q', 'amber', 'num', 1)], [C('r', 'crimson', 'num', 2)], [C('u', 'amber', 'num', 3)]], C('t', 'crimson', 'num', 3), { rules: { teams: true }, turn: 2 });
  s.rules.teams = true; s.players.forEach((p, i) => { p.team = i % 2; });
  E.apply(s, 2, { t: 'play', id: 'r' });
  ok(s.winner === 2 && s.winTeam === 0, '2V2：隊友清空，隊伍獲勝');
  const g = E.create({ players: seats(4), seed: 99 });
  const copy = JSON.parse(JSON.stringify(g));
  const v1 = E.view(g, g.turn), a1 = AI.decide(v1, { persona: 'rational', diff: 4, rng: rng(1) }, E.legal(g, g.turn));
  const v2 = E.view(copy, copy.turn), a2 = AI.decide(v2, { persona: 'rational', diff: 4, rng: rng(1) }, E.legal(copy, copy.turn));
  eq(a1, a2, 'JSON 存檔還原後局面一樣');
  E.apply(g, g.turn, a1); E.apply(copy, copy.turn, a2);
  eq(g.rng, copy.rng, '亂數狀態也一起存');
}

// ═══ 全 AI 模擬 ═══
const N = +process.argv[2] || 1500;
let games = 0, illegal = 0, endless = 0, conserve = 0, dup = 0, leaks = 0, stale = 0, turns = 0, resUse = 0, catches = 0;
const modes = Object.keys(E.MODES);
for (let g = 0; g < N; g++) {
  const mode = modes[g % modes.length], M = E.MODES[mode], r = rng(1000 + g);
  const np = M.players[0] + Math.floor(r() * (M.players[1] - M.players[0] + 1));
  const s = E.create({ players: seats(np), seed: 5000 + g, rules: Object.assign({ swap: g % 7 !== 0, call: g % 11 !== 0 }, M.rules) });
  const total = s.draw.length + s.discard.length + s.players.reduce((a, p) => a + p.hand.length, 0);
  const bots = s.players.map((_, i) => ({ persona: AI.ORDER[(g + i) % AI.ORDER.length], diff: (g + i) % 5, rng: rng(g * 31 + i) }));
  let steps = 0;
  while (s.winner < 0 && steps++ < 6000) {
    // 宣言：用 AI 的計畫；沒宣言就讓別人指出
    Object.keys(s.calls).forEach((k) => {
      k = +k; const c = s.calls[k];
      if (c.st === 'open') { if (AI.callPlan(bots[k]).will) E.apply(s, k, { t: 'call' }); else E.apply(s, -1, { t: 'lapse', target: k }); }
      else if (c.st === 'missed') { const by = (k + 1) % np; if (AI.catchPlan(bots[by]).will) { const rr = E.apply(s, by, { t: 'catch', target: k }); if (rr.ok) catches++; } }
    });
    if (s.phase === 'pass') {
      for (let k = 0; k < np && s.phase === 'pass'; k++) {
        if (!s.pass.need[k] || k in s.pass.picks) continue;
        const v = E.view(s, k), a = AI.pickPass(v, bots[k]);
        const rr = E.apply(s, k, a); if (!rr.ok) { illegal++; E.apply(s, -1, { t: 'timeout' }); }
      }
      continue;
    }
    const i = s.turn, v = E.view(s, i);
    // 資訊隔離：view 裡不能有別人手牌的 id
    if (g % 25 === 0 && steps % 7 === 0) {
      const js = JSON.stringify(v);
      s.players.forEach((p, k) => { if (k !== i) p.hand.forEach((c) => { if (js.indexOf('"' + c.id + '"') >= 0) leaks++; }); });
    }
    const a = AI.decide(v, bots[i], E.legal(s, i));
    if (!a) { illegal++; E.apply(s, -1, { t: 'timeout' }); continue; }
    if (a.t === 'combo' || a.t === 'tint') resUse++;
    const rr = E.apply(s, i, a);
    if (!rr.ok) { illegal++; if (illegal < 5) console.log('illegal', mode, a, rr.code, s.phase); E.apply(s, -1, { t: 'timeout' }); }
  }
  games++; turns += s.turnNo;
  if (s.winner < 0) endless++;
  if (s.log.some((x) => x.e === 'win') && s.turnNo > s.rules.turnCap) stale++;
  const all = [].concat(s.draw, s.discard, ...s.players.map((p) => p.hand));
  if (all.length !== total) conserve++;
  if (new Set(all.map((c) => c.id)).size !== all.length) dup++;
  // 存檔來回一次
  if (g % 50 === 0) { const back = JSON.parse(JSON.stringify(s)); if (JSON.stringify(back) !== JSON.stringify(s)) conserve++; }
}
eq(endless, 0, '每局都正常結束');
eq(illegal, 0, 'AI 沒有不合法動作');
eq(conserve, 0, '牌數守恆');
eq(dup, 0, '沒有重複的牌');
eq(leaks, 0, 'view 沒有別人的手牌');
ok(resUse > 0, 'AI 會用共鳴權（' + resUse + '）');
ok(catches > 0, '有人沒宣言會被指出（' + catches + '）');
console.log('模擬 ' + games + ' 局，平均 ' + (turns / games).toFixed(1) + ' 回合；共鳴權使用 ' + resUse + ' 次、指出 ' + catches + ' 次；到步數上限 ' + stale + ' 局');

// ═══ 強度：大師 vs 新手（兩人局） ═══
{
  let mw = 0; const G = 400;
  for (let g = 0; g < G; g++) {
    const s = E.create({ players: seats(2), seed: 90000 + g });
    const bots = [{ persona: 'rational', diff: 4, rng: rng(g) }, { persona: 'rational', diff: 0, rng: rng(g + 7) }];
    if (g % 2) bots.reverse();
    let k = 0;
    while (s.winner < 0 && k++ < 3000) {
      Object.keys(s.calls).forEach((c) => { c = +c; if (s.calls[c].st === 'open') { if (AI.callPlan(bots[c]).will) E.apply(s, c, { t: 'call' }); else E.apply(s, -1, { t: 'lapse', target: c }); } else if (s.calls[c].st === 'missed' && AI.catchPlan(bots[1 - c]).will) E.apply(s, 1 - c, { t: 'catch', target: c }); });
      if (s.phase === 'pass') { [0, 1].forEach((p) => { if (s.phase === 'pass' && s.pass.need[p] && !(p in s.pass.picks)) E.apply(s, p, AI.pickPass(E.view(s, p), bots[p])); }); continue; }
      const i = s.turn; const a = AI.decide(E.view(s, i), bots[i], E.legal(s, i)); if (!a || !E.apply(s, i, a).ok) E.apply(s, -1, { t: 'timeout' });
    }
    const masterSeat = g % 2 ? 1 : 0;
    if (s.winner === masterSeat) mw++;
  }
  console.log('大師對新手勝率 ' + (mw / G * 100).toFixed(1) + '%');
  ok(mw / G > 0.55, '大師明顯比新手強（' + (mw / G * 100).toFixed(1) + '%）');
}
// 個性猜測
eq(AI.guess('她是個嘴硬心軟的傲嬌'), 'tsundere', '猜傲嬌');
eq(AI.guess('毒舌又機智的評論家'), 'sharp', '猜毒舌');
ok(AI.ORDER.every((k) => AI.PERSONAS[k]), '人格表完整');

console.log((fail ? '✗ ' : '✓ ') + pass + ' 通過、' + fail + ' 失敗');
failures.forEach((f) => console.log('  ✗ ' + f));
process.exit(fail ? 1 : 0);

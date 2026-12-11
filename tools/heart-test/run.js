// 大心臟 HEART PANIC：規則與 AI 測試（node tools/heart-test/run.js [局數]）
'use strict';
const path = require('path');
const E = require(path.join(__dirname, '../../os/heart-engine.js'));
const AI = require(path.join(__dirname, '../../os/heart-ai.js'));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✘ ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '（得到 ' + JSON.stringify(a) + '，應為 ' + JSON.stringify(b) + '）');
const players = (n) => Array.from({ length: n }, (_, i) => ({ name: 'P' + (i + 1) }));
const C = (r, s) => ({ id: Math.random(), r, s: s || 'S' });
// 直接排好每個人的牌堆（測試用）
function rig(n, piles, rules, first) {
  const s = E.setup({ players: players(n), rules, seed: 1, first: first || 0 });
  s.piles = piles.map((p) => p.map((x) => (typeof x === 'object' ? x : x === 'J' ? { id: Math.random(), r: 0, s: 'J', joker: 'B' } : C(x))));
  s.total = E.census(s); s.center = []; s.count = s.rules.reverse ? 13 : 1; s.dir = s.rules.reverse ? -1 : 1; s.turn = first || 0;
  return s;
}
function sect(t) { console.log('▸ ' + t); }

sect('發牌與總數');
[[2, 1, true], [4, 1, true], [5, 2, false], [16, 3, true], [3, 1, false]].forEach(([n, d, j]) => {
  const s = E.setup({ players: players(n), rules: { decks: d, joker: j }, seed: n * 7 + d });
  const total = d * (52 + (j ? 2 : 0));
  eq(E.census(s), total, n + ' 人 ' + d + ' 副' + (j ? '含鬼牌' : '') + '：總牌數');
  eq(E.deckSize({ decks: d, joker: j }), total, 'deckSize');
  const per = Math.floor(total / n), extra = total % n;
  eq(s.piles.map((p) => p.length), Array.from({ length: n }, (_, i) => per + (i < extra ? 1 : 0)), '除不盡的牌依座位多發一張');
  const ids = new Set(); s.piles.forEach((p) => p.forEach((c) => ids.add(c.id))); eq(ids.size, total, '每張牌只出現一次');
});
eq(E.deckSize({ special: true }), 54 + 12, '心跳失序：加入 12 張特殊牌');
ok((() => { try { E.setup({ players: players(1) }); return false; } catch (e) { return true; } })(), '1 人不能開局');
ok((() => { try { E.setup({ players: players(17) }); return false; } catch (e) { return true; } })(), '17 人不能開局');

sect('喊數與判定表');
const T = (call, card, rules, center) => { const s = E.setup({ players: players(2), rules }); s.center = (center || []).map((x) => C(x[0], x[1])); s.center.push(card); return E.triggerOf(s, card, call); };
eq(T(1, C(1)), 'match', '喊 1 翻 A → 搶拍');
eq(T(7, C(7)), 'match', '喊 7 翻 7 → 搶拍');
eq(T(11, C(11)), 'match', '喊 11 翻 J → 搶拍');
eq(T(12, C(12)), 'match', '喊 12 翻 Q');
eq(T(13, C(13)), 'match', '喊 13 翻 K');
eq(T(4, { r: 0, s: 'J', joker: 'R' }), 'joker', '任意數字翻鬼牌（紅）');
eq(T(9, { r: 0, s: 'J', joker: 'B' }), 'joker', '任意數字翻鬼牌（黑）');
eq(T(5, C(8)), '', '喊 5 翻 8 → 不可拍');
eq(T(3, C(12)), '', '喊 3 翻 Q → 不可拍');
eq(T(5, C(7, 'H')), '', '花色不影響');
eq(T(5, C(9), { double: true }, [[9, 'H']]), 'double', '雙重心跳：連續兩張同點數');
eq(T(5, C(9), {}, [[9, 'H']]), '', '雙重心跳沒開就不算');
eq(T(5, C(9, 'C'), { sandwich: true }, [[9, 'H'], [2, 'S']]), 'sandwich', '三明治：第一張與第三張同點數');
eq(T(5, C(2, 'H'), { suit: true }, [[9, 'H'], [11, 'H']]), 'suit', '花色共鳴：連續三張同花色');
eq(T(5, C(2, 'H'), { suit: true }, [[9, 'S'], [11, 'H']]), '', '花色共鳴：只有兩張不算');
eq(T(5, { r: -1, s: 'X', sp: 'beat' }), 'beat', '心跳共鳴：特殊牌直接搶拍');
eq(T(5, { r: -1, s: 'X', sp: 'fake' }), '', '虛假心跳：不能拍');
eq(T(5, C(9), { double: true }, [[-1, 'X']]), '', '特殊牌不參與數字配對');

sect('喊數循環');
{
  const p0 = [], p1 = []; for (let k = 0; k < 16; k++) (k % 2 ? p1 : p0).push((k % 13) + 2 > 13 ? 1 + ((k % 13) + 1) % 13 : (k % 13) + 2);
  const s = rig(2, [p0, p1]);
  const calls = [];
  for (let k = 0; k < 14; k++) { const r = E.flip(s, s.turn); calls.push(r.events[0].call); if (s.phase !== 'flip') break; }
  eq(calls.slice(0, 14), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 1], '1→13 之後回到 1，輪流翻牌');
  const r2 = rig(2, [[5, 5, 5], [5, 5, 5]], { reverse: true });
  E.flip(r2, 0); eq(r2.count, 12, '逆向循環：從 13 倒數');
}

sect('搶拍：最後拍的人收牌');
{
  const s = rig(3, [[1, 9, 9], [8, 8], [8, 8]]);
  const f = E.flip(s, 0); eq(f.events[0].trigger, 'match', '喊 1 翻 A');
  ok(!E.flip(s, 1).ok, '搶拍時不能翻牌');
  E.slap(s, 1, 300); E.slap(s, 0, 420); const r = E.slap(s, 2, 610);
  const res = r.events.find((e) => e.t === 'result'); eq(res.losers, [2], '最後拍的 3 號收牌');
  eq(s.piles[2].length, 3, '3 號拿到中央 1 張，放到牌堆底部');
  eq(s.center.length, 0, '中央清空');
  eq(s.turn, 1, '翻牌的人往下一位繼續');
  eq(s.count, 2, '普通事件後繼續喊數');
  E.slap(s, 1, 100); eq(s.phase, 'miss', '事件結束後再拍＝誤拍');
}
{
  const s = rig(3, [[1, 9], [8], [8]]);
  E.flip(s, 0); E.slap(s, 1, 300); eq(E.slap(s, 1, 200).ok, false, '同一人不能重複拍（防連點）');
  const r = E.close(s); eq(r.events.find((e) => e.t === 'result').losers, [0], '時限到：兩人沒拍，翻牌的人自己最先輪到 → 收牌');
}
{
  const s = rig(4, [[1, 9], [8], [8], [8]], { mis: 'first' });
  E.flip(s, 0); E.slap(s, 0, 300); const r = E.close(s);
  eq(r.events.find((e) => e.t === 'result').losers, [1], '好幾人沒拍：從翻牌者往後第一位收牌');
  const s2 = rig(4, [[1, 9], [8], [8], [8]], { mis: 'split' });
  E.flip(s2, 0); E.slap(s2, 0, 300); const r2 = E.close(s2);
  eq(r2.events.find((e) => e.t === 'result').losers, [1, 2, 3], '誤拍平分時，沒拍的人也一起分：沒拍的人一起分');
  const s3 = rig(4, [[1, 9], [8], [8], [8]], { share: true });
  E.flip(s3, 0); E.slap(s3, 0, 300); const r3 = E.close(s3);
  eq(r3.events.find((e) => e.t === 'result').losers, [1, 2, 3], '房規「多人分罰」：沒拍的人一起分');
  eq(s3.piles.slice(1).map((p) => p.length), [2, 1, 1], '分到的牌依序一人一張');
}

sect('誤拍處罰');
['first', 'last', 'split'].forEach((mis) => {
  const s = rig(3, [[5, 9, 9, 9], [8, 8], [8, 8]], { mis });
  E.flip(s, 0); E.flip(s, 1); // 中央：5（喊 1）、8（喊 2）
  E.slap(s, 2, 250); E.slap(s, 0, 400);
  ok(!E.flip(s, s.turn).ok, '誤拍收集中不能翻牌');
  const r = E.close(s), res = r.events.find((e) => e.t === 'result');
  eq(res.kind, 'miss', mis + '：是誤拍');
  eq(res.losers, mis === 'first' ? [2] : mis === 'last' ? [0] : [2, 0], mis + '：收牌的人');
  eq(E.census(s), s.total, mis + '：牌的總數不變');
  eq(s.stats[2].miss + s.stats[0].miss, 2, mis + '：兩人都記一次誤拍');
  eq(s.phase, 'flip', mis + '：回到翻牌');
});

sect('鬼牌重置');
{
  const s = rig(2, [[5, 'J', 9, 9], [8, 8, 8]]);
  E.flip(s, 0); E.flip(s, 1); E.flip(s, 0); // 喊 3 翻鬼牌
  eq(s.phase, 'slap', '鬼牌觸發搶拍');
  E.slap(s, 1, 200); E.slap(s, 0, 300);
  eq(s.count, 1, '鬼牌事件後重新從 1 開始');
  eq(s.turn, 0, '由翻出鬼牌的人重新開始（收牌後手上有牌）');
  const s2 = rig(2, [[5, 'J', 9, 9], [8, 8, 8]], { jokerReset: false });
  E.flip(s2, 0); E.flip(s2, 1); E.flip(s2, 0); E.slap(s2, 1, 200); E.slap(s2, 0, 300);
  eq(s2.count, 4, '鬼牌重置關閉：喊數繼續');
  const s3 = rig(3, [['J'], [8, 8], [8, 8]]);
  E.flip(s3, 0); E.slap(s3, 0, 100); E.slap(s3, 1, 200); E.slap(s3, 2, 300);
  eq(s3.turn, 1, '空手玩家翻出鬼牌：改由下一位有牌的人從 1 開始'); eq(s3.count, 1, '從 1 開始');
}

sect('空手過關');
{
  const s = rig(3, [[5], [8, 4], [9, 9]], { clear: 1 });
  E.flip(s, 0); E.flip(s, 1); E.flip(s, 2);
  eq(s.piles[0].length, 0, '0 號手上沒牌了');
  eq(s.turn, 1, '空手的人跳過翻牌');
  E.flip(s, 1); eq(s.phase, 'slap', '喊 4 翻 4');
  eq(s.win.need.indexOf(0) >= 0, true, '空手的人仍要參與搶拍');
  E.slap(s, 0, 150); E.slap(s, 1, 200); E.slap(s, 2, 900);
  eq(s.passed[0], 1, '空手後正確拍 1 次 → 第一名過關');
  eq(s.ranks, [0, 1, 2], '剩最後一人時結束，依序排名');
  eq(s.phase, 'over', '遊戲結束');
}
{
  // 嚴格：空手後要 3 次（clear 3），中間受罰就歸零
  const s = rig(3, [[1], ['J', 'J', 'J', 'J', 'J'], [9, 9, 9, 9, 9, 9, 9, 9]], { clear: 3 });
  E.flip(s, 0); E.slap(s, 0, 100); E.slap(s, 1, 150); E.slap(s, 2, 900); // 0 號空手
  for (let k = 0; k < 1; k++) { E.flip(s, 1); E.slap(s, 0, 100); E.slap(s, 1, 150); E.slap(s, 2, 900); }
  eq(s.clears[0], 2, '空手後正確拍 2 次（翻出最後一張那次也算）');
  eq(s.passed[0], 0, '還沒過關');
  E.flip(s, 1); E.slap(s, 0, 100); E.slap(s, 1, 150); E.slap(s, 2, 900);
  eq(s.passed[0], 1, '第 3 次：第一名過關');
  const t = rig(3, [[1], ['J', 'J', 'J', 'J'], [9, 9, 9, 9, 9, 9, 9]], { strict: true });
  E.flip(t, 0); E.slap(t, 0, 100); E.slap(t, 1, 150); E.slap(t, 2, 900);
  E.flip(t, 1); E.slap(t, 0, 100); E.slap(t, 1, 150); E.slap(t, 2, 900);
  E.flip(t, 1); E.slap(t, 1, 100); E.slap(t, 2, 150); E.slap(t, 0, 900); // 0 號最後 → 收牌、歸零
  eq(t.clears[0], 0, '嚴格過關：受罰後計數歸零');
  ok(t.piles[0].length > 0, '受罰的人拿回牌');
  eq(E.mergeRules({ strict: true }).clear, 5, '嚴格過關：5 次');
  const u = rig(3, [[1], ['J', 'J', 'J', 'J'], [9, 9, 9, 9, 9, 9, 9]], { clear: 3 });
  E.flip(u, 0); E.slap(u, 0, 100); E.slap(u, 1, 150); E.slap(u, 2, 900);
  E.flip(u, 1); E.slap(u, 1, 100); E.slap(u, 2, 150); E.slap(u, 0, 900);
  eq(u.clears[0], 1, '一般過關：受罰拿回牌，已累積的次數保留');
  eq(u.passed[0], 0, '手上有牌時不會過關');
}

sect('特殊牌（心跳失序）');
{
  const sp = (c) => ({ id: Math.random(), r: -1, s: 'X', sp: c });
  const s = rig(2, [[sp('mirror'), 9, 9], [9, 9, 9]], { special: true });
  E.flip(s, 0); eq(s.dir, -1, '鏡像心臟：方向反轉'); eq(s.count, 13, '1 之後往回到 13');
  const w = rig(2, [[sp('warp'), 9], [9, 9]], { special: true });
  E.flip(w, 0); eq(w.count, 3, '時間錯位：跳過一個喊數');
  const p = rig(2, [[sp('pulse'), 9, 9], [9, 9]], { special: true });
  E.flip(p, 0); eq(p.turn, 0, '雙重脈搏：同一個人再翻一張');
  const h = rig(2, [[sp('hush'), 9, 9], [9, 9, 9]], { special: true });
  E.flip(h, 0); const e2 = E.flip(h, 1).events[0]; eq(e2.hush, true, '靜默時刻：之後的翻牌不出聲');
  const f = rig(2, [[sp('fake'), 9], [9, 9]], { special: true });
  E.flip(f, 0); E.slap(f, 1, 200); eq(f.phase, 'miss', '虛假心跳：拍了算誤拍');
}

sect('資訊隔離');
{
  const s = E.setup({ players: players(4), seed: 3 });
  const v = E.view(s, 1), txt = JSON.stringify(v);
  ok(!('piles' in v), 'view 沒有牌堆內容');
  ok(v.top.length === 0, '還沒翻牌時看不到任何牌面');
  ok(!/"id":/.test(txt), 'view 不帶牌的 id');
  E.flip(s, s.turn); const v2 = E.view(s, 2);
  eq(v2.top.length, 1, '翻開後只看得到中央公開的牌');
  eq(v2.counts.reduce((a, b) => a + b, 0) + v2.center, 54, '只知道每人剩幾張');
}

sect('AI');
{
  const rnd = (() => { let x = 7; return () => ((x = (x * 16807) % 2147483647) / 2147483647); })();
  for (let lv = 1; lv <= 5; lv++) {
    const pr = AI.prof(lv, 'cool'), L = AI.LEVELS[lv];
    let hits = 0, ms = [], falses = 0, N = 3000;
    for (let k = 0; k < N; k++) {
      const v = { top: [{ r: 7, s: 'H' }], lastCall: 7, rules: E.mergeRules({}) };
      const a = AI.react(v, pr, rnd); if (a.slap) { hits++; ms.push(a.ms); }
      const b = AI.react({ top: [{ r: 3, s: 'H' }], lastCall: 9, rules: E.mergeRules({}) }, pr, rnd); if (b.slap) falses++;
    }
    ms.sort((a, b) => a - b);
    const med = ms[Math.floor(ms.length / 2)];
    ok(med >= L.lo * 0.85 && med <= L.hi * 1.15, 'Lv' + lv + ' ' + L.zh + '：反應中位數 ' + med + 'ms 在 ' + L.lo + '～' + L.hi + ' 附近');
    ok(hits / N > 0.9, 'Lv' + lv + '：該拍的時候幾乎都會拍（' + Math.round(hits / N * 100) + '%）');
    ok(falses / N <= L.err * 1.2 + 0.01, 'Lv' + lv + '：誤拍率 ' + (falses / N * 100).toFixed(1) + '% 不超過 ' + L.err * 100 + '% 太多');
    console.log('    Lv' + lv + ' 反應中位數 ' + med + 'ms，誤拍 ' + (falses / N * 100).toFixed(1) + '%');
  }
  ok(AI.shouldSlap({ top: [{ r: 0, joker: 'R' }], lastCall: 3, rules: E.mergeRules({}) }), 'AI 看到鬼牌會拍');
  ok(!AI.shouldSlap({ top: [{ r: -1, sp: 'fake' }], lastCall: 3, rules: E.mergeRules({}) }), 'AI 知道虛假心跳不能拍');
  ok(AI.react.length <= 3 && !/piles/.test(AI.react.toString()), 'AI 不碰任何牌堆');
  ['genki', 'tsundere', 'kuudere', 'tennen', 'cool', 'gentle'].forEach((p) => ['fast', 'last', 'miss', 'joker', 'pass', 'win', 'lose'].forEach((k) => ok(AI.line(p, k), p + ' 有「' + k + '」台詞')));
}

sect('團隊戰');
{
  const s4 = E.setup({ players: players(4), rules: { teams: 2 }, seed: 3 });
  eq([s4.T, s4.team], [2, [0, 1, 0, 1]], '2v2：座位輪流分隊（甲乙甲乙）');
  const s6 = E.setup({ players: players(6), rules: { teams: 3 }, seed: 3 });
  eq([s6.T, s6.team], [2, [0, 1, 0, 1, 0, 1]], '3v3：兩隊、輪流坐');
  const s62 = E.setup({ players: players(6), rules: { teams: 2 }, seed: 3 });
  eq([s62.T, s62.team], [3, [0, 1, 2, 0, 1, 2]], '6 人兩人一隊：三隊');
  const s0 = E.setup({ players: players(5), rules: {}, seed: 3 });
  eq([s0.T, s0.team], [0, [-1, -1, -1, -1, -1]], '個人戰沒有隊伍');
  ok(!E.teamsOk(4, 3) && !E.teamsOk(2, 2) && !E.teamsOk(3, 3) && E.teamsOk(6, 3) && E.teamsOk(12, 3) && E.teamsOk(16, 2) && E.teamsOk(5, 0), 'teamsOk：要剛好分完、而且至少兩隊');
  ok((() => { try { E.setup({ players: players(4), rules: { teams: 3 } }); return false; } catch (e) { return true; } })(), '4 人不能 3 人一隊');
  ok((() => { try { E.setup({ players: players(2), rules: { teams: 2 } }); return false; } catch (e) { return true; } })(), '2 人不能組隊（只有一隊）');
  eq(E.mergeRules({ teams: 5 }).teams, 0, '奇怪的隊伍大小 → 個人戰');
  eq(E.mergeRules({}).tshare, true, '隊友分攤預設開');

  // 隊友分攤：P2（座位 1）最後拍 → 中央 5 張由座位 1、3 輪流拿（3＋2）
  const hit = (rules, pre) => {
    const s = rig(4, [[1, 9, 9], [9, 9], [9, 9], [9, 9]], Object.assign({ teams: 2 }, rules));
    s.center = [C(5), C(6), C(7), C(8)]; s.total = E.census(s); if (pre) pre(s);
    E.flip(s, 0); E.slap(s, 0, 300); E.slap(s, 2, 320); if (!s.passed[3]) E.slap(s, 3, 400);
    const r = E.close(s), col = r.events.filter((e) => e.t === 'collect')[0];
    return { s, col };
  };
  let h = hit({});
  eq(h.col.seats, [1], '受罰的是最後拍（沒拍）的人');
  eq(h.col.to, [{ seat: 1, n: 3 }, { seat: 3, n: 2 }], '隊友分攤：受罰者 3 張、隊友 2 張');
  eq([h.s.piles[1].length, h.s.piles[3].length], [5, 4], '牌真的進了兩個人的牌堆');
  eq(E.census(h.s), h.s.total, '分攤後總數不變');
  eq([h.s.stats[1].penalties, h.s.stats[3].penalties], [1, 0], '受罰次數只算在受罰者身上');
  h = hit({ tshare: false });
  eq(h.col.to, [{ seat: 1, n: 5 }], '關掉隊友分攤：自己收全部');
  h = hit({}, (s) => { s.piles[3] = []; s.passed[3] = 1; s.ranks = [3]; s.total = E.census(s); });
  eq(h.col.to, [{ seat: 1, n: 5 }], '隊友已過關：不會被分到牌');

  // 全隊過關：座位 0、2 空手、拍對一次就過關 → 甲隊第 1；只剩乙隊 → 結束
  const s = rig(4, [[], [1, 9], [], [9, 9]], { teams: 2, clear: 1 }, 1);
  E.flip(s, 1); E.slap(s, 0, 200); E.slap(s, 2, 250); E.slap(s, 3, 300); const r = E.slap(s, 1, 500);
  const tp = r.events.filter((e) => e.t === 'teampass');
  eq(tp.map((e) => [e.team, e.rank]), [[0, 1], [1, 2]], '甲隊全員過關 → 第 1；只剩乙隊 → 第 2');
  eq(s.phase, 'over', '只剩一隊還沒過關就結束（即使那一隊還有兩個人）');
  eq(s.ranks.length, 4, '每個人都有個人名次');
  eq(s.tranks, [0, 1], '隊伍名次');
  const tr = E.teamResults(s);
  eq(tr.map((x) => [x.team, x.rank, x.seats]), [[0, 1, [0, 2]], [1, 2, [1, 3]]], 'teamResults：隊伍與隊員（依個人名次；同分看座位）');
  eq(E.results(s).map((x) => x.team), [0, 0, 1, 1], 'results 帶隊伍');
  eq(E.view(s, 0).tranks, [0, 1], 'view 看得到隊伍名次');

  // 只有一位隊友過關：還不算隊伍過關
  const u = rig(4, [[], [1, 9], [9], [9, 9]], { teams: 2, clear: 1 }, 1);
  E.flip(u, 1); E.slap(u, 0, 200); E.slap(u, 2, 250); E.slap(u, 3, 300); E.slap(u, 1, 500);
  eq([u.passed[0], u.tranks.length, u.phase === 'over'], [1, 0, false], '只有一位隊友過關：隊伍還沒過關、繼續');

  // 提前結算：每隊都有名次
  const f = E.setup({ players: players(6), rules: { teams: 2 }, seed: 9 });
  for (let k = 0; k < 30 && f.phase === 'flip'; k++) { E.flip(f, f.turn); if (f.phase !== 'flip') E.close(f); }
  E.finish(f);
  eq([f.phase, f.tranks.length, new Set(f.tranks).size, f.ranks.length], ['over', 3, 3, 6], '提前結算：三隊都有名次、六人都有名次');
}

sect('整局模擬（AI 對 AI）');
const GAMES = +process.argv[2] || 300;
let flips = 0, longest = 0, done = 0, stuck = 0, capped = 0;
const rulesets = [{}, { decks: 2 }, { mis: 'split' }, { mis: 'last', clear: 1 }, { double: true, sandwich: true, suit: true }, { reverse: true, joker: false }, { special: true }, { strict: true, pace: 'fast' }, { decks: 3, call: 'full' }];
for (let g = 0; g < GAMES; g++) {
  const n = [2, 3, 4, 5, 6, 8, 10, 16][g % 8], rules = rulesets[g % rulesets.length];
  const s = E.setup({ players: players(n), rules, seed: 1000 + g });
  let x = g * 97 + 13; const rnd = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  const profs = Array.from({ length: n }, (_, i) => AI.prof(1 + (i % 5), AI.PERSONAS[i % 6].id));
  let guard = 0, okAll = true;
  while (s.phase !== 'over' && guard++ < 40000) {
    if (s.phase === 'flip') {
      const r = E.flip(s, s.turn); if (!r.ok) { okAll = false; break; }
      // 每位未過關的人各自決定要不要拍（只看公開 view）
      const acts = [];
      for (let i = 0; i < n; i++) if (!s.passed[i]) { const a = AI.react(E.view(s, i), profs[i], rnd); if (a.slap) acts.push([i, a.ms]); }
      acts.sort((a, b) => a[1] - b[1]);
      const lim = E.PACE[s.rules.pace].slap;
      acts.forEach(([i, ms]) => { if (ms <= lim && s.phase !== 'over') E.slap(s, i, ms); });
      if (s.phase === 'slap' || s.phase === 'miss') E.close(s);
    } else if (s.phase === 'slap' || s.phase === 'miss') E.close(s);
    if (E.census(s) !== s.total) { okAll = false; console.log('  總數錯誤', g); break; }
  }
  if (s.phase !== 'over' && rules.strict) { E.finish(s); capped++; eq(E.census(s), s.total, '第 ' + g + ' 局：提前結算後總數不變'); }
  if (s.phase === 'over') done++; else { stuck++; if (process.env.HPDBG) console.log('    卡住', g, n, JSON.stringify(rules), s.piles.map((p) => p.length), s.clears, s.passed); }
  ok(okAll, '第 ' + g + ' 局流程正常');
  if (s.phase === 'over') {
    eq(s.ranks.length, n, '第 ' + g + ' 局：每個人都有名次');
    eq(new Set(s.ranks).size, n, '第 ' + g + ' 局：名次不重複');
  }
  flips += s.flips; longest = Math.max(longest, s.flips);
}
ok(stuck === 0, GAMES + ' 局都下得完（卡住 ' + stuck + ' 局）');
// 團隊戰整局模擬
let tdone = 0, tflips = 0;
const TG = Math.max(30, Math.round(GAMES / 4));
for (let g = 0; g < TG; g++) {
  const opt = [[4, 2], [6, 3], [6, 2], [8, 2], [12, 3], [16, 2], [12, 2]][g % 7], n = opt[0];
  const rules = Object.assign({ teams: opt[1], tshare: g % 5 !== 4 }, rulesets[g % rulesets.length]);
  const s = E.setup({ players: players(n), rules, seed: 5000 + g });
  let x = g * 131 + 7; const rnd = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  const profs = Array.from({ length: n }, (_, i) => AI.prof(1 + ((i * 3) % 5), AI.PERSONAS[i % 6].id));
  let guard = 0, okAll = true;
  while (s.phase !== 'over' && guard++ < 40000) {
    if (s.phase === 'flip') {
      if (!E.flip(s, s.turn).ok) { okAll = false; break; }
      const acts = [];
      for (let i = 0; i < n; i++) if (!s.passed[i]) { const a = AI.react(E.view(s, i), profs[i], rnd); if (a.slap) acts.push([i, a.ms]); }
      acts.sort((a, b) => a[1] - b[1]);
      const lim = E.PACE[s.rules.pace].slap;
      acts.forEach(([i, ms]) => { if (ms <= lim && s.phase !== 'over') E.slap(s, i, ms); });
      if (s.phase === 'slap' || s.phase === 'miss') E.close(s);
    } else E.close(s);
    if (E.census(s) !== s.total) { okAll = false; console.log('  團隊戰總數錯誤', g); break; }
  }
  if (s.phase !== 'over') E.finish(s);
  ok(okAll, '團隊戰第 ' + g + ' 局流程正常');
  eq([s.ranks.length, new Set(s.ranks).size], [n, n], '團隊戰第 ' + g + ' 局：每個人都有名次');
  eq([s.tranks.length, new Set(s.tranks).size], [s.T, s.T], '團隊戰第 ' + g + ' 局：每隊都有名次');
  // 隊伍名次要跟「最後一位隊員過關的順序」一致
  const lastIdx = (t) => Math.max(...s.ranks.map((i, k) => (s.team[i] === t ? k : -1)));
  ok(s.tranks.every((t, k) => k === 0 || lastIdx(t) > lastIdx(s.tranks[k - 1])), '團隊戰第 ' + g + ' 局：隊伍名次依全隊過關的先後');
  if (guard < 40000) tdone++;
  tflips += s.flips;
}
console.log('    團隊戰 ' + TG + ' 局，自然結束 ' + tdone + ' 局，平均翻牌 ' + Math.round(tflips / TG) + ' 次');

console.log('    ' + done + ' 局完成（其中 ' + capped + ' 局是嚴格過關打太久、用提前結算收尾），平均翻牌 ' + Math.round(flips / GAMES) + ' 次，最長 ' + longest + ' 次');

console.log('\n' + (fail ? '✘' : '✓') + ' 大心臟：' + pass + ' 通過，' + fail + ' 失敗');
process.exit(fail ? 1 : 0);

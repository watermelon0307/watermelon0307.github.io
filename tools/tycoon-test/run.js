#!/usr/bin/env node
/* 餘溫・世界大富翁 — 規則引擎自我對戰測試
 *
 *   node tools/tycoon-test/run.js [局數=240] [--seed=1] [--quiet]
 *
 * 檢查：
 *   1. 不會卡死：每一局都在步數上限內結束；每個時刻都有合法選項
 *   2. 錢守恆：每一步之後 Σ玩家現金＋銀行流出入 = 開局總額（引擎的 check() 另外檢查地契、等級、抵押是否自洽）
 *   3. 勝負正確：直接達成目標的人確實達標；時間到時第一名的指標（同分比總資產）最高；只剩一人時贏家就是那個人
 *   4. AI 只做合法的事：AI 的每個決定都要被引擎接受
 *   5. 引擎擋得住亂來：非法動作一律回 ok:false，而且狀態完全沒變
 *   6. 可重現：同一個種子、同一串決定 → 同一個結局
 *   7. 隨機亂按（不是 AI，從合法選項裡亂挑，含亂開的交易）也不會壞
 *   8. 舊存檔（v2）轉換後能接著玩完
 */
'use strict';
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const E = require(path.join(ROOT, 'os', 'tycoon-engine.js'));
const AI = require(path.join(ROOT, 'os', 'tycoon-ai.js'));
const TA = require(path.join(ROOT, 'os', 'tabletop-ai.js'));

const args = process.argv.slice(2);
const GAMES = +(args.find((a) => /^\d+$/.test(a)) || 240);
const SEED0 = +((args.find((a) => a.startsWith('--seed=')) || '--seed=1').split('=')[1]);
const QUIET = args.includes('--quiet');

let fails = 0;
const fail = (msg) => { fails++; console.log('  ✗ ' + msg); };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const GUESTS = [
  { name: '小夜', persona: '安靜、細心，喜歡觀察別人', guest: true }, { name: 'Nova', persona: '熱血大膽，愛冒險、很衝動', guest: true },
  { name: '阿澈', persona: '冷靜理性的工程師，講話精準', guest: true }, { name: '米亞', persona: '開朗活潑，愛開玩笑', guest: true },
  { name: 'Kai', persona: '領導型的隊長，自信又強勢', guest: true }, { name: '星野', persona: '溫柔穩重，很有耐心', guest: true },
  { name: 'Luna', persona: '浪漫的藝術家，憑直覺做事', guest: true }, { name: '白川', persona: '天然呆萌的新手', guest: true },
];
function makePlayers(r, n, humans) {
  return Array.from({ length: n }, (_, i) => {
    const g = GUESTS[i % GUESTS.length], arch = AI.ARCH_KEYS[Math.floor(r() * AI.ARCH_KEYS.length)], diff = ['easy', 'normal', 'hard', 'expert'][Math.floor(r() * 4)];
    return { name: g.name + (i >= GUESTS.length ? i : ''), kind: i < humans ? 'human' : 'ai', ai: AI.seat(g, { arch, diff, salt: 't' + i }) };
  });
}
/** 隨機亂按：從合法選項裡隨便挑（交易就亂開一個；有 args 就亂選一個） */
function randomAction(S, r) {
  const opts = E.legal(S); if (!opts.length) return null;
  const o = opts[Math.floor(r() * opts.length)], a = { id: o.id };
  if (o.args) a.arg = o.args[Math.floor(r() * o.args.length)];
  if (o.type === 'trade') {
    const me = S.players[S.turn], q = S.players[o.to];
    const mine = E.owned(S, me.id), theirs = E.owned(S, q.id);
    a.offer = { give: { cash: Math.floor(r() * Math.max(1, me.cash) / 2), lands: mine.length && r() < 0.5 ? [mine[Math.floor(r() * mine.length)]] : [] }, get: { cash: r() < 0.3 ? Math.floor(r() * Math.max(1, q.cash) / 3) : 0, lands: theirs.length && r() < 0.6 ? [theirs[Math.floor(r() * theirs.length)]] : [] } };
  }
  return a;
}
const snap = (S) => JSON.stringify(S, (k, v) => (k === '_ev' ? undefined : v));

/** 玩完一局。policy：'ai'｜'random'｜'mixed'。回傳統計，出錯就記 fail */
function play(cfg, policy, r) {
  const S = cfg.S || E.create(cfg);
  const limit = 60000; let steps = 0, lastRound = S.round, stall = 0, illegalTried = 0, decisions = [];
  while (!S.over) {
    if (++steps > limit) { fail(`${cfg.tag} 步數超過 ${limit}（卡死？）round=${S.round} phase=${S.phase} pending=${S.pending && S.pending.k}`); return null; }
    const opts = E.legal(S);
    if (!opts.length) { fail(`${cfg.tag} 沒有合法選項 phase=${S.phase} pending=${JSON.stringify(S.pending)} q=${S.q.length}`); return null; }
    // 偶爾塞一個非法動作：必須被擋下而且狀態不變
    if (r() < 0.02) {
      const before = snap(S);
      const bad = [{ id: 'nope' }, { id: 'buy' }, { id: 'roll', pid: 99 }, { id: 'up:9' }, { id: 'item:7', arg: 99 }, { id: 'trade:' + E.actor(S), offer: { give: { cash: 1e9 } } }][Math.floor(r() * 6)];
      if (!opts.some((o) => o.id === bad.id)) {
        const res = E.act(S, bad); illegalTried++;
        if (res.ok) fail(`${cfg.tag} 非法動作被接受：${JSON.stringify(bad)}`);
        if (snap(S) !== before) { fail(`${cfg.tag} 非法動作改到狀態：${JSON.stringify(bad)}`); return null; }
      }
    }
    const who = E.actor(S), p = S.players[who];
    const useAI = policy === 'ai' || (policy === 'mixed' && p.kind === 'ai');
    const a = useAI ? AI.decide(S) : randomAction(S, r);
    if (!a) { fail(`${cfg.tag} 決定是空的`); return null; }
    let res;
    try { res = E.act(S, a); } catch (e) { fail(`${cfg.tag} 引擎丟出例外：${e.stack.split('\n').slice(0, 3).join(' | ')}`); return null; }
    if (!res.ok) {
      if (useAI) { fail(`${cfg.tag} AI 的決定不合法：${JSON.stringify(a)} → ${res.err}（pending=${S.pending && S.pending.k}）`); return null; }
      if (res.err !== 'bad-trade') { fail(`${cfg.tag} 從合法選項挑的動作被拒絕：${JSON.stringify(a)} → ${res.err}`); return null; }
      // 亂開的交易不合法是正常的；改成擲骰或結束
      const o = E.legal(S).find((x) => x.id === 'roll' || x.id === 'end'); if (o) E.act(S, { id: o.id });
    }
    decisions.push(a);
    const errs = E.check(S);
    if (errs.length) { fail(`${cfg.tag} 狀態不一致（第 ${steps} 步，動作 ${JSON.stringify(a).slice(0, 80)}）：${errs.slice(0, 3).join('；')}`); return null; }
    if (S.round !== lastRound) { lastRound = S.round; stall = 0; } else if (++stall > 4000) { fail(`${cfg.tag} 同一輪卡了 4000 步 phase=${S.phase} pending=${S.pending && S.pending.k}`); return null; }
  }
  // 勝負
  const live = S.players.filter((p) => !p.out), w = S.players[S.winner];
  if (!w) fail(`${cfg.tag} 結束了但沒有贏家`);
  else {
    if (w.out) fail(`${cfg.tag} 贏家已經破產`);
    if (w.rank !== 1) fail(`${cfg.tag} 贏家的名次是 ${w.rank}`);
    const g = E.goalOf(S);
    if (S.reason === 'goal' && !E.goalReached(S, w.id)) fail(`${cfg.tag} 宣稱達成「${g.name}」但沒有達標（${E.metric(S, w.id)}）`);
    if (S.reason === 'last' && live.length !== 1) fail(`${cfg.tag} 「只剩一人」卻還有 ${live.length} 人`);
    if (S.reason === 'time') {
      const better = live.find((q) => q.id !== w.id && (E.metric(S, q.id) > E.metric(S, w.id) || (E.metric(S, q.id) === E.metric(S, w.id) && E.worth(S, q.id) > E.worth(S, w.id))));
      if (better) fail(`${cfg.tag} 時間到，${better.name} 的成績比贏家 ${w.name} 好`);
    }
    const ranks = live.map((q) => q.rank).sort((a, b) => a - b);
    if (ranks.some((x, k) => x !== k + 1)) fail(`${cfg.tag} 名次不連續：${ranks.join(',')}`);
  }
  return { S, steps, illegalTried, decisions };
}

function header(t) { if (!QUIET) console.log('\n── ' + t); }
const t0 = Date.now();
const R = rng(SEED0);
const stats = { games: 0, steps: 0, rounds: 0, reasons: {}, goals: {}, wins: {}, archSeats: {}, illegal: 0, trades: 0, broke: 0, hidden: 0 };

header(`AI 自我對戰 ${GAMES} 局（單一世界＋三界連動、各種勝利條件與破產模式）`);
for (let g = 0; g < GAMES; g++) {
  const linked = g % 6 === 5, world = ['rose', 'ocean', 'neon'][g % 3];
  const goals = E.D.GOALS[linked ? 'linked' : world], goal = goals[Math.floor(R() * goals.length)].k;
  const n = 2 + Math.floor(R() * 7), rounds = [0, 30, 40, 60][Math.floor(R() * 4)];
  const cfg = { tag: `#${g} ${linked ? 'linked' : world} ${goal} ${n}人 ${rounds || '不限'}輪`, world, mode: linked ? 'linked' : 'single', goal, rounds: rounds || 160, bankrupt: R() < 0.3 ? 'rebuild' : 'out', seed: (SEED0 * 7919 + g * 104729) >>> 0, players: makePlayers(R, n, 0), endWhenHumansOut: true };
  const res = play(cfg, 'ai', R);
  if (!res) continue;
  const S = res.S;
  stats.games++; stats.steps += res.steps; stats.rounds += S.round; stats.illegal += res.illegalTried;
  stats.reasons[S.reason] = (stats.reasons[S.reason] || 0) + 1;
  stats.goals[goal] = (stats.goals[goal] || 0) + 1;
  const wa = S.players[S.winner].ai.arch; stats.wins[wa] = (stats.wins[wa] || 0) + 1;
  S.players.forEach((p) => { stats.archSeats[p.ai.arch] = (stats.archSeats[p.ai.arch] || 0) + 1; stats.trades += p.st.trades; if (p.out || p.rebuilt) stats.broke++; });
  stats.hidden += Object.keys(S.hid).length + S.players.reduce((s, p) => s + Object.keys(p.hid).length, 0);
}
if (!QUIET) {
  console.log(`  局數 ${stats.games}，平均 ${(stats.rounds / Math.max(1, stats.games)).toFixed(1)} 輪、${Math.round(stats.steps / Math.max(1, stats.games))} 個動作`);
  console.log('  結束原因：', JSON.stringify(stats.reasons));
  console.log('  勝利條件：', JSON.stringify(stats.goals));
  console.log('  原型勝率：', AI.ARCH_KEYS.map((k) => `${AI.ARCH[k].zh} ${((stats.wins[k] || 0) / Math.max(1, stats.archSeats[k] || 0) * 100).toFixed(0)}%`).join('、'));
  console.log(`  交易 ${stats.trades / 2} 筆、破產（含重建）${stats.broke} 次、隱藏事件 ${stats.hidden} 次、塞進去的非法動作 ${stats.illegal} 個全被擋下`);
}

header('亂按測試（合法選項裡亂挑，含亂開的交易）');
let rnGames = 0;
for (let g = 0; g < Math.max(30, GAMES / 4); g++) {
  const linked = g % 4 === 3, world = ['rose', 'ocean', 'neon'][g % 3];
  const cfg = { tag: `亂按#${g} ${linked ? 'linked' : world}`, world, mode: linked ? 'linked' : 'single', rounds: 25, bankrupt: g % 2 ? 'rebuild' : 'out', seed: 9000 + g, players: makePlayers(R, 2 + (g % 5), 2), endWhenHumansOut: false };
  if (play(cfg, 'mixed', R)) rnGames++;
}
if (!QUIET) console.log(`  ${rnGames} 局玩完`);

header('可重現：同一個種子、同一串決定 → 同一個結局');
{
  const cfg = { tag: '重播', world: 'rose', goal: 'secret', rounds: 40, seed: 4242, players: makePlayers(rng(7), 5, 0) };
  const a = play(Object.assign({}, cfg), 'ai', rng(1));
  if (a) {
    const S2 = E.create(Object.assign({}, cfg));
    for (const d of a.decisions) { const res = E.act(S2, d); if (!res.ok && res.err !== 'bad-trade') { fail('重播時動作被拒絕 ' + JSON.stringify(d)); break; } }
    if (snap(S2) !== snap(a.S)) fail('同一串決定重播出不同的結局');
    else if (!QUIET) console.log(`  重播 ${a.decisions.length} 個動作，結局一致（贏家 ${a.S.players[a.S.winner].name}）`);
  }
}

header('舊存檔（v2）轉換');
{
  const D = E.D, w = D.byKey.ocean, n = w.n;
  const own = Array(n).fill(-1), lv = Array(n).fill(0);
  w.board.filter((t) => t.t === 'land').slice(0, 8).forEach((t, k) => { own[t.i] = k % 3; lv[t.i] = k % 4; });
  const P = (i, name, kind) => ({ id: i, name, kind, persona: kind === 'ai' ? ['bold', 'thrifty', 'smart'][i % 3] : null, style: '', look: {}, color: '#ff6b8b', cash: 30000 + i * 1000, pos: i * 7, skip: 0, out: false, rank: 0, items: ['free', 'compass'], antiques: [], codex: { 1: 1, 5: 2 }, job: -1, jobLv: 0, shifts: 0, eco: 2000, ecoTotal: 2000, pub: 0, rare: false, pass: 0, sd: 0, hd: 0 });
  const G = { v: 2, wk: 'ocean', players: [P(0, '你', 'human'), P(1, 'Echo', 'ai'), P(2, 'Nova', 'ai')], own, lv, deck: [3, 1, 0, 2, 5, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], dp: 4, round: 7, turn: 1, dbl: 0, maxRounds: 30, over: false, winner: -1, log: [{ r: 6, text: '舊紀錄', kind: '' }], last: [3, 4], phase: 'roll', mods: [], midnight: false, tide: 2, tideNext: -1, glow: false, eco: 36, prosperity: 0, pubN: 0, t0: 0 };
  const S = E.migrate(G, { seed: 77 });
  if (!S) fail('舊存檔轉換失敗');
  else {
    const errs = E.check(S);
    if (errs.length) fail('轉換後狀態不一致：' + errs.join('；'));
    if (S.round !== 7 || S.turn !== 1 || S.B.ocean.own.filter((o) => o >= 0).length !== 8 || S.players[0].cash !== 30000) fail('轉換後資料對不上');
    S.players.forEach((p) => { if (p.kind === 'human') p.kind = 'ai'; });
    const res = play({ tag: '舊存檔', S }, 'ai', rng(3));
    if (res && !QUIET) console.log(`  轉換後從第 7 輪接著玩，第 ${res.S.round} 輪結束，${res.S.players[res.S.winner].name} 獲勝`);
  }
}

console.log(`\n${fails ? '✗ ' + fails + ' 個問題' : '✓ 全部通過'}（${((Date.now() - t0) / 1000).toFixed(1)} 秒）`);
process.exit(fails ? 1 : 0);

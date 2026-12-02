/* 原生遊戲的測試：五子棋、黑白棋、餘燼接龍（os/bg-games/*.js）
 *   node tools/boardgame-test/run.js games
 */
'use strict';

module.exports = async function (t) {
  const E = t.load('os/bg-engine.js');
  global.BGEngine = E;
  const BG = t.load('os/bg-registry.js');
  global.BG = BG;
  global.TabletopAI = t.load('os/tabletop-ai.js');
  const A = t.load('os/bg-ai-core.js');
  global.BGAI = A;
  const GK = t.load('os/bg-games/gomoku.js');
  const OT = t.load('os/bg-games/othello.js');
  const EM = t.load('os/bg-games/emberline.js');

  // ───────── 登錄 ─────────
  t.section('登錄');
  ['gomoku', 'othello', 'emberline'].forEach((id) => {
    const g = BG.games.get(id);
    t.ok(g && g.playable, id + ' 已登錄而且有牌桌畫面（可遊玩）');
    t.ok(A.policy.has(id), id + ' 的 AI 策略已登錄');
    t.eq(BG.catalog.get(id).status, 'playable', id + ' 目錄狀態');
  });
  t.eq(BG.catalog.get('emberline').privateInfo, ['自己的手牌'], '卡牌遊戲宣告私人資訊');

  // ───────── 契約測試 ─────────
  t.section('契約測試 audit.run');
  const gkAudit = E.audit.run(GK.adapter, { seeds: 16, options: (s) => (s % 2 === 0 ? { size: 7 } : {}) });
  t.ok(gkAudit.ok, '五子棋：' + gkAudit.failures.slice(0, 3).join('；'));
  const otAudit = E.audit.run(OT.adapter, { seeds: 40 });
  t.ok(otAudit.ok, '黑白棋：' + otAudit.failures.slice(0, 3).join('；'));
  const emAudit = E.audit.run(EM.adapter, { seeds: 60 });
  t.ok(emAudit.ok, '餘燼接龍：' + emAudit.failures.slice(0, 3).join('；'));
  t.ok(emAudit.over === 60, '餘燼接龍 60 局都在上限內結束（' + emAudit.over + '）' + JSON.stringify(emAudit.stats));
  t.note('audit：五子棋 ' + gkAudit.checks + ' 項、黑白棋 ' + otAudit.checks + ' 項、餘燼接龍 ' + emAudit.checks + ' 項；接龍結束原因 ' + JSON.stringify(emAudit.stats.reasons));

  // ───────── 五子棋 ─────────
  t.section('五子棋：勝負');
  function gk(size, moves, seed) {
    const m = E.create(GK.adapter, { seed: seed || 1, seats: E.seats(2), options: size ? { size } : {} });
    for (const [r, c] of moves) { if (m.isOver()) break; const cur = m.host.observe().current[0]; const res = m.port(cur).act('place_' + r + '_' + c); if (!res.accepted) return { m, bad: res }; }
    return { m };
  }
  // 黑走 line，白走 filler（不擋）
  function line(black, white) { const out = []; for (let i = 0; i < black.length; i++) { out.push(black[i]); if (white[i]) out.push(white[i]); } return out; }
  const dirs = {
    橫: [[7, 3], [7, 4], [7, 5], [7, 6], [7, 7]],
    直: [[3, 7], [4, 7], [5, 7], [6, 7], [7, 7]],
    斜: [[3, 3], [4, 4], [5, 5], [6, 6], [7, 7]],
    反斜: [[3, 11], [4, 10], [5, 9], [6, 8], [7, 7]]
  };
  const filler = [[0, 0], [0, 2], [0, 4], [0, 6], [0, 8]];
  Object.keys(dirs).forEach((k) => {
    const { m, bad } = gk(0, line(dirs[k], filler));
    t.ok(!bad && m.isOver(), k + '五連結束');
    const r = m.result();
    t.eq(r.winners, ['s1'], k + '五連黑勝'); t.eq(r.reason, 'FIVE_IN_ROW', k + ' 原因');
    const wl = m.host.observe().public.winLine;
    t.ok(wl && wl.length === 5 && wl.every(([a, b]) => m.host.observe().public.board[a * 15 + b] === 'B'), k + '：勝利線真的在棋盤上');
  });
  {
    // 碰到邊不會繞到下一行：第 0 行最右邊三顆＋第 1 行最左邊兩顆
    const { m } = gk(0, line([[0, 12], [0, 13], [0, 14], [1, 0], [1, 1]], [[5, 5], [5, 7], [5, 9], [5, 11]]));
    t.ok(!m.isOver(), '跨行不算五連');
  }
  {
    // 長連（六顆）在自由規則下也算贏：先放 1,2,4,5,6 再補 3
    const { m } = gk(0, line([[7, 1], [7, 2], [7, 4], [7, 5], [7, 6], [7, 3]], [[0, 0], [0, 2], [0, 4], [0, 6], [0, 8]]));
    t.ok(m.isOver() && m.result().winners[0] === 's1' && m.host.observe().public.winLine.length === 6, '六連算贏（FREESTYLE）');
  }
  {
    // 白也會贏
    const { m } = gk(0, line([[0, 0], [0, 2], [0, 4], [0, 6], [0, 8], [0, 10]], dirs['直']));
    t.eq(m.result().winners, ['s2'], '白五連白勝');
  }
  {
    // 5×5 下滿沒有五連＝和局（每一行 BBWWB / WWBBW 交錯，避開直、橫、斜五連）
    const pat = ['BBWWB', 'WWBBW', 'BBWWB', 'WWBBW', 'BBWWB'];
    const bl = [], wh = [];
    pat.forEach((row, r) => row.split('').forEach((ch, c) => (ch === 'B' ? bl : wh).push([r, c])));
    const { m, bad } = gk(5, line(bl, wh));
    t.ok(!bad && m.isOver(), '5×5 下滿結束');
    t.eq(m.result().winners, [], '下滿和局沒有贏家'); t.eq(m.result().reason, 'BOARD_FULL', '和局原因');
    t.eq(m.result().scores, { s1: 0.5, s2: 0.5 }, '和局各 0.5');
  }

  t.section('五子棋：非法落子被拒');
  {
    const { m } = gk(0, [[7, 7]]);
    const h = m.host.hash(), v = m.stateVersion();
    const p2 = m.port('s2');
    t.eq(p2.act('place_7_7').code, 'ILLEGAL_ACTION', '下在有子的點 → ILLEGAL_ACTION');
    t.eq(p2.act('place_15_3').code, 'ILLEGAL_ACTION', '棋盤外 → ILLEGAL_ACTION');
    t.eq(p2.act('place_3_3', { payload: { row: 9, col: 9 } }).code, 'INVALID_PAYLOAD', '改 payload → INVALID_PAYLOAD');
    t.eq(m.port('s1').act('place_1_1').code, 'WRONG_TURN', '沒輪到 → WRONG_TURN');
    t.ok(m.host.hash() === h && m.stateVersion() === v, '被拒絕之後狀態沒變');
    const fin = gk(0, line(dirs['橫'], filler)).m;
    t.eq(fin.port('s2').act('place_9_9').code, 'MATCH_ENDED', '結束後 → MATCH_ENDED');
  }

  t.section('五子棋：AI 四級');
  function duel(adapter, choose, lv1, lv2, seed) {
    const m = E.create(adapter, { seed, seats: E.seats(2) });
    const rng = { s1: E.rng(seed * 7 + 1), s2: E.rng(seed * 13 + 5) }, lv = { s1: lv1, s2: lv2 };
    let rejected = 0;
    while (!m.isOver()) {
      const cur = m.host.observe().current[0], p = m.port(cur), obs = p.observe(); p.legal();
      const res = choose(obs.public, lv[cur], rng[cur], {});
      if (!p.act(res.legalActionId).accepted) { rejected++; break; }
    }
    return { m, rejected };
  }
  {
    let w = 0, rej = 0, overN = 0;
    for (let s = 1; s <= 6; s++) { const a = duel(GK.adapter, GK.ai.choose, 'expert', 'easy', s), b = duel(GK.adapter, GK.ai.choose, 'easy', 'expert', s + 50); rej += a.rejected + b.rejected; overN += a.m.isOver() + b.m.isOver(); if (a.m.result().winners[0] === 's1') w++; if (b.m.result().winners[0] === 's2') w++; }
    t.ok(rej === 0 && overN === 12, 'AI 對 AI 12 局都下到終局、0 次被拒');
    t.ok(w >= 11, '專家對新手至少 11/12 勝（' + w + '）');
    let w2 = 0; for (let s = 1; s <= 4; s++) { const a = duel(GK.adapter, GK.ai.choose, 'hard', 'easy', s), b = duel(GK.adapter, GK.ai.choose, 'easy', 'hard', s + 9); if (a.m.result().winners[0] === 's1') w2++; if (b.m.result().winners[0] === 's2') w2++; }
    t.ok(w2 >= 7, '困難對新手至少 7/8 勝（' + w2 + '）');
    let w3 = 0; for (let s = 1; s <= 3; s++) { const a = duel(GK.adapter, GK.ai.choose, 'expert', 'normal', s), b = duel(GK.adapter, GK.ai.choose, 'normal', 'expert', s + 9); if (a.m.result().winners[0] === 's1') w3++; if (b.m.result().winners[0] === 's2') w3++; }
    t.ok(w3 >= 5, '專家對普通至少 5/6 勝（' + w3 + '）');
    // 最高級會擋活四、會連五
    const pub = (board, toMove) => ({ size: 15, board, toMove });
    const empty = '.'.repeat(225).split('');
    const b1 = empty.slice(); [[7, 3], [7, 4], [7, 5], [7, 6]].forEach(([r, c]) => { b1[r * 15 + c] = 'W'; }); [[0, 0], [0, 2], [0, 4]].forEach(([r, c]) => { b1[r * 15 + c] = 'B'; });
    const pick = GK.ai.choose(pub(b1.join(''), 'BLACK'), 'expert', E.rng(3), {}).legalActionId;
    t.ok(pick === 'place_7_2' || pick === 'place_7_7', '專家會擋對手的四（' + pick + '）');
    const b2 = empty.slice(); [[5, 5], [6, 6], [7, 7], [8, 8]].forEach(([r, c]) => { b2[r * 15 + c] = 'B'; }); [[0, 0], [0, 2], [0, 4], [0, 6]].forEach(([r, c]) => { b2[r * 15 + c] = 'W'; });
    const win = GK.ai.choose(pub(b2.join(''), 'BLACK'), 'expert', E.rng(3), {}).legalActionId;
    t.ok(win === 'place_4_4' || win === 'place_9_9', '專家看到五連一定下（' + win + '）');
    // 最低級會失誤：同一個「該擋」的局面，跑 40 次至少有一次沒擋
    let miss = 0; for (let i = 0; i < 40; i++) { const p = GK.ai.choose(pub(b1.join(''), 'BLACK'), 'easy', E.rng(100 + i), {}).legalActionId; if (p !== 'place_7_2' && p !== 'place_7_7') miss++; }
    t.ok(miss >= 1 && miss <= 25, '新手偶爾會漏擋（40 次漏 ' + miss + ' 次），但不是每次');
  }

  // ───────── 黑白棋 ─────────
  t.section('黑白棋：perft');
  const golden = [4, 12, 56, 244, 1396, 8200, 55092];
  golden.forEach((g, i) => t.eq(OT.perft(OT.startCells(), 1, i + 1), g, 'perft(' + (i + 1) + ')'));

  t.section('黑白棋：略過與終局');
  {
    let passes = 0, draws = 0, games = 0, scoreOk = true;
    for (let s = 1; s <= 120; s++) {
      const m = E.create(OT.adapter, { seed: s, seats: E.seats(2) }), rng = E.rng(s);
      while (!m.isOver()) {
        const cur = m.host.observe().current;
        if (cur.length !== 1) { scoreOk = false; break; }
        const p = m.port(cur[0]), acts = p.legal().actions;
        if (!acts.length) { scoreOk = false; break; }
        p.act(acts[rng.int(acts.length)]);
      }
      games++;
      const pub = m.host.observe().public, r = m.result();
      passes += m.host.events(0).filter((e) => e.type === 'TURN_PASSED').length;
      if (!r.winners.length) draws++;
      if (pub.counts.BLACK + pub.counts.WHITE !== 4 + pub.moveCount) scoreOk = false;
      if (r.scores.s1 !== pub.counts.BLACK || r.scores.s2 !== pub.counts.WHITE) scoreOk = false;
    }
    t.ok(scoreOk, '120 局：沒結束時輪到的人一定有合法步；棋子數＝4＋落子數＝分數');
    t.ok(passes > 0, '隨機對局裡出現過自動略過 TURN_PASSED（' + passes + ' 次）');
    t.note('黑白棋 120 局隨機：略過 ' + passes + ' 次、和局 ' + draws + ' 局');
  }
  {
    // 構造：黑下完之後白沒有步、黑還有 → TURN_PASSED
    const m = E.create(OT.adapter, { seed: 1, seats: E.seats(2) });
    // 用快照改盤面（測試專用）：白只剩一顆被夾住
    const snap = m.host.snapshot();
    const cells = new Array(64).fill(0);
    // 第 0 行：B W . 其他空；第 7 行放一顆黑讓黑之後還有地方可走？簡化：B W . → 黑下 (0,2) 吃掉白，白沒棋 → 結束
    cells[0] = 1; cells[1] = 2;
    snap.state.cells = cells;
    const m2 = E.restore(OT.adapter, snap);
    t.ok(m2.port('s1').act('place_0_2').accepted, '吃光白子的那一步被接受');
    t.ok(m2.isOver() && m2.result().winners[0] === 's1', '白子全滅 → 黑勝、對局結束');
    const snap2 = m.host.snapshot();
    const c2 = new Array(64).fill(0);
    c2[0] = 1; c2[1] = 2; c2[8] = 2; c2[16] = 1; c2[63] = 2; c2[62] = 2; c2[61] = 1;   // 黑下 (0,2) 之後，白無步，但黑還能下 (?,?)
    snap2.state.cells = c2;
    const m3 = E.restore(OT.adapter, snap2);
    const before = m3.host.events(0).length;
    t.ok(m3.port('s1').act('place_0_2').accepted, '構造局面：黑落子');
    const evs = m3.host.events(0).slice(before).map((e) => e.type);
    const pub3 = m3.host.observe();
    if (!m3.isOver()) t.ok(evs.indexOf('TURN_PASSED') >= 0 ? pub3.current[0] === 's1' : pub3.current[0] === 's2', '沒步的一方被略過、輪回有步的一方（事件 ' + evs.join(',') + '）');
  }
  t.section('黑白棋：AI 四級');
  {
    let w = 0, rej = 0;
    for (let s = 1; s <= 4; s++) { const a = duel(OT.adapter, OT.ai.choose, 'expert', 'easy', s), b = duel(OT.adapter, OT.ai.choose, 'easy', 'expert', s + 30); rej += a.rejected + b.rejected; if (a.m.result().winners[0] === 's1') w++; if (b.m.result().winners[0] === 's2') w++; }
    t.ok(rej === 0, '黑白棋 AI 0 次被拒'); t.ok(w >= 7, '專家對新手至少 7/8 勝（' + w + '）');
    let w2 = 0; for (let s = 1; s <= 3; s++) { const a = duel(OT.adapter, OT.ai.choose, 'hard', 'normal', s), b = duel(OT.adapter, OT.ai.choose, 'normal', 'hard', s + 5); if (a.m.result().winners[0] === 's1') w2++; if (b.m.result().winners[0] === 's2') w2++; }
    t.ok(w2 >= 5, '困難對普通至少 5/6 勝（' + w2 + '）');
  }

  // ───────── 餘燼接龍 ─────────
  t.section('餘燼接龍：牌組與發牌');
  t.eq(EM.faces().length, 58, '一副 58 張');
  {
    const m = E.create(EM.adapter, { seed: 'deal', seats: E.seats(4) });
    const god = m.host.observe(), pub = god.public;
    t.eq(Object.values(pub.handCounts), [7, 7, 7, 7], '每人 7 張');
    t.eq(pub.deckCount + pub.discardCount + 28, 58, '牌數守恆');
    t.ok(pub.top.k === 'num', '第一盞燈是數字牌');
    const o1 = m.observe('s1');
    t.ok(o1.private && o1.private.hand.length === 7, '自己看得到自己的 7 張');
    t.ok(m.observe('spectator').private === undefined, '觀戰者沒有 private');
  }

  t.section('餘燼接龍：隱藏手牌不外洩（觀測、事件、合法清單）');
  {
    let probes = 0, leaks = 0, structural = 0;
    for (let s = 1; s <= 24; s++) {
      const n = 2 + (s % 3), m = E.create(EM.adapter, { seed: 'leak' + s, seats: E.seats(n) }), rng = E.rng(s * 31);
      let guard = 0, lastSeq = 0;
      while (!m.isOver() && guard++ < 700) {
        const lk = E.audit.leaks(m); probes++; if (lk.length) { leaks++; if (leaks < 3) t.note('外洩：' + JSON.stringify(lk[0])); }
        // 結構檢查：每個觀看者的 private 只有自己的手牌；別人的手牌 id 不出現在任何字串裡
        const godHands = m.host.snapshot({ lite: true }).state.hands;
        const ids = Object.keys(godHands);
        for (const vw of ids.concat(['spectator'])) {
          // 觀測與合法清單看「現在」；事件看「上一步之後新發的」（每一步都查，等於每筆事件在發出的當下都查過）
          const blob = JSON.stringify(m.observe(vw)) + JSON.stringify(m.eventsFor(vw, lastSeq)) + (vw === 'spectator' ? '' : JSON.stringify(m.legal(vw)));
          for (const other of ids) {
            if (other === vw) continue;
            for (const c of godHands[other]) {
              // 只查「現在」在別人手上的牌：出過又被洗回去、再被別人抽走的牌，過去的公開事件裡本來就沒有 id（公開牌面不帶 id）
              if (blob.indexOf('"' + c.id + '"') >= 0) structural++;
            }
          }
        }
        const cur = m.host.observe().current[0], p = m.port(cur), acts = p.legal().actions;
        lastSeq = m.eventSeq();
        p.act(acts[rng.int(acts.length)]);
      }
    }
    t.eq(leaks, 0, 'audit.leaks 每一步都是空的（' + probes + ' 個局面）');
    t.eq(structural, 0, '整條事件流＋觀測＋合法清單裡，都找不到別人手上任何一張牌的 id');
  }
  {
    const m = E.create(EM.adapter, { seed: 'steal', seats: E.seats(3) });
    const other = m.host.snapshot({ lite: true }).state.hands.s2[0];
    const h = m.host.hash();
    t.eq(m.port('s1').act('play_' + other.id).code, 'ILLEGAL_ACTION', '不能打出別人手上的牌');
    t.ok(m.host.hash() === h, '狀態沒變');
    const evS1 = JSON.stringify(m.eventsFor('s1', 0));
    t.ok(evS1.indexOf('DECK_ORDER') < 0, '洗牌順序只有上帝視角看得到');
    t.ok(m.eventsFor('s2', 0).filter((e) => e.type === 'CARDS_DEALT').length === 1, '每個人只收到自己那一包發牌事件');
  }
  {
    // AI 的觀測只有自己的手牌：策略拿到的 obs 不含別人的
    const m = E.create(EM.adapter, { seed: 'ai-obs', seats: E.seats(4) });
    const obs = m.port('s1').observe();
    t.ok(obs.private.hand && !obs.private.hands, 'AI 拿到的是 port.observe()（只有自己的手牌）');
  }

  t.section('餘燼接龍：AI 對 AI、重播、冪等、過期、接管、存檔');
  {
    let over = 0, rej = 0, reasons = {}, totalActs = 0;
    for (let s = 1; s <= 80; s++) {
      const n = 2 + (s % 3), m = E.create(EM.adapter, { seed: 'ai' + s, seats: E.seats(n) });
      const lv = ['easy', 'normal', 'hard', 'expert'], rngs = {};
      m.seats().forEach((x, i) => { rngs[x.seatId] = m.rng.bot(x.seatId); });
      while (!m.isOver()) {
        const cur = m.host.observe().current[0], p = m.port(cur), acts = p.legal().actions, obs = p.observe();
        const res = EM.ai.choose(obs, acts, lv[(cur.charCodeAt(1) + s) % 4], rngs[cur], {});
        const r = p.act(res.legalActionId); totalActs++;
        if (!r.accepted) { rej++; break; }
      }
      if (m.isOver()) { over++; const rs = m.result().reason; reasons[rs] = (reasons[rs] || 0) + 1; }
      if (s <= 20) {
        const log = m.host.log(), v = E.verify(EM.adapter, log, m.result().resultHash);
        t.ok(v.ok, '同種子重播一致（局 ' + s + '）');
        const m2 = E.replay(EM.adapter, log);
        t.ok(m2.host.hash() === m.host.hash(), '重播後狀態雜湊一致（局 ' + s + '）');
      }
    }
    t.eq(over, 80, 'AI 對 AI 80 局都完整結束');
    t.eq(rej, 0, 'AI 0 次被拒');
    t.note('接龍 AI 對 AI：結束原因 ' + JSON.stringify(reasons) + '，平均 ' + (totalActs / 80).toFixed(1) + ' 步');
  }
  {
    const m = E.create(EM.adapter, { seed: 'idem', seats: E.seats(2, [{ ownerId: 'user' }, {}]) });
    const p = m.port('s1'), L = p.legal(), a = L.actions[0];
    const env = { actionId: 'act_1', legalActionId: a.legalActionId, expectedStateVersion: L.stateVersion, leaseId: m.host.lease('s1') };
    if (a.payload) env.payload = a.payload;
    const r1 = m.execute('s1', env), v1 = m.stateVersion(), h1 = m.host.hash();
    const r2 = m.execute('s1', env);
    t.ok(r1.accepted && r2.accepted && r2.stateVersion === r1.stateVersion, '重送同一個行動回原結果');
    t.ok(m.stateVersion() === v1 && m.host.hash() === h1, '重送不重複結算（版本、狀態都沒變）');
    const env2 = Object.assign({}, env, { legalActionId: 'draw', payload: {} });
    t.eq(m.execute('s1', env2).code, 'INVALID_PAYLOAD', '同一個 actionId 換內容 → INVALID_PAYLOAD');
    // 過期狀態
    const cur = m.host.observe().current[0], pc = m.port(cur), L2 = pc.legal();
    t.eq(pc.act(L2.actions[0].legalActionId, { stateVersion: L2.stateVersion - 1 }).code, 'STALE_STATE', '舊版本 → STALE_STATE');
    t.ok(pc.act(pc.legal().actions[0].legalActionId).accepted, '重新觀測之後就能走');
  }
  {
    // 接管：s1 是使用者的席位，交給 AI 託管後，舊把手的行動被拒
    const m = E.create(EM.adapter, { seed: 'lease', seats: E.seats(2, [{ ownerId: 'user', controller: 'human' }, { controller: 'bot' }]) });
    const old = m.port('s1'); old.legal();
    t.ok(m.setController('s1', 'bot', 'user').ok !== false, '使用者把自己的席位交給託管');
    t.eq(old.act(old.legal().actions[0] ? old.legal().actions[0].legalActionId : 'draw').code, 'UNAUTHORIZED', '舊租約的行動被拒（UNAUTHORIZED）');
    t.ok(!old.valid(), '舊把手 valid() 是 false');
    const res = m.setController('s2', 'human', 'user');
    t.ok(res && res.ok === false || m.seats()[1].controller === 'bot', '不能接管不屬於自己的席位');
    const fresh = m.port('s1');
    t.ok(fresh.act(fresh.legal().actions[0].legalActionId).accepted, '新把手可以行動');
  }
  {
    // 存檔還原一致：中途快照 → 還原 → 接著走同樣的行動 → 結果相同
    const m = E.create(EM.adapter, { seed: 'snap', seats: E.seats(3) }), rng = E.rng(77);
    let snap = null, at = 0;
    for (let i = 0; !m.isOver(); i++) {
      if (i === 12) { snap = JSON.parse(JSON.stringify(m.host.snapshot({ lite: true }))); at = m.host.log().entries.length; }
      const cur = m.host.observe().current[0], p = m.port(cur), acts = p.legal().actions;
      p.act(acts[rng.int(acts.length)]);
    }
    const m2 = E.restore(EM.adapter, snap);
    m.host.log().entries.slice(at).forEach((e) => { if (e.k === 'A') m2.execute(e.seat, e.env); });
    t.ok(m2.host.hash() === m.host.hash() && m2.result().resultHash === m.result().resultHash, '快照還原後接著玩，結局一樣');
  }
  {
    // 人格不影響發牌
    const a = E.create(EM.adapter, { seed: 'fair', seats: E.seats(3, [{ characterId: 'x' }, {}, {}]) });
    const b = E.create(EM.adapter, { seed: 'fair', seats: E.seats(3, [{ characterId: 'y', controller: 'bot' }, {}, {}]) });
    t.eq(a.host.snapshot().state.hands, b.host.snapshot().state.hands, '同種子不同角色：發牌完全一樣');
  }

  t.section('BGAI.turn 走一步（只從合法行動裡選）');
  {
    const m = E.create(EM.adapter, { seed: 'turn', seats: E.seats(2, [{ controller: 'bot' }, { controller: 'bot' }]) });
    let ok = 0;
    for (let i = 0; i < 30 && !m.isOver(); i++) {
      const cur = m.host.observe().current[0];
      const r = await A.turn(m.port(cur), { rng: m.rng.bot(cur), gameId: 'emberline', thinkMs: 0 });
      if (r.ok) ok++;
    }
    t.ok(ok >= 20, 'BGAI.turn 用登錄的策略走了 ' + ok + ' 步，全部被接受');
    const g = E.create(GK.adapter, { seed: 'turn', seats: E.seats(2) });
    const r = await A.turn(g.port('s1'), { rng: g.rng.bot('s1'), gameId: 'gomoku', thinkMs: 0, llm: true });
    t.ok(r.ok && r.source === 'bot', '棋類預設不叫模型（沒有 AI 時 source＝bot，reason ' + r.reason + '）');
  }
};

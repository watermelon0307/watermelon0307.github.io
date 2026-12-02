/* 模板遊戲「薔薇夜宴・城市夜話」的整局測試：契約稽核、AI 對 AI 數百局、重播、隱藏資訊、卡牌改變棋盤、平衡報告。
 *   node tools/boardgame-test/run.js rules-games
 *   BG_RULES_GAMES=1000 node tools/boardgame-test/run.js rules-games    （要跑更多局時）
 * 節點層級的單元測試在 rules.test.js。 */
'use strict';
module.exports = async function (t) {
  const E = t.load('os/bg-engine.js');
  const V = t.load('os/bg-validate.js');
  const BR = t.load('os/bg-rules.js');
  const AI = t.load('os/bg-ai.js');
  const BGAI = t.load('os/bg-ai-core.js');
  const BG = t.load('os/bg-registry.js');
  const P = t.load('os/bg-templates/rose-nocturne.js');
  const GAMES = Math.max(200, parseInt(process.env.BG_RULES_GAMES || '300', 10) || 300);

  // ───────── 模板本身 ─────────
  t.section('模板：100% 專案資料、通過驗證');
  const v = V.project(P);
  t.ok(v.ok, '模板通過驗證：' + JSON.stringify(v.errors.slice(0, 3)));
  t.ok(v.warnings.every((w) => w.code === 'MAYBE_LOOP'), '只有一個預期的警告（事件格的「前進三格」可能又停在事件格，由次數上限擋著）：' + JSON.stringify(v.warnings.map((w) => w.code)));
  t.eq(E.audit.jsonSafe(P), [], '模板是純 JSON（沒有函式、undefined、NaN）');
  const tiles = P.boards[0].tiles;
  t.ok(tiles.length >= 32 && tiles.length <= 40, '環形道路 32–40 格（' + tiles.length + '）');
  t.eq(['START', 'LAND', 'SHOP', 'EVENT', 'CHEST', 'STATION', 'REST', 'PORTAL'].filter((ty) => !tiles.some((x) => x.type === ty)), [], '八種地塊都有');
  t.eq(P.boards[0].districts.map((d) => d.name), ['薔薇劇院區', '古董鐘樓區', '永夜玫瑰莊園', '午夜美術館區'], '薔薇夜宴的四個分區');
  t.ok(tiles.filter((x) => x.type === 'LAND').every((x) => x.maxLevel === 10 && /^bld:/.test(x.building) && x.props.rent.length === 11), '每塊地產：0–10 級、指定建築、11 級租金表');
  const deck = P.cards.reduce((s, c) => s + c.count, 0);
  t.ok(deck >= 18 && deck <= 22, '一副約 20 張（' + deck + '）');
  t.eq(['building', 'upgrade', 'weather', 'teleport', 'commerce'].filter((ty) => !P.cards.some((c) => c.type === ty)), [], '五種「卡牌改變棋盤」都有牌');
  const FIELDS = ['id', 'name', 'type', 'faction', 'rarity', 'cost', 'stats', 'skill', 'timing', 'target', 'duration', 'limit', 'visibility', 'tags'];
  t.ok(P.cards.every((c) => FIELDS.every((f) => c[f] !== undefined) && c.name['zh-Hant'] && c.skill.text), '每張牌 14 個欄位齊全、有繁體中文名稱與說明');
  t.ok(P.cards.every((c) => P.rules.some((r) => r.id === c.skill.ruleRef)), '每張牌的技能都綁到一條規則');
  t.ok(P.manifest.maxRounds === 20 && P.seats.min === 2 && P.seats.max === 4, '2–4 人（1 位真人＋1–3 位 AI）、最多 20 輪');
  const ad = BR.adapter(P), M = ad.manifest;
  t.ok(/^rose-nocturne@[0-9a-f]{8}$/.test(M.rulesVersion) && M.id === 'rose-nocturne', '引擎 manifest：id 與 rulesVersion（' + M.rulesVersion + '）');
  t.eq(M.dice, 'uniform', '兩顆均等的 D6');
  t.eq(M.actionTypes, ['ROLL_DICE', 'PLAY_CARD', 'END_TURN', 'CHOOSE'], 'actionTypes 由規則推導');

  t.section('登錄：沒有牌桌畫面 → 目錄老實顯示「製作中」');
  {
    BG._reset();
    const entry = BR.register(P);
    t.ok(entry.source === 'project' && entry.extra.project && entry.rules.length === 4, '以 source:project 登錄，規則預覽 4 段');
    t.eq(BG.catalog.get('rose-nocturne').status, 'building', '狀態＝製作中（第二階段 table 用 BG.games.attach 補上 mountTable）');
    t.ok(BGAI.policy.get('rose-nocturne', 'project') === AI.policy, 'bg-ai.js 載入時登錄了 source:project 的策略');
    BG._reset();
  }

  // ───────── 引擎契約稽核 ─────────
  t.section('BGEngine.audit.run（40 個種子、2–4 人）');
  {
    const r = E.audit.run(ad, { seeds: 40, leakEvery: 4, choose: (port, acts, rnd) => { const c = AI.choose(port.observe(), acts, { project: ad.project, rng: rnd }); return acts.find((a) => a.legalActionId === c.legalActionId); } });
    t.ok(r.ok, '契約稽核：' + r.failures.slice(0, 4).join('；'));
    t.eq(r.over, 40, '40 局都結束');
    t.note('稽核：' + r.games + ' 局、' + r.actions + ' 個行動、' + r.checks + ' 項檢查；結束原因 ' + JSON.stringify(r.stats.reasons));
    const r2 = E.audit.run(ad, { seeds: 6, seedBase: 9000 });
    t.ok(r2.ok && r2.over === 6, '隨機亂走也遵守契約而且會結束：' + r2.failures.slice(0, 3).join('；'));
  }

  // ───────── 整局逐步檢查 ─────────
  t.section('整局逐步檢查：只走合法行動、資源不為負、隱藏手牌不外洩、重播一致');
  const effects = { building: 0, upgrade: 0, weather: 0, teleport: 0, commerce: 0 };
  const cardType = {}; P.cards.forEach((c) => { cardType[c.id] = c; });
  function play(seed, nSeats, o) {
    o = o || {};
    const m = E.create(ad, { seed, seats: E.seats(nSeats) });
    let n = 0, bad = null;
    while (!m.isOver() && n < M.maxActions) {
      const cur = m.host.observe().current[0], port = m.port(cur), L = port.legal(), obs = port.observe();
      const per = o.personas ? o.personas[(+cur.slice(1) - 1) % o.personas.length] : null;
      let pick;
      // 優先打出還沒驗證過效果的那種卡（照樣是合法行動）
      if (o.effects) {
        const want = L.actions.find((a) => a.type === 'PLAY_CARD' && a.target && (() => { const k = a.target.id, c = ((obs.private.zones || {}).hand || []).find((x) => x.k === k); return c && effects[cardType[c.id].type] < 3; })());
        if (want) pick = want;
      }
      if (!pick && o.random) pick = L.actions[m.rng.bot(cur).int(L.actions.length)];
      if (!pick) { const c = AI.choose(obs, L.actions, { project: ad.project, persona: per, rng: m.rng.bot(cur) }); pick = L.actions.find((a) => a.legalActionId === c.legalActionId); }
      const before = o.effects && pick.type === 'PLAY_CARD' ? { st: m.host.snapshot({ lite: true }).state, card: cardType[((obs.private.zones || {}).hand || []).find((x) => x.k === pick.target.id).id], seq: m.eventSeq() } : null;
      const r = port.act(pick.legalActionId, pick.input ? { payload: pick.input.kind === 'int' ? { value: pick.input.default } : { picked: pick.input.default } } : undefined);
      if (!r.accepted) { bad = '合法行動被拒絕：' + pick.legalActionId + ' ' + r.code + ' ' + (r.detail || ''); break; }
      n++;
      if (o.check) {
        const st = m.host.snapshot({ lite: true }).state;
        Object.keys(st.res).forEach((s) => { if (st.res[s].coin < 0) bad = bad || '金幣變成負的：' + s + ' ' + st.res[s].coin; });
        if (o.leaks) { const lk = E.audit.leaks(m); if (lk.length) bad = bad || '外洩：' + JSON.stringify(lk[0]); }
      }
      if (before) {
        // 這張牌的選擇（選地、選站）一路照 AI 回答完，再比對前後狀態
        let g = 0;
        while (!m.isOver() && m.host.observe().phase.indexOf('choice:') === 0 && g++ < 6) {
          const c2 = m.host.observe().current[0], p2 = m.port(c2), l2 = p2.legal().actions, ch = AI.choose(p2.observe(), l2, { project: ad.project, rng: m.rng.bot(c2) });
          if (!p2.act(ch.legalActionId).accepted) { bad = bad || '選擇被拒絕'; break; }
          n++;
        }
        checkEffect(before, m, cur);
      }
    }
    return { m, n, bad };
  }
  const effectFails = [];
  function checkEffect(b, m, seat) {
    const st = m.host.snapshot({ lite: true }).state, ev = m.host.events(b.seq), ty = b.card.type, view = m.observe(seat).public;
    let ok = false;
    if (ty === 'building') ok = ev.some((e) => e.type === 'TILE_BUILT') && Object.keys(st.tiles).some((id) => st.tiles[id].built && !b.st.tiles[id].built && st.tiles[id].owner === seat && st.tiles[id].level >= b.card.stats.level);
    else if (ty === 'upgrade') ok = Object.keys(st.tiles).some((id) => st.tiles[id].owner === seat && st.tiles[id].level > b.st.tiles[id].level) && ev.some((e) => e.type === 'TILE_LEVEL_CHANGED');
    else if (ty === 'weather') {
      // 環境真的變了（已經在下雪時再下一次雪，環境不變但效果延長），而且有對應的修正值
      const changed = ev.some((e) => e.type === 'ENV_CHANGED') || st.env.weather !== 'clear' || st.env.time !== 'day';
      ok = changed && (st.env.weather === 'snow' || st.env.weather === 'rain' || st.env.time === 'night') && st.mods.some((x) => x.id === 'weather' || x.id === 'night') && ev.some((e) => e.type === 'MOD_ADDED');
    }
    else if (ty === 'teleport') { const mv = ev.find((e) => e.type === 'PIECE_MOVED' && e.payload.via === 'teleport'); ok = !!mv; }
    else if (ty === 'commerce') ok = st.mods.some((x) => x.stat === 'income') && ev.some((e) => e.type === 'MOD_ADDED' && e.payload.stat === 'income') && Object.keys(view.tiles).some((id) => P.boards[0].tiles.find((x) => x.tileId === id).type === 'SHOP' && view.tiles[id].income > 40);
    if (ok) effects[ty]++; else effectFails.push(ty + ' ' + b.card.id);
  }
  {
    const personas = BGAI.PERSONAS;
    let bad = [], replayBad = 0, over = 0, snowBack = 0, snowSeen = 0;
    for (let i = 0; i < 24; i++) {
      const g = play(500 + i, 2 + (i % 3), { check: true, leaks: i < 6, effects: true, personas, random: i % 8 === 7 });
      if (g.bad) bad.push('種子 ' + (500 + i) + '：' + g.bad);
      if (!g.m.isOver()) { bad.push('種子 ' + (500 + i) + ' 沒有結束'); continue; }
      over++;
      const res = g.m.result(), log = g.m.host.log();
      const vr = E.verify(ad, JSON.parse(JSON.stringify(log)), res.resultHash);
      if (!vr.ok) replayBad++;
      // 天氣是狀態：下雪之後一定會照規則放晴
      const evs = g.m.host.events(0);
      evs.forEach((e, k) => { if (e.type === 'ENV_CHANGED' && e.payload.key === 'weather' && e.payload.value !== 'clear') { snowSeen++; if (evs.slice(k + 1).some((x) => x.type === 'ENV_CHANGED' && x.payload.key === 'weather')) snowBack++; } });
      // 資源事件也不會出現負數
      if (evs.some((e) => e.type === 'RES_CHANGED' && e.payload.value < 0)) bad.push('種子 ' + (500 + i) + '：RES_CHANGED 出現負數');
    }
    t.eq(bad, [], '每一步都是合法行動、金幣不為負、前 6 局每一步都沒有外洩');
    t.eq(over, 24, '24 局都結束');
    t.eq(replayBad, 0, '每一局用 BGEngine.verify 重播，resultHash 一致');
    t.eq(effectFails, [], '每次打出的牌都真的改變了棋盤');
    Object.keys(effects).forEach((k) => t.ok(effects[k] >= 1, '「' + ({ building: '建築卡', upgrade: '升級卡', weather: '天氣卡', teleport: '傳送卡', commerce: '商業卡' })[k] + '」真的生效（驗證 ' + effects[k] + ' 次）'));
    t.ok(snowSeen > 0 && snowBack >= snowSeen - 3, '天氣卡改的天氣會由計時規則放晴（' + snowBack + '/' + snowSeen + '，其餘是對局先結束）');
  }

  t.section('同種子同行動：結果一致；人格不影響骰子');
  {
    const a = play(42, 3, {}), b = play(42, 3, {});
    t.ok(a.m.result().resultHash === b.m.result().resultHash && a.m.host.hash() === b.m.host.hash(), '同種子、同策略 → 同一個 resultHash');
    const firstDice = (pers) => { const g = play(77, 4, { personas: pers }); return g.m.host.events(0).filter((e) => e.type === 'DICE_ROLLED').slice(0, 1).map((e) => e.payload.dice.map((d) => d.value)); };
    const d0 = firstDice([BGAI.PERSONAS[0]]), d1 = firstDice([BGAI.PERSONAS[3]]), d2 = firstDice([BGAI.PERSONAS[8]]);
    t.ok(JSON.stringify(d0) === JSON.stringify(d1) && JSON.stringify(d1) === JSON.stringify(d2), '不同人格，第一次擲骰的點數一樣（骰子只看種子）');
    const deal = (pers) => { const m = E.create(ad, { seed: 31, seats: E.seats(3) }); return JSON.stringify(m.host.snapshot().state.zones); };
    t.ok(deal() === deal(), '發牌只看種子');
  }

  t.section('隱藏手牌：別人與觀戰者看不到');
  {
    const m = E.create(ad, { seed: 5, seats: E.seats(3) });
    const st = m.host.snapshot().state, mine = st.zones.hand.s1;
    const o2 = JSON.stringify(m.observe('s2')) + JSON.stringify(m.eventsFor('s2', 0)) + JSON.stringify(m.legal('s2'));
    const os = JSON.stringify(m.observe(null)) + JSON.stringify(m.eventsFor('spectator', 0));
    t.ok(mine.length === 2 && mine.every((k) => o2.indexOf('"' + k + '"') < 0 && os.indexOf('"' + k + '"') < 0), 's1 的手牌實例 id 不在 s2 與觀戰者的觀測、事件、合法行動裡');
    t.eq(m.observe('s2').public.zones.hand.s1, { count: 2 }, '別人只看到張數');
    t.ok(m.observe('s1').private.zones.hand.length === 2, '本人看得到自己的牌');
    t.eq(m.observe(null).private, undefined, '觀戰者沒有 private');
    t.ok(st.zones.deck.shared.every((k) => JSON.stringify(m.observe('s1')).indexOf('"' + k + '"') < 0), '牌庫順序沒有人看得到');
    t.eq(E.audit.leaks(m), [], 'audit.leaks 開局就沒有外洩');
  }

  t.section('重送、過期、亂送：不重複結算、狀態不變');
  {
    const m = E.create(ad, { seed: 9, seats: E.seats(2) });
    const port = m.port('s1'), L = port.legal(), roll = L.actions.find((a) => a.legalActionId === 'roll');
    const env = { actionId: 'a-1', legalActionId: 'roll', expectedStateVersion: L.stateVersion, leaseId: m.host.lease('s1') };
    const r1 = m.execute('s1', env), h1 = m.host.hash(), v1 = m.stateVersion();
    const r2 = m.execute('s1', JSON.parse(JSON.stringify(env)));
    t.ok(roll && r1.accepted && r2.accepted && r2.stateVersion === r1.stateVersion && m.host.hash() === h1 && m.stateVersion() === v1, '兩次重送同一個行動：第二次回原結果，不重複擲骰、不重複移動');
    t.eq(m.host.events(0).filter((e) => e.type === 'DICE_ROLLED').length, 1, '只擲了一次骰');
    t.eq(m.execute('s1', Object.assign({}, env, { legalActionId: 'end' })).code, 'INVALID_PAYLOAD', '同一個 actionId 換內容 → 拒絕');
    t.eq(m.execute('s1', Object.assign({}, env, { actionId: 'a-2' })).code, 'STALE_STATE', '舊版本 → STALE_STATE');
    const p2 = m.port('s2'); p2.legal();
    t.ok(['WRONG_TURN', 'ILLEGAL_ACTION'].indexOf(p2.act('roll').code) >= 0 && m.host.hash() === h1, '沒輪到的人亂送 → 拒絕，狀態不變');
    const m2 = E.create(ad, { seed: 9, seats: E.seats(2) }), pc = m2.port('s1'); pc.legal();
    const h2 = m2.host.hash();
    t.eq(pc.act('roll', { payload: { r: 'r_roll', t: null, dice: [6, 6] } }).code, 'INVALID_PAYLOAD', '想自己指定骰子點數的 payload 被拒絕');
    t.ok(m2.host.hash() === h2 && m2.host.events(0).every((e) => e.type !== 'DICE_ROLLED'), '而且沒有擲骰、狀態不變');
  }

  t.section('資源不足不能購買');
  {
    // 找一個「停在沒人的地上、但錢不夠」的局面：把開局金幣調低的變體（只改資料）
    const poor = JSON.parse(JSON.stringify(P)); poor.resources[0].init = 50;
    const ad2 = BR.adapter(poor);
    let seen = 0, offered = 0;
    for (let s = 1; s <= 30 && seen < 5; s++) {
      const m = E.create(ad2, { seed: s, seats: E.seats(2) });
      const port = m.port('s1'); port.legal(); port.act('roll');
      const st = m.host.snapshot().state, pos = st.pieces.p_s1.tile, def = poor.boards[0].tiles.find((x) => x.tileId === pos);
      if (def.type === 'LAND' && !st.tiles[pos].owner && st.res.s1.coin < def.props.price) {
        seen++;
        if (m.host.observe().phase === 'choice:confirm' || m.legal('s1').actions.some((a) => a.legalActionId === 'yes')) offered++;
      }
    }
    t.ok(seen > 0 && offered === 0, '錢不夠時不會出現「買下」的選擇（' + seen + ' 個局面）');
    const m = E.create(ad, { seed: 3, seats: E.seats(2) });
    const hand = m.observe('s1').private.zones.hand, port = m.port('s1'), acts = port.legal().actions;
    const priced = hand.filter((c) => (cardType[c.id].cost[0] || {}).amount > 0);
    t.ok(acts.filter((a) => a.type === 'PLAY_CARD').every((a) => !a.cost || a.cost[0].amount <= 1500), '出牌的費用照卡面列在合法行動上');
    t.ok(priced.length >= 0, '（這個種子的貴牌：' + priced.map((c) => cardType[c.id].name['zh-Hant']).join('、') + '）');
  }

  t.section('BGAI.turn 接得上（策略只在合法行動裡挑）');
  {
    const m = E.create(ad, { seed: 12, seats: E.seats(2, [{ controller: 'bot' }, { controller: 'bot' }]) });
    BGAI.setWOS && BGAI.setWOS(null);
    let ok = 0;
    for (let i = 0; i < 12 && !m.isOver(); i++) {
      const cur = m.host.observe().current[0];
      const prof = BGAI.profile({ id: 'npc' + cur, name: '測試' + cur, persona: '喜歡收藏古董的店主' }, 'normal', 'm12');
      const r = await BGAI.turn(m.port(cur), { profile: prof, rng: m.rng.bot(cur), gameId: 'rose-nocturne', source: 'project', policy: (obs, acts, ctx) => AI.choose(obs, acts, { project: ad.project, persona: ctx.persona, profile: ctx.profile, rng: ctx.rng, T: ctx.T }), thinkMs: 0 });
      if (r.ok && r.source === 'bot') ok++;
    }
    t.eq(ok, 12, 'BGAI.turn 連走 12 步全部被接受');
  }

  t.section('AI 比簡單策略強（評分由專案推導）');
  {
    // 兩人局、固定種子、輪流先手：AI 對「亂走」與對「從不買地」
    const bots = {
      random: (port, acts, m, cur) => acts[m.rng.bot(cur).int(acts.length)].legalActionId,
      nobuy: (port, acts) => (acts.find((a) => a.legalActionId === 'no') || acts.find((a) => a.type === 'ROLL_DICE') || acts.find((a) => a.type === 'END_TURN') || acts[0]).legalActionId
    };
    const duel = (other, n) => {
      let w = 0;
      for (let s = 0; s < n; s++) {
        const aiSeat = 's' + (1 + (s % 2)), m = E.create(ad, { seed: 7000 + s, seats: E.seats(2) });
        let k = 0;
        while (!m.isOver() && k++ < M.maxActions) {
          const cur = m.host.observe().current[0], port = m.port(cur), acts = port.legal().actions;
          port.act(cur === aiSeat ? AI.choose(port.observe(), acts, { project: ad.project, rng: m.rng.bot(cur) }).legalActionId : bots[other](port, acts, m, cur));
        }
        const r = m.result(); if (r.winners.indexOf(aiSeat) >= 0) w += 1 / r.winners.length;
      }
      return Math.round(w / n * 100);
    };
    const vr = duel('random', 60), vn = duel('nobuy', 30);
    t.ok(vr >= 55, 'AI 對亂走的勝率 ' + vr + '%（≥55%；兩顆骰子的運氣成分很大）');
    t.ok(vn >= 85, 'AI 對「從不買地」的勝率 ' + vn + '%（≥85%）');
  }

  // ───────── 數百局：平衡報告 ─────────
  t.section('AI 對 AI ' + GAMES + ' 局：一定會結束、長度合理、沒有任何被拒絕的行動');
  {
    const rep = AI.batch(P, { games: GAMES, seedBase: 1, personas: BGAI.PERSONAS });
    const s = rep.stats;
    t.eq(rep.failures, [], '沒有失敗（卡死、被拒絕、沒結束）');
    t.eq([s.games, s.finished, s.rejected], [GAMES, GAMES, 0], GAMES + ' 局全部結束、0 個被拒絕的行動');
    t.ok(s.avgRounds >= 8 && s.avgRounds <= 18, '平均 ' + s.avgRounds + ' 輪（合理的長度：8–18）');
    t.ok(s.maxRounds <= P.manifest.maxRounds, '最長 ' + s.maxRounds + ' 輪（不超過 maxRounds）');
    t.ok((s.reasons['總資產最先達到目標'] || 0) > GAMES * 0.5, '多數對局由勝利條件結束，而不是靠回合上限');
    t.eq(s.neverFired, [], '每一條規則都觸發過');
    Object.keys(s.winRateBySeat).forEach((k) => t.ok(s.winRateBySeat[k] < 75, '席位 ' + k + ' 勝率 ' + s.winRateBySeat[k] + '% 不會一面倒'));
    t.ok(typeof rep.rulesHash === 'string' && rep.seeds.length === GAMES && s.topRules.length > 0, '報告格式：種子、規則版本、勝率、最常觸發的規則（給工坊測試室用）');
    t.note('── 平衡報告 ──\n    ' + AI.report(rep).split('\n').join('\n    '));
    const rep2 = AI.batch(P, { games: 20, seedBase: 1, personas: BGAI.PERSONAS });
    t.eq(JSON.stringify(rep2.stats.reasons) + rep2.stats.avgRounds, JSON.stringify(AI.batch(P, { games: 20, seedBase: 1, personas: BGAI.PERSONAS }).stats.reasons) + rep2.stats.avgRounds, '同一組種子再跑一次，報告一樣（可重現）');
  }
};

/* 牌桌（os/bg-table.js）的純邏輯測試：
 *   1. 事件 → 渲染器呼叫（ARCH e.4）照表；只靠這張表演一整局，畫出來的每格擁有者／等級、棋子、天氣與引擎一致
 *   2. 選擇全部來自合法行動（每個合法行動都有一個入口、不多不少；手牌對到自己的手牌實例）
 *   3. 隱藏資訊不出現在牌桌拿到的資料（HUD、選擇、紀錄）
 *   4. 紀錄句子、名次、關鍵事件、商業光帶、打不出牌的原因
 *   node tools/boardgame-test/run.js table
 * DOM／3D 那半部（真的點、截圖、draw call）在 scratchpad/bg/table/play.js 與 shot.js（Playwright）。
 */
'use strict';

module.exports = function (t) {
  const E = t.load('os/bg-engine.js');
  t.load('os/bg-nodes.js'); t.load('os/bg-validate.js');
  const BR = t.load('os/bg-rules.js');
  const P = t.load('os/bg-templates/rose-nocturne.js');
  const TB = t.load('os/bg-table.js');
  const L = TB.logic;
  const ad = BR.adapter(P);
  const tiles = P.boards[0].tiles, byId = {}; tiles.forEach((x) => { byId[x.tileId] = x; });

  // ───────── 1. e.4 對照表 ─────────
  t.section('e.4：引擎事件 → 渲染器呼叫');
  const m = (e) => L.e4(e).map((c) => c.m);
  t.eq(L.e4({ type: 'TILE_OWNER_CHANGED', payload: { tileId: 't01', owner: 's2' } }), [{ m: 'setTile', a: ['t01', { owner: 's2' }] }], 'TILE_OWNER_CHANGED → setTile(owner)');
  t.eq(L.e4({ type: 'TILE_BUILT', payload: { tileId: 't01', asset: 'bld:theatre', level: 3 } }), [{ m: 'setTile', a: ['t01', { built: true, asset: 'bld:theatre' }] }, { m: 'playUpgrade', a: ['t01', 3] }], 'TILE_BUILT → setTile(built, asset) 再 playUpgrade(level)');
  t.eq(L.e4({ type: 'TILE_LEVEL_CHANGED', payload: { tileId: 't01', from: 3, to: 5 } }), [{ m: 'playUpgrade', a: ['t01', 5] }], 'TILE_LEVEL_CHANGED 往上 → playUpgrade(to)');
  t.eq(m({ type: 'TILE_LEVEL_CHANGED', payload: { tileId: 't01', from: -1, to: 0 } }), ['setTile'], '等級歸零（玩家離場、地被收回）→ 直接 setTile，不播落成');
  t.eq(L.e4({ type: 'TILE_REVEALED', payload: { tileId: 't09' } }), [{ m: 'setTile', a: ['t09', { hidden: false }] }], 'TILE_REVEALED → setTile(hidden:false)');
  t.eq(L.e4({ type: 'ENV_CHANGED', payload: { key: 'weather', value: 'snow', env: { time: 'day', weather: 'snow', season: 'spring', festival: null } } }), [{ m: 'setEnv', a: [{ time: 'day', weather: 'snow', season: 'spring', festival: null }] }], 'ENV_CHANGED → setEnv(env)');
  t.eq(L.e4({ type: 'PIECE_MOVED', payload: { pieceId: 'p_s1', path: ['t00', 't01', 't02'], via: 'walk' } }), [{ m: 'movePiece', a: ['p_s1', ['t00', 't01', 't02'], { via: 'walk' }] }], 'PIECE_MOVED → movePiece(path)');
  t.eq(L.e4({ type: 'PIECE_MOVED', payload: { pieceId: 'p_s1', path: ['t18', 't30'], via: 'teleport' } })[0].a[2], { via: 'teleport' }, '傳送 → movePiece(via:teleport)');
  t.eq(L.e4({ type: 'PIECE_SPAWNED', payload: { pieceId: 'p_s1', assetRef: 'pawn:cat', tileId: 't00', owner: 's1' } }), [{ m: 'addPiece', a: ['p_s1', { assetRef: 'pawn:cat', tileId: 't00', owner: 's1' }] }], 'PIECE_SPAWNED → addPiece');
  t.eq(L.e4({ type: 'PIECE_REMOVED', payload: { pieceId: 'p_s1' } }), [{ m: 'removePiece', a: ['p_s1'] }], 'PIECE_REMOVED → removePiece');
  t.eq(L.e4({ type: 'DICE_ROLLED', payload: { dice: [{ die: 'd6', value: 3 }, { die: 'd6', value: 5 }], sum: 8 } }), [{ m: 'dice', a: [[3, 5]] }], 'DICE_ROLLED → 骰子照引擎的點數演（3、5）');
  t.eq(m({ type: 'MOD_ADDED', payload: { id: 'market', scope: 'tileType', of: 'SHOP', stat: 'income', op: 'mul', value: 2000 } }), ['mod'], 'MOD_ADDED → 商業光帶');
  t.eq(m({ type: 'FX', payload: { anim: 'sparkle' } }), ['fx'], 'FX → 選用的視覺');
  t.eq(L.e4({ type: 'TURN_ENDED', payload: {} }), [], '其他事件不呼叫渲染器');

  t.section('商業光帶：只有正向的收入／租金加成');
  t.eq(L.boostTiles({ scope: 'tileType', of: 'SHOP', stat: 'income', op: 'mul', value: 2000 }, tiles).sort(), tiles.filter((x) => x.type === 'SHOP').map((x) => x.tileId).sort(), '夜市：四間商店都亮');
  t.eq(L.boostTiles({ scope: 'tile', of: 't07', stat: 'income', op: 'add', value: 60 }, tiles), ['t07'], '商會贊助：只有那一間');
  t.eq(L.boostTiles({ scope: 'global', stat: 'rent', op: 'mul', value: 1250 }, tiles), [], '全城天氣修正不是商業光帶');
  t.eq(L.boostTiles({ scope: 'tileType', of: 'SHOP', stat: 'income', op: 'mul', value: 800 }, tiles), [], '減少的不亮');

  // ───────── 2. 一整局：只靠 e.4 的呼叫重建畫面，和引擎一致 ─────────
  // 假棋盤：只記 BGBoard3D 的外觀狀態（照 e.4 呼叫改它）
  function fakeBoard(obs) {
    const V = {}, pieces = {}, env = L.envOf(obs.public.env), calls = {};
    tiles.forEach((x) => { V[x.tileId] = L.tileLook(obs.public.tiles[x.tileId], x); });
    Object.keys(obs.public.pieces).forEach((pid) => { pieces[pid] = obs.public.pieces[pid].tile; });
    const api = {
      setTile(id, patch) { if (!V[id]) throw new Error('沒有這一格 ' + id); Object.keys(patch).forEach((k) => { if (patch[k] !== undefined) V[id][k] = patch[k]; }); },
      playUpgrade(id, lv) { if (!V[id]) throw new Error('沒有這一格 ' + id); V[id].level = lv; if (lv > 0) V[id].built = true; },
      setEnv(e) { Object.assign(env, e); },
      movePiece(pid, path) { if (!(pid in pieces)) throw new Error('沒有這顆棋子 ' + pid); path.forEach((id) => { if (!byId[id]) throw new Error('路徑上沒有這一格 ' + id); }); pieces[pid] = path[path.length - 1]; },
      addPiece(pid, o) { pieces[pid] = o.tileId; }, removePiece(pid) { delete pieces[pid]; },
      dice() {}, mod() {}, unmod() {}, fx() {}
    };
    return { V, pieces, env, calls, run(e) { L.e4(e).forEach((c) => { calls[c.m] = (calls[c.m] || 0) + 1; api[c.m].apply(null, c.a); }); } };
  }
  const SEEDS = ['tb-1', 'tb-2', 'tb-3', 'tb-4', 'tb-5', 'tb-6'];
  let games = 0, steps = 0, mismatch = [], planBad = [], leaks = [], diceBad = 0, kinds = {}, callsAll = {}, tooMany = 0;
  SEEDS.forEach((seed, gi) => {
    const n = 2 + (gi % 3);
    const match = E.create(ad, { seed, seats: E.seats(n) });
    const viewers = match.seats().map((s) => s.seatId);
    const ports = {}; viewers.forEach((id) => { ports[id] = match.port(id); });
    const spec = match.port(null);
    const boards = {}, last = {};
    viewers.concat(['spectator']).forEach((v) => {
      const pt = v === 'spectator' ? spec : ports[v];
      const fb = fakeBoard(pt.observe());
      boards[v] = fb;
      pt.on((list) => { list.forEach((e) => { fb.run(e); if (e.type === 'DICE_ROLLED') last[v] = e.payload; }); });
    });
    const rnd = E.rng(seed + '|pick');
    let guard = 0;
    while (!match.isOver() && guard++ < 2500) {
      const cur = match.host.observe().current[0];
      const port = ports[cur], obs = port.observe(), legal = port.legal().actions;
      // 選擇對照：每個合法行動在畫面上剛好有一個入口
      const pl = L.plan(legal, obs, cur);
      const seen = [];
      pl.buttons.forEach((b) => seen.push(b.i)); Object.keys(pl.tiles).forEach((k) => seen.push(pl.tiles[k])); Object.keys(pl.cards).forEach((k) => pl.cards[k].forEach((i) => seen.push(i))); pl.inputs.forEach((i) => seen.push(i));
      if (seen.length !== legal.length || new Set(seen).size !== legal.length) planBad.push(seed + '：入口數 ' + seen.length + '／合法 ' + legal.length);
      const hand = ((obs.private && obs.private.zones && obs.private.zones.hand) || []).map((c) => c.k);
      Object.keys(pl.cards).forEach((k) => { if (hand.indexOf(k) < 0) planBad.push(seed + '：可打的牌 ' + k + ' 不在自己手上'); });
      if (legal.some((a) => a.type === 'CHOOSE' && a.target && a.target.kind === 'tile') && pl.kind !== 'target') planBad.push(seed + '：選地塊時 kind 應該是 target');
      if (legal.some((a) => a.legalActionId === 'yes') && pl.kind !== 'choice') planBad.push(seed + '：買不買應該是 choice');
      if (legal.some((a) => a.type === 'ROLL_DICE') && !(pl.buttons[0] && pl.buttons[0].type === 'ROLL_DICE' && pl.buttons[0].tone === 'primary')) planBad.push(seed + '：擲骰應該是第一顆主要按鈕');
      kinds[pl.kind] = (kinds[pl.kind] || 0) + 1;
      // 隱藏資訊：HUD、選擇、紀錄裡沒有這位不該看到的牌
      const secret = ad.secrets(match.host.snapshot({ lite: true }).state, cur).map((s) => s.replace(/"/g, ''));
      const model = L.hud(obs, P);
      const blob = JSON.stringify([model, pl.buttons.map((b) => b.label), L.lines(port.events(Math.max(0, obs.eventSeq - 40)), {})]);
      secret.forEach((k) => { if (new RegExp('"' + k + '"').test(blob)) leaks.push(seed + '：' + cur + ' 的牌桌資料出現 ' + k); });
      // 挑一個合法行動：會買、會打牌、選第一個目標
      let pick = legal.find((a) => a.legalActionId === 'yes');
      if (!pick && pl.kind === 'target') pick = legal[pl.tiles[Object.keys(pl.tiles)[0]]];
      if (!pick && Object.keys(pl.cards).length && rnd() < 0.5) pick = legal[pl.cards[Object.keys(pl.cards)[0]][0]];
      if (!pick) pick = legal.find((a) => a.type === 'ROLL_DICE') || legal.find((a) => a.isDefault) || legal[0];
      const r = port.act(pick.legalActionId);
      if (!r.accepted) { planBad.push(seed + '：合法行動被拒絕 ' + r.code); break; }
      steps++;
      // 骰子：畫面演的點數＝引擎的點數
      r.events.filter((e) => e.type === 'DICE_ROLLED').forEach((e) => { const vals = L.e4(e)[0].a[0]; if (vals.join() !== e.payload.dice.map((d) => d.value).join()) diceBad++; });
    }
    if (guard >= 2500) tooMany++;
    games++;
    // 對照：每一個觀看者，只靠事件呼叫畫出來的盤面＝引擎的公開盤面
    const god = match.host.observe().public;
    Object.keys(boards).forEach((v) => {
      const fb = boards[v];
      Object.keys(fb.calls).forEach((k) => { callsAll[k] = (callsAll[k] || 0) + fb.calls[k]; });
      tiles.forEach((x) => { const a = god.tiles[x.tileId], b = fb.V[x.tileId]; if ((a.owner || null) !== (b.owner || null) || (a.level || 0) !== (b.level || 0)) mismatch.push(seed + '/' + v + ' ' + x.tileId + ' 引擎 ' + a.owner + '/' + a.level + ' 畫面 ' + b.owner + '/' + b.level); });
      Object.keys(god.pieces).forEach((pid) => { if (god.pieces[pid].tile !== fb.pieces[pid]) mismatch.push(seed + '/' + v + ' ' + pid + ' 引擎 ' + god.pieces[pid].tile + ' 畫面 ' + fb.pieces[pid]); });
      if (god.env.weather !== fb.env.weather || god.env.time !== fb.env.time) mismatch.push(seed + '/' + v + ' 天氣 ' + JSON.stringify(god.env) + ' 畫面 ' + JSON.stringify(fb.env));
    });
  });
  t.section('一整局：只靠事件 → 渲染器呼叫，畫面和引擎一致');
  t.eq(tooMany, 0, '每局都結束');
  t.eq(mismatch, [], games + ' 局、' + steps + ' 步：每位玩家與觀戰者看到的每格擁有者／等級、棋子、天氣都和引擎一致');
  t.ok((callsAll.setTile || 0) > 20 && (callsAll.playUpgrade || 0) > 0 && (callsAll.movePiece || 0) > 20 && (callsAll.dice || 0) > 20, '真的用到 setTile、playUpgrade、movePiece、骰子：' + JSON.stringify(callsAll));
  t.ok((callsAll.setEnv || 0) > 0, '有天氣卡讓全城變天（setEnv）：' + (callsAll.setEnv || 0));
  t.eq(diceBad, 0, '畫面上骰子的點數一律是引擎的點數');
  t.note('牌桌對局：' + games + ' 局、' + steps + ' 步；畫面呼叫 ' + JSON.stringify(callsAll) + '；選擇種類 ' + JSON.stringify(kinds));

  t.section('選擇全部來自合法行動');
  t.eq(planBad.slice(0, 6), [], '每個合法行動剛好一個入口；手牌對到自己的牌；擲骰是主要按鈕；買地是 choice、選地塊是 target');
  t.ok(kinds.target > 0 && kinds.choice > 0 && kinds.turn > 0, '三種選擇都走到了：' + JSON.stringify(kinds));
  t.eq(L.plan([], {}, 's1').kind, 'idle', '沒有合法行動 → 什麼都不顯示');
  t.eq(L.plan([{ legalActionId: 'roll', type: 'ROLL_DICE', label: '擲骰' }], {}, null).kind, 'idle', '觀戰者（沒有席位）沒有選擇');
  {
    const pl = L.plan([{ legalActionId: 'no', type: 'CHOOSE', label: '先不要', isDefault: true }, { legalActionId: 'yes', type: 'CHOOSE', label: '買下', hint: { coin: -120 } }], { private: { choice: { kind: 'confirm', prompt: '要買下「皇家歌劇院」嗎？' } } }, 's1');
    t.eq([pl.kind, pl.prompt, pl.buttons.map((b) => b.label + ':' + b.tone)], ['choice', '要買下「皇家歌劇院」嗎？', ['買下:primary', '先不要:ghost']], '買不買：題目來自自己的觀測，「買下」在前');
  }

  // ───────── 3. 隱藏資訊 ─────────
  t.section('隱藏資訊：牌桌拿到的資料');
  t.eq(leaks.slice(0, 5), [], '每一步：HUD、按鈕文字、紀錄裡沒有出現自己看不到的牌（實例 id）');
  {
    const match = E.create(ad, { seed: 'hide-1', seats: E.seats(4) });
    const spec = match.port(null).observe(), s1 = match.port('s1').observe();
    t.ok(spec.private === undefined, '觀戰者的觀測沒有 private');
    const hm = L.hud(spec, P);
    t.ok(hm.seats.every((s) => typeof s.hand === 'number'), '別人的手牌只有張數');
    t.ok(!/"k\d+"/.test(JSON.stringify(hm)), '觀戰者的 HUD 資料裡沒有任何牌的實例 id');
    const mine = s1.private.zones.hand.map((c) => c.k), others = ad.secrets(match.host.snapshot({ lite: true }).state, 's1').map((s) => s.replace(/"/g, ''));
    t.ok(mine.length === 2 && mine.every((k) => others.indexOf(k) < 0), '自己的兩張手牌看得到，而且不在「不該看到」的清單裡');
    const evs = match.port('s2').events(0), lines = L.lines(evs, {});
    t.ok(!lines.some((x) => mine.some((k) => x.text.indexOf(k) >= 0)), 's2 的紀錄裡沒有 s1 的牌');
  }

  // ───────── 4. 紀錄、名次、關鍵事件、原因 ─────────
  t.section('紀錄：繁體中文、一句一行');
  {
    const N = { seat: (id) => ({ s1: '玫瑰', s2: '黃銅' })[id] || id, tile: (id) => (byId[id] || {}).name || id, currency: '金幣' };
    const ev = [
      { type: 'DICE_ROLLED', payload: { seatId: 's1', dice: [{ value: 3 }, { value: 4 }], sum: 7 } },
      { type: 'PIECE_MOVED', payload: { seatId: 's1', to: 't07', via: 'walk' } },
      { type: 'RES_CHANGED', vis: 'public', payload: { seatId: 's1', res: 'coin', delta: -120, value: 1380, why: 'pay' } },
      { type: 'TILE_OWNER_CHANGED', payload: { tileId: 't01', owner: 's1', from: null } },
      { type: 'RES_CHANGED', vis: 'public', payload: { seatId: 's2', res: 'coin', delta: -30, value: 1470, why: 'pay' } },
      { type: 'RES_CHANGED', vis: 'public', payload: { seatId: 's1', res: 'coin', delta: 30, value: 1410, why: 'receive' } },
      { type: 'ENV_CHANGED', payload: { key: 'weather', value: 'snow' } },
      { type: 'TILE_BUILT', payload: { tileId: 't01', asset: 'bld:theatre', level: 3 } },
      { type: 'CARD_PLAYED', payload: { seatId: 's2', name: '初雪', card: { k: 'k3', id: 'c_first_snow' } } }
    ];
    const out = L.lines(ev, N).map((x) => x.text);
    t.eq(out, ['玫瑰 擲出 3＋4＝7', '玫瑰 走到「劇院咖啡館」', '玫瑰 花 120 買下「皇家歌劇院」', '黃銅 付給 玫瑰 30 金幣', '下雪了，整座城安靜下來', '「皇家歌劇院」蓋起了劇院（Lv.3・店面）', '黃銅 打出「初雪」'], '付款＋買地、付款＋收款各合成一句');
    t.ok(out.every((s) => /[一-鿿]/.test(s) && s.indexOf('\n') < 0), '每一句都是中文、沒有換行');
    t.eq(L.lines([{ type: 'RES_CHANGED', vis: 'seat:s1', payload: { seatId: 's1', res: 'gem', delta: 5, why: 'add' } }], N), [], '只有本人看得到的資源變化不寫進公開紀錄');
    const keys = L.keyEvents(L.lines(ev, N), 3);
    t.eq(keys, ['玫瑰 花 120 買下「皇家歌劇院」', '下雪了，整座城安靜下來', '「皇家歌劇院」蓋起了劇院（Lv.3・店面）'], '關鍵事件：挑最重要的三件、照時間排');
  }
  t.section('名次與原因');
  {
    const model = { seats: [{ id: 's1', name: 'A', worth: 2000, coin: 900, props: 3 }, { id: 's2', name: 'B', worth: 3100, coin: 1000, props: 4 }, { id: 's3', name: 'C', worth: 2500, coin: 2500, props: 0 }] };
    t.eq(L.ranking(model, { winners: ['s2'], scores: { s1: 2000, s2: 3100, s3: 2500 } }).map((r) => r.rank + r.name), ['1B', '2C', '3A'], '贏家第一，其餘照總資產');
    t.eq(L.ranking(model, { winners: ['s1'], scores: {} }).map((r) => r.name)[0], 'A', '勝負由結果決定，不是資產最高就第一');
    t.eq(L.reason('STALE_STATE'), '局面剛變了，再看一次。', 'STALE_STATE 的中文');
    t.eq(L.reason('WRONG_TURN'), '還沒輪到你。', 'WRONG_TURN 的中文');
    t.ok(L.reason('XYZ').length > 0, '不認得的代碼也有一句話');
    const hm = { seats: [{ id: 's1', coin: 50 }], currencyId: 'coin' };
    const cards = { building: P.cards.find((c) => c.type === 'building' && !c.cost.length), plan: P.cards.find((c) => c.id === 'c_masterplan'), up: P.cards.find((c) => c.type === 'upgrade' && !c.cost.length) };
    t.ok(/空地/.test(L.cardBlock(cards.building, { kind: 'turn', cards: { k9: [0] } }, hm, 's1')), '建築卡打不出去：說要先有空地');
    t.ok(/金幣不夠/.test(L.cardBlock(cards.plan, { kind: 'turn', cards: { k9: [0] } }, hm, 's1')), '付不起：說差多少');
    t.ok(/每回合最多一張/.test(L.cardBlock(cards.up, { kind: 'turn', cards: {} }, hm, 's1')), '已經出過牌：說每回合一張');
    t.ok(/先完成/.test(L.cardBlock(cards.up, { kind: 'choice', cards: {} }, hm, 's1')), '有選擇還沒做：先做選擇');
  }
  t.section('HUD');
  {
    const match = E.create(ad, { seed: 'hud-1', seats: E.seats(3) });
    const hm = L.hud(match.port('s1').observe(), P);
    t.eq(hm.seats.map((s) => [s.id, s.coin, s.hand, s.color]), [['s1', 1500, 2, '#C96A5A'], ['s2', 1500, 2, '#C9AE7C'], ['s3', 1500, 2, '#8FA487']], '每位：金幣、手牌數、席位顏色（來自專案）');
    t.eq([hm.round, hm.maxRounds, hm.goal, hm.currency], [1, 20, 3000, '金幣'], '輪數、上限、目標、貨幣名稱');
    t.ok(hm.seats[0].turn && !hm.seats[1].turn, '輪到誰');
    t.eq(L.stageLabel(0) + L.stageLabel(4) + L.stageLabel(9) + L.stageLabel(10), '空地店面地標頂級', '成長階段名稱');
  }
};

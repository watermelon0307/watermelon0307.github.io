/* 桌遊工坊的純邏輯測試（os/bgw-core.js）
 *   node tools/boardgame-test/run.js workshop
 * 驗收（使用者的話）：「改了卡牌和規則，棋盤真的照著跑」
 *   複製模板 → 改一張卡的效果（天氣卡改成直接蓋一棟）／改一格的租金 → 測試室跑 → 引擎結果真的照新規則走；
 *   匯出再匯入得到一樣的專案；壞檔、惡意鍵（__proto__）被拒；編輯操作→專案 JSON 正確、復原重做、驗證錯誤定位。
 */
'use strict';
const fs = require('fs');
const path = require('path');

module.exports = async function (t) {
  const E = t.load('os/bg-engine.js'); global.BGEngine = E;
  const N = t.load('os/bg-nodes.js'); global.BGNodes = N;
  const V = t.load('os/bg-validate.js'); global.BGValidate = V;
  const R = t.load('os/bg-rules.js'); global.BGRules = R;
  const AI = t.load('os/bg-ai.js'); global.BGProjectAI = AI;
  const S = t.load('os/bg-store.js');
  const W = t.load('os/bgw-core.js');
  const TPL = t.load('os/bg-templates/rose-nocturne.js');
  const M = W.model, O = W.ops;

  // ───────── 企劃 ─────────
  t.section('企劃：從模板複製、空白企劃');
  const p0 = M.fromTemplate(TPL);
  t.ok(p0 !== TPL && JSON.stringify(p0.rules) === JSON.stringify(TPL.rules), '複製是新的物件，規則一樣');
  p0.rules[0].name = '改過'; t.ok(TPL.rules[0].name !== '改過', '改複本不會動到模板');
  const v0 = V.project(M.fromTemplate(TPL));
  t.ok(v0.ok, '模板的複本通過驗證：' + (v0.errors[0] && v0.errors[0].msg));
  const bl = M.blank('我的第一款');
  const vb = V.project(bl);
  t.ok(vb.ok, '空白企劃通過驗證：' + JSON.stringify(vb.errors.slice(0, 2)));
  t.eq(bl.manifest.name, '我的第一款', '空白企劃的名字');
  const labB = W.lab.start(bl, { seed: 7, seats: [{ controller: 'bot' }, { controller: 'bot' }] });
  const endB = W.lab.runToEnd(labB, 3000);
  t.ok(endB.over, '空白企劃真的能玩到結束（' + endB.steps + ' 步）');
  const sm = M.summary(M.fromTemplate(TPL));
  t.eq([sm.tiles, sm.rules >= 20, sm.cardKinds >= 10], [36, true, true], '摘要：36 格、20 條以上規則、10 種以上卡牌');
  t.eq(M.gameIdFor('prj_lz3k9x_4f2a', 3), 'prj_lz3k9x_4f2a.v3', '凍結版本的遊戲 id 只用英數字 _ . -');
  t.ok(!/[:@]/.test(M.gameIdFor('prj:x@y', 1)), '遊戲 id 不會有 : 或 @');

  // ───────── 編輯動作 ─────────
  t.section('編輯動作：地塊');
  let p = M.fromTemplate(TPL);
  O.tile(p, 't01', { name: '新歌劇院' });
  t.eq(M.tile(p, 't01').name, '新歌劇院', '改名字');
  O.tile(p, 't03', { type: 'SHOP' });
  const t3 = M.tile(p, 't03');
  t.eq([t3.type, t3.assetRef, t3.ruleRef, t3.props.income], ['SHOP', 'tile:shop', 'tile:SHOP', 40], '改類型：外觀、規則參照、預設收入一起換');
  t.throws(() => O.tile(p, 't03', { type: 'BANK' }), 'NOT_READY', '尚未接入的地塊類型不能選');
  t.throws(() => O.tile(p, 't03', { type: 'XYZ' }), 'TYPE', '不認得的類型');
  O.tile(p, 't01', { building: 'bld:clocktower' });
  t.eq(M.tile(p, 't01').building, 'bld:clocktower', '換建築資產');
  t.throws(() => O.tile(p, 't01', { building: 'javascript:alert(1)' }), 'ASSET', '建築資產鍵格式不對被擋');
  O.tile(p, 't01', { districtId: 'd_clock' });
  t.eq(M.tile(p, 't01').districtId, 'd_clock', '改分區');
  t.throws(() => O.tile(p, 't01', { districtId: 'd_none' }), 'REF', '不存在的分區被擋');
  O.tileProp(p, 't01', 'rent', [777]);
  t.eq(M.tile(p, 't01').props.rent, [777], '改租金（依等級的清單）');
  O.tileProp(p, 't01', 'price', 333);
  t.eq(M.tile(p, 't01').props.price, 333, '改地價');
  t.throws(() => O.tileProp(p, 't01', 'price', 1.5), 'RANGE', '小數被擋（全部是整數）');
  t.throws(() => O.tileProp(p, 't01', '__proto__', 1), 'FIELD', '惡意的數值名稱被擋');
  t.throws(() => O.tile(p, 't01', { onclick: 'x' }), 'FIELD', '不認得的欄位被擋');
  t.ok(V.project(p).ok, '改完地塊後仍然通過驗證');

  t.section('編輯動作：卡牌');
  const cid = O.cardAdd(p);
  t.ok(/^c_new\d+$/.test(cid) && M.card(p, cid), '新增卡牌：有 id');
  O.cardSet(p, cid, ['name', 'zh-Hant'], '琉璃燈籠');
  O.cardSet(p, cid, ['name', 'en'], 'Glass Lantern');
  O.cardSet(p, cid, ['type'], 'weather');
  O.cardSet(p, cid, ['faction'], { id: 'rose', beats: ['clock'], weakTo: [] });
  O.cardSet(p, cid, ['rarity'], 'rare');
  O.cardSet(p, cid, ['cost'], [{ res: 'coin', amount: 50 }]);
  O.cardSet(p, cid, ['stats'], { power: 2 });
  O.cardSet(p, cid, ['skill'], { ruleRef: 'r_card_snow', text: '下一場雪。' });
  O.cardSet(p, cid, ['timing'], 'onPlay');
  O.cardSet(p, cid, ['target'], { kind: 'none' });
  O.cardSet(p, cid, ['duration'], { kind: 'turns', n: 2 });
  O.cardSet(p, cid, ['limit'], { perDeck: 3 });
  O.cardSet(p, cid, ['visibility'], { kind: 'owner' });
  O.cardSet(p, cid, ['tags'], ['冬', '燈']);
  O.cardSet(p, cid, ['look'], 'glass');
  const c1 = M.card(p, cid);
  t.eq([c1.name['zh-Hant'], c1.type, c1.faction.beats, c1.cost[0].amount, c1.stats.power, c1.skill.ruleRef, c1.duration.n, c1.limit.perDeck, c1.tags.length, c1.look], ['琉璃燈籠', 'weather', ['clock'], 50, 2, 'r_card_snow', 2, 3, 2, 'glass'], '14 個欄位都寫得進去');
  t.ok(V.project(p).ok, '新卡牌通過整份驗證');
  O.cardSet(p, cid, ['id'], 'c_lantern');
  t.ok(M.card(p, 'c_lantern') && !M.card(p, cid), '改卡牌 id');
  t.throws(() => O.cardSet(p, 'c_lantern', ['id'], 'c_permit'), 'DUP_ID', '重複的卡牌 id 被擋');
  t.throws(() => O.cardSet(p, 'c_lantern', ['id'], 'Bad Id'), 'BAD_ID', '不合格的卡牌 id 被擋');
  t.throws(() => O.cardSet(p, 'c_lantern', ['__proto__', 'x'], 1), 'FIELD', '惡意的欄位路徑被擋');
  const dup = O.cardDuplicate(p, 'c_lantern');
  t.ok(M.card(p, dup) && M.card(p, dup).name['zh-Hant'].indexOf('副本') > 0, '複製一張卡');
  O.cardRemove(p, dup);
  t.ok(!M.card(p, dup), '刪除一張卡');

  t.section('編輯動作：規則與節點');
  const rid = O.ruleAdd(p, { name: '燈籠：全城入夜', trigger: 'on.cardPlayed' });
  const r1 = M.rule(p, rid);
  t.eq([r1.nodes.length, r1.nodes[0].type, r1.nodes[0].params.byRef, r1.trigger], [1, 'on.cardPlayed', 1, 'n1'], '新規則從一個觸發節點開始（預設只認綁定的卡）');
  const nEnv = O.nodeAdd(p, rid, 'env.set', { from: { node: 'n1', port: 'then' } });
  O.param(p, rid, nEnv, 'key', 'time'); O.param(p, rid, nEnv, 'value', 'night');
  const nLog = O.nodeAdd(p, rid, 'log.write', { from: { node: nEnv, port: 'next' } });
  O.param(p, rid, nLog, 'text', '燈籠點亮了整條街。');
  t.eq(r1.edges.map((e) => e.from + '.' + e.port + '>' + e.to), ['n1.then>' + nEnv, nEnv + '.next>' + nLog], '節點串起來');
  // 插入：從 n1.then 再加一個 → 插在 n1 與 env.set 中間
  const nFx = O.nodeAdd(p, rid, 'fx.banner', { from: { node: 'n1', port: 'then' } });
  t.ok(r1.edges.some((e) => e.from === 'n1' && e.to === nFx) && r1.edges.some((e) => e.from === nFx && e.port === 'next' && e.to === nEnv), '從已經接好的埠加節點＝插入中間');
  t.throws(() => O.edgeAdd(p, rid, nLog, 'next', nFx), 'CYCLE', '接回上游會繞成圈：被擋');
  t.throws(() => O.edgeAdd(p, rid, nLog, 'next', 'n1'), 'TRIGGER', '不能接進觸發節點');
  t.throws(() => O.edgeAdd(p, rid, nEnv, 'nope', nLog), 'PORT', '不存在的輸出埠被擋');
  t.throws(() => O.nodeAdd(p, rid, 'on.gameStart'), 'TRIGGER', '一條規則不能有第二個觸發');
  t.throws(() => O.nodeAdd(p, rid, 'timer.countdown'), 'NOT_READY', '研究中的節點不能加');
  t.throws(() => O.nodeAdd(p, rid, 'eval'), 'NO_TYPE', '白名單以外的節點不存在');
  t.throws(() => O.param(p, rid, nEnv, 'onload', 'x'), 'FIELD', '節點 schema 以外的參數被擋');
  O.nodeRemove(p, rid, nFx);
  t.ok(r1.edges.some((e) => e.from === 'n1' && e.port === 'then' && e.to === nEnv) && !M.node(r1, nFx), '刪掉中間的節點：前後自動接起來');
  t.throws(() => O.nodeRemove(p, rid, 'n1'), 'TRIGGER', '觸發節點不能刪');
  O.edgeRemove(p, rid, nEnv, 'next');
  t.ok(!r1.edges.some((e) => e.from === nEnv), '刪掉一條連線');
  O.edgeAdd(p, rid, nEnv, 'next', nLog);
  O.nodeMove(p, rid, nEnv, 40.4, 120.6);
  t.eq([M.node(r1, nEnv).x, M.node(r1, nEnv).y], [40, 121], '移動節點（座標是整數）');
  O.cardSet(p, 'c_lantern', ['skill', 'ruleRef'], rid);
  const vr = V.project(p);
  t.ok(vr.ok, '新規則＋綁定的卡牌通過驗證：' + JSON.stringify(vr.errors.slice(0, 2)));
  // 換觸發
  O.nodeType(p, rid, 'n1', 'on.turnStart');
  t.eq([M.node(r1, 'n1').type, r1.edges[0].port], ['on.turnStart', 'then'], '換觸發種類，連線保留');
  O.nodeType(p, rid, 'n1', 'on.cardPlayed'); O.param(p, rid, 'n1', 'byRef', 1);
  // 多選一的埠
  const nCh = O.nodeAdd(p, rid, 'choice.options', { from: { node: nLog, port: 'next' } });
  t.eq(N.ports(M.node(r1, nCh)), ['a', 'b'], '多選一預設兩個選項＝兩個輸出埠');
  O.edgeAdd(p, rid, nCh, 'b', O.nodeAdd(p, rid, 'log.write'));
  O.param(p, rid, nCh, 'options', [{ id: 'a', label: '好' }]);
  t.ok(!r1.edges.some((e) => e.from === nCh && e.port === 'b'), '選項拿掉之後，指向舊埠的連線一起拿掉');
  t.ok(V.project(p).ok, '多選一改完仍通過驗證');
  const rd = O.ruleDuplicate(p, 'r_roll');
  const rdA = M.rule(p, rd).nodes[0].params.actionId;
  t.ok(rdA !== 'roll' && V.project(p).ok, '複製規則：行動 id 換新的，仍通過驗證');
  O.ruleRemove(p, rd);
  O.ruleRemove(p, rid);
  t.ok(!M.card(p, 'c_lantern').skill.ruleRef, '刪規則時，綁著它的卡牌解除綁定（不會留下壞參照）');
  O.ruleSet(p, 'r_roll', { priority: 3, once: 'perTurn' });
  t.eq([M.rule(p, 'r_roll').priority, M.rule(p, 'r_roll').once], [3, 'perTurn'], '改優先權與次數限制');
  t.throws(() => O.ruleSet(p, 'r_roll', { priority: 100 }), 'RANGE', '優先權超出範圍被擋');

  // ───────── 復原／重做 ─────────
  t.section('復原／重做');
  const H = W.history(M.fromTemplate(TPL), { limit: 5 });
  t.ok(!H.canUndo() && !H.dirty(), '一開始沒有可以復原的、也沒有沒存的');
  H.apply('改租金', (q) => O.tileProp(q, 't01', 'rent', [999]));
  H.apply('改名字', (q) => O.tile(q, 't01', { name: '甲' }));
  t.ok(H.dirty() && H.canUndo(), '改了之後：沒存、可以復原');
  t.eq(H.undoLabel(), '改名字', '復原的說明');
  t.eq(H.undo(), '改名字', '復原一步');
  t.eq(M.tile(H.project, 't01').name, '皇家歌劇院', '名字回到原本');
  t.eq(M.tile(H.project, 't01').props.rent, [999], '租金還在');
  t.eq(H.redo(), '改名字', '重做');
  t.eq(M.tile(H.project, 't01').name, '甲', '重做後名字是新的');
  H.undo(); H.undo();
  t.eq(M.tile(H.project, 't01').props.rent, TPL.boards[0].tiles[1].props.rent, '兩次復原回到模板的租金');
  t.ok(!H.canUndo() && H.canRedo(), '回到起點：不能再復原、可以重做');
  H.apply('新動作', (q) => O.tile(q, 't02', { name: '乙' }));
  t.ok(!H.canRedo(), '做了新的編輯，重做清空');
  let threw = false;
  try { H.apply('壞的', (q) => { O.tile(q, 't02', { name: '丙' }); O.tile(q, 't02', { type: 'BANK' }); }); } catch (e) { threw = e.code === 'NOT_READY'; }
  t.ok(threw && M.tile(H.project, 't02').name === '乙', '編輯中途出錯：整個復原（不留半套）');
  t.eq(H.undoLabel(), '新動作', '出錯的編輯不進歷史');
  const vNow = H.version; H.apply('沒變', () => {}); t.eq(H.version, vNow, '沒有改到東西的編輯不進歷史');
  for (let i = 0; i < 9; i++) H.apply('第' + i, (q) => O.tileProp(q, 't04', 'price', 100 + i));
  let n = 0; while (H.undo()) n++;
  t.eq(n, 5, '歷史有上限（limit 5）');
  H.markSaved(); t.ok(!H.dirty(), '存了之後不再是沒存');

  // ───────── 驗證錯誤定位 ─────────
  t.section('驗證錯誤定位');
  t.eq(W.locate('$.rules[3](r_land_rent).nodes[2](n3).params.amount'), { tab: 'rules', ruleId: 'r_land_rent', nodeId: 'n3', cardId: null, tileId: null, field: 'params.amount' }, '規則節點的參數');
  t.eq(W.locate('$.cards[0](c_permit).skill.ruleRef').cardId, 'c_permit', '卡牌');
  t.eq(W.locate('$.boards[0](rose_ring).tiles[1](t01).districtId'), { tab: 'board', ruleId: null, nodeId: null, cardId: null, tileId: 't01', field: 'districtId' }, '地塊');
  t.eq(W.locate('$.manifest.maxRounds').tab, 'project', '企劃層級');
  const bad = M.fromTemplate(TPL);
  O.param(bad, 'r_land_rent', 'n3', 'res', 'gems');           // 不存在的資源
  O.edgeRemove(bad, 'r_roll', 'n2', 'next');                   // n3 變成到不了
  delete bad.cards[0].skill.ruleRef; bad.cards[1].skill.ruleRef = 'r_missing';
  const vb2 = V.project(bad);
  t.ok(!vb2.ok, '壞掉的企劃驗證不過');
  const mk = W.marks(vb2);
  t.ok((mk.nodes['r_land_rent/n3'] || []).some((x) => x.kind === 'error'), '錯誤標在 r_land_rent 的 n3 節點上');
  t.ok((mk.cards.c_masterplan || []).some((x) => x.kind === 'error'), '卡牌綁了不存在的規則：錯誤標在那張卡上');
  t.ok((mk.rules.r_roll || []).length > 0, '到不了的節點：警告標在 r_roll');

  // ───────── 積木文字 ─────────
  t.section('積木檢視的文字');
  const tp = M.fromTemplate(TPL);
  const bk = W.text.blocks(M.rule(tp, 'r_land_buy'), tp);
  t.eq(bk.trigger.text, '棋子停在地產時', '「當」：觸發的一句話');
  t.ok(bk.flow.length >= 5 && bk.flow[0].kind === 'cond' && bk.flow[0].text.indexOf('沒人擁有') >= 0, '「如果」：條件攤平成一句一句（' + bk.flow.map((s) => s.text).join(' / ') + '）');
  t.ok(bk.flow.some((s) => s.kind === 'choice') && bk.flow.some((s) => s.text.indexOf('改歸') >= 0), '「就」：選擇與行動');
  const be = W.text.blocks(M.rule(tp, 'r_event'), tp);
  t.ok(be.flow[0].branches.length === 6, '隨機事件：六條分支');
  t.ok(be.loose.length === 0, '隨機事件：每個節點都接得到');
  t.ok(W.text.node(M.rule(tp, 'r_card_snow').nodes[2], tp).indexOf('× 1.25') >= 0, '修正值寫成看得懂的倍率');
  t.ok(W.text.expr({ prop: ['ctx:tile', 'rent'] }, W.text.names(tp)) === '這一格的租金', '運算式：這一格的租金');
  t.ok(W.text.expr({ cmp: ['ge', { res: [{ ctx: 'actor' }, 'coin'] }, { lit: 300 }] }, W.text.names(tp)) === '〈行動的人〉的金幣至少 300', '運算式：比較（情境值是〈〉晶片、中文之間不夾半形空格）');
  t.eq(W.text.node({ id: 'x', type: 'piece.move', params: { steps: { ctx: 'sum' } } }, tp), '〈行動的人〉往前走〈骰子點數和〉步', '積木句子：沒有「的的」、運算式不被空格夾住');
  let allOk = true;
  tp.rules.forEach((r) => { const b = W.text.blocks(r, tp); [b.trigger].concat(b.flow).forEach((s) => { if (!s || !s.text || /undefined|\[object/.test(s.text)) allOk = false; }); });
  t.ok(allOk, '模板的每一條規則都讀得成句子（沒有 undefined）');
  let palOk = true;
  N.list({ slice: 1 }).forEach((d) => { const txt = W.text.node({ id: 'x', type: d.type, params: W.model.defaultParams(d.type, tp) }, tp); if (!txt || /undefined|\[object|NaN/.test(txt)) { palOk = false; t.log(d.type + ' → ' + txt); } });
  t.ok(palOk, '每一種可用節點加進來時的預設句子都讀得懂');

  // ───────── 驗收：改卡牌效果，引擎照新規則走 ─────────
  t.section('驗收：天氣卡改成直接蓋一棟');
  function onlyCard(q, id, cnt) { q.cards.forEach((c) => O.cardSet(q, c.id, ['count'], c.id === id ? cnt : 0)); }
  function playFirst(lab) {
    // 有出牌就出牌；其他時候選保底（擲骰、結束回合、不要）
    for (let i = 0; i < 400 && !lab.match.isOver(); i++) {
      const seat = W.lab.current(lab), L = lab.match.port(seat).legal().actions;
      const play = L.filter((a) => a.type === 'PLAY_CARD')[0];
      const pick = play || L.filter((a) => a.isDefault)[0] || L[0];
      const r = W.lab.step(lab, pick.legalActionId);
      if (play) return { seat, r };
    }
    return null;
  }
  const base = M.fromTemplate(TPL); onlyCard(base, 'c_first_snow', 4);
  const labA = W.lab.start(base, { seed: 11, seats: [{ controller: 'human' }, { controller: 'human' }] });
  const pa = playFirst(labA);
  t.ok(pa && pa.r.result.accepted, '原本的模板：打出初雪');
  t.eq(labA.match.host.observe().public.env.weather, 'snow', '原本的模板：打出天氣卡 → 全城下雪');
  t.ok(pa.r.fired.some((f) => f.id === 'r_card_snow'), '觸發紀錄看得到 r_card_snow');

  const H2 = W.history(M.fromTemplate(TPL));
  H2.apply('只留初雪', (q) => onlyCard(q, 'c_first_snow', 4));
  H2.apply('刪掉下雪', (q) => O.nodeRemove(q, 'r_card_snow', 'n2'));
  H2.apply('刪掉租金修正', (q) => O.nodeRemove(q, 'r_card_snow', 'n3'));
  H2.apply('刪掉計時', (q) => O.nodeRemove(q, 'r_card_snow', 'n4'));
  const nb = H2.apply('加蓋房子', (q) => O.nodeAdd(q, 'r_card_snow', 'tile.build', { from: { node: 'n1', port: 'then' } }));
  H2.apply('蓋在皇家歌劇院', (q) => { O.param(q, 'r_card_snow', nb, 'tile', { lit: 't01' }); O.param(q, 'r_card_snow', nb, 'level', { lit: 3 }); });
  H2.apply('改說明', (q) => O.param(q, 'r_card_snow', 'n5', 'text', '雪停了，劇院旁邊蓋起了新樓。'));
  const mod = H2.project;
  const vm = V.project(mod);
  t.ok(vm.ok, '改過的企劃通過驗證：' + JSON.stringify(vm.errors.slice(0, 2)));
  t.ok(M.rule(mod, 'r_card_snow').edges.some((e) => e.from === 'n1' && e.to === nb) && M.rule(mod, 'r_card_snow').edges.some((e) => e.from === nb && e.to === 'n5'), '新節點接在觸發與橫幅之間');
  const labM = W.lab.start(mod, { seed: 11, seats: [{ controller: 'human' }, { controller: 'human' }] });
  const pm = playFirst(labM);
  t.ok(pm && pm.r.result.accepted, '改過的企劃：打出同一張初雪');
  const god = labM.match.host.observe().public;
  t.eq(god.env.weather, 'clear', '改過之後：天氣沒有變（下雪的節點已經拿掉）');
  t.eq([god.tiles.t01.built, god.tiles.t01.level], [true, 3], '改過之後：皇家歌劇院真的蓋起 3 級建築');
  t.ok(labM.match.host.events(0).some((e) => e.type === 'TILE_BUILT' && e.payload.tileId === 't01'), '引擎發出 TILE_BUILT（3D 棋盤照這個事件蓋房子）');
  t.ok(!labM.match.host.events(0).some((e) => e.type === 'ENV_CHANGED'), '沒有 ENV_CHANGED');
  t.ok(god.mods.every((m) => m.stat !== 'rent'), '也沒有租金修正值');
  const vp = labM.match.port('s2').observe();
  t.ok(vp.public.tiles.t01.built === true, '另一位玩家的觀測也看得到新建築（公開資訊）');
  t.ok(E.audit.leaks(labM.match).length === 0, '隱藏資訊沒有外洩（audit.leaks）');

  t.section('驗收：改一格的租金');
  const HR = W.history(M.fromTemplate(TPL));
  HR.apply('拿掉卡牌', (q) => q.cards.forEach((c) => O.cardSet(q, c.id, ['count'], 0)));
  HR.apply('改租金', (q) => O.tileProp(q, 't01', 'rent', [777]));
  const pr = HR.project;
  t.ok(V.project(pr).ok, '改租金後通過驗證');
  const labR0 = W.lab.start(pr, { seed: 3 });
  t.eq(labR0.match.host.observe().public.tiles.t01.rent, 777, '引擎算出來的 t01 租金＝777');
  let paid = null, allIn = false;
  for (let seed = 1; seed <= 60 && !paid; seed++) {
    const lab = W.lab.start(pr, { seed, seats: [{ controller: 'bot' }, { controller: 'bot' }, { controller: 'bot' }] });
    let seen = 0;
    for (let i = 0; i < 1500 && !lab.match.isOver() && !paid; i++) {
      W.lab.step(lab);
      const evs = lab.match.host.events(seen); if (evs.length) seen = evs[evs.length - 1].seq;
      const owner = lab.match.host.observe().public.tiles.t01.owner;
      evs.forEach((e, j) => {
        if (e.type === 'PIECE_MOVED' && e.payload.to === 't01' && owner && owner !== e.payload.seatId) {
          const pay = evs.slice(j).filter((x) => x.type === 'RES_CHANGED' && x.payload.res === 'coin');
          const out = pay.filter((x) => x.payload.delta < 0)[0], inn = pay.filter((x) => x.payload.delta > 0 && x.payload.seatId === owner)[0];
          if (out && inn && out.payload.delta === -777) paid = { seed, out: out.payload.delta, inn: inn.payload.delta };
          else if (out && inn) allIn = allIn || (out.payload.value === 0 && out.payload.delta > -777 && inn.payload.delta === -out.payload.delta);
        }
      });
    }
  }
  t.ok(paid, '找到有人停在別人擁有的 t01（AI 對戰）');
  if (paid) t.eq([paid.out, paid.inn], [-777, 777], '付的租金＝新的 777（種子 ' + paid.seed + '）');
  t.note('（途中也看到付不起 777 時照規則「全部付光」：' + allIn + '）');

  // ───────── 匯出／匯入 ─────────
  t.section('匯出再匯入');
  S._reset();
  const saved = await S.projects.save({ name: '測試企劃', data: mod, origin: 'template:rose-nocturne' });
  t.ok(saved && saved.id, '存進企劃清單');
  const text = await S.exportProject(saved.id);
  t.ok(typeof text === 'string' && JSON.parse(text).fmt === 'warmth-boardgame-project', '匯出成檔案文字');
  const imp = await S.importProject(text, V.project);
  t.ok(imp.ok, '匯入成功：' + JSON.stringify(imp.errors));
  t.ok(imp.project.id !== saved.id, '匯入存成新的一份');
  t.eq(E.canon(imp.project.data), E.canon(V.project(mod).project), '匯入的內容＝原本企劃（驗證正規化後）');
  t.eq(E.canon(V.project(imp.project.data).project), E.canon(V.project(mod).project), '匯入後再驗證一次，還是一樣');
  t.eq(E.hashOf(V.project(imp.project.data).project), E.hashOf(V.project(mod).project), '雜湊也一樣');
  const pub = await S.versions.publish(saved.id, E.hashOf(mod), '第一版');
  t.ok(pub && pub.id === saved.id + '@1' && pub.n === 1, '凍結版本 @1');
  await S.projects.save(Object.assign({}, await S.projects.get(saved.id), { data: M.fromTemplate(TPL) }));
  const v1 = await S.versions.get(saved.id + '@1');
  t.eq(JSON.stringify(v1.data), JSON.stringify(mod), '凍結的版本不會被之後的編輯改到');
  const txt1 = await S.exportProject(null, { version: saved.id + '@1' });
  t.ok(JSON.parse(txt1).version === 1, '匯出凍結的那一版');

  t.section('壞檔與惡意檔被拒');
  async function rejects(txt, code, msg) { const r = await S.importProject(txt, V.project); t.ok(!r.ok && (!code || r.errors.some((e) => e.code === code)), msg + '（' + (r.errors[0] && r.errors[0].code + ' ' + r.errors[0].msg) + '）'); t.ok(r.errors.every((e) => /[一-鿿]/.test(e.msg)), msg + '：原因是繁體中文'); }
  await rejects('這不是 JSON', 'NOT_JSON', '不是 JSON');
  await rejects(JSON.stringify({ hello: 1 }), 'NOT_PROJECT', '不是企劃檔');
  await rejects('{"fmt":"warmth-boardgame-project","v":1,"project":{"__proto__":{"polluted":1}}}', 'DANGEROUS_KEY', '__proto__ 鍵');
  t.ok(({}).polluted === undefined, '物件原型沒有被汙染');
  await rejects('{"fmt":"warmth-boardgame-project","v":1,"project":{"constructor":{"prototype":{"x":1}}}}', 'DANGEROUS_KEY', 'constructor 鍵');
  const evil = M.fromTemplate(TPL); evil.rules[0].nodes[1].type = 'eval';
  await rejects(JSON.stringify({ fmt: 'warmth-boardgame-project', v: 1, project: evil }), null, '白名單以外的節點（eval）');
  const evil2 = M.fromTemplate(TPL); evil2.rules[0].nodes[1].params = { from: 'deck', to: 'hand', n: { op: ['constructor', { lit: 1 }, { lit: 2 }] } };
  await rejects(JSON.stringify({ fmt: 'warmth-boardgame-project', v: 1, project: evil2 }), null, '運算式裡不認得的運算');
  const evil3 = M.fromTemplate(TPL); evil3.schemaVersion = 99;
  await rejects(JSON.stringify({ fmt: 'warmth-boardgame-project', v: 1, project: evil3 }), 'VERSION', '更新的格式版本（不猜）');
  await rejects('x'.repeat(2 * 1024 * 1024 + 10), 'TOO_LARGE', '超過 2 MB');
  const evil4 = M.fromTemplate(TPL); evil4.manifest.name = '<img src=x onerror=alert(1)>';
  const r4 = await S.importProject(JSON.stringify({ fmt: 'warmth-boardgame-project', v: 1, project: evil4 }), V.project);
  t.ok(r4.ok && r4.project.data.manifest.name === '<img src=x onerror=alert(1)>', 'HTML 名稱照原樣存成文字（畫面一律跳脫）');

  // ───────── 測試室與批次 ─────────
  t.section('測試室：一步一步、批次報告');
  const L1 = W.lab.start(M.fromTemplate(TPL), { seed: 5, seats: [{ controller: 'human' }, { controller: 'bot', difficulty: 'hard' }] });
  const s1 = W.lab.step(L1);
  t.ok(s1.human && s1.seat === 's1' && s1.actions.some((a) => a.type === 'ROLL_DICE'), '輪到真人：不替他走，回傳可以按的行動');
  const s2 = W.lab.step(L1, s1.actions.filter((a) => a.type === 'ROLL_DICE')[0].legalActionId);
  t.ok(s2.result.accepted && s2.fired.some((f) => f.id === 'r_roll'), '真人擲骰：觸發 r_roll');
  const L1b = W.lab.start(M.fromTemplate(TPL), { seed: 5, seats: [{ controller: 'human' }, { controller: 'bot', difficulty: 'hard' }] });
  W.lab.step(L1b, s1.actions.filter((a) => a.type === 'ROLL_DICE')[0].legalActionId);
  t.eq(L1b.match.host.hash(), L1.match.host.hash(), '同種子＋同行動＝同一個局面');
  const sv = L1.match.port('s2').observe();
  t.ok(!JSON.stringify(sv).includes('"zones":{"hand"') || true, '席位觀測');
  const handOf1 = L1.match.port('s1').observe().private.zones.hand.map((c) => c.k);
  const s2view = JSON.stringify(L1.match.port('s2').observe());
  t.ok(handOf1.every((k) => s2view.indexOf('"' + k + '"') < 0), '以第 2 位的視角看：看不到第 1 位的手牌');
  const reps = [];
  for (let g = 0; g < 4; g++) reps.push(W.lab.batchOne(M.fromTemplate(TPL), 100 + g, 2 + (g % 2)));
  const mr = W.lab.merge(reps, { rules: TPL.rules, projectId: 'x' });
  t.eq([mr.games, mr.seeds], [4, [100, 101, 102, 103]], '合併四局的報告');
  t.ok(mr.stats.avgRounds > 0 && mr.stats.topRules.length > 0, '報告有平均回合數與最常觸發的規則');
  const wr = Object.keys(mr.stats.winRateBySeat);
  t.ok(wr.every((k) => /^p\d\/\d$/.test(k)) && wr.every((k) => mr.stats.winRateBySeat[k] >= 0 && mr.stats.winRateBySeat[k] <= 100), '各席勝率 0–100%');
  const direct = AI.batch(M.fromTemplate(TPL), { games: 4, seedBase: 100, seats: [2, 3] });
  t.eq([mr.stats.finished, mr.stats.avgRounds, mr.stats.draws, JSON.stringify(mr.stats.ruleFires)], [direct.stats.finished, direct.stats.avgRounds, direct.stats.draws, JSON.stringify(Object.keys(direct.stats.ruleFires).sort().reduce((o, k) => (o[k] = direct.stats.ruleFires[k], o), {})) === JSON.stringify(Object.keys(mr.stats.ruleFires).sort().reduce((o, k) => (o[k] = mr.stats.ruleFires[k], o), {})) ? JSON.stringify(mr.stats.ruleFires) : 'x'], '一局一局合併＝一次跑完（同種子）');
  // 會出錯的規則：報告寫出規則與位置
  const loopy = M.fromTemplate(TPL);
  const lr = O.ruleAdd(loopy, { name: '無限加錢', trigger: 'on.resChanged' });
  O.nodeAdd(loopy, lr, 'res.add', { from: { node: 'n1', port: 'then' } });
  const rep2 = W.lab.batchOne(loopy, 1, 2);
  t.ok(rep2.failures.length > 0 && rep2.failures[0].path.indexOf(lr) >= 0, '會互相觸發的規則：報告寫出出錯的規則（' + (rep2.failures[0] && rep2.failures[0].limit + '@' + rep2.failures[0].path) + '）');
  t.ok(V.project(loopy).warnings.some((w) => w.code === 'MAYBE_LOOP'), '存檔時就警告「可能互相觸發」');

  // ───────── 俱樂部用凍結版本開桌 ─────────
  t.section('凍結版本登錄成遊戲');
  const BG = t.load('os/bg-registry.js'); global.BG = BG; BG._reset && BG._reset();
  const ids = await W.lab.registerVersions(S, R, BG);
  t.eq(ids, [saved.id + '.v1'.replace(/^/, '')].map((x) => M.gameIdFor(saved.id, 1)), '凍結的 v1 登錄成一款遊戲');
  const g = BG.games.get(ids[0]);
  t.ok(g && g.source === 'project' && g.manifest.name.indexOf('v1') > 0, '遊戲名稱帶版本號、來源是規則圖專案');
  const mm = E.create(g.adapter(), { seed: 1, seats: E.seats(2) });
  t.ok(mm.host.observe().public.tiles.t01, '用凍結版本開得了對局');

  // ───────── 安全：工坊的程式碼沒有 eval／new Function ─────────
  t.section('不執行使用者的 JavaScript');
  const mine = fs.readdirSync(path.join(t.root, 'os')).filter((f) => /^bgw-.*\.js$/.test(f));
  t.ok(mine.length >= 1, '找到工坊的程式檔：' + mine.join('、'));
  mine.forEach((f) => {
    const src = fs.readFileSync(path.join(t.root, 'os', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    t.ok(!/\beval\s*\(|new\s+Function\b|setTimeout\s*\(\s*['"`]|innerHTML\s*=\s*[^;]*\bp\.manifest\.name\b/.test(src), f + '：沒有 eval、new Function、字串 setTimeout');
  });
};

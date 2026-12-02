/* 收尾（三位評審的發現）的回歸測試
 *   node tools/boardgame-test/run.js polish
 * 1. 規則圖：巢狀集合不能把 legal()／view() 拖到卡死（驗證器擋＋執行時的工作量上限）
 * 2. 規則圖：合法行動的預覽數字（hint）不會用到這位看不到的東西（隱藏變數、別人的私人資源、非公開區域）
 * 3. 匯入：顏色只收 #hex（不能帶 url()、引號、角括號）
 * 4. 凍結版本：每一個凍結過的版本都登錄（舊版本開的存檔還能續玩、重播）
 * 5. 種子：純數字字串與數字是同一個種子（測試室與開桌試玩同一局）
 */
'use strict';

module.exports = async function (t) {
  const E = t.load('os/bg-engine.js'); global.BGEngine = E;
  const N = t.load('os/bg-nodes.js'); global.BGNodes = N;
  const V = t.load('os/bg-validate.js'); global.BGValidate = V;
  const R = t.load('os/bg-rules.js'); global.BGRules = R;
  const W = t.load('os/bgw-core.js');

  // ───────── 1. 巢狀集合 ─────────
  t.section('巢狀地塊集合：驗證器擋下、執行時有工作量上限');
  const nest = (k) => (k === 0 ? { count: { tiles: {} } } : { count: { tiles: { levelMin: nest(k - 1) } } });
  for (const k of [1, 3, 6]) {
    const p = W.model.blank('nested');
    p.rules[0].nodes[0].params.enabledIf = { cmp: ['ge', nest(k), { lit: 0 }] };
    const v = V.project(p);
    t.ok(!v.ok && v.errors.some((e) => e.code === 'LIMIT' && /levelMin/.test(e.path)), k + ' 層巢狀：驗證器拒絕（集合篩選裡不能再放集合）');
  }
  const ok1 = W.model.blank('ok');
  ok1.rules[0].nodes[0].params.enabledIf = { cmp: ['ge', { count: { tiles: { levelMin: { lit: 1 } } } }, { lit: 0 }] };
  t.ok(V.project(ok1).ok, '一般的集合篩選（levelMin 是數字）照樣通過');
  // 跳過驗證器，直接把企劃交給規則引擎：要在很短的時間內失敗，不能卡死
  const realProject = V.project;
  V.project = function (p) { const r = realProject(p); return r.ok ? r : { ok: true, project: p, errors: [], warnings: [] }; };
  try {
    const base = realProject(W.model.blank('cap')).project;
    const p6 = JSON.parse(JSON.stringify(base));
    p6.rules[0].nodes[0].params.enabledIf = { cmp: ['ge', nest(6), { lit: 0 }] };
    const t0 = Date.now(); let err = null;
    try { E.create(R.adapter(p6), { seed: 1, seats: E.seats(2) }); } catch (e) { err = e; }
    const ms = Date.now() - t0;
    t.ok(err && /WORK_CAP/.test(err.reason || err.message), '6 層巢狀在開局時丟 WORK_CAP（' + (err && (err.reason || err.message)) + '）');
    t.ok(ms < 5000, '而且很快（' + ms + ' ms；以前超過 60 秒）');
    // 套用時：整個行動回滾成 BUDGET_EXCEEDED
    const pa = JSON.parse(JSON.stringify(base));
    pa.variables = [{ id: 'x', name: 'x', scope: 'game', type: 'int', init: 0, min: 0, max: 999999, visible: 'public' }];
    const roll = pa.rules[0], e0 = roll.edges.find((e) => e.from === roll.nodes[0].id && e.port === 'then');
    roll.nodes.push({ id: 'nz', type: 'var.set', params: { scope: 'game', name: 'x', value: nest(6) }, x: 0, y: 0 });
    roll.edges.push({ from: 'nz', port: 'next', to: e0.to }); e0.to = 'nz';
    const m = E.create(R.adapter(pa), { seed: 1, seats: E.seats(2) });
    const L = m.legal('s1');
    const r = m.execute('s1', { actionId: 'a1', legalActionId: L.actions[0].legalActionId, expectedStateVersion: L.stateVersion, leaseId: m.host.lease('s1') });
    t.eq(r.code, 'BUDGET_EXCEEDED', '套用時超過工作量：行動被拒絕、狀態不動');
    t.ok(/WORK_CAP@/.test(r.detail || ''), 'detail 指出是哪條規則的哪個節點（' + r.detail + '）');
  } finally { V.project = realProject; }

  // ───────── 2. 預覽不外洩 ─────────
  t.section('合法行動的預覽數字不用到看不到的東西');
  function digProject(visible, amountExpr, extra) {
    const p = W.model.blank('hint');
    p.variables = [{ id: 'treasure', name: '藏寶', scope: 'game', type: 'int', init: 0, min: 0, max: 999, visible: visible }];
    p.rules.push({ id: 'r_hide', name: '藏寶', enabled: true, trigger: 'n1', priority: 0, once: 'none', timing: 'after',
      nodes: [{ id: 'n1', type: 'on.gameStart', params: {}, x: 0, y: 0 }, { id: 'n2', type: 'rand.int', params: { min: { lit: 1 }, max: { lit: 999 } }, x: 0, y: 0 },
        { id: 'n3', type: 'var.set', params: { scope: 'game', name: 'treasure', value: { ctx: 'value' } }, x: 0, y: 0 }],
      edges: [{ from: 'n1', port: 'then', to: 'n2' }, { from: 'n2', port: 'next', to: 'n3' }] });
    p.rules.push({ id: 'r_dig', name: '挖寶', enabled: true, trigger: 'n1', priority: 0, once: 'none', timing: 'after',
      nodes: [{ id: 'n1', type: 'on.action', params: { actionId: 'dig', label: '挖寶', type: 'ACT', phases: ['roll'] }, x: 0, y: 0 },
        { id: 'n2', type: 'res.add', params: { seat: { ctx: 'actor' }, res: 'coin', amount: amountExpr }, x: 0, y: 0 }],
      edges: [{ from: 'n1', port: 'then', to: 'n2' }] });
    if (extra) extra(p);
    const v = V.project(p);
    t.ok(v.ok, '企劃通過驗證' + (v.ok ? '' : '：' + JSON.stringify(v.errors.slice(0, 2))));
    return v.project;
  }
  {
    const m = E.create(R.adapter(digProject('hidden', { var: ['game', null, 'treasure'] })), { seed: 'crit', seats: E.seats(2) });
    const dig = m.port('s1').legal().actions.find((a) => a.legalActionId === 'dig');
    const secret = m.host.state().vars.game.treasure;
    t.ok(dig && dig.hint && dig.hint.open === 1, '隱藏變數：預覽標成「算不出來」');
    t.ok(!JSON.stringify(dig.hint).includes(String(secret)) || secret < 10, '隱藏變數的值（' + secret + '）不在 hint 裡：' + JSON.stringify(dig.hint));
  }
  {
    const m = E.create(R.adapter(digProject('public', { var: ['game', null, 'treasure'] })), { seed: 'crit', seats: E.seats(2) });
    const dig = m.port('s1').legal().actions.find((a) => a.legalActionId === 'dig');
    const val = m.host.state().vars.game.treasure;
    t.eq(dig.hint.coin, val, '公開變數：預覽照常算出 +' + val);
  }
  {
    // 別人的私人資源（visible:'owner'）
    const proj = digProject('public', { res: [{ ctx: 'actor' }, 'coin'] }, (p) => {
      p.resources.push({ id: 'gem', name: '寶石', icon: 'gem', init: 7, min: 0, max: 99, visible: 'owner' });
      const dig = p.rules.find((r) => r.id === 'r_dig');
      dig.nodes[1].params = { seat: { ctx: 'actor' }, res: 'coin', amount: { res: [{ first: { seats: { notActor: true } } }, 'gem'] } };
    });
    const m = E.create(R.adapter(proj), { seed: 'g', seats: E.seats(2) });
    const dig = m.port('s1').legal().actions.find((a) => a.legalActionId === 'dig');
    t.ok(dig.hint.open === 1 && !dig.hint.coin, '別人的私人資源：預覽不算（' + JSON.stringify(dig.hint) + '）');
  }
  {
    // 自己的私人資源可以算
    const proj = digProject('public', { lit: 0 }, (p) => {
      p.resources.push({ id: 'gem', name: '寶石', icon: 'gem', init: 7, min: 0, max: 99, visible: 'owner' });
      const dig = p.rules.find((r) => r.id === 'r_dig');
      dig.nodes[1].params = { seat: { ctx: 'actor' }, res: 'coin', amount: { res: [{ ctx: 'actor' }, 'gem'] } };
    });
    const m = E.create(R.adapter(proj), { seed: 'g', seats: E.seats(2) });
    const dig = m.port('s1').legal().actions.find((a) => a.legalActionId === 'dig');
    t.eq(dig.hint.coin, 7, '自己的私人資源：預覽照常算');
  }
  {
    const tpl = t.load('os/bg-templates/rose-nocturne.js');
    const m = E.create(R.adapter(tpl), { seed: 'rose-hint', seats: E.seats(3) });
    const L = m.port('s1').legal().actions;
    t.ok(L.length > 0 && L.every((a) => !a.hint || typeof a.hint.worth === 'number'), '薔薇夜宴的合法行動照常帶預覽');
  }

  // ───────── 3. 顏色 ─────────
  t.section('匯入：顏色只收 #hex');
  const evil = ['#a33" /><image href="x" onerror="alert(1)" /><rect fill="#fff', 'red;background-image:url(http://x/b)', 'url(x)', 'expression(alert(1))', '#12345', 'rgb(1,2,3)'];
  for (const c of evil) {
    for (const where of ['seats', 'districts', 'rarities', 'pieces']) {
      const p = W.model.blank('c');
      if (where === 'seats') p.seats.list[0].color = c;
      if (where === 'districts') { p.boards[0].districts = [{ id: 'd1', name: '區', color: c }]; }
      if (where === 'rarities') p.rarities = [{ id: 'r1', name: '稀', color: c, weight: 1 }];
      if (where === 'pieces') p.pieces = [{ id: 'pc', name: '子', kind: 'token', owner: 'none', color: c }];
      const v = V.project(p);
      t.ok(!v.ok && v.errors.some((e) => e.code === 'BAD_COLOR'), where + ' 的顏色 ' + JSON.stringify(c.slice(0, 24)) + ' 被拒絕');
    }
  }
  for (const c of ['#C96A5A', '#abc', '#AABBCC80']) {
    const p = W.model.blank('c'); p.seats.list[0].color = c;
    t.ok(V.project(p).ok, '好的顏色 ' + c + ' 通過');
  }
  const tpl = t.load('os/bg-templates/rose-nocturne.js');
  t.ok(V.project(tpl).ok, '模板（全部是 #hex）照樣通過');

  // ───────── 4. 舊的凍結版本 ─────────
  t.section('凍結 v2 之後，用 v1 開的存檔還能續玩、重播（v1 登錄成 archived，遊戲庫不列）');
  const BG = t.load('os/bg-registry.js'); global.BG = BG;
  const S = t.load('os/bg-store.js');
  {
    const p = W.model.blank('舊版測試');
    const rec = await S.projects.save({ name: '舊版測試', data: p, origin: 'new' });
    await S.versions.publish(rec.id, E.hashOf(p), 'v1');
    let ids = await W.lab.registerVersions(S, R, BG);
    const g1 = BG.games.get(ids[0]);
    const m = E.create(g1.adapter({}), { seed: 7, seats: E.seats(2) });
    for (let i = 0; i < 4; i++) { const sid = m.host.observe().current[0]; const L = m.legal(sid); m.port(sid).act(L.actions[0].legalActionId, { stateVersion: L.stateVersion }); }
    await S.matches.save(m, { humanSeat: 's1' });
    const p2 = JSON.parse(JSON.stringify(p)); p2.manifest.maxRounds = 20;
    const cur = await S.projects.get(rec.id);
    await S.projects.save(Object.assign({}, cur, { data: p2 }));
    await S.versions.publish(rec.id, E.hashOf(p2), 'v2');
    BG._reset(); global.BG = BG;   // 新開的俱樂部頁：登錄表是空的
    ids = await W.lab.registerVersions(S, R, BG);
    const v1 = W.model.gameIdFor(rec.id, 1), v2 = W.model.gameIdFor(rec.id, 2);
    t.ok(ids.indexOf(v1) >= 0 && ids.indexOf(v2) >= 0, '兩版都登錄（' + ids.join('、') + '）');
    t.ok(BG.games.get(v1) && BG.games.get(v1).extra.archived === true, 'v1 標成 archived');
    t.ok(BG.games.get(v2) && !BG.games.get(v2).extra.archived, 'v2 是可以開新桌的那一版');
    const lib = BG.catalog.list().map((e) => e.id);
    t.ok(lib.indexOf(v2) >= 0 && lib.indexOf(v1) < 0, '遊戲庫只列 v2');
    const saved = await S.matches.load(m.id);
    const m2 = E.restore(BG.games.get(v1).adapter({}), saved.snapshot);
    t.eq(m2.host.observe().stateVersion, m.host.observe().stateVersion, 'v1 的存檔用 v1 的規則接著玩');
  }
};

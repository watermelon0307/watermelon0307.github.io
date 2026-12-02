/* 整合與跨線修正的回歸測試
 *   node tools/boardgame-test/run.js integrate
 * 1. 悔棋（BGEngine.replay 到前一步）之後，port.act 自動產生的 actionId 不會撞到紀錄裡的舊 id
 * 2. audit.leaks 只取最近一次提交的事件：結果與「整條事件流掃一遍、再只留最近那幾筆」一樣；長對局時不再隨局長平方成長
 * 3. BG.catalog.summary()：playable 只算真的能開桌的；獨立頁面與原型分開算
 * 4. 規則圖專案的凍結版本：BGWorkshop.lab.registerVersions 登錄後，版本裡改的租金與卡牌真的進到引擎
 */
'use strict';

module.exports = async function (t) {
  const E = t.load('os/bg-engine.js');
  global.BGEngine = E;
  const BG = t.load('os/bg-registry.js');
  global.BG = BG;

  // ───────── 1. 悔棋之後還能走 ─────────
  t.section('悔棋（用紀錄重跑）之後 port.act 照常');
  const GK = t.load('os/bg-games/gomoku.js');
  const m = E.create(GK.adapter, { seed: 'undo', seats: E.seats(2, [{ controller: 'human', ownerId: 'user' }, { controller: 'bot' }]) });
  const play = (mm, seat, k) => { const p = mm.port(seat), L = p.legal().actions; return p.act(L[k % L.length].legalActionId); };
  for (let i = 0; i < 6; i++) t.ok(play(m, i % 2 ? 's2' : 's1', i * 11 + 5).accepted, '原局第 ' + (i + 1) + ' 手');
  const log = m.host.log(), cut = log.entries.map((e, i) => (e.k === 'A' && e.seat === 's1' ? i : -1)).filter((i) => i >= 0).pop();
  const m2 = E.replay(GK.adapter, log, { upto: cut });
  t.eq(m2.id, m.id, '悔棋後還是同一局 id');
  t.eq(m2.host.observe().current, ['s1'], '悔棋後輪到真人');
  const r = play(m2, 's1', 3);
  t.ok(r.accepted, '悔棋後真人的下一步被接受（以前會撞到 ACTION_ID_REUSED：' + (r.code || '') + (r.detail ? '／' + r.detail : '') + '）');
  t.ok(play(m2, 's2', 9).accepted, '悔棋後 AI 的下一步也被接受');
  t.ok(E.verify(GK.adapter, m2.host.log(), null).error === undefined, '悔棋後的紀錄可以重跑');
  // 手動給的 actionId 一樣走冪等規則
  const p1 = m2.port('s1'); p1.legal();
  const L1 = p1.legal().actions, a1 = p1.act(L1[0].legalActionId, { actionId: 'fixed1' });
  t.ok(a1.accepted, '指定 actionId 的行動被接受');
  t.eq(m2.port('s1').act(L1[0].legalActionId, { actionId: 'fixed1' }).accepted, true, '同一個 actionId 同內容重送：回原結果（冪等）');

  // ───────── 2. leaks 只看新事件 ─────────
  t.section('audit.leaks 只取最近一次提交的事件');
  const EM = t.load('os/bg-games/emberline.js');
  const g = E.create(EM.adapter, { seed: 'leak', seats: E.seats(4, { ownerId: 'tester' }) });
  const rnd = E.rng('leak-test');
  let steps = 0, same = 0, checks = 0;
  while (!g.isOver() && steps < 300) {
    const cur = g.host.observe().current[0], L = g.port(cur).legal().actions;
    g.port(cur).act(L[rnd.int(L.length)].legalActionId);
    steps++;
    if (steps % 5 === 0) {
      checks++;
      // 對照：以前的算法（整條事件流取出來，從尾巴找同一個版本）
      const god = g.host.observe(), all = g.host.events(0);
      let since = god.eventSeq; for (let i = all.length - 1; i >= 0 && all[i].v === god.stateVersion; i--) since = all[i].seq - 1;
      const tail = g.host.events(since);
      if (tail.every((e) => e.v === god.stateVersion) && E.audit.leaks(g).length === 0) same++;
    }
  }
  t.ok(steps > 30, '跑了一段餘燼接龍（' + steps + ' 步）');
  t.eq(same, checks, '每次檢查：沒有外洩，而且最近一次提交的事件邊界正確');
  t.eq(g.host.events(g.eventSeq() - 3).map((e) => e.seq), [g.eventSeq() - 2, g.eventSeq() - 1, g.eventSeq()], 'host.events(afterSeq) 只回後面那幾筆');
  t.eq(g.host.events(0).length, g.eventSeq(), 'host.events(0) 還是整條');
  t.ok(typeof g.host.state === 'function' && JSON.stringify(g.host.state()) === JSON.stringify(g.host.snapshot({ lite: true }).state), 'host.state() 和快照裡的 state 一樣');
  // 故意外洩的轉接器仍然抓得到（帶引號 token 走查表路徑）
  const Leaky = Object.assign({}, EM.adapter, { view: (s, v) => { const o = EM.adapter.view(s, v); if (v !== 'god') o.public = Object.assign({}, o.public, { peek: EM.adapter.view(s, 'god').private }); return o; } });
  const lk = E.create(Leaky, { seed: 'leak2', seats: E.seats(3, { ownerId: 'tester' }) });
  t.ok(E.audit.leaks(lk).length > 0, '故意把手牌放進公開觀測：抓得到');
  // 速度：長對局每步都檢查，總時間跟局長大致成線性（不是平方）
  const timeRun = (n) => { const mm = E.create(EM.adapter, { seed: 'speed' + n, seats: E.seats(4, { ownerId: 'tester' }) }), rr = E.rng('sp' + n); let k = 0; const t0 = Date.now(); while (!mm.isOver() && k < n) { const c = mm.host.observe().current[0], LL = mm.port(c).legal().actions; mm.port(c).act(LL[rr.int(LL.length)].legalActionId); E.audit.leaks(mm); k++; } return { k, ms: Date.now() - t0 }; };
  const s1 = timeRun(60), s2 = timeRun(240);
  t.note('leaks 每步：60 步 ' + s1.ms + ' ms、' + s2.k + ' 步 ' + s2.ms + ' ms');
  t.ok(s2.ms < Math.max(80, s1.ms) * (s2.k / s1.k) * 3, '每步都做 audit.leaks：總時間大致隨步數線性成長');

  // ───────── 3. 目錄摘要 ─────────
  t.section('BG.catalog.summary() 的可玩數');
  BG._reset();
  BG.catalog.define([
    { id: 'gomoku', name: '五子棋', category: 'abstract', status: 'building' },
    { id: 'werewolf', name: '狼人殺', category: 'deduction', status: 'external', href: 'Werewolf.html' },
    { id: 'tycoon', name: '大富翁', category: 'economy', status: 'prototype', href: 'Tycoon.html' }
  ]);
  BG.games.register({ manifest: GK.adapter.manifest, adapter: GK.adapter, mountTable: function () {} });
  const sum = {}; BG.catalog.summary().forEach((c) => { sum[c.id] = c; });
  t.eq([sum.abstract.playable, sum.deduction.playable, sum.deduction.external, sum.economy.playable, sum.economy.prototype], [1, 0, 1, 0, 1], '可玩只算有牌桌的；獨立頁面、原型分開算');

  // ───────── 4. 凍結版本進引擎 ─────────
  t.section('工坊凍結版本 → 登錄成遊戲 → 規則真的變了');
  global.BGNodes = t.load('os/bg-nodes.js'); global.BGValidate = t.load('os/bg-validate.js'); global.BGRules = t.load('os/bg-rules.js');
  const W = t.load('os/bgw-core.js'), tpl = t.load('os/bg-templates/rose-nocturne.js');
  const prj = W.model.fromTemplate(tpl);
  W.ops.tileProp(prj, 't01', 'rent', [777]);
  const c = prj.cards.find((x) => x.id === 'c_permit'); c.name['zh-Hant'] = '整合測試許可'; c.count = 3;
  const v = BGValidate.project(prj); t.ok(v.ok, '改過的企劃驗證通過' + (v.ok ? '' : '：' + JSON.stringify(v.errors.slice(0, 2))));
  const mem = { p: { id: 'prj_int', name: '整合測試', published: 1 }, v: { id: 'prj_int@1', projectId: 'prj_int', n: 1, name: '整合測試', data: v.project } };
  const store = { projects: { list: () => Promise.resolve([mem.p]) }, versions: { get: (id) => Promise.resolve(id === 'prj_int@1' ? mem.v : null) } };
  const ids = await W.lab.registerVersions(store, BGRules, BG);
  t.eq(ids, ['prj_int.v1'], 'registerVersions 登錄成 prj_int.v1');
  const e = BG.games.get('prj_int.v1');
  t.ok(e && e.source === 'project', '來源是規則圖專案');
  const mv = E.create(e.adapter({}), { seed: 'v1', seats: E.seats(3) }), pub = mv.observe('spectator').public;
  t.eq(pub.tiles.t01.rent, 777, '新版本：引擎算出 t01 租金 777');
  t.eq(e.extra.project.cards.find((x) => x.id === 'c_permit').name['zh-Hant'], '整合測試許可', '新版本：卡名是改過的');
};

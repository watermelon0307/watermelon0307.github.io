/* 底座模組的測試：遊戲登錄（bg-registry.js）、儲存層（bg-store.js）、AI 共用底座（bg-ai-core.js）。
 *   node tools/boardgame-test/run.js base
 * 用一個很小的「取數」轉接器（兩人輪流從 7 顆石頭裡拿 1–2 顆，拿到最後一顆的人贏）。
 */
'use strict';

module.exports = async function (t) {
  const E = t.load('os/bg-engine.js');
  global.BGEngine = E;
  const BG = t.load('os/bg-registry.js');
  const S = t.load('os/bg-store.js');
  const A = t.load('os/bg-ai-core.js');

  const Nim = {
    manifest: { id: 'test-nim', name: '取石子（測試）', category: 'abstract', minSeats: 2, maxSeats: 2, rulesVersion: 'nim.v1', actionTypes: ['TAKE'], publicInfo: ['剩幾顆'], privateInfo: [], ai: true, aiLevel: 'L3', estMinutes: [1, 3], difficulty: 1 },
    setup(cfg) { return { left: cfg.options.stones || 7, seats: cfg.seats.map((s) => s.seatId), turn: 0, winner: null }; },
    current: (s) => (s.winner ? null : s.seats[s.turn]),
    legal(s) { const out = []; for (let k = 1; k <= Math.min(2, s.left); k++) out.push({ legalActionId: 'take_' + k, type: 'TAKE', payload: { n: k }, label: '拿 ' + k + ' 顆', isDefault: k === 1 }); return out; },
    apply(s, a, ctx) { s.left -= a.payload.n; ctx.emit('TAKEN', { seatId: a.seatId, n: a.payload.n, left: s.left }); if (s.left === 0) s.winner = a.seatId; else s.turn ^= 1; },
    view(s) { return { public: { left: s.left } }; },
    isOver: (s) => !!s.winner,
    result(s) { const sc = {}; s.seats.forEach((id) => { sc[id] = id === s.winner ? 1 : 0; }); return { winners: [s.winner], scores: sc, reason: 'LAST_STONE' }; }
  };

  // ───────── 登錄 ─────────
  t.section('BG.games 登錄');
  const g = BG.games.register({ manifest: Nim.manifest, adapter: Nim, options: [{ key: 'stones', label: '石頭數', kind: 'int', min: 3, max: 15, default: 7 }], seatNames: ['先手', '後手'], blurb: '測試用' });
  t.ok(g && g.id === 'test-nim', 'register 回傳登錄項');
  t.ok(BG.games.has('test-nim') && BG.games.get('test-nim') === g, 'get／has');
  t.ok(BG.games.list().some((x) => x.id === 'test-nim'), 'list 列得到');
  t.throws(() => BG.games.register({ manifest: { id: 'bad' }, adapter: Nim }), '', '壞 manifest 會被擋');
  const ad = g.adapter({ stones: 99 });
  t.ok(ad && typeof ad.legal === 'function', 'adapter(options) 回傳轉接器');
  const opts = g.cleanOptions({ stones: 99, hack: 1 });
  t.ok(opts.stones <= 15 && !('hack' in opts), 'cleanOptions 夾住範圍並丟掉不認識的鍵：' + JSON.stringify(opts));

  t.section('BG.catalog 狀態老實');
  BG.catalog.define([
    { id: 'test-nim', name: '取石子', category: 'abstract', status: 'research' },
    { id: 'mahjong-x', name: '麻將（測試）', category: 'card', status: 'research' },
    { id: 'fake', name: '假的可玩', category: 'party', status: 'playable' }
  ]);
  const c1 = BG.catalog.get('test-nim'), c2 = BG.catalog.get('mahjong-x'), c3 = BG.catalog.get('fake');
  t.eq(c1.status, 'building', '有引擎但還沒有牌桌畫面 → 製作中');
  BG.games.attach('test-nim', { mountTable() { return { park() {}, unpark() {}, dispose() {} }; } });
  t.eq(BG.catalog.get('test-nim').status, 'playable', '補上牌桌畫面 → 可遊玩');
  t.eq(c2.status, 'research', '只寫在目錄裡的維持研究中');
  t.ok(c3.status !== 'playable', '目錄自稱可遊玩但沒有登錄 → 不會變成可遊玩（' + c3.status + '）');
  t.ok(BG.CATEGORIES.length === 9, '九個分類');

  // ───────── 儲存 ─────────
  t.section('BGStore 記憶體退路');
  await S.open();
  t.ok(['memory', 'local'].indexOf(S.mode()) >= 0, 'Node 裡退到記憶體：' + S.mode());
  const m = E.create(g.adapter({ stones: 5 }), { seats: E.seats(2), seed: 'store-1', options: { stones: 5 } });
  const p0 = m.port(m.seats()[0].seatId);
  p0.act('take_2');
  await S.matches.save(m, { humanSeat: m.seats()[0].seatId, title: '測試局' });
  const list = await S.matches.list({ status: 'RUNNING' });
  t.ok(list.some((x) => x.id === m.id), '存檔後清單看得到 RUNNING');
  const back = await S.matches.load(m.id);
  t.ok(back && back.snapshot, '讀回快照');
  const m2 = E.restore(g.adapter({ stones: 5 }), back.snapshot);
  t.eq(m2.host.hash(), m.host.hash(), '快照還原後雜湊一樣');
  // 下完 → 改存紀錄
  while (!m2.isOver()) { const cur = m2.observe('god').current[0]; const P = m2.port(cur); P.act(P.legal().actions[0].legalActionId); }
  await S.matches.save(m2);
  const h2 = await S.matches.get(m.id), b2 = await S.matches.load(m.id);
  t.eq(h2.status, 'COMPLETED', '結束後頭的狀態是 COMPLETED');
  t.ok(b2.log && !b2.snapshot, '結束後改存紀錄');
  t.eq(h2.title, '測試局', '舊的 extra 欄位保留');
  const v = E.verify(g.adapter({ stones: 5 }), b2.log, h2.result.resultHash);
  t.ok(v.ok, '紀錄重跑的 resultHash 一致');

  t.section('BGStore 企劃與匯入');
  const pj = await S.projects.save({ name: '我的企劃', data: { schemaVersion: 1, manifest: { name: '我的企劃' } } });
  t.ok(pj && pj.id, '存企劃');
  const txt = await S.exportProject(pj.id);
  t.ok(/warmth-boardgame-project/.test(txt), '匯出有格式標記');
  let r = await S.importProject(txt);
  t.ok(!r.ok && r.errors[0].code === 'NO_VALIDATOR', '沒有驗證器就不匯入');
  r = await S.importProject(txt, () => ({ ok: true }));
  t.ok(r.ok && r.project.id !== pj.id, '驗證過才匯入成新的一份');
  r = await S.importProject('{"fmt":"warmth-boardgame-project","project":{"__proto__":{"x":1}}}', () => ({ ok: true }));
  t.eq(r.errors[0].code, 'DANGEROUS_KEY', '擋 __proto__');
  r = await S.importProject('x'.repeat(S.IMPORT_MAX + 1), () => ({ ok: true }));
  t.eq(r.errors[0].code, 'TOO_LARGE', '擋太大的檔案');
  r = await S.importProject('{"fmt":"warmth-boardgame-project","project":{}}', () => ({ ok: false, errors: [{ code: 'X', msg: '壞' }] }));
  t.ok(!r.ok && r.errors[0].code === 'X', '驗證不過就回驗證器的錯誤');

  t.section('BGStore prefs');
  S.prefs.set('quality', 'mid');
  t.eq(S.prefs.get('quality'), 'mid', 'prefs 讀寫');
  t.eq(S.prefs.get('nope', 'd'), 'd', 'prefs 預設值');

  // ───────── AI 底座 ─────────
  t.section('BGAI 三態');
  A._use(null);
  let env = await A.detect();
  t.eq(env.state, 'offline', '沒有 WOS → offline');
  t.eq(A.notice().tag, '示範回覆', 'offline 的標籤是示範回覆');
  let err = await A.ask('s', 'p').then(() => null, (e) => e);
  t.eq(err && err.why, 'offline', 'offline 不叫模型');
  const calls = [];
  const fake = (provider, reply) => ({ live: true, api(path, o) { calls.push(path); if (path === '/api/providers') return Promise.resolve({ active: { provider, model: 'm1' } }); if (path === '/api/characters') return Promise.resolve([{ id: 'c1', name: '小安', kind: 'custom', data: { persona: '收藏古董的店主' } }, { id: 'n1', name: 'NPC', kind: 'npc' }]); if (path === '/api/ai/design') return typeof reply === 'function' ? reply(o) : Promise.resolve({ text: reply }); return Promise.reject(new Error('404')); } });
  A._use(fake('mock', 'x'));
  env = await A.detect();
  t.eq(env.state, 'demo', 'mock 供應商 → demo');
  err = await A.ask('s', 'p').then(() => null, (e) => e);
  t.eq(err && err.why, 'demo', 'demo 不叫模型');
  t.ok(calls.indexOf('/api/ai/design') < 0, 'demo 沒有打 /api/ai/design');
  A._use(fake('openai', '<think>想很久</think>  你好  '));
  env = await A.detect();
  t.eq(env.state, 'ai', '真的供應商 → ai');
  t.eq(await A.ask('s', 'p'), '你好', '<think> 過濾＋去空白');
  t.eq(A.clean('前<think>沒有收尾的思考'), '前', '沒收尾的 <think> 整段丟掉');
  t.eq(A.json('好的```json\n{"legalActionId":"a",}\n```'), { legalActionId: 'a' }, 'json 挖得出來（容忍尾逗號）');
  const tk = A.token(); tk.cancel();
  err = await A.ask('s', 'p', { token: tk }).then(() => null, (e) => e);
  t.eq(err && err.why, 'cancelled', '取消旗標');
  const bd = A.budget(1);
  await A.ask('s', 'p', { budget: bd });
  err = await A.ask('s', 'p', { budget: bd }).then(() => null, (e) => e);
  t.eq(err && err.why, 'budget', '預算用完');
  A._use(fake('openai', () => new Promise(() => {})));
  await A.detect();
  err = await A.ask('s', 'p', { timeoutMs: 1000 }).then(() => null, (e) => e);
  t.eq(err && err.why, 'timeout', '逾時（掛住的請求）');
  A._use(fake('openai', () => Promise.reject(Object.assign(new Error('x'), { data: { status: 401 } }))));
  await A.detect();
  err = await A.ask('s', 'p').then(() => null, (e) => e);
  t.eq(err && err.why, 'key', '401 → 金鑰問題');

  t.section('BGAI 角色');
  A._use(fake('openai', 'x'));
  let cast = await A.cast();
  t.ok(cast.length === 1 && cast[0].name === '小安', '角色庫不含 NPC');
  A._use(null);
  cast = await A.cast();
  t.ok(cast.length === 6 && A.castInfo.fallback, '讀不到 → 六位內建角色');
  t.eq(A.avatarSrc('/avatars/zero.svg'), '../avatars/zero.svg', '頭像路徑改成相對');
  t.eq(A.avatarSrc('/uploads/x.png'), '', '上傳頭像不直接放進 src');
  t.eq(A.avatarSrc('javascript:alert(1)'), '', '不認得的網址一律不給');
  const prof = A.profile(cast[0], 'normal', 'm1');
  t.ok(prof && prof.styles, 'profile 來自 TabletopAI');
  t.eq(A.profile(cast[0], 'normal', 'm1'), prof, '同角色＋同 salt 結果固定');
  t.ok(A.PERSONAS.length === 10 && A.persona(prof) && A.persona(prof).zh, '十種人格之一：' + A.persona(prof).zh);

  t.section('BGAI 席位只走合法行動');
  async function playOut(llmReply, seed) {
    A._use(llmReply ? fake('openai', llmReply) : null);
    await A.detect();
    const mm = E.create(Nim, { seats: E.seats(2), seed, options: {} });
    const outs = [];
    while (!mm.isOver()) {
      const cur = mm.observe('god').current[0];
      const P = mm.port(cur);
      const o = await A.turn(P, { profile: prof, rng: mm.rng.bot(cur), thinkMs: 0, llm: llmReply ? { timeoutMs: 1000 } : null });
      outs.push(o);
      if (!o.ok) break;
    }
    return { mm, outs };
  }
  let run = await playOut(null, 's1');
  t.ok(run.mm.isOver() && run.outs.every((o) => o.ok && o.source === 'bot'), '沒有 AI：策略下完整局');
  run = await playOut('{"legalActionId":"take_2"}', 's2');
  t.ok(run.mm.isOver() && run.outs.some((o) => o.source === 'llm'), '模型選的合法 id 會被採用');
  run = await playOut('{"legalActionId":"take_9"}', 's3');
  t.ok(run.mm.isOver() && run.outs.every((o) => o.ok && o.source === 'bot') && run.outs.some((o) => o.reason === 'NOT_LEGAL'), '模型亂選 → 用策略的那一步，記 NOT_LEGAL');
  run = await playOut('我覺得拿兩顆', 's4');
  t.ok(run.mm.isOver() && run.outs.some((o) => o.reason === 'INVALID_OUTPUT'), '模型沒回 JSON → INVALID_OUTPUT，照樣下完');
  // 租約：接管之後舊把手不能走
  A._use(null);
  const mm = E.create(Nim, { seats: E.seats(2, { ownerId: 'user' }), seed: 'lease', options: {} });
  const s0 = mm.observe('god').current[0];
  const old = mm.port(s0);
  t.ok(mm.setController(s0, 'human', 'user').ok, '擁有者接管成功');
  const v0 = mm.stateVersion();
  const o = await A.turn(old, { profile: prof, rng: mm.rng.bot(s0), thinkMs: 0 });
  t.ok(!o.ok && o.reason === 'LEASE', '接管後舊把手 → LEASE，不行動（' + o.reason + '）');
  t.eq(mm.stateVersion(), v0, '狀態沒動');
  // 策略回非法 id
  A.policy.register('test-nim', () => 'nope');
  const mm3 = E.create(Nim, { seats: E.seats(2), seed: 'pol', options: {} });
  const o3 = await A.turn(mm3.port(mm3.observe('god').current[0]), { profile: prof, rng: mm3.rng.bot('x'), thinkMs: 0 });
  t.ok(o3.ok && o3.reason === 'POLICY_INVALID', '策略回非法 id → 用保底那一步');

  t.section('BGAI 說話');
  A._use(null); await A.detect();
  let said = await A.talk({ profile: prof, event: 'win', rng: E.rng(7) });
  t.ok(said.demo && said.source === 'template', '沒有 AI：固定句子＋demo');
  A._use(fake('openai', '小安：「我是一個 AI，很高興」')); await A.detect();
  said = await A.talk({ profile: prof, event: 'win', rng: E.rng(7) });
  t.ok(said.source === 'template' && said.reason === 'INVALID_OUTPUT', '自稱 AI 的台詞丟掉');
  A._use(fake('openai', '「這局算你運氣好。」')); await A.detect();
  said = await A.talk({ profile: prof, event: 'lose', rng: E.rng(7) });
  t.ok(said.source === 'llm' && said.text === '這局算你運氣好。' && !said.demo, '模型台詞去引號：' + said.text);
  A._use(null);
};

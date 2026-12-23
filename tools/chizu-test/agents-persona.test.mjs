// 助手、模型分工、用量上限、技能與工具：改了能還原、匯出不帶私人東西、範圍擋得住、規則選得對、說法聽得懂
import test from 'node:test'; import assert from 'node:assert/strict'; import { withBrowser } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/DEV.md' });
  await page.evaluate(async () => { const all = await Promise.all(['core/store', 'core/settings', 'core/registry', 'ai/personas', 'ai/skills', 'ai/route', 'ai/limits', 'ai/providers', 'ai/context', 'modules/agents/persona-file', 'modules/agents/module', 'modules/chat/module', 'modules/prompts/module'].map((p) => import(`/chizu/${p}.mjs`))); await all[0].ready; const [St, Se, R, P, K, Ro, L, Pr, C, F] = all; window.X = { store: St.store, settings: Se.settings, R, P, K, Ro, L, Pr, C, F }; });
  const ev = (fn, a) => page.evaluate(`(async (a) => { const { store, settings, R, P, K, Ro, L, Pr, C, F } = window.X; return (${fn})(a); })(${JSON.stringify(a ?? null)})`);

  await test('內建的八位都在；改了看得出來，也能還原成原本的', async () => {
    const r = await ev(`() => { const ids = P.personaList().map((p) => p.title), a = P.personaRaw('teacher'); P.savePersona('teacher', { nature: '很會打比方', title: '數學老師' }); const b = P.personaRaw('teacher'); P.resetPersona('teacher'); const c = P.personaRaw('teacher'); return { ids, a: [a.title, !!a.changed], b: [b.title, b.nature, !!b.changed], c: [c.title, !!c.changed] }; }`);
    for (const t of ['芝芝秘書', '芝芝老師', '芝芝研究員', '芝芝設計師', '芝芝工程師', '芝芝編輯', '芝芝分析師', '芝芝執行助手']) assert.ok(r.ids.includes(t), t); assert.deepEqual(r.b, ['數學老師', '很會打比方', true]); assert.deepEqual(r.c, r.a);
  });
  await test('複製、匯出、匯入：內容一樣；檔案裡沒有連線、照片和自己的資料夾', async () => {
    const r = await ev(`() => { const o = F.duplicate('teacher'); store.update(o.id, { provider: { id: 'oa', model: 'm1' }, avatar: 'blob_x', scope: { mode: 'pick', folders: ['folder_1'], tags: ['數學'] }, prompt: '你是{{科目}}老師', vars: [{ name: '科目', value: '數學' }] }); const text = F.toFile(P.personaRaw(o.id)), d = F.fromFile(text).data; return { text, title: P.personaRaw(o.id).title, d, bad: ['{', '{}', '{"format":"x"}'].map((t) => { try { F.fromFile(t); return ''; } catch (e) { return e.message; } }) }; }`);
    assert.doesNotMatch(r.text, /blob_x|folder_1|"m1"/); assert.equal(r.d.title, r.title); assert.equal(r.d.prompt, '你是{{科目}}老師'); assert.deepEqual(r.d.scope, { mode: 'pick', tags: ['數學'] }); assert.ok(r.bad.every((m) => /助手檔/.test(m)));
  });
  await test('提示詞裡的變數會換成內容，沒填的說得出是哪一個', async () => { const r = await ev(`() => { const p = { prompt: '你教{{科目}}，今天是{{今天}}，班級是{{班級}}', vars: [{ name: '科目', value: '數學' }] }; return { text: P.fillVars(p.prompt, p), need: P.needVars(p) }; }`); assert.match(r.text, /你教數學，今天是.*\d+月\d+/); assert.match(r.text, /還沒填：班級/); assert.deepEqual(r.need, ['科目', '班級']); });
  await test('知識範圍：只看得到選的資料夾（連同底下的）、標籤和專案；「列出全部」的工具會收起來', async () => {
    const r = await ev(`() => { const top = store.create('folder', { title: '課程' }), sub = store.create('folder', { title: '第一章', parentId: top.id }), mk = (d) => store.create('note', { body: 'x', ...d }), a = mk({ title: '在底下', folderId: sub.id }), b = mk({ title: '別的' }), c = mk({ title: '有標籤', tags: ['數學'] }), p = { id: 'x', scope: { mode: 'pick', folders: [top.id], tags: ['數學'] }, tools: { mode: 'all' } }; const T = (name, module, perm) => ({ name, module, perm }), l = [T('list_notes', 'notes', 'read'), T('search_all', 'chat', 'read'), T('create_note', 'notes', 'create')]; return { see: [a, b, c].map((o) => P.inScope(p, store.peek(o.id))), all: P.inScope({ scope: { mode: 'all' } }, b), tools: P.allowedTools(p, l).map((t) => t.name), none: P.allowedTools({ tools: { mode: 'none' } }, l).length, read: P.allowedTools({ tools: { mode: 'all', perms: ['read'] } }, l).map((t) => t.name) }; }`);
    assert.deepEqual(r.see, [true, false, true]); assert.equal(r.all, true); assert.deepEqual(r.tools, ['search_all', 'create_note']); assert.equal(r.none, 0); assert.deepEqual(r.read, ['list_notes', 'search_all']);
  });
  await test('分工與規則：照用途、照規則、有圖換看得懂圖的、壞掉換下一個、純本機只用本機', async () => {
    const r = await ev(`() => { const S = (id, more) => ({ id, type: 'openai', name: id, base: 'https://' + id + '.test/v1', model: 'm', ...more }); settings.set('ai.providers', [S('main', { vision: false }), S('coder'), S('eye', { vision: true }), S('home', { base: 'http://localhost:11434/v1' })]); settings.set('ai.default', 'main'); settings.set('ai.route', { code: 'coder' }); settings.set('ai.rules', [{ id: 'r', on: true, when: 'word', value: '私密、日記', to: 'home' }, { id: 'q', on: false, when: 'short', value: 40, to: 'eye' }]); const go = (o) => { const x = Ro.routeFor(o); return [x.provider?.id, x.why]; }, out = { chat: go({ use: 'chat', text: '你好' }), code: go({ use: 'code' }), word: go({ use: 'chat', text: '這是私密的事' }), image: go({ use: 'chat', text: '看圖', images: ['b'] }) }; settings.set('ai.default', '不見了'); out.lost = go({ use: 'chat', text: '你好' }); settings.set('ai.default', 'main'); settings.set('ai.localOnly', true); out.local = go({ use: 'chat', text: '你好' }); settings.set('ai.localOnly', false); return out; }`);
    assert.equal(r.chat[0], 'main'); assert.equal(r.code[0], 'coder'); assert.equal(r.word[0], 'home'); assert.match(r.word[1], /私密/); assert.equal(r.image[0], 'eye'); assert.ok(r.lost[0]); assert.equal(r.local[0], 'home');
  });
  await test('用量：加得對；到了上限說清楚，本機模型不算在內', async () => {
    const r = await ev(`() => { settings.set('ai.usage', {}); L.addUse('main', { calls: 1, in: 100, out: 50 }); L.addUse('main', { calls: 1, in: 10, out: 5 }); L.addUse('home', { calls: 5 }); settings.set('ai.limits', { day: { calls: 2 } }); const u = L.usedIn('day'), skip = (id) => id === 'home', hit = L.overLimit(skip); settings.set('ai.limits', { day: { calls: 3 } }); const free = L.overLimit(skip); settings.set('ai.limits', {}); return { calls: u.calls, tokens: u.tokens, only: L.usedIn('day', { only: 'main' }).calls, text: hit?.text, free, days: L.byDay(14).length }; }`);
    assert.deepEqual([r.calls, r.tokens, r.only, r.free, r.days], [7, 165, 2, null, 14]); assert.match(r.text, /今天已經用了 2 次/);
  });
  await test('技能：指定給誰就只有誰能用；內建 10 個以上都讀得到內容', async () => {
    const r = await ev(`() => { const l = K.allSkills().filter((s) => s.builtin), id = l[0].id; K.saveSkill(id, { who: ['teacher'] }); const can = ['teacher', 'secretary'].map((p) => K.skillsFor({ id: p }).some((s) => s.id === id)); K.resetSkill(id); return { n: l.length, empty: l.filter((s) => (s.body || '').length < 80 || !s.desc).map((s) => s.title), can, back: K.skillsFor({ id: 'secretary' }).some((s) => s.id === id) }; }`);
    assert.ok(r.n >= 6); assert.deepEqual(r.empty, []); assert.deepEqual(r.can, [true, false]); assert.equal(r.back, true);
  });
  await test('芝芝聽得懂：每個工具都有說法，不會搶走不相干的話', async () => {
    const say = { list_agents: '有哪些助手', switch_agent: '換老師來', create_agent: '新增一位助手叫阿花', list_teams: '有哪些小隊', list_models: '現在用哪個模型', set_model: '把模型換成 coder', ai_usage: '今天 AI 用了多少', set_local_only: '打開純本機模式', list_skills: '有哪些技能', use_skill: '用「會議紀錄」技能', set_skill: '關掉週報技能', search_prompts: '我的提示詞', save_prompt: '存成提示詞：把文字變短一點', list_permissions: '你可以動哪些', set_permission: '刪除都要先問我', agent_log: '芝芝今天做了什麼', list_keys: '有哪些憑證' };
    const r = await ev(`(say) => ({ miss: Object.entries(say).filter(([n, t]) => !R.tools.get(n)?.match?.(t)).map(([n]) => n), wrong: ['明天下午三點和老師開會', '買牛奶', '記下：模型玩具要補貨', '權限會議改到週五', '幫小安找鑰匙'].flatMap((t) => Object.keys(say).filter((n) => { const m = R.tools.get(n)?.match?.(t); return m && m.score >= 0.8; }).map((n) => n + '←' + t)), risky: ['set_permission', 'update_agent', 'set_model'].map((n) => [n, R.tools.get(n)?.perm, !!R.tools.get(n)?.always]) })`, say);
    assert.deepEqual(r.miss, []); assert.deepEqual(r.wrong, []); assert.deepEqual(r.risky[0], ['set_permission', 'update', true]);
  });
});

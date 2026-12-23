// 小隊真的照順序跑、被退回會改、到上限會停、沒人同意就不做；自訂節點試跑、說得出錯在哪一行、只能連允許的網站。模型用假的，不連外。
import test from 'node:test'; import assert from 'node:assert/strict'; import { withBrowser } from './browser.mjs';

const sse = (l) => l.map((e) => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join(''), d = (delta, fin = null) => ({ choices: [{ index: 0, delta, finish_reason: fin }] });
await withBrowser(async ({ open }) => {
  // 這一頁沒有外殼，跑得快；資料與模型的模組直接載入
  const page = await open({ size: 'desktop', path: '/chizu/DEV.md' }), seen = []; let reviews = 0, call = null, delay = 0, slow = '';
  await page.route('https://mock.test/**', async (r) => {
    const q = r.request(), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h }); if (q.url().endsWith('/models')) return r.fulfill({ status: 200, headers: { ...h, 'content-type': 'application/json' }, body: '{"data":[{"id":"m1"}]}' });
    const b = q.postDataJSON(), role = /負責「(.+?)」/.exec(JSON.stringify(b.messages[0].content))?.[1] || ''; seen.push({ role, tools: (b.tools || []).map((t) => t.function.name), last: JSON.stringify(b.messages.at(-1).content) }); if (delay) await new Promise((ok) => setTimeout(ok, delay));
    const send = (list) => r.fulfill({ status: 200, headers: { ...h, 'content-type': 'text/event-stream' }, body: sse([...list, { choices: [], usage: { prompt_tokens: 80, completion_tokens: 20 } }, '[DONE]']) }).catch(() => {});
    if (call && role === call.role && !call.done) { call.done = true; return send([d({ tool_calls: [{ index: 0, id: 'c1', function: { name: call.name, arguments: JSON.stringify(call.args) } }] }), d({}, 'tool_calls')]); }
    const say = { 規劃: () => '先查再寫', 研究: () => '找到兩篇', 撰寫: () => (reviews ? '第二稿' : '第一稿'), 審查: () => (reviews++ ? '通過' : '退回\n少了結論') }[role]; return send([d({ content: say ? say() : '好的' }), d({}, 'stop')]);
  });
  await page.evaluate(async () => {
    const [{ ready }, { secrets }, P, { settings }] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/core/secrets.mjs'), import('/chizu/ai/providers.mjs'), import('/chizu/core/settings.mjs'), import('/chizu/modules/agents/module.mjs'), import('/chizu/modules/chat/module.mjs')]); await ready; await (await import('/chizu/core/registry.mjs')).moreReady();
    await secrets.set('假金鑰', 'sk-test-1234567890abcdef', { hosts: ['mock.test'] }); P.saveProvider({ id: 'oa', type: 'openai', name: '測試用', base: 'https://mock.test/v1', model: 'm1', secret: '假金鑰', tools: true }); settings.set('ai.default', 'oa'); settings.set('ai.fast', false);
  });
  const reset = (c = null) => { seen.length = 0; reviews = 0; call = c; delay = 0; };
  const run = (roles, more = {}, opt = {}) => page.evaluate(async ([list, m, o]) => { const T = await import('/chizu/ai/team.mjs'), asked = [], ctl = new AbortController(); if (o.stopAfter) setTimeout(() => ctl.abort(), o.stopAfter); const r = await T.runTeam({ title: '測試隊', mode: 'order', perms: T.DEFAULT_PERMS, limits: T.DEFAULT_LIMITS, ...m, roles: list.map((x) => T.makeRole(x)) }, { goal: o.goal || '寫一頁說明', signal: ctl.signal, ...(o.answer === undefined ? {} : { confirm: async (x) => { asked.push(x.title); return o.answer; } }) }); return { ok: r.ok, state: r.state, stopped: r.stopped, error: r.error?.message, text: r.text, calls: r.used.calls, asked, steps: r.steps.map((s) => ({ name: s.name, status: s.status, verdict: s.verdict, round: s.round, did: s.did })) }; }, [roles, more, opt]);

  await test('照順序交棒；審查退回一次，寫的人改好才算完成', async () => {
    reset(); const r = await run(['planner', 'writer', 'reviewer']); assert.equal(r.ok, true); assert.deepEqual(r.steps.map((s) => s.name + (s.verdict === 'back' ? '退回' : '')), ['規劃', '撰寫', '審查退回', '撰寫', '審查']); assert.equal(r.text, '第二稿'); assert.match(seen[3].last, /退回/); assert.match(seen[1].last, /先查再寫/, '下一位要看得到前面的成果');
  });
  await test('到了呼叫次數上限就停，前面做好的留著', async () => { reset(); const r = await run(['planner', 'writer', 'reviewer'], { limits: { calls: 2, minutes: 10, coins: 500, rounds: 1, steps: 8 } }); assert.equal(r.state, 'stopped'); assert.match(r.stopped, /上限/); assert.equal(r.text, '第一稿'); assert.ok(r.calls <= 2); });
  await test('按停止：正在跑的中斷，不會再叫下一位', async () => { reset(); delay = 600; const r = await run(['planner', 'writer', 'reviewer'], {}, { stopAfter: 250 }); assert.equal(r.state, 'stopped'); assert.ok(seen.length <= 1, `停了之後又呼叫 ${seen.length} 次`); });
  await test('隊員拿到的工具不會超過這一隊允許的範圍', async () => {
    reset(); await run(['writer'], { perms: ['read'] }, { goal: '新增一位助手，再看看有哪些助手' }); const perms = await page.evaluate(async (names) => { const { tools } = await import('/chizu/core/registry.mjs'); return names.map((n) => tools.get(n)?.perm).filter(Boolean); }, seen[0].tools); assert.ok(perms.length > 0); assert.ok(perms.every((p) => p === 'read'), perms.join()); reset(); await run(['writer'], { perms: [] }); assert.equal(seen[0].tools.length, 0, '全部關掉就是只能討論');
  });
  await test('要先問的動作：沒有人可以問就當不同意；同意了才做，而且可以復原', async () => {
    const count = () => page.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('persona').length), at = await count(); await page.evaluate(async () => (await import('/chizu/core/settings.mjs')).settings.set('perm.class', { create: 'ask' }));
    reset({ role: '執行', name: 'create_agent', args: { title: '小幫手' } }); await run(['executor'], {}, { goal: '新增一位助手' }); assert.equal(await count(), at); reset({ role: '執行', name: 'create_agent', args: { title: '小幫手' } }); const r = await run(['executor'], {}, { goal: '新增一位助手', answer: true }); assert.equal(r.asked.length, 1); assert.equal(await count(), at + 1); assert.ok(r.steps[0].did[0].undoId);
  });
  await test('交代的內容夾帶金鑰：先停下來，不送給任何模型', async () => { reset(); const r = await run(['guardian', 'writer'], {}, { goal: '用 sk-test-1234567890abcdef 去查資料' }); assert.equal(r.ok, false); assert.match(r.error, /金鑰/); assert.equal(seen.length, 0); });
  await test('純本機模式：外面的模型和 MCP 都不會連出去', async () => {
    reset(); const r = await page.evaluate(async () => { const { settings } = await import('/chizu/core/settings.mjs'), P = await import('/chizu/ai/providers.mjs'); settings.set('ai.localOnly', true); const T = await import('/chizu/ai/team.mjs'), e = await T.runTeam({ title: '隊', mode: 'order', roles: [T.makeRole('writer')] }, { goal: '寫' }).then((x) => x.error?.message || 'ok', (x) => x.message), on = P.localOnly(); settings.set('ai.localOnly', false); return { e, on }; }); assert.equal(r.on, true); assert.notEqual(r.e, 'ok'); assert.equal(seen.length, 0);
  });

  const tryIt = (o, params, opt) => page.evaluate(async ([a, b, c]) => { const { tryCustom } = await import('/chizu/flow/nodes/index.mjs'); return tryCustom(a, b, c); }, [o, params, opt]);
  await test('自訂節點：範例跑得動、輸出對得上', async () => {
    const ex = await page.evaluate(async () => (await import('/chizu/modules/agents/custom-examples.mjs')).EXAMPLES); const find = (t) => ex.find((x) => x.title === t);
    assert.deepEqual((await tryIt(find('算閱讀時間'), { text: '一二三四'.repeat(300), speed: 400 })).output.minutes, 3); assert.deepEqual((await tryIt(find('挑出電話和信箱'), { text: '0912-345-678 a@b.co 0912-345-678' })).output, { phones: ['0912-345-678'], emails: ['a@b.co'], text: '0912-345-678' }); assert.match((await tryIt(find('排成表格'), { rows: [{ 品名: '茶', 價格: 50 }] })).output.table, /\| 茶 \| 50 \|/);
    assert.deepEqual(await page.evaluate(async (l) => { const { checkCustom } = await import('/chizu/flow/nodes/index.mjs'); return l.flatMap((x) => checkCustom(x)); }, ex), []);
  });
  await test('自訂節點：錯在第幾行說得出來，停不下來的會被停掉', async () => {
    const base = { title: '壞的', fields: [], outputs: [{ id: 'a', name: 'A', type: 'text' }], perm: [] }, r = await tryIt({ ...base, code: 'const x = 1;\n\nthrow new Error("沒有資料");' }); assert.equal(r.ok, false); assert.equal(r.error.line, 3); assert.match(r.error.message, /沒有資料/); const loop = await tryIt({ ...base, code: 'while (true) {}', timeoutSeconds: 1 }); assert.equal(loop.ok, false); assert.ok(loop.ms < 8000); slow = loop.error.message;
  });
  await test('自訂節點：跑太久時說得出跑了幾秒', () => assert.match(slow, /秒/));
  await test('自訂節點：沒有允許的網站連不到；用了功能卻沒打開，儲存前就會說', async () => {
    const o = { title: '連網', fields: [], outputs: [{ id: 'a', name: 'A', type: 'text' }], code: "const r = await api.fetch('https://other.test/x'); return { a: r.text };", perm: ['network.request:api.example.com'] }, r = await tryIt(o, {}, { network: true }); assert.equal(r.ok, false); assert.match(r.error.message, /other\.test/); assert.match(await page.evaluate(async (x) => { const { checkCustom } = await import('/chizu/flow/nodes/index.mjs'); return checkCustom({ ...x, perm: [] }).map((b) => b.message).join(); }, o), /還沒有允許任何網站/);
  });
  await test('自訂節點：存好就出現在元件庫，刪掉就不見；別人的檔案只收認得的欄位', async () => {
    const r = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'), R = await import('/chizu/flow/registry.mjs'), N = await import('/chizu/flow/nodes/index.mjs'), { clean } = await import('/chizu/modules/agents/custom-node.mjs'); const c = clean({ title: '外來的', code: 'return { a: 1 };', evil: 1, fields: [{ id: 'x', label: 'X', type: '不存在', onload: 'x' }], outputs: [{ id: 'a', name: 'A', type: 'number' }], perm: ['network.request:api.a.com', 'network.request:*', 'account.all'] }), o = store.create('flownode', c), t = N.customType(o), on = R.nodeType(t)?.name === '外來的'; store.remove(o.id); await new Promise((ok) => setTimeout(ok, 50)); return { c, on, off: R.nodeType(t)?.name !== '外來的', bad: (() => { try { clean({ title: '沒有程式' }); return ''; } catch (e) { return e.message; } })() }; });
    assert.equal(r.on, true); assert.equal(r.off, true); assert.deepEqual(r.c.perm, ['network.request:api.a.com']); assert.equal(r.c.fields[0].type, 'text'); assert.ok(!('evil' in r.c) && !('onload' in r.c.fields[0])); assert.match(r.bad, /沒有程式/);
  });
});

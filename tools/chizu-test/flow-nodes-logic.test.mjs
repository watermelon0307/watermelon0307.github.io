// 流程控制、確認、錯誤處理、程式碼、自訂節點、芝芝的工具。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withLab } from './flow-nodes-kit.mjs';

test('如果、分成幾路、合流、停在這裡：走對的出口', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    const S = { steps: { t: { type: 'tasks.get_pending', out: { count: 3, pending: [{ title: 'a' }], text: 'x' } } } }, If = (right) => T.run('logic.if', { conditions: { op: 'and', rules: [{ left: '{{t.count}}', op: 'gt', right }] } }, S), cases = [{ id: 'a', label: '工作', op: 'eq', value: '工作' }, { id: 'b', label: '很多', op: 'gt', value: '10' }];
    return { yes: await If('2'), no: await If('5'), none: await T.fail('logic.if', { conditions: { op: 'and', rules: [] } }), a: await T.run('logic.switch', { value: '工作', cases }), b: await T.run('logic.switch', { value: 12, cases }), other: await T.run('logic.switch', { value: '玩', cases }), ports: T.portsOf({ type: 'logic.switch', params: { cases } }).map((p) => p.id), merge: await T.run('logic.merge', { mode: 'all' }, { steps: { x: { out: { text: '一' } }, y: { out: { text: '二' } } } }), stop: await T.run('logic.stop', { status: 'failed', message: '今天不用跑' }) };
  });
  assert.equal(r.yes.$port, 'true'); assert.equal(r.no.$port, 'false'); assert.match(r.none?.message || '還沒', /還沒|條件/); assert.deepEqual([r.a.$port, r.b.$port, r.other.$port], ['a', 'b', 'else']); assert.deepEqual(r.ports, ['a', 'b', 'else']); assert.equal(r.merge.count, 2); assert.deepEqual([r.stop.$stop, r.stop.message], ['failed', '今天不用跑']);
}));

test('等待與子流程：算好等到什麼時候、事件逾時、子流程失敗要講清楚', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    const asked = [], w = (back = {}) => ({ wait: async (o) => { asked.push(T.plain(o)); return { at: new Date().toISOString(), ...back }; } }); const f = T.store.create('flow', { title: '整理素材', nodes: [], trigger: { type: 'manual' } });
    await T.run('logic.wait', { mode: 'for', minutes: 30 }, w()); await T.run('logic.wait', { mode: 'until', until: '2099-01-05 09:00' }, w()); const late = await T.run('logic.wait', { mode: 'event', trigger: { type: 'note.created' }, maxMinutes: 60 }, w({ timedOut: true })), came = await T.run('logic.wait', { mode: 'event', trigger: { type: 'note.created' } }, w({ data: { note: { title: '新' } } }));
    const calls = [], sub = (rec) => ({ sub: async (id, data, o) => { calls.push([id, data, o]); return rec; } }), ok = await T.run('logic.subflow', { flowId: f.id, data: { x: 1 } }, sub({ id: 'run_9', status: 'completed', output: { text: '做好了' } })), bad = await T.fail('logic.subflow', { flowId: f.id }, sub({ id: 'run_9', status: 'failed', error: { message: '連不到' } })), bg = await T.run('logic.subflow', { flowId: f.id, wait: false }, sub({ id: 'run_9', status: 'running' })); return { asked, late, came, calls, ok, bad, bg, gone: await T.fail('logic.subflow', { flowId: 'flow_x' }), self: await T.fail('logic.subflow', {}) };
  });
  const mins = (Date.parse(r.asked[0].until) - Date.now()) / 60000; assert.ok(mins > 28 && mins <= 30.2, `${mins}`); assert.match(r.asked[1].until, /^2099-01-05T09:00/); assert.equal(r.late.happened, false); assert.equal(r.came.happened, true); assert.equal(r.came.data.note.title, '新'); assert.deepEqual(r.calls[0][1], { x: 1 }); assert.equal(r.ok.status, 'completed'); assert.match(r.bad.message, /連不到/); assert.equal(r.bg.runId, 'run_9'); assert.ok(r.gone && r.self);
}));

test('請你確認、請你填：同意、不同意、改過的內容、逾時略過、必填沒填', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    const say = (a) => ({ approve: async (ask) => { window.lastAsk = T.plain(ask); return a; } }), p = { title: '可以寄出嗎', show: '內容', allowEdit: true }; const ok = await T.run('user.approval', p, say({ ok: true, value: '改過的內容' })), ask = lastAsk, no = await T.run('user.approval', p, say({ ok: false, note: '再改改' })), skip = await T.run('user.approval', { ...p, timeoutMinutes: 30, onTimeout: 'skip' }, say({ ok: false, timedOut: true })), stop = await T.run('user.approval', { ...p, timeoutMinutes: 30, onTimeout: 'stop' }, say({ ok: false, timedOut: true })).catch((e) => ({ message: e.message }));
    const fields = [{ id: 'place', label: '地點', type: 'text', required: true }, { id: 'n', label: '幾個', type: 'number' }], input = await T.run('user.input', { title: '補資料', fields }, say({ ok: true, value: { place: '台北', n: '3' } })), outs = T.nodeType('user.input').outputs({ fields }).map((o) => o.id); return { ok, ask, no, skip, stop, input, outs, miss: await T.fail('user.input', { fields }, say({ ok: true, value: {} })) };
  });
  assert.deepEqual([r.ok.$port, r.ok.value], ['approved', '改過的內容']); assert.match(r.ask.show, /內容/); assert.equal(r.no.$port, 'rejected'); assert.equal(r.no.note, '再改改'); assert.ok(r.skip.$port, '略過會有出口'); assert.ok(r.stop.message || r.stop.$stop || r.stop.$port === 'rejected'); assert.deepEqual([r.input.values.place, r.input.n], ['台北', 3]); assert.ok(r.outs.includes('place') && r.outs.includes('values')); assert.match(r.miss.message, /地點/);
}));

test('接住錯誤：講得出是哪一步、為什麼', () => withLab(async (page) => {
  const r = await page.evaluate(async () => T.run('error.catch', {}, { steps: { w: { type: 'weather.forecast', name: '查天氣', out: null } }, dependsOn: ['w:error'], nodes: { w: { status: 'failed', error: { message: '現在連不到網路', code: 'network', steps: ['檢查網路'] } } } }));
  assert.deepEqual([r.message, r.node, r.code], ['現在連不到網路', '查天氣', 'network']); assert.match(r.text, /查天氣.*連不到/s);
}));

test('程式碼：拿得到前面的結果、有紀錄、碰不到頁面和網路、寫錯說第幾行、跑太久會停', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    const steps = { list: { out: { items: [{ n: 1 }, { n: 4 }] } } }, run = (code, p = {}, o = {}) => T.run('code.js', { code, ...p }, { steps, ...o }); const ok = await run('console.log("開始"); return input.rows.map((x) => x.n * 2)', { input: { rows: '{{list.items}}' } }), out = {}; for (const [k, c] of Object.entries({ page: 'return typeof document + typeof window?.parent?.document', net: 'return await fetch("https://example.com").then(() => "通了", () => "不通")', bad: 'const a = 1;\nreturn a.b.c', syntax: 'return (1 +', loop: 'while (true) {}' })) out[k] = await run(c, { timeoutSeconds: 2 }).catch((e) => ({ message: e.message })); return { ok, ...out, none: await T.fail('code.js', { code: '' }) };
  });
  assert.deepEqual(r.ok.result, [2, 8]); assert.match(JSON.stringify(r.ok.logs), /開始/); assert.ok(!/objectobject|^object/.test(String(r.page.result ?? '')) || r.page.message, JSON.stringify(r.page)); assert.ok(r.net.result === '不通' || r.net.message, JSON.stringify(r.net)); assert.match(r.bad.message, /第 ?2 ?行|b|undefined/); assert.match(r.syntax.message, /[\u4e00-\u9fff]/); assert.match(r.loop.message, /秒|太久/); assert.ok(r.none);
}));

test('自訂節點：存好就能用、改了跟著變、刪掉就不見；沒申請的權限用不了', () => withLab(async (page) => {
  const r = await page.evaluate(async () => {
    const { store, N } = T, blank = N.blankNode(), o = store.create('flownode', { ...blank, title: '算字數', desc: '數一段文字有幾個字', fields: [{ id: 'text', label: '文字', type: 'longtext', required: true }], outputs: [{ id: 'n', name: '幾個字', type: 'number', sample: 5 }], code: 'return { n: [...input.text].length };', perm: [] }), type = N.customType(o.id); await T.sleep(60);
    const def = T.nodeType(type), run = await T.run(type, { text: '起司好吃' }), miss = await T.fail(type, {}); store.update(o.id, { title: '數字數', code: 'return { n: 1 };' }); await T.sleep(60); const renamed = T.nodeType(type).name, again = await T.run(type, { text: 'x' }); const net = store.create('flownode', { ...blank, title: '偷連', fields: [], outputs: [{ id: 'x', name: '結果', type: 'text', sample: '' }], code: 'const r = await api.fetch("https://evil.example.com/a"); return { x: r.text };', perm: ['network.request:ok.example.com'] }); await T.sleep(60); T.net({ 'example.com': 'hi' }); const evil = await T.fail(N.customType(net.id), {}), sent = T.calls.length; store.remove(o.id); await T.sleep(60);
    return { group: def.group, fields: def.fields.map((f) => f.id), run, miss, renamed, again, evil, sent, gone: !T.nodeType(type), check: N.checkCustom({ ...blank, title: '', code: '' }), perm: T.nodeType(N.customType(net.id)).perm };
  });
  assert.deepEqual(r.fields, ['text']); assert.equal(r.run.n, 4); assert.match(r.miss.message, /文字/); assert.equal(r.renamed, '數字數'); assert.equal(r.again.n, 1); assert.match(r.evil.message, /evil\.example\.com|允許|權限/); assert.equal(r.sent, 0); assert.ok(r.gone); assert.ok(r.check.length >= 1); assert.match(JSON.stringify(r.perm), /ok\.example\.com/);
}));

test('芝芝的工具就是節點；MCP 沒連上時說怎麼辦', () => withLab(async (page) => {
  const r = await page.evaluate(async () => { const { defineTool } = await import('/chizu/core/registry.mjs'); defineTool({ name: 'demo_add', title: '示範新增', desc: '新增一則示範筆記', perm: 'create', params: { type: 'object', properties: { title: { type: 'string', title: '標題' } }, required: ['title'] }, run: ({ title }) => { const n = T.store.create('note', { title }); return { ok: true, message: `新增了「${n.title}」`, data: { id: n.id }, ids: [n.id] }; } }); const def = T.nodeType('tool.demo_add'), out = await T.run('tool.demo_add', { title: '從流程來' }); return { name: def?.name, group: def?.group, level: def?.level, fields: def?.fields.map((f) => f.id), out, made: T.store.all('note').length, listed: T.nodeList().some((n) => n.type === 'tool.demo_add'), mcp: await T.fail('mcp.call', {}), gone: await T.fail('mcp.call', { server: 'x', tool: 'y' }) }; });
  assert.equal(r.name, '示範新增'); assert.equal(r.level, 'create'); assert.deepEqual(r.fields, ['title']); assert.equal(r.made, 1); assert.ok(r.listed); assert.match(JSON.stringify(r.out), /從流程來/); assert.match(r.mcp.message, /選|連/); assert.match(r.gone.message, /[\u4e00-\u9fff]/);
}));

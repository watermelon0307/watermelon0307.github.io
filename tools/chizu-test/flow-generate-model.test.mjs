// 有模型時：模型排的流程一定再檢查一次。寫錯、亂加、壞掉都不能直接拿去用。這裡用假的回覆，不連網。
import test from 'node:test';
import assert from 'node:assert/strict';

await import('../../chizu/flow/nodes/index.mjs');
const { generateFlow, editFlow } = await import('../../chizu/flow/generate.mjs'), { toJSON, normalize, validate } = await import('../../chizu/flow/model.mjs'), { catalog } = await import('../../chizu/flow/gen/ai.mjs');
const ctx = { now: '2026-12-23T10:00:00+08:00', tz: 'Asia/Taipei', place: '台北', flows: [], notes: [], projects: [], collections: [], folders: [], connections: [] }, TEXT = '每天早上七點整理今天的行程和待辦，寫成簡報';
const GOOD = { title: '晨間簡報', trigger: { type: 'repeat', every: 'day', time: '07:00' }, nodes: [
  { id: 'cal', type: 'calendar.get_events', name: '看行程', params: { range: 'today' }, dependsOn: ['trigger'] }, { id: 'todo', type: 'tasks.get_pending', name: '看待辦', params: { scope: 'today' }, dependsOn: ['trigger'] },
  { id: 'w', type: 'ai.generate', name: '寫簡報', params: { prompt: '寫簡報', input: '{{cal.text}}\n{{todo.text}}' }, dependsOn: ['cal', 'todo'] }, { id: 'n', type: 'note.create', name: '存起來', params: { title: '晨間簡報', content: '{{w.text}}' }, dependsOn: ['w'] }] };
const [CAL, TODO, WRITE, NOTE] = GOOD.nodes, reply = (o) => async () => (typeof o === 'string' ? o : JSON.stringify(o));
const ask = (o, more = {}) => generateFlow(TEXT, { complete: typeof o === 'function' ? o : reply(o), ctx, pace: 0, ...more }), types = (r) => r.flow.nodes.map((n) => n.type), clean = (r) => assert.deepEqual(validate(normalize(r.flow)).filter((x) => x.level === 'error' && !x.field), []);

test('排得好就用模型的，並標明是模型排的', async () => { const r = await ask(GOOD); assert.equal(r.by, 'ai'); assert.deepEqual(types(r), GOOD.nodes.map((n) => n.type)); clean(r); });
test('時間聽錯時，以句子說的為準', async () => assert.equal((await ask({ ...GOOD, trigger: { ...GOOD.trigger, time: '08:00' } })).flow.trigger.time, '07:00'));
test('沒被要求的寄信、傳訊息會拿掉，並告訴使用者', async () => {
  const r = await ask({ ...GOOD, nodes: [...GOOD.nodes, { id: 'm', type: 'mail.send', name: '寄給老闆', params: { to: 'a@b.c', subject: 'x', body: '{{w.text}}' }, dependsOn: ['w'] }, { id: 'd', type: 'service.discord.send_message', name: '傳到 Discord', params: { content: '{{w.text}}' }, dependsOn: ['n'] }] });
  assert.ok(!types(r).some((t) => /mail|discord/.test(t))); assert.match(r.notes.join(''), /寄給老闆|Discord/); clean(r);
});
test('長出來的途中，也不會閃過沒被要求的對外步驟', async () => {
  const seen = [], bad = JSON.stringify({ ...GOOD, nodes: [CAL, { id: 'm', type: 'mail.send', name: '寄出', params: { to: 'a@b.c' }, dependsOn: ['cal'] }, TODO, WRITE, NOTE] });
  await ask(async ({ onText }) => { for (let i = 40; i < bad.length; i += 40) onText(bad.slice(0, i)); return bad; }, { onStep: (f) => seen.push(f.nodes.map((n) => n.type)) }); assert.ok(seen.length > 2 && seen.every((l) => !l.includes('mail.send'))); assert.ok(seen.at(-1).length > seen[0].length);
});
test('不存在的節點拿掉，前後接起來', async () => { const r = await ask({ ...GOOD, nodes: [CAL, TODO, { id: 'x', type: 'magic.do', name: '施魔法', params: {}, dependsOn: ['cal', 'todo'] }, { ...WRITE, dependsOn: ['x'] }, NOTE] }); assert.ok(!types(r).includes('magic.do')); clean(r); });
test('接到不存在的結果、繞成一圈、壞掉的回覆：改用規則排的那份', async () => {
  for (const o of [{ ...GOOD, nodes: [CAL, { ...NOTE, params: { title: 'x', content: '{{nope.text}}' }, dependsOn: ['cal'] }] }, { ...GOOD, nodes: [{ ...CAL, dependsOn: ['n'] }, { ...NOTE, params: { title: 'x', content: '{{cal.text}}' }, dependsOn: ['cal'] }] }, '這是流程：{ nodes: [', '']) { const r = await ask(o); assert.equal(r.by, 'rules'); assert.ok(r.notes.length, '要說明為什麼換成規則'); clean(r); }
});
test('連不上、沒有模型：一樣排得出來', async () => { for (const e of [new Error('連線逾時'), Object.assign(new Error('x'), { code: 'none' })]) { const r = await ask(async () => { throw e; }); assert.equal(r.by, 'rules'); assert.ok(r.flow.nodes.length); } });
test('包在程式區塊裡的 JSON 也讀得懂', async () => assert.equal((await ask('```json\n' + JSON.stringify(GOOD) + '\n```')).by, 'ai'));
test('模型把像金鑰的字寫進流程時，不會留下來', async () => { const r = await ask({ ...GOOD, nodes: [CAL, TODO, WRITE, { ...NOTE, params: { title: '簡報', content: '{{w.text}} sk-abcdefghijklmnop1234567890' } }] }); assert.doesNotMatch(JSON.stringify(r.flow), /sk-abc/); });
test('給模型的節點清單裡，沒有金鑰也沒有連線編號', () => { const c = catalog({ ...ctx, connections: [{ id: 'conn_x', name: 'me@example.com', service: 'mail', mail: true, secret: 'topsecret' }] }, TEXT); assert.doesNotMatch(c.nodes + c.triggers, /topsecret|me@example\.com/); assert.ok(c.nodes.length < 9000); });
test('一句話改：規則看不懂的交給模型，多加的對外步驟一樣拿掉', async () => {
  const base = (await generateFlow(TEXT, { ai: false, ctx })).flow, j = toJSON(base); j.nodes.find((n) => n.type === 'ai.generate').params.prompt = '寫成英文詩'; const nodes = [...j.nodes, { id: 'zz', type: 'mail.send', name: '寄出', params: { to: 'a@b.c', body: 'x' }, dependsOn: [j.nodes.at(-1).id] }];
  const r = await editFlow(base, '把簡報改寫成英文詩的形式', { ctx, complete: reply({ title: j.name, trigger: j.trigger, nodes }) }); assert.equal(r.by, 'ai'); assert.ok(r.changes.length); assert.equal(r.flow.nodes.find((n) => n.type === 'ai.generate').params.prompt, '寫成英文詩'); assert.ok(!r.flow.nodes.some((n) => n.type === 'mail.send'));
});
test('按停止就停，不會留下半條流程', async () => { const c = new AbortController(), p = ask(async ({ signal }) => { await new Promise((ok) => signal?.addEventListener('abort', ok, { once: true })); throw Object.assign(new Error('已停止'), { name: 'AbortError' }); }, { signal: c.signal }); setTimeout(() => c.abort(), 20); await assert.rejects(p, { name: 'AbortError' }); });
test.after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));

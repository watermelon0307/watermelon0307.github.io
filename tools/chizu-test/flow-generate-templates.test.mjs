// 模板：每一個都要能做出來、檢查沒有錯；沒填的空只會是「還沒設定」，不會是接錯線或用到不存在的東西。
import test from 'node:test';
import assert from 'node:assert/strict';
import { linkTools } from '../../chizu/flow/registry.mjs';

const { TEMPLATES, SHELVES, findTemplate } = await import('../../chizu/flow/templates/index.mjs');
const { normalize, validate, toJSON, fromJSON } = await import('../../chizu/flow/model.mjs');
await import('../../chizu/flow/nodes/index.mjs');
const { describeTrigger } = await import('../../chizu/flow/triggers.mjs'), { estimate } = await import('../../chizu/flow/cost.mjs'), { explainFlow } = await import('../../chizu/flow/gen/explain.mjs');
// 假期模式用到工作室的兩個工具，購物整理用到廚房的兩個；測試裡只要它們存在
const tool = (name, props, perm = 'update') => ({ name, title: name, desc: name, perm, params: { type: 'object', properties: props, required: props.workflow ? ['workflow'] : [] }, run: async () => ({}) }), which = { workflow: { type: 'string' } }, fake = [tool('pause_workflow', which), tool('enable_workflow', which), tool('merge_shopping', {}), tool('shopping_list', { from_menu: { type: 'boolean' } }, 'read')];
linkTools({ list: () => fake, get: (n) => fake.find((t) => t.name === n) });

// 檢查會看連線在不在、有沒有允許這一步要做的事，所以放一個什麼都允許的
const { settings } = await import('../../chizu/core/settings.mjs'); settings.set('connect.list', [{ id: 'conn_1', service: 'webdav', name: '測試用', allow: ['read', 'create', 'update', 'delete', 'external', 'share'] }]);

const SAMPLE = { text: '範例', connection: 'conn_1', place: '台北', project: 'project_1', folder: 'folder_1', collection: 'collection_1', object: 'object_1', file: 'blob_1', date: '2026-12-30', multi: ['a', 'b'], tags: ['甲/乙'], toggle: true, select: 'device', time: '08:00', number: 3, duration: 30 };
const fillAll = (t) => Object.fromEntries(t.vars.map((v) => [v.id, v.default !== undefined && v.type !== 'toggle' ? v.default : v.id === 'url' ? 'https://example.com/feed' : v.id === 'repo' ? 'octocat/hello' : SAMPLE[v.type]]));
const errors = (f) => validate(normalize(f)).filter((x) => x.level === 'error');

test('規格的六十套都在，八個官方排最前面', () => {
  const nos = TEMPLATES.map((t) => t.no).filter(Boolean).sort((a, b) => a - b); assert.deepEqual(nos, Array.from({ length: 60 }, (_, i) => i + 1));
  assert.deepEqual(TEMPLATES.slice(0, 8).map((t) => t.title), ['早安芝芝', '晚安芝芝', '知識花園', '影音魔法', '起司保險箱', '學習工坊', '開發助手', '靈感收集器']); assert.ok(TEMPLATES.slice(0, 8).every((t) => t.official)); assert.equal(TEMPLATES.filter((t) => t.official).length, 8);
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, TEMPLATES.length); assert.ok(TEMPLATES.every((t) => SHELVES.some((s) => s.id === t.group) && t.title && t.sub && t.desc && t.icon));
});
test('填好空格之後，每一個都沒有錯誤', () => {
  const bad = TEMPLATES.flatMap((t) => errors(t.make(fillAll(t))).map((e) => `${t.title} ${e.node}：${e.text}`)); assert.deepEqual(bad, []);
});
test('什麼都沒填也做得出來，缺的只有要使用者填的', () => {
  const bad = TEMPLATES.flatMap((t) => errors(t.make()).filter((e) => !e.field).map((e) => `${t.title} ${e.node}：${e.text}`)); assert.deepEqual(bad, []);
});
test('缺的每一項都有對應的空格可以填', () => {
  for (const t of TEMPLATES) if (errors(t.make()).length) assert.ok(t.vars.some((v) => v.required && (v.default === undefined || v.default === false || v.default === '')), `${t.title} 少了必填的空格`);
});
test('都有步驟名稱、觸發說明、費用估算和白話說明', () => {
  for (const t of TEMPLATES) { const f = t.make(fillAll(t)); assert.ok(f.nodes.every((n) => n.name && n.x != null), t.title); assert.ok(describeTrigger(f.trigger), t.title); assert.ok(Number.isFinite(estimate(f).perRun[0]), t.title); assert.ok(explainFlow(f).length > 8, t.title); }
});
test('匯出再匯入，流程不會變', () => { for (const t of TEMPLATES) { const f = t.make(fillAll(t)), back = fromJSON(toJSON(f)).flow; assert.deepEqual(back.nodes.map((n) => [n.id, n.type, n.dependsOn]), f.nodes.map((n) => [n.id, n.type, n.dependsOn]), t.title); assert.deepEqual(errors(back), [], t.title); } });
test('變數真的會改到流程', () => {
  const f = findTemplate('good-morning').make({ time: '06:15', place: '高雄', aloud: true }); assert.equal(f.trigger.time, '06:15'); assert.equal(f.nodes.find((n) => n.type === 'weather.forecast').params.place, '高雄'); assert.equal(f.nodes.find((n) => n.type === 'notification.send').params.channel, 'voice');
  assert.deepEqual(findTemplate('weekly-plan').make({ day: '3' }).trigger.days, [3]);
});
test('會送到外面、會改到資料的模板，預設先確認；流程裡沒有金鑰', () => {
  for (const t of TEMPLATES) { const f = t.make(fillAll(t)); if (f.nodes.some((n) => /^service\.(?!.*\.(list|read))/.test(n.type) || /^(note\.(tag|append)|record\.save)/.test(n.type))) assert.notEqual(f.executionMode, 'auto', t.title); assert.ok(!/(\bsk-[\w-]{8}|ghp_|password)/i.test(JSON.stringify(f)), t.title); }
});
test('需要什麼：連線、AI 標得出來，不用連線的真的不用', () => {
  assert.ok(findTemplate('github-daily').needs.some((x) => x.kind === 'conn' && x.id === 'github')); assert.ok(findTemplate('transcribe').needs.some((x) => x.kind === 'ai')); assert.deepEqual(findTemplate('homework').needs, []); assert.deepEqual(findTemplate('local-snapshot').needs, []);
});
test.after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));

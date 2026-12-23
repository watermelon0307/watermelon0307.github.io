// 只留在這台裝置：應用標了 onlyHere，它的資料庫、紀錄、流程都不同步；改回來接著上次的地方合在一起
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryFiles, newRepo, Device } from './sync-kit.mjs';
import { rulesOf, staysHere } from '../../chizu/sync/parts.mjs';
import { modelFor, modeOf } from '../../chizu/genesis/brain.mjs';
import { saveProvider, takesHeat, providers } from '../../chizu/ai/providers.mjs';
import { settings } from '../../chizu/core/settings.mjs';
import { systemPrompt } from '../../chizu/ai/context.mjs';

const rules = rulesOf({});
async function pair() { const files = memoryFiles(), clock = { t: Date.UTC(2026, 4, 1) }; await newRepo(files); const a = new Device('手機', { files, clock, rules }), b = new Device('平板', { files, clock, rules }); return { a, b, settle: async () => { await a.sync(); await b.sync(); await a.sync(); await b.sync(); } }; }
const seed = (d) => { d.add('app', 'app_1', { title: '日記本', tables: { t: 'collection_1' } }); d.add('collection', 'collection_1', { title: '日記', appId: 'app_1' }); d.add('record', 'record_1', { title: '第一天', collectionId: 'collection_1' }); d.add('flow', 'flow_1', { title: '每天提醒', appId: 'app_1' }); d.add('note', 'note_1', { title: '別的筆記' }); };

test('紀錄、資料庫、流程、衝突卡都跟著應用；單獨一則筆記也能標', () => {
  const all = new Map([['app_1', { id: 'app_1', kind: 'app', onlyHere: true }], ['collection_1', { id: 'collection_1', kind: 'collection', appId: 'app_1' }], ['record_1', { id: 'record_1', kind: 'record', collectionId: 'collection_1' }]]), get = (id) => all.get(id) || null;
  for (const o of [...all.values(), { id: 'flow_1', kind: 'flow', appId: 'app_1' }, { id: 'conflict_1', kind: 'conflict', objectKind: 'record', objectId: 'record_1' }, { id: 'note_1', kind: 'note', onlyHere: true }]) assert.equal(staysHere(o, get), true, o.id);
  assert.equal(staysHere({ id: 'note_2', kind: 'note' }, get), false); assert.equal(rules.wants({ id: 'record_9', kind: 'record', collectionId: 'collection_1' }, get), false, '別台傳來的新紀錄也不收');
});
test('換成只留在這台：之後的修改不出去、別台的不進來，別的內容照常', async () => {
  const { a, b, settle } = await pair(); seed(a); await settle(); assert.equal(b.get('record_1').title, '第一天');
  a.edit('app_1', { onlyHere: true }); a.edit('record_1', { title: '手機偷偷改的' }); a.add('record', 'record_2', { title: '只在手機', collectionId: 'collection_1' }); a.edit('note_1', { title: '筆記改了' }); b.edit('record_1', { title: '平板改的' }); b.add('record', 'record_3', { title: '平板新增', collectionId: 'collection_1' });
  await settle(); assert.equal(b.get('record_1').title, '平板改的'); assert.equal(b.get('record_2'), undefined); assert.equal(b.get('app_1').onlyHere, undefined); assert.equal(b.get('note_1').title, '筆記改了');
  assert.equal(a.get('record_1').title, '手機偷偷改的'); assert.equal(a.get('record_3'), undefined); assert.equal(a.conflicts().length + b.conflicts().length, 0);
  a.edit('app_1', { onlyHere: undefined }); a.db.get('app_1').onlyHere = undefined; await settle();                       // 換回一起同步
  assert.equal(b.get('record_2').title, '只在手機'); assert.equal(a.get('record_3').title, '平板新增'); assert.equal(a.get('record_1').title, b.get('record_1').title); assert.equal(a.conflicts().length, 1, '同一處兩邊都改：列出來讓人挑');
});
test('只留在這台時永久刪掉：別台的還在，也不會又跑回來', async () => {
  const { a, b, settle } = await pair(); seed(a); await settle(); a.edit('app_1', { onlyHere: true }); await a.sync(); for (const id of ['app_1', 'collection_1', 'record_1', 'flow_1']) a.destroy(id);
  b.edit('record_1', { title: '平板繼續寫' }); b.add('record', 'record_4', { title: '平板新增', collectionId: 'collection_1' }); await settle(); assert.equal(b.get('record_1').title, '平板繼續寫'); for (const id of ['app_1', 'record_1', 'record_4']) assert.equal(a.get(id), undefined, id);
});
test('一開始就只留在這台：從來沒有放出去過', async () => { const { a, b, settle } = await pair(); seed(a); a.edit('app_1', { onlyHere: true }); await settle(); assert.deepEqual([...b.db.keys()], ['note_1']); });

test('每個應用自己選模型：指定的不能用時不會偷偷換別家；芝芝選會避開不會用工具的', () => {
  saveProvider({ id: 'fast', type: 'openai', name: '快的', base: 'https://a.example/v1', model: 'm1', tools: false, tested: { ms: 200 } }); saveProvider({ id: 'home', type: 'openai', name: '家裡的', base: 'http://localhost:11434/v1', model: 'm2', tools: true }); settings.set('ai.default', 'fast');
  assert.equal(modeOf(null), 'auto'); assert.equal(modelFor(null, { tools: true }).provider.id, 'home'); assert.match(modelFor(null, { tools: true }).why, /會查資料/); assert.equal(modelFor({ mode: 'site' }, { tools: true }).provider.id, 'fast');
  const own = modelFor({ mode: 'pick', provider: 'home', model: 'm3', modelSpec: { vision: true }, heat: 0.2 }); assert.deepEqual([own.provider.model, own.provider.vision, own.heat], ['m3', true, 0.2]);
  const gone = modelFor({ mode: 'pick', provider: 'nope' }); assert.equal(gone.provider, null); assert.match(gone.trouble, /拿掉/);
});
test('創意程度只給收得下的服務；助手預設不帶自我介紹和記憶', () => {
  assert.equal(takesHeat({ type: 'openai', model: 'a' }), true); assert.equal(takesHeat({ type: 'openai', model: 'a', effort: 'high' }), false); assert.equal(takesHeat({ type: 'openai', model: 'a', noHeat: ['a'] }), false); assert.equal(takesHeat({ type: 'anthropic', model: 'a' }), false); assert.ok(providers().length);
  settings.set('ai.about', '我住在海邊'); settings.set('ai.memory', [{ text: '不吃香菜' }]); const p = { id: 'x', title: '收藏助手', prompt: '只管收藏', tools: { mode: 'pick', modules: [], names: [] } };
  const quiet = systemPrompt({ ...p, about: false }), open = systemPrompt({ ...p, about: true }); assert.ok(!/海邊|香菜/.test(quiet)); assert.ok(/海邊/.test(open) && /香菜/.test(open));
});

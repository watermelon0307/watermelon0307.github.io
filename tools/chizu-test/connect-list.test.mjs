// 第三方連接：連線清單。金鑰不能外流、沒允許的不能做、中斷要乾淨、要說得出誰在用
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { fake } from './connect-fake.mjs';
import * as cn from '../../chizu/connect/index.mjs';
import { secrets } from '../../chizu/core/secrets.mjs';
import { settings } from '../../chizu/core/settings.mjs';
import { store } from '../../chizu/core/store.mjs';
import { nodeType, nodeList } from '../../chizu/flow/registry.mjs';

const s = await fake(({ path, method, headers, json }) => (headers.authorization !== 'Bearer key-1234567890' ? { status: 401, body: {} } : path === '/v1/me' ? { body: { name: '小明' } } : { status: method === 'POST' ? 201 : 200, body: { method, path, json } }));
after(() => s.close());
const config = { url: s.url + '/v1', auth: 'bearer', test: '/me' }, make = (o) => cn.addConnection('http', { config, secrets: { key: 'key-1234567890' }, ...o });

test('測不過就不會存；測過才存，而且設定裡看不到金鑰', async () => {
  const e = await make({ secrets: { key: '錯的金鑰-000' } }).catch((x) => x); assert.equal(e.code, 'auth'); assert.equal(cn.connections.value.length, 0);
  const c = await make({ name: '我的服務' }); assert.equal(cn.connection(c.id).name, '我的服務'); assert.deepEqual(c.allow, ['read']); assert.equal(c.status.ok, true);
  assert.doesNotMatch(JSON.stringify(settings.peek('connect.list')), /key-1234567890/); assert.doesNotMatch(JSON.stringify(settings.all?.() ?? ''), /key-1234567890/);
  const [kept] = (await secrets.list()).filter((x) => Object.values(c.secrets).includes(x.name)); assert.deepEqual(kept.hosts, ['127.0.0.1']); assert.equal(kept.tail, '7890');
  await assert.rejects(secrets.use(kept.name, 'evil.example.com'), /沒有允許/);
});
test('沒打開的權限就是不能做，打開之後才可以', async () => {
  const [c] = cn.connections.value; const e = await cn.runAction(c.id, 'send', { path: '/items', body: { a: 1 } }).catch((x) => x); assert.equal(e.code, 'denied'); assert.match(e.steps[0], /打開「傳送」/); assert.ok(!s.hits.some((h) => h.method === 'POST'), '不能先送出去才說沒權限');
  await cn.updateConnection(c.id, { allow: ['read', 'external'] }); const r = await cn.runAction(c.id, 'send', { path: '/items', body: '{"標題":"買牛奶"}' }); assert.equal(r.status, 201); assert.equal(r.data.json.標題, '買牛奶'); assert.ok(cn.connection(c.id).usedAt);
});
test('自訂請求只能送到連線的那個主機，金鑰不會被帶到別的地方', async () => {
  const [c] = cn.connections.value; assert.equal((await cn.requestWith(c.id, { url: '/v1x?a=1' })).data.path, '/v1/v1x');
  const e = await cn.requestWith(c.id, { url: 'https://evil.example.com/steal' }).then(() => null, (x) => x); assert.equal(e.code, 'denied'); assert.match(e.message, /只能連到/);
});
test('流程節點：每個動作都登錄了；只連一個時不用選；兩個時要選；沒連會說去哪裡連', async () => {
  const t = nodeType('service.http.get'); assert.equal(t.fields[0].type, 'connection'); assert.equal(t.fields[0].service, 'http'); assert.equal(t.perm, 'service.http.read'); assert.ok(nodeList({ withTools: false }).filter((n) => n.type.startsWith('service.')).length > 60);
  assert.equal(nodeType('service.github.create_issue').perm, 'service.github.create'); assert.equal(nodeType('service.telegram.send_message').once, true); assert.match(cn.permName('service.github.create'), /GitHub：/);
  const ctx = (params) => ({ params, signal: undefined, log() {}, progress() {} }); assert.equal((await t.run(ctx({ path: '/a' }))).data.path, '/v1/a');
  const two = await make({ name: '第二個' }); await assert.rejects(t.run(ctx({ path: '/a' })), (e) => e.code === 'setup' && /還沒選/.test(e.message)); assert.equal((await t.run(ctx({ connection: two.id, path: '/b' }))).data.path, '/v1/b');
  await assert.rejects(nodeType('service.github.list_issues').run(ctx({})), (e) => /還沒連接 GitHub/.test(e.message) && e.steps.length > 0); await cn.dropConnection(two.id); await assert.rejects(t.run(ctx({ connection: two.id })), (e) => e.code === 'missing');
});
test('誰在用：流程、觸發器、沒寫明連線的，還有備份', async () => {
  const [c] = cn.connections.value; store.create('flow', { title: '每天抓資料', enabled: true, nodes: [{ id: 'a', name: '讀取', type: 'service.http.get', params: { connection: c.id } }, { id: 'b', type: 'ai.generate', params: {} }] }); store.create('flow', { title: '沒寫明', enabled: false, nodes: [{ id: 'x', type: 'service.http.get', params: {} }] }); store.create('flow', { title: '無關', nodes: [{ id: 'x', type: 'note.create', params: {} }] });
  const off = cn.onUses((id) => (id === c.id ? [{ id: 'backup', title: '每日備份', route: '#/sync' }] : [])); assert.deepEqual(cn.usesOf(c.id).map((f) => f.title).sort(), ['每天抓資料', '每日備份', '沒寫明'].sort()); assert.deepEqual(cn.usesOf(c.id).find((f) => f.title === '每天抓資料').steps, ['讀取']); off();
});
test('中斷連線：金鑰一起刪掉，並回報哪些流程受影響', async () => {
  const [c] = cn.connections.value, names = Object.values(c.secrets), { flows } = await cn.dropConnection(c.id); assert.equal(flows.length, 2); assert.equal(cn.connection(c.id), null); for (const n of names) assert.equal(await secrets.has(n), false);
  assert.throws(() => cn.filesOf(c.id), (e) => e.code === 'missing' && e.steps.length > 0);
});
test('同時存金鑰和用金鑰，不會互相蓋掉', async () => {
  await secrets.set('並行 a', 'aaaaaaaaaa'); await Promise.all([secrets.use('並行 a'), secrets.set('並行 b', 'bbbbbbbbbb'), secrets.use('並行 a'), secrets.set('並行 c', 'cccccccccc')]);
  assert.deepEqual((await secrets.list()).map((x) => x.name).filter((n) => n.startsWith('並行')), ['並行 a', '並行 b', '並行 c']);
});
test('一開始只給讀取；用途就是傳訊息的才先打開傳送，會改東西的一律要自己打開', () => {
  for (const x of cn.serviceList()) { const allow = cn.defaultAllow(x); assert.ok(!allow.some((l) => ['create', 'update', 'delete', 'share'].includes(l)), x.id); if (allow.includes('external')) assert.ok(['ntfy', 'telegram', 'discord', 'flomo'].includes(x.id), x.id); }
});
test('每個服務都說清楚：能不能直接連、怎麼拿金鑰、出錯怎麼辦', () => {
  const ids = cn.serviceList().map((x) => x.id); for (const id of ['webdav', 'github', 'gcal', 'gmail', 'gdrive', 'notion', 'obsidian', 'flomo', 'memos', 'discord', 'telegram', 'homeassistant', 'rss', 's3', 'ollama', 'mcp', 'http', 'folder', 'dropbox', 'onedrive', 'caldav', 'ntfy']) assert.ok(ids.includes(id), id);
  for (const x of cn.serviceList()) { assert.ok(x.desc && (x.why || x.auth.type === 'none' || cn.reachOf(x).id === 'direct'), x.id); assert.ok(cn.reachOf(x).label, x.id); assert.ok(x.page || x.auth.help.length, `${x.id} 沒有設定步驟`); assert.ok(cn.GROUPS.some((g) => g.id === x.group), x.id); for (const a of x.actions) { assert.ok(a.outputs.length, a.id); assert.ok(a.outputs.every((o) => 'sample' in o), `${x.id}.${a.id} 少了範例`); if (a.level !== 'read') assert.ok(a.preview, `${x.id}.${a.id} 執行前沒有預覽`); } }
});

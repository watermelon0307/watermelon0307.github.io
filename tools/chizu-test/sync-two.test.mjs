// 兩台裝置、兩個不同的資料庫、同一個 WebDAV：交錯改、離線、同改一處、刪改相撞、中途斷線。東西不會不見，兩台最後一樣。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { davServer, memoryFiles, newRepo, Device, para, pic } from './sync-kit.mjs';
import { addConnection, filesOf } from '../../chizu/connect/index.mjs';

const dav = await davServer(), c = await addConnection('webdav', { config: { kind: 'other', url: dav.url + '/dav', user: 'a', folder: '' }, secrets: { password: 'b' }, allow: ['read', 'update', 'delete'] });
after(() => dav.close());
let turn = 0;
async function pair(opts = {}) {
  const real = filesOf(c.id), dir = `第${++turn}組/`, files = { list: (p, o) => real.list(dir + p, o).then((l) => l.map((f) => ({ ...f, path: f.path.slice(dir.length) }))), get: (p, o) => real.get(dir + p, o), put: (p, d, o) => real.put(dir + p, d, o), remove: (p, o) => real.remove(dir + p, o) };
  await newRepo(files); const clock = { t: Date.UTC(2026, 4, 1) }, a = new Device('手機', { files, clock, ...opts }), b = new Device('平板', { files, clock, ...opts });
  return { a, b, files, dir, settle: async () => { await a.sync(); await b.sync(); await a.sync(); await b.sync(); } };
}
const alike = (a, b) => assert.equal(a.look(), b.look(), '兩台的內容要一樣');

test('第一台放上去，第二台拿得到；兩邊各自新增、交錯改，最後一樣', async () => {
  const { a, b, settle } = await pair();
  a.add('note', 'n1', { title: '買菜', blocks: [para('b_1', '牛奶')] }); a.add('task', 't1', { title: '洗碗', status: 'todo' }); a.file(pic(1), '一張圖'); a.edit('n1', { cover: pic(1) });
  await a.sync(); await b.sync(); alike(a, b); assert.equal(await b.blobs.get(pic(1)).blob.text(), '一張圖');
  b.edit('t1', { status: 'done' }); a.edit('n1', { title: '買菜清單' }); b.add('note', 'n2', { title: '平板寫的' }); a.edit('t1', { priority: 'high' });
  await settle(); alike(a, b); assert.equal(a.get('t1').status, 'done'); assert.equal(b.get('t1').priority, 'high'); assert.equal(b.get('n1').title, '買菜清單'); assert.equal(a.get('n2').title, '平板寫的'); assert.equal(a.conflicts().length, 0);
});
test('沒有改過東西時幾乎不傳：一次列出、一次讀編號，什麼都不上傳', async () => {
  const { a, b, settle } = await pair(); a.add('note', 'n1', { title: '一' }); await settle(); await settle(); dav.reset();
  const r = await a.sync(); assert.deepEqual([r.pushed, r.pulled], [0, 0]); assert.equal(dav.count.put, 0); assert.ok(dav.count.get <= 1 && dav.count.list <= 1, JSON.stringify(dav.count)); await b.sync(); assert.equal(dav.count.put, 0);
});
test('離線時各改各的：同一則筆記改不同段，自動合在一起', async () => {
  const { a, b, settle } = await pair(); a.add('note', 'n1', { title: '計畫', blocks: [para('b_1', '第一段'), para('b_2', '第二段'), para('b_3', '第三段')] }); await settle();
  a.edit('n1', (o) => ({ ...o, blocks: [para('b_1', '第一段，手機補了一句'), o.blocks[1], o.blocks[2]] })); b.edit('n1', (o) => ({ ...o, blocks: [o.blocks[0], o.blocks[1], para('b_3', '第三段，平板補了一句'), para('b_4', '平板加的第四段')] }));
  await settle(); alike(a, b); const s = JSON.stringify(a.get('n1').blocks); for (const w of ['手機補了一句', '平板補了一句', '平板加的第四段']) assert.ok(s.includes(w), w); assert.equal(a.conflicts().length, 0);
});
test('同一處兩邊都改：兩份都留著，列進衝突，兩台看到同一個衝突', async () => {
  const { a, b, settle } = await pair(); a.add('note', 'n1', { title: '原本的標題', blocks: [para('b_1', '早上九點集合')] }); a.add('task', 't1', { title: '交報告', due: '2026-05-10' }); await settle();
  a.edit('n1', { title: '手機改的標題', blocks: [para('b_1', '早上八點集合')] }); a.edit('t1', { due: '2026-05-11' }); b.edit('n1', { title: '平板改的標題', blocks: [para('b_1', '早上十點集合')] }); b.edit('t1', { due: '2026-05-12' });
  await settle(); alike(a, b); const list = a.conflicts(); assert.ok(list.length >= 2, '至少標題和日期'); const all = JSON.stringify(list); for (const w of ['手機改的標題', '平板改的標題', '2026-05-11', '2026-05-12']) assert.ok(all.includes(w), w);
  const body = JSON.stringify(a.get('n1').blocks) + all; assert.ok(body.includes('早上八點集合') && body.includes('早上十點集合'));
  const due = list.find((x) => x.path === 'due'); assert.deepEqual([due.a.device, due.b.device].sort(), ['平板', '手機']); assert.equal(due.objectId, 't1');
  a.trash(due.id); await settle(); assert.ok(!b.conflicts().some((x) => x.id === due.id), '在一台處理好，另一台也消失'); alike(a, b);
});
test('一台刪除、另一台同時改：保留修改，並記下來；沒撞到的刪除照樣同步', async () => {
  const { a, b, settle } = await pair(); a.add('note', 'n1', { title: '會被刪' }); a.add('note', 'n2', { title: '單純刪掉' }); a.add('note', 'n3', { title: '永久刪除' }); a.add('note', 'n4', { title: '永久刪除但另一台在改' }); await settle();
  a.trash('n1'); a.trash('n2'); b.edit('n1', { title: '平板還在寫' }); await settle(); alike(a, b);
  assert.equal(a.get('n1').deletedAt, null); assert.equal(a.get('n1').title, '平板還在寫'); assert.ok(b.get('n2').deletedAt); assert.ok(a.conflicts().some((x) => x.path === 'deletedAt' && x.objectId === 'n1'));
  a.destroy('n3'); a.destroy('n4'); b.edit('n4', { title: '還在寫' }); await settle(); alike(a, b); assert.equal(b.get('n3'), undefined); assert.equal(a.get('n4').title, '還在寫');
});
test('放到一半斷線：接著做就好，不會少、不會重複', async () => {
  const { a, b, settle } = await pair(); for (let i = 0; i < 30; i++) a.add('note', 'n' + i, { title: '第 ' + i }); a.file(pic(1), 'x'.repeat(5000)); a.edit('n0', { cover: pic(1) }); await settle(); let tries = 0;
  for (const k of [1, 2, 3, 4, 5, 6, 8]) {
    a.edit('n1', { title: '改第 ' + k + ' 次' }); a.add('note', `m${k}`, { title: '新的 ' + k }); a.file(pic('G' + k), 'y'.repeat(k * 100)); a.edit(`m${k}`, { cover: pic('G' + k) }); let left = k; dav.cut = (h) => h.method !== 'PROPFIND' && --left < 0;
    await a.sync().then(() => {}, () => { tries++; }); dav.cut = null; await a.sync(); await b.sync(); alike(a, b); assert.equal(b.get('n1').title, `改第 ${k} 次`); assert.ok(b.blobs.has(pic('G' + k)), '附件也要到');
  }
  assert.ok(tries >= 5, '真的有斷過'); assert.equal(b.db.size, 30 + 7); assert.equal(a.conflicts().length, 0);
});
test('第一次放就斷線、第一次拿就斷線，也接得下去', async () => {
  const { a, b } = await pair(); for (let i = 0; i < 5; i++) a.add(['note', 'task', 'event', 'habit', 'project'][i], 'x' + i, { title: '東西 ' + i });
  for (let k = 0; k < 8; k++) { let left = k; dav.cut = () => --left < 0; await a.sync().catch(() => {}); } dav.cut = null; await a.sync();
  for (let k = 0; k < 6; k++) { let left = k; dav.cut = () => --left < 0; await b.sync().catch(() => {}); } dav.cut = null; await b.sync(); alike(a, b); assert.equal(b.db.size, 5);
});
test('兩台本來就各有東西，沒有共同的上一版：合在一起，不一樣的列衝突，都不會不見', async () => {
  const { a, b, settle } = await pair(); const t = { createdAt: '2026-05-01T09:00:00+08:00' };
  a.add('note', 'n1', { title: '一樣的', ...t }); b.add('note', 'n1', { title: '一樣的', ...t }); a.add('note', 'n2', { title: '手機版本', ...t }); b.add('note', 'n2', { title: '平板版本', ...t }); a.add('note', 'na', { title: '只有手機' }); b.add('note', 'nb', { title: '只有平板' });
  await settle(); alike(a, b); assert.ok(a.get('nb') && b.get('na')); const l = a.conflicts(); assert.equal(l.length, 1); assert.deepEqual([l[0].a.value, l[0].b.value].sort(), ['平板版本', '手機版本'].sort());
});
test('這台的資料庫壞掉、東西不見：補回來，不會把「不見」當成刪除傳出去', async () => {
  const { a, b, settle } = await pair(); for (let i = 0; i < 6; i++) a.add('note', 'n' + i, { title: '第 ' + i }); await settle();
  b.db.clear(); const r = await b.sync(); assert.equal(r.healed, 6); await settle(); alike(a, b); assert.equal(a.db.size, 6);
});
test('整台複製到新裝置（同一個代號）：認得出來，換新的代號，兩邊不互相蓋', async () => {
  const { a, b, settle } = await pair(); a.add('note', 'n1', { title: '一' }); await settle();
  const twin = new Device('新手機', { files: a.files, clock: a.clock }); twin.db = structuredClone(a.db); twin.kept = structuredClone(a.kept);
  a.edit('n1', { title: '舊手機改' }); await a.sync(); twin.add('note', 'n2', { title: '新手機寫的' }); await twin.sync(); await settle(); await twin.sync(); alike(a, twin); alike(a, b); assert.equal(a.get('n2').title, '新手機寫的'); assert.equal(twin.get('n1').title, '舊手機改');
});
test('用一陣子：定期合併成新的底稿、清掉舊的變更檔；很久沒開的那台回來，兩邊都不少', async () => {
  const map = new Map(), files = memoryFiles(map); await newRepo(files); const clock = { t: Date.UTC(2026, 0, 1) }, a = new Device('手機', { files, clock, canDelete: true }), b = new Device('平板', { files, clock, canDelete: true });
  for (let i = 0; i < 20; i++) a.add('note', 'n' + i, { title: '第 ' + i, blocks: [para('b_' + i, '內容')] }); await a.sync(); await b.sync(); b.edit('n3', { title: '平板離線時改的' }); b.add('note', 'late', { title: '平板離線時寫的' }); b.trash('n5');
  for (let d = 0; d < 70; d++) { clock.t += 86400000; a.edit('n' + (d % 3), { title: '第 ' + d + ' 天' }); a.add('task', 't' + d, { title: '第 ' + d + ' 天的事' }); if (d === 30) a.edit('n5', { title: '手機後來改過' }); await a.sync({ point: true }); }
  const points = new Set([...map.keys()].filter((p) => p.includes('/底稿/')).map((p) => p.split('/')[2])), changes = [...map.keys()].filter((p) => p.includes('/變更/')).length; assert.ok(points.size > 7 && points.size < 25, `留了 ${points.size} 份底稿`); assert.ok(changes < 30, `剩 ${changes} 個變更檔`);
  await b.sync(); await a.sync(); await b.sync(); alike(a, b); assert.equal(a.get('n3').title, '平板離線時改的'); assert.equal(a.get('late').title, '平板離線時寫的'); assert.equal(b.db.size - b.conflicts().length, 20 + 70 + 1); assert.equal(a.get('n5').deletedAt, null);
});
test('兩台同時第一次放：都沒看到對方，也不會有一邊被蓋掉', async () => {
  const { a, b, settle } = await pair(); const t = { createdAt: '2026-05-01T09:00:00+08:00' }; a.add('note', 'n1', { title: '手機版本', ...t }); a.add('note', 'na', { title: '只有手機' }); b.add('note', 'n1', { title: '平板版本', ...t }); b.add('note', 'nb', { title: '只有平板' });
  dav.cut = (h) => h.method === 'PUT' && h.path.includes('/裝置/'); await assert.rejects(a.sync()); dav.cut = null; await b.sync(); await settle(); alike(a, b); const all = JSON.stringify([...a.db.values()]); for (const w of ['手機版本', '平板版本', '只有手機', '只有平板']) assert.ok(all.includes(w), w); assert.equal(a.conflicts().length, 1);
});
test('存放處少了一個變更檔：那一台會自動補一份完整的，不會有人退回舊內容', async () => {
  const { a, b, dir, settle } = await pair(); a.add('note', 'n1', { title: '一' }); a.add('note', 'n2', { title: '二' }); await settle(); a.edit('n1', { title: '一改' }); await a.sync(); a.edit('n2', { title: '二改' }); await a.sync();
  const lost = dav.paths().filter((p) => p.includes(dir.slice(0, -1)) && p.includes('/變更/')).sort()[0]; dav.nodes.delete(lost); const r = await b.sync(); assert.equal(r.gap?.device, '手機'); assert.equal(b.get('n2').title, '二'); await a.sync(); const r2 = await b.sync(); assert.ok(!r2.gap); alike(a, b); assert.equal(b.get('n1').title, '一改'); assert.equal(b.get('n2').title, '二改');
});

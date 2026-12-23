// 真的接上連線層的三種放法：Obsidian 資料夾（單向、雙向）、看得懂的檔案、同步地點的檢查與還原。
import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { davServer } from './sync-kit.mjs';
import { addConnection } from '../../chizu/connect/index.mjs';
import { store, ready } from '../../chizu/core/store.mjs';
import { blobs } from '../../chizu/core/blobs.mjs';
import { defineCoreKinds } from '../../chizu/core/kinds.mjs';
import { defineKind } from '../../chizu/core/registry.mjs';
import { addPlace, setPlace, syncPlace, place, dropPlace, checkPlace, repairPlace, restorePoints, openPoint, compare, restore } from '../../chizu/sync/index.mjs';
import { releaseBrake } from '../../chizu/sync/vault.mjs';
await ready; defineCoreKinds(); defineKind({ kind: 'conflict', name: '衝突', linkable: false });

const dav = await davServer(); after(() => dav.close()); let n = 0;
const connect = async () => { const folder = `庫${++n}`; dav.nodes.set('/dav/' + folder, null); return { conn: await addConnection('webdav', { name: 'NAS', config: { kind: 'other', url: dav.url + '/dav', user: 'a', folder }, secrets: { password: 'b' } }), at: `/dav/${folder}/` }; };
const put = (p, s) => { for (let d = p; (d = d.slice(0, d.lastIndexOf('/'))).length > 4; ) if (!dav.nodes.has(d)) dav.nodes.set(d, null); dav.nodes.set(p, Buffer.from(s)); }, read = (p) => dav.nodes.get(p)?.toString('utf8'), note = (title, content, more) => store.create('note', { title, blocks: [{ id: 'b_' + title.length + 'aaaaaaa', type: 'paragraph', content }], ...more }), ok = async (id) => { const r = await syncPlace(id); assert.ok(r.ok, JSON.stringify(r.error)); return r; };
beforeEach(() => store.destroy(store.everything().concat(store.everything({ trash: true })).map((o) => o.id)));

test('Obsidian 單向：寫過去、改名跟著搬、在那邊改過的不蓋掉，自己的檔案不碰', async () => {
  const { conn, at } = await connect(); put(at + '自己的.md', '別動我'); const f = store.create('folder', { title: '日記' }), pic = await blobs.put(new Blob(['PNG'], { type: 'image/png' }), { name: 'a.png' }), a = note('五月', '找 [[小安]]', { folderId: f.id }), b = note('小安', '朋友', { cover: null }); store.update(a.id, (o) => ({ ...o, blocks: [...o.blocks, { id: 'b_imgimgim', type: 'image', blobId: pic, caption: '', w: 100 }] })); note('上鎖', '祕密', { secret: true });
  const { place: p } = await addPlace({ connId: conn.id, how: 'vault' }); await ok(p.id); assert.match(read(at + '芝芝/日記/五月.md'), /\[\[小安\]\]/); assert.ok(dav.nodes.has(at + '芝芝/附件/a.png')); assert.ok(!dav.paths().some((x) => x.includes('上鎖'))); dav.reset(); assert.equal((await ok(p.id)).pushed, 0); assert.equal(dav.count.put, 0);
  store.update(b.id, { title: '小安安' }); put(at + '芝芝/日記/五月.md', '在 Obsidian 改的'); store.update(a.id, { title: '五月', tags: ['x'] }); const r = await ok(p.id); assert.ok(read(at + '芝芝/小安安.md') && !read(at + '芝芝/小安.md')); assert.equal(read(at + '芝芝/日記/五月.md'), '在 Obsidian 改的'); assert.deepEqual(r.notes.edited, ['日記/五月.md']); assert.equal(read(at + '自己的.md'), '別動我'); await dropPlace(p.id);
});
test('Obsidian 雙向：那邊改的、新增的、搬家的、刪掉的都收進來；兩邊都改列衝突', async () => {
  const { conn, at } = await connect(), a = note('甲', '一'), b = note('乙', '二'), c = note('丙', '三'), d = note('丁', '四'), { place: p } = await addPlace({ connId: conn.id, how: 'vault', twoWay: true }); await ok(p.id); const V = at + '芝芝/';
  put(V + '甲.md', '# 甲\n\n在那邊改的\n'); put(V + '新的/戊.md', '看 [[甲]] ![[圖.png]]\n'); put(V + '新的/圖.png', 'PNG2'); put(V + '沒用到.pdf', 'PDF'); const text = read(V + '乙.md'); dav.nodes.delete(V + '乙.md'); put(V + '搬家/乙.md', text); dav.nodes.delete(V + '丙.md'); put(V + '丁.md', '那邊的丁\n'); store.update(d.id, { blocks: [{ id: 'b_dddddddd', type: 'paragraph', content: '這邊的丁' }] });
  const r = await ok(p.id); assert.ok(JSON.stringify(store.get(a.id).blocks).includes('在那邊改的')); const e = store.all('note').find((x) => x.title === '戊'); assert.ok(e && e.links.some((l) => l.to === a.id)); assert.equal(store.get(e.folderId).title, '新的'); assert.equal(store.get(store.get(b.id).folderId).title, '搬家'); assert.equal(store.all('note').filter((x) => x.title === '乙').length, 1); assert.ok(store.get(c.id).deletedAt);
  assert.equal(r.conflicts, 1); const x = store.all('conflict')[0]; assert.equal(x.objectId, d.id); assert.ok(JSON.stringify(x.a).includes('這邊的丁') && JSON.stringify(x.b).includes('那邊的丁')); assert.equal(read(V + '丁.md'), '那邊的丁\n', '還沒決定前，兩邊都不動'); assert.ok(dav.nodes.has(V + '沒用到.pdf'), '那邊的檔案不刪');
  dav.reset(); await ok(p.id); assert.equal(store.all('conflict').length, 1, '再跑一次不會多'); store.update(d.id, { blocks: x.b.value }); await store.destroy([x.id]); await ok(p.id); assert.match(read(V + '丁.md'), /那邊的丁/);
  for (let i = 0; i < 12; i++) note('一批' + i, '字' + i); await ok(p.id); for (const k of [...dav.nodes.keys()]) if (k.includes('/一批')) dav.nodes.delete(k); const stop = await syncPlace(p.id); assert.equal(stop.error.code, 'brake'); assert.equal(store.all('note').filter((x) => x.title.startsWith('一批')).length, 12); await releaseBrake(p.id, 'back'); await ok(p.id); assert.equal(store.all('note').filter((x) => x.title.startsWith('一批')).length, 12); assert.ok(read(V + '一批3.md')); await dropPlace(p.id);
});
test('看得懂的檔案：Markdown 與 JSON，沒改過的不送；檢查找得出少掉的並補回去', async () => {
  const { conn, at } = await connect(); note('甲', '一'); store.create('task', { title: '洗碗' }); const { place: p } = await addPlace({ connId: conn.id, how: 'files' }); await ok(p.id); assert.match(read(at + '芝芝備份/筆記/甲.md'), /一/); assert.match(read(at + '芝芝備份/資料/task.json'), /洗碗/); dav.reset(); await ok(p.id); assert.equal(dav.count.put, 0);
  assert.equal((await checkPlace(p.id)).ok, true); dav.nodes.delete(at + '芝芝備份/筆記/甲.md'); const c = await checkPlace(p.id); assert.deepEqual([c.ok, c.bad[0].name], [false, '甲.md']); assert.ok((await repairPlace(p.id)).ok); assert.ok(read(at + '芝芝備份/筆記/甲.md')); await dropPlace(p.id);
});
test('同步地點：加密、檢查讀得回來、附件壞掉補得回去、從還原點救回刪掉的', async () => {
  const { conn, at } = await connect(), pic = await blobs.put(new Blob(['貓的照片'], { type: 'image/png' }), { name: '貓.png' }), a = note('重要', '一', { cover: pic }), { place: p, code } = await addPlace({ connId: conn.id, pass: '冰箱裡有起司喔' }); assert.ok(code); await ok(p.id); assert.ok(place(p.id).status.count === 1 && place(p.id).status.files === 1); assert.ok(!dav.paths().some((x) => x.startsWith(at) && read(x).includes('重要')));
  assert.equal((await checkPlace(p.id)).ok, true); const key = dav.paths().find((x) => x.startsWith(at) && x.includes('/附件/')); dav.nodes.set(key, Buffer.from('壞掉')); const c = await checkPlace(p.id); assert.deepEqual([c.ok, c.bad[0].name], [false, '貓.png']); assert.ok((await repairPlace(p.id)).ok); assert.equal((await checkPlace(p.id)).ok, true);
  // 完整的一份壞了：檢查找得到、從這台補得回去；放到一半的不會出現在可以回去的時間裡
  const { stateOf } = await import('../../chizu/sync/local.mjs'), last = `${at}芝芝同步/底稿/${(await stateOf(p.id).load()).meta.base.id}/1`; assert.ok(dav.nodes.get(last)); dav.nodes.set(last, Buffer.from('壞掉')); const c2 = await checkPlace(p.id); assert.equal(c2.ok, false); assert.match(c2.bad[0].name, /完整的一份/); assert.ok((await repairPlace(p.id)).ok); assert.equal((await checkPlace(p.id)).ok, true);
  const half = last.split('/').slice(0, -1).join('/').replace(/.$/, (x) => (x === 'q' ? 'w' : 'q')); dav.nodes.set(half, null); dav.nodes.set(half + '/1', Buffer.from('一半')); assert.ok(!(await restorePoints({ only: p.id })).points.some((x) => half.endsWith(x.id))); dav.nodes.delete(half + '/1'); dav.nodes.delete(half);
  const { points } = await restorePoints({ only: p.id }), first = points.filter((x) => x.id !== 'now').at(-1); assert.ok(first); await store.destroy([a.id]); await blobs.remove(pic); await ok(p.id); const pack = await openPoint(first), d = compare(pack); assert.equal(d.missing[0].title, '重要'); const r = await restore(pack); assert.deepEqual([r.back, r.files], [1, 1]); assert.equal(await (await blobs.get(pic)).blob.text(), '貓的照片'); assert.ok((await restorePoints({ only: 'device' })).points.some((x) => x.label === '還原之前'));
  await ok(p.id); assert.ok(store.get(a.id) && !store.get(a.id).deletedAt, '救回來的不會又被同步刪掉');
  // 整個資料夾不見：不會自己重放，要人決定
  for (const k of [...dav.nodes.keys()]) if (k.startsWith(at + '芝芝同步')) dav.nodes.delete(k); store.update(a.id, { title: '重要二' }); const g = await syncPlace(p.id); assert.equal(g.error.code, 'gone'); await setPlace(p.id, {}); const { restartPlace } = await import('../../chizu/sync/index.mjs'); assert.ok((await restartPlace(p.id)).ok); assert.equal((await checkPlace(p.id)).ok, true); await dropPlace(p.id);
});

// 存放的地方壞掉、少檔案、放到一半沒有下文：不會整個停住，也不會把好的內容退回舊的。
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryFiles, newRepo, Device, para } from './sync-kit.mjs';

const DAY = 86400000, alike = (a, b) => assert.equal(a.look(), b.look(), '兩台的內容要一樣'), broken = Buffer.from('壞掉');
async function make() { const map = new Map(), files = memoryFiles(map); await newRepo(files); const clock = { t: Date.UTC(2026, 0, 1) }; return { map, files, clock, dev: (name) => new Device(name, { files, clock, canDelete: true }) }; }
const at = (map, part) => [...map.keys()].filter((p) => p.includes(`/${part}/`)).sort(), bases = (map) => [...new Set(at(map, '底稿').map((p) => p.split('/')[2]))];

test('最新的完整一份壞了：新裝置往前找一份讀得出來的，接上後來的改動，並重放一份好的', async () => {
  const { map, dev } = await make(), a = dev('手機'), b = dev('平板'); a.add('note', 'n1', { title: '一' }); await a.sync(); await b.sync(); a.edit('n1', { title: '一改' }); a.add('note', 'n2', { title: '二' }); await a.sync({ point: true });
  assert.equal(bases(map).length, 2); map.set(`芝芝同步/底稿/${bases(map).at(-1)}/1`, broken); const c = dev('電腦'); await c.sync(); assert.equal(c.get('n1').title, '一改'); assert.equal(c.get('n2').title, '二'); assert.equal(bases(map).length, 3);
  await b.sync(); await a.sync(); const d = dev('新的'); await d.sync(); alike(a, d); alike(a, b); assert.equal(a.conflicts().length, 0);
});
test('只有一份而且壞了：新裝置說得清楚、什麼都不動；還有內容的那台會再放一份好的', async () => {
  const { map, clock, dev } = await make(), a = dev('手機'), b = dev('平板'); a.add('note', 'n1', { title: '一' }); await a.sync(); map.set(`芝芝同步/底稿/${bases(map)[0]}/1`, broken); b.add('note', 'b1', { title: '平板自己的' });
  await assert.rejects(b.sync(), (e) => e.code === 'broken' && e.steps.length > 0); assert.equal(b.db.size, 1); clock.t += DAY; a.edit('n1', { title: '一改' }); await a.sync(); await b.sync(); await a.sync(); alike(a, b); assert.equal(b.db.size, 2);
});
test('裝置的小卡只寫了一半：別台照常同步，自己下次會補好', async () => {
  const { map, dev } = await make(), a = dev('手機'), b = dev('平板'); a.add('note', 'n1', { title: '一' }); await a.sync(); await b.sync(); map.set('芝芝同步/裝置/' + a.kept.meta.dev, broken);
  b.add('note', 'n2', { title: '二' }); await b.sync(); a.add('note', 'n3', { title: '三' }); await a.sync(); await b.sync(); await a.sync(); alike(a, b); assert.equal(a.db.size, 3);
});
test('一個變更檔不見、那台又兩個多星期沒開：別台先往前走；它回來時，自己改過的不會被退回舊的', async () => {
  const { map, clock, dev } = await make(), a = dev('手機'), b = dev('平板'), c = dev('電腦'); a.add('note', 'n1', { title: '舊標題', blocks: [para('b_1', '原本的')] }); a.add('note', 'n2', { title: '二' }); await a.sync(); await b.sync();
  a.edit('n1', { title: '手機改過', blocks: [para('b_1', '原本的，手機補了很多')] }); await a.sync(); await c.sync(); map.delete(at(map, '變更').at(-1)); assert.equal((await b.sync()).gap.device, '手機');
  clock.t += 15 * DAY; b.edit('n2', { title: '平板改過' }); await b.sync(); clock.t += DAY; b.add('note', 'n3', { title: '三' }); const r = await b.sync({ point: true }); assert.ok(!r.gap && r.point, '先往前走');
  for (const x of [a, c]) { await x.sync(); const s = JSON.stringify([...x.db.values()]); for (const w of ['手機改過', '手機補了很多', '平板改過', '三']) assert.ok(s.includes(w), `${x.name} 少了「${w}」`); }
  for (let i = 0; i < 2; i++) for (const x of [a, b, c]) await x.sync(); alike(a, b); alike(a, c); assert.ok(JSON.stringify([...b.db.values()]).includes('手機補了很多'));
});
test('完整的一份放到一半，隔很久才回來：那些檔案被清掉了也沒關係，會從頭放一份', async () => {
  const { map, files, clock, dev } = await make(), a = dev('手機'), b = dev('平板'); a.add('note', 'n1', { title: '一' }); a.add('task', 't1', { title: '事' }); await a.sync(); await b.sync(); clock.t += DAY; a.edit('t1', { title: '事改' }); const put = files.put; let cut = 0;
  files.put = (p, d) => { if (p.includes('/底稿/') && p.endsWith('/2')) { cut++; throw Object.assign(new Error('斷線'), { code: 'offline' }); } return put(p, d); }; await assert.rejects(a.sync({ point: true })); files.put = put; assert.equal(cut, 1); const half = bases(map).at(-1); assert.ok(!map.has(`芝芝同步/還原點/${half}`));
  for (let i = 0; i < 9; i++) { clock.t += DAY; b.add('note', 'd' + i, { title: '第 ' + i }); await b.sync({ point: true }); } assert.ok(!bases(map).includes(half), '放到一半的清掉了'); a.edit('t1', { title: '事又改' }); await a.sync({ point: true }); await b.sync();
  for (const id of bases(map)) assert.ok(map.has(`芝芝同步/還原點/${id}`)); const d = dev('新的'); await d.sync(); alike(a, d); alike(a, b); assert.equal(d.get('t1').title, '事又改');
});

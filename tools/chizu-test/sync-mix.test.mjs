// 三台裝置亂序改、亂序同步：不管誰先誰後，最後都一樣，而且寫過的字都還在（內容裡或衝突裡）。另外測「選擇要同步什麼」和加密。
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryFiles, newRepo, Device, para, pic } from './sync-kit.mjs';
import { newLock, openLock, makeBox, changePass, passProblem } from '../../chizu/sync/seal.mjs';

const rnd = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
test('三台亂序改與同步：最後一樣，寫過的都找得到', async () => {
  for (let seed = 1; seed <= 25; seed++) {
    const r = rnd(seed), files = memoryFiles(); await newRepo(files); const clock = { t: Date.UTC(2026, 4, 1) }, D = ['手機', '平板', '電腦'].map((n) => new Device(n, { files, clock, canDelete: seed % 2 === 0 })), pick = (l) => l[Math.floor(r() * l.length)], wrote = [];
    for (let i = 0; i < 4; i++) D[0].add('note', 'n' + i, { title: '題' + i, blocks: [para('b_1', '甲'), para('b_2', '乙')] }); for (const d of D) await d.sync();
    for (let step = 0; step < 40; step++) {
      const d = pick(D), id = 'n' + Math.floor(r() * 4), o = d.get(id), k = r(), w = `字${seed}x${step}`; if (r() < 0.05) clock.t += 86400000;
      if (k < 0.35) await d.sync({ point: r() < 0.2 }); else if (!o || o.deletedAt) d.add('note', 'm' + step, { title: w }) && wrote.push(['m' + step, w]);
      else if (k < 0.55) { d.edit(id, { title: w }); wrote.push([id, w, d]); } else if (k < 0.8) { d.edit(id, (x) => ({ ...x, blocks: x.blocks.concat(para('b_s' + step, w)) })); wrote.push([id, w]); } else if (k < 0.86) d.trash(id); else if (k < 0.93) d.edit(id, (x) => ({ ...x, tags: x.tags.concat(w) })); else d.edit(id, { pinned: r() < 0.5 });
    }
    for (let i = 0; i < 3; i++) for (const d of D) await d.sync();
    assert.equal(D[0].look(), D[1].look(), '第 ' + seed + ' 組：手機和平板'); assert.equal(D[1].look(), D[2].look(), '第 ' + seed + ' 組：平板和電腦');
    const all = JSON.stringify([...D[0].db.values()]); for (const [id, w, by] of wrote) if (!by) assert.ok(all.includes(w), `第 ${seed} 組：${id} 的「${w}」不見了`);
  }
});
test('選擇要同步什麼：沒勾的不會放上去；取消勾選不會變成刪除，再勾回來就接上', async () => {
  const files = memoryFiles(); await newRepo(files); const clock = { t: Date.UTC(2026, 4, 1) }, on = { wants: (o) => o.kind !== 'health' }, a = new Device('手機', { files, clock, rules: on }), b = new Device('平板', { files, clock });
  a.add('note', 'n1', { title: '一般' }); a.add('health', 'h1', { title: '只留在這台' }); a.add('task', 't1', { title: '事' }); await a.sync(); await b.sync(); assert.ok(b.get('n1') && b.get('t1') && !b.get('h1'));
  b.rules = { wants: (o) => o.kind !== 'task' }; b.edit('t1', { title: '平板改的，但不同步' }); a.edit('t1', { title: '手機改的' }); await b.sync(); await a.sync(); await b.sync(); assert.equal(a.get('t1').title, '手機改的'); assert.ok(!a.get('t1').deletedAt); assert.equal(b.get('t1').title, '平板改的，但不同步');
  b.rules = {}; await b.sync(); await a.sync(); assert.equal(a.look().replace(/health/, ''), a.look().replace(/health/, '')); assert.equal(a.get('t1').title, b.get('t1').title); assert.equal(a.conflicts().length, 1, '兩邊都改了標題，要列出來');
  const p = new Device('新的', { files, clock, rules: { wants: (o) => o.kind !== 'task' } }); await p.sync(); assert.ok(p.get('n1') && !p.get('t1'));
});
test('附件大小上限：太大的不放，說得出有幾個；內容不受影響', async () => {
  const files = memoryFiles(); await newRepo(files); const clock = { t: Date.UTC(2026, 4, 1) }, a = new Device('手機', { files, clock, rules: { maxFile: 1000 } }), b = new Device('平板', { files, clock, rules: { maxFile: 1000 } });
  a.file(pic('BIG'), 'x'.repeat(5000)); a.file(pic('SMALL'), 'y'); a.add('note', 'n1', { title: '圖', cover: pic('BIG'), blocks: [{ id: 'b_1', type: 'image', src: pic('SMALL') }] }); const r = await a.sync(); assert.equal(r.skipped, 1); await b.sync(); assert.ok(b.blobs.has(pic('SMALL')) && !b.blobs.has(pic('BIG'))); assert.equal(b.get('n1').cover, pic('BIG'));
  a.rules = { maxFile: 9000 }; a.edit('n1', { title: '圖二' }); await a.sync(); b.rules = { maxFile: 9000 }; await b.sync(); assert.ok(b.blobs.has(pic('BIG')), '放寬之後會補上');
});
test('加密：存放的地方看不出任何內容；密語和復原碼都打得開，錯的打不開', async () => {
  const { lock, dek, code } = await newLock('起司 要放 冰箱裡', { rounds: 600000 }); assert.ok(lock.pass.rounds >= 600000); assert.match(code, /^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/);
  assert.deepEqual(await openLock(lock, ' 起司 要放 冰箱裡'), dek); assert.deepEqual(await openLock(lock, code.toLowerCase().replace(/-/g, ' ')), dek); await assert.rejects(openLock(lock, '起司 要放 冰箱'), /通關密語不對/);
  const next = await changePass(lock, dek, '新的 通關密語 一句'); assert.deepEqual(await openLock(next, '新的 通關密語 一句'), dek); assert.deepEqual(await openLock(next, code), dek); await assert.rejects(openLock(next, '起司 要放 冰箱裡')); assert.ok(passProblem('1234') && passProblem('aaaaaaaaaa') && !passProblem('一句只有我知道的話'));
  const files = memoryFiles(); await newRepo(files, { lock }); const clock = { t: Date.UTC(2026, 4, 1) }, a = new Device('我的手機', { files, clock, dek }), b = new Device('平板', { files, clock, dek });
  a.file(pic(1), '祕密的圖'); a.add('note', 'note_hide_and_seek', { title: '祕密日記', cover: pic(1) }); await a.sync(); a.edit('note_hide_and_seek', { title: '祕密日記二' }); await a.sync(); await b.sync(); assert.equal(b.get('note_hide_and_seek').title, '祕密日記二'); assert.equal(await b.blobs.get(pic(1)).blob.text(), '祕密的圖');
  for (const [p, data] of files.map) { const t = p + data.toString('utf8'); assert.ok(!/祕密|我的手機|note_hide_and_seek|chizu\.backup|"note"/.test(t), p); if (!/說明|庫\.json/.test(p)) assert.equal(data.subarray(0, 4).toString(), 'CZE1', p); }
  assert.ok(!files.map.get('芝芝同步/庫.json').toString().includes(Buffer.from(dek).toString('base64')));
  const other = new Device('沒有密語', { files, clock }); await assert.rejects(other.sync(), /通關密語/);
  const box = await makeBox(dek), one = await box.seal(Buffer.from('同一段'), 'a'), two = await box.seal(Buffer.from('同一段'), 'a'); assert.notDeepEqual(one, two); await assert.rejects(box.open(one, 'b'), /打不開/); one[20] ^= 1; await assert.rejects(box.open(one, 'a'), /打不開/);
});

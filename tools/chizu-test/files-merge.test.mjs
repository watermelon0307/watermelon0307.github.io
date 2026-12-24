// 合併檔案：內容一模一樣的才會悄悄換過去；只是很像的，收據這類紀錄留著原檔，其他的先給使用者看過。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withFiles } from './files-kit.mjs';

test('只是很像的合併：收據的原檔不動，筆記要先看過才換，沒人用的收進垃圾桶，復原全部回來', () => withFiles(async (page) => {
  const r = await page.evaluate(async () => {
    const { D, store } = K, put = async (n, q) => (await D.addFiles([await K.photo(n, { seed: 5, w: 1000, h: 750, q })])).ids[0], keep = await put('河邊.jpg', 0.95), a = await put('河邊 傳出去的.jpg', 0.5), b = await put('河邊 收據用.jpg', 0.6), c = await put('河邊 沒人用.jpg', 0.7), M = await K.load('modules/files/merge.mjs');
    const note = store.create('note', { title: '散步', blocks: [{ id: 'b_1', type: 'image', blobId: a }] }).id, rec = store.create('receipt', { title: '青田電器', shop: '青田電器', files: [{ id: b, name: '收據.jpg' }] }).id, album = store.create('photoalbum', { title: '河', items: [D.objOf(c)] }).id; await K.wait(80);
    const plan = await M.mergePlan(keep, [a, b, c]), quiet = await M.mergeInto(keep, [a, b]), left = { note: store.peek(note).blocks[0].blobId === a, rec: store.peek(rec).files[0].id === b, bin: quiet.bin.length };
    const all = await M.mergeInto(keep, [a, b, c], { swap: true }); await K.wait(80); const swapped = { note: store.peek(note).blocks[0].blobId === keep, rec: store.peek(rec).files[0].id === b, album: store.peek(album).items[0] === D.objOf(keep), rows: D.allRows().map((x) => x.name).sort(), count: all.count, held: all.held.map((x) => x.r.name) };
    all.undo(); await K.wait(80); return { plan: { same: plan.same.length, loose: plan.loose.length, swaps: plan.swaps.map((x) => x.o.kind).sort(), held: plan.held.map((x) => x.r.name) }, left, swapped, back: { note: store.peek(note).blocks[0].blobId === a, album: store.peek(album).items[0] === D.objOf(c), rows: D.allRows().length } };
  });
  assert.deepEqual(r.plan, { same: 0, loose: 0, swaps: ['note', 'photoalbum'], held: ['河邊 收據用.jpg'] }); assert.deepEqual(r.left, { note: true, rec: true, bin: 0 }, '沒說要換，就什麼都不動');
  assert.deepEqual(r.swapped, { note: true, rec: true, album: true, rows: ['河邊 收據用.jpg', '河邊.jpg'], count: 2, held: ['河邊 收據用.jpg'] }); assert.deepEqual(r.back, { note: true, album: true, rows: 4 }); assert.deepEqual(page.errors, []);
}));

test('內容一模一樣的照舊：連收據用到的也換成留下的那一份', () => withFiles(async (page) => {
  const r = await page.evaluate(async () => { const { D, store } = K, f = await K.photo('甲.jpg', { seed: 7 }), ids = (await D.addFiles([f, new File([f], '乙.jpg', { type: f.type })])).ids, rec = store.create('receipt', { title: '店', files: [{ id: ids[1], name: '乙.jpg' }] }).id, M = await K.load('modules/files/merge.mjs'); await K.wait(80); const m = await M.mergeInto(ids[0], [ids[1]]); return { n: m.count, bin: m.bin.length, swapped: store.peek(rec).files[0].id === ids[0] }; }); assert.deepEqual(r, { n: 1, bin: 1, swapped: true });
}));

test('畫面：很像的圖要換掉筆記裡的圖之前，先列出哪一筆會換成哪張', () => withFiles(async (page) => {
  await page.evaluate(async () => { const { D, store } = K, ids = (await D.addFiles([await K.photo('夕陽.jpg', { seed: 5, w: 1200, h: 900, q: 0.95 }), await K.photo('夕陽 小.jpg', { seed: 5, w: 600, h: 450, q: 0.6 })])).ids; store.create('note', { title: '散步日記', blocks: [{ id: 'b_1', type: 'image', blobId: ids[1] }] }); window.ids = ids; await K.wait(80); await K.go('#/files/same?tab=like'); });
  await page.getByText('夕陽 小.jpg').first().waitFor(); await page.getByRole('radio', { name: /夕陽\.jpg/ }).click(); await page.getByRole('button', { name: /只留這張/ }).click();
  const ask = page.locator('.cz-ask'); await ask.waitFor(); assert.match(await ask.innerText(), /1 個地方會換成另一張圖[\s\S]*筆記「散步日記」[\s\S]*夕陽 小\.jpg 換成 夕陽\.jpg/);
  await ask.getByRole('button', { name: '取消' }).click(); assert.equal(await page.evaluate(() => K.store.all('note')[0].blocks[0].blobId === window.ids[1]), true, '取消就不動');
  await ask.waitFor({ state: 'detached' }); await page.getByRole('button', { name: /只留這張/ }).click(); await ask.getByRole('button', { name: '換成同一張' }).click(); await page.getByText('改用它').waitFor(); assert.equal(await page.evaluate(() => K.store.all('note')[0].blocks[0].blobId === window.ids[0]), true); assert.deepEqual(page.errors, []);
}));

test('一次放進來的檔案照檔名自然排：編號不會倒過來', () => withFiles(async (page) => {
  const r = await page.evaluate(async () => {
    const { D } = K, names = ['IMG_10', 'IMG_2', 'IMG_1', 'IMG_003']; await D.addFiles(await Promise.all(names.map((n, i) => K.photo(n + '.jpg', { seed: 30 + i, w: 80, h: 60 })))); const S = await K.load('core/db.mjs'), at = '2026-05-05T10:00:00+08:00'; const all = await S.db.all('blobs'); await S.db.write('blobs', all.map((v) => ({ ...v, at }))); const { blobs } = K; await blobs.remove([]); await D.load(); void S;
    const rows = D.allRows().map((x) => ({ ...x, at })), list = (sort) => D.filterRows(rows, { sort }).map((x) => x.base); const out = { new: list('new'), old: list('old'), size: D.filterRows(rows.map((x) => ({ ...x, size: 5 })), { sort: 'size' }).map((x) => x.base) }; return out;
  });
  for (const k of ['new', 'old', 'size']) assert.deepEqual(r[k], ['IMG_1', 'IMG_2', 'IMG_003', 'IMG_10'], k);
}));
test('芝芝在對話裡列過的檔案只是提到，不算有人在用；附在訊息裡的圖才算', () => withFiles(async (page) => {
  const r = await page.evaluate(async () => { const { D, store } = K, M = await K.load('modules/files/merge.mjs'), { blobs } = await K.load('core/blobs.mjs'), a = await D.addFiles([await K.photo('附上的.jpg', { seed: 1, w: 300, h: 200 }), await K.photo('找到的.jpg', { seed: 2, w: 300, h: 200 }), await K.photo('留下的.jpg', { seed: 3, w: 300, h: 200 })]), alone = await blobs.put(new Blob(['只有對話知道的檔案'], { type: 'text/plain' }), { name: '做好的.txt' }), only = alone.id || alone; const [sent, found, keep] = a.ids;
    store.create('chat', { title: '找圖片', messages: [{ role: 'user', text: '找圖片', images: [sent] }, { role: 'assistant', parts: [{ t: 'step', name: 'find_files', result: { data: [{ id: found }], open: '#/files/all?f=' + found } }, { t: 'step', name: 'save_text', result: { open: '#/files/all?f=' + only } }] }] }); await K.wait(150);
    const plan = await M.mergePlan(keep, [found, sent]), n = (id) => D.rowOf(id)?.owners.length; return { sent: n(sent), found: n(found), only: n(only), listed: D.allRows().some((x) => x.id === only), loose: plan.loose.map((x) => x.name), held: plan.held.map((x) => x.r.name) }; });
  assert.deepEqual(r, { sent: 1, found: 0, only: 1, listed: true, loose: ['找到的.jpg'], held: ['附上的.jpg'] });
}));

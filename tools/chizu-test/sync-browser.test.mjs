// 真的瀏覽器：兩台裝置、同一個假的 WebDAV。從加地點、加密、離線、撞在一起、還原，到兩台直接傳。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';
import { davServer, see, go, press, run, device, mine } from './sync-kit.mjs';

const dav = await davServer({ cors: true }), PASS = '冰箱裡有三塊起司'; after(() => dav.close());

test('兩台裝置：加密、離線、撞在一起、還原、直接傳', { timeout: 200000 }, () => withBrowser(async ({ open }) => {
  const [A, B] = await Promise.all([device(open, dav, 'desktop', '書桌'), device(open, dav, 'phone', '手機')]);
  const pic = await A.evaluate(() => import('/chizu/core/blobs.mjs').then(async (m) => m.blobs.put(new Blob([new Uint8Array(70000).fill(7)], { type: 'image/png' }), { name: '貓.png' })));
  const id = await run(A, (store, cover) => { store.create('task', { title: '買豆子', due: '2026-12-24' }); return store.create('note', { title: '咖啡店', blocks: [{ id: 'b_aaaaaaaa', type: 'paragraph', content: '第一段' }], cover }).id; }, pic);
  // 第一台：加密，拿到復原碼
  await go(A, '#/sync/add?conn=' + A.conn); await see(A, '怎麼放'); await A.locator('.cz-tg').first().click(); await see(A, '忘記就真的打不開'); await press(A, '開始備份'); await see(A, '至少'); await A.locator('input[type=password]').nth(0).fill(PASS); await A.locator('input[type=password]').nth(1).fill(PASS); await press(A, '開始備份'); await see(A, '只會出現這一次'); const code = (await A.locator('.sy-code output').innerText()).replace(/\s+/g, '-'); assert.match(code, /^(?:[0-9A-Z]{4}-){7}[0-9A-Z]{4}$/); await press(A, '複製'); await press(A, '我存好了'); await see(A, '都放好了');
  assert.ok(!dav.paths().some((p) => dav.nodes.get(p)?.toString('utf8').includes('咖啡店')), '放上去的看不出內容');
  // 第二台：看得到已經有一份，用復原碼打開
  await go(B, '#/sync/add?conn=' + B.conn); await see(B, '這裡已經有一份'); await B.locator('input[type=password]').fill('亂打的密語'); await press(B, '加進來'); await see(B, '不對'); await B.locator('input[type=password]').fill(code); await press(B, '加進來'); await see(B, '都放好了');
  assert.equal(await run(B, (store, i) => store.get(i)?.title, id), '咖啡店'); assert.equal(await B.evaluate((i) => import('/chizu/core/blobs.mjs').then(async (m) => (await m.blobs.get(i))?.blob.size), pic), 70000);
  // 離線改：連回網路自己放上去
  await B.context().setOffline(true); await run(B, (store) => { const t = store.all('task')[0]; store.update(t.id, { due: '2026-12-31' }); store.create('note', { title: '捷運上寫的' }); }); await go(B, '#/sync'); await press(B, '現在備份'); await see(B, '現在沒有網路'); await see(B, '項等著');
  await run(A, (store) => { const t = store.all('task')[0]; store.update(t.id, { due: '2026-12-26', priority: 'high' }); }); await go(A, '#/sync'); await press(A, '現在備份'); await see(A, '都備份好了');
  await B.context().setOffline(false); await see(B, '1 則兩邊都改過'); assert.equal(await run(B, (store) => store.all('task')[0].priority), 'high', '改不同欄位的自動合');
  // 撞在一起：選一邊，另一台跟著收掉
  await press(B, '決定'); await see(B, '期限'); await see(B, '書桌'); assert.deepEqual(await overflow(B), []); await B.locator('.sy-side').filter({ hasText: '書桌' }).click(); await press(B, '就這樣'); await see(B, '都決定好了'); assert.equal(await run(B, (store) => store.all('task')[0].due), '2026-12-26'); await press(B, '現在備份'); await see(B, '都備份好了');
  await press(A, '現在備份'); await A.waitForFunction(() => import('/chizu/core/store.mjs').then(({ store }) => store.all('note').some((n) => n.title === '捷運上寫的'))); assert.deepEqual(await run(A, (store) => [store.all('conflict').length, store.all('task')[0].due]), [0, '2026-12-26']);
  // 永久刪掉之後，從備份找回來（附件也要回來）
  await run(A, (store, i) => store.destroy([i]), id); await A.evaluate((i) => import('/chizu/core/blobs.mjs').then((m) => m.blobs.remove(i)), pic); await go(A, '#/sync/restore'); await A.locator('.cz-row a').last().click(); await see(A, '現在沒有了'); await press(A, '放回 1 項'); await see(A, '選一個時間'); assert.equal(await run(A, (store, i) => store.get(i)?.title, id), '咖啡店'); assert.equal(await A.evaluate((i) => import('/chizu/core/blobs.mjs').then(async (m) => (await m.blobs.get(i))?.blob.size), pic), 70000);
  // 檢查：弄壞一個附件要抓得到，也補得回去
  const file = dav.paths().find((p) => p.includes('/附件/')); dav.nodes.set(file, Buffer.from('壞掉')); await go(A, '#/sync/check'); await press(A, '開始檢查'); await see(A, '貓.png：'); await press(A, '從這台補上去'); await see(A, '都讀得回來');
  assert.deepEqual(mine(A).concat(mine(B)), []);
}));

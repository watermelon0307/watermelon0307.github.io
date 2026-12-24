// 真的瀏覽器：兩台裝置用 WebRTC 直接傳，內容不經過伺服器。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { davServer, see, go, press, run, device, mine } from './sync-kit.mjs';

const dav = await davServer({ cors: true }); after(() => dav.close());

test('兩台直接傳：不經過伺服器，第二次只傳有變的', { timeout: 200000 }, () => withBrowser(async ({ open }) => {
  const [A, B] = await Promise.all([device(open, dav, 'desktop', '書桌'), device(open, dav, 'phone', '手機')]); dav.reset();
  const pic = await A.evaluate(() => import('/chizu/core/blobs.mjs').then(async (m) => m.blobs.put(new Blob([new Uint8Array(900000).fill(9)], { type: 'image/png' }), { name: '大圖.png' }))); await run(A, (store, cover) => { store.create('note', { title: '書桌寫的', cover }); }, pic); await run(B, (store) => { store.create('note', { title: '手機寫的' }); });
  const meet = async () => {
    await Promise.all([go(A, '#/sync/peer'), go(B, '#/sync/peer')]); await press(A, '顯示 QR'); await A.waitForSelector('.sy-qr svg path'); const copy = async (p) => { await press(p, '複製成文字'); await p.waitForTimeout(200); return p.evaluate(() => navigator.clipboard.readText()); }, offer = await copy(A); assert.ok(offer.length < 700, `QR 要掃得到：${offer.length} 個字`);
    await press(B, '掃對方'); await press(B, '打開相機'); await B.locator('.cz-sheet textarea').fill(offer); await press(B, '用這一段'); await B.waitForSelector('.sy-qr svg path'); const reply = await copy(B); await press(A, '掃回覆'); await A.locator('.cz-sheet textarea').fill(reply); await press(A, '用這一段'); await Promise.all([see(A, '一樣了', 30000), see(B, '一樣了', 30000)]);
  };
  await meet(); const titles = (p) => run(p, (store) => store.all('note').map((n) => n.title).sort()); assert.deepEqual(await titles(A), await titles(B)); assert.equal((await titles(B)).length, 2); assert.equal(await B.evaluate((i) => import('/chizu/core/blobs.mjs').then(async (m) => (await m.blobs.get(i))?.blob.size), pic), 900000); assert.equal(dav.count.put, 0, '沒有經過伺服器');
  await run(B, (store) => { const n = store.all('note').find((x) => x.title === '書桌寫的'); store.update(n.id, { title: '手機改的' }); }); await press(A, '再傳一次'); await press(B, '再傳一次'); await meet(); assert.ok((await titles(A)).includes('手機改的')); await see(A, '收到 1 項'); assert.deepEqual(mine(A).concat(mine(B)), []);
}, { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] }));

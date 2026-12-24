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

// 連上之後兩台各自先讀「以前和誰傳過」才開口。讀得慢的那台，會在還沒準備好時就收到對方的第一句：
// 以前這樣會被當成「兩台的芝芝版本不一樣」。兩邊各慢一次，都要傳得完
test('一台讀得比較慢：對方先開口也接得住，不會說版本不一樣', { timeout: 200000 }, () => withBrowser(async ({ open }) => {
  const [A, B] = await Promise.all([device(open, dav, 'desktop', '書桌'), device(open, dav, 'phone', '手機')]); await run(A, (store) => { store.create('note', { title: '書桌寫的' }); }); await run(B, (store) => { store.create('note', { title: '手機寫的' }); });
  const slow = (p, ms) => p.evaluate((ms) => { const was = IDBObjectStore.prototype.__get || IDBObjectStore.prototype.get; IDBObjectStore.prototype.__get = was; IDBObjectStore.prototype.get = function (k) { const real = was.call(this, k); if (k !== 'peers' || !ms) return real; const late = {}; real.onsuccess = () => setTimeout(() => { late.result = real.result; late.onsuccess?.(); }, ms); return late; }; }, ms);
  const copy = async (p) => { await press(p, '複製成文字'); await p.waitForTimeout(200); return p.evaluate(() => navigator.clipboard.readText()); };
  const meet = async () => {
    await Promise.all([go(A, '#/sync/peer'), go(B, '#/sync/peer')]); await press(A, '顯示 QR'); await A.waitForSelector('.sy-qr svg path'); const offer = await copy(A);
    await press(B, '掃對方'); await press(B, '打開相機'); await B.locator('.cz-sheet textarea').fill(offer); await press(B, '用這一段'); await B.waitForSelector('.sy-qr svg path'); const reply = await copy(B); await press(A, '掃回覆'); await A.locator('.cz-sheet textarea').fill(reply); await press(A, '用這一段'); await Promise.all([see(A, '一樣了', 30000), see(B, '一樣了', 30000)]);
  };
  await slow(B, 1200); await meet(); const titles = (p) => run(p, (store) => store.all('note').map((n) => n.title).sort()); assert.deepEqual(await titles(A), ['手機寫的', '書桌寫的']); assert.deepEqual(await titles(B), await titles(A));
  await slow(B, 0); await slow(A, 1200); await run(A, (store) => { store.create('note', { title: '書桌又寫的' }); }); await press(A, '再傳一次'); await press(B, '再傳一次'); await meet(); assert.ok((await titles(B)).includes('書桌又寫的')); assert.deepEqual(mine(A).concat(mine(B)), []);
}, { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] }));

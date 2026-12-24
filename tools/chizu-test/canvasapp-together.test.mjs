// 真的瀏覽器、兩台裝置：用 WebRTC 直接連起來一起畫同一張。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const S = (page, fn, a) => page.evaluate(`(${fn})(window.__canvas, ${JSON.stringify(a ?? null)})`);
const until = async (page, fn, a) => { for (const end = Date.now() + 12000; ;) { if (await S(page, fn, a).catch(() => false)) return; if (Date.now() > end) throw new Error('等不到：' + fn); await page.waitForTimeout(80); } };
const real = (page) => page.errors.filter((e) => !/404|Failed to load/.test(e));
const texts = (s) => s?.surface?.getDoc().nodes.map((n) => n.data.text).filter(Boolean).sort().join();
const copy = async (page) => { await page.click('.cz-sheet .cnv-qr .cz-btn'); await page.waitForTimeout(150); return page.evaluate(() => navigator.clipboard.readText()); };
const paste = async (page, t) => { await page.fill('.cz-sheet textarea', t); await page.click('.cz-sheet .cz-btn:has-text("用這一段")'); };

test('兩台一起畫：互掃一次就連上，兩邊的改動和圖片馬上看得到；只傳這一張，斷線後各自還在', { timeout: 200000 }, () => withBrowser(async ({ open }) => {
  const o = { path: '/chizu/#/canvas', permissions: ['clipboard-read', 'clipboard-write'] }, [A, B] = await Promise.all([open({ ...o, size: 'desktop' }), open({ ...o, size: 'phone' })]); await Promise.all([A, B].map((p) => p.waitForSelector('.cnv-start')));
  const id = await A.evaluate(async () => {
    const [{ createCanvas }, { store }, { blobs }, { go }] = await Promise.all(['modules/canvas/list.mjs', 'core/store.mjs', 'core/blobs.mjs', 'core/router.mjs'].map((f) => import('/chizu/' + f))); const pic = await blobs.put(new Blob([new Uint8Array(60000).fill(7)], { type: 'image/png' }), { name: '大圖.png' }), note = store.create('note', { title: '只有這台有', body: '內容' });
    const c = createCanvas({ title: '一起想', doc: { nodes: [{ id: 'a', type: 'sticky', x: 0, y: 0, w: 160, h: 160, z: 1, data: { text: '甲' } }, { id: 'p', type: 'image', x: 200, y: 0, w: 160, h: 160, z: 2, data: { blobId: pic } }, { id: 'r', type: 'ref', ref: note.id, x: 0, y: 200, w: 240, h: 90, z: 3, data: {} }], edges: [] } }); window.pic = pic; window.note = note.id; go('#/canvas/' + c.id); return c.id;
  });
  await until(A, (s) => !!s?.surface); await A.click('.cnv-top [aria-label="更多"]'); await A.click('text=和另一台一起畫'); const offer = await copy(A); assert.ok(offer.length < 700, `QR 要掃得到：${offer.length} 個字`);
  await B.click('[aria-label="更多"]'); await B.click('text=加入另一台的畫布'); await paste(B, offer); const reply = await copy(B); await A.click('text=掃回覆'); await paste(A, reply);
  await until(B, (s) => s?.surface?.getDoc().nodes.length === 3); assert.equal(await S(B, (s) => s.id), id); await until(A, (s) => !!document.querySelector('.cnv-peers.is-far'));
  await S(B, (s) => { s.surface.commit([{ op: 'add', kind: 'node', id: 'b', value: { id: 'b', type: 'sticky', x: 400, y: 300, w: 160, h: 160, z: 9, data: { text: '乙' }, style: {} } }], '新增'); }); await until(A, (s) => s.surface.getDoc().nodes.some((n) => n.data.text === '乙'));
  await S(A, (s) => { s.surface.commit([{ op: 'set', kind: 'node', id: 'a', value: { x: 77, 'data.text': '甲改' } }], '修改'); }); await until(B, (s) => s.surface.getDoc().nodes.some((n) => n.data.text === '甲改' && n.x === 77)); assert.equal(await S(A, texts), await S(B, texts));
  const [pic, note] = await A.evaluate(() => [window.pic, window.note]); await B.waitForFunction((i) => import('/chizu/core/blobs.mjs').then(async (m) => (await m.blobs.get(i))?.blob?.size === 60000), pic); assert.equal(await B.evaluate((i) => import('/chizu/core/store.mjs').then((m) => m.store.peek(i) || null), note), null, '筆記的內容沒有跟著過去'); await B.waitForSelector('text=只有這台有');
  // 復原只收回自己做的那一步
  await S(A, (s) => { s.surface.undo(); }); await until(B, (s) => s.surface.getDoc().nodes.some((n) => n.data.text === '甲')); assert.ok((await S(B, texts)).includes('乙'));
  await A.click('.cnv-peers.is-far'); await A.click('text=停止一起畫'); await B.waitForSelector('text=斷線了'); assert.equal(await A.locator('.cnv-peers.is-far').count(), 0); await S(A, (s) => { s.surface.commit([{ op: 'del', kind: 'node', id: 'b' }], '刪除'); }); await B.waitForTimeout(300); assert.ok((await S(B, texts)).includes('乙'), '斷線之後互不影響'); assert.deepEqual(real(A).concat(real(B)), []);
}, { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] }));

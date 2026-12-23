// 小應用放照片：相冊裡有照片時先問從哪邊挑；從相冊挑的沿用同一個檔案，不會多存一份
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('放照片：從相冊挑或從裝置選', { timeout: 240000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/countdown' }); page.setDefaultTimeout(15000); await page.waitForSelector('html[data-ready]', { state: 'attached' });
  const ask = () => page.evaluate(async () => { const { pickPhotos } = await import('/chizu/modules/countdown/photo.mjs'); document.getElementById('try')?.remove(); const b = Object.assign(document.createElement('button'), { id: 'try', textContent: '放照片' }); b.style.cssText = 'position:fixed;left:40px;top:200px;z-index:5'; document.body.append(b); window.got = null; pickPhotos({ at: b }).then((x) => { window.got = x; }); }), got = () => page.waitForFunction(() => window.got).then((h) => h.jsonValue());
  // 相冊是空的：直接打開檔案視窗
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'); let [file] = await Promise.all([page.waitForEvent('filechooser'), ask()]); await file.setFiles({ name: '小圖.png', mimeType: 'image/png', buffer: png }); assert.equal((await got()).length, 1);
  // 相冊有照片：先問，挑了就是同一個檔案
  const blobId = await page.evaluate(async () => { const c = Object.assign(document.createElement('canvas'), { width: 60, height: 40 }), x = c.getContext('2d'); x.fillStyle = '#7fb3d5'; x.fillRect(0, 0, 60, 40); const f = await new Promise((ok) => c.toBlob(ok, 'image/jpeg')), { blobs } = await import('/chizu/core/blobs.mjs'), { store } = await import('/chizu/core/store.mjs'), id = await blobs.put(f, { name: '海.jpg' }); store.create('media', { title: '海', mediaType: 'image', blobId: id, takenAt: '2026-05-01T09:00:00+08:00' }); return id; });
  await ask(); await page.getByRole('menuitem', { name: '從相冊挑' }).last().click(); await page.locator('.cz-sheet button:has(img)').first().click(); await page.waitForTimeout(400); if (!await page.evaluate(() => window.got)) await page.locator('.cz-sheet').getByRole('button', { name: /放|好|用|選/ }).last().click(); assert.deepEqual(await got(), [blobId]);
  await ask(); [file] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('menuitem', { name: '從裝置選' }).last().click()]); await file.setFiles({ name: '別張.png', mimeType: 'image/png', buffer: png }); const other = await got(); assert.equal(other.length, 1); assert.notEqual(other[0], blobId);
  // 兩個都不選：什麼都不放
  await ask(); await page.getByRole('menuitem', { name: '從相冊挑' }).last().waitFor(); await page.keyboard.press('Escape'); assert.deepEqual(await got(), []); assert.deepEqual(page.errors, []);
}));

// 看大圖：每一頁給的格式不太一樣（檔案編號、網址、標題或說明），點下去都要真的看得到圖。檔案的圖示要照種類。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const ready = (page) => page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 60000 });
const seen = async (page) => { await page.waitForFunction(() => { const i = document.querySelector('.cz-light img'); return i?.complete && i.naturalWidth > 0; }); const text = await page.locator('.cz-light footer span').innerText(); await page.locator('.cz-light').getByRole('button', { name: '關閉' }).click(); await page.locator('.cz-light').waitFor({ state: 'detached' }); return text; };

test('看大圖', { timeout: 200000 }, (t) => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/today' }); await ready(page); page.setDefaultTimeout(20000);
  await page.evaluate(async () => {
    const [{ store }, { blobs }, U, R] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/core/blobs.mjs'), import('/chizu/core/ui.mjs'), import('/chizu/core/registry.mjs')]); await R.moreReady();
    const c = Object.assign(document.createElement('canvas'), { width: 40, height: 30 }), g = c.getContext('2d'); g.fillStyle = '#E9AF63'; g.fillRect(0, 0, 40, 30); const b = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    Object.assign(window, { S: store, U, R, pic: await blobs.put(b, { name: 'a.png' }), url: c.toDataURL() });
  });
  await t.test('每一種寫法都看得到，說明也在', async () => {
    const shapes = [['{ blobId: pic, caption: "海邊" }', '海邊'], ['{ id: pic, title: "名片" }', '名片'], ['{ src: url, title: "手帳" }', '手帳'], ['{ url }', ''], ['pic', ''], ['{ id: pic, alt: "封面" }', '封面']];
    for (const [how, says] of shapes) { await page.evaluate(`U.lightbox([${how}])`); assert.equal(await seen(page), says, how); }
  });
  await t.test('聯絡人的照片和名片點得開', async () => {
    const id = await page.evaluate(() => S.create('person', { title: '林小滿', avatar: pic, cards: [pic] }).id); await page.evaluate((h) => import('/chizu/core/router.mjs').then((r) => r.go(h)), '#/contacts/' + id);
    await page.getByRole('button', { name: '看照片' }).click(); assert.equal(await seen(page), '林小滿'); await page.getByRole('button', { name: '看名片' }).click(); assert.equal(await seen(page), '名片');
  });
  await t.test('錄音不會畫成影片的圖示；分享筆記前問的那一句寫的是名稱，不是編號', async () => {
    const got = await page.evaluate(() => { const icon = (mediaType) => R.iconOf(S.create('media', { title: 'x', mediaType })), n = S.create('note', { title: '番茄鐘的做法', blocks: [] }); return { audio: icon('audio'), image: icon('image'), video: icon('video'), say: R.tools.get('share_note').brief({ note: n.id }), byName: R.tools.get('share_note').brief({ note: '番茄鐘' }) }; });
    assert.deepEqual(got, { audio: 'audio-lines', image: 'image', video: 'film-strip', say: '分享「番茄鐘的做法」', byName: '分享「番茄鐘」' });
  });
  assert.deepEqual(page.errors, []);
}));

// 檔案不在這台裝置上（只同步到資料）：說清楚，選一次檔案就接回來，畫線還在
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { STORY, makePdf, addFile, go, objs, until, mine } from './reader-kit.mjs';

const lose = (page, id) => page.evaluate(async (i) => { const { store } = await import('/chizu/core/store.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), { db } = await import('/chizu/core/db.mjs'); await blobs.remove(store.peek(i).blobId); await db.kvWrite([], ['reader.pack.' + i]); }, id);
const choose = async (page, name, buffer) => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: '選檔案' }).last().click()]); await c.setFiles({ name, mimeType: name.endsWith('.pdf') ? 'application/pdf' : 'text/plain', buffer: Buffer.from(buffer) }); };

test('書的檔案不見了：選一次就接回來', { timeout: 200000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/reader' }), id = await addFile(page, Buffer.from(STORY), '小火.txt', { onShelf: true }); page.setDefaultTimeout(15000);
  await page.evaluate(async (i) => { const { packOf, addMark } = await import('/chizu/modules/reader/data.mjs'), { textAt } = await import('/chizu/modules/reader/logic.mjs'), { store } = await import('/chizu/core/store.mjs'), p = await packOf(store.peek(i)), t = textAt(p, 0), k = t.indexOf('不急，慢慢來'); addMark({ bookId: i, type: 'highlight', c: 0, from: k, to: k + 6, text: '不急，慢慢來', where: '第一章' }); }, id);
  await lose(page, id); await go(page, '#/reader/' + id); await page.getByText('檔案不在這台裝置上', { exact: true }).waitFor(); assert.equal(await page.getByText(/Failed|IDB/).count(), 0, '不能露出程式的錯誤訊息');
  await choose(page, '別的.pdf', await makePdf({ pages: 1 })); await page.getByText('選同一本書的檔案才對得上畫線').waitFor(); await page.locator('.cz-ask footer button').last().click(); assert.equal((await objs(page, 'book')).find((b) => b.id === id).format, 'txt');
  await choose(page, '小火.txt', STORY); await page.waitForSelector('.rd-ch'); assert.ok(await until(() => page.locator('.is-marks .rd-r').count()), '畫線要對得回來'); assert.deepEqual(mine(page), []);
}));

test('PDF 的檔案不見了也一樣；沒有檔案的書選了 PDF 會用 PDF 打開', { timeout: 200000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/pdf' }), bytes = await makePdf({ pages: 2 }), id = await addFile(page, bytes, 'milk.pdf', { onShelf: false }); page.setDefaultTimeout(15000);
  await lose(page, id); await go(page, '#/pdf/' + id); await page.getByText('檔案不在這台裝置上', { exact: true }).waitFor(); await choose(page, 'milk.pdf', bytes); await page.waitForSelector('.pf-p.is-in');
  const paper = await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); return store.create('book', { title: '紙本書' }).id; }); await go(page, '#/reader/' + paper); await page.getByText('還沒有檔案', { exact: true }).waitFor(); await choose(page, 'milk.pdf', bytes); await page.waitForSelector('.pf-p.is-in'); assert.match(await page.evaluate(() => location.hash), new RegExp('#/pdf/' + paper)); assert.deepEqual(mine(page), []);
}));

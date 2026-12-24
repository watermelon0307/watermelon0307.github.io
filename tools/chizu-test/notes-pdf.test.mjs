// PDF 匯入筆記：附件留著，裡面的字也進來；掃描檔、有密碼的說清楚為什麼只有附件
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { makePdf } from './reader-kit.mjs';
import { pdfLib } from '../../chizu/modules/pdf/edit.mjs';

test('PDF 的字進到筆記裡，搜尋找得到；沒有字的說是掃描檔', async () => {
  const pdf = [...(await makePdf({ pages: 3 }))], blank = [...(await (async () => { const L = await pdfLib(), d = await L.PDFDocument.create(); d.addPage([300, 400]); return d.save(); })())];
  await withBrowser(async ({ open }) => {
    const page = await open({ path: '/chizu/#/notes', size: 'desktop' }); await page.waitForSelector('html[data-ready]', { state: 'attached' });
    const r = await page.evaluate(async ([bytes, nothing]) => {
      const F = await import('/chizu/modules/notes/files.mjs'), { store } = await import('/chizu/core/store.mjs'), one = await F.importFiles([new File([new Uint8Array(bytes)], '講義.pdf', { type: 'application/pdf' })]), n = store.peek(one.notes[0].id);
      const empty = await F.importFiles([new File([new Uint8Array(nothing)], '掃描.pdf', { type: 'application/pdf' })]);
      const bad = await F.importFiles([new File(['不是 PDF'], '壞掉.pdf', { type: 'application/pdf' })]);
      return { id: n.id, title: n.title, first: n.blocks[0].type, name: n.blocks[0].name, text: n.blocks.slice(1).map((b) => b.content).join(' '), more: n.blocks.length, hints: one.hints, failed: one.failed, empty: { blocks: store.peek(empty.notes[0].id).blocks.length, hints: empty.hints }, bad: { blocks: store.peek(bad.notes[0].id).blocks.filter((b) => b.type === 'file').length, hints: bad.hints } };
    }, [pdf, blank]);
    assert.equal(r.title, '講義'); assert.equal(r.first, 'file'); assert.equal(r.name, '講義.pdf'); assert.ok(r.more > 3 && r.text.length > 40, r.text); assert.deepEqual([r.hints, r.failed], [[], []]);
    assert.equal(r.empty.blocks, 1); assert.match(r.empty.hints[0], /掃描檔/); assert.equal(r.bad.blocks, 1); assert.match(r.bad.hints[0], /讀不出來/);
    // 早就放在筆記裡的附件：從更多選單取出來
    const id = await page.evaluate(async (bytes) => { const { blobs } = await import('/chizu/core/blobs.mjs'), { createNote } = await import('/chizu/modules/notes/data.mjs'), b = await blobs.put(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), { name: '課綱.pdf' }); return (await createNote({ title: '課綱', blocks: [{ type: 'paragraph', content: '這學期的' }, { type: 'file', blobId: b, name: '課綱.pdf', mime: 'application/pdf' }, { type: 'paragraph', content: '結尾' }] })).id; }, pdf);
    await page.goto(page.url().split('#')[0] + '#/notes/' + id); await page.getByText('結尾').first().waitFor(); await page.locator('.nt-page').getByRole('button', { name: '更多' }).first().click(); await page.getByRole('menuitem', { name: '取出 PDF 裡的字' }).click(); await page.getByText('字放在附件下面了').waitFor();
    await page.waitForFunction(async (i) => { const { store } = await import('/chizu/core/store.mjs'); return store.peek(i).blocks.length > 4; }, id);
    const after = await page.evaluate(async (i) => { const { store } = await import('/chizu/core/store.mjs'), l = store.peek(i).blocks; return { at: l.findIndex((b) => b.type === 'file'), last: l.at(-1).content }; }, id); assert.deepEqual(after, { at: 1, last: '結尾' }); assert.deepEqual(page.errors.filter((e) => !/pdf|InvalidPDF/i.test(e)), []);
  });
});

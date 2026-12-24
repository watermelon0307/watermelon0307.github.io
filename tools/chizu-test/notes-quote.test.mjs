// 引用別則筆記的一段：卡片不把同一段寫兩次、「連到這裡的」摘句不缺字、來源改了馬上跟著變
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('引用的卡片、摘句和夾在句子裡的引用都是現在的內容', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ path: '/chizu/#/notes', size: 'desktop' }); await page.waitForSelector('html[data-ready]', { state: 'attached' });
    const r = await page.evaluate(async () => {
      const { createNote } = await import('/chizu/modules/notes/data.mjs'), b = await createNote({ title: '豆漿的做法', blocks: [{ type: 'paragraph', content: '黃豆泡一個晚上' }, { type: 'paragraph', content: '小火煮二十分鐘' }] }), at = b.blocks[1].id;
      const a = await createNote({ title: '早餐', blocks: [{ type: 'paragraph', content: `看這裡 ((${at}))，還有豆子先洗` }, { type: 'ref', to: b.id, view: 'card' }] }); return { a: a.id, b: b.id, at };
    });
    await page.goto(page.url().split('#')[0] + '#/notes/' + r.a); const card = page.locator('.eb-rc'); await card.waitFor(); const text = (await card.locator('p').innerText()).trim(); assert.equal(text.split('黃豆泡一個晚上').length - 1, 1, text);
    const quote = page.locator('.ed-rf').first(); await quote.getByText('小火煮二十分鐘').waitFor();
    // 甲開著，乙的那一段改了：甲馬上跟著變，不用離開再回來
    await page.evaluate(async ({ b, at }) => { const { store } = await import('/chizu/core/store.mjs'); store.update(b, (o) => ({ blocks: o.blocks.map((x) => (x.id === at ? { ...x, content: '小火煮三十分鐘' } : x)) })); }, r); await quote.getByText('小火煮三十分鐘').waitFor({ timeout: 4000 });
    const back = await page.evaluate(async ({ b }) => { const { backlinksOf } = await import('/chizu/modules/notes/links.mjs'); return backlinksOf(b).flatMap((x) => x.hits.map((h) => h.text)); }, r); assert.ok(back.some((t) => t.includes('看這裡 「小火煮三十分鐘」，還有豆子先洗')), JSON.stringify(back)); assert.deepEqual(page.errors, []);
  });
});

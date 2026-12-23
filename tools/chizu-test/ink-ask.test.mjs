// 手寫要交給模型看之前先問：筆記、手寫本的「變成文字」、心智圖、算式。沒按「請芝芝看圖」之前，一張圖都不能送出去。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { boot, fakeModel } from './notes-ai-kit.mjs';

const pics = (seen) => seen.filter((b) => JSON.stringify(b.messages).includes('data:image')).length;
test('手寫交給模型看之前先問', { timeout: 150000 }, (t) => withBrowser(async ({ open }) => {
  const page = await boot(open, 'phone'), model = await fakeModel(page); model.reply = '買牛奶\n帶環保袋';
  await page.evaluate(() => { const row = (y, n) => Array.from({ length: n }, (_, i) => ({ b: 'pen', c: 'ink', s: 6, p: Array.from({ length: 12 }, (_, k) => [120 + i * 60 + k * 3, y + Math.sin(k) * 18, 0.6]).flat() })); window.ink = (n = 5) => [...row(120, n), ...row(240, n)]; });
  await t.test('引擎：沒有答應就丟出「要先問」，也沒有連出去；說好了才送一張', async () => {
    const r = await page.evaluate(async () => { const { readText, readMath } = await import('/chizu/modules/ink/read.mjs'), get = (f) => f.then((x) => x, (e) => e.code + '：' + e.message); return [await get(readText(ink())), await get(readMath(ink())), await get(readText(ink(), { send: true }))]; });
    assert.match(r[0], /^ask：.*截成一張圖交給芝芝看/); assert.match(r[1], /^ask：/); assert.equal(r[2], '買牛奶\n帶環保袋'); assert.equal(pics(model.seen), 1); model.seen.length = 0;
  });
  await t.test('筆記裡的手寫：先說不會認，按了才交給芝芝看，字接在筆跡下面', async () => {
    const id = await page.evaluate(() => S.create('note', { title: '手寫便條', blocks: [{ id: 'b_ink', type: 'ink', strokes: ink() }, { id: 'b_end', type: 'paragraph', content: '後面的字' }] }).id);
    await page.nav('#/notes/' + id); await page.waitForSelector('[data-id="b_ink"]'); await page.getByRole('button', { name: /更多/ }).last().click(); await page.getByRole('menuitem', { name: '把手寫與圖片轉成文字' }).click();
    const ask = page.getByRole('button', { name: '請芝芝看圖' }); await ask.waitFor(); await page.getByText('這台裝置不會認手寫字').first().waitFor(); assert.equal(model.seen.length, 0); assert.equal((await page.get(id)).blocks.length, 2);
    await ask.click(); await page.getByText('讀好了，放在圖的下面').waitFor(); assert.equal(pics(model.seen), 1); await page.until((i) => S.peek(i).blocks.length > 2, id); const l = (await page.get(id)).blocks; assert.equal(l[0].type, 'ink'); assert.match(l.slice(1, -1).map((b) => b.content).join('\n'), /買牛奶\s*帶環保袋/); assert.equal(l.at(-1).content, '後面的字'); model.seen.length = 0;
  });
  await t.test('手寫本的「變成文字」和心智圖：打開不會送，按了才送', async () => {
    await page.evaluate(async () => { const { readSheet } = await import('/chizu/modules/ink/sheets.mjs'); readSheet(ink()); }); const box = page.getByRole('dialog', { name: '變成文字' }), go = box.getByRole('button', { name: '請芝芝看圖' }); await go.waitFor(); assert.equal(model.seen.length, 0);
    await go.click(); await page.waitForFunction(() => /買牛奶/.test(document.querySelector('.ik-read textarea')?.value || '')); assert.equal(pics(model.seen), 1); assert.equal(await go.count(), 0); await page.keyboard.press('Escape'); await box.waitFor({ state: 'detached' }); model.seen.length = 0;
    await page.evaluate(async () => { const ring = (x, y) => ({ b: 'pen', c: 'ink', s: 5, p: Array.from({ length: 41 }, (_, i) => [x + 110 * Math.cos(i * Math.PI / 20), y + 60 * Math.sin(i * Math.PI / 20), 0.6]).flat() }), word = (x, y) => ({ b: 'pen', c: 'ink', s: 5, p: [x - 40, y, 0.6, x - 10, y - 14, 0.6, x + 20, y + 12, 0.6, x + 44, y, 0.6] }), line = { b: 'pen', c: 'ink', s: 5, p: Array.from({ length: 20 }, (_, i) => [312 + i * 9.2, 200, 0.6]).flat() }; const { mindSheet } = await import('/chizu/modules/ink/sheets.mjs'); mindSheet([ring(200, 200), word(200, 200), ring(600, 200), word(600, 200), line]); });
    const mind = page.getByRole('dialog', { name: '變成心智圖' }), ok = mind.getByRole('button', { name: '請芝芝看圖' }); await ok.waitFor(); assert.equal(model.seen.length, 0); await ok.click(); await page.waitForFunction(() => [...document.querySelectorAll('.ik-mind input')].filter((x) => /買牛奶 帶環保袋/.test(x.value)).length === 2); assert.equal(pics(model.seen), 2);
  });
  assert.deepEqual(page.errors, []);
}));

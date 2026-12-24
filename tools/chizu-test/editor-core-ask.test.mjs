// 區塊編輯器：請芝芝。改內容前一定先預覽，不接受就不動；沒有模型時照實說，做得到的在裝置上做（預覽畫面與模型都換成假的）
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { lab } from './editor-lab.mjs';

const REVIEW = "const say = async (o) => { window.seen = o; return window.refuse ? null : o.after; }; export const reviewEdit = say, reviewText = say;";
const MODEL = "export * from './agent.mjs?real=1'; export const complete = (o) => new Promise((ok, no) => { window.asked = o; o.signal?.addEventListener('abort', () => no(new Error('aborted'))); if (!window.answer) return no(Object.assign(new Error('沒有模型'), { code: 'none' })); setTimeout(() => ok(window.answer), window.slow || 10); });";
test('請芝芝', { timeout: 200000 }, async (t) => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop' }), js = (body) => (r) => r.fulfill({ contentType: 'text/javascript', body });
    await page.route('**/editor/review.mjs', js(REVIEW)); await page.route(/\/ai\/agent\.mjs$/, js(MODEL)); await page.reload();
    const start = async (blocks, set) => { await page.waitForFunction(() => document.querySelector('#app')?.children.length); await page.evaluate((set) => { document.querySelector('#lab')?.remove(); Object.assign(window, { seen: null, refuse: false, answer: '', slow: 0 }, set); }, set); return lab(page, { blocks }); };
    const ask = async (label, wait = 350) => { await page.keyboard.press('Control+/'); await page.waitForTimeout(90); await page.click('.cz-menu button:has-text("請芝芝")'); await page.waitForTimeout(60); await page.click(`.cz-menu button:has-text("${label}")`); await page.waitForTimeout(wait); };

    await t.test('先看過再放進去；不接受就原封不動；一步就能復原', async () => {
      const ed = await start([{ content: '原本的 [[台南]]' }, { content: '別的' }], { answer: '改好的 [[台南]]' }), id = (await ed.blocks())[0].id;
      await ed.caret(0, 2); await ask('改寫'); const b = await ed.blocks(); assert.equal(b[0].content, '改好的 [[台南]]'); assert.equal(b[0].id, id); assert.equal(await page.evaluate(() => window.seen.before[0].content), '原本的 [[台南]]');
      await page.keyboard.press('Control+z'); assert.equal((await ed.blocks())[0].content, '原本的 [[台南]]');
      await page.evaluate(() => { window.refuse = true; }); await ed.caret(0, 2); await ask('改寫'); assert.equal((await ed.blocks())[0].content, '原本的 [[台南]]');
    });
    await t.test('沒有模型：拆待辦在裝置上做，改寫照實說；處理到一半可以停', async () => {
      const ed = await start([{ content: '明天要跟小王確認場地，然後週五前把報價單寄給客戶。' }]);
      await ed.caret(0, 1); await ask('拆成待辦', 900); const b = await ed.blocks(); assert.equal(b[0].type, 'paragraph'); assert.ok(b.slice(1).length >= 1 && b.slice(1).every((x) => x.type === 'checkbox'));
      await ed.caret(0, 1); await ask('改寫'); assert.match(await page.locator('.cz-toasts').innerText(), /先接上模型/); assert.equal((await ed.blocks())[0].content, b[0].content);
      await page.evaluate(() => { window.answer = '太慢了'; window.slow = 8000; }); await ed.caret(0, 1); await ask('改寫', 150); await page.click('.ed-busy button'); await page.waitForTimeout(100); assert.equal(await page.locator('.ed-busy').count(), 0); assert.equal((await ed.blocks())[0].content, b[0].content);
    });
  });
});

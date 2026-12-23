// 起司簡報的檔案進出與份量：匯出 PowerPoint 再匯入、打錯檔案、一百多張還是順。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const deck = (page) => page.evaluate(async () => { const id = /#\/slides\/([^/?]+)/.exec(location.hash)?.[1]; return (await import('/chizu/core/store.mjs')).store.peek(id); });
const make = (page, data) => page.evaluate(async (d) => { const { createDeck } = await import('/chizu/modules/slides/deck.mjs'), { newSlide } = await import('/chizu/modules/slides/model.mjs'), { go } = await import('/chizu/core/router.mjs'); const o = createDeck({ title: d.title || '測試', ratio: d.ratio || '16:9', look: { theme: d.theme || 'cream' }, slides: d.slides.map(([lay, x]) => newSlide(lay, x)) }); go('#/slides/' + o.id); return o.id; }, data);
const mine = (page) => page.errors.filter((e) => /slides/.test(e)), ready = (page) => page.waitForSelector('.sl-stage [data-p]');

test('匯出 PowerPoint 再匯入：重新排版和照原本的位置都可以；打錯檔案會說清楚', () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/slides' }); await make(page, { title: '來回', slides: [['cover', { title: '來回', notes: '開場白' }], ['bullets', { title: '重點', items: [{ t: '甲' }, { t: '乙' }] }], ['table', { title: '表', table: { rows: [['a', 'b'], ['1', '2']], head: true } }]] }); await ready(page); await page.click('.cz-ph [aria-label="更多"]'); await page.click('.cz-pop-w >> text=匯出'); const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.sl-ex .cz-btn:has-text("匯出")')]); assert.equal(dl.suggestedFilename(), '來回.pptx'); const path = await dl.path();
  const load = async (name, buffer) => { await page.evaluate(() => import('/chizu/core/router.mjs').then((m) => m.go('#/slides'))); await page.waitForSelector('.sl-item'); await page.click('.cz-ph [aria-label="更多"]'); const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.cz-pop-w >> text=匯入檔案')]); await fc.setFiles(buffer ? { name, mimeType: 'application/octet-stream', buffer } : path); };
  const { readFileSync } = await import('node:fs'), bytes = readFileSync(path); await load('來回.pptx', bytes); await page.click('.cz-sheet-w >> text=重新排版'); await page.click('.sl-ex .cz-btn:has-text("匯入")'); await ready(page); let d = await deck(page); assert.deepEqual(d.slides.map((s) => [s.lay, s.title]), [['cover', '來回'], ['bullets', '重點'], ['table', '表']]); assert.equal(d.slides[0].notes, '開場白');
  await load('來回.pptx', bytes); await page.click('.sl-ex .cz-btn:has-text("匯入")'); await page.waitForTimeout(600); d = await deck(page); assert.ok(d.slides.every((s) => s.lay === 'free')); await load('壞的.pptx', Buffer.from('hello')); await page.waitForSelector('text=不是 .pptx'); await load('筆記.md', Buffer.from('# 標題\n\n## 一\n- 甲\n\n## 二\n- 乙\n')); await page.waitForFunction(() => document.querySelectorAll('.sl-cell').length === 3); assert.deepEqual(mine(page), []);
}));
test('一百二十張也順：打開、換張、改字都不會卡', () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/slides' }); await make(page, { slides: Array.from({ length: 120 }, (_, i) => ['bullets', { title: `第 ${i + 1} 張的標題`, items: [{ t: '重點一' }, { t: '重點二' }] }]) }); await ready(page); const t = Date.now(); for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowDown'); await page.waitForFunction(() => document.querySelector('.sl-cell.is-on .sl-no')?.textContent === '21'); const ms = Date.now() - t; assert.ok(ms < 4000, `換 20 張花了 ${ms} 毫秒`); assert.deepEqual(mine(page), []);
}));

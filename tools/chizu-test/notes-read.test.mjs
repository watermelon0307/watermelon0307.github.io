// 筆記「唸給我聽」：和語音工作台用同一個朗讀器。唸到哪一塊就標哪一塊、按一下暫停、再按接著唸、換一則筆記就停下標記。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { fakeVoice } from './voice-fakes.mjs';

test('筆記唸給我聽', { timeout: 200000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/notes', init: fakeVoice });
  const id = await page.evaluate(async () => {
    window.__pace = 700; const { store } = await import('/chizu/core/store.mjs'); window.S = store;
    return store.create('note', { title: '去海邊', blocks: [{ id: 'b1', type: 'paragraph', content: '早上七點出發，先去買早餐。' }, { id: 'b2', type: 'paragraph', content: '到了以後先走一段沙灘。' }, { id: 'b3', type: 'paragraph', content: '傍晚看完夕陽再回家。' }] }).id;
  });
  const marked = () => page.evaluate(() => [...document.querySelectorAll('.nt-saying')].map((e) => e.dataset.id)), state = () => page.evaluate(async () => { const { reading } = await import('/chizu/modules/voice/reader.mjs'), r = reading.peek(); return r && [r.state, r.noteId, r.i]; });
  await page.evaluate((i) => { location.hash = '#/notes/' + i; }, id); await page.locator('.nt-page [data-id=b3]').waitFor();
  const start = async () => { await page.keyboard.press('Escape'); await page.locator('.nt-page-w').getByRole('button', { name: '更多' }).first().click(); await page.getByRole('menuitem', { name: '怎麼看' }).click(); await page.getByRole('menuitem', { name: '唸給我聽' }).click(); };

  await test('唸到哪一塊，那一塊就有底色；一次只標一塊', async () => {
    await start(); await page.waitForFunction(() => document.querySelector('.nt-saying')?.dataset.id === 'b1', null, { timeout: 15000 }); await page.waitForFunction(() => document.querySelector('.nt-saying')?.dataset.id === 'b2', null, { timeout: 15000 }); assert.deepEqual(await marked(), ['b2']);
  });
  await test('再按一次是暫停，不會從頭來；接著唸就從那一句開始', async () => {
    await start(); await page.waitForFunction(async () => (await import('/chizu/modules/voice/reader.mjs')).reading.peek()?.state === 'held'); const [, who, i] = await state(); assert.equal(who, id); assert.ok(i > 0); const n = await page.evaluate(() => window.__said.length); await page.waitForTimeout(900); assert.equal(await page.evaluate(() => window.__said.length), n);
    await start(); await page.waitForFunction(async () => (await import('/chizu/modules/voice/reader.mjs')).reading.peek()?.state === 'on'); assert.ok((await state())[2] >= i);
  });
  await test('唸完：標記拿掉', async () => { await page.waitForFunction(() => !document.querySelector('.nt-saying'), null, { timeout: 200000 }); });
  await test('沒有字的筆記：說明原因，不會卡住', async () => {
    const e = await page.evaluate(() => S.create('note', { title: '', blocks: [] }).id); await page.evaluate((i) => { location.hash = '#/notes/' + i; }, e); await page.waitForTimeout(500); const before = await page.evaluate(() => window.__said.length); await start(); await page.locator('.cz-toast').first().waitFor({ timeout: 8000 }); assert.equal(await page.evaluate(() => window.__said.length), before);
  });
  await test('沒有錯誤', () => assert.deepEqual(page.errors.filter((e) => !/ERR_TUNNEL|Failed to load resource/.test(e)), []));
}));

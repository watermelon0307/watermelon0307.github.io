// 快速建立：打字會判斷要放哪裡、猜錯能換、沒打字點一格就開始。SHOTS=資料夾 會存圖，ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import process from 'node:process';
import { withTestCases, overflow } from './browser.mjs';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, { timeout: 60000 }, fn));
await withTestCases(async ({ open }) => {
  const start = async (size = 'desktop', hash = '#/today', o = {}) => { const p = await open({ size, path: '/chizu/' + hash, clock: '10:00', ...o }); await p.waitForSelector('html[data-ready] .cz-page'); p.setDefaultTimeout(6000); p.all = (kind) => p.evaluate(async (k) => (await import('/chizu/core/store.mjs')).store.all(k), kind); p.day = (n) => p.evaluate(async (n) => { const { today, addDays } = await import('/chizu/core/time.mjs'); return addDays(today(), n); }, n); return p; };
  const plus = async (p) => { await p.locator('.sh-plus').first().click(); await p.waitForSelector('.sh-cap'); await p.waitForTimeout(250); return p.locator('.sh-cap textarea'); }, on = (p) => p.locator('.sh-to .is-on').textContent(), write = async (p, box, t) => { await box.fill(t); await p.waitForTimeout(420); };
  await Promise.all([
    T('格子照功能登錄的順序，選了種類再打就照那一種讀，Enter 直接建立', async () => {
      const p = await start(), box = await plus(p);
      await p.locator('.sh-q-g[aria-busy="false"]').waitFor();
      const names = await p.locator('.sh-q').allTextContents(), want = ['待辦', '日程', '筆記', '手帳', '專案', '目標', '自動化', '專注']; assert.deepEqual(names.filter((n) => want.includes(n)), want); assert.ok(!names.includes('收件箱'), '收件箱打了字才出現');
      await p.locator('.sh-q', { hasText: '待辦' }).click(); assert.match(await box.getAttribute('placeholder'), /繳房租/); await p.keyboard.type('明天下午三點繳房租'); await p.keyboard.press('Enter'); await p.waitForSelector('.sh-cap', { state: 'detached' });
      const [t] = await p.all('task'); assert.deepEqual([t.title, t.due, t.dueTime], ['繳房租', await p.day(1), '15:00'], '沒等判斷完就按 Enter 也讀得到時間'); assert.equal((await p.all('event')).length, 0); assert.match(await p.textContent('.cz-toasts'), /繳房租/); assert.deepEqual(p.errors, []);
    }),
    T('自己判斷是日程，點一下改成待辦，預覽跟著換；再點一次回到自動', async () => {
      const p = await start('phone'), box = await plus(p); assert.equal(await p.evaluate(() => document.activeElement?.tagName), 'BUTTON', '手機先看格子，不跳鍵盤'); await box.click(); await write(p, box, '明天晚上六點和小安吃飯'); assert.equal(await on(p), '日程'); assert.match(await p.textContent('.sh-plan'), /明天・18:00/);
      await p.locator('.sh-to button', { hasText: '待辦' }).click(); await p.waitForTimeout(350); assert.equal(await on(p), '待辦'); assert.match(await p.textContent('.sh-plan'), /和小安吃飯/); await p.locator('.sh-to button', { hasText: '待辦' }).click(); await p.waitForTimeout(350); assert.equal(await on(p), '日程'); assert.deepEqual(await overflow(p), []);
      await p.getByRole('button', { name: '建立', exact: true }).click(); await p.locator('.sh-cap').waitFor({ state: 'detached' }); const [e] = await p.all('event'); assert.equal(e.title, '和小安吃飯'); await p.locator('.cz-toasts button', { hasText: '復原' }).click(); await p.waitForTimeout(200); assert.equal((await p.all('event')).length, 0); assert.deepEqual(p.errors, []);
    }),
    T('一次好幾件、看不出來的放收件箱、關掉再打開字還在', async () => {
      const p = await start('desktop'), box = await plus(p); await write(p, box, '忽然想到可以把陽台改成小花園'); assert.equal(await on(p), '收件箱'); assert.equal(await p.locator('.sh-plan').count(), 0); await p.keyboard.press('Escape'); await p.waitForSelector('.sh-cap', { state: 'detached' }); const again = await plus(p); assert.equal(await again.inputValue(), '忽然想到可以把陽台改成小花園');
      await p.getByRole('button', { name: '放進收件箱' }).click(); await p.locator('.sh-cap').waitFor({ state: 'detached' }); assert.equal((await p.all('inbox')).length, 1); const b2 = await plus(p); assert.equal(await b2.inputValue(), '', '存好就清掉'); await write(p, b2, '買牛奶\n下週一交報告\n後天早上九點看牙醫');
      await p.locator('.sh-plan').first().waitFor();
      assert.equal(await p.locator('.sh-plan').count(), 3); assert.equal(await p.locator('.sh-to .is-on').count(), 0); await p.getByRole('button', { name: '建立 3 項' }).click(); await p.locator('.sh-cap').waitFor({ state: 'detached' }); assert.equal((await p.all('task')).length, 2); assert.equal((await p.all('event')).length, 1); assert.deepEqual(p.errors, []);
    }),
    T('筆記：空的直接開一篇；打了字就存成內容，Enter 是換行', async () => {
      const p = await start(), box = await plus(p); await p.locator('.sh-q', { hasText: '筆記' }).click(); await p.waitForFunction(() => /#\/notes\/./.test(location.hash)); await p.waitForTimeout(300);
      const b = await plus(p); await write(p, b, '讀書心得'); await p.locator('.sh-to button', { hasText: '筆記' }).click(); await p.keyboard.press('Enter'); await p.keyboard.type('第一章很好看'); await p.waitForTimeout(300); assert.equal(await b.inputValue(), '讀書心得\n第一章很好看'); await p.keyboard.press('Control+Enter'); await p.locator('.sh-cap').waitFor({ state: 'detached' });
      const n = (await p.all('note')).find((x) => x.title === '讀書心得'); assert.match(JSON.stringify(n.blocks), /第一章很好看/); assert.ok(box); assert.deepEqual(p.errors, []);
    }),
    T('專案和目標建好就打開；自動化把這句話帶過去；專注直接開始', async () => {
      const p = await start('desktop'), to = async (t, name) => { await p.evaluate(() => { location.hash = '#/today'; }); await p.waitForTimeout(350); const b = await plus(p); await write(p, b, t); await p.locator('.sh-to button', { hasText: name }).click(); await p.waitForTimeout(350); };
      await to('搬家', '專案'); await p.getByRole('button', { name: '建立', exact: true }).click(); await p.waitForFunction(() => /#\/projects\/./.test(location.hash)); assert.equal((await p.all('project'))[0].title, '搬家');
      await to('這個月讀完三本書', '目標'); await p.getByRole('button', { name: '建立', exact: true }).click(); await p.waitForFunction(() => /#\/planner\/goal\/./.test(location.hash)); assert.equal((await p.all('goal')).length, 1);
      await to('每天早上七點整理待辦', '自動化'); await p.waitForFunction(() => location.hash.startsWith('#/flow/new')); await p.waitForTimeout(600); assert.match(decodeURIComponent(await p.evaluate(() => location.hash)) + await p.evaluate(() => document.querySelector('#fs-new-t')?.value || ''), /每天早上七點整理待辦/);
      await to('25 分鐘 寫報告', '專注'); await p.getByRole('button', { name: '開始專注' }).click(); await p.waitForTimeout(400); assert.ok(await p.evaluate(async () => { const c = await import('/chizu/modules/focus/clock.mjs'); return c.isRunning(c.now()) && c.now().minutes === 25; })); assert.deepEqual(p.errors, []);
    }),
    T('鍵盤：Alt+N 打開、方向鍵選格子；圖片只能放收得下的地方', async () => {
      const p = await start(); await p.keyboard.press('Alt+n'); await p.waitForSelector('.sh-cap');
      assert.ok(await p.evaluate(() => document.activeElement?.matches('.sh-cap-in textarea')), '打開時可以直接打字');
      await p.locator('.sh-q', { hasText: '待辦' }).waitFor();
      await p.locator('.sh-q', { hasText: '日程' }).waitFor();
      const now = () => p.evaluate(() => document.activeElement.textContent); await p.keyboard.press('ArrowDown'); assert.equal(await now(), '待辦'); await p.keyboard.press('ArrowRight'); assert.equal(await now(), '日程'); await p.keyboard.press('ArrowDown'); assert.notEqual(await now(), '日程'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); assert.equal(await p.evaluate(() => document.activeElement.tagName), 'TEXTAREA');
      const [pick] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: '圖片' }).click()]); await pick.setFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') }); await p.waitForTimeout(500); assert.deepEqual((await p.locator('.sh-to button').allTextContents()).slice(0, 3), ['芝芝', '收件箱', '筆記']); assert.equal(await on(p), '收件箱'); await p.getByRole('button', { name: '放進收件箱' }).click(); await p.locator('.sh-cap').waitFor({ state: 'detached' }); const [i] = await p.all('inbox'); assert.equal(i.files?.length || i.fileIds?.length || 0, 1); assert.deepEqual(p.errors, []);
    })
  ]);
});

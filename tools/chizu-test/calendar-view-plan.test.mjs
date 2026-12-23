// 排進日曆：待辦拖進來、用選單排、鍵盤搬移、重複的要問改哪幾次、鎖住的拖不動。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { desk } from './calendar-view-kit.mjs';

await withBrowser(async ({ open }) => {
  const { page, show, wipe, add, get, rect, drag, cell, chip, slot, piece, home } = await desk(open);

  await test('把還沒排的待辦拖進來，就排進那個時間；用選單也可以', async () => {
    await wipe(); await show('week'); const id = await page.evaluate(() => S.create('task', { title: '寫報告', status: 'todo', estimate: 90 }).id); await page.waitForTimeout(250); await home(); const t = await rect('.cv-loose'); await drag([t.x + 120, t.y + 20], await slot('2026-12-24', 13), { steps: 14 });
    const task = await page.evaluate((i) => S.peek(i), id); assert.equal(task.plannedAt.slice(0, 16), '2026-12-24T13:00'); assert.equal(await page.locator('.is-cur .cv-pc.is-task:has-text("寫報告")').count(), 1); assert.equal(await page.locator('.cv-loose').count(), 0);
    const other = await page.evaluate(() => S.create('task', { title: '回信', status: 'todo', estimate: 15 }).id); await page.locator('.cv-loose').waitFor(); await page.getByRole('button', { name: '把「回信」排進時間' }).click(); await page.getByText('自己選時間').waitFor(); await page.locator('.cz-pop [role^=menuitem], .cz-pop button').first().click(); await page.waitForTimeout(300); const at = await page.evaluate((i) => S.peek(i).plannedAt, other); assert.match(String(at), /T\d\d:\d\d/, '選單給的空檔也排得進去');
  });
  await test('有期限的待辦拖到月曆的某一天：排進那天，期限不變', async () => {
    await wipe(); const id = await page.evaluate(() => S.create('task', { title: '交報告', status: 'todo', estimate: 60, due: '2026-12-31' }).id); await show('month'); await page.locator('.cv-loose').waitFor(); await page.locator('.cv-loose').scrollIntoViewIfNeeded(); const t = await rect('.cv-loose'); await drag([t.x + 120, t.y + 20], await cell('2026-12-24'), { steps: 14 }); await page.waitForTimeout(300);
    const k = await page.evaluate((i) => { const x = S.peek(i); return [x.due, x.plannedAt?.slice(0, 10)]; }, id); assert.deepEqual(k, ['2026-12-31', '2026-12-24']); await show('week');
  });
  await test('鍵盤：Alt 加方向鍵一次搬十五分鐘或一天', async () => {
    await wipe(); const id = await add('慢跑', 0, '09:00', '09:45'); await page.waitForTimeout(250); const p = page.locator('.is-cur .cv-pc:has-text("慢跑")'); await p.focus(); await page.keyboard.press('Alt+ArrowDown'); await page.waitForTimeout(250); assert.equal((await get(id))[0], '2026-12-23T09:15');
    await page.locator('.is-cur .cv-pc:has-text("慢跑")').focus(); await page.keyboard.press('Alt+ArrowRight'); await page.waitForTimeout(250); assert.deepEqual((await get(id)).slice(0, 2), ['2026-12-24T09:15', '2026-12-24T10:00']);
  });
  await test('重複的日程：拖完先問改哪幾次；取消就回到原位，只改這次就只動這次', async () => {
    await wipe(); await show('month'); const id = await add('瑜伽', -7, '19:00', '20:00', { recurrence: { freq: 'weekly', interval: 1, byWeekday: [3] } }); await page.waitForTimeout(300); const on = (d) => page.locator(`.is-cur .cv-chip:has-text("瑜伽")`).evaluateAll((l) => l.map((e) => e.style.gridColumn + e.closest('.cv-wk').querySelector('.cv-cell').dataset.date)), third = async () => { const b = await page.locator('.is-cur .cv-chip:has-text("瑜伽")').nth(1).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const before = await on(); assert.equal(before.length, 3); await drag(await third(), await cell('2026-12-25')); await page.getByText('只有這一次').waitFor(); await page.keyboard.press('Escape'); await page.waitForTimeout(400); assert.deepEqual(await on(), before); assert.equal(await page.locator('.is-cur .is-hole').count(), 0, '取消後不留半透明的影子');
    await drag(await third(), await cell('2026-12-25')); await page.getByText('只有這一次').click(); await page.waitForTimeout(500); const after = await on(); assert.equal(after.filter((x) => before.includes(x)).length, 2); assert.ok(after.some((x) => x.startsWith('5 '))); assert.equal((await get(id))[0], '2026-12-16T19:00', '原本那一串沒有動');
  });
  await test('鎖住的拖不動；沒有錯誤', async () => { await wipe(); await show('week'); const id = await add('考試', 0, '09:00', '11:00', { locked: true }); await page.waitForTimeout(250); await home(); const p = await piece('考試'); await drag(p, [p[0], p[1] + 104]); assert.equal((await get(id))[0], '2026-12-23T09:00'); assert.deepEqual(page.errors.filter((e) => !/mascot|404/.test(e)), []); });
});

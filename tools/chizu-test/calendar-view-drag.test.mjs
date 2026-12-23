// 日曆上的拖曳：月曆改日期、拉長、拖出好幾天；時間格線搬移、拉長、拖出新日程；Esc 取消。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { desk, clean } from './calendar-view-kit.mjs';

await withBrowser(async ({ open }) => {
  const { page, at, show, wipe, add, get, rect, drag, cell, chip, slot, piece, home } = await desk(open);

  await test('月曆：拖到別天只改日期；可以復原；按 Esc 就當沒拖過', async () => {
    await wipe(); const id = await add('牙醫', 0, '15:00', '16:00'); await page.waitForTimeout(200);
    await drag(await chip('牙醫'), await cell(await at(2)), { esc: true }); assert.deepEqual(await get(id), ['2026-12-23T15:00', '2026-12-23T16:00', false]);
    await drag(await chip('牙醫'), await cell(await at(2))); assert.deepEqual(await get(id), ['2026-12-25T15:00', '2026-12-25T16:00', false]);
    await page.getByRole('button', { name: '復原' }).last().click(); await page.waitForFunction((i) => S.peek(i).startAt.startsWith('2026-12-23'), id);
  });
  await test('月曆：拉長條的尾巴改天數；在空白處拖出好幾天就開始新增', async () => {
    await wipe(); const id = await add('台南', -2, null, 0), b = await (async () => { await page.waitForTimeout(200); return rect('.is-cur .cv-chip:has-text("台南") [data-edge=end]'); })(); await drag([b.x + 4, b.y + 10], await cell(await at(0))); assert.deepEqual(await get(id), ['2026-12-21', '2026-12-23', true]);
    await drag(await cell('2026-12-08'), await cell('2026-12-10')); await page.locator('.cz-sheet, .cz-pop').last().waitFor(); const text = await page.locator('.cz-sheet, .cz-pop').last().innerText(); assert.match(text, /12[/月]8/); assert.match(text, /12[/月]10/); await page.evaluate(() => U.closeAll()); await page.waitForTimeout(300);
  });
  await test('週：搬到別天別的時間，十五分鐘一格；拉長下緣；靠近別人的開頭會貼齊', async () => {
    await wipe(); await show('week'); const id = await add('讀書', 0, '10:00', '11:00'), x = await add('開會', 2, '14:10', '15:00'); await page.waitForTimeout(250); await home(); await page.waitForTimeout(80);
    const p = await piece('讀書'), to = await slot('2026-12-25', 13); await drag(p, [to[0], to[1] + 12 + 5]); assert.deepEqual((await get(id)).slice(0, 2), ['2026-12-25T13:00', '2026-12-25T14:00']);
    const e = await piece('讀書', 'end'), z = await slot('2026-12-25', 14.75); await drag(e, z); assert.equal((await get(id))[1], '2026-12-25T14:45');
    const e2 = await piece('讀書', 'end'), y = await slot('2026-12-25', 14.2); await drag(e2, y); assert.equal((await get(id))[1], '2026-12-25T14:10', '貼到 14:10 開始的「開會」'); assert.ok(x);
  });
  await test('週：拖到最上面變成整天，拖回格子又有時間', async () => {
    await wipe(); const id = await add('搬家', 0, '10:00', '12:00'); await page.waitForTimeout(250); await home(); await page.waitForTimeout(80); const head = await rect('.cv-t-h'), p = await piece('搬家');
    await drag(p, [p[0], head.y + head.height - 8]); assert.deepEqual(await get(id), ['2026-12-23', '2026-12-23', true]); const c = await chip('搬家'); await drag(c, await slot('2026-12-24', 11)); assert.deepEqual(await get(id), ['2026-12-24T11:00', '2026-12-24T12:00', false]);
  });
  await test('週：在空白處拖出一段就帶著時間新增；點一下是一小時', async () => {
    await wipe(); await page.waitForTimeout(150); await home(); await page.waitForTimeout(80); const a = await slot('2026-12-22', 13), b = await slot('2026-12-22', 14.5); await drag(a, b); await page.locator('.cz-sheet, .cz-pop').last().waitFor(); assert.match((await page.locator('.cz-sheet, .cz-pop').last().innerText()).replace(/\s/g, ''), /13:00.*14:30/); await page.evaluate(() => U.closeAll()); await page.waitForTimeout(350);
    assert.equal(await page.locator('.is-cur .cv-draft').count(), 0, '取消後不留影子'); const c = await slot('2026-12-24', 15.6); await page.mouse.click(...c); await page.locator('.cz-sheet, .cz-pop').last().waitFor(); assert.match((await page.locator('.cz-sheet, .cz-pop').last().innerText()).replace(/\s/g, ''), /15:30.*16:30/); await page.evaluate(() => U.closeAll()); await page.waitForTimeout(350);
  });
  await test('整段操作下來沒有錯誤', () => assert.deepEqual(clean(page.errors), []));
});

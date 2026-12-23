// 輪班表、課程表、日曆牆（含全年）、手機的月曆、一年五百筆的速度。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';
import { setup, goTo, titleOf, addEvent, clean } from './calendar-view-kit.mjs';

await withBrowser(async ({ open }) => {
  const [desk, phone] = await Promise.all([open({ size: 'desktop', path: '/chizu/#/calendar' }), open({ size: 'phone', path: '/chizu/#/calendar' })]);
  for (const p of [desk, phone]) { p.setDefaultTimeout(7000); await p.waitForTimeout(400); await setup(p); }
  const go = goTo, title = titleOf, add = addEvent;

  await test('輪班：照順序排一整個月，點一下換下一種；課程表把每週的課排進節次', async () => {
    await go(desk, '#/calendar/2027-02-10?v=shifts', 900); await desk.evaluate(async () => { const m = await import('/chizu/modules/calendar/views/shifts.mjs'); m.fillShifts('me', ['early', 'late', 'off'], '2027-02-01', '2027-02-28'); }); await desk.waitForTimeout(250); const cell = desk.locator('.cv-shm [data-date="2027-02-02"]'); assert.match(await cell.innerText(), /晚/); await cell.click(); await desk.waitForTimeout(150); assert.match(await cell.innerText(), /夜/); assert.equal(await desk.evaluate(() => S.where('event', (e) => e.shift).length), 28);
    await add(desk, { title: '微積分', category: 'study', startAt: '2027-02-01T09:10:00+08:00', endAt: '2027-02-01T11:10:00+08:00', recurrence: { freq: 'weekly', interval: 1, byWeekday: [1] } }); await go(desk, '#/calendar/2027-02-10?v=classes', 900); const g = await desk.locator('.cv-cls-i:has-text("微積分")').evaluate((e) => [e.style.gridColumn, e.style.gridRow]); assert.deepEqual(g, ['2', '3 / 5']);
  });
  await test('日曆牆：捲到別的月份，標題跟著換；跳回今天也對', async () => {
    await go(desk, '#/calendar/2027-02-10?v=wall', 900); await desk.locator('.cv-w-b').evaluate((e) => { e.scrollTop += e.clientHeight * 1.6; }); await desk.waitForTimeout(700); assert.doesNotMatch(await title(desk), /2027年2月/); await desk.getByRole('button', { name: '今天', exact: true }).click(); await desk.waitForTimeout(400); assert.equal(await desk.locator('.cv-w .cv-cell.is-today').count(), 1);
  });
  await test('日曆牆的全年：一年一頁；點日期看那天；上下鍵換月份；長條拖到別天就改日期', async () => {
    await desk.evaluate(() => { U.closeAll(); G.set('cal.wallZoom', 'year'); }); const id = await add(desk, { title: '環島', allDay: true, startAt: '2027-05-04', endAt: '2027-05-07' }); await go(desk, '#/calendar/2027-05-11?v=wall', 900);
    assert.match(await title(desk), /^2027年$/); assert.equal(await desk.locator('.is-cur .cv-yw-r').count(), 12); const cell = (d) => desk.locator(`.is-cur .cv-cell[data-date="${d}"]`), mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const from = await mid(desk.locator('.is-cur .cv-chip:has-text("環島")')), a = await mid(cell('2027-05-06')), b = await mid(cell('2027-05-13')); await desk.mouse.move(...from); await desk.mouse.down(); await desk.mouse.move(from[0] + 8, from[1]); await desk.mouse.move(from[0] + b[0] - a[0], from[1], { steps: 8 }); await desk.waitForTimeout(80); await desk.mouse.up(); await desk.waitForTimeout(350);
    assert.deepEqual(await desk.evaluate((i) => [S.peek(i).startAt, S.peek(i).endAt], id), ['2027-05-11', '2027-05-14']);
    await cell('2027-05-12').click({ position: { x: 14, y: 8 } }); await desk.waitForTimeout(250); assert.match(await desk.locator('.cz-pop').last().innerText(), /5月12日[\s\S]*環島/); await desk.keyboard.press('Escape'); await desk.waitForTimeout(250);
    await cell('2027-05-12').focus(); await desk.keyboard.press('ArrowDown'); await desk.waitForTimeout(250); assert.match(await desk.evaluate(() => location.hash), /2027-06-12/); await desk.getByRole('button', { name: '後一年' }).click(); await desk.waitForTimeout(400); assert.match(await title(desk), /^2028年$/);
    await phone.evaluate(() => G.set('cal.wallZoom', 'year')); await go(phone, '#/calendar/2027-05-11?v=wall', 700); assert.equal(await phone.locator('.is-cur .cv-yt-m').count(), 12); assert.deepEqual(await overflow(phone), []); for (const p of [desk, phone]) await p.evaluate(() => G.set('cal.wallZoom', 'two'));
  });
  await test('手機：選日期看那天；左右滑換月；月曆收成一週再展開；版面不超出', async () => {
    await add(phone, { title: '看電影', startAt: '2027-03-18T19:00:00+08:00', endAt: '2027-03-18T21:00:00+08:00' }); await go(phone, '#/calendar/2027-03-05?v=month'); await phone.locator('.is-cur [data-date="2027-03-18"]').click(); await phone.waitForTimeout(200); assert.match(await phone.locator('.cv-dl').innerText(), /3月18日[\s\S]*看電影/);
    const box = await phone.locator('.cv-pm-b').boundingBox(), swipe = async (dx, dy) => { const c = await phone.context().newCDPSession(phone), x = box.x + box.width / 2, y = box.y + 60, t = (type, a, b) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: a, y: b }] }); await t('touchStart', x, y); for (let i = 1; i <= 8; i++) await t('touchMove', x + (dx * i) / 8, y + (dy * i) / 8); await t('touchEnd'); await phone.waitForTimeout(550); };
    await swipe(-180, 4); assert.match(await title(phone), /4月/); await swipe(180, 4); assert.match(await title(phone), /3月/); const tall = (await phone.locator('.cv-pm-b').boundingBox()).height; await swipe(4, -170); assert.ok((await phone.locator('.cv-pm-b').boundingBox()).height < tall / 2, '往上推收成一週'); await phone.getByRole('button', { name: '展開月曆' }).click(); await phone.waitForTimeout(500); assert.equal((await phone.locator('.cv-pm-b').boundingBox()).height, tall);
    for (const v of ['month', 'week', 'day', 'three', 'list', 'year', 'timeline', 'gantt', 'heat', 'classes', 'shifts', 'wall']) { await go(phone, `#/calendar/2027-03-18?v=${v}`, 500); assert.deepEqual(await overflow(phone), [], v); }
  });
  await test('一年五百筆：換月份每次都在 120 毫秒內畫好，也沒有錯誤', async () => {
    await desk.evaluate(() => S.tx('很多', () => { for (let i = 0; i < 500; i++) { const d = T.addDays('2027-01-01', Math.floor(i * 0.73)); S.create('event', { title: `日程 ${i}`, startAt: T.atISO(d, `${8 + (i % 11)}`.padStart(2, '0') + ':00'), endAt: T.atISO(d, `${9 + (i % 11)}`.padStart(2, '0') + ':30'), allDay: false, category: ['work', 'study', 'life'][i % 3] }); } })); await go(desk, '#/calendar/2027-05-10?v=month', 700);
    const times = []; for (let i = 0; i < 6; i++) { times.push(await desk.evaluate(async () => { const t = performance.now(); document.querySelector('[aria-label="後一個月"]').click(); await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); return performance.now() - t; })); await desk.waitForTimeout(320); }
    const mid = times.sort((a, b) => a - b)[3]; assert.ok(mid < 120, `中位數 ${mid.toFixed(0)} 毫秒`); for (const p of [desk, phone]) assert.deepEqual(clean(p.errors), []);
  });
});

// 日曆上的手指操作：按住再拖才會搬、快滑是捲動、停在邊緣翻到隔天、長按跳出選單。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

await withBrowser(async ({ open }) => {
  await test('手機：按住再拖才會搬，快滑是捲動；拖到右邊邊緣會翻到隔天；按住不動跳出選單', async () => {
    const phone = await open({ size: 'phone', path: '/chizu/#/calendar/2026-12-23?v=day' }); phone.setDefaultTimeout(7000); await phone.locator('.cv-t-s').first().waitFor({ timeout: 20000 }); await phone.evaluate(async () => { const [s, t, u] = await Promise.all(['core/store', 'core/time', 'core/ui'].map((p) => import(`/chizu/${p}.mjs`))); Object.assign(window, { S: s.store, T: t, U: u }); });
    const id = await phone.evaluate(() => S.create('event', { title: '練琴', timezone: 'Asia/Taipei', startAt: T.atISO('2026-12-23', '14:00'), endAt: T.atISO('2026-12-23', '15:00'), allDay: false }).id), start = () => phone.evaluate((i) => S.peek(i).startAt.slice(0, 16), id), cdp = await phone.context().newCDPSession(phone);
    const finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), spot = async () => { await phone.waitForTimeout(200); await phone.evaluate(() => { document.querySelector('.cv-t-s').scrollTop = 12 * 52; }); await phone.waitForTimeout(120); const b = await phone.locator('.is-cur .cv-pc:has-text("練琴")').boundingBox(); return [b.x + b.width / 2, b.y + 20]; };
    const slide = async (from, to, wait) => { await finger('touchStart', ...from); await phone.waitForTimeout(wait); for (let i = 1; i <= 8; i++) { await finger('touchMove', from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8); await phone.waitForTimeout(16); } };
    let p = await spot(); await slide(p, [p[0], p[1] + 104], 0); await finger('touchEnd'); await phone.waitForTimeout(400); assert.equal(await start(), '2026-12-23T14:00', '快滑不搬');
    p = await spot(); await slide(p, [p[0], p[1] + 104], 420); await finger('touchEnd'); await phone.waitForTimeout(400); assert.equal(await start(), '2026-12-23T16:00');
    p = await spot(); await slide(p, [384, p[1]], 420); await phone.waitForTimeout(1000); await finger('touchEnd'); await phone.waitForTimeout(500); assert.equal(await start(), '2026-12-24T16:00', '停在右邊邊緣就到隔天');
    p = await spot(); await finger('touchStart', ...p); await phone.waitForTimeout(650); await finger('touchEnd'); await phone.waitForTimeout(400); assert.ok(await phone.locator('.cz-sheet, .cz-pop').count() > 0, '長按有選單'); assert.deepEqual(phone.errors.filter((e) => !/mascot|404/.test(e)), []); await phone.context().close();
  });
  await test('平板：月曆上按住一條再拖，換到別天；輕點日期看那天', async () => {
    const pad = await open({ size: 'tablet', path: '/chizu/#/calendar/2026-12-23?v=month' }); pad.setDefaultTimeout(7000); await pad.waitForTimeout(500); await pad.evaluate(async () => { const [s, t] = await Promise.all(['core/store', 'core/time'].map((p) => import(`/chizu/${p}.mjs`))); Object.assign(window, { S: s.store, T: t }); });
    const id = await pad.evaluate(() => S.create('event', { title: '看展', timezone: 'Asia/Taipei', startAt: T.atISO('2026-12-16', '14:00'), endAt: T.atISO('2026-12-16', '15:00'), allDay: false }).id), cdp = await pad.context().newCDPSession(pad), finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }); await pad.waitForTimeout(300);
    const a = await pad.locator('.is-cur .cv-chip:has-text("看展")').boundingBox(), b = await pad.locator('.is-cur .cv-cell[data-date="2026-12-18"]').boundingBox(), from = [a.x + 40, a.y + 11], to = [b.x + 40, b.y + 60]; await finger('touchStart', ...from); await pad.waitForTimeout(450); for (let i = 1; i <= 8; i++) { await finger('touchMove', from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8); await pad.waitForTimeout(16); } await finger('touchEnd'); await pad.waitForTimeout(500);
    assert.equal(await pad.evaluate((i) => S.peek(i).startAt.slice(0, 16), id), '2026-12-18T14:00'); await pad.locator('.is-cur .cv-cell[data-date="2026-12-18"]').tap({ position: { x: 40, y: 90 } }); await pad.waitForTimeout(300); assert.match(await pad.locator('.cv-dl').innerText(), /12月18日[\s\S]*看展/); assert.deepEqual(pad.errors.filter((e) => !/mascot|404/.test(e)), []);
  });
});

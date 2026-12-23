// 日程頁：網址、記住檢視、圖層、找日程、手機的月曆、輪班表、課程表、日曆牆、一年五百筆的速度。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const setup = (page) => page.evaluate(async () => { const [s, t, u, g, l] = await Promise.all(['core/store', 'core/time', 'core/ui', 'core/settings', 'modules/calendar/layers'].map((p) => import(`/chizu/${p}.mjs`))); Object.assign(window, { S: s.store, T: t, U: u, G: g.settings, L: l }); });
await withBrowser(async ({ open }) => {
  const [desk, phone] = await Promise.all([open({ size: 'desktop', path: '/chizu/#/calendar' }), open({ size: 'phone', path: '/chizu/#/calendar' })]);
  for (const p of [desk, phone]) { p.setDefaultTimeout(7000); await p.waitForTimeout(400); await setup(p); }
  const go = async (p, h, ms = 450) => { await p.evaluate((x) => { U.closeAll(); location.hash = x; }, h); await p.waitForTimeout(ms); }, title = (p) => p.locator('.cv-h1').innerText(), add = (p, data) => p.evaluate((d) => S.create('event', { timezone: 'Asia/Taipei', allDay: false, ...d }).id, data);

  await test('從連結打開某一個日程；捷徑直接開始新增；檢視會記住', async () => {
    const id = await add(desk, { title: '校外教學', startAt: '2027-03-05T09:00:00+08:00', endAt: '2027-03-05T12:00:00+08:00' }); await go(desk, `#/calendar/2027-03-05/${id}`, 900); assert.match(await desk.locator('.cz-sheet, .cz-pop').last().innerText(), /校外教學/); assert.equal(await desk.evaluate(() => location.hash.split('?')[0]), '#/calendar/2027-03-05'); assert.match(await title(desk), /2027年3月/);
    await go(desk, '#/calendar?new=1', 900); assert.equal(await desk.locator('.cz-sheet, .cz-pop').count(), 1); await go(desk, '#/calendar/2027-03-05?v=week'); await go(desk, '#/today'); await go(desk, '#/calendar/2027-03-05'); assert.equal(await desk.locator('.cv.v-week').count(), 1); await go(desk, '#/calendar/2027-03-05?v=month');
  });
  await test('圖層：關掉待辦或某個行事曆就看不到；農曆生日換算到當年', async () => {
    const r = await desk.evaluate(async () => { S.create('task', { title: '交作業', status: 'todo', due: '2027-03-10' }); const c = S.create('calendar', { title: '社團', color: '#A9CBE0' }); S.create('event', { title: '社課', startAt: '2027-03-10T18:00:00+08:00', endAt: '2027-03-10T20:00:00+08:00', allDay: false, calendarId: c.id }); const names = () => L.itemsIn('2027-03-10').map((i) => i.title).sort().join(); const a = names(); G.set('cal.showTasks', false); const b = names(); S.update(c.id, { hidden: true }); const d = names(); G.set('cal.showTasks', true); return [a, b, d, L.birthdayIn({ birthday: '08-15', birthdayLunar: true }, 2026).date, L.birthdayIn({ birthday: '2000-02-29' }, 2027), L.birthdayIn({ birthday: '1990-10-03', birthdayLunar: true }, 2026).date]; });
    assert.deepEqual(r.slice(0, 3), ['交作業,社課', '社課', '']); assert.equal(r[3], '2026-09-25', '只有月日的農曆生日'); assert.deepEqual(r[4], { date: '2027-02-28', age: 27 }); assert.equal(r[5], '2026-09-25', '有年份的先換成農曆再找今年');
  });
  await test('紀念日每年都標；節日不重複放；習慣可以在日曆上打卡', async () => {
    const r = await desk.evaluate(() => { S.create('countdown', { title: '結婚紀念日', mode: 'yearly', date: '2015-06-20' }); S.create('countdown', { title: '春節', mode: 'yearly', festival: '春節', date: '2027-02-06' }); S.create('countdown', { title: '農曆生日', mode: 'yearly', date: '1968-09-15', lunar: { year: 1968, month: 8, day: 15, leap: false } }); const day = (a, b) => L.itemsIn(a, b).filter((i) => i.type === 'mark').map((i) => [i.title, i.from, i.note].join()); return [day('2026-01-01', '2028-12-31'), day('2027-02-06')]; });
    assert.deepEqual(r[0], ['結婚紀念日,2026-06-20,11 週年', '農曆生日,2026-09-25,', '結婚紀念日,2027-06-20,12 週年', '農曆生日,2027-09-15,', '結婚紀念日,2028-06-20,13 週年', '農曆生日,2028-10-03,']); assert.deepEqual(r[1], []);
    const id = await phone.evaluate(() => { G.set('cal.showHabits', true); return S.create('habit', { title: '喝水', target: 8, unit: '杯', logs: {} }).id; }), day = await phone.evaluate(() => T.today()); await go(phone, `#/calendar/${day}?v=month`); const chip = phone.locator('.cv-hb button'); assert.match(await chip.innerText(), /喝水\s*0\/8 杯/); await chip.click(); await phone.waitForTimeout(150); assert.equal(await phone.evaluate(([i, d]) => S.peek(i).logs[d], [id, day]), 1); await phone.evaluate(() => G.set('cal.showHabits', false));
  });
  await test('找日程：名稱、地點、節日、日期都找得到，重複的只列一次', async () => {
    await add(desk, { title: '瑜伽', location: '大安運動中心', startAt: '2026-12-01T19:00:00+08:00', endAt: '2026-12-01T20:00:00+08:00', recurrence: { freq: 'weekly', interval: 1, byWeekday: [2] } }); await desk.getByRole('button', { name: '找日程' }).click(); const box = desk.locator('.cv-find input'), say = async (t) => { await box.fill(t); await desk.waitForTimeout(350); return desk.locator('.cv-find .cv-scroll').innerText(); };
    await box.waitFor(); const a = await say('大安'); assert.equal(a.match(/瑜伽/g).length, 1); assert.match(a, /每週二/); assert.match(await say('中秋節'), /9月|10月/); assert.match(await say('3/5'), /3月5日/); assert.match(await say('沒有這個東西'), /找不到/); await desk.keyboard.press('Escape'); await desk.waitForTimeout(200); assert.equal(await desk.locator('.cv-find').count(), 0);
  });
  await test('輪班：照順序排一整個月，點一下換下一種；課程表把每週的課排進節次', async () => {
    await go(desk, '#/calendar/2027-02-10?v=shifts', 900); await desk.evaluate(async () => { const m = await import('/chizu/modules/calendar/views/shifts.mjs'); m.fillShifts('me', ['early', 'late', 'off'], '2027-02-01', '2027-02-28'); }); await desk.waitForTimeout(250); const cell = desk.locator('.cv-shm [data-date="2027-02-02"]'); assert.match(await cell.innerText(), /晚/); await cell.click(); await desk.waitForTimeout(150); assert.match(await cell.innerText(), /夜/); assert.equal(await desk.evaluate(() => S.where('event', (e) => e.shift).length), 28);
    await add(desk, { title: '微積分', category: 'study', startAt: '2027-02-01T09:10:00+08:00', endAt: '2027-02-01T11:10:00+08:00', recurrence: { freq: 'weekly', interval: 1, byWeekday: [1] } }); await go(desk, '#/calendar/2027-02-10?v=classes', 900); const g = await desk.locator('.cv-cls-i:has-text("微積分")').evaluate((e) => [e.style.gridColumn, e.style.gridRow]); assert.deepEqual(g, ['2', '3 / 5']);
  });
  await test('日曆牆：捲到別的月份，標題跟著換；跳回今天也對', async () => {
    await go(desk, '#/calendar/2027-02-10?v=wall', 900); await desk.locator('.cv-w-b').evaluate((e) => { e.scrollTop += e.clientHeight * 1.6; }); await desk.waitForTimeout(700); assert.doesNotMatch(await title(desk), /2027年2月/); await desk.getByRole('button', { name: '今天', exact: true }).click(); await desk.waitForTimeout(400); assert.equal(await desk.locator('.cv-w .cv-cell.is-today').count(), 1);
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
    const mid = times.sort((a, b) => a - b)[3]; assert.ok(mid < 120, `中位數 ${mid.toFixed(0)} 毫秒`); for (const p of [desk, phone]) assert.deepEqual(p.errors.filter((e) => !/mascot|404/.test(e)), []);
  });
});

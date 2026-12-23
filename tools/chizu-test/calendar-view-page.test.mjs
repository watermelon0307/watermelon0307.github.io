// 日程頁：網址、記住檢視、圖層、名稱不被切到、紀念日、找日程、清單。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { setup, goTo, titleOf, addEvent, clean } from './calendar-view-kit.mjs';

await withBrowser(async ({ open }) => {
  const [desk, phone] = await Promise.all([open({ size: 'desktop', path: '/chizu/#/calendar' }), open({ size: 'phone', path: '/chizu/#/calendar' })]);
  for (const p of [desk, phone]) { p.setDefaultTimeout(7000); await p.waitForTimeout(400); await setup(p); }
  const go = goTo, title = titleOf, add = addEvent;

  await test('從連結打開某一個日程；捷徑直接開始新增；檢視會記住', async () => {
    const id = await add(desk, { title: '校外教學', startAt: '2027-03-05T09:00:00+08:00', endAt: '2027-03-05T12:00:00+08:00' }); await go(desk, `#/calendar/2027-03-05/${id}`, 900); assert.match(await desk.locator('.cz-sheet, .cz-pop').last().innerText(), /校外教學/); assert.equal(await desk.evaluate(() => location.hash.split('?')[0]), '#/calendar/2027-03-05'); assert.match(await title(desk), /2027年3月/);
    await go(desk, '#/calendar?new=1', 900); assert.equal(await desk.locator('.cz-sheet, .cz-pop').count(), 1); await go(desk, '#/calendar/2027-03-05?v=week'); await go(desk, '#/today'); await go(desk, '#/calendar/2027-03-05'); assert.equal(await desk.locator('.cv.v-week').count(), 1); await go(desk, '#/calendar/2027-03-05?v=month');
  });
  await test('圖層：關掉待辦或某個行事曆就看不到；農曆生日換算到當年', async () => {
    const r = await desk.evaluate(async () => { S.create('task', { title: '交作業', status: 'todo', due: '2027-03-10' }); const c = S.create('calendar', { title: '社團', color: '#A9CBE0' }); S.create('event', { title: '社課', startAt: '2027-03-10T18:00:00+08:00', endAt: '2027-03-10T20:00:00+08:00', allDay: false, calendarId: c.id }); const names = () => L.itemsIn('2027-03-10').map((i) => i.title).sort().join(); const a = names(); G.set('cal.showTasks', false); const b = names(); S.update(c.id, { hidden: true }); const d = names(); G.set('cal.showTasks', true); return [a, b, d, L.birthdayIn({ birthday: '08-15', birthdayLunar: true }, 2026).date, L.birthdayIn({ birthday: '2000-02-29' }, 2027), L.birthdayIn({ birthday: '1990-10-03', birthdayLunar: true }, 2026).date]; });
    assert.deepEqual(r.slice(0, 3), ['交作業,社課', '社課', '']); assert.equal(r[3], '2026-09-25', '只有月日的農曆生日'); assert.deepEqual(r[4], { date: '2027-02-28', age: 27 }); assert.equal(r[5], '2026-09-25', '有年份的先換成農曆再找今年');
  });
  await test('名稱放不下時停在完整的字；撞在一起時，露出來的字不會被別張蓋住', async () => {
    const ids = await desk.evaluate(() => [['整理期末報告與簡報資料', '09:10', '12:10', '總圖書館三樓討論室'], ['電話面談之後的紀錄', '10:00', '18:00', '線上會議室'], ['跟設計師對第二版的稿', '10:30', '12:30'], ['把會議紀錄寄給大家', '11:30', '12:00'], ['Weekly planning with everyone', '14:00', '14:30']].map(([title, a, b, place]) => S.create('event', { title, place, timezone: 'Asia/Taipei', startAt: T.atISO('2026-11-18', a), endAt: T.atISO('2026-11-18', b), allDay: false }).id));
    const halves = () => desk.evaluate(() => [...document.querySelectorAll('.is-cur .cv-chip > span, .is-cur .cv-pc b')].flatMap((el) => { const box = (el.tagName === 'B' ? el.parentNode : el).getBoundingClientRect(), t = [...el.childNodes].find((n) => n.nodeType === 3), r = document.createRange(); return [...(t?.data || '')].filter((_, i) => { r.setStart(t, i); r.setEnd(t, i + 1); const q = r.getBoundingClientRect(); return q.width > 0 && q.top < box.bottom - 3 && q.left < box.right - 0.5 && q.right > box.right + 1; }).map((c) => `${el.textContent}：${c}`); }));
    const covered = () => desk.evaluate(() => [...document.querySelectorAll('.is-cur .cv-pc')].flatMap((card) => { card.scrollIntoView({ block: 'center' }); const span = card.querySelector(':scope > span'), clip = span.getBoundingClientRect(), w = document.createTreeWalker(span, NodeFilter.SHOW_TEXT), out = []; for (let n; (n = w.nextNode());) { const r = document.createRange(), line = n.parentNode.getBoundingClientRect(); r.selectNodeContents(n); for (const q of r.getClientRects()) { if (q.width < 2 || q.left >= clip.right || q.top >= Math.min(clip.bottom, line.bottom) - 2) continue; const x1 = Math.min(q.right, clip.right) - 1; if ([0, 0.5, 1].some((k) => { const e = document.elementFromPoint(q.left + 1 + (x1 - q.left - 1) * k, (q.top + q.bottom) / 2); return e && !card.contains(e) && e.closest('.cv-pc'); })) out.push(`${card.innerText.split('\n')[0]}：${n.data}`); } } return out; }));
    for (const v of ['month', 'week', 'three', 'wall']) { await go(desk, `#/calendar/2026-11-18?v=${v}`); await desk.waitForTimeout(300); assert.ok(await desk.locator('.is-cur .cv-chip, .is-cur .cv-pc, .cv-chip').count() > 0, v); assert.deepEqual(await halves(), [], v); assert.deepEqual(await covered(), [], v); }
    await desk.evaluate((l) => l.forEach((i) => S.remove(i)), ids);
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
  await test('清單：捲到別的月份，頁首跟著換；按今天回到最上面', async () => {
    await desk.evaluate(() => S.tx('排', () => Array.from({ length: 40 }, (_, i) => S.create('event', { title: `事情 ${i}`, startAt: T.addDays(T.today(), i * 2), endAt: T.addDays(T.today(), i * 2), allDay: true }))));
    await go(desk, '#/calendar?v=list', 700); const first = await title(desk), box = desk.locator('.cv-ag'); await box.evaluate((e) => { e.scrollTop = 2400; }); await desk.waitForTimeout(300);
    assert.notEqual(await title(desk), first); await desk.getByRole('button', { name: '今天', exact: true }).click(); await desk.waitForTimeout(700); assert.equal(await title(desk), first); assert.ok(await box.evaluate((e) => e.scrollTop) < 20);
  });
  await test('很高的日程捲過頭時，名稱停在看得到的地方', async () => {
    const id = await add(desk, { title: '整天的工作坊', startAt: '2026-11-18T08:00:00+08:00', endAt: '2026-11-18T20:00:00+08:00' }); await go(desk, '#/calendar/2026-11-18?v=week', 700);
    const seen = await desk.evaluate(async () => { const s = document.querySelector('.cv-t-s'); s.scrollTop = 13 * 52; await new Promise((r) => setTimeout(r, 120)); const b = [...document.querySelectorAll('.is-cur .cv-pc b')].find((x) => x.textContent === '整天的工作坊').getBoundingClientRect(); return [b.top - s.getBoundingClientRect().top, b.height]; });
    assert.ok(seen[0] >= 0 && seen[0] < 20, `離上緣 ${seen[0]}`); await desk.evaluate((i) => S.remove(i), id);
  });
  await test('整段操作下來沒有錯誤', () => { for (const p of [desk, phone]) assert.deepEqual(clean(p.errors), []); });
});

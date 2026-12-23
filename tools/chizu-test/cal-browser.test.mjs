// 行事曆引擎在真的瀏覽器裡：同一組計算在 Node 與瀏覽器要得到一樣的答案，而且夠快。
// 瀏覽器的時區故意設成紐約：引擎如果偷用系統時區，這裡就會和 Node 不同。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import * as cal from '../../chizu/cal/index.mjs';

// 會整段丟進瀏覽器執行，不能用到外面的變數
function work(C) {
  const T = 'Asia/Taipei', NY = 'America/New_York', now = '2026-12-23T10:24:00+08:00', at = (time, date = '2026-12-24') => `${date}T${time}:00+08:00`, days = [];
  for (let y = 1900; y <= 2100; y += 4) for (const d of ['01-31', '02-19', '06-21', '09-25', '12-22']) { const date = `${y}-${d}`, l = C.toLunar(date); days.push([date, l && l.monthName + l.dayName + l.ganzhi + l.zodiac, C.solarTerm(date), C.festivals(date).join()].join(' ')); }
  const lesson = { id: 'a', kind: 'event', title: '日文課，第一週', startAt: at('16:00', '2026-12-23'), endAt: at('17:00', '2026-12-23'), timezone: T, allDay: false, busy: 'busy', recurrence: { freq: 'weekly', interval: 1, byWeekday: [3], until: '2027-06-30' }, exceptionDates: ['2026-12-30'], overrides: { '2027-01-06': { startAt: at('18:00', '2027-01-07') } }, reminders: [{ offsetMinutes: 30, channel: 'notification' }] };
  const standup = { id: 'b', kind: 'event', title: 'Standup', startAt: '2026-12-23T09:30:00-05:00', endAt: '2026-12-23T09:45:00-05:00', timezone: NY, allDay: false, busy: 'busy', recurrence: { freq: 'daily', interval: 1, byWeekday: [1, 2, 3, 4, 5] } };
  const moon = { id: 'c', kind: 'event', title: '中秋', startAt: '2026-09-25', endAt: '2026-09-25', timezone: T, allDay: true, busy: 'free', recurrence: { freq: 'lunar-yearly', interval: 1, lunar: { month: 8, day: 15, leap: false } } };
  const list = C.expandAll([lesson, standup, moon], { from: '2026-12-20', to: '2027-12-31', tz: T }), week = C.expandAll([lesson, standup], { from: '2026-12-23', to: '2026-12-31', tz: T }), options = { now, tz: T, days: 7, protect: C.SUGGESTED_PROTECT }, ics = C.toICS([lesson, standup, moon], { tz: T, now, name: '測試' }), back = C.parseICS(new TextEncoder().encode(ics), { tz: T });
  const big5 = new Uint8Array([...new TextEncoder().encode('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20261224T150000\r\nSUMMARY:'), 0xb7, 0x7c, 0xc4, 0xb3, ...new TextEncoder().encode('\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n')]);
  return JSON.parse(JSON.stringify({
    days, terms: C.solarTerms(2026), occurrences: list.map((o) => [o.key, o.date, o.startAt, o.endAt]), rules: [lesson, standup, moon].map((e) => [C.describe(e.recurrence, e.startAt), C.toRRule(e.recurrence, e)]),
    slots: C.freeSlots(week, { ...options, durationMin: 90, limit: 5 }), plans: C.suggest([{ title: '寫報告', estimate: 300, due: '2026-12-28' }, { title: '運動', durationMin: 60 }], week, options).map((p) => [p.name, p.desc, p.items.map((i) => [i.startAt, i.reasons])]), load: C.capacity(week, { from: '2026-12-23', to: '2026-12-29', tz: T }),
    due: C.due(week, { now: at('15:31', '2026-12-23'), tz: T }).map((r) => [r.key, r.at, r.text]), ics, back, big5: C.parseICS(big5, { tz: T }).events[0].title, share: [C.availability(week, { ...options, alsoTz: NY }), C.eventCardText(lesson, { now, tz: T }), C.eventCardText(standup, { now, tz: T })], zones: [C.tzLabel(NY), C.tzNow(now, NY), C.zonedToISO('2027-03-14', '02:30', NY)]
  }));
}

test('瀏覽器和 Node 的答案一樣；五十筆重複日程展開一年在 50 毫秒內', async () => {
  await withBrowser(async ({ browser, url }) => {
    const ctx = await browser.newContext({ timezoneId: 'America/New_York', locale: 'en-US' }), page = await ctx.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => { if (r.status() >= 400 && r.url().includes('/chizu/cal/')) errors.push(r.status() + ' ' + r.url()); });
    await page.goto(url + '/chizu/DEV.md');
    const got = await page.evaluate(async (source) => new Function('C', `return (${source})(C)`)(await import('/chizu/cal/index.mjs')), work.toString()), want = work(cal);
    for (const k of Object.keys(want)) assert.deepEqual(got[k], want[k], k);
    const ms = await page.evaluate(async () => {
      const { expandAll } = await import('/chizu/cal/index.mjs'), rules = [{ freq: 'daily', interval: 1 }, { freq: 'weekly', interval: 1, byWeekday: [1, 3, 5] }, { freq: 'monthly', interval: 1, byWeekday: [3], bySetPos: [2] }], zones = ['Asia/Taipei', 'America/New_York'];
      const events = Array.from({ length: 50 }, (_, i) => ({ id: 'e' + i, title: 'x', startAt: `2026-01-01T${String(8 + (i % 12)).padStart(2, '0')}:00:00+08:00`, endAt: `2026-01-01T${String(9 + (i % 12)).padStart(2, '0')}:00:00+08:00`, timezone: zones[i % 2], recurrence: rules[i % 3] })), times = [];
      for (let i = 0; i < 7; i++) { const t = performance.now(); expandAll(events, { from: '2026-01-01', to: '2026-12-31', tz: 'Asia/Taipei' }); times.push(performance.now() - t); }
      return times;
    });
    assert.ok(Math.min(...ms) < 50, ms.map((x) => x.toFixed(1)).join('、'));
    assert.deepEqual(errors, []);
  });
});

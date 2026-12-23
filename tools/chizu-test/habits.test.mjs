// 習慣島：哪天該做、做到了沒、跳過與暫停、補記、提醒只在該做的時候響。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('頻率、數量、想少做、跳過、暫停、補記、提醒', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/DEV.md' });
    const r = await page.evaluate(async () => {
      const [{ store, ready }, L, t] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/habits/logic.mjs'), import('/chizu/core/time.mjs')]); await ready;
      const T = t.today(), back = (n) => t.addDays(T, -n), mk = (d) => store.create('habit', { title: '習慣', logs: {}, createdAt: t.toISO(t.at(back(60), '09:00')), ...d }), get = (h) => store.peek(h.id), out = {};
      const day = mk({ title: '伸展', schedule: { type: 'daily' } }); out.todo = L.stateOf(day, T); L.tap(day, T); out.done = L.stateOf(get(day), T); L.tap(get(day), T); out.again = L.stateOf(get(day), T); L.tap(get(day), back(1)); out.yesterday = L.doneOn(get(day), back(1)); out.future = L.setValue(day.id, t.addDays(T, 1), 1);
      const wd = t.weekday(T), fixed = mk({ schedule: { type: 'weekdays', days: [(wd % 7) + 1] } }); out.fixedToday = L.stateOf(fixed, T); out.fixedNext = L.nextWanted(fixed, T) === t.addDays(T, 1);
      const week = mk({ schedule: { type: 'weekly', times: 2 }, logs: {} }), mon = t.startOfWeek(back(7)); L.setValue(week.id, mon, 1); out.week1 = L.stateOf(get(week), t.addDays(mon, 1)); L.setValue(week.id, t.addDays(mon, 1), 1); out.week2 = L.stateOf(get(week), t.addDays(mon, 3)); out.weekNew = L.wantedOn(get(week), t.addDays(mon, 7));
      const each = mk({ schedule: { type: 'every', interval: 3, from: back(9) }, logs: { [back(4)]: 1 } }); out.each = [3, 2, 1].map((n) => L.wantedOn(each, back(n)));
      const cups = mk({ title: '喝水', measure: 'count', target: 8, unit: '杯' }); for (let i = 0; i < 7; i++) L.tap(get(cups), T); out.cups7 = L.stateOf(get(cups), T); L.tap(get(cups), T); out.cups8 = L.stateOf(get(cups), T); out.cupsText = L.progressText(get(cups), T);
      const read = mk({ title: '閱讀', measure: 'time', target: 20, unit: '分鐘' }); L.addMinutesTo(read.id, T, 12); out.read12 = L.stateOf(get(read), T); L.addMinutesTo(read.id, T, 9); out.read21 = L.stateOf(get(read), T);
      const less = mk({ title: '手搖', avoid: true, target: 1, unit: '杯', schedule: { type: 'weekly' } }); out.less0 = L.stateOf(less, T); L.tap(get(less), T); out.less1 = L.stateOf(get(less), T); L.tap(get(less), T); out.less2 = L.stateOf(get(less), T);
      const n0 = L.grown(get(day)); L.setSkip(day.id, T); out.skip = L.stateOf(get(day), T); L.setSkip(day.id, T, false); L.setPaused(day.id, true); out.paused = L.stateOf(get(day), T); L.setPaused(day.id, false); out.resumed = L.stateOf(get(day), T); out.kept = L.grown(get(day)) === n0;
      const bell = mk({ title: '吃藥', reminders: [{ time: '08:00' }] }), range = { from: +t.at(T, '07:00'), to: +t.at(T, '09:00') }, ring = () => L.remindersBetween(range).filter((x) => x.title === '吃藥').length; out.ring = [ring()]; L.tap(get(bell), T); out.ring.push(ring()); L.tap(get(bell), T); L.setSkip(bell.id, T); out.ring.push(ring()); L.setSkip(bell.id, T, false); L.setPaused(bell.id, true); out.ring.push(ring());
      const often = mk({ logs: Object.fromEntries(Array.from({ length: 56 }, (_, i) => back(i)).filter((d) => [1, 2].includes(t.weekday(d))).map((d) => [d, 1])) }); out.usually = L.weekdayText(L.byWeekday(often)); out.fresh = L.byWeekday(mk({ createdAt: t.nowISO() })); return out;
    });
    assert.deepEqual([r.todo, r.done, r.again, r.yesterday, r.future], ['todo', 'done', 'todo', true, null]); assert.equal(r.fixedToday, 'rest'); assert.ok(r.fixedNext);
    assert.deepEqual([r.week1, r.week2, r.weekNew], ['todo', 'rest', true]); assert.deepEqual(r.each, [false, false, true]); assert.deepEqual([r.cups7, r.cups8, r.cupsText], ['todo', 'done', '8／8 杯']); assert.deepEqual([r.read12, r.read21], ['todo', 'done']);
    assert.deepEqual([r.less0, r.less1, r.less2], ['done', 'done', 'over']); assert.deepEqual([r.skip, r.paused, r.resumed, r.kept], ['skip', 'paused', 'todo', true]); assert.deepEqual(r.ring, [1, 0, 0, 0], '做了、跳過、暫停就不提醒'); assert.equal(r.usually, '多半在週一、二'); assert.equal(r.fresh, null);

    // 用一句話建立、打卡、看紀錄；同名不會重複建立
    const said = await page.evaluate(async () => {
      const { store } = await import('/chizu/core/store.mjs'), { run, match } = await import('/chizu/modules/habits/tools.mjs'), a = match.create_habit('我想養成每週三次跑步的習慣')?.args, b = match.create_habit('想養成每天喝八杯水的習慣')?.args; const made = run.create_habit({ title: '背單字', target: 20, unit: '個', frequency: 'daily' }).ids[0]; let twice = ''; try { run.create_habit({ title: '背單字' }); } catch (e) { twice = e.message; }
      const log = match.log_habit('背單字背了 20 個')?.args; run.log_habit(log || { habit: '背單字', amount: 20 }); let none = ''; try { run.log_habit({ habit: '不存在的' }); } catch (e) { none = e.message; } return { a, b, log, twice, none, v: Object.values(store.peek(made).logs)[0], report: run.habit_report({}).message, no: match.create_habit('明天早上開會') };
    });
    assert.equal(said.a.frequency, 'weekly'); assert.equal(said.a.times, 3); assert.match(said.a.title, /跑步/); assert.equal(said.b.target, 8); assert.equal(said.log.amount, 20); assert.equal(said.v, 20); assert.match(said.twice, /已經有/); assert.match(said.none, /沒有「不存在的」/); assert.match(said.report, /今天做了/); assert.equal(said.no, null); assert.deepEqual(page.errors, []);
  });
});

test('畫面：選一個建議、點島上的東西打卡、清單打勾、單一習慣頁、刪除可復原', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'phone', path: '/chizu/#/habits' }), count = () => page.evaluate(async () => { const m = await import('/chizu/core/store.mjs'), t = await import('/chizu/core/time.mjs'); return m.store.all('habit').map((h) => h.logs?.[t.today()] || 0); });
    await page.getByRole('button', { name: /^喝水/ }).first().click(); await page.waitForFunction(async () => (await import('/chizu/core/store.mjs')).store.all('habit').length === 1);
    await page.getByRole('button', { name: /^喝水，/ }).first().click(); await page.waitForFunction(async () => { const m = await import('/chizu/core/store.mjs'); return Object.keys(m.store.all('habit')[0].logs || {}).length === 1; }); assert.ok((await count())[0] > 0);
    const id = await page.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('habit')[0].id); await page.evaluate((x) => import('/chizu/core/router.mjs').then((m) => m.go('#/habits/' + x)), id); await page.locator('.habd-top').first().waitFor(); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    // 清單模式打勾、改數字、刪掉再復原
    await page.evaluate(async () => { (await import('/chizu/core/settings.mjs')).settings.set('habits.view', 'list'); (await import('/chizu/core/router.mjs')).go('#/habits'); }); await page.locator('.hab-list').first().waitFor(); const before = (await count())[0]; await page.locator('.hab-row-m, .hab-list button').first().waitFor();
    await page.evaluate(async () => { const { run } = await import('/chizu/modules/habits/tools.mjs'); run.log_habit({ habit: '喝水', amount: 3 }); }); assert.equal((await count())[0], before + 3); await page.getByText(`${before + 3}／8 杯`).first().waitFor();
    await page.evaluate(async () => { const { run } = await import('/chizu/modules/habits/tools.mjs'); run.delete_habit({ habit: '喝水' }); }); await page.locator('.hab-first').waitFor(); await page.evaluate(async () => (await import('/chizu/core/store.mjs')).store.undo()); await page.locator('.hab-list').first().waitFor(); assert.deepEqual(page.errors, []);
  });
});

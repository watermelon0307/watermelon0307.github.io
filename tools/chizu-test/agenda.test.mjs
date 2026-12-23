// 日程與待辦的共用邏輯：重複日程只改一次、完成重複待辦跳到下一次、子項一起完成、留給自己的時間不算空檔。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/DEV.md' });
  const run = (fn, arg) => page.evaluate(fn, arg);
  await run(async () => {
    const m = await import('/chizu/core/store.mjs'), a = await import('/chizu/core/agenda.mjs'), t = await import('/chizu/core/time.mjs'); await m.ready;
    Object.assign(window, { S: m.store, A: a, T: t });
  });

  await test('重複日程：展開、只改這次、這次以後、取消、刪除一次', async () => {
    const r = await run(() => {
      const { S, A, T } = window, d0 = '2026-12-07';                                 // 週一
      const ev = S.create('event', { title: '日文複習', startAt: T.atISO(d0, '16:00'), endAt: T.atISO(d0, '17:00'), recurrence: { freq: 'weekly', interval: 1, byWeekday: [1, 3], until: null, count: null }, status: 'scheduled' });
      const on = (a, b) => A.occurrences(a, b).map((o) => `${o.date} ${T.timeOf(o.startAt)} ${o.title || o.event.title}`);
      const base = on('2026-12-07', '2026-12-18');
      const o = A.occurrencesOn('2026-12-09')[0]; A.editEvent(o, { startAt: T.atISO('2026-12-09', '18:00'), endAt: T.atISO('2026-12-09', '19:00') }, { scope: 'one' });
      const one = on('2026-12-07', '2026-12-18'); S.undo(); const undone = on('2026-12-07', '2026-12-18');
      A.dropEvent(A.occurrencesOn('2026-12-14')[0], { scope: 'one' }); const dropped = on('2026-12-07', '2026-12-18');
      A.setEventStatus(A.occurrencesOn('2026-12-16')[0], 'cancelled'); const cancelled = on('2026-12-07', '2026-12-18'), all = A.occurrences('2026-12-16', '2026-12-16', { all: true }).length;
      A.editEvent(A.occurrencesOn('2026-12-21')[0], { title: '日文口說' }, { scope: 'following' }); const later = on('2026-12-07', '2026-12-31'), count = S.count('event');
      const k = A.occurrencesOn('2026-12-23')[0], back = A.occurrenceByKey(k.key);
      return { base, one, undone, dropped, cancelled, all, later, count, key: back?.date === k.date && back?.event.id === k.event.id };
    });
    assert.deepEqual(r.base, ['2026-12-07 16:00 日文複習', '2026-12-09 16:00 日文複習', '2026-12-14 16:00 日文複習', '2026-12-16 16:00 日文複習']);
    assert.equal(r.one[1], '2026-12-09 18:00 日文複習'); assert.equal(r.one.length, 4); assert.deepEqual(r.undone, r.base, '復原要一步就回去');
    assert.equal(r.dropped.length, 3); assert.equal(r.cancelled.length, 2); assert.equal(r.all, 1, '看全部時取消的還在');
    assert.ok(r.later.includes('2026-12-21 16:00 日文口說') && r.later.includes('2026-12-07 16:00 日文複習')); assert.equal(r.count, 2); assert.ok(r.key);
  });

  await test('待辦：重複的完成後跳到下一次並留下紀錄；子項跟著完成；一步復原', async () => {
    const r = await run(() => {
      const { S, A, T } = window, d = T.today();
      const a = S.create('task', { title: '澆花', due: d, status: 'todo', repeat: { freq: 'daily', interval: 2, until: null, count: null }, checklist: [{ title: '陽台', completed: true }] });
      A.setTaskDone(a.id, true); const x = S.peek(a.id), on = A.tasksOn(d).done.some((t) => t.id === a.id); A.setTaskDone(a.id, false); const y = S.peek(a.id);
      const p = S.create('task', { title: '整理專案', status: 'todo', due: d }), c1 = S.create('task', { title: '一', status: 'todo', parentId: p.id }), c2 = S.create('task', { title: '二', status: 'done', doneAt: T.nowISO(), parentId: p.id });
      A.setTaskDone(p.id, true); const both = [S.peek(p.id).status, S.peek(c1.id).status]; S.undo(); const undo = [S.peek(p.id).status, S.peek(c1.id).status, S.peek(c2.id).status];
      const late = S.create('task', { title: '舊的', status: 'todo', due: T.addDays(d, -2) }), l = A.tasksOn(d);
      return { due: x.due, want: T.addDays(d, 2), log: x.doneLog.length, status: x.status, check: x.checklist[0].completed, on, backDue: y.due === d, backLog: y.doneLog.length, both, undo, late: l.late.map((t) => t.title), dueToday: l.due.map((t) => t.title).sort(), isLate: A.isLate(late) };
    });
    assert.equal(r.due, r.want); assert.equal(r.log, 1); assert.equal(r.status, 'todo'); assert.equal(r.check, false); assert.ok(r.on, '今天完成過的要算在今天'); assert.ok(r.backDue); assert.equal(r.backLog, 0);
    assert.deepEqual(r.both, ['done', 'done']); assert.deepEqual(r.undo, ['todo', 'todo', 'done']); assert.deepEqual(r.late, ['舊的']); assert.ok(r.isLate); assert.ok(r.dueToday.includes('整理專案'));
  });

  await test('空檔：避開日程與留給自己的時間；隱藏的圖層不算', async () => {
    const r = await run(() => {
      const { S, A, T } = window, d = '2027-03-12', cal = S.create('calendar', { title: '別人的', hidden: true });
      S.create('event', { title: '開會', startAt: T.atISO(d, '09:00'), endAt: T.atISO(d, '11:00') }); S.create('event', { title: '看不到', calendarId: cal.id, startAt: T.atISO(d, '15:00'), endAt: T.atISO(d, '16:00') });
      const f = (g) => `${T.timeOf(g.startAt)}-${T.timeOf(g.endAt)}`; const gaps = A.gapsOn(d).map(f), seen = A.occurrencesOn(d).length; S.update(cal.id, { hidden: false }); const seen2 = A.occurrencesOn(d).length, rest = A.restOn(d).map((p) => p.label), load = A.loadOn(d)[0];
      return { gaps, seen, seen2, rest, load: load.busyMinutes, level: load.level };
    });
    assert.deepEqual(r.gaps, ['08:00-09:00', '11:00-12:00', '13:00-21:00']); assert.equal(r.seen, 1); assert.equal(r.seen2, 2); assert.deepEqual(r.rest, ['吃飯、發呆', '自己的晚上']); assert.equal(r.load, 180);
  });
  assert.deepEqual(page.errors, []);
});

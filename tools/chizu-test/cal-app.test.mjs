// 引擎吃的是 App 真正存的資料（欄位見 chizu/core/kinds.mjs）：日程預設沒有時區、待辦用 estimate／note／plannedAt、參加的人可能只是一個名字。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../chizu/cal/index.mjs';

const T = 'Asia/Taipei', NY = 'America/New_York', NOW = '2026-12-23T10:24:00+08:00';
// 照 kinds.mjs 的預設值補齊
const event = (more) => ({ id: 'event_1', kind: 'event', title: '日程', tags: [], links: [], description: '', calendarId: 'main', timezone: null, allDay: false, category: 'other', priority: 'normal', status: 'scheduled', flexibility: 'fixed', busy: 'busy', recurrence: null, exceptionDates: [], overrides: {}, extraDates: [], location: null, url: null, participants: [], reminders: [], followUp: { enabled: false, intervalMinutes: 30, maxAttempts: 2 }, checklist: [], linkedNotes: [], linkedTasks: [], linkedProjects: [], attachments: [], ...more });
const task = (more) => ({ id: 'task_1', kind: 'task', title: '待辦', tags: [], links: [], status: 'todo', priority: 'normal', note: '', due: null, dueTime: null, start: null, plannedAt: null, estimate: null, spentMinutes: 0, parentId: null, projectId: null, columnId: null, checklist: [], repeat: null, doneLog: [], doneAt: null, assignee: null, reminders: [], order: 0, category: null, ...more });
const starts = (list) => list.map((o) => o.startAt);

test('日程沒存時區：照使用者的時區展開，不會偷偷當成台北', () => {
  const ny = event({ startAt: '2027-02-24T09:00:00-05:00', endAt: '2027-02-24T10:00:00-05:00', recurrence: { freq: 'weekly', interval: 1, byWeekday: [3] } });
  assert.deepEqual(starts(C.expandAll([ny], { from: '2027-03-08', to: '2027-03-20', tz: NY })), ['2027-03-10T09:00:00-05:00', '2027-03-17T09:00:00-04:00'], '換夏令時間後還是早上九點');
  const tokyo = event({ startAt: '2026-12-23T00:30:00+09:00', endAt: '2026-12-23T01:00:00+09:00', recurrence: { freq: 'weekly', interval: 1, byWeekday: [3] } }), want = ['2026-12-23T00:30:00+09:00', '2026-12-30T00:30:00+09:00'];
  assert.deepEqual(starts(C.expandAll([tokyo], { from: '2026-12-20', to: '2027-01-02', tz: 'Asia/Tokyo' })), want, '東京半夜的行程，在台北還是前一天');
  assert.deepEqual(starts(C.expand(tokyo, { from: '2026-12-20', to: '2027-01-02' })), want, '連使用者的時區都沒給時，照開始時間自己帶的時差');
  assert.equal(C.nextOccurrence(ny, '2027-03-11T00:00:00-05:00', { tz: NY }).startAt, '2027-03-17T09:00:00-04:00');
  const cut = C.editSeries(ny, '2027-03-17', { title: '新的' }, 'following', { tz: NY });
  assert.deepEqual([cut.create.startAt, cut.create.title, cut.update.recurrence.until], ['2027-03-17T09:00:00-04:00', '新的', '2027-03-16']);
  const gone = C.removeFromSeries(ny, '2027-03-17', 'one', { tz: NY }).update;
  assert.deepEqual(starts(C.expandAll([gone], { from: '2027-03-08', to: '2027-03-27', tz: NY })), ['2027-03-10T09:00:00-05:00', '2027-03-24T09:00:00-04:00']);
  assert.equal(C.toRRule({ freq: 'weekly', interval: 1, until: '2027-06-30' }, ny), 'FREQ=WEEKLY;UNTIL=20270701T045959Z', '紐約的 6/30 最後一秒');
});

test('沒存時區的日程：提醒、排程、分享、匯出都照使用者的時區', () => {
  const morning = event({ title: '早會', startAt: '2027-03-17T09:00:00-04:00', endAt: '2027-03-17T10:00:00-04:00', reminders: [{ offsetMinutes: 30, channel: 'notification' }] });
  assert.deepEqual(C.due([morning], { now: '2027-03-17T08:30:00-04:00', tz: NY }).map((r) => r.at), ['2027-03-17T08:30:00-04:00']);
  assert.equal(C.freeGaps([morning], { from: '2027-03-17', to: '2027-03-17', tz: NY, workHours: { start: '08:00', end: '12:00' } }).map((g) => g.startAt.slice(11, 16)).join(), '08:00,10:00');
  const floating = event({ startAt: '2027-03-17T09:00:00', endAt: '2027-03-17T10:00:00' }), day = { from: '2027-03-17', to: '2027-03-17', tz: NY };
  assert.equal(C.freeGaps([floating], { ...day, workHours: { start: '08:00', end: '12:00' } }).map((g) => g.startAt.slice(11, 16)).join(), '08:00,10:00', '開始時間沒寫時差，也當成使用者那邊的時刻');
  assert.deepEqual(C.conflicts([floating, { ...morning, id: 'event_2' }], day).map((c) => c.minutes), [60]);
  assert.equal(C.eventCardText(morning, { now: '2027-03-01T00:00:00-05:00' }), '早會\n3 月 17 日（三）09:00–10:00');
  assert.equal(C.eventCardText(morning, { now: '2027-03-01T00:00:00-05:00', tz: NY }), '早會\n3 月 17 日（三）09:00–10:00', '自己的行程不用標時區');
  const text = C.toICS([event({ ...morning, recurrence: { freq: 'daily', interval: 1 } })], { tz: NY, now: NOW }), [back] = C.parseICS(text, { tz: T }).events;
  assert.ok(text.includes('DTSTART;TZID=America/New_York:20270317T090000') && !text.includes('"timezone":null'));
  assert.deepEqual([back.timezone, back.startAt], [NY, '2027-03-17T09:00:00-04:00'], '給別的時區的人匯入，時間不會跑掉');
  assert.ok(C.toICS([event({ startAt: '2026-12-24T15:00:00+08:00', endAt: '2026-12-24T16:00:00+08:00' })]).includes('TZID=Asia/Taipei'), '沒寫時區又是 +08:00 就當台北');
});

test('每天多滿：待辦的估計時間算在打算做的那天，已經排進日曆的不重複算', () => {
  const options = { from: '2026-12-24', to: '2026-12-26', tz: T, workHours: { start: '09:00', end: '17:00' } }, minutes = (tasks, list = [], more) => C.capacity(list, { ...options, ...more, tasks }).map((d) => d.taskMinutes);
  assert.deepEqual(minutes([task({ due: '2026-12-24', estimate: 45, spentMinutes: 15 }), task({ due: '2026-12-26', start: '2026-12-25', estimate: 60 }), task({ due: '2026-12-26', estimateMinutes: 20 })]), [30, 60, 20], '有「打算哪天做」就不算在期限那天；兩種欄位名都認得');
  assert.deepEqual(minutes([task({ due: '2026-12-24', estimate: 60, status: 'done' }), task({ due: '2026-12-24', estimate: 60, status: 'cancelled' }), task({ due: '2026-12-24', estimate: 60, status: 'waiting' })]), [0, 0, 0], '等別人的不佔自己的時間');
  const planned = task({ due: '2026-12-26', plannedAt: '2026-12-25T10:00:00+08:00', estimate: 90 }), block = C.taskBlock(planned, T);
  assert.deepEqual(minutes([planned]), [0, 90, 0]);
  const [, day] = C.capacity([block], { ...options, tasks: [planned] });
  assert.deepEqual([day.busyMinutes, day.taskMinutes, day.count], [90, 0, 1], '已經當成日程放進來的，不再算一次');
  assert.deepEqual(minutes([task({ due: '2026-12-20', estimate: 60 })], [], { now: '2026-12-24T09:00:00+08:00' }), [60, 0, 0], '過期還沒做的算在今天');
  assert.deepEqual(minutes([task({ due: '2026-12-20', estimate: 60 })]), [0, 0, 0]);
  const slipped = task({ start: '2026-12-20', due: '2026-12-26', estimate: 60 });
  assert.deepEqual([minutes([slipped]), minutes([slipped], [], { now: '2026-12-24T09:00:00+08:00' })], [[0, 0, 60], [0, 0, 60]], '打算做的那天過了但期限還沒到，算在期限那天（和今日頁列出的日子一樣）');
  const due = task({ due: '2026-12-24', dueTime: '18:00', estimate: 60 });
  assert.deepEqual(minutes([due], [C.taskAsEvent(due, T)]), [60, 0, 0], '期限標記不佔時間，估計時間還是要算');
});

test('排進日曆的待辦：佔住時間、可以移動、移完寫回 plannedAt', () => {
  const t = task({ title: '寫報告', plannedAt: '2026-12-24T10:00:00+08:00', estimate: 90, status: 'doing' }), block = C.taskBlock(t, T);
  assert.deepEqual([block.id, block.kind, block.startAt, block.endAt, block.timezone, block.allDay, block.busy, block.flexibility, block.status, block.recurrence], ['task_1', 'task', '2026-12-24T10:00:00+08:00', '2026-12-24T11:30:00+08:00', T, false, 'busy', 'flexible', 'scheduled', null]);
  assert.equal(C.taskBlock(task({ plannedAt: '2026-12-24T10:00:00+08:00' }), T).endAt, '2026-12-24T10:30:00+08:00', '沒估時間先抓半小時');
  assert.deepEqual([C.taskBlock(task(), T), C.taskBlock(task({ plannedAt: '亂寫' }), T), C.taskBlock(null, T)], [null, null, null]);
  assert.deepEqual(C.freeGaps([block], { from: '2026-12-24', to: '2026-12-24', tz: T, workHours: { start: '09:00', end: '13:00' } }).map((g) => g.startAt.slice(11, 16)), ['09:00', '11:30']);
  const meeting = event({ id: 'event_9', title: '臨時會議', startAt: '2026-12-24T10:00:00+08:00', endAt: '2026-12-24T11:00:00+08:00' }), r = C.rearrange([block, meeting], { from: '2026-12-24T09:00:00+08:00', reason: '臨時會議', opts: { tz: T, workHours: { start: '09:00', end: '18:00' } } });
  assert.equal(r.moves.length, 1);
  assert.deepEqual(C.movePatch(block, r.moves[0]), { plannedAt: r.moves[0].to.startAt });
});

test('自動安排直接吃待辦：估計時間、花掉的時間、期限', () => {
  const [plan] = C.suggest([task({ title: '寫報告', estimate: 130, spentMinutes: 40, due: '2026-12-24', dueTime: '18:00' })], [], { now: NOW, tz: T, days: 5 });
  assert.deepEqual([plan.items[0].minutes, plan.failed.length], [90, 0]);
  assert.ok(plan.items[0].endAt <= '2026-12-24T18:00:00+08:00');
});

test('待辦的 blockedBy 就是前置：前面延後，後面跟著動', () => {
  const at = (h) => `2026-12-24T${h}:00+08:00`, a = C.taskBlock(task({ id: 'a', title: '畫線稿', plannedAt: at('09:00'), estimate: 60 }), T), b = C.taskBlock(task({ id: 'b', title: '上色', plannedAt: at('10:00'), estimate: 60, blockedBy: ['a'] }), T);
  const r = C.dependency([a, b], { id: 'a', delayMinutes: 60 }, { now: at('08:00'), tz: T, buffer: 0 });
  assert.deepEqual(r.moves.map((m) => [m.title, m.to.startAt]), [['上色', at('11:00')]]);
});

test('做到一半的待辦，期限前還是要提醒；開始了的日程就不用', () => {
  const now = '2026-12-24T17:00:00+08:00', more = { reminders: [{ offsetMinutes: 60, channel: 'notification' }] }, span = { from: now, to: '2026-12-24T18:00:00+08:00', tz: T };
  assert.equal(C.remindersFor([task({ due: '2026-12-24', dueTime: '18:00', status: 'doing', ...more })], span).length, 1);
  assert.equal(C.remindersFor([task({ due: '2026-12-24', dueTime: '18:00', status: 'waiting', ...more })], span).length, 1);
  assert.equal(C.remindersFor([task({ due: '2026-12-24', dueTime: '18:00', status: 'done', ...more })], span).length, 0);
  assert.equal(C.remindersFor([event({ startAt: '2026-12-24T18:00:00+08:00', endAt: '2026-12-24T19:00:00+08:00', status: 'started', ...more })], span).length, 0);
});

test('沒有期限但排進日曆的待辦，照排定的時間提醒；有期限的照期限', () => {
  const span = { from: '2026-12-24T00:00:00+08:00', to: '2026-12-25T00:00:00+08:00', tz: T }, planned = task({ title: '寫報告', plannedAt: '2026-12-24T10:00:00+08:00', estimate: 60, reminders: [{ offsetMinutes: 30, channel: 'notification' }], followUp: { enabled: true, intervalMinutes: 30, maxAttempts: 1 } });
  assert.deepEqual(C.remindersFor([planned], span).map((r) => [r.at.slice(11, 16), r.text]), [['09:30', '30 分鐘後開始'], ['10:00', '現在開始'], ['10:30', '10:00 排好要做的，開始了嗎']]);
  assert.deepEqual(C.remindersFor([{ ...planned, due: '2026-12-24', dueTime: '18:00' }], span).map((r) => [r.at.slice(11, 16), r.text]), [['17:30', '30 分鐘後到期'], ['18:00', '現在到期'], ['18:30', '18:00 就到期了，做完了嗎']]);
  for (const status of ['doing', 'done', 'cancelled']) assert.deepEqual(C.remindersFor([{ ...planned, status }], span), [], status + '：已經在做或不用做了');
  assert.deepEqual(C.due([C.taskBlock(planned, T)], { now: '2026-12-24T09:31:00+08:00', tz: T }).map((r) => r.text), ['29 分鐘後開始']);
});

test('匯出再匯入：App 自己的欄位一個都不能少，待辦的備註要寫進別家看得到的地方', () => {
  const e = event({ title: '專案週會', startAt: '2026-12-24T10:30:00+08:00', endAt: '2026-12-24T11:30:00+08:00', timezone: T, category: 'fun', participants: [{ name: '小安', personId: 'person_1', answer: 'yes' }, '阿哲'], linkedNotes: ['note_1'], linkedTasks: ['task_1'], linkedProjects: ['project_1'], startedAt: '2026-12-24T10:31:00+08:00' });
  const t = task({ title: '打包', note: '先收書', due: '2026-12-31', plannedAt: '2026-12-30T10:00:00+08:00', estimate: 45, category: 'life', status: 'waiting', blockedBy: ['task_0'], matrix: { urgent: true, important: false }, firstStep: '找箱子', energy: 'low', tags: ['搬家'], doneLog: [{ due: '2026-12-01', at: '2026-12-01T20:00:00+08:00' }] });
  const text = C.toICS([e, t], { tz: T, now: NOW }), plain = text.replace(/\r\n /g, ''), back = C.parseICS(text, { tz: T });
  assert.ok(plain.includes('DESCRIPTION:先收書') && plain.includes('CATEGORIES:娛樂') && plain.includes('CATEGORIES:生活,搬家'));
  assert.deepEqual(back.warnings, []);
  for (const [want, got] of [[e, back.events[0]], [t, back.tasks[0]]]) for (const [k, v] of Object.entries(want)) if (k !== 'id') assert.deepEqual(got[k] ?? null, v, k);
  const other = C.parseICS('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:x\r\nSUMMARY:a\r\nDTSTART:20261224T150000\r\nEND:VEVENT\r\nBEGIN:VTODO\r\nUID:y\r\nSUMMARY:b\r\nDESCRIPTION:備註\r\nCATEGORIES:工作,急\r\nEND:VTODO\r\nEND:VCALENDAR\r\n', { tz: T });
  assert.deepEqual([other.events[0].location, other.events[0].url, other.events[0].followUp], [null, null, event({}).followUp], '沒有的欄位和 App 的預設值一樣');
  assert.deepEqual([other.tasks[0].note, other.tasks[0].category, other.tasks[0].tags], ['備註', 'work', ['急']]);
});

test('分享卡片：參加的人可能是物件或名字', () => {
  assert.ok(C.eventCardText(event({ startAt: '2026-12-24', endAt: '2026-12-24', allDay: true, participants: [{ name: '小安', personId: 'p' }, '阿哲'] }), { now: NOW, include: ['participants'] }).endsWith('參加：小安、阿哲'));
});

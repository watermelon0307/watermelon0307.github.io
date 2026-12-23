// 壞資料也不能讓畫面當掉：同步、匯入、舊版本留下來的欄位可能型別不對、少掉或夾著空的。
// 每個對外函式都餵隨機弄壞的日程與待辦，只准兩種結果：正常回傳，或丟出看得懂的中文訊息。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../chizu/cal/index.mjs';

const T = 'Asia/Taipei', NOW = '2026-12-24T09:00:00+08:00', WEEK = { from: '2026-12-24', to: '2026-12-27', tz: T };
const JUNK = [null, undefined, '', 'x', 0, -1, NaN, 3.5, [], {}, true, '2026-02-30', '2026-12-24', '2026-12-24T10:00:00+08:00', '25:99', [null], { a: 1 }];

// 可重現的亂數
let seed = 7;
const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (list) => list[Math.floor(rnd() * list.length)];

const TIMES = ['2026-12-24T10:00:00+08:00', '2026-12-25', '2026-12-26T15:00:00+08:00'];
const FIELDS = {
  id: ['id0', 'id1', 'id2', 'id3'], kind: ['event', 'task'], title: ['會議', '寫報告', 2026], startAt: TIMES, endAt: ['2026-12-24T11:00:00+08:00', '2026-12-25', '2026-12-26T18:00:00+08:00'], timezone: [null, T, 'America/New_York'], allDay: [true, false],
  status: ['scheduled', 'todo', 'doing', 'started', 'done'], priority: ['low', 'high'], flexibility: ['fixed', 'flexible'], busy: ['busy', 'free', 'tentative'], recurrence: [null, { freq: 'daily', interval: 1 }, { freq: 'weekly', byWeekday: [4] }], exceptionDates: [['2026-12-25']], overrides: [{ '2026-12-26': { title: '改' } }], extraDates: [[], ['2026-12-27']],
  reminders: [[{ offsetMinutes: 30, channel: 'notification' }]], followUp: [{ enabled: true, intervalMinutes: 5, maxAttempts: 2 }], participants: [['小安', { name: '阿哲' }]], checklist: [[{ title: 'a', completed: false }]], location: ['公司', '台北車站', null], url: [null], description: ['說明'], note: ['備註'], category: ['work'], tags: [['a']], links: [[], [{ to: 'id1', rel: '前置' }]], attachments: [[]],
  due: [null, '2026-12-25'], dueTime: [null, '18:00'], start: [null, '2026-12-24'], plannedAt: [null, '2026-12-24T13:00:00+08:00'], estimate: [null, 30, 200], spentMinutes: [0], blockedBy: [[], ['id1'], ['id2']], dependsOn: [undefined, ['id3']], constraints: [undefined, { avoidWeekdays: [6, 7], notBefore: '10:00' }], durationMin: [undefined, 45], fuzzy: [[], [{ field: 'start', suggest: ['14:00'] }]]
};
const broken = () => (rnd() < 0.03 ? pick(JUNK) : Object.fromEntries(Object.entries(FIELDS).map(([k, good]) => [k, pick(rnd() < 0.12 ? JUNK : good)])));
const options = () => ({ now: NOW, ...WEEK, ...(rnd() < 0.05 && { tz: pick(JUNK) }), ...Object.fromEntries(['workHours', 'protect', 'buffer', 'step'].filter(() => rnd() < 0.15).map((k) => [k, pick(JUNK)])) });

const CALLS = {
  expandAll: (l) => C.expandAll(l, WEEK), nextOccurrence: (l) => l.map((e) => C.nextOccurrence(e, NOW, { tz: T })), describe: (l) => l.map((e) => [C.describe(e?.recurrence, e?.startAt), C.toRRule(e?.recurrence, e)]),
  editSeries: (l) => l.map((e) => C.editSeries(e, '2026-12-24', { title: '新', startAt: pick(TIMES) }, pick(['one', 'following', 'all']))), removeFromSeries: (l) => l.map((e) => C.removeFromSeries(e, '2026-12-24', pick(['one', 'following']))),
  taskAsEvent: (l) => l.map((t) => [C.taskAsEvent(t, T), C.taskBlock(t, T)]), conflicts: (l) => C.conflicts(l, options()), conflictsWith: (l) => C.conflictsWith(l[0], l, options()), freeGaps: (l) => C.freeGaps(l, options()), freeSlots: (l) => C.freeSlots(l, { ...options(), durationMin: pick([30, 60, ...JUNK]) }),
  capacity: (l) => C.capacity(l, { ...options(), tasks: l }), suggest: (l) => C.suggest(l, l.slice(2), options()), repeatSlots: (l) => C.repeatSlots({ ...l[0], recurrence: { freq: 'daily' } }, l, options()), rearrange: (l) => C.rearrange(C.expandAll(l, WEEK), { ...options(), from: NOW, missed: rnd() < 0.5 }),
  dependency: (l) => C.dependency(l, { id: l[0]?.id, delayMinutes: 60 }, options()), travelBuffer: (l) => C.travelBuffer(l, options()), backward: (l) => C.backward({ title: '報告', deadline: '2026-12-30', stages: pick([undefined, [{ title: 'a', days: 2 }], [null], JUNK]) }, l, options()),
  due: (l) => C.due(l, { now: NOW, tz: T, quiet: pick([undefined, { from: '23:00', to: '07:30' }, ...JUNK]), fired: pick([undefined, new Set(), [], {}]) }), remindersFor: (l) => C.remindersFor(l, { from: NOW, to: '2026-12-27T00:00:00+08:00', tz: T }),
  availability: (l) => C.availability(l, options()), eventCardText: (l) => C.eventCardText(l[0], { now: NOW, tz: T, include: ['participants', 'description', 'checklist'] }), ics: (l) => C.parseICS(C.toICS(l, { tz: T, now: NOW }), { tz: T })
};

test('隨機弄壞的資料：不會冒出看不懂的錯誤，也不會卡住', () => {
  const errors = new Map(), started = process.cpuUsage();
  for (let i = 0; i < 500; i++) {
    const list = Array.from({ length: 1 + Math.floor(rnd() * 5) }, broken);
    for (const [name, call] of Object.entries(CALLS)) try { call(list); } catch (e) { if (!(e.constructor === Error && /[\u4e00-\u9fff]/.test(e.message))) errors.set(`${name}：${e.message.slice(0, 80)}`, JSON.stringify(list).slice(0, 400)); }
  }
  assert.deepEqual([...errors], []);
  assert.ok(process.cpuUsage(started).user / 1e6 < 40, '有某個函式慢得不正常');
});

test('全天開關剛打開、開始時間還帶著時刻：用那天的日期，不會消失', () => {
  const trip = { id: 'a', title: '出國', startAt: '2026-12-24T23:30:00Z', endAt: '2026-12-26T01:00:00Z', timezone: T, allDay: true, busy: 'busy' }, [day] = C.capacity([trip], { from: '2026-12-25', to: '2026-12-25', tz: T });
  assert.equal(day.away, '出國', '台北已經是 12/25');
  assert.deepEqual(C.expand(trip, { from: '2026-12-20', to: '2026-12-31' }).map((o) => [o.startAt, o.endAt, o.allDay]), [['2026-12-25', '2026-12-26', true]]);
});

// 提醒：什麼時候響、安靜時段順延、追問有上限、不重複、錯過的只說最新的。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { due, reminders, remindersFor, inQuiet, FOLLOW_UP } from '../../chizu/cal/remind.mjs';
import { expandAll } from '../../chizu/cal/recur.mjs';
import { toMs, toISO } from '../../chizu/cal/tz.mjs';

const T = 'Asia/Taipei', D = '2026-12-24', QUIET = { from: '23:00', to: '07:30' };
const at = (time, date = D) => `${date}T${time}:00+08:00`;
const ev = (id, a, b, more = {}) => ({ id, title: id, startAt: at(a), endAt: at(b), timezone: T, reminders: [{ offsetMinutes: 30, channel: 'notification' }], ...more });
const brief = (list) => list.map((r) => [r.kind, r.at.slice(5, 16), r.text]);

test('開始前、開始時：時刻、種類、文字', () => {
  const lesson = ev('日文課', '16:00', '17:00', { reminders: [{ offsetMinutes: 30, channel: 'notification' }, { offsetMinutes: 0 }, { offsetMinutes: 1440 }] });
  assert.deepEqual(brief(reminders([lesson], { from: at('00:00', '2026-12-20'), to: at('00:00', '2026-12-30') })), [['before', '12-23T16:00', '明天 16:00 開始'], ['before', '12-24T15:30', '30 分鐘後開始'], ['start', '12-24T16:00', '現在開始']]);
  assert.deepEqual(due([lesson], { now: at('15:29') }).map((r) => r.offsetMinutes), [1440], '前一天的那個還沒響過就補上');
  const [r] = due([lesson], { now: at('15:30') });
  assert.deepEqual([r.kind, r.at, r.offsetMinutes, r.channel, r.event, r.lateMinutes, r.urgent, r.deferred], ['before', at('15:30'), 30, 'notification', lesson, 0, false, false]);
  assert.deepEqual(due([lesson], { now: at('15:50') }).map((x) => [x.text, x.lateMinutes]), [['10 分鐘後開始', 20]], '晚了才看到，文字照實際剩下的時間');
  assert.deepEqual(due([ev('a', '16:00', '17:00', { reminders: [] })], { now: at('16:00') }), []);
  assert.deepEqual(due([ev('a', '16:00', '17:00', { reminders: undefined })], { now: at('15:50'), defaults: [{ offsetMinutes: 10 }] }).length, 1);
});

test('響過的不再響；改了時間會重新提醒；狀態結束就停', () => {
  const a = ev('會議', '14:00', '15:00'), fired = new Set(due([a], { now: at('13:30') }).map((r) => r.key));
  for (const f of [fired, [...fired], Object.fromEntries([...fired].map((k) => [k, true])), new Map([...fired].map((k) => [k, 1]))]) assert.deepEqual(due([a], { now: at('13:31'), fired: f }), []);
  const moved = { ...a, startAt: at('16:00'), endAt: at('17:00') };
  assert.deepEqual(due([moved], { now: at('15:30'), fired }).map((r) => r.kind), ['before'], '改到四點，新的時間要再提醒一次');
  for (const status of ['done', 'cancelled', 'started']) assert.deepEqual(due([{ ...a, status }], { now: at('13:30') }), []);
  assert.deepEqual(due([{ ...a, deletedAt: at('10:00') }], { now: at('13:30') }), []);
});

test('錯過好幾個只說最新的那個，舊的不補響；太久以前的不說', () => {
  const a = ev('會議', '14:00', '15:00', { reminders: [{ offsetMinutes: 60 }, { offsetMinutes: 10 }, { offsetMinutes: 0 }] }), list = due([a], { now: at('14:05') });
  assert.deepEqual(brief(list), [['start', '12-24T14:00', '5 分鐘前開始了']]);
  assert.deepEqual(due([a], { now: at('14:06'), fired: new Set([list[0].key]) }), [], '前面兩個不會在下一分鐘冒出來');
  assert.equal(due([a], { now: at('13:00', '2026-12-25') }).length, 1);
  assert.deepEqual(due([a], { now: at('15:00', '2026-12-25') }), [], '超過一天的不補');
  assert.deepEqual(due([a], { now: at('16:00'), maxLateMinutes: 60 }), []);
  assert.deepEqual(brief(due([a], { now: at('09:00', '2026-12-25') })), [['start', '12-24T14:00', '昨天 14:00 開始了']]);
});

test('重複日程每次各自的 key，取消與改期跟著走', () => {
  const daily = ev('吃藥', '09:00', '09:05', { reminders: [{ offsetMinutes: 0 }], recurrence: { freq: 'daily' }, exceptionDates: ['2026-12-26'], overrides: { '2026-12-27': { startAt: at('10:00', '2026-12-27') } } });
  const list = remindersFor([daily], { from: at('00:00'), to: at('23:59', '2026-12-28'), tz: T });
  assert.deepEqual(list.map((r) => r.at.slice(5, 16)), ['12-24T09:00', '12-25T09:00', '12-27T10:00', '12-28T09:00']);
  assert.equal(new Set(list.map((r) => r.key)).size, 4);
  assert.ok(list.every((r) => r.key.startsWith(`吃藥@${r.occurrence.originalDate}#start#`)));
  const fired = new Set([list[0].key]), occ = expandAll([daily], { from: D, to: '2026-12-28' });
  assert.deepEqual(due(occ, { now: at('09:00', '2026-12-25'), fired }).map((r) => r.occurrence.originalDate), ['2026-12-25'], '昨天響過不影響今天');
});

test('追問：最多幾次、間隔、做了就停，不會無限催', () => {
  const pill = ev('吃藥', '09:00', '09:05', { reminders: [{ offsetMinutes: 0 }], followUp: { enabled: true, intervalMinutes: 5, maxAttempts: 2 } });
  assert.deepEqual(brief(reminders([pill], { from: at('08:00'), to: at('23:00') })), [['start', '12-24T09:00', '現在開始'], ['followup', '12-24T09:05', '09:00 就開始了，去了嗎'], ['followup', '12-24T09:10', '09:00 就開始了，去了嗎']]);
  assert.deepEqual(reminders([pill], { from: at('08:00'), to: at('23:00') }).map((r) => [r.attempt, r.attempts]), [[0, 0], [1, 2], [2, 2]]);
  const count = (followUp) => reminders([{ ...pill, followUp }], { from: at('08:00'), to: at('23:00') }).filter((r) => r.kind === 'followup').length;
  assert.deepEqual([count({ enabled: true }), count({ enabled: true, maxAttempts: 999 }), count({ enabled: true, maxAttempts: -3 }), count({ enabled: false, maxAttempts: 5 }), count(null)], [2, FOLLOW_UP.limit, 1, 0, 0]);
  assert.deepEqual(due([{ ...pill, status: 'done' }], { now: at('09:05') }), []);
  assert.deepEqual(reminders([{ ...pill, reminders: [] }], { from: at('08:00'), to: at('23:00') }).map((r) => r.kind), ['start', 'followup', 'followup'], '只開追問時，開始那刻也要先說一聲');
});

test('安靜時段順延；來不及的（清晨的飛機）與最重要的照響', () => {
  assert.deepEqual([at('23:00'), at('03:00'), at('07:29'), at('07:30'), at('22:59')].map((t) => inQuiet(t, QUIET, T)), [true, true, true, false, false]);
  assert.deepEqual([at('13:00'), at('12:59'), at('14:00')].map((t) => inQuiet(t, { from: '13:00', to: '14:00' }, T)), [true, false, false], '不跨午夜的時段');
  const plan = (event, quiet = QUIET) => reminders([event], { from: at('00:00', '2026-12-20'), to: at('00:00', '2026-12-30'), quiet }).map((r) => [r.at.slice(5, 16), r.urgent, r.deferred]);
  assert.deepEqual(plan(ev('早會', '08:00', '09:00', { reminders: [{ offsetMinutes: 60 }] })), [['12-24T07:30', false, true]]);
  assert.deepEqual(plan(ev('飛機', '06:30', '09:00', { reminders: [{ offsetMinutes: 120 }] })), [['12-24T04:30', true, false]], '順延到 07:30 就飛走了');
  assert.deepEqual(plan(ev('飛機', '06:30', '09:00', { reminders: [{ offsetMinutes: 120 }] }), { ...QUIET, strict: true }), [['12-24T07:30', false, true]]);
  assert.deepEqual(plan(ev('急', '08:00', '09:00', { priority: 'critical', reminders: [{ offsetMinutes: 60 }] })), [['12-24T07:00', true, false]]);
  assert.deepEqual(plan(ev('早會', '08:00', '09:00', { reminders: [{ offsetMinutes: 60 }] }), { ...QUIET, on: false }), [['12-24T07:00', false, false]]);
  // 白天錯過、半夜才打開：等得到早上的就等，等不到的才說
  const late = (event, now, quiet = QUIET) => due([event], { now, quiet }).map((r) => r.urgent), noon = ev('午餐', '12:00', '13:00', { reminders: [{ offsetMinutes: 960 }] });
  assert.deepEqual([late(noon, at('20:00', '2026-12-23')), late(noon, at('23:30', '2026-12-23')), late(noon, at('07:30'))], [[false], [], [false]]);
  assert.deepEqual(late(ev('飛機', '06:30', '09:00', { reminders: [{ offsetMinutes: 600 }] }), at('23:30', '2026-12-23')), [true]);
  assert.deepEqual(late(ev('飛機', '06:30', '09:00', { reminders: [{ offsetMinutes: 600 }] }), at('23:30', '2026-12-23'), { ...QUIET, strict: true }), []);
  // 半夜的追問順延後擠在同一刻，只留最後一次，不會一早連響五聲
  const night = ev('吃藥', '22:50', '22:55', { reminders: [{ offsetMinutes: 0 }], followUp: { enabled: true, intervalMinutes: 10, maxAttempts: 5 } });
  assert.deepEqual(reminders([night], { from: at('00:00'), to: at('12:00', '2026-12-25'), quiet: QUIET }).map((r) => [r.at.slice(5, 16), r.attempt]), [['12-24T22:50', 0], ['12-25T07:30', 5]]);
});

test('全天日程從早上九點算；待辦的期限', () => {
  const birthday = { id: 'b', title: '生日', startAt: '2026-12-25', endAt: '2026-12-25', allDay: true, timezone: T, reminders: [{ offsetMinutes: 0 }, { offsetMinutes: 1440 }] };
  assert.deepEqual(brief(reminders([birthday], { from: at('00:00'), to: at('00:00', '2026-12-26') })), [['before', '12-24T09:00', '明天'], ['start', '12-25T09:00', '今天']]);
  assert.equal(reminders([birthday], { from: at('00:00'), to: at('00:00', '2026-12-26'), allDayAt: '08:00' })[0].at, at('08:00'));
  const task = { kind: 'task', id: 't', title: '交報告', due: D, dueTime: '18:00', status: 'todo', reminders: [{ offsetMinutes: 60 }], followUp: { enabled: true, intervalMinutes: 30, maxAttempts: 1 } }, range = { from: at('00:00'), to: at('23:00'), tz: T };
  assert.deepEqual(brief(remindersFor([task], range)), [['before', '12-24T17:00', '1 小時後到期'], ['start', '12-24T18:00', '現在到期'], ['followup', '12-24T18:30', '18:00 就到期了，做完了嗎']]);
  assert.deepEqual(remindersFor([{ ...task, status: 'done' }, { ...task, id: 'u', due: null }], range), []);
  assert.deepEqual(remindersFor([{ ...task, status: 'doing' }], range).map((r) => r.kind), ['before'], '已經在做的，自己設的提醒照響，但不追問');
});

test('提前一週的提醒，範圍裡看得到（日程本身在範圍外）', () => {
  const trip = ev('出國', '10:00', '12:00', { startAt: at('10:00', '2027-01-07'), endAt: at('12:00', '2027-01-07'), reminders: [{ offsetMinutes: 10080 }] });
  assert.deepEqual(brief(remindersFor([trip], { from: at('08:00', '2026-12-31'), to: at('12:00', '2026-12-31'), tz: T })), [['before', '12-31T10:00', '1/7（四）10:00 開始']]);
  assert.deepEqual(remindersFor([trip], { from: toMs(at('08:00', '2026-12-31')), to: toMs(at('12:00', '2026-12-31')), tz: T }).length, 1, '範圍也可以給毫秒');
  assert.throws(() => remindersFor([trip], {}), /要給提醒的時間範圍/);
});

test('等一下再提醒：這段時間連追問都不出聲，時間到再說一次', () => {
  const a = ev('運動', '09:00', '10:00', { reminders: [{ offsetMinutes: 0 }], followUp: { enabled: true, intervalMinutes: 10, maxAttempts: 3 } }), [first] = due([a], { now: at('09:00') }), fired = new Set([first.key]), snoozed = { [first.key]: at('09:25') };
  assert.deepEqual(due([a], { now: at('09:10'), fired, snoozed }), []);
  const [again] = due([a], { now: at('09:25'), fired, snoozed });
  assert.deepEqual([again.kind, again.at], ['start', at('09:25')]);
  assert.notEqual(again.key, first.key);
  fired.add(again.key);
  assert.deepEqual(due([a], { now: at('09:26'), fired, snoozed }), []);
  assert.deepEqual(due([a], { now: at('09:30'), fired, snoozed }).map((r) => [r.kind, r.attempt]), [['followup', 3]]);
  assert.deepEqual(due([a], { now: at('09:25'), snoozed, quiet: { from: '09:20', to: '10:30' } }).map((r) => r.urgent), [true], '自己選的時刻在安靜時段裡也照響');
});

test('每分鐘檢查一次連跑三天：不重複、次數有上限、安靜時段只有緊急的', () => {
  const list = [ev('日文課', '16:00', '17:00', { recurrence: { freq: 'daily' }, reminders: [{ offsetMinutes: 30 }, { offsetMinutes: 0 }] }), ev('吃藥', '22:50', '22:55', { recurrence: { freq: 'daily' }, reminders: [{ offsetMinutes: 0 }], followUp: { enabled: true, intervalMinutes: 5, maxAttempts: 4 } }), ev('飛機', '06:00', '09:00', { reminders: [{ offsetMinutes: 180 }, { offsetMinutes: 1440 }] }), { id: '生日', title: '生日', startAt: '2026-12-25', endAt: '2026-12-25', allDay: true, timezone: T, reminders: [{ offsetMinutes: 0 }] }];
  const occ = expandAll(list, { from: '2026-12-22', to: '2026-12-28' }), fired = new Set(), log = [], from = toMs(at('00:00')), to = from + 3 * 1440 * 60000;
  for (let t = from; t < to; t += 60000) for (const r of due(occ, { now: toISO(t, T), fired, quiet: QUIET, maxLateMinutes: 30 })) { assert.ok(!fired.has(r.key)); fired.add(r.key); log.push([t, r]); }
  for (const [t, r] of log) if (inQuiet(toISO(t, T), QUIET, T)) assert.ok(r.urgent, `${r.key} 不該在安靜時段響`);
  assert.deepEqual(log.filter(([, r]) => r.event.title === '飛機').map(([t, r]) => [toISO(t, T).slice(5, 16), r.urgent]), [['12-24T00:00', true], ['12-24T03:00', true]], '前一天漏掉的，等到早上就飛走了，所以半夜打開也要說');
  const chases = log.filter(([, r]) => r.kind === 'followup' && r.occurrence.originalDate === D);
  assert.deepEqual(chases.map(([t]) => toISO(t, T).slice(5, 16)), ['12-24T22:55', '12-25T07:30'], '23:00 以後的三次順延成早上一次');
  // 一直開著的時候，響的就是預先算好的那些
  const planned = reminders(occ, { from: at('00:01'), to: toISO(to - 1, T), quiet: QUIET }).map((r) => r.key).sort();
  assert.deepEqual(log.filter(([t]) => t > from).map(([, r]) => r.key).sort(), planned);
});

test('沒有 now 要說清楚；壞資料略過', () => {
  assert.throws(() => due([], {}), /需要知道現在時間/);
  assert.deepEqual(due([null, {}, { startAt: 'x', reminders: [{ offsetMinutes: 0 }] }, ev('a', '10:00', '11:00', { reminders: '壞掉' }), ev('b', '10:00', '11:00', { reminders: [null, { offsetMinutes: 'x' }] })], { now: at('10:00') }), []);
  assert.deepEqual(due(undefined, { now: at('10:00') }), []);
});

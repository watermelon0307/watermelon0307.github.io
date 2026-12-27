// 重複日程的展開、單次改期、改一次／之後都改、中文說明。日期都對照過月曆手寫；大量隨機規則的對照在 cal-rules.test.mjs。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../chizu/cal/recur.mjs';
import { addDays } from '../../chizu/cal/day.mjs';
import { toMs } from '../../chizu/cal/tz.mjs';
import { fromLunar } from '../../chizu/cal/lunar.mjs';

const T = 'Asia/Taipei', NY = 'America/New_York';
const timed = (date, start, end, more = {}) => ({ id: 'e', title: '課', startAt: `${date}T${start}:00+08:00`, endAt: `${end.length > 5 ? end : `${date}T${end}`}:00+08:00`, timezone: T, ...more });
const allDay = (startAt, endAt = startAt, more = {}) => ({ id: 'd', title: '旅行', startAt, endAt, allDay: true, timezone: T, ...more });
const dates = (event, from, to, more) => R.expand(event, { from, to, ...more }).map((o) => o.date);
const days = (rule, start, to, limit) => R.ruleDates(rule, { start, to, limit });
const WED = timed('2026-12-23', '16:00', '17:00', { recurrence: { freq: 'weekly', byWeekday: [3] } });

test('每週三：欄位、時間、每次各自的 key', () => {
  const list = R.expand(WED, { from: '2026-12-01', to: '2027-01-08' });
  assert.deepEqual(list.map(({ event, ...o }) => o), ['2026-12-23', '2026-12-30', '2027-01-06'].map((d) => ({ date: d, startAt: `${d}T16:00:00+08:00`, endAt: `${d}T17:00:00+08:00`, key: `e@${d}`, allDay: false, originalDate: d, overridden: false })));
  assert.ok(list.every((o) => o.event === WED), '沒改過的那幾次直接用原日程，不複製');
  assert.deepEqual(dates(WED, '2026-12-24', '2026-12-29'), []);
});

test('不重複的日程：碰到範圍就算，零點結束的不算佔到隔天', () => {
  const night = timed('2026-12-24', '22:00', '2026-12-25T01:30');
  assert.deepEqual(R.expand(night, { from: '2026-12-25', to: '2026-12-25' }).map((o) => [o.date, o.key]), [['2026-12-24', 'e@2026-12-24']]);
  assert.deepEqual(R.expand(night, { from: '2026-12-26', to: '2026-12-26' }), []);
  const midnight = timed('2026-12-24', '22:00', '2026-12-25T00:00');
  assert.deepEqual(R.expand(midnight, { from: '2026-12-25', to: '2026-12-25' }), []);
  assert.deepEqual(R.occurrenceDays(R.expand(midnight, { from: '2026-12-24', to: '2026-12-24' })[0]), ['2026-12-24']);
  // 零長度的（只有開始時間）在當天看得到
  assert.equal(R.expand(timed('2026-12-25', '00:00', '00:00'), { from: '2026-12-25', to: '2026-12-25' }).length, 1);
  assert.equal(R.expand(timed('2026-12-25', '00:00', '00:00'), { from: '2026-12-24', to: '2026-12-24' }).length, 0);
});

test('取消某幾次（exceptionDates），日期或 ISO 都認得；次數限制仍把取消的算進去', () => {
  assert.deepEqual(dates({ ...WED, exceptionDates: ['2026-12-30', '2027-01-06T16:00:00+08:00', '2027-01-13T08:00:00Z'] }, '2026-12-01', '2027-01-20'), ['2026-12-23', '2027-01-20']);
  assert.deepEqual(dates({ ...WED, recurrence: { ...WED.recurrence, count: 3 }, exceptionDates: ['2026-12-30'] }, '2026-12-01', '2027-03-01'), ['2026-12-23', '2027-01-06']);
});

test('單次改期（overrides）：長度不變、key 不變、可以搬到別的日子', () => {
  const event = { ...WED, overrides: { '2026-12-30': { startAt: '2026-12-31T10:00:00+08:00' }, '2027-01-06': { title: '期末考', location: '教室' }, '2027-01-13': { startAt: '2027-01-13T09:00:00+08:00', endAt: '2027-01-13T12:00:00+08:00' } } };
  const list = R.expand(event, { from: '2026-12-01', to: '2027-01-20' });
  assert.deepEqual(list.map((o) => [o.key, o.startAt.slice(0, 16), o.endAt.slice(0, 16), o.event.title, o.overridden]), [
    ['e@2026-12-23', '2026-12-23T16:00', '2026-12-23T17:00', '課', false], ['e@2026-12-30', '2026-12-31T10:00', '2026-12-31T11:00', '課', true], ['e@2027-01-06', '2027-01-06T16:00', '2027-01-06T17:00', '期末考', true],
    ['e@2027-01-13', '2027-01-13T09:00', '2027-01-13T12:00', '課', true], ['e@2027-01-20', '2027-01-20T16:00', '2027-01-20T17:00', '課', false]]);
  assert.equal(list[2].event.location, '教室');
  assert.equal(list[2].event.id, 'e');
  // 搬到範圍外就不出現；從範圍外搬進來就出現
  const far = { ...WED, overrides: { '2026-12-30': { startAt: '2027-03-01T10:00:00+08:00' } } };
  assert.deepEqual(dates(far, '2026-12-28', '2027-01-03'), []);
  assert.deepEqual(R.expand(far, { from: '2027-03-01', to: '2027-03-01' }).map((o) => [o.key, o.originalDate]), [['e@2026-12-30', '2026-12-30']]);
  // 改成全天、改回有時間
  assert.deepEqual(R.expand({ ...WED, overrides: { '2026-12-30': { allDay: true, startAt: '2026-12-30' } } }, { from: '2026-12-30', to: '2026-12-30' }).map((o) => [o.allDay, o.startAt, o.endAt]), [[true, '2026-12-30', '2026-12-30']]);
  // 規則改過、對不到的舊改期不顯示；取消優先於改期
  assert.deepEqual(dates({ ...WED, overrides: { '2026-12-29': { title: '孤兒' } } }, '2026-12-28', '2027-01-03'), ['2026-12-30']);
  assert.deepEqual(dates({ ...WED, exceptionDates: ['2026-12-30'], overrides: { '2026-12-30': { title: 'x' } } }, '2026-12-28', '2027-01-03'), []);
});

test('規則以外多加的幾次（extraDates），和規則重複的只算一次', () => {
  assert.deepEqual(dates({ ...WED, extraDates: ['2026-12-25', '2026-12-30'], overrides: { '2026-12-25': { startAt: '2026-12-25T09:00:00+08:00' } } }, '2026-12-20', '2027-01-01'), ['2026-12-23', '2026-12-25', '2026-12-30']);
  assert.deepEqual(dates({ ...timed('2026-12-23', '16:00', '17:00'), extraDates: ['2027-01-05'] }, '2026-12-01', '2027-02-01'), ['2026-12-23', '2027-01-05']);
});

test('每月 31 號遇小月跳過；選「改成最後一天」就不跳', () => {
  assert.deepEqual(days({ freq: 'monthly' }, '2026-01-31', '2026-12-31'), ['2026-01-31', '2026-03-31', '2026-05-31', '2026-07-31', '2026-08-31', '2026-10-31', '2026-12-31']);
  assert.deepEqual(days(R.rulePresets('2026-01-31').find((p) => p.label.includes('改成最後一天')).rule, '2026-01-31', '2026-06-30'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30']);
  assert.deepEqual(days({ freq: 'monthly', byMonthDay: [-1] }, '2027-12-31', '2028-04-30'), ['2027-12-31', '2028-01-31', '2028-02-29', '2028-03-31', '2028-04-30']);
  assert.deepEqual(days({ freq: 'monthly', byMonthDay: [30] }, '2026-01-30', '2026-04-30'), ['2026-01-30', '2026-03-30', '2026-04-30']);
});

test('2 月 29 日每年：只有閏年；預設選項會在平年改成 2 月 28 日', () => {
  assert.deepEqual(days({ freq: 'yearly' }, '2024-02-29', '2037-01-01'), ['2024-02-29', '2028-02-29', '2032-02-29', '2036-02-29']);
  const preset = R.rulePresets('2028-02-29').find((p) => p.label.startsWith('每年 2 月 29'));
  assert.deepEqual(days(preset.rule, '2028-02-29', '2032-12-31'), ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
});

test('第幾個（bySetPos）：每週、每月、每年', () => {
  assert.deepEqual(days({ freq: 'monthly', byWeekday: [3], bySetPos: [2] }, '2026-12-01', '2027-04-30'), ['2026-12-09', '2027-01-13', '2027-02-10', '2027-03-10', '2027-04-14']);
  assert.deepEqual(days({ freq: 'monthly', byWeekday: [1, 2, 3, 4, 5], bySetPos: [-1] }, '2026-12-01', '2027-05-31'), ['2026-12-31', '2027-01-29', '2027-02-26', '2027-03-31', '2027-04-30', '2027-05-31']);
  // 每週的集合從那一週的開頭算（RFC 5545），開始日之前的只是不顯示
  assert.deepEqual(days({ freq: 'weekly', byWeekday: [1, 3, 5], bySetPos: [-1] }, '2026-12-23', '2027-01-10'), ['2026-12-25', '2027-01-01', '2027-01-08']);
  assert.deepEqual(days({ freq: 'weekly', byWeekday: [1, 3, 5], bySetPos: [1] }, '2026-12-23', '2027-01-10'), ['2026-12-28', '2027-01-04']);
  assert.deepEqual(days({ freq: 'yearly', byMonth: [5], byWeekday: [7], bySetPos: [2] }, '2026-01-01', '2029-12-31'), ['2026-05-10', '2027-05-09', '2028-05-14', '2029-05-13']);
  assert.deepEqual(days({ freq: 'yearly', byWeekday: [1, 2, 3, 4, 5], bySetPos: [1] }, '2026-01-01', '2029-01-31'), ['2026-01-01', '2027-01-01', '2028-01-03', '2029-01-01']);
});

test('隔週：一週從週一或週日開始，結果不同（RFC 5545 的例子）', () => {
  const rule = { freq: 'weekly', interval: 2, byWeekday: [2, 7], count: 4 };
  assert.deepEqual(days(rule, '1997-08-05'), ['1997-08-05', '1997-08-10', '1997-08-19', '1997-08-24']);
  assert.deepEqual(days({ ...rule, weekStart: 7 }, '1997-08-05'), ['1997-08-05', '1997-08-17', '1997-08-19', '1997-08-31']);
});

test('農曆每年：中秋、除夕、閏月生日、隔年、次數', () => {
  assert.deepEqual(days({ freq: 'lunar-yearly', lunar: { month: 8, day: 15 } }, '2023-09-29', '2028-01-01'), ['2023-09-29', '2024-09-17', '2025-10-06', '2026-09-25', '2027-09-15']);
  // 臘月三十：小月就是廿九，也就是每年除夕
  assert.deepEqual(days({ freq: 'lunar-yearly', lunar: { month: 12, day: 30 } }, '2025-01-28', '2029-03-01'), ['2025-01-28', '2026-02-16', '2027-02-05', '2028-01-25', '2029-02-12']);
  // 閏六月生的：有閏六月的年份過閏六月，其他年份過六月
  const leap = days({ freq: 'lunar-yearly', lunar: { month: 6, day: 5, leap: true } }, '2025-07-29', '2028-12-31');
  assert.deepEqual(leap, [fromLunar({ year: 2025, month: 6, day: 5, leap: true }), ...[2026, 2027, 2028].map((year) => fromLunar({ year, month: 6, day: 5 }))]);
  assert.deepEqual(days({ freq: 'lunar-yearly', interval: 2, lunar: { month: 1, day: 1 }, count: 3 }, '2026-02-17'), ['2026-02-17', '2028-01-26', '2030-02-03']);
  assert.deepEqual(days({ freq: 'lunar-yearly', lunar: { month: 8, day: 15 }, until: '2025-10-06' }, '2024-09-17'), ['2024-09-17', '2025-10-06']);
  // 沒寫農曆幾月幾日就用開始日換算
  assert.deepEqual(days({ freq: 'lunar-yearly' }, '2026-09-25', '2028-01-01'), ['2026-09-25', '2027-09-15']);
});

test('until 含當天、count 含第一次、limit', () => {
  assert.deepEqual(dates({ ...WED, recurrence: { ...WED.recurrence, until: '2027-01-06' } }, '2026-12-01', '2027-12-31'), ['2026-12-23', '2026-12-30', '2027-01-06']);
  assert.deepEqual(dates({ ...WED, recurrence: { ...WED.recurrence, count: 2 } }, '2026-12-01', '2027-12-31'), ['2026-12-23', '2026-12-30']);
  assert.deepEqual(R.expand(WED, { from: '2027-06-01', limit: 2 }).map((o) => o.date), ['2027-06-02', '2027-06-09']);
  assert.equal(R.lastDate({ freq: 'weekly', byWeekday: [3], count: 10 }, '2026-12-23', T), '2027-02-24');
  assert.equal(R.lastDate({ freq: 'weekly', byWeekday: [3] }, '2026-12-23', T), null);
  assert.equal(R.lastDate({ freq: 'weekly', byWeekday: [3], until: '2027-01-12' }, '2026-12-23', T), '2027-01-06');
});

test('夏令時間切換：紐約每天早上九點一直是早上九點', () => {
  const daily = { id: 'n', startAt: '2026-03-06T09:00:00-05:00', endAt: '2026-03-06T09:30:00-05:00', timezone: NY, recurrence: { freq: 'daily' } };
  assert.deepEqual(R.expand(daily, { from: '2026-03-07', to: '2026-03-09' }).map((o) => o.startAt), ['2026-03-07T09:00:00-05:00', '2026-03-08T09:00:00-04:00', '2026-03-09T09:00:00-04:00']);
  assert.deepEqual(R.expand(daily, { from: '2026-10-31', to: '2026-11-02' }).map((o) => o.startAt), ['2026-10-31T09:00:00-04:00', '2026-11-01T09:00:00-05:00', '2026-11-02T09:00:00-05:00']);
  // 跳過的 02:30 順延成 03:30；跨過換時差的長日程，結束也維持當地時刻
  const early = { ...daily, startAt: '2026-03-06T02:30:00-05:00', endAt: '2026-03-06T04:00:00-05:00' };
  assert.deepEqual(R.expand(early, { from: '2026-03-08', to: '2026-03-08' }).map((o) => [o.startAt, o.endAt]), [['2026-03-08T03:30:00-04:00', '2026-03-08T04:00:00-04:00']]);
  const short = R.expand({ ...early, endAt: '2026-03-06T02:45:00-05:00' }, { from: '2026-03-08', to: '2026-03-08' })[0];
  assert.ok(toMs(short.endAt) > toMs(short.startAt));
  const overnight = { ...daily, startAt: '2026-03-06T22:00:00-05:00', endAt: '2026-03-07T06:00:00-05:00' };
  assert.deepEqual(R.expand(overnight, { from: '2026-03-08', to: '2026-03-08' }).map((o) => [o.startAt, o.endAt]), [['2026-03-07T22:00:00-05:00', '2026-03-08T06:00:00-04:00'], ['2026-03-08T22:00:00-04:00', '2026-03-09T06:00:00-04:00']]);
});

test('用別的時區看：date 是看的人的日期，originalDate 是日程自己的日期', () => {
  const standup = { id: 's', startAt: '2026-12-21T20:00:00-05:00', endAt: '2026-12-21T21:00:00-05:00', timezone: NY, recurrence: { freq: 'weekly', byWeekday: [1] } };
  assert.deepEqual(R.expand(standup, { from: '2026-12-22', to: '2026-12-29', tz: T }).map((o) => [o.date, o.originalDate, o.key, o.startAt]), [['2026-12-22', '2026-12-21', 's@2026-12-21', '2026-12-21T20:00:00-05:00'], ['2026-12-29', '2026-12-28', 's@2026-12-28', '2026-12-28T20:00:00-05:00']]);
  assert.deepEqual(R.expand(standup, { from: '2026-12-21', to: '2026-12-21', tz: T }), []);
  assert.deepEqual(R.occurrenceDays(R.expand(standup, { from: '2026-12-21', to: '2026-12-21' })[0], { tz: T }), ['2026-12-22']);
});

test('跨日與多日全天', () => {
  const trip = allDay('2026-12-26', '2026-12-28');
  const [o] = R.expand(trip, { from: '2026-12-28', to: '2027-01-02' });
  assert.deepEqual([o.date, o.startAt, o.endAt, o.allDay], ['2026-12-26', '2026-12-26', '2026-12-28', true]);
  assert.deepEqual(R.occurrenceDays(o), ['2026-12-26', '2026-12-27', '2026-12-28']);
  assert.deepEqual(R.occurrenceDays(o, { from: '2026-12-28', to: '2027-01-02' }), ['2026-12-28']);
  assert.deepEqual(R.expand(trip, { from: '2026-12-29', to: '2027-01-02' }), []);
  // 每月一次、一次三天
  assert.deepEqual(R.expand({ ...trip, recurrence: { freq: 'monthly' } }, { from: '2027-01-28', to: '2027-02-27' }).map((x) => [x.startAt, x.endAt]), [['2027-01-26', '2027-01-28'], ['2027-02-26', '2027-02-28']]);
  const party = timed('2026-12-31', '21:00', '2027-01-01T02:00');
  assert.deepEqual(R.occurrenceDays(R.expand(party, { from: '2027-01-01', to: '2027-01-01' })[0]), ['2026-12-31', '2027-01-01']);
});

test('很多筆一起展開：照時間排、同一天全天在前、刪除與封存的略過', () => {
  const list = R.expandAll([WED, allDay('2026-12-23'), timed('2026-12-23', '09:00', '10:00', { id: 'm' }), { ...WED, id: 'x', deletedAt: '2026-12-01T00:00:00+08:00' }, { ...WED, id: 'y', archived: true }, null, { id: 'bad' }], { from: '2026-12-23', to: '2026-12-30' });
  assert.deepEqual(list.map((o) => o.key), ['d@2026-12-23', 'm@2026-12-23', 'e@2026-12-23', 'e@2026-12-30']);
  const events = [WED, { ...WED, id: 'z' }], range = {from: '2026-12-23', to: '2027-12-30'};
  const sample = R.expandAll(events, {...range,limit:3});
  assert.equal(sample.length, 3);
  assert.deepEqual(sample.map(o=>o.key),['e@2026-12-23','z@2026-12-23','e@2026-12-30']);
  assert.deepEqual(sample,R.expandAll(events,range).slice(0,3));
});

test('下一次', () => {
  assert.equal(R.nextOccurrence(WED, '2026-12-23T16:00:00+08:00').date, '2026-12-23');
  assert.equal(R.nextOccurrence(WED, '2026-12-23T16:01:00+08:00').date, '2026-12-30');
  assert.equal(R.nextOccurrence({ ...WED, exceptionDates: ['2026-12-30'] }, '2026-12-24').date, '2027-01-06');
  assert.equal(R.nextOccurrence(timed('2026-12-01', '10:00', '11:00'), '2026-12-23'), null);
  assert.equal(R.nextOccurrence({ ...allDay('2000-09-12'), recurrence: { freq: 'lunar-yearly', lunar: { month: 8, day: 15 } } }, '2026-12-23').date, '2027-09-15');
});

test('改一次、之後都改、全部改', () => {
  const event = { ...WED, exceptionDates: ['2027-01-20'], overrides: { '2026-12-30': { title: '改過' }, '2027-01-27': { title: '之後改過' } } };
  const one = R.editSeries(event, '2027-01-06', { startAt: '2027-01-07T10:00:00+08:00' });
  assert.equal(one.create, null);
  assert.deepEqual(one.update.overrides['2027-01-06'], { startAt: '2027-01-07T10:00:00+08:00' });
  assert.deepEqual(one.update.overrides['2026-12-30'], { title: '改過' });
  // 這次與之後改到週四早上十點
  const after = R.editSeries(event, '2027-01-06', { startAt: '2027-01-07T10:00:00+08:00' }, 'following');
  assert.equal(after.create.id, undefined);
  assert.deepEqual(dates(after.update, '2026-12-01', '2027-02-28'), ['2026-12-23', '2026-12-30']);
  assert.deepEqual(R.expand(after.create, { from: '2026-12-01', to: '2027-02-05' }).map((o) => o.startAt.slice(0, 16)), ['2027-01-07T10:00', '2027-01-14T10:00', '2027-01-28T10:00', '2027-02-04T10:00'], '取消的那次也跟著挪');
  assert.deepEqual(after.create.recurrence.byWeekday, [4]);
  assert.deepEqual(Object.keys(after.create.overrides), ['2027-01-28']);
  // 全部改：整串挪一天，第一次也挪
  const all = R.editSeries(event, '2027-01-06', { startAt: '2027-01-07T10:00:00+08:00', title: '新名稱' }, 'all');
  assert.deepEqual(R.expand(all.update, { from: '2026-12-01', to: '2027-01-08' }).map((o) => [o.startAt.slice(0, 16), o.event.title]), [['2026-12-24T10:00', '新名稱'], ['2026-12-31T10:00', '改過'], ['2027-01-07T10:00', '新名稱']]);
  assert.equal(R.editSeries(event, '2027-01-07', { title: 'x' }), null, '這天沒有這堂課');
  // 只改名稱不動時間
  assert.deepEqual(R.editSeries(event, '2027-01-06', { title: '新名稱' }, 'all').update.startAt, WED.startAt);
});

test('切成前後兩串時，次數限制扣掉前面用掉的', () => {
  const event = { ...WED, recurrence: { ...WED.recurrence, count: 6 } }, { update, create } = R.editSeries(event, '2027-01-06', { title: '新' }, 'following');
  assert.deepEqual(dates(update, '2026-12-01', '2028-01-01'), ['2026-12-23', '2026-12-30']);
  assert.deepEqual(dates(create, '2026-12-01', '2028-01-01'), ['2027-01-06', '2027-01-13', '2027-01-20', '2027-01-27']);
});

test('刪掉一次、之後、全部；刪到一次都不剩就整筆刪', () => {
  const one = R.removeFromSeries({ ...WED, overrides: { '2026-12-30': { title: 'x' } } }, '2026-12-30');
  assert.deepEqual(one.update.exceptionDates, ['2026-12-30']);
  assert.equal(one.update.overrides, undefined);
  assert.deepEqual(dates(R.removeFromSeries(WED, '2027-01-06', 'following').update, '2026-12-01', '2028-01-01'), ['2026-12-23', '2026-12-30']);
  assert.equal(R.removeFromSeries(WED, '2027-01-06', 'all').update, null);
  assert.equal(R.removeFromSeries(WED, '2026-12-23', 'following').update, null);
  assert.equal(R.removeFromSeries({ ...WED, recurrence: { ...WED.recurrence, count: 1 } }, '2026-12-23').update, null);
  assert.equal(R.removeFromSeries(timed('2026-12-23', '10:00', '11:00'), '2026-12-23').update, null);
});

test('開始日不在規則裡時挪到第一次', () => {
  const monday = timed('2026-12-21', '16:00', '17:00', { recurrence: { freq: 'weekly', byWeekday: [3] } });
  assert.deepEqual([R.alignStart(monday).startAt, R.alignStart(monday).endAt], ['2026-12-23T16:00:00+08:00', '2026-12-23T17:00:00+08:00']);
  assert.equal(R.alignStart(WED), WED);
  assert.equal(R.alignStart({ ...WED, recurrence: { freq: 'monthly', byMonth: [2], byMonthDay: [30] } }), null);
});

test('待辦也能展開；期限時刻在換時差那天不會差一小時', () => {
  const task = R.taskAsEvent({ id: 't', title: '交報告', status: 'todo', due: '2026-12-25', dueTime: '18:00', repeat: { freq: 'weekly' } }, T);
  assert.deepEqual([task.startAt, task.endAt, task.allDay, task.status, task.busy, task.kind], ['2026-12-25T18:00:00+08:00', '2026-12-25T18:00:00+08:00', false, 'scheduled', 'free', 'task']);
  assert.deepEqual(dates(task, '2026-12-25', '2027-01-08'), ['2026-12-25', '2027-01-01', '2027-01-08']);
  assert.equal(R.taskAsEvent({ due: '2026-03-08', dueTime: '15:00' }, NY).startAt, '2026-03-08T15:00:00-04:00');
  assert.deepEqual([R.taskAsEvent({ due: '2026-12-25' }, T).allDay, R.taskAsEvent({ title: 'x' }, T)], [true, null]);
});

test('中文說明', () => {
  const cases = [
    [null, '不重複'], [{ freq: 'daily' }, '每天'], [{ freq: 'daily', interval: 3 }, '每 3 天'], [{ freq: 'weekly', byWeekday: [3] }, '每週三'], [{ freq: 'weekly', byWeekday: [1, 2, 3, 4, 5] }, '每個平日'], [{ freq: 'weekly', byWeekday: [6, 7] }, '每個週末'],
    [{ freq: 'weekly', interval: 2, byWeekday: [2] }, '隔週二'], [{ freq: 'weekly', byWeekday: [1, 3, 5] }, '每週一、三、五'], [{ freq: 'weekly', interval: 3, byWeekday: [1] }, '每 3 週的週一'], [{ freq: 'monthly', byMonthDay: [-1] }, '每月最後一天'], [{ freq: 'monthly', byMonthDay: [1, 15] }, '每月 1 號和 15 號'],
    [{ freq: 'monthly', byWeekday: [3], bySetPos: [2] }, '每月第二個週三'], [{ freq: 'monthly', byWeekday: [5], bySetPos: [-1] }, '每月最後一個週五'], [{ freq: 'monthly', byWeekday: [1, 2, 3, 4, 5], bySetPos: [-1] }, '每月最後一個平日'], [{ freq: 'yearly', byMonth: [12], byMonthDay: [25] }, '每年 12 月 25 日'],
    [{ freq: 'yearly', byMonth: [5], byWeekday: [7], bySetPos: [2] }, '每年 5 月第二個週日'], [{ freq: 'yearly', byMonth: [2], byMonthDay: [29] }, '每年 2 月 29 日（只有閏年）'], [{ freq: 'lunar-yearly', lunar: { month: 8, day: 15 } }, '每年農曆八月十五'], [{ freq: 'lunar-yearly', lunar: { month: 12, day: 30 } }, '每年除夕'],
    [{ freq: 'weekly', byWeekday: [3], until: '2027-06-30' }, '每週三，直到 2027 年 6 月 30 日'], [{ freq: 'weekly', byWeekday: [2], count: 10 }, '每週二，共 10 次'], [{ freq: 'monthly', byMonthDay: [31] }, '每月 31 號（沒有 31 號的月份跳過）']
  ];
  for (const [rule, text] of cases) assert.equal(R.describe(rule), text);
  assert.equal(R.describe({ freq: 'weekly' }, '2026-12-24'), '每週四');
  assert.equal(R.describe({ freq: 'monthly' }, '2026-12-15T10:00:00+08:00'), '每月 15 號');
});

test('快速選項：說明和規則一致，第一次就是當天', () => {
  for (const d of ['2026-12-23', '2026-12-31', '2028-02-29', '2027-01-30', '2026-12-26', '2025-07-29']) for (const p of R.rulePresets(d)) {
    assert.equal(days(p.rule, d, addDays(d, 800))[0], d, `${d} ${p.label}`);
    assert.doesNotMatch(p.label, /undefined|NaN/);
  }
});

test('RRULE 文字：寫、讀、讀不懂的說明', () => {
  assert.equal(R.toRRule({ freq: 'monthly', byWeekday: [3], bySetPos: [2] }), 'FREQ=MONTHLY;BYDAY=2WE');
  assert.equal(R.toRRule({ freq: 'weekly', byWeekday: [3], until: '2027-06-30' }, WED), 'FREQ=WEEKLY;BYDAY=WE;UNTIL=20270630T155959Z', '寫到那天的最後一秒，和 Google 相同');
  assert.equal(R.toRRule({ freq: 'lunar-yearly', lunar: { month: 8, day: 15 } }), 'RSCALE=CHINESE;FREQ=YEARLY;BYMONTH=8;BYMONTHDAY=15;SKIP=BACKWARD');
  assert.deepEqual(R.fromRRule('RSCALE=CHINESE;FREQ=YEARLY;BYMONTH=6L;BYMONTHDAY=5;SKIP=BACKWARD').lunar, { month: 6, day: 5, leap: true });
  assert.equal(R.fromRRule('RRULE:FREQ=DAILY;UNTIL=20261231T155959Z', WED).until, '2026-12-31');
  assert.equal(R.fromRRule('FREQ=DAILY;UNTIL=20261230T170000Z', WED).until, '2026-12-30', '台北 12/31 01:00，那天下午四點的課已經超過期限');
  assert.deepEqual([R.fromRRule('FREQ=HOURLY'), R.fromRRule('FREQ=YEARLY;BYWEEKNO=3'), R.fromRRule('亂寫'), R.fromRRule('')], [null, null, null, null]);
  assert.match(R.parseRRule('FREQ=HOURLY').notes[0], /每小時/);
});

// 量處理器時間而不是時鐘：很多測試同時跑的時候，等別人的時間不能算進來
const cpuMs = (fn) => { const from = process.cpuUsage(); fn(); const { user, system } = process.cpuUsage(from); return (user + system) / 1000; };

test('沒有規則、只列出日期的（別家匯入的）：改一次、刪一次都只動那一次', () => {
  const dates = { id: 'd', title: '不定期聚會', startAt: '2026-12-23T19:00:00+08:00', endAt: '2026-12-23T21:00:00+08:00', timezone: T, recurrence: null, exceptionDates: [], extraDates: ['2027-01-08', '2027-02-05', '2027-03-12'] };
  const all = (e) => R.expand(e, { from: '2026-12-01', to: '2027-12-31' }), list = (e) => all(e).map((o) => o.date.slice(2) + (o.event.title === '改' ? '改' : '')).join(' ');
  assert.equal(list(dates), '26-12-23 27-01-08 27-02-05 27-03-12');
  assert.equal(list(R.removeFromSeries(dates, '2027-02-05').update), '26-12-23 27-01-08 27-03-12');
  assert.equal(list(R.removeFromSeries(dates, '2026-12-23').update), '27-01-08 27-02-05 27-03-12', '刪掉第一次，後面的還在');
  assert.equal(list(R.removeFromSeries(dates, '2027-02-05', 'following').update), '26-12-23 27-01-08');
  assert.deepEqual([R.removeFromSeries(dates, '2026-12-23', 'following'), R.removeFromSeries(dates, '2027-01-08', 'all'), R.removeFromSeries({ ...dates, extraDates: [] }, '2026-12-23')], [{ update: null }, { update: null }, { update: null }]);
  assert.equal(list(R.editSeries(dates, '2027-01-08', { title: '改' }).update), '26-12-23 27-01-08改 27-02-05 27-03-12');
  const cut = R.editSeries(dates, '2027-02-05', { title: '改', startAt: '2027-02-06T19:00:00+08:00' }, 'following');
  assert.deepEqual([list(cut.update), list(cut.create)], ['26-12-23 27-01-08', '27-02-06改 27-03-13改']);
  assert.equal(list(R.editSeries(dates, '2027-02-05', { title: '改' }, 'all').update), '26-12-23改 27-01-08改 27-02-05改 27-03-12改');
  assert.equal(R.editSeries({ ...dates, extraDates: [] }, '2026-12-23', { title: '改' }).update.title, '改', '真的只有一次的就直接改');
});

test('壞掉的資料不會讓畫面當掉', () => {
  for (const e of [null, undefined, {}, { startAt: 'x' }, { startAt: '2026-02-30' }, { ...WED, startAt: null }]) assert.deepEqual(R.expand(e, { from: '2026-12-01', to: '2026-12-31' }), []);
  assert.equal(R.expand({ ...WED, recurrence: { freq: '亂寫' } }, { from: '2026-12-01', to: '2026-12-31' }).length, 1, '規則壞掉就當成不重複');
  assert.equal(R.expand({ ...WED, recurrence: {} }, { from: '2026-12-01', to: '2026-12-31' }).length, 1);
  assert.equal(R.expand({ ...WED, endAt: '2026-12-23T10:00:00+08:00' }, { from: '2026-12-23', to: '2026-12-23' })[0].endAt, '2026-12-23T16:00:00+08:00', '結束比開始早就當成沒有長度');
  assert.deepEqual(R.expand(WED, { from: '2027-01-01', to: '2026-01-01' }), []);
  assert.equal(R.expand({ ...WED, recurrence: { freq: 'weekly', interval: 0, byWeekday: [3, 9, 'x'] } }, { from: '2026-12-23', to: '2026-12-30' }).length, 2);
  // 開始時間壞成 1970 年、每天又重複的，不能每天疊兩萬次
  const broken = { id: 'x', startAt: '1970-01-01T08:00:00+08:00', endAt: '2026-12-25T09:00:00+08:00', timezone: T };
  assert.ok(R.expand({ ...broken, recurrence: { freq: 'daily' } }, { from: '2026-12-24', to: '2026-12-24' }).length <= 370);
  assert.equal(R.expand(broken, { from: '2026-12-24', to: '2026-12-24' }).length, 1, '不重複的長期日程照樣看得到');
  // 永遠不會發生的規則要很快回來，不能一直找
  assert.ok(cpuMs(() => assert.deepEqual(days({ freq: 'monthly', byMonth: [2], byMonthDay: [30] }, '2026-01-01'), [])) < 200);
});

test('50 個重複日程展開一年在 50 毫秒內', () => {
  const kinds = [{ freq: 'daily' }, { freq: 'weekly', byWeekday: [1, 3, 5] }, { freq: 'monthly', byWeekday: [3], bySetPos: [2] }, { freq: 'daily', interval: 2 }, { freq: 'weekly', byWeekday: [1, 2, 3, 4, 5] }, { freq: 'lunar-yearly', lunar: { month: 8, day: 15 } }];
  const make = (rule) => Array.from({ length: 50 }, (_, i) => ({ id: 'p' + i, startAt: `2025-0${1 + (i % 9)}-1${i % 10}T${10 + (i % 9)}:00:00+08:00`, endAt: `2025-0${1 + (i % 9)}-1${i % 10}T${11 + (i % 9)}:30:00+08:00`, timezone: i % 4 ? T : NY, recurrence: rule ?? kinds[i % kinds.length] }));
  const best = (events) => Math.min(...Array.from({ length: 5 }, () => cpuMs(() => R.expandAll(events, { from: '2026-01-01', to: '2026-12-31', tz: T }))));
  assert.equal(R.expandAll(make({ freq: 'daily' }), { from: '2026-01-01', to: '2026-12-31', tz: T }).length >= 18250, true);
  // 全部每天是最重的情形
  const daily = best(make({ freq: 'daily' })), mixed = best(make());
  assert.ok(daily < 50 && mixed < 50, `每天 ${daily.toFixed(1)} 毫秒、混合 ${mixed.toFixed(1)} 毫秒`);
});

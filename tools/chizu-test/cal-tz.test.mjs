// 時區換算：獨立資料是各國公告的換時差日期，以及直接問 Intl 的結果（引擎自己存表，不是每次問 Intl）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Z from '../../chizu/cal/tz.mjs';
import { dayNum, dayStr, toDay, addDays, diffDays, isDate, weekday, weekdayName, daysInMonth, toMin, fromMin } from '../../chizu/cal/day.mjs';

const T = 'Asia/Taipei', NY = 'America/New_York';

test('日期工具：天數、星期、月底、閏年', () => {
  assert.equal(dayNum('1970-01-01'), 0);
  assert.equal(dayStr(dayNum('2026-12-24')), '2026-12-24');
  for (let n = dayNum('1890-01-01'); n < dayNum('2110-01-01'); n += 37) {
    const d = new Date(n * 86400000);
    assert.equal(dayStr(n), d.toISOString().slice(0, 10));
    assert.equal(weekday(dayStr(n)), d.getUTCDay() || 7);
    assert.equal(toDay(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()), n);
  }
  assert.deepEqual([[2024, 2], [2026, 2], [2000, 2], [2100, 2], [2026, 4], [2026, 12]].map(([y, m]) => daysInMonth(y, m)), [29, 28, 29, 28, 30, 31]);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(diffDays('2026-12-24', '2027-01-01'), 8);
  assert.equal(weekdayName(weekday('2026-12-24')), '週四');
  assert.deepEqual(['2026-02-29', '2026-13-01', '2026-1-1', '', null, 20261224, '2024-02-29'].map(isDate), [false, false, false, false, false, false, true]);
  assert.equal(toMin('09:05'), 545);
  assert.equal(fromMin(1439), '23:59');
});

test('台北時間來回', () => {
  assert.equal(Z.zonedToISO('2026-12-24', '15:00', T), '2026-12-24T15:00:00+08:00');
  assert.deepEqual(Z.isoToZoned('2026-12-24T07:00:00Z', T), { date: '2026-12-24', time: '15:00', offset: '+08:00', weekday: 4 });
  assert.deepEqual(Z.isoToZoned('2026-12-24', T), { date: '2026-12-24', time: null, offset: null, weekday: 4 });
  assert.equal(Z.zonedToISO('2026-12-24', '24:00', T), '2026-12-25T00:00:00+08:00');
  assert.equal(Z.toMs('2026-12-24T15:00', T), Date.UTC(2026, 11, 24, 7));
  assert.equal(Z.toMs('2026-12-24T15:00:30.500+0800'), Date.UTC(2026, 11, 24, 7, 0, 30));
  assert.deepEqual(Z.tzNow('2026-12-23T18:30:00Z', T), { date: '2026-12-24', time: '02:30', offset: '+08:00', weekday: 4, iso: '2026-12-24T02:30:00+08:00' });
});

test('夏令時間：跳過的一小時往後順延、重複的一小時取第一次', () => {
  // 美國 2026 年：3/8 02:00 → 03:00、11/1 02:00 → 01:00
  assert.equal(Z.zonedToISO('2026-03-07', '02:30', NY), '2026-03-07T02:30:00-05:00');
  assert.equal(Z.zonedToISO('2026-03-08', '02:30', NY), '2026-03-08T03:30:00-04:00');
  assert.equal(Z.zonedToISO('2026-03-08', '03:00', NY), '2026-03-08T03:00:00-04:00');
  assert.equal(Z.zonedToISO('2026-11-01', '01:30', NY), '2026-11-01T01:30:00-04:00');
  assert.equal(Z.zonedToISO('2026-11-01', '02:00', NY), '2026-11-01T02:00:00-05:00');
  assert.equal(Z.isoToZoned('2026-11-01T06:30:00Z', NY).time, '01:30');
  assert.equal(Z.isoToZoned('2026-11-01T05:30:00Z', NY).time, '01:30');
  // 換時差剛好在午夜的地方：智利 2026/9/6 00:00 → 01:00
  assert.equal(Z.zonedToISO('2026-09-06', '00:00', 'America/Santiago'), '2026-09-06T01:00:00-03:00');
  // 時差不是整點的地方、南半球、只差半小時的夏令時間
  assert.equal(Z.zonedToISO('2026-07-01', '12:00', 'Asia/Kolkata'), '2026-07-01T12:00:00+05:30');
  assert.equal(Z.zonedToISO('2026-07-01', '12:00', 'Asia/Kathmandu'), '2026-07-01T12:00:00+05:45');
  assert.equal(Z.zonedToISO('2026-01-01', '12:00', 'Australia/Sydney'), '2026-01-01T12:00:00+11:00');
  assert.equal(Z.zonedToISO('2026-01-01', '12:00', 'Australia/Lord_Howe'), '2026-01-01T12:00:00+11:00');
  assert.equal(Z.zonedToISO('2026-07-01', '12:00', 'Australia/Lord_Howe'), '2026-07-01T12:00:00+10:30');
  // 薩摩亞 2011 年跳過了 12/30 一整天；台灣 1945–1979 也實施過夏令時間
  assert.equal(Z.isoToZoned('2011-12-30T10:30:00Z', 'Pacific/Apia').date, '2011-12-31');
  assert.equal(Z.isoToZoned('1975-07-01T00:00:00Z', T).offset, '+09:00');
});

test('和 Intl 逐一比對：12 個時區、換時差前後每小時', () => {
  const parts = (tz) => new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  let checked = 0;
  for (const tz of [T, NY, 'Europe/London', 'Europe/Berlin', 'America/Sao_Paulo', 'Australia/Sydney', 'Australia/Lord_Howe', 'Africa/Casablanca', 'Asia/Tehran', 'America/Santiago', 'Pacific/Apia', 'Asia/Kathmandu']) {
    const f = parts(tz), check = (ms) => {
      const p = {}; for (const { type, value } of f.formatToParts(ms)) p[type] = value;
      const z = Z.isoToZoned(Z.toISO(ms, tz), tz), hour = p.hour === '24' ? '00' : p.hour;
      assert.equal(`${z.date} ${z.time}`, `${p.year}-${p.month}-${p.day} ${hour}:${p.minute}`, `${tz} ${new Date(ms).toISOString()}`);
      assert.equal(Z.toMs(Z.toISO(ms, tz)), ms);
      checked++;
    };
    for (let ms = Date.UTC(2010, 0, 1); ms < Date.UTC(2032, 0, 1); ms += 83 * 3600000) check(ms);
    for (const [y, m] of [[2026, 2], [2026, 3], [2026, 9], [2026, 10], [2030, 0]]) for (let ms = Date.UTC(y, m, 1); ms < Date.UTC(y, m, 31); ms += 4 * 3600000) check(ms);
  }
  assert.ok(checked > 30000);
});

test('固定時差、新舊名稱、不認得的時區', () => {
  assert.equal(Z.toISO(0, '+08:00'), '1970-01-01T08:00:00+08:00');
  assert.equal(Z.toISO(0, 'UTC+0530'), '1970-01-01T05:30:00+05:30');
  assert.equal(Z.toISO(0, 'UTC'), '1970-01-01T00:00:00+00:00');
  assert.equal(Z.zone('-03:00').offsetAt(0), -180);
  for (const [a, b] of [['Europe/Kyiv', 'Europe/Kiev'], ['Asia/Kolkata', 'Asia/Calcutta'], ['Asia/Ho_Chi_Minh', 'Asia/Saigon']]) { assert.ok(Z.isTz(a) && Z.isTz(b)); assert.equal(Z.toISO(0, a), Z.toISO(0, b)); }
  assert.deepEqual([T, 'UTC', '+08:00', 'Mars/Olympus', '', null, undefined].map(Z.isTz), [true, true, true, false, false, false, false]);
  assert.equal(Z.zonedToISO('2026-12-24', '15:00', 'Mars/Olympus'), '2026-12-24T15:00:00+08:00', '不認得的退回台北');
});

test('看不懂的日期時刻回 null 或 NaN，不丟例外', () => {
  for (const [d, t] of [['2026-02-30', '10:00'], ['2026-12-24', '25:00'], ['2026-12-24', '10:60'], ['2026-12-24', '早上'], [null, '10:00'], ['', '']]) assert.equal(Z.zonedToISO(d, t, T), null, `${d} ${t}`);
  for (const s of ['', null, undefined, 'x', '2026-13-01T00:00:00Z', '2026-12-24T25:00:00Z', {}]) { assert.ok(Number.isNaN(Z.toMs(s, T)), String(s)); assert.equal(Z.isoToZoned(s, T), null); }
  assert.equal(Z.toISO(NaN, T), null);
  assert.equal(Z.tzNow(undefined, T), null);
});

test('時區名稱', () => {
  assert.deepEqual([T, NY, 'Asia/Tokyo', '+08:00', 'UTC'].map(Z.tzLabel), ['台北時間', '紐約時間', '東京時間', 'UTC+08:00', 'UTC']);
  assert.match(Z.tzLabel('Africa/Nairobi'), /時間$/);
  assert.ok(Z.timeZones().length >= 18 && Z.timeZones().includes(T));
});

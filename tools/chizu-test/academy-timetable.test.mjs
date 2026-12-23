// 課表：貼上的文字、表格、照片的文字框都讀成同一種課；單雙週換算
import test from 'node:test';
import assert from 'node:assert/strict';
import { PERIODS, classRule, firstDate, periodsOf, weekNo } from '../../chizu/modules/academy/terms.mjs';
import { fromICS, readBoxes, readLine, readTimetable } from '../../chizu/modules/academy/timetable-read.mjs';
const pick = (s) => s && [s.title, s.day, s.from, s.to, s.room, s.teacher, s.parity];

test('一行一堂課的幾種常見寫法', () => {
  assert.deepEqual(pick(readLine('週一 3-4 日文會話 E301 王老師', PERIODS)), ['日文會話', 1, '10:20', '12:10', 'E301', '王老師', 'every']);
  assert.deepEqual(pick(readLine('日文會話 (一)34 E301', PERIODS)), ['日文會話', 1, '10:20', '12:10', 'E301', '', 'every']);
  assert.deepEqual(pick(readLine('星期二 10:10-12:00 微積分 理學院203', PERIODS)).slice(0, 4), ['微積分', 2, '10:10', '12:00']);
  assert.deepEqual(pick(readLine('週五 第5節 經濟學(單週)', PERIODS)), ['經濟學', 5, '13:10', '14:00', '', '', 'odd']);
  assert.equal(readLine('這是一段說明文字', PERIODS), null);
  const r = readTimetable('週一 3-4 日文會話 E301\n備註：第一週不上課\n週三 1 體育', PERIODS); assert.equal(r.slots.length, 2); assert.deepEqual(r.left, ['備註：第一週不上課']);
});

test('從試算表複製的表格、照片的文字框：連堂合成一堂，星期與節次對得上', () => {
  const t = ['節次\t一\t二\t三\t四\t五', '1\t國文 A101\t\t英文 B203 林老師\t\t', '2\t國文 A101\t\t\t\t體育', '3\t\t\t\t\t'].join('\n'), r = readTimetable(t, PERIODS);
  assert.equal(r.by, 'table'); assert.deepEqual(r.slots.map(pick), [['國文', 1, '08:10', '10:00', 'A101', '', 'every'], ['英文', 3, '08:10', '09:00', 'B203', '林老師', 'every'], ['體育', 5, '09:10', '10:00', '', '', 'every']]);
  const b = (text, x, y) => ({ text, box: { x, y, w: 60, h: 20 } }), boxes = readBoxes([b('週一', 100, 0), b('週二', 200, 0), b('週三', 300, 0), b('1', 10, 50), b('2', 10, 100), b('國文', 100, 45), b('A101', 100, 65), b('體育', 305, 100)], PERIODS);
  assert.deepEqual(boxes.slots.map((s) => [s.title, s.day, s.from, s.room]), [['國文', 1, '08:10', 'A101'], ['體育', 3, '09:10', '']]);
});

test('單雙週：第一次上課的日期、重複規則、第幾週', () => {
  const t = { start: '2026-09-07', end: '2027-01-08' };   // 星期一開學
  assert.equal(firstDate(3, 'every', t), '2026-09-09'); assert.equal(firstDate(3, 'even', t), '2026-09-16'); assert.equal(firstDate(3, 'odd', { start: '2026-09-10' }), '2026-09-23');
  assert.deepEqual([firstDate(3, 'every', null, '2026-12-24'), firstDate(7, 'every', null, '2026-12-27'), firstDate(1, 'every', null, '2026-12-27')], ['2026-12-23', '2026-12-27', '2026-12-21'], '沒有學期：從這一週開始，週末排課表不會是空的');
  const r = classRule({ day: 3, from: '10:20', to: '12:10', parity: 'even' }, t); assert.equal(r.startAt.slice(0, 16), '2026-09-16T10:20'); assert.deepEqual(r.recurrence, { freq: 'weekly', interval: 2, byWeekday: [3], until: '2027-01-08' });
  assert.equal(weekNo('2026-09-13', t), 1); assert.equal(weekNo('2026-09-14', t), 2); assert.equal(weekNo('2026-09-01', t), null); assert.equal(weekNo('2027-02-01', t), null);
  assert.deepEqual(periodsOf('10:20', '12:10', PERIODS), [2, 3]); assert.equal(periodsOf('19:00', '21:00', PERIODS), null);
});

test('.ics 只收每週固定的課，單次活動不混進來', () => {
  const r = fromICS({ events: [{ title: '統計', startAt: '2026-09-08T14:10:00+08:00', endAt: '2026-09-08T16:00:00+08:00', recurrence: { freq: 'weekly', interval: 1, byWeekday: [2, 4] }, location: 'C305' }, { title: '校慶', allDay: true, date: '2026-11-01' }] });
  assert.deepEqual(r.slots.map((s) => [s.title, s.day, s.from, s.room]), [['統計', 2, '14:10', 'C305'], ['統計', 4, '14:10', 'C305']]); assert.deepEqual(r.left, ['校慶']);
});

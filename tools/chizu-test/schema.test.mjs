// 工具參數的檢查：轉型、必填、選項，還有「格式對、但根本沒有那一天」的日期（模型給的參數都會先過這裡）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check } from '../../chizu/core/schema.mjs';
import { isDate, isTime } from '../../chizu/core/time.mjs';

const T = { type: 'object', required: ['title'], properties: { title: { type: 'string', title: '標題' }, date: { type: 'string', title: '日期', description: '日期 YYYY-MM-DD、節日名稱都可以' }, start: { type: 'string', title: '開始', description: '時間 HH:mm' }, at: { type: 'string', title: '時間', format: 'date-time' }, n: { type: 'integer', title: '數量', minimum: 1 }, days: { type: 'array', title: '哪幾天', items: { type: 'string', description: 'YYYY-MM-DD' } } } };
const bad = (v) => check(T, { title: 'x', ...v }).errors;

test('真的有的日期與時間才算', () => {
  for (const d of ['2027-01-31', '2028-02-29', '2026-12-23']) assert.ok(isDate(d), d); for (const d of ['2027-02-29', '2027-02-30', '2027-13-01', '2027-00-10', '2027-1-5', '', null, '今天']) assert.ok(!isDate(d), String(d));
  for (const t of ['00:00', '09:30', '23:59']) assert.ok(isTime(t), t); for (const t of ['24:00', '9:30', '12:60', '', null]) assert.ok(!isTime(t), String(t));
});
test('日期欄位：不存在的日期會擋下並說是哪一個；說話的寫法與別的文字照樣通過', () => {
  assert.deepEqual(bad({ date: '2027-02-28', start: '09:30', at: '2027-03-01T08:00:00+08:00' }), []); assert.deepEqual(bad({ date: '中秋節' }), []); assert.deepEqual(bad({ start: '9:30' }), []);
  assert.deepEqual(bad({ date: '2027-02-30' }), ['日期：沒有「2027-02-30」這個時間']); assert.equal(bad({ at: '2027-03-01T25:10' }).length, 1); assert.equal(bad({ start: '25:10' }).length, 1); assert.equal(bad({ days: ['2027-01-01', '2027-04-31'] }).length, 1);
});
test('不是日期的欄位不管：標題可以就叫 2027-13-45', () => { assert.deepEqual(check(T, { title: '2027-13-45' }).errors, []); });
test('轉型、必填、範圍', () => {
  assert.equal(check(T, { title: 5, n: '3' }).value.n, 3); assert.equal(check(T, { title: 5 }).value.title, '5'); assert.deepEqual(check(T, {}).errors, ['少了「標題」']); assert.deepEqual(bad({ n: 0 }), ['數量 不能小於 1']); assert.equal(bad({ n: '三' }).length, 1);
});

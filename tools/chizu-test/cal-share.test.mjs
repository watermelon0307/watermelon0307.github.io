// 要貼給別人看的文字：不能漏出行程內容，時區與日期不能讓對方看錯。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { availability, eventCardText } from '../../chizu/cal/share.mjs';
import { expandAll } from '../../chizu/cal/recur.mjs';

const T = 'Asia/Taipei', NOW = '2026-12-23T10:24:00+08:00', at = (time, date) => `${date}T${time}:00+08:00`;
const ev = (title, date, a, b, more = {}) => ({ id: title, title, startAt: at(a, date), endAt: at(b, date), timezone: T, busy: 'busy', ...more });
const OPTIONS = { now: NOW, tz: T, from: '2026-12-23', to: '2026-12-25', workHours: { start: '09:00', end: '21:00' }, protect: [{ label: '午餐', start: '12:00', end: '13:00' }] };
const BUSY = [ev('看精神科', '2026-12-23', '15:00', '16:00', { location: '某某醫院' }), ev('和主管談離職', '2026-12-24', '09:00', '12:00'), ev('私人行程', '2026-12-25', '13:10', '20:20')];

test('有空的時段：只寫時間，看不出在忙什麼', () => {
  const text = availability(BUSY, OPTIONS);
  assert.equal(text, ['我這幾天有空的時間（台北時間）', '12/23（三）10:30–12:00、13:00–15:00、16:00–21:00', '12/24（四）13:00–21:00', '12/25（五）09:00–12:00', '每段至少 1 小時。'].join('\n'), '10:24 往後靠到 10:30；20:20 之後不到一小時不列');
  for (const word of ['精神科', '離職', '私人', '醫院', '午餐']) assert.ok(!text.includes(word), word);
  assert.ok(availability(BUSY, { ...OPTIONS, minMinutes: 30, title: '可以約的時間' }).startsWith('可以約的時間（台北時間）\n'));
  assert.ok(availability(BUSY, { ...OPTIONS, minMinutes: 30 }).includes('12/25（五）09:00–12:00、20:30–21:00'));
});

test('整天到午夜寫 24:00；完全沒空照實說', () => {
  assert.ok(availability([], { ...OPTIONS, workHours: { start: '18:00', end: '24:00' }, protect: [], from: '2026-12-24', to: '2026-12-24' }).includes('12/24（四）18:00–24:00'));
  assert.equal(availability([ev('出國', '2026-12-20', '00:00', '00:00', { endAt: at('00:00', '2026-12-30') })], OPTIONS), '這段時間都排滿了，沒有 1 小時以上的空檔。');
  assert.equal(availability([], { ...OPTIONS, from: '2026-12-20', to: '2026-12-22' }), '這段時間都排滿了，沒有 1 小時以上的空檔。', '已經過去的日子不算有空');
});

test('對方在別的時區：附上對方的時間，跨日要寫日期', () => {
  const text = availability(BUSY, { ...OPTIONS, from: '2026-12-24', to: '2026-12-25', alsoTz: 'America/New_York' });
  assert.ok(text.includes('12/24（四）13:00–21:00（紐約時間 00:00–08:00）'), text);
  assert.ok(text.includes('12/25（五）09:00–12:00（紐約時間 12/24（四）20:00–23:00）'), text);
  assert.ok(!availability(BUSY, { ...OPTIONS, alsoTz: T }).includes('台北時間 '), '同一個時區不用寫兩次');
});

test('行程卡片：時間地點連結，預設不帶備註和參加的人', () => {
  const lesson = ev('日文課', '2026-12-23', '16:00', '17:00', { recurrence: { freq: 'weekly', interval: 1, byWeekday: [3] }, location: '大安區', url: 'https://example.com', description: '這次要考試', participants: [{ name: '小美', email: 'mei@example.com' }], checklist: [{ title: '課本', completed: false }] });
  assert.equal(eventCardText(lesson, { now: NOW }), '日文課\n12 月 23 日（三）16:00–17:00\n每週三\n地點：大安區\n連結：https://example.com');
  assert.equal(eventCardText(lesson, { now: NOW, include: ['participants', 'description', 'checklist'], note: '一起去吧' }), '日文課\n12 月 23 日（三）16:00–17:00\n每週三\n地點：大安區\n連結：https://example.com\n參加：小美\n這次要考試\n準備：\n・課本\n一起去吧');
  const [, second] = expandAll([lesson], { from: '2026-12-20', to: '2027-01-10' });
  assert.equal(eventCardText(second, { now: NOW }).split('\n').slice(0, 3).join('|'), '日文課|12 月 30 日（三）16:00–17:00|地點：大安區', '分享某一次就不寫重複');
});

test('行程卡片：全天、多天、跨日、跨年、別的時區、已取消、只有開始', () => {
  const two = (e, o) => eventCardText(e, { now: NOW, ...o }).split('\n').slice(1).join('|');
  assert.equal(two({ title: 'a', allDay: true, startAt: '2026-12-25', endAt: '2026-12-25', timezone: T }), '12 月 25 日（五）全天');
  assert.equal(two({ title: 'a', allDay: true, startAt: '2026-12-31', endAt: '2027-01-02', timezone: T }), '12 月 31 日（四）到 1 月 2 日（六），共 3 天');
  assert.equal(two({ title: 'a', allDay: true, startAt: '2027-12-31', endAt: '2028-01-01', timezone: T }), '2027 年 12 月 31 日（五）到 2028 年 1 月 1 日（六），共 2 天');
  assert.equal(two({ title: 'a', allDay: true, startAt: '2026-12-01', endAt: '2027-11-30', timezone: T }), '12 月 1 日（二）到 2027 年 11 月 30 日（二），共 365 天');
  assert.equal(two({ title: 'a', allDay: true, startAt: '2027-01-02', endAt: '2027-01-02', timezone: T }), '2027 年 1 月 2 日（六）全天', '不是今年就寫年份');
  assert.equal(two({ title: 'a', startAt: at('21:00', '2026-12-31'), endAt: at('01:30', '2027-01-01'), timezone: T }), '12 月 31 日（四）21:00 到 1 月 1 日（五）01:30');
  assert.equal(two({ title: 'a', startAt: at('21:00', '2026-12-24'), endAt: at('00:00', '2026-12-25'), timezone: T }), '12 月 24 日（四）21:00–24:00');
  assert.equal(two({ title: 'a', startAt: '2026-12-23T09:30:00-05:00', endAt: '2026-12-23T10:00:00-05:00', timezone: 'America/New_York' }, { tz: T }), '12 月 23 日（三）09:30–10:00（紐約時間）|台北時間是 12 月 23 日（三）22:30–23:00');
  assert.equal(two({ title: 'a', startAt: at('15:00', '2026-12-24'), endAt: at('15:00', '2026-12-24'), timezone: T }), '12 月 24 日（四）15:00');
  assert.equal(eventCardText({ title: ' ', status: 'cancelled', startAt: '2026-12-25', endAt: '2026-12-25', allDay: true }, { now: NOW }).split('\n')[0], '沒有名稱的行程（已取消）');
  assert.deepEqual([eventCardText(null), eventCardText({}), eventCardText({ title: 'x' })], ['', '', '']);
});

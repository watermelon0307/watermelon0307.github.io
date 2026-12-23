// 視圖的純函式：篩選、排序、分組、統計、文字讀成欄位值、一萬筆的速度。
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ = 'Asia/Taipei';
const { applyView, calc, calcText, calcsOf, opsOf, seedValues, groupItems, shift } = await import('../../chizu/views/filter.mjs');
const { newField, parseValue, textOf, sortKey, compareKeys, isEmpty, FIELD_TYPES, numText, dateText } = await import('../../chizu/views/fields.mjs');
const T = '2026-12-23';
const fields = [{ id: 'title', name: '名稱', type: 'text' }, { id: 'state', name: '狀態', type: 'status', options: [{ id: 'a', name: '想做', color: 'cocoa' }, { id: 'b', name: '在做', color: 'cheese' }, { id: 'c', name: '做完', color: 'matcha' }] }, { id: 'cost', name: '花費', type: 'currency' }, { id: 'due', name: '期限', type: 'date' }, { id: 'tags', name: '標籤', type: 'tags' }, { id: 'ok', name: '收到', type: 'check' }, { id: 'span', name: '期間', type: 'daterange' }, { id: 'who', name: '誰', type: 'person' }];
const make = (rows) => ({ fields, items: rows, get: (o, id) => o[id], label: (id) => ({ p1: '小安', p2: '阿哲' })[id] || id });
const src = make([{ id: 1, title: '起司蛋糕', state: 'c', cost: 320, due: '2026-12-20', tags: ['甜', '試做'], ok: true, who: 'p1' }, { id: 2, title: '抹茶捲', state: 'a', cost: 80, due: '2026-12-23', tags: ['甜'], ok: false, who: 'p2' }, { id: 3, title: '鹹派', state: 'b', cost: null, due: '2026-12-31', tags: [], ok: false }, { id: 4, title: '起司塔 10 號', state: 'a', cost: 120, due: null, tags: ['試做'], span: { start: '2026-12-20', end: '2026-12-25' } }, { id: 5, title: '起司塔 2 號', state: null, cost: 45.5, due: '2027-01-08' }]);
const ids = (view, more) => applyView(src, view, { today: T, ...more }).items.map((o) => o.id), one = (field, op, value) => ids({ filter: { op: 'and', rules: [{ field, op, value }] } });

test('文字、數字、選項的條件', () => {
  assert.deepEqual(one('title', 'has', '起司'), [1, 4, 5]); assert.deepEqual(one('title', 'lacks', '起司'), [2, 3]); assert.deepEqual(one('title', 'starts', '抹茶'), [2]); assert.deepEqual(one('cost', 'gte', 100), [1, 4]); assert.deepEqual(one('cost', 'between', [40, 90]), [2, 5]); assert.deepEqual(one('cost', 'empty'), [3]); assert.deepEqual(one('state', 'in', ['a', 'b']), [2, 3, 4]); assert.deepEqual(one('state', 'in', ['想做']), [2, 4], '存名稱的舊資料也認得'); assert.deepEqual(one('state', 'notIn', ['a']), [1, 3, 5]);
  assert.deepEqual(one('tags', 'in', ['甜']), [1, 2]); assert.deepEqual(one('tags', 'all', ['甜', '試做']), [1]); assert.deepEqual(one('tags', 'empty'), [3, 5]); assert.deepEqual(one('ok', 'checked'), [1]); assert.deepEqual(one('ok', 'unchecked'), [2, 3, 4, 5]); assert.deepEqual(one('who', 'in', ['p1']), [1]);
});
test('日期的條件：今天、這週、接下來幾天、過期、區間有碰到就算', () => {
  assert.deepEqual(one('due', 'today'), [2]); assert.deepEqual(one('due', 'overdue'), [1]); assert.deepEqual(one('due', 'thisWeek'), [2]); assert.deepEqual(one('due', 'next', 10), [2, 3]); assert.deepEqual(one('due', 'past', 7), [1, 2]); assert.deepEqual(one('due', 'after', '2026-12-31'), [5]); assert.deepEqual(one('due', 'before', '2026-12-23'), [1]); assert.deepEqual(one('due', 'between', ['2026-12-31', '2026-12-22']), [2, 3], '前後填反也可以'); assert.deepEqual(one('span', 'eq', T), [4]); assert.deepEqual(one('span', 'after', '2026-12-25'), []);
});
test('巢狀條件、或、填到一半的規則不算', () => {
  assert.deepEqual(ids({ filter: { op: 'or', rules: [{ field: 'cost', op: 'gt', value: 300 }, { op: 'and', rules: [{ field: 'state', op: 'in', value: ['a'] }, { field: 'ok', op: 'unchecked' }] }] } }), [1, 2, 4]); assert.deepEqual(one('title', 'has', ''), [1, 2, 3, 4, 5]); assert.deepEqual(one('state', 'in', []), [1, 2, 3, 4, 5]); assert.deepEqual(one('沒有這欄', 'has', 'x'), [1, 2, 3, 4, 5]);
  assert.deepEqual(ids({}, { query: '起司 試做' }), [1, 4]); assert.deepEqual(ids({}, { query: '小安' }), [1], '關聯用名稱找得到'); assert.deepEqual(ids({}, { query: '在做' }), [3]);
});
test('排序：空的永遠最後、數字在文字裡照大小、選項照順序、多層', () => {
  assert.deepEqual(ids({ sort: [{ field: 'cost', dir: 'asc' }] }), [5, 2, 4, 1, 3]); assert.deepEqual(ids({ sort: [{ field: 'cost', dir: 'desc' }] }), [1, 4, 2, 5, 3]); assert.deepEqual(ids({ sort: [{ field: 'state', dir: 'asc' }, { field: 'cost', dir: 'desc' }] }), [4, 2, 3, 1, 5]);
  const t = applyView(src, { filter: { op: 'and', rules: [{ field: 'title', op: 'has', value: '塔' }] }, sort: [{ field: 'title', dir: 'asc' }] }).items.map((o) => o.title); assert.deepEqual(t, ['起司塔 2 號', '起司塔 10 號']); assert.equal(compareKeys(sortKey(fields[3], '2026-01-02'), sortKey(fields[3], '2026-01-10'), 1) < 0, true);
});
test('分組：選項照順序、空的一組放最後、多選會出現在好幾組、日期可以按遠近或月份', () => {
  const g = (view) => applyView(src, view, { today: T }).groups.map((x) => [x.name, x.items.map((o) => o.id)]); assert.deepEqual(g({ group: 'state' }), [['想做', [2, 4]], ['在做', [3]], ['做完', [1]], ['沒有狀態', [5]]]); assert.deepEqual(g({ group: 'tags' }), [['甜', [1, 2]], ['試做', [1, 4]], ['沒有標籤', [3, 5]]]); assert.deepEqual(g({ group: 'due' }), [['已經過了', [1]], ['今天', [2]], ['下週', [3]], ['之後', [5]], ['沒有期限', [4]]]);
  assert.deepEqual(g({ group: 'due', opts: { groupUnit: 'month' } }).map((x) => x[0]), ['2026 年 12 月', '2027 年 1 月', '沒有期限']); assert.deepEqual(g({ group: 'ok' }), [['收到', [1]], ['沒勾', [2, 3, 4, 5]]]); assert.deepEqual(g({ group: 'state', opts: { hideEmpty: true, groupOrder: ['c', 'a', 'b'] } }).map((x) => x[0]), ['做完', '想做', '在做', '沒有狀態']);
});
test('放進另一組：日期盡量留著同一天、同一個星期幾、同樣的時刻', () => {
  const G = (unit, id) => groupItems(src, src.items, 'due', { groupUnit: unit }, { today: T, weekStart: 1, name: String }).find((x) => x.id === id); assert.equal(G('month', '2027-01').put({ due: '2026-12-31' }), '2027-01-31'); assert.equal(G('week', '2027-01-04').put({ due: '2026-12-23' }), '2027-01-06'); assert.equal(G('rel', 'today').put({ due: '2026-12-20T09:30' }), '2026-12-23T09:30'); assert.equal(G('month', '').put({ due: '2026-12-31' }), null); assert.deepEqual(shift({ start: '2026-12-31', end: '2027-01-02' }, 1), { start: '2027-01-01', end: '2027-01-03' });
  assert.deepEqual(applyView(src, { group: 'tags' }).groups[0].put(src.items[0]), ['甜']);
});
test('新增的時候先照篩選與那一組填好', () => {
  assert.deepEqual(seedValues(src, { filter: { op: 'and', rules: [{ field: 'state', op: 'in', value: ['b'] }, { field: 'cost', op: 'gt', value: 5 }, { field: 'tags', op: 'in', value: ['甜', '鹹'] }, { field: 'ok', op: 'checked' }] } }), { state: 'b', tags: ['甜'], ok: true }); const v = { group: 'state' }; assert.deepEqual(seedValues(src, v, applyView(src, v).groups[2]), { state: 'c' });
});
test('統計', () => {
  const c = (id, fn) => calc(src, fields.find((f) => f.id === id), src.items, fn); assert.equal(c('cost', 'sum'), 565.5); assert.equal(c('cost', 'avg'), 141.375); assert.equal(c('cost', 'median'), 100); assert.equal(c('cost', 'range'), 274.5); assert.equal(c('tags', 'unique'), 2); assert.equal(c('ok', 'checkedPct'), 20); assert.equal(c('due', 'latest'), '2027-01-08'); assert.equal(calcText(fields[2], 'sum', 565.5), '$565.50'); assert.equal(calcText(fields[2], 'sum', null), '—'); assert.ok(!calcsOf(fields[0]).some((x) => x.fn === 'sum')); assert.ok(opsOf(fields[3]).some((x) => x.op === 'next'));
});
test('文字讀成欄位的值', () => {
  const p = (type, s, more) => parseValue({ ...newField(type), ...more }, s); assert.equal(p('number', '1,280'), 1280); assert.equal(p('currency', 'NT$ 1,280.5'), 1280.5); assert.equal(p('percent', '25%'), 25); assert.equal(p('percent', '25'), 25); assert.equal(p('progress', '120'), 100); assert.equal(p('duration', '1 小時 30 分'), 90); assert.equal(p('duration', '1:30'), 90); assert.equal(p('duration', '45'), 45); assert.equal(p('date', '2026/12/24'), '2026-12-24'); assert.equal(p('date', '民國115年12月24日'), '2026-12-24'); assert.equal(p('date', '不是日期'), undefined); assert.deepEqual(p('daterange', '2026/12/24 ~ 2026/12/26'), { start: '2026-12-24', end: '2026-12-26' }); assert.equal(p('time', '下午 3:05'), '15:05');
  assert.equal(p('check', '是'), true); assert.equal(p('check', ''), false); assert.equal(p('select', 'B', { options: [{ id: 'x', name: 'B' }] }), 'x'); assert.equal(p('select', '沒有', { options: [] }), undefined); assert.deepEqual(parseValue({ type: 'multi', options: [{ id: 'x', name: '甜' }] }, '甜、鹹', { create: (n) => ({ id: 'new-' + n }) }), ['x', 'new-鹹']); assert.deepEqual(p('tags', '#甜 #試做'), ['甜', '試做']); assert.deepEqual(p('location', '25.03, 121.56'), { lat: 25.03, lng: 121.56, address: '' }); assert.deepEqual(p('json', '{"a":1}'), { a: 1 }); assert.equal(p('rating', '9'), 5); assert.equal(p('text', ' 你好 '), '你好');
});
test('顯示成文字：每一種都有字、空的不會出現 undefined', () => {
  for (const t of FIELD_TYPES) for (const v of [null, undefined, '', []]) assert.equal(textOf(newField(t.type), v).includes('undefined'), false, t.type); assert.equal(numText({ type: 'number', format: { unit: '公克' } }, 1200), '1,200 公克'); assert.equal(numText({ type: 'currency', currency: 'JPY' }, 1200), '¥1,200'); assert.match(numText({ type: 'currency', currency: 'USD' }, 3.5), /3\.50/); assert.equal(textOf({ type: 'location' }, { address: '台北市大安區' }), '台北市大安區'); assert.equal(dateText('2025-03-04'), '2025/3/4'); assert.ok(isEmpty({ start: null })); assert.ok(isEmpty({ lat: null, address: '' })); assert.ok(!isEmpty(0));
});
test('一萬筆：篩選加排序加分組在 50 毫秒內', () => {
  const rows = Array.from({ length: 10000 }, (_, i) => ({ id: i, title: '第 ' + ((i * 7919) % 10000) + ' 筆', state: 'abc'[i % 3], cost: (i * 37) % 991, due: `2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, tags: i % 2 ? ['甜'] : [] })), big = make(rows), view = { filter: { op: 'and', rules: [{ field: 'state', op: 'in', value: ['a', 'b'] }, { field: 'cost', op: 'gt', value: 100 }, { field: 'due', op: 'after', value: '2026-03-01' }] }, sort: [{ field: 'cost', dir: 'desc' }], group: 'state' };
  applyView(big, view); const t = [0, 1, 2, 3, 4].map(() => { const s = performance.now(); applyView(big, view); return performance.now() - s; }).sort((a, b) => a - b)[2]; assert.ok(t < 50, t.toFixed(1) + ' 毫秒'); const s = performance.now(); applyView(big, {}, { query: '第 12' }); const q = performance.now(); applyView(big, {}, { query: '第 123' }); assert.ok(performance.now() - q < 50); console.log(`   篩選 ${t.toFixed(1)} 毫秒、第一次搜尋 ${(q - s).toFixed(1)} 毫秒`);
});

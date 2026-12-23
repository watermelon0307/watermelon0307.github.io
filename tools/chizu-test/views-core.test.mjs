// 視圖的資料邏輯（純函式）：打字和貼上怎麼讀、換型別、篩選、分組、排序、匯入時猜型別、一萬筆的速度。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TYPES, newField, fromText, toText, toExport, convertColumn, inferType, guessType, statOf, isEmpty } from '../../chizu/views/fields.mjs';
import { applyView, groupsOf, sortItems, describeRule, countRules, ruleReady, pruneRules } from '../../chizu/views/filter.mjs';
import { layoutRows } from '../../chizu/views/virtual.mjs';
import { cpu } from './cpu.mjs';

const OPT = [{ id: 'a', name: '想做', color: 'gray' }, { id: 'b', name: '在做', color: 'cheese' }, { id: 'c', name: '做完', color: 'matcha', done: true }];
const FIELDS = [{ id: 'title', name: '名稱', type: 'text', main: true }, { id: 's', name: '狀態', type: 'status', options: OPT }, { id: 'n', name: '數量', type: 'number' }, { id: 'd', name: '期限', type: 'date' }, { id: 'm', name: '類型', type: 'multi', options: OPT }, { id: 'g', name: '標籤', type: 'tags' }];
const src = (items, fields = FIELDS) => ({ id: 'x', items, fields, field: (id) => fields.find((f) => f.id === id), get: (o, id) => o[id] ?? null, text(o, id) { return toText(this.field(id), this.get(o, id), this); }, familyOf: () => 'text', nameOf: (id) => id });
const names = (l) => l.map((o) => o.title).join(''), filter = (rules, op = 'and') => ({ op, rules }), T = '2026-12-23';
const ROWS = [{ title: '甲', s: 'a', n: 3, d: '2026-12-23', g: ['家'] }, { title: '乙', s: 'b', n: 10, d: '2026-12-29', m: ['a', 'b'] }, { title: '丙', s: 'c', n: 1, d: '2026-12-30', g: ['公司', '急'] }, { title: '丁', n: null, d: '2026-12-01' }, { title: '戊', s: 'a', n: -2 }];

test('每一種型別：打進去的字讀得懂，再變回字也一樣', () => {
  const ok = (type, text, value, more = {}) => { const f = newField(type, { name: 'x', options: ['select', 'status', 'multi'].includes(type) ? OPT : undefined, ...more }), r = fromText(f, text, src([])); assert.ok(!r.bad, `${type}：${text}`); assert.deepEqual(r.value, value, `${type}：${text}`); if (!isEmpty(value)) assert.deepEqual(fromText(f, toExport(f, r.value, src([])), src([])).value, value, `${type} 匯出再讀回來`); };
  ok('number', '1,200.5', 1200.5); ok('number', '－３', -3); ok('currency', 'NT$1,200', 1200); ok('percent', '35%', 35); ok('progress', '60', 60); ok('check', '是', true); ok('check', 'false', false); ok('select', '在做', 'b'); ok('multi', '想做、做完', ['a', 'c']); ok('tags', '家、公司', ['家', '公司']); ok('date', '2026/12/24', '2026-12-24'); ok('duration', '1 小時 30 分', 90); ok('rating', '4', 4); ok('email', 'a@b.co', 'a@b.co'); ok('text', ' 有空白 ', '有空白');
  for (const [type, text] of [['number', '很多'], ['date', '改天'], ['duration', '很久']]) assert.ok(fromText(newField(type, { name: 'x' }), text, src([])).bad, `${type}：${text} 要說看不懂`);
  for (const t of Object.keys(TYPES)) assert.ok(TYPES[t].name && TYPES[t].icon, t); assert.ok(Object.keys(TYPES).length >= 25);
});
test('換型別：看不懂的留空並數出來，選項照出現的字建立', () => {
  const a = convertColumn({ type: 'text' }, newField('number', { name: 'x' }), ['1', '2,000', '亂寫', ''], src([])); assert.deepEqual(a.values, [1, 2000, null, null]); assert.equal(a.lost, 1);
  const b = convertColumn({ type: 'text' }, newField('select', { name: 'x', options: [] }), ['貓', '狗', '貓', ''], src([])); assert.deepEqual(b.field.options.map((o) => o.name), ['貓', '狗']); assert.equal(b.values[0], b.values[2]); assert.equal(b.lost, 0);
  const c = convertColumn({ id: 's', type: 'status', options: OPT }, newField('text', { name: 'x' }), ['a', 'c'], src([])); assert.deepEqual(c.values, ['想做', '做完']); const d = convertColumn({ type: 'multi', options: OPT }, newField('select', { name: 'x', options: OPT }), [['a', 'b'], ['c']], src([])); assert.deepEqual(d.values, ['a', 'c']); assert.equal(d.lost, 0); assert.equal(d.cut, 1, '多選變單選會少掉的要算進去');
});
test('匯入時猜型別', () => {
  const t = (name, ...v) => inferType(v, name).type; assert.equal(t('價格', '1,200', '580'), 'currency'); assert.equal(t('數量', '3', '12', ''), 'number'); assert.equal(t('日期', '2026/12/24', '2027-01-03'), 'date'); assert.equal(t('買了', '是', '否', '是'), 'check'); assert.equal(t('網址', 'https://a.co', 'https://b.co/x'), 'url'); assert.equal(t('狀態', '想看', '看完', '想看', '看完'), 'status'); assert.equal(guessType('角色生日').type, 'date'); assert.equal(guessType('世界觀').type, 'relation');
});
test('篩選：且、或、巢狀、接下來 7 天、沒填完的不算', () => {
  const s = src(ROWS), run = (f) => names(applyView(s, { type: 'table', filter: f, sort: [] }, { today: T }).items);
  assert.equal(run(filter([{ field: 's', op: 'in', value: ['a', 'b'] }])), '甲乙戊'); assert.equal(run(filter([{ field: 's', op: 'nin', value: ['c'] }, { field: 'n', op: 'gt', value: 2 }])), '甲乙'); assert.equal(run(filter([{ field: 'd', op: 'next', value: 7 }])), '甲乙'); assert.equal(run(filter([{ field: 'd', op: 'past' }])), '丁'); assert.equal(run(filter([{ field: 'd', op: 'empty' }])), '戊');
  assert.equal(run(filter([{ field: 'title', op: 'has', value: '丙' }, { op: 'and', rules: [{ field: 's', op: 'in', value: ['a'] }, { field: 'n', op: 'lt', value: 0 }] }], 'or')), '丙戊'); assert.equal(run(filter([{ field: 's', op: 'in', value: [] }])), '甲乙丙丁戊'); assert.equal(run(filter([{ field: 'g', op: 'has', value: '急' }])), '丙');
  const half = filter([{ field: 's', op: 'in' }, { field: 'n', op: 'gt', value: 1 }]); assert.equal(ruleReady(half.rules[0], s), false); assert.equal(countRules(half), 2); assert.equal(countRules(half, s), 1); assert.equal(pruneRules(half, s).rules.length, 1); assert.equal(describeRule({ field: 'd', op: 'next', value: 7 }, s), '期限 在接下來 7 天'); assert.deepEqual(names(applyView(s, { type: 'table', filter: filter([]), sort: [] }, { today: T, query: '在做' }).items), '乙', '搜尋也找得到選項的名稱');
});
test('排序：選項照順序、空的放最後、同分看下一個條件', () => {
  const s = src(ROWS); assert.equal(names(sortItems(s, ROWS, [{ field: 's', dir: 'asc' }, { field: 'n', dir: 'asc' }])), '戊甲乙丙丁'); assert.equal(names(sortItems(s, ROWS, [{ field: 'n', dir: 'desc' }])), '乙甲丙戊丁'); assert.equal(names(sortItems(s, ROWS, [])), '甲乙丙丁戊');
});
test('分組：選項照順序、沒填的在最後；日期分成過了、今天、之後', () => {
  const s = src(ROWS), g = groupsOf(s, ROWS, 's', { today: T }); assert.deepEqual(g.map((x) => [x.name, x.items.length]).filter((x) => x[1]), [['想做', 2], ['在做', 1], ['做完', 1], [g.at(-1).name, 1]]); assert.ok(g.at(-1).none); const d = groupsOf(s, ROWS, 'd', { today: T, by: 'near' }); assert.equal(d[0].items[0].title, '丁'); assert.equal(d[1].items[0].title, '甲'); assert.equal(d.reduce((n, x) => n + x.items.length, 0), 5);
});
test('底部統計與長清單的版面', () => {
  const f = FIELDS[2], v = ROWS.map((o) => o.n ?? null); assert.equal(statOf(f, 'sum', v, src([])).value, 12); assert.equal(statOf(f, 'avg', v, src([])).value, 3); assert.equal(statOf(f, 'filled', v, src([])).value, 4);
  const l = layoutRows({ items: ROWS, h: 40, ah: 40, groups: groupsOf(src(ROWS), ROWS, 's', { today: T }), folded: ['a'], gh: 40 }); assert.equal(l.flat.length, 3, '收起來的那組不算'); assert.ok(l.total > 0);
});
test('一萬筆：篩選、排序、分組、搜尋都在 50 毫秒上下', () => {
  const big = Array.from({ length: 10000 }, (_, i) => ({ id: 'r' + i, title: '第 ' + i + ' 筆資料', s: ['a', 'b', 'c'][i % 3], n: (i * 7919) % 1000, d: `2026-12-${String((i % 28) + 1).padStart(2, '0')}` })), s = src(big), view = { type: 'table', group: 's', sort: [{ field: 'n', dir: 'desc' }], filter: filter([{ field: 's', op: 'nin', value: ['c'] }, { field: 'n', op: 'gte', value: 200 }]) }; applyView(s, view, { today: T }); applyView(s, view, { today: T, query: '99' });
  const speed = (fn) => { let best = Infinity; for (let i = 0; i < 8; i++) { const t = cpu(); fn(); best = Math.min(best, cpu() - t); } return best; }, ms = speed(() => applyView(s, view, { today: T })), ms2 = speed(() => applyView(s, view, { today: T, query: '99' })); assert.ok(ms < 60, `篩選排序 ${ms.toFixed(0)}ms`); assert.ok(ms2 < 60, `搜尋 ${ms2.toFixed(0)}ms`); console.log(`# 篩選排序分組 ${ms.toFixed(1)}ms，加搜尋 ${ms2.toFixed(1)}ms`);
});

// 更多視圖的算法：日期搬動、排列、樹、相依、四象限、標籤、儀表板、地圖。不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { spanOf, moveWrites, spanWrites, placeWrites, valuesOn, weekLanes, shiftSpan, stretchSpan } from '../../chizu/views/more-dates.mjs';
import { fitAxis, makeAxis, ticks, pack } from '../../chizu/views/more-scale.mjs';
import { parentField, buildTree, rowsOf, dropSpot, treeDiff, under } from '../../chizu/views/more-tree.mjs';
import { waitField, waitLinks, wouldLoop, criticalPath, pushAfter } from '../../chizu/views/more-plan.mjs';
import { axisOf, taskAxes, taskPatch, quadOf, guessAxes } from '../../chizu/views/more-quad.mjs';
import { countTags, swapTag, sizeOf } from '../../chizu/views/more-tags.mjs';
import { statCard, chartCard, defaultCards, listCard } from '../../chizu/views/more-dash.mjs';
import { fitCam, project, unproject, zoomAt, cluster, guessCity } from '../../chizu/views/more-geo.mjs';
import { atISO } from '../../chizu/core/time.mjs';
import { placeAll } from '../../chizu/views/more-board.mjs';

/** 假的來源：欄位值直接放在物件上 */
function fake(fields, items, more) {
  const s = { id: 'db', kind: 'record', fields: [{ id: 'title', name: '名稱', type: 'text', main: true }, ...fields], items, get: (o, f) => o[f] ?? null, field: (id) => s.fields.find((f) => f.id === id) || null, done: (o) => o.s === 'z', item: (id) => items.find((o) => o.id === id) || null, nameOf: (id) => id, ...more };
  s.stateField = s.fields.find((f) => f.type === 'status') || null; return s;
}
const STATE = { id: 's', name: '狀態', type: 'status', options: [{ id: 'a', name: '還沒', color: 'gray' }, { id: 'z', name: '完成', color: 'matcha', done: true }] };
const from = { id: 'a', name: '開始', type: 'date' }, due = { id: 'b', name: '期限', type: 'date', due: true }, view = { date: 'a', end: 'b', opts: {} };

test('搬日期保留時刻，只有一邊的當成那一天', () => {
  const s = fake([from, due], []), o = { id: '1', a: atISO('2026-12-30', '09:30'), b: '2027-01-02' };
  assert.deepEqual((({ start, end, time }) => [start, end, time])(spanOf(s, view, o)), ['2026-12-30', '2027-01-02', '09:30']);
  const w = moveWrites(s, view, o, 3); assert.equal(w[1].value, '2027-01-05'); assert.equal(w[0].value, atISO('2027-01-02', '09:30'));
  const one = { id: '2', b: '2026-02-28' }; assert.equal(spanOf(s, view, one).start, '2026-02-28'); assert.deepEqual(moveWrites(s, view, one, 1), [{ id: '2', field: 'b', value: '2026-03-01' }]);
  assert.deepEqual(spanWrites(s, view, one, { start: '2026-02-20', end: '2026-02-28' }).map((x) => x.value), ['2026-02-20', '2026-02-28'], '拉左邊會補上開始日');
  assert.deepEqual(placeWrites(s, view, { id: '3' }, '2026-05-01'), [{ id: '3', field: 'b', value: '2026-05-01' }], '沒日期的放上去，填的是期限'); assert.deepEqual(valuesOn(s, view, '2026-05-01'), { b: '2026-05-01' });
  assert.equal(spanOf(s, view, { id: '4' }), null); assert.equal(spanOf(s, view, { a: atISO('2026-05-01', '22:00'), b: atISO('2026-05-03', '00:00') }).end, '2026-05-02', '到半夜結束不算佔隔天');
});
test('日期區間欄位與唯讀欄位', () => {
  const s = fake([{ id: 'r', name: '期間', type: 'daterange' }], []), v = { date: 'r', opts: {} }; assert.deepEqual(moveWrites(s, v, { id: '1', r: { start: '2026-01-31', end: '2026-02-01' } }, 1)[0].value, { start: '2026-02-01', end: '2026-02-02' });
  const ro = fake([{ id: 'c', name: '建立', type: 'created' }], []); assert.deepEqual(valuesOn(ro, { date: 'c' }, '2026-01-01'), {});
  assert.deepEqual(stretchSpan({ start: '2026-01-05', end: '2026-01-06' }, 'end', '2026-01-01'), { start: '2026-01-05', end: '2026-01-05' }, '最短一天'); assert.equal(shiftSpan({ start: '2026-01-05', end: '2026-01-06' }, -5).start, '2025-12-31');
});
test('月曆一週的排法不重疊，跨週的頭尾分得出來', () => {
  const days = Array.from({ length: 7 }, (_, i) => `2026-12-${21 + i}`), b = (id, start, end) => ({ item: { id }, span: { start, end } }), { list, count } = weekLanes([b('一天', '2026-12-22', '2026-12-22'), b('長', '2026-12-18', '2026-12-23'), b('後', '2026-12-24', '2026-12-30')], days);
  assert.equal(count, 2); const by = Object.fromEntries(list.map((x) => [x.item.id, x])); assert.deepEqual([by.長.from, by.長.to, by.長.head, by.長.tail], [0, 2, false, true]); assert.equal(by.後.lane, by.長.lane, '接得上就在同一排'); assert.equal(by.後.tail, false); assert.notEqual(by.一天.lane, by.長.lane);
});
test('時間尺蓋住全部資料和今天；刻度連續；排列不重疊', () => {
  const a = fitAxis({ min: '2026-11-01', max: '2027-02-01', today: '2026-12-23', px: 16, view: 800 }); assert.ok(a.from < '2026-10-01' && a.to > '2027-03-01'); assert.equal(a.dayAt(a.x('2027-01-15')), '2027-01-15');
  const t = ticks(makeAxis('2026-12-01', '2027-02-28', 16), 0, 1000, 'week'); assert.equal(t.top[1].label, '2027 年 1 月'); for (let i = 1; i < t.low.length; i++) assert.equal(t.low[i].x, t.low[i - 1].x + t.low[i - 1].w);
  const p = pack([{ x0: 0, x1: 50 }, { x0: 20, x1: 40 }, { x0: 70, x1: 90 }]); assert.equal(p.count, 2); assert.equal(p.list.find((x) => x.x0 === 70).lane, 0);
});
const UP = { id: 'u', name: '上一層', type: 'relation', relation: { collectionId: 'db', many: false } };
test('樹：找母項欄位、互指不會無限迴圈、篩掉母項就升上來、落點', () => {
  const s = fake([UP], [{ id: 'A' }, { id: 'B', u: ['A'] }, { id: 'C', u: ['B'] }, { id: 'D', u: ['沒了'] }, { id: 'X', u: ['Y'] }, { id: 'Y', u: ['X'] }]); assert.equal(parentField(s).id, 'u');
  const { roots, by } = buildTree(s, s.items, UP); assert.deepEqual(rowsOf(roots).map((n) => n.id + n.depth).sort(), ['A0', 'B1', 'C2', 'D0', 'X1', 'Y0'].sort()); assert.deepEqual(under(by.get('A')), ['B', 'C']); assert.equal(rowsOf(roots, new Set(['A'])).some((n) => n.id === 'B'), false);
  const rows = [{ id: 'A', depth: 0 }, { id: 'B', depth: 1 }, { id: 'E', depth: 0 }]; assert.deepEqual(dropSpot(rows, 2, 5), { depth: 2, parent: 'B', after: null, before: null }); assert.equal(dropSpot(rows, 2, 0).after, 'A'); assert.deepEqual(dropSpot(rows, 1, 0), { depth: 1, parent: 'A', after: null, before: 'B' }, '塞在母項和子項中間，一定是子項'); assert.equal(dropSpot(rows, 0, 3).before, 'A');
});
test('心智圖改了什麼：加、改名、搬、刪；還沒打字的不算', () => {
  const t = (id, text, ...children) => ({ id, text, children }), a = t('root', 'R', t('1', '一', t('2', '二')), t('3', '三')); assert.deepEqual(treeDiff(a, a), []);
  const ops = treeDiff(a, t('root', 'R', t('1', '壹'), t('3', '三', t('2', '二'), t('n', '新的')), t('e', ''))); assert.deepEqual(ops.map((o) => o.op + o.id), ['text1', 'move2', 'addn']); assert.equal(ops[2].after, '2');
  assert.deepEqual(treeDiff(a, t('root', 'R', t('3', '三'))).map((o) => o.op + o.id), ['del1', 'del2']); assert.deepEqual(treeDiff(a, t('root', 'R', t('3', '三'), t('1', '一', t('2', '二')))).map((o) => o.op), ['move'], '同一層換位置只算一次');
});
const WAIT = { id: 'w', name: '要先等', type: 'relation', relation: { collectionId: 'db', many: true } };
test('相依：關鍵路徑、撞到的往後推、不能互等', () => {
  const s = fake([WAIT], [{ id: 'A' }, { id: 'B', w: ['A'] }, { id: 'C', w: ['B'] }, { id: 'D', w: ['A'] }]); assert.equal(waitField(s).id, 'w'); const links = waitLinks(s, s.items, WAIT), d = (a, b) => ({ start: `2026-12-${a}`, end: `2026-12-${b}` });
  const spans = new Map([['A', d('01', '03')], ['B', d('04', '10')], ['C', d('11', '15')], ['D', d('04', '05')]]), c = criticalPath(spans, links); assert.deepEqual([...c.ids], ['A', 'B', 'C']); assert.equal(c.lines.has('A>D'), false);
  assert.ok(wouldLoop(links, 'C', 'A')); assert.ok(!wouldLoop(links, 'D', 'C')); const push = pushAfter(new Map(spans).set('A', d('01', '06')), links, 'A'); assert.deepEqual([...push], [['B', 3], ['D', 3], ['C', 3]]); assert.equal(criticalPath(spans, []).ids.size, 0);
});
test('四象限：待辦自動判斷、拖過去照人放的；其他資料選兩欄', () => {
  const ax = taskAxes('2026-12-23'), t = { priority: 'high', due: '2026-12-24' }; assert.equal(quadOf(ax, t), '11'); assert.equal(quadOf(ax, { ...t, ...taskPatch(t, '00') }), '00'); assert.equal(taskPatch(t, '10').priority, undefined); assert.equal(quadOf(ax, { priority: 'normal' }), '00');
  const s = fake([{ id: 'p', name: '重要度', type: 'select', options: [{ id: 'h', name: '高' }, { id: 'l', name: '低' }] }, { id: 'd', name: '截止', type: 'date' }], [{ id: '1', p: 'h', d: '2026-12-25' }]); assert.deepEqual(guessAxes(s), { y: 'p', x: 'd' });
  const y = axisOf(s, { field: 'p' }, '2026-12-23'), x = axisOf(s, { field: 'd' }, '2026-12-23'); assert.ok(y.yes(s.items[0]) && x.yes(s.items[0])); assert.equal(y.value(false), 'l'); assert.equal(x.value(true), undefined); assert.ok(x.why);
});
test('標籤：次數、選了之後剩幾個、合併不重複', () => {
  const f = { id: 't', name: '標籤', type: 'tags' }, s = fake([f], [{ id: '1', t: ['甲', '乙'] }, { id: '2', t: ['甲'] }, { id: '3', t: ['丙'] }]), c = countTags(s, s.items, f, ['乙']); assert.deepEqual(c.map((x) => [x.name, x.all, x.count]), [['甲', 2, 1], ['乙', 1, 1], ['丙', 1, 0]]);
  assert.deepEqual(swapTag(s, s.items, f, '乙', '甲'), [{ id: '1', field: 't', value: ['甲'] }]); assert.deepEqual(swapTag(s, s.items, f, '丙', null)[0].value, []); assert.equal(sizeOf(1, 1), 3); assert.equal(sizeOf(100, 100, 1), 5);
});
test('儀表板：完成比例、過期、沒資料的週補 0', () => {
  const n = { id: 'n', name: '金額', type: 'currency' }, s = fake([STATE, due, n], [{ id: '1', s: 'z', b: '2026-12-01', n: 100 }, { id: '2', s: 'a', b: '2026-12-02', n: 50 }, { id: '3', s: 'a', b: '2027-01-20' }]), t = '2026-12-23';
  assert.equal(statCard(s, s.items, { agg: 'done' }, t).hint, '1／3'); assert.deepEqual(statCard(s, s.items, { agg: 'late' }, t).list.map((o) => o.id), ['2']); assert.equal(statCard(s, s.items, { agg: 'sum', field: 'n' }, t).value, 150); assert.equal(statCard(s, [], { agg: 'done' }, t).value, null);
  const c = chartCard(s, s.items, { x: 'b', by: 'week' }, { today: t }); assert.equal(c.groups.length, 8); assert.deepEqual([c.groups[0].value, c.groups[1].value], [2, 0]); const g = chartCard(s, s.items, { x: 's', split: 's' }, { today: t }); assert.equal(g.series, undefined); assert.deepEqual(g.groups.map((x) => x.value), [2, 1]);
  assert.ok(defaultCards(s).length >= 5); assert.deepEqual(listCard(s, s.items, { pick: 'late' }, t).map((o) => o.id), ['2']);
});
test('地圖：投影來回一致、縮放不跑掉、認得出城市、太近的併在一起', () => {
  const cam = fitCam([{ lng: 121.5, lat: 25 }, { lng: 139.7, lat: 35.7 }], 800, 600), [x, y] = project(cam, 800, 600, 121.5, 25), b = unproject(cam, 800, 600, x, y); assert.ok(Math.abs(b.lng - 121.5) < 1e-6 && Math.abs(b.lat - 25) < 1e-6 && x > 40 && x < 400);
  const z = zoomAt(cam, 800, 600, x, y, 3), [x2, y2] = project(z, 800, 600, 121.5, 25); assert.ok(Math.abs(x - x2) < 1 && Math.abs(y - y2) < 1); const far = fitCam([{ lng: 179, lat: 0 }, { lng: -179, lat: 0 }], 800, 600); assert.ok(far.s > 500, '跨換日線不會繞地球一圈');
  const list = [{ zh: '台北', hans: '台北', en: 'Taipei', size: 9 }, { zh: '新北', hans: '新北', en: 'New Taipei', size: 8 }]; assert.equal(guessCity('臺北市信義區', list).zh, '台北'); assert.equal(guessCity('新北市三重', list).zh, '新北'); assert.equal(guessCity('阿嬤家', list), null); assert.equal(cluster([{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 200, y: 0 }]).length, 2);
});
test('畫布：沒擺過的全部排好；後來加的接在下面，不動舊的', () => {
  const items = [{ id: '1' }, { id: '2' }], size = () => 60, a = placeAll(items, [], {}, size); assert.equal(Object.keys(a).length, 2); const b = placeAll([...items, { id: '3' }], [], a, size); assert.deepEqual(b['1'], a['1']); assert.ok(b['3'].y > Math.max(a['1'].y, a['2'].y));
});

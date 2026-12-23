// 視圖的資料來源：公式、彙總、關聯雙向、共用物件的欄位對照、復原、順序。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
process.env.TZ = 'Asia/Taipei';
after(() => setTimeout(() => process.exit(process.exitCode || 0), 50).unref?.());
globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
const { store } = await import('../../chizu/core/store.mjs');
await import('../../chizu/core/kinds.mjs');
const { collectionSource, kindSource, newRecord, defaultView, listSource } = await import('../../chizu/views/source.mjs');
const { applyView } = await import('../../chizu/views/filter.mjs');
const F = (id, name, type, more) => ({ id, name, type, ...more });
const shop = store.create('collection', { title: '店家', fields: [F('title', '名稱', 'text'), F('area', '哪一區', 'select', { options: [{ id: 'n', name: '北區', color: 'sea' }] }), F('items', '買過的', 'relation', {})] });
const buy = store.create('collection', { title: '採買', fields: [F('title', '名稱', 'text'), F('price', '單價', 'currency'), F('n', '數量', 'number'), F('sum', '小計', 'formula', { formula: '{單價} * {數量}' }), F('due', '哪天買', 'date'), F('ago', '下週', 'formula', { formula: 'dateadd({哪天買}, 7, "days")' }), F('from', '店', 'relation', { relation: { collectionId: shop.id, many: false, back: 'items' } }), F('state', '狀態', 'status', { options: [{ id: 'a', name: '想買', color: 'cocoa' }, { id: 'b', name: '買了', color: 'matcha', done: true }] }), F('no', '編號', 'autonumber'), F('self', '繞圈', 'formula', { formula: '{繞圈} + 1' })] });
store.update(shop.id, { fields: [...shop.fields.slice(0, 2), F('items', '買過的', 'relation', { relation: { collectionId: buy.id, many: true, back: 'from' } }), F('spent', '花了', 'rollup', { rollup: { relation: 'items', field: 'sum', fn: 'sum' } }), F('list', '有什麼', 'rollup', { rollup: { relation: 'items', field: 'title', fn: 'show' } }), F('done', '買齊了', 'rollup', { rollup: { relation: 'items', field: 'state', fn: 'checkedPct' } })] });
const S = () => collectionSource(buy.id), P = () => collectionSource(shop.id);
let a, b, m;

test('新增：編號往下編、狀態預設第一個、公式馬上算好', () => {
  a = S().create({ title: '奶油乳酪', price: 180, n: 2, due: '2026-12-24' }); b = S().create({ title: '蛋', price: 60, n: 1, state: 'b' }); assert.deepEqual(S().items.map((o) => S().get(o, 'no')), [1, 2]); assert.equal(S().get(a, 'sum'), 360); assert.equal(S().get(a, 'state'), 'a'); assert.equal(S().get(a, 'ago'), '2026-12-31'); assert.equal(S().field('ago').result, 'date'); assert.equal(S().field('sum').result, 'number'); assert.match(S().get(a, 'self').error, /繞/);
  assert.equal(S(), S(), '資料沒變就是同一個來源');
});
test('關聯：對方那邊自己補上，拿掉也一起拿掉；圖譜看得到', () => {
  m = P().create({ title: '烘焙材料行', area: 'n' }); S().set([a.id, b.id], 'from', m.id); assert.deepEqual(P().get(store.peek(m.id), 'items').sort(), [a.id, b.id].sort()); assert.equal(P().get(store.peek(m.id), 'spent'), 420); assert.equal(P().get(store.peek(m.id), 'done'), 50); assert.deepEqual(store.linked(m.id).map((o) => o.title).sort(), ['奶油乳酪', '蛋'].sort());
  P().set(m.id, 'items', [b.id]); assert.equal(S().get(store.peek(a.id), 'from'), null); assert.equal(P().get(store.peek(m.id), 'list'), '蛋'); assert.equal(applyView(S(), {}, { query: '烘焙' }).items.length, 1, '用關聯到的名稱也搜得到');
  store.undo(); assert.equal(S().get(store.peek(a.id), 'from'), m.id, '一步就復原兩邊');
});
test('彙總跟著另一個資料庫更新', () => { S().set(b.id, 'n', 10); assert.equal(P().get(store.peek(m.id), 'spent'), 960); store.undo(); assert.equal(P().get(store.peek(m.id), 'spent'), 420); });
test('一次改好幾筆是同一步；每一筆可以給不一樣的值', () => {
  const n = store.history().length; S().set([a.id, b.id], 'price', (o) => o.props.price + 5); assert.deepEqual([a, b].map((o) => S().get(store.peek(o.id), 'price')), [185, 65]); assert.equal(store.history().length, n + 1); store.undo(); assert.deepEqual([a, b].map((o) => S().get(store.peek(o.id), 'price')), [180, 60]);
  S().set(a.id, 'sum', 5); assert.equal(S().get(store.peek(a.id), 'sum'), 360, '算出來的欄位不能改'); S().set(a.id, 'price', null); assert.equal('price' in store.peek(a.id).props, false); store.undo();
});
test('調整順序、刪除、別的資料庫改了不影響這個', () => {
  const c = S().create({ title: '砂糖' }); S().move(c.id, { before: a.id }); assert.deepEqual(S().items.map((o) => o.title), ['砂糖', '奶油乳酪', '蛋']); S().move(c.id, { after: a.id }); assert.deepEqual(S().items.map((o) => o.title), ['奶油乳酪', '砂糖', '蛋']); S().remove(c.id); assert.equal(S().items.length, 2);
  const other = store.create('collection', { title: '別的', fields: [F('title', '名稱', 'text')] }), before = S().items; newRecord(other, { title: '1' }); assert.equal(S().items, before); const o = S().addOption('state', '不買了'); assert.equal(S().field('state').options.length, 3); assert.equal(S().addOption('state', '不買了').id, o.id);
});
test('待辦當成資料表：期限加時刻、完成會記時間、重要緊急', () => {
  const T = () => kindSource('task'), t = T().create({ title: '寄包裹', due: '2026-12-25T15:00', priority: 'high' }); assert.equal(t.due, '2026-12-25'); assert.equal(t.dueTime, '15:00'); assert.equal(T().get(t, 'due'), '2026-12-25T15:00'); T().set(t.id, 'status', 'done'); assert.equal(store.peek(t.id).status, 'done'); assert.ok(store.peek(t.id).doneAt); T().set(t.id, 'status', 'doing'); assert.equal(store.peek(t.id).status, 'doing'); T().set(t.id, 'due', '2026-12-26'); assert.equal(store.peek(t.id).dueTime, null); T().update(t.id, { important: true, urgent: false }); assert.deepEqual(store.peek(t.id).matrix, { urgent: false, important: true });
  const p = store.create('project', { title: '搬家' }); T().set(t.id, 'projectId', p.id); assert.equal(T().label(T().get(store.peek(t.id), 'projectId')), '搬家'); assert.equal(kindSource('project').get(store.peek(p.id), 'progress'), 0); T().set(t.id, 'status', 'done'); assert.equal(kindSource('project').get(store.peek(p.id), 'progress'), 100);
});
test('日程：整天與有時刻互換、只給開始就留著原本的長度', () => {
  const E = () => kindSource('event'), e = E().create({ title: '看牙', when: { start: '2026-12-24T10:00', end: '2026-12-24T11:30' } }); assert.match(e.startAt, /^2026-12-24T10:00:00/); E().set(e.id, 'when', { start: '2026-12-25T14:00' }); assert.match(store.peek(e.id).endAt, /^2026-12-25T15:30/); E().set(e.id, 'when', { start: '2026-12-25', end: '2026-12-26' }); assert.equal(store.peek(e.id).allDay, true); assert.deepEqual(E().get(store.peek(e.id), 'when'), { start: '2026-12-25', end: '2026-12-26' });
});
test('好幾種混在一起、清單來源、第一個視圖', () => {
  const s = kindSource(['task', 'event']); assert.ok(s.items.length >= 2); assert.equal(s.create, undefined); assert.ok(applyView(s, { group: 'kind' }).groups.some((g) => g.name === '日程')); const l = listSource({ items: [{ id: 1, title: 'a', n: 3 }], fields: [F('title', '名稱', 'text'), F('n', '數', 'number')] }); assert.equal(l.get(l.items[0], 'n'), 3); assert.equal(l.set, undefined);
  assert.equal(defaultView(S(), 'board').group, 'state'); assert.equal(defaultView(S(), 'calendar').date, 'due'); assert.ok(!defaultView(S()).show.includes('title')); assert.equal(collectionSource('沒有'), null);
});

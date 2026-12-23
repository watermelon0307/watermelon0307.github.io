// 欄位的規定：不能重複、一定要填、範圍。不管從哪裡寫進來（表格、表單、匯入、助手、步驟、自動化），標準都一樣。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { store } from '../../chizu/core/store.mjs';
import { collectionSource } from '../../chizu/views/source.mjs';
import { applyImport, importProblems } from '../../chizu/views/io.mjs';
import { problemsOf, dupesOf, outside, rangeText } from '../../chizu/views/rules.mjs';
import { installApp, saveSpec, specOf } from '../../chizu/genesis/install.mjs';
import { Runtime } from '../../chizu/genesis/index.mjs';

import { addRecord, updateRecord, previewUpdate, previewAdd } from '../../chizu/modules/genesis/apps/act.mjs';
import { nodeType } from '../../chizu/flow/registry.mjs';
import '../../chizu/flow/nodes/action.mjs';

after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));                      // 載入資料層之後 Node 不會自己結束
const FIELDS = [{ id: 'isbn', name: 'ISBN', type: 'text', unique: true }, { id: 'pages', name: '頁數', type: 'number', min: 1, max: 5000 }, { id: 'kind', name: '分類', type: 'text', required: true }, { id: 'got', name: '買了', type: 'check', required: true }];
const table = (more = {}) => { const c = store.create('collection', { title: '書', fields: structuredClone(FIELDS), ...more }); return () => collectionSource(c.id); };
const spec = () => ({ name: '書櫃', tables: [{ id: 'books', name: '書', titleName: '書名', fields: structuredClone(FIELDS) }], pages: [{ id: 'home', title: '首頁', children: [{ id: 'f', type: 'form', props: { table: 'books' } }] }] });

test('表格：改和新增都擋重複，並說是跟哪一筆', () => {
  const src = table(); const a = src().create({ title: '小王子', isbn: 'A1', kind: '童話' }), b = src().create({ title: '木屋', kind: '散文' });
  assert.throws(() => src().set(b.id, 'isbn', ' a1 '), /「ISBN」不能重複，「小王子」已經是/);
  assert.throws(() => src().create({ title: '第三本', isbn: 'A1' }), /小王子/);
  assert.throws(() => src().createMany([{ title: '甲', isbn: 'Z9' }, { title: '乙', isbn: 'z9' }]), /「甲」已經是/); assert.equal(src().items.length, 2, '一批裡有一筆不行就整批不放');
  src().set(a.id, 'isbn', 'A2'); src().set(b.id, 'isbn', 'A1'); assert.equal(store.peek(b.id).props.isbn, 'A1', '讓出來的值別人可以用');
});
test('範圍與必填：超出不收，填過的不能清掉，空白新列可以先放著', () => {
  const src = table(), o = src().create({ title: '一本', kind: '小說', pages: 10 });
  assert.throws(() => src().set(o.id, 'pages', 0), /「頁數」要在 1 到 5000 之間/); assert.throws(() => src().set(o.id, 'pages', 9999), /頁數/); assert.throws(() => src().set(o.id, 'kind', ''), /「分類」一定要填/);
  const blank = src().create({}); assert.ok(blank.id); assert.throws(() => src().create({ title: '整筆送出' }, { strict: true }), /「分類」一定要填/);
  assert.equal(problemsOf(src(), { title: 'x', kind: 'y' }, { whole: true }).length, 0, '沒勾的勾選框不算沒填'); assert.equal(rangeText({ type: 'number', min: 3 }), '3以上');
});
test('名稱也可以設成不能重複', () => {
  const src = table(); src().create({ title: '阿明', kind: 'x' }); src().titleRule({ unique: true });
  assert.throws(() => src().create({ title: '阿明', kind: 'x' }), /已經有一筆「阿明」/); const o = src().create({ title: '小美', kind: 'x' }); assert.throws(() => src().set(o.id, 'title', '阿明'), /不能重複/); src().set(o.id, 'title', '小美');
});
test('打開規定之前，找得到現在就重複和超出範圍的', () => {
  const c = store.create('collection', { title: '客人', fields: [{ id: 'tel', name: '電話', type: 'phone' }, { id: 'n', name: '人數', type: 'number' }] }), src = () => collectionSource(c.id);
  src().createMany([{ title: 'A', tel: '0911', n: 2 }, { title: 'B', tel: '0911', n: 30 }, { title: 'C', tel: '0922' }]);
  const d = dupesOf(src(), src().field('tel')); assert.equal(d.length, 1); assert.deepEqual(d[0].items.map((o) => o.title), ['A', 'B']); assert.equal(outside(src(), { ...src().field('n'), max: 10 }).length, 1);
});
test('匯入：先列出放不進去的，跳過之後其他照放', () => {
  const src = table(); src().create({ title: '小王子', isbn: 'A1', kind: '童話' });
  const body = [['新書', 'B1', '小說', '120'], ['撞到的', 'a1', '小說', '100'], ['兩列一樣', 'B1', '小說', '90'], ['沒分類', 'B4', '', '90'], ['太厚', 'B5', '小說', '99999']], plan = [{ i: 0, to: 'title' }, { i: 1, to: 'isbn' }, { i: 2, to: 'kind' }, { i: 3, to: 'pages' }];
  const bad = importProblems(src(), body, plan); assert.deepEqual(bad.map((b) => b.row), [1, 2, 3, 4]); assert.match(bad[0].text, /小王子/); assert.match(bad[1].text, /第 1 列/); assert.match(bad[2].text, /分類/); assert.match(bad[3].text, /頁數/);
  assert.throws(() => applyImport(src(), body, plan)); assert.equal(src().items.length, 1, '不跳過就整批不進去'); assert.equal(applyImport(src(), body, plan, { skip: bad.map((b) => b.row) }).added, 1); assert.equal(src().items.length, 2);
});
test('應用裡：表單、步驟、試用中的資料都擋，表單把話寫在那一欄', async () => {
  const app = installApp(spec()), rt = new Runtime({ app: store.peek(app.id), spec: specOf(app.id) }), t = () => rt.table('books'), ctx = () => ({ rt, screen: 'home', params: {}, form: rt.form('t'), locals: {}, run: { n: 0, depth: 0, on: true } }); t().create({ title: '小王子', isbn: 'A1', kind: '童話' });
  await assert.rejects(() => rt.exec([{ do: 'create', table: 'books', values: { title: '另一本', isbn: 'A1', kind: 'x' } }], ctx()), /小王子/); await assert.rejects(() => rt.exec([{ do: 'create', table: 'books', values: { title: '沒分類' } }], ctx()), /分類/); assert.equal(t().items.length, 1);
  const demo = new Runtime({ spec: specOf(app.id) }), d = () => demo.table('books'); d().create({ title: '甲', isbn: 'Q', kind: 'x' }); assert.throws(() => d().create({ title: '乙', isbn: 'q', kind: 'x' }), /「甲」已經是/); assert.throws(() => d().createMany([{ title: '丙', isbn: 'R' }, { title: '丁', isbn: 'r' }]), /「丙」已經是/); assert.equal(d().items.length, 1);
});
test('助手：加不進去先說，改之前看得到前後', () => {
  const app = installApp(spec()); addRecord({ app: app.id, table: '書', records: [{ 書名: '小王子', ISBN: 'A1', 分類: '童話' }] }, {});
  assert.match(previewAdd({ app: app.id, table: '書', records: [{ 書名: '又一本', ISBN: 'A1', 分類: 'x' }] }, {}).text, /加不進去.*小王子/s); assert.throws(() => addRecord({ app: app.id, table: '書', records: [{ 書名: '又一本', ISBN: 'A1', 分類: 'x' }] }, {}), /小王子/);
  const id = store.all('record').find((r) => r.title === '小王子' && r.collectionId === app.tables.books).id, p = previewUpdate({ app: app.id, ids: [id], set: { 分類: '小說' } }, {}); assert.deepEqual(p, [{ title: '小王子', field: '分類', before: '童話', after: '小說' }]); assert.throws(() => updateRecord({ app: app.id, ids: [id], set: { 頁數: 0 } }, {}), /頁數/);
});
test('改規格時打開「不能重複」，已經重複就先講清楚', async () => {
  const base = spec(); delete base.tables[0].fields[0].unique; const app = installApp(base), src = () => collectionSource(app.tables.books); src().createMany([{ title: 'A', isbn: '1', kind: 'x' }, { title: 'B', isbn: '1', kind: 'x' }]);
  const next = specOf(app.id); await assert.rejects(() => saveSpec(app.id, { ...next, tables: next.tables.map((t) => ({ ...t, fields: t.fields.map((f) => (f.id === 'isbn' ? { ...f, unique: true } : f)) })) }), /1 組重複.*A.*B/);
});
test('自動化寫進資料庫：不合規定就停在那一步，不會寫一半', async () => {
  const src = table(); src().create({ title: '小王子', isbn: 'A1', kind: '童話' }); const node = nodeType('record.save'), id = src().id;
  const ctx = { params: { collectionId: id, title: '撞到', values: { ISBN: 'A1', 分類: 'x' } }, log() {}, runId: 'r1', nodeId: 'n1', signal: null, once: (k, fn) => fn() };
  await assert.rejects(async () => node.run(ctx), /小王子/); assert.equal(src().items.length, 1);
});

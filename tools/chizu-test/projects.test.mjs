// 專案的邏輯：欄和狀態互相對得上、進度與「要不要看一下」、範本排日期、工具做的事和畫面一樣。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './connect-fake.mjs';
import { store } from '../../chizu/core/store.mjs';
import { defineCoreKinds } from '../../chizu/core/kinds.mjs';
import { today, addDays } from '../../chizu/core/time.mjs';
import { statusOfColumn, columnOf, setColumn, setColumns, columnsOf, tasksOf, statsOf, healthOf, needsLook, burnUp, paceOf, logOf, findProject } from '../../chizu/modules/projects/data.mjs';
import { TEMPLATES, planOf, createProject, applyTemplate, addTasks } from '../../chizu/modules/projects/templates.mjs';

defineCoreKinds();
const T = today(), d = (n) => addDays(T, n), task = (p, title, more = {}) => store.create('task', { title, projectId: p.id, ...more }), project = (title, more = {}) => store.create('project', { title, ...more }), names = (p) => Object.fromEntries(tasksOf(p.id).map((t) => [t.title, columnOf(columnsOf(store.peek(p.id)), t).name]));

test('欄代表的狀態：完成欄、第一欄、名字像在等的、其他都是進行中', () => {
  const cols = [{ id: 'a', name: '想做' }, { id: 'b', name: '檢查中' }, { id: 'c', name: '等老師回覆' }, { id: 'd', name: '好了', done: true }]; assert.deepEqual(cols.map((c) => statusOfColumn(cols, c)), ['todo', 'doing', 'waiting', 'done']);
  assert.equal(columnOf(cols, { status: 'doing', columnId: 'b' }).id, 'b'); assert.equal(columnOf(cols, { status: 'done', columnId: 'b' }).id, 'd', '在待辦頁打勾，看板上就到完成'); assert.equal(columnOf(cols, { status: 'todo' }).id, 'a');
});
test('移到完成欄會打勾，移出來會取消；重複的任務回到第一欄；一步復原', () => {
  const p = project('甲'), t = task(p, '一', { columnId: 'todo' }), r = task(p, '每天', { due: T, repeat: { freq: 'daily', interval: 1 } });
  setColumn(t.id, 'done'); assert.equal(store.peek(t.id).status, 'done'); assert.ok(store.peek(t.id).doneAt); store.undo(); assert.equal(store.peek(t.id).status, 'todo'); assert.equal(store.peek(t.id).columnId, 'todo');
  setColumn(t.id, 'done'); setColumn(t.id, 'doing'); assert.deepEqual([store.peek(t.id).status, store.peek(t.id).doneAt], ['doing', null]); setColumn(r.id, 'done'); assert.deepEqual([store.peek(r.id).status, store.peek(r.id).columnId, store.peek(r.id).due], ['todo', 'todo', d(1)]);
});
test('刪掉一欄時任務搬到旁邊；換哪一欄算完成，任務跟著改；一定留一欄算完成', () => {
  const p = project('乙'), a = task(p, 'a', { columnId: 'doing', status: 'doing' }), b = task(p, 'b', { columnId: 'done', status: 'done', doneAt: T }), cols = columnsOf(p); setColumns(p.id, [cols[0], cols[2]]); assert.deepEqual(names(p), { a: '待處理', b: '已完成' }); assert.equal(store.peek(a.id).status, 'todo');
  store.undo(); assert.equal(names(p).a, '進行中'); setColumns(p.id, [{ ...cols[0] }, { ...cols[1], done: true }, { ...cols[2], done: false }]); assert.equal(store.peek(a.id).status, 'done'); assert.equal(store.peek(b.id).status, 'doing'); setColumns(p.id, cols.map((c) => ({ ...c, done: false }))); assert.equal(columnsOf(store.peek(p.id)).filter((c) => c.done).length, 1);
});
test('需要注意的理由：過期 > 卡住 > 落後 > 順利；取消的不算', () => {
  const p = project('丙', { start: d(-10), due: d(30) }), ok = () => healthOf(store.peek(p.id), statsOf(store.peek(p.id))); assert.equal(ok().text, '還沒有任務'); const a = task(p, 'a', { due: d(3) }), b = task(p, 'b', { due: d(2), blockedBy: [a.id] }); task(p, 'x', { status: 'cancelled' }); assert.equal(statsOf(p).total, 2); assert.equal(ok().text, '要先做完「a」'); store.update(b.id, { blockedBy: [] }); assert.equal(ok().text, '順利'); assert.ok(!needsLook(ok()));
  store.update(b.id, { status: 'waiting', assignee: '小安' }); assert.equal(ok().text, '在等小安'); store.update(a.id, { due: d(-1) }); assert.equal(ok().text, '1 件過期'); assert.equal(ok().rank, 1); store.update(p.id, { due: d(-2) }); assert.equal(ok().text, '期限過了 2 天');
  const q = project('丁', { start: d(-20), due: d(20) }); for (const n of ['1', '2', '3', '4']) task(q, n); assert.equal(healthOf(q, statsOf(q)).text, '進度落後');
});
test('每個範本：代號都對得上、最後一天剛好是期限、等比例縮短後順序還在', () => {
  for (const t of TEMPLATES) { const keys = t.tasks.map((x) => x[0]); assert.equal(new Set(keys).size, keys.length, t.name); for (const [k, , , , o = {}] of t.tasks) for (const a of [...(o.after?.split(' ') || []), ...(o.in ? [o.in] : [])]) assert.ok(keys.includes(a), `${t.name} ${k} → ${a}`); const p = planOf(t.id, { start: T, due: d(20) }); assert.equal(p.end, d(20), t.name); assert.ok(p.rows.every((r) => r.start >= T && r.due >= r.start), t.name); assert.ok(p.milestones >= 2, t.name); assert.ok(t.columns.some((c) => c.done)); }
});
test('建立專案：範本的先後、母項、里程碑和欄都進來，一步就能復原', () => {
  const n = store.all('task').length, { project: p, ids } = createProject({ title: '我的論文', template: 'thesis' }), list = tasksOf(p.id), by = (s) => list.find((t) => t.title.includes(s)); assert.equal(ids.length, list.length); assert.equal(by('緒論').parentId, by('寫論文').id); assert.deepEqual(by('學位口試').blockedBy.length, 2); assert.ok(by('學位口試').milestone); assert.ok(p.columns.some((c) => c.name === '等老師回覆')); assert.ok(p.due > d(170)); store.undo(); assert.equal(store.all('task').length, n); assert.ok(!store.peek(p.id) || store.peek(p.id).deletedAt);
  const q = project('已經有的'); task(q, '原本的'); applyTemplate(q.id, 'moving', {}); assert.equal(columnsOf(store.peek(q.id)).length, 3, '已經在用的專案不換掉欄'); assert.equal(tasksOf(q.id)[0].title, '原本的', '排在原本的後面');
});
test('加任務：母項和先後可以用標題指；速度與進度線不亂猜', () => {
  const p = project('戊', { start: d(-14), due: d(5) }), ids = addTasks(p.id, ['一', { title: '二', after: ['一'], parent: '一' }, '   ']); assert.equal(ids.length, 2); assert.deepEqual([store.peek(ids[1]).blockedBy, store.peek(ids[1]).parentId], [[ids[0]], ids[0]]); assert.equal(paceOf(p, tasksOf(p.id)).date, null); addTasks(p.id, ['三', '四', '五', '六']); for (const t of tasksOf(p.id).slice(2, 4)) store.update(t.id, { status: 'done', doneAt: `${d(-1)}T09:00:00Z` });
  const pace = paceOf(p, tasksOf(p.id)); assert.equal(pace.open, 4); assert.ok(pace.late > 0, '一週一件，來不及'); const line = burnUp(p, tasksOf(p.id)); assert.equal(line.at(-1).做完, 2); assert.equal(line.at(-1).全部, 6); assert.ok(line.every((x, i) => !i || x.做完 >= line[i - 1].做完)); assert.ok(logOf(p).some((x) => x.text === '完成「三」'));
});
test('用名字找專案：完全一樣的優先，太像就說出有哪幾個', () => { project('秋天的展覽'); project('秋天的旅行'); assert.equal(findProject('秋天的展覽').title, '秋天的展覽'); assert.throws(() => findProject('秋天'), /有 2 個很像/); assert.throws(() => findProject('不存在的'), /找不到/); });

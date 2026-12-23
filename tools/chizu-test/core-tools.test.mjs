// 待辦與日程的工具：一句話變成什麼、找到哪一筆、改了什麼。都在 Node 裡跑，不需要瀏覽器。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
const R = '../../chizu/', { store, ready } = await import(R + 'core/store.mjs'), { runTool } = await import(R + 'core/registry.mjs'), T = await import(R + 'core/time.mjs'), { plan } = await import(R + 'ai/rules.mjs');
await import(R + 'core/kinds.mjs'); await import(R + 'modules/tasks/module.mjs'); await import(R + 'modules/calendar/module.mjs'); await ready;
after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));
const { readLine } = await import(R + 'modules/calendar/draft.mjs'), occ = await import(R + 'core/agenda.mjs');
// 2026-12-23（三）早上十點
const now = `2026-12-23T10:00:00${T.nowISO().slice(19)}`, say = async (text) => (await plan(text, { now })).map((p) => ({ tool: p.tool.name, args: p.args, score: p.score, ask: p.ask?.map((q) => q.field) || null }));
const clear = () => { for (const k of ['event', 'task', 'project']) for (const o of [...store.all(k)]) store.destroy(o.id); };

await test('一句話：日程、待辦、想法分得開', () => {
  const kind = (t) => { const r = readLine(t, { now }); return r.idea ? 'idea' : r.items.map((i) => i.kind).join('+') || '沒有'; };
  assert.equal(kind('明天下午三點和小安開會'), 'event'); assert.equal(kind('每週三晚上八點複習日文'), 'event');
  for (const t of ['買牛奶', '週五前交報告', '記得繳電話費', '這週要讀完第三章']) assert.equal(kind(t), 'task', t);
  for (const t of ['如果主城的鐘每天只準兩次，大家會怎麼約見面？', '想做一個會說故事的燈', '為什麼貓喜歡紙箱']) assert.equal(kind(t), 'idea', t);
  const r = readLine('明天下午三點和小安開會 #專題', { now }).items[0]; assert.equal(r.args.date, '2026-12-24'); assert.equal(r.args.start, '15:00'); assert.deepEqual(r.args.tags, ['專題']); assert.match(r.args.title, /開會/);
  assert.equal(readLine('開會', { now, date: '2026-12-30' }).items[0].args.due || readLine('開會', { now, date: '2026-12-30' }).items[0].args.date, '2026-12-30', '從某一天打開時補上日期');
  const from = (t) => { const i = readLine(t, { now, date: '2026-12-30' }).items[0]; return [i.args.date || i.args.due, i.args.start || i.args.dueTime]; };
  assert.deepEqual(from('晚上八點半和小安看電影'), ['2026-12-30', '20:30'], '只說幾點就是點進來的那天'); assert.deepEqual(from('早上九點看牙醫'), ['2026-12-30', '09:00'], '今天已經過了的時間也一樣'); assert.deepEqual(from('明天早上九點看牙醫'), ['2026-12-24', '09:00'], '自己說了哪天就聽他的'); assert.deepEqual(from('今晚八點看電影'), ['2026-12-23', '20:00']); assert.deepEqual(from('1/5 下午兩點開會'), ['2027-01-05', '14:00']); assert.deepEqual(from('12/30 下午兩點開會'), ['2026-12-30', '14:00']);
});

await test('規則會挑對工具，分數夠高才直接做', async () => {
  const a = await say('明天下午三點和小安開會'); assert.equal(a[0].tool, 'create_event'); assert.ok(a[0].score >= 0.7, '分數 ' + a[0].score); assert.equal(a[0].ask, null);
  const b = await say('提醒我晚上九點吃藥'); assert.equal(b[0].tool, 'create_task'); assert.equal(b[0].args.dueTime, '21:00'); assert.deepEqual(b[0].args.reminders, [0]);
  const c = await say('今天有什麼事'); assert.equal(c[0].tool, 'list_events'); const d = await say('這週哪裡有空兩小時'); assert.equal(d[0].tool, 'find_free_time'); assert.equal(d[0].args.durationMin, 120);
  assert.deepEqual(await say('如果主城的鐘每天只準兩次，大家會怎麼約見面？'), []);
  const e = await say('中秋節是哪一天'); assert.equal(e[0].tool, 'look_date'); const f = await say('今天農曆幾號'); assert.equal(f[0].tool, 'look_date');
  const g = await say('今天有哪些待辦'); assert.equal(g[0].tool, 'list_tasks');
  const h = await say('明天早上九點看牙醫，下午兩點去郵局寄信'); assert.ok(h.length >= 2, '一句兩件事要分開：' + JSON.stringify(h)); assert.ok(h.every((x) => /create_/.test(x.tool)));
});

await test('新增待辦：日期、重複、提醒、專案都收得下；日期可以寫白話', async () => {
  clear(); const p = store.create('project', { title: '畢業專題' });
  const r = await runTool('create_task', { title: '寫文獻回顧', due: '明天', dueTime: '下午三點', project: '專題', checklist: ['找三篇', '寫摘要'], reminders: [30], estimate: 90, priority: 'high' }), t = store.peek(r.ids[0]);
  assert.equal(t.due, T.addDays(T.today(), 1)); assert.equal(t.dueTime, '15:00'); assert.equal(t.projectId, p.id); assert.equal(t.columnId, 'todo'); assert.deepEqual(t.checklist.map((c) => c.title), ['找三篇', '寫摘要']); assert.equal(t.reminders[0].offsetMinutes, 30); assert.equal(r.open, '#/tasks/' + t.id);
  const u = store.peek((await runTool('create_task', { title: '澆花', repeat: '每週三', date: '2026-12-30' })).ids[0]); assert.equal(u.repeat.freq, 'weekly'); assert.equal(u.due, '2026-12-30'); assert.ok(u.order < t.order, '新的排在最上面');
  await assert.rejects(runTool('create_task', { title: '  ' }), /名稱/); await assert.rejects(runTool('create_task', {}), /標題/);
});

await test('完成、修改、刪除：用名稱就找得到；重複的跳到下一次；都能復原', async () => {
  clear(); const D = T.today(); await runTool('create_task', { title: '寫資料庫作業', due: D }); await runTool('create_task', { title: '澆花', due: D, repeat: { freq: 'daily' } }); const find = (s) => store.all('task').find((t) => t.title === s);
  const m = await say('資料庫作業寫完了'); assert.equal(m[0].tool, 'complete_task'); await runTool('complete_task', { query: '資料庫作業' }); assert.equal(find('寫資料庫作業').status, 'done');
  const r = await runTool('complete_task', { query: '澆花' }); assert.equal(find('澆花').due, T.addDays(D, 1)); assert.match(r.message, /下一次是明天/);
  await runTool('update_task', { query: '澆花', due: T.addDays(D, 5), priority: 'high', note: '多一點水' }); assert.equal(find('澆花').due, T.addDays(D, 5)); assert.equal(find('澆花').priority, 'high'); assert.equal(find('澆花').repeat.freq, 'daily', '沒說的欄位不能動');
  await runTool('update_task', { query: '澆花', due: '' }); assert.equal(find('澆花').due, null, '空字串是清掉');
  const x = await runTool('delete_task', { query: '澆花' }); assert.equal(store.all('task').some((t) => t.title === '澆花'), false); store.undoStep(x.undoId); assert.ok(find('澆花')); await assert.rejects(runTool('complete_task', { query: '不存在的事' }), /找不到/);
});

await test('拆解與 1-3-5', async () => {
  clear(); const a = (await runTool('create_task', { title: '期末報告' })).ids[0], r = await runTool('split_task', { id: a }); assert.ok(store.peek(a).checklist.length >= 4); assert.equal(store.peek(a).firstStep, store.peek(a).checklist[0].title); assert.match(r.message, /第一步/);
  for (let i = 0; i < 12; i++) await runTool('create_task', { title: '小事' + i, estimate: 10 }); for (let i = 0; i < 4; i++) await runTool('create_task', { title: '中事' + i, estimate: 60 }); await runTool('create_task', { title: '大事', estimate: 180, priority: 'critical', due: T.today() });
  await runTool('plan_day'); const s = store.all('task').filter((t) => t.slot?.date === T.today()), n = (k) => s.filter((t) => t.slot.size === k); assert.equal(n('big').length, 1); assert.equal(n('big')[0].title, '大事'); assert.equal(n('mid').length, 3); assert.equal(n('small').length, 5);
});

await test('新增日程：整天、跨午夜、每週第一次落在對的星期、撞到時照要求處理', async () => {
  clear(); const d = '2026-12-23', a = store.peek((await runTool('create_event', { title: '跨年', date: '2026-12-31', start: '22:00', end: '01:00' })).ids[0]); assert.equal(T.dateOf(a.endAt), '2027-01-01'); assert.equal(T.timeOf(a.endAt), '01:00');
  const b = store.peek((await runTool('create_event', { title: '旅行', date: '2026-12-26', endDate: '2026-12-28' })).ids[0]); assert.equal(b.allDay, true); assert.equal(b.startAt, '2026-12-26'); assert.equal(b.endAt, '2026-12-28');
  const c = store.peek((await runTool('create_event', { title: '日文', date: '2026-12-24', start: '20:00', recurrence: { freq: 'weekly', byWeekday: [3] } })).ids[0]); assert.equal(T.dateOf(c.startAt), '2026-12-30');
  await runTool('create_event', { title: '會議甲', date: d, start: '14:00', end: '15:00' }); const k = await runTool('create_event', { title: '會議乙', date: d, start: '14:30', end: '15:30' }); assert.match(k.message, /會議甲.*重疊/);
  const f = await runTool('create_event', { title: '會議丙', date: T.today(), start: '14:30', durationMin: 30, conflict: 'find_free' }), o = store.peek(f.ids[0]), clash = occ.occurrencesOn(T.dateOf(o.startAt)).filter((x) => x.event.id !== o.id && !x.allDay && x.startAt < o.endAt && x.endAt > o.startAt); assert.equal(clash.length, 0, '換到的時段要真的空著');
  const n = store.count('event'); await runTool('create_event', { title: '會議丁', date: d, start: '14:30', conflict: 'skip' }); assert.equal(store.count('event'), n);
});

await test('改日程：移動維持長度、只改這次、延後、換地點；看得懂「把明天的會議改到四點」', async () => {
  clear(); const t1 = T.addDays(T.today(), 1); await runTool('create_event', { title: '小組會議', date: t1, start: '14:00', end: '15:30' }); await runTool('create_event', { title: '瑜伽', date: t1, start: '19:00', end: '20:00', recurrence: { freq: 'daily' } });
  const r = await runTool('update_event', { query: '小組會議', start: '16:00' }), e = store.peek(r.ids[0]); assert.equal(T.timeOf(e.startAt), '16:00'); assert.equal(T.timeOf(e.endAt), '17:30');
  await runTool('update_event', { query: '瑜伽', on: t1, shiftMin: 30, location: '河堤' }); const y = occ.occurrences(t1, T.addDays(t1, 1)).filter((o) => o.event.title === '瑜伽'); assert.equal(T.timeOf(y[0].startAt), '19:30'); assert.equal(T.timeOf(y[1].startAt), '19:00', '其他天不動');
  const p = (await plan('把明天的小組會議改到下午四點半'))[0]; assert.equal(p.tool.name, 'update_event'); assert.ok(p.score > 0.7, '分數 ' + p.score); await runTool(p.tool.name, p.args); assert.equal(T.timeOf(store.peek(e.id).startAt), '16:30');
  const v = await p.tool.preview({ id: e.id, start: '18:00' }); assert.equal(v.changes[0].field, '開始'); assert.ok(v.changes[0].to.includes('18:00') || v.changes[0].to.includes('6:00'), v.changes[0].to);
  const q = (await plan('取消明天的瑜伽'))[0]; assert.equal(q.tool.name, 'delete_event'); await runTool(q.tool.name, q.args); const left = occ.occurrences(t1, T.addDays(t1, 2)).filter((o) => o.event.title === '瑜伽').length; assert.equal(left, 2, '只取消那一次');
});

await test('查日程、找空檔、倒推、重排、查日期', async () => {
  clear(); const t1 = T.addDays(T.today(), 1), t2 = T.addDays(t1, 1); await runTool('create_event', { title: '上課', date: t1, start: '09:00', end: '12:00', location: 'A203' });
  const l = await runTool('list_events', { from: t1 }); assert.match(l.message, /明天有 1 個日程/); assert.match(l.message, /上課（A203）/); assert.match((await runTool('list_events', { from: t2 })).message, /沒有排日程/); const x = await runTool('list_events', { from: T.today(), to: T.addDays(T.today(), 30), limit: 1 }); assert.match(x.message, /下一個是.*上課/);
  const f = await runTool('find_free_time', { from: t1, to: t1, durationMin: 120 }); assert.ok(f.data.length); assert.ok(f.data.every((s) => T.timeOf(s.startAt) >= '13:00'), JSON.stringify(f.data)); const g = await runTool('find_free_time', { from: t1, to: t1, durationMin: 60, after: '18:00' }); assert.ok(g.data.every((s) => T.timeOf(s.startAt) >= '18:00'));
  const b = await runTool('plan_backward', { title: '作品集', deadline: T.addDays(T.today(), 14), stages: [{ title: '整理', days: 2 }, { title: '排版', hours: 3 }] }); assert.ok(b.ids.length >= 2); const days = b.ids.map((i) => T.dateOf(store.peek(i).startAt)); assert.deepEqual(days, [...days].sort()); store.undoStep(b.undoId); assert.equal(store.count('event'), 1, '一步就全部復原');
  assert.match((await runTool('look_date', { festival: '中秋節' })).message, /中秋節是 .*還有 \d+ 天/); assert.match((await runTool('look_date', { date: '2026-12-25' })).message, /農曆/); assert.match((await runTool('rearrange_day')).message, /不用動|挪了/);
});

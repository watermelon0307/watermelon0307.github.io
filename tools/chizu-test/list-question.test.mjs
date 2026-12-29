import test from 'node:test';
import assert from 'node:assert/strict';
import { listQuestion } from '../../chizu/ai/list-question.mjs';

globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.BroadcastChannel = undefined; // 單一記憶體資料庫
const root = '../../chizu/';
const { store, ready } = await import(root + 'core/store.mjs');
const { tools, setOn, runTool } = await import(root + 'core/registry.mjs');
const { today, addDays } = await import(root + 'core/time.mjs');
const { plan, answerPlan, fillPlan, previewArgs } = await import(root + 'ai/rules.mjs');
const { readItemsAs } = await import(root + 'modules/calendar/draft.mjs');
await import(root + 'core/kinds.mjs');
for (const name of ['calendar', 'habits', 'tasks']) await import(root + 'modules/' + name + '/module.mjs');
await ready;

const ctx = { now: '2026-12-30T16:30:00Z', tz: 'Asia/Taipei' }; // 當地已經是週四 12/31
const one = async (q, context = ctx) => {
  const list = await plan(q, context);
  assert.equal(list.length, 1, q);
  const { tool, args } = list[0];
  return [tool.name, args];
};
const read = async text => {
  const [name, args] = await one(text, {});
  assert.equal(tools.get(name).perm, 'read');
  return runTool(name, args, { source: 'user' });
};

test('凌晨改選跨年行程的日期，預覽和實際起訖一起移動，重選不會累加', () => {
  const [it] = readItemsAs('event', '明天晚上十點到凌晨一點讀書', ctx);
  const span = a => [a.date, a.start, a.endDate, a.end];
  const initial = ['2027-01-01', '22:00', '2027-01-02', '01:00'];
  assert.deepEqual(span(it.args), initial);
  for (const i of [0, 1, 0]) {
    const pick = k => k.options[i].value;
    const chosen = previewArgs(it, pick);
    assert.deepEqual(span(chosen), i ? initial : ['2026-12-31', '22:00', '2027-01-01', '01:00']);
    assert.deepEqual(fillPlan(it, pick), chosen);
    assert.deepEqual(span(it.args), initial);
  }
});

test('凌晨提醒、待辦與日程互換，未選的時間不預填，時區和偏好改變時重讀', () => {
  const text = '提醒我明天交作業';
  const first = k => k.options[0].value;
  const [task] = readItemsAs('task', text, ctx);
  const partial = previewArgs(task, k => k.field === 'due' ? first(k) : undefined);
  assert.equal(partial.due, '2026-12-31');
  assert.equal(partial.dueTime, undefined);
  for (const line of [text, '明天早上看書']) {
    const [t] = readItemsAs('task', line, ctx);
    const [e] = readItemsAs('event', line, ctx);
    const a = fillPlan(t, first), b = fillPlan(e, first);
    assert.deepEqual([a.due, a.dueTime, a.date, a.start], ['2026-12-31', '09:00', undefined, undefined]);
    assert.deepEqual([b.date, b.start, b.due, b.dueTime, !!b.allDay], ['2026-12-31', '09:00', undefined, undefined, false]);
    assert.deepEqual(previewArgs(t, first), a);
    assert.deepEqual(previewArgs(e, first), b);
  }
  const parse = (tz, morning) => readItemsAs('task', text, { ...ctx, tz, prefs: { morning } })[0];
  assert.equal(fillPlan(parse(ctx.tz, '08:30'), first).dueTime, '08:30');
  assert.equal(fillPlan(parse(ctx.tz, '09:30'), first).dueTime, '09:30');
  const us = parse('America/Los_Angeles', '09:30');
  assert.equal(us.args.due, '2026-12-31');
  assert.deepEqual(us.ask.map(k => k.field), ['dueTime']);
});

test('在對話中自己回答日期或時刻，無效回答不會改寫原來的預覽', () => {
  const [event] = readItemsAs('event', '明天晚上十點到凌晨一點讀書', ctx);
  const [task] = readItemsAs('task', '提醒我明天交作業', ctx);
  for (const [day, start, end] of [
    ['今天','2026-12-31','2027-01-01'], ['1/1','2027-01-01','2027-01-02'], ['下週五','2027-01-08','2027-01-09']
  ]) {
    const a = fillPlan(event, () => day);
    assert.deepEqual([a.date, a.endDate], [start, end]);
  }
  const args = structuredClone(task.args);
  const date = task.ask.find(q => q.field === 'due'), time = task.ask.find(q => q.field === 'dueTime');
  for (const v of ['2/30', '2027-02-30', '下午3點', '橘子', '']) assert.equal(answerPlan(args,date,v),false,v);
  for (const v of ['25:00', '2027-01-01', '橘子', '']) assert.equal(answerPlan(args,time,v),false,v);
  assert.deepEqual(args, task.args);
  assert.equal(answerPlan(args,date,'今天'),true);
  assert.equal(answerPlan(args,time,'下午三點'),true);
  assert.deepEqual([args.due, args.dueTime], ['2026-12-31','15:00']);
  assert.equal(answerPlan(args,time,'8:35'),true);
  assert.equal(args.dueTime,'08:35');
});

test('啟動順序不同，查習慣、待辦和日程都用各自的工具', async () => {
  const entries = [...tools];
  try {
    for (const order of [entries, [...entries].reverse()]) {
      tools.clear();
      for (const [name, t] of order) tools.set(name, t);
      for (const q of ['今天還有哪些習慣沒做？', '今天还有哪些习惯没打卡', '我今天還剩哪些習慣沒完成', '今天的習慣還有幾項沒做完？', '幫我列出今天還沒做的習慣'])
        assert.deepEqual(await one(q), ['list_habits', { left:true }], q);
      assert.deepEqual(await one('习惯清单'), ['list_habits', {}]);
      assert.deepEqual(await one('今天完成的習慣有哪些？'), ['list_habits', {completed:true}]);
      assert.deepEqual(await one('今天有哪些任務還沒做'), ['list_tasks', {when:'today'}]);
      assert.deepEqual(await one('我有哪些過期的待辦'), ['list_tasks', {when:'late'}]);
      assert.deepEqual(await one('看看未排期的任务'), ['list_tasks', {when:'someday'}]);
      assert.deepEqual(await one('今天有哪些已完成的待辦？'), ['list_tasks', {when:'done'}]);
      assert.deepEqual(await one('明天的待辦有哪些？'), ['list_tasks', {when:'2027-01-01'}]);
      assert.deepEqual(await one('昨天有哪些習慣沒做'), ['list_habits', {date:'2026-12-30',left:true}]);
      for (const q of ['今天有什麼事', '今天有哪些習慣講座', '明天閱讀習慣講座有什麼安排？'])
        assert.equal((await one(q))[0], 'list_events', q);
    }
  } finally {
    tools.clear();
    for (const [name, t] of entries) tools.set(name, t);
  }
});

test('英日韓完整問句才查詢，不吃掉任務或課程名稱', async () => {
  for (const q of ['Which habits are left today?', "What habits haven't I finished today?", '今日まだやっていない習慣は？', '今日の未完了の習慣を教えて', '오늘 아직 안 한 습관은 뭐야?', '오늘 남은 습관 보여줘'])
    assert.deepEqual(await one(q), ['list_habits', {left:true}], q);
  for (const q of ['Show me my tasks for tomorrow', 'What tasks are due tomorrow?', '明日のタスクを教えて', '明日のやることは？', '내일 할 일 보여줘', '내일 할 일은 뭐야?'])
    assert.deepEqual(await one(q), ['list_tasks', {when:'2027-01-01'}], q);
  for (const q of ['List my completed tasks this week', '今週の完了済みタスク一覧', '이번 주 완료한 할 일 목록'])
    assert.deepEqual(await one(q), ['list_tasks', {when:'2026-12-28',until:'2027-01-03',completed:true}], q);
  for (const q of ['How do I build good habits?', 'Create a task for tomorrow', 'What are my history tasks?', '明日のタスク管理講座は？', '오늘 습관 워크숍은 뭐야?', 'Task: show me my habits', 'タスク：明日の習慣を確認', '할 일: 습관 확인'])
    assert.equal(listQuestion(q,ctx),undefined,q);
});

test('週界跟著設定，跨年、時區與接下來七天分開計算', async () => {
  assert.deepEqual(await one('本週有哪些待辦'), ['list_tasks', {when:'2026-12-28',until:'2027-01-03'}]);
  assert.deepEqual(await one('这星期有哪些任务', {...ctx, weekStart:0}), ['list_tasks', {when:'2026-12-27',until:'2027-01-02'}]);
  assert.deepEqual(await one('下週有哪些待辦？'), ['list_tasks', {when:'2027-01-04',until:'2027-01-10'}]);
  assert.deepEqual(await one('接下來七天的任務清單'), ['list_tasks', {when:'2026-12-31',until:'2027-01-06'}]);
  assert.deepEqual(await one('我明天有什麼任務', {...ctx, tz:'America/Toronto'}), ['list_tasks', {when:'2026-12-31'}]);
});

test('保留原先的寫入標籤、習慣週報與真正的活動名稱', async () => {
  for (const q of ['昨天的待辦和今天的習慣有哪些', '筆記：今天有哪些習慣', '日程：明天下午三點檢視待辦', '待辦 領取包裹', '今天有哪些閱讀習慣講座', '新增習慣 走路', '看書打卡', '習慣週報', '今天的習慣完成率', '今天任務會議', '哪些習慣會影響睡眠？', '習慣清單 150 元', '今天有哪些任務\n咖啡 65 元'])
    assert.equal(listQuestion(q,ctx), undefined, q);
  assert.equal((await one('待辦 領取包裹'))[0], 'create_task');
  assert.equal((await one('習慣週報'))[0], 'habit_report');
  assert.equal((await one('我想養成早睡的習慣'))[0], 'create_habit');
  const list = await plan('今天有哪些習慣沒打卡？\n明天的待辦有哪些？\n今天有什麼行程',ctx);
  assert.deepEqual(list.map(p => [p.tool.name, p.line, p.tool.perm]), [['list_habits',0,'read'], ['list_tasks',1,'read'], ['list_events',2,'read']]);
});

test('停用工具時問句不落到寫入或日程', async () => {
  for (const [name,q] of [['habits','习惯清单'], ['tasks','明天有哪些待辦？']]) {
    setOn(name,false);
    try { assert.deepEqual(await plan(q,ctx), []); }
    finally { setOn(name,true); }
  }
});

test('任務查詢分開列出本日、指定日、完成紀錄和跨日區間，重複待辦只算一次', async () => {
  const a = today(), b = addDays(a,1), c = addDays(a,2), later = addDays(a,3);
  const task = props => store.create('task', {title:'閱讀',...props}).id;
  const first = task({due:a}), due = task({due:b}), both = task({start:b,due:c});
  const finished = task({status:'done',doneAt:b+'T13:20:00',due:b});
  const recurring = task({due:later,doneLog:[{at:b+'T10:00:00'},{at:c+'T10:00:00'}]});
  task({status:'cancelled',due:c});
  const count = store.count('task');
  assert.deepEqual((await read('今天還有哪些待辦沒做')).ids,[first]);
  assert.deepEqual((await read('明天有哪些任務？')).ids.sort(),[due,both].sort());
  assert.deepEqual((await runTool('list_tasks',{when:b,until:c})).ids.sort(),[due,both].sort());
  assert.deepEqual((await runTool('list_tasks',{when:b,until:c,completed:true})).ids.sort(),[finished,recurring].sort());
  const bad = args => assert.rejects(runTool('list_tasks',args), /日期|結束日/);
  await bad({when:c,until:b});
  await bad({when:'2026-02-30'});
  await assert.rejects(runTool('list_tasks',{project:'不存在的專案'}), /找不到/);
  assert.equal(store.count('task'),count);
});

test('打卡狀態以指定日為準，休息、暫停與尚未建立的習慣不列入缺項', async () => {
  const a = today(), b = addDays(a,1);
  const habit = props => store.create('habit', {title:'練習',...props}).id;
  const partial = habit({target:2,unit:'次',logs:{[a]:1}});
  const complete = habit({logs:{[a]:1}});
  habit({rest:{[a]:true,[b]:true}});
  habit({paused:true});
  const count = store.count('habit');
  const x = await read('今天還有哪些習慣沒做？');
  assert.deepEqual(x.ids,[partial]);
  assert.match(x.message,/1\/2 次/);
  assert.doesNotMatch(x.message,/最近 30 天|連續/);
  assert.equal(x.data[0].日期,a);
  assert.ok(!('最近30天' in x.data[0]));
  assert.match((await read('今天有哪些習慣？')).message,/最近 30 天/);
  assert.match((await read('明天要做的習慣有哪些')).message,/要做的習慣/);
  assert.deepEqual((await read('今天完成的习惯有哪些')).ids,[complete]);
  assert.deepEqual((await read('明天要做的習慣有哪些')).ids.sort(),[partial,complete].sort());
  assert.deepEqual((await read('昨天還有哪些習慣沒打卡？')).ids,[]);
  await assert.rejects(runTool('list_habits',{date:'2026-13-01'}),/日期/);
  await assert.rejects(runTool('list_habits',{completed:true,left:true}),/選擇/);
  assert.equal(store.count('habit'),count);
  assert.deepEqual(store.peek(partial).logs,{[a]:1});
});

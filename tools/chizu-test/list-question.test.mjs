import test from 'node:test';
import assert from 'node:assert/strict';
import { listQuestion } from '../../chizu/ai/list-question.mjs';

globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.BroadcastChannel = undefined; // 單一記憶體資料庫
const root = '../../chizu/';
const { store, ready } = await import(root + 'core/store.mjs');
const { tools, setOn, runTool } = await import(root + 'core/registry.mjs');
const { today, addDays } = await import(root + 'core/time.mjs');
const { plan, answerPlan, fillPlan, previewArgs, resolvePlans } = await import(root + 'ai/rules.mjs');
const { readItemsAs, readQuick } = await import(root + 'modules/calendar/draft.mjs');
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

test('改選早晚或另一個開始時刻，結束跟著移動；明說的結束時刻和跨日日期仍然有效', async () => {
  const { eventData } = await import(root + 'modules/calendar/draft.mjs');
  const examples = [
    ['七點到八點散步','19:00','20:00',60],
    ['七點出門','19:00','20:00',60],
    ['早上九點或十點開會','10:00','11:00',60],
    ['七點或八點出門','20:00','21:00',60],
    ['七點開始讀書一小時','23:45','00:45',60],
    ['七點到九點半看書','19:00','21:30',150],
    ['七點到隔天十點開會','19:00','10:00',900],
    ['七點到凌晨兩點看書','19:00','02:00',420],
    ['晚上加班到九點','19:00','21:00',120]
  ];
  for (const [text, start, end, length] of examples) {
    const [row] = readItemsAs('event',text,ctx);
    const [question] = row.ask;
    assert.equal(row.ask.length,1,text);
    if (text === '七點或八點出門') {
      assert.deepEqual(question.options.map(o=>o.value).sort(),['07:00','08:00','19:00','20:00']);
    }
    const original = structuredClone(row.args);
    for (const time of [start,question.options[0].value,start]) {
      const pick = () => time;
      const chosen = fillPlan(row,pick);
      assert.deepEqual(chosen,previewArgs(row,pick));
      assert.deepEqual(row.args,original);
      if (time !== start) continue;
      const event = eventData({...chosen,timezone:ctx.tz});
      assert.equal(event.startAt.slice(11,16),start,text);
      assert.equal(event.endAt.slice(11,16),end,text);
      assert.equal((Date.parse(event.endAt)-Date.parse(event.startAt))/60000,length,text);
    }
  }
  const [task] = readItemsAs('task','七點到隔天十點開會',ctx);
  const value = fillPlan(task,()=> '19:00');
  assert.deepEqual([value.dueTime,value.estimate],['19:00',900]);
  const [late] = await plan('日程 明天七點開始讀書一小時',ctx);
  for (const [date,start,end,stop] of [
    ['2026-12-31','23:45','00:45','2027-01-01'],
    ['2027-01-01','19:00','20:00',undefined],
    ['2026-12-31','07:00','08:00',undefined]
  ]) {
    const pick = q => q.input==='date'?date:start;
    const a = fillPlan(late,pick);
    assert.deepEqual([a.date,a.start,a.end,a.endDate],[date,start,end,stop]);
  }
});

test('日程描述用日曆時區，跨夏令時間時，實際時長和鐘面時間分開', async () => {
  const { eventData, spanText, fullSpan, briefEvent } = await import(root + 'modules/calendar/draft.mjs');
  const timezone='America/New_York';
  for (const [date,start,end] of [['2027-03-14','01:30','03:30'],['2027-11-07','00:30','01:30']]) {
    const arg={title:'線上看展',date,start,durationMin:60,timezone};
    const event=eventData(arg);
    assert.equal(Date.parse(event.endAt)-Date.parse(event.startAt),3600000);
    for (const label of [briefEvent(arg),spanText(event),fullSpan(event)]) assert.ok(label.endsWith(start+' – '+end),label);
  }
  const arg = { date:'2027-11-07',start:'01:30',durationMin:60,timezone };
  const fold = eventData(arg);
  assert.equal(fold.startAt,'2027-11-07T01:30:00-04:00');
  assert.equal(fold.endAt,'2027-11-07T01:30:00-05:00');
  assert.match(spanText(fold),/01:30 – 01:30（實際 1 小時）$/);
  assert.equal(briefEvent(arg),spanText(fold));
});

test('同一句的日期只傳給沿用的項目。選擇明天、隔天或實際日期，預覽和建立一致', async () => {
  const same = '明天早上九點開會，下午兩點看牙醫，晚上七點跟小美吃飯';
  const days = rows => rows.map(p => p.args.date || p.args.due);
  const pick = (plans, choices) => {
    const preview = resolvePlans(plans, choices, { preview: true });
    assert.deepEqual(resolvePlans(plans, choices).map(p => p.args), preview.map(p => p.args));
    return days(preview);
  };
  const a = '2026-12-31', b = '2027-01-01', c = '2027-01-02';
  for (const prefix of ['待辦 ', '日程 ', '']) {
    const group = await plan(prefix + same, ctx);
    const field = prefix === '待辦 ' ? '0due' : '0date';
    assert.deepEqual(days(group),[b,b,b]);
    assert.throws(() => resolvePlans(group, {}), /選一天/);
    for (const day of [a,b,'2028-02-29',a]) {
      assert.deepEqual(pick(group, { [field]:day }), [day,day,day]);
      assert.deepEqual(days(group),[b,b,b]);
    }
    for (const [stated, date] of [['後天',c],['1月1日',b],['隔天',b],['同一天',a]]) {
      const separate = await plan(prefix + same.replace('下午', stated+'下午'), ctx);
      assert.deepEqual(pick(separate, { [field]:a }), [a,date,date], stated);
    }
    const overlap = await plan(prefix + same + '\n' + prefix + same, ctx);
    assert.deepEqual(pick(overlap, { [field]:a, ['3'+field.slice(1)]:c }), [a,a,a,c,c,c]);
    // 同一行重複出現在清單裡，省略某項也不能把其他行的答案接過來。
    assert.deepEqual(days(resolvePlans([overlap[0],overlap[4]],{[field]:a},{preview:true})), [a,b]);
  }
  const mixed = await plan('明天早上九點開會，提醒我下午兩點看牙醫，晚上七點讀書',ctx);
  assert.deepEqual(mixed.map(p=>p.tool.name),['create_event','create_task','create_event']);
  assert.deepEqual(pick(mixed,{'0date':a}),[a,a,a]);
  const invalid = await plan('日程 2月30日早上九點開會，下午三點看書',ctx);
  assert.throws(() => resolvePlans(invalid,{'0date':'2027-02-30'}), /選一天/);
  assert.deepEqual(pick(invalid,{'0date':'2027-03-01'}),['2027-03-01','2027-03-01']);
  const week = await plan('日程 下週早上七點跑步，下午三點開會',ctx);
  assert.deepEqual(pick(week,{'0date':'2027-01-07'}),['2027-01-07','2027-01-07']);
});

test('貼上多行時逐行保留標籤與日期，完成項目及過長清單攔在預覽前', () => {
  const date='2027-01-21', slot={...ctx,date};
  const text = '- [ ] 明天早上九點開會，下午兩點整理資料 #社團\r\n2. 待辦 早上八點開窗 #宿舍\r- 買牛奶\u2028聯絡同學\u2029拿包裹';
  const read = readQuick(text,slot,'task');
  assert.deepEqual(read.items.map(it=>it.line),[0,0,1,2,3,4]);
  assert.deepEqual(resolvePlans(read.items,{'0due':'2026-12-31'}).map(it=>[it.args.title,it.args.due,it.args.tags || []]),[
    ['開會','2026-12-31',['社團']],['整理資料','2026-12-31',['社團']],
    ['開窗',date,['宿舍']],['買牛奶',date,[]],['聯絡同學',date,[]],['拿包裹',date,[]]
  ]);
  assert.deepEqual(readQuick('明天整理資料\n後天開會',slot,'raw').items.map(x=>x.args),[{title:'明天整理資料'},{title:'後天開會'}]);
  const long = Array.from({length:33},(_,i)=>'拿第'+i+'個包裹');
  assert.equal(readQuick(long.slice(1).join('\n'),slot,'raw').items.length,32);
  for(const source of ['- [x] 做完的事\n另外一件事',long.join('\n')]){
    const stopped=readQuick(source,slot,'task');
    assert.ok(stopped.reason);
    assert.deepEqual(stopped.items,[]);
  }
});

test('點進某一天時只補沒有說的日期，明說的日子和相對時間各自計算', () => {
  const date = '2027-01-22', slot = { ...ctx, date };
  for (const kind of ['event','task']) {
    const when = kind === 'task' ? 'due' : 'date';
    const read = text => readItemsAs(kind,text,slot);
    const dates = (text,picks={}) => resolvePlans(read(text),picks).map(row => row.args[when]);
    assert.deepEqual(dates('早上九點開會，後天下午兩點看牙醫，晚上七點讀書'),
      [date, '2027-01-02','2027-01-02']);
    assert.deepEqual(dates('早上九點開會，明天下午兩點看牙醫，晚上七點讀書', { ['1'+when]:'2026-12-31' }),
      [date, '2026-12-31','2026-12-31']);
    assert.deepEqual(dates('晚上十點到凌晨一點讀書，隔天早上七點跑步，九點開會'),
      [date,'2027-01-23','2027-01-23']);
    assert.deepEqual(dates('半小時後買牛奶'),['2026-12-31']);
    assert.deepEqual(dates('開會'),[date]);
    assert.deepEqual(dates('下週早上九點開會，下午三點看書', { ['0'+when]:'2027-01-07' }),
      ['2027-01-07','2027-01-07']);
    const bad = '2月30日早上九點開會，下午三點看書';
    assert.match(read(bad)[0].ask[0].text,/沒有/);
    assert.throws(() => dates(bad),/選一天/);
    assert.deepEqual(dates(bad, { ['0'+when]:'2028-02-29' }),['2028-02-29','2028-02-29']);
    assert.deepEqual(dates('今晚八點開會'),['2026-12-31']);
    assert.deepEqual(dates('晚上八點開會'),[date]);
  }
});

test('跨日行程重新選日期，保留相對的「隔天」和單獨自訂的日期', async () => {
  const a = '2026-12-31', b = '2027-01-01', c = '2027-01-02';
  const rows = await plan('日程 明天晚上十點到凌晨一點讀書，早上七點跑步，九點開會', ctx);
  for (const [day, choice, end, next] of [[a,'隔天',b,b],[b,'隔天',c,c],[a,'同一天',b,a],
    [a,c,b,c],['2028-02-28','隔天','2028-02-29','2028-02-29'],['2028-02-29',b,'2028-03-01',b]]) {
    const picks = {'0date':day,'1date':choice};
    const [first,second,last] = resolvePlans(rows,picks);
    assert.deepEqual([first.args.date,first.args.endDate,second.args.date,last.args.date],[day,end,next,next]);
    assert.deepEqual(resolvePlans(rows,picks,{preview:true}).map(p=>p.args),[first.args,second.args,last.args]);
    if (day === a) assert.deepEqual(second.ask[0].options.map(o=>o.label),['同一天 · 12/31','隔天 · 1/1']);
  }
  const later = await plan('日程 明天早上九點開會，晚上十點到凌晨一點讀書', ctx);
  const evening = resolvePlans(later,{'0date':a})[1].args;
  assert.deepEqual([evening.date,evening.endDate,evening.start,evening.end],[a,b,'22:00','01:00']);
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

test('日程改放待辦保留地點、標籤、提醒、重複與明確時長', () => {
  const asTask = text => readItemsAs('task',text,ctx)[0].args;
  const task = asTask('每週一早上九點到十點在圖書館和小安讀書，提前十分鐘提醒我 #學習');
  assert.deepEqual(task.reminders,[10]);
  assert.equal(task.repeat.freq,'weekly');
  assert.deepEqual(task.repeat.byWeekday,[1]);
  assert.equal(task.estimate,60);
  assert.match(task.note,/圖書館.*\n.*小安/);
  assert.deepEqual(task.tags,['學習']);
  assert.equal(asTask('晚上十點到凌晨一點整理相冊').estimate,180);
  assert.equal(asTask('早上九點整理相冊').estimate,undefined,'沒有說時長不添加預估');
});

test('排進日曆的重複待辦跨夏令時間仍在同一個當地時刻，取消完成會退回前一次', async () => {
  const { settings } = await import(root+'core/settings.mjs');
  const { setTaskDone,taskSlot } = await import(root+'core/agenda.mjs');
  const { zonedToISO } = await import(root+'cal/tz.mjs');
  const { remindersFor } = await import(root+'cal/remind.mjs');
  const tz='America/New_York', previous = settings.peek('cal.tz');
  const year=Number(today().slice(0,4))+1;
  const march=year+'-03-01', sunday=addDays(march,(7-new Date(march).getUTCDay())%7);
  const initial=zonedToISO(sunday,'09:15',tz), second=addDays(sunday,7), last=addDays(second,7);
  const checkReminder=(t,day)=>{
    const reminders=remindersFor([t], {from:day,to:addDays(day,1),tz});
    const tenBefore=reminders.filter(r=>r.at.slice(0,16)===day+'T09:05');
    assert.equal(tenBefore.length,1);
  };
  let id;
  try {
    settings.set('cal.tz',tz);
    const make=await runTool('create_task',{title:'圖書館讀書',plannedAt:initial,
      repeat:{freq:'weekly',interval:1,byWeekday:[7],count:3},estimate:90,reminders:[10]},{source:'user'});
    id=make.ids[0];
    const read = () => store.peek(id);
    assert.equal(read().due,null);
    assert.equal(taskSlot(read()).date,sunday);
    checkReminder(read(),sunday);
    setTaskDone(id,true);
    assert.equal(read().plannedAt,zonedToISO(second,'09:15',tz));
    assert.notEqual(read().plannedAt.slice(-6),initial.slice(-6));
    assert.equal(read().due,null);
    assert.equal(read().estimate,90);
    checkReminder(read(),second);
    setTaskDone(id,false);
    assert.deepEqual([read().plannedAt,read().doneLog.length],[initial,0]);
    setTaskDone(id,true); setTaskDone(id,true);
    assert.equal(read().plannedAt,zonedToISO(last,'09:15',tz));
    setTaskDone(id,true);
    assert.deepEqual([read().status,read().doneLog.length],['done',3]);
    setTaskDone(id,false);
    assert.deepEqual([read().status,read().doneLog.length],['todo',2]);
    assert.equal(taskSlot(read()).date,last);
    setTaskDone(id,false);
    assert.equal(taskSlot(read()).date,second);
  } finally {
    if (id) store.destroy(id);
    settings.set('cal.tz',previous);
  }
});

test('指定時刻與跨週查詢等正確的工具，不在日期無效時查今天', async () => {
  const {listRequest} = await import(root+'ai/rules.mjs');
  for(const s of ['2月30日有什麼行程？','2027-02-29有哪些待辦？','2026/02/29有空嗎？']) {
    assert.match((await listRequest(s,ctx))?.error||'',/日期不存在/,s);
    assert.deepEqual(await plan(s,ctx),[],s);
  }
  for(const [s,name,args] of [
    ['週六到下週二有什麼待辦？','list_tasks',{when:'2027-01-02',until:'2027-01-05'}],
    ['1月12日上午有什麼待辦？','list_tasks',{when:'2027-01-12',after:'06:00',before:'12:00'}],
    ['明天兩點前有多少代辦？','list_tasks',{when:'2027-01-01',before:'14:00',count:true}],
    ['明天下午有半小時的空檔嗎？','find_free_time',{from:'2027-01-01',to:'2027-01-01',after:'12:00',before:'18:00',durationMin:30}],
    ['今晚十點到一點有空嗎？','find_free_time',{from:'2026-12-31',to:'2026-12-31',after:'22:00',before:'01:00',durationMin:180}]
  ]) {
    assert.deepEqual(await listRequest(s,ctx),{name,args},s);
    assert.deepEqual(await one(s),[name,args],s);
  }
  for(const s of ['明天上午有任務管理講座嗎？','明天閱讀習慣講座有什麼安排？','筆記：明天下午三點有空嗎？','今天有什麼事？\n午餐120元','明天有空可以幫我寄信嗎？','日程 明天十點查任務進度'])
    assert.equal(await listRequest(s,ctx),undefined,s);
});

test('指定星期、週末、月份或完整日期，待辦和日程使用相同邊界', async () => {
  const tasks=async (s,when,until,other={},env=ctx)=>assert.deepEqual(await one(s,env),['list_tasks',{when,...(until&&{until}),...other}],s);
  await tasks('下週二下午有什麼待辦？','2027-01-05',null,{after:'12:00',before:'18:00'});
  await tasks('禮拜五有哪些任務？','2027-01-01');
  await tasks('下星期六到星期日有哪些待辦？','2027-01-09','2027-01-10');
  await tasks('這週二到四做完的待辦有哪些？','2026-12-29','2026-12-31',{completed:true});
  await tasks('上週有哪些任務？','2026-12-21','2026-12-27');
  await tasks('週末有哪些待辦？','2027-01-02','2027-01-03');
  await tasks('這週日有哪些待辦？','2026-12-27',null,{},{...ctx,weekStart:0});
  await tasks('週末有哪些待辦？','2027-01-03',null,{},{...ctx,now:'2027-01-03T08:00:00Z'});
  await tasks('上個月做了哪些待辦？','2026-11-01','2026-11-30',{completed:true});
  await tasks('本月還有多少任務沒做？','2026-12-01','2026-12-31',{count:true});
  await tasks('下个月的任务有哪些？','2028-02-01','2028-02-29',{},{...ctx,now:'2028-01-31T01:00:00Z'});
  for(const date of ['2028年2月29日','2028-02-29','2028.2.29','2028/02/29'])
    await tasks(date+'上午有哪幾個任務？','2028-02-29',null,{after:'06:00',before:'12:00'});
  assert.deepEqual(await one('下個月有哪些行程？'),['list_events',{from:'2027-01-01',to:'2027-01-31',limit:40}]);
  assert.deepEqual(await one('明天的任務管理講座在哪？'),['list_events',{from:'2027-01-01',to:'2027-01-01',query:'任務管理講座',limit:1}]);
  assert.deepEqual(await one('明天下午有沒有空可以去圖書館？'),['find_free_time',{from:'2027-01-01',to:'2027-01-01',durationMin:60,after:'12:00',before:'18:00'}]);
  for(const s of ['上個月和下個月有哪些任務？','新增禮拜五的任務','週三晚上做任務訪談','週三和週五有哪些任務','2027-02-29有哪些待辦？'])
    assert.equal(listQuestion(s,ctx),undefined,s);
});

test('依上午或下午查待辦，保留日期與完成狀態，空不空只查空檔', async () => {
  const afternoon = {after:'12:00',before:'18:00'};
  for (const s of ['明天下午有什麼待辦？','明天下午还有哪些任务没做？','What tasks do I have tomorrow afternoon?', '明日の午後のタスクを教えて', '내일 오후 할 일 보여줘'])
    assert.deepEqual(await one(s),['list_tasks',{when:'2027-01-01',...afternoon}],s);
  assert.deepEqual(await one('昨晚做了哪些任務？'), ['list_tasks',{when:'2026-12-30',completed:true,after:'18:00',before:'00:00'}]);
  assert.deepEqual(await one('我昨天做了哪些任務？'), ['list_tasks',{when:'2026-12-30',completed:true}]);
  assert.deepEqual(await one('我這週下午還有哪些任務沒做？'),['list_tasks',{when:'2026-12-28',until:'2027-01-03',...afternoon}]);
  assert.deepEqual(await one('明天兩點空不空？'),['find_free_time',{from:'2027-01-01',to:'2027-01-01',after:'14:00',before:'15:00',durationMin:60}]);
  for (const q of ['明天下午開待辦講座','今早和明晚有哪些任務？','明天上午和下午的待辦有哪些？','幫我建立明天下午的任務','List my tasks about tomorrow afternoon','昨天做了哪些任務？\n開會'])
    assert.equal(listQuestion(q,ctx),undefined,q);
});

test('待辦查時段依預定時間、到期點與完成時刻，不把純日期當午夜', async () => {
  const {settings} = await import(root+'core/settings.mjs');
  const prev = settings.peek('cal.tz'), d='2027-03-23', next=addDays(d,1), tag='指定時段的待辦';
  const ids=[], task=(title,props)=>{const {id}=store.create('task',{title,tags:[tag],...props});ids.push(id);return id};
  const read=(a,b,props)=>runTool('list_tasks',{tag,when:d,after:a,before:b,...props});
  try {
    settings.set('cal.tz','Asia/Taipei');
    const left=task('左界',{due:d,dueTime:'12:00'}),right=task('右界',{due:d,dueTime:'18:00'});
    const early=task('上午',{plannedAt:d+'T11:30:00+08:00',estimate:30});
    const mid=task('跨午',{plannedAt:d+'T11:30:00+08:00',estimate:31,due:next,dueTime:'13:00'});
    const end=task('晚上',{due:d,dueTime:'23:59'});
    const night=task('跨日',{plannedAt:d+'T23:00:00+08:00',estimate:120});
    task('只有日期',{due:d});
    const done=task('傍晚前完成',{status:'done',doneAt:d+'T17:30:00'});
    const once=task('重複做',{doneLog:[d+'T08:01:00',d+'T17:10:00']});
    task('沒有時刻',{status:'done',doneAt:d,doneLog:[{date:d}]});
    const range=await read('12:00','18:00');
    assert.deepEqual(new Set(range.ids),new Set([left,mid]));
    const count=await read('12:00','18:00',{count:true});
    assert.deepEqual(count.ids,[]);
    assert.deepEqual(count.data,{count:2});
    assert.doesNotMatch(JSON.stringify(count),/跨午|左界/);
    assert.deepEqual(new Set((await read('06:00','12:00')).ids),new Set([early,mid]));
    assert.deepEqual(new Set((await read('18:00','00:00')).ids),new Set([right,end,night]));
    assert.deepEqual((await read('00:00','06:00',{when:next})).ids,[night]);
    assert.deepEqual((await read('13:00','14:00',{until:next})).ids,[mid]);
    const finished=await read('12:00','18:00',{completed:true});
    assert.deepEqual(new Set(finished.ids),new Set([done,once]));
    assert.match(finished.message,/17:30/);
    assert.match(finished.message,/17:10/);
    assert.doesNotMatch(finished.message,/08:01|沒有時刻/);
    assert.deepEqual((await read('00:00','06:00',{completed:true})).ids,[]);
    await assert.rejects(read('15:00','12:00'),/待辦時段/);
  } finally {
    for(const id of ids)store.destroy(id);
    settings.set('cal.tz',prev);
  }
});

test('從現在找空檔，只列進行中的日程，保留時間、緩衝、午夜和時間邊界都生效', async () => {
  const {settings}=await import(root+'core/settings.mjs');
  const keys = ['cal.tz','cal.buffer','cal.protect','cal.show.tasks'];
  const before=new Map(keys.map(k=>[k,settings.peek(k)]));
  const ids=[],real=Date.now,from='2027-12-31',to='2028-01-01';
  let time = Date.parse(from+'T22:00:00+08:00');
  const make=(kind,props)=>{const {id}=store.create(kind,props);ids.push(id);return id};
  const event=(title,a,b,extra={})=>make('event',{title,startAt:a+':00+08:00',endAt:b+':00+08:00',...extra});
  try {
    settings.set('cal.tz','Asia/Taipei');
    settings.set('cal.buffer',0);
    settings.set('cal.protect',[]);
    settings.set('cal.show.tasks',true);
    Date.now=()=>time;
    for (const s of ['我現在有空嗎','我目前有沒有空？','Am I free right now?']) assert.deepEqual(await one(s),['find_free_time',{current:true,durationMin:60}],s);
    assert.deepEqual(await one('現在有半小時的空檔嗎？'),['find_free_time',{current:true,durationMin:30}]);
    assert.deepEqual(await one('現在有什麼行程？'),['list_events',{current:true,limit:40}]);
    assert.deepEqual(await one('今天還有哪些行程？'),['list_events',{from:'2026-12-31',to:'2026-12-31',remaining:true,limit:40}]);
    const free = (durationMin=60) => runTool('find_free_time',{current:true,durationMin});
    const query = () =>runTool('list_events',{current:true});
    const started=event('正在進行',from+'T22:00',from+'T22:10');
    event('剛結束',from+'T21:00',from+'T22:00');
    event('早已完成',from+'T21:45',from+'T22:30',{status:'done'});
    const future=event('稍後開始',from+'T22:30',from+'T23:00');
    assert.deepEqual((await query()).ids,[started]);
    assert.deepEqual((await runTool('list_events',{remaining:true,from})).ids,[started,future]);
    assert.deepEqual((await free()).data,[]);
    time=Date.parse(from+'T22:10:00+08:00');
    assert.deepEqual((await query()).ids,[]);
    const {busyBetween} = await import(root+'core/agenda.mjs');
    const finished=event('提早完成',from+'T22:00',from+'T23:00',{status:'done',doneAt:from+'T22:07:00+08:00'});
    const kept=busyBetween(from).find(o=>o.event.id===finished);
    assert.equal(Date.parse(kept.endAt),Date.parse(from+'T22:07:00+08:00'));
    assert.equal(store.peek(finished).endAt,from+'T23:00:00+08:00');
    const short=await free();
    assert.match(short.message,/20 分鐘.+不足 1 小時/);
    assert.equal(short.data[0].minutes,20);
    assert.doesNotMatch(JSON.stringify(short),/正在進行|稍後開始/);
    settings.set('cal.buffer',5);
    assert.deepEqual((await free()).data,[]);
    settings.set('cal.buffer',0);
    time=Date.parse(from+'T23:40:00+08:00');
    const midnight=await free(30);
    assert.equal(midnight.data[0].minutes,30);
    assert.equal(midnight.data[0].endAt,to+'T00:10:00+08:00');
    make('task',{title:'私人的待辦',plannedAt:to+'T00:05:00+08:00',estimate:10});
    const withTask=await free(30);
    assert.equal(withTask.data[0].minutes,25);
    assert.doesNotMatch(JSON.stringify(withTask),/私人/);
    settings.set('cal.protect',[{start:'23:30',end:'07:30'}]);
    assert.deepEqual((await free()).data,[]);
    await assert.rejects(runTool('list_events',{current:true,from}),/指定時段/);
    await assert.rejects(runTool('find_free_time',{current:true,before:'22:00'}),/指定時段/);
  } finally {
    Date.now=real;
    for(const id of ids)store.destroy(id);
    for(const [key,value] of before)settings.set(key,value);
  }
});

test('簡短日程問題支援跨年、週起始、自訂日曆時區與四種語言，保留命令和專名', () => {
  const end='2026-12-31', start='2027-01-01';
  const schedule=(from,to=from,rest={})=>({name:'list_events',args:{from,to,...rest,limit:40}});
  const pm={after:'12:00',before:'18:00'};
  for(const s of ['明天下午有什麼安排？','请问我明天下午有什么日程？',"What's on my calendar tomorrow afternoon?",'明日の午後の予定は？','내일 오후 일정 알려줘'])
    assert.deepEqual(listQuestion(s,ctx),schedule(start,start,pm),s);
  assert.deepEqual(listQuestion('本週的日程有哪些？',{...ctx,weekStart:0}),schedule('2026-12-27','2027-01-02'));
  assert.deepEqual(listQuestion('明天下午有空嗎？',ctx),{name:'find_free_time',args:{from:start,to:start,...pm,durationMin:60}});
  assert.deepEqual(listQuestion('明天有什麼事？',{...ctx,calendarTz:'America/New_York'}),schedule(end));
  assert.deepEqual(listQuestion('明天的待辦有哪些？',{...ctx,calendarTz:'America/New_York'}),{name:'list_tasks',args:{when:start}});
  for(const q of ['明天給小林安排行程','明天有什麼行程？\n午餐130元','筆記：明天下午有什麼安排？','今天有空幫我取包裹嗎？','提醒我明天有什麼安排','今天下午三點有空嗎？','今天跟誰有約','明天下午我有幾個會議？','Schedule a meeting for tomorrow','What events do I have tomorrow in Tokyo?','今天有什麼活動 45 元'])
    assert.equal(listQuestion(q,ctx),undefined,q);
});

test('行程與空檔問句保留時段、整段長度、參加者與前後界線', async () => {
  const input={now:'2027-12-30T10:00:00+08:00',tz:'Asia/Taipei'};
  const day={from:'2027-12-31',to:'2027-12-31'};
  const free=(text, extra)=>one(text,input).then(v=>assert.deepEqual(v,['find_free_time',{...day,durationMin:60,...extra}],text));
  await free('明天下午有半小時的空檔嗎？',{after:'12:00',before:'18:00',durationMin:30});
  await free('明天下午三點到五點有空嗎？',{after:'15:00',before:'17:00',durationMin:120});
  await free('明天晚上十點到凌晨一點有空嗎？',{after:'22:00',before:'01:00',durationMin:180});
  await free('明天 15:10 到 15:40 有空嗎？',{after:'15:10',before:'15:40',durationMin:30});
  for(const before of ['前','以前','之前']) await free('明天早上七點'+before+'有空嗎？',{before:'07:00'});
  await free('明天早上七點之後有空嗎？',{after:'07:00'});
  await free('明天中午以前有空嗎？',{before:'12:00'});
  assert.deepEqual(await one('明天晚上七點以後我有幾個會議？',input),['list_events',{...day,after:'19:00',query:'會議',count:true,limit:40}]);
  assert.deepEqual(await one('明天下午有什麼安排？',input),['list_events',{...day,after:'12:00',before:'18:00',limit:40}]);
  assert.deepEqual(await one('明天下午三點前有什麼行程？',input),['list_events',{...day,before:'15:00',limit:40}]);
});

test('按日曆時區查行程和空檔，跨午夜保留隔天，整天與正好相鄰不算時間重疊', async () => {
  const {settings}=await import(root+'core/settings.mjs');
  const before=new Map(['cal.tz','cal.hours','cal.protect','cal.buffer'].map(k=>[k,settings.peek(k)]));
  const ids=[], tz='Asia/Taipei';
  const make=(kind,args)=>{const id=store.create(kind,args).id;ids.push(id);return id;};
  const year=String(new Date().getFullYear()+3), date=year+'-12-31', tomorrow=addDays(date,1);
  const input={now:year+'-12-30T10:00:00+08:00',tz};
  const ask=async text=>runTool(...await one(text,input));
  const during=async (after,until)=>runTool('list_events',{from:date,after,before:until});
  const open=async()=>ask('明天晚上十點到凌晨一點有空嗎？');
  try {
    settings.set('cal.tz',tz);
    settings.set('cal.hours',{start:'08:00',end:'21:00'});
    settings.set('cal.protect',[{label:'休息',start:'12:00',end:'13:00'}]);
    settings.set('cal.buffer',0);
    const slot=(start,end,name,fields={})=>make('event',{
      title:name,startAt:date+'T'+start+':00+08:00',endAt:date+'T'+end+':00+08:00',timezone:tz,...fields});
    const morning=slot('11:00','12:00','早上的會議',{status:'done'});
    const crosses=slot('11:45','12:30','討論');
    const afternoon=slot('16:00','17:00','下午的會議',{participants:[{name:'小林'}]});
    const evening=slot('18:00','18:30','回覆訊息');
    make('event',{allDay:true,startAt:date,endAt:date,title:'紀念日'});
    assert.deepEqual((await ask('明天下午有什麼安排？')).ids,[crosses,afternoon]);
    assert.deepEqual((await ask('明天早上有什麼事？')).ids,[morning,crosses]);
    assert.deepEqual((await ask('明天 16:00 之前有什麼行程？')).ids,[morning,crosses]);
    assert.deepEqual((await during('18:00')).ids,[evening]);
    assert.deepEqual((await runTool('list_events',{from:date,participant:'小林'})).ids,[afternoon]);
    assert.deepEqual((await runTool('list_events',{from:date,status:'done'})).ids,[morning]);
    const count=await runTool('list_events',{from:date,count:true,query:'会议',limit:1});
    assert.deepEqual(count.data,{count:2});
    assert.deepEqual(count.ids,[]);
    const some=await runTool('list_events',{from:date,limit:2});
    assert.equal(some.ids.length,2);
    assert.match(some.message,/5 個日程，列出前 2 個/);
    const free=await ask('明天下午有半小時的空檔嗎？');
    assert.ok(free.data.length);
    for(const {startAt:a,endAt:b} of free.data) {
      assert.ok(a.slice(11,16)>='13:00' && b.slice(11,16)<='18:00' && !(a.slice(11,16)<'17:00' && b.slice(11,16)>'16:00'));
      assert.equal(Date.parse(b)-Date.parse(a),1800000);
    }
    assert.deepEqual((await ask('明天下午三點到五點有空嗎？')).data,[]);
    const exact=await ask('明天 15:10 到 15:40 有空嗎？');
    assert.equal(exact.data.length,1);
    assert.equal(exact.data[0].startAt,date+'T15:10:00+08:00');
    assert.equal((await open()).data[0]?.endAt,tomorrow+'T01:00:00+08:00');
    const after=make('event',{title:'隔天凌晨',startAt:date+'T16:30:00Z',endAt:date+'T17:00:00Z',timezone:'UTC'});
    assert.deepEqual((await open()).data,[]);
    const night=await during('22:00','01:00');
    assert.deepEqual(night.ids,[after]);
    assert.match(night.message,/00:30 – 01:00 隔天凌晨/);
    assert.ok(night.data[0].時間.startsWith(tomorrow));
    assert.deepEqual((await during('22:00','00:30')).ids,[]);
    assert.deepEqual((await runTool('list_events',{from:date,after:'08:00',limit:1})).ids,[crosses]);
    const moved=make('task',{title:'排好的私人待辦',plannedAt:date+'T15:00:00+08:00',estimate:60});
    const blocked=await ask('明天 15:10 到 15:40 有空嗎？');
    assert.deepEqual(blocked.data,[]);
    assert.doesNotMatch(JSON.stringify(blocked),/私人待辦/);
    store.update(moved,{plannedAt:null});
    assert.equal((await ask('明天 15:10 到 15:40 有空嗎？')).data.length,1);
  } finally {
    for (const id of ids.reverse()) store.remove(id);
    for (const [k,v] of before) settings.set(k,v);
  }
});

test('核對清單只顯示確定時段的重疊長度，跳過、改選、隱藏圖層和清空時即時重算', async () => {
  const { settings } = await import(root+'core/settings.mjs');
  const { scheduleHints, eventData } = await import(root+'modules/calendar/draft.mjs');
  const before = new Map(['cal.tz','cal.show.main','cal.show.tasks','modules.off'].map(k=>[k,settings.peek(k)]));
  const ids=[], date='2028-11-19';
  const create=(kind,data)=>{const id=store.create(kind,data).id;ids.push(id);return id;};
  const row=(line,start,end,extra={})=>({ line, args:{title:'草稿',date,start,end,...extra}, tool:tools.get('create_event') });
  const t=(line,args)=>({ line, args, tool:tools.get('create_task') });
  const hints=(rows,picks={},omit=[])=>[...scheduleHints(rows,picks,omit)];
  try {
    settings.set('cal.tz','Asia/Taipei');
    settings.set('cal.show.tasks',true);
    settings.set('cal.show.main',true);
    const main=eventData({title:'私人的行程',date,start:'09:10',end:'10:10'});
    const hidden=create('calendar',{title:'關閉中的日曆',hidden:true});
    for(const extra of [{},{status:'done'},{busy:'free'},{status:'cancelled'},{calendarId:hidden},{archived:true}]) create('event',{...main,...extra});
    create('task',{ title:'私人的待辦', plannedAt:date+'T18:00:00+08:00',estimate:45 });
    const first=row(0,'09:00','10:00'), second=row(1,'09:30','11:00'), late=row(2,'18:30','19:30');
    const deadline=t(3,{title:'只設期限',due:date,dueTime:'09:30'});
    const plan=t(4,{title:'排在晚上',plannedAt:date+'T19:15:00+08:00',estimate:60});
    const rows=[first,second,late,deadline,plan,row(5,'11:00','12:00'),row(6,'09:20','09:50',{busy:'free'})];
    assert.deepEqual(hints(rows),[
      [0,'與既有安排重疊 50 分鐘'],[1,'與既有安排重疊 40 分鐘，另有 1 項'],
      [2,'與既有安排重疊 15 分鐘'],[4,'與第 3 項重疊 15 分鐘']
    ]);
    settings.set('cal.show.main',false);
    settings.set('cal.show.tasks',false);
    assert.deepEqual(hints(rows),[[1,'與第 1 項重疊 30 分鐘'],[4,'與第 3 項重疊 15 分鐘']]);
    assert.deepEqual(hints(rows,{},[0,2]),[]);
    assert.deepEqual(hints([]),[]);
    const pending={...first,ask:[{field:'start',input:'time'}]};
    assert.deepEqual(hints([pending,second]),[]);
    assert.deepEqual(hints([pending,second],{'0start':'09:00'}),[[1,'與第 1 項重疊 30 分鐘']]);
    const tomorrow={...second,args:{...second.args,date:'2028-11-20',start:'00:30',end:'01:30'}};
    assert.deepEqual(hints([row(0,'23:00','01:00'),tomorrow]),[[1,'與第 1 項重疊 30 分鐘']]);
    settings.set('cal.show.main',true);
    settings.set('cal.show.tasks',true);
    settings.set('modules.off',['tasks','calendar']);
    assert.deepEqual(hints([late,first]),[]);
    assert.equal(ids.every(id=>!!store.peek(id)),true);
  } finally {
    for(const id of ids.reverse())store.remove(id);
    for(const [k,v] of before)settings.set(k,v);
  }
});

test('跨日待辦、空檔與對話一起算，午夜準時結束不佔下一天，排程工具只見時段', async () => {
  const { settings } = await import(root+'core/settings.mjs');
  const { tasksOn, taskSlot, busyBetween, gapsOn, loadOn } = await import(root+'core/agenda.mjs');
  const { openings, clashes } = await import(root+'modules/calendar/tools.mjs');
  const before = new Map(['cal.tz','cal.show.tasks','cal.hours','cal.protect'].map(k=>[k,settings.peek(k)]));
  const first='2028-02-28', late='2028-02-29', end='2028-03-01', tag='跨日測試';
  const ids=[];
  const make=(title,day,time,estimate)=>{
    const id=store.create('task',{title,tags:[tag],plannedAt:day+'T'+time+':00+08:00',estimate}).id;
    ids.push(id);return id;
  };
  const list=(when,until)=>runTool('list_tasks',{tag,when,until});
  try {
    settings.set('cal.tz','Asia/Taipei');
    settings.set('cal.hours',{start:'00:00',end:'20:00'});
    settings.set('cal.protect',[]);
    const midnight=make('甲的筆記',first,'23:00',60);
    const lateNight=make('乙的工作',first,'22:00',180);
    const meeting=make('丙的安排',late,'09:00',90);
    const slot=taskSlot(store.peek(lateNight));
    assert.deepEqual([slot.date,slot.time,slot.last,slot.endTime],[first,'22:00',late,'01:00']);
    assert.equal(taskSlot(store.peek(midnight)).last,first);
    assert.deepEqual(tasksOn(late).plan.filter(t=>ids.includes(t.id)).map(t=>t.id),[lateNight,meeting]);
    const carry=await list(late);
    assert.deepEqual(carry.ids,[lateNight,meeting]);
    assert.match(carry.message,/22:00 – .*01:00/);
    assert.deepEqual((await list(late,end)).ids,[lateNight,meeting]);
    assert.deepEqual((await list(first,end)).ids.sort(),ids.slice().sort());
    const blocked=busyBetween(late);
    assert.equal(blocked.length,2);
    assert.doesNotMatch(JSON.stringify(blocked),/甲的筆記|乙的工作|丙的安排|跨日測試/);
    const match=await clashes({startAt:late+'T00:30:00+08:00',endAt:late+'T01:05:00+08:00'});
    assert.deepEqual(match.map(m=>m.minutes),[30]);
    assert.equal(match[0].with.event.title,'已排定的待辦');
    const slots=await openings(60,{from:late,to:late,workHours:{start:'09:00',end:'11:00'},now:first+'T01:00:00+08:00'});
    assert.deepEqual(slots,[]);
    const gaps=gapsOn(late,{min:1});
    assert.equal(gaps.length,2);
    assert.equal(gaps[0].startAt.slice(11,16),'01:00');
    assert.equal(gaps[0].endAt.slice(11,16),'09:00');
    assert.equal(gaps[1].startAt.slice(11,16),'10:30');
    const [day]=loadOn(late);
    assert.deepEqual([day.busyMinutes,day.taskMinutes],[150,0]);
    store.update(lateNight,{estimate:120});
    assert.equal(taskSlot(store.peek(lateNight)).last,first);
    assert.deepEqual((await list(late)).ids,[meeting]);
    store.update(meeting,{status:'done'});
    assert.equal(busyBetween(late).length,0);
    store.update(meeting,{status:'todo'});
    settings.set('cal.show.tasks',false);
    assert.equal(busyBetween(late).length,0);
  } finally {
    await store.destroy(ids);
    for (const [k,v] of before) settings.set(k,v);
  }
});

test('已排日曆的待辦在今日、對話與接下來只列一次，時區和移動後的日期即時生效', async () => {
  const { settings } = await import(root+'core/settings.mjs');
  const { tasksIn, groupsOf } = await import(root+'modules/tasks/scope.mjs');
  const { tasksOn, taskSlot } = await import(root+'core/agenda.mjs');
  const zone = settings.peek('cal.tz');
  const t = today(), next = addDays(t,1), later = addDays(t,3);
  const tag='計畫時段';
  const add = (title,extra) => store.create('task',{title,tags:[tag],...extra}).id;
  const read = (when,until) => runTool('list_tasks',{tag,when,until});
  const shown = scope => tasksIn({scope,tag}).map(x=>x.id).sort();
  const groups = scope => groupsOf({scope,tag}).flatMap(row=>row.items.map(t=>t.id)).sort();
  const ids = [];
  try {
    settings.set('cal.tz','Asia/Taipei');
    const time = add('讀書',{plannedAt:t+'T21:15:00+08:00'});
    const both = add('交作業',{due:later,dueTime:'17:30',plannedAt:t+'T11:00:00+08:00'});
    const tomorrow = add('早起',{plannedAt:t+'T17:00:00Z'});
    const invalid = add('問問看',{plannedAt:'時間不明'});
    ids.push(time,both,tomorrow,invalid);
    const now = await read('today');
    assert.deepEqual(now.ids,[both,time]);
    assert.match(now.message,/預定 今天 11:00，期限 .*17:30/);
    assert.match(now.message,/讀書（今天 21:15）/);
    assert.deepEqual(shown('today'),[time,both].sort());
    assert.deepEqual(shown('someday'),[invalid]);
    assert.deepEqual((await read('someday')).ids,[invalid]);
    assert.deepEqual((await read(next)).ids,[tomorrow]);
    assert.deepEqual((await read(t,later)).ids.sort(),[time,both,tomorrow].sort());
    assert.deepEqual(groups('today'),[time,both,tomorrow].sort());
    assert.deepEqual(groups('next'),[both,tomorrow].sort());
    assert.deepEqual(groups('all'),ids.slice().sort());
    settings.set('cal.tz','UTC');
    assert.equal(taskSlot(store.peek(tomorrow)).time,'17:00');
    assert.deepEqual((await read(next)).ids,[]);
    store.update(time,{plannedAt:next+'T04:30:00Z'});
    assert.deepEqual((await read(next)).ids,[time]);
    assert.deepEqual(shown('today'),[tomorrow,both].sort());
    assert.equal(tasksOn(next).plan.filter(t=>t.id===time).length,1);
    store.update(time,{plannedAt:null});
    assert.deepEqual(shown('someday'),[time,invalid].sort());
    store.update(both,{status:'done'});
    assert.deepEqual((await read('today')).ids,[tomorrow]);
  } finally {
    for(const id of ids) store.destroy(id);
    settings.set('cal.tz',zone);
  }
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

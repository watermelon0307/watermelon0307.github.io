// 查「今天的安排」用本機的日曆及待辦。跨午夜時期限與預定時段各用自己的日期。
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ||= { getItem:()=>null, setItem(){}, removeItem(){} };
globalThis.BroadcastChannel = undefined;
const root = '../../chizu/';
const { store,ready } = await import(root+'core/store.mjs');
const { settings } = await import(root+'core/settings.mjs');
const { addDays,today,atISO } = await import(root+'core/time.mjs');
const { isoToZoned } = await import(root+'cal/tz.mjs');
const { setRead,areaOf,setKind } = await import(root+'core/privacy.mjs');
const { runTool,tools } = await import(root+'core/registry.mjs');
const { allowedTools,personaOf } = await import(root+'ai/personas.mjs');
const { listRequest,readList } = await import(root+'ai/rules.mjs');
await import(root+'core/kinds.mjs');
for (const name of ['today','calendar','tasks']) await import(root+'modules/'+name+'/module.mjs');
await ready;
const plan = areaOf('plan'), date = today(), next = addDays(date,1), ids = [];
const ask = (when='today',extra={})=>runTool('daily_brief',{when},{source:'ai',local:true,...extra});
function add(kind,title,fields) {
  const item = store.create(kind,{title,...fields});
  ids.push(item.id);
  return item.id;
}
const event = (title,extra) => add('event',title,{startAt:atISO(next,'10:00'),endAt:atISO(next,'11:00'),...extra});
const task = (title,extra) => add('task',title,{due:next,...extra});
test.afterEach(()=>{
  store.remove(ids.splice(0));
  setRead(plan,'ask');
  for (const kind of ['event','task']) setKind(kind,true);
  settings.set('modules.off',[]);
  settings.set('perm.tool',{});
  settings.set('cal.tz',undefined);
});

test('只接完整問句，保留單一清單、帶時段、寫入、記帳和多行內容',async()=>{
  const todayWords = ['今天的安排','今天有什麼安排？','每日簡報','請給我今日簡報','今天有什麼事？列出日程和待辦',
    '晨间简报','今天还有哪些安排','Show me today’s events and tasks','daily briefing','今日の予定とタスクを教えて','오늘 일정과 할 일을 알려줘'];
  const nextWords = ['明天的安排','明天有什麼待辦和日程？','明日的行程與待辦','明天有哪些安排','帮我列出明天的行程和待办',
    'tomorrow’s briefing','Show me my tasks and events for tomorrow','明日の予定とやること','내일 일정과 할 일'];
  for(const [words,args] of [[todayWords,{}],[nextWords,{when:'tomorrow'}]]) {
    for(const s of words) {
      const p = readList(await listRequest(s));
      assert.deepEqual([p?.tool.name,p?.args],['daily_brief',args],s);
    }
  }
  for(const s of ['明天做簡報','新增今天的安排','明天下午有什麼安排？','明天有什麼事','今天有哪些待辦',
    '待辦：明天的安排','準備明日簡報','筆記：今日簡報','今天安排80元','明天的安排\n午餐 125 元',
    'pay for tomorrow’s briefing','明日の予定とタスクを追加','오늘 일정과 할 일 쓰기']) {
    assert.notEqual((await listRequest(s))?.name,'daily_brief',s);
  }
});

test('明天的活動和任務不混入今天的已逾期、完成、隱藏或已結束項目',async()=>{
  const meeting = event('社團活動'), due = task('還借閱證',{dueTime:'13:00'});
  task('舊作業',{due:addDays(date,-1)});
  task('交完了',{status:'done'});
  task('私密專案裡的事',{projectId:add('project','不公開',{secret:true})});
  event('過去的活動',{startAt:atISO(addDays(date,-1),'08:00'),endAt:atISO(addDays(date,-1),'09:00')});
  event('鎖定活動',{locked:true});
  event('取消的會議',{status:'cancelled'});
  event('完成的會議',{status:'done'});
  const r = await ask('tomorrow');
  assert.deepEqual(r.ids,[meeting,due]);
  assert.equal(r.undoId,null);
  assert.equal(r.open,'#/calendar/'+next);
  assert.deepEqual(r.data,{calendarDay:next,events:1,taskDay:next,tasks:1,late:0});
  assert.match(r.message,/10:00–11:00　社團活動/);
  assert.match(r.message,/到期 13:00　還借閱證/);
  assert.doesNotMatch(r.message,/舊作業|交完了|私密|鎖定|過去|取消|完成的/);
  const current = await ask();
  assert.match(current.message,/已逾期.*舊作業/);
  assert.doesNotMatch(current.message,/社團活動|還借閱證|過去/);
});

test('未開放的資料不報數量，不帶標題和編號，查不到不表示沒有安排',async()=>{
  const id = event('閱讀日'), action = task('買筆');
  setKind('task',false);
  const onlyEvents = await ask('tomorrow');
  assert.deepEqual(onlyEvents.ids,[id]);
  assert.deepEqual(onlyEvents.data,{calendarDay:next,events:1});
  assert.match(onlyEvents.message,/只列出已開放的日程/);
  assert.doesNotMatch(onlyEvents.message,/買筆|待辦/);
  assert.doesNotMatch((await ask()).message,/沒有剩下的安排/);
  setKind('task',true);
  settings.set('modules.off',['calendar']);
  const onlyTasks = await ask('tomorrow');
  assert.deepEqual(onlyTasks.ids,[action]);
  assert.deepEqual(onlyTasks.data,{taskDay:next,tasks:1,late:0});
  assert.match(onlyTasks.message,/只列出已開放的待辦/);
  assert.doesNotMatch(onlyTasks.message,/閱讀日|日程/);
  setKind('task',false);
  await assert.rejects(ask(),/沒有開放/);
  setRead(plan,'off');
  await assert.rejects(ask(),/沒有開放/);
});

test('保留單項工具的拒絕和逐次確認，角色及送出模型前也要走原有權限',async()=>{
  const id = event('書展'), action = task('買門票');
  settings.set('perm.tool',{list_events:'deny'});
  assert.deepEqual((await ask('tomorrow')).ids,[action]);
  settings.set('perm.tool',{list_tasks:'ask'});
  assert.deepEqual((await ask('tomorrow')).ids,[id]);
  settings.set('perm.tool',{});
  const limited = {tools:{mode:'pick',names:['daily_brief','list_tasks']}};
  assert.deepEqual((await ask('tomorrow',{allowsTool:t=>allowedTools(limited,[t]).length})).ids,[action]);
  const tool = tools.get('daily_brief');
  assert.deepEqual(allowedTools({...limited,scope:{mode:'pick',tags:['安全']}},[tool]),[]);
  assert.equal(allowedTools(personaOf('secretary'),[tool]).length,1);
  await assert.rejects(ask('tomorrow',{local:false,consent:async()=>false}),/沒有同意/);
  await assert.rejects(ask('tomorrow',{local:false,consent:async()=>{setRead(plan,'off');return true;}}),/沒有同意/);
});

test('日曆和本機不同天時，時段和期限兩者都看得到，每項僅列一次',async()=>{
  // 以當下的時刻選擇前一天或後一天，測試執行環境不必固定在某一時區。
  const zone = ['Pacific/Kiritimati','Pacific/Pago_Pago'].find(z=>isoToZoned(Date.now(),z).date!==date);
  assert.ok(zone);
  settings.set('cal.tz',zone);
  const day = isoToZoned(Date.now(),zone).date;
  const plannedAt = new Date().toISOString();
  const slot = task('整理草稿',{plannedAt,estimate:5,due:addDays(date,2)});
  const both = task('寄出草稿',{plannedAt,estimate:5,due:date,dueTime:'23:10'});
  const now = await ask();
  assert.equal(now.data.calendarDay,day);
  assert.equal(now.data.taskDay,date);
  assert.equal(now.data.tasks,2);
  assert.deepEqual(now.ids,[both,slot]);
  assert.match(now.message,/預定 .*到期 23:10　寄出草稿/);
  assert.ok(now.message.includes(zone) && now.message.includes(day) && now.message.includes(date));
  assert.equal(now.message.match(/寄出草稿/g).length,1);
});

test('滿版時段優先保留進行中和未結束的項目，再往前補足，全天另列',async()=>{
  const {timeline}=await import(root+'modules/today/day.mjs');
  const item=(hour,status)=>({
    event:{status},startAt:atISO(date,hour+':00'),endAt:atISO(date,hour+':45'),hour
  });
  const rows=[item('15'),item('11'),item('10'),item('14'),item('13'),item('12','done'),{allDay:true}];
  const at=(t,n=2)=>timeline(rows,n,Date.parse(atISO(date,t)));
  const h=r=>r.timed.map(o=>o.hour);
  assert.deepEqual(h(at('09:30')),['10','11']);
  assert.deepEqual(h(at('11:00')),['11','13']);
  assert.deepEqual(h(at('11:45')),['13','14']);
  assert.deepEqual(h(at('14:30',3)),['13','14','15']);
  assert.deepEqual(h(at('22:00')),['14','15']);
  assert.equal(at('11:45').more,4);
  assert.equal(at('11:45').all.length,1);
  assert.equal(at('11:45',8).more,0);
  assert.equal(rows[0].hour,'15');
});

test('長簡報按區顯示前六項和總數，未列出的記錄也不附加',async()=>{
  for(let i=0;i<8;i++) {
    event('報告'+i);
    task('任務'+i);
  }
  const r = await ask('tomorrow');
  assert.equal(r.data.events,8);
  assert.equal(r.data.tasks,8);
  assert.equal(r.ids.length,12);
  assert.equal(r.message.match(/只列出前 6 項。/g).length,2);
});

// 本機記憶體資料庫，沒有模型或帳號連線。
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ||= { getItem:()=>null, setItem(){}, removeItem(){} };
globalThis.BroadcastChannel = undefined;
const root = '../../chizu/';
const { store,ready } = await import(root+'core/store.mjs');
const { runTool,canLeave } = await import(root+'core/registry.mjs');
const { setRead,setKind,areaOf } = await import(root+'core/privacy.mjs');
const { today,atISO,addDays } = await import(root+'core/time.mjs');
const { settings } = await import(root+'core/settings.mjs');
const { source,agenda } = await import(root+'modules/today/day.mjs');
await import(root+'core/kinds.mjs');
for(const name of ['calendar','habits','tasks']) await import(root+'modules/'+name+'/module.mjs');
await ready;
const day = today(), other=addDays(day,1), plan=areaOf('plan');
const ask=(name,args={},extra={})=>runTool(name,args,{source:'ai',local:true,confirm:async()=>true,...extra});
const ids=[];
function make(kind,data){
  const o = store.create(kind,data);
  ids.push(o.id);
  return o;
}
function event(title,a,b,extra={}) {
  return make('event',{title,startAt:atISO(other,a),endAt:atISO(other,b),status:'scheduled',...extra});
}
test.afterEach(()=>{
  store.remove(ids.splice(0));
  for (const k of ['task','project','habit','event','calendar','session']) setKind(k,true);
  setRead(plan,'ask');
  setRead(areaOf('health'),'off');
  settings.set('modules.off',[]);
});

test('對話、畫面附加和簡報都遵守父層與資料種類的選擇',async()=>{
  const task = make('task',{title:'今天的事',due:day});
  const p = make('project',{title:'私密專案',secret:true});
  const parent = make('task',{title:'鎖定父項',locked:true,due:day});
  const child = make('task',{title:'子項不外傳',parentId:parent.id,due:day});
  const nested = make('task',{title:'孫項不外傳',parentId:child.id,due:day});
  const assigned = make('task',{title:'專案待辦',projectId:p.id,due:day});
  const group = make('calendar',{title:'隱藏圖層',secret:true});
  const meeting = event('早上開會','09:00','09:30');
  const hidden = event('私密會議','10:00','10:15',{calendarId:group.id});
  const locked = event('鎖定活動','10:30','10:55',{locked:true});
  assert.ok([child,nested,assigned,hidden,locked].every(x=>!canLeave(x)));
  assert.equal(agenda().tasks,1);
  assert.deepEqual((await ask('list_tasks')).ids,[task.id]);
  assert.deepEqual((await ask('list_tasks',{count:true})).data,{count:1});
  assert.deepEqual((await ask('list_events',{from:other})).ids,[meeting.id]);
  assert.equal(source().facts.待辦件數,1);
  setKind('task',false);
  assert.equal(agenda().tasks,1);
  assert.equal(source(),null);
  await assert.rejects(ask('list_tasks'),/沒有開放/);
  setKind('event',false);
  await assert.rejects(ask('list_events'),/沒有開放/);
  await assert.rejects(ask('find_free_time'),/沒有開放/);
  setKind('task',true);
  setRead(plan,'off');
  await assert.rejects(ask('list_tasks'),/沒有開放/);
  assert.ok((await runTool('list_tasks')).ids.includes(task.id));
});

test('行程重疊時私密標題不得從訊息、結構化結果或工具預覽送出',async()=>{
  const privateEvent=event('請保密','10:00','11:00',{secret:true});
  const group=make('calendar',{title:'家庭',locked:true});
  event('不該看到','10:00','11:00',{calendarId:group.id});
  const item=await ask('create_event',{title:'安排工作',date:other,start:'10:15',end:'10:45'});
  ids.push(...item.ids);
  assert.match(item.message,/其他安排/);
  assert.doesNotMatch(JSON.stringify(item),/請保密|不該看到/);
  assert.deepEqual(item.data.重疊,['其他安排','其他安排']);
  const existing = event('練琴','11:30','12:00');
  let preview;
  const changed=await ask('update_event',{id:existing.id,start:'10:05',end:'10:30'},{confirm:async info=>{preview=info.preview;return true;}});
  assert.doesNotMatch(JSON.stringify({preview,changed}),/請保密|不該看到/);
  await assert.rejects(ask('delete_event',{id:privateEvent.id}),/可用的項目/);
  assert.equal(!!store.peek(privateEvent.id).deletedAt,false);
});

test('查空檔只用開放的安排，拒絕讀取待辦後不使用預定時段',async()=>{
  const t=make('task',{title:'練習',plannedAt:atISO(other,'14:00'),estimate:60});
  const gap=()=>ask('find_free_time',{from:other,to:other,after:'14:00',before:'15:00',durationMin:60});
  assert.equal((await gap()).data.length,0);
  setKind('task',false);
  const part=await gap();
  assert.equal(part.data.length,1);
  assert.match(part.message,/只計入/);
  setKind('task',true);
  store.update(t.id,{locked:true});
  assert.equal((await gap()).data.length,1);
});

test('父待辦連動完成、刪除與拆解遇到私密項目，整批都不動',async()=>{
  const parent=make('task',{title:'整理'});
  const one=make('task',{title:'搬箱子',parentId:parent.id});
  const two=make('task',{title:'私人用品',parentId:parent.id,secret:true});
  for (const name of ['complete_task','delete_task']) {
    await assert.rejects(ask(name,{id:parent.id}),/可用的項目/);
    for (const task of [parent,one,two]) {
      assert.equal(store.peek(task.id).status,'todo');
      assert.equal(!!store.peek(task.id).deletedAt,false);
    }
  }
  await assert.rejects(ask('split_task',{id:two.id}),/可用的項目/);
  await assert.rejects(ask('update_task',{id:parent.id,title:'換標題'},{
    confirm:async()=>{setKind('task',false);return true;}
  }),/可用的項目/);
  assert.equal(store.peek(parent.id).title,'整理');
});

test('習慣清單和週報採用相同來源權限，不能藉自動打卡取得其他資料',async()=>{
  const standard=make('habit',{title:'閱讀',logs:{[day]:1}});
  const linked=make('habit',{title:'待辦連動',link:'tasks',logs:{[day]:2}});
  const healthy=make('habit',{title:'飲水連動',link:'water',logs:{[day]:726}});
  const hidden=make('habit',{title:'祕密習慣',secret:true,logs:{[day]:1}});
  const remote={local:false,grants:new Set(['plan'])};
  const list=()=>ask('list_habits',{},remote);
  assert.deepEqual(new Set((await list()).ids),new Set([standard.id,linked.id]));
  setKind('task',false);
  assert.deepEqual((await list()).ids,[standard.id]);
  const report=await ask('habit_report',{range:'week'},remote);
  assert.equal(report.data.ok,1);
  assert.doesNotMatch(JSON.stringify(report),/祕密習慣|連動|726/);
  setKind('task',true);
  make('task',{title:'私密封存',secret:true});
  assert.deepEqual((await list()).ids,[standard.id]);
  setRead(areaOf('health'),'ask');
  assert.ok(!(await list()).ids.includes(healthy.id));
  remote.grants.add('health');
  assert.ok((await list()).ids.includes(healthy.id));
  await assert.rejects(ask('log_habit',{id:hidden.id}),/可用的習慣/);
  setKind('habit',false);
  await assert.rejects(list(),/沒有開放/);
  await assert.rejects(ask('habit_report'),/沒有開放/);
});

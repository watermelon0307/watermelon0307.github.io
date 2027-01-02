// Exercise the compiled app gate and day-reader code with deterministic timers
// and no provider, filesystem writes or authentication.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
function section(a,b){
  const from=src.indexOf(a),to=src.indexOf(b,from);
  assert.ok(from>=0&&to>from);
  return src.slice(from,to);
}
const timers=new Map();
let serial=0;
const api=vm.createContext({
  AbortController,DOMException,E7:new WeakMap(),
  setTimeout(fn,ms){timers.set(++serial,{fn,ms});return serial;},
  clearTimeout(id){timers.delete(id);},
  Ye:day=>day, zA:(_,id)=>({id,data:{}}),st:JSON.parse
});
vm.runInContext(section('const ywGate =','// A conversation can have more than one provider')+
  section('function Go(e) {','const ywKinOff =')+
  section('function ywSessionOwner(){','\n}')+'\n}\n'+
  section('function ywBurstCurrent(e) {','function ywBurstWaiting(')+
  section('const VZ = new WeakMap();','function BNA(')+';globalThis.gate=ywGate;globalThis.isPriority=ywPri;',api);
const {gate,Wo}=api;
const service='local-one', other='local-two';
for(let n=0;n<4;n++)await gate.enter(service,true);
const deferred=new AbortController();
const parked=gate.enter(service,false,deferred.signal);
assert.equal(gate.q[service].length,1);
await gate.enter(other,false);
gate.leave(other);
assert.equal(gate.n[other],undefined);

const rows=new Map(),writes=[],starts=[],jobs=[];
const app={
  db:{
    get(sql,date,id){return rows.has(id)?{data:rows.get(id)}:undefined;},
    run(sql,date,id,value){writes.push(id);rows.set(id,value);},
    tx:fn=>fn()
  },bus:{publish(){}}
};
api.QNA=async(_,id,day,date,job)=>{
  jobs.push(job);
  await gate.enter(service,false,job.ctrl.signal,job.queue);
  try {
    starts.push(id);
    return [{time:'12:00',activity:id}];
  } finally {gate.leave(service);}
};
const day='2026-12-15';
const reader=new AbortController();
const first=Wo(app,'actor-a',day,{signal:reader.signal});
assert.equal(gate.q[service].length,2);
assert.equal(starts.length,0);
const joined=Wo(app,'actor-a',day,{live:true});
assert.equal(gate.q[service].length,1);
reader.abort();
await assert.rejects(first,{name:'AbortError'});
assert.equal((await joined)[0].activity,'actor-a');
assert.equal(jobs[0].ctrl.signal.aborted,false);
assert.equal(jobs[0].queue.wake,undefined);
assert.deepEqual(starts,['actor-a']);
assert.deepEqual(writes,['actor-a']);
assert.equal(gate.n[service],4);

const cached=await Wo(app,'actor-a',day,{live:true});
assert.equal(cached[0].activity,'actor-a');
assert.equal(jobs.length,1);
await Wo(app,'actor-b',day,{live:true});
assert.deepEqual(starts,['actor-a','actor-b']);
assert.equal(gate.q[service].length,1);
const abandoned=new AbortController();
const unused=Wo(app,'actor-c',day,{signal:abandoned.signal});
assert.equal(gate.q[service].length,2);
abandoned.abort();
await assert.rejects(unused,{name:'AbortError'});
assert.equal(gate.q[service].length,1);
assert.equal(jobs.at(-1).queue.wake,undefined);
assert.deepEqual(writes,['actor-a','actor-b']);

// A just-freed slot belongs to the oldest waiter, including in this same task.
gate.leave(service);
const last=gate.enter(service,false);
assert.equal(gate.n[service],4);
assert.equal(gate.q[service].length,1);
await parked;
gate.leave(service);
await last;
assert.equal(gate.n[service],4);
assert.equal(gate.q[service],undefined);
assert.equal(timers.size,0);

const ticket={live:false};
const aged=gate.enter(service,false,null,ticket);
const [{fn,ms}]=timers.values();
assert.equal(ms,15000);
fn();
await aged;
assert.equal(gate.n[service],5);
assert.equal(ticket.wake,undefined);
assert.equal(timers.size,0);
for(let n=0;n<5;n++)gate.leave(service);
assert.deepEqual(Object.keys(gate.n),[]);
assert.deepEqual(Object.keys(gate.q),[]);
assert.equal(api.isPriority({purpose:'task'}),false);
assert.equal(api.isPriority({purpose:'chat'}),true);
const late=Wo(app,'actor-after-reset',day,{live:true});
api.UhA(app);
await assert.rejects(late,{scheduleStatus:409});
assert.equal(rows.has('actor-after-reset'),false);
api.ywLock={writable:()=>false};
await assert.rejects(Wo(app,'actor-read-only',day,{live:true}),{scheduleStatus:409});
assert.equal(rows.has('actor-read-only'),false);
assert.deepEqual(writes,['actor-a','actor-b']);
assert.equal(timers.size,0);
console.log('✓ day requests share a single reservation, retain cancellation, check the writable save and release their queue');

// ── L3（2026-12-17）：「TA 現在在做什麼」只有一個來源 ──
// /inner（CyA）的 schedule、/schedule 的 now、主畫面 peek 的 sim 都從同一份存好的行程和生活模擬來，切出真的函式在 vm 裡跑。
{
  function fnSrc(name){
    const m=new RegExp('\\n(async )?function '+name.replace(/\$/g,'\\$')+'\\(').exec(src);
    assert.ok(m,'找不到 function '+name);
    const from=m.index+1, to=src.indexOf('\n}',from);
    return src.slice(from,to+2);
  }
  function constLine(head){
    const from=src.indexOf(head);
    assert.ok(from>=0,'找不到 '+head);
    return src.slice(from,src.indexOf('\n',from));
  }
  const names=['ywScheduleWall','ywScheduleParts','ywScheduleMinute','ywScheduleDay',
    'Fs','Ye','Bg','p7','fg','gJ','ES','lJ','WhA','FF','ywDayRaw','ywDayRows','ywDayPublic','ywDayError','ywDayRevision','ywDayGuard',
    'ywSchedView','ywNowSched','ywNowSchedSafe','ywNowSim','hAA','bn','CyA',
    'ywThoughtCandidates','ywRecallRows','ywReadLocalMemories','pc'];
  const NOW=new Date(2026,11,17,10,30), TODAY='2026-12-17', T=NOW.getTime();
  const daily=new Map(), inner=new Map();
  let allowed=true, engine=true, woCalls=0;
  const box=vm.createContext({
    console,Intl,Date,Number,String,JSON,Math,Array,Object,Set,Map,
    Lo:{createHash:()=>({update:(s)=>({digest:()=>'h'+String(s).length})})},
    st:(s,d)=>{try{return JSON.parse(s);}catch{return d;}},
    zA:(_,id)=>id==='gone' ? null : {id,name:'測試',kind:'custom',data:{}},
    ba:()=>allowed,uS:()=>undefined,
    // Read the same source filters as /inner, even for a stored thought
    // whose underlying memory is no longer available in this profile.
    ywMP:()=>({longTerm:false}),
    hc:(ch)=>ch.kind!=='npc',
    Hm:(_,id)=>inner.get(id) ?? null,
    _m:(s)=>s ? JSON.parse(s) : null,
    // vS：存著的 life 讀不懂時補一份新的（休息、時間是現在）——跟真的一樣，用來確認不會把它當成「此刻」
    vS:(raw,now)=>({life:raw.life && typeof raw.life.doing==='string' && Number.isFinite(raw.life.steppedAt) ? raw.life : {doing:'rest',steppedAt:now}}),
    Wo:async()=>{woCalls++;return [];},
    RS:async()=>null,
    jn:()=>engine ? {w:{doc:{life:{doing:'walk',energy:5,needs:{}},dreams:[],interests:[],goals:[],artifacts:[],lifeLog:[],thoughts:{fleeting:[{source:'activity',text:'散步'}],lingering:[{source:'memory',sourceId:'private',text:'已關閉'},{source:'hook',sourceId:'gone',text:'已移除'}]},preoccupations:[],awareness:{current:null},self:[]},
      now:T,t:{life:{actions:{walk:{label:'散步',emoji:''}},energyMax:10,needMax:1},interests:{},dream:{}},ch:{id:'a',data:{}},sleep:()=>({presence:'free'})}} : null,
    Dg:()=>TODAY, LS:()=>[], Ym:[], Tm:()=>false, n$:()=>false, _F:'夢', TwA:'',
  });
  vm.runInContext(names.map(fnSrc).join('\n')+'\n'+constLine('const y3 = ')+ '\n'+constLine('const ywNowSimMaxMs')+'\n'+constLine('const nZ = ')+
    '\nglobalThis.out={ywSchedView,ywNowSched,ywNowSim,CyA};',box);
  const {ywSchedView,ywNowSched,ywNowSim,CyA}=box.out;
  const tuning={inner:{life:{actions:{walk:{label:'散步',emoji:'🚶'},rest:{label:'休息',emoji:''}}}}};
  const app={
    now:()=>new Date(NOW),
    db:{get:(sql,date,id)=>daily.has(id+'|'+date) ? {data:daily.get(id+'|'+date)} : undefined},
    llm:{get:()=>({name:'mock'})},
    data:{tuning}
  };
  const ch=(id)=>({id,name:'測試',kind:'custom',data:{}});
  const lock=()=>allowed ? null : '到「朋友」就能看 TA 的行程';
  daily.set('a|'+TODAY,JSON.stringify([
    {time:'07:00',activity:'起床',place:'家'},
    {time:'09:00',activity:'上班',place:'工作室',busy:true},
    {time:'12:00',activity:'午餐',place:''}
  ]));
  // 1. /schedule 的 now 那一段＝ywNowSched＝CyA 的 schedule
  const view=await ywSchedView(app,'a',lock,'',null,{peek:true});
  const row=view.today.find(r=>r.time===view.now);
  assert.equal(view.now,'09:00');
  assert.equal(view.resting,false);
  const want={time:row.time,activity:row.activity,place:row.place,busy:row.busy};
  assert.deepEqual({...ywNowSched(app,ch('a'))},want);
  assert.deepEqual({...(await CyA(app,'a')).schedule},want);
  assert.equal((await CyA(app,'a')).now.label,'散步');
  assert.deepEqual({...(await CyA(app,'a')).thoughts},{count:1,onMind:false});
  engine=false;
  assert.deepEqual({...(await CyA(app,'a')).schedule},want,'內心生活沒開也照樣給行程');
  assert.equal((await CyA(app,'a')).now,null);
  engine=true;
  assert.equal(woCalls,0,'peek 不替 TA 排行程');
  // 2. 關係還沒到（/schedule locked）：三個地方都沒有
  allowed=false;
  const locked=await ywSchedView(app,'a',lock,'',null,{peek:true});
  assert.ok(locked.locked); assert.equal(locked.now,null); assert.equal(locked.resting,null); assert.equal(locked.sim,null);
  assert.equal(ywNowSched(app,ch('a')),null);
  assert.equal((await CyA(app,'a')).schedule,null);
  allowed=true;
  // 3. 今天沒有行程：null（不排）
  assert.equal(ywNowSched(app,ch('b')),null);
  assert.equal((await ywSchedView(app,'b',lock,'',null,{peek:true})).now,null);
  assert.equal(woCalls,0);
  // 4. 生活模擬的「此刻」（只讀）：10 分鐘前算的 → 散步；超過 2 小時沒算 → 沒有；存的讀不懂（被補成新的）→ 沒有；情緒引擎關了 → 沒有
  const life=(at,doing='walk')=>JSON.stringify({life:{doing,steppedAt:at,energy:5,needs:{}}});
  inner.set('a',life(T-10*60000));
  assert.deepEqual({...ywNowSim(app,ch('a'))},{action:'walk',label:'散步',emoji:'🚶',at:T-10*60000});
  assert.deepEqual({...(await ywSchedView(app,'a',lock,'',null,{peek:true})).sim},{action:'walk',label:'散步',emoji:'🚶',at:T-10*60000});
  inner.set('a',life(T-3*3600000));
  assert.equal(ywNowSim(app,ch('a')),null);
  inner.set('a',JSON.stringify({life:{broken:true}}));
  assert.equal(ywNowSim(app,ch('a')),null);
  inner.set('a',life(T-60000));
  assert.equal(ywNowSim(app,{...ch('a'),kind:'npc'}),null);
  inner.delete('a');
  assert.equal(ywNowSim(app,ch('a')),null);
  console.log('✓ L3: /inner schedule, /schedule now and the home peek sim read one stored source and stay hidden when locked or stale');
}

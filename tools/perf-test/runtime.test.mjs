// Test the actual bundled runtime against a deliberately slow storage sink.
import assert from 'node:assert/strict';
import {getEventListeners} from 'node:events';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const js = readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
function section(a,b) {
  const i=js.indexOf(a), j=js.indexOf(b,i);
  assert.ok(i>=0 && j>i,a);
  return js.slice(i,j);
}
const writes=[], warnings=[], timers=new Set();
let version=0, liveNotice=null;
class Database {
  export(){ return Uint8Array.of(version%256); }
  create_function(){}
  close(){}
}
const ctx=vm.createContext({
  window:Object.assign(new EventTarget(),{setTimeout(fn){
    // A fired timeout removes itself from the browser's timer queue.
    const fire=()=>{ if(timers.delete(fire)) fn(); };
    timers.add(fire);
    return fire;
  }}),
  clearTimeout:fn=>timers.delete(fn),
  performance,AbortController,DOMException,zs:new Map(),
  nm:new Map(),ywSessionOwner:()=>'storage-fixture',
  document:{getElementById(id){return liveNotice?.id===id?liveNotice:null;}},
  ywBanner(text,actions){
    warnings.push(text);
    return liveNotice={actions,remove(){liveNotice=null;}};
  },
  AS(key,bytes){return new Promise(resolve=>writes.push({key,bytes,resolve}));}
});
vm.runInContext(section('let ywFileEpoch=0;', 'function ywMediaFailure(')+
  section('const ywServiceWork=', 'class LdA {')+
  section('let _y = null;','var tk = { exports: {} }')+
  section('function ywWriteWarning()', 'const ywWhyName')+
  section('const ywScopes =',', ywOn = (c) =>')+
  ';globalThis.runtime={ywWatchService,ywMediaWrites,epoch:()=>ywFileEpoch,FIA,ywReg,ywUnreg,ywStopConversation,bD,bz,ywAutoSave,NIA}',ctx);
const {FIA,ywReg,ywUnreg,ywStopConversation,bD,bz,ywAutoSave,NIA}=ctx.runtime;
NIA({Database});
const db=new FIA('chat');
const exitListeners=()=>getEventListeners(ctx.window,'beforeunload').length;
assert.equal(exitListeners(),0,'clean pages stay eligible for the back cache');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
for (version=1;version<=10000;version++) {
  db.dirty();
  ywAutoSave();
}
assert.equal(writes.length,1);
assert.equal(exitListeners(),1,'the pending edits share a single navigation listener');
assert.equal(timers.size,0);
version=10000;
writes[0].resolve(true);
await tick();
assert.equal(writes.length,2);
assert.equal(writes[1].bytes[0],10000%256);
const explicit=bD();
writes[1].resolve(true);
await explicit;
assert.equal(db.pendingSave,null);
assert.equal(exitListeners(),0,'committed pages release the listener');
for(let i=0;i<10;++i) {
  const idle=bD();
  assert.equal(writes.length,2,'confirmed clean copies are not written again');
  await idle;
}
db.dirty();ywAutoSave();
version++; db.dirty();
const barrier=bD();
assert.equal(writes.length,4);
assert.equal(writes[3].bytes[0],version%256);
writes[2].resolve(false);
await tick();
assert.ok(db.pendingSave);
writes[3].resolve(true);
await barrier;
assert.equal(warnings.length,0);
db.dirty();
const failed=bD();
writes.at(-1).resolve(false);
await assert.rejects(failed,/本機存檔/);
assert.equal(db.changed,true);
assert.equal(warnings.length,1);
assert.equal(exitListeners(),1,'a failed write still has unsaved data');
assert.match(warnings[0],/本機存檔失敗/);
assert.equal(liveNotice.id,'yw-write-failure');
assert.deepEqual(Array.from(liveNotice.actions,row=>row[0]),['匯出備份','重試儲存']);
assert.equal(writes.length,5);
const retry=bD();
writes.at(-1).resolve(true);
await retry;
assert.equal(db.changed,false);
assert.equal(db.saveFailed,false);
assert.equal(exitListeners(),0,'an acknowledged retry ends the watch');
assert.equal(liveNotice,null,'only a successful retry clears the warning');
const restored=ctx.zs.get(db.key);
assert.equal(restored,writes.at(-1).bytes);
ctx.zs.set(db.key,restored.slice());
const refetch=bD();
assert.equal(writes.length,7,'replacement of the backing file invalidates the saved copy');
writes.at(-1).resolve(undefined);
await refetch;
const unconfirmed=bD();
assert.equal(writes.length,8,'a missing acknowledgement must not be treated as a successful store');
writes.at(-1).resolve(true);
await unconfirmed;
// A write during a pending IndexedDB copy keeps its own deadline and can
// absorb a second change. A timer that has already fired still drains at once.
db.dirty();ywAutoSave();
version++;db.dirty();
const next=db.timer;
assert.ok(timers.has(next));
writes.at(-1).resolve(true);
await tick();
assert.equal(writes.length,9);
assert.equal(db.timer,next);
version++;db.dirty();
assert.equal(timers.size,1);
next();
assert.equal(writes.length,10);
assert.equal(writes.at(-1).bytes[0],version%256);
version++;db.dirty();db.timer();
assert.equal(timers.size,0);
assert.equal(writes.length,10);
writes.at(-1).resolve(true);
await tick();
assert.equal(writes.length,11);
assert.equal(writes.at(-1).bytes[0],version%256);
writes.at(-1).resolve(true);
await bD();
assert.equal(db.changed,false);
// No acknowledgement after a failure is not a successful retry.
db.dirty();
const blocked=bD();
writes.at(-1).resolve(false);
await assert.rejects(blocked,/本機存檔/);
const pending=bD();
writes.at(-1).resolve(undefined);
await pending;
assert.equal(db.saveFailed,true);
assert.equal(liveNotice.id,'yw-write-failure');
const confirmed=bD();
writes.at(-1).resolve(true);
await confirmed;
assert.equal(liveNotice,null);
assert.equal(writes.length,14);
// Leaving during a slow automatic write must submit the newer snapshot
// immediately, without requesting a confirmation or blocking navigation.
db.dirty();ywAutoSave();
version++;db.dirty();ywAutoSave();
assert.equal(writes.length,15);
const leave=new Event('beforeunload',{cancelable:true});
assert.equal(ctx.window.dispatchEvent(leave),true);
assert.equal(leave.defaultPrevented,false);
assert.equal(writes.length,16);
assert.equal(writes.at(-1).bytes[0],version%256);
writes.at(-2).resolve(true);
await tick();
assert.equal(exitListeners(),1,'an older commit cannot detach the newer listener');
writes.at(-1).resolve(true);
await tick();
assert.equal(exitListeners(),0);
assert.equal(timers.size,0);
// Run the real restore pause. Older async work must no longer have
// permission to commit, even if it predates a pending SQLite snapshot.
let mediaCancelled=0, clientStopped=0;
const connection=new AbortController();
const probe=ctx.runtime.ywWatchService('provider','fixture',connection.signal);
ctx.nm.set('service',{client:{stop(){++clientStopped;}}});
ctx.runtime.ywMediaWrites.add(()=>mediaCancelled++);
const epoch=ctx.runtime.epoch();
assert.equal(probe.current(),true);
assert.equal(getEventListeners(connection.signal,'abort').length,1);
db.dirty();ywAutoSave();db.dirty();
assert.equal(exitListeners(),1);
bz();
assert.equal(exitListeners(),0,'restore stops the navigation writer');
ctx.window.dispatchEvent(new Event('beforeunload'));
assert.equal(writes.length,17,'leaving cannot submit an obsolete copy during restore');
assert.equal(ctx.runtime.epoch(),epoch+1);
assert.equal(mediaCancelled,1);
assert.equal(clientStopped,1);
assert.equal(ctx.nm.size,0);
assert.equal(probe.signal.aborted,true);
assert.throws(()=>probe.check(),{name:'AbortError'});
probe.done();
assert.equal(getEventListeners(connection.signal,'abort').length,0);
writes.at(-1).resolve(true);
await tick();
assert.equal(writes.length,17);
assert.equal(timers.size,0);
assert.equal(exitListeners(),0);
const parent=new AbortController();
const active=['first','second',undefined,'first'].map(id=>ywReg(parent.signal,id));
assert.equal(ywStopConversation(undefined),0);
assert.equal(ywStopConversation('first'),2);
assert.equal(ywStopConversation('first'),0);
assert.deepEqual(active.map(a=>a.signal.aborted),[true,false,false,true]);
active.forEach(ywUnreg);
assert.equal(getEventListeners(parent.signal,'abort').length,0);
assert.equal(ctx.__ywGen.size,0);
parent.abort();
assert.equal(active[1].signal.aborted,false);
console.log('✓ 10,000 次寫入合併、離頁補寫與監聽釋放、強制提交、失敗重試、還原停寫、附件和連線中止、對話取消與事件釋放');

{
  let mode="daily";
  const plan=vm.runInNewContext(section("function ywReplyPlan(","async function Ul(") + "ywReplyPlan", {YWLen:{get:()=>mode}});
  const test=(n=120, settings={}, restricted=false, official=true)=>plan({ywSrc:{official}},settings,{historyMessages:n},restricted);
  const budgets=[];
  for(mode of ["minimal","daily","detailed","immersive","story","novel"]) {
    const {history,chars,id}=test();
    assert.equal(id,mode);
    budgets.push([history,chars]);
  }
  assert.deepEqual(budgets,[[16,180],[32,320],[48,460],[64,540],[96,630],[120,720]]);
  mode="minimal";
  assert.equal(test(18,{contextSize:54}).history,54);
  assert.equal(test(8).history,8);
  assert.equal(test(40,{},true).history,40);
  assert.equal(test(40,{},false,false).id,undefined);
  assert.equal(test(40,{},false,false).history,40);
  mode="__proto__";
  assert.equal(test(40).id,undefined);
  console.log("✓ 官方六檔的歷史與補充召回預算、角色限制和明確設定");
}
{
  const pending=[], joins=[], values=[];
  const readScope=vm.runInNewContext(section('function ywLocalReads(', 'function lKA(')+'ywLocalReads',
    {window:{WarmthFluid:{note:k=>values.push(k),read:hit=>joins.push(hit)}},performance,Request,rKA:'https://example.invalid'});
  const backend={fetch(req){return new Promise((ok,no)=>pending.push({req,ok,no}));}};
  const read=readScope(backend),path='/api/conversations/abc/messages?limit=60';
  const a=read(path,{},'GET');
  const b=read(path,{headers:{'Content-Type':'application/json'}},'GET');
  const c=read(path,{},'GET');
  assert.equal(pending.length,1);
  pending[0].ok(Response.json({text:'三份獨立的 body'}));
  for (const r of [a,b,c]) assert.equal((await (await r).json()).text,'三份獨立的 body');
  assert.deepEqual(joins,[false,true,true]);
  assert.deepEqual(values,['api','inbox']);
  const first=read(path,{},'GET');
  const write=read(path,{method:'POST'},'POST');
  const after=read(path,{},'GET');
  assert.equal(pending.length,4);
  pending[1].ok(new Response('old'));
  await first;
  const also=read(path,{},'GET');
  assert.equal(pending.length,4);
  pending[2].ok(new Response('saved'));pending[3].ok(new Response('new'));
  assert.equal(await (await write).text(),'saved');
  assert.equal(await (await after).text(),'new');
  assert.equal(await (await also).text(),'new');
  const controller=new AbortController();
  for (const [k,init] of [[path,{signal:controller.signal}],[path,{headers:{Authorization:'test'}}],
      [path,{cache:'reload'}],['/api/events',{}],['/api/angel/dm/person',{}],['/api/settings/voice',{}]]) {
    const count=pending.length;
    const responses=[read(k,init,'GET'),read(k,init,'GET')];
    assert.equal(pending.length,count+2);
    pending.slice(count).forEach(x=>x.ok(new Response('ok')));
    await Promise.all(responses);
  }
  const old=read(path,{},'GET'), next=readScope(backend)(path,{},'GET');
  pending.at(-2).no(new Error('offline'));
  pending.at(-1).ok(new Response('next'));
  await assert.rejects(old,/offline/);
  assert.equal(await (await next).text(),'next');
  const retry=read(path,{},'GET');
  pending.at(-1).ok(new Response('retry'));
  assert.equal(await (await retry).text(),'retry');
  console.log('✓ 唯讀併發去重、獨立讀取、寫入失效、取消隔離、帳號切換、失敗釋放');
}
{
  const window={addEventListener(){},dispatchEvent(){}};
  vm.runInNewContext(readFileSync(new URL('../../os/fluid.js',import.meta.url),'utf8'), {
    window,matchMedia:()=>({matches:false}),navigator:{},localStorage:{getItem:()=>'{"mode":"fast"}'},
    document:{documentElement:{toggleAttribute(){}},addEventListener(){}},performance,CustomEvent
  });
  const f=window.WarmthFluid;
  assert.equal(f.config.mode,'fast');
  f.read(false); f.read(true);
  for(let i=0;i<500;i++) f.note('inbox',i);
  f.note('sensitive/path',123);
  assert.equal(f.snapshot().reads,2);
  assert.equal(f.snapshot().merged,1);
  assert.equal(f.snapshot().inbox.n,240);
  assert.equal(f.snapshot()['sensitive/path'],undefined);
  console.log('✓ 取樣在現有偏好下啟動，維持容量上限且不留任意路徑');
}
{
  const src=readFileSync(new URL('../../os/bridge.js',import.meta.url),'utf8');
  const top=new EventTarget(), frame=new EventTarget();
  const subs=new Set();
  const scope=vm.runInNewContext(src.slice(src.indexOf('  const external = new Set()'),src.indexOf('  // The outer window owns'))+
    ';({bindHost,listenHost})',{TOP:top,window:frame});
  let reactions=0;
  const off=scope.bindHost(()=>{const f=()=>reactions++;subs.add(f);return ()=>subs.delete(f);});
  const remove=scope.listenHost('balance',()=>reactions++);
  const emit=()=>{for(const f of subs) f(); top.dispatchEvent(new Event('balance'));};
  emit();
  assert.equal(reactions,2);
  frame.dispatchEvent(new Event('pagehide'));
  assert.equal(getEventListeners(top,'balance').length,0);
  assert.equal(subs.size,0);
  const resume=()=>frame.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}));
  resume(); resume(); emit();
  assert.equal(reactions,4);
  frame.dispatchEvent(new Event('wos:discard'));
  frame.dispatchEvent(new Event('pagehide'));
  emit();
  assert.equal(reactions,4);
  assert.equal(subs.size,0);
  off();remove();resume();emit();
  assert.equal(reactions,4);
  console.log('✓ 外層事件、身分及即時訂閱在卸載後停止，上一頁快取恢復時只接回一次');
}

{
  // Isolated browser APIs for unsupported features, redaction and lifecycle.
  const listeners=new Map(), observers=new Set();
  class Observer {
    static supportedEntryTypes=['event','long-animation-frame','longtask'];
    constructor(emit){ this.emit=entries=>emit({getEntries:()=>entries}); }
    observe(opts){ this.type=opts.type; observers.add(this); }
    disconnect(){ observers.delete(this); }
  }
  const emit=(type,entries)=>{for(const o of observers) if (o.type===type) o.emit(entries);};
  const document={hidden:false,documentElement:{toggleAttribute(){}},addEventListener(){}};
  const window={document,PerformanceObserver:Observer,dispatchEvent(){},addEventListener(name,fn){
    if (!listeners.has(name)) listeners.set(name,[]);
    listeners.get(name).push(fn);
  }};
  const fire=name=>listeners.get(name)?.forEach(fn=>fn());
  vm.runInNewContext(readFileSync(new URL('../../os/fluid.js',import.meta.url),'utf8'),{
    window,document,performance,PerformanceObserver:Observer,URL,location:{origin:'https://warmth.test'},
    matchMedia:()=>({matches:false}),navigator:{},localStorage:{getItem:()=>null},CustomEvent
  });
  assert.equal(observers.size,3);
  fire('pageshow');
  assert.equal(observers.size,3);
  const engine=window.WarmthFluid;
  const entry={interactionId:4,name:'click',duration:83,target:{textContent:'sensitive'}};
  emit('event',[entry,{...entry,duration:105},{...entry,duration:90},{...entry,interactionId:0,duration:300}]);
  const child=engine.observeInput({document,PerformanceObserver:Observer,location:{pathname:'/os/Settings.dc.html'}});
  assert.equal(observers.size,4);
  emit('event',[{...entry,duration:88}]);
  child();
  assert.equal(observers.size,3);
  const summary=engine.snapshot();
  assert.equal(summary.interaction.n,2);
  assert.equal(summary.recent.filter(r=>r.kind==='interaction').length,2);
  assert.equal(summary.interaction.p95,105);
  assert.equal(summary.recent[0].label,'Settings · click');
  document.hidden=true;
  emit('event',[{...entry,interactionId:5,duration:2000}]);
  assert.equal(engine.snapshot().interaction.n,2);
  document.hidden=false;
  const src=sourceURL=>({duration:78,sourceURL,sourceCharPosition:81,sourceFunctionName:'sensitive'});
  emit('long-animation-frame',[
    {duration:131,scripts:[src('https://warmth.test/os/chat-ops.js?secret=sensitive')]},
    {duration:82,scripts:[src('https://sensitive.test/os/bridge.js')]},
    {duration:162,scripts:[src('https://warmth.test/sensitive.js')]}
  ]);
  engine.localCall('GET','/api/conversations/sensitive/messages?password=sensitive',52);
  engine.localCall('GET','/api/sensitive',97);
  engine.localCall('sensitive','/api/characters',553);
  engine.taskTime('queue','sensitive',3,108);
  engine.taskTime('job','embedding',2,146);
  const list=engine.snapshot().recent;
  assert.deepEqual(Array.from(list.slice(0,6),e=>e.label),[
    'P2 · embedding','P3','GET /api/conversations/*/messages','','','chat-ops.js @81'
  ]);
  assert.equal(list[5].extra,78);
  list[0].label='sensitive';
  assert.doesNotMatch(JSON.stringify(engine.snapshot()),/sensitive|password|secret/);
  for(let i=1;i<=500;i++) emit('event',[{...entry,interactionId:10+i}]);
  assert.equal(engine.snapshot().recent.length,48);
  assert.equal(engine.snapshot().interaction.n,240);
  fire('pagehide');
  assert.equal(observers.size,0);
  fire('pageshow');
  assert.equal(observers.size,3);
  fire('pagehide');
  assert.equal(observers.size,0);
  console.log('✓ 互動以文件和識別碼分組，慢幀、路由與任務移除私密欄位，取樣有上限且卸載後移除');
}

{
  const pending=[];
  let refreshes=0;
  const handle=vm.runInNewContext('let Hv=null;'+section('function Zq()', 'function KsA(')+'UjA',{
    window:{setTimeout(fn){pending.push(fn);return pending.length;}},
    _A:{refreshLists(){refreshes++;}}
  });
  const message={kind:'text'};
  handle({type:'message',generation:'g',message});
  pending.shift()();
  for(let i=0;i<100;i++)handle({type:'message_update',generation:'g',message});
  assert.equal(pending.length,0,'intermediate SQL checkpoints must not reload the inbox');
  for(const event of [
    {type:'message_update',message},
    {type:'message_update',generation:'g',message:{kind:'text',meta:{edited:true}}},
    {type:'message_update',generation:'g',message:{kind:'text',meta:{recalled:true}}},
    {type:'message_update',generation:'g',message:{kind:'voice'}},
    {type:'messages_removed'}
  ]) {
    handle(event);
    handle(event);
    assert.equal(pending.length,1);
    pending.shift()();
  }
  assert.equal(refreshes,6);
  console.log('✓ 串流中間存檔不重讀清單，首則、結尾、編輯、撤回、語音及刪除仍更新');
}

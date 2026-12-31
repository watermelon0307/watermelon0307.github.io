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
vm.runInContext(section('const ywSpeechCache=', 'async function ywReadProfile(')+
  section('let ywActiveTerms', 'function ywTermsAllowed(')+
  section('let ywFileEpoch=0;', 'function ywMediaFailure(')+
  section('const ywServiceWork=', 'class LdA {')+
  section('let _y = null;','var tk = { exports: {} }')+
  section('function ywInboxPage(', 'async function ywPrepareInbox(')+
  section('function ywWriteWarning()', 'const ywWhyName')+
  section('const ywScopes =',', ywOn = (c) =>')+
  ';globalThis.runtime={ywSpeechCache,ywWatchService,ywMediaWrites,epoch:()=>ywFileEpoch,FIA,ywReg,ywUnreg,ywStopConversation,bD,bz,ywAutoSave,NIA}',ctx);
const {ywSpeechCache,FIA,ywReg,ywUnreg,ywStopConversation,bD,bz,ywAutoSave,NIA}=ctx.runtime;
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
// Only regenerable clips are in this index. A restore pause invalidates
// outstanding reads, but shouldn't make a still-durable file look absent.
const clip='/data/tts/'+'a'.repeat(40)+'.mp3';
assert.ok(ywSpeechCache.generated(clip));
assert.ok(ywSpeechCache.generated(clip.replace('.mp3','.al.json')));
assert.ok(!ywSpeechCache.generated(clip.replace('.mp3','.json')));
assert.ok(!ywSpeechCache.generated('/data/tts/subtitles.al.json'));
assert.ok(!ywSpeechCache.generated('/data/tts/voice-note.mp3'));
assert.ok(!ywSpeechCache.generated('/data/uploads/'+clip.split('/').at(-1)));
// A profile retry gets its own clip index. The batch reader must not use
// a global "data" binding or make clips visible before adoption.
{
  const scan=vm.runInContext('ywReadRange',ctx);
  const ordinary='/data/tts/voice-note.mp3';
  const seen=[], clips=new Set();
  let finished=0;
  const store={
    getAllKeys:()=>[ordinary,clip],
    getAll(){throw Error('unexpected bulk audio read');},
    get(key){assert.equal(key,ordinary);return Uint8Array.of(9);}
  };
  scan({},clips,store,(result,fn)=>fn(result),(key,bytes)=>seen.push([key,...bytes]),()=>finished++);
  assert.deepEqual([...clips],[clip]);
  assert.equal(ywSpeechCache.names.has(clip),false);
  assert.deepEqual(seen,[[ordinary,9]]);
  assert.equal(finished,1);
}
ywSpeechCache.names.add(clip);
let readCancelled=0;
const tx={objectStore(){return {get(){return {}}}},abort(){readCancelled++;this.onabort()}};
ctx.XI='files';
ctx.ywMediaLease=()=>({store:{transaction(){return tx}},check(){}});
const reading=assert.rejects(ywSpeechCache.read(clip),{name:'AbortError'});
assert.equal(probe.current(),true);
assert.equal(getEventListeners(connection.signal,'abort').length,1);
db.dirty();ywAutoSave();db.dirty();
assert.equal(exitListeners(),1);
bz();
assert.equal(exitListeners(),0,'restore stops the navigation writer');
ctx.window.dispatchEvent(new Event('beforeunload'));
assert.equal(writes.length,17,'leaving cannot submit an obsolete copy during restore');
assert.equal(ctx.runtime.epoch(),epoch+1);
await reading;
assert.equal(readCancelled,1);
assert.ok(ywSpeechCache.names.has(clip));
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
  // A GET can start *during* a write and outlive its commit. It is a valid
  // snapshot for those original callers, never for a post-commit refresh.
  for (const fail of [false,true]) {
    const i=pending.length;
    const write=read(path,{method:'POST'},'POST');
    const during=read(path,{},'GET');
    const duplicate=read(path,{},'GET');
    assert.equal(pending.length,i+2);
    if (fail) {
      pending[i].no(Error('lost acknowledgement'));
      await assert.rejects(write,/lost acknowledgement/);
    } else {
      pending[i].ok(new Response('ok'));
      await write;
    }
    const current=read(path,{},'GET');
    assert.equal(pending.length,i+3,'post-write GET reused a response from before settlement');
    pending[i+1].ok(new Response('previous'));
    assert.equal(await (await during).text(),'previous');
    assert.equal(await (await duplicate).text(),'previous');
    const same=read(path,{},'GET');
    assert.equal(pending.length,i+3,'late old response removed the newer in-flight read');
    pending[i+2].ok(new Response('committed'));
    assert.equal(await (await current).text(),'committed');
    assert.equal(await (await same).text(),'committed');
  }
  // A scheduler or SSE handler can mutate SQLite without a UI POST.
  const raw={readRevision:123}, local=readScope(backend,raw);
  for (const key of [path,'/api/characters','/api/characters/abc/memories','/api/an/feed']) {
    const i=pending.length;
    const prev=local(key,{},'GET');
    ++raw.readRevision;
    const current=local(key,{},'GET');
    const also=local(key,{},'GET');
    assert.equal(pending.length,i+2,'stale in-flight response after SQLite changed');
    pending[i].ok(new Response('snapshot'));
    pending[i+1].ok(new Response('fresh'));
    assert.equal(await (await prev).text(),'snapshot');
    assert.equal(await (await current).text(),'fresh');
    assert.equal(await (await also).text(),'fresh');
  }
  // Preview bodies stay independent and do not break an unrelated shared
  // read. A duplicate private body is never a candidate for a shared GET.
  {
    const i=pending.length;
    const first=read(path,{},'GET');
    const query={method:'POST',body:'{}'};
    const left=read('/api/chat/previews',query,'POST');
    const right=read('/api/chat/previews',query,'POST');
    const second=read(path,{},'GET');
    assert.equal(pending.length,i+3);
    for(let j=0;j<3;++j)pending[i+j].ok(new Response(String(j)));
    assert.deepEqual(await Promise.all([first,left,right,second].map(async p=>(await p).text())),['0','1','2','0']);
    assert.equal(values.filter(v=>v==='search-read').length,2);
  }
  // Optional profiling cannot prevent a request or a coalesced result.
  const measured=vm.runInNewContext(section('function ywLocalReads(', 'function lKA(')+'ywLocalReads',
    {window:{WarmthFluid:{note(){throw Error('metrics');},read(){throw Error('counter');}}},performance,Request,rKA:'https://example.invalid'})(backend);
  const count=pending.length;
  const all=Array.from({length:8},()=>measured(path,{},'GET'));
  assert.equal(pending.length,count+1);
  pending[count].ok(new Response('readable'));
  for (const res of await Promise.all(all)) assert.equal(await res.text(),'readable');
  console.log('✓ 唯讀併發去重、獨立讀取、寫入前後失效、資料庫變更、監控隔離、取消隔離、帳號切換、失敗釋放');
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
  let refreshes=0,parked=false;
  // The following view helpers load on demand. Use the handler's own
  // closing brace as the boundary, independent of their location.
  const updates=section('function Zq()', 'function UjA(')+section('function UjA(', '\n}')+'\n}';
  const handle=vm.runInNewContext('let Hv=null;'+updates+';UjA',{
    window:{setTimeout(fn){pending.push(fn);return pending.length;}},
    ywDeferParkedLists:()=>parked,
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
  parked=true;
  for(let i=0;i<100;i++)handle({type:'message',message});
  assert.equal(pending.length,0,'no delayed list work can escape the desktop burst');
  assert.equal(refreshes,6);
  console.log('✓ 串流中間存檔不重讀清單，首則、結尾、編輯、撤回、語音及刪除仍更新');
}

{
  // A busy first render can leave much less than eight frames in a
  // sample. The sparse case is a device condition, never a saved setting.
  function device(mode='balanced', hidden=false) {
    const callbacks=new Map(), window=new EventTarget(), document=new EventTarget();
    document.hidden=hidden;
    const html=new Map(), writes=[];
    document.documentElement={toggleAttribute:(key,value)=>html.set(key,value)};
    let next=0, now=0;
    const values=new Map([['warmth.fluid.v1',JSON.stringify({mode})]]);
    const localStorage={
      getItem:key=>values.get(key)??null,
      setItem(key,value){values.set(key,value);writes.push([key,value]);}
    };
    vm.runInNewContext(readFileSync(new URL('../../os/fluid.js',import.meta.url),'utf8'),{
      window, document, localStorage, CustomEvent, performance:{now:()=>now},
      matchMedia:()=>({matches:false}),navigator:{deviceMemory:8,hardwareConcurrency:8},
      requestAnimationFrame(fn){const id=next++;callbacks.set(id,fn);return id;},
      cancelAnimationFrame(id){assert.ok(callbacks.delete(id))},
    });
    const step=(dt)=>{
      now+=dt;
      const list=[...callbacks.values()];
      callbacks.clear();
      for(const fn of list)fn(now);
      assert.ok(callbacks.size<=1);
    };
    const ready=()=>document.dispatchEvent(new Event('wos:home-ready'));
    const run=(ms,n=300)=>{while(n-- && callbacks.size)step(ms);assert.equal(callbacks.size,0)};
    return {engine:window.WarmthFluid,window,document,html,writes,callbacks,step,run,ready};
  }

  const first=device();
  first.ready();
  assert.equal(first.callbacks.size,1,'observe the first visible home');
  assert.equal(first.engine.checkingHome,true);
  first.ready();
  first.engine.sample();
  assert.equal(first.callbacks.size,1,'do not start overlapping samples even if the handle is zero');
  first.step(2500);
  assert.equal(first.engine.policy.adaptive,false,'first paint alone cannot prove repeated stalls');
  assert.equal(first.engine.policy.pauseAutoWall,false);
  first.step(1500);
  assert.equal(first.callbacks.size,0);
  assert.equal(first.engine.policy.adaptive,true);
  assert.equal(first.engine.policy.preload,false);
  assert.equal(first.engine.policy.pauseAutoWall,true);
  assert.equal(first.engine.checkingHome,false);
  assert.equal(first.html.get('data-fluid-clear'),true);
  assert.equal(first.engine.config.glass,true);
  assert.equal(first.engine.snapshot().frame.n,1);
  assert.equal(first.engine.snapshot().frame.p50,1500,'wait for the first paint is not a frame interval');
  first.engine.sample();
  first.run(16);
  assert.equal(first.engine.policy.adaptive,false,'a smooth navigation can recover without editing settings');
  assert.equal(first.html.get('data-fluid-clear'),false);
  assert.deepEqual(first.writes,[]);

  const software=device();
  software.engine.software(true);
  software.ready();
  assert.equal(software.callbacks.size,0,'already light devices need no opening probe');
  assert.equal(software.engine.policy.software,true);
  assert.equal(software.engine.policy.adaptive,true);
  assert.deepEqual(software.writes,[]);

  const manual=device();
  manual.ready();
  manual.step(1200);
  assert.ok(manual.engine.save(manual.engine.preset('ultra')));
  manual.step(1200);
  assert.equal(manual.callbacks.size,0,'stop if the user picks another preset');
  assert.equal(manual.engine.policy.adaptive,false);
  assert.equal(manual.engine.config.mode,'ultra');
  assert.equal(manual.writes.length,1);
  const sparse=device();
  sparse.engine.sample();
  sparse.step(0);
  sparse.step(1900);
  assert.equal(sparse.engine.policy.adaptive,false);
  sparse.step(300);
  assert.equal(sparse.engine.policy.adaptive,true);
  assert.equal(sparse.callbacks.size,0);
  sparse.engine.sample(true);
  sparse.run(16);
  assert.equal(sparse.engine.policy.adaptive,false);
  assert.equal(sparse.engine.policy.preload,true);
  assert.equal(sparse.engine.policy.pauseAutoWall,true,'static desktop recovery must not retry heavy scenes');
  assert.equal(sparse.writes.length,0,'the fallback is scoped to this document');
  assert.equal(sparse.engine.save({mode:'ultra'}),true);
  assert.equal(sparse.engine.policy.pauseAutoWall,false,'explicit quality selection');
  assert.equal(sparse.engine.save({mode:'balanced'}),true);
  assert.equal(sparse.engine.policy.pauseAutoWall,true);
  assert.equal(device().engine.policy.pauseAutoWall,false);

  const isolated=device();
  isolated.ready();
  isolated.step(16);
  isolated.step(2000);
  isolated.step(16);
  assert.equal(isolated.engine.policy.adaptive,false,'one long interruption is not a slow device');
  assert.equal(isolated.callbacks.size,0);
  isolated.engine.sample(true);
  isolated.run(33);
  assert.equal(isolated.engine.policy.adaptive,false,'one ordinary slow window keeps the old hysteresis');
  isolated.engine.sample(true);
  isolated.run(33);
  assert.equal(isolated.engine.policy.adaptive,true);
  assert.equal(isolated.engine.policy.pauseAutoWall,true);

  for(const event of ['visibilitychange','pagehide']){
    const tab=device();
    tab.ready();
    if(event==='visibilitychange'){
      tab.document.hidden=true;
      tab.document.dispatchEvent(new Event(event));
      tab.document.hidden=false;
    }else tab.window.dispatchEvent(new Event(event));
    assert.equal(tab.callbacks.size,0,'cancel the zero-valued first request');
    assert.equal(tab.engine.checkingHome,false);
    tab.step(5000);
    assert.equal(tab.engine.policy.adaptive,false);
  }
  for(const v of [device('balanced',true),device('eco'),device('fast'),device('ultra')]){
    v.ready();
    assert.equal(v.callbacks.size,0,'skip a hidden home and explicit performance modes');
    assert.deepEqual(v.writes,[]);
  }
  for(const when of ['before','during','bfcache','navigation']){
    const tab=device('balanced',when==='before');
    if(when==='navigation')tab.engine.sample(true);
    tab.ready();
    if(when==='navigation'){
      assert.ok(tab.engine.checkingHome,'wait for navigation first');
      for(let i=0;i<114;i++)tab.step(16);
      assert.ok(tab.engine.checkingHome,'start a separate opening sample');
    }else{
      if(when==='during')tab.step(1000);
      tab.document.hidden=true;
      tab.document.dispatchEvent(new Event('visibilitychange'));
      if(when==='bfcache')tab.window.dispatchEvent(new Event('pagehide'));
      tab.step(60000);
      assert.equal(tab.callbacks.size,0);
      tab.document.hidden=false;
      if(when==='bfcache')tab.window.dispatchEvent(new Event('pageshow'));
      tab.document.dispatchEvent(new Event('visibilitychange'));
    }
    assert.ok(tab.engine.checkingHome,'lost budget check '+when);
    assert.equal(tab.callbacks.size,1,'a single restarted sample');
    tab.step(1200);
    assert.equal(tab.engine.policy.adaptive,false,'do not count hidden time');
    tab.step(1200);
    assert.equal(tab.engine.policy.pauseAutoWall,true);
    assert.equal(tab.engine.checkingHome,false);
    tab.document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(tab.callbacks.size,0,'do not resample completed probes');
    assert.equal(tab.writes.length,0);
  }
  const changed=device();
  changed.ready();
  changed.document.hidden=true;
  changed.document.dispatchEvent(new Event('visibilitychange'));
  changed.engine.save({mode:'ultra'});
  changed.document.hidden=false;
  changed.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(changed.engine.checkingHome,false);
  assert.equal(changed.callbacks.size,0);
  console.log('✓ 首頁低幀率偵測、首次繪製、背景停止、自訂模式與流暢後恢復');
}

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
let version=0;
class Database {
  export(){ return Uint8Array.of(version%256); }
  create_function(){}
  close(){}
}
const ctx=vm.createContext({
  window:{setTimeout(fn){timers.add(fn);return fn;}},
  clearTimeout:fn=>timers.delete(fn),
  performance,AbortController,DOMException,ZoA:text=>warnings.push(text),zs:new Map(),
  AS(key,bytes){return new Promise(resolve=>writes.push({key,bytes,resolve}));}
});
vm.runInContext(section('let _y = null;','var tk = { exports: {} }')+
  section('const ywScopes =',', ywOn = (c) =>')+
  ';globalThis.runtime={FIA,ywReg,ywUnreg,ywStopConversation,bD,bz,ywAutoSave,NIA}',ctx);
const {FIA,ywReg,ywUnreg,ywStopConversation,bD,bz,ywAutoSave,NIA}=ctx.runtime;
NIA({Database});
const db=new FIA('chat');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
for (version=1;version<=10000;version++) {
  db.dirty();
  ywAutoSave();
}
assert.equal(writes.length,1);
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
assert.equal(writes.length,5);
const retry=bD();
writes.at(-1).resolve(true);
await retry;
assert.equal(db.changed,false);
assert.equal(db.saveFailed,false);
db.dirty();ywAutoSave();db.dirty();bz();
writes.at(-1).resolve(true);
await tick();
assert.equal(writes.length,7);
assert.equal(timers.size,0);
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
console.log('✓ 10,000 次寫入合併、強制提交、失敗重試、還原停寫、對話取消與事件釋放');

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

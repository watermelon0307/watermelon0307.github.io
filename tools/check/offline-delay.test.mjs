// Deterministic clock for the long preload deadlines. The browser companion
// exercises the unmodified production timing with real HTTP connections.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const src=await readFile(new URL('../../sw.js',import.meta.url),'utf8');
const scope='https://fixtures.invalid/warmth/';
const paths=['index.app.js','yw-idn.js','yw-lock.js','yw-relay.js','yw-mind.js'].map(x=>scope+x);
const turn=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){
  const calls=[],timers=new Map(),files=new Map(),handles={},pending=new Map();
  const control={phase:'headers'};
  const self={location:new URL(scope),registration:{scope},
    navigator:{onLine:true,storage:{async estimate(){return {usage:15,quota:100};}}},
    addEventListener(name,fn){handles[name]=fn;}};
  const schedule=(fn,delay)=>{timers.set(fn,delay);return fn;};
  const cancel=fn=>timers.delete(fn);
  function advance(ms){
    for(const [fn,after] of [...timers])if(after<=ms&&timers.delete(fn))fn();
  }
  function file(url,data,age=0){
    const result=new Response(data,{headers:{'Content-Type':'application/javascript',
      'Date':new Date(Date.now()-age).toUTCString()}});
    return Object.defineProperties(result,{url:{value:url},type:{value:'basic'}});
  }
  function stall(signal){
    return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('timeout','AbortError')),{once:true}));
  }
  const cache={
    async match(key){return files.get(key);},
    async put(url,record){
      if(control.phase==='body')return stall(record.signal);
      files.set(url,record);
    }
  };
  const caches={async open(){return cache;},async keys(){return [];}};
  async function fetch(url,options={}){
    if(typeof url!=='string')url=url.url;
    calls.push(url);
    const {signal}=options;
    control.lastSignal=signal;
    if(control.phase==='headers')return stall(signal);
    const output=file(url,'downloaded');
    if(control.phase==='pending') {
      const held=Promise.withResolvers();
      pending.set(url,held);
      await held.promise;
    }
    return Object.assign(output,{signal});
  }
  const api=vm.runInNewContext(src+'\n;({WARM_LIST,asset,inflight,installShell,running:()=>!!warming})',
    {self,caches,fetch,URL,Response,AbortController,setTimeout:schedule,clearTimeout:cancel});
  api.WARM_LIST.splice(0,api.WARM_LIST.length,...paths);
  function warm(){
    let result;
    handles.message({data:{type:'yw-warm'},waitUntil(p){result=p;}});
    return result;
  }
  async function read(url){
    const output=await api.asset({waitUntil(){throw Error('should share cached result');}},new Request(url),new URL(url));
    return output.text();
  }
  files.set(paths[0],file(paths[0],'previous',4e6));
  return {control,api,advance,calls,timers,files,pending,warm,read,self};
}
{
  const t=fixture();
  const initial=t.api.installShell();
  await turn();
  assert.deepEqual(t.calls,[scope+'offline.html']);
  assert.equal(t.timers.size,1);
  t.advance(6000);
  await initial;
  assert.equal(t.timers.size,0);
  assert.equal(t.files.has(scope+'offline.html'),false);
  console.log('✓ a stalled fallback page cannot prevent first installation');
}
for (const [phase,limit] of [['headers',15000],['body',120000]]) {
  const t=fixture();
  t.control.phase=phase;
  const first=t.warm();
  assert.equal(t.warm(),first);
  await turn();
  assert.equal(t.api.inflight.size,4);
  assert.equal(await t.read(paths[0]),'previous');
  assert.equal(t.calls.length,4);
  t.advance(limit-1);
  assert.equal(t.api.running(),true);
  t.advance(limit);
  await first;
  assert.equal(t.api.inflight.size,0);
  assert.equal(t.api.running(),false);
  assert.equal(t.timers.size,0);
  assert.deepEqual(t.calls,paths.slice(0,4));
  assert.equal(t.files.size,1);
  t.control.phase='success';
  await t.warm();
  assert.deepEqual(t.calls.slice(4),paths);
  assert.equal(t.files.size,5);
  assert.equal(await t.read(paths[0]),'downloaded');
  assert.equal(t.timers.size,0);
  console.log('✓ timed-out preload releases all four slots and the next batch succeeds',phase);
}
{
  const t=fixture();
  t.control.phase='pending';
  t.api.WARM_LIST.pop();
  const job=t.warm();
  await turn();
  const read=t.read(paths[1]);
  await turn();
  assert.equal(t.pending.size,4);
  for(const item of t.pending.values())item.resolve();
  await job;
  assert.equal(await read,'downloaded');
  assert.equal(t.calls.length,4);
  assert.equal(t.timers.size,0);
  console.log('✓ foreground cache misses can share a pending download');
}
for (const phase of ['headers','body','large','abandoned']) {
  const t=fixture();
  const url=phase==='large'?paths[0]:paths[1];
  t.files.delete(url);
  t.api.WARM_LIST.splice(0,Infinity,url);
  t.control.phase=phase==='abandoned'?'pending':phase==='large'?'body':phase;
  const job=t.warm();
  await turn();
  const ctl=new AbortController(), commits=[];
  const read=t.api.asset({waitUntil(p){commits.push(p);}},new Request(url,{signal:ctl.signal}),new URL(url));
  await turn();
  assert.deepEqual(t.calls,[url]);
  if(phase==='abandoned'){
    ctl.abort();
    await turn();
    assert.equal(t.timers.size,1,'abandoned consumer should only leave the background deadline');
    assert.equal((await read).type,'error');
    assert.equal(t.pending.size,1);
    t.pending.get(url).resolve();
    await job;
    assert.deepEqual(t.calls,[url]);
    assert.equal(await t.read(url),'downloaded');
  }else{
    t.control.phase='success';
    t.advance(1499);
    await turn();
    assert.deepEqual(t.calls,[url]);
    t.advance(1500);
    await turn();
    if(phase!=='headers'){
      const wait=phase==='large'?13500:4500;
      t.advance(wait-1);
      await turn();
      assert.deepEqual(t.calls,[url]);
      t.advance(wait);
      await turn();
    }
    assert.deepEqual(t.calls,[url,url],'release a cache miss from a stalled preload');
    assert.equal(await (await read).text(),'downloaded');
    await Promise.all([job,...commits]);
    if(url!==paths[0]) assert.equal(await t.files.get(paths[0]).clone().text(),'previous');
    assert.equal(await t.read(url),'downloaded');
    assert.deepEqual(t.calls,[url,url]);
  }
  assert.equal(t.api.inflight.size,0);
  assert.equal(t.timers.size,0);
  console.log('✓ foreground miss has a bounded join and cleans up its own timer:',phase);
}
{
  const t=fixture();
  t.self.navigator.onLine=false;
  assert.equal(await t.read(paths[0]),'previous');
  assert.equal(t.calls.length,0);
  console.log('✓ offline reads use committed bytes without a network wait');
}
{
  const t=fixture(), url=paths[0];
  t.control.phase='pending';
  const controller=new AbortController(), writes=[];
  const read=t.api.asset({waitUntil(p){writes.push(p);}},
    new Request(url,{signal:controller.signal}),new URL(url));
  await turn();
  assert.equal(t.pending.size,1);
  // The server won the race and completed a response. The page is
  // already gone when the worker's continuation runs.
  t.pending.get(url).resolve();
  controller.abort();
  const result=await read;
  assert.equal(result.type,'error');
  assert.equal(writes.length,0,'a stale response was saved');
  assert.equal(t.timers.size,0);
  assert.equal(await t.files.get(url).clone().text(),'previous');
  console.log('✓ headers arriving at cancellation leave the original cache intact');
}
{
  const t=fixture(), url=paths[0];
  const read=t.read(url);
  await turn();
  assert.deepEqual(t.calls,[url]);
  assert.equal(t.control.lastSignal.aborted,false);
  t.advance(1499);
  assert.equal(t.control.lastSignal.aborted,false);
  t.advance(1500);
  assert.equal(await read,'previous','a timeout still needs the cached file');
  assert.equal(t.control.lastSignal.aborted,true);
  assert.equal(t.timers.size,0);
  console.log('✓ a timeout with a live viewer returns the cached copy');
}
// A cached asset is revalidated using a URL, which cannot carry the
// original Request.signal on its own. The viewer may already be gone.
for(const mode of ['default','no-cache','reload']){
  const t=fixture(), controller=new AbortController(), url=paths[0];
  const read=t.api.asset({waitUntil(){throw Error('unexpected cache write');}},
    new Request(url,{cache:mode,signal:controller.signal}),new URL(url));
  await turn();
  assert.deepEqual(t.calls,[url]);
  assert.equal(t.timers.size,1);
  assert.equal(t.control.lastSignal.aborted,false);
  controller.abort();
  await turn();
  assert.equal(t.control.lastSignal.aborted,true,'viewer cancellation must reach the pending headers');
  assert.equal(t.timers.size,0,'cancelled viewer left a deadline');
  assert.equal((await read).type,'error');
  assert.equal(await t.files.get(url).clone().text(),'previous');
  console.log('✓ cancelled revalidation releases headers without mutating the cached file',mode);
}

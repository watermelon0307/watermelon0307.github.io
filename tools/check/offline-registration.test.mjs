// Use the production startup code with controlled browser events. See
// offline-registration.e2e.mjs for real Chromium and WebKit registration.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {getEventListeners} from 'node:events';
const src=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
const start=src.indexOf('let ywWorkerTask ='),registration=src.indexOf('function moA() {',start);
const end=src.indexOf('\n}',registration);
assert.ok(start>0 && registration>start && end>registration);
const code=src.slice(start,end+2);
const tick=()=>new Promise(r=>setImmediate(r));
function page(online=true) {
  const timers=new Map(),requests=[],window=new EventTarget();
  const serviceWorker={
    getRegistration:()=>Promise.resolve(undefined),
    register(path){
      assert.equal(path,'sw.js');
      const req=Promise.withResolvers();
      requests.push(req);
      return req.promise;
    }
  };
  const navigator={onLine:online,serviceWorker};
  const ensure=vm.runInNewContext(code+'; moA',{
    URL,navigator,window,location:new URL('https://app.test/mobile/index.html'),
    setTimeout(fn,delay){timers.set(fn,delay);return fn;},clearTimeout(fn){timers.delete(fn);}
  });
  const connect=()=>{navigator.onLine=true;window.dispatchEvent(new Event('online'));};
  return {ensure,timers,requests,connect,network:()=>getEventListeners(window,'online').length};
}
function worker(state='installing',scriptURL='https://app.test/mobile/sw.js'){
  const sw=Object.assign(new EventTarget(),{state,scriptURL});
  return Object.assign(sw,{change(state){sw.state=state;sw.dispatchEvent(new Event('statechange'));}});
}
{
  const t=page();
  const pending=Array.from({length:32},t.ensure);
  assert.equal(new Set(pending).size,1);
  assert.equal(t.requests.length,1);
  t.connect();t.connect();t.connect();
  t.requests[0].reject(new Error('old connection'));
  assert.ok((await Promise.all(pending)).every(x=>x===null));
  await tick();
  assert.equal(t.requests.length,2);
  const sw=worker(),registration={installing:sw};
  t.requests[1].resolve(registration);
  const next=t.ensure();
  await tick();
  assert.equal(getEventListeners(sw,'statechange').length,1);
  registration.active=sw;
  registration.installing=null;
  sw.change('activated');
  assert.equal(await next,registration);
  assert.equal(getEventListeners(sw,'statechange').length,0);
  t.connect();
  assert.equal(await t.ensure(),registration);
  assert.equal(t.network()+t.timers.size,0);
  assert.equal(t.requests.length,2);
}
{
  const t=page(false);
  assert.equal(await t.ensure(),null);
  assert.equal(t.requests.length,0);
  assert.equal(t.network(),1);
  t.connect();
  const sw=worker(),next=t.ensure();
  t.requests[0].resolve({installing:sw});
  await tick();
  sw.change('redundant');
  assert.equal(await next,null);
  assert.equal(getEventListeners(sw,'statechange').length,0);
  const stale=t.ensure();
  assert.deepEqual([...t.timers.values()],[20000]);
  [...t.timers.keys()][0]();
  assert.equal(await stale,null);
  const other=t.ensure();
  t.requests[2].resolve({active:worker('activated','https://app.test/else/sw.js')});
  assert.equal(await other,null);
  const good=t.ensure(),registration={active:worker('activated')};
  t.requests[3].resolve(registration);
  t.requests[1].resolve({installing:sw});
  assert.equal(await good,registration);
  assert.equal(await t.ensure(),registration);
  assert.equal(getEventListeners(sw,'statechange').length,0);
  assert.equal(t.network()+t.timers.size,0);
}
console.log('PASS 32 callers, online before rejection, offline boot, supersession, deadline and scope');

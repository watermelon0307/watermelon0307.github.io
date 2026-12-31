// Load the actual idle-preload hook with deterministic network events. The
// companion offline-upgrade.e2e.mjs uses browser time and real Cache Storage.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile(new URL('../../warmth-os.js',import.meta.url),'utf8');
const begin=source.indexOf('  (() => {',source.indexOf('// ---------- 沒網路也打得開'));
const end=source.indexOf('\n  })();',begin);
assert.ok(begin>0 && end>begin);
const code=source.slice(begin,end+'\n  })();'.length);
function tab({online=true,saveData=false,loading=false,paused=false}={}){
  const calls=[],events={},queue=[];
  let now=0,release,seq=0;
  const start=new Promise(resolve=>{release=resolve;});
  const active={postMessage(payload){calls.push([now,payload.type]);}};
  const navigator={onLine:online,connection:{saveData},serviceWorker:{
    ready:start.then(()=>({active}))
  }};
  if(!paused)release();
  const window={addEventListener(name,fn){events[name]=fn;}};
  const document={readyState:loading?'loading':'complete',hidden:false,addEventListener:window.addEventListener};
  navigator.connection.addEventListener=(type,fn)=>{if(type==='change')events.network=fn;};
  window.WarmthFluid={policy:{}};
  const notify=name=>events[name]?.();
  const saver=value=>{window.WarmthFluid.policy.dataSaver=value;notify('warmth:fluid');};
  async function advance(ms){
    const end=now+ms;
    while(queue.length && queue[0].at<=end){
      const t=queue.shift();now=t.at;
      t.fn();
      await new Promise(setImmediate);
    }
    now=end;
    await new Promise(setImmediate);
  }
  const setTimeout=(fn,delay)=>{
    queue.push({at:now+delay,fn,id:seq+1});
    queue.sort((a,b)=>a.at-b.at);
    return ++seq;
  };
  const clearTimeout=id=>{const i=queue.findIndex(e=>e.id===id);if(i!==-1)queue.splice(i,1);};
  vm.runInNewContext(code,{navigator,window,clearTimeout,document,
    location:{protocol:'https:'},performance:{now:()=>now},setTimeout});
  return {notify,advance,calls,release,navigator,saver,
    preload(value){window.WarmthFluid.policy.preload=value;notify('warmth:fluid');},
    hide(value){document.hidden=value;notify('visibilitychange');},
    offline(){navigator.onLine=false;notify('offline');},
    online(){navigator.onLine=true;notify('online');}};
}
{
  const t=tab({loading:true});
  await t.advance(20000);
  t.notify('load');
  t.offline();t.online();
  await t.advance(14999);
  assert.deepEqual(t.calls,[]);
  await t.advance(1);
  assert.deepEqual(t.calls,[[35000,'yw-warm']]);
}
{
  const t=tab({online:false});
  await t.advance(45000);
  assert.deepEqual(t.calls,[]);
  t.online();t.online();
  await t.advance(600);
  t.offline();
  await t.advance(1000);
  assert.deepEqual(t.calls,[]);
  t.online();t.online();t.online();
  await t.advance(1200);
  assert.deepEqual(t.calls,[[47800,'yw-warm']]);
  // A second disconnect cannot start another immediate batch.
  t.offline();t.online();
  await t.advance(29999);
  assert.deepEqual(t.calls,[[47800,'yw-warm'],[47800,'yw-warm-pause']]);
  await t.advance(1);
  assert.deepEqual(t.calls[2],[77800,'yw-warm']);
}
{
  const t=tab({paused:true});
  await t.advance(20000);
  t.offline();t.release();
  await t.advance(500);
  assert.deepEqual(t.calls,[]);
  t.online();
  await t.advance(1200);
  assert.equal(t.calls.length,1);
}
{
  const t=tab({saveData:true});
  await t.advance(50000);
  t.offline();t.online();
  await t.advance(60000);
  assert.equal(t.calls.length,0);
}
{
  const t=tab({paused:true});
  await t.advance(15000);
  t.saver(true);t.release();
  await t.advance(3000);
  assert.deepEqual(t.calls,[]);
  t.saver(false);t.saver(false);
  await t.advance(1199);
  t.saver(true);
  await t.advance(8000);
  assert.deepEqual(t.calls,[]);
  t.saver(false);
  await t.advance(1200);
  assert.deepEqual(t.calls,[[28399,'yw-warm']]);
  t.saver(true);t.saver(true);t.online();t.saver(false);
  await t.advance(29999);
  assert.deepEqual(t.calls,[[28399,'yw-warm'],[28399,'yw-warm-pause']]);
  await t.advance(1);
  assert.deepEqual(t.calls[2],[58399,'yw-warm']);
}
{
  const t=tab();
  t.saver(true);await t.advance(500);t.saver(false);
  await t.advance(14499);
  assert.deepEqual(t.calls,[]);
  t.navigator.connection.effectiveType='slow-2g';
  t.notify('warmth:fluid');
  await t.advance(30000);
  assert.deepEqual(t.calls,[]);
  t.navigator.connection.effectiveType='4g';
  t.notify('warmth:fluid');
  await t.advance(1200);
  assert.equal(t.calls.length,1);
}
console.log('Initial idle, interrupted connection, coalescing, registration delay, backoff and save-data policy passed.');

for (const setting of ['hidden','page','preload','policy','pressure']) {
  const t=tab();
  const pause=state=>{
    if(setting==='hidden') t.hide(state);
    if(setting==='page') t.notify(state?'pagehide':'pageshow');
    if(setting==='preload')t.preload(!state);
    if(setting==='policy')t.saver(state);
    if(setting==='pressure'){
      t.navigator.connection.effectiveType=state?'slow-2g':'4g';
      t.notify('network');
    }
  };
  pause(true);await t.advance(16000);
  assert.deepEqual(t.calls,[],setting);
  pause(false);pause(false);await t.advance(1200);
  assert.deepEqual(t.calls,[[17200,'yw-warm']],setting);
  pause(true);pause(true);t.notify('online');
  assert.equal(t.calls.at(-1)[1],'yw-warm-pause');
  pause(false);await t.advance(1300);
  pause(true);await t.advance(60000);
  assert.equal(t.calls.length,2,'pending job after '+setting);
  pause(false);await t.advance(1200);
  assert.equal(t.calls.length,3);
  t.notify('yw:owner-leaving');t.notify('pageshow');t.online();
  await t.advance(60000);
  assert.equal(t.calls.length,4);
  assert.equal(t.calls.at(-1)[1],'yw-warm-pause');
}
{
  const t=tab({paused:true});
  await t.advance(20000);
  t.hide(true);t.notify('pagehide');t.release();await t.advance(5000);
  t.hide(false);await t.advance(20000);
  assert.deepEqual(t.calls,[]);
  t.notify('pageshow');await t.advance(1200);
  assert.deepEqual(t.calls,[[46200,'yw-warm']]);
}
console.log('Desktop respects page visibility, policy changes and delayed worker readiness.');

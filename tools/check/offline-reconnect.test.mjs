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
  vm.runInNewContext(code,{navigator,window,clearTimeout,document:{readyState:loading?'loading':'complete'},
    location:{protocol:'https:'},performance:{now:()=>now},setTimeout});
  return {notify,advance,calls,release,navigator,saver,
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
  assert.equal(t.calls.length,1);
  await t.advance(1);
  assert.equal(t.calls.length,2);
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

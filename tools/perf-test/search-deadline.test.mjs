// Keep SQLite preparation time separate from the worker's silence budget.
// Deterministic clock, production cursor, message delivery and SQL fallback.
import assert from 'node:assert/strict';
import {findPositions} from '../../os/chat-search-index.mjs';
import {setImmediate as turn} from 'node:timers/promises';

async function run(prepare,delay) {
  let now=0,id=0,reads=0,failures=0,posted,failed,stopped=0;
  const tasks=new Map();
  const saved=new Map();
  function replace(name,value) {
    saved.set(name,Object.getOwnPropertyDescriptor(globalThis,name));
    Object.defineProperty(globalThis,name,{value,configurable:true});
  }
  replace('performance',{now:()=>now});
  replace('setTimeout',(callback,ms)=>{
    tasks.set(++id,{callback,at:now+ms});
    return id;
  });
  replace('clearTimeout',key=>tasks.delete(key));
  replace('WarmthSearch',{fold:t=>t});
  replace('WarmthFluid',{searchFailure(timeout){
    assert.equal(timeout,true);
    failures++;
    failed=now;
  }});
  replace('Worker',class {
    postMessage({id,buffers}) {
      if(buffers)posted=now;
      if(delay==null)return;
      const value=buffers?{layout:2,visible:1}:[7];
      this.answer=setTimeout(()=>this.onmessage({data:{id,value}}),buffers?delay:0);
    }
    terminate(){clearTimeout(this.answer);stopped++;}
  });
  const db={raw:{},all(){
    return ++reads===1?[{last:1,pos:301,ts:123}]:[{pos:7,hit:1}];
  },get(sql){
    if(sql.includes('min(rowid)'))return null;
    now+=prepare;
    return {n:1,ids:'[7]',ts:1,packed:new Uint8Array([75,65])};
  }};
  const controller=new AbortController();
  try {
    const plan={needle:'A',where:['1'],bindings:[],limit:25,indexed:true,signal:controller.signal};
    let done=false;
    const result=findPositions(db,'room',plan).finally(()=>{done=true;});
    for(let step=0;step<40;step++) {
      await turn();
      if(done)break;
      const [key,job]=[...tasks].sort((a,b)=>a[1].at-b[1].at)[0]||[];
      assert.ok(job,'a pending query must have another turn');
      tasks.delete(key);
      now=Math.max(now,job.at);
      job.callback();
    }
    assert.equal(done,true);
    assert.deepEqual(await result,[7]);
    db.raw.chatIndex?.close();
    assert.equal(stopped,1);
    assert.equal(tasks.size,0,'cancel stale timeouts');
    return {reads,failures,silence:failed==null?null:failed-posted};
  } finally {
    for(const [name,original]of saved) {
      if(original)Object.defineProperty(globalThis,name,original);
      else delete globalThis[name];
    }
  }
}
assert.deepEqual(await run(0,160),{reads:1,failures:0,silence:null});
assert.deepEqual(await run(1100,400),{reads:1,failures:0,silence:null});
assert.deepEqual(await run(1100,null),{reads:2,failures:1,silence:1200});
console.log('Search deadlines start with delivered work. Stalled workers fall back once.');

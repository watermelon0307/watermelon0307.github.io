// Control local writes and the worker clock independently. A slow device
// must be able to finish a verified tail. A dead reader must not delay a
// rollout indefinitely, even if the pending transaction eventually commits.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const sw=readFileSync(new URL('../../sw.js',import.meta.url),'utf8');
const body=sw.slice(sw.indexOf('async function copyStartup('),sw.indexOf('self.addEventListener("install"'));
const step=()=>new Promise(ok=>setImmediate(ok));
const scope='https://app.invalid/';
async function example({start=0,fail=false,profile=false}={}){
  const tasks=new Map(),file=new Map(),writes=[];
  const paths=profile?['os/char-plus.js','profile.js']:Array.from({length:15},(_,i)=>i+'.js');
  for(const name of paths)file.set(name,Promise.withResolvers());
  let clock=0,id=0,signal;
  const run=runInNewContext(body+';carryPublic',{
    URL,AbortController,SCOPE:scope,VERSION:'v',STARTUP_VERSION:'v',self:{crypto:{subtle:{}}},
    WARM_LIST:paths.map(x=>scope+x),STARTUP_COPIES:paths.map(x=>[x]),PROFILE_SCRIPTS:['profile.js'],
    setTimeout(fn,ms){tasks.set(++id,{fn,at:clock+ms});return id;},
    clearTimeout(k){tasks.delete(k);},
    lowSpace:()=>false,copyIfPresent:()=>{},copyPetFiles:()=>{},
    pinnedFile:async([name],read,s)=>{signal=s;return [name,{}];},
    resolvePinnedFile:async([name])=>{await file.get(name).promise;return [name,{}];},
    shellCache:async()=>({async put(k){
      writes.push(k);
      if(fail&&k==='0.js')throw Error('quota');
      await file.get(k).promise;
    }})
  });
  let stopped=false;
  const done=run(null,new Set()).then(()=>{stopped=true;});
  async function advance(ms){
    const end=clock+ms;
    while(tasks.size) {
      const [key,e]=[...tasks.entries()].sort((a,b)=>a[1].at-b[1].at)[0];
      if(e.at>end)break;
      clock=e.at;
      tasks.delete(key);
      e.fn();
      await step();
    }
    clock=end;
  }
  const finish=n=>[...file.values()].slice(0,n).forEach(p=>p.resolve());
  finish(start);
  await step();
  return {advance,finish,done,writes,tasks,get stop(){return stopped;},get aborted(){return signal.aborted;}};
}
for(const opts of [{},{fail:true},{profile:true,start:1}]){
  const a=await example(opts);
  await a.advance(1499);
  assert.ok(!a.aborted&&!a.stop);
  await a.advance(1);
  assert.ok(a.aborted&&a.stop);
  const count=a.writes.length;
  a.finish();
  await step();
  assert.equal(a.writes.length,count,'no new commits after abort');
}
{
  const a=await example({start:9});
  await a.advance(1501);
  assert.ok(!a.stop&&!a.aborted,'progress continues after first window');
  a.finish();
  await step();
  assert.ok(a.stop&&!a.aborted);
  assert.equal(a.tasks.size,0);
  assert.equal(new Set(a.writes).size,15);
}
{
  const a=await example({start:1});
  await a.advance(3000);
  assert.ok(a.stop&&a.aborted,'an idle extension expires');
}
{
  const a=await example();
  for(let round=1;round<=3;round++){
    a.finish(round*3);
    await step();
    await a.advance(1500);
    assert.equal(a.stop,round===3,'overall bound');
  }
  assert.ok(a.aborted);
}
console.log('✓ Verified local progress, failed/idle writes, slow profile, cancellation and hard limit');

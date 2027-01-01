// Exercise the actual catch-up scheduler with deterministic home and account
// signals. The browser/SQL integration is covered by startup.mjs.
import assert from 'node:assert/strict';
import {getEventListeners} from 'node:events';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const start=source.indexOf('const ywCatchups=new WeakMap();');
const end=source.indexOf('async function jxA(',start);
assert.ok(start>=0 && end>start);
const code=source.slice(start,end)+'\nObject.assign(Tx,{ywCatchups})';

function scenario({ready=false,boot=true,legacy=false}={}) {
  const calls={read:0,inner:[],queue:[],boost:[],errors:[]};
  const timers=new Set();
  const document=new EventTarget();
  document.documentElement={classList:{contains:key=>key==='wos-boot'?boot:key==='wos-legacy' && legacy}};
  const app={epoch:1,current:true,owner:'a',writable:true,mode:'all',db:{
    all(){
      calls.read++;
      return ['free','disabled','running','pending'].map(id=>({id}));
    },
    get(sql,id){
      assert.match(sql,/FROM jobs/);
      if(id==='running' || id==='pending') return {status:id};
    }
  }};
  const context={document,AbortController,
    ywSessionOwner:()=>app.owner, ywBurstCurrent:e=>e.current && e.writable,WarmthOS:{homeReady:ready},performance,
    console:{error:(...args)=>calls.errors.push(args)},
    setTimeout(fn,ms){
      if(ms===4500){timers.add(fn);return fn;}
      return setTimeout(fn,ms);
    },
    clearTimeout(id){if(!timers.delete(id)) clearTimeout(id);},
    gF:false,Go:e=>e.epoch,YWIdn:{isCurrent:()=>app.current},ywInitMode:e=>e.mode,
    ywInitOff:(e,ch)=>ch.off,zA:(db,id)=>({id,off:id==='disabled'}),
    LY:async(e,id,active)=>{if(active()) calls.inner.push(id);},
    ywScheduleRoster(e,missingOnly,ids){
      assert.equal(missingOnly,false);
      const roles=new Map();
      for(const id of ids){
        if(id==='disabled')continue;
        const current=e.db.get('SELECT status FROM jobs',id);
        roles.set(id,{role:{id},booked:!!current,running:current?.status==='running'});
      }
      return roles;
    },
    ywContactMotivation:(e,roster)=>roster,
    M1(e,roster){for(const [id,item] of roster)if(!item.booked)calls.queue.push(id);},
    wq:(e,role)=>calls.boost.push(role.id)
  };
  const Tx=runInNewContext(code,context);
  const check=(active=true,proactive=true)=>{
    assert.deepEqual(calls.errors,[]);
    assert.equal(calls.read,Number(active));
    assert.deepEqual(calls.inner,active?['free','running','pending']:[]);
    assert.deepEqual(calls.queue,active && proactive?['free']:[]);
    assert.deepEqual(calls.boost,active && proactive?['free','pending']:[]);
  };
  const waiting=count=>{
    assert.equal(timers.size,count);
    for(const key of ['wos:home-ready','yw:owner-leaving']) {
      assert.equal(getEventListeners(document,key).length,count,key);
    }
  };
  return {app,check,waiting,calls,resume:ids=>Tx.ywCatchups.get(app.db).resumed(ids),run:(boot=true)=>Tx(app,boot),
    open:()=>{context.WarmthOS.homeReady=true; document.dispatchEvent(new Event('wos:home-ready'));},
    leave:()=>document.dispatchEvent(new Event('yw:owner-leaving')),
    timeout:()=>timers.values().next().value()};
}

// Taking a role off pause while the home screen loads may schedule
// future contact, but cannot replay an old life job or restart a provider.
for(const ids of [['running'],null]){
  const s=scenario();
  const job=s.run();
  s.resume(ids);
  s.open();
  await job;
  assert.deepEqual(s.calls.inner,ids?['free','pending']:[]);
  assert.deepEqual(s.calls.queue,['free']);
  assert.deepEqual(s.calls.errors,[]);
  s.waiting(0);
  // Only that in-flight pass was skipped.
  s.calls.inner.length=0;
  await s.run(false);
  assert.deepEqual(s.calls.inner,['free','running','pending']);
}

{
  const s=scenario();
  const job=s.run();
  assert.strictEqual(job,s.run(false));
  await new Promise(resolve=>setTimeout(resolve,10));
  s.waiting(1); s.check(false);
  s.open(); await job;
  s.waiting(0); s.check();
}
for(const options of [{ready:true},{boot:false},{legacy:true}]){
  const s=scenario(options);
  await s.run(); s.waiting(0); s.check();
}
{
  const s=scenario(), job=s.run();
  s.timeout(); await job; s.open();
  s.waiting(0); s.check();
}
for(const signal of ['leave','expired','mode','epoch','owner','writer','store']){
  const s=scenario(), job=s.run();
  if(signal==='leave') { s.leave(); await job; s.waiting(0); }
  if(signal==='expired') s.app.current=false;
  if(signal==='mode') s.app.mode='none';
  if(signal==='epoch') s.app.epoch++;
  if(signal==='owner') s.app.owner='b';
  if(signal==='writer') s.app.writable=false;
  if(signal==='store') s.app.db={...s.app.db};
  s.open(); await job;
  s.waiting(0); s.check(false);
}
for(const change of ['epoch','owner','cancel']){
  const s=scenario(), old=s.run();
  if(change==='epoch')s.app.epoch++;
  if(change==='owner')s.app.owner='b';
  if(change==='cancel')s.leave();
  const latest=s.run();
  await old;
  s.waiting(1); s.check(false);
  assert.strictEqual(latest,s.run());
  s.open(); await latest;
  s.waiting(0); s.check();
}
{
  const s=scenario();
  await s.run(false); s.waiting(0); s.check(true,false);
}
console.log('Home readiness, fallback, opt-out, owner changes, coalescing and existing jobs passed.');

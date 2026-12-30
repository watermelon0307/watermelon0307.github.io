// Only the delivery of a real pause read is held. Local API, event bus,
// SQLite state, scheduled reminders and manual alarms use production paths.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async page=>{
  const idle=await page.evaluate(async()=>{
    await YWPhoneAgent.readPause();
    return !!document.getElementById('ywp-root');
  });
  const arm=async()=>{
    await page.evaluate(()=>{
      const real=window.fetch;
      window.pauses=0;
      window.held=null;
      window.restorePause=()=>{ window.fetch=real; };
      window.fetch=async function(url,options){
        if(url!=='/api/autonomy/pause'||options?.method==='PUT') return real.apply(this,arguments);
        const first=++window.pauses===1;
        const response=await real.apply(this,arguments);
        if(!first)return response;
        const value=(await response.clone().json()).paused;
        return new Promise(done=>{
          window.held={value,signal:options?.signal,release:()=>done(response)};
        });
      };
      const P=YWPhoneAgent;
      window.reads=[P.readPause(),P.readPause()];
    });
    await page.waitForFunction(()=>!!window.held);
  };
  const write=async paused=>{
    const changed=await page.evaluate(async paused=>{
      const r=await fetch('/api/autonomy/pause',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({paused})});
      if(!r.ok)throw Error('pause update failed');
      return (await r.json()).paused;
    },paused);
    assert.equal(changed,paused);
  };
  const release=()=>page.evaluate(async()=>{
    const {value,signal,release}=held;
    release();
    await Promise.all(reads);
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
    restorePause();
    return {value,aborted:!!signal?.aborted,count:pauses,paused:YWPhoneAgent.paused};
  });
  const ta=()=>page.evaluate(()=>{
    const P=YWPhoneAgent;
    P.clock.snooze({kind:'ta',id:'role',by:'',label:'散步',name:'小晴'},1);
    const claim=P.clock.claim(Date.now()+62000);
    return {kind:claim.hit?.kind||null,held:claim.held?.length||0,left:P.alarms().length};
  });

  await arm();
  await write(true);
  const paused=await release();
  const during=await ta();
  assert.deepEqual({paused:paused.paused,...during},{paused:true,kind:null,held:1,left:0},
    'a pre-pause response must not release a role reminder after the pause');
  assert.deepEqual(paused,{value:false,aborted:true,count:1,paused:true});
  await arm();
  await write(false);
  const resumed=await release();
  assert.deepEqual(resumed,{value:true,aborted:true,count:1,paused:false});
  assert.deepEqual(await ta(),{kind:'ta',held:0,left:0});
  assert.equal(idle,false,'the phone layer is unnecessary before the first card');
  console.log('PASS late pause, late resume, deduplication and on-demand layers');

  // Keep the user's own alarm available while the automatic one is pending.
  await arm();
  const claimed=await page.evaluate(()=>{
    const P=YWPhoneAgent, C=P.clock, now=Date.now(), at=new Date(now+120000);
    C.snooze({kind:'ta',id:'pending',by:'',label:'閱讀'},1);
    const test=C.add({h:at.getHours(),m:at.getMinutes(),label:'我的鬧鐘'});
    const claims=[C.claim(at.getTime()),C.claim(at.getTime()+500)];
    C.remove(test.alarm.id);
    return {kinds:claims.map(r=>r.hit?.kind||null),left:P.alarms().length,count:pauses};
  });
  assert.deepEqual(claimed,{kinds:['user',null],left:1,count:1});
  await write(true);
  await release();
  const skipped=await page.evaluate(()=>YWPhoneAgent.clock.claim(Date.now()+125000));
  assert.equal(skipped.hit,null);
  assert.equal(skipped.held.length,1);
  await write(false);
  assert.equal(await page.evaluate(()=>YWPhoneAgent.alarms().length),0);
  console.log('PASS personal alarm is independent of role status, no catch-up or duplicate');


  await write(true);
  await page.waitForFunction(()=>YWPhoneAgent.paused);
  // A throttled tab may get the resume event before its next clock tick.
  // Place a reminder just before now without changing the app's real clock.
  const missed=await page.evaluate(async()=>{
    const P=YWPhoneAgent, original=Date.now;
    try {
      Date.now=()=>original()-61000;
      P.clock.snooze({kind:'ta',id:'past',by:'',label:'散步'},1);
    } finally { Date.now=original; }
    const r=await fetch('/api/autonomy/pause',{method:'PUT',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({paused:false})});
    if(!r.ok||(await r.json()).paused!==false)throw Error('resume failed');
    const res=P.clock.claim(original());
    return {paused:P.paused,kind:res.hit?.kind||null,held:res.held.length,left:P.alarms().length};
  });
  assert.deepEqual(missed,{paused:false,kind:null,held:1,left:0});
  console.log('PASS pause and resume between clock ticks');

  // A failed response is not a new grant. Retain the reminder and retry
  // on the next successful read, without requesting on every clock tick.
  const failure=await page.evaluate(async()=>{
    const real=window.fetch, P=YWPhoneAgent;
    let count=0;
    window.fetch=function(url){
      if(url==='/api/autonomy/pause'){count++;return Promise.resolve(new Response('',{status:503}));}
      return real.apply(this,arguments);
    };
    try {
      await P.readPause();
      P.clock.snooze({kind:'ta',id:'retry',by:'',label:'做筆記'},1);
      const n=Date.now()+62000;
      const hit=Array.from({length:5},(_,i)=>P.clock.claim(n+i*1000)).some(r=>r.hit);
      return {hit,count,left:P.alarms().length};
    } finally { window.fetch=real; }
  });
  assert.deepEqual(failure,{hit:false,count:1,left:1});
  await page.evaluate(()=>YWPhoneAgent.readPause());
  assert.equal(await page.evaluate(()=>YWPhoneAgent.clock.claim(Date.now()+62000).hit?.kind),'ta');
  console.log('PASS failed reads defer a reminder without a retry loop');
  const totals=await page.evaluate(()=>{
    const C=YWPhoneAgent.clock, key='warmth.clock.alarms.v1', prior=localStorage.getItem(key);
    const start=new Date(2040,5,9,12,0,0,0).getTime();
    const list=Array.from({length:C.max},(_,n)=>({id:200+n,on:true,at:start-60000,
      h:13,m:n,label:'提醒 '+n,rep:[]}));
    const data={seq:300,list,fired:{},v:1};
    const raw=JSON.stringify(data);
    const parse=JSON.parse;
    let parses=0;
    try {
      localStorage.setItem(key,raw);
      JSON.parse=function(s,...args){
        if(s===raw)parses++;
        return parse(s,...args);
      };
      for(let i=0;i<60;i++) if(C.claim(start+i*1000).hit)throw Error('early alarm');
      const first=parses;
      C.claim(start+60000);
      // A same-size restore in this window dispatches no storage event.
      for(let row of data.list.slice(0,2)){ row.h=12;row.m=1; }
      const next=JSON.stringify(data);
      localStorage.setItem(key,next);
      const fired=[0,1,2].map(i=>C.claim(start+60100+i*1000).hit?.id||null);
      return {first,parses,equal:next.length===raw.length,fired,count:list.length};
    } finally {
      JSON.parse=parse;
      if(prior===null)localStorage.removeItem(key);else localStorage.setItem(key,prior);
    }
  });
  console.log('60 checks in the same minute',totals);
  assert.deepEqual(totals,{first:1,parses:2,equal:true,fired:[200,201,null],count:50});

  await arm();
  await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')));
  const left=await release();
  assert.equal(left.aborted,true);
  assert.equal((await ta()).kind,null);
  console.log('PASS leaving the account rejects a late read and suppresses role reminders');
},{width:390,height:844});

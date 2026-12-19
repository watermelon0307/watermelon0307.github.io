import assert from 'node:assert/strict';
import {test} from 'node:test';
import Soul from '../../yw-living-soul.js';

const H=36e5, D=24*H, t=Date.UTC(2026,11,18,14);
const date=at=>new Date(at).toISOString().slice(0,10);
const step=(at,action='study')=>({at,action,day:date(at),energy:56,reason:'interest',note:'PRIVATE'});
const sample=(at,v=.7,a=.4)=>({settledAt:at,valence:v,arousal:a,label:'安心',samples:[]});
const log=(steps,previous=[],state=null,since=0,opt={})=>{
  const until=steps.at(-1).at+H/2;
  return Soul.recordDays({previous,steps,today:date(until-1),until,now:until,stepMin:30,state,since,...opt});
};
function options(week) {
  return {life:{week,day:date(t),doing:'study',energy:90,fatigue:.2,steppedAt:t,
      needs:Object.fromEntries(['好奇','生產','放鬆','社交','創作','學習','反思','娛樂'].map(k=>[k,60]))},
    mood:sample(t), now:t, status:'running', names:{study:{label:'讀書'}}, showMood:true};
}

test('7 calendar days only, missing days left empty, no replay or text',()=>{
  let week=[];
  for (let d=12;d>=0;d--) {
    if (d===4) continue;
    const at=t-d*D-H;
    const steps=[step(at),step(at+H/2,'create')];
    const next=log(steps,week,sample(at,.6));
    assert.deepEqual(log(steps,next,sample(at,.1)),next);
    assert.deepEqual(next.at(-1),{day:date(at),through:at+H,minutes:{study:30,create:30},n:1,v:60,a:40});
    assert.equal(week.some(d=>d.day===date(at)),false);
    week=next;
  }
  assert.deepEqual(week.map(d=>d.day),[6,5,3,2,1,0].map(days=>date(t-days*D)));
  assert.doesNotMatch(JSON.stringify(week),/PRIVATE/);
  assert.deepEqual(Soul.days(week,t-2*H,date(t)),week.slice(0,-1));
  assert.deepEqual(Soul.days(week,t+7*D,date(t+7*D)),[]);
  assert.deepEqual(Soul.days(week,t,'2026-02-29'),[]);
});
test('midnight, DST and permission gaps use step-start local dates',()=>{
  const midnight=Date.UTC(2026,11,18);
  const state={...sample(midnight,.9),samples:[{at:midnight-H/2,v:.5,a:.4}]};
  const steps=[step(midnight-H/2),step(midnight,'sleep')];
  const week=log(steps,[],state);
  assert.deepEqual(week.map(d=>[d.day,d.v,d.n]),[['2026-12-17',50,1],['2026-12-18',90,1]]);
  assert.deepEqual(log(steps,[],state,midnight),[week[1]]);
  assert.equal(log([step(midnight)],[],sample(midnight-5),midnight)[0].n,undefined);
  const local=Array.from({length:50},(_,i)=>({...step(t+(i-50)*H/2),day:date(t)}));
  let long=log(local.slice(0,48),[],null,0,{today:date(t)});
  long=log(local.slice(48),long);
  assert.equal(long[0].minutes.study,25*60);
  assert.equal(log([step(t-H/2)],[],sample(t))[0].n,undefined);
});
test('malformed or stale restores cannot inject actions, extra fields, invalid summaries or a future mood',()=>{
  const [ok]=log([step(t-H/2)],[],sample(t-H/2));
  const data=[null,{},'x',{...ok,day:'2026-02-31'},{...ok,through:t+1},{...ok,minutes:{work:9000}},
    {...ok,v:110,note:'SECRET',minutes:{...ok.minutes,SECRET:1,walk:Infinity}}];
  assert.deepEqual(Soul.days(data,t,date(t)),[{day:ok.day,through:t,minutes:{study:30}}]);
  assert.deepEqual(log([step(t-H/2,'__proto__')]),[]);
  assert.deepEqual(log([step(t-H/2)],[],null,0,{stepMin:-12}),[]);
  assert.equal(log([step(t-H/2)],[],sample(t-H))[0].n,undefined);
  assert.equal(log([step(t-H/2)],[],sample(t+H))[0].n,undefined);
  assert.deepEqual(Soul.recordDays({}),[]);
});
test('daily means have equal weight, and cannot influence the past',()=>{
  const first=t-D-H;
  const a=log([step(first),step(first+H/2)],[],{...sample(first+H/2,1),samples:[{at:first,v:1,a:.4}]});
  const b=log([step(t-H/2)],a,sample(t-H/2,.2));
  assert.equal(Soul.snapshot(options(a)).state.trend,undefined);
  const x=options(b);
  const s=Soul.snapshot(x);
  assert.deepEqual(s.state.trend,{days:2,mood:60});
  assert.deepEqual(s.days.map(d=>[d.mood,d.samples]),[[100,2],[20,1]]);
  const at=Soul.rhythm({now:t,life:x.life,label:()=> '安心'});
  assert.equal(at(t-1).bias('study').total,0);
  assert.ok(at(t).bias('study').total>0 && at(t).bias('study').total<=3);
  const hidden=Soul.snapshot({...x,showMood:false});
  assert.equal(hidden.state,null);
  assert.ok(hidden.days.every(d=>!('mood' in d) && !('samples' in d)));
  for (const status of ['off','paused','locked','pending']) assert.equal(Soul.snapshot({...x,status}).days,undefined);
});
test('thaw does not draw or use samples from a paused interval',()=>{
  const x=options([]);
  x.mood.samples=[{at:t-H,v:.94,a:.9}];
  x.life.moodSince=t-H/2;
  assert.deepEqual(Soul.snapshot(x).curve,[{at:t,mood:70}]);
  assert.equal(Soul.rhythm({now:t,life:x.life,state:x.mood,label:()=> '安心'})(t-H/2).bias('study').total,0);
});

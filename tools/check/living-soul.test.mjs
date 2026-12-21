import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import Soul from '../../yw-living-soul.js';

process.env.TZ='UTC';
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
function section(a,b) {
  const i=source.indexOf(a),j=source.indexOf(b,i+1);
  assert.ok(i>=0 && j>i,a);
  return source.slice(i,j);
}
function tuning() {
  for(const m of source.matchAll(/ = "data:application\/json;base64,([a-zA-Z0-9+/=]+)"/g)) {
    try {
      const data=JSON.parse(Buffer.from(m[1],'base64'));
      if(data?.inner?.life && data.emotion) return data;
    } catch {}
  }
  throw Error('Missing life tuning');
}
const data=tuning(), T=data.inner.life,H=36e5,now=Date.UTC(2026,11,18,14);
const env=vm.createContext({YWLivingSoul:Soul,Fs:d=>d});
vm.runInContext(section('const Br = ["miss"', '\nfunction dmA(')+
  section('const LJ = 6e4','\nconst c0A =')+
  '\nthis.testEngine={l0A,r0A,I0A,wQ};',env);
const {l0A,r0A,I0A,wQ}=env.testEngine;
const state=(v,a,at=now)=>({settledAt:at,valence:v,arousal:a,samples:[]});
const label=(v,a)=>wQ(v,a,data.emotion);
const inputs={now,label,goalOf:data.inner.interests.goals.actionGoal};
const decide=(at,candidates)=>Soul.decide(candidates.map(([action,score])=>({action,score,outdoor:!!T.actions[action].outdoor})),at);
const pair=(options,actions)=>decide(Soul.rhythm({...inputs,...options})(now),actions);
function pick(overrides={},caseData={},schedule={},hour=14) {
  const life={...r0A(now,null,T),...overrides};
  return l0A(life,{now,moment:{presence:'free',item:null,rhythm:Soul.rhythm({...inputs,...caseData}),...schedule},hour,dims:caseData.dims},T,()=>.5);
}
const json=x=>JSON.parse(JSON.stringify(x));
test('same hour, different desires and character traits',()=>{
  const needs={...r0A(now,null,T).needs,社交:56};
  assert.equal(pick({needs}).action,'go_out');
  assert.equal(pick({needs},{dims:{cur:98,ord:97,rat:100}}).action,'study');
  assert.equal(pick({needs},{dims:{ext:97,soc:94}}).action,'go_out');
  assert.deepEqual(pick({needs},{likes:['閱讀']}),{action:'study',reason:'interest'});
  assert.deepEqual(pick({needs},{likes:['插畫']}),{action:'create',reason:'interest'});
  assert.deepEqual(pick({needs},{state:state(.55,.12)}),{action:'rest',reason:'mood'});
  assert.deepEqual(pick({needs},{state:state(.8,.9)}),{action:'go_out',reason:'need'});
  // No decision writes to the stored motivation record.
  assert.equal(needs.社交,56);
});
test('a current unfinished goal competes for free time only in its own interval',()=>{
  const g={type:'創作',createdAt:now-2*H,deadline:now+2*H,progress:1,total:4};
  const candidates=[['browse',51],['create',50]];
  assert.deepEqual(pair({goals:[g]},candidates),{action:'create',reason:'goal'});
  for(const shift of [{createdAt:now+H},{deadline:now},{progress:4},{total:0},{createdAt:NaN}])
    assert.equal(pair({goals:[{...g,...shift}]},candidates).action,'browse');
});
test('weather only affects current free choices, never rewrites old events',()=>{
  const options=[['walk',80],['study',78]];
  for(const weather of ['storm','typhoon','grayfog','rain','fog'])
    assert.deepEqual(pair({weather},options),{action:'study',reason:'weather'});
  const at=Soul.rhythm({...inputs,weather:'storm'});
  assert.equal(decide(at(now-H),options).action,'walk');
  assert.equal(decide(at(now),[['walk',100],['rest',10]]).action,'rest');
  assert.equal(decide(at(now),[['walk',100]]).action,'rest');
  assert.equal(pair({weather:'clear'},options).action,'walk');
});
test('sleep, busy, assigned tasks, low energy and explicit schedules take priority',()=>{
  const inputs={likes:['閱讀'],weather:'storm',state:state(.57,.14)};
  const hold={action:'create',until:now+1};
  assert.equal(pick({hold},inputs,{presence:'asleep'}).action,'sleep');
  assert.equal(pick({hold},inputs,{presence:'busy'}).action,'work');
  assert.deepEqual(json(pick({hold},inputs,{presence:'busy',school:true})),{action:'study',reason:'schedule'});
  assert.equal(pick({hold},inputs).action,'create');
  assert.equal(pick({energy:2},inputs).action,'sleep');
  assert.equal(pick({fatigue:.8},inputs).action,'rest');
  assert.deepEqual(json(pick({},inputs,{item:{activity:'畫畫'}})),{action:'create',reason:'schedule'});
  const needs={...r0A(now,null,T).needs,社交:100};
  assert.notEqual(pick({needs},{},{},23).action,'go_out');
});
test('mood follows the closest known past sample, even if read out of order',()=>{
  const e={...state(.5,.12),samples:[
    {at:now-H,v:.8,a:.75},{at:now-3*H,v:.7,a:.6},{at:now+1,v:.1,a:.1},{at:now-H,v:.82,a:.8},null,
    {at:now-26*H,v:.7,a:.3},{at:now-1,v:NaN,a:.7},{at:now-1,v:1.5,a:.8}
  ]};
  assert.deepEqual(Soul.samplesOf(e,now).map(s=>s.v),[.7,.82,.5]);
  const at=Soul.rhythm({...inputs,state:e}), choices=[['rest',1],['create',2]];
  assert.equal(decide(at(now),choices).action,'rest');
  assert.equal(decide(at(now-H),choices).action,'create');
  assert.equal(at(now-4*H).bias('create',false).total,0);
  assert.equal(at(now+1),undefined);
  assert.equal(at(now-24*H-1),undefined);
  assert.deepEqual(Soul.samplesOf({...e,settledAt:now+1},now),[]);
  assert.equal(pair({state:state(.5,.1,now-2*H)},choices).action,'create');
});
test('24-hour ceiling, once per step, daily footprint limit, bounded impulse',()=>{
  for (const h of [1,24,48,24*365]) {
    const initial=r0A(now-h*H,null,T);
    const at=()=>({presence:'free',item:null,rhythm:Soul.rhythm({...inputs,likes:['插畫']})});
    const result=I0A(initial,now,{at,timeZone:null},T,()=>.5);
    assert.equal(result.steps.length,Math.min(48,h*2));
    assert.equal(result.state.steppedAt,now);
    assert.ok(Math.abs(result.moodImpulse)<=T.moodCap);
    for (const day of new Set(result.footprints.map(f=>f.day))) {
      const events=result.footprints.filter(f=>f.day===day);
      assert.ok(events.length<=T.footprintsPerDay);
      assert.ok(events.filter(x=>x.copy).length<=T.copyPerDay);
    }
    const again=I0A(result.state,now,{at,timeZone:null},T,()=>{throw Error('reran decisions')});
    assert.equal(again.steps.length,0);assert.equal(again.footprints.length,0);
  }
});
test('trail is whitelisted, bounded, idempotent, stable through clock reversal',()=>{
  const row={at:now-H,action:'study',energy:67.5,reason:'interest',title:'secret',inner:'private'};
  const bad=[null,{},'err',{...row,action:'unknown'},{...row,reason:'other'},{...row,at:now},{...row,at:now-25*H}];
  assert.deepEqual(Soul.trail([row,...bad,row],now),[{at:now-H,action:'study',energy:68,reason:'interest'}]);
  const input=Array.from({length:300},(_,i)=>({...row,at:now-(300-i)*60000}));
  const trace=Soul.trail(input,now);
  assert.equal(trace.length,48);assert.deepEqual(Soul.trail(trace.concat(trace),now),trace);
  assert.equal(Soul.trail(trace,now-H).length,0);
  assert.equal(Soul.trail([row],NaN).length,0);
});
test('snapshot never exports private text, quieted moods, future steps or invented history',()=>{
  const life={...r0A(now,null,T),doing:'study',trail:[{at:now-H,action:'study',energy:90,reason:'mood',title:'PRIVATE'}]};
  const options={life,now,names:T.actions,showMood:true,status:'running',mood:{...state(.76,.5),label:'PRIVATE',log:[{cause:'PRIVATE'}]},
    base:{v:.59},dims:{soc:30}};
  const s=Soul.snapshot(options);
  assert.equal(s.state.label,null);
  assert.equal(s.state.recent,null);
  assert.equal(s.state.baseline,59);
  assert.deepEqual(s.curve,[{at:now,mood:76}]);
  assert.equal(s.metrics.energy,life.energy);
  assert.ok(Object.values(s.metrics).every(n=>Number.isInteger(n)&&n>=0&&n<=100));
  assert.doesNotMatch(JSON.stringify(s),/PRIVATE/);
  assert.equal(Soul.snapshot({...options,life:{...life,resumedAt:now}}).status,'pending');
  assert.match(s.intention,/讀/);
  const redacted=Soul.snapshot({...options,showMood:false});
  assert.deepEqual(redacted.metrics,{energy:life.energy});
  assert.deepEqual(redacted.curve,[]);assert.equal(redacted.history[0].reason,'need');
  for (const status of ['paused','off','locked','pending']) {
    const safe=Soul.snapshot({...options,status});
    assert.equal(safe.metrics,null);
    assert.deepEqual(safe.history,[]);assert.equal(safe.activity,null);
  }
  for(const steppedAt of [now+1,now-2*H,NaN]) assert.equal(Soul.snapshot({...options,life:{...life,steppedAt}}).status,'pending');
});

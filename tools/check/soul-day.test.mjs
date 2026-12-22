import {test} from 'node:test'
import assert from 'node:assert/strict'
import Soul from '../../yw-living-soul.js'

const hour=36e5, day='2026-11-01'
const t=Date.UTC(2026,10,1,5)
function row(half,offset=-240,extra={}){
  return {at:t+half*hour/2,offset,span:30,action:'study',reason:'interest',energy:87-half*3,day,word:'PRIVATE',...extra}
}
function report(steps,options={},life={}){
  const through=steps.at(-1).at+hour/2
  const week=Soul.recordDays({steps,stepMin:30,today:day,until:through,now:through})
  return Soul.dayReview({life:{steppedAt:through,day,week,trail:steps,...life},
    now:through,born:t-hour,today:day,day,...options})
}

test('same local hour twice, distinct offsets, only adjacent completed steps join',()=>{
  const steps=[row(0),row(1),row(2,-300),row(3,-300),row(5,-300),row(6,-300,{reason:'goal'})]
  const copy=structuredClone(steps)
  const r=report(steps)
  assert.equal(r.minutes,180)
  assert.deepEqual(r.totals,[{action:'study',minutes:180}])
  assert.deepEqual(r.blocks.map(b=>[b.clock,b.offset,b.minutes,b.energy]),
    [['01:00',-240,60,84],['01:00',-300,60,78],['02:30',-300,30,72],['03:00',-300,30,69]])
  assert.deepEqual(steps,copy)
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE|word|mood|samples|average/)
})

test('spring forward skips 02, old rows never acquire a made-up time',()=>{
  const at=Date.UTC(2026,2,8,6,30)
  const morning='2026-03-08'
  const steps=[row(0,-300,{at,day:morning}),row(1,-240,{at:at+hour/2,day:morning})]
  const life={day:morning,steppedAt:at+hour,week:[{day:morning,through:at+hour,minutes:{study:60}}],trail:steps}
  const read=()=>Soul.dayReview({life,now:at+hour,day:morning,today:morning,born:at-hour})
  assert.deepEqual(read().blocks.map(b=>b.clock),['01:30','03:00'])
  life.trail=steps.map(({at,action,energy,reason})=>({at,action,energy,reason}))
  assert.deepEqual(read().blocks,[])
  assert.equal(read().minutes,60)
})

test('daily totals, trail and mood have separate visibility and age boundaries',()=>{
  const steps=[row(0,-240,{reason:'mood'}),row(1,-240,{action:'rest'})]
  const d={day,minutes:{study:30,rest:30},n:2,v:150,a:80,through:t+hour}
  const r=report(steps,{showMood:true},{week:[d]})
  assert.equal(r.average,75)
  assert.equal(r.samples,2)
  assert.equal(r.blocks[0].reason,'mood')
  const hidden=report(steps,{showMood:false},{week:[d]})
  assert.equal(hidden.blocks[0].reason,null)
  assert.doesNotMatch(JSON.stringify(hidden),/mood|samples|average/)
  const late=report(steps,{now:t+25*hour,today:'2026-11-02'})
  assert.deepEqual(late.blocks,[])
  assert.equal(late.minutes,60)
  for(const invalid of [{now:t},{born:t+2*hour},{today:'2026-10-31'},{today:'2026-11-08'},
    {now:t+8*24*hour},{day:'2026-11-31'},{day:'__proto__'},{day:'2026-11-02'}])
    assert.equal(report(steps,invalid),null)
})

test('malformed offsets, spans, out-of-day steps and excess minutes cannot extend the record',()=>{
  const steps=[row(0,9999),row(1,0,{span:120}),row(2,-720),row(3),row(4)]
  assert.equal(report(steps).blocks.length,1)
  assert.equal(report(steps).blocks[0].minutes,60)
  const week=[{day,minutes:{study:30},through:t+3*hour}]
  assert.equal(report([...steps,row(5)],{},{week}).blocks[0].minutes,30)
  const list=Array.from({length:1000},(_,i)=>row(0,0,{at:t+i*60000,span:1}))
  assert.equal(Soul.trail(list,t+1000*60000).length,48)
  assert.deepEqual(Soul.trail([row(0,-300,{source:'private',message:'private'})],t+hour),
    [{at:t,action:'study',reason:'interest',energy:87,offset:-300,span:30}])
  assert.equal(Soul.dayReview(),null)
})

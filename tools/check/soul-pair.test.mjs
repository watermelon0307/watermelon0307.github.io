import {test} from 'node:test'
import assert from 'node:assert/strict'
import Soul from '../../yw-living-soul.js'

const hour=36e5
const date='2026-11-01',compare='2026-11-03'
const then=Date.UTC(2026,10,1,18),now=then+48*hour
function setup(){
  const week=[
    {day:date,through:then,minutes:{sleep:420,study:45,rest:60,work:105},n:2,v:151,a:80},
    {day:compare,through:now,minutes:{sleep:390,study:45,create:90,rest:30},n:3,v:174,a:61}
  ]
  const life={day:compare,steppedAt:now,week}
  return {life,day:date,compare,today:compare,now,born:then-28*hour,showMood:true}
}

test('Use the role’s day and recorded minutes in either direction, without filling missing hours',()=>{
  const ctx=setup(),copy=structuredClone(ctx)
  const r=Soul.dayPair(ctx)
  assert.deepEqual(r.base,{day:date,minutes:630,average:76,samples:2})
  assert.deepEqual(r.other,{day:compare,minutes:555,average:58,samples:3})
  assert.deepEqual(r.changes.map(x=>[x.action,x.base,x.other,x.delta]),[
    ['work',105,0,-105],['create',0,90,90],['sleep',420,390,-30],['rest',60,30,-30],['study',45,45,0]
  ])
  assert.equal(r.changes.reduce((n,x)=>n+x.delta,0),r.other.minutes-r.base.minutes)
  const swapped=Soul.dayPair({...ctx,day:compare,compare:date})
  assert.deepEqual(swapped.base,r.other)
  assert.deepEqual(swapped.other,r.base)
  assert.deepEqual(swapped.changes.map(x=>x.delta),[105,-90,30,30,0])
  assert.deepEqual(ctx,copy)
})
test('Reject same day, missing day, clock reversal, dates before creation and expired records',()=>{
  const ctx=setup()
  for(const diff of [
    {day:compare},{day:'2026-11-02'},{compare:'2026-11-02'},{day:'2026-10-32'},
    {today:date},{now:now-1},{born:then},{now:then+168*hour},{compare:undefined},
  ])assert.equal(Soul.dayPair({...ctx,...diff}),null)
  assert.equal(Soul.dayPair(),null)
  ctx.life.week[0].minutes={study:1560}
  assert.equal(Soul.dayPair(ctx).base.minutes,1560)
  ctx.life.week[0].minutes={study:1561}
  assert.equal(Soul.dayPair(ctx),null)
})
test('Never fetch trace, raw schedule or private experience. Respect missing and withdrawn mood samples',()=>{
  const ctx=setup()
  for(const name of ['trail','schedule','experiences'])Object.defineProperty(ctx.life,name,{get(){throw Error(name)}})
  ctx.life.week[0].minutes.PRIVATE=65
  ctx.life.week[0].minutes.fatigue=30
  ctx.life.moodSince=then+1
  const r=Soul.dayPair(ctx)
  assert.equal('average' in r.base,false)
  assert.equal('samples' in r.base,false)
  assert.equal(r.other.average,58)
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE|fatigue|blocks|trace|schedule|energy|reason|experience/)
  ctx.showMood=false
  assert.doesNotMatch(JSON.stringify(Soul.dayPair(ctx)),/average|samples/)
  ctx.showMood=true
  ctx.life.week[1].v=null
  assert.doesNotMatch(JSON.stringify(Soul.dayPair(ctx)),/average|samples/)
})
test('Zero difference is valid and duplicate rows cannot inflate totals',()=>{
  const ctx=setup(),[x,y]=ctx.life.week
  y.minutes={...x.minutes}
  ctx.life.week.unshift({...x,through:then-1,minutes:{work:900}})
  ctx.life.week.push(y)
  const r=Soul.dayPair(ctx)
  assert.ok(r.changes.length===4&&r.changes.every(x=>x.delta===0))
  for(const day of [r.base,r.other]){
    const single=Soul.dayReview({...ctx,day:day.day})
    assert.deepEqual([day.minutes,day.average,day.samples],[single.minutes,single.average,single.samples])
  }
})

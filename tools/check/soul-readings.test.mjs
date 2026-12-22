import assert from 'node:assert/strict'
import {test} from 'node:test'
import engine from '../../yw-living-soul.js'

const H=36e5,D=24*H,t=Date.UTC(2026,11,18,17)
const date=at=>new Date(at).toISOString().slice(0,10)
const stamp=(at,offset=480)=>({at,offset,span:30,energy:64,reason:'interest',action:'study',private:'SECRET'})
const input=()=>{
  const life={doing:'study',steppedAt:t,day:date(t),energy:64,fatigue:.2,trail:[stamp(t-H),stamp(t-H/2)],
    needs:Object.fromEntries(['好奇','生產','放鬆','社交','創作','學習','反思','娛樂'].map(k=>[k,55]))}
  const mood={settledAt:t,valence:.9,arousal:.23,label:'安心',samples:[
    {at:t-H,v:.4,a:.4},{at:t-H/2,v:.6,a:.31},{at:t-H/4,v:.7,a:.3}
  ]}
  life.week=[]
  for(const [i,v] of [1,.8,.3].entries()){
    const at=t-D*(2-i)-H
    life.week=engine.recordDays({previous:life.week,steps:[{...stamp(at,0),day:date(at)}],
      today:date(at),now:at+H/2,until:at+H/2,stepMin:30,state:{settledAt:at,valence:v,arousal:.2,samples:[]}})
  }
  return {life,mood,now:t,names:{study:{label:'讀書'}},status:'running',showMood:true}
}
test('verified instants only, correct recorded offsets and no invented activity after the final step',()=>{
  const state=input(),initial=structuredClone(state)
  const out=engine.visibleSnapshot(state)
  assert.deepEqual(out.curve.map(x=>x.role),[
    {day:'2026-12-19',clock:'00:00',offset:480},
    {day:'2026-12-19',clock:'00:30',offset:480},
    {day:'2026-12-19',clock:'00:45',offset:480},
    undefined
  ])
  assert.equal(out.curveThrough,t)
  assert.deepEqual(state,initial)
  assert.doesNotMatch(JSON.stringify(out),/SECRET/)
  assert.deepEqual(engine.snapshot(state).curve,out.curve.map(({at,mood})=>({at,mood})))
})
test('missing, invalid and overlapping offsets are never projected as real local times',()=>{
  for(const offset of [null,841,-721,'480',NaN]){
    const state=input()
    state.life.trail[0].offset=offset
    const out=engine.visibleSnapshot(state)
    assert.equal(out.curve[0].role,undefined)
    assert.equal(out.curve[1].role.offset,480)
  }
  const state=input()
  state.life.trail[0].span=60
  assert.equal(engine.visibleSnapshot(state).curve[1].role,undefined)
  state.life.trail=[stamp(t-H,345),stamp(t-H/2,-210)]
  assert.deepEqual(engine.visibleSnapshot(state).curve.map(x=>x.role?.clock),['21:45','13:00','13:15',undefined])
})
test('exclude hidden data before computing day counts and six-hour averages without altering current simulation',()=>{
  const state=input(),original=engine.visibleSnapshot(state)
  const hidden={at:at=>at>=t-H/4,day:day=>day===date(t-D)}
  const view=engine.visibleSnapshot(state,{hidden})
  assert.equal(original.state.trend.days,3)
  assert.deepEqual(view.state.trend,{mood:65,days:2})
  assert.equal(view.state.recent,50)
  assert.deepEqual(view.metrics,original.metrics)
  assert.deepEqual(view.curve.map(x=>x.mood),[40,60])
  assert.equal(view.filtered,true)
  const limited=engine.visibleSnapshot(state,{days:new Set([date(t)])})
  assert.equal(limited.state.trend,undefined)
  assert.deepEqual(limited.days.map(x=>x.day),[date(t)])
  assert.deepEqual(original,engine.visibleSnapshot(state))
})
test('no label, motivation or extrapolated trend when a day is excluded, no data if paused or disabled',()=>{
  const hidden={at:()=>true,day:()=>true}
  const view=engine.visibleSnapshot(input(),{hidden})
  for(const key of ['days','history','curve'])assert.deepEqual(view[key],[])
  for(const key of ['activity','intention'])assert.equal(view[key],null)
  assert.equal(view.state.recent,null)
  assert.equal(view.state.trend,undefined)
  assert.equal(view.curveThrough,undefined)
  for(const status of ['off','locked','pending','paused']){
    const closed=engine.visibleSnapshot({...input(),status},{hidden})
    assert.equal(closed.metrics,null)
    assert.equal(closed.filtered,undefined)
    assert.deepEqual(closed.curve,[])
  }
  const quiet=engine.visibleSnapshot({...input(),showMood:false})
  assert.equal(quiet.state,null)
  assert.equal(quiet.curveThrough,undefined)
  assert.deepEqual(quiet.curve,[])
})

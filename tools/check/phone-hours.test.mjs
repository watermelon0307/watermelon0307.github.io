import test from 'node:test'
import assert from 'node:assert/strict'
import {nextPhoneHalfHour,phoneStarts} from '../../os/agenda-availability.mjs'

const first=new Date(2027,0,31,20).getTime(),half=1800000
const cells=new Uint8Array(48).fill(2)
const reader=items=>()=>({items,total:items.length})
const base={first,cells,events:[],role:reader([]),personal:null}
const due=(id,n)=>({id,src:'todo',at:first+n*half,title:'PRIVATE_TASK',note:'PRIVATE_NOTE'})
const call=patch=>phoneStarts({...base,minutes:60,...patch})
const indices=rows=>rows.map(s=>(s.start-first)/half)

test('the next start is strictly after now and aligned to a device half hour',()=>{
  const t=new Date(2027,0,31,23,30).getTime()
  for(const delta of [0,1,15*60000,half-1])assert.equal(nextPhoneHalfHour(t+delta),t+half)
  assert.equal(nextPhoneHalfHour(t-1),t)
  for(const value of [NaN,Infinity,-1,1.1,Number.MAX_SAFE_INTEGER])assert.throws(()=>nextPhoneHalfHour(value),/calendar_unavailable/)
})

test('each allowed duration fits the 24-hour window and accounts for every half-hour',()=>{
  const grid=cells.slice()
  grid[2]=0
  grid[6]=1
  for(const minutes of [30,60,90,120]){
    const n=minutes/30
    const free=call({minutes,cells:grid})
    assert.equal(free.at(-1).end,first+48*half)
    assert.deepEqual(indices(free),Array.from({length:49-n},(_,i)=>i).filter(i=>i>2||i+n<=2))
    for(const [i,row] of free.entries()){
      const at=indices(free)[i]
      assert.equal(row.end-row.start,minutes*60000)
      assert.equal(row.basis,at<=6&&at+n>6?'routine':'saved')
    }
  }
  assert.deepEqual(call({cells:new Uint8Array(48)}),[])
})

test('events spanning the search boundary, personal deadlines and date-only notes stay distinct',()=>{
  const events=[{start:first-2*half,end:first+half,title:'PRIVATE_CLUB'}]
  const role=reader([due('attend',3)])
  const options={events,role}
  const fixed=call(options)
  assert.deepEqual(indices(fixed).slice(0,4),[1,4,5,6])
  let reads=0
  const personal=({src})=>{
    assert.equal(src,'todo,plan,date,reminder,event')
    reads++
    return reader([due('deadline',5),{...due('done',7),done:true},
      {...due('day',6),src:'plan',end:first+9*half,allDay:true}])()
  }
  const together=call({...options,personal})
  assert.equal(reads,1)
  assert.deepEqual(indices(together).slice(0,4),[1,6,7,8])
  assert.deepEqual(indices(together.filter(s=>s.allDay)),[6,7,8])
  assert.equal(fixed.some(s=>s.allDay),false)
  for(const row of together)assert.deepEqual(Object.keys(row).sort(),['allDay','basis','end','start'])
  assert.doesNotMatch(JSON.stringify(together),/PRIVATE|deadline|club|attend|done/)
})

test('invalid IDs, incomplete calendars or bad cells cannot manufacture an available time',()=>{
  for(const bad of [
    {first:first+1},{first:first+60000},{first:NaN},{minutes:0},{minutes:150},{minutes:'30'},
    {cells:cells.slice(1)},{cells:[...cells]},{cells:cells.slice().fill(3,42)},
    {events:new Array(129).fill({start:first,end:first+half})},{events:[{start:first,end:first}]},
    {events:[null]},{events:[{start:Infinity,end:NaN}]},
    {role:null},{role:reader([due('',2)])},{personal:true},
    {role:()=>({total:1,items:[]})},{personal:()=>({total:0,items:[],next:'truncated'})}
  ])assert.throws(()=>call(bad),/calendar_unavailable/)
})

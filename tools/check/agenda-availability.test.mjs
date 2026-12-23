// Multiple callers share this contract. No contact, calendar title, room ID,
// member name or note may be returned to the planning renderer.
import test from 'node:test'
import assert from 'node:assert/strict'
import {availability, compareStarts} from '../../os/agenda-availability.mjs'

const minute = 60000
const at = s => Date.parse(s)
const read = items => () => ({ items, total: items.length })
const closed = { status: 409, message: 'calendar_unavailable' }

test('spring and autumn checks span local days, even across an offset transition', t=>{
  const initial=process.env.TZ
  t.after(()=>{ if(initial==null) delete process.env.TZ; else process.env.TZ=initial })
  process.env.TZ='America/New_York'
  for(const [today,previous,next,hours] of [
    ['2027-03-14','2027-03-13','2027-03-15',23],
    ['2027-11-07','2027-11-06','2027-11-08',25],
  ]){
    const a=at(today+'T00:00:00'), b=at(next+'T00:00:00')
    assert.equal(b-a,hours*60*minute)
    // One item from 23:45, one all-day item. End at exactly 00:00.
    const records=[
      {src:'event',id:'event:x',at:a-15*minute,end:a+minute,event:{origin:'group'},title:'private',note:'private'},
      {src:'plan',id:'plan:y',at:a,end:b,allDay:true},
      {src:'todo',id:'todo:t',at:b}
    ]
    const capture=to=>q=>{
      assert.deepEqual(q,{from:previous,to,all:true,src:'todo,plan,date,reminder,event'})
      return read(records)()
    }
    assert.deepEqual(availability(capture(today),[a,b-60*minute],60),[{overlap:1,day:1},{overlap:0,day:1}])
    assert.deepEqual(availability(capture(next),[a,b-60*minute,b],61,'event:x'),[
      {overlap:0,day:1},{overlap:1,day:1},{overlap:1,day:0},
    ])
  }
})

test('both folds of a repeated clock time have distinct conflicts',()=>{
  const a=at('2027-11-07T01:15:00-04:00'), b=at('2027-11-07T01:15:00-05:00')
  const event={id:'event:x',src:'event',at:b,event:{answer:'yes'},title:'private'}
  const results=availability(read([
    event, {...event},
    {...event,id:'event:z',event:{continued:true,answer:'yes'}},
    {id:'todo:r',at:b,src:'todo',done:true},
    {id:'reminder:r',at:b,src:'reminder',state:'failed'},
    {id:'date:a',at:a-1,src:'date'},
  ]),[a,b],60)
  assert.deepEqual(results,[{overlap:0,day:0},{overlap:1,day:0}])
})

test('Import checks use real minutes, preserve source order and avoid reading the gaps between years', t=>{
  const old = process.env.TZ
  process.env.TZ='America/New_York'
  t.after(()=>{if(old==null) delete process.env.TZ; else process.env.TZ=old})
  const spring=at('2028-03-12T01:50:00-05:00')
  const autumn=at('2028-11-05T01:30:00-04:00')
  const later=at('2034-02-01T23:50:00-05:00')
  const reads=[]
  const entries=[
    {src:'todo',id:'first',at:at('2028-03-12T03:05:00-04:00')},
    {src:'date',id:'midnight',at:at('2034-02-02T00:00:00-05:00'),allDay:true},
    {src:'plan',id:'second',at:at('2028-11-05T01:30:00-05:00')},
  ]
  // A second 01:30 follows the first by exactly one hour in autumn.
  const times=[autumn+60*minute, later, spring, autumn]
  const q=({from,to})=>{reads.push([from,to]);return read(entries)()}
  assert.deepEqual(compareStarts(q, times, 60), [
    {overlap:1,day:0,peers:0},{overlap:0,day:1,peers:0},
    {overlap:1,day:0,peers:0},{overlap:0,day:0,peers:0}
  ])
  assert.deepEqual(reads,[
    ['2028-03-11','2028-03-12'],['2028-11-04','2028-11-05'],['2034-01-31','2034-02-02']
  ])
  assert.deepEqual(compareStarts(read(entries), times, 120).at(-1),{overlap:1,day:0,peers:1})
})
test('Start minute compares the entire minute, longer check windows respect seconds', ()=>{
  const a=at('2030-02-14T06:00:00Z')
  const entries=read([{src:'reminder',at:a,id:'a'},{src:'todo',at:a+minute,id:'b'},
    {src:'todo',at:a+minute,id:'b'}])
  assert.deepEqual(compareStarts(entries,[a+59999,a+minute,a+4],1),[
    {overlap:1,day:0,peers:1},{overlap:1,day:0,peers:0},{overlap:1,day:0,peers:1}
  ])
  assert.deepEqual(compareStarts(entries,[a+59999,a+minute,a+4],30),[
    {overlap:1,day:0,peers:2},{overlap:1,day:0,peers:2},{overlap:1,day:0,peers:2}
  ])
  let reads=0
  const q=()=>{reads++;return read([])()}
  for (const points of [[],[Infinity],[NaN],[a,''],Array(21).fill(a)])
    assert.throws(()=>compareStarts(q,points,1),closed)
  assert.throws(()=>compareStarts(q,[a],15),closed)
  assert.equal(reads,0)
  assert.equal(compareStarts(q,Array(20).fill(a),1)[0].peers,19)
  assert.equal(reads,1)
})
test('invalid candidates do not open a calendar and valid upper bounds use one read',()=>{
  let calls=0
  const query=()=>{calls++;return read([])()}
  const slots=Array.from({length:50},(_,i)=>at('2027-06-01T00:00Z')+i*minute)
  for(const [starts,minutes] of [
    [[],1],[slots,0],[slots,181],[slots,'30'],[[1,1],60],[[2,1],30],[[Infinity],45],
    [[Number.MAX_SAFE_INTEGER],60],[[...slots,slots.at(-1)+minute],30],
  ])assert.throws(()=>availability(query,starts,minutes),closed)
  assert.equal(calls,0)
  assert.equal(availability(query,slots,180).length,50)
  assert.equal(calls,1)
})

test('incomplete results and corrupt times are never interpreted as free time',()=>{
  for(const data of [
    null,{}, {items:[],total:1},{items:[],total:0,next:'more'}, {error:'offline',items:[],total:0},
    read([{src:'plan',at:0}])(),read([{src:'plan',id:'',at:0}])(),
    read([{src:'reminder',id:'r',at:1,end:'later'}])(),
  ]) assert.throws(()=>availability(()=>data,[1],30),closed)
})

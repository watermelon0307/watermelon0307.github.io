import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {phoneHolds} from '../../os/agenda-holds.mjs'

function fixture(){
  let elapsed=0
  const start=Date.parse('2027-03-14T06:30:00Z')
  const snapshot={first:start,zone:'America/New_York',now:start-300000,
    starts:[{start},{start:start+18e5}],view:{validFor:120000,personal:true,minutes:60,
      slots:[{device:['01:30','03:30']},{device:['03:00','04:00']}]}}
  const service=phoneHolds({clock:()=>elapsed,uuid:randomUUID,
    hash:s=>createHash('sha256').update(s).digest('hex')})
  const host={id:'a',writable:()=>true,allowed:key=>key==='scope',reads:0,writes:[],
    compare(key,minutes){
      assert.equal(key,'scope')
      assert.equal(minutes,60)
      this.reads++
      return snapshot
    },tasks:{
      noteStates:()=>[{state:'ready'}],
      addMeeting(row,check){
        host.before?.()
        if(!check())throw Error('cancelled')
        host.writes.push(row)
        return {created:1}
      }
    }}
  const offer=()=>service.offer('a','scope',snapshot)
  const call=b=>service.request(host,b)
  const review=(token=offer(),index=0)=>call({action:'review',offer:token,index})
  const save=ticket=>call({action:'save',ticket,confirm:true})
  return {snapshot,host,start,service,offer,call,review,save,advance:delta=>{elapsed+=delta}}
}

test('only a personal comparison can mint a bounded local offer',()=>{
  const {snapshot,host,call,offer,review,save}=fixture()
  snapshot.view.personal=false
  assert.throws(offer)
  snapshot.view.personal=true
  const token=offer()
  for(const index of [null,-1,1.2,'0',48])
    assert.throws(()=>review(token,index),/invalid/)
  assert.throws(()=>call({action:'review',offer:token,index:0,start:1}),/invalid/)
  assert.throws(()=>save(token),/changed/)
  assert.equal(host.reads,0)
  host.id='b'
  assert.throws(()=>review(token),/changed/)
  host.id='a'
  const {ticket}=review(token,1)
  assert.throws(()=>review(token),/changed/)
  assert.notEqual(ticket,token)
  assert.equal(host.writes.length,0)
  for(const args of [{},{confirm:1},{confirm:true,dueAt:1},{confirm:true,name:'extra'}])
    assert.throws(()=>call({action:'save',ticket,...args}),/invalid/)
  assert.equal(host.writes.length,0)
  assert.deepEqual(save(ticket),{saved:true})
  assert.throws(()=>save(ticket),/changed/)
  const [task]=host.writes
  assert.equal(host.writes.length,1)
  assert.match(task.id,/^td_note_meet_60_[a-f0-9]{48}$/)
  assert.equal(task.title,'預留時間')
  assert.equal(task.dueAt,snapshot.starts[1].start)
  assert.deepEqual(Object.keys(task).sort(),['dueAt','id','prior','title'])
})

test('recheck the list, zone, prior removal, permission and write lease at commit',()=>{
  const changes=[
    f=>f.snapshot.starts[0].start=f.snapshot.now,
    f=>f.snapshot.starts[0].start+=60000,
    f=>f.snapshot.view.slots.reverse(),
    f=>f.snapshot.view.slots[0].allDay=true,
    f=>f.snapshot.first+=18e5,
    f=>f.snapshot.zone='Asia/Taipei',
    f=>f.host.allowed=()=>false,
    f=>f.host.writable=()=>false,
    ...['linked','done','edited','removed'].map(state=>f=>f.host.tasks.noteStates=()=>[{state}]),
    f=>f.host.before=()=>{f.host.writable=()=>false},
    f=>f.host.before=()=>{f.host.allowed=()=>false},
    f=>f.host.before=()=>f.advance(60000),
    f=>f.advance(60000),
    f=>f.advance(-1)
  ]
  for(const change of changes){
    const f=fixture(),{ticket}=f.review()
    change(f)
    assert.throws(()=>f.save(ticket))
    assert.throws(()=>f.save(ticket))
    assert.deepEqual(f.host.writes,[])
  }
  for(const opt of ['edited','done','linked']){
    const f=fixture()
    f.host.tasks.noteStates=()=>[{state:opt}]
    assert.throws(()=>f.review(),/existing/)
  }
  const f=fixture()
  let rev=2
  f.host.tasks.noteStates=()=>[{state:'removed',rev,removed:1700000000000}]
  const old=f.review()
  assert.equal(old.state,'removed')
  rev++
  assert.throws(()=>f.save(old.ticket))
  assert.deepEqual(f.save(f.review().ticket),{saved:true})
})

test('cancelled, stale or evicted tickets cannot re-read the calendar or create tasks',()=>{
  const f=fixture()
  let token=f.offer()
  for(let i=0;i<24;i++)f.offer()
  assert.throws(()=>f.review(token))
  token=f.offer()
  f.advance(120000)
  assert.throws(()=>f.review(token))
  assert.equal(f.host.reads,0)
  let r=f.review()
  assert.deepEqual(f.call({action:'cancel',ticket:r.ticket}),{cancelled:true})
  assert.throws(()=>f.save(r.ticket))
  assert.equal(f.host.reads,1)
  f.snapshot.view.validFor=1000
  token=f.offer()
  f.advance(700)
  r=f.review(token)
  assert.equal(r.validFor,300)
  f.advance(300)
  assert.throws(()=>f.save(r.ticket))
  assert.deepEqual(f.host.writes,[])
})

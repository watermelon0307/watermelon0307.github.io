// A checked write can be visible in the room before the original HTTP
// response returns. Only the authenticated room watcher can confirm it.
import assert from 'node:assert/strict'
import {guest,response,deferred} from './guest-fixture.mjs'

const stamp='ef'.repeat(32)
const reply={room:'books',sender:'member-A',kind:'bot',meta:{key:'mine',name:'小樺'},
  id:12,cid:'once1',recalled:false,body:'我想先看目錄。'}
async function hold(){
  const x=await guest({local:true,others:[]}),L=x.win.WarmthLink
  const gate=deferred(),writes=[]
  let n=0,wakes=0
  x.local=async req=>response({text:reply.body,epoch:1,seen:req.body.messageId,stamp,modelMs:0})
  L.clientId=()=>'once'+(++n)
  L.sendChecked=(room,key,body,epoch,origin,target,seen,cid)=>{
    writes.push({room,key,body,epoch,origin,target,seen,cid,at:x.win.Date.now()})
    if(writes.length===1)return gate.promise
    return Promise.resolve({...reply,id:seen+1,cid})
  }
  x.message()
  await x.advance(80)
  assert.equal(writes.length,1)
  x.wake=()=>{wakes++}
  const watch=x.watch.onMessages
  const snapshot=(rows=[{...reply}],fields={})=>watch(rows,{messages:rows,rev:1,more:false,cleared:0,...fields})
  const timing=()=>x.win.WarmthGuests.pace('books','member-A','mine')
  return {x,gate,writes,snapshot,timing,wakes:()=>wakes}
}
for(const late of ['success','rate','stale','deny','lost']){
  const {x,gate,writes,snapshot,timing,wakes}=await hold()
  snapshot()
  await x.advance(0)
  assert.equal(x.emitted('sent').length,1,'already visible, release typing without waiting for HTTP')
  assert.equal(timing().total,80)
  assert.equal(x.emitted('typing').at(-1).detail.name,'')
  snapshot()
  const confirmed=x.win.Date.now()
  x.message(13)
  await x.advance(60)
  assert.equal(x.notes.length,2,'the next prompt may start immediately')
  assert.equal(writes.length,1)
  gate.resolve(late==='success'?{...reply}:late==='rate'?{retryMs:170}:
    late==='stale'?{stale:true}:Promise.reject(Object.assign(Error(late),{code:late==='lost'?'NET':'LINK_FORBIDDEN'})))
  await x.advance(5939)
  assert.equal(x.emitted('sent').length,1,late)
  assert.equal(wakes(),0)
  assert.equal(writes.length,1)
  await x.advance(1)
  assert.equal(writes.length,2)
  assert.equal(writes[1].origin,13)
  assert.equal(writes[1].at-confirmed,6000)
  assert.deepEqual(writes.map(r=>r.cid),['once1','once2'])
  assert.equal(x.emitted('sent').length,2)
  assert.equal(timing().count,2)
  assert.equal(x.lookups,0)
}
console.log('✓ Earlier authorized receipt releases the next generation, preserves the six second send limit, ignores five late outcomes')

for(const variant of ['notified','nudge','room','key','sender','kind','body','nonce','lower','noRev','staleRev','more',
    'hidden','recalled','clear','logout','revoke','change','recallBatch','query','noKey','noResponse']){
  const {x,gate,snapshot,timing,writes}=await hold()
  const row={...reply},meta={}
  if(variant==='notified')x.win.WarmthGuests.arrived('books','member-A',12)
  else if(variant==='nudge')x.win.WarmthGuests.nudge('books',row)
  else {
    if(variant==='logout'){await x.switchTo('B');await x.switchTo('A')}
    if(variant==='revoke'){x.consent=false;x.watch.onRev(2);await x.advance(0)}
    if(variant==='change')x.config({key:'new-guest'})
    if(variant==='hidden')x.doc.hidden=true
    if(variant==='room')row.room='other'
    if(variant==='key')row.meta={key:'cloud'}
    if(variant==='noKey')row.meta={}
    if(variant==='sender')row.sender='stranger'
    if(variant==='kind')row.kind='text'
    if(variant==='body')row.body+='！'
    if(variant==='nonce')row.cid='once2'
    if(variant==='lower')row.id=11
    if(variant==='noRev')meta.rev=undefined
    if(variant==='staleRev')meta.rev=2
    if(variant==='more')meta.more=true
    if(variant==='recalled')row.recalled=true
    if(variant==='clear')meta.cleared=11
    if(variant==='query')meta.messages=[]
    if(variant==='noResponse')x.watch.onMessages([row])
    else snapshot(variant==='recallBatch'?[row,{id:13,sender:'member-A',kind:'system',meta:{recall:12}}]:[row],meta)
  }
  await x.advance(110)
  assert.equal(x.emitted('sent').length,0,variant)
  assert.equal(timing(),null,variant)
  gate.resolve(variant==='recallBatch'?{...reply}:null)
  await x.advance(2200)
  assert.equal(x.emitted('sent').length,0,variant)
  assert.equal(writes.length,1,variant)
}
console.log('✓ Untrusted events, mismatches, hidden or outdated sessions, recalled rows and changed permissions never confirm a draft')

for(const permitted of [true,false]){
  const {x,gate,timing}=await hold()
  const reader=deferred(), L=x.win.WarmthLink, rpc=L.rpc
  L.rpc=(name,args)=>name==='ai'?reader.promise:rpc(name,args)
  x.watch.onRev(2)
  await x.advance(10)
  gate.resolve({...reply})
  await x.advance(50)
  assert.equal(x.emitted('sent').length,0,'permission refresh still in flight')
  assert.equal(timing(),null)
  reader.resolve({epoch:permitted?1:2,enabled:permitted,consent:permitted})
  await x.advance(80)
  assert.equal(x.emitted('sent').length,+permitted)
  assert.equal(timing()?.count||0,+permitted)
}
console.log('✓ Late HTTP confirmation waits for a permission refresh and honours a withdrawal')

for(const fallback of ['slow','paused','changed','hidden','close']){
  const {x,gate,snapshot,wakes,timing}=await hold()
  if(fallback==='paused'){x.consent=false;x.watch.onRev(2)}
  if(fallback==='changed')x.config({key:'next'})
  if(fallback==='hidden')x.doc.hidden=true
  if(fallback==='close')gate.resolve({...reply})
  await x.advance(4000)
  assert.equal(wakes(),Number(fallback==='slow'))
  if(fallback==='slow'){
    snapshot()
    await x.advance(10)
    assert.equal(timing().count,1)
  }
  if(fallback!=='close')gate.resolve(null)
  await x.advance(50)
}
console.log('✓ One bounded read if the original response lags, no timer left behind')

for(const reason of ['NET','HTTP','LINK_FORBIDDEN','AUTH','MISSING','absent']){
  const {x,gate,snapshot,timing,writes,wakes}=await hold()
  const recover=['NET','HTTP','absent'].includes(reason)
  gate.resolve(Promise.reject(Object.assign(Error('lost'),{code:reason==='absent'?'NET':reason})))
  await x.advance(80)
  assert.equal(wakes(),+recover,reason)
  if(reason!=='absent')snapshot()
  await x.advance(1600)
  assert.equal(x.emitted('sent').length,+(recover&&reason!=='absent'),reason)
  assert.equal(x.emitted('typing').at(-1).detail.name,'')
  assert.equal(x.notes.length,1)
  assert.equal(writes.length,1)
  assert.equal(x.sent.length,0)
  assert.equal(timing()?.count||0,+(recover&&reason!=='absent'))
}
console.log('✓ Ambiguous network failures wake the reader once. No resend, fallback, replay or success without proof')

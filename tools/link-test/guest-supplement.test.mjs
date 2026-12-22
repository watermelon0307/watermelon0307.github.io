// Hold the local endpoint while the real foreground invitation state
// consumes new messages. Only the opaque id of a verified addition may
// cross the boundary, and a second check can still veto that id.
import assert from 'node:assert/strict'
import {guest,response,deferred} from './guest-fixture.mjs'
const invitation={kind:'text',id:11,sender:'person',body:'小樺，明天去哪裡？'}
const other={key:'cloud',owner:'friend',name:'小樺'}
const same={kind:'text',id:12,sender:'person',body:'下午三點開放。'}
for(const key of ['ordinary','owner','recalled','inviteGone','otherRoom','otherKey','otherRole','otherEpoch',
  'target','wrongSender','guest','other','sameName','quoted','named','own','notice','peerQuote',
  'absent','logout','replacement','alreadySeen','pending','inactive','slot','second','again']){
  const x=await guest({local:true,others:[other]})
  const issue=deferred()
  const send=m=>x.watch.onMessages([structuredClone(m)])
  const mine={owner:'member-A',key:'mine',name:'小樺'}
  const author=key==='owner'?mine.owner:'person'
  x.local=()=>issue.promise
  const first={...invitation,sender:author,meta:{to_guest:mine}}
  if(key==='named')delete first.meta
  send(first)
  await x.advance(9700)
  assert.equal(x.notes.length,1,key+' expected a pending request')
  const latest={...same,sender:author}
  if(key==='quoted')latest.reply=first.id
  if(key==='peerQuote')latest.reply=5
  if(key==='other')latest.meta={to_guest:other}
  if(key==='own')latest.meta={to_guest:mine}
  if(key==='sameName')latest.sender='friend'
  if(key==='guest')Object.assign(latest,{kind:'bot',sender:'friend',meta:{key:other.key}})
  if(key==='notice')latest.kind='system'
  if(key!=='absent')send(latest)
  const change=(required,verified=author)=>x.win.WarmthGuests.pendingTurnUpdate(key==='otherRoom'?'theater':'books',
    key==='otherRole'?'ghost':'reader',key==='otherKey'?'cloud':'mine',key==='otherEpoch'?2:1,
    key==='target'?10:11,key==='alreadySeen'?12:11,key==='wrongSender'?'same name':author,required,verified)
  const hint=required=>{const row=change(required);return row?.addition?row.id:0}
  if(key==='own')assert.equal(change()?.invited,true)
  if(key==='sameName'){
    assert.equal(change()?.addition,false)
    assert.equal(change(12,'person'),null)
    assert.equal(change(12,'friend')?.id,12)
  }
  if(key==='recalled'){
    assert.equal(hint(),12)
    x.recall(12)
  }
  if(key==='inviteGone')send({kind:'system',id:13,sender:author,meta:{recall:11}})
  if(key==='logout')await x.switchTo(null)
  if(key==='replacement')x.config({charId:'another'})
  if(key==='inactive')x.doc.hidden=true
  if(key==='pending'){
    issue.resolve(response({text:'明天去看展。',seen:12,epoch:1}))
    await x.advance(20)
  }
  if(key==='second')send({...latest,id:13})
  if(key==='slot')x.config({key:'different'})
  const expected=['ordinary','owner','quoted','named','again','own'].includes(key)?12:key==='second'?13:0
  assert.equal(hint(),expected,key)
  assert.equal(hint(12),expected?12:0,key+' rechecked')
  assert.equal(hint(11),0,key+' already read')
  assert.equal(hint(88),0,key+' unavailable')
  if(key==='again'){
    send({...latest,id:13})
    assert.equal(hint(12),12)
    assert.equal(hint(),13)
    x.recall(13)
    assert.equal(hint(),12)
  }
  await x.switchTo(null)
  issue.resolve(response({text:null}))
  await x.advance(500)
  assert.equal(hint(),0,key+' past session')
}
console.log('✓ Supplement hints require a current room, person, invitation and open reader. No text crosses')

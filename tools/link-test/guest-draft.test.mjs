// Keep the first local read open after the signal fires. A replacement
// must wait for that promise and recheck the whole span before starting.
import assert from 'node:assert/strict'
import {guest,response,deferred} from './guest-fixture.mjs'
const mine={owner:'member-A',name:'小樺',key:'mine'}
const twin={owner:'friend',name:'小樺',key:'cloud'}
const stamp='ac'.repeat(32)
const noAbort=['hidden','quote','twin','secondCall','bot','others','photo','textOnly','otherJob','otherReader',
 'otherRoom','otherSeat','otherEpoch','otherAuthor','seen','named','notice','mixed','noOrigin','badId']
const cancel=['logout','recalled','gone','changed','covered','background','wrongEpoch','wrongSeen','lateOther','failed']
for(const key of [...noAbort,...cancel,'peer','owner','again','every','stale','rewrite','duplicate','prefill']){
  const x=await guest({local:true,others:[twin]})
  const pending=deferred(),retry=deferred(),posted=[]
  const sender=key==='owner'?'member-A':'member-B'
  if(key==='every')x.config({every:true})
  const send=(...msgs)=>x.watch.onMessages(structuredClone(msgs))
  const message=(id,data)=>({id,kind:'text',sender,body:'再帶一張藍紙。',...data})
  const origin=message(11,{body:'小樺，明天摺紙嗎？'})
  if(key!=='textOnly')origin.meta={to_guest:mine}
  let watcher,job
  const attach=()=>x.win.WarmthGuests.watchDraft(key==='otherRoom'?'xxx':'books',key==='otherReader'?'other':'reader',
    key==='otherSeat'?'cloud':'mine',key==='otherEpoch'?2:1,key==='noOrigin'?10:11,key==='seen'?12:11,
    key==='otherAuthor'?'guest':sender,key==='otherJob'?job+1:job)
  x.local=async r=>{
    if(x.notes.length===1){
      job=r.body.draft
      assert(Number.isSafeInteger(job))
      watcher=attach()
      if(key!=='prefill')watcher?.started()
      assert.equal(attach(),null,key+' duplicate listener')
      return pending.promise
    }
    assert.equal(r.body.draft,undefined,key+' rewrite listener')
    assert.equal(attach(),null,key+' rewrite cannot be interrupted')
    return retry.promise
  }
  x.win.WarmthLink.sendChecked=async(...args)=>{
    posted.push(args.slice(0,7))
    if(key==='stale')return {stale:true}
    return {id:21,kind:'bot',body:args[2],cid:args[7],sender:mine.owner,meta:{key:mine.key}}
  }
  send(origin)
  await x.advance(9700)
  assert.equal(x.notes.length,1,key)
  if(key==='hidden')x.doc.hidden=true
  const add=message(12)
  if(key==='badId')add.id=12.5
  if(key==='quote')add.reply=11
  if(key==='twin')add.meta={to_guest:twin}
  if(key==='secondCall')add.meta={to_guest:mine}
  if(key==='named')add.body='小樺，還有呢？'
  if(key==='bot')Object.assign(add,{kind:'bot',sender:'friend',meta:{key:'cloud'}})
  if(key==='others')add.sender='friend'
  if(key==='photo')add.kind='image'
  if(key==='notice')add.kind='system'
  if(key==='mixed')send(add,message(13,{sender:'friend'}))
  else send(add)
  if(noAbort.includes(key)){
    assert(!watcher?.signal.aborted,key+' should leave the first stream alone')
    pending.resolve(response({text:null}))
    await x.advance(0)
    assert.equal(posted.length,0,key)
    continue
  }
  if(key==='prefill'){
    assert.equal(watcher.signal.aborted,false)
    await x.advance(3000)
    assert.equal(x.notes.length,1)
    watcher.started()
    watcher.started()
  }
  assert.equal(watcher?.signal.aborted,true,key)
  const target=key==='again'?13:12
  if(key==='again')send(message(13))
  if(key==='duplicate')send(add)
  if(key==='logout')await x.switchTo('B')
  if(key==='recalled')x.recall(12)
  if(key==='gone')send(message(13,{kind:'system',meta:{recall:11}}))
  if(key==='changed')x.config({charId:'other'})
  if(key==='background')x.doc.hidden=true
  if(key==='lateOther')send(message(13,{sender:'friend'}))
  if(key==='covered')send(message(13,{kind:'bot',meta:{key:'mine'},sender:mine.owner}))
  await x.advance(3100)
  assert.equal(x.notes.length,1,key+' no overlapping reads')
  pending.resolve(response(key==='failed'?{text:null,error:'network'}:
    {interrupted:true,seen:key==='wrongSeen'?12:11,epoch:key==='wrongEpoch'?2:1,modelMs:80}))
  await x.advance(200)
  if(cancel.includes(key)){
    assert.equal(x.notes.length,1,key+' no retry')
    assert.equal(posted.length,0,key+' discarded')
    continue
  }
  assert.equal(x.notes.length,2,key)
  assert.equal(x.notes[1].body.replaceAfter,11,key)
  assert.equal(x.notes[1].body.messageId,target,key)
  assert.equal(x.notes[1].body.origin,11,key)
  if(key==='rewrite')send(message(13))
  retry.resolve(response({text:'藍紙好，明天見。',epoch:1,seen:target,stamp,modelMs:45}))
  await x.advance(25000)
  assert.equal(x.notes.length,2,key+' one rewrite at most')
  assert.deepEqual(posted,key==='rewrite'?[]:[['books','mine','藍紙好，明天見。',1,11,target,target]],key)
  assert.equal(x.emitted('sent').length,['stale','rewrite'].includes(key)?0:1,key)
  assert.equal(x.sent.length,0,key+' no blind fallback')
  if(posted.length&&key!=='stale'){
    const times=x.win.WarmthGuests.timing('books','member-A','mine')
    assert.equal(times.model,125,key+' time includes both attempts')
    assert.equal(times.total,times.model+times.prepare+times.wait+times.post+times.queue)
  }
}
console.log('✓ Draft interruption is scoped to one checked request, waits for stop, and validates again before reuse')

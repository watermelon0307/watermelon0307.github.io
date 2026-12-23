// Exercise delivery time with the actual guest scheduler and a monotonic
// test clock. No speaker names or content are part of the timing payload.
import assert from 'node:assert/strict'
import { guest, response, deferred } from './guest-fixture.mjs'

const room='books',owner='member-A',key='mine',identity=[room,owner,key]
const seat={name:'小樺',owner,key},stamp='ac'.repeat(32)
const ack=(id,body)=>({id,body,kind:'bot',sender:owner,meta:{key}})
const ask=(x,id=11)=>x.watch.onMessages([{sender:'member-B',kind:'text',id,body:'小樺，明天摺紙嗎？',meta:{to_guest:seat}}])
const elapsed=(x,ms,data)=>new Promise(ok=>x.win.setTimeout(()=>ok(response(data)),ms))

for(const wpm of [0,60,70,80]){
  const x=await guest({local:true})
  x.config({groupRole:{wpm}})
  const G=x.win.WarmthGuests,text='帶⭐和🌅！'
  const target=wpm?Math.round(5*12000/wpm):155
  const info=()=>G.pace(...identity)
  x.local=()=>elapsed(x,155,{text,epoch:1,seen:11,stamp,modelMs:153,firstOutputMs:42})
  x.win.WarmthLink.sendChecked=async(r,k,body)=>ack(12,body)
  ask(x)
  await x.advance(47+target)
  assert.equal(info(),null)
  await x.advance(1)
  const total=48+target
  assert.deepEqual({...info()},{wpm:Math.round(5*120000/total)/10,total,model:153,first:42,rate:wpm,revised:false,count:1,median:total})
  assert.equal(G.timing(...identity).total,total)
  info().model=0
  assert.equal(info().model,153,'immutable measurements')
  for(const invalid of [['elsewhere',owner,key],[room,'member-B',key],[room,owner,'other'],[room,owner,undefined]]){
    assert.equal(G.pace(...invalid),null)
    assert.equal(G.clearPace(...invalid),false)
  }
  assert(info())
  const settings=x.win.localStorage.getItem('warmth.link.guest.'+owner)
  assert(G.clearPace(...identity))
  assert.equal(info(),null)
  assert.equal(G.timing(...identity),null)
  assert.equal(x.win.localStorage.getItem('warmth.link.guest.'+owner),settings)
  assert.equal(G.localProfile(owner,room,{charId:'reader',key}).wpm,wpm)
}

for(const reset of ['session','epoch','denied','seat','erased','legacy']){
  const x=await guest({local:true}),G=x.win.WarmthGuests
  const times=[822,101,551,703,310,254]
  const medians=[822,462,551,627,551,310]
  const before=Array.from({length:x.win.localStorage.length},(_,i)=>x.win.localStorage.getItem(x.win.localStorage.key(i)))
  const text='保留這次的紙船。'
  let id=9
  x.win.WarmthLink.sendChecked=async(r,k,body)=>ack(id+1,body)
  for(let i=0;i<times.length;i++){
    id+=2
    x.local=()=>elapsed(x,times[i],{text,epoch:1,seen:id,stamp,modelMs:81,firstOutputMs:[undefined,-1,null,82,1.5,0][i]})
    ask(x,id)
    await x.advance(9100)
    const z=G.pace(...identity)
    assert.equal(z.count,Math.min(i+1,5))
    assert.equal(z.first,i===5?0:null)
    assert.equal(z.median,medians[i]+48)
    assert(!JSON.stringify(z).includes(text))
  }
  assert.deepEqual(Array.from({length:x.win.localStorage.length},(_,i)=>x.win.localStorage.getItem(x.win.localStorage.key(i))),before)
  if(reset==='legacy'){
    x.win.WarmthLink.sendChecked=async()=>ack(id+1)
    id+=2
    x.local=()=>elapsed(x,54,{text,epoch:1,seen:id,stamp,modelMs:48})
    ask(x,id)
    await x.advance(9100)
    assert.equal(G.timing(...identity).model,48)
    assert.equal(G.pace(...identity),null,'older server must not inherit the last measured speed')
    continue
  }
  if(reset==='erased')x.watch.onClear(id+1)
  if(reset==='session')await x.switchTo('B')
  if(reset==='seat')x.config({charId:'other'})
  if(reset==='epoch'||reset==='denied'){
    if(reset==='epoch')x.epoch++
    else x.consent=false
    x.watch.onRev()
    assert.equal(G.pace(...identity),null)
    await x.advance(0)
    x.consent=true
    x.watch.onRev()
    await x.advance(0)
  }
  assert.equal(G.pace(...identity),null,reset)
  assert.equal(G.timing(...identity),null,reset)
}

for(const kind of ['stale','recalled','noBody','changed','failed','other']){
  const x=await guest({local:true})
  x.local=()=>elapsed(x,20,{text:'摺船吧。',epoch:1,seen:11,stamp,modelMs:20})
  x.win.WarmthLink.sendChecked=async(r,k,body)=>{
    if(kind==='stale')return {stale:true}
    if(kind==='failed')throw Error('not sent')
    const row=ack(12,body)
    if(kind==='recalled')row.recalled=true
    if(kind==='noBody')delete row.body
    if(kind==='changed')row.body='更正'
    if(kind==='other')row.sender='member-B'
    return row
  }
  ask(x)
  await x.advance(8000)
  assert.equal(x.win.WarmthGuests.pace(...identity),null,kind)
}

// Two reads may be necessary but a verified continuation should not
// restart the pacing timer. It must still wait for the server cooldown.
for(const kind of ['short','long','cooldown','first']){
  const x=await guest({local:true}),G=x.win.WarmthGuests
  x.config({groupRole:{wpm:80}})
  const pending=deferred(),sent=[]
  const text='明天一起帶藍色紙船。'
  const goal=Array.from(text).length*150
  let listener
  x.local=async r=>{
    if(r.body.messageId===9)return response({text:'好。',epoch:1,stamp,seen:9})
    if(r.body.messageId===11){
      listener=G.watchDraft(room,'reader',key,1,11,11,'member-B',r.body.draft)
      if(kind!=='first')listener.started()
      return pending.promise
    }
    assert.equal(r.body.replaceAfter,11)
    return elapsed(x,180,{text,epoch:1,stamp,seen:12,modelMs:151,firstOutputMs:71})
  }
  x.win.WarmthLink.sendChecked=async(r,k,body,e,start,trigger,seen)=>{
    sent.push({start,trigger,seen,body,when:x.win.Date.now()})
    return ack(seen+1,body)
  }
  if(kind==='cooldown'){
    ask(x,9)
    await x.advance(500)
    assert.equal(sent.length,1)
  }
  const start=x.win.Date.now(),spent=kind==='long'?2100:782
  ask(x)
  await x.advance(48+spent)
  x.watch.onMessages([{sender:'member-B',kind:'text',id:12,body:'再帶一張藍紙。'}])
  if(kind==='first')listener.started()
  assert(listener.signal.aborted)
  pending.resolve(response({interrupted:true,seen:11,epoch:1,modelMs:205}))
  const due=kind==='cooldown'?sent[0].when+6000-start:48+Math.max(goal,spent+180)
  await x.advance(due-48-spent-1)
  assert(!sent.some(s=>s.start===11))
  await x.advance(1)
  assert.deepEqual(sent.filter(s=>s.start===11),[{start:11,trigger:12,seen:12,body:text,when:start+due}])
  assert.equal(G.timing(...identity).model,356)
  const v=G.pace(...identity)
  assert.equal(v.model,151)
  assert.equal(v.first,71)
  assert.equal(v.revised,true)
  assert.equal(v.total,due)
}
// If the first response was buffered or is already waiting in the
// typing window, carry that time only for the original, verified speaker.
for(const kind of ['buffered','waiting','another','readdress','quote','hidden','unguarded','unstamped']){
  const x=await guest({local:true}),G=x.win.WarmthGuests
  x.config({groupRole:{wpm:60},every:kind==='another'})
  const text='明天一起帶藍色紙船。',sent=[]
  const carry=kind==='buffered'||kind==='waiting'
  x.local=r=>{
    if(r.body.messageId===11){
      if(kind!=='unguarded'){
        const draft=G.watchDraft(room,'reader',key,1,11,11,'member-B',r.body.draft)
        assert(draft)
        if(kind!=='buffered')draft.started()
      }
      return elapsed(x,kind==='buffered'?1050:150,{text:'十張白紙夠不夠呢？',epoch:1,stamp:kind==='unstamped'?undefined:stamp,seen:11})
    }
    return elapsed(x,110,{text,stamp,epoch:1,seen:12})
  }
  x.win.WarmthLink.sendChecked=async(r,k,body,e,start,trigger,seen)=>{
    sent.push({body,trigger,seen,when:x.win.Date.now()})
    return ack(seen+1,body)
  }
  const begin=x.win.Date.now()
  ask(x)
  await x.advance(948)
  assert.equal(sent.length,0)
  const add={id:12,kind:'text',sender:'member-B',body:'要藍色的。'}
  if(kind==='another')add.sender='member-C'
  if(kind==='readdress')add.meta={to_guest:seat}
  if(kind==='quote')add.reply=11
  if(kind==='hidden')x.doc.hidden=true
  x.watch.onMessages([add])
  await x.advance(5000)
  assert(x.notes.length<=2)
  if(kind==='hidden'){
    assert(!x.notes[1]?.body.replaceAfter)
    continue
  }
  assert.equal(x.notes.length,2,kind)
  assert.equal(x.notes[1].body.replaceAfter,carry?11:undefined,kind)
  const due=begin+(carry?48:948)+Array.from(text).length*200
  assert.deepEqual(sent,[{trigger:12,seen:12,when:due,body:text}],kind)
}
console.log('✓ Local pace and elapsed median use successful deliveries only. One typing window, current consent and server cooldown preserved.')

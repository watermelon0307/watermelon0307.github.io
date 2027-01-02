// Exercise the real client queue with its disposable room, fake clock and local reply endpoint.
import assert from 'node:assert/strict'
import {guest,deferred} from './guest-fixture.mjs'

const peer={owner:'friend',key:'aa',name:'阿青'}
const named={...peer,every:false}
const known={...named,every:true}
const message=(id=11,body='大家到哪裡了？')=>({id,sender:'reader-b',kind:'text',body})
async function group(){
  const x=await guest({local:true,others:[peer]})
  x.config({every:true})
  function refresh(){
    const gate=deferred()
    const api=x.win.WarmthLink,old=api.rpc
    api.rpc=(name,...args)=>name==='ai'?gate.promise:old(name,...args)
    x.watch.onRev()
    return (rows,patch={})=>gate.resolve({consent:true,enabled:true,epoch:x.epoch,guests:rows,...patch})
  }
  function send(line=message()){x.watch.onMessages([line])}
  function visible(on){x.doc.hidden=!on;x.doc.dispatchEvent(new Event('visibilitychange'))}
  return {x,refresh,send,visible}
}

{
  const {x,refresh,send}=await group()
  const allow=refresh()
  send()
  await x.advance(700)
  assert.equal(x.notes.length,0,'waiting for consent')
  allow([named])
  await x.advance(0)
  assert.equal(x.notes.length,1,'a mention-only seat is not a reason to wait after the read')
  assert.equal(x.notes[0].body.messageId,11)
  await x.advance(5000)
  assert.equal(x.notes.length,1,'one generation after rescheduling')
}
{
  const {x,send,visible}=await group()
  send()
  await x.advance(1100)
  visible(false)
  await x.advance(1300)
  visible(true)
  await x.advance(1999)
  assert.equal(x.notes.length,0,'an unknown seat keeps its turn across a short hide')
  await x.advance(1)
  assert.equal(x.notes.length,1,'elapsed time counts once')
}

{
  const {x,refresh,send}=await group()
  refresh()([named])
  await x.advance(0)
  const allow=refresh()
  send()
  await x.advance(900)
  allow([known])
  await x.advance(3499)
  assert.equal(x.notes.length,0,'a newly eligible earlier seat also counts')
  await x.advance(1)
  assert.equal(x.notes.length,1)
}
{
  const {x,refresh,send}=await group()
  const allow=refresh()
  send(message(11,'阿青、小樺，晚點去哪裡？'))
  await x.advance(800)
  allow([named])
  await x.advance(2499)
  assert.equal(x.notes.length,0,'a named participant retains priority')
  await x.advance(1)
  assert.equal(x.notes.length,1)
}
for(const reason of ['recalled','disabled','consent','epoch','account','gone','hidden']){
  const {x,refresh,send,visible}=await group()
  const allow=refresh()
  send()
  await x.advance(100)
  if(reason==='recalled')x.recall()
  if(reason==='account')await x.switchTo('B')
  if(reason==='gone')x.watch.onGone()
  if(reason==='hidden')visible(false)
  const change={disabled:{enabled:false},consent:{consent:false},epoch:{epoch:2}}
  allow([named],change[reason])
  await x.advance(8000)
  assert.equal(x.notes.length,0,reason+' did not generate a reply')
  if(reason==='hidden'){
    visible(true)
    await x.advance(1)
    assert.equal(x.notes.length,1,'visible again inside the valid turn')
  }
}
{
  const {x,refresh,send}=await group()
  const older=refresh()
  send()
  await x.advance(40)
  const latest=refresh()
  await x.advance(90)
  older([named])
  await x.advance(500)
  assert.equal(x.notes.length,0,'an out-of-order read cannot resume the queue')
  latest([named])
  await x.advance(0)
  assert.equal(x.notes.length,1)
}
console.log('✓ 群聊等候期間重新確認公開順位，保留點名、未知順位、撤回與主人授權')

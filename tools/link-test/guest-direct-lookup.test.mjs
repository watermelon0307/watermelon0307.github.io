import assert from 'node:assert/strict'
import {guest,response,sandbox,deferred} from './guest-fixture.mjs'
const u=await guest()
u.ask=async()=>response({skip:true})
u.cards=[]
u.nudge(7)
await u.advance(75)
assert.equal(u.requests.length,0)
u.cards=[{key:'cloud',owner:'friend',mine:false,every:true}]
u.win.WarmthGuests.nudge('books',{id:8,sender:'member-A',kind:'text',body:'阿青，選哪本？',
  meta:{to_guest:{owner:'friend',key:'cloud',name:'阿青'}}})
await u.advance(150)
assert.equal(u.requests.length,1,'the first explicit question after enabling a previously unshared card must reach the away checker')
console.log('✓ The old empty room card list did not suppress a new explicit invitation')

// Two real receipts in the same event turn. Only the author, exact owner,
// character key, display name and numeric message ID can match.
const seat=(id=11,owner='friend')=>({id,sender:'member-A',owner,key:'cloud',name:'阿青'})
const a=seat(), b=seat(12,'twin')
const send=(x,r=a,room='books')=>{
  const {owner,key,name,id,sender}=r
  x.win.WarmthGuests.nudge(room,{id,sender,kind:'text',body:'阿青，選哪本？',meta:{to_guest:{owner,key,name}}})
}
async function watch(lookup,local=false) {
  const x=await guest({local,others:[a,b]})
  const L=x.win.WarmthLink, rpc=L.rpc
  x.queries=[]
  x.ask=async()=>response({skip:true})
  L.rpc=async(name,args,signal)=>{
    if(name!=='direct_checks')return rpc(name,args,signal)
    x.queries.push(JSON.parse(JSON.stringify(args)))
    x.signal=signal
    return lookup(args,signal)
  }
  return x
}
for(const results of [[a,b],[b,a],[a],[b],[]]){
  const held=deferred(),x=await watch(()=>held.promise)
  send(x);send(x);send(x,b)
  await x.advance(90)
  send(x,b);send(x)
  await x.advance(0)
  assert.deepEqual(x.queries,[{p_room:'books',p_ids:[11,12]}])
  assert.equal(x.requests.length,0)
  held.resolve(results)
  await x.advance(1)
  assert.deepEqual(x.requests.map(r=>r.body),results.map(r=>({room:'books',owner:r.owner,trigger:r.id})))
  assert(!x.rpc.includes('guest_cards'))
}
for(const invalid of [undefined,null,{},true,[null],[a,a],[a,b,b],[{...a,id:'11'}],
    [{...a,sender:'member-B'}],[{...a,key:'stale'}],[{...a,name:'阿藍'}],[{...a,owner:'twin'}],
    [a,{...b,id:13}],[a,{...b,name:'小藍'}]]){
  const x=await watch(()=>invalid)
  send(x);send(x,b);await x.advance(20000)
  assert.equal(x.requests.length+x.rpc.length,0)
}
for(const mode of ['switch','switchBack','logout','stale','timeout','retract','watcher','cleared','clearChat','queued','cancelNow']){
  const held=deferred(),x=await watch(()=>held.promise,['watcher','cleared'].includes(mode))
  const G=x.win.WarmthGuests
  send(x)
  if(mode==='cancelNow')G.retract('books',11)
  await x.advance(1)
  if(mode==='switch'||mode==='switchBack')await x.switchTo('B')
  if(mode==='switchBack')await x.switchTo('A')
  if(mode==='logout')await x.switchTo('')
  if(mode==='stale')x.user='B'
  if(mode==='timeout')await x.advance(15001)
  if(mode==='watcher')x.recall(11)
  if(mode==='cleared')x.watch.onClear(11)
  if(mode==='retract')G.retract('books',11)
  if(mode==='clearChat')G.retract('books',13,true)
  if(['switch','switchBack','logout','timeout'].includes(mode))assert(x.signal.aborted,mode)
  if(mode==='cancelNow')assert.equal(x.queries.length,0)
  held.resolve([a])
  await x.advance(2)
  if(mode==='queued')G.retract('books',11)
  await x.advance(18000)
  assert.equal(x.requests.length+x.emitted('sent').length,0,mode)
}
for(const phase of ['checking','answer','retry']){
  const held=deferred(),x=await watch(()=>phase==='checking'?held.promise:[a,b])
  const G=x.win.WarmthGuests
  x.ask=async r=>r.body.trigger!==11?response({skip:true}):phase==='retry'?response({again:8000}):held.promise
  send(x);send(x,b)
  await x.advance(90)
  G.retract('elsewhere',12,true)
  G.retract('books',11)
  if(phase==='answer')assert(x.requests[0].signal.aborted)
  held.resolve(phase==='checking'?[a,b]:response({msg:{kind:'bot',sender:a.owner,id:19,body:'舊回覆'}}))
  await x.advance(21000)
  assert.deepEqual(x.requests.map(r=>r.body.trigger),phase==='checking'?[12]:[11,12])
  assert.equal(x.emitted('sent').length,0,phase)
  assert.equal(G.typing('books'),'')
}
console.log('✓ 一次核對兩席，不接受冒名或過期回條，撤回只取消該題，清除、逾時、登出、切換帳號和晚到的回覆均不會誤發')
for(const code of ['MISSING','NET','AUTH','LINK_FORBIDDEN','HTTP']){
  const x=await watch(()=>{throw Object.assign(Error(code),{code})})
  send(x)
  await x.advance(20000)
  assert.equal(x.rpc.length+x.requests.length,0,code)
}
for(const status of [200,400,401,403,404,429,500,503])for(const code of ['PGRST202','42883','OTHER']){
  const x=sandbox(),{win}=x
  win.YowenID={mode:'supabase',session:()=>({id:'A'}),accessToken:async()=>'fixture'}
  win.fetch=async()=>response({code,message:'missing'},status)
  x.load('link-api')
  const result=await win.WarmthLink.rpc('direct_checks',{p_room:'books',p_ids:[11]}).then(()=>'ok',e=>e.code)
  assert.equal(result==='DIRECT_CHECK_MISSING',status===404&&code==='PGRST202',status+' '+code)
}
for(const mode of ['legacy','empty','unknown','mismatch','late','identity']){
  const x=await guest(),L=x.win.WarmthLink,old=L.rpc,hold=deferred()
  let rooms=0
  x.ask=async()=>response({skip:true})
  L.room=async()=>{rooms++;return {guests:[a,b]}}
  L.rpc=async(name,...rest)=>name==='guest_cards'?hold.promise:old(name,...rest)
  if(mode==='identity')L.ready=async()=>({state:'offline',me:{id:a.sender}})
  send(x,mode==='mismatch'?{...a,sender:'not-me'}:a)
  await x.advance(90)
  assert.equal(rooms,1,'legacy seat and card requests start in parallel')
  if(mode==='late')await x.advance(15000)
  hold.resolve(mode==='empty'?[]:mode==='unknown'?[b]:[a])
  await x.advance(2)
  assert.equal(x.requests.length,Number(mode==='legacy'),mode)
}
console.log('✓ 只在 404 搭配 PGRST202 時才平行核對舊版資料，網路、權限或身分異常不繞過檢查')
{
  const x=await guest(),L=x.win.WarmthLink,old=L.rpc
  x.ask=async()=>response({skip:true})
  send(x)
  await x.advance(100)
  let tries=0
  L.rpc=(name,...args)=>{
    if(name!=='direct_checks')return old(name,...args)
    tries++
    return [seat(13)]
  }
  send(x,seat(12))
  await x.advance(200)
  assert.equal(tries,0)
  assert.equal(x.requests.length,2)
  await x.advance(120000)
  send(x,seat(13))
  await x.advance(120)
  assert.equal(tries,1)
  assert.equal(x.requests.length,3)
}
console.log('✓ 同一登入期間後端更新後，兩分鐘後下一次點名就能重新使用單次查詢')

for(const mode of ['504','502','503','408','offline','watchdog','recalled','renewed','skip','403','429','501']){
  const held=deferred(), x=await watch(()=>[a])
  x.ask=async()=>held.promise
  send(x); send(x)
  await x.advance(1250)
  assert.equal(x.requests.length,1)
  const G=x.win.WarmthGuests
  if(mode==='recalled')G.retract('books',11)
  if(mode==='renewed'){await x.switchTo('B');await x.switchTo('A')}
  if(mode==='watchdog')await x.advance(150001)
  if(mode==='offline')held.resolve(Promise.reject(new TypeError('connection dropped')))
  else held.resolve(mode==='skip'?response({skip:true}):response({error:'do not pass this text'},Number(mode)||504))
  await x.advance(180000)
  const errors=x.emitted('unconfirmed').map(e=>JSON.parse(JSON.stringify(e.detail)))
  const expected=['504','502','503','408','offline','watchdog'].includes(mode)
  assert.deepEqual(errors,expected?[{room:'books',id:11}]:[],mode)
  assert.equal(x.requests.length,1,mode)
  assert.equal(x.emitted('sent').length,0)
  assert.equal(G.typing('books'),'')
}
console.log('✓ 點名等不到回覆時只通知送出這則提問的頁面，終止、撤回和帳號更換不誤報，不重送或傳出後端錯誤')

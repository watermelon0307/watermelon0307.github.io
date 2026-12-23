import assert from 'node:assert/strict'
import {guest,response,sandbox,deferred} from './guest-fixture.mjs'

const a={owner:'friend',key:'book',name:'阿青',source:8}
const b={...a,owner:'other',source:null}
const writer='member-A',room='books'
const row=(seat=a,id=11)=>({...seat,id,sender:writer})
const trigger={id:11,sender:writer,kind:'text',body:'下一章呢？',reply:8}
function send(x,seats=[a],text={}){
  x.win.WarmthGuests.nudge(room,{...trigger,...text},{replyOwner:a.owner,replyKey:a.key,calls:seats})
}
async function setup(lookup){
  const x=await guest({others:[a,b]}),L=x.win.WarmthLink,rpc=L.rpc
  x.queries=[]
  x.ask=async()=>response({skip:true})
  L.rpc=async(name,args,signal)=>{
    if(name!=='call_checks')return rpc(name,args,signal)
    x.queries.push(JSON.parse(JSON.stringify(args)))
    x.signal=signal
    return lookup(args,signal)
  }
  return x
}
for(const named of [false,true]){
  const held=deferred(),seat=named?b:a
  const x=await setup(()=>held.promise)
  x.cards=[]
  x.win.WarmthGuests.nudge(room,{...trigger,reply:null,id:10})
  await x.advance(250)
  assert.deepEqual(x.rpc,['guest_cards'])
  x.cards=[a,b]
  const call=()=>send(x,[seat],named?{reply:null,body:'阿青，下一章呢？'}:{})
  call();call()
  await x.advance(120)
  assert.deepEqual(x.queries,[{p_room:room,p_id:11}])
  assert(!x.requests.length)
  held.resolve([row(seat)])
  await x.advance(0)
  assert.deepEqual(x.requests.map(r=>r.body),[{owner:seat.owner,room,trigger:11}])
  call()
  await x.advance(20100)
  assert.equal(x.queries.length,1)
  assert.equal(x.requests.length,1)
  assert.deepEqual(x.rpc,['guest_cards'])
}
console.log('✓ 剛啟用代答就能引用或喊名字，核對只送房間和訊息編號，等待查詢的時間抵扣候位，不重送')

for(const matches of [[row(a),row(b)],[row(b),row(a)],[row(a)],[row(b)],[]]){
  const x=await setup(()=>matches)
  send(x,[a,b],{body:'阿青，你們看哪一章？'})
  await x.advance(250)
  assert.equal(x.queries.length,1)
  assert.deepEqual(x.requests.map(r=>r.body.owner),matches.map(r=>r.owner).sort())
}
for(const bad of [undefined,null,true,{},[null],[row(b)],[row(),row()],[row(),row(b)],
    [row(a,12)],[row(a,'11')],...[{sender:'member-B'},{source:7},{source:null},
    {source:undefined},{owner:writer},{key:'another'},{name:'小青'}].map(y=>[{...row(),...y}])]){
  const x=await setup(()=>bad)
  send(x)
  await x.advance(20000)
  assert.equal(x.rpc.length+x.requests.length,0)
}
for(const [seats,text] of [[[]],[[null]],[[a,a]],[[a],{edited:true}],[[a],{recalled:true}],[[a],{reply:7}],
    [[a],{id:8}],[[a],{id:'11'}],[[a],{meta:{answered:1}}],[[b]],[[{...a,source:7}]],
    [[{...a,key:''}]],[[{...a,name:null}]],[[{...a,owner:writer}]],[[{...a,owner:b.owner}]]]){
  const x=await setup(()=>[row()])
  send(x,seats,text)
  await x.advance(400)
  assert.equal(x.queries.length+x.rpc.length+x.requests.length,0)
}
console.log('✓ 同名同代號依邀請人分開，同時引用和叫名各接一次，來源、身分或回條異常時不啟動代答')

for(const mode of ['switch','switchBack','timeout','logout','stale','trigger','source','clear','queued','before']){
  const held=deferred(),x=await setup(()=>held.promise),G=x.win.WarmthGuests
  if(mode==='before')G.retract(room,8)
  send(x)
  await x.advance(1)
  if(mode.startsWith('switch'))await x.switchTo('B')
  if(mode==='switchBack')await x.switchTo('A')
  if(mode==='logout')await x.switchTo('')
  if(mode==='stale')x.user='B'
  if(mode==='timeout')await x.advance(15001)
  if(mode==='trigger')G.retract(room,11)
  if(mode==='source')G.retract(room,8)
  if(mode==='clear')G.retract(room,9,true)
  if(mode==='before')assert.equal(x.queries.length,0)
  else if(!['queued','stale'].includes(mode))assert(x.signal.aborted,mode)
  held.resolve([row()])
  await x.advance(1)
  if(mode==='queued')G.retract(room,8)
  await x.advance(21000)
  assert.equal(x.requests.length+x.emitted('sent').length,0,mode)
  assert.equal(G.typing(room),'')
}
for(const phase of ['check','ask','retry']){
  const held=deferred(),matches=[row(),row(b)]
  const x=await setup(()=>phase==='check'?held.promise:matches),G=x.win.WarmthGuests
  x.ask=async r=>r.body.owner!==a.owner?response({skip:true}):phase==='retry'?response({again:8000}):held.promise
  send(x,[a,b],{body:'阿青，下一章呢？'})
  await x.advance(110)
  G.retract('another',12,true)
  G.retract(room,8)
  if(phase==='ask')assert(x.requests[0].signal.aborted)
  held.resolve(phase==='check'?matches:response({msg:{kind:'bot',sender:a.owner,id:22,body:'晚到的話'}}))
  await x.advance(20000)
  assert.deepEqual(x.requests.map(r=>r.body.owner),phase==='check'?[b.owner]:[a.owner,b.owner])
  assert.equal(x.emitted('sent').length,0)
  assert.equal(G.typing(room),'')
}
console.log('✓ 取消、逾時、換帳號或清空時不發文，原話撤回時會中止引用，保留同一句中另外指名的人')

for(const code of ['MISSING','NET','AUTH','LINK_FORBIDDEN','HTTP','DIRECT_CHECK_MISSING']){
  const x=await setup(()=>{throw Object.assign(Error(code),{code})})
  send(x)
  await x.advance(20000)
  assert.equal(x.rpc.length+x.requests.length,0,code)
}
for(const status of [200,400,401,403,404,429,500,503])for(const code of ['PGRST202','42883','OTHER']){
  const x=sandbox(),{win}=x
  win.YowenID={mode:'supabase',session:()=>({id:'A'}),accessToken:async()=>'fixture'}
  win.fetch=async()=>response({code,message:'missing'},status)
  x.load('link-api')
  const result=await win.WarmthLink.rpc('call_checks',{p_room:room,p_id:11}).then(()=>'ok',e=>e.code)
  assert.equal(result==='CALL_CHECK_MISSING',status===404&&code==='PGRST202',status+' '+code)
}
for(const mode of ['legacy','empty','renamed','wrong','removed','identity','notGroup','late']){
  const x=await setup(()=>{throw Object.assign(Error('missing'),{code:'CALL_CHECK_MISSING'})})
  const hold=deferred(),L=x.win.WarmthLink,old=L.rpc
  let rooms=0
  L.rpc=(name,...args)=>name==='guest_cards'?hold.promise:old(name,...args)
  L.room=async()=>{rooms++;return {kind:mode==='notGroup'?'direct':'group',
    guests:mode==='renamed'?[{...a,name:'小青'}]:mode==='removed'?[b]:[a,b]}}
  if(mode==='identity')L.ready=async()=>({state:'ok',me:{id:'member-B'}})
  send(x)
  await x.advance(75)
  assert.equal(rooms,1)
  if(mode==='late')await x.advance(15000)
  hold.resolve(mode==='empty'?[]:mode==='wrong'?[b]:[a])
  await x.advance(10)
  assert.equal(x.requests.length,Number(mode==='legacy'),mode)
}
{
  let ready=false
  const x=await setup(({p_id})=>{
    if(ready)return [row(a,p_id)]
    throw Object.assign(Error('missing'),{code:'CALL_CHECK_MISSING'})
  })
  const L=x.win.WarmthLink
  L.room=async()=>({kind:'group',guests:[a]})
  x.cards=[a]
  send(x);await x.advance(100)
  ready=true
  send(x,[a],{id:12});await x.advance(100)
  assert.equal(x.queries.length,1)
  assert.equal(x.requests.length,2)
  await x.advance(120000)
  send(x,[a],{id:13});await x.advance(100)
  assert.equal(x.queries.length,2)
  assert.equal(x.requests.length,3)
}
console.log('✓ 僅明確缺少介面時使用舊版即時核對，兩分鐘後恢復單次查詢，身分或權限異常不會略過')

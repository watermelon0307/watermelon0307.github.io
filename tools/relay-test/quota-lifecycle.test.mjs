// Real quota client with delayed, disposable read responses. No model calls.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {getEventListeners} from 'node:events'
import {setImmediate as tick} from 'node:timers/promises'

const source=readFileSync(new URL('../../yw-official.js',import.meta.url),'utf8')
const frames=[],charges=[]
const doc=new EventTarget()
const events=new EventTarget()
const timers=new Map(),polls=new Map(),requests=[],wallet=[]
let serial=0,account='first',membership
const deferred=()=>{
  let finish,fail
  const promise=new Promise((ok,no)=>{finish=ok;fail=no})
  return {finish,fail,promise}
}
const env=vm.createContext({
  crypto:globalThis.crypto,URL,Request,Response,AbortController,Headers,TextDecoder,CustomEvent,TransformStream,ReadableStream,
  YWLen:{paid(rc,coins){
    charges.push([rc,coins])
    events.dispatchEvent(new CustomEvent('yw-len-paid',{detail:{rc,coins}}))
  }},
  location:new URL('https://warmth.test/'),navigator:{onLine:true},
  document:doc,
  addEventListener:events.addEventListener.bind(events),
  removeEventListener:events.removeEventListener.bind(events),
  dispatchEvent:events.dispatchEvent.bind(events),
  setInterval:(f,d)=>{polls.set(d,f);return d},
  clearInterval:d=>polls.delete(d),
  setTimeout(f,ms){timers.set(++serial,{f,ms});return serial},
  clearTimeout:key=>timers.delete(key),
  YOWEN_AUTH_CONFIG:{supabaseUrl:'https://warmth.test'},
  localStorage:{
    getItem:key=>key==='yowen_supabase_auth_v1'?
      JSON.stringify({user:{id:account},access_token:'test-'+account}):
      key==='warmth.membership.v1'?membership:null,
    setItem(key,value){if(key==='warmth.membership.v1')membership=value}
  },
  fetch(input){
    if(typeof input==='string')return Promise.resolve(Response.json({ready:false}))
    const route=new URL(input.url).pathname.split('/llm')[1]
    if(route==='/v1/chat/completions'){
      assert.equal(input.method,'POST')
      const mode=new URL(input.url).searchParams.get('test')
      const headers={'x-warmth-cat':'chat','x-warmth-used':'10','x-warmth-cost':'5','x-warmth-limit':'100'}
      const frame={}
      frames.push(frame)
      if(mode==='plain')return Response.json({ok:true},{headers})
      if(mode==='coins')headers['x-warmth-rc']='100'
      else headers['x-warmth-settle']='1'
      headers['content-type']='text/event-stream'
      return new Response(new ReadableStream({
        start(c){frame.ctrl=c},cancel(reason){frame.cancelled=reason}
      }),{headers})
    }
    if(['/wallet','/tasks/claim','/code','/spend'].includes(route)){
      assert.equal(input.method,route==='/wallet'?'GET':'POST')
      const entry={...deferred(),route,limit:new URL(input.url).searchParams.get("limit"),body:input.method==='POST'?input.json():null}
      wallet.push(entry)
      return entry.promise
    }
    assert.equal(input.method,'GET')
    assert.ok(input.url.endsWith('/quota'))
    // Some engines finish reading the body after the page has navigated.
    // Deliberately ignore abort to verify the second guard.
    const pending={...deferred(),signal:input.signal}
    requests.push(pending)
    return pending.promise
  }
})
env.window=env
vm.runInContext(source,env)
const api=env.YWOfficial
const data=tier=>({limits:{chat:100,ownApi:true},used:{chat:1},tier})
const send=(pending,tier)=>pending.finish(Response.json(data(tier)))
const observe=p=>p.then(value=>value.tier,error=>error.message)
const fire=ms=>{
  const items=[...timers].filter(([,o])=>o.ms===ms)
  assert.equal(items.length,1)
  const [id,{f}]=items[0]
  timers.delete(id)
  f()
}
const dispatch=type=>events.dispatchEvent(new Event(type))
const next=async n=>{await tick();assert.equal(requests.length,n);return requests.at(-1)}

// A burst gets a single wire request. A timeout releases every waiter.
const first=api.quota(true)
const joined=Array.from({length:30},()=>api.quota())
assert.ok(joined.every(x=>x===first))
const stopped=observe(first)
const timed=await next(1)
const body=deferred()
timed.finish(Object.assign(new Response(),{json:()=>body.promise}))
await tick()
fire(15000)
assert.match(await stopped,/逾時/)
assert.ok(timed.signal.aborted)
const current=api.quota(true)
send(await next(2),'fresh')
assert.equal((await current).tier,'fresh')
body.finish(data('expired'))
await tick()
assert.equal(JSON.parse(membership).tier,'fresh')
assert.equal((await api.quota()).tier,'fresh')
assert.equal(requests.length,2)

// Leaving a page or going offline ends its read. A late failure cannot
// clear a new in-flight check or write stale data into the next profile.
for(const [leave,back] of [['pagehide','pageshow'],['offline','online']]){
  const n=requests.length
  const result=observe(api.quota(true))
  const obsolete=await next(n+1)
  dispatch(leave)
  assert.equal(polls.size,0,'background membership and provider timers stopped')
  assert.match(await result,/中止/)
  assert.ok(obsolete.signal.aborted)
  dispatch(back)
  assert.deepEqual([...polls.keys()].sort((a,b)=>a-b),[20000,600000])
  const replacement=api.quota(true)
  const valid=await next(n+2)
  obsolete.fail(new TypeError('offline'))
  await tick()
  assert.equal(api.quota(true),replacement)
  send(valid,'renewed')
  assert.equal((await replacement).tier,'renewed')
}
const changed=observe(api.quota(true))
const old=await next(7)
account='second'
doc.dispatchEvent(new Event('yowen:authenticated'))
assert.match(await changed,/帳號已變更/)
assert.ok(old.signal.aborted)
send(old,'wrong')
await tick()
assert.equal(api.tierCached(),'')
assert.equal(api.ownApi(),false)

// Missed scheduled reads collapse to a single refresh after foregrounding.
doc.hidden=true
fire(3000)
polls.get(600000)()
dispatch('online')
await tick()
assert.equal(requests.length,7)
doc.hidden=false
doc.dispatchEvent(new Event('visibilitychange'))
doc.dispatchEvent(new Event('visibilitychange'))
const active=await next(8)
send(active,'second')
await tick()
assert.equal(JSON.parse(membership).userId,'second')
assert.equal(api.tierCached(),'second')
assert.ok(![...timers.values()].some(item=>item.ms===15000))
console.log('PASS 31 readers, timeout during body, page exit, offline, identity change, foreground refresh')

// A boot timer can run between beforeunload and pagehide. Navigation
// cancelled by another feature must leave this page usable.
const observers=()=>getEventListeners(events,'beforeunload').length
assert.equal(observers(),1)
const leaving=observe(api.quota(true))
const waiting=await next(9)
assert.equal(observers(),2)
assert.ok(events.dispatchEvent(new Event('beforeunload',{cancelable:true})))
assert.equal(observers(),0)
assert.match(await leaving,/中止/)
assert.ok(waiting.signal.aborted)
send(waiting,'obsolete')
fire(1500)
fire(5000)
await tick()
assert.equal(polls.size,0)
assert.equal(requests.length,9)
doc.dispatchEvent(new Event('pointerdown'))
assert.equal(polls.size,2)
const resumed=api.quota(true)
send(await next(10),'current')
assert.equal((await resumed).tier,'current')
assert.equal(observers(),0)
console.log('PASS early navigation aborts one read and removes the listener')

// A single statement can also serve the smaller, read-only balance
// views. Only the requested number of rows may reach those callers.
const entry=async (route,index)=>{
  await tick()
  assert.equal(wallet.length,index+1)
  assert.equal(wallet[index].route,route)
  return value=>wallet[index].finish(Response.json(value))
}
const ledger=coins=>({coins,tx:Array.from({length:200},(_,i)=>({i}))})
const full=api.wallet(200)
const small=api.wallet(40)
assert.equal(api.wallet(1),small)
;(await entry('/wallet',0))(ledger(900))
assert.equal((await full).tx.length,200)
assert.equal((await small).tx.length,40)
assert.equal((await small).tx.at(-1).i,39)

const receipts=[]
events.addEventListener('yw-official-wallet-updated',e=>receipts.push(e.detail))
const oldWallet=api.wallet(1)
const late=await entry('/wallet',1)
const credit=api.claimTask('checkin')
;(await entry('/tasks/claim',2))({ok:true,coins:925,bonus:25,reward:25})
await credit
assert.deepEqual(JSON.parse(JSON.stringify(receipts)),[{coins:925}])
const fresh=api.wallet(40)
assert.notEqual(fresh,oldWallet)
const latest=await entry('/wallet',3)
late(ledger(900))
await oldWallet
assert.equal(api.wallet(40),fresh)
latest(ledger(925))
assert.equal((await fresh).coins,925)

// A successful but older reply can invalidate, never supply a stale total.
const change=api.redeemCode('fixture')
const finish=await entry('/code',4)
events.dispatchEvent(new CustomEvent('yw-len-paid',{detail:{coins:750,rc:175}}))
finish({ok:true,coins:950})
await change
assert.deepEqual(receipts.slice(1),[null])
const denied=api.claimTask('checkin').catch(e=>e.status)
await entry('/tasks/claim',5)
wallet[5].finish(Response.json({error:'already'},{status:409}))
assert.equal(await denied,409)
assert.equal(receipts.length,2)
let pending=0
events.addEventListener('yw-official-settlement-pending',()=>pending++)
const ambiguous=api.claimTask('checkin').catch(e=>e.message)
await entry('/tasks/claim',6)
wallet[6].fail(new Error('disconnected'))
assert.match(await ambiguous,/核對明細/)
assert.equal(pending,1)
assert.equal(receipts.length,2)
const switching=api.claimTask('checkin').catch(e=>e.message)
const afterSwitch=await entry('/tasks/claim',7)
account='third'
afterSwitch({ok:true,coins:1000})
assert.match(await switching,/帳號已變更/)
assert.equal(pending,1)
assert.ok(![...timers.values()].some(item=>item.ms===30000))
assert.equal(receipts.length,2)
console.log('PASS statement reuse, reward freshness, concurrent receipts, failure and profile isolation')

// A lost response must never initiate a second debit or an automatic retry.
const purchase=()=>api.spend('member','lite:month',9200)
const group=Array.from({length:12},purchase)
assert.equal(new Set(group).size,1)
const interrupted=group[0].catch(e=>e.message)
await entry('/spend',8)
const envelope=await wallet[8].body
assert.match(envelope.ref,/^[a-f0-9-]{36}$/)
assert.equal(envelope.expected,9200)
wallet[8].fail(new Error('connection closed'))
assert.match(await interrupted,/核對明細/)
dispatch('online')
await tick()
assert.equal(wallet.length,9)
const again=purchase()
const confirm=await entry('/spend',9)
assert.deepEqual(await wallet[9].body,envelope)
confirm({ok:true,code:'WTESTABC',coins:75,dup:true})
assert.equal((await again).dup,true)
const nextPurchase=purchase().catch(e=>e.status)
await entry('/spend',10)
assert.notEqual((await wallet[10].body).ref,envelope.ref)
wallet[10].finish(Response.json({code:'quote_changed',error:'changed'},{status:409}))
assert.equal(await nextPurchase,409)
const previous=purchase().catch(e=>e.message)
await entry('/spend',11)
const previousBody=await wallet[11].body
account='fourth'
const switched=purchase()
const complete=await entry('/spend',12)
assert.notEqual((await wallet[12].body).ref,previousBody.ref)
wallet[11].finish(Response.json({ok:true,code:'WTESTABC',coins:21}))
assert.match(await previous,/帳號已變更/)
assert.equal(purchase(),switched)
complete({ok:true,code:'WTESTXYZ',coins:125})
assert.equal((await switched).coins,125)
assert.equal(receipts.at(-1).coins,125)
assert.ok(![...timers.values()].some(item=>item.ms===30000))
console.log('PASS one client request, explicit retry retains confirmation, new account gets a new reference')

// Requests in ascending order share the one largest in-flight statement.
// No transaction may move across an account or a receipt boundary.
const start=wallet.length
const views=Array.from({length:161},(_,i)=>api.wallet(40+i))
const finishBatch=await entry('/wallet',start)
assert.equal(wallet[start].limit,'200')
finishBatch(ledger(850))
assert.deepEqual((await Promise.all(views)).map(w=>w.tx.length),views.map((_,i)=>i+40))
const pending40=api.wallet(40)
events.dispatchEvent(new CustomEvent('yw-len-paid',{detail:{coins:770,rc:80}}))
const pending50=api.wallet(50)
const pending100=api.wallet(100)
await tick()
assert.deepEqual(wallet.slice(start+1).map(w=>w.limit),['40','100'])
wallet[start+2].finish(Response.json(ledger(770)))
wallet[start+1].finish(Response.json(ledger(850)))
assert.deepEqual((await Promise.all([pending40,pending50,pending100])).map(w=>[w.coins,w.tx.length]),[[850,40],[770,50],[770,100]])
const cancelled=api.wallet(80).catch(e=>e.message)
account='fifth'
assert.match(await cancelled,/帳號已變更/)
assert.equal(wallet.length,start+3)
const delayed=[api.wallet(80),api.wallet(120)].map(p=>p.catch(e=>e.message))
const atLimit=await entry('/wallet',start+3)
const deadline=[...timers.values()].find(t=>t.ms===20000)
deadline.f()
atLimit(ledger(1))
for (const msg of await Promise.all(delayed)) assert.match(msg,/逾時/)
assert.ok(![...timers.values()].some(item=>item.ms===20000))
console.log('PASS 161 mixed readers, receipt boundary, account switch and late body')

{
// A quota response can predate a newer receipt even if its JSON arrives last.
// Join the re-read without replaying a single completion or wallet action.
const chat=async mode=>{
  const r=await env.fetch(api.base+'/v1/chat/completions?test='+mode,{method:'POST',body:'{}'})
  const frame=frames.at(-1)
  frame.finish=tail=>{
    frame.ctrl.enqueue(new TextEncoder().encode(tail+'\n\n'))
    frame.ctrl.close()
    return r.text()
  }
  return {r,frame}
}
const base=requests.length
const watchers=Array.from({length:32},()=>api.quota(true))
const slow=deferred(),prior=membership
const old=await next(base+1)
old.finish(Object.assign(new Response(),{json:()=>slow.promise}))
await tick()
const day=await chat('day')
await day.frame.finish(': warmth-pts 2 3 day')
assert.equal(api.usage.used,7)
slow.finish(data('obsolete'))
await tick()
assert.equal(membership,prior,'older quota body replaced the confirmed membership')
const late=await next(base+2)
assert.equal(api.quota(),watchers[0])
assert.ok(watchers.every(p=>p===watchers[0]))
late.finish(Response.json({...data('verified'),used:{chat:7}}))
for(const value of await Promise.all(watchers))assert.equal(value.used.chat,7)
assert.equal((await api.quota()).used.chat,7)
assert.equal(requests.length,base+2)
assert.equal(frames.length,1)
const verified=membership

// Even headers without an SSE trailer change the validity of the cache.
await (await chat('plain')).r.text()
const repeat=observe(api.quota())
const firstRead=await next(base+3)
const limit=[...timers].find(([,item])=>item.ms===15000)
dispatch('yw-official-wallet-updated')
send(firstRead,'before-purchase')
const lastRead=await next(base+4)
assert.ok(timers.has(limit[0]),'the shared 15 s deadline must not restart')
dispatch('yw-len-paid')
send(lastRead,'before-receipt')
assert.match(await repeat,/額度.*更新|重新核對/)
assert.equal(membership,verified)
assert.equal(api.tierCached(),'verified')
assert.equal(requests.length,base+4)
assert.ok(!timers.has(limit[0]))

const retry=observe(api.quota())
const timeoutRead=await next(base+5)
dispatch('yw-official-settlement-pending')
send(timeoutRead,'interim')
const timedLate=await next(base+6)
fire(15000)
assert.match(await retry,/逾時/)
assert.ok(timedLate.signal.aborted)
send(timedLate,'expired')
await tick()
assert.equal(membership,verified)
assert.equal(getEventListeners(events,'beforeunload').length,0)
console.log('PASS 32 concurrent quota readers, one refresh under one deadline, no replay or stale membership')

// An older chat or a delayed trailer must not roll back a newer total.
const coins1=await chat('coins'),coins2=await chat('coins')
await coins2.frame.finish(': warmth-rc 40 920')
assert.deepEqual(charges.at(-1),[40,920])
const keys=receipts.length
await coins1.frame.finish(': warmth-rc 35 955')
assert.equal(receipts.length,keys+1)
assert.equal(receipts.at(-1),null)
assert.deepEqual(charges,[[40,920]])
const coins3=await chat('coins')
dispatch('yw-official-wallet-updated')
await coins3.frame.finish(': warmth-rc 15 905')
assert.deepEqual(charges.at(-1),[15,null])
assert.equal(frames.length,5)
console.log('PASS reverse completion and intervening wallet receipt discard stale totals')

const wasPending=pending
const stoppedChat=await chat('coins')
const reader=stoppedChat.r.body.getReader()
stoppedChat.frame.ctrl.enqueue(new TextEncoder().encode('data: hello\n\n'))
assert.equal(new TextDecoder().decode((await reader.read()).value),'data: hello\n\n')
await reader.cancel('stop')
await tick()
assert.equal(stoppedChat.frame.cancelled,'stop')
assert.equal(pending,wasPending+1)
const brokenChat=await chat('day')
brokenChat.frame.ctrl.error(new Error('test disconnect'))
await assert.rejects(brokenChat.r.text(),/test disconnect/)
await tick()
assert.equal(pending,wasPending+2)
const staleChat=await chat('coins')
account='sixth'
doc.dispatchEvent(new Event('yowen:authenticated'))
await staleChat.r.body.cancel()
await tick()
assert.equal(pending,wasPending+2)
assert.equal(charges.length,2)
assert.equal(frames.length,8)
console.log('PASS cancel and network failure preserve backpressure, one pending signal, account isolation')
}

// A scheduled poll may already have been queued by the browser. Hold all
// speculative reads even across an online/visibility change in the guide.
{
  const count=requests.length
  const due=polls.get(600000)
  assert.equal(typeof due,'function')
  env.WarmthOS={current:'FirstChat'}
  dispatch('wos:front')
  assert.equal(polls.size,0)
  due()
  dispatch('offline')
  dispatch('online')
  env.WarmthOS.current='Onboarding'
  dispatch('wos:front')
  doc.dispatchEvent(new Event('visibilitychange'))
  await tick()
  assert.equal(requests.length,count)
  assert.equal(polls.size,0)
  env.WarmthOS.current='Home'
  dispatch('wos:front')
  dispatch('wos:front')
  const refreshed=await next(count+1)
  send(refreshed,'sixth')
  await tick()
  assert.equal(polls.size,2)
  assert.equal(requests.length,count+1)
  console.log('PASS offline lessons pause scheduled checks and resume once on exit')
}

// Real quota client with delayed, disposable read responses. No model calls.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {setImmediate as tick} from 'node:timers/promises'

const source=readFileSync(new URL('../../yw-official.js',import.meta.url),'utf8')
const doc=new EventTarget()
const events=new EventTarget()
const timers=new Map(),polls=new Map(),requests=[]
let serial=0,account='first',membership
const deferred=()=>{
  let finish,fail
  const promise=new Promise((ok,no)=>{finish=ok;fail=no})
  return {finish,fail,promise}
}
const env=vm.createContext({
  URL,Request,Response,AbortController,Headers,TextDecoder,CustomEvent,
  location:new URL('https://warmth.test/'),navigator:{onLine:true},
  document:doc,
  addEventListener:events.addEventListener.bind(events),
  dispatchEvent:events.dispatchEvent.bind(events),
  setInterval:(f,d)=>polls.set(d,f),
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
  assert.match(await result,/中止/)
  assert.ok(obsolete.signal.aborted)
  dispatch(back)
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

// node tools/perf-test/relay-health.test.mjs
// Use a controlled clock and an endpoint that never reaches the network.
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'

const values=new Map(), calls=[], timers=new Map()
const events=new EventTarget(), doc=new EventTarget()
const localStorage={
  getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)
}
let next=0, now=2000000
const win=vm.createContext({
  document:Object.assign(doc,{body:{}}), navigator:{onLine:true}, localStorage,
  WarmthOS:{subscribe(){}}, Event, AbortController, console, URL,
  Date:class extends Date {static now(){return now}},
  __wc:{base:'https://relay.test/health'},
  setTimeout(fn,ms){timers.set(++next,{fn,ms});return next},
  clearTimeout(id){timers.delete(id)},
  addEventListener:events.addEventListener.bind(events),
  dispatchEvent:events.dispatchEvent.bind(events),
  fetch(url,options) {
    assert.equal(options.method||'GET','GET')
    assert.equal(url,win.__wc.base)
    const {promise,resolve,reject}=Promise.withResolvers()
    calls.push({signal:options.signal,resolve,reject})
    return promise
  }
})
win.top=win.window=win
for(const file of ['mcp','mcp-agent'])
  vm.runInContext(readFileSync(new URL('../../os/'+file+'.js',import.meta.url),'utf8'),win)
const {WMCP:M,YWMcpAgent:A}=win
const start=[...timers.entries()].find(([,t])=>!t.ms)
timers.delete(start[0])
start[1].fn()
const flush=()=>new Promise(resolve=>setImmediate(resolve))
const probe=async()=>{await flush();return calls.at(-1)}
const reply=async function(ok=true) {
  const call=await probe()
  call.resolve({ok,json:async()=>({ok,v:3})})
  await flush()
  assert.equal(timers.size,0)
}
const show=()=>Array.from(A.avail('one'),row=>row.sid).sort()
const tool={name:'catalogue_lookup',need:'search'}
const server=(id,via)=>M.putServer({id,name:id,url:'https://catalogue.test/mcp',transport:'http',via,on:true,tools:[tool]})
await flush()
assert.equal(calls.length,0,'startup')
assert.ok(show().every(s=>s===M.MEM.id))
M.MEM.setOn(false)
assert.deepEqual(show(),[])
assert.ok(M.setPerm('search',true))
assert.ok(server('local','direct'))
assert.deepEqual(show(),['local'])
assert.ok(server('remote','relay'))
assert.ok(M.role.setLevel('one','remote',tool,0))
assert.deepEqual(show(),['local'])
assert.ok(M.setChatOn('two',false))
assert.equal(A.count('two').tools,0)
assert.ok(M.role.setLevel('one','remote',tool,1))
assert.ok(M.setPerm('search',false))
assert.deepEqual(show(),[])
await flush()
assert.equal(calls.length,0,'a local or ungranted tool should not wake the relay')
assert.ok(M.setPerm('search',true))
win.document.hidden=true
show()
await flush()
assert.equal(calls.length,0,'hidden')
win.document.hidden=false
for(let i=0;i<30;i++) assert.deepEqual(show(),['local','remote'])
const first=M.ready()
assert.equal(first,M.ready(true),'manual retry shares an active GET')
await reply()
assert.equal(calls.length,1)
assert.equal((await first).ok,true)
show()
assert.equal(M.ready(),first)
now+=180001
show()
await reply(false)
assert.equal(calls.length,2)
assert.deepEqual(show(),['local'])
await flush()
assert.equal(calls.length,2,'do not spin after a failure')
now+=15001
assert.deepEqual(show(),['local'])
await reply()
assert.deepEqual(show(),['local','remote'])
assert.equal(calls.length,3,'recover without reopening the site')

const hanging=M.ready(true)
const slow=await probe()
slow.resolve({ok:true,json:()=>new Promise(()=>{})})
await flush()
assert.equal(timers.size,1)
assert.equal([...timers.values()][0].ms,5500)
;[...timers.values()][0].fn()
assert.equal((await hanging).ok,false)
assert.equal(slow.signal.aborted,true)
assert.equal(timers.size,0)
for(const [target,reason] of [[events,'offline'],[events,'pagehide'],[doc,'yw:writer-paused'],
    [doc,'yowen:logout'],[doc,'yw:owner-leaving']]){
  const task=M.ready(true)
  const entry=await probe()
  target.dispatchEvent(new Event(reason))
  assert.equal((await task).ok,false,reason)
  assert.equal(entry.signal.aborted,true)
  entry.resolve({ok:true,json:async()=>({ok:true})})
  await flush()
  assert.equal(M.relayHealth(),null)
  assert.equal(timers.size,0)
}
const stop=M.ready(true)
const active=await probe()
M.stop(true)
assert.equal((await stop).ok,false)
assert.equal(active.signal.aborted,true)
const total=calls.length
assert.deepEqual(show(),[])
assert.equal((await M.ready()).ok,false)
M.stop(false)
win.navigator.onLine=false
assert.deepEqual(show(),['local'])
assert.equal((await M.ready()).ok,false)
assert.equal(calls.length,total)
win.navigator.onLine=true
const stale=M.ready(true)
await probe()
localStorage.setItem('yowen_session',JSON.stringify({id:'other'}))
await reply()
assert.equal((await stale).ok,false)
assert.deepEqual(show(),[])
assert.equal((await M.ready()).ok,false)
assert.equal(calls.length,total+1)
console.log('✓ MCP skips idle and denied probes, merges 30 checks, expires stale state, cancels stalls and isolates account changes')

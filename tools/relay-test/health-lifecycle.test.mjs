// The public health check carries neither user identity nor chat content.
// Deliberately include a transport which cannot be cancelled.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
import {test} from 'node:test'

const script=await readFile(new URL('../../yw-official.js',import.meta.url),'utf8')
const cores=await readFile(new URL('../../yw-cores.js',import.meta.url),'utf8')
const settle=()=>new Promise(done=>setImmediate(done))

test('the model list and voice receipts share only valid results, including when loaded late',async()=>{
  for(const late of [false,true]){
    const c=client()
    let changes=0
    c.ctx.addEventListener('yw-cores-change',()=>changes++)
    if(!late)runInNewContext(cores,c.ctx,{timeout:1000})
    const pending=c.api.status()
    if(!late)assert.equal([...c.timers].filter(t=>t.delay===1500).length,1)
    c.requests[0].ready({cores:['warmth-binary'],voice:true,voiceReceipts:true})
    await pending
    if(late)runInNewContext(cores,c.ctx,{timeout:1000})
    const list=c.ctx.YWCores
    assert(list.avail('warmth-binary'))
    assert(!list.avail('warmth-afterglow'))
    const read=await list.refreshReady()
    read.push('warmth-afterglow')
    c.api.readyCores.push('warmth-afterglow')
    assert(!list.avail('warmth-afterglow'))
    assert.equal(changes,1)
    assert.equal(c.requests.length,1)
    const refresh=c.api.status(true)
    c.requests[1].ready({cores:['warmth-afterglow']})
    await refresh
    assert(!list.avail('warmth-binary'))
    assert(list.avail('warmth-afterglow'))
    assert.equal(changes,2)
    const failed=c.api.status(true)
    c.requests[2].resolve(new Response('no',{status:503}))
    await failed
    assert(!list.avail('warmth-binary'))
    assert.equal(changes,2)
  }
})
function client({online=true,throwNow=false,configured=true}={}){
  const listeners=new Map(),requests=[],timers=new Set(),saved=[]
  const document=new EventTarget(),polls=new Set()
  document.hidden=false
  const base='https://local.test',config={supabaseUrl:base,supabasePublishableKey:'publishable'}
  const ctx={
    document,location:new URL(base+'/'),navigator:{onLine:online},
    URL,Headers,Response,Request,AbortController,TextDecoder,TransformStream,Event,CustomEvent,
    YOWEN_AUTH_CONFIG:configured?config:{},
    localStorage:{getItem:()=>null,setItem:k=>saved.push(k)},
    addEventListener(type,f){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(f)},
    dispatchEvent(e){for(const f of listeners.get(e.type)||[])f(e)},
    setInterval(fn,delay){const t={fn,delay};polls.add(t);return t},clearInterval(t){polls.delete(t)},
    setTimeout(fn,delay){const t={fn,delay};timers.add(t);return t},clearTimeout(t){timers.delete(t)},
    fetch(url,opts){
      assert.equal(url,base+'/functions/v1/llm')
      assert.deepEqual(Object.keys(opts.headers),['apikey'])
      assert.equal(opts.headers.apikey,'publishable')
      assert.equal(opts.cache,'no-store')
      if(throwNow){throwNow=false;throw new TypeError('page is already leaving')}
      return new Promise((resolve,reject)=>requests.push({opts,resolve,reject,
        ready:(more={})=>resolve(Response.json({ok:true,ready:true,...more}))}))
    }
  }
  ctx.window=ctx
  runInNewContext(script,ctx,{timeout:1000})
  const fire=(type,extra={})=>{
    if(type==='online'||type==='offline')ctx.navigator.onLine=type==='online'
    ctx.dispatchEvent({type,...extra})
  }
  return {api:ctx.YWOfficial,fire,requests,timers,ctx,polls,saved,alarms:()=>[...timers].filter(t=>t.delay===12000)}
}

test('only a current, visible account preflights the model and polls; real reads still share a request',async()=>{
  const c=client()
  const doc=c.ctx.document
  const wake=()=>doc.dispatchEvent(new Event('yowen:authenticated'))
  const show=hidden=>{
    doc.hidden=hidden
    doc.dispatchEvent(new Event('visibilitychange'))
  }
  let account
  c.ctx.YowenID={mode:'supabase',session:()=>account}
  function elapse(delay){
    const job=[...c.timers].find(t=>t.delay===delay)
    assert(job)
    c.timers.delete(job)
    job.fn()
  }
  elapse(1500)
  c.ctx.localStorage.getItem=k=>k==='yowen_supabase_auth_v1'?JSON.stringify({
    access_token:'session',user:{id:'restored'}
  }):null
  wake()
  account={id:'old'}
  wake()
  show(true)
  account={id:'restored'}
  wake()
  await settle()
  assert.equal(c.requests.length,0)
  assert.equal(c.polls.size,0)
  show(false)
  wake()
  const manual=c.api.status()
  assert.equal(c.requests.length,1)
  assert.deepEqual([...c.polls].map(t=>t.delay).sort((a,b)=>a-b),[20000,600000])
  c.requests[0].ready({voice:true})
  assert.equal((await manual).ready,true)
  show(true)
  assert.equal(c.polls.size,0)
  c.fire('offline')
  show(false)
  assert.equal(c.polls.size,0)
  c.fire('online')
  c.fire('online')
  await settle()
  assert.equal(c.requests.length,2)
  assert.equal(c.polls.size,2)
  c.requests[1].ready()
  await settle()
  account=null
  doc.dispatchEvent(new Event('yowen:logout'))
  show(false)
  assert.equal(c.polls.size,0)
  assert.deepEqual(c.saved,[])
})

test('a synchronous browser rejection returns a normal network report and permits the next probe',async()=>{
  const c=client({throwNow:true})
  const a=await c.api.status()
  assert.equal(a.problem,'network')
  assert.equal(c.api.health.ready,false)
  assert.equal(c.alarms().length,0)
  const next=c.api.status()
  await settle()
  c.requests[0].ready()
  assert((await next).ready)
})
test('network loss retires a pending read immediately, a late response cannot erase its replacement',async()=>{
  const c=client(),a=c.api.status(),b=c.api.status(true)
  await settle()
  assert.equal(c.requests.length,1)
  const first=c.requests[0],oldAlarm=c.alarms()[0]
  c.fire('offline')
  assert(first.opts.signal.aborted)
  assert.equal(c.alarms().length,0)
  assert.equal((await a).problem,'network')
  assert.equal((await b).problem,'network')
  assert.equal((await c.api.status()).ready,false)
  assert.equal(c.requests.length,1)
  c.fire('online')
  const next=c.api.status()
  c.fire('online')
  const together=c.api.status(true)
  await settle()
  assert.equal(c.requests.length,2)
  first.ready({voice:false})
  oldAlarm.fn()
  await settle()
  assert.equal(c.alarms().length,1)
  assert(!c.requests[1].opts.signal.aborted)
  assert(!c.api.health?.ready)
  c.requests[1].ready({voice:true})
  assert.equal((await next).voice,true)
  assert.equal((await together).voice,true)
  assert.equal(c.api.health.voice,true)
  assert.equal(c.alarms().length,0)
  assert.equal((await c.api.status()).ready,true)
  assert.equal(c.requests.length,2)
  assert.deepEqual(c.saved,[])
})
test('cached success and an old response body do not outlive a network change',async()=>{
  const c=client(),a=c.api.status()
  await settle()
  c.requests[0].ready()
  assert((await a).ready)
  c.fire('offline')
  assert.equal(c.api.health.ready,false)
  assert.equal((await c.api.status()).problem,'network')
  c.fire('online')
  const b=c.api.status()
  await settle()
  let finish
  c.requests[1].resolve({ok:true,status:200,json:()=>new Promise(r=>{finish=r})})
  await settle()
  c.fire('offline')
  assert.equal((await b).problem,'network')
  c.fire('online')
  const d=c.api.status()
  await settle()
  c.requests[2].resolve(new Response('busy',{status:503}))
  assert.equal((await d).status,503)
  finish({ok:true,ready:true})
  await settle()
  assert.equal(c.api.health.status,503)
  assert(!c.api.health.ready)
})
test('suspended pages stay quiet and resume with one fresh read, including a late first response',async()=>{
  const c=client()
  const first=c.api.status()
  await settle()
  c.fire('pagehide',{persisted:true})
  assert(c.requests[0].opts.signal.aborted)
  assert.equal((await first).ready,false)
  c.fire('offline')
  c.fire('online')
  assert.equal((await c.api.status(true)).ready,false)
  assert.equal(c.requests.length,1)
  c.fire('pageshow',{persisted:true})
  const next=c.api.status()
  await settle()
  assert.equal(c.requests.length,2)
  c.requests[1].ready({voice:true})
  assert((await next).ready)
  c.requests[0].reject(new Error('late'))
  await settle()
  assert.equal(c.api.health.voice,true)
  assert.equal(c.alarms().length,0)
})
test('offline startup avoids network I/O and the resumed page never performs an authenticated write',async()=>{
  const c=client({online:false})
  const offline=await c.api.status()
  assert.equal(offline.problem,'network')
  assert.equal(c.requests.length,0)
  c.ctx.document.hidden=true
  c.fire('online')
  await settle()
  assert.equal(c.requests.length,0)
  c.ctx.document.hidden=false
  const next=c.api.status()
  await settle()
  assert.equal(c.requests.length,1)
  c.requests[0].ready()
  assert((await next).ready)
  assert.deepEqual(c.saved,[])
})
test('timeout releases all callers even when the old transport ignores abort',async()=>{
  const c=client()
  const first=c.api.status(),second=c.api.status(true)
  await settle()
  assert.equal(c.alarms().length,1)
  c.alarms()[0].fn()
  assert(c.requests[0].opts.signal.aborted)
  assert.equal(c.alarms().length,0)
  assert.equal((await first).problem,'timeout')
  assert.equal((await second).problem,'timeout')
  const third=c.api.status()
  await settle()
  c.requests[1].ready()
  assert((await third).ready)
  c.requests[0].resolve(new Response('busy',{status:503}))
  await settle()
  assert.equal(c.api.health.ready,true)
})
test('connectivity alone does not start unused or unconfigured services',async()=>{
  for(const configured of [true,false]){
    const c=client({configured})
    c.fire('offline')
    c.fire('online')
    c.fire('pageshow',{persisted:false})
    await settle()
    assert.equal(c.requests.length,0)
    if(!configured)assert.equal((await c.api.status()).problem,'config')
  }
})

test('a manual health check is still permitted behind an offline browser hint',async()=>{
  const c=client({online:false})
  const a=c.api.status(true)
  await settle()
  const joined=c.api.status()
  c.requests[0].ready()
  assert.equal((await a).ready,true)
  assert.equal((await joined).ready,true)
  assert.equal(c.requests.length,1)
})
test('reconnecting during the local model list read does not select a provider or replay a room turn',async()=>{
  for(const [hide,restore] of [['offline','online'],['pagehide','pageshow']]){
    const c=client()
    let unblock,reads=0,writes=0
    c.ctx.localStorage.getItem=k=>k==='yowen_supabase_auth_v1'?JSON.stringify({
      access_token:'fixture-session',user:{id:'fixture'}
    }):null
    c.ctx.WarmthOS={async fetch(path,init){
      if(!init){
        ++reads
        await new Promise(resolve=>{unblock=resolve})
        return Response.json({providers:[]})
      }
      ++writes
      return Response.json({id:'new',defaultId:'new'})
    }}
    const setup=c.api.prepareLink(()=>true)
    c.requests[0].ready()
    await settle()
    assert.equal(reads,1)
    c.fire(hide,{persisted:true})
    c.fire(restore,{persisted:true})
    assert.equal(c.requests.length,2)
    c.requests[1].ready()
    unblock()
    await setup
    assert.deepEqual([reads,writes],[1,0])
    assert.deepEqual(c.saved,[])
    const next=c.api.prepareLink(()=>true)
    await settle()
    assert.equal(reads,2)
    unblock()
    await next
    assert.deepEqual([reads,writes],[2,1])
    assert(c.saved.includes('warmth.official.auto2'))
    assert.equal(c.requests.length,2)
  }
})

// Exercise the cloud worker's real queue and receipt checks with a controlled
// timer. There is no browser session, network, account or filesystem storage.
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
const code=readFileSync(new URL('../../yw-cloud-save.js',import.meta.url),'utf8')
const first=code.indexOf('  let busy = null, again =')
const last=code.indexOf('  function onErr(',first)
assert(first>0 && last>first)
function fixture(){
  const events=[],timers=new Map(),settings={a:'v1'}
  let identity='A',clock=1
  const ctx=vm.createContext({
    W:{addEventListener(){},__yuwenLocal:{ok:true,files:new Map(),flush(){},put(){}}},S:{uid:'me',state:'idle'},comparison:null,sessionEpoch:0,
    K_REC:'receipt',lsGet:()=>null,lsExport:()=>({...settings}),lsSeen:'',
    set(){},overlay(){},onErr(e){throw e},scope:()=>identity,isOn:()=>true,
    heldForReview:()=>false,assertSession(epoch){assert.equal(epoch,ctx.sessionEpoch)},
    mkErr:code=>Error(code),doSync:reason=>{events.push(reason)},
    setTimeout(fn,ms){timers.set(++clock,{fn,ms});return clock},
    clearTimeout(id){timers.delete(id)}
  })
  vm.runInContext(code.slice(code.indexOf('  function local()'),code.indexOf('  async function token()')),ctx)
  vm.runInContext(code.slice(first,last)+`
    this.snapshot=()=>({epoch:sessionEpoch,identity:scope(),owner:S.uid,
      receipt:null,generation:edits,lsObj:lsExport()})
    this.state=()=>({dirty,firstDirty,again})
  `,ctx)
  return {
    ctx,events,timers,settings,change:()=>ctx.W.__yuwenDirty('sqlite:fixture'),
    switch(){identity='B';ctx.sessionEpoch++},
    async fire(delay){
      assert.equal(timers.size,1)
      const [[id,{ms,fn}]]=timers
      assert.equal(ms,delay)
      timers.delete(id)
      fn()
      await new Promise(done=>setImmediate(done))
    }
  }
}

test('After local replacement a late cloud acknowledgement cannot discard a queued edit',()=>{
  const t=fixture()
  t.change()
  const snap=t.ctx.snapshot()
  t.ctx.W.__yuwenLocal.ok=false
  assert.throws(()=>t.ctx.acknowledge(snap),/SAVE_AUTH/)
  assert.equal(t.ctx.state().dirty,true)
  assert.equal(t.events.length,0)
})

test('A flush already covered by the accepted snapshot cannot trigger a second sync',async()=>{
  const t=fixture()
  t.change()
  const snap=t.ctx.snapshot()
  t.ctx.acknowledge(snap)
  t.settings.announcement='seen'
  await t.fire(8000)
  assert.deepEqual(t.events,[])
  assert.equal(t.ctx.state().firstDirty,0)
  await t.ctx.run('manual')
  assert.deepEqual(t.events,['manual'])
})

test('Data edited after the snapshot, including settings, still gets a follow-up',async()=>{
  for(const kind of ['row','setting','after']){
    const t=fixture()
    t.change()
    const snap=t.ctx.snapshot()
    if(kind==='row')t.change()
    if(kind==='setting')t.settings.a='v2'
    t.ctx.acknowledge(snap)
    if(kind==='after')t.change()
    assert(t.ctx.state().dirty)
    await t.fire(kind==='after'?8000:4000)
    assert.equal(t.events.length,1)
  }
})

test('The edit timer can fire while an upload is running. Explicit and recovery checks still win',async()=>{
  for(const order of [[],['manual'],['retry'],['focus'],['tick']]){
    const t=fixture()
    let start,finish
    const started=new Promise(ok=>{start=ok}),hold=new Promise(ok=>{finish=ok})
    const uploading=t.ctx.queue(async()=>{
      t.change()
      const snap=t.ctx.snapshot()
      start()
      await hold
      t.ctx.acknowledge(snap)
    })
    await started
    for(const reason of order)void t.ctx.run(reason)
    await t.fire(8000)
    finish()
    await uploading
    if(order.length)await t.fire(5000)
    assert.equal(t.timers.size,0)
    assert.equal(t.events.length,order.length)
  }
})

test('During a slow upload a newer edit survives a queued wake; an old owner cannot run it',async()=>{
  for(const swap of [true,false]){
    const t=fixture()
    await t.ctx.queue(async()=>{
      t.change()
      const snap=t.ctx.snapshot()
      await t.fire(8000)
      t.change()
      t.ctx.acknowledge(snap)
    })
    if(swap)t.switch()
    await t.fire(5000)
    assert.equal(t.events.length,swap?0:1)
  }
})

test('Network recovery is independent of the edit timer and stale receipts never clear dirty state',async()=>{
  const t=fixture()
  t.change()
  const snap=t.ctx.snapshot()
  t.ctx.lsGet=()=> 'newer'
  assert.throws(()=>t.ctx.acknowledge(snap),/SAVE_STALE/)
  assert(t.ctx.state().dirty)
  t.ctx.lsGet=()=>null
  t.ctx.acknowledge(snap)
  t.ctx.wake('retry',5000)
  await t.fire(5000)
  assert.deepEqual(t.events,['retry'])
})

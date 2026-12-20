// Run against a disposable socket-only PostgreSQL cluster.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { disposable, job } from './flow-db.mjs'
import { analyze } from '../../os/flow/cloud-metrics.mjs'
import { auditReceipt } from '../../os/flow/cloud-handoff.mjs'
import { chain } from '../../os/flow/graph.mjs'
import { executeCloud, deviceResult } from '../../os/flow/cloud.mjs'
const uuid = randomUUID

await disposable(async ({db, owners:[a,b], api, tick, send, connect, upgrade})=>{
  const read = async id => (await api(a,'list')).find(item=>item.id===id)
  const journal = id => api(a,'journal',{id})
  const dispatch = packet => send(null,'dispatch',packet)
  const create = async (patch={})=>{
    const task = job(patch)
    const {result:{id}}=await send(a,'submit',{job:task})
    assert.equal(await api(a,'pause',{id}),true)
    const {revision}=await read(id)
    return {id,task,revision,receipt:uuid(),confirm:true}
  }
  const prepare = ({id,receipt,task},lease) => executeCloud(task).then(result=>({id,receipt,result,lease}))
  const hidden = 'not in the journal'
  const x=await create({period:1,times:3,message:hidden})
  const {id,revision,receipt}=x
  const request={id,revision,receipt,confirm:true}
  assert.equal((await send(null,'review',request)).status,401)
  for(const action of ['review','take','journal','result']){
    assert.equal((await send(b,action,{...request,owner:a})).status,409)
  }
  assert.equal((await send(a,'deviceCheck',request)).status,400)
  assert.equal((await send(a,'take',{...request,confirm:false})).status,400)
  assert.equal((await send(a,'take',{...request,revision:'2'})).status,400)
  assert.equal((await send(a,'review',{id})).status,400)
  assert.equal((await send(a,'review',request)).result.job.message,hidden)
  assert.equal((await send(a,'take',{...request,revision:revision+1})).status,409)
  // Actual simultaneous SQL sessions. The same revision cannot be taken twice.
  const clients=await Promise.all([connect(),connect(),connect()])
  const raced=await Promise.all(clients.map(c=>api(a,'take',request,c)))
  const claims=raced.filter(Boolean)
  assert.equal(claims.length,1)
  const lease=claims[0].lease
  await upgrade()
  assert.equal((await read(id)).device,true)
  assert.equal((await read(id)).revision,revision+1)
  assert.equal((await send(a,'review',request)).status,409)
  assert.deepEqual(await tick(),[])
  const finish=await prepare(x,lease)
  const before=JSON.stringify([await journal(id),await read(id)])
  assert.ok(!before.includes(lease)&&!before.includes(hidden)&&!before.includes(a))
  assert.equal((await send(b,'deviceFinish',finish)).status,409)
  for (const invalid of [{lease:uuid()},{receipt:uuid()},{id:uuid()}])
    assert.equal((await send(a,'deviceFinish',{...finish,...invalid})).status,409)
  const good=finish.result
  for (const invalid of [null,[],{}, {...good,steps:good.steps.slice(0,-1)}, {...good,steps:good.steps.toReversed()},
      {...good,steps:good.steps.map(s=>({...s,state:'Running'}))}, {...good,steps:good.steps.map(s=>({...s,ms:-10}))},
      {...good,outputs:[]},{...good,source:'cloud'}, {...good,outputs:['x'.repeat(15001)]},
      {...good,outputs:[{secret:'abc'}]}, {...good,outputs:['Bearer secret987654']}]){
    assert.throws(()=>deviceResult(x.task,invalid))
    assert.equal((await send(a,'deviceFinish',{...finish,result:invalid})).status,400)
  }
  assert.equal((await api(a,'pause',request)),false)
  const posted=await send(a,'deviceFinish',finish)
  assert.equal(posted.status,200)
  assert.equal(posted.result.state,'paused')
  assert.equal(posted.result.completed,1)
  assert.equal(posted.result.remaining,2)
  assert.equal((await send(a,'deviceFinish',finish)).status,409)
  const r=await api(a,'result',{id})
  assert.equal(r.source,'device')
  assert.equal(r.receipt,receipt)
  assert.deepEqual(r.outputs,good.outputs)
  const trace=await journal(id)
  assert.deepEqual(trace.events.map(e=>e.event),['submitted','paused','taken','completed'])
  assert.equal(trace.events.at(-1).receipt,receipt)
  assert.ok(!JSON.stringify(trace).includes(lease))
  const scrubbed = auditReceipt({...trace, lease, owner:a, events:trace.events.map(e=>({...e, secret:hidden, ticket:lease}))})
  assert.equal(scrubbed.format,'warmth.flow.receipt.v1')
  const local=analyze(scrubbed).report
  assert.equal(local.intervals.handoff.count,1)
  assert.equal(local.intervals.scheduled.count,0)
  assert.equal(local.counts.cloudDone,0)
  assert.ok(!JSON.stringify(local).includes(receipt))
  assert.equal(scrubbed.events.at(-1).receipt,receipt)
  assert.ok(!JSON.stringify(scrubbed).includes(lease) && !JSON.stringify(scrubbed).includes(hidden))
  assert.throws(()=>auditReceipt({...trace,events:[{...trace.events[0],source:'payload'}]}))
  assert.throws(()=>auditReceipt({...trace,state:'__proto__'}))
  assert.ok(Date.parse((await read(id)).due)>Date.now()+86000000)
  assert.equal((await send(a,'resume',request)).status,409)
  assert.equal((await send(a,'resume',{id,revision:trace.revision})).result,true)
  assert.deepEqual(await tick(),[])
  // Delayed by more than a day. One result, next time anchored at the same UTC minute.
  await db.query("update warmth_flow_jobs set due_at=now()-interval '31 hours' where id=$1",[id])
  const cloud=await tick()
  assert.equal(cloud.length,1)
  assert.equal((await dispatch(cloud[0])).saved,true)
  assert.equal((await dispatch(cloud[0])).status,403)
  assert.deepEqual(await tick(),[])
  const row=await read(id)
  assert.equal(row.resultSource,'cloud')
  const mixed=analyze(auditReceipt(await journal(id))).report
  assert.equal(mixed.counts.cloudDone,1)
  assert.equal(mixed.counts.deviceDone,1)
  assert.equal(mixed.counts.claimed,1)
  assert.equal(mixed.intervals.overall.count,1)
  assert.equal(mixed.intervals.delivery.count,1)
  assert.equal(mixed.intervals.processing.count,1)
  assert.equal(mixed.intervals.handoff.count,1)
  assert.equal(mixed.intervals.scheduled.count,0)
  assert.equal(row.state,'queued')
  assert.equal(row.remaining,1)
  assert.ok(Math.abs(Date.parse(row.due)-Date.now()-17*3600000)<15000)
  assert.equal((await send(a,'pause',{id,revision:row.revision})).result,true)
  const next={...request,revision:(await read(id)).revision,receipt:uuid()}
  const take=await send(a,'take',next)
  const last=await send(a,'deviceFinish',await prepare({...next,task:x.task},take.result.lease))
  assert.equal(last.result.state,'done')
  assert.equal((await read(id)).completed,3)
  assert.equal((await send(a,'erase',{id,revision:last.result.revision})).result,true)
  assert.equal(await journal(id),null)
  assert.equal(await read(id),undefined)
  const erased=(await db.query('select * from warmth_flow_jobs where id=$1',[id])).rows[0]
  assert.deepEqual(erased.payload,{})
  assert.deepEqual(erased.history,[])
  for(const k of ['result','receipt','lease','ticket'])assert.equal(erased[k],null)
  console.log('Three-device race, identity, repeatable upgrade under lease, envelopes, mixed series and erasure passed')

  for(const action of ['cancel','stop','pause','tick','list']) {
    const y=await create()
    const {id}=y
    const {result:{lease}}=await send(a,'take',y)
    const proof=await prepare(y,lease)
    const current=await read(id)
    assert.equal(current.device,true)
    if (action==='tick'||action==='list') {
      await db.query("update warmth_flow_jobs set updated_at=now()-interval '91 seconds' where id=$1",[id])
      assert.equal((await send(a,'deviceFinish',proof)).status,409)
      if(action==='tick')assert.deepEqual(await tick(),[])
    } else {
      // Losing the write race between validation and the final transaction.
      assert.ok(await api(a,'deviceCheck',proof))
      assert.equal((await send(a,action,{id,revision:current.revision})).result,true)
    }
    assert.equal(await api(a,'deviceFinish',proof),null)
    const after=await read(id)
    assert.equal(after.state, ['cancel','stop'].includes(action)?'cancelled':'paused')
    assert.equal(after.device,false)
    assert.equal(after.completed,0)
    assert.equal(after.hasResult,false)
    assert.equal((await send(a,'take',y)).status,409)
    assert.equal((await send(a,'deviceFinish',proof)).status,409)
    assert.deepEqual(await tick(),[])
    if (action==='pause') {
      assert.equal((await journal(id)).events.at(-1).event,'recalled')
      const second=await send(a,'take',{...y,revision:after.revision,receipt:uuid()})
      assert.notEqual(lease,second.result.lease)
      assert.equal((await send(a,'deviceFinish',proof)).status,409)
      assert.equal((await send(a,'cancel',{id})).result,true)
    }
    if (action==='tick'||action==='list')assert.equal((await journal(id)).events.at(-1).event,'expired')
  }
  console.log('Revocation between check and commit, stale devices, timer expiry and global stop passed')

  // All thirty occurrences of a weekly schedule, including a worker retry.
  const y=await create({period:7,times:30,graph:chain('archive','data','output')})
  await api(a,'resume',y)
  for(let i=0;i<30;i++){
    await db.query("update warmth_flow_jobs set due_at=now()-interval '1 day' where id=$1",[y.id])
    if(i===7){
      const [lost]=await tick()
      const current=await api(null,'claim',{ticket:lost.ticket})
      await db.query("update warmth_flow_jobs set updated_at=now()-interval '121 seconds' where id=$1",[y.id])
      assert.equal(await api(null,'finish',{...current,status:'done'}),false)
    }
    const work=await tick()
    assert.equal(work.length,1)
    assert.equal((await dispatch(work[0])).saved,true)
    const j=await read(y.id)
    assert.equal(j.completed,i+1)
    assert.equal(j.remaining,29-i)
    assert.equal(j.state,i<29?'queued':'done')
    if(i<29)assert.ok(Math.abs(Date.parse(j.due)-Date.now()-6*86400000)<15000)
  }
  const old=await create()
  for(let i=0;i<55;i++){
    await api(a,'resume',{id:old.id})
    await api(a,'pause',{id:old.id})
  }
  const log=await journal(old.id)
  assert.equal(log.events.length,96)
  for(const k of ['message','ticket','lease','payload','owner_id','result'])assert.ok(!JSON.stringify(log).includes(k))
  assert.equal(log.events.at(-1).revision,log.revision)
  await db.query("update warmth_flow_jobs set updated_at=now()-interval '31 days'")
  await tick()
  assert.deepEqual(await api(a,'list'),[])
  console.log('30 simulated weekly due dates, single recovery, retention and metadata cap passed')
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { candidates, chooser, compared, compare, limit } from '../../os/flow/cloud-compare.mjs'

const base = Date.parse('2026-12-17T20:00:00Z')
const date = ms => new Date(base + ms).toISOString()
function task(durations, { retry = false, device = false, cancelled = false } = {}) {
  const id = randomUUID()
  const events = []
  let completed = 0, due = 0
  function emit(event, source, state, at, token) {
    events.push({ at:date(at), due:date(due), completed, remaining:durations.length-completed,
      event, state, source, revision:events.length+1, ...(token ? { receipt:token } : {}) })
  }
  emit('submitted','owner','queued',-500)
  if (cancelled) emit('cancelled','owner','cancelled',-10)
  else for (const duration of durations) {
    const start = due
    const token = device ? randomUUID() : null
    if (device) {
      emit('paused','owner','paused',start)
      emit('taken','device','running',start+1,token)
    } else {
      if (retry) {
        emit('dispatched','cloud','running',start)
        emit('retry','cloud','queued',start+100)
      }
      emit('dispatched','cloud','running',start+(retry?200:1))
      emit('claimed','cloud','running',start+(retry?210:2))
    }
    completed++
    if (completed < durations.length) due += 86400000
    emit('completed',device?'device':'cloud',completed===durations.length?'done':'queued',start+duration,token)
  }
  const last = events.at(-1)
  const fields = { revision:last.revision, state:last.state, remaining:last.remaining, completed, version:3 }
  const row = { ...fields, id, name:'<img src=x>校時', updated:last.at, privateNote:'SECRET' }
  const journal = { ...fields, events, job:id, name:row.name, payload:'SECRET', output:{secret:true} }
  return { row, journal }
}
const run = (entries, hook, active = ()=>true, progress) => {
  const rows = candidates(entries.map(x=>x.row))
  const byId = new Map(entries.map(x=>[x.row.id,x.journal]))
  return compare(rows, id=>hook ? hook(byId.get(id),id) : byId.get(id), active, progress)
}
test('Aggregate by run over selected journals. A cancellation and device completion add no cloud latency.',async()=>{
  const entries = [task([10,20,90]), task([240],{retry:true}), task([1],{cancelled:true}), task([2400],{device:true})]
  const { report, rows, slowest } = await run(entries)
  assert.deepEqual(report,{
    format:'warmth.flow.comparison.v1',jobs:4,
    states:{queued:0,running:0,paused:0,cancelled:1,done:3,failed:0},
    coverage:{complete:4,partial:0,empty:0},
    runs:{cloud:4,device:1,retries:1,recovered:1},
    dueToResult:{count:4,medianMs:20,p95Ms:null,maxMs:240},
  })
  assert.equal(slowest,rows[1])
  assert.deepEqual(slowest.longest,{ index:5, total:240, scheduled:0, retries:1, beforeSuccess:200, delivery:10, processing:30 })
  const file = JSON.stringify(report)
  assert.doesNotMatch(file,/id|PRIVATE|SECRET|receipt|payload|[0-9a-f]{8}-|2026-|校時|img/)
  for (const html of [chooser(rows.map(r=>r.row),new Set()),compared({ report, rows, slowest })]) {
    assert(!html.includes('<img') && html.includes('&lt;img') && !html.includes('SECRET'))
  }
})
test('Nearest-rank percentiles pool actual samples. Only full runs contribute elapsed time.',async()=>{
  const entries = [task(Array.from({length:19},(_,i)=>10+i)), task([39])]
  const a = await run(entries)
  assert.deepEqual(a.report.dueToResult,{count:20,medianMs:19,p95Ms:28,maxMs:39})
  entries[0].journal.events.splice(0,2)
  const b = await run(entries)
  assert.equal(b.report.coverage.partial,1)
  assert.equal(b.report.dueToResult.count,19)
  assert.equal(b.report.dueToResult.p95Ms,null)
  entries[0].journal.events = []
  entries[1].journal.events.shift()
  const c = await run(entries)
  assert.deepEqual(c.report.coverage,{empty:1,partial:1,complete:0})
  assert.equal(c.report.runs.cloud,1)
  assert.equal(c.report.dueToResult.count,0)
  assert.equal(c.slowest,null)
  assert.match(compared(c),/沒有可以完整計時/)
})
test('Do not merge a new revision, different state, corrupt row or partial response into the report.',async()=>{
  for (const mutate of [
    j=>j.revision++, j=>j.version++, j=>j.completed++, j=>j.remaining++, j=>{j.state='queued'},
    j=>j.events.at(-1).revision--, j=>j.events.at(-1).completed--, j=>{j.events.at(-1).state='paused'},
    j=>{j.events[2].at='no'}, j=>{j.events[1].event='unknown'}, j=>{j.events.length=97},
  ]) {
    const entries=[task([100]),task([31])]
    mutate(entries[0].journal)
    await assert.rejects(run(entries),/重新整理|收據格式/)
  }
  const broken = [task([100]),task([10]),task([50])]
  let reads = 0
  await assert.rejects(run(broken,async j=>{
    if (++reads===1) throw Error('lost')
    return j
  }),/lost/)
  assert.equal(reads,2)
})
test('At most two reads in flight. Preserve list order, stop at an owner change and never publish a partial batch.',async()=>{
  const entries=Array.from({length:limit},(_,i)=>task([100+i]))
  const progress = []
  let active=0, peak=0
  const data=await run(entries,async (j,id)=>{
    peak=Math.max(peak,++active)
    await new Promise(resolve=>setTimeout(resolve,id===entries[0].row.id?22:1))
    active--
    return j
  },()=>true,(done,total)=>progress.push([done,total]))
  assert.equal(peak,2)
  assert.deepEqual(progress,entries.map((_,i)=>[i+1,entries.length]))
  assert.deepEqual(data.rows.map(r=>r.row.id),entries.map(e=>e.row.id))
  let current = true, reads = 0
  await assert.rejects(run(entries,j=>{
    reads++
    return j
  },()=>current,()=>{current=false}),/已停止/)
  assert.equal(reads,2)
})
test('Eligibility comes from this list, not a pasted ID. Reject duplicates and oversize batches before reads.',async()=>{
  const a=task([210]), b=task([211])
  const eligible=candidates([null,{...b.row,id:'freeform'},a.row,b.row,a.row,{...a.row,id:randomUUID(),revision:null}])
  assert.deepEqual(eligible.map(x=>x.id),[a.row.id,b.row.id])
  assert(!JSON.stringify(eligible).includes('SECRET'))
  let reads=0
  for(const list of [[],[a.row],[a.row,a.row],[a.row,{...b.row,id:'x'}],Array.from({length:11},()=>task([21]).row)])
    await assert.rejects(compare(list,()=>{reads++},()=>true),/選取/)
  assert.equal(reads,0)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { analyze } from '../../os/flow/cloud-metrics.mjs'
import { auditReceipt, historyView } from '../../os/flow/cloud-handoff.mjs'

const base = Date.parse('2026-12-07T00:00:00Z')
const time = ms => new Date(base + ms).toISOString()
const receipt = randomUUID()
const event = (kind, at, due = 0, completed = 0) => {
  const device = ['taken', 'recalled', 'expired', 'returned'].includes(kind)
  const source = ['paused', 'resumed', 'submitted', 'cancelled'].includes(kind) ? 'owner' : device ? 'device' : 'cloud'
  const state = ['submitted', 'resumed', 'completed', 'retry'].includes(kind) ? 'queued' :
    ['paused', 'recalled', 'expired', 'returned'].includes(kind) ? 'paused' :
      ['cancelled', 'failed'].includes(kind) ? kind : 'running'
  return { source, state, event: kind === 'returned' ? 'completed' : kind,
    at: time(at), due: time(due), completed, remaining: 25 - completed, ...(device ? { receipt } : {}) }
}
function trace(events, first = 1) {
  return auditReceipt({
    version: 9,
    state: events.at(-1)?.state || 'queued',
    completed: 0, remaining: 8, revision: events.length + first - 1,
    events: events.map((e, i) => ({ ...e, revision: first + i })),
  })
}
test('recurring jobs use dispatch due, retries and resumes are independent', () => {
  const day = 86400000
  const record = trace([
    event('submitted', -20),
    event('dispatched', 1000), event('claimed', 1300), event('completed', 1540, day, 1),
    event('dispatched', day + 4000, day, 1), event('retry', day + 125000, day, 1),
    event('dispatched', day + 130000, day, 1), event('claimed', day + 130350, day, 1),
    event('completed', day + 130851, day * 2, 2),
    event('paused', day * 2, day * 2, 2), event('resumed', day * 3, day * 2, 2),
    event('dispatched', day * 3 + 3000, day * 2, 2), event('failed', day * 3 + 5000, day * 2, 2),
  ])
  const before = structuredClone(record)
  const { report, notes } = analyze(record)
  assert.deepEqual(before, record)
  const { counts, intervals } = report
  assert.equal(report.coverage, 'complete')
  assert.deepEqual(intervals.scheduled, { count: 2, maxMs: 4000, medianMs: 1000, p95Ms: null })
  assert.equal(intervals.delivery.maxMs, 350)
  assert.equal(intervals.retryWait.maxMs, 5000)
  assert.deepEqual(intervals.dueToResult,{count:2,medianMs:1540,p95Ms:null,maxMs:130851})
  assert.deepEqual(intervals.recovery,{count:1,medianMs:126851,p95Ms:null,maxMs:126851})
  const summary=historyView(randomUUID(),record)
  assert.match(summary,/到期至結果寫回 1.54 秒/)
  assert.match(summary,/首次派送至重試成功 2 分 6\.851 秒/)
  assert.equal(intervals.processing.maxMs, 501)
  assert.deepEqual([counts.dispatched, counts.claimed, counts.retry, counts.failed, counts.cloudDone], [4, 2, 1, 1, 2])
  assert.deepEqual(notes[3], { processing: 240, overall: 540 })
  assert.deepEqual(notes[11], { resumed: true })
  assert.match(historyView(randomUUID(), record), /本次派送至完成 540 毫秒/)
})
test('only matching device handoffs count toward elapsed time, including early execution', () => {
  const record = trace([event('submitted', -60), event('paused', -59), event('taken', -47),
    event('recalled', -45), event('taken', -44), event('returned', -12, 86400000, 1)])
  const { report } = analyze(record)
  assert.equal(report.intervals.scheduled.count, 0)
  assert.equal(report.intervals.dueToResult.count,0)
  assert.equal(report.intervals.recovery.count,0)
  assert.equal(report.counts.cloudDone, 0)
  assert.equal(report.counts.recalled, 1)
  assert.equal(report.counts.deviceDone, 1)
  assert.equal(report.intervals.handoff.maxMs, 32)
  record.events.at(-1).receipt = randomUUID()
  const mismatch = analyze(record).report
  assert.equal(mismatch.intervals.handoff.count, 0)
  assert.equal(mismatch.coverage, 'partial')
  assert.equal(mismatch.counts.deviceDone, 1)
  assert.doesNotMatch(JSON.stringify(mismatch), /2026|receipt|ticket|lease|payload|"at"|"due"|version|revision|[a-f0-9-]{36}/)
  assert.throws(() => auditReceipt({ ...record, events: [{ ...record.events[0], at: null }] }))
})
test('incomplete receipts, out-of-order clocks and gaps do not manufacture intervals', () => {
  assert.equal(analyze(trace([])).report.coverage, 'empty')
  const tail = trace([event('claimed', 40), event('completed', 50, 0, 1)], 33)
  const report = analyze(tail).report
  assert.equal(report.coverage, 'partial')
  assert.equal(report.intervals.processing.maxMs, 10)
  assert.equal(report.intervals.overall.count, 0)
  tail.events[1].revision++
  assert.equal(analyze(tail).report.intervals.processing.count, 0)
  const backward = trace([event('submitted', -2), event('dispatched', 20), event('claimed', 19)])
  assert.equal(analyze(backward).report.intervals.delivery.count, 0)
  assert.match(historyView(randomUUID(), backward), /部分過程/)
})
test('nearest rank p95 needs at least twenty measurements', () => {
  const list = [event('submitted', -5)]
  for (let i = 0; i < 20; i++) {
    const due = i * 86400000
    list.push(event('dispatched', due + i, due, i), event('claimed', due + i + 5, due, i),
      event('completed', due + i + 10, due + 86400000, i + 1))
  }
  assert.equal(analyze(trace(list)).report.intervals.scheduled.p95Ms, 18)
  assert.equal(analyze(trace(list)).report.intervals.dueToResult.p95Ms,28)
  assert.equal(analyze(trace(list.slice(0,-3))).report.intervals.scheduled.p95Ms, null)
})
test('A complete retry chain includes the original delay even if an earlier claim was lost',()=>{
  const rows=[event('submitted',-2000),event('dispatched',360),event('claimed',430),
    event('retry',122000),event('dispatched',123000),event('retry',250000),
    event('dispatched',255000),event('claimed',255030),event('completed',255050,86400000,1)]
  const {report,finishes}=analyze(trace(rows))
  assert.equal(report.coverage,'complete')
  assert.deepEqual(finishes.at(-1),{dueToResult:255050,recovery:254690})
  assert.deepEqual(analyze(trace(rows)).longest, {
    index: 8, total: 255050, scheduled: 360, retries: 2, beforeSuccess: 254640,
    delivery: 30, processing: 20,
  })
  assert.match(historyView(randomUUID(),trace(rows)), /先前嘗試與等待重試（2 次） · 4 分 14\.64 秒/)
  assert.equal(report.intervals.overall.maxMs,50)
  assert.equal(report.intervals.delivery.count,2)
  assert.equal(report.intervals.retryWait.count,2)
  assert.equal(report.intervals.processing.count,1)
  assert.doesNotMatch(JSON.stringify(report),/2026-|T00:|receipt|ticket|lease|payload|"at"|"due"|revision/)
  for(const change of [
    rows=>rows.slice(3),
    rows=>[...rows.slice(0,4),event('paused',122100),event('resumed',122110),...rows.slice(4)],
    rows=>[rows[0],event('paused',0),event('resumed',5),...rows.slice(1)],
    rows=>rows.map((r,i)=>i===3?{...r,due:time(500)}:r),
    rows=>rows.map((r,i)=>i===4?{...r,completed:7}:r),
    rows=>rows.map((r,i)=>i===7?{...r,completed:8}:r),
    rows=>rows.map((r,i)=>i===6?{...r,at:time(199000)}:r),
    rows=>rows.map((r,i)=>i===5?{...r,source:'device'}:r),
    rows=>rows.map((r,i)=>i===1?{...r,at:time(-40)}:r),
    rows=>rows.slice(0,-1)
  ]){
    const modified=analyze(trace(change(rows))).report
    assert.equal(modified.intervals.dueToResult.count,0)
    assert.equal(modified.intervals.recovery.count,0)
    assert.equal(analyze(trace(change(rows))).longest, undefined)
  }
})

test('Breakdown is from one run, picks latest on ties and never enters the download', () => {
  const rows = [event('submitted', -1)]
  function add(completed, scheduled, delivery, processing) {
    const due = completed * 86400000
    const start = due + scheduled
    rows.push(event('dispatched', start, due, completed),
      event('claimed', start + delivery, due, completed),
      event('completed', start + delivery + processing, due + 86400000, completed + 1))
  }
  add(0, 0, 0, 0)
  const first = analyze(trace(rows))
  assert.equal(first.longest.total, 0)
  assert.match(historyView(randomUUID(), trace(rows)), /這次排程 · 共 0 毫秒/)
  add(1, 1000, 10, 15)
  add(2, 20, 700, 305)
  add(3, 0, 40, 980)
  const { longest, report } = analyze(trace(rows))
  assert.deepEqual(longest, {
    index: 9, total: 1025, scheduled: 20, retries: 0, beforeSuccess: 0, delivery: 700, processing: 305,
  })
  assert.equal(report.intervals.processing.maxMs, 980)
  assert.doesNotMatch(JSON.stringify(report), /longest|index|beforeSuccess/)
  const html = historyView(randomUUID(), trace(rows))
  assert.match(html, /等待首次派送 · 20 毫秒/)
  assert.match(html, /成功派送到接收 · 700 毫秒/)
  assert.match(html, /接收到寫回結果 · 305 毫秒/)
  assert.match(html, /耗時最久的排程<\/small>\s+<small>第 10 版紀錄/)
  assert.doesNotMatch(html, /先前嘗試與等待重試/)
})

test('Do not round away a failed attempt or show 60 seconds at a minute boundary', () => {
  const rows = [event('submitted', -20), event('dispatched', 59999),
    event('retry', 120000), event('dispatched', 120001), event('claimed', 120002),
    event('completed', 3720003, 86400000, 1)]
  const html = historyView(randomUUID(), trace(rows))
  assert.match(html, /等待首次派送 · 59\.999 秒/)
  assert.match(html, /先前嘗試與等待重試（1 次） · 1 分 0\.002 秒/)
  assert.match(html, /登記重試至再次派送 1 毫秒/)
  assert.match(html, /這次排程 · 共 1 小時 2 分 0\.003 秒/)
})

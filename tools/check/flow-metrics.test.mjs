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
  assert.equal(analyze(trace(list.slice(0,-3))).report.intervals.scheduled.p95Ms, null)
})

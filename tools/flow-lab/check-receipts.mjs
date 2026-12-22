// Cross-check actual Edge journals with a calculation independent of the UI.
// Nothing in this check needs a task ID, user details or step results.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { auditReceipt, historyView } from '../../os/flow/cloud-handoff.mjs'
import { analyze } from '../../os/flow/cloud-metrics.mjs'

const snapshots = JSON.parse(readFileSync(0, 'utf8'))
assert.ok(snapshots.length > 1)
let completed = 0, recovered = 0, cancelled = 0
for (const snapshot of snapshots) {
  const trace = auditReceipt(snapshot)
  const { report, finishes, longest } = analyze(trace)
  const html = historyView('local-check', trace)
  assert.equal(report.coverage, 'complete')
  assert.doesNotMatch(JSON.stringify(report), /\d{4}-\d\d-\d\dT|receipt|ticket|lease|payload|"at"|"due"|revision|userId|jobId|outputs/)
  if (trace.state === 'cancelled') {
    ++cancelled
    assert.equal(report.intervals.dueToResult.count, 0)
    assert.equal(report.intervals.recovery.count, 0)
    assert.equal(longest, undefined)
    assert.doesNotMatch(html, /到期至結果寫回|data-breakdown/)
    continue
  }
  ++completed
  const events = trace.events
  const initial = events.find(row => row.event === 'dispatched')
  const finish = events.at(-1)
  assert.equal(finish.event, 'completed')
  const done = Date.parse(finish.at)
  const elapsed = done - Date.parse(initial.due)
  assert.ok(elapsed >= 0)
  assert.deepEqual(report.intervals.dueToResult, {
    count: 1, medianMs: elapsed, p95Ms: null, maxMs: elapsed,
  })
  assert.equal(finishes.at(-1).dueToResult, elapsed)
  assert.equal(longest.total, elapsed)
  assert.equal(longest.index, events.length - 1)
  assert.equal(longest.retries, events.filter(row => row.event === 'retry').length)
  const last = events.findLast(row => row.event === 'dispatched')
  assert.equal(longest.beforeSuccess, Date.parse(last.at) - Date.parse(initial.at))
  assert.equal(longest.scheduled + longest.beforeSuccess + longest.delivery + longest.processing, elapsed)
  assert.match(html, /data-breakdown/)
  assert.match(html, /到期至結果寫回/)
  if (events.some(row => row.event === 'retry')) {
    ++recovered
    const recovery = done - Date.parse(initial.at)
    assert.equal(report.intervals.recovery.count, 1)
    assert.equal(report.intervals.recovery.maxMs, recovery)
    assert.equal(finishes.at(-1).recovery, recovery)
    assert.match(html, /首次派送至重試成功/)
  } else {
    assert.equal(report.intervals.recovery.count, 0)
    assert.doesNotMatch(html, /首次派送至重試成功/)
  }
}
assert.equal(cancelled, 1)
assert.equal(recovered, snapshots.length > 3 ? 1 : 0)
console.log('PASS receipt views', JSON.stringify({ completed, recovered, cancelled }))

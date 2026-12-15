import test from 'node:test'
import assert from 'node:assert/strict'
import { reserve, recordUsage, modelReport, forecast } from '../../../os/flow/costs.mjs'
import { chain } from '../../../os/flow/graph.mjs'
const now = Date.parse('2026-12-15T00:00:00Z')
const day = 86400000
function config(source = 'warmth', model = 'chat', cost = 100) {
  return {
    cost,
    destination: { source, model, host: 'https://private.example', binding: 'private-binding' },
    prompt: 'private-input',
  }
}
test('daily atomic cap, mixed providers, metered and missing reports, UTC rollover and 30-day retention', () => {
  const b = { limit: 300 }
  const tag = reserve(b, config(), now - 1).last
  reserve(b, config('external'), now)
  assert.equal(b.used, 100)
  recordUsage(b, b.last, { status: 'Failed' })
  recordUsage(b, tag, { status: 'Completed', usage: { input: 150, output: 40 } })
  assert.equal(modelReport(b, 1, now).rows.length, 1)
  assert.equal(modelReport(b, 1, now).total.failed, 1)
  assert.equal(modelReport(b, 2, now).rows.length, 2)
  assert.equal(reserve(b, config('external', 'chat', 300), now).last, null)
  assert.equal(b.used, 100)
  reserve(b, config('external', 'chat', 200), now)
  assert.equal(b.used, 300)
  assert.deepEqual(modelReport(b, 30, now).total, {
    reserved: 400,
    attempts: 3,
    completed: 1,
    failed: 1,
    metered: 1,
    input: 150,
    output: 40,
  })
  assert.doesNotMatch(JSON.stringify(b), /private|prompt|binding/)
  reserve(b, config('warmth', 'chat'), now + 29 * day)
  assert.equal(b.ledger.length, 2)
  assert.equal(modelReport(b, 30, now + 30 * day).total.reserved, 100)
  assert.throws(() => modelReport(b, 31, now))
  assert.throws(() => reserve(b, config('warmth', 'chat', -1), now))
})
test('reserved usage is bounded and never includes prompts or provider URLs', () => {
  const b = { limit: 10000 }
  for (let i = 0; i < 50; i++) {
    reserve(b, config('external', 'provider-' + i), now)
    recordUsage(b, b.last, { status: 'Completed', usage: { input: 0, output: 2 } })
  }
  reserve(b, config('external', 'https://private.example?secret=123'), now)
  recordUsage(b, b.last, { status: 'Failed', usage: { input: 'unknown', output: 50 } })
  const { rows, total } = modelReport(b, 1, now)
  assert.equal(rows.length, 33)
  assert.equal(total.attempts, 51)
  assert.equal(total.metered, 50)
  assert.equal(total.output, 100)
  assert.doesNotMatch(JSON.stringify(rows), /private|secret/)
})
test('plan forecast uses the declared per-node estimates without charging or counting local operations', () => {
  const g = chain('estimate', ...Array.from({ length: 20 }, () => 'model'), 'output', 'time')
  assert.deepEqual(forecast(g, 28), { amount: 2000, daily: 56000, monthly: 1680000, calls: 560 })
  assert.equal(g.budget, 0)
  for (const bad of [0, 0.5, -1, Number.MAX_SAFE_INTEGER]) assert.throws(() => forecast(g, bad))
})

test('real receipt is counted separately from the ceiling and never exported as spending authority', async () => {
  const { portable } = await import('../../../os/flow/skills.mjs')
  const g = chain('wallet', 'model', 'output')
  g.nodes[1].config.wallet = 'minimal'
  g.nodes[1].config.cost = 45
  assert.equal(portable(g).nodes[1].config.wallet, undefined)
  const b = { limit: 100 }
  const tag = reserve(b, config(), now).last
  recordUsage(b, tag, { status: 'Failed', receipt: { amount: 45, ref: 'private' } })
  const report = modelReport(b, 1, now)
  assert.equal(report.total.charged, 45)
  assert.equal(report.total.reserved, 100)
  assert.equal(report.total.receipts, 1)
  assert.doesNotMatch(JSON.stringify(report), /private/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { auditReport, taskList, receiptPanel } from '../../../os/flow/tasks.mjs'
import { chain } from '../../../os/flow/graph.mjs'

test('Agent inbox retains older approvals, nearest deadlines first, hides erased runs and deduplicates overlapping reads', () => {
  const active = [
    { id: 'r1', status: 'WaitingApproval', updated: 1, expiresAt: 30 },
    { id: 'r2', status: 'WaitingApproval', updated: 2, expiresAt: 40 },
    { id: 'r3', status: 'WaitingApproval', updated: 1, expiresAt: 20 },
    { id: 'r4', status: 'Running', updated: 6 },
    { id: 'r5', status: 'Paused', updated: 7 },
  ]
  const recent = [
    { id: 'r2', status: 'Completed', updated: 3 },
    { id: 'r4', status: 'Queued', updated: 5 },
    { id: 'r6', status: 'Cancelled', updated: 4, uncertain: true },
    { id: 'r7', erased: true },
  ]
  const result = taskList(active, recent)
  assert.deepEqual(
    result.map((x) => x.id),
    ['r3', 'r1', 'r6', 'r5', 'r4', 'r2'],
  )
  assert.equal(result.find((r) => r.id === 'r4').status, 'Running')
  assert.equal(result[5].status, 'Completed')
  assert.equal(active[0].id, 'r1')
})
test('portable receipt retains known usage, step order, risk and decisions only, no identifying fields, source text or secret', () => {
  const graph = chain('PRIVATE name', 'model', 'mcp', 'output')
  const id = graph.nodes[1].id
  const run = {
    id: 'PRIVATE key',
    name: '<script>PRIVATE</script>',
    trigger: { message: 'PRIVATE prompt' },
    version: 1,
    cost: 400,
    status: 'Failed',
    created: 1,
    updated: 4,
    history: [
      { action: 'approve', node: id, reviewedAt: 1, at: 2, token: 'PRIVATE token' },
      { action: 'PRIVATE action', at: 3 },
    ],
    steps: {
      [id]: {
        status: 'Completed',
        usage: { input: 45, output: 12 },
        receipt: { ref: 'PRIVATE bill', amount: 22 },
        cost: 100,
        output: 'PRIVATE result',
        input: 'PRIVATE data',
        model: 'PRIVATE model',
        config: { authorization: 'PRIVATE secret' },
      },
      [graph.nodes[2].id]: { status: 'Failed', error: 'PRIVATE URL', attempts: 1, uncertain: true },
    },
  }
  const receipt = auditReport(run, graph)
  assert.deepEqual(receipt.history, [{ action: 'approve', step: 2, reviewedAt: 1, at: 2 }])
  assert.equal(receipt.inputTokens, 45)
  assert.equal(receipt.outputTokens, 12)
  assert.equal(receipt.uncertain, true)
  assert.equal(receipt.approved, 1)
  assert.equal(receipt.charged, 22)
  assert.equal(receipt.reserved, 400)
  assert.doesNotMatch(JSON.stringify(receipt), /PRIVATE|token|secret|authorization/)
  assert.doesNotMatch(
    receiptPanel(run, graph, () => ''),
    /<script>/,
  )
  const blank = auditReport({ steps: {}, status: 'Queued' }, graph)
  assert.equal(blank.charged, undefined)
  assert.equal(blank.inputTokens, undefined)
  assert.equal(blank.outputTokens, undefined)
})

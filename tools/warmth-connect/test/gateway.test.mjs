import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'
import { Gateway, connector } from '../gateway.ts'
import { workspace, openDatabase } from '../store.ts'
import { Runtime } from '../../../os/flow/runtime.mjs'
import { chain } from '../../../os/flow/graph.mjs'
test('workspace encryption, owner isolation, authentication of ciphertext', () => {
  const db = openDatabase(':memory:'),
    key = randomBytes(32)
  const a = workspace(db, 'A', key),
    b = workspace(db, 'B', key)
  a.change('flows', 'x', () => ({ text: 'do not disclose' }))
  assert.equal(b.get('flows', 'x'), undefined)
  assert.equal(a.get('flows', 'x').text, 'do not disclose')
  assert.ok(
    !Buffer.from(db.prepare('SELECT payload FROM workflows').get().payload).includes('do not disclose'),
  )
  assert.throws(() => workspace(db, 'A', randomBytes(32)))
  db.exec("UPDATE workflows SET owner='B'")
  assert.throws(() => b.get('flows', 'x'))
  db.close()
})
for (const legacy of [false, true])
  test('SDK stdio discovery and full workflow ' + (legacy ? 'legacy' : 'modern'), async () => {
    const db = openDatabase(':memory:'),
      store = workspace(db, 'test', randomBytes(32))
    const spec = connector.parse({
      name: '餘溫',
      id: 'native',
      transport: 'stdio',
      command: process.execPath,
      args: [fileURLToPath(new URL('../native.ts', import.meta.url)), ...(legacy ? ['--legacy'] : [])],
      grants: { 'warmth.time': 0 },
      readPrompts: true,
    })
    const gateway = new Gateway(store, [spec])
    try {
      await gateway.sync(spec)
      const state = gateway.state()[0]
      assert.equal(state.protocol, legacy ? '2025-11-25' : '2026-07-28')
      assert.equal(state.prompts[0].name, 'warmth.summary')
      const [t] = gateway.tools()
      assert.equal(t.name, 'warmth.time')
      const g = chain('Live', ['mcp', { tool: t.id, signature: t.signature, args: {} }], 'output')
      const runtime = new Runtime(store, gateway)
      await runtime.save('live', g)
      await runtime.publish('live', 1)
      await runtime.start('live', 1, '', 'run')
      for (let i = 0; i < 3; i++) await runtime.tick()
      assert.equal(
        store.get('runs', 'run').status,
        'WaitingApproval',
        JSON.stringify(store.get('runs', 'run')),
      )
      await runtime.control(
        'run',
        'approve',
        g.nodes[1].id,
        (await runtime.review('run', g.nodes[1].id)).token,
      )
      for (let i = 0; i < 4; i++) await runtime.tick()
      const r = store.get('runs', 'run')
      assert.equal(r.status, 'Completed', JSON.stringify(r))
      assert.ok(Math.abs(Date.now() - Date.parse(r.steps[g.nodes[2].id].output.iso)) < 5000)
      const oldArgs = spec.args
      spec.args = ['another-service.ts']
      assert.equal(gateway.tools().length, 0)
      assert.deepEqual(gateway.state()[0].prompts, [])
      assert.throws(() => gateway.policy(g.nodes[1], g))
      spec.args = oldArgs
      assert.ok(gateway.policy(g.nodes[1], g).confirm)
      gateway.stale.add(spec.id)
      assert.equal(gateway.tools().length, 0)
      gateway.stale.clear()
      spec.grants[t.name] = 5
      assert.throws(() => gateway.policy(g.nodes[1], g))
    } finally {
      await gateway.close()
      db.close()
    }
  })

import { workerLease } from '../store.ts'
test('only a single live worker holds a database lease and stale dispatchers cannot write', () => {
  const db = openDatabase(':memory:'),
    a = workerLease(db),
    b = workerLease(db)
  a.acquire()
  assert.throws(() => b.acquire())
  a.renew()
  a.assertOwner()
  const store = workspace(db, 'owner', randomBytes(32), a.assertOwner)
  db.exec('UPDATE worker_lease SET expires=0')
  b.acquire()
  assert.throws(() => a.renew())
  assert.throws(() => store.change('runs', 'r', () => ({ id: 'r', created: 10 })))
  a.release()
  b.assertOwner()
  b.release()
  a.acquire()
  a.release()
  db.close()
})
test('disabled connections and circuit breakers survive repeated polling without automatic retries', async () => {
  const sql = openDatabase(':memory:'),
    db = workspace(sql, 'owner', randomBytes(32))
  const cfg = connector.parse({
    name: 'tools',
    id: 'test',
    transport: 'http',
    url: 'https://offline.example',
  })
  const g = new Gateway(db, [cfg])
  let attempts = 0
  g.sync = async () => {
    attempts++
    throw Error('offline')
  }
  for (let i = 0; i < 5; i++) await assert.rejects(g.connect('test', true))
  assert.equal(g.state()[0].quarantined, true)
  g.failures.get('test').next = 0
  g.maintain()
  assert.equal(attempts, 5)
  await assert.rejects(g.connect('test'))
  await g.setEnabled('test', false)
  await assert.rejects(g.connect('test', true))
  const restarted = new Gateway(db, [cfg])
  assert.equal(restarted.state()[0].enabled, false)
  await restarted.close()
  await g.close()
  sql.close()
})
test('an operator can opt a public no-argument read into unattended execution without making writes automatic', async () => {
  const sql = openDatabase(':memory:'),
    db = workspace(sql, 'owner', randomBytes(32))
  const cfg = connector.parse({
    name: 'tools',
    id: 'test',
    transport: 'http',
    url: 'https://tools.example',
    automaticPublicReads: ['clock'],
    grants: { clock: 0 },
  })
  const g = new Gateway(db, [cfg])
  const node = { type: 'mcp', config: { tool: 'test/clock', signature: 'sha', args: {} } }
  const save = (readOnly, risk) =>
    db.change('servers', 'test', () => ({
      binding: g.binding(cfg),
      tools: [
        {
          id: 'test/clock',
          name: 'clock',
          server: 'test',
          signature: 'sha',
          risk,
          readOnly,
          schema: { type: 'object' },
        },
      ],
    }))
  save(true, 0)
  assert.equal(g.policy(node, {}, node.config).confirm, undefined)
  assert.ok(g.policy(node, {}, { ...node.config, args: { data: 'private' } }).confirm)
  save(false, 0)
  assert.ok(g.policy(node, {}, node.config).confirm)
  save(true, 4)
  assert.ok(g.policy(node, {}, node.config).confirm)
  save(true, 5)
  assert.throws(() => g.policy(node, {}, node.config))
  await g.close()
  sql.close()
})

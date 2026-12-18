import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import { setTimeout as wait } from 'node:timers/promises'
import { build, configuration } from '../server.ts'
import { chain } from '../../../os/flow/graph.mjs'
import { remote } from '../../../os/flow/remote.mjs'

async function free() {
  const s = createServer()
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok))
  const { port } = s.address()
  await new Promise((ok) => s.close(ok))
  return port
}
async function until(fn) {
  for (let i = 0; i < 80; i++) {
    const result = await fn()
    if (result) return result
    await wait(100)
  }
  throw Error('timed out')
}
test('loopback API: isolation, owner, approval, restart, schedule and audit', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'warmth-'))
  const port = await free()
  process.env.TEST_A = randomBytes(32).toString('hex')
  process.env.TEST_B = randomBytes(32).toString('hex')
  const config = configuration.parse({
    port,
    workspaces: ['A', 'B'].map((account) => ({
      account,
      workspace: 'one',
      tokenEnv: 'TEST_' + account,
      native: account === 'A',
    })),
  })
  const master = randomBytes(32),
    file = join(dir, 'data.sqlite'),
    create = () => build(config, file, master)
  let app = create()
  const a = remote(port, process.env.TEST_A),
    b = remote(port, process.env.TEST_B)
  try {
    await app.listen()
    const base = 'http://127.0.0.1:' + port + '/api/'
    assert.equal((await fetch(base + 'workflows')).status, 401)
    assert.equal(
      (
        await fetch(base + 'workflows', {
          headers: { Origin: 'https://evil.invalid', Authorization: 'Bearer ' + process.env.TEST_A },
        })
      ).status,
      403,
    )
    const t = await until(async () => (await a.tools())[0])
    const g = chain('test', ['mcp', { tool: t.id, signature: t.signature, args: {} }], 'output')
    const flow = await a.save('x', g)
    await a.publish('x', flow.revision)
    assert.equal((await b.list('flows')).length, 0)
    await assert.rejects(b.get('flows', 'x'))
    await a.start('x', 1, 'OK', 'r')
    await a.start('x', 1, 'OK', 'r')
    assert.equal((await a.list('runs')).length, 1)
    await until(async () => (await a.get('runs', 'r')).status === 'WaitingApproval')
    await app.close()
    app = create()
    await app.listen()
    await assert.rejects(b.control('r', 'approve', g.nodes[1].id))
    const incoming = [],
      controller = new AbortController()
    const stream = a.watch('r', controller.signal, (event) => incoming.push(event))
    await until(() => incoming.some((e) => e.status === 'WaitingApproval'))
    assert.equal((await a.active()).length, 1)
    assert.equal((await b.active()).length, 0)
    const node = g.nodes[1].id
    await assert.rejects(b.review('r', node))
    await assert.rejects(a.control('r', 'approve', node))
    const stale = await a.review('r', node)
    const latest = await a.review('r', node)
    assert.equal(latest.node, node)
    assert.ok(latest.until > latest.opened)
    assert.ok(!JSON.stringify(await a.get('runs', 'r')).includes(latest.token))
    await assert.rejects(a.control('r', 'approve', node, stale.token))
    await assert.rejects(b.control('r', 'approve', node, latest.token))
    await a.control('r', 'approve', node, latest.token)
    await assert.rejects(a.control('r', 'approve', node, latest.token))
    await until(async () => (await a.get('runs', 'r')).status === 'Completed')
    await stream
    assert.equal(incoming.at(-1).status, 'Completed')
    assert.equal(incoming.at(-1).count, 3)
    assert.equal((await a.active()).length, 0)
    const logs = await a.list('audit')
    assert.equal(logs.filter((l) => l.action === 'mcp.dispatch').length, 1)
    const schedule = await a.schedule('x', 1, { at: Date.now() + 600 })
    await until(async () => (await a.list('runs')).length === 2)
    assert.equal((await a.get('schedules', schedule.id)).on, false)
    await a.stop(true)
    await assert.rejects(a.start('x', 1, '', 'abc'))
    await a.stop(false)
    await a.remove('schedules', schedule.id)
    assert.deepEqual(await a.list('schedules'), [])
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('scoped webhook cannot inspect runs, switch event destinations or use the management token', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'warmth-hook-'))
  const port = await free()
  const token = (process.env.TEST_MANAGER = randomBytes(32).toString('hex'))
  const sender = (process.env.TEST_WEBHOOK = randomBytes(32).toString('hex'))
  const config = configuration.parse({
    port,
    workspaces: [
      {
        account: 'me',
        workspace: 'a',
        tokenEnv: 'TEST_MANAGER',
        webhooks: [{ id: 'inbox', event: 'update', tokenEnv: 'TEST_WEBHOOK', limit: 4 }],
      },
    ],
  })
  const host = build(config, join(dir, 'data.sqlite'), randomBytes(32))
  t.after(async () => {
    await host.close()
    rmSync(dir, { recursive: true, force: true })
    delete process.env.TEST_MANAGER
    delete process.env.TEST_WEBHOOK
  })
  await host.listen()
  const a = remote(port, token)
  const flow = await a.save('x', chain('incoming', 'output'))
  await a.publish('x', flow.revision)
  await a.schedule('x', 1, { event: 'update' })
  await a.schedule('x', 1, { event: 'foreign' })
  await assert.rejects(remote(port, sender).list('runs'))
  const send = (key, data) =>
    fetch('http://127.0.0.1:' + port + '/hooks/inbox', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify(data),
    })
  const packet = { unique: 'note01', message: 'only once' }
  assert.equal((await send(token, packet)).status, 401)
  assert.equal((await send(sender, { ...packet, event: 'foreign' })).status, 400)
  assert.equal((await send(sender, packet)).status, 202)
  assert.equal((await send(sender, packet)).status, 202)
  assert.equal((await send(sender, { ...packet, message: 'conflict' })).status, 400)
  assert.equal((await send(sender, packet)).status, 429)
  assert.equal((await a.list('runs')).length, 1)
})

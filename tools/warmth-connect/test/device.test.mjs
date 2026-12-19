import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'node:net'
import { request } from 'node:https'
import { execFileSync } from 'node:child_process'
import { build, configuration } from '../server.ts'
import { chain } from '../../../os/flow/graph.mjs'
import { remote } from '../../../os/flow/remote.mjs'
import { enroll, synchronize } from '../../../os/flow/link.mjs'

async function free() {
  const s = createServer()
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok))
  const { port } = s.address()
  await new Promise((ok) => s.close(ok))
  return port
}
test('TLS pairing, key isolation, operator confirmation, task event, outbox, receipt, replay and revocation', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'warmth-link-'))
  const port = await free(),
    securePort = await free(),
    origin = 'https://127.0.0.1:' + securePort
  process.env.TEST_PAIR = randomBytes(32).toString('hex')
  const certFile = join(dir, 'link.crt'),
    keyFile = join(dir, 'link.key')
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'ec',
      '-pkeyopt',
      'ec_paramgen_curve:prime256v1',
      '-nodes',
      '-subj',
      '/CN=127.0.0.1',
      '-addext',
      'subjectAltName=IP:127.0.0.1',
      '-days',
      '1',
      '-keyout',
      keyFile,
      '-out',
      certFile,
    ],
    { stdio: 'ignore' },
  )
  const config = configuration.parse({
    port,
    origins: ['https://warmth.example'],
    workspaces: [{ account: 'x', workspace: 'one', tokenEnv: 'TEST_PAIR' }],
    deviceLink: { host: '127.0.0.1', origin, port: securePort, certFile, keyFile },
  })
  const app = build(config, join(dir, 'data.sqlite'), randomBytes(32))
  const host = remote(port, process.env.TEST_PAIR)
  let previous
  const call = (url, init) =>
    new Promise((yes, no) => {
      if (url.endsWith('sync')) previous = [url, init]
      const req = request(
        url,
        {
          method: init.method,
          headers: { ...init.headers, origin: 'https://warmth.example' },
          ca: readFileSync(certFile),
        },
        (res) => {
          let data = ''
          res.on('data', (buf) => (data += buf))
          res.on('end', () => yes(Response.json(JSON.parse(data), { status: res.statusCode })))
        },
      )
      req.on('error', no)
      req.end(init.body)
    })
  try {
    await app.listen()
    const { runtime } = app.workspaces[0]
    const invite = await host.invite()
    assert.equal(invite.origin, origin)
    const device = await enroll(origin, 'iPad', invite.code, call)
    assert.equal(device.key.extractable, false)
    await assert.rejects(enroll(origin, 'second', invite.code, call))
    await assert.rejects(synchronize(device, '', call))
    await assert.rejects(host.approveDevice(device.id, 'wrong'))
    const d = await host.approveDevice(device.id, device.fingerprint)
    assert.equal(d.status, 'active')
    const g = chain('link', ['sendDevice', { id: device.id, text: '{{trigger.message}}' }], 'output')
    await host.save('notice', g)
    await host.publish('notice', 1)
    await host.schedule('notice', 1, { event: d.event })
    const initial = await synchronize(device, '開始閱讀', call)
    assert.equal(initial.triggered, 1)
    assert.deepEqual(initial.messages, [])
    assert.equal((await call(...previous)).status, 403)
    for (let i = 0; i < 4; i++) await runtime.tick()
    const run = (await host.list('runs'))[0]
    assert.equal(run.status, 'WaitingApproval')
    const before = await synchronize(initial, '', call)
    assert.deepEqual(before.messages, [])
    await host.control(run.id, 'approve', g.nodes[1].id, (await host.review(run.id, g.nodes[1].id)).token)
    for (let i = 0; i < 5; i++) await runtime.tick()
    assert.equal((await host.get('runs', run.id)).status, 'Completed')
    const received = await synchronize(before, '', call)
    assert.equal(received.messages[0].text, '開始閱讀')
    assert.equal((await host.list('devices')).items[0].pending, 1)
    const ack = await synchronize(received, '', call)
    assert.equal(ack.messages.length, 1)
    assert.equal((await host.list('devices')).items[0].pending, 0)
    assert.equal(
      (
        await call(origin + '/api/workflows', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{}',
        })
      ).status,
      403,
    )
    await host.remove('devices', device.id)
    await assert.rejects(synchronize(ack, '', call))
    await assert.rejects(host.start('notice', 1, 'new', 'retry'))
    assert.doesNotMatch(JSON.stringify(await host.list('audit')), /開始閱讀|iPad/)
  } finally {
    await app.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

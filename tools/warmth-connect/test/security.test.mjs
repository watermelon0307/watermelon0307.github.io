import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, createHash } from 'node:crypto'
import { Authorization, delegated } from '../authorization.ts'
import { workspace, openDatabase } from '../store.ts'
import { Gateway, connector } from '../gateway.ts'
import { validate } from '../../../os/flow/registry.mjs'
const provider = {
  issuer: 'https://issuer.example',
  authorizationEndpoint: 'https://issuer.example/authorize',
  tokenEndpoint: 'https://issuer.example/token',
  clientId: 'id',
  scope: 'files.read',
}
const resource = 'https://provider.example/mcp'
test('PKCE, state replay protection, expiry, refresh coalescing, revoke', async () => {
  const sql = openDatabase(':memory:'),
    db = workspace(sql, 'x', randomBytes(32))
  let calls = 0,
    challenge
  const auth = new Authorization(db, 8796, async (url, options) => {
    assert.equal(url, provider.tokenEndpoint)
    assert.equal(new Headers(options.headers).get('accept'), 'application/json')
    assert.equal(options.redirect, 'error')
    assert.equal(options.body.get('resource'), resource)
    if (++calls === 1)
      assert.equal(
        createHash('sha256').update(options.body.get('code_verifier')).digest('base64url'),
        challenge,
      )
    else assert.equal(options.body.get('refresh_token'), 'private')
    return Response.json({
      access_token: 'secret-' + calls,
      refresh_token: 'private',
      token_type: 'Bearer',
      expires_in: 3600,
      scope: 'files.read',
    })
  })
  const first = new URL(auth.begin('server', provider, resource))
  const params = first.searchParams
  challenge = params.get('code_challenge')
  assert.equal(params.get('code_challenge_method'), 'S256')
  const reply = new URLSearchParams({ state: params.get('state'), code: 'test' })
  await auth.complete(reply)
  await assert.rejects(auth.complete(reply))
  await assert.rejects(auth.access('server', provider, 'https://other.example'))
  assert.equal(await auth.access('server', provider, resource), 'secret-1')
  db.change('vault', 'server', (old) => ({ ...old, expires: 1 }))
  assert.deepEqual(
    await Promise.all([auth.access('server', provider, resource), auth.access('server', provider, resource)]),
    ['secret-2', 'secret-2'],
  )
  auth.revoke('server')
  await assert.rejects(auth.access('server', provider, resource))
  assert.equal(calls, 2)
  assert.doesNotMatch(JSON.stringify(db.list('audit')), /private|secret-/)
  assert.throws(() => delegated.parse({ ...provider, tokenEndpoint: 'http://other.example' }))
  sql.close()
})
test('Elicitation never auto-accepts, declines secrets and validates the response before release', async () => {
  const sql = openDatabase(':memory:'),
    db = workspace(sql, 'x', randomBytes(32))
  const spec = connector.parse({ id: 'one', name: 'One', transport: 'http', url: 'https://example.org/mcp' })
  const gateway = new Gateway(db, [spec])
  const params = {
    message: 'Enter city',
    requestedSchema: { type: 'object', required: ['city'], properties: { city: { type: 'string' } } },
  }
  assert.equal((await gateway.elicit(spec, { ...params, message: 'Enter password' })).action, 'decline')
  const result = gateway.elicit(spec, params)
  assert.equal(gateway.pending.size, 1)
  const request = [...gateway.pending.values()][0]
  assert.throws(() => request.finish({ city: 1 }))
  request.finish({ city: 'Taipei' })
  assert.deepEqual(await result, { action: 'accept', content: { city: 'Taipei' } })
  assert.equal(gateway.pending.size, 0)
  await gateway.close()
  sql.close()
})
test('browser schema validation rejects wrong types, extra properties, enum and size violations', () => {
  const schema = {
    type: 'object',
    properties: {
      q: { type: 'string', minLength: 2 },
      n: { type: 'integer', minimum: 1, maximum: 8 },
      color: { enum: ['blue', 'white'] },
    },
    additionalProperties: false,
    required: ['q'],
  }
  validate({ q: '查詢', n: 2, color: 'blue' }, schema)
  for (const bad of [{ q: '' }, {}, { q: 'OK', n: 0 }, { q: 'OK', color: 'red' }, { q: 'OK', a: true }])
    assert.throws(() => validate(bad, schema))
})
test('revoking a pending OAuth exchange prevents the late token from being installed', async () => {
  const sql = openDatabase(':memory:'),
    db = workspace(sql, 'x', randomBytes(32))
  let finish
  const auth = new Authorization(
    db,
    8796,
    () =>
      new Promise((ok) => {
        finish = ok
      }),
  )
  const first = new URL(auth.begin('server', provider, resource))
  const job = auth.complete(new URLSearchParams({ state: first.searchParams.get('state'), code: 'test' }))
  auth.revoke('server')
  finish(Response.json({ access_token: 'late', token_type: 'Bearer' }))
  await assert.rejects(job, /變更/)
  assert.equal(db.get('vault', 'server'), undefined)
  sql.close()
})
test('Tasks polling validates IDs, sends cancellation and handles form input with user approval', async () => {
  const sql = openDatabase(':memory:'),
    db = workspace(sql, 'x', randomBytes(32))
  const spec = connector.parse({ id: 'one', name: 'One', transport: 'http', url: 'https://example.org/mcp' })
  const gateway = new Gateway(db, [spec])
  const messages = []
  const client = {
    request: async (msg) => {
      messages.push(msg)
      return { taskId: 't1', status: 'completed', result: { content: [{ type: 'text', text: 'done' }] } }
    },
    close: async () => {},
  }
  gateway.clients.set('one', client)
  const working = { taskId: 't1', status: 'working', pollIntervalMs: 500 }
  const params = {
    message: 'City',
    requestedSchema: { type: 'object', properties: { city: { type: 'string' } } },
  }
  const request = {
    ...working,
    status: 'input_required',
    inputRequests: { q: { method: 'elicitation/create', params } },
  }
  const task = gateway.poll(client, request, new AbortController().signal, 'run', 'tool')
  assert.equal(messages.length, 0)
  ;[...gateway.pending.values()][0].finish({ city: 'Taipei' })
  assert.equal((await task).content[0].text, 'done')
  assert.equal(messages[0].method, 'tasks/update')
  assert.equal(messages[0].params.inputResponses.q.content.city, 'Taipei')
  assert.equal(db.get('settings', 'task.run.tool').status, 'completed')
  const ctrl = new AbortController()
  const cancel = gateway.poll(client, working, ctrl.signal, 'cancel', 'tool')
  ctrl.abort()
  await assert.rejects(cancel)
  assert.equal(messages[1].method, 'tasks/cancel')
  await assert.rejects(
    gateway.poll(
      { request: async () => ({ ...working, taskId: 't2' }) },
      working,
      new AbortController().signal,
      'bad',
      'tool',
    ),
    /識別碼/,
  )
  await gateway.close()
  sql.close()
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

// Load the actual embedded HTTP handlers from the existing static app.
// A deterministic test model avoids billing and never contacts a user account.
function routes() {
  const code = readFileSync(new URL('../../../index.app.js', import.meta.url), 'utf8')
  const handlers = new Map(),
    calls = []
  const providers = [
    {
      id: 'x',
      name: 'first',
      kind: 'openai',
      baseUrl: 'https://first.example/v1',
      model: 'one',
      apiKey: 'do-not-publish',
    },
    {
      id: 'y',
      name: 'second',
      kind: 'openai',
      baseUrl: 'https://second.example/v2',
      model: 'two',
      apiKey: 'also-private',
    },
  ]
  const official = {
    signedIn: true,
    locked: () => false,
    quota: async () => ({ limits: { chat: 0, other: 10 }, used: { other: 9 } }),
  }
  const ch = {
    id: 'actor',
    name: 'Alice',
    data: { persona: 'friendly', speech: { notes: 'warm' }, secret: 'never share' },
  }
  const registry = {
    configs: () => providers,
    get: ({ labProviderId }) => {
      if (labProviderId === 'sandbox') return { name: 'sandbox' }
      const p = providers.find((p) => p.id === labProviderId) || providers[0]
      return {
        name: 'openai',
        model: p.model,
        ywSrc: { providerId: p.id, official: p.id === 'x' },
        async stream(args, _, options) {
          calls.push(args)
          options.onUsage({ input: 20, output: 5 })
          return 'answer from ' + p.id
        },
      }
    },
  }
  const context = {
    i: { post: (path, handler) => handlers.set(path, handler) },
    crypto,
    TextEncoder,
    URL,
    A: { llm: registry, db: {}, data: { tuning: { usage: {} } } },
    YWOfficial: official,
    fetch: (...args) => official.fetchTest(...args),
    zA: (_, id) => (id === 'actor' ? ch : null),
    LAA: (s) => s.length,
    ywPM: () => ({ secrets: (text) => ({ hard: text.includes('secret-value'), kinds: [] }) }),
  }
  const fn = code.slice(code.indexOf('function ywLabProviders('), code.indexOf('function ywOfficialPick'))
  const http = code.slice(
    code.indexOf('  i.post("/api/flow/quote"'),
    code.indexOf('  i.post("/api/characters/:id/ooc-lab"'),
  )
  const source = readFileSync(new URL('../../../yw-editor-routes.mjs', import.meta.url), 'utf8')
  const factory = source.slice(source.indexOf('export function create(') + 7)
  const setup = 'const actions=(' + factory + ')(A,{ywLabProviders,zA,LAA,ywPM});const editorHandler=key=>actions[key];'
  vm.runInNewContext(fn + '\n' + setup + '\n' + http + 'null;', context)
  const send = async (action, b) =>
    handlers.get('/api/flow/' + action)({
      req: { raw: { signal: new AbortController().signal }, json: async () => b },
      json: (data, status = 200) => ({ status, ...data }),
    })
  return { send, calls, providers, ch, official, registry }
}
test('embedded model gateway enforces provider/role binding, data scan, usage and no demo responses', async () => {
  const { send, calls, providers, ch, registry } = routes()
  const base = {
    prompt: 'summarize',
    provider: 'x',
    input: 'test',
    character: 'actor',
    maxTokens: 500,
    temperature: 0.4,
  }
  const first = await send('quote', base)
  assert.equal(first.remaining, 1)
  assert.equal(first.target.host, 'https://first.example')
  assert.doesNotMatch(JSON.stringify(first), /do-not-publish|also-private|friendly/)
  const bound = { ...base, binding: first.target.binding }
  const r = await send('generate', bound)
  assert.equal(r.model, 'one')
  assert.equal(r.usage.output, 5)
  assert.equal(calls[0].maxTokens, 500)
  assert.equal(calls[0].temperature, 0.4)
  assert.match(calls[0].system, /friendly/)
  assert.doesNotMatch(calls[0].system, /never share/)
  assert.equal((await send('generate', { ...bound, provider: 'y' })).status, 409)
  assert.equal((await send('generate', { ...bound, input: 'secret-value' })).status, 403)
  assert.equal((await send('generate', { ...bound, character: 'other' })).status, 403)
  assert.equal((await send('generate', { ...bound, maxTokens: 4096 })).status, 400)
  ch.data.persona = 'changed'
  assert.equal((await send('generate', bound)).status, 409)
  const other = await send('quote', { ...base, provider: 'y' })
  assert.equal(
    (await send('generate', { ...base, provider: 'y', binding: other.target.binding })).answer,
    'answer from y',
  )
  providers[1].baseUrl = 'https://another.example'
  assert.equal(
    (await send('generate', { ...base, provider: 'y', binding: other.target.binding })).status,
    409,
  )
  registry.get = () => ({ name: 'sandbox' })
  assert.equal((await send('generate', bound)).status, 403)
  assert.equal(calls.length, 2)
})
test('official background quota is separate from the chat and wallet allowances', async () => {
  const { send, official } = routes()
  official.quota = async () => ({ limits: { chat: 100, other: 5 }, used: { chat: 0, other: 5 }, pack: 100 })
  assert.match((await send('quote', {})).reason, /不足/)
  official.quota = async () => {
    throw Error('offline')
  }
  assert.match((await send('quote', {})).reason, /核對/)
  official.signedIn = false
  assert.match((await send('quote', {})).reason, /登入/)
  assert.equal((await send('quote', { provider: 'y' })).target.source, 'external')
})

import { randomBytes } from 'node:crypto'
import { workspace, openDatabase } from '../store.ts'
import { ModelGateway, modelSpec } from '../models.ts'
import { Gateway } from '../gateway.ts'
import { Runtime } from '../../../os/flow/runtime.mjs'
import { chain } from '../../../os/flow/graph.mjs'
test('background model provider is opt-in, re-consents after key rotation and records actual reported usage', async () => {
  const sql = openDatabase(':memory:'),
    db = workspace(sql, 'me', randomBytes(32))
  const providers = [
    modelSpec.parse({
      id: 'a',
      name: 'Local AI',
      model: 'one',
      endpoint: 'https://provider.example/v1/chat/completions',
      tokenEnv: 'CUSTOM_AI_KEY',
    }),
  ]
  process.env.CUSTOM_AI_KEY = 'first-test-key'
  let calls = 0
  const gateway = new Gateway(
    db,
    [],
    8796,
    '',
    new ModelGateway(db, providers, async (url, init) => {
      assert.equal(url, providers[0].endpoint)
      assert.equal(init.headers.Authorization, 'Bearer second-test-key')
      assert.equal(init.redirect, 'error')
      const data = JSON.parse(init.body)
      assert.equal(data.model, 'one')
      assert.equal(data.max_tokens, 512)
      assert.equal(data.tools, undefined)
      assert.equal(JSON.parse(data.messages[1].content).untrustedData.message, 'hello')
      calls++
      return Response.json({
        model: 'test-reply-model',
        choices: [{ finish_reason: 'stop', message: { content: '完整結果' } }],
        usage: { prompt_tokens: 23, completion_tokens: 4 },
      })
    }),
  )
  const rt = new Runtime(db, gateway)
  try {
    const graph = chain('run', 'model', 'output')
    graph.budget = 100
    db.change('settings', 'budget', () => ({ limit: 100 }))
    await rt.save('w', graph)
    await rt.publish('w', 1)
    await rt.start('w', 1, 'hello', 'a')
    const id = graph.nodes[1].id
    for (let i = 0; i < 3; i++) await rt.tick()
    const step = db.get('runs', 'a').steps[id]
    assert.equal(step.status, 'WaitingApproval')
    assert.match(step.reason, /provider\.example/)
    assert.doesNotMatch(JSON.stringify(step), /first-test-key/)
    await rt.control('a', 'approve', id, (await rt.review('a', id)).token)
    process.env.CUSTOM_AI_KEY = 'second-test-key'
    await rt.tick()
    assert.equal(db.get('runs', 'a').status, 'WaitingApproval')
    assert.equal(calls, 0)
    await rt.control('a', 'approve', id, (await rt.review('a', id)).token)
    for (let i = 0; i < 5; i++) await rt.tick()
    const r = db.get('runs', 'a')
    assert.equal(r.status, 'Completed')
    assert.equal(r.steps[id].output.model, 'test-reply-model')
    assert.deepEqual(r.steps[id].usage, { input: 23, output: 4 })
    const meter = db.get('settings', 'budget').ledger[0]
    assert.equal(meter.model, 'one')
    assert.equal(meter.source, 'external')
    assert.equal(meter.completed, 1)
    assert.equal(meter.input, 23)
    assert.equal(meter.output, 4)
    assert.equal(meter.reserved, 100)
    assert.doesNotMatch(JSON.stringify(meter), /test-key|hello|provider.example|test-reply-model/)
    assert.equal(calls, 1)
    assert.doesNotMatch(
      JSON.stringify([r, db.list('audit'), gateway.models.list()]),
      /test-key|CUSTOM_AI_KEY/,
    )
    await rt.start('w', 1, 'next', 'b')
    await rt.tick()
    await rt.tick()
    await rt.control('b', 'approve', id, (await rt.review('b', id)).token)
    await rt.tick()
    assert.equal(db.get('runs', 'b').status, 'Paused')
    assert.equal(calls, 1)
  } finally {
    await gateway.close()
    sql.close()
    delete process.env.CUSTOM_AI_KEY
  }
})
test('background models reject untrusted origins, unsafe plans and invalid or partial replies', async () => {
  const sql = openDatabase(':memory:'),
    db = workspace(sql, 'me', randomBytes(32))
  process.env.TEST_PLANNER = 'demo-key-planner'
  try {
    const config = modelSpec.parse({
      id: 'a',
      name: 'Planner',
      model: 'one',
      endpoint: 'https://ai.example/v1/chat/completions',
      tokenEnv: 'TEST_PLANNER',
    })
    for (const endpoint of ['http://ai.example', 'https://a:p@provider.example', 'https://ai.example?key=1'])
      assert.throws(() => modelSpec.parse({ ...config, endpoint }))
    const node = chain('plan', 'planner').nodes[1]
    let response
    const model = new ModelGateway(db, [config], async () => response)
    const c = { ...node.config, destination: model.destination(config) }
    const invoke = () => model.invoke(node, c, 'data', 'run', AbortSignal.timeout(2000), [])
    for (const content of ['["game"]', '["external-service"]', 'demo-key-planner', '']) {
      response = Response.json({ choices: [{ message: { content } }] })
      await assert.rejects(invoke())
    }
    response = new Response('unavailable', { status: 401 })
    await assert.rejects(invoke())
    response = Response.json({ choices: [{ message: { content: '["time","file"]' } }] })
    const plan = await invoke()
    assert.ok(plan.graph.nodes.some((n) => n.type === 'file'))
    assert.equal(plan.graph.budget, 0)
    assert.deepEqual(db.list('runs'), [])
  } finally {
    sql.close()
    delete process.env.TEST_PLANNER
  }
})

test('official wallet mode binds account and ceiling, validates server receipt and never retries', async () => {
  const { send, providers, official, calls } = routes()
  official.v1 = providers[0].baseUrl
  official.accountId = 'ownerA'
  official.plans = async () => ({ flowBilling: 1, lens: [{ id: 'daily', rc: 100, name: '日常' }] })
  official.wallet = async () => ({ coins: 99 })
  const base = {
    prompt: 'test',
    provider: 'x',
    input: 'hello',
    wallet: 'daily',
    cost: 100,
    temperature: 0.4,
    maxTokens: 200,
  }
  assert.match((await send('quote', base)).reason, /不足/)
  assert.ok((await send('quote', { ...base, cost: 10 })).reason)
  assert.ok((await send('quote', { ...base, provider: 'y' })).reason)
  official.wallet = async () => ({ coins: 500 })
  const { target } = await send('quote', base)
  assert.equal(target.rate.rc, 100)
  const b = { ...base, binding: target.binding, paymentId: 'wf' + 'a'.repeat(32) }
  assert.equal((await send('generate', b)).status, 409)
  b.confirmed = true
  official.accountId = 'ownerB'
  assert.equal((await send('generate', b)).status, 409)
  official.accountId = 'ownerA'
  let count = 0,
    paid = '45'
  official.fetchTest = async (url, o) => {
    count++
    assert.equal(url, official.v1 + '/chat/completions')
    const req = JSON.parse(o.body)
    assert.deepEqual(req.warmth, {
      k: 'flow-paid',
      p: 'chat',
      pay: 'once',
      owner: 'ownerA',
      id: b.paymentId,
      len: 'daily',
      ceiling: 100,
    })
    assert.equal(req.stream, false)
    return Response.json(
      { choices: [{ message: { content: 'done' } }] },
      {
        headers: { 'x-warmth-flow': b.paymentId, 'x-warmth-rc': paid },
      },
    )
  }
  const r = await send('generate', b)
  assert.equal(r.receipt.amount, 45)
  assert.equal(r.receipt.ref, b.paymentId)
  paid = '200'
  assert.equal((await send('generate', b)).status, 502)
  assert.equal(count, 2)
  assert.equal(calls.length, 0)
})

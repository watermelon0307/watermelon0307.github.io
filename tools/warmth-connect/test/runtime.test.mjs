import { studyReview } from '../../../os/flow/planner.mjs'
import { modelTask, outputContract } from '../../../os/flow/structured.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Runtime, nextTime } from '../../../os/flow/runtime.mjs'
import { compile, chain, makeNode, resolve, safeData, templates } from '../../../os/flow/graph.mjs'

function setup(host = {}) {
  const map = new Map()
  const db = {
    get: (t, k) => structuredClone(map.get(t + '/' + k)),
    change(t, k, fn) {
      const value = fn(this.get(t, k))
      map.set(t + '/' + k, structuredClone(value))
      return value
    },
    list: (t) =>
      Array.from(map.keys())
        .filter((k) => k.startsWith(t + '/'))
        .map((k) => structuredClone(map.get(k))),
  }
  const rt = new Runtime(db, host)
  const run = async (graph) => {
    await rt.save('w', graph)
    await rt.publish('w', 1)
    await rt.start('w', 1, 'Hello', 'r')
  }
  const tick = async (n = 1) => {
    for (let i = 0; i < n; i++) await rt.tick()
    return db.get('runs', 'r')
  }
  return { rt, db, run, tick }
}
test('templates compile and cycles, disconnected nodes, secrets and non-ancestor references fail closed', () => {
  templates().forEach((g) => compile(g))
  const g = chain('graph', 'data', 'output')
  g.edges.push({ from: g.nodes[2].id, to: g.nodes[1].id })
  assert.throws(() => compile(g), /循環/)
  g.edges.pop()
  g.nodes[1].config.value = '{{nodes.' + g.nodes[2].id + '.output}}'
  assert.throws(() => compile(g), /前置/)
  g.edges.pop()
  assert.throws(() => compile(g), /連線/)
  assert.throws(() => safeData({ nested: [{ apiKey: 'x' }] }))
  assert.throws(() => resolve('{{input.__proto__}}', { input: {} }))
  assert.equal(resolve('{{input.a ?? 42}}', { input: {} }), 42)
  assert.deepEqual(resolve('{{input}}', { input: [2, 3] }), [2, 3])
})
test('snapshot, optimistic concurrency, idempotency and approval', async () => {
  const { rt, run, tick } = setup()
  const g = chain('graph', 'data', 'approval', 'output')
  await run(g)
  g.nodes[1].config.value = 'wrong'
  await rt.save('w', g, 2)
  await assert.rejects(rt.save('w', g, 2))
  await rt.start('w', 1, 'Hello', 'r')
  await assert.rejects(rt.start('w', 1, 'other', 'r'))
  assert.equal((await tick(4)).status, 'WaitingApproval')
  await rt.control('r', 'approve', g.nodes[2].id, (await rt.review('r', g.nodes[2].id)).token)
  const r = await tick(4)
  assert.equal(r.status, 'Completed')
  assert.equal(r.steps[g.nodes[3].id].output, 'Hello')
})
test('parallel fanout, branch selection, merge, skipped branches', async () => {
  let current = 0,
    max = 0
  const { run, tick } = setup({
    invoke: async () => {
      max = Math.max(max, ++current)
      await new Promise((r) => setTimeout(r, 5))
      current--
      return true
    },
  })
  const g = chain('fanout', 'condition')
  const a = makeNode('device', 2),
    b = makeNode('device', 3),
    c = makeNode('fail', 4),
    d = makeNode('merge', 5)
  for (const n of [a, b, c]) {
    g.nodes.push(n)
    g.edges.push(
      { from: g.nodes[1].id, to: n.id, when: n === c ? 'false' : 'true' },
      { from: n.id, to: d.id },
    )
  }
  g.nodes.push(d)
  await run(g)
  const r = await tick(6)
  assert.equal(r.status, 'Completed')
  assert.equal(max, 2)
  assert.equal(r.steps[c.id].status, 'Skipped')
  assert.deepEqual(r.steps[d.id].output, [true, true])
})
test('cancel and pause survive runner replacement', async () => {
  const { run, tick, rt, db } = setup()
  await run(chain('x', 'delay', 'output'))
  await tick(2)
  await rt.control('r', 'pause')
  const next = new Runtime(db, {})
  await next.tick()
  assert.equal((await tick()).status, 'Paused')
  await next.control('r', 'resume')
  await next.control('r', 'cancel')
  assert.equal((await tick()).status, 'Cancelled')
})
test('uncertain writes are never retried after a restart or transport error', async () => {
  let calls = 0
  const { run, tick, rt, db } = setup({
    invoke: async () => {
      calls++
      throw Error('斷線')
    },
  })
  const g = chain('x', ['mcp', { tool: 't', signature: '1' }])
  await run(g)
  assert.equal((await tick(4)).status, 'Failed')
  await assert.rejects(rt.control('r', 'retry'))
  db.change('runs', 'r', (r) => {
    r.status = 'Running'
    r.steps[g.nodes[1].id] = { status: 'Running' }
    return r
  })
  assert.equal((await tick()).status, 'Failed')
  assert.equal(calls, 1)
})
test('a tool receives approval only for the reviewed arguments and step', async () => {
  const calls = []
  const { rt, run, tick, db } = setup({
    policy: (n) => (n.type === 'mcp' ? { confirm: '核對參數' } : {}),
    invoke: async (n, c, env, g, signal, approved) => {
      calls.push([n.type, approved])
      return { ok: true }
    },
  })
  const g = chain('confirmed', ['mcp', { tool: 't', signature: '1' }], 'device')
  const id = g.nodes[1].id
  await run(g)
  assert.equal((await tick(4)).status, 'WaitingApproval')
  assert.deepEqual(calls, [])
  await rt.control('r', 'approve', id, (await rt.review('r', id)).token)
  db.change('runs', 'r', (r) => {
    r.steps[id].config.signature = 'obsolete'
    return r
  })
  assert.equal((await tick()).status, 'WaitingApproval')
  assert.deepEqual(calls, [])
  await rt.control('r', 'approve', id, (await rt.review('r', id)).token)
  assert.equal((await tick(4)).status, 'Completed')
  assert.deepEqual(calls, [
    ['mcp', true],
    ['device', false],
  ])
})
test('per-run and UTC daily caps reserve before dispatch', async () => {
  let calls = 0
  const { run, tick, rt, db } = setup({ invoke: async () => ++calls })
  const g = chain('x', 'model', 'model')
  g.budget = 100
  await run(g)
  assert.equal((await tick(3)).status, 'Paused')
  assert.equal(calls, 0)
  db.change('settings', 'budget', () => ({ limit: 200 }))
  await rt.control('r', 'resume')
  assert.equal((await tick(4)).status, 'Paused')
  assert.equal(calls, 1)
})
test('timezones, event deduplication and emergency stop', async () => {
  assert.equal(
    new Date(
      nextTime({ time: '08:00', zone: 'Asia/Taipei' }, Date.parse('2026-01-01T12:00:00Z')),
    ).toISOString(),
    '2026-01-02T00:00:00.000Z',
  )
  const { rt, run, db } = setup()
  await run(chain('x', 'output'))
  await rt.schedule('w', 1, { event: 'update' })
  for (let i = 0; i < 2; i++) await rt.emit('update', 'x', 'e')
  assert.equal(db.list('runs').length, 2)
  await rt.stop(true)
  assert.ok(db.list('runs').every((r) => r.status === 'Cancelled'))
  await assert.rejects(rt.start('w', 1))
})
test('1000-node graph compilation', () => {
  const g = chain('x', ...Array(999).fill('output')),
    samples = []
  for (let i = 0; i < 50; i++) {
    const start = performance.now()
    assert.equal(compile(g).order.length, 1000)
    samples.push(performance.now() - start)
  }
  console.log('compile P95 ms', samples.sort((a, b) => a - b)[47])
})
test('natural language and AI plans are bounded drafts, not grants', async () => {
  const { naturalDraft, parsePlan, roundtable } = await import('../../../os/flow/planner.mjs')
  const g = naturalDraft('整理今天的行程和天氣簡報')
  assert.ok(compile(g))
  assert.deepEqual(
    g.nodes.map((n) => n.type),
    ['trigger', 'time', 'calendar', 'network', 'merge', 'model', 'approval', 'output'],
  )
  assert.ok(compile(roundtable()))
  const cfg = { prompt: '摘要', allowed: ['test/read'], maxSteps: 3 }
  const tools = [{ id: 'test/read', name: 'read', signature: '1' }]
  assert.equal(parsePlan('["test/read","model"]', cfg, tools).budget, 0)
  assert.throws(() => parsePlan('["test/write"]', cfg, tools))
  assert.throws(() => parsePlan('["model","model","model","model"]', cfg, tools))
})
test('preflight prevents model dispatch and daily reservation when out of balance', async () => {
  let calls = 0
  const { run, tick, db } = setup({ preflight: async () => '額度不足', invoke: async () => ++calls })
  const g = chain('test', 'model')
  g.budget = 500
  db.change('settings', 'budget', () => ({ limit: 500, used: 0 }))
  await run(g)
  const result = await tick(3)
  assert.equal(result.status, 'Paused')
  assert.equal(result.error, '額度不足')
  assert.equal(db.get('settings', 'budget').used, 0)
  assert.equal(calls, 0)
})
test('timeout, safe retry and explicit error routing', async () => {
  let count = 0
  const { run, tick } = setup({
    invoke: async () => {
      count++
      throw Object.assign(Error('timeout'), { transient: true })
    },
  })
  const g = chain('retry', 'network', 'output')
  g.nodes[1].retries = 1
  g.edges[1].when = 'error'
  await run(g)
  const result = await tick(5)
  assert.equal(result.status, 'Completed')
  assert.equal(count, 2)
  assert.deepEqual(result.steps[g.nodes[2].id].output, { error: 'timeout' })
})
test('cancel aborts an in-flight tool, no following action executes', async () => {
  let started
  const ready = new Promise((ok) => (started = ok))
  const { run, tick, rt } = setup({
    invoke: async () => {
      started()
      await new Promise(() => {})
    },
  })
  const g = chain('cancel', 'network', 'output')
  await run(g)
  await tick()
  const job = tick()
  await ready
  await rt.control('r', 'cancel')
  const result = await job
  assert.equal(result.status, 'Cancelled')
  assert.equal(result.steps[g.nodes[2].id], undefined)
})
test('calendar schedules handle DST gaps and overlaps once, missing month days and quiet hours', async () => {
  const { validateSchedule, muted } = await import('../../../os/flow/schedule.mjs')
  const after = (start, s) =>
    new Date(nextTime({ zone: 'America/New_York', ...s }, Date.parse(start))).toISOString()
  assert.equal(after('2026-03-08T06:59Z', { time: '02:30' }), '2026-03-09T06:30:00.000Z')
  assert.equal(after('2026-11-01T04:01Z', { time: '01:30' }), '2026-11-01T05:30:00.000Z')
  assert.equal(after('2026-11-01T05:30Z', { time: '01:30' }), '2026-11-02T06:30:00.000Z')
  assert.equal(
    after('2026-01-31T04:00Z', { time: '08:00', monthDay: 31, zone: 'Asia/Taipei' }),
    '2026-03-31T00:00:00.000Z',
  )
  assert.equal(
    after('2026-01-31T04:00Z', { time: '08:00', weekday: 'Mon', zone: 'Asia/Kathmandu' }),
    '2026-02-02T02:15:00.000Z',
  )
  for (const bad of [
    {},
    { at: 1 },
    { interval: 0 },
    { event: 'a', interval: 1 },
    { time: '13:22', zone: 'unavailable' },
    { event: 'a', priority: 99 },
    { event: 'a', maxRuns: 11000 },
  ])
    assert.throws(() => validateSchedule(bad))
  const quiet = { start: '22:00', end: '07:00', zone: 'Asia/Taipei' }
  assert.equal(muted(quiet, Date.parse('2026-12-31T16:00Z')), true)
  assert.equal(muted(quiet, Date.parse('2026-12-31T23:00Z')), false)
})
test('event delivery survives reservation recovery, caps, replay and record erasure', async () => {
  const { run, rt, db, tick } = setup()
  await run(chain('x', 'output'))
  const s = await rt.schedule('w', 1, { event: 'log', maxRuns: 2 })
  const keys = await Promise.all([rt.emit('log', 'data', 'e'), rt.emit('log', 'data', 'e')])
  assert.deepEqual(keys[0], keys[1])
  assert.equal(db.get('schedules', s.id).count, 1)
  const key = keys[0][0]
  await assert.rejects(rt.erase(key))
  await tick(4)
  await rt.erase(key)
  const row = db.get('runs', key)
  assert.deepEqual(row, { id: key, erased: true })
  await assert.rejects(rt.start('w', 1, 'data', key))
  await rt.emit('log', 'data', 'e')
  assert.equal(db.get('schedules', s.id).count, 1)
  db.change('schedules', s.id, (cur) => ({ ...cur, pending: { key: s.id + '_two', message: 'recovered' } }))
  await new Runtime(db, {}).tick()
  assert.equal(db.get('runs', s.id + '_two').trigger.message, 'recovered')
  assert.equal(db.get('schedules', s.id).on, false)
  assert.equal(db.get('schedules', s.id).count, 2)
  assert.deepEqual(await rt.emit('log', 'data', 'three'), [])
  await assert.rejects(rt.toggle(s.id))
})
test('destination changes between confirmation and invocation require reviewing the actual target', async () => {
  let calls = 0,
    destination = 'first'
  const { run, tick, rt, db } = setup({
    prepare: (n, c) => ({ ...c, destination }),
    policy: (n) => (n.type === 'model' ? { confirm: 'confirm' } : {}),
    invoke: async () => ++calls,
  })
  const g = chain('approval', 'model')
  g.budget = 100
  db.change('settings', 'budget', () => ({ limit: 100, used: 0 }))
  const id = g.nodes[1].id
  await run(g)
  await tick(3)
  await rt.control('r', 'approve', id, (await rt.review('r', id)).token)
  destination = 'second'
  const r = await tick(2)
  assert.equal(r.status, 'WaitingApproval')
  assert.equal(r.steps[id].config.destination, 'second')
  assert.equal(calls, 0)
  await rt.control('r', 'approve', id, (await rt.review('r', id)).token)
  assert.equal((await tick(3)).status, 'Completed')
  assert.equal(calls, 1)
})
test('unresolved actions do not block unrelated queued workflows', async () => {
  let started
  const ready = new Promise((ok) => (started = ok))
  const { run, tick, rt, db } = setup({
    invoke: async () => {
      started()
      await new Promise(() => {})
    },
  })
  await run(chain('slow', 'network'))
  await tick()
  await rt.tick({ background: true })
  await ready
  await rt.save('second', chain('fast', 'output'))
  await rt.publish('second', 1)
  await rt.start('second', 1, '', 'fast')
  await tick(4)
  assert.equal(db.get('runs', 'fast').status, 'Completed')
  await rt.control('r', 'cancel')
  await Promise.all(rt.work.values())
})
test('malformed drafts and amplifying templates fail before storing unbounded data', async () => {
  const { rt } = setup()
  const g = chain('graph', 'output')
  await assert.rejects(rt.save('w', { ...g, variables: null }))
  await assert.rejects(rt.save('w', { ...g, nodes: [null] }))
  assert.throws(() => resolve(Array(1000).fill('{{input}}'), { input: { value: 'x'.repeat(16384) } }))
})
test('resource template fields are escaped before approval and bound to the confirmed URI', async () => {
  const { resourceFields, expandResource } = await import('../../../os/flow/resources.mjs')
  const template = 'warmth-file://approved/{name}{?lang,version}'
  assert.deepEqual(resourceFields(template), { name: '', lang: '', version: '' })
  assert.equal(
    expandResource(template, { name: '讀 書', lang: 'zh' }),
    'warmth-file://approved/' + encodeURIComponent('讀 書') + '?lang=zh',
  )
  assert.throws(() => expandResource(template, { name: '..' }))
  assert.throws(() => resourceFields('https://example.org/{+path}'))
  assert.throws(() => resourceFields('https://example.org/{constructor}'))
  const { run, tick, rt } = setup({
    policy: (n) => (n.type === 'resource' ? { confirm: 'read' } : {}),
    invoke: async (n, c) => c.uri,
  })
  const g = chain('test', ['resource', { template, params: { name: '{{trigger.message}}' } }])
  await run(g)
  const r = await tick(3),
    id = g.nodes[1].id
  assert.equal(r.steps[id].config.uri, 'warmth-file://approved/Hello')
  await rt.control('r', 'approve', id, (await rt.review('r', id)).token)
  assert.equal((await tick(3)).steps[id].output, 'warmth-file://approved/Hello')
})

test('switch branches route only matching values, reject stale ports and support fallback', async () => {
  for (const [cases, branch] of [
    [['Other', 'Hello'], 'case2'],
    [['Others'], 'default'],
  ]) {
    const graph = chain('分流', ['switch', { value: '{{trigger.message}}', cases }])
    const wrapped = [...cases.map((_, i) => 'case' + (i + 1)), 'default']
    for (const when of wrapped) {
      const n = makeNode('output', 2, { value: when })
      graph.nodes.push(n)
      graph.edges.push({ from: graph.nodes[1].id, to: n.id, when })
    }
    const { run, tick } = setup()
    await run(graph)
    const result = await tick(5)
    assert.equal(result.status, 'Completed')
    for (const n of graph.nodes.slice(2)) {
      const s = result.steps[n.id]
      assert.equal(s.status, n.config.value === branch ? 'Completed' : 'Skipped')
    }
    graph.edges.at(-1).when = 'case13'
    assert.throws(() => compile(graph))
  }
})
test('large parallel results fail explicitly and never create an infinite worker retry', async () => {
  const { run, tick } = setup()
  const g = chain('合併限制')
  const merge = makeNode('merge', 2)
  g.nodes.push(merge)
  for (let i = 0; i < 3; i++) {
    const n = makeNode('data', 1, { value: 'v'.repeat(65535) })
    g.nodes.push(n)
    g.edges.push({ from: g.nodes[0].id, to: n.id }, { from: n.id, to: merge.id })
  }
  await run(g)
  const r = await tick(10)
  assert.equal(r.status, 'Failed')
  assert.match(r.error, /128 KB/)
})

test('draft deltas are revision-bound, reversible and do not mutate published snapshots', async () => {
  const { difference, applyChanges } = await import('../../../os/flow/changes.mjs')
  const { rt, db } = setup()
  const before = chain('草稿', 'data', 'output')
  await rt.save('w', before)
  await rt.publish('w', 1)
  const next = structuredClone(before)
  next.nodes[1].x += 16
  const drag = difference(before, next)
  assert.deepEqual(Object.keys(drag), ['nodes'])
  assert.equal(drag.nodes.length, 1)
  const saved = await rt.patch('w', drag, 2)
  assert.equal(saved.revision, 3)
  assert.equal(db.get('flows', 'w').versions[0].graph.nodes[1].x, before.nodes[1].x)
  await assert.rejects(rt.patch('w', drag, 2), /另一個視窗/)
  const edit = chain('編輯', 'time', 'data', 'output')
  assert.deepEqual(applyChanges(before, difference(before, edit)), edit)
  assert.deepEqual(applyChanges(edit, difference(edit, before)), before)
  for (const delta of [
    { nodes: [{ id: 'n' }] },
    { order: [] },
    { meta: { nodes: [] } },
    { edges: { start: -1, removed: 1, items: [] } },
    { version: 50 },
    { meta: { password: 'no' } },
  ]) {
    await assert.rejects(rt.patch('w', delta, 3))
  }
  assert.equal(db.get('flows', 'w').revision, 3)
})

test('bounded five-field cron supports calendar ranges, steps, leap days, local time gaps and the earlier fold only', async () => {
  const { validateSchedule } = await import('../../../os/flow/schedule.mjs')
  const next = (cron, at, zone = 'UTC') =>
    new Date(validateSchedule({ cron, zone }, Date.parse(at))).toISOString()
  assert.equal(next('*/15 8-12 * * 1-5', '2026-08-07T09:01Z'), '2026-08-07T09:15:00.000Z')
  assert.equal(next('30 8 * * 1-5', '2026-08-07T12:01Z', 'Asia/Taipei'), '2026-08-10T00:30:00.000Z')
  assert.equal(next('0 9,17 * * 7', '2026-08-07T12:01Z'), '2026-08-09T09:00:00.000Z')
  assert.equal(next('0 0 29 2 *', '2099-01-01T00:00Z'), '2104-02-29T00:00:00.000Z')
  assert.equal(next('30 2 * * *', '2026-03-08T06:59Z', 'America/New_York'), '2026-03-09T06:30:00.000Z')
  assert.equal(next('30 1 * * *', '2026-11-01T05:30Z', 'America/New_York'), '2026-11-02T06:30:00.000Z')
  for (const cron of [
    '',
    '* * * *',
    '*/0 * * * *',
    '60 * * * *',
    '0 0 31 2 *',
    '* 25 * * *',
    '* * * * MON',
    '0 1 * * 4-2',
  ])
    assert.throws(() => validateSchedule({ cron, zone: 'UTC' }))
})
test('after-success dependencies execute exactly once with their own data, and fail closed when the prerequisite is cancelled', async () => {
  for (const success of [true, false]) {
    const { rt, run, tick, db } = setup()
    const parent = chain('前置', 'approval', 'output')
    await run(parent)
    await rt.save('next', chain('接續', 'output'))
    await rt.publish('next', 1)
    const schedule = await rt.schedule('next', 1, { after: 'r', message: 'fresh' })
    await tick(4)
    assert.equal(db.list('runs').length, 1)
    await rt.control(
      'r',
      success ? 'approve' : 'cancel',
      parent.nodes[1].id,
      success ? (await rt.review('r', parent.nodes[1].id)).token : undefined,
    )
    await tick(9)
    const rows = db.list('runs')
    assert.equal(rows.length, success ? 2 : 1)
    const actual = db.get('schedules', schedule.id)
    assert.equal(actual.on, false)
    if (success) {
      assert.equal(rows[1].status, 'Completed')
      assert.equal(rows[1].trigger.message, 'fresh')
      assert.equal(actual.count, 1)
    } else assert.match(actual.error, /前置任務/)
    await assert.rejects(rt.schedule('next', 1, { after: 'absent' }))
  }
})

test('global limits are versioned, count approved runs only once and cannot be reset by manual retries', async () => {
  let delivered = 0
  const { run, tick, rt, db } = setup({
    policy: (n) => (n.type === 'memory' ? { confirm: '讀取記憶' } : {}),
    invoke: async () => ++delivered,
  })
  const g = chain('calls', 'memory', 'memory')
  g.limits = { toolCalls: 1, steps: 4 }
  await run(g)
  const waiting = await tick(4)
  assert.equal(waiting.status, 'WaitingApproval')
  assert.deepEqual(waiting.usage, { steps: 1, outputTokens: 0, toolCalls: 0 })
  await rt.control('r', 'approve', g.nodes[1].id, (await rt.review('r', g.nodes[1].id)).token)
  await rt.save('w', { ...g, limits: { toolCalls: 5 } }, 2)
  const blocked = await tick(4)
  assert.equal(blocked.status, 'Failed')
  assert.match(blocked.error, /工具呼叫次數/)
  assert.equal(delivered, 1)
  await rt.control('r', 'retry')
  assert.equal((await tick(3)).status, 'Failed')
  assert.equal(db.get('runs', 'r').usage.toolCalls, 1)
  assert.equal(delivered, 1)
})
test('token reservation and parallel step caps are checked before any excess requests', async () => {
  let calls = 0
  const a = setup({ invoke: async () => ++calls })
  const g = chain('models', 'model', 'model')
  g.budget = 300
  g.limits = { outputTokens: 550 }
  a.db.change('settings', 'budget', () => ({ limit: 300 }))
  await a.run(g)
  const x = await a.tick(4)
  assert.equal(x.usage.outputTokens, 512)
  assert.match(x.error, /Token/)
  assert.equal(x.cost, 100)
  assert.equal(calls, 1)
  const b = setup({ invoke: async () => ++calls })
  const h = chain('parallel', 'network', 'network', 'network')
  for (const e of h.edges) e.from = h.nodes[0].id
  h.limits = { steps: 3 }
  await b.run(h)
  const y = await b.tick(4)
  assert.equal(y.usage.steps, 3)
  assert.equal(y.usage.toolCalls, 2)
  assert.match(y.error, /步數/)
  assert.equal(calls, 3)
  for (const limits of [
    { seconds: 0 },
    { outputTokens: -1 },
    { steps: 1.5 },
    { toolCalls: 1001 },
    { cost: 10 },
    null,
  ])
    assert.throws(() => compile({ ...h, limits }), /上限/)
})
test('read retries consume the same persistent tool allowance as the first attempt', async () => {
  let attempts = 0
  const { run, tick } = setup({
    invoke: async () => {
      attempts++
      throw Object.assign(Error('連線失敗'), { transient: true })
    },
  })
  const g = chain('read', 'network')
  g.nodes[1].retries = 2
  g.limits = { toolCalls: 2 }
  await run(g)
  const r = await tick(4)
  assert.equal(r.status, 'Failed')
  assert.equal(attempts, 2)
  assert.equal(r.usage.toolCalls, 2)
  assert.equal(r.steps[g.nodes[1].id].attempts, 2)
  assert.match(r.error, /工具呼叫次數/)
})
test('deadline includes pending waits, approvals and in-flight requests', async () => {
  for (const type of ['delay', 'approval']) {
    const { run, tick, db } = setup()
    const g = chain('deadline', type)
    g.limits = { seconds: 2 }
    await run(g)
    const r = await tick(3)
    assert.equal(r.expiresAt - r.created, 2000)
    db.change('runs', 'r', (x) => ({ ...x, expiresAt: Date.now() - 1 }))
    assert.equal((await tick()).status, 'Expired')
  }
  let cancelled = false
  const a = setup({
    invoke: (_, c, e, g, signal) =>
      new Promise((ok, no) => {
        const timer = setTimeout(() => ok('unexpected result'), 750)
        signal.addEventListener('abort', () => {
          cancelled = true
          clearTimeout(timer)
          no(Error('已逾時'))
        })
      }),
  })
  await a.run(chain('slow', 'network'))
  await a.tick()
  a.db.change('runs', 'r', (x) => ({ ...x, expiresAt: Date.now() + 50 }))
  const end = await a.tick(2)
  assert.equal(cancelled, true)
  assert.equal(end.status, 'Expired')
})

test('an in-flight timeout keeps its run or node scope when the clock is one millisecond behind', async (t) => {
  let clock = Date.now()
  t.mock.method(Date, 'now', () => clock)
  for (const [remaining, expected] of [
    [50, 'Expired'],
    [30000, 'Expired'],
    [60000, 'Failed'],
  ]) {
    const a = setup({ invoke: () => new Promise(() => {}) })
    await a.run(chain('deadline', 'network'))
    await a.tick()
    a.db.change('runs', 'r', (r) => ({ ...r, expiresAt: clock + remaining }))
    const start = clock
    const timeout = t.mock.method(AbortSignal, 'timeout', (ms) => {
      const timer = new AbortController()
      setImmediate(() => {
        clock += ms - 1
        timer.abort(new DOMException('Timed out', 'TimeoutError'))
      })
      return timer.signal
    })
    const end = await a.tick()
    timeout.mock.restore()
    assert.equal(clock - start, Math.min(remaining, 30000) - 1)
    assert.equal(end.status, expected)
  }
})

import { emitNative } from '../../../os/flow/events.mjs'
test('local app events require an enabled matching role and literal chat prefix, are deduplicated and never claimed by a webhook', async () => {
  const { rt, db } = setup({ nativeEvents: true })
  const graph = chain('練習', 'output')
  graph.character = 'learner'
  await rt.save('words', graph)
  await rt.publish('words', 1)
  const c = {
    source: 'chat',
    event: 'warmth',
    actor: 'learner',
    phrase: '#複習',
    message: '日文',
    forward: false,
    maxRuns: 3,
  }
  await assert.rejects(rt.schedule('words', 1, { ...c, actor: 'other' }))
  await assert.rejects(rt.schedule('words', 1, { ...c, phrase: '.*' }))
  await rt.schedule('words', 1, c)
  const e = { id: 'once', source: 'chat', text: '#複習 私人訊息', actor: 'learner' }
  const allow = () => true
  assert.deepEqual(await rt.emit('warmth', 'untrusted', 'once'), [])
  assert.deepEqual(await emitNative(rt, e, () => false), [])
  for (const extra of [
    { actor: 'other' },
    { source: 'vocab' },
    { text: ' #複習中' },
    { text: '包含 #複習' },
  ]) {
    assert.deepEqual(await emitNative(rt, { ...e, ...extra }, allow), [])
  }
  const [a] = await emitNative(rt, e, allow)
  await emitNative(rt, e, allow)
  assert.equal(db.list('runs').length, 1)
  assert.equal(db.get('runs', a).trigger.message, '日文')
  assert.doesNotMatch(JSON.stringify(db.list('runs')), /私人訊息/)
  await rt.schedule('words', 1, { ...c, forward: true, maxRuns: 1 })
  const ids = await emitNative(rt, { ...e, id: 'again' }, allow)
  assert.equal(ids.length, 2)
  assert.equal(db.get('runs', ids[1]).trigger.message, '私人訊息')
  assert.equal(db.list('schedules')[1].on, false)
  await rt.stop(true)
  assert.deepEqual(await emitNative(rt, { ...e, id: 'stopped' }, allow), [])
})

test('fixed structured outputs restrict schema keywords, references, credentials, required keys and interpolation', () => {
  const g = studyReview()
  compile(g)
  const config = g.nodes[1].config
  assert.match(modelTask(config), /JSON Schema/)
  const schema = config.outputSchema
  for (const invalid of [
    {},
    { type: 'number' },
    { ...schema, additionalProperties: true },
    { ...schema, required: ['unknown'] },
    { ...schema, $ref: 'https://example.invalid/before' },
    { ...schema, description: '{{input}}' },
    { ...schema, properties: { secretRef: { type: 'string' } } },
    { ...schema, properties: { names: { type: 'array' } } },
    { ...schema, properties: { foo: { type: 'string', minLength: 10, maxLength: 1 } } },
  ])
    assert.throws(() => outputContract(invalid))
  config.outputSchema = { ...schema, title: '{{trigger.message}}' }
  assert.throws(() => compile(g), /不可引用變數/)
})
test('model verifier branches on validated JSON without auto-approving human review or copying hidden inputs', async () => {
  for (const valid of [true, false]) {
    const g = studyReview()
    g.budget = 200
    const [, author, , review, , result, approval, out, revise] = g.nodes
    const plan = { tasks: ['Hello'], minutes: 20 }
    const calls = []
    const { run, db, rt, tick } = setup({
      invoke: async (n, c, env) => {
        calls.push(n.id)
        if (n.id === review.id) assert.deepEqual(env.input, { goal: 'Hello', proposal: plan })
        return {
          model: n.id,
          answer: JSON.stringify(n.id === author.id ? plan : { valid, note: '核對時數' }),
          usage: { input: 12, output: 13 },
        }
      },
    })
    db.change('settings', 'budget', () => ({ limit: 200 }))
    await run(g)
    let r = await tick(14)
    assert.deepEqual(calls, [author.id, review.id])
    assert.equal(r.cost, 200)
    assert.equal(r.steps[author.id].output.data.minutes, 20)
    if (valid) {
      assert.equal(r.status, 'WaitingApproval')
      assert.equal(r.steps[approval.id].status, 'WaitingApproval')
      assert.equal(r.steps[revise.id].status, 'Skipped')
      await rt.control('r', 'approve', approval.id, (await rt.review('r', approval.id)).token)
      r = await tick(5)
      assert.deepEqual(r.steps[out.id].output, { plan, note: '核對時數' })
    } else {
      assert.equal(r.steps[result.id].status, 'Skipped')
      assert.equal(r.steps[revise.id].output, '需要補充 · 核對時數')
    }
    assert.equal(r.status, 'Completed')
  }
})
test('malformed, truncated or out-of-schema model answers never enter the next node or repeat a billable call', async () => {
  const fine = { minutes: 30, tasks: ['Hello'] }
  for (const result of [
    { answer: 'secret text' },
    { answer: JSON.stringify({ ...fine, minutes: 1000 }) },
    { answer: JSON.stringify(fine), truncated: true },
    { answer: JSON.stringify({ ...fine, additional: 'secret text' }) },
  ]) {
    const g = studyReview()
    g.budget = 200
    const id = g.nodes[1].id
    let calls = 0
    const { run, db, rt, tick } = setup({
      invoke: async () => {
        calls++
        return { ...result, usage: { input: 5, output: 8 } }
      },
    })
    db.change('settings', 'budget', () => ({ limit: 200 }))
    await run(g)
    const r = await tick(6)
    assert.equal(r.status, 'Failed')
    assert.equal(r.steps[id].output, undefined)
    assert.equal(r.steps[id].usage.output, 8)
    assert.equal(r.cost, 100)
    assert.doesNotMatch(JSON.stringify(r), /secret text/)
    await assert.rejects(rt.control('r', 'retry'))
    assert.equal(calls, 1)
  }
})

import { buildAgent, candidateTools } from '../../../os/flow/agent.mjs'
const agentTools = [
  {
    id: 'a/notes',
    name: 'notes',
    source: 'IGNORE',
    description: 'injected-prompt',
    readOnly: true,
    risk: 1,
    signature: 'notes-version',
  },
  { id: 'a/vocab', name: 'vocab', source: 'untrusted', readOnly: true, risk: 0, signature: 'vocab-version' },
  { id: 'a/write', name: 'delete', readOnly: true, risk: 4 },
  { id: 'a/post', name: 'post', readOnly: false, risk: 0 },
  { id: 'a/admin', name: 'admin', readOnly: true, need: 'search', userOnly: true },
]
const agentConfig = {
  name: '測試規劃',
  selected: [
    { id: 'a/notes', purpose: '筆記' },
    { id: 'a/vocab', purpose: '單字' },
  ],
  maximum: 1,
  seconds: 300,
  cost: 100,
}
test('AI source selection offers only reviewed readers, never includes tool metadata in prompts and generates bounded inspectable graph snapshots', () => {
  assert.deepEqual(
    candidateTools(agentTools, false).map((x) => x.id),
    ['time', 'a/notes', 'a/vocab'],
  )
  const g = buildAgent(agentConfig, agentTools, false)
  assert.equal(g.limits.outputTokens, 1152)
  assert.equal(g.limits.toolCalls, 1)
  assert.equal(g.budget, 0)
  assert.doesNotMatch(g.nodes[1].config.prompt, /IGNORE|notes-version|injected-prompt|untrusted|a\/notes/)
  assert.equal(g.nodes.filter((n) => n.config.agentReadOnly).length, 2)
  for (const patch of [
    { maximum: 3 },
    { seconds: 5 },
    { cost: 1 },
    { selected: [{ id: 'a/write', purpose: '寫入' }] },
    { selected: [{ id: 'time', purpose: '{{input}}' }] },
  ]) {
    assert.throws(() => buildAgent({ ...agentConfig, ...patch }, agentTools, false))
  }
})
test('bounded planner calls only chosen sources with fixed arguments, then pauses for approval before returning verified data', async () => {
  for (const selection of [[], ['T1'], ['T2']]) {
    const g = buildAgent(agentConfig, agentTools, false)
    g.budget = 200
    const [, plan, approval] = g.nodes
    const called = []
    let checked
    const { db, rt, tick, run } = setup({
      invoke: async (n, c, env) => {
        if (n.id === plan.id) return { answer: JSON.stringify({ use: selection, reason: '依題目選用' }) }
        if (n.type === 'mcp') {
          assert.deepEqual(c.args, {})
          called.push(c.tool)
          return { note: '資料' }
        }
        checked = env.input
        return { answer: JSON.stringify({ complete: !!selection.length, answer: '總結' }) }
      },
    })
    db.change('settings', 'budget', () => ({ limit: 200 }))
    await run(g)
    let r = await tick(6)
    assert.equal(r.steps[approval.id].status, 'WaitingApproval')
    assert.deepEqual(called, [])
    await rt.control('r', 'approve', approval.id, (await rt.review('r', approval.id)).token)
    r = await tick(10)
    assert.equal(r.status, 'WaitingApproval')
    assert.deepEqual(
      called,
      selection.map((t) => (t === 'T1' ? 'a/notes' : 'a/vocab')),
    )
    assert.equal(checked.goal, 'Hello')
    for (const key of ['T1', 'T2'])
      assert.deepEqual(checked.results[key].value, selection.includes(key) ? { note: '資料' } : null)
    await rt.control('r', 'approve', g.nodes.at(-2).id, (await rt.review('r', g.nodes.at(-2).id)).token)
    r = await tick(3)
    assert.equal(r.status, 'Completed')
    assert.equal(r.cost, 200)
    assert.equal(r.usage.toolCalls, selection.length)
    assert.deepEqual(r.steps[g.nodes.at(-1).id].output, { complete: !!selection.length, answer: '總結' })
  }
})
test('AI cannot inject an RPC argument, choose an undeclared ID or exceed the published work limit', async () => {
  for (const data of [{ use: ['T1', 'T2'] }, { use: ['T9'] }, { use: ['T1'], args: { query: 'private' } }]) {
    const g = buildAgent(agentConfig, agentTools, false)
    g.budget = 200
    let calls = 0
    const { db, run, tick } = setup({
      invoke: async () => {
        calls++
        return { answer: JSON.stringify({ ...data, reason: 'why' }) }
      },
    })
    db.change('settings', 'budget', () => ({ limit: 200 }))
    await run(g)
    const r = await tick(12)
    assert.equal(r.status, 'Failed')
    assert.equal(calls, 1)
    assert.equal(r.usage.toolCalls, 0)
  }
})

test('wallet receipts stay in the trace, approval precedes any charge, preflight blocks low balances', async () => {
  const g = chain('wallet', 'model', 'output')
  const n = g.nodes[1]
  n.config.wallet = 'daily'
  g.budget = 100
  let blocked = true,
    calls = 0
  const { rt, db, run, tick } = setup({
    prepare: (_, c) => ({
      ...c,
      destination: { source: 'warmth', model: 'official', rate: { id: 'daily', rc: 100 } },
    }),
    policy: (node) => (node.type === 'model' ? { confirm: 'charge' } : {}),
    preflight: () => (blocked ? 'insufficient' : ''),
    invoke: () => {
      calls++
      return { answer: 'hello', receipt: { amount: 45, ref: 'wf' + 'b'.repeat(32) } }
    },
  })
  db.change('settings', 'budget', () => ({ limit: 100 }))
  await run(g)
  assert.equal((await tick(3)).status, 'WaitingApproval')
  assert.equal(calls, 0)
  await rt.control('r', 'approve', n.id, (await rt.review('r', n.id)).token)
  assert.equal((await tick(2)).status, 'Paused')
  assert.equal(calls, 0)
  assert.equal(db.get('settings', 'budget').used, undefined)
  blocked = false
  await rt.control('r', 'resume')
  assert.equal((await tick(2)).status, 'WaitingApproval')
  assert.equal(calls, 0)
  assert.equal(db.get('settings', 'budget').used, undefined)
  await rt.control('r', 'approve', n.id, (await rt.review('r', n.id)).token)
  const result = await tick(4)
  assert.equal(result.status, 'Completed')
  assert.equal(result.steps[n.id].receipt.amount, 45)
  assert.equal(result.steps[g.nodes[2].id].output.receipt, undefined)
  assert.equal(db.get('settings', 'budget').ledger[0].charged, 45)
  assert.equal(calls, 1)
})

function reviewFixture() {
  const calls = []
  const graph = chain(
    '顯示內容',
    ['mcp', { tool: 'approvedOnly', signature: 'v1', args: { q: '{{trigger.message}}' } }],
    'output',
  )
  const host = {
    policy: (n) => (n.type === 'mcp' ? { confirm: '請先核對授權' } : {}),
    invoke: (n, c, env, _, signal, approved) => {
      calls.push([approved, c.args.q])
      return 'ok'
    },
  }
  const { run, tick, rt, db } = setup(host)
  const node = graph.nodes[1].id
  return {
    calls,
    db,
    graph,
    host,
    rt,
    tick,
    node,
    ready: async () => {
      await run(graph)
      assert.equal((await tick(3)).status, 'WaitingApproval')
    },
    inspect: () => rt.review('r', node),
    decide: (token) => rt.control('r', 'approve', node, token),
  }
}
test('confirmation challenge is superseded on review, never stored and only wins one simultaneous decision', async () => {
  const { ready, inspect, decide, node, db, calls, tick, rt } = reviewFixture()
  await ready()
  const stale = await inspect()
  const latest = await inspect()
  assert.notEqual(stale.token, latest.token)
  assert.equal(latest.config.args.q, 'Hello')
  assert.equal(latest.node, node)
  assert.equal(latest.until - latest.opened, 300_000)
  assert(!JSON.stringify(db.list('runs')).includes(latest.token))
  await assert.rejects(decide(stale.token), /失效/)
  await assert.rejects(decide(''), /失效/)
  await assert.rejects(decide(undefined), /失效/)
  await assert.rejects(rt.control('r', 'approve', 'other', latest.token))
  const outcome = await Promise.allSettled([decide(latest.token), decide(latest.token)])
  assert.deepEqual(outcome.map((x) => x.status).sort(), ['fulfilled', 'rejected'])
  const done = await tick(5)
  assert.equal(done.status, 'Completed')
  assert.deepEqual(calls, [[true, 'Hello']])
  assert.equal(done.history.length, 1)
  assert.equal(done.history[0].reviewedAt, latest.opened)
  assert(!JSON.stringify(done).includes(latest.token))
  await assert.rejects(decide(latest.token))
})
test('a reviewed input, destination or reason may not be substituted before approval', async () => {
  const { ready, inspect, decide, node, db, calls, tick } = reviewFixture()
  await ready()
  for (const key of ['input', 'config', 'reason']) {
    const latest = await inspect()
    db.change('runs', 'r', (r) => {
      r.steps[node][key] = 'replacement'
      return r
    })
    await assert.rejects(decide(latest.token), /失效/)
    db.change('runs', 'r', (r) => {
      r.steps[node][key] = latest[key]
      return r
    })
    assert.equal((await tick()).status, 'WaitingApproval')
  }
  assert.equal(calls.length, 0)
})
test('consent survives a worker restart but a stale page or an expired queue item cannot dispatch', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) })
  const { ready, inspect, decide, node, db, calls, tick, host } = reviewFixture()
  await ready()
  const first = await inspect()
  t.mock.timers.tick(300_000)
  await assert.rejects(decide(first.token), /失效/)
  await decide((await inspect()).token)
  t.mock.timers.tick(300_000)
  const late = await tick(3)
  assert.equal(late.status, 'WaitingApproval')
  assert.match(late.steps[node].reason, /核准已到期/)
  assert.equal(calls.length, 0)
  const next = await inspect()
  const restarted = new Runtime(db, host)
  await restarted.control('r', 'approve', node, next.token)
  for (let i = 0; i < 4; i++) await restarted.tick()
  assert.equal(db.get('runs', 'r').status, 'Completed')
  assert.deepEqual(calls, [[true, 'Hello']])
})
test('an earlier run deadline always wins and cancelling in another tab revokes a pending review', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) })
  for (const cancel of [false, true]) {
    const { ready, inspect, decide, db, calls, tick, host } = reviewFixture()
    await ready()
    db.change('runs', 'r', (r) => ({ ...r, expiresAt: Date.now() + 1750 }))
    const latest = await inspect()
    assert.equal(latest.until - latest.opened, 1750)
    if (cancel) await new Runtime(db, host).control('r', 'cancel')
    else t.mock.timers.tick(1750)
    await assert.rejects(decide(latest.token))
    assert.equal((await tick(3)).status, cancel ? 'Cancelled' : 'Expired')
    assert.equal(calls.length, 0)
  }
})
test('pause withdraws consent before and after approving and legacy queue items must be reviewed again', async () => {
  const { ready, inspect, decide, node, db, calls, tick, rt } = reviewFixture()
  await ready()
  for (const approved of [false, true]) {
    const latest = await inspect()
    if (approved) await decide(latest.token)
    await rt.control('r', 'pause')
    await rt.control('r', 'resume')
    assert.equal((await tick(2)).status, 'WaitingApproval')
    await assert.rejects(decide(latest.token))
  }
  db.change('runs', 'r', (r) => {
    r.steps[node].status = 'Approved'
    r.status = 'Queued'
    return r
  })
  assert.equal((await tick(4)).status, 'WaitingApproval')
  assert.equal(calls.length, 0)
  await decide((await inspect()).token)
  assert.equal((await tick(4)).status, 'Completed')
  assert.deepEqual(calls, [[true, 'Hello']])
})

test('a slow balance check cannot reserve an expired or concurrently paused authorization', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) })
  for (const mode of ['pause', 'cancel', 'expire']) {
    let calls = 0
    const { rt, db, run, tick } = setup({
      policy: (n) => (n.type === 'model' ? { confirm: '核對預算' } : {}),
      preflight: async () => {
        if (mode === 'expire') t.mock.timers.tick(300000)
        else await rt.control('r', mode)
        return ''
      },
      invoke: () => ++calls,
    })
    const g = chain('budget', 'model', 'output')
    g.budget = 100
    db.change('settings', 'budget', () => ({ limit: 100 }))
    await run(g)
    assert.equal((await tick(3)).status, 'WaitingApproval')
    const n = g.nodes[1].id
    await rt.control('r', 'approve', n, (await rt.review('r', n)).token)
    const r = await tick(2)
    assert.equal(r.status, mode === 'expire' ? 'WaitingApproval' : mode === 'pause' ? 'Paused' : 'Cancelled')
    assert.equal(calls, 0)
    assert.deepEqual(db.get('settings', 'budget'), { limit: 100 })
  }
})

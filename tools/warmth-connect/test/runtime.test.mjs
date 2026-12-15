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
  await rt.control('r', 'approve', g.nodes[2].id)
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
  await rt.control('r', 'approve', id)
  destination = 'second'
  const r = await tick(2)
  assert.equal(r.status, 'WaitingApproval')
  assert.equal(r.steps[id].config.destination, 'second')
  assert.equal(calls, 0)
  await rt.control('r', 'approve', id)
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
  await rt.control('r', 'approve', id)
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
    await rt.control('r', success ? 'approve' : 'cancel', parent.nodes[1].id)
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

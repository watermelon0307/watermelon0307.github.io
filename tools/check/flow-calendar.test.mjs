import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { calendarExport } from '../../os/agenda-export.mjs'
import { calendarRange, calendarAccess, calendarDocument } from '../../os/flow/calendar-access.mjs'
import { calendarFiles, downloadCalendar } from '../../os/flow/calendar-panel.mjs'
import { scopePolicy } from '../../os/flow/personal.mjs'
import { Runtime } from '../../os/flow/runtime.mjs'
import { auditReport } from '../../os/flow/tasks.mjs'
import { chain } from '../../os/flow/graph.mjs'

const hash = (text) => createHash('sha256').update(text).digest('hex')
const ymd = (d) => calendarRange({ days: 1 }, d).from
const day = (s) => new Date(s + 'T00:00:00')
const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
function setup(count = 2) {
  const today = new Date()
  const state = { allow: true, route: 1, stamp: Date.now(), packets: [], items: [] }
  for (let n = 0; n < count; n++) {
    state.items.push({
      id: 'todo:secret-' + n,
      src: n === 1 ? 'anniversary' : 'todo',
      title: '第' + n + '件。' + (n === 0 ? '藍'.repeat(82) : '彩'),
      note: '私人備註',
      allDay: n === 1,
      at: plus(today, n === 1 ? 1 : 0).getTime(),
      end: plus(today, n === 1 ? 2 : 1).getTime(),
    })
  }
  const env = {
    owner: 'accountPrivate',
    epoch: [1],
    hash,
    ymd,
    date: day,
    now: () => new Date(state.stamp),
    calendar: () => ({ items: state.items, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }),
  }
  const access = calendarAccess({
    allowed: () => state.allow,
    now: () => state.stamp,
    route: () => [state.route, 'privateSetting'],
    api: async (path, signal, body) => {
      assert.equal(path, 'life/calendar/export')
      signal.throwIfAborted()
      state.packets.push(structuredClone(body))
      const answer = calendarExport(env, body)
      await state.after?.(answer)
      return answer
    },
  })
  const records = new Map()
  const db = {
    get: (t, k) => structuredClone(records.get(t + '/' + k)),
    list: (t) => [...records].filter(([k]) => k.startsWith(t + '/')).map(([, v]) => structuredClone(v)),
    change(t, k, fn) {
      const v = fn(this.get(t, k))
      records.set(t + '/' + k, structuredClone(v))
      return v
    },
  }
  const g = chain('行程備份', 'calendar', ['file', { name: 'warmth.ics' }], 'output')
  const node = g.nodes.find((n) => n.type === 'calendar').id
  const host = {
    policy(n, g, c) {
      if (n.type === 'calendar') {
        if (!state.allow) throw Error('讀取已關閉')
        return { confirm: scopePolicy('calendar', c || n.config, g), selection: 'calendar' }
      }
    },
    bindSelection: access.bind,
    invoke: async (n, c, env, g, signal, approved, grant) => {
      assert.equal(n.type, 'calendar')
      return access.read(c, signal, approved, grant)
    },
  }
  const rt = new Runtime(db, host)
  const tick = async (runner = rt) => {
    for (let i = 0; i < 6; i++) await runner.tick()
    return db.get('runs', 'r')
  }
  async function start() {
    await rt.save('f', g)
    await rt.publish('f', 1)
    await rt.start('f', 1, '', 'r')
    assert.equal((await tick()).status, 'WaitingApproval')
    assert.deepEqual(state.packets, [])
  }
  async function choose(pick = [0]) {
    const view = await rt.review('r', node)
    state.stamp = view.opened
    const controller = new AbortController()
    const offer = await access.preview(view, controller.signal)
    return {
      view,
      controller,
      offer,
      decide: (handle = offer.choose(pick.map((i) => offer.items[i].key))) =>
        rt.control('r', 'approve', node, view.token, handle),
    }
  }
  return { state, env, access, db, g, node, rt, host, tick, start, choose }
}

test('local day arithmetic covers DST changes, leap days and year boundaries. Only the person can read.', () => {
  for (const [a, b] of [
    ['2027-03-12', '2027-03-18'],
    ['2027-11-05', '2027-11-11'],
    ['2028-02-27', '2028-03-04'],
    ['2026-12-31', '2027-01-06'],
  ]) {
    const d = day(a)
    d.setHours(23, 50, 0, 0)
    assert.deepEqual(calendarRange({}, d), { from: a, to: b })
    assert.deepEqual(calendarRange({ days: 1 }, d), { from: a, to: a })
  }
  assert.throws(() => scopePolicy('calendar', {}, { character: 'peer' }), /本人/)
  for (const bad of [
    [],
    null,
    { days: 0 },
    { days: 8 },
    { days: 1.1 },
    { days: '2' },
    { days: '{{trigger}}' },
    { keys: ['known'] },
    { note: true },
    { alarm: true },
  ])
    assert.throws(() => scopePolicy('calendar', bad, {}))
})

test('a real local review is one-use, has no bearer keys in the trace and never selects by default', async () => {
  const { state, rt, db, host, tick, g, start, choose, node } = setup(51)
  await start()
  const first = await choose()
  const { view, offer, decide } = await choose()
  await assert.rejects(first.decide(), /失效/)
  const keys = offer.items.map((i) => i.key)
  for (const pick of [[], [keys[0], keys[0]], keys, ['a'.repeat(64)], ['secret']])
    assert.throws(() => offer.choose(pick))
  assert(offer.choose(keys.slice(0, 50)))
  for (const input of [{ keys: [keys[1]] }, structuredClone(offer.choose([keys[1]]))])
    await assert.rejects(decide(input))
  await assert.rejects(rt.control('r', 'approve', node, view.token))
  const picked = offer.choose([keys[1], keys[0]])
  const outcomes = await Promise.allSettled([decide(picked), decide(picked)])
  assert.deepEqual(outcomes.map((r) => r.status).sort(), ['fulfilled', 'rejected'])
  assert.doesNotMatch(JSON.stringify(db.list('runs')), /第0件|secret-0|私人備註|privateSetting/)
  assert.equal(db.get('runs', 'r').history[0].selectedEvents, 2)
  const done = await tick(new Runtime(db, host))
  assert.equal(done.status, 'Completed', done.error)
  assert.equal(done.usage.toolCalls, 1)
  assert.equal(done.cost, 0)
  assert.deepEqual(
    state.packets.map((p) => p.action),
    ['preview', 'preview', 'file'],
  )
  assert.deepEqual(Object.keys(state.packets[2]).sort(), ['action', 'from', 'keys', 'to'])
  const doc = JSON.stringify(done)
  assert.doesNotMatch(doc, /第2件|accountPrivate|privateSetting|私人備註|secret-|VALARM|DESCRIPTION/)
  for (const key of [...keys, first.view.token, view.token]) assert(!doc.includes(key))
  assert(!done.steps[node].grant)
  const [file] = calendarFiles(done, g)
  assert.equal(file.name, 'warmth.ics')
  assert.match(file.text, /SUMMARY:第0件/)
  assert.match(file.text, /DTSTART;VALUE=DATE:/)
  assert(calendarDocument(file.text, 2))
  const report = auditReport(done, g)
  assert.equal(report.history[0].selectedEvents, 2)
  assert.doesNotMatch(JSON.stringify(report), /warmth.ics|第0件|第1件|UID|SUMMARY|accountPrivate/)
  const modified = structuredClone(done)
  modified.history[0].selectedEvents = 1
  assert.deepEqual(calendarFiles(modified, g), [])
  modified.history = undefined
  assert.deepEqual(calendarFiles(modified, g), [])
  await rt.erase('r')
  await assert.rejects(
    downloadCalendar(db, 'r', file.id, () => true),
    /找不到/,
  )
  await assert.rejects(rt.start('f', 1, '', 'r'), /清除/)
})

test('an old approval without a selection, pause or cancellation cannot dispatch a calendar request', async () => {
  for (const action of ['legacy', 'cancel', 'pause']) {
    const { state, db, node, rt, tick, start, choose } = setup()
    await start()
    await (await choose()).decide()
    if (action === 'legacy')
      db.change('runs', 'r', (r) => {
        delete r.steps[node].grant.selection
        return r
      })
    else await rt.control('r', action)
    if (action === 'pause') await rt.control('r', 'resume')
    const r = await tick()
    assert.equal(r.status, action === 'cancel' ? 'Cancelled' : 'WaitingApproval')
    assert(!r.steps[node].grant)
    assert.deepEqual(
      state.packets.map((p) => p.action),
      ['preview'],
    )
  }
})

test('close, superseding permission, expiry, and day changes invalidate uncommitted choices', async () => {
  for (const reason of ['abort', 'permission', 'window', 'day', 'clock']) {
    const { state, start, choose } = setup()
    await start()
    const { view, offer, controller, decide } = await choose()
    const handle = offer.choose([offer.items[0].key])
    if (reason === 'abort') controller.abort()
    if (reason === 'permission') state.route++
    if (reason === 'window') state.stamp = view.until
    if (reason === 'day') state.stamp += 86400000
    if (reason === 'clock') state.stamp = view.opened - 1
    assert(!offer.active())
    assert.throws(() => offer.choose([offer.items[0].key]))
    await assert.rejects(decide(handle))
    assert.equal(state.packets.length, 1)
  }
})

test('stale event, session, revocation and edited responses fail closed. Manual retry needs fresh consent.', async () => {
  for (const reason of [
    'event',
    'owner',
    'permission',
    'delay',
    'alarm',
    'location',
    'attendee',
    'extra',
    'newline',
  ]) {
    const { state, env, start, choose, rt, tick, g } = setup()
    await start()
    const { view, decide } = await choose()
    await decide()
    if (reason === 'event') state.items[0].title = '新的標題'
    if (reason === 'owner') env.epoch = [2]
    if (reason === 'permission') state.allow = false
    state.after = (answer) => {
      if (reason === 'delay') state.stamp = view.until
      const add = {
        alarm: 'BEGIN:VALARM',
        location: 'LOCATION:備註',
        attendee: 'attendee:連絡人',
        extra: 'ATTACH:file',
        newline: '\nURL:x',
      }
      if (add[reason]) answer.text = answer.text.replace('END:VEVENT', add[reason] + '\r\nEND:VEVENT')
    }
    const denied = await tick()
    assert.equal(denied.status, 'Failed', reason)
    assert.deepEqual(calendarFiles(denied, g), [])
    assert.doesNotMatch(JSON.stringify(denied), /備註的內容|新的標題|第0件|BEGIN:VCALENDAR|私人備註|連絡人/)
    assert.equal(state.packets.length, reason === 'permission' ? 1 : 2)
    state.allow = true
    state.after = null
    await rt.control('r', 'retry')
    assert.equal((await tick()).status, 'WaitingApproval')
    await (await choose()).decide()
    assert.equal((await tick()).status, 'Completed')
  }
})

test('the calling identity is rechecked after the async preview and after export', async () => {
  for (const whilePreview of [true, false]) {
    const { state, start, choose, tick } = setup()
    await start()
    const revoke = () => {
      state.allow = false
    }
    if (whilePreview) {
      state.after = revoke
      await assert.rejects(choose(), /允許/)
    } else {
      await (await choose()).decide()
      state.after = revoke
      const run = await tick()
      assert.equal(run.status, 'Failed')
      assert.doesNotMatch(JSON.stringify(run), /第0件|VCALENDAR/)
    }
  }
})

test('a late response can never repopulate the local trace after a pause or cancellation in another window', async () => {
  for (const action of ['pause', 'resume', 'cancel']) {
    const { state, host, rt, node, db, start, choose, tick } = setup()
    const other = new Runtime(db, host)
    await start()
    await (await choose()).decide()
    state.after = async () => {
      await other.control('r', action === 'cancel' ? 'cancel' : 'pause')
      if (action === 'resume') await other.control('r', 'resume')
    }
    const run = await tick()
    assert.equal(
      run.status,
      action === 'cancel' ? 'Cancelled' : action === 'resume' ? 'WaitingApproval' : 'Paused',
    )
    assert(!run.steps[node].output, 'late calendar output saved to ' + run.status)
    assert.doesNotMatch(JSON.stringify(run), /第0件|VCALENDAR/)
    if (action === 'pause') {
      await rt.control('r', 'resume')
      assert.equal((await tick()).status, 'WaitingApproval')
    }
    assert.equal(state.packets.length, 2)
  }
})

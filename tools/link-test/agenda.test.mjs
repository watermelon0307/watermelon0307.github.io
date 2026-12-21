import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { fixture, day } from '../check/todo-fixture.mjs'
import { open, conflicts } from '../../os/link-agenda.mjs'
import TaskList from '../../yw-todo.js'

function isolated(t) {
  const { data, list, raw, service } = fixture(t)
  const room = randomUUID(),
    id = randomUUID()
  const starts = [data.now + day, data.now + 2 * day]
  const p = {
    id,
    title: '社團整理相簿',
    organizer: '遠星',
    mine: true,
    canCancel: true,
    starts,
    minutes: 90,
    counts: [1, 2],
    audience: 2,
    responses: 2,
    vote: 1,
    choices: [2],
    chosen: 2,
    ends: starts[1] + 90 * 60000,
    version: 'a'.repeat(32),
  }
  const value = {
    room,
    now: data.now,
    changed: false,
    audienceVersion: 'b'.repeat(32),
    audience: 2,
    items: [p],
  }
  const env = {
    current: () => data.ok,
    writable: () => true,
    clock: () => data.now,
    uuid: randomUUID,
    hash: (s) => createHash('sha256').update(s).digest('hex'),
    tasks: list,
    calendar: () => ({ items: [], total: 0 }),
    async read(key) {
      assert.equal(key, room)
      return value
    },
  }
  const { request } = open(env)
  const check = () => request({ action: 'check', room, id })
  const review = () => request({ action: 'review', room, id })
  const save = (a, signal) => request({ action: 'add', ticket: a.ticket, confirm: true }, signal)
  return { data, list, raw, room, p, value, env, check, review, save, request, service }
}
test('overlaps, midnight and point deadlines use a half-open interval, not a fixed half-hour', () => {
  const a = Date.UTC(2026, 11, 21, 0),
    b = a + 5400000
  const rows = [
    'todo',
    'todo',
    'plan',
    'reminder',
    'date',
    'event',
    'event',
    'event',
    'event',
    'event',
    'event',
    'todo',
    'schedule',
    'reminder',
    'todo',
  ].map((src, i) => ({ id: 'i' + i, src, at: a }))
  Object.assign(rows[0], { at: a - 1 })
  Object.assign(rows[1], { at: b })
  Object.assign(rows[2], { allDay: true, end: a + day })
  Object.assign(rows[3], { at: b - 1 })
  Object.assign(rows[5], { at: a - 3600000, end: a, event: { origin: 'club', answer: 'yes' } })
  Object.assign(rows[6], { at: a - 3600000, end: a + 1, event: { origin: 'club', answer: 'yes' } })
  Object.assign(rows[7], { event: { origin: 'club', answer: 'maybe' } })
  Object.assign(rows[8], { event: { origin: 'club', answer: 'no' } })
  Object.assign(rows[9], { event: { origin: 'book' } })
  Object.assign(rows[10], { event: { origin: 'angel', checkedIn: true } })
  Object.assign(rows[11], { done: true })
  Object.assign(rows[13], { state: 'failed' })
  Object.assign(rows[14], { at: a - 1200000, end: a + 1000 })
  rows.push(rows[6])
  assert.deepEqual(conflicts(rows, [a, b], 90), [
    { overlap: 6, day: 1 },
    { overlap: 1, day: 1 },
  ])
  assert.deepEqual(conflicts(rows, [a], 90, 'i14'), [{ overlap: 5, day: 1 }])
})
test('only local totals, never names, notes, task id or group votes', async (t) => {
  const f = isolated(t)
  f.p.chosen = null
  let reads = 0
  f.env.read = async (...args) => {
    reads++
    assert.deepEqual(args, [f.room, undefined])
    return f.value
  }
  f.env.calendar = (q) => {
    assert.equal(q.all, true)
    assert.equal(q.src, 'todo,plan,date,reminder,event')
    return {
      items: [
        { id: 'PRIVATE_ID', at: f.p.starts[1], src: 'todo', title: 'PRIVATE_TITLE', note: 'PRIVATE_NOTE' },
      ],
      total: 1,
    }
  }
  const r = await f.check()
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE|遠星|choices|responses/)
  assert.deepEqual(r.counts, [
    { overlap: 0, day: 0 },
    { overlap: 1, day: 0 },
  ])
  await assert.rejects(f.review(), /not_confirmed/)
  f.env.calendar = () => ({ items: [], total: 3001, next: 'cursor' })
  await assert.rejects(f.check(), /calendar_unavailable/)
  assert.equal(reads, 3)
  assert.deepEqual(f.list.list(), [])
})
test('review reads a real confirmed slot, excludes forged fields and rechecks before a one-shot save', async (t) => {
  const f = isolated(t)
  const r = await f.review()
  assert.equal(r.state, 'ready')
  assert.equal(f.list.list().length, 0)
  for (const b of [
    { action: 'add', ticket: r.ticket },
    { action: 'add', ticket: r.ticket, confirm: false },
    { action: 'add', ticket: r.ticket, confirm: true, title: 'changed' },
    { action: 'review', room: f.room, id: f.p.id, chosen: 1 },
  ])
    await assert.rejects(f.request(b), /invalid/)
  assert.deepEqual(await f.save(r), { saved: true })
  await assert.rejects(f.save(r), /approval_ended/)
  const [task] = f.list.list()
  assert.ok(task.id.startsWith('td_note_meet_90_'))
  assert.ok(task.id.length <= 83 && !task.id.includes(f.room) && !task.id.includes(f.p.id))
  assert.equal(task.title, f.p.title)
  assert.equal(task.dueAt, f.p.starts[1])
  assert.equal(task.createdBy, 'user')
  assert.equal(task.note, '')
  assert.equal(TaskList.meetingMinutes(task.id), 90)
  assert.equal((await f.review()).state, 'linked')
  assert.deepEqual(f.data.changes, [[task.id, true]])
  f.env.calendar = () => ({ items: [{ id: 'todo:' + task.id, src: 'todo', at: task.dueAt }], total: 1 })
  assert.deepEqual((await f.check()).counts, [{ overlap: 0, day: 0 }])
  const edited = f.list.update(task.id, { title: '私人改名', revision: task.revision })
  assert.equal((await f.review()).state, 'edited')
  const done = f.list.update(task.id, { done: true, revision: edited.task.revision })
  assert.equal((await f.review()).state, 'done')
  f.list.remove(task.id, done.task.revision)
  const again = await f.review()
  assert.equal(again.state, 'removed')
  assert.equal(f.list.list().length, 0)
  await f.save(again)
  assert.notEqual(f.list.read(task.id).revision, task.revision)
  assert.equal(f.list.list().length, 1)
})
test('no writes to a different account, on cancellation, read-only lock, deadline or hidden view', async (t) => {
  for (const failure of [
    'ended',
    'removed',
    'slot',
    'title',
    'switch',
    'blocked',
    'readOnly',
    'abort',
    'slow',
    'drop',
  ]) {
    const f = isolated(t),
      signal = new AbortController()
    const r = await f.review()
    if (failure === 'ended') f.data.now += 120000
    if (failure === 'removed') f.value.items = []
    if (failure === 'slot') {
      f.p.chosen = 1
      f.p.ends = f.p.starts[0] + 5400000
    }
    if (failure === 'title') f.p.title = '改名'
    if (failure === 'switch')
      f.env.read = async () => {
        f.data.ok = false
        return f.value
      }
    if (failure === 'blocked')
      f.env.read = async () => {
        throw Object.assign(Error(), { code: 'LINK_FORBIDDEN' })
      }
    if (failure === 'readOnly') f.env.writable = () => false
    if (failure === 'abort') signal.abort()
    if (failure === 'slow')
      f.env.read = async () => {
        f.data.now += 120000
        return f.value
      }
    if (failure === 'drop') await f.request({ action: 'drop', ticket: r.ticket })
    await assert.rejects(
      f.save(r, signal.signal),
      /plan_changed|plan_missing|approval_ended|profile_changed|read_only/,
      failure,
    )
    assert.equal(f.raw.prepare('select count(*) as n from todos').get().n, 0)
  }
})
test('atomic duplicate prevention across panels and transaction rollback on a lost lock', async (t) => {
  const f = isolated(t)
  const a = await f.review(),
    b = await f.review()
  const saves = await Promise.allSettled([f.save(a), f.save(b)])
  assert.equal(saves.filter((r) => r.status === 'fulfilled').length, 1)
  assert.equal(f.list.list().length, 1)
  const g = isolated(t)
  const review = await g.review()
  let n = 0
  g.env.writable = () => ++n === 1
  await assert.rejects(g.save(review))
  assert.deepEqual(g.list.list(), [])
  assert.deepEqual(g.data.changes, [])
  assert.throws(() =>
    g.list.addMeeting({ id: 'td_note_' + 'e'.repeat(48), dueAt: g.data.now, title: 'unrelated' }, () => true),
  )
  assert.throws(() => g.list.add({ title: 'x' }, { operationId: 'e'.repeat(32), meetingMinutes: 15 }))
  const copy = g.list.add(
    { title: '私人副本', dueAt: g.data.now },
    { operationId: 'e'.repeat(32), noteCopy: true, meetingMinutes: 120 },
  )
  assert.equal(TaskList.meetingMinutes(copy.id), 120)
  assert.equal(TaskList.meetingMinutes('td_note_meet_100_merge_' + 'd'.repeat(40)), null)
})

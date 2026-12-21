import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  board,
  best,
  defaults,
  describe,
  draft,
  localMinute,
  minute,
  phase,
  stillValid,
} from '../../os/link-plans.mjs'
import { readFile } from 'node:fs/promises'
const room = randomUUID(),
  now = Date.UTC(2027, 0, 29, 12),
  day = 86400000
const starts = [now + day, now + day * 2, now + day * 3]
const stamp = 'ab'.repeat(16)
const plan = {
  id: randomUUID(),
  title: '一起做手工書',
  organizer: '海音',
  mine: true,
  canCancel: true,
  starts,
  minutes: 90,
  counts: [2, 2, 1],
  audience: 4,
  responses: 3,
  vote: 1,
  choices: [1, 2],
  chosen: null,
  ends: starts[2] + 90 * 60000,
  version: stamp,
}
const active = { room, now, changed: false, audienceVersion: stamp, audience: 4, items: [plan] }
const input = { title: ' 宇宙書店 ', minutes: 90, starts: starts.map(localMinute) }
const prepare = (replace = {}, clock = now) => draft({ ...input, ...replace }, clock)
test('local dates, 5-minute boundary, stable order, 40 Unicode characters', () => {
  assert.deepEqual(prepare({ starts: input.starts.slice().reverse() }), {
    title: '宇宙書店',
    minutes: 90,
    starts,
  })
  assert.equal(prepare({ title: '📚'.repeat(40) }).title, '📚'.repeat(40))
  assert.equal(prepare({ starts: [now + 300000, now + day * 90].map(localMinute) }).starts[0], now + 300000)
  assert.equal(draft({ ...defaults(now), title: '明天' }, now).starts.length, 2)
  for (const title of ['', '  ', 'a'.repeat(41), '我\n們', 'a\u202eb', 'a\u0000b'])
    assert.throws(() => prepare({ title }), /活動名稱/)
  for (const value of [
    '20270230',
    '2027-02-30T13:45',
    '2027-02-03T26:50',
    '2027-02-03T21:60',
    '2027-02-04T13:10Z',
  ])
    assert.ok(Number.isNaN(minute(value)))
  for (const bad of [
    [starts[0]],
    [now, starts[1]],
    [now + 600000, now + day * 90 + 300000],
    [starts[0], starts[0]],
    [starts[0] + 60000, starts[2]],
    Array.from({ length: 7 }, (_, i) => now + day * (i + 1)),
  ])
    assert.throws(() => prepare({ starts: bad.map(localMinute) }), { code: 'PLAN_FORMAT' })
  assert.throws(() => prepare({ minutes: 300 }))
})
test('timezone offsets, local midnight, DST gap and clock reversal', () => {
  const old = process.env.TZ
  try {
    process.env.TZ = 'Asia/Kathmandu'
    assert.match(describe(Date.UTC(2026, 11, 31, 18), 45), /12\/31.*23:45.*1\/1.*00:30 UTC\+5:45/)
    process.env.TZ = 'America/New_York'
    assert.ok(Number.isNaN(minute('2027-03-14T02:30')))
    assert.match(describe(Date.UTC(2027, 2, 14, 6, 30), 60), /01:30 UTC−5.*03:30 UTC−4/)
    assert.match(describe(Date.UTC(2027, 10, 7, 5, 15), 60), /01:15 UTC−4.*01:15 UTC−5/)
  } finally {
    if (old === undefined) delete process.env.TZ
    else process.env.TZ = old
  }
})
test('reject a wrong room, foreign shape, reused IDs, inconsistent votes or expiry', () => {
  assert.equal(board(active, room), active)
  assert.throws(() => board(active, 'another room'))
  assert.throws(() => board({ ...active, items: [plan, plan] }, room))
  for (const patch of [
    { id: 'x' },
    { version: 'x' },
    { ends: now },
    { chosen: 0 },
    { chosen: 1 },
    { choices: [0] },
    { choices: [1, 1] },
    { choices: [3, 2] },
    { counts: [3] },
    { counts: [0, 2, 4] },
    { vote: -1 },
    { mine: 1 },
    { canCancel: 'true' },
    { starts: [...starts].reverse() },
  ])
    assert.throws(() => board({ ...active, items: [{ ...plan, ...patch }] }, room), { code: 'PLAN_FORMAT' })
  assert.doesNotThrow(() => board({ ...active, items: [{ ...plan, choices: [] }] }, room))
})
test('poll cutoff and suggestions never pick a past or empty slot', () => {
  assert.deepEqual(best(plan, now), [1, 2])
  assert.deepEqual(best(plan, starts[0]), [2])
  assert.deepEqual(best({ ...plan, counts: [1, 0, 0] }, starts[0]), [])
  assert.deepEqual(
    [now, starts[0], starts[2], plan.ends].map((t) => phase(plan, t)),
    ['open', 'closed', 'past', 'ended'],
  )
  assert.equal(phase({ ...plan, chosen: 3 }, now), 'confirmed')
})
test('approve from the displayed revision only, revoke after confirmation until the end', () => {
  const action = (verb, patch = {}, t = now, data = plan) =>
    stillValid(verb, { ...plan, slot: 2, audienceVersion: stamp, ...patch }, { ...active, items: [data] }, t)
  for (const verb of ['vote', 'withdraw', 'create', 'confirm', 'cancel']) assert.equal(action(verb), true)
  assert.equal(action('create', { audienceVersion: 'cc'.repeat(16) }), false)
  assert.equal(action('create', {}, starts[0] - 1), false)
  assert.equal(action('vote', { vote: 0 }), false)
  assert.equal(action('vote', {}, starts[0]), false)
  assert.equal(action('withdraw', { vote: 2 }), false)
  assert.equal(action('withdraw', {}, now, { ...plan, chosen: 3 }), true)
  assert.equal(action('withdraw', {}, plan.ends), false)
  assert.equal(action('cancel', { version: 'x' }), false)
  assert.equal(action('confirm', { version: 'y' }), false)
  assert.equal(action('confirm', { slot: 3 }, starts[2]), false)
  assert.equal(action('confirm', {}, now, { ...plan, mine: false }), false)
  assert.equal(action('cancel', {}, now, { ...plan, canCancel: false }), false)
})
test('room sheet uses no persistent store, external tools or model transcript', async () => {
  const source = await readFile(new URL('../../os/link-plans-panel.mjs', import.meta.url), 'utf8')
  assert.doesNotMatch(
    source,
    /localStorage|sessionStorage|indexedDB|innerHTML|eval\(|\.messages\(|chat\/completions|\.send\(/,
  )
})

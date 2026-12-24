import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import Soul from '../../yw-living-soul.js'
import Phone from '../../yw-taphone.js'

const { week } = Soul
const rest = { kind: 'rest', wake: '09:00', lunch: '12:00', sleep: '23:45' }
const study = { kind: 'study', wake: '06:40', work: '08:00', lunch: '12:00', off: '16:00', sleep: '22:00' }
const work = { ...study, kind: 'work' }
const days = [rest, study, work, null, null, null, { ...rest, sleep: '00:00' }]

test('Weekday indexes use a civil date, not an instant in the device timezone', () => {
  for (const [date, n] of [
    ['2027-01-10', 0],
    ['2026-12-31', 4],
    ['2027-01-01', 5],
    ['2028-02-29', 2],
    ['2026-02-29', -1],
    ['2027-11-31', -1],
    ['2026-01-01T12:00Z', -1],
    ['2027-7-3', -1],
  ])
    assert.equal(week.day(date), n, date)
  const slots = week.slots(days)
  assert.deepEqual(slots, days)
  slots[0].wake = '10:01'
  assert.equal(days[0].wake, '09:00')
  for (const bad of [undefined, {}, [...days, null], days.slice(1), Array(7), [false, ...days.slice(1)]])
    assert.equal(week.slots(bad), undefined)
})
test('Each explicit day has one wake and sleep, exact work or school hours and no invented location or private attributes', () => {
  for (const rule of [
    work,
    study,
    rest,
    { ...rest, sleep: '00:00' },
    { ...study, lunch: '15:59' },
    { ...work, wake: '00:00' },
  ]) {
    assert.deepEqual(week.rule(rule), rule)
    const rows = week.rows(rule)
    assert.equal(Phone.scheduleSrc(rows, rows), 'weekly')
    assert.deepEqual(
      rows.map((x) => x.time),
      [...new Set(rows.map((x) => x.time))].sort(),
    )
    for (const x of rows) {
      assert(Object.keys(x).every((k) => ['time', 'busy', 'activity', 'weekKind', 'source'].includes(k)))
      assert(!x.inner && !x.place && !x.mood)
    }
    assert.equal(rows.find((r) => r.activity === '睡覺').time, rule.sleep)
    assert.equal(rows.find((r) => r.activity.includes('起床')).time, rule.wake)
    assert.equal(rows.find((r) => r.time === rule.lunch).busy, false)
    if (rule.kind === 'rest') {
      assert(rows.every((x) => !x.busy))
      assert.doesNotMatch(JSON.stringify(rows), /工作|上班|上課/)
    } else {
      assert.equal(rows.find((x) => x.time === rule.work).busy, true)
      assert.equal(rows.find((x) => x.time === rule.off).busy, false)
      assert.match(rows.find((x) => x.time === rule.work).activity, rule.kind === 'study' ? /上課/ : /工作/)
    }
  }
})
test('Malformed overrides and accidental extra fields cannot hide in the schedule', () => {
  for (const bad of [
    null,
    [],
    {},
    'work',
    { ...study, kind: '__proto__' },
    { ...study, kind: 42 },
    { ...rest, kind: 'study' },
    { ...study, kind: 'rest' },
    { ...study, extra: 'private' },
    { ...rest, wake: '6:40' },
    { ...rest, wake: '00:00', sleep: '00:00' },
    { ...study, work: '23:55' },
    { ...rest, sleep: '00:01' },
    { ...study, off: study.lunch },
    { ...study, lunch: study.work },
    { ...study, work: study.wake },
    { ...study, off: '16:01:00' },
    { ...rest, lunch: '24:00' },
    { ...rest, wake: null },
  ]) {
    assert.equal(week.rule(bad), undefined)
    assert.deepEqual(week.rows(bad), [])
  }
})

// Exercise the shipped adapters. Supply only the DB boundary, consent,
// and the existing action-name dictionary; decisions run in app code.
const src = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8')
function fn(n) {
  const i = src.indexOf('\nfunction ' + n + '(')
  assert(i >= 0, n)
  return src.slice(i, src.indexOf('\n}', i + 1) + 2)
}
const row = { v: 1, rev: 'v1', born: 1, slots: days }
const ch = {
  id: 'one',
  createdAt: 1,
  kind: 'custom',
  data: { timezone: 'Asia/Taipei', routine: { ...study, wake: '04:00', sleep: '20:00' } },
}
const saved = new Map(),
  once = new Map()
const db = {
  get(sql, date) {
    if (sql.includes('settings'))
      return { value: date.startsWith('life:once:') ? once.get(date) : JSON.stringify(row) }
    if (sql.includes('created_at')) return { created_at: 1 }
    if (saved.has(date)) return { data: saved.get(date) }
  },
}
const e = {
  db,
  data: {
    tuning: {
      inner: { life: { actions: { sleep: { words: ['睡覺'] }, eat: { words: ['早餐', '午餐'] } } } },
    },
  },
}
const env = vm.createContext({
  YWLivingSoul: Soul,
  st: JSON.parse,
  pi: () => false,
  SwA: () => 1,
  ywDimsN: () => ({}),
  ywMomentAuthor: () => ch,
  ywRelOf: () => ({ group: true }),
  ywSoulPermission: () => 'running',
  ywAutoOff: () => false,
  IJ: () => {
    throw Error('unexpected default template')
  },
  uS: (v) => v,
})
vm.runInContext(
  [
    'UJ',
    'ywScheduleWall',
    'ywScheduleParts',
    'ywScheduleMinute',
    'ywScheduleRowsByDate',
    'FF',
    'Fs',
    'Ye',
    'Bg',
    'p7',
    'WhA',
    'lJ',
    'fg',
    'gJ',
    'ES',
    'bwA',
    'OmA',
    'k$',
    'ywEventFree',
    'ywClubGrid',
    'ywClubHours',
    'ywDayRaw',
    'ywWeekKey',
    'ywWeekRead',
    'ywOncePrefix',
    'ywOnceParse',
    'ywOnceRead',
    'ywWeekAt',
    'ywWeekPlan',
  ]
    .map(fn)
    .join('\n'),
  env,
)

test('Stored role minutes are independent of gaps, folds and half-hour jumps on the device', () => {
  const early = { ...ch, data: { ...ch.data, routine: { ...work, wake: '00:15', sleep: '20:00' } } }
  const record = [
    { time: '01:15', activity: '早餐' },
    { time: '02:00', activity: '看書' },
    { time: '02:30', activity: '上班', busy: true },
    { time: '03:30', activity: '休息' },
  ]
  const dates = ['2027-03-14', '2027-10-03', '2027-11-07']
  const before = JSON.stringify(record)
  try {
    for (const day of dates) saved.set(day, before)
    const life = env.UJ(e, early, e.data.tuning.inner)
    for (const day of dates) {
      for (const [time, activity, presence] of [
        ['02:12', '看書', 'free'],
        ['02:30', '上班', 'busy'],
        ['03:30', '休息', 'free'],
      ]) {
        const at = Date.parse(day + 'T' + time + '+08:00')
        const wall = env.ywScheduleWall(new Date(at), 'Asia/Taipei')
        assert.equal(wall.date, day)
        assert.equal(env.FF(wall.minute), time)
        assert.equal(life.activityAt(at), activity)
        assert.equal(life.at(at).presence, presence)
        assert.equal(life.at(at, wall.stamp).item.activity, activity)
      }
      assert.equal(saved.get(day), before)
    }
  } finally {
    for (const date of dates) saved.delete(date)
  }
})

test('Life, emotion and club availability read the same day. Future previews never write. A saved Saturday wins over an edited week.', () => {
  const sunday = new Date(2027, 0, 10, 8, 15),
    monday = new Date(2027, 0, 11, 8, 15)
  const free = env.OmA(e, ch, sunday),
    school = env.bwA(e, ch, monday)
  assert.equal(env.ES(free, sunday, ch.data.routine), 'asleep')
  assert.equal(env.ES(school, monday, ch.data.routine), 'busy')
  assert.deepEqual(env.bwA(e, ch, sunday), free)
  const life = env.UJ(e, ch, e.data.tuning.inner)
  assert.equal(life.at(Date.parse('2027-01-11T08:15+08:00')).school, true)
  assert.equal(life.at(Date.parse('2027-01-11T12:15+08:00')).school, false)
  assert.equal(life.at(Date.parse('2027-01-11T13:15+08:00')).school, true)
  assert.equal(life.at(Date.parse('2027-01-11T16:00+08:00')).school, false)
  assert.equal(life.at(Date.parse('2027-01-12T08:15+08:00')).school, false)
  const cells = (time, n) => Array.from(env.ywClubHours(e, ch.id, Date.parse(time), n, new Map()).cells)
  assert.deepEqual(cells('2027-01-10T09:30+08:00', 6), [0, 1, 1, 1, 1, 0])
  assert.deepEqual(cells('2027-01-11T11:30+08:00', 4), [0, 0, 0, 0])
  assert.deepEqual(cells('2027-01-09T23:30+08:00', 3), [1, 0, 0])
  assert.equal(saved.size, 0)
  saved.set('2027-01-09', JSON.stringify(week.rows(study)))
  assert.equal(
    env.ES(env.bwA(e, ch, new Date(2027, 0, 9, 11)), new Date(2027, 0, 9, 11), ch.data.routine),
    'busy',
  )
  assert.deepEqual(cells('2027-01-09T21:30+08:00', 3), [2, 0, 0])
  saved.clear()
})
test('Single dates use the actor calendar and do not leak into future weeks or pinned days', () => {
  for (const [from, n, expected] of [
    ['2027-12-31', 1, '2028-01-01'],
    ['2028-02-28', 1, '2028-02-29'],
    ['2028-02-29', 1, '2028-03-01'],
    ['2028-03-01', -1, '2028-02-29'],
    ['2027-03-14', 1, '2027-03-15'],
    ['2027-11-07', 1, '2027-11-08'],
    ['2027-02-29', 0, null],
    ['2027-01-01', 1.1, null],
    ['2027-01-01', 1e15, null],
  ])
    assert.equal(week.addDays(from, n), expected)
  const a = env.ywOncePrefix('one'),
    b = env.ywOncePrefix('one:2027-01-11')
  assert.notEqual(a, b)
  assert(!b.startsWith(a))
  const key = a + '2027-01-11'
  const set = (rule, extra = {}) =>
    once.set(key, JSON.stringify({ v: 1, born: 1, rev: 'v2', rule, ...extra }))
  const monday = new Date(2027, 0, 11, 8, 15)
  const cells = (time) => Array.from(env.ywClubHours(e, ch.id, Date.parse(time), 2, new Map()).cells)
  set(rest)
  const rows = env.bwA(e, ch, monday)
  assert.equal(Phone.scheduleSrc(rows, []), 'once')
  assert.equal(env.ES(rows, monday, ch.data.routine), 'asleep')
  assert.deepEqual(cells('2027-01-11T10:30+08:00'), [1, 1])
  assert.deepEqual(cells('2027-01-18T10:30+08:00'), [0, 0])
  assert.equal(env.ywWeekPlan(e, ch, '2027-01-18')[0].weekKind, 'study')
  assert.deepEqual(week.slots(days)[1], study)
  saved.set('2027-01-11', JSON.stringify(week.rows(study)))
  assert.deepEqual(cells('2027-01-11T10:30+08:00'), [0, 0])
  saved.clear()
  set(null)
  assert.equal(env.ywWeekPlan(e, ch, '2027-01-11')[0].weekKind, 'study')
  set(rest, { born: 15 })
  assert.equal(env.ywWeekAt(e, ch, '2027-01-11').invalid, true)
  assert.deepEqual(cells('2027-01-11T10:30+08:00'), [0, 0])
  const missing = env.UJ(e, ch, e.data.tuning.inner).at(Date.parse('2027-01-11T10:30+08:00'))
  assert.equal(missing.unknownSchedule, true)
  assert.equal(env.ywEventFree(missing, e.data.tuning.inner.life), false)
  set(rest, { v: 2 })
  assert.equal(env.ywWeekAt(e, ch, '2027-01-11').invalid, true)
  set({ ...rest, place: 'unknown' })
  assert.equal(env.ywWeekAt(e, ch, '2027-01-11').invalid, true)
  once.clear()
})

const all = () => new Uint8Array(1440).fill(1)
const mask = (start, stop) => all().fill(0, start, stop)
const instant = (s) => Date.parse('2027-01-11T' + s + 'Z')
const windowAt = (a, b) => [{ start: instant(a), end: instant(b), source: 'club' }]
const effects = (a, b, before, after) =>
  week.effects(
    windowAt(a, b),
    (t) => t,
    () => ({ before, after }),
  )
test('Check every minute with half-open endpoints, including partial minutes, scoped days, stored rows, and protected one-offs', () => {
  const noon = mask(720, 780),
    old = mask(705, 720)
  assert.deepEqual(effects('11:30', '12:30', old, noon), [
    {
      source: 'club',
      day: '2027-01-11',
      time: '11:30',
      until: '2027-01-11',
      endTime: '12:30',
      status: 'new',
      overlapDay: '2027-01-11',
      overlap: '12:00',
      kept: [],
      clockChange: false,
    },
  ])
  assert.equal(effects('11:30', '12:00', old, noon)[0].status, 'cleared')
  assert.equal(effects('11:30:08', '12:00:08', old, noon)[0].status, 'new')
  assert.equal(effects('12:01', '12:31', noon, noon)[0].status, 'busy')
  assert.equal(effects('13:00', '13:30', noon, noon)[0].status, 'free')
  assert.equal(effects('13:00', '13:30', null, noon)[0].status, 'unknown')
  assert.deepEqual(
    week.effects(
      windowAt('12:00', '13:00'),
      (t) => t,
      () => null,
    ),
    [],
  )
  for (const reason of ['stored', 'once']) {
    const [r] = week.effects(
      windowAt('12:00', '13:00'),
      (t) => t,
      () => ({ kept: reason }),
    )
    assert.equal(r.status, 'kept')
    assert.deepEqual(r.kept, [reason])
  }
  let count = 0
  const [overnight] = week.effects(
    [{ start: instant('23:50'), end: instant('23:50') + 36e5, source: 'world' }],
    (t) => t,
    (date) => {
      count++
      return date === '2027-01-12' ? { before: all(), after: mask(20, 45) } : null
    },
  )
  assert.equal(count, 2)
  assert.equal(overnight.status, 'new')
  assert.equal(overnight.overlapDay, '2027-01-12')
  assert.equal(overnight.overlap, '00:20')
  assert.equal(overnight.endTime, '00:50')
  assert.throws(() => effects('00:00', '03:01', all(), all()), /Invalid window/)
})

test('Time-zone offsets, skipped and repeated hours use actual elapsed minutes', () => {
  const zone = new Map(),
    local = (t) => env.Fs(new Date(t), 'America/New_York', zone, true).getTime()
  const run = (t, after) =>
    week.effects([{ source: 'world', start: t, end: t + 36e5 }], local, () => ({ before: all(), after }))[0]
  const spring = run(Date.parse('2027-03-14T06:30:00Z'), mask(120, 180))
  assert.equal(spring.time, '01:30')
  assert.equal(spring.endTime, '03:30')
  assert.equal(spring.clockChange, true)
  assert.equal(spring.status, 'free')
  const fall = run(Date.parse('2027-11-07T05:30:00Z'), mask(60, 75))
  assert.equal(fall.time, '01:30')
  assert.equal(fall.endTime, '01:30')
  assert.equal(fall.clockChange, true)
  assert.equal(fall.overlap, '01:00')
  assert.equal(fall.status, 'new')
})

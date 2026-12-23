// Temporary SQLite and the actual local routes. No real account or provider.
import { localBrowser } from './browser-fixture.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
const width = Number(process.env.WEEK_WIDTH || 390)
const mode = process.env.WEEK_MODE || 'api'
const {
  page: p,
  browser,
  srv,
  base,
} = await localBrowser({ width, height: width === 320 ? 646 : 844 }, [], {
  timezoneId: 'America/Los_Angeles',
  mobileTouch: width < 800,
})
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
const now = Date.parse('2027-01-08T16:40:00Z')
const id = 'weekly_record',
  route = (k) => '/api/characters/' + k + '/schedule'
const path = route(id),
  api = path + '/week'
const rest = { kind: 'rest', wake: '09:20', lunch: '12:50', sleep: '23:10' }
const work = { kind: 'work', wake: '07:00', work: '10:00', lunch: '12:00', off: '19:00', sleep: '23:30' }
const study = { kind: 'study', wake: '06:30', work: '08:00', lunch: '12:05', off: '16:15', sleep: '22:00' }
const init = async (setup) => {
  await p.waitForFunction(
    () => window.__yuwenLocal && window.YWLivingSoul?.week && window.WarmthOS?.homeReady,
    null,
    { timeout: 45000 },
  )
  await p.evaluate(
    ({ now, setup, id }) => {
      const app = YWVecMemApp,
        db = app.db
      const w = (window.weekTest = {
        now,
        calls: 0,
        read: (actor = id, date = '2027-01-09') =>
          db.get("SELECT data FROM daily WHERE ref=? AND date=? AND kind='schedule'", actor, date)?.data,
      })
      app.now = () => new Date(w.now)
      if (setup) {
        db.setSetting('angel:sim', false)
        db.setSetting('an:cfg', { freq: 'off', ai: false })
        db.setSetting('yw:initMode', 'none')
        db.tx(() => {
          function add(key, zone, extra = {}, kind = 'custom') {
            const data = {
              persona: '私人角色描述 DO_NOT_SHOW',
              growth: { enabled: false },
              proactiveOff: true,
              timezone: zone,
              routine: { wake: '06:40', work: '09:00', lunch: '12:00', off: '17:30', sleep: '22:15' },
              ...extra,
            }
            const at = now - 86400000
            db.run(
              'INSERT INTO characters(id,name,kind,data,created_at,updated_at,pinned) VALUES(?,?,?,?,?,?,?)',
              key,
              { weekly_locked: '時雨', weekly_official: '小禾', weekly_damaged: '阿澄' }[key] || '夏晴',
              kind,
              JSON.stringify(data),
              at,
              at,
              Number(key === id),
            )
          }
          add(id, 'Asia/Taipei')
          add('weekly_other', 'America/Los_Angeles')
          add('weekly_locked', 'Asia/Taipei', {
            growth: { enabled: true, startRelation: 'stranger' },
            privacyLock: { phone: true },
          })
          add('weekly_official', 'Asia/Taipei', {}, 'official')
          add('weekly_damaged', 'Asia/Taipei')
          db.setSetting('life:week:v1:weekly_damaged', { v: 3, doNotTouch: true })
          const old = [
            { time: '07:40', activity: '早上看書', inner: 'DO_NOT_SHOW', source: 'ai' },
            { time: '15:00', activity: '圖書館還書' },
            { time: '23:20', activity: '準備睡覺' },
          ]
          db.run(
            "INSERT INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)",
            '2027-01-09',
            id,
            JSON.stringify(old),
          )
        })
      }
      const prev = app.llm.get.bind(app.llm)
      app.llm.get = (opts) =>
        String(opts?.characterId).startsWith('weekly_')
          ? {
              name: 'weekly-probe',
              stream(opts) {
                w.calls++
                if (w.delay && opts.mock?.kind === 'schedule')
                  return new Promise((resolve) => {
                    w.resolve = resolve
                  })
                throw Error('unexpected model')
              },
              async chat() {
                w.calls++
                throw Error('unexpected model')
              },
              async complete() {
                w.calls++
                throw Error('unexpected model')
              },
            }
          : prev(opts)
    },
    { now, setup, id },
  )
}
async function req(url, method = 'GET', body, expect = 200) {
  const resp = await p.evaluate(
    async ({ url, method, body }) => {
      const r = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      return { status: r.status, data: await r.json() }
    },
    { url, method, body },
  )
  assert.equal(resp.status, expect, [method, url, resp.status, resp.data.error].join(' '))
  assert.doesNotMatch(JSON.stringify(resp), /DO_NOT_SHOW/)
  return resp.data
}
const read = () => req(api)
const raw = () => p.evaluate(() => weekTest.read())
const preview = (patch, expected) => req(api + '/preview', 'POST', patch, expected)
const save = (patch, expected) => req(api, 'PUT', patch, expected)
const control = async (days, rule) => {
  const { revision } = await read(),
    patch = { revision, days, rule }
  const { confirm } = await preview(patch)
  return { ...patch, confirm }
}
const reserve = (day, revision, expect) => req(path + '/regen', 'POST', { day, revision }, expect)
const reopen = async () => {
  await p.evaluate(() => __yuwenLocal.flush())
  await p.goto(base + '/index.html?from=intro', { waitUntil: 'domcontentloaded' })
  await init(false)
}
async function verify() {
  const initial = await read(),
    old = await raw()
  assert.equal(initial.date, '2027-01-09')
  assert.equal(initial.timezone, 'Asia/Taipei')
  assert.deepEqual(initial.slots, Array(7).fill(null))
  assert.deepEqual(
    initial.saved.map((x) => x.stored),
    [true, false],
  )
  const prior = await req(path + '?peek=1')
  assert.equal((await req(route('weekly_other') + '/week')).date, '2027-01-08')
  for (const [target, status] of [
    ['weekly_locked', 403],
    ['weekly_official', 403],
    ['weekly_damaged', 409],
    ['missing', 404],
  ]) {
    const url = route(target) + '/week'
    await req(url, 'GET', undefined, status)
    await req(url, 'PUT', { revision: initial.revision, days: [0], rule: rest }, status)
  }
  const patch = { revision: initial.revision, days: [6, 0], rule: rest }
  for (const bad of [
    { days: [0, 0] },
    { days: [] },
    { days: [null] },
    { days: ['6'] },
    { days: [-1] },
    { days: [7] },
    { rule: { ...rest, work: '09:00' } },
    { rule: { ...work, off: work.lunch } },
    { rule: { ...study, wake: '24:01' } },
    { rule: { ...work, kind: 'no' } },
    { rule: { ...study, inner: 'unexpected' } },
    { allow: true },
  ])
    await preview({ ...patch, ...bad }, 400)
  const check = await preview(patch)
  assert.deepEqual(check.changed, [0, 6])
  assert(check.rows.every((x) => !x.busy))
  assert.deepEqual(await read(), initial)
  assert.equal(await raw(), old)
  const one = { ...patch, confirm: check.confirm }
  await save(patch, 409)
  await save({ ...one, days: [1] }, 409)
  await save({ ...one, rule: study }, 409)
  await req(route('weekly_other') + '/week', 'PUT', one, 409)
  const fresh = await save(one)
  assert.deepEqual(fresh.slots, [rest, null, null, null, null, null, rest])
  assert.notEqual(initial.revision, fresh.revision)
  assert.equal(await raw(), old)
  assert.equal((await req(path)).today[0].activity, '早上看書')
  await reserve('today', prior.revisions.today, 409)
  await save(one, 409)
  assert.equal(await raw(), old)
  const next = await reserve('tomorrow', (await req(path)).revisions.tomorrow)
  assert.equal(next.sources.tomorrow, 'weekly')
  assert.deepEqual(next.tomorrow, check.rows)
  assert.equal(await raw(), old)
  const landed = await reserve('today', next.revisions.today)
  assert.equal(landed.sources.today, 'weekly')
  assert.deepEqual(landed.today, check.rows)
  assert.equal(landed.now, '23:10')
  assert.equal(landed.resting, true)
  await p.evaluate(() => (weekTest.now += 9 * 3600000))
  assert.equal((await req(path)).resting, false)
  await p.evaluate(() => (weekTest.now -= 9 * 3600000))
  assert.equal(landed.routine.wake, '06:40')
  const cal = await req('/api/life/calendar?from=2027-01-08&to=2027-01-11&char=' + id)
  const items = cal.items.filter((x) => x.src === 'schedule')
  assert.equal(items.length, 2 * check.rows.length)
  assert(items.every((x) => x.ref.weekly && x.gen === 'data' && x.local?.tz === initial.timezone))
  const phoneURL = '/api/characters/' + id + '/phone/calendar?month=2027-01'
  const locked = await req(phoneURL)
  assert.equal(locked.locked, true)
  assert.equal(locked.days, undefined)
  await p.evaluate(
    (id) =>
      YWVecMemApp.db.setSetting('privacy:' + id + ':phone', {
        askedAt: weekTest.now,
        until: weekTest.now + 3600000,
      }),
    id,
  )
  const phone = await req(phoneURL)
  for (const date of ['2027-01-09', '2027-01-10']) {
    assert.equal(phone.days[date].sched, 'weekly')
    assert.deepEqual(
      phone.days[date].rows.map(({ time, activity }) => [time, activity]),
      check.rows.map(({ time, activity }) => [time, activity]),
    )
  }
  assert.equal(phone.days['2027-01-11'], undefined)
  await req('/api/characters/' + id + '/privacy/revoke', 'POST', { target: 'phone' })
  assert.equal((await req(phoneURL)).locked, true)
  const lockPhone = await req('/api/characters/weekly_locked/phone/calendar?month=2027-01')
  assert.equal(lockPhone.locked, true)
  assert.equal(lockPhone.days, undefined)
  const before = await raw(),
    snapshot = await read()
  const change = await control([6, 1], study)
  const other = await control([1, 2, 3, 4, 5], work)
  const update = await save(change)
  await save(other, 409)
  assert.equal(await raw(), before)
  assert.deepEqual((await read()).slots, [rest, study, null, null, null, null, study])
  assert.equal((await req(path)).weekly.today, 'study')
  const monday = await control([1], null)
  const rev = await save(monday)
  assert.deepEqual(rev.slots, [rest, null, null, null, null, null, study])
  assert.notEqual(update.revision, rev.revision)
  assert.notEqual(snapshot.revision, rev.revision)
  assert.equal(await p.evaluate(() => weekTest.calls), 0)
  await reopen()
  assert.deepEqual((await read()).slots, rev.slots)
  assert.equal(await raw(), before)
  const stale = await control([2, 3], work)
  await p.evaluate(() => (weekTest.now += 864e5))
  await save(stale, 409)
  assert.equal((await read()).date, '2027-01-10')
  assert.deepEqual((await read()).slots, rev.slots)
  assert.equal(await p.evaluate(() => weekTest.calls), 0)
  console.log(
    '✓ Actor-local weekdays, validation, locked roles, scoped preview, conflict, stored days, calendar, reload, date change and no model calls',
  )
}
const oneChange = async (date, rule) => {
  const { revision } = await read()
  const patch = { date, rule, revision }
  return { ...patch, confirm: (await preview(patch)).confirm }
}
async function oneDay() {
  const start = await read(),
    old = await raw(),
    sat = '2027-01-09',
    sun = '2027-01-10'
  assert.equal(start.last, '2028-01-09')
  assert.deepEqual(start.once, {})
  await save(await control([6, 0], study))
  const week = await read()
  const day = await req(path + '?peek=1')
  const patch = { revision: week.revision, date: sat, rule: rest }
  for (const bad of [
    { date: '2027-01-08' },
    { date: '2028-01-10' },
    { date: '2027-01-9' },
    { date: '2027-02-29' },
    { date: '2027-01-09T00:00:00Z' },
    { date: '__proto__' },
    { date: 6 },
    { date: [sat] },
    { date: '' },
    { date: null },
    { date: sat, days: [6] },
    { date: sat, rule: { ...rest, source: 'ai' } },
    { date: sat, override: true },
  ]) {
    await preview({ ...patch, ...bad }, 400)
  }
  const shot = await preview(patch)
  assert.equal(shot.stored, true)
  assert.deepEqual(shot.changed, [sat])
  assert.deepEqual(await read(), week)
  assert.deepEqual(await raw(), old)
  const write = { ...patch, confirm: shot.confirm }
  await save({ ...write, date: sun }, 409)
  await save({ ...write, rule: work }, 409)
  await req(route('weekly_other') + '/week', 'PUT', write, 409)
  await req(route('weekly_locked') + '/week/preview', 'POST', patch, 403)
  const first = await save(write)
  await save(write, 409)
  assert.deepEqual(first.slots, week.slots)
  assert.deepEqual(first.once, { [sat]: rest })
  assert.equal(await raw(), old)
  const latest = await req(path + '?peek=1')
  assert.equal(latest.once.today, 'rest')
  assert.equal(latest.weekly.today, 'study')
  await reserve('today', day.revisions.today, 409)
  const landed = await reserve('today', latest.revisions.today)
  assert.deepEqual(landed.today, shot.rows)
  assert.equal(landed.sources.today, 'once')
  const kept = await raw()
  const cal = await req('/api/life/calendar?from=2027-01-08&to=2027-01-12&char=' + id)
  const records = cal.items.filter((x) => x.src === 'schedule')
  assert.equal(records.length, shot.rows.length)
  assert(records.every((x) => x.gen === 'data' && x.ref.once === true && x.ref.weekly === undefined))
  const url = '/api/characters/' + id + '/phone/calendar?month=2027-01'
  assert.equal((await req(url)).locked, true)
  await p.evaluate(
    (id) =>
      YWVecMemApp.db.setSetting('privacy:' + id + ':phone', {
        askedAt: weekTest.now,
        until: weekTest.now + 3600000,
      }),
    id,
  )
  const mobile = await req(url)
  assert.equal(mobile.days[sat].sched, 'once')
  assert.equal(mobile.days[sat].rows.length, shot.rows.length)
  assert.equal(mobile.days[sun], undefined)
  await req('/api/characters/' + id + '/privacy/revoke', 'POST', { target: 'phone' })
  await save(await oneChange(start.last, work))
  await save(await oneChange(sun, work))
  const changeWeek = await control([6], study)
  await save(changeWeek, 409)
  const swapped = await save(await control([6], work))
  assert.equal(swapped.once[sat].kind, 'rest')
  assert.equal(await raw(), kept)
  await reopen()
  assert.deepEqual((await read()).once, swapped.once)
  const remove = await oneChange(sat, null)
  assert.equal((await save(remove)).once[sat], undefined)
  assert.equal(await raw(), kept)
  const base = await req(path + '?peek=1')
  assert.equal(base.sources.today, 'once')
  assert.equal(base.once.today, null)
  assert.equal(base.weekly.today, 'work')
  const replaced = await reserve('today', base.revisions.today)
  assert.equal(replaced.sources.today, 'weekly')
  assert.equal(replaced.today.find((x) => x.time === work.work).busy, true)
  const after = await reserve('tomorrow', replaced.revisions.tomorrow)
  assert.equal(after.sources.tomorrow, 'once')
  assert.deepEqual(after.today, replaced.today)
  assert.equal((await req(route('weekly_other') + '/week')).once[sun], undefined)
  const stale = await oneChange(sat, study)
  await p.evaluate(() => (weekTest.now += 86400000))
  await save(stale, 409)
  assert.equal((await read()).date, sun)
  assert.equal((await req(path)).sources.today, 'once')
  assert.equal(await p.evaluate(() => weekTest.calls), 0)
  assert.equal((await req('/api/characters/' + id, 'DELETE')).ok, true)
  assert.equal(
    await p.evaluate(
      () => YWVecMemApp.db.all("SELECT key FROM settings WHERE key LIKE 'life:once:v1:%'").length,
    ),
    0,
  )
  console.log(
    '✓ Dated settings override a recurring weekday independently. Scope, privacy, persistence, clock and deletion verified.',
  )
}
async function race() {
  // Hold the existing generator at its provider boundary. Edit this week while
  // it is waiting, then let it complete successfully with a valid old result.
  const old = await raw(),
    patch = mode === 'onceRace' ? await oneChange('2027-01-09', study) : await control([6], study)
  const start = await req(path + '?peek=1')
  await p.evaluate(() => (weekTest.delay = true))
  const task = reserve('today', start.revisions.today, 409).then(
    (x) => x,
    (e) => ({ unexpected: e }),
  )
  await p.waitForFunction(() => !!weekTest.resolve, null, { timeout: 7500 })
  const account = mode === 'account'
  if (account)
    await p.evaluate(() => {
      weekTest.owner = localStorage.getItem('yowen_session')
      localStorage.setItem('yowen_session', JSON.stringify({ id: 'another_profile', login: 'local' }))
    })
  const fresh = account ? null : await save(patch)
  await p.evaluate(() =>
    weekTest.resolve(
      JSON.stringify(
        ['07:40', '12:10', '18:30', '22:40'].map((time, i) => ({
          time,
          activity: ['起床', '圖書館', '晚餐', '休息'][i],
          busy: i === 1,
          mood: '平靜',
          inner: 'DO_NOT_SHOW',
        })),
      ),
    ),
  )
  const done = await task
  if (done.unexpected) throw done.unexpected
  assert.match(done.error, account ? /帳號.*(切換|變動)/ : /更新|變動/)
  assert.equal(await raw(), old)
  if (account) {
    await p.evaluate(() => localStorage.setItem('yowen_session', weekTest.owner))
    assert.equal(await raw(), old)
    assert.equal((await read()).slots[6], null)
    console.log('✓ Late provider result discarded after a switch of the local owner')
    return
  }
  assert.deepEqual((await read()).slots, fresh.slots)
  const newDay = await reserve('today', (await req(path)).revisions.today)
  assert.equal(newDay.sources.today, mode === 'onceRace' ? 'once' : 'weekly')
  assert.equal(await p.evaluate(() => weekTest.calls), 1)
  assert.equal((await req('/api/characters/' + id, 'DELETE')).ok, true)
  assert.equal(await raw(), undefined)
  assert.equal(
    await p.evaluate(
      (id) => YWVecMemApp.db.get('SELECT value FROM settings WHERE key = ?', 'life:week:v1:' + id)?.value,
      id,
    ),
    undefined,
  )
  await req(api, 'GET', undefined, 404)
  console.log(
    '✓ A late AI schedule cannot replace the original after a new week. Removing a disposable role clears its settings.',
  )
}
async function interact() {
  // TA 的一天疊在那位角色的聊天上面
  const f = p
    .frameLocator('iframe[src*="Main.dc.html"]')
    .last()
    .frameLocator('.wos-nest.on iframe')
  const q = (s) => f.locator(s),
    stage = (name) => q('[data-week-stage="' + name + '"]')
  const body = q('#sd-sheet-b'),
    button = (key) => body.locator('[data-week-action="' + key + '"]')
  async function seen(key) {
    try {
      await stage(key).waitFor({ timeout: 6500 })
    } catch (e) {
      console.log(
        'missing',
        key,
        await body
          .textContent({ timeout: 700 })
          .then((x) => x.slice(0, 235))
          .catch(() => 'closed'),
        errors,
      )
      throw e
    }
  }
  const click = (name) => button(name).click()
  const old = await raw()
  const shot = async (label, target = body) => {
    const sizes = await target.evaluate(async (el) => {
      await el.ownerDocument.fonts.ready
      await Promise.allSettled(
        el.ownerDocument
          .getAnimations()
          .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming()?.endTime < 1400)
          .map((x) => x.finished),
      )
      // The standard switch expands the touch target by four pixels on each side.
      return [el, ...el.querySelectorAll('label,p,fieldset,button,div,b,li,span')]
        .filter((x) => {
          const pad = x.matches('.wk-switch,.sd-row') ? 4 : 0
          return (
            x.clientWidth &&
            (x.scrollWidth > x.clientWidth + pad + 2 || x.clientWidth > innerWidth)
          )
        })
        .map((x) => [x.id, x.className, x.clientWidth, x.scrollWidth])
        .slice(0, 5)
    })
    assert.deepEqual(sizes, [])
    assert.doesNotMatch(await target.textContent(), /DO_NOT_SHOW|undefined|NaN|weekly_record|weekly_other/)
    const dir = process.env.WEEK_SHOTS
    if (dir) {
      await mkdir(dir, { recursive: true })
      await p.screenshot({
        animations: 'disabled',
        scale: 'css',
        path: join(
          dir,
          'week-' +
            (process.env.CHECK_WEBKIT === '1' ? 'w' : 'c') +
            width +
            '-' +
            mode +
            '-' +
            label +
            '.png',
        ),
      })
    }
  }
  const open = async () => {
    await q('#sd-week').click()
    await seen('week')
  }
  const pick = async (n = 6) => {
    await click('day-' + n)
    await seen('edit')
  }
  const edit = (name, v) => body.locator('input[name="' + name + '"]').fill(v)
  const has = async (re) => assert.match(await body.textContent(), re)
  const exit = async () => {
    await click('close')
    await q('#sd-sheet').waitFor({ state: 'hidden' })
  }
  if (mode.startsWith('date')) await save(await control([6, 1], study))
  await p.evaluate((id) => {
    sessionStorage.setItem('warmth.schedule.char', id)
    WarmthOS.nav('Schedule.html', {})
  }, id)
  await q('#sd-week').waitFor()
  assert.match(await q('#sd-line').textContent(), /圖書館還書/)
  await q('#sd-week').scrollIntoViewIfNeeded()
  assert.match(await q('#sd-now').textContent(), /休息時段/)
  await shot('entry', q('#sd-scroll'))
  await open()
  // 有兩位夏晴，這一層只看聊天裡的這一位
  assert.match(await body.textContent(), /夏晴/)
  assert.equal(await f.locator('html').evaluate(() => location.hash), '#c=' + id)
  assert.equal(await q('#sd-title').textContent(), '夏晴的一天')
  assert.match(await body.textContent(), /Asia\/Taipei/)
  await shot('week')
  if (mode === 'annual') {
    const keys = await p.evaluate(
      ({ id, rest }) => {
        const { db } = YWVecMemApp
        const prefix = 'life:once:v1:' + JSON.stringify(id) + ':'
        const twin = 'life:once:v1:' + JSON.stringify(id + ':similar') + ':'
        const dates = []
        const born = db.get('SELECT created_at FROM characters WHERE id=?', id).created_at
        db.tx(() => {
          const row = (n) => ({ v: 1, born, rev: 'v' + n, rule: rest })
          for (let n = 0; n < 366; n++) {
            const date = new Date(Date.UTC(2027, 0, 9 + n)).toISOString().slice(0, 10)
            dates.push(date)
            db.setSetting(prefix + date, row(n))
          }
          db.setSetting(twin + dates[0], row(500))
          db.setSetting(prefix + '2027-01-08', row(600))
        })
        return { prefix, twin, dates }
      },
      { id, rest },
    )
    await click('close')
    await q('#sd-sheet').waitFor({ state: 'hidden' })
    await open()
    await has(/366 天/)
    await click('once')
    await seen('dates')
    const count = () => body.locator('[data-week-action^=date-]').count()
    assert.equal(await count(), 17)
    await click('later')
    assert.equal(await count(), 27)
    await shot('expanded')
    await click('date-' + keys.dates[21])
    await edit('wake', '08:37')
    await click('preview')
    await seen('review')
    await click('save')
    await seen('dates')
    await exit()
    const now = await read()
    assert.equal(Object.keys(now.once).length, 366)
    for (const date of keys.dates)
      assert.equal(now.once[date].wake, date === keys.dates[21] ? '08:37' : rest.wake)
    assert.equal(now.once['2027-01-08'], undefined)
    const snapshot = await oneChange(keys.dates[42], work)
    const value = await p.evaluate((key) => {
      const { db } = YWVecMemApp
      const row = { v: 2, secret: 'DO_NOT_SHOW' }
      db.setSetting(key, row)
      return db.getSetting(key, null)
    }, keys.prefix + keys.dates[42])
    await save(snapshot, 409)
    await req(api, 'GET', undefined, 409)
    assert.deepEqual(
      await p.evaluate((key) => YWVecMemApp.db.getSetting(key, null), keys.prefix + keys.dates[42]),
      value,
    )
    assert.equal((await req('/api/characters/' + id, 'DELETE')).ok, true)
    const left = await p.evaluate(() =>
      YWVecMemApp.db.all("SELECT key FROM settings WHERE key LIKE 'life:once:v1:%'"),
    )
    assert.deepEqual(left, [{ key: keys.twin + keys.dates[0] }])
    assert.equal(await p.evaluate(() => weekTest.calls), 0)
    console.log('✓ 366 dates, incremental rendering, indexed edit, corrupt record and exact cleanup')
    return
  }
  if (mode === 'date' || mode === 'dateConflict' || mode === 'dateLost') {
    const sat = '2027-01-09',
      mon = '2027-01-11'
    const pickDate = async (date) => {
      await edit('date', date)
      await click('choose')
      await seen('edit')
    }
    await click('once')
    await seen('dates')
    await has(/Asia\/Taipei.*365 天/)
    if (mode === 'date') {
      await edit('date', '2027-02-28')
      await edit('date', mon)
      await shot('pick')
      await click('choose')
      await seen('edit')
      await has(/這天原本.*上課日/)
      assert.equal(await body.locator('input[type=checkbox]').count(), 0)
      await body.getByRole('radio', { name: '休息日' }).check()
      await edit('wake', '09:20')
      await edit('lunch', '12:50')
      await edit('sleep', '23:10')
      await shot('rest')
      await click('preview')
      await seen('review')
      await has(/2027-01-11.*休息日.*09:20.*其餘週一.*上課日/)
      await shot('confirm')
      await click('save')
      await seen('dates')
      await has(/已儲存.*2027-01-11/)
      assert.deepEqual((await read()).once[mon], rest)
      assert.equal(await raw(), old)
      await shot('kept')
      await click('weekly')
      await pick(1)
      await edit('work', '09:00')
      await click('preview')
      await seen('review')
      await has(/優先使用單日作息.*2027-01-11/)
      await shot('skip')
      await click('save')
      await seen('week')
      assert.equal((await read()).slots[1].work, '09:00')
      assert.deepEqual((await read()).once[mon], rest)
      await click('once')
      await click('date-' + mon)
      await body.getByRole('radio', { name: '恢復原安排' }).check()
      await click('preview')
      await seen('review')
      await has(/恢復原安排.*09:00.*上課.*其餘週一/)
      await shot('clear')
      await click('save')
      await seen('dates')
      assert.deepEqual((await read()).once, {})
      await click('date-' + sat)
      await body.getByRole('radio', { name: '休息日' }).check()
      await click('preview')
      await seen('review')
      await has(/2027-01-09 已有行程/)
      await click('save')
      await seen('dates')
      await exit()
      await q('#sd-regen').filter({ hasText: '單日休息日' }).waitFor()
      assert.equal(await raw(), old)
      await q('#sd-regen').click()
      await q('[data-k=regen]').waitFor()
      await has(/按單日作息.*休息日.*替換/)
      await q('[data-k=regen]').click()
      await q('#sd-line').filter({ hasText: '自由活動' }).waitFor()
      assert.match(await q('#sd-foot').textContent(), /單日作息/)
      await q('#sd-day [data-day=tomorrow]').click()
      await open()
      await click('once')
      assert.equal(await body.locator('input[name=date]').inputValue(), '2027-01-10')
      await edit('date', '2028-01-10')
      await click('choose')
      await has(/2027-01-09 到 2028-01-09/)
      await pickDate('2028-01-09')
      await body.getByRole('radio', { name: '工作日' }).check()
      await click('preview')
      await click('save')
      await seen('dates')
      assert.equal((await read()).once['2028-01-09'].kind, 'work')
      assert.equal(await button('date-2028-01-09').count(), 1)
      await exit()
      await reopen()
      const stored = await read()
      assert.equal(stored.once[sat].kind, 'rest')
      assert.equal(stored.once['2028-01-09'].kind, 'work')
      assert.equal(stored.slots[1].work, '09:00')
      assert.equal((await req(path)).sources.today, 'once')
      assert.equal(await p.evaluate(() => weekTest.calls), 0)
      console.log(
        '✓ Chose a date, updated its weekday, reverted only one exception, replaced a day, verified date range and persistence',
      )
      return
    }
    await pickDate(mon)
    await body.getByRole('radio', { name: '休息日' }).check()
    await edit('wake', '09:35')
    await click('preview')
    await seen('review')
    if (mode === 'dateConflict') {
      await save(await oneChange(mon, work))
      await click('save')
      await seen('conflict')
      await has(/2027-01-11.*工作日.*09:35/)
      await shot('changed')
      await click('revise')
      await seen('edit')
      await click('preview')
      await seen('review')
      await click('save')
      await seen('dates')
      assert.equal((await read()).once[mon].wake, '09:35')
      await click('date-' + sat)
      await edit('wake', '06:55')
      await click('preview')
      await seen('review')
      await p.evaluate(() => (weekTest.now += 864e5))
      await click('save')
      await seen('dates')
      await has(/角色當地日期已變更/)
      assert.equal((await read()).once[sat], undefined)
      assert.equal((await read()).once[mon].wake, '09:35')
    } else {
      await p.evaluate((target) => {
        const original = window.fetch.bind(window)
        weekTest.attempts = 0
        window.fetch = async (url, opts) => {
          if (url === target && opts?.method === 'PUT') {
            weekTest.attempts++
            const resp = await original(url, opts)
            weekTest.code = resp.status
            throw Error('cut after save')
          }
          return original(url, opts)
        }
      }, api)
      await click('save')
      await seen('unknown')
      await click('check')
      await seen('dates')
      await has(/沒有再次送出/)
      assert.equal(await body.locator('input[name=date]').inputValue(), mon)
      assert.equal(await p.evaluate(() => weekTest.attempts), 1)
      assert.equal(await p.evaluate(() => weekTest.code), 200)
      assert.equal((await read()).once[mon].wake, '09:35')
    }
    assert.equal(await raw(), old)
    console.log('✓ Single-day conflicts and post-commit readback stayed scoped')
    return
  }
  if (mode === 'edit') {
    await pick()
    assert(await body.getByRole('radio', { name: '休息日' }).isChecked())
    await edit('wake', rest.wake)
    await edit('lunch', rest.lunch)
    await edit('sleep', rest.sleep)
    await body.getByRole('checkbox', { name: '週日' }).check()
    await shot('edit')
    await click('preview')
    await seen('review')
    await has(/週六、週日.*休息日/)
    await has(/2027-01-09 已有行程/)
    await shot('confirm')
    assert.equal(await raw(), old)
    await click('back')
    assert(await body.getByRole('checkbox', { name: '週日' }).isChecked())
    assert.equal(await body.locator('input[name=wake]').inputValue(), rest.wake)
    await click('preview')
    await seen('review')
    await click('save')
    await seen('week')
    assert.equal(await raw(), old)
    await has(/已儲存 週六、週日/)
    await shot('saved')
    assert.deepEqual((await read()).slots, [rest, null, null, null, null, null, rest])
    await exit()
    await q('#sd-week').filter({ hasText: '2 天' }).waitFor()
    await q('#sd-regen').click()
    await q('#sd-sheet.on [data-k=regen]').waitFor()
    await has(/休息日.*替換/)
    await shot('replace')
    await body.locator('[data-k=close]').click()
    await q('#sd-sheet').waitFor({ state: 'hidden' })
    assert.equal(await raw(), old)
    await q('#sd-regen').click()
    await q('#sd-sheet.on [data-k=regen]').click()
    await q('#sd-line').filter({ hasText: '自由活動' }).waitFor()
    assert.doesNotMatch(await q('#sd-line').textContent(), /上班|上課|還書/)
    assert.match(await q('#sd-foot').textContent(), /每週作息/)
    assert.match(await q('#sd-now').textContent(), /休息時段/)
    await shot('today', q('#sd-scroll'))
    await q('#sd-day [data-day=tomorrow]').click()
    await q('#sd-regen').click()
    await has(/按每週作息/)
    await q('#sd-sheet.on [data-k=regen]').click()
    await q('#sd-line').filter({ hasText: '自由活動' }).waitFor()
    const saved = await req(path)
    assert.deepEqual(saved.today, saved.tomorrow)
    assert.equal(saved.today[0].time, rest.wake)
    assert.equal(await p.evaluate(() => weekTest.calls), 0)
    await open()
    await pick(6)
    await body.getByRole('radio', { name: '沿用原作息' }).check()
    await click('preview')
    await seen('review')
    await has(/週六 → 沿用原作息/)
    await click('save')
    await seen('week')
    assert.deepEqual((await read()).slots, [rest, null, null, null, null, null, null])
    assert.deepEqual((await req(path)).today, saved.today)
    await exit()
    await reopen()
    assert.deepEqual((await read()).slots, [rest, null, null, null, null, null, null])
    assert.deepEqual((await req(path)).today, saved.today)
    console.log('✓ weekend pair, explicit replacement, independent removal, reload and no generation')
    return
  }
  if (mode === 'conflict') {
    await pick(1)
    await body.getByRole('radio', { name: '上課日' }).check()
    await edit('wake', study.wake)
    await edit('work', study.work)
    await edit('lunch', study.lunch)
    await edit('off', study.off)
    await edit('sleep', study.sleep)
    await click('preview')
    await seen('review')
    await has(/上課日/)
    await has(/忙碌/)
    await save(await control([1, 5], work))
    await click('save')
    await seen('conflict')
    await has(/工作日.*上課日/)
    await shot('conflict')
    assert.deepEqual((await read()).slots[1], work)
    await click('revise')
    await seen('edit')
    assert.equal(await body.locator('input[name=lunch]').inputValue(), study.lunch)
    await click('preview')
    await seen('review')
    await has(/將取代.*工作日/)
    await click('save')
    await seen('week')
    assert.deepEqual((await read()).slots, [null, study, null, null, null, work, null])
    await pick(6)
    await edit('lunch', '05:10')
    await click('preview')
    await seen('edit')
    await has(/請依序填寫/)
    await click('cancel')
    await seen('discard')
    await click('resume')
    assert.equal(await body.locator('input[name=lunch]').inputValue(), '05:10')
    await click('cancel')
    await click('discard')
    await seen('week')
    assert.deepEqual((await read()).slots, [null, study, null, null, null, work, null])
    await pick(1)
    await body.getByRole('checkbox', { name: '週一' }).uncheck()
    assert(await button('preview').isDisabled())
    await click('cancel')
    await click('discard')
    await exit()
    assert.equal(await raw(), old)
    console.log(
      '✓ two revisions, review with draft, save one slot, keep the other, validate order and discard',
    )
    return
  }
  if (mode === 'recovery') {
    await p.evaluate((path) => {
      const real = window.fetch.bind(window)
      weekTest.attempts = 0
      window.fetch = async (url, opts) => {
        if (url === path && opts?.method === 'PUT') {
          weekTest.attempts++
          if (weekTest.attempts === 1) weekTest.code = (await real(url, opts)).status
          throw TypeError('lost connection')
        }
        return real(url, opts)
      }
    }, api)
    await pick()
    await edit('wake', '08:45')
    await click('preview')
    await seen('review')
    await click('save')
    await seen('unknown')
    assert.equal(await p.evaluate(() => weekTest.code), 200)
    await shot('lost')
    await click('check')
    await seen('week')
    await has(/沒有再次送出/)
    assert.equal((await read()).slots[6].wake, '08:45')
    assert.equal(await p.evaluate(() => weekTest.attempts), 1)
    await pick()
    await edit('wake', '08:30')
    await click('preview')
    await seen('review')
    await click('save')
    await seen('unknown')
    await click('check')
    await seen('conflict')
    await has(/08:45.*08:30/)
    await click('latest')
    assert.equal((await read()).slots[6].wake, '08:45')
    assert.equal(await p.evaluate(() => weekTest.attempts), 2)
    assert.equal(await raw(), old)
    await exit()
    console.log('✓ lost response after commit and unsent change differ. Verification is read-only.')
    return
  }
  if (mode === 'access' || mode === 'recreate') {
    await pick(2)
    await click('preview')
    await seen('review')
    if (mode === 'recreate')
      await p.evaluate(
        (id) => YWVecMemApp.db.run('UPDATE characters SET created_at=created_at+1 WHERE id=?', id),
        id,
      )
    else
      await p.evaluate((id) => {
        const { db } = YWVecMemApp
        const data = JSON.parse(db.get('SELECT data FROM characters WHERE id=?', id).data)
        data.growth = { enabled: true, startRelation: 'stranger' }
        db.run('UPDATE characters SET data=? WHERE id=?', JSON.stringify(data), id)
      }, id)
    await click('save')
    await q('#sd-sheet').waitFor({ state: 'hidden' })
    assert(await q('#sd-week').isHidden())
    assert.doesNotMatch(await q('#sd-line').textContent(), /還書/)
    assert.equal(await p.evaluate((id) => YWVecMemApp.db.getSetting('life:week:v1:' + id, null), id), null)
    assert.equal(await raw(), old)
    console.log(
      '✓ Changed ' +
        (mode === 'access' ? 'access' : 'character incarnation') +
        ' before commit. Original day intact.',
    )
    return
  }
  throw Error('unknown mode')
}
try {
  await p.addInitScript(() => {
    if (window !== top) return
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => ({}), set() {} })
    sessionStorage.setItem('warmth.intro.session', '1')
    for (const [k, v] of Object.entries({
      'warmth.intro.v2': '1',
      'warmth.intro.seen': '1',
      'warmth.beta.welcome.v1': '1',
      'warmth.guide.offer.v1': '1',
      'warmth.create.auto': 'off',
      'warmth.ost': '{"on":false}',
      yowen_session: JSON.stringify({ id: 'u_weekly', login: 'local', nick: '測試' }),
    }))
      localStorage.setItem(k, v)
  })
  await p.goto(base + '/index.html?from=intro', { waitUntil: 'domcontentloaded' })
  await init(true)
  if (mode === 'api') await verify()
  else if (mode === 'once') await oneDay()
  else if (mode === 'race' || mode === 'account' || mode === 'onceRace') await race()
  else await interact()
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  srv.close()
}

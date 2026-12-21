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
async function race() {
  // Hold the existing generator at its provider boundary. Edit this week while
  // it is waiting, then let it complete successfully with a valid old result.
  const old = await raw(),
    patch = await control([6], study)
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
  assert.equal(newDay.sources.today, 'weekly')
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
  const f = p.frameLocator('iframe[src*="Schedule.html"]').last()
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
      // The avatar carousel scrolls independently. The standard switch expands
      // the touch target by four pixels on each side.
      return [el, ...el.querySelectorAll('label,p,fieldset,button,div,b,li,span')]
        .filter((x) => {
          const pad = x.matches('.wk-switch,.sd-row') ? 4 : 0
          return (
            x.clientWidth &&
            !x.closest('#sd-chars') &&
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
  assert((await body.textContent()).includes('夏晴（1）'))
  assert.equal(await q('#sd-chars [data-id=weekly_other]').getAttribute('aria-label'), '夏晴（2）')
  assert.match(await body.textContent(), /Asia\/Taipei/)
  await shot('week')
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
  else if (mode === 'race' || mode === 'account') await race()
  else await interact()
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  srv.close()
}

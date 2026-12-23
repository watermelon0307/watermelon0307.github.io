// Only ephemeral profiles on the loopback server, no remote account,
// external messages, paid calls or notification delivery.
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { withAngel } from './angel-fixture.mjs'
const src = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8')
const start = 'e.scheduler.start(5e3)'
assert.equal(src.split(start).length, 2)
const body = src.replace(start, 'void 0')
const mode = process.env.IMPACT_MODE || 'read',
  width = Number(process.env.IMPACT_WIDTH || 390)
const shots = process.env.IMPACT_SHOTS
const stage = (page) =>
  page.route('**/index.app.js*', (r) => r.fulfill({ contentType: 'text/javascript', body }))
await withAngel(
  async (p) => {
    p.setDefaultTimeout(14000)
    const seed = await p.evaluate(async () => {
      const app = YWVecMemApp,
        db = app.db
      const T = (sim.now = Date.parse('2027-01-11T06:00:00Z'))
      db.setSetting('social:roster', { off: [], npc: [] })
      for (const id of ['reader', 'guest']) {
        angelAdd(id, {
          likes: ['閱讀'],
          occupation: '學生',
          timezone: 'Asia/Taipei',
          privacyLock: { phone: false },
        })
        db.run(
          'UPDATE characters SET name=?,pinned=? WHERE id=?',
          id === 'reader' ? '夏晴' : '小禾',
          id === 'reader' ? 1 : 0,
          id,
        )
        await api('characters/' + id + '/state')
      }
      await api('an/tick', { syncOnly: true, sync: true })
      await api('an/cfg', { ai: false, freq: 'normal', participate: true })
      const club = await api('an/community', { name: '讀書會', topic: '閱讀', members: ['reader', 'guest'] })
      const url = 'characters/reader/schedule/week'
      const read = () => api(url)
      const rest = { kind: 'rest', wake: '08:00', lunch: '11:30', sleep: '22:30' }
      const study = {
        kind: 'study',
        work: '08:30',
        off: '16:30',
        wake: '07:00',
        lunch: '12:00',
        sleep: '22:00',
      }
      const change = async (choice, rule = study) => {
        const data = { ...choice, rule, revision: (await read()).revision }
        const { confirm } = await api(url + '/preview', data)
        return { ...data, confirm }
      }
      const save = (payload) => api(url, payload, 'PUT')
      const check = (payload) => api(url + '/activities', payload)
      const response = async (suffix, payload, method = 'POST') => {
        const r = await fetch('/api/' + url + suffix, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        return { status: r.status, result: await r.json() }
      }
      await save(await change({ days: [1, 2] }, rest))
      const post = async (hours, title, durationMin) =>
        (
          await api('an/post', {
            event: true,
            community: club.id,
            vis: 'public',
            title,
            text: 'PRIVATE_BODY 閱讀',
            startsAt: T + Math.round(hours * 36e5),
            durationMin,
          })
        ).event
      const next = await post(23.5, 'PRIVATE_NEXT', 90)
      const today = await post(0.5, 'PRIVATE_TODAY', 60)
      const plan = async () =>
        (await api('characters/reader/phone/calendar')).items.filter((x) => x.kind === 'social')
      const session = () =>
        JSON.stringify({
          events: db.all('SELECT * FROM an_events ORDER BY id'),
          rsvps: db.all('SELECT * FROM an_rsvp ORDER BY event,account'),
          posts: db.all('SELECT id FROM an_posts ORDER BY id'),
          agenda: db.all("SELECT date,ref,data FROM daily WHERE kind='schedule' ORDER BY date,ref"),
        })
      const preview = await change({ days: [1, 2] })
      window.impact = {
        url,
        read,
        change,
        check,
        save,
        study,
        rest,
        response,
        session,
        preview,
        next,
        today,
        plan,
        post,
        db,
        T,
      }
      return { accepted: (await plan()).map((x) => [x.time, x.state]), calls: sim.calls }
    })
    assert.deepEqual(seed.accepted.slice().sort(), [
      ['13:30', 'accepted'],
      ['14:30', 'accepted'],
    ])
    assert.equal(seed.calls, 0)
    if (mode === 'read') {
      const result = await p.evaluate(async () => {
        const { session, read, check, preview, db, change, save, rest, study, response, next } = impact
        await window.__yuwenLocal.flush()
        const count = () => db.get('SELECT total_changes() n').n
        const before = session(),
          rev = (await read()).revision,
          n = count()
        const events = await check(preview),
          delta = count() - n,
          same = (await read()).revision === rev
        const invalid = await response('/activities', { ...preview, days: [2] })
        const pollution = await response('/activities', { ...preview, title: 'anything' })
        const single = await change({ date: '2027-01-12' })
        const { checked, ...date } = await check(single)
        const switched = await response('', { ...single, checked: events.checked }, 'PUT')
        await save({ ...single, checked })
        const once = await check(await change({ days: [2] }))
        const undo = await change({ date: '2027-01-12' }, null)
        const clear = await check(undo)
        await save({ ...undo, checked: clear.checked })
        const nextWeek = await change({ days: [2] })
        const verified = await check(nextWeek)
        const unchanged = before === session()
        db.run('UPDATE an_events SET spread=2 WHERE id=?', next)
        const late = await response('', { ...nextWeek, checked: verified.checked }, 'PUT')
        const unmodified = (await read()).revision === nextWeek.revision
        const after = await check(nextWeek)
        return {
          delta,
          same,
          events,
          date,
          invalid,
          pollution,
          switched,
          once,
          clear,
          unchanged,
          late,
          unmodified,
          after,
          calls: sim.calls,
        }
      })
      const {
        delta,
        same,
        events,
        date,
        invalid,
        pollution,
        switched,
        once,
        clear,
        unchanged,
        late,
        unmodified,
        after,
        calls,
      } = result
      assert.deepEqual([delta, same, unchanged, calls], [0, true, true, 0])
      assert.doesNotMatch(JSON.stringify(result), /PRIVATE|guest|reader|an_ev|閱讀|讀書會|夏晴|小禾/)
      assert.deepEqual([events.first, events.last, events.sources], ['2027-01-11', '2027-02-07', ['club']])
      assert.deepEqual(
        events.items.map((x) => x.status),
        ['kept', 'new'],
      )
      assert.deepEqual(events.items[0].kept, ['stored'])
      assert.deepEqual(date.items, [
        {
          source: 'club',
          day: '2027-01-12',
          time: '13:30',
          until: '2027-01-12',
          endTime: '15:00',
          status: 'new',
          kept: [],
          clockChange: false,
          overlap: '13:30',
          overlapDay: '2027-01-12',
        },
      ])
      assert.deepEqual([invalid.status, pollution.status, switched.status], [409, 400, 412])
      assert.equal(once.items[0].status, 'kept')
      assert.deepEqual(once.items[0].kept, ['once'])
      assert.equal(clear.items[0].status, 'cleared')
      assert.deepEqual([late.status, unmodified, after.items.length], [412, true, 0])
      console.log(
        '✓ Read-only activity summary, protected dates, cleared clash and no write after stale confirmation',
      )
      return
    }
    if (mode === 'restricted') {
      const report = await p.evaluate(async () => {
        const { session, read, check, preview, db, response, T } = impact
        const old = session()
        const pre = await check(preview)
        const locked = () => response('/activities', preview)
        const protect = (flag) => api('characters/reader', { data: { privacyLock: { phone: flag } } }, 'PUT')
        await protect(true)
        const lock = await locked()
        db.setSetting('privacy:reader:phone', { until: T + 60e3 })
        const loan = await locked()
        const save = await response('', { ...preview, checked: pre.checked }, 'PUT')
        const regular = await read()
        await protect(false)
        const clear = await check(preview)
        await api('an/cfg', { participate: false })
        const off = await locked()
        const prior = localStorage.getItem('yowen_session')
        let stale
        try {
          localStorage.setItem('yowen_session', JSON.stringify({ id: 'different', login: 'local' }))
          stale = await locked()
        } finally {
          localStorage.setItem('yowen_session', prior)
        }
        return {
          lock,
          loan,
          save,
          off,
          stale,
          clear: clear.items.length,
          revision: regular.revision === preview.revision,
          unchanged: session() === old,
          calls: sim.calls,
        }
      })
      const { lock, loan, save, off, stale, clear, revision, unchanged, calls } = report
      for (const item of [lock, loan, save, off, stale]) {
        assert.ok(item.status >= 400, JSON.stringify(item))
        assert.deepEqual(Object.keys(item.result), ['error'])
        assert.doesNotMatch(item.result.error, /PRIVATE|13:30|14:30|guest|reader|club|world/)
      }
      assert.deepEqual([clear, revision, unchanged, calls], [2, true, true, 0])
      console.log('✓ No access for a locked phone, temporary loan, disabled participation or another account')
      return
    }
    const view = p
      .frameLocator('iframe[src*="Main.dc.html"]')
      .last()
      .frameLocator('.wos-nest.on iframe')
    const loc = (s) => view.locator(s)
    const root = loc('#sd-sheet-b')
    const act = (k) => root.locator('[data-week-action="' + k + '"]')
    const click = (k) => act(k).click()
    const btn = async (k, name) => {
      await click(k)
      await see(name)
    }
    const see = async (k) => {
      try {
        await loc('[data-week-stage="' + k + '"]').waitFor({ timeout: 7000 })
      } catch (e) {
        console.error(k, await root.innerText().catch(() => ''))
        throw e
      }
    }
    const edit = (k, v) => root.locator('input[name="' + k + '"]').fill(v)
    const has = async (re) => assert.match(await root.innerText(), re)
    const no = async (re) => assert.doesNotMatch(await root.innerText(), re)
    const snap = async (name) => {
      if (['study', 'review', 'edit'].includes(name))
        await root.evaluate((el) => (el.scrollTop = el.scrollHeight))
      const sizes = await root.evaluate(async (el) => {
        await document.fonts.ready
        await Promise.allSettled(
          document
            .getAnimations()
            .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming?.().endTime < 1500)
            .map((a) => a.finished),
        )
        return [el, ...el.querySelectorAll('button,time,small,li,b')]
          .filter((x) => x.offsetWidth && x.scrollWidth > x.clientWidth + 3 && x.clientWidth > 0)
          .map((n) => [n.localName, n.className, n.scrollWidth, n.clientWidth])
      })
      assert.deepEqual(sizes, [])
      await no(/PRIVATE|guest|reader|undefined|NaN|閱讀|讀書會|小禾/)
      if (shots) {
        mkdirSync(shots, { recursive: true })
        await p.screenshot({
          path: shots + '/' + mode + '-' + width + '-' + name + '.png',
          animations: 'disabled',
          scale: 'css',
        })
      }
    }
    const initial = await p.evaluate(() => {
      const { db, session } = impact
      db.run(
        "UPDATE daily SET data=replace(replace(data,' PRIVATE_ACTIVITY',''),'PRIVATE_PLACE','家裡') WHERE ref='reader' AND kind='schedule'",
      )
      const old = session()
      sessionStorage.setItem('warmth.schedule.char', 'reader')
      WarmthOS.nav('Schedule.html', {})
      return old
    })
    await loc('#sd-week').click()
    await see('week')
    const frame = p.frames().find((f) => f.url().includes('/Schedule.html'))
    await frame.evaluate(() => {
      const api = WOS.api,
        ctl = (window.activityTest = { checks: 0, writes: 0, hold: false, fail: false, lose: false })
      WOS.api = async (path, info) => {
        if (path.endsWith('/schedule/week/activities')) {
          ctl.checks++
          if (ctl.fail) throw Error('read interrupted')
          const value = await api(path, info)
          if (ctl.hold)
            await new Promise((resolve) => {
              ctl.release = resolve
            })
          return value
        }
        if (path.endsWith('/schedule/week') && info?.method === 'PUT') {
          ctl.writes++
          const value = await api(path, info)
          if (ctl.lose) throw Error('response lost')
          return value
        }
        return api(path, info)
      }
    })
    const counts = () => frame.evaluate(() => [activityTest.checks, activityTest.writes])
    const unchanged = async () => assert.equal(await p.evaluate(() => impact.session()), initial)
    const normal = async () => {
      await btn('day-2', 'edit')
      await root.getByRole('radio', { name: '上課日' }).check()
      await edit('work', '08:30')
      await edit('lunch', '12:00')
      await edit('off', '16:30')
      await root.getByRole('checkbox', { name: '週一' }).check()
      await snap('study')
      await btn('preview', 'review')
      await act('activities').scrollIntoViewIfNeeded()
      await snap('review')
      assert.deepEqual(await counts(), [0, 0])
    }
    if (mode === 'normal' || mode === 'offline') {
      if (mode === 'offline') {
        await p.context().setOffline(true)
        assert.equal(await p.evaluate(() => navigator.onLine), false)
      }
      await normal()
      await btn('activities', 'activities')
      await has(/新增衝突 1 場/)
      await has(/13:30 起重疊/)
      await has(/已有行程/)
      await snap('impact')
      await unchanged()
      await btn('modify', 'edit')
      await edit('off', '13:15')
      await snap('edit')
      await btn('preview', 'review')
      await btn('activities', 'activities')
      await has(/新增衝突 0 場/)
      await snap('together')
      await btn('save-checked', 'week')
      await has(/已儲存/)
      await snap('saved')
      assert.equal((await p.evaluate(() => impact.read())).slots[2].off, '13:15')
      assert.deepEqual(await counts(), [2, 1])
      await unchanged()
      assert.equal(await p.evaluate(() => sim.calls), 0)
      if (mode === 'offline') assert.equal(await p.evaluate(() => navigator.onLine), false)
      console.log(
        '✓ Opt-in comparison, return to edit, remove conflict and save without changing the agenda, responding or contacting any provider',
      )
      return
    }
    if (mode === 'cancel' || mode === 'revoke') {
      await normal()
      await frame.evaluate(() => {
        activityTest.hold = true
      })
      await btn('activities', 'checking')
      await frame.waitForFunction(() => !!activityTest.release)
      if (mode === 'cancel') await click('cancel-check')
      else await p.evaluate(() => api('characters/reader', { data: { privacyLock: { phone: true } } }, 'PUT'))
      await see('review')
      await frame.evaluate(async () => {
        activityTest.hold = false
        activityTest.release()
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      })
      await see('review')
      await no(/13:30|14:30|新增衝突/)
      if (mode === 'revoke') {
        await btn('activities', 'activityError')
        await has(/臨時借閱/)
        await snap('guard')
        await btn('to-review', 'review')
        await btn('save', 'week')
        assert.deepEqual(await counts(), [2, 1])
      } else {
        await btn('activities', 'activities')
        await frame.evaluate(() => document.dispatchEvent(new Event('wos:covered')))
        await see('review')
        await no(/13:30|14:30|新增衝突/)
        await frame.evaluate(() => document.dispatchEvent(new Event('wos:uncovered')))
        await btn('activities', 'activities')
        await p.evaluate(() => api('an/cfg', { participate: false }))
        await see('review')
        await no(/13:30|14:30|新增衝突/)
        await snap('hidden')
        assert.deepEqual(await counts(), [3, 0])
      }
      await unchanged()
      console.log('✓ Withdrew pending and visible access, rejected a late result, preserved the draft')
      return
    }
    if (mode === 'stale' || mode === 'lost') {
      await btn('once', 'dates')
      await btn('date-2027-01-12', 'edit')
      await root.getByRole('radio', { name: '上課日' }).check()
      await edit('lunch', '12:00')
      await edit('off', '16:15')
      await btn('preview', 'review')
      await frame.evaluate(() => {
        activityTest.fail = true
      })
      await btn('activities', 'activityError')
      await frame.evaluate(() => {
        activityTest.fail = false
      })
      await btn('retry-activities', 'activities')
      await snap('one')
      await has(/新增衝突 1 場/)
      await no(/14:30|未來四週/)
      if (mode === 'stale') {
        await p.evaluate(() => impact.db.run('UPDATE an_events SET spread=2 WHERE id=?', impact.next))
        await btn('save-checked', 'edit')
        await has(/沒有儲存/)
        assert.deepEqual((await p.evaluate(() => impact.read())).once, {})
        assert.equal(await root.locator('[name=off]').inputValue(), '16:15')
        await btn('preview', 'review')
        await btn('activities', 'activities')
        await has(/沒有可比對/)
        await snap('gone')
      } else {
        await frame.evaluate(() => {
          activityTest.lose = true
        })
        await btn('save-checked', 'unknown')
        await btn('check', 'dates')
        await has(/沒有再次送出/)
        assert.equal((await p.evaluate(() => impact.read())).once['2027-01-12'].off, '16:15')
        await unchanged()
      }
      assert.deepEqual(await counts(), [mode === 'lost' ? 2 : 3, 1])
      console.log(
        '✓ Explicit activity retry and a scoped single-day save with stale proof or loss of receipt',
      )
      return
    }
    throw Error('Unknown test mode: ' + mode)
  },
  { width, height: width === 320 ? 653 : 844 },
  stage,
  { timezoneId: 'Asia/Taipei', mobileTouch: width < 800 },
)

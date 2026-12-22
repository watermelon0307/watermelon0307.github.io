// Consent boundaries across the actual Flow window, SQLite calendar and
// per-identity IndexedDB. The artificial network delay does not replace
// the local export implementation or produce an answer.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'
import { flowCalendar } from './flow-calendar.mjs'
import { readFile } from 'node:fs/promises'

await withAngel(
  async (page) => {
    page.setDefaultTimeout(14000)
    const { frame, id, step, seed } = await flowCalendar(page)
    const modal = frame.locator('#modal[open]')
    const btn = (action, scope = modal) => scope.locator('[data-action="' + action + '"]:visible').first()
    const approval = btn('approve')
    const list = modal.locator('.ic-list')
    const read = modal.locator('[data-read-week]')
    const state = (id, status) =>
      frame.evaluate(
        async ([id, status]) => {
          const { db } = await import('./flow/browser.mjs')
          const end = performance.now() + 11000
          for (;;) {
            const run = await db.get('runs', id)
            if (run?.status === status) return run
            if (performance.now() >= end)
              throw Error('expected ' + status + ', got ' + run?.status + ' ' + run?.error)
            await new Promise((r) => requestAnimationFrame(r))
          }
        },
        [id, status],
      )
    const launches = () => page.evaluate(() => calRequests.filter((r) => r[1] === 'file').length)
    const logs = []
    page.on('download', (d) => logs.push(d.suggestedFilename()))
    const [file] = await Promise.all([page.waitForEvent('download'), btn('exportReceipt').click()])
    const report = JSON.parse(await readFile(await file.path(), 'utf8'))
    assert.equal(report.history.find((h) => h.action === 'approve').selectedEvents, 1)
    assert.doesNotMatch(JSON.stringify(report), /VCALENDAR|畫紙|歸還|UID|warmth.ics|備註|教室/)
    await frame.evaluate(async (id) => {
      const { local } = await import('./flow/browser.mjs')
      const run = await local.get('runs', id)
      await local.remove('runs', id)
      await local.start(run.flow, run.version, '', 'next')
    }, id)
    await btn('calendarResult').click()
    await modal.locator('#notice', { hasText: '找不到' }).waitFor()
    assert.equal(logs.filter((s) => s.endsWith('.ics')).length, 0)
    await state('next', 'WaitingApproval')
    await btn('tasks').click()
    await modal.locator('[data-action=review][data-id=next]').click()
    await read.click()
    await list.getByText(seed.title).click()
    assert(await approval.isEnabled())
    const change = async (on) => {
      assert(await page.evaluate((on) => WMCP.setPerm('read', on), on))
    }
    await change(false)
    await modal.locator('#reviewAgain:visible').waitFor()
    assert(await approval.isDisabled())
    assert.doesNotMatch(await modal.innerText(), /畫紙|歸還/)
    await change(true)
    await btn('review').click()
    await read.click()
    await list.getByText(seed.title).click()
    await frame.evaluate(async (step) => {
      const { local } = await import('./flow/browser.mjs')
      await local.review('next', step)
    }, step)
    await approval.click()
    await modal.locator('#reviewAgain:visible').waitFor()
    assert.equal(await list.count(), 0)
    assert.equal(await launches(), 1)
    await btn('review').click()
    await read.click()
    await list.getByText(seed.title).click()
    const amended = await page.evaluate(async (seed) => {
      sim.now += 1000
      return await api('todos/' + seed.id, { title: '書籤跟色鉛筆', revision: seed.revision }, 'PUT')
    }, seed)
    await approval.click()
    const failure = await state('next', 'Failed')
    assert.match(failure.error, /重試並重新選擇/)
    assert.doesNotMatch(JSON.stringify(failure), /色鉛筆|畫紙|歸還|VCALENDAR/)
    assert.equal(await launches(), 2)
    await frame.evaluate(async () => {
      const { local } = await import('./flow/browser.mjs')
      await local.control('next', 'retry')
    })
    await state('next', 'WaitingApproval')
    await modal.locator('[data-action=tasks]:visible').first().click()
    await modal.locator('[data-action=review][data-id=next]').click()
    await read.click()
    await list.getByText(amended.title).waitFor()
    assert(await approval.isDisabled())
    await list.getByText(amended.title).click()
    await btn('cancel').click()
    const cancelled = await state('next', 'Cancelled')
    assert.equal(await launches(), 2)
    assert(!cancelled.steps[step].grant && !cancelled.steps[step].review)
    assert.doesNotMatch(JSON.stringify(cancelled), /色鉛筆|畫紙|歸還|VCALENDAR/)
    await page.evaluate(() => {
      const send = window.fetch
      window.fetch = async (...args) => {
        const response = await send(...args)
        if (args[0] === '/api/life/calendar/export' && JSON.parse(args[1].body).action === 'file') {
          await new Promise((resolve) => (window.continueFile = resolve))
        }
        return response
      }
    })
    await frame.evaluate(async () => {
      const { local } = await import('./flow/browser.mjs')
      const run = await local.get('runs', 'next')
      await local.start(run.flow, run.version, '', 'delayed')
    })
    await state('delayed', 'WaitingApproval')
    await btn('tasks').click()
    await modal.locator('[data-action=review][data-id=delayed]').click()
    await read.click()
    await list.getByText(amended.title).click()
    await approval.click()
    await page.waitForFunction(() => typeof window.continueFile === 'function')
    await frame.evaluate(async () => {
      const { db } = await import('./flow/browser.mjs')
      const { Runtime } = await import('./flow/runtime.mjs')
      const other = new Runtime(db, {})
      await other.control('delayed', 'pause')
      await other.control('delayed', 'resume')
    })
    await page.evaluate(() => window.continueFile())
    const waiting = await state('delayed', 'WaitingApproval')
    assert(!waiting.steps[step].grant && !waiting.steps[step].review)
    assert.equal(await launches(), 3)
    assert.doesNotMatch(JSON.stringify(waiting), /色鉛筆|畫紙|歸還|VCALENDAR/)
    console.log(
      '✓ Another runtime paused and resumed while the export was pending. No data committed, review required again.',
    )
    assert.equal(await page.evaluate(() => sim.calls), 0)
    console.log(
      '✓ Revocation, supersession, erased receipt, stale event, retry without grant and refusal verified on device Flow.',
    )
  },
  { width: 375, height: 725 },
  undefined,
  { mobileTouch: true, timezoneId: 'Asia/Taipei' },
)

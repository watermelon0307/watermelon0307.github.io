// Exercise the actual published Flow template. No external host or model.
import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export async function flowCalendar(page, { offline = false } = {}) {
  const dest = process.env.FLOW_CAL_SHOTS
  if (dest) await mkdir(dest, { recursive: true })
  const shot = async (name) => {
    if (dest) await page.screenshot({ path: join(dest, name + '.png'), animations: 'disabled', scale: 'css' })
  }
  await page.waitForFunction(() => !document.querySelector('.wos-moving,.wos-slash'))
  await page.evaluate(() => {
    if (WarmthOS.depth) WarmthOS.home()
  })
  await page.waitForFunction(() => !WarmthOS.depth && !document.querySelector('.wos-moving,.wos-slash'))
  const seed = await page.evaluate(async () => {
    const t = new Date()
    t.setHours(19, 15, 0, 0)
    const chosen = await api('todos', {
      title: '帶畫紙到社團教室',
      note: '不給工作流的便條',
      due: t.getTime(),
    })
    t.setHours(17, 30, 0, 0)
    await api('todos', { title: '歸還圖書館的詩集', note: '留在工作空間', due: t.getTime() })
    window.calRequests = []
    const send = window.fetch
    window.fetch = async (...a) => {
      if (typeof a[0] === 'string' && /\/api\/(?:life\/calendar\/export|calendar\.ics)/.test(a[0])) {
        const packet = JSON.parse(a[1]?.body || '{}')
        calRequests.push([a[0].split('?')[0], packet.action, packet.keys?.length || 0])
      }
      return await send(...a)
    }
    WarmthOS.nav('Flow.html#tasks')
    return chosen
  })
  const root = page.locator('.wos-win.top.ready[data-page=Flow] iframe')
  const frame = await (await root.elementHandle({ timeout: 20000 })).contentFrame()
  const modal = frame.locator('#modal[open]')
  const button = (label, scope = modal) => scope.locator('[data-action="' + label + '"]:visible').first()
  const read = () => page.evaluate(() => calRequests)
  const runState = async (target) => {
    const state = await frame.evaluate(async (target) => {
      const { db } = await import('./flow/browser.mjs')
      const end = performance.now() + 15000
      for (;;) {
        const run = (await db.list('runs')).find((r) => r.name === '行程備份' && !r.erased)
        if (run?.status === target || run?.status === 'Failed' || performance.now() >= end) return run
        await new Promise((ok) => requestAnimationFrame(ok))
      }
    }, target)
    assert.equal(state?.status, target, state?.error || JSON.stringify(state?.status))
    return state
  }
  try {
    await button('calendarBackup').waitFor()
    await shot('start')
    await button('calendarBackup').click()
    await modal.getByRole('heading', { name: '行程備份', exact: true }).waitFor()
    await shot('template')
    await button('template').click()
    await frame.waitForFunction(() => document.getElementById('name').value === '行程備份')
    await button('publish', frame).click()
    await frame.locator('#saved', { hasText: '已發布 v1' }).waitFor()
    await button('run', frame).click()
    await button('launch').waitFor()
    await shot('run')
    await button('launch').click()
    const pending = await runState('WaitingApproval')
    const step = Object.keys(pending.steps).find((k) => pending.steps[k].status === 'WaitingApproval')
    assert(step)
    assert.deepEqual(await read(), [])
    await button('review', frame).click()
    const list = modal.locator('.ic-list')
    const submit = button('approve')
    const fetchWeek = modal.locator('[data-read-week]')
    await fetchWeek.waitFor()
    await shot('approval')
    assert(await submit.isDisabled())
    assert.deepEqual(await read(), [])
    await fetchWeek.click()
    await list.waitFor()
    assert.equal(await list.locator('input:checked').count(), 0)
    assert(await submit.isDisabled())
    const title = list.getByText(seed.title, { exact: true })
    await title.click()
    assert(await submit.isEnabled())
    assert.deepEqual(await read(), [['/api/life/calendar/export', 'preview', 0]])
    assert.doesNotMatch(await modal.innerText(), /不給工作流|留在工作空間/)
    const before = await runState('WaitingApproval')
    assert.doesNotMatch(JSON.stringify(before), /歸還圖書館|帶畫紙|工作空間|不給工作流/)
    assert(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await shot('choices')
    await submit.click()
    const done = await runState('Completed')
    assert.equal(done.cost, 0)
    assert.equal(done.usage.toolCalls, 1)
    assert.equal(done.history.find((h) => h.node === step && h.action === 'approve')?.selectedEvents, 1)
    assert(!done.steps[step].grant && !done.steps[step].review)
    assert.doesNotMatch(
      JSON.stringify(done),
      /歸還圖書館|不給工作流|留在工作空間|calendar_token|\/api\/calendar\.ics/,
    )
    const file = done.steps[step].output
    assert.match(file, /SUMMARY:帶畫紙到社團教室/)
    assert.doesNotMatch(file, /DESCRIPTION|VALARM|ATTENDEE|ORGANIZER/)
    assert.equal(file.match(/^BEGIN:VEVENT$/gm).length, 1)
    assert(
      file.includes(
        'DTSTART:' + new Date(seed.dueAt).toISOString().replace(/[-:]/g, '').replace('.000Z', 'Z'),
      ),
    )
    assert.deepEqual(await read(), [
      ['/api/life/calendar/export', 'preview', 0],
      ['/api/life/calendar/export', 'file', 1],
    ])
    assert.equal(await page.evaluate(() => sim.calls), 0)
    await modal.waitFor({ state: 'hidden' })
    await button('more', frame).click()
    await button('tasks').click()
    await modal.locator('[data-action=taskReceipt][data-id="' + done.id + '"]').click()
    await button('calendarResult').waitFor()
    await modal
      .getByText(/已選 1 件行程/)
      .first()
      .waitFor({ state: 'attached' })
    const text = await modal.textContent()
    assert.doesNotMatch(text, /歸還圖書館|帶畫紙|不給工作流|留在工作空間/)
    await shot('receipt')
    const [download] = await Promise.all([page.waitForEvent('download'), button('calendarResult').click()])
    assert.equal(download.suggestedFilename(), 'warmth.ics')
    assert.equal(await download.failure(), null)
    const actual = await readFile(await download.path(), 'utf8')
    assert.equal(actual, file)
    if (dest) await writeFile(join(dest, 'flow.ics'), actual)
    assert.equal(await page.evaluate(() => navigator.onLine), !offline)
    console.log(
      '✓ Flow Studio calendar template publishes and waits. Preview stays out of the log, only selected .ics downloaded, zero model calls.',
    )
    return { frame, id: done.id, step, seed, file }
  } catch (e) {
    await shot('failure')
    console.error((await frame.locator('body').innerText()).split('\n').slice(-22).join(' | ').slice(-510))
    throw e
  }
}

export async function reopenCalendar(page, { id, file, seed }) {
  await page.waitForFunction(() => !document.querySelector('.wos-moving,.wos-slash'))
  await page.evaluate(() => WarmthOS.nav('Flow.html#tasks'))
  const top = page.locator('.wos-win.top.ready[data-page=Flow] iframe')
  const frame = await (await top.elementHandle({ timeout: 20000 })).contentFrame()
  const modal = frame.locator('#modal[open]')
  const receipt = modal.locator('[data-action=taskReceipt][data-id="' + id + '"]')
  await receipt.click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    modal.locator('[data-action=calendarResult]').click(),
  ])
  assert.equal(await download.failure(), null)
  assert.equal(await readFile(await download.path(), 'utf8'), file)
  const clear = modal.locator('[data-action=eraseCalendarRun]')
  const confirm = async (accept) => {
    let msg
    page.once('dialog', async (dialog) => {
      msg = dialog.message()
      await (accept ? dialog.accept() : dialog.dismiss())
    })
    await clear.click()
    await frame.waitForTimeout(50)
    assert.match(msg, /原始行事曆和已下載的檔案會保留/)
  }
  await confirm(false)
  assert(await clear.isVisible())
  await confirm(true)
  await modal.locator('#taskScreen[aria-busy=false]').waitFor()
  assert.equal(await receipt.count(), 0)
  const result = await frame.evaluate(async (id) => {
    const { db } = await import('./flow/browser.mjs')
    return db.get('runs', id)
  }, id)
  assert.deepEqual(result, { id, erased: true })
  assert(
    await page.evaluate(async (seed) => {
      const r = await fetch('/api/todos')
      return (await r.json()).todos?.some(
        (t) => t.id === seed.id && t.title === seed.title && t.note === seed.note,
      )
    }, seed),
  )
  console.log(
    '✓ After cold start .ics still matches byte for byte. Dismiss keeps the run, clear keeps the original task.',
  )
}

// Only the two local writes and the following read are fault-injected.
// Use two authenticated loopback browsers and the actual versioned cloud API.
import { createAccount, withDevices } from './live-devices.mjs'
import assert from 'node:assert/strict'

const who = await createAccount()
const original = {
  id: 'story',
  title: '窗外的花',
  blocks: [{ id: 'frag', t: 'p', v: '一束藍色的花。' }],
  del: 0,
  arch: false,
  lock: false,
}
const book = { v: 2, notes: [original], folders: [], tags: [], tpls: [] }
const enable = (d) =>
  d.page.evaluate(async () => {
    await YWCloud.enable()
    return YWCloud.status().state
  })
const count = (d) => d.requests.filter((r) => r.path.includes('warmth_save_commit')).length
await withDevices(async (open) => {
  const source = await open(who.first)
  await source.page.evaluate((book) => localStorage.setItem('warmth.notes', JSON.stringify(book)), book)
  // First-start preferences can change while the initial upload is in
  // flight. Wait for the service's own follow-up sync, then freeze the source.
  const started = await enable(source)
  assert(['idle', 'pending'].includes(started))
  await source.page.waitForFunction(
    () => {
      const s = YWCloud.status()
      return s.state === 'idle' && s.cloud?.rev >= 1
    },
    null,
    { timeout: 36000 },
  )
  assert(count(source) >= 1)
  await source.page.evaluate(() => YWCloud.disable())
  const target = await open(await who.signIn(), { name: '另一台' })
  const page = target.page
  const box = page.locator('#ywcm')
  const alert = box.getByRole('alert')
  const step = (k) => box.locator('[data-do="' + k + '"]').click()
  const info = () =>
    page.evaluate(() => ({
      book: JSON.parse(localStorage.getItem('warmth.notes')),
      hold: !!localStorage.getItem('warmth.cloud.review'),
      failed: window.testNotesFailure?.failed || 0,
    }))
  const prepare = async () => {
    await box.getByRole('checkbox').check()
    await step('review')
    await box.locator('[data-do=add]').waitFor()
  }
  assert.equal(await enable(target), 'wait')
  const empty = { book: null, hold: false, failed: 0 }
  assert.deepEqual(await info(), empty)
  await target.click('compare-notes')
  await prepare()
  // A change from another window should invalidate the visible preview
  // immediately, even if the user never presses Add.
  const other = await page.context().newPage()
  await other.goto(target.front + '/docs/warmth-tasks.html')
  await other.evaluate((v) => localStorage.setItem('warmth.notes', JSON.stringify(v)), {
    ...book,
    notes: [{ ...original, lock: true }],
  })
  await alert.waitFor()
  assert.match(await alert.innerText(), /已變更/)
  assert.doesNotMatch(await box.innerText(), /窗外的花/)
  assert.equal((await info()).book.notes[0].lock, true)
  await step('retry')
  await box.locator('#ywcm-count').waitFor({ state: 'attached' })
  assert.equal(await box.locator('article').count(), 0)
  await step('back')
  await other.evaluate(() => localStorage.removeItem('warmth.notes'))
  await other.close()
  await target.click('compare-notes')
  await prepare()
  await page.evaluate(() => {
    const p = Storage.prototype
    const get = p.getItem,
      set = p.setItem
    const fault = (window.testNotesFailure = { mode: 'hold', failed: 0, read: false })
    p.setItem = function (key, v) {
      if (this === localStorage && key === (fault.mode === 'hold' ? 'warmth.cloud.review' : 'warmth.notes')) {
        if (fault.mode === 'after') fault.read = true
        else if (fault.mode) {
          fault.failed++
          throw new DOMException('No space', 'QuotaExceededError')
        }
      }
      return set.call(this, key, v)
    }
    p.getItem = function (key) {
      if (this === localStorage && key === 'warmth.notes' && fault.read) {
        fault.read = false
        fault.failed++
        throw new Error('Read failed after writing')
      }
      return get.call(this, key)
    }
  })
  for (const [mode, failed] of [
    ['hold', 1],
    ['book', 2],
    ['after', 3],
  ]) {
    await page.evaluate((mode) => {
      window.testNotesFailure.mode = mode
    }, mode)
    await step('add')
    await alert.waitFor()
    assert.equal(count(target), 0)
    if (mode === 'after') {
      assert.match(await alert.innerText(), /寫入後未能確認/)
      assert.equal(await box.locator('[data-do=retry],[data-do=visit]').count(), 0)
      const final = await info()
      assert.equal(final.failed, failed)
      assert(final.hold)
      assert.equal(final.book.notes.length, 1)
      assert.equal(final.book.notes[0].title, original.title)
    } else {
      assert.match(await alert.innerText(), /空間不足/)
      assert.deepEqual(await info(), { ...empty, failed })
      await step('retry')
      await prepare()
    }
  }
  await step('back')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await target.ready()
  await page.waitForFunction(() => YWCloud.status().state === 'wait')
  await target.click('compare-notes')
  await box.locator('#ywcm-count').waitFor({ state: 'attached' })
  assert.equal(await box.locator('article').count(), 0)
  assert.equal((await info()).book.notes.length, 1)
  assert((await info()).hold)
  assert.equal(count(target), 0)
  console.log(
    '✓ Stale cross-tab preview cleared, no writes on quota exhaustion, no replay or resume on failed readback.',
  )
})

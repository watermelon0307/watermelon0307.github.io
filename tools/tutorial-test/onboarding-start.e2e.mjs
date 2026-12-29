// Exercise the real standalone lesson, including a stuck import and a re-entry
// after partial progress. No real account, service worker or external requests.
import assert from 'node:assert/strict'
import { localBrowser } from '../check/browser-fixture.mjs'

let unblock
const parked = new Promise((resolve) => { unblock = resolve })
const json = []
let mode = 'hold'
const { page, browser, base, srv } = await localBrowser({ width: 390, height: 844 }, [], {
  mobileTouch: true,
  async serve(req, res, file) {
    if (file.startsWith('os/onboarding/') && file.endsWith('.json')) json.push(file.split('/').pop())
    if (file === 'os/onboarding/app.mjs') {
      if (mode === 'hold') await parked
      if (mode === 'reject') {
        res.writeHead(503, { 'cache-control': 'no-store' }).end()
        return true
      }
    }
  },
})
const url = base + '/os/Onboarding.dc.html'
const prompt = page.locator('#lesson-retry')
const step = n => page.locator('#guide .mini[data-step="' + n + '"]').waitFor()
const errors = []
page.on('pageerror', err => errors.push(err.name))
try {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    if (window !== top) return
    if (!localStorage.getItem('warmth.lang')) localStorage.setItem('warmth.lang', 'ja')
    // Pause the opening on its first frame. The Send button must still be
    // usable, and the first input must cancel only the opening tracks.
    window.opening = []
    const start = Element.prototype.animate
    Element.prototype.animate = function (...args) {
      const a = start.apply(this, args)
      if (this.matches('.brand, .launch-glow, .mini-stage, .mini-foot') &&
          document.querySelector('.mini[data-step="0"]') && !window.sent) {
        a.pause()
        window.opening.push(a)
      }
      return a
    }
  })
  await page.goto(url, { waitUntil: 'commit' })
  await prompt.waitFor({ timeout: 20000 })
  assert.deepEqual(json.sort(), ['ja.json', 'scripts.json'])
  assert.equal(await prompt.locator('button').textContent(), '再試行')
  const pending = await page.evaluate(() => ({
    cursor: localStorage.getItem('warmth.local.guide.progress'),
    reload: performance.getEntriesByType('navigation')[0]?.type,
  }))
  assert.equal(pending.cursor, null)
  assert.notEqual(pending.reload, 'reload')
  mode = 'normal'
  unblock()
  await step(0)
  await prompt.waitFor({ state: 'detached' })
  assert.deepEqual(json.sort(), ['ja.json', 'scripts.json'])
  assert.equal(await page.locator('html').getAttribute('lang'), 'ja')
  assert.ok(await page.evaluate(() => window.opening.length >= 3))
  await page.evaluate(() => { window.sent = true })
  await page.locator('[data-mini=send]').click()
  await step(1)
  assert.ok(await page.evaluate(() => window.opening.every(a => a.playState === 'idle')))
  assert.deepEqual(errors, [])
  console.log('PASS concurrent single-use local scripts and selected language, slow boot recovery, immediate first Send')

  const read = () => page.evaluate(() => localStorage.getItem('warmth.local.guide.progress'))
  const saved = await read()
  assert.equal(JSON.parse(saved).current.step, 1)
  mode = 'reject'
  await page.reload({ waitUntil: 'commit' })
  await prompt.waitFor()
  assert.equal(await read(), saved)
  mode = 'normal'
  await page.locator('#lesson-retry button').click()
  await step(1)
  assert.equal(JSON.parse(await read()).current.step, 1)
  assert.equal(await prompt.count(), 0)
  console.log('PASS a failed module can be retried from step 2 without resetting the lesson')
} finally {
  unblock()
  await browser.close()
  srv.close()
}

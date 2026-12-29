// Exercise the compositor paths separately from the no-motion, offline suite.
import assert from 'node:assert/strict'
import { localBrowser } from '../check/browser-fixture.mjs'
import { historyKey, prefsKey } from '../../os/onboarding/engine.mjs'
const { page, browser, context, srv, base } = await localBrowser({ width: 390, height: 844 }, [], {
  mobileTouch: true,
})
const errors = [],
  requests = []
page.on('pageerror', (e) => errors.push(e.message))
context.on('request', (r) => requests.push([r.method(), r.url()]))
const action = (id) => page.locator('[data-do="' + id + '"]:visible').first()
const tap = async (...ids) => {
  for (const id of ids) await action(id).click()
}
const view = (id) => page.locator('body[data-screen="' + id + '"]').waitFor()
const state = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), historyKey)
const step = () => page.locator('.rail').getAttribute('aria-valuenow')
const frame = () =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))))
const waitSettle = () =>
  page.waitForFunction(() => {
    const el = document.querySelector('.slide[aria-hidden=false]')
    return (
      el?.style.opacity === '1' &&
      el?.style.visibility === 'visible' &&
      !el.parentNode.hasAttribute('aria-busy')
    )
  })
const slideCount = () => page.locator('.slide').count()
// Trace real animations rather than counting only the tracks still running
// when the browser process returns to the test runner on slow devices.
await page.addInitScript(() => {
  const animate = Element.prototype.animate
  window.tracks = []
  Element.prototype.animate = function (...args) {
    const track = animate.apply(this, args)
    window.tracks.push({ target: this.className, duration: track.effect.getTiming().duration })
    return track
  }
})
const launch = () =>
  page.evaluate(() => window.tracks.filter((row) => row.target === 'brand').map((row) => row.duration))
try {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(base + '/os/Onboarding.dc.html#welcome')
  await view('welcome')
  assert.ok((await launch()).includes(800))
  await page.reload()
  await view('welcome')
  assert.deepEqual(await launch(), [])
  await tap('lang')
  assert.ok(await page.evaluate(() => window.tracks.some((t) => t.duration === 400)))
  await page.keyboard.press('Escape')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await tap('setup', 'tour')
  await waitSettle()
  await page.locator('.departing').waitFor({ state: 'detached' })
  const box = await page.locator('.slides').boundingBox()
  const y = box.y + box.height / 2,
    x = box.x + box.width / 2,
    dx = box.width * 0.38
  // At the first edge the tile follows the pointer with resistance and the
  // progress stays in bounds. No swipe may skip or finish the last page.
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y, { steps: 6 })
  await frame()
  const offset = await page
    .locator('.slide[aria-hidden=false]')
    .evaluate((n) => new DOMMatrixReadOnly(getComputedStyle(n).transform).m41)
  assert.ok(offset > 0 && offset < dx / 2, offset)
  await page.mouse.up()
  await waitSettle()
  assert.equal(await step(), '1')

  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - dx, y, { steps: 6 })
  await frame()
  const partial = await page.evaluate(() => ({
    scale: new DOMMatrixReadOnly(getComputedStyle(document.querySelector('.rail i')).transform).m11,
    pages: [...document.querySelectorAll('.slide')].filter((n) => Number(n.style.opacity) > 0).length,
    dots: [...document.querySelectorAll('.dot i')]
      .slice(0, 2)
      .map((n) => new DOMMatrixReadOnly(getComputedStyle(n).transform).m11),
  }))
  assert.equal(partial.pages, 2)
  assert.ok(partial.scale > 1 / 12 && partial.scale < 2 / 12)
  assert.ok(partial.dots.every((n) => n > 1 && n < 2.65))
  assert.equal((await state()).current.step, 0)
  await page.mouse.up()
  assert.equal(await step(), '2')
  // Reverse a transition before it reaches its resting position.
  await page.mouse.down()
  await page.mouse.move(x, y, { steps: 3 })
  await page.mouse.up()
  await waitSettle()
  assert.equal(await step(), '1')
  console.log('PASS launch once, sheet dismissal, partial drag, resistance, reversible progress')
  if (process.env.CHECK_WEBKIT !== '1') {
    const touch = await context.newCDPSession(page)
    async function swipe(end) {
      const dispatch = (type, x) =>
        touch.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y }] })
      await dispatch('touchStart', x + dx / 2)
      for (let n = 1; n <= 5; n++) await dispatch('touchMove', x + dx / 2 - (dx * n) / 5)
      await dispatch(end)
      await waitSettle()
    }
    await swipe('touchCancel')
    assert.equal(await step(), '1')
    await swipe('touchEnd')
    await touch.detach()
  } else {
    await tap('next')
    await waitSettle()
  }
  assert.equal(await step(), '2')
  assert.equal(await slideCount(), 3)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowLeft')
  await waitSettle()
  assert.equal(await step(), '2')
  await tap('dot:11')
  await waitSettle()
  assert.equal(await slideCount(), 2)
  await tap('next')
  await view('complete')
  await page.locator('[data-guide-flight]').waitFor({ state: 'attached', timeout: 900 })
  await page.locator('[data-guide-flight]').waitFor({ state: 'detached' })
  assert.equal(await page.locator('.guide-dock button').count(), 4)
  await tap('assistant')
  // Sample and activate the 390 ms reveal in a single browser task. An
  // external driver's stability wait can outlive the entire animation.
  const reveal = await action('ask:0').evaluate((button) => {
    button.click()
    const instant = document.querySelector('[data-do="instant"]')
    const showing = [
      document.querySelectorAll('.typing i').length,
      document.querySelectorAll('.reply-flight').length,
      !instant.hidden,
    ]
    instant.click()
    return showing
  })
  assert.deepEqual(reveal, [3, 1, true])
  assert.equal(await page.locator('.typing,.reply-flight').count(), 0)
  assert.ok(await action('answer:0').isVisible())
  await tap('ask:1', 'ask:2', 'ask:3')
  await page.locator('.typing').waitFor({ state: 'detached' })
  const distance = await page
    .locator('.messages')
    .evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop)
  assert.ok(Math.abs(distance) < 2, 'message scroll offset ' + distance)
  await tap('toggle:animateChat', 'ask:4')
  assert.equal(await page.locator('.typing,.reply-flight').count(), 0)
  assert.ok(await action('answer:4').isVisible())
  await tap('ask:5')
  assert.equal((await state()).questions.length, 6)
  assert.equal(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).animateChat, prefsKey), false)
  console.log('PASS touch commit and cancel, keyboard, landing, instant and sequential local replies')
  await tap('back', 'settings', 'previewLaunch')
  assert.ok((await launch()).includes(800))
  await tap('endPreview', 'previewDeck')
  await waitSettle()
  assert.equal(await page.locator('.dot').count(), 6)
  await tap('dot:5', 'dot:0')
  await waitSettle()
  assert.equal(await step(), '1')
  assert.equal((await state()).current, null)
  await tap('endPreview', 'back', 'category:role', 'practice:role')
  await view('desktop')
  const measure = async () =>
    page.evaluate(() => {
      const a = document.querySelector('.target').getBoundingClientRect()
      const b = document.querySelector('.focus-ring').getBoundingClientRect()
      const c = document.querySelector('.tip').getBoundingClientRect()
      const guide = document.getElementById('guide')
      return {
        aligned: Math.abs(a.left - b.left - 10) < 2 && Math.abs(a.top - b.top - 10) < 2,
        separate: c.bottom <= a.top || c.top >= a.bottom || c.left >= a.right || c.right <= a.left,
        width: guide.scrollWidth <= guide.clientWidth,
      }
    })
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1024, 768],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height })
    await frame()
    const bounds = await measure()
    assert.deepEqual(
      bounds,
      { aligned: true, separate: true, width: true },
      width + 'x' + height + ' focus ' + JSON.stringify(bounds),
    )
  }
  await tap('app:role')
  assert.ok(
    await page.evaluate(() => window.tracks.some((t) => t.target === 'focus-ring' && t.duration === 300)),
  )
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await tap('add', 'submit')
  await frame()
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0)
  await tap('pause', 'tour', 'next')
  assert.equal(await step(), '2')
  assert.equal(await page.locator('.slide[aria-hidden=false]').evaluate((n) => n.style.transform), 'none')
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0)
  // Time-based motion must travel the same distance at a given instant.
  // Compare the real deck's RAF callbacks on two simulated timelines.
  // This does not estimate the throughput of a physical screen.
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, value: 2 })
  })
  await page.goto(base + '/os/Onboarding.dc.html?lite-test#tour')
  await waitSettle()
  assert.equal(await page.locator('html.lite').count(), 1)
  assert.equal(await page.locator('.slide .orbit img').evaluate((img) => getComputedStyle(img).filter), 'none')
  const timing = await page.evaluate(() => {
    let time = 0,
      next = 0
    const callbacks = new Map()
    const request = window.requestAnimationFrame,
      cancel = window.cancelAnimationFrame
    try {
      window.requestAnimationFrame = (callback) => {
        callbacks.set(++next, callback)
        return next
      }
      window.cancelAnimationFrame = (id) => callbacks.delete(id)
      Object.defineProperty(performance, 'now', { configurable: true, value: () => time })
      const move = (key, hz) => {
        const start = time
        const samples = []
        document.querySelector('#guide [data-do="' + key + '"]').click()
        let frame = 0
        while (callbacks.size && frame < hz) {
          time = start + (++frame * 1000) / hz
          const batch = Array.from(callbacks.values())
          callbacks.clear()
          for (const fn of batch) fn(time)
          if (frame % (hz / 10) === 0) samples.push(document.querySelector('.rail i').style.transform)
        }
        return { elapsed: time - start, frame, samples }
      }
      const standard = move('next', 60)
      move('prev', 60)
      const fast = move('next', 120)
      return { standard, fast }
    } finally {
      window.requestAnimationFrame = request
      window.cancelAnimationFrame = cancel
      delete performance.now
    }
  })
  assert.equal(timing.standard.frame, 20)
  assert.equal(timing.fast.frame, 39)
  assert.deepEqual(timing.standard.samples, timing.fast.samples)
  assert.ok(Math.abs(timing.standard.elapsed - timing.fast.elapsed) < 1000 / 60)
  assert.equal(await step(), '2')
  console.log('PASS lighter effects on two cores and matching 60/120 Hz animation timelines')
  assert.deepEqual(errors, [])
  assert.ok(requests.every(([method, url]) => method === 'GET' && url.startsWith(base + '/')))
  console.log('PASS isolated previews, resized spotlight, system reduced motion, local-only requests')
} finally {
  await browser.close()
  srv.close()
}

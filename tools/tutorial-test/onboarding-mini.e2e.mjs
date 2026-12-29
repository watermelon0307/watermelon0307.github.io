// The default entry uses the actual DOM actions, not a timer or Next
// button. Use touch input on Chromium and pointer input on WebKit.
import assert from 'node:assert/strict'
import { localBrowser } from '../check/browser-fixture.mjs'
import { historyKey, entranceKey, languages } from '../../os/onboarding/engine.mjs'
const { page, context, browser, base, srv } = await localBrowser({ width: 390, height: 844 }, [], {
  mobileTouch: true,
})
const requests = [],
  errors = []
context.on('request', (r) => requests.push([r.method(), r.url()]))
page.on('pageerror', (e) => errors.push(e.message))
const guide = base + '/os/Onboarding.dc.html'
const state = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), historyKey)
const act = async (...names) => {
  for (const name of names)
    await page
      .locator('[data-do="' + name + '"]:visible')
      .first()
      .click()
}
const mini = async (name) => page.locator('#guide [data-mini="' + name + '"]').click()
const step = async (n) => {
  await page.locator('#guide .mini[data-step="' + n + '"]').waitFor()
  assert.equal((await state()).current.step, n)
  assert.equal(
    await page.locator('#guide [role=progressbar]').getAttribute('aria-valuenow'),
    String(Math.min(4, n + 1)),
  )
}
const frame = () =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))))
const settled = async () => {
  await page.evaluate(
    async () =>
      await Promise.allSettled(
        document
          .getAnimations()
          .filter((a) => a.effect?.getTiming().iterations === 1)
          .map((a) => a.finished.then(() => null)),
      ),
  )
}
const point = async (selector) => {
  const r = await page.locator('#guide ' + selector).boundingBox()
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
}
const touch = process.env.CHECK_WEBKIT === '1' ? null : await context.newCDPSession(page)
const dispatch = (type, p) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] })
async function start(p) {
  if (touch) return dispatch('touchStart', p)
  await page.mouse.move(p.x, p.y)
  await page.mouse.down()
}
async function move(p) {
  if (touch) await dispatch('touchMove', p)
  else await page.mouse.move(p.x, p.y, { steps: 4 })
  await frame()
}
const release = () => (touch ? dispatch('touchEnd') : page.mouse.up())
const glide = async (p, dx, dy) => {
  await start(p)
  await move({ x: p.x + dx / 2, y: p.y + dy / 2 })
  await move({ x: p.x + dx, y: p.y + dy })
  await release()
}
const tracks = () => page.evaluate(() => window.tracks)
const sensitive = [
  'warmth.chat',
  'warmth.coins',
  'warmth.characters',
  'warmth.memory',
  'warmth.schedule',
  'warmth.home.labels.v1',
]
await page.addInitScript((keys) => {
  for (const k of keys) if (localStorage.getItem(k) == null) localStorage.setItem(k, 'unchanged')
  const original = Element.prototype.animate
  window.tracks = []
  Element.prototype.animate = function (...args) {
    const animation = original.apply(this, args)
    window.tracks.push({ target: this.getAttribute('class'), duration: animation.effect.getTiming().duration })
    return animation
  }
}, sensitive)
try {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(guide)
  await step(0)
  assert.ok((await tracks()).some((x) => x.target === 'brand' && x.duration === 800))
  await settled()
  await glide({ x: 120, y: 360 }, -93, 0)
  await step(0)
  await mini('send')
  await step(1)
  assert.equal((await state()).records['chat.send'].status, 'COMPLETED')
  await settled()
  assert.equal(await page.locator('.mini-sent').count(), 0)
  const src = await point('[data-tile=world] .mini-icon'),
    dest = await point('[data-tile=memory] .mini-icon')
  await start(src)
  await move(dest)
  await page.locator('[data-tile=memory].near').waitFor()
  assert.equal((await state()).records['desk.folder'], undefined)
  if (touch) await dispatch('touchCancel')
  else {
    await move({ x: src.x - 12, y: src.y - 85 })
    await release()
  }
  await settled()
  await step(1)
  assert.equal(await page.locator('.holding,.near').count(), 0)
  assert.equal((await state()).records['desk.folder'], undefined)
  await start(src)
  await move(dest)
  await release()
  await step(2)
  assert.deepEqual((await state()).current.pair, ['world', 'memory'])
  assert.equal((await state()).records['desk.folder'].status, 'COMPLETED')
  const durations = (await tracks()).map((x) => x.duration)
  for (const ms of [280, 300, 320, 400]) assert.ok(durations.includes(ms), ms)
  await page.reload()
  await step(2)
  assert.ok(!(await tracks()).some((x) => x.target === 'brand'))
  assert.deepEqual(
    await page.locator('#guide .mini-pair .mini-icon').evaluateAll((els) => els.map((el) => el.dataset.glyph)),
    ['world', 'memory'],
  )
  await act('lang', 'language:en')
  await page.locator('html[lang=en]').waitFor()
  await step(2)
  assert.deepEqual((await state()).current.pair, ['world', 'memory'])
  await act('pause')
  await page.locator('#guide .hub').waitFor()
  assert.equal((await state()).current.status, 'PAUSED')
  await page.reload()
  await act('resume')
  await step(2)
  await settled()
  console.log('PASS send, cancelled and completed drops, reload, language switch, pause, resume')
  const home = await point('.home-line')
  await start(home)
  await move({ x: home.x, y: home.y - 63 })
  assert.ok(await page.locator('#guide .mini-dir').evaluate((n) => !!n.style.transform))
  assert.equal((await state()).current.step, 2)
  await move({ x: home.x, y: home.y - 8 })
  await release()
  await settled()
  await step(2)
  await glide(home, 0, -164)
  await step(3)
  await settled()
  // A horizontal back gesture must not count as searching.
  await glide({ x: 100, y: 410 }, 164, 4)
  await step(2)
  assert.equal((await state()).records['desk.search'], undefined)
  await page.keyboard.press('ArrowUp')
  await step(3)
  await settled()
  await glide({ x: 170, y: 346 }, 2, 146)
  await step(4)
  assert.equal((await state()).records['desk.search'].status, 'COMPLETED')
  await settled()
  const search = page.locator('.mini-filter input')
  const searchBefore = await point('.mini-filter')
  await search.fill('private text 493')
  assert.ok(await page.locator('.mini-tools p').isVisible())
  assert.equal(await page.locator('[data-tool]:visible').count(), 0)
  assert.ok(!JSON.stringify(await state()).includes('private text'))
  assert.ok(Math.abs((await point('.mini-filter')).y - searchBefore.y) < 1)
  await search.fill('Budget')
  assert.equal(await page.locator('[data-tool]:visible').count(), 1)
  await act('practice:life')
  assert.equal((await state()).returnTo.id, 'mini')
  await act('budget', 'finish')
  await step(4)
  assert.deepEqual((await state()).current.pair, ['world', 'memory'])
  assert.equal(await search.inputValue(), '')
  console.log('PASS reversible lift, swipe back, toolbox pull, private filter and isolated exercise')
  await context.setOffline(true)
  await settled()
  await mini('continue')
  await page.locator('[data-guide-glow]').waitFor({ state: 'attached' })
  assert.ok((await tracks()).some((track) => track.duration === 650))
  await page.keyboard.press('ArrowLeft')
  await step(3)
  await page.locator('[data-guide-glow]').waitFor({ state: 'detached' })
  await page.keyboard.press('Control+k')
  await step(4)
  await mini('continue')
  await page.locator('#guide .hub').waitFor()
  assert.equal((await state()).current, null)
  assert.equal((await state()).records.mini.status, 'COMPLETED')
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), entranceKey), 'COMPLETED')
  await act('replay')
  await step(0)
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  await page.waitForFunction(() => !document.getAnimations().length)
  await mini('send')
  for (const name of ['role', 'wallet']) {
    await page.locator('[data-tile=' + name + ']').focus()
    await page.keyboard.press('Enter')
  }
  await step(2)
  assert.deepEqual((await state()).current.pair, ['role', 'wallet'])
  await mini('home')
  await mini('search')
  await mini('back')
  await step(3)
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0)
  await act('skip')
  assert.equal((await state()).records.mini.status, 'SKIPPED')
  await page.locator('#guide .hub').waitFor()
  assert.ok(
    await page.evaluate((keys) => keys.every((k) => localStorage.getItem(k) === 'unchanged'), sensitive),
  )
  await context.setOffline(false)
  await page.reload()
  await page.locator('#guide .hub').waitFor()
  assert.equal(await page.locator('[data-do=resume]').count(), 0)
  console.log('PASS interruptible landing, completion, replay, reduced motion, keyboard alternatives, skip')
  await act('mini')
  await step(0)
  for (const code of Object.keys(languages)) {
    await act('lang', 'language:' + code)
    await page.waitForFunction(
      (l) => document.documentElement.lang === l && !document.querySelector('dialog[open]'),
      code,
    )
    for (const [width, height] of [
      [320, 480],
      [320, 568],
      [390, 844],
      [480, 320],
      [568, 320],
      [844, 390],
      [768, 1024],
      [1024, 768],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height })
      const issues = await page.evaluate(() => {
        const main = document.querySelector('#guide')
        const click = (s) => main.querySelector(s).click()
        const issues = []
        for (let i = 0; i <= 4; i++) {
          const foot = main.querySelector('footer').getBoundingClientRect()
          if (foot.bottom > innerHeight + 1 || main.scrollHeight > main.clientHeight + 1)
            issues.push(i + ' vertical overflow')
          for (const el of main.querySelectorAll(
            'button,h1,.mini-caption p,.mini-item,.mini-label,.brand,.mini-filter',
          )) {
            const r = el.getBoundingClientRect()
            if (
              r.left < -0.5 ||
              r.right > innerWidth + 1 ||
              el.scrollWidth > el.clientWidth + 1 ||
              (el.closest('.mini-scene') && r.bottom > foot.top + 1)
            )
              issues.push(i + ' ' + el.className)
          }
          if (i === 0) click('[data-mini=send]')
          if (i === 1) {
            click('[data-tile=chat]')
            click('[data-tile=role]')
          }
          if (i === 2) click('[data-mini=home]')
          if (i === 3) click('[data-mini=search]')
        }
        for (let i = 0; i < 4; i++) click('[data-mini=back]')
        return issues
      })
      assert.deepEqual(issues, [], [code, width, height, ...issues].join(' '))
    }
  }
  assert.deepEqual(
    requests.filter(
      ([method, url]) =>
        method !== 'GET' ||
        !url.startsWith(base + '/') ||
        /api\/|functions\/|gateway|wallet|supabase|model|chat\//i.test(url),
    ),
    [],
  )
  assert.deepEqual(errors, [])
  console.log(
    'PASS all four steps and toolbox across five languages, nine viewport sizes and only static local requests',
  )
} finally {
  await browser.close()
  srv.close()
}

import assert from 'node:assert/strict'
import { localBrowser } from '../check/browser-fixture.mjs'
import { historyKey, prefsKey, changesSince, version } from '../../os/onboarding/engine.mjs'
const { page, browser, base, srv } = await localBrowser()
const errors = []
page.on('pageerror', (e) => errors.push([e.message, e.stack]))
await page.addInitScript(() => {
  // The public settings script preserves an existing config. WebKit may
  // reuse the empty frame's global, so avoid a non-configurable accessor.
  window.YOWEN_AUTH_CONFIG = {}
  if (window !== top) return
  for (const key of ['warmth.intro.v2', 'warmth.intro.seen', 'warmth.beta.welcome.v1'])
    localStorage.setItem(key, '1')
  localStorage.setItem('warmth.intro.guide.v1', 'COMPLETED')
  localStorage.setItem('warmth.create.auto', 'off')
  localStorage.setItem('warmth.local.guide.progress', JSON.stringify({ seenVersion: 0 }))
  localStorage.setItem('warmth.lang', 'zh-Hant')
  localStorage.setItem('yowen_session', JSON.stringify({ id: 'local_guide', login: 'tester', nick: '測試' }))
  sessionStorage.setItem('warmth.intro.session', '1')
  sessionStorage.setItem(
    'warmth.intro.guide.transfer',
    JSON.stringify({ ids: ['quick.home'], hints: true, at: Date.now() }),
  )
})
const frame = () => page.frameLocator('.wos-win.top.ready iframe')
const waitForApp = (name) =>
  page.waitForFunction(
    (app) =>
      window.WarmthOS?.current === app && document.querySelector('.wos-win.top.ready')?.dataset.page === app,
    name,
    { timeout: 30000 },
  )
const live = page.locator('#warmth-live-guide')
const spot = async (n) =>
  page.waitForFunction((i) => {
    const overlay = document.querySelector('#warmth-live-guide')
    return overlay && !overlay.hidden && overlay.innerText.includes(i + ' / 3')
  }, n)
const state = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), historyKey)
try {
  await page.goto(base + '/index.html?from=intro')
  await waitForApp('Home')
  await page.waitForFunction(
    (key) => JSON.parse(localStorage.getItem(key) || '{}').records?.['quick.home']?.status === 'COMPLETED',
    historyKey,
  )
  assert.equal(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).hints, prefsKey), true)
  await waitForApp('Onboarding')
  const updates = frame().locator('[data-do^="news:"]')
  await updates.first().waitFor()
  assert.deepEqual(
    await updates.evaluateAll((nodes) => nodes.map((node) => node.dataset.do.slice(5))),
    changesSince(0),
  )
  await updates.first().click()
  assert.equal((await state()).seenVersion, version)
  await frame().locator('[data-do="skip"]').click()
  await waitForApp('Home')
  console.log('PASS earlier release shows changed lessons only, no forced replay')
  await page.evaluate(() => window.WarmthOS.nav('Settings.dc.html#help'))
  await waitForApp('Settings')
  await frame().locator('[data-wos=onboarding]').click()
  await waitForApp('Onboarding')
  await frame().locator('[data-do=live]').click()
  await waitForApp('Home')
  await spot(1)
  assert.equal(await page.locator('#warmth-guide-tip,.wos-beta').count(), 0)
  await frame().locator('[data-app=chat]:visible').first().click()
  await waitForApp('Main')
  await spot(2)
  await live.getByRole('button', { name: '暫停' }).click()
  await waitForApp('Onboarding')
  assert.equal((await state()).current.status, 'PAUSED')
  assert.equal((await state()).current.step, 1)
  await frame().locator('[data-do=resume]').click()
  await waitForApp('Main')
  await spot(2)
  await frame().locator('[data-wx-tab=hub]:visible,[data-wos-tab=hub]:visible').first().click()
  await spot(3)
  assert.equal((await state()).records['role.center'].status, 'COMPLETED')
  // Room refreshes and pointer motion can arrive together. The guide
  // must not replace an unchanged title and answer once per frame.
  const changes = await live.evaluate(async panel=>{
    const doc=document.querySelector('.wos-win.top.ready iframe').contentDocument
    const titles=[...panel.querySelectorAll('section>strong,section>div')]
    const measured={labels:titles.length,changes:0}
    const observer=new MutationObserver(entries=>{measured.changes+=entries.length})
    for(const el of titles)observer.observe(el,{subtree:true,childList:true,characterData:true})
    try{
      for(let i=0;i<12;i++){
        doc.dispatchEvent(new Event('scroll'))
        await new Promise(requestAnimationFrame)
      }
      await new Promise(requestAnimationFrame)
    } finally { observer.disconnect() }
    return measured
  })
  console.log('Live tour updates',changes)
  assert.deepEqual(changes,{labels:2,changes:0})
  const shortcut = live.getByRole('button', { name: '建立角色' })
  if (await shortcut.isVisible()) await shortcut.click()
  else await frame().locator('[data-a=create]:visible').first().click()
  await waitForApp('Create')
  await live.waitFor({ state: 'detached' })
  assert.equal((await state()).records.live.status, 'COMPLETED')
  assert.equal((await state()).records['role.save'], undefined)
  await page.evaluate(() => window.WarmthOS.nav('Onboarding.dc.html#tour'))
  await waitForApp('Onboarding')
  await frame().locator('[data-do="dot:11"]').click()
  await frame().locator('[data-do="next"]').click()
  await frame().locator('.complete .orb-icon[data-app="me"]').waitFor()
  // The whole 650 ms transition may fit between two remote polls on a
  // busy web process. Observe insertion before dispatching the real tap.
  await page.evaluate(() => {
    const watch = window.guideTransition = { tiles: [], removed: 0 }
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!node.matches?.('[data-guide-flight]')) continue
          watch.tiles.push([parseFloat(node.style.width), parseFloat(node.style.height)])
        }
        for (const node of record.removedNodes) {
          if (node.matches?.('[data-guide-flight]')) watch.removed++
        }
      }
    })
    observer.observe(document.body, { childList: true })
    watch.stop = () => observer.disconnect()
  })
  await frame().locator('[data-do=exit]').click()
  await waitForApp('Home')
  await page.locator('[data-guide-flight]').waitFor({ state: 'detached' })
  const transition = await page.evaluate(() => {
    const { tiles, removed, stop } = window.guideTransition
    stop()
    delete window.guideTransition
    return { tiles, removed }
  })
  console.log('Guide return',transition)
  assert.equal(transition.tiles.length, 1)
  assert.ok(transition.tiles[0].every(n => n > 0))
  assert.equal(transition.removed, 1)
  assert.equal(await frame().locator('[data-guide-dock]').count(), 1)
  assert.equal((await state()).records['role.save'], undefined)
  console.log('PASS completion returns to a measured desktop tile and removes transition overlays')
  // Only this disposable, synthetic profile gets a real folder. Check
  // that merely aiming at another tile does not award the lesson.
  const point = async (id) => {
    const item = await frame()
      .locator('[data-app="' + id + '"] .tile')
      .first()
      .boundingBox()
    assert.ok(item)
    return { x: item.x + item.width / 2, y: item.y + item.height / 2 }
  }
  const start = await point('forum'),
    end = await point('closet')
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await frame().locator('#hmroot[data-edit] [data-hm-drag]').waitFor()
  assert.equal(await frame().locator('dialog.warmth-context[open]').count(), 0)
  await page.mouse.move(end.x, end.y, { steps: 15 })
  const home = page.frames().find((f) => f.url().includes('/Home.dc.html'))
  await home.waitForFunction(() => window.WOS.instance().state.dr?.tg?.merge === 'closet')
  assert.equal((await state()).records['desk.folder'], undefined)
  await page.mouse.up()
  await home.waitForFunction(() => !!window.WOS.instance().state.fo)
  await page.waitForFunction(
    (k) => JSON.parse(localStorage.getItem(k)).records['desk.folder']?.status === 'COMPLETED',
    historyKey,
  )
  assert.equal((await state()).records['desk.edit']?.status, 'COMPLETED')
  console.log('PASS real edit and folder events, no credit until the drop succeeds')
  const desktopState = await home.evaluate(() => JSON.stringify(window.WOS.instance().state.fo))
  await page.evaluate(() => window.WarmthOS.nav('Onboarding.dc.html#mini'))
  await waitForApp('Onboarding')
  assert.equal(await page.locator('.wos-win.top.ready .wos-crumb:visible').count(), 0)
  for (const control of [
    '[data-mini=send]',
    '[data-tile=chat]',
    '[data-tile=world]',
    '[data-mini=home]',
    '[data-mini=search]',
    '[data-mini=continue]',
  ])
    await frame()
      .locator('#guide ' + control)
      .click()
  await page.locator('[data-guide-glow]').waitFor({ state: 'attached', timeout: 2500 })
  await waitForApp('Home')
  await page.locator('[data-guide-glow]').waitFor({ state: 'detached' })
  assert.equal((await state()).records.mini.status, 'COMPLETED')
  assert.equal((await state()).current, null)
  assert.equal(await home.evaluate(() => JSON.stringify(window.WOS.instance().state.fo)), desktopState)
  console.log('PASS four-step guide lands on the actual Home screen and leaves its folder intact')
  assert.deepEqual(errors, [])
  console.log(
    'PASS one-time handoff, settings, active Home → Chat → Characters → Create, no automatic creation',
  )
} finally {
  await browser.close()
  srv.close()
}

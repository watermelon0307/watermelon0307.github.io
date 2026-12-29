// Run on loopback with a clean identity. No account, remote services or
// production conversation fixtures are necessary to complete a practice run.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { localBrowser } from '../check/browser-fixture.mjs'
import { languages, historyKey, completionKey, registry } from '../../os/onboarding/engine.mjs'
const book = registry(
  JSON.parse(readFileSync(new URL('../../os/onboarding/scripts.json', import.meta.url), 'utf8')),
)
const webkit = process.env.CHECK_WEBKIT === '1'
const {
  page: p,
  browser,
  srv,
  base,
  context,
} = await localBrowser({ width: 390, height: 844 }, [], { serviceWorkers: 'allow', persistentWebKit: true })
const errors = [],
  requests = []
p.on('pageerror', (e) => errors.push(e.message))
context.on('request', (r) => requests.push([r.method(), r.url()]))
const button = (act) => p.locator('[data-do="' + act + '"]:visible').first()
const tap = async (...keys) => {
  for (const key of keys) {
    await button(key).click()
    if (key.startsWith('language:')) await p.locator('html[lang=' + key.slice(9) + ']').waitFor()
  }
}
const route = (hash) => p.goto(base + '/os/Onboarding.dc.html' + (hash ? '#' + hash : ''))
const state = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), historyKey)
// Await actual Cache Storage reads. A pending Promise is truthy even when
// the browser has not fetched the remaining language packs yet.
const files = [
  '/index.html',
  '/yw-idn.js',
  '/os/Onboarding.dc.html',
  ...readdirSync(new URL('../../os/onboarding/', import.meta.url))
    .filter((name) => /\.(?:json|css|mjs|webp)$/.test(name))
    .map((name) => '/os/onboarding/' + name),
]
const waitForBundle = () =>
  p.evaluate(async (paths) => {
    const deadline = performance.now() + 20000
    let missing = paths
    while (missing.length && performance.now() < deadline) {
      const found = await Promise.all(missing.map(async (path) => (await caches.match(path))?.status === 200))
      missing = missing.filter((_, i) => !found[i])
      if (missing.length) await new Promise((resolve) => setTimeout(resolve, 100))
    }
    if (missing.length) throw Error('Offline files still missing: ' + missing.join(', '))
  }, files)
async function screen(view) {
  await p.locator('body[data-screen="' + view + '"]').waitFor()
  assert.ok(
    await p.locator('#guide').evaluate((guide) => guide.scrollWidth === guide.clientWidth),
    'horizontal overflow ' + view,
  )
}
try {
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await route('welcome')
  await screen('welcome')
  await p.evaluate(() => {
    for (const k of [
      'warmth.coins',
      'warmth.tutorial',
      'warmth.memory',
      'warmth.chat',
      'warmth.schedule',
      'warmth.characters',
      'warmth.home.labels.v1',
    ])
      localStorage.setItem(k, '123')
  })
  await tap('setup', 'theme:dark')
  assert.equal(await p.locator('html.dark').count(), 1)
  await tap('tour', 'next', 'next', 'dot:6')
  assert.equal((await state()).current.step, 6)
  await tap('lang', 'language:ja')
  assert.equal(await p.locator('html').getAttribute('lang'), 'ja')
  assert.equal((await state()).current.step, 6)
  await tap('pause')
  assert.equal((await state()).current.status, 'PAUSED')
  await p.reload()
  await tap('resume')
  assert.equal((await state()).current.step, 6)
  await tap('prev', 'dot:0')
  for (let i = 0; i < 12; i++) await tap('next')
  await screen('complete')
  assert.equal(Object.keys((await state()).records).filter((k) => k.startsWith('quick.')).length, 12)
  await tap('center', 'assistant')
  for (let n = 0; n < 6; n++) await tap('ask:' + n)
  assert.equal(await p.locator('.response').count(), 7)
  assert.equal(await p.locator('.messages input,.messages textarea').count(), 0)
  await tap('answer:1')
  await screen('desktop')
  await tap('app:chat')
  assert.equal((await state()).current.step, 0)
  await tap('app:role', 'add')
  const privateText = 'Temporary <demo> & "unsafe"'
  await p.fill('#name', privateText)
  await tap('face:1')
  assert.equal(await p.inputValue('#name'), privateText)
  await tap('submit', 'submit', 'voice:deepVoice', 'play')
  await p.waitForFunction(
    (key) => JSON.parse(localStorage.getItem(key)).records['chat.read']?.status === 'COMPLETED',
    historyKey,
  )
  await tap('submit', 'submit')
  assert.equal((await state()).records['role.save'].status, 'COMPLETED')
  await tap('practice:chat')
  await p.fill('#draft', privateText)
  await tap('image', 'attach', 'send', 'message', 'editMessage')
  await p.fill('#message', privateText + 'ABC')
  await tap('saveEdit', 'message', 'branch', 'message', 'favorite', 'message', 'retry')
  assert.equal(await p.locator('.thread .mine').innerText(), privateText + 'ABC')
  assert.equal(await p.locator('.thread demo').count(), 0)
  await tap('message', 'remove', 'clearChat', 'center', 'lang', 'language:zh-Hant')
  await p.fill('#search', '資料夾')
  assert.ok((await p.locator('#results .entry').count()) > 1)
  await tap('lesson:desk.folder', 'practice:folder')
  await p.locator('.clock').click({ delay: 580 })
  assert.equal((await state()).current.step, 1)
  await p.setViewportSize({ width: 844, height: 390 })
  await p.setViewportSize({ width: 390, height: 844 })
  await button('app:chat').dragTo(button('app:role'))
  assert.equal((await state()).records['desk.folder'].status, 'COMPLETED')
  await tap('finish')
  assert.equal((await state()).current.id, 'reader.desk')
  assert.equal(await p.locator('.counter').innerText(), '05 / 14')
  await tap('pause')
  await p.fill('#search', '')
  await tap('category:memory', 'practice:memory')
  const sampleMemory = await p.inputValue('#memory')
  await p.fill('#filter', sampleMemory.slice(0, 2))
  assert.ok(await p.locator('#match').isVisible())
  await tap('flag:remember', 'export')
  await p.fill('#memory', privateText)
  await tap(
    'flag:important',
    'saveMemory',
    'center',
    'category:memory',
    'practice:memory',
    'delete',
    'confirmDelete',
  )
  await tap('center', 'category:autoFlow', 'practice:autoFlow')
  assert.ok(await button('simulate').isDisabled())
  await tap(
    'allow',
    'revoke',
    'allow',
    'simulate',
    'center',
    'category:world',
    'practice:world',
    'explore',
    'walk',
    'saveWorld',
  )
  await tap(
    'center',
    'category:wallet',
    'practice:wallet',
    'bill',
    'end',
    'center',
    'category:life',
    'practice:life',
    'budget',
  )
  assert.equal(await p.evaluate(() => JSON.stringify(localStorage).includes('Temporary')), false)
  assert.equal(await p.evaluate((k) => localStorage.getItem(k), completionKey), null)
  const records = (await state()).records
  const handsOn = book.ids.filter((id) => book.items[id].requiresEvent)
  assert.deepEqual(
    handsOn.filter((id) => records[id]?.status !== 'COMPLETED'),
    [],
  )
  await tap('center')
  await p.evaluate((groups) => {
    const click = (key) => document.querySelector('#guide [data-do="' + key + '"]').click()
    for (const [group, lessons] of Object.entries(groups)) {
      if (group === 'quick') continue
      click('category:' + group)
      click('lesson:' + lessons[0])
      for (let index = 0; index < lessons.length; index++) click('next')
      click('back')
    }
  }, book.groups)
  assert.equal(await p.locator('progress').getAttribute('value'), String(book.ids.length))
  console.log('PASS', handsOn.length, 'action-based lessons and all', book.ids.length, 'completion records')
  await tap('settings', 'toggle:sync')
  const projected = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), completionKey)
  assert.ok(projected['role.save'] && projected['desk.folder'])
  assert.ok(Object.values(projected).every((v) => v === 1))
  await tap('toggle:sync', 'reset', 'confirm')
  assert.equal(await p.locator('progress').getAttribute('value'), '0')
  assert.ok(
    await p.evaluate(() =>
      [
        'warmth.coins',
        'warmth.tutorial',
        'warmth.memory',
        'warmth.chat',
        'warmth.schedule',
        'warmth.characters',
        'warmth.home.labels.v1',
      ].every((k) => localStorage.getItem(k) === '123'),
    ),
  )
  console.log('PASS 12 steps, pause, replay, fixed Q&A, practice and reset isolation')
  await waitForBundle()
  if (!webkit) {
    // A connection can drop before the last locale has been acquired.
    await context.setOffline(true)
    await p.waitForFunction(() => !navigator.onLine)
    const absent = await p.evaluate(async () => {
      const locale = '/os/onboarding/ko.json'
      for (const name of await caches.keys()) await (await caches.open(name)).delete(locale)
      return !(await caches.match(locale))
    })
    assert.ok(absent)
    await context.setOffline(false)
    await waitForBundle()
    console.log('PASS reconnect repairs the missing language pack before offline reload')
  }
  const closed = new Promise((resolve) => srv.close(resolve))
  srv.closeAllConnections()
  await closed
  assert.equal(srv.listening, false)
  // Cache Storage, not the HTTP cache, must be sufficient.
  if (!webkit) {
    const cdp = await context.newCDPSession(p)
    await cdp.send('Network.clearBrowserCache')
    await cdp.detach()
    await context.setOffline(true)
  }
  // WebKit's offline emulation intercepts navigation before the worker.
  // Leave it on a physically disconnected origin until after reloading.
  await p.reload()
  await screen('welcome')
  for (const [width, height] of [
    [320, 568],
    [768, 1024],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height })
    for (const code of Object.keys(languages)) {
      await tap('lang', 'language:' + code)
      assert.equal(await p.locator('html').getAttribute('lang'), code)
      await screen('welcome')
      assert.ok(await p.locator('img').evaluate((el) => el.complete && el.naturalWidth > 0))
    }
  }
  await tap('setup', 'tour', 'next')
  await p.reload()
  await tap('resume')
  assert.equal((await state()).current.step, 1)
  if (webkit) await context.setOffline(true)
  assert.equal(await p.evaluate(() => navigator.onLine), false)
  await tap('skip')
  await screen('center')
  assert.equal((await state()).records.tour.status, 'SKIPPED')
  assert.equal((await state()).current, null)
  await tap('mini')
  await screen('mini')
  for (const control of [
    '[data-mini=send]',
    '[data-tile=role]',
    '[data-tile=memory]',
    '[data-mini=home]',
    '[data-mini=search]',
    '[data-mini=continue]',
  ])
    await p.locator('#guide ' + control).click()
  await screen('center')
  assert.equal((await state()).records.mini.status, 'COMPLETED')
  assert.equal((await state()).current, null)
  console.log('PASS offline four-step guide with origin server disconnected')
  if (!webkit) {
    // A cold launch of the PWA starts at index.html, not at the reader.
    // A completed or skipped guest visit can still reach the offline hub.
    await p.goto(base + '/index.html')
    await p.waitForURL(/Onboarding\.dc\.html#center/)
    await screen('center')
    assert.equal((await state()).current, null)
  }
  const unexpected = requests.filter(
    ([method, url]) =>
      method !== 'GET' ||
      !url.startsWith(base + '/') ||
      /\/api\/|\/functions\/|supabase|llm|wallet|completion|model|gateway/i.test(url),
  )
  assert.deepEqual(unexpected, [])
  assert.deepEqual(errors, [])
  console.log('PASS offline reload, five languages, 3 breakpoints, no model or external requests')
} finally {
  await (webkit ? context : browser).close()
  srv.close()
}

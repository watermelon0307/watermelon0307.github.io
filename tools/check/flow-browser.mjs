import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'

export async function cloudJourney({ run, owners, tick, ticket, send, db }) {
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  const origin = 'https://watermelon0307.github.io'
  const backend = 'https://lsgxrixqabdtlabjqyuz.supabase.co'
  const errors = []
  async function device(width) {
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      hasTouch: true,
      isMobile: true,
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    })
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(9000)
    await page.addInitScript((owner) => {
      localStorage.setItem(
        'yowen_supabase_auth_v1',
        JSON.stringify({ access_token: 'test.a.b', user: { id: owner } }),
      )
    }, owners[0])
    await page.route('**/*', async (route) => {
      const req = route.request()
      const url = new URL(req.url())
      if (url.origin === backend && url.pathname === '/functions/v1/flow') {
        const headers = { ...req.headers(), origin }
        const res = await run(new Request(req.url(), { method: req.method(), headers, body: req.postData() }))
        return route.fulfill({
          status: res.status,
          headers: Object.fromEntries(res.headers),
          body: await res.text(),
        })
      }
      if (url.origin !== origin) return route.abort()
      const path = fileURLToPath(new URL('../..' + url.pathname, import.meta.url))
      return existsSync(path)
        ? route.fulfill({ path, ...(path.endsWith('.mjs') ? { contentType: 'text/javascript' } : {}) })
        : route.fulfill({ status: 404 })
    })
    await page.goto(origin + '/os/Flow.html')
    await page.locator('.node').first().waitFor()
    return page
  }
  const click = (p, action) =>
    p
      .locator('[data-action="' + action + '"]:visible')
      .first()
      .click()
  try {
    const a = await device(390)
    await click(a, 'publish')
    await a.waitForFunction(() => document.querySelector('#saved').textContent.includes('v1'))
    await click(a, 'more')
    await click(a, 'cloud')
    await click(a, 'cloudNew')
    await a.fill('#cloudInput', '跨裝置驗收')
    await click(a, 'cloudPreview')
    await a.locator('[data-action=cloudSubmit]').waitFor()
    assert.match(await a.innerText('#dialogbody'), /跨裝置驗收/)
    await click(a, 'cloudSubmit')
    await a.locator('[data-action=cloudPause]').waitFor()
    await a.close()
    await db.exec("update warmth_flow_jobs set due_at=now() where state='queued'")
    await tick()
    assert.ok((await send({ action: 'dispatch', ticket: await ticket() })).saved)
    const b = await device(412)
    await click(b, 'more')
    await click(b, 'cloud')
    await click(b, 'cloudResult')
    await b.locator('#dialogbody pre').waitFor()
    assert.match(await b.innerText('#dialogbody'), /跨裝置驗收/)
    assert.equal(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await click(b, 'cloud')
    await click(b, 'cloudProbe')
    await b.locator('[data-action=cloudSubmit]').waitFor()
    const code = await b.innerText('#dialogbody h3')
    assert.match(code, /^[0-9A-F]{8}$/)
    await click(b, 'cloudSubmit')
    await b.locator('[data-action=cloudPause]').waitFor()
    await b.close()
    await db.exec("update warmth_flow_jobs set due_at=now() where state='queued'")
    await tick()
    assert.ok((await send({ action: 'dispatch', ticket: await ticket() })).saved)
    const c = await device(390)
    await c.evaluate(() => (location.hash = 'cloud'))
    await click(c, 'cloudResult')
    await c.locator('#dialogbody pre').waitFor()
    assert.ok((await c.innerText('#dialogbody')).includes(code))
    await c.close()
    assert.deepEqual(errors, [])
    console.log('Two separate Chromium mobile contexts: submit, close, dispatch, receive and verify')
  } catch (e) {
    for (const c of browser.contexts())
      for (const page of c.pages()) console.error((await page.innerText('#dialogbody')).slice(0, 400))
    throw e
  } finally {
    await browser.close()
  }
}

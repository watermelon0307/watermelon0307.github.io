import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'https://warmth.test'
test('real browser editor, database, immutable publish, run and reload', async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH || (!existsSync(chromium.executablePath()) ? '/usr/bin/chromium' : undefined),
  })
  try {
    for (const width of [1440, 390]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 900 },
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      })
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.setDefaultTimeout(5000)
      await page.route('**/*', (r) => {
        const u = new URL(r.request().url())
        if (u.origin !== origin) return r.abort()
        const path = fileURLToPath(new URL('../../..' + u.pathname, import.meta.url))
        return existsSync(path)
          ? r.fulfill({ path, ...(path.endsWith('.mjs') ? { contentType: 'application/javascript' } : {}) })
          : r.fulfill({ status: 404 })
      })
      const shot = (name) =>
        process.env.FLOW_SHOTS
          ? page.screenshot({ path: process.env.FLOW_SHOTS + '/' + name + width + '.png' })
          : null
      const click = (action) =>
        page
          .locator('[data-action="' + action + '"]:visible')
          .first()
          .click()
      try {
        await page.goto(origin + '/os/Flow.html')
        await page.locator('.node').first().waitFor()
        await shot('home')
        assert.equal(await page.locator('.node').count(), 5)
        assert.equal(await page.locator('.wire').count(), 5)
        await click('publish')
        await page.waitForFunction(() => document.querySelector('#saved').textContent.includes('v1'))
        await click('run')
        await page.fill('#message', '完成閱讀')
        await click('launch')
        await page
          .getByText(/完成閱讀/)
          .first()
          .waitFor()
        await page.locator('#debug .badge', { hasText: '已完成' }).waitFor()
        assert.ok((await page.locator('#debug').textContent()).includes(' · 完成閱讀'))
        await shot('run')
        await click('projects')
        // Read at modal dismissal, before the next animation frame. Waiting
        // for a particular node here would mask a click on the old project.
        await page.evaluate(() => {
          const modal = document.querySelector('#modal')
          const observer = new MutationObserver(() => {
            if (modal.open) return
            observer.disconnect()
            window.projectAtClose = {
              name: document.querySelector('#name').value,
              nodes: document.querySelectorAll('.node').length,
              wires: document.querySelectorAll('.wire').length,
            }
          })
          observer.observe(modal, { attributes: true, attributeFilter: ['open'] })
        })
        await click('new')
        await page.waitForFunction(() => !!window.projectAtClose)
        assert.deepEqual(await page.evaluate(() => window.projectAtClose), {
          name: '未命名工作流',
          nodes: 1,
          wires: 0,
        })
        await page.locator('.node').first().click()
        if (width === 390) {
          await shot('drawer')
          await click('close')
          await click('library')
        }
        await page.locator('[data-action=add][data-id=approval]').click()
        await page.locator('.wire').waitFor({ state: 'attached' })
        await click('undo')
        await page.waitForFunction(() => document.querySelectorAll('.node').length === 1)
        await click('redo')
        await page.waitForFunction(() => document.querySelectorAll('.node').length === 2)
        if (width === 1440) {
          // Undo while the removed node is still being dragged. The old
          // pointer must not edit the restored graph or create a new undo step.
          const node = await page.locator('.node').last().boundingBox()
          const x = node.x + node.width / 2, y = node.y + node.height / 2
          await page.mouse.move(x, y)
          await page.mouse.down()
          await page.mouse.move(x + 24, y - 18)
          await page.keyboard.press('Control+z')
          await page.waitForFunction(() => document.querySelectorAll('.node').length === 1)
          await page.mouse.move(x + 55, y - 30)
          await page.mouse.up()
          assert.equal(await page.locator('.node.selected,.wire,.guide').count(), 0)
          assert.ok(await page.locator('#redo').isEnabled())
          await click('redo')
          await page.locator('.wire').waitFor({ state: 'attached' })
        }
        await click('save')
        await page.waitForFunction(() => document.querySelector('#saved').textContent === '已儲存')
        await page.reload()
        await page.locator('.wire').waitFor({ state: 'attached' })
        await click('publish')
        await page.waitForFunction(() => document.querySelector('#saved').textContent.includes('v1'))
        await click('run')
        await click('launch')
        await page.locator('[data-action=review]').waitFor()
        await click('review')
        await click('approve')
        await page.locator('#debug .badge', { hasText: '已完成' }).waitFor()
        assert.deepEqual(errors, [])
      } catch (e) {
        await shot('fail')
        console.error(width, errors, (await page.locator('body').innerText()).slice(-500))
        throw e
      }
      await page.close()
    }
  } finally {
    await browser.close()
  }
})
test('device vault persists only ciphertext, survives reload, refuses moved endpoints and switched accounts', async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH || (!existsSync(chromium.executablePath()) ? '/usr/bin/chromium' : undefined),
  })
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' })
    await page.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: '<body></body>' }))
    const scripts = async () => {
      for (const name of ['mcp-vault', 'mcp'])
        await page.addScriptTag({
          path: fileURLToPath(new URL('../../../os/' + name + '.js', import.meta.url)),
        })
      await page.evaluate(() => WMCPVault.ready)
    }
    await page.goto(origin)
    await scripts()
    const stored = await page.evaluate(async () => {
      await WMCP.saveSecure({
        id: 'service',
        name: 'my service',
        via: 'direct',
        url: 'https://example.org/mcp?key=secret-value',
        authType: 'bearer',
        auth: 'private-bearer',
        session: 'private-session',
        transport: 'http',
        on: true,
        tools: [{ name: 'a' }],
      })
      return localStorage.getItem('warmth.connect.servers')
    })
    assert.doesNotMatch(stored, /secret-value|private-bearer|private-session/)
    assert.ok(JSON.parse(stored)[0].vaultRef)
    await page.reload()
    await scripts()
    const { auth, url, session } = await page.evaluate(() => WMCP.server('service'))
    assert.equal(auth, 'private-bearer')
    assert.equal(session, 'private-session')
    assert.equal(url, 'https://example.org/mcp?key=secret-value')
    await page.evaluate(() => {
      const list = JSON.parse(localStorage.getItem('warmth.connect.servers'))
      list[0].url = 'https://elsewhere.example/mcp'
      localStorage.setItem('warmth.connect.servers', JSON.stringify(list))
      WMCP.putServer({ id: 'other', name: 'other', url: 'https://new.example', authType: 'none' })
    })
    const status = await page.evaluate(() => WMCP.server('service'))
    assert.equal(status.locked, true)
    assert.equal(status.auth, '')
    assert.equal(
      await page.evaluate(() => JSON.parse(localStorage.getItem('warmth.connect.servers'))[0].tools.length),
      1,
    )
    await page.evaluate((value) => {
      localStorage.setItem('warmth.connect.servers', value)
      localStorage.setItem('yowen_supabase_auth_v1', JSON.stringify({ user: { id: 'other' } }))
    }, stored)
    await page.reload()
    await scripts()
    assert.equal(await page.evaluate(() => WMCP.server('service')), null)
    assert.equal(await page.evaluate(() => WMCP.servers().length), 0)
    await page.evaluate(async () => {
      await WMCP.saveSecure({
        id: 'service',
        name: 'other',
        transport: 'http',
        via: 'direct',
        url: 'https://other.example',
        tools: [],
        authType: 'none',
        on: true,
      })
      WMCP.setPerm('read', false)
      localStorage.removeItem('yowen_supabase_auth_v1')
    })
    await page.reload()
    await scripts()
    assert.equal(await page.evaluate(() => WMCP.server('service').auth), 'private-bearer')
    assert.equal(await page.evaluate(() => WMCP.gate('read').ok), true)
  } finally {
    await browser.close()
  }
})
test('real drag, wire editing, autosave, selection, zoom and 1,000-node viewport rendering', async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH || (!existsSync(chromium.executablePath()) ? '/usr/bin/chromium' : undefined),
  })
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) => {
      const url = new URL(r.request().url())
      const path = fileURLToPath(new URL('../../..' + url.pathname, import.meta.url))
      return url.origin === origin && existsSync(path)
        ? r.fulfill({ path, ...(path.endsWith('mjs') ? { contentType: 'application/javascript' } : {}) })
        : r.abort()
    })
    const click = (action) =>
      page
        .locator('[data-action="' + action + '"]:visible')
        .first()
        .click()
    const mouseTo = async (el, dx = 0, dy = 0) => {
      const b = await el.boundingBox()
      await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps: 6 })
    }
    await page.goto(origin + '/os/Flow.html')
    const node = (i) => page.locator('.node').nth(i)
    await node(0).waitFor()
    await node(0).click()
    await page.fill('#label', '開始測試')
    await click('save')
    await page.waitForFunction(() => document.querySelector('#saved').textContent === '已儲存')
    await page.reload()
    await page.locator('.node b', { hasText: '開始測試' }).waitFor()
    await node(0).click()
    await click('unlink')
    await page.waitForFunction(() => document.querySelectorAll('.wire').length === 4)
    await mouseTo(node(0).locator('.out'))
    await page.mouse.down()
    await mouseTo(node(1).locator('.in'))
    await page.locator('.wire.preview').waitFor({ state: 'attached' })
    await page.mouse.up()
    await page.waitForFunction(
      () => document.querySelectorAll('.wire').length === 5 && !document.querySelector('.wire.preview'),
    )
    const before = await node(1).boundingBox()
    await mouseTo(node(1))
    await page.mouse.down()
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2 - 40, { steps: 5 })
    await page.locator('line.guide').first().waitFor({ state: 'attached' })
    await page.mouse.up()
    assert.ok(Math.abs(before.y - (await node(1).boundingBox()).y) > 24)
    await page.keyboard.press('Control+a')
    await page.waitForFunction(() => document.querySelectorAll('.node.selected').length === 5)
    await click('group')
    await page.waitForFunction(() => document.querySelector('.node .meta').innerText.includes('▣'))
    await click('group')
    await page.waitForFunction(() => !document.querySelector('.node .meta').innerText.includes('▣'))
    await click('save')
    await page.evaluate(async () => {
      const { chain } = await import('/os/flow/graph.mjs')
      const { db, local } = await import('/os/flow/browser.mjs')
      const g = chain('千節點測試', ...Array.from({ length: 999 }, () => 'data'))
      g.nodes.forEach((n, i) => {
        n.x = (i % 40) * 256
        n.y = Math.floor(i / 40) * 134
      })
      await local.save('massive', g)
      localStorage.setItem('warmth.flow.last.' + db.scope, 'massive')
    })
    await page.reload()
    await page.waitForFunction(
      () =>
        document.querySelector('#name').value === '千節點測試' &&
        document.querySelectorAll('#map g rect').length === 1000,
    )
    for (let i = 0; i < 6; i++) await click('plus')
    await page.waitForFunction(() => document.querySelectorAll('.node').length < 100)
    const stats = await page.evaluate(async () => {
      const v = document.querySelector('#viewport'),
        pos = v.getBoundingClientRect(),
        times = []
      let last = performance.now()
      for (let i = 0; i < 40; i++) {
        v.dispatchEvent(
          new WheelEvent('wheel', {
            deltaY: i % 2 ? 30 : -30,
            clientX: pos.left + 300,
            clientY: pos.top + 240,
            cancelable: true,
          }),
        )
        await new Promise(requestAnimationFrame)
        const t = performance.now()
        if (i >= 4) times.push(t - last)
        last = t
      }
      times.sort((a, b) => a - b)
      return {
        visible: document.querySelectorAll('.node').length,
        p50: Math.round(times[17] * 10) / 10,
        p95: Math.round(times[34] * 10) / 10,
      }
    })
    console.log('1,000-node canvas, headless Chromium, 36 zoom frame intervals (ms)', stats)
    assert.ok(stats.visible > 0 && stats.visible < 100)
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})

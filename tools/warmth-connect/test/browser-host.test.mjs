import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import { setTimeout as untilNext } from 'node:timers/promises'
import { chromium } from 'playwright'
import { build, configuration } from '../server.ts'
import { remote } from '../../../os/flow/remote.mjs'

async function listen(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return server.address().port
}
async function until(fn) {
  for (let i = 0; i < 150; i++) {
    const value = await fn()
    if (value) return value
    await untilNext(100)
  }
  throw Error('沒有收到預期的工作流狀態')
}
test('Chromium connects to a real loopback host, approves MCP Stdio, closes the tab and recovers results on reconnect', async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'flow-browser-'))
  const http = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    const src = new URL('../../..' + url.pathname, import.meta.url)
    const type = {
      '.html': 'text/html',
      '.mjs': 'application/javascript',
      '.js': 'application/javascript',
      '.css': 'text/css',
    }[extname(url.pathname)]
    if (
      !type ||
      !existsSync(src) ||
      !statSync(src).isFile() ||
      !/^\/(?:os\/|vendor\/|yw-idn.js)/.test(url.pathname)
    ) {
      res.writeHead(404)
      res.end()
      return
    }
    res.setHeader('Content-Type', type + '; charset=utf-8')
    res.end(readFileSync(src))
  })
  const origin = 'http://127.0.0.1:' + (await listen(http))
  const helper = createServer()
  const port = await listen(helper)
  await new Promise((resolve) => helper.close(resolve))
  const token = (process.env.TEST_HOST_TOKEN = randomBytes(32).toString('hex'))
  const host = build(
    configuration.parse({
      port,
      origins: [origin],
      workspaces: [{ account: 'Test', workspace: 'home', tokenEnv: 'TEST_HOST_TOKEN', native: true }],
    }),
    join(tmp, 'gateway.sqlite'),
    randomBytes(32),
  )
  const backend = remote(port, token)
  let browser
  t.after(async () => {
    await browser?.close()
    http.closeAllConnections()
    http.close()
    await host.close()
    delete process.env.TEST_HOST_TOKEN
    rmSync(tmp, { recursive: true, force: true })
  })
  await host.listen()
  await until(async () => (await backend.tools()).length)
  browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH || (!existsSync(chromium.executablePath()) ? '/usr/bin/chromium' : undefined),
  })
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
  const errors = []
  let page
  const click = (a, id) =>
    page
      .locator('[data-action="' + a + '"]' + (id ? '[data-id="' + id + '"]' : '') + ':visible')
      .first()
      .click()
  async function connect() {
    page = await ctx.newPage()
    page.setDefaultTimeout(9000)
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(origin + '/os/Flow.html')
    await page.locator('.node').first().waitFor()
    await click('more')
    await click('worker')
    await page.fill('#port', String(port))
    await page.fill('#key', token)
    await click('attach')
    await page.locator('#project', { hasText: '背景主機' }).waitFor()
    await page.locator('[data-action=add][data-id="tool:native/warmth.time"]').waitFor()
    assert.equal(
      await page.evaluate(
        (token) =>
          [
            JSON.stringify(localStorage),
            JSON.stringify(sessionStorage),
            document.body.innerHTML,
            document.querySelector('#key')?.value || '',
          ].some((value) => value.includes(token)),
        token,
      ),
      false,
    )
  }
  await connect()
  await click('projects')
  await click('new')
  await page.fill('#name', '主機離線測試')
  await page.locator('.node').first().click()
  await click('add', 'tool:native/warmth.time')
  await click('add', 'delay')
  await click('add', 'output')
  await click('publish')
  await page.waitForFunction(() => document.querySelector('#saved').textContent.includes('v1'))
  await click('run')
  await click('launch')
  await click('review')
  await page
    .locator('#modal[open]')
    .getByText(/warmth.time/)
    .first()
    .waitFor()
  await click('approve')
  await page.locator('#modal').waitFor({ state: 'hidden' })
  const pending = await until(async () =>
    (await backend.recent()).find((r) => r.status === 'Running' || r.status === 'Queued'),
  )
  await page.close()
  const completed = await until(async () => {
    const r = await backend.get('runs', pending.id)
    return r.status === 'Completed' && r
  })
  const result = Object.values(completed.steps).find((s) => s.source === 'native/warmth.time')
  assert.ok(result.output.iso)
  assert.ok(Number.isFinite(Date.parse(result.output.iso)))
  assert.equal((await backend.list('audit')).filter((l) => l.action === 'mcp.dispatch').length, 1)
  await connect()
  await click('trace', pending.id)
  await page.locator('#debug details[open]', { hasText: result.output.iso }).waitFor()
  if (process.env.FLOW_SHOTS) await page.screenshot({ path: process.env.FLOW_SHOTS + '/host.png' })
  assert.deepEqual(errors, [])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

// Run the actual local SQLite shell, WARMTH OS windows and their bridge under a
// separate throwaway browser profile. No requests may leave this loopback origin.
async function shell(t, remote = false) {
  const root = resolve(fileURLToPath(new URL('../../../', import.meta.url)))
  const types = {
    '.mjs': 'text/javascript',
    '.js': 'text/javascript',
    '.html': 'text/html',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.wasm': 'application/wasm',
    '.json': 'application/json',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
  }
  const server = createServer(async (req, res) => {
    const path = resolve(root, '.' + new URL(req.url, 'http://localhost').pathname)
    if (!path.startsWith(root + sep)) return res.writeHead(403).end()
    try {
      const data = await readFile(path)
      res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }).end(data)
    } catch {
      res.writeHead(404).end()
    }
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const origin = 'http://127.0.0.1:' + server.address().port
  t.after(() => server.close())
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH || (!existsSync(chromium.executablePath()) ? '/usr/bin/chromium' : undefined),
  })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, serviceWorkers: 'block' })
  page.setDefaultTimeout(20000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (r) =>
    r
      .request()
      .url()
      .startsWith(origin + '/')
      ? r.continue()
      : r.abort(),
  )
  await page.addInitScript((remote) => {
    if (window !== top || !location.protocol.startsWith('http')) return
    const auth = remote ? { supabaseUrl: location.origin, supabasePublishableKey: 'test' } : {}
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => auth, set() {} })
    if (remote) sessionStorage.setItem('warmth.notice.shown', '1')
    if (remote)
      for (const key of ['warmth.beta.welcome.v1', 'warmth.guide.offer.v1']) localStorage.setItem(key, '1')
    if (remote)
      localStorage.setItem(
        'yowen_supabase_auth_v1',
        JSON.stringify({
          user: { id: 'u_test' },
          access_token: 'test',
          expires_at: Date.now() / 1000 + 3600,
        }),
      )
    localStorage.setItem('warmth.intro.v3', '1')
    localStorage.setItem('warmth.intro.seen', '1')
    localStorage.setItem('warmth.create.auto', 'off')
    localStorage.setItem('yowen_session', JSON.stringify({ id: 'u_test', login: 'tester', nick: '測試' }))
    sessionStorage.setItem('warmth.intro.session', '1')
    Object.defineProperty(navigator, 'deviceMemory', { value: 8 })
    Object.defineProperty(navigator, 'connection', { value: null })
  }, remote)
  if (remote) await page.route('**/auth/v1/user', (r) => r.fulfill({ json: { id: 'u_test' } }))
  await page.goto(origin + '/index.html?from=intro')
  await page.waitForFunction(
    () => window.WarmthOS && window.YWVecMem?._app() && document.querySelector('.wos-win.ready'),
  )
  const shot = async (name) => {
    if (process.env.FLOW_SHOTS) await page.screenshot({ path: process.env.FLOW_SHOTS + '/' + name + '.png' })
  }
  return { page, errors, shot }
}

// The inner document can be visible while WARMTH OS is still sliding it in.
// During that interval the shell intentionally routes pointer input to itself.
// Check the *outer* frame as well as the app before sending real mouse input.
async function interactive(page, target) {
  await page.waitForFunction((name) => {
    const frame = document.querySelector('.wos-win.top.ready iframe.wos-frame')
    if (!frame?.src.includes('/' + name) || frame.closest('.wos-moving')) return false
    if (getComputedStyle(frame).pointerEvents === 'none' || frame.getAnimations().length) return false
    const doc = frame.contentDocument
    if (!doc || doc.readyState === 'loading') return false
    return name !== 'Flow.html' || !!doc.querySelector('#studio[aria-busy="false"]:not([inert])')
  }, target)
}

test('WARMTH OS desktop widget opens the exact pinned version without launching it and uses the real personal vocabulary store', async (t) => {
  const { page, errors, shot } = await shell(t)
  const frame = (type) => page.frameLocator('.wos-win.top.ready iframe[src*="' + type + '"]')
  const home = frame('Home.dc.html')
  const flow = frame('Flow.html')
  const button = (key) => flow.locator('[data-action="' + key + '"]:visible').first()
  const click = (key) => button(key).click()
  const homeFrame = page.frames().find((f) => f.url().includes('/Home.dc.html'))
  assert.ok(homeFrame)
  await homeFrame.waitForFunction(() => window.WOS?.instance()?.WT?.flow)
  const content = await page.evaluate(async () => {
    const r = await fetch('/api/life/vocab', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ word: 'book', meaning: '書' }),
    })
    if (!r.ok) throw Error('無法建立測試單字')
    return r.json()
  })
  assert.ok(content.id)
  await homeFrame.evaluate(() => WOS.instance().wAdd('flow', 's'))
  await home.locator('.wk-flow').first().waitFor()
  await shot('widget-home')
  await page.evaluate(() => WarmthOS.nav('Flow.html'))
  await interactive(page, 'Flow.html')
  await flow.locator('.node').first().waitFor()
  await click('templates')
  await flow.locator('#findTemplate').fill('個人單字複習')
  await click('template')
  await flow.locator('#modal').waitFor({ state: 'hidden' })
  assert.equal(await flow.locator('#name').inputValue(), '個人單字複習')
  await click('publish')
  await flow.locator('#saved', { hasText: 'v1' }).waitFor()
  await click('more')
  await click('widgetSettings')
  await click('pinLatest')
  await flow.locator('#dialogbody', { hasText: '已釘選' }).waitFor()
  await click('dismiss')
  await flow.locator('#name').fill('已更新的單字本')
  await click('publish')
  await flow.locator('#saved', { hasText: 'v2' }).waitFor()
  await page.evaluate(() => WarmthOS.home())
  await interactive(page, 'Home.dc.html')
  await home.locator('.wk-flow a').first().click()
  await interactive(page, 'Flow.html')
  await flow.locator('#modal[open] #dialogbody', { hasText: '使用發布版本 v1' }).waitFor()
  assert.equal(await flow.locator('#debug [data-action=trace]').count(), 0)
  await shot('widget-run')
  await click('launch')
  await click('review')
  await flow.locator('#modal[open] #dialogbody', { hasText: '單字本' }).waitFor()
  await click('approve')
  await flow.locator('#debug .badge', { hasText: '已完成' }).waitFor()
  assert.match(await flow.locator('#debug details[open]').first().innerText(), /book · 書/)
  assert.deepEqual(errors, [])
})

test('an actual SQLite vocabulary update triggers one OS subscription, with no raw study data in the event or workflow input', async (t) => {
  const { page, errors } = await shell(t)
  const flow = page.frameLocator('.wos-win.top.ready iframe[src*="Flow.html"]')
  await page.evaluate(() => WarmthOS.nav('Flow.html'))
  await interactive(page, 'Flow.html')
  await flow.locator('.node').first().waitFor()
  const click = (a, id = '') =>
    flow
      .locator('[data-action="' + a + '"]' + (id ? '[data-id="' + id + '"]' : '') + ':visible')
      .first()
      .click()
  await click('publish')
  await flow.locator('#saved', { hasText: 'v1' }).waitFor()
  await click('tab', 'schedules')
  await click('schedule')
  await flow.locator('#frequency').selectOption('app-vocab')
  await flow.locator('#taskmessage').fill('新增練習')
  await flow.locator('#maxRuns').fill('1')
  await click('plan')
  await flow.locator('#debug .record', { hasText: '單字本新增項目' }).waitFor()
  const event = await page.evaluate(async () => {
    const delivery = new Promise((ok, no) => {
      const timeout = setTimeout(() => no(Error('沒有收到應用事件')), 8000)
      const release = WarmthOS.subscribe((e) => {
        if (e.type !== 'flow_source') return
        clearTimeout(timeout)
        release()
        ok(e)
      })
    })
    for (const word of ['secret-word', 'other-word']) {
      const r = await fetch('/api/life/vocab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ word, meaning: 'private value' }),
      })
      if (!r.ok) throw Error('新增單字失敗')
    }
    return delivery
  })
  assert.equal(event.source, 'vocab')
  assert.doesNotMatch(JSON.stringify(event), /secret-word|private value/)
  await click('tab', 'runs')
  await flow.locator('#debug .badge', { hasText: '已完成' }).waitFor()
  assert.equal(await flow.locator('[data-action=trace]').count(), 1)
  await click('trace')
  await flow.locator('#debug details[open]', { hasText: '新增練習' }).waitFor()
  assert.doesNotMatch(await flow.locator('#debug').innerText(), /secret-word|private value/)
  assert.deepEqual(errors, [])
})

test('real direct chat handles slash commands once, sends pointer cards without output, and opens the matching draft and execution', async (t) => {
  const { page, errors, shot } = await shell(t)
  const post = (path, body) =>
    page.evaluate(
      async ({ path, body }) => {
        const res = await fetch('/api/' + path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        const data = await res.json()
        if (!res.ok) throw Error(data.error || String(res.status))
        return data
      },
      { path, body },
    )
  const person = await post('characters', {
    name: '流程測試',
    kind: 'custom',
    data: { persona: '細心', age: 23 },
  })
  const cid = person.character.id,
    room = person.conversationId,
    path = 'conversations/' + room + '/messages'
  assert.ok(cid && room)
  const create = { text: '/建立流程 我的第一個工作流 閱讀 筆記', operationId: 'operation_command_001' }
  const a = await post(path, create)
  assert.equal(a.meta?.flowCommand, true)
  assert.ok(a.meta.noMem)
  assert.equal((await post(path, create)).dup, true)
  const read = () => page.evaluate(async (p) => (await fetch('/api/' + p)).json(), path)
  const waitForCard = async (kind) => {
    await page.evaluate(
      async ({ path, kind }) => {
        for (let i = 0; i < 96; i++) {
          const items = await (await fetch('/api/' + path)).json()
          if (items.some((m) => m.meta?.action?.type === 'flow' && m.meta.action.target === kind)) return
          await new Promise((resolve) => setTimeout(resolve, 100))
        }
        throw Error('卡片未出現 · ' + kind + ' · ' + document.body.innerText.slice(-240))
      },
      { path, kind },
    )
  }
  await waitForCard('draft')
  const cards = async () => (await read()).filter((m) => m.meta?.action?.type === 'flow')
  const [draft] = await cards()
  assert.equal(draft.meta.action.actor, cid)
  assert.ok(draft.meta.noMem)
  assert.equal(draft.meta.action.ref, 'draft_' + a.id)
  const frame = (kind) => page.frameLocator('.wos-win.top.ready iframe[src*="' + kind + '"]')
  const flow = frame('Flow.html')
  const main = frame('Main.dc.html')
  async function chat() {
    await page.evaluate(() => WarmthOS.nav('Main.dc.html'))
    await interactive(page, 'Main.dc.html')
    await main.locator('body').waitFor()
    const inner = page.frames().find((f) => f.url().includes('/Main.dc.html'))
    await inner.waitForFunction((id) => window.WOS?.instance()?.__live?.keyOfConv?.[id], room)
    assert.ok(await inner.evaluate((id) => WOS.instance().__openConv(id), room))
    await main.locator('.xp-flow').first().waitFor()
  }
  await chat()
  await main.locator('.xp-flow').first().click()
  await interactive(page, 'Flow.html')
  await flow.locator('.node').first().waitFor()
  await page.waitForFunction(
    () =>
      document.querySelector('.wos-win.top.ready iframe')?.contentDocument?.querySelector('#name')?.value ===
      '閱讀 筆記',
  )
  await flow.locator('[data-action="publish"]:visible').click()
  await flow.locator('#saved', { hasText: 'v1' }).waitFor()
  assert.equal(await page.locator('.wos-win.top .wos-crumb').isVisible(), false)
  await flow.locator('#back').click()
  await interactive(page, 'Main.dc.html')
  await main.locator('body').waitFor()
  const run = { text: '/工作流 「閱讀 筆記」 測試內容', operationId: 'operation_command_002' }
  const b = await post(path, run)
  assert.equal((await post(path, run)).dup, true)
  await waitForCard('run')
  const pointers = await cards()
  assert.equal(pointers.length, 2)
  assert.equal(pointers[1].meta.action.ref, 'chat_' + b.id)
  assert.doesNotMatch(JSON.stringify(pointers), /測試內容|收到「/)
  await main.locator('.xp-flow').nth(1).waitFor()
  await shot('chat-result')
  await main.locator('.xp-flow').nth(1).click()
  await interactive(page, 'Flow.html')
  await flow.locator('#debug .badge', { hasText: '完成' }).waitFor()
  await flow.locator('#debug pre', { hasText: '收到「測試內容」' }).first().waitFor()
  await shot('chat-trace')
  const state = await page.evaluate(async () => {
    const { db } = await import('/os/flow/browser.mjs')
    return (await db.list('runs')).map((r) => r.status)
  })
  assert.deepEqual(state, ['Completed'])
  assert.deepEqual(errors, [])
})

// Separate origins, databases, OS shells and real user gestures. Forward only encrypted
// SDK frames over the test runner and keep provider authentication off the network.
test('WARMTH Remote requires both devices, previews text, downloads once, revokes and never falls back to the local device', async (t) => {
  const { page: a, errors: ea, shot } = await shell(t, true)
  const { page: b, errors: eb } = await shell(t, true)
  await b.setViewportSize({ width: 390, height: 844 })
  const person = await a.evaluate(async () =>
    (
      await fetch('/api/characters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '裝置測試', kind: 'custom', data: { persona: '細心', age: 23 } }),
      })
    ).json(),
  )
  const role = person.character.id
  const input = '讀書清單\n第一章 標題=地理 <b>預習</b>'
  let downloads = 0
  a.on('download', () => downloads++)
  b.on('download', () => downloads++)
  const frame = (p) => p.frameLocator('.wos-win.top.ready iframe[src*="PhoneAgent.html"]')
  const act = (p, id) => frame(p).locator('[data-rm="link-' + id + '"]')
  for (const [page, peer] of [
    [a, b],
    [b, a],
  ]) {
    await page.exposeFunction('relayFrame', async (topic, payload) => {
      assert.ok(!JSON.stringify({ topic, payload }).includes('讀書清單'))
      await peer.evaluate(
        ({ topic, payload }) => {
          if (window.topic === topic) window.inbound({ payload })
        },
        { topic, payload },
      )
      return 'ok'
    })
    await page.evaluate(() => {
      window.supabase = {
        createClient() {
          return {
            channel(topic) {
              window.topic = topic
              return {
                on(type, config, cb) {
                  window.inbound = cb
                },
                subscribe(cb) {
                  cb('SUBSCRIBED')
                },
                send({ payload }) {
                  return window.relayFrame(topic, payload)
                },
              }
            },
            removeChannel: async () => {},
            realtime: { disconnect() {} },
          }
        },
      }
      WarmthOS.nav('PhoneAgent.html')
    })
    await interactive(page, 'PhoneAgent.html')
    await act(page, 'receive').waitFor()
  }
  await shot('remote')
  await act(b, 'receive').click()
  await b.waitForFunction(() => YWPhoneAgent.link.state().phase !== 'opening')
  assert.equal(await b.evaluate(() => YWPhoneAgent.link.state().phase), 'waiting')
  const secret = await frame(b).locator('[data-peer-secret]').innerText()
  await act(a, 'input').click()
  await frame(a).locator('[data-peer-person]').selectOption(role)
  await frame(a).locator('[data-peer-code]').fill(secret)
  await act(a, 'join').click()
  const check = await frame(b).locator('[data-peer-check]').innerText()
  assert.match(check, /^[0-9A-F]{6}$/)
  assert.equal(await frame(a).locator('[data-peer-check]').innerText(), check)
  await act(b, 'accept').click()
  await a.waitForFunction(() => YWPhoneAgent.link.state().phase === 'active')
  const notes = await a.evaluate((role) => [YWPhoneAgent.note(role), YWPhoneAgent.note('unrelated')], role)
  assert.match(notes[0], /跨機 文字檔/)
  assert.doesNotMatch(notes[1], /跨機/)
  const propose = (id, text) =>
    a.evaluate(
      ({ id, text, person }) =>
        YWPhoneAgent.handleMessage({
          id,
          sender: person.character.id,
          kind: 'text',
          content: '請確認。[[手機 ' + text + ']]',
          conversationId: person.conversationId,
          createdAt: Date.now(),
        }),
      { id, text, person },
    )
  const card = (p) => p.locator('.ywp-card.on[role="alertdialog"]')
  const click = (p, k) =>
    card(p)
      .locator('[data-k="' + k + '"]')
      .click()
  const request = '跨機 文字檔=' + input
  assert.equal(await propose('remote-1', request), true)
  assert.equal(await card(a).locator('pre').textContent(), input)
  assert.equal(await card(b).count(), 0)
  await click(a, 'yes')
  assert.equal(await card(b).locator('pre').textContent(), input)
  assert.equal(downloads, 0)
  if (process.env.FLOW_SHOTS)
    await b.screenshot({ animations: 'disabled', path: process.env.FLOW_SHOTS + '/remote-confirm.png' })
  const done = b.waitForEvent('download')
  await click(b, 'yes')
  const file = await done
  assert.equal(file.suggestedFilename(), 'warmth-note.txt')
  assert.equal(await readFile(await file.path(), 'utf8'), input)
  await a.waitForFunction(() => YWPhoneTools.log[0]?.code === 'sent')
  assert.equal(await propose('remote-1', request), false)
  for (const page of [a, b]) {
    const saved = await page.evaluate(() => JSON.stringify({ log: YWPhoneTools.log, storage: localStorage }))
    assert.doesNotMatch(saved, /讀書清單/)
    assert.ok(!saved.includes(secret.replaceAll(' ', '')))
  }
  await propose('remote-2', request)
  await click(a, 'yes')
  await card(b).waitFor()
  await b.evaluate(() => YWPhoneTools.stopAll())
  await a.waitForFunction(() => YWPhoneAgent.link.state().phase === 'idle')
  await card(b).waitFor({ state: 'hidden' })
  const grant = frame(a).locator('[data-rm-char="' + role + '"]')
  await grant.check()
  assert.match(await a.evaluate((id) => YWPhoneAgent.note(id), role), /手機 文字檔/)
  await propose('remote-3', request)
  await a.locator('.ywp-card.on.deny').waitFor()
  assert.equal(await card(a).count(), 0)
  await propose('local-1', '文字檔=' + input)
  await card(a).waitFor()
  await a.evaluate((id) => YWPhoneAgent.setPerm(id, 'device', false), role)
  await card(a).waitFor({ state: 'hidden' })
  assert.equal(downloads, 1)
  assert.deepEqual([...ea, ...eb], [])
})

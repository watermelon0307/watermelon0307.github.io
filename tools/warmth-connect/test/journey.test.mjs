import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright')
const origin = 'https://warmth.test'
async function studio(t) {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH || (!existsSync(chromium.executablePath()) ? '/usr/bin/chromium' : undefined),
  })
  t.after(() => browser.close())
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(7500)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('dialog', (d) => d.accept())
  await page.route('**/*', (r) => {
    const url = new URL(r.request().url())
    const path = fileURLToPath(new URL('../../..' + url.pathname, import.meta.url))
    return url.origin === origin && existsSync(path)
      ? r.fulfill({ path, ...(path.endsWith('mjs') ? { contentType: 'application/javascript' } : {}) })
      : r.abort()
  })
  const click = (a, id) =>
    page
      .locator('[data-action="' + a + '"]' + (id ? '[data-id="' + id + '"]' : '') + ':visible')
      .first()
      .click()
  const shot = async (name) => {
    if (process.env.FLOW_SHOTS) await page.screenshot({ path: process.env.FLOW_SHOTS + '/' + name + '.png' })
  }
  const publish = async () => {
    await click('publish')
    await page.waitForFunction(() => document.querySelector('#saved').textContent.includes('v1'))
  }
  const open = async (name) => {
    await click('templates')
    await page.fill('#findTemplate', name)
    await click('template')
    await page.waitForFunction((name) => document.querySelector('#name').value === name, name)
  }
  await page.goto(origin + '/os/Flow.html')
  await page.locator('.node').first().waitFor()
  return { page, errors, click, shot, publish, open }
}
test('an older tab blocking database upgrade shows a recovery action, then reloads a working editor', async (t) => {
  const { page, errors, publish } = await studio(t)
  const other = await page.context().newPage()
  await other.route('**/*', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Old tab</title>' }),
  )
  // The active Studio now reloads itself on an account change. Keep the
  // editor out of the way while the old tab acquires its version-1 handle.
  await page.goto('about:blank')
  await other.goto(origin + '/old-tab')
  await other.evaluate(() => localStorage.setItem('yowen_session', JSON.stringify({ id: 'upgrading' })))
  // Both versions must open the same physical, account-scoped database.
  await other.addScriptTag({ path: fileURLToPath(new URL('../../../yw-idn.js', import.meta.url)) })
  await other.evaluate(async () => {
    await new Promise((resolve, reject) => {
      const req = indexedDB.open('warmth.flow.v1.local:upgrading', 1)
      req.onsuccess = () => {
        window.oldConnection = req.result
        resolve()
      }
      req.onerror = () => reject(req.error)
    })
  })
  await page.goto(origin + '/os/Flow.html')
  await page.locator('#startupIssue[open]', { hasText: '其他視窗正在使用舊資料庫' }).waitFor()
  assert.equal(await page.locator('#studio').evaluate((el) => el.inert), true)
  await other.close()
  await page.locator('#startupIssue button').click()
  await page.locator('#studio[aria-busy="false"]:not([inert]) .node').first().waitFor()
  await publish()
  assert.deepEqual(errors, [])
})
test('category and template favorites, real CSV upload, calculation, skill ZIP export and import', async (t) => {
  const { page, errors, click, shot, publish } = await studio(t)
  assert.equal(await page.locator('#category option').count(), 20)
  await page.selectOption('#category', 'data')
  await click('favorite', 'csv')
  await page.reload()
  await page.locator('.node').first().waitFor()
  await page.selectOption('#category', 'starred')
  await page.locator('[data-action=add][data-id=csv]').waitFor()
  await click('templates')
  await shot('templates')
  await page.fill('#findTemplate', '學習時數統計')
  await click('favorite', 'template:學習時數統計')
  await page.selectOption('#templateCategory', '收藏')
  await click('template')
  await page.waitForFunction(() => document.querySelector('#name').value === '學習時數統計')
  await publish()
  await click('run')
  await page.setInputFiles('#inputFile', {
    name: 'study.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('科目,時數\n數學,2.5\n英文,4'),
  })
  await page.waitForFunction(() => document.querySelector('#message').value.includes('英文'))
  await click('launch')
  await page.locator('#debug .badge', { hasText: '已完成' }).waitFor()
  assert.match(await page.locator('#debug details[open]').first().innerText(), /6\.5/)
  await click('tab', 'skills')
  await click('skill')
  await page.fill('#md', '# 複習\n統計本週學習時間')
  await click('pack')
  await page.locator('[data-action=skillExport]').waitFor()
  const pending = page.waitForEvent('download')
  await click('skillExport')
  const download = await pending
  assert.match(download.suggestedFilename(), /skill\.zip$/)
  await click('import')
  await page.setInputFiles('#package', {
    name: 'study.zip',
    mimeType: 'application/zip',
    buffer: await (await download.createReadStream()).toArray().then((a) => Buffer.concat(a)),
  })
  await click('read')
  await page.locator('[data-action=skillOpen]').nth(1).waitFor()
  await click('skillOpen')
  assert.match(await page.inputValue('#md'), /本週學習時間/)
  await shot('skill')
  assert.deepEqual(errors, [])
})
test('event subscription, pause across reload, resume, execution history and one-run limit', async (t) => {
  const { page, errors, click, publish } = await studio(t)
  await publish()
  await click('tab', 'schedules')
  await click('schedule')
  await page.selectOption('#frequency', 'event')
  await page.fill('#event', 'update')
  await page.fill('#maxRuns', '1')
  await click('plan')
  await click('toggle')
  await page.getByRole('button', { name: '啟用', exact: true }).waitFor()
  await page.reload()
  await page.locator('.node').first().waitFor()
  await click('tab', 'schedules')
  await page.getByRole('button', { name: '啟用', exact: true }).click()
  await page.getByRole('button', { name: '暫停', exact: true }).waitFor()
  await click('event')
  await page.fill('#eventBody', '讀完第三章')
  await click('emit')
  await page.locator('#debug .badge', { hasText: '已完成' }).waitFor()
  await click('trace')
  await page.locator('#debug details[open]', { hasText: '讀完第三章' }).waitFor()
  await click('tab', 'schedules')
  await page.locator('#debug .record', { hasText: '1／1' }).waitFor()
  assert.equal(await page.locator('[data-action=toggle]').count(), 0)
  await click('event')
  await click('emit')
  await page.locator('[data-action=trace]').waitFor()
  assert.equal(await page.locator('[data-action=trace]').count(), 1)
  assert.deepEqual(errors, [])
})
test('TRPG save confirmation and ANGEL.NET explicit native draft hand-off', async (t) => {
  const { page, errors, click, publish, open } = await studio(t)
  await page.evaluate(() =>
    localStorage.setItem(
      'warmth.trpg.saves',
      JSON.stringify([
        { id: 's1', title: '風景', visited: [1, 2], party: ['private-person'], log: ['secret-text'] },
      ]),
    ),
  )
  await open('跑團存檔進度')
  await page.locator('.node', { hasText: '跑團存檔進度' }).click()
  await page.selectOption('#savegame', 's1')
  await publish()
  await click('run')
  await click('launch')
  await click('review')
  await page.locator('#modal[open] #dialogbody', { hasText: '風景' }).waitFor()
  await click('approve')
  await page.locator('#debug .badge', { hasText: '已完成' }).waitFor()
  assert.doesNotMatch(await page.locator('#debug').textContent(), /secret-text|private-person/)
  await open('ANGEL.NET 貼文草稿')
  await publish()
  await click('run')
  await page.fill('#message', '今天學習了新單字')
  await click('launch')
  await click('review')
  await click('approve')
  await page.locator('#debug .badge', { hasText: '已完成' }).waitFor()
  const draft = () => page.evaluate(() => WOS.draftStore('angel', 500).get('compose'))
  assert.equal(await draft(), '')
  await page.locator('summary', { hasText: 'ANGEL.NET 草稿' }).click()
  await click('angelDraft')
  await page.waitForFunction(() => WOS.draftStore('angel', 500).get('compose') !== '')
  assert.equal(await draft(), '今天學習了新單字')
  await click('angelDraft')
  await page
    .locator('#toast', { hasText: '已經有草稿' })
    .or(page.locator('#toast', { hasText: '已有草稿' }))
    .waitFor()
  assert.deepEqual(errors, [])
})

test('editing the same draft in two tabs offers a copy instead of overwriting', async (t) => {
  const { page, click, errors } = await studio(t)
  const other = await page.context().newPage()
  other.setDefaultTimeout(7000)
  // Route the second page through the same real static sources.
  await other.route('**/*', (r) => {
    const url = new URL(r.request().url()),
      path = fileURLToPath(new URL('../../..' + url.pathname, import.meta.url))
    return url.origin === origin && existsSync(path)
      ? r.fulfill({ path, ...(path.endsWith('mjs') ? { contentType: 'application/javascript' } : {}) })
      : r.abort()
  })
  await other.goto(origin + '/os/Flow.html')
  await other.locator('.node').first().waitFor()
  await page.fill('#name', '原視窗新名稱')
  await click('save')
  await page.waitForFunction(() => document.querySelector('#saved').textContent === '已儲存')
  await other.fill('#name', '第二份編輯')
  // The editor auto-saves after 480ms. On a busy device it may have
  // opened the conflict dialog before a second click reaches the toolbar.
  // Wait for the actual stale revision response and verify both copies.
  await other.locator('#modal[open] [data-action=saveCopy]').click()
  await other.waitForFunction(() => document.querySelector('#name').value.includes('副本'))
  await click('projects')
  await page.locator('#dialogbody', { hasText: '第二份編輯 副本' }).waitFor()
  assert.match(await page.locator('#dialogbody').textContent(), /原視窗新名稱/)
  assert.deepEqual(errors, [])
})

test('a role-authorized read-only search filters private states, clears on close and keeps raw results out of logs', async (t) => {
  const { page, errors, click, shot } = await studio(t)
  await page.route('**/api/characters', (r) => r.fulfill({ json: [{ id: 'reader', name: '讀者' }] }))
  let reads = 0
  await page.route('**/api/characters/reader/memories?view=recall', (r) => {
    reads++
    return r.fulfill({
      json: {
        memories: [
          {},
          { retracted: true },
          { state: '待你同意' },
          { kind: 'dream' },
          { supersededBy: 'new' },
        ].map((row, i) => ({
          id: 'm' + i,
          content: '草木 ' + (i ? '不應顯示' : '薄荷茶 <mark>'),
          createdAt: Date.now(),
          ...row,
        })),
      },
    })
  })
  await page.evaluate(() => {
    const tool = WMCP.MEM.tools.find((t) => t.name === 'memory.search')
    WMCP.role.setLevel('reader', WMCP.MEM.id, tool, 0)
  })
  await click('more')
  await click('bridge')
  await page.selectOption('#searchActor', 'reader')
  assert.equal(await page.locator('#memoryChat').isChecked(), false)
  await page.fill('#lookup', '草木')
  await page.locator('#memorySearch button').click()
  await page.locator('#memoryAnswers', { hasText: '請先允許' }).waitFor()
  assert.equal(reads, 0)
  await page.evaluate(() => {
    const tool = WMCP.MEM.tools.find((t) => t.name === 'memory.search')
    WMCP.role.setLevel('reader', WMCP.MEM.id, tool, 1)
  })
  await page.locator('#memorySearch button').click()
  await page.locator('#memoryAnswers', { hasText: '薄荷茶' }).waitFor()
  assert.doesNotMatch(await page.locator('#memoryAnswers').innerText(), /不應顯示/)
  assert.equal(await page.locator('#memoryAnswers mark').count(), 0)
  assert.equal(reads, 1)
  await shot('bridge')
  await click('dismiss')
  await page.waitForFunction(
    () => !document.querySelector('#memoryAnswers')?.textContent && !document.querySelector('#lookup')?.value,
  )
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify(WMCP.logs())), /草木|薄荷茶/)
  assert.deepEqual(errors, [])
})

test('a changed server schema triggers review, anonymous diagnostics and a draft-only repair', async (t) => {
  const { page, errors, click, shot, publish } = await studio(t)
  await page.evaluate(() =>
    WMCP.saveSecure({
      id: 'src',
      name: '知識庫',
      via: 'direct',
      transport: 'http',
      url: 'https://example.org/mcp',
      authType: 'bearer',
      auth: 'canary-secret',
      on: true,
      okAt: Date.now(),
      info: { proto: '2026-07-28' },
      tools: [
        {
          name: 'search_memory',
          need: 'read',
          schema: { type: 'object', properties: { query: { type: 'string' } } },
        },
      ],
    }),
  )
  await page.reload()
  await page.locator('.node').first().waitFor()
  await click('projects')
  await click('new')
  await page.locator('.node').first().click()
  await click('add', 'tool:src/search_memory')
  await publish()
  assert.ok(await page.locator('#affected').isHidden())
  await page.evaluate(async () => {
    const s = WMCP.server('src')
    s.tools[0].schema.properties.limit = { type: 'integer', minimum: 1 }
    await WMCP.saveSecure(s)
  })
  await page.reload()
  await page.locator('#affected').click()
  await page.locator('#schemaQuery').waitFor({ state: 'attached' })
  await shot('diagnostics')
  const report = async () => {
    const waiting = page.waitForEvent('download')
    await click('downloadReport')
    const stream = await (await waiting).createReadStream()
    const raw = Buffer.concat(await stream.toArray()).toString()
    assert.doesNotMatch(raw, /example|canary|知識庫|search_memory|query|https/)
    const value = JSON.parse(raw)
    assert.equal(value.services[0].protocol, '2026-07-28')
    return value
  }
  assert.equal((await report()).affectedNodes, 2)
  await click('affected')
  await click('rebind')
  await click('confirmRebind')
  await page.locator('#affected').click()
  assert.equal((await report()).affectedNodes, 1)
  await click('dismiss')
  await page.goto(origin + '/os/Connect.html')
  await page.locator('.cn-studio').first().waitFor()
  await shot('console')
  assert.deepEqual(errors, [])
})

test('execution caps persist in the draft and stop extra actions at the published limit', async (t) => {
  const { page, click, publish, errors } = await studio(t)
  await click('settings')
  await page.locator('#limits summary').click()
  await page.fill('#cap-steps', '1')
  await click('applyGraph')
  await click('save')
  await page.reload()
  await page.locator('.node').first().waitFor()
  await click('settings')
  assert.equal(await page.locator('#cap-steps').inputValue(), '1')
  await publish()
  await click('run')
  await page.locator('#modal .danger', { hasText: '超出上限' }).waitFor()
  await click('launch')
  await page.locator('#debug .badge', { hasText: '失敗' }).waitFor()
  assert.match(await page.locator('#debug').innerText(), /步數上限/)
  assert.deepEqual(errors, [])
})

test('chat marker deduplicates across reloads and rechecks author, permissions and tool response before delivery', async (t) => {
  const { page, errors } = await studio(t)
  const actions = []
  let reads = 0,
    changeDuringRead = false
  await page.route('**/api/conversations/conv/action', (r) => {
    actions.push(r.request().postDataJSON())
    return r.fulfill({ json: {} })
  })
  let onRevoke
  const revoked = new Promise((resolve) => { onRevoke = resolve })
  await page.route('**/api/characters/reader/memories?view=recall', async (r) => {
    reads++
    if (changeDuringRead) {
      await page.evaluate(() => WMCP.setPerm('read', false))
      onRevoke()
    }
    await r.fulfill({ json: { memories: [{ id: 'one', content: '草木 薄荷茶', createdAt: Date.now() }] } })
  })
  async function inject() {
    await page.locator('.node').first().waitFor()
    await page.evaluate(() => {
      window.WarmthOS = { subscribe() {}, toast() {} }
      window.YWChatToolSource = (m) =>
        m.sender === 'reader' &&
        m.conversationId === 'conv' && {
          actor: 'reader',
          name: '讀者',
          recall: true,
          remember: true,
          current: () => true,
          reserve: () => ({ id: 'tool-' + m.id, close() {} }),
        }
    })
    await page.addScriptTag({ url: origin + '/os/mcp-agent.js' })
    await page.evaluate(() => {
      const t = WMCP.MEM.tools.find((t) => t.name === 'memory.search')
      WMCP.role.setLevel('reader', WMCP.MEM.id, t, 1)
    })
  }
  const deliver = (id, name = 'reader') =>
    page.evaluate(
      ({ id, name }) => {
        YWMcpAgent.note(name, '請回憶草木')
        return YWMcpAgent.handleMessage({
          conversationId: 'conv',
          id,
          sender: name,
          kind: 'text',
          content: '[[工具 伺服器=餘溫記憶 名稱=memory.search 參數={"query":"草木"}]]',
        })
      },
      { id, name },
    )
  await inject()
  const first = page.waitForResponse('**/api/conversations/conv/action')
  assert.ok(await deliver('m1'))
  await first
  assert.equal(actions[0].expectedCharacter, 'reader')
  assert.match(actions[0].text, /薄荷茶/)
  assert.doesNotMatch(actions[0].system, /薄荷茶/)
  await page.reload()
  await inject()
  await deliver('m1')
  await deliver('other', 'stranger')
  changeDuringRead = true
  // Revocation now aborts the in-flight fetch. No response is required.
  const next = page.waitForRequest('**/api/characters/reader/memories?view=recall')
  await deliver('m2')
  await next
  await revoked
  await page.evaluate(() => WMCP.setPerm('read', true))
  changeDuringRead = false
  await page.evaluate(() =>
    YWMcpAgent.handleMessage({ sender: 'user', content: '好', kind: 'text', conversationId: 'conv' }),
  )
  const last = page.waitForResponse('**/api/conversations/conv/action')
  await deliver('m3')
  await last
  assert.equal(reads, 3)
  assert.equal(actions.length, 2)
  assert.deepEqual(errors, [])
})

test('a real published Academy graph asks before reading and creates an importable calendar artifact', async (t) => {
  const { page, errors, open, publish, click } = await studio(t)
  await page.evaluate(() =>
    localStorage.setItem(
      'warmth.academy.v1',
      JSON.stringify({ L: { ja: { wr: ['private-text'], q: { q1: { n: 2, ok: 1 } }, mis: { x: {} } } } }),
    ),
  )
  await open('日語學習進度與複習安排')
  await publish()
  await click('run')
  await click('launch')
  await click('review')
  await page.locator('#dialogbody', { hasText: '語伴學院' }).waitFor()
  await click('approve')
  await click('review')
  await page.locator('#dialogbody', { hasText: 'mistakes' }).waitFor()
  assert.doesNotMatch(await page.locator('#dialogbody').innerText(), /private-text/)
  await click('approve')
  await page.locator('#debug .badge', { hasText: '已完成' }).waitFor()
  const line = page
    .locator('#debug details')
    .filter({ has: page.locator('[data-action=file]') })
    .first()
  await line.locator('summary').click()
  const pending = page.waitForEvent('download')
  await click('file')
  const download = await pending
  assert.equal(download.suggestedFilename(), 'event.ics')
  const stream = await download.createReadStream()
  const text = Buffer.concat(await stream.toArray()).toString()
  assert.match(text, /BEGIN:VEVENT/)
  assert.match(text, /SUMMARY:單字複習/)
  assert.doesNotMatch(text, /private-text|ATTENDEE|VALARM/)
  assert.deepEqual(errors, [])
})

test('structured model settings survive reload and expose validated fields as upstream variable suggestions without calling a provider', async (t) => {
  const { page, click, open, shot, errors } = await studio(t)
  await open('學習計畫與覆核')
  const author = () => page.locator('.node', { hasText: '安排複習' })
  await author().click()
  const schema = JSON.parse(await page.inputValue('#outputSchema'))
  schema.properties.minutes.maximum = 55
  await page.fill('#outputSchema', JSON.stringify(schema, null, 2))
  await click('save')
  await page.waitForFunction(() => document.querySelector('#saved').textContent === '已儲存')
  await page.reload()
  await author().click()
  assert.equal(JSON.parse(await page.inputValue('#outputSchema')).properties.minutes.maximum, 55)
  await shot('structured')
  await page.locator('.node', { hasText: '核對原始需求' }).click()
  assert.equal(await page.locator('#variables option[value*=".output.data.minutes"]').count(), 1)
  await page.locator('#inspector summary', { hasText: '引用變數' }).click()
  await page.locator('#inspector [data-action=copyRef]', { hasText: '安排複習 · tasks' }).waitFor()
  assert.deepEqual(errors, [])
})

test('agent builder shows the real device list, limits sources and creates a reviewable unpublished draft without calls', async (t) => {
  const { page, click, shot, errors } = await studio(t)
  await click('projects')
  await click('agent')
  const add = async (label) => page.locator('#agentOptions button', { hasText: label }).click()
  await add('單字本')
  await add('日期與時間')
  await page.fill('#agentName', '讀書研究助理')
  await page.fill('#agentCost', '160')
  await page.fill('#agentMaximum', '2')
  assert.match(await page.locator('#agentEstimate').innerText(), /320/)
  await shot('agent')
  await page.click('#agentForm button[type=submit]')
  await page.locator('#modal').waitFor({ state: 'hidden' })
  assert.equal(await page.inputValue('#name'), '讀書研究助理')
  const state = await page.evaluate(async () => {
    const { db } = await import('/os/flow/browser.mjs')
    const f = (await db.list('flows')).find((f) => f.graph.name === '讀書研究助理')
    return {
      limits: f.graph.limits,
      cost: f.graph.budget,
      versions: f.versions.length,
      runs: (await db.list('runs')).length,
    }
  })
  assert.equal(state.limits.toolCalls, 2)
  assert.equal(state.versions, 0)
  assert.equal(state.cost, 0)
  assert.equal(state.runs, 0)
  await shot('agent-board')
  assert.deepEqual(errors, [])
})

test('budget panel estimates the draft without dispatching a model or treating missing reports as zero usage', async (t) => {
  const { page, click, open, shot, errors } = await studio(t)
  await open('學習計畫與覆核')
  await click('tab', 'settings')
  await click('costReport')
  await page.fill('#costFrequency', '28')
  await page.locator('#costPreview', { hasText: '5,600' }).waitFor()
  assert.match(await page.locator('#costPreview').innerText(), /168,000/)
  await page.selectOption('#costDays', '1')
  assert.match(await page.locator('#costReport').innerText(), /沒有模型預留/)
  await shot('cost')
  await page.fill('#costFrequency', '-1')
  assert.match(await page.locator('#costPreview').innerText(), /請輸入/)
  await click('dismiss')
  await click('budgetLimit')
  await page.fill('#daily', '5600')
  await click('setLimit')
  await page.locator('#debug', { hasText: '0 / 5600' }).waitFor()
  assert.deepEqual(errors, [])
})

test('Agent inbox across two tabs at mobile width rejects stale review, pause and duplicate clicks, exports a private receipt', async (t) => {
  const { page, shot, errors } = await studio(t)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(async () => {
    const { local } = await import('./flow/browser.mjs')
    const { chain } = await import('./flow/graph.mjs')
    const graph = chain('筆記與摘要 · <img src=x>', 'data', 'approval', 'output')
    await local.save('editable', graph)
    await local.publish('editable', 1)
    await local.start('editable', 1, 'private-note-001', 'runA')
  })
  const run = () => page.evaluate(async () => (await import('./flow/browser.mjs')).db.get('runs', 'runA'))
  const waitForRun = async (expected) => {
    const end = Date.now() + 7000
    while (Date.now() < end) {
      if ((await run())?.status === expected) return
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve())))
    }
    assert.equal((await run()).status, expected)
  }
  await waitForRun('WaitingApproval')
  await page.goto(origin + '/os/Flow.html#tasks')
  const visible = (tab, action) => tab.locator('#modal[open] [data-action="' + action + '"]:visible').first()
  const click = (action) => visible(page, action).click()
  await page.locator('.taskRow').waitFor()
  assert.equal(await page.locator('.taskRow img').count(), 0)
  assert.equal(
    await page
      .locator('.taskRow')
      .innerText()
      .then((s) => s.includes('private-note-001')),
    false,
  )
  assert(await page.locator('#modal').evaluate((m) => m.scrollWidth <= m.clientWidth + 1))
  await shot('agent-390')
  await page.fill('#taskFind', 'missing')
  assert.equal(await page.locator('.taskRow').count(), 0)
  await page.fill('#taskFind', '筆記')
  await page.locator('#taskFilters [data-group=review]').click()
  await click('pause')
  await page.locator('#taskFilters [data-group=paused]').click()
  await click('resume')
  await waitForRun('WaitingApproval')
  await click('tasks')
  await page.locator('#taskFilters [data-group=inbox]').click()
  await click('review')
  await page.locator('#reviewUntil').waitFor()
  assert.match(await page.locator('#dialogbody').innerText(), /private-note-001/)
  const other = await page.context().newPage()
  other.setDefaultTimeout(7000)
  await other.route('**/*', (r) => {
    const url = new URL(r.request().url()),
      path = fileURLToPath(new URL('../../..' + url.pathname, import.meta.url))
    return url.origin === origin && existsSync(path)
      ? r.fulfill({ path, ...(path.endsWith('mjs') ? { contentType: 'application/javascript' } : {}) })
      : r.abort()
  })
  await other.goto(origin + '/os/Flow.html#tasks')
  await visible(other, 'review').click()
  await other.locator('#reviewUntil').waitFor()
  await page.bringToFront()
  await click('approve')
  await page.locator('#notice:not([hidden])', { hasText: '失效' }).waitFor()
  assert.equal(await visible(page, 'approve').isDisabled(), true)
  assert.equal((await run()).status, 'WaitingApproval')
  await click('review')
  // The previous deadline remains visible until the replacement has arrived.
  await page.locator('#modal[open] [data-action=approve]:enabled').waitFor()
  await page.locator('#reviewAgain').waitFor({ state: 'hidden' })
  assert(!/p[a-f0-9]{32}/.test(await page.locator('#modal').innerHTML()))
  await visible(page, 'approve').evaluate((el) => {
    el.click()
    el.click()
  })
  await waitForRun('Completed')
  await other.bringToFront()
  await visible(other, 'approve').click()
  await other.locator('#notice:not([hidden])').waitFor()
  await other.keyboard.press('Escape')
  await other.waitForFunction(
    () => !document.querySelector('#dialogbody').textContent.includes('private-note-001'),
  )
  await other.close()
  await page.bringToFront()
  assert.equal((await run()).history.filter((h) => h.action === 'approve').length, 1)
  await click('tasks')
  await click('taskReceipt')
  assert.match(await page.locator('.taskReceipt').innerText(), /核准/)
  await shot('agent-receipt-390')
  const [file] = await Promise.all([page.waitForEvent('download'), click('exportReceipt')])
  const { readFile } = await import('node:fs/promises')
  const json = await readFile(await file.path(), 'utf-8')
  assert.doesNotMatch(json, /private-note-001|img src|runA/)
  const report = JSON.parse(json)
  assert.equal(report.approved, 1)
  assert.equal(report.status, 'Completed')
  assert.deepEqual(
    report.history.map((h) => h.action),
    ['pause', 'resume', 'approve'],
  )
  await click('trace')
  await page.locator('#debug details').first().waitFor()
  assert.deepEqual(errors, [])
})

test('Agent team builder keeps instructions, validates limits and stores only an unpublished zero-budget graph', async (t) => {
  const { page, click, shot, errors } = await studio(t)
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto(origin + '/os/Flow.html#tasks')
  await page.locator('#modal [data-action=team]').click()
  const form = page.locator('#team')
  await form.waitFor()
  await page.fill('#teamName', '共同讀書計畫')
  assert.equal(await form.locator('fieldset:visible').count(), 3)
  await page.selectOption('#teamSize', '4')
  assert.equal(await form.locator('fieldset:visible').count(), 5)
  await page.fill('#team1Mission', '協助找出推論中缺少的證據')
  await page.fill('#teamCost', '124')
  await page.fill('#teamTokens', '900')
  assert.match(await form.locator('#teamEstimate').innerText(), /4,500.*620.*預算 0/)
  await page.check('#teamReserve')
  assert.match(await form.locator('#teamEstimate').innerText(), /預算 620/)
  await page.uncheck('#teamReserve')
  await page.fill('#team1Label', '規劃')
  await form.locator('button[type=submit]').click()
  await page.locator('#notice', { hasText: '不同' }).waitFor()
  await page.fill('#team1Label', '查核')
  assert(await page.locator('#modal').evaluate((m) => m.scrollWidth <= m.clientWidth + 1))
  await shot('team-375')
  await form.locator('button[type=submit]').click()
  await page.locator('#modal').waitFor({ state: 'hidden' })
  await page.reload()
  await page.waitForFunction(() => document.querySelector('#name')?.value === '共同讀書計畫')
  const { flow, runs } = await page.evaluate(async () => {
    const { db } = await import('./flow/browser.mjs')
    return {
      flow: (await db.list('flows')).find((f) => f.graph.name === '共同讀書計畫'),
      runs: await db.list('runs'),
    }
  })
  assert.equal(flow.graph.nodes.filter((n) => n.type === 'model').length, 5)
  assert.equal(flow.graph.limits.outputTokens, 4500)
  assert.equal(flow.graph.budget, 0)
  assert.equal(flow.graph.limits.toolCalls, 0)
  assert.match(flow.graph.nodes.find((n) => n.label === '查核').config.prompt, /缺少的證據/)
  assert.equal(flow.versions.length, 0)
  assert.equal(runs.length, 0)
  assert.deepEqual(errors, [])
})

test('account switch hides a task search, reloads only that account and preserves the first draft', async (t) => {
  const { page, errors, click } = await studio(t)
  const other = await page.context().newPage()
  await other.route('**/*', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<title>Sign-in tab</title>' }),
  )
  await other.goto(origin + '/other-tab')
  async function sign(id) {
    await Promise.all([
      page.waitForEvent('framenavigated', (f) => f === page.mainFrame()),
      other.evaluate((id) => localStorage.setItem('yowen_session', JSON.stringify({ id })), id),
    ])
    await page.locator('#studio[aria-busy="false"]:not([inert]) .node').first().waitFor({ state: 'attached' })
    assert.equal(await page.evaluate(() => WMCP.owner()), 'local:' + id)
  }
  await sign('profile-from')
  await page.fill('#name', '獨立草稿 489')
  await click('save')
  await page.locator('#saved', { hasText: '已儲存' }).waitFor()
  await page.goto(origin + '/os/Flow.html#tasks')
  await page.fill('#taskFind', 'PRIVATE SEARCH')
  assert.equal(await page.inputValue('#name'), '獨立草稿 489')
  await sign('profile-to')
  await page.locator('#taskFind').waitFor()
  assert.equal(await page.inputValue('#taskFind'), '')
  assert.notEqual(await page.inputValue('#name'), '獨立草稿 489')
  assert.doesNotMatch(
    await page.evaluate(async () =>
      JSON.stringify(await (await import('./flow/browser.mjs')).db.list('flows')),
    ),
    /獨立草稿/,
  )
  await sign('profile-from')
  await page.locator('#taskFind').waitFor()
  assert.equal(await page.inputValue('#name'), '獨立草稿 489')
  assert.equal(await page.inputValue('#taskFind'), '')
  assert.deepEqual(errors, [])
})

test('identity switches invalidate an in-flight database read, queued write and loopback client even under the same account', async (t) => {
  const { page, errors } = await studio(t)
  const locked = await page.evaluate(async () => {
    const { db } = await import('./flow/browser.mjs')
    const { remote } = await import('./flow/remote.mjs')
    const previous = window.YWIdn
    const remoteHost = remote(8796, 'x'.repeat(48))
    const jobs = [db.list('flows'), db.change('settings', 'retired', () => true), db.recent()]
    window.YWIdn = { ...previous, scope: 'other-identity' }
    try {
      jobs.push(remoteHost.list('runs'))
      return (await Promise.allSettled(jobs)).map((x) => [x.status, x.reason?.message])
    } finally {
      window.YWIdn = previous
    }
  })
  assert.equal(locked.length, 4)
  for (const [status, reason] of locked) {
    assert.equal(status, 'rejected')
    assert.match(reason, /帳號/)
  }
  assert.equal(
    await page.evaluate(
      async () => !!(await (await import('./flow/browser.mjs')).db.get('settings', 'retired')),
    ),
    false,
  )
  assert.deepEqual(errors, [])
})

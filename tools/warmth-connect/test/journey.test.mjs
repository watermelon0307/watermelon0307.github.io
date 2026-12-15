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
  await other.locator('[data-action=save]').click()
  await other.locator('[data-action=saveCopy]').click()
  await other.waitForFunction(() => document.querySelector('#name').value.includes('副本'))
  await click('projects')
  await page.locator('#dialogbody', { hasText: '第二份編輯 副本' }).waitFor()
  assert.match(await page.locator('#dialogbody').textContent(), /原視窗新名稱/)
  assert.deepEqual(errors, [])
})

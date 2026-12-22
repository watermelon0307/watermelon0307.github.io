// Loopback only. One versioned account on separate Chromium and WebKit
// devices using local Auth, Storage, PostgREST and PostgreSQL policies.
import assert from 'node:assert/strict'
import { createAccount, withDevices } from './live-devices.mjs'
const who = await createAccount()
const title = '讀書會的海報'
const note = (id, title, text, extra = {}) => ({
  id,
  title,
  folder: '',
  smart: '',
  tags: [],
  at: 1777700200000,
  made: 1777700200000,
  order: 0,
  paper: 'cream',
  blocks: [{ id: 'b' + id, t: 'p', v: text }],
  decos: [],
  pin: false,
  arch: false,
  lock: false,
  del: 0,
  remind: 0,
  share: {},
  cmts: [],
  sugs: [],
  ...extra,
})
const book = (notes) => ({
  v: 2,
  folders: [],
  tags: [],
  notes,
  tpls: [],
  sort: {},
  view: 'grid',
  pass: '',
  budget: 6000,
  sampleV: 1,
})
const desk = book([
  note('sameid', title, '這週的讀書會安排在週六上午。', {
    remind: 1730000000000,
    pin: true,
    blocks: [
      { id: 'title', t: 'h2', v: '與美術組分工' },
      { id: 'done', t: 'todo', v: '挑選三首詩', d: true },
      { id: 'todo', t: 'todo', v: '裁一張水彩紙', d: false },
    ],
  }),
  note('walk', '河岸散步', '路過橋邊的舊車站。'),
  note('empty', '春末的雨', '把傘放在書架旁。'),
  note('hidden', '不可列出私人標題', '私人內容', { lock: true }),
  note('journal', '不可列出雲端日記', '私人的文字', { smart: 'diary' }),
  note('journalPeer', '不可列出本機日記', '舊版的文字'),
  note('gone', '不可列出刪除標題', '垃圾桶', { del: 1 }),
  note('old', '不可列出封存標題', '封存', { arch: true }),
  note('image', '不可列出含圖標題', '略過整份', {
    blocks: [
      { t: 'p', v: '不會匯出' },
      { t: 'img', src: 'img:private' },
    ],
  }),
  note('secretPeer', '不可列出本機鎖定標題', '舊版沒有鎖'),
  note('oldCopy', '不可列出本機刪除標題', '仍在雲端'),
  note('copy', '帶筆記本', '墨水已經補好。'),
  ...Array.from({ length: 11 }, (_, i) =>
    note('cloud' + i, '讀書摘錄 · ' + (i + 1), '翻到第 ' + (80 + i) + ' 頁。'),
  ),
  note('last', '花束 <small>卡片</small>', '<b>不會執行 HTML</b>'),
])
const phone = book([
  note('sameid', title, '我在手機寫的另一版。'),
  note('scratch', '明天的安排', '只留在這台手機。'),
  note('journalPeer', '不可列出本機日記', '改成日記', { smart: 'diary' }),
  note('secretPeer', '本機鎖定的筆記', '手機私密內容', { lock: true }),
  note('oldCopy', '本機已經刪除', '已放入垃圾桶', { del: 1750000000000 }),
  note('copy', '帶筆記本', '墨水已經補好。'),
])
const key = 'warmth.notes'
const use = (d, doc) => d.page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [key, doc])
const notebook = (d) => d.page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)
const enable = (d) =>
  d.page.evaluate(async () => {
    await YWCloud.enable()
    return YWCloud.status().state
  })
const sync = (d) =>
  d.page.evaluate(async () => {
    await YWCloud.syncNow()
    return YWCloud.status().state
  })
const sheet = (d) => d.page.locator('#ywcm')
const action = (d, id) =>
  sheet(d)
    .locator('[data-do="' + id + '"]')
    .click()
const row = (d, title) => sheet(d).locator('article').filter({ hasText: title })
const select = (d, title) => row(d, title).getByRole('checkbox').check()
const writes = (d) => d.requests.filter((r) => r.path.includes('warmth_save_commit')).length
const fetches = (d) =>
  d.requests.filter((r) => r.method === 'GET' && r.path.startsWith('/storage/v1/object/authenticated/'))
    .length
const fits = async (d) =>
  assert(
    await sheet(d).evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth + 1 &&
        el.getBoundingClientRect().x >= 0 &&
        el.getBoundingClientRect().width <= innerWidth + 1,
    ),
  )
async function ready(d) {
  const view = sheet(d)
  await view.locator('[role=alert],#ywcm-count').first().waitFor({ state: 'attached' })
  const warning = view.locator('[role=alert]')
  if (await warning.count()) throw Error('note comparison: ' + (await warning.innerText()))
  await fits(d)
  assert.doesNotMatch(await view.innerText(), /不可列出|本機鎖定的筆記|帶筆記本|手機私密內容|略過整份/)
}
async function compare(d) {
  const before = fetches(d)
  await d.click('compare-notes')
  await ready(d)
  assert.equal(fetches(d) - before, 1)
}
await withDevices(async (open) => {
  const a = await open(who.first)
  await use(a, desk)
  assert.equal(await enable(a), 'idle')
  assert.equal((await a.status()).cloud.rev, 1)
  const b = await open(await who.signIn(), { width: 390, phone: true, name: '手機' })
  await b.page.setViewportSize({ width: 390, height: 844 })
  await use(b, phone)
  assert.equal(await enable(b), 'wait')
  await b.page.locator('#ywcl [data-a=compare-notes]').waitFor()
  assert.doesNotMatch(await b.page.locator('#ywcl').innerText(), /還沒開始用/)
  await b.shot('open')
  await compare(b)
  const view = sheet(b)
  assert.equal(await view.locator('input:checked').count(), 0)
  assert.equal(await view.locator('article').count(), 10)
  await b.shot('list')
  await view.locator('[data-filter=diff]').click()
  const item = row(b, title)
  await item.locator('summary').click()
  await item.locator('.panels .copy').first().waitFor()
  assert.equal(await item.locator('.panels .copy').count(), 2)
  assert.match(await item.innerText(), /我在手機寫的另一版/)
  assert.match(await item.innerText(), /☑ 挑選三首詩/)
  assert.match(await item.innerText(), /☐ 裁一張水彩紙/)
  await select(b, title)
  await item.locator('summary').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await b.shot('before')
  await action(b, 'back')
  assert.deepEqual(await notebook(b), phone)
  assert.equal(writes(b), 0)
  console.log('✓ Verified one settings chunk, both previews, local privacy and cancellation before copying.')

  // An unrelated edit can auto-sync during review, before the phone reopens the sheet.
  // Exercise that interleaving deliberately so timing on a slow device cannot decide the test.
  const firstRev = (await b.status()).cloud.rev
  const currentRev = (await a.status()).cloud.rev
  assert(
    await a.page.evaluate(async () =>
      (await fetch('/api/todos', {
        method: 'POST',
        body: JSON.stringify({ title: '取回開會資料' }),
        headers: { 'Content-Type': 'application/json' },
      })).ok,
    ),
  )
  await a.page.waitForFunction(
    (rev) => YWCloud.status().cloud?.rev > rev && YWCloud.status().state === 'idle',
    currentRev,
    { timeout: 36000 },
  )
  const autoRev = (await a.status()).cloud.rev
  assert(autoRev > firstRev)
  assert.deepEqual(await notebook(a), desk)
  assert.equal((await b.status()).cloud.rev, firstRev)
  await b.click('compare-notes')
  await view.locator('[role=alert]').waitFor()
  assert.match(await view.innerText(), /存檔已變更/)
  assert.equal(writes(b), 0)
  assert.deepEqual(await notebook(b), phone)
  const beforeRetry = fetches(b)
  await action(b, 'retry')
  await ready(b)
  assert.equal(fetches(b) - beforeRetry, 1)
  assert.equal((await b.status()).cloud.rev, autoRev)
  assert.equal(await view.locator('input:checked').count(), 0)
  assert.equal(writes(b), 0)
  console.log('✓ Desktop auto-sync invalidated the first comparison. Refresh required an explicit retry.')
  await select(b, title)
  await action(b, 'review')
  desk.notes[1].blocks[0].v = '河堤的花開了。'
  await use(a, desk)
  assert.equal(await sync(a), 'idle')
  const rev = (await a.status()).cloud.rev
  assert(rev > autoRev)
  // Keep the source revision fixed while the phone tests its own conflicting edit and reload.
  const desktopWrites = writes(a)
  await a.page.close()
  await action(b, 'add')
  await view.locator('[role=alert]').waitFor()
  assert.match(await view.innerText(), /存檔已變更/)
  assert.deepEqual(await notebook(b), phone)
  await action(b, 'retry')
  await ready(b)
  assert.equal(await view.locator('input:checked').count(), 0)
  await select(b, title)
  await action(b, 'review')
  phone.notes[1].title = '明天借書'
  await use(b, phone)
  await action(b, 'add')
  await view.locator('[role=alert]').waitFor()
  assert.match(await view.innerText(), /存檔已變更/)
  assert.deepEqual(await notebook(b), phone)
  assert.equal(writes(b), 0)
  await action(b, 'retry')
  await ready(b)
  console.log(
    '✓ Changes on either device invalidated the prior confirmation. Retry required a new selection.',
  )
  await view.locator('[data-filter=diff]').click()
  await item.locator('summary').click()
  await item.locator('.panels .copy').first().waitFor()
  await select(b, title)
  await item.locator('summary').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await b.shot('compare')
  await view.locator('[data-filter=all]').click()
  assert.equal(await item.locator('input').isChecked(), true)
  await action(b, 'more')
  const last = row(b, '花束')
  await last.locator('summary').click()
  await last.locator('.panels .copy').first().waitFor()
  assert.equal(await last.locator('.panels .copy b').count(), 0)
  assert.match(await last.innerText(), /<b>不會執行 HTML<\/b>/)
  const search = view.locator('input[type=search]')
  await search.fill('河岸')
  await view.locator('.note-query button[type=submit]').click()
  assert.equal(await view.locator('article').count(), 1)
  await select(b, '河岸')
  await b.shot('search')
  await action(b, 'review')
  await fits(b)
  assert.equal(await view.locator('article').count(), 2)
  assert.match(await view.innerText(), new RegExp('r' + rev))
  await b.shot('review')
  await action(b, 'add')
  await view.locator('[data-do=back]').waitFor()
  assert.match(await view.innerText(), /備忘錄 2/)
  await b.shot('done')
  const merged = await notebook(b)
  assert.equal(merged.notes.length, phone.notes.length + 2)
  assert.deepEqual({ ...merged, notes: merged.notes.slice(2) }, phone)
  const [poster, walk] = merged.notes
  assert.equal(poster.title, title + ' (r' + rev + ')')
  assert.equal(walk.blocks[0].v, '河堤的花開了。')
  assert(!poster.remind && !poster.pin && !poster.lock && !poster.folder)
  assert.deepEqual(poster.share, {})
  assert.deepEqual(
    poster.blocks.map(({ id, ...fields }) => fields),
    desk.notes[0].blocks.map(({ id, ...fields }) => fields),
  )
  assert.equal(writes(b), 0)
  await action(b, 'visit')
  const editor = b.page.frameLocator('iframe[src*="Notes.dc.html"]').last()
  // The OS can mount a template frame before its bindings and handlers are ready.
  await b.page.waitForFunction((title) => {
    const note = [...document.querySelectorAll('iframe[src*="Notes.dc.html"]')].at(-1)?.contentDocument
    return note?.getElementById('ntitle')?.value === title &&
      note.querySelector('textarea.ta')?.value === '與美術組分工'
  }, poster.title)
  assert.equal(await editor.locator('#ntitle').inputValue(), poster.title)
  assert.equal(await editor.locator('textarea.ta').first().inputValue(), '與美術組分工')
  await b.shot('memo')
  assert.equal((await b.status()).state, 'wait')
  assert.equal(writes(b), 0)
  await editor.locator('textarea.ta').first().fill('和美術組討論配色')
  await b.page.waitForFunction(
    (id) =>
      JSON.parse(localStorage.getItem('warmth.notes')).notes.find((n) => n.id === id).blocks[0].v ===
      '和美術組討論配色',
    poster.id,
  )
  await b.page.evaluate(() => WarmthOS.home())
  const edited = await notebook(b)
  assert.deepEqual(edited.notes.find((n) => n.id === 'sameid').blocks, phone.notes[0].blocks)
  assert(!edited.notes.some((n) => n.id === 'oldCopy'))
  assert.deepEqual(edited.purgedIds, ['oldCopy'])
  assert.doesNotMatch(JSON.stringify(edited), /已放入垃圾桶|本機已經刪除/)
  assert.equal(edited.notes.filter((n) => n.id === poster.id).length, 1)
  await b.page.reload({ waitUntil: 'domcontentloaded' })
  await b.ready()
  assert.deepEqual(await notebook(b), edited)
  assert.equal(writes(b), 0)
  assert(await b.page.evaluate(() => !!localStorage.getItem('warmth.cloud.review')))
  assert.equal(writes(a), desktopWrites)
  await b.page.waitForFunction(() => YWCloud.status().state === 'wait')
  await compare(b)
  assert.equal((await b.status()).cloud.rev, rev)
  assert.doesNotMatch(await view.innerText(), /讀書會的海報|河岸散步/)
  await action(b, 'back')
  await b.click('later')
  await b.page.locator('#ywcl.in').waitFor({ state: 'hidden' })
  await b.page.evaluate(() => WarmthOS.nav('Notes.dc.html'))
  const notes = b.page.frameLocator('iframe[src*="Notes.dc.html"]').last()
  await notes.locator('button[aria-label^="全部備忘錄"]').click()
  await notes
    .locator('button[aria-label="' + poster.title + '"]')
    .first()
    .click()
  assert.equal(await notes.locator('#ntitle').inputValue(), poster.title)
  assert.equal(await notes.locator('textarea.ta').first().inputValue(), '和美術組討論配色')
  assert.equal(writes(b), 0)
  console.log(
    '✓ Cross-page selection, inert text, fresh codes and reminders cleared. Opened in Notes, edited, reloaded and checked original content and pause.',
  )
})

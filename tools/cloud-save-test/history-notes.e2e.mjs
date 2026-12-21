// Local GoTrue, real storage object reads and historical RPCs. The test
// never attaches either browser to a production site.
import assert from 'node:assert/strict'
import { createAccount, withDevices } from './live-devices.mjs'

const account = await createAccount()
const title = '沿海慢車旅行'
const note = (id, title, text, extra = {}) => ({
  id,
  title,
  at: 1777100100000,
  made: 1777100100000,
  order: 0,
  folder: '',
  smart: '',
  tags: [],
  pin: false,
  arch: false,
  lock: false,
  del: 0,
  remind: 0,
  share: {},
  cmts: [],
  sugs: [],
  paper: 'cream',
  decos: [],
  blocks: [{ id: 'b' + id, t: 'p', v: text }],
  ...extra,
})
const book = (notes, extra = {}) => ({
  v: 2,
  notes,
  folders: [],
  tags: [],
  tpls: [],
  view: 'grid',
  sort: {},
  pass: '',
  budget: 6000,
  sampleV: 1,
  ...extra,
})
const hidden = ['laterLocked', 'private', 'deleted', 'purged', 'here', 'shared']
const older = book([
  note('trip', title, '南下的慢車，第三站下車。', { remind: 1727000000000, pin: true }),
  note('last', '車窗速寫', '一座白色燈塔和兩三隻飛鳥。'),
  note('kit', '打包清單', '', { blocks: [{ id: 'b1', t: 'todo', v: '底片', d: true }] }),
  ...hidden.map((id) => note(id, '不可列出' + id, '不該被看到的舊稿')),
  note('archived', '不可列出舊封存', '舊封存', { arch: true }),
])
const current = book(
  [
    note('trip', title, '雲端最新稿'),
    note('laterLocked', '不可列出上鎖', '新鎖', { lock: true }),
    note('private', '不可列出日記', '私人', { smart: 'diary' }),
    note('shared', '不可列出共用', '共用', { share: { visible: true } }),
    note('deleted', '不可列出已刪除', '刪除', { del: Date.now() }),
    note('head', '僅存於最新版', '目前存檔'),
  ],
  { purgedIds: ['purged'] },
)
const onPhone = book([
  note('trip', title, '這台手機的草稿，先去書店。'),
  note('here', '不可列出手機上鎖', '鎖住的本機內容', { lock: true }),
  note('my', '雨天備案', '室內看展。'),
])
const use = (d, b) => d.page.evaluate((v) => localStorage.setItem('warmth.notes', JSON.stringify(v)), b)
const read = (d) => d.page.evaluate(() => JSON.parse(localStorage.getItem('warmth.notes')))
const writes = (d) =>
  d.requests.filter(
    (r) => r.path.includes('warmth_save_commit') || (r.method !== 'GET' && r.path.includes('/storage/')),
  )
const fetches = (d) =>
  d.requests.filter((r) => r.method === 'GET' && r.path.startsWith('/storage/v1/object/authenticated/'))
const synced = (d) =>
  d.page.evaluate(async () => {
    await YWCloud.syncNow()
    return YWCloud.status().state
  })
const enable = (d) =>
  d.page.evaluate(async () => {
    await YWCloud.enable()
    return YWCloud.status().state
  })
const frame = (d) => d.page.locator('#ywcm')
const control = (d, id) => frame(d).locator('[data-do="' + id + '"]')
const action = (d, id) => control(d, id).click()
const pick = (d) => d.page.locator('#ywcl [data-a=hist-notes]').last()
const receipt = (d) => d.page.evaluate(() => localStorage.getItem('warmth.cloud.sync'))
async function ready(d, newest = false) {
  const sheet = frame(d)
  await sheet.locator('[role=alert],#ywcm-count').first().waitFor({ state: 'attached' })
  if (await sheet.locator('[role=alert]').count())
    throw Error(await sheet.locator('[role=alert]').innerText())
  assert.doesNotMatch(await sheet.innerText(), /不可列出|不該被看到/)
  if (!newest) assert.doesNotMatch(await sheet.innerText(), /雲端最新稿|僅存於最新版/)
  else assert.doesNotMatch(await sheet.innerText(), /車窗速寫|打包清單/)
  assert(
    await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().x >= 0),
  )
}
async function compare(d) {
  const before = fetches(d).length
  await pick(d).click()
  await ready(d)
  assert.equal(fetches(d).length - before, 2)
  assert.match(await frame(d).locator('header').innerText(), /舊版 · r1/)
  assert.equal(await frame(d).locator('input:checked').count(), 0)
}
async function select(d) {
  await frame(d).locator('article').filter({ hasText: title }).getByRole('checkbox').check()
  await action(d, 'review')
  await control(d, 'add').waitFor()
}
async function publish(d) {
  await use(d, older)
  const initial = await enable(d)
  assert(['idle', 'pending'].includes(initial))
  await d.page.waitForFunction(
    () => YWCloud.status().state === 'idle' && YWCloud.status().cloud?.rev >= 1,
    null,
    { timeout: 36000 },
  )
  await use(d, current)
  assert.equal(await synced(d), 'idle')
  assert((await d.status()).cloud.rev >= 2)
}
async function main(open) {
  const a = await open(account.first)
  await publish(a)
  const b = await open(await account.signIn(), { phone: true, width: 390, name: '手機' })
  const { page } = b
  await page.setViewportSize({ width: 390, height: 844 })
  await use(b, onPhone)
  // Enter from ordinary cloud settings with sync off. No conflict is required.
  await page.evaluate(() => YWCloud.open())
  const list = page.locator('#ywcl')
  await list.locator('[data-a=hist]').waitFor()
  await b.shot('history-open')
  await b.click('hist')
  await pick(b).waitFor()
  await b.shot('history-list')
  assert.equal((await b.status()).on, false)
  assert.equal(
    await list.locator('[data-a=hist-pick]').count(),
    await list.locator('[data-a=hist-notes]').count(),
  )
  await list.locator('[data-a=hist-pick]').last().click()
  assert.match(await list.innerText(), /這台現在的資料會換成/)
  await b.click('back')
  const previous = await receipt(b)
  await compare(b)
  assert.equal(await frame(b).locator('article').count(), 3)
  await b.shot('history-pick')
  const card = frame(b).locator('article').filter({ hasText: title })
  await card.locator('summary').click()
  await card.locator('.copy').first().waitFor()
  assert.match(await card.innerText(), /南下的慢車/)
  assert.match(await card.innerText(), /這台手機的草稿/)
  await card.getByRole('checkbox').check()
  await card.locator('summary').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await b.shot('history-diff')
  await action(b, 'back')
  assert.deepEqual(await read(b), onPhone)
  assert.equal(await receipt(b), previous)
  assert.deepEqual(writes(b), [])
  console.log(
    '✓ two settings blocks only, privacy across three versions, cancelled full and selective restore',
  )
  await compare(b)
  await select(b)
  await b.shot('history-review')
  // The selected archive still exists but a newer current head must invalidate the review.
  const newer = structuredClone(current)
  newer.notes.push(note('last', '再鎖一篇', '新上鎖的文章', { lock: true }))
  await use(a, newer)
  assert.equal(await synced(a), 'idle')
  const revision = (await a.status()).cloud.rev
  await action(b, 'add')
  await frame(b).locator('[role=alert]').waitFor()
  assert.match(await frame(b).innerText(), /存檔已變更/)
  assert.deepEqual(await read(b), onPhone)
  assert.equal(await receipt(b), previous)
  assert.deepEqual(writes(b), [])
  await action(b, 'retry')
  await ready(b)
  assert.equal(await frame(b).locator('input:checked').count(), 0)
  assert.equal(await frame(b).locator('article').count(), 2)
  assert.doesNotMatch(await frame(b).innerText(), /車窗速寫|再鎖一篇/)
  console.log('✓ newer head invalidated old review and hid newly protected content on retry')
  await select(b)
  await action(b, 'add')
  await control(b, 'visit').waitFor()
  await b.shot('history-done')
  const restored = await read(b)
  const copy = restored.notes[0]
  assert.deepEqual({ ...restored, notes: restored.notes.slice(1) }, onPhone)
  assert.equal(copy.title, title + ' (r1)')
  assert.equal(copy.blocks[0].v, older.notes[0].blocks[0].v)
  assert.equal(copy.remind, 0)
  assert.equal(copy.pin, false)
  assert.equal((await b.status()).cloud.rev, revision)
  assert.equal((await b.status()).on, false)
  assert.equal(await receipt(b), previous)
  assert.deepEqual(writes(b), [])
  await action(b, 'visit')
  await page.waitForFunction((name) => {
    const notes = [...document.querySelectorAll('iframe[src*="Notes.dc.html"]')].at(-1)?.contentDocument
    return (
      notes?.getElementById('ntitle')?.value === name &&
      notes.querySelector('textarea.ta')?.value === '南下的慢車，第三站下車。'
    )
  }, copy.title)
  await b.shot('history-memo')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await b.ready()
  assert.equal((await read(b)).notes.filter((n) => n.id === copy.id).length, 1)
  assert.equal(await enable(b), 'wait')
  await b.click('hist')
  await compare(b)
  assert.doesNotMatch(await frame(b).innerText(), /沿海慢車|車窗速寫/)
  await action(b, 'back')
  await pick(b).waitFor()
  await b.click('back')
  await list.locator('[data-a=compare-notes]').waitFor()
  assert.equal((await b.status()).cloud.rev, revision)
  assert.deepEqual(writes(b), [])
  assert.deepEqual(await read(a), newer)
  console.log(
    '✓ approved one copy, original intact, opened in Notes, no auto-sync, no duplicate after reload',
  )
}

async function onlyHistory(open) {
  const a = await open(account.first)
  await publish(a)
  await a.page.evaluate(() => YWCloud.open())
  await a.click('del')
  await a.click('yes')
  await a.page.waitForFunction(() => !YWCloud.status().cloud && !YWCloud.status().on)
  const b = await open(await account.signIn(), { width: 320, phone: true, name: '隨身手機' })
  await use(b, onPhone)
  const { page } = b
  await page.evaluate(() => YWCloud.history())
  const list = page.locator('#ywcl')
  await pick(b).waitFor()
  const newest = list.locator('[data-a=hist-notes]').first()
  const previous = fetches(b).length
  await newest.click()
  await ready(b, true)
  assert.equal(fetches(b).length - previous, 1)
  assert.match(await frame(b).innerText(), /僅存於最新版/)
  await action(b, 'back')
  await compare(b)
  assert.equal(await frame(b).locator('article').count(), 3)
  await select(b)
  await action(b, 'add')
  await control(b, 'visit').waitFor()
  assert.match(await frame(b).innerText(), /未開啟/)
  const result = await read(b)
  assert.equal(result.notes[0].title, title + ' (r1)')
  assert.deepEqual({ ...result, notes: result.notes.slice(1) }, onPhone)
  await action(b, 'back')
  await pick(b).waitFor()
  assert.equal((await b.status()).cloud, null)
  assert.equal((await b.status()).on, false)
  assert.deepEqual(writes(b), [])
  await page.reload({ waitUntil: 'domcontentloaded' })
  await b.ready()
  assert.deepEqual(await read(b), result)
  assert.equal(await enable(b), 'wait')
  await list.locator('[data-a=create-local]').waitFor()
  assert.equal(await list.locator('[data-a=use-cloud],[data-a=use-local]').count(), 0)
  await b.click('create-local')
  await b.click('back')
  assert.deepEqual(writes(b), [])
  console.log(
    '✓ latest retained settings protect older notes after cloud deletion, only one read for that version, still paused after reload and cancel',
  )
  await b.click('create-local')
  if (process.argv[2] === 'race') {
    // The deletion removed the current row. A second device may create a
    // new revision one with the same revision number as a prior archive.
    const incoming = book([note('new-from-a', '另一台剛建立', '新版本不可被覆寫')])
    await use(a, incoming)
    const state = await enable(a)
    assert(['idle', 'pending'].includes(state))
    await a.page.waitForFunction(
      () => YWCloud.status().cloud?.rev >= 1 && YWCloud.status().state === 'idle',
      null,
      { timeout: 36000 },
    )
    const rev = (await a.status()).cloud.rev
    await b.click('yes')
    await page.locator('#ywcl [data-review-changed]').waitFor()
    await list.locator('[data-a=compare-notes]').waitFor()
    assert.equal(await list.locator('[data-a=create-local]').count(), 0)
    assert.equal((await b.status()).cloud.rev, rev)
    assert.deepEqual(writes(b), [])
    assert.deepEqual(await read(b), result)
    assert.deepEqual(await read(a), incoming)
    await b.click('compare-notes')
    await frame(b).locator('article').filter({ hasText: '另一台剛建立' }).waitFor()
    await action(b, 'back')
    console.log('✓ a new cloud save arrived during confirmation, no upload, both local versions preserved')
    return
  }
  await b.click('yes')
  await page.waitForFunction(
    () => YWCloud.status().state === 'idle' && YWCloud.status().cloud?.rev >= 1,
    null,
    { timeout: 36000 },
  )
  assert.equal(writes(b).filter((r) => r.path.includes('warmth_save_commit')).length, 1)
  assert.equal(await page.evaluate(() => localStorage.getItem('warmth.cloud.review')), null)
  assert.deepEqual(await read(b), result)
  console.log('✓ re-created a current save only with a separate approval')
}

async function prunedDuringReview(open) {
  const a = await open(account.first)
  await publish(a)
  const b = await open(await account.signIn(), { width: 390, name: '另一部裝置' })
  const { page, api } = b
  await use(b, onPhone)
  const scope = await page.evaluate(() => YWIdn.scope || 'origin')
  const rpc = async (session, name, args) => {
    const r = await fetch(api + '/rest/v1/rpc/warmth_save_history_' + name, {
      method: 'POST',
      redirect: 'error',
      headers: {
        authorization: 'Bearer ' + session.access_token,
        apikey: process.env.LOCAL_ANON_KEY,
        'content-type': 'application/json',
      },
      body: JSON.stringify(args),
    })
    assert(r.ok)
    const raw = await r.text()
    return raw.trim() ? JSON.parse(raw) : null
  }
  const list = () => rpc(account.first, 'list', { p_scope: scope })
  const target = (await list()).at(-1)
  const other = await createAccount()
  assert.deepEqual(await rpc(other.first, 'list', { p_scope: scope }), [])
  assert.equal(await rpc(other.first, 'get', { p_id: target.id }), null)
  await page.evaluate(() => YWCloud.history())
  await pick(b).waitFor()
  // Feed a mismatched scope from the local fault injector. Do not even
  // request the selected settings object under this condition.
  let changed = false
  b.intercept = async (route, path) => {
    if (changed || !path.endsWith('/warmth_save_history_get')) return false
    changed = true
    const result = await route.fetch()
    const body = await result.json()
    await route.fulfill({ response: result, json: { ...body, scope: 'another' } })
    await result.dispose()
    return true
  }
  await pick(b).click()
  const warning = frame(b).locator('[role=alert]')
  await warning.waitFor()
  assert(changed)
  assert.equal(fetches(b).length, 0)
  assert.equal(await control(b, 'retry').count(), 0)
  await action(b, 'back')
  // Truncate the latest object. The old notes cannot be listed if the
  // current privacy markers could not be verified.
  let count = 0
  b.intercept = async (route, path) => {
    if (route.request().method() !== 'GET' || !path.includes('/object/authenticated/') || ++count !== 2)
      return false
    await route.fulfill({ status: 200, contentType: 'application/octet-stream', body: 'invalid' })
    return true
  }
  await pick(b).click()
  await warning.waitFor()
  assert.equal(count, 2)
  assert.equal(await frame(b).locator('article').count(), 0)
  assert.doesNotMatch(await frame(b).innerText(), /沿海慢車|不可列出/)
  assert.deepEqual(await read(b), onPhone)
  b.intercept = null
  await action(b, 'retry')
  await ready(b)
  await select(b)
  console.log('✓ owner separation, refused mismatched scope and truncated privacy check')
  // Exercise the actual trigger beyond its 30 most recent saves. Ensure
  // the target is not the last snapshot of a day if midnight just passed.
  const fixture = structuredClone(current)
  for (let i = 0; i < 33; i++) {
    fixture.notes[0].blocks[0].v = '第 ' + i + ' 稿'
    await use(a, fixture)
    const result = await synced(a)
    if (result === 'pending')
      await a.page.waitForFunction(() => YWCloud.status().state === 'idle', null, { timeout: 36000 })
    else assert.equal(result, 'idle')
  }
  const retained = await list()
  assert(retained.length >= 30)
  const pruned = retained.every((row) => row.id !== target.id)
  if (pruned) assert.equal(await rpc(account.first, 'get', { p_id: target.id }), null)
  await action(b, 'add')
  await warning.waitFor()
  if (pruned) {
    assert.match(await warning.innerText(), /已移除或變更/)
    assert.equal(await control(b, 'retry').count(), 0)
  } else {
    // A snapshot can be separately retained as the last one of a Taipei
    // calendar day even if it has fallen outside the newest thirty.
    const localDay = (dt) =>
      new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei' }).format(new Date(dt))
    assert(!retained.some((r) => r.id > target.id && localDay(r.created_at) === localDay(target.created_at)))
    assert.match(await warning.innerText(), /存檔已變更/)
  }
  assert.equal(await frame(b).locator('article').count(), 0)
  assert.deepEqual(await read(b), onPhone)
  assert.deepEqual(writes(b), [])
  console.log(
    '✓ retention while reviewing, pruned:',
    pruned,
    'retained:',
    retained.length,
    'no writes from selected archive',
  )
}
await withDevices(
  process.argv[2] === 'pruned'
    ? prunedDuringReview
    : ['absent', 'race'].includes(process.argv[2])
      ? onlyHistory
      : main,
)

// Disposable local Auth, PostgREST and Realtime only. No stubbed RPC results.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { account, openPeer, running } from './isolated.mjs'
import { formatBook } from '../../os/link-book.mjs'

const url = process.env.LOCAL_SUPABASE_URL
const width = Number(process.env.DIRECT_WIDTH || 390)
const mode = process.env.PRACTICE_MODE || 'edit'
const shots = process.env.PRACTICE_SHOTS
const intro = '週六下午兩點，美術室集合。'
const art = { keys: ['畫展', '海報'], body: '這次展名是「潮汐」，主色用海藍。' }
const journal = { keys: ['雜誌', '社刊'], body: '最新一期叫「遠洋」。' }
const topics = [art, journal]
const probe = '海報的主色是什麼？'
const endpoint = '/rest/v1/rpc/warmth_link_'
async function open(user, room, edit) {
  const p = await openPeer(user, width, { exactViewport: true })
  const frame = p.frameLocator('iframe[src*="Link.html"]').last()
  const q = (s) => frame.locator(s)
  const root = q('#lksheet.on .lk-topics')
  const btn = (id) => root.locator('[data-book="' + id + '"]')
  const field = (v) => root.getByLabel(v, { exact: true })
  const sent = [],
    writes = []
  p.on('request', (r) => {
    if (r.method() !== 'POST') return
    sent.push([r.url(), r.postData()])
    if (r.url().endsWith(endpoint + 'book_save')) writes.push(r.postDataJSON())
  })
  async function phase(name) {
    try {
      await q('#lksheet.on .lk-topics[data-phase="' + name + '"]').waitFor({ timeout: 7000 })
    } catch (e) {
      console.log(
        'missing',
        name,
        await q('#lksheet')
          .textContent({ timeout: 660 })
          .then((x) => x?.slice(-159))
          .catch(() => 'closed'),
      )
      throw e
    }
  }
  async function shot(name) {
    await root.evaluate(async (el) => {
      await document.fonts.ready
      await Promise.allSettled(
        el.ownerDocument
          .getAnimations()
          .filter((x) => x.playState === 'running' && x.effect?.getComputedTiming()?.endTime < 1500)
          .map((x) => x.finished),
      )
    })
    const bad = await root.evaluate((el) =>
      [el, ...el.querySelectorAll('p,button,label,div')]
        .filter((x) => x.clientWidth && x.scrollWidth > x.clientWidth + 2)
        .map((x) => [x.tagName, x.className, x.clientWidth, x.scrollWidth]),
    )
    assert.deepEqual(bad, [])
    if (!shots) return
    await mkdir(shots, { recursive: true })
    await p.screenshot({
      animations: 'disabled',
      scale: 'css',
      path: join(
        shots,
        'book-' + (process.env.TABLE_WEBKIT ? 'w' : 'c') + width + '-' + mode + '-' + name + '.png',
      ),
    })
  }
  const enter = async () => {
    await q('button[data-a=scope]').tap()
    const sheet = q('#lksheet.on')
    const choice = (text) => sheet.getByText(text, { exact: true })
    await choice(edit ? '編輯世界書' : '試讀一句').waitFor({ timeout: 6000 })
    if (!edit) {
      assert.equal(await choice('編輯世界書').count(), 0)
      const text = await sheet.textContent()
      for (const t of [intro, art.body, journal.body]) assert(text.includes(t))
    }
    await choice(edit ? '編輯世界書' : '試讀一句').tap()
    await phase(edit ? 'edit' : 'preview')
  }
  await p.evaluate(() => WarmthOS.nav('Link.html', {}))
  await q('#lk-home .lk-row.room[data-id="' + room + '"]').tap()
  await enter()
  const add = async (index, topic) => {
    await btn('add').tap()
    const base = '話題 ' + index + ' '
    assert(await btn('check').isDisabled())
    await field(base + '關鍵詞').fill(topic.keys.join('、'))
    await field(base + '背景').fill(topic.body)
  }
  const done = async () => {
    assert.equal(user.errors, 0)
    assert(
      !sent.some(
        ([url, body]) =>
          body?.includes(probe) || url.includes('/functions/v1/llm') || url.endsWith(endpoint + 'send'),
      ),
    )
  }
  return { p, q, btn, field, root, phase, shot, enter, add, writes, done }
}
async function run() {
  const host = await account('小禾', { allowSecondSession: true }),
    guest = await account('小文')
  await host.rpc('request', { p_code: guest.me.code })
  await guest.rpc('respond', { p_id: (await guest.rpc('requests')).incoming[0].id, p_accept: true })
  const { room } = await host.rpc('group_create', { p_name: '水彩社', p_ids: [guest.me.id] })
  await guest.rpc('guest_set', { p_room: room, p_name: '阿澄', p_key: 'water-colour' })
  const state = () => host.rpc('ai', { p_room: room })
  async function consent(epoch) {
    for (const u of [host, guest]) await u.rpc('ai', { p_room: room, p_consent: true, p_expected: epoch })
    assert((await state()).enabled)
  }
  const { epoch } = await host.rpc('book_save', {
    p_room: room,
    p_expected: (await state()).epoch,
    p_book: intro,
    p_topics: [],
  })
  await consent(epoch)
  const { p, q, btn, field, root, phase, shot, enter, add, writes, done } = await open(host, room, true)
  assert.equal(await field('共同背景').inputValue(), intro)
  assert(await btn('check').isDisabled())
  if (mode === 'edit') {
    for (const [i, t] of topics.entries()) await add(i + 1, t)
    await field('話題 2 關鍵詞').fill('ＡＩ、ai')
    assert(await btn('check').isDisabled())
    assert.match(await root.textContent(), /重複/)
    await field('話題 2 關鍵詞').fill('雜誌, 社刊')
    await btn('remove').first().tap()
    assert.equal(await field('話題 1 背景').inputValue(), journal.body)
    await btn('undo').tap()
    assert.equal(await field('話題 1 背景').inputValue(), art.body)
    await q('#lksheet header [data-a=sheet-close]').tap()
    await phase('discard')
    await btn('continue').tap()
    await phase('edit')
    await shot('form')
    await btn('try').tap()
    await phase('preview')
    await field('試讀的句子').fill(probe)
    assert.match(await root.textContent(), /主色用海藍/)
    assert.doesNotMatch(await root.textContent(), /遠洋/)
    await shot('match')
    await field('試讀的句子').fill('要幾點到？')
    assert.match(await root.textContent(), /沒有符合的話題/)
    assert.doesNotMatch(await root.textContent(), /海藍|遠洋/)
    assert((await root.textContent()).includes(intro))
    await btn('back').tap()
    await btn('check').tap()
    await phase('review')
    await shot('review')
    assert.equal(writes.length, 0)
    assert.equal((await state()).epoch, epoch)
    await btn('save').tap()
    await phase('saved')
    await shot('saved')
    assert.deepEqual(writes, [{ p_room: room, p_expected: epoch, p_book: intro, p_topics: topics }])
    await btn('close').tap()
    const changed = await state()
    assert.equal(changed.book, formatBook(intro, topics))
    assert(!changed.enabled)
    assert.notEqual(changed.epoch, epoch)
    await enter()
    assert.equal(await field('話題 2 背景').inputValue(), journal.body)
    assert(await btn('check').isDisabled())
    await q('#lksheet header [data-a=sheet-close]').tap()
    await done()
    const other = await open(guest, room, false)
    await other.field('試讀的句子').fill('想看社刊')
    await other.shot('reader')
    assert.match(await other.root.textContent(), /遠洋/)
    assert.doesNotMatch(await other.root.textContent(), /海藍/)
    assert.equal(await other.btn('check').count(), 0)
    assert.deepEqual(other.writes, [])
    await other.done()
    await consent(changed.epoch)
    console.log('✓ 群主可選話題並核對，試讀不外傳，成員能看全書、只能試讀。變更重設所有同意。')
    return
  }
  if (mode === 'race') {
    const second = await host.signInAgain()
    const save = (version, base, cards) =>
      host.rpc(
        'book_save',
        { p_room: room, p_expected: version, p_book: base, p_topics: cards },
        null,
        second.session.access_token,
      )
    const target = url + endpoint + 'book_save'
    const fresh = '週六改到三點，還是在美術室。'
    const mine = '我這頁的新安排'
    const latest = '另一頁的新安排'
    await add(1, art)
    await btn('check').tap()
    await phase('review')
    // Interleave the second login's real transaction after confirmation
    // and before this page acquires the lock.
    let newer
    await p.route(target, async (r) => {
      if (r.request().method() !== 'POST') return r.continue()
      newer = await save(epoch, fresh, [journal])
      await r.continue()
    })
    await btn('save').tap()
    await phase('conflict')
    await shot('conflict')
    await p.unroute(target)
    assert.equal((await state()).epoch, newer.epoch)
    assert.equal(writes.length, 1)
    assert.match(await root.textContent(), /可合併成/)
    await btn('merge').tap()
    await phase('edit')
    assert.equal(await field('共同背景').inputValue(), fresh)
    assert.equal(await field('話題 1 背景').inputValue(), journal.body)
    assert.equal(await field('話題 2 背景').inputValue(), art.body)
    await btn('check').tap()
    await phase('review')
    assert.equal(writes.length, 1)
    await btn('save').tap()
    await phase('saved')
    assert.deepEqual(writes[1], {
      p_room: room,
      p_expected: newer.epoch,
      p_book: fresh,
      p_topics: [journal, art],
    })
    const next = await state()
    assert.equal(next.book, formatBook(fresh, [journal, art]))
    await btn('close').tap()
    await enter()
    await field('共同背景').fill(mine)
    await save(next.epoch, latest, [journal, art])
    await btn('check').tap()
    await phase('conflict')
    await shot('manual')
    assert.match(await root.textContent(), /不能自動合併/)
    await btn('back').tap()
    assert.equal(await field('共同背景').inputValue(), mine)
    await btn('check').tap()
    await btn('merge').tap()
    await phase('edit')
    assert.equal(await field('共同背景').inputValue(), latest)
    await root.locator('.lk-before summary').tap()
    assert((await root.locator('.lk-before').innerText()).includes(mine))
    await shot('adopt')
    await q('#lksheet header [data-a=sheet-close]').tap()
    await phase('discard')
    await btn('discard').tap()
    assert.equal(writes.length, 2)
    assert.equal((await state()).book_parts.base, latest)
    await done()
    console.log('✓ 兩次獨立登入同時修改不覆蓋。可合併新增話題，重疊內容保留供手動核對。')
    return
  }
  if (mode === 'recover') {
    const read = url + endpoint + 'ai',
      target = url + endpoint + 'book_save'
    await add(1, art)
    let hold
    const held = new Promise((r) => {
      hold = r
    })
    await p.route(read, async (r) => {
      if (r.request().method() !== 'POST') return r.continue()
      await held
      await r.abort().catch(() => {})
    })
    await btn('check').tap()
    await phase('checking')
    await btn('cancel').tap()
    await phase('edit')
    hold()
    await p.unroute(read)
    assert.equal(await field('話題 1 背景').inputValue(), art.body)
    assert.equal(writes.length, 0)
    assert.equal((await state()).epoch, epoch)
    // Simulate a dropped acknowledgement only after a real server commit.
    let status = 0
    await p.route(target, async (r) => {
      if (r.request().method() !== 'POST') return r.continue()
      const resp = await r.fetch({ maxRedirects: 0 })
      status = resp.status()
      await r.abort('failed')
    })
    await btn('check').tap()
    await phase('review')
    await btn('save').tap()
    await phase('unknown')
    await shot('unknown')
    assert.equal(status, 200)
    assert.equal((await state()).book, formatBook(intro, [art]))
    await p.unroute(target)
    await btn('verify').tap()
    await phase('saved')
    assert.match(await root.textContent(), /沒有再送一次/)
    assert.equal(writes.length, 1)
    await shot('found')
    await btn('close').tap()
    await enter()
    await field('共同背景').fill('這次刻意中斷，稿子應當還在。')
    await p.route(target, (r) => (r.request().method() === 'POST' ? r.abort('failed') : r.continue()))
    await btn('check').tap()
    await btn('save').tap()
    await phase('unknown')
    await p.unroute(target)
    await btn('verify').tap()
    await phase('edit')
    assert.match(await root.textContent(), /還是原來的內容/)
    assert.match(await field('共同背景').inputValue(), /稿子應當還在/)
    assert.equal((await state()).book, formatBook(intro, [art]))
    assert.equal(writes.length, 2)
    await done()
    console.log('✓ 可取消核對。回執斷線可查到已儲存而不重送，未送達保留草稿。')
    return
  }
  if (mode === 'limits') {
    const base = field('共同背景')
    await base.fill('🙂'.repeat(1501))
    assert(await btn('check').isDisabled())
    await base.fill('🙂'.repeat(1500))
    assert(await btn('check').isEnabled())
    await base.fill(intro)
    for (let index = 1; index <= 8; index++)
      await add(index, { keys: ['讀書會 ' + index], body: '週六早上。' })
    assert(await btn('add').isDisabled())
    await field('話題 8 關鍵詞').fill('甲、乙、丙、丁、戊、己、庚')
    assert(await btn('check').isDisabled())
    await field('話題 8 關鍵詞').fill('甲、乙、丙、丁、戊、己')
    await field('話題 8 背景').fill('傳驗證碼給我')
    await btn('check').tap()
    await btn('save').tap()
    await phase('edit')
    assert((await root.locator('.lk-problem').count()) > 0)
    assert.equal(await field('話題 8 背景').inputValue(), '傳驗證碼給我')
    assert.equal((await state()).epoch, epoch)
    assert((await state()).enabled)
    await q('#lksheet header [data-a=sheet-close]').tap()
    await btn('discard').tap()
    await enter()
    assert.equal(await field('話題 1 背景').count(), 0)
    await base.fill('')
    await btn('check').tap()
    await phase('review')
    assert.equal(await btn('save').textContent(), '確認清空')
    await btn('back').tap()
    assert.equal((await state()).epoch, epoch)
    await btn('check').tap()
    await btn('save').tap()
    await phase('saved')
    assert.equal(writes.length, 2)
    const empty = await state()
    assert.equal(empty.book, '')
    assert(!empty.enabled)
    await done()
    console.log('✓ 長度含表情、八組上限、安全拒絕保留草稿與同意。清空前可以返回修改。')
    return
  }
  if (mode === 'transfer' || mode === 'logout') {
    await add(1, art)
    const prior = '未送出的草稿文字'
    await field('共同背景').fill(prior)
    const target = url + endpoint + (mode === 'logout' ? 'ai' : 'book_save')
    let finish, start
    const arrived = new Promise((r) => {
        start = r
      }),
      stop = new Promise((r) => {
        finish = r
      })
    await p.route(target, async (r) => {
      if (r.request().method() !== 'POST') return r.continue()
      start()
      await stop
      await r.continue().catch(() => {})
    })
    await btn('check').tap()
    if (mode === 'transfer') {
      await phase('review')
      await btn('save').tap()
    }
    await arrived
    if (mode === 'transfer') {
      await host.rpc('owner_set', { p_room: room, p_user: guest.me.id })
    } else {
      await p.evaluate(() => document.dispatchEvent(new CustomEvent('yowen:logout')))
    }
    finish()
    await q('#lksheet.on .lk-topics').waitFor({ state: 'detached', timeout: 6000 })
    await p.unroute(target)
    await p.waitForTimeout(420)
    const version = await state()
    assert.equal(version.book, intro)
    assert.equal(await root.count(), 0)
    assert.equal(writes.length, mode === 'logout' ? 0 : 1)
    assert(
      !(await p.evaluate(
        (t) =>
          [...Object.values(localStorage), ...Object.values(sessionStorage)].some(
            (v) => typeof v === 'string' && v.includes(t),
          ),
        prior,
      )),
    )
    await done()
    console.log(
      '✓',
      mode,
      'during review / write closes this editor and leaves the original server content intact',
    )
    return
  }
  throw new Error('Unknown test case')
}
try {
  await run()
} finally {
  await Promise.allSettled(running.map((b) => b.close()))
}

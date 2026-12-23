// Run with disposable loopback Auth, PostgreSQL and Realtime only. Seed
// the example lines with genuine message and receipt RPCs before sign-in.
import assert from 'node:assert/strict'
import { randomUUID as uuid } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { withLocalEdge } from '../casebook-test/loopback.mjs'
import { account, running, openPeer } from './isolated.mjs'

const width = Number(process.env.DIRECT_WIDTH || 390),
  mode = process.env.PRACTICE_MODE || 'ui'
const key = 'book-guests'
const cfg = { key, charId: 'paper', name: '阿澄', every: false, away: false, reviewed: true }
const style = '說話簡短，用繁體中文。',
  mine = '社團搭檔，叫我小禾',
  old = '同班同學，叫對方小文'
const next = '手作社學姊，叫對方「文姐」',
  voice = '直接接話，聊到摺紙可以多說一句。'
const source = '小文，六點在美術教室見。'
const nick = '小文'
async function run(lab) {
  const h = await account('星野'),
    outside = await account('其他人')
  let a = await account(nick),
    b = await account(nick)
  for (const u of [a, b]) {
    await h.rpc('request', { p_code: u.me.code })
    const req = await u.rpc('requests')
    await u.rpc('respond', { p_id: req.incoming[0].id, p_accept: true })
  }
  const { room } = await h.rpc('group_create', { p_name: '紙船手作社', p_ids: [a.me.id, b.me.id] })
  const args = { p_room: room }
  const members = (await h.rpc('room', args)).members
  if (members[mode === 'reverse' ? 2 : 1].id !== a.me.id) [a, b] = [b, a]
  for (const u of [a, b]) await u.rpc('guest_set', { ...args, p_key: key, p_name: cfg.name })
  const { epoch } = await h.rpc('ai', args)
  for (const u of [a, b, h]) await u.rpc('ai', { ...args, p_consent: true, p_expected: epoch })
  const other = await b.rpc('send', {
    ...args,
    p_kind: 'bot',
    p_body: '教室的鑰匙在社長那裡。',
    p_meta: { epoch },
    p_client_id: uuid(),
  })
  const direct = (who, line) =>
    who.rpc('direct_guest', {
      ...args,
      p_owner: a.me.id,
      p_key: key,
      p_epoch: epoch,
      p_body: line,
      p_client_id: uuid(),
    })
  const prompt =
    mode === 'plain'
      ? await b.rpc('send', {
          ...args,
          p_kind: 'text',
          p_body: '阿澄，幾點一起摺紙船？',
          p_client_id: uuid(),
        })
      : await direct(b, '阿澄，幾點一起摺紙船？')
  const turn = { ...args, p_key: key, p_epoch: epoch, p_origin: prompt.id, p_trigger: prompt.id }
  const begin = await a.rpc('begin_turn', turn)
  assert(begin.claimed)
  const answer = await a.rpc('send_checked', {
    ...turn,
    p_seen: prompt.id,
    p_client_id: uuid(),
    p_body: source,
    p_stamp: begin.stamp,
  })
  if (mode !== 'plain') assert.equal(answer.meta.answered, prompt.id)
  const read = () =>
    b
      .rpc('messages', args)
      .then((x) => x.messages.filter((m) => ['text', 'bot'].includes(m.kind)).map((m) => [m.id, m.body]))
  const original = await read()
  const allowed = { ...args, p_key: key, p_id: answer.id, p_epoch: epoch }
  await outside.rpc('correction', allowed, /LINK_FORBIDDEN/)
  await b.rpc('correction', allowed, /LINK_GONE/)
  const p = await openPeer(a, width, { exactViewport: true })
  const sibling = ['race', 'undo'].includes(mode) ? await p.context().newPage() : null
  if (sibling) {
    await sibling.goto(new URL('/docs/warmth-correction.html', p.url()).href)
    await p.bringToFront()
  }
  const net = [],
    models = []
  p.on('request', (r) => {
    if (r.method() !== 'POST') return
    if (r.url().endsWith('/v1/chat/completions')) models.push(1)
    const m = r.url().match(/\/rpc\/warmth_link_(\w+)$/)
    if (m) net.push([m[1], r.postDataJSON()])
  })
  const id = a.me.id,
    slot = 'warmth.local.link.role.' + id + '.' + room
  const stored = () => p.evaluate((k) => localStorage.getItem(k), slot)
  const roster = await p.evaluate(
    async ({ id, room, cfg, style, mine, old, empty }) => {
      const { db } = YWVecMemApp,
        t = Date.now()
      db.setSetting('yw:initMode', 'none')
      db.setSetting('angel:sim', false)
      db.run(
        "INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        cfg.charId,
        cfg.name,
        JSON.stringify({
          persona: '阿澄是手作社社員，最喜歡摺紙船。',
          relation: 'PRIVATE_RELATION',
          speech: { notes: 'PRIVATE_STYLE', callUser: 'PRIVATE_NAME', length: 'short' },
          proactiveOff: true,
        }),
        t,
        t,
      )
      const people = WarmthGuests.roomPeers(await WarmthLink.room(room))
      if (
        !empty &&
        !WarmthGuests.localProfile(id, room, cfg, {
          wpm: 80,
          style,
          ties: Object.fromEntries(
            people.map((p) => [p.key, p.me ? mine : p.host ? '手作社社長' : p.bot ? '另一組的搭檔' : old]),
          ),
        })
      )
        throw Error('setup')
      localStorage.setItem('warmth.link.guest.' + id, JSON.stringify({ [room]: cfg }))
      await WarmthGuests.sync()
      return people
    },
    { id, room, cfg, mine, old, style, empty: mode === 'empty' },
  )
  await p.waitForFunction(
    ([r, c, e]) => WarmthGuests.roomContext(r, c.charId, e, [])?.key === c.key,
    [room, cfg, epoch],
    { timeout: 18000 },
  )
  const before = await stored()
  if (lab) assert.ok(await p.evaluate(() => YWOfficial.addProvider(true)))
  const asker = roster.findIndex((x) => x.id === b.me.id && !x.bot)
  assert.equal(asker, mode === 'reverse' ? 1 : 2)
  const frame = p.frameLocator('iframe[src*="Link.html"]').last(),
    q = (s) => frame.locator(s),
    fix = q('#lksheet.on .lk-correction')
  async function stage(name) {
    try {
      await q('#lksheet.on .lk-correction[data-fix="' + name + '"]').waitFor({ timeout: 9500 })
    } catch (e) {
      console.log(
        'missing',
        name,
        'saw',
        await q('#lksheet')
          .textContent({ timeout: 660 })
          .then((x) => x?.slice(-161))
          .catch(() => 'closed'),
      )
      throw e
    }
  }
  const btn = (k) => fix.locator('[data-correction="' + k + '"]')
  async function shot(label, node = fix) {
    await node.evaluate(async (el) => {
      await document.fonts.ready
      await Promise.allSettled(
        el.ownerDocument
          .getAnimations()
          .filter((x) => x.playState === 'running' && x.effect?.getComputedTiming()?.endTime < 1300)
          .map((x) => x.finished),
      )
    })
    const rect = await node.boundingBox()
    assert(
      rect && rect.x >= -1 && rect.x + rect.width <= width + 1 && rect.y >= -1 && rect.y + rect.height <= 845,
      JSON.stringify(rect),
    )
    const bad = await node.evaluate((el) =>
      [el, ...el.querySelectorAll('button:not(.cr-av),.lk-sample,p')]   // 頭像的可按範圍本來就比圖大一圈（::after 往外 6px）
        .filter((c) => c.scrollWidth > c.clientWidth + 1)
        .map((c) => [c.tagName, c.className, c.scrollWidth, c.clientWidth]),
    )
    assert.deepEqual(bad, [])
    if (!process.env.PRACTICE_SHOTS) return
    await mkdir(process.env.PRACTICE_SHOTS, { recursive: true })
    await p.screenshot({
      path: join(
        process.env.PRACTICE_SHOTS,
        'fix-' + (process.env.TABLE_WEBKIT ? 'w' : 'c') + width + '-' + mode + '-' + label + '.png',
      ),
      animations: 'disabled',
      scale: 'css',
    })
  }
  const line = (m) => q('.lk-msg[data-id="' + m.id + '"] [data-menu]').first()
  const choice = frame.getByRole('menuitem', { name: '更正稱呼與口吻', exact: true })
  const open = async (guide = false) => {
    await line(answer).press('Enter')
    await frame.locator('.lkc-menu[open] .lkc-more').tap()
    await choice.waitFor()
    if (guide) await shot('menu', choice)
    await choice.tap()
    await stage('draft')
  }
  const select = fix.locator('select'),
    tie = fix.locator('input'),
    tone = fix.locator('textarea')
  await p.evaluate(() => WarmthOS.nav('Link.html', {}))
  await q('#lk-home .lk-row.room[data-id="' + room + '"]').tap()
  await q('button[data-a=scope]').filter({ hasText: 'AI 已授權' }).waitFor()
  await line(answer).waitFor()
  await shot('room', q('#lkroot'))
  await line(other).press('Enter')
  await frame.getByRole('menuitem', { name: '引用', exact: true }).waitFor()
  assert.equal(await choice.count(), 0)
  await p.keyboard.press('Escape')
  await open(true)
  if (mode === 'plain') {
    assert.equal(await select.inputValue(), '-1')
    assert(await btn('review').isDisabled())
    assert(await tie.isDisabled())
    await shot('plain')
    await select.selectOption(String(asker))
  } else assert.equal(await select.inputValue(), String(asker))
  await shot('start')
  assert.equal(await tie.inputValue(), mode === 'empty' ? '' : old)
  assert.equal(await tone.inputValue(), mode === 'empty' ? '' : style)
  await tie.fill(next)
  await tone.fill(voice)
  await fix.locator('b').first().tap()
  await shot('draft')
  await btn('review').tap()
  await stage('review')
  assert((await fix.textContent()).includes(next))
  assert.equal(await stored(), before)
  await shot('review')
  await btn('edit').tap()
  await stage('draft')
  assert.equal(await tie.inputValue(), next)
  await btn('review').tap()
  await stage('review')
  const replaceInSibling = async (label) => {
    const row = JSON.parse(await stored())
    row.profile.style = label
    await sibling.evaluate(([slot, value]) => localStorage.setItem(slot, value), [slot, JSON.stringify(row)])
    await sibling.close()
    return JSON.stringify(row)
  }
  if (['race', 'cancel', 'stale', 'offline', 'question'].includes(mode)) {
    assert.equal(await stored(), before)
    if (mode === 'stale') {
      await h.rpc('ai', { ...args, p_consent: false, p_expected: epoch })
      if (await btn('save').isVisible())
        await btn('save')
          .tap({ timeout: 1300 })
          .catch(() => {})
      await p.waitForTimeout(620)
      assert.equal(await btn('save').count(), 0)
      assert.equal(await stored(), before)
      assert.equal(models.length, 0)
      console.log('✓ Revoked room consent during review cannot change the profile')
      return
    }
    if (mode === 'question') {
      await b.rpc('recall', { p_id: prompt.id })
      await btn('save').tap()
      await stage('problem')
      assert.equal(await stored(), before)
      await btn('close').tap()
      await open()
      assert.equal(await select.inputValue(), '-1')
      assert(await tie.isDisabled())
      assert.equal(models.length, 0)
      console.log('✓ Recalled question invalidates approval, next open never guesses the name')
      return
    }
    let seen, release
    const arrived = new Promise((r) => (seen = r)),
      proceed = new Promise((r) => (release = r))
    const origin = process.env.LOCAL_SUPABASE_URL
    assert.match(origin || '', /^http:\/\/127\.0\.0\.1:\d+$/)
    await p.route(
      origin + '/rest/v1/rpc/warmth_link_correction',
      async (r) => {
        seen()
        await proceed
        try {
          if (mode === 'offline') await r.abort('internetdisconnected')
          else await r.continue()
        } catch {}
      },
      { times: 1 },
    )
    await btn('save').tap()
    await arrived
    let expected = before
    if (mode === 'race') expected = await replaceInSibling('另一分頁已經改好的口吻')
    if (mode === 'cancel') {
      await btn('close').tap()
      await q('#lksheet.on').waitFor({state:'detached',timeout:1800})
    }
    release()
    if (mode !== 'cancel') await stage('problem')
    await p.waitForTimeout(440)
    assert.equal(await stored(), expected)
    assert.deepEqual(await read(), original)
    assert.equal(models.length, 0)
    assert.equal(a.errors, 0)
    console.log('✓', mode, 'during final server check, no stale overwrite or group post')
    return
  }
  await btn('save').tap()
  await stage('saved')
  const got = JSON.parse(await stored())
  const prior = before ? JSON.parse(before).profile : { style: '', ties: {}, wpm: 0 }
  assert.deepEqual(got, {
    key,
    charId: cfg.charId,
    profile: { ...prior, style: voice, ties: { ...prior.ties, [roster[asker].key]: next } },
  })
  await shot('saved')
  if (mode === 'undo') {
    const changed = await replaceInSibling('其他分頁改過')
    await btn('undo').tap()
    await stage('problem')
    assert.equal(await stored(), changed)
    assert.deepEqual(await read(), original)
    assert.equal(models.length, 0)
    console.log('✓ Undo respects edits in another tab')
    return
  }
  if (mode === 'trial' || lab) {
    assert.equal(models.length, 0)
    assert.deepEqual(await read(), original)
    await btn('practice').tap()
    const trial = q('#lksheet.on .lk-practice[data-step]')
    const go = async (step) =>
      q('#lksheet.on .lk-practice[data-step="' + step + '"]').waitFor({
        timeout: step === 'result' ? 90000 : 9000,
      })
    await go('draft')
    assert.equal(await trial.locator('textarea').inputValue(), '')
    assert((await trial.locator('option:checked').textContent()).includes(roster[asker].label))
    await trial.locator('textarea').fill('阿澄，你平常都怎麼稱呼我？')
    await shot('try', trial)
    await trial.locator('[data-trial=review]').tap()
    await go('review')
    const disclosed = await trial.innerText()
    assert.ok(disclosed.includes(next) && disclosed.includes(voice) && disclosed.includes(mine))
    for (const hidden of [source, old, 'PRIVATE_', '手作社社長', '另一組的搭檔'])
      assert(!disclosed.includes(hidden))
    assert.equal(models.length, 0)
    if (!lab) {
      await trial.locator('[data-trial=edit]').tap()
      await trial.locator('[data-trial=back]').tap()
      assert.equal(await q('[aria-label="與對方的關係和稱呼"]').inputValue(), next)
      assert.deepEqual(await read(), original)
      console.log(
        '✓ No prior text or other ties copied into opt-in rehearsal, no generation without confirmation',
      )
      return
    }
    await trial.locator('[data-trial=ask]').tap()
    await go('result')
    const example = await trial.locator('.spoken p').textContent()
    console.log('Trial result', example)
    assert.match(example, /文姐/)
    await shot('example', trial)
    assert.equal(lab.requests.length, 1)
    const used = JSON.stringify(lab.requests[0].messages)
    for (const hidden of [
      source,
      old,
      'PRIVATE_',
      '手作社社長',
      '另一組的搭檔',
      room,
      epoch,
      id,
      key,
      b.me.id,
    ])
      assert(!used.includes(hidden))
    assert(used.includes('文姐') && used.includes(voice))
    assert.deepEqual(await read(), original)
    await q('#lksheet.on header [data-a=sheet-close]').tap()
    await p.waitForFunction(
      ([r, id, k, e]) => WarmthGuests.practiceSeat(r, id, 'paper', k, e),
      [room, id, key, epoch],
      { timeout: 8000 },
    )
    const started = Date.now()
    const m = await direct(b, '今天有帶色紙，你平常怎麼叫我？')
    const result = async () =>
      (await b.rpc('messages', args)).messages.filter((x) => x.id > m.id && x.kind === 'bot')
    let replies = []
    while (Date.now() - started < 85000 && replies.length === 0) {
      replies = await result()
      if (!replies.length) await new Promise((resolve) => setTimeout(resolve, 340))
    }
    console.log('Group reply count and elapsed ms', replies.length, Date.now() - started)
    assert.equal(replies.length, 1)
    const sent = replies[0]
    assert.equal(sent.sender, id)
    assert.equal(sent.meta.answered, m.id)
    console.log('Group result', sent.body)
    assert.match(sent.body, /文姐/)
    assert.equal(lab.requests.length, 2)
    const prompt = JSON.stringify(lab.requests[1].messages)
    for (const hidden of [old, 'PRIVATE_', room, epoch, id, key, b.me.id]) assert(!prompt.includes(hidden))
    assert(prompt.includes('文姐') && prompt.includes(voice))
    const elapsed = await p.evaluate(([r, id, key]) => WarmthGuests.timing(r, id, key), [room, id, key])
    console.log('Observed timing', JSON.stringify(elapsed))
    const base = process.env.LOCAL_SUPABASE_URL
    assert.match(base || '', /^http:\/\/127\.0\.0\.1:\d+$/)
    for (const u of [a, b, h]) {
      const receipt = await fetch(
        base + '/rest/v1/warmth_charges?select=cost&cat=eq.chat&user_id=eq.' + u.session.user.id,
        {
          redirect: 'error',
          headers: {
            apikey: process.env.LOCAL_ANON_KEY,
            Authorization: 'Bearer ' + process.env.LOCAL_SERVICE,
          },
        },
      )
      assert.equal(receipt.status, 200)
      assert.deepEqual(
        (await receipt.json()).map((x) => x.cost),
        u === a ? [1, 1] : [],
      )
    }
    assert.equal((await result()).length, 1)
    assert.equal(a.errors, 0)
    console.log(
      '✓ Local model used the revised tie in rehearsal and the next confirmed group turn, two isolated receipts',
    )
    return
  }
  await btn('undo').tap()
  await stage('restored')
  assert.equal(await stored(), before)
  await shot('restored')
  await btn('done').tap()
  assert.deepEqual(await read(), original)
  assert.equal(models.length, 0)
  const calls = net.filter(([method]) => method === 'correction')
  assert.equal(calls.length, 3)
  for (const [, coords] of calls) assert.deepEqual(coords, allowed)
  assert(!JSON.stringify(net).includes(next))
  assert.equal(a.errors, 0)
  console.log(
    '✓',
    mode,
    'roster, selected correction, 80 WPM retained where set, undo, no posts or model usage',
  )
}
try {
  if (process.env.LOCAL_GENERATION === '1') await withLocalEdge(run)
  else await run(null)
} finally {
  await Promise.all(running.map((b) => b.close()))
}

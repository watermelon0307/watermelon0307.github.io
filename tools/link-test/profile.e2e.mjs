// Disposable loopback Auth, PostgREST, Realtime and separate cloud logins.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { account, openPeer, running } from './isolated.mjs'
const url = process.env.LOCAL_SUPABASE_URL
const width = Number(process.env.DIRECT_WIDTH || 390)
const mode = process.env.PRACTICE_MODE || 'compare'
const shots = process.env.PRACTICE_SHOTS
const key = 'watercolors',
  cfg = { key, charId: 'paper', name: '阿澄', every: false, away: true, reviewed: true }
const localStyle = '說話簡短，喜歡聊摺紙。',
  remoteStyle = '聊到手作時，多說一句紙的觸感。'
const mine = '帶你入社的同學，叫我阿文',
  friend = '同社同學，叫對方小文',
  older = '手作社學姊，叫對方文姐',
  other = '另一組的搭檔'
const newStyle = '色鉛筆要先分類。'
const brief = '阿澄喜歡摺紙，常帶著自己的色紙。'
async function main() {
  const owner = await account('小文', { allowSecondSession: true })
  const friendUser = await account('小文')
  const another = await owner.signInAgain()
  await owner.rpc('request', { p_code: friendUser.me.code })
  await friendUser.rpc('respond', { p_id: (await friendUser.rpc('requests')).incoming[0].id, p_accept: true })
  const { room } = await owner.rpc('group_create', { p_name: '紙船手作社', p_ids: [friendUser.me.id] })
  const id = owner.me.id,
    member = friendUser.me.id
  for (const u of [owner, friendUser])
    await u.rpc('guest_set', { p_room: room, p_key: key, p_name: cfg.name })
  const state = () => owner.rpc('ai', { p_room: room })
  const { epoch } = await state()
  for (const u of [owner, friendUser]) await u.rpc('ai', { p_room: room, p_consent: true, p_expected: epoch })
  const cc = { p_room: room, p_key: key, p_owner: id }
  const a = await owner.rpc('guest_review', { ...cc, p_op: 'read' })
  await owner.rpc('guest_review', {
    ...cc,
    p_op: 'share',
    p_persona: 'PRIVATE_AWAY_CARD',
    p_every: false,
    p_expected: a.version,
  })
  const read = () => owner.rpc('profile_review', { ...cc, p_op: 'read', p_epoch: epoch })
  const people = (await owner.rpc('room', { p_room: room })).members
  const seat = (member, tie, guest) => ({
    member,
    tie,
    joined: people.find((x) => x.id === member).joined_at,
    ...(guest ? { guest } : {}),
  })
  const cloud = (version, style) =>
    owner.rpc(
      'profile_review',
      {
        ...cc,
        p_op: 'share',
        p_expected: version,
        p_epoch: epoch,
        p_profile: { style, ties: [seat(id, mine), seat(member, older), seat(member, other, key)] },
      },
      null,
      another.session.access_token,
    )
  const first = await cloud((await read()).version, remoteStyle)
  const p = await openPeer(owner, width, { exactViewport: true })
  const net = [],
    replacements = [],
    receipts = [],
    out = []
  p.on('request', (r) => {
    if (r.method() !== 'POST') return
    const name = /\/rpc\/warmth_link_(\w+)$/.exec(r.url())?.[1]
    if (name === 'profile_review') net.push(r.postDataJSON())
    if (name === 'guest_receipt') receipts.push(r.postDataJSON())
    if (name === 'guest_refresh' || (name === 'guest_review' && r.postDataJSON().p_op !== 'read'))
      replacements.push([name, r.postDataJSON()])
    if (
      ['guest_profile', 'send', 'direct_guest', 'begin_turn'].includes(name) ||
      r.url().includes('/functions/v1/llm/') ||
      r.url().endsWith('/v1/chat/completions')
    )
      out.push(name)
  })
  const slot = 'warmth.local.link.role.' + id + '.' + room
  const stored = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), slot)
  const roster = await p.evaluate(
    async ({ id, room, cfg, mine, friend, localStyle, other, brief }) => {
      const { db } = YWVecMemApp,
        now = Date.now()
      db.setSetting('yw:initMode', 'none')
      db.setSetting('angel:sim', false)
      db.run(
        "INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        cfg.charId,
        cfg.name,
        JSON.stringify({
          persona: 'PRIVATE_LOCAL_PERSONA',
          relation: 'PRIVATE_RELATION',
          speech: { notes: 'PRIVATE_STYLE', callUser: 'PRIVATE_NAME' },
          proactiveOff: true,
        }),
        now,
        now,
      )
      const all = WarmthGuests.roomPeers(await WarmthLink.room(room))
      if (
        !WarmthGuests.localProfile(id, room, cfg, {
          wpm: 80,
          ...(brief ? { brief } : {}),
          style: localStyle,
          ties: Object.fromEntries(all.map((p) => [p.key, p.me ? mine : p.bot ? other : friend])),
        })
      )
        throw Error('missing test profile')
      localStorage.setItem('warmth.link.guest.' + id, JSON.stringify({ [room]: cfg }))
      await WarmthGuests.sync()
      return all
    },
    { id, room, cfg, mine, friend, localStyle, other, brief: mode.startsWith('keep') ? brief : '' },
  )
  await p.waitForFunction(
    ([r, c, e]) => WarmthGuests.roomContext(r, c.charId, e, [])?.key === c.key,
    [room, cfg, epoch],
    { timeout: 18000 },
  )
  const old = await stored()
  const frame = p.frameLocator('iframe[src*="Link.html"]').last(),
    q = (s) => frame.locator(s)
  const sheet = q('#lksheet.on'),
    panel = sheet.locator('.lk-profile-review'),
    button = (v) => panel.locator('[data-profile="' + v + '"]')
  const edit = (v) => sheet.getByLabel(v, { exact: true })
  async function stage(name) {
    try {
      await q('#lksheet.on .lk-profile-review[data-stage="' + name + '"]').waitFor({ timeout: 7500 })
    } catch (e) {
      console.log(
        'missing',
        name,
        await q('#lksheet')
          .textContent({ timeout: 560 })
          .then((x) => x?.slice(-183))
          .catch(() => 'closed'),
      )
      throw e
    }
  }
  async function shot(name, root = panel) {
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
    assert.doesNotMatch(await root.textContent(), /PRIVATE_|undefined|false/)
    if (!shots) return
    await q('#lktoast.on').waitFor({ state: 'detached', timeout: 6500 })
    await mkdir(shots, { recursive: true })
    await p.screenshot({
      animations: 'disabled',
      scale: 'css',
      path: join(
        shots,
        'role-' + (process.env.TABLE_WEBKIT ? 'w' : 'c') + width + '-' + mode + '-' + name + '.png',
      ),
    })
  }
  async function editRole() {
    await q('.lk-guest[data-owner="' + id + '"]').tap()
    await sheet.locator('[data-card-state]').filter({ hasText: '伺服器已啟用代答' }).waitFor()
    await sheet.locator('[data-f=profile]').tap()
    await edit('群內說話習慣').waitFor()
  }
  const open = async () => {
    await sheet.locator('[data-f=shareRole]').tap()
    await stage('compare')
  }
  const gone = () => sheet.waitFor({ state: 'detached', timeout: 5000 })
  const check = async () => {
    assert.doesNotMatch(JSON.stringify(net), /PRIVATE_|wpm/)
    for (const call of net)
      if (call.p_op === 'read') assert.deepEqual(call, { ...cc, p_epoch: epoch, p_op: 'read' })
    assert.equal(owner.errors, 0)
    assert.deepEqual(out, [])
  }
  await p.evaluate(() => WarmthOS.nav('Link.html', {}))
  await q('#lk-home .lk-row.room[data-id="' + room + '"]').tap()
  await q('button[data-a=scope]').filter({ hasText: 'AI 已授權' }).waitFor()
  if (mode.startsWith('keep')) {
    const card = sheet.locator('[data-f=cardUpdate]')
    const approve = sheet.locator('[data-f=cardAccept]')
    const inspect = sheet.locator('[data-keep-read]')
    const extra = sheet.locator('[data-keep-view]')
    const editor = sheet.locator('.lk-sh-b')
    const pick = async () => {
      await q('.lk-guest[data-owner="' + id + '"]').tap()
      await sheet.locator('[data-card-state]').filter({ hasText: '伺服器已啟用代答' }).waitFor()
      await card.scrollIntoViewIfNeeded()
    }
    await pick()
    if (mode === 'keep') await shot('entry', card)
    await card.tap()
    await approve.waitFor()
    assert.equal(await sheet.locator('[data-card-preview]').textContent(), brief)
    assert.equal(net.length, 0)
    assert.equal(replacements.length, 0)
    assert.equal(await approve.textContent(), '確認替換代答卡')
    assert(!(await sheet.textContent()).includes(remoteStyle))
    await inspect.scrollIntoViewIfNeeded()
    if (mode === 'keep') await shot('inspect', editor)
    if (mode === 'keepReset') {
      await approve.tap()
      await gone()
      assert.equal(net.length, 0)
      assert.equal(replacements.length, 1)
      assert.equal(replacements[0][0], 'guest_review')
      assert.equal((await read()).shared, false)
    } else if (mode === 'keepReadRace') {
      const next = await cloud(first.version, newStyle)
      await inspect.tap()
      await sheet.getByText(/無法核對這一版/).waitFor()
      assert(await approve.isDisabled())
      assert(!(await sheet.textContent()).includes(newStyle))
      assert.deepEqual(await read(), next)
      assert.deepEqual(replacements, [])
    } else {
      await inspect.tap()
      await extra.getByText('這次一併保留').waitFor()
      assert.equal(net.length, 1)
      assert.equal(await approve.textContent(), '確認替換並保留')
      assert.deepEqual(await extra.locator('.lk-sample p').allTextContents(), [remoteStyle, mine, older, other])
      assert.match(await extra.textContent(), /小文（成員2）/)
      assert.doesNotMatch(await extra.textContent(), /PRIVATE_|聊摺紙|叫對方小文/)
      assert.deepEqual(replacements, [])
      if (mode === 'keep') await shot('preview', editor)
      await approve.scrollIntoViewIfNeeded()
      if (mode === 'keep' || mode === 'keepRace') await shot('confirm', editor)
      if (mode === 'keepRevoke' || mode === 'keepLeave' || mode === 'keepCancel') {
        if (mode === 'keepRevoke') await friendUser.rpc('ai', { p_room: room, p_consent: false, p_expected: epoch })
        if (mode === 'keepLeave') await p.evaluate(() => WarmthOS.nav('Notes.dc.html', {}))
        if (mode === 'keepCancel') await sheet.locator('[data-a=sheet-close]').tap()
        await gone()
        assert.equal(await q('#lksheet [data-keep-view] .lk-sample').count(), 0)
        assert.deepEqual(replacements, [])
        if (mode === 'keepRevoke') assert(!(await state()).shared)
        else assert.deepEqual(await read(), first)
      } else {
        const changed = mode === 'keepRace' ? await cloud(first.version, newStyle) : null
        const lost = ['keepLost', 'keepNewer', 'keepOffline'].includes(mode)
        if (lost)
          await p.route('**/rpc/warmth_link_guest_refresh', async r => {
            if (r.request().method() !== 'POST') return r.continue()
            if (mode !== 'keepOffline') {
              const reply = await r.fetch({ maxRedirects: 0 })
              assert(reply.ok())
            }
            await r.abort('failed')
          })
        await approve.tap()
        if (mode === 'keep') {
          await gone()
          const next = await read()
          assert.notEqual(next.version, first.version)
          assert.deepEqual(next.profile, first.profile)
          await pick()
          await card.tap()
          await inspect.tap()
          await extra.getByText('這次一併保留').waitFor()
          assert.equal(await extra.locator('.lk-sample p').count(), 4)
        } else {
          await sheet.locator('[role=status]').filter({ hasText: /未替換代答卡|未收到更新確認/ }).waitFor()
          assert.equal(await extra.textContent(), '')
          if (!lost) assert(await approve.isDisabled())
          const after = await read()
          if (mode === 'keepRace') {
            assert.deepEqual(after, changed)
            await shot('stale', editor)
          } else if (mode === 'keepOld') {
            assert.match(await sheet.innerText(), /伺服器尚未支援保留補充/)
            assert.deepEqual(after, first)
          } else if (lost) {
            assert.deepEqual(after.profile, first.profile)
            assert.equal(after.version === first.version, mode === 'keepOffline')
            assert.equal(await approve.count(), 0)
            assert.deepEqual(receipts, [])
            const query = sheet.locator('[data-keep-query]')
            if (mode === 'keepLost') await shot('lost', editor)
            const newer = mode === 'keepNewer' ? await cloud(after.version, newStyle) : null
            await query.tap()
            if (mode === 'keepNewer') await sheet.getByText(/目前是另一版代答卡/).waitFor()
            else if (mode === 'keepOffline') {
              await sheet.getByText(/尚未查到這次更新/).waitFor()
              assert(await query.isEnabled())
            } else {
              await sheet.getByText(/伺服器已確認這次更新/).waitFor()
              await shot('found', editor)
            }
            assert.deepEqual(await read(), newer || after)
            assert.deepEqual(receipts, [{ ...cc, p_epoch: epoch, p_expected: first.version,
              p_receipt: replacements[0][1].p_receipt }])
          } else throw Error('unknown card retention case')
        }
        const ticket = replacements[0][1].p_receipt
        assert.match(ticket, /^[a-f0-9-]{36}$/)
        assert.deepEqual(replacements, [['guest_refresh', {
          ...cc, p_expected: first.version, p_persona: brief, p_every: false, p_epoch: epoch, p_receipt: ticket,
        }]])
        assert(!(await p.evaluate(id => JSON.stringify([localStorage, sessionStorage]).includes(id), ticket)))
      }
    }
    assert.deepEqual(await stored(), old)
    assert(net.every(x => x.p_op === 'read'))
    await check()
    console.log('✓', mode, 'server-only supplement review, same names, local draft untouched, no unrelated writes')
    return
  }
  await editRole()
  assert.equal(await edit('群內說話習慣').inputValue(), localStyle)
  assert.equal(net.length, 0)
  if (mode === 'compare') {
    await sheet.locator('[data-f=shareRole]').scrollIntoViewIfNeeded()
    await shot('entry', sheet.locator('.lk-sh-b'))
    await open()
    assert.match(await panel.textContent(), /有 2 處不同/)
    assert((await panel.textContent()).includes('小文（成員2）'))
    assert.equal(net.length, 1)
    await shot('diff')
    await button('take').tap()
    await stage('take')
    assert(await button('apply').isDisabled())
    await panel.getByRole('checkbox', { name: /小文（成員2）/ }).check()
    await shot('choose')
    await button('apply').tap()
    await panel.waitFor({ state: 'detached' })
    assert.deepEqual(await stored(), old)
    assert.equal(await edit('群內說話習慣').inputValue(), localStyle)
    assert.equal(await edit('與對方的關係和稱呼').inputValue(), older)
    assert.equal(await edit('與我的關係和稱呼').inputValue(), mine)
    await shot('local', sheet.locator('.lk-sh-b'))
    await sheet.locator('[data-f=saveRole]').tap()
    await gone()
    const prior = structuredClone(old)
    prior.profile.ties[roster.find((p) => p.id === member && !p.bot).key] = older
    assert.deepEqual(await stored(), prior)
    assert.deepEqual(await read(), first)
    await editRole()
    const AI = roster.findIndex((p) => p.bot)
    await edit('選擇群內對象').selectOption(String(AI - 1))
    await edit('與對方的關係和稱呼').fill('')
    await open()
    await button('review').tap()
    await stage('review')
    assert.match(await panel.textContent(), /1 項會從代答移除/)
    await shot('confirm')
    await button('back').tap()
    await stage('compare')
    await button('review').tap()
    assert.equal(net.filter((x) => x.p_op !== 'read').length, 0)
    await button('save').tap()
    await gone()
    const got = await read()
    assert.deepEqual(got.profile, { style: localStyle, ties: { ['m:' + id]: mine, ['m:' + member]: older } })
    assert.deepEqual(
      net.filter((x) => x.p_op !== 'read'),
      [
        {
          ...cc,
          p_epoch: epoch,
          p_expected: first.version,
          p_op: 'share',
          p_profile: { style: localStyle, ties: [seat(id, mine), seat(member, older)] },
        },
      ],
    )
    delete prior.profile.ties[roster[AI].key]
    assert.deepEqual(await stored(), prior)
    await editRole()
    await open()
    assert.match(await panel.textContent(), /設定相同/)
    assert.equal(await button('review').count(), 0)
    await button('clear').tap()
    await stage('withdraw')
    await shot('remove')
    await button('cancel').tap()
    await stage('compare')
    assert.deepEqual(await read(), got)
    await button('clear').tap()
    await button('remove').tap()
    await gone()
    const empty = await read()
    assert.equal(empty.profile, null)
    assert.equal(net.filter((x) => x.p_op === 'clear').length, 1)
    assert.deepEqual(await stored(), prior)
    assert((await owner.rpc('guest_review', { ...cc, p_op: 'read' })).away)
    await check()
    console.log('✓ 只讀取自己的群內補充，選擇一個名稱帶回並儲存，本機速度保留，核對移除與同步，再單獨清除。')
    return
  }
  const writes = () => net.filter((x) => x.p_op !== 'read')
  if (mode === 'draft') {
    await edit('群內說話習慣').fill(newStyle)
    const clear = sheet.locator('[data-f=clearRole]')
    await clear.tap()
    await stage('withdraw')
    await button('cancel').tap()
    await panel.waitFor({ state: 'detached' })
    assert.equal(await edit('群內說話習慣').inputValue(), newStyle)
    assert.deepEqual(await read(), first)
    await clear.tap()
    await stage('withdraw')
    await button('remove').tap()
    await panel.waitFor({ state: 'detached' })
    assert.equal(await edit('群內說話習慣').inputValue(), newStyle)
    assert.equal(await edit('回覆速度').inputValue(), '80')
    assert.equal(await edit('與對方的關係和稱呼').inputValue(), friend)
    assert((await sheet.textContent()).includes('代答尚未收到群內補充'))
    assert(await clear.isHidden())
    assert.deepEqual(await stored(), old)
    const cleared = await read()
    assert.equal(cleared.profile, null)
    assert.equal(writes().length, 1)
    await cloud(cleared.version, remoteStyle)
    await open()
    await button('back').tap()
    assert(await clear.isVisible())
    assert((await sheet.textContent()).includes('代答已留有上次同步的補充'))
    assert.equal(await edit('群內說話習慣').inputValue(), newStyle)
    await sheet.locator('[data-f=saveRole]').tap()
    await gone()
    const expected = structuredClone(old)
    expected.profile.style = newStyle
    assert.deepEqual(await stored(), expected)
    assert.equal((await read()).profile.style, remoteStyle)
    assert.equal(writes().length, 1)
    await check()
    console.log('✓ 清除或取消都不丟失未存的修改。重新核對時更新代答標記，儲存只寫本機。')
    return
  }
  if (mode === 'race') {
    await open()
    await button('take').tap()
    await panel.getByRole('checkbox', { name: /小文（成員2）/ }).check()
    const duringTake = await cloud(first.version, newStyle)
    await button('apply').tap()
    await stage('compare')
    assert.match(await panel.textContent(), /沒有帶入/)
    assert((await panel.textContent()).includes(newStyle))
    await button('back').tap()
    assert.equal(await edit('與對方的關係和稱呼').inputValue(), friend)
    assert.deepEqual(await stored(), old)
    await open()
    await button('review').tap()
    await stage('review')
    const sibling = await cloud(duringTake.version, '紙張沾到水怎麼辦？')
    await button('save').tap()
    await stage('compare')
    await shot('conflict')
    assert.match(await panel.textContent(), /另一頁已更新/)
    assert.match(await panel.textContent(), /紙張沾到水/)
    assert.deepEqual(await read(), sibling)
    assert.equal(writes().length, 1)
    assert.deepEqual(await stored(), old)
    await button('clear').tap()
    const newest = await cloud(sibling.version, '陪大家練習調色。')
    await button('remove').tap()
    await stage('compare')
    assert.equal(writes().length, 2)
    assert.match(await panel.textContent(), /另一頁已更新/)
    assert.deepEqual(await read(), newest)
    await button('back').tap()
    assert.equal(await edit('群內說話習慣').inputValue(), localStyle)
    assert.deepEqual(await stored(), old)
    await check()
    console.log('✓ 另一登入先改過時，舊版不能帶回、覆蓋或清除代答，保留本頁原稿。')
    return
  }
  const target = url + '/rest/v1/rpc/warmth_link_profile_review'
  if (mode === 'recover') {
    await edit('群內說話習慣').fill(newStyle)
    await open()
    await button('review').tap()
    let status = 0
    await p.route(target, async (r) => {
      if (r.request().method() !== 'POST') return r.continue()
      const result = await r.fetch({ maxRedirects: 0 })
      status = result.status()
      await r.abort('failed')
    })
    await button('save').tap()
    await stage('interrupted')
    assert.equal(status, 200)
    assert.equal(writes().length, 1)
    assert.equal((await read()).profile.style, newStyle)
    assert.deepEqual(await stored(), old)
    await p.unroute(target)
    await button('verify').tap()
    await stage('compare')
    assert.match(await panel.textContent(), /沒有重送/)
    await shot('found')
    assert.equal(writes().length, 1)
    await button('back').tap()
    assert.equal(await edit('群內說話習慣').inputValue(), newStyle)
    await sheet.locator('[data-f=saveRole]').tap()
    await gone()
    assert.equal((await stored()).profile.style, newStyle)
    await editRole()
    await open()
    await button('clear').tap()
    await p.route(target, (r) => (r.request().method() === 'POST' ? r.abort('failed') : r.continue()))
    await button('remove').tap()
    await stage('interrupted')
    await p.unroute(target)
    assert.equal(writes().length, 2)
    await button('verify').tap()
    await stage('compare')
    assert.match(await panel.textContent(), /目前內容不同/)
    assert.equal(writes().length, 2)
    assert.equal((await read()).profile.style, newStyle)
    await check()
    console.log('✓ 已儲存僅遺失回執，不自動重傳或儲存本機。清除未送達，可查詢實際內容。')
    return
  }
  if (['revoke', 'logout', 'switch', 'close'].includes(mode)) {
    if (mode === 'revoke') {
      await open()
      await button('review').tap()
      await stage('review')
    }
    let start, finish
    const waiting = new Promise((r) => {
        start = r
      }),
      defer = new Promise((r) => {
        finish = r
      })
    await p.route(target, async (r) => {
      if (r.request().method() !== 'POST') return r.continue()
      if (mode === 'revoke') {
        start()
        await defer
        await r.continue().catch(() => {})
        return
      }
      const response = await r.fetch({ maxRedirects: 0 })
      start()
      await defer
      await r.fulfill({ response }).catch(() => {})
    })
    await (mode === 'revoke' ? button('save') : sheet.locator('[data-f=shareRole]')).tap()
    await waiting
    if (mode === 'revoke') {
      await friendUser.rpc('ai', { p_room: room, p_consent: false, p_expected: epoch })
    } else if (mode === 'logout') {
      await p.evaluate(() => document.dispatchEvent(new CustomEvent('yowen:logout')))
    } else if (mode === 'close') {
      await button('back').tap()
    } else {
      const sibling = await p.context().newPage()
      await sibling.goto(new URL('/docs/warmth-correction.html', p.url()).href)
      await sibling.evaluate((k) => {
        const row = JSON.parse(localStorage.getItem(k))
        row.profile.style = '隔壁分頁剛存好的設定'
        localStorage.setItem(k, JSON.stringify(row))
      }, slot)
      await p.bringToFront()
    }
    finish()
    await panel.waitFor({ state: 'detached', timeout: 6000 })
    await p.unroute(target)
    await p.waitForTimeout(430)
    if (mode === 'close') {
      assert.equal(await edit('群內說話習慣').inputValue(), localStyle)
      assert.equal(await panel.count(), 0)
    } else await gone()
    if (mode === 'switch') assert.equal((await stored()).profile.style, '隔壁分頁剛存好的設定')
    else assert.deepEqual(await stored(), old)
    if (mode === 'revoke') {
      assert(!(await state()).enabled)
      assert(!(await state()).shared)
    } else assert.deepEqual(await read(), first)
    assert.equal(writes().length, mode === 'revoke' ? 1 : 0)
    await check()
    console.log('✓', mode, 'does not resurrect private text or overwrite the current profile')
    return
  }
  throw new Error('unknown mode')
}
try {
  await main()
} finally {
  await Promise.allSettled(running.map((b) => b.close()))
}

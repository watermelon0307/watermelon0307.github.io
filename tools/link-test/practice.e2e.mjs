// Requires a throwaway local Auth/PostgREST/Realtime/Deno stack and a
// local GGUF served by the loopback adapter. Never use a live account.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { withLocalEdge } from '../casebook-test/loopback.mjs'
import { openPeer, running, account } from './isolated.mjs'
import { until } from '../casebook-test/web.mjs'

const persona = '阿澄在手作社編紙船，收集彩色紙。口頭禪是「摺起來！」。討厭弄濕紙船。'
const style = '常用摺紙來比喻，用繁體中文。'
const labels = ['帶你入社的搭檔，叫「文姐」', '社團社長，叫「夏社長」', '新同學，叫「阿文」']
const key = 'gtest23',
  cfg = { key, charId: 'test_craft', name: '阿澄', every: false, away: false, reviewed: true }
const base = process.env.LOCAL_SUPABASE_URL
assert.match(base || '', /^http:\/\/127\.0\.0\.1:\d+$/)

const width = Number(process.env.DIRECT_WIDTH || 390)
const trialMode = process.env.PRACTICE_MODE || 'api'
const world = '社團在紅磚教室一起做手工書。'
async function run(lab) {
  const host = await account('小夏')
  let owner = await account('小文'),
    peer = await account('小文')
  for (const other of [owner, peer]) {
    await host.rpc('request', { p_code: other.me.code })
    const r = await other.rpc('requests')
    await other.rpc('respond', { p_id: r.incoming[0].id, p_accept: true })
  }
  const room = (await host.rpc('group_create', { p_name: '放學手作社', p_ids: [owner.me.id, peer.me.id] }))
    .room
  const args = { p_room: room }
  const personaTrial = ['character', 'reverse'].includes(trialMode)
  if (personaTrial) {
    const info = await host.rpc('room', args)
    const twins = info.members.filter((m) => m.id !== host.me.id)
    assert.equal(twins.length, 2)
    if (twins[trialMode === 'character' ? 0 : 1].id !== owner.me.id) [owner, peer] = [peer, owner]
  }
  await owner.rpc('guest_set', { ...args, p_key: key, p_name: cfg.name })
  const { epoch } = await host.rpc('ai', { ...args, p_book: world })
  for (const u of [host, owner, peer]) await u.rpc('ai', { ...args, p_consent: true, p_expected: epoch })
  assert.equal((await owner.rpc('ai', args)).enabled, true)
  // Read only these disposable users' totals. The fixture grants SELECT
  // to the isolated service process. No service key ever enters a page.
  async function verifyMeter(caller, expected) {
    assert.ok(process.env.LOCAL_SERVICE)
    for (const who of [host, owner, peer]) {
      const total = who === caller ? expected : 0
      for (const [table, field] of [
        ['warmth_usage', 'used'],
        ['warmth_charges', 'cost'],
      ]) {
        const uid = who.session.user.id
        const res = await fetch(
          base +
            '/rest/v1/' +
            table +
            '?select=' +
            field +
            '&cat=eq.chat&user_id=eq.' +
            encodeURIComponent(uid),
          {
            redirect: 'error',
            headers: {
              apikey: process.env.LOCAL_ANON_KEY,
              Authorization: 'Bearer ' + process.env.LOCAL_SERVICE,
            },
          },
        )
        assert.equal(res.status, 200, table)
        const rows = await res.json()
        assert.equal(
          rows.reduce((sum, x) => sum + x[field], 0),
          total,
          table,
        )
        if (table === 'warmth_charges') assert.equal(rows.length, total)
      }
    }
    console.log('✓', expected, 'unit(s) on the caller, matched receipts, zero on both other accounts')
  }

  const p = await openPeer(owner, width, { exactViewport: true })
  const count = async () =>
    (await peer.rpc('messages', args)).messages.filter((x) => x.kind === 'text' || x.kind === 'bot').length
  const snapshot = () =>
    p.evaluate(
      (id) => localStorage.getItem('warmth.local.link.role.' + id[0] + '.' + id[1]),
      [owner.me.id, room],
    )
  try {
    const requests = [],
      rpc = []
    p.on('request', (r) => {
      if (r.method() !== 'POST') return
      if (r.url().endsWith('/v1/chat/completions')) {
        const { warmth } = r.postDataJSON()
        requests.push({
          at: Date.now(),
          purpose: warmth?.p,
          kind: warmth?.k,
          hasLength: !!warmth?.len,
          pay: !!warmth?.pay,
        })
      }
      const name = r.url().match(/\/rpc\/warmth_link_(\w+)$/)?.[1]
      if (name) rpc.push(name === 'guest_review' ? name + ':' + r.postDataJSON().p_op : name)
    })
    const profile = await p.evaluate(
      async ({ room, cfg, id, persona, style, labels }) => {
        const { db } = YWVecMemApp,
          now = Date.now()
        db.setSetting('yw:initMode', 'none')
        db.setSetting('angel:sim', false)
        db.run(
          "INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          cfg.charId,
          cfg.name,
          JSON.stringify({
            persona,
            relation: 'PRIVATE_RELATION',
            speech: { callUser: 'PRIVATE_NAME', notes: 'PRIVATE_STYLE', length: 'short' },
            personality: { candor: 80 },
            proactiveOff: true,
          }),
          now,
          now,
        )
        db.run(
          "INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          'unrelated_private',
          '小文',
          JSON.stringify({ familyLock: true, persona: 'PRIVATE_FAMILY', proactiveOff: true }),
          now,
          now,
        )
        const people = WarmthGuests.roomPeers(await WarmthLink.room(room))
        const stored = WarmthGuests.localProfile(id, room, cfg, {
          wpm: 0,
          style,
          ties: Object.fromEntries(people.map((x) => [x.key, labels[x.me ? 0 : x.host ? 1 : 2]])),
        })
        localStorage.setItem('warmth.link.guest.' + id, JSON.stringify({ [room]: cfg }))
        window.guestOutcomes = []
        for (const k of ['sent', 'note'])
          window.addEventListener('warmth:guest-' + k, () => guestOutcomes.push(k))
        await WarmthGuests.sync()
        return { stored, count: people.length, labels: new Set(people.map((x) => x.label)).size }
      },
      { room, cfg, id: owner.me.id, persona, style, labels },
    )
    assert.deepEqual(profile, { stored: true, count: 3, labels: 3 })
    await p.waitForFunction(
      ([r, c, e]) => WarmthGuests.roomContext(r, c.charId, e, [])?.key === c.key,
      [room, cfg, epoch],
      { timeout: 15000 },
    )

    // Select the same official destination a user can enable in Settings.
    // The adapter and all inference traffic stay on loopback.
    if (trialMode === 'first') {
      await p.waitForFunction(() => localStorage.getItem('warmth.official.auto2') === 'done', null, {
        timeout: 16000,
      })
      const ready = await p.evaluate(async () => {
        const x = await (await fetch('/api/providers')).json()
        return (
          x.providers.length === 1 && x.defaultId === x.providers[0].id && x.providers[0].preset === 'warmth'
        )
      })
      assert.equal(ready, true)
      console.log('✓ Automatic setup registered the only available service as the default on a fresh profile')
    } else assert.ok(await p.evaluate(() => YWOfficial.addProvider(true)))
    const state = await snapshot()
    const saved = async () => assert.equal(await snapshot(), state)
    const trial = async (data) =>
      p.evaluate(async (body) => {
        const r = await fetch('/api/link/practice', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
        const detail = await r.json()
        if (!r.ok) throw Error(detail.error)
        return detail
      }, data)
    const roomInfo = await owner.rpc('room', args)
    const roster = await p.evaluate((info) => WarmthGuests.roomPeers(info), roomInfo)
    const mine = roster.find((x) => x.me),
      other = roster.find((x) => x.id === peer.me.id)
    assert.notEqual(mine.label, other.label)
    if (personaTrial) assert.equal(other.label, trialMode === 'character' ? '小文（成員2）' : '小文')
    const message = '阿澄，你平常怎麼叫我？'
    const draft = {
      characterId: cfg.charId,
      roomId: room,
      ownerId: owner.me.id,
      guestKey: key,
      guestName: cfg.name,
      epoch,
      ownerKey: mine.key,
      targetKey: other.key,
      ownerLabel: mine.label,
      targetLabel: other.label,
      message,
      style,
      mine: labels[0],
      tie: labels[2],
      includeBook: false,
    }
    const review = (draft) => trial({ op: 'review', draft })
    const ask = (x, draft) => trial({ op: 'ask', ticket: x.ticket, proof: x.proof, confirm: true, draft })
    const verify = async (i, nick, book = false) => {
      assert.equal(lab.requests.length, i + 1)
      const raw = JSON.stringify(lab.requests[i].messages)
      for (const id of [room, owner.me.id, peer.me.id, host.me.id, epoch, key, labels[1]])
        assert.ok(!raw.includes(id))
      assert.equal(raw.includes(world), book)
      assert.match(raw, /一律全年齡/)
      assert.doesNotMatch(raw, /PRIVATE|【親情設定】|【風格偏好】|是使用者的家人/)
      assert.ok(raw.includes(nick) && raw.includes(persona) && raw.includes(style))
      assert.equal(requests.length, i + 1)
      const { at, ...model } = requests[i]
      assert.deepEqual(model, { purpose: 'chat', kind: 'link', hasLength: false, pay: false })
      await saved()
    }
    if (trialMode === 'relation' || trialMode === 'relationLive') {
      // Three real accounts, two identical names. No model requested
      // while selecting a speaker, changing input or reviewing settings.
      for (const [question, tie, mode] of [
        ['阿澄，我們是什麼關係？', labels[2], 'bond'],
        ['我是你的誰？', '搭檔，叫小禾', 'bond'],
        [message, labels[2], 'name'],
        ['我們是什麼關係？再問明天哪裡見？', labels[2], ''],
        ['你跟我是什麼關係？', '同學，曾一起摺紙', ''],
        ['你跟我是什麼關係？', '', ''],
        ['誰帶你來的？', labels[2], ''],
      ]) {
        const r = await review({ ...draft, message: question, tie })
        assert.equal(r.focus || '', mode, question)
        assert.equal(r.mine, mode ? '' : labels[0])
        assert.equal(r.target, other.label)
        if (mode) assert.doesNotMatch(JSON.stringify(r), /文姐|帶你入社|夏社長/)
        if (mode === 'bond') assert.equal(r.relation, tie.split('，')[0])
        await trial({ op: 'discard', ticket: r.ticket })
      }
      const own = { ...draft, targetKey: mine.key, targetLabel: mine.label,
        message: '我們是什麼關係？', mine: '搭檔，叫「文姐」', tie: '' }
      const r = await review(own)
      assert.equal(r.mine, '搭檔')
      assert.equal(r.nickname, '文姐')
      assert.equal(r.focus, 'bond')
      assert.doesNotMatch(JSON.stringify(r), /阿文|新同學|夏社長/)
      await assert.rejects(ask(r, { ...own, mine: '同事' }), /approval_ended/)
      assert.equal(requests.length, 0)
      await saved()
    }
    if (trialMode === 'api' || trialMode === 'first') {
      const preview = await review(draft)
      assert.equal(preview.target, other.label)
      assert.equal(preview.nickname, '阿文')
      assert.equal(preview.focus, 'name')
      assert.equal(preview.mine, '')
      assert.equal(preview.mode, 'official')
      assert.equal(preview.book, '')
      assert.doesNotMatch(JSON.stringify(preview), /PRIVATE/)
      assert.equal(requests.length, 0)
      await assert.rejects(ask(preview, { ...draft, message: '變更了' }), /approval_ended/)
      const x = await review(draft)
      const reply = await ask(x, draft)
      assert.match(reply.line, /阿文/)
      await verify(0, '阿文')
      assert.ok(lab.answers[0].includes(reply.line.replace(/[。！？]$/, '')))
      console.log('✓ group peer', reply.line, reply.modelMs, 'ms')
      await assert.rejects(ask(x, draft), /approval_ended/)
      const d = { ...draft, includeBook: true, targetKey: mine.key, targetLabel: mine.label, tie: '' }
      const mineView = await review(d)
      assert.equal(mineView.book, world)
      const ownLine = await ask(mineView, d)
      await verify(1, '文姐', true)
      assert.match(ownLine.line, /文姐/)
      assert.ok(!JSON.stringify(lab.requests[1]).includes(labels[2]))
      console.log('✓ inviter', ownLine.line, ownLine.modelMs, 'ms')
      const canceled = await review(draft)
      await host.rpc('ai', { ...args, p_consent: false, p_expected: epoch })
      await assert.rejects(ask(canceled, draft), /(consent|role|profile)_changed/)
      await verifyMeter(owner, 2)
    } else {
      assert(['versionKeep','versionKeepLive','versionLive','version','versionEdit','versionRevoke','versionChange','versionLeave','ui', 'lite', 'interrupt', 'character', 'reverse', 'own', 'member', 'relation', 'relationLive', 'brief', 'compareOwner', 'compareMember', 'compareRevoke', 'compareEdit', 'names', 'namesAbort', 'namesConsent'].includes(trialMode))
      const frame = p.frameLocator('iframe[src*="Link.html"]').last()
      const q = (s) => frame.locator(s),
        panel = q('#lksheet.on .lk-practice')
      const stage = async (name) => {
        try {
          await q('#lksheet.on .lk-practice[data-step="' + name + '"]').waitFor({
            timeout: name === 'result' ? 96500 : 13000,
          })
        } catch (e) {
          console.log(
            'expected',
            name,
            'saw',
            await panel
              .first()
              .getAttribute('data-step', { timeout: 700 })
              .catch(() => null),
          )
          for (const selector of ['.lk-problem', '#lktoast', '#lksh-t'])
            console.log(
              selector,
              (
                await q(selector)
                  .first()
                  .textContent({ timeout: 650 })
                  .catch(() => '')
              )?.slice(0, 92),
            )
          throw e
        }
      }
      const click = (key) => panel.locator('[data-trial="' + key + '"]').tap()
      const line = panel.locator('textarea'),
        target = panel.locator('select'),
        box = panel.locator('input[type=checkbox]')
      const shot = async (label, node = panel) => {
        if (['example', 'peer', 'inviter', 'result','first','both','secondcheck','keep'].includes(label))
          await p.locator('.ywc.on').waitFor({ state: 'hidden', timeout: 5000 })
        await node.evaluate(async (el) => {
          await document.fonts.ready
          const finite = el.ownerDocument.getAnimations().filter((a) => {
            const end = a.effect?.getComputedTiming()?.endTime
            return a.playState === 'running' && Number.isFinite(end) && end <= 1300
          })
          await Promise.allSettled(finite.map((a) => a.finished))
        })
        const pos = await node.boundingBox()
        assert.ok(
          pos && pos.x >= -1 && pos.y >= -1 && pos.x + pos.width <= width + 1 && pos.y + pos.height <= 845,
          label + ' ' + JSON.stringify(pos),
        )
        const overflow = await node.evaluate((el) =>
          [el, ...el.querySelectorAll('button,.lk-sample,p')]
            .filter((c) => c.scrollWidth > c.clientWidth + 1)
            .map((c) => [c.className || c.id || c.tagName, c.scrollWidth, c.clientWidth]),
        )
        assert.deepEqual(overflow, [], label + ' ' + JSON.stringify(overflow))
        const dir = process.env.PRACTICE_SHOTS
        if (!dir) return
        await mkdir(dir, { recursive: true })
        await p.screenshot({
          path: join(
            dir,
            'practice-' +
              (process.env.TABLE_WEBKIT === '1' ? 'w' : 'c') +
              width +
              '-' +
              trialMode +
              '-' +
              label +
              '.png',
          ),
          animations: 'disabled',
          scale: 'css',
        })
      }
      await p.evaluate(() => WarmthOS.nav('Link.html', {}))
      await q('#lk-home .lk-row.room[data-id="' + room + '"]').tap()
      await q('button[data-a=scope]').filter({ hasText: 'AI 已授權' }).waitFor()
      await shot('room', q('#lkroot'))
      const card = async () => {
        await q('.lk-guest[data-owner="' + owner.me.id + '"]').tap()
        await q('#lksheet.on [data-f=profile]').tap()
      }
      await card()
      const trigger = q('#lksheet.on [data-f=practice]')
      const voice = q('#lksheet.on textarea[aria-label="群內說話習慣"]')
      if (trialMode === 'brief') {
        const sheet = q('#lksheet.on')
        const edit = sheet.locator('[data-role-brief]')
        const counter = sheet.locator('[data-brief-count]')
        const reset = sheet.locator('[data-brief-reset]')
        const save = sheet.locator('[data-f=saveRole]')
        const close = () => sheet.locator('header [data-a=sheet-close]').tap()
        const invite = () => q('.lk-guest[data-owner="' + owner.me.id + '"]').tap()
        const done = () => sheet.waitFor({ state: 'hidden', timeout: 10000 })
        const bio = '阿澄是手作社美術組員，最喜歡摺紙船。話少，常用紙張來打比方。'
        const info = () => p.evaluate(([r, c, e]) => WarmthGuests.roomContext(r, c, e, []), [room, cfg.charId, epoch])
        const later = () => owner.rpc('guest_review', { ...args, p_key: key, p_owner: owner.me.id, p_op: 'read' })
        const prior = await later()
        const writes = []
        p.on('request', (r) => {
          if (r.method() !== 'POST' || !r.url().includes('/rpc/')) return
          const data = r.postDataJSON()
          if (data?.p_persona || JSON.stringify(data).includes(bio)) writes.push(data)
        })
        assert.equal(prior.away, false)
        assert.equal(await edit.inputValue(), '')
        assert.equal(await edit.getAttribute('maxlength'), '240')
        assert(await reset.isHidden())
        await edit.fill(bio)
        await edit.blur()
        assert.equal(await counter.textContent(), bio.length + ' / 240')
        await shot('brief', sheet.locator('.lk-sh-b'))
        await trigger.scrollIntoViewIfNeeded()
        await shot('try', sheet.locator('.lk-sh-b'))
        await trigger.tap()
        await stage('draft')
        await line.fill('你最喜歡摺什麼？')
        await line.blur()
        await click('review')
        await stage('review')
        const shown = await panel.innerText()
        for (const expected of [bio, style, '文姐']) assert.ok(shown.includes(expected), expected)
        assert.doesNotMatch(shown, /討厭弄濕|PRIVATE_|新同學|夏社長/)
        assert.equal(requests.length, 0)
        await shot('check')
        await click('edit')
        await stage('draft')
        await click('back')
        assert.equal(await edit.inputValue(), bio)
        await close()
        await done()
        await saved()
        assert.equal((await info()).brief, undefined)
        await card()
        assert.equal(await edit.inputValue(), '')
        await edit.fill(bio)
        await edit.blur()
        await save.tap()
        await done()
        assert.deepEqual(JSON.parse(await snapshot()).profile, { ...JSON.parse(state).profile, brief: bio })
        assert.equal((await info()).brief, bio)
        assert.deepEqual(await later(), prior)
        assert.deepEqual(writes, [])
        await invite()
        const toggle = async () => {
          await sheet.locator('[data-card-state]').filter({ hasText: '伺服器已確認關閉代答' }).waitFor()
          await sheet.locator('[data-f=away]').tap()
          const card = sheet.locator('[data-card-preview]')
          await card.waitFor()
          assert.equal(await card.textContent(), bio)
          assert.equal(await sheet.locator('[data-brief-source]').textContent(), '本群短人設')
          assert.doesNotMatch(await sheet.innerText(), /討厭弄濕|PRIVATE_/)
        }
        await toggle()
        await q('#lktoast.on').waitFor({ state:'hidden', timeout:7000 })
        await shot('away', sheet.locator('.lk-sh-b'))
        const confirm = sheet.locator('[data-f=cardAccept]')
        const change = (brief) => p.evaluate(({ member, room, cfg, brief }) => {
          const g = WarmthGuests
          const before = g.localProfile(member, room, cfg)
          return g.localProfile(member, room, cfg, { ...before, brief })
        }, { member:owner.me.id, room, cfg, brief })
        assert(await change('其他分頁已改稿'))
        await confirm.tap()
        await sheet.getByText('人設或接話方式剛剛變更。', { exact: false }).waitFor()
        await shot('stale', sheet.locator('.lk-sh-b'))
        assert(await confirm.isDisabled())
        assert.deepEqual(writes, [])
        assert.deepEqual(await later(), prior)
        await close()
        await done()
        assert(await change(bio))
        await invite()
        await toggle()
        assert.deepEqual(writes, [])
        await confirm.tap()
        await done()
        const chosen = await later()
        assert(chosen.away && chosen.managed && !JSON.stringify(chosen).includes(bio))
        assert.equal(writes.length, 1)
        assert.equal(writes[0].p_persona, bio)
        assert.equal(writes[0].p_op, 'share')
        await card()
        assert.equal(await edit.inputValue(), bio)
        await edit.fill('')
        await edit.blur()
        await reset.waitFor()
        assert.equal(await reset.isChecked(), false)
        await save.tap()
        assert(await edit.isVisible())
        assert.equal((await info()).brief, bio)
        await reset.check()
        await edit.fill('其他草稿')
        assert(await reset.isHidden())
        await edit.fill('  ')
        assert.equal(await reset.isChecked(), false)
        await edit.blur()
        await edit.fill('')
        await edit.blur()
        await reset.scrollIntoViewIfNeeded()
        await q('#lktoast.on').waitFor({ state:'hidden', timeout:7000 })
        await shot('reset', sheet.locator('.lk-sh-b'))
        await reset.check()
        await save.tap()
        await done()
        assert.deepEqual(JSON.parse(await snapshot()), JSON.parse(state))
        assert.equal((await info()).brief, undefined)
        assert.deepEqual(await later(), chosen)
        await invite()
        await sheet.locator('[data-card-state]').filter({ hasText: '伺服器已啟用代答' }).waitFor()
        await sheet.locator('[data-f=cardUpdate]').tap()
        const cardPreview = sheet.locator('[data-card-preview]')
        await cardPreview.waitFor()
        assert.equal(await cardPreview.textContent(), persona)
        assert.equal(await sheet.locator('[data-brief-source]').count(), 0)
        await close()
        await done()
        assert.deepEqual(await later(), chosen)
        await invite()
        await sheet.locator('[data-card-state]').filter({ hasText: '伺服器已啟用代答' }).waitFor()
        await sheet.locator('[data-f=away]').tap()
        await sheet.locator('[data-card-state]').filter({ hasText:'伺服器已確認關閉代答' }).waitFor()
        assert.equal((await later()).away, false)
        assert.equal(writes.length, 1)
        assert.equal(requests.length, 0)
        assert.equal(await count(), 0)
        assert.equal(owner.errors, 0)
        await verifyMeter(owner, 0)
        console.log('✓ Cancel, local save, stale review, one approved short bio, explicit local reset and remote withdrawal')
        return
      }
      const versions=trialMode.startsWith('version')
      const longBio='手作社的阿澄，說話乾脆，最喜歡用藍紙摺紙船，還會在船帆上畫一顆星。住在一條種滿榕樹的小巷，每天去社團前都會繞過紅色郵筒。美術教室最靠窗的櫃子裡有一只裝滿回收紙的盒子，封面上畫著海鷗。有空會幫忙收拾教室，把剪刀放回固定的位置。'
      const keeper=trialMode.startsWith('versionKeep')
      const compact='手作社的阿澄，話少，最愛摺藍色紙船，在船帆畫星星。'
      const shortBio=keeper?'手作社的阿澄，話少，最愛摺藍色紙船，在船帆上畫一顆星。':compact
      const editBio=q('#lksheet.on [data-role-brief]')
      if(versions){
        await editBio.fill(longBio)
        await editBio.blur()
        if(!lab)await p.evaluate(()=>{
          // Count calls and inspect inputs deterministically when testing
          // withdrawal, cancellation or an interrupted edit, never for the guide.
          const service=YWVecMemApp.llm
          const provider=service.forRoom.bind(service)
          window.versions=[]
          service.forRoom=(...args)=>{
            const original=provider(...args)
            const client=Object.create(original)
            client.stream=async request=>{
              versions.push([request.system,...request.messages.map(x=>x.content)].join('\n'))
              await new Promise(done=>setTimeout(done,80))
              return versions.length===1?'我在摺一艘藍紙船。':'我喜歡星星紙船。'
            }
            return client
          }
        })
      }
      const unsaved = style + '多用短句。'
      await voice.fill(unsaved)
      await voice.blur()
      await q('#lksheet.on [aria-label="選擇群內對象"]').selectOption({ label: other.label + ' · 成員' })
      assert.equal(await q('#lksheet.on [aria-label="與對方的關係和稱呼"]').inputValue(), labels[2])
      if (trialMode.startsWith('names')) {
        const sheet = q('#lksheet.on')
        const check = sheet.locator('[data-f=names]')
        const own = sheet.locator('[aria-label="與我的關係和稱呼"]')
        const pick = sheet.locator('[aria-label="選擇群內對象"]')
        const field = sheet.locator('[aria-label="與對方的關係和稱呼"]')
        const by = panel.locator('[data-name-row]')
        const who = by.filter({hasText:' · 成員'})
        const clean = async () => {
          assert.equal(requests.length,0)
          assert.equal(await count(),0)
          assert.equal(owner.errors,0)
          assert.deepEqual(rpc.filter(n => n !== 'guest_review:read' && /send|claim|begin_turn|guest_card|guest_profile|guest_review|direct_guest/.test(n)), [])
          await verifyMeter(owner,0)
        }
        const checkText = '手作社搭檔，叫「阿文仔」'
        const changeText = '新同學，叫「小禾」'
        const outgoing = []
        p.on('request', r => {
          if (r.method()==='POST' && /\/rpc\/warmth_link_(?:room|ai)$/.test(r.url()))
            outgoing.push(r.postDataJSON())
        })
        await own.fill(checkText)
        await own.blur()
        await check.scrollIntoViewIfNeeded()
        await shot('entry',sheet.locator('.lk-sh-b'))
        if(trialMode==='namesAbort'){
          await check.evaluate(()=>{
            const call=WOS.api
            let attempt=0
            WOS.api=async(path,opts)=>{
              const data=await call(path,opts)
              if(path==='/api/link/practice' && opts?.body?.op==='names'){
                if(++attempt===1){
                  await new Promise(ok=>{window.lateName=ok})
                }else if(attempt===2)throw Error('lost connection')
              }
              return data
            }
          })
          await check.tap()
          await stage('namesLoading')
          await until(()=>check.evaluate(()=>!!window.lateName))
          await shot('loading')
          await click('stopNames')
          await panel.waitFor({state:'detached'})
          await check.evaluate(()=>window.lateName())
          await check.tap()
          await stage('namesError')
          assert.equal(await by.count(),0)
          await shot('retry')
          await click('retryNames')
          await stage('names')
          assert.equal(await by.count(),3)
          await p.evaluate(()=>WarmthOS.home())
          await until(()=>p.evaluate(()=>![...document.querySelectorAll('iframe[src*="Link.html"]')].some(f=>f.contentDocument?.querySelector('[data-name-row]'))))
          await saved()
          await clean()
          console.log('✓ Closed late review, lost a reply, retried with real data and removed labels after covering Link')
          return
        }
        await check.tap()
        await stage('names')
        assert.equal(await by.count(),3)
        assert.equal(await who.count(),1)
        assert.equal(await panel.getByText(/一個稱呼包含另一個/).count(),2)
        assert.equal(await panel.getByText(/提醒 2 位/).count(),1)
        assert.ok(outgoing.length>=2)
        assert.ok(outgoing.every(v=>Object.keys(v).length===1 && v.p_room===room))
        assert.doesNotMatch(await panel.innerText(),/PRIVATE|社團社長|新同學|搭檔|member:|guest:|gtest23/)
        await shot('names')
        await click('filterNames')
        assert.equal(await by.count(),2)
        assert.equal(await panel.getByText('夏社長',{exact:false}).count(),0)
        await shot('pair')
        await saved()
        if(trialMode==='namesConsent'){
          await host.rpc('ai',{...args,p_consent:false,p_expected:epoch})
          await until(()=>panel.count().then(n=>n===0),20000)
          await saved()
          await clean()
          console.log('✓ Consent revoked, no stale labels or model access')
          return
        }
        await who.locator('[data-trial=editName]').tap()
        await panel.waitFor({state:'detached'})
        assert.equal(await pick.locator('option:checked').innerText(),other.label+' · 成員')
        assert.equal(await field.inputValue(),labels[2])
        assert.equal(await own.inputValue(),checkText)
        assert.equal(await voice.inputValue(),unsaved)
        await field.fill('新同學，叫「阿文仔」')
        await field.blur()
        await check.tap()
        await stage('names')
        assert.equal(await panel.getByText(/稱呼相同/).count(),2)
        await shot('same')
        await who.locator('[data-trial=editName]').tap()
        await field.fill('一起參加手作社')
        await field.blur()
        await check.tap()
        await stage('names')
        assert.equal(await who.locator('[data-trial=askName]').count(),0)
        assert.match(await who.innerText(),/沒有辨認出單一稱呼/)
        await click('filterNames')
        await shot('unclear')
        await who.locator('[data-trial=editName]').tap()
        await field.fill(changeText)
        await field.blur()
        await field.scrollIntoViewIfNeeded()
        await shot('edit',sheet.locator('.lk-sh-b'))
        await check.tap()
        await stage('names')
        assert.equal(await panel.getByText(/提醒 0 位/).count(),1)
        assert.match(await who.innerText(),/小禾/)
        await shot('clean')
        await who.locator('[data-trial=askName]').tap()
        await stage('draft')
        assert.equal(await target.locator('option:checked').innerText(),other.label+' · 成員')
        assert.equal(await line.inputValue(),'你平常怎麼叫我？')
        assert.equal(await box.isChecked(),false)
        await shot('draft')
        await click('review')
        await stage('review')
        assert.match(await panel.innerText(),/小禾/)
        assert.doesNotMatch(await panel.innerText(),/阿文仔|夏社長|PRIVATE/)
        await shot('review')
        await click('edit')
        await stage('draft')
        await click('back')
        await panel.waitFor({state:'detached'})
        await saved()
        const save=sheet.locator('[data-f=saveRole]')
        await save.scrollIntoViewIfNeeded()
        await shot('save',sheet.locator('.lk-sh-b'))
        await save.tap()
        await sheet.waitFor({state:'hidden'})
        const data=JSON.parse(await snapshot()).profile
        assert.equal(data.style,unsaved)
        assert.equal(data.ties[mine.key],checkText)
        assert.equal(data.ties[other.key],changeText)
        assert.equal(data.ties[roster.find(m=>m.host).key],labels[1])
        await card()
        await check.tap()
        await stage('names')
        assert.equal(await panel.getByText(/提醒 0 位/).count(),1)
        assert.match(await who.innerText(),/小禾/)
        await shot('persist')
        await clean()
        console.log('✓ Local name check',width,'similar, same, uncertain, edit, targeted preview, draft protected and explicit profile save')
        return
      }
      await trigger.scrollIntoViewIfNeeded()
      await shot('open', q('#lksheet.on .lk-sh-b'))
      await trigger.tap()
      await stage('draft')
      assert.equal(await target.inputValue(), '0')
      assert.equal(await panel.locator('[data-trial=review]').isDisabled(), true)
      assert.equal(await box.isChecked(), false)
      const selectOther = async () => {
        const id = await target.evaluate(
          (el, value) => [...el.options].find((o) => o.textContent === value + ' · 成員')?.value,
          other.label,
        )
        assert.ok(id)
        await target.selectOption(id)
      }
      await selectOther()
      if(versions){
        const question='阿澄，你最喜歡摺什麼？'
        const currentCalls=async()=>lab?lab.requests.map(req=>JSON.stringify(req.messages)):p.evaluate(()=>versions)
        const checkModel=async n=>{
          const all=await currentCalls()
          assert.equal(all.length,n)
          assert.equal(requests.length,lab?n:0)
          for(const [i,text] of all.entries()){
            assert(text.includes(i===0?longBio:shortBio))
            assert(text.includes(question))
            assert(!text.includes(i===0?shortBio:longBio))
            assert(!text.includes(persona))
            assert(!text.includes(key)&&!text.includes(epoch)&&!text.includes(room))
            assert.match(text,/帶你入社的搭檔，叫「文姐」/)
            assert.match(text,/新同學，叫「阿文」/)
            assert.doesNotMatch(text,/PRIVATE|夏社長|同一句換人問|第一版|第二版|比較倒數|WPM|試句結果|已保留|要保留的原文|核對原文|未逐字提到/)
            if(keeper)assert.equal(text.split('一顆星').length,2)
          }
          await verifyMeter(owner,lab?n:0)
          await saved()
          assert.equal(await count(),0)
          assert.deepEqual(rpc.filter(k=>/send|claim|begin_turn|share|guest_card|guest_profile/.test(k)),[])
        }
        const generate=async step=>{
          await click('ask')
          await panel.locator('[role=alert],.spoken').first().waitFor({timeout:98000})
          if(await panel.locator('[role=alert]').count())throw Error((await panel.innerText()).slice(0,105))
          await stage(step)
        }
        await line.fill(question)
        await line.blur()
        await shot('question')
        await click('review')
        await stage('review')
        const firstReview=await panel.innerText()
        assert(firstReview.includes(longBio))
        for(const detail of ['帶你入社的搭檔，叫「文姐」','新同學，叫「阿文」']) assert(firstReview.includes(detail))
        await shot('firstcheck')
        await checkModel(0)
        await generate('result')
        const first=await panel.locator('.spoken p').first().innerText()
        assert(first.trim().length>0)
        await checkModel(1)
        await panel.locator('[data-trial=version]').scrollIntoViewIfNeeded()
        await shot('first')
        await click('version')
        await stage('version')
        const bio=panel.locator('[aria-label="第二版短人設"]')
        const next=panel.locator('[data-trial=versionReview]')
        assert.equal(await bio.inputValue(),longBio)
        assert(await next.isDisabled())
        for(const wrong of [' ',' '+longBio+' ','\u202e']){
          await bio.fill(wrong)
          assert(await next.isDisabled())
        }
        const keep=panel.locator('[aria-label="要保留的原文"]')
        if(keeper){
          await bio.fill(compact)
          const button=panel.locator('details summary')
          await button.tap()
          await keep.fill('三顆星')
          assert(await next.isDisabled())
          assert.match(await panel.innerText(),/請逐字填入/)
          await keep.fill('一顆星')
          assert(await next.isDisabled())
          await keep.blur()
          await next.scrollIntoViewIfNeeded()
          assert.match(await panel.innerText(),/還缺少「一顆星」/)
          await shot('missing')
          await button.tap()
          assert(await next.isDisabled())
          await button.tap()
          await checkModel(1)
        }
        await bio.fill(shortBio)
        await bio.blur()
        assert(await next.isEnabled())
        if(keeper){
          assert.match(await panel.innerText(),/已保留 1 段原文/)
          await next.scrollIntoViewIfNeeded()
        }
        await shot('draft2')
        await next.tap()
        await stage('review')
        assert.match(await q('#lksh-t').innerText(),/第二版/)
        const secondReview=await panel.innerText()
        assert(!secondReview.includes(longBio)&&!secondReview.includes(first))
        assert(secondReview.includes(shortBio)&&secondReview.includes(question))
        for(const detail of ['帶你入社的搭檔，叫「文姐」','新同學，叫「阿文」']) assert(secondReview.includes(detail))
        await shot('secondcheck')
        await checkModel(1)
        await click('edit')
        await stage('version')
        assert.equal(await bio.inputValue(),shortBio)
        if(keeper)assert.equal(await keep.inputValue(),'一顆星')
        if(trialMode==='versionLeave'){
          await click('back')
          await trigger.waitFor()
          assert.equal(await editBio.inputValue(),longBio)
          await checkModel(1)
        }else{
          await next.tap()
          await stage('review')
          if(trialMode==='versionRevoke'){
            await host.rpc('ai',{...args,p_consent:false,p_expected:epoch})
            if(await panel.locator('[data-trial=ask]').isVisible())
              await panel.locator('[data-trial=ask]').tap({timeout:1200}).catch(()=>{})
            await panel.waitFor({state:'detached'})
            await checkModel(1)
          }else{
            await generate('versions')
            await checkModel(2)
            const calls=await currentCalls()
            assert(!calls[1].includes(first))
            // Only the reviewed character description may change.
            assert.equal(calls[0].replace(longBio, '<bio>'), calls[1].replace(shortBio, '<bio>'))
            const cards=panel.locator('.spoken')
            assert.equal(await cards.count(),2)
            assert.equal(await cards.first().locator('p').first().innerText(),first)
            const second=await cards.last().locator('p').first().innerText()
            for(const row of await cards.allInnerTexts())assert.match(row,/模型用時 .* · [0-9.]+ WPM/)
            if(keeper)for(const [i,line] of [first,second].entries())
              assert((await cards.nth(i).innerText()).includes((line.includes('一顆星')?'有提到':'未逐字提到')+'「一顆星」'))
            assert.doesNotMatch(await panel.innerText(),/PRIVATE|夏社長|proof|ticket/)
            assert.equal(await panel.locator('[data-trial=compare]').count(),0)
            await shot('both')
            await panel.locator('[data-trial=adoptVersion]').scrollIntoViewIfNeeded()
            await shot('keep')
            console.log('✓ Two private replies',JSON.stringify([first,second]),JSON.stringify(await cards.locator('.lk-fine').allInnerTexts()))
            if(trialMode==='versionChange')await editBio.evaluate(el=>el.value='另一份未存的草稿')
            await click(trialMode==='versionEdit'?'back':'adoptVersion')
            if(trialMode==='versionChange'){
              await stage('draft')
              assert.match(await panel.innerText(),/草稿已經變更/)
              await click('back')
            }
            await trigger.waitFor()
            assert.equal(await editBio.inputValue(),trialMode==='versionEdit'?longBio:trialMode==='versionChange'?'另一份未存的草稿':shortBio)
            assert.equal(await voice.inputValue(),unsaved)
            await saved()
            await shot('return',q('#lksheet.on .lk-sh-b'))
            if(keeper||trialMode==='version'||trialMode==='versionLive'){
              await q('#lksheet.on [data-f=saveRole]').tap()
              await q('#lksheet.on').waitFor({state:'hidden'})
              const profile=JSON.parse(await snapshot()).profile
              assert.equal(profile.brief,shortBio)
              assert.equal(Object.keys(profile).filter(x=>/keep|guard|kept|parts/i.test(x)).length,0)
              await card()
              assert.equal(await editBio.inputValue(),shortBio)
            }
          }
        }
        assert.equal(owner.errors,0)
        assert.equal(await count(),0)
        console.log('✓',trialMode,'Two draft versions do not share input, approvals or chat posts')
        return
      }
      if (trialMode.startsWith('compare')) {
        const meFirst = trialMode !== 'compareMember'
        if (meFirst) await target.selectOption('0')
        await line.fill(message)
        await line.blur()
        await shot('draft')
        await click('review')
        await stage('review')
        assert.equal(requests.length, 0)
        await shot('review')
        const spoke = (mine) => mine ? '文姐' : '阿文'
        const generate = async (step, whom, i) => {
          await click('ask')
          await panel.locator('[role=alert],.spoken').first().waitFor({ timeout: 97000 })
          if (await panel.locator('[role=alert]').count())
            throw Error('No private result ' + (await panel.innerText()).slice(0, 110))
          await stage(step)
          await verify(i, spoke(whom))
          const body = JSON.stringify(lab.requests[i].messages)
          assert.ok(!body.includes(spoke(!whom)))
          assert.ok(body.includes(message) || body.includes('你平常怎麼叫我'))
          assert.doesNotMatch(body, /同一句換人問|比較倒數|WPM|試句結果/)
          console.log('Approved rehearsal', i + 1, lab.answers[i])
        }
        await generate('result', meFirst, 0)
        const first = await panel.locator('.spoken p').textContent()
        assert.ok(first.includes(spoke(meFirst)))
        await verifyMeter(owner, 1)
        assert.match(await panel.innerText(), /WPM/)
        await shot('first')
        const choices = panel.locator('[aria-label="換誰說同一句話"]')
        if (meFirst) {
          const options = await choices.locator('option').allTextContents()
          assert.equal(options.length, 2)
          assert.ok(!options.some((v) => v.includes('邀請人')))
          const item = options.find((s) => s === other.label + ' · 成員')
          assert(item)
          await choices.selectOption({ label: item })
        } else assert.equal(await choices.count(), 0)
        await panel.locator('[data-trial=compare]').scrollIntoViewIfNeeded()
        await shot('choose')
        await click('compare')
        await stage('review')
        assert.equal(await q('#lksh-t').textContent(), '核對第二次試句')
        assert.equal(requests.length, 1)
        assert.equal(lab.requests.length, 1)
        const secondReview = await panel.innerText()
        assert.ok(secondReview.includes(spoke(!meFirst)) && !secondReview.includes(spoke(meFirst)))
        assert.ok(secondReview.includes(message))
        await shot('second')
        await panel.evaluate((el) => el.scrollTop = el.scrollHeight)
        await shot('confirm')
        if (trialMode === 'compareRevoke') {
          await host.rpc('ai', { ...args, p_consent: false, p_expected: epoch })
          if (await panel.isVisible()) await click('ask').catch(() => {})
          await panel.waitFor({ state:'detached', timeout:16000 })
          assert.equal(lab.requests.length, 1)
          assert.equal(requests.length, 1)
          await verifyMeter(owner, 1)
        } else if (trialMode === 'compareEdit') {
          await click('edit')
          await stage('draft')
          assert.equal(await line.inputValue(), message)
          assert.equal(await panel.locator('.spoken').count(), 0)
          await click('review')
          await stage('review')
          assert.equal(await q('#lksh-t').textContent(), '核對試句')
          await click('edit')
          await stage('draft')
          await click('back')
          await trigger.waitFor()
          await verifyMeter(owner, 1)
          assert.equal(lab.requests.length, 1)
        } else {
          await generate('compared', !meFirst, 1)
          await verifyMeter(owner, 2)
          const rows = panel.locator('.spoken')
          assert.equal(await rows.count(), 2)
          assert.equal(await rows.nth(0).locator('p').first().textContent(), first)
          const texts = []
          for (let i = 0; i < 2; i++) {
            const who = i ? !meFirst : meFirst
            const row = rows.nth(i)
            const header = await row.locator('b').textContent()
            assert(header.includes(who ? mine.label : other.label))
            assert.equal(header.includes('邀請人'), who)
            const text = await row.locator('p').first().textContent()
            assert(text.includes(spoke(who)) && !text.includes(spoke(!who)))
            texts.push(text)
            assert.match(await row.locator('.lk-fine').textContent(), /模型用時 .* · [0-9.]+ WPM/)
          }
          assert.notEqual(texts[0], texts[1])
          assert.doesNotMatch(await panel.innerText(), /PRIVATE|夏社長|proof|ticket/)
          assert.equal(await panel.locator('[data-trial=compare]').count(), 0)
          await shot('compared')
          await click('another')
          await stage('draft')
          assert.equal(await panel.locator('.spoken').count(), 0)
          assert.equal(await line.inputValue(), message)
          await click('back')
          await trigger.waitFor()
          assert.equal(await voice.inputValue(), unsaved)
        }
        assert.equal(await count(), 0)
        await saved()
        assert.equal(owner.errors, 0)
        assert.deepEqual(rpc.filter((n) => /send|claim|begin_turn|share|guest_card/.test(n)), [])
        console.log('✓ Same question with two namesakes, independent consent and no room posts', trialMode)
        return
      }
      if (trialMode === 'relation' || trialMode === 'relationLive') {
        await shot('choices')
        await click('relation')
        assert.equal(await line.inputValue(), '我們是什麼關係？')
        assert(await panel.locator('[data-trial=nickname]').isHidden())
        await line.blur()
        await shot('question')
        await click('review')
        await stage('review')
        const body = await panel.innerText()
        assert.match(body, /你們是新同學/)
        assert.match(body, /阿文/)
        assert.doesNotMatch(body, /文姐|帶你入社|夏社長|PRIVATE/)
        assert.equal(requests.length, 0)
        await shot('relation')
        await click('edit')
        await stage('draft')
        assert.equal(await line.inputValue(), '我們是什麼關係？')
        await line.fill('')
        await click('nickname')
        assert.equal(await line.inputValue(), '你平常怎麼叫我？')
      }
      await line.fill(message)
      await line.blur()
      await shot('draft')
      await click('review')
      await stage('review')
      const shown = await panel.innerText()
      for (const disclosed of [
        other.label,
        mine.label,
        persona,
        unsaved,
        '這句不帶入邀請人另填的關係和稱呼',
        labels[2],
        '阿文',
        message,
        '模型',
      ])
        assert.ok(shown.includes(disclosed), disclosed)
      assert.ok(!shown.includes(world))
      assert.ok(!shown.includes(labels[1]))
      assert.ok(!shown.includes(labels[0]))
      assert.doesNotMatch(shown, /PRIVATE/)
      assert.equal(requests.length, 0)
      await shot('review')
      await click('edit')
      await stage('draft')
      assert.equal(await line.inputValue(), message)
      await click('back')
      await trigger.waitFor()
      assert.equal(await voice.inputValue(), unsaved)
      await saved()
      await trigger.tap()
      await stage('draft')
      assert.equal(await line.inputValue(), '')
      await selectOther()
      if (trialMode === 'relationLive') await click('relation')
      else await line.fill(message)
      await click('review')
      await stage('review')
      await panel.evaluate((el) => (el.scrollTop = el.scrollHeight))
      await shot('consent')
      assert.equal(requests.length, 0)
      if (trialMode === 'relationLive') {
        await click('ask')
        await panel.locator('[role=alert],.spoken').first().waitFor({ timeout: 97000 })
        if (await panel.locator('[role=alert]').count())
          throw Error((await panel.innerText()).slice(0, 96) + ' local trial ' + JSON.stringify(lab.answers[0]).slice(0,120))
        await stage('result')
        assert.equal(lab.requests.length, 1)
        const input = JSON.stringify(lab.requests[0].messages)
        assert.match(input, /新同學/)
        assert.match(input, /親口說你們的關係/)
        assert.match(input, /阿文/)
        assert.doesNotMatch(input, /文姐|帶你入社|夏社長|PRIVATE/)
        const response = await panel.locator('.spoken p').textContent()
        assert.match(response, /新同[學学]/)
        assert.doesNotMatch(response, /文姐|夏社長|主人|叫|稱呼/)
        assert.equal(requests.length, 1)
        await verifyMeter(owner, 1)
        await shot('result')
        console.log('✓ One approved private rehearsal', response)
      } else if (trialMode === 'ui') {
        await click('ask')
        await stage('asking')
        await shot('sending')
        await stage('result')
        await verify(0, '阿文')
        const reply = await panel.locator('.spoken p').textContent()
        assert.match(reply, /阿文/)
        assert.ok(JSON.stringify(lab.requests[0].messages).includes(unsaved))
        assert.ok(lab.answers[0].includes(reply.replace(/[。！？]$/, '')))
        await shot('peer')
        await click('another')
        await stage('draft')
        assert.equal(await line.inputValue(), message)
        assert.equal(await box.isChecked(), false)
        await target.selectOption('0')
        await box.check()
        await click('review')
        await stage('review')
        assert.ok((await panel.innerText()).includes(world))
        assert.ok(!(await panel.innerText()).includes(labels[2]))
        await click('ask')
        await stage('result')
        await verify(1, '文姐', true)
        assert.match(await panel.locator('.spoken p').textContent(), /文姐/)
        await shot('inviter')
        await click('back')
        assert.equal(await voice.inputValue(), unsaved)
        await verifyMeter(owner, 2)
        console.log(
          '✓ Unsaved edits on both private replies, group book opt-in, measured time, correct labels, no posting',
        )
      } else if (trialMode === 'interrupt') {
        let release, reached
        const wait = new Promise((resolve) => {
          release = resolve
        })
        const ready = new Promise((resolve) => {
          reached = resolve
        })
        lab.hold(() => {
          reached()
          return wait
        })
        try {
          await click('ask')
          await stage('asking')
          await until(() => lab.answers.length === 1, 90000)
          await ready
          await click('stop')
          await stage('draft')
          assert.match(await panel.innerText(), /不會自動重試/)
          assert.equal(await line.inputValue(), message)
          await click('back')
          await trigger.waitFor()
          assert.equal(await voice.inputValue(), unsaved)
        } finally {
          release()
        }
        await trigger.tap()
        await stage('draft')
        await line.fill('這句只在核對時出現')
        await click('review')
        await stage('review')
        assert.equal(await panel.locator('.spoken p').innerText(), '這句只在核對時出現')
        await p.evaluate(() => WarmthOS.home())
        await until(() =>
          p.evaluate(
            () =>
              ![...document.querySelectorAll('iframe[src*="Link.html"]')].some((f) =>
                f.contentDocument?.querySelector('.lk-practice'),
              ),
          ),
        )
        assert.equal(requests.length, 1)
        assert.equal(lab.requests.length, 1)
        console.log(
          '✓ Stopped the pending delivery. No late result or automatic retry. Covering Link discarded the next approval.',
        )
      } else if (personaTrial) {
        await click('edit')
        await stage('draft')
        await line.fill('手作課上最愛做什麼？如果碰上下雨天呢？')
        await panel.evaluate(() => {
          const call = WOS.api
          WOS.api = async (path, params) => {
            const result = await call(path, params)
            if (path === '/api/link/practice' && params?.body?.op === 'ask') window.received = result.line
            return result
          }
        })
        await click('review')
        await stage('review')
        await click('ask')
        await stage('result')
        const reply = await panel.locator('.spoken p').textContent()
        await verify(0, '阿文')
        assert.ok(JSON.stringify(lab.requests[0].messages).includes(unsaved))
        assert.match(reply, /紙|船|摺/)
        assert.doesNotMatch(reply, /文姐|夏社長|PRIVATE|主人/)
        const received = await panel.evaluate(() => window.received)
        // The normal room filter trims line ends, including Markdown hard breaks.
        // The UI itself must preserve every character returned by Core.
        assert.equal(reply, received)
        assert.equal(received, lab.answers[0].replace(/[ \t]+$/gm, ''))
        await shot('example')
        await verifyMeter(owner, 1)
        console.log('✓ In-character question on a real model:', reply)
      } else if (trialMode === 'member') {
        // Free membership does not authorize a character-bound custom model.
        assert.equal(await p.evaluate(async () => (await YWOfficial.quota(true)).limits.ownApi), false)
        await p.evaluate(async (cfg) => {
          const { db } = YWVecMemApp
          const saved = await fetch('/api/providers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              kind: 'openai',
              name: 'Local Lab',
              baseUrl: 'https://knowledge.inference.invalid/v1',
              model: 'local-knowledge',
              apiKey: 'local-only',
            }),
          })
          const { id } = await saved.json()
          if (!id) throw Error('local provider')
          const d = JSON.parse(db.get('SELECT data FROM characters WHERE id=?', cfg.charId).data)
          db.run(
            'UPDATE characters SET data=? WHERE id=?',
            JSON.stringify({ ...d, model: { providerId: id } }),
            cfg.charId,
          )
        }, cfg)
        await click('edit')
        await stage('draft')
        await click('review')
        await panel.locator('[role=alert]').waitFor()
        assert.match(await panel.innerText(), /目前沒有可用的群聊模型/)
        assert.equal(requests.length, 0)
        await verifyMeter(owner, 0)
        console.log(
          '✓ Ineligible bound provider was blocked without sending the draft to a fallback service.',
        )
      } else if (trialMode === 'own') {
        // The disposable fixture creates a test account with an eligible plan.
        assert.equal(await p.evaluate(async () => (await YWOfficial.quota(true)).limits.ownApi), true)
        await lab.intercept(p)
        await lab.connect(p)
        await click('ask')
        await stage('draft')
        assert.match(await panel.innerText(), /模型設定已改變/)
        assert.equal(requests.length, 0)
        await click('review')
        await stage('review')
        assert.match(await panel.innerText(), /自訂服務.*Local Lab/)
        await click('ask')
        await panel.locator('[role=alert],.spoken').first().waitFor({ timeout: 97000 })
        if (await panel.locator('[role=alert]').count())
          throw Error((await panel.innerText()).slice(0, 96) + ' calls ' + lab.requests.length)
        await stage('result')
        assert.equal(lab.requests.length, 1)
        assert.ok(JSON.stringify(lab.requests[0].messages).includes(unsaved))
        assert.match(await panel.locator('.spoken p').textContent(), /阿文/)
        await verifyMeter(owner, 0)
        console.log(
          '✓ Switching model destinations invalidated approval. Real custom provider, no official charge.',
        )
      } else {
        await host.rpc('ai', { ...args, p_consent: false, p_expected: epoch })
        await click('ask')
        await panel.waitFor({ state: 'detached' })
        assert.equal(requests.length, 0)
        await verifyMeter(owner, 0)
        console.log('✓ Cancelled review preserved the edit. Revoked consent prevented generation.')
      }
    }
    assert.equal(await count(), 0)
    await saved()
    assert.equal(owner.errors, 0)
    assert.deepEqual(
      rpc.filter(
        (k) =>
          ['begin_turn', 'guest_profile', 'direct_guest', 'guest_card', 'send', 'bot'].includes(k) ||
          (k.startsWith('guest_review:') && k !== 'guest_review:read'),
      ),
      [],
    )
    console.log('✓ isolated Auth, no message, profile change, reservation or away write')
  } finally {
    await Promise.all(running.map((b) => b.close()))
  }
}
if (process.env.LOCAL_GENERATION === '1') await withLocalEdge(run)
else await run(null)

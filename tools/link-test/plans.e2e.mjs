// Real, disposable authenticated users on a loopback-only PostgreSQL,
// GoTrue, PostgREST and Realtime stack. No tester signs into production.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { openPeer, running, account } from './isolated.mjs'
import { until } from '../casebook-test/web.mjs'

const base = process.env.LOCAL_SUPABASE_URL
assert.match(base || '', /^http:\/\/127\.0\.0\.1:\d+$/)
const width = Number(process.env.DIRECT_WIDTH || 390)
const mode = process.env.PRACTICE_MODE || 'ui'
const host = await account('海音')
const [alice, bob] = await Promise.all([account('小文'), account('小夏')])
for (const friend of [alice, bob]) {
  await host.rpc('request', { p_code: friend.me.code })
  const r = await friend.rpc('requests')
  await friend.rpc('respond', { p_id: r.incoming[0].id, p_accept: true })
}
const { room } = await host.rpc('group_create', { p_name: '放學手作社', p_ids: [alice.me.id, bob.me.id] })
const args = { p_room: room }
const rpc = (u, a = 'list', input = {}) => u.rpc('plans', { ...args, p_action: a, p_input: input })
const history = async () => (await host.rpc('messages', args)).messages.map((m) => m.id)
const before = await history(),
  title = '一起做手工書'
const shots = process.env.PRACTICE_SHOTS
const platform = process.env.TABLE_WEBKIT === '1' ? 'w' : 'c'
const actions = []
// Only the test owner has this local character. The two other accounts
// consent to a group AI, never to receipt of a private calendar.
const own = { key: 'gclock42', charId: 'time_PRIVATE_', name: '阿澄', every: false, away: false, reviewed: true }
const roleStart = (Math.floor(Date.now() / 86400000) + 2) * 86400000 + 11 * 3600000
const appointments = [roleStart, roleStart + 86400000]
const roleDays = appointments.map(at => new Date(at).toISOString().slice(0, 10))
const routine = [
  { time: '08:00', activity: '閱讀_PRIVATE_' },
  { time: '19:00', activity: '上課_PRIVATE_' },
  { time: '20:00', activity: '散步_PRIVATE_' },
  { time: '23:00', activity: '睡覺' },
]
async function addRole(page) {
  const { epoch } = await host.rpc('ai', args)
  await page.evaluate(async ({ room, own, days, routine, id }) => {
    const { db } = YWVecMemApp, now = Date.now()
    db.setSetting('yw:initMode', 'all')
    db.setSetting('angel:sim', false)
    db.run(
      "INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
      own.charId, own.name, JSON.stringify({
        timezone: 'Asia/Taipei', persona: 'PRIVATE_PERSONA', proactiveOff: false,
        activeness: 50, privacyLock: { phone: false }, growth: { enabled: false },
      }), now, now,
    )
    for (const d of days) db.run(
      "INSERT INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)",
      d, own.charId, JSON.stringify(d === days[0] ? routine : [routine[0], routine[3]]),
    )
    localStorage.setItem('warmth.link.guest.' + id, JSON.stringify({ [room]: own }))
    await WarmthGuests.sync()
  }, { room, own, days: roleDays, routine, id: host.me.id })
  await page.waitForFunction(({ room, own, id, epoch }) =>
    WarmthGuests.practiceSeat(room, id, own.charId, own.key, epoch)?.name === own.name,
  { room, own, id: host.me.id, epoch }, { timeout: 16000 })
}
async function launch(user, info = false, size = width) {
  const page = await openPeer(user, size, { exactViewport: true })
  const frame = page.frameLocator('iframe[src*="Link.html"]').last(),
    q = (s) => frame.locator(s)
  const area = q('#lksheet.on .lk-sh-b')
  const op = (id) => area.locator('[data-plan="' + id + '"]'),
    choice = (i) => area.locator('[data-choice="' + i + '"]')
  const tap = (id) => op(id).tap()
  const stage = async (name) => {
    try {
      await q('#lksheet.on [data-plans="' + name + '"]').waitFor({ timeout: 13000 })
    } catch (e) {
      console.log(
        'looking for',
        name,
        'in',
        await q('#lksheet')
          .innerText()
          .catch(() => null),
      )
      throw e
    }
  }
  async function shot(label, node = area) {
    await node.evaluate(async (el) => {
      await el.ownerDocument.fonts.ready
      await Promise.allSettled(
        el.ownerDocument
          .getAnimations()
          .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming()?.endTime < 1400)
          .map((a) => a.finished),
      )
    })
    const rect = await node.boundingBox()
    assert.ok(
      rect && rect.x >= -1 && rect.y >= -1 && rect.x + rect.width <= size + 1 && rect.y + rect.height <= 845,
      label + ' ' + JSON.stringify(rect),
    )
    const bad = await node.evaluate((el) =>
      [el, ...el.querySelectorAll('p,strong,button,small,label,b,select')]
        .filter((c) => c.clientWidth > 0 && c.scrollWidth > c.clientWidth + 1)
        .map((c) => [c.className || c.id || c.tagName, c.scrollWidth, c.clientWidth]),
    )
    assert.deepEqual(bad, [], label + ' ' + JSON.stringify(bad))
    if (!shots) return
    await mkdir(shots, { recursive: true })
    await page.screenshot({
      path: join(shots, 'plans-' + platform + size + '-' + mode + '-' + label + '.png'),
      animations: 'disabled',
      scale: 'css',
    })
  }
  page.on('request', (r) => {
    if (r.method() !== 'POST') return
    const url = new URL(r.url())
    if (url.pathname.endsWith('/warmth_link_plans')) actions.push([user, r.postDataJSON()])
    if (
      url.pathname.endsWith('/warmth_link_send') ||
      url.pathname.endsWith('/warmth_link_bot') ||
      url.pathname.endsWith('/llm/chat/completions')
    )
      actions.push([user, { p_action: 'unexpected' }])
  })
  if (mode.startsWith('guest') && user === host) await addRole(page)
  await page.evaluate(() => WarmthOS.nav('Link.html', {}))
  await q('#lk-home .lk-row.room[data-id="' + room + '"]').tap()
  await q('[data-a=info]').waitFor()
  const enter = async () => {
    if (!info) await q('button[data-p=plus]').tap()
    await q('[data-a=group-plans]').tap()
  }
  if (info) {
    await q('button[data-p=plus][data-plans-pending="1"]').waitFor()
    await q('[data-a=info]').tap()
    assert.match(await q('[data-a=group-plans]').getAttribute('aria-label'), /1 場待回覆/)
  } else {
    await q('button[data-p=plus]').tap()
    // 「揪團約時間」在＋面板的第二頁：先滑過去
    await q('[data-a=group-plans]').evaluate((b) => b.closest('.lk-pages')?.scrollTo({ left: b.closest('.lk-grid').offsetLeft, behavior: 'instant' }))
    await shot('entry', q('[data-a=group-plans]'))
  }
  await q('[data-a=group-plans]').tap()
  await stage('list')
  return {
    page,
    q,
    area,
    op,
    choice,
    tap,
    stage,
    shot,
    enter,
    view: async (id) => {
      await tap('view-' + id)
      await stage('detail')
    },
  }
}
async function create(owner) {
  const { tap, q, area, stage, shot } = owner
  await tap('new')
  await stage('compose')
  await q('#lk-plan-title').fill(title)
  await q('#lk-plan-length').selectOption('90')
  await tap('more')
  const dates = area.locator('input[type=datetime-local]')
  assert.equal(await dates.count(), 3)
  const original = await dates.nth(2).inputValue()
  await dates.nth(2).fill(await dates.first().inputValue())
  await tap('preview')
  await area.getByText(/重複的時間/).waitFor()
  assert.equal((await rpc(host)).items.length, 0)
  await dates.nth(2).fill(original)
  await tap('preview')
  await stage('review')
  await tap('back')
  await stage('compose')
  await shot('compose')
  await tap('preview')
  await stage('review')
  assert.equal((await rpc(host)).items.length, 0)
  await shot('review')
  await tap('submit')
  await stage('detail')
  const item = (await rpc(host)).items[0]
  assert.equal(item.title, title)
  assert.equal(item.minutes, 90)
  assert.equal(item.audience, 3)
  assert.equal(item.responses, 0)
  assert.equal(item.choices, null)
  return item.id
}
async function run() {
  const owner = await launch(host)
  const id = await create(owner)
  const one = async (u = host) => (await rpc(u)).items.find((p) => p.id === id)
  console.log('✓ real group, duplicate time rejected, reviewed 3 slots before posting')
  await owner.choice(1).check()
  await owner.choice(2).check()
  await owner.tap('preview')
  await owner.stage('review')
  assert.equal((await one()).responses, 0)
  await owner.tap('submit')
  await owner.stage('detail')
  assert.deepEqual((await one()).choices, [1, 2])
  await owner.shot('saved')
  const peer = await launch(alice, true)
  await peer.shot('list')
  await peer.view(id)
  await peer.choice(2).check()
  await peer.choice(3).check()
  await peer.shot('vote')
  await peer.tap('preview')
  await peer.stage('review')
  await peer.shot('reply')
  const oldPulses = host.pulses
  await peer.tap('submit')
  await peer.stage('detail')
  const updated = await one(alice)
  assert.deepEqual(updated.choices, [2, 3])
  assert.deepEqual(updated.counts, [1, 2, 1])
  assert.equal(await peer.op('pick-2').count(), 0)
  assert.equal(await peer.op('cancel').count(), 0)
  await owner.area.getByText(/已回覆 2 \/ 3/).waitFor({ timeout: 12500 })
  assert.ok(host.pulses > oldPulses)
  console.log('✓ two browsers, realtime wakeup, aggregate only, no organizer actions for a member')
  await owner.tap('pick-2')
  await owner.stage('review')
  await rpc(bob, 'vote', { id, vote: 0, choices: [] })
  await owner.stage('detail')
  await owner.area.getByText(/重新核對/).waitFor()
  assert.equal((await one()).chosen, null)
  assert.equal((await one()).responses, 3)
  await peer.choice(0).check()
  assert.equal(await peer.choice(2).isChecked(), false)
  await peer.tap('preview')
  await peer.tap('submit')
  await peer.stage('detail')
  assert.deepEqual((await one(alice)).choices, [])
  // Do not confuse a pre-edit 2/3 tally for the new 2/3. The revision
  // changes even if users later return to an identical set of selections.
  await owner.op('pick-2').filter({ hasText: '1 人' }).waitFor({ timeout: 12000 })
  await peer.tap('withdraw')
  await peer.tap('submit')
  await peer.stage('detail')
  assert.equal((await one(alice)).choices, null)
  await peer.choice(2).check()
  await peer.tap('preview')
  await peer.tap('submit')
  await peer.stage('detail')
  await owner.area.getByText(/2 人可以.*最多人/).waitFor()
  console.log('✓ declined vs unanswered, edit and withdraw, stale confirmation invalidated by competing vote')
  await owner.tap('pick-2')
  await owner.stage('review')
  await owner.shot('confirm')
  await owner.tap('submit')
  await owner.stage('detail')
  assert.equal((await one()).chosen, 2)
  await peer.area.locator('.lk-plan-confirmed').waitFor()
  await peer.shot('final')
  await peer.tap('back')
  await peer.stage('list')
  await peer.shot('calendar')
  await peer.q('[data-a=sheet-close]').tap()
  await peer.enter()
  await peer.stage('list')
  await peer.view(id)
  assert.equal(await peer.choice(1).count(), 0)
  await owner.tap('cancel')
  await owner.stage('review')
  await owner.tap('submit')
  await owner.stage('list')
  await peer.stage('list')
  assert.equal(await one(alice), undefined)
  assert.deepEqual(await history(), before)
  assert.deepEqual(
    actions.filter(([, v]) => v.p_action === 'unexpected'),
    [],
  )
  assert.equal(actions.filter(([, v]) => v.p_action === 'create').length, 1)
  assert.equal(host.errors + alice.errors, 0)
  console.log(
    '✓ confirmed, persisted on reopen and cancelled from both views without chat or model generation',
  )
}
async function interrupt() {
  const owner = await launch(host)
  const row = async () => (await rpc(host)).items[0]
  let lost = 0,
    stale = 0
  const { page, q, area, stage, choice, tap } = owner
  await page.route(base + '/rest/v1/rpc/warmth_link_plans', async (route) => {
    const req = route.request()
    if (req.method() !== 'POST') return route.continue()
    const { p_action: action, p_input: input } = req.postDataJSON()
    if (action === 'vote' && !lost++) {
      const r = await route.fetch()
      assert.equal(r.ok(), true)
      assert.equal((await r.json()).changed, true)
      await r.dispose()
      return route.abort('failed')
    }
    if (action === 'confirm' && !stale++) {
      await rpc(bob, 'vote', { id: input.id, vote: 0, choices: [2] })
    }
    return route.continue()
  })
  const id = await create(owner)
  await choice(1).check()
  await tap('preview')
  await tap('submit')
  await stage('error')
  assert.match(await area.innerText(), /無法確認是否已儲存/)
  assert.deepEqual((await row()).choices, [1])
  await tap('retry')
  await stage('list')
  await owner.view(id)
  assert.equal(await choice(1).isChecked(), true)
  assert.equal(lost, 1)
  console.log('✓ dropped the response after commit, recovered from a read without replaying the ballot')
  await tap('pick-1')
  await tap('submit')
  await stage('detail')
  assert.equal(stale, 1)
  await area.getByText(/結果已改變/).waitFor()
  assert.equal((await row()).chosen, null)
  assert.deepEqual((await row()).counts, [1, 1, 0])
  await choice(3).check()
  await tap('preview')
  await rpc(host, 'vote', { id, vote: 1, choices: [2] })
  await stage('detail')
  await area.getByText(/其他裝置/).waitFor()
  assert.equal(await choice(2).isChecked(), true)
  assert.equal(await choice(3).isChecked(), false)
  assert.equal(await owner.op('submit').count(), 0)
  assert.equal(lost, 1)
  console.log('✓ stale read at commit and changed ballot on another device each require a fresh review')
  await choice(3).check()
  await tap('preview')
  await page.keyboard.press('Escape')
  await stage('detail')
  await page.keyboard.press('Escape')
  await stage('list')
  await q('[data-a=sheet-close]').tap()
  await q('#lksheet').waitFor({ state: 'hidden' })
  assert.doesNotMatch(await q('#lksheet').innerText(), /手工書/)
  await owner.enter()
  await stage('list')
  await owner.view(id)
  await rpc(host, 'withdraw', { id, vote: 2 })
  await area.getByText(/其他裝置/).waitFor()
  await q('[data-a=sheet-close]').tap()
  await q('button[data-p=plus][data-plans-pending="1"]').waitFor({ timeout: 9000 })
  await q('button[data-p=plus]').tap()
  await q('[data-a=group-plans][data-plans-pending="1"]').waitFor()
  await q('[data-a=group-plans]').tap()
  await stage('list')
  await owner.view(id)
  assert.equal(await choice(3).isChecked(), false)
  await tap('cancel')
  await tap('submit')
  await stage('list')
  await q('[data-a=sheet-close]').tap()
  await q('button[data-p=plus][data-plans-pending]').waitFor({ state: 'detached', timeout: 9000 })
  assert.equal((await rpc(host)).items.length, 0)
  assert.deepEqual(await history(), before)
  assert.equal(host.errors, 0)
  console.log('✓ keyboard back, teardown, pending badge after withdrawal, cleared after cancellation')
}
async function proposalInterrupt() {
  const { tap, stage, area, q, page, shot } = await launch(host)
  await tap('new')
  const name = q('#lk-plan-title')
  const dates = area.locator('input[type=datetime-local]')
  const fields = await dates.evaluateAll(all => all.map(el => el.value))
  await name.fill('尚未送出_PRIVATE_')
  await page.evaluate(()=>{
    const {db}=YWVecMemApp, all=db.all
    window.localReads=0
    db.all=function(sql,...args){
      if(/SELECT id,due_at,done_at\b/.test(sql))window.localReads++
      return all.call(this,sql,...args)
    }
  })
  let round='delay', release, ack, resume
  const received=new Promise(r=>{ack=r})
  const barrier=new Promise(r=>{release=r})
  const finished=new Promise(r=>{resume=r})
  await page.route(base+'/rest/v1/rpc/warmth_link_plans',async route=>{
    const request=route.request()
    if(request.method()!=='POST'||request.postDataJSON().p_action!=='list')return route.continue()
    if(round==='delay'){
      round='waiting'
      const response=await route.fetch()
      ack()
      await barrier
      try{await route.fulfill({response})}catch{/* browser has already aborted */}
      finally{await response.dispose();resume()}
      return
    }
    if(round==='drop')return route.abort('failed')
    return route.continue()
  })
  await tap('suggest')
  try {
    await stage('comparing')
    await received
    await tap('back')
    await stage('compose')
    await name.fill('第二份草稿')
  } finally { release() }
  await finished
  await stage('compose')
  assert.equal(await name.inputValue(),'第二份草稿')
  assert.equal(await page.evaluate(()=>window.localReads),0)
  console.log('✓ a late reply after cancel did not read the calendar, change the title or open results')
  // Lose both the immediate read and the polling read it requests. Stay
  // in this same room sheet, retry twice before restoring connectivity.
  round='drop'
  await tap('suggest')
  await stage('error')
  assert.doesNotMatch(await area.innerText(),/第二份草稿|私人行程/)
  await shot('disconnected')
  await tap('retry')
  await stage('error')
  round='ok'
  await tap('retry')
  await stage('compose')
  assert.equal(await name.inputValue(),'第二份草稿')
  assert.deepEqual(await dates.evaluateAll(all=>all.map(el=>el.value)),fields)
  assert.equal(await page.evaluate(()=>window.localReads),0)
  await shot('reconnect')
  await tap('suggest')
  await stage('alternatives')
  assert.equal(await page.evaluate(()=>window.localReads),1)
  await tap('back')
  await stage('compose')
  assert.equal((await rpc(host)).items.length,0)
  assert.equal(await q('#lkroot').evaluate(()=>Object.entries(localStorage).some(([,v])=>v.includes('第二份草稿'))),false)
  await q('[data-a=sheet-close]').tap()
  await q('button[data-p=plus]').tap()
  await q('[data-a=group-plans]').tap()
  await stage('list')
  await tap('new')
  await stage('compose')
  assert.equal(await name.inputValue(),'')
  assert.equal(host.errors,0)
  assert.deepEqual(await history(),before)
  console.log('✓ lost reads, hidden draft, second retry, exact values, no automatic rematch and nothing on reopen')
}

async function proposalAudience() {
  const { tap, stage, area, q, page } = await launch(alice)
  await tap('new')
  await q('#lk-plan-title').fill('成員確認前')
  let changed=false
  await page.evaluate(()=>{
    const {db}=YWVecMemApp, all=db.all
    window.localReads=0
    db.all=function(sql,...args){
      if(/SELECT id,due_at,done_at\b/.test(sql))window.localReads++
      return all.call(this,sql,...args)
    }
  })
  await page.route(base+'/rest/v1/rpc/warmth_link_plans',async route=>{
    const request=route.request()
    if(!changed&&request.method()==='POST'&&request.postDataJSON().p_action==='list'){
      changed=true
      await host.rpc('block',{p_user:alice.me.id})
    }
    return route.continue()
  })
  await tap('suggest')
  await area.getByText(/無法查看|成員或時區|已變更|無法讀取|目前無法|群組成員|群組權限|沒有權限|封鎖|不在|找不到/).first().waitFor({timeout:12000})
  assert.equal(changed,true)
  assert.equal(await page.evaluate(()=>window.localReads),0)
  assert.equal(await area.locator('[data-option]').count(),0)
  assert.ok(!actions.some(([,v])=>['create','vote','unexpected'].includes(v.p_action)))
  assert.deepEqual(await history(),before)
  assert.equal((await rpc(host)).items.length,0)
  assert.equal(alice.errors,0)
  console.log('✓ a group change during verification prevented any local calendar read or vote')
}

async function guestBallot() {
  await host.rpc('guest_set', { ...args, p_key: own.key, p_name: own.name })
  const { epoch } = await host.rpc('ai', args)
  for (const u of [host, alice, bob]) await u.rpc('ai', { ...args, p_consent: true, p_expected: epoch })
  const prior = await history()
  const starts = [appointments[0], appointments[1], appointments[1] + 3600000]
  const id = randomUUID()
  const { audienceVersion } = await rpc(alice)
  await rpc(alice, 'create', { id, title, starts, minutes: 60, audienceVersion })
  const item = async () => (await rpc(host)).items.find(x => x.id === id)
  assert.equal((await item()).mine, false)
  const { view, page, tap, area, op, q, stage, choice, shot } = await launch(host)
  await view(id)
  await q('#lkroot').evaluate(async (_, due) => {
    await WOS.api('/api/todos', { method: 'POST', body: { title: '作業_PRIVATE_', due } })
  }, starts[2])
  const requests = []
  page.on('request', r => {
    if (r.method() === 'POST') requests.push([new URL(r.url()).pathname, r.postData() || ''])
  })
  const start = actions.length
  await choice(1).check()
  await op('calendar-guest').scrollIntoViewIfNeeded()
  await shot('open')
  await tap('calendar')
  await area.locator('[data-conflict="1"]').waitFor()
  assert.doesNotMatch(await area.innerText(), /角色作息|阿澄|PRIVATE/)
  await shot('mine')
  await tap('back')
  await stage('detail')
  const compare = async () => {
    await tap('calendar-guest')
    await stage('agenda')
    try {
      await op('free-guest').waitFor({ timeout: 14000 })
    } catch (error) {
      console.log('guest calendar', await area.innerText())
      throw error
    }
    const line = i => area.locator('[data-conflict="' + i + '"]').innerText()
    assert.match(await line(1), /角色作息有衝突/)
    assert.match(await line(2), /角色日程有空/)
    assert.match(await line(3), /1 件時間重疊/)
    assert.match(await op('free-guest').innerText(), /1 個時段/)
    assert.doesNotMatch(await area.innerText(), /PRIVATE/)
  }
  await compare()
  await shot('both')
  await op('free-guest').scrollIntoViewIfNeeded()
  await shot('choose')
  assert.equal((await item()).choices, null)
  if (mode === 'guestVote') {
    await tap('back')
    await stage('detail')
    assert(await choice(1).isChecked())
    await compare()
    await tap('free-guest')
    await stage('detail')
    assert.equal(await choice(1).isChecked(), false)
    assert.equal(await choice(2).isChecked(), true)
    assert.equal(await choice(3).isChecked(), false)
    await shot('picked')
    assert.equal((await item()).choices, null)
    await tap('preview')
    await stage('review')
    await shot('review')
    assert.doesNotMatch(await area.innerText(), /PRIVATE|阿澄|日程|作息/)
    await tap('submit')
    await stage('detail')
    assert.deepEqual((await item()).choices, [2])
    assert.equal((await rpc(alice)).items[0].choices, null)
    assert.equal((await rpc(alice)).items[0].responses, 1)
    assert.deepEqual((await rpc(bob)).items[0].counts,[0,1,0])
    await shot('sent')
  } else {
    if (mode === 'guestVoteChanged') await page.evaluate(({id, date, routine}) => {
      YWVecMemApp.db.run("UPDATE daily SET data=? WHERE kind='schedule' AND date=? AND ref=?",
        JSON.stringify(routine), date, id)
    }, { id: own.charId, date: roleDays[1], routine })
    if (mode === 'guestVoteReplaced') await page.evaluate(id =>
      YWVecMemApp.db.run('UPDATE characters SET created_at=created_at+1 WHERE id=?', id), own.charId)
    if (mode === 'guestVoteLock') await page.evaluate(id => {
      const {db}=YWVecMemApp
      const value=JSON.parse(db.get('SELECT data FROM characters WHERE id=?',id).data)
      value.privacyLock.phone=true
      db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify(value),id)
      dispatchEvent(new CustomEvent('yw:phone-permission',{detail:id}))
    },own.charId)
    if (mode === 'guestVoteConsent') await bob.rpc('ai', { ...args, p_consent: false, p_expected: epoch })
    if (mode === 'guestVoteOther') await rpc(host,'vote',{id, vote:0, choices:[3]})
    if (mode === 'guestVoteLock') await stage('detail')
    else await area.evaluate(node => node.querySelector('[data-plan=free-guest]')?.click())
    await stage('detail')
    if (mode === 'guestVoteOther') {
      await until(() => choice(3).isChecked())
      assert.deepEqual((await item()).choices, [3])
    } else {
      assert.equal((await item()).choices, null)
      assert(await choice(1).isChecked())
    }
    assert.equal(await choice(2).isChecked(),false)
    assert.equal(await op('free-guest').count(),0)
    assert.doesNotMatch(await area.innerText(),/角色日程有空|已在這台裝置勾選|PRIVATE/)
    await shot('stale')
  }
  const remote = actions.slice(start).map(([, v]) => v)
  assert.equal(remote.filter(v => v.p_action === 'vote').length, mode === 'guestVote' ? 1 : 0)
  assert.ok(remote.every(v => v.p_room === room && ['list','counts','vote'].includes(v.p_action)))
  for (const [url, body] of requests) {
    assert(!url.endsWith('/api/link/agenda'))
    assert.doesNotMatch(body,/PRIVATE|overlap|checkGuest|一起做手工書/)
    assert(!starts.some(at => body.includes(String(at))),url)
  }
  assert.deepEqual(await history(),prior)
  assert.equal(host.errors,0)
  console.log('✓ '+mode+' recipient compares private times, only a confirmed ballot may leave this device')
}

async function guestProposal() {
  await host.rpc('guest_set', { ...args, p_key: own.key, p_name: own.name })
  const { epoch } = await host.rpc('ai', args)
  for (const u of [host, alice, bob]) await u.rpc('ai', { ...args, p_consent: true, p_expected: epoch })
  assert.equal((await host.rpc('ai', args)).enabled, true)
  // Inviting a guest has its own system message. Compare from this point.
  const invited = await history()
  const { tap, stage, area, op, q, page, shot } = await launch(host)
  await tap('new')
  const dates = area.locator('input[type=datetime-local]')
  // Deliberately enter the later field first. These two slots are at
  // 19:00 for the guest, regardless of the caller's device time zone.
  const fields = await page.evaluate(starts => starts.map(t => {
    const a = new Date(t)
    return new Date(t - a.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  }), appointments)
  await dates.first().fill(fields[1])
  await dates.last().fill(fields[0])
  await q('#lk-plan-title').fill(title)
  await q('#lk-plan-title').blur()
  await q('#lkroot').evaluate(async (_, starts) => {
    for (const due of [starts[0] + 75 * 60000, starts[1] + 5 * 60000])
      await WOS.api('/api/todos', { method: 'POST', body: { title: '會議_PRIVATE_', due } })
  }, appointments)
  const requests = []
  page.on('request', r => {
    if (r.method() === 'POST') requests.push([new URL(r.url()).pathname, r.postData() || ''])
  })
  const hidden = actions.length
  const choose = () => area.locator('[data-option="0-1"]').check()
  const initial = async () => assert.deepEqual(await dates.evaluateAll(all => all.map(el => el.value)), fields.slice().reverse())
  await op('suggest-guest').scrollIntoViewIfNeeded()
  await shot('draft')
  await tap('suggest')
  await stage('alternatives')
  assert.match(await area.innerText(), /1 個時段有衝突/)
  assert.doesNotMatch(await area.innerText(), /阿澄|作息|PRIVATE/)
  await shot('mine')
  await tap('back')
  await stage('compose')
  const compare = async () => {
    await tap('suggest-guest')
    await stage('alternatives')
    const body = await area.innerText()
    assert.match(body, /2 個時段有衝突/)
    assert.match(body, /阿澄/)
    assert.match(body, /角色作息有衝突/)
    assert.match(body, /我的行程有衝突/)
    assert.match(body, /已存日程/)
    assert.doesNotMatch(body, /PRIVATE/)
  }
  await compare()
  await shot('both')
  await choose()
  await shot('picked')
  if (mode === 'guestRevoke') {
    await page.evaluate(({ id }) => {
      const { db } = YWVecMemApp
      const value = JSON.parse(db.get('SELECT data FROM characters WHERE id=?', id).data)
      value.privacyLock.phone = true
      db.run('UPDATE characters SET data=? WHERE id=?', JSON.stringify(value), id)
      dispatchEvent(new CustomEvent('yw:phone-permission', { detail: id }))
    }, { id: own.charId })
    await stage('compose')
    await initial()
    assert.equal(await op('use-times').count(), 0)
    await tap('suggest-guest')
    await area.getByText(/暫時無法比對角色/).first().waitFor({ timeout: 9000 })
    await initial()
    await shot('locked')
    await tap('suggest')
    await stage('alternatives')
    assert.match(await area.innerText(), /1 個時段有衝突/)
  } else if (mode === 'guestStage') {
    // Same permission as a new role with relationship growth on.
    // An unlocked phone is insufficient on its own.
    await page.evaluate(({ id }) => {
      const { db } = YWVecMemApp
      const value = JSON.parse(db.get('SELECT data FROM characters WHERE id=?', id).data)
      value.growth.enabled = true
      db.run('UPDATE characters SET data=? WHERE id=?', JSON.stringify(value), id)
    }, { id: own.charId })
    await tap('use-times')
    await stage('compose')
    await initial()
    assert.match(await area.innerText(), /暫時無法比對角色/)
    assert.equal(await op('use-times').count(), 0)
  } else if (mode === 'guestConsent') {
    await alice.rpc('ai', { ...args, p_consent: false, p_expected: epoch })
    if (await op('use-times').isVisible()) await op('use-times').evaluate(el => el.click()).catch(() => {})
    await stage('compose')
    await initial()
    assert.equal(await op('use-times').count(), 0)
    assert.doesNotMatch(await area.innerText(), /已更新草稿|已存日程/)
  } else if (mode === 'guestChange' || mode === 'guestReplaced') {
    if (mode === 'guestReplaced')
      await page.evaluate(id => YWVecMemApp.db.run('UPDATE characters SET created_at=created_at+1 WHERE id=?', id), own.charId)
    else await page.evaluate(({ id, date, data }) => {
      YWVecMemApp.db.run("UPDATE daily SET data=? WHERE kind='schedule' AND date=? AND ref=?",
        JSON.stringify(data), date, id)
    }, { id: own.charId, date: roleDays[0], data: [routine[0], routine[3]] })
    await tap('use-times')
    await stage('compose')
    await initial()
    assert.match(await area.innerText(), /比對結果有變動/)
    await shot('stale')
  } else {
    await tap('use-times')
    await stage('compose')
    assert.match(await area.innerText(), /已更新草稿/)
    const revised = await dates.evaluateAll(all => all.map(el => new Date(el.value).getTime()))
    assert.deepEqual(revised, [appointments[1], appointments[0] - 60 * 60000])
    await shot('applied')
    await tap('preview')
    await stage('review')
    await shot('review')
    assert.doesNotMatch(await area.innerText(), /PRIVATE|作息|已存日程/)
  }
  const remote = actions.slice(hidden).map(([, v]) => v)
  assert.ok(remote.some(v => v.p_action === 'list'))
  assert.ok(remote.every(v => ['list', 'counts'].includes(v.p_action) && Object.keys(v.p_input || {}).length === 0))
  for (const [url, body] of requests) {
    assert(!url.endsWith('/api/link/agenda'))
    assert.doesNotMatch(body, /PRIVATE|overlap|alternatives|suggestGuest|一起做手工書/)
    assert(![...appointments, appointments[0] - 60 * 60000].some(at => body.includes(String(at))), url)
  }
  assert.equal((await rpc(alice)).items.length, 0)
  assert.equal((await rpc(bob)).items.length, 0)
  assert.deepEqual(await history(), invited)
  // The two recipients are RPC clients. Only the organiser opens a page.
  assert.equal(host.errors, 0)
  console.log('✓ ' + mode + ' consent, local guest schedule, unsorted drafts, no publication or private data in RPCs')
}
async function proposal() {
  const { tap, stage, area, op, q, page, shot } = await launch(host)
  await tap('new')
  const dates = area.locator('input[type=datetime-local]')
  const fields = await dates.evaluateAll(all => all.map(el => el.value))
  const starts = await dates.evaluateAll(all => all.map(el => new Date(el.value).getTime()))
  // Enter later option first. Results are sorted, edits must still go
  // into the right field. A point on an end boundary leaves that slot free.
  await dates.first().fill(fields[1])
  await dates.last().fill(fields[0])
  await q('#lkroot').evaluate(async (_, starts) => {
    for (const due of [starts[0] + 300000, starts[1] + 3600000])
      await WOS.api('/api/todos', {method:'POST',body:{ title:'私人行程_PRIVATE_',due }})
  },starts)
  const requests = []
  page.on('request', r => {
    if (r.method()==='POST') requests.push([new URL(r.url()).pathname,r.postData()||''])
  })
  const hidden = actions.length
  await q('#lk-plan-title').fill(title)
  await q('#lk-plan-title').blur()
  await shot('draft')
  await q('#lk-plan-title').fill('草稿_DRAFT_')
  await tap('suggest')
  await stage('alternatives')
  await shot('alternatives')
  assert.match(await area.innerText(), /1 個時段有衝突/)
  assert.match(await area.innerText(), /時段 2 有衝突/)
  assert.doesNotMatch(await area.innerText(), /PRIVATE|DRAFT/)
  assert.equal(await op('use-times').isDisabled(), true)
  const alternative = area.locator('[data-option="0-1"]')
  await alternative.check()
  assert.equal(await op('use-times').isEnabled(), true)
  await tap('back')
  await stage('compose')
  assert.equal(await dates.last().inputValue(), fields[0])
  await q('#lk-plan-title').fill('')
  await tap('suggest')
  await stage('alternatives')
  await alternative.check()
  await shot('picked')
  await tap('use-times')
  await stage('compose')
  assert.match(await area.innerText(), /已更新草稿/)
  const revised = await dates.evaluateAll(all=>all.map(el=>new Date(el.value).getTime()))
  assert.deepEqual(revised,[starts[1],starts[0]+1800000])
  await q('#lk-plan-title').fill(title)
  await shot('applied')
  await tap('suggest')
  await stage('alternatives')
  assert.match(await area.innerText(), /目前沒有撞期/)
  assert.equal(await op('use-times').count(),0)
  await shot('free')
  await tap('back')
  await stage('compose')
  await tap('preview')
  await stage('review')
  await shot('check')
  assert.equal((await rpc(alice)).items.length,0)
  assert.equal((await rpc(bob)).items.length,0)
  const remote = actions.slice(hidden).map(([,v])=>v)
  assert.ok(remote.some(v=>v.p_action==='list'))
  assert.ok(remote.every(v=>['list','counts'].includes(v.p_action)&&Object.keys(v.p_input||{}).length===0))
  for(const [url,body] of requests){
    assert(!url.endsWith('/api/link/agenda'))
    assert.doesNotMatch(body,/DRAFT|PRIVATE|overlap|alternatives|一起做手工書/)
    assert(![...starts,...revised].some(at=>body.includes(String(at))),url)
  }
  console.log('✓ unsorted drafts, local proposals, back, empty title, choose, verify again. Group saw no values')
  await tap('submit')
  await stage('detail')
  await shot('sent')
  const writes = actions.slice(hidden).map(([,v])=>v).filter(v=>v.p_action==='create')
  assert.equal(writes.length,1)
  assert.deepEqual(Object.keys(writes[0].p_input).sort(),['audienceVersion','id','minutes','starts','title'])
  assert.doesNotMatch(JSON.stringify(writes),/PRIVATE|DRAFT|overlap|alternatives/)
  for (const user of [alice,bob]){
    const rows=(await rpc(user)).items
    assert.equal(rows.length,1)
    assert.equal(rows[0].title,title)
    assert.deepEqual(rows[0].starts,[starts[0]+1800000,starts[1]])
    assert.equal(rows[0].responses,0)
    assert.doesNotMatch(JSON.stringify(rows),/PRIVATE|DRAFT|overlap|alternatives/)
    const peer=await launch(user,true)
    await peer.view(rows[0].id)
    await peer.stage('detail')
    const view=await peer.area.innerText()
    assert.ok(view.includes(title))
    assert.doesNotMatch(view,/PRIVATE|DRAFT|時段 2 有衝突|套用到草稿|保留原時段/)
    assert.equal(await peer.area.locator('[data-choice]:checked').count(),0)
    await peer.shot(user===alice?'friend':'member')
  }
  assert.deepEqual(await history(),before)
  assert.equal(host.errors+alice.errors+bob.errors,0)
  console.log('✓ two peers see only selected options. One confirmed create, no automatic vote, chat, or model request')
}
async function calendar() {
  const owner = await launch(host)
  const { tap, stage, area, op, choice, q, page, shot } = owner
  const id = await create(owner)
  const item = async () => (await rpc(host)).items.find((p) => p.id === id)
  const { starts } = await item()
  const check = async () => q('#lkroot').evaluate(async () => WOS.api('/api/todos'))
  const tasks = async () => (await check()).todos.filter((t) => t.id.startsWith('td_note_meet_'))
  // A point within the second slot and one exactly at the end of the
  // third. Neither title nor any deadline may be sent back to the room.
  await q('#lkroot').evaluate(async (_, starts) => {
    for (const due of [starts[1] + 4500000, starts[2] + 5400000])
      await WOS.api('/api/todos', { method: 'POST', body: { title: '私人行程_PRIVATE_', due } })
  }, starts)
  const hidden = actions.length
  assert.equal((await tasks()).length, 0)
  await shot('compare')
  await tap('calendar')
  await stage('agenda')
  try {
    await area.locator('[data-conflict="2"]').waitFor({ timeout: 8400 })
  } catch (error) {
    console.log('compare', await area.innerText())
    throw error
  }
  assert.match(await area.locator('[data-conflict="1"]').innerText(), /未見時間重疊/)
  assert.match(await area.locator('[data-conflict="2"]').innerText(), /1 件時間重疊/)
  assert.match(await area.locator('[data-conflict="3"]').innerText(), /未見時間重疊/)
  assert.doesNotMatch(await area.innerText(), /PRIVATE/)
  assert(
    actions
      .slice(hidden)
      .every(
        ([, v]) =>
          v.p_room === room &&
          ['list', 'counts'].includes(v.p_action) &&
          Object.keys(v.p_input || {}).length === 0 &&
          !JSON.stringify(v).includes('PRIVATE'),
      ),
  )
  await shot('overlap')
  await tap('free')
  await stage('detail')
  assert.equal(await choice(1).isChecked(), true)
  assert.equal(await choice(2).isChecked(), false)
  assert.equal(await choice(3).isChecked(), true)
  assert.equal((await item()).choices, null)
  await shot('filled')
  await tap('preview')
  await tap('submit')
  await stage('detail')
  assert.deepEqual((await item()).choices, [1, 3])
  await tap('pick-3')
  await tap('submit')
  await stage('detail')
  assert.equal((await item()).chosen, 3)
  console.log('✓ only local totals, unsent free slots, preserved the exact 90-minute boundary')
  await shot('decided')
  await tap('add-event')
  await stage('agenda')
  await op('save-event').waitFor({ timeout: 7000 })
  await shot('add')
  assert.equal((await tasks()).length, 0)
  await tap('back')
  await stage('detail')
  assert.equal((await tasks()).length, 0)
  await tap('add-event')
  await tap('save-event')
  await area.getByText(/已加入個人待辦/).waitFor()
  await shot('savedcopy')
  const [saved] = await tasks()
  assert.equal(saved.dueAt, starts[2])
  assert.equal(saved.meetingMinutes, 90)
  assert.equal(saved.createdBy, 'user')
  assert.equal(saved.title, title)
  assert.equal(saved.note, '')
  await tap('back')
  await tap('add-event')
  await area.getByText(/已經加入個人/).waitFor()
  assert.equal(await op('save-event').count(), 0)
  assert.equal((await tasks()).length, 1)
  await tap('back')
  await tap('calendar')
  const only = area.locator('[data-conflict="3"]')
  await only.waitFor()
  assert.match(await only.innerText(), /未見時間重疊/)
  await tap('back')
  const proof = await q('#lkroot').evaluate(async (_, task) => {
    const path = '/api/life/calendar'
    const { items } = await WOS.api(path + '?src=todo')
    const scope = { task: task.id, revision: task.revision }
    const preview = await WOS.api(path + '/export', { method: 'POST', body: { action: 'preview', ...scope } })
    const file = await WOS.api(path + '/export', {
      method: 'POST',
      body: { action: 'file', ...scope, keys: [preview.items[0].key] },
    })
    const subscription = await window.top
      .fetch((await WOS.api('/api/todos')).calendarUrl)
      .then((r) => r.text())
    return {
      entry: items.find((r) => r.id === 'todo:' + task.id),
      preview: preview.items[0],
      text: file.text,
      subscription,
    }
  }, saved)
  assert.equal(proof.entry.end, starts[2] + 5400000)
  assert.equal(proof.preview.end, proof.entry.end)
  assert.equal(proof.preview.start, starts[2])
  assert.match(proof.text, /一起做手工書/)
  assert.match(proof.text, /CLASS:PRIVATE\r\n/)
  assert.doesNotMatch(proof.text, /PRIVATE_|私人行程|td_note_|放學手作社|海音|小文/)
  const ical = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace('.000', '')
  assert.ok(proof.text.includes('DTEND:' + ical(proof.entry.end)))
  assert.match(proof.subscription, /BEGIN:VCALENDAR/)
  assert.doesNotMatch(proof.subscription, /一起做手工書|td_note_/)
  console.log(
    '✓ saved once, re-opened and compared without self-conflict, true duration in manual download, no subscription',
  )
  await tap('cancel')
  await tap('submit')
  await stage('list')
  assert.deepEqual((await tasks())[0], saved)
  assert.equal((await rpc(alice)).items.length, 0)
  assert.ok(!JSON.stringify(actions.map((a) => a[1])).includes('PRIVATE'))
  assert.deepEqual(await history(), before)
  assert.equal(host.errors, 0)
  await page.reload()
  await page.waitForFunction(() => window.WarmthOS && window.__yuwenLocal && window.YowenID?.session()?.id)
  await page.evaluate(() => WarmthOS.nav('Link.html', {}))
  await q('#lk-home .lk-row.room').first().waitFor()
  assert.deepEqual((await tasks())[0], saved)
  assert.equal(host.errors, 0)
  console.log('✓ personal copy survived group cancellation and a full browser reload')
}
async function lostAccess(block) {
  // Another signed-in device changes availability during local approval.
  const owner = await launch(host)
  const id = await create(owner)
  await owner.choice(2).check()
  await owner.tap('preview')
  await owner.tap('submit')
  await owner.stage('detail')
  await owner.tap('pick-2')
  await owner.tap('submit')
  await owner.stage('detail')
  const p = (await rpc(host)).items.find((p) => p.id === id)
  assert.equal(p.chosen, 2)
  const { page, area, q, tap, op, view } = await launch(alice)
  await view(id)
  await tap('add-event')
  await op('save-event').waitFor()
  let intercepted = false
  await page.route(base + '/rest/v1/rpc/warmth_link_plans', async (route) => {
    const req = route.request()
    if (!intercepted && req.method() === 'POST' && req.postDataJSON().p_action === 'list') {
      intercepted = true
      if (block) await host.rpc('block', { p_user: alice.me.id })
      else await rpc(host, 'cancel', { id, version: p.version })
    }
    await route.continue()
  })
  await tap('save-event')
  await op('save-event').waitFor({ state: 'detached' })
  await area
    .getByText(/已結束、取消或|無法查看|沒有進行中|還沒有揪團/)
    .first()
    .waitFor({ timeout: 8500 })
    .catch(async (error) => {
      console.log('state', await area.innerText())
      throw error
    })
  assert(intercepted)
  assert.equal((await rpc(alice)).items.length, 0)
  assert.equal((await rpc(host)).items.length, block ? 1 : 0)
  assert.equal(await op('save-event').count(), 0)
  assert.doesNotMatch(await area.innerText(), /已加入個人待辦/)
  const tasks = await q('#lkroot').evaluate(async () => (await WOS.api('/api/todos')).todos)
  assert.equal(tasks.filter((t) => t.id.startsWith('td_note_meet_')).length, 0)
  assert.deepEqual(await history(), before)
  assert.equal(host.errors + alice.errors, 0)
  console.log('✓ no copy after host ' + (block ? 'blocked access' : 'cancelled') + ' during final read')
}
try {
  if (mode === 'cancelled' || mode === 'removed') await lostAccess(mode === 'removed')
  else if (mode.startsWith('guestVote')) await guestBallot()
  else if (['guest', 'guestChange', 'guestConsent', 'guestRevoke', 'guestStage', 'guestReplaced'].includes(mode)) await guestProposal()
  else if (mode === 'proposal') await proposal()
  else if (mode === 'network') await proposalInterrupt()
  else if (mode === 'audience') await proposalAudience()
  else if (mode === 'calendar') await calendar()
  else if (mode === 'interrupt') await interrupt()
  else await run()
} finally {
  await Promise.all(running.map((b) => b.close()))
}

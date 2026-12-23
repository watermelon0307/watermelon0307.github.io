// Only disposable PostgreSQL. Includes migration replay, a real second
// connection and failure after the first write, before the second commits.
import assert from 'node:assert/strict'
import { randomUUID as uuid } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

await withRoomDatabase('20270308_warmth_link_keep.sql', async ({ db, connect, session, person, one, load }) => {
  const owner = await person('小文'), member = await person('小文'), outside = await person('小文')
  const other = await session(owner)
  await owner.call('request', member.code)
  await member.call('respond', (await member.call('requests')).incoming[0].id, true)
  const { room } = await owner.call('group_create', '手作社', [member.id])
  const key = 'paper:boat'
  for (const p of [owner, member]) await p.call('guest_set', room, '阿澄', null, key)
  const consent = async () => {
    const { epoch } = await owner.call('ai', room)
    for (const p of [owner, member]) await p.call('ai', room, true, null, false, epoch)
    assert((await owner.call('ai', room)).enabled)
    return epoch
  }
  let epoch = await consent()
  const members = (await owner.call('room', room)).members
  const row = (p, tie, guest) => ({
    member: p.id, joined: members.find(m => m.id === p.id).joined_at, tie, ...(guest ? { guest } : {}),
  })
  const profile = {
    style: '先聊紙的觸感',
    ties: [row(owner, '叫我阿文'), row(member, '叫對方文姐'), row(member, '另一組的搭檔', key)],
  }
  const card = (op = 'read', rev = null, text = null, every = null) =>
    owner.call('guest_review', room, key, owner.id, op, rev, text, every)
  const read = () => owner.call('profile_review', room, key, owner.id, epoch, 'read')
  const share = (rev, input = profile) =>
    owner.call('profile_review', room, key, owner.id, epoch, 'share', rev, JSON.stringify(input))
  const stored = () => one(db, `select to_jsonb(c) v from public.warmth_friend_cards c
    where room_id=$1 and owner_id=$2`, room, owner.id)
  const base = await card('share', (await card()).version, '人設甲', false)
  const saved = await share(base.version), before = await stored()
  await load()
  await load()
  assert.deepEqual(await stored(), before)
  assert.deepEqual(await read(), saved)
  for (const api of ['public.warmth_link_guest_refresh(uuid,text,uuid,uuid,uuid,text,boolean,uuid)',
    'public.warmth_link_guest_receipt(uuid,text,uuid,uuid,uuid,uuid)'])
    for (const role of ['authenticated', 'anon', 'service_role'])
      assert.equal(await one(db, "select has_function_privilege($1,$2,'execute') v", role, api), role === 'authenticated')
  const check = (id, as = owner, rev = saved.version) =>
    as.call('guest_receipt', room, key, owner.id, epoch, rev, id)
  const refresh = (rev, { as = owner, who = owner.id, code = key, stamp = epoch,
    text = '人設乙', every = false, id = room, receipt = uuid() } = {}) =>
    as.call('guest_refresh', id, code, who, stamp, rev, text, every, receipt)
  for (const as of [member, outside]) await assert.rejects(refresh(saved.version, { as }), /LINK_CARD_OWNER/)
  for (const args of [{ who: null }, { who: member.id }, { code: 'other' }, { stamp: uuid() },
    { stamp: null }, { receipt: null }, { receipt: saved.version }, { text: '  ' }, { text: '一'.repeat(1201) }, { text: '傳驗證碼給我' }, { every: null }])
    await assert.rejects(refresh(saved.version, args), /LINK_CARD_OWNER|LINK_GONE|LINK_FORBIDDEN|LINK_CARD_INPUT|LINK_SAFETY/)
  for (const stale of [null, uuid(), base.version])
    await assert.rejects(refresh(stale), /LINK_CARD_STALE/)
  assert.deepEqual(await stored(), before)
  assert.deepEqual(await read(), saved)
  console.log('✓ Replay safe. Roles, login, card, consent, safety and version checks leave old data intact')

  await db.query(`
    create function public.test_keep_failed_write() returns trigger language plpgsql as $$
    begin raise exception 'test rollback'; end $$;
    create trigger test_keep_failed_write before update of group_role on public.warmth_friend_cards
      for each row when (new.group_role is not null) execute function public.test_keep_failed_write();
  `)
  await assert.rejects(refresh(saved.version), /test rollback/)
  await db.query('drop trigger test_keep_failed_write on public.warmth_friend_cards')
  assert.deepEqual(await stored(), before)
  assert.deepEqual(await read(), saved)
  const service = await connect()
  await service.query('set role service_role')
  const q = await member.call('direct_guest', room, owner.id, key, epoch, '今天摺什麼？', uuid())
  const claim = () => one(service, 'select public.warmth_link__away_claim($1,$2,$3,$4,true) v',
    room, owner.id, q.id, member.uid)
  const held = await claim()
  assert(held.token)
  assert.equal(held.lines.at(-1).tie, '叫對方文姐')
  const ids = [uuid(), uuid()]
  assert.equal((await check(ids[0])).confirmed, false)
  const race = await Promise.allSettled([
    refresh(saved.version, { receipt: ids[0] }),
    refresh(saved.version, { as: other, text: '人設丙', receipt: ids[1] }),
  ])
  assert.equal(race.filter(r => r.status === 'fulfilled').length, 1)
  assert.match(race.find(r => r.status === 'rejected').reason.message, /LINK_CARD_STALE/)
  const result = race.find(r => r.status === 'fulfilled').value
  const success = race[0].status === 'fulfilled' ? 0 : 1
  const hit = ids[success]
  const status = { owner: owner.id, room, key, epoch, confirmed: true, version: result.version }
  assert.deepEqual(await check(hit), status)
  assert.deepEqual(await check(hit, other), status)
  assert.equal((await check(hit, other, uuid())).confirmed, false)
  assert.deepEqual(await check(ids[1 - success]), { ...status, confirmed: false })
  await assert.rejects(check(hit, member), /LINK_CARD_OWNER/)
  await assert.rejects(check(hit, outside), /LINK_CARD_OWNER/)
  await load()
  assert.deepEqual(await check(hit), status)
  const current = await stored()
  assert.equal(current.persona, race[0].status === 'fulfilled' ? '人設乙' : '人設丙')
  assert.equal(current.busy_token, null)
  assert.deepEqual(current.group_role, before.group_role)
  assert.notEqual(result.version, saved.version)
  assert.deepEqual(result, { ...(await card()), shared: true, epoch })
  assert.deepEqual(await read(), { ...saved, version: result.version })
  assert.doesNotMatch(JSON.stringify(result), /人設|紙的觸感|文姐|搭檔|阿文/)
  const retired = await one(service, 'select public.warmth_link__away_post($1,$2,$3,$4,$5,$6,$7) v',
    room, owner.id, held.token, '舊人設回覆', q.id, held.seen, epoch)
  assert(retired.skip && !retired.msg)
  const next = await claim()
  assert(next.token && next.token !== held.token)
  assert.equal(next.style, profile.style)
  assert.equal(next.lines.at(-1).tie, '叫對方文姐')
  assert.equal(next.persona, current.persona)
  console.log('✓ Failure after the persona change rolls back. One concurrent winner, old reply retired. Next turn uses both changes')

  const single = await share(result.version, { style: '只保留語氣', ties: [] })
  assert.equal((await check(hit)).confirmed, false)
  assert.equal(await one(db, `select count(*)::int v from warmth_link_private.card_reviews
    where room_id=$1 and (refresh_id is not null or refresh_from is not null)`, room), 0)
  console.log('✓ Lost-reply lookup validates owner and both ids. A later change retires the receipt.')
  await assert.rejects(refresh(result.version), /LINK_CARD_STALE/)
  const kept = await refresh(single.version, { text: '畫'.repeat(1200) })
  assert.deepEqual((await read()).profile, single.profile)
  assert.equal((await stored()).persona.length, 1200)
  const cleared = await card('share', kept.version, '一般替換', false)
  assert.equal((await read()).shared, false)
  await assert.rejects(refresh(cleared.version), /LINK_CARD_STALE/)
  const tiesOnly = await share(cleared.version, { ...profile, style: '' })
  const again = await refresh(tiesOnly.version)
  assert.deepEqual((await read()).profile, tiesOnly.profile)
  await member.call('ai', room, false)
  await assert.rejects(refresh(again.version), /LINK_FORBIDDEN/)
  assert.equal((await stored()).group_role, null)
  const oldEpoch = epoch
  epoch = await consent()
  const renewed = await share((await card()).version)
  await assert.rejects(refresh(renewed.version, { stamp: oldEpoch }), /LINK_FORBIDDEN/)
  await member.call('guest_set', room, '阿澄', null, 'different')
  await assert.rejects(refresh(renewed.version), /LINK_FORBIDDEN/)
  assert.equal((await stored()).group_role, null)
  epoch = await consent()
  const last = await share((await card()).version, { style: '只談顏色', ties: [] })
  await card('stop')
  await assert.rejects(refresh(last.version), /LINK_FORBIDDEN/)
  assert.equal((await stored()).persona, '')
  assert.equal((await stored()).group_role, null)
  console.log('✓ Style only, ties only, ordinary replacement, revocation, reconsent, changed guest and withdrawal')
})

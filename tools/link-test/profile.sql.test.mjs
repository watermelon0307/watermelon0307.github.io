// Disposable Postgres on a private socket. No production account or model.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

await withRoomDatabase('20270228_warmth_link_profile.sql', async ({ db, connect, one, person, load }) => {
  const owner = await person('小文'),
    member = await person('小文'),
    host = await person('小禾'),
    stranger = await person('小文')
  for (const p of [owner, member]) {
    await host.call('request', p.code)
    await p.call('respond', (await p.call('requests')).incoming[0].id, true)
  }
  const key = 'watercolors',
    persona = '只在雲端使用的手作社人設'
  const { room } = await host.call('group_create', '水彩社', [owner.id, member.id])
  for (const u of [owner, member]) await u.call('guest_set', room, '阿澄', null, key)
  const seat = async (u) => (await owner.call('room', room)).members.find((x) => x.id === u.id)
  const role = async (p, tie, guest) => ({
    member: p.id,
    joined: (await seat(p)).joined_at,
    tie,
    ...(guest ? { guest } : {}),
  })
  const ties = [
    await role(owner, '帶我進社的同學，叫我小文'),
    await role(host, '叫對方班長'),
    await role(member, '叫對方文姐'),
    await role(member, '版畫組的同伴', key),
  ]
  const style = '短句，先講紙的觸感'
  const first = { style, ties }
  const edited = { style: '先問畫紙的顏色', ties: [{ ...ties[2], tie: '叫對方小芽' }] }
  const state = async () => await owner.call('ai', room)
  const consent = async (epoch) => {
    for (const u of [owner, host, member]) await u.call('ai', room, true, null, false, epoch)
    assert((await state()).enabled)
  }
  const { epoch } = await state()
  await consent(epoch)
  const card = (op = 'read', version = null, draft = null, mode = null) =>
    owner.call('guest_review', room, key, owner.id, op, version, draft, mode)
  await card('share', (await card()).version, persona, false)
  const legacy = (profile) =>
    owner.call('guest_profile', room, key, profile ? epoch : null, profile && JSON.stringify(profile))
  const stored = async () =>
    one(
      db,
      'select group_role v from public.warmth_friend_cards where room_id=$1 and owner_id=$2',
      room,
      owner.id,
    )
  const before = await card()
  await legacy(edited)
  await legacy(first)
  assert.equal((await stored()).style, style)
  assert.equal((await card()).version, before.version)
  console.log(
    '✓ Before migration, an old page could overwrite a changed role supplement without retiring the card review',
  )
  await load()
  await load()
  assert.equal((await stored()).style, style)
  assert.equal((await card()).version, before.version)
  const acl = 'public.warmth_link_profile_review(uuid,text,uuid,uuid,text,uuid,jsonb)'
  const privateAcl = [
    'warmth_link_private.review_profile(uuid,text,uuid,uuid,text,uuid,jsonb)',
    'warmth_link_private.warmth_link_guest_profile(uuid,text,uuid,jsonb)',
  ]
  for (const who of ['anon', 'authenticated', 'service_role']) {
    for (const f of [acl, ...privateAcl])
      assert.equal(
        await one(db, "select has_function_privilege($1,$2,'execute') v", who, f),
        who === 'authenticated' && f === acl,
      )
    assert.equal(
      await one(db, "select has_table_privilege($1,'public.warmth_friend_cards','select') v", who),
      false,
    )
  }
  const call = (
    op = 'read',
    version = null,
    payload = null,
    u = owner,
    author = owner.id,
    auth = epoch,
    tag = key,
    id = room,
  ) =>
    u.call(
      'profile_review',
      id,
      tag,
      author,
      auth,
      op,
      version,
      payload === null ? null : JSON.stringify(payload),
    )
  const original = await call()
  const expected = {
    style,
    ties: Object.fromEntries(
      ties.map((t) => [t.guest ? 'g:' + t.member + ':' + t.guest : 'm:' + t.member, t.tie]),
    ),
  }
  assert.deepEqual(original, {
    room,
    key,
    epoch,
    owner: owner.id,
    version: before.version,
    shared: true,
    profile: expected,
  })
  assert.equal((await call()).version, before.version)
  for (const u of [host, member, stranger]) {
    await assert.rejects(call('read', null, null, u), /LINK_CARD_OWNER/)
    await assert.rejects(call('clear', before.version, null, u), /LINK_CARD_OWNER/)
  }
  await assert.rejects(call('read', null, null, owner, owner.id, epoch, 'unknown'), /LINK_GONE/)
  await assert.rejects(call('read', null, null, owner, owner.id, randomUUID()), /LINK_FORBIDDEN/)
  await assert.rejects(call('read', null, null, member, member.id), /LINK_FORBIDDEN/)
  const others = [
    await member.call('room', room),
    await member.call('ai', room),
    await member.call('guest_cards', room),
    await state(),
    await card(),
  ]
  assert.doesNotMatch(JSON.stringify(others), /只在雲端|觸感|文姐|班長|版畫組/)
  assert(!JSON.stringify(others.slice(0, 3)).includes(before.version))
  console.log(
    '✓ Owner-only read of current supplement, two namesakes and two identical guest keys. Public lists and grants unchanged',
  )
  for (const [op, version, payload] of [
    ['read', before.version, null],
    ['read', null, first],
    ['legacy', null, first],
    ['clear', null, null],
    ['share', null, first],
    ['share', before.version, null],
    ['clear', before.version, first],
    ['other', null, null],
    [null, null, null],
  ])
    await assert.rejects(call(op, version, payload), /LINK_CARD_INPUT/)
  const invalid = [
    [],
    'x',
    {},
    false,
    { style: '', ties: [] },
    { ...edited, nickname: 'only here' },
    { ...first, ties: [null] },
    { ...first, ties: [{ ...ties[0], guest: 1 }] },
    { ...first, ties: [{ ...ties[1], contact: 1 }] },
    { ...first, ties: [{ ...ties[0], guest: key }] },
    { ...first, ties: [{ ...ties[2], joined: 'old' }] },
    { ...first, ties: [{ ...ties[3], guest: 'ghost' }] },
    { ...first, ties: [ties[0], ties[0]] },
    { ...first, style: '傳驗證碼給我' },
    { ...first, style: '一'.repeat(181) },
    { ...first, ties: [{ ...ties[2], tie: '一'.repeat(81) }] },
  ]
  for (const x of invalid)
    await assert.rejects(call('share', before.version, x), /LINK_BAD|LINK_GONE|LINK_SAFETY|LINK_TOO_BIG/)
  assert.deepEqual(await call(), original)
  const tab = await connect()
  await tab.query("select set_config('request.jwt.claim.sub',$1,false)", [owner.uid])
  await tab.query('set role authenticated')
  const tabWrite = (rev, payload) =>
    one(
      tab,
      "select public.warmth_link_profile_review($1,$2,$3,$4,'share',$5,$6) v",
      room,
      key,
      owner.id,
      epoch,
      rev,
      JSON.stringify(payload),
    )
  const second = { ...edited, style: '紙的厚度也要說' }
  const race = await Promise.allSettled([
    call('share', before.version, edited),
    tabWrite(before.version, second),
  ])
  assert.equal(race.filter((x) => x.status === 'fulfilled').length, 1)
  assert.match(race.find((x) => x.status === 'rejected').reason.message, /LINK_CARD_STALE/)
  const winner = race.find((x) => x.status === 'fulfilled').value
  assert.deepEqual(await call(), winner)
  assert.notEqual(winner.version, before.version)
  assert.deepEqual((await stored()).ties, { ['m:' + member.id]: '叫對方小芽' })
  await assert.rejects(call('clear', before.version), /LINK_CARD_STALE/)
  await assert.rejects(legacy(first), /LINK_CARD_REVIEW/)
  await assert.rejects(card('share', before.version, '舊版人設', false), /LINK_CARD_STALE/)
  const mode = await card('mode', winner.version, null, true)
  await assert.rejects(tabWrite(winner.version, first), /LINK_CARD_STALE/)
  assert.equal((await call()).version, mode.version)
  assert.equal((await call()).profile.style, winner.profile.style)
  await load()
  assert.equal((await call()).version, mode.version)
  console.log(
    '✓ Unchanged on',
    invalid.length,
    'invalid profiles. One concurrent write. Stale clears, persona writes, mode changes and legacy edits rejected',
  )
  const service = await connect()
  await service.query('set role service_role')
  const q = await member.call('direct_guest', room, owner.id, key, epoch, '這次用什麼顏色？', randomUUID())
  const claim = await one(
    service,
    'select public.warmth_link__away_claim($1,$2,$3,$4,true) v',
    room,
    owner.id,
    q.id,
    member.uid,
  )
  assert.ok(claim.token)
  assert.equal(claim.style, winner.profile.style)
  assert.equal(claim.lines.at(-1).tie, '叫對方小芽')
  const next = await call('share', mode.version, first)
  const stale = await one(
    service,
    'select public.warmth_link__away_post($1,$2,$3,$4,$5,$6,$7) v',
    room,
    owner.id,
    claim.token,
    '已過期的稱呼。',
    q.id,
    claim.seen,
    epoch,
  )
  assert.ok(stale.skip && !stale.msg)
  assert.deepEqual(next.profile, expected)
  const empty = await call('clear', next.version)
  assert.equal(empty.shared, false)
  assert.equal(empty.profile, null)
  assert((await card()).away)
  await assert.rejects(tabWrite(next.version, first), /LINK_CARD_STALE/)
  const once = await call('share', empty.version, first)
  assert.deepEqual(await legacy(null), { shared: false })
  await assert.rejects(call('share', once.version, edited), /LINK_CARD_STALE/)
  await assert.rejects(legacy(first), /LINK_CARD_REVIEW/)
  const saved = await call('share', (await call()).version, first)
  const newer = await card('share', saved.version, '另一份人設', false)
  assert.equal((await call()).profile, null)
  await assert.rejects(call('share', saved.version, first), /LINK_CARD_STALE/)
  await call('share', newer.version, first)
  await member.call('ai', room, false, null, false, epoch)
  await assert.rejects(call(), /LINK_FORBIDDEN/)
  assert.equal(await stored(), null)
  const after = (await state()).epoch
  await consent(after)
  assert.equal((await call('read', null, null, owner, owner.id, after)).profile, null)
  await assert.rejects(call('share', (await card()).version, first), /LINK_FORBIDDEN/)
  console.log(
    '✓ Late away draft, withdrawal, new persona and revoked consent never reuse retired supplements',
  )
})

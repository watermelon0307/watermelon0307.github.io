// Compare a prior deployed group workload to the new rule on a private
// socket. Question and answer IDs come from real authenticated group RPCs.
import assert from 'node:assert/strict'
import { randomUUID as id } from 'node:crypto'
import { withRoomDatabase } from './rooms-postgres.mjs'

const file = '20270226_warmth_link_parallel.sql'
await withRoomDatabase(file, async ({ db, person, one, load, connect }) => {
  const host = await person('小文'),
    a = await person('小文'),
    b = await person('小文')
  const key = 'g-book',
    name = '阿澄'
  for (const u of [a, b]) {
    await host.call('request', u.code)
    const req = await u.call('requests')
    await u.call('respond', req.incoming[0].id, true)
  }
  async function roomFor(label) {
    const { room } = await host.call('group_create', label, [a.id, b.id])
    for (const u of [a, b]) await u.call('guest_set', room, name, null, key)
    const { epoch } = await host.call('ai', room)
    for (const u of [host, a, b]) await u.call('ai', room, true, null, false, epoch)
    const invite = (guest, text, who = host) =>
      who.call('direct_guest', room, guest.id, key, epoch, text, id())
    const begin = (guest, q) => guest.call('begin_turn', room, key, epoch, q.id, q.id)
    const spoken = (guest, q, ctx, body, client = id(), stamp = ctx.stamp) =>
      guest.call('send_checked', room, key, body, epoch, q.id, q.id, ctx.lines.at(-1).id, client, stamp)
    const msgs = () =>
      one(
        db,
        "select coalesce(jsonb_agg(meta->'answered' order by id),'[]') as v from public.warmth_link_messages where room_id=$1 and kind='bot'",
        room,
      )
    return { room, epoch, invite, begin, spoken, msgs }
  }
  const x = await roomFor('同名手作社')
  const q1 = await x.invite(a, '甲組要帶什麼？'),
    held1 = await x.begin(a, q1)
  const q2 = await x.invite(b, '乙組要帶什麼？'),
    held2 = await x.begin(b, q2)
  const ask1 = () => x.spoken(a, q1, held1, '我會帶幾張色紙。')
  const ask2 = () => x.spoken(b, q2, held2, '我帶一把剪刀。')
  assert.ok(held1.claimed && held2.claimed)
  assert.deepEqual(await ask1(), { stale: true })
  const receipt = await ask2()
  assert.equal(receipt.meta.answered, q2.id)
  assert.deepEqual(await ask1(), { stale: true })
  assert.deepEqual(await x.msgs(), [q2.id])
  console.log(
    '✓ Baseline reproduced: 2 current invitations, 2 valid claims, 1 posted reply (other turn alone invalidated A)',
  )
  await load()
  await load()
  assert.deepEqual(await x.msgs(), [q2.id])
  // Never retroactively bind a pre-migration draft to a question.
  assert.deepEqual(await ask1(), { stale: true })
  for (const first of ['A', 'B', 'parallel']) {
    const s = await roomFor('兩場點名' + first)
    const qa = await s.invite(a, '甲組要帶什麼？'),
      ra = await s.begin(a, qa)
    const qb = await s.invite(b, '乙組要帶什麼？'),
      rb = await s.begin(b, qb)
    assert.ok(ra.claimed && rb.claimed)
    assert.deepEqual(await s.begin(a, qa), { skip: true })
    const ca = id(),
      cb = id()
    const sayA = () => s.spoken(a, qa, ra, '我會帶幾張色紙。', ca)
    const sayB = () => s.spoken(b, qb, rb, '我帶一把剪刀。', cb)
    let ma, mb
    if (first === 'parallel') [ma, mb] = await Promise.all([sayA(), sayB()])
    else if (first === 'A') {
      ma = await sayA()
      mb = await sayB()
    } else {
      mb = await sayB()
      assert.deepEqual(await s.begin(a, qa), { skip: true })
      ma = await sayA()
    }
    assert.equal(ma.meta.answered, qa.id)
    assert.equal(mb.meta.answered, qb.id)
    assert.equal(ma.sender, a.id)
    assert.equal(mb.sender, b.id)
    assert.equal((await sayA()).id, ma.id)
    assert.equal((await sayB()).id, mb.id)
    assert.deepEqual((await s.msgs()).sort(), [qa.id, qb.id].sort())
    console.log('✓', first, '2 invitations, 2 current answers, duplicate claims and retries suppressed')
  }
  const service = await connect()
  await service.query('set role service_role')
  for (const earlier of ['foreground', 'away']) {
    const group = await roomFor('前景與代答' + earlier)
    const { room, epoch } = group
    await b.call('guest_card', room, key, '手作社社員', true)
    const qa = await group.invite(a, '甲組來幾位？', b)
    const hold = await group.begin(a, qa)
    const qb = await group.invite(b, '乙組帶了什麼？', a)
    const claim = await one(
      service,
      'select public.warmth_link__away_claim($1,$2,$3,$4,true) as v',
      room,
      b.id,
      qb.id,
      a.uid,
    )
    assert.ok(claim.token)
    assert.equal(claim.lines.at(-2).to_me, false)
    assert.equal(claim.lines.at(-1).to_me, true)
    assert.deepEqual(await group.begin(b, qb), { skip: true })
    const away = () =>
      one(
        service,
        'select public.warmth_link__away_post($1,$2,$3,$4,$5,$6,$7) as v',
        room,
        b.id,
        claim.token,
        '我帶了紙船。',
        qb.id,
        claim.seen,
        epoch,
      )
    const active = () => group.spoken(a, qa, hold, '兩位。')
    if (earlier === 'foreground') {
      assert.equal((await active()).meta.answered, qa.id)
      assert.equal((await away()).msg.meta.answered, qb.id)
    } else {
      assert.equal((await away()).msg.meta.answered, qb.id)
      assert.equal((await active()).meta.answered, qa.id)
    }
    assert.ok((await away()).skip)
    assert.deepEqual((await group.msgs()).sort(), [qa.id, qb.id].sort())
  }
  console.log('✓ One foreground and one opted-in away guest, both post orders and duplicate suppression')
  // A claim can survive only while its exact question is still visible
  // inside the current 20-line consent window. Older data stays private.
  const bound = await roomFor('視窗邊界')
  const first = await bound.invite(a, '第 1 題')
  const turn = await bound.begin(a, first)
  assert.equal(turn.claimed, true)
  for (let i = 0; i < 20; i++) await bound.invite(b, '另一段 ' + i)
  assert.deepEqual(await bound.spoken(a, first, turn, '逾時草稿'), { stale: true })
  assert.deepEqual(await bound.begin(a, first), { skip: true })
  assert.deepEqual(await bound.msgs(), [])
  console.log('✓ Origin dropped from the visible 20 rows cannot be claimed or answered')
  const handler = 'warmth_link_private.parallel_head(uuid,uuid,bigint,bigint,bigint)'
  for (const role of ['authenticated', 'anon', 'service_role']) {
    assert.equal(await one(db, "select has_function_privilege($1,$2,'execute') as v", role, handler), false)
    assert.equal(
      await one(
        db,
        "select has_table_privilege($1,'warmth_link_private.foreground_turns','select') as v",
        role,
      ),
      false,
    )
    for (const rpc of [
      'warmth_link_begin_turn(uuid,text,uuid,bigint,bigint)',
      'warmth_link_send_checked(uuid,text,text,uuid,bigint,bigint,bigint,text,text)',
    ]) {
      assert.equal(
        await one(db, "select has_function_privilege($1,$2,'execute') as v", role, 'public.' + rpc),
        role === 'authenticated',
      )
    }
  }
  console.log('✓ No new reservations or helper access from callers, old authenticated RPC grants intact')
  for (const which of [
    'ordinary',
    'mixed',
    'no-claim',
    'edited',
    'same',
    'noise',
    'recall',
    'expired',
    'withdraw',
    'bad-stamp',
    'retry',
    'side-recall',
    'replace',
    'blocked',
    'cutoff',
  ]) {
    const s = await roomFor('保護' + which)
    const { room, epoch } = s
    const text = (u, body) => u.call('send', room, 'text', body, {}, id())
    const q = which === 'ordinary' ? await text(b, '阿澄，帶色紙嗎？') : await s.invite(a, '帶色紙嗎？', b)
    const hold = which === 'no-claim' ? await a.call('ai', room, null, null, true) : await s.begin(a, q)
    const extra = await s.invite(b, '帶剪刀嗎？', a)
    const reply = () =>
      s.spoken(a, q, hold, '我來帶色紙。', id(), which === 'bad-stamp' ? '0'.repeat(64) : hold.stamp)
    if (which === 'mixed') {
      await text(b, '等一下')
      await s.invite(b, '是下週嗎？', a)
    }
    if (which === 'edited') await b.call('manage', q.id, 'edit', '改到下週了。')
    if (which === 'recall') await b.call('recall', q.id)
    if (which === 'same') await s.invite(a, '更正一下', b)
    if (which === 'noise')
      await b.call('send', room, 'bot', '這是一般回覆', { epoch, answered: extra.id }, id())
    if (which === 'side-recall') {
      const c = await s.begin(b, extra)
      await s.spoken(b, extra, c, '會帶。')
      await a.call('recall', extra.id)
    }
    if (which === 'expired')
      await db.query(
        "update warmth_link_private.foreground_turns set expires_at=now()-interval '1 second' where room_id=$1",
        [room],
      )
    if (which === 'cutoff')
      await db.query(
        'update public.warmth_link_members set cleared_before_id=$2 where room_id=$1 and user_id=$3',
        [room, q.id, host.id],
      )
    if (which === 'replace') await a.call('guest_remove', room)
    if (which === 'withdraw') await host.call('ai', room, false, null, false, epoch)
    if (which === 'blocked')
      await db.query('insert into public.warmth_link_blocks(user_id,blocked_id) values ($1,$2)', [
        b.id,
        host.id,
      ])
    if (which === 'retry')
      await db.query('update public.warmth_link_guests set last_at=now() where room_id=$1 and owner_id=$2', [
        room,
        a.id,
      ])
    const before = await s.msgs()
    if (['withdraw', 'blocked', 'replace'].includes(which)) await assert.rejects(reply(), /LINK_FORBIDDEN/)
    else if (which === 'retry') {
      const { retryMs } = await reply()
      assert.ok(retryMs > 0 && retryMs <= 6020)
    } else assert.deepEqual(await reply(), { stale: true }, which)
    assert.deepEqual(await s.msgs(), before)
    if (which === 'blocked')
      await db.query('delete from public.warmth_link_blocks where user_id=$1 and blocked_id=$2', [
        b.id,
        host.id,
      ])
  }
  console.log(
    '✓ 15 non-parallel or superseded replies stay blocked, including revoked consent, wrong stamp, recalled source and cooldown',
  )
})

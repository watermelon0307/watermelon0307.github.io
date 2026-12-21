// PostgreSQL on an ephemeral private socket. No model, payment or network.
import assert from 'node:assert/strict'
import { randomUUID as id } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { withPostgres } from '../relay-test/postgres-fixture.mjs'

const file = '20270225_warmth_link_correction.sql'
await withPostgres([], async (db, connect) => {
  const dir = new URL('../../supabase/migrations/', import.meta.url)
  const load = async (url) => db.query(await readFile(url, 'utf8'))
  await load(new URL('stub-auth.sql', import.meta.url))
  for (const item of (await readdir(dir)).sort())
    if (item < file && /^\d+_warmth_(link|friends)(_[a-z_]+)?\.sql$/.test(item))
      await load(new URL(item, dir))
  const one = async (c, sql, ...args) => (await c.query(sql, args)).rows[0].v
  async function person(name) {
    const uid = id(),
      c = await connect()
    await db.query('insert into auth.users(id,email) values ($1,$2)', [uid, uid + '@test.invalid'])
    await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid])
    await c.query('set role authenticated')
    const call = (method, ...args) => {
      assert.match(method, /^[a-z_]+$/)
      return one(
        c,
        'select public.warmth_link_' + method + '(' + args.map((_, i) => '$' + (i + 1)).join(',') + ') as v',
        ...args,
      )
    }
    return { ...(await call('hello', name)), call }
  }
  const h = await person('小禾'),
    a = await person('小禾'),
    b = await person('小禾'),
    outside = await person('外人')
  for (const u of [a, b]) {
    await h.call('request', u.code)
    await u.call('respond', (await u.call('requests')).incoming[0].id, true)
  }
  const { room } = await h.call('group_create', '手作社', [a.id, b.id])
  const second = (await h.call('group_create', '另一群', [a.id])).room
  const key = 'same-key',
    name = '晨光'
  const invite = (u) => u.call('guest_set', room, name, null, key)
  await invite(a)
  await invite(b)
  const consent = async () => {
    const { epoch } = await h.call('ai', room)
    for (const u of [h, a, b]) await u.call('ai', room, true, null, false, epoch)
    assert.equal((await a.call('ai', room)).enabled, true)
    return epoch
  }
  let epoch = await consent()
  const q = await b.call('direct_guest', room, a.id, key, epoch, '原問題', id())
  const claimed = await a.call('begin_turn', room, key, epoch, q.id, q.id)
  assert.ok(claimed.claimed)
  const answer = await a.call(
    'send_checked',
    room,
    key,
    '原回覆',
    epoch,
    q.id,
    q.id,
    q.id,
    id(),
    claimed.stamp,
  )
  assert.equal(answer.meta.answered, q.id)
  const plain = await b.call('send', room, 'bot', '一般回覆', { epoch, answered: q.id }, id())
  assert.equal(plain.meta.answered, undefined)
  const read = (u = a, m = answer, k = key, e = epoch, r = room) => u.call('correction', r, e, m.id, k)
  const measure = () =>
    one(
      db,
      `select jsonb_build_array(
    (select jsonb_agg(to_jsonb(m) order by id) from public.warmth_link_messages m where room_id=$1),
    (select jsonb_agg(to_jsonb(g) order by owner_id) from public.warmth_link_guests g where room_id=$1),
    (select jsonb_agg(to_jsonb(c) order by owner_id) from public.warmth_friend_cards c where room_id=$1),
    (select to_jsonb(r) from public.warmth_link_rooms r where id=$1)
  ) as v`,
      room,
    )
  const original = await measure()
  await load(new URL(file, dir))
  await load(new URL(file, dir))
  for (const role of ['anon', 'authenticated', 'service_role'])
    assert.equal(
      await one(
        db,
        "select has_function_privilege($1,'public.warmth_link_correction(uuid,uuid,bigint,text)','execute') as v",
        role,
      ),
      role === 'authenticated',
    )
  const seen = await read()
  assert.deepEqual(Object.keys(seen).sort(), ['asker', 'epoch', 'guests', 'id', 'members', 'owner', 'room'])
  assert.equal(seen.asker, b.id)
  assert.equal(seen.owner, a.id)
  assert.equal(seen.epoch, epoch)
  assert.deepEqual(
    seen.members.map((m) => m.id),
    (await a.call('room', room)).members.map((m) => m.id),
  )
  assert.deepEqual(
    seen.guests.map((g) => g.mine),
    [true, false],
  )
  assert.equal(seen.members.filter((m) => m.me).length, 1)
  assert.equal((await read(b, plain)).asker, null)
  assert(
    !/原問題|原回覆|一般回覆|avatar|remark|code|persona|body|card|profile|book|client_id/u.test(
      JSON.stringify(seen),
    ),
  )
  for (const bad of [
    [b],
    [h],
    [outside],
    [a, q],
    [a, plain],
    [a, answer, 'other'],
    [a, answer, key, id()],
    [a, answer, key, epoch, second],
    [a, { id: null }],
    [a, { id: 0 }],
  ])
    await assert.rejects(read(...bad), /LINK_(GONE|FORBIDDEN)/)
  assert.deepEqual(await measure(), original)
  console.log(
    '✓ Explicit sender, same-name invitations, no text or profile leakage, grants and read-only migration',
  )
  await b.call('recall', q.id)
  assert.equal((await read()).asker, null)
  await h.call('ai', room, false, null, false, epoch)
  await assert.rejects(read(), /LINK_GONE/)
  epoch = await consent()
  await assert.rejects(read(), /LINK_GONE/)
  await a.call('guest_remove', room)
  await invite(a)
  epoch = await consent()
  await assert.rejects(read(), /LINK_GONE/)
  const fresh = await a.call('send', room, 'bot', '新的回覆', { epoch }, id())
  assert.equal((await read(a, fresh)).asker, null)
  await db.query(
    'update public.warmth_link_members set cleared_before_id=$1 where user_id=$2 and room_id=$3',
    [fresh.id, h.id, room],
  )
  await assert.rejects(read(a, fresh), /LINK_GONE/)
  await db.query(
    'update public.warmth_link_members set cleared_before_id=0 where user_id=$1 and room_id=$2',
    [h.id, room],
  )
  await db.query('insert into public.warmth_link_blocks(user_id,blocked_id) values ($1,$2)', [b.id, h.id])
  await assert.rejects(read(a, fresh), /LINK_GONE/)
  await db.query('delete from public.warmth_link_blocks where user_id=$1 and blocked_id=$2', [b.id, h.id])
  assert.equal((await read(a, fresh)).owner, a.id)
  await db.query('update public.warmth_link_messages set recalled_at=now() where id=$1', [fresh.id])
  await assert.rejects(read(a, fresh), /LINK_GONE/)
  console.log('✓ Recall, cutoff, re-consent, re-invite, clear and block close stale corrections')
})

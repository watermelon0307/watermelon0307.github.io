// Private PostgreSQL socket only. No HTTP, external accounts or model calls.
import { strict as assert } from 'node:assert'
import { randomUUID as uuid } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { withPostgres } from '../relay-test/postgres-fixture.mjs'

const migrations = ['20270104_warmth_link', '20270109_warmth_friends']
const migration = '20270224_warmth_link_plans'
await withPostgres([], async (db, connect) => {
  await db.query(await readFile(new URL('./stub-auth.sql', import.meta.url), 'utf8'))
  const apply = async (name) =>
    db.query(await readFile(new URL('../../supabase/migrations/' + name + '.sql', import.meta.url), 'utf8'))
  for (const item of migrations) await apply(item)
  const query = async (c, sql, ...values) => (await c.query(sql, values)).rows[0]?.v
  const read = (sql, ...values) => query(db, sql, ...values)
  const session = async (uid) => {
    const c = await connect()
    await c.query('set role authenticated')
    await c.query("select set_config('request.jwt.claim.sub',$1,false)", [uid])
    const call = (name, ...args) => {
      assert.match(name, /^[a-z_]+$/)
      return query(
        c,
        'select public.warmth_link_' + name + '(' + args.map((_, i) => '$' + (i + 1)).join(',') + ') as v',
        ...args,
      )
    }
    return { c, call, plans: (room, op = 'list', args = {}) => call('plans', room, op, args) }
  }
  const join = async (name) => {
    const uid = uuid()
    await db.query('insert into auth.users(id,email) values($1,$2)', [uid, uid + '@fixture.invalid'])
    const s = await session(uid)
    const me = await s.call('hello', name)
    assert.ok(me.id && me.code)
    return { ...s, uid, ...me }
  }
  const friend = async (a, b) => {
    await a.call('request', b.code)
    const r = await b.call('requests')
    await b.call('respond', r.incoming[0].id, true)
  }
  const host = await join('社長'),
    a = await join('阿岑'),
    b = await join('阿岑'),
    later = await join('後來'),
    guest = await join('旁觀')
  for (const p of [a, b, later]) await friend(host, p)
  const { room } = await host.call('group_create', '小小手作社', [a.id, b.id])
  const other = (await host.call('group_create', '另一個社團', [a.id])).room
  const messages = () =>
    read('select count(*)::int as v from public.warmth_link_messages where room_id=$1', room)
  const before = await messages()
  await apply(migration)
  await apply(migration)
  const counts = (u) => u.plans(room, 'counts')
  assert.deepEqual(await counts(host), { room, total: 0, pending: 0 })
  const initial = await host.plans(room)
  assert.equal(initial.audience, 3)
  assert.deepEqual(initial.items, [])
  const base = Math.ceil((initial.now + 3600000) / 300000) * 300000
  const starts = [base, base + 86400000, base + 2 * 86400000]
  const draft = {
    id: uuid(),
    title: '紙船讀書會',
    starts,
    minutes: 60,
    audienceVersion: initial.audienceVersion,
  }
  const created = await host.plans(room, 'create', draft)
  assert.equal(created.changed, true)
  const first = created.items[0],
    id = first.id
  assert.ok(first.mine && first.canCancel)
  assert.deepEqual(first.starts, starts)
  assert.equal(first.choices, null)
  assert.deepEqual(await counts(a), { room, total: 1, pending: 1 })
  assert.equal(first.responses, 0)
  assert.deepEqual(first.counts, [0, 0, 0])
  assert.equal(await messages(), before)
  console.log('✓ Applied twice over a populated room. A plan has no chat or model input side effects.')

  const view = async (u = host, r = room, which = id) => (await u.plans(r)).items.find((e) => e.id === which)
  const vote = (u, choices, rev = 0, which = id) => u.plans(room, 'vote', { id: which, vote: rev, choices })
  const expect = async (task, code) => assert.rejects(task, new RegExp(code))
  for (const role of ['anon', 'authenticated', 'service_role']) {
    for (const table of ['warmth_group_plans', 'warmth_group_plan_seats']) {
      for (const privilege of ['select', 'insert', 'update', 'delete'])
        assert.equal(await read('select has_table_privilege($1,$2,$3) as v', role, table, privilege), false)
    }
    for (const rpc of [
      'warmth_link__plan_view(warmth_group_plans,uuid,uuid)',
      'warmth_link__plan_pair(uuid,uuid)',
      'warmth_link_plans(uuid,text,jsonb)',
    ])
      assert.equal(
        await read("select has_function_privilege($1,$2,'EXECUTE') as v", role, rpc),
        role === 'authenticated' && rpc.startsWith('warmth_link_plans'),
      )
  }
  assert.equal((await host.plans(room, 'create', draft)).changed, false)
  assert.equal((await host.plans(room)).items.length, 1)
  await expect(host.plans(room, 'create', { ...draft, title: '不同活動' }), 'LINK_STALE')
  await expect(host.plans(room, 'list', { pid: b.id }), 'LINK_BAD')
  await expect(counts(guest), 'LINK_FORBIDDEN')
  await expect(guest.plans(room), 'LINK_FORBIDDEN')
  await expect(vote(guest, [1]), 'LINK_FORBIDDEN')
  await expect(a.plans(other, 'vote', { id, vote: 0, choices: [1] }), 'LINK_FORBIDDEN')
  const direct = await host.call('direct', a.id)
  assert.ok(direct.room)
  await expect(a.plans(direct.room), 'LINK_FORBIDDEN')
  for (const malformed of [
    { title: '  ' },
    { title: '\u00a0\u202f' },
    { title: '字'.repeat(41) },
    { title: '小組\n時間' },
    { title: '活動\u202e' },
    { id: 'abc' },
    { minutes: '30' },
    { minutes: 61 },
    { starts: 'tomorrow' },
    { starts: [] },
    { starts: [base] },
    { starts: [base, base] },
    { starts: [base, base - 300000] },
    { starts: [base, base + 2] },
    { starts: [1000000000000, base] },
    { starts: [base, base + 7776000000] },
    {
      starts: [
        base,
        base + 300000,
        base + 600000,
        base + 900000,
        base + 1200000,
        base + 1500000,
        base + 1800000,
      ],
    },
    { starts: [String(base), base + 300000] },
    { starts: [null, base] },
    { starts: [base, []] },
    { organizer: a.id },
    { chosen: 2 },
    { votes: [1] },
    { roles: [b.id] },
    { privateCalendar: 'local-only' },
  ])
    await expect(host.plans(room, 'create', { ...draft, id: uuid(), ...malformed }), 'LINK_BAD')
  await expect(host.plans(room, 'create', { ...draft, id: uuid(), audienceVersion: 'stale' }), 'LINK_STALE')
  for (const bad of [[1, 1], [0], [4], [2.3], ['2'], [null], [true], null, {}, '1'])
    await expect(vote(a, bad), 'LINK_BAD')
  await expect(a.plans(room, 'vote', { id, vote: 0, choices: [2], pid: b.id }), 'LINK_BAD')
  await expect(a.plans(room, 'vote', { id, choices: [2] }), 'LINK_BAD')
  await expect(a.plans(room, 'confirm', { id, version: first.version, slot: 2 }), 'LINK_FORBIDDEN')
  await expect(a.plans(room, 'cancel', { id, version: first.version }), 'LINK_FORBIDDEN')
  await expect(host.plans(room, 'confirm', { id, version: first.version, slot: 2 }), 'LINK_BAD')
  assert.deepEqual(await view(), first)
  console.log(
    '✓ Group-only, member-only, no table or helper access, strict title, input, slot and author checks.',
  )
  const pulse = async (u) =>
    read("select rev::text||':'||topic as v from public.warmth_friend_pulse where pid=$1", u.id)
  assert.match(await pulse(a), /:plans$/)
  const oldPulse = await pulse(later)
  const versions = await Promise.all([vote(a, [3, 1]), vote(b, [2, 3])])
  assert.ok(versions.every((x) => x.changed))
  const own = await view(a),
    shared = await view()
  assert.equal(own.vote, 1)
  assert.deepEqual(own.choices, [1, 3])
  assert.deepEqual(shared.counts, [1, 1, 2])
  assert.equal(shared.choices, null)
  assert.equal(shared.responses, 2)
  assert.equal(shared.version, own.version)
  assert.notEqual(shared.version, first.version)
  assert.equal(await pulse(later), oldPulse)
  for (const who of [a, b, host]) {
    const raw = JSON.stringify(await who.plans(room))
    for (const hidden of [a.uid, b.uid, host.uid, a.id, b.id, host.id, a.code, b.code, '阿岑', '私人'])
      assert.ok(!raw.includes(hidden))
  }
  const nowPulse = await pulse(a)
  assert.equal((await vote(a, [1, 3])).changed, false)
  assert.equal(await pulse(a), nowPulse)
  await expect(host.plans(room, 'confirm', { id, version: first.version, slot: 3 }), 'LINK_STALE')
  const two = await session(a.uid)
  const duel = await Promise.allSettled([vote(a, [2], 1), vote(two, [1, 2], 1)])
  assert.equal(duel.filter((x) => x.status === 'fulfilled').length, 1)
  assert.match(duel.find((x) => x.status === 'rejected').reason.message, /LINK_STALE/)
  const v2 = await view(a)
  assert.equal(v2.vote, 2)
  const declined = (await vote(a, [], 2)).items[0]
  assert.deepEqual(declined.choices, [])
  assert.equal(declined.responses, 2)
  const clear = await a.plans(room, 'withdraw', { id, vote: 3 })
  assert.equal(clear.items[0].choices, null)
  assert.equal(clear.items[0].responses, 1)
  assert.equal((await a.plans(room, 'withdraw', { id, vote: 3 })).changed, false)
  await expect(vote(a, [1], 0), 'LINK_STALE')
  await vote(a, [1, 3], 4)
  assert.deepEqual(await counts(a), { room, total: 1, pending: 0 })
  await apply(migration)
  assert.deepEqual((await view(a)).choices, [1, 3])
  console.log(
    '✓ Concurrent ballots, two devices of one voter, decline vs withdraw, receipt replay, migration over live votes and no identities.',
  )
  const invite = await host.plans(room)
  await host.call('invite', room, [later.id])
  assert.equal(await view(later), undefined)
  assert.deepEqual(await counts(later), { room, total: 0, pending: 0 })
  await expect(vote(later, [1]), 'LINK_FORBIDDEN')
  await expect(
    host.plans(room, 'create', { ...draft, id: uuid(), audienceVersion: invite.audienceVersion }),
    'LINK_STALE',
  )
  await b.call('leave', room)
  await expect(b.plans(room), 'LINK_FORBIDDEN')
  assert.deepEqual((await view()).counts, [1, 0, 1])
  await host.call('invite', room, [b.id])
  assert.equal(await view(b), undefined)
  await expect(vote(b, [2], 1), 'LINK_FORBIDDEN')
  assert.deepEqual((await view()).counts, [1, 0, 1])
  await a.call('preferences', host.id, { invites: false })
  assert.equal(await view(a), undefined)
  assert.equal((await view()).responses, 0)
  assert.deepEqual(await counts(a), { room, total: 0, pending: 0 })
  await expect(vote(a, [1], 5), 'LINK_FORBIDDEN')
  const otherDraft = { ...draft, id: uuid(), audienceVersion: (await host.plans(room)).audienceVersion }
  await host.plans(room, 'create', otherDraft)
  assert.equal(await view(a, room, otherDraft.id), undefined)
  await a.call('preferences', host.id, { invites: true })
  assert.equal(await view(a, room, otherDraft.id), undefined)
  const beforeBlock = await view()
  await b.call('block', host.id)
  assert.equal(await view(b, room, otherDraft.id), undefined)
  assert.equal((await view(host, room, otherDraft.id)).audience, 2)
  assert.equal((await view()).version, beforeBlock.version)
  console.log(
    '✓ A newcomer, rejoining member, blocked account or person declining invitations cannot see a prior invitation.',
  )
  const final = await view()
  const locked = await Promise.allSettled(
    [1, 3].map((slot) => host.plans(room, 'confirm', { id, slot, version: final.version })),
  )
  assert.equal(locked.filter((x) => x.status === 'fulfilled').length, 1)
  const confirmed = await view()
  assert.equal(confirmed.chosen, 1)
  assert.equal(confirmed.ends, starts[0] + 60 * 60000)
  assert.equal((await host.plans(room, 'confirm', { id, slot: 1, version: final.version })).changed, false)
  await expect(host.plans(room, 'confirm', { id, slot: 3, version: confirmed.version }), 'LINK_GONE')
  await expect(vote(a, [2], 5), 'LINK_GONE')
  const withdrawal = await a.plans(room, 'withdraw', { id, vote: 5 })
  assert.equal(withdrawal.changed, true)
  assert.deepEqual(await counts(a), { room, total: 1, pending: 0 })
  assert.equal((await view()).chosen, 1)
  await expect(host.plans(room, 'cancel', { id, version: confirmed.version }), 'LINK_STALE')
  const cancel = { id, version: (await view()).version }
  assert.equal((await host.plans(room, 'cancel', cancel)).changed, true)
  assert.equal((await host.plans(room, 'cancel', cancel)).changed, false)
  assert.equal(await view(), undefined)
  await expect(host.plans(room, 'create', draft), 'LINK_STALE')
  await expect(vote(a, [1], 6), 'LINK_GONE')
  const made = { ...draft, id: uuid(), audienceVersion: (await a.plans(room)).audienceVersion }
  await a.plans(room, 'create', made)
  const byMember = await view(host, room, made.id)
  assert.ok(!byMember.mine && byMember.canCancel)
  await expect(
    host.plans(room, 'confirm', { id: made.id, slot: 1, version: byMember.version }),
    'LINK_FORBIDDEN',
  )
  await host.plans(room, 'cancel', { id: made.id, version: byMember.version })
  assert.equal(await view(a, room, made.id), undefined)
  console.log(
    '✓ Exactly one confirmation, organizer vs group owner, late vote denied, withdrawal after confirmation, idempotent cancellation.',
  )
  const last = { ...draft, id: uuid(), audienceVersion: (await a.plans(room)).audienceVersion }
  await a.plans(room, 'create', last)
  await db.query('update public.warmth_group_plans set starts[1]=$1 where id=$2', [
    initial.now - 300000,
    last.id,
  ])
  await expect(vote(host, [2], 0, last.id), 'LINK_GONE')
  await a.call('leave', room)
  assert.equal(await view(host, room, last.id), undefined)
  assert.equal(
    await read('select count(*)::int as v from public.warmth_group_plan_seats where plan_id=$1', last.id),
    0,
  )
  console.log('✓ Server deadline and creator exit apply to the whole room.')
  const fresh = () => host.plans(room)
  const launch = async () => {
    const call = { ...draft, id: uuid(), audienceVersion: (await fresh()).audienceVersion }
    await host.plans(room, 'create', call)
    return call.id
  }
  let board = await fresh()
  const capacity = 4 - board.items.filter((p) => p.mine && !p.chosen).length
  for (let i = 0; i < capacity; i++) await launch()
  await expect(launch(), 'LINK_LIMIT')
  board = await fresh()
  const entry = board.items.find((p) => p.mine && !p.chosen)
  const count = async (key) =>
    read('select count(*)::int as v from public.warmth_link_rate where user_id=$1 and what=$2', host.id, key)
  for (let i = await count('plans_vote'); i < 30; i++) {
    const previous = await view(host, room, entry.id)
    const choices = previous.choices?.[0] === 2 ? [1] : [2]
    await vote(host, choices, previous.vote, entry.id)
    await vote(host, choices, previous.vote, entry.id)
  }
  const limited = await view(host, room, entry.id)
  await expect(vote(host, [], limited.vote, entry.id), 'LINK_RATE')
  assert.equal(await count('plans_vote'), 30)
  assert.deepEqual((await view(host, room, entry.id)).choices, limited.choices)
  console.log(
    '✓ Four open polls per organizer. Replay costs no extra change, rate denial leaves votes intact.',
  )
})

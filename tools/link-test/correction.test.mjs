import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID as uuid, createHash } from 'node:crypto'
import { open } from '../../os/link-correction.mjs'

function fixture() {
  const source = { room: uuid(), owner: uuid(), epoch: uuid(), id: 37, key: 'twins', character: 'river' }
  const { room, owner, epoch, id, key } = source
  const asker = uuid()
  const members = [
    { id: owner, me: true, joined: '1', label: '甲' },
    { id: asker, joined: '2', label: '甲（成員2）' },
  ]
  for (const p of members) p.key = 'member:' + p.id + ':' + p.joined
  const bot = {
    id: key,
    owner: asker,
    joined: '2',
    label: '小禾',
    bot: true,
    key: 'guest:' + members[1].key + ':' + key,
  }
  const profile = {
    wpm: 70,
    style: '簡短',
    ties: {
      [members[0].key]: '邀請人',
      [members[1].key]: '班長',
      [bot.key]: '同事',
      'member:retained:0': '已離開的成員',
    },
  }
  const g = { owner, key, mine: true, name: '小禾' }
  const x = {
    now: 42,
    current: true,
    write: true,
    updates: 0,
    queries: [],
    seat: { name: g.name, profile },
    info: { room, owner, epoch, id, asker, members, guests: [g, { ...g, owner: asker, mine: false }] },
  }
  const client = open({
    seat: () => structuredClone(x.seat),
    read: async (args) => {
      x.queries.push(args)
      await x.wait?.()
      if (x.error) throw Object.assign(Error('private detail'), { code: x.error })
      return structuredClone(x.info)
    },
    current: () => x.current,
    writable: () => x.write,
    clock: () => x.now,
    uuid,
    hash: (s) => createHash('sha256').update(s).digest('hex'),
    peers: (info) => info.members.concat(bot),
    replace: (d, prev, next) => {
      assert.deepEqual(d, source)
      assert.deepEqual(prev, x.seat)
      if (x.noSpace) return false
      x.updates++
      x.seat.profile = next
      return true
    },
  })
  const ask = client.request,
    load = (d = source) => ask({ op: 'open', source: d })
  const change = (ticket, fields = {}) =>
    ask({
      op: 'review',
      ticket,
      target: members[1].key,
      tie: '叫對方小岑',
      style: '短句，說到摺紙會多說一些',
      ...fields,
    })
  const save = (ticket, proof, signal) => ask({ op: 'save', ticket, proof, confirm: true }, signal)
  const restore = ({ ticket, proof }) => ask({ op: 'undo', ticket, proof, confirm: true })
  const ready = async (fields = {}) => {
    const { ticket } = await load()
    const { proof } = await change(ticket, fields)
    return { ticket, proof, confirm: (signal) => save(ticket, proof, signal) }
  }
  return Object.assign(x, { profile, bot, source, ask, load, change, ready, save, restore })
}

test('Review, correction and undo preserve a group bio without returning it to the correction form', async () => {
  const x = fixture()
  x.seat.profile.brief = '本群人設只留在本機'
  const before = structuredClone(x.seat)
  const opened = await x.load()
  const changed = await x.change(opened.ticket)
  const receipt = await x.save(opened.ticket, changed.proof)
  assert.equal(x.seat.profile.brief, before.profile.brief)
  await x.restore(receipt)
  assert.deepEqual(x.seat, before)
  assert.doesNotMatch(JSON.stringify({ opened, changed, receipt, rpc: x.queries }), /本群人設/)
  for (const brief of ['', '\u2067', '語'.repeat(241)]) {
    x.seat.profile.brief = brief
    await assert.rejects(x.load(), /profile_invalid/)
  }
})

test('bind only the selected tie and style to this device, never upload drafts, preserve other fields', async () => {
  const x = fixture()
  const { ticket, suggested, peers } = await x.load()
  assert.equal(peers.length, 3)
  assert.equal(suggested, peers[1].key)
  assert(peers[0].me && peers[2].bot)
  assert(!JSON.stringify(peers).includes('已離開'))
  const { proof, previous } = await x.change(ticket)
  assert.equal(previous, '班長')
  const receipt = await x.save(ticket, proof)
  assert.equal(x.updates, 1)
  assert.deepEqual(x.seat.profile, {
    ...x.profile,
    style: '短句，說到摺紙會多說一些',
    ties: { ...x.profile.ties, [suggested]: '叫對方小岑' },
  })
  await assert.rejects(x.save(ticket, proof), /approval_ended/)
  await x.restore(receipt)
  assert.equal(x.updates, 2)
  assert.deepEqual(x.seat.profile, x.profile)
  await assert.rejects(x.restore(receipt), /approval_ended/)
  const { id, room, key, epoch } = x.source
  assert.deepEqual(x.queries, Array(3).fill({ p_id: id, p_room: room, p_key: key, p_epoch: epoch }))
})
test('empty, style only, clearing one field and guest peers restore exactly', async () => {
  for (const target of ['member', 'bot', 'style', 'new']) {
    const x = fixture()
    x.info.asker = null
    if (target === 'new') x.seat.profile = null
    const before = JSON.stringify(x.seat)
    const d = await x.load()
    assert.equal(d.suggested, '')
    const who = target === 'style' ? '' : target === 'bot' ? x.bot.key : d.peers[1].key
    const q = await x.change(d.ticket, {
      target: who,
      tie: target === 'new' ? ' 初次見面 ' : '',
      style: '輕快',
    })
    const saved = await x.save(d.ticket, q.proof)
    assert.equal(x.seat.profile.style, '輕快')
    if (target === 'new') assert.equal(x.seat.profile.wpm, 0)
    else if (who) assert(!Object.hasOwn(x.seat.profile.ties, who))
    else assert.deepEqual(x.seat.profile.ties, x.profile.ties)
    await x.restore(saved)
    assert.equal(JSON.stringify(x.seat), before)
  }
})
test('no extra input or client override, invalid identities, invalid control codes or stale proof', async () => {
  const x = fixture()
  for (const fields of [
    { room: 'wrong' },
    { epoch: '' },
    { id: 0 },
    { id: 1.3 },
    { owner: null },
    { key: {} },
    { character: '../test' },
    { body: '無關' },
    { line: '不接受記錄' },
  ])
    await assert.rejects(x.load({ ...x.source, ...fields }), /bad_input/)
  assert.equal(x.queries.length, 0)
  const { ticket } = await x.load()
  for (const f of [
    { tie: 'a'.repeat(81) },
    { style: 'a'.repeat(181) },
    { tie: '\u202e' },
    { style: '\u0000' },
    { tie: 'a\nb' },
    { target: '' },
    { target: '__proto__' },
    { wpm: 0 },
    { target: 'member:retained:0' },
  ])
    await assert.rejects(x.change(ticket, f), /bad_input/)
  await assert.rejects(x.change(ticket, { tie: '班長', style: '簡短' }), /unchanged/)
  const a = await x.change(ticket),
    b = await x.change(ticket)
  await assert.rejects(x.save(ticket, a.proof), /bad_input/)
  for (const f of [{ confirm: false }, { op: 'undo' }, { proof: undefined }, { target: 'mine' }])
    await assert.rejects(x.ask({ op: 'save', ticket, proof: b.proof, confirm: true, ...f }), /bad_input/)
  assert.equal(x.updates, 0)
  assert.equal(x.queries.length, 1)
})
test('late room, asker, role or epoch changes cannot confirm or undo', async () => {
  for (const undo of [false, true])
    for (const stale of [
      (x) => (x.current = false),
      (x) => (x.write = false),
      (x) => (x.seat = null),
      (x) => (x.seat.profile = { ...x.profile, wpm: 80 }),
      (x) => (x.seat.name = '別的角色'),
      (x) => (x.info.asker = null),
      (x) => (x.info.epoch = uuid()),
      (x) => (x.info.room = uuid()),
      (x) => x.info.id++,
      (x) => (x.info.owner = uuid()),
      (x) => (x.info.members[1].joined = '3'),
      (x) => (x.info.members[1].label = '換名'),
      (x) => (x.info.guests[0].mine = false),
      (x) => (x.info.guests[1].key = 'another'),
      (x) => (x.now = -1),
      (x) => (x.now += 120000),
    ]) {
      const x = fixture(),
        p = await x.ready()
      const saved = undo && (await p.confirm())
      x.wait = () => stale(x)
      await assert.rejects(undo ? x.restore(saved) : p.confirm(), /changed|read_only|approval_ended/)
      assert.equal(x.updates, undo ? 1 : 0)
    }
})
test('interrupted confirmation and concurrent submissions never get a second write', async () => {
  for (const action of ['abort', 'drop', 'duplicate', 'tab', 'other-review']) {
    const x = fixture(),
      a = await x.ready(),
      b = await x.ready({ tie: '學姊' })
    const signal = new AbortController()
    const calls = [a.confirm(signal.signal)]
    if (action === 'abort') signal.abort()
    if (action === 'drop') await x.ask({ op: 'drop', ticket: a.ticket })
    if (action === 'other-review') await x.change(a.ticket, { tie: '別名' })
    if (action === 'duplicate') calls.push(a.confirm())
    if (action === 'tab') calls.push(b.confirm())
    const results = await Promise.allSettled(calls)
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, calls.length - 1)
    assert.equal(x.updates, calls.length - 1)
  }
})
test('fail closed on storage and connection errors, return no server details', async () => {
  const x = fixture()
  for (const [code, why] of [
    ['AUTH', 'profile_changed'],
    ['MISSING', 'not_ready'],
    ['LINK_GONE', 'consent_changed'],
    ['NET', 'unavailable'],
  ]) {
    x.error = code
    await assert.rejects(x.load(), { message: why })
  }
  x.error = null
  for (const bad of [
    { ...x.profile, extra: 1 },
    { ...x.profile, ties: [] },
    { ...x.profile, wpm: 1 },
    { ...x.profile, style: {} },
    {},
  ]) {
    x.seat.profile = bad
    await assert.rejects(x.load(), /profile_invalid/)
  }
  x.seat.profile = x.profile
  x.noSpace = true
  const cmd = await x.ready()
  await assert.rejects(cmd.confirm(), /save_failed/)
  await assert.rejects(cmd.confirm(), /approval_ended/)
  assert.equal(x.updates, 0)
})
test('expire abandoned reviews, discard revoked ones, cap in-memory state', async () => {
  const x = fixture(),
    a = await x.ready()
  for (let i = 0; i < 8; i++) await x.load()
  await assert.rejects(a.confirm(), /approval_ended/)
  const b = await x.ready()
  x.now += 120000
  await assert.rejects(b.confirm(), /approval_ended/)
  assert.equal(x.updates, 0)
})

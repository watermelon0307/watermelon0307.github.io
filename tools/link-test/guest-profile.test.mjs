import test from 'node:test'
import assert from 'node:assert/strict'
import { compare, take } from '../../os/link-profile-review.mjs'

const s = { room: 'paper', owner: 'one', key: 'watercolors', epoch: 'here' }
const peers = [
  { key: 'me', label: '小文', me: true, id: s.owner, joined: 'yesterday' },
  { key: 'friend', label: '小文（成員2）', id: 'two', joined: 'today' },
  { key: 'third', label: '小文（成員3）', id: 'three', joined: 'later' },
  { key: 'bot2', bot: true, owner: 'two', id: s.key, joined: 'today', by: '小文（成員2）', label: '阿澄' },
  {
    key: 'bot3',
    bot: true,
    owner: 'three',
    id: s.key,
    joined: 'later',
    by: '小文（成員3）',
    label: '阿澄（角色2）',
  },
]
const local = { style: '喜歡摺紙', wpm: 80, ties: { me: '阿文', friend: '同學', bot2: '夥伴', bot3: '組長' } }
const cloud = { style: '先談色紙', ties: { 'm:one': '阿文', 'm:two': '文姐', 'g:three:watercolors': '前輩' } }
const r = { ...s, version: 'previous', shared: true, profile: cloud }
const read = (reply = r, here = local, who = peers) => compare(s, who, here, reply)

test('Member, guest owner and invitation distinguish namesakes. The only upload is a group-role allowlist.', () => {
  const { rows, changes, payload, version, shared } = read(r, {
    ...local,
    persona: 'private',
    brief: 'Only on this device',
    memory: ['secret'],
    room: 'other',
  })
  assert.doesNotMatch(JSON.stringify({ rows, changes, payload }), /Only on this device/)
  assert.equal(version, r.version)
  assert(shared)
  assert.equal(rows.length, 5)
  assert.deepEqual(
    changes.map((x) => x.key),
    [null, 'friend', 'bot2', 'bot3'],
  )
  assert.deepEqual(
    changes.map((x) => x.there),
    ['先談色紙', '文姐', '', '前輩'],
  )
  assert.match(changes[3].label, /小文（成員3） 帶來的 AI/)
  assert.deepEqual(payload, {
    style: '喜歡摺紙',
    ties: [
      { member: 'one', joined: 'yesterday', tie: '阿文' },
      { member: 'two', joined: 'today', tie: '同學' },
      { member: 'two', joined: 'today', guest: s.key, tie: '夥伴' },
      { member: 'three', joined: 'later', guest: s.key, tie: '組長' },
    ],
  })
})
test('Taking a field only updates the chosen draft. It never adopts deletions, private data or pacing.', () => {
  const original = structuredClone(local)
  const { changes, rows } = read()
  const draft = take({ ...local, secret: 1 }, [changes[1], changes[3]])
  assert.deepEqual(draft, { ...local, ties: { ...local.ties, friend: '文姐', bot3: '前輩' } })
  draft.ties.bot2 = '新夥伴'
  assert.deepEqual(take(local, [changes[0]]), { ...local, style: '先談色紙' })
  for (const row of [
    changes[2],
    rows.find((x) => !x.changed),
    { ...changes[1], there: '換\n行' },
    { ...changes[1], there: ' 組長' },
  ])
    assert.throws(() => take(local, [row]), /profile_mismatch/)
  assert.deepEqual(local, original)
})
test('Missing author, mismatched room, changed invitation, duplicate seat or unknown member never binds by label.', () => {
  for (const k of ['room', 'owner', 'key', 'epoch']) assert.throws(() => read({ ...r, [k]: 'changed' }))
  for (const wrong of [
    peers.slice(1),
    [peers[0], ...peers],
    peers.map((p) => (p.id === 'two' ? { ...p, joined: 'later' } : p)),
    peers.map((p) => (p.bot ? { ...p, owner: s.owner } : p)),
    peers.map((p) => (p.id === 'three' ? { ...p, key: 'me' } : p)),
    [...peers, { ...peers[0], me: false, key: 'spare' }],
  ])
    assert.throws(() => read(r, local, wrong))
  assert.throws(() => read(r, { ...local, ties: { old: '舊人' } }))
  for (const tag of ['m:absent', 'g:one:watercolors', 'g:two:moved', '__proto__', 'friend'])
    assert.throws(() => read({ ...r, profile: { style: '', ties: { [tag]: '錯' } } }))
})
test('Reject malformed responses and overlong text without clipping Unicode or packing an empty share.', () => {
  const empty = { style: '', ties: {} }
  const blank = { ...r, shared: false, profile: null }
  assert.equal(read(blank, empty).payload, null)
  assert.deepEqual(read(blank, empty).rows, [])
  assert.equal(read(blank).shared, false)
  assert.equal(read(r, empty).payload, null)
  for (const wrong of [
    { shared: false },
    { version: '' },
    { shared: 1 },
    { profile: null },
    { profile: { ...cloud, persona: 'private' } },
    { profile: empty },
    { profile: { style: '好', ties: [] } },
    { profile: { style: '', ties: { 'm:one': null } } },
    { profile: { style: null, ties: {} } },
    { profile: { style: '紙'.repeat(181), ties: {} } },
  ])
    assert.throws(() => read({ ...r, ...wrong }))
  const style = '🎨'.repeat(180),
    tie = '🌿'.repeat(80)
  const cloudOK = { ...r, profile: { style, ties: { 'm:one': tie } } }
  const copy = take(local, read(cloudOK, empty).changes)
  assert.equal(copy.style, style)
  assert.equal(copy.ties.me, tie)
  assert.equal(read(cloudOK, { style, ties: { me: tie } }).changes.length, 0)
  assert.throws(() => read(r, { style, ties: { me: tie + '🌿' } }))
  assert.throws(() => read(r, { style: style + '🎨', ties: {} }))
})

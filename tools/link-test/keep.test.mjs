import test from 'node:test'
import assert from 'node:assert/strict'
import { retention } from '../../os/link-profile-review.mjs'

const scope = { room: 'paper', key: 'boat', owner: 'a', epoch: 'here' }
const peers = [
  { key: 'owner', label: '小文', me: true, id: 'a', joined: 'today' },
  { key: 'friend', label: '小文（成員2）', id: 'b', joined: 'today' },
  { key: 'bot', bot: true, label: '阿澄', by: '小文（成員2）', owner: 'b', id: 'boat', joined: 'today' },
]
const profile = { style: '用短句', ties: { 'g:b:boat': '同組搭檔', 'm:a': '阿文', 'm:b': '文姐' } }
const shared = { ...scope, profile, version: 'latest', shared: true }
const review = (patch = {}, roster = peers) => retention(scope, roster, 'latest', { ...shared, ...patch })

test('Only reviewed labels and remote text in roster order. Member and AI belong to different seats.', () => {
  assert.deepEqual(review(), [
    { label: '群內說話習慣', text: '用短句' },
    { label: '小文 · 我（邀請人）', text: '阿文' },
    { label: '小文（成員2） · 成員', text: '文姐' },
    { label: '阿澄 · 小文（成員2） 帶來的 AI', text: '同組搭檔' },
  ])
  assert.equal(review({ profile: { style: '一起寫作', ties: {} } }).length, 1)
  assert.equal(review({ profile: { ...profile, style: '' } }).length, 3)
})
test('No reuse after identity, revision, role or membership changes', () => {
  for (const k of ['owner', 'room', 'key', 'epoch', 'version']) assert.throws(() => review({ [k]: 'new' }))
  for (const profile of [null, {}, { style: '', ties: {} }, { style: 'a', ties: { 'g:a:boat': '同名' } },
    { style: 'a', ties: { 'm:b': '一'.repeat(81) } }, { style: 'a', ties: {}, brief: 'local' }])
    assert.throws(() => review({ profile }))
  assert.throws(() => review({ shared: false, profile: null }))
  assert.throws(() => review({}, peers.slice(0, -1)))
  assert.throws(() => review({}, [...peers.slice(0, 2), { ...peers[2], joined: 'last time' }]))
})

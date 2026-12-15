import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import remote from '../../../os/remote-link.js'
import phone from '../../../yw-phone-tools.js'

const actor = { id: 'c1', name: '授權角色' }
const secret = '0123456789ABCDEFGHJKMNPQRS'
const value = { text: '私密筆記' }
const copy = 'clipboard.writeText'
async function until(check) {
  for (let i = 0; i < 200; i++) {
    if (check()) return
    await wait(5)
  }
  assert.fail('expected event did not arrive')
}

test('encrypted frames are scoped to a single identity, secret and direction, and tampering is rejected', async () => {
  const left = await remote.codec('a', secret, 'sender')
  const data = await left.seal(value)
  const right = await remote.codec('a', secret, 'receiver')
  assert.ok(!data.includes(value.text))
  assert.notEqual(data, await left.seal(value))
  assert.equal(left.topic, right.topic)
  assert.deepEqual(await right.read(data), value)
  assert.equal(await left.read(data), null)
  assert.equal(await right.read((data[0] === 'X' ? 'Z' : 'X') + data.slice(1)), null)
  assert.equal(await right.read('a'.repeat(9000)), null)
  for (const other of [
    await remote.codec('a', secret + 'x', 'receiver'),
    await remote.codec('b', secret, 'receiver'),
  ]) {
    assert.notEqual(other.topic, left.topic)
    assert.equal(await other.read(data), null)
  }
})
async function pair(t) {
  const nodes = []
  function endpoint() {
    const info = {
      frames: [],
      asks: [],
      actions: [],
      owner: 'account',
      time: Date.now(),
      visible: true,
      confirm: () => true,
    }
    const tools = phone.create({
      navigator: { clipboard: { writeText: async (text) => info.actions.push(text) } },
      setTimeout(fn, ms) {
        return setTimeout(fn, ms).unref()
      },
    })
    const link = remote.create({
      tools,
      owner: () => info.owner,
      verify: async () => {},
      now: () => info.time,
      visible: () => info.visible,
      ask: (o) => {
        info.asks.push(o)
        return info.confirm(o)
      },
      notify: () => {},
      open(topic, receive) {
        info.receive = receive
        info.topic = topic
        return {
          ready: Promise.resolve(),
          close() {},
          send: async (data) => {
            info.frames.push(data)
            for (const n of nodes) if (n !== info && n.topic === topic) n.receive(data)
          },
        }
      },
    })
    nodes.push(info)
    t.after(() => link.close('end', false))
    return Object.assign(info, { tools, link })
  }
  const a = endpoint(),
    b = endpoint()
  await b.link.begin()
  const code = b.link.state().code
  await a.link.begin(code, actor)
  await until(() => a.link.state().phase === 'confirming')
  assert.ok(!b.link.state().code)
  assert.equal(a.link.state().check, b.link.state().check)
  assert.equal(a.link.note(actor.id), '')
  b.link.accept()
  await until(() => a.link.state().phase === 'active')
  assert.match(a.link.note(actor.id), /跨機 複製/)
  assert.equal(a.link.note('other'), '')
  return { a, b, code }
}
test('remote actions require both approvals even in auto mode, and replay cannot repeat a write', async (t) => {
  const { a, b } = await pair(t)
  b.tools.setTool(copy, 'auto')
  a.confirm = () => false
  assert.equal((await a.link.send(actor.id, copy, value)).code, 'declined')
  assert.equal(b.asks.length, 0)
  a.confirm = () => true
  b.confirm = () => false
  assert.equal((await a.link.send(actor.id, copy, value)).code, 'declined')
  assert.equal(b.actions.length, 0)
  b.confirm = () => true
  assert.equal((await a.link.send(actor.id, copy, value)).code, 'done')
  assert.equal(a.asks.at(-1).preview, value.text)
  assert.equal(b.asks.at(-1).preview, value.text)
  b.receive(a.frames.at(-1))
  await wait(20)
  assert.deepEqual(b.actions, [value.text])
  assert.equal(b.asks.length, 2)
  assert.deepEqual(a.actions, [])
  for (const p of [a, b])
    assert.ok(!JSON.stringify([p.frames, p.tools.log, p.link.state()]).includes(value.text))
})
test('unsupported tools, credentials, hidden sender, wrong role and invalid parameters never reach the other device', async (t) => {
  const { a, b } = await pair(t)
  for (const [tool, p] of [
    ['app.openPage', { url: 'https://example.com' }],
    ['screen.analyze', {}],
    ['file.select', {}],
    ['task.stop', {}],
    [copy, { text: '驗證碼 123456' }],
    [copy, { text: 'x'.repeat(801) }],
    [copy, { text: 'a\u202eb' }],
    [copy, { text: 'hi', path: 'other' }],
    ['constructor', {}],
    ['__proto__', {}],
  ]) {
    assert.equal((await a.link.send(actor.id, tool, p)).code, 'blocked')
  }
  assert.equal((await a.link.send('other', copy, value)).code, 'blocked')
  a.visible = false
  assert.equal((await a.link.send(actor.id, copy, value)).code, 'blocked')
  assert.equal(a.asks.length + b.asks.length, 0)
  assert.deepEqual(b.actions, [])
})
for (const reason of ['expiry', 'account', 'stop', 'tool', 'disconnect', 'hidden']) {
  test('approval is invalidated before execution on ' + reason, async (t) => {
    const { a, b } = await pair(t)
    let approve
    b.confirm = () =>
      new Promise((r) => {
        approve = r
      })
    const sent = a.link.send(actor.id, copy, value)
    await until(() => approve)
    if (reason === 'expiry') {
      a.time += 60000
      b.time += 60000
    }
    if (reason === 'account') b.owner = 'someone else'
    if (reason === 'stop') b.tools.stopAll()
    if (reason === 'tool') b.tools.setTool(copy, 'off')
    if (reason === 'disconnect') {
      a.link.close()
      await until(() => b.link.state().phase === 'idle')
    }
    if (reason === 'hidden') b.visible = false
    approve(true)
    assert.ok(!(await sent).ok)
    await wait(5)
    assert.deepEqual(b.actions, [])
  })
}
test('no more than eight authorized requests per pair', async (t) => {
  const { a, b } = await pair(t)
  for (let i = 0; i < 8; i++) assert.ok((await a.link.send(actor.id, copy, value)).ok)
  assert.equal(a.link.note(actor.id), '')
  assert.equal((await a.link.send(actor.id, copy, value)).code, 'blocked')
  assert.equal(b.actions.length, 8)
})

test('screen wake locks require a new approval, expire when hidden and are released on emergency stop', async () => {
  const releases = []
  const document = {
    addEventListener(type, fn) {
      this[type] = fn
    },
  }
  const tools = phone.create({
    document,
    navigator: {
      wakeLock: {
        request: async () => ({
          addEventListener() {},
          release: async () => releases.push('released'),
        }),
      },
    },
    setTimeout(fn, ms) {
      return setTimeout(fn, ms).unref()
    },
  })
  tools.setTool('display.awake', 'auto')
  assert.equal(tools.setting('display.awake'), 'ask')
  for (const minutes of [-1, 31, '', true, '1.5'])
    assert.ok(tools.validate('display.awake', { minutes }).error)
  assert.ok((await tools.run('display.awake', { minutes: 5 })).ok)
  assert.ok(tools.awake)
  document.hidden = true
  document.visibilitychange()
  await until(() => !tools.awake)
  document.hidden = false
  assert.ok((await tools.run('display.awake', { minutes: 2 })).ok)
  tools.stopAll()
  await until(() => !tools.awake)
  assert.equal(releases.length, 2)
})

test('a browser account change isolates remote logs and privileges', () => {
  const data = new Map()
  const env = { localStorage: { getItem: (key) => data.get(key), setItem: (key, v) => data.set(key, v) } }
  const login = (id) => data.set('yowen_supabase_auth_v1', JSON.stringify({ user: { id } }))
  login('alpha')
  const one = phone.create(env)
  one.setTool('media.pause', 'auto')
  one.recordLink(actor, '接收', copy, { text: 'done', ok: true, code: 'done' })
  assert.equal(one.log.length, 1)
  login('beta')
  assert.deepEqual(one.log, [])
  assert.equal(one.gate({ tool: 'device.getInfo', authorized: true }).ok, false)
  const two = phone.create(env)
  assert.deepEqual(two.log, [])
  assert.equal(two.setting('media.pause'), 'ask')
  login('alpha')
  assert.equal(phone.create(env).log.length, 1)
})

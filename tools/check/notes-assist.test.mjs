import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { createHash } from 'node:crypto'
import { open } from '../../os/notes/assistant.mjs'

const window = {}
runInNewContext(await readFile(new URL('../../os/notes-merge.js', import.meta.url), 'utf8'), { window })
const hash = (s) => createHash('sha256').update(s).digest('hex')
function fixture(extra = {}) {
  const note = {
    id: 'pencil',
    title: 'PRIVATE TITLE',
    del: 0,
    lock: false,
    arch: false,
    blocks: [
      { id: 'h', t: 'h1', v: 'PRIVATE HEADING' },
      { id: 'file', t: 'img', v: 'PRIVATE IMG' },
      { id: 'task', t: 'todo', v: '  先去書店   ' },
      { id: 'link', t: 'p', v: 'PRIVATE LINK', href: 'https://example.org' },
      { id: 'quote', t: 'quote', v: '挑小說 <mark>★</mark>' },
    ],
    ...extra,
  }
  const book = {
    v: 2,
    notes: [note, { ...note, id: 'other', lock: true, blocks: [{ t: 'p', v: 'PRIVATE NOTE' }] }],
    vers: { pencil: [{ text: 'PRIVATE HISTORY' }] },
    unknown: ['keep'],
  }
  const x = {
    book,
    note,
    now: 6000,
    raw: JSON.stringify(book),
    calls: [],
    count: 0,
    active: true,
    writes: 0,
    own: true,
    route: { key: hash('config'), provider: 'local', model: 'test', mode: 'own' },
    role: {
      id: 'kate',
      name: '開開',
      key: hash('actor'),
      style: { 姓名: '開開', 稱呼: '同學', 語氣: '言簡意賅' },
      story: 'PRIVATE CARD',
    },
    reply: '  我會先看小說。  \n  <b>早上去書店</b>  ',
  }
  const host = {
    hash,
    uuid: () => hash(String(++x.count)).slice(0, 40),
    clock: () => x.now,
    valid: window.WarmthNoteMerge.valid,
    memos: () => x.raw,
    save: (value) => {
      x.writes++
      x.raw = value
    },
    current: () => x.active,
    writable: () => x.own,
    route: () => x.route,
    reader: (id) => (x.role?.id === id ? x.role : null),
    readers: () => {
      const { id, key, name } = x.role
      return [{ id, key, name }]
    },
    policy: () => x.policy,
    generate: async (...args) => {
      x.calls.push(args)
      await x.hook?.()
      return x.reply
    },
  }
  const { request } = open(host)
  const read = () => request({ op: 'read', id: note.id })
  const spec = (fields = {}) => ({
    op: 'review',
    id: note.id,
    version: read().version,
    reader: x.role.id,
    voice: x.role.key,
    mode: 'review',
    chosen: [1, 2],
    ...fields,
  })
  const ask = async ({ ticket, proof }, fields = {}, signal) =>
    request({ op: 'ask', ticket, proof, confirm: true, ...fields }, signal)
  const save = ({ receipt, answer }, fields = {}) =>
    request({ op: 'save', receipt, answer, confirm: true, ...fields })
  const review = (fields) => request(spec(fields))
  return Object.assign(x, {
    host,
    request,
    read,
    spec,
    ask,
    save,
    review,
    update: (p) => {
      Object.assign(note, p)
      x.raw = JSON.stringify(book)
    },
  })
}

test('Only selected text and approved speaking habits cross the model boundary, one new note after consent', async () => {
  const f = fixture()
  const r = f.read()
  assert.deepEqual(
    r.items.map((b) => b.paragraph),
    [1, 3, 5],
  )
  assert.deepEqual(Object.keys(r.readers[0]).sort(), ['id', 'key', 'name'])
  const p = f.review()
  assert.equal(f.calls.length, 0)
  assert.deepEqual(p.quotes, ['先去書店', '挑小說 <mark>★</mark>'])
  assert.deepEqual(p.identity, f.role.style)
  assert.ok(!JSON.stringify(p).includes('PRIVATE'))
  await assert.rejects(f.ask(p, { confirm: false }), /approval_required/)
  await assert.rejects(f.ask(p, { extra: false }), /approval_required/)
  assert.equal(f.calls.length, 0)
  const result = await f.ask(p)
  assert.equal(f.calls.length, 1)
  const [{ system, prompt }] = f.calls[0]
  assert.deepEqual(JSON.parse(prompt), { 角色: p.identity, 段落: p.quotes })
  assert.ok(!system.includes('PRIVATE') && !prompt.includes('PRIVATE'))
  assert.equal(f.writes, 0)
  await assert.rejects(f.ask(p), /approval_ended/)
  for (const mod of [{ confirm: false }, { answer: 'forged' }, { note: 'another' }])
    assert.throws(() => f.save(result, mod), /approval_/)
  assert.equal(f.writes, 0)
  const { id } = f.save(result)
  const next = JSON.parse(f.raw),
    saved = next.notes.shift()
  assert.equal(saved.id, id)
  assert.deepEqual(next, f.book)
  assert.equal(saved.title, '開開 · 讀後建議（AI）')
  assert.equal(saved.blocks.map((b) => b.v).join('\n'), f.reply.trim())
  assert.deepEqual(saved.share, {})
  assert.throws(() => f.save(result), /approval_ended/)
  assert.equal(f.writes, 1)
})
test('An editor without a role omits the character and handles a UTF-16 pair at the boundary', async () => {
  const f = fixture({ blocks: [{ t: 'p', v: 'a'.repeat(339) + '🌙月光' }] })
  assert.deepEqual(
    f.read().items.map((b) => b.text),
    ['a'.repeat(339), '🌙月光'],
  )
  for (const { id } of f.read().modes) {
    const p = f.review({ mode: id, reader: '', voice: '', chosen: [1] })
    assert.equal(p.identity, null)
    await f.ask(p)
    assert.deepEqual(JSON.parse(f.calls.at(-1)[0].prompt), { 段落: ['🌙月光'] })
  }
})
test('Locked, deleted, shared, diary, hidden, sample, oversized and malformed sources are closed', () => {
  for (const p of [
    { id: 'n9' },
    { sample: 1 },
    { arch: true },
    { lock: true },
    { lock: undefined },
    { del: 1 },
    { share: { me: 1 } },
    { cmts: [1] },
    { sugs: [{}] },
    { private: true },
    { smart: 'diary' },
    { hidden: true },
    { blocks: [{ t: 'p', v: 'x'.repeat(524289) }] },
  ]) {
    const f = fixture(p)
    assert.throws(f.read, /source_changed|too_large/)
  }
  const f = fixture()
  for (const p of [
    { chosen: [] },
    { chosen: [0, 1, 2, 1, 0] },
    { chosen: [1, 1] },
    { chosen: [3] },
    { chosen: ['1'] },
    { chosen: [NaN] },
    { chosen: [-1] },
    { version: hash('changed') },
    { mode: 'toString' },
    { reader: 'jane' },
    { voice: '' },
    { prompt: 'unapproved' },
  ])
    assert.throws(() => f.review(p))
  for (const invalid of [null, 'invalid', JSON.stringify({ ...f.book, notes: [f.note, f.note] })]) {
    f.raw = invalid
    assert.throws(f.read, /source_changed|notes_unavailable/)
  }
  assert.equal(f.calls.length, 0)
})
test('Identity, role, version, policy and eligible profile checked before and after a call', async () => {
  for (const change of [
    (f) => f.update({ title: 'different' }),
    (f) => f.update({ smart: 'diary' }),
    (f) => {
      f.role = null
    },
    (f) => {
      f.role.key = hash('changed')
    },
    (f) => {
      f.role.style.語氣 = '熱情'
    },
    (f) => {
      f.policy = 'updated'
    },
    (f) => {
      f.own = false
    },
    (f) => {
      f.active = false
    },
    (f) => {
      f.route.key = hash('new model')
    },
  ]) {
    for (const late of [false, true]) {
      const f = fixture(),
        p = f.review()
      if (late) f.hook = () => change(f)
      else change(f)
      await assert.rejects(
        f.ask(p),
        /source_changed|role_changed|profile_changed|model_changed|approval_ended/,
      )
      assert.equal(f.calls.length, +late)
      assert.equal(f.writes, 0)
    }
  }
})
test('Expiry, discard, cancel and model errors never save a fallback answer', async () => {
  const f = fixture()
  let p = f.review()
  f.now = p.until
  await assert.rejects(f.ask(p), /approval_ended/)
  p = f.review()
  f.request({ op: 'discard', ticket: p.ticket })
  await assert.rejects(f.ask(p), /approval_ended/)
  assert.equal(f.calls.length, 0)
  const ctrl = new AbortController()
  let finish
  f.hook = () =>
    new Promise((done) => {
      finish = done
    })
  const pending = f.ask(f.review(), {}, ctrl.signal)
  await assert.rejects(f.ask(f.review()), /model_busy/)
  ctrl.abort()
  await assert.rejects(pending, /stopped/)
  assert.equal(f.calls[0][2].aborted, true)
  finish()
  f.hook = null
  f.reply = ''
  await assert.rejects(f.ask(f.review()), /model_empty/)
  f.hook = () => {
    throw Error('do not reveal')
  }
  await assert.rejects(f.ask(f.review()), /model_failed/)
  assert.equal(f.writes, 0)
  f.route = null
  assert.throws(() => f.review(), /model_off/)
})
test('Receipt save rechecks source, viewer, role, deadline, readback and quota', async () => {
  for (const change of [
    (f, r) => {
      f.now = r.until
    },
    (f) => {
      f.own = false
    },
    (f) => f.update({ lock: true }),
    (f) => {
      f.role = null
    },
    (f, r) => f.request({ op: 'discard', receipt: r.receipt }),
    (f) => {
      f.raw = f.raw.replace('"v":2', '"v":1,"v":2')
    },
  ]) {
    const f = fixture(),
      r = await f.ask(f.review())
    change(f, r)
    assert.throws(
      () => f.save(r),
      /approval_ended|source_changed|profile_changed|role_changed|notes_unavailable/,
    )
    assert.equal(f.writes, 0)
  }
  const f = fixture(),
    r = await f.ask(f.review())
  f.host.save = () => {
    throw Error('quota')
  }
  assert.throws(() => f.save(r), /storage_full/)
  f.host.save = () => {}
  assert.throws(() => f.save(r), /unconfirmed/)
  assert.throws(() => f.save(r), /approval_ended/)
  assert.equal(f.writes, 0)
  const other = fixture(),
    res = await other.ask(other.review())
  other.book.notes[1].title = 'changed elsewhere'
  other.update({})
  other.save(res)
  assert.equal(JSON.parse(other.raw).notes[2].title, 'changed elsewhere')
})
test('Background changes during write preparation are kept and budget is finite', async () => {
  const f = fixture()
  const r = await f.ask(f.review())
  let read = 0
  f.host.memos = () => (++read === 1 ? f.raw : f.raw + ' ')
  assert.throws(() => f.save(r), /source_changed/)
  assert.equal(f.writes, 0)
  for (let i = 1; i < 12; i++) await f.ask(f.review())
  await assert.rejects(f.ask(f.review()), /model_limit/)
  f.now += 600001
  await f.ask(f.review())
  assert.equal(f.calls.length, 13)
})

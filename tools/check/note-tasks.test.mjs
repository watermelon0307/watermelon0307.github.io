import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixture, day } from './todo-fixture.mjs'
import { createHash } from 'node:crypto'
const status = (code) => (e) => e.status === code
import { open as transfers } from '../../os/notes/tasks.mjs'
function notepad(t, count = 5) {
  const { list, service, data, raw } = fixture(t)
  const blocks = Array.from({ length: count }, (_, i) => ({
    id: 'b' + i,
    t: i % 2 ? 'p' : 'todo',
    v: '買書 ' + i,
    ...(!i ? { due: data.now + day } : {}),
  }))
  const n = { id: 'entry', title: 'PRIVATE_TITLE', arch: false, lock: false, del: 0, blocks }
  const hash = (s) => createHash('sha256').update(s).digest('hex')
  let x = 0
  const source = { v: 2, notes: [n] }
  const h = {
    current: () => data.ok,
    writable: () => true,
    hash,
    clock: () => data.now,
    uuid: () => hash('launch' + x++).slice(0, 40),
    valid: (b) => b.v === 2,
    tasks: list,
    memos: () => JSON.stringify(source),
  }
  const connect = () => {
    const { request } = transfers({ ...h, tasks: service() })
    const read = () => request({ op: 'read', id: n.id })
    const spec = (chosen) => ({ op: 'review', id: n.id, version: read().version, chosen })
    const review = (chosen) => request(spec(chosen))
    const add = ({ ticket, proof }, extra = {}, signal) =>
      request({ op: 'add', ticket, proof, confirm: true, ...extra }, signal)
    return { read, review, request, add, spec }
  }
  return { list, n, data, raw, h, source, connect, ...connect() }
}
test('Only approved open blocks and short lines become personal tasks in one transaction', (t) => {
  const p = notepad(t)
  const original = p.h.memos()
  const r = p.read()
  assert.equal(r.items.length, 5)
  const a = p.review([3, 0, 4])
  assert.deepEqual(
    a.items.map((i) => [i.index, i.state]),
    [
      [0, 'ready'],
      [3, 'ready'],
      [4, 'ready'],
    ],
  )
  assert.equal(p.data.changes.length, 0)
  assert.throws(() => p.add(a, { confirm: false }), /approval_required/)
  assert.throws(() => p.add(a, { titles: ['forged'] }), /approval_required/)
  assert.equal(p.list.list().length, 0)
  assert.deepEqual(p.add(a), { created: 3, scheduled: 1 })
  assert.deepEqual(p.data.changes, [[p.list.list()[0].id, true]])
  for (const task of p.list.list()) {
    assert.match(task.id, /^td_note_[0-9a-f]{48}$/)
    assert.equal(task.createdBy, 'user')
    assert.equal(task.note, '')
  }
  assert.equal(p.h.memos(), original)
  assert.deepEqual(
    p
      .connect()
      .read()
      .items.map((i) => i.state),
    ['linked', 'ready', 'ready', 'linked', 'linked'],
  )
  assert.throws(() => p.add(a), /approval_ended/)
  assert.throws(() => p.review([1, 3]), /tasks_changed/)
  assert.equal(p.list.list().length, 3)
})
test('User edits, completion and removal do not overwrite the note. Only a new approval can add a removed line again', (t) => {
  const p = notepad(t)
  const peer = p.connect(),
    old = peer.review([0, 1])
  p.add(p.review([0]))
  const [first] = p.list.list()
  p.list.update(first.id, { title: '新標題' })
  assert.equal(p.read().items[0].state, 'edited')
  p.list.update(first.id, { done: true })
  assert.equal(p.read().items[0].state, 'done')
  p.list.remove(first.id)
  assert.equal(p.read().items[0].state, 'removed')
  assert.throws(() => peer.add(old), /tasks_changed/)
  assert.equal(p.list.list().length, 0)
  const a = p.review([0])
  assert.equal(a.items[0].state, 'removed')
  p.add(a)
  const [again] = p.list.list()
  assert.equal(again.id, first.id)
  assert.notEqual(again.revision, first.revision)
  assert.throws(() => p.list.update(first.id, { title: 'stale', revision: first.revision }), status(409))
  assert.equal(again.title, '買書 0')
  assert.equal(p.n.blocks[0].v, again.title)
})
test('A lost response, another tab, a trigger failure or an owner change cannot leave a partial batch', (t) => {
  const p = notepad(t)
  const other = p.connect(),
    a = other.review([0, 2])
  p.add(p.review([2]))
  assert.throws(() => other.add(a), /tasks_changed/)
  assert.deepEqual(
    p.list.list().map((t) => t.title),
    ['買書 2'],
  )
  p.raw.exec(
    "CREATE TRIGGER restricted BEFORE INSERT ON todos WHEN NEW.title='買書 3' BEGIN SELECT raise(ABORT,'interrupted'); END;",
  )
  assert.throws(() => p.add(p.review([0, 1, 3])), /interrupted/)
  assert.equal(p.list.list().length, 1)
  assert.equal(p.data.changes.length, 1)
  let reads = 0
  const initial = p.h.memos()
  p.h.memos = () => (++reads < 5 ? initial : null)
  const off = p.connect()
  assert.throws(() => off.add(off.review([0, 1])), /source_changed/)
  assert.equal(p.list.list().length, 1)
  assert.equal(p.data.changes.length, 1)
})
test('Mixed block types are never silently truncated. Lock or edits invalidate outstanding approvals', (t) => {
  const p = notepad(t)
  p.n.blocks.push(
    { id: 'm', t: 'todo', v: 'done', d: true },
    { id: 'img', t: 'img', v: 'PRIVATE_IMAGE' },
    { id: 'a', t: 'todo', v: 'PRIVATE_LINK', src: 'x' },
    { id: 'y', t: 'p', v: 'x'.repeat(121) },
    { id: 'z', t: 'todo', v: 'first\nsecond' },
    { id: 'date', t: 'todo', v: 'broken', due: -1 },
  )
  const r = p.read()
  assert.equal(r.finished, 1)
  assert.equal(r.skipped, 4)
  assert.doesNotMatch(JSON.stringify(r), /PRIVATE/)
  assert.throws(() => p.review([2, 2]), /bad_input/)
  assert.throws(() => p.review([5]), /source_changed/)
  assert.throws(() => p.request({ ...p.spec([1]), values: ['override'] }), /bad_input/)
  const a = p.review([0])
  p.n.blocks[0].v = 'changed'
  assert.throws(() => p.add(a), /source_changed/)
  for (const patch of [
    { lock: true },
    { smart: 'diary' },
    { arch: true },
    { hidden: true },
    { del: 1 },
    { share: { c: 'read' } },
    { cmts: [{}] },
    { sample: true },
  ]) {
    const ticket = p.review([2]),
      prior = structuredClone(p.n)
    Object.assign(p.n, patch)
    assert.throws(() => p.read(), /source_changed/)
    assert.throws(() => p.add(ticket), /source_changed/)
    for (const k in patch) delete p.n[k]
    Object.assign(p.n, prior)
  }
  const b = p.review([0])
  p.n.blocks.push({ ...p.n.blocks[0] })
  assert.throws(() => p.read(), /source_changed/)
  assert.throws(() => p.add(b), /source_changed/)
  assert.equal(p.list.list().length, 0)
})
test('A review expires or may be revoked. Twenty choices survive a full notebook and a copy stays private', (t) => {
  const p = notepad(t, 2048)
  assert.equal(p.read().items.length, 2048)
  const chosen = Array.from({ length: 20 }, (_, i) => i * 101)
  assert.throws(() => p.review([...chosen, 2047]), /bad_input/)
  const a = p.review(chosen)
  p.data.now = a.until
  assert.throws(() => p.add(a), /approval_ended/)
  const b = p.review(chosen)
  p.request({ op: 'discard', ticket: b.ticket })
  assert.throws(() => p.add(b), /approval_ended/)
  assert.equal(p.list.list().length, 0)
  const c = p.review(chosen)
  assert.throws(() => p.add(c, {}, AbortSignal.abort()), /profile_changed/)
  assert.equal(p.list.list().length, 0)
  p.add(p.review(chosen))
  assert.equal(p.list.list().length, 20)
  const extra = { operationId: 'f'.repeat(32), noteCopy: true }
  const task = p.list.add({ title: '副本' }, extra)
  assert.match(task.id, /^td_note_copy_/)
  assert.equal(p.list.add({ title: '副本' }, extra).duplicate, true)
  p.list.remove(task.id)
  assert.throws(() => p.list.add({ title: '副本' }, extra), status(409))
  assert.equal(p.list.list().length, 20)
})

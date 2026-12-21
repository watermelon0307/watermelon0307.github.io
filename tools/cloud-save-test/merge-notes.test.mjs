import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { createHash } from 'node:crypto'
import { compareNotes } from '../../yw-cloud-notes.mjs'

const window = {}
runInNewContext(await readFile(new URL('../../os/notes-merge.js', import.meta.url), 'utf8'), { window })
const { valid, merge } = window.WarmthNoteMerge
const hash = (s) => createHash('sha256').update(s).digest('hex')
const note = (i, extra = {}) => ({
  id: 'entry' + i,
  title: '開會 ' + i,
  del: 0,
  lock: false,
  arch: false,
  blocks: [{ id: 'b' + i, t: 'p', v: '茶水 ' + i }],
  ...extra,
})
const book = (notes, opts = {}) => ({ v: 2, notes, folders: [], tags: [], tpls: [], ...opts })
function device(db) {
  const state = { value: db ? JSON.stringify(db) : null, count: 0, auth: true }
  const host = {
    hash,
    now: () => 1850000000000,
    valid,
    current: () => state.auth,
    read: () => state.value,
    write: (s) => {
      state.value = s
      state.count++
    },
  }
  return {
    state,
    host,
    read: () => JSON.parse(state.value),
    plan: (remote, rev = 5) => compareNotes(host, remote ? JSON.stringify(remote) : null, rev),
  }
}
const keys = (p) => p.entries.map((e) => e.stamp)
const code = (c) => (e) => e.code === c

test('only complete ordinary text notes are offered, neither side can reveal a locally hidden copy', async () => {
  const blocked = [
    { lock: true },
    { arch: true },
    { del: 123 },
    { private: true },
    { hidden: true },
    { lock: 0 },
    { arch: undefined },
    { del: null },
    { sample: 'tag' },
    { smart: 'diary' },
    { id: 'n8' },
    { share: { reader: 'edit' } },
    { sugs: [{}] },
    { cmts: [{ text: 's' }] },
    { cover: 'wall' },
    { decos: [{}] },
    {
      blocks: [
        { t: 'p', v: 'part' },
        { t: 'img', src: 'img:private' },
      ],
    },
    { blocks: [{ t: 'p', v: 'x', src: 'img:private' }] },
    { blocks: [{ t: 'voice', v: 'x' }] },
    {
      blocks: [
        { t: 'p', v: 'x' },
        { t: 'table', rows: [['x']] },
      ],
    },
    { blocks: [{ t: 'todo', d: 'false', v: 'x' }] },
    { blocks: [{ t: 'quote', v: 'hidden\u0000text' }] },
    { blocks: [] },
    { title: '', blocks: [{ t: 'p', v: '  ' }] },
    { id: 'a/b' },
    { id: 'stuff:bad' },
    { title: 'line\nbreak' },
    { blocks: [{ t: 'p', v: '字'.repeat(45000) }] },
  ]
  const bad = blocked.map((item, i) => note(i, { title: 'hidden ' + i, ...item }))
  const { plan, state } = device(
    book([note(101, { lock: true }), note(102, { arch: true }), note(103, { del: 111 })]),
  )
  const result = await plan(book([...bad, note(101), note(102), note(103), note(104)]))
  assert.equal(state.count, 0)
  assert.equal(result.entries.length, 1)
  assert.equal(result.entries[0].remote.title, '開會 104')
  assert.equal(result.skipped, bad.length + 3)
  assert.doesNotMatch(JSON.stringify(result), /hidden|entry10|私人|private|101號/)
})

test('only approved text, type and checkbox state transfer. Fields, attachments, histories and permissions stay local.', async () => {
  const types = ['p', 'h1', 'h2', 'h3', 'bul', 'num', 'quote', 'todo', 'todo']
  const source = note(7, {
    pin: true,
    smart: 'idea',
    order: 999,
    remind: 1,
    folder: 'remote',
    tags: ['secret'],
    paper: 'night',
    token: 'secret',
    blocks: types.map((t, i) => ({ t, v: '段落' + i, id: 'remote' + i, st: { css: 'secret' }, d: i === 7 })),
  })
  const foreign = book([source], {
    pass: 'secret',
    vers: { x: [{ text: 'secret' }] },
    privateTpls: [{ name: 'secret' }],
  })
  const mine = book([note(8)], { pass: 'local', vers: { entry8: [{ blocks: [] }] }, other: { retain: true } })
  const { read, plan, state } = device(mine)
  const result = await plan(foreign)
  assert.equal(result.entries.length, 1)
  assert.doesNotMatch(JSON.stringify(result), /secret|entry7|remote[0-9]/)
  const stamps = keys(result)
  result.entries[0].title = 'changed in the DOM'
  result.entries[0].remote.text = 'changed in the DOM'
  const receipt = result.apply(stamps)
  assert.deepEqual(receipt, { notes: 1, firstId: read().notes[0].id })
  assert.throws(() => result.apply(stamps), code('SAVE_STALE'))
  assert.equal(state.count, 1)
  const local = read()
  const [copy] = local.notes
  assert.deepEqual({ ...local, notes: local.notes.slice(1) }, mine)
  assert.notEqual(copy.id, source.id)
  assert.equal(copy.title, source.title)
  assert.deepEqual(
    copy.blocks.map((b) => b.t),
    types,
  )
  assert.deepEqual(
    copy.blocks.map((b) => b.v),
    source.blocks.map((b) => b.v),
  )
  assert.equal(copy.blocks[7].d, true)
  assert.equal(copy.blocks[8].d, false)
  assert(!copy.blocks.some((b) => b.st))
  assert(!copy.lock && !copy.pin && !copy.remind && !copy.folder && !copy.smart)
  assert.deepEqual(copy.share, {})
  assert.deepEqual(copy.tags, [])
  assert.doesNotMatch(state.value, /secret|changed in the DOM/)
  assert.equal((await plan(foreign, 9)).entries.length, 0)
  const localEditor = structuredClone(mine)
  localEditor.notes[0].title = '尚未儲存的本機草稿'
  const joined = merge(mine, localEditor, local)
  assert(!joined.issue)
  assert.equal(joined.db.notes.length, 2)
  assert(joined.db.notes.some((n) => n.title === '尚未儲存的本機草稿'))
  assert(joined.db.notes.some((n) => n.id === copy.id))
})

test('same content, same identifiers, normalized title collisions, replay and new revisions', async () => {
  const original = note(1),
    duplicate = note(2)
  const { state, plan, read } = device(book([original, duplicate, note(3, { title: '開會 １ (r8)' })]))
  const remote = book([
    note(1, { blocks: [{ t: 'p', v: '雲端修訂' }] }),
    duplicate,
    note('other', { title: '開會 1' }),
    note(66),
  ])
  const a = await plan(remote, 8)
  assert.equal(a.same, 1)
  assert.deepEqual(
    a.entries.map((e) => e.title),
    ['開會 1 (r8 · 2)', '開會 1 (r8 · 3)', '開會 66'],
  )
  assert.equal(a.entries[0].local.text, '茶水 1')
  assert.equal(a.entries[0].remote.text, '雲端修訂')
  a.apply(keys(a).slice(0, 1))
  const db = read()
  db.notes[0].title = '取回後改名'
  state.value = JSON.stringify(db)
  assert.equal((await plan(remote, 9)).entries.length, 2)
  remote.notes[0].blocks[0].v = '下一版'
  assert.equal((await plan(remote, 9)).entries.length, 3)
  db.notes[0].lock = true
  state.value = JSON.stringify(db)
  const after = await plan(remote, 10)
  assert.equal(after.entries.length, 2)
  assert.doesNotMatch(JSON.stringify(after), /下一版|取回後改名/)
})

test('a stale, cross-account, repeated, oversized or unauthorized selection cannot change the notebook', async () => {
  const n = note(1)
  for (const reason of [
    'empty',
    'unseen',
    'duplicate',
    'tooMany',
    'wrongMode',
    'changed',
    'account',
    'beforeWrite',
    'failure',
  ]) {
    const { plan, host, state } = device(book([n]))
    const remote = book(Array.from({ length: 51 }, (_, i) => note('fresh' + i)))
    const result = await plan(remote)
    const ids = keys(result)
    if (reason === 'changed') state.value = JSON.stringify(book([{ ...n, lock: true }]))
    if (reason === 'account') state.auth = false
    if (reason === 'beforeWrite') {
      let n = 0
      host.current = () => ++n < 2
    }
    if (reason === 'failure')
      host.write = () => {
        throw Error('out of space')
      }
    const before = state.value
    const request = { empty: [], unseen: ['f'.repeat(64)], duplicate: [ids[0], ids[0]], tooMany: ids }[
      reason
    ] || [ids[0]]
    assert.throws(() => result.apply(request, reason === 'wrongMode'))
    assert.equal(state.count, 0)
    assert.equal(state.value, before)
  }
  const { plan, state } = device()
  const batch = await plan(
    book(Array.from({ length: 50 }, (_, n) => note(n, { blocks: [{ t: 'p', v: '字'.repeat(15000) + n }] }))),
  )
  assert.throws(() => batch.apply(keys(batch)), code('SAVE_MERGE_LIMIT'))
  assert.equal(state.value, null)
  const accepted = await plan(book(Array.from({ length: 50 }, (_, n) => note(n))))
  accepted.apply(keys(accepted))
  assert.equal(state.count, 1)
  assert(valid(JSON.parse(state.value)))
})

test('legacy, duplicate and unreadable records cannot wipe a notebook. Empty snapshots add nothing.', async () => {
  for (const invalid of [
    book([note(2), note(2)]),
    book([], { v: 1 }),
    book([{}]),
    { v: 2 },
    book([], { vers: { x: 'secret' } }),
  ]) {
    await assert.rejects(() => device(invalid).plan(book([note(4)])), code('SAVE_NOTE_FORMAT'))
    await assert.rejects(() => device().plan(invalid), code('SAVE_NOTE_FORMAT'))
  }
  const { host, plan, state } = device(book([note(5)]))
  await assert.rejects(() => compareNotes(host, '{}xyz', 1), code('SAVE_NOTE_FORMAT'))
  await assert.rejects(
    () => compareNotes(host, 'x'.repeat(12 * 1024 * 1024 + 1), 1),
    code('SAVE_MERGE_LIMIT'),
  )
  assert.equal((await plan(null)).entries.length, 0)
  assert.equal(state.count, 0)
})

test('purging hides the entire family, including a prior cloud copy, without a shared index of titles', async () => {
  const one = note(110)
  const remote = book([one])
  const { plan, read, state } = device()
  const a = await plan(remote)
  a.apply(keys(a))
  const db = read()
  db.notes[0].del = 1
  const cleared = window.WarmthNoteMerge.prune(db, () => true).db
  assert.doesNotMatch(JSON.stringify(cleared), /開會|茶水/)
  state.value = JSON.stringify(cleared)
  const other = { ...one, title: '只在舊版' }
  assert.equal((await plan(book([other]))).entries.length, 0)
  const old = { ...db.notes[0], del: 0 }
  const hidden = book([], { purgedIds: [one.id] })
  assert.equal((await device(hidden).plan(book([old]))).entries.length, 0)
  assert.equal((await device().plan(book([old], { purgedIds: [one.id] }))).entries.length, 0)
  assert.equal((await device().plan(book([one, { ...one, id: 'duplicated' }]))).entries.length, 1)
})

test('notebook replacement must not change hidden fields or normalize unsupported numbers', async () => {
  const mine = book([note(9, { lock: true, title: ' "海 報" \\ 設 計 ' })])
  const { plan, state, read } = device(mine)
  const cloud = book([note(1)])
  for (const suffix of [',"x":9007199254740993', ',"x":1e500', ',"x":1000,"x":2000', ',"v":2']) {
    state.value = JSON.stringify(mine).slice(0, -1) + suffix + '}'
    await assert.rejects(() => plan(cloud), code('SAVE_NOTE_FORMAT'))
    assert.equal(state.count, 0)
  }
  state.value = JSON.stringify(mine, null, 2) + '\n'
  const b = await plan(cloud)
  b.apply(keys(b))
  assert.deepEqual(read().notes[1], mine.notes[0])
})

test('a stale owner or edit between batches stops the preview, release invalidates unused picks', async () => {
  const cloud = book(Array.from({ length: 165 }, (_, i) => note('new' + i)))
  for (const what of ['signout', 'localEdit']) {
    const { host, state, plan } = device()
    let work = 0
    host.hash = async (text) => {
      if (++work === 17) {
        if (what === 'signout') state.auth = false
        else state.value = JSON.stringify(book([note(9, { lock: true })]))
      }
      return hash(text)
    }
    await assert.rejects(() => plan(cloud), code('SAVE_STALE'))
    assert.equal(state.count, 0)
    if (what === 'signout') assert(work <= 48)
  }
  const { plan, state } = device()
  const p = await plan(cloud)
  const check = keys(p).slice(0, 1)
  p.release()
  assert(!p.current())
  assert.throws(() => p.apply(check), code('SAVE_STALE'))
  assert.equal(state.count, 0)
})
test('only one eligible local namesake can be shown beside a remote record', async () => {
  const shared = '讀書會海報'
  const source = book([note(1, { title: shared })])
  const n = note(2, { title: shared })
  const alt = note(3, { title: shared })
  const p = await device(book([n])).plan(source)
  assert.equal(p.entries[0].local.text, n.blocks[0].v)
  assert.equal(p.entries[0].title, shared + ' (r5)')
  const many = await device(book([n, alt])).plan(source)
  assert.equal(many.entries[0].local, undefined)
  const locked = await device(book([{ ...n, lock: true }])).plan(source)
  assert.equal(locked.entries[0].local, undefined)
  assert.equal(locked.entries[0].title, shared)
})

test('history filters newer protected originals and related copies without introducing current titles', async () => {
  const phone = device(book([note('here', { title: '私下補筆', lock: true }), note('old')]))
  const selected = book(
    ['here', 'old', 'locker', 'arch', 'gone', 'journal', 'shared', 'purged', 'peer', 'copy', 'ok'].map((i) =>
      note(i, { title: '舊版 ' + i }),
    ),
  )
  selected.notes.find((n) => n.id === 'entryold').arch = true
  const origin = hash(JSON.stringify(['memo', 'entrypeer'])).slice(0, 28)
  const head = book(
    [
      note('head', { title: 'HEAD ONLY' }),
      note('locker', { lock: true }),
      note('arch', { arch: true }),
      note('gone', { del: 100 }),
      note('journal', { smart: 'diary' }),
      note('shared', { share: { friend: 'visible' } }),
      note('branch', { id: 'ncb' + origin + '_' + '3'.repeat(32), lock: true }),
      note('copy', { title: 'NEWEST_COPY', blocks: [{ id: 'a', t: 'p', v: 'newest text' }] }),
    ],
    { purgedIds: ['entrypurged'] },
  )
  const preview = await compareNotes(phone.host, JSON.stringify(selected), 8, JSON.stringify(head))
  assert.deepEqual(
    preview.entries.map((x) => x.title),
    ['舊版 copy', '舊版 ok'],
  )
  assert.equal(preview.skipped, 9)
  assert.doesNotMatch(JSON.stringify(preview.entries), /HEAD ONLY|NEWEST|newest|locker|purged|peer|舊版 old/)
  const added = preview.apply([preview.entries[0].stamp])
  assert.equal(added.notes, 1)
  assert.equal(phone.state.count, 1)
  assert.equal(phone.read().notes.length, 3)
  assert.equal(phone.read().notes.find((n) => n.id === added.firstId).title, '舊版 copy')
  assert.equal(phone.read().notes.find((n) => n.id === 'entryhere').lock, true)
  // Two distinct snapshots of identical text have the same copy identity.
  const retry = await compareNotes(phone.host, JSON.stringify(selected), 12, JSON.stringify(head))
  assert.deepEqual(
    retry.entries.map((x) => x.title),
    ['舊版 ok'],
  )
  assert.equal(retry.same, 1)
})
test('malformed current or historical notes, ambiguous duplicate keys and identity changes fail closed', async () => {
  const phone = device()
  const good = JSON.stringify(book([note(1)]))
  for (const bad of [
    '{}',
    '',
    good.replace('"lock":false', '"lock":true,"lock":false'),
    JSON.stringify(book([note(3), note(3)])),
  ]) {
    await assert.rejects(compareNotes(phone.host, good, 1, bad), /SAVE_NOTE_FORMAT/)
    await assert.rejects(compareNotes(phone.host, bad, 1, good), /SAVE_NOTE_FORMAT/)
  }
  const plan = await compareNotes(phone.host, good, 2, JSON.stringify(book([])))
  phone.state.auth = false
  assert.throws(() => plan.apply([plan.entries[0].stamp]), /SAVE_STALE/)
  assert.equal(phone.state.count, 0)
})
test('history rows stay pinned across deletion, retention, identity changes and revision reuse', async () => {
  const { verifyHistoryRow, verifyHistoryList } = await import('../../yw-cloud-notes.mjs')
  const row = { id: 4, rev: 1, size: 3136, created_at: '2026-12-15T04:05:00+00:00', device_name: '平板' }
  const full = { ...row, scope: 'origin', updated_at: row.created_at }
  assert.equal(verifyHistoryRow(full, row, 'origin'), undefined)
  assert.equal(verifyHistoryList([{ ...row, id: 9 }, row], row), undefined)
  for (const change of [
    { id: 5 },
    { size: 1 },
    { created_at: '2026-12-16T04:05:00+00:00' },
    { device_name: 'a' },
    { rev: 2 },
  ]) {
    assert.throws(() => verifyHistoryRow({ ...full, ...change }, row, 'origin'), /SAVE_HISTORY_CHANGED/)
    assert.throws(() => verifyHistoryList([{ ...row, ...change }], row), /SAVE_HISTORY_CHANGED/)
  }
  assert.throws(() => verifyHistoryRow(full, row, 'other'), /SAVE_HISTORY_CHANGED/)
  assert.throws(
    () => verifyHistoryRow({ ...full, updated_at: '2026-12-16T04:05:00+00:00' }, row, 'origin'),
    /SAVE_HISTORY_CHANGED/,
  )
  for (const rows of [[row, row], {}, [], null, [{ ...row, id: 3 }]]) {
    assert.throws(() => verifyHistoryList(rows, row), /SAVE_HISTORY_CHANGED/)
  }
})

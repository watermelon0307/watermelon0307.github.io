// Selective notebook recovery. A note is copied in one local notebook write.
// Keep the original book intact, including its own lock and revision data.
const encoder = new TextEncoder()
const bytes = (text) => encoder.encode(text).byteLength
import { limit, types, plain, sourceId, check, notebook, visible } from './os/notes/book.mjs'
const copyKey = /^ncb([a-f0-9]{28})_[a-f0-9]{32}$/
const stale = 'SAVE_STALE'
// Never make an older cloud copy a way around a local lock or deletion.
// A generated note identifier contains only two opaque digest prefixes.
// They tie future copies to their source across full-device restores.
async function family(hash, id) {
  return copyKey.exec(id)?.[1] || (await hash(JSON.stringify(['memo', id]))).slice(0, 28)
}
function candidate(n) {
  if (
    !visible(n) ||
    !sourceId.test(n.id) ||
    n.sample != null ||
    /^n(?:[1-9]|1[01])$/.test(n.id) ||
    !plain(n.title) ||
    n.title.length > 500 ||
    /[\r\n]/.test(n.title) ||
    n.cover ||
    (n.decos != null && (!Array.isArray(n.decos) || n.decos.length)) ||
    n.blocks.length < 1 ||
    n.blocks.length > 512
  )
    return null
  const blocks = []
  for (const b of n.blocks) {
    if (
      !types.has(b.t) ||
      !plain(b.v) ||
      b.src ||
      b.url ||
      b.href ||
      b.ref ||
      (b.t === 'todo' && b.d != null && typeof b.d !== 'boolean')
    )
      return null
    blocks.push({ t: b.t, v: b.v, ...(b.t === 'todo' ? { d: b.d === true } : {}) })
  }
  if (!n.title.trim() && !blocks.some((b) => b.v.trim())) return null
  const data = JSON.stringify([n.title, blocks])
  if (bytes(data) > 128 * 1024) return null
  const text = blocks
    .map((b) => {
      const lead =
        b.t === 'todo'
          ? b.d
            ? '☑ '
            : '☐ '
          : b.t === 'bul'
            ? '• '
            : b.t === 'num'
              ? '‣ '
              : b.t === 'quote'
                ? '❯ '
                : ''
      return lead + b.v
    })
    .join('\n')
  const title = n.title.trim()
    ? n.title
    : Array.from(text.trim().split(/[\r\n]/)[0])
        .slice(0, 64)
        .join('')
  return { data, blocks, view: { kind: 'note', title, text } }
}
const fold = (s) => s.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase()
async function plan(host, raw, cloud, rev, currentCloud) {
  const { hash, valid } = host
  let start = performance.now()
  // Bound both the work per turn and the number of pending digests.
  // Recheck the tab, owner and comparison ticket even when a batch was hidden.
  async function batches(items, run) {
    for (let i = 0; i < items.length; i += 48) {
      if (performance.now() - start > 10) {
        if (globalThis.scheduler?.yield) await globalThis.scheduler.yield()
        else await new Promise((next) => setTimeout(next, 0))
        start = performance.now()
      }
      check(host.current(), stale)
      await run(items.slice(i, i + 48))
    }
  }
  const local = notebook(raw, valid, true),
    remote = notebook(cloud, valid, currentCloud !== undefined)
  const protectedIds = new Set(),
    titles = new Set(),
    byId = new Map(),
    exact = new Set()
  const occupied = new Set([...local.notes.map((n) => n.id), ...Object.keys(local.vers || {})])
  const sourceIDs = new Set(remote.notes.map((n) => n.id))
  const named = new Map(),
    groups = new Map()
  const hidden = [...(local.purgedIds || []), ...(remote.purgedIds || [])]
  for (const n of [...local.notes, ...remote.notes]) if (!visible(n)) hidden.push(n.id)
  // Historical recovery is a three-way privacy check. Only the selection
  // can supply visible text. The current cloud book contributes exclusions,
  // never titles or candidates (including copies of the original).
  if (currentCloud !== undefined) {
    const head = notebook(currentCloud, valid, true)
    for (const id of head.purgedIds || []) hidden.push(id)
    for (const n of head.notes) if (!visible(n)) hidden.push(n.id)
  }
  const ids = new Set([...hidden, ...sourceIDs, ...local.notes.map((n) => n.id)])
  await batches([...ids], async (batch) => {
    const tokens = await Promise.all(batch.map((id) => family(hash, id)))
    batch.forEach((id, i) => groups.set(id, tokens[i]))
  })
  for (const id of hidden) protectedIds.add(groups.get(id))
  const records = new Map(),
    counter = new Map()
  let same = 0,
    skipped = 0
  await batches(local.notes, (batch) => {
    for (const n of batch) {
      if (protectedIds.has(groups.get(n.id))) continue
      const row = candidate(n)
      if (!row) continue
      byId.set(n.id, row.view)
      const key = fold(row.view.title)
      titles.add(key)
      named.set(key, named.has(key) ? null : row.view)
      exact.add(row.data)
    }
  })
  async function prepare(n) {
    const origin = groups.get(n.id)
    if (protectedIds.has(origin) || (occupied.has(n.id) && !byId.has(n.id))) {
      skipped++
      return
    }
    const row = candidate(n)
    if (!row) {
      skipped++
      return
    }
    if (exact.has(row.data)) {
      same++
      return
    }
    const stamp = await hash(JSON.stringify(['copy', n.id, row.data]))
    const id = 'ncb' + origin + '_' + stamp.slice(0, 32)
    return { n, row, stamp, id }
  }
  await batches(remote.notes, async (batch) => {
    const ready = await Promise.all(batch.map(prepare))
    for (const entry of ready) {
      if (!entry) continue
      const { n, row, stamp, id } = entry
      if (exact.has(row.data) || occupied.has(id) || records.has(stamp)) {
        same++
        continue
      }
      // A different source object must not be mistaken for the local destination.
      if (!copyKey.test(id) || sourceIDs.has(id)) {
        skipped++
        continue
      }
      const original = row.view.title
      const normalized = fold(original)
      const localMatch = byId.get(n.id) || named.get(normalized)
      let title = original,
        nth = counter.get(normalized) || 1
      while (titles.has(fold(title))) {
        title = original + ' (r' + rev + (nth > 1 ? ' · ' + nth : '') + ')'
        nth++
      }
      counter.set(normalized, nth)
      titles.add(fold(title))
      occupied.add(id)
      const blocks = row.blocks.map((b, i) => ({ id: 'b' + stamp.slice(0, 24) + '_' + i, ...b }))
      const note = {
        id,
        title,
        blocks,
        folder: '',
        smart: '',
        tags: [],
        paper: 'cream',
        decos: [],
        pin: false,
        arch: false,
        lock: false,
        del: 0,
        remind: 0,
        share: {},
        cmts: [],
        sugs: [],
      }
      const view = {
        kind: 'note',
        stamp,
        title,
        remote: row.view,
        local: localMatch || undefined,
        conflict: !!localMatch || original !== title,
        bytes: bytes(JSON.stringify(note)) + 80,
      }
      exact.add(row.data)
      records.set(stamp, { view, note })
    }
  })
  check(host.current() && host.read() === raw, stale)
  return { records, same, skipped }
}

export async function compareNotes(host, cloud, rev, currentCloud) {
  check(Number.isSafeInteger(rev) && rev > 0)
  check(host.current(), stale)
  // Compare immutable storage strings exactly while this dialog is alive.
  // No extra digest pass for each preflight or write.
  let initial = host.read()
  const { records, same, skipped } = await plan(host, initial, cloud, rev, currentCloud)
  cloud = currentCloud = null
  const entries = [...records.values()].map(({ view: r }) => ({
    ...r,
    remote: { ...r.remote },
    local: r.local && { ...r.local },
  }))
  let used = false
  function current() {
    try {
      return !used && host.current() && host.read() === initial
    } catch {
      return false
    }
  }
  function apply(picks, tree = false) {
    check(!used && !tree && host.current(), stale)
    check(
      Array.isArray(picks) &&
        picks.length > 0 &&
        picks.length <= 50 &&
        new Set(picks).size === picks.length &&
        picks.every((id) => records.has(id)),
      stale,
    )
    const picked = picks.map((id) => records.get(id))
    const raw = host.read()
    check(raw === initial, stale)
    const book = notebook(raw, host.valid)
    check(
      picked.reduce((n, row) => n + row.view.bytes, 0) <= 2 * 1024 * 1024 &&
        book.notes.length + picked.length <= 2000,
      'SAVE_MERGE_LIMIT',
    )
    const at = host.now()
    check(Number.isSafeInteger(at) && at > 0, stale)
    const copies = picked.map(({ note }) => ({ ...note, at, made: at, order: -at }))
    book.notes.unshift(...copies)
    check(host.valid(book))
    const next = JSON.stringify(book)
    check(next.length <= limit, 'SAVE_MERGE_LIMIT')
    check(host.current() && host.read() === raw, stale)
    release()
    host.write(next)
    return { notes: copies.length, firstId: copies[0].id }
  }
  function release() {
    used = true
    initial = null
    records.clear()
  }
  return { entries, same, skipped, current, apply, release }
}

// A history row is immutable and may disappear during retention cleanup.
// Pin its server-issued id as well as revision and time. Revisions can be
// reused after an entire cloud save is deleted and then recreated.
export function historyMatches(row, selected) {
  return (
    !!row &&
    !!selected &&
    Number.isSafeInteger(selected.id) &&
    selected.id > 0 &&
    selected.id === row.id &&
    Number.isSafeInteger(selected.rev) &&
    selected.rev > 0 &&
    selected.rev === row.rev &&
    Number.isSafeInteger(selected.size) &&
    selected.size > 0 &&
    selected.size === row.size &&
    selected.device_name === row.device_name &&
    typeof selected.created_at === 'string' &&
    Number.isFinite(Date.parse(selected.created_at)) &&
    row.created_at === selected.created_at
  )
}
export function verifyHistoryRow(full, selected, identity) {
  check(
    historyMatches(full, selected) &&
      !!identity &&
      full.scope === identity &&
      full.updated_at === selected.created_at,
    'SAVE_HISTORY_CHANGED',
  )
}
export function verifyHistoryList(list, selected) {
  check(
    Array.isArray(list) &&
      list.filter((item) => item?.id === selected?.id).length === 1 &&
      list.some((item) => historyMatches(item, selected)),
    'SAVE_HISTORY_CHANGED',
  )
}

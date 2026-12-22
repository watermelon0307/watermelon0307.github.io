// One-time copies to the shared task list. Approval and lookup never need
// a model, a network grant, the title of the note or a full note in SQL.
import { selected, guard, stop, record, validID, plain, exact, tKey } from './book.mjs'
const kinds = new Set(['todo', 'p', 'bul', 'num'])
const eligible = (r) => r.state === 'ready' || r.state === 'removed'
export function open(host) {
  const approvals = new Map()
  function current(signal) {
    guard(host.current() === true && host.writable() === true && !signal?.aborted, 'profile_changed')
  }
  const prune = () => {
    const now = host.clock()
    for (const [key, r] of approvals) if (now >= r.until || now < r.at) approvals.delete(key)
  }
  function inspect(id, expected, chosen) {
    const { n, version, raw } = selected(host, id, expected)
    const rows = [],
      seen = new Set()
    let finished = 0,
      skipped = 0
    for (let i = 0; i < n.blocks.length; i++) {
      const b = n.blocks[i]
      if (validID(b.id)) {
        guard(!seen.has(b.id), 'source_changed')
        seen.add(b.id)
      }
      if (!kinds.has(b.t)) continue
      const todo = b.t === 'todo'
      if (todo && b.d) {
        finished++
        continue
      }
      const title = plain(b.v) ? b.v.trim() : ''
      const dueAt = todo && b.due != null && b.due !== 0 ? b.due : null
      if (
        !validID(b.id) ||
        b.url ||
        b.href ||
        b.src ||
        b.ref ||
        !title ||
        title.length > 120 ||
        /[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(title) ||
        (dueAt !== null && (!Number.isSafeInteger(dueAt) || dueAt <= 0 || dueAt >= Date.UTC(10000, 0, 1)))
      ) {
        skipped++
        continue
      }
      if (chosen && !chosen.has(i)) continue
      const key = host.hash(JSON.stringify(['note-task-v1', id, b.id]))
      rows.push({ index: i, id: 'td_note_' + key.slice(0, 48), title, dueAt, todo })
    }
    if (chosen) guard(chosen.size === rows.length, 'source_changed')
    const prior = host.tasks.noteStates(rows)
    return { raw, finished, skipped, version, rows: rows.map((r, i) => ({ ...r, prior: prior[i] })) }
  }
  const display = (r) => ({
    index: r.index,
    title: r.title,
    dueAt: r.dueAt,
    todo: r.todo,
    state: r.prior.state,
  })
  const digest = (key, rows) => host.hash(JSON.stringify(['note-tasks', key, rows]))
  function request(b, signal) {
    if (!record(b)) stop()
    if (b.op === 'discard') {
      approvals.delete(b.ticket)
      return { ok: true }
    }
    current(signal)
    prune()
    if (b.op === 'read' && exact(b, ['op', 'id'])) {
      const { rows, version, finished, skipped } = inspect(b.id)
      return { version, finished, skipped, items: rows.map(display) }
    }
    if (b.op === 'review') {
      const { id, version, chosen } = b
      if (
        !exact(b, ['op', 'id', 'version', 'chosen']) ||
        !tKey(version) ||
        !Array.isArray(chosen) ||
        !chosen.length ||
        chosen.length > 20 ||
        !chosen.every((i) => Number.isInteger(i) && i >= 0 && i < 2048) ||
        new Set(chosen).size !== chosen.length
      )
        stop()
      const { rows } = inspect(id, version, new Set(chosen))
      guard(
        rows.every((r) => eligible(r.prior)),
        'tasks_changed',
      )
      const ticket = host.uuid(),
        at = host.clock(),
        until = at + 120000,
        proof = digest(ticket, rows)
      while (approvals.size >= 8) approvals.delete(approvals.keys().next().value)
      approvals.set(ticket, { at, until, id, version, chosen: [...chosen], proof })
      return { ticket, proof, until, items: rows.map(display) }
    }
    if (b.op === 'add') {
      guard(exact(b, ['op', 'ticket', 'proof', 'confirm']) && b.confirm === true, 'approval_required')
      const a = approvals.get(b.ticket)
      approvals.delete(b.ticket)
      guard(a && a.proof === b.proof, 'approval_ended')
      const { rows, raw } = inspect(a.id, a.version, new Set(a.chosen))
      guard(rows.every((r) => eligible(r.prior)) && digest(b.ticket, rows) === a.proof, 'tasks_changed')
      const check = () => {
        current(signal)
        guard(host.clock() >= a.at && host.clock() < a.until, 'approval_ended')
        guard(host.memos() === raw, 'source_changed')
        return true
      }
      check()
      return host.tasks.addFromNote(rows, check)
    }
    stop()
  }
  return { request }
}

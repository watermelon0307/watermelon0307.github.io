// Read-through adapter for the current profile. The remote read only
// carries the room id. Calendar data, conflicts and receipts stay local.
import { board } from './link-plans.mjs'
import { availability } from './agenda-availability.mjs'
export { conflicts } from './agenda-availability.mjs'

const fail = (code, status = 409) => {
  throw Object.assign(new Error(code), { status })
}
const check = (ok, code) => {
  if (!ok) fail(code)
}
const uuid = (value) =>
  typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)

function summary(host, p, row) {
  const slots = p.chosen ? [p.starts[p.chosen - 1]] : p.starts
  return availability(q=>host.calendar(q), slots, p.minutes, row ? 'todo:' + row.id : null)
}

export function open(host) {
  const approvals = new Map()
  function valid(signal) {
    return host.current() && !signal?.aborted
  }
  const active = (signal) => check(valid(signal), 'profile_changed')
  function prune() {
    const now = host.clock()
    for (const [id, review] of approvals) if (now >= review.until || now < review.time) approvals.delete(id)
  }
  async function inspect(room, id, signal) {
    active(signal)
    let value
    try {
      value = await host.read(room, signal)
    } catch (error) {
      active(signal)
      fail(
        ['LINK_FORBIDDEN', 'AUTH', 'LINK_GONE'].includes(error?.code) ? 'plan_missing' : 'plan_unavailable',
      )
    }
    active(signal)
    const p = board(value, room).items.find((item) => item.id === id)
    check(p && p.ends > value.now, 'plan_missing')
    let row = null
    if (p.chosen) {
      const key = host.hash(JSON.stringify(['group-appointment-v1', room, id]))
      row = {
        id: 'td_note_meet_' + p.minutes + '_' + key.slice(0, 48),
        title: p.title,
        dueAt: p.starts[p.chosen - 1],
      }
      row.prior = host.tasks.noteStates([row])[0]
    }
    return { p, row }
  }
  function approved(data) {
    const { p, row } = data
    return host.hash(JSON.stringify([p.id, p.title, p.starts, p.chosen, p.minutes, row]))
  }
  const canSave = (state) => state === 'ready' || state === 'removed'
  async function request(b, signal) {
    active(signal)
    prune()
    if (!b || typeof b !== 'object' || Array.isArray(b)) fail('invalid', 400)
    const action = b.action
    if (action === 'drop' || action === 'add') {
      if (
        typeof b.ticket !== 'string' ||
        Object.keys(b).length !== (action === 'add' ? 3 : 2) ||
        (action === 'add' && b.confirm !== true)
      )
        fail('invalid', 400)
      const approval = approvals.get(b.ticket)
      approvals.delete(b.ticket)
      if (action === 'drop') return { discarded: true }
      check(approval, 'approval_ended')
      const { room, id } = approval
      const current = await inspect(room, id, signal)
      active(signal)
      check(host.writable(), 'read_only')
      check(current.row && approved(current) === approval.fingerprint, 'plan_changed')
      const within = () => host.clock() >= approval.time && host.clock() < approval.until
      check(within(), 'approval_ended')
      // Include the fresh choice and the deletion marker in the same
      // transaction. A changed, completed or removed task cannot be overwritten.
      const receipt = host.tasks.addMeeting(current.row, () => valid(signal) && host.writable() && within())
      check(receipt.created === 1, 'plan_changed')
      return { saved: true }
    }
    if (!['check', 'review'].includes(action) || Object.keys(b).length !== 3 || !uuid(b.id) || !uuid(b.room))
      fail('invalid', 400)
    const { room, id } = b
    const data = await inspect(room, id, signal)
    active(signal)
    const { p, row } = data
    const result = { id, chosen: p.chosen, title: p.title, starts: p.starts, minutes: p.minutes }
    if (action === 'check') return { ...result, counts: summary(host, p, row) }
    check(!!row, 'not_confirmed')
    const state = row.prior.state
    if (!canSave(state)) return { ...result, state }
    check(host.writable(), 'read_only')
    const ticket = host.uuid(),
      time = host.clock()
    if (approvals.size >= 12) approvals.delete(approvals.keys().next().value)
    approvals.set(ticket, { room, id, time, until: time + 120000, fingerprint: approved(data) })
    return { ...result, state, ticket }
  }
  return { request }
}

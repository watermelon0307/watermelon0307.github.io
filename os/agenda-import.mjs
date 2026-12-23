// The source is supplied anew by the active file picker, never saved to
// settings, a log, or the approvals. Neither approval step calls a model.
import { parse, fail, MAX_SELECTED } from './agenda-ics.mjs'
import { compareStarts } from './agenda-availability.mjs'

const shapes = {
  read: ['text', 'time'],
  review: ['text', 'time', 'ticket', 'chosen'],
  compare: ['text', 'time', 'ticket', 'proof', 'minutes'],
  omit: ['text', 'time', 'ticket', 'proof', 'slot'],
  add: ['text', 'time', 'ticket', 'proof', 'confirm'],
  discard: ['ticket'],
}
function checkShape(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b) || !Object.hasOwn(b, 'op')
    || typeof b.op !== 'string' || !Object.hasOwn(shapes, b.op)) fail('input')
  const withRange = Object.hasOwn(b,'range')
  if (withRange && (b.op === 'discard' || b.range === undefined)) fail('input')
  const keys = withRange ? [...shapes[b.op], 'range'] : shapes[b.op]
  if (Object.keys(b).length !== keys.length + 1 || keys.some(k => !Object.hasOwn(b, k))) fail('input')
}
function guard(ok) {
  if (!ok) fail('changed', 409)
}
function eligible(row) {
  return row.prior && ['ready', 'removed'].includes(row.prior.state)
}
function display(r) {
  const {slot, reason, title, day, dueAt, allDay, source, occurrence} = r
  if (r.expandable) return {slot, reason, title, expandable:true}
  if (reason === 'outside') return {slot, reason, title}
  const key = occurrence ? {slot, occurrence} : {slot}
  if (reason === 'time') return {...key, reason, title, day, allDay}
  if (reason) return {...key, reason}
  return {...key, title, dueAt, allDay, source, state: r.prior.state}
}

export function open(host) {
  const tickets = new Map()
  const digest = values => host.hash(JSON.stringify(values))
  const current = signal => {
    if (signal?.aborted) fail('stopped', 409)
    if (host.current() !== true || host.writable() !== true) fail('profile_changed', 409)
  }
  function valid(lease) {
    const now = host.clock()
    return !!lease && now >= lease.at && now < lease.until
  }
  function issue(version, slots, comparison, deadline) {
    // Checking another window must never extend the original approval.
    const at = host.clock(), until = deadline ?? at + (slots ? 120000 : 300000)
    guard(at < until)
    const ticket = host.uuid()
    const proof = slots ? digest([ticket, version, slots, until, comparison]) : undefined
    for (const [id, value] of tickets) if (!valid(value)) tickets.delete(id)
    while (tickets.size >= 8) tickets.delete(tickets.keys().next().value)
    tickets.set(ticket, {at, until, version, slots, proof, comparison})
    return slots ? {ticket, until, proof} : {ticket, until}
  }
  function inspect({text, time, range}, zone) {
    if (typeof time !== 'string') fail('time')
    const tasks = []
    const rows = parse(text, zone, time, range).map(event => {
      const {uid, ...row} = event
      if (row.reason) return row
      // A supported rule has at most one occurrence per source day.
      // Keep that identity across overlapping ranges, title, reminder-time
      // or device-zone changes. Never change IDs for existing single events.
      const identity = row.occurrence ? ['ics/series/v1',uid,row.occurrence] : ['ics/v1',uid]
      row.id = 'td_note_ics_' + digest(identity).slice(0, 48)
      tasks.push(row)
      return row
    })
    const prior = host.tasks.calendarStates(tasks)
    tasks.forEach((row, i) => { row.prior = prior[i] })
    // Bind both the complete source and the SQLite comparison (including
    // deletion revisions) so skipped rows cannot change after review.
    const window = range && [range.from,range.through]
    return {rows, version: digest([host.hash(text), time, zone, rows, window])}
  }
  function request(b, signal) {
    checkShape(b)
    if (b.op === 'discard') {
      tickets.delete(b.ticket)
      return {ok: true}
    }
    current(signal)
    const zone = host.zone()
    if (!zone || typeof zone !== 'string') fail('zone')
    const check = lease => {
      current(signal)
      guard(zone === host.zone() && (!lease || valid(lease)))
      return true
    }
    if (b.op === 'read') {
      const {rows, version} = inspect(b, zone)
      check()
      return {items: rows.map(display), zone, ...issue(version)}
    }
    const lease = tickets.get(b.ticket)
    tickets.delete(b.ticket)
    guard(valid(lease))
    const approving = b.op === 'add'
    const comparing = b.op === 'compare'
    const omitting = b.op === 'omit'
    if (approving || comparing || omitting) {
      guard(lease.slots && b.proof === lease.proof)
      if (approving) guard(b.confirm === true)
      if (omitting && (!lease.comparison || lease.slots.length < 2 ||
          !Number.isSafeInteger(b.slot) || !lease.slots.includes(b.slot))) fail('selection')
      if (comparing && ![1, 30, 60, 120].includes(b.minutes)) fail('input')
    } else {
      guard(!lease.slots)
      if (!Array.isArray(b.chosen) || !b.chosen.length || b.chosen.length > MAX_SELECTED ||
          !b.chosen.every(Number.isSafeInteger) || new Set(b.chosen).size !== b.chosen.length) fail('selection')
    }
    const {rows, version} = inspect(b, zone)
    guard(version === lease.version)
    // Narrow a checked selection by exactly one. Never allow an unchecked
    // row to be added back under the same approval, even with a valid UID.
    const slots = omitting ? lease.slots.filter(slot => slot !== b.slot) :
      lease.slots || [...b.chosen].sort((a, b) => a - b)
    const selected = slots.map(i => rows[i])
    if (!selected.every(r => r && eligible(r))) fail('selection')
    check(lease)
    if (comparing || lease.comparison) {
      const minutes = comparing ? b.minutes : lease.comparison.minutes
      let counts
      try {
        counts = compareStarts(host.calendar, selected.map(r => r.dueAt), minutes)
      } catch {
        check(lease)
        fail('calendar_unavailable', 409)
      }
      check(lease)
      // Retain only the check window and a digest of what was displayed.
      // Never put an existing calendar ID, time, name or title in this reply.
      const summary = digest(counts)
      if (comparing || omitting || summary !== lease.comparison.summary) {
        const items = selected.map((r, i) => ({...display(r), busy: counts[i]}))
        return {items, zone, minutes, changed: approving,
          ...issue(version, slots, {minutes, summary}, lease.until)}
      }
    }
    if (!approving) return {items: selected.map(display), zone, ...issue(version, slots)}
    // Synchronous through the local SQLite transaction. The transaction
    // repeats the duplication, consent, identity and expiry checks.
    return host.tasks.addFromCalendar(selected, () => check(lease))
  }
  return Object.freeze({request})
}

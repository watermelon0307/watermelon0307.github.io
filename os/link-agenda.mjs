// Read-through adapter for the current profile. The remote read only
// carries the room id. Calendar data, conflicts and receipts stay local.
import { board, phase, isProposal, optionsFor } from './link-plans.mjs'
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

// A slot uses elapsed minutes. Project them onto the character's clock,
// including midnight and repeated or skipped hours. Cache only within
// this comparison. A missing or invalid schedule cannot grant free time.
export function guestWindows(starts, minutes, wall, grid) {
  check(Array.isArray(starts) && starts.length > 0 && starts.length <= 48 &&
    Number.isInteger(minutes) && minutes > 0 && minutes <= 180, 'guest_unavailable')
  const days = new Map()
  const local = (instant) => {
    const t = wall(instant)
    check(Number.isSafeInteger(t) && t > 0 && !(t % 60000), 'guest_unavailable')
    return t
  }
  return starts.map((at) => {
    check(Number.isSafeInteger(at) && at > 0 && !(at % 60000), 'guest_unavailable')
    const first = local(at)
    const regular = local(at + (minutes - 1) * 60000) - first === (minutes - 1) * 60000
    let confidence = 2
    for (let i = 0; i < minutes; i++) {
      const when = regular ? first + i * 60000 : local(at + i * 60000)
      const day = Math.floor(when / 86400000)
      if (!days.has(day)) {
        const values = grid(new Date(when).toISOString().slice(0, 10))
        check(values instanceof Uint8Array && values.length === 1440, 'guest_unavailable')
        days.set(day, values)
      }
      const v = days.get(day)[(when / 60000) % 1440]
      check(v <= 2, 'guest_unavailable')
      confidence = Math.min(confidence, v)
    }
    return ['busy', 'routine', 'saved'][confidence]
  })
}

function guestRef(g) {
  return g && typeof g === 'object' && !Array.isArray(g) && Object.keys(g).length === 5 &&
    uuid(g.owner) && uuid(g.epoch) &&
    typeof g.character === 'string' && /^[a-zA-Z0-9_-]{1,96}$/.test(g.character) &&
    typeof g.key === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(g.key) &&
    typeof g.name === 'string' && g.name.length > 0 && g.name.length <= 24 &&
    !/[\p{Cc}\p{Cs}]/u.test(g.name)
}

function summary(host, p, row) {
  const slots = p.chosen ? [p.starts[p.chosen - 1]] : p.starts
  return availability(q=>host.calendar(q), slots, p.minutes, row ? 'todo:' + row.id : null)
}

export function open(host) {
  const approvals = new Map()
  let salt
  function valid(signal) {
    return host.current() && !signal?.aborted
  }
  const active = (signal) => check(valid(signal), 'profile_changed')
  function prune() {
    const now = host.clock()
    for (const [id, review] of approvals) if (now >= review.until || now < review.time) approvals.delete(id)
  }
  async function roomBoard(room, signal) {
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
    return board(value, room)
  }
  // Check the inviter's own seat under current room consent. Use the
  // same proof before proposing starts and before marking a local vote.
  async function checkInvitation(room, guest, born, zone, signal) {
    // The server sees only the room. A roster change, revoked sharing
    // or a replaced invitation invalidates the whole comparison.
    let proof
    try {
      proof = await host.participants(room, signal)
    } catch {
      active(signal)
      fail('plan_unavailable')
    }
    active(signal)
    const { info, scope } = proof || {}
    const invited = (g) => g?.owner === guest.owner && g.key === guest.key && g.name === guest.name
    check(info?.id === room && info.kind === 'group' && info.me?.id === guest.owner &&
      Array.isArray(info.guests) && info.guests.some(g => g?.mine === true && invited(g)) &&
      scope?.epoch === guest.epoch && scope.enabled === true && scope.consent === true &&
      Array.isArray(scope.guests) && scope.guests.some(invited) &&
      host.seat(room, guest) === born && zone === Intl.DateTimeFormat().resolvedOptions().timeZone,
      'guest_unavailable')
  }
  function guestSlots(room, guest, born, query, minutes, signal) {
    try {
      const { wall, grid } = host.schedule(room, guest, born)
      return guestWindows(query, minutes, wall, grid)
    } catch {
      active(signal)
      fail('guest_unavailable')
    }
  }
  async function checkGuest(b, signal) {
    if (Object.keys(b).length !== 6 || !uuid(b.room) || !uuid(b.id) || !guestRef(b.guest) ||
        !Number.isSafeInteger(b.vote) || b.vote < 0 || typeof b.audienceVersion !== 'string' ||
        !/^[a-f0-9]{32}$/.test(b.audienceVersion)) fail('invalid', 400)
    const { room, id, audienceVersion, vote } = b
    const guest = { ...b.guest }
    const born = host.seat?.(room, guest)
    check(Number.isSafeInteger(born) && born > 0, 'guest_unavailable')
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    await checkInvitation(room, guest, born, zone, signal)
    // Read the poll last so we never use client-provided times, a poll
    // already decided during the roster read, or a newer ballot.
    const value = await roomBoard(room, signal)
    active(signal)
    const p = value.items.find(item => item.id === id)
    check(p, 'plan_missing')
    check(zone && zone === Intl.DateTimeFormat().resolvedOptions().timeZone &&
      value.audienceVersion === audienceVersion && p.vote === vote &&
      phase(p, value.now) === 'open', 'plan_changed')
    check(host.seat(room, guest) === born, 'guest_unavailable')
    const { title, starts, minutes, chosen } = p
    const role = guestSlots(room, guest, born, starts, minutes, signal)
    const counts = summary(host, p, null).map(({ overlap, day }, i) => ({ overlap, day, guest: role[i] }))
    active(signal)
    check(host.seat(room, guest) === born, 'guest_unavailable')
    // Bind two reads to the same local role without returning its key
    // or creation time. Other people's votes need not reset this form.
    salt ||= host.uuid()
    const revision = host.hash(JSON.stringify([salt, 'vote', room, id, vote, audienceVersion,
      guest.owner, guest.character, guest.key, guest.epoch, born, starts, minutes]))
    return { id, title, starts, minutes, chosen, zone, counts, revision }
  }
  async function suggest(b, signal) {
    const together = b.action === 'suggestGuest'
    if (
      !uuid(b.room) ||
      typeof b.audienceVersion !== 'string' ||
      !/^[a-f0-9]{32}$/.test(b.audienceVersion) ||
      Object.keys(b).length !== (together ? 6 : 5) ||
      (together && !guestRef(b.guest)) ||
      !isProposal(b.starts, b.minutes)
    ) fail('invalid', 400)
    // Validate before using the network. Do not depend on the client
    // wall clock for the five-minute lead time or maximum booking date.
    const { room, audienceVersion, minutes } = b
    const starts = [...b.starts]
    const guest = together ? { ...b.guest } : null
    const born = guest && host.seat?.(room, guest)
    if (guest) check(Number.isSafeInteger(born) && born > 0, 'guest_unavailable')
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const remote = await roomBoard(room, signal)
    active(signal)
    check(remote.audience >= 2 && remote.audienceVersion === audienceVersion, 'plan_changed')
    check(zone && zone === Intl.DateTimeFormat().resolvedOptions().timeZone, 'plan_changed')
    if (guest) {
      await checkInvitation(room, guest, born, zone, signal)
      active(signal)
    }
    const options = optionsFor(starts, minutes, remote.now)
    check(options, 'time_changed')
    const query = [...new Set([...starts, ...options.flat()])].sort((a, b) => a - b)
    const role = guest && guestSlots(room, guest, born, query, minutes, signal)
    const counts = availability(q => host.calendar(q), query, minutes)
    active(signal)
    if (guest) check(host.seat(room, guest) === born, 'guest_unavailable')
    const busy = new Map(query.map((at, i) => [at, !role ? counts[i] : {
      day: counts[i].day, mine: !!counts[i].overlap, guest: role[i],
      overlap: counts[i].overlap || role[i] === 'busy',
    }]))
    const rows = starts.map((at, i) => {
      const { overlap, day } = busy.get(at)
      const free = overlap ? options[i].filter(time => !busy.get(time).overlap) : []
      return {
        at,
        overlap: !!overlap,
        day: !!day,
        ...(guest ? { guest: busy.get(at).guest, mine: busy.get(at).mine } : {}),
        alternatives: free.slice(0, 2).map(start => ({
          start, day: !!busy.get(start).day,
          ...(guest ? { guest: busy.get(start).guest } : {}),
        })),
      }
    })
    // A newly created local role may reuse a deleted role's identifier,
    // name and even the same timetable. Bind the two reads to one local
    // profile without disclosing its creation date or retaining a roster.
    const result = { rows, minutes, zone, now: remote.now }
    if (guest) {
      salt ||= host.uuid()
      result.revision = host.hash(JSON.stringify([salt, room, guest.owner, guest.character, guest.key,
        guest.epoch, born, starts, minutes]))
    }
    return result
  }
  async function inspect(room, id, signal) {
    const value = await roomBoard(room, signal)
    active(signal)
    const p = value.items.find((item) => item.id === id)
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
    if (action === 'checkGuest') return checkGuest(b, signal)
    if (action === 'suggest' || action === 'suggestGuest') return suggest(b, signal)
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

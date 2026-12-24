// Corrections bind the local profile to an authenticated answer, not to its
// text. Only the four source coordinates are accepted by the remote reader.
const fail = (code, status = 409) => {
  throw Object.assign(Error(code), { status })
}
const check = (ok, code = 'room_changed') => {
  if (!ok) fail(code)
}
const record = (o) => !!o && typeof o === 'object' && !Array.isArray(o)
const exact = (o, fields) =>
  record(o) && Object.keys(o).length === fields.length && fields.every((k) => Object.hasOwn(o, k))
const id = (s) => typeof s === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/u.test(s)
const text = (s, n) =>
  typeof s === 'string' &&
  s.length <= n &&
  !/[\p{Cs}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(s)
const validSource = (d) =>
  exact(d, ['room', 'epoch', 'id', 'owner', 'key', 'character']) &&
  id(d.room) &&
  id(d.epoch) &&
  id(d.owner) &&
  Number.isSafeInteger(d.id) &&
  d.id > 0 &&
  text(d.key, 80) &&
  d.key.trim() &&
  text(d.character, 96) &&
  /^[a-zA-Z0-9_-]+$/u.test(d.character)
const lifetime = 120000
const supports = (p) =>
  (exact(p, ['style', 'wpm', 'ties']) ||
    (exact(p, ['style', 'wpm', 'ties', 'brief']) && text(p.brief, 240) && p.brief.trim().length > 0)) &&
  text(p.style, 180) &&
  [0, 60, 70, 80].includes(p.wpm) &&
  record(p.ties) &&
  Object.entries(p.ties).every(([k, v]) => /^(member:|guest:member:)/u.test(k) && text(k, 260) && text(v, 80))

export function open(host) {
  const sessions = new Map()
  const digest = (v) => host.hash(JSON.stringify(v))
  function current(signal) {
    check(!signal?.aborted && host.current(), 'profile_changed')
    check(host.writable(), 'read_only')
  }
  function revoke(ticket) {
    const s = sessions.get(ticket)
    if (s) clearTimeout(s.timer)
    sessions.delete(ticket)
  }
  function prune() {
    const t = host.clock()
    for (const [k, v] of sessions) if (t < v.start || t - v.start >= lifetime) revoke(k)
  }
  function issue(entry) {
    prune()
    while (sessions.size >= 8) revoke(sessions.keys().next().value)
    const ticket = host.uuid()
    const timer = setTimeout(() => revoke(ticket), lifetime)
    timer.unref?.()
    sessions.set(ticket, { ...entry, start: host.clock(), timer })
    return ticket
  }
  function active(ticket, s) {
    prune()
    check(s && sessions.get(ticket) === s && !s.used, 'approval_ended')
  }
  function local(d, signal) {
    current(signal)
    const seat = host.seat(d)
    check(seat && text(seat.name, 24) && seat.name.trim(), 'role_changed')
    check(seat.profile === null || supports(seat.profile), 'profile_invalid')
    return seat
  }
  async function snapshot(d, signal) {
    const before = digest(local(d, signal))
    let info
    try {
      info = await host.read({ p_room: d.room, p_id: d.id, p_key: d.key, p_epoch: d.epoch }, signal)
    } catch (e) {
      current(signal)
      if (e?.code === 'MISSING') fail('not_ready')
      if (e?.code === 'AUTH' || e?.code === 'LINK_NO_PROFILE') fail('profile_changed')
      if (e?.code?.startsWith('LINK_')) fail('consent_changed')
      fail('unavailable', 503)
    }
    const seat = local(d, signal)
    check(before === digest(seat), 'role_changed')
    check(
      info?.room === d.room &&
        info.epoch === d.epoch &&
        info.owner === d.owner &&
        info.id === d.id &&
        Array.isArray(info.guests) &&
        Array.isArray(info.members),
    )
    const mine = info.guests.filter((g) => g.mine)
    check(
      mine.length === 1 && mine[0].owner === d.owner && mine[0].key === d.key && mine[0].name === seat.name,
      'role_changed',
    )
    const peers = host.peers(info)
    check(
      peers.length === info.members.length + info.guests.length - 1 &&
        peers.filter((p) => p.me).length === 1 &&
        peers.some((p) => p.me && p.id === d.owner && !p.bot) &&
        peers.every((p) => p.joined && p.label && p.key && !(p.bot && p.owner === d.owner)) &&
        new Set(peers.map((p) => p.key)).size === peers.length,
    )
    const who = peers.find((p) => !p.bot && p.id === info.asker)
    check(info.asker === null || who)
    return { peers, seat, roster: digest(info), suggested: who?.key || '' }
  }
  const profile = (s) => s.profile || { wpm: 0, style: '', ties: {} }
  function review(s, b, signal) {
    const seat = local(s.d, signal)
    check(digest(seat) === s.local, 'role_changed')
    const p = profile(seat)
    if (
      !text(b.target, 260) ||
      !text(b.tie, 80) ||
      !text(b.style, 180) ||
      /[\r\n]/.test(b.tie) ||
      (!b.target ? b.tie !== '' : !s.keys.includes(b.target))
    )
      fail('bad_input', 400)
    const tie = b.tie.trim(),
      style = b.style.trim()
    const old = b.target ? p.ties[b.target] || '' : ''
    check(old !== tie || p.style !== style, 'unchanged')
    const change = { target: b.target, style, tie }
    s.change = change
    s.proof = host.uuid()
    return { proof: s.proof, previous: old, oldStyle: p.style, ...change }
  }
  async function write(b, s, signal, undo) {
    const { d } = s
    const { seat, roster } = await snapshot(d, signal)
    current(signal)
    // Recheck after the last await and consume before persistence. Two
    // confirmations racing, even with identical data, get at most one write.
    active(b.ticket, s)
    check(b.proof === s.proof && typeof b.proof === 'string' && b.proof, 'approval_ended')
    check(roster === s.roster)
    check(digest(seat) === s.local, 'role_changed')
    const p = profile(seat),
      { target, tie, style } = s.change
    let ties = { ...p.ties }
    if (target) {
      if (undo && s.position >= 0 && !Object.hasOwn(ties, target)) {
        const entries = Object.entries(ties)
        entries.splice(s.position, 0, [target, tie])
        ties = Object.fromEntries(entries)
      } else if (tie || (undo && s.position >= 0)) ties[target] = tie
      else delete ties[target]
    }
    const next = undo && s.remove ? null : { ...p, style, ties }
    s.used = true
    revoke(b.ticket)
    current(signal)
    const fresh = local(d, signal)
    check(digest(fresh) === s.local, 'role_changed')
    check(host.replace(d, fresh, next), 'save_failed')
    if (undo) return { restored: true }
    const previous = { target, tie: target ? p.ties[target] || '' : '', style: p.style }
    const proof = host.uuid()
    const ticket = issue({
      d,
      roster,
      proof,
      change: previous,
      undo: true,
      position: Object.keys(p.ties).indexOf(target),
      remove: seat.profile === null,
      local: digest({ ...seat, profile: next }),
    })
    return { saved: true, ticket, proof }
  }
  async function request(b, signal) {
    current(signal)
    prune()
    if (b?.op === 'open' && exact(b, ['op', 'source']) && validSource(b.source)) {
      const d = { ...b.source }
      const { peers, seat, roster, suggested } = await snapshot(d, signal)
      current(signal)
      check(digest(seat) === digest(local(d, signal)), 'role_changed')
      const p = profile(seat)
      const ticket = issue({ d, roster, keys: peers.map((p) => p.key), local: digest(seat) })
      return {
        ticket,
        suggested,
        name: seat.name,
        style: p.style,
        wpm: p.wpm,
        peers: peers.map(({ key, label, bot, by, me, host }) => ({
          key,
          label,
          bot: !!bot,
          by: by || '',
          me: !!me,
          host: !!host,
          tie: p.ties[key] || '',
        })),
      }
    }
    if (!id(b?.ticket)) fail('bad_input', 400)
    if (b.op === 'drop' && exact(b, ['op', 'ticket'])) {
      revoke(b.ticket)
      return { dropped: true }
    }
    const s = sessions.get(b.ticket)
    active(b.ticket, s)
    if (b.op === 'review' && !s.undo && exact(b, ['op', 'ticket', 'target', 'style', 'tie']))
      return review(s, b, signal)
    if (
      ((b.op === 'save' && !s.undo) || (b.op === 'undo' && s.undo)) &&
      exact(b, ['op', 'ticket', 'proof', 'confirm']) &&
      b.confirm === true &&
      id(b.proof) &&
      b.proof === s.proof
    )
      return write({ ...b }, s, signal, !!s.undo)
    fail('bad_input', 400)
  }
  return { request }
}

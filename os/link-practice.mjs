// An owner can rehearse one hypothetical line. This adapter has no
// transcript, posting capability, away card writer or persistent store.
import { privateModel } from './shared/private-model.mjs'
const fail = (code, status = 409) => {
  throw Object.assign(Error(code), { status })
}
const check = (ok, code = 'room_changed') => {
  if (!ok) fail(code)
}
const exact = (v, keys) =>
  v &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  Object.keys(v).length === keys.length &&
  keys.every((k) => Object.hasOwn(v, k))
const text = (s, n, empty = false) =>
  typeof s === 'string' &&
  s.length <= n &&
  (empty || s.trim().length > 0) &&
  !/[\p{Cs}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(s)
const codes = [
  'roomId',
  'ownerId',
  'epoch',
  'guestKey',
  'characterId',
  'targetKey',
  'ownerKey',
  'ownerLabel',
  'targetLabel',
  'guestName',
]
function validate(d) {
  const optional = ['brief', 'against', 'variant'].filter((k) => d && Object.hasOwn(d, k))
  if (
    !exact(d, [...codes, 'message', 'style', 'mine', 'tie', 'includeBook', ...optional]) ||
    (Object.hasOwn(d, 'against') && (!text(d.against, 80) || !/^[a-f0-9-]{32,80}$/i.test(d.against))) ||
    (Object.hasOwn(d, 'brief') && !text(d.brief, 240)) ||
    (Object.hasOwn(d, 'variant') && (d.variant !== 'brief' || !d.against || !d.brief)) ||
    !codes.every((k) => text(d[k], k.endsWith('Key') ? 260 : 96)) ||
    d.guestKey.length > 80 ||
    !/^[a-zA-Z0-9_-]{1,96}$/.test(d.characterId) ||
    !text(d.message, 240) ||
    !text(d.style, 180, true) ||
    !text(d.mine, 80, true) ||
    !text(d.tie, 80, true) ||
    typeof d.includeBook !== 'boolean' ||
    (d.targetKey === d.ownerKey && d.tie !== '')
  )
    fail('bad_input', 400)
}
// This check uses the edited ties and the same parser as group chat.
// Only the room ID is sent to the membership and consent readers. Keep
// names out of model inputs, usage, saved drafts and rehearsal tickets.
const nameScope = ['roomId', 'ownerId', 'epoch', 'guestKey', 'characterId', 'guestName']
const roleOf = p => p.me ? 'me' : p.bot ? 'bot' : p.host ? 'host' : 'member'
export function nameDraft(scope, peers, ties) {
  return { ...scope, seats: peers.map(p => ({
    key: p.key, label: p.label, role: roleOf(p), by: p.by || '', tie: ties[p.key] || '',
  })) }
}
function validateNames(d) {
  if (!exact(d, [...nameScope, 'seats']) || !nameScope.every(k => text(d[k], 96)) ||
      d.guestKey.length > 80 || !/^[a-zA-Z0-9_-]{1,96}$/.test(d.characterId) ||
      !Array.isArray(d.seats) || !d.seats.length || d.seats.length > 99 ||
      !d.seats.every(p => exact(p, ['key', 'label', 'role', 'by', 'tie']) &&
        text(p.key,260) && text(p.label,96) && text(p.by,96,true) &&
        ['me','bot','host','member'].includes(p.role) && text(p.tie,80,true)) ||
      new Set(d.seats.map(p => p.key)).size !== d.seats.length)
    fail('bad_input', 400)
}
function names(d, roster, scope, parse) {
  const seats = new Map(roster.map(p => [p.key, p]))
  check(roster.length === d.seats.length && seats.size === roster.length)
  const peers = d.seats.map(s => {
    const p = seats.get(s.key)
    check(p && p.label === s.label && s.role === roleOf(p) && (p.by || '') === s.by)
    check(!p.bot || scope.guests.some(g => g.owner === p.owner && g.key === p.id && g.name === p.name))
    return p
  })
  const key = s => s.normalize('NFKC').replace(/[\s\u200b-\u200f\u2060\ufeff]/gu,'').toLowerCase()
  const nicknames = d.seats.map(s => parse(s.tie.trim()))
  const normalized = nicknames.map(key), labels = peers.map(p => key(p.name))
  // Return positions in the submitted order. Never return a relationship,
  // member ID, private profile or the name of an unselected person.
  return { rows: d.seats.map((s,i) => {
    const name = normalized[i], same = [], longer = [], display = []
    if (name) for (const [j, other] of normalized.entries()) {
      if (i === j) continue
      if (name === other) same.push(j)
      else if (other && (other.includes(name) || name.includes(other))) longer.push(j)
      if (name === labels[j]) display.push(j)
    }
    return {
      nickname: nicknames[i], status: name ? 'read' : s.tie.trim() ? 'unclear' : 'blank',
      same, longer, display, self: !!name && name === key(d.guestName),
    }
  }) }
}

export function open(host) {
  // Changing speaker or short bio needs a separately approved rehearsal. Retain
  // only an opaque, short-lived handle and a device-local fingerprint.
  // No prior question, answer, credential or member list is in the handle.
  let recent = null
  function clear(id) {
    if (recent?.id === id) recent = null
  }
  function verifyPair(d) {
    if (!d.against) return
    const now = host.clock()
    if (recent && (now < recent.start || now >= recent.until)) recent = null
    check(recent?.id === d.against, 'comparison_ended')
    if (d.variant === 'brief') {
      // Only the short bio can change. Neither a blank field nor a switch
      // to the full character profile is a valid second version.
      check(recent.brief && recent.brief !== host.hash(d.brief.trim()) &&
        recent.speaker === host.hash(JSON.stringify([d.targetKey, d.tie])), 'comparison_ended')
    } else {
      check(recent.mine !== (d.ownerKey === d.targetKey) &&
        recent.brief === (d.brief ? host.hash(d.brief.trim()) : null), 'comparison_ended')
    }
  }
  function comparison(d, source, roster, owner, target, book) {
    const enabled = !target.bot && roster.some((p) => !p.bot && !p.me && p.id && p.key)
    if (!enabled && !d.against) return null
    verifyPair(d)
    check(enabled, 'comparison_ended')
    const route = host.route(source)
    const same = host.hash(JSON.stringify([
      d.roomId, d.ownerId, d.guestKey, d.characterId, d.epoch, d.ownerKey, source.local,
      d.message, d.style, d.mine, d.includeBook, book, route?.key, host.policy?.(),
      roster.map((p) => [p.key, p.label, !!p.bot, !!p.me, !!p.host, p.by]),
    ]))
    if (d.against) check(recent.same === same, 'comparison_ended')
    return { same, mine: owner === target, against: d.against,
      speaker: host.hash(JSON.stringify([d.targetKey, d.tie])),
      brief: d.brief ? host.hash(d.brief.trim()) : null,
    }
  }
  function remember(pair) {
    if (pair?.against) {
      check(recent?.id === pair.against && recent.same === pair.same, 'comparison_ended')
      clear(pair.against)
      return { compared: true }
    }
    recent = null
    if (!pair) return {}
    const start = host.clock(), until = start + 180000, id = host.uuid()
    recent = { id, start, until, same: pair.same, mine: pair.mine,
      speaker: pair.speaker, brief: pair.brief }
    return { comparison: { id, until } }
  }
  function local(d, signal) {
    check(!signal?.aborted && host.current(), 'profile_changed')
    const seat = host.seat(d),
      role = host.role(d.characterId)
    check(seat && seat.name === d.guestName && role && role.name === d.guestName, 'role_changed')
    return host.hash(JSON.stringify([seat, role]))
  }
  async function room(d, signal, stamp) {
    const { info, scope } = await host.read(d.roomId, signal)
    check(local(d, signal) === stamp, 'role_changed')
    check(scope?.consent === true && scope.enabled === true && scope.epoch === d.epoch, 'consent_changed')
    check(
      info?.kind === 'group' &&
        info.id === d.roomId &&
        info.me?.id === d.ownerId &&
        Array.isArray(info.members),
    )
    const invited = (g) => g?.owner === d.ownerId && g.key === d.guestKey && g.name === d.guestName
    check(
      info.guests?.some((g) => invited(g) && g.mine === true) && scope.guests?.some(invited),
      'role_changed',
    )
    const roster = host.peers(info)
    const owner = roster.find((p) => p.me && !p.bot && p.id === d.ownerId)
    check(owner)
    return { roster, owner, scope }
  }
  async function inspect(d,signal) {
    const stamp = local(d,signal)
    const { roster, scope } = await room(d,signal,stamp)
    check(local(d,signal) === stamp, 'role_changed')
    return names(d, roster, scope, host.nickname)
  }
  async function pick(source, signal, d) {
    check(
      source.draft === host.hash(JSON.stringify(d)) && source.characterId === d.characterId,
      'approval_ended',
    )
    check(local(d, signal) === source.local, 'role_changed')
    verifyPair(d)
    // A failed book request in another room must not prevent practice,
    // name checks or discarding a draft. Fetch only for an opted-in review.
    const [{ roster, owner, scope }, bookModule] = await Promise.all([
      room(d, signal, source.local),
      d.includeBook ? (host.bookModule ? host.bookModule(signal) : import('./link-book.mjs')) : null,
    ])
    check(local(d, signal) === source.local, 'role_changed')
    if (d.includeBook && !bookModule) fail('unavailable', 503)
    const target = roster.find((p) => p.key === d.targetKey)
    check(
      owner &&
        target &&
        d.ownerKey === owner.key &&
        d.ownerLabel === owner.label &&
        d.targetLabel === target.label,
    )
    check(
      !target.bot ||
        scope.guests.some((g) => g.owner === target.owner && g.key === target.id && g.name === target.name),
    )
    // Only these two visible seats can influence the prompt. Do not copy
    // remarks, avatars, friend codes, unused relationships or member IDs.
    const brief = (p, tie) => ({
      name: p.name,
      label: p.label,
      me: !!p.me,
      bot: !!p.bot,
      host: !!p.host,
      by: p.by || '',
      tie: tie.trim(),
    })
    const cast = [brief(owner, d.mine)]
    if (owner !== target) cast.push(brief(target, d.tie))
    const original = host.role(d.characterId)
    // Unsaved practice is still bound to a single reviewed draft. The
    // local digest checks the original character without sending its bio.
    const role = d.brief ? { ...original, persona: d.brief.trim() } : original
    const style = d.style.trim()
    const line = d.message.replace(/[\t\r\n]+/gu, ' ').trim()
    const selection = d.includeBook ? bookModule.selectBook(scope, line) : null
    const book = selection?.text || ''
    // A visible seat's name may be unique in this pair but repeated
    // elsewhere in the room. Do not expose the rest of the roster.
    const key = (name) => String(name || '').normalize('NFKC').toLowerCase()
    const uniqueInviter = !!owner.name && owner.label === owner.name &&
      !roster.some((p) => p !== owner && key(p.name) === key(owner.name))
    const voice = host.phrase({ role, cast, style, line, book, uniqueInviter, directText: d.message })
    const focus = ['bond', 'inviter', 'name'].includes(voice.mode) ? voice.mode : ''
    const relation = focus === 'bond' ? voice.relation : ''
    if (focus) check(!target.bot && (!relation || text(relation, 32)) &&
      (focus !== 'bond' || !!relation) && (focus !== 'inviter' || uniqueInviter))
    const person = cast.at(-1)
    return {
      pair: comparison(d, source, roster, owner, target, book),
      input: voice.input,
      clean: voice.clean,
      view: {
        self: role.name,
        persona: role.persona,
        tone: role.tone,
        style,
        book,
        ...(selection && scope.book_parts ? { matchedTopics: selection.matches.length, bookTotal: selection.total } : {}),
        line,
        owner: owner.label,
        mine: focus && !person.me ? '' : relation || cast[0].tie,
        ownerHost: cast[0].host,
        ...(focus ? { focus, relation } : {}),
        target: person.label,
        tie: relation || person.tie,
        who: person.me ? 'me' : person.bot ? 'bot' : person.host ? 'host' : 'member',
        by: person.by,
        nickname: voice.nickname,
      },
    }
  }
  const job = privateModel(host, {
    scope: 'link-practice-v1',
    pick,
    preview: ({ view }) => view,
    answer: ({ clean, pair }, raw, modelMs) => {
      const line = clean(raw)
      check(line, 'filtered')
      return { line, modelMs, ...remember(pair) }
    },
  })
  function request(b, signal) {
    if (b?.op === 'names' && exact(b, ['op','draft'])) {
      validateNames(b.draft)
      return inspect(structuredClone(b.draft), signal)
    }
    if (b?.op === 'forget' && exact(b, ['op', 'id']) && typeof b.id === 'string') {
      clear(b.id)
      return { ok: true }
    }
    if (b?.op === 'discard' && exact(b, ['op', 'ticket'])) return job.discard(b.ticket)
    if (b?.op === 'review' && exact(b, ['op', 'draft'])) {
      validate(b.draft)
      const d = structuredClone(b.draft)
      return job.review(
        { characterId: d.characterId, local: local(d, signal), draft: host.hash(JSON.stringify(d)) },
        signal,
        d,
      )
    }
    if (b?.op === 'ask' && exact(b, ['op', 'draft', 'ticket', 'proof', 'confirm'])) {
      validate(b.draft)
      const { draft, ...command } = b
      return job.ask(command, signal, structuredClone(draft))
    }
    fail('bad_input', 400)
  }
  return { request }
}

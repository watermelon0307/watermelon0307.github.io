// An owner can rehearse one hypothetical line. This adapter has no
// transcript, posting capability, away card writer or persistent store.
import { selectBook } from './link-book.mjs'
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
  if (
    !exact(d, [...codes, 'message', 'style', 'mine', 'tie', 'includeBook', ...(d && Object.hasOwn(d, 'brief') ? ['brief'] : [])]) ||
    (Object.hasOwn(d, 'brief') && !text(d.brief, 240)) ||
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
export function open(host) {
  function local(d, signal) {
    check(!signal?.aborted && host.current(), 'profile_changed')
    const seat = host.seat(d),
      role = host.role(d.characterId)
    check(seat && seat.name === d.guestName && role && role.name === d.guestName, 'role_changed')
    return host.hash(JSON.stringify([seat, role]))
  }
  async function pick(source, signal, d) {
    check(
      source.draft === host.hash(JSON.stringify(d)) && source.characterId === d.characterId,
      'approval_ended',
    )
    check(local(d, signal) === source.local, 'role_changed')
    const { info, scope } = await host.read(d.roomId, signal)
    check(local(d, signal) === source.local, 'role_changed')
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
    const selection = d.includeBook ? selectBook(scope, line) : null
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
    answer: ({ clean }, raw, modelMs) => {
      const line = clean(raw)
      check(line, 'filtered')
      return { line, modelMs }
    },
  })
  function request(b, signal) {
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

// Short-lived approvals for the current local calendar. No identity,
// location, source text or real device permission is passed to the task.
function requireState(value, code = 'changed') {
  if (!value) throw new Error(code)
}
const exact = (b, keys) => b && !Array.isArray(b) && typeof b === 'object' &&
  Object.keys(b).length === keys.length && keys.every(k => Object.hasOwn(b, k))
const title = '預留時間'

export function phoneHolds({ clock, uuid, hash }) {
  const offers = new Map(), approvals = new Map()
  function live(entry, now) {
    return entry && entry.at <= now && now < entry.until
  }
  function prune(now) {
    for (const store of [offers, approvals])
      for (const [key, entry] of store) if (!live(entry, now)) store.delete(key)
  }
  function put(store, entry) {
    const token = uuid()
    if (store.size >= 24) store.delete(store.keys().next().value)
    store.set(token, entry)
    return token
  }
  // Bind the ordinal to the entire list and both clocks. Neither a
  // client-supplied timestamp nor a stale ordinal can create a task.
  function fingerprint({ first, zone, starts, view }) {
    const { validFor, ...result } = view
    return hash(JSON.stringify([first, zone, starts.map(s => s.start), result]))
  }
  function offer(id, key, snapshot) {
    const at = clock()
    prune(at)
    const { personal, slots, minutes, validFor } = snapshot.view
    requireState(personal === true && [30, 60, 90, 120].includes(minutes) &&
      slots.length > 0 && slots.length <= 48 && Number.isSafeInteger(validFor) && validFor > 0)
    return put(offers, { id, key, minutes, at, until: at + Math.min(120000, validFor),
      proof: fingerprint(snapshot) })
  }
  function request(host, b) {
    const now = clock()
    prune(now)
    const review = b?.action === 'review', cancel = b?.action === 'cancel'
    requireState(review ? exact(b, ['action','offer','index']) && typeof b.offer === 'string' &&
      Number.isSafeInteger(b.index) && b.index >= 0 && b.index < 48 :
      typeof b?.ticket === 'string' && (cancel ? exact(b, ['action','ticket']) :
        b.action === 'save' && b.confirm === true && exact(b, ['action','ticket','confirm'])), 'invalid')

    const record = review ? offers.get(b.offer) : approvals.get(b.ticket)
    if (cancel) {
      if (record?.id === host.id) approvals.delete(b.ticket)
      return { cancelled: true }
    }
    requireState(record && record.id === host.id)
    // A failed write consumes its confirmation too. A retry always starts
    // with a new comparison and can never undo an intervening edit.
    if (review) offers.delete(b.offer)
    else approvals.delete(b.ticket)
    const valid = () => live(record, clock()) && host.allowed(record.key)
    requireState(valid())
    requireState(host.writable(), 'read_only')
    const snapshot = host.compare(record.key, record.minutes)
    requireState(valid() && fingerprint(snapshot) === record.proof)
    const index = review ? b.index : record.index
    const slot = snapshot.view.slots[index], start = snapshot.starts[index]?.start
    requireState(slot && Number.isSafeInteger(start) && start > snapshot.now)
    const key = hash(JSON.stringify(['phone-reservation-v1', start, record.minutes]))
    const row = { id: 'td_note_meet_' + record.minutes + '_' + key.slice(0, 48), title, dueAt: start }
    row.prior = host.tasks.noteStates([row])[0]
    const state = row.prior?.state
    requireState(state === 'ready' || state === 'removed', 'existing')
    const revision = hash(JSON.stringify(row))
    if (review) {
      const at = clock()
      const until = Math.min(record.until, at + 60000, at + snapshot.view.validFor)
      requireState(valid() && until > at && host.writable())
      const ticket = put(approvals, { ...record, at, until, index, revision })
      return { title, minutes: record.minutes, slot, state, ticket, validFor: until - at }
    }
    requireState(revision === record.revision && valid() && host.writable())
    // This synchronous transaction verifies the profile, permissions and
    // deadline again before commit and never replaces an existing row.
    const receipt = host.tasks.addMeeting(row, () => valid() && host.writable())
    requireState(receipt?.created === 1)
    return { saved: true }
  }
  return { offer, request }
}

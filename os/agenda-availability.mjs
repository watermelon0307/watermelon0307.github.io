// Shared local overlap calculation for Link, ANGEL.NET and calendar import. This module
// receives a bounded calendar reader from the active host. It has no
// access to the network, models, global identity or device storage.
function check(ok, code) {
  if (!ok) throw Object.assign(new Error(code), { status: 409 })
}
function localDay(value) {
  const d = new Date(value)
  check(Number.isFinite(d.getTime()), 'calendar_unavailable')
  return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
}
const source = 'todo,plan,date,reminder,event'
const personal = (it) => {
  if (!it || it.done || it.state === 'failed' || it.state === 'cancelled' || it.state === 'done') return false
  if (it.src === 'event') {
    const e = it.event
    return (
      !!e &&
      !e.continued &&
      (e.checkedIn === true || e.answer === 'yes' || ['book', 'group'].includes(e.origin))
    )
  }
  return ['todo', 'plan', 'reminder', 'date'].includes(it.src)
}

// Half-open intervals. An undated task is absent. A deadline with no end
// is a single point, not a guessed half-hour meeting. Count all-day notes
// separately so a reminder for the day doesn't mark every slot as busy.
export function conflicts(items, slots, minutes, except) {
  return slots.map((start) => {
    const end = start + minutes * 60000
    let overlap = 0,
      day = 0
    const seen = new Set()
    for (const it of items) {
      if (!personal(it)) continue
      check(
        typeof it.id === 'string' && it.id.length > 0 &&
          Number.isSafeInteger(it.at) &&
          (it.end == null || Number.isSafeInteger(it.end)),
        'calendar_unavailable',
      )
      if (it.id === except || seen.has(it.id)) continue
      seen.add(it.id)
      const after = it.end > it.at ? it.end : it.at + 1
      if (it.at < end && start < after) {
        if (it.allDay) day++
        else overlap++
      }
    }
    return { overlap, day }
  })
}
// Shared by the private group invitation review and an opt-in local
// club search. Keep the calendar behind the host boundary.
export function availability(calendar, slots, minutes, except) {
  check(Array.isArray(slots) && slots.length > 0 && slots.length <= 50 &&
    Number.isSafeInteger(minutes) && minutes > 0 && minutes <= 180 &&
    slots.every((s,i)=>Number.isSafeInteger(s) && (!i||s>slots[i-1])), 'calendar_unavailable')
  // The previous day includes a late group event crossing midnight.
  const d = new Date(slots[0])
  d.setDate(d.getDate() - 1)
  const from = localDay(d),
    to = localDay(slots.at(-1) + minutes * 60000 - 1)
  const value = calendar({ from, to, all: true, src: source })
  check(
    value && !value.error && Array.isArray(value.items) && !value.next && value.total === value.items.length,
    'calendar_unavailable',
  )
  return conflicts(value.items, slots, minutes, except)
}

// The imported file can contain events years apart. Only read the short
// ranges that contain selected starts. One read serves nearby occurrences,
// even when many of them fall in the same minute. Never infer a duration
// from the file. Only the user's chosen check window is used here.
export function compareStarts(calendar, starts, minutes) {
  check(typeof calendar === 'function' && Array.isArray(starts) &&
    starts.length > 0 && starts.length <= 20 && starts.every(Number.isSafeInteger) &&
    [1, 30, 60, 120].includes(minutes), 'calendar_unavailable')
  const times = minutes === 1 ? starts.map(ms => Math.floor(ms / 60000) * 60000) : starts
  const sorted = [...new Set(times)].sort((a, b) => a - b)
  const byStart = new Map()
  for (let i = 0; i < sorted.length;) {
    let j = i + 1
    while (j < sorted.length && sorted[j] - sorted[i] < 7 * 86400000) j++
    const batch = sorted.slice(i, j)
    availability(calendar, batch, minutes).forEach((row, n) => byStart.set(batch[n], row))
    i = j
  }
  return times.map((ms, i) => {
    const peers = times.filter((other, j) => i !== j && Math.abs(ms - other) < minutes * 60000).length
    return { ...byStart.get(ms), peers }
  })
}

// Count forward in real minutes. Setting a wall clock directly can skip the
// repeated hour in autumn. Rounding the UTC instant instead would offer
// :15 and :45 to devices in Kathmandu and other quarter-hour zones.
export function nextPhoneHalfHour(now) {
  check(Number.isSafeInteger(now) && now > 0, 'calendar_unavailable')
  const next = (Math.floor(now / 60000) + 1) * 60000
  for (let i = 0; i < 60; i++) {
    const t = next + i * 60000
    if (new Date(t).getMinutes() % 30 === 0) return t
  }
  check(false, 'calendar_unavailable')
}

// TA's phone starts with the same 30-minute schedule cells as Club.
// The caller supplies the visible character's time-only commitments.
// The optional personal reader exists for one foreground comparison.
export function phoneStarts({ first, minutes, cells, events, role, personal }) {
  const half = 30 * 60000
  check(Number.isSafeInteger(first) && first > 0 && first % 60000 === 0 && new Date(first).getMinutes() % 30 === 0 &&
    [30, 60, 90, 120].includes(minutes) &&
    cells instanceof Uint8Array && cells.length === 48 && cells.every(v => v <= 2) &&
    typeof role === 'function' && (personal === null || typeof personal === 'function') &&
    Array.isArray(events) && events.length <= 128 &&
    events.every(e => Number.isSafeInteger(e?.start) && Number.isSafeInteger(e.end) && e.end > e.start),
  'calendar_unavailable')
  const size = minutes / 30
  const candidates = []
  for (let i = 0; i <= cells.length - size; i++) {
    const start = first + i * half
    const end = start + minutes * 60000
    const basis = Math.min(...cells.subarray(i, i + size))
    if (!basis || events.some(e => e.start < end && start < e.end)) continue
    candidates.push({ start, end, basis: basis === 2 ? 'saved' : 'routine' })
  }
  if (!candidates.length) return []
  const starts = candidates.map(c => c.start)
  const theirs = availability(role, starts, minutes)
  const mine = personal && availability(personal, starts, minutes)
  const free = []
  candidates.forEach((c, i) => {
    if (theirs[i].overlap || mine?.[i].overlap) return
    free.push({ ...c, allDay: !!(theirs[i].day || mine?.[i].day) })
  })
  return free
}

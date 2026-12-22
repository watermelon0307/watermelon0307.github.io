// One local overlap calculation for Link and ANGEL.NET. This module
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

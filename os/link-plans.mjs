// A scheduling board belongs to the authenticated room. Keep its contents
// and unfinished selections out of chat messages, model prompts and storage.
export const durations = Object.freeze([15, 30, 45, 60, 90, 120, 150, 180])
const stamp = (s) => typeof s === 'string' && /^[0-9a-f]{32}$/.test(s)
const number = (n, lo = 0, hi = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= lo && n <= hi
const id = (s) =>
  typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s)
const line = (s) =>
  typeof s === 'string' &&
  s.trim() &&
  Array.from(s).length <= 40 &&
  !/[\p{Cc}\p{Cs}\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/u.test(s)
const times = (a) =>
  Array.isArray(a) &&
  number(a.length, 2, 6) &&
  a.every((n, i) => number(n, 1e12, 1e13) && n % 300000 === 0 && (!i || n > a[i - 1]))
const chosen = (indices, n) =>
  Array.isArray(indices) &&
  indices.length <= n &&
  indices.every((j, i) => number(j, 1, n) && (!i || j > indices[i - 1]))
const check = (ok, message = '收到的揪團資料不完整，請重新整理。') => {
  if (!ok) throw Object.assign(new Error(message), { code: 'PLAN_FORMAT' })
}

export function board(value, room) {
  check(
    value &&
      value.room === room &&
      number(value.now, 1e12) &&
      number(value.audience, 1) &&
      stamp(value.audienceVersion),
  )
  check(typeof value.changed === 'boolean' && Array.isArray(value.items) && value.items.length <= 24)
  const seen = new Set()
  for (const item of value.items) {
    check(
      item &&
        id(item.id) &&
        !seen.has(item.id) &&
        stamp(item.version) &&
        line(item.title) &&
        times(item.starts) &&
        durations.includes(item.minutes),
    )
    seen.add(item.id)
    const n = item.starts.length
    check(
      typeof item.organizer === 'string' &&
        item.organizer.length <= 80 &&
        typeof item.mine === 'boolean' &&
        typeof item.canCancel === 'boolean',
    )
    check(number(item.audience, 1) && number(item.responses, 0, item.audience) && number(item.vote))
    check(
      Array.isArray(item.counts) &&
        item.counts.length === n &&
        item.counts.every((v) => number(v, 0, item.responses)),
    )
    check(item.choices === null || chosen(item.choices, n))
    check(item.chosen === null || number(item.chosen, 1, n))
    check(item.ends === item.starts[(item.chosen || n) - 1] + item.minutes * 60000 && item.ends > value.now)
  }
  return value
}

const pad = (n) => String(n).padStart(2, '0')
export function localMinute(ms) {
  const d = new Date(ms)
  return (
    [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-') +
    'T' +
    pad(d.getHours()) +
    ':' +
    pad(d.getMinutes())
  )
}
export function minute(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return NaN
  const n = Date.parse(value)
  // A browser can silently move a nonexistent local time into another hour.
  return Number.isFinite(n) && localMinute(n) === value ? n : NaN
}
export function describe(ms, length) {
  const first = new Date(ms),
    last = new Date(ms + length * 60000)
  const date = (d) => d.getMonth() + 1 + '/' + d.getDate() + '（' + '日一二三四五六'[d.getDay()] + '）'
  const clock = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes())
  const offset = (d) => {
    const min = -d.getTimezoneOffset()
    return (
      'UTC' +
      (min < 0 ? '−' : '+') +
      Math.floor(Math.abs(min) / 60) +
      (min % 60 ? ':' + pad(Math.abs(min) % 60) : '')
    )
  }
  return (
    date(first) +
    clock(first) +
    (offset(first) === offset(last) ? '' : ' ' + offset(first)) +
    '–' +
    (first.toDateString() === last.toDateString() ? '' : date(last)) +
    clock(last) +
    ' ' +
    offset(last)
  )
}
export function defaults(now) {
  const day = new Date(now)
  day.setHours(19, 0, 0, 0)
  const next = () => localMinute(day.setDate(day.getDate() + 1))
  return { title: '', starts: [next(), next()], minutes: 60 }
}
// Only numeric scheduling data crosses the local review endpoint. Keep
// the name out and allow the user to decide on it after comparing dates.
export function proposedTimes(input, now) {
  check(durations.includes(input.minutes), '請選擇活動長度。')
  const starts = input.starts.map(minute).sort((a, b) => a - b)
  check(starts.every(Number.isFinite), '請填完整的日期和有效的當地時間。')
  check(new Set(starts).size === starts.length, '這裡有重複的時間，請改成不同時段。')
  check(times(starts), '請填二到六個時段，分鐘選 00、05、10 等五的倍數。')
  check(inWindow(starts, now), '時段須在五分鐘後至九十天內。')
  return { starts, minutes: input.minutes }
}
const inWindow = (starts, now) => starts[0] >= now + 300000 && starts.at(-1) <= now + 90 * 86400000
export function draft(input, now) {
  const title = input.title.trim()
  check(line(title), '請填寫四十字以內的單行活動名稱。')
  return { title, ...proposedTimes(input, now) }
}

// At most six original options plus seven alternatives each in one
// calendar read. A datetime-local field must round-trip the exact instant.
// The next day keeps the same wall time, even across offset transitions.
export const isProposal = (starts, minutes) =>
  times(starts) && durations.includes(minutes) && starts.every(time => minute(localMinute(time)) === time)
export function optionsFor(starts, minutes, now) {
  if (!isProposal(starts, minutes) || !inWindow(starts, now)) return null
  const original = new Set(starts)
  const result = []
  for (const start of starts) {
    const value = localMinute(start)
    const candidates = []
    const include = (time) => {
      if (inWindow([time], now) && !original.has(time) && minute(localMinute(time)) === time)
        candidates.push(time)
    }
    for (const offset of [30, -30, 60, -60, 90, -90]) {
      const time = start + offset * 60000
      if (localMinute(time).slice(0, 10) === value.slice(0, 10)) include(time)
    }
    const tomorrow = new Date(start)
    tomorrow.setDate(tomorrow.getDate() + 1)
    if (localMinute(+tomorrow).slice(11) === value.slice(11)) include(+tomorrow)
    result.push(candidates)
  }
  return result
}
export function phase(item, now) {
  if (item.ends <= now) return 'ended'
  if (item.chosen !== null) return 'confirmed'
  if (item.starts[0] > now) return 'open'
  return item.starts.at(-1) > now ? 'closed' : 'past'
}
export function best(item, now) {
  const future = item.counts.map((n, i) => (item.starts[i] > now ? n : 0))
  const high = Math.max(0, ...future)
  return future.map((count, i) => (high && count === high ? i + 1 : null)).filter(Boolean)
}
export function stillValid(action, request, latest, now) {
  if (action === 'create')
    return request.audienceVersion === latest.audienceVersion && request.starts[0] >= now + 300000
  const plan = latest.items.find((x) => x.id === request.id)
  if (!plan || phase(plan, now) === 'ended') return false
  if (action === 'vote') return plan.vote === request.vote && phase(plan, now) === 'open'
  if (action === 'withdraw') return plan.vote === request.vote && plan.choices !== null
  if (plan.version !== request.version) return false
  if (action === 'cancel') return plan.canCancel
  return (
    action === 'confirm' &&
    plan.mine &&
    plan.chosen === null &&
    plan.counts[request.slot - 1] > 0 &&
    plan.starts[request.slot - 1] > now
  )
}

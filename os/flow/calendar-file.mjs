// Generate a passive RFC 5545 event for manual import. No recipients, remote
// URLs, alarms or invitations. Text cannot create new iCalendar properties.
const utf8 = new TextEncoder()
function fold(line) {
  let out = '',
    len = 0
  for (const ch of line) {
    const n = utf8.encode(ch).length
    if (len + n > 75) {
      out += '\r\n '
      len = 1
    }
    out += ch
    len += n
  }
  return out
}
const stamp = (t) =>
  new Date(t)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
export function eventFile(c, trigger) {
  if (
    typeof c.title !== 'string' ||
    !c.title.trim() ||
    c.title.length > 160 ||
    /[\u0000-\u001F\u007F]/u.test(c.title)
  )
    throw Error('行程名稱須為 1–160 字的單行文字')
  if (
    typeof c.start !== 'string' ||
    !/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/.test(
      c.start,
    ) ||
    !Number.isFinite(Date.parse(c.start)) ||
    !Number.isFinite(Date.parse(c.start.slice(0, 10))) ||
    new Date(c.start.slice(0, 10)).toISOString().slice(0, 10) !== c.start.slice(0, 10)
  )
    throw Error('開始時間需要日期、時間和時區，例如 2027-01-15T08:30:00+08:00')
  if (
    !Number.isInteger(c.minutes) ||
    c.minutes < 1 ||
    c.minutes > 1440 ||
    !Number.isInteger(c.offset) ||
    c.offset < 0 ||
    c.offset > 10080
  )
    throw Error('時間長度限 1–1440 分鐘，延後限 0–10080 分鐘')
  const start = Date.parse(c.start) + c.offset * 60000
  const text = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//WARMTH//Flow Studio//ZH-TW',
    'BEGIN:VEVENT',
    'UID:' + crypto.randomUUID() + '@warmth.local',
    'DTSTAMP:' + stamp(trigger.timestamp),
    'DTSTART:' + stamp(start),
    'DTEND:' + stamp(start + 60000 * c.minutes),
    'SUMMARY:' + c.title.trim().replace(/[\\,;]/g, (v) => '\\' + v),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
  return { kind: 'text', name: 'event.ics', text: text.map(fold).join('\r\n') }
}

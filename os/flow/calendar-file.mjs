// Shared RFC 5545 encoder for manual import. No recipients, URL fields or
// invitations. Only personal exports can explicitly attach a display alarm.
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
  return {
    kind: 'text',
    name: 'event.ics',
    text: calendarFile(
      [{ uid: crypto.randomUUID(), title: c.title.trim(), start, end: start + 60000 * c.minutes }],
      trigger.timestamp,
    ),
  }
}

function escapeText(v) {
  return v
    .replace(/\r\n?|\u2028|\u2029/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\p{Cs}]/gu, ' ')
    .replace(/[\\,;]/g, (s) => '\\' + s)
    .replace(/\n/g, '\\n')
}

function instant(t) {
  const formatted = stamp(t)
  if (!/^\d{8}T\d{6}Z$/.test(formatted)) throw Error('日期超出行事曆可用範圍')
  return formatted
}

function day(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d\d-\d\d$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    throw Error('全天日期不正確')
  return value.replace(/-/g, '')
}

// A single encoder for personal exports and the passive Flow Studio file.
// The workflow supplies no notes or alarms and cannot opt into either.
export function calendarFile(events, timestamp, personal = false) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    personal ? 'PRODID:-//WARMTH//Personal Calendar//ZH-TW' : 'PRODID:-//WARMTH//Flow Studio//ZH-TW',
  ]
  const seen = new Set()
  const created = instant(timestamp)
  if (!Array.isArray(events) || events.length < 1 || events.length > 50)
    throw Error('一次請選 1 到 50 個行程')
  for (const row of events) {
    if (
      typeof row.uid !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,64}$/.test(row.uid) ||
      seen.has(row.uid) ||
      typeof row.title !== 'string' ||
      !row.title.trim() ||
      row.title.length > 500
    )
      throw Error('行程資料不完整或重複')
    seen.add(row.uid)
    lines.push('BEGIN:VEVENT', 'UID:' + row.uid + '@warmth.local', 'DTSTAMP:' + created)
    if (personal) lines.push('CLASS:PRIVATE')
    if (row.allDay) {
      if (row.end <= row.start) throw Error('全天結束日期不正確')
      lines.push('DTSTART;VALUE=DATE:' + day(row.start), 'DTEND;VALUE=DATE:' + day(row.end))
    } else {
      if (![row.start, row.end].every(Number.isSafeInteger) || row.end - row.start < 1000)
        throw Error('行程起訖時間不正確')
      lines.push('DTSTART:' + instant(row.start), 'DTEND:' + instant(row.end))
    }
    lines.push('SUMMARY:' + escapeText(row.title))
    if (personal && row.note) lines.push('DESCRIPTION:' + escapeText(row.note))
    if (personal && !row.allDay && row.alarm === true)
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:行程提醒', 'TRIGGER:-PT30M', 'END:VALARM')
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR', '')
  return lines.map(fold).join('\r\n')
}

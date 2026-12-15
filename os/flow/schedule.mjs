import { compileCron } from './cron.mjs'
import { check, validId, safeData, size } from './graph.mjs'
const clock = /^([01]\d|2[0-3]):[0-5]\d$/
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const day = 86400000
const limited = (x, min, max) => Number.isSafeInteger(x) && x >= min && x <= max
function formatter(zone) {
  check(typeof zone === 'string' && zone.length > 0 && zone.length <= 100, '請指定 IANA 時區')
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    throw Error('時區無效')
  }
}
function localInstant(fmt, t) {
  const p = Object.fromEntries(fmt.formatToParts(t).map((x) => [x.type, +x.value]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
}
export function nextTime(schedule, from) {
  if (schedule.interval != null) {
    check(limited(schedule.interval, 1, 525600), '間隔需為 1–525600 分鐘')
    return from + schedule.interval * 60000
  }
  if (schedule.time == null && schedule.cron == null) return null
  const { time, zone, weekday, monthDay } = schedule
  const cron = schedule.cron == null ? null : compileCron(schedule.cron)
  check(cron || (typeof time === 'string' && clock.test(time)), '請指定每日時間')
  check(weekday == null || weekdays.includes(weekday), '星期無效')
  check(monthDay == null || limited(monthDay, 1, 31), '每月日期需為 1–31')
  check(weekday == null || monthDay == null, '不能同時指定星期與月份日期')
  const fmt = formatter(zone),
    [h, m] = (time || '00:00').split(':').map(Number)
  const calendarNow = localInstant(fmt, from)
  const midnight = Math.floor(calendarNow / day) * day
  const times = cron ? cron.times : [h * 60 + m]
  // Skip full calendar days first, including the eight-year leap-year gap
  // over 2100. In a repeated hour only the earlier occurrence may fire.
  for (let date = midnight; date <= midnight + (cron ? 2930 : 370) * day; date += day) {
    const d = new Date(date)
    if (
      (weekday && weekdays[d.getUTCDay()] !== weekday) ||
      (monthDay && d.getUTCDate() !== monthDay) ||
      (cron && !cron.matches(d))
    )
      continue
    for (const minute of times) {
      const wanted = date + minute * 60000
      if (wanted <= calendarNow) continue
      const candidates = new Set()
      for (const probe of [wanted - day, wanted, wanted + day]) {
        const offset = localInstant(fmt, probe) - probe
        const candidate = wanted - offset
        if (localInstant(fmt, candidate) === wanted) candidates.add(candidate)
      }
      if (candidates.size && Math.min(...candidates) > from) return Math.min(...candidates)
    }
  }
  throw Error('找不到下次執行時間')
}
export function validateSchedule(config, from = Date.now()) {
  check(
    config && typeof config === 'object' && !Array.isArray(config) && size(config) <= 40000,
    '排程設定錯誤',
  )
  safeData(config)
  const {
    event,
    at,
    after,
    cron,
    interval,
    time,
    message = '',
    priority = 0,
    maxRuns = 0,
    skipMissed = false,
    quiet,
    weekday,
    monthDay,
  } = config
  check(
    [event, at, after, cron, interval, time].filter((x) => x !== undefined).length === 1,
    '每個排程只能指定一種觸發方式',
  )
  check(typeof skipMissed === 'boolean' && limited(priority, 0, 9), '排程優先級需為 0–9')
  check(limited(maxRuns, 0, 10000), '執行上限需為 0–10000 次')
  check(size(message) <= 32768, '觸發訊息過長')
  check(time != null || (weekday == null && monthDay == null), '星期或日期需要指定時間')
  if (quiet !== undefined) {
    check(
      quiet && clock.test(quiet.start) && clock.test(quiet.end) && quiet.start !== quiet.end,
      '靜音時間無效',
    )
    formatter(quiet.zone)
  }
  if (after !== undefined) {
    check(
      typeof after === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(after) && maxRuns <= 1,
      '請選擇一個前置任務',
    )
    return null
  }
  if (event !== undefined) {
    check(validId(event), '事件名稱需以英文字母開頭，僅限英數字、底線或短劃線')
    return null
  }
  if (at !== undefined) {
    check(limited(at, from + 1, 8640000000000000), '請指定未來時間')
    return at
  }
  const next = nextTime(config, from)
  check(next, '排程設定錯誤')
  return next
}
export function muted(quiet, at = Date.now()) {
  if (!quiet) return false
  const t = new Date(localInstant(formatter(quiet.zone), at)).toISOString().slice(11, 16)
  return quiet.start < quiet.end ? t >= quiet.start && t < quiet.end : t >= quiet.start || t < quiet.end
}

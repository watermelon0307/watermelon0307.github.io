// Five numeric crontab fields. Day-of-week 0 and 7 are both Sunday.
import { check } from './graph.mjs'
function parseField(text, min, max) {
  const values = new Set()
  for (const term of text.split(',')) {
    const match = /^(\*|\d{1,2})(?:-(\d{1,2}))?(?:\/(\d{1,2}))?$/.exec(term)
    check(match, 'Cron 格式錯誤')
    const [, base, last, stride] = match
    const from = base === '*' ? min : Number(base)
    const to = last ? Number(last) : base === '*' || stride ? max : from
    const step = stride ? Number(stride) : 1
    check(
      !(base === '*' && last) && step >= 1 && step <= max - min + 1 && from >= min && from <= to && to <= max,
      'Cron 數字超出範圍',
    )
    for (let n = from; n <= to; n += step) values.add(n)
  }
  return values
}
export function compileCron(source) {
  check(typeof source === 'string' && source.length <= 160, 'Cron 內容過長')
  const fields = source.trim().split(/\s+/)
  check(fields.length === 5, 'Cron 依序需要分、時、日、月、星期五個欄位')
  const [minutes, hours, days, months, weekdays] = [
    [0, 59],
    [0, 23],
    [1, 31],
    [1, 12],
    [0, 7],
  ].map(([min, max], i) => parseField(fields[i], min, max))
  if (weekdays.has(7)) weekdays.add(0)
  const either = ![fields[2], fields[4]].some((text) => text.startsWith('*'))
  const times = []
  for (const h of hours) for (const m of minutes) times.push(h * 60 + m)
  return {
    times: times.sort((a, b) => a - b),
    matches(date) {
      if (!months.has(date.getUTCMonth() + 1)) return false
      const dom = days.has(date.getUTCDate()),
        dow = weekdays.has(date.getUTCDay())
      return either ? dom || dow : dom && dow
    },
  }
}

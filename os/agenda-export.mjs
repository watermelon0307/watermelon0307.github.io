// On-demand, read-only export. Rebuild selections from the active profile.
// Neither a client title nor an arbitrary time can become a calendar row.
import { calendarFile } from './flow/calendar-file.mjs'

const fail = (status, message) => {
  throw Object.assign(Error(message), { status })
}
const bad = () => fail(400, '請重新確認行事曆的匯出範圍與選項。')
const stale = () => fail(409, '行程或權限已有變動，請重新查看後再選擇。')
const key = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s)
const kinds = { todo: '待辦', plan: '計畫', reminder: '提醒', birthday: '生日', anniversary: '紀念日' }
const validTask = (s) =>
  typeof s === 'string' && s.length > 0 && s.length <= 160 && !/[\p{Cc}\p{Cs}]/u.test(s)

function scopeOf(body, parse) {
  const single = Object.hasOwn(body, 'task')
  const allowed = single ? ['task', 'revision'] : ['from', 'to']
  const selected = body.action === 'file'
  if (!selected && body.action !== 'preview') bad()
  if (selected) allowed.push('keys')
  if (selected && single) allowed.push('note', 'alarm')
  if (Object.keys(body).some((k) => k !== 'action' && !allowed.includes(k))) bad()
  if (
    selected &&
    (!Array.isArray(body.keys) ||
      !body.keys.length ||
      body.keys.length > (single ? 1 : 50) ||
      !body.keys.every(key) ||
      new Set(body.keys).size !== body.keys.length)
  )
    bad()
  if (single) {
    if (
      !validTask(body.task) ||
      !key(body.revision) ||
      ['note', 'alarm'].some((k) => Object.hasOwn(body, k) && typeof body[k] !== 'boolean')
    )
      bad()
    return { task: body.task, revision: body.revision }
  }
  if (typeof body.from !== 'string' || typeof body.to !== 'string') bad()
  const from = parse(body.from),
    to = parse(body.to)
  if (!from || !to || from > to || Date.parse(body.to) - Date.parse(body.from) > 6 * 86400000) bad()
  return { from: body.from, to: body.to }
}

function eventKind(it) {
  if (it.src !== 'event') return Object.hasOwn(kinds, it.src) ? kinds[it.src] : null
  const event = it.event
  if (!event) return null
  if (event.origin === 'book') return '讀書會'
  if (event.origin === 'group') return '群活動'
  if (event.origin === 'link') return event.answer === 'yes' ? '好友約定' : null
  if (!event.checkedIn && event.answer !== 'yes') return null
  return { club: '社團', angel: 'ANGEL.NET', world: '世界活動' }[event.origin] || null
}

function savedTask(env, id, revision) {
  const task = env.task(id)
  if (!task) fail(404, '原待辦已不存在。')
  if (revision != null && task.revision !== revision) stale()
  if (!Number.isSafeInteger(task.dueAt)) fail(422, '請先替待辦設定到期時間並儲存。')
  if (task.doneAt != null) fail(422, '這件待辦已完成，未匯出行程。')
  const end = task.meetingMinutes ? task.dueAt + task.meetingMinutes * 60000 : null
  return { id: 'todo:' + task.id, src: 'todo', at: task.dueAt, end, title: task.title, note: task.note }
}

function collect(env, scope, source) {
  const rows = new Map()
  const stamp = env.hash(JSON.stringify([env.owner, env.epoch, scope, source.tz]))
  for (const it of source.items) {
    const kind = eventKind(it)
    if (!kind || it.done || it.state === 'failed') continue
    // The calendar shows an extra line at midnight for the second day.
    // One event has exactly one UID and keeps its actual beginning.
    const start = it.event?.continued ? it.event.startsAt : it.at
    const id = it.event?.continued ? it.id.replace(/:continued$/, '') : it.id
    const title = typeof it.title === 'string' ? it.title.trim() : ''
    const end = it.end ?? start + 30 * 60000
    if (
      !title ||
      title.length > 500 ||
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      end <= start ||
      end >= Date.UTC(10000, 0, 1)
    ) {
      if (scope.task) fail(422, '請先核對標題與日期範圍。')
      continue
    }
    const uid = env.hash(JSON.stringify(['calendar', env.owner, id])).slice(0, 40)
    const allDay = !!it.allDay
    const first = env.ymd(new Date(start)),
      after = env.ymd(new Date(end))
    const row = { uid, title, start: allDay ? first : start, end: allDay ? after : end, allDay }
    const token = env.hash(
      JSON.stringify([stamp, kind, row, it.event?.ver, it.event?.answer, it.event?.checkedIn]),
    )
    if (rows.has(uid) && rows.get(uid).key !== token) stale()
    rows.set(uid, { key: token, kind, row })
  }
  return [...rows.values()]
}

export function calendarExport(env, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) bad()
  const scope = scopeOf(body, env.date)
  let source
  if (scope.task) {
    source = {
      items: [savedTask(env, scope.task, scope.revision)],
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }
  } else {
    source = env.calendar({ ...scope, src: [...Object.keys(kinds), 'event'], carry: true, all: true })
    if (!source || source.error) fail(503, '目前讀不到行事曆，請稍後重試。')
    if (source.next) fail(422, '這週安排太多了，請從單筆待辦匯出。')
  }
  const rows = collect(env, scope, source)
  if (body.action === 'preview') {
    return {
      tz: source.tz || '',
      ...(scope.task ? { hasNote: !!source.items[0].note } : {}),
      items: rows.map(({ key, kind, row }) => ({
        key,
        kind,
        title: row.title,
        start: row.start,
        end: row.end,
        allDay: row.allDay,
      })),
    }
  }
  const selected = new Set(body.keys)
  const chosen = rows.filter((entry) => selected.has(entry.key)).map((entry) => entry.row)
  if (selected.size !== chosen.length) stale()
  if (scope.task && body.note) chosen[0].note = source.items[0].note
  if (scope.task && body.alarm) chosen[0].alarm = true
  return write(env, chosen)
}

export function legacyTaskFile(env, id) {
  if (!validTask(id)) bad()
  const scope = { task: id }
  const rows = collect(env, scope, { items: [savedTask(env, id)] })
  return write(env, [rows[0].row])
}

function write(env, rows) {
  try {
    return { count: rows.length, text: calendarFile(rows, env.now(), true) }
  } catch {
    fail(422, '行程資料不完整，請檢查日期與內容。')
  }
}

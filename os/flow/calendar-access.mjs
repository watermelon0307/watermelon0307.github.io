// Device-only agreement for a specific local Flow step. The API still
// verifies owner, scope, visibility and the up-to-date event rows on use.
import { check } from './graph.mjs'

const p2 = (n) => String(n).padStart(2, '0')
const ymd = (d) => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate())
const isKey = (k) => typeof k === 'string' && /^[a-f0-9]{64}$/.test(k)
const stale = '選取或讀取授權已變更，請重新核對行程。'

export function calendarRange(config, now = new Date()) {
  check(config && typeof config === 'object' && !Array.isArray(config), '請檢查行程設定。')
  const days = Object.hasOwn(config, 'days') ? config.days : 7
  check(
    Number.isInteger(days) && days >= 1 && days <= 7 && Object.keys(config).every((k) => k === 'days'),
    '請設定包含今天在內的 1 至 7 天。',
  )
  const end = new Date(now)
  end.setDate(end.getDate() + days - 1)
  return { from: ymd(now), to: ymd(end) }
}

function validKeys(keys) {
  return (
    Array.isArray(keys) &&
    keys.length > 0 &&
    keys.length <= 50 &&
    new Set(keys).size === keys.length &&
    keys.every(isKey)
  )
}

// Accept only the passive shape emitted by the local agenda encoder.
// In particular, a response with a note, alarm, invitation or attachment must
// never reach the next node, even if the upstream calendar grows new options.
export function calendarDocument(text, count) {
  if (!Number.isInteger(count) || count < 1 || count > 50 || typeof text !== 'string' || text.length > 131072)
    return false
  const lines = text.replace(/\r\n /g, '').split('\r\n')
  let i = 0
  if (
    lines.length !== 5 + 8 * count ||
    lines[i++] !== 'BEGIN:VCALENDAR' ||
    lines[i++] !== 'VERSION:2.0' ||
    lines[i++] !== 'PRODID:-//WARMTH//Personal Calendar//ZH-TW'
  )
    return false
  const seen = new Set()
  for (let n = 0; n < count; n++) {
    if (lines[i++] !== 'BEGIN:VEVENT') return false
    const uid = lines[i++]
    if (!/^UID:[a-f0-9]{40}@warmth\.local$/.test(uid) || seen.has(uid)) return false
    seen.add(uid)
    if (!/^DTSTAMP:\d{8}T\d{6}Z$/.test(lines[i++]) || lines[i++] !== 'CLASS:PRIVATE') return false
    const start = lines[i++],
      end = lines[i++]
    if (!(
      (/^DTSTART:\d{8}T\d{6}Z$/.test(start) && /^DTEND:\d{8}T\d{6}Z$/.test(end)) ||
      (/^DTSTART;VALUE=DATE:\d{8}$/.test(start) && /^DTEND;VALUE=DATE:\d{8}$/.test(end))
    ))
      return false
    if (!/^SUMMARY:[^\r\n]+$/.test(lines[i++]) || lines[i++] !== 'END:VEVENT') return false
  }
  return lines[i++] === 'END:VCALENDAR' && lines[i] === ''
}

function currentWindow(review, time) {
  return (
    Number.isSafeInteger(review?.opened) &&
    Number.isSafeInteger(review.until) &&
    review.opened <= time &&
    time < review.until &&
    review.until - review.opened <= 300000
  )
}

export function calendarAccess({ allowed, api, route, now = () => Date.now() }) {
  // An untrusted graph, skill, template or model can't supply choices by
  // including JSON in its config. This object is minted only by the picker.
  const choices = new WeakMap()
  function gate(signal) {
    signal.throwIfAborted()
    check(allowed(), '請用本人身分在餘溫開啟工作流，並在萬物互聯允許讀取。')
  }
  async function preview(review, signal) {
    gate(signal)
    const scope = calendarRange(review.config, new Date(now()))
    const before = route()
    const active = () => {
      if (signal.aborted || !allowed() || !currentWindow(review, now())) return false
      const current = route()
      return (
        scope.from === ymd(new Date(now())) &&
        before.length === current.length &&
        before.every((item, i) => item === current[i])
      )
    }
    check(active() && review.id && review.node && /^p[a-f0-9]{32}$/.test(review.token), stale)
    const draft = await api('life/calendar/export', signal, { action: 'preview', ...scope })
    gate(signal)
    check(active(), stale)
    check(
      Array.isArray(draft?.items) &&
        draft.items.every((it) => isKey(it?.key) && typeof it.title === 'string'),
      '目前無法核對行程。',
    )
    const offered = new Set(draft.items.map((it) => it.key))
    check(offered.size === draft.items.length, '清單已變更，請重新讀取。')
    return {
      scope,
      items: draft.items,
      tz: draft.tz,
      active,
      choose(picked) {
        const keys = Array.from(picked)
        check(active(), stale)
        check(validKeys(keys) && keys.every((k) => offered.has(k)), '請選擇 1 至 50 件行程。')
        const handle = {}
        choices.set(handle, { active, id: review.id, node: review.node, token: review.token, scope, keys })
        return handle
      },
    }
  }
  function bind(key, node, token, handle) {
    const one = choices.get(handle)
    choices.delete(handle)
    check(one && one.id === key && one.node === node && one.token === token && one.active(), stale)
    // Saved only in the short-lived approval. No titles, notes or secret
    // credentials enter the queue. The runtime consumes it before dispatch.
    return { kind: 'calendar', ...one.scope, keys: one.keys }
  }
  async function read(config, signal, approved, grant) {
    gate(signal)
    const scope = calendarRange(config, new Date(now()))
    const picked = grant?.selection
    check(
      approved === true &&
        picked?.kind === 'calendar' &&
        validKeys(picked.keys) &&
        scope.from === picked.from &&
        scope.to === picked.to &&
        currentWindow(grant, now()),
      stale,
    )
    let file
    try {
      file = await api('life/calendar/export', signal, { action: 'file', ...scope, keys: picked.keys })
    } catch (e) {
      gate(signal)
      throw Error('行程已變更或無法匯出，請重試並重新選擇。')
    }
    gate(signal)
    check(currentWindow(grant, now()) && scope.from === ymd(new Date(now())), stale)
    check(
      file?.count === picked.keys.length && calendarDocument(file.text, file.count),
      '請重新檢查行事曆檔案。',
    )
    return file.text
  }
  return { preview, bind, read }
}

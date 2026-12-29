// This boundary deliberately knows only IDs, local storage and fixed scripts.
// There is no message, account, payment or character adapter here.
export const languages = {
  'zh-Hant': '繁體中文',
  'zh-Hans': '简体中文',
  ja: '日本語',
  en: 'English',
  ko: '한국어',
}
export const prefsKey = 'warmth.local.guide.preferences'
export const historyKey = 'warmth.local.guide.progress'
export const completionKey = 'warmth.guide.completions.v1'
export const entranceKey = 'warmth.intro.guide.v1'
export const defaults = {
  animateChat: true,
  hints: true,
  spot: true,
  advanced: false,
  updates: true,
  sound: false,
  haptic: true,
  reduce: false,
  sync: false,
  wall: 'soft',
}
export const releases = [{ version: 1, lessons: ['desk.folder', 'desk.search', 'faq.offline'] }]
export const version = releases.at(-1).version
export const changesSince = (seen) => releases.filter((r) => r.version > seen).flatMap((r) => r.lessons)
export const status = {
  initial: 'NOT_STARTED',
  active: 'IN_PROGRESS',
  done: 'COMPLETED',
  skip: 'SKIPPED',
  pause: 'PAUSED',
}
export function read(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
export function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}
function json(key) {
  try {
    return JSON.parse(read(key)) || {}
  } catch {
    return {}
  }
}
export function preferences() {
  const saved = json(prefsKey)
  const prefs = { ...defaults }
  for (const k of Object.keys(prefs)) if (typeof saved[k] === typeof prefs[k]) prefs[k] = saved[k]
  const theme = read('warmth.ui.tone')
  prefs.theme =
    !theme || theme === 'auto' ? 'auto' : /^(night|deep|graphite|darkroom)$/.test(theme) ? 'dark' : 'light'
  return prefs
}
export function registry(script) {
  const { categories, spotlights, scenes, assistant, preview, practiceRequired, version } = script
  const groups = {},
    items = {}
  const required = new Set(practiceRequired)
  for (const sequence of Object.values(spotlights)) {
    for (const step of sequence) required.add(step.lesson)
  }
  for (const [cat, lessons] of Object.entries(categories)) {
    groups[cat] = []
    for (const [name, app] of Object.entries(lessons)) {
      const id = cat + '.' + name
      groups[cat].push(id)
      items[id] = { id, cat, name, app, version, requiresEvent: required.has(id) }
    }
  }
  // Ignore stray events and stale controls. The same step determines
  // the highlighted target, label, completion event and credited lesson.
  function advance(run, event) {
    const sequence = spotlights[run?.id]
    if (!sequence || !event || run.status !== status.active || sequence[run.step]?.completeOn !== event)
      return null
    const step = run.step + 1
    return { step, finished: step === sequence.length }
  }
  return {
    version,
    groups,
    items,
    ids: Object.keys(items),
    mini: script.mini,
    scenes,
    preview,
    assistant,
    spotlights,
    advance,
  }
}

export function progress(book, prefs, warning) {
  const saved = json(historyKey)
  const state = {
    records: {},
    current: null,
    returnTo: null,
    seenVersion: Number.isInteger(saved.seenVersion) ? saved.seenVersion : version,
    questions: Array.isArray(saved.questions)
      ? [...new Set(saved.questions)]
          .filter((n) => Number.isInteger(n) && n >= 0 && n < book.assistant.length)
          .slice(-book.assistant.length)
      : [],
  }
  const flows = {
    mini: book.mini.steps.length,
    live: 3,
    setup: 1,
    tour: book.groups.quick.length,
    memory: 1,
    world: 1,
    autoFlow: 1,
    wallet: 1,
    life: 1,
  }
  for (const [id, steps] of Object.entries(book.spotlights)) flows[id] = steps.length
  for (const [cat, ids] of Object.entries(book.groups)) if (cat !== 'quick') flows['reader.' + cat] = ids.length
  const reading = (id) => id === 'mini' || id === 'tour' || id.startsWith('reader.')
  const valid = (r) =>
    r &&
    typeof r.id === 'string' &&
    Object.hasOwn(flows, r.id) &&
    Number.isInteger(r.step) &&
    r.step >= 0 &&
    r.step < flows[r.id] &&
    r.version === book.version
  if (valid(saved.current) && [status.active, status.pause].includes(saved.current.status))
    state.current = saved.current
  if (
    valid(saved.returnTo) &&
    reading(saved.returnTo.id) &&
    saved.returnTo.status === status.pause &&
    state.current &&
    !reading(state.current.id)
  )
    state.returnTo = saved.returnTo
  for (const id of [...book.ids, ...Object.keys(flows)]) {
    const r = saved.records?.[id]
    if (r?.version === book.version && Object.values(status).includes(r.status)) state.records[id] = r
  }
  function merge() {
    if (!prefs.sync) return
    const incoming = json(completionKey)
    for (const id of book.ids) {
      if (incoming[id] === book.items[id].version && !done(id))
        state.records[id] = { id, step: 0, status: status.done, version: incoming[id] }
    }
  }
  function done(id) {
    return state.records[id]?.status === status.done
  }
  function save() {
    // A cloud restore or a second open tab may have completed another
    // lesson since the reader was opened. Preserve those completions.
    if (prefs.sync) merge()
    if (!write(historyKey, JSON.stringify(state))) warning()
    // The existing identity-scoped Cloud Save excludes warmth.local.*.
    // Only an opted-in projection of reviewed IDs and script revisions can leave the device.
    if (prefs.sync) {
      const projection = Object.fromEntries(book.ids.filter(done).map((id) => [id, book.items[id].version]))
      if (!write(completionKey, JSON.stringify(projection))) warning()
    }
  }
  function track(id, step = 0, mode = status.active, pair) {
    const record = { id, step, version: book.version, status: mode, at: Date.now() }
    if (!valid(record)) return
    // Keep only the pair of public shortcut IDs, never search text or a
    // message. Pause, back and reload preserve the folder the user made.
    if (id === 'mini' && step >= 2 && ![status.skip, status.done].includes(mode)) {
      const icons = pair || state.current?.pair
      if (
        Array.isArray(icons) &&
        icons.length === 2 &&
        icons[0] !== icons[1] &&
        icons.every((k) => book.mini.apps.includes(k))
      )
        record.pair = [...icons]
    }
    if (reading(id) || id === 'setup' || mode === status.skip) state.returnTo = null
    else if (state.current && reading(state.current.id)) {
      state.returnTo = { ...state.current, status: status.pause }
      state.records[state.current.id] = state.returnTo
    }
    state.records[id] = record
    if (mode === status.active || mode === status.pause) state.current = record
    else {
      state.current = mode === status.done ? state.returnTo : null
      state.returnTo = null
    }
    save()
  }
  function mark(id, mode = status.done) {
    if (!Object.hasOwn(book.items, id) || done(id)) return
    state.records[id] = { id, version: book.items[id].version, step: 0, status: mode, at: Date.now() }
    save()
  }
  function question(n) {
    if (!Number.isInteger(n) || n < 0 || n >= book.assistant.length) return
    state.questions = state.questions.filter((x) => x !== n).concat(n)
    mark(book.groups.faq[n])
    save()
  }
  function reset() {
    state.records = {}
    state.questions = []
    state.current = null
    state.returnTo = null
    state.seenVersion = version
    write(completionKey, null)
    write('warmth.local.guide.seen', null)
    save()
  }
  merge()
  return { state, done, track, mark, save, reset, question, merge }
}

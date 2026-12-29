import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { test } from 'node:test'
import {
  languages,
  changesSince,
  version,
  registry,
  progress,
  status,
  completionKey,
  historyKey,
  preferences,
} from '../../os/onboarding/engine.mjs'

const source = new URL('../../os/onboarding/', import.meta.url)
const json = (key) => JSON.parse(readFileSync(new URL(key + '.json', source), 'utf8'))
const book = registry(json('scripts'))
const memory = new Map()
globalThis.localStorage = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, v) => memory.set(key, v),
  removeItem: (key) => memory.delete(key),
}
const start = (prefs = preferences()) => progress(book, prefs, () => assert.fail('unexpected storage warning'))

test('each lesson has a stable ID, a shipped target and all five translations', () => {
  assert.deepEqual(
    Object.values(book.groups).map((list) => list.length),
    [12, 6, 16, 7, 14, 6, 14, 8, 10, 8, 6, 12],
  )
  assert.equal(book.ids.length, 119)
  for (const item of Object.values(book.items)) {
    if (item.app === 'GuideCenter') continue
    assert.match(item.app, /^[A-Za-z]+(?:\.dc)?(?:#\/?[a-z-]+)?$/)
    const [name, hash] = item.app.split('#')
    assert.ok(existsSync(new URL('../' + name + (name === 'Home' ? '.dc' : '') + '.html', source)), item.app)
    if (name === 'Chizu') assert.ok(existsSync(new URL('../../chizu/modules' + hash, source)), item.app)
  }
  for (const id of [
    ...book.preview,
    ...book.assistant,
    ...Object.values(book.scenes),
    ...json('scripts').practiceRequired,
  ])
    assert.ok(book.items[id], id)
  for (const sequence of Object.values(book.spotlights)) {
    for (const { lesson, target, completeOn } of sequence) {
      assert.ok(book.items[lesson].requiresEvent, lesson)
      assert.ok(target && completeOn)
    }
  }
  const tw = json('zh-Hant')
  for (const lang of Object.keys(languages)) {
    const pack = json(lang)
    assert.deepEqual(Object.keys(pack), Object.keys(tw))
    for (const id of book.ids) {
      assert.ok(
        pack[id]?.trim() && pack[id + '.info']?.trim() && pack['group.' + book.items[id].cat]?.trim(),
        lang + ' ' + id,
      )
    }
    for (const key of Object.keys(pack)) assert.doesNotMatch(pack[key], /[<>]/)
  }
})

test('only the expected real action can advance a running exercise', () => {
  memory.clear()
  let log = start()
  log.track('folder', 0)
  assert.equal(book.advance(log.state.current, 'desktop.folder.created'), null)
  assert.equal(book.advance(log.state.current, 'next'), null)
  const step = book.advance(log.state.current, 'desktop.edit.entered')
  assert.deepEqual(step, { step: 1, finished: false })
  log.track('folder', step.step, status.pause)
  log = start()
  assert.equal(log.state.current.step, 1)
  assert.equal(book.advance(log.state.current, 'desktop.folder.created'), null)
  log.track('folder', 1)
  assert.equal(book.advance(log.state.current, 'desktop.folder.created').finished, true)
  log.track('folder', 1, status.done)
  assert.equal(start().state.current, null)
})

test('completion projection only includes versioned lesson IDs and requires opt-in', () => {
  memory.clear()
  memory.set('real-data', 'keep')
  const prefs = preferences()
  const log = start(prefs)
  log.mark('role.add')
  log.question(2)
  log.track('tour', 4)
  assert.equal(memory.has(completionKey), false)
  prefs.sync = true
  log.save()
  assert.deepEqual(JSON.parse(memory.get(completionKey)), { 'role.add': 1, 'faq.wallet': 1 })
  memory.delete(historyKey)
  assert.equal(start().done('role.add'), false)
  const other = start(prefs)
  assert.equal(other.done('role.add'), true)
  assert.ok(!other.state.current)
  assert.deepEqual(other.state.questions, [])
  other.reset()
  assert.equal(start(prefs).done('role.add'), false)
  assert.equal(memory.get('real-data'), 'keep')
})
test('reject obsolete cursors and unknown cloud data, preserve a local session without storage', () => {
  memory.clear()
  memory.set(
    historyKey,
    JSON.stringify({
      current: { version: 2, id: 'folder', step: 9, status: status.active },
      questions: [-1, 2, 'x'],
    }),
  )
  memory.set(completionKey, JSON.stringify({ 'desk.edit': -2, missing: 1 }))
  const log = start({ ...preferences(), sync: true })
  assert.equal(log.state.current, null)
  assert.deepEqual(log.state.questions, [2])
  assert.equal(log.done('desk.edit'), false)
  let warnings = 0
  const real = globalThis.localStorage
  try {
    globalThis.localStorage = null
    const ephemeral = progress(book, preferences(), () => warnings++)
    ephemeral.track('role', 1)
    ephemeral.mark('role.center')
    assert.equal(ephemeral.done('role.center'), true)
    assert.ok(warnings)
  } finally {
    globalThis.localStorage = real
  }
  assert.deepEqual(changesSince(version), [])
  assert.ok(changesSince(0).every((id) => book.items[id]))
})

test('a reader can pause inside a guided action and get back to the same lesson', () => {
  memory.clear()
  const log = start()
  log.track('reader.desk', 4)
  log.track('folder', 0)
  log.track('folder', 1, status.pause)
  let other = start()
  assert.equal(other.state.current.id, 'folder')
  assert.equal(other.state.returnTo.id, 'reader.desk')
  assert.equal(other.state.returnTo.step, 4)
  other.track('folder', 1)
  other.track('folder', 1, status.done)
  other = start()
  assert.equal(other.state.current.id, 'reader.desk')
  assert.equal(other.state.current.step, 4)
  assert.equal(other.state.returnTo, null)
  other.track('tour', 6)
  other.track('chat', 0)
  other.track('chat', 0, status.skip)
  assert.equal(start().state.current, null)
  assert.equal(start().state.returnTo, null)
})

test('the short guide stores only allowed folder IDs and drops them on completion', () => {
  memory.clear()
  const log = start({ ...preferences(), sync: true })
  const { steps, apps } = book.mini
  assert.equal(steps.filter((s) => !!s.lesson).length, 4)
  assert.equal(new Set(steps.map((s) => s.event)).size, steps.length)
  for (const { lesson, title } of steps) {
    if (lesson) assert.ok(book.items[lesson])
    for (const code of Object.keys(languages)) assert.ok(json(code)[title])
  }
  for (const bad of [['chat', 'chat'], ['chat', 'private'], ['role'], { input: 'private' }]) {
    log.track('mini', 2, status.active, bad)
    assert.equal(log.state.current.pair, undefined)
    assert.ok(!memory.get(historyKey).includes('private'))
  }
  const pair = [apps[1], apps[3]]
  log.track('mini', 2, status.active, pair)
  log.track('mini', 3, status.pause)
  const other = start({ ...preferences(), sync: true })
  assert.deepEqual(other.state.current.pair, pair)
  other.track('mini', 4)
  other.track('life', 0)
  other.track('life', 0, status.done)
  assert.deepEqual(other.state.current.pair, pair)
  other.track('mini', 4, status.done)
  assert.equal(other.state.current, null)
  assert.ok(!memory.get(historyKey).includes('"pair"'))
  assert.deepEqual(JSON.parse(memory.get(completionKey)), {})
})

test('spring sampling has a stable endpoint on both display clocks', async () => {
  const { spring } = await import('../../os/onboarding/spring.mjs')
  for (const speed of [-1, 0, 1.4]) {
    const frames = (hz) => Array.from({ length: hz + 1 }, (_, i) => spring(i / hz, speed))
    const normal = frames(60)
    assert.deepEqual(
      normal,
      frames(120).filter((_, i) => i % 2 === 0),
    )
    assert.equal(normal.at(-1), 1)
    assert.equal(normal[0], 0)
    assert.ok(normal.every((v) => Number.isFinite(v) && v > -0.03 && v < 1.03))
  }
})

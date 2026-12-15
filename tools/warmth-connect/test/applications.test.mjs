import test from 'node:test'
import assert from 'node:assert/strict'
import { chain, executeLocal } from '../../../os/flow/graph.mjs'
import { trpgSaves, gameSelection, saveAngelDraft } from '../../../os/flow/applications.mjs'

const storage = {
  getItem(key) {
    assert.equal(key, 'warmth.trpg.saves')
    return JSON.stringify([
      {
        id: 's1',
        title: '湖畔',
        visited: ['a', 'b'],
        clues: ['hidden'],
        updated: 3000,
        ended: null,
        party: ['private'],
        mod: { spoiler: 1 },
        log: ['private'],
      },
      { id: 's2', title: '海邊' },
    ])
  },
}
test('an explicit single game save exports counters without private party data, hidden scenes or conversations', () => {
  const graph = chain('進度', ['game', { save: 's1' }], 'output')
  assert.equal(trpgSaves(storage).length, 2)
  assert.deepEqual(gameSelection(graph, 's1', storage), {
    title: '湖畔',
    visited: 2,
    clues: 1,
    finished: false,
    updated: 3000,
  })
  assert.throws(() => gameSelection(graph, 's2', storage))
  assert.throws(() => gameSelection({ ...graph, character: 'actor' }, 's1', storage))
  for (const next of ['memory', 'remember', 'draft', 'mcp', 'character', 'model', 'calendar']) {
    assert.throws(() => gameSelection(chain('進度', ['game', { save: 's1' }], next), 's1', storage))
  }
  assert.throws(() =>
    gameSelection(chain('進度', ['game', { save: 's1' }], ['game', { save: 's2' }]), 's1', storage),
  )
})
test('ANGEL.NET exports one confirmed local draft and handles existing drafts, quotas and account changes', async () => {
  let user = 'one',
    draft = '',
    writes = 0
  const output = executeLocal('draft', {}, { input: { answer: '日安', model: 'model' } })
  assert.equal(output.text, '日安')
  const host = {
    draftOwner: () => user,
    draftStore(kind, max) {
      assert.equal(kind, 'angel')
      assert.equal(max, 500)
      return {
        ready: Promise.resolve(),
        get: () => draft,
        saveNow: (id, text) => {
          assert.equal(id, 'compose')
          writes++
          draft = text
          return true
        },
      }
    },
  }
  const ok = () => true
  assert.equal(await saveAngelDraft(output, host, () => false, ok), false)
  assert.equal(writes, 0)
  await assert.rejects(
    saveAngelDraft(
      output,
      host,
      () => {
        user = 'two'
        return true
      },
      ok,
    ),
    /切換/,
  )
  await assert.rejects(saveAngelDraft({ ...output, text: 'a'.repeat(501) }, host, ok, ok))
  await assert.rejects(saveAngelDraft(output, host, ok, () => false))
  assert.equal(await saveAngelDraft(output, host, (m) => m.includes(output.text), ok), true)
  assert.equal(draft, output.text)
  await assert.rejects(saveAngelDraft(output, host, ok, ok), /已有草稿/)
  assert.equal(writes, 1)
})

import { scopePolicy, agenda, readTheme, studyProgress, vocabulary } from '../../../os/flow/personal.mjs'
import { eventFile } from '../../../os/flow/calendar-file.mjs'
test('Academy returns only per-language activity, vocabulary and current system tone use explicit field lists', () => {
  const today = new Date(2026, 11, 15, 8)
  const raw = {
    L: {
      ja: {
        v: { 日: { n: 3, b: 2, due: today.getTime() + 1000 }, 月: { b: 0, due: today.getTime() - 1 } },
        mis: { problem: { question: 'hidden' } },
        q: { q1: { ok: 2, n: 3 } },
        wr: ['hidden'],
        days: { '2026-12-14': 7, '2026-11-10': 8 },
      },
      en: { wr: ['hidden'] },
    },
  }
  const st = { getItem: (k) => (k === 'warmth.academy.v1' ? JSON.stringify(raw) : 'ocean') }
  const data = studyProgress('ja', st, today)
  assert.equal(data.due, 1)
  assert.equal(data.mastered, 1)
  assert.equal(data.attempts, 3)
  assert.equal(data.correct, 2)
  assert.equal(data.activity.length, 7)
  assert.equal(data.activity[5].activities, 7)
  assert.equal(data.mistakes, 1)
  assert.doesNotMatch(JSON.stringify(data), /hidden|problem|2026-11-10/)
  assert.equal(readTheme(st).tone, 'ocean')
  assert.throws(() => studyProgress('ko', st))
  assert.throws(() => scopePolicy('academy', { language: 'ja' }, { character: 'x' }))
  assert.throws(() => scopePolicy('calendar', {}, { character: 'x' }))
  assert.deepEqual(
    vocabulary(
      [
        { word: 'a', meaning: 'A', secret: 'not shared' },
        { word: 'b', meaning: 'B', characterId: 'y' },
      ],
      5,
    ),
    [{ word: 'a', meaning: 'A' }],
  )
})
test('agenda projection returns only active, unfinished reminders for the bound actor', () => {
  const date = new Date(2026, 11, 13)
  const p = { active: true, characterId: 'reader', title: '閱讀', time: '08:30', repeat: 'daily' }
  const rows = [
    { ...p, doneDates: ['2026-12-13'] },
    { ...p, active: false },
    { ...p, characterId: 'other' },
    { ...p, repeat: 'weekly', weekday: 0 },
    { ...p, title: '複習', repeat: 'weekdays', time: '07:00' },
    { ...p, repeat: 'once', date: '2026-12-15' },
  ]
  assert.deepEqual(agenda(rows, 'reader', 2, date), [
    { date: '2026-12-13', time: '08:30', title: '閱讀' },
    { date: '2026-12-14', time: '07:00', title: '複習' },
    { date: '2026-12-14', time: '08:30', title: '閱讀' },
  ])
  assert.deepEqual(agenda(rows, '', 2, date), [])
  assert.throws(() => scopePolicy('plans', { days: 1 }, { character: '' }))
  assert.throws(() => gameSelection(chain('private', 'game', 'academy'), 'x', storage))
})
test('calendar export folds UTF-8 lines at 75 octets, escapes titles, converts offset times and rejects property injection', () => {
  const trigger = { timestamp: '2026-12-10T00:00:00.000Z' }
  const c = {
    title: '日文,英文;韓文 ' + '閱讀'.repeat(40),
    start: '2026-12-15T09:00+08:00',
    offset: 1440,
    minutes: 30,
  }
  const file = eventFile(c, trigger)
  assert.equal(file.name, 'event.ics')
  for (const line of file.text.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75)
  assert.match(file.text, /DTSTART:20261216T010000Z\r\nDTEND:20261216T013000Z/)
  assert.ok(file.text.includes('日文\\,英文\\;韓文'))
  assert.throws(() => eventFile({ ...c, title: '日文\r\nATTENDEE:a' }, trigger))
  assert.throws(() => eventFile({ ...c, start: '2026-02-29T19:20Z' }, trigger))
})

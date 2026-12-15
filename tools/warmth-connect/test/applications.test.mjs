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

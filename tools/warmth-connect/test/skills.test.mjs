import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { chain } from '../../../os/flow/graph.mjs'
import { skillVersion, exportSkill, importSkill, portable } from '../../../os/flow/skills.mjs'
const ff = createRequire(import.meta.url)('../../../vendor/fflate/fflate.umd.js')

function sample() {
  const graph = chain('讀書計畫', 'character', 'approval', 'output')
  graph.character = 'private'
  graph.nodes[1].config.actor = 'friend'
  graph.nodes[1].config.share = true
  graph.budget = 200
  return { kind: 'warmth.skill.v1', graph, instructions: '# 開始學習' }
}
test('skills ZIP round-trip preserves Markdown, versions and graph, never inherited permissions or sharing', async () => {
  const pack = sample()
  const v = skillVersion('daily', pack, null, 0)
  const next = skillVersion('daily', { ...pack, instructions: 'updated' }, v, 1)
  assert.equal(next.versions.length, 2)
  assert.throws(() => skillVersion('daily', pack, next, 1))
  assert.equal(v.versions.length, 1)
  const bytes = await exportSkill(next.versions[1], 2, ff)
  const data = ff.unzipSync(bytes)
  assert.deepEqual(JSON.parse(ff.strFromU8(data['permissions.json'])), { requested: ['character'] })
  assert.equal(JSON.parse(ff.strFromU8(data['manifest.json'])).version, 2)
  assert.equal(ff.strFromU8(data['SKILL.md']), 'updated')
  const imported = await importSkill(bytes, ff)
  assert.equal(imported.instructions, 'updated')
  assert.deepEqual(imported.graph, portable(pack.graph))
  assert.equal(imported.graph.budget, 0)
  assert.equal(imported.graph.character, '')
  assert.equal(imported.graph.nodes[1].config.actor, '')
  assert.equal(imported.graph.nodes[1].config.share, false)
  assert.equal(pack.graph.character, 'private')
})
test('skill archive rejects path changes, scripts, damaged content and oversized unpacking', async () => {
  const data = ff.unzipSync(await exportSkill(sample(), 1, ff))
  for (const [path, bytes] of [
    ['../entry', new Uint8Array()],
    ['code.js', new Uint8Array()],
    ['SKILL.md', ff.strToU8('replacement')],
    ['instructions.md', new Uint8Array(1048576)],
  ])
    await assert.rejects(importSkill(ff.zipSync({ ...data, [path]: bytes }), ff))
  assert.throws(() => skillVersion('a', { ...sample(), instructions: 'Bearer private-key-credential' }))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { chain, compile, copy, makeNode } from '../../../os/flow/graph.mjs'
import { archiveParts, renderBrief, readBrief, selectedSource } from '../../../os/flow/table-brief.mjs'
import { portable } from '../../../os/flow/skills.mjs'
import { Runtime } from '../../../os/flow/runtime.mjs'
import { randomUUID } from 'node:crypto'

async function fixture() {
  const docs = await Promise.all(
    ['AbC\n\n帶回書籤\n\nPRIVATE', 'ＡＢＣ\r\n\r\n接著出發'].map((body) =>
      archiveParts({
        id: randomUUID(),
        title: 'PRIVATE FILENAME',
        rev: 1,
        body,
      }),
    ),
  )
  const sources = docs.map((doc) => selectedSource(doc, [1, 0]))
  const config = { sources, rules: 'warmth', view: 'compare' }
  const graph = chain('整理', ['table', config], 'output')
  return { docs, sources, config, graph }
}
test('TABLE dossiers honor block order, normalization, filtering and size limits, never use filenames in workflow content', async () => {
  const { docs, sources, config, graph } = await fixture()
  compile(graph)
  assert.doesNotMatch(JSON.stringify(graph), /PRIVATE|書籤/)
  const result = renderBrief(config, docs)
  assert.equal(result.duplicates, 1)
  assert.equal(result.matched, 3)
  assert.match(result.text, /2d6/)
  assert.doesNotMatch(result.text, /PRIVATE/)
  assert.match(result.text, /接著出發/)
  const only = renderBrief({ ...config, view: 'prepare', rules: 'beacon' }, docs, '書籤')
  assert.equal(only.matched, 1)
  assert.match(only.text, /開團前/)
  assert.doesNotMatch(only.text, /接著出發/)
  assert.match(only.text, /d20/)
  assert.throws(() => renderBrief(config, docs, 'x'.repeat(81)))
  assert.throws(() => renderBrief(config, [docs[1], docs[0]]))
  const large = await archiveParts({ id: randomUUID(), rev: 1, title: 'x', body: '朗'.repeat(20000) })
  assert.throws(
    () => renderBrief({ sources: [selectedSource(large, [0])], rules: 'none', view: 'recap' }, [large]),
    /48 KiB/,
  )
  const leaked = await archiveParts({ id: randomUUID(), rev: 1, title: 'x', body: 'Bearer notARealSecret' })
  assert.throws(
    () => renderBrief({ sources: [selectedSource(leaked, [0])], rules: 'none', view: 'recap' }, [leaked]),
    /憑證/,
  )
  const request = async (path, signal, b) => {
    assert.equal(path, 'core/table-archives')
    assert.deepEqual(
      b.sources,
      sources.map(({ id, rev }) => ({ id, rev })),
    )
    return { items: docs.map(({ id, rev, title, blocks }) => ({ id, rev, title, body: 'changed', blocks })) }
  }
  await assert.rejects(readBrief(config, '', request), /重新挑選/)
})
test('private references cannot become a skill, payment, model prompt, memory, subflow, post or tool', async () => {
  const { graph } = await fixture()
  assert.throws(() => portable(graph))
  for (const type of [
    'mcp',
    'device',
    'sendDevice',
    'media',
    'calendar',
    'network',
    'subflow',
    'character',
    'model',
    'draft',
    'remember',
    'memory',
    'world',
    'game',
    'table',
    'planner',
    'file',
    'resource',
    'prompt',
  ]) {
    const g = copy(graph)
    g.nodes.push(makeNode(type, 3))
    g.edges.push({ from: g.nodes[2].id, to: g.nodes[3].id })
    assert.throws(() => compile(g), /只可連接/)
  }
  for (const mutate of [
    (g) => (g.character = 'c1'),
    (g) => (g.budget = 100),
    (g) => (g.nodes[1].retries = 2),
    (g) => (g.edges[0].when = 'error'),
    (g) => (g.nodes[2].config.value = '{{trigger.message}}'),
    (g, s) => (s[0].id = '{{input.message}}'),
    (g, s) => (s[0].blocks = [-1]),
    (g, s) => (s[0].blocks = [1, 1]),
    (g, s) => (s[0].blocks = Array.from({ length: 49 }, (_, i) => i)),
    (g, s) => (s[0].stamp = 'x'),
    (g, s) => (s[0].secretSource = true),
    (g, s) => (s[0].rev = 0),
    (g, s) => s.push(s[0]),
    (g, s) => s.pop(),
  ]) {
    const g = copy(graph)
    mutate(g, g.nodes[1].config.sources)
    assert.throws(() => compile(g))
  }
})
test('only an explicit device launch may start an archive flow and it always stops for review', async () => {
  const { graph } = await fixture()
  const m = new Map()
  const db = {
    get: (t, k) => copy(m.get(t + '/' + k) ?? null),
    change(t, k, fn) {
      const row = fn(this.get(t, k))
      m.set(t + '/' + k, copy(row))
      return row
    },
  }
  const rt = new Runtime(db, {
    localArchives: true,
    policy: (n) => (n.type === 'table' ? { confirm: 'read' } : {}),
  })
  await rt.save('w', graph)
  await rt.publish('w', 1)
  await assert.rejects(rt.schedule('w', 1, {}), /手動/)
  await assert.rejects(rt.start('w', 1), /手動/)
  await assert.rejects(rt.start('w', 1, '', 'r', { manual: true, schedule: 's1' }), /手動/)
  await assert.rejects(new Runtime(db, {}).start('w', 1, '', 'r', { manual: true }), /手動/)
  await rt.start('w', 1, '', 'r', { manual: true })
  await rt.advance('r')
  await rt.advance('r')
  assert.equal(db.get('runs', 'r').status, 'WaitingApproval')
  assert.doesNotMatch(JSON.stringify(db.get('runs', 'r')), /書籤|PRIVATE/)
})

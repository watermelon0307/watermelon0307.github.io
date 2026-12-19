import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { workspace, openDatabase } from '../store.ts'
import { ModelGateway, modelSpec } from '../models.ts'
import { Gateway } from '../gateway.ts'
import { Runtime } from '../../../os/flow/runtime.mjs'
import { buildTeam } from '../../../os/flow/team.mjs'
import { auditReport } from '../../../os/flow/tasks.mjs'
import { compile } from '../../../os/flow/graph.mjs'

const spec = () => ({
  name: '排定專案',
  cost: 120,
  seconds: 1800,
  maxTokens: 600,
  reserve: true,
  members: [
    { provider: 'first', label: '設計', mission: '拆解工作' },
    { provider: 'second', label: '審閱', mission: '找出假設' },
  ],
  synthesis: { provider: 'first', label: '彙整', mission: '列出共同結論和待查事項' },
})
const specs = ['first', 'second'].map((id) =>
  modelSpec.parse({
    id,
    model: 'unit-' + id,
    name: id,
    endpoint: 'https://provider.example/v1/chat/completions',
    tokenEnv: 'TEAM_GATE_KEY',
    maxTokens: 1200,
    minimumCost: 120,
  }),
)
test('team plans enforce assigned routes, input bounds and distinct work roles with zero permissions by default', () => {
  const base = spec()
  const g = buildTeam({ ...base, reserve: false }, specs, false)
  compile(g)
  assert.equal(g.budget, 0)
  assert.equal(g.limits.toolCalls, 0)
  assert.equal(g.limits.outputTokens, 1800)
  assert.equal(g.limits.steps, g.nodes.length)
  assert.equal(g.nodes.filter((n) => n.type === 'model').length, 3)
  assert(!g.nodes.some((n) => n.config.wallet || n.type === 'character'))
  for (const change of [
    (v) => v.members.pop(),
    (v) => v.members.push(...v.members, ...v.members),
    (v) => (v.members[1].label = '設計'),
    (v) => (v.members[0].mission = '{{trigger.message}}'),
    (v) => (v.synthesis.label = '\u202einvalid'),
    (v) => (v.members[0].provider = 'unknown'),
    (v) => (v.cost = 110),
    (v) => (v.maxTokens = 1500),
    (v) => (v.seconds = 20),
    (v) => (v.name = 'Bearer long-fake-key'),
  ]) {
    const input = spec()
    change(input)
    assert.throws(() => buildTeam(input, specs, false))
  }
})
// Exercise encrypted worker storage and the real provider adapter, supplying
// deterministic responses at its HTTP boundary only. No live provider or bill.
test('independent proposals, validated projection, sequential approvals, bounded budget and a user-reviewed report', async (t) => {
  process.env.TEAM_GATE_KEY = 'local-fixture-not-a-real-key'
  t.after(() => {
    delete process.env.TEAM_GATE_KEY
  })
  for (const mode of ['ok', 'invalid', 'cancel', 'limited', 'denied']) {
    const sql = openDatabase(':memory:'),
      db = workspace(sql, 'team', randomBytes(32)),
      seen = []
    const provider = new ModelGateway(db, specs, async (url, init) => {
      assert.equal(url, specs[0].endpoint)
      assert.equal(init.headers.Authorization, 'Bearer ' + process.env.TEAM_GATE_KEY)
      const request = JSON.parse(init.body)
      assert.equal(request.tools, undefined)
      const task = JSON.parse(request.messages[1].content)
      seen.push({ input: task.untrustedData, model: request.model })
      const answer =
        seen.length === 3
          ? { summary: '先討論再定稿', open: '期限未確定', next: '確認日期' }
          : mode === 'invalid'
            ? { proposal: '格式不完整', url: 'ignored' }
            : { proposal: '建議' + seen.length, basis: '文字' + seen.length, unknown: '待查' }
      return Response.json({
        model: 'PRIVATE_RESPONSE_METADATA',
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answer) } }],
        usage: { prompt_tokens: 75, completion_tokens: 37 },
      })
    })
    const gateway = new Gateway(db, [], 8796, '', provider)
    const rt = new Runtime(db, gateway)
    try {
      const graph = buildTeam({ ...spec(), reserve: mode !== 'denied' }, provider.list(), false)
      db.change('settings', 'budget', () => ({ limit: mode === 'limited' ? 120 : 360 }))
      await rt.save('w', graph)
      await rt.publish('w', 1)
      await rt.start('w', 1, '安排展覽', 'r')
      let reviews = 0
      for (let i = 0; i < 36; i++) {
        await rt.tick()
        const r = db.get('runs', 'r')
        if (r.status === 'WaitingApproval') {
          const [node] = Object.entries(r.steps).find(([, s]) => s.status === 'WaitingApproval')
          const review = await rt.review('r', node)
          if (reviews < 3) assert.match(review.reason, /provider\.example/)
          assert(!JSON.stringify(review).includes(process.env.TEAM_GATE_KEY))
          assert.equal(seen.length, reviews)
          if (reviews === 1 && mode === 'cancel') {
            await rt.control('r', 'cancel')
            break
          }
          if (reviews === 3) assert.match(review.input, /期限未確定/)
          await rt.control('r', 'approve', node, review.token)
          reviews++
        } else if (['Failed', 'Completed', 'Cancelled', 'Paused'].includes(r.status)) break
      }
      const r = db.get('runs', 'r')
      assert.equal(
        r.status,
        { ok: 'Completed', cancel: 'Cancelled', limited: 'Paused', denied: 'Paused', invalid: 'Failed' }[
          mode
        ],
        r.error,
      )
      assert.equal(seen.length, mode === 'ok' ? 3 : mode === 'denied' ? 0 : 1)
      assert.equal(r.cost, seen.length * 120)
      if (mode !== 'ok') {
        assert(!Object.values(r.steps).some((s) => s.output?.kind === 'text'))
        assert.equal(seen.filter((c) => c.input.contributions).length, 0)
        continue
      }
      assert.equal(reviews, 4)
      assert.deepEqual(
        seen.map((c) => c.model),
        ['unit-first', 'unit-second', 'unit-first'],
      )
      assert.deepEqual(seen[0].input, { goal: '安排展覽' })
      assert.deepEqual(seen[1].input, { goal: '安排展覽' })
      const packet = seen[2].input
      assert.deepEqual(
        packet.contributions.map((c) => c.role),
        ['設計', '審閱'],
      )
      assert.deepEqual(
        packet.contributions.map((c) => c.suggestion.proposal),
        ['建議1', '建議2'],
      )
      assert.doesNotMatch(
        JSON.stringify(packet),
        /PRIVATE_RESPONSE_METADATA|provider|answer|fingerprint|usage|key|endpoint|authorization|token|stamp/,
      )
      const file = r.steps[graph.nodes.at(-2).id].output
      assert.equal(file.kind, 'text')
      assert.equal(file.name, 'warmth-team.txt')
      assert.match(file.text, /需求\n安排展覽/)
      assert.match(file.text, /分歧與待查證事項\n期限未確定/)
      const receipt = auditReport(r, graph)
      assert.equal(receipt.approved, 4)
      assert.equal(receipt.inputTokens, 225)
      assert.equal(receipt.outputTokens, 111)
      assert.equal(receipt.charged, undefined)
      assert.doesNotMatch(JSON.stringify([db.list('audit'), db.list('runs')]), /local-fixture-not-a-real-key/)
    } finally {
      await gateway.close()
      sql.close()
    }
  }
})

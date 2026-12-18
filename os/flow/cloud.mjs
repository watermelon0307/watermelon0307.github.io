import { check, compile, safeData, size, chain } from './graph.mjs'
import { Runtime } from './runtime.mjs'

// Cloud jobs cannot open local data, call providers, change account data or spend funds.
const allowed = new Set(
  'trigger time data parse switch csv filter sort aggregate formatTime unique loop condition merge output study file agendaFile fail'.split(
    ' ',
  ),
)
function withoutCredentials(value) {
  safeData(value)
  check(
    !/(?:\b(?:sk-|gh[pousr]_|sb_secret_|github_pat_|eyJ)[a-zA-Z0-9._-]{12,}|-----BEGIN .*PRIVATE KEY)/.test(
      JSON.stringify(value),
    ),
    '請移除憑證',
  )
}

export function validateCloud(b) {
  check(b && typeof b === 'object' && !Array.isArray(b) && size(b) < 24000, '雲端任務須小於 24,000 字元')
  check(
    typeof b.request === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(b.request),
    '請求識別碼無效',
  )
  check(Number.isSafeInteger(b.version) && b.version > 0 && b.version <= 100, '請先發布工作流')
  check(typeof b.message === 'string' && b.message.length <= 4000, '輸入最多 4,000 字')
  check(
    typeof b.due === 'string' &&
      Number.isFinite(Date.parse(b.due)) &&
      new Date(b.due).toISOString() === b.due &&
      [0, 1, 7].includes(b.period) &&
      Number.isInteger(b.times) &&
      b.times >= 1 &&
      b.times <= (b.period ? 30 : 1),
    '排程時間或次數不正確',
  )
  const g = b.graph
  check(
    !g?.character && g?.nodes?.length <= 24 && g.edges?.length <= 40,
    '雲端僅處理無角色、最多 24 個節點及 40 條連線的流程',
  )
  withoutCredentials(b)
  for (const n of g.nodes)
    check(
      allowed.has(n.type) && !n.breakpoint,
      '雲端僅接受時間、資料、分支與輸出，請移除斷點和需要授權的節點',
    )
  compile(g)
  return {
    request: b.request,
    version: b.version,
    message: b.message,
    due: b.due,
    period: b.period,
    times: b.times,
    graph: g,
  }
}

// Results from another device are user data, not privileged facts. Bind
// the returned envelope to the original graph. The database writes the
// source, operation reference and finished time itself. Outputs are only
// shown as escaped text and never interpreted as calls or permissions.
export function deviceResult(job, value) {
  const { graph } = validateCloud(job)
  const invalid = '接手結果與工作流不符，請重新核對'
  check(value && typeof value === 'object' && size(value) < 15000, invalid)
  withoutCredentials(value)
  check(
    Object.keys(value).sort().join() === 'finished,outputs,steps' &&
      typeof value.finished === 'string' &&
      Number.isFinite(Date.parse(value.finished)) &&
      Array.isArray(value.steps) &&
      Array.isArray(value.outputs) &&
      value.steps.length === graph.nodes.length,
    invalid,
  )
  let outputs = 0
  const steps = value.steps.map((step, index) => {
    const node = graph.nodes[index]
    check(step && node.id === step.id && Object.keys(step).every((k) => ['id', 'state', 'ms'].includes(k)), invalid)
    if (step.state === 'Skipped') {
      check(node.type !== 'trigger' && step.ms == null, invalid)
      return { id: node.id, state: step.state }
    }
    check(step.state === 'Completed' && Number.isSafeInteger(step.ms) && step.ms >= 0 && step.ms <= 90000, invalid)
    if (node.type === 'output') outputs++
    return { id: node.id, state: step.state, ms: step.ms }
  })
  check(value.outputs.length === outputs, invalid)
  return { steps, outputs: value.outputs }
}

export async function executeCloud(payload, probe = false) {
  const { graph, message } = validateCloud(
    probe
      ? {
          request: crypto.randomUUID(),
          version: 1,
          due: new Date().toISOString(),
          period: 0,
          times: 1,
          message: 'clock',
          graph: chain('clock', 'time', 'output'),
        }
      : payload,
  )
  const rows = new Map()
  const db = {
    get: (k, id) => structuredClone(rows.get(k + ':' + id)),
    change: (k, id, fn) => {
      const row = fn(db.get(k, id))
      rows.set(k + ':' + id, structuredClone(row))
      return row
    },
  }
  const engine = new Runtime(db, {})
  await engine.save('cloud', graph)
  await engine.publish('cloud', 1)
  const { id } = await engine.start('cloud', 1, message)
  for (let i = 0; i <= graph.nodes.length + 1; i++) {
    await engine.advance(id)
    const run = db.get('runs', id)
    if (run.status === 'Completed') {
      const result = {
        finished: new Date().toISOString(),
        steps: graph.nodes.map((n) => ({ id: n.id, state: run.steps[n.id].status, ms: run.steps[n.id].ms })),
        outputs: graph.nodes
          .filter((n) => n.type === 'output' && run.steps[n.id].status === 'Completed')
          .map((n) => run.steps[n.id].output),
      }
      check(size(result) < 15000, '輸出過大')
      return safeData(result)
    }
    check(run.status === 'Running' && size(run) < 320000, '請檢查節點資料與資源上限')
  }
  throw Error('超出步數')
}

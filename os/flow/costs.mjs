// Reservations are conservative. A timeout, an interrupted page or an invalid
// response may still incur a provider charge. Never infer a refund from them.
import { check, isModelNode } from './graph.mjs'
const utc = (ms) => new Date(ms).toISOString().slice(0, 10)
const since = (ms, days) => utc(ms - (days - 1) * 86400000)
const validAmount = (x) => Number.isSafeInteger(x) && x >= 0
const fields = ['reserved', 'attempts', 'completed', 'failed', 'metered', 'input', 'output']
const zero = () => Object.fromEntries(fields.map((k) => [k, 0]))
function label(c) {
  const model = c.destination?.model
  const name =
    typeof model === 'string' && /^[a-zA-Z0-9._:/-]{1,120}$/.test(model) && !model.includes('://')
      ? model
      : '未指定模型'
  const source =
    c.destination?.source === 'warmth'
      ? 'warmth'
      : c.destination?.source === 'external'
        ? 'external'
        : 'other'
  return { model: name, source }
}
function bucket(b, tag) {
  return b.ledger?.find((x) => x.day === tag.day && x.model === tag.model && x.source === tag.source)
}
// Called inside the single budget transaction shared by parallel runs.
export function reserve(b, c, ms = Date.now()) {
  b ??= { limit: 0 }
  const day = utc(ms)
  if (b.day !== day) {
    b.day = day
    b.used = 0
  }
  check(validAmount(b.used) && validAmount(b.limit) && validAmount(c.cost) && c.cost > 0, '預算資料無效')
  b.last = null
  if (b.used + c.cost > b.limit) return b
  b.used += c.cost
  b.ledger = (b.ledger || []).filter((row) => row.day >= since(ms, 30))
  let tag = { day, ...label(c) }
  if (!bucket(b, tag) && b.ledger.filter((row) => row.day === day).length >= 32)
    tag = { day, source: tag.source, model: '其他模型' }
  let row = bucket(b, tag)
  if (!row) {
    row = { ...tag, ...zero() }
    b.ledger.push(row)
  }
  row.reserved += c.cost
  row.attempts++
  b.last = tag
  return b
}
export function recordUsage(b, tag, state) {
  const row = bucket(b, tag)
  if (!row || row.completed + row.failed >= row.attempts) return b
  if (state.status === 'Completed') row.completed++
  else row.failed++
  if (tag.source === 'warmth' && validAmount(state.receipt?.amount)) {
    row.charged = (row.charged || 0) + state.receipt.amount
    row.receipts = (row.receipts || 0) + 1
  }
  const u = state.usage
  if (
    validAmount(u?.input) &&
    validAmount(u?.output) &&
    validAmount(row.input + u.input) &&
    validAmount(row.output + u.output)
  ) {
    row.metered++
    row.input += u.input
    row.output += u.output
  }
  return b
}
export function modelReport(b, days = 30, ms = Date.now()) {
  check(Number.isInteger(days) && days > 0 && days <= 30, '請選擇 1 至 30 日')
  const groups = new Map(),
    total = zero()
  for (const row of b.ledger || []) {
    if (row.day < since(ms, days) || row.day > utc(ms)) continue
    const key = JSON.stringify([row.source, row.model])
    if (!groups.has(key)) groups.set(key, { source: row.source, model: row.model, ...zero() })
    const group = groups.get(key)
    for (const field of ['charged', 'receipts']) {
      if (!row[field]) continue
      check(validAmount(row[field]) && validAmount((total[field] || 0) + row[field]), '實收金額無效')
      group[field] = (group[field] || 0) + row[field]
      total[field] = (total[field] || 0) + row[field]
    }
    for (const field of fields) {
      check(validAmount(row[field]) && validAmount(total[field] + row[field]), '用量統計超出範圍')
      group[field] += row[field]
      total[field] += row[field]
    }
  }
  return { rows: [...groups.values()].sort((a, b) => b.reserved - a.reserved), total }
}
export function forecast(g, times) {
  check(Number.isSafeInteger(times) && times >= 1 && times <= 10000, '請輸入 1 至 10,000 次')
  const nodes = g.nodes.filter(isModelNode)
  check(
    nodes.every((n) => validAmount(n.config.cost)),
    '請先檢查模型預算',
  )
  const amount = nodes.reduce((sum, n) => sum + n.config.cost, 0)
  const daily = times * amount,
    monthly = daily * 30
  check(validAmount(monthly), '估算超出範圍')
  return { amount, daily, monthly, calls: times * nodes.length }
}

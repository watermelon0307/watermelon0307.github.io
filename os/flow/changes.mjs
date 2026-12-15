// Keyed, data-only changes. There are deliberately no arbitrary property paths.
// Graph revisions are compared in the same transaction as the change.
import { check, copy, safeData, validId, validateDraft } from './graph.mjs'
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
export function difference(previous, next) {
  const delta = {}
  const { nodes: was, edges: oldEdges, ...oldMeta } = previous
  const { nodes, edges, ...meta } = next
  const before = new Map(was.map((n) => [n.id, n]))
  const changed = nodes.filter((n) => !same(before.get(n.id), n))
  if (changed.length) delta.nodes = copy(changed)
  if (nodes.length !== was.length || nodes.some((n, i) => n.id !== was[i].id))
    delta.order = nodes.map((n) => n.id)
  if (!same(oldMeta, meta)) delta.meta = copy(meta)
  if (!same(oldEdges, edges)) {
    let start = 0,
      end = 0
    while (start < Math.min(oldEdges.length, edges.length) && same(oldEdges[start], edges[start])) start++
    while (
      end < Math.min(oldEdges.length, edges.length) - start &&
      same(oldEdges.at(-1 - end), edges.at(-1 - end))
    )
      end++
    delta.edges = {
      start,
      removed: oldEdges.length - start - end,
      items: copy(edges.slice(start, edges.length - end)),
    }
  }
  return delta
}
export function applyChanges(graph, delta) {
  check(
    delta &&
      typeof delta === 'object' &&
      !Array.isArray(delta) &&
      Object.keys(delta).every((k) => ['meta', 'nodes', 'order', 'edges'].includes(k)),
    '草稿增量格式錯誤',
  )
  safeData(delta)
  const { nodes, edges, ...meta } = graph
  let nextNodes = nodes,
    nextEdges = edges
  if (Object.hasOwn(delta, 'meta')) {
    check(
      delta.meta &&
        typeof delta.meta === 'object' &&
        !Array.isArray(delta.meta) &&
        !Object.hasOwn(delta.meta, 'nodes') &&
        !Object.hasOwn(delta.meta, 'edges'),
      '無效的工作流設定',
    )
  }
  if (Object.hasOwn(delta, 'nodes') || Object.hasOwn(delta, 'order')) {
    const values = new Map(nodes.map((n) => [n.id, n]))
    const order = delta.order ?? nodes.map((n) => n.id)
    const changed = delta.nodes ?? []
    check(
      Array.isArray(order) && order.length <= 1000 && Array.isArray(changed) && changed.length <= 1000,
      '增量節點過多',
    )
    const ids = new Set(order),
      seen = new Set()
    check(order.length === ids.size && order.every(validId), '節點順序無效')
    for (const n of changed) {
      check(n && ids.has(n.id) && !seen.has(n.id), '更新節點無效')
      seen.add(n.id)
      values.set(n.id, n)
    }
    nextNodes = order.map((id) => values.get(id))
  }
  if (Object.hasOwn(delta, 'edges')) {
    const { start, removed, items } = delta.edges || {}
    check(
      Number.isInteger(start) &&
        start >= 0 &&
        Number.isInteger(removed) &&
        removed >= 0 &&
        start + removed <= edges.length &&
        Array.isArray(items) &&
        items.length <= 4000,
      '無效連線增量',
    )
    nextEdges = [...edges.slice(0, start), ...items, ...edges.slice(start + removed)]
  }
  const next = { ...(delta.meta ?? meta), nodes: nextNodes, edges: nextEdges }
  validateDraft(next)
  return next
}

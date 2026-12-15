import { check, safeData } from './graph.mjs'
export { validate } from './schema.mjs'
export function identity(s) {
  const url = new URL(s.url)
  return JSON.stringify([
    s.id,
    s.connectionId,
    url.origin + url.pathname,
    s.via,
    s.transport,
    s.authType,
    s.info?.proto,
  ])
}
const available = (s) =>
  s.on &&
  !s.err &&
  s.url &&
  s.transport !== 'stdio' &&
  (s.transport !== 'sse' || s.via === 'direct') &&
  s.authType !== 'oauth' &&
  !s.locked
function describe(s, t) {
  return {
    id: encodeURIComponent(s.id) + '/' + encodeURIComponent(t.name),
    name: t.name,
    source: s.name,
    server: s.id,
    schema: t.schema,
    outputSchema: t.outputSchema,
    description: t.desc,
    need: t.need,
    readOnly: t.ann?.readOnlyHint === true && !t.ann?.destructiveHint,
    signature: JSON.stringify([
      identity(s),
      t.name,
      t.need,
      t.ann?.destructiveHint,
      t.schema,
      t.outputSchema,
    ]),
  }
}
export function tools(M) {
  if (M.stopped?.()) return []
  return M.servers()
    .filter(available)
    .flatMap((s) => (s.tools || []).map((t) => ({ ...describe(s, t), userOnly: !!M.userOnly?.(t) })))
}
export function bind(M, c, graph) {
  const [id, name] = String(c.tool).split('/').map(decodeURIComponent)
  const server = M.server(id),
    t = server && available(server) && server.tools?.find((t) => t.name === name)
  const tool = t && describe(server, t)
  check(
    tool && tool.id === c.tool && tool.signature === c.signature,
    '服務或工具 Schema 已變更，請重新綁定並發布',
  )
  if (c.agentReadOnly)
    check(tool.readOnly && ['search', 'read'].includes(tool.need), '規劃來源已不符合唯讀條件')
  check(!M.userOnly(t) && !['pay', 'order'].includes(t.need), '高風險工具不可加入工作流')
  const global = M.gate(t.need)
  check(global.ok, global.why)
  if (graph.character) {
    const gate = M.role.gate(graph.character, server.id, t)
    check(gate.ok && M.chatOn(graph.character), gate.why || '角色未啟用工具')
  }
  return { server, t, args: M.argsFor(t, safeData(c.args || {})) }
}

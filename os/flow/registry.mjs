import { check, safeData } from './graph.mjs'
export function validate(value, schema, path = '參數') {
  if (!schema) return
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type]
    check(
      types.some((t) =>
        t === 'array'
          ? Array.isArray(value)
          : t === 'null'
            ? value === null
            : t === 'integer'
              ? Number.isInteger(value)
              : t === 'object'
                ? value && typeof value === 'object' && !Array.isArray(value)
                : typeof value === t,
      ),
      path + ' 需要 ' + types.join('/'),
    )
  }
  if (schema.enum) check(schema.enum.includes(value), path + ' 不在允許值中')
  if (typeof value === 'string')
    check(
      value.length >= (schema.minLength || 0) && value.length <= (schema.maxLength ?? 131072),
      path + ' 長度錯誤',
    )
  if (typeof value === 'number')
    check(
      Number.isFinite(value) &&
        value >= (schema.minimum ?? -Infinity) &&
        value <= (schema.maximum ?? Infinity),
      path + ' 數值超出範圍',
    )
  if (Array.isArray(value)) {
    check(
      value.length >= (schema.minItems || 0) && value.length <= (schema.maxItems ?? 10000),
      path + ' 筆數超出範圍',
    )
    value.forEach((v, i) => validate(v, schema.items, path + '.' + i))
  } else if (value && typeof value === 'object') {
    for (const k of schema.required || []) check(Object.hasOwn(value, k), path + ' 缺少 ' + k)
    for (const [k, v] of Object.entries(value)) {
      check(
        schema.additionalProperties !== false || Object.hasOwn(schema.properties || {}, k),
        path + ' 未宣告欄位 ' + k,
      )
      validate(v, schema.properties?.[k], path + '.' + k)
    }
  }
}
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
  return M.servers()
    .filter(available)
    .flatMap((s) => (s.tools || []).map((t) => describe(s, t)))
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
  check(!M.userOnly(t) && !['pay', 'order'].includes(t.need), '高風險工具不可加入工作流')
  const global = M.gate(t.need)
  check(global.ok, global.why)
  if (graph.character) {
    const gate = M.role.gate(graph.character, server.id, t)
    check(gate.ok && M.chatOn(graph.character), gate.why || '角色未啟用工具')
  }
  return { server, t, args: M.argsFor(t, safeData(c.args || {})) }
}

import { z } from 'zod'
import { ReadConnector, required, serve, boundedGet } from './connector-sdk.ts'
import { check } from '../../os/flow/graph.mjs'

const entity = z.string().regex(/^(?:sensor|light)\.[a-z0-9_]{1,96}$/)
export function homeAssistant(
  base: string,
  selected: string[],
  access: string,
  legacy = false,
  send: typeof fetch = fetch,
) {
  const root = new URL(base)
  check(
    root.protocol === 'https:' &&
      !root.username &&
      !root.password &&
      root.pathname === '/' &&
      !root.search &&
      !root.hash,
    '請使用 Home Assistant 的 HTTPS 來源',
  )
  const allowed = z.array(entity).min(1).max(128).parse(selected)
  const connector = new ReadConnector('warmth-home-assistant', '1.0.0', legacy)
  connector.add({
    name: 'device.status',
    description: 'Read one authorized light or sensor. Cannot change device state.',
    input: z.strictObject({ entity: z.enum(allowed) }),
    output: z.object({
      entity_id: entity,
      state: z.string().max(512),
      last_updated: z.string(),
      unit: z.string().max(64).optional(),
    }),
    read: async ({ entity }, signal) => {
      check(allowed.includes(entity), '未授權的設備')
      const record = JSON.parse(
        await boundedGet(new URL('/api/states/' + entity, root), access, signal, send),
      )
      check(record.entity_id === entity, '設備識別碼錯誤')
      return {
        entity_id: entity,
        state: record.state,
        last_updated: record.last_updated,
        unit: record.attributes?.unit_of_measurement,
      }
    },
  })
  return connector.server
}
if (import.meta.main) {
  const entities = process.argv.slice(2).filter((s) => s !== '--legacy')
  await serve((legacy) => homeAssistant(required('HA_ORIGIN'), entities, required('HA_ACCESS_TOKEN'), legacy))
}

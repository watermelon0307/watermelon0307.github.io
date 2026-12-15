// Read text from an explicit page allow-list, never a workspace-wide search.
// Names are local aliases. Block IDs, mentions, links and children are omitted.
import { z } from 'zod'
import { boundedGet, required, ReadConnector, serve } from './connector-sdk.ts'
import { check } from '../../os/flow/graph.mjs'

const kinds = new Set([
  'heading_1',
  'heading_2',
  'heading_3',
  'paragraph',
  'bulleted_list_item',
  'numbered_list_item',
  'to_do',
  'quote',
  'callout',
  'code',
  'toggle',
])
const block = z.object({ type: z.string(), text: z.string().max(8192), checked: z.boolean().optional() })
const rich = z.array(z.object({ type: z.string(), plain_text: z.string().max(8192) })).max(100)
const cursor = z.string().min(1).max(512)
export function notion(paths: string[], access: string, legacy = false, send: typeof fetch = fetch) {
  check(paths.length > 0 && paths.length <= 32, '請選擇 1 到 32 個知識頁面')
  const pages = new Map<string, string>()
  for (const entry of paths) {
    const m =
      /^([a-zA-Z][a-zA-Z0-9_-]{0,31})=([0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.exec(
        entry,
      )
    check(m && !pages.has(m[1]), '請用不同的短名稱指定 Notion 頁面')
    pages.set(m![1], m![2].replaceAll('-', ''))
  }
  return new ReadConnector('warmth-notion', '1.0.0', legacy).add({
    name: 'notion.read',
    description: 'Read top-level text of a selected Notion page. No links, attachments or nested blocks.',
    input: z.strictObject({
      page: z.enum([...pages.keys()]),
      limit: z.number().int().min(1).max(30).optional(),
      cursor: cursor.optional(),
    }),
    output: z.object({
      page: z.string(),
      blocks: z.array(block).max(30),
      omitted: z.number().int(),
      next: cursor.nullable(),
    }),
    async read({ page, limit = 10, cursor: start }, signal) {
      const id = pages.get(page)
      check(id, '不允許的頁面')
      const url = new URL('https://api.notion.com/v1/blocks/' + id + '/children')
      url.searchParams.set('page_size', String(limit))
      if (start) url.searchParams.set('start_cursor', start)
      const response = z
        .object({
          object: z.literal('list'),
          results: z.array(z.record(z.string(), z.unknown())).max(limit),
          has_more: z.boolean(),
          next_cursor: cursor.nullable(),
        })
        .parse(JSON.parse(await boundedGet(url, access, signal, send)))
      const blocks: z.infer<typeof block>[] = []
      for (const b of response.results) {
        if (
          b.object !== 'block' ||
          b.archived ||
          b.in_trash ||
          typeof b.type !== 'string' ||
          !kinds.has(b.type)
        )
          continue
        const data = z.object({ rich_text: rich, checked: z.boolean().optional() }).parse(b[b.type])
        const text = data.rich_text
          .filter((p) => p.type === 'text')
          .map((p) => p.plain_text)
          .join('')
        if (text)
          blocks.push({ type: b.type, text, ...(b.type === 'to_do' ? { checked: data.checked } : {}) })
      }
      return {
        page,
        blocks,
        omitted: response.results.length - blocks.length,
        next: response.has_more ? response.next_cursor : null,
      }
    },
  }).server
}
if (import.meta.main) {
  const paths = process.argv.slice(2).filter((s) => s !== '--legacy')
  const access = required('WARMTH_NOTION_TOKEN')
  await serve((legacy) => notion(paths, access, legacy))
}

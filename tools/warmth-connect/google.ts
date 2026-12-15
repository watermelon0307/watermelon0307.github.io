// Explicit read-only Google Workspace adapters. No scopes are inferred from a
// token and only the operator-selected services are advertised.
import { z } from 'zod'
import { boundedGet, required, ReadConnector, serve } from './connector-sdk.ts'
import { check } from '../../os/flow/graph.mjs'

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,192}$/)
const query = z.string().max(256)
const limit = z.number().int().min(1).max(50).optional()
const entry = z.object({ id, name: z.string(), mimeType: z.string(), modifiedTime: z.string().optional() })
const item = z.object({
  id: z.string(),
  summary: z.string().optional(),
  status: z.string().optional(),
  start: z
    .object({ date: z.string().optional(), dateTime: z.string().optional(), timeZone: z.string().optional() })
    .optional(),
  end: z
    .object({ date: z.string().optional(), dateTime: z.string().optional(), timeZone: z.string().optional() })
    .optional(),
})
export function google(services: string[], access: string, legacy = false, send: typeof fetch = fetch) {
  check(
    services.length && services.every((k) => ['drive', 'calendar', 'gmail'].includes(k)),
    '請指定允許的 Google 服務',
  )
  const connector = new ReadConnector('warmth-google', '1.0.0', legacy)
  function get(url: string, params: Record<string, string>, signal: AbortSignal) {
    const target = new URL(url)
    for (const [key, value] of Object.entries(params)) target.searchParams.set(key, value)
    return boundedGet(target, access, signal, send)
  }
  if (services.includes('drive')) {
    const endpoint = 'https://www.googleapis.com/drive/v3/files'
    connector
      .add({
        name: 'files.search',
        description: 'Find non-trashed Google Drive files by name.',
        input: z.strictObject({ query, limit }),
        output: z.object({ files: z.array(entry) }),
        read: async ({ query, limit }, signal) => {
          const term = query.replaceAll('\\', '\\\\').replaceAll("'", "\\'")
          return JSON.parse(
            await get(
              endpoint,
              {
                q: 'trashed = false' + (term ? " and name contains '" + term + "'" : ''),
                pageSize: String(limit || 10),
                fields: 'files(id,name,mimeType,modifiedTime)',
                orderBy: 'modifiedTime desc',
              },
              signal,
            ),
          )
        },
      })
      .add({
        name: 'files.read',
        description: 'Export an authorized Google document as plain text.',
        input: z.strictObject({ id }),
        output: z.object({ id, text: z.string().max(65536) }),
        read: async ({ id }, signal) => ({
          id,
          text: await get(endpoint + '/' + id + '/export', { mimeType: 'text/plain' }, signal),
        }),
      })
  }
  if (services.includes('calendar')) {
    connector.add({
      name: 'calendar.list',
      description: 'List events from the authorized primary Google Calendar.',
      input: z.strictObject({
        from: z.string().min(1).max(64).optional(),
        days: z.number().int().min(1).max(31).optional(),
        limit,
      }),
      output: z.object({ items: z.array(item), timeZone: z.string().optional() }),
      read: async ({ from, days, limit }, signal) => {
        const start = from ? Date.parse(z.iso.datetime({ offset: true }).parse(from)) : Date.now()
        return JSON.parse(
          await get(
            'https://www.googleapis.com/calendar/v3/calendars/primary/events',
            {
              timeMin: new Date(start).toISOString(),
              timeMax: new Date(start + (days || 1) * 86400000).toISOString(),
              orderBy: 'startTime',
              singleEvents: 'true',
              maxResults: String(limit || 20),
              fields: 'timeZone,items(id,summary,status,start,end)',
            },
            signal,
          ),
        )
      },
    })
  }
  if (services.includes('gmail')) {
    connector
      .add({
        name: 'mail.search',
        description: 'Search Gmail for message identifiers. No bodies or attachments.',
        input: z.strictObject({ query: query.min(1), limit }),
        output: z.object({ messages: z.array(z.object({ id, threadId: id })) }),
        read: async ({ query, limit }, signal) => {
          const result = JSON.parse(
            await get(
              'https://gmail.googleapis.com/gmail/v1/users/me/messages',
              {
                q: query,
                maxResults: String(limit || 10),
                fields: 'messages(id,threadId)',
              },
              signal,
            ),
          )
          return { messages: result.messages || [] }
        },
      })
      .add({
        name: 'mail.headers',
        description: 'Read the date, subject and sender of one message.',
        input: z.strictObject({ id }),
        output: z.object({ id, headers: z.array(z.object({ name: z.string(), value: z.string() })) }),
        read: async ({ id }, signal) => {
          const u = new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages/' + id)
          u.searchParams.set('format', 'metadata')
          for (const field of ['Date', 'From', 'Subject']) u.searchParams.append('metadataHeaders', field)
          const result = JSON.parse(await boundedGet(u, access, signal, send))
          check(result.id === id, '郵件識別碼不符')
          const headers = z
            .array(z.object({ name: z.string(), value: z.string() }))
            .parse(result.payload?.headers)
          return { id, headers: headers.filter((h) => /^(Date|From|Subject)$/i.test(h.name)) }
        },
      })
  }
  return connector.server
}

if (import.meta.main) {
  const services = process.argv.slice(2).filter((s) => s !== '--legacy')
  const access = required('GOOGLE_ACCESS_TOKEN')
  await serve((legacy) => google(services, access, legacy))
}

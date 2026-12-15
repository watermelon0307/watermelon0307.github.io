/** A narrow adapter around the official MCP server. Plugins stay out of the
 * host process. Their grants always come from the workspace configuration. */
import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio'
import { z } from 'zod'
import { check, safeData } from '../../os/flow/graph.mjs'

type Reader<I extends z.ZodObject, O extends z.ZodObject> = {
  name: string
  description: string
  input: I
  output: O
  read: (input: z.output<I>, signal: AbortSignal) => Promise<z.input<O>>
}

export class ReadConnector {
  readonly server: McpServer
  private names = new Set<string>()
  constructor(name: string, version: string, legacy = false) {
    this.server = new McpServer(
      { name, version },
      {
        supportedProtocolVersions: legacy
          ? ['2025-11-25', '2025-06-18']
          : ['2026-07-28', '2025-11-25', '2025-06-18'],
      },
    )
  }
  add<I extends z.ZodObject, O extends z.ZodObject>(tool: Reader<I, O>) {
    check(/^[a-z][a-z0-9_.-]{1,96}$/.test(tool.name) && !this.names.has(tool.name), '不正確或重複的工具名稱')
    this.names.add(tool.name)
    this.server.registerTool<z.ZodObject, z.ZodObject>(
      tool.name,
      {
        inputSchema: tool.input,
        outputSchema: tool.output,
        description: tool.description,
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
      },
      async (args, ctx) => {
        try {
          const signal = AbortSignal.any([ctx.mcpReq.signal, AbortSignal.timeout(20000)])
          const input = tool.input.parse(safeData(args))
          signal.throwIfAborted()
          const result = tool.output.parse(safeData(await tool.read(input, signal)))
          signal.throwIfAborted()
          const text = JSON.stringify(result)
          check(Buffer.byteLength(text) <= 131072, '輸出過大')
          return { content: [{ type: 'text' as const, text }], structuredContent: result }
        } catch (e) {
          // Neither a provider's raw error nor any private filesystem path belongs
          // in the caller's transcript.
          const text = e instanceof ConnectorError ? e.message : '無法讀取。請檢查授權、輸入及資料大小。'
          return { isError: true, content: [{ type: 'text' as const, text }] }
        }
      },
    )
    return this
  }
}

export class ConnectorError extends Error {}
export async function serve(factory: (legacy: boolean) => McpServer) {
  if (process.argv.includes('--legacy')) await factory(true).connect(new StdioServerTransport())
  else serveStdio(() => factory(false))
}

export function required(name: string) {
  const value = process.env[name]
  if (!value || /[\r\n]/.test(value)) throw Error('請設定 ' + name)
  return value
}

// Provider-specific adapters choose paths and hosts. Workflow values can be
// query parameters, never credentials, arbitrary URLs, redirects or headers.
export async function boundedGet(url: URL, token: string, signal: AbortSignal, send: typeof fetch = fetch) {
  check(url.protocol === 'https:' && !url.username && !url.password && !!token, '拒絕傳送認證資料')
  const headers: Record<string, string> = {
    Accept: 'application/json, text/plain',
    Authorization: 'Bearer ' + token,
  }
  if (url.origin === 'https://api.notion.com') headers['Notion-Version'] = '2025-09-03'
  if (url.origin === 'https://api.github.com') {
    headers['User-Agent'] = 'Warmth-Connect/1.0'
    headers['Accept'] = 'application/vnd.github+json'
    headers['X-GitHub-Api-Version'] = '2022-11-28'
  }
  const response = await send(url, {
    method: 'GET',
    signal,
    redirect: 'error',
    credentials: 'omit',
    cache: 'no-store',
    headers,
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    if (response.status === 401 || response.status === 403)
      throw new ConnectorError('官方服務拒絕存取，請檢查認證與唯讀權限。')
    if (response.status === 429) throw new ConnectorError('官方服務的請求配額已用完。')
    throw new ConnectorError('官方服務讀取失敗 · HTTP ' + response.status)
  }
  const reader = response.body.getReader(),
    chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      check(total <= 524288, '回應過大')
      chunks.push(value)
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))
  check(!text.includes(token), '服務回傳了授權資料')
  return text
}

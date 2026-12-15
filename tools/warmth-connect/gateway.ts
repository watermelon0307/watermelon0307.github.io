import {
  Client,
  StreamableHTTPClientTransport,
  SSEClientTransport,
  ClientCredentialsProvider,
} from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { createHash, randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { Ajv } from 'ajv'
import { Ajv2020 } from 'ajv/dist/2020.js'
import { z } from 'zod'
import { ModelGateway } from './models.ts'
import { expandResource, resourceFields } from '../../os/flow/resources.mjs'
import { DeviceHub } from './device.ts'
import { Authorization, delegated } from './authorization.ts'
import type { Store } from './store.ts'
import { check, safeData, external } from '../../os/flow/graph.mjs'

const id = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/)
const envName = z.string().regex(/^[A-Z][A-Z0-9_]+$/)
const common = {
  id,
  name: z.string().min(1).max(80),
  timeout: z.number().int().min(1).max(300).default(30),
  // The operator assigns risk. The MCP server may never lower it.
  grants: z.record(z.string(), z.number().int().min(0).max(5)).default({}),
  automaticPublicReads: z.array(z.string().min(1).max(128)).max(50).default([]),
  readResources: z.boolean().default(false),
  readPrompts: z.boolean().default(false),
  limit: z.number().int().min(1).max(10000).default(60),
}
const remote = {
  userOAuth: delegated.optional(),
  url: z.string().url(),
  bearerEnv: envName.optional(),
  apiKeyEnv: envName.optional(),
  oauth: z
    .object({ issuer: z.string().url(), clientId: z.string(), secretEnv: envName, scope: z.string() })
    .optional(),
}
export const connector = z.discriminatedUnion('transport', [
  z
    .object({
      ...common,
      transport: z.literal('stdio'),
      command: z.string().startsWith('/'),
      args: z.array(z.string()).default([]),
      env: z.array(envName).default([]),
    })
    .strict(),
  z.object({ ...common, ...remote, transport: z.literal('http') }).strict(),
  z.object({ ...common, ...remote, transport: z.literal('sse') }).strict(),
])
type Config = z.infer<typeof connector>
const modern = '2026-07-28',
  tasks = 'io.modelcontextprotocol/tasks'
const secret = (name: string) => {
  const value = process.env[name]
  if (!value) throw Error('缺少主機憑證')
  return value
}
function endpoint(value: string) {
  const url = new URL(value)
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
    )
  )
    throw Error('連接器需要 HTTPS 或 localhost 且不可內嵌憑證')
  return url
}
function transport(s: Config, auth: Authorization) {
  if (s.transport === 'stdio') {
    return new StdioClientTransport({
      command: s.command,
      args: s.args,
      env: Object.fromEntries(s.env.map((k) => [k, secret(k)])),
      stderr: 'ignore',
    })
  }
  const url = endpoint(s.url),
    origins = new Set([url.origin])
  if (s.oauth) origins.add(endpoint(s.oauth.issuer).origin)
  check([s.oauth, s.userOAuth, s.bearerEnv, s.apiKeyEnv].filter(Boolean).length <= 1, '只能選一種認證')
  const authProvider = s.oauth
    ? new ClientCredentialsProvider({
        clientId: s.oauth.clientId,
        clientSecret: secret(s.oauth.secretEnv),
        expectedIssuer: s.oauth.issuer,
        scope: s.oauth.scope,
      })
    : undefined
  const headers: Record<string, string> = {}
  if (s.bearerEnv) headers.Authorization = 'Bearer ' + secret(s.bearerEnv)
  if (s.apiKeyEnv) headers['X-API-Key'] = secret(s.apiKeyEnv)
  const opts = {
    authProvider,
    requestInit: { headers },
    fetch: async (input: string | URL | Request, init?: RequestInit) => {
      const target = new URL(input instanceof Request ? input.url : input)
      check(origins.has(target.origin) && !target.username && !target.password, '拒絕未授權的服務來源')
      if (s.userOAuth) {
        check(target.origin === url.origin, '拒絕傳送憑證')
        const authHeaders = new Headers(init?.headers)
        authHeaders.set('Authorization', 'Bearer ' + (await auth.access(s.id, s.userOAuth, s.url)))
        return fetch(input, { ...init, headers: authHeaders, redirect: 'error' })
      }
      return fetch(input, { ...init, redirect: 'error' })
    },
  }
  return s.transport === 'sse'
    ? new SSEClientTransport(url, opts)
    : new StreamableHTTPClientTransport(url, opts)
}
const digest = (data: unknown) => createHash('sha256').update(JSON.stringify(data)).digest('hex')
const options = (s: Config) => ({ timeout: s.timeout * 1000 })
// Only the digest is sent to the editor. Include authorization configuration,
// RPC target, operator policy and destructive hints in the approval binding.
function signature(binding: string, t: any) {
  return digest([
    binding,
    t.name,
    t.inputSchema,
    t.outputSchema,
    t.annotations?.destructiveHint === true,
    t.annotations?.readOnlyHint === true,
  ])
}
function validator(schema: any) {
  const Engine = schema?.$schema?.includes('2020-12') ? Ajv2020 : Ajv
  const ajv = new Engine({ strict: false, ownProperties: true, validateFormats: false, addUsedSchema: false })
  return ajv.compile(schema)
}
type Pending = { id: string; server: string; message: string; schema: any; finish: (answer: unknown) => void }
export class Gateway {
  db: Store
  auth: Authorization
  models: ModelGateway
  devices: DeviceHub
  servers: Map<string, Config>
  clients = new Map<string, Client>()
  connecting = new Map<Client, Promise<void>>()
  flights = new Map<string, Promise<void>>()
  pending = new Map<string, Pending>()
  failures = new Map<string, { count: number; next: number }>()
  quota = new Map<string, number[]>()
  stale = new Set<string>()
  disabled = new Set<string>()
  suspended = false
  closing = false
  catalog = new Map<string, any>()
  constructor(db: Store, configs: Config[], port = 8796, linkOrigin = '', models = new ModelGateway(db)) {
    this.models = models
    this.devices = new DeviceHub(db, linkOrigin)
    this.auth = new Authorization(db, port)
    this.db = db
    this.servers = new Map(configs.map((s) => [s.id, s]))
    check(this.servers.size === configs.length, '服務 ID 重複')
    this.suspended = !!db.get('settings', 'stop')?.on
    for (const s of configs) if (db.get('settings', 'disabled.' + s.id)?.on) this.disabled.add(s.id)
    db.events.on('change', (table, key) => {
      if (table === 'servers') this.catalog.delete(key)
    })
  }
  binding(s: Config) {
    const refs =
      s.transport === 'stdio' ? s.env : [s.bearerEnv, s.apiKeyEnv, s.oauth?.secretEnv, s.userOAuth?.secretEnv]
    const revision = s.transport !== 'stdio' && s.userOAuth ? this.db.get('vault', s.id)?.revision : null
    return this.db.fingerprint([s, refs.map((key) => (key ? process.env[key] : null)), revision])
  }
  enabled(id: string) {
    return !this.suspended && !this.closing && !this.disabled.has(id)
  }
  async setEnabled(id: string, on: boolean) {
    check(this.servers.has(id) && typeof on === 'boolean', '服務設定無效')
    this.db.change('settings', 'disabled.' + id, () => ({ on: !on }))
    if (!on) {
      this.disabled.add(id)
      this.auth.invalidate(id)
      await this.disconnect(id)
    } else {
      this.disabled.delete(id)
      this.failures.delete(id)
      if (this.enabled(id) && this.authorized(this.servers.get(id)!)) await this.connect(id, true)
    }
  }
  async suspend(on: boolean) {
    this.suspended = on
    if (on) {
      for (const id of this.servers.keys()) this.auth.invalidate(id)
      await Promise.allSettled([...this.clients.keys()].map((id) => this.disconnect(id)))
    } else this.maintain()
  }
  maintain() {
    for (const [id, s] of this.servers) {
      if (!this.enabled(id) || !this.authorized(s) || this.flights.has(id)) continue
      const failure = this.failures.get(id)
      if (failure && (failure.count >= 5 || failure.next > Date.now())) continue
      const row = this.current(s)
      if (!this.clients.has(id) || !row || row.at < Date.now() - 300000)
        void this.connect(id, true).catch(() => {})
    }
  }
  authorized(s: Config) {
    return s.transport === 'stdio' || !s.userOAuth || this.auth.authorized(s.id, s.userOAuth, s.url)
  }
  current(s: Config) {
    if (!this.enabled(s.id) || this.stale.has(s.id) || !this.authorized(s)) return
    const row = this.catalog.get(s.id) ?? this.db.get('servers', s.id)
    if (row && !this.catalog.has(s.id)) this.catalog.set(s.id, row)
    if (row?.binding === this.binding(s)) return row
  }
  project(s: Config, data: any) {
    const raw = JSON.stringify(data)
    check(raw.length <= 4194304, '資料超出限制')
    const refs =
      s.transport === 'stdio' ? s.env : [s.bearerEnv, s.apiKeyEnv, s.oauth?.secretEnv, s.userOAuth?.secretEnv]
    for (const key of refs) if (key) check(!raw.includes(secret(key)), '服務回傳憑證')
    const credentials = this.db.get('vault', s.id)
    for (const value of [credentials?.access, credentials?.refresh])
      if (value) check(!raw.includes(value), '服務回傳憑證')
    return data
  }
  state() {
    return [...this.servers.values()].map((s) => {
      const last = this.current(s),
        failure = this.failures.get(s.id)
      const oauth = s.transport !== 'stdio' && !!s.userOAuth
      return {
        id: s.id,
        name: s.name,
        enabled: !this.disabled.has(s.id),
        stopped: this.suspended,
        quarantined: (failure?.count || 0) >= 5,
        stale: this.stale.has(s.id),
        transport: s.transport,
        oauth,
        authorized: oauth && this.authorized(s),
        binding: this.binding(s),
        online: !!last && this.clients.has(s.id) && !failure && !this.flights.has(s.id),
        version: last?.version,
        protocol: last?.protocol,
        latency: last?.latency,
        at: last?.at,
        errors: failure?.count || 0,
        retryAfter: failure?.next,
        quota: s.limit,
        tools: last?.tools.length || 0,
        resources: last?.resources || [],
        prompts: last?.prompts || [],
        templates: last?.templates || [],
      }
    })
  }
  tools() {
    return [...this.servers.values()].flatMap((s) =>
      (this.current(s)?.tools || []).filter((t: any) => Object.hasOwn(s.grants, t.name) && t.risk < 5),
    )
  }
  async connect(id: string, refresh = false) {
    const s = this.servers.get(id)
    if (!s || !this.enabled(id)) throw Error('主機沒有此服務或已停用')
    this.db.guard()
    if (this.flights.has(id)) return this.flights.get(id)
    const fail = this.failures.get(id)
    if (!refresh && fail && (fail.count >= 5 || fail.next > Date.now())) throw Error('服務重連退避中')
    if (!refresh && this.clients.has(id) && this.current(s)) return
    const next = this.sync(s)
      .catch(async () => {
        await this.disconnect(id)
        this.failed(id)
        throw Error('服務同步失敗，請檢查來源、權限、認證與協議')
      })
      .finally(() => this.flights.delete(id))
    this.flights.set(id, next)
    return next
  }
  failed(id: string) {
    if (!this.enabled(id)) return
    const count = (this.failures.get(id)?.count || 0) + 1
    this.failures.set(id, { count, next: Date.now() + Math.min(300000, 1000 * 2 ** count) })
    this.db.audit('mcp.failure', id)
  }
  async disconnect(id: string) {
    for (const request of this.pending.values()) if (request.server === id) request.finish(null)
    const client = this.clients.get(id)
    this.clients.delete(id)
    if (client) {
      // SDK version negotiation can replace the underlying transport. Closing
      // before connect settles may leave its replacement stdio child alive.
      await this.connecting.get(client)?.catch(() => {})
      await client.close().catch(() => {})
    }
  }
  async sync(s: Config) {
    const start = Date.now(),
      binding = this.binding(s)
    check(this.enabled(s.id) && this.authorized(s), '請啟用服務並授權第三方帳戶')
    let client = this.clients.get(s.id)
    if (!client) {
      const changed = {
        onChanged: () => {
          this.stale.add(s.id)
          this.db.audit('mcp.listChanged', s.id)
        },
      }
      client = new Client(
        { name: 'warmth-connect', version: '1.0.0' },
        {
          versionNegotiation: { mode: s.transport === 'sse' ? 'legacy' : 'auto' },
          capabilities: { elicitation: { form: {} } },
          listChanged: { tools: changed, resources: changed, prompts: changed },
          extensions: [
            {
              id: tasks,
              setup(ctx) {
                ctx.acceptResultType('tools/call', 'task')
              },
            },
          ],
        },
      )
      client.setRequestHandler('elicitation/create', (req) => this.elicit(s, req.params))
      client.onclose = () => {
        if (this.clients.get(s.id) === client) {
          this.clients.delete(s.id)
          if (!this.flights.has(s.id)) this.failed(s.id)
        }
      }
      this.clients.set(s.id, client)
      const startup = client.connect(transport(s, this.auth), { timeout: Math.min(15000, s.timeout * 1000) })
      this.connecting.set(client, startup)
      try {
        await startup
      } finally {
        this.connecting.delete(client)
      }
      check(this.clients.get(s.id) === client && this.enabled(s.id), '服務已停用')
    }
    this.stale.delete(s.id)
    const caps = client.getServerCapabilities() || {}
    const opts = { ...options(s), cache: 'reload' as const }
    const list = caps.tools ? await client.listTools({}, opts) : { tools: [] }
    const resources =
      caps.resources && s.readResources ? await client.listResources({}, opts) : { resources: [] }
    const templates =
      caps.resources && s.readResources
        ? await client.listResourceTemplates({}, opts)
        : { resourceTemplates: [] }
    const prompts = caps.prompts && s.readPrompts ? await client.listPrompts({}, opts) : { prompts: [] }
    check(
      this.enabled(s.id) &&
        this.clients.get(s.id) === client &&
        this.authorized(s) &&
        binding === this.binding(s) &&
        !this.stale.has(s.id),
      '服務已變更，請重新同步',
    )
    check(
      list.tools.length <= 5000 && new Set(list.tools.map((t) => t.name)).size === list.tools.length,
      '工具超出上限或名稱重複',
    )
    const tools = list.tools.map((t) => ({
      id: s.id + '/' + encodeURIComponent(t.name),
      name: t.name,
      source: s.name,
      server: s.id,
      description: t.description?.slice(0, 400),
      schema: t.inputSchema,
      outputSchema: t.outputSchema,
      risk: Math.max(
        Object.hasOwn(s.grants, t.name) ? s.grants[t.name] : 5,
        t.annotations?.destructiveHint ? 4 : 0,
      ),
      signature: signature(binding, t),
      readOnly: t.annotations?.readOnlyHint === true,
    }))
    this.db.change('servers', s.id, () =>
      this.project(s, {
        id: s.id,
        binding,
        tools,
        protocol: client.getNegotiatedProtocolVersion(),
        version: client.getServerVersion()?.version,
        at: Date.now(),
        latency: Date.now() - start,
        resources: resources.resources,
        templates: templates.resourceTemplates,
        prompts: prompts.prompts,
      }),
    )
    this.failures.delete(s.id)
  }
  async elicit(s: Config, params: any): Promise<any> {
    if (params.mode === 'url' || this.pending.size >= 8 || !params.requestedSchema)
      return { action: 'decline' }
    const id = randomUUID(),
      schema = params.requestedSchema
    if (/password|credential|secret|token|密碼|金鑰|驗證碼/i.test(JSON.stringify(params)))
      return { action: 'decline' }
    const valid = validator(schema)
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish(null), Math.min(s.timeout * 1000, 90000))
      const finish = (answer: unknown) => {
        if (answer != null) {
          safeData(answer)
          check(valid(answer), '補充資料格式不符')
        }
        this.pending.delete(id)
        clearTimeout(timer)
        this.db.audit(answer === null ? 'elicit.decline' : 'elicit.accept', s.id)
        resolve(answer === null ? { action: 'decline' } : { action: 'accept', content: answer })
      }
      this.pending.set(id, {
        id,
        server: s.id,
        message: String(params.message).slice(0, 500),
        schema,
        finish,
      })
    })
  }
  prepare = async (_n: any, c: any) => ({
    ...c,
    destination: this.models.destination(this.models.provider(c.provider)),
  })
  policy = (n: any, g: any, c?: any) => {
    if (!external.has(n.type)) return
    check(!this.closing && !this.suspended, '背景主機已停用')
    check(!g.character, '背景主機不能讀取瀏覽器角色資料')
    if (n.type === 'model' || n.type === 'planner')
      return this.models.policy(n, c, n.type === 'planner' ? this.tools() : [])
    const cfg = c || n.config
    if (n.type === 'sendDevice') {
      check(cfg.id === n.config.id, '不允許動態切換收件裝置')
      const target = this.devices.target(cfg.id)
      if (c)
        check(
          typeof cfg.text === 'string' && cfg.text.length > 0 && cfg.text.length <= 2000,
          '請使用 1–2000 字的訊息',
        )
      return { confirm: 'L4 · 傳送給 ' + target.name + ' · 指紋 ' + target.fingerprint }
    }
    if (n.type === 'resource' || n.type === 'prompt') {
      const server = this.servers.get(cfg.server)
      check(
        server &&
          cfg.server === n.config.server &&
          (n.type === 'resource' ? server.readResources : server.readPrompts),
        '主機未授權此資料來源',
      )
      const row = this.current(server!)
      check(cfg.origin === this.binding(server!) && cfg.origin === n.config.origin, '資源服務設定已變更')
      if (n.type === 'resource' && cfg.template) {
        check(
          cfg.template === n.config.template &&
            row?.templates.some((a: any) => a.uriTemplate === cfg.template),
          '服務未提供此模板',
        )
        resourceFields(cfg.template)
        if (c) check(c.uri === expandResource(cfg.template, cfg.params), '資源模板與 URI 不一致')
      } else
        check(
          n.type === 'resource'
            ? row?.resources.some((a: any) => a.uri === cfg.uri)
            : row?.prompts.some((a: any) => a.name === cfg.name),
          '只能存取已探索的資源或提示詞',
        )
      return { confirm: '請確認從 ' + server!.name + ' 讀取' }
    }
    check(n.type === 'mcp', '此節點需要餘溫裝置模式')
    const t = this.tools().find((t: any) => t.id === cfg.tool)
    check(
      t && t.signature === cfg.signature && cfg.tool === n.config.tool && t.risk < 5,
      '工具未授權、已停用或 Schema 變更',
    )
    if (c) check(validator(t.schema)(c.args || {}), '工具參數不符合 Schema')
    const server = this.servers.get(t.server)!
    if (
      t.risk === 0 &&
      t.readOnly &&
      server.automaticPublicReads.includes(t.name) &&
      Object.keys(cfg.args || {}).length === 0
    )
      return {}
    return { confirm: 'L' + t.risk + ' · ' + t.source + ' / ' + t.name + ' · 請確認傳送資料' }
  }
  invoke = async (n: any, c: any, env: any, g: any, signal: AbortSignal) => {
    this.db.guard()
    check(!this.closing && !this.suspended, '背景主機已停用')
    signal.throwIfAborted()
    if (n.type === 'model' || n.type === 'planner')
      return this.models.invoke(
        n,
        c,
        env.input,
        env.workflow.run_id,
        signal,
        n.type === 'planner' ? this.tools() : [],
      )
    if (n.type === 'sendDevice') {
      signal.throwIfAborted()
      this.policy(n, g, c)
      const result = this.devices.enqueue(c.id, c.text, env.workflow.run_id + '/' + n.id)
      this.db.audit('device.queued', result.message)
      return result
    }
    const id = n.type === 'mcp' ? c.tool.split('/')[0] : c.server
    await this.connect(id)
    const s = this.servers.get(id)!,
      client = this.clients.get(id)!
    const used = (this.quota.get(id) || []).filter((t) => Date.now() - t < 60000)
    check(used.length < s.limit, '服務已達每分鐘配額')
    used.push(Date.now())
    this.quota.set(id, used)
    this.policy(n, g, c)
    signal.throwIfAborted()
    const opts = { signal, ...options(s) }
    this.db.audit('mcp.dispatch', id + '/' + env.workflow.run_id + '/' + n.id)
    try {
      if (n.type === 'resource' || n.type === 'prompt') {
        const value =
          n.type === 'resource'
            ? (await client.readResource({ uri: c.uri }, opts)).contents
            : (await client.getPrompt({ name: c.name, arguments: c.args }, opts)).messages
        const result = safeData(this.project(s, value))
        this.db.audit('mcp.complete', id + '/' + n.type)
        return result
      }
      const tool = this.tools().find((t: any) => t.id === c.tool)
      let r: any = await client.callTool({ name: tool.name, arguments: c.args || {} }, opts)
      if (r.resultType === 'task') {
        check(
          client.getNegotiatedProtocolVersion() === modern &&
            client.getServerCapabilities()?.extensions?.[tasks],
          '服務未協商 Tasks',
        )
        r = await this.poll(client, r.task || r, signal, env.workflow.run_id, n.id)
      }
      check(!r.isError && (Array.isArray(r.content) || r.structuredContent), '工具回報失敗')
      if (tool.outputSchema) check(validator(tool.outputSchema)(r.structuredContent), '輸出格式不符')
      const out = r.structuredContent ?? r.content
      const result = safeData(this.project(s, out))
      this.db.audit('mcp.complete', tool.id)
      return result
    } catch {
      this.failed(id)
      await this.disconnect(id)
      throw Error('MCP 操作失敗、逾時或輸出無效，請核對服務記錄')
    }
  }
  async poll(client: Client, task: any, signal: AbortSignal, run: string, node: string) {
    signal.throwIfAborted()
    const taskId = z.string().min(1).max(256).parse(task.taskId)
    const schema = z.looseObject({})
    const cancel = () => {
      void client
        .request({ method: 'tasks/cancel', params: { taskId } }, schema, { timeout: 3000 })
        .catch(() => {})
    }
    signal.addEventListener('abort', cancel, { once: true })
    try {
      for (let i = 0; i < 120; i++) {
        check(
          task.taskId === taskId &&
            ['working', 'input_required', 'completed', 'failed', 'cancelled'].includes(task.status),
          '任務識別碼或狀態不符',
        )
        this.db.change('settings', 'task.' + run + '.' + node, () => ({ taskId, status: task.status }))
        if (task.status === 'completed') return task.result
        if (['failed', 'cancelled'].includes(task.status)) throw Error('任務未完成')
        if (task.status === 'input_required') {
          const inputResponses: Record<string, unknown> = Object.create(null)
          for (const [key, req] of Object.entries<any>(task.inputRequests || {})) {
            check(req.method === 'elicitation/create', '任務輸入類型不支援')
            const s = [...this.servers.values()].find((s) => this.clients.get(s.id) === client)!
            inputResponses[key] = await this.elicit(s, req.params)
          }
          task = await client.request(
            { method: 'tasks/update', params: { taskId, inputResponses } },
            schema,
            { signal },
          )
        } else {
          await wait(Math.min(60000, Math.max(500, Number(task.pollIntervalMs) || 1000)), null, { signal })
          task = await client.request({ method: 'tasks/get', params: { taskId } }, schema, { signal })
        }
        task = task.task || task
      }
      cancel()
      throw Error('超過任務輪詢上限')
    } finally {
      signal.removeEventListener('abort', cancel)
    }
  }
  async close() {
    this.closing = true
    for (const question of this.pending.values()) question.finish(null)
    await Promise.all([...this.clients.keys()].map((id) => this.disconnect(id)))
    await Promise.allSettled(this.flights.values())
  }
}

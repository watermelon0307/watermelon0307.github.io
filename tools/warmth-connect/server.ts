import { studyReview } from '../../os/flow/planner.mjs'
import { createServer, type IncomingMessage } from 'node:http'
import { readFileSync } from 'node:fs'
import { loadHome } from './environment.ts'
import { fileURLToPath } from 'node:url'
import { createHash, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { deviceConfig, deviceServer } from './device.ts'
import { modelSpec, ModelGateway } from './models.ts'
import { Gateway, connector } from './gateway.ts'
import { openDatabase, workspace, workerLease } from './store.ts'
import { skillVersion } from '../../os/flow/skills.mjs'
import { Runtime } from '../../os/flow/runtime.mjs'
import {
  check,
  compile,
  external,
  templates,
  newId,
  validId,
  safeData,
  size,
  executeLocal,
  kinds,
} from '../../os/flow/graph.mjs'

const slug = z.string().regex(/^[\w-]{1,64}$/)
const webhook = z
  .object({
    id: slug,
    event: z.string().refine(validId),
    tokenEnv: slug,
    limit: z.number().int().min(1).max(120).default(20),
  })
  .strict()
const hookPayload = z
  .object({ unique: z.string().refine(validId), message: z.string().max(32766).optional() })
  .strict()
export const configuration = z
  .object({
    deviceLink: deviceConfig.optional(),
    port: z.number().int().min(1024).max(65535).default(8796),
    origins: z.array(z.string().url()).default([]),
    workspaces: z
      .array(
        z
          .object({
            webhooks: z.array(webhook).max(32).default([]),
            account: slug,
            workspace: slug,
            tokenEnv: slug,
            models: z.array(modelSpec).max(12).default([]),
            native: z.boolean().default(false),
            servers: z.array(connector).max(32).default([]),
          })
          .strict(),
      )
      .min(1),
  })
  .strict()
const wantsModel = (k: string, g: Gateway) => ['model', 'planner'].includes(k) && g.models.configs.size > 0
const hash = (v: string) => createHash('sha256').update(v).digest()
async function body(req: IncomingMessage) {
  let size = 0
  const buffers = []
  for await (const chunk of req) {
    size += chunk.length
    check(size < 1100000, '請求內容過大')
    buffers.push(chunk)
  }
  if (!size) return {}
  check(req.headers['content-type']?.startsWith('application/json'), '需要 JSON')
  return safeData(JSON.parse(Buffer.concat(buffers).toString()))
}
export function build(config: z.infer<typeof configuration>, file: string, master: Buffer) {
  const sql = openDatabase(file),
    lease = workerLease(sql),
    seen = new Set<string>()
  const protectedNames = new Set([
    'WARMTH_MASTER_KEY',
    ...config.workspaces.flatMap((w) => [w.tokenEnv, ...w.webhooks.map((h) => h.tokenEnv)]),
  ])
  const protectedValues = new Set([...protectedNames].map((k) => process.env[k]).filter(Boolean))
  const hooks = new Map<
    string,
    { token: Buffer; event: string; runtime: Runtime; limit: number; usage: number[] }
  >()
  const workspaces = config.workspaces.map((w) => {
    const key = w.account + '/' + w.workspace,
      token = process.env[w.tokenEnv]
    if (
      !token ||
      token === master.toString('base64') ||
      token.length < 32 ||
      seen.has(key) ||
      seen.has(hash(token).toString('hex'))
    )
      throw Error('密鑰太短或重複的工作區設定')
    seen.add(key)
    seen.add(hash(token).toString('hex'))
    const requested = w.servers
      .flatMap((s) =>
        s.transport === 'stdio'
          ? s.env
          : [s.bearerEnv, s.apiKeyEnv, s.userOAuth?.secretEnv, s.oauth?.secretEnv],
      )
      .concat(w.models.map((m) => m.tokenEnv))
    check(
      !requested.some((k) => k && (protectedNames.has(k) || protectedValues.has(process.env[k]))) &&
        w.tokenEnv !== 'WARMTH_MASTER_KEY',
      '連接器不可引用管理密鑰',
    )
    const db = workspace(sql, key, master, lease.assertOwner)
    const servers = [...w.servers]
    if (w.native)
      servers.push(
        connector.parse({
          id: 'native',
          name: 'WARMTH Native',
          transport: 'stdio',
          command: process.execPath,
          args: [fileURLToPath(new URL('./native.ts', import.meta.url))],
          grants: { 'warmth.time': 0 },
          readPrompts: true,
        }),
      )
    const gateway = new Gateway(
      db,
      servers,
      config.port,
      config.deviceLink?.origin,
      new ModelGateway(db, w.models),
    )
    const runtime = new Runtime(db, gateway)
    gateway.devices.deliver = (event, text, unique) => runtime.emit(event, text, unique)
    for (const hook of w.webhooks) {
      const secret = process.env[hook.tokenEnv]
      if (
        !secret ||
        secret.length < 32 ||
        secret === master.toString('base64') ||
        hook.tokenEnv === 'WARMTH_MASTER_KEY' ||
        hooks.has(hook.id) ||
        seen.has(hash(secret).toString('hex'))
      )
        throw Error('Webhook 缺少獨立密鑰或識別碼重複')
      seen.add(hash(secret).toString('hex'))
      hooks.set(hook.id, { token: hash(secret), event: hook.event, runtime, limit: hook.limit, usage: [] })
    }
    return { token: hash(token), db, gateway, runtime }
  })
  const link = config.deviceLink
    ? deviceServer(
        config.deviceLink,
        config.origins,
        workspaces.map((w) => w.gateway.devices),
      )
    : null
  const server = createServer(async (req, res) => {
    const reply = (status: number, object: any) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      res.end(JSON.stringify(object ?? null))
    }
    const origin = req.headers.origin
    if (req.headers.host !== '127.0.0.1:' + config.port && req.headers.host !== 'localhost:' + config.port)
      return reply(403, { error: '主機不符' })
    if (origin && !config.origins.includes(origin)) return reply(403, { error: '來源未授權' })
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Vary', 'Origin')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,Idempotency-Key')
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS')
      res.setHeader('Access-Control-Allow-Private-Network', 'true')
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }
    let callback: URL
    try {
      if (!req.url?.startsWith('/') || req.url.startsWith('//')) throw Error()
      callback = new URL(req.url, 'http://localhost')
    } catch {
      return reply(400, { error: '無效的路徑' })
    }
    if (req.method === 'GET' && callback.pathname === '/oauth/callback') {
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Referrer-Policy', 'no-referrer')
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      const target = workspaces.find((w) =>
        w.gateway.auth.requests.has(callback.searchParams.get('state') || ''),
      )
      if (!target) {
        res.statusCode = 400
        res.end('授權已失效')
        return
      }
      try {
        const id = await target.gateway.auth.complete(callback.searchParams)
        await target.gateway.disconnect(id)
        res.end('授權完成，請回 Flow Studio 同步服務。')
      } catch {
        res.statusCode = 400
        res.end('授權未完成，請重試。')
      }
      return
    }
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]
    // Ingress tokens are never accepted on management routes. A sender may
    // submit data to one operator-selected event, not choose a flow or a tool.
    if (callback.pathname.startsWith('/hooks/')) {
      if (origin || req.method !== 'POST' || callback.search)
        return reply(403, { error: '只接受本機服務事件' })
      const hook = hooks.get(callback.pathname.slice('/hooks/'.length))
      if (!token || !hook || !timingSafeEqual(hook.token, hash(token)))
        return reply(401, { error: '無法驗證事件來源' })
      const at = Date.now()
      hook.usage = hook.usage.filter((t) => t > at - 60000)
      if (hook.usage.length >= hook.limit) return reply(429, { error: '事件超過每分鐘上限' })
      hook.usage.push(at)
      try {
        const data = hookPayload.parse(await body(req))
        const results = await hook.runtime.emit(hook.event, data.message, data.unique)
        return reply(202, { matched: results.length })
      } catch {
        return reply(400, { error: '事件內容不符、重複識別碼衝突或工作區停用' })
      }
    }
    const auth = token && workspaces.find((w) => timingSafeEqual(w.token, hash(token)))
    if (!auth) return reply(401, { error: '無法驗證工作區' })
    const { db, gateway, runtime } = auth
    const ok = (data: any) => reply(200, data)
    const method = req.method
    const url = callback
    const [, base, area, id, action, extra] = url.pathname.split('/')
    const missing = () => reply(404, { error: '找不到項目' })
    if (base !== 'api' || extra !== undefined || (id && !/^[\w-]{1,160}$/.test(id))) return missing()
    try {
      if (method === 'GET') {
        if (area === 'models' && !id) return ok(gateway.models.list())
        if (area === 'nodes' && id === 'catalog')
          return ok({
            nodes: Object.keys(kinds).filter(
              (k) =>
                !external.has(k) ||
                wantsModel(k, gateway) ||
                ['mcp', 'resource', 'prompt'].includes(k) ||
                (k === 'sendDevice' && !!link),
            ),
            tools: gateway.tools(),
          })
        if (area === 'templates')
          return ok(
            [...templates(), studyReview()].filter((g) =>
              g.nodes.every((n) => !external.has(n.type) || wantsModel(n.type, gateway)),
            ),
          )
        if (area === 'devices' && !id) return ok(gateway.devices.list())
        if (area === 'servers') return ok(gateway.state())
        if (area === 'questions') return ok([...gateway.pending.values()].map(({ finish, ...q }) => q))
        if (area === 'settings' && ['budget', 'stop'].includes(id)) return ok(db.get('settings', id))
        if (area === 'recent') return ok(db.recent())
        if (area === 'active') return ok(db.active())
        if (area === 'audit') return ok(db.list('audit'))
        if (area === 'runs' && id && action === 'events') {
          const r = db.get('runs', id)
          if (!r || r.erased) return missing()
          res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
          function publish(t: string, key: string, run: any) {
            if (t !== 'runs' || key !== id) return
            const count = Object.keys(run?.steps || {}).length
            // Keep slow or suspended browsers from building an unbounded buffer.
            if (
              !res.write(
                'data: ' + JSON.stringify({ id, status: run?.status, updated: run?.updated, count }) + '\n\n',
              ) ||
              run?.erased ||
              ['Completed', 'Failed', 'Expired', 'Cancelled'].includes(run?.status)
            )
              res.end()
          }
          const ping = setInterval(() => res.write(': heartbeat\n\n'), 15000)
          res.once('close', () => {
            clearInterval(ping)
            db.events.off('change', publish)
          })
          db.events.on('change', publish)
          publish('runs', id, r)
          return
        }
        if (area === 'runs' && action === 'logs') {
          const r = db.get('runs', id)
          return r && !r.erased ? ok(r.steps) : missing()
        }
        if (['workflows', 'runs', 'schedules', 'skills'].includes(area) && !action) {
          const table = area === 'workflows' ? 'flows' : (area as 'runs' | 'schedules' | 'skills')
          if (!id) return ok(db.list(table))
          const row = db.get(table, id)
          return row && !row.erased ? ok(row) : missing()
        }
        return missing()
      }
      if (method === 'DELETE' && id && !action) {
        if (area === 'devices') gateway.devices.revoke(id)
        else if (area === 'workflows') {
          check(
            !db.list('schedules').some((s) => s.flow === id) &&
              !db
                .list('runs')
                .some((r) => r.flow === id && !['Completed', 'Cancelled', 'Expired'].includes(r.status)),
            '工作流仍有排程或執行記錄待處理',
          )
          db.change('flows', id, () => undefined)
        } else if (area === 'runs') {
          const r = db.get('runs', id)
          if (!r || r.erased) return missing()
          check(['Cancelled', 'Expired', 'Completed', 'Failed'].includes(r.status), '請先停止任務')
          await runtime.erase(id)
        } else if (area === 'schedules' || area === 'skills') db.change(area, id, () => undefined)
        else return missing()
        return ok({ deleted: true })
      }
      const b = await body(req)
      if (method === 'PATCH' && area === 'workflows' && id && !action) {
        check(db.get('flows', id), '工作流不存在')
        if (Object.hasOwn(b, 'delta')) {
          check(!Object.hasOwn(b, 'graph'), '無法同時更新草稿與增量')
          return ok(await runtime.patch(id, b.delta, b.revision))
        }
        return ok(await runtime.save(id, b.graph, b.revision))
      }
      if (method !== 'POST') return missing()
      if (area === 'nodes' && id === 'test') {
        check(
          !external.has(b.type) && !['approval', 'delay'].includes(b.type),
          '此節點需經完整發布與授權流程',
        )
        check(size(b) <= 131072, '測試輸入過大')
        const output = safeData(
          executeLocal(b.type, b.config || {}, { input: b.input, trigger: { message: b.input } }),
        )
        check(output !== undefined && size(output) <= 131072, '測試輸出過大或未設定')
        return ok(output)
      }
      if (area === 'devices' && id === 'pair' && !action) return ok(gateway.devices.issue())
      if (area === 'devices' && id && action === 'approve')
        return ok(gateway.devices.approve(id, b.fingerprint))
      if (area === 'servers' && action === 'enable') {
        await gateway.setEnabled(id, b.on)
        return ok(gateway.state().find((s) => s.id === id))
      }
      if (area === 'servers' && ['authorize', 'revoke'].includes(action)) {
        const s = gateway.servers.get(id)
        if (!s || s.transport === 'stdio' || !s.userOAuth) return missing()
        if (action === 'authorize') check(gateway.enabled(id), '服務已停用')
        if (action === 'authorize') return ok({ url: gateway.auth.begin(id, s.userOAuth, s.url) })
        gateway.auth.revoke(id)
        await gateway.disconnect(id)
        return ok({ revoked: true })
      }
      if (area === 'servers' && action === 'sync') {
        await gateway.connect(id, true)
        return ok(gateway.state().find((s) => s.id === id))
      }
      if (area === 'questions' && id) {
        const p = gateway.pending.get(id)
        if (!p) return missing()
        p.finish(b.answer ?? null)
        return ok({ handled: true })
      }
      if (area === 'workflows') {
        if (!id) return ok(await runtime.save(b.id || newId(), b.graph))
        const f = db.get('flows', id)
        if (!f) return missing()
        if (action === 'validate') {
          compile(f.graph, gateway.policy)
          return ok({ valid: true })
        }
        if (action === 'publish') return ok(await runtime.publish(id, b.revision))
        if (action === 'run')
          return ok(
            await runtime.start(
              id,
              b.version ?? f.versions.length,
              b.message,
              req.headers['idempotency-key'] || b.key,
              b.options,
            ),
          )
      }
      if (area === 'runs' && id && action === 'review') return ok(await runtime.review(id, b.node))
      if (area === 'runs' && id && action) return ok(await runtime.control(id, action, b.node, b.ticket))
      if (area === 'schedules') {
        if (!id) return ok(await runtime.schedule(b.id, b.version, b.config))
        if (action === 'toggle') return ok(await runtime.toggle(id))
      }
      if (area === 'events' && id) return ok(await runtime.emit(id, b.message, b.unique))
      if (area === 'skills' && !id) {
        return ok(db.change('skills', b.id, (s) => skillVersion(b.id, b.pack, s, b.base)))
      }
      if (area === 'settings' && id === 'budget') {
        check(Number.isSafeInteger(b.limit) && b.limit >= 0, '額度無效')
        return ok(db.change('settings', 'budget', (x) => ({ ...x, limit: b.limit })))
      }
      if (area === 'settings' && id === 'stop') {
        check(typeof b.on === 'boolean', '請指定是否停用')
        await runtime.stop(b.on)
        await gateway.suspend(b.on)
        return ok({ on: b.on })
      }
      return missing()
    } catch (e) {
      const message =
        e instanceof Error && /[一-鿿]/.test(e.message) ? e.message.slice(0, 160) : '請求無效或服務暫時不可用'
      reply(400, { error: message })
    }
  })
  server.requestTimeout = 30000
  let timer: NodeJS.Timeout,
    heartbeat: NodeJS.Timeout,
    closed = false
  return {
    server,
    workspaces,
    async listen() {
      lease.acquire()
      try {
        await new Promise<void>((yes, no) => {
          server.once('error', no)
          server.listen(config.port, '127.0.0.1', () => yes())
        })
        if (link && config.deviceLink) {
          const spec = config.deviceLink
          try {
            await new Promise<void>((yes, no) => {
              link.once('error', no)
              link.listen(spec.port, spec.host, () => yes())
            })
          } catch (e) {
            server.close()
            throw e
          }
        }
      } catch (e) {
        lease.release()
        throw e
      }
      for (const { gateway } of workspaces) gateway.maintain()
      heartbeat = setInterval(() => {
        try {
          lease.renew()
          for (const { gateway } of workspaces) gateway.maintain()
        } catch {
          console.error('執行鎖失效，停止服務')
          void this.close()
        }
      }, 5000)
      timer = setInterval(() => {
        for (const { runtime } of workspaces)
          void runtime.tick({ background: true }).catch(() => console.warn('背景排程失敗'))
      }, 300)
    },
    async close() {
      if (closed) return
      closed = true
      clearInterval(timer)
      clearInterval(heartbeat)
      if (link) {
        link.closeAllConnections()
        await new Promise<void>((yes) => link.close(() => yes()))
      }
      server.closeAllConnections()
      await new Promise<void>((yes) => server.close(() => yes()))
      for (const { runtime, gateway } of workspaces) {
        for (const ctrl of runtime.controllers.values()) ctrl.abort()
        await gateway.close()
        while (runtime.busy || runtime.work.size) await new Promise((r) => setTimeout(r, 10))
      }
      lease.release()
      sql.close()
    },
  }
}
if (import.meta.main) {
  process.umask(0o077)
  const { config: path, file, master } = loadHome()
  const config = configuration.parse(JSON.parse(readFileSync(path, 'utf8')))
  const app = build(config, file, master)
  await app.listen()
  console.log('WARMTH CONNECT · 127.0.0.1:' + config.port)
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => {
      void app.close()
    })
}

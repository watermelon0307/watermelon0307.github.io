// WARMTH Link's device channel has no account token, filesystem, command
// execution, workflow management or approval endpoint. Only signed, scoped
// requests from a paired public key are accepted after operator confirmation.
import { randomBytes, createHash, createPublicKey, verify } from 'node:crypto'
import { createServer, type Server } from 'node:https'
import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { check, safeData } from '../../os/flow/graph.mjs'
import type { Store } from './store.ts'

export const deviceConfig = z
  .object({
    host: z.ipv4(),
    port: z.number().int().min(1024).max(65535),
    origin: z.string().url(),
    certFile: z.string().min(1),
    keyFile: z.string().min(1),
  })
  .strict()
  .refine((c) => {
    const url = new URL(c.origin)
    return url.protocol === 'https:' && url.origin === c.origin && +url.port === c.port
  }, '請設定 HTTPS 來源，網址與裝置通道埠號必須相同')
type Config = z.infer<typeof deviceConfig>
const identifier = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{1,63}$/)
const enrollment = z
  .object({
    code: z.string().regex(/^[a-f0-9]{32}$/),
    name: z.string().trim().min(1).max(60),
    publicKey: z.string().regex(/^[a-f0-9]{130}$/),
  })
  .strict()
const action = z
  .object({
    origin: z.string().url(),
    id: identifier,
    nonce: z.string().regex(/^[a-f0-9]{48}$/),
    ack: z.array(identifier).max(16),
    platform: z.string().max(80),
    message: z.string().trim().max(2000).optional(),
    event: identifier.optional(),
  })
  .strict()
const signRequest = z
  .object({ data: z.string().max(10000), signature: z.string().regex(/^[a-f0-9]{128}$/) })
  .strict()
const nonce = () => randomBytes(24).toString('hex')
const fp = (key: string) => createHash('sha256').update(Buffer.from(key, 'hex')).digest('hex').slice(0, 24)
const publicFields = (d: any) => ({
  id: d.id,
  name: d.name,
  fingerprint: fp(d.key),
  status: d.status,
  event: 'link_' + d.id,
  created: d.created,
  lastSeen: d.lastSeen,
  platform: d.platform,
  pending: d.inbox.length,
})
type Deliver = (event: string, text: string, key: string) => Promise<string[]>
export class DeviceHub {
  db: Store
  origin: string
  invite?: { code: string; expires: number }
  challenges = new Map<string, { id: string; expires: number }>()
  deliver?: Deliver
  constructor(db: Store, origin: string) {
    this.db = db
    this.origin = origin
  }
  issue() {
    check(this.origin, '背景主機未配置 HTTPS 裝置通道')
    this.invite = { code: randomBytes(16).toString('hex'), expires: Date.now() + 300000 }
    this.db.audit('device.invite', 'local')
    return { ...this.invite, origin: this.origin }
  }
  pair(data: unknown) {
    const p = enrollment.parse(data)
    check(this.invite?.code === p.code && this.invite.expires > Date.now(), '配對碼失效')
    check(this.db.list('devices').length < 16, '裝置上限為 16 部')
    deviceKey(p.publicKey)
    this.invite = undefined
    const id = 'd' + randomBytes(16).toString('hex')
    return publicFields(
      this.db.change('devices', id, () => ({
        id,
        name: p.name,
        key: p.publicKey,
        created: Date.now(),
        status: 'pending',
        inbox: [],
      })),
    )
  }
  list() {
    return { enabled: !!this.origin, items: this.db.list('devices').map(publicFields) }
  }
  approve(id: string, fingerprint: string) {
    return publicFields(
      this.db.change('devices', id, (d) => {
        check(
          d?.status === 'pending' && d.created > Date.now() - 600000 && fp(d.key) === fingerprint,
          '裝置指紋已變更或請求已過期',
        )
        return { ...d, status: 'active' }
      }),
    )
  }
  revoke(id: string) {
    this.db.change('devices', id, () => undefined)
    for (const [key, ch] of this.challenges) if (ch.id === id) this.challenges.delete(key)
  }
  target(id: string) {
    const d = this.db.get('devices', identifier.parse(id))
    check(d?.status === 'active' && this.origin, '裝置未配對或授權已撤銷')
    return publicFields(d)
  }
  enqueue(id: string, text: string, key: string) {
    check(typeof text === 'string' && text.length > 0 && text.length <= 2000, '請使用 1–2000 字的裝置訊息')
    this.target(id)
    const message = 'm' + createHash('sha256').update(key).digest('hex').slice(0, 32)
    this.db.change('devices', id, (d) => {
      check(d?.status === 'active', '裝置已停用')
      if (d.inbox.some((m: any) => m.id === message)) return d
      check(d.inbox.length < 16, '裝置收件匣已滿')
      d.inbox.push({ id: message, at: Date.now(), text: safeData(text) })
      return d
    })
    return { queued: true, message, device: id }
  }
  challenge(id: string) {
    this.target(id)
    for (const [key, c] of this.challenges) if (c.expires <= Date.now()) this.challenges.delete(key)
    check(this.challenges.size < 256, '請稍後再試')
    const token = nonce()
    this.challenges.set(token, { id, expires: Date.now() + 60000 })
    return { nonce: token }
  }
  async sync(input: unknown) {
    const { data, signature } = signRequest.parse(input)
    const body = action.parse(safeData(JSON.parse(data)))
    const { id, nonce: token } = body
    const ch = this.challenges.get(token)
    this.challenges.delete(token)
    check(ch?.id === id && ch.expires > Date.now() && body.origin === this.origin, '無效裝置挑戰')
    const d = this.db.get('devices', id)
    check(
      d?.status === 'active' &&
        verify(
          'sha256',
          Buffer.from(data),
          { key: deviceKey(d.key), dsaEncoding: 'ieee-p1363' },
          Buffer.from(signature, 'hex'),
        ),
      '裝置簽章不符',
    )
    const runs =
      body.message && body.event ? await this.deliver?.('link_' + id, body.message, body.event) : []
    const updated = this.db.change('devices', id, (current) => {
      check(current?.status === 'active', '裝置授權已撤銷')
      current.lastSeen = Date.now()
      current.platform = body.platform
      current.inbox = current.inbox.filter((m: any) => !body.ack.includes(m.id))
      return current
    })
    return { messages: updated.inbox, triggered: runs?.length || 0 }
  }
}
function deviceKey(raw: string) {
  const key = Buffer.from(raw, 'hex')
  check(key.length === 65 && key[0] === 4, '裝置公鑰格式錯誤')
  return createPublicKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: key.subarray(1, 33).toString('base64url'),
      y: key.subarray(33).toString('base64url'),
    },
    format: 'jwk',
  })
}

// The TLS listener is optional and deliberately distinct from the loopback management API.
export function deviceServer(spec: Config, origins: string[], hubs: DeviceHub[]): Server {
  const host = new URL(spec.origin).host
  const limits = new Map<string, { at: number; count: number }>()
  const server = createServer(
    { key: readFileSync(spec.keyFile), cert: readFileSync(spec.certFile), minVersion: 'TLSv1.2' },
    async (req, res) => {
      function respond(status: number, value: any) {
        res.writeHead(status, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        })
        res.end(JSON.stringify(value))
      }
      if (req.headers.host !== host || (req.headers.origin && !origins.includes(req.headers.origin)))
        return respond(403, { error: '未授權的來源' })
      if (req.headers.origin) {
        res.setHeader('Access-Control-Allow-Origin', req.headers.origin)
        res.setHeader('Vary', 'Origin')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
        res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS')
        res.setHeader('Access-Control-Allow-Private-Network', 'true')
      }
      if (req.method === 'OPTIONS') return respond(204, null)
      if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json'))
        return respond(404, {})
      const ip = req.socket.remoteAddress || ''
      if (limits.size > 1024) for (const [k, v] of limits) if (v.at < Date.now() - 60000) limits.delete(k)
      const entry = limits.get(ip)
      const recent = entry && entry.at > Date.now() - 60000 ? entry : { at: Date.now(), count: 0 }
      if (++recent.count > 90 || (!entry && limits.size > 1024)) return respond(429, { error: '請稍後重試' })
      limits.set(ip, recent)
      try {
        const chunks = []
        let size = 0
        for await (const chunk of req) {
          check((size += chunk.length) < 20000, '資料過大')
          chunks.push(chunk)
        }
        const b = JSON.parse(Buffer.concat(chunks).toString())
        if (req.url === '/link/pair') {
          const hub = hubs.find((h) => h.invite && h.invite.code === b.code)
          if (hub) return respond(200, hub.pair(b))
        }
        if (req.url === '/link/challenge' || req.url === '/link/sync') {
          const id = identifier.parse(req.url === '/link/challenge' ? b.id : JSON.parse(b.data).id)
          const hub = hubs.find((h) => h.db.get('devices', id))
          if (hub) return respond(200, req.url === '/link/challenge' ? hub.challenge(id) : await hub.sync(b))
        }
      } catch {
        /* Never disclose account existence, device identity or raw errors on the TLS endpoint. */
      }
      respond(403, { error: '裝置尚未獲准、配對碼失效或請求無效' })
    },
  )
  server.requestTimeout = 12000
  server.headersTimeout = 10000
  return server
}

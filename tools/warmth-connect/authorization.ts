import { randomBytes, createHash } from 'node:crypto'
import { z } from 'zod'
import type { Store } from './store.ts'

const secure = z
  .string()
  .url()
  .refine((value) => {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash
  })
export const delegated = z
  .object({
    issuer: secure,
    authorizationEndpoint: secure,
    tokenEndpoint: secure,
    clientId: z.string().min(1),
    scope: z.string().min(1),
    secretEnv: z
      .string()
      .regex(/^[A-Z][A-Z0-9_]+$/)
      .optional(),
  })
  .strict()
type Spec = z.infer<typeof delegated>
type Pending = { id: string; expires: number; verifier: string; config: Spec; resource: string }
const nonce = () => randomBytes(32).toString('base64url')
const bound = (config: Spec, resource: string) =>
  createHash('sha256')
    .update(JSON.stringify([config, resource]))
    .digest('hex')
const response = z.object({
  access_token: z.string().min(1).max(8192),
  token_type: z.string().regex(/^Bearer$/i),
  refresh_token: z.string().optional(),
  expires_in: z.number().positive().optional(),
  scope: z.string().optional(),
})

// Authorization endpoints are provisioned by the operator, never supplied by a
// model, a workflow package, or an untrusted runtime OAuth discovery response.
export class Authorization {
  db: Store
  redirect: string
  requests = new Map<string, Pending>()
  generation = new Map<string, number>()
  refreshing = new Map<string, Promise<string>>()
  exchange: typeof fetch
  constructor(db: Store, port: number, exchange: typeof fetch = fetch) {
    this.db = db
    this.redirect = 'http://127.0.0.1:' + port + '/oauth/callback'
    this.exchange = exchange
  }
  begin(id: string, config: Spec, resource: string) {
    if (!resource.startsWith('https://')) throw Error('第三方 OAuth 需要 HTTPS')
    this.invalidate(id)
    const state = nonce(),
      verifier = nonce(),
      target = new URL(config.authorizationEndpoint)
    this.requests.set(state, { id, config, resource, verifier, expires: Date.now() + 300000 })
    target.search = new URLSearchParams({
      client_id: config.clientId,
      response_type: 'code',
      scope: config.scope,
      redirect_uri: this.redirect,
      resource,
      state,
      code_challenge_method: 'S256',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    }).toString()
    return target.href
  }
  revokePending(id: string) {
    for (const [key, request] of this.requests)
      if (request.id === id || request.expires < Date.now()) this.requests.delete(key)
  }
  invalidate(id: string) {
    this.revokePending(id)
    this.generation.set(id, (this.generation.get(id) || 0) + 1)
    this.refreshing.delete(id)
  }
  authorized(id: string, config: Spec, resource: string) {
    const entry = this.db.get('vault', id)
    return (
      entry?.binding === bound(config, resource) && !!(entry.refresh || entry.expires > Date.now() + 30000)
    )
  }
  revoke(id: string) {
    this.invalidate(id)
    this.db.change('vault', id, () => undefined)
  }
  async complete(params: URLSearchParams) {
    const state = params.get('state') || '',
      pending = this.requests.get(state)
    this.requests.delete(state)
    if (
      !pending ||
      pending.expires < Date.now() ||
      !params.get('code') ||
      params.has('error') ||
      (params.has('iss') && params.get('iss') !== pending.config.issuer)
    )
      throw Error('授權已過期或來源不符')
    const { config, resource, id, verifier } = pending
    await this.request(id, config, resource, {
      grant_type: 'authorization_code',
      code: params.get('code')!,
      code_verifier: verifier,
      redirect_uri: this.redirect,
    })
    return id
  }
  async request(id: string, config: Spec, resource: string, grant: Record<string, string>) {
    const generation = this.generation.get(id)
    const fields = new URLSearchParams({ ...grant, client_id: config.clientId, resource })
    if (config.secretEnv) {
      const secret = process.env[config.secretEnv]
      if (!secret) throw Error('缺少 OAuth client secret')
      fields.set('client_secret', secret)
    }
    const reply = await this.exchange(config.tokenEndpoint, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: fields,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    })
    if (!reply.ok) throw Error('OAuth 授權失效')
    const token = response.parse(await reply.json())
    if (
      token.scope
        ?.split(/[\s,]+/)
        .filter(Boolean)
        .some((k) => !config.scope.split(/\s+/).includes(k))
    )
      throw Error('拒絕超過設定範圍的權限')
    if (this.generation.get(id) !== generation) throw Error('授權已變更')
    this.db.change('vault', id, (old) => {
      if (grant.refresh_token && old?.refresh !== grant.refresh_token) throw Error('已解除授權')
      return {
        revision: grant.refresh_token ? old?.revision : nonce(),
        binding: bound(config, resource),
        access: token.access_token,
        refresh: token.refresh_token || grant.refresh_token,
        expires: Date.now() + (token.expires_in || 3600) * 1000,
      }
    })
    return token.access_token
  }
  async access(id: string, config: Spec, resource: string) {
    const entry = this.db.get('vault', id)
    if (entry?.binding !== bound(config, resource)) throw Error('請先授權第三方帳戶')
    if (entry.expires > Date.now() + 30000) return entry.access
    if (!entry.refresh) throw Error('請重新授權')
    if (!this.refreshing.has(id)) {
      const job = this.request(id, config, resource, {
        grant_type: 'refresh_token',
        refresh_token: entry.refresh,
      }).finally(() => {
        if (this.refreshing.get(id) === job) this.refreshing.delete(id)
      })
      this.refreshing.set(id, job)
    }
    return this.refreshing.get(id)!
  }
}

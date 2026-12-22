import { Ledger, PrivateFiles } from './persistence.ts'
import { Studio } from './service.ts'
import { Tripo } from './tripo.ts'

declare const EdgeRuntime: { waitUntil: (work: Promise<void>) => void }
const env = (name: string) => Deno.env.get(name)?.trim() ?? ''
const key = env('TRIPO_API_KEY')
const code = env('OC_STUDIO_ACCESS_CODE')
const secret = env('SUPABASE_SERVICE_ROLE_KEY') ||
  JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}').default
const studio = new Studio({
  access: code === key ? '' : code,
  origin: env('OC_STUDIO_ORIGIN') || 'https://watermelon0307.github.io',
  provider: new Tripo(key),
  ledger: new Ledger(env('SUPABASE_DB_URL')),
  files: new PrivateFiles(env('SUPABASE_URL'), secret),
  waitUntil: (work) => EdgeRuntime.waitUntil(work),
})
Deno.serve((req) => studio.handle(req))

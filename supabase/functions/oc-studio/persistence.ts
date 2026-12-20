import postgres from 'npm:postgres@3.4.8'
import { chunkSize, maxModel, MB, Problem, terminal } from './tripo.ts'
import type { Config, Job, Stats } from './tripo.ts'

export class Obsolete extends Error {}
// postgres.js removes the tag call signature from the transaction type with Omit.
type TxTag = <T extends object[] = Record<string, number>[]>(
  q: TemplateStringsArray,
  ...values: (string | number)[]
) => Promise<T>
type Row = { rev: number; body: Job }
function unpack(row: Row): Job {
  return { ...row.body, rev: row.rev }
}

// Only the authenticated studio owner uses this namespace. It is outside the
// PostgREST API schemas. No change to existing users, application tables or grants.
export class Ledger {
  sql: ReturnType<typeof postgres>
  private init?: Promise<void>
  constructor(url: string) {
    this.sql = postgres(url, {
      prepare: false,
      max: 1,
      idle_timeout: 8,
      connect_timeout: 7,
      onnotice: () => {},
      connection: { application_name: 'warmth_oc_studio' },
    })
  }
  async check() {
    await this.sql`select 1`
  }
  async install() {
    const sql = this.sql
    await sql.begin(async (tx) => {
      const db = tx as unknown as TxTag
      await db`select pg_advisory_xact_lock(27812091,701)`
      await db`create schema if not exists warmth_oc_studio`
      await db`revoke all on schema warmth_oc_studio from public, anon, authenticated`
      await db`create table if not exists warmth_oc_studio.jobs (
        id uuid primary key, created timestamptz not null default now(),
        rev integer not null default 0, due timestamptz, body jsonb not null)`
      await db`revoke all on table warmth_oc_studio.jobs from public, anon, authenticated`
      await db`alter table warmth_oc_studio.jobs enable row level security`
    })
  }
  async ready() {
    if (!this.init) {
      this.init = this.install().catch((e) => {
        this.init = undefined
        throw e
      })
    }
    await this.init
  }
  async list() {
    const rows = await this.sql<Row[]>`select rev,body from warmth_oc_studio.jobs order by created desc`
    return rows.map(unpack)
  }
  async get(id: string) {
    const [r] = await this.sql<Row[]>`select rev,body from warmth_oc_studio.jobs where id=${id}`
    if (!r) throw new Problem(404, '找不到任務')
    return unpack(r)
  }
  async reserve(job: Job) {
    return await this.sql.begin(async (tx) => {
      const db = tx as unknown as TxTag
      await db`select pg_advisory_xact_lock(27812091,702)`
      const [existing] = await db<Row[]>`select rev,body from warmth_oc_studio.jobs where id=${job.id}`
      if (existing) return unpack(existing)
      const [counts] = await db`select count(*) filter(where due is not null)::int as active,
            count(*) filter(where created>now()-interval '1 minute')::int as recent from warmth_oc_studio.jobs`
      if (counts.active >= 3 || counts.recent >= 6) {
        throw new Problem(429, '同時最多三項任務，每分鐘最多建立六項')
      }
      await db`insert into warmth_oc_studio.jobs (id,body,due)
        values (${job.id},${JSON.stringify(job)}::text::jsonb,now()+interval '4 minutes')`
      return null
    })
  }
  async claim(job: Job) {
    const [r] = await this.sql`update warmth_oc_studio.jobs set rev=rev+1,due=now()+interval '4 minutes'
      where id=${job.id} and rev=${job.rev} and due<=now() returning rev`
    if (!r) return false
    job.rev = r.rev
    return true
  }
  async save(job: Job, delay = 0) {
    const due = terminal(job) ? null : new Date(Date.now() + 1000 * delay)
    job.next = due?.getTime() ?? 0
    const [r] = await this.sql`update warmth_oc_studio.jobs set rev=rev+1,
      body=${
      JSON.stringify(job)
    }::text::jsonb,due=${due} where id=${job.id} and rev=${job.rev} returning rev`
    if (!r) throw new Obsolete()
    job.rev = r.rev
  }
  async resume(job: Job) {
    await this.sql.begin(async (tx) => {
      const db = tx as unknown as TxTag
      await db`select pg_advisory_xact_lock(27812091,702)`
      const [row] =
        await db`select count(*)::int as active from warmth_oc_studio.jobs where due is not null`
      if (row.active >= 3) throw new Problem(429, '同時最多三項任務')
      job.next = Date.now()
      const [r] = await db`update warmth_oc_studio.jobs set rev=rev+1,body=${
        JSON.stringify(job)
      }::text::jsonb,
        due=now() where id=${job.id} and rev=${job.rev} and due is null returning rev`
      if (!r) throw new Obsolete()
      job.rev = r.rev
    })
  }
  async erase(job: Job, clear: () => Promise<void>) {
    await this.sql.begin(async (tx) => {
      const db = tx as unknown as TxTag
      const [r] =
        await db`delete from warmth_oc_studio.jobs where id=${job.id} and rev=${job.rev} and due is null returning rev`
      if (!r) throw new Obsolete()
      await clear()
    })
  }
  async remove(job: Job) {
    const [r] = await this
      .sql`delete from warmth_oc_studio.jobs where id=${job.id} and rev=${job.rev} returning rev`
    if (!r) throw new Obsolete()
  }
}

const bucket = 'warmth-oc-studio'
const key = (id: string, name: string) => id + '/' + name
export class PrivateFiles {
  private init?: Promise<void>
  constructor(private base: string, private secret: string, private fx: typeof fetch = fetch) {}
  async raw(route: string, req: RequestInit = {}) {
    const headers = new Headers(req.headers)
    headers.set('apikey', this.secret)
    if (!this.secret.startsWith('sb_secret_')) headers.set('Authorization', 'Bearer ' + this.secret)
    try {
      return await this.fx(this.base + '/storage/v1/' + route, {
        ...req,
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(30000),
      })
    } catch {
      throw new Problem(503, '無法存取工作室私有儲存空間', true)
    }
  }
  async check() {
    const r = await this.raw('bucket/' + bucket)
    const data = await r.json().catch(() => null)
    if (r.ok && data?.id === bucket && data.public === false) return true
    if (r.status === 404 || String(data?.statusCode) === '404') return false
    throw new Problem(503, '私有資產庫設定異常，無法安全儲存')
  }
  async ensure() {
    if (await this.check()) return
    await this.raw('bucket', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: bucket, name: bucket, public: false, file_size_limit: 8 * MB }),
    })
    if (!(await this.check())) throw new Problem(503, '無法建立工作室私有資產庫')
  }
  async ready() {
    if (!this.init) {
      this.init = this.ensure().catch((e) => {
        this.init = undefined
        throw e
      })
    }
    await this.init
  }
  async put(id: string, name: string, data: Blob) {
    const res = await this.raw('object/' + bucket + '/' + key(id, name), {
      method: 'POST',
      headers: {
        'Content-Type': data.type || 'application/octet-stream',
        'x-upsert': 'true',
        'Cache-Control': 'max-age=0',
      },
      body: data,
    })
    await res.body?.cancel()
    if (!res.ok) throw new Problem(503, '無法儲存資產，請檢查主機空間與大小限制', true)
  }
  async get(id: string, name: string) {
    const r = await this.raw('object/authenticated/' + bucket + '/' + key(id, name))
    if (!r.ok) throw new Problem(503, '無法讀取私有資產', true)
    return await r.blob()
  }
  async remove(job: Job) {
    const names = [
      ...job.images.map((i) => i.original),
      ...Array.from({ length: Math.ceil(maxModel / chunkSize) }, (_, i) => 'model-' + i + '.bin'),
    ]
    const r = await this.raw('object/' + bucket, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: names.map((n) => key(job.id, n)) }),
    })
    if (!r.ok) throw new Problem(503, '檔案尚未完整刪除，請再試一次')
    await r.body?.cancel()
  }
  stream(job: Job) {
    let index = 0, left = job.modelSize!
    const get = this.get.bind(this)
    return new ReadableStream<Uint8Array>({
      async pull(controller) {
        const blob = await get(job.id, 'model-' + (index++) + '.bin')
        if (blob.size !== Math.min(chunkSize, left)) throw new Problem(503, '模型檔案不完整')
        controller.enqueue(new Uint8Array(await blob.arrayBuffer()))
        left -= blob.size
        if (!left) controller.close()
      },
    })
  }
}

// Bound memory even for GLBs larger than the storage plan's per-object limit.
export async function saveModel(job: Job, response: Response, files: PrivateFiles) {
  const declared = Number(response.headers.get('Content-Length'))
  if (declared > maxModel) throw new Problem(413, '模型超過 150 MB')
  const reader = response.body!.getReader()
  const header = new Uint8Array(12 * MB + 28)
  let total = 0, used = 0, index = 0
  let part = new Uint8Array(chunkSize)
  const flush = async () => {
    const name = 'model-' + index + '.bin'
    await files.put(
      job.id,
      name,
      new Blob([part.subarray(0, used)], { type: 'application/octet-stream' }),
    )
    index++
    part = new Uint8Array(chunkSize)
    used = 0
  }
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      if (total + value.length > maxModel) throw new Problem(413, '模型超過 150 MB')
      if (total < header.length) header.set(value.subarray(0, header.length - total), total)
      total += value.length
      for (let i = 0; i < value.length;) {
        const amount = Math.min(chunkSize - used, value.length - i)
        part.set(value.subarray(i, i + amount), used)
        used += amount
        i += amount
        if (used === chunkSize) await flush()
      }
    }
    const stats = inspectGLB(header, total, job.config)
    if (used) await flush()
    job.stats = stats
    job.modelSize = total
    job.files = ['model.glb']
  } finally {
    await reader.cancel().catch(() => {})
  }
}
export function inspectGLB(bytes: Uint8Array, size: number, cfg: Config): Stats {
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const uint = (p: number) => view.getUint32(p, true), n = uint(12)
    if (
      size < 28 || uint(0) !== 0x46546c67 || uint(4) !== 2 || uint(8) !== size ||
      uint(16) !== 0x4e4f534a ||
      !n || n % 4 || n > 12 * MB || n + 28 >= size || uint(n + 24) !== 0x004e4942 ||
      uint(n + 20) !== size - n - 28
    ) throw Error()
    const glb = JSON.parse(new TextDecoder().decode(bytes.subarray(20, n + 20)))
    if (
      glb.asset.version !== '2.0' || glb.buffers.length !== 1 ||
      glb.buffers[0].byteLength > size - n - 28 ||
      !glb.scenes.length || !glb.nodes.some((node: { mesh?: number }) => Number.isInteger(node.mesh))
    ) throw Error()
    for (const item of [...glb.buffers, ...(glb.images ?? [])]) {
      if (item.uri !== undefined && !String(item.uri).startsWith('data:')) throw Error()
    }
    for (const v of glb.bufferViews) {
      if (
        (v.byteOffset ?? 0) < 0 || v.byteLength <= 0 ||
        (v.byteOffset ?? 0) + v.byteLength > size - n - 28
      ) throw Error()
    }
    let vertices = 0, primitives = 0, skinned = false
    for (const mesh of glb.meshes) {
      for (const p of mesh.primitives) {
        primitives++
        const a = p.attributes
        vertices += glb.accessors[a.POSITION].count
        if (a.JOINTS_0 !== undefined && a.WEIGHTS_0 !== undefined && glb.skins?.length) skinned = true
      }
    }
    if (!primitives || !Number.isSafeInteger(vertices) || vertices < 3 || vertices > 10000000) {
      throw Error()
    }
    if (cfg.options.includes('rig') && !skinned) throw new Problem(502, '模型缺少要求的骨骼權重')
    if (cfg.options.includes('parts') && primitives < 2) throw new Problem(502, '模型未包含獨立部件')
    return { vertices, primitives, skinned, textures: glb.textures?.length ?? 0 }
  } catch (error) {
    if (error instanceof Problem) throw error
    throw new Problem(502, '模型未通過 GLB 結構驗證，請檢查 Tripo 任務')
  }
}

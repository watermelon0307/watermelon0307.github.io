import { timingSafeEqual } from 'node:crypto'
import { configuration, describePng, maxImage, Problem, terminal, Tripo } from './tripo.ts'
import type { Job, State } from './tripo.ts'
import { Ledger, Obsolete, PrivateFiles, saveModel } from './persistence.ts'

type Dependencies = {
  ledger: Ledger
  files: PrivateFiles
  provider: Tripo
  access: string
  origin: string
  waitUntil: (p: Promise<void>) => void
}
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const ownerCode = /^[\x21-\x7E]{24,256}$/
const enc = new TextEncoder()
const stall = 240
const safeProblem = (e: unknown) =>
  e instanceof Problem ? e : new Problem(503, '工作室暫時無法處理請求，請稍後再試', true)
function authorize(req: Request, access: string) {
  const expected = enc.encode('Bearer ' + access)
  const given = enc.encode(req.headers.get('authorization') ?? '')
  if (!ownerCode.test(access) || expected.length !== given.length || !timingSafeEqual(given, expected)) {
    throw new Problem(401, '請輸入有效的工作室存取碼')
  }
}

export class Studio {
  private probe?: Promise<{ connection: string; cloud: boolean }>
  private expires = 0
  constructor(private deps: Dependencies) {}
  async status() {
    const { provider, access, files, ledger } = this.deps
    if (!this.probe || Date.now() >= this.expires) {
      this.expires = Date.now() + 90000
      // Read-only checks. Public status never returns a balance, credentials or a signed URL.
      const connection = provider.configured
        ? provider.balance().then(
          () => 'verified',
          (e: unknown) => e instanceof Problem && !e.transient ? 'denied' : 'unreachable',
        )
        : 'missing'
      const cloud = Promise.all([ledger.check(), files.check()]).then(() => true, () => false)
      this.probe = Promise.all([connection, cloud]).then(([connection, cloud]) => ({ connection, cloud }))
    }
    return {
      backend: 'tripo-v3',
      providers: { tripo: provider.configured, meshy: false, hunyuan: false },
      access: ownerCode.test(access),
      ...await this.probe,
    }
  }
  async background(job: Job) {
    // A browser reconnect can resume a long-running job on another isolate.
    // Each step first acquires an atomic lease. Tripo continues remotely between polls.
    const until = Date.now() + 55000
    do {
      if (terminal(job) || job.next > Date.now() || !await this.deps.ledger.claim(job)) return
      await this.step(job)
      if (terminal(job) || job.next > until) return
      if (job.next > Date.now()) {
        await new Promise((resolve) => setTimeout(resolve, job.next - Date.now() + 100))
      }
    } while (Date.now() < until)
  }
  private wake(job: Job) {
    if (!terminal(job) && job.next <= Date.now()) {
      this.deps.waitUntil(
        this.background(job).catch(() => {/* Durable lease expires without repeating a submission. */}),
      )
    }
  }
  async step(job: Job) {
    const { ledger, files, provider } = this.deps
    try {
      if (job.state === 'submitting') {
        throw new Problem(409, '先前提交中斷，請在 Tripo 核對紀錄後再手動重試')
      }
      if (!job.remote) {
        const operation = await provider.prepare(job, (n) => files.get(job.id, n))
        // Persist this barrier BEFORE the one request that can incur a charge.
        // A worker lost between the POST and the receipt must never repeat it.
        job.state = 'submitting'
        await ledger.save(job, stall)
        const remote = await provider.submit(operation)
        job.remote = remote
        job.history.push({ stage: job.stage, id: remote, state: 'waiting', credits: null })
        job.state = 'waiting'
        job.progress = null
        job.started = Date.now()
        job.failures = 0
        job.error = ''
        await ledger.save(job, 3)
        return
      }
      const response = await provider.poll(job.remote)
      const receipt = job.history.at(-1)!
      if (typeof response.credits_consumed === 'number' && Number.isFinite(response.credits_consumed)) {
        receipt.credits = response.credits_consumed
      }
      job.progress =
        typeof response.progress === 'number' && response.progress >= 0 && response.progress <= 100
          ? response.progress
          : null
      job.error = ''
      if (response.files_expired) throw new Problem(410, 'Tripo 已清理這份模型，無法從原任務下載')
      const state: State | undefined = ({
        queued: 'waiting',
        running: 'running',
        success: 'done',
        failed: 'failed',
        cancelled: 'cancelled',
        banned: 'failed',
        expired: 'failed',
      } as Record<string, State>)[String(response.status)]
      if (!['waiting', 'running', 'done', 'failed', 'cancelled'].includes(state || '')) {
        throw new Problem(502, 'Tripo 未回傳可辨識的狀態', true)
      }
      receipt.state = state!
      if (state === 'failed' || state === 'cancelled') {
        job.state = state
        job.remote = null
        job.error = 'Tripo 未完成任務' +
          (Number.isInteger(response.error_code) ? '（' + response.error_code + '）' : '')
        await ledger.save(job)
      } else if (state !== 'done') {
        if (Date.now() - job.started > 3600000) {
          throw new Problem(504, '等候已超過一小時，可以繼續查詢原任務')
        }
        job.state = state!
        job.failures = 0
        await ledger.save(job, 5)
      } else {
        const next = job.plan[job.plan.indexOf(job.stage) + 1]
        if (next) {
          job.failures = 0
          job.stage = next
          job.state = 'queued'
          job.remote = null
          job.progress = null
          await ledger.save(job)
          return
        }
        job.state = 'downloading'
        await ledger.save(job, stall)
        await saveModel(job, await provider.modelResponse(response), files)
        job.state = 'done'
        await ledger.save(job)
      }
    } catch (e) {
      if (e instanceof Obsolete) return
      const problem = safeProblem(e)
      if (job.remote && problem.transient && job.failures < 3) {
        job.failures++
        job.state = 'waiting'
        job.error = problem.message + '，將重新查詢原任務'
        await ledger.save(job, 5 * 2 ** job.failures)
      } else {
        job.error = problem.message +
          (job.state === 'submitting' && problem.transient ? '。送出結果不明，請先核對 Tripo 紀錄' : '')
        job.state = 'failed'
        await ledger.save(job)
      }
    }
  }
  private async create(req: Request) {
    const { ledger, provider, files } = this.deps
    const limit = maxImage * 4 + 65536
    const bytes = Number(req.headers.get('content-length'))
    if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > limit || !req.body) {
      throw new Problem(413, '圖片上傳大小超過限制或內容為空')
    }
    if (!req.headers.get('content-type')?.startsWith('multipart/form-data')) {
      throw new Problem(415, '需要圖片和生成設定')
    }
    let form: FormData, input
    try {
      // Gateway proxies may remove Content-Length. Enforce the same bound on the stream.
      let size = 0
      const bounded = req.body.pipeThrough(
        new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, controller) {
            size += chunk.byteLength
            if (size > limit) throw new Problem(413, '圖片上傳大小超過限制')
            controller.enqueue(chunk)
          },
        }),
      )
      form = await new Response(bounded, {
        headers: { 'Content-Type': req.headers.get('content-type')! },
      }).formData()
      const cfg = form.get('config')
      if (typeof cfg !== 'string' || cfg.length > 8192) throw Error()
      input = JSON.parse(cfg)
    } catch (e) {
      if (e instanceof Problem) throw e
      throw new Problem(422, '無法讀取參考圖或生成設定')
    }
    const refs = form.getAll('images')
    const { config, plan } = configuration(input, refs.length)
    if (typeof input.requestId !== 'string' || !UUID.test(input.requestId) || input.confirmed !== true) {
      throw new Problem(422, '必須先確認生成及供應商費用')
    }
    const images = []
    for (const [i, file] of refs.entries()) {
      if (typeof file === 'string') throw new Problem(422, '請提供有效的圖片檔案')
      images.push(await describePng(file, i))
    }
    const now = Date.now()
    const job: Job = {
      id: input.requestId,
      rev: 0,
      config,
      images,
      plan,
      stage: plan[0],
      state: 'queued',
      history: [],
      remote: null,
      progress: null,
      files: [],
      error: '',
      created: now / 1000,
      started: now,
      failures: 0,
      next: 0,
    }
    if (await provider.balance() <= 0) throw new Problem(402, 'Tripo 可用點數不足')
    const existing = await ledger.reserve(job)
    if (existing) return existing
    try {
      for (const [i, ref] of refs.entries()) await files.put(job.id, images[i].original, ref as Blob)
      await ledger.save(job)
    } catch (e) {
      if (!(e instanceof Obsolete)) {
        await files.remove(job).catch(() => {})
        await ledger.remove(job).catch(() => {})
      }
      throw e
    }
    this.wake(job)
    return job
  }
  async route(req: Request, path: string) {
    const { access, ledger, provider, files } = this.deps, method = req.method
    if ((!path || path === '/status') && method === 'GET') return Response.json(await this.status())
    authorize(req, access)
    if (path === '/verify' && method === 'GET') {
      const balance = await provider.balance()
      await Promise.all([ledger.ready(), files.ready()])
      this.probe = undefined
      return Response.json({ verified: true, balance })
    }
    await Promise.all([ledger.ready(), files.ready()])
    if (path === '/jobs' && method === 'POST') {
      return Response.json(await this.create(req), { status: 202 })
    }
    if (path === '/jobs' && method === 'GET') {
      const jobs = await ledger.list()
      for (const job of jobs) if (provider.configured) this.wake(job)
      return Response.json(jobs)
    }
    const [, root, id, action, name, extra] = path.split('/')
    if (root !== 'jobs' || !UUID.test(id) || extra !== undefined) {
      throw new Problem(404, '找不到工作室操作')
    }
    const job = await ledger.get(id)
    if (action === 'files' && method === 'GET') {
      if (name === 'model.glb' && job.state === 'done' && job.files.includes(name) && job.modelSize) {
        return new Response(files.stream(job), {
          headers: {
            'Content-Type': 'model/gltf-binary',
            'Content-Disposition': 'attachment; filename="model.glb"',
            'Content-Length': String(job.modelSize),
          },
        })
      }
      if (job.images.some((im) => im.original === name)) {
        return new Response(await files.get(id, name), {
          headers: {
            'Content-Type': 'image/png',
            'Content-Disposition': 'attachment; filename="' + name + '"',
          },
        })
      }
      throw new Problem(404, '資產尚未就緒')
    }
    if (name !== undefined) throw new Problem(404, '找不到這個操作')
    if (action === 'cancel' && method === 'POST') {
      if (terminal(job)) throw new Problem(409, '任務已結束')
      if (['downloading', 'submitting'].includes(job.state) && job.next > Date.now()) {
        throw new Problem(409, '正在確認供應商回執或保存檔案，請稍後再試')
      }
      job.state = 'cancelled'
      job.error = '已停止工作室後續步驟，Tripo 仍可能完成已提交的任務並計費'
      await ledger.save(job)
      return Response.json(job)
    }
    if (action === 'retry' && method === 'POST') {
      if (!['failed', 'cancelled'].includes(job.state)) throw new Problem(409, '這項任務目前無法重試')
      if (!job.remote && await provider.balance() <= 0) throw new Problem(402, 'Tripo 可用點數不足')
      job.state = job.remote ? 'waiting' : 'queued'
      job.progress = null
      job.started = Date.now()
      job.error = ''
      job.failures = 0
      await ledger.resume(job)
      this.wake(job)
      return Response.json(job)
    }
    if (!action && method === 'DELETE') {
      if (!terminal(job)) throw new Problem(409, '請先取消處理中的任務')
      await ledger.erase(job, () => files.remove(job))
      return Response.json({ deleted: job.id })
    }
    throw new Problem(404, '找不到工作室操作')
  }
  async handle(req: Request) {
    const origin = req.headers.get('origin')
    const headers = new Headers({
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'authorization, content-type',
      'Access-Control-Max-Age': '600',
      'Vary': 'Origin',
    })
    if (origin && origin !== this.deps.origin) {
      return Response.json({ detail: '來源未獲授權' }, { status: 403, headers })
    }
    if (origin) headers.set('Access-Control-Allow-Origin', origin)
    if (req.method === 'OPTIONS') return new Response(null, { headers, status: 204 })
    try {
      const path = new URL(req.url).pathname.replace(/^\/(functions\/v1\/)?oc-studio(?=\/|$)/, '')
        .replace(/\/$/, '')
      const response = await this.route(req, path)
      headers.forEach((v, k) => response.headers.set(k, v))
      return response
    } catch (e) {
      const problem = e instanceof Obsolete
        ? new Problem(409, '任務狀態已更新，請重新整理')
        : safeProblem(e)
      return Response.json({ detail: problem.message }, { status: problem.status, headers })
    }
  }
}

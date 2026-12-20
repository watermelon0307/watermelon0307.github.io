// Tripo API v3. Do not pass through arbitrary upstream fields, paths or error bodies.
export const MB = 1024 * 1024
export const chunkSize = 4 * MB
export const maxModel = 150 * MB
export const maxImage = 8 * MB
export const model = 'v3.1-20260211'
const api = 'https://openapi.tripo3d.ai/v3'
export type Stage = 'views' | 'model' | 'retopo' | 'rig'
export type State =
  | 'queued'
  | 'submitting'
  | 'waiting'
  | 'running'
  | 'downloading'
  | 'cancelled'
  | 'done'
  | 'failed'
export type Config = {
  provider: 'tripo'
  tier: 'HD' | 'BASIC' | 'PRO'
  options: string[]
  format: 'GLB' | 'GLTF' | 'OBJ'
  name: string
  count: number
  estimate: number
  faces: number
  model: string
  palette: string[]
}
export type Source = { original: string; size: number; width: number; height: number; sha256: string }
export type Receipt = { id: string; stage: Stage; credits: number | null; state: State }
export type Stats = { vertices: number; primitives: number; skinned: boolean; textures: number }
export type Job = {
  id: string
  rev: number
  config: Config
  images: Source[]
  plan: Stage[]
  stage: Stage
  state: State
  history: Receipt[]
  remote: string | null
  progress: number | null
  files: string[]
  modelSize?: number
  stats?: Stats
  error: string
  created: number
  started: number
  failures: number
  next: number
}
export const terminal = (j: Job) => ['failed', 'cancelled', 'done'].includes(j.state)
export class Problem extends Error {
  constructor(public status: number, message: string, public transient = false) {
    super(message)
  }
}
export function configuration(input: unknown, count: number) {
  const cfg = input as Partial<Config> | null
  const prices = { BASIC: 7000, HD: 12800, PRO: 24800 }
  const addons: Record<string, number> = { views: 2800, rig: 5800, parts: 8800 }
  if (
    !cfg || cfg.provider !== 'tripo' || !cfg.tier || typeof cfg.tier !== 'string' ||
    !Object.hasOwn(prices, cfg.tier) ||
    !cfg.format || !['GLB', 'GLTF', 'OBJ'].includes(cfg.format) || ![1, 3, 4].includes(count) ||
    typeof cfg.name !== 'string' || !cfg.name.trim() || cfg.name.length > 64 ||
    !Array.isArray(cfg.options) ||
    cfg.options.some((k) => typeof k !== 'string' || !Object.hasOwn(addons, k))
  ) {
    throw new Problem(422, '請選擇 Tripo 支援的圖片數量、規格和匯出格式')
  }
  const options = new Set(cfg.options)
  if (cfg.tier === 'PRO') options.add('rig')
  if (options.has('views') && count !== 1) throw new Problem(422, '補全視角只適用於單張圖片')
  if (options.has('parts') && options.has('rig')) {
    throw new Problem(422, '無貼圖部件分離不可與角色綁定同時使用')
  }
  let estimate = prices[cfg.tier]
  for (const k of options) if (k !== 'rig' || cfg.tier !== 'PRO') estimate += addons[k]
  const palette = Array.isArray(cfg.palette)
    ? cfg.palette.filter((x) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x)).slice(0, 5)
    : []
  const config: Config = {
    provider: 'tripo',
    tier: cfg.tier,
    options: [...options],
    format: cfg.format,
    name: cfg.name.trim(),
    count,
    estimate,
    faces: cfg.tier === 'HD' ? 60000 : 20000,
    model,
    palette,
  }
  const plan: Stage[] = options.has('views') ? ['views', 'model'] : ['model']
  if (config.tier === 'PRO') plan.push('retopo')
  if (options.has('rig')) plan.push('rig')
  return { config, plan }
}

export async function describePng(file: Blob, i: number): Promise<Source> {
  if (!file || file.type !== 'image/png' || file.size > maxImage || file.size < 45) {
    throw new Problem(422, '需要 8 MB 以內的 PNG 上傳副本')
  }
  const data = await file.arrayBuffer()
  const d = new DataView(data)
  const width = d.getUint32(16), height = d.getUint32(20)
  if (
    d.getUint32(0) !== 0x89504e47 || d.getUint32(4) !== 0x0d0a1a0a || d.getUint32(8) !== 13 ||
    d.getUint32(12) !== 0x49484452 || d.getUint32(data.byteLength - 8) !== 0x49454e44 ||
    Math.min(width, height) < 32 || Math.max(width, height) > 2048
  ) {
    throw new Problem(422, '圖片無法辨識，寬高必須介於 32 到 2048 像素')
  }
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  const sha256 = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return { original: 'source-' + i + '.png', width, height, sha256, size: file.size }
}

export function taskID(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(value)) {
    throw new Problem(502, 'Tripo 未回傳有效的任務編號，重試前請核對帳戶')
  }
  return value
}
function outputUrl(result: Result): string {
  const value = result.output?.model_url || result.output?.pbr_model_url || result.output?.model
  if (!value || typeof value !== 'string') throw new Problem(502, 'Tripo 沒有提供 GLB 下載網址')
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Problem(502, '模型下載網址無效')
  }
  // Only the authenticated Tripo task response can supply a source. Reject any redirects.
  if (
    url.protocol !== 'https:' || url.username || url.password || url.port ||
    !/(^|\.)(tripo3d\.ai|tripo3d\.com|tripo\.ai)$|^tripo[\w.-]*\.(amazonaws\.com|aliyuncs\.com|myqcloud\.com|r2\.cloudflarestorage\.com)$/i
      .test(url.hostname)
  ) {
    throw new Problem(502, '模型來源不在 Tripo 可信任網域，已停止下載')
  }
  return url.href
}
export type Result = {
  status?: string
  task_id?: string
  progress?: number
  credits_consumed?: number
  files_expired?: boolean
  error_code?: number
  output?: Record<string, unknown>
  file_token?: string
  balance?: number
}
export class Tripo {
  constructor(private key: string, private fx: typeof fetch = fetch) {}
  get configured() {
    return Boolean(this.key)
  }
  async request(path: string, body?: FormData | Record<string, unknown>): Promise<Result> {
    if (!this.key) throw new Problem(503, 'Tripo 金鑰尚未設定')
    const headers = new Headers({ Authorization: 'Bearer ' + this.key })
    if (body && !(body instanceof FormData)) headers.set('Content-Type', 'application/json')
    let response: Response
    try {
      response = await this.fx(api + path, {
        method: body ? 'POST' : 'GET',
        headers,
        redirect: 'error',
        body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(path === '/account/balance' ? 6500 : 35000),
      })
    } catch {
      throw new Problem(503, '無法連線 Tripo', true)
    }
    const json = await response.json().catch(() => null)
    if (!response.ok || !json || json.code !== 0 || !json.data) {
      const code = Number.isInteger(json?.code) ? json.code : response.status
      if (response.status === 401 || response.status === 403 || code === 2) {
        throw new Problem(502, 'Tripo 拒絕金鑰或帳戶權限')
      }
      if (response.status === 402) throw new Problem(402, 'Tripo 帳戶點數不足')
      throw new Problem(
        502,
        'Tripo 未能處理請求（' + code + '）',
        response.status === 429 || response.status >= 500,
      )
    }
    return json.data
  }
  async balance() {
    const { balance } = await this.request('/account/balance')
    if (typeof balance !== 'number' || !Number.isFinite(balance)) {
      throw new Problem(502, '無法確認 Tripo 帳戶點數')
    }
    return balance
  }
  async upload(image: Blob) {
    const data = new FormData()
    data.append('file', image, 'reference.png')
    const token = (await this.request('/files', data)).file_token
    if (typeof token !== 'string' || !token || token.length > 1024) {
      throw new Problem(502, 'Tripo 圖片上傳失敗')
    }
    return token
  }
  async poll(id: string) {
    const result = await this.request('/tasks/' + taskID(id))
    if (result.task_id !== id) throw new Problem(502, 'Tripo 回傳的任務編號不符')
    return result
  }
  async prepare(job: Job, get: (name: string) => Promise<Blob>) {
    const cfg = job.config
    const previous = job.history.findLast((h) => h.state === 'done')
    if (job.stage === 'retopo') {
      return {
        path: '/mesh/decimate',
        payload: {
          model: 'v2.0',
          input: taskID(previous?.id),
          face_limit: 20000,
          bake: true,
        },
      }
    }
    if (job.stage === 'rig') {
      const id = taskID(previous?.id)
      const input = previous?.stage === 'retopo' ? outputUrl(await this.poll(id)) : id
      return {
        path: '/animations/rig',
        payload: { input, model: 'v3.0-20260909', rig_type: 'biped', spec: 'tripo', out_format: 'glb' },
      }
    }
    const tokens: string[] = []
    if (!previous) { for (const im of job.images) tokens.push(await this.upload(await get(im.original))) }
    if (job.stage === 'views') {
      return { path: '/generation/image-to-multiview', payload: { input: tokens[0] } }
    }
    const parts = cfg.options.includes('parts')
    const payload: Record<string, unknown> = { model: cfg.model, texture: !parts, pbr: !parts }
    if (parts) payload.generate_parts = true
    if (cfg.tier !== 'PRO') payload.face_limit = cfg.faces
    if (previous || tokens.length > 1) {
      const directions = ['front', 'left', 'back', 'right']
      payload.inputs = previous
        ? [{ task_id: taskID(previous.id) }]
        : tokens.map((token, i) => ({ [directions[i]]: token }))
      return { path: '/generation/multiview-to-model', payload }
    }
    payload.input = tokens[0]
    return { path: '/generation/image-to-model', payload }
  }
  async submit(operation: { path: string; payload: Record<string, unknown> }) {
    return taskID((await this.request(operation.path, operation.payload)).task_id)
  }
  async modelResponse(result: Result) {
    const source = outputUrl(result)
    const r = await this.fx(source, { redirect: 'error', signal: AbortSignal.timeout(65000) })
    if (!r.ok || !r.body) throw new Problem(502, 'Tripo 的模型下載失敗', true)
    return r
  }
}

import { native } from '../face-rig.js'
import { cameraSession } from '../face-input.js'
import {
  limit,
  safe,
  type FaceObservation,
  type ProviderCallbacks,
  type TrackingProvider,
  type Values,
  type Vec3,
} from './types.ts'

const loopback = /^(localhost|127\.0\.0\.1|\[::1\])$/
export function wsAddress(value: string) {
  let target: URL
  try {
    target = new URL(value)
  } catch {
    throw Error('請輸入完整的 WebSocket 網址')
  }
  if (target.username || target.password || target.hash || target.search)
    throw Error('請勿在網址中包含帳密、金鑰或查詢參數')
  if (target.protocol !== 'wss:' && !(target.protocol === 'ws:' && loopback.test(target.hostname)))
    throw Error('遠端連線只支援 wss:// 加密網址')
  return target
}
const triple = (v: unknown) => (Array.isArray(v) && v.length === 3 && v.every(safe) ? (v as Vec3) : undefined)
const aliases: Record<string, string[]> = {
  blink: ['eyeBlinkLeft', 'eyeBlinkRight'],
  blinkLeft: ['eyeBlinkLeft'],
  blinkRight: ['eyeBlinkRight'],
  happy: ['mouthSmileLeft', 'mouthSmileRight'],
  aa: ['jawOpen'],
  ou: ['mouthPucker'],
  sad: ['mouthFrownLeft', 'mouthFrownRight'],
}
export function readFrame(packet: unknown): FaceObservation | null | undefined {
  if (!packet || typeof packet !== 'object' || Array.isArray(packet)) return
  const p = packet as Record<string, unknown>
  if (!['face', 'arkit', 'osc', 'vmc'].includes(String(p.type))) return
  if (p.tracked === false) return null
  const desktop = p.type === 'face' && p.provider === 'oc-desktop'
  const coeff = p.scores ?? p.blendShapes
  const angles = triple(p.angles),
    position = triple(p.position)
  const scores: Values = {}
  if (coeff && typeof coeff === 'object' && !Array.isArray(coeff)) {
    for (const [key, n] of Object.entries(coeff)) {
      if (!safe(n)) continue
      if (native.includes(key) || (desktop && key === '_neutral')) scores[key] = limit(n)
      else if (Object.hasOwn(aliases, key)) for (const alias of aliases[key]) scores[alias] = limit(n)
    }
  }
  if (!Object.keys(scores).length && !angles && !position) return
  const quality = p.quality === undefined ? 1 : safe(p.quality) ? limit(p.quality) : 0
  return {
    ...(desktop && p.pointCount === 478 ? { pointCount: 478 } : {}),
    ...(desktop && safe(p.inferenceMs) && p.inferenceMs > 0 && p.inferenceMs <= 30000
      ? { inferenceMs: p.inferenceMs }
      : {}),
    source: desktop ? 'desktop' : p.type === 'face' ? 'socket' : (p.type as 'arkit' | 'vmc' | 'osc'),
    scores,
    angles,
    position,
    quality,
  }
}
export class CameraTrackingProvider implements TrackingProvider {
  private provider: TrackingProvider
  constructor(
    video: HTMLVideoElement,
    callbacks: ProviderCallbacks & {
      mode: string
      precision?: unknown
      device?: string
      resolution?: number
      readyDevice?: (id?: string) => string | undefined
    },
  ) {
    this.provider = cameraSession(video, callbacks as Parameters<typeof cameraSession>[1])
  }
  start() {
    return this.provider.start()
  }
  stop() {
    this.provider.stop()
  }
}

type Hand = { label: 'Left' | 'Right'; confidence: number; points: number[][]; world: number[][] }
function jointArray(value: unknown, size: number): value is number[][] {
  return (
    Array.isArray(value) &&
    value.length === 21 &&
    value.every(
      (row) => Array.isArray(row) && row.length === size && row.every((n) => safe(n) && Math.abs(n) <= 2),
    )
  )
}
// A desktop hand link is opt-in at both ends. The regular face connection
// never reads geometry. Extract only the fields of a single paired sample.
export function desktopSample(value: unknown, both: boolean) {
  if (!value || typeof value !== 'object') return
  const packet = value as Record<string, unknown>
  if (packet.type !== 'face' || packet.provider !== 'oc-desktop') return
  const sourceMs = safe(packet.elapsedMs) && packet.elapsedMs >= 0 ? packet.elapsedMs : undefined
  const detector =
    safe(packet.inferenceMs) && packet.inferenceMs > 0 && packet.inferenceMs <= 30000
      ? packet.inferenceMs
      : undefined
  if (!both) return { sourceMs, detector }
  if (!Array.isArray(packet.hands) || packet.hands.length > 2) return
  const hands: Hand[] = []
  for (const hand of packet.hands) {
    if (!hand || typeof hand !== 'object') return
    const { label, confidence, points, world } = hand
    if (label !== 'Left' && label !== 'Right') return
    if (!safe(confidence) || confidence < 0.5 || confidence > 1) return
    if (!jointArray(points, 2) || !jointArray(world, 3)) return
    hands.push({ label, confidence, points, world })
  }
  return { sourceMs, detector, hands }
}
export type Connection = { url: string; token: string; hands?: boolean }
export class StudioSocket {
  private socket?: WebSocket
  private timeout?: ReturnType<typeof setTimeout>
  private ready = false
  private sent = -Infinity
  onStatus: (state: string) => void
  constructor(onStatus: (state: string) => void) {
    this.onStatus = onStatus
  }
  connect(
    config: Connection,
    role: 'input' | 'output',
    message?: (payload: unknown) => void,
    onClose?: (reason: string) => void,
  ) {
    this.close()
    const url = wsAddress(config.url)
    const both = role === 'input' && !!config.hands
    if (both && !loopback.test(url.hostname)) throw Error('桌機雙手僅支援同一部電腦的本機連線。')
    const socket = (this.socket = new WebSocket(url))
    this.onStatus('連線中')
    const fail = (reason: string) => {
      if (this.socket !== socket) return
      this.close()
      this.onStatus(reason)
      onClose?.(reason)
    }
    this.timeout = setTimeout(() => fail('連線逾時，請確認橋接程式正在執行。'), 12000)
    socket.onopen = () => {
      if (socket !== this.socket) return
      socket.send(
        JSON.stringify({ type: 'hello', version: 1, role, token: config.token, hands: both || undefined }),
      )
      this.onStatus('等待對方確認')
    }
    socket.onmessage = (e) => {
      if (socket !== this.socket || typeof e.data !== 'string' || e.data.length > 131072) return
      let packet
      try {
        packet = JSON.parse(e.data)
      } catch {
        return
      }
      if (!this.ready) {
        if (packet?.type !== 'ready' || packet?.version !== 1) return fail('橋接協定或連線碼錯誤')
        if (both !== (packet.hands === true)) return fail('雙手模式不符。請更新桌機工具並核對 --hands 選項。')
        clearTimeout(this.timeout)
        this.onStatus(both ? '已連線 · 臉＋手' : role === 'input' ? '已連線 · 接收中' : '已連線 · 輸出中')
        this.ready = true
        return
      }
      message?.(packet)
    }
    socket.onerror = () => fail('連線失敗，請檢查網址、連線碼或瀏覽器的本機網路權限。')
    socket.onclose = (e) => {
      const reason: Record<number, string> = {
        1008: '驗證失敗，請核對連線碼。',
        1011: '無法讀取桌機影像來源，請檢查依賴、檔案或鏡頭權限。',
        1013: '來源正在使用中，請先結束另一個連線。',
        4404: '請以 --hands 啟動桌機程式，或改用「接收外部面捕」。',
        4406: '桌機已啟用雙手。請改按「接收桌機臉＋手」。',
      }
      fail(
        e.code === 1000 && e.reason === 'End of video'
          ? '本機影片已播放完畢。'
          : reason[e.code] || '橋接連線已中斷。',
      )
    }
  }
  get connected() {
    return this.ready
  }
  get active() {
    return !!this.socket
  }
  send(data: () => unknown, now: number) {
    const s = this.socket
    if (
      !this.ready ||
      s?.readyState !== WebSocket.OPEN ||
      s.bufferedAmount > 32768 ||
      now - this.sent < 1000 / 60
    )
      return
    const json = JSON.stringify(data())
    if (json.length > 131072) return
    s.send(json)
    this.sent = now
  }
  close() {
    clearTimeout(this.timeout)
    const previous = this.socket
    this.socket = undefined
    this.ready = false
    previous?.close()
    this.onStatus('未連線')
  }
}

export class SocketTrackingProvider implements TrackingProvider {
  private ws: StudioSocket
  private callbacks: ProviderCallbacks
  private config: Connection
  private interval?: ReturnType<typeof setInterval>
  constructor(config: Connection, callbacks: ProviderCallbacks, report: (status: string) => void) {
    this.callbacks = callbacks
    this.config = config
    this.ws = new StudioSocket(report)
  }
  start() {
    try {
      const cb = this.callbacks
      const both = !!this.config.hands
      const local = loopback.test(wsAddress(this.config.url).hostname)
      cb.status('loading', '正在連線到指定的追蹤來源，網頁不會另外開啟攝影機。')
      let last = -Infinity,
        reported = 0,
        period = 0,
        overdue = false,
        desktop = false
      this.ws.connect(
        this.config,
        'input',
        (packet) => {
          const data = readFrame(packet)
          if (data === undefined) return
          const batch = local ? desktopSample(packet, both) : undefined
          if (both && !batch?.hands) return
          const now = performance.now()
          if (Number.isFinite(last)) period = 0.25 * (now - last) + 0.75 * period
          desktop = !!batch
          overdue = false
          last = now
          cb.result(both ? { face: data, hands: batch?.hands } : { face: data }, now, {
            kind: 'external',
            delay: 0,
            start: last,
            width: 0,
            height: 0,
            detector: batch?.detector ?? data?.inferenceMs,
            sourceMs: batch?.sourceMs,
          })
        },
        cb.failure,
      )
      // Do not freeze the last received face when the phone loses tracking.
      this.interval = setInterval(() => {
        const now = performance.now()
        // Explicit tracking loss is applied immediately above. If rendering
        // stalls, let queued socket messages run before declaring silence.
        const silence = desktop ? Math.max(420, Math.min(850, 3 * period)) : 135
        if (this.ws.connected && now - last > silence && now - reported > 31) {
          if (!overdue && desktop) {
            overdue = true
            return
          }
          reported = now
          cb.result(both ? { face: null, hands: [] } : { face: null }, now)
        }
      }, 34)
    } catch (e) {
      this.callbacks.failure((e as Error).message)
    }
  }
  stop() {
    clearInterval(this.interval)
    this.ws.close()
  }
}

import { neutralDetails } from './face-detail.ts'
import { median } from '../steady.js'
import { native } from '../face-rig.js'
import { bounds, emptyPose, limit, vectors, type RestPose, type Values } from './types.ts'

const calibrationChannels = [...native, ...vectors, 'irisLeftX', 'irisLeftY', 'irisRightX', 'irisRightY']
export const steps = [
  ['攝影機與光線', '正對柔和的光源，讓整張臉留在鏡頭裡。'],
  ['中性表情', '正視鏡頭，放鬆眉毛，嘴唇輕合。按下採樣後保持自然。'],
  ['頭部活動範圍', '慢慢左右轉頭，點頭，再將頭向兩側輕輕傾斜。'],
  ['雙眼開合', '自然眨眼，再輪流輕閉左眼與右眼。'],
  ['瞳孔與視線', '頭部保持正直，視線依序看向左、右、上、下。'],
  ['眉毛活動', '抬眉再皺眉，試著單獨抬起一側。'],
  ['下顎開合', '自然閉嘴後張嘴，輕輕左右移動下顎。'],
  ['微笑與複合嘴形', '微笑，收回嘴角，再做「嗚」和「喔」的口型。'],
  ['模型對應', '核對可動的眼、眉、嘴和骨骼。缺少的形態可在「映射」另行指定。'],
  ['儲存個人設定', '僅儲存中性值、有效幅度與設定。影像及臉部特徵點不寫入設定檔。'],
] as const
const channelForStep = [
  /^$/,
  /.*/,
  /^head(?:Pitch|Yaw|Roll)$/,
  /^eye(?:Blink|Wide|Squint)/,
  /^eyeLook|^iris/,
  /^brow/,
  /^jaw|^mouthClose/,
  /^mouth(?!Close)|^cheek|^nose/,
]
const signed = (k: string) => k.startsWith('head') || k.startsWith('iris')
function neutral(frames: Values[]) {
  const values: Values = {}
  for (const k of calibrationChannels) {
    const v = frames.map((f) => f[k]).filter(Number.isFinite)
    if (v.length) values[k] = median(v)
  }
  neutralDetails(frames, values)
  return values
}

// Capture explicitly bounded windows of scalar observations. Never persist
// the individual frames, face mesh, transforms, voice or camera data.
export class CalibrationManager {
  rest: RestPose
  step = 0
  active = false
  skipped = new Set<number>()
  private window: Values[] = []
  private start = 0
  private baseline: Values[] = []
  constructor(rest: RestPose = emptyPose()) {
    this.rest = rest
  }
  clear() {
    this.active = false
    this.window = []
    this.baseline = []
  }
  observe(raw: Values | null, now: number, quality: number) {
    if (!raw || quality < 0.42) {
      this.baseline = []
      return
    }
    this.baseline.push(raw)
    if (this.baseline.length > 12) this.baseline.shift()
    if (this.active && this.window.length < 360 && now - this.start < 12000) this.window.push(raw)
  }
  get ready() {
    return this.baseline.length >= 6
  }
  get count() {
    return this.window.length
  }
  get duration() {
    return this.step === 1 ? 1500 : 5000
  }
  elapsed(time: number) {
    return time - this.start
  }
  quick() {
    if (!this.ready) return false
    this.rest.neutral = neutral(this.baseline)
    return true
  }
  startStep(step: number, now: number) {
    if (step < 1 || step > 7) throw Error('這一步不需要取樣')
    this.step = step
    this.active = true
    this.start = now
    this.window = []
  }
  cancel() {
    this.active = false
    this.window = []
  }
  finish() {
    const observed = this.window
    this.cancel()
    if (observed.length < 6) return { count: 0, message: '有效影格少於 6 張，請保持入鏡再試。' }
    if (this.step === 1) {
      const rest = neutral(observed)
      if (Math.abs(rest.headYaw) > 22 || Math.abs(rest.headPitch) > 24 || Math.abs(rest.headRoll) > 18)
        return { count: 0, message: '請正視鏡頭，回到自然角度後再試。' }
      if ((rest.eyeBlinkLeft || 0) > 0.74 || (rest.eyeBlinkRight || 0) > 0.74 || (rest.jawOpen || 0) > 0.55)
        return { count: 0, message: '請張開雙眼、自然合唇後再試。' }
      this.rest.neutral = rest
      this.rest.ranges = {}
      return { count: Object.keys(rest).length, message: '已記錄中性表情與位置。' }
    }
    const candidates = calibrationChannels.filter((k) => channelForStep[this.step]?.test(k))
    let count = 0
    for (const k of candidates) {
      const values = observed
        .map((frame) => frame[k] - (this.rest.neutral[k] || 0))
        .filter(Number.isFinite)
        .sort((a, b) => a - b)
      if (values.length < 6) continue
      const i = vectors.findIndex((t) => t === k)
      const minSpan = i >= 0 ? bounds[i] * 0.19 : 0.12
      const n = Math.floor(values.length * 0.04)
      const positive = values[values.length - 1 - n]
      const negative = -values[n]
      if (positive >= minSpan) {
        this.rest.ranges[k] = positive
        count++
      }
      if (signed(k) && negative >= minSpan) {
        this.rest.ranges[k + 'Minus'] = negative
        count++
      }
    }
    return {
      count,
      message: count
        ? '已量到 ' + count + ' 個有效方向，其餘沿用原設定。'
        : '沒有量到明顯變化，可以重試或略過。',
    }
  }
  relative(k: string, value: number, base: number, dynamic: number) {
    const delta = value - base
    const span = this.rest.ranges[k + (delta < 0 ? 'Minus' : '')]
    const i = vectors.findIndex((n) => n === k)
    if (i >= 0) {
      // Keep calibrated turns within anatomical limits without exaggerating
      // restricted ranges. Positions use real relative camera units in cm.
      const scale = span && i < 3 ? limit((0.82 * bounds[i]) / span, 0.65, 1.8) : 1
      return limit(delta * scale, -bounds[i], bounds[i])
    }
    const width = span ? Math.max(dynamic * 0.28, span * 1.06) : dynamic
    return limit(delta / Math.max(0.08, width), signed(k) ? -1 : 0, 1)
  }
}

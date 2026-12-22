import { limit, safe, vowels, type Values, type Vowels } from './types.ts'
export type Cue = { start: number; end: number; vowel: Vowels; weight: number }
const names: Record<string, Vowels> = {
  a: 'aa',
  i: 'ih',
  u: 'ou',
  e: 'ee',
  o: 'oh',
  aa: 'aa',
  ih: 'ih',
  ou: 'ou',
  ee: 'ee',
  oh: 'oh',
}
export function parseCues(text: string): Cue[] {
  const record = JSON.parse(text)
  const cues = Array.isArray(record) ? record : record?.visemes
  if (!Array.isArray(cues) || !cues.length || cues.length > 40000) throw Error('找不到可用的嘴型時間軸')
  let previous = -1
  return cues.map((entry, i) => {
    const { start, end, vowel, weight = 1 } = entry || {}
    const key = String(vowel).toLowerCase()
    if (
      !safe(start) ||
      !safe(end) ||
      start < previous ||
      start < 0 ||
      end <= start ||
      end > 86400 ||
      !safe(weight) ||
      !Object.hasOwn(names, key)
    )
      throw Error('第 ' + (i + 1) + ' 個口型標記無效，請檢查秒數、順序與母音')
    previous = start
    return { start, end, vowel: names[key], weight: limit(weight) }
  })
}
export function mouthValues(controls: Values): Values {
  const v: Values = { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 }
  let energy = 0
  for (const k of vowels) energy += limit(controls[k] || 0)
  for (const k of vowels) v[k] = limit(controls[k] || 0) / Math.max(1, energy)
  v.jawOpen = limit(v.aa + 0.19 * v.ih + 0.28 * v.ou + 0.48 * v.ee + 0.71 * v.oh)
  v.mouthPucker = limit(v.ou * 0.91 + v.oh * 0.31)
  v.mouthFunnel = limit(v.oh * 0.64 + v.ou * 0.24)
  v.mouthClose = 0
  v.mouthStretchLeft = v.mouthStretchRight = limit(0.78 * v.ih + 0.53 * v.ee)
  return v
}

export function atTime(cues: Cue[], t: number): Values {
  let low = 0,
    high = cues.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (cues[mid].start < t + 0.046) low = mid + 1
    else high = mid
  }
  const out: Values = {}
  for (let i = Math.max(0, low - 12); i < low; i++) {
    const { start, end, vowel, weight } = cues[i]
    if (t > end + 0.063) continue
    out[vowel] = Math.max(
      out[vowel] || 0,
      weight * limit(Math.min((t - start + 0.045) / 0.045, (end - t + 0.062) / 0.062)),
    )
  }
  return mouthValues(out)
}

export class LipSyncEngine {
  audio: HTMLAudioElement
  private url = ''
  private context?: AudioContext
  private meter?: AnalyserNode
  private fft = new Float32Array(512)
  private wave = new Float32Array(1024)
  private smooth: Values = {}
  private last = 0
  cues: Cue[] = []
  constructor(audio: HTMLAudioElement) {
    this.audio = audio
  }
  load(blob: File) {
    this.release()
    this.url = URL.createObjectURL(blob)
    this.audio.src = this.url
    this.audio.load()
  }
  get active() {
    return !!this.url && !this.audio.paused && !this.audio.ended && !this.audio.seeking
  }
  async play() {
    if (!this.url) throw Error('請先選取本機語音檔')
    if (!this.context) {
      const ctx = (this.context = new AudioContext())
      const meter = (this.meter = ctx.createAnalyser())
      meter.fftSize = 1024
      meter.smoothingTimeConstant = 0.27
      const input = ctx.createMediaElementSource(this.audio)
      input.connect(meter)
      meter.connect(ctx.destination)
    }
    await this.context.resume()
    await this.audio.play()
  }
  pause() {
    this.audio.pause()
    this.last = 0
    this.smooth = {}
  }
  sample(now: number): Values | undefined {
    if (!this.active || !this.meter || !this.context) return
    if (this.cues.length) return atTime(this.cues, this.audio.currentTime)
    // Local, approximate spectral articulation. Use aligned TTS visemes
    // instead whenever supplied. No speech recognition or microphone.
    const meter = this.meter
    const dt = limit(now - this.last, 1, 140)
    this.last = now
    meter.getFloatTimeDomainData(this.wave)
    meter.getFloatFrequencyData(this.fft)
    const rms = Math.sqrt(this.wave.reduce((s, v) => s + v * v, 0) / this.wave.length)
    const env = limit((rms - 0.008) * 7.8) ** 0.68
    const size = this.context.sampleRate / meter.fftSize
    function energy(fft: Float32Array, lo: number, hi: number) {
      let m = 0
      for (let i = Math.max(1, Math.round(lo / size)); i < Math.min(fft.length, Math.round(hi / size)); i++)
        m += 10 ** (fft[i] / 20)
      return m
    }
    const l = energy(this.fft, 210, 450),
      m = energy(this.fft, 450, 900)
    const r = energy(this.fft, 900, 1450),
      f = energy(this.fft, 1600, 3100)
    const sum = l + m + r + f + 1e-8
    const front = limit((f * 2.3) / sum),
      open = limit((m * 1.7) / sum)
    const round = limit(((l + r * 0.42) / sum) * 1.25)
    const levels: Values = {
      aa: (1 - front) * open * (1 - round * 0.6),
      ih: front * (1 - open),
      ee: front * open,
      ou: (1 - front) * (1 - open) * round,
      oh: (1 - front) * (1 - open * 0.68) * limit((r * 2) / sum),
    }
    const weight = Object.values(levels).reduce((a, b) => a + b, 0) || 1
    for (const key of vowels) {
      const goal = (env * levels[key]) / weight,
        prev = this.smooth[key] || 0
      this.smooth[key] = prev + (goal - prev) * (1 - Math.exp(-dt / (goal > prev ? 27 : 50)))
    }
    return mouthValues(this.smooth)
  }
  release() {
    this.pause()
    if (this.url) URL.revokeObjectURL(this.url)
    this.url = ''
    this.audio.removeAttribute('src')
    this.audio.load()
    this.cues = []
    this.context?.suspend().catch(() => {})
  }
}

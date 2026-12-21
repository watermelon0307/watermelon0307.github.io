import { limit, type Measurement } from './types.ts'
type Frame = { time: number; input: number; output: number }
type Timing = { time: number; ms: number }
type Count = { time: number; kind: string; ms: number; detector?: number }
function summarize(samples: number[]) {
  if (samples.length === 0) return null
  const sorted = [...samples].sort((a, b) => a - b)
  const quantile = (p: number) => Number(sorted[Math.ceil(p * sorted.length) - 1].toFixed(2))
  return { count: sorted.length, median: quantile(0.5), p95: quantile(0.95) }
}
function frequency(times: number[]) {
  if (times.length < 2 || times.at(-1)! <= times[0]) return null
  return Number((((times.length - 1) * 1000) / (times.at(-1)! - times[0])).toFixed(2))
}
// Measurements alone, with no facial coordinates, coefficients, video, file
// names or device IDs. The report uses only the most recent 30 seconds.
export class PerformanceHistory {
  private frames: number[] = []
  private samples: Count[] = []
  private submissions: Timing[] = []
  private trim(now: number) {
    const oldest = now - 30000
    while (this.frames.length > 9000 || this.frames[0] < oldest) this.frames.shift()
    while (this.samples.length > 12000 || this.samples[0]?.time < oldest) this.samples.shift()
    while (this.submissions.length > 6000 || this.submissions[0]?.time < oldest) this.submissions.shift()
  }
  render(time: number, ms?: number) {
    this.frames.push(time)
    if (ms != null) this.submissions.push({ time, ms })
    this.trim(time)
  }
  observe(measure: Measurement, time: number) {
    this.samples.push({ time, ms: measure.delay, kind: measure.kind, detector: measure.detector })
    this.trim(time)
  }
  clear() {
    this.frames = []
    this.samples = []
    this.submissions = []
  }
  report(now: number) {
    this.trim(now)
    const channels = [...new Set(this.samples.map((s) => s.kind))].map((kind) => {
      const group = this.samples.filter((s) => s.kind === kind)
      return {
        kind,
        results: group.length,
        fps: frequency(group.map((s) => s.time)),
        processingMs: kind === 'external' ? null : summarize(group.map((s) => s.ms)),
        inferenceMs: summarize(group.flatMap((s) => (s.detector == null ? [] : [s.detector]))),
      }
    })
    return {
      version: 1,
      windowMs: Math.round(now - Math.min(this.frames[0] ?? now, this.samples[0]?.time ?? now)),
      renders: this.frames.length,
      renderFps: frequency(this.frames),
      channels,
      faceDispatchToRenderMs: summarize(this.submissions.map((s) => s.ms)),
    }
  }
}
const rate = (times: number[], now: number) =>
  times.length > 1 && now - times[times.length - 1] < 2200
    ? ((times.length - 1) * 1000) / Math.max(1, times[times.length - 1] - times[0])
    : null
const trim = (times: number[], time: number) => {
  times.push(time)
  while (times.length > 2 && time - times[0] > 1900) times.shift()
}
export class PerformanceMonitor {
  history = new PerformanceHistory()
  private renders: number[] = []
  private source: number[] = []
  private delay: { time: number; ms: number }[] = []
  private pending?: number
  private points: Frame[] = []
  private latest = 0
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D | null
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
  }
  render(time: number) {
    trim(this.renders, time)
    this.history.render(time, this.pending == null ? undefined : Math.max(0, time - this.pending))
    if (this.pending !== undefined) {
      this.delay.push({ time, ms: Math.max(0, time - this.pending) })
      this.pending = undefined
      while (this.delay.length > 180 || time - this.delay[0].time > 2000) this.delay.shift()
    }
  }
  observe(measure: Measurement, now: number) {
    this.history.observe(measure, now)
    if (!['face', 'main', 'external'].includes(measure.kind)) return
    this.latest = now
    trim(this.source, now)
    this.pending = measure.kind !== 'external' ? measure.start : undefined
  }
  trace(time: number, input: number, output: number) {
    this.points.push({ time, input, output })
    while (this.points.length > 540 || (this.points.length && time - this.points[0].time > 5500))
      this.points.shift()
  }
  stats(now: number) {
    const render = rate(this.renders, now)
    const tracked = rate(this.source, now)
    const samples = this.delay.filter((s) => now - s.time <= 2000)
    const latency =
      samples.length && now - this.latest < 2200
        ? Math.round(samples.reduce((a, b) => a + b.ms, 0) / samples.length)
        : null
    return { render, tracked, latency }
  }
  wipe() {
    this.points = []
    this.draw(performance.now(), 0, 1)
  }
  stop() {
    this.source = []
    this.delay = []
    this.latest = 0
    this.pending = undefined
    this.wipe()
  }
  reset() {
    this.history.clear()
    this.renders = []
    this.stop()
  }
  draw(now: number, lo: number, hi: number) {
    const canvas = this.canvas,
      ctx = this.ctx
    if (!ctx || !canvas.clientWidth || !canvas.clientHeight) return
    const scale = Math.min(2, devicePixelRatio || 1)
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
      canvas.width = Math.round(w * scale)
      canvas.height = Math.round(h * scale)
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const css = getComputedStyle(canvas)
    ctx.strokeStyle = css.getPropertyValue('--border')
    ctx.lineWidth = 0.8
    ctx.beginPath()
    for (let i = 0; i <= 8; i++) {
      ctx.moveTo((w * i) / 8, 1)
      ctx.lineTo((w * i) / 8, h)
    }
    for (let i = 0; i <= 2; i++) {
      ctx.moveTo(0, ((h - 1) * i) / 2 + 0.5)
      ctx.lineTo(w, ((h - 1) * i) / 2 + 0.5)
    }
    ctx.stroke()
    for (const key of ['input', 'output'] as const) {
      ctx.lineWidth = key === 'input' ? 2.7 : 1.5
      ctx.strokeStyle = css.getPropertyValue(key === 'input' ? '--teal' : '--accent')
      ctx.beginPath()
      let prev = -Infinity
      for (const f of this.points) {
        const x = w * (1 - (now - f.time) / 5000)
        const y = (h - 5) * (1 - limit((f[key] - lo) / (hi - lo))) + 2.5
        if (f.time - prev > 1100) {
          ctx.moveTo(x, y)
          ctx.lineTo(x + 1, y)
        } else ctx.lineTo(x, y)
        if (f.time - prev > 275) ((ctx.fillStyle = ctx.strokeStyle), ctx.fillRect(x - 1.5, y - 1.5, 3, 3))
        prev = f.time
      }
      ctx.stroke()
    }
  }
}

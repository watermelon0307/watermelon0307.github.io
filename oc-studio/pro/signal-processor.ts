import { measureDetails, fuseDetails } from './face-detail.ts'
import { stabilizer } from '../steady.js'
import { native, orientation } from '../face-rig.js'
import {
  bounds,
  directions,
  limit,
  norm,
  safe,
  vectors,
  zero,
  type FaceObservation,
  type Values,
  type Vec3,
} from './types.ts'
import type { CalibrationManager } from './calibration.ts'

const opposite = (k: string) =>
  k.endsWith('Left') ? k.slice(0, -4) + 'Right' : k.endsWith('Right') ? k.slice(0, -5) + 'Left' : k
const lanes = [
  { test: /^eyeBlink/, speed: 5.4, smooth: 0.47 },
  { test: /^eyeLook|^iris/, speed: 1.25, smooth: 1.14 },
  { test: /^brow/, speed: 1.58, smooth: 1.03 },
  { test: /^jawOpen/, speed: 3.08, smooth: 0.79 },
  { test: /^mouth|^jaw|^tongue/, speed: 2.38, smooth: 0.91 },
  { test: /^head[XYZ]$/, speed: 0.051, smooth: 1.17 },
  { test: /^head/, speed: 0.031, smooth: 0.94 },
  { test: /.+/, speed: 1.65, smooth: 1 },
]
const channels = [...native, ...vectors]
const strategies = new Map(channels.map((k) => [k, lanes.find((l) => l.test.test(k))!]))

export function validFace(data: FaceObservation | null | undefined): data is FaceObservation {
  if (!data || !data.scores || (data.quality !== undefined && (!safe(data.quality) || data.quality < 0.28)))
    return false
  if (data.frame && (data.frame.length !== 2 || !data.frame.every((n) => safe(n) && n > 0))) return false
  if (data.landmarks && (data.landmarks.length !== 478 * 3 || !data.landmarks.every(Number.isFinite)))
    return false
  for (const v of [data.rotation, data.angles, data.position, data.matrix])
    if (v && !v.every(Number.isFinite)) return false
  return true
}

export class SignalProcessor {
  private filter = stabilizer()
  private origin?: Vec3
  private tracked = new Map<number, Vec3>()
  private mirrored?: boolean
  private seen = -Infinity
  private prev = 0
  private captured: Values = {}
  private returning = 0
  reset() {
    this.filter.clear()
    this.tracked.clear()
    this.origin = undefined
    this.seen = -Infinity
    this.prev = 0
    this.captured = {}
    this.returning = 0
  }
  private measure(data: FaceObservation, now: number, stability: number): Values {
    const raw: Values = {}
    for (const k of native) if (safe(data.scores[k])) raw[k] = limit(data.scores[k])
    const rotation = data.rotation ?? (data.matrix ? [0, 1, 2, 6, 10].map((i) => data.matrix![i]) : undefined)
    const angles = data.angles ?? orientation(rotation)
    const pts = data.landmarks
    const [w, h] = data.frame ?? [1, 1]
    this.tracked.clear()
    const point = (n: number): Vec3 => {
      let v = this.tracked.get(n)
      if (!v) {
        const xyz = [pts![n * 3], (pts![n * 3 + 1] * h) / w, pts![n * 3 + 2]]
        v = this.filter.vector('pt' + n, xyz, now, stability * 0.65, 12) as Vec3
        this.tracked.set(n, v)
      }
      return v
    }
    let pos = data.position
    if (pts) {
      measureDetails(pts, h / w, raw)
      const eyes: Vec3[] = []
      for (const side of directions) {
        const left = side === 'Left'
        const a = point(left ? 362 : 33),
          b = point(left ? 263 : 133),
          p = point(left ? 473 : 468)
        const x = (a[0] + b[0]) * 0.5,
          y = (a[1] + b[1]) * 0.5
        eyes.push([x, y, (a[2] + b[2]) * 0.5])
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          mag2 = Math.max(1e-7, dx * dx + dy * dy)
        raw['iris' + side + 'X'] = norm((4.7 * ((p[0] - x) * dx + (p[1] - y) * dy)) / mag2)
        raw['iris' + side + 'Y'] = norm((6.8 * ((p[0] - x) * dy - (p[1] - y) * dx)) / mag2)
      }
      const [l, r] = eyes
      // Approximate relative translation in camera space. Correct eye span
      // for foreshortening. Never treat a moving ROI origin as head movement.
      const span =
        Math.hypot(l[0] - r[0], l[1] - r[1]) / Math.max(0.55, Math.cos((angles[1] * Math.PI) / 180))
      const scale = 6.3 / Math.max(0.012, span)
      if (!pos)
        pos = [((l[0] + r[0]) / 2 - 0.5) * scale, ((h / w) * 0.5 - (l[1] + r[1]) / 2) * scale, -0.9 * scale]
    }
    if (!pos && data.matrix) pos = [data.matrix[12], data.matrix[13], data.matrix[14]]
    pos ??= zero()
    for (let i = 0; i < 3; i++) {
      raw[vectors[i]] = limit(angles[i], -180, 180)
      raw[vectors[i + 3]] = limit(pos[i], -1000, 1000)
    }
    this.origin ??= [raw.headX, raw.headY, raw.headZ]
    return raw
  }
  process(
    data: FaceObservation | null,
    now: number,
    mirror: boolean,
    gain: number,
    stability: number,
    calibration: CalibrationManager,
    detail = 0.7,
  ) {
    if (this.mirrored !== mirror) {
      this.reset()
      this.mirrored = mirror
    }
    const dt = this.prev ? limit(now - this.prev, 1, 180) : 16
    this.prev = now
    const gap = now - this.seen
    const found = validFace(data)
    if (found && gap > 380) {
      if (this.seen !== -Infinity) this.returning = now
      this.filter.clear()
    }
    const raw = found ? this.measure(data, now, stability) : null
    calibration.observe(raw, now, found ? (data.quality ?? 1) : 0)
    const rest = calibration.rest.neutral
    const v: Values = {}
    if (raw) {
      this.seen = now
      for (const key of native) {
        const from = mirror ? opposite(key) : key
        const blink = key.startsWith('eyeBlink')
        const floor =
          rest[from] ??
          (data?.source && data.source !== 'camera' && data.source !== 'desktop'
            ? 0
            : blink
              ? 0.2
              : key === 'jawOpen'
                ? 0.038
                : 0.021)
        const x = calibration.relative(from, raw[from] || 0, floor, Math.max(0.17, 1 - floor))
        v[key] = limit(x * gain * (blink && !calibration.rest.ranges[from] ? 1.23 : 1))
      }
      if (data?.landmarks) fuseDetails(v, raw, rest, mirror, data.quality ?? 1, detail, gain)
      // Eye pose is independent per side. Project each iris on the eye's
      // own axes so a head roll doesn't become a change of gaze.
      for (const side of directions) {
        const source = mirror ? (side === 'Left' ? 'Right' : 'Left') : side
        const x = 'iris' + source + 'X',
          y = 'iris' + source + 'Y'
        if (!safe(raw[x]) || v['eyeBlink' + side] > 0.55) continue
        const sx =
          calibration.relative(x, raw[x], rest[x] ?? 0, 1) * (mirror ? -1 : 1) * (side === 'Left' ? 1 : -1)
        const sy = calibration.relative(y, raw[y], rest[y] ?? 0, 1)
        const weight = safe(rest[x]) ? 0.37 : 0.14
        for (const [k, n] of Object.entries({ Out: sx, In: -sx, Up: sy, Down: -sy })) {
          const key = 'eyeLook' + k + side
          v[key] = limit((1 - weight) * v[key] + weight * limit(n))
        }
      }
      for (let i = 0; i < 6; i++) {
        const key = vectors[i]
        const base = rest[key] ?? (i < 3 ? 0 : this.origin![i - 3])
        const delta = calibration.relative(key, raw[key], base, bounds[i])
        v[key] = mirror && (i === 1 || i === 2 || i === 3) ? -delta : delta
      }
    }
    const filtered: Values = {}
    for (const key of channels) {
      const old = this.captured[key] ?? 0
      if (!found) {
        filtered[key] = gap < 155 ? old : old * Math.exp(-dt / (key.startsWith('head') ? 117 : 87))
      } else {
        const lane = strategies.get(key)!
        const target = this.filter.vector(
          key,
          [v[key] || 0],
          now,
          limit(stability * lane.smooth),
          lane.speed,
        )[0]
        const alpha = this.returning && now - this.returning < 190 ? 1 - Math.exp(-Math.min(dt, 28) / 53) : 1
        filtered[key] = old + (target - old) * alpha
      }
    }
    this.captured = { ...filtered }
    return { raw, filtered, found }
  }
}

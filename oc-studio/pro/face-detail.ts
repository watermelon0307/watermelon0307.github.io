import { directions, limit, safe, type Values, type Vec3 } from './types.ts'
import { median } from '../steady.js'

export const details = [
  'lipGap',
  ...directions.flatMap((side) => ['lidGap' + side, 'corner' + side, 'arch' + side]),
]
export const detailKeys = details.flatMap((k) => [k, 'noise' + k])
export function neutralDetails(frames: Values[], result: Values) {
  for (const k of details) {
    const samples = frames.map((p) => p[k]).filter(safe)
    if (samples.length < 6) continue
    const center = median(samples)
    result[k] = center
    // Median absolute deviation rejects a blink in a neutral window.
    result['noise' + k] = median(samples.map((x) => Math.abs(x - center))) * 1.4826
  }
}

// Measure in a head-local frame. MediaPipe z is in units of image width,
// not height. Subtract the local reference before smoothing to avoid false
// expressions from lag between distant landmarks during a fast turn.
export function measureDetails(pts: Float32Array, aspect: number, raw: Values) {
  const delta = (i: number, j: number): Vec3 => [
    pts[3 * i] - pts[3 * j],
    (pts[3 * i + 1] - pts[3 * j + 1]) * aspect,
    pts[3 * i + 2] - pts[3 * j + 2],
  ]
  const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5]
  const lateral = mid(delta(362, 133), delta(263, 33))
  const span = Math.hypot(...lateral)
  if (span < 0.025 || span > 0.75) return
  const down = delta(152, 10)
  const shear = (down[0] * lateral[0] + down[1] * lateral[1] + down[2] * lateral[2]) / (span * span)
  for (let i = 0; i < 3; i++) down[i] -= lateral[i] * shear
  const height = Math.hypot(...down)
  if (height < span * 1.22 || height > span * 5) return
  const vertical = (i: number, j: number) => {
    const v = delta(i, j)
    return (v[0] * down[0] + v[1] * down[1] + v[2] * down[2]) / (height * span)
  }
  const lips = median([vertical(14, 13), vertical(87, 82), vertical(317, 312)])
  if (lips >= -0.02 && lips < 0.85) raw.lipGap = Math.max(0, lips)
  for (const side of directions) {
    const left = side === 'Left'
    const a = left ? 362 : 33,
      b = left ? 263 : 133
    const width = Math.hypot(...delta(a, b)) / span
    if (width < 0.23 || width > 0.79) continue
    const lids = left
      ? [vertical(380, 385), vertical(374, 386), vertical(373, 387)]
      : [vertical(144, 160), vertical(145, 159), vertical(153, 158)]
    const opening = median(lids) / width
    if (opening >= -0.075 && opening < 0.72 && Math.max(...lids) - Math.min(...lids) < width * 0.21)
      raw['lidGap' + side] = Math.max(0, opening)
    const brow = left
      ? (vertical(a, 296) + vertical(b, 334)) * 0.5
      : (vertical(a, 105) + vertical(b, 66)) * 0.5
    if (brow > 0.035 && brow < 0.75) raw['arch' + side] = brow
    const corner = left ? 291 : 61
    const rise = (vertical(13, corner) + vertical(14, corner)) * 0.5
    if (Math.abs(rise) < 0.38) raw['corner' + side] = rise
  }
}

function change(k: string, raw: Values, rest: Values, scale: number, floor: number) {
  const delta = raw[k] - rest[k]
  const noise = limit(1.75 * (rest['noise' + k] || 0), floor, scale * 0.12)
  return Math.sign(delta) * limit((Math.abs(delta) - noise) / (scale - noise))
}

// The landmark measurements complement, but never replace, the network's
// coefficients. Skip unreliable views and providers without a full face mesh.
// One side must not suppress or duplicate the other under mirroring.
export function fuseDetails(
  output: Values,
  raw: Values,
  rest: Values,
  mirror: boolean,
  quality: number,
  detail: number,
  gain: number,
) {
  const weight =
    detail *
    limit((quality - 0.37) / 0.41) *
    limit((54 - Math.abs(raw.headYaw)) / 27) *
    limit((39 - Math.abs(raw.headPitch)) / 20)
  if (!(weight > 0)) return
  function blend(key: string, value: number, strength: number) {
    const current = output[key] || 0
    const observed = limit(value * gain)
    const k = strength * weight * (observed < current ? 0.55 : 1)
    output[key] = limit(current + (observed - current) * k)
  }
  if (safe(raw.lipGap)) {
    const opening = safe(rest.lipGap)
      ? change('lipGap', raw, rest, 0.49, 0.003)
      : limit((raw.lipGap - 0.018) / 0.49)
    blend('jawOpen', opening, 0.49)
  }
  for (const side of directions) {
    const src = mirror ? (side === 'Left' ? 'Right' : 'Left') : side
    const eye = 'lidGap' + src,
      brow = 'arch' + src,
      corner = 'corner' + src
    if (safe(raw[eye])) {
      if (rest[eye] > 0.1) {
        const close = change(eye, raw, rest, Math.max(0.09, rest[eye] * 0.91), 0.009)
        blend('eyeBlink' + side, -close, 0.69)
        blend('eyeWide' + side, close * 1.65, 0.32)
      } else if (output['eyeBlink' + side] > 0.04 || raw[eye] < 0.075)
        blend('eyeBlink' + side, limit((0.22 - raw[eye]) / 0.19), 0.4)
    }
    if (safe(raw[brow]) && safe(rest[brow])) {
      const lift = change(brow, raw, rest, 0.166, 0.003)
      blend('browOuterUp' + side, lift, 0.49)
      blend('browDown' + side, -lift, 0.39)
    }
    if (safe(raw[corner]) && safe(rest[corner])) {
      const lift = change(corner, raw, rest, 0.146, 0.0035)
      const closed = 1 - 0.76 * (output.jawOpen || 0)
      blend('mouthSmile' + side, lift, 0.51 * closed)
      blend('mouthFrown' + side, -lift, 0.39 * closed)
    }
  }
}

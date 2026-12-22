import { MathUtils, type Vector3 } from 'three'
import type { Rest } from './contact-shapes.ts'

const clamp = MathUtils.clamp
const caps = [88, 106, 76].map(MathUtils.degToRad)
type Digit = { lengths: number[]; root: Vector3; total: number; restSpread: number; stop: number }
export function bindFingerLimits(fingers: number[][], rest: Rest[], across: Vector3, forward: Vector3) {
  const digits = fingers.map(([a, b, c], i): Digit | undefined => {
    if (!i || !rest[a] || !rest[b] || !rest[c]) return
    const root = rest[a].p
    const direction = rest[b].p.clone().sub(root)
    const first = direction.length()
    const second = rest[b].p.distanceTo(rest[c].p)
    if (Math.min(first, second) < 1e-7) return
    const total = first + second * 1.76
    const restSpread = clamp(Math.atan2(direction.dot(across), direction.dot(forward)), -0.35, 0.35)
    return { root, lengths: [first, second, second * 0.76], total, restSpread, stop: 0.29 * total }
  })
  const gaps = digits.map((digit, i) => {
    const next = digits[i + 1]
    if (!digit || !next) return
    const spacing = digit.root.clone().sub(next.root).dot(across)
    if (spacing <= 0) return
    return Math.atan2(spacing * 0.37, Math.max(digit.total, next.total))
  })
  // Solve on a separate set of angles. Never edit a tracked frame, so
  // replay, a different gain, and undo all start from the same observation.
  return (input: number[][], gain: number, protect: boolean) => {
    const out = input.map((values, i) => {
      if (!i) return values
      const digit = digits[i]
      const neutral = digit?.restSpread ?? 0
      const curl = caps.map((cap, k) => clamp(values[k] * gain, 0, cap))
      if (protect && digit && curl[0] + curl[1] + curl[2] > Math.PI) {
        // Forward kinematics in the flexion plane. Back off only a deeply
        // curled fingertip that would fold through the palm.
        const clear = (factor: number) => {
          let a = 0,
            y = 0
          for (let k = 0; k < 3; k++) {
            a += curl[k] * factor
            y += digit.lengths[k] * Math.sin(a)
          }
          return y >= digit.stop
        }
        if (!clear(1)) {
          let lo = Math.PI / (curl[0] + curl[1] + curl[2]),
            hi = 1
          for (let n = 0; n < 8; n++) {
            const mid = (hi + lo) * 0.5
            if (clear(mid)) lo = mid
            else hi = mid
          }
          for (let k = 0; k < 3; k++) curl[k] *= lo
        }
      }
      return [...curl, neutral + clamp((values[3] - neutral) * gain, -0.53, 0.53)]
    })
    if (protect) {
      // Project neighboring base angles onto their measured spacing.
      // Parallel fingers and diverging V gestures are unaffected.
      for (let pass = 0; pass < 6; pass++) {
        let changed = false
        for (let i = 1; i < 4; i++) {
          const gap = gaps[i]
          if (gap == null) continue
          const overlap = out[i + 1][3] - out[i][3] - gap
          if (overlap <= 0.0002) continue
          out[i][3] += overlap * 0.5
          out[i + 1][3] -= overlap * 0.5
          changed = true
        }
        if (!changed) break
      }
    }
    return out
  }
}

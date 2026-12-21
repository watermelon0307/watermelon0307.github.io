import { Matrix4, Quaternion, Vector3 } from 'three'
import { limit } from '../../../oc-studio/pro/types.ts'
type Arm = { upper: number; lower: number; wrist: number; canReach: boolean; fingers: number[][] }
type Arms = Partial<Record<'left' | 'right', Arm>>
type BonePose = { q: Quaternion; local: Quaternion; p: Vector3 }
const vector = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const q = () => new Quaternion()
const minus = (a: Vector3, b: Vector3) => a.clone().sub(b)
const tau = 2 * Math.PI
const smooth = (n: number) => n * n * (3 - 2 * n)
function basis(u: Vector3, v: Vector3) {
  const y = v.clone().normalize(),
    z = u.clone().cross(y).normalize()
  if (z.lengthSq() < 0.99) return null
  const x = y.clone().cross(z).normalize()
  return q().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
}
function palmOffset(rig: Arm, rest: BonePose[]) {
  const knuckles = rig.fingers
    .slice(1)
    .map((ids) => rest[ids[0]]?.p)
    .filter(Boolean)
  if (knuckles.length < 2) return
  const hand = rest[rig.wrist]
  const across = minus(knuckles[0], knuckles[knuckles.length - 1])
  const center = knuckles.reduce((v, t) => v.add(t), vector()).multiplyScalar(1 / knuckles.length)
  return basis(across, center.sub(hand.p))?.invert().multiply(hand.q)
}

export const gestureNames = { relax: '放鬆待機', wave: '單手招呼', both: '雙手問候' }
// User-inserted animation clips. Pure forward kinematics at the model's actual
// segment lengths. No detector session or fabricated tracking observations.
export function gestureTake(rest: BonePose[], arms: Arms, kind: keyof typeof gestureNames) {
  if (!Object.hasOwn(gestureNames, kind)) throw Error('找不到這個預設動作')
  const steps = 120
  const times = Float32Array.from({ length: steps + 1 }, (_, i) => i / 30)
  const tracks = new Map<number, Float32Array>()
  for (const side of ['right', 'left'] as const) {
    const arm = arms[side]
    if (!arm?.canReach) continue
    const { upper, lower, wrist } = arm
    const A = rest[upper],
      B = rest[lower],
      C = rest[wrist]
    const axis1 = minus(B.p, A.p),
      axis2 = minus(C.p, B.p)
    if (Math.min(axis1.length(), axis2.length()) < 1e-6) continue
    axis1.normalize()
    axis2.normalize()
    const hand = palmOffset(arm, rest)
    const sign = side === 'left' ? 1 : -1
    const wave = kind === 'both' || (kind === 'wave' && (side === 'right' || !arms.right?.canReach))
    // Keep a little space for a wide coat, especially on stylized avatars.
    const ratio = Math.abs(A.p.x) / (A.p.distanceTo(B.p) + B.p.distanceTo(C.p))
    const width = limit(0.08 + 0.34 * ratio, 0.13, 0.46)
    const toLocal = (
      id: number,
      rotation: Quaternion,
      step: number,
      parentIndex?: number,
      parentRotation?: Quaternion,
    ) => {
      const b = rest[id]
      const parent = b.q.clone().multiply(b.local.clone().invert())
      if (parentRotation && parentIndex != null)
        parent.premultiply(parentRotation.clone().multiply(rest[parentIndex].q.clone().invert()))
      const value = parent.invert().multiply(rotation).normalize()
      let keys = tracks.get(id)
      if (!keys) {
        keys = new Float32Array((steps + 1) * 4)
        tracks.set(id, keys)
      }
      if (step && value.dot(q().fromArray(keys, (step - 1) * 4)) < 0)
        value.set(-value.x, -value.y, -value.z, -value.w)
      value.toArray(keys, step * 4)
    }
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const lift = wave ? smooth(limit(Math.min((t - 0.02) / 0.205, (0.97 - t) / 0.23))) : 0
      const breath = Math.sin(tau * t)
      const elbow = vector(sign * (width + 0.025 * breath), -1, -0.08)
        .lerp(vector(sign * 0.81, -0.51, 0.12), lift)
        .normalize()
      const sway = Math.sin(tau * (t - 0.19) * 3)
      const forearm = vector(sign * 0.058, -1, 0.27 + 0.042 * breath)
        .lerp(vector(sign * (0.21 + 0.18 * sway), 0.78, 0.51), lift)
        .normalize()
      const upperWorld = q().setFromUnitVectors(axis1, elbow).multiply(A.q)
      const lowerWorld = q().setFromUnitVectors(axis2, forearm).multiply(B.q)
      toLocal(upper, upperWorld, i)
      toLocal(lower, lowerWorld, i, upper, upperWorld)
      if (!hand) continue
      const low = basis(vector(0, 0, 1), vector(0, -1, 0.15))!
      const high = basis(
        vector(-sign, 0, 0),
        vector(sign * (0.09 + 0.37 * Math.sin(tau * (t - 0.204) * 3)), 0.98, 0.13),
      )!
      toLocal(wrist, low.slerp(high, lift).multiply(hand), i, lower, lowerWorld)
    }
  }
  if (!tracks.size) throw Error('模型需要相連的上臂、前臂與手腕骨骼')
  return {
    name: '預設 · ' + gestureNames[kind],
    times,
    rotations: [...tracks].map(([i, values]) => ({ i, values })),
    positions: [],
    weights: [],
  }
}

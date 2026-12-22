import { Object3D, Quaternion, Vector3 } from 'three'
import type { VRM } from '@pixiv/three-vrm'
import type { Mesh } from 'three'
import {
  makeVolumes,
  sampleSkin,
  tubeRadius,
  type Arm,
  type Joint,
  type Rest,
  type Roles,
  type Volume,
} from './contact-shapes.ts'

type Side = 'left' | 'right'
type Layout = Partial<Record<Side, Arm>>
type Tracked = { weight: number; visible: boolean }
type Frame = {
  at?: number
  hands?: Partial<Record<Side, Tracked>>
  body?: { tracks?: Record<string, Tracked> }
}
type Settings = { contact?: boolean; clearance?: number }
const vec = () => new Vector3()
const quat = () => new Quaternion()
const diff = (a: Vector3, b: Vector3) => a.clone().sub(b)
const tmp = vec(),
  normal = vec(),
  q = quat()
const sides: Side[] = ['left', 'right']
type Probe = {
  upper: number
  fore: number
  radius: number
  point: Vector3
  offset: Vector3
  joint?: Object3D
  tip?: Vector3
  palm: boolean
}
const at = (
  upper: number,
  fore: number,
  radius: number,
  joint?: Object3D,
  tip?: Vector3,
  palm = false,
): Probe => ({
  upper,
  fore,
  radius,
  joint,
  tip,
  palm,
  point: vec(),
  offset: vec(),
})

function setWorld(node: Object3D, target: Quaternion) {
  if (node.parent) target.premultiply(node.parent.getWorldQuaternion(q).invert())
  node.quaternion.copy(target).normalize()
}

// Variables are directions of the two fixed-length links. A probe moves by
// upper * delta(upperArm) + fore * delta(forearm). Resolve contacts in each
// link's tangent plane. The wrist stays in camera orientation, so the solver
// never opens a fist, rescales a bone or changes finger tracking to make room.
class Limb {
  readonly side: Side
  readonly length: number
  readonly shoulder: Object3D
  readonly elbow: Object3D
  readonly wrist: Object3D
  readonly probes: Probe[] = []
  readonly pair: Probe[] = []
  readonly origin = vec()
  private upper = vec()
  private fore = vec()
  private u0 = vec()
  private f0 = vec()
  private uLength = 0
  private fLength = 0
  private upperQ = quat()
  private foreQ = quat()
  private wristQ = quat()
  private hold = false
  private uShift = vec()
  private fShift = vec()
  private push = vec()
  private bestU = vec()
  private bestF = vec()
  private conflict?: Probe
  private depth = 0
  private best = Infinity
  private weight = 0
  private lastTime = -Infinity
  private lastU = vec()
  private lastF = vec()
  private lastU0 = vec()
  private lastF0 = vec()
  readonly palm = vec()
  reset() {
    this.lastTime = -Infinity
  }
  constructor(side: Side, arm: Arm, joints: Joint[], rest: Rest[], samples: Vector3[][]) {
    this.side = side
    const { upper, lower, wrist, fingers } = arm
    this.shoulder = joints[upper].node
    this.elbow = joints[lower].node
    this.wrist = joints[wrist].node
    const humerus = diff(rest[lower].p, rest[upper].p)
    const forearm = diff(rest[wrist].p, rest[lower].p)
    const size = (this.length = humerus.length() + forearm.length())
    const radius = tubeRadius(samples[lower], forearm, size, 0.066)
    const elbow = tubeRadius(samples[upper], humerus, size, 0.078)
    this.probes.push(at(0.72, 0, elbow * 0.87), at(1, 0, (elbow + radius) * 0.5))
    for (const fraction of [0.25, 0.5, 0.75, 1])
      this.probes.push(at(1, fraction, radius * (1 - 0.1 * fraction)))
    const roots = fingers
      .slice(1)
      .map((f) => rest[f[0]]?.p)
      .filter(Boolean)
    const mean = roots.length
      ? roots
          .reduce((sum, p) => sum.add(p), vec())
          .divideScalar(roots.length)
          .sub(rest[wrist].p)
      : forearm.clone().setLength(size * 0.14)
    const palm = tubeRadius(samples[wrist], mean, size, 0.074)
    const center = mean.clone().multiplyScalar(0.61).applyQuaternion(rest[wrist].q.clone().invert())
    this.probes.push(at(1, 1, palm, this.wrist, center, true))
    if (!roots.length)
      this.probes.push(at(1, 1, palm * 0.69, this.wrist, center.clone().multiplyScalar(2.2), true))
    for (const finger of fingers)
      for (const [k, id] of finger.entries()) {
        if (!joints[id]) continue
        const next = rest[finger[k + 1]],
          prev = rest[finger[k - 1]]
        const axis = next ? diff(next.p, rest[id].p) : prev ? diff(rest[id].p, prev.p) : mean.clone()
        const r = tubeRadius(samples[id], axis, size, 0.023)
        const node = joints[id].node
        this.probes.push(at(1, 1, r, node, undefined, k === 0))
        if (!next) {
          // Distal joints usually have no explicit fingertip marker.
          const tip = axis
            .multiplyScalar(prev ? 0.79 : 0.37)
            .clampLength(0, size * 0.079)
            .applyQuaternion(rest[id].q.clone().invert())
          this.probes.push(at(1, 1, r * 1.1, node, tip))
        }
      }
    this.pair = this.probes.filter(
      (p) => p.palm || (!p.joint && p.upper === 1 && p.fore !== 0.25 && p.fore !== 0.75),
    )
  }
  start(frame: Frame, body: boolean, final: boolean) {
    const valid = (x?: Tracked) => (x && (!final || x.visible) ? x.weight : 0)
    const hand = valid(frame.hands?.[this.side])
    this.weight = body
      ? Math.min(
          valid(frame.body?.tracks?.[this.side + 'UpperArm']),
          valid(frame.body?.tracks?.[this.side + 'LowerArm']),
        )
      : hand
    if (!(this.weight > 0)) return false
    this.hold = hand > 0
    this.shoulder.updateWorldMatrix(true, true)
    this.shoulder.matrixWorld.decompose(this.origin, this.upperQ, tmp)
    this.elbow.matrixWorld.decompose(this.upper, this.foreQ, tmp)
    this.wrist.matrixWorld.decompose(this.fore, this.wristQ, tmp)
    for (const p of this.probes)
      if (p.joint) {
        p.offset.setFromMatrixPosition(p.joint.matrixWorld).sub(this.fore)
        if (p.tip) p.offset.add(tmp.copy(p.tip).applyQuaternion(p.joint.getWorldQuaternion(q)))
      }
    this.fore.sub(this.upper)
    this.upper.sub(this.origin)
    this.uLength = this.upper.length()
    this.fLength = this.fore.length()
    if (!(this.uLength > 1e-7 && this.fLength > 1e-7)) return false
    this.u0.copy(this.upper.normalize())
    this.f0.copy(this.fore.normalize())
    this.palm
      .copy(this.fore)
      .multiplyScalar(this.fLength)
      .addScaledVector(this.upper, this.uLength)
      .add(this.origin)
      .add(this.probes.find((p) => p.palm)!.offset)
    this.best = Infinity
    return true
  }
  check(shapes: Volume[], pad: number) {
    this.depth = 0
    this.conflict = undefined
    if (!this.hold) q.setFromUnitVectors(this.f0, this.fore)
    for (const p of this.probes) {
      const offset = !this.hold && p.joint ? tmp.copy(p.offset).applyQuaternion(q) : p.offset
      p.point
        .copy(this.origin)
        .addScaledVector(this.upper, this.uLength * p.upper)
        .addScaledVector(this.fore, this.fLength * p.fore)
        .add(offset)
      for (const shape of shapes) {
        const d = shape.contact(p.point, p.radius + pad, normal)
        if (d > this.depth) this.block(p, d, normal)
      }
    }
  }
  block(p: Probe, d: number, n: Vector3) {
    if (d <= this.depth) return
    this.depth = d
    this.conflict = p
    this.push.copy(n)
  }
  step() {
    if (this.depth < this.best) {
      this.best = this.depth
      this.bestU.copy(this.upper)
      this.bestF.copy(this.fore)
    }
    const p = this.conflict
    if (!p || this.depth < this.length * 0.00025) return false
    // Minimum squared change subject to the contact normal. The forearm is
    // freer than the shoulder. Near a straight-arm singularity bias the bend
    // slightly forward and out instead of choosing an arbitrary flip axis.
    const a = this.uShift.copy(this.push).addScaledVector(this.upper, -this.push.dot(this.upper))
    const b = this.fShift.copy(this.push).addScaledVector(this.fore, -this.push.dot(this.fore))
    const weight = 0.63
    let denominator = a.lengthSq() * weight * p.upper ** 2 + b.lengthSq() * p.fore ** 2
    if (denominator < 0.018) {
      a.set(this.side === 'left' ? 0.46 : -0.46, -0.42, 0.88)
      a.addScaledVector(this.upper, -a.dot(this.upper))
      denominator = 0.24
    }
    const amount = (this.depth * 1.025) / denominator
    this.upper
      .add(a.multiplyScalar((amount * weight * p.upper) / this.uLength).clampLength(0, 0.21))
      .normalize()
    this.fore.add(b.multiplyScalar((amount * p.fore) / this.fLength).clampLength(0, 0.24)).normalize()
    return true
  }
  finish(shapes: Volume[], pad: number, now?: number) {
    if (!Number.isFinite(this.best)) return false
    let u = this.bestU.lerp(this.u0, 1 - this.weight).normalize()
    let f = this.bestF.lerp(this.f0, 1 - this.weight).normalize()
    if (now != null) {
      // Rate-limit the *correction* when two nearly equal contact normals
      // exchange places. Fast real movements still pass straight through.
      const dt = now - this.lastTime
      if (dt >= 0 && dt < 200) {
        const travel =
          this.u0.distanceTo(this.lastU0) * this.uLength + this.f0.distanceTo(this.lastF0) * this.fLength
        const budget = travel * 1.35 + this.length * Math.min(0.115, dt * 0.00072)
        const step = u.distanceTo(this.lastU) * this.uLength + f.distanceTo(this.lastF) * this.fLength
        if (
          step > budget &&
          this.lastU.distanceToSquared(this.lastU0) +
            this.lastF.distanceToSquared(this.lastF0) +
            u.distanceToSquared(this.u0) +
            f.distanceToSquared(this.f0) >
            1e-10
        ) {
          u.lerp(this.lastU, 1 - budget / step).normalize()
          f.lerp(this.lastF, 1 - budget / step).normalize()
        }
      }
    }
    // A hand-to-hand separation can leave one fingertip on the far side
    // of the cheek. Finish against the body alone after temporal limiting,
    // giving the face priority when both sets of constraints cannot fit.
    if (
      this.weight >= 0.999 &&
      shapes.length &&
      u.distanceToSquared(this.u0) + f.distanceToSquared(this.f0) > 1e-12
    ) {
      this.upper.copy(u)
      this.fore.copy(f)
      this.best = Infinity
      for (let pass = 0; pass < 9; pass++) {
        this.check(shapes, pad)
        if (!this.step()) break
      }
      u = this.bestU
      f = this.bestF
    }
    if (now != null) {
      this.lastTime = now
      this.lastU.copy(u)
      this.lastF.copy(f)
      this.lastU0.copy(this.u0)
      this.lastF0.copy(this.f0)
    }
    if (u.distanceToSquared(this.u0) + f.distanceToSquared(this.f0) < 1e-12) return false
    setWorld(this.shoulder, this.upperQ.premultiply(quat().setFromUnitVectors(this.u0, u)))
    setWorld(this.elbow, this.foreQ.premultiply(quat().setFromUnitVectors(this.f0, f)))
    if (this.hold) setWorld(this.wrist, this.wristQ)
    return true
  }
}

function separate(a: Limb, b: Limb, pad: number, side: Vector3) {
  for (const left of a.pair)
    for (const right of b.pair) {
      const gap = left.radius + right.radius + pad
      const d = normal.subVectors(left.point, right.point).lengthSq()
      if (d >= gap * gap) continue
      const l = Math.sqrt(d)
      // Give crossing hands a stable passing direction even when the
      // camera places both wrists at exactly the same depth.
      normal.divideScalar(gap)
      const along = normal.dot(side)
      if (Math.abs(along) < 0.46) normal.addScaledVector(side, 0.46 - along)
      normal.normalize()
      const depth = (gap - l) * 0.52
      a.block(left, depth, normal)
      b.block(right, depth, normal.negate())
    }
}
export class ContactRig {
  private joints: Joint[]
  private rest: Rest[]
  readonly samples: Vector3[][]
  readonly state = { arms: 0, corrected: 0, volumes: 0 }
  constructor(joints: Joint[], rest: Rest[], meshes: Mesh[], vrm?: VRM) {
    this.joints = joints
    this.rest = rest
    this.samples = sampleSkin(joints, rest, meshes, vrm)
  }
  bind(layout: Layout | null, roles: Roles, settings: Settings = {}, arms = true, body = false) {
    this.clear()
    if (!arms || !layout) return
    const limbs = sides
      .flatMap((side) => {
        const arm = layout[side]
        return arm?.canReach ? [new Limb(side, arm, this.joints, this.rest, this.samples)] : []
      })
      .filter((l) => l.length > 1e-6)
    if (!limbs.length) return
    const length = limbs.reduce((s, l) => s + l.length, 0) / limbs.length
    const volumes = makeVolumes(this.joints, this.rest, this.samples, roles, length)
    this.state.arms = limbs.length
    this.state.volumes = volumes.length
    const passAxis = vec()
    let paired = false
    return {
      apply: (frame: Frame, final = false) => {
        this.state.corrected = 0
        const active = limbs.filter((arm) => {
          if (settings.contact !== false && arm.start(frame, body, final)) return true
          arm.reset()
          return false
        })
        if (active.length !== 2 || active[0].palm.distanceTo(active[1].palm) > length * 0.51) paired = false
        if (active.length === 2 && !paired) {
          const delta = tmp.subVectors(active[0].palm, active[1].palm)
          passAxis
            .set(
              0,
              delta.y + Math.sign(delta.y || 1) * length * 0.055,
              delta.z + Math.sign(delta.z || 1) * length * 0.034,
            )
            .normalize()
          paired = true
        }
        if (!active.length) return
        for (const shape of volumes) shape.update()
        const pad = length * (0.003 + 0.055 * (settings.clearance ?? 0.25))
        for (let pass = 0; pass <= 14; pass++) {
          for (const limb of active) limb.check(volumes, pad)
          if (active.length === 2) separate(active[0], active[1], pad, passAxis)
          let moved = false
          for (const limb of active) if (limb.step()) moved = true
          if (!moved) break
        }
        for (const arm of active) if (arm.finish(volumes, pad, frame.at)) this.state.corrected++
      },
    }
  }
  clear() {
    this.state.arms = this.state.volumes = this.state.corrected = 0
  }
}

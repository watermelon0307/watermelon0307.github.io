import { Matrix3, Object3D, Quaternion, Vector3 } from 'three'
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import type { Options, RigMap } from '../../../oc-studio/pro/types.ts'
import { accessory, type SecondaryContacts } from './secondary-contact.ts'
type Joint = { node: Object3D; name: string }
type Driver = { node: Object3D; last: Quaternion; speed: Vector3; tilt: Vector3 }
type Layer = { node: Object3D; original: Quaternion; after: Quaternion }
const x = new Vector3(1, 0, 0),
  z = new Vector3(0, 0, 1)
const q = () => new Quaternion()
const entry = ({ node }: Joint): Driver => ({
  node,
  last: node.parent?.getWorldQuaternion(q()) || q(),
  speed: new Vector3(),
  tilt: new Vector3(),
})
export class PhysicsController {
  private guard?: SecondaryContacts
  private boundWeights?: () => void
  private vrm?: VRM
  private joints: Joint[]
  private mapped: RigMap = {}
  private options?: Options
  private drivers: Driver[] = []
  private added: Layer[] = []
  private phase = 0
  private enabled = true
  private readonly springs: { node: Object3D; last: Quaternion }[] = []
  private displacement = new Vector3()
  private axes = new Matrix3()
  private positions: { node: Object3D; raw: Object3D; home: Vector3; rest: Vector3 }[] = []
  constructor(joints: Joint[], vrm?: VRM, boundWeights?: () => void, guard?: SecondaryContacts) {
    this.guard = guard
    this.boundWeights = boundWeights
    this.vrm = vrm
    this.joints = joints
    if (!vrm) {
      this.drivers = joints
        .filter((j) => accessory(j.node))
        .slice(0, 160)
        .map(entry)
    } else {
      for (const j of vrm.springBoneManager?.joints ?? [])
        this.springs.push({ node: j.bone, last: j.bone.quaternion.clone() })
      // three-vrm transfers translations on hips only. Also propagate
      // normalized head and jaw offsets to the original skinned joints.
      for (const { node, name } of joints) {
        if (name === 'hips') continue
        const raw = vrm.humanoid.getRawBoneNode(name as VRMHumanBoneName)
        if (raw) this.positions.push({ node, raw, home: node.position.clone(), rest: raw.position.clone() })
      }
    }
  }
  get info() {
    return {
      springs: this.vrm?.springBoneManager?.joints.size || 0,
      secondary: this.drivers.length,
      guarded: this.guard?.count || 0,
    }
  }
  configure(mapped: RigMap, settings?: Options) {
    this.beforeFrame()
    this.mapped = mapped
    this.options = settings
    this.drivers = this.drivers.map((d) => entry({ node: d.node, name: d.node.name }))
    if (!settings && !this.enabled) {
      this.vrm?.springBoneManager?.reset()
      this.enabled = true
    }
  }
  beforeFrame() {
    for (const { node, original, after } of this.added) {
      if (1 - Math.abs(node.quaternion.dot(after)) < 1e-8) node.quaternion.copy(original)
    }
    this.added = []
  }
  private add(node: Object3D, delta: Quaternion) {
    const original = node.quaternion.clone()
    node.quaternion.multiply(delta).normalize()
    this.added.push({ node, original, after: node.quaternion.clone() })
  }
  tick(dt: number, playing: boolean) {
    const opt = this.options
    if (!opt) return false
    this.phase = (this.phase + dt * 1.47) % (2 * Math.PI)
    const pulse = Math.sin(this.phase) + Math.sin(this.phase * 2) * 0.09
    const { head, chest, leftShoulder, rightShoulder } = this.mapped
    if (chest != null && opt.breath && !playing) {
      this.add(this.joints[chest].node, q().setFromAxisAngle(x, pulse * opt.breath * 0.024))
    }
    const roll = head != null ? this.joints[head].node.rotation.z : 0
    for (const [i, sign] of [
      [leftShoulder, 1],
      [rightShoulder, -1],
    ] as const) {
      if (i != null && opt.shoulders && !playing) {
        this.add(
          this.joints[i].node,
          q().setFromAxisAngle(z, (roll * 0.48 + sign * pulse * 0.04) * opt.shoulders),
        )
      }
    }
    if (opt.springs && opt.inertia > 0) {
      if (this.drivers.length) this.guard?.update(opt.contact, opt.clearance)
      for (const d of this.drivers) {
        const rotation = d.node.parent!.getWorldQuaternion(q())
        const delta = d.last.clone().invert().multiply(rotation)
        d.last.copy(rotation)
        const impulse = new Vector3(delta.x, delta.y, delta.z).multiplyScalar(delta.w < 0 ? 2 : -2)
        d.speed.addScaledVector(impulse.clampLength(0, 0.23), 9 * opt.inertia)
        // Semi-implicit damped springs with capped substeps and deflection.
        for (let t = 0; t < dt; t += 1 / 120) {
          const h = Math.min(1 / 120, dt - t)
          d.speed.addScaledVector(d.tilt, -60 * h).multiplyScalar(Math.exp(-9 * h))
          d.tilt.addScaledVector(d.speed, h).clampLength(0, 0.19)
        }
        const n = d.tilt.length()
        if (n > 1e-5 || (opt.contact && this.guard?.count)) {
          const turn = n > 1e-5 ? q().setFromAxisAngle(d.tilt.clone().normalize(), n) : q()
          this.guard?.constrain(d.node, turn)
          if (Math.abs(turn.w) < 1 - 1e-11) this.add(d.node, turn)
        }
      }
    }
    return !!(
      (opt.breath && chest != null) ||
      (opt.shoulders && (leftShoulder != null || rightShoulder != null)) ||
      (opt.springs && this.drivers.length)
    )
  }
  // The simulation keeps stepping while the character settles. Repainting
  // the scene is only necessary when the user could see a new spring pose.
  springsMoved() {
    let changed = false
    for (const { node, last } of this.springs) {
      if (1 - Math.abs(last.dot(node.quaternion)) > 1e-9) {
        last.copy(node.quaternion)
        changed = true
      }
    }
    return changed
  }
  updateVRM(dt: number) {
    const model = this.vrm
    if (!model) return
    model.humanoid.update()
    for (const { node, raw, home, rest } of this.positions) {
      if (node.position.equals(home) && raw.position.equals(rest)) continue
      // Transform a displacement, not a point. This also preserves scale
      // along each axis for nonuniform or mirrored import hierarchies.
      const d = this.displacement.copy(node.position).sub(home)
      if (node.parent) {
        node.parent.updateWorldMatrix(true, false)
        d.applyMatrix3(this.axes.setFromMatrix4(node.parent.matrixWorld))
      }
      if (raw.parent) {
        raw.parent.updateWorldMatrix(true, false)
        d.applyMatrix3(this.axes.setFromMatrix4(raw.parent.matrixWorld).invert())
      }
      raw.position.copy(rest).add(d)
    }
    model.lookAt?.update(dt)
    model.expressionManager?.update()
    this.boundWeights?.()
    model.nodeConstraintManager?.update()
    const active = this.options?.springs ?? true
    if (this.enabled !== active) model.springBoneManager?.reset()
    this.enabled = active
    if (active && dt > 0) {
      const n = Math.max(1, Math.ceil(dt * 60))
      const simulate = () => {
        for (let i = 0; i < n; i++) model.springBoneManager?.update(dt / n)
      }
      if (this.guard?.count && this.options?.contact) {
        this.guard.update(true, this.options.clearance)
        this.guard.simulate(simulate)
      } else simulate()
    }
    for (const material of model.materials ?? []) (material as { update?: (dt: number) => void }).update?.(dt)
  }
}

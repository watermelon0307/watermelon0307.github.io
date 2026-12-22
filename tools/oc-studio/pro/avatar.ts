import { Euler, MathUtils, Matrix3, Object3D, Quaternion, Vector3 } from 'three'
import type { VRM, VRMExpression } from '@pixiv/three-vrm'
import { activeRoles } from '../../../oc-studio/pro/rig.ts'
import {
  directions,
  limit,
  type BoneRole,
  type Options,
  type RigMap,
  type StageValues,
  type Values,
} from '../../../oc-studio/pro/types.ts'
type Joint = { node: Object3D; name: string }
type Shape = {
  name: string
  available?: boolean
  get: () => number
  set: (n: number) => void
  expression?: VRMExpression
}
type Link = string | undefined | null
type Frame = StageValues & {
  faceVisible?: boolean
  faceActive?: boolean
  manual?: boolean
  weights?: Values
  at?: number
}
type Snapshot = {
  node: Object3D
  rotation: Quaternion
  position: Vector3
  world: Quaternion
  filtered: Quaternion
}
const quat = () => new Quaternion()
const rad = MathUtils.degToRad
function snapshot(node: Object3D): Snapshot {
  return {
    node,
    rotation: node.quaternion.clone(),
    position: node.position.clone(),
    world: node.getWorldQuaternion(quat()),
    filtered: quat(),
  }
}
function attenuation(vrm?: VRM) {
  const out = { mouth: 1, blink: 1, lookAt: 1 }
  for (const e of vrm?.expressionManager?.expressions ?? []) {
    out.mouth -= e.overrideMouthAmount
    out.blink -= e.overrideBlinkAmount
    out.lookAt -= e.overrideLookAtAmount
  }
  return { mouth: limit(out.mouth), blink: limit(out.blink), lookAt: limit(out.lookAt) }
}
export class AvatarController {
  private bones: Partial<Record<BoneRole, Snapshot>> = {}
  private old: Map<number, number> = new Map()
  private used = new Set<number>()
  private links: Link[]
  private shapes: Shape[]
  private vrm?: VRM
  private options: Options
  private body: boolean
  private time = -1
  private hasApplied = false
  private axes = new Matrix3()
  private neckSpan = 0
  ids: number[] = []
  constructor(
    joints: Joint[],
    shapes: Shape[],
    links: Link[],
    roles: RigMap,
    options: Options,
    vrm: VRM | undefined,
    body: boolean,
  ) {
    this.vrm = vrm
    this.shapes = shapes
    this.body = body
    this.links = links
    this.options = options
    const active = activeRoles(links, roles)
    for (const key of ['head', 'neck', 'leftEye', 'rightEye', 'jaw'] as const) {
      const i = active[key]
      if (i == null || !joints[i]) continue
      this.ids.push(i)
      this.bones[key] = snapshot(joints[i].node)
    }
    const { neck, head } = this.bones
    if (head && neck) {
      this.neckSpan = head.node
        .getWorldPosition(new Vector3())
        .distanceTo(neck.node.getWorldPosition(new Vector3()))
    }
    shapes.forEach((shape, i) => {
      if (shape.available !== false) this.old.set(i, shape.get() || 0)
    })
  }
  private turn(role: BoneRole, q: Quaternion, amount: number, alpha: number, absolute = false) {
    const b = this.bones[role]
    if (!b) return
    const delta = quat().slerp(q, amount)
    b.filtered.slerp(delta, alpha).normalize()
    const parent = b.node.parent?.getWorldQuaternion(quat()) ?? quat()
    // Normalized VRM joints as well as arbitrary GLB bone axes must track
    // the camera's axes. Remove any torso rotation that was already applied.
    if (absolute) b.node.quaternion.copy(parent.invert()).multiply(b.filtered).multiply(b.world)
    else
      b.node.quaternion
        .copy(b.rotation)
        .multiply(b.world.clone().invert())
        .multiply(b.filtered)
        .multiply(b.world)
    b.node.quaternion.normalize()
  }
  private move(b: Snapshot, offset: Vector3) {
    const parent = b.node.parent
    if (parent) {
      parent.updateWorldMatrix(true, false)
      offset.applyMatrix3(this.axes.setFromMatrix4(parent.matrixWorld).invert())
    }
    b.node.position.copy(b.position).add(offset)
  }
  apply(frame: Frame, final = false) {
    if (!frame.faceActive || (final && !frame.faceVisible && !frame.manual)) {
      if (this.hasApplied) this.restore()
      return
    }
    const { values: v, weights = {} } = frame
    const now = frame.at ?? performance.now()
    const dt = this.time < 0 ? 60 : limit(now - this.time, 0, 150)
    const alpha =
      frame.manual || final || this.time < 0 ? 1 : 1 - Math.exp(-dt / (6 + this.options.stability * 27))
    this.time = now
    this.hasApplied = true
    const raw: [Shape, string, number][] = []
    this.shapes.forEach((shape, i) => {
      if (!this.old.has(i)) return
      const key = this.links[i]
      const explicit = Object.hasOwn(weights, i)
      if (!key && !explicit) {
        if (this.used.delete(i)) shape.set(this.old.get(i) ?? 0)
        return
      }
      const value = limit(explicit ? weights[i] : v[key!] || 0)
      this.used.add(i)
      if (shape.expression) shape.set(value)
      else raw.push([shape, key || '', value])
    })
    // three-vrm applies overrides to VRM presets. Unmanaged mesh morphs,
    // jaw and eye bones need the same multipliers exactly once.
    const gate = attenuation(this.vrm)
    for (const [shape, key, value] of raw) {
      const k = /blink/i.test(key)
        ? gate.blink
        : /look/i.test(key)
          ? gate.lookAt
          : /^(?:jaw|mouth|aa$|ih$|ou$|ee$|oh$)/i.test(key)
            ? gate.mouth
            : 1
      shape.set(value * k)
    }
    const { head, neck, jaw } = this.bones
    if (head) {
      const [x, y, z] = frame.angles.map(rad)
      const turn = quat().setFromEuler(new Euler(x, y, z, 'ZYX'))
      const amount = neck ? this.options.neck : 0
      if (neck) this.turn('neck', turn, amount, alpha)
      this.turn('head', turn, this.body ? 1 : 1 - amount, alpha, this.body)
      const shift = new Vector3(...(frame.position || [0, 0, 0])).multiplyScalar(
        this.options.translate * 0.0115,
      )
      // Monocular Z and Y can drift as the face approaches the camera.
      // Preserve fine translation, but avoid collapsing a short neck into
      // the collar or pulling the head away from the supporting skeleton.
      if (this.options.contact && this.neckSpan > 1e-5) {
        const range = this.neckSpan
        const cap = range * (shift.y < 0 ? 0.2 : 0.28)
        if (Math.abs(shift.y) > cap * 0.5)
          shift.y = Math.sign(shift.y) * cap * (1 - 0.5 * Math.exp(1 - (2 * Math.abs(shift.y)) / cap))
        shift.clampLength(0, 0.54 * range)
      }
      this.move(head, shift.clampLength(0, 0.13))
    }
    for (const side of directions) {
      const key = side === 'Left' ? 'leftEye' : 'rightEye'
      const u = v['gaze' + side + 'X'] ?? 0,
        d = v['gaze' + side + 'Y'] ?? 0
      const rot = quat().setFromEuler(new Euler(rad(-16 * d), rad(26 * u), 0, 'YXZ'))
      this.turn(key, rot, gate.lookAt, alpha)
    }
    if (jaw) {
      const open = this.links.includes('jawOpen') || this.links.includes('aa') ? 0 : v.jawOpen || 0
      const side =
        (this.links.includes('jawLeft') ? 0 : v.jawLeft || 0) -
        (this.links.includes('jawRight') ? 0 : v.jawRight || 0)
      const z = this.links.includes('jawForward') ? 0 : v.jawForward || 0
      const amount = this.options.jaw * gate.mouth
      const rot = quat().setFromEuler(new Euler(rad(24 * open), rad(6 * side), 0))
      this.turn('jaw', rot, amount, alpha)
      this.move(
        jaw,
        new Vector3(0.007 * side, -0.0025 * open, 0.008 * z)
          .applyQuaternion(head?.filtered ?? quat())
          .multiplyScalar(amount),
      )
    }
  }
  get retained() {
    return this.hasApplied ? this.ids : []
  }
  restore() {
    for (const i of this.used) this.shapes[i].set(this.old.get(i) ?? 0)
    this.used.clear()
    for (const b of Object.values(this.bones)) {
      b.node.quaternion.copy(b.rotation)
      b.node.position.copy(b.position)
      b.filtered.identity()
    }
    this.hasApplied = false
    this.time = -1
  }
}

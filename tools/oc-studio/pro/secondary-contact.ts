import { Matrix4, Object3D, Quaternion, Vector3 } from 'three'
import {
  VRMSpringBoneCollider,
  type VRM,
  type VRMSpringBoneColliderGroup,
  type VRMSpringBoneJoint,
} from '@pixiv/three-vrm'
import { matchHands } from '../../../oc-studio/hand-rig.js'
import { matchBody } from '../../../oc-studio/body-rig.js'
import { scanRoles } from '../../../oc-studio/pro/rig.ts'
import { makeVolumes, tubeRadius, type Joint, type Rest, type Volume } from './contact-shapes.ts'

const vec = () => new Vector3()
const point = vec(),
  normal = vec(),
  delta = vec(),
  target = vec()
const rotation = new Quaternion(),
  matrix = new Matrix4()
const secondary =
  /hair|bang|ponytail|skirt|earring|ribbon|sleeve|cape|coat|dress|髮|发|髪|耳環|耳飾|裙|衣襬|緞帶|マント|リボン|スカート|前髪|後髪|ポニー/i
export const accessory = (node: Object3D) =>
  !!node.parent && secondary.test(node.name) && !/root|base|end|末端/i.test(node.name)

class Capsule {
  start = vec()
  axis = vec()
  scale = 0
  a: Object3D
  b: Object3D
  radius: number
  constructor(a: Object3D, b: Object3D, radius: number) {
    this.a = a
    this.b = b
    this.radius = radius
    this.update()
  }
  update() {
    this.a.getWorldPosition(this.start)
    this.b.getWorldPosition(this.axis).sub(this.start)
    this.scale = 1 / Math.max(1e-12, this.axis.lengthSq())
  }
  contact(p: Vector3, radius: number, n: Vector3, extent = 1) {
    n.subVectors(p, this.start)
    n.addScaledVector(this.axis, -Math.max(0, Math.min(1, n.dot(this.axis) * this.scale)))
    const d = n.length()
    if (d > 1e-7) n.divideScalar(d)
    else n.set(0, 0, 1)
    return Math.max(0, this.radius * extent + radius - d)
  }
}
type Obstacle = Volume | Capsule
type Contact = { shape: Obstacle; extent: number }
type Entry = {
  joint: VRMSpringBoneJoint
  original: VRMSpringBoneColliderGroup[]
  enabled: VRMSpringBoneColliderGroup[]
}
type Tip = { offset: Vector3; contacts: Contact[] }

// Leave the artist's neutral silhouette untouched. Hair, collars and
// earrings often deliberately start just inside the supporting surface.
// Fit an individual bound per tail instead of ejecting them at load time.
function fit(shapes: Obstacle[], p: Vector3, r: number) {
  const entries: Contact[] = []
  for (const shape of shapes) {
    let extent = 1
    if (shape.contact(p, r, normal) > 0) {
      let lo = 0.36,
        hi = 1
      if (shape.contact(p, r, normal, lo) > 0) continue
      for (let i = 0; i < 10; i++) {
        const mid = (lo + hi) * 0.5
        if (shape.contact(p, r, normal, mid) > 0) hi = mid
        else lo = mid
      }
      extent = lo
    }
    entries.push({ shape, extent })
  }
  return entries
}
function check(list: Contact[], p: Vector3, r: number, direction: Vector3) {
  let depth = 0
  for (const { shape, extent } of list) {
    const d = shape.contact(p, r, normal, extent)
    if (d > depth) {
      depth = d
      direction.copy(normal)
    }
  }
  return depth
}

export class SecondaryContacts {
  private readonly shapes: Obstacle[] = []
  private readonly entries: Entry[] = []
  private readonly tips = new Map<Object3D, Tip>()
  private length = 0
  private radius = 0
  private active = false
  constructor(joints: Joint[], rest: Rest[], samples: Vector3[][], vrm?: VRM) {
    if (vrm && !vrm.springBoneManager?.joints.size) return
    if (!vrm && !joints.some((j) => accessory(j.node))) return
    const roles = scanRoles(joints).mapped
    const arms = matchHands(joints, {}, roles.head)
    const body = matchBody(joints, arms, roles.head)
    const links = body.links as Record<string, number>
    const lengths: number[] = []
    for (const side of ['left', 'right']) {
      const a = rest[links[side + 'UpperArm']],
        b = rest[links[side + 'LowerArm']],
        c = rest[links[side + 'Hand']]
      if (a && b && c) lengths.push(a.p.distanceTo(b.p) + b.p.distanceTo(c.p))
    }
    const head = roles.head == null ? null : rest[roles.head],
      hips = rest[links.hips]
    const size = (this.length = lengths.length
      ? lengths.reduce((a, b) => a + b, 0) / lengths.length
      : head && hips
        ? head.p.distanceTo(hips.p) * 0.77
        : 0)
    if (!(size > 1e-6)) return
    this.shapes = makeVolumes(
      joints,
      rest,
      samples,
      { ...links, ...roles, chest: roles.chest ?? body.chest },
      size,
    )
    for (const ids of Object.entries(body.segments) as [string, number[]][]) {
      const [key, [a, b]] = ids
      if (!/(UpperLeg|LowerLeg|UpperArm|LowerArm)$/.test(key)) continue
      const radius = tubeRadius(
        samples[a],
        rest[b].p.clone().sub(rest[a].p),
        size,
        key.endsWith('Arm') ? 0.071 : 0.11,
      )
      this.shapes.push(new Capsule(joints[a].node, joints[b].node, radius))
    }
    if (!this.shapes.length) return
    // Supplement only unprotected springs. Use the public three-vrm
    // collision stage so its integration, constraints and lengths are kept.
    for (const joint of vrm?.springBoneManager?.joints ?? []) {
      if (joint.colliderGroups.some((g) => g.colliders.length) || !accessory(joint.bone)) continue
      const tail = joint.initialLocalChildPosition.clone()
      if (tail.lengthSq() < 1e-14) continue
      joint.bone.localToWorld(tail)
      const hit = Math.min(0.055 * size, Math.max(0, joint.settings.hitRadius))
      const contacts = fit(this.shapes, tail, hit + 0.027 * size)
      if (!contacts.length) continue
      const collider = new VRMSpringBoneCollider({
        type: 'oc-body',
        calculateCollision: (_matrix, p, _radius, n) => -check(contacts, p, hit + this.radius, n),
      })
      const original = joint.colliderGroups
      this.entries.push({ joint, original, enabled: [...original, { colliders: [collider] }] })
    }
    if (!vrm)
      joints.forEach(({ node }, i) => {
        if (!accessory(node) || this.tips.size >= 160) return
        const child = node.children.find((c) => (c as Object3D & { isBone?: boolean }).isBone)
        // For a leaf joint use a weighted surface point near its free end.
        const offset = child ? child.position.clone() : vec()
        if (!child && samples[i].length >= 6) {
          const far = samples[i].slice().sort((a, b) => b.lengthSq() - a.lengthSq())
          const count = Math.max(2, Math.round(far.length * 0.21))
          for (let k = 0; k < count; k++) offset.add(far[k])
          offset.divideScalar(count).add(rest[i].p)
          node.worldToLocal(offset)
        }
        if (offset.lengthSq() < 1e-14) return
        const endpoint = node.localToWorld(offset.clone())
        const contacts = fit(this.shapes, endpoint, size * 0.027)
        if (contacts.length) this.tips.set(node, { offset, contacts })
      })
  }
  get count() {
    return this.entries.length + this.tips.size
  }
  update(enabled: boolean, clearance = 0.25) {
    this.active = enabled && this.count > 0
    this.radius = this.length * (0.005 + 0.022 * clearance)
    if (this.active) for (const shape of this.shapes) shape.update()
  }
  // The collider lives only for the simulation step, never in the exported
  // hierarchy. Restore even if a malformed model aborts the integration.
  simulate(step: () => void) {
    if (!this.active || !this.entries.length) return step()
    try {
      for (const entry of this.entries) entry.joint.colliderGroups = entry.enabled
      step()
    } finally {
      for (const entry of this.entries) entry.joint.colliderGroups = entry.original
    }
  }
  constrain(node: Object3D, turn: Quaternion) {
    const tip = this.tips.get(node)
    if (!this.active || !tip) return turn
    node.updateWorldMatrix(true, false)
    const p = point.copy(tip.offset).applyQuaternion(turn).applyMatrix4(node.matrixWorld)
    const depth = check(tip.contacts, p, this.radius, delta)
    if (depth > 0) {
      target.copy(p).addScaledVector(delta, depth)
      matrix.copy(node.matrixWorld).invert()
      p.applyMatrix4(matrix).normalize()
      target.applyMatrix4(matrix).normalize()
      if (target.lengthSq() > 0.9 && p.lengthSq() > 0.9) {
        rotation.setFromUnitVectors(p, target)
        const angle = 2 * Math.acos(Math.min(1, Math.abs(rotation.w)))
        if (angle > 0.22) rotation.slerp(identity, 1 - 0.22 / angle)
        turn.premultiply(rotation).normalize()
      }
    }
    return turn
  }
}
const identity = new Quaternion()

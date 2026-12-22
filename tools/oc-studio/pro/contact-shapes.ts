import { MathUtils, Object3D, Quaternion, Vector3, type Mesh, type SkinnedMesh } from 'three'
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'

export type Joint = { node: Object3D; name: string }
export type Rest = { p: Vector3; q: Quaternion }
export type Arm = { upper: number; lower: number; wrist: number; fingers: number[][]; canReach: boolean }
export type Part = 'head' | 'chest' | 'hips'
export type Roles = Partial<Record<Part | 'neck' | 'leftUpperArm' | 'rightUpperArm', number>>

const v = () => new Vector3()
const clamp = MathUtils.clamp
const quantile = (sorted: number[], fraction: number) => sorted[Math.floor((sorted.length - 1) * fraction)]

// Sample the unposed skin once, in the same (scaled) coordinate system as
// restPose. VRMs are driven by normalized joints but skinned to the raw ones.
// Keep a bounded sample even on dense scans. Ignore weakly weighted seams,
// attachments on unrelated bones, invalid attributes, and unskinned scenery.
export function sampleSkin(joints: Joint[], rest: Rest[], meshes: Mesh[], vrm?: VRM) {
  const ids = new Map<Object3D, number>()
  joints.forEach(({ node, name }, i) => {
    const bone = vrm ? vrm.humanoid.getRawBoneNode(name as VRMHumanBoneName) : node
    if (bone) ids.set(bone, i)
  })
  const samples: Vector3[][] = joints.map(() => [])
  if (!ids.size) return samples
  const total = meshes.reduce((sum, m) => sum + (m.geometry.attributes.position?.count || 0), 0)
  const stride = Math.max(1, Math.ceil(total / 18500))
  const p = v()
  for (const mesh of meshes) {
    const { position, skinWeight: weights, skinIndex: indices } = mesh.geometry.attributes
    if (!position) continue
    const skin = (mesh as SkinnedMesh).skeleton
    const rigid = !skin && mesh.parent ? ids.get(mesh.parent) : undefined
    if (!skin && rigid == null) continue
    if (skin && (!weights || !indices || weights.itemSize !== 4 || indices.itemSize !== 4)) continue
    const mapping = skin?.bones.map((b) => ids.get(b))
    for (let i = Math.floor(Math.min(stride, position.count) * 0.5); i < position.count; i += stride) {
      let id = rigid
      if (mapping) {
        for (let j = 0; j < 4; j++) {
          const weight = weights.getComponent(i, j)
          if (!weight) continue
          const index = indices.getComponent(i, j)
          if (!skin.bones[index] || !skin.boneInverses[index]) {
            id = undefined
            break
          }
          if (weight > 0.5) id = mapping[index]
        }
      }
      if (id == null) continue
      // At load time there is no need to evaluate every morph for every
      // sample. Mesh-local bind vertices are sufficient for contact volumes.
      p.fromBufferAttribute(position, i)
      if (skin) (mesh as SkinnedMesh).applyBoneTransform(i, p)
      p.applyMatrix4(mesh.matrixWorld).sub(rest[id].p)
      if (Number.isFinite(p.lengthSq())) samples[id].push(p.clone())
    }
  }
  return samples
}

export class Volume {
  cheek = 0
  readonly node: Object3D
  readonly part: Part
  readonly radii: Vector3
  readonly offset: Vector3
  readonly center = v()
  readonly rotation = new Quaternion()
  readonly inverse = new Quaternion()
  private readonly bindInverse: Quaternion
  constructor(node: Object3D, rest: Rest, part: Part, offset: Vector3, radii: Vector3) {
    this.node = node
    this.part = part
    this.offset = offset
    this.radii = radii
    this.bindInverse = rest.q.clone().invert()
    this.update()
  }
  update() {
    this.node.getWorldQuaternion(this.rotation).multiply(this.bindInverse).normalize()
    this.inverse.copy(this.rotation).invert()
    this.center.copy(this.offset).applyQuaternion(this.rotation).add(this.node.getWorldPosition(position))
  }
  // First-order signed distance to an oriented ellipsoid expanded by the
  // probe radius. Return the outward normal and penetration in world units.
  contact(point: Vector3, radius: number, normal: Vector3, extent = 1) {
    normal.subVectors(point, this.center).applyQuaternion(this.inverse)
    const ry = this.radii.y * extent + radius,
      rz = this.radii.z * extent + radius
    const y = normal.y / ry
    const t = this.cheek ? clamp((-y - 0.1) / 0.44, 0, 1) : 0
    const rx = this.radii.x * extent * (1 + this.cheek * t * t * (3 - 2 * t)) + radius
    const x = normal.x / rx,
      z = normal.z / rz
    const r2 = x * x + y * y + z * z
    if (r2 >= 1) return 0
    if (r2 < 1e-8) {
      normal.set(0, 0, 1).applyQuaternion(this.rotation)
      return rz
    }
    normal.set(x / rx, y / ry, z / rz)
    const length = normal.length()
    normal.multiplyScalar(1 / length).applyQuaternion(this.rotation)
    const r = Math.sqrt(r2)
    return ((1 - r) * r) / length
  }
}
const position = v()

export function makeVolumes(
  joints: Joint[],
  rest: Rest[],
  samples: Vector3[][],
  roles: Roles,
  length: number,
) {
  const shapes: Volume[] = []
  const shoulder = (index?: number) => (index == null ? null : rest[index]?.p)
  const a = shoulder(roles.leftUpperArm),
    b = shoulder(roles.rightUpperArm)
  const span = a && b ? clamp(a.distanceTo(b) * 0.5, length * 0.16, length * 0.57) : length * 0.315
  const origin = a && b ? v().lerpVectors(a, b, 0.5) : a || b
  for (const part of ['head', 'chest', 'hips'] as const) {
    const i = roles[part]
    if (i == null || !rest[i]) continue
    const { p } = rest[i]
    const offset = v(),
      radii = v()
    const cloud = samples[i] ?? []
    const sorted = (key: 'x' | 'y' | 'z') => cloud.map((pt) => pt[key]).sort((a, b) => a - b)
    if (part === 'head') {
      // Heads can pivot at the jaw or at the center. The face width also
      // limits vertical extent so tall hats, ears and long hair do not turn
      // the entire upper body into a collider.
      const neck = shoulder(roles.neck)
      const central = neck && p.distanceTo(neck) > length * 0.26
      radii.set(0.166, 0.206, 0.18).multiplyScalar(length)
      offset.y = central ? 0 : 0.122 * length
      if (cloud.length >= 24) {
        const x = sorted('x'),
          y = sorted('y'),
          z = sorted('z')
        const halfWidth = (quantile(x, 0.986) - quantile(x, 0.014)) * 0.524
        const front = quantile(z, 0.995),
          back = quantile(z, 0.005)
        const bottom = quantile(y, 0.012),
          top = quantile(y, 0.988)
        if (halfWidth > length * 0.075 && front - back > length * 0.095 && top - bottom > length * 0.125) {
          radii.x = clamp(halfWidth, length * 0.11, length * 0.93)
          radii.z = clamp((front - back) * 0.522, radii.x * 0.68, radii.x * 1.4)
          radii.y = clamp((top - bottom) * 0.515, radii.x * 0.78, radii.x * 1.31)
          offset.y = clamp(bottom + radii.y * 0.914, -radii.y * 0.18, radii.y * 0.8)
          offset.z = clamp(front - radii.z * 0.965, -0.24 * radii.z, 0.4 * radii.z)
        }
      }
    } else {
      const hips = part === 'hips'
      const halfWidth = span * (hips ? 0.96 : 1)
      const top = origin ? origin.y + 0.08 * length : p.y + 0.2 * length
      const hip = shoulder(roles.hips)
      const bottom = hip ? hip.y - 0.08 * length : top - 0.84 * length
      const height = clamp((top - bottom) * 0.5, length * 0.22, length * 0.63)
      radii.set(halfWidth, hips ? halfWidth * 0.86 : height, halfWidth * 0.72)
      offset.y = hips ? 0 : clamp(top - height - p.y, -height * 0.82, height * 0.82)
      if (cloud.length >= 24) {
        const x = sorted('x'),
          z = sorted('z')
        // Limit one-sided accessories, backpacks and tails by shoulder span.
        const width = Math.min(Math.abs(quantile(x, 0.015)), Math.abs(quantile(x, 0.985)))
        radii.x = clamp(width * 1.03, 0.9 * halfWidth, 1.32 * halfWidth)
        const back = quantile(z, 0.025),
          front = quantile(z, 0.977)
        radii.z = clamp((front - back) * 0.51, halfWidth * 0.55, halfWidth * 1.12)
        offset.z = clamp((front + back) * 0.5, -0.14 * halfWidth, 0.17 * halfWidth)
      }
    }
    const volume = new Volume(joints[i].node, rest[i], part, offset, radii)
    if (part === 'head') {
      // Fit the lower cheek separately. A tapered human jaw will usually
      // need no widening, whereas a round stylized cheek can sit outside
      // the fitted ellipsoid. Exclude frontal details and isolated props.
      const widths: number[] = []
      for (const pt of cloud) {
        const x = Math.abs(pt.x / radii.x),
          y = (pt.y - offset.y) / radii.y,
          z = (pt.z - offset.z) / radii.z
        const remaining = 1 - y * y - z * z
        if (y < -0.31 && y > -0.81 && x > Math.abs(z) * 1.15 && remaining > 0.12)
          widths.push(x / Math.sqrt(remaining))
      }
      if (widths.length > 12)
        volume.cheek = clamp(
          quantile(
            widths.sort((a, b) => a - b),
            0.8,
          ) - 1,
          0,
          0.125,
        )
    }
    shapes.push(volume)
  }
  return shapes
}

// Radius of a skinned sleeve/finger perpendicular to the bone, excluding
// decorations and vertices beyond the endpoints.
export function tubeRadius(samples: Vector3[], axis: Vector3, length: number, fallback: number) {
  if (samples.length < 8 || axis.lengthSq() < 1e-12) return length * fallback
  const unit = axis.clone().normalize()
  const distances = samples
    .map((p) => Math.sqrt(Math.max(0, p.lengthSq() - p.dot(unit) ** 2)))
    .sort((a, b) => a - b)
  return clamp(quantile(distances, 0.86), length * fallback * 0.65, length * fallback * 2.15)
}

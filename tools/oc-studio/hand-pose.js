import { Vector3, Quaternion, Matrix4, MathUtils } from 'three'
import { bindFingerLimits } from './pro/finger-limits.ts'

const v = (...a) => new Vector3(...a)
const quat = () => new Quaternion()
const clamp = MathUtils.clamp
const indices = ['right', 'left']
const difference = (a, b) => a.clone().sub(b)
const axisAngle = (axis, angle) => quat().setFromAxisAngle(axis, angle)
const orientation = (across, forward) => {
  const u = forward.clone().normalize()
  const n = across.clone().cross(u).normalize()
  const x = u.clone().cross(n)
  if (!Number.isFinite(x.x) || x.lengthSq() < 0.95) return null
  return quat().setFromRotationMatrix(new Matrix4().makeBasis(x, u, n))
}

// A reimported GLB can already be holding a fist. Read the neutral local
// rotations from the inverse bind matrices to avoid adding the same bend a
// second time. Ignore incompatible bind poses and unskinned helper joints.
function bindRotations(meshes, root) {
  const rotations = new Map()
  const visited = new Set()
  for (const { skeleton } of meshes) {
    if (!skeleton || visited.has(skeleton)) continue
    visited.add(skeleton)
    const matrices = new Map(skeleton.bones.map((bone, i) => [bone, skeleton.boneInverses[i]]))
    for (const [bone, inverse] of matrices) {
      if (!bone || !inverse || rotations.has(bone)) continue
      // The highest joint of a skin can sit below a non-joint armature.
      // Remove that parent's transform, including the viewport's framing.
      const parent =
        matrices.get(bone.parent) ??
        (bone.parent?.matrixWorld.clone() ?? new Matrix4())
          .invert()
          .multiply(root?.matrixWorld ?? new Matrix4())
      const relative = parent.clone().multiply(inverse.clone().invert())
      const offset = v(),
        rotation = quat(),
        scale = v()
      relative.decompose(offset, rotation, scale)
      if (
        offset.distanceTo(bone.position) < Math.max(1e-6, bone.position.length() * 0.015) &&
        scale.distanceTo(bone.scale) < 0.015 &&
        Math.abs(rotation.lengthSq() - 1) < 0.003
      )
        rotations.set(bone, rotation.normalize())
    }
  }
  return rotations
}

export function restPose(joints, meshes = [], root) {
  // Snapshot model-space axes before applying a saved pose or animation.
  // Finger axes differ across VRM, Mixamo and DCC exports.
  const local = bindRotations(meshes, root)
  const world = new Map()
  function matrix(node) {
    if (world.has(node)) return world.get(node)
    const m = new Matrix4().compose(node.position, local.get(node) || node.quaternion, node.scale)
    if (node.parent) m.premultiply(matrix(node.parent))
    world.set(node, m)
    return m
  }
  return joints.map(({ node }) => {
    const p = v(),
      q = quat()
    matrix(node).decompose(p, q, v())
    return { p, q: q.normalize(), local: local.get(node) || node.quaternion.clone() }
  })
}

export function bindHands(joints, meshes = [], root, rest = restPose(joints, meshes, root)) {
  return (layout, arms, settings = {}) => {
    if (!layout) return
    const plans = indices
      .filter((s) => layout[s])
      .map((side) => {
        const sign = side === 'left' ? 1 : -1
        const { upper, lower, wrist, fingers } = layout[side]
        const hand = rest[wrist]
        const starts = fingers
          .slice(1)
          .map((f) => rest[f[0]]?.p)
          .filter(Boolean)
        let forward = v(sign, 0, 0),
          across = v(0, 0, 1)
        if (hand && rest[lower]) forward = difference(hand.p, rest[lower].p).normalize()
        if (hand && starts.length) {
          const center = starts.reduce((sum, p) => sum.add(p), v()).multiplyScalar(1 / starts.length)
          forward = difference(center, hand.p).normalize()
        }
        if (starts.length >= 2) across = difference(starts[0], starts.at(-1)).normalize()
        if (forward.lengthSq() < 0.8) forward.set(sign, 0, 0)
        if (!orientation(across, forward)) across = Math.abs(forward.z) < 0.95 ? v(0, 0, 1) : v(-sign, 0, 0)
        const palmFrame = orientation(across, forward)
        const normal = v(0, 0, -sign).applyQuaternion(palmFrame)
        const spreadAxis = forward.clone().cross(across).normalize()
        const wristOffset = hand && palmFrame.clone().invert().multiply(hand.q)
        const limitFingers = bindFingerLimits(fingers, rest, across, forward)
        const original = new Map()
        function track(i) {
          if (joints[i]) original.set(i, joints[i].node.quaternion.clone())
        }
        track(wrist)
        const bends = []
        fingers.forEach((finger, f) =>
          finger.forEach((index, k) => {
            if (!joints[index]) return
            track(index)
            const base = rest[index],
              next = rest[finger[k + 1]]
            const direction = next ? difference(next.p, base.p).normalize() : forward.clone()
            let flex = direction.clone().cross(normal).normalize()
            if (flex.lengthSq() < 0.9) flex = forward.clone().cross(normal).normalize()
            const toLocal = base.q.clone().invert()
            const restSpread = Math.atan2(direction.dot(across), direction.dot(forward))
            bends.push({
              index,
              f,
              k,
              flex: flex.applyQuaternion(toLocal),
              spread: spreadAxis.clone().applyQuaternion(toLocal),
              restSpread: clamp(restSpread, -0.35, 0.35),
            })
          }),
        )

        // Solve the upper arm and forearm from the observed wrist and a
        // conservative forward reach. A single hand crop has no elbow depth.
        const a = rest[upper],
          b = rest[lower]
        const len1 = a && b && a.p.distanceTo(b.p),
          len2 = hand && b && b.p.distanceTo(hand.p)
        const reach = arms && layout[side].canReach && len1 > 1e-6 && len2 > 1e-6
        // Use the distance between shoulders, independent of how an
        // asymmetric pose, hair or a prop shifts the viewport's center.
        const other = rest[layout.links[side === 'left' ? 'rightUpperArm' : 'leftUpperArm']]
        const wide =
          reach && other ? clamp((a.p.distanceTo(other.p) / (2 * (len1 + len2)) - 0.32) * 3.6, 0, 1) : 0
        if (reach) {
          track(upper)
          track(lower)
        }
        function orient(i, worldRotation) {
          const node = joints[i].node
          const parent = node.parent?.getWorldQuaternion(quat()).invert() || quat()
          node.quaternion.copy(parent.multiply(worldRotation)).normalize()
        }
        function point(i, restVector, target) {
          const rotation = quat().setFromUnitVectors(restVector.normalize(), target.normalize())
          orient(i, rotation.multiply(rest[i].q))
        }
        function reachWrist([x, y], depth = 0) {
          const length = len1 + len2
          const dx = clamp((sign * (x - 0.5) * 2 - 0.28) * 1.13 + 0.14 * wide, -0.65, 0.92)
          const dy = clamp((0.66 - y) * 1.76 + 0.02 * wide, -0.86, 0.81)
          const delta = v(sign * dx, dy, 0.51 + 0.18 * wide + clamp(depth, -0.23, 0.26) * (1 - 0.3 * wide))
          const distance = clamp(
            delta.length() * length,
            Math.abs(len1 - len2) + 0.01 * length,
            0.977 * length,
          )
          const dir = delta.normalize()
          const bend = v(sign * 0.74, -1, -0.17)
          bend.addScaledVector(dir, -dir.dot(bend)).normalize()
          const along = (len1 * len1 - len2 * len2 + distance * distance) / (2 * distance)
          const height = Math.sqrt(Math.max(0, len1 * len1 - along * along))
          const toElbow = dir.clone().multiplyScalar(along).addScaledVector(bend, height)
          const toHand = dir.clone().multiplyScalar(distance).sub(toElbow)
          point(upper, difference(b.p, a.p), toElbow)
          point(lower, difference(hand.p, b.p), toHand)
        }
        function restore() {
          for (const [i, q] of original) joints[i].node.quaternion.copy(q)
        }
        let driven = false
        function update(data, gain, final) {
          if (!data || (final && !data.visible)) {
            if (driven) restore()
            driven = false
            return
          }
          driven = true
          if (reach) reachWrist(data.wrist, data.depth)
          if (wristOffset) {
            const target = orientation(v(...data.across), v(...data.up))
            if (target) orient(wrist, target.multiply(wristOffset))
          }
          const pose = limitFingers(data.bends, gain, settings.contact !== false)
          for (const { index, f, k, flex, spread, restSpread } of bends) {
            const bone = joints[index],
              angles = pose[f]
            const q = bone.node.quaternion.copy(rest[index].local)
            if (f === 0) {
              // The thumb opposes the fingers. Its metacarpal lifts towards the
              // palm, then its other joints bend across it.
              if (k === 0) {
                q.multiply(axisAngle(spread, -clamp(angles[0] * 0.85 * gain, 0, 1.1)))
                q.multiply(axisAngle(flex, clamp((angles[3] + angles[0] * 0.42) * gain, -0.16, 1.05)))
              } else {
                const axis = spread.clone().multiplyScalar(-1).addScaledVector(flex, 0.35).normalize()
                q.multiply(axisAngle(axis, clamp(angles[k] * gain, 0, 1.35)))
              }
            } else {
              if (!k) q.multiply(axisAngle(spread, clamp(angles[3] - restSpread, -0.53, 0.53)))
              q.multiply(axisAngle(flex, angles[k]))
            }
          }
          if (data.weight < 1)
            for (const [i, q] of original) joints[i].node.quaternion.slerp(q, 1 - data.weight)
        }
        return { side, update, restore, retained: () => (driven ? [...original.keys()] : []) }
      })
    return {
      apply(frame, final = false) {
        for (const plan of plans) plan.update(frame.hands?.[plan.side], frame.handGain ?? 1, final)
      },
      restore() {
        for (const plan of plans) plan.restore()
      },
      retained: () => plans.flatMap((p) => p.retained()),
    }
  }
}

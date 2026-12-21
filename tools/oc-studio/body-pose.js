import { Matrix4, Quaternion, Vector3 } from 'three'

const v = (...args) => new Vector3(...args)
const quat = () => new Quaternion()
function basis(data) {
  const across = v(...data.slice(0, 3)).normalize()
  const up = data.length === 6 ? v(...data.slice(3)).normalize() : v(0, 1, 0)
  const normal = across.clone().cross(up).normalize()
  if (normal.lengthSq() < 0.9) return
  // Orthogonalize the shoulder and hip frames. getWorldQuaternion removes
  // parent motion when an arm is driven after its spine and chest.
  const vertical = normal.clone().cross(across).normalize()
  return quat()
    .setFromRotationMatrix(new Matrix4().makeBasis(across, vertical, normal))
    .normalize()
}

export function bindBody(joints, rest, rig, channels) {
  if (!rig || !channels) return
  const plans = []
  for (const [key, index] of Object.entries(channels)) {
    const bone = joints[index]?.node
    if (!bone) continue
    const initial = bone.quaternion.clone()
    const edges = rig.segments[key]
    const axis = edges && rest[edges[1]].p.clone().sub(rest[index].p).normalize()
    if (axis && axis.lengthSq() < 0.95) continue
    let depth = 0
    for (let n = bone; n; n = n.parent) depth++
    plans.push({ key, index, bone, initial, axis, depth })
  }
  plans.sort((a, b) => a.depth - b.depth)
  const moved = new Set()
  const hip = joints[channels.hips]?.node
  const home = hip?.position.clone()
  const feet = ['left', 'right'].flatMap((side) => {
    const id = rig.links[side + 'Foot']
    const foot = joints[id]?.node
    if (!foot || channels[side + 'LowerLeg'] == null) return []
    for (let parent = foot; parent; parent = parent.parent) {
      if (parent === hip) return [{ foot, side }]
    }
    return []
  })
  const floor = feet.length ? Math.min(...feet.map((f) => f.foot.getWorldPosition(v()).y)) : 0
  function ground(frame, final) {
    if (!hip || !home || feet.length < 2) return
    hip.position.copy(home)
    const available = feet.filter(({ side }) => frame.body?.tracks[side + 'LowerLeg']?.weight > 0)
    if (
      available.length !== feet.length ||
      (final && available.some(({ side }) => !frame.body.tracks[side + 'LowerLeg'].visible))
    )
      return
    const weight = Math.min(...available.map(({ side }) => frame.body.tracks[side + 'LowerLeg'].weight))
    const y = Math.min(...feet.map((f) => f.foot.getWorldPosition(v()).y))
    const change = Math.min(0.28, Math.max(-0.65, floor - y)) * weight
    if (!hip.parent || !Number.isFinite(change)) return
    const position = hip.getWorldPosition(v())
    position.y += change
    hip.position.copy(hip.parent.worldToLocal(position))
    moved.add(channels.hips)
  }
  return {
    apply(frame, final = false) {
      for (const { key, index, bone, initial, axis } of plans) {
        const input = frame.body?.tracks[key]
        if (!input || (final && !input.visible) || input.weight <= 0) {
          if (moved.delete(index)) bone.quaternion.copy(initial)
          continue
        }
        const parent = bone.parent?.getWorldQuaternion(quat()) || quat()
        let desired
        if (axis) {
          const target = v(...input.value).normalize()
          if (target.lengthSq() < 0.95) continue
          // Swing only. Twisting the forearm to face the palm is left to the
          // wrist solver. This also works on A poses and arbitrary local axes.
          const neutral = parent.clone().multiply(rest[index].local)
          const from = axis.clone().applyQuaternion(rest[index].q.clone().invert()).applyQuaternion(neutral)
          desired = quat().setFromUnitVectors(from.normalize(), target).multiply(neutral)
        } else {
          const rotation = basis(input.value)
          if (!rotation) continue
          desired = rotation.multiply(rest[index].q)
        }
        const q = parent.invert().multiply(desired).normalize()
        bone.quaternion.copy(initial).slerp(q, input.weight)
        moved.add(index)
      }
      ground(frame, final)
    },
    restore() {
      if (hip && home) hip.position.copy(home)
      for (const { bone, initial } of plans) bone.quaternion.copy(initial)
      moved.clear()
    },
    retained: () => [...moved],
  }
}

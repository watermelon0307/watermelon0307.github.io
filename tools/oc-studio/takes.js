import { AnimationClip, NumberKeyframeTrack, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three'

// Save only evaluated avatar channels. The camera image, detector scores,
// keypoints, timestamps of day and neutral calibration never enter a clip.
export const limitSeconds = 30
export function startTake(joints, shapes, ids, links) {
  const times = []
  const rotations = [...new Set(ids)].filter((i) => joints[i]).map((i) => ({ i, values: [] }))
  const positions = rotations.map(({ i }) => ({ i, values: [], changed: false }))
  const weights = links.flatMap((name, i) => (name && shapes[i] ? [{ i, values: [] }] : []))
  let first,
    firstSource,
    previousSlot = -1
  function sample(time, sourceMs) {
    if (!Number.isFinite(time)) return
    if (first === undefined) {
      first = time
      firstSource = sourceMs
    }
    // Busy renderers may deliver several local camera messages in a burst.
    // Use the relative exposure intervals, bounded by the recording clock.
    // Fall back to receive time for cameras without a local monotonic clock.
    const observed = time - first
    const delta = sourceMs - firstSource
    const useSource = Number.isFinite(delta) && Math.abs(delta - observed) < 1000
    const elapsed = Math.min(limitSeconds, (useSource ? delta : observed) / 1000)
    // One measured pose per 1/60 s slot. A rolling minimum gap used to
    // discard alternating 30 Hz frames when timestamps jittered slightly.
    const slot = Math.floor(elapsed * 60 + 1e-7)
    if (slot <= previousSlot || (times.length && Math.fround(elapsed) <= Math.fround(times.at(-1)))) return
    previousSlot = slot
    times.push(elapsed)
    for (const { i, values } of rotations) {
      const q = joints[i].node.quaternion
      // Keep neighboring quaternion keys on the same hemisphere.
      const n = values.length
      const sign =
        n && q.x * values[n - 4] + q.y * values[n - 3] + q.z * values[n - 2] + q.w * values[n - 1] < 0
          ? -1
          : 1
      values.push(sign * q.x, sign * q.y, sign * q.z, sign * q.w)
    }
    for (const p of positions) {
      const joint = joints[p.i]
      const pos = joint.node.position
      if (!joint.home || pos.distanceToSquared(joint.home) > 1e-12) p.changed = true
      p.values.push(pos.x, pos.y, pos.z)
    }
    for (const { i, values } of weights) values.push(shapes[i].get() || 0)
  }
  function finish() {
    if (times.length < 2 || (!rotations.length && !weights.length)) return
    const pack = ({ i, values }) => ({ i, values: Float32Array.from(values) })
    return {
      times: Float32Array.from(times),
      rotations: rotations.map(pack),
      positions: positions.filter((p) => p.changed).map(pack),
      weights: weights.map(pack),
    }
  }
  return {
    sample,
    finish,
    get count() {
      return times.length
    },
    get duration() {
      return times.at(-1) || 0
    },
  }
}

export function motionClip(take, joints, shapes, name) {
  const { times, rotations, weights } = take
  const tracks = [],
    meshes = new Map()
  if (!times || times.length < 2 || !(times[times.length - 1] > 0)) return
  for (const { i, values } of rotations) {
    if (joints[i] && values.length === times.length * 4)
      tracks.push(new QuaternionKeyframeTrack(joints[i].node.uuid + '.quaternion', times, values))
  }
  for (const { i, values } of take.positions ?? []) {
    if (joints[i] && values.length === times.length * 3)
      tracks.push(new VectorKeyframeTrack(joints[i].node.uuid + '.position', times, values))
  }
  for (const { i, values } of weights) {
    const shape = shapes[i]
    if (!shape || values.length !== times.length) continue
    if (shape.expression) {
      tracks.push(new NumberKeyframeTrack(shape.expression.uuid + '.weight', times, values))
    } else if (shape.node) {
      const { node, index } = shape
      const m = node.morphTargetInfluences
      if (!meshes.has(node)) {
        // glTF stores one vector of all morph weights per mesh per key.
        const array = new Float32Array(times.length * m.length)
        for (let k = 0; k < times.length; k++) array.set(m, k * m.length)
        meshes.set(node, array)
      }
      const array = meshes.get(node)
      for (let k = 0; k < times.length; k++) array[k * m.length + index] = values[k]
    }
  }
  for (const [node, values] of meshes)
    tracks.push(new NumberKeyframeTrack(node.uuid + '.morphTargetInfluences', times, values))
  if (!tracks.length) return
  return new AnimationClip(name, times[times.length - 1], tracks)
}

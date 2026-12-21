import { stabilizer, median } from './steady.js'

// Only map named joints. A mesh, a helper bone and a fingertip marker aren't
// interchangeable with a finger joint just because they're next to one.
export const sides = ['right', 'left']
export const digits = ['Thumb', 'Index', 'Middle', 'Ring', 'Little']
const digitLabels = ['拇指', '食指', '中指', '無名指', '小指']
export const handSlots = { Hand: '手腕', UpperArm: '上臂', LowerArm: '前臂' }
function slot(f, k) {
  const stages = f === 0 ? ['Metacarpal', 'Proximal', 'Distal'] : ['Proximal', 'Intermediate', 'Distal']
  return digits[f] + stages[k]
}
for (let f = 0; f < 5; f++)
  for (let i = 0; i < 3; i++) handSlots[slot(f, i)] = digitLabels[f] + ['根部', '中段', '末段'][i]

const normalize = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s._:\-/]/g, '')
function recognize(name, oldThumb) {
  let text = normalize(name).replace(/^(?:mixamorig\d*|jbip|bip\d*|ccbase|def|org)/, '')
  // Accept common suffixes like hand.L, and prefixes like LeftHand.
  const match =
    text.match(/^(left|right|左|右)(.+)$/) ||
    text.match(
      /^([lr])((?:hand|wrist|upperarm|lowerarm|forearm|arm|finger|thumb|index|middle|ring|little|pinky).*)$/,
    )
  const suffix = !match && text.match(/^(.+?)(left|right|l|r)$/)
  if (!match && !suffix) return
  const side = /^(?:left|l|左)$/.test(match ? match[1] : suffix[2]) ? 'left' : 'right'
  text = match ? match[2] : suffix[1]
  if (/^(?:hand|wrist|手首|手腕|手)$/.test(text)) return side + 'Hand'
  if (/^(?:upperarm|arm|上臂|大臂|腕)$/.test(text)) return side + 'UpperArm'
  if (/^(?:lowerarm|forearm|前臂|小臂|ひじ|肘)$/.test(text)) return side + 'LowerArm'
  text = text.replace(/^hand/, '')
  const biped = text.match(/^finger([0-4])([12])?$/)
  if (biped) return side + slot(+biped[1], +(biped[2] || 0))
  const bone = text.match(
    /^(?:f)?(thumb|index|middle|ring|little|pinky|拇指|親指|人差指|人指|食指|中指|無名指|无名指|薬指|小指)(?:finger)?(metacarpal|proximal|intermediate|distal|0?[0-3])$/,
  )
  if (!bone) return
  const f = [
    /^(?:thumb|拇指|親指)$/,
    /^(?:index|人差指|人指|食指)$/,
    /^(?:middle|中指)$/,
    /^(?:ring|無名指|无名指|薬指)$/,
    /^(?:little|pinky|小指)$/,
  ].findIndex((rx) => rx.test(bone[1]))
  const stage = bone[2]
  const index = Number.isFinite(+stage)
    ? +stage - (bone[1] === '親指' ? 0 : 1)
    : f === 0 && !oldThumb
      ? ['metacarpal', 'proximal', 'distal'].indexOf(stage)
      : ['proximal', 'intermediate', 'distal'].indexOf(stage)
  if (index >= 0 && index < 3) return side + slot(f, index)
}

export function matchHands(joints, manual = {}, head = -1) {
  const auto = {},
    links = {},
    used = new Set([head])
  const oldThumb = joints.some(({ name }) => /thumbintermediate/.test(normalize(name)))
  joints.forEach(({ name }, i) => {
    const key = recognize(name, oldThumb)
    if (key) auto[key] ??= i
  })
  const keys = sides.flatMap((s) => Object.keys(handSlots).map((key) => s + key))
  for (const key of keys) {
    const i = manual[key]
    if (Number.isInteger(i) && joints[i] && !used.has(i)) {
      links[key] = i
      used.add(i)
    }
  }
  for (const key of keys) {
    const i = auto[key]
    if (i !== undefined && !used.has(i) && !Object.hasOwn(manual, key)) {
      links[key] = i
      used.add(i)
    }
  }
  const result = { auto, links, count: 0, arms: false }
  for (const side of sides) {
    const wrist = links[side + 'Hand']
    const upper = links[side + 'UpperArm']
    const lower = links[side + 'LowerArm']
    const fingers = digits.map((_, f) => [0, 1, 2].map((k) => links[side + slot(f, k)]))
    const count = fingers.filter((finger) => finger.some(Number.isInteger)).length
    if (wrist == null && !count) continue
    function below(child, parent) {
      const parentNode = joints[parent]?.node
      for (let node = joints[child]?.node?.parent; node; node = node.parent)
        if (node === parentNode) return true
      return false
    }
    const canReach =
      [upper, lower, wrist].every(Number.isInteger) && below(wrist, lower) && below(lower, upper)
    result[side] = { wrist, upper, lower, fingers, count, canReach }
    result.count++
    if (canReach) result.arms = true
  }
  return result
}

// Coordinates are in camera space before mirroring. HandLandmarker provides
// image points for the overlay and metric, wrist-relative 3D landmarks for
// articulation. Angles must not depend on the image aspect ratio.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const sub = (a, b) => a.map((x, i) => x - b[i])
const scaled = (a, k) => a.map((x) => x * k)
const len = (a) => Math.hypot(...a)
const unit = (a) => scaled(a, 1 / Math.max(1e-8, len(a)))
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
const angle = (a, b) => Math.acos(clamp(dot(unit(a), unit(b)), -1, 1))
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k)

// A smooth knee close to zero preserves a small intentional curl. In a
// straight finger, a few degrees of sideways drift are not flexion.
function flexion(angle, noise, high, detail) {
  const a = clamp(angle, 0, high)
  const floor = noise * (1.7 - 1.4 * detail)
  if (a <= floor) return 0
  const t = clamp((a - floor) / (floor * 2.8))
  return a * t * t * (3 - 2 * t)
}
// A front-facing straight finger can have a large, isolated depth error
// at the last joint. Check the projected polyline *and* metric reach before
// attenuating that excess. Side views and small deliberate bends stay 3D.
function straighten(bends, points, aspect, j, reach, palm) {
  if (!aspect || reach < 0.87 || Math.abs(palm[2]) < 0.3) return
  const path = points.slice(j, j + 4).map(([x, y]) => [x, y / aspect, 0])
  const a = sub(path[1], path[0]),
    b = sub(path[2], path[1]),
    c = sub(path[3], path[2])
  const length = len(a) + len(b) + len(c)
  if (length < 0.011 || Math.min(len(a), len(b), len(c)) < length * 0.11) return
  const line = len(sub(path[3], path[0])) / length
  const confidence =
    clamp((line - 0.974) / 0.023) * clamp((reach - 0.87) / 0.082) * clamp((Math.abs(palm[2]) - 0.3) / 0.48)
  if (!confidence) return
  const turns = [0, angle(a, b), angle(b, c)]
  for (let i = 0; i < 3; i++) {
    const floor = 0.098 + 0.28 * turns[i]
    const difference = Math.max(0, bends[i] - floor)
    const correction = i === 0 ? 0.34 : 0.91
    bends[i] -= correction * confidence * difference
  }
}

function fingers(p, up, across, palm, detail, points, aspect) {
  const width = len(sub(p[5], p[17]))
  const bends = [],
    extension = []
  for (let f = 0; f < 5; f++) {
    const j = 1 + 4 * f
    const a = sub(p[j + 1], p[j]),
      b = sub(p[j + 2], p[j + 1]),
      c = sub(p[j + 3], p[j + 2])
    const reach = len(sub(p[j + 3], p[j])) / Math.max(1e-5, len(a) + len(b) + len(c))
    const middle = angle(a, b),
      tip = angle(b, c)
    const bend = Math.atan2(dot(a, palm), dot(a, up))
    const spread = Math.atan2(dot(a, across), dot(a, up))
    const stretch = clamp((reach - 0.67) / 0.28)
    if (!f) {
      // The thumb goes across the palm as the tip moves towards the little finger.
      const opposition = clamp((1.12 - dot(sub(p[4], p[0]), across) / width) / 1.13)
      bends.push([
        opposition * 1.05,
        flexion(middle, 0.049, 1.05, detail),
        flexion(tip, 0.053, 1.3, detail),
        clamp(bend, -0.22, 0.85),
      ])
      extension.push(stretch * (1 - opposition))
    } else {
      const open = clamp(stretch * (1 - clamp((bend - 0.45) / 1.2)))
      // Work in this finger's own bend plane. Unsigned acos alone turns
      // lateral movement and hyperextension into an unintended fist.
      const s = clamp(spread, -0.48, 0.48) * open
      const axis = up.map((value, i) => value * Math.cos(s) + across[i] * Math.sin(s))
      const hinge = (u, v) =>
        Math.atan2(
          dot(u, axis) * dot(v, palm) - dot(u, palm) * dot(v, axis),
          dot(u, axis) * dot(v, axis) + dot(u, palm) * dot(v, palm),
        )
      bends.push([
        flexion(bend, 0.034, 1.47, detail),
        flexion(hinge(a, b), 0.031, 1.82, detail),
        flexion(hinge(b, c), 0.04, 1.28, detail),
        s,
      ])
      straighten(bends[f], points, aspect, j, reach, palm)
      extension.push(open)
    }
  }
  const open = extension.map((a) => a > 0.52)
  const [thumb, index, middle, ring, little] = open
  const pinch = len(sub(p[4], p[8])) / width < 0.32
  let gesture = '追蹤中'
  if (pinch && (middle || ring || little)) gesture = '捏合'
  else if (index && middle && ring && little) gesture = '張手'
  else if (!index && !middle && !ring && !little)
    gesture = thumb && p[4][1] > p[2][1] + width * 0.28 ? '讚' : thumb ? '伸拇指' : '握拳'
  else if (index && middle && !ring && !little) gesture = '比 V'
  else if (index && !middle && !ring && !little) gesture = '指向'
  return { bends, gesture, extension }
}

// Compare image scale with the metric projections of multiple rigid palm
// spans. Using projected lengths on both sides avoids interpreting a tilted
// palm as a hand moving away. No camera intrinsics or absolute depth assumed.
function palmScale(world, points, aspect) {
  if (!(aspect > 0 && aspect < 6)) return
  let xy = 0,
    xx = 0
  for (const [i, j] of [
    [0, 5],
    [0, 9],
    [0, 13],
    [0, 17],
    [5, 17],
  ]) {
    const metric = Math.hypot(world[i][0] - world[j][0], world[i][1] - world[j][1])
    if (metric < 0.028) continue
    const image = Math.hypot(points[i][0] - points[j][0], (points[i][1] - points[j][1]) / aspect)
    xy += metric * image
    xx += metric * metric
  }
  const ratio = xy / xx
  if (xx > 0.003 && ratio > 0.18 && ratio < 9) return ratio
}
function decode(hand, side, mirror, detail, aspect) {
  if (
    !Array.isArray(hand?.world) ||
    hand.world.length !== 21 ||
    !Array.isArray(hand.points) ||
    hand.points.length !== 21
  )
    return
  if (
    !hand.world.every((v) => v?.length === 3 && v.every((n) => Number.isFinite(n) && Math.abs(n) < 1)) ||
    !hand.points.every((v) => v?.length === 2 && v.every((n) => Number.isFinite(n) && Math.abs(n) < 2))
  )
    return
  const world = hand.world.map(([x, y, z]) => [mirror ? -x : x, -y, -z])
  const points = hand.points.map(([x, y]) => [mirror ? 1 - x : x, y])
  const up = unit(
    [0, 1, 2].map((i) => (world[5][i] + world[9][i] + world[13][i] + world[17][i]) / 4 - world[0][i]),
  )
  const span = sub(world[5], world[17])
  const across = unit(sub(span, scaled(up, dot(up, span))))
  const width = len(span)
  if (width < 0.008 || width > 0.21 || len(cross(up, across)) < 0.8) return
  for (let i = 1; i < 21; i++) {
    const j = (i - 1) % 4 === 0 ? 0 : i - 1
    const distance = len(sub(world[i], world[j]))
    if (distance < 0.0005 || distance > 0.26) return
  }
  const palm = scaled(cross(across, up), side === 'left' ? -1 : 1)
  return {
    points,
    up,
    across,
    wrist: points[0],
    scale: palmScale(world, points, aspect),
    ...fingers(world, up, across, palm, detail, points, aspect),
  }
}

// Retain anatomical handedness across crossed wrists. Only use proximity to
// resolve ambiguous labels, never the order of the detections in a frame.
export function handFilter() {
  let records = {},
    mirrored
  const steady = stabilizer()
  const openSamples = new Map()
  return (detections, now, mirror = true, stability, options = {}) => {
    if (mirror !== mirrored) {
      records = {}
      steady.clear()
      openSamples.clear()
    }
    mirrored = mirror
    const next = {}
    for (const raw of [...detections].sort((a, b) => (b?.confidence || 0) - (a?.confidence || 0))) {
      if (
        !['Right', 'Left'].includes(raw?.label) ||
        !Number.isFinite(raw.confidence) ||
        raw.confidence < 0.5 ||
        raw.confidence > 1
      )
        continue
      let side = (raw.label === 'Left') !== mirror ? 'left' : 'right'
      if ((raw.confidence < 0.76 || next[side]) && Array.isArray(raw.points?.[0])) {
        const d = sides.map((key) => {
          const old = records[key]
          if (!old || now - old.seen > 320 || next[key]) return Infinity
          const [x, y] = raw.points[0]
          return Math.hypot(old.wrist[0] - (mirror ? 1 - x : x), old.wrist[1] - y)
        })
        if (Math.min(...d) < 0.17 && Math.abs(d[0] - d[1]) > 0.06) side = d[0] < d[1] ? 'right' : 'left'
      }
      if (next[side]) continue
      const decoded = decode(raw, side, mirror, options.fingerDetail ?? 0.7, options.aspect)
      if (!decoded) continue
      const old = records[side]
      // A user may capture their own neutral open hand. Keep only a short
      // window of joint angles, never points, images or inferred dimensions.
      // The profile key follows the physical hand across mirror changes.
      const physical = mirror ? (side === 'right' ? 'left' : 'right') : side
      decoded.physical = physical
      if (decoded.gesture === '張手') {
        const samples = old?.visible && now - old.seen < 3500 ? (openSamples.get(side) ?? []) : []
        samples.push(decoded.bends.slice(1).flatMap((f) => f.slice(0, 3)))
        if (samples.length > 12) samples.shift()
        openSamples.set(side, samples)
        decoded.calibrationCount = Math.min(6, samples.length)
        if (samples.length >= 6)
          decoded.neutral = samples[0].map((_, i) => clamp(median(samples.map((frame) => frame[i])), 0, 0.55))
      } else openSamples.delete(side)
      const reference = options.fingers?.[physical]
      if (reference?.length === 12)
        for (let f = 1; f <= 4; f++)
          for (let k = 0; k < 3; k++) {
            const baseline = reference[(f - 1) * 3 + k]
            const value = decoded.bends[f][k]
            // Fade out neutral correction in a fist to preserve full flexion.
            decoded.bends[f][k] = Math.max(0, value - baseline * clamp((1.16 - value) / 0.59))
          }
      if (stability != null) {
        // One Euro velocity belongs to the joint that moved. A fast
        // knuckle should not drop the smoothing on a stationary fingertip.
        decoded.bends = decoded.bends.map((b, i) =>
          b.map(
            (angle, k) =>
              steady.vector(
                side + i + '/' + k,
                [angle],
                now,
                clamp(stability * [0.9, 0.94, 1.03, 1.06][k]),
                [1.08, 1, 0.9, 0.72][k],
              )[0],
          ),
        )
        decoded.wrist = steady.vector(side + 'wrist', decoded.wrist, now, stability, 5)
        decoded.up = unit(steady.vector(side + 'up', decoded.up, now, stability, 1.35))
        decoded.across = unit(steady.vector(side + 'across', decoded.across, now, stability, 1.35))
      } else if (old && now - old.seen < 280) {
        const k = 1 - Math.exp(-Math.max(1, now - old.seen) / 52)
        decoded.bends = decoded.bends.map((b, i) => mix(old.bends[i], b, k))
        decoded.wrist = mix(old.wrist, decoded.wrist, k)
        decoded.up = unit(mix(old.up, decoded.up, k))
        decoded.across = unit(mix(old.across, decoded.across, k))
      }
      const axis = sub(decoded.across, scaled(decoded.up, dot(decoded.across, decoded.up)))
      if (len(axis) < 0.2 || len(decoded.up) < 0.8) continue
      decoded.across = unit(axis)
      let depth = 0
      if (decoded.scale && stability != null) {
        // Face-relative when both streams are available. For hands only use
        // a small change from the first stable view, with a bounded range.
        decoded.reference = old?.reference ?? decoded.scale
        const ratio = options.faceScale
          ? decoded.scale / options.faceScale
          : decoded.scale / decoded.reference
        const target = options.faceScale ? 0.62 * (1 - 1 / ratio) - 0.16 : 0.48 * (1 - 1 / ratio)
        depth = clamp(target, -0.23, 0.26)
      } else if (old?.reference) decoded.reference = old.reference
      decoded.depth = steady.vector(side + 'depth', [depth], now, clamp((stability ?? 0) * 1.15), 1.8)[0]
      next[side] = { ...decoded, seen: now, visible: true, weight: 1 }
    }
    for (const side of sides) {
      const old = records[side]
      if (!next[side] && old && now - old.seen < 480)
        next[side] = { ...old, visible: false, weight: clamp((480 - (now - old.seen)) / 340) }
    }
    records = next
    return next
  }
}

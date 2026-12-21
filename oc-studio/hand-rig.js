import { stabilizer } from './steady.js'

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

function fingers(p, up, across, palm) {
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
        clamp(middle - 0.14, 0, 1.05),
        clamp(tip - 0.1, 0, 1.3),
        clamp(bend, -0.22, 0.85),
      ])
      extension.push(stretch * (1 - opposition))
    } else {
      const open = clamp(stretch * (1 - clamp((bend - 0.45) / 1.2)))
      const base = clamp(bend - 0.08 - 0.2 * open, 0, 1.47)
      bends.push([
        base,
        clamp(middle - 0.19 * open, 0, 1.82),
        clamp(tip - 0.26 * open, 0, 1.28),
        clamp(spread, -0.48, 0.48) * open,
      ])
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

function decode(hand, side, mirror) {
  if (!hand?.world || hand.world.length !== 21 || hand.points?.length !== 21) return
  if (
    !hand.world.every((v) => v.length === 3 && v.every(Number.isFinite)) ||
    !hand.points.every((v) => v.length === 2 && v.every(Number.isFinite))
  )
    return
  const world = hand.world.map(([x, y, z]) => [mirror ? -x : x, -y, -z])
  const points = hand.points.map(([x, y]) => [mirror ? 1 - x : x, y])
  const up = unit(
    [0, 1, 2].map((i) => (world[5][i] + world[9][i] + world[13][i] + world[17][i]) / 4 - world[0][i]),
  )
  const span = sub(world[5], world[17])
  const across = unit(sub(span, scaled(up, dot(up, span))))
  if (len(span) < 1e-4 || len(cross(up, across)) < 0.8) return
  const palm = scaled(cross(across, up), side === 'left' ? -1 : 1)
  return { points, up, across, wrist: points[0], ...fingers(world, up, across, palm) }
}

// Retain anatomical handedness across crossed wrists. Only use proximity to
// resolve ambiguous labels, never the order of the detections in a frame.
export function handFilter() {
  let records = {},
    mirrored
  const steady = stabilizer()
  return (detections, now, mirror = true, stability) => {
    if (mirror !== mirrored) {
      records = {}
      steady.clear()
    }
    mirrored = mirror
    const next = {}
    for (const raw of [...detections].sort((a, b) => b.confidence - a.confidence)) {
      if (!['Right', 'Left'].includes(raw.label) || !Number.isFinite(raw.confidence)) continue
      let side = (raw.label === 'Left') !== mirror ? 'left' : 'right'
      if (raw.confidence < 0.76 && raw.points?.[0]) {
        const d = sides.map((key) => {
          const old = records[key]
          if (!old || now - old.seen > 320 || next[key]) return Infinity
          const [x, y] = raw.points[0]
          return Math.hypot(old.wrist[0] - (mirror ? 1 - x : x), old.wrist[1] - y)
        })
        if (Math.min(...d) < 0.17 && Math.abs(d[0] - d[1]) > 0.06) side = d[0] < d[1] ? 'right' : 'left'
      }
      if (next[side]) continue
      const decoded = decode(raw, side, mirror)
      if (!decoded) continue
      const old = records[side]
      if (stability != null) {
        decoded.bends = decoded.bends.map((b, i) => steady.vector(side + i, b, now, stability, 0.78))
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

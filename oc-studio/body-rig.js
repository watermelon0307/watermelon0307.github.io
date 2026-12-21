import { stabilizer } from './steady.js'
import { sides } from './hand-rig.js'

const aliases = {
  hips: ['hips', 'pelvis', 'hip', '骨盆', '下半身', '腰'],
  spine: ['spine', 'spine01', '腹部', '上半身', '脊椎'],
  chest: ['chest', 'spine1', 'spine02', '胸部', '胸', '上半身2'],
  upperChest: ['upperchest', 'spine2', 'spine03', '上胸部', '上半身3'],
  UpperLeg: ['upperleg', 'upleg', 'thigh', '大腿', '足', '脚'],
  LowerLeg: ['lowerleg', 'leg', 'shin', 'calf', '小腿', 'ひざ', '膝'],
  Foot: ['foot', 'ankle', '足首', '腳踝', '脚踝', '腳'],
  Toes: ['toe', 'toes', 'toebase', 'つま先', '腳趾', '脚趾'],
}
export const bodySlots = {
  hips: '骨盆',
  spine: '脊柱',
  chest: '胸部',
  upperChest: '上胸部',
}
for (const s of sides) {
  for (const [key, label] of Object.entries({
    UpperLeg: '大腿',
    LowerLeg: '小腿',
    Foot: '腳踝',
    Toes: '腳趾',
  }))
    bodySlots[s + key] = (s === 'left' ? '左' : '右') + label
}
function recognize(name) {
  const n = name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s._:\-/]/g, '')
    .replace(/^(?:mixamorig\d*|jbip|bip\d*|ccbase|def|org)/, '')
  for (const [k, list] of Object.entries(aliases)) {
    for (const v of list) {
      if (k[0] === k[0].toLowerCase()) {
        if (n === v || n === 'c' + v) return k
      } else {
        if (n === 'l' + v || n === 'left' + v || n === '左' + v || n === v + 'l' || n === v + 'left')
          return 'left' + k
        if (n === 'r' + v || n === 'right' + v || n === '右' + v || n === v + 'r' || n === v + 'right')
          return 'right' + k
      }
    }
  }
}
// Arms share the hand mapping. Never apply two different solvers to one bone.
export function matchBody(joints, hand, head, manual = {}) {
  const used = new Set([head, ...Object.values(hand.links)])
  const links = {},
    auto = {}
  joints.forEach(({ name }, i) => {
    const key = recognize(name)
    if (key && auto[key] == null) auto[key] = i
  })
  for (const key of Object.keys(bodySlots)) {
    const id = manual[key]
    if (Number.isInteger(id) && joints[id] && !used.has(id)) {
      links[key] = id
      used.add(id)
    }
  }
  for (const key of Object.keys(bodySlots)) {
    const id = auto[key]
    if (id != null && !used.has(id) && !Object.hasOwn(manual, key)) {
      links[key] = id
      used.add(id)
    }
  }
  for (const side of sides) {
    for (const part of ['UpperArm', 'LowerArm', 'Hand']) {
      const key = side + part
      if (hand.links[key] != null) links[key] = hand.links[key]
    }
  }
  function below(k1, k2) {
    const a = joints[links[k1]]?.node
    for (let node = joints[links[k2]]?.node?.parent; node; node = node.parent) if (node === a) return true
    return false
  }
  const segments = {}
  for (const side of sides) {
    for (const [a, b] of [
      ['UpperArm', 'LowerArm'],
      ['LowerArm', 'Hand'],
      ['UpperLeg', 'LowerLeg'],
      ['LowerLeg', 'Foot'],
      ['Foot', 'Toes'],
    ]) {
      if (below(side + a, side + b)) segments[side + a] = [links[side + a], links[side + b]]
    }
  }
  const chest = links.upperChest ?? links.chest ?? links.spine
  const hips = links.hips
  const arms = sides.some((s) => segments[s + 'UpperArm'] || segments[s + 'LowerArm'])
  const legs = sides.some((s) => segments[s + 'UpperLeg'] || segments[s + 'LowerLeg'])
  const active = arms || legs || chest != null || hips != null
  return { links, auto, segments, active, arms, legs, chest, hips }
}
const subtract = (a, b) => a.map((v, i) => v - b[i])
const length = (a) => Math.hypot(...a)
const unit = (a) => a.map((t) => t / Math.max(length(a), 1e-6))
const mid = (a, b) => a.map((x, i) => (x + b[i]) / 2)
const dot = (a, b) => a.reduce((r, x, i) => r + x * b[i], 0)
const flipped = [
  0, 4, 5, 6, 1, 2, 3, 8, 7, 10, 9, 12, 11, 14, 13, 16, 15, 18, 17, 20, 19, 22, 21, 24, 23, 26, 25, 28, 27,
  30, 29, 32, 31,
]
const finite = (p, n) => Array.isArray(p) && p.length >= n && p.slice(0, n).every(Number.isFinite)

// Pose estimates arm depth. When a recent 21-point hand observation also
// sees the same wrist, use its more detailed image location to refine the
// elbow-to-wrist direction. Keep the depth and reject crossed or stale matches.
function refineWrist(d, elbow, wrist, hand, now, aspect) {
  if (!hand?.visible || now - hand.seen > 125 || now < hand.seen || !(aspect > 0.1 && aspect < 6)) return d
  const dx = wrist[0] - elbow[0],
    dy = (elbow[1] - wrist[1]) / aspect
  const span = Math.hypot(dx, dy)
  const projected = Math.hypot(d[0], d[1])
  if (span < 0.027 || projected < 0.024) return d
  const anchor = hand.points[0]
  const x = anchor[0] - wrist[0],
    y = (wrist[1] - anchor[1]) / aspect
  const residual = Math.hypot(x, y) / span
  if (!(residual < 0.34)) return d
  const gain = 0.76 * (1 - (residual / 0.34) ** 2) * (1 - (now - hand.seen) / 145)
  // A bounded in-plane turn leaves the original forearm pitch intact.
  const turn = Math.atan2(dx * y - dy * x, span * span + dx * x + dy * y) * gain
  const a = Math.cos(turn),
    b = Math.sin(turn)
  return [a * d[0] - b * d[1], b * d[0] + a * d[1], d[2]]
}

export function bodyFilter() {
  const filter = stabilizer()
  let mirrored,
    previous = {}
  return function sample(pose, now, mirror, stability, hands = {}, aspect) {
    if (mirrored !== mirror) {
      mirrored = mirror
      previous = {}
      filter.clear()
    }
    const image = [],
      world = [],
      tracks = {}
    if (pose?.points?.length === 33 && pose?.world?.length === 33) {
      for (let i = 0; i < 33; i++) {
        const j = mirror ? flipped[i] : i
        const xy = pose.points[j],
          p = pose.world[j]
        if (!finite(xy, 3) || !finite(p, 3)) continue
        const [x, y, v] = xy
        if (v < 0.55 || x < 0 || y < 0 || x > 1 || y > 1 || length(p) > 3) continue
        image[i] = [mirror ? 1 - x : x, y, v]
        world[i] = [mirror ? -p[0] : p[0], -p[1], -p[2]]
      }
    }
    const has = (...indices) => indices.every((i) => world[i])
    function track(key, values, importance = 0.78) {
      const value = filter.vector(key, values, now, stability, importance)
      tracks[key] = { value, weight: 1, seen: now, visible: true }
    }
    for (const [side, s] of [
      ['left', 0],
      ['right', 1],
    ]) {
      for (const [key, i, j] of [
        ['UpperArm', 11, 13],
        ['LowerArm', 13, 15],
        ['UpperLeg', 23, 25],
        ['LowerLeg', 25, 27],
        ['Foot', 29, 31],
      ]) {
        if (!has(i + s, j + s)) continue
        const d = subtract(world[j + s], world[i + s])
        const len = length(d)
        if (len > 0.065 && len < 0.87) {
          const direction =
            key === 'LowerArm' ? refineWrist(d, image[i + s], image[j + s], hands[side], now, aspect) : d
          track(side + key, unit(direction), key === 'LowerArm' ? 0.98 : key === 'Foot' ? 0.62 : 0.78)
        }
      }
    }
    // Pose x runs from the character's right to its left. Ignore collapsed
    // shoulders and off-frame hips instead of rotating the entire rig on noise.
    if (has(11, 12)) {
      const across = subtract(world[11], world[12])
      let up = [0, 1, 0]
      if (has(23, 24)) {
        const d = subtract(mid(world[11], world[12]), mid(world[23], world[24]))
        if (length(d) > 0.15) up = unit(d)
      }
      if (length(across) > 0.12 && Math.abs(dot(up, unit(across))) < 0.85)
        track('chest', [...unit(across), ...up], 0.48)
    }
    if (has(23, 24)) {
      const d = subtract(world[23], world[24])
      if (length(d) > 0.075 && Math.abs(unit(d)[1]) < 0.92) track('hips', unit(d), 0.44)
    }
    // A brief interruption should not make one missing elbow snap to rest.
    for (const [k, old] of Object.entries(previous)) {
      const age = now - old.seen
      if (!tracks[k] && age < 520)
        tracks[k] = { ...old, weight: Math.min(1, (520 - age) / 360), visible: false }
    }
    previous = tracks
    return { image, tracks }
  }
}

export function bodyChannels(rig, arms = true, legs = true, torso = true) {
  const active = {}
  if (torso) {
    if (rig.hips != null) active.hips = rig.hips
    if (rig.chest != null) active.chest = rig.chest
  }
  for (const [key, pair] of Object.entries(rig.segments)) {
    if (key.endsWith('Arm') ? arms : legs) active[key] = pair[0]
  }
  return active
}

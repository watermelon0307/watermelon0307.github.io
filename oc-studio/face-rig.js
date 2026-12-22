import { median, stabilizer } from './steady.js'

// MediaPipe categories, VRM presets and user-assigned controls all use one
// normalized set of signals. Never assign an unfamiliar shape by its index.
const paired = [
  'browDown',
  'browOuterUp',
  'cheekSquint',
  'eyeBlink',
  'eyeLookDown',
  'eyeLookIn',
  'eyeLookOut',
  'eyeLookUp',
  'eyeSquint',
  'eyeWide',
  'jaw',
  'mouthDimple',
  'mouthFrown',
  'mouth',
  'mouthLowerDown',
  'mouthPress',
  'mouthSmile',
  'mouthStretch',
  'mouthUpperUp',
  'noseSneer',
]
export const native = [
  ...paired.flatMap((k) => [k + 'Left', k + 'Right']),
  'browInnerUp',
  'cheekPuff',
  'jawForward',
  'jawOpen',
  'mouthClose',
  'mouthFunnel',
  'mouthPucker',
  'mouthRollLower',
  'mouthRollUpper',
  'mouthShrugLower',
  'mouthShrugUpper',
  'tongueOut',
]
export const controls = {
  blink: '雙眼眨眼',
  eyeBlinkLeft: '左眼眨眼',
  eyeBlinkRight: '右眼眨眼',
  smile: '微笑',
  jawOpen: '張嘴',
  mouthPucker: '噘嘴',
  cheekPuff: '鼓腮',
  browUp: '挑眉',
  browDown: '皺眉',
  frown: '嘴角下垂',
  surprise: '睜大眼',
  aa: '口型 A',
  ih: '口型 I',
  ou: '口型 U',
  ee: '口型 E',
  oh: '口型 O',
  lookUp: '往上看',
  lookDown: '往下看',
  lookLeft: '往左看',
  lookRight: '往右看',
  tongueOut: '吐舌（外部追蹤）',
}
for (const key of native) controls[key] ??= key

const normalize = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s._:\-/]/g, '')
const names = new Map()
function aliases(key, ...labels) {
  for (const name of labels) names.set(normalize(name), key)
}
for (const key in controls) aliases(key, key)
for (const name of paired) {
  aliases(name + 'Left', name + 'L')
  aliases(name + 'Right', name + 'R')
}
aliases(
  'blink',
  'eyesClosed',
  'eyeBlink',
  'blinkBoth',
  'eyesBlink',
  '閉眼',
  '闭眼',
  '眨眼',
  'まばたき',
  'Fcl_EYE_Close',
)
aliases(
  'eyeBlinkLeft',
  'blinkL',
  'blinkLeft',
  'eyeClosedL',
  'winkL',
  '左眼閉合',
  '左眨眼',
  'ウィンク',
  'Fcl_EYE_Close_L',
)
aliases(
  'eyeBlinkRight',
  'blinkR',
  'blinkRight',
  'eyeClosedR',
  'winkR',
  '右眼閉合',
  '右眨眼',
  'ウィンク右',
  'Fcl_EYE_Close_R',
)
aliases('jawOpen', 'mouthOpen', 'openMouth', 'mouthWideOpen', '張嘴', '张嘴', '口開け')
aliases(
  'smile',
  'happy',
  'joy',
  'grin',
  'mouthSmile',
  '笑顔',
  '笑',
  '微笑',
  '開心',
  '开心',
  'Fcl_ALL_Joy',
  'Fcl_MTH_Smile',
)
aliases('frown', 'sad', 'sorrow', 'mouthFrown', '悲傷', '悲伤', '口角下げ', 'Fcl_ALL_Sorrow')
aliases('surprise', 'surprised', 'eyeWide', '驚訝', '惊讶', 'びっくり', 'Fcl_ALL_Surprised')
aliases('browDown', 'browsDown', 'angry', '生氣', '生气', '怒り', 'Fcl_ALL_Angry')
aliases('browUp', 'browsUp', 'browRaise', '挑眉', 'Fcl_BRW_Up')
aliases('mouthPucker', 'pucker', 'pout', '噘嘴', '嘟嘴')
aliases('cheekPuff', 'puff', '鼓腮')
for (const [key, letter, kana] of [
  ['aa', 'A', 'あ'],
  ['ih', 'I', 'い'],
  ['ou', 'U', 'う'],
  ['ee', 'E', 'え'],
  ['oh', 'O', 'お'],
])
  aliases(key, letter, kana, 'mouth' + letter, 'Fcl_MTH_' + letter, 'viseme_' + key, 'viseme_' + letter)

export function recognize(name) {
  const key = normalize(name).replace(/^(?:blendshape\d*|arkit|facemesh|vrcv)/, '')
  return names.get(key)
}
export function matchModel(model, changes = {}) {
  const auto = model.shapes.map(({ name }) => recognize(name))
  const links = auto.map((key, i) => {
    if (model.shapes[i].available === false) return null
    const manual = changes[i]
    if (manual === 'off') return null
    if (Object.hasOwn(controls, manual)) return manual
    return key
  })
  for (const [i, shape] of model.shapes.entries()) {
    // Switching off an independent key must not re-enable a preset that
    // writes to the exact same mesh slot. A manual preset remains possible.
    if (!changes[i] && shape.alternatives?.some((j) => auto[j] && model.shapes[j]?.available !== false))
      links[i] = null
  }
  // On most VRMs blink and blinkLeft/Right share the same two eyelid meshes.
  // Suppress the shared preset when both individual eyes are available.
  if (links.includes('eyeBlinkLeft') && links.includes('eyeBlinkRight'))
    links.forEach((key, i) => {
      if (key === 'blink' && !changes[i]) links[i] = null
    })
  const head = model.joints.findIndex(({ name }) =>
    /^(?:mixamorig\d*|jbipc|bip\d*|bip|def|ccbase)?(?:head|頭|头)$/.test(normalize(name)),
  )
  return { links, auto, head, count: links.filter(Boolean).length }
}

const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n))
const degree = 180 / Math.PI
export function orientation(r) {
  if (!r || !r.every(Number.isFinite)) return [0, 0, 0]
  // In the column-major transformation matrix these are m00, m10, m20, m21, m22.
  return [Math.atan2(r[3], r[4]), Math.asin(clamp(-r[2], -1, 1)), Math.atan2(r[1], r[0])].map(
    (v) => v * degree,
  )
}
const mirrorName = (key) =>
  key.endsWith('Left') ? key.slice(0, -4) + 'Right' : key.endsWith('Right') ? key.slice(0, -5) + 'Left' : key
const channels = native.map((key) => [key, mirrorName(key)])

// Keep the fast part of a blink while filtering tiny variations between frames.
// Calibrating replaces the neutral baseline, it never retains the picture.
export function faceFilter(precise = false) {
  let neutral,
    last,
    previous = 0,
    mirrored,
    seen = -Infinity
  const steady = stabilizer()
  const baseline = []
  const smooth = {}
  const angles = [0, 0, 0]
  function calibrate() {
    if (!last) return false
    if (precise) {
      if (baseline.length < 6) return false
      const rest = baseline.map(({ result }) => result)
      neutral = {
        scores: Object.fromEntries(native.map((k) => [k, median(rest.map((t) => t.scores[k] || 0))])),
        rotation: [0, 1, 2, 3, 4].map((i) => median(rest.map((t) => t.rotation?.[i] || 0))),
      }
      steady.clear()
    } else neutral = last
    previous = 0
    return true
  }
  function sample(result, now, { mirror = true, gain = 1, stability = 0.64 } = {}) {
    last = result
    if (precise) {
      if (mirrored !== mirror || now - seen > 350) {
        steady.clear()
        baseline.length = 0
      }
      mirrored = mirror
      if (result) {
        baseline.push({ result, now })
        while (baseline.length > 12 || (baseline.length > 6 && now - baseline[0].now > 850)) baseline.shift()
      }
    }
    const dt = previous ? clamp(now - previous, 1, 160) : 500
    previous = now
    if (result) seen = now
    // Ignore a one-frame drop. Decay to neutral on sustained loss.
    const hold = !result && now - seen < 160
    const approach = (a, b, tau) => (hold ? a : a + (b - a) * (1 - Math.exp(-dt / tau)))
    const val = {}
    for (const [key, opposite] of channels) {
      const source = mirror ? opposite : key
      const raw = result?.scores[source] || 0
      const blink = key.startsWith('eyeBlink')
      const floor = neutral
        ? Math.min(0.94, neutral.scores[source] || 0)
        : blink
          ? 0.23
          : key === 'jawOpen'
            ? 0.042
            : 0.038
      let v = clamp((raw - floor) / Math.max(0.18, 1 - floor))
      if (blink) v = clamp(v * 1.2)
      const rate = !result ? 92 : blink ? 20 : key === 'jawOpen' ? 34 : 54
      smooth[key] =
        precise && result
          ? steady.vector(key, [v], now, stability, blink ? 3.5 : key === 'jawOpen' ? 2.2 : 1.6)[0]
          : approach(smooth[key] || 0, v, rate)
      val[key] = clamp(smooth[key] * gain)
    }
    const rot = orientation(result?.rotation)
    const base = orientation(neutral?.rotation)
    for (let i = 0; i < 3; i++) {
      const value = result ? (((rot[i] - base[i] + 540) % 360) - 180) * (mirror && i ? -1 : 1) : 0
      const limit = [31, 52, 40][i]
      const angle = clamp(value, -limit, limit)
      angles[i] =
        precise && result
          ? steady.vector('angle' + i, [angle], now, stability, 0.027)[0]
          : approach(angles[i], angle, result ? 64 : 100)
    }
    const avg = (name) => (val[name + 'Left'] + val[name + 'Right']) / 2
    val.blink = avg('eyeBlink')
    val.smile = avg('mouthSmile')
    val.frown = avg('mouthFrown')
    val.surprise = avg('eyeWide')
    val.browUp = Math.max(val.browInnerUp, avg('browOuterUp'))
    val.browDown = avg('browDown') * (1 - val.smile)
    const open = clamp(val.jawOpen * 1.65) * (1 - val.mouthClose)
    const round = Math.max(val.mouthFunnel, val.mouthPucker)
    const spread = Math.max(avg('mouthStretch'), val.smile * 0.65)
    val.oh = open * round
    val.ou = (1 - open) * round
    val.aa = open * (1 - round) * (1 - spread)
    val.ih = spread * (1 - round) * (1 - open) * clamp(open * 3)
    val.ee = spread * (1 - round) * open
    val.lookUp = avg('eyeLookUp') * (1 - val.blink)
    val.lookDown = avg('eyeLookDown') * (1 - val.blink)
    val.lookLeft = (val.eyeLookOutLeft + val.eyeLookInRight) * 0.5 * (1 - val.blink)
    val.lookRight = (val.eyeLookInLeft + val.eyeLookOutRight) * 0.5 * (1 - val.blink)
    return { values: val, angles: [...angles] }
  }
  return { sample, calibrate, ready: () => !!last && (!precise || baseline.length >= 6) }
}

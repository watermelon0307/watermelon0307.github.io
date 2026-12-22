import { faceFilter } from './face-rig.js'
import { handFilter, sides } from './hand-rig.js'
import { bodyFilter } from './body-rig.js'

function faceScale(face) {
  const p = face?.landmarks
  const [w, h] = face?.frame ?? []
  if (p?.length !== 478 * 3 || !w || !h || face.quality < 0.48) return
  const axis = (i) => (p[362 * 3 + i] + p[263 * 3 + i] - p[33 * 3 + i] - p[133 * 3 + i]) * 0.5
  const scale = Math.hypot(axis(0), (axis(1) * h) / w, axis(2)) / 0.063
  if (scale > 0.19 && scale < 7) return scale
}

// Update a channel only for a new observation of that channel. A faster
// face detector must not repeatedly smooth one stale hand or skeleton.
export function signals(precise, professional) {
  let face = professional ?? faceFilter(precise),
    palms = handFilter(),
    body = bodyFilter()
  let facial = { values: {}, angles: [0, 0, 0] },
    hands = {},
    posture = { image: [], tracks: {} }
  let lastFace = -Infinity,
    mirrored,
    visible = false,
    scale
  const elapsed = { face: 0, hands: 0, pose: 0 }
  let seen = { face: -Infinity, hands: -Infinity, pose: -Infinity }
  function sample(data, now, settings) {
    const { mirror, stability } = settings
    if (mirrored !== mirror) {
      mirrored = mirror
      scale = undefined
      hands = {}
      posture = { image: [], tracks: {} }
      visible = false
      lastFace = -Infinity
      seen = { face: -Infinity, hands: -Infinity, pose: -Infinity }
    }
    const input = (kind) => Object.hasOwn(data, kind)
    // A slow lane can still be healthy. Allow up to two processing periods
    // before treating silence as loss. An explicit empty detection is immediate.
    const expired = (kind) => now - seen[kind] > Math.min(6000, Math.max(750, elapsed[kind] * 2.5))
    for (const k of ['face', 'hands', 'pose'])
      if (input(k)) {
        elapsed[k] = Number.isFinite(seen[k]) ? now - seen[k] : settings.delay || 0
        seen[k] = now
      }
    if (input('face') || expired('face')) {
      visible = professional ? professional.valid(data.face) : !!data.face
      if (visible) {
        lastFace = now
        const measure = faceScale(data.face)
        if (measure) scale = scale ? scale * 0.7 + measure * 0.3 : measure
      }
      facial = face.sample(data.face || null, now, settings)
    }
    if (input('hands') || expired('hands'))
      hands = palms(data.hands || [], now, mirror, precise ? stability : undefined, {
        aspect: settings.aspect,
        fingers: settings.fingers,
        fingerDetail: settings.fingerDetail,
        faceScale: now - lastFace < 450 ? scale : undefined,
      })
    if (input('pose') || expired('pose'))
      posture = body(data.pose || null, now, mirror, stability, hands, settings.aspect)
    return {
      ...facial,
      at: now,
      faceVisible: visible,
      faceActive: visible || now - lastFace < 650,
      hands,
      body: posture,
      handGain: settings.handGain,
    }
  }
  return {
    sample,
    calibrate: () => visible && face.calibrate(),
    ready: () => visible && face.ready(),
  }
}
export function visibility(frame, handRig, channels) {
  const hands = sides.some((s) => frame.hands[s]?.visible && handRig[s])
  const body = Object.keys(channels).some((key) => frame.body.tracks[key]?.visible)
  return { hands, body, any: frame.faceVisible || hands || body }
}

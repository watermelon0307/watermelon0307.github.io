import { faceFilter } from './face-rig.js'
import { handFilter, sides } from './hand-rig.js'
import { bodyFilter } from './body-rig.js'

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
    visible = false
  const elapsed = { face: 0, hands: 0, pose: 0 }
  let seen = { face: -Infinity, hands: -Infinity, pose: -Infinity }
  function sample(data, now, settings) {
    const { mirror, stability } = settings
    if (mirrored !== mirror) {
      mirrored = mirror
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
      if (visible) lastFace = now
      facial = face.sample(data.face || null, now, settings)
    }
    if (input('hands') || expired('hands'))
      hands = palms(data.hands || [], now, mirror, precise ? stability : undefined)
    if (input('pose') || expired('pose')) posture = body(data.pose || null, now, mirror, stability)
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

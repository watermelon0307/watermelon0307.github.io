import test from 'node:test'
import assert from 'node:assert/strict'
import { FaceTrackingEngine } from '../../oc-studio/pro/engine.ts'
import { parseProfile } from '../../oc-studio/pro/profiles.ts'
import { defaultOptions, newProfile } from '../../oc-studio/pro/types.ts'
import { handFilter } from '../../oc-studio/hand-rig.js'
import { handRegions, restoreCrops } from './precision-crop.js'
import { bodyFilter } from '../../oc-studio/body-rig.js'
import { signals } from '../../oc-studio/signals.js'

const close = (a, b, d = 0.00001) => assert.ok(Math.abs(a - b) < d, a + ' ≠ ' + b)
const settings = { gain: 1, mirror: false, stability: 0 }
function mesh({
  eye = 0.03,
  left = 0,
  right = 0,
  brow = 0,
  lip = 0.001,
  roll = 0,
  zoom = 1,
  offset = 0.0,
  quality = 1,
  yaw = 0,
} = {}) {
  const points = new Float32Array(478 * 3)
  const point = (id, x, y) => {
    points[3 * id] = 0.5 + offset + zoom * (x * Math.cos(roll) - y * Math.sin(roll))
    points[3 * id + 1] = 0.5 + (zoom * (x * Math.sin(roll) + y * Math.cos(roll)) * 4) / 3
  }
  point(10, 0, -0.27)
  point(152, 0, 0.314)
  for (const [id, x] of [
    [33, -0.155],
    [133, -0.055],
    [362, 0.055],
    [263, 0.155],
    [468, -0.105],
    [473, 0.105],
  ])
    point(id, x, -0.08)
  for (const [i, x] of [
    [296, 0.08],
    [334, 0.13],
    [105, -0.13],
    [66, -0.08],
  ])
    point(i, x, -0.131 - (x > 0 ? brow : 0))
  for (const [top, bottom, x] of [
    [385, 380, 0.084],
    [386, 374, 0.105],
    [387, 373, 0.126],
    [160, 144, -0.126],
    [159, 145, -0.105],
    [158, 153, -0.084],
  ]) {
    const half = (x > 0 ? eye : 0.03) * 0.5
    point(top, x, -0.08 - half)
    point(bottom, x, -0.08 + half)
  }
  for (const [top, bottom, x] of [
    [13, 14, 0],
    [82, 87, -0.018],
    [312, 317, 0.018],
  ]) {
    point(top, x, 0.116 - lip / 2)
    point(bottom, x, 0.116 + lip / 2)
  }
  point(291, 0.075, 0.116 - left)
  point(61, -0.075, 0.116 - right)
  return {
    source: 'camera',
    frame: [800, 600],
    quality,
    landmarks: points,
    angles: [0, yaw, 0],
    scores: { eyeBlinkLeft: 0.03, eyeBlinkRight: 0.03, jawOpen: 0.007 },
  }
}

function calibrated() {
  const engine = new FaceTrackingEngine()
  for (let i = 0; i < 10; i++) engine.sample(mesh({ eye: i === 1 ? 0.003 : 0.03 }), i * 33, settings)
  assert.ok(engine.calibrate())
  close(engine.profile.rest.neutral.lidGapLeft, 0.3)
  return engine
}
test('Calibrated eyelids, lip opening and asymmetric corners respond continuously in head-local space', () => {
  const engine = calibrated()
  const neutral = engine.sample(mesh({ roll: 0.28, zoom: 0.72, offset: 0.08 }), 425, settings).values
  for (const key of ['eyeBlinkLeft', 'mouthSmileLeft', 'jawOpen', 'browOuterUpLeft', 'mouthFrownRight'])
    close(neutral[key], 0)
  let previous = 0
  for (let i = 1; i <= 5; i++) {
    const from = mesh({
      eye: 0.03 - 0.004 * i,
      left: 0.002 * i,
      right: -0.0015 * i,
      brow: 0.002 * i,
      lip: 0.001 + 0.003 * i,
      roll: 0.19,
      zoom: 0.87,
    })
    const { values: v } = engine.sample(from, 500 + i * 33, settings)
    assert.ok(v.eyeBlinkLeft > previous && v.eyeBlinkRight === 0)
    previous = v.eyeBlinkLeft
    assert.ok(v.mouthSmileLeft > 0 && v.mouthSmileRight === 0 && v.mouthFrownRight > 0)
    assert.ok(v.browOuterUpLeft > 0 && v.browOuterUpRight === 0 && v.jawOpen > 0)
  }
  const mirrored = engine.sample(mesh({ eye: 0.002, left: 0.025 }), 738, { ...settings, mirror: true }).values
  assert.ok(mirrored.eyeBlinkRight > 0.4 && mirrored.eyeBlinkLeft === 0 && mirrored.mouthSmileRight > 0.2)
})
test('Detail fusion respects confidence, off-axis views, external coefficients and opt-out', () => {
  const engine = calibrated()
  const sample = (options) => engine.sample(mesh({ left: 0.03, eye: 0.01, ...options }), 500, settings).values
  assert.equal(sample({ yaw: 65 }).mouthSmileLeft, 0)
  assert.equal(sample({ quality: 0.3 }).mouthSmileLeft, 0)
  engine.profile.settings.detail = 0
  assert.equal(sample({}).mouthSmileLeft, 0)
  engine.profile.settings.detail = 1
  close(
    engine.sample(
      { scores: { jawOpen: 0.58 }, source: 'arkit', quality: 1, angles: [0, 0, 0] },
      600,
      settings,
    ).values.jawOpen,
    (0.58 - 0.007) / 0.993,
  )
})
test('Only neutral scalars and bounded contact/detail options persist, including on old profiles', () => {
  const source = calibrated().profile
  Object.assign(source.settings, { clearance: 7, detail: -3, fingerDetail: 0.45, contact: false })
  const stored = JSON.parse(JSON.stringify(source))
  const result = parseProfile(stored, source.model, source.device, 5, 5)
  assert.equal(result.settings.clearance, 1)
  assert.equal(result.settings.detail, 0)
  assert.equal(result.settings.contact, false)
  assert.equal(result.settings.fingerDetail, 0.45)
  assert.equal(result.rest.neutral.lidGapRight, source.rest.neutral.lidGapRight)
  assert.ok(!JSON.stringify(result).includes('landmarks'))
  const profile = newProfile('', 'default', 'v6')
  profile.settings = {}
  assert.deepEqual(parseProfile(profile, '', 'default', 0, 0).settings, defaultOptions())
})

function palm({ angles = [0, 0, 0], scale = 1, fan = 0, near = 0.4, aspect = 1 } = {}) {
  const world = [
    [0, 0, 0],
    [0.024, -0.014, -0.005],
    [0.042, -0.038, -0.01],
    [0.065, -0.053, -0.012],
    [0.08, -0.066, -0.01],
  ]
  for (let i = 0; i < 4; i++) {
    let x = 0.033 - 0.022 * i,
      y = -0.072,
      z = 0,
      a = 0
    world.push([x, y, z])
    for (const bend of angles) {
      a += i === 0 ? (bend * Math.PI) / 180 : 0
      x += fan * 0.005
      y -= 0.027 * Math.cos(a)
      z -= 0.027 * Math.sin(a)
      world.push([x, y, z])
    }
  }
  return {
    label: 'Right',
    confidence: 0.98,
    world,
    points: world.map(([x, y]) => [near + x * scale, 0.55 + y * scale * aspect]),
  }
}
test('Micro bends on an individual joint survive the open-hand noise floor without lateral crosstalk', () => {
  const decode = (angles) => handFilter()([palm({ angles })], 0, false, 0.64).right.bends
  for (let k = 0; k < 3; k++) {
    const single = [0, 0, 0]
    single[k] = 5
    const bends = decode(single)
    assert.ok(bends[1][k] > 0.068 && bends[1][k] < 0.09)
    for (let j = 0; j < 3; j++) if (j !== k) close(bends[1][j], 0)
    for (let f = 2; f <= 4; f++) for (let j = 0; j < 3; j++) close(bends[f][j], 0)
  }
  for (const tiny of [0, 0.4, 1, -6])
    decode([tiny, tiny, tiny])[1]
      .slice(0, 3)
      .forEach((a) => close(a, 0))
  const sideways = palm()
  sideways.world[7][0] += 0.006
  assert.equal(handFilter()([sideways], 0, false, 0.5).right.bends[1][1], 0)
  const current = palm({ angles: [4, 4, 4] })
  const fine = (fingerDetail) => handFilter()([current], 0, false, 0, { fingerDetail }).right.bends[1][0]
  assert.ok(fine(0.9) > fine(0.25))
})
test('Palm scale is corrected for aspect and fingers. Invalid bones are held briefly then released', () => {
  const sample = handFilter()
  const first = sample([palm()], 0, false, 0, { aspect: 1 }).right
  close(first.depth, 0)
  close(sample([palm({ aspect: 2, angles: [43, 75, 19] })], 33, false, 0, { aspect: 2 }).right.depth, 0)
  assert.ok(sample([palm({ scale: 1.6 })], 66, false, 0, { aspect: 1 }).right.depth > 0.1)
  const corrupt = palm()
  corrupt.world[13] = corrupt.world[14]
  assert.equal(sample([corrupt], 100, false, 0.5).right.visible, false)
  assert.equal(sample([corrupt], 760, false, 0.5).right, undefined)
  assert.equal(handFilter()([{ ...palm(), confidence: 0.1 }], 0, false, 0).right, undefined)
})
test('Independent face and palm packets preserve relative depth, and never use a stale face after a mirror change', () => {
  const engine = signals(true, new FaceTrackingEngine())
  const config = { ...settings, aspect: 1 }
  engine.sample({ face: mesh() }, 0, config)
  const arm = engine.sample({ hands: [palm({ scale: 2 })] }, 32, config).hands.right
  assert.ok(arm.depth < -0.1)
  assert.ok(engine.sample({ hands: [palm({ scale: 5 })] }, 66, config).hands.right.depth > 0)
  const switched = engine.sample({ hands: [palm()] }, 100, { ...config, mirror: true }).hands
  assert.ok(!switched.right)
  close(switched.left.depth, 0)
})
test('Neutral calibration accepts only consecutive open samples, stays with the hand after mirroring and is bounded on import', () => {
  const run = handFilter()
  const open = palm({ angles: [11, 10, 14] })
  let h
  for (let i = 0; i < 5; i++) h = run([open], i * 50, false, 0).right
  assert.equal(h.neutral, undefined)
  run([], 245, false, 0)
  for (let i = 0; i < 6; i++) {
    h = run([open], 300 + i * 680, false, 0).right
    assert.equal(h.calibrationCount, i + 1)
  }
  assert.equal(h.neutral.length, 12)
  const source = newProfile('demo', 'webcam', '手部')
  source.fingers = { right: h.neutral, left: Array(12).fill(8) }
  const profile = parseProfile(source, 'demo', 'webcam', 0, 0)
  assert.deepEqual(profile.fingers.right, h.neutral)
  assert.equal(profile.fingers.left, undefined)
  const adjusted = run([open], 4000, true, 0, profile).left
  assert.equal(adjusted.physical, 'right')
  adjusted.bends[1].slice(0, 3).forEach((x) => close(x, 0))
  const bent = run([palm({ angles: [90, 87, 40] })], 4080, true, 0, profile).left
  assert.ok(bent.bends[1][1] > 1.48)
  assert.equal(bent.neutral, undefined)
})
test('Projected finger straightness attenuates excess depth while preserving fine flexion', () => {
  const tracked = (angle) =>
    handFilter()([palm({ angles: [0, 0, angle] })], 1, false, 0, { aspect: 1 }).right.bends[1][2]
  assert.ok(tracked(33) < 0.2)
  assert.ok(tracked(5) > 0.068)
  assert.ok(tracked(82) > 0.98)
})
test('Wide camera recovery uses both recent hands, maps pixels back, and never persists through loss or a camera change', () => {
  const crop = handRegions()
  const a = palm({ near: 0.2, aspect: 16 / 9, scale: 0.45 })
  const b = { ...palm({ near: 0.8, aspect: 16 / 9, scale: 0.45 }), label: 'Left' }
  crop.remember([a], 1280, 720, 30)
  assert.equal(crop.boxes(1280, 720, 50), undefined)
  crop.remember([a, b], 1280, 720, 60)
  const boxes = crop.boxes(1280, 720, 90)
  assert.equal(boxes.length, 2)
  const [box] = boxes
  const points = b.points.map(([x, y]) => [(x * 1280 - box.x) / box.size / 2, (y * 720 - box.y) / box.size])
  const [restored] = restoreCrops([{ ...b, points }], boxes, 1280, 720)
  assert.equal(restored.label, b.label)
  restored.points.forEach((p, i) => p.forEach((x, j) => close(x, b.points[i][j])))
  assert.equal(crop.boxes(720, 1280, 100), undefined)
  assert.equal(crop.boxes(1280, 720, 550), undefined)
  crop.remember([a, { ...a, label: 'Left' }], 1280, 720, 700)
  assert.equal(crop.boxes(1280, 720, 750), undefined)
})
test('Full-body fusion refines a matching wrist and ignores stale, crossed and absent hand observations', () => {
  const body = { points: Array(33), world: Array(33) }
  body.points[13] = [0.5, 0.5, 0.95]
  body.points[15] = [0.7, 0.5, 0.95]
  body.world[13] = [0, 0, 0]
  body.world[15] = [0.24, 0, -0.12]
  const filter = (x, seen, visible = true) =>
    bodyFilter()(body, 300, false, 0, { left: { seen, visible, points: [[x, 0.471]] } }, 1).tracks
      .leftLowerArm.value
  const original = filter(0.7, 1)
  const refined = filter(0.7, 296)
  assert.ok(refined[1] > 0.07)
  close(refined[2], original[2])
  close(Math.hypot(...refined), 1)
  assert.deepEqual(filter(0.26, 297), original)
  assert.deepEqual(filter(0.7, 295, false), original)
})

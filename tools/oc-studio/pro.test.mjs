// Run with Node 24+ after npm ci. Inputs here are deterministic unit-test
// vectors, never installed as a camera or a production source.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Bone, Mesh, Group, Quaternion, Vector3, AnimationMixer } from 'three'
import { VRMExpressionManager, VRMExpression, VRMExpressionMorphTargetBind } from '@pixiv/three-vrm'
import { FaceTrackingEngine } from '../../oc-studio/pro/engine.ts'
import { CalibrationManager } from '../../oc-studio/pro/calibration.ts'
import { validFace } from '../../oc-studio/pro/signal-processor.ts'
import { defaultOptions, newProfile } from '../../oc-studio/pro/types.ts'
import { ProfileStore, parseProfile } from '../../oc-studio/pro/profiles.ts'
import { ParameterMapper, cleanRule, defaultRule, response } from '../../oc-studio/pro/parameter-mapper.ts'
import { scanRoles, activeRoles } from '../../oc-studio/pro/rig.ts'
import { parseCues, atTime, mouthValues } from '../../oc-studio/pro/lip-sync.ts'
import { wsAddress, readFrame, desktopSample, StudioSocket } from '../../oc-studio/pro/providers.ts'
import { PerformanceHistory, PerformanceMonitor } from '../../oc-studio/pro/performance.ts'
import { sidecar, selectModel, localName } from '../../oc-studio/pro/model-files.ts'
import { matchModel, native } from '../../oc-studio/face-rig.js'
import { bodyFilter, matchBody } from '../../oc-studio/body-rig.js'
import { matchHands } from '../../oc-studio/hand-rig.js'
import { configureExpressions } from './pro/vrm-expressions.ts'
import { AvatarController } from './pro/avatar.ts'
import { writeVRMA, readVRMA, retargetVRMA } from './pro/vrma.ts'
import { gestureTake } from './pro/gestures.ts'
import { PhysicsController } from './pro/physics.ts'
import { startTake, motionClip } from './takes.js'
import { restoreCrops } from './precision-crop.js'

const close = (a, b, delta = 1e-6) => assert.ok(Math.abs(a - b) <= delta, a + ' should be close to ' + b)
const detection = (scores = {}, extra = {}) => ({
  scores,
  source: 'arkit',
  quality: 1,
  angles: [0, 0, 0],
  ...extra,
})
const base = { stability: 0, mirror: false, gain: 1 }

test('Camera quality, malformed outputs and external transport remain distinguishable from a tracked face', () => {
  assert.equal(validFace(null), false)
  assert.equal(validFace(detection({}, { quality: 0.1 })), false)
  assert.equal(validFace(detection({}, { matrix: [NaN] })), false)
  assert.equal(validFace(detection({}, { landmarks: new Float32Array(20) })), false)
  assert.equal(readFrame({ type: 'osc', tracked: false }), null)
  assert.equal(readFrame({ type: 'unknown', scores: { jawOpen: 0.7 } }), undefined)
  assert.equal(readFrame({ type: 'face', scores: { unknown: 1 } }), undefined)
  const s = readFrame({
    type: 'arkit',
    blendShapes: { cheekPuff: 0.74, tongueOut: 2, ignored: 1, evil: NaN },
    angles: [2, 4, 5],
    position: [1, 2, 3],
  })
  assert.deepEqual(s.scores, { cheekPuff: 0.74, tongueOut: 1 })
  assert.equal(readFrame({ type: 'vmc', scores: { happy: 0.9 } }).scores.mouthSmileRight, 0.9)
  assert.throws(() => wsAddress('ws://example.com'))
  assert.throws(() => wsAddress('wss://invalid.invalid/?token=bad'))
  assert.throws(() => wsAddress('wss://a@invalid.invalid'))
  assert.equal(wsAddress('ws://[::1]:39541').port, '39541')
  assert.equal(wsAddress('wss://motion.invalid').protocol, 'wss:')
})

test('Camera pose and independent eyes, brows and mouth corners survive mapping and mirror', () => {
  const engine = new FaceTrackingEngine()
  const data = detection(
    {
      eyeBlinkLeft: 1,
      eyeLookUpRight: 0.7,
      browOuterUpRight: 0.63,
      mouthSmileLeft: 0.95,
      mouthSmileRight: 0.2,
      mouthFrownRight: 0.47,
      cheekSquintRight: 0.45,
    },
    { angles: [4, 22, 15], position: [2, 0, -40] },
  )
  let f = engine.sample(data, 12, base)
  assert.deepEqual(f.angles, [4, 22, 15])
  assert.deepEqual(f.position, [0, 0, 0])
  assert.equal(f.values.eyeBlinkLeft, 1)
  close(f.values.gazeRightY, 0.7)
  close(f.values.mouthFrownRight, 0.27)
  close(f.values.mouthSmileLeft, 0.95)
  close(f.values.browOuterUpRight, 0.63)
  close(f.values.cheekSquintRight, 0.45)
  f = engine.sample({ ...data, position: [4, 1, -36] }, 33, base)
  assert.deepEqual(f.position, [2, 1, 4])
  const mirrored = engine.sample(data, 50, { ...base, mirror: true })
  assert.deepEqual(mirrored.angles, [4, -22, -15])
  assert.equal(mirrored.values.eyeBlinkRight, 1)
  close(mirrored.values.browOuterUpLeft, 0.63)
  close(mirrored.values.mouthFrownLeft, 0.27)
  assert.equal(mirrored.values.mouthSmileLeft, 0)
  assert.ok(Object.values(mirrored.values).every(Number.isFinite))
})
test('Landmarks estimate relative 3D translation and gaze even if external translation is absent', () => {
  const f = new FaceTrackingEngine()
  function sample(offset, time) {
    const points = new Float32Array(478 * 3)
    for (const [i, x, y] of [
      [33, 0.31, 0.44],
      [133, 0.41, 0.44],
      [362, 0.59, 0.44],
      [263, 0.69, 0.44],
      [468, 0.36, 0.44],
      [473, 0.66, 0.43],
    ]) {
      points[i * 3] = x + offset
      points[i * 3 + 1] = y
    }
    return f.sample(
      { scores: {}, landmarks: points, frame: [800, 600], quality: 0.9, source: 'camera' },
      time,
      base,
    )
  }
  const a = sample(0, 1),
    b = sample(0.08, 18)
  assert.ok(a.values.gazeLeftX > 0 && a.values.gazeLeftY > 0)
  close(a.values.gazeRightX, 0, 0.0001)
  assert.ok(b.position[0] > 1.7 && b.position[0] < 1.9)
  close(b.position[1], 0)
  close(b.position[2], 0, 0.0001)
})
test('Independent One Euro channels attenuate jitter, preserve blinks, hold, decay and smoothly reacquire', () => {
  const e = new FaceTrackingEngine(),
    settings = { ...base, stability: 0.91 }
  const initial = detection()
  e.sample(initial, 1, settings)
  e.sample(
    detection({ eyeBlinkLeft: 0.81, browOuterUpLeft: 0.81, jawOpen: 0.81, eyeLookUpLeft: 0.81 }),
    18,
    settings,
  )
  const v = e.filtered
  assert.ok(
    v.eyeBlinkLeft > v.jawOpen && v.jawOpen > v.browOuterUpLeft && v.browOuterUpLeft > v.eyeLookUpLeft,
  )
  assert.ok(v.eyeBlinkLeft > 0.8)
  e.sample(null, 110, settings)
  close(e.filtered.jawOpen, v.jawOpen)
  assert.equal(e.live, false)
  for (let t = 150; t < 800; t += 40) e.sample(null, t, settings)
  assert.ok(e.filtered.jawOpen < 0.005)
  const found = detection({ jawOpen: 1 })
  const first = e.sample(found, 820, settings)
  assert.ok(first.values.jawOpen > 0 && first.values.jawOpen < 0.55)
  for (let t = 840; t <= 1100; t += 20) e.sample(found, t, settings)
  close(e.filtered.jawOpen, 1)
  assert.equal(e.ready(), true)
})
test('Ten-step calibration rejects insufficient and turned baselines and measures both turn directions', () => {
  const c = new CalibrationManager()
  c.startStep(1, 0)
  for (let i = 0; i < 12; i++) c.observe({ jawOpen: 0.2 }, i * 16, 0.3)
  assert.equal(c.finish().count, 0)
  c.startStep(1, 0)
  for (let i = 0; i < 12; i++) c.observe({ headYaw: 36 }, i * 16, 0.82)
  assert.equal(c.finish().count, 0)
  c.startStep(1, 0)
  for (let i = 0; i < 12; i++) c.observe({ headYaw: 2, headPitch: 0, jawOpen: i === 0 ? 1 : 0.12 }, i * 16, 1)
  assert.equal(c.finish().count, 3)
  close(c.rest.neutral.jawOpen, 0.12)
  c.startStep(2, 200)
  for (let i = 0; i < 100; i++) c.observe({ headYaw: i === 1 ? 165 : i % 2 ? 35 : -31 }, 201 + i * 25, 0.8)
  assert.equal(c.finish().count, 2)
  assert.deepEqual(c.rest.ranges, { headYaw: 33, headYawMinus: 33 })
  close(c.relative('headYaw', 35, 2, 60), 49.2)
  c.startStep(7, 3000)
  for (let i = 0; i < 15; i++) c.observe({ mouthSmileLeft: i % 2 ? 0.7 : 0 }, 3011 + i * 20, 0.91)
  assert.equal(c.finish().count, 1)
  assert.ok(c.relative('mouthSmileLeft', 0.65, 0, 1) > 0.85)
  c.clear()
  assert.equal(c.ready, false)
  assert.throws(() => c.startStep(9, 0))
})
test('Response curves, direction, units, gates, ranges and temporal smoothing are per input', () => {
  const key = 'headYaw',
    r = defaultRule(key)
  close(response(key, -27, r), -27)
  close(response(key, -27, { ...r, invert: true }), 27)
  close(response(key, -30, { ...r, curve: 2 }), -15)
  close(response(key, 10, { ...r, threshold: 0.3 }), 0)
  close(response(key, 20, { ...r, dead: 0.5, offset: 5 }), 5)
  const tuned = cleanRule('jawOpen', {
    high: 0.5,
    from: 0.05,
    to: 0.55,
    sensitivity: 1.5,
    curve: 2,
    offset: 0.01,
    smoothing: 1,
  })
  close(response('jawOpen', 0.2, tuned), 0.24)
  const mapper = new ParameterMapper({ jawOpen: tuned })
  mapper.map({ jawOpen: 0 }, 1)
  const values = mapper.map({ jawOpen: 0.5, eyeBlinkLeft: 1 }, 18)
  assert.ok(values.jawOpen > 0.06 && values.jawOpen < 0.17)
  close(values.eyeBlinkLeft, 1)
  close(mapper.map({ jawOpen: 0.5 }, 20, true).jawOpen, 0.56)
  mapper.set('jawOpen')
  close(mapper.map({ jawOpen: 0.5 }, 32).jawOpen, 0.5)
  assert.ok(cleanRule('headRoll', { low: 100, high: -20 }).high <= 45)
})

test('Audio time cues crossfade, normalize vowels, respect camera priority and handle malformed input', () => {
  const cues = parseCues('[{"start":0,"end":0.5,"vowel":"a"},{"start":0.5,"end":1,"vowel":"U"}]')
  const phased = atTime(cues, 0.5)
  close(phased.aa, 0.5)
  close(phased.ou, 0.5)
  close(atTime(cues, 1.5).jawOpen, 0)
  assert.throws(() => parseCues('[{"start":0.5,"end":0.4,"vowel":"a"}]'))
  assert.throws(() => parseCues('[{"start":0,"end":1,"vowel":"v"}]'))
  const e = new FaceTrackingEngine()
  const voice = mouthValues({ aa: 1 })
  close(e.simulate({ jawOpen: 0.2 }, 0, voice).values.jawOpen, 0.2)
  e.profile.settings.priority = 'mix'
  close(e.simulate({ jawOpen: 0.2 }, 1, voice).values.jawOpen, 0.2 * 0.38 + 0.62)
  e.profile.settings.priority = 'voice'
  close(e.simulate({ jawOpen: 0.2 }, 2, voice).values.jawOpen, 1)
  e.profile.settings.priority = 'face'
  close(e.mix({}, voice, false).values.jawOpen, 1)
})

test('Camera profiles migrate provisional edits once and isolate cameras, models and users', () => {
  const data = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { setItem: (k, v) => data.set(k, v), getItem: (k) => data.get(k) },
  })
  try {
    const provisional = new ProfileStore('model', 'default', 5, 6)
    provisional.rename('舞台')
    const first = provisional.identify('front')
    first.current.rest.neutral.jawOpen = 0.09
    first.save()
    assert.equal(first.current.label, '舞台')
    first.add('第二位')
    assert.equal(first.current.rest.neutral.jawOpen, undefined)
    first.select(0)
    const other = first.identify('back')
    assert.equal(other.current.rest.neutral.jawOpen, undefined)
    assert.equal(other.identify('front').current.rest.neutral.jawOpen, 0.09)
    const exported = JSON.parse(first.export())
    assert.equal(exported.device, '')
    assert.throws(() => parseProfile(exported, 'other', 'back', 5, 6))
    exported.settings.gain = 99
    exported.mappings = { 0: 'mouthPucker', 1: 'wrong', 7: 'browDown' }
    exported.bones = { neck: -1, head: 1, rightEye: 6 }
    exported.hotkeys = [
      { key: '5', index: 2, weight: 9, hold: true },
      { key: '5', index: 3, weight: 0.3, hold: false },
    ]
    const clean = parseProfile(exported, 'model', 'back', 5, 6)
    assert.deepEqual(clean.mappings, { 0: 'mouthPucker' })
    assert.deepEqual(clean.bones, { neck: -1, head: 1 })
    assert.deepEqual(clean.hotkeys, [{ key: '5', index: 2, weight: 1, hold: true }])
    assert.equal(clean.settings.gain, 1.8)
  } finally {
    delete globalThis.localStorage
  }
})
test('A VRM chosen as generic bytes passes the picker; invalid and ambiguous local bundles fail early', async () => {
  const f = new File(
    [readFileSync(new URL('../../oc-studio/art/star-taro.vrm', import.meta.url))],
    '星芋.VRM',
    { type: 'application/octet-stream' },
  )
  const result = await selectModel([f])
  assert.equal(result.blob, f)
  assert.equal(result.name, '星芋')
  const html = readFileSync(new URL('../../oc-studio/index.html', import.meta.url), 'utf8')
  assert.doesNotMatch(html.match(/<input [^>]*id="modelFile"[^>]*>/)[0], /\baccept=/)
  assert.throws(() => localName('../mesh.bin'))
  assert.throws(() => localName('https://example.invalid/mesh.bin'))
  assert.throws(() => localName('%2e%2e%2fmodel.bin'))
  assert.throws(() => sidecar([f, f], '星芋.VRM'))
  await assert.rejects(selectModel([new File(['abc'], 'avatar.vrm')]))
  await assert.rejects(selectModel([f, f]))
  const doc = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: 4, uri: '資料%20A.bin' }],
    bufferViews: [{ buffer: 0, byteLength: 4 }],
    images: [{ uri: 'textures/image.png' }],
  }
  const json = new File([JSON.stringify(doc)], 'Avatar.gltf')
  const mesh = new File([new Uint8Array([9, 8, 7, 6])], '資料 A.bin')
  const tex = new File([new Uint8Array([1, 2, 3])], 'image.png', { type: 'image/png' })
  await assert.rejects(selectModel([json, mesh]), /缺少/)
  const packed = await selectModel([json, mesh, tex])
  const v = new DataView(await packed.blob.arrayBuffer())
  assert.equal(v.getUint32(0, true), 0x46546c67)
  assert.equal(v.getUint32(8, true), packed.blob.size)
  const obj = JSON.parse(new TextDecoder().decode(new Uint8Array(v.buffer, 20, v.getUint32(12, true))))
  assert.equal(obj.images[0].uri, undefined)
  assert.equal(obj.buffers[0].byteLength, 8)
})

function joint(name, parent, x = 0, y = 0, z = 0) {
  const node = new Bone()
  node.name = name
  node.position.set(x, y, z)
  parent?.node.add(node)
  return { name, node, home: node.position.clone() }
}

test('Avatar rotations split across head and neck without changing the final heading. Offsets, eye, jaw and resets remain independent', () => {
  const neck = joint('J_Bip_C_Neck')
  const head = joint('mixamorig:Head', neck, 0, 0.2)
  const left = joint('J_Adj_L_Eye', head, 0.06, 0.04, 0.07)
  const right = joint('rightEye', head, -0.06, 0.04, 0.07)
  const jaw = joint('下顎', head, 0, -0.07, 0)
  const joints = [head, neck, left, right, jaw]
  const roles = scanRoles(joints).mapped
  assert.deepEqual(roles, { head: 0, neck: 1, leftEye: 2, rightEye: 3, jaw: 4 })
  assert.equal(scanRoles(joints, { head: -1 }).mapped.head, undefined)
  assert.equal(activeRoles(['eyeLookOutLeft'], roles).leftEye, undefined)
  const c = new AvatarController(joints, [], [], roles, defaultOptions(), undefined, false)
  const first = {
    at: 1,
    faceVisible: true,
    faceActive: true,
    values: { gazeLeftX: 0.5, gazeRightY: 0.6, jawOpen: 0.5, jawLeft: 0.7, jawForward: 0.4 },
    angles: [0, 35, 0],
    position: [6, -4, 3],
  }
  c.apply(first)
  close(neck.node.rotation.y, (0.27 * 35 * Math.PI) / 180)
  close(head.node.getWorldQuaternion(new Quaternion()).angleTo(new Quaternion()), (35 * Math.PI) / 180)
  assert.ok(head.node.position.distanceTo(head.home) > 0.01)
  assert.ok(left.node.rotation.y > 0 && right.node.rotation.x < 0)
  assert.ok(jaw.node.rotation.x > 0 && jaw.node.position.x > 0 && jaw.node.position.z > 0)
  c.apply({ ...first, at: 17, angles: [0, -35, 0] })
  assert.ok(neck.node.rotation.y > (-0.27 * 35 * Math.PI) / 180)
  for (const j of joints) close(j.node.quaternion.length(), 1)
  c.restore()
  for (const j of joints) {
    close(j.node.position.distanceTo(j.home), 0)
    close(j.node.quaternion.angleTo(new Quaternion()), 0)
  }
})

test('VRM manager gates presets and custom keys once, clamps shared targets and avoids duplicating native and preset binds', () => {
  const mesh = new Mesh()
  mesh.morphTargetInfluences = [0, 0, 0, 0]
  const manager = new VRMExpressionManager()
  function expression(name, index) {
    const e = new VRMExpression(name)
    e.addBind(new VRMExpressionMorphTargetBind({ primitives: [mesh], index, weight: 1 }))
    manager.registerExpression(e)
    return { expression: e, name, set: (n) => manager.setValue(name, n), get: () => manager.getValue(name) }
  }
  const joy = expression('happy', 0)
  joy.expression.overrideBlink = 'blend'
  joy.expression.overrideMouth = 'block'
  joy.expression.overrideLookAt = 'block'
  const shapes = [
    joy,
    expression('mouthSmileLeft', 0),
    expression('blinkLeft', 1),
    expression('eyeBlinkLeft', 1),
    expression('aa', 2),
    expression('eyeLookOutLeft', 3),
  ]
  const protect = configureExpressions(manager, shapes)
  const rig = matchModel({ joints: [], shapes })
  assert.deepEqual(rig.links, [null, 'mouthSmileLeft', null, 'eyeBlinkLeft', 'aa', 'eyeLookOutLeft'])
  const c = new AvatarController(
    [],
    shapes,
    rig.links,
    {},
    defaultOptions(),
    { expressionManager: manager },
    false,
  )
  const frame = {
    faceActive: true,
    faceVisible: true,
    angles: [0, 0, 0],
    values: { mouthSmileLeft: 0.85, eyeBlinkLeft: 0.8, aa: 0.7, eyeLookOutLeft: 0.6 },
    weights: { 0: 0.5 },
  }
  c.apply(frame)
  manager.update()
  protect()
  assert.deepEqual(mesh.morphTargetInfluences, [0.5, 0.4, 0, 0])
  joy.expression.overrideMouth = 'none'
  manager.update()
  protect()
  assert.deepEqual(mesh.morphTargetInfluences, [1, 0.4, 0.7, 0])
  assert.equal(matchModel({ joints: [], shapes }, { 1: 'off' }).links[0], null)
  c.apply({ ...frame, weights: {} })
  manager.update()
  protect()
  assert.deepEqual(mesh.morphTargetInfluences, [0.85, 0.8, 0.7, 0.6])
  c.restore()
  manager.update()
  protect()
  assert.deepEqual(mesh.morphTargetInfluences, [0, 0, 0, 0])
})
test('Breathing and clothing springs are additive, damped, and restored without changing base rotations', () => {
  const root = joint('chest'),
    head = joint('head', root, 0, 0.2),
    hair = joint('HairFringe', head, 0, 0.1)
  const p = new PhysicsController([root, head, hair])
  p.configure({ head: 1, chest: 0 }, defaultOptions())
  assert.equal(p.info.secondary, 1)
  head.node.rotation.y = 0.45
  p.tick(0.033, false)
  assert.ok(root.node.rotation.x !== 0)
  assert.ok(Math.abs(hair.node.rotation.y) > 0.001)
  for (let i = 0; i < 100; i++) {
    p.beforeFrame()
    close(root.node.rotation.x, 0)
    close(hair.node.rotation.y, 0)
    p.tick(1 / 60, false)
    assert.ok(hair.node.quaternion.angleTo(new Quaternion()) <= 0.191)
  }
  p.beforeFrame()
  p.configure({}, undefined)
  assert.equal(p.tick(0.03, false), false)
  close(head.node.rotation.y, 0.45)
})
test('Baked clips contain only evaluated avatar channels, preserve continuity and drive a fresh mixer', () => {
  const root = new Group(),
    j = joint('head')
  root.add(j.node)
  const expr = new VRMExpression('happy')
  root.add(expr)
  const shape = { expression: expr, get: () => expr.weight }
  const record = startTake([j], [shape], [0, 0, -1], ['smile'])
  record.sample(100)
  j.node.quaternion.set(0, 0, 0, -1)
  j.node.position.y = 0.1
  expr.weight = 0.6
  record.sample(110)
  assert.equal(record.count, 1)
  assert.equal(record.duration, 0)
  record.sample(1100)
  assert.equal(record.count, 2)
  assert.equal(record.duration, 1)
  const data = record.finish()
  assert.deepEqual(Object.keys(data), ['times', 'rotations', 'positions', 'weights'])
  assert.deepEqual([...data.times], [0, 1])
  assert.equal(data.rotations.length, 1)
  close(data.rotations[0].values[7], 1)
  const clip = motionClip(data, [j], [shape], 'recorded')
  assert.equal(clip.tracks.length, 3)
  const m = new AnimationMixer(root)
  m.clipAction(clip).play()
  m.update(0.5)
  close(expr.weight, 0.3)
  close(j.node.position.y, 0.05)
})
test('Spring motion still wakes an idle viewport, identical rotations do not trigger repeated paints', () => {
  const node = new Bone()
  const vrm = { springBoneManager: { joints: new Set([{ bone: node }]) } }
  const p = new PhysicsController([], vrm)
  assert.equal(p.springsMoved(), false)
  node.rotation.z = 0.1
  assert.equal(p.springsMoved(), true)
  assert.equal(p.springsMoved(), false)
  const q = node.quaternion
  q.set(-q.x, -q.y, -q.z, -q.w)
  assert.equal(p.springsMoved(), false)
  node.rotateY(-0.2)
  assert.equal(p.springsMoved(), true)
})
test('Recording keeps 30/60 Hz measurements, drops duplicates and rejects late or invalid time', () => {
  const j = joint('head')
  for (const hz of [30, 60, 120]) {
    const take = startTake([j], [], [0], [])
    for (let k = 0; k <= 31 * hz; k++) {
      const ms = (k * 1000) / hz + 300
      take.sample(ms)
      take.sample(ms - 1)
      take.sample(NaN)
    }
    const data = take.finish()
    assert.equal(data.times.length, Math.min(60, hz) * 30 + 1)
    assert.equal(data.times.at(-1), 30)
    assert.ok(data.times.every((t, i) => i === 0 || (Number.isFinite(t) && t > data.times[i - 1])))
  }
  const jitter = startTake([j], [], [0], [])
  ;[0, 32, 67, 100, 131, 167, 199].forEach((t) => jitter.sample(t))
  assert.equal(jitter.count, 7)
})
test('Desktop takes use measured frame intervals when the UI delivers messages in bursts', () => {
  const take = startTake([joint('head')], [], [0], [])
  take.sample(340, 8020)
  take.sample(441, 8050)
  take.sample(441.3, 8090)
  take.sample(442, 8120)
  take.sample(445, 8090)
  take.sample(490, 1e10)
  const saved = take.finish()
  assert.equal(saved.times.length, 5)
  assert.deepEqual(
    Array.from(saved.times, (s) => Math.round(s * 1000)),
    [0, 30, 70, 100, 150],
  )
  assert.equal(JSON.stringify(saved).includes('8020'), false)
})
test('Paired hand tracking requires a loopback connection and an explicit request, and drops invalid geometry', () => {
  const hand = {
    label: 'Left',
    confidence: 0.92,
    points: Array.from({ length: 21 }, () => [0.3, 0.4]),
    world: Array.from({ length: 21 }, () => [0.02, -0.01, 0.1]),
  }
  const frame = {
    type: 'face',
    provider: 'oc-desktop',
    inferenceMs: 37,
    elapsedMs: 800,
    hands: [
      { ...hand, extra: 'ignore' },
      { ...hand, label: 'Right' },
    ],
    tracked: false,
  }
  const both = desktopSample(frame, true)
  assert.equal(both.hands.length, 2)
  assert.equal(both.hands[0].extra, undefined)
  assert.equal(both.sourceMs, 800)
  assert.equal(both.detector, 37)
  assert.equal(readFrame(frame), null)
  assert.equal(desktopSample(frame, false).hands, undefined)
  assert.equal(desktopSample({ ...frame, provider: 'osc' }, true), undefined)
  assert.equal(desktopSample({ ...frame, hands: [] }, true).hands.length, 0)
  assert.equal(desktopSample({ ...frame, hands: [hand, hand, hand] }, true), undefined)
  for (const invalid of [
    { label: 'both' },
    { confidence: NaN },
    { confidence: 0.2 },
    { world: hand.world.slice(0, 20) },
    { points: Array(21).fill([null, 0]) },
    { world: Array(21).fill([1, 2, 3]) },
  ])
    assert.equal(desktopSample({ ...frame, hands: [{ ...hand, ...invalid }] }, true), undefined)
  const client = new StudioSocket(() => {})
  assert.throws(
    () => client.connect({ url: 'wss://example.invalid', token: 'test', hands: true }, 'input'),
    /本機/,
  )
})
test('The default desktop detector reports inference separately, without sending any points or images', () => {
  const frame = {
    type: 'face',
    provider: 'oc-desktop',
    pointCount: 478,
    landmarks: [1, 2],
    image: 'skip',
    inferenceMs: 16.9,
    scores: { _neutral: 0.07, mouthPucker: 0.46, eyeBlinkRight: 0.7, eyeBlinkLeft: 0.03 },
  }
  const live = readFrame(frame)
  assert.equal(live.source, 'desktop')
  assert.equal(live.inferenceMs, 16.9)
  assert.equal(live.pointCount, 478)
  assert.equal(live.scores.eyeBlinkLeft, 0.03)
  assert.equal(live.scores.eyeBlinkRight, 0.7)
  assert.equal(live.scores._neutral, 0.07)
  assert.ok(!live.landmarks && !live.image)
  assert.equal(readFrame({ ...frame, pointCount: 459, inferenceMs: -1 }).pointCount, undefined)
  assert.equal(readFrame({ ...frame, inferenceMs: Infinity }).inferenceMs, undefined)
  assert.equal(readFrame({ ...frame, type: 'arkit' }).source, 'arkit')
  assert.equal(readFrame({ ...frame, type: 'arkit' }).inferenceMs, undefined)
})
test('Pose tracking uses connected joints, visible points and a bounded hold for occlusion', () => {
  const hips = joint('Hips')
  const thigh = joint('mixamorig:LeftUpLeg', hips, 0.1, 0)
  const shin = joint('leftLowerLeg', thigh, 0, -0.4)
  const foot = joint('左脚踝', shin, 0, -0.4)
  const hand = joint('leftHand')
  const joints = [hips, thigh, shin, foot, hand]
  const rig = matchBody(joints, matchHands(joints, {}, -1), -1)
  assert.ok(rig.legs && rig.active)
  assert.deepEqual(rig.segments.leftUpperLeg, [1, 2])
  assert.deepEqual(rig.segments.leftLowerLeg, [2, 3])
  const sample = bodyFilter()
  const points = Array(33).fill([0.4, 0.6, 0.9]),
    world = Array(33).fill([0, 0, 0])
  world[23] = [0.14, 0, 0]
  world[24] = [-0.14, 0, 0]
  world[25] = [0.14, 0.35, 0]
  world[27] = [0.33, 0.6, 0.1]
  let view = sample({ points, world }, 100, false, 0.55)
  assert.equal(view.tracks.leftLowerLeg.visible, true)
  close(view.tracks.leftUpperLeg.value[1], -1)
  points[25] = [0.5, 0.55, 0.2]
  view = sample({ points, world }, 360, false, 0.55)
  assert.equal(view.tracks.leftLowerLeg.visible, false)
  assert.ok(view.tracks.leftLowerLeg.weight > 0 && view.tracks.leftLowerLeg.weight < 1)
  assert.equal(sample(null, 700, false, 0.55).tracks.leftLowerLeg, undefined)
})
test('Wrist coordinates are projected out of detailed crops without mirroring or inventing joints', () => {
  const hand = { label: 'Right', points: Array(21).fill([0.5, 0.5]), confidence: 0.55, world: [[0.2, 0, 0]] }
  const box = { x: 184, y: 64, size: 128, wrist: [248, 128], side: 'Left' }
  const [m] = restoreCrops([hand], [box], 1000, 500)
  assert.deepEqual(m.points[0], [0.248, 0.256])
  assert.equal(m.label, 'Left')
  assert.equal(m.world, hand.world)
  assert.equal(restoreCrops([hand], [{ ...box, wrist: [0, 0] }], 1000, 500).length, 0)
})
test('Performance export contains timings only and no invented values when idle or on an external source', () => {
  const p = new PerformanceMonitor({ getContext: () => null })
  assert.deepEqual(p.stats(0), { tracked: null, render: null, latency: null })
  for (let k = 0; k < 25; k++) {
    p.observe({ kind: 'face', start: k * 40, delay: 24, detector: 18, width: 640, height: 480 }, k * 40 + 24)
    p.render(k * 40 + 31)
  }
  assert.deepEqual(p.stats(999), { tracked: 25, render: 25, latency: 31 })
  const report = p.history.report(1000)
  assert.equal(report.faceDispatchToRenderMs.median, 31)
  assert.equal(report.channels[0].inferenceMs.p95, 18)
  assert.equal(p.stats(4000).latency, null)
  p.reset()
  p.observe({ kind: 'external', start: 0, delay: 0 }, 4100)
  p.render(4110)
  assert.equal(p.history.report(4120).faceDispatchToRenderMs, null)
  assert.equal(p.history.report(35000).channels.length, 0)
  assert.deepEqual(new PerformanceHistory().report(3560).channels, [])
})
test('Distributed VRM is an actual self-contained humanoid with complete asymmetric bindings', () => {
  const file = readFileSync(new URL('../../oc-studio/art/star-taro.vrm', import.meta.url))
  assert.equal(file.readUInt32LE(8), file.length)
  const doc = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)))
  const extension = doc.extensions.VRMC_vrm
  assert.equal(extension.specVersion, '1.0')
  assert.equal(extension.meta.licenseUrl, 'https://vrm.dev/licenses/1.0/')
  assert.deepEqual(Object.keys(extension.expressions.custom).sort(), [...native].sort())
  for (const [key, expression] of Object.entries(extension.expressions.custom)) {
    const [{ node, index, weight }] = expression.morphTargetBinds
    assert.equal(doc.meshes[doc.nodes[node].mesh].extras.targetNames[index], key)
    close(weight, 1)
  }
  assert.equal(doc.buffers.length, 1)
  assert.ok(doc.images.every((i) => !i.uri))
  for (const side of ['left', 'right']) {
    for (const bone of [
      'LowerArm',
      'Hand',
      'IndexIntermediate',
      'MiddleIntermediate',
      'RingIntermediate',
      'LittleIntermediate',
    ]) {
      const index = extension.humanoid.humanBones[side + bone].node
      assert.deepEqual(doc.nodes[index].translation.slice(1), [0, 0])
    }
  }
  const minY = Math.min(...doc.meshes.map((m) => doc.accessors[m.primitives[0].attributes.POSITION].min[1]))
  close(minY, 0)
})

test('Unconnected and voice-only inputs do not invent missing eye or gaze values', () => {
  const engine = new FaceTrackingEngine()
  const scene = engine.mix({}, mouthValues({ aa: 0.6 }), false)
  assert.ok(scene.values.jawOpen > 0)
  assert.ok(Object.values(scene.values).every(Number.isFinite))
  for (const k of [
    'lookLeft',
    'lookRight',
    'lookUp',
    'lookDown',
    'gazeLeftX',
    'gazeRightY',
    'eyeBlinkLeft',
    'eyeBlinkRight',
  ])
    assert.equal(Math.abs(scene.values[k]), 0)
  for (let i = 0; i < 10; i++) engine.sample(detection(), i * 20)
  assert.ok(engine.ready())
  engine.calibration.startStep(1, 220)
  assert.equal(engine.calibrate(), false)
  engine.reset()
  assert.equal(engine.calibration.active, false)
  assert.equal(engine.calibration.ready, false)
})
test('VRM head motion in a rotated and scaled parent reaches the raw joint once and restores its bind position', () => {
  const parent = new Group(),
    raw = joint('head')
  const normalized = joint('head')
  parent.add(raw.node)
  raw.node.position.set(0.02, 0.24, -0.02)
  parent.rotation.y = Math.PI / 2
  parent.scale.setScalar(2)
  const initial = raw.node.position.clone()
  const controller = new PhysicsController([normalized], {
    humanoid: { getRawBoneNode: () => raw.node, update() {} },
  })
  const home = normalized.node.position.clone()
  normalized.node.position.x += 0.08
  controller.updateVRM(0.016)
  close(raw.node.position.z - initial.z, 0.04)
  controller.updateVRM(0.016)
  close(raw.node.position.z - initial.z, 0.04)
  normalized.node.position.copy(home)
  controller.updateVRM(0.016)
  close(raw.node.position.distanceTo(initial), 0)
})
test('Preset arm sequences loop continuously on connected joints and refuse unattached hands', () => {
  const rest = [0, 1, 2, 3, 4, 5, 6].map((i) => ({
    p: new Vector3(i < 3 ? -0.14 - i * 0.24 : -0.68, 0.9 - (i >= 3 ? (i - 4.5) * 0.014 : 0), 0),
    local: new Quaternion(),
    q: new Quaternion(),
  }))
  const right = { upper: 0, lower: 1, wrist: 2, canReach: true, fingers: [[], [3], [4], [5], [6]] }
  assert.throws(() => gestureTake(rest, { right: { ...right, canReach: false } }, 'wave'))
  for (const kind of ['relax', 'wave', 'both']) {
    const seq = gestureTake(rest, { right }, kind)
    assert.equal(seq.times.length, 121)
    assert.equal(seq.times.at(-1), 4)
    assert.equal(seq.rotations.length, 3)
    assert.equal(seq.weights.length, 0)
    for (const rot of seq.rotations) {
      assert.ok(rot.values.every(Number.isFinite))
      const q = (i) => new Quaternion().fromArray(rot.values, 4 * i)
      for (let i = 1; i < 121; i++) {
        close(q(i).length(), 1)
        assert.ok(q(i - 1).dot(q(i)) > 0.7)
      }
      close(Math.abs(q(0).dot(q(120))), 1)
    }
  }
})

test('VRMA 1.0 uses standardized axes, LookAt and expression channels. The Pixiv loader retargets 0.x and 1.0 back to the selected VRM', async () => {
  const joints = [
    'hips',
    'spine',
    'head',
    'leftEye',
    'rightEye',
    ...['left', 'right'].flatMap((side) =>
      ['UpperLeg', 'LowerLeg', 'Foot', 'UpperArm', 'LowerArm', 'Hand'].map((k) => side + k),
    ),
  ].map((name) => ({ name, home: new Vector3(0, name === 'hips' ? 1 : 0.13, 0) }))
  const shapes = [{ name: 'aa' }, { name: 'mouthSmileLeft' }, { name: 'lookRight' }]
  const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.43)
  const angles = new Float32Array([0, 0, 0, 1, ...q.toArray()])
  const take = {
    times: new Float32Array([0, 1]),
    rotations: [
      { i: 2, values: angles },
      { i: 3, values: angles },
    ],
    positions: [
      { i: 0, values: new Float32Array([0, 1, 0, 0.14, 0.9, 0.2]) },
      { i: 2, values: new Float32Array([0, 0, 0, 0, 0, 0.1]) },
    ],
    weights: shapes.map((_, i) => ({ i, values: new Float32Array([0, 0.37 + i * 0.22]) })),
  }
  for (const version of ['0', '1']) {
    const b = await writeVRMA(take, joints, shapes, version).arrayBuffer()
    const n = new DataView(b).getUint32(12, true)
    const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n)))
    assert.ok(!doc.meshes && !doc.images && !doc.skins)
    const ext = doc.extensions.VRMC_vrm_animation
    assert.equal(ext.specVersion, '1.0')
    assert.ok(ext.lookAt && !ext.humanoid.humanBones.leftEye && !ext.expressions.preset.lookRight)
    assert.equal(doc.animations[0].channels.length, 5)
    const src = await readVRMA(b, doc)
    const vrm = {
      meta: { metaVersion: version },
      humanoid: {
        getNormalizedBoneNode: (key) => ({ name: key }),
        normalizedRestPose: { hips: { position: [0, 1, 0] } },
      },
    }
    const result = retargetVRMA(src, vrm, joints, shapes, 'test')
    assert.equal(result.unbound, 0)
    close(result.take.rotations[0].values[4], q.x)
    close(result.take.positions[0].values[3], 0.14)
    close(result.take.positions[0].values[5], 0.2)
    for (let i = 0; i < 3; i++) close(result.take.weights.find((t) => t.i === i).values[1], 0.37 + i * 0.22)
    assert.equal(retargetVRMA(src, vrm, joints, [], 'test').unbound, 2)
    await assert.rejects(readVRMA(b, { ...doc, buffers: [{ uri: 'https://example.invalid' }] }))
  }
  assert.throws(() => writeVRMA(take, joints.slice(0, 3), shapes, '1'))
})

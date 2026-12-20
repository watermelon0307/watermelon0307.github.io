import test from 'node:test'
import assert from 'node:assert/strict'
import { controls, faceFilter, matchModel, recognize } from '../../oc-studio/face-rig.js'

function model(keys, joints = []) {
  return { shapes: keys.map((name) => ({ name })), joints: joints.map((name) => ({ name })) }
}
function frame(scores = {}, rotation = [1, 0, 0, 0, 1]) {
  return { scores, rotation }
}
test('Map VRM presets without adding the common blink on top of both eyelids', () => {
  const v = matchModel(
    model(['happy', 'aa', 'blink', 'blinkLeft', 'blinkRight', 'lookDown', 'neutral'], ['hips', 'head']),
  )
  assert.deepEqual(v.links, ['smile', 'aa', null, 'eyeBlinkLeft', 'eyeBlinkRight', 'lookDown', undefined])
  assert.equal(v.head, 1)
  assert.equal(v.count, 5)
  assert.deepEqual(matchModel(model(['blink'])).links, ['blink'])
  const empty = model(['blink', 'blinkLeft', 'blinkRight'])
  empty.shapes[1].available = empty.shapes[2].available = false
  assert.deepEqual(matchModel(empty, { 1: 'eyeBlinkLeft' }).links, ['blink', null, null])
})
test('Recognize paired ARKit, common Japanese and Chinese controls, skip geometry and clothing', () => {
  for (const key of Object.keys(controls)) assert.equal(recognize(key), key)
  assert.deepEqual(
    ['eyeBlink_R', 'BlendShape1.mouthSmile_L', 'まばたき', '微笑', 'Fcl_MTH_A', 'viseme_oh'].map(recognize),
    ['eyeBlinkRight', 'mouthSmileLeft', 'blink', 'smile', 'aa', 'oh'],
  )
  assert.equal(
    matchModel(model(['Width', 'SmileShirt', 'hair', '__proto__', '0', 'faceSize'], ['Forehead', 'head_end']))
      .count,
    0,
  )
  assert.equal(matchModel(model([], ['Forehead', 'head_end'])).head, -1)
  for (const joint of ['J_Bip_C_Head', 'mixamorig:Head', '頭', 'Bip001 Head'])
    assert.equal(matchModel(model([], [joint])).head, 0)
})
test('Explicit assignments override autodetection, unknown options cannot target model attributes', () => {
  const m = model(['moon', 'blink', 'jawOpen'])
  assert.deepEqual(matchModel(m, { 0: 'smile', 1: 'off', 2: 'constructor' }).links, [
    'smile',
    null,
    'jawOpen',
  ])
})
test('Default selfie mirror reverses wink and yaw, not mouth opening', () => {
  const f = frame({ eyeBlinkLeft: 0.98, jawOpen: 0.7 }, [0.866, 0, -0.5, 0, 0.866])
  const a = faceFilter().sample(f, 40)
  const b = faceFilter().sample(f, 40, { mirror: false })
  assert.ok(a.values.eyeBlinkRight > 0.99 && b.values.eyeBlinkLeft > 0.99)
  assert.ok(a.values.eyeBlinkLeft === 0 && b.values.eyeBlinkRight === 0)
  assert.ok(a.angles[1] < -29 && b.angles[1] > 29)
  assert.ok(a.values.jawOpen === b.values.jawOpen && a.values.aa > 0.97)
})
test('Calibration removes a resting expression, higher values still animate, loss releases gracefully', () => {
  const engine = faceFilter(),
    idle = frame({ jawOpen: 0.2, mouthSmileRight: 0.35, mouthSmileLeft: 0.4 }, [1, 0, 0, 0.2, 0.98])
  assert.equal(engine.calibrate(), false)
  const a = engine.sample(idle, 10)
  assert.ok(a.values.smile > 0.29 && a.angles[0] > 9)
  assert.equal(engine.calibrate(), true)
  const b = engine.sample(idle, 50)
  assert.ok(b.values.smile < 0.002 && Math.abs(b.angles[0]) < 0.02)
  const c = engine.sample(frame({ jawOpen: 0.9 }), 170)
  assert.ok(c.values.jawOpen > 0.8)
  assert.equal(engine.sample(null, 200).values.jawOpen, c.values.jawOpen)
  assert.equal(engine.calibrate(), false)
  for (let t = 255; t < 900; t += 45) engine.sample(null, t)
  assert.ok(engine.sample(null, 930).values.jawOpen < 0.005)
})
test('Bounds, vowels and stability under extreme input', () => {
  const engine = faceFilter()
  const v = engine.sample(
    frame(Object.fromEntries(Object.keys(controls).map((k, i) => [k, i % 2 ? 3 : -0.8])), [0, 1, 0, 1, 0]),
    120,
    { gain: 1.8 },
  )
  assert.ok(Object.keys(controls).every((k) => v.values[k] >= 0 && v.values[k] <= 1))
  assert.ok(v.values.aa + v.values.ih + v.values.ee + v.values.ou + v.values.oh <= 1.000001)
  assert.ok(v.angles[0] <= 31 && Math.abs(v.angles[2]) <= 40)
})

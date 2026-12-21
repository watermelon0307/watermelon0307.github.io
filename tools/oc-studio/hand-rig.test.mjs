import test from 'node:test'
import assert from 'node:assert/strict'
import { Bone, Skeleton, Vector3, Quaternion } from 'three'
import { handFilter, matchHands, handSlots, sides } from '../../oc-studio/hand-rig.js'
import { bindHands } from './hand-pose.js'

function named(...names) {
  return names.map((name) => ({ name }))
}
test('VRM, Mixamo, Rigify, Biped and Japanese aliases only bind articulated joints', () => {
  const v = matchHands(
    named(
      'leftHand',
      'leftThumbMetacarpal',
      'leftThumbProximal',
      'leftThumbDistal',
      'mixamorig:RightHand',
      'mixamorig:RightHandIndex1',
      'DEF-f_index.02.R',
      'J_Bip_R_Index3',
      '左中指１',
      'Bip001 L Finger31',
      'CC_Base_L_Pinky3',
      'leftHair',
      'Eye.R',
      'rightHand_end',
    ),
  )
  assert.deepEqual(v.left.fingers[0], [1, 2, 3])
  assert.deepEqual(v.right.fingers[1], [5, 6, 7])
  assert.equal(v.left.wrist, 0)
  assert.equal(v.right.wrist, 4)
  assert.equal(v.left.fingers[2][0], 8)
  assert.equal(v.left.fingers[3][1], 9)
  assert.equal(v.left.fingers[4][2], 10)
  assert.equal(Object.keys(v.links).length, 11)
  const partial = matchHands(named('右手首', '右親指０', '右親指１', '右親指２', 'LeftForeArm'))
  assert.equal(partial.count, 1)
  assert.deepEqual(partial.right.fingers[0], [1, 2, 3])
  assert.equal(partial.right.canReach, false)
  assert.equal(matchHands(named('base', 'hip', 'Head', 'button')).count, 0)
})
test('Manual mappings are bounded, exclude the driven head and cannot drive the same bone twice', () => {
  const v = matchHands(
    named('leftHand', 'Other', 'head'),
    {
      leftHand: -1,
      rightHand: 1,
      rightThumbProximal: 1,
      rightThumbDistal: 2,
      leftIndexDistal: 92,
      invalid: 0,
    },
    2,
  )
  assert.deepEqual(v.links, { rightHand: 1 })
  assert.equal(v.count, 1)
  assert.equal(matchHands(named('leftHand'), { rightHand: 0 }).left, undefined)
})

// A test palm facing the viewer. All coordinates are in the same camera frame
// as HandLandmarker's output, not tied to the on-screen overlay.
function hand(label = 'Right', curl = 0, x = 0.27) {
  const points = [
    [0, 0, 0],
    [0.024, -0.014, -0.005],
    [0.042, -0.038, -0.01],
    [0.065, -0.053, -0.012],
    [0.08, -0.066, -0.01],
  ]
  for (let f = 0; f < 4; f++) {
    const pos = [0.034 - 0.022 * f, -0.072, 0]
    points.push([...pos])
    let angle = 0
    for (const a of [0.96, 1.55, 1.16]) {
      angle += a * curl
      pos[1] -= 0.027 * Math.cos(angle)
      pos[2] -= 0.027 * Math.sin(angle)
      points.push([...pos])
    }
  }
  const sign = label === 'Right' ? 1 : -1
  return {
    label,
    confidence: 0.97,
    world: points.map(([u, v, z]) => [sign * u, v, z]),
    points: points.map(([u, v]) => [x + sign * u, 0.53 + v]),
  }
}
test('Both hands retain their identities regardless of result order, mirror and crossed wrists', () => {
  const sample = handFilter()
  const a = hand('Right'),
    b = hand('Left', 1, 0.75)
  const first = sample([b, a], 100, false)
  assert.equal(first.right.gesture, '張手')
  assert.ok(first.left.bends[2][1] > 1.4)
  assert.ok(first.right.bends[2][1] < 0.02)
  const next = sample([hand('Right', 0, 0.75), hand('Left', 1, 0.25)], 200, false)
  assert.ok(next.left.bends[2][1] > 1.4)
  assert.ok(next.right.wrist[0] > 0.5)
  const mirrored = sample([a, b], 300, true)
  assert.equal(mirrored.left.gesture, '張手')
  assert.equal(mirrored.left.wrist[0], 1 - a.points[0][0])
  assert.ok(mirrored.right.bends[2][1] > 1.4)
  assert.ok(mirrored.left.across[0] < 0)
})
test('Loss and reacquisition are independent, with no stale visible hand or invalid landmarks', () => {
  const sample = handFilter()
  const a = hand(),
    b = hand('Left')
  sample([a, b], 10, false)
  const held = sample([a], 180, false)
  assert.equal(held.right.visible, true)
  assert.equal(held.left.visible, false)
  assert.ok(held.left.weight > 0 && held.left.weight < 1)
  assert.equal(sample([a], 501, false).left, undefined)
  assert.equal(sample([b], 601, false).left.visible, true)
  const invalid = hand()
  invalid.world[4][2] = NaN
  assert.deepEqual(handFilter()([invalid, { ...a, world: [] }, { ...a, label: '' }], 120), {})
})
function avatar() {
  const root = new Bone(),
    joints = []
  function make(name, parent, x, y, z) {
    const node = new Bone()
    node.name = name
    parent.add(node)
    node.position.set(x, y, z)
    joints.push({ name, node, base: node.quaternion.clone() })
    return node
  }
  for (const side of sides) {
    const s = side === 'left' ? 1 : -1
    const upper = make(side + 'UpperArm', root, s * 0.2, 1.2, 0)
    const lower = make(side + 'LowerArm', upper, s * 0.32, 0, 0)
    const wrist = make(side + 'Hand', lower, s * 0.3, 0, 0)
    const fingers = Object.keys(handSlots).slice(3)
    let joint
    fingers.forEach((key, i) => {
      const f = Math.floor(i / 3)
      joint =
        i % 3 === 0
          ? make(side + key, wrist, s * 0.09, 0, (2.5 - f) * 0.025)
          : make(side + key, joint, s * 0.032, 0, 0)
    })
  }
  root.updateMatrixWorld(true)
  const skeleton = new Skeleton(joints.map((j) => j.node))
  const layout = matchHands(joints)
  return { root, joints, skeleton, layout }
}

test('World-space wrist, two-bone reach and finger retargeting preserve arm lengths and restore pose', () => {
  const { root, joints, skeleton, layout } = avatar()
  assert.equal(layout.count, 2)
  assert.ok(layout.arms)
  const plan = bindHands(joints, [{ skeleton }])(layout, true)
  const hands = handFilter()([hand('Right', 1)], 120, false)
  plan.apply({ hands })
  root.updateMatrixWorld(true)
  const p = (i) => joints[i].node.getWorldPosition(new Vector3())
  assert.ok(Math.abs(p(0).distanceTo(p(1)) - 0.32) < 1e-6)
  assert.ok(Math.abs(p(1).distanceTo(p(2)) - 0.3) < 1e-6)
  assert.ok(p(2).z > 0.1)
  assert.ok(joints[layout.links.rightIndexIntermediate].node.quaternion.angleTo(new Quaternion()) > 1.4)
  assert.ok(plan.retained().length === 18)
  for (const { node } of joints) assert.ok(Math.abs(node.quaternion.length() - 1) < 1e-6)
  const pose = joints.map((j) => j.node.quaternion.clone())
  // Importing a frozen GLB retains inverse bind matrices, but its new
  // bounding box can change both centering and scale in the viewport.
  root.position.set(-0.48, 0.12, 0)
  root.scale.setScalar(1.23)
  root.updateMatrixWorld(true)
  const imported = joints.map(({ name, node }) => ({ node, name, base: node.quaternion.clone() }))
  const second = bindHands(imported, [{ skeleton }], root)(layout, true)
  second.apply({ hands })
  imported.forEach(({ node }, i) => assert.ok(node.quaternion.angleTo(pose[i]) < 1e-5))
  plan.restore()
  for (const { node, base } of joints) assert.ok(node.quaternion.equals(base))
})
test('With arm following off, a hand still curls. A missing hand is not committed on freeze', () => {
  const { joints, layout } = avatar()
  const plan = bindHands(joints)(layout, false),
    sample = handFilter()
  plan.apply({ hands: sample([hand('Left', 1)], 100, false) })
  assert.equal(plan.retained().length, 16)
  assert.ok(!plan.retained().includes(layout.left.upper))
  const last = sample([], 140, false)
  plan.apply({ hands: last }, true)
  assert.deepEqual(plan.retained(), [])
  for (const { node, base } of joints) assert.ok(node.quaternion.equals(base))
})

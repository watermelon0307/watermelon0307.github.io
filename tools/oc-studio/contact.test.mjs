import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Bone, Box3, Group, Quaternion, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { VRMLoaderPlugin } from '@pixiv/three-vrm'
import { matchHands } from '../../oc-studio/hand-rig.js'
import { matchBody, bodyChannels } from '../../oc-studio/body-rig.js'
import { defaultOptions } from '../../oc-studio/pro/types.ts'
import { bindHands, restPose } from './hand-pose.js'
import { bindBody } from './body-pose.js'
import { startTake } from './takes.js'
import { AvatarController } from './pro/avatar.ts'
import { ContactRig } from './pro/contact.ts'
import { SecondaryContacts } from './pro/secondary-contact.ts'
import { PhysicsController } from './pro/physics.ts'
import { bindFingerLimits } from './pro/finger-limits.ts'

const vec = () => new Vector3()
const quat = () => new Quaternion()
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, a + ' ≠ ' + b)
const pose = (x, y, sign = 1, tilt = 0, bend = 0) => ({
  wrist: [x, y],
  up: [0, Math.cos(tilt), Math.sin(tilt)],
  across: [-sign, 0, 0],
  bends: Array.from({ length: 5 }, () => [bend, bend, bend, 0]),
  weight: 1,
  visible: true,
})
function prepare(root, joints, meshes = [], vrm) {
  const rest = restPose(joints, vrm ? [] : meshes, root),
    layout = matchHands(joints)
  const ids = Object.fromEntries(joints.map(({ name }, i) => [name, i]))
  const safety = new ContactRig(joints, rest, meshes, vrm)
  const settings = defaultOptions()
  const guard = safety.bind(layout, ids, settings)
  const arms = bindHands(joints, [], root, rest)(layout, true, settings)
  const p = (i) => joints[i].node.getWorldPosition(vec())
  const q = (i) => joints[i].node.getWorldQuaternion(quat())
  return { joints, ids, layout, safety, settings, guard, arms, p, q, rest }
}

function humanoid(scale = 1) {
  const root = new Group()
  const joints = []
  function bone(name, parent, x, y, z = 0) {
    const b = new Bone()
    b.name = name
    b.position.set(x, y, z)
    parent.add(b)
    joints.push({ node: b, name, home: b.position.clone() })
    return b
  }
  const hips = bone('hips', root, 0, 0.86)
  const chest = bone('chest', hips, 0, 0.36)
  const neck = bone('neck', chest, 0, 0.205)
  bone('head', neck, 0, 0.09)
  for (const side of ['left', 'right']) {
    const s = side === 'left' ? 1 : -1
    const upper = bone(side + 'UpperArm', chest, s * 0.185, 0.14)
    const fore = bone(side + 'LowerArm', upper, s * 0.29, 0)
    const hand = bone(side + 'Hand', fore, s * 0.27, 0)
    const leg = bone(side + 'UpperLeg', hips, s * 0.107, -0.013)
    bone(side + 'LowerLeg', leg, 0, -0.43)
    for (const [f, id] of ['Index', 'Middle', 'Ring', 'Little'].entries()) {
      const prox = bone(side + id + 'Proximal', hand, s * 0.085, 0, 0.02 * (1.5 - f))
      const mid = bone(side + id + 'Intermediate', prox, s * 0.04, 0)
      bone(side + id + 'Distal', mid, s * 0.025, 0)
    }
  }
  root.scale.setScalar(scale)
  root.position.set(0.27, -0.3, 0.28)
  root.updateMatrixWorld(true)
  return prepare(root, joints)
}

test('A scale-independent torso contact alters rotations only, never stretches the arm or changes the hand pose', () => {
  for (const s of [0.15, 1, 4]) {
    const { layout, ids, joints, arms, guard, settings, p, q } = humanoid(s)
    const { upper, lower, wrist } = layout.left
    const frame = { hands: { left: pose(0.496, 0.8, 1, -1.28, 0.27) } }
    frame.hands.left.depth = -0.23
    arms.apply(frame)
    const before = p(wrist),
      palm = q(wrist)
    const finger = joints[ids.leftIndexIntermediate].node.quaternion.clone()
    const chest = p(ids.chest)
    settings.contact = false
    guard.apply(frame)
    close(p(wrist).distanceTo(before), 0)
    settings.contact = true
    guard.apply(frame)
    assert.ok(p(wrist).distanceTo(before) > s * 0.001)
    assert.ok(p(wrist).distanceTo(chest) > before.distanceTo(chest))
    close(p(upper).distanceTo(p(lower)), s * 0.29)
    close(p(lower).distanceTo(p(wrist)), s * 0.27)
    close(q(wrist).angleTo(palm), 0)
    close(joints[ids.leftIndexIntermediate].node.quaternion.angleTo(finger), 0)
    const corrected = p(wrist)
    arms.apply(frame)
    guard.apply(frame)
    close(corrected.distanceTo(p(wrist)), 0)
    arms.restore()
    for (const { node, home } of joints) {
      close(node.quaternion.angleTo(quat()), 0)
      close(node.position.distanceTo(home), 0)
    }
  }
})
test('No correction on unconstrained input, a missing arm chain, arm tracking off or final tracking loss', () => {
  const { safety, guard, layout, arms, ids, joints } = humanoid()
  const frame = { hands: { left: pose(0.95, 0.67) } }
  arms.apply(frame)
  const baseline = joints.map((j) => j.node.quaternion.clone())
  guard.apply(frame)
  assert.equal(safety.state.corrected, 0)
  joints.forEach((j, i) => assert.ok(baseline[i].equals(j.node.quaternion)))
  frame.hands.left.visible = false
  arms.apply(frame, true)
  guard.apply(frame, true)
  assert.deepEqual(arms.retained(), [])
  assert.equal(safety.state.corrected, 0)
  assert.equal(safety.bind(layout, ids, {}, false), undefined)
  assert.equal(safety.bind({ left: { canReach: false } }, ids), undefined)
})
test('Full-body arm correction follows the moving torso and is baked into the recorded joint, with no synthetic position track', () => {
  const { safety, layout, ids, joints, rest, q, p } = humanoid()
  const rig = matchBody(joints, layout, ids.head)
  const channels = bodyChannels(rig, true, false, true)
  const guard = safety.bind(layout, ids, {}, true, true)
  const plan = bindBody(joints, rest, rig, channels)
  const take = startTake(joints, [], Object.values(channels), [])
  const track = (value) => ({ value, weight: 1, visible: true })
  const frame = {
    body: {
      tracks: {
        chest: track([1, 0, -0.08, 0, 1, 0]),
        leftUpperArm: track([0.16, -1, 0.19]),
        leftLowerArm: track([-0.92, 0.65, -0.05]),
      },
    },
  }
  plan.apply(frame)
  const raw = p(ids.leftHand)
  guard.apply(frame)
  assert.equal(safety.state.corrected, 1)
  assert.ok(raw.distanceTo(p(ids.leftHand)) > 0.001)
  const target = joints[ids.leftLowerArm].node.quaternion.clone()
  take.sample(0)
  frame.body.tracks.leftLowerArm = track([-0.7, 0.3, 0.76])
  plan.apply(frame)
  guard.apply(frame)
  take.sample(33)
  const captured = take.finish()
  assert.equal(captured.positions.length, 0)
  close(
    quat()
      .fromArray(captured.rotations.find((track) => track.i === ids.leftLowerArm).values)
      .normalize()
      .angleTo(target),
    0,
  )
  plan.restore()
  close(q(ids.leftUpperArm).angleTo(quat()), 0)
  close(q(ids.leftLowerArm).angleTo(quat()), 0)
})
test('Closing fingers and maximal gain cannot invert adjacent projected finger order or drive tips through the palm plane', () => {
  const { layout, rest } = humanoid()
  const limit = bindFingerLimits(layout.left.fingers, rest, new Vector3(0, 0, 1), new Vector3(1, 0, 0))
  const input = pose(0.5, 0.5, 1, 0, 1.86).bends
  input[1][3] = -0.48
  input[2][3] = 0.48
  const output = limit(input, 1.5, true)
  assert.ok(output[2][3] - output[1][3] < 0.1)
  assert.ok(limit(input, 1.5, false)[2][3] > 0.5)
  assert.equal(input[1][3], -0.48)
  const [a, b, c] = output[1]
  const position = 0.04 * Math.sin(a) + 0.025 * Math.sin(a + b) + 0.019 * Math.sin(a + b + c)
  assert.ok(position > 0.024)
  const split = pose(0.5, 0.5).bends
  split[1][3] = 0.31
  split[2][3] = -0.15
  close(limit(split, 1, true)[1][3], 0.31)
})
test('A strong downward translation cannot collapse a short neck. Restoring returns it to its original length', () => {
  const { joints, ids, p } = humanoid()
  const opt = { ...defaultOptions(), translate: 1 }
  const avatar = new AvatarController(
    joints,
    [],
    [],
    { head: ids.head, neck: ids.neck },
    opt,
    undefined,
    false,
  )
  const frame = {
    faceActive: true,
    faceVisible: true,
    at: 10,
    angles: [0, 0, 0],
    values: {},
    position: [0, -10, 0],
  }
  avatar.apply(frame)
  const distance = () => p(ids.head).distanceTo(p(ids.neck))
  assert.ok(distance() >= 0.072 && distance() < 0.09)
  avatar.restore()
  close(distance(), 0.09)
})

// Load the studio's own VRM with its actual geometry, skins, expressions and
// spring joints. The Node runner has no bitmap decoder. A thumbnail is not
// needed for geometry assertions and isn't displayed or saved.
async function mascot() {
  const file = readFileSync(new URL('../../oc-studio/art/star-taro.vrm', import.meta.url))
  globalThis.self ??= globalThis
  globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} })
  const loader = new GLTFLoader().register((parser) => new VRMLoaderPlugin(parser))
  const {
    scene: root,
    userData: { vrm },
  } = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')
  const frame = new Group()
  frame.add(root)
  frame.updateMatrixWorld(true)
  const bounds = new Box3().setFromObject(root),
    size = bounds.getSize(vec())
  const scale = 2 / Math.max(...size.toArray())
  frame.scale.setScalar(scale)
  frame.position.copy(bounds.getCenter(vec())).multiplyScalar(-scale)
  frame.updateMatrixWorld(true)
  const meshes = []
  root.traverse((node) => {
    if (node.isMesh) meshes.push(node)
  })
  const joints = Object.entries(vrm.humanoid.normalizedHumanBones).map(([name, b]) => ({
    name,
    node: b.node,
  }))
  return { ...prepare(root, joints, meshes, vrm), vrm, meshes, frame }
}
test('Skin-level VRM regression across 663 positions and palm angles, measured against the original analytic head', async () => {
  const { frame, vrm, meshes, layout, joints, arms, ids, p, q, guard } = await mascot()
  const { upper, lower, wrist } = layout.left
  const hand = meshes.filter((m) => m.name.includes('左手'))
  assert.ok(hand.length >= 2)
  const unit = p(upper).distanceTo(p(wrist)) / 1.38
  const head = p(ids.head)
  const v = vec()
  // Reference from companion.mjs and the standing model's 0.836 scale.
  // This measurement never calls the collision implementation.
  function inside(inverse = quat(), stride = 5) {
    frame.updateMatrixWorld(true)
    vrm.humanoid.update()
    frame.updateMatrixWorld(true)
    for (const mesh of hand) {
      for (let i = 0; i < mesh.geometry.attributes.position.count; i += stride) {
        mesh
          .getVertexPosition(i, v)
          .applyMatrix4(mesh.matrixWorld)
          .sub(head)
          .applyQuaternion(inverse)
          .multiplyScalar(1 / (0.836 * unit))
        const y = (v.y - 0.03) / 1.04
        if (Math.abs(y) >= 1) continue
        const radius = (1 - Math.abs(y) ** 2.32) ** (1 / 2.32)
        if (Math.hypot(v.x / (1.275 * (1 - 0.085 * y)), v.z) < radius - 0.002) return true
      }
    }
    return false
  }
  let before = 0,
    after = 0
  for (let i = 0; i <= 16; i++)
    for (let j = 0; j <= 12; j++)
      for (const angle of [0, -0.6, -1.25]) {
        const f = { hands: { left: pose(0.3 + 0.04 * i, 0.04 + 0.06 * j, 1, angle) } }
        arms.apply(f)
        const wristQ = q(wrist)
        if (inside()) before++
        guard.apply(f)
        close(q(wrist).angleTo(wristQ), 0)
        close(p(upper).distanceTo(p(lower)), unit * 0.723)
        close(p(lower).distanceTo(p(wrist)), unit * 0.657)
        if (inside()) after++
      }
  assert.ok(before > 220)
  assert.equal(after, 0)
  if (process.env.OC_TEST_SKIN !== '1') return
  // Extended release check. Measure every skinned hand vertex at all
  // combinations of head rotation, depth, curl, tilt and wrist position.
  hand.push(...meshes.filter((m) => m.name.includes('右手')))
  assert.equal(hand.length, 4)
  let count = 0
  for (const yaw of [0, 0.55, -0.55])
    for (const depth of [-0.23, -0.1, 0, 0.26])
      for (const curl of [0, 0.84, 1.48])
        for (const tilt of [0, -0.75, -1.38])
          for (let j = 0; j < 7; j++)
            for (let i = 0; i <= 8; i++) {
              const x = 0.26 + i * 0.08,
                y = 0.045 + j * 0.116
              const f = {
                hands: {
                  left: { ...pose(x, y, 1, tilt, curl), depth },
                  right: { ...pose(1 - x, y, -1, tilt, curl), depth },
                },
              }
              const headNode = joints[ids.head].node
              headNode.rotation.set(0.08 * Math.sin(yaw), yaw, 0.12 * Math.cos(yaw))
              arms.apply(f)
              const palm = q(wrist)
              guard.apply(f)
              assert.equal(
                inside(headNode.quaternion.clone().invert(), 1),
                false,
                JSON.stringify({ yaw, depth, curl, tilt, x, y }),
              )
              close(q(wrist).angleTo(palm), 0)
              close(p(upper).distanceTo(p(lower)), unit * 0.723)
              close(p(lower).distanceTo(p(wrist)), unit * 0.657)
              count++
            }
  assert.equal(count, 6804)
})
test('Two continuously crossing hands are kept apart without flipping their world orientation or snapping between frames', async () => {
  const { layout, arms, p, q, guard } = await mascot()
  const { upper, wrist } = layout.left
  const length = p(upper).distanceTo(p(wrist))
  let last
  for (let i = 0; i <= 110; i++) {
    const x = 0.15 + 0.007 * i
    const frame = { at: 33 * i, hands: { left: pose(x, 0.4, 1, -1), right: pose(1 - x, 0.4, -1, -1) } }
    arms.apply(frame)
    const orientation = q(wrist)
    guard.apply(frame)
    const end = p(wrist)
    assert.ok(end.distanceTo(p(layout.right.wrist)) > 0.15 * length)
    if (last) assert.ok(end.distanceTo(last) < 0.09 * length)
    close(q(wrist).angleTo(orientation), 0)
    last = end
  }
})
test('Spring protection uses real VRM joints, leaves authored collider groups alone and always cleans up', async () => {
  const { joints, rest, safety, vrm, ids } = await mascot()
  const springs = [...vrm.springBoneManager.joints]
  const original = springs.map((j) => j.colliderGroups)
  const guard = new SecondaryContacts(joints, rest, safety.samples, vrm)
  assert.equal(guard.count, 5)
  guard.update(true)
  assert.throws(
    () =>
      guard.simulate(() => {
        assert.ok(springs.every((j) => j.colliderGroups.at(-1).colliders.length === 1))
        throw Error('interrupted')
      }),
    /interrupted/,
  )
  springs.forEach((j, i) => assert.equal(j.colliderGroups, original[i]))
  const controller = new PhysicsController(joints, vrm, undefined, guard)
  controller.configure(ids, defaultOptions())
  for (let i = 0; i < 60; i++) {
    joints[ids.head].node.rotation.y = 0.5 * Math.sin(i * 0.2)
    controller.updateVRM(1 / 60)
    for (const j of springs) close(j.bone.quaternion.length(), 1)
  }
  springs[0].colliderGroups = [{ colliders: [{}] }]
  const authored = springs[0].colliderGroups
  const reduced = new SecondaryContacts(joints, rest, safety.samples, vrm)
  assert.equal(reduced.count, 4)
  reduced.update(true)
  reduced.simulate(() => assert.equal(springs[0].colliderGroups, authored))
})

// VRM Animation 1.0 keeps motion portable without modifying a licensed VRM.
// The local version retains channels the interchange format cannot represent.
import { Euler, MathUtils, Quaternion, type KeyframeTrack, type Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  VRMExpressionPresetName,
  VRMHumanBoneParentMap,
  type VRM,
  type VRMHumanBoneName,
} from '@pixiv/three-vrm'
import {
  VRMAnimationLoaderPlugin,
  createVRMAnimationHumanoidTracks,
  type VRMAnimation,
} from '@pixiv/three-vrm-animation'
import { limit } from '../../../oc-studio/pro/types.ts'

type Channel = { i: number; values: Float32Array }
type Take = {
  times: Float32Array
  rotations: Channel[]
  positions: Channel[]
  weights: Channel[]
  name?: string
}
type Joint = { name: VRMHumanBoneName; home: Vector3 }
type Shape = { name: string; available?: boolean }
type Node = { name: string; translation?: number[]; children?: number[] }
type NodeMap = Record<string, { node: number }>
const presetNames = new Set<string>(Object.values(VRMExpressionPresetName))
const extension = 'VRMC_vrm_animation'
const gazeKeys = ['lookLeft', 'lookRight', 'lookUp', 'lookDown']
const eye = (name: string) => name === 'leftEye' || name === 'rightEye'
const maxDuration = 180
const required = [
  'hips',
  'spine',
  'head',
  ...['left', 'right'].flatMap((s) =>
    ['UpperLeg', 'LowerLeg', 'Foot', 'UpperArm', 'LowerArm', 'Hand'].map((k) => s + k),
  ),
]
const safeName = (name: string) =>
  name &&
  name.length <= 128 &&
  !Object.hasOwn(Object.prototype, name) &&
  name !== 'prototype' &&
  !/[\u0000-\u001f]/.test(name)
const range = (count: number) => Array.from({ length: count }, (_, i) => i)
const axis = (i: number, version: string) => (version === '0' && (i === 0 || i === 2) ? -1 : 1)
const gazeRotation = (dx: number, dy: number) =>
  new Quaternion().setFromEuler(
    new Euler(MathUtils.degToRad(-16 * dy), MathUtils.degToRad(26 * dx), 0, 'YXZ'),
  )
function validTimes(times: Float32Array) {
  return (
    times.length >= 2 &&
    times[0] >= 0 &&
    times[times.length - 1] <= maxDuration &&
    times.every((t, i) => Number.isFinite(t) && (!i || t > times[i - 1]))
  )
}
function glb(doc: unknown, bin: Float32Array[]) {
  const json = new TextEncoder().encode(JSON.stringify(doc))
  const bytes = (json.byteLength + 3) & ~3
  const total = bin.reduce((n, a) => n + a.byteLength, 0)
  const out = new Uint8Array(28 + bytes + total),
    header = new DataView(out.buffer)
  const put = (i: number, v: number) => header.setUint32(i, v, true)
  put(0, 0x46546c67)
  put(4, 2)
  put(8, out.length)
  put(12, bytes)
  put(16, 0x4e4f534a)
  out.fill(32, 20, 20 + bytes)
  out.set(json, 20)
  put(20 + bytes, total)
  put(24 + bytes, 0x004e4942)
  let offset = 28 + bytes
  for (const array of bin) {
    out.set(new Uint8Array(array.buffer, array.byteOffset, array.byteLength), offset)
    offset += array.byteLength
  }
  return new Blob([out], { type: 'model/gltf-binary' })
}

export function writeVRMA(take: Take, joints: Joint[], shapes: Shape[], version: string) {
  if (!take || !validTimes(take.times)) throw Error('請選擇可匯出的動作片段')
  const nodes: Node[] = [],
    roots: number[] = []
  const bones: NodeMap = Object.create(null),
    preset: NodeMap = Object.create(null),
    custom: NodeMap = Object.create(null)
  const ext: {
    specVersion: string
    humanoid?: { humanBones: NodeMap }
    expressions?: { preset?: NodeMap; custom?: NodeMap }
    lookAt?: { node: number }
  } = { specVersion: '1.0' }
  const channels: { sampler: number; target: { node: number; path: string } }[] = []
  const samplers: { input: number; output: number; interpolation: string }[] = []
  const accessors: {
    bufferView: number
    componentType: number
    count: number
    type: string
    min?: number[]
    max?: number[]
  }[] = []
  const bufferViews: { buffer: number; byteOffset: number; byteLength: number }[] = []
  const bin: Float32Array[] = []
  let byteLength = 0
  const frames = take.times.length
  function add(data: Float32Array, type: string, dim: number) {
    if (data.length !== frames * dim || !data.every(Number.isFinite)) throw Error('動作包含不完整的影格')
    const i = bin.push(data) - 1
    accessors.push({ bufferView: i, componentType: 5126, count: frames, type })
    bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: data.byteLength })
    byteLength += data.byteLength
    return i
  }
  const input = add(take.times, 'SCALAR', 1)
  accessors[0].min = [take.times[0]]
  accessors[0].max = [take.times[frames - 1]]
  function channel(node: number, values: Float32Array, rotate: boolean) {
    const output = rotate ? add(values, 'VEC4', 4) : add(values, 'VEC3', 3)
    const sampler = samplers.push({ input, output, interpolation: 'LINEAR' }) - 1
    channels.push({ sampler, target: { node, path: rotate ? 'rotation' : 'translation' } })
  }
  const map = new Map(joints.map((j, i) => [j.name, i]))
  const humanoid =
    take.rotations.some((t) => joints[t.i] && !eye(joints[t.i].name)) ||
    take.positions.some((t) => joints[t.i]?.name === 'hips')
  if (humanoid) {
    if (!required.every((k) => map.has(k as VRMHumanBoneName)))
      throw Error('缺少必要的人形骨骼，請先儲存本機版本')
    for (const j of joints) {
      if (eye(j.name) || !(j.name in VRMHumanBoneParentMap)) continue
      const translation = j.home.toArray().map((v, i) => v * axis(i, version))
      bones[j.name] = { node: nodes.push({ name: j.name, translation }) - 1 }
    }
    for (const [key, { node }] of Object.entries(bones)) {
      let parent = VRMHumanBoneParentMap[key as VRMHumanBoneName]
      while (parent && !bones[parent]) parent = VRMHumanBoneParentMap[parent]
      if (!parent) roots.push(node)
      else (nodes[bones[parent].node].children ??= []).push(node)
    }
    ext.humanoid = { humanBones: bones }
    for (const { i, values } of take.rotations) {
      const dest = bones[joints[i]?.name]
      if (dest)
        channel(
          dest.node,
          values.map((v, n) => v * axis(n % 4, version)),
          true,
        )
    }
    for (const { i, values } of take.positions) {
      if (joints[i]?.name === 'hips')
        channel(
          bones.hips.node,
          values.map((v, n) => v * axis(n % 3, version)),
          false,
        )
    }
  }
  const gaze = new Map<string, Float32Array>()
  for (const { i, values } of take.weights) {
    const name = shapes[i]?.name
    if (!name || !safeName(name) || preset[name] || custom[name]) continue
    if (gazeKeys.includes(name)) {
      gaze.set(name, values)
      continue
    }
    const node = nodes.push({ name: 'Expression_' + nodes.length }) - 1
    roots.push(node)
    const group = presetNames.has(name) ? preset : custom
    group[name] = { node }
    // VRMA weights live on the X component of separate translation nodes.
    const out = new Float32Array(frames * 3)
    values.forEach((v, i) => {
      out[i * 3] = limit(v)
    })
    channel(node, out, false)
  }
  if (Object.keys(preset).length) ext.expressions = { preset }
  if (Object.keys(custom).length) (ext.expressions ??= {}).custom = custom
  const eyes = take.rotations.filter((t) => eye(joints[t.i]?.name))
  // Per-eye humanoid tracks and look* presets are forbidden in VRMA.
  // Average the gaze only for interchange. Custom eye morphs stay separate.
  if (gaze.size || eyes.length) {
    const q = new Quaternion(),
      other = new Quaternion()
    const out = new Float32Array(frames * 4)
    for (let i = 0; i < frames; i++) {
      if (gaze.size) {
        const v = (k: string) => gaze.get(k)?.[i] || 0
        q.copy(gazeRotation(v('lookLeft') - v('lookRight'), v('lookUp') - v('lookDown')))
      } else {
        q.fromArray(eyes[0].values, 4 * i)
        if (eyes[1]) q.slerp(other.fromArray(eyes[1].values, 4 * i), 0.5)
        if (version === '0') {
          q.x = -q.x
          q.z = -q.z
        }
      }
      q.normalize().toArray(out, i * 4)
    }
    const node = nodes.push({ name: 'LookAt' }) - 1
    roots.push(node)
    ext.lookAt = { node }
    channel(node, out, true)
  }
  if (!channels.length) throw Error('這段動作沒有符合 VRMA 規格的軌道')
  return glb(
    {
      asset: { version: '2.0', generator: 'OC Studio 3D' },
      extensionsUsed: [extension],
      extensions: { [extension]: ext },
      scene: 0,
      scenes: [{ nodes: roots }],
      nodes,
      animations: [{ name: 'Motion', channels, samplers }],
      buffers: [{ byteLength }],
      bufferViews,
      accessors,
    },
    bin,
  )
}

type Document = {
  extensions?: Record<string, { specVersion?: string }>
  buffers?: { uri?: string }[]
  images?: unknown[]
  meshes?: unknown[]
  skins?: unknown[]
  nodes?: unknown[]
  animations?: { channels?: unknown[]; samplers?: { interpolation?: string }[] }[]
  accessors?: { count: number }[]
}
export async function readVRMA(data: ArrayBuffer, doc: Document) {
  const animation = doc.animations?.[0]
  if (!animation || doc.extensions?.[extension]?.specVersion !== '1.0')
    throw Error('請選擇 VRM Animation 1.0 的 .vrma 動作檔')
  if (
    doc.images?.length ||
    doc.meshes?.length ||
    doc.skins?.length ||
    doc.buffers?.length !== 1 ||
    doc.buffers[0].uri
  )
    throw Error('請選擇獨立的 VRMA 動作檔，不含模型或外部資源')
  if (
    !doc.nodes ||
    doc.nodes.length > 2048 ||
    !animation.channels?.length ||
    animation.channels.length > 512 ||
    doc.animations!.length > 16 ||
    !doc.accessors ||
    doc.accessors.length > 2048 ||
    doc.accessors.some((a) => !(a.count > 0 && a.count <= 30000))
  )
    throw Error('動作檔的軌道過大或不完整')
  if (animation.samplers?.some((s) => s.interpolation && !['STEP', 'LINEAR'].includes(s.interpolation)))
    throw Error('此版本支援線性或逐格插值的 VRMA')
  const loader = new GLTFLoader()
  loader.register((parser) => new VRMAnimationLoaderPlugin(parser))
  const gltf = await loader.parseAsync(data, '')
  const source: VRMAnimation | undefined = gltf.userData.vrmAnimations?.[0]
  if (!source || !Number.isFinite(source.duration) || source.duration <= 0 || source.duration > maxDuration)
    throw Error('請使用長度大於零、180 秒以內的 VRMA')
  return source
}

export function retargetVRMA(source: VRMAnimation, vrm: VRM, joints: Joint[], shapes: Shape[], name: string) {
  const version = vrm.meta.metaVersion
  const bones = createVRMAnimationHumanoidTracks(source, vrm.humanoid, version)
  const target = new Map(joints.map((j, i) => [j.name, i]))
  const tracks = [
    ...bones.rotation.values(),
    ...bones.translation.values(),
    ...source.expressionTracks.preset.values(),
    ...source.expressionTracks.custom.values(),
    ...(source.lookAtTrack ? [source.lookAtTrack] : []),
  ]
  const count = Math.max(1, Math.ceil(source.duration * 30))
  const keys = new Set([0, source.duration])
  for (const t of tracks) for (const at of t.times) keys.add(at)
  const times =
    keys.size <= count + 2
      ? Float32Array.from([...keys].sort((a, b) => a - b))
      : Float32Array.from(range(count + 1), (i) => (source.duration * i) / count)
  if (!validTimes(times)) throw Error('時間軸資料不完整')
  function sample(track: KeyframeTrack, dim: number) {
    // Three assigns the interpolant factory in the KeyframeTrack constructor.
    const t = track as KeyframeTrack & {
      createInterpolant: () => { evaluate: (time: number) => Float32Array }
    }
    if (t.getValueSize() !== dim) throw Error('動作維度不正確')
    const evaluate = t.createInterpolant()
    const out = new Float32Array(times.length * dim)
    times.forEach((value, i) => out.set(evaluate.evaluate(value), i * dim))
    if (!out.every(Number.isFinite)) throw Error('動作資料不是有效數值')
    return out
  }
  const take: Take = { name, times, rotations: [], positions: [], weights: [] }
  for (const [bone, t] of bones.rotation) {
    const i = target.get(bone)
    if (i != null && !eye(bone)) take.rotations.push({ i, values: sample(t, 4) })
  }
  const hips = bones.translation.get('hips')
  if (hips && target.has('hips')) take.positions.push({ i: target.get('hips')!, values: sample(hips, 3) })
  let unbound = 0
  const find = (key: string) => shapes.flatMap((s, i) => (s.available !== false && s.name === key ? [i] : []))
  let directional = false
  for (const map of [source.expressionTracks.preset, source.expressionTracks.custom]) {
    for (const [key, t] of map) {
      const ids = find(key)
      if (!ids.length) {
        unbound++
        continue
      }
      if (key.startsWith('eyeLook')) directional = true
      const values = sample(t, 1).map((n) => limit(n))
      for (const i of ids) take.weights.push({ i, values })
    }
  }
  if (source.lookAtTrack && !directional) {
    const values = sample(source.lookAtTrack, 4)
    const ids = gazeKeys.map(find)
    if (ids.some((group) => group.length)) {
      const angles = new Euler(),
        rotation = new Quaternion()
      const dirs = ids.map(() => new Float32Array(times.length))
      times.forEach((_, i) => {
        angles.setFromQuaternion(rotation.fromArray(values, i * 4), 'YXZ')
        const dx = MathUtils.radToDeg(angles.y) / 26,
          dy = -MathUtils.radToDeg(angles.x) / 16
        ;[dx, -dx, dy, -dy].forEach((n, k) => {
          dirs[k][i] = limit(n)
        })
      })
      ids.forEach((group, k) => {
        for (const i of group) take.weights.push({ i, values: dirs[k] })
      })
    } else {
      const eyes = joints.flatMap((s, i) => (eye(s.name) ? [i] : []))
      if (!eyes.length) unbound++
      for (const i of eyes) take.rotations.push({ i, values: values.map((v, n) => v * axis(n % 4, version)) })
    }
  }
  if (!take.weights.length && !take.rotations.length && !take.positions.length)
    throw Error('目前角色沒有能套用這段動作的骨骼或表情')
  return { take, unbound }
}

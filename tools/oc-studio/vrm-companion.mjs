// The studio's own mascot only. This is not a general GLB-to-VRM converter.
// All positions and material colours come from the procedural character.
import { Bone, Vector3, Color } from 'three'
import { crc32, deflateSync } from 'node:zlib'

const springs = {
  HairFringe: [0, -0.24, 0.085],
  Ribbon: [0, -0.34, 0.06],
  Skirt: [0, -0.38, 0],
  leftEarring: [0.032, -0.26, 0.067],
  rightEarring: [-0.032, -0.26, 0.067],
}
export function prepareVRM(root, rig, parts) {
  // Rest pose in +Z. Rotate the entire mitten, pads and finger hierarchy
  // together to orient the palm down and the thumb forward.
  for (const side of ['left', 'right']) {
    const hand = rig.find((j) => j.name === side + 'Hand')
    const center = hand.getWorldPosition(new Vector3())
    const sign = side === 'left' ? 1 : -1
    const orient = (v) => v.set(sign * v.y, -v.z, -sign * v.x)
    const ids = new Set()
    hand.traverse((j) => {
      ids.add(rig.indexOf(j))
      if (j !== hand) orient(j.position)
    })
    const v = new Vector3()
    for (const p of parts) {
      if (!ids.has(p.joint)) continue
      for (const a of [p.pos, ...p.morph]) {
        for (let i = 0; i < a.length; i += 3) orient(v.fromArray(a, i).sub(center)).add(center).toArray(a, i)
      }
    }
  }
  let ground = Infinity,
    tip = -Infinity
  for (const { pos } of parts)
    for (let i = 1; i < pos.length; i += 3) {
      ground = Math.min(ground, pos[i])
      tip = Math.max(tip, pos[i])
    }
  const unit = 1.42 / (tip - ground)
  for (const p of parts)
    for (const a of [p.pos, ...p.morph]) {
      for (let i = 0; i < a.length; i++) a[i] = (a[i] - (i % 3 === 1 ? ground : 0)) * unit
    }
  for (const b of rig) {
    if (b.name === 'Base') b.position.y -= ground
    b.position.multiplyScalar(unit)
    if (Object.hasOwn(springs, b.name)) {
      const end = new Bone()
      end.name = b.name + 'Tip'
      end.position.fromArray(springs[b.name]).multiplyScalar(unit)
      b.add(end)
    }
  }
  root.name = 'StarTaro'
}

// Some avatar players ignore COLOR_0. Sample the parametric colour grid at
// texel centres, with edge padding, and embed it as one sRGB PNG atlas.
function word(n) {
  const data = Buffer.alloc(4)
  data.writeUInt32BE(n)
  return data
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  return Buffer.concat([word(data.length), body, word(crc32(body))])
}
function texture(parts) {
  const w = 1024,
    h = 1024,
    gutter = 3,
    step = 2,
    stride = w * 3 + 1
  const pixels = Buffer.alloc(stride * h)
  const slots = parts.map((p) => new Float32Array((p.pos.length / 3) * 2))
  let col = 0,
    row = 0,
    next = 0
  const all = parts.flatMap(({ patches, rgb }, part) =>
    patches.map(([start, c, r]) => ({ part, start, c, r, rgb })),
  )
  const color = new Color()
  for (const { part, start, c, r, rgb } of all.sort((a, b) => b.r - a.r)) {
    const width = c * step + gutter * 2 + 1,
      height = r * step + gutter * 2 + 1
    if (col + width > w) {
      col = 0
      row = next
    }
    if (row + height > h) throw Error('Colour atlas is full')
    next = Math.max(next, row + height)
    const uvs = slots[part]
    for (let y = 0; y <= r; y++)
      for (let x = 0; x <= c; x++) {
        const j = 2 * (start + y * (c + 1) + x)
        uvs[j] = (col + gutter + x * step + 0.5) / w
        uvs[j + 1] = (row + gutter + y * step + 0.5) / h
      }
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const u = Math.min(c, Math.max(0, (x - gutter) / step)),
          v = Math.min(r, Math.max(0, (y - gutter) / step))
        const i = Math.min(c - 1, Math.floor(u)),
          j = Math.min(r - 1, Math.floor(v))
        const du = u - i,
          dv = v - j
        const a = (start + j * (c + 1) + i) * 3,
          b = a + (c + 1) * 3
        const mix = (k) =>
          (1 - dv) * ((1 - du) * rgb[a + k] + du * rgb[a + 3 + k]) +
          dv * ((1 - du) * rgb[b + k] + du * rgb[b + 3 + k])
        color.setRGB(mix(0), mix(1), mix(2)).convertLinearToSRGB()
        const at = 1 + (row + y) * stride + (col + x) * 3
        const byte = (t) => Math.min(255, Math.max(0, Math.round(255 * t)))
        pixels[at] = byte(color.r)
        pixels[at + 1] = byte(color.g)
        pixels[at + 2] = byte(color.b)
      }
    col += width
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([word(w), word(h), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(pixels, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
  return { slots, png }
}

function expressionBindings(doc) {
  const targets = new Map()
  doc.nodes.forEach(({ mesh }, node) => {
    if (mesh == null) return
    const names = doc.meshes[mesh].extras?.targetNames ?? []
    names.forEach((key, index) => targets.set(key, { node, index }))
  })
  const expr = (...keys) => ({
    morphTargetBinds: keys.map((key) => {
      const [name, weight = 1] = Array.isArray(key) ? key : [key]
      if (!targets.has(name)) throw Error('Unbound expression ' + name)
      return { ...targets.get(name), weight }
    }),
  })
  const preset = {
    happy: {
      ...expr('mouthSmileLeft', 'mouthSmileRight', ['eyeSquintLeft', 0.45], ['eyeSquintRight', 0.45]),
      overrideBlink: 'blend',
    },
    angry: expr('browDownLeft', 'browDownRight', ['noseSneerLeft', 0.45], ['noseSneerRight', 0.45]),
    sad: expr('mouthFrownLeft', 'mouthFrownRight', ['browInnerUp', 0.4]),
    surprised: expr('eyeWideLeft', 'eyeWideRight', 'browInnerUp', ['jawOpen', 0.42]),
    blink: expr('eyeBlinkLeft', 'eyeBlinkRight'),
    blinkLeft: expr('eyeBlinkLeft'),
    blinkRight: expr('eyeBlinkRight'),
    aa: expr('jawOpen'),
    ih: expr('mouthStretchLeft', 'mouthStretchRight', ['jawOpen', 0.19]),
    ou: expr('mouthPucker', ['jawOpen', 0.28]),
    ee: expr(['mouthStretchLeft', 0.55], ['mouthStretchRight', 0.55], ['jawOpen', 0.48]),
    oh: expr('mouthFunnel', ['jawOpen', 0.71]),
    lookLeft: expr('eyeLookOutLeft', 'eyeLookInRight'),
    lookRight: expr('eyeLookInLeft', 'eyeLookOutRight'),
    lookUp: expr('eyeLookUpLeft', 'eyeLookUpRight'),
    lookDown: expr('eyeLookDownLeft', 'eyeLookDownRight'),
  }
  const custom = Object.fromEntries([...targets.keys()].map((key) => [key, expr(key)]))
  if (targets.size !== 52) throw Error('Missing one of the 52 facial shapes')
  return { preset, custom }
}
function attachExtensions(doc) {
  const index = new Map(doc.nodes.map((n, i) => [n.name, i]))
  const humanBones = {}
  for (const [name, node] of index) {
    if (
      /^(?:hips|spine|chest|neck|Head|(?:left|right)(?:UpperArm|LowerArm|Hand|UpperLeg|LowerLeg|Foot|Toes|(?:Thumb|Index|Middle|Ring|Little)(?:Metacarpal|Proximal|Intermediate|Distal)))$/.test(
        name,
      )
    ) {
      humanBones[name === 'Head' ? 'head' : name] = { node }
    }
  }
  const range = { inputMaxValue: 35, outputScale: 1 }
  const vrm = {
    specVersion: '1.0',
    meta: {
      name: '星芋 · 巡演',
      version: '1.0',
      authors: ['OC Studio'],
      licenseUrl: 'https://vrm.dev/licenses/1.0/',
      avatarPermission: 'everyone',
      commercialUsage: 'personalNonProfit',
      creditNotation: 'unnecessary',
      allowRedistribution: true,
      modification: 'allowModificationRedistribution',
    },
    humanoid: { humanBones },
    lookAt: {
      type: 'expression',
      offsetFromHeadBone: [0, 0.042, 0.19],
      rangeMapHorizontalInner: range,
      rangeMapHorizontalOuter: range,
      rangeMapVerticalDown: range,
      rangeMapVerticalUp: range,
    },
    expressions: expressionBindings(doc),
  }
  const secondary = Object.keys(springs).map((name) => {
    const soft = name.endsWith('Earring')
    const joints = [name, name + 'Tip'].map((label) => ({
      node: index.get(label),
      hitRadius: 0.004,
      stiffness: soft ? 1.2 : 3.6,
      gravityPower: soft ? 0.47 : 0.06,
      dragForce: soft ? 0.27 : 0.53,
    }))
    return { name, joints }
  })
  doc.extensionsUsed.push('VRMC_vrm', 'VRMC_springBone')
  doc.extensions = {
    ...doc.extensions,
    VRMC_vrm: vrm,
    VRMC_springBone: { specVersion: '1.0', springs: secondary },
  }
}
export function packVRM(buffer, parts) {
  const bytes = Buffer.from(buffer),
    jsonLength = bytes.readUInt32LE(12)
  const doc = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString())
  const bin = bytes.subarray(28 + jsonLength)
  const sections = []
  let size = 0
  function add(slice) {
    const offset = size
    const pad = -slice.byteLength & 3
    sections.push(slice, Buffer.alloc(pad))
    size += slice.byteLength + pad
    return { buffer: 0, byteOffset: offset, byteLength: slice.byteLength }
  }
  const { slots, png } = texture(parts)
  doc.meshes.forEach((mesh, i) => {
    if (mesh.name && mesh.name !== parts[i].name) throw Error('Unexpected mesh order')
    const prim = mesh.primitives[0]
    const color = prim.attributes.COLOR_0,
      accessor = doc.accessors[color]
    if (2 * accessor.count !== slots[i].length) throw Error('Missing UV grid')
    const view = doc.bufferViews[accessor.bufferView]
    view.replacement = Buffer.from(slots[i].buffer)
    accessor.type = 'VEC2'
    delete accessor.min
    delete accessor.max
    prim.attributes.TEXCOORD_0 = color
    delete prim.attributes.COLOR_0
    const material = doc.materials[prim.material]
    material.name = parts[i].name
    material.pbrMetallicRoughness.baseColorTexture = { index: 0 }
  })
  for (const view of doc.bufferViews) {
    const start = view.byteOffset ?? 0
    const slice = view.replacement || bin.subarray(start, start + view.byteLength)
    if (view.replacement && view.byteStride) view.byteStride = 8
    delete view.replacement
    Object.assign(view, add(slice))
  }
  doc.images = [{ name: 'Star Taro', mimeType: 'image/png', bufferView: doc.bufferViews.push(add(png)) - 1 }]
  doc.samplers = [{ magFilter: 9729, minFilter: 9729, wrapS: 33071, wrapT: 33071 }]
  doc.textures = [{ source: 0, sampler: 0 }]
  doc.buffers[0].byteLength = size
  attachExtensions(doc)
  const json = Buffer.from(JSON.stringify(doc))
  const padded = Buffer.concat([json, Buffer.alloc(-json.length & 3, 0x20)])
  const header = Buffer.alloc(20)
  ;[0x46546c67, 2, 28 + padded.length + size, padded.length, 0x4e4f534a].forEach((value, i) =>
    header.writeUInt32LE(value, 4 * i),
  )
  const binary = Buffer.alloc(8)
  binary.writeUInt32LE(size, 0)
  binary.writeUInt32LE(0x004e4942, 4)
  return Buffer.concat([header, padded, binary, ...sections])
}

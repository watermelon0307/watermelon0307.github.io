// Browser test fixture. Run with node fixture.mjs <target.glb>. Never used by the application.
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { writeFileSync } from 'node:fs'
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const root = new T.Group(),
  g = new T.CylinderGeometry(0.25, 0.38, 2, 32, 20)
const m = new T.MeshStandardMaterial({ color: 0xb3a1ff, roughness: 0.25, metalness: 0.55 })
const indices = [],
  weights = [],
  positions = g.attributes.position.clone()
for (let i = 0; i < positions.count; i++) {
  const y = positions.getY(i)
  indices.push(0, 1, 0, 0)
  const w = Math.min(Math.max(0, y + 0.5), 1)
  weights.push(1 - w, w, 0, 0)
  positions.setX(i, positions.getX(i) * 1.8)
}
g.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4))
g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
positions.name = 'Width'
g.morphAttributes.position = [positions]
const mesh = new T.SkinnedMesh(g, m)
mesh.name = 'RigTest'
const a = new T.Bone(),
  b = new T.Bone()
a.name = 'base'
b.name = 'tip'
a.position.y = -1
b.position.y = 1
a.add(b)
mesh.add(a)
root.add(mesh)
mesh.bind(new T.Skeleton([a, b]))
const track = new T.QuaternionKeyframeTrack(
  'tip.quaternion',
  [0, 1, 2],
  [0, 0, 0, 1, 0, 0, 0.3826834, 0.9238795, 0, 0, 0, 1],
)
const anim = new T.AnimationClip('Sway', 2, [track])
const data = await new GLTFExporter().parseAsync(root, { binary: true, animations: [anim], trs: true })
writeFileSync(process.argv[2], new Uint8Array(data))
// A second fixture exercises the VRM loader, expression manager and shared local store.
if (process.argv[3]) {
  const glb = Buffer.from(data)
  const jsonLength = glb.readUInt32LE(12)
  const json = JSON.parse(glb.toString('utf8', 20, 20 + jsonLength))
  const humanBones = {}
  function bone(name, parent, translation) {
    const node = json.nodes.length
    json.nodes.push({ name, translation })
    humanBones[name] = { node }
    if (parent) (json.nodes[humanBones[parent].node].children ??= []).push(node)
    else json.scenes[0].nodes.push(node)
  }
  bone('hips', null, [0, 0, 0])
  bone('spine', 'hips', [0, 0.3, 0])
  bone('chest', 'spine', [0, 0.3, 0])
  bone('neck', 'chest', [0, 0.1, 0])
  bone('head', 'neck', [0, 0.2, 0])
  for (const [side, sign] of [
    ['left', 1],
    ['right', -1],
  ]) {
    bone(side + 'UpperLeg', 'hips', [sign * 0.1, -0.1, 0])
    bone(side + 'LowerLeg', side + 'UpperLeg', [0, -0.4, 0])
    bone(side + 'Foot', side + 'LowerLeg', [0, -0.4, 0])
    bone(side + 'UpperArm', 'chest', [sign * 0.2, 0, 0])
    bone(side + 'LowerArm', side + 'UpperArm', [sign * 0.3, 0, 0])
    bone(side + 'Hand', side + 'LowerArm', [sign * 0.3, 0, 0])
    for (const [index, digit] of ['Thumb', 'Index', 'Middle', 'Ring', 'Little'].entries()) {
      const stages = index ? ['Proximal', 'Intermediate', 'Distal'] : ['Metacarpal', 'Proximal', 'Distal']
      let parent = side + 'Hand'
      for (const [k, stage] of stages.entries()) {
        const name = side + digit + stage
        bone(name, parent, k ? [sign * 0.028, 0, 0] : [sign * 0.078, 0, (2.5 - index) * 0.022])
        parent = name
      }
    }
  }
  json.extensionsUsed = [...(json.extensionsUsed || []), 'VRMC_vrm']
  // One independent mesh target and an empty preset exercise both VRM cases.
  const face = json.meshes[0]
  face.primitives[0].targets.push(face.primitives[0].targets[0])
  face.weights.push(0)
  face.extras.targetNames.push('jawOpen')
  const vrm = {
    specVersion: '1.0',
    humanoid: { humanBones },
    meta: { name: 'VRM test', authors: ['Studio test suite'], licenseUrl: 'https://vrm.dev/licenses/1.0/' },
    expressions: {
      preset: {
        happy: {
          morphTargetBinds: [{ node: json.nodes.findIndex((n) => n.mesh === 0), index: 0, weight: 1 }],
        },
        sad: {},
      },
    },
  }
  json.extensions = { ...json.extensions, VRMC_vrm: vrm }
  function writeVariant(path) {
    const encoded = Buffer.from(JSON.stringify(json))
    const length = Math.ceil(encoded.length / 4) * 4
    const result = Buffer.concat([
      glb.subarray(0, 20),
      encoded,
      Buffer.alloc(length - encoded.length, 32),
      glb.subarray(20 + jsonLength),
    ])
    result.writeUInt32LE(result.length, 8)
    result.writeUInt32LE(length, 12)
    writeFileSync(path, result)
  }
  writeVariant(process.argv[3])
  // Exercise the loader's actual two-pass materials for both VRM generations.
  if (process.argv[4]) {
    json.extensionsUsed.push('VRMC_materials_mtoon')
    json.materials[0].extensions = {
      VRMC_materials_mtoon: {
        specVersion: '1.0',
        outlineWidthMode: 'screenCoordinates',
        outlineWidthFactor: 0.002,
      },
    }
    writeVariant(process.argv[4])
    delete json.materials[0].extensions
  }
  if (process.argv[5]) {
    json.extensionsUsed = ['VRM']
    json.extensions = {
      VRM: {
        specVersion: '0.0',
        meta: { title: 'VRM 0 test', author: 'Studio test suite', licenseName: 'Redistribution_Prohibited' },
        humanoid: {
          humanBones: Object.entries(humanBones).map(([name, { node }]) => ({
            bone: name
              .replace('ThumbProximal', 'ThumbIntermediate')
              .replace('ThumbMetacarpal', 'ThumbProximal'),
            node,
          })),
        },
        blendShapeMaster: {
          blendShapeGroups: [
            {
              name: 'Joy',
              presetName: 'joy',
              binds: [{ mesh: 0, index: 0, weight: 100 }],
              materialValues: [],
            },
          ],
        },
        materialProperties: [
          {
            name: 'Material',
            shader: 'VRM/MToon',
            renderQueue: 2000,
            floatProperties: { _OutlineWidthMode: 1, _OutlineWidth: 0.5, _CullMode: 2, _ZWrite: 1 },
            vectorProperties: { _Color: [0.6, 0.5, 1, 1], _OutlineColor: [0, 0, 0, 1] },
            textureProperties: {},
            keywordMap: {},
            tagMap: {},
          },
        ],
      },
    }
    writeVariant(process.argv[5])
  }
}

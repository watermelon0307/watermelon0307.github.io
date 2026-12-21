import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three'
import { MToonMaterial } from '@pixiv/three-vrm'
import { collectParts } from './pro/mesh-parts.ts'

function outlined(indexed = true) {
  const g = indexed ? new BoxGeometry() : new BoxGeometry().toNonIndexed()
  g.clearGroups()
  const surface = new MToonMaterial({ outlineWidthMode: 'worldCoordinates', outlineWidthFactor: 0.002 })
  const outline = surface.clone()
  outline.isOutline = true
  // The two passes emitted by three-vrm 3.6 share a primitive.
  const count = indexed ? g.index.count : g.attributes.position.count / 3
  g.addGroup(0, count, 0)
  g.addGroup(0, count, 1)
  return new Mesh(g, [surface, outline])
}

test('MToon outline stays on its surface across edits and preview modes', () => {
  const mesh = outlined()
  const original = mesh.material
  const [surface, edge] = original
  const parts = collectParts([mesh], true)
  assert.equal(parts.length, 1)
  const [part] = parts
  assert.equal(part.material, surface)
  assert.equal(part.outlined, true)
  const input = part.state()
  part.update({ ...input, color: '#c482ff', opacity: 0.2, visible: false })
  assert.equal(mesh.visible, false)
  assert.equal(edge.opacity, 0.2)
  assert.equal(edge.transparent, true)
  assert.equal(edge.color.getHexString(), 'ffffff')
  part.shade(1)
  const [preview, preservedEdge] = mesh.material
  assert.equal(preview.isMeshToonMaterial, true)
  assert.equal(preview.color.getHexString(), 'c482ff')
  assert.equal(preview.opacity, 0.2)
  assert.equal(preservedEdge, edge)
  part.shade(2)
  const wire = mesh.material
  assert.equal(wire.wireframe, true)
  part.shade(0)
  assert.equal(mesh.material, original)
  assert.equal(mesh.material[0], surface)
  part.update({ ...part.state(), opacity: 1, visible: true })
  assert.equal(mesh.visible, true)
  assert.equal(surface.transparent, input.transparent)
  assert.equal(edge.transparent, input.transparent)
  let disposed = 0
  for (const m of [preview, wire]) m.addEventListener('dispose', () => disposed++)
  for (const m of original) m.addEventListener('dispose', () => assert.fail('disposed a live VRM material'))
  part.dispose()
  assert.equal(disposed, 2)
})

test('legacy saved edits still address the same surfaces on mixed VRMs', () => {
  const a = outlined()
  const b = new Mesh()
  const c = outlined()
  const d = new Mesh()
  const parts = collectParts([a, b, c, d], true)
  assert.deepEqual(
    parts.map((part) => [part.node.uuid, part.outlined]),
    [
      [b.uuid, false],
      [d.uuid, false],
      [a.uuid, true],
      [c.uuid, true],
    ],
  )
  const old = [
    { ...parts[0].state(), visible: false },
    { ...parts[1].state(), color: '#112233' },
  ]
  old.forEach((edit, i) => parts[i].update(edit))
  assert.ok(a.visible && c.visible && d.visible && !b.visible)
  assert.equal(d.material.color.getHexString(), '112233')
})

test('non-indexed outline passes render all vertices and leave unrelated groups intact', () => {
  const mesh = outlined(false)
  const { geometry } = mesh
  collectParts([mesh], true)
  for (const g of geometry.groups) assert.equal(g.count, geometry.attributes.position.count)
  const ordinary = outlined(false)
  ordinary.geometry.groups[1].start = 12
  const snapshot = structuredClone(ordinary.geometry.groups)
  collectParts([ordinary], true)
  assert.deepEqual(ordinary.geometry.groups, snapshot)
})

test('separate material slots remain independent in each view', () => {
  const shared = new MeshStandardMaterial()
  const mesh = new Mesh(new BoxGeometry(), [shared, shared])
  const parts = collectParts([mesh], false)
  assert.equal(parts.length, 2)
  const [a, b] = parts
  a.update({ ...a.state(), visible: false, color: '#bb5533', roughness: 0.3 })
  assert.ok(mesh.visible && !a.material.visible && b.material.visible)
  assert.equal(a.material.roughness, 0.3)
  assert.equal(b.material.color.getHexString(), 'ffffff')
  assert.equal(shared.visible, true)
  for (const mode of [1, 2, 0]) {
    parts.forEach((p) => p.shade(mode))
    assert.deepEqual(
      mesh.material.map((m) => m.visible),
      [false, true],
    )
  }
})

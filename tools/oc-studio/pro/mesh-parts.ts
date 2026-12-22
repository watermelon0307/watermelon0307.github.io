import {
  MeshBasicMaterial,
  MeshToonMaterial,
  type Color,
  type Material,
  type Mesh,
  type Texture,
} from 'three'

type Surface = Material & {
  color?: Color
  metalness?: number
  roughness?: number
  map?: Texture | null
  normalMap?: Texture | null
  alphaMap?: Texture | null
  isOutline?: boolean
  isMToonMaterial?: boolean
}

function materialInfo(m: Surface) {
  return {
    color: m.color ? '#' + m.color.getHexString() : '#ffffff',
    metalness: m.metalness,
    roughness: m.roughness,
    opacity: m.opacity,
    transparent: m.transparent,
  }
}
type Edit = ReturnType<typeof materialInfo> & { visible: boolean }

function setOpacity(m: Material, s: Pick<Edit, 'opacity' | 'transparent'>) {
  m.opacity = s.opacity
  const transparent = s.transparent || s.opacity < 1
  if (m.transparent !== transparent) {
    m.transparent = transparent
    m.needsUpdate = true
  }
}
function applyMaterial(m: Surface, s: ReturnType<typeof materialInfo>) {
  m.color?.set(s.color)
  if (m.roughness != null && s.roughness != null) m.roughness = s.roughness
  if (m.metalness != null && s.metalness != null) m.metalness = s.metalness
  setOpacity(m, s)
}
function toon(m: Surface) {
  return new MeshToonMaterial({
    color: m.color || 0xffffff,
    map: m.map || null,
    normalMap: m.normalMap || null,
    alphaMap: m.alphaMap || null,
    opacity: m.opacity,
    transparent: m.transparent,
    side: m.side,
    vertexColors: m.vertexColors,
    alphaTest: m.alphaTest,
    depthWrite: m.depthWrite,
  })
}

// three-vrm 3.6 creates two overlapping draw groups for an outlined MToon
// primitive. Three counts vertices, not faces, on non-indexed geometry.
function fixOutlineRange(mesh: Mesh, list: Surface[]) {
  const { geometry } = mesh
  if (geometry.index || list.length !== 2 || !list[0]?.isMToonMaterial || !list[1]?.isOutline) return
  const count = geometry.getAttribute('position').count
  const groups = geometry.groups
  if (
    groups.length === 2 &&
    groups.every((g, i) => g.materialIndex === i && g.start === 0 && g.count * 3 === count)
  ) {
    for (const group of groups) group.count = count
  }
}

function meshParts(node: Mesh, number: number, vrm: boolean) {
  // Keep VRM's exact material objects. Expression binds, UV animation and
  // the outline shader can all refer to them after a display mode switch.
  const grouped = Array.isArray(node.material)
  if (!vrm)
    node.material = Array.isArray(node.material) ? node.material.map((m) => m.clone()) : node.material.clone()
  const original = node.material
  const slots: Surface[] = Array.isArray(original) ? original : [original]
  const surfaces = slots.filter((m) => m && !m.isOutline)
  if (!surfaces.length) return []
  const single = surfaces.length === 1
  const outlines = slots.filter((m) => m?.isOutline)
  if (outlines.length) fixOutlineRange(node, slots)
  const previews = slots.slice()
  const wires = slots.slice()
  return slots.flatMap((material, i) => {
    // A generated outline is another pass over the surface, not a separate
    // clothing part. Replacing the whole array would lose it on restore.
    if (!material || material.isOutline) return []
    const initial = materialInfo(material)
    const preview = toon(material)
    const wire = new MeshBasicMaterial({ wireframe: true, color: 0xc4adff })
    preview.visible = wire.visible = material.visible
    previews[i] = preview
    wires[i] = wire
    const visible = () => (single ? node.visible : material.visible)
    return [
      {
        name: [node.name, material.name].filter(Boolean).join(' · ') || '網格 ' + number,
        node,
        material,
        outlined: outlines.length > 0,
        // Temporarily lowering opacity should not permanently switch a solid
        // surface to transparent rendering after a save and reload.
        state: () => ({ ...materialInfo(material), transparent: initial.transparent, visible: visible() }),
        update(values: Edit) {
          const s = { ...initial, ...values, transparent: initial.transparent }
          applyMaterial(material, s)
          if (single) {
            node.visible = s.visible
            // A transparent surface shouldn't leave a floating contour.
            for (const outline of outlines) setOpacity(outline, s)
          } else {
            material.visible = preview.visible = wire.visible = s.visible
          }
        },
        shade(mode: number) {
          if (mode === 1) {
            applyMaterial(preview, materialInfo(material))
            node.material = grouped ? previews : preview
          }
          // Draw the wireframe only once even when the geometry has a second pass.
          else if (mode === 2) node.material = single ? wire : wires
          else node.material = original
        },
        dispose() {
          preview.dispose()
          wire.dispose()
        },
      },
    ]
  })
}

export function collectParts(meshes: Mesh[], vrm: boolean) {
  // The old editor omitted all arrays and saved the remaining parts by
  // index. Append the newly supported parts so old edits still hit the
  // same meshes in characters that use both kinds of material.
  const plain: ReturnType<typeof meshParts> = []
  const grouped: ReturnType<typeof meshParts> = []
  meshes.forEach((node, i) => {
    const bucket = Array.isArray(node.material) ? grouped : plain
    bucket.push(...meshParts(node, i + 1, vrm))
  })
  return plain.concat(grouped)
}

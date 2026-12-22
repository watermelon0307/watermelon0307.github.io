import { BufferAttribute, BufferGeometry, Mesh } from 'three'
// The touring sample stores the boundaries of its own parametric grids.
// Preview LOD changes only triangle indices, never morph or skin attributes.
// Imported characters without these exact grids retain their original topology.
export function previewGrid(mesh: Mesh) {
  const patches = mesh.userData?.ocTourPatches
  const g = mesh.geometry
  if (!g.index || !Array.isArray(patches) || patches.length > 512) return
  const max = g.getAttribute('position').count
  if (max > 160000 || max < 3) return
  const indices: number[] = []
  let last = 0,
    source = 0
  for (const grid of patches) {
    if (!Array.isArray(grid) || grid.length !== 3 || !grid.every(Number.isSafeInteger)) return
    const [start, cols, rows] = grid
    if (start !== last || cols <= 0 || rows <= 0 || cols > 512 || rows > 512) return
    last = start + (cols + 1) * (rows + 1)
    source += cols * rows * 6
    if (last > max) return
    const c = cols <= 10 ? cols : Math.max(9, Math.ceil(cols * 0.48))
    const r = rows <= 3 ? rows : Math.max(3, Math.ceil(rows * 0.47))
    const vertex = (x: number, y: number) =>
      start + Math.round((y * rows) / r) * (cols + 1) + Math.round((x * cols) / c)
    for (let y = 0; y < r; y++)
      for (let x = 0; x < c; x++) {
        const a = vertex(x, y),
          b = vertex(x + 1, y),
          c1 = vertex(x, y + 1),
          d = vertex(x + 1, y + 1)
        indices.push(a, b, d, a, d, c1)
      }
  }
  if (last !== max || source !== g.index.count) return
  const original = g.index
  const preview = new BufferAttribute(max > 65535 ? new Uint32Array(indices) : new Uint16Array(indices), 1)
  return { g, original, preview }
}
type Quality = 'auto' | 'full' | 'fast'
export class RenderQuality {
  quality: Quality = 'auto'
  autoLow = false
  detail = true
  private preview = false
  private lowFrames = 0
  private highFrames = 0
  private substitutes: { g: BufferGeometry; original: BufferAttribute; preview: BufferAttribute }[] = []
  constructor(meshes: Mesh[]) {
    const set = new Set<BufferGeometry>()
    for (const mesh of meshes) {
      if (set.has(mesh.geometry)) continue
      set.add(mesh.geometry)
      const item = previewGrid(mesh)
      if (item) this.substitutes.push(item)
    }
  }
  get slow() {
    return this.quality === 'fast' || (this.quality === 'auto' && this.autoLow)
  }
  sample(dt: number, active: boolean) {
    if (!active || this.quality !== 'auto') return
    this.lowFrames = dt > 45 ? this.lowFrames + 1 : 0
    this.highFrames = dt < 18 ? this.highFrames + 1 : 0
    if (this.lowFrames >= 5) this.autoLow = true
    if (this.highFrames >= 210) this.autoLow = false
  }
  usePreview(on: boolean) {
    if (on === this.preview) return
    this.preview = on
    for (const p of this.substitutes) p.g.setIndex(on ? p.preview : p.original)
  }
}

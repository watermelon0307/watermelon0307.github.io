import type { FaceObservation } from '../../../oc-studio/pro/types.ts'
import { limit } from '../../../oc-studio/pro/types.ts'

type Point = { x: number; y: number; z: number }
type Crop = { x: number; y: number; size: number }
type Surface = HTMLVideoElement | HTMLCanvasElement | OffscreenCanvas | ImageBitmap
type Canvas = OffscreenCanvas | HTMLCanvasElement
// Derive only a coarse exposure reading from the rectangle of the face, never
// return pixels. Restore crop coordinates before measuring motion or drawing.
export function faceMetadata() {
  let patch: Canvas | undefined,
    light: number | undefined,
    last = -Infinity
  function read(input: Surface, x: number, y: number, width: number, height: number, time: number) {
    if (time - last < 280) return light
    last = time
    try {
      if (!patch) {
        patch =
          typeof OffscreenCanvas !== 'undefined'
            ? new OffscreenCanvas(12, 12)
            : document.createElement('canvas')
        patch.width = patch.height = 12
      }
      const ctx = patch.getContext('2d', { willReadFrequently: true }) as
        CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
      if (!ctx) return
      ctx.drawImage(input, x, y, width, height, 0, 0, 12, 12)
      const rgba = ctx.getImageData(0, 0, 12, 12).data
      ctx.clearRect(0, 0, 12, 12)
      let sum = 0
      for (let i = 0; i < rgba.length; i += 4)
        sum += 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]
      light = Math.round(sum / 144)
      return light
    } catch {
      return
    }
  }
  function build(
    input: Surface,
    time: number,
    points: Point[],
    matrix: number[],
    w: number,
    h: number,
    crop?: Crop,
  ): Partial<FaceObservation> {
    if (points?.length !== 478 || matrix?.length !== 16 || !matrix.every(Number.isFinite))
      return { quality: 0 }
    const coords = new Float32Array(points.length * 3)
    let inside = 0,
      loX = 1,
      loY = 1,
      hiX = 0,
      hiY = 0
    for (let i = 0; i < points.length; i++) {
      const p = points[i]
      if (!Number.isFinite(p.x + p.y + p.z)) return { quality: 0 }
      const x = crop ? (crop.x + crop.size * p.x) / w : p.x
      const y = crop ? (crop.y + crop.size * p.y) / h : p.y
      coords[3 * i] = x
      coords[3 * i + 1] = y
      coords[3 * i + 2] = p.z * (crop ? crop.size / w : 1)
      if (x >= 0 && y >= 0 && x <= 1 && y <= 1) inside++
      loX = Math.min(loX, p.x)
      hiX = Math.max(hiX, p.x)
      loY = Math.min(loY, p.y)
      hiY = Math.max(hiY, p.y)
    }
    const width = 'videoWidth' in input ? input.videoWidth : input.width
    const height = 'videoHeight' in input ? input.videoHeight : input.height
    const light = read(
      input,
      Math.max(0, loX + 0.13 * (hiX - loX)) * width,
      Math.max(0, loY + 0.08 * (hiY - loY)) * height,
      Math.min(1, hiX - loX) * 0.74 * width,
      Math.min(1, hiY - loY) * 0.84 * height,
      time,
    )
    const span = Math.hypot(
      (coords[468 * 3] - coords[473 * 3]) * w,
      (coords[468 * 3 + 1] - coords[473 * 3 + 1]) * h,
    )
    // This is a geometric usability measure, not a MediaPipe confidence.
    const coverage = limit((inside / 478 - 0.61) / 0.36)
    const resolution = limit((span - 3) / 30)
    const quality = limit(coverage * resolution)
    return { landmarks: coords, frame: [w, h], light, quality, matrix: Array.from(matrix), source: 'camera' }
  }
  function close() {
    if (patch) patch.width = patch.height = 1
    patch = undefined
  }
  return { build, close }
}

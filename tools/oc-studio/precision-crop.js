// When the whole person fits in the camera, the face and hands can be
// only a few percent of the frame. Re-sample the original pixels before
// MediaPipe resizes them to its detector inputs. No image is retained.
export function regions(points, w, h) {
  const good = (i) =>
    points?.[i]?.[2] >= 0.66 &&
    points[i][0] >= 0 &&
    points[i][0] <= 1 &&
    points[i][1] >= 0 &&
    points[i][1] <= 1
  const point = (i) => [points[i][0] * w, points[i][1] * h]
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const square = ([x, y], size) => ({ x: x - size / 2, y: y - size / 2, size })
  const small = Math.min(w, h)
  const hands = []
  if (!good(11) || !good(12)) return { hands }
  const span = distance(point(11), point(12))
  if (span < 0.047 * small || span > 0.55 * small) return { hands }
  let face
  if (good(0) && good(2) && good(5)) {
    const [x, y] = point(0)
    const eye = distance(point(2), point(5))
    const size = Math.max(span * 1.32, eye * 6.6, small * 0.17, 72)
    if (eye >= 3 && size < small * 0.72) face = square([x, y - 0.04 * size], size)
  }
  for (const s of [0, 1]) {
    if (!good(15 + s)) continue
    const wrist = point(15 + s)
    const tips = [17 + s, 19 + s, 21 + s].filter(good).map(point)
    const length = Math.max(0, ...tips.map((p) => distance(p, wrist)))
    const center = [0, 1].map((i) =>
      tips.length
        ? 0.62 * wrist[i] + (0.38 * tips.reduce((sum, v) => sum + v[i], 0)) / tips.length
        : wrist[i],
    )
    const size = Math.max(span * 1.4, length * 4.2, small * 0.18, 90)
    if (size > small * 0.78) continue
    hands.push({ ...square(center, size), wrist, side: s === 0 ? 'Left' : 'Right' })
  }
  if (
    hands.length === 2 &&
    distance(hands[0].wrist, hands[1].wrist) < Math.max(hands[0].size, hands[1].size) * 0.7
  )
    return { face, hands: [] }
  return { face, hands }
}

export function detailInput() {
  let canvas, ctx
  function crop(source, boxes, size) {
    const width = size * boxes.length
    if (!canvas) {
      canvas =
        typeof OffscreenCanvas !== 'undefined'
          ? new OffscreenCanvas(width, size)
          : document.createElement('canvas')
      ctx = canvas.getContext('2d', { alpha: false })
    }
    if (!ctx) return source
    if (canvas.width !== width || canvas.height !== size) {
      canvas.width = width
      canvas.height = size
    }
    ctx.fillStyle = '#222'
    ctx.fillRect(0, 0, width, size)
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i]
      ctx.drawImage(source, b.x, b.y, b.size, b.size, i * size, 0, size, size)
    }
    return canvas
  }
  function release() {
    if (canvas) canvas.width = canvas.height = 1
    ctx = canvas = null
  }
  return { crop, release }
}

// The hand model reports metric coordinates relative to its own wrist. Only
// the normalized image coordinates need the inverse crop transform.
export function restoreCrops(detections, boxes, w, h) {
  const out = []
  for (const d of detections) {
    const anchor = d.points[0]
    const i = Math.floor(anchor[0] * boxes.length)
    const box = boxes[i]
    if (!box || d.points.some(([x]) => Math.abs(x * boxes.length - i - 0.5) > 0.535)) continue
    const points = d.points.map(([x, y]) => [
      (box.x + (x * boxes.length - i) * box.size) / w,
      (box.y + y * box.size) / h,
    ])
    const offset = Math.hypot(points[0][0] * w - box.wrist[0], points[0][1] * h - box.wrist[1])
    if (offset > box.size * 0.41) continue
    const sure = offset < box.size * 0.21 && d.confidence < 0.76
    out.push({ ...d, points, label: sure ? box.side : d.label })
  }
  return out
}

// In face + hands mode there is no pose detector to supply wrist boxes.
// Recover a small hand near its last measured position. Never invent a
// detection, extrapolate fingers or hide a newly arriving second hand.
export function handRegions() {
  const last = new Map()
  let count = 0
  function remember(detections, w, h, time) {
    const labels = new Set()
    for (const { label, points, confidence } of detections) {
      if (!points || points.length !== 21 || confidence < 0.56 || labels.has(label)) continue
      if (!points.every(([x, y]) => Number.isFinite(x + y) && x >= 0 && x <= 1 && y >= 0 && y <= 1)) continue
      labels.add(label)
      const x = points.map((p) => p[0]),
        y = points.map((p) => p[1])
      const x0 = Math.min(...x),
        x1 = Math.max(...x),
        y0 = Math.min(...y),
        y1 = Math.max(...y)
      const span = Math.max((x1 - x0) * w, (y1 - y0) * h)
      if (span < 18) continue
      last.set(label, {
        at: time,
        center: [(x0 + x1) / 2, (y0 + y1) / 2],
        width: x1 - x0,
        height: y1 - y0,
        wrist: points[0].slice(),
        aspect: w / h,
      })
    }
    count = labels.size
  }
  function boxes(w, h, time) {
    if (!last.has('Left') || !last.has('Right')) return
    const small = Math.min(w, h)
    const boxes = []
    for (const side of ['Left', 'Right']) {
      const entry = last.get(side)
      if (time - entry.at > 380 || time < entry.at || Math.abs(entry.aspect - w / h) > 0.05) return
      const span = Math.max(entry.width * w, entry.height * h)
      if (span > small * (count === 2 ? 0.24 : 0.48)) return
      const size = Math.max(100, 0.205 * small, span * (count === 2 ? 2.55 : 2.15))
      const wrist = [entry.wrist[0] * w, entry.wrist[1] * h]
      boxes.push({
        x: entry.center[0] * w - size * 0.5,
        y: entry.center[1] * h - size * 0.5,
        size,
        side,
        wrist,
      })
    }
    const [a, b] = boxes
    if (Math.hypot(a.wrist[0] - b.wrist[0], a.wrist[1] - b.wrist[1]) < 0.69 * Math.max(a.size, b.size)) return
    return boxes
  }
  return { remember, boxes }
}

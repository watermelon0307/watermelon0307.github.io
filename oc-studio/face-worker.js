// Classic worker so the MediaPipe loader can use importScripts.
let detector
function canvas() {
  // Some versions of WebKit expose OffscreenCanvas but only support 2D.
  const target = new OffscreenCanvas(1, 1)
  if (!target.getContext('webgl2')) throw Error('Offscreen WebGL')
  return target
}
onmessage = async ({ data }) => {
  if (data.mode) {
    try {
      const { openDetector } = await import('./face-engine.min.js?v=3')
      detector = await openDetector(data.mode, canvas, data.options)
      postMessage({ ready: true, compute: detector.compute })
    } catch {
      postMessage({ error: 'init' })
    }
    return
  }
  try {
    const start = performance.now()
    const result = detector.detect(data.bitmap, data.time, data.hints)
    postMessage({ result, time: data.time, detector: performance.now() - start })
  } catch {
    postMessage({ error: 'frame' })
  } finally {
    data.bitmap.close()
  }
}

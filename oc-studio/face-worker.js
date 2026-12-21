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
      const { openDetector } = await import('./face-engine.min.js?v=2')
      detector = await openDetector(data.mode, canvas)
      postMessage({ ready: true })
    } catch {
      postMessage({ error: 'init' })
    }
    return
  }
  try {
    const result = detector.detect(data.bitmap, data.time)
    postMessage({ result })
  } catch {
    postMessage({ error: 'frame' })
  } finally {
    data.bitmap.close()
  }
}

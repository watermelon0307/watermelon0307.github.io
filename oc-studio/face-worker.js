// Classic worker so the MediaPipe loader can use importScripts.
let detector
async function start() {
  try {
    // Some WebKit versions expose OffscreenCanvas, but only support 2D in a
    // worker. Pick the fallback before transferring a second copy of the model.
    const canvas = new OffscreenCanvas(1, 1)
    if (!canvas.getContext('webgl2')) throw Error('Offscreen WebGL')
    const { openDetector } = await import('./face-engine.min.js?v=1')
    detector = await openDetector(canvas)
    postMessage({ ready: true })
  } catch {
    postMessage({ error: 'init' })
  }
}
onmessage = ({ data }) => {
  try {
    const result = detector.detect(data.bitmap, data.time)
    postMessage({ result })
  } catch {
    postMessage({ error: 'frame' })
  } finally {
    data.bitmap.close()
  }
}
start()

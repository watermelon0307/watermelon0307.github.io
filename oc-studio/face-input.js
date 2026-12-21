// One explicit camera session. At most one frame is in inference, even on a slow phone.
export function cameraSession(video, { mode, status, result, failure }) {
  let stream,
    worker,
    detector,
    timer,
    running = true
  let videoFrame,
    raf,
    lastTime = -Infinity,
    lastMediaTime = -1
  let watchdog,
    busy = false,
    mainThread = false

  function release() {
    if (!running) return
    running = false
    clearTimeout(timer)
    clearTimeout(watchdog)
    if (videoFrame != null) video.cancelVideoFrameCallback(videoFrame)
    cancelAnimationFrame(raf)
    worker?.terminate()
    stream?.getTracks().forEach((track) => track.stop())
    if (stream && video.srcObject === stream) {
      video.pause()
      video.srcObject = null
    }
    try {
      detector?.close()
    } catch {
      /* A lost graphics context may already be unavailable. */
    }
    detector = worker = stream = null
  }
  function fail(message) {
    if (!running) return
    release()
    failure(message)
  }
  function timeout(ms, message) {
    clearTimeout(timer)
    timer = setTimeout(() => fail(message), ms)
  }
  function onResult(data) {
    if (!running) return
    busy = false
    clearTimeout(watchdog)
    watchdog = setTimeout(() => fail('攝影機畫面已中斷，請重新開啟。'), 12000)
    try {
      result(data, performance.now())
    } catch {
      fail('無法套用動作，請檢查模型的表情與骨骼設定。')
    }
  }
  async function sendFrame(active, time) {
    let bitmap
    try {
      bitmap = await createImageBitmap(video)
      if (!running || worker !== active) {
        bitmap.close()
        return
      }
      active.postMessage({ bitmap, time }, [bitmap])
    } catch {
      bitmap?.close()
      fallback()
    }
  }
  function tick(time) {
    if (!running) return
    if (video.requestVideoFrameCallback) videoFrame = video.requestVideoFrameCallback(tick)
    else raf = requestAnimationFrame(tick)
    if (
      busy ||
      video.readyState < 2 ||
      !video.videoWidth ||
      video.currentTime === lastMediaTime ||
      time - lastTime < (mainThread ? 62 : mode === 'both' ? 42 : 32)
    )
      return
    lastMediaTime = video.currentTime
    lastTime = time
    busy = true
    if (mainThread) {
      try {
        onResult(detector.detect(video, time))
      } catch {
        fail('無法分析攝影機畫面，請更新瀏覽器後重試。')
      }
      return
    }
    sendFrame(worker, time)
  }
  function ready() {
    clearTimeout(timer)
    status('seeking')
    watchdog = setTimeout(() => fail('無法取得攝影機畫面，請檢查裝置後重試。'), 16000)
    raf = requestAnimationFrame(tick)
  }
  async function fallback() {
    if (!running || mainThread) return
    mainThread = true
    worker?.terminate()
    worker = null
    if (videoFrame != null) video.cancelVideoFrameCallback(videoFrame)
    cancelAnimationFrame(raf)
    clearTimeout(watchdog)
    busy = false
    timeout(60000, '辨識程式載入逾時，請確認網路後重試。')
    try {
      const { openDetector } = await import('./face-engine.min.js?v=2')
      if (!running) return
      const engine = await openDetector(mode)
      if (!running) return engine.close()
      detector = engine
      ready()
    } catch {
      fail('無法啟動辨識，請檢查網路與硬體加速後重試。')
    }
  }
  function initDetector() {
    status('loading')
    timeout(60000, '辨識程式載入逾時，請確認網路後重試。')
    if (!window.Worker || !window.createImageBitmap || !window.OffscreenCanvas) return fallback()
    try {
      const active = new Worker(new URL('./face-worker.js?v=2', import.meta.url))
      worker = active
      active.onmessage = ({ data }) => {
        if (!running || worker !== active) return
        if (data.error) return fallback()
        if (data.ready) ready()
        else onResult(data.result)
      }
      active.onerror = (e) => {
        e.preventDefault()
        fallback()
      }
      active.onmessageerror = fallback
      active.postMessage({ mode })
    } catch {
      fallback()
    }
  }
  async function start() {
    if (!window.isSecureContext) return fail('請用 HTTPS 開啟工作室，才能使用攝影機。')
    if (!navigator.mediaDevices?.getUserMedia)
      return fail('此瀏覽器無法使用攝影機，請用新版 Safari、Chrome 或 Firefox 開啟。')
    status('asking')
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      })
      if (!running) {
        media.getTracks().forEach((track) => track.stop())
        return
      }
      stream = media
      const track = media.getVideoTracks()[0]
      if (!track || track.readyState === 'ended') return fail('找不到可用的攝影機。')
      track.onended = () => fail('攝影機已中斷，請檢查裝置後重試。')
      timeout(15000, '攝影機沒有傳回畫面，請重新開啟。')
      video.muted = true
      video.playsInline = true
      video.srcObject = stream
      await video.play()
      if (running) initDetector()
    } catch (e) {
      const messages = {
        NotAllowedError: '未取得攝影機權限。請在瀏覽器的網站設定允許相機，再試一次。',
        SecurityError: '攝影機已被網站或裝置設定封鎖。',
        NotFoundError: '找不到攝影機，請連接裝置後重試。',
        NotReadableError: '無法讀取攝影機，請先關閉其他正在使用鏡頭的程式。',
        OverconstrainedError: '此攝影機不支援目前的影像設定。',
      }
      fail(messages[e.name] || '無法開啟攝影機，請檢查裝置與權限。')
    }
  }
  return { start, stop: release }
}

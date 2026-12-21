// One explicitly authorized video stream, no audio. Every inference path
// has a single-slot queue. Skip old frames when a detector cannot keep up.
export function cameraSession(
  video,
  { mode, status, result, failure, precision, device = 'default', resolution = 1080, readyDevice },
) {
  let stream, detector, timer, watchdog, videoFrame, raf
  let running = true,
    mainThread = false,
    lanes = [],
    hints = null,
    lastMediaTime = -1
  function resetProcessing() {
    clearTimeout(watchdog)
    if (videoFrame != null) video.cancelVideoFrameCallback(videoFrame)
    cancelAnimationFrame(raf)
    for (const l of lanes) l.worker?.terminate()
    lanes = []
    hints = null
    detector?.close()
    detector = null
  }
  function release() {
    if (!running) return
    running = false
    clearTimeout(timer)
    stream?.getTracks().forEach((track) => track.stop())
    if (stream && video.srcObject === stream) {
      video.pause()
      video.srcObject = null
    }
    stream = null
    resetProcessing()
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
  function onResult(lane, data, inference) {
    if (!running || !lanes.includes(lane)) return
    const now = performance.now()
    lane.busy = false
    lane.last = now
    if (now - lane.time > 210) lane.slow = true
    else if (now - lane.time < 45) lane.slow = false
    if ('pose' in data)
      hints = data.pose && {
        points: data.pose.points,
        time: lane.time,
        width: lane.width,
        height: lane.height,
      }
    try {
      result(
        data,
        now,
        precision && {
          kind: lane.name,
          compute: lane.compute,
          start: lane.time,
          delay: now - lane.time,
          detector: mainThread ? now - lane.time : inference,
          width: lane.width,
          height: lane.height,
          mainThread,
        },
      )
    } catch {
      fail('無法套用動作，請檢查模型的表情與骨骼設定。')
    }
  }
  async function sendFrame(lane, pose) {
    let bitmap
    try {
      // The detector downsizes its input internally. Retain camera detail
      // for the cropped face and hands, scale wide full-frame passes once.
      const budget = lane.slow
        ? lane.name === 'pose'
          ? 512
          : pose?.length
            ? 1280
            : lane.name === 'face'
              ? 512
              : 680
        : lane.name === 'pose'
          ? 864
          : pose?.length
            ? 1920
            : 1280
      const factor = precision ? Math.min(1, budget / Math.max(lane.width, lane.height)) : 1
      if (factor < 1) {
        const size = {
          resizeWidth: Math.round(lane.width * factor),
          resizeHeight: Math.round(lane.height * factor),
          resizeQuality: 'low',
        }
        try {
          bitmap = await createImageBitmap(video, size)
        } catch {
          bitmap = await createImageBitmap(video)
        }
      } else bitmap = await createImageBitmap(video)
      if (!running || !lanes.includes(lane)) {
        bitmap.close()
        return
      }
      lane.worker.postMessage({ bitmap, time: lane.time, hints: pose }, [bitmap])
    } catch {
      bitmap?.close()
      if (lanes.includes(lane)) fallback()
    }
  }
  function tick() {
    if (!running) return
    if (video.requestVideoFrameCallback) videoFrame = video.requestVideoFrameCallback(tick)
    else raf = requestAnimationFrame(tick)
    if (video.readyState < 2 || !video.videoWidth || video.currentTime === lastMediaTime) return
    lastMediaTime = video.currentTime
    const time = performance.now()
    for (const lane of lanes) {
      const interval = mainThread
        ? 62
        : precision
          ? lane.name === 'pose'
            ? 32
            : lane.name === 'hands'
              ? 23
              : 15
          : mode === 'both'
            ? 42
            : 32
      if (lane.busy || time - lane.time < interval) continue
      lane.time = time
      lane.busy = true
      lane.width = video.videoWidth
      lane.height = video.videoHeight
      if (mainThread) {
        try {
          onResult(lane, detector.detect(video, time))
        } catch {
          fail('無法分析攝影機畫面，請更新瀏覽器後重試。')
        }
        return
      }
      const fresh =
        hints &&
        time - hints.time < (lane.slow ? 1050 : 420) &&
        hints.width === lane.width &&
        hints.height === lane.height
      sendFrame(lane, fresh && lane.name !== 'pose' ? hints.points : undefined)
    }
  }
  function ready() {
    clearTimeout(timer)
    status('seeking')
    const now = performance.now()
    for (const lane of lanes) lane.last = now
    function check() {
      if (!running) return
      if (lanes.some((l) => performance.now() - l.last > 16000))
        return fail('攝影機或追蹤訊號已中斷，請重新開啟。')
      watchdog = setTimeout(check, 1000)
    }
    check()
    raf = requestAnimationFrame(tick)
  }
  async function fallback() {
    if (!running || mainThread) return
    mainThread = true
    resetProcessing()
    status('loading')
    timeout(90000, '辨識程式載入逾時，請確認網路後重試。')
    try {
      const { openDetector } = await import('./face-engine.min.js?v=4')
      if (!running) return
      const engine = await openDetector(precision ? 'multi' : mode, undefined, precision)
      if (!running) return engine.close()
      detector = engine
      lanes = [{ name: 'main', compute: engine.compute, time: -Infinity }]
      ready()
    } catch {
      fail('無法啟動辨識，請確認網路與硬體加速，或改用標準模式。')
    }
  }
  function initDetector() {
    status('loading')
    timeout(90000, '辨識程式載入逾時，請確認網路後重試。')
    if (!window.Worker || !window.createImageBitmap || !window.OffscreenCanvas) return fallback()
    try {
      // High precision keeps the slow body model off the face and hand paths.
      // The default profile still uses only one worker.
      lanes = (precision?.tracks || [mode]).map((name) => ({ name, time: -Infinity }))
      for (const lane of lanes) {
        const active = new Worker(new URL('./face-worker.js?v=4', import.meta.url))
        lane.worker = active
        active.onmessage = ({ data }) => {
          if (!running || !lanes.includes(lane)) return
          if (data.error) return fallback()
          if (data.ready) {
            lane.ready = true
            lane.compute = data.compute
            if (lanes.every((l) => l.ready)) ready()
          } else onResult(lane, data.result, data.detector)
        }
        active.onerror = (e) => {
          e.preventDefault()
          if (lanes.includes(lane)) fallback()
        }
        active.onmessageerror = () => {
          if (lanes.includes(lane)) fallback()
        }
        active.postMessage({ mode: lane.name, options: precision })
      }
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
          ...(device.startsWith('id:')
            ? { deviceId: { exact: device.slice(3) } }
            : { facingMode: { ideal: device === 'environment' ? 'environment' : 'user' } }),
          width: { ideal: precision ? Math.round((resolution * 16) / 9) : 640 },
          height: { ideal: precision ? resolution : 480 },
          frameRate: { ideal: precision ? 60 : 30 },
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
      if (running && readyDevice) {
        const reason = readyDevice(track.getSettings?.().deviceId)
        if (reason) return fail(reason)
      }
      if (running) initDetector()
    } catch (e) {
      const messages = {
        NotAllowedError: '未取得攝影機權限。請在瀏覽器的網站設定允許相機，再試一次。',
        SecurityError: '攝影機已被網站或裝置設定封鎖。',
        NotFoundError: '找不到攝影機，請連接裝置後重試。',
        NotReadableError: '無法讀取攝影機，請先關閉其他正在使用鏡頭的程式。',
        OverconstrainedError: device.startsWith('id:')
          ? '找不到上次使用的攝影機。請在控制台選「前置或預設攝影機」再試。'
          : '此攝影機不支援目前的影像設定。',
      }
      fail(messages[e.name] || '無法開啟攝影機，請檢查裝置與權限。')
    }
  }
  return { start, stop: release }
}

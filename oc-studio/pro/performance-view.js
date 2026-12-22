import { $ } from '../common.js'
import { shown } from './mapping.js'
import { defaultRule } from './parameter-mapper.ts'
const fps = (n) => (n == null ? '—' : n.toFixed(1) + ' fps')

export function performanceView(runtime) {
  const r = runtime,
    overlay = $('faceOverlay')
  const ctx = overlay.getContext('2d')
  let last = 0,
    history = 0,
    reported = 0
  function draw(face) {
    const enabled = !!(r.enabled && $('drawPoints').checked && face?.landmarks && r.engine.live)
    overlay.hidden = !enabled
    $('cameraMonitor').classList.toggle('mesh', enabled)
    if (!enabled || !ctx) return
    const w = overlay.clientWidth,
      h = overlay.clientHeight
    if (!w || !h) return
    const dpr = Math.min(devicePixelRatio || 1, 2)
    if (overlay.width !== Math.round(w * dpr) || overlay.height !== Math.round(h * dpr)) {
      overlay.width = Math.round(w * dpr)
      overlay.height = Math.round(h * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const [iw, ih] = face.frame
    let scale = Math.min(w / iw, h / ih),
      cx = 0.5,
      cy = 0.5
    const points = face.landmarks
    if ($('capturePanel').dataset.mode === 'face' && !$('cameraMonitor').classList.contains('showVideo')) {
      // Enlarge the face mesh in privacy mode. When the camera is visible,
      // always keep the overlay aligned to the actual image rectangle.
      let lo = iw,
        hi = 0,
        top = ih,
        bottom = 0
      for (let i = 0; i < 478; i++) {
        const x = points[i * 3] * iw,
          y = points[i * 3 + 1] * ih
        lo = Math.min(lo, x)
        hi = Math.max(hi, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
      cx = (lo + hi) / (2 * iw)
      cy = (top + bottom) / (2 * ih)
      scale = 0.85 * Math.min((w - 34) / Math.max(hi - lo, 1), h / Math.max(bottom - top, 1))
    }
    const reverse = $('captureMirror').checked
    const xy = (i) => [
      w * 0.5 + (points[i * 3] - cx) * iw * scale * (reverse ? -1 : 1),
      h * 0.5 + (points[i * 3 + 1] - cy) * ih * scale,
    ]
    const size = Math.max(0.85, Math.min(w, h) / 115)
    ctx.fillStyle = '#d9ceffaf'
    for (let i = 0; i < 468; i++) {
      const [x, y] = xy(i)
      ctx.fillRect(x - size * 0.5, y - size * 0.5, size, size)
    }
    ctx.lineWidth = 0.9
    ctx.strokeStyle = '#c8b4ff'
    const lines = [
      [
        10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148,
        176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10,
      ],
      [33, 160, 159, 158, 133, 153, 145, 144, 33],
      [263, 387, 386, 385, 362, 380, 374, 373, 263],
      [70, 63, 105, 66, 107],
      [336, 296, 334, 293, 300],
      [61, 40, 37, 0, 267, 270, 291, 321, 314, 17, 84, 91, 61],
      [78, 81, 13, 311, 308, 402, 14, 178, 78],
    ]
    for (const arr of lines) {
      ctx.beginPath()
      arr.forEach((i, k) => (k ? ctx.lineTo(...xy(i)) : ctx.moveTo(...xy(i))))
      ctx.stroke()
    }
    for (const i of [468, 473]) {
      ctx.fillStyle = '#90ffe0'
      ctx.beginPath()
      ctx.arc(...xy(i), Math.max(1, size * 1.5), 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const set = (id, x) => {
    if ($(id).textContent !== x) $(id).textContent = x
  }
  function refresh(now) {
    if (!r.enabled || !r.model) return
    const { render, tracked, latency } = r.monitor.stats(now)
    set('renderRate', fps(render))
    set('faceRate', fps(tracked))
    set('faceDelay', latency === null ? '—' : latency + ' ms')
    const { mapper, live } = r.engine
    const key = $('scopeKey').value
    const { low, high } = defaultRule(key)
    const a = r.tracking && live ? mapper.last[key] : null,
      b = r.tracking && live ? mapper.outputs[key] : null
    set('scopeIn', '輸入 ' + shown(key, a))
    set('scopeOut', '輸出 ' + shown(key, b))
    r.monitor.draw(now, low, high)
    r.mapping.feedback()
    if (now - reported > 900 && $('performanceSummary').offsetWidth) {
      reported = now
      const { channels, renderFps, windowMs, faceDispatchToRenderMs: ms } = r.monitor.history.report(now)
      const paired = r.external && r.tracks.includes('hands')
      const labels = {
        main: '整體',
        face: '面部',
        pose: '身體',
        hands: '雙手',
        external: paired ? '桌機臉＋手' : '外部面捕',
      }
      const parts = [
        '最近 ' + (windowMs / 1000).toFixed(1) + ' 秒',
        '渲染 ' + fps(renderFps),
        ...channels.map((c) => labels[c.kind] + ' ' + fps(c.fps)),
      ]
      if (ms)
        parts.push('面部處理中位數 ' + Math.round(ms.median) + ' ms', 'P95 ' + Math.round(ms.p95) + ' ms')
      const nativeTime = channels.find((c) => c.kind === 'external')?.inferenceMs
      if (nativeTime)
        parts.push(
          '外部辨識中位數 ' + Math.round(nativeTime.median) + ' ms',
          'P95 ' + Math.round(nativeTime.p95) + ' ms',
        )
      set('performanceSummary', parts.join(' · '))
    }
    if (now - history > 290) {
      history = now
      r.wizard.prompt()
      const stale = now - last > 2400
      if (stale || !r.tracking) draw()
      const seen = live && r.tracking && !stale
      set('qualityScore', !seen ? '—' : Math.round(100 * r.engine.quality) + '%')
      set(
        'lightScore',
        !seen || r.external || !Number.isFinite(r.light) ? '—' : Math.round(r.light / 2.55) + '%',
      )
      set(
        'proStatus',
        !r.tracking
          ? r.simulating
            ? '手動預覽 · 未追蹤'
            : '尚未收到追蹤資料'
          : !r.tracks.includes('face')
            ? '目前模式未啟用面部辨識'
            : !seen
              ? '等待清晰的臉部訊號'
              : r.external
                ? r.computeText === 'desktop'
                  ? r.tracks.includes('hands')
                    ? '桌機臉＋手 · 本機辨識'
                    : '桌機辨識 · 影像留在來源端'
                  : '外部輸入 · 網頁鏡頭關閉'
                : r.engine.quality < 0.55
                  ? '臉部較小，請靠近攝影機。'
                  : '面部訊號已連動' +
                    (r.computeText ? ' · ' + r.computeText + ' · ' + r.model.previewMode() : ''),
      )
      if (!seen) (set('landmarkCount', '—'), set('blendCount', '—'))
    }
  }
  function observe(data, measurement, now) {
    if (measurement) r.monitor.observe(measurement, now)
    if (!Object.hasOwn(data, 'face')) return
    const key = $('scopeKey').value
    if (data.face && r.engine.live && measurement)
      r.monitor.trace(now, r.engine.mapper.last[key] || 0, r.engine.mapper.outputs[key] || 0)
    if (now - last < 45) return
    last = now
    const face = data.face
    r.light = face?.light
    if (r.external && face) r.computeText = face.source
    else if (measurement?.compute) r.computeText = measurement.compute
    draw(face)
    set(
      'landmarkCount',
      face?.landmarks ? String(face.landmarks.length / 3) : face?.pointCount ? String(face.pointCount) : '—',
    )
    set('blendCount', face ? String(Object.keys(face.scores).length) : '—')
  }
  function clear() {
    draw()
    r.light = undefined
    r.monitor.stop()
    for (const id of ['faceDelay', 'faceRate', 'landmarkCount', 'blendCount', 'qualityScore', 'lightScore'])
      set(id, '—')
  }
  return { refresh, observe, clear, hideOverlay: () => draw() }
}

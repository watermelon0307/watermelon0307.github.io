import { $, toast, download } from '../common.js'
import { createDock } from './dock.js'
import { FaceTrackingEngine } from './engine.ts'
import { ProfileStore } from './profiles.ts'
import { scanRoles } from './rig.ts'
import { PerformanceMonitor } from './performance.ts'
import { CameraTrackingProvider, SocketTrackingProvider, StudioSocket } from './providers.ts'
import { setupMapping, modelInfo } from './mapping.js'
import { setupWizard } from './wizard.js'
import { createPerformanceControls } from './performance-controls.js'
import { performanceView } from './performance-view.js'
import { defaultOptions } from './types.ts'

const root = document.documentElement
function localKey(key, value) {
  try {
    if (value === undefined) return localStorage.getItem('oc.face.' + key)
    localStorage.setItem('oc.face.' + key, value)
  } catch {}
}
function profileDevice(device) {
  if (device !== 'default' && device !== 'environment') return device
  const resolved = localKey('source.' + device)
  return resolved?.startsWith('id:') ? resolved : device
}
function toggleView(yes) {
  root.classList.toggle('onAir', yes)
  $('exitBroadcast').hidden = !yes
  if (yes) root.dataset.output = $('stageOutput').value
  else delete root.dataset.output
}
function loadValue(id, v) {
  const el = $(id)
  el.value = Math.round(v * 100)
  el.oninput()
}
export class FaceStudio {
  enabled = false
  tracking = false
  external = false
  simulating = false
  stored = false
  initialized = false
  source = 'default'
  tracks = []
  output = new StudioSocket((state) => {
    $('outState').textContent = state
  })
  constructor(api) {
    this.api = api
    this.dock = createDock()
    this.monitor = new PerformanceMonitor($('scopeTrace'))
    this.stats = performanceView(this)
    this.mapping = setupMapping(this)
    this.wizard = setupWizard(this)
    this.actor = createPerformanceControls(this)
    this.initActions()
  }
  get connection() {
    return { url: $('wsAddress').value.trim(), token: $('wsToken').value.trim() }
  }
  get settings() {
    return this.profile?.settings ?? defaultOptions()
  }
  get faceAvailable() {
    return !!(
      this.rig?.count ||
      this.rig?.head >= 0 ||
      this.bones?.jaw != null ||
      this.bones?.leftEye != null ||
      this.bones?.rightEye != null
    )
  }
  initActions() {
    $('startExample').onclick = () => $('demoModel').click()
    $('chooseLocal').onclick = $('changeModel').onclick = () => $('modelFile').click()
    $('modelHistory').onclick = () => $('assets').click()
    $('refreshCameras').onclick = () => this.devices(true)
    $('cameraDevice').onchange = () => {
      this.source = $('cameraDevice').value
      localKey('device', this.source)
      this.changeSource(this.source)
    }
    for (const [k, fallback] of [
      ['proSize', '1080'],
      ['proCompute', 'CPU'],
    ]) {
      const val = localKey(k)
      $(k).value = [...$(k).options].some((o) => o.value === val) ? val : fallback
      $(k).onchange = () => localKey(k, $(k).value)
    }
    $('showDetail').checked = localKey('detail') !== '0'
    if (['auto', 'full', 'fast'].includes(localKey('render'))) $('proRender').value = localKey('render')
    $('showDetail').onchange = $('proRender').onchange = () => {
      const show = $('showDetail').checked
      const choice = $('proRender').value
      $('detailPanel').hidden = !show
      this.model.quality(choice, show)
      localKey('render', choice)
      localKey('detail', show ? '1' : '0')
    }
    $('drawPoints').onchange = () => {
      if (!$('drawPoints').checked) this.stats.hideOverlay()
    }
    $('measureAgain').onclick = () => {
      this.monitor.history.clear()
      $('performanceSummary').textContent = '已開始重新計時。'
    }
    $('reportSpeed').onclick = () => {
      const report = this.monitor.history.report(performance.now())
      const info = {
        ...report,
        preview: this.model.previewMode(),
        triangles: this.model.triangles,
        tracks: this.monitoredTracks || [],
      }
      download(
        new Blob([JSON.stringify(info, null, 2)], { type: 'application/json' }),
        'face-studio-performance.json',
      )
    }
    $('takeButton').onclick = () => $('recordMotion').click()
    $('gotoTracks').onclick = $('openTimeline').onclick = () => this.api.editor()
    $('saveTake').onclick = () => $('save').click()
    $('exportTake').onclick = () => $('export').click()
    const connect = (both) => {
      if (this.tracking) {
        if (this.external) $('stopCapture').click()
        return
      }
      if (this.faceAvailable) this.startFace(true, both)
      else toast('模型沒有已對應的面部骨骼或表情')
    }
    $('connectInput').onclick = () => connect(false)
    $('connectHands').onclick = () => connect(true)
    $('allowBroadcast').onchange = (e) => {
      if (!e.target.checked) this.output.close()
      this.controls()
    }
    $('connectOutput').onclick = () => {
      if (this.output.active) {
        this.endOutput()
        this.controls()
        return
      }
      if (!$('allowBroadcast').checked || !this.enabled || !this.model) return
      try {
        this.output.connect(this.connection, 'output', undefined, (reason) => {
          this.endOutput()
          $('outState').textContent = reason
          this.controls()
        })
        this.controls()
      } catch (e) {
        toast(e.message)
      }
    }
    $('broadcast').onclick = () => toggleView(true)
    $('exitBroadcast').onclick = () => toggleView(false)
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && root.classList.contains('onAir')) {
          e.preventDefault()
          e.stopImmediatePropagation()
          toggleView(false)
        }
      },
      true,
    )
    $('transparentShot').onclick = () => {
      if (!this.enabled || !this.model) return
      const c = document.createElement('canvas')
      const name = this.model.sourceName
      this.model.capture(c)
      c.toBlob((b) => (b ? download(b, name + '-透明.png') : toast('目前無法擷取，請調低渲染尺寸再試')))
    }
    const save = () => {
      if (!this.enabled || !this.model) return
      Object.assign(this.settings, {
        stability: +$('stability').value / 100,
        gain: +$('captureGain').value / 100,
        handGain: +$('fingerGain').value / 100,
        mirror: $('captureMirror').checked,
      })
      this.save()
    }
    for (const id of ['stability', 'captureGain', 'fingerGain', 'captureMirror'])
      $(id).addEventListener('change', save)
  }
  startFace(remote = false, both = false) {
    if (this.tracking || !this.enabled || !this.model) return
    if (remote) {
      try {
        new URL(this.connection.url)
      } catch {
        return toast('請輸入外部追蹤網址')
      }
      this.changeSource('external')
    } else if (this.store.device === 'external') this.changeSource(this.source)
    this.api.startFace(remote, both)
  }
  async devices(explicit = false) {
    if (!navigator.mediaDevices?.enumerateDevices) return
    const model = this.model
    try {
      const list = (await navigator.mediaDevices.enumerateDevices()).filter(
        (i) => i.kind === 'videoinput' && i.deviceId,
      )
      if (!this.enabled || this.model !== model) return
      const picker = $('cameraDevice')
      picker.replaceChildren(
        new Option('前置或預設攝影機', 'default'),
        new Option('後置攝影機', 'environment'),
        ...list.map((d, i) => new Option(d.label || '裝置 ' + (i + 1), 'id:' + d.deviceId)),
      )
      if (![...picker.options].some((o) => o.value === this.source))
        picker.append(new Option('上次使用的攝影機', this.source))
      picker.value = this.source
      if (explicit)
        toast(list.length ? '已取得 ' + list.length + ' 部攝影機' : '請先開啟鏡頭，授權後可選取裝置')
    } catch {
      if (explicit) toast('無法列出裝置，請檢查攝影機權限')
    }
  }
  endOutput() {
    this.output.close()
    $('allowBroadcast').checked = false
  }
  keepPrivate() {
    toggleView(false)
    this.actor.pause()
    this.endOutput()
    $('wsToken').value = ''
    this.controls()
  }
  close() {
    this.api.preview(null)
    if (this.enabled) {
      this.keepPrivate()
      this.wizard.quit()
      this.stats.clear()
      this.actor.close()
      this.monitor.reset()
      if (this.model) {
        this.model.monitor(null)
        this.model.dynamics({})
        this.model.quality()
        $('detailPanel').hidden = false
      }
      this.dock.mounted(false)
    }
    this.engine?.reset()
    this.last = null
    this.enabled = false
    this.initialized = false
    this.engine = this.profile = this.rig = this.model = null
    cancelAnimationFrame(this.raf)
  }
  makeStore(device) {
    const m = this.model
    const fallback = [m.sourceName, m.sourceSize, m.joints.length, m.shapes.length].join('.')
    this.store = new ProfileStore(
      m.modelKey || fallback,
      profileDevice(device),
      m.shapes.length,
      m.joints.length,
    )
    this.profile = this.store.current
  }
  changeSource(device) {
    if (this.store?.device === profileDevice(device) || !this.model) return
    this.wizard.quit()
    this.makeStore(device)
    this.reloadProfile()
  }
  createEngine() {
    this.engine = new FaceTrackingEngine(this.profile)
    this.stored = true
    if (this.enabled) {
      const s = this.settings
      loadValue('stability', s.stability)
      loadValue('captureGain', s.gain)
      loadValue('fingerGain', s.handGain)
      $('captureMirror').checked = s.mirror
      $('captureMirror').onchange()
    }
  }
  reloadProfile(bindingDevice = false) {
    if (this.tracking && !bindingDevice) return
    this.wizard.quit()
    this.api.preview(null)
    this.actor.close()
    this.profile = this.store.current
    this.createEngine()
    this.initialized = false
    this.api.rebind(bindingDevice)
  }
  save() {
    if (!this.enabled || !this.profile) return
    try {
      this.store.save()
      this.stored = true
    } catch {
      this.stored = false
      $('profileNote').textContent = '此瀏覽器無法儲存設定，請使用匯出。'
    }
  }
  mount(on, model, precise) {
    this.enabled = on
    this.model = model
    this.initialized = false
    this.dock.mounted(on, model)
    if (!model) return
    this.source = localKey('device') || 'default'
    if (on) this.makeStore(this.source)
    else this.profile = undefined
    if (precise) this.createEngine()
    if (on) {
      this.devices()
      $('showDetail').onchange()
      this.monitor.reset()
      this.model.monitor((t) => this.monitor.render(t))
      let lastUI = 0
      const frame = (time) => {
        if (!this.enabled || this.model !== model) return
        this.raf = requestAnimationFrame(frame)
        if (document.hidden || document.documentElement.hasAttribute('data-oc-paused')) return
        this.actor.tick(time)
        if (this.output.connected)
          this.output.send(() => ({ type: 'avatar', version: 1, time, ...model.streamPose() }), time)
        if (time - lastUI > 95) {
          lastUI = time
          this.stats.refresh(time)
          if (!$('contactGuard').closest('section').hidden && this.initialized) this.actor.contactInfo()
          this.updateRecord()
        }
      }
      this.raf = requestAnimationFrame(frame)
    }
  }
  bind(rig, bones, tracks, arms) {
    this.rig = rig
    this.arms = arms
    this.bones = bones
    this.tracks = tracks
    if (!this.enabled || !this.model) return
    this.model.dynamics(bones, this.settings)
    modelInfo(this.model, rig, bones)
    if (!this.initialized) {
      this.wizard.mount()
      this.mapping.mount()
      this.actor.mount()
      this.initialized = true
    } else {
      this.mapping.sync()
      this.actor.movement()
    }
    this.controls()
  }
  rebind() {
    this.api.preview(null)
    this.save()
    this.api.rebind()
    this.preview()
  }
  options(withHead, face) {
    const bones = face ? { ...this.bones } : {}
    if (!withHead) {
      delete bones.head
      delete bones.neck
    }
    return { bones, options: this.settings }
  }
  rigFor(model) {
    return scanRoles(model.joints, this.enabled ? this.profile?.bones : {}).mapped
  }
  updateRecord() {
    const btn = $('recordMotion')
    const on = btn.getAttribute('aria-pressed') === 'true'
    $('takeButton').disabled = btn.disabled || btn.hidden
    const label = on ? btn.textContent : '錄下角色動作'
    if ($('takeButton').textContent !== label) $('takeButton').textContent = label
    for (const id of ['saveTake', 'exportTake', 'changeModel', 'modelHistory', 'openTimeline', 'gotoTracks'])
      $(id).disabled = on
  }
  controls() {
    if (!this.enabled || !this.model) return
    for (const e of $('proDock').querySelectorAll('.beforeLive')) e.disabled = this.tracking
    $('mappingShape').disabled = $('mappingInput').disabled = this.tracking || !this.model.shapeCount
    $('boneTarget').disabled = this.tracking || !this.model.joints.length
    $('insertGesture').disabled = $('armPose').disabled = this.tracking || !this.arms?.arms
    $('wsAddress').disabled = $('wsToken').disabled = this.tracking || this.output.active
    const paired = this.external && this.tracks.includes('hands')
    $('connectInput').disabled = this.tracking && (!this.external || paired)
    $('connectInput').textContent = this.external && !paired ? '斷開追蹤來源' : '接收外部面捕'
    const available = this.arms?.count && this.faceAvailable
    $('connectHands').disabled = !available || (this.tracking && !paired)
    $('connectHands').textContent = paired ? '斷開桌機臉＋手' : '接收桌機臉＋手'
    $('desktopHint').textContent = available
      ? '需在同一台電腦以 --hands 啟動 OC Camera。每手 21 個關節點只傳到此工作台，不傳影像或聲音。'
      : '桌機臉＋手需要能驅動臉部及手腕或手指的角色。在「模型」檢查可用骨骼。'
    $('connectOutput').disabled = !$('allowBroadcast').checked
    $('connectOutput').textContent = this.output.active ? '停止輸出' : '連線並輸出'
    $('showCamera').hidden = !this.tracking || this.external
    this.updateRecord()
  }
  begin(video, callbacks, remote) {
    this.api.preview(null)
    this.tracking = true
    if (this.enabled && this.simulating) this.actor.simulate(false)
    this.external = !!remote
    this.monitoredTracks = [...this.tracks]
    this.engine?.reset()
    this.last = null
    this.computeText = ''
    this.monitor.history.clear()
    this.controls()
    if (remote) {
      return new SocketTrackingProvider(
        { ...this.connection, hands: callbacks.mode === 'both' },
        callbacks,
        (t) => {
          $('intakeState').textContent = t
        },
      )
    }
    const high = this.enabled
    if (high) callbacks.precision.compute = $('proCompute').value
    const readyDevice = high
      ? (id) => {
          this.devices()
          if (!id) return
          const resolved = this.store.identify(id)
          if (resolved === this.store) return
          const changed = resolved.current !== this.profile
          if (!this.source.startsWith('id:')) localKey('source.' + this.source, resolved.device)
          this.store = resolved
          if (changed) {
            this.reloadProfile(true)
            if (!this.tracks.length || $('startCapture').disabled)
              return '這部攝影機的設定尚未對應角色，請在「映射」檢查。'
            callbacks.precision.tracks = this.tracks
            toast('已切換到目前攝影機的個人設定')
          } else this.save()
        }
      : undefined
    return new CameraTrackingProvider(video, {
      ...callbacks,
      readyDevice,
      device: high ? this.source : 'default',
      resolution: high ? +$('proSize').value : 1080,
    })
  }
  stopped() {
    this.tracking = this.external = false
    this.last = null
    this.engine?.reset()
    if (this.enabled) {
      this.actor.pause()
      this.stats.clear()
      this.wizard.stopped()
      this.controls()
    }
  }
  mix(signal, time) {
    if (!this.enabled) return signal
    const voice = this.actor.voice(time),
      weights = this.actor.changes()
    const active = !!voice || !!Object.keys(weights).length
    const face = this.engine.mix(this.engine.mapper.outputs, voice, this.engine.live)
    return { ...signal, ...face, weights, at: time, faceActive: signal.faceActive || active }
  }
  process(data, time, metric, signal) {
    this.last = signal
    if (!this.enabled) return signal
    this.stats.observe(data, metric, time)
    return this.mix(signal, time)
  }
  preview(time = performance.now()) {
    if (!this.enabled || !this.model || !this.initialized) return
    if (this.tracking) {
      if (this.last) this.api.preview(this.mix(this.last, time))
      return
    }
    if (!this.simulating && !this.actor.performing) {
      this.api.preview(null)
      return
    }
    const data = this.engine.simulate(this.simulating ? this.actor.values : {}, time)
    const voice = this.actor.voice(time)
    const scene = voice ? this.engine.mix(this.engine.mapper.outputs, voice, false) : data
    this.api.preview({
      ...scene,
      weights: this.actor.changes(),
      at: time,
      faceActive: true,
      faceVisible: true,
      manual: true,
    })
  }
}

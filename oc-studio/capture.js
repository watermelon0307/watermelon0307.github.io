import { $, icon, range, toast, dialog, tab } from './common.js'
import { cameraSession } from './face-input.js'
import { controls, matchModel, faceFilter } from './face-rig.js'

const panel = $('capturePanel')
const main = document.querySelector('main')
const messages = {
  idle: ['未開啟', '影像僅在此裝置處理，不錄影、不收音。首次使用需下載約 15 MB 的辨識檔。'],
  asking: ['等待授權', '請允許瀏覽器使用攝影機。隨時可按停止取消。'],
  loading: ['啟動中', '正在載入本機辨識程式。影像不會上傳。'],
  seeking: ['尋找臉部', '請正對鏡頭，確認眼睛和嘴巴清晰入鏡。'],
  live: ['追蹤中', '保持自然表情按「校準」。定格會保留表情、切回靜止並關閉鏡頭。'],
  error: ['已關閉', ''],
}
let editor,
  model,
  rig,
  session,
  filter,
  layer,
  seen,
  meters,
  lastUI = 0
function status(state, note) {
  if (!note && panel.dataset.state === state) return
  panel.dataset.state = state
  $('captureState').textContent = messages[state][0]
  $('captureMessage').textContent = note || messages[state][1]
  $('calibrate').disabled = $('freezeFace').disabled = state !== 'live'
}
function preview(show) {
  $('cameraMonitor').classList.toggle('showVideo', show)
  const button = $('showCamera')
  button.setAttribute('aria-pressed', String(show))
  button.title = show ? '隱藏本機鏡頭預覽' : '顯示本機鏡頭預覽'
  button.setAttribute('aria-label', button.title)
  button.innerHTML = icon(show ? 'eye-off' : 'eye')
}
function paint({ values: v = {}, angles: [pitch, yaw, roll] = [0, 0, 0] } = {}) {
  for (const { key, number, level } of meters) {
    const value = Math.round((v[key] || 0) * 100)
    if (value === number.value) continue
    number.value = value
    number.textContent = value + '%'
    level.style.transform = 'scaleX(' + value / 100 + ')'
  }
  // The icon is driven by expression values, never rendered camera pixels.
  $('signalHead').setAttribute(
    'transform',
    'translate(' + yaw * 0.13 + ' ' + pitch * 0.12 + ') rotate(' + -roll + ' 64 52)',
  )
  for (const [id, x, k] of [
    ['L', 48, 'eyeBlinkRight'],
    ['R', 80, 'eyeBlinkLeft'],
  ]) {
    const h = 1 - (v[k] || 0)
    $('signalEye' + id).setAttribute('d', 'M' + (x - 7) + ' 48q7 ' + -9 * h + ' 14 0q-7 ' + 6 * h + ' -14 0Z')
  }
  const brow = 38 + 6 * (v.browDown || 0) - 5 * (v.browUp || 0)
  $('signalBrows').setAttribute('d', 'M41 ' + brow + 'q7 -3 13 0 M74 ' + brow + 'q7 -3 13 0')
  const lip = 69 - 5 * (v.smile || 0) + 5 * (v.frown || 0)
  const opening = 10 * (v.jawOpen || 0)
  const w = 9 + 4 * (v.smile || 0) - 3 * (v.mouthPucker || 0)
  $('signalMouth').setAttribute(
    'd',
    'M' +
      (64 - w) +
      ' ' +
      lip +
      ' Q64 ' +
      (71 - opening * 0.25) +
      ' ' +
      (64 + w) +
      ' ' +
      lip +
      ' Q64 ' +
      (71 + opening * 1.8) +
      ' ' +
      (64 - w) +
      ' ' +
      lip,
  )
}
function tuning(on, reset = true) {
  panel.classList.toggle('tuning', on)
  $('captureSwitch').setAttribute('aria-expanded', String(on))
  $('captureSwitch').querySelector('span').textContent = on ? '監看' : '設定'
  if (reset) $('captureOptions').scrollTop = 0
}
function active(live) {
  $('startCapture').hidden = live
  for (const id of ['showCamera', 'stopCapture', 'calibrate', 'freezeFace']) $(id).hidden = !live
  for (const id of ['faceTarget', 'faceSource', 'clearMapping', 'captureHead']) $(id).disabled = live
  if (live) $('faceMapping').open = false
  else preview(false)
}
function stop(keep = false, note) {
  if (!session) return
  session.stop()
  session = filter = null
  layer?.end(keep)
  layer = null
  active(false)
  status('idle', note)
  paint()
}
function receive(result, now) {
  if (!session) return
  const signal = filter.sample(result, now, {
    mirror: $('captureMirror').checked,
    gain: +$('captureGain').value / 100,
  })
  if (result) {
    seen = now
    status('live')
    if (!layer) layer = model.beginFace(rig.links, $('captureHead').checked ? rig.head : -1)
  } else {
    status('seeking')
    if (now - seen > 650 && layer) {
      layer.end(false)
      layer = null
    }
  }
  layer?.update(signal)
  if (now - lastUI >= 65) {
    paint(signal)
    lastUI = now
  }
}
function start() {
  if (session || panel.hidden || !model || model !== editor.current() || $('startCapture').disabled) return
  filter = faceFilter()
  lastUI = seen = 0
  active(true)
  tuning(false)
  session = cameraSession($('cameraInput'), {
    status,
    result: receive,
    failure(message) {
      stop()
      status('error', message)
    },
  })
  session.start()
  if (session) $('stopCapture').focus({ preventScroll: true })
}
function mapSelected() {
  const index = +$('faceTarget').value
  const source = $('faceSource')
  const auto = rig.auto[index]
  source.options[0].textContent = auto ? '自動 · ' + controls[auto] : '自動 · 未識別'
  source.value = model.faceMap[index] || ''
}
function match() {
  if (!model) return
  rig = matchModel(model, model.faceMap)
  const hasHead = rig.head >= 0
  const hasShapes = !!model.shapeCount
  const enabled = rig.count > 0 || (hasHead && $('captureHead').checked)
  $('captureActions').hidden = !hasHead && !hasShapes
  $('startCapture').disabled = !enabled
  $('captureMonitor').hidden = !rig.count && !hasHead
  $('captureSwitch').hidden = $('captureMonitor').hidden
  $('headTracking').hidden = !hasHead
  $('faceMapping').hidden = !hasShapes
  $('captureTuning').hidden = !hasShapes && !hasHead
  $('captureRanges').hidden = !rig.count
  $('chooseModel').hidden = hasHead || hasShapes
  $('captureSupport').textContent =
    (rig.count ? '已對應 ' + rig.count + ' 個表情控制' : '僅頭部跟隨，未對應表情') +
    (rig.count && hasHead && $('captureHead').checked ? ' · 頭部跟隨' : '')
  if (!hasHead && !hasShapes)
    $('captureGuide').textContent = '這個模型沒有可用的表情或頭部骨骼。可以換一個模型試試。'
  if (hasShapes) {
    if (!rig.count && !hasHead) $('faceMapping').open = true
    mapSelected()
  }
  status(
    'idle',
    enabled
      ? messages.idle[1]
      : hasHead
        ? '請開啟頭部跟隨或指定表情對應。'
        : '模型缺少可辨識的表情名稱，請先指定「自訂表情對應」。',
  )
}
export function openCapture() {
  if (!panel.hidden || editor.loading()) return
  model = editor.current()
  main.classList.remove('showLeft', 'showRight')
  main.classList.add('faceMode')
  panel.hidden = false
  $('faceCapture').setAttribute('aria-expanded', 'true')
  $('editCapture').setAttribute('aria-expanded', 'true')
  $('captureGuide').textContent = '選擇 3D 角色，讓它跟著你眨眼、微笑和說話。立繪無法直接面捕。'
  $('chooseModel').hidden = !!model
  $('captureMonitor').hidden = $('captureTuning').hidden = $('captureActions').hidden = true
  $('faceMapping').open = false
  $('captureHead').checked = true
  $('captureSwitch').hidden = true
  tuning(false)
  status('idle', messages.idle[1])
  if (model) {
    $('faceTarget').replaceChildren(
      ...model.shapes.flatMap((s, i) =>
        s.available === false ? [] : [new Option(i + 1 + ' · ' + s.name, i)],
      ),
    )
    match()
  }
  $('closeCapture').focus({ preventScroll: true })
}
export function closeCapture() {
  if (panel.hidden) return
  stop()
  model = rig = null
  main.classList.remove('faceMode')
  panel.hidden = true
  $('faceCapture').setAttribute('aria-expanded', 'false')
  $('editCapture').setAttribute('aria-expanded', 'false')
  $('faceTarget').replaceChildren()
}
function exit() {
  closeCapture()
  $('faceCapture').focus({ preventScroll: true })
}
export function setupCapture(api) {
  editor = api
  meters = [
    ['eyeBlinkRight', '右眼'],
    ['eyeBlinkLeft', '左眼'],
    ['smile', '微笑'],
    ['jawOpen', '張嘴'],
  ].map(([key, text]) => {
    const row = document.createElement('div')
    row.innerHTML = text + '<span>0%</span><i><b></b></i>'
    $('signalMeters').append(row)
    return { key, number: row.querySelector('span'), level: row.querySelector('b') }
  })
  range($('captureRanges'), 'captureGain', '表情強度', 25, 180, 100, '%', () => {})
  $('captureMirror').onchange = () =>
    $('cameraMonitor').classList.toggle('mirror', $('captureMirror').checked)
  $('captureMirror').onchange()
  $('showCamera').onclick = () => preview($('showCamera').getAttribute('aria-pressed') !== 'true')
  $('captureSwitch').onclick = () => tuning(!panel.classList.contains('tuning'))
  $('faceCapture').onclick = () => (panel.hidden ? openCapture() : exit())
  $('editCapture').onclick = openCapture
  $('closeCapture').onclick = exit
  $('startCapture').onclick = start
  $('stopCapture').onclick = () => {
    stop()
    $('startCapture').focus({ preventScroll: true })
  }
  $('freezeFace').onclick = () => {
    if (!layer || panel.dataset.state !== 'live') return
    const obj = model
    stop(true)
    closeCapture()
    if (!$('creation').hidden) {
      tab(true)
      main.classList.remove('showLeft')
    }
    editor.refresh(obj)
    toast('已定格表情並關閉攝影機，可在角色編輯儲存新版本')
  }
  $('calibrate').onclick = () => {
    if (filter?.calibrate()) toast('已將目前表情設為基準')
  }
  $('captureHead').onchange = match
  $('faceTarget').onchange = mapSelected
  $('faceSource').append(
    new Option('自動', ''),
    new Option('不連動', 'off'),
    ...Object.entries(controls).map(([key, text]) => new Option(text, key)),
  )
  $('faceSource').onchange = () => {
    const index = $('faceTarget').value
    const source = $('faceSource').value
    if (source) model.faceMap[index] = source
    else delete model.faceMap[index]
    tuning(true, false)
    match()
  }
  $('clearMapping').onclick = () => {
    model.faceMap = {}
    match()
  }
  $('captureLibrary').onclick = () => $('assets').click()
  $('captureImport').onclick = () => $('modelFile').click()
  $('demoModel').onclick = async (e) => {
    const button = e.currentTarget
    button.disabled = true
    try {
      const res = await fetch('./art/star.glb?v=2')
      if (!res.ok) throw Error()
      const blob = await res.blob()
      if (!panel.hidden) await editor.loadModel({ name: '星芋', blob })
    } catch {
      toast('範例角色未載入，請檢查網路後重試')
    } finally {
      button.disabled = false
    }
  }
  document.addEventListener('studio-tab', closeCapture)
  document.addEventListener('reference-change', closeCapture, true)
  document.addEventListener('studio-dialog', () => stop(false, '已暫停面捕並關閉攝影機。需要時可重新開啟。'))
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !dialog.open && !panel.hidden && !main.classList.contains('focus')) exit()
  })
  $('rightToggle').addEventListener(
    'click',
    () => {
      if (innerWidth <= 980) closeCapture()
    },
    true,
  )
  const hide = () => stop(false, '已關閉攝影機。回到工作室後請重新開啟。')
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hide()
  })
  window.addEventListener('pagehide', hide)
  // Shared links can open a clean studio, never the camera itself.
  if (location.hash === '#capture' || location.hash === '#capture-demo') {
    openCapture()
    if (location.hash === '#capture-demo') $('demoModel').click()
  }
}

import { $, icon, range, toast, dialog, tab } from './common.js'
import { cameraSession } from './face-input.js'
import { controls, matchModel, faceFilter } from './face-rig.js'

import { handFilter, matchHands, sides } from './hand-rig.js'
import { initHandControls, setHandOptions, showHandBinding, handSupport, paintHands } from './hand-panel.js'

const panel = $('capturePanel')
const main = document.querySelector('main')
const messages = {
  idle: ['未開啟', ''],
  asking: ['等待授權', '請允許瀏覽器使用攝影機。隨時可按停止取消。'],
  loading: ['啟動中', '正在載入本機辨識程式。影像不會上傳。'],
  seeking: ['等待入鏡', '請正對鏡頭，確認眼睛和嘴巴清晰入鏡。'],
  live: ['追蹤中', '保持自然表情按「校準」。定格會保留表情、切回靜止並關閉鏡頭。'],
  error: ['已關閉', ''],
}
const modeButtons = [...$('motionModes').children]
let preference = location.hash === '#capture-demo' ? 'face' : 'both'
let mode = 'face',
  handRig,
  sampleHands,
  lastFace
function hint(state) {
  if (state === 'idle') {
    const size = { face: 15, hands: 19, both: 23 }[mode]
    return '不錄影、不收音、不上傳。首次約 ' + size + ' MB。'
  }
  if (mode !== 'face') {
    if (state === 'seeking')
      return mode === 'hands'
        ? '舉起一隻或兩隻手，讓手腕和指尖完整入鏡。'
        : '請將臉或手移入畫面，手腕到指尖都要入鏡。'
    if (state === 'live')
      return mode === 'hands'
        ? '試試張手、握拳或比 V。定格會關閉鏡頭。'
        : '正視鏡頭校準後舉起雙手。定格會關閉鏡頭。'
  }
  return messages[state][1]
}
let editor,
  model,
  rig,
  session,
  filter,
  layer,
  lastSignal,
  seen,
  meters,
  lastUI = 0
function status(state, note) {
  const description = note || hint(state)
  if (panel.dataset.state === state && $('captureMessage').textContent === description) return
  panel.dataset.state = state
  $('captureState').textContent = messages[state][0]
  $('captureMessage').textContent = description
  $('calibrate').disabled = true
  $('freezeFace').disabled = state !== 'live'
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
  panel.classList.toggle('running', live)
  $('startCapture').hidden = live
  for (const id of ['showCamera', 'stopCapture', 'freezeFace']) $(id).hidden = !live
  $('calibrate').hidden = !live || mode === 'hands'
  for (const id of ['faceTarget', 'faceSource', 'clearMapping', 'handSlot', 'handBone', 'clearHands'])
    $(id).disabled = live
  $('captureHead').disabled = live && !rig.count
  for (const el of modeButtons) {
    el.disabled = live || el.dataset.available !== 'true'
    if (el.dataset.available === 'true') el.title = live ? '停止攝影機後可切換模式' : ''
  }
  if (live) $('faceMapping').open = $('handMapping').open = false
  else preview(false)
}
function stop(keep = false, note) {
  if (!session) return
  session.stop()
  session = filter = sampleHands = lastSignal = null
  layer?.end(keep)
  layer = null
  active(false)
  status('idle', note)
  paint()
  paintHands({}, handRig, false)
}
function createLayer() {
  return model.beginCapture(
    mode === 'hands' ? [] : rig.links,
    mode !== 'hands' && $('captureHead').checked ? rig.head : -1,
    mode === 'face' ? null : handRig,
    $('captureArms').checked,
  )
}
function changeFollow() {
  if (!session) return match()
  if (layer && lastSignal) {
    layer.end(false)
    layer = createLayer()
    layer.update(lastSignal)
  }
}
function receive({ face, hands }, now) {
  if (!session) return
  const mirror = $('captureMirror').checked
  const signal = filter.sample(face, now, {
    mirror,
    gain: +$('captureGain').value / 100,
  })
  if (face) lastFace = now
  signal.faceVisible = !!face
  signal.faceActive = now - lastFace < 650
  signal.hands = sampleHands(hands, now, mirror)
  signal.handGain = +$('fingerGain').value / 100
  const hasHands = sides.some((s) => signal.hands[s]?.visible && handRig[s])
  if (face || hasHands) {
    seen = now
    status(
      'live',
      mode !== 'both'
        ? null
        : !face
          ? '手勢已連動，臉部入鏡後可校準表情。'
          : !hasHands
            ? '臉部已連動。請讓手腕和指尖完整入鏡。'
            : null,
    )
    $('calibrate').disabled = !face
    if (!layer) layer = createLayer()
  } else {
    status('seeking')
    if (now - seen > 650 && layer) {
      layer.end(false)
      layer = null
    }
  }
  layer?.update(signal)
  lastSignal = signal
  if (now - lastUI >= 65) {
    if (mode !== 'hands') paint(signal)
    if (mode !== 'face') paintHands(signal.hands, handRig, true)
    $('expressionIcon').classList.toggle('noSignal', !face)
    lastUI = now
  }
}
function start() {
  if (session || panel.hidden || !model || model !== editor.current() || $('startCapture').disabled) return
  filter = faceFilter()
  sampleHands = handFilter()
  lastFace = -Infinity
  lastUI = seen = 0
  active(true)
  tuning(false)
  session = cameraSession($('cameraInput'), {
    mode,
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
  if (!model || session) return
  rig = matchModel(model, model.faceMap)
  handRig = matchHands(model.joints, model.handMap, rig.head)
  const hasHead = rig.head >= 0
  const hasShapes = !!model.shapeCount
  const face = rig.count > 0 || (hasHead && $('captureHead').checked)
  const hands = handRig.count > 0
  const available = { face, hands, both: face && hands }
  mode = available[preference] ? preference : available.both ? 'both' : hands ? 'hands' : 'face'
  panel.dataset.mode = mode
  for (const el of modeButtons) {
    const key = el.dataset.mode
    el.dataset.available = String(available[key])
    el.disabled = !available[key]
    el.setAttribute('aria-pressed', String(key === mode))
    el.title = available[key]
      ? ''
      : key !== 'hands' && !face
        ? '未對應表情或頭部骨骼'
        : '未對應手腕或手指骨骼'
  }
  const canMapHands = model.joints.some((_, i) => i !== rig.head)
  const showMonitor = !!rig.count || hasHead || hands
  $('motionModes').hidden = !showMonitor
  $('captureActions').hidden = !showMonitor && !hasShapes
  $('startCapture').disabled = !available[mode]
  $('captureMonitor').hidden = !showMonitor
  $('captureSwitch').hidden = !showMonitor
  $('headTracking').hidden = !hasHead || (mode === 'hands' && face)
  $('faceMapping').hidden = !hasShapes || (mode === 'hands' && face)
  $('handMapping').hidden = !canMapHands || (mode === 'face' && hands)
  $('captureTuning').hidden = !hasShapes && !hasHead && !canMapHands
  $('captureRanges').hidden = mode === 'hands' || !rig.count
  $('handRanges').hidden = mode === 'face' || !sides.some((s) => handRig[s]?.count)
  $('armTracking').hidden = mode === 'face' || !handRig.arms
  $('chooseModel').hidden = showMonitor || hasShapes
  $('freezeFace').innerHTML =
    icon('snowflake') + (mode === 'face' ? '定格表情' : mode === 'hands' ? '定格手勢' : '定格動作')
  const support = []
  if (mode !== 'hands')
    support.push(
      (rig.count ? '已對應 ' + rig.count + ' 個表情' : '僅頭部跟隨') +
        (rig.count && hasHead && $('captureHead').checked && mode === 'face' ? ' · 頭部跟隨' : ''),
    )
  if (mode !== 'face') support.push(handSupport(handRig))
  if (!hands && face) support.push('未識別手部骨骼')
  $('captureSupport').textContent = support.join(' · ')
  if (!showMonitor && !hasShapes)
    $('captureGuide').textContent = canMapHands
      ? '未辨識手部骨骼。可在下方手動對應，或換用範例。'
      : '這個模型沒有可用的表情、頭部或手部骨骼。可以換一個模型試試。'
  if (hasShapes) {
    if (!rig.count && !hasHead && !hands) $('faceMapping').open = true
    mapSelected()
  }
  if (canMapHands) showHandBinding(model, handRig)
  paint()
  paintHands({}, handRig, false)
  status(
    'idle',
    available[mode]
      ? hint('idle')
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
  $('captureGuide').textContent = '讓 3D 角色跟著你微笑、眨眼、揮手或比 V。'
  $('chooseModel').hidden = !!model
  $('captureMonitor').hidden = $('captureTuning').hidden = $('captureActions').hidden = true
  $('motionModes').hidden = true
  $('handMapping').open = $('faceMapping').open = false
  $('captureArms').checked = $('captureHead').checked = true
  $('captureSwitch').hidden = true
  tuning(false)
  status('idle')
  if (model) {
    $('faceTarget').replaceChildren(
      ...model.shapes.flatMap((s, i) =>
        s.available === false ? [] : [new Option(i + 1 + ' · ' + s.name, i)],
      ),
    )
    setHandOptions(model, matchModel(model, model.faceMap).head)
    match()
  }
  $('closeCapture').focus({ preventScroll: true })
}
export function closeCapture() {
  if (panel.hidden) return
  stop()
  model = rig = handRig = null
  main.classList.remove('faceMode')
  panel.hidden = true
  $('faceCapture').setAttribute('aria-expanded', 'false')
  $('editCapture').setAttribute('aria-expanded', 'false')
  $('faceTarget').replaceChildren()
  $('handBone').replaceChildren()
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
  range($('handRanges'), 'fingerGain', '手指彎曲幅度', 25, 150, 100, '%', () => {})
  initHandControls(
    () => model,
    () => handRig,
    () => {
      // On small screens the first valid binding makes the monitor available.
      // Stay in settings so the remaining joints can be assigned in place.
      tuning(true, false)
      match()
    },
  )
  for (const el of modeButtons)
    el.onclick = () => {
      if (session || el.disabled) return
      preference = el.dataset.mode
      tuning(false)
      match()
    }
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
    toast('已定格並關閉攝影機，可在角色編輯儲存新版本')
  }
  $('calibrate').onclick = () => {
    if (filter?.calibrate()) toast('已將目前表情設為基準')
  }
  $('captureArms').onchange = $('captureHead').onchange = changeFollow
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
      const res = await fetch('./art/star.glb?v=3')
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
  document.addEventListener('studio-dialog', () => stop(false, '已暫停動捕並關閉攝影機。需要時可重新開啟。'))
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
  if (['#capture', '#capture-demo', '#hands', '#hands-demo'].includes(location.hash)) {
    openCapture()
    if (location.hash.endsWith('-demo')) $('demoModel').click()
  }
}

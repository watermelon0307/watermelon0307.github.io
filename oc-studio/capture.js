import { $, icon, range, toast, dialog, tab } from './common.js'
import { FaceStudio } from './pro/studio.js'
import { controls, matchModel } from './face-rig.js'
import { matchHands, sides } from './hand-rig.js'
import { initHandControls, setHandOptions, showHandBinding, handSupport, paintHands } from './hand-panel.js'
import { matchBody, bodyChannels } from './body-rig.js'
import {
  initPrecision,
  setBodyOptions,
  showBodyBinding,
  paintBody,
  clearReadout,
  measurements,
} from './precision-panel.js'
import { signals, visibility } from './signals.js'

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
// Avatar links contain an opaque local key only. Neither the character name
// nor the model is transmitted when opening this page.
const fromLibrary = /^#face-pro\/(vrm_[a-z0-9]{1,72})$/.exec(location.hash)?.[1]
let labMode = !!fromLibrary || ['#face-pro', '#face-pro-demo', '#face-pro-vrm'].includes(location.hash),
  lab,
  previewLayer,
  bones = {}
let precise = labMode || ['#precision', '#precision-demo'].includes(location.hash)
let preference = labMode ? 'face' : precise ? 'body' : location.hash === '#capture-demo' ? 'face' : 'both'
let mode = 'face',
  handRig,
  bodyRig,
  tracks = [],
  channels = {},
  metrics,
  recorder,
  timer,
  takeStart,
  lastSourceMs,
  missingSince
function selection() {
  const parts = []
  if (mode === 'body') parts.push('pose')
  if (
    mode !== 'hands' &&
    (rig.count ||
      (rig.head >= 0 && $('captureHead').checked) ||
      (precise && (bones.leftEye != null || bones.rightEye != null || bones.jaw != null)))
  )
    parts.push('face')
  if (mode !== 'face' && handRig.count) parts.push('hands')
  return parts
}
function assigned() {
  return mode === 'body'
    ? bodyChannels(bodyRig, $('captureArms').checked, $('captureLegs').checked, $('captureTorso').checked)
    : {}
}
function hint(state) {
  if (lab?.external) {
    if (mode === 'both' && state === 'seeking') return '正在等候桌機臉部與雙手訊號。網頁不會另開鏡頭。'
    if (mode === 'both' && state === 'live') return '桌機臉部與手勢已同步。可校準或錄製角色動作。'
    if (state === 'seeking') return '等候外部面捕資料。本機攝影機未啟動。'
    if (state === 'live') return '已連動外部訊號，可校準或錄製角色動作。'
  }
  if (state === 'idle') {
    const size =
      mode === 'body'
        ? 11 +
          (tracks.includes('hands') ? 8 : 0) +
          (tracks.includes('face') ? 4 : 0) +
          ($('poseModel').value === 'heavy' ? 31 : 10)
        : { face: 15, hands: 19, both: 23 }[mode]
    return '不錄影、不收音、不上傳。首次約 ' + size + ' MB。'
  }
  if (mode === 'body') {
    if (state === 'seeking')
      return bodyRig.legs ? '請退後，讓肩膀、手腕到腳踝完整入鏡。' : '請讓雙肩、手肘和手腕完整入鏡。'
    if (state === 'live') return '動作已同步。可定格，或按「錄動作」保留片段。'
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
  // A valid take needs two independently measured frames. Keep the stop
  // control available immediately, even on a very slow camera or GPU.
  const waiting = !!recorder && recorder.duration < 0.25
  $('recordMotion').disabled = recorder ? waiting : state !== 'live'
  if (recorder && $('stopCapture').textContent !== (waiting ? '取消' : '完成')) {
    $('stopCapture').innerHTML = icon('square') + (waiting ? '取消' : '完成')
    $('recordMotion').title = waiting ? '等待可儲存的動作影格' : '完成這段動作，停止追蹤並回放'
  }
  $('freezeFace').disabled = !!recorder || state !== 'live'
  if (recorder && state === 'live') {
    // Keep frequent frame counts outside the live announcements.
    const frames = recorder.count
    note =
      '已錄 ' +
      frames +
      ' 個有效影格。' +
      (recorder.duration < 0.25
        ? performance.now() - takeStart < 1800
          ? '請保持入鏡，等候下一個動作影格。'
          : '訊號過慢，建議改用自動畫質，或關閉面部特寫。'
        : '按「完成」保留角色動作並停止追蹤。')
  }
  const description = note || hint(state)
  if (panel.dataset.state === state && $('captureMessage').textContent === description) return
  panel.dataset.state = state
  $('captureState').textContent = messages[state][0]
  $('captureMessage').textContent = description
  $('calibrate').disabled = true
  lab?.updateRecord()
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
function recordUI() {
  const on = !!recorder
  const button = $('recordMotion')
  $('captureMessage').setAttribute('aria-live', on ? 'off' : 'polite')
  button.setAttribute('aria-pressed', String(on))
  button.title = on ? '完成這段動作，停止追蹤並回放' : '只錄角色動作，最長 30 秒，不存影像'
  button.innerHTML = icon(on ? 'square' : 'circle-dot') + '<span>' + (on ? '錄製' : '錄動作') + '</span>'
  $('stopCapture').innerHTML = icon('square') + (on ? '完成' : '停止')
  $('freezeFace').hidden = on || !session
  $('calibrate').hidden = on || !session || !tracks.includes('face')
  for (const id of ['captureHead', 'captureArms', 'captureTorso', 'captureLegs', 'captureMirror'])
    $(id).disabled = on
  if (!on && session) $('captureHead').disabled = !rig.count
  if (!on) clearInterval(timer)
  if (labMode) lab.updateRecord()
}
function active(live) {
  panel.classList.toggle('running', live)
  $('startCapture').hidden = live
  $('precisionToggle').disabled = live
  $('recordMotion').hidden = !live || !precise
  main.classList.toggle('precisionLive', live && precise)
  for (const id of ['showCamera', 'stopCapture', 'freezeFace']) $(id).hidden = !live
  $('calibrate').hidden = !live || !tracks.includes('face')
  for (const id of [
    'faceTarget',
    'faceSource',
    'clearMapping',
    'handSlot',
    'handBone',
    'clearHands',
    'bodySlot',
    'bodyBone',
    'clearBody',
    'poseModel',
  ])
    $(id).disabled = live
  $('captureHead').disabled = live && !rig.count
  for (const el of modeButtons) {
    el.disabled = live || el.dataset.available !== 'true'
    if (el.dataset.available === 'true') el.title = live ? '停止攝影機後可切換模式' : ''
  }
  if (live) $('bodyMapping').open = $('faceMapping').open = $('handMapping').open = false
  else {
    preview(false)
    clearReadout()
  }
}
function stop(keep = false, note) {
  if (!session) return
  session.stop()
  session = filter = metrics = lastSignal = recorder = null
  lastSourceMs = undefined
  lab.stopped()
  recordUI()
  layer?.end(keep)
  layer = null
  active(false)
  status('idle', note)
  paint()
  paintHands({}, handRig, false)
  paintBody(null, channels)
}
function previewFrame(frame) {
  if (!frame) {
    previewLayer?.end(false)
    previewLayer = null
    return
  }
  if (session) {
    if (!layer && frame.faceActive) layer = createLayer()
    layer?.update(frame)
    return
  }
  if (!previewLayer)
    previewLayer = model.beginCapture(
      rig.links,
      rig.head,
      null,
      false,
      null,
      {},
      lab.options($('captureHead').checked, true),
    )
  previewLayer.update(frame)
}
function createLayer() {
  return model.beginCapture(
    tracks.includes('face') ? rig.links : [],
    tracks.includes('face') && $('captureHead').checked ? rig.head : -1,
    tracks.includes('hands') ? handRig : null,
    $('captureArms').checked,
    mode === 'body' ? bodyRig : null,
    channels,
    precise ? lab.options($('captureHead').checked, tracks.includes('face')) : undefined,
  )
}
function changeFollow(e) {
  if (recorder) return
  if (mode === 'body' && !Object.keys(assigned()).length) {
    e.target.checked = true
    toast('請保留至少一個身體部位，或切換模式')
    return
  }
  if (!session) return match()
  channels = assigned()
  if (layer && lastSignal) {
    layer.end(false)
    layer = createLayer()
    layer.update(lastSignal)
  }
}
function receive(data, now, measurement) {
  if (!session) return
  if (measurement && measurement.kind !== 'external') metrics(measurement, now)
  let signal = filter.sample(data, now, {
    mirror: $('captureMirror').checked,
    gain: +$('captureGain').value / 100,
    handGain: +$('fingerGain').value / 100,
    stability: +$('stability').value / 100,
    delay: measurement?.delay,
    aspect: measurement?.width / measurement?.height,
    fingerDetail: precise ? lab.settings?.fingerDetail : undefined,
    fingers: labMode ? lab.profile?.fingers : undefined,
  })
  signal = lab.process(data, now, measurement, signal)
  const { hands, body, any } = visibility(signal, handRig, channels)
  if (any) {
    seen = now
    missingSince = 0
    let note
    if (mode === 'body' && !body) note = '請讓肩、肘和髖部入鏡，才能連動身體。'
    if (mode === 'both') {
      if (!signal.faceVisible) note = '手勢已連動，臉部入鏡後可校準表情。'
      else if (!hands) note = '臉部已連動。請讓手腕和指尖完整入鏡。'
    }
    status('live', note)
    $('calibrate').disabled = !filter.ready() || (labMode && lab.wizard.editing)
    if (!layer) layer = createLayer()
  } else {
    missingSince ||= now
    status('seeking')
    if (now - seen > 650 && layer && !(labMode && lab.actor.performing)) {
      layer.end(false)
      layer = null
    }
  }
  layer?.update(signal)
  lastSignal = signal
  // The other lane can still be visible while no new pose has arrived.
  // Never count a timeout, an empty result, or a held pose as a measurement.
  const measured = (signal.faceVisible && data.face) || (hands && data.hands?.length) || (body && data.pose)
  if (measured) lastSourceMs = measurement?.sourceMs
  if (recorder && measured) {
    recorder.sample(now, lastSourceMs)
    if (recorder.duration >= 0.25 && $('recordMotion').disabled) status('live')
  }
  if (now - lastUI >= 62) {
    if (tracks.includes('face')) paint(signal)
    if (tracks.includes('hands')) paintHands(signal.hands, handRig, true)
    if (mode === 'body') paintBody(signal.body, channels)
    $('expressionIcon').classList.toggle('noSignal', !signal.faceVisible)
    lastUI = now
  }
}
function start(remote = false) {
  if (session || panel.hidden || !model || model !== editor.current() || $('startCapture').disabled) return
  if (labMode && !remote && lab.store.device === 'external') lab.changeSource(lab.source)
  filter = signals(precise, precise ? lab.engine : undefined)
  metrics = measurements(tracks)
  lastUI = seen = missingSince = 0
  active(true)
  tuning(false)
  session = lab.begin(
    $('cameraInput'),
    {
      mode,
      precision: precise ? { precise: true, tracks, poseModel: $('poseModel').value } : undefined,
      status,
      result: receive,
      failure(message) {
        stop()
        status('error', message)
      },
    },
    remote,
  )
  session.start()
  if (session) $('stopCapture').focus({ preventScroll: true })
}
function showEditor(obj, play = false) {
  closeCapture()
  if (!$('creation').hidden) {
    tab(true)
    main.classList.remove('showLeft')
  }
  editor.refresh(obj)
  if (play) $('play')?.click()
  if (innerWidth <= 760) main.classList.add('showLeft')
  if (play) $('animation').scrollIntoView({ block: 'start' })
}
function finishTake() {
  if (!recorder) return
  const obj = model
  const data = recorder.finish()
  stop()
  if (!data || data.times.at(-1) < 0.25) {
    status('idle', '未錄滿 0.25 秒的有效動作，未建立片段。請保持入鏡，等候至少兩個有效影格。')
    return
  }
  const index = obj.appendTake(data)
  if (index < 0) {
    status('idle', '模型沒有可寫入的動作軌道。')
    return
  }
  obj.animate(index, false)
  showEditor(obj, true)
  toast('已停止追蹤並回放動作。請儲存新版本保留片段。')
}
function recordMotion() {
  if (recorder) return finishTake()
  if (!session || !precise || !layer || panel.dataset.state !== 'live') return
  const ids = Object.values(channels)
  if (tracks.includes('face') && $('captureHead').checked) ids.push(rig.head)
  if (tracks.includes('hands')) {
    for (const [key, i] of Object.entries(handRig.links)) {
      if (!key.endsWith('Arm') || ($('captureArms').checked && mode !== 'body')) ids.push(i)
    }
  }
  if (precise && tracks.includes('face'))
    ids.push(...Object.values(lab.options($('captureHead').checked, true).bones))
  const links = tracks.includes('face')
    ? rig.links.map(
        (k, i) =>
          k ||
          (labMode && model.shapes[i]?.available !== false && lab.profile.hotkeys.some((h) => h.index === i)
            ? 'manual'
            : null),
      )
    : []
  recorder = model.startTake(ids, links)
  takeStart = performance.now()
  recorder.sample(takeStart, lastSourceMs)
  recordUI()
  status('live')
  timer = setInterval(() => {
    if (!recorder) return
    const elapsed = (performance.now() - takeStart) / 1000
    if (panel.dataset.state === 'live') status('live')
    const label = (recorder.duration < 0.25 ? '錄製 ' : '完成 ') + Math.floor(elapsed) + 's'
    const text = $('recordMotion').querySelector('span')
    if (text.textContent !== label) text.textContent = label
    // A missing detection and a slow inference are different conditions.
    if (elapsed >= 30 || (missingSince && performance.now() - missingSince > 1600)) finishTake()
  }, 200)
}
function mapSelected() {
  const index = +$('faceTarget').value
  const source = $('faceSource')
  const auto = rig.auto[index]
  source.options[0].textContent = auto ? '自動 · ' + controls[auto] : '自動 · 未識別'
  source.value = model.faceMap[index] || ''
}
function match(bindingDevice = false) {
  if (!model || (session && bindingDevice !== true)) return
  previewFrame(null)
  rig = matchModel(model, { ...model.faceMap, ...(labMode ? lab.profile.mappings : {}) })
  bones = lab.rigFor(model)
  if (precise) rig.head = bones.head ?? -1
  handRig = matchHands(model.joints, model.handMap, rig.head)
  bodyRig = matchBody(model.joints, handRig, rig.head, model.bodyMap)
  const hasHead = rig.head >= 0
  const hasShapes = !!model.shapeCount
  const face =
    rig.count > 0 ||
    (hasHead && $('captureHead').checked) ||
    (precise && (bones.jaw != null || bones.leftEye != null || bones.rightEye != null))
  const hands = handRig.count > 0
  const body = precise && bodyRig.active
  const available = { face, hands, both: face && hands, body }
  mode = available[preference]
    ? preference
    : body
      ? 'body'
      : available.both
        ? 'both'
        : hands
          ? 'hands'
          : 'face'
  channels = assigned()
  if (mode === 'body' && !Object.keys(channels).length) {
    $('captureArms').checked = $('captureTorso').checked = $('captureLegs').checked = true
    channels = assigned()
  }
  tracks = selection()
  panel.dataset.mode = mode
  panel.classList.toggle('noFace', !tracks.includes('face'))
  panel.classList.toggle('noHands', !tracks.includes('hands'))
  for (const el of modeButtons) {
    const key = el.dataset.mode
    if (key === 'body') {
      el.hidden = !precise
      el.querySelector('span').textContent = bodyRig.legs ? '全身' : '上身'
    }
    el.dataset.available = String(available[key])
    el.disabled = !available[key]
    el.setAttribute('aria-pressed', String(key === mode))
    el.title = available[key]
      ? key === 'body'
        ? '同步追蹤身體與可用的表情、手勢'
        : ''
      : key === 'body'
        ? '請使用有軀幹或相連肢體骨骼的角色'
        : key !== 'hands' && !face
          ? '未對應表情或頭部骨骼'
          : '未對應手腕或手指骨骼'
  }
  const canMapHands = model.joints.some((_, i) => i !== rig.head)
  const showMonitor = face || !!rig.count || hasHead || hands || body
  $('motionModes').hidden = !showMonitor
  $('captureActions').hidden = !showMonitor && !hasShapes
  $('startCapture').disabled = !available[mode]
  $('captureMonitor').hidden = !showMonitor
  $('captureSwitch').hidden = !showMonitor
  $('headTracking').hidden = !hasHead || (mode === 'hands' && face)
  $('faceMapping').hidden = labMode || !hasShapes || (mode === 'hands' && face)
  $('handMapping').hidden = !canMapHands || (mode === 'face' && hands)
  $('bodyMapping').hidden = !precise || !canMapHands
  $('captureTuning').hidden = !hasShapes && !hasHead && !canMapHands
  $('captureRanges').hidden = !tracks.includes('face') || !rig.count
  $('handRanges').hidden = !tracks.includes('hands') || !sides.some((s) => handRig[s]?.count)
  $('armTracking').hidden = mode === 'body' ? !bodyRig.arms : mode === 'face' || !handRig.arms
  $('bodySettings').hidden = mode !== 'body'
  $('bodyReadings').hidden = mode !== 'body'
  $('legTracking').hidden = !bodyRig.legs
  $('torsoTracking').hidden = bodyRig.chest == null && bodyRig.hips == null
  $('steadyRange').hidden = $('precisionHelp').hidden = !precise
  $('freezeFace').innerHTML =
    icon('snowflake') + (mode === 'face' ? '定格表情' : mode === 'hands' ? '定格手勢' : '定格動作')
  const support = []
  if (tracks.includes('face'))
    support.push(
      (rig.count ? '已對應 ' + rig.count + ' 個表情' : '僅頭部跟隨') +
        (rig.count && hasHead && $('captureHead').checked && mode === 'face' ? ' · 頭部跟隨' : ''),
    )
  if (tracks.includes('hands')) support.push(handSupport(handRig))
  if (!hands && face && mode !== 'body') support.push('未識別手部骨骼')
  if (mode === 'body') support.push(Object.keys(channels).length + ' 組身體骨骼')
  $('captureSupport').textContent = support.join(' · ')
  lab.bind(rig, bones, tracks, handRig)
  if (!showMonitor && !hasShapes)
    $('captureGuide').textContent = canMapHands
      ? '尚未辨識可用骨骼。可在下方手動對應、開啟高精度，或換用範例。'
      : '這個模型沒有可用的表情或骨骼。可以換一個模型試試。'
  if (hasShapes) {
    if (!rig.count && !hasHead && !hands && !body) $('faceMapping').open = true
    mapSelected()
  }
  if (canMapHands) {
    showHandBinding(model, handRig)
    showBodyBinding(model, bodyRig, handRig)
  }
  paint()
  paintHands({}, handRig, false)
  paintBody(null, channels)
  status(
    'idle',
    available[mode]
      ? hint('idle')
      : hasHead
        ? '請開啟頭部跟隨或指定表情對應。'
        : '沒有可辨識的表情名稱，請先指定對應。',
  )
}
function quality() {
  panel.dataset.precision = String(precise)
  $('precisionToggle').setAttribute('aria-pressed', String(precise))
  $('proExample').hidden = labMode
  $('demoFeature').textContent = labMode ? '52 個形態鍵' : precise ? '高精度全身範例' : '臉部與雙手範例'
  $('demoName').textContent = precise ? '星芋 · 巡演' : '星芋'
  $('precisionExample').hidden = precise
  $('captureGuide').textContent = labMode
    ? '載入範例或匯入自己的模型，立即調校表情和視線。'
    : precise
      ? '同步控制表情、手勢和身體，錄下可回放的角色動作。'
      : '讓 3D 角色跟著你微笑、眨眼、揮手或比 V。'
  clearReadout()
}
function setPrecision(on) {
  if (session) return
  if (!on) labMode = false
  previewFrame(null)
  lab.close()
  precise = on
  lab.mount(labMode, model, precise)
  if (on && preference === 'both') preference = 'body'
  else if (!on && preference === 'body') preference = 'both'
  quality()
  tuning(false)
  if (model) match()
}
export function openCapture() {
  if (!panel.hidden || editor.loading()) return
  model = editor.current()
  main.classList.remove('showLeft', 'showRight')
  main.classList.add('faceMode')
  panel.hidden = false
  $('faceCapture').setAttribute('aria-expanded', 'true')
  $('editCapture').setAttribute('aria-expanded', 'true')
  quality()
  lab.mount(labMode, model, precise)
  $('chooseModel').hidden = !!model
  $('captureMonitor').hidden = $('captureTuning').hidden = $('captureActions').hidden = true
  $('motionModes').hidden = true
  $('bodyMapping').open = $('precisionHelp').open = $('handMapping').open = $('faceMapping').open = false
  $('captureTorso').checked =
    $('captureLegs').checked =
    $('captureArms').checked =
    $('captureHead').checked =
      true
  $('captureSwitch').hidden = true
  tuning(false)
  status('idle')
  if (model) {
    $('faceTarget').replaceChildren(
      ...model.shapes.flatMap((s, i) =>
        s.available === false ? [] : [new Option(i + 1 + ' · ' + s.name, i)],
      ),
    )
    const head = matchModel(model, model.faceMap).head
    setHandOptions(model, head)
    setBodyOptions(model, head)
    match()
  }
  $('closeCapture').focus({ preventScroll: true })
}
export function closeCapture() {
  if (panel.hidden) return
  stop()
  lab.close()
  if (labMode && model && editor.current() === model) editor.refresh(model)
  model = rig = handRig = bodyRig = null
  main.classList.remove('faceMode')
  panel.hidden = true
  $('faceCapture').setAttribute('aria-expanded', 'false')
  $('editCapture').setAttribute('aria-expanded', 'false')
  $('faceTarget').replaceChildren()
  $('handBone').replaceChildren()
  $('bodyBone').replaceChildren()
}
function exit() {
  closeCapture()
  $('faceCapture').focus({ preventScroll: true })
}
export function setupCapture(api) {
  editor = api
  initPrecision(
    () => model,
    () => bodyRig,
    () => {
      tuning(true, false)
      match()
    },
  )
  $('precisionToggle').onclick = () => setPrecision(!precise)
  $('precisionExample').onclick = () => {
    setPrecision(true)
    preference = 'body'
    $('demoModel').click()
  }
  $('poseModel').onchange = match
  $('recordMotion').onclick = recordMotion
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
  lab = new FaceStudio({
    rebind(bindingDevice) {
      match(bindingDevice)
      if (bindingDevice === true && session) {
        // The real track ID resolves only after camera permission, before
        // the first frame. Refresh all references to the profile atomically.
        filter = signals(true, lab.engine)
        metrics = measurements(tracks)
        active(true)
      }
    },
    preview: previewFrame,
    startFace(remote, both) {
      if (session || !model) return
      $('captureHead').checked = true
      preference = both ? 'both' : 'face'
      match()
      if (preference !== mode) return toast('目前設定檔沒有對應的骨骼或表情。請檢查模型綁定。')
      start(remote)
    },
    editor: () => {
      const obj = model
      if (!obj || recorder) return
      showEditor(obj)
      if (innerWidth <= 760) main.classList.add('showLeft')
      if (obj.animations.length) $('animation').scrollIntoView({ block: 'start' })
    },
  })
  function openLab(demo = false) {
    if (!panel.hidden) closeCapture()
    labMode = precise = true
    preference = 'face'
    openCapture()
    if (demo && !model) $('demoModel').click()
  }
  $('labLaunch').onclick = () => {
    if (!panel.hidden && labMode) exit()
    else openLab()
  }
  $('editPro').onclick = () => openLab()
  $('proExample').onclick = () => openLab(true)
  function normal() {
    if (labMode) {
      preference = 'both'
      precise = false
    }
    labMode = false
    openCapture()
  }
  $('faceCapture').onclick = () => (panel.hidden ? normal() : exit())
  $('editCapture').onclick = normal
  $('closeCapture').onclick = exit
  $('startCapture').onclick = () => start()
  $('stopCapture').onclick = () => {
    if (recorder && recorder.duration < 0.25) {
      stop(false, '已取消錄製並關閉追蹤，沒有儲存片段。')
      return
    }
    if (recorder) return finishTake()
    stop()
    $('startCapture').focus({ preventScroll: true })
  }
  $('freezeFace').onclick = () => {
    if (!layer || panel.dataset.state !== 'live') return
    const obj = model
    stop(true)
    showEditor(obj)
    toast('已定格並停止追蹤，可在角色編輯儲存新版本')
  }
  $('calibrate').onclick = () => {
    if (labMode && lab.wizard.editing) return toast('請先完成個人校準，或退出動捕後重新開始')
    if (filter?.calibrate()) {
      lab.save()
      toast('已將目前表情設為基準')
    }
  }
  $('captureTorso').onchange =
    $('captureLegs').onchange =
    $('captureArms').onchange =
    $('captureHead').onchange =
      changeFollow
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
  $('testVRM').onclick = $('testVRMPro').onclick = async () => {
    if (editor.loading() || session) return
    const previous = editor.current()
    $('testVRM').disabled = $('testVRMPro').disabled = true
    try {
      const r = await fetch('./art/star-taro.vrm?v=1')
      if (!r.ok) throw Error()
      const blob = await r.blob()
      if (!session && previous === editor.current()) await editor.loadModel({ name: '星芋 · VRM', blob })
    } catch {
      toast('無法讀取星芋 VRM，請檢查連線後重試')
    } finally {
      $('testVRM').disabled = $('testVRMPro').disabled = false
    }
  }
  $('demoModel').onclick = async (e) => {
    const button = e.currentTarget
    button.disabled = true
    try {
      const motion = precise
      const res = await fetch(motion ? './art/star-motion.glb?v=2' : './art/star.glb?v=3')
      if (!res.ok) throw Error()
      const blob = await res.blob()
      if (!panel.hidden) await editor.loadModel({ name: motion ? '星芋 · 巡演' : '星芋', blob })
    } catch {
      toast('範例角色未載入，請檢查網路後重試')
    } finally {
      button.disabled = false
    }
  }
  document.addEventListener('studio-tab', closeCapture)
  document.addEventListener('reference-change', closeCapture, true)
  document.addEventListener('studio-dialog', () => {
    if (lab.enabled) lab.keepPrivate()
    stop(false, '已暫停動捕並關閉攝影機。需要時可重新開啟。')
  })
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
  const hide = () => {
    if (lab.enabled) lab.keepPrivate()
    stop(false, '已關閉攝影機。回到工作室後請重新開啟。')
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hide()
  })
  window.addEventListener('pagehide', hide)
  window.addEventListener('oc-studio-suspend', hide)
  // Shared links can open a clean studio, never the camera itself.
  if (fromLibrary) {
    try {
      history.replaceState(null, '', '#face-pro')
    } catch {
      /* Restricted WebView. */
    }
    openCapture()
    editor.openAvatar(fromLibrary)
    return
  }
  if (
    [
      '#capture',
      '#capture-demo',
      '#hands',
      '#hands-demo',
      '#precision',
      '#precision-demo',
      '#face-pro',
      '#face-pro-demo',
      '#face-pro-vrm',
    ].includes(location.hash)
  ) {
    openCapture()
    if (location.hash.endsWith('-demo')) $('demoModel').click()
    if (location.hash === '#face-pro-vrm') $('testVRMPro').click()
  }
}

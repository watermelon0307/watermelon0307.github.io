import { $, buttons, icon, select, toast, dialog } from './common.js'
import { lightSubject, projectBase } from './scene.js'
import { photograph } from './photo.js'
import { clearPanels } from './panels.js'

const surface = $('surface'),
  img = $('figure'),
  face = $('face'),
  portrait = face.querySelector('img')
const front = 'art/front.webp'
const demo = [front, 'art/side.webp', 'art/back.webp']
let sources = demo,
  sampleViews = [],
  angle = 0,
  zoom = 1,
  pan = [0, 0],
  hand = false,
  closeup = false,
  model = null
let fg = [0, 0, 1, 1],
  anchor = [0.46, 0.125]
export const current = () => model
export const sample = () => sources === demo && !model
export function attach(obj, name) {
  model?.dispose()
  model = obj
  img.hidden = portrait.hidden = !!obj
  $('name').textContent = name
  $('tag').textContent = obj?.kind || (sources === demo ? '範例立繪' : '參考立繪')
  const gesture = obj ? '拖曳旋轉' : sources.filter(Boolean).length < 2 ? '拖曳平移' : '拖曳切換視角'
  document.querySelector('.guide').innerHTML = icon('mouse') + gesture + icon('arrow-up-down') + '滾輪縮放'
  if (obj) obj.mount(surface, face)
  lightSubject(obj)
  makeViews()
  reset()
}
export function reference(files, name = '夜羽', sampleFlags = []) {
  sources = files || demo
  sampleViews = sampleFlags
  attach(null, name)
}
function changeAngle(n) {
  angle = n
  select('angles', n)
  if (model) {
    model.orient(n)
    return
  }
  if (sources[n]) {
    img.src = portrait.src = sources[n]
    img.alt = $('name').textContent + ['正面', '側面', '背面', '右側'].slice(0, sources[3] ? 4 : 3)[n]
    anchor =
      sources === demo || sampleViews[n]
        ? [
            [0.44, 0.092],
            [0.51, 0.114],
            [0.51, 0.12],
          ][n]
        : [0.5, 0.13]
    updatePortrait()
    if (img.complete) position()
  }
  axis([-0, Math.PI / 2, Math.PI, -Math.PI / 2][n])
}
export function step(delta) {
  const ids = model ? [0, 1, 2, 3] : [0, 1, 2, 3].filter((i) => sources[i])
  if (ids.length < 2) {
    toast('只有一張立繪，載入模型後可自由旋轉')
    return
  }
  changeAngle(ids[(ids.indexOf(angle) + delta + ids.length) % ids.length])
}
function updatePortrait() {
  if (model || !portrait.naturalHeight) return
  const w = face.clientWidth,
    h = face.clientHeight
  const scale = 2.12 * w,
    ratio = portrait.naturalHeight / portrait.naturalWidth
  Object.assign(portrait.style, {
    width: scale + 'px',
    left: w * 0.5 - anchor[0] * scale + 'px',
    top: h * 0.5 - anchor[1] * scale * ratio + 'px',
  })
}
portrait.onload = updatePortrait
new ResizeObserver(updatePortrait).observe(face)
let faceDrag
face.onpointerdown = (e) => {
  if (model) return
  faceDrag = [e.clientX, e.clientY, ...anchor]
  face.setPointerCapture(e.pointerId)
}
face.onpointermove = (e) => {
  if (!faceDrag || model) return
  anchor = [0, 1].map((i) =>
    Math.min(
      1,
      Math.max(
        0,
        faceDrag[i + 2] - (e[['clientX', 'clientY'][i]] - faceDrag[i]) / portrait[['width', 'height'][i]],
      ),
    ),
  )
  updatePortrait()
  if (closeup) position()
}
face.onlostpointercapture = () => (faceDrag = null)
function position() {
  if (model || !img.naturalHeight || !surface.clientHeight || !surface.clientWidth) return
  const w = surface.clientWidth,
    h = surface.clientHeight
  const ratio = img.naturalWidth / (img.naturalHeight || 1)
  const height = Math.min(img.clientHeight, img.clientWidth / ratio)
  const width = height * ratio
  const x = pan[0] + (closeup ? (0.5 - anchor[0]) * width * zoom : 0)
  const y = pan[1] + (closeup ? (0.5 - anchor[1]) * height * zoom : (1 - zoom) * h * 0.16)
  img.style.transform = `translate(${x}px,${y}px) scale(${zoom})`
  fg = [
    (w - width * zoom) / 2 + x,
    img.offsetTop + img.clientHeight / 2 - (height * zoom) / 2 + y,
    width * zoom,
    height * zoom,
  ]
  projectBase(0.5 + x / w, (fg[1] + height * zoom * 0.974) / h, Math.min(0.86, (height * zoom * 0.7) / w))
}
img.onload = position
new ResizeObserver(position).observe(surface)
function showZoom(value) {
  const text = Math.round(value * 100) + '%'
  if ($('zoomValue').textContent !== text) $('zoomValue').textContent = text
}
function setZoom(z) {
  const next = model ? z : Math.min(6, Math.max(0.4, z))
  model?.zoom(next / zoom)
  zoom = next
  showZoom(zoom)
  position()
}
function manipulate(on) {
  hand = on
  $('hand').classList.toggle('active', on)
  $('orbit').classList.toggle('active', !on)
  $('hand').setAttribute('aria-pressed', String(on))
  $('orbit').setAttribute('aria-pressed', String(!on))
  model?.panMode(hand)
}
function setCloseup(on) {
  closeup = on
  $('portraitFocus').classList.toggle('active', on)
  $('portraitFocus').setAttribute('aria-pressed', String(on))
  $('faceFocus').setAttribute('aria-pressed', String(on))
  $('faceFocus').querySelector('span').textContent = on ? '全身' : '放大'
}

function makeViews() {
  const labels = model || sources.length === 4 ? ['正面', '左側', '背面', '右側'] : ['正面', '側面', '背面']
  const strip = $('angles')
  strip.replaceChildren()
  labels.forEach((label, i) => {
    const button = document.createElement('button')
    button.disabled = !model && !sources[i]
    button.title = button.disabled ? '尚未上傳' + label + '立繪' : label
    if (!model && sources[i]) {
      const thumb = new Image()
      thumb.draggable = false
      thumb.alt = ''
      thumb.src = sources[i]
      button.append(thumb)
    } else if (button.disabled) button.innerHTML = icon('image')
    button.append(document.createTextNode(label))
    strip.append(button)
  })
  const single = !model && sources.filter(Boolean).length < 2
  $('prev').disabled = $('next').disabled = $('orbit').disabled = single
  $('orbit').title = single ? '只有一張立繪，可平移或縮放' : '切換視角 / 旋轉 (R)'
  $('orbit').setAttribute('aria-label', $('orbit').title)
  document.querySelector('.views').hidden = !model && sources.length === 1
  buttons('angles', changeAngle)
}

export function reset() {
  setCloseup(false)
  zoom = 1
  showZoom(zoom)
  pan = [0, 0]
  manipulate($('orbit').disabled)
  model?.fit()
  changeAngle(0)
}
$('fit').onclick = reset
$('prev').onclick = () => step(-1)
$('next').onclick = () => step(1)
$('orbit').onclick = () => manipulate(false)
$('hand').onclick = () => manipulate(true)
$('zoomIn').onclick = () => setZoom(zoom * 1.2)
$('zoomOut').onclick = () => setZoom(zoom / 1.2)
$('zoomValue').onclick = () => {
  setCloseup(false)
  pan = [0, 0]
  if (model) {
    model.fit()
    changeAngle(angle)
  } else setZoom(1)
}
$('faceFocus').onclick = $('portraitFocus').onclick = () => {
  setCloseup(!closeup)
  if (model) {
    model.focus(closeup)
    if (!closeup) changeAngle(angle)
  } else {
    pan = [0, 0]
    setZoom(closeup ? 3.1 : 1)
  }
}
surface.onwheel = (e) => {
  if (model) return
  e.preventDefault()
  setZoom(zoom * Math.exp(-e.deltaY * 0.001))
}
const pointers = new Map()
let dist = 0
surface.onpointerdown = (e) => {
  if (model) return
  surface.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, [e.clientX, e.clientY, ...pan])
  if (pointers.size === 2) dist = distance()
}
function distance() {
  const [a, b] = [...pointers.values()]
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}
surface.onpointermove = (e) => {
  const d = pointers.get(e.pointerId)
  if (!d) return
  if (pointers.size === 2) {
    pointers.set(e.pointerId, [e.clientX, e.clientY, ...pan])
    const next = distance()
    if (dist > 0) setZoom((zoom * next) / dist)
    dist = next
  } else if (!dist && (hand || zoom > 1.05 || sources.filter(Boolean).length === 1)) {
    pan = [d[2] + e.clientX - d[0], d[3] + e.clientY - d[1]]
    position()
  }
}
surface.onpointerup = (e) => {
  const d = pointers.get(e.pointerId)
  if (
    d &&
    !dist &&
    !hand &&
    zoom <= 1.05 &&
    Math.abs(d[0] - e.clientX) > 35 &&
    sources.filter(Boolean).length > 1
  )
    step(e.clientX < d[0] ? 1 : -1)
  pointers.delete(e.pointerId)
  if (!pointers.size) dist = 0
}
surface.onpointercancel = () => {
  pointers.clear()
  dist = 0
}
export function axis(yaw = 0, pitch = 0.32, foot, magnification) {
  if (foot) {
    zoom = magnification
    showZoom(zoom)
    const nearest = Math.round((yaw * 2) / Math.PI)
    angle = (nearest + 4) % 4
    const snapped = Math.abs(yaw - (nearest * Math.PI) / 2) < 0.02
    const active = $('angles').querySelector('.active')
    const next = snapped ? $('angles').children[angle] : null
    if (active !== next) select('angles', snapped ? angle : -1)
    projectBase(
      (1 + foot.x) / 2,
      (1 - foot.y) / 2,
      Math.min(0.86, (0.5 * surface.clientHeight * zoom) / surface.clientWidth),
      foot.z > 1 || pitch < 0.1 ? 0 : Math.max(0.08, Math.sin(pitch) * 0.65),
    )
  }
  const ctx = $('axis').getContext('2d')
  ctx.clearRect(0, 0, 144, 144)
  const points = [
    [Math.cos(yaw), Math.sin(yaw) * Math.sin(pitch), '#ff818d', 'X'],
    [0, -Math.cos(pitch), '#89dfae', 'Y'],
    [-Math.sin(yaw), Math.cos(yaw) * Math.sin(pitch), '#88afff', 'Z'],
  ]
  for (const [x, y, color, label] of points) {
    const a = 72 + x * 44,
      b = 72 + y * 44
    ctx.beginPath()
    ctx.moveTo(72, 72)
    ctx.lineTo(a, b)
    ctx.lineWidth = 3
    ctx.strokeStyle = color
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(a, b, 14, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
    ctx.fillStyle = '#282838'
    ctx.textAlign = 'center'
    ctx.font = 'bold 17px Arial'
    ctx.fillText(label, a, b + 6)
  }
}
$('snapshot').onclick = () => photograph(model, () => fg)
document.addEventListener('keydown', (e) => {
  if (dialog.open || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'Escape') {
    clearPanels()
    return
  }
  if (e.target.matches('input,select,textarea,[contenteditable]') || document.querySelector('main.showLeft'))
    return
  const id = {
    f: 'expand',
    c: 'portraitFocus',
    p: 'snapshot',
    r: 'orbit',
    h: 'hand',
    0: 'fit',
    '+': 'zoomIn',
    '=': 'zoomIn',
    '-': 'zoomOut',
    arrowleft: 'prev',
    arrowright: 'next',
  }[e.key.toLowerCase()]
  if (id) {
    e.preventDefault()
    $(id).click()
  }
})
makeViews()
reset()

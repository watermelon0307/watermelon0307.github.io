import { $, buttons, icon, select, modal, range, download, toast, dialog } from './common.js'
const main = document.querySelector('main'),
  view = $('viewport'),
  surface = $('surface'),
  img = $('figure'),
  face = $('face'),
  portrait = face.querySelector('img')
const lights = [
  ['#fffaff', '#c7bdff', ''],
  ['#ffdc9a', '#ffcfac', 'sepia(.24) saturate(1.2)'],
  ['#85aaff', '#7195ff', 'brightness(.78) hue-rotate(-24deg) saturate(1.34)'],
  ['#ff86ec', '#bb84ff', 'contrast(1.12) saturate(1.65) hue-rotate(12deg)'],
]
const skies = [
  ['#272733', '#5f596e', '#282832'],
  ['#41435a', '#8e8fad', '#39394f'],
  ['#84769f', '#d7cbef', '#8f83ae'],
  ['#7593a9', '#cfebfa', '#7b98b0'],
  ['#dedde5', '#fff', '#c2c0cc'],
]
const lines = []
for (let x = -1800; x <= 2800; x += 100) lines.push('M' + (500 + (x - 500) * 0.26) + ' 0L' + x + ' 400')
for (let y = 0; y < 400; y += 11 + y * 0.18) lines.push('M0 ' + y + 'H1000')
$('grid').innerHTML =
  '<svg viewBox="0 0 1000 400" preserveAspectRatio="none"><path vector-effect="non-scaling-stroke" d="' +
  lines.join('') +
  '"/></svg>'
const front = 'art/front.webp'
const demo = [front, 'art/side.webp', 'art/back.webp']
let sources = demo,
  angle = 0,
  activeLight = 0,
  sky = 0,
  zoom = 1,
  pan = [0, 0],
  hand = false,
  closeup = false,
  model = null
let fg = [0, 0, 1, 1],
  anchor = [0.46, 0.125],
  brightness = 100,
  direction = 45
export const current = () => model
export const sample = () => sources === demo && !model
export function attach(obj, name) {
  model?.dispose()
  model = obj
  img.hidden = portrait.hidden = !!obj
  $('name').textContent = name
  $('tag').textContent = obj?.kind || (sources === demo ? '範例立繪' : '參考立繪')
  document.querySelector('.guide').innerHTML =
    icon('mouse') + (obj ? '拖曳旋轉' : '拖曳切換視角') + icon('arrow-up-down') + '滾輪縮放'
  if (obj) obj.mount(surface, face)
  refreshLights()
  reset()
}
export function reference(files, name = '夜羽') {
  sources = files || demo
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
      sources === demo
        ? [
            [0.44, 0.092],
            [0.51, 0.114],
            [0.51, 0.12],
          ][n]
        : [0.5, 0.16]
    updatePortrait()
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
}
face.onlostpointercapture = () => (faceDrag = null)
function position() {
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
  if (!model) {
    $('stage').style.bottom =
      h - img.offsetTop - img.clientHeight / 2 - (height * zoom) / 2 - y + height * zoom * 0.026 + 'px'
    $('stage').style.width = Math.min(w * 0.78, height * zoom * 0.73) + 'px'
  }
}
img.onload = position
new ResizeObserver(position).observe(surface)
function setZoom(z) {
  if (model) {
    model.zoom(z / zoom)
  }
  zoom = Math.min(6, Math.max(0.4, z))
  position()
}
function manipulate(on) {
  hand = on
  $('hand').classList.toggle('active', on)
  $('orbit').classList.toggle('active', !on)
  model?.panMode(hand)
}
export function reset() {
  closeup = false
  zoom = 1
  pan = [0, 0]
  manipulate(false)
  $('stage').style.cssText = ''
  model?.fit()
  if (!model) position()
  const options = model
    ? ['正面', '側面', '背面']
    : ['正面', '側面', '背面', '右側'].slice(0, sources[3] ? 4 : 3)
  $('angles').innerHTML = options
    .map((label, i) => `<button ${!model && !sources[i] ? 'disabled' : ''}>${label}</button>`)
    .join('')
  buttons('angles', changeAngle)
  changeAngle(0)
}
$('fit').onclick = reset
$('prev').onclick = () => step(-1)
$('next').onclick = () => step(1)
$('orbit').onclick = () => manipulate(false)
$('hand').onclick = () => manipulate(true)
$('zoomIn').onclick = () => setZoom(Math.min(6, zoom * 1.2))
$('zoomOut').onclick = () => setZoom(Math.max(0.4, zoom / 1.2))
$('faceFocus').onclick = () => {
  closeup = !closeup
  if (model) model.focus(closeup)
  else {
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
  } else if (hand || zoom > 1.05 || sources.filter(Boolean).length === 1) {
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
const lightValue = range($('ranges'), 'strength', '光照強度', 0, 200, 100, '%', (v) => {
  brightness = v
  refreshLights()
})
const lightAngle = range($('ranges'), 'direction', '光源角度', 0, 360, 45, '°', (v) => {
  direction = v
  refreshLights()
})
function refreshLights() {
  const [key, halo, filter] = lights[activeLight],
    bg = skies[sky]
  for (const el of [view, face]) {
    el.style.setProperty('--sky', bg[0])
    el.style.setProperty('--glow', activeLight ? halo : bg[1])
    el.style.setProperty('--floor', bg[2])
    el.style.setProperty('--halo', halo)
    el.style.setProperty('--filter', `brightness(${brightness}%) ${filter}`)
  }
  $('environment').style.opacity = Math.min(1, brightness / 100) * (activeLight ? 0.62 : 1)
  view.style.setProperty('--spot', 50 + Math.sin(((direction - 45) * Math.PI) / 180) * 32 + '%')
  view.classList.toggle('bright', sky > 1)
  model?.light(key, halo, brightness / 100, direction)
  select('lights', activeLight)
  select('swatches', sky)
}
buttons('lights', (i) => {
  activeLight = i
  refreshLights()
})
$('resetLight').onclick = () => {
  brightness = 100
  direction = 45
  activeLight = 0
  lightValue(100)
  lightAngle(45)
  refreshLights()
}
$('swatches').innerHTML =
  skies
    .map(
      ([c], i) =>
        `<button aria-label="${['深灰', '石板灰', '淡紫', '淺藍', '銀白'][i]}" style="--c:${c}"></button>`,
    )
    .join('') +
  '<button title="自訂背景">' +
  icon('plus') +
  '</button>'
const custom = document.createElement('input')
custom.type = 'color'
custom.hidden = true
custom.value = '#edb6ce'
document.body.append(custom)
custom.oninput = () => {
  sky = 5
  skies[sky] = [custom.value, custom.value, custom.value]
  refreshLights()
}
buttons('swatches', (i) => {
  if (i === 5) custom.click()
  else {
    sky = i
    refreshLights()
  }
})
$('showGrid').onchange = (e) => ($('grid').hidden = !e.target.checked)
$('showStage').onchange = (e) =>
  document.querySelectorAll('#stage>div:not(#shadow)').forEach((el) => (el.hidden = !e.target.checked))
$('showShadow').onchange = (e) => ($('shadow').hidden = !e.target.checked)
export function axis(yaw = 0, pitch = 0.32, foot) {
  if (foot) {
    // Project the model base so the stand follows zoom, orbit and pan.
    const style = $('stage').style
    style.left = (1 + foot.x) * 50 + '%'
    style.bottom = (1 + foot.y) * 50 + '%'
    style.visibility = foot.z > 1 || pitch < 0.1 ? 'hidden' : 'visible'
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
$('snapshot').onclick = () => {
  modal(
    '拍攝角色',
    '<p>匯出目前視角的透明背景 PNG，保留角色光照，隱藏網格與展示台。</p><button class="primary" id="shoot">下載 PNG</button>',
  )
  $('shoot').onclick = async () => {
    try {
      const canvas = document.createElement('canvas'),
        ctx = canvas.getContext('2d')
      if (model) model.capture(canvas)
      else {
        await img.decode()
        canvas.width = surface.clientWidth * 2
        canvas.height = surface.clientHeight * 2
        ctx.scale(2, 2)
        ctx.filter = getComputedStyle(img).filter
        ctx.drawImage(img, ...fg)
      }
      canvas.toBlob((blob) => {
        if (blob) download(blob, $('name').textContent + '.png')
        else toast('截圖失敗')
      })
      dialog.close()
    } catch {
      toast('無法匯出圖片')
    }
  }
}
export function panel(side) {
  const small = innerWidth <= (side === 'Left' ? 760 : 980)
  main.classList.remove('focus')
  if (small) {
    main.classList.remove('show' + (side === 'Left' ? 'Right' : 'Left'))
    main.classList.toggle('show' + side)
  } else main.classList.toggle('hide' + side)
}
$('leftToggle').onclick = () => panel('Left')
$('rightToggle').onclick = () => panel('Right')
main.onclick = (e) => {
  if (e.target === main) main.classList.remove('showLeft', 'showRight')
}
$('expand').onclick = () => {
  main.classList.remove('showLeft', 'showRight')
  main.classList.toggle('focus')
}
window.addEventListener('resize', () =>
  main.classList.remove('showLeft', 'showRight', 'hideLeft', 'hideRight'),
)
document.addEventListener('keydown', (e) => {
  if (dialog.open || e.target.matches('input,select,textarea') || e.metaKey || e.ctrlKey || e.altKey) return
  if (e.key === 'Escape') {
    main.classList.remove('focus', 'showLeft', 'showRight')
    return
  }
  const id = {
    f: 'expand',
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
refreshLights()
reset()

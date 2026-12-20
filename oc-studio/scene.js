import { $, buttons, icon, range, select, toast } from './common.js'
import { illustrationLight } from './illustration.js'

const viewport = $('viewport')
const environment = $('environment')
const platform = $('stage')
const art = Array.from($('scenes').querySelectorAll('img'))
const studio = art.length
const lights = [
  ['#fffaff', '#c7bdff'],
  ['#ffdc9a', '#ffcfac'],
  ['#85aaff', '#7195ff'],
  ['#ff86ec', '#bb84ff'],
]
const skies = [
  ['#272733', '#5f596e'],
  ['#41435a', '#8e8fad'],
  ['#84769f', '#d7cbef'],
  ['#7593a9', '#cfebfa'],
  ['#dedde5', '#ffffff'],
]
let scene = 0,
  light = 0,
  sky = 0,
  power = 100,
  direction = 45,
  subject
let base = [0.5, 0.83, 0.56, 0.16]
export const artworkLighting = () => illustrationLight(light, power)

// Keep the stage separate. Orbiting a model only moves its contact shadow and stand.
function context(canvas) {
  const w = viewport.clientWidth,
    h = viewport.clientHeight
  if (!w || !h) return
  const dpr = Math.min(2, Math.max(devicePixelRatio, 1.5), 2400 / Math.max(w, h))
  const width = Math.round(w * dpr),
    height = Math.round(h * dpr)
  const ctx = canvas.getContext('2d')
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  ctx.setTransform(width / w, 0, 0, height / h, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return ctx
}
function drawGrid(ctx, w, h) {
  const top = h * 0.59
  const fade = ctx.createLinearGradient(0, top, 0, h)
  fade.addColorStop(0, 'transparent')
  fade.addColorStop(1, scene === 2 || (scene === studio && sky > 1) ? '#453d6a45' : '#d9d5ff42')
  ctx.strokeStyle = fade
  ctx.lineWidth = 0.8
  ctx.beginPath()
  const step = Math.max(40, h * 0.09)
  for (let x = 0; x < w * 1.9; x += step) {
    for (const sign of x ? [1, -1] : [1]) {
      ctx.moveTo(w / 2 + x * sign * 0.26, top)
      ctx.lineTo(w / 2 + x * sign, h)
    }
  }
  for (let y = 0; y < h - top; y += h * 0.011 + y * 0.18) {
    ctx.moveTo(0, top + y)
    ctx.lineTo(w, top + y)
  }
  ctx.stroke()
}
function backdrop() {
  const w = viewport.clientWidth,
    h = viewport.clientHeight
  const ctx = context(environment)
  if (!ctx) return
  const photo = art[scene]
  const [color, glow] = skies[sky]
  const halo = lights[light][1]
  const x = (0.5 + Math.sin(((direction - 45) * Math.PI) / 180) * 0.36) * w
  const edge = Math.max(w, h)
  ctx.fillStyle = color
  ctx.fillRect(0, 0, w, h)
  if (photo?.naturalWidth) {
    // Anchor the composition slightly to the moon on narrow screens.
    const offset = scene === 0 ? 0.57 : scene === 1 ? 0.32 : 0.5
    ctx.drawImage(photo, (w - edge) * offset, (h - edge) * 0.47, edge, edge)
    ctx.fillStyle = ['#100e2140', '#1d142331', '#37345118'][scene]
    ctx.fillRect(0, 0, w, h)
  }
  const spot = ctx.createRadialGradient(x, h * 0.47, 0, x, h * 0.47, edge * 0.68)
  const tint = light ? halo : glow
  spot.addColorStop(0, photo ? (light ? halo + '62' : '#eddfff1c') : tint)
  spot.addColorStop(1, photo ? '#100d210e' : color)
  ctx.fillStyle = spot
  ctx.fillRect(0, 0, w, h)
  if (power < 100) {
    ctx.fillStyle = 'rgba(9,7,19,' + (1 - power / 100) * 0.68 + ')'
    ctx.fillRect(0, 0, w, h)
  }
  if ($('showGrid').checked) drawGrid(ctx, w, h)
}
function stage() {
  const ctx = context(platform)
  if (!ctx) return
  const w = viewport.clientWidth,
    h = viewport.clientHeight
  const [x, y, width, tilt] = base
  const r = (w * width) / 2,
    t = r * tilt
  if (tilt <= 0 || r < 1 || y * h - t > h || y * h + t < 0) return
  ctx.save()
  ctx.translate(w * x, h * y)
  const halo = lights[light][1]
  function disk(radius, offset, fill, stroke) {
    ctx.beginPath()
    ctx.ellipse(0, offset, r * radius, t * radius, 0, 0, Math.PI * 2)
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = 1
      ctx.stroke()
    }
  }
  if ($('showStage').checked) {
    const glass = ctx.createLinearGradient(0, -t, 0, t)
    glass.addColorStop(0, halo + '55')
    glass.addColorStop(0.52, '#28263c73')
    glass.addColorStop(1, halo + '44')
    disk(1, Math.min(t * 0.11, 5), '#19152f75', halo + '80')
    disk(1, 0, glass, halo + 'ed')
    disk(0.965, 0, null, '#ffffff39')
  }
  if ($('showShadow').checked) {
    ctx.scale(1, tilt)
    const contact = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.72)
    contact.addColorStop(0, '#0c081dc7')
    contact.addColorStop(0.45, '#16112870')
    contact.addColorStop(1, '#17132b00')
    ctx.fillStyle = contact
    ctx.fillRect(-r, -r, 2 * r, 2 * r)
  }
  ctx.restore()
}
export function projectBase(x, y, width, tilt = 0.16) {
  const next = [x, y, width, tilt]
  if (!next.every(Number.isFinite) || next.every((value, i) => Math.abs(value - base[i]) < 0.0002)) return
  base = next
  stage()
}
function refresh() {
  const [key, halo] = lights[light]
  const face = $('face')
  const picture = art[scene]
  const [color, glow] = skies[sky]
  face.style.backgroundImage = picture
    ? 'linear-gradient(#21193136,#21193136),url("' + picture.src + '")'
    : 'radial-gradient(ellipse at 50% 70%,' + (light ? halo : glow) + ',' + color + ')'
  const shade = artworkLighting().css
  face.style.setProperty('--filter', shade)
  viewport.style.setProperty('--filter', shade)
  subject?.light(key, halo, power / 100, direction)
  select('lights', light)
  select('scenes', scene)
  select('swatches', scene === studio ? sky : -1)
  backdrop()
  stage()
}
export function lightSubject(obj) {
  subject = obj
  refresh()
}

const setPower = range($('ranges'), 'strength', '光照強度', 0, 200, power, '%', (v) => {
  power = v
  refresh()
})
const setDirection = range($('ranges'), 'direction', '光源角度', 0, 360, direction, '°', (v) => {
  direction = v
  refresh()
})
buttons('lights', (i) => {
  light = i
  refresh()
})
$('resetLight').onclick = () => {
  power = 100
  direction = 45
  light = 0
  setPower(power)
  setDirection(direction)
  refresh()
}
$('swatches').innerHTML =
  skies
    .map(([c], i) => {
      const label = ['深灰', '石板灰', '淡紫', '淺藍', '銀白'][i]
      return '<button title="攝影棚 · ' + label + '" style="--c:' + c + '">' + icon('check') + '</button>'
    })
    .join('') +
  '<button title="攝影棚 · 自訂底色">' +
  icon('plus') +
  '</button>'
const custom = document.createElement('input')
custom.type = 'color'
custom.hidden = true
custom.value = '#edb6ce'
document.body.append(custom)
custom.oninput = () => {
  sky = 5
  skies[sky] = [custom.value, custom.value]
  scene = studio
  refresh()
}
buttons('swatches', (i) => {
  if (i === 5) return custom.click()
  sky = i
  scene = studio
  refresh()
})
buttons('scenes', (i) => {
  if (art[i]?.complete && !art[i].naturalWidth) return toast('背景未載入，請稍後再試')
  scene = i
  refresh()
})
$('resetScene').onclick = () => {
  scene = sky = 0
  $('showGrid').checked = false
  $('showStage').checked = $('showShadow').checked = true
  refresh()
}
$('showGrid').onchange = backdrop
$('showStage').onchange = $('showShadow').onchange = stage
art.forEach((image, i) => {
  image.onload = () => {
    if (i === scene) backdrop()
  }
  image.onerror = () => {
    if (i === scene) {
      scene = studio
      refresh()
    }
  }
  if (image.complete && !image.naturalWidth) image.onerror()
})
new ResizeObserver(() => {
  backdrop()
  stage()
}).observe(viewport)
refresh()

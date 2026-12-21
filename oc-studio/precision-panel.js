import { $, range, toast } from './common.js'
import { bodySlots } from './body-rig.js'

const slot = $('bodySlot'),
  selection = $('bodyBone')
export function initPrecision(current, layout, update) {
  range($('steadyRange'), 'stability', '動作穩定度', 0, 100, 64, '%', () => {})
  for (const [key, label] of Object.entries(bodySlots)) slot.append(new Option(label, key))
  slot.onchange = () => showBodyBinding(current(), layout())
  selection.onchange = () => {
    const model = current(),
      key = slot.value
    if (selection.value === '') delete model.bodyMap[key]
    else {
      const i = +selection.value
      if (i >= 0) {
        for (const [other, n] of Object.entries(model.bodyMap)) {
          if (n === i && key !== other) {
            delete model.bodyMap[other]
            toast('已把這根骨骼移到選取的關節')
          }
        }
      }
      model.bodyMap[key] = i
    }
    update()
  }
  $('clearBody').onclick = () => {
    current().bodyMap = {}
    update()
  }
}
export function setBodyOptions(model, head) {
  selection.replaceChildren(new Option('自動', ''), new Option('不連動', -1))
  model.joints.forEach(({ name }, index) => {
    if (index !== head) selection.append(new Option(index + 1 + ' · ' + name, index))
  })
  slot.selectedIndex = 0
}
export function showBodyBinding(model, rig, hand) {
  const key = slot.value,
    index = rig.auto[key]
  if (hand) {
    const used = new Set(Object.values(hand.links))
    for (const option of selection.options) {
      option.disabled = option.value !== '' && used.has(+option.value)
    }
  }
  selection.options[0].textContent =
    '自動 · ' +
    (index == null
      ? '未識別'
      : rig.links[key] === index || Object.hasOwn(model.bodyMap, key)
        ? model.joints[index].name
        : '已配給其他關節')
  selection.value = model.bodyMap[key] ?? ''
}
const links = [
  [11, 12, 24, 23, 11],
  [11, 13, 15],
  [12, 14, 16],
  [23, 25, 27, 29, 31, 27],
  [24, 26, 28, 30, 32, 28],
]
export function paintBody(body, active = {}) {
  const points = body?.image || [],
    tracks = body?.tracks || {}
  const board = $('bodyOverlay')
  const video = $('cameraInput')
  const w = video.videoWidth || 640,
    h = video.videoHeight || 480
  board.setAttribute('viewBox', '0 0 ' + w + ' ' + h)
  const xy = points.map(([x, y]) => Math.round(w * x) + ' ' + Math.round(h * y))
  const joints = [new Set(), new Set()]
  const bones = ['', '']
  for (const chain of links) {
    for (let c = 1; c < chain.length; c++) {
      const a = chain[c - 1],
        b = chain[c]
      if (!xy[a] || !xy[b]) continue
      const side = b % 2
      joints[a % 2].add(a)
      joints[side].add(b)
      bones[side] += 'M' + xy[a] + 'L' + xy[b]
    }
  }
  for (let i = 0; i < 2; i++) {
    board.children[i * 2].setAttribute('d', bones[i])
    board.children[i * 2 + 1].setAttribute('d', [...joints[i]].map((j) => 'M' + xy[j] + 'h.01').join(''))
  }
  $('cameraMonitor').classList.toggle('hasPose', bones.some(Boolean))
  for (const [key, matcher] of [
    ['torso', /hips|chest/],
    ['arm', /Arm$/],
    ['leg', /Leg$|Foot$/],
  ]) {
    const group = Object.keys(active).filter((k) => matcher.test(k))
    const elem = $(key + 'State')
    elem.hidden = !group.length
    const seen = group.filter((k) => tracks[k]?.visible).length
    elem.dataset.state = !seen ? 'none' : seen === group.length ? 'all' : 'partial'
    elem.title = '已追蹤 ' + seen + ' / ' + group.length + ' 組骨骼'
  }
}

export function clearReadout() {
  $('precisionReadout').hidden = true
  $('pipelineStats').textContent = '開啟攝影機後顯示各路實測值。'
  $('cameraMonitor').classList.remove('hasPose')
}
export function measurements(requested) {
  const stats = {}
  let last = -Infinity
  const names = { face: '臉部', hands: '雙手', pose: '身體', main: '整體' }
  return (sample, time) => {
    const { kind, delay, width, height } = sample
    const lane = (stats[kind] ??= { start: time, last: time, frames: [], durations: [] })
    lane.frames.push(time)
    lane.durations.push(delay)
    lane.last = time
    while (lane.frames.length > 2 && time - lane.frames[0] > 1800) {
      lane.frames.shift()
      lane.durations.shift()
    }
    if (time - last < 350) return
    last = time
    const all = sample.mainThread ? ['main'] : requested
    const rows = all.map((k) => {
      const f = stats[k]?.frames,
        d = stats[k]?.durations
      const avg = d ? Math.round(d.reduce((a, b) => a + b, 0) / d.length) : null
      const fps = f?.length > 1 ? ((f.length - 1) * 1000) / Math.max(time - f[0], 1) : null
      return { name: names[k], avg, fps }
    })
    const fmt = (n) => (n == null ? '—' : n.toFixed(1) + ' fps')
    const slow = rows.every((r) => r.fps != null) ? Math.min(...rows.map((r) => r.fps)) : null
    const max = rows.every((r) => r.avg != null) ? Math.max(...rows.map((r) => r.avg)) : null
    $('sourceSize').textContent = width + '×' + height
    $('trackingFPS').textContent = fmt(slow)
    $('latency').textContent = max == null ? '—' : max + ' ms'
    const lines = rows.map((r) => r.name + '　' + fmt(r.fps) + (r.avg != null ? '　' + r.avg + ' ms' : ''))
    $('pipelineStats').textContent = lines.join('\n')
    $('precisionReadout').title = lines.join(' · ')
    $('precisionReadout').hidden = false
  }
}

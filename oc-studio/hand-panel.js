import { $, toast } from './common.js'
import { handSlots, sides } from './hand-rig.js'

const labels = { left: '左手', right: '右手' }
const ids = { left: 'Left', right: 'Right' }
const connections = [
  [0, 1, 2, 3, 4],
  [0, 5, 9, 13, 17, 0],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
]
const group = $('handSlot')
const selector = $('handBone')

export function initHandControls(getModel, getLayout, update) {
  for (const side of sides) {
    const opt = document.createElement('optgroup')
    opt.label = labels[side]
    for (const [key, text] of Object.entries(handSlots))
      opt.append(new Option(labels[side][0] + text, side + key))
    group.append(opt)
    const bar = $('hand' + ids[side]).querySelector('div')
    for (let i = 0; i < 5; i++) bar.append(document.createElement('i'))
  }
  group.onchange = () => showHandBinding(getModel(), getLayout())
  selector.onchange = () => {
    const model = getModel()
    const key = group.value
    if (selector.value === '') delete model.handMap[key]
    else {
      const n = Number(selector.value)
      if (n >= 0) {
        for (const [slot, value] of Object.entries(model.handMap)) {
          if (slot !== key && value === n) {
            delete model.handMap[slot]
            toast('已將這根骨骼改為連動目前的關節')
          }
        }
      }
      model.handMap[key] = n
    }
    update()
  }
  $('clearHands').onclick = () => {
    getModel().handMap = {}
    update()
  }
}
export function setHandOptions(model, head) {
  selector.replaceChildren(new Option('自動', ''), new Option('不連動', -1))
  model.joints.forEach(({ name }, i) => {
    if (i !== head) selector.append(new Option(i + 1 + ' · ' + name, i))
  })
  group.selectedIndex = 0
}
export function showHandBinding(model, layout) {
  const key = group.value
  const auto = layout.auto[key]
  const name = model.joints[auto]?.name
  selector.options[0].textContent =
    '自動 · ' +
    (name
      ? layout.links[key] === auto || Object.hasOwn(model.handMap, key)
        ? name
        : '已配給其他關節'
      : '未識別')
  selector.value = model.handMap[key] ?? ''
}
export function handSupport(layout) {
  function support(h) {
    if (!h) return '未綁定'
    if (!h.count) return '僅手腕'
    return (h.wrist != null ? '手腕與 ' : '') + h.count + ' 指'
  }
  const a = support(layout.right),
    b = support(layout.left)
  if (a === b && layout.left?.wrist != null) {
    if (!layout.left.count) return '僅左右手腕'
    if (layout.left.count === 5) return '雙腕與十指'
  }
  return a === b ? '雙手 · ' + a : '右手 ' + a + ' / 左手 ' + b
}

export function paintHands(hands = {}, layout, active) {
  const video = $('cameraInput'),
    overlay = $('handOverlay')
  const w = video.videoWidth || 640,
    h = video.videoHeight || 480
  overlay.setAttribute('viewBox', '0 0 ' + w + ' ' + h)
  let visible = false
  for (const side of sides) {
    const id = ids[side]
    const input = hands[side]
    const group = $('bones' + id),
      meter = $('hand' + id)
    const seen = !!input?.visible
    const text = !layout?.[side] ? '未綁定' : seen ? input.gesture : active ? '未入鏡' : '等待'
    const name = meter.querySelector('b')
    if (name.textContent !== text) name.textContent = text
    meter.classList.toggle('tracked', seen && !!layout?.[side])
    meter.querySelectorAll('i').forEach((bar, i) => {
      const level = seen && layout?.[side] ? input.extension[i] : 0
      bar.style.setProperty('--open', Math.round(100 * level) + '%')
    })
    group.style.display = seen ? '' : 'none'
    if (!seen) continue
    visible = true
    const points = input.points.map(([x, y]) => Math.round(x * w) + ' ' + Math.round(y * h))
    const [lines, nodes] = group.children
    lines.setAttribute('d', connections.map((chain) => 'M' + chain.map((i) => points[i]).join('L')).join(''))
    nodes.setAttribute('d', points.map((p) => 'M' + p + 'h.01').join(''))
  }
  $('handHint').hidden = visible
}

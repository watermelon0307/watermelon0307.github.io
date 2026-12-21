import { $, range, toast, esc } from '../common.js'
import { controls } from '../face-rig.js'
import { roleNames, scanRoles, activeRoles, compatibilityGroups } from './rig.ts'
import { response, defaultRule, signed, channelLimit } from './parameter-mapper.ts'
import { tuningKeys } from './profiles.ts'
import { vectors, limit } from './types.ts'

const words = {
  headPitch: '抬頭 / 低頭',
  headYaw: '左右轉頭',
  headRoll: '頭部傾斜',
  headX: '頭部左右',
  headY: '頭部上下',
  headZ: '頭部前後',
  gazeLeftX: '左眼左右',
  gazeLeftY: '左眼上下',
  gazeRightX: '右眼左右',
  gazeRightY: '右眼上下',
  eyeBlink: '眨眼',
  eyeLookIn: '向內看',
  eyeLookOut: '向外看',
  eyeLookUp: '向上看',
  eyeLookDown: '向下看',
  eyeSquint: '瞇眼',
  eyeWide: '睜大眼',
  browOuterUp: '眉尾上抬',
  browInnerUp: '眉心上抬',
  browDown: '壓眉',
  mouthSmile: '嘴角上揚',
  mouthFrown: '嘴角下垂',
  jawForward: '下顎向前',
  jaw: '下顎移動',
  cheekSquint: '臉頰上提',
  mouth: '嘴巴移動',
  mouthDimple: '酒窩',
  mouthStretch: '拉寬嘴型',
  mouthFunnel: '圓唇',
  mouthShrugUpper: '上唇上提',
  mouthShrugLower: '下唇上提',
  mouthClose: '閉嘴',
  mouthRollLower: '內捲下唇',
  mouthRollUpper: '內捲上唇',
  mouthLowerDown: '下唇下拉',
  mouthPress: '抿嘴',
  mouthUpperUp: '上唇抬起',
  noseSneer: '皺鼻',
}
export function caption(k) {
  const stem = k.replace(/Left$|Right$/, '')
  const side = stem === k ? '' : k.endsWith('Left') ? '左側' : '右側'
  return words[stem] ? side + words[stem] : controls[k] || k
}
export function unit(key) {
  return !key.startsWith('head') ? '%' : /head[XYZ]$/.test(key) ? ' cm' : '°'
}
const factor = (k) => (unit(k) === '%' ? 100 : 1)
export const shown = (k, n) => (Number.isFinite(n) ? Math.round(n * factor(k) * 10) / 10 + unit(k) : '—')
function choices(keys) {
  return keys.map((k) => new Option(caption(k) + (caption(k) === k ? '' : ' · ' + k), k))
}
export function modelInfo(model, rig, bones) {
  const name = (i) => model.joints[i]?.name
  const active = activeRoles(rig.links, bones)
  $('modelTitle').textContent = model.sourceName
  $('modelSummary').textContent =
    model.kind === 'VRM'
      ? 'VRM ' + (model.vrmVersion === '0' ? '0.x' : '1.0')
      : model.converted
        ? model.converted + ' → GLB'
        : 'GLB'
  $('modelVersion').textContent = '已綁定 ' + rig.count + ' / ' + model.shapeCount
  $('modelCaps').textContent =
    model.triangles.toLocaleString('en-US') +
    ' 三角面 · ' +
    model.joints.length +
    ' 關節 · ' +
    model.shapeCount +
    ' 表情'
  const available = model.shapes.filter((s) => s.available !== false)
  $('availableJoints').textContent = '骨骼　' + (model.joints.map((j) => j.name).join('、') || '無')
  const unmapped = model.shapes.filter((s, i) => s.available !== false && !rig.links[i])
  const noBindings = model.shapes.filter((s) => s.available === false)
  $('availableShapes').textContent =
    '形態　' +
    (available.map((s) => s.name).join('、') || '無') +
    '。未綁定　' +
    (unmapped.map((s) => s.name).join('、') || '無') +
    '。不支援或空白預設　' +
    (noBindings.map((s) => s.name).join('、') || '無')
  const report = compatibilityGroups.map(([label, keys, roles]) => {
    const linked = keys.find((k) => rig.links.includes(k))
    const joint = roles.find((role) => active[role] != null)
    const missing =
      linked || joint
        ? null
        : (keys.length && unmapped.length) || (roles.length && model.joints.length)
          ? '待指定'
          : '不支援'
    const shared = ['blink', 'smile', 'frown', 'browUp', 'browDown'].includes(linked)
    const detail = linked ? model.shapes[rig.links.indexOf(linked)].name : joint ? name(active[joint]) : ''
    return (
      '<div title="' +
      esc(detail || missing) +
      '"><span>' +
      label +
      '</span><b data-bound="' +
      !missing +
      '">' +
      esc(missing || (shared ? '共用 · ' : joint ? '骨骼 · ' : '') + detail) +
      '</b></div>'
    )
  })
  $('bindingReport').innerHTML = report.join('')
}
export function setupMapping(runtime) {
  const key = $('tuneKey'),
    scope = $('scopeKey')
  const inputs = $('mappingInput')
  const role = $('boneRole'),
    bone = $('boneTarget')
  const shape = $('mappingShape')
  const numeric = ['low', 'high', 'from', 'to']
  const sliders = $('ruleSliders')
  const graph = $('responsePath')
  let liveKey
  key.append(...choices(tuningKeys))
  scope.append(...tuningKeys.map((k) => new Option(caption(k), k)))
  inputs.append(new Option('自動', ''), new Option('不連動', 'off'), ...choices(Object.keys(controls)))
  role.append(...Object.entries(roleNames).map(([k, v]) => new Option(v, k)))
  function plot() {
    const k = key.value,
      rule = runtime.engine.mapper.rule(k)
    const { low, high } = defaultRule(k)
    let d = ''
    for (let i = 0; i <= 120; i++) {
      const v = response(k, low + ((high - low) * i) / 120, rule)
      const y = 97 - (94 * (v - low)) / (high - low)
      d += (i ? 'L' : 'M') + (2 + i * 2) + ' ' + y.toFixed(2)
    }
    graph.setAttribute('d', d)
  }
  function update(values = true) {
    const k = key.value,
      mapper = runtime.engine.mapper
    const rule = mapper.rule(k),
      f = factor(k)
    const bound = channelLimit(k) * f
    $('tuneInfo').textContent =
      '單位 ' +
      unit(k).trim() +
      '　·　' +
      (vectors.includes(k)
        ? '頭部骨骼'
        : k.startsWith('gaze')
          ? '眼球骨骼'
          : runtime.rig.links.includes(k)
            ? '已綁定模型表情'
            : '訊號可調，無直接綁定')
    $('invertSignal').checked = rule.invert
    for (const id of numeric) {
      const input = $('rule' + id[0].toUpperCase() + id.slice(1))
      input.min = signed(k) ? -bound : 0
      input.max = bound
      input.step = 0.1
      input.value = Math.round(rule[id] * f * 100) / 100
      input.onchange = () => {
        const n = input.valueAsNumber / f
        if (!Number.isFinite(n) || (id === 'high' && n <= rule.low) || (id === 'low' && n >= rule.high)) {
          toast('輸入最大值必須大於最小值')
          update()
          return
        }
        change(id, n)
        update()
      }
    }
    if (values) {
      sliders.replaceChildren()
      for (const [id, name, start, end, suffix, scale, step] of [
        ['sensitivity', '靈敏度', 0, 300, '%', 100, 1],
        ['smoothing', '額外平滑', 0, 100, '%', 100, 1],
        ['dead', '死區', 0, 94, '%', 100, 1],
        ['offset', '偏移', -bound, bound, unit(k), f, 0.1],
        ['threshold', '觸發閾值', 0, 100, '%', 100, 1],
        ['curve', '響應曲線', 0.2, 4, ' ×', 1, 0.05],
      ])
        range(
          sliders,
          'rule-' + id,
          name,
          start,
          end,
          Math.round(rule[id] * scale * 100) / 100,
          suffix,
          (v) => change(id, v / scale),
          step,
        )
    }
    plot()
    feedback()
  }
  function change(name, value) {
    const mapper = runtime.engine.mapper
    mapper.set(key.value, { ...mapper.rule(key.value), [name]: value })
    runtime.save()
    runtime.preview()
    plot()
    feedback()
  }
  function feedback() {
    const e = runtime.engine,
      k = key.value,
      mapped = e.mapper
    const valid = (runtime.tracking && e.live) || runtime.simulating
    const x = valid ? mapped.last[k] : undefined,
      y = valid ? mapped.outputs[k] : undefined
    const { low, high } = defaultRule(k)
    const a = '輸入 ' + shown(k, x),
      b = '輸出 ' + shown(k, y)
    if ($('inputNow').textContent !== a) $('inputNow').textContent = a
    if ($('outputNow').textContent !== b) $('outputNow').textContent = b
    const point = $('livePoint')
    point.style.display = Number.isFinite(x) ? 'block' : 'none'
    if (Number.isFinite(x)) {
      point.setAttribute('cx', 2 + (240 * (x - low)) / (high - low))
      point.setAttribute('cy', 97 - (94 * (y - low)) / (high - low))
    }
  }
  function sync() {
    const { model, profile, rig } = runtime
    const i = +shape.value
    const mapped = profile.mappings[i] ?? model.faceMap[i] ?? ''
    const detected = rig.auto[i]
    inputs.options[0].textContent = '自動 · ' + (detected ? caption(detected) : '未辨識')
    inputs.value = mapped
    const auto = scanRoles(model.joints).auto[role.value]
    bone.options[0].textContent = '自動 · ' + (model.joints[auto]?.name ?? '未辨識')
    bone.value = profile.bones[role.value] ?? ''
    const related = rig.links.findIndex((v) => v === key.value)
    if (related >= 0 && i !== related && liveKey !== key.value) {
      shape.value = related
      liveKey = key.value
      sync()
    }
  }
  function mount() {
    const m = runtime.model
    liveKey = undefined
    shape.replaceChildren(
      ...m.shapes.flatMap((s, i) => (s.available === false ? [] : [new Option(i + 1 + ' · ' + s.name, i)])),
    )
    bone.replaceChildren(
      new Option('自動', ''),
      new Option('不連動', -1),
      ...m.joints.map((j, i) => new Option(i + 1 + ' · ' + j.name, i)),
    )
    key.value = scope.value = 'jawOpen'
    sync()
    update()
  }
  function follow(k) {
    key.value = scope.value = k
    runtime.monitor.wipe()
    update()
    sync()
  }
  scope.onchange = () => follow(scope.value)
  key.onchange = () => follow(key.value)
  $('invertSignal').onchange = (e) => change('invert', e.target.checked)
  $('defaultRule').onclick = () => {
    runtime.engine.mapper.set(key.value)
    runtime.save()
    runtime.preview()
    update()
  }
  role.onchange = sync
  shape.onchange = () => {
    const linked = runtime.rig.links[+shape.value]
    liveKey = linked || key.value
    if (linked) follow(linked)
    else sync()
  }
  inputs.onchange = () => {
    const data = runtime.profile.mappings
    if (inputs.value) data[+shape.value] = inputs.value
    else delete data[+shape.value]
    runtime.rebind()
    shape.onchange()
  }
  bone.onchange = () => {
    const data = runtime.profile.bones
    for (const [k, id] of Object.entries(data))
      if (bone.value !== '' && id >= 0 && id === +bone.value) delete data[k]
    if (bone.value === '') delete data[role.value]
    else data[role.value] = +bone.value
    runtime.rebind()
  }
  $('resetBinds').onclick = () => {
    runtime.profile.bones = {}
    runtime.profile.mappings = {}
    runtime.rebind()
    update()
  }
  return { mount, sync, update, feedback, follow }
}

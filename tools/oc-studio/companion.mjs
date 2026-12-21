// Star Taro (星芋). Original, fully local and editable GLB for trying face capture.
// Run from tools/oc-studio with node companion.mjs. Requires no reference art.
import * as T from 'three'
import { mouth, lips, features } from './stage-expression.mjs'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { writeFileSync } from 'node:fs'

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const { sin, cos, PI, sqrt, abs, pow, max, min } = Math,
  tau = 2 * PI
const { lerp, clamp } = T.MathUtils
const forVRM = process.argv.includes('--vrm')
const touring = forVRM || process.argv.includes('--motion')
const vec = (xyz) => new T.Vector3(...xyz)
const color = (c) => new T.Color(c)
const mix = (a, b, f) => color(a).lerp(color(b), clamp(f, 0, 1))
const root = new T.Scene()
root.name = 'StarTaro'
const base = new T.Bone(),
  head = new T.Bone()
base.name = 'Base'
head.name = 'Head'
head.position.y = 2.34
base.add(head)
root.add(base)
root.updateMatrixWorld()
const rig = [base, head]
function bone(name, parent, point) {
  const joint = new T.Bone()
  joint.name = name
  joint.position.copy(point).sub(rig[parent].getWorldPosition(new T.Vector3()))
  rig[parent].add(joint)
  rig.push(joint)
  return rig.length - 1
}
const fur = '#eee9ff',
  shadow = '#a098dc',
  ink = '#302348',
  rose = '#ff96ba'
const gold = '#ffcb76',
  cream = '#fff1c1',
  indigo = '#453388',
  plum = '#231c49',
  lilac = '#a595ff'
let part
function group(name, follow, keys = [], type = 'velvet') {
  part = {
    name,
    joint: Number(follow),
    type,
    keys,
    pos: [],
    rgb: [],
    tri: [],
    patches: [],
    skin: [],
    morph: keys.map(() => []),
  }
  parts.push(part)
}
const parts = []
function grid(cols, rows, sample) {
  const start = part.pos.length / 3
  if (touring) part.patches.push([start, cols, rows])
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols,
        v = j / rows
      const [point, tint] = sample(u, v, '')
      part.pos.push(...point)
      part.skin.push(part.joint)
      part.rgb.push(...color(tint).toArray())
      part.keys.forEach((key, k) => part.morph[k].push(...sample(u, v, key)[0]))
      if (i && j) {
        const d = start + j * (cols + 1) + i
        part.tri.push(d - cols - 2, d - cols - 1, d, d - cols - 2, d, d - 1)
      }
    }
  }
}
function egg(xyz, r, c, angle = 0, n = 24, m = 15) {
  grid(n, m, (u, v) => {
    const a = tau * u,
      b = PI * (v - 0.5)
    const x = r[0] * sin(a) * cos(b),
      y = r[1] * sin(b),
      z = r[2] * cos(a) * cos(b)
    return [
      [xyz[0] + x * cos(angle) - y * sin(angle), xyz[1] + x * sin(angle) + y * cos(angle), xyz[2] + z],
      typeof c === 'function' ? c(u, v) : c,
    ]
  })
}
function sweep(points, width, tint, n = 24, sides = 10) {
  const curve = new T.CatmullRomCurve3(points.map(vec))
  const frames = curve.computeFrenetFrames(n, false)
  grid(sides, n, (u, t) => {
    const i = Math.round(t * n)
    const r = typeof width === 'function' ? width(t) : width
    const p = curve.getPointAt(t)
    p.addScaledVector(frames.normals[i], r * cos(tau * u)).addScaledVector(
      frames.binormals[i],
      r * sin(tau * u),
    )
    return [p.toArray(), typeof tint === 'function' ? tint(t, u) : tint]
  })
}
function gem(x, y, z, rx, ry, rotation = 0, c = gold, n = 4) {
  grid(2 * n, 6, (u, v) => {
    const a = tau * u + rotation
    const r = sin(PI * v) * (Math.round(2 * n * u) % 2 ? 0.45 : 1)
    return [
      [x + sin(a) * rx * r, y + cos(a) * ry * r, z + 0.37 * rx * cos(PI * v)],
      mix(c, cream, v < 0.5 ? 0.4 : 0.1),
    ]
  })
}
function hoop(x, y, z, r, width, rx = 1) {
  grid(40, 10, (u, v) => {
    const q = r + width * cos(tau * v)
    return [[x + sin(tau * u) * q * rx, y + cos(tau * u) * q, z + width * sin(tau * v)], gold]
  })
}
const hy = 2.37
function section(q) {
  return pow(max(0, 1 - pow(abs(q), 2.32)), 1 / 2.32)
}
function face(x, y, offset = 0) {
  const q = (y - hy) / 1.04
  const r = section(q)
  return [x, y, offset + sqrt(max(0.0001, r * r - (x / (1.275 * (1 - 0.085 * q))) ** 2))]
}
group('雪絨', true)
grid(88, 52, (u, v) => {
  const q = sin(PI * (v - 0.5)),
    r = section(q),
    y = hy + 1.04 * q
  const x = 1.275 * (1 - 0.085 * q) * r * sin(tau * u),
    z = r * cos(tau * u)
  let c = mix('#afa1e1', fur, (q + 0.99) * 1.3)
  if (q > 0.55) c = mix(c, '#c4adff', (q - 0.55) * 1.4)
  if (z > 0) {
    const patch = ((abs(x) - 0.717) / 0.285) ** 2 + ((y - 2.03) / 0.156) ** 2
    c = mix(c, '#ff93bc', Math.exp(-patch) * 0.83)
  }
  return [[x, y, z], c]
})
// Sculpted ears with recessed inner shells and small tufts.
group('霧紫耳尖', true)
for (const side of [-1, 1]) {
  grid(48, 24, (u, t) => {
    const a = tau * u
    const r = pow(1 - t, 0.58) * (0.8 + 0.27 * sin(t * PI))
    const x = side * (0.725 + 0.38 * t) + 0.54 * r * sin(a)
    const z = 0.39 * r * cos(a) - 0.06 * t
    return [[x, 2.79 + t * 1.24, z], mix('#f4eaff', '#9b82f3', t * t)]
  })
  grid(27, 24, (u, t) => {
    const a = (u - 0.5) * 1.5
    const q = 0.17 + t * 0.72
    const r = pow(1 - q, 0.58) * (0.8 + 0.27 * sin(q * PI))
    const h = pow(sin(t * PI), 0.25) * a
    const x = side * (0.725 + 0.38 * q) + 0.54 * r * sin(h)
    return [[x, 2.79 + 1.24 * q, 0.39 * r * cos(h) - 0.06 * q + 0.009], mix('#ffb2ca', '#ac72c5', t)]
  })
  for (let i = 0; i < 3; i++) {
    const d = 0.66 + i * 0.125
    sweep(
      [
        [side * d, 3.0, 0.24],
        [side * (d + 0.11), 3.18, 0.32],
        [side * (d + 0.18), 3.3 + 0.1 * (i === 1), 0.29],
      ],
      (t) => 0.119 * (1 - t * t),
      (t) => mix('#c4acf2', fur, t),
      12,
    )
  }
  for (let i = 0; i < 2; i++) {
    sweep(
      [
        [side * 0.95, 2.24 - i * 0.15, -0.07],
        [side * 1.21, 2.15 - i * 0.17, -0.08],
        [side * (1.47 - 0.09 * i), 2.21 - i * 0.25, -0.12],
      ],
      (t) => 0.253 * (1 - pow(t, 2)),
      (t) => mix(shadow, fur, t),
      14,
      16,
    )
  }
}
group('流星瀏海', true)
for (const [s, x, t, length, y] of [
  [-1, -0.25, 0.29, 0.165, 3.65],
  [1, 0.17, 0.41, 0.155, 3.56],
  [-1, 0.011, 0.17, 0.185, 3.78],
]) {
  sweep(
    [
      [x - 0.23 * s, 3.17, 0.06],
      [x, 3.456, 0.136],
      [x + s * t, y, 0.125],
    ],
    (q) => length * pow(sin(PI * q), 0.83) * (1.28 - 0.79 * q),
    (q) => mix('#ba9cf8', '#f6edff', q),
    23,
    16,
  )
}
for (const [x, l, w, z] of [
  [-0.61, -0.26, 0.2, 0.022],
  [0.48, 0.31, 0.22, 0.023],
  [0.22, 0.27, 0.23, 0.05],
  [-0.32, -0.32, 0.225, 0.051],
  [-0.04, 0.18, 0.225, 0.098],
]) {
  grid(30, 18, (u, t) => {
    const a = tau * u,
      q = 0.6 * sin(PI * t) + 0.45 * (1 - t)
    const xx = x + l * (t - 0.35) + w * sin(a) * q
    const yy = 3.42 - t * (0.48 + (x === -0.04 ? 0.17 : 0))
    return [[xx, yy, face(xx, yy)[2] + z * (1 - t) + q * 0.117 * cos(a)], mix('#b9a0ef', fur, t)]
  })
}
group('星冠', true, [], 'gold')
gem(0, 2.951, face(0, 2.951)[2] + 0.126, 0.086, 0.121, 0, gold)
for (const d of [-1, 1]) gem(0.141 * d, 2.98, face(0.141 * d, 2.98)[2] + 0.121, 0.029, 0.045, 0, cream)
hoop(-1.09, 3.12, 0.26, 0.119, 0.022, 0.82)
gem(-1.12, 2.94, 0.32, 0.1, 0.14, 0.2, gold, 5)
for (const d of [-1, 1]) {
  gem(d * 0.816, 2.03, face(0.816, 2.03)[2] + 0.02, 0.035, 0.043, 0, cream)
  egg(face(d * 0.738, 1.99, 0.022), [0.02, 0.019, 0.012], cream, 0, 10, 6)
}

// Iris, lid, liner and specular highlights all follow one curved blink surface.
for (const s of [-1, 1]) {
  const side = s > 0 ? 'Left' : 'Right'
  const blink = 'eyeBlink' + side
  const look = (d) => 'eyeLook' + d + side
  const left = look(s > 0 ? 'Out' : 'In'),
    right = look(s > 0 ? 'In' : 'Out')
  const cx = 0.527 * s,
    cy = 2.37
  group(
    (s > 0 ? '左' : '右') + '眼 · 星河',
    true,
    touring ? [blink, left, right, look('Up'), look('Down'), 'eyeSquint' + side, 'eyeWide' + side] : [blink],
    'ink',
  )
  const eyelid = (x, y, z, k, lash = false) => {
    const y1 = cy - 0.018 - 0.068 * ((x - cx) / 0.308) ** 2
    if (k === blink) {
      y = y1 + (lash ? y : 0) * 0.97
      z += lash ? 0 : -0.008
    }
    if (k === 'eyeWide' + side) y = cy + 1.104 * (y - cy)
    if (k === 'eyeSquint' + side) y = cy + 0.67 * (y - cy) - 0.017
    return face(x, y, z)
  }
  function disk(dx, dy, rx, ry, offset, tint, n = 42, m = 6, star = false) {
    grid(n, m, (u, v, key) => {
      const a = tau * u
      const r = v * (star && Math.round(n * u) % 2 ? 0.41 : 1)
      const x =
        cx + dx + rx * r * sin(a) + (offset >= 0.03 ? (key === left ? 0.036 : key === right ? -0.036 : 0) : 0)
      const y =
        cy +
        dy +
        ry * r * cos(a) +
        (offset >= 0.03 ? (key === look('Up') ? 0.026 : key === look('Down') ? -0.022 : 0) : 0)
      const c = typeof tint === 'function' ? tint(r * cos(a), r) : tint
      return [eyelid(x, y, offset, key), c]
    })
  }
  disk(0, 0, 0.322, 0.362, 0.015, ink)
  disk(-0.004 * s, -0.017, 0.301, 0.33, 0.022, (y) => mix('#fef4ff', '#b59ecf', y + 0.1))
  disk(-0.019 * s, -0.006, 0.264, 0.321, 0.03, '#261c54')
  disk(
    -0.019 * s,
    -0.006,
    0.245,
    0.298,
    0.036,
    (y, r) => mix(mix('#887aff', '#241c55', y * 1.6 + 0.28), '#87ebf5', (-y - 0.41) * 2),
    54,
    14,
  )
  disk(-0.018 * s, 0.023, 0.169, 0.227, 0.045, (y) => mix('#6a4fd4', '#1c153f', y + 0.87))
  disk(-0.022 * s, 0.045, 0.122, 0.182, 0.052, '#201741', 32)
  disk(-0.016 * s, -0.207, 0.052, 0.053, 0.058, '#e4ffff', 8, 2, true)
  disk(-0.102, 0.139, 0.072, 0.083, 0.061, '#fff9ff', 22, 4)
  disk(0.105, 0.067, 0.031, 0.032, 0.062, '#d9caff', 16, 3)
  disk(0.123, -0.174, 0.022, 0.019, 0.061, '#e3ffff', 13, 2)
  // Smooth upper eyelid and a tiny tapered lash at the outer corner.
  grid(48, 3, (u, v, k) => {
    const a = PI * (u - 0.5),
      delta = (v - 0.5) * (0.024 + 0.037 * cos(a))
    const x = cx + (0.314 + delta) * sin(a)
    const y = k === blink ? delta : cy + (0.35 + delta) * cos(a)
    return [eyelid(x, y, 0.075, k, true), ink]
  })
  for (const j of [0, 1]) {
    grid(9, 2, (u, v, k) => {
      const x = cx + s * (0.268 + 0.153 * u - 0.031 * j)
      const d = (v - 0.5) * 0.059 * (1 - u)
      const y = k === blink ? 0.044 * u + 0.042 * j + d : cy + 0.133 + 0.085 * u + 0.081 * j + d
      return [eyelid(x, y, 0.071, k, true), ink]
    })
  }
}
group(
  '眉毛',
  true,
  touring
    ? ['browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'browDownLeft', 'browDownRight']
    : ['browUp', 'browDown'],
  'ink',
)
for (const s of [-1, 1]) {
  grid(30, 4, (u, v, k) => {
    const x = s * (0.365 + 0.311 * u)
    const half = s > 0 ? 'Left' : 'Right'
    const y =
      2.819 +
      sin(PI * u) * 0.041 +
      (v - 0.5) * 0.046 * pow(sin(PI * u), 0.4) +
      (k === 'browUp'
        ? 0.083
        : k === 'browDown'
          ? -0.098 * (1 - u)
          : k === 'browInnerUp'
            ? 0.079 * (1 - 0.78 * u)
            : k === 'browOuterUp' + half
              ? 0.083 * (0.32 + 0.68 * u)
              : k === 'browDown' + half
                ? -0.092 * (1 - 0.74 * u)
                : 0)
    return [face(x, y, 0.019), '#665182']
  })
}
group('鼻尖', true, [], 'ink')
egg(face(0, 2.235, 0.022), [0.057, 0.038, 0.036], ink, 0, 16, 10)
egg(face(-0.017, 2.246, 0.054), [0.015, 0.009, 0.006], '#ffdfdf', 0, 12, 6)
group('嘴型', true, touring ? lips : ['jawOpen', 'mouthSmile', 'mouthFrown', 'mouthPucker'], 'ink')
function lip(t, v, k) {
  if (touring) return mouth(t, v, k)
  const smile = k === 'mouthSmile' ? 1 : 0,
    round = k === 'mouthPucker' ? 1 : 0,
    open = k === 'jawOpen' ? 1 : 0,
    sad = k === 'mouthFrown' ? 1 : 0
  const x = t * (0.146 + 0.046 * smile - 0.069 * round)
  const y = 2.15 - 0.032 * sin(abs(t) * PI) + 0.059 * t * t * smile - 0.08 * sad * t * t
  const h = sqrt(max(0, 1 - t * t))
  return [x, y - v * h * (0.004 + 0.235 * open + 0.054 * smile + 0.055 * round)]
}
for (const [layer, c, xrange, start] of [
  [0, ink, 1, 0],
  [1, '#a53c69', 0.89, 0.12],
  [2, '#ff82a2', 0.79, 0.51],
]) {
  grid(48, 6, (u, v, k) => {
    const t = (u * 2 - 1) * xrange
    const w = layer === 2 ? start + 0.29 * (t / xrange) ** 2 : start
    const [x, y] = lip(t, lerp(w, layer ? 0.916 : 1, v), k)
    if (layer === 2 && k === 'tongueOut')
      return [face(x, y - 0.028 * v * Math.cos(Math.PI * t * 0.5), 0.068), c]
    return [face(x, y, 0.018 + 0.006 * layer), c]
  })
}
for (const pos of [0, 1]) {
  grid(40, 3, (u, v, k) => {
    const [x, y] = lip(2 * u - 1, pos, k)
    return [face(x, y + (v - 0.5) * 0.029, 0.04), ink]
  })
}

// Tail and paw pads use their own geometry, so the back and side views work too.
group('彗星尾巴', false)
sweep(
  [
    [0.14, 0.54, -0.31],
    [0.78, 0.38, -0.4],
    [1.28, 0.53, -0.36],
    [1.58, 0.94, -0.32],
    [1.64, 1.33, -0.24],
    [1.56, 1.63, -0.14],
  ],
  (t) => 0.18 * (1 - t) + 0.348 * pow(sin(PI * t), 0.74),
  (t, u) => mix(mix('#6450ba', '#ac90ff', t), '#fffbff', (t - 0.65 - 0.029 * sin(4 * tau * u)) * 9),
  49,
  32,
)
group('雲朵手腳', false)
egg([0, 0.815, -0.05], [0.72, 0.743, 0.605], (u, v) => mix(shadow, fur, v + 0.27), 0, 42, 24)
for (const s of touring ? [] : [-1, 1]) {
  egg([0.393 * s, 0.242, 0.215], [0.291, 0.253, 0.35], (u, v) => mix('#9a88cc', fur, v + 0.26), 0.12 * s)
  for (const i of [-1, 0, 1])
    egg(
      [0.404 * s + 0.119 * i, 0.191 - 0.025 * i * i, 0.477 - 0.032 * i * i],
      [0.099, 0.113, 0.092],
      fur,
      0,
      14,
      9,
    )
}
group('月光斗篷', false)
function coat(a, t) {
  const theta = a * tau
  const wave = 0.034 * sin(8 * theta)
  const r = 0.79 + 0.1 * (1 - t) - 0.29 * t * t + wave * (1 - t)
  const y =
    0.492 + 0.982 * t + 0.193 * pow(max(0, cos(theta)), 4) * (1 - t) + 0.041 * cos(theta * 8) * (1 - t)
  return [r * sin(theta), y, r * 0.823 * cos(theta) - 0.087]
}
grid(96, 20, (u, v) => {
  let c = mix(plum, indigo, v ** 0.5)
  c = mix(c, '#9784f7', 0.24 * cos(8 * tau * u))
  if (v < 0.049 || v > 0.91) c = gold
  else if (v < 0.112) c = lilac
  return [coat(u, v), c]
})
// The interior hem closes the garment.
grid(96, 3, (u, t) => {
  const [x, y, z] = coat(u, 0)
  return [[x * t, y, -0.087 + (z + 0.087) * t], plum]
})
for (let i = 0; i < 8; i++) {
  const a = (tau * i) / 8
  const [x, y, z] = coat(i / 8, 0.23)
  const size = i % 2 ? 0.031 : 0.045
  gem(x + 0.021 * sin(a), y, z + 0.036 * cos(a), size, size * 1.6, a, gold)
}
// Plush sleeves and articulated mitts. Rounded phalanges overlap at their
// pivots so each digit can close all the way without opening a seam.
function plush(from, to, r, end, tint, n = 14, steps = 10) {
  const axis = to.clone().sub(from).normalize()
  const x = axis
    .clone()
    .cross(vec([0, 0, 1]))
    .normalize()
  const z = x.clone().cross(axis).normalize()
  grid(n, steps, (u, t) => {
    const center = from.clone().lerp(to, t)
    const radius = lerp(r, end, t)
    const phi = clamp((t - 0.28) / 0.44, 0, 1)
    const b = ((t < 0.28 ? t / 0.28 - 1 : t > 0.72 ? (t - 0.72) / 0.28 : 0) * PI) / 2
    center
      .copy(from)
      .lerp(to, phi)
      .addScaledVector(axis, sin(b) * radius * 0.94)
    center
      .addScaledVector(x, radius * cos(b) * sin(u * tau))
      .addScaledVector(z, radius * cos(b) * cos(u * tau))
    return [center.toArray(), tint(t, u)]
  })
}
const pink = '#ffaccb'
for (const d of [-1, 1]) {
  const prefix = d === 1 ? 'left' : 'right'
  const label = d === 1 ? '左' : '右'
  const shoulder = vec([d * 0.69, touring ? 1.425 : 1.115, 0.22]),
    elbow = vec([d * 1.106, touring ? 0.827 : 0.695, 0.38]),
    wrist = vec([d * 1.303, touring ? 1.23 : 0.965, 0.86])
  if (forVRM) {
    shoulder.z = 0
    elbow.copy(shoulder).add(vec([d * 0.723, 0, 0]))
    wrist.copy(elbow).add(vec([d * 0.657, 0, 0]))
  }
  const upper = bone(prefix + 'UpperArm', 0, shoulder)
  const lower = bone(prefix + 'LowerArm', upper, elbow)
  const hand = bone(prefix + 'Hand', lower, wrist)
  group(label + '袖 · 星塵', upper)
  plush(
    shoulder,
    elbow,
    0.238,
    0.186,
    (t, u) => mix(indigo, '#927fea', 0.16 + 0.38 * t + 0.06 * cos(8 * tau * u)),
    32,
    18,
  )
  part.joint = lower
  plush(
    elbow,
    wrist,
    0.18,
    0.135,
    (t, u) => mix('#544198', '#947fee', 0.26 + 0.43 * t + 0.1 * cos(6 * tau * u)),
    30,
    16,
  )
  const edge = (a) => elbow.clone().lerp(wrist, a)
  plush(edge(0.68), edge(0.75), 0.171, 0.164, (t) => mix(gold, cream, 0.65 * t), 28, 12)
  plush(edge(0.76), edge(0.91), 0.167, 0.162, (t) => mix('#8874da', '#d6cafe', t), 28, 12)
  group(label + '手 · 棉花糖', hand)
  const local = (x, y, z) => wrist.clone().add(vec([x * d, y, z]))
  egg(
    local(0, 0.14, 0).toArray(),
    [0.211, 0.199, 0.13],
    (u, t) => mix('#afa1db', fur, clamp(t + 0.19, 0, 1)),
    0,
    32,
    18,
  )
  const fingers = ['Thumb', 'Index', 'Middle', 'Ring', 'Little']
  const pads = []
  for (let i = 0; i < 5; i++) {
    const j = i - 1
    const x = [-0.151, -0.05, 0.049, 0.144][j]
    const len = [0.237, 0.257, 0.23, 0.179][j]
    const y = [0.256, 0.272, 0.266, 0.24][j]
    const paths = forVRM
      ? [0, 0.44, 0.76, 1].map((t) =>
          i === 0 ? local(-0.106 - t * 0.196, 0.073 + t * 0.196, 0) : local(x, y + t * len, 0),
        )
      : i === 0
        ? [
            local(-0.126, 0.079, 0.046),
            local(-0.207, 0.123, 0.072),
            local(-0.267, 0.185, 0.086),
            local(-0.304, 0.245, 0.102),
          ]
        : [0, 0.44, 0.76, 1].map((t) => local(x + t * x * 0.23, y + t * len, 0.018 + t * 0.015))
    const suffix = i === 0 ? ['Metacarpal', 'Proximal', 'Distal'] : ['Proximal', 'Intermediate', 'Distal']
    let parent = hand
    const width = [0.067, 0.06, 0.061, 0.058, 0.054][i]
    for (let k = 0; k < 3; k++) {
      parent = bone(prefix + fingers[i] + suffix[k], parent, paths[k])
      part.joint = parent
      plush(
        paths[k],
        paths[k + 1],
        width * (1 - k * 0.06),
        width * (0.94 - k * 0.055),
        (t, u) => mix('#c7b8ea', fur, 0.72 + 0.21 * t - 0.08 * cos(tau * u)),
        14,
        10,
      )
    }
    pads.push([parent, paths[3], width])
  }
  group(label + '手 · 櫻花肉球', hand)
  egg(local(0, 0.139, 0.116).toArray(), [0.115, 0.086, 0.023], pink, 0, 24, 12)
  for (const sign of [-1, 1])
    egg(local(0.053 * sign, 0.182, 0.111).toArray(), [0.059, 0.065, 0.022], pink, 0, 16, 10)
  for (const [joint, tip, radius] of pads) {
    part.joint = joint
    egg(
      tip
        .clone()
        .add(vec([0, -0.008, radius * 0.8]))
        .toArray(),
      [radius * 0.61, radius * 0.73, radius * 0.22],
      pink,
      0,
      14,
      8,
    )
  }
}
group('絨緞領結', false)
egg([0, 1.359, -0.02], [0.848, 0.219, 0.761], (u, v) => mix('#5a3c9c', '#ba94fa', v), 0, 47, 18)
for (const d of [-1, 1]) {
  grid(28, 20, (u, q) => {
    const a = tau * u
    const r = pow(sin(PI * q), 0.4) * (0.115 + 0.181 * q)
    const x = d * (0.059 + q * 0.417)
    const y = 1.217 + q * 0.069 + r * cos(a)
    return [
      [x, y, 0.735 + r * 0.52 * sin(a) - 0.063 * q],
      mix('#55328b', '#c9a1ff', 0.64 * sin(a) + 0.18 * cos(3 * a) + 0.13),
    ]
  })
  grid(14, 12, (u, q) => {
    const x = d * (0.12 + q * 0.171 + 0.086 * (2 * u - 1) * (1 + 0.35 * q))
    return [
      [
        x,
        1.236 - 0.517 * q + 0.08 * (1 - abs(2 * u - 1)) * q,
        0.712 + 0.022 * sin(tau * u) + 0.027 * sin(q * PI),
      ],
      q < 0.91 ? mix('#5e42b1', '#ae8bfe', sin(u * PI)) : gold,
    ]
  })
}
group('星芒胸針', false, [], 'gold')
egg([0, 1.209, 0.834], [0.161, 0.163, 0.077], gold)
egg([0, 1.209, 0.873], [0.134, 0.137, 0.067], '#624eda')
gem(0, 1.212, 0.969, 0.109, 0.129, 0, cream)
gem(0, 0.927, 0.823, 0.058, 0.1, 0, gold)
for (let i = 0; i < 3; i++) egg([0, 1.019 - i * 0.054, 0.803], [0.016, 0.016, 0.016], gold, 0, 12, 8)

if (touring) {
  features(parts)
  const { addBody } = await import('./motion-companion.mjs')
  addBody({ root, rig, parts, group, bone, plush, egg, grid, sweep, gem, vec, mix, forVRM })
}
const vrm = forVRM ? await import('./vrm-companion.mjs') : null
vrm?.prepareVRM(root, rig, parts)
root.updateMatrixWorld(true)
const skeleton = new T.Skeleton(rig)
for (const data of parts) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(data.pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(data.rgb, 3))
  g.setIndex(data.tri)
  g.computeVertexNormals()
  // Parametric patches meet at a duplicated seam or a pole. Smooth across
  // identical points while keeping separate islands for the morph attributes.
  const normal = g.attributes.normal,
    position = g.attributes.position
  const shared = new Map(),
    vertices = []
  for (let i = 0; i < normal.count; i++) {
    const hash = new T.Vector3().fromBufferAttribute(position, i).multiplyScalar(1e5).round().toArray().join()
    if (!shared.has(hash)) shared.set(hash, new T.Vector3())
    const sum = shared.get(hash)
    sum.add(new T.Vector3().fromBufferAttribute(normal, i))
    vertices.push(sum)
  }
  for (const n of shared.values()) {
    if (n.lengthSq() < 1e-12) n.set(0, 1, 0)
    else n.normalize()
  }
  vertices.forEach(({ x, y, z }, i) => normal.setXYZ(i, x, y, z))
  // A fully weighted rigid attachment keeps shapes stable while turning.
  const n = data.pos.length / 3,
    joints = new Uint16Array(n * 4),
    weights = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const skin = data.skin[i]
    if (Array.isArray(skin)) {
      joints[4 * i] = skin[0]
      joints[4 * i + 1] = skin[1]
      weights[4 * i] = 1 - skin[2]
      weights[4 * i + 1] = skin[2]
    } else {
      joints[4 * i] = skin
      weights[4 * i] = 1
    }
  }
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4))
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  if (data.keys.length) {
    g.morphAttributes.position = data.morph.map((array, i) => {
      const attr = new T.Float32BufferAttribute(array, 3)
      attr.name = data.keys[i]
      return attr
    })
  }
  const opt = { vertexColors: true, side: T.DoubleSide }
  const m =
    data.type === 'ink'
      ? new T.MeshBasicMaterial(opt)
      : new T.MeshStandardMaterial({
          ...opt,
          metalness: data.type === 'gold' ? 0.37 : 0,
          roughness: data.type === 'gold' ? 0.31 : 0.71,
        })
  const mesh = new T.SkinnedMesh(g, m)
  if (touring) mesh.userData.ocTourPatches = data.patches
  mesh.name = data.name
  root.add(mesh)
  mesh.bind(skeleton)
}
const output = await new GLTFExporter().parseAsync(root, { binary: true, trs: true })
const file = forVRM ? 'star-taro.vrm' : touring ? 'star-motion.glb' : 'star.glb'
const destination =
  process.argv.slice(2).find((arg) => !arg.startsWith('--')) || '../../oc-studio/art/' + file
writeFileSync(destination, forVRM ? vrm.packVRM(output, parts) : new Uint8Array(output))
console.log(
  'Star Taro',
  output.byteLength,
  'bytes',
  parts.reduce((sum, p) => sum + p.tri.length / 3, 0),
  'triangles',
)

// Expression design for the touring mascot. Every target is a real mesh
// deformation relative to the rest pose. Actor left is positive model X.
import { native } from '../../oc-studio/face-rig.js'
export const lips = native.filter((k) => /^(jaw|mouth|tongue)/.test(k))
const clamp = (n) => Math.max(0, Math.min(1, n))
const side = (k) => (k.endsWith('Left') ? 1 : -1)
export function mouth(t, v, key) {
  const abs = Math.abs(t),
    h = Math.sqrt(Math.max(0, 1 - t * t))
  const w = clamp(0.5 + side(key) * t * 1.8)
  let x = t * 0.146,
    y = 2.15 - 0.032 * Math.sin(abs * Math.PI) - v * h * 0.004
  const base = key.replace(/Left$|Right$/, '')
  switch (base) {
    case 'jawOpen':
      y -= v * h * 0.221
      break
    case 'jawForward':
      x *= 1.08
      y -= 0.013
      break
    case 'jaw':
      x += side(key) * (0.021 + 0.016 * v * h)
      break
    case 'mouth':
      x += side(key) * 0.064
      break
    case 'mouthSmile':
      x += t * w * 0.046
      y += w * (0.059 * t * t - 0.051 * v * h)
      break
    case 'mouthFrown':
      y -= 0.077 * t * t * w
      break
    case 'mouthPucker':
      x *= 0.55
      y -= 0.055 * v * h
      break
    case 'mouthFunnel':
      x *= 0.78
      y -= 0.081 * v * h
      break
    case 'mouthClose':
      y += h * 0.013 * (0.5 - v)
      x *= 0.95
      break
    case 'mouthDimple':
      x += w * t * 0.026
      y += 0.021 * w * abs
      break
    case 'mouthLowerDown':
      y -= w * h * 0.049 * v
      break
    case 'mouthUpperUp':
      y += w * h * 0.042 * (1 - v)
      break
    case 'mouthStretch':
      x += 0.071 * t * w
      break
    case 'mouthPress':
      y -= 0.017 * w * abs
      x *= 1 - w * 0.08
      break
    case 'mouthRollLower':
      y += v * h * 0.006 - 0.008
      x *= 0.96
      break
    case 'mouthRollUpper':
      y -= (1 - v) * h * 0.006
      x *= 0.95
      break
    case 'mouthShrugLower':
      y += 0.031 * h
      break
    case 'mouthShrugUpper':
      y += 0.035 * h * (1 - v * 0.4)
      break
    case 'tongueOut':
      y -= 0.095 * v * h
      x *= 1.06
      break
  }
  return [x, y]
}
export function features(parts) {
  const morph = (label, keys, deform) => {
    const p = parts.find((item) => item.name === label)
    p.keys = keys
    p.morph = keys.map((key) => {
      const a = p.pos.slice()
      for (let i = 0; i < a.length; i += 3) {
        const [x, y, z] = deform(a[i], a[i + 1], a[i + 2], key)
        a[i] = x
        a[i + 1] = y
        a[i + 2] = z
      }
      return a
    })
  }
  morph('鼻尖', ['noseSneerLeft', 'noseSneerRight'], (x, y, z, k) => {
    const a = side(k),
      w = clamp(0.5 + x * a * 9)
    return [x + a * 0.009 * w, y + 0.034 * w, z + 0.005 * w]
  })
  morph('雪絨', ['cheekPuff', 'cheekSquintLeft', 'cheekSquintRight'], (x, y, z, k) => {
    const puff = k === 'cheekPuff'
    const w = clamp(z * 3) * Math.exp(-(((Math.abs(x) - 0.97) / 0.265) ** 2 + ((y - 1.965) / 0.157) ** 2))
    if (!puff && x * side(k) < 0) return [x, y, z]
    return [
      x * (1 + (puff ? 0.071 : 0.019) * w),
      y + (puff ? -0.012 : 0.047) * w,
      z + w * (puff ? 0.026 : 0.008),
    ]
  })
}

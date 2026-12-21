import type { VRMExpression, VRMExpressionManager, VRMExpressionMorphTargetBind } from '@pixiv/three-vrm'
import { recognize, native } from '../../../oc-studio/face-rig.js'

type Group = { name: string; expression?: VRMExpression; alternatives?: number[] }
type Binding = { weights: number[]; index: number; inputs: number[] }

// VRM presets and ARKit-compatible custom expressions may write to the
// very same primitive + morph slot. Prefer the precise channels on automatic
// binding. Leave the presets available for hotkeys and explicit mappings.
export function configureExpressions(manager: VRMExpressionManager | undefined, shapes: Group[]) {
  if (!manager) return
  const targets = new Map<string, Binding>()
  const source = shapes.map((s) => recognize(s.name))
  const single = source.map((k) => k && native.includes(k))
  for (const [i, s] of shapes.entries()) {
    if (!s.expression) continue
    const k = source[i] || ''
    const names = /^eyeBlink/.test(k)
      ? manager.blinkExpressionNames
      : /^eyeLook/.test(k)
        ? manager.lookAtExpressionNames
        : /^(?:jaw|mouth)/.test(k)
          ? manager.mouthExpressionNames
          : undefined
    if (names && !names.includes(s.name)) names.push(s.name)
    for (const binding of s.expression.binds) {
      if (!('primitives' in binding)) continue
      const b = binding as VRMExpressionMorphTargetBind
      if (!b.weight) continue
      for (const primitive of b.primitives) {
        const weights = primitive.morphTargetInfluences
        if (!weights || weights.length <= b.index) continue
        const id = primitive.uuid + ':' + b.index
        if (!targets.has(id)) targets.set(id, { weights, index: b.index, inputs: [] })
        targets.get(id)!.inputs.push(i)
      }
    }
  }
  const shared = [...targets.values()].filter((group) => group.inputs.length >= 2)
  for (const { inputs } of shared) {
    const nativeIds = inputs.filter((i) => single[i])
    for (const index of inputs) {
      const s = shapes[index]
      const preferred = nativeIds.filter(
        (i) =>
          !single[index] ||
          (i !== index &&
            source[i] === source[index] &&
            shapes[i].name === source[i] &&
            s.name !== source[index]),
      )
      if (preferred.length) s.alternatives = [...new Set([...(s.alternatives || []), ...preferred])]
    }
  }
  // three-vrm has already applied its binary and override rules at this point.
  // Clamp only slots with overlapping morph binds, never unrelated GLB channels.
  return () => {
    for (const { weights, index } of shared) weights[index] = Math.max(0, Math.min(1, weights[index]))
  }
}

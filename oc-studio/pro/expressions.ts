import { directions, limit, norm, vowels, type Options, type Values } from './types.ts'

export function directionSums(v: Values) {
  const avg = (k: string) => ((v[k + 'Left'] || 0) + (v[k + 'Right'] || 0)) / 2
  v.blink = avg('eyeBlink')
  v.smile = avg('mouthSmile')
  v.frown = avg('mouthFrown')
  v.surprise = avg('eyeWide')
  v.browUp = Math.max(v.browInnerUp || 0, avg('browOuterUp'))
  v.browDown = avg('browDown') * (1 - 0.68 * v.smile)
  const active = 1 - v.blink
  v.lookUp = avg('eyeLookUp') * active
  v.lookDown = avg('eyeLookDown') * active
  v.lookLeft = ((v.eyeLookOutLeft || 0) + (v.eyeLookInRight || 0)) * 0.5 * active
  v.lookRight = ((v.eyeLookInLeft || 0) + (v.eyeLookOutRight || 0)) * 0.5 * active
  v.gazeX = norm(v.lookLeft - v.lookRight)
  v.gazeY = norm(v.lookUp - v.lookDown)
  for (const side of directions) {
    v['gaze' + side + 'X'] = norm(
      (v['eyeLookOut' + side] - v['eyeLookIn' + side]) * (side === 'Left' ? 1 : -1),
    )
    v['gaze' + side + 'Y'] = norm(v['eyeLookUp' + side] - v['eyeLookDown' + side])
  }
  const open = limit(v.jawOpen * 1.64) * (1 - (v.mouthClose || 0))
  const round = limit(Math.max(v.mouthFunnel || 0, v.mouthPucker || 0))
  const spread = Math.max(avg('mouthStretch'), 0.65 * v.smile)
  v.oh = open * round
  v.ou = (1 - open) * round
  v.aa = open * (1 - round) * (1 - spread)
  v.ih = spread * (1 - round) * (1 - open) * limit(open * 3)
  v.ee = spread * (1 - round) * open
  return v
}
const voiceKeys = [
  ...vowels,
  'jawOpen',
  'mouthClose',
  'mouthPucker',
  'mouthFunnel',
  'mouthStretchLeft',
  'mouthStretchRight',
]
export class ExpressionMixer {
  options: Options
  constructor(options: Options) {
    this.options = options
  }
  mix(mapped: Values, voice?: Values, hasFace = true): Values {
    const v = { ...mapped }
    const { smileEyes, lidFollow, gaze, priority } = this.options
    if (voice && (!hasFace || priority !== 'face')) {
      const amount = hasFace && priority === 'mix' ? 0.62 : 1
      for (const k of voiceKeys) {
        const y = limit((voice[k] || 0) * this.options.voice)
        v[k] = limit((v[k] || 0) * (1 - amount) + y * amount)
      }
    }
    // Keep eyelids and opposing mouth/eye targets within a shared envelope.
    let total = 0
    for (const k of vowels) total += v[k] || 0
    if (total > 1) for (const k of vowels) v[k] /= total
    v.jawOpen = limit(v.jawOpen) * (1 - limit(v.mouthClose || 0))
    const round = Math.max(v.mouthPucker || 0, v.mouthFunnel || 0)
    for (const side of directions) {
      const key = (s: string) => s + side
      const smile = key('mouthSmile'),
        frown = key('mouthFrown'),
        blink = key('eyeBlink')
      const delta = (v[smile] || 0) - (v[frown] || 0)
      v[smile] = limit(delta) * (1 - 0.78 * round)
      v[frown] = limit(-delta)
      v[key('eyeWide')] = limit(v[key('eyeWide')]) * (1 - limit(v[blink]))
      const link = smileEyes * v[smile] + lidFollow * limit(v[key('eyeLookDown')])
      v[blink] = limit(v[blink] + (1 - v[blink]) * link)
      v[key('eyeSquint')] = limit(v[key('eyeSquint')] + v[smile] * smileEyes) * (1 - v[blink])
      const open = 1 - v[blink]
      for (const axis of ['X', 'Y']) {
        const k = 'gaze' + side + axis
        v[k] = norm(v[k] * gaze) * open
      }
      for (const d of ['In', 'Out', 'Up', 'Down']) {
        const k = 'eyeLook' + d + side
        v[k] = limit(v[k] * gaze) * open
      }
      const depress = key('browDown')
      v[depress] = limit(v[depress]) * (1 - limit(v[key('browOuterUp')]))
    }
    v.blink = limit(v.blink + (1 - v.blink) * (smileEyes * v.smile + lidFollow * v.lookDown))
    const diff = v.smile - v.frown
    v.smile = limit(diff) * (1 - 0.78 * round)
    v.frown = limit(-diff)
    for (const [a, b] of [
      ['lookLeft', 'lookRight'],
      ['lookUp', 'lookDown'],
    ]) {
      const dir = norm((v[a] - v[b]) * gaze)
      v[a] = limit(dir)
      v[b] = limit(-dir)
    }
    return v
  }
}

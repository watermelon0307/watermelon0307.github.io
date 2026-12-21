import { bounds, limit, safe, vectors, type ChannelRule, type Values } from './types.ts'

// Input and output units stay human-readable (degrees, cm or a 0..1 weight).
// Signed controls preserve a real zero under a symmetric response curve.
export function channelLimit(key: string) {
  const i = vectors.findIndex((s) => s === key)
  return i < 0 ? 1 : bounds[i]
}
export function signed(key: string) {
  return vectors.some((s) => s === key) || key.startsWith('gaze')
}
export function defaultRule(key: string): ChannelRule {
  const high = channelLimit(key),
    low = signed(key) ? -high : 0
  return {
    low,
    high,
    from: low,
    to: high,
    invert: false,
    sensitivity: 1,
    smoothing: 0,
    dead: 0,
    offset: 0,
    threshold: 0,
    curve: 1,
  }
}
export function cleanRule(key: string, data: Partial<ChannelRule>): ChannelRule {
  const defaults = defaultRule(key),
    positive = defaults.high
  const rule = { ...defaults }
  for (const k of [
    'low',
    'high',
    'from',
    'to',
    'sensitivity',
    'smoothing',
    'dead',
    'offset',
    'threshold',
    'curve',
  ] as const)
    if (safe(data[k])) rule[k] = data[k]
  rule.low = limit(rule.low, defaults.low, positive - 0.001)
  rule.high = limit(rule.high, rule.low + 0.001, positive)
  rule.from = limit(rule.from, defaults.low, positive)
  rule.to = limit(rule.to, defaults.low, positive)
  rule.invert = data.invert === true
  rule.sensitivity = limit(rule.sensitivity, 0, 3)
  rule.smoothing = limit(rule.smoothing, 0, 1)
  rule.dead = limit(rule.dead, 0, 0.94)
  rule.offset = limit(rule.offset, -positive, positive)
  rule.threshold = limit(rule.threshold)
  rule.curve = limit(rule.curve, 0.2, 4)
  return rule
}
export function response(key: string, n: number, r: ChannelRule) {
  const cap = channelLimit(key)
  const bi = signed(key)
  let x = limit((n - r.low) / Math.max(0.001, r.high - r.low))
  if (bi) x = 2 * x - 1
  const abs = Math.abs(x)
  let v = abs < r.threshold ? 0 : limit(((abs - r.dead) / (1 - r.dead)) * r.sensitivity) ** r.curve
  if (bi) v = 0.5 + 0.5 * Math.sign(x) * v
  if (r.invert) v = 1 - v
  return limit(r.from + (r.to - r.from) * v + r.offset, bi ? -cap : 0, cap)
}

export class ParameterMapper {
  rules: Record<string, ChannelRule>
  private state = new Map<string, { v: number; t: number }>()
  last: Values = {}
  outputs: Values = {}
  constructor(rules: Record<string, ChannelRule> = {}) {
    this.rules = rules
  }
  rule(key: string) {
    return this.rules[key] ?? defaultRule(key)
  }
  set(key: string, rule?: ChannelRule) {
    if (rule) this.rules[key] = cleanRule(key, rule)
    else delete this.rules[key]
    this.state.delete(key)
  }
  reset() {
    this.state.clear()
    this.last = {}
    this.outputs = {}
  }
  map(raw: Values, time: number, manual = false, derive?: (v: Values) => void): Values {
    const out: Values = { ...raw }
    const before = { ...raw }
    const run = (key: string, rule: ChannelRule) => {
      const target = response(key, out[key], rule)
      const prev = this.state.get(key)
      const dt = prev ? time - prev.t : 0
      const alpha =
        prev && !manual && dt >= 0 && dt < 400 && rule.smoothing > 0
          ? 1 - Math.exp(-dt / (2 + rule.smoothing ** 2 * 170))
          : 1
      out[key] = prev ? prev.v + (target - prev.v) * alpha : target
      if (!manual) this.state.set(key, { v: out[key], t: time })
    }
    const configured = Object.entries(this.rules)
    for (const [key, rule] of configured) if (Object.hasOwn(raw, key)) run(key, rule)
    if (derive) {
      derive(out)
      for (const [key, value] of Object.entries(out)) if (!Object.hasOwn(raw, key)) before[key] = value
      for (const [key, rule] of configured)
        if (!Object.hasOwn(raw, key) && Object.hasOwn(out, key)) run(key, rule)
    }
    this.last = before
    this.outputs = out
    return out
  }
}

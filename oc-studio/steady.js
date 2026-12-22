// A time-based One Euro filter. Estimate speed from the unfiltered signal.
// Raising the cutoff while moving avoids applying the same lag to fast blinks
// or turns as to a resting limb. Each independent vector has its own clock.
const gain = (dt, hz) => 1 / (1 + 1 / (2 * Math.PI * dt * hz))

export function stabilizer() {
  const records = new Map()
  function vector(key, input, now, stability, sensitivity = 1) {
    const s = Math.min(1, Math.max(0, stability))
    const old = records.get(key)
    const gap = old ? now - old.time : 0
    if (!old || gap > 350 || gap < 0 || old.value.length !== input.length || !s) {
      records.set(key, { raw: input.slice(), value: input.slice(), velocity: input.map(() => 0), time: now })
      return input.slice()
    }
    if (gap === 0) return old.value.slice()
    const dt = Math.max(0.001, gap * 0.001)
    const alpha = gain(dt, 2.2)
    let speed2 = 0
    for (let i = 0; i < input.length; i++) {
      const v = (input[i] - old.raw[i]) / dt
      old.velocity[i] += alpha * (v - old.velocity[i])
      speed2 += old.velocity[i] ** 2
      old.raw[i] = input[i]
    }
    const speed = Math.sqrt(speed2) * sensitivity
    const cutoff = 0.55 + 4.8 * (1 - s) ** 2 + (3.8 - 1.65 * s) * Math.max(0, speed - 0.05)
    const k = 1 - Math.min(1, 2 * s) * (1 - gain(dt, cutoff))
    old.value = old.value.map((x, i) => x + k * (input[i] - x))
    old.time = now
    return old.value.slice()
  }
  return { vector, clear: () => records.clear() }
}

export function median(values) {
  const v = values.slice().sort((a, b) => a - b)
  const i = Math.floor(v.length / 2)
  return (v[i] + v[v.length - i - 1]) / 2
}

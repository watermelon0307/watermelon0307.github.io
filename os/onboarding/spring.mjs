// Unit-mass damped harmonic oscillator. Normalising at release time makes
// the final frame exact, even when a frame is missed or the tab was hidden.
// Velocity is in displacement units per transition, independent of FPS.
export function spring(t, v = 0, damping = 0.87, frequency = 8.6) {
  if (t <= 0) return 0
  if (t >= 1) return 1
  const decay = damping * frequency
  const angular = frequency * Math.sqrt(1 - damping ** 2)
  const sample = (at) =>
    1 - Math.exp(-decay * at) * (Math.cos(angular * at) + ((decay - v) / angular) * Math.sin(angular * at))
  return sample(t) / sample(1)
}

export function easing(v = 0, damping = 0.87) {
  const fallback = 'cubic-bezier(.21,.93,.29,1)'
  if (!globalThis.CSS?.supports('animation-timing-function', 'linear(0,1)')) return fallback
  return (
    'linear(' + Array.from({ length: 49 }, (_, i) => +spring(i / 48, v, damping).toFixed(5)).join(',') + ')'
  )
}
export const settleEase = easing()
export const activeEase = easing(0, 0.78)

// A stage costume for the motion demo. The original mascot keeps its compact
// sitting silhouette. The standing version has independently skinned legs,
// a weighted coat, articulated torso and a separate gaze rig.
export function addBody({ root, rig, parts, group, bone, plush, egg, grid, sweep, gem, vec, mix, forVRM }) {
  const { sin, cos, PI } = Math,
    tau = 2 * PI
  const gold = '#ffca75',
    pearl = '#fcf7ff',
    violet = '#7a64ea',
    berry = '#533392',
    ink = '#251a58'
  const hips = bone('hips', 0, vec([0, 0.6, 0]))
  const spine = bone('spine', hips, vec([0, 0.85, 0]))
  const chest = bone('chest', spine, vec([0, 1.23, 0]))
  const neck = bone('neck', chest, vec([0, 1.82, 0]))
  rig[1].position.y = 2.65
  root.updateMatrixWorld(true)
  rig[neck].attach(rig[1])
  for (const b of rig.filter((b) => b.name.endsWith('UpperArm'))) rig[chest].attach(b)
  root.name = 'StarTaroTour'
  for (const p of parts) {
    if (p.joint === 1) {
      for (const a of [p.pos, ...p.morph]) {
        for (let i = 0; i < a.length; i += 3) {
          a[i] *= 0.836
          a[i + 1] = (a[i + 1] - 2.34) * 0.836 + 2.65
          a[i + 2] *= 0.836
        }
      }
      continue
    }
    if (p.joint !== 0) continue
    if (p.name === '彗星尾巴') {
      p.skin.fill(hips)
      for (let i = 0; i < p.pos.length; i += 3) {
        p.pos[i] *= 0.95
        p.pos[i + 1] = (p.pos[i + 1] - 0.55) * 0.82 + 0.26
        p.pos[i + 2] -= 0.17
      }
      continue
    }
    const chestItem = ['星芒胸針', '絨緞領結'].includes(p.name)
    for (let k = 0; k < p.skin.length; k++) {
      const j = 3 * k
      const y = p.pos[j + 1]
      p.pos[j + 1] = 0.5 + (y - 0.5) * 1.36
      if (p.name === '雲朵手腳') {
        p.pos[j + 1] += 0.12
        p.pos[j] *= 0.91
      }
      const f = Math.min(1, Math.max(0, (y - 0.54) / 0.6))
      p.skin[k] = chestItem || f === 1 ? chest : f === 0 ? hips : [hips, chest, f * f * (3 - 2 * f)]
    }
  }
  for (const [name, id, parent, p] of [
    ['流星瀏海', 'HairFringe', 1, [0, 3.46, 0.05]],
    ['絨緞領結', 'Ribbon', chest, [0, 1.49, 0.43]],
  ]) {
    const i = bone(id, parent, vec(p))
    const mesh = parts.find((item) => item.name === name)
    mesh.skin.fill(i)
  }
  group('雲朵圍領', chest)
  egg([0, 1.73, 0], [0.53, 0.39, 0.5], (u, t) => mix('#9571ca', pearl, t))
  // Independent hip, knee, ankle and toe joints. Rounded cuffs hide seams.
  for (const s of [-1, 1]) {
    const name = s < 0 ? 'right' : 'left',
      label = s < 0 ? '右' : '左'
    const thigh = vec([0.354 * s, 0.545, -0.016])
    const knee = vec([0.397 * s, -0.29, 0.062])
    const ankle = vec([0.4 * s, -1.052, 0])
    const toe = vec([0.418 * s, -1.18, 0.36])
    if (forVRM) {
      thigh.x = knee.x = ankle.x = toe.x = s * 0.4
      thigh.z = knee.z = ankle.z = 0
    }
    const upper = bone(name + 'UpperLeg', hips, thigh)
    const lower = bone(name + 'LowerLeg', upper, knee)
    const foot = bone(name + 'Foot', lower, ankle)
    bone(name + 'Toes', foot, toe)
    group(label + '腿 · 暮色條紋', upper)
    plush(
      thigh,
      knee,
      0.29,
      0.196,
      (t, u) => {
        const c = mix('#32236d', '#6851b2', 0.46 * t + 0.19 * cos(6 * tau * u))
        return (t > 0.54 && t < 0.59) || (t > 0.65 && t < 0.69) ? mix(violet, pearl, t) : c
      },
      32,
      28,
    )
    egg([0.354 * s, 0.377, 0], [0.32, 0.33, 0.315], ink)
    group(label + '靴筒 · 雪絨', lower)
    plush(knee, ankle, 0.201, 0.171, (t, u) => mix('#5233ad', '#2d225b', t + 0.12 * cos(5 * tau * u)), 28, 18)
    const along = (t) => knee.clone().lerp(ankle, t)
    for (const [a, b, r, c] of [
      [0.13, 0.86, 0.205, '#bfb3fa'],
      [0.075, 0.235, 0.248, pearl],
      [0.25, 0.28, 0.223, gold],
      [0.74, 0.88, 0.206, berry],
      [0.89, 0.93, 0.198, gold],
    ]) {
      plush(
        along(a),
        along(b),
        r,
        r * 0.96,
        (t, u) => mix(c, ink, 0.21 * (1 - t) + 0.07 * (1 - cos(tau * u * 4))),
        34,
        11,
      )
    }
    for (let i = 0; i < 4; i++) {
      const p = along(0.34 + i * 0.105)
      for (const d of [-1, 1]) {
        const x = p.x + d * 0.104
        sweep(
          [
            [x, p.y, 0.205],
            [p.x, p.y - 0.047, 0.256],
            [p.x - d * 0.104, p.y - 0.086, 0.194],
          ],
          () => 0.014,
          () => pearl,
          10,
          6,
        )
        egg([x, p.y, 0.201], [0.024, 0.024, 0.024], gold, 0, 10, 7)
      }
    }
    gem(0.404 * s, -0.39, 0.309, 0.077, 0.09, 0, gold)
    group(label + '鞋 · 星軌', foot)
    egg([0.413 * s, -1.116, 0.125], [0.267, 0.217, 0.402], (u, t) => mix(ink, violet, t), -0.03 * s, 32, 18)
    egg(
      [0.421 * s, -1.159, 0.268],
      [0.286, 0.191, 0.341],
      (u, t) => mix('#8f7bd8', pearl, 1.66 * t),
      0,
      32,
      17,
    )
    egg([0.417 * s, -1.295, 0.171], [0.3, 0.093, 0.455], (u, t) => mix(gold, '#ffe9c2', t), 0, 36, 13)
    egg([0.417 * s, -1.345, 0.17], [0.303, 0.095, 0.46], (u, t) => mix('#2b2055', berry, t), 0, 36, 13)
    for (const d of [-1, 1]) {
      egg([0.415 * s + d * 0.116, -1.029, 0.347], [0.132, 0.074, 0.069], violet, d * 0.43, 20, 11)
    }
    gem(0.415 * s, -1.023, 0.422, 0.072, 0.085, 0, gold)
  }
  const skirt = bone('Skirt', hips, vec([0, 0.63, 0]))
  group('月白裙襬', skirt)
  grid(128, 12, (u, t) => {
    const a = tau * u
    const r = 0.72 + 0.117 * (1 - t) + 0.036 * cos(16 * a)
    const y = 0.26 + 0.35 * t + 0.055 * cos(8 * a) + 0.031 * cos(16 * a) + 0.139 * Math.max(0, cos(a)) ** 4
    return [
      [r * sin(a), y, r * 0.832 * cos(a) - 0.062],
      t < 0.11 ? gold : mix('#8978d6', pearl, 0.65 + 0.36 * cos(16 * a) - 0.6 * t),
    ]
  })
  for (const s of [-1, 1]) {
    const x = s * 0.956
    const ring = bone((s > 0 ? 'left' : 'right') + 'Earring', 1, vec([x, 2.662, 0.348]))
    group((s > 0 ? '左' : '右') + '耳 · 星環', ring, [], 'gold')
    egg([x, 2.662, 0.348], [0.069, 0.071, 0.052], gold, 0, 18, 11)
    sweep(
      [
        [x, 2.634, 0.356],
        [x + s * 0.031, 2.56, 0.385],
        [x + 0.032 * s, 2.456, 0.411],
      ],
      () => 0.014,
      () => gold,
      10,
      7,
    )
    gem(x + 0.032 * s, 2.402, 0.415, 0.065, 0.105, 0, '#ffe18a')
  }
}

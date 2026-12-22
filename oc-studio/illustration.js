// SVG/CSS filter primitives for the reference artwork. Models use Three.js lights.
const looks = [
  [],
  [
    ['sepia', 0.24],
    ['saturate', 1.2],
  ],
  [
    ['brightness', 0.78],
    ['hue-rotate', -24],
    ['saturate', 1.34],
  ],
  [
    ['contrast', 1.12],
    ['saturate', 1.65],
    ['hue-rotate', 12],
  ],
]

export function illustrationLight(index, power) {
  const filters = [['brightness', power / 100], ...looks[index]]
  const css = filters
    .map(([kind, n]) => kind + '(' + n + (kind === 'hue-rotate' ? 'deg' : '') + ')')
    .join(' ')
  return { css, filters }
}

// WebKit versions without CanvasRenderingContext2D.filter still implement CSS
// filters on <img>. Apply the corresponding sRGB matrices only when taking a photo.
function matrix(kind, n) {
  const a = 1 - n
  if (kind === 'brightness' || kind === 'contrast') return [n, 0, 0, 0, n, 0, 0, 0, n]
  if (kind === 'sepia')
    return [
      a + 0.393 * n,
      0.769 * n,
      0.189 * n,
      0.349 * n,
      a + 0.686 * n,
      0.168 * n,
      0.272 * n,
      0.534 * n,
      a + 0.131 * n,
    ]
  if (kind === 'saturate')
    return [
      0.213 * a + n,
      0.715 * a,
      0.072 * a,
      0.213 * a,
      0.715 * a + n,
      0.072 * a,
      0.213 * a,
      0.715 * a,
      0.072 * a + n,
    ]
  const s = Math.sin((n * Math.PI) / 180),
    c = Math.cos((n * Math.PI) / 180)
  return [
    0.213 + 0.787 * c - 0.213 * s,
    0.715 - 0.715 * c - 0.715 * s,
    0.072 - 0.072 * c + 0.928 * s,
    0.213 - 0.213 * c + 0.143 * s,
    0.715 + 0.285 * c + 0.14 * s,
    0.072 - 0.072 * c - 0.283 * s,
    0.213 - 0.213 * c - 0.787 * s,
    0.715 - 0.715 * c + 0.715 * s,
    0.072 + 0.928 * c + 0.072 * s,
  ]
}

export function drawArtwork(ctx, image, bounds, { css, filters }) {
  if ('filter' in ctx) {
    ctx.filter = css
    ctx.drawImage(image, ...bounds)
    return
  }
  ctx.drawImage(image, ...bounds)
  const steps = filters.filter(([kind, n]) => kind !== 'brightness' || n !== 1)
  if (!steps.length) return
  const pixels = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
  const d = pixels.data
  for (const [kind, n] of steps) {
    const m = matrix(kind, n)
    const k = kind === 'contrast' ? (1 - n) * 127.5 : 0
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue
      const r = d[i],
        g = d[i + 1],
        b = d[i + 2]
      d[i] = r * m[0] + g * m[1] + b * m[2] + k
      d[i + 1] = r * m[3] + g * m[4] + b * m[5] + k
      d[i + 2] = r * m[6] + g * m[7] + b * m[8] + k
    }
  }
  ctx.putImageData(pixels, 0, 0)
}

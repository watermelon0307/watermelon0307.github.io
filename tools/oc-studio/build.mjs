import { build } from 'esbuild'
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
const dir = '../../oc-studio/'
const lucide = 'node_modules/lucide-static/'
const extra = readFileSync(dir + 'pro/desk.html', 'utf8')
const icons = new Set(
  [...(readFileSync(dir + 'index.html', 'utf8') + extra).matchAll(/data-i="([\w-]+)"/g)].map((m) => m[1]),
)
for (const id of 'check x moon image-up trash-2 play pause download history file-up minimize eye-off dock check-circle-2 triangle-alert chevron-right arrow-up-right'.split(
  ' ',
))
  icons.add(id)
const sprite = Array.from(icons, (id) => {
  const svg = readFileSync(lucide + 'icons/' + id + '.svg', 'utf8')
  return (
    '<symbol viewBox="0 0 24 24" id="' +
    id +
    '">' +
    svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.indexOf('</svg>')) +
    '</symbol>'
  )
})
writeFileSync(dir + 'icons.svg', '<svg xmlns="http://www.w3.org/2000/svg">' + sprite.join('\n') + '</svg>')
copyFileSync(lucide + 'LICENSE', dir + 'LICENSE.lucide')
if (!process.argv.includes('--icons')) {
  // Keep the recognizer off the app's first load. The same detector runs in a
  // classic Worker, or directly in browsers without offscreen WebGL.
  const face = dir + 'vendor/face/'
  const task = readFileSync(face + 'face_landmarker.task')
  if (
    createHash('sha256').update(task).digest('hex') !==
    '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff'
  )
    throw Error('Unexpected MediaPipe face_landmarker.task file')
  if (
    createHash('sha256')
      .update(readFileSync(face + 'hand_landmarker.task'))
      .digest('hex') !== 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1'
  )
    throw Error('Unexpected MediaPipe hand_landmarker.task file')
  for (const [model, hash] of Object.entries({
    full: '5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1',
    heavy: '64437af838a65d18e5ba7a0d39b465540069bc8aae8308de3e318aad31fcbc7b',
  })) {
    const file = 'pose_landmarker_' + model + '.task'
    if (
      createHash('sha256')
        .update(readFileSync(face + file))
        .digest('hex') !== hash
    )
      throw Error('Unexpected MediaPipe ' + file + ' file')
  }
  for (const variant of ['', '_nosimd']) {
    const stem = 'vision_wasm' + variant + '_internal'
    const src = 'node_modules/@mediapipe/tasks-vision/wasm/' + stem
    copyFileSync(src + '.wasm', face + stem + '.wasm')
    const loader = readFileSync(src + '.js', 'utf8')
      .replace(/[ \t]+$/gm, '')
      .trimEnd()
    writeFileSync(
      face + stem + '.js',
      '// MediaPipe Tasks Vision 0.10.35 (Apache-2.0). OC Studio removed trailing whitespace.\n' +
        loader +
        '\n',
    )
  }
  await build({
    entryPoints: ['face-engine.js'],
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2020',
    outfile: dir + 'face-engine.min.js',
  })
  await build({
    entryPoints: ['renderer.js'],
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2020',
    outfile: dir + 'renderer.min.js',
  })
  // Loaded only for explicit ZIP selections in the studio or avatar library.
  await build({
    entryPoints: ['vrm-zip.ts'],
    bundle: true,
    minify: true,
    charset: 'utf8',
    format: 'esm',
    target: 'es2020',
    outfile: dir + 'vrm-zip.min.js',
  })
  copyFileSync('node_modules/@zip.js/zip.js/LICENSE', dir + 'LICENSE.zipjs')
  // Ship one UI entry point. Keep the public gateway independently configurable
  // and the heavier Three.js bundle off the initial illustration path.
  await build({
    entryPoints: [dir + 'studio.js'],
    bundle: true,
    minify: true,
    charset: 'utf8',
    loader: { '.html': 'text' },
    format: 'esm',
    target: 'es2020',
    external: ['./renderer.min.js*', './vrm-zip.min.js*', './gateway.js', './face-engine.min.js*'],
    outfile: dir + 'studio.min.js',
  })
}
mkdirSync(dir + 'draco', { recursive: true })
for (const file of ['draco_decoder.wasm', 'draco_wasm_wrapper.js'])
  copyFileSync('node_modules/three/examples/jsm/libs/draco/gltf/' + file, dir + 'draco/' + file)
copyFileSync('node_modules/three/LICENSE', dir + 'LICENSE.three')
copyFileSync('node_modules/@pixiv/three-vrm/LICENSE', dir + 'LICENSE.three-vrm')

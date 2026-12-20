import { build } from 'esbuild'
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs'
const dir = '../../oc-studio/'
const lucide = 'node_modules/lucide-static/'
const icons = new Set(
  [...readFileSync(dir + 'index.html', 'utf8').matchAll(/data-i="([\w-]+)"/g)].map((m) => m[1]),
)
for (const id of 'check x moon image-up trash-2 play pause download history file-up minimize'.split(' '))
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
  await build({
    entryPoints: ['renderer.js'],
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2020',
    outfile: dir + 'renderer.min.js',
  })
  // Ship one UI entry point. Keep the public gateway independently configurable
  // and the heavier Three.js bundle off the initial illustration path.
  await build({
    entryPoints: [dir + 'studio.js'],
    bundle: true,
    minify: true,
    charset: 'utf8',
    format: 'esm',
    target: 'es2020',
    external: ['./renderer.min.js*', './gateway.js'],
    outfile: dir + 'studio.min.js',
  })
}
mkdirSync(dir + 'draco', { recursive: true })
for (const file of ['draco_decoder.wasm', 'draco_wasm_wrapper.js'])
  copyFileSync('node_modules/three/examples/jsm/libs/draco/gltf/' + file, dir + 'draco/' + file)
copyFileSync('node_modules/three/LICENSE', dir + 'LICENSE.three')
copyFileSync('node_modules/@pixiv/three-vrm/LICENSE', dir + 'LICENSE.three-vrm')

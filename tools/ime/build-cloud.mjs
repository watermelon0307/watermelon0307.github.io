// With WABT 1.0.39 on PATH, run node tools/ime/build-cloud.mjs [--write].
// This is strictly a developer check. The offline keyboard needs no compiler.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const args=process.argv.slice(2)
assert.ok(!args.length || args.length===1 && args[0]==='--write')
const compile=(...args)=>execFileSync('wat2wasm',args)
assert.equal(compile('--version').toString().trim(),'1.0.39','Use WABT 1.0.39')
const folder=await mkdtemp(join(tmpdir(),'warmth-ime-'))
try {
  const source=fileURLToPath(new URL('./cloud-pairs.wat',import.meta.url))
  const binary=join(folder,'cloud.wasm')
  compile(source,'-o',binary)
  const expected=await readFile(binary)
  const module=new WebAssembly.Module(expected)
  assert.deepEqual(WebAssembly.Module.imports(module),[])
  assert.deepEqual(WebAssembly.Module.exports(module).map(e=>e.name),['memory','distance'])
  const file=new URL('../../os/ime/hw.js',import.meta.url)
  const js=await readFile(file,'utf8')
  const markers=[...js.matchAll(/var binary = atob\('([a-zA-Z0-9+/]+=*)'\);/g)]
  assert.equal(markers.length,1)
  const actual=markers[0][1]
  const encoded=expected.toString('base64')
  if (actual!==encoded && args.length) await writeFile(file,js.replace(actual,encoded))
  else assert.equal(actual,encoded,'Bundled bytes differ. Review the WAT and rebuild with --write.')
  console.log('Verified offline handwriting kernel',expected.length,'bytes')
} finally {await rm(folder,{force:true,recursive:true})}

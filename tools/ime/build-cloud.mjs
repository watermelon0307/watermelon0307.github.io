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
  const file=new URL('../../os/ime/hw.js',import.meta.url)
  const original=await readFile(file,'utf8')
  let js=original
  for (const [name,pattern,imports,exports] of [
    ['cloud-pairs',/var binary = atob\('([a-zA-Z0-9+/]+=*)'\);/g,[],['memory','distance']],
    ['coarse',/var code = atob\('([a-zA-Z0-9+/]+=*)'\);/g,[{module:'index',name:'memory',kind:'memory'}],['add']]
  ]) {
    const source=fileURLToPath(new URL('./'+name+'.wat',import.meta.url))
    const binary=join(folder,name+'.wasm')
    compile(source,'-o',binary)
    const expected=await readFile(binary)
    const module=new WebAssembly.Module(expected)
    assert.deepEqual(WebAssembly.Module.imports(module),imports)
    assert.deepEqual(WebAssembly.Module.exports(module).map(e=>e.name),exports)
    const markers=[...js.matchAll(pattern)]
    assert.equal(markers.length,1)
    const actual=markers[0][1], encoded=expected.toString('base64')
    if (actual!==encoded && args.length) js=js.replace(actual,encoded)
    else assert.equal(actual,encoded,name+': bundled bytes differ. Review the WAT and rebuild with --write.')
    console.log('Verified offline handwriting kernel',name,expected.length,'bytes')
  }
  if (js!==original) await writeFile(file,js)
} finally {await rm(folder,{force:true,recursive:true})}

// The compiled bytes must run without imports and cannot change the
// usable dictionary, the score of any candidate or the offline fallback.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import vm from 'node:vm'
import test from 'node:test'
import L from '../device-test/ime-lib.js'

const js=await readFile(new URL('../../os/ime/hw.js',import.meta.url),'utf8')
const data=L.data('hw')
const blob=Buffer.from(js.match(/var binary = atob\('([a-zA-Z0-9+/]+=*)'\);/)[1],'base64')
function load(api){
  const root={atob,WebAssembly:api,Math,Number,Uint8Array,Uint32Array,Int32Array,Float32Array,Float64Array}
  vm.runInNewContext(js,root)
  return root.WarmthIMEHw.open(data)
}
const ink=L.hwWrite(L.hwStrokes(data,13),120,true)
test('fixed-size scratch and no imports',()=>{
  const mod=new WebAssembly.Module(blob)
  assert.deepEqual(WebAssembly.Module.imports(mod),[])
  const {distance,memory}=new WebAssembly.Instance(mod).exports
  assert.equal(memory.buffer.byteLength,65536)
  assert.throws(()=>memory.grow(1),RangeError)
  for(const count of [0,-1,1025]){
    assert.throws(()=>distance(count,8,0.02,0.3),WebAssembly.RuntimeError)
    assert.throws(()=>distance(8,count,0.02,0.3),WebAssembly.RuntimeError)
  }
  for(const count of [1,2,3,4,5,127,1023,1024])
    assert.ok(Number.isFinite(distance(count,121,0.02,0.3)))
})
test('no work on coarse passes, cleanup after success and interruption',()=>{
  let builds=0,calls=0,mem,trap=false
  const model=load({Module:WebAssembly.Module,Instance:class {
    constructor(m) {
      builds++
      const {memory,distance}=new WebAssembly.Instance(m).exports
      mem=new Uint8Array(memory.buffer)
      this.exports={memory,distance(...args){
        ++calls
        if(trap)throw Error('test-only interruption')
        return distance(...args)
      }}
    }
  }})
  const scalar=load(undefined)
  function equal(raw,opt={limit:240,script:'hant'}){
    const a=model.recognize(raw,opt),b=scalar.recognize(raw,opt)
    assert.deepEqual(structuredClone(a),structuredClone(b))
    if(mem) assert.ok(!mem.some(Boolean),'all temporary input and distances cleared')
  }
  equal(ink,{coarse:true})
  equal([])
  assert.equal(builds,0)
  equal([[[1,2]]])
  assert.equal(calls,240)
  equal(ink)
  assert.equal(calls,480)
  // More single dots than the packed buffer can hold. Never truncate.
  equal(Array.from({length:1025},(_,i)=>[[i%32,Math.floor(i/32)]]))
  assert.equal(calls,480)
  const original=model.sample
  model.sample=()=>{throw Error('cancel sample')}
  assert.throws(()=>model.recognize(ink),/cancel sample/)
  assert.ok(!mem.some(Boolean))
  model.sample=original
  trap=true
  equal(ink)
  assert.equal(calls,481)
  trap=false
  equal(ink,{limit:12,script:'hans'})
  assert.equal(calls,481)
  assert.equal(builds,1)
})

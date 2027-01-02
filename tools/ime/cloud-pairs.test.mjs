// Only the coarse index imports its own memory. Both kernels preserve the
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

test('sparse rows keep unsigned products, the last partial block and the public dictionary',()=>{
  const bytes=Buffer.from(js.match(/var code = atob\('([a-zA-Z0-9+/]+=*)'\);/)[1],'base64')
  const mod=new WebAssembly.Module(bytes)
  assert.deepEqual(WebAssembly.Module.imports(mod),[{module:'index',name:'memory',kind:'memory'}])
  const memory=new WebAssembly.Memory({initial:1,maximum:1})
  const {add}=new WebAssembly.Instance(mod,{index:{memory}}).exports
  for(const n of [1,3,7,8,9,15,16,17,31,319,320,321]){
    const stride=(n+7)&~7, base=4*stride
    const scores=new Uint32Array(memory.buffer,0,stride)
    const feat=new Uint8Array(memory.buffer,base,n*200)
    scores.fill(0)
    for(let i=0;i<feat.length;i++)feat[i]=i%n===0?255:((i*13+187)%256)
    const copy=feat.slice()
    for(let i=0;i<200;i+=4){
      const at=base+i*n
      add(n,at,at+n,at+n*2,at+n*3,255,255,255,255)
    }
    assert.equal(scores[0],200*255*255)
    for(let i=1;i<n;i++){
      let ref=0
      for(let k=0;k<200;k++)ref+=255*copy[n*k+i]
      assert.equal(scores[i],ref)
    }
    assert.deepEqual(feat,copy,'dictionary changed during ranking')
  }
})

test('coarse SIMD keeps scores private, retries partial failures from zero and honours JS fallback',()=>{
  const scalar=load(undefined),fast=load(WebAssembly)
  const lane=fast.coarseIndex
  assert.ok(lane)
  assert.equal(scalar.coarseIndex,null)
  assert.equal(lane.scores.buffer,fast.feat.buffer)
  assert.ok(lane.scores.byteLength<=fast.feat.byteOffset)
  assert.deepEqual(fast.feat,scalar.feat)
  const call=lane.add
  const options={coarse:true,limit:240,script:'hans'}
  const expected=structuredClone(scalar.recognize(ink,options))
  const equal=()=>{
    assert.deepEqual(structuredClone(fast.recognize(ink,options)),expected)
    assert.ok(!lane.scores.some(Boolean),'retained handwriting scores')
    assert.deepEqual(fast.feat,scalar.feat)
  }
  equal()
  let count=0
  lane.add=(...args)=>{
    call(...args)
    if(++count===2)throw new Error('test-only interruption after writing rows')
  }
  equal()
  assert.equal(count,2)
  assert.equal(fast.coarseIndex,null)
  equal()
  assert.equal(count,2)
  const denied=load({Memory:WebAssembly.Memory,Module:class{constructor(){throw Error('unavailable')}}})
  assert.equal(denied.coarseIndex,null)
  assert.deepEqual(structuredClone(denied.recognize(ink,options)),expected)
})

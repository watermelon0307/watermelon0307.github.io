// Compare the real dictionary in both paths. Use only synthetic strokes.
// The keyboard's real Worker, picker and offline installation have a
// separate browser test in tools/check/handwriting.e2e.mjs.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import {localBrowser} from '../check/browser-fixture.mjs'
import L from '../device-test/ime-lib.js'

const bytes=gunzipSync((await readFile(new URL('../../os/ime/data/hw.bin',import.meta.url))).subarray(8))
const dict=L.data('hw')
const cases=Number(process.env.IME_PAIR_SAMPLES||96)
assert.ok(Number.isSafeInteger(cases)&&cases>0&&cases<=2048)
const warmup=12
const samples=Array.from({length:cases+warmup},(_,i)=>{
  const idx=(i*3041+31)%dict.s.code.length
  const s=L.hwWrite(L.hwStrokes(dict,idx),2000+i,i%3===0)
  if(i%21===3)s.length=Math.ceil(s.length/2)
  if(i===2)return [[[2,12]]]
  return i%5?s:s.map(row=>row.flat())
})
const {browser,page,srv,base}=await localBrowser(undefined,[],{
  serve(req,res,path){
    if(path==='local-hw.html'){
      res.writeHead(200,{'content-type':'text/html;charset=utf-8'})
      res.end('<!doctype html><meta charset="utf-8"><script src="/os/ime/ime.js"></script>')
      return true
    }
    if(path==='unpacked-hw.bin'){res.writeHead(200).end(bytes);return true}
  }
})
try {
  await page.goto(base+'/local-hw.html')
  // Use two private module instances. One environment denies Wasm.
  const outcome=await page.evaluate(async ({samples,warmup})=>{
    const data=WarmthIME.unpack(await (await fetch('/unpacked-hw.bin')).arrayBuffer())
    const load=async(coarse)=>{
      const tag=document.createElement('script')
      await new Promise((yes,no)=>{
        tag.onload=yes;tag.onerror=no;tag.src='/os/ime/hw.js';document.head.append(tag)
      })
      tag.remove()
      const saved=window.WebAssembly
      try {
        if(!coarse)window.WebAssembly=undefined
        return window.WarmthIMEHw.open(data)
      } finally {window.WebAssembly=saved}
    }
    const a=await load(false),b=await load(true)
    if(a.coarseIndex||!b.coarseIndex)throw Error('coarse SIMD control invalid')
    const native=window.WebAssembly
    let attempts=0,memory
    const denied={Module:class{constructor(){attempts++;throw Error('unavailable')}}}
    const tracing={Module:native.Module,Instance:class extends native.Instance {
      constructor(m){super(m);memory=this.exports.memory}
    }}
    let n=0
    const times=[[],[]]
    for(let i=0;i<samples.length;i++){
      const input=samples[i],opt={script:i%3?'hant':'hans',limit:240,coarse:i%19===1}
      let other
      for(const path of (i%2?[1,0]:[0,1])){
        window.WebAssembly=path?tracing:denied
        try{
          const start=performance.now()
          const query=(path?b:a).recognize(input,opt)
          if(i>=warmup)times[path].push(performance.now()-start)
          if(other){
            if(query.length!==other.length)throw Error('candidate count')
            for(let j=0;j<query.length;j++)for(const key of ['i','c','coarse','cloud','fine','score']){
              if(!Object.is(query[j][key],other[j][key]))throw Error('mismatch '+i+' / '+j+' / '+key)
            }
            if(i>=warmup)n+=query.length
          }
          other=query
        } finally {window.WebAssembly=native}
      }
      if(!b.coarseIndex||b.coarseIndex.scores.some(Boolean))throw Error("coarse index unavailable or contains private data")
      if(memory&&new Uint8Array(memory.buffer).some(value=>value!==0))throw Error('scratch data after response')
    }
    return {attempts,size:memory?.buffer.byteLength,n,times:times.map(list=>{
      list.sort((x,y)=>x-y)
      return [.5,.75,.95,1].map(p=>+list[Math.ceil(p*list.length)-1].toFixed(2))
    })}
  },{samples,warmup})
  assert.equal(outcome.attempts,1)
  assert.equal(outcome.size,65536)
  assert.equal(outcome.n,cases*240)
  console.log('Handwriting candidates checked',outcome.n,'ms [P50,P75,P95,max] JS/SIMD',JSON.stringify(outcome.times))
} finally {await browser.close();srv.close()}

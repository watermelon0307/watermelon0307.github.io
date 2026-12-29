// Feed valid silent MP3 frames from a single in-memory response. Measure the
// browser's actual decoder submissions, with no voice service or wallet.
import assert from 'node:assert/strict'
import {localBrowser} from './browser-fixture.mjs'
const {page,browser,srv,base}=await localBrowser(undefined,['--autoplay-policy=no-user-gesture-required'],{
  serve(_req,res,path) {
    if(path!=='burst.html')return false
    res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><script src="os/voice-stream.js"></script>')
    return true
  }
})
const errors=[]
page.on('pageerror',e=>errors.push(String(e)))
try {
  await page.goto(base+'/burst.html')
  const before=await page.evaluate(()=>{
    let cancelled=false
    const control=new AbortController(), audio=new Audio()
    const current=audio.onended=()=>{}
    const r=new Response(new ReadableStream({cancel(){cancelled=true}}))
    control.abort()
    YWVoiceStream.play(audio,r,{signal:control.signal,rate:1})
    return {cancelled,locked:r.body.locked,preserved:audio.onended===current}
  })
  console.log('aborted before playback',before)
  const supported=await page.evaluate(()=>YWVoiceStream.supported())
  if(supported){
    await page.evaluate(()=>{
      const audio=new Audio(), ctl=new AbortController()
      const state=window.burst={audio,ctl,batches:[],fragments:0,errors:[]}
      const C=[window.MediaSource,window.ManagedMediaSource].find(M=>M?.isTypeSupported('audio/mpeg'))
      const add=C.prototype.addSourceBuffer
      C.prototype.addSourceBuffer=function(mime){
        const buf=add.apply(this,arguments)
        const append=buf.appendBuffer
        buf.appendBuffer=function(data){
          state.batches.push(new Uint8Array(data))
          return append.apply(this,arguments)
        }
        return buf
      }
      const frames=state.frames=new Uint8Array(417*192)
      for(let i=0;i<frames.length;i+=417)frames.set([255,251,144,0],i)
      state.r=new Response(new ReadableStream({
        start(c){state.body=c;c.enqueue(frames.slice(0,417*64))}
      }))
      YWVoiceStream.play(audio,state.r,{
        signal:ctl.signal,rate:2,
        started(){state.playing=true},
        complete(b){state.blob=b},
        fallback(){state.errors.push('fallback')},
        failed(){state.errors.push('failed')},
        ended(){state.ended=true}
      })
    })
    await page.waitForFunction(()=>burst.errors.length||(burst.playing && burst.audio.currentTime>0.025))
    assert.deepEqual(await page.evaluate(()=>[burst.batches.length,!!burst.blob,burst.r.body.locked,burst.errors]),[1,false,true,[]])
    await page.evaluate(()=>{
      const {frames,body}=burst
      for(let i=417*64;i<frames.length;i+=16) {
        body.enqueue(frames.slice(i,i+16))
        ++burst.fragments
      }
      body.close()
    })
    await page.waitForFunction(()=>burst.ended || burst.errors.length,null,{timeout:25000})
    const got=await page.evaluate(async()=>{
      const {frames,blob,batches,errors,audio,r,fragments}=burst
      async function exact(b){
        const bytes=new Uint8Array(await b.arrayBuffer())
        return bytes.length===frames.length && bytes.every((n,i)=>frames[i]===n)
      }
      return {fragments,submitted:batches.length,exact:!!blob&&await exact(blob)&&await exact(new Blob(batches)),
        errors,retained:r.body.locked||audio.hasAttribute('src')}
    })
    console.log('voice burst',got)
    assert.deepEqual(got.errors,[])
    assert.equal(got.retained,false)
    assert.equal(got.exact,true)
    assert.ok(got.submitted>1 && got.submitted<=10,'small chunks should share decoder updates')
  }
  assert.deepEqual(before,{cancelled:true,locked:false,preserved:true})
  assert.deepEqual(errors,[])
}finally{await browser.close();srv.close()}

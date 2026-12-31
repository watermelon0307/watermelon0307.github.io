// The browser test exercises a real decoder. Here we deliberately freeze its
// updateend event while an actual Web Stream is waiting to supply more bytes.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {readFile} from 'node:fs/promises'
import {setImmediate as settle} from 'node:timers/promises'
const code=await readFile(new URL('../../os/voice-stream.js',import.meta.url),'utf8')

test('complete files use an idle deadline, honour cancellation and release their readers',async()=>{
  for(const mode of ['normal','stalled','cancel','superseded','error']){
    const signal=new AbortController()
    let clock=0, seq=0, sent, cancelled=0
    const timers=new Map(),window={}
    runInNewContext(code,{
      window,Blob,performance:{now:()=>clock},clearTimeout:id=>timers.delete(id),
      setTimeout(fn,ms){timers.set(++seq,{fn,at:clock+ms});return seq}
    })
    function advance(ms){
      clock+=ms
      for(const [id,t] of [...timers])if(t.at<=clock&&timers.delete(id))t.fn()
    }
    const response=new Response(new ReadableStream({
      start(c){sent=c},cancel(){cancelled++}
    }),{headers:{'content-type':'audio/mpeg'}})
    if(mode==='superseded')signal.abort()
    const bytes=window.YWVoiceStream.readClip(response,signal.signal)
    if(mode==='superseded'){
      assert.equal(await bytes,null)
    }else{
      sent.enqueue(Uint8Array.of(1,2))
      await settle()
      advance(23000)
      sent.enqueue(Uint8Array.of(3))
      await settle()
      advance(19000)
      assert.equal(cancelled,0,'earlier bytes must extend the deadline')
      if(mode==='normal'){
        sent.close()
        const value=await bytes
        assert.equal(value.type,'audio/mpeg')
        assert.deepEqual([...new Uint8Array(await value.arrayBuffer())],[1,2,3])
      }else if(mode==='stalled'){
        sent.enqueue(Uint8Array.of())
        await settle()
        advance(11000)
        await assert.rejects(bytes,/download stalled/)
      }else if(mode==='error'){
        sent.error(new Error('broken stream'))
        await assert.rejects(bytes,/broken stream/)
      }else{
        signal.abort()
        assert.equal(await bytes,null)
      }
    }
    assert.equal(response.body.locked,false)
    assert.equal(timers.size,0)
    assert.equal(cancelled,['stalled','cancel','superseded'].includes(mode)?1:0)
  }
})

async function paused(count=32,maxCompleteBytes,options={}){
  const log=[], controller=new AbortController()
  const state={reads:0,cancelled:0,log,controller}
  const body=new ReadableStream({
    pull(c){
      if(state.reads===count)return c.close()
      ++state.reads
      c.enqueue(new Uint8Array(8192).fill(state.reads))
    },
    cancel(){++state.cancelled}
  },{highWaterMark:0})
  const buffer={
    updating:false,
    appendBuffer(value){this.updating=true;log.push(['append',value.byteLength])}
  }
  let now=0,next=0
  const timers=new Map()
  const window={AbortController,ReadableStream,MediaSource:class {
    constructor(){state.source=this;this.readyState='open'}
    endOfStream(){this.readyState='ended'}
    static isTypeSupported(){return true}
    addSourceBuffer(){return buffer}
  }}
  const url={createObjectURL:()=> 'blob:voice',revokeObjectURL(v){log.push(['release',v])}}
  const audio={
    play(){return Promise.resolve()},
    getAttribute(){return null},setAttribute(){},removeAttribute(){},hasAttribute(){return false}
  }
  const record=name=>x=>log.push([name,x])
  runInNewContext(code,{
    window,Blob,URL:url,performance:{now:()=>now},clearTimeout:id=>timers.delete(id),
    setTimeout(fn,ms){timers.set(++next,{fn,at:now+ms});return next}
  })
  const response=new Response(body)
  window.YWVoiceStream.play(audio,response,{
    signal:controller.signal,rate:1,started:record('play'),ended:record('end'),
    maxCompleteBytes,complete:record('cache'),fallback:record('fallback'),failed:record('failed'),...options
  })
  state.source.onsourceopen()
  await settle()
  assert.ok(buffer.updating)
  assert.ok(state.reads>=2 && state.reads<=6,'reader must yield instead of downloading every packet')
  assert.equal(response.body.locked,count>state.reads)
  return Object.assign(state,{audio,buffer,timers,body:response.body,advance(ms){
    now+=ms
    for(const [id,timer] of [...timers])if(timers.has(id)&&timer.at<=now){
      timers.delete(id)
      timer.fn()
    }
  }})
}
async function cleaned(s){
  await settle()
  assert.equal(s.timers.size,0)
  assert.equal(s.body.locked,false)
  assert.equal(s.log.filter(([k])=>k==='release').length,1)
  assert.equal(s.buffer.onupdateend,null)
  assert.equal(s.source.onsourceopen,null)
}

test('stop with a full queue cancels the reader once and discards partial audio',async()=>{
  const s=await paused()
  s.controller.abort()
  await cleaned(s)
  assert.equal(s.cancelled,1)
  assert.deepEqual(s.log,[['append',8192],['release','blob:voice']])
})
test('before playback the same response is recovered in order on decoder timeout',async()=>{
  const s=await paused()
  s.advance(10000)
  await cleaned(s)
  assert.equal(s.cancelled,0)
  assert.equal(s.reads,32)
  assert.deepEqual(s.log.map(([k])=>k),['append','release','fallback'])
  const bytes=new Uint8Array(await s.log.at(-1)[1].arrayBuffer())
  assert.equal(bytes.length,32*8192)
  assert.ok(bytes.every((b,i)=>b===1+Math.floor(i/8192)))
})
test('after audible playback a stalled queue cannot replay or commit a partial file',async()=>{
  const s=await paused()
  s.audio.onplaying()
  s.advance(29999)
  assert.equal(s.cancelled,0)
  s.advance(1)
  await cleaned(s)
  assert.equal(s.cancelled,1)
  assert.deepEqual(s.log.map(([k])=>k),['append','play','release','failed'])
  assert.equal(s.log.at(-1)[1],true)
})

test('the decoder watchdog spans EOF but stops after the final updateend',async()=>{
  for(const drained of [false,true]){
    const s=await paused(2)
    s.audio.onplaying()
    if(drained){
      while(s.buffer.updating){
        s.buffer.updating=false
        s.buffer.onupdateend()
      }
      assert.equal(s.source.readyState,'ended')
    }
    s.advance(30000)
    assert.equal(s.log.some(([k])=>k==='failed'),!drained)
    if(drained)s.audio.onended()
    await cleaned(s)
  }
})

test('a replay copy has a byte limit without truncating playback or restarting on resume',async()=>{
  for(const max of [0,6*8192,32*8192-1,32*8192]){
    const s=await paused(32,max)
    s.audio.onplaying()
    s.audio.onplaying()
    for(let n=0;n<50 && s.source.readyState!=='ended';n++){
      if(s.buffer.updating){
        s.buffer.updating=false
        s.buffer.onupdateend()
      }
      await settle()
    }
    assert.equal(s.source.readyState,'ended')
    assert.equal(s.log.filter(([k])=>k==='play').length,1)
    assert.equal(s.log.filter(([k])=>k==='append').reduce((sum,[,len])=>sum+len,0),32*8192)
    const files=s.log.filter(([k])=>k==='cache')
    assert.equal(files.length,max<32*8192?0:1)
    if(files.length)assert.equal(files[0][1].size,32*8192)
    s.audio.onended()
    await cleaned(s)
  }
})
test('a decoder that fails before the first frame keeps its one-shot fallback even over the cache cap',async()=>{
  for(const count of [2,32]){
    const s=await paused(count,8192)
    s.audio.onerror()
    await cleaned(s)
    assert.equal(s.log.filter(([k])=>k==='cache').length,0)
    assert.equal(s.log.at(-1)[0],'fallback')
    assert.equal(s.log.at(-1)[1].size,count*8192)
  }
})
test('hidden speech drops the optional waveform without interrupting decoder or prefetch',async()=>{
  for(const late of [false,true]){
    let keep=late, buffered=0
    const s=await paused(32,Infinity,{keepComplete:()=>keep,buffered:()=>buffered++})
    s.audio.onplaying()
    for(let i=0;i<40 && s.source.readyState!=='ended';i++){
      if(i===2)keep=false
      if(s.buffer.updating){
        s.buffer.updating=false
        s.buffer.onupdateend()
      }
      await settle()
    }
    assert.equal(s.source.readyState,'ended')
    assert.equal(buffered,1)
    assert.equal(s.log.filter(([k])=>k==='cache'||k==='fallback'||k==='failed').length,0)
    assert.equal(s.log.filter(([k])=>k==='append').reduce((sum,[,n])=>sum+n,0),32*8192)
    s.audio.onended()
    await cleaned(s)
  }
})
test('hidden speech is still recoverable when the player fails before the first frame',async()=>{
  const s=await paused(32,Infinity,{keepComplete:()=>false})
  s.audio.onerror()
  await cleaned(s)
  assert.equal(s.log.at(-1)[0],'fallback')
  assert.equal(s.log.at(-1)[1].size,32*8192)
})

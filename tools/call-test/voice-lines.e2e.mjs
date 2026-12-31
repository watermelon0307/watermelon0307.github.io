// Real audio element and MP3 decoder, same-origin call frame. Silent
// diagnostic frames are generated here. The only /api/tts is in memory.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const {page,browser,srv,base}=await localBrowser(undefined,['--autoplay-policy=no-user-gesture-required'],{
  serve(req,res,path) {
    const site=path==='call-host' ? '<script src="/yw-voice-out.js"></script><iframe src="/call-owner"></iframe>'
      : path==='call-owner' ? '<script src="/os/voice-stream.js"></script>' : ''
    if(!site)return false
    res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end('<!doctype html>'+site)
    return true
  }
})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
try{
  await page.goto(base+'/call-host')
  await page.waitForFunction(()=>window.YWVoiceOut && !!frames[0]?.YWVoiceStream)
  const support=await page.evaluate(()=>{
    const owner=frames[0], stream=owner.YWVoiceStream
    YWVoiceOut.hook(owner)
    const t=window.lines={owner,turns:[],players:[],audible:0,duck:[],tracks:new Set()}
    window.WarmthOST={duck(key,on){if(key==='voiceout')t.duck.push(on)}}
    const framesData=new Uint8Array(417*80)
    for(let i=0;i<framesData.length;i+=417)framesData.set([255,251,144,0],i)
    t.silence=framesData
    for(const w of [window,owner]){
      const U=w.URL, add=U.createObjectURL.bind(U), drop=U.revokeObjectURL.bind(U)
      U.createObjectURL=file=>{const url=add(file);t.tracks.add(url);return url}
      U.revokeObjectURL=url=>{t.tracks.delete(url);drop(url)}
    }
    window.fetch=async(path,init)=>{
      if(path!=='/api/tts')throw Error('Unexpected lookup')
      const body=JSON.parse(init.body)
      const turn={stream:!!body.stream,signal:init.signal}
      t.turns.push(turn)
      if(body.text.includes('離線'))return new Response(null,{status:503})
      if(body.text.includes('等候'))await new Promise(done=>{turn.release=done})
      if(!body.stream)return new Response(framesData,{headers:{'content-type':'audio/mpeg'}})
      return new Response(new ReadableStream({
        start(sink){turn.sink=sink;sink.enqueue(framesData.slice())},
        cancel(){turn.cancelled=true}
      }),{headers:{'content-type':'audio/mpeg','x-yw-tts-stream':'1'}})
    }
    t.options=text=>({text,characterId:'demo1',stream:true,owner,
      onstart(){t.audible++},onplayer(el){t.players.push(el)}})
    return stream.supported()
  })
  const held=await page.evaluate(async()=>{
    const t=lines
    t.voice=YWVoiceOut.prepare(t.options('排隊等候'))
    const turn=t.turns.at(-1)
    turn.release()
    await new Promise(ok=>setTimeout(ok,75))
    const idle=[t.audible,t.players.length,t.tracks.size,t.turns.length,turn.stream]
    t.voice.start();t.voice.start()
    return idle
  })
  assert.deepEqual(held,[0,0,0,1,false])
  await page.waitForFunction(()=>lines.players.length===1)
  const first=await page.evaluate(async()=>{
    const t=lines
    t.voice.stop()
    const one=await t.voice.done
    const two=YWVoiceOut.prepare(t.options('離線失敗'))
    const status=await two.done
    two.start()
    const cancel=YWVoiceOut.prepare(t.options('等候取消'))
    const entry=t.turns.at(-1)
    cancel.stop();entry.release();cancel.start()
    await new Promise(ok=>setTimeout(ok,50))
    return [one,status,two.status(),entry.signal.aborted,await cancel.done,t.turns.length,t.players.length,
      t.tracks.size,YWVoiceOut.stats().speaking]
  })
  assert.deepEqual(first,['stopped','none',503,true,'stopped',3,1,0,0])
  console.log('PASS queued file starts once, failed and stopped preparations are not retried')
  if(support){
    await page.evaluate(()=>{
      lines.audible=0;lines.duck=[]
      lines.stream=YWVoiceOut.speak(lines.options('先播第一段'))
    })
    await page.waitForFunction(()=>lines.audible && lines.players.at(-1).currentTime>0.01,null,{timeout:14000})
    const stop=await page.evaluate(async()=>{
      const t=lines,p=t.players.at(-1),r=t.turns.at(-1)
      t.stream.stop()
      await new Promise(ok=>setTimeout(ok,60))
      return [r.stream,r.signal.aborted,!!r.cancelled,await t.stream.done,t.audible,p.hasAttribute('src'),
        t.tracks.size,t.duck,YWVoiceOut.stats().speaking]
    })
    assert.deepEqual(stop,[true,true,true,'stopped',1,false,0,[true,false],0])
    await page.evaluate(()=>{
      lines.stream=YWVoiceOut.speak(lines.options('播到一半斷線'))
    })
    await page.waitForFunction(()=>lines.audible===2)
    const failure=await page.evaluate(async()=>{
      const t=lines
      t.turns.at(-1).sink.error(new Error('disconnected'))
      return [await t.stream.done,t.tracks.size,t.audible,t.turns.length,t.duck,YWVoiceOut.stats().speaking]
    })
    assert.deepEqual(failure,['played',0,2,5,[true,false,true,false],0])
    console.log('PASS audible before EOF, stop cancels the request, interrupted speech is never replayed')
  }
  const leave=await page.evaluate(async()=>{
    const t=lines
    const pending=YWVoiceOut.prepare(t.options('等候離開'))
    const turn=t.turns.at(-1)
    t.owner.dispatchEvent(new t.owner.CustomEvent('wos:discard'))
    pending.start()
    turn.release()
    await new Promise(ok=>setTimeout(ok,50))
    return [await pending.done,turn.signal.aborted,t.tracks.size,YWVoiceOut.stats().speaking]
  })
  assert.deepEqual(leave,['stopped',true,0,0])
  assert.deepEqual(errors,[])
  console.log('PASS owner released, no live speaker or URL. MP3 streaming supported:',support)
}finally{
  await browser.close()
  srv.close()
}

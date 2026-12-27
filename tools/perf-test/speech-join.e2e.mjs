// Browser integration, no external calls. Only the speech provider is
// replaced with a controllable stream of diagnostic bytes.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'

const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true})
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
try{
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_local_audio',login:'tester',nick:'測試'})}))localStorage.setItem(k,v)
    const send=window.fetch
    window.sources=[]
    window.fetch=async(url,opts)=>{
      if(!String(url).startsWith('https://api.elevenlabs.io/'))return send(url,opts)
      const s={aborted:false,cancelled:false}
      sources.push(s)
      opts.signal.addEventListener('abort',()=>{s.aborted=true})
      const stream=new ReadableStream({
        start(sink){s.write=(...values)=>sink.enqueue(Uint8Array.from(values));s.end=()=>sink.close();s.fail=()=>sink.error(new Error('interrupted'))},
        cancel(){s.cancelled=true}
      })
      return new Response(stream,{headers:{'content-type':'audio/mpeg'}})
    }
  })
  await page.goto(base+'/index.html?fixture=speech-jobs',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok,null,{timeout:40000})
  await page.evaluate(async()=>{
    const r=await fetch('/api/settings/voice',{method:'PUT',headers:{'content-type':'application/json'},
      body:JSON.stringify({elevenlabsKey:'test-only'})})
    if(!r.ok)throw new Error('Fixture voice unavailable')
    window.listen=async(text,ctrl,stream=true,voiceId='testVoiceId')=>{
      const r=await fetch('/api/tts',{method:'POST',headers:{'content-type':'application/json'},
        signal:ctrl?.signal,body:JSON.stringify({voice:{provider:'elevenlabs',voiceId},text,stream})})
      if(!r.ok)throw new Error('response '+r.status)
      return r.body.getReader()
    }
    window.readAll=async reader=>{
      const out=[]
      for(;;){
        const {done,value}=await reader.read()
        if(done)return out
        out.push(...value)
      }
    }
  })
  const run=async fn=>{
    let timer
    try {return await Promise.race([
      page.evaluate(fn),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Playback did not finish')),15000)})
    ])} finally {clearTimeout(timer)}
  }
  const pair=await run(async()=>{
    const one=new AbortController(),two=new AbortController()
    const first=await listen('分句預覽',one)
    sources[0].write(3,4)
    const head=(await first.read()).value
    head[0]=0
    const second=await listen('分句預覽',two)
    const full=listen('分句預覽',null,false).then(readAll)
    const prefix=[...(await second.read()).value]
    one.abort()
    const after=await first.read().then(()=>'read',e=>e.name)
    sources[0].write(5,6)
    sources[0].end()
    const rest=await readAll(second)
    const cached=await readAll(await listen('分句預覽'))
    return {prefix,rest,full:await full,after,late:cached,calls:sources.length,cancelled:sources[0].aborted}
  })
  assert.deepEqual(pair,{prefix:[3,4],rest:[5,6],full:[3,4,5,6],after:'AbortError',late:[3,4,5,6],calls:1,cancelled:false})
  console.log('PASS first bytes, late subscriber, full response, independently cancellable, one provider call')
  assert.deepEqual(await run(async()=>{
    const a=await listen('同時停止'),b=await listen('同時停止')
    sources[1].write(7)
    await Promise.all([a.read(),b.read()])
    await a.cancel()
    const first=sources[1].aborted
    await b.cancel()
    return [first,sources[1].aborted,sources[1].cancelled,sources.length]
  }),[false,true,true,2])
  console.log('PASS stopping the last subscriber closes the provider')
  assert.deepEqual(await run(async()=>{
    const b=await listen('同時停止')
    sources[2].write(8)
    await b.read()
    sources[2].fail()
    const failure=await b.read().then(()=>false,()=>true)
    const c=await listen('同時停止')
    sources[3].write(9)
    sources[3].end()
    return [failure,sources.length,await readAll(c)]
  }),[true,4,[9]])
  console.log('PASS no cache entry for a cancelled or truncated response, no automatic resend')
  assert.deepEqual(await run(async()=>{
    const first=listen('完整語音',null,false).then(readAll)
    const second=listen('完整語音',null,false).then(readAll)
    while(sources.length<5)await new Promise(ok=>setTimeout(ok,10))
    sources[4].write(10,11,12)
    sources[4].end()
    return [await first,await second,sources.length]
  }),[[10,11,12],[10,11,12],5])
  console.log('PASS two full-file listeners share one synthesis')
  const idle=await run(async()=>{
    const live=await listen('讀取較慢')
    sources[5].write(11)
    const fast=await listen('讀取較慢')
    const playing=readAll(fast)
    for(let i=0;i<80;i++)sources[5].write(i)
    sources[5].end()
    const all=await playing,late=await readAll(live)
    return [all.length,late.length,all.join('.')===late.join('.'),late[0],late.at(-1),sources.length]
  })
  assert.deepEqual(idle,[81,81,true,11,79,6])
  console.log('PASS delayed reader catches up from shared bytes without missing a chunk')
  const expiry=await run(async()=>{
    localStorage.setItem('warmth.ai.timeout','5')
    const live=await listen('沒有音訊資料')
    const first=await live.read().then(()=>'received',e=>e.message)
    localStorage.removeItem('warmth.ai.timeout')
    return [sources[6].aborted,sources[6].cancelled,sources.length,first]
  })
  assert.deepEqual(expiry.slice(0,3),[true,true,7])
  assert.match(expiry[3],/太久/)
  console.log('PASS stalled audio expires once without a retry')
  assert.deepEqual(await run(async()=>{
    const one=await listen('尚未完成')
    const two=await listen('尚未完成',null,true,'otherVoice')
    document.dispatchEvent(new CustomEvent('yw:owner-leaving'))
    return [await one.read().catch(e=>e.name),await two.read().catch(e=>e.name),sources.length,
      sources[7].cancelled,sources[8].cancelled]
  }),['AbortError','AbortError',9,true,true])
  assert.deepEqual(errors,[])
  console.log('PASS distinct voices stay separate, owner departure aborts both')
}finally{await browser.close();srv.close()}

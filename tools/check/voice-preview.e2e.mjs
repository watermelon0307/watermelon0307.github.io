// Serve silence from loopback. Never ask a provider to produce audio.
import {localBrowser} from './browser-fixture.mjs'
import assert from 'node:assert/strict'
const {page,browser,srv,base}=await localBrowser({width:390,height:812},[],{mobileTouch:true})
const errors=[]
page.on('pageerror',e=>errors.push(e.name+':'+e.message.slice(0,120)))
async function boot(){
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_preview_test',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVoiceAPI&&window.WarmthOS?.homeReady,null,{timeout:45000})
}
try {
  await boot()
  await page.evaluate(()=>{
    const {db}=YWVecMemApp
    db.setSetting("yw:initMode","none")
    db.run("INSERT INTO characters(id,kind,name,data,pinned,created_at,updated_at) VALUES('preview','custom','預覽',?,1,1,1)",
      JSON.stringify({voice:{provider:'fish',voiceId:'local-fixture',voiceName:'測試音色',previewText:'你好'}}))
    const base=window.fetch
    window.calls=[]
    // MPEG-1 Layer III silent frames, no audio assets or remote clips.
    function silence(n){
      const buf=new Uint8Array(417*n)
      for(let i=0;i<n;i++)buf.set([0xff,0xfb,0x90,0],417*i)
      return buf
    }
    window.fetch=function(path,init){
      const url=new URL(path?.url||path,location.href)
      if(url.pathname==='/api/settings/voice') return Promise.resolve(Response.json({fishKey:'local-only'}))
      if(url.pathname!=='/api/tts')return base.call(this,path,init)
      const {stream,voice}=JSON.parse(init.body)
      if(voice.voiceId!=='local-fixture')throw Error('unexpected voice')
      const call={stream:!!stream,aborted:false,canceled:false,ended:false,at:performance.now()}
      calls.push(call)
      init.signal.addEventListener('abort',()=>{call.aborted=true},{once:true})
      if(window.slowPreview){
        const body=new ReadableStream({
          start(ctl){call.ctl=ctl;ctl.enqueue(silence(3))},
          pull(){call.draining=true},
          cancel(){call.canceled=true}
        },{highWaterMark:0})
        const res=new Response(body,{headers:{'content-type':'audio/mpeg'}})
        return window.slowPreview==='late'?new Promise(r=>call.release=()=>r(res)):Promise.resolve(res)
      }
      if(!stream){
        call.ended=true
        return Promise.resolve(new Response(silence(40),{headers:{'content-type':'audio/mpeg'}}))
      }
      return Promise.resolve(new Response(new ReadableStream({
        start(ctl){call.ctl=ctl;ctl.enqueue(silence(80))},
        cancel(){call.canceled=true}
      }),{headers:{'content-type':'audio/mpeg','x-yw-tts-stream':'1'}}))
    }
    WarmthOS.nav('Voice.html')
  })
  const frame=page.locator('iframe[src*="Voice.html"]:visible').last()
  const button='#main .vc[data-id=preview] [data-play]'
  await frame.contentFrame().locator(button).waitFor()
  const f=await (await frame.elementHandle()).contentFrame()
  assert.ok(f)
  await f.waitForFunction(()=>!!window.YWVoiceStream && !!window.YWVoicePick)
  const support=await f.evaluate(()=>{
    const Audio0=window.Audio
    window.started=[]
    window.audios=[]
    window.Audio=function(...args){
      const a=new Audio0(...args)
      audios.push(a)
      a.addEventListener('playing',()=>{
        const call=top.calls.at(-1)
        started.push({beforeEnd:!call.ended,time:Math.round(top.performance.now()-call.at)})
      },{once:true})
      return a
    }
    return {media:YWVoiceStream.supported(),audio:!!new Audio0().canPlayType('audio/mpeg')}
  })
  console.log('support',support)
  const listen=f.locator(button)
  const history=()=>page.evaluate(()=>calls.map(({stream,aborted,canceled,ended})=>({stream,aborted,canceled,ended})))
  const finish=()=>page.evaluate(()=>{const x=calls.at(-1);x.ended=true;x.ctl.close()})
  const start=()=>f.waitForFunction(()=>started.length>0&&audios.at(-1).currentTime>0.02,null,{timeout:6500})
  const active=()=>f.waitForFunction(()=>document.querySelector('[data-id=preview] [data-play]').dataset.st==='play')
  const idle=()=>f.waitForFunction(()=>document.querySelector('[data-id=preview] [data-play]').dataset.st==='')
  await listen.click()
  await page.waitForFunction(()=>calls.length===1)
  assert.equal((await history())[0].stream,support.media)
  if(support.media && support.audio){
    await start()
    await active()
    const before=await f.evaluate(()=>started[0])
    console.log('✓ playback before final chunk',before)
    assert.ok(before.beforeEnd)
    await finish()
    await idle()
    assert.equal((await history()).length,1)
    await listen.click()
    await active()
    await page.evaluate(()=>calls.at(-1).ctl.error(Error('offline')))
    await idle()
    assert.equal((await history()).length,2)
    assert.match(await f.locator('#toast').textContent(),/中斷/)
    await listen.click()
    await active()
    await f.evaluate(()=>window.dispatchEvent(new Event('wos:cover')))
    await idle()
    await page.waitForFunction(()=>calls.at(-1).canceled&&calls.at(-1).aborted)
    await f.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')))
    assert.equal((await history()).length,3)
  }else{
    if(support.media)await finish()
    await idle()
    console.log('✓ unsupported device uses the complete response')
  }
  // Force a decoder setup failure. It must reuse exactly the bytes already
  // received. Exercise the same code through the picker this time.
  const count=(await history()).length
  const existing=await f.evaluate(()=>{
    const old=audios.length
    window.MediaSource=class {static isTypeSupported(){return true};constructor(){throw Error('decoder unavailable')}}
    YWVoicePick.say('sample','試聽',{provider:'fish',voiceId:'local-fixture'},{keys:{fish:true}})
    return old
  })
  await page.waitForFunction(n=>calls.length===n+1,count)
  assert.equal((await history()).at(-1).stream,true)
  assert.equal(await f.evaluate(()=>audios.length),existing+1)
  await finish()
  await f.waitForFunction(n=>audios.length>=n+2,existing)
  if(support.audio)await f.waitForFunction(()=>audios.at(-1).currentTime>0)
  await f.evaluate(()=>YWVoicePick.stop())
  assert.equal((await history()).length,count+1)
  console.log('✓ decoder fallback uses one request, stop releases the player')
  const plain=await f.evaluate(()=>{
    const old=audios.length
    YWVoiceStream.supported=()=>false
    YWVoicePick.say('plain','完整音檔',{provider:'fish',voiceId:'local-fixture'},{keys:{fish:true}})
    return old
  })
  await f.waitForFunction(n=>audios.length===n+1,plain)
  assert.equal((await history()).length,count+2)
  assert.equal((await history()).at(-1).stream,false)
  await f.evaluate(()=>YWVoicePick.stop())
  console.log('✓ full file supported without MediaSource')
  // Simulate the local API delivering a complete-file Response whose
  // stream remains live after the request signal has been cancelled.
  const cancelled=[]
  for(const mode of ['draining','late'])for(const picker of [true,false]){
    await page.evaluate(mode=>{window.slowPreview=mode},mode)
    const initial=await f.evaluate(()=>audios.length)
    const tries=(await history()).length
    if(picker)await f.evaluate(()=>YWVoicePick.say('pending','換一段',{provider:'fish',voiceId:'local-fixture'},{keys:{fish:true}}))
    else await listen.click()
    await page.waitForFunction(({mode,tries})=>{
      const call=calls.at(-1)
      return calls.length===tries+1 && !!(mode==='late'?call.release:call.draining)
    },{mode,tries},{timeout:3500})
    if(picker)await f.evaluate(()=>YWVoicePick.stop())
    else {await listen.click();await idle()}
    if(mode==='late')await page.evaluate(()=>calls.at(-1).release())
    await page.waitForTimeout(100)
    const calls=await history(), last=calls.at(-1)
    cancelled.push({drained:last.canceled,signal:last.aborted,requests:calls.length-tries,players:(await f.evaluate(()=>audios.length))-initial})
    await page.evaluate(()=>{const x=window.calls.at(-1);if(!x.canceled)x.ctl.close()})
  }
  console.log('Cancelled library and picker previews',cancelled)
  assert.deepEqual(cancelled,Array(4).fill({drained:true,signal:true,requests:1,players:0}))
  await page.evaluate(()=>{window.slowPreview=false})
  // A reset while a media decoder is still opening can deadlock WebKit.
  // Exercise both event orders without relying on media hardware timing.
  const decisions=await f.evaluate(async()=>{
    function sample(){
      const a=new EventTarget()
      let src=true
      Object.assign(a,{readyState:0,networkState:2,NETWORK_LOADING:2,loads:0,pauses:0,
        hasAttribute(){return src},setAttribute(){src=true},removeAttribute(){src=false},
        pause(){this.pauses++},load(){this.loads++}})
      YWVoiceStream.release(a)
      if(!a.pauses||a.loads||src)throw Error("premature audio reset")
      return a
    }
    const ready=sample(),used=sample(),failed=sample()
    for(const a of [ready,used]){
      a.readyState=1
      a.dispatchEvent(new Event('loadedmetadata'))
    }
    used.setAttribute('src','replacement')
    failed.dispatchEvent(new Event('error'))
    await new Promise(done=>setTimeout(done,20))
    return [ready.loads,used.loads,failed.loads]
  })
  assert.deepEqual(decisions,[1,0,0])
  if (process.env.PREVIEW_STRESS) {
    const fast=await f.evaluate(async()=>{
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
      const previews=[]
      for(let i=0;i<60;i++){
        const count=audios.length
        YWVoicePick.say('plain','快速停止',{provider:'fish',voiceId:'local-fixture'},{keys:{fish:true}})
        for(let j=0;j<80 && count===audios.length;j++)await wait(0)
        if(audios.length!==count+1)throw Error('player not created')
        previews.push(audios.at(-1))
        await wait(i%12)
        YWVoicePick.stop()
        await wait(20)
      }
      await wait(1600)
      return previews.filter(a=>a.paused&&!a.hasAttribute('src')).length
    })
    assert.equal(fast,60)
    assert.equal((await history()).length,count+62)
    console.log('✓ 60 rapid starts and stops, no retained sources')
  }
  // Preview the unsaved voice sliders in their real mobile sheet. A
  // cloud character must not spend speech credits on the device sample.
  {
    const n=(await history()).length
    await f.evaluate(()=>{
      const synth=Object.assign(new EventTarget(),{
        rows:[],cancels:0,mode:'both',speaking:false,
        getVoices(){
          if(this.mode==='loading')return []
          const remote={name:'Cloud',lang:'zh-TW',localService:false}
          return this.mode==='remote'?[remote]:[remote,{name:'Local',lang:'zh-TW',localService:true}]
        },
        speak(u){this.rows.push(u);this.speaking=true},
        cancel(){this.cancels++;this.speaking=false},
        end(){this.speaking=false;this.rows.at(-1).onend()}
      })
      Object.defineProperty(window,'speechSynthesis',{value:synth,configurable:true})
      window.SpeechSynthesisUtterance=class {constructor(text){this.text=text}}
    })
    await f.locator('#main [data-act="go-call"]').click()
    await f.locator('#subMain [data-act="wcp-voice"]').click()
    const action=f.locator('dialog.wcp [data-action="pace"]')
    const speed=f.locator('dialog.wcp input[data-pref="speed"]')
    await speed.fill('1.15')
    await action.click()
    assert.equal(await action.getAttribute('aria-pressed'),'true')
    assert.match(await action.innerText(),/停止/)
    assert.equal(await page.locator('.ywt-hint:visible').count(),0)
    const first=await f.evaluate(()=>{
      const {voice,rate,pitch}=speechSynthesis.rows.at(-1)
      speechSynthesis.end()
      return {local:voice.localService,name:voice.name,rate,pitch}
    })
    assert.ok(first.local&&first.name==='Local'&&first.rate>1&&first.pitch>1,JSON.stringify(first))
    await f.waitForFunction(()=>speechSynthesis.rows.length===2)
    assert.ok(await f.evaluate(()=>speechSynthesis.rows[1].pitch<1))
    await action.click()
    assert.equal(await action.getAttribute('aria-pressed'),'false')
    assert.equal(await action.locator('svg').count(),1)
    await action.click()
    await speed.fill('0.9')
    assert.equal(await f.evaluate(()=>speechSynthesis.cancels),2)
    await f.evaluate(()=>speechSynthesis.mode='remote')
    await action.click()
    assert.match(await f.locator('dialog.wcp .wcp-feedback').innerText(),/裝置音色/)
    await f.evaluate(()=>speechSynthesis.mode='loading')
    await action.click()
    await f.evaluate(()=>{
      speechSynthesis.mode='both'
      speechSynthesis.dispatchEvent(new Event('voiceschanged'))
    })
    assert.ok(await f.evaluate(()=>speechSynthesis.rows.length===4&&speechSynthesis.rows[3].rate<1))
    // Compare the actual unsaved role settings with the same local voice.
    await action.click()
    await speed.fill('1')
    const contour=[]
    for(const key of ['light','natural','soft']){
      await f.locator('dialog.wcp select[data-pref="style"]').selectOption(key)
      await action.click()
      contour.push(await f.evaluate(()=>{
        const u=speechSynthesis.rows.at(-1)
        return {rate:u.rate,pitch:u.pitch,text:u.text,local:u.voice.localService}
      }))
      await action.click()
    }
    const [light,ordinary,soft]=contour
    assert.ok(contour.every(x=>x.local&&x.text===ordinary.text))
    assert.ok(light.rate>ordinary.rate&&ordinary.rate>soft.rate)
    assert.ok(light.pitch>ordinary.pitch&&ordinary.pitch>soft.pitch)
    await action.click()
    await f.locator('dialog.wcp [data-action="close"]').click()
    assert.deepEqual(await f.evaluate(()=>[speechSynthesis.cancels, WarmthRhythm.dna('preview').speed, WarmthRhythm.dna('preview').style]),[7,1,'natural'])
    assert.equal((await history()).length,n)
    console.log('✓ Device-only pace audition follows unsaved settings. Voice availability, stop, slider and close cleanup, no cloud TTS.')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close();srv.close()}

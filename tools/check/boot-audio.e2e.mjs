// Run the normal intro skip, then compare programmatic and trusted input.
// Observe the real HTML audio promises and the source changes. No audio
// stub, microphone, audio recording, remote data or external requests.
import assert from 'node:assert/strict'
import {localBrowser} from './browser-fixture.mjs'

const mode=process.env.AUDIO_GESTURE||'key'
assert(['key','tap','home'].includes(mode))
const {page,browser,srv,base}=await localBrowser({width:390,height:844},[],{mobileTouch:true})
const errors=[]
page.on('pageerror',e=>errors.push([e.name,e.message.slice(0,115),e.stack?.split('\n').slice(0,3)]))
try{
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.create.auto':'off','warmth.ost':'{"on":false}',yowen_session:JSON.stringify({id:'boot_audio',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
    const audit=window.gestures={auto:0,assigned:0,attempts:[],played:[],rejected:[]}
    const proto=HTMLMediaElement.prototype
    const desc=Object.getOwnPropertyDescriptor(proto,'src')
    Object.defineProperty(proto,'src',{...desc,set(src){
      if(this===window.__ywCallAud&&String(src).startsWith('blob:'))audit.assigned++
      return desc.set.call(this,src)
    }})
    // The OS handoff player tracks time. Exclude the independent iOS
    // voice pool, which additionally registers seek and buffering events.
    const tracked=new WeakSet()
    const listen=proto.addEventListener
    proto.addEventListener=function(type,...args){
      if(type==='timeupdate')tracked.add(this)
      if(type==='seeking')tracked.delete(this)
      return listen.call(this,type,...args)
    }
    const play=proto.play
    proto.play=function(...args){
      const kind=this===window.__ywCallAud?'call':tracked.has(this)&&this.src.startsWith('data:audio/wav')?'music':null
      const playing=play.apply(this,args)
      if(kind){
        audit.attempts.push(kind)
        playing.then(()=>audit.played.push(kind),err=>audit.rejected.push([kind,err.name]))
      }
      return playing
    }
    document.addEventListener('click',e=>{if(!e.isTrusted)audit.auto++},true)
  })
  await page.goto(base+'/index.html?fixture=audio',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady&&WarmthOS.visible,null,{timeout:45000})
  const home=page.frameLocator('.wos-win[data-page=Home] iframe').first()
  const open=home.locator('.hl-btn[aria-label*="App"]')
  await open.waitFor()
  // A programmatic click on an in-page control is also not a user gesture.
  const simulate=()=>{
    const button=document.createElement('button')
    button.type='button'
    document.body.append(button)
    button.click()
    for(const type of ['pointerdown','pointerup','touchend','keydown']){
      const ev=type==='keydown'?new KeyboardEvent(type,{key:'F13',code:'F13',bubbles:true}):
        type==='touchend'?Object.assign(new Event(type,{bubbles:true}),{touches:[],changedTouches:[]}):
        new PointerEvent(type,{pointerType:'touch',isPrimary:true,bubbles:true})
      button.dispatchEvent(ev)
    }
    button.remove()
  }
  await open.evaluate(simulate)
  await page.evaluate(simulate)
  const before=await page.evaluate(()=>{
    const player=window.__ywCallAud
    return {...gestures,idle:!!player && player.paused && !player.currentSrc && !player.hasAttribute('src')}
  })
  assert(before.auto>=1)
  assert.equal(before.idle,true)
  assert.equal(before.assigned,0)
  assert.deepEqual(before.attempts,[])
  if(mode==='home'){
    await open.tap()
    await home.locator('.hl-pane.on input').waitFor()
  }else if(mode==='key'){
    await page.keyboard.press('Tab')
  }else{
    // This button only receives the touch. It has no audio handlers.
    await page.evaluate(()=>{
      const button=document.createElement('button')
      button.id='gesture-target'
      button.textContent='測試輕觸'
      button.style.cssText='position:fixed;top:150px;left:40px;z-index:2147483647;width:140px;height:56px'
      document.body.append(button)
    })
    await page.locator('#gesture-target').tap()
  }
  await page.waitForFunction(homeOnly=>gestures.played.includes('music')&&
    (homeOnly||gestures.played.includes('call')),mode==='home',{timeout:10000})
  const after=await page.evaluate(()=>window.gestures)
  assert.equal(after.assigned,mode==='home'?0:1)
  if(mode!=='home'){
    assert.deepEqual(after.attempts.filter(k=>k==='call'),['call'])
    await page.waitForFunction(()=>window.YWAudioUnlock?.callReady?.(__ywCallAud)&&!__ywCallAud.src)
    assert.equal(await page.evaluate(()=>!!window.YWCall),false)
    await page.evaluate(()=>import('./yw-call-monitor.js').then(()=>{YWCall.unlock()}))
    await page.evaluate(simulate)
    await page.keyboard.press('Tab')
    const later=await page.evaluate(()=>window.gestures)
    assert.equal(later.assigned,1)
    assert.deepEqual(later.attempts.filter(k=>k==='call'),['call'])
  }
  assert.deepEqual(errors,[])
  console.log('✓',mode,'automatic clicks',before.auto,'trusted gesture playback',after.played.join(','))
}catch(error){
  console.log('Audio audit',mode,await page.evaluate(()=>window.gestures).catch(()=>null))
  throw error
}finally{
  await browser.close()
  srv.close()
}

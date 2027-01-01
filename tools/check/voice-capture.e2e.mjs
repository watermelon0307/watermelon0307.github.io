// Synthetic streams only. Nothing reaches a microphone, TTS service or wallet.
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
      yowen_session:JSON.stringify({id:'u_capture_test',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVoiceAPI&&window.WarmthOS?.homeReady,null,{timeout:45000})
}
try{
  await boot()
  await page.evaluate(()=>WarmthOS.nav('Voice.html'))
  await page.frameLocator('iframe[src*="Voice.html"]').last().locator('#main [data-act=go-call]').waitFor()
  const frame=page.frames().find(f=>f.url().includes('/os/Voice.html'))
  await frame.waitForFunction(()=>window.YWVoicePick && !document.hidden)
  const key='warmth.local.call.memory'
  const saved=()=>page.evaluate(k=>localStorage.getItem(k),key)
  await frame.locator('#main [data-act=go-call]').click()
  const toggle=frame.locator('#subMain [data-sw=mem]')
  await toggle.waitFor()
  assert.equal(await toggle.isChecked(),false)
  await page.evaluate(k=>{
    const p=Storage.prototype, get=p.getItem, set=p.setItem, del=p.removeItem
    window.memFailure='silent'
    p.setItem=function(key,value) {
      if(this===localStorage && key===k && window.memFailure==='silent')return
      return set.call(this,key,value)
    }
    p.removeItem=function(key) {
      if(this===localStorage && key===k && window.memFailure==='quota')throw new DOMException('Full','QuotaExceededError')
      return del.call(this,key)
    }
    p.getItem=function(key) {
      if(this===localStorage && key===k && window.memFailure==='blocked')throw new DOMException('Unavailable','SecurityError')
      return get.call(this,key)
    }
    window.restoreMemoryFixture=()=>{p.getItem=get;p.setItem=set;p.removeItem=del}
  },key)
  const hint=frame.locator('#callMemWarning')
  await toggle.click()
  assert.equal(await toggle.isChecked(),false,'a silently ignored opt-in cannot appear saved')
  assert.match(await hint.textContent(),/無法確認/)
  assert.equal(await saved(),null)
  await page.evaluate(()=>{window.memFailure=''})
  await toggle.click()
  assert.equal(await toggle.isChecked(),true)
  assert.equal(await saved(),'on')
  await page.evaluate(()=>{window.memFailure='quota'})
  await toggle.click()
  assert.equal(await toggle.isChecked(),false)
  assert.equal(await saved(),'on','storage failed to remove the old value')
  assert.equal(await page.evaluate(()=>WarmthCallContext.memoryPreference().on),false)
  assert.match(await hint.textContent(),/重試關閉/)
  await frame.locator('[data-act=up]').click()
  await frame.locator('#sub').waitFor({state:'hidden'})
  await frame.locator('#main [data-act=go-call]').click()
  await hint.locator('[data-act=mem-retry]').waitFor()
  assert.equal(await toggle.isChecked(),false,'reopening the pane cannot revive old consent')
  await page.evaluate(()=>{window.memFailure=''})
  await hint.locator('[data-act=mem-retry]').click()
  assert.equal(await saved(),null)
  assert.equal(await hint.textContent(),'')
  await page.evaluate(()=>{window.memFailure='blocked'})
  assert.equal(await page.evaluate(()=>WarmthCallContext.memoryPreference().on),false)
  await page.evaluate(()=>restoreMemoryFixture())
  await page.evaluate(k=>localStorage.setItem(k,'on'),key)
  await frame.waitForFunction(()=>document.querySelector('[data-sw=mem]')?.checked===true)
  await page.evaluate(k=>localStorage.removeItem(k),key)
  await frame.waitForFunction(()=>document.querySelector('[data-sw=mem]')?.checked===false)
  await frame.locator('[data-act=up]').click()
  await frame.locator('#sub').waitFor({state:'hidden'})
  console.log('✓ 通話記憶預設關閉，開啟失敗、關閉暫停、離開再試及同帳號設定變更已核對')
  const report=await frame.evaluate(async()=>{
    const wait=t=>new Promise(r=>setTimeout(r,t))
    const ready=async check=>{
      const limit=Date.now()+4000
      while (!check()) {if(Date.now()>limit)throw Error('wait for local picker');await wait(20)}
    }
    let mode='normal', starts=0, stops=0, requestCount=0, external=0
    const pending=[],streams=[],notes=[]
    const md={getUserMedia(){
      requestCount++
      if (mode==='denied') return Promise.reject(new Error('denied'))
      if (mode==='throws') throw Error('device unavailable')
      return new Promise(resolve=>pending.push(()=>{
        const stream={ended:0,getTracks:()=>[{stop(){stream.ended++}}]}
        streams.push(stream); resolve(stream)
      }))
    }}
    class Recorder {
      constructor(){
        if (mode==='constructor') throw Error('unsupported')
        this.state='inactive';this.mimeType='audio/webm'
      }
      start(){
        if (mode==='start') throw Error('cannot start')
        this.state='recording'
        starts++
        if (mode==='error') queueMicrotask(()=>this.onerror?.(new Event('error')))
      }
      stop(){
        if (this.state==='inactive') throw Error('already inactive')
        this.state='inactive'
        stops++
        if (mode==='silent') return
        queueMicrotask(()=>{
          this.ondataavailable?.({data:new Blob(['fixture'],{type:'audio/webm'})})
          this.onstop?.()
        })
      }
    }
    for(const scope of [top,window]){
      Object.defineProperty(scope.navigator,'mediaDevices',{value:md,configurable:true})
      Object.defineProperty(scope,'MediaRecorder',{value:Recorder,configurable:true})
    }
    const P=YWVoicePick
    const settings={name:'試音',keys:{fish:true},root:document.body,toast:t=>notes.push(t),
      api:async path=>{ if(path!=='/api/voices/caps') external++; return {ok:true,keys:{fish:true}} },
      fetch:async()=>{external++;throw Error('unexpected network')}}
    const click=(p,selector)=>{
      const b=p.el.querySelector(selector)
      if (!b) throw Error('Missing control '+selector+' '+p.tab)
      b.click()
    }
    const open=async inline=>{
      const p=inline?P.picker(document.body.appendChild(document.createElement('div')),settings):P.open(settings)
      await ready(()=>p.ready)
      click(p,'[data-vp=tab][data-vpi="4"]')
      return p
    }
    const check=(pass,msg)=>{if(!pass)throw Error(msg+' / '+JSON.stringify({starts,stops,requestCount,pending:pending.length,ends:streams.map(s=>s.ended)}))}
    const press=p=>click(p,'[data-vp=crec]')
    const grant=async(index=0)=>{check(pending[index],'permission request');pending.splice(index,1)[0]();await wait(20)}
    let p=await open()
    press(p)
    p.record()
    check(requestCount===1,'single pending request')
    click(p,'[data-vp=cancel-rec]')
    await grant()
    check(starts===0 && !p.cl.rec && streams[0].ended===1,'late grant after cancellation')
    press(p)
    P.close()
    await grant()
    check(starts===0 && streams.at(-1).ended===1,'late grant after close')
    p=await open()
    press(p)
    window.dispatchEvent(new Event('wos:cover'))
    window.dispatchEvent(new Event('wos:uncover'))
    press(p)
    await grant()
    check(starts===0 && streams.at(-1).ended===1 && !!p.cl.rec,'late grant cannot replace second request')
    await grant()
    check(starts===1 && streams.at(-1).ended===0,'record')
    click(p,'[data-vp=tab][data-vpi="0"]')
    check(stops===1 && !p.cl.rec && streams.at(-1).ended===1,'leave recording tab')
    P.close()
    p=await open()
    press(p)
    click(p,'[data-vp=cancel-rec]')
    press(p)
    await grant(1)
    const current=p.cl.rec
    await grant()
    check(current===p.cl.rec && streams.at(-1).ended===1,'late older permission after next recording')
    P.close()
    p=await open(true)
    press(p);await grant()
    p.el.remove()
    await wait(20)
    check(!p.cl.rec && streams.at(-1).ended===1,'inline removal')
    p.destroy()
    p=await open()
    const previous=new File(['previous'],'original.webm',{type:'audio/webm'})
    p.cl.file=p.cl.blob=previous;p.cl.secs=35;p.cl.consent=true
    for (mode of ['denied','throws','constructor','start','error','normal','silent']){
      press(p)
      if (pending.length) await grant()
      if (mode==='normal'||mode==='silent') press(p)
      await ready(()=>!p.cl.rec)
      check(p.cl.blob===previous && p.cl.file===previous && p.cl.secs===35 && p.cl.consent,'previous file preserved on '+mode)
      check(streams.every(x=>x.ended===1),'release after '+mode)
    }
    mode='normal'
    press(p);await grant()
    window.dispatchEvent(new Event('wos:cover'))
    check(!p.cl.rec && streams.at(-1).ended===1,'active recording on cover')
    window.dispatchEvent(new Event('wos:uncover'))
    let signal
    P.say('fixture','測試',{provider:'fish',voiceId:'fixture'},{keys:{fish:true},fetch:(url,init)=>{
      signal=init.signal
      return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true}))
    }})
    await ready(()=>signal)
    window.dispatchEvent(new Event('wos:cover'))
    check(signal.aborted,'cancel preview in transit')
    window.dispatchEvent(new Event('wos:uncover'))
    press(p);await grant()
    await wait(10100)
    press(p)
    await ready(()=>!p.cl.rec)
    check(p.cl.blob!==previous && p.cl.blob?.size>0 && p.cl.file===null && p.cl.secs>=10,'completed take')
    check(!p.cl.consent && p.el.querySelector('[data-vp=cgo]').disabled,'no consent inferred')
    const draft=await open(true)
    draft.cl.file=draft.cl.blob=previous
    draft.cl.consent=true
    press(p)
    top.document.dispatchEvent(new Event('yw:owner-leaving'))
    await grant()
    check(!draft.cl.blob && draft.el.childElementCount===0 && !draft.cl.consent,'inline draft removed')
    check(!p.cl.rec && !p.cl.blob && streams.every(x=>x.ended===1),'owner change')
    return {starts,stops,streams:streams.length,requests:requestCount,external,notes:notes.length}
  })
  console.log('✓ late, refused and revoked access, hidden app, closed and detached pickers, previews, recovery',report)
  assert.equal(report.external,0)
  assert.equal(report.starts,report.stops)
  assert.equal(report.streams,report.requests-2)
  assert.deepEqual(errors,[])
} finally{await browser.close();srv.close()}

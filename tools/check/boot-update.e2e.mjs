// Actual browser HEAD and navigation requests. Hold the HEAD response to
// exercise an update detected while the user leaves Home or starts typing.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {localBrowser} from './browser-fixture.mjs'
const mode=process.env.BOOT_UPDATE||'write'
const start='Sat, 03 Jan 2026 13:00:00 GMT',later='Sat, 03 Jan 2026 13:05:00 GMT'
const html=await readFile(new URL('../../index.html',import.meta.url))
let request,proceed,finish,docs=0,heads=0,abandoned=false
const asked=new Promise(resolve=>request=resolve)
const hold=new Promise(resolve=>proceed=resolve)
const sent=new Promise(resolve=>finish=resolve)
const engine=Promise.withResolvers(),retry=Promise.withResolvers(),stopped=Promise.withResolvers()
const leaving=Promise.withResolvers(),destination=Promise.withResolvers(),cancelled=Promise.withResolvers()
let engineHeld=false
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{
  mobileTouch:true,
  async serve(req,res,path){
    if(path==='finished.html'){
      leaving.resolve()
      await destination.promise
      res.writeHead(200,{'content-type':'text/html; charset=utf-8'}).end('<title>完成</title>')
      return true
    }
    if(path==='yw-sqlite.wasm'&&mode==='engine'&&docs<2){
      engineHeld=true
      await engine.promise
    }
    if(path!=='index.html')return
    const headers={'content-type':'text/html; charset=utf-8','cache-control':'no-store'}
    if(req.method==='HEAD'){
      ++heads
      if(heads===2)retry.resolve()
      const number=heads
      res.on('close',()=>{
        if(!res.writableEnded){
          abandoned=true
          if(number===1)cancelled.resolve()
          if(number===2)stopped.resolve()
        }
      })
      request()
      await hold
      if(!res.destroyed)res.writeHead(200,{...headers,'last-modified':later}).end()
      finish()
    }else{
      docs++
      res.writeHead(200,{...headers,'last-modified':docs>1?later:start}).end(html)
    }
    return true
  }
})
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
async function deadline(promise,ms,message){
  let timer
  try{
    return await Promise.race([promise,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error(message)),ms)
    })])
  }finally{clearTimeout(timer)}
}
try{
  // Use a passive page notification in the idle case. Calling
  // page.evaluate before releasing the HEAD can count as user activation.
  let report,done,count=0
  const idlePage=new Promise(resolve=>report=resolve)
  const idleResult=new Promise(resolve=>done=resolve)
  page.on('console',m=>{
    const mark=/^boot-checked:(\d+(?:\.\d+)?)$/.exec(m.text())
    if(mark){
      if(count++===0)report(mark[1])
      else done('navigation')
    }
    if(m.text().startsWith('boot-bar'))done(m.text())
  })
  await page.addInitScript(mode=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.create.auto':'off','warmth.ost':'{"on":false}',yowen_session:JSON.stringify({id:'boot_update',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
    window.didBoot=String(performance.timeOrigin)
    const bar=new MutationObserver(()=>{
      if(document.querySelector('#yw-upd [role=status]')){
        bar.disconnect()
        console.info('boot-bar '+JSON.stringify({active:navigator.userActivation?.hasBeenActive,depth:window.WarmthOS?.depth}))
      }
    })
    bar.observe(document,{childList:true,subtree:true})
    const check=setInterval(()=>{
      if(window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady&&WarmthOS.visible){
        clearInterval(check)
        if (['pending','failed'].includes(mode) && !sessionStorage.injected) {
          // Keep the page free of synthetic activation. Hold the real
          // writer once, then allow the same SQL snapshot to be retried.
          sessionStorage.injected='yes'
          const {db}=YWVecMemApp,raw=db.raw,write=raw.writeSnapshot
          const start=__yuwenLocal.prepareUpdate
          let release
          const wait=new Promise(resolve=>{release=resolve})
          raw.writeSnapshot=async function(...args){
            await wait
            if (mode==='failed') return false
            return write.apply(this,args)
          }
          window.retryDisk=()=>{raw.writeSnapshot=write}
          db.setSetting('startup-checkpoint','保留這一筆')
          __yuwenLocal.flush().catch(()=>{})
          __yuwenLocal.prepareUpdate=function(active){
            sessionStorage.checked='yes'
            setTimeout(release,300)
            return start(active)
          }
        }
        console.info('boot-checked:'+window.didBoot)
      }
    },40)
  },mode)
  const ready=()=>page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady&&WarmthOS.visible,null,{timeout:45000})
  await page.goto(base+'/index.html?fixture=update',{waitUntil:'domcontentloaded'})
  if(mode==='engine'){
    // Real SQLite bytes are held until the startup window has elapsed.
    // Nothing may probe for a release or replace a partially opened save.
    await page.waitForFunction(()=>window.WarmthOS&&document.getElementById('boot')?.dataset.startupStage==='engine')
    await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,2000)))
    assert.equal(engineHeld,true)
    assert.equal(heads,0,'no update request while the local engine is still starting')
    assert.equal(docs,1)
    engine.resolve()
  }
  const initial=await deadline(idlePage,45000,'Home did not appear')
  if(mode!=='move'){
    await deadline(asked,16000,'No HEAD')
    assert.equal(heads,1)
  }
  if(mode==='move'||mode==='moving'){
    // Navigate just before the scheduled check or after the HEAD reaches
    // the origin. Hold the destination open past the old page's deadline.
    const next=page.goto(base+'/finished.html',{waitUntil:'domcontentloaded'})
    try{
      await deadline(leaving.promise,8000,'No destination')
      if(mode==='moving'){
        await deadline(cancelled.promise,5000,'Pending update request not cancelled')
        proceed()
        await sent
      }else{
        await new Promise(resolve=>setTimeout(resolve,2300))
      }
    }finally{
      destination.resolve()
      await next
    }
    assert.equal(heads,mode==='move'?0:1,'no checks after navigation begins')
    assert.equal(docs,1)
    assert.equal(await page.title(),'完成')
    assert.equal(await Promise.race([idleResult,Promise.resolve('no update')]),'no update')
  }else{
    const banner=page.getByRole('status').filter({hasText:'餘溫更新了'})
    const outcome=()=>page.waitForFunction(value=>window.didBoot!==value||
      [...document.querySelectorAll('#yw-upd [role=status]')].some(b=>b.innerText.includes('餘溫更新了')),initial)
    let field,draft
    const slow=['slow','slowleave','twice'].includes(mode)
    if(slow){
      await deadline(retry.promise,16500,'No bounded retry')
      assert.equal(heads,2)
      if(mode==='slowleave')await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')))
      if(mode==='twice'){
        await deadline(stopped.promise,15000,'Retry never stopped')
        // Let a third, unintended retry reach the server before checking.
        await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,1800)))
        assert.equal(heads,2)
      }
    }else if(mode==='write'){
      await page.evaluate(()=>WarmthOS.nav('Workspace.html',{}))
      field=page.frameLocator('.wos-win.top.ready iframe[src*="Workspace.html"]').locator('#ws-s')
      draft='未寫完的隨手記'
      await field.fill(draft)
    }else if(mode==='find'){
      const home=page.frameLocator('.wos-win[data-page=Home] iframe').first()
      await home.locator('.hl-btn[aria-label*="App"]').tap()
      field=home.locator('.hl-pane.on input')
      draft='暫存的搜尋詞'
      await field.fill(draft)
    }else if(mode==='reconnect'){
      await page.context().setOffline(true)
      await page.waitForFunction(()=>navigator.onLine===false)
    }else if(mode==='home'||mode==='engine'){
      await page.keyboard.press('Tab')
    }else if(mode==='leave'){
      await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')))
    }else assert.ok(['quiet','pending','failed'].includes(mode))
    proceed()
    await sent
    if(mode==='reconnect'){
      assert.equal(docs,1)
      await page.context().setOffline(false)
    }
    if(mode==='leave'||mode==='slowleave'||mode==='twice'){
      // A HEAD may have already finished at the network boundary. Neither
      // outcome should navigate after an owner handoff or the final timeout.
      await page.waitForFunction(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))
      assert.equal(await banner.count(),0)
      assert.equal(await page.evaluate(()=>window.didBoot),initial)
      assert.equal(docs,1)
    }else{
      if(mode==='quiet'||mode==='pending'){
        const result=await deadline(idleResult,25000,'No passive result')
        assert.equal(result,'navigation')
        await ready()
        assert.equal(docs,2)
        assert.notEqual(await page.evaluate(()=>window.didBoot),initial)
        assert.equal(await page.evaluate(()=>sessionStorage.getItem('warmth.reloadFor')),String(Date.parse(later)))
      }else{
        await outcome()
        assert.equal(docs,1)
        assert.equal(await page.evaluate(()=>window.didBoot),initial)
        if(field)assert.equal(await field.inputValue(),draft)
        if(mode==='reconnect'||mode==='slow')assert.equal(heads,2)
        await banner.waitFor()
        if (mode==='failed') {
          assert.equal(await page.evaluate(()=>sessionStorage.checked==='yes' && YWVecMemApp.db.raw.saveFailed),true)
          await page.evaluate(()=>window.retryDisk())
        }
        await page.locator('#yw-upd .go').click()
        await page.waitForFunction(value=>window.didBoot!==value,initial)
        await ready()
        assert.equal(docs,2)
      }
    }
  }
  if(['pending','failed'].includes(mode)) {
    assert.deepEqual(await page.evaluate(()=>[sessionStorage.checked,YWVecMemApp.db.getSetting('startup-checkpoint')]),['yes','保留這一筆'])
  }
  assert.deepEqual(errors,[])
  console.log('✓ update check',mode,{docs,heads,abandoned})
}catch(e){
  console.log('Update fixture',mode,{heads,docs,errors,abandoned},await page.evaluate(()=>({
    state:document.readyState,frame:!!window.WarmthOS?.homeReady,visible:!!window.WarmthOS?.visible,
    caller:!!window.__yuwenLocal?.ok,boot:document.getElementById('boot')?.dataset?.startupStage,
    timing:window.didBoot
  })).catch(()=>null))
  throw e
}finally{
  engine.resolve()
  destination.resolve()
  proceed()
  await browser.close()
  srv.close()
}

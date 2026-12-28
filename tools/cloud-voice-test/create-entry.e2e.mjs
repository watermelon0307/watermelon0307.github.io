// Exercise the first Create hint before and after its real JS arrives.
// There is no cloud connection or TTS request in this test.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const off=process.env.ENTRY_HINT_OFF==='1'
const {page,browser,base,srv}=await localBrowser({width:Number(process.env.ENTRY_WIDTH||820),height:1060})
const errors=[]
let resume
const held=new Promise(resolve=>{resume=resolve})
try {
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(origin=>{
    if(location.origin!==origin||top!==window)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1')
    localStorage.setItem('warmth.create.auto','off')
    localStorage.setItem('yowen_session',JSON.stringify({id:'tut',nick:'測試',login:'test'}))
  },new URL(base).origin)
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady&&window.YWTutorial,null,{timeout:60000})
  await page.evaluate(async()=>{await YWTutorial.ready})
  let intercepted=false
  await page.route(/\/os\/create\.js(?:\?|$)/,async route=>{
    intercepted=true
    await held
    await route.continue()
  })
  await page.evaluate(()=>{WarmthOS.nav('Create.html')})
  await page.waitForFunction(()=>WarmthOS.current==='Create',null,{timeout:12000})
  // Hold beyond the hint delay. Only the loaded entry view can show a tip.
  await page.waitForTimeout(2200)
  const during=await page.evaluate(()=>({
    seen:!!YWTutorial.state().seen.Create,
    visible:!!document.querySelector('.ywt-hint.on'),
    ready:!!document.querySelector('.wos-win.top iframe')?.contentWindow?.YWCreate
  }))
  console.log('While the Create script was held',JSON.stringify({intercepted,...during}))
  if(off)await page.evaluate(()=>YWTutorial.setHints(false))
  resume()
  const frame=page.frameLocator('.wos-win.top[data-page=Create] iframe')
  await frame.locator('[data-act=quick]').waitFor({state:'visible',timeout:30000})
  assert.equal(intercepted,true)
  assert.deepEqual(during,{seen:false,visible:false,ready:false})
  if(off){
    await page.waitForTimeout(1800)
    assert.equal(await page.locator('.ywt-hint.on').count(),0)
    assert.equal(await page.evaluate(()=>!!YWTutorial.state().seen.Create),false)
  }else{
    await page.locator('.ywt-hint.on').waitFor({state:'visible',timeout:10000})
    assert.equal(await page.evaluate(()=>!!YWTutorial.state().seen.Create),true)
    await frame.locator('[data-act=quick]').click()
    await page.locator('.ywt-hint').waitFor({state:'detached'})
    await frame.locator('[data-f=name]').waitFor()
    assert.equal(await page.locator('.ywt-hint.on').count(),0)
  }
  assert.deepEqual(errors,[])
  console.log('✓ First Create hint waits for the actual choices and stays clear of the form', {off})
}finally{
  resume()
  await browser.close()
  srv.close()
}

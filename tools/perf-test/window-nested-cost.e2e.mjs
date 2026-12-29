// Reducing effects must not force an expensive inner app to reload after
// every short visit to the library. All screens here are real local pages.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'

const {browser,page,base,srv}=await localBrowser({width:390,height:844})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
let release
const hold=new Promise(resolve=>{release=resolve})
try {
  page.setDefaultTimeout(25000)
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    Object.defineProperty(navigator,'deviceMemory',{value:8})
    Object.defineProperty(navigator,'hardwareConcurrency',{value:2})
    Object.defineProperty(navigator,'connection',{value:null})
    localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:'balanced',preload:false}))
    localStorage.setItem('warmth.fx.trans','off')
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1')
    sessionStorage.setItem('warmth.intro.session','1')
    localStorage.setItem('warmth.create.auto','off')
    localStorage.setItem('yowen_session',JSON.stringify({id:'cache_inner',login:'local',nick:'視窗測試'}))
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady)
  assert.ok(await page.evaluate(()=>WarmthFluid.policy.adaptive))
  let loads=0
  await page.route(base+'/chizu/index.html*',async r=>{
    ++loads
    await hold
    await r.continue()
  })
  const notes='Chizu.html#/notes?view=memo'
  async function open(url) {
    assert.ok(await page.evaluate(url=>WarmthOS.nav(url),url))
    await page.waitForFunction(name=>document.querySelector('.wos-win.top.ready')?.dataset.page===name &&
      !document.querySelector('.wos-moving'),url.split('.')[0])
  }
  async function park(){
    await page.evaluate(()=>WarmthOS.home())
    await page.waitForFunction(()=>WarmthOS.depth===0 && [...document.querySelectorAll('.wos-win')].every(el=>
      el.classList.contains('top')||el.classList.contains('warm')))
    const cached=await page.evaluate(()=>[...document.querySelectorAll('.wos-win.warm')].map(el=>el.dataset.page))
    assert.ok(cached.length<=4)
    return cached
  }
  await open(notes)
  await page.waitForFunction(()=>document.querySelector('.wos-win.top iframe').contentDocument.querySelector('#ch-app iframe'))
  await page.waitForTimeout(800)
  release()
  const memo=page.frameLocator('.wos-win.top iframe').frameLocator('#ch-app iframe').locator('.nt-memo input[aria-label]')
  await memo.waitFor()
  await memo.fill('保留這一頁')
  await park()
  for(const url of [notes,'Album.html','Album.html','WorldBook.html','WorldBook.html','Clock.dc.html','Clock.dc.html']){
    await open(url)
    await park()
  }
  await open('Settings.dc.html')
  const cached=await park()
  console.log('parked after pressure',cached)
  assert.ok(cached.includes('Chizu'))
  await open(notes)
  assert.equal(await memo.inputValue(),'保留這一頁')
  assert.equal(loads,1)
  await park()
  assert.deepEqual(await page.evaluate(()=>{
    WarmthFluid.save({...WarmthFluid.config,lowMemory:true})
    return [...document.querySelectorAll('.wos-win.warm')].map(el=>el.dataset.page)
  }),['Chizu'])
  assert.deepEqual(errors,[])
  console.log('PASS late nested controls, adaptive mode, actual memo input and memory trim')
}finally{release();await browser.close();srv.close()}

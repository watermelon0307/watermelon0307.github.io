// Isolate session restoration on loopback. Never contact an auth provider.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
let unavailable=''
const {page,base,browser,srv}=await localBrowser({width:360,height:716},[],{
  serve(req,res,path) {
    if(path===unavailable) {
      res.writeHead(503,{'content-type':'text/plain','cache-control':'no-store'}).end()
      return true
    }
    if(path!=='yowen-supabase.js')return
    res.writeHead(200,{'content-type':'text/javascript','cache-control':'no-store'})
    res.end(`window.YowenSupabaseAuth={create:()=>({
      restore:()=>new Promise(ok=>{window.resumeSession=()=>ok({id:'u_login',login:'local@example.test',nick:'測試'})}),
      subscribe:async()=>{}
    })}`)
    return true
  }
})
try {
  const errors=[]
  page.on('pageerror',err=>errors.push(err.name))
  let probes=0, relayProbes=0
  await page.route(url=>url.origin!==base,route=>{
    if(new URL(route.request().url()).pathname==='/functions/v1/llm')probes++
    if(new URL(route.request().url()).pathname==='/functions/v1/mcp')relayProbes++
    return route.abort()
  })
  await page.addInitScript(()=>{
    if(window!==top)return
    if(!sessionStorage.getItem('seeded')){
      sessionStorage.setItem('seeded','1')
      for(const [k,v] of Object.entries({
        'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.lang':'zh-Hant',
        'warmth.beta.welcome.v1':'1','warmth.create.auto':'off','warmth.guide.offer.v1':'1',
        yowen_session:JSON.stringify({id:'u_login',login:'local@example.test',nick:'測試'}),
        yowen_supabase_auth_v1:JSON.stringify({user:{id:'u_login'},refresh_token:'test-only'})
      }))localStorage.setItem(k,v)
    }
    const schedule=window.setTimeout
    window.wakeups=[]
    window.setTimeout=function(fn,ms,...args){
      if(fn?.name==='boot')wakeups.push([ms,performance.now()])
      return schedule(fn,ms,...args)
    }
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.resumeSession&&document.querySelector('.yid-gate')&&
    window.WarmthOS&&window.__yuwenLocal?.ok&&document.querySelector('#root')?.children.length&&
    !document.documentElement.classList.contains('wos-boot'),null,{timeout:35000})
  // Hold the gate past the service warmup. A cached name or a refresh
  // hint is not an active account for a background service.
  await page.waitForTimeout(1750)
  assert.equal(probes,0)
  assert.equal(relayProbes,0,'no relay probe before account handoff')
  const waiting=await page.evaluate(()=>[
    !!YowenID.session()?.id,WarmthOS.visible,
    !!document.querySelector('iframe[src*="Home.dc.html"]'),wakeups.filter(x=>x[0]===700).length
  ])
  console.log('Session pending, visible, home, timer checks',waiting)
  assert.deepEqual(waiting.slice(0,3),[false,false,false])
  const start=await page.evaluate(()=>{const at=performance.now();resumeSession();return at})
  await page.waitForFunction(()=>WarmthOS.visible&&WarmthOS.homeReady&&YowenID.session().id==='u_login'&&
    !document.querySelector('.yid-gate,#wos-splash'),null,{timeout:45000})
  const wakes=await page.evaluate(t=>wakeups.filter(x=>x[1]>=t).map(([delay,time])=>[delay,Math.round(time-t)]),start)
  console.log('Boot timers requested after gate closed',wakes)
  assert.equal(waiting[3],0)
  assert.equal(wakes[0]?.[0],0)
  assert.deepEqual(errors,[])
  for(const path of ['yowen-id.js','yowen-auth-config.js']){
    unavailable=path
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
    await page.locator('#wos-stuck').waitFor({timeout:13000})
    assert.match(await page.locator('#wos-stuck .s').textContent(),/登入/)
    assert.equal(await page.locator('iframe[src*="Home.dc.html"]').count(),0)
    assert.ok(await page.locator('#wos-stuck button.go').isVisible())
    assert.ok(await page.evaluate(()=>!!localStorage.getItem('yowen_session')))
  }
  unavailable=''
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('#wos-stuck button.go').click()])
  await page.waitForFunction(()=>!!window.resumeSession,null,{timeout:20000})
  await page.evaluate(()=>resumeSession())
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&WarmthOS.visible&&
    !document.querySelector('#wos-stuck,.yid-gate,#wos-splash'),null,{timeout:45000})
  assert.equal(probes,0,'inactive or missing authentication never warmed the model')
  assert.equal(relayProbes,0,'a desktop with no active relay needs no health request')
  assert.deepEqual(errors,[])
  console.log('✓ no premature desktop, immediate wake after restore and a recoverable error for missing auth code')
} finally {
  await browser.close()
  srv.close()
}

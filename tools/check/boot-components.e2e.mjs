// Loopback assets and a disposable browser profile. All stored data is
// synthetic. Requests that succeed receive the actual released JS files.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {localBrowser} from './browser-fixture.mjs'

const manifest=await readFile(new URL('../../index.html',import.meta.url),'utf8')
const build=manifest.match(/name="yw-build" content="([a-z0-9._-]+)"/i)[1]

const routes=['yw-music-api.js','yw-cohab-core.js','yw-cohab-api.js','yw-cover-api.js']
const engines=['yw-agency.js','yw-human-sense.js']
const keys=['os/moments-feed.js','os/moments-stories.js','os/favorites.js',...routes,...engines]
const firstQuery=path=>engines.includes(path)?'?v='+manifest.split('./'+path+'?v=')[1].split('"')[0]:''
const requests=(expected,core=[1,1])=>assert.deepEqual(keys.map(k=>counts.get(k)||0),[...expected,...core])
let counts=new Map(),mode='normal',release
const gate=new Promise(done=>{release=done})
const {browser,page,base,srv}=await localBrowser({width:320,height:640},[],{
  mobileTouch:true,
  async serve(req,res,path,type){
    if(!keys.includes(path))return
    const n=(counts.get(path)||0)+1
    assert.equal(new URL(req.url,'http://localhost').search,n===1?firstQuery(path):'?v='+build)
    counts.set(path,n)
    const headers={'content-type':type,'cache-control':'no-store'}
    if(mode==='stale' && n===1 && (path===keys[0] || path===routes[0])){
      // The browser has cached a script from another build that loads
      // without a syntax error, but cannot install the required routes.
      res.writeHead(200,{'content-type':type,'cache-control':'public,max-age=300'})
      res.end('/* earlier incomplete response */')
      return true
    }
    if(mode==='lost'&&path===keys[0]||mode==='optional'&&keys.slice(1,3).includes(path)||mode==='once'&&n===1||
      mode==='missing:'+path||mode==='music'&&path===routes[0]&&n===1||
      (mode==='feed'||mode==='switch')&&path===keys[0]&&n===1){
      res.writeHead(503,headers).end('private-failure-marker')
      return true
    }
    if(mode==='switch'&&path===keys[0]&&n===2)
      await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')))
    if(mode==='held'&&path===routes[3])await gate
    const data=await readFile(new URL('../../'+path,import.meta.url))
    res.writeHead(200,headers).end(data)
    return true
  }
})
const errors=[]
page.on('pageerror',e=>errors.push([mode,e.name,e.message?.slice(0,220),e.stack?.slice(0,232)]))
const navigate=async kind=>{
  mode=kind
  counts=new Map()
  await page.goto(base+'/index.html?fixture=boot-assets',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupFailed==='yes'||
    window.WarmthOS?.homeReady&&window.__yuwenLocal?.ok&&!!window.YWVecMemApp?.db,null,{timeout:45000})
  const result=await page.evaluate(()=>({
    failed:document.getElementById('boot')?.dataset.startupStage??null,
    feed:!!window.WarmthMomentsFeed?.install,stories:!!window.WarmthMomentsStories?.publicItems,
    favorites:!!window.WarmthFavorites?.watchMessages,
    installed:!!window.YWMomentsFeed,
    loaded:!!window.__yuwenLocal?.ok,app:!!window.YWVecMemApp?.db,
    saved:window.YWVecMemApp?.db?.getSetting('boot-assets-v1',null)??null
  }))
  console.log(kind,Object.fromEntries(counts),result)
  return result
}
try{
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.create.auto':'off','warmth.ost':'{"on":false}',yowen_session:JSON.stringify({id:'u_boot_assets',login:'local',nick:'測試'})
    }))localStorage.setItem(key,value)
  })
  const ready={failed:null,feed:true,stories:true,favorites:true,installed:true,loaded:true,app:true,saved:null}
  const use=kind=>page.evaluate(async kind=>{
    // Read a local boolean, or hit validation with an unknown ID. No model,
    // voice, stored upload, or real third-party service is involved.
    const url=kind==='music'?'/api/sing/status':
      kind==='cover'?'/api/characters/__unavailable__/cover-msg':'/api/cohab/__unavailable__'
    const result=await Promise.all(Array.from({length:3},async()=>{
      const response=await fetch(url,kind==='cover'?{method:'POST',body:'{}'}:{})
      const data=await response.json()
      assertResult(data)
      return response.status
    }))
    function assertResult(v) {
      if(JSON.stringify(v).includes('private-failure-marker'))throw Error('Raw module error escaped')
      if(kind==='music'&&!v.error&&typeof v.key!=='boolean')throw Error('Expected local configuration status')
    }
    return result
  },kind)
  const statuses=code=>Array(3).fill(code)
  assert.deepEqual(await navigate('normal'),ready)
  requests([1,1,1,0,0,0,0])
  await page.evaluate(async()=>{
    YWVecMemApp.db.setSetting('boot-assets-v1','初次開啟')
    await __yuwenLocal.flush()
  })
  ready.saved='初次開啟'
  assert.deepEqual(await use('music'),statuses(200))
  requests([1,1,1,1,0,0,0])
  assert.deepEqual(await use('cohab'),statuses(404))
  assert.deepEqual(await use('cover'),statuses(404))
  assert.deepEqual(await use('music'),statuses(200))
  requests([1,1,1,1,1,1,1])
  assert.deepEqual(await navigate('music'),ready)
  requests([1,1,1,0,0,0,0])
  assert.deepEqual(await use('music'),statuses(200))
  requests([1,1,1,2,0,0,0])
  assert.deepEqual(await navigate('feed'),ready)
  requests([2,1,1,0,0,0,0])
  assert.deepEqual(await navigate('once'),ready)
  requests([2,2,2,0,0,0,0],[2,2])
  assert.deepEqual(await navigate('optional'),{...ready,stories:false,favorites:false})
  requests([1,2,2,0,0,0,0])
  for(const path of engines){
    const unavailable=await navigate('missing:'+path)
    assert.deepEqual([unavailable.failed,unavailable.app,unavailable.installed,unavailable.loaded],['app',false,false,false])
    requests([1,1,1,0,0,0,0],engines.map(k=>k===path?2:1))
  }
  for(const path of routes){
    const unavailable=await navigate('missing:'+path)
    assert.deepEqual(unavailable,ready)
    requests([1,1,1,0,0,0,0])
    const kind=path===routes[0]?'music':path===routes[3]?'cover':'cohab'
    assert.deepEqual(await use(kind),statuses(503))
    assert.equal(counts.get(path),2)
    assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('boot-assets-v1',null)),'初次開啟')
    mode='recovered'
    assert.deepEqual(await use(kind),statuses(kind==='music'?200:404))
    assert.equal(counts.get(path),3)
    if(kind==='cohab')assert.equal(counts.get(path===routes[1]?routes[2]:routes[1]),1)
  }
  const switched=await navigate('switch')
  assert.deepEqual([switched.feed,switched.failed,switched.app,switched.loaded],[true,'app',false,false])
  const failed=await navigate('lost')
  assert.equal(failed.failed,'app')
  assert.deepEqual([failed.feed,failed.installed,failed.loaded,failed.app],[false,false,false,false])
  requests([2,1,1,0,0,0,0])
  const msg=await page.locator('#boot .boot-msg[role=alert]').textContent()
  assert.match(msg,/請重新整理/)
  assert.doesNotMatch(msg,/private-failure-marker|u_boot_assets|初次開啟/)
  assert.deepEqual(await navigate('normal'),ready)
  requests([1,1,1,0,0,0,0])
  assert.deepEqual(await navigate('stale'),ready)
  requests([2,1,1,0,0,0,0])
  assert.deepEqual(await use('music'),statuses(200))
  requests([2,1,1,2,0,0,0])
  // Two callers can share the same module. Aborting one only stops its
  // action, and changing owner during import stops the remaining write.
  assert.deepEqual(await navigate('held'),ready)
  const asked=page.waitForRequest(r=>r.url().endsWith('/yw-cover-api.js'),{timeout:10000})
  try{
    await page.evaluate(()=>{
      const send=async signal=>{
        try{
          const r=await fetch('/api/characters/__unavailable__/cover-msg',{method:'POST',body:'{}',signal})
          return r.status
        }catch(error){return error.name}
      }
      window.stopOptional=new AbortController()
      window.cancelOptional=send(stopOptional.signal)
      window.oldOptional=send()
    })
    await asked
    const outcome=await page.evaluate(async()=>{
      stopOptional.abort()
      let timer
      try{return await Promise.race([cancelOptional,new Promise(ok=>{timer=setTimeout(()=>ok('still pending'),3000)})])}
      finally{clearTimeout(timer)}
    })
    assert.ok([499,'AbortError'].includes(outcome),String(outcome))
    await page.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'u_different',login:'other'})))
  }finally{release()}
  assert.equal(await page.evaluate(()=>oldOptional),409)
  requests([1,1,1,0,0,0,1])
  assert.deepEqual(errors,[])
  console.log('✓ Required and optional assets retry independently, including a stale HTTP cache. An unavailable app leaves the desktop and existing records intact.')
}finally{await browser.close();srv.close()}

// Loopback assets and a disposable browser profile. All stored data is
// synthetic. Requests that succeed receive the actual released JS files.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {localBrowser} from './browser-fixture.mjs'

const keys=['os/moments-feed.js','os/moments-stories.js','os/favorites.js']
let counts=new Map(),mode='normal'
const {browser,page,base,srv}=await localBrowser({width:320,height:640},[],{
  mobileTouch:true,
  async serve(req,res,path,type){
    if(!keys.includes(path))return
    assert.equal(new URL(req.url,'http://localhost').search,'')
    const n=(counts.get(path)||0)+1
    counts.set(path,n)
    const headers={'content-type':type,'cache-control':'no-store'}
    if(mode==='lost'&&path===keys[0]||mode==='optional'&&path!==keys[0]||mode==='once'&&n===1||
      (mode==='feed'||mode==='switch')&&path===keys[0]&&n===1){
      res.writeHead(503,headers).end('private-failure-marker')
      return true
    }
    if(mode==='switch'&&path===keys[0]&&n===2)
      await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')))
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
  assert.deepEqual(await navigate('normal'),ready)
  assert.deepEqual(keys.map(k=>counts.get(k)),[1,1,1])
  await page.evaluate(async()=>{
    YWVecMemApp.db.setSetting('boot-assets-v1','初次開啟')
    await __yuwenLocal.flush()
  })
  ready.saved='初次開啟'
  assert.deepEqual(await navigate('feed'),ready)
  assert.deepEqual(keys.map(k=>counts.get(k)),[2,1,1])
  assert.deepEqual(await navigate('once'),ready)
  assert.deepEqual(keys.map(k=>counts.get(k)),[2,2,2])
  assert.deepEqual(await navigate('optional'),{...ready,stories:false,favorites:false})
  assert.deepEqual(keys.map(k=>counts.get(k)),[1,2,2])
  const switched=await navigate('switch')
  assert.deepEqual([switched.feed,switched.failed,switched.app,switched.loaded],[true,'app',false,false])
  const failed=await navigate('lost')
  assert.equal(failed.failed,'app')
  assert.deepEqual([failed.feed,failed.installed,failed.loaded,failed.app],[false,false,false,false])
  assert.deepEqual(keys.map(k=>counts.get(k)),[2,1,1])
  const msg=await page.locator('#boot .boot-msg[role=alert]').textContent()
  assert.match(msg,/請重新整理/)
  assert.doesNotMatch(msg,/private-failure-marker|u_boot_assets|初次開啟/)
  assert.deepEqual(await navigate('normal'),ready)
  assert.deepEqual(keys.map(k=>counts.get(k)),[1,1,1])
  assert.deepEqual(errors,[])
  console.log('✓ one retry for failed assets only, no extra normal requests, persistent failure stops before app, records unchanged')
}finally{await browser.close();srv.close()}

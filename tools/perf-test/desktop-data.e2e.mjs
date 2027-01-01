// A real loopback boot in the current phone shell. The fixture exposes only
// local pack reads. Do not use a live model, remote account or previous DB.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {localBrowser} from '../check/browser-fixture.mjs'
const {page,browser,srv,base}=await localBrowser({width:390,height:844})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const production=await readFile(new URL('../../index.app.js',import.meta.url),'utf8')
const hook='function Bn(e) {'
assert.equal(production.split(hook).length,2)
const body=production.replace(hook,hook+'\n  (window.__packReads??=[]).push(e);')+
  '\n;window.__dataCheck={read:Bn,create:shA,json:ywLocalJSON,state:()=>Cs,readLists:ywReadLists,legacyRoom:()=>gE(YWVecMemApp,"_").catalog};\n'
const stats=[]
try{
  await page.route(/\/index\.app\.js(?:\?.*)?$/,route=>route.fulfill({status:200,contentType:'text/javascript',body}))
  await page.addInitScript(origin=>{
    if(location.origin!==origin)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    if(window!==top)return
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [key,v]of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'data_check',login:'test',nick:'測試'})
    }))localStorage.setItem(key,v)
  },new URL(base).origin)
  const home=async()=>{
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.__dataCheck &&
      window.WarmthOS?.homeReady && WarmthOS.visible && !document.querySelector('#wos-splash,.yid-gate'),null,{timeout:60000})
    const row=await page.evaluate(()=>{
      const seen=window.__packReads.filter(s=>s!=='official-characters.json')
      const bytes=seen.reduce((n,path)=>n+new TextEncoder().encode(__dataCheck.json['../data/'+path]).length,0)
      return {seen,bytes}
    })
    stats.push(row)
    console.log('local JSON reads',row.seen.join(' '),'bytes parsed',row.bytes)
  }
  await home()
  await page.waitForFunction(()=>!!window.__dataCheck?.state().boot)
  await page.evaluate(async()=>{
    const db=YWVecMemApp.db
    db.setSetting('user',{...db.getSetting('user',{}),onboarded:true,name:'澄子',nickname:'小澄'})
    await __yuwenLocal.flush()
  })
  await home()
  await page.waitForFunction(()=>!!window.__dataCheck?.state().boot)
  await page.context().setOffline(true)
  const api=await page.evaluate(async()=>{
    const keys=['homeCatalog','dressup','netizens','stickers']
    const app=__dataCheck
    const boot=()=>app.state().boot
    const snapshot=()=>JSON.stringify(keys.map(k=>boot()[k]))
    const n=new TextEncoder()
    const pack=data=>n.encode(JSON.stringify(data)).length
    const selected=async path=>{
      const res=await fetch('/api/'+path)
      if(!res.ok||!res.headers.get('Cache-Control')?.includes('no-store'))throw Error(path+' '+res.status)
      return res.json()
    }
    const db=YWVecMemApp.db
    const profileReads=[]
    const bootstrap=async path=>{
      const get=db.getSetting
      let count=0
      db.getSetting=function(key,...args){
        if(key==='user')count++
        return get.call(this,key,...args)
      }
      try { return await selected(path) }
      finally { db.getSetting=get; profileReads.push(count) }
    }
    const full=await bootstrap('bootstrap')
    const old=await bootstrap('bootstrap?view=desktop')
    const tiny=await bootstrap('bootstrap?view=desktop&catalogs=defer')
    const prefs=db.getSetting('user')
    let updated
    try{
      const avatar='data:image/webp;base64,'+'A'.repeat(900000)
      db.setSetting('user',{...prefs,autoRhythm:false,avatar,name:'月澄'})
      const changed=await bootstrap('bootstrap?view=desktop&catalogs=defer')
      updated=changed.user.name==='月澄' && changed.user.avatar===avatar &&
        changed.user.autoRhythm===false && changed.rhythm===null
    }finally{db.setSetting('user',prefs)}
    const view=await selected('home/catalogs')
    const expected=JSON.stringify(keys.map(k=>full[k]))
    const hidden=boot()?.catalogsDeferred===true && keys.every(k=>!Object.hasOwn(boot(),k))
    const before=JSON.stringify(full.homeCatalog)===JSON.stringify(app.legacyRoom()) &&
      keys.every(k=>Object.hasOwn(old,k)) &&
      JSON.stringify(keys.map(k=>old[k]))===expected &&
      JSON.stringify(keys.map(k=>view[k]))===expected && Object.keys(view).length===keys.length
    const projected=tiny.catalogsDeferred===true&&tiny.listsDeferred===true&&
      keys.every(k=>!Object.hasOwn(tiny,k)) &&
      ["user","ownedDressup","signin","modes","pendingCall","crisisResources"].every(k=>JSON.stringify(old[k])===JSON.stringify(tiny[k]))
    const original=window.fetch
    let reads=0,fail=true
    window.fetch=async function(input,init){
      if(String(input).includes('/api/home/catalogs')){
        reads++
        if(fail)return new Response('{}',{status:200})
      }
      return original.apply(this,arguments)
    }
    try{
      let rejected=false
      try { await app.readLists() } catch { rejected=true }
      const recoverable=rejected && boot().listsDeferred && boot().catalogsDeferred && !boot().conversations
      fail=false
      await Promise.all([app.readLists(),app.readLists()])
      const restored=!boot().listsDeferred && !boot().catalogsDeferred && Array.isArray(boot().conversations) &&
        Array.isArray(boot().characters) && snapshot()===expected
      await app.readLists()
      return {old:pack(old),tiny:pack(tiny),hidden,before,projected,recoverable,restored,reads,profileReads,updated}
    } finally { window.fetch=original }
  })
  console.log('bootstrap',JSON.stringify(api))
  assert.ok(api.before&&api.hidden&&api.projected&&api.tiny<api.old)
  assert.ok(api.recoverable&&api.restored&&api.updated)
  assert.deepEqual(api.profileReads,[1,1,1,1],'one fresh profile for each bootstrap')
  assert.equal(api.reads,2,'one rejected batch and one coalesced retry, even on later list refresh')
  const proof=await page.evaluate(()=>{
    const {read,create}=__dataCheck
    const map={
      tuning:'tuning',story:'story',netizens:'netizens',life:'life',dressup:'dressup',
      relationshipEvents:'relationship-events',dates:'dates',shops:'shops',mall:'shop',
      prices:'providers.prices',world:'world-neon',npcs:'npcs.npcs',news:'news',
      stocks:'stocks',angel:'angel',sound:'sound',reading:'reading',health:'health',
      neonActions:'neon-actions.actions',jobs:'jobs.jobs'
    }
    const orig=entries=>JSON.stringify(entries)
    let n=__packReads.length
    const custom=[],one=create(custom),two=create([])
    const upfront=__packReads.length-n, bad=[]
    if(one.officials!==custom)bad.push('roster')
    if(!Object.keys(one).includes('officials')||Object.keys(one).length!==Object.keys(map).length+1)bad.push('keys')
    n=__packReads.length
    const customData={edited:true}
    two.dates=customData
    const writes=__packReads.length-n
    if(two.dates!==customData)bad.push('overwrite')
    for(const [key,source]of Object.entries(map)){
      const [file,field]=source.split('.'),obj=read(file+'.json'),expected=field?obj[field]:obj
      const first=one[key]
      const before=__packReads.length
      if(first!==one[key]||before!==__packReads.length||orig(first)!==orig(expected))bad.push(key)
      if(key!=='dates' && first && typeof first==='object' && first===two[key])bad.push('isolated '+key)
      const desc=Object.getOwnPropertyDescriptor(one,key)
      if(!desc.enumerable||!desc.writable||!desc.configurable)bad.push('descriptor '+key)
    }
    if(Object.keys(JSON.parse(orig(one))).length!==21)bad.push('serialized')
    return {bad,writes,upfront}
  })
  assert.deepEqual(proof.bad,[])
  assert.equal(proof.writes,0)
  assert.deepEqual(errors,[])
  console.log('constructed 2 data sets, upfront reads',proof.upfront)
  assert.ok(proof.upfront<=2,'eagerly parsed unused application data')
  for(const row of stats){
    for(const name of ['home.json','netizens.json','room3d.json'])assert.ok(!row.seen.includes(name),name)
    assert.ok(row.seen.length<12,'expected only common packs on the desktop')
    assert.ok(row.bytes>0&&row.bytes<140000)
  }
  console.log('PASS cold and returning phone, complete offline data, writable properties, independent role stores')
} finally {
  await browser.close()
  srv.close()
}

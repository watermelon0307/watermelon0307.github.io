// Keep the writer request in flight while an already offered, public
// SQLite asset is being checked. A refused claim must never trigger repair.
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {localBrowser} from '../check/browser-fixture.mjs'

const bytes=await readFile(new URL('../../yw-sqlite.wasm',import.meta.url))
const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8')
const starter=JSON.parse(/^const ywRoleStarter=(\{[^\n]*\});$/m.exec(source)[1])
const seedSize=Buffer.byteLength(starter.base64,'base64')
assert.notEqual(seedSize,bytes.length)
const wrong=Buffer.from(bytes)
wrong[wrong.length-1]^=1
let downloads=0,repairs=0,corrupt=false,catalogs=0
const {page,browser,srv,base}=await localBrowser({width:390,height:844},[],{
  mobileTouch:true,
  async serve(req,res,file){
    if(file.startsWith('roles/packs/'))catalogs++
    if(file!=='yw-sqlite.wasm')return
    const repair=new URL(req.url,base).searchParams.has('recover-engine')
    if(repair)repairs++
    downloads++
    res.writeHead(200,{'content-type':'application/wasm','cache-control':'no-store'})
    res.end(corrupt&&!repair?wrong:bytes)
    return true
  }
})
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
try{
  await page.addInitScript(({size,seedSize})=>{
    if(self!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    const user={id:'u_engine_overlap',login:'tester',nick:'本機測試'}
    Object.assign(localStorage,{
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.guide.offer.v1':'1','warmth.beta.welcome.v1':'1','warmth.localDraft.42':'尚未送出',
      yowen_session:JSON.stringify(user)
    })
    sessionStorage.setItem('warmth.intro.session','1')
    const trace=window.offerTest={seed:0,verified:0,opened:0,attached:0,blocked:false}
    const api=navigator.locks,request=api.request.bind(api)
    api.request=(...args)=>{
      if(args[0]!=='yuwen-html-app'||!args[1]?.ifAvailable||trace.decide)return request(...args)
      return new Promise((ok,no)=>{
        trace.decide=grant=>grant ? ok(request(...args)) : no(Error('test refused claim'))
      })
    }
    const open=indexedDB.open.bind(indexedDB)
    indexedDB.open=(name,...args)=>{
      if(name==='yuwen-html') trace.opened++
      return open(name,...args)
    }
    const digest=crypto.subtle.digest.bind(crypto.subtle)
    crypto.subtle.digest=async(algorithm,b)=>{
      const sum=await digest(algorithm,b)
      if(b.byteLength===size)trace.verified++
      if(b.byteLength===seedSize){
        trace.seed++
        // Even a damaged public starter must not cause a full-pack retry
        // in a page which is still waiting for another writer.
        if(location.search==='?overlap=deny')return new ArrayBuffer(32)
      }
      return sum
    }
    addEventListener('warmth:startup-blocked',()=>{trace.blocked='busy'})
    addEventListener('warmth:startup-failed',()=>{trace.blocked='failed'})
    addEventListener('warmth:startup-ready',()=>{trace.attached++})
  },{size:bytes.length,seedSize})
  for(const step of ['save','deny','recover','read']){
    downloads=repairs=0
    corrupt=step==='deny'||step==='recover'
    await page.goto(base+'/index.html?overlap='+step,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>!!window.offerTest?.decide)
    await page.waitForFunction(()=>offerTest.verified===1||offerTest.blocked,null,{timeout:9000})
    await page.waitForFunction(()=>offerTest.seed||offerTest.blocked,null,{timeout:3000})
    assert.equal(await page.evaluate(()=>offerTest.seed),1,step+' public starter')
    const state=await page.evaluate(()=>[offerTest.verified,offerTest.opened,offerTest.attached,offerTest.blocked,
      !!window.__yuwenLocal,!!window.YWVecMemApp,document.getElementById('boot')?.dataset.startupStage])
    assert.deepEqual(state,[1,0,0,false,false,false,'lock'],step)
    assert.equal(downloads,1)
    assert.equal(repairs,0)
    await page.evaluate(grant=>{offerTest.decide(grant)},step!=='deny')
    if(step==='deny'){
      await page.waitForFunction(()=>offerTest.blocked)
      assert.equal(await page.evaluate(()=>offerTest.blocked),'failed')
      await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,80)))
      assert.deepEqual(await page.evaluate(()=>[offerTest.opened,offerTest.attached,
        !!window.YWVecMemApp,typeof window.__ywTakeBoot]),[0,0,false,'undefined'])
    }else{
      await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady,null,{timeout:40000})
      assert.deepEqual(await page.evaluate(()=>[offerTest.opened>0,offerTest.attached,
        typeof window.__ywTakeBoot]),[true,1,'undefined'])
      if(step==='save')await page.evaluate(async()=>{
        YWVecMemApp.db.setSetting('overlap-sentinel','保留原始內容')
        await __yuwenLocal.flush()
      })
      else assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('overlap-sentinel')),'保留原始內容')
    }
    assert.equal(repairs,Number(step==='recover'),step)
    assert.equal(downloads,1+repairs,step)
    assert.equal(catalogs,0,'unexpected library download')
    assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.localDraft.42')),'尚未送出')
    console.log('PASS',step,'verified while pending',state[0],'profile reads while pending',state[1],'repairs',repairs)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close();srv.close()}

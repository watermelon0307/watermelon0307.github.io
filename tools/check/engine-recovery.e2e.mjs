// Same-origin public assets and disposable local profiles only.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {localBrowser} from './browser-fixture.mjs'

const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
const wasm=readFileSync(new URL('../../yw-sqlite.wasm',import.meta.url))
const stamp=createHash('sha256').update(wasm).digest('hex')
assert.ok(source.includes('const ywEngineHash="'+stamp+'";'),'Update engine fingerprint with the shipped WASM')
assert.ok(source.includes('const ywEngineSize='+wasm.length+';'),'Update engine length with the shipped WASM')
const different=Buffer.from(wasm)
different[different.length-1]^=1
const repairs=[]
let mode='clean'
const {browser,page,context,base,srv}=await localBrowser({width:390,height:844},[],{
  mobileTouch:true,
  async serve(req,res,path){
    if(path!=='yw-sqlite.wasm')return
    const url=new URL(req.url,base)
    const repair=url.searchParams.has('recover-engine')
    if(repair)repairs.push({query:url.search,headers:req.headers})
    const normal=mode==='clean'||(repair&&mode!=='broken')
    const code=normal?200:mode==='denied'?403:mode==='interrupted'?503:200
    res.writeHead(code,{'content-type':'application/wasm','cache-control':'no-store'})
    if(normal)res.end(wasm)
    else if(mode==='truncated')res.end(wasm.subarray(0,-1))
    else if(mode==='extra'){res.write(wasm);res.end('X')}
    else res.end(different)
    return true
  }
})
try {
  await context.addCookies([{url:base,name:'localFixture',value:'do-not-forward'}])
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_boot',login:'local',nick:'測試'})}))localStorage.setItem(k,v)
    document.addEventListener('wos:home-ready',()=>requestAnimationFrame(()=>{
      window.__uncoveredOnce=!document.getElementById('wos-splash')
    }),{once:true})
  })
  for(const fault of ['clean','different','interrupted','truncated','extra','denied','broken','restore']){
    mode=fault==='restore'?'clean':fault
    repairs.length=0
    await page.goto(base+'/index.html?engine-test='+fault,{waitUntil:'domcontentloaded'})
    if(['denied','broken'].includes(fault)){
      await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupFailed==='yes',null,{timeout:40000})
      assert.deepEqual(await page.evaluate(()=>[document.getElementById('boot').dataset.startupStage,
        !!window.YWVecMemApp?.db,!!window.__yuwenLocal?.ok]),['engine',false,false])
    }else{
      await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok &&
        window.YWVecMemApp?.db && window.__uncoveredOnce!==undefined,null,{timeout:40000})
      assert.equal(await page.evaluate(()=>window.__uncoveredOnce),true,'reduced motion removes the cover immediately')
      if(fault==='clean')await page.evaluate(async()=>{
        YWVecMemApp.db.setSetting('startup-proof','讀取原存檔')
        await __yuwenLocal.flush()
      })
      else assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('startup-proof')),'讀取原存檔')
    }
    assert.equal(repairs.length,['clean','denied'].includes(mode)?0:1,fault+' retry count')
    for(const {query,headers} of repairs){
      assert.equal(query,'?recover-engine='+stamp.slice(0,16))
      assert.ok(!headers.cookie&&!headers.authorization&&!headers.referer)
    }
    console.log('PASS',fault,'verification, repairs',repairs.length)
  }
} finally {await browser.close();srv.close()}

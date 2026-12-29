// A fast preload can arrive before the deferred module on slow networks.
// Verify one transfer without depending on the HTTP cache or an online provider.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {localBrowser} from './browser-fixture.mjs'

const real=process.env.CHECK_SLOW_MODULE==='1'
const runs=process.env.CHECK_FULL_LIBRARY==='1'?[true]:[false]
for (const full of runs) {
  const requests={engine:0,roles:0}
  let release
  const wait=new Promise(resolve=>{release=resolve})
  const {page,base,browser,srv}=await localBrowser({width:390,height:844},[],{
    async serve(req,res,path,type) {
      if (path==='index.app.js') {await wait;return}
      if (path==='yw-sqlite.wasm') requests.engine++
      else if (path.startsWith('roles/packs/') && path.endsWith('.bin')) requests.roles++
      else return
      const data=await readFile(new URL('../../'+path,import.meta.url))
      res.writeHead(200,{'content-type':type,'cache-control':'no-store','content-length':data.length})
      res.end(data)
      return true
    }
  })
  const errors=[]
  page.on('pageerror',err=>errors.push(err.name))
  try {
    await page.addInitScript(({full,real})=>{
      if (window!==top) return
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
      Object.assign(localStorage,{
        'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
        'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.ost':'{"on":false}',
        'warmth.roles.preload':String(Number(full)),'warmth.localDraft.42':'尚未送出',
        'yowen_session':JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
      })
      sessionStorage.setItem('warmth.intro.session','1')
      // Scale the old timer for short regression runs. The real 31-second
      // version is available separately and never replaces window timers.
      if (!real) {
        const clock=window.setTimeout
        window.setTimeout=(fn,ms,...args)=>clock(fn,ms===30000 && document.currentScript?.hasAttribute('data-yw-roster')?80:ms,...args)
      }
    },{full,real})
    await page.goto(base+'/index.html?from=intro',{waitUntil:'commit',timeout:60000})
    await page.waitForFunction(()=>typeof __ywTakeBoot==='function')
    const state=await page.evaluate(async real=>{
      const includes=__ywTakeBoot.includesRoster
      await new Promise(resolve=>setTimeout(resolve,real?31000:220))
      return {includes,ready:typeof window.__ywTakeBoot==='function',loaded:!!window.__yuwenLocal?.ok}
    },real)
    assert.equal(state.loaded,false)
    release()
    await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok && window.YWVecMemApp?.db,null,{timeout:35000})
    const result=await page.evaluate(()=>[typeof window.__ywTakeBoot,localStorage.getItem('warmth.localDraft.42')])
    console.log(JSON.stringify({real,full,state,requests,result}))
    assert.deepEqual(result,['undefined','尚未送出'])
    assert.deepEqual(requests,{engine:1,roles:Number(state.includes)})
    assert.equal(state.ready,true)
    if (full) assert.ok(state.includes)
    assert.deepEqual(errors,[])
  } finally {
    release()
    await browser.close()
    srv.close()
  }
}

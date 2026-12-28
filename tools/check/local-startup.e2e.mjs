// The server is a disposable localBrowser fixture, with local HTTP only.
// Hold SQLite until the shell has accepted a mix of reads and writes.
import assert from 'node:assert/strict'
import {localBrowser} from './browser-fixture.mjs'
let allowEngine
const engineGate=new Promise(ready=>{allowEngine=ready})
const escaped=[]
const {page,browser,base,srv}=await localBrowser(undefined,[],{
  async serve(req,res,path) {
    if(path==='yw-sqlite.wasm')await engineGate
    if(/^(api|uploads)\//.test(path)){
      escaped.push(req.method+' '+path.split('/')[0])
      res.writeHead(502).end()
      return true
    }
  }
})
const faults=[]
page.on('pageerror',e=>faults.push(e.name))
try{
  await page.addInitScript(()=>{
    if(top!==self)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    const start={'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_boot',login:'local',nick:'測試'})}
    for(const [k,v] of Object.entries(start))localStorage.setItem(k,v)
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded',timeout:40000})
  await page.waitForFunction(()=>window.__ywLocalReady && document.querySelector('#boot')?.dataset.startupStage==='engine')
  await page.evaluate(async()=>{
    if(window.__yuwenLocal)throw Error('engine not held')
    const user=new URL('/api/user',location.href)
    const put=name=>({method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})})
    const abort=new AbortController()
    const pending=fetch(user,{...put('discarded'),signal:abort.signal}).then(()=>'',e=>e.name)
    abort.abort()
    window.writes=Promise.all([
      fetch(new Request(user,put('本機測試'))).then(r=>r.json()).then(u=>u.name),
      fetch('/uploads/unknown.png').then(r=>r.status),
      fetch(new URL('/api/home/summary?view=start',location.href)).then(r=>r.status)
    ])
    window.cancelled=await pending
  })
  assert.equal(await page.evaluate(()=>window.cancelled),'AbortError')
  assert.deepEqual(escaped,[])
  allowEngine()
  assert.deepEqual(await page.evaluate(()=>window.writes),['本機測試',404,200])
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady,null,{timeout:35000})
  const results=await page.evaluate(async()=>{
    const p='/api/user'
    const profile=async()=> (await (await fetch('./api/home/summary?view=names')).json()).user.name
    const before=await profile()
    const ac=new AbortController()
    ac.abort()
    const init={method:'PUT',headers:{'Content-Type':'application/json'},body:'{"name":"discarded"}'}
    const state=await fetch(p,{...init,signal:ac.signal}).then(()=>'',e=>e.name)
    const afterCancel=await profile()
    const input=new Request(new URL(p,location.href),init)
    const replacement=await fetch(input,{body:'{"name":"更新成功"}'})
    const after=await profile()
    const asset=await fetch(new Request(location.origin+'/uploads/unknown.jpg'))
    return [before,state,afterCancel,replacement.status,after,asset.status]
  })
  assert.deepEqual(results,['本機測試','AbortError','本機測試',200,'更新成功',404])
  assert.deepEqual(escaped,[])
  assert.deepEqual(faults,[])
  console.log('PASS local SQLite boot, queued writes, changed Request body, aborted writes and uploads, zero HTTP escapes')
}finally{
  allowEngine()
  await browser.close()
  srv.close()
}

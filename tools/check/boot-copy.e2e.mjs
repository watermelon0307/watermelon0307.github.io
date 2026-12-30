// Disposable local account and real SQLite and role files, with fault injection
// between the shell and CacheStorage. No external requests or model calls.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {readLibrary} from '../roles/library.mjs'
import {localBrowser} from './browser-fixture.mjs'

const read=file=>readFileSync(new URL('../../'+file,import.meta.url),'utf8')
const {file,cards}=readLibrary(read('index.app.js'))
const expected=createHash('sha256').update(JSON.stringify(cards)).digest('hex')
const build=read('index.html').match(/name="yw-build" content="([^"]+)"/)[1]
const files=['yw-sqlite.wasm',file]
const decoder='vendor/fflate/fflate.umd.js'
const pin='sha256-'+createHash('sha256').update(read(decoder)).digest('base64')
assert.ok(read('index.app.js').includes('ywInflatePin="'+pin+'"'),'update the local decoder integrity pin')
let decoding='',tries=0
let blocked=false,decline=false
const requests=[]
const {page,browser,srv,base}=await localBrowser(undefined,[],{
  persistentWebKit:true,
  serve(req,res,path) {
    if (path==='prepare.html') {
      res.writeHead(200,{'Content-Type':'text/html'}).end('<title>Local cache</title>')
      return true
    }
    if (path===decoder && decoding) {
      tries++
      // Test transport interruption and an intact HTTP body with the
      // wrong digest. Neither case should overwrite the existing save.
      if(decoding==='retry' && tries===1 || decoding==='missing') {
        res.writeHead(503,{'cache-control':'no-store'}).end()
        return true
      }
      if(decoding==='damaged'){
        res.writeHead(200,{'content-type':'application/javascript','cache-control':'no-store'})
        res.end('window.changedDecoder=true;')
        return true
      }
      res.writeHead(200,{'content-type':'application/javascript','cache-control':'no-store'})
      res.end(read(decoder))
      return true
    }
    if (!files.includes(path)) return false
    requests.push([path,req.url.includes('recover-')])
    if (blocked || decline && path===file) {
      res.writeHead(decline && path===file ? 403 : 503,{'cache-control':'no-store'}).end()
      return true
    }
  }
})
try {
  await page.addInitScript(()=>{
    if (window!==top || location.pathname!=='/index.html') return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    const flags=new URL(location.href).searchParams
    if (flags.has('offline')) Object.defineProperty(navigator,'onLine',{get:()=>false})
    if (flags.has('decoder')) Object.defineProperty(window,'DecompressionStream',{value:undefined})
    if (flags.has('partial') || flags.has('stalled')) {
      // Support exists and construction succeeds, but a body stops early.
      window.DecompressionStream=class {
        constructor() {
          return new TransformStream({transform(chunk,sink){
            window.__decodeAttempt=true
            if (flags.has('stalled')) return new Promise(()=>{})
            sink.enqueue(chunk.subarray(0,3))
          }})
        }
      }
    }
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1',
      'warmth.roles.preload':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'local_cache',login:'local',nick:'測試'})}))localStorage.setItem(k,v)
  })
  // A second, complete shell is present. It must not fill gaps in this one.
  await page.goto(base+'/prepare.html')
  await page.evaluate(async ({files,build})=>{
    const prior=await caches.open('yw-shell-previous')
    const current=await caches.open('yw-shell-'+build)
    for (const file of files) {
      const r=await fetch(file)
      if (!r.ok) throw Error('seed')
      await prior.put(file,r.clone())
      await current.put(file,r)
    }
    localStorage.setItem('warmth.localDraft.42','離線草稿')
  },{files,build})
  async function change(path,mode) {
    await page.goto(base+'/prepare.html')
    await page.evaluate(async ({build,path,mode})=>{
      const cache=await caches.open('yw-shell-'+build)
      if (mode==='absent') return cache.delete(path)
      const ok=await caches.match(path,{cacheName:'yw-shell-previous'})
      if(mode==='good') return cache.put(path,ok)
      if(mode==='private')return cache.put(path,new Response(await ok.arrayBuffer(),{headers:{'Cache-Control':'private, no-store'}}))
      const b=new Uint8Array(await ok.arrayBuffer())
      b[Math.floor(b.length/2)]^=1
      await cache.put(path,new Response(mode==='short'?b.slice(0,-17):b))
    },{build,path,mode})
  }
  async function check(mode,expectedStage='') {
    requests.length=0
    await page.goto(base+'/index.html?from=intro&'+mode,{waitUntil:'domcontentloaded'})
    const status=await page.waitForFunction(()=>{
      const boot=document.getElementById('boot')?.dataset
      if (boot?.startupFailed==='yes') return boot.startupStage
      if (window.__yuwenLocal?.ok && window.WarmthOS?.homeReady) return 'ok'
    },null,{timeout:45000})
    const stage=await status.jsonValue()
    assert.equal(stage,expectedStage||'ok',mode)
    assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.localDraft.42')),'離線草稿')
    if (mode.includes('partial') || mode.includes('stalled')) {
      assert.deepEqual(await page.evaluate(()=>[window.__decodeAttempt,typeof window.fflate?.gunzipSync]),[true,'function'])
    }
    if(expectedStage){
      assert.equal(await page.evaluate(()=>!!window.YWVecMemApp?.db),false)
    }else {
      const record=await page.evaluate(async seed=>{
        const {db,data}=YWVecMemApp
        if(seed) {
          db.setSetting('saved-before-interruption','原來的存檔')
          await __yuwenLocal.flush()
        }
        const bytes=new TextEncoder().encode(JSON.stringify(data.officials))
        const digest=await crypto.subtle.digest('SHA-256',bytes)
        return [db.getSetting('saved-before-interruption'),
          Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')]
      },mode==='ready')
      assert.deepEqual(record,['原來的存檔',expected])
    }
    assert.equal(requests.filter(([,repair])=>repair).length,0,mode+' must not require a new download')
    console.log('PASS',mode,stage)
  }
  await check('ready')
  blocked=true
  for(const mode of ['retry','damaged','missing','restored']){
    decoding=mode
    tries=0
    const works=mode==='retry'||mode==='restored'
    await check('offline&decoder='+mode,works?'':'library')
    assert.equal(tries,mode==='restored'?1:2,mode)
    assert.deepEqual(await page.evaluate(()=>[
      !!window.changedDecoder,typeof window.fflate?.gunzipSync,
      document.querySelectorAll('script[src*="fflate.umd.js"]').length
    ]),[false,works?'function':'undefined',0])
  }
  decoding=''
  await check('offline')
  await check('disconnected')
  await check('offline&partial')
  await check('offline&stalled')
  // Leave the intentionally stalled decoder before the independent
  // refusal case. Verify that this load actually requested the full pack.
  await page.goto(base+'/prepare.html')
  decline=true
  await check('denied','library')
  assert.equal(requests.filter(([path])=>path===file).length,1,'one refused catalog request')
  decline=false
  await change(file,'absent')
  await check('offline&old','library')
  await change(file,'private')
  await check('offline&private','library')
  await change(file,'wrong')
  await check('offline&wrong','library')
  await change(file,'good')
  await change(files[0],'short')
  await check('offline&short','engine')
  await change(files[0],'good')
  await check('offline&restored')
}finally{await browser.close();srv.close()}

// Loopback comparison, no real credentials. Set RECORE_INSTALL=etag or
// RECORE_INSTALL=plain to measure the first desktop warm-up and a
// worker-controlled reopen, with or without HTTP validators.
// RECORE_REFRESH_DOCUMENT=1 loads a changed offline.html before reopening.
// Use 'top' instead for a separate top-level navigation, or 'desktop'
// to simulate an expired desktop validator with identical HTML bytes.
// 'changed' keeps the same size and URL, but rotates bytes too.
// Run from the website root. RECORE_BASE points at an optional older checkout.
// RECORE_MBPS, when set, paces only the gzipped application bundle, not the
// entire connection. RECORE_NETWORK_MBPS and RECORE_RTT_MS instead apply a
// single Chromium network profile to all requests, including the Home frame.
// Reload samples use a new page in the same browser context, not a new
// account. All timings are laboratory measurements. No browsing URLs stored.
// RECORE_INTRO=1 measures the signed-out entry, counting loopback response
// body bytes (including font requests issued by the rendering workers).
// RECORE_GUEST=1 starts at / and includes the redirect. It also rejects
// speculative desktop bundle and SQLite loads in the candidate build.
import {strict as assert} from 'node:assert'
import {readFile,realpath,writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {resolve,sep,extname} from 'node:path'
import {gzipSync} from 'node:zlib'
import {fixtureProbe} from '../check/fixture-probe.mjs'
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
// RECORE_HINT_CHECK exercises real request headers in Chromium. A fixed
// fast profile makes this opt-in check independent of runner CPU count.
const hintCheck=process.env.RECORE_HINT_CHECK||''
const profiles={fast:{mode:'fast'},eco:{mode:'eco'},disabled:{mode:'fast',preload:false},
  data:{mode:'fast',saveData:true},low:{mode:'fast',lowMemory:true},uncached:{mode:'fast'}}
if(hintCheck)assert.ok(Object.hasOwn(profiles,hintCheck))
// Optional signed-in language coverage. Verify shell and Home after sampling
// so lazy locale resources don't silently alter the timed readiness gate.
const language=process.env.RECORE_LANGUAGE||'zh-Hant'
assert.ok(['zh-Hant','zh-Hans'].includes(language))
const welcome=process.env.RECORE_WELCOME==='1'
const guest=welcome||process.env.RECORE_GUEST==='1'
const intro=guest||process.env.RECORE_INTRO==='1'
const useWebKit=process.env.CHECK_WEBKIT==='1'
assert.ok(!intro||!process.env.RECORE_LANGUAGE,'RECORE_LANGUAGE requires a signed-in desktop')
const install=process.env.RECORE_INSTALL||''
const changedDesktop=process.env.RECORE_REFRESH_DOCUMENT==='changed'
const recheckDesktop=changedDesktop||process.env.RECORE_REFRESH_DOCUMENT==='desktop'
const refresh=recheckDesktop||['1','top'].includes(process.env.RECORE_REFRESH_DOCUMENT)
assert.ok(!refresh || install==='etag','document revalidation requires RECORE_INSTALL=etag')
const persistent=process.env.RECORE_DISK==='1'
assert.ok(!persistent || install,'persistent profiles are for install measurements only')
assert.ok(['','etag','plain'].includes(install))
assert.ok(!install||(!intro&&!hintCheck&&process.env.RECORE_ENTRY_SOURCES!=='1'),'choose one desktop scenario')
const runs=Number(process.env.RECORE_RUNS||3)
const rate=Number(process.env.RECORE_MBPS||0)
const networkMbps=Number(process.env.RECORE_NETWORK_MBPS||0)
const latency=Number(process.env.RECORE_RTT_MS??32)
assert.ok(Number.isFinite(networkMbps)&&networkMbps>=0&&networkMbps<=1000)
assert.ok(Number.isFinite(latency)&&latency>=0&&latency<=5000)
assert.ok(!intro||!rate,'RECORE_MBPS applies only to the app bundle')
assert.ok(!networkMbps||(!useWebKit&&!rate),'Select Chromium and one throttle at a time')
assert.ok(!install||(!rate&&!networkMbps),'the worker is outside the page network profile')
assert.ok(Number.isInteger(runs)&&runs>0&&runs<=50)
assert.ok(!rate||Number.isFinite(rate)&&rate>=1&&rate<=1000)
const types={'.webmanifest':'application/manifest+json','.bin':'application/octet-stream','.html':'text/html','.js':'text/javascript','.css':'text/css','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.ico':'image/x-icon','.gif':'image/gif'}
const policy="default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self' data: blob:; form-action 'none'"
// Use only trusted local checkouts, the same ones run by the browser.
// Wait for every file listed by this worker, not a timer or a request count.
async function warmSet(root,base) {
  const {runInNewContext}=await import('node:vm')
  const source=await readFile(resolve(root,'sw.js'),'utf8')
  const url=new URL(base+'/')
  const files=runInNewContext(source+'\n;WARM_LIST',{
    URL,self:{registration:{scope:url.href},location:url,addEventListener(){}}
  },{timeout:3000})
  assert.ok(Array.isArray(files)&&files.includes(base+'/index.app.js')&&files.includes(base+'/index.html'))
  assert.ok(files.every(file=>new URL(file).origin===base))
  return [...new Set(files)]
}
// Let a different document really change before visiting the desktop.
// Plant one stale public document in this disposable context only. Serve
// the normal checkout over HTTP and require a conditional 200 response.
async function refreshDocument(p,site) {
  const path=recheckDesktop?'/index.html':'/offline.html'
  const before=site.refreshes()
  await p.evaluate(async path=>{
    const name='yw-shell-'+document.querySelector('meta[name="yw-build"]').content
    const cache=await caches.open(name)
    const hit=await cache.match(path,{ignoreVary:true})
    if (!hit?.ok)throw Error('the test page was not installed')
    const headers=new Headers({'Content-Type':'text/html','ETag':'"recore-previous"',
      'Cache-Control':'public, max-age=600','Date':new Date(Date.now()-3600000).toUTCString()})
    // Keep the genuine response URL and type when rotating only the
    // validator. A synthetic Response would not have a verifiable URL.
    const copy=path==='/index.html'?
      await fetch(path,{cache:'no-store',headers:{'X-Recore-Previous':'1'}}):
      new Response('<title>Previous offline page</title>',{headers})
    if(copy.headers.get('etag')!=='"recore-previous"')throw Error('cannot seed revision')
    if(path==='/index.html'&&(copy.url!==new URL(path,location.href).href||copy.type!=='basic'))
      throw Error('expected a real desktop response')
    await cache.put(path,copy)
  },path)
  if(recheckDesktop)return before
  if(process.env.RECORE_REFRESH_DOCUMENT==='top'){
    await p.goto(site.base+path,{waitUntil:'domcontentloaded'})
    assert.equal(await p.locator('#retry').count(),1)
  }else{
    await p.evaluate(path=>{
      const frame=document.createElement('iframe')
      frame.hidden=true
      frame.id='recore-update'
      frame.src=path
      document.body.appendChild(frame)
    },path)
    const view=p.frameLocator('#recore-update')
    await view.locator('#retry').waitFor({state:'attached'})
  }
  assert.equal(site.refreshes(),before+1,'expected a new response for the expired offline page')
  assert.ok(await p.evaluate(()=>!!navigator.serviceWorker.controller))
}
async function installDesktop(p,site,start,hits) {
  // Include the transition from the uncovered desktop through the worker's
  // last cache write. No intervening navigation or second profile.
  const before=new Set(hits.map(([path])=>path))
  const begin=performance.now()
  const version=await p.evaluate(async()=>{
    const reg=await window.__yuwenLocal.ensureWorker()
    if (!reg?.active) return ''
    reg.active.postMessage({type:'yw-warm'})
    return document.querySelector('meta[name="yw-build"]').content
  })
  assert.ok(version,'worker did not activate')
  const target={name:'yw-shell-'+version,files:site.warm}
  const missing=await p.evaluate(async({name,files})=>{
    const until=performance.now()+90000
    let n=files.length
    do {
      if(await caches.has(name)){
        const keys=new Set((await (await caches.open(name)).keys()).map(r=>r.url))
        n=files.filter(f=>!keys.has(f)).length
        if(!n)break
      }
      await new Promise(resolve=>setTimeout(resolve,160))
    } while(performance.now()<until)
    return n
  },target)
  assert.equal(missing,0,'incomplete public warm-up')
  const end=site.hits.length
  const installMs=Math.round(performance.now()-begin)
  const batch=site.hits.slice(start+hits.length,end)
  const again=batch.filter(([path])=>before.has(path))
  const body=rows=>rows.reduce((total,[,size])=>total+size,0)
  const response=await p.evaluate(async name=>{
    const entry=document.querySelector('script[type=module][src*="index.app.js"]')
    const res=await (await caches.open(name)).match(new URL('index.app.js',location.href).href,{ignoreVary:true})
    if(!res||!entry||res.type!=='basic'||res.status!==200)throw Error('entry sample: '+JSON.stringify([!!res,!!entry,res?.type,res?.status]))
    const digest=await crypto.subtle.digest('SHA-256',await res.arrayBuffer())
    return {stamped:res.url===entry.src,hash:Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')}
  },target.name)
  assert.equal(response?.hash,site.coreHash,'wrong installed entry')
  return {installMs,installFiles:site.warm.length,installGets:batch.length,installBytes:body(batch),
    install304:batch.filter(([,size,,code])=>!size&&code===304).length,
    sharedGets:again.length,sharedBytes:body(again),
    extraEntryBytes:body(batch.filter(([path])=>path==='/index.app.js')),
    stampedEntry:Number(response.stamped),totalFirstBytes:body(site.hits.slice(start,end))}
}
async function serve(folder) {
  const root=await realpath(folder)
  const {createHash}=await import('node:crypto')
  const hash=raw=>createHash('sha256').update(raw).digest('hex')
  const memo=new Map()
  async function asset(path) {
    const file=await realpath(resolve(root,'.'+path))
    if(!file.startsWith(root+sep))throw Error('outside web root')
    const type=types[extname(file)]
    if(!type)throw Error('unsupported file')
    const raw=await readFile(file)
    const gzip=type!=='application/octet-stream'&&raw.byteLength>700&&!/image\/(?:webp|png|jpeg|gif)|font/.test(type)
    const bytes=gzip?gzipSync(raw,{level:6}):raw
    return {bytes,decoded:raw.byteLength,headers:{
      ...(install==='etag'?{'etag':'"'+hash(raw)+'"','vary':'Accept-Encoding'}:{}),
      'content-type':type,'content-length':bytes.length,'cache-control':hintCheck==='uncached'?'no-store':'public, max-age=600',
      'content-security-policy':policy,...(gzip?{'content-encoding':'gzip'}:{})
    }}
  }
  const fetchFile=path=>{
    if(!memo.has(path))memo.set(path,asset(path))
    return memo.get(path)
  }
  const bundle=await fetchFile('/index.app.js')
  const manifest=await readFile(resolve(root,'index.html'),'utf8')
  const prior=changedDesktop?manifest.replace('<title>','<TITLE>'):manifest
  if(changedDesktop)assert.ok(prior!==manifest && Buffer.byteLength(prior)===Buffer.byteLength(manifest))
  const pack=manifest.match(/\bdata-yw-roster="\.\/(roles\/packs\/[0-9a-f]{64}\.bin)"/)?.[1]
  const roleBytes=pack?(await fetchFile('/'+pack)).bytes.length:0
  const totals={bodyBytes:0,requests:0,fontBytes:0,fonts:0}
  let refreshes=0
  const hits=[];let packDownloads=0,engineDownloads=0,missing=0
  const srv=createServer(async(req,res)=>{
    try{
      if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end()
      const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
      const {bytes,headers}=await fetchFile(path.endsWith('/')?path+'index.html':path)
      if(recheckDesktop&&path==='/index.html'&&req.headers['x-recore-previous']==='1'){
        const old=changedDesktop?gzipSync(prior,{level:6}):bytes
        hits.push([path,old.length,false])
        return res.writeHead(200,{...headers,etag:'"recore-previous"','content-length':old.length,
          date:new Date(Date.now()-3600000).toUTCString()}).end(old)
      }
      if(install==='etag'&&req.headers['if-none-match']===headers.etag){
        if(req.method==='GET')hits.push([path,0,false,304])
        return res.writeHead(304,{ETag:headers.etag,'cache-control':headers['cache-control'],'vary':'Accept-Encoding'}).end()
      }
      if(refresh&&path===(recheckDesktop?'/index.html':'/offline.html')&&
          req.headers['if-none-match']==='"recore-previous"')refreshes++
      res.writeHead(200,headers)
      if(req.method==='HEAD')return res.end()
      if(!intro||guest)hits.push([path,bytes.length,/prefetch/i.test(req.headers['sec-purpose']||req.headers.purpose||'')])
      if(intro){
        totals.requests++
        totals.bodyBytes+=bytes.length
        if(path.endsWith('.woff2')){totals.fonts++;totals.fontBytes+=bytes.length}
      }
      if(pack&&path==='/'+pack)packDownloads++
      if(path==='/yw-sqlite.wasm')engineDownloads++
      if(!rate||path!=='/index.app.js')return res.end(bytes)
      const started=performance.now()
      let at=0
      function push() {
        if(res.destroyed)return
        const to=Math.min(bytes.length,at+65536)
        const due=started+to*8/(rate*1000)
        setTimeout(()=>{
          if(res.destroyed)return
          res.write(bytes.subarray(at,to))
          at=to
          if(at<bytes.length)push()
          else res.end()
        },Math.max(0,due-performance.now()))
      }
      push()
    }catch{missing++;res.writeHead(404).end()}
  })
  await new Promise((ok,no)=>srv.once('error',no).listen(0,'127.0.0.1',ok))
  const installData=install?{warm:await warmSet(root,'http://127.0.0.1:'+srv.address().port),
    coreHash:hash(await readFile(resolve(root,'index.app.js')))}:{}
  return {srv,hits,...installData,refreshes:()=>refreshes,missing:()=>missing,totals:()=>({...totals}),engineDownloads:()=>engineDownloads,packDownloads:()=>packDownloads,base:'http://127.0.0.1:'+srv.address().port,bundle:{starter:manifest.includes('take.includesRoster=full'),source:bundle.decoded,gzip:bundle.bytes.length,roleBytes,total:bundle.bytes.length+roleBytes}}
}
async function measuredPage(ctx) {
  const p=await ctx.newPage()
  if(networkMbps){
    const session=await ctx.newCDPSession(p)
    await session.send('Network.enable')
    await session.send('Network.emulateNetworkConditions',{
      offline:false,latency,connectionType:'wifi',
      downloadThroughput:networkMbps*125000,uploadThroughput:networkMbps*125000
    })
  }
  const errors=[]
  p.on('pageerror',e=>errors.push(e.name))
  return {p,errors}
}
async function sample(browser,site,warmup) {
  const options={locale:'zh-TW',viewport:{width:390,height:844},hasTouch:true,serviceWorkers:install?'allow':'block'}
  // Playwright owns and removes this empty profile. Never reuse real accounts.
  const ctx=persistent ? await (useWebKit?webkit:chromium).launchPersistentContext('',{
    ...options,...(useWebKit?{}:{executablePath:process.env.CHROMIUM_PATH})
  }) : await browser.newContext(options)
  await ctx.addInitScript(language=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}})
    if(!localStorage.getItem('yowen_session')){
      const init={'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
        'warmth.create.auto':'off','warmth.guide.offer.v1':'1','warmth.lang':language,
        yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'本機測試'})}
      for(const k in init)localStorage.setItem(k,init[k])
    }
    sessionStorage.setItem('warmth.intro.session','1')
    if(window.PerformanceObserver?.supportedEntryTypes?.includes('longtask')){
      const totals=window.__recoreTasks={count:0,blocked:0}
      new PerformanceObserver(list=>{
        for(const e of list.getEntries()){
          totals.count++
          totals.blocked+=Math.max(0,e.duration-50)
        }
      }).observe({type:'longtask'})
    }
    const marks=window.__recoreMarks={}
    const stamp=name=>{if(marks[name]==null)marks[name]=Math.round(performance.now())}
    // Backward-compatible fallback for checkouts predating User Timing.
    // A DOM change immediately before startup-ready may never be observed.
    const progress=new MutationObserver(changes=>{
      for(const change of changes){
        const step=change.target.dataset.startupStage
        if(['lock','save','engine','app'].includes(step))stamp('boot_'+step)
      }
    })
    progress.observe(document,{subtree:true,attributes:true,attributeFilter:['data-startup-stage']})
    window.addEventListener('warmth:startup-ready',()=>{
      stamp('backend')
      // If the local app beat the desktop script there was no overlap
      // window. hintHome deliberately leaves these reads to the frame.
      if(!window.WarmthOS && window.__yuwenLocal)window.__recoreMarks.directHome=true
      progress.disconnect()
    },{once:true})
    document.addEventListener('wos:home-ready',()=>{
      stamp('home')
      requestAnimationFrame(()=>requestAnimationFrame(()=>stamp('paint')))
    },{once:true})
    document.addEventListener('DOMContentLoaded',()=>stamp('dom'),{once:true})
    performance.setResourceTimingBufferSize?.(1600)
  },language)
  if(hintCheck)await ctx.addInitScript(profile=>{
    if(window===top)localStorage.setItem('warmth.fluid.v1',JSON.stringify(profile))
  },profiles[hintCheck])
  const rows=[]
  try {
    let refreshed
    for(const kind of warmup?['priming']:['cold','repeat']){
      const prev=site.packDownloads(),engines=site.engineDownloads(),start=site.hits.length
      const {p,errors}=await measuredPage(ctx)
      await p.goto(site.base+'/index.html?from=intro',{waitUntil:'domcontentloaded',timeout:70000})
      await p.waitForFunction(()=>window.__recoreMarks?.paint&&WarmthOS.homeReady&&WarmthOS.visible&&
        window.__yuwenLocal?.ok&&!document.querySelector('#wos-splash,.yid-gate'),null,{timeout:60000}).catch(async error=>{
          console.error('Desktop wait',kind,errors.slice(0,4),await fixtureProbe(()=>p.evaluate(()=>({marks:window.__recoreMarks,
            engine:!!window.__yuwenLocal?.ok,home:window.WarmthOS?.homeReady,visible:window.WarmthOS?.visible,
            splash:!!document.querySelector('#wos-splash'),gate:!!document.querySelector('.yid-gate'),
            stage:document.documentElement.dataset.startupStage,frames:window.frames.length}))))
          throw error
        })
      const row=await p.evaluate(()=>{
        const entry=performance.getEntriesByType('resource').find(e=>new URL(e.name).pathname.endsWith('/index.app.js'))
        const uncovered=Math.round(performance.now())
        const home=document.querySelector('.wos-win[data-page="Home"] iframe,iframe[src*="Home.dc.html"]')?.contentWindow
        const assets=win=>win.performance.getEntriesByType('resource').filter(e=>e.name.startsWith(location.origin+'/'))
        // The iframe navigation is already a resource entry of the parent.
        // These are Resource Timing transferSize values through uncover,
        // including reported headers. Cached entries generally report 0.
        const shell=assets(window),child=home?assets(home):[]
        const transferred=[...performance.getEntriesByType('navigation'),...shell,...child]
          .reduce((n,e)=>n+(e.transferSize||0),0)
        const packs=shell.filter(e=>/\/roles\/packs\/[0-9a-f]{64}\.bin$/.test(e.name))
        const tasks=window.__recoreTasks
        const homeResource=shell.find(e=>new URL(e.name).pathname.endsWith('/os/Home.dc.html'))
        const homeStart=homeResource?.startTime>0?Math.round(homeResource.startTime):undefined
        const adapter=child.find(e=>new URL(e.name).pathname.endsWith('/os/adapters.js'))
        const homeCommon=adapter?.encodedBodySize
        const homeJs=child.filter(e=>e.initiatorType==='script')
          .reduce((n,e)=>n+(e.encodedBodySize||0),0)
        const marks={...window.__recoreMarks}
        const firstPaint=performance.getEntriesByName('first-contentful-paint','paint')[0]
        if(firstPaint)marks.fcp=Math.round(firstPaint.startTime)
        for(const phase of ['lock','save','engine','app']){
          const at=performance.getEntriesByName('warmth:boot:'+phase,'mark')[0]?.startTime
          if(Number.isFinite(at))marks['boot_'+phase]=Math.round(at)
        }
        // Chromium may run addInitScript for the initial about:blank only.
        // Inspect the committed child navigation, not the temporary document.
        // Child marks use its own time origin. Omit unsupported measurements.
        if(home){
          const clock=home.performance
          const offset=clock.timeOrigin-performance.timeOrigin
          const nav=clock.getEntriesByType('navigation')[0]
          const mounted=clock.getEntriesByName('warmth:home:mounted','mark')[0]
          const add=(k,t)=>{if(Number.isFinite(offset)&&Number.isFinite(t)&&t>0)marks[k]=Math.round(offset+t)}
          add('homeResponse',nav?.responseEnd)
          add('homeInteractive',nav?.domInteractive)
          add('homeDom',nav?.domContentLoadedEventEnd)
          add('homeMounted',mounted?.startTime)
        }
        return {...marks,uncovered,homeStart,homeCommon,homeJs,transferred,requests:shell.length+child.length,
          longTasks:tasks?.count,blocked:tasks?Math.round(tasks.blocked):undefined,
          roster:window.YWVecMemApp?.data?.officials?.length,
          canStartSmall:!!globalThis.crypto?.subtle&&typeof DecompressionStream==='function',
          roleTimings:packs.length,roleWire:packs.reduce((s,e)=>s+(e.transferSize||0),0),roleEnd:Math.round(packs[0]?.responseEnd||0),
          catalog:window.WarmthFluid?.snapshot().catalog?.p50,jsEnd:Math.round(entry?.responseEnd||0),
          jsTransfer:entry?.transferSize??null,jsRequests:performance.getEntriesByType('resource').filter(e=>new URL(e.name).pathname.endsWith('/index.app.js')).length}
      })
      assert.ok(row.backend>0&&row.home>0&&row.dom>0&&row.paint>0)
      // WebKit can record both a preload and its cache hit. Count actual
      // GETs at the loopback server, separately from Resource Timing.
      const hits=site.hits.slice(start)
      // GET response bodies only. Do not save URLs, query strings or account data.
      row.bytes=hits.reduce((n,[,l])=>n+l,0)
      row.downloads=hits.length
      row.conditional304=hits.filter(([,,,status])=>status===304).length
      // A repeat navigation alone is not evidence of a cache hit. WebKit
      // and no-store responses can transfer the entire application again.
      row.entryDownloads=hits.filter(([path])=>path==='/index.app.js').length
      row.entryBodyBytes=hits.reduce((n,[path,bytes])=>n+(path==='/index.app.js'?bytes:0),0)
      if(install && kind==='repeat' && site===sites.next && process.env.RECORE_VERIFY_CORE==='1')
        assert.equal(row.entryDownloads,0,'a verified worker-controlled reopen fetched the entry again ('+row.entryBodyBytes+' body bytes)')
      row.cacheOnly=kind==='repeat' && row.jsRequests>0 && !hits.length
      const points=[0,row.boot_lock,row.boot_save,row.boot_engine,row.boot_app,row.backend,row.home]
      if(points.every((v,i)=>Number.isFinite(v)&&v>=0&&(!i||v>=points[i-1])))
        for(const [i,name] of ['scripts','lock','read','dependencies','initialize','desktop'].entries())
          row['phase_'+name]=points[i+1]-points[i]
      row.hints=hits.filter(([,,hint])=>hint).length
      row.hintRepeats=hits.filter(([path,,hint])=>hint&&hits.some(([name,,other])=>name===path&&!other)).length
      row.duplicates=hits.length-new Set(hits.map(([path])=>path)).size
      if(hintCheck && site===sites.next){
        const allowed=hintCheck==='fast' && kind!=='repeat' && !useWebKit && !row.directHome
        if(allowed)assert.ok(row.hints>0,'eligible browser never started a Home hint')
        else assert.equal(row.hints,0,'unexpected hint after local startup, cache hit or constrained profile')
        if(!guest && kind==='cold'){
          const icon=hits.filter(([path])=>path==='/os/art/bluu-192.webp')
          assert.ok(icon.length===1 && icon[0][1]>0 && icon[0][1]<10000,'expected one small desktop image')
          assert.ok(!hits.some(([path])=>path==='/bluu/img/launcher-192.png'),'duplicate original install icon')
        }
        for(const [path,,hint] of hits){
          if(hint)assert.match(path,/^\/(?:yw-idn\.js|os\/[a-zA-Z./-]+\.(?:js|css))$/)
        }
        assert.equal(row.duplicates,0,'duplicate request body during startup')
      }
      row.roleRequests=site.packDownloads()-prev
      row.engineRequests=site.engineDownloads()-engines
      if(site.bundle.roleBytes)assert.ok(row.engineRequests<=1,'duplicate database engine request')
      if(kind==='repeat')assert.ok(row.roleRequests<=1,'duplicate role pack request')
      else assert.equal(row.roleRequests,site.bundle.roleBytes&&!(site.bundle.starter&&row.canStartSmall)?1:0,'unexpected public catalog request')
      if (process.env.RECORE_ENTRY_SOURCES==='1' && !warmup && site===sites.next) {
        // Enrol after the cold measurement. Reopen a new page in the
        // same cache, with no routing or worker to intercept the module.
        if (kind==='cold') {
          assert.equal(await p.evaluate(()=>WarmthFluid.setVitals(true)),true)
        } else {
          await p.waitForFunction(()=>window.WarmthFluid?.vitals().status==='active')
          const via=await p.evaluate(()=>WarmthFluid.vitals().versions[0].boot.via)
          const gets=row.entryDownloads
          console.error('Reopen', {gets,via})
          assert.equal(Object.values(via).reduce((sum,series)=>sum+series.n,0),1)
          assert.equal(via.worker.n,0)
          if(!useWebKit) {
            assert.equal(gets,0)
            assert.equal(via.cache.n,1)
          } else assert.equal(gets?via.cache.n:via.network.n,0)
        }
      }
      if (install && kind==='cold') {
        Object.assign(row,await installDesktop(p,site,start,hits))
        if (site===sites.next && process.env.RECORE_VERIFY_CORE==='1') {
          assert.equal(row.stampedEntry,1,'expected a verified copy from the module request')
          if(persistent || !useWebKit)
            assert.equal(row.extraEntryBytes,0,'unexpected second download of the entry')
        }
      }
      if (refresh && kind==='cold') refreshed=await refreshDocument(p,site)
      if (install && kind==='repeat') {
        if(recheckDesktop){
          assert.equal(site.refreshes(),refreshed+1,'desktop revalidation must reach the origin')
          if(site===sites.next && process.env.RECORE_VERIFY_REOPEN==='1'){
            const css=hits.filter(([path])=>path==='/index.app.css')
            if(changedDesktop)assert.ok(css.length>0,'changed document missed stylesheet revalidation')
            else {
              assert.equal(css.length,0,'identical document revalidated the main stylesheet')
              // A few small browser-dependent cache misses are normal.
              assert.ok(row.conditional304<20,'identical document revalidated desktop dependencies: '+row.conditional304)
            }
          }
        }
        assert.ok(await p.evaluate(()=>!!navigator.serviceWorker.controller),'reopen is not controlled')
        assert.ok(row.jsRequests>0)
      }
      if(process.env.RECORE_LANGUAGE) {
        await p.waitForFunction(lang=>{
          const home=document.querySelector('.wos-win[data-page="Home"] iframe,iframe[src*="Home.dc.html"]')?.contentWindow
          const on=lang==='zh-Hans'
          return home && localStorage.getItem('warmth.lang')===lang && window.YWHans?.on===on &&
            !!home.YWHans?.on===on
        },language,{timeout:15000})
      }
      rows.push({kind,...row})
      await p.close()
      assert.deepEqual(errors,[])
    }
  }finally{await ctx.close()}
  return rows
}
// Observe the signed-out welcome screen without activating playback,
// logging in or sending credentials. Measure each navigation independently.
async function introSample(browser,site,warmup){
  const ctx=await browser.newContext({locale:'zh-TW',viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'})
  const rows=[]
  const entrance=welcome?'/os/Onboarding.dc.html':'/intro/'
  await ctx.addInitScript(({welcome,guest})=>{
    if(window!==top)return
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,intro:'full',theme:'abyss',sound:false,quality:'auto'}))
    if(location.pathname==='/'){
      // Reproduce the same visit type in a disposable profile. The repeat
      // navigation retains the HTTP cache, not the first visit's cursor.
      if(welcome)for(const key of ['warmth.intro.seen','warmth.intro.guide.v1','warmth.intro.guide.motion',
        'warmth.local.guide.progress','warmth.guide.offer.v1','warmth.guide.done.v1'])localStorage.removeItem(key)
      else if(guest){
        localStorage.setItem('warmth.intro.v2','1')
        localStorage.setItem('warmth.intro.seen','1')
      }
      sessionStorage.setItem('recore.fixture.entry',String(performance.timeOrigin))
      return
    }
    const start=Number(sessionStorage.getItem('recore.fixture.entry'))
    const metrics=window.__opening=start?{before:Math.round(performance.timeOrigin-start)}:{}
    if(PerformanceObserver.supportedEntryTypes.includes('layout-shift')){
      // Short diagnostic only. Long-lived page CLS is collected separately.
      metrics.shift=0
      new PerformanceObserver(list=>{
        for(const entry of list.getEntries())if(!entry.hadRecentInput)metrics.shift+=entry.value
      }).observe({type:'layout-shift',buffered:true})
    }
    const show=()=>{
      const button=welcome?document.querySelector('[data-mini="send"]'):document.getElementById('gateQuiet')
      if(!button||!button.offsetHeight)return requestAnimationFrame(show)
      if(welcome){
        metrics.mounted??=Math.round(performance.now())
        const r=button.getBoundingClientRect()
        let opacity=1
        for(let el=button;el;el=el.parentElement)opacity*=Number(getComputedStyle(el).opacity)
        if(opacity<.9 || button.disabled || button.closest('[inert]') ||
          !button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return requestAnimationFrame(show)
      }
      metrics.gate=Math.round(performance.now())
    }
    requestAnimationFrame(show)
  },{welcome,guest})
  try {
    for(const kind of warmup?['priming']:['cold','repeat']){
      const before=site.totals(), requestsAt=site.hits.length
      const {p,errors}=await measuredPage(ctx)
      if(guest){
        await p.goto(site.base+'/',{waitUntil:'commit',timeout:60000})
        await p.waitForURL(u=>u.origin===site.base&&u.pathname===entrance,{waitUntil:'domcontentloaded',timeout:30000})
      }else await p.goto(site.base+'/intro/index.html',{waitUntil:'domcontentloaded',timeout:60000})
      await p.waitForFunction(welcome=>window.__opening?.gate && (welcome||document.querySelector('#gateSound:not(.wait)')),welcome,{timeout:30000})
      const row=await p.evaluate(async()=>{
        const usable=Math.round(performance.now())
        await document.fonts.ready
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
        const metrics=window.__opening
        const fcp=performance.getEntriesByName('first-contentful-paint')[0]?.startTime
        const nav=performance.getEntriesByType('navigation')[0]
        return {...metrics,usable,dom:Math.round(nav.domContentLoadedEventEnd),fcp:fcp&&Math.round(fcp)}
      })
      const totals=site.totals()
      if(guest){
        assert.ok(Number.isFinite(row.before)&&row.before>=0,'missing entry clock')
        for(const k of ['mounted','gate','usable','dom','fcp'])if(row[k]!=null)row[k]+=row.before
        const seen=site.hits.slice(requestsAt)
        const first=seen.findIndex(([path])=>path===entrance)
        // Repeat navigations can come from the HTTP cache. A zero byte
        // hit never proves that no speculative loading was attempted.
        if(first>=0){
          row.rootRequests=first
          row.rootBody=seen.slice(0,first).reduce((sum,[,bytes])=>sum+bytes,0)
        }
        row.desktopRequests=seen.filter(([path])=>path==='/index.app.js'||path==='/yw-sqlite.wasm').length
        if(site===sites.next)assert.equal(row.desktopRequests,0,'guest loaded the desktop module or SQLite')
      }
      rows.push({kind,...row,...Object.fromEntries(Object.keys(totals).map(k=>[k,totals[k]-before[k]]))})
      await p.close()
      assert.deepEqual(errors,[])
    }
  }finally{await ctx.close()}
  return rows
}
const measure=intro?introSample:sample
const sites={next:await serve('.')}
if(process.env.RECORE_BASE)sites.base=await serve(process.env.RECORE_BASE)
const browser=persistent?null:await (useWebKit?webkit:chromium).launch(useWebKit?{}:{executablePath:process.env.CHROMIUM_PATH})
const report={runs,rate,...(!intro?{language}:{}),...(install?{install,persistent,refresh,refreshDocument:refresh?process.env.RECORE_REFRESH_DOCUMENT:null}:{}),scene:welcome?'welcome':guest?'guest':intro?'entry':'home',network:networkMbps?{mbps:networkMbps,latency}:null,engine:useWebKit?'webkit':'chromium',measurements:{},summary:{}}
try{
  const ids=Object.keys(sites)
  for(const id of ids){
    report.measurements[id]={bundle:sites[id].bundle,rows:[]}
    await measure(browser,sites[id],true)
    assert.equal(sites[id].missing(),0,id+' warm-up missing local assets')
  }
  for(let run=0;run<runs;run++) {
    for(const id of run%2?[...ids].reverse():ids){
      const rows=await measure(browser,sites[id],false)
      assert.equal(sites[id].missing(),0,id+' run missing local assets')
      console.log(id,run,JSON.stringify(rows))
      report.measurements[id].rows.push(...rows)
    }
  }
  for(const [name,{rows,bundle}] of Object.entries(report.measurements)){
    const summary=report.summary[name]={bundle}
    for(const kind of ['cold','repeat','cacheOnly']){
      const ofKind=rows.filter(x=>kind==='cacheOnly'?x.cacheOnly:x.kind===kind)
      if(!ofKind.length)continue
      const result=summary[kind]={}
      for(const k of ['before','rootRequests','rootBody','desktopRequests','mounted','gate','fcp','usable','shift','fonts','fontBytes','bodyBytes','backend','home','paint','uncovered','catalog','jsEnd','jsTransfer','roleEnd','roleRequests','dom','boot_lock','boot_save','boot_engine','boot_app','homeStart','homeResponse','homeInteractive','homeDom',
        'installMs','installFiles','installGets','installBytes','install304','sharedGets','sharedBytes','extraEntryBytes','entryBodyBytes','stampedEntry','totalFirstBytes',
        'homeMounted','homeCommon','homeJs','bytes','downloads','conditional304','entryDownloads','phase_scripts','phase_lock','phase_read','phase_dependencies','phase_initialize','phase_desktop','hints','hintRepeats','duplicates','transferred','requests','longTasks','blocked']){
        const a=ofKind.map(x=>x[k]).filter(Number.isFinite).sort((x,y)=>x-y)
        if(!a.length)continue
        const p=n=>a[Math.ceil(a.length*n)-1]
        result[k]={n:a.length,p50:p(.5),p75:p(.75),p95:p(.95)}
      }
    }
    console.log(name,JSON.stringify(summary))
  }
  if(process.env.RECORE_OUT)await writeFile(process.env.RECORE_OUT,JSON.stringify(report,null,2)+'\n')
}finally{
  await browser?.close()
  for(const {srv} of Object.values(sites))srv.close()
}

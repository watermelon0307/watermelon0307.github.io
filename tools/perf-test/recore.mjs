// Loopback comparison, no real credentials. CacheStorage is tested separately.
// Run from the website root. RECORE_BASE points at an optional older checkout.
// RECORE_MBPS, when set, paces only the gzipped application bundle, not the
// entire connection. RECORE_NETWORK_MBPS and RECORE_RTT_MS instead apply a
// single Chromium network profile to all requests, including the Home frame.
// Reload samples use a new page in the same browser context, not a new
// account. All timings are laboratory measurements. No browsing URLs stored.
import {strict as assert} from 'node:assert'
import {readFile,realpath,writeFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {resolve,sep,extname} from 'node:path'
import {gzipSync} from 'node:zlib'
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE||'playwright')
const useWebKit=process.env.CHECK_WEBKIT==='1'
const runs=Number(process.env.RECORE_RUNS||3)
const rate=Number(process.env.RECORE_MBPS||0)
const networkMbps=Number(process.env.RECORE_NETWORK_MBPS||0)
const latency=Number(process.env.RECORE_RTT_MS??32)
assert.ok(Number.isFinite(networkMbps)&&networkMbps>=0&&networkMbps<=1000)
assert.ok(Number.isFinite(latency)&&latency>=0&&latency<=5000)
assert.ok(!networkMbps||(!useWebKit&&!rate),'Select Chromium and one throttle at a time')
assert.ok(Number.isInteger(runs)&&runs>0&&runs<=50)
assert.ok(!rate||Number.isFinite(rate)&&rate>=1&&rate<=1000)
const types={'.bin':'application/octet-stream','.html':'text/html','.js':'text/javascript','.css':'text/css','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.ico':'image/x-icon','.gif':'image/gif'}
const policy="default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self' data: blob:; form-action 'none'"
async function serve(folder) {
  const root=await realpath(folder)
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
      'content-type':type,'content-length':bytes.length,'cache-control':'public, max-age=600',
      'content-security-policy':policy,...(gzip?{'content-encoding':'gzip'}:{})
    }}
  }
  const fetchFile=path=>{
    if(!memo.has(path))memo.set(path,asset(path))
    return memo.get(path)
  }
  const bundle=await fetchFile('/index.app.js')
  const manifest=await readFile(resolve(root,'index.html'),'utf8')
  const pack=manifest.match(/\bdata-yw-roster="\.\/(roles\/packs\/[0-9a-f]{64}\.bin)"/)?.[1]
  const roleBytes=pack?(await fetchFile('/'+pack)).bytes.length:0
  let packDownloads=0,engineDownloads=0
  const srv=createServer(async(req,res)=>{
    try{
      if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end()
      const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
      const {bytes,headers}=await fetchFile(path==='/'?'/index.html':path)
      res.writeHead(200,headers)
      if(req.method==='HEAD')return res.end()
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
    }catch{res.writeHead(404).end()}
  })
  await new Promise((ok,no)=>srv.once('error',no).listen(0,'127.0.0.1',ok))
  return {srv,engineDownloads:()=>engineDownloads,packDownloads:()=>packDownloads,base:'http://127.0.0.1:'+srv.address().port,bundle:{source:bundle.decoded,gzip:bundle.bytes.length,roleBytes,total:bundle.bytes.length+roleBytes}}
}
async function sample(browser,site,warmup) {
  const ctx=await browser.newContext({locale:'zh-TW',viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'})
  await ctx.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}})
    if(!localStorage.getItem('yowen_session')){
      const init={'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
        'warmth.create.auto':'off','warmth.guide.offer.v1':'1','warmth.lang':'zh-Hant',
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
    window.addEventListener('warmth:startup-ready',()=>stamp('backend'),{once:true})
    document.addEventListener('wos:home-ready',()=>{
      stamp('home')
      requestAnimationFrame(()=>requestAnimationFrame(()=>stamp('paint')))
    },{once:true})
    document.addEventListener('DOMContentLoaded',()=>stamp('dom'),{once:true})
    performance.setResourceTimingBufferSize?.(1600)
  })
  const rows=[]
  try {
    for(const kind of warmup?['priming']:['cold','repeat']){
      const prev=site.packDownloads(),engines=site.engineDownloads()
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
      await p.goto(site.base+'/index.html?from=intro',{waitUntil:'domcontentloaded',timeout:70000})
      await p.waitForFunction(()=>window.__recoreMarks?.paint&&WarmthOS.homeReady&&WarmthOS.visible&&
        window.__yuwenLocal?.ok&&!document.querySelector('#wos-splash,.yid-gate'),null,{timeout:60000})
      const row=await p.evaluate(()=>{
        const entry=performance.getEntriesByType('resource').find(e=>e.name.endsWith('/index.app.js'))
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
        return {...window.__recoreMarks,uncovered,transferred,requests:shell.length+child.length,
          longTasks:tasks?.count,blocked:tasks?Math.round(tasks.blocked):undefined,
          roleTimings:packs.length,roleWire:packs.reduce((s,e)=>s+(e.transferSize||0),0),roleEnd:Math.round(packs[0]?.responseEnd||0),
          catalog:window.WarmthFluid?.snapshot().catalog?.p50,jsEnd:Math.round(entry?.responseEnd||0),
          jsTransfer:entry?.transferSize??null,jsRequests:performance.getEntriesByType('resource').filter(e=>e.name.endsWith('/index.app.js')).length}
      })
      assert.ok(row.backend>0&&row.home>0&&row.dom>0&&row.paint>0)
      // WebKit can record both a preload and its cache hit. Count actual
      // GETs at the loopback server, separately from Resource Timing.
      row.roleRequests=site.packDownloads()-prev
      row.engineRequests=site.engineDownloads()-engines
      if(site.bundle.roleBytes)assert.ok(row.engineRequests<=1,'duplicate database engine request')
      if(kind==='repeat')assert.ok(row.roleRequests<=1,'duplicate role pack request')
      else assert.equal(row.roleRequests,site.bundle.roleBytes?1:0,'duplicate or missing public catalog request')
      assert.deepEqual(errors,[])
      rows.push({kind,...row})
      await p.close()
    }
  }finally{await ctx.close()}
  return rows
}
const sites={next:await serve('.')}
if(process.env.RECORE_BASE)sites.base=await serve(process.env.RECORE_BASE)
const browser=await (useWebKit?webkit:chromium).launch(useWebKit?{}:{executablePath:process.env.CHROMIUM_PATH})
const report={runs,rate,network:networkMbps?{mbps:networkMbps,latency}:null,engine:useWebKit?'webkit':'chromium',measurements:{},summary:{}}
try{
  const ids=Object.keys(sites)
  for(const id of ids){
    report.measurements[id]={bundle:sites[id].bundle,rows:[]}
    await sample(browser,sites[id],true)
  }
  for(let run=0;run<runs;run++) {
    for(const id of run%2?[...ids].reverse():ids){
      const rows=await sample(browser,sites[id],false)
      console.log(id,run,JSON.stringify(rows))
      report.measurements[id].rows.push(...rows)
    }
  }
  for(const [name,{rows,bundle}] of Object.entries(report.measurements)){
    const summary=report.summary[name]={bundle}
    for(const kind of ['cold','repeat']){
      const ofKind=rows.filter(x=>x.kind===kind)
      const result=summary[kind]={}
      for(const k of ['backend','home','paint','uncovered','catalog','jsEnd','jsTransfer','roleEnd','roleRequests','dom','transferred','requests','longTasks','blocked']){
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
  await browser.close()
  for(const {srv} of Object.values(sites))srv.close()
}

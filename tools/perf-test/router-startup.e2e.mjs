// Measure the current, complete local route table. Build the previous
// root mount as a reference. Only match paths, never invoke user handlers.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {localBrowser} from '../check/browser-fixture.mjs'

const src=await readFile(new URL('../../index.app.js',import.meta.url),'utf8')
function expose(code,hook,probe) {
  assert.equal(code.split(hook).length,2,'local router probe '+hook)
  return code.replace(hook,()=>hook+'\n'+probe+'\n')
}
let body=expose(src,'function lKA(e, A, raw) {',String.raw`
 // Probe only registrations and matches. Do not execute any business handler.
 const initialCounts={...window.__regCounts}, registered=window.__trieCount
 let initialPaths=[]
 const match=e.router.match.bind(e.router)
 e.router.match=(verb,url)=>{
   if(initialPaths.length<300)initialPaths.push([verb,url])
   return match(verb,url)
 }
 window.__compareRoutes=()=>{
   delete e.router.match
   const boot=window.__trieCount
   const keys=e.routes.map(r=>[r.method==='ALL'?'GET':r.method,
     r.path.replace(/:[a-zA-Z0-9_-]+(?:\{[^}]*\})?\??/g,'對話-123').replaceAll('*','probe')])
   keys.push(['POST','/api/login'],['GET','/api/health'],['GET','/api/calendar.ics'],
     ['GET','/files/photo.jpeg'],['GET','/api/messages/a%2Fb'],['POST','/api/messages/32/recall'],
     ['GET','/api/messages/'],['GET','/api/core/find'],['GET','/api/unknown'],['GET','/API/health'],
     ['PUT','/api/password/unknown'],['GET','/api//messages'],['GET','api/messages/m1'])
   const asRequests=keys.flatMap(([verb,url])=>[[verb,url],['OPTIONS',url],['HEAD',url],[verb,url+'/']])
   const count=window.__trieCount
   for(let i=0;i<2500;i++)e.router.match('GET','/api/unknown_'+i+'/page/'+i)
   const stray=window.__trieCount-count
   // Compare with a fresh eager trie, including handler identity and parameters.
   // Access each namespace in reverse first-use order on a separate instance.
   const compare=(entries,urls)=>{
     const eager=new ycA(),lazy=new ycA({deferApi:true})
     const nr=new Map()
     function record(method,path) {
       const token={}
       nr.set(token,nr.size)
       eager.add(method,path,token)
       lazy.add(method,path,token)
     }
     for(const [verb,url] of entries) record(verb,url)
     const signature=(router,method,path)=>JSON.stringify(router.match(method,path)[0]
       .map(([token,params])=>[nr.get(token),params]))
     for(const [verb,url] of urls){
       const want=signature(eager,verb,url),actual=signature(lazy,verb,url)
       if(want!==actual)throw Error('route mismatch '+verb+' '+url+' '+want+' '+actual)
     }
     const all=window.__trieCount
     for(const [verb,url] of urls)signature(lazy,verb,url)
     if(window.__trieCount!==all)throw Error('repeated compilation')
     // Routes appended after a first match must keep the initial order too.
     record('ALL','/api/late/*')
     record('GET','/api/late/:item')
     record('ALL','/*')
     record('GET','/api/late/:code')
     for(const u of ['/api/late/4','/api/unknown','/api/messages/3']){
       if(signature(eager,'GET',u)!==signature(lazy,'GET',u))throw Error('late middleware '+u)
     }
   }
   const before=window.__trieCount
   for(const [verb,url] of asRequests)e.router.match(verb,url)
   const total=window.__trieCount
   for(const [verb,url] of asRequests)e.router.match(verb,url)
   const repeated=window.__trieCount-total
   compare(e.routes.map(r=>[r.method,r.path]),asRequests.slice().reverse())
   const rows=[['ALL','/*'],['GET','/api/alpha/:id'],['GET','/api/alpha/list'],
     ['ALL','/api/*'],['POST','/api/alpha/:name'],['GET','/api/:scope/item'],
     ['ALL','/api/beta/*'],['ALL','/api/alpha/*'],['ALL','/api/alpha/:extra?'],
     ['GET','/api/beta/:key'],['GET','/api/alpha/:id{[0-9]+}'],['GET','/api/__proto__/foo'],
     ['GET','/api/transit-v2/:v'],['GET','/api/multi.part/:item'],['GET','/activity/:key']]
   const extra=['/api/alpha','/api/alpha/list','/api/alpha/item','/api/alpha/50','/api/beta/item',
     '/api/beta/a%20b','/api/__proto__/foo','/api/transit-v2/2','/api/multi.part/item','/activity/page',
     '/api/a/missing','/api/transit/v2','api/beta/a', '/api/alpha/一/二','/api/alpha/']
     .flatMap(u=>['GET','POST','DELETE','OPTIONS','HEAD'].map(v=>[v,u]))
   compare(rows,extra)
   compare(rows,extra.slice().reverse())
   // Registration plus the real desktop's initial lookups in this browser.
   // Alternate order, discard the first few measurements, no timing threshold.
   // Keep the paths only in this function; results contain counts and timings.
   function start(deferApi) {
     const start=performance.now(), router=new ycA({deferApi})
     for(const r of e.routes) router.add(r.method,r.path,[r.handler,r])
     for(const [verb,url] of initialPaths)router.match(verb,url)
     return performance.now()-start
   }
   const times=[[],[]]
   for(let i=0;i<26;i++){
     const order=i%2?[1,0]:[0,1]
     for(const index of order){
       const duration=start(!!index)
       if(i>=6)times[index].push(duration)
     }
   }
   const p50=times.map(row=>Number(row.sort((a,b)=>a-b)[9].toFixed(2)))
   return {registered,boot,before,total,repeated,stray,initial:initialPaths.length,p50,probe:asRequests.length+2*extra.length}
 }
 window.__routes=()=>{
   const ct=initialCounts
   const current=e.routes, before=new wU()
   const ids=new Map()
   for (let i=0;i<current.length;i++)
     if(!ids.has(current[i].handler))ids.set(current[i].handler,i)
   before.route('/',e)
   const describe=({basePath,path,method})=>[basePath,path,method]
   const flat=JSON.stringify(current.map(describe))===JSON.stringify(before.routes.map(describe)) &&
     current.every((r,i)=>before.routes[i].handler===r.handler)
   const tests=current.map(r=>[r.method==='ALL'?'GET':r.method,
     r.path.replace(/:[a-zA-Z0-9_-]+(?:\{[^}]*\})?\??/g,'sample123').replaceAll('*','probe')])
   const count=tests.length
   // Reconstruct the five old child mounts only after capturing the
   // production counts. Include wildcard middleware and method order.
   const children=window.__childMounts()
   const currentChildren=current.slice(1,1+children.length)
   const sameChildren=current[0].method==='ALL' && current[0].path==='/*' &&
     current[1+children.length]?.path==='/api/login' && children.length>150 &&
     children.every((r,i)=>JSON.stringify(describe(r))===JSON.stringify(describe(currentChildren[i])) &&
       Function.prototype.toString.call(r.handler)===Function.prototype.toString.call(currentChildren[i].handler))
   const noMatch='/api/no-route-in-fixture'
   tests.push(['GET',noMatch],['HEAD',noMatch],['PUT',noMatch],['OPTIONS',noMatch],['GET','/'],['GET','/api/health'])
   const signature=(router,method,path)=>{
     const [found,params]=router.match(method,path)
     return JSON.stringify([found.map(([[fn,meta],captures])=>[describe(meta),ids.get(fn),captures]),params])
   }
   const matches=tests.every(([verb,url])=>signature(e.router,verb,url)===signature(before.router,verb,url))
   const authFirst=tests.every(([verb,url])=>!url.startsWith('/api/') ||
     e.router.match(verb,url)[0][0]?.[0][0]===current[0].handler)
   return {count,authFirst,sameChildren,children:children.length,methods:new Set(current.map(r=>r.method)).size,flat,matches,checked:tests.length,
     actual:e.router.name,prior:before.router.name,ct}
 }
`)
body=expose(body,'function zUA(e) {',String.raw`
 window.__childMounts=()=>{
   const old=new wU()
   for(const register of [KUA,ywCoreApp,ywAnApp,ywAnRoomApp,ywCoupleApi]){
     const child=register(e,new wU())
     old.route('/',child)
   }
   return old.routes
 }
`)
body=expose(body,'function BKA(officials,prepared) {',String.raw`
 window.__regCounts={}
 window.__trieCount=0
 const insert=wcA.prototype.insert
 wcA.prototype.insert=function(...args) {
   window.__trieCount++
   return insert.apply(this,args)
 }
 for(const ctor of [mcA,fcA,ycA]){
   const add=ctor.prototype.add
   ctor.prototype.add=function(...args) {
     const name=this.name.split(' ')[0]
     window.__regCounts[name]=(window.__regCounts[name]||0)+1
     return add.apply(this,args)
   }
 }
`)
const {page,browser,srv,base}=await localBrowser({width:390,height:844})
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
try {
  await page.route(/\/index\.app\.js(?:\?.*)?$/,route=>route.fulfill({status:200,contentType:'text/javascript',body}))
  await page.addInitScript(origin=>{
    if(location.origin!==origin)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    if(window!==top)return
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [key,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'table_check',login:'test',nick:'測試'})
    }))localStorage.setItem(key,v)
  },new URL(base).origin)
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady,null,{timeout:35000})
  const depth=await page.evaluate(()=>window.__compareRoutes())
  console.log(JSON.stringify(depth))
  const result=await page.evaluate(()=>window.__routes())
  console.log(JSON.stringify(result))
  assert.ok(result.count>400 && result.methods>=4)
  assert.ok(result.flat && result.matches)
  assert.equal(result.prior,'SmartRouter + TrieRouter')
  assert.equal(result.actual,'TrieRouter')
  assert.equal(result.ct.TrieRouter,result.count)
  assert.equal(result.ct.RegExpRouter||0,0)
  assert.ok(result.sameChildren,'changed path, handler or middleware order')
  assert.ok(result.authFirst,'authentication must run first on all API routes')
  assert.equal(result.ct.SmartRouter||0,0,'registered inactive child routers')
  assert.ok(depth.registered<result.count/10,'compiled inactive routes at registration')
  assert.ok(depth.boot<result.count/4,'compiled inactive routes on desktop')
  assert.equal(depth.repeated+depth.stray,0,'unbounded work for missing or repeated paths')
  assert.equal(depth.total,result.count)
  assert.deepEqual(errors,[])
} finally {await browser.close();srv.close()}

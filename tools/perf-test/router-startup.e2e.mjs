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
 window.__routes=()=>{
   const ct={...window.__regCounts}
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
   const noMatch='/api/no-route-in-fixture'
   tests.push(['GET',noMatch],['HEAD',noMatch],['PUT',noMatch],['OPTIONS',noMatch],['GET','/'],['GET','/api/health'])
   const signature=(router,method,path)=>{
     const [found,params]=router.match(method,path)
     return JSON.stringify([found.map(([[fn,meta],captures])=>[describe(meta),ids.get(fn),captures]),params])
   }
   const matches=tests.every(([verb,url])=>signature(e.router,verb,url)===signature(before.router,verb,url))
   return {count,methods:new Set(current.map(r=>r.method)).size,flat,matches,checked:tests.length,
     actual:e.router.name,prior:before.router.name,ct}
 }
`)
body=expose(body,'function BKA(officials,prepared) {',String.raw`
 window.__regCounts={}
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
  const result=await page.evaluate(()=>window.__routes())
  console.log(JSON.stringify(result))
  assert.ok(result.count>400 && result.methods>=4)
  assert.ok(result.flat && result.matches)
  assert.equal(result.prior,'SmartRouter + TrieRouter')
  assert.equal(result.actual,'TrieRouter')
  assert.equal(result.ct.TrieRouter,result.count)
  assert.equal(result.ct.RegExpRouter||0,0)
  assert.ok((result.ct.SmartRouter||0)<result.count,'duplicate root table')
  assert.deepEqual(errors,[])
} finally {await browser.close();srv.close()}

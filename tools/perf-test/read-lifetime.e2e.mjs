// Loopback only. Hold real, complete local responses across a profile change,
// a writer hand-off, or a save replacement. No external sign-in or AI call.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {localBrowser} from '../check/browser-fixture.mjs'

const src=await readFile(new URL('../../index.app.js',import.meta.url),'utf8')
const marker='function lKA(e, A, raw) {'
assert.equal(src.split(marker).length,2)
const body=src.replace(marker,marker+`
  window.__holdPrivateReads=()=>{
    let release, wake
    const done=new Promise(resolve=>{release=resolve}), held=new Promise(resolve=>{wake=resolve})
    const fetch=e.fetch, requests=[]
    e.fetch=async req=>{
      const response=await fetch(req)
      if(!new URL(req.url).searchParams.has('scopeTest'))return response
      if(requests.push(response.status)===3)wake()
      await done
      return response
    }
    return {requests,release,held,replace:()=>ywStopMediaWrites()}
  }
`)
const {browser,page,srv,base}=await localBrowser({width:390,height:844})
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
try {
  await page.route(/\/index\.app\.js(?:\?.*)?$/,r=>r.fulfill({status:200,contentType:'text/javascript',body}))
  await page.addInitScript(origin=>{
    if(location.origin!==origin)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    if(window!==top)return
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'read_owner',login:'test',nick:'測試'})
    }))localStorage.setItem(key,value)
  },new URL(base).origin)
  for(const mode of ['replace','identity','leave','handoff']){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady,null,{timeout:35000})
    const sample=await page.evaluate(async mode=>{
      const {db,now}=window.YWVecMemApp, at=now().getTime(),id='scope_'+mode
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom','{}',?,?)",id,'LOCAL_ONLY_'+mode,at,at)
      const control=await fetch('/api/characters?view=labels&onlyId='+id)
      if(!(await control.text()).includes('LOCAL_ONLY_'))throw Error('missing fixture')
      const gate=window.__holdPrivateReads()
      const path='/api/characters?view=phone&scopeTest=1'
      const old=[fetch(path),fetch(path),fetch('/api/characters?view=labels&scopeTest=1',{cache:'no-store'}),
        fetch('/api/characters?view=contacts&scopeTest=1',{signal:new AbortController().signal})]
      await Promise.race([gate.held,new Promise((_,reject)=>setTimeout(()=>reject(Error('missing reads')),8000))])
      if(mode==='replace')gate.replace()
      else if(mode==='identity')localStorage.setItem('yowen_session',JSON.stringify({id:'read_second',login:'test2',nick:'切換'}))
      else {
        if(mode==='handoff')window.ywLock.writable=()=>false
        document.dispatchEvent(new Event(mode==='leave'?'yw:owner-leaving':'yw:writer-paused'))
      }
      const late=fetch(path)
      gate.release()
      const describe=async promise=>{
        const r=await promise, text=await r.text()
        return [r.status,text.includes('LOCAL_ONLY_'),!!r.headers.get('Cache-Control')?.includes('no-store')]
      }
      return {rows:await Promise.all(old.map(describe)),late:await describe(late),requests:gate.requests.length}
    },mode)
    console.log(mode,JSON.stringify(sample))
    const blocked=[409,false,true]
    assert.deepEqual(sample.rows,Array(4).fill(blocked))
    assert.equal(sample.requests,mode==='replace'?4:3)
    assert.deepEqual(sample.late,mode==='replace'?[200,true,true]:blocked)
  }
  assert.deepEqual(errors,[])
} finally {await browser.close();srv.close()}

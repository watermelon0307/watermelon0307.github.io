// Exercise real desktop startup, local APIs and a saved role without any
// cloud or model access. Intercept only the public binary at the test server.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {localBrowser} from '../check/browser-fixture.mjs'
import {readLibrary} from './library.mjs'

const original=readFileSync(new URL('../../index.app.js',import.meta.url))
const packed=readLibrary(original)
const corrupted=original.toString().replace(/(const ywRoleStarter=\{[^\n]*?"digest":")[a-f0-9]+(")/,
  (_,head,tail)=>head+'0'.repeat(64)+tail)
assert.throws(()=>readLibrary(Buffer.from(corrupted)),/Corrupt bootstrap roster/)
const bundle=text=>text+'\n;window.__qaRoleLinks=()=>ywRosterRelations(YWVecMemApp);window.__qaRolePack=ywHasExternalCards;'
// Use the same cache-busting URL format accepted by the desktop loader.
const faultyURL='./index.app.js?v='+createHash('sha256').update(bundle(corrupted)).digest('hex').slice(0,20)
const baseCards=packed.cards.filter(c=>!c.fan||!c.library)
const added=packed.cards.find(c=>c.library&&c.fan&&!c.form)
assert.ok(added&&baseCards.length&&baseCards.length<packed.cards.length)
const checksum=rows=>createHash('sha256').update(JSON.stringify(rows)).digest('hex')
let serve='available',loads=0,hold,damaged=0
const {page,base,browser,srv}=await localBrowser(undefined,[],{serve(req,res,path){
  // A unique module URL keeps WebKit's loaded module cache from
  // satisfying the damaged-file test with a previously healthy copy.
  if(path==='index.html'&&req.url.includes('fault=seed')){
    const html=readFileSync(new URL('../../index.html',import.meta.url),'utf8')
    res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'})
      .end(html.replace(/\.\/index\.app\.js(?:\?v=[a-f0-9]{20})?"/g,faultyURL+'"'))
    return true
  }
  if(path==='index.app.js'){
    const fault=req.url===faultyURL.slice(1)
    if(fault) damaged++
    res.writeHead(200,{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'})
      .end(bundle(fault?corrupted:original.toString()))
    return true
  }
  if(path!==packed.file)return false
  loads++
  if(serve==='blocked'){res.writeHead(403,{'cache-control':'no-store'}).end();return true}
  if(serve==='hold'){
    assert.ok(!hold,'duplicate in-flight downloads')
    hold=()=>res.writeHead(200,{'content-type':'application/octet-stream','cache-control':'no-store'}).end(packed.packed)
    return true
  }
  return false
}})
const errors=[]
page.on('pageerror',error=>errors.push(error.name))
await page.addInitScript(()=>{
  if(top!==window)return
  Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}})
  sessionStorage.setItem('warmth.intro.session','1')
  if(!localStorage.getItem('yowen_session')&&!localStorage.getItem('yowen_supabase_auth_v1')){
    const data={'warmth.beta.welcome.v1':1,'warmth.intro.v2':1,'warmth.intro.seen':1,
      'warmth.guide.offer.v1':1,'warmth.create.auto':'off','warmth.localDraft.42':'草稿保存',
      yowen_supabase_auth_v1:JSON.stringify({refresh_token:'fixture',user:{id:'u_test'}}),
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})}
    for(const [k,v] of Object.entries(data))localStorage.setItem(k,v)
  }
})
const enter=async()=>{
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
}
const ready=()=>page.waitForFunction(()=>window.WarmthOS?.homeReady&&window.__yuwenLocal?.ok&&window.YWVecMemApp?.db,null,{timeout:35000})
const state=()=>page.evaluate(async()=>{
  const rows=YWVecMemApp.data.officials
  const bytes=new TextEncoder().encode(JSON.stringify([rows,__qaRoleLinks()]))
  return {
    count:rows.length,
    hash:[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join(''),
    draft:localStorage.getItem('warmth.localDraft.42'),released:typeof window.__ywTakeBoot==='undefined'
  }
})
const verify=async rows=>{
  const ids=new Set(rows.map(r=>r.id))
  const pairs=packed.links.filter(([a,b])=>ids.has(a)&&ids.has(b))
  assert.deepEqual(await state(),{count:rows.length,hash:checksum([rows,pairs]),draft:'草稿保存',released:true})
}
// Use the production engine, query and migration, but a private database.
// The legacy read occurs before migrations, and must work without the index.
const verifySavedRoster=async()=>{
  const proof=await page.evaluate(({ids,external})=>{
    const app=YWVecMemApp.db
    const spec=app.get("SELECT sql FROM sqlite_master WHERE type='index' AND name='idx_role_catalog'")
    if(!spec)return {indexed:false}
    const db=new app.raw.db.constructor()
    try{
      const starter=ids.map(id=>({id}))
      const check=()=>window.__qaRolePack(db,starter)
      db.exec(`CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);
        CREATE TABLE characters(id TEXT PRIMARY KEY,kind TEXT NOT NULL,data TEXT);
        WITH RECURSIVE seq(i) AS(VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<5000)
        INSERT INTO characters SELECT 'custom_'||i,'custom',printf('%0256d',i) FROM seq`)
      for(const id of ids)db.run("INSERT INTO characters VALUES(?,'official','{}')",[id])
      const before=check()
      db.run("INSERT INTO characters VALUES(?,'custom','{}')",[external])
      const legacy=check()
      db.exec(spec.sql)
      const migrated=check()
      db.run("DELETE FROM characters WHERE id=?",[external])
      const after=check()
      db.exec("BEGIN; UPDATE characters SET kind='official' WHERE id='custom_7'")
      const changed=check()
      db.exec('ROLLBACK')
      const undone=check()
      db.exec('CREATE TABLE an_accounts(id TEXT PRIMARY KEY)')
      db.run("INSERT INTO an_accounts VALUES(?)",[external])
      const angel=check()
      db.exec('DELETE FROM an_accounts')
      db.run("INSERT INTO settings VALUES('social:roster',?)",[JSON.stringify({off:[external]})])
      const social=check()
      db.run("UPDATE settings SET value='{'")
      const broken=check()
      db.exec('DELETE FROM settings')
      const plans=[]
      const final=window.__qaRolePack({exec(sql,args){
        if(sql.includes('FROM characters'))plans.push(...db.exec('EXPLAIN QUERY PLAN '+sql,args)[0].values.map(r=>r[3]))
        return db.exec(sql,args)
      }},starter)
      return {indexed:plans.some(s=>/USING COVERING INDEX idx_role_catalog\b/.test(s)),
        before,legacy,migrated,after,changed,undone,angel,social,broken,final}
    }finally{db.close()}
  },{ids:baseCards.map(c=>c.id),external:added.id})
  assert.deepEqual(proof,{indexed:true,before:false,legacy:true,migrated:true,after:false,
    changed:true,undone:false,angel:true,social:true,broken:true,final:false})
}
const addedRole=()=>page.evaluate(id=>YWVecMemApp.db.get('SELECT id,name,data FROM characters WHERE id=?',id),added.id)
const add=()=>page.evaluate(async id=>{
  const r=await fetch('/api/officials/'+encodeURIComponent(id)+'/add',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
  return [r.status,(await r.json()).character?.id??null]
},added.id)
const release=async()=>{
  for(let n=0;!hold&&n<250;n++)await page.waitForTimeout(20)
  assert.ok(hold,'expected a public archive request')
  hold()
  hold=null
}
const switchOwner=()=>page.evaluate(()=>{
  window.savedMirror=localStorage.getItem('yowen_session')
  localStorage.setItem('yowen_session',JSON.stringify({id:'test_changed'}))
})
const revertOwner=()=>page.evaluate(()=>localStorage.setItem('yowen_session',window.savedMirror))
try{
  await enter()
  await ready()
  await verifySavedRoster()
  assert.equal(loads,0)
  await verify(baseCards)
  await page.evaluate(()=>__yuwenLocal.flush())
  await enter()
  await ready()
  assert.equal(loads,0)
  await verify(baseCards)
  // A missing optional pack must never be served as a short list.
  serve='blocked'
  assert.deepEqual(await add(),[503,null])
  assert.equal(loads,1)
  assert.ok(!(await addedRole()))
  await verify(baseCards)
  assert.equal(await page.evaluate(async()=>(await fetch('/api/officials')).status),503)
  assert.equal(loads,2)
  serve='hold'
  const stale=add()
  for(let n=0;!hold&&n<250;n++)await page.waitForTimeout(20)
  assert.ok(hold)
  await switchOwner()
  await release()
  assert.deepEqual(await stale,[409,null])
  await revertOwner()
  assert.ok(!(await addedRole()))
  await verify(baseCards)
  assert.equal(loads,3)
  // A corrupted embedded subset must fall back to the pinned full pack.
  serve='available'
  await page.goto(base+'/index.html?from=intro&fault=seed',{waitUntil:'domcontentloaded'})
  await ready()
  assert.ok(damaged>0,'no damaged bundle was served')
  await verify(packed.cards)
  assert.equal(loads,4)
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.roles.preload')),null)
  // Preserve a social-only resident from an older version of the app.
  await page.evaluate(async id=>{
    YWVecMemApp.db.setSetting('social:roster',{off:[id],npc:[]})
    await __yuwenLocal.flush()
  },added.id)
  serve='available'
  await enter()
  await ready()
  await verify(packed.cards)
  assert.equal(loads,5)
  assert.ok(!(await addedRole()))
  // An old ANGEL account alone also needs its official relationships,
  // even without a character, a social roster entry or a preload hint.
  await page.evaluate(async id=>{
    const db=YWVecMemApp.db
    db.setSetting('social:roster',{off:[],npc:[]})
    YWAngel.migrate(db)
    db.run("INSERT INTO an_accounts(id,kind,name,handle,created_at,updated_at) VALUES(?,'official','本機測試','local',1,1)",id)
    localStorage.removeItem('warmth.roles.preload')
    await __yuwenLocal.flush()
  },added.id)
  await enter()
  await ready()
  await verify(packed.cards)
  assert.equal(loads,6)
  assert.ok(!(await addedRole()))
  await page.evaluate(async id=>{
    YWVecMemApp.db.run("DELETE FROM an_accounts WHERE id=?",id)
    localStorage.removeItem('warmth.roles.preload')
    await __yuwenLocal.flush()
  },added.id)
  serve='hold'
  await enter()
  await ready()
  await verify(baseCards)
  const joint=page.evaluate(async id=>{
    const canceled=new AbortController()
    const posting=fetch('/api/officials/'+encodeURIComponent(id)+'/add',{
      signal:canceled.signal,method:'POST',headers:{'Content-Type':'application/json'},body:'{}'
    }).then(r=>r.status,e=>e.name)
    const reads=[0,1,2].map(()=>fetch('/api/officials').then(async r=>[r.status,(await r.json()).length]))
    window.cancelJoining=()=>canceled.abort()
    return [await posting,...await Promise.all(reads)]
  },added.id)
  await page.waitForFunction(()=>!!window.cancelJoining)
  await page.evaluate(()=>window.cancelJoining())
  await release()
  const [stop,...reads]=await joint
  assert.ok(stop==='AbortError'||stop===409)
  for(const value of reads)assert.deepEqual(value,[200,packed.cards.length])
  assert.equal(loads,7)
  assert.ok(!(await addedRole()))
  await verify(packed.cards)
  serve='available'
  assert.deepEqual(await add(),[200,added.id])
  const stored=await addedRole()
  assert.ok(stored?.data)
  assert.equal(loads,7)
  // Force the same path as upgrading an old profile, where there is
  // no prefetch hint. The save itself must force complete verification.
  await page.evaluate(async()=>{
    await __yuwenLocal.flush()
    localStorage.removeItem('warmth.roles.preload')
  })
  serve='blocked'
  await enter()
  await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupFailed==='yes')
  assert.equal(await page.evaluate(()=>!!window.YWVecMemApp),false)
  assert.equal(await page.locator('#boot').getAttribute('data-startup-stage'),'library')
  assert.equal(loads,8)
  serve='available'
  await enter()
  await ready()
  await verify(packed.cards)
  assert.deepEqual(await addedRole(),stored)
  assert.equal(loads,9)
  assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.roles.preload')),'1')
  await enter()
  await ready()
  await verify(packed.cards)
  assert.deepEqual(await addedRole(),stored)
  assert.equal(loads,10)
  // A profile switch during an unhinted legacy boot cannot adopt a
  // detached SQLite handle or release it to the background scheduler.
  await page.evaluate(async()=>{
    await __yuwenLocal.flush()
    localStorage.removeItem('warmth.roles.preload')
  })
  serve='hold'
  await enter()
  await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupStage==='library')
  await switchOwner()
  await release()
  await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupFailed==='yes')
  assert.equal(await page.evaluate(()=>!!window.YWVecMemApp),false)
  await revertOwner()
  serve='available'
  await enter()
  await ready()
  assert.deepEqual(await addedRole(),stored)
  assert.equal(loads,12)
  // A returning device has its original auth session before the login
  // screen finishes rebuilding the local display record. The identity,
  // selected profile and SQLite file must remain identical.
  await page.evaluate(async()=>{
    await __yuwenLocal.flush()
    localStorage.removeItem('warmth.roles.preload')
    localStorage.removeItem('yowen_session')
  })
  serve='hold'
  await enter()
  await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupStage==='library')
  assert.deepEqual(await page.evaluate(()=>{
    const current=YWIdn.account
    const mirror=localStorage.getItem('yowen_session')
    localStorage.setItem('yowen_session',JSON.stringify({id:current,login:'tester',nick:'測試'}))
    return [current,mirror]
  }),['u_test',null])
  await release()
  await page.waitForFunction(()=>!!window.WarmthOS?.homeReady||document.getElementById('boot')?.dataset.startupFailed==='yes')
  assert.equal(await page.evaluate(()=>!!window.WarmthOS?.homeReady),true,'valid sign-in was blocked by mirror hydration')
  await ready()
  await verify(packed.cards)
  assert.deepEqual(await addedRole(),stored)
  assert.equal(loads,13)
  assert.deepEqual(errors,[])
  console.log('PASS on demand, concurrent access, cancellation, owner switches, invalid subset, legacy save and retry',baseCards.length,packed.cards.length)
}finally{await browser.close();srv.close()}

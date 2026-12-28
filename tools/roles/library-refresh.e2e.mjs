// Exercise real desktop startup, local APIs and a saved role without any
// cloud or model access. Intercept only the public binary at the test server.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {localBrowser} from '../check/browser-fixture.mjs'
import {readLibrary} from './library.mjs'

const packed=readLibrary(readFileSync(new URL('../../index.app.js',import.meta.url)))
const baseCards=packed.cards.filter(c=>!c.fan||!c.library)
const added=packed.cards.find(c=>c.form?.base&&c.form?.id)
assert.ok(added&&baseCards.length&&baseCards.length<packed.cards.length)
let serve='available',loads=0
const {page,base,browser,srv}=await localBrowser(undefined,[],{serve(req,res,path){
  if(path!==packed.file)return false
  loads++
  if(serve==='blocked'){res.writeHead(403,{'cache-control':'no-store'}).end();return true}
  return false
}})
const errors=[]
page.on('pageerror',error=>errors.push(error.name))
await page.addInitScript(()=>{
  if(top!==window)return
  Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}})
  sessionStorage.setItem('warmth.intro.session','1')
  if(!localStorage.getItem('yowen_session')){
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
try{
  await enter()
  await ready()
  await page.evaluate(()=>{
    const db=YWVecMemApp.db
    const stamp=Date.now()
    db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES('own-note','custom','我的角色',?, ?,?)",
      JSON.stringify({proactiveOff:true}),stamp,stamp)
    db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES('personal','custom','另一個角色',?, ?,?)",
      JSON.stringify({proactiveOff:true}),stamp,stamp)
    window.rosterChecks=[]
    const read=window.fetch
    window.fetch=async function(path,opts){
      const r=await read.call(this,path,opts)
      if(/^\/api\/officials(?:\?|$)/.test(String(path))){
        rosterChecks.push([r.status,(await r.clone().arrayBuffer()).byteLength,String(path).includes('view=joined')])
      }
      return r
    }
  })
  serve='blocked'
  await page.evaluate(()=>WarmthOS.nav('Library.html'))
  const panel=await (await page.locator('.wos-win[data-page="Library"] iframe').first().elementHandle()).contentFrame()
  const warn=panel.locator('[data-catalog-error]')
  await warn.waitFor()
  assert.equal(await panel.evaluate(()=>YWHub.S.list.some(x=>x.name==='我的角色')),true)
  assert.equal(await panel.evaluate(()=>YWHub.S._off.length),0)
  serve='available'
  await warn.locator('[data-a="retry"]').click()
  await panel.waitForFunction(n=>window.YWHub?.S?._off?.length===n&&YWHub.S.st.off==='ready',packed.cards.length)
  assert.equal(await warn.count(),0)
  const met=await page.evaluate(async id=>{
    const r=await fetch('/api/officials/'+encodeURIComponent(id)+'/add',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({opening:''})})
    if(r.status!==200)throw Error('unexpected response: '+r.status)
    return (await r.json()).character.id
  },added.id)
  assert.equal(met,added.form.base)
  const rows=await panel.evaluate(async id=>{
    const S=YWHub.S,first=S._off[0]
    await YWHub.reloadAll()
    const targets=S._off.filter(row=>row.chId===id)
    return {size:targets.length,selected:targets.filter(c=>c.added&&S.raw[c.id].added).length,same:first===S._off[0]}
  },met)
  assert.ok(rows.size>1&&rows.selected===rows.size&&rows.same)
  const stats=await page.evaluate(async()=>{
    const db=YWVecMemApp.db
    const initial={get:db.get,all:db.all}
    let reads=0,full=0
    for(const key of ['get','all'])db[key]=function(sql,...args){
      if(/\bFROM characters WHERE id/i.test(sql)){
        reads++
        if(/SELECT \*/i.test(sql))full++
      }
      return initial[key].call(this,sql,...args)
    }
    try{
      const joined=await fetch('/api/officials?view=joined')
      const now=await joined.json()
      const original=await fetch('/api/officials')
      const items=await original.json()
      if(!/no-store/.test(original.headers.get('cache-control'))||
        !/no-store/.test(joined.headers.get('cache-control')))throw Error('cache')
      if(!items.every(c=>c.added===now.joined.includes(c.charId)))throw Error('added flag')
      return {reads,full,joined:now.joined,calls:rosterChecks}
    }finally{Object.assign(db,initial)}
  })
  console.log('Membership refresh',rows,'queries',[stats.reads,stats.full],stats.calls)
  assert.deepEqual(stats.joined,[met])
  assert.equal(stats.reads,2)
  assert.equal(stats.full,0)
  assert.ok(stats.calls.filter(r=>r[2]).length>=2)
  assert.ok(stats.calls.some(r=>!r[2]&&r[1]>100000))
  assert.equal(loads,2)
  // With a full list in memory, an interrupted membership response must
  // not leave a stale "joined" flag or treat an empty response as valid.
  await page.evaluate(()=>{
    const read=window.fetch
    window.fetch=async function(path,opts){
      if(String(path)==='/api/officials?view=joined'){
        window.fetch=read
        return new Response('null',{headers:{'Content-Type':'application/json'}})
      }
      return read.call(this,path,opts)
    }
  })
  await panel.evaluate(()=>YWHub.reloadAll())
  await warn.waitFor()
  assert.ok(await panel.evaluate(()=>!YWHub.S._off.length&&YWHub.S.list.some(c=>c.name==='我的角色')))
  await warn.locator('[data-a="retry"]').click()
  await panel.waitForFunction(id=>YWHub.S._off.filter(c=>c.chId===id&&c.added).length>=2,met)
  assert.equal(loads,2)
  assert.deepEqual(errors,[])
}finally{await browser.close();srv.close()}

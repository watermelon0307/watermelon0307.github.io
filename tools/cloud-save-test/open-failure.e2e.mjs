// Boot on loopback with synthetic records. Inject failures in the shipped
// module at three boundaries. A failed open must never become a writer.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {localBrowser} from '../check/browser-fixture.mjs'

const entry=await readFile(new URL('../../index.app.js',import.meta.url),'utf8')
const boundaries={
  schema:['    this.raw.exec("CREATE INDEX IF NOT EXISTS idx_memories_shared','this.raw'],
  device:['  if (fields.length) db.exec("DELETE FROM settings WHERE " + where);','device'],
  routes:['  window.WarmthFavorites?.watchMessages(e.ctx, ZoA);','e.ctx.db.raw']
}
const instrument=(source,mode)=>{
  const [anchor,raw]=boundaries[mode]
  assert.equal(entry.split(anchor).length,2,mode)
  // The device migration removes credentials from the SQL image before
  // handing them to the separate local store. Interrupt at that exact line.
  const probe=`
    if (window.bootFixture===${JSON.stringify(mode)}) {
      const raw=${raw==='device'?'null':raw};
      const sqlite=${raw==='device'?'db':'raw.db'};
      sqlite.exec("DELETE FROM messages WHERE id='original'");
      sqlite.exec("INSERT INTO settings(key,value) VALUES ('unfinished','1')");
      window.interrupted={key:${raw==='device'?'"sqlite:"+Xs.join(IF.dataDir,"yuwen.db")':'raw.key'},
        active:()=>DD.size,save:bD,
        closed:()=>{try{sqlite.exec("SELECT 1");return false}catch{return true}}};
      throw Error("private-fixture-marker");
    }
  `
  return source.replace(anchor,raw==='device'?anchor+probe:probe+anchor)
}
const source=Object.keys(boundaries).reduce(instrument,entry)
const {page,browser,srv,base}=await localBrowser(undefined,[],{
  serve(req,res,path,type){
    if(path!=='index.app.js')return
    res.writeHead(200,{'content-type':type,'cache-control':'no-store'}).end(source)
    return true
  }
})
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
const open=async mode=>{
  await page.goto(base+'/index.html?from=intro&fault='+mode,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupFailed==='yes'||
    window.WarmthOS?.homeReady&&window.__yuwenLocal?.ok&&window.YWVecMemApp?.db,null,{timeout:45000})
  const failed=await page.evaluate(()=>document.getElementById('boot')?.dataset.startupFailed==='yes')
  assert.equal(failed,mode!=='ok',mode)
  if(failed)assert.doesNotMatch(await page.locator('#boot .boot-msg[role=alert]').textContent(),/private-fixture-marker|original|u_open_test/)
}
const snapshot=()=>page.evaluate(async()=>{
  const key=window.interrupted?.key||YWVecMemApp.db.raw.key
  const data=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('yuwen-html')
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const db=req.result,read=db.transaction('files').objectStore('files').get(key)
      read.onsuccess=()=>resolve(read.result)
      read.onerror=()=>reject(read.error)
      db.close()
    }
  })
  if(!data)return null
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)))
})
const interrupted=async(mode,expected)=>{
  // The full public roster has its own boot path without a pre-opened
  // database handle. Cover that path on a returning profile as well.
  if(mode==='routes')await page.evaluate(()=>localStorage.setItem('warmth.roles.preload','1'))
  await open(mode)
  if(mode==='routes')assert.ok(await page.evaluate(()=>performance.getEntriesByType('resource')
    .some(entry=>new URL(entry.name).pathname.startsWith('/roles/packs/'))))
  assert.equal(await page.evaluate(()=>!!window.interrupted),true,mode)
  // Allow the automatic write deadline and simulate the forced save on exit.
  await page.waitForTimeout(540)
  const result=await page.evaluate(async()=>{
    const {save,active,closed}=window.interrupted
    await save()
    return {writers:active(),closed:closed()}
  })
  const actual=await snapshot()
  console.log(mode,expected?'returning':'first',{...result,unchanged:JSON.stringify(expected)===JSON.stringify(actual)})
  assert.deepEqual(actual,expected,'a failed boot modified the last good SQL image')
  assert.deepEqual(result,{writers:0,closed:true})
}
try{
  await page.addInitScript(()=>{
    if(top!==window)return
    // The sign-in bootstrap strips query parameters before module evaluation.
    window.bootFixture=new URL(location.href).searchParams.get('fault')
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_open_test',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await interrupted('schema',null)
  await open('ok')
  await page.evaluate(async()=>{
    const db=YWVecMemApp.db
    db.run("INSERT INTO messages(id,conversation_id,sender,content,created_at) VALUES ('original','test-room','user','舊對話',1)")
    db.run("INSERT INTO memories(id,character_id,content,source_message_id,created_at) VALUES('original','test-role','舊記憶','original',1)")
    db.run("INSERT OR REPLACE INTO settings(key,value) VALUES ('image_gen',?)",JSON.stringify({model:'test-device'}))
    await __yuwenLocal.flush()
  })
  const saved=await snapshot()
  assert.ok(saved)
  for(const step of Object.keys(boundaries))await interrupted(step,saved)
  await open('ok')
  const read=()=>page.evaluate(()=>{
    const db=YWVecMemApp.db
    return [db.get("SELECT content FROM messages WHERE id='original'")?.content,
      db.get("SELECT content FROM memories WHERE id='original'")?.content,
      db.getSetting('image_gen')?.model,db.getSetting('unfinished',null),
      db.get("SELECT count(*) AS n FROM settings WHERE key='image_gen'").n]
  })
  assert.deepEqual(await read(),['舊對話','舊記憶','test-device',null,0])
  await page.evaluate(async()=>{
    YWVecMemApp.db.setSetting('recovered-profile',1)
    await __yuwenLocal.flush()
  })
  await open('ok')
  assert.deepEqual(await read(),['舊對話','舊記憶','test-device',null,0])
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('recovered-profile')),1)
  assert.deepEqual(errors,[])
  console.log('✓ no automatic or exit write on interrupted open, retry migrates device data and resumes writes')
}finally{await browser.close();srv.close()}

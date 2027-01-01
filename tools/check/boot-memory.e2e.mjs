// Disposable, same-origin storage only. Check the actual memory deletion
// route after a missing chapter engine, including a clean reopen.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {localBrowser} from './browser-fixture.mjs'

const chapters='yw-chapters.js', mind='yw-mind.js', files='yw-memfile.js'
const assets=[chapters,mind,files]
let mode='', visits=new Map()
const {browser,page,base,srv}=await localBrowser({width:320,height:568},[],{
  mobileTouch:true,
  async serve(req,res,path,type){
    if(!assets.includes(path))return
    const seen=visits.get(path)||[]
    seen.push(new URL(req.url,'http://localhost').search)
    visits.set(path,seen)
    const first=seen.length===1
    const out=(status,text,cache='no-store')=>{
      res.writeHead(status,{'content-type':type,'cache-control':cache}).end(text)
      return true
    }
    if(mode==='cached' && first) return out(200,'/* stale intermediary response */','public, max-age=300')
    if(mode==='switched' && path===chapters && !first)
      await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')))
    if((mode==='once'||mode==='switched'||mode==='altered')&&first || mode==='lost:'+path)
      return out(503,'synthetic-transport-error')
    const src=await readFile(new URL('../../'+path,import.meta.url),'utf8')
    if(mode==='altered' && path===chapters) return out(200,'window.__altered=true;\n'+src)
    return out(200,src)
  }
})
const uncaught=[]
page.on('pageerror',e=>uncaught.push([mode,e.name]))
function counts(...expected){
  assert.deepEqual(assets.map(k=>visits.get(k)?.length),expected)
  for(const seen of visits.values()) if(seen.length===2)assert.notEqual(seen[0],seen[1])
}
async function open(next){
  mode=next
  visits=new Map()
  await page.goto(base+'/index.html?fixture=memory-boot',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupFailed==='yes'||
    window.WarmthOS?.homeReady&&window.__yuwenLocal?.ok&&!!window.YWVecMemApp?.db,null,{timeout:45000})
  return page.evaluate(()=>({
    app:!!window.YWVecMemApp?.db,ready:!!window.__yuwenLocal?.ok,altered:!!window.__altered,
    modules:[!!window.YWChapters?.forget,!!window.ywMind?.pm?.epForget,!!window.YWMemFile?.forgetCharacter]
  }))
}
async function snapshot(){
  return page.evaluate(()=>{
    const db=YWVecMemApp.db
    return [
      db.get("SELECT COUNT(*) n FROM memories WHERE id='recall'").n,
      db.get("SELECT hold FROM chat_chapters WHERE id='chapter'").hold,
      db.getSetting('mind:ep:room',[]).length,
      db.get("SELECT scope FROM mem_file WHERE id='file'").scope
    ]
  })
}
try{
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.create.auto':'off','warmth.ost':'{"on":false}',yowen_session:JSON.stringify({id:'u_memory_assets',login:'local',nick:'測試'})
    }))localStorage.setItem(key,value)
  })
  const ok={app:true,ready:true,altered:false,modules:[true,true,true]}
  // A profile with no relevant records can still open. Its unrelated
  // data is safe even when an optional memory module stays unavailable.
  assert.deepEqual(await open('lost:'+chapters),{...ok,modules:[false,true,true]})
  counts(2,1,1)
  assert.deepEqual(await open('normal'),ok)
  counts(1,1,1)
  await page.evaluate(async()=>{
    const db=YWVecMemApp.db,now=Date.now(),line='週四下午四點要去聽海浪'
    db.run("INSERT INTO characters(id,name,data,created_at,updated_at) VALUES('river','小河',?, ?,?)",JSON.stringify({proactiveOff:true}),now-60000,now)
    db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES('room','direct',?,'{}',?)",JSON.stringify(['river']),now-60000)
    db.run("INSERT INTO memories(id,character_id,content,source,created_at) VALUES('recall','river',?,'user',?)",line,now)
    db.run("INSERT INTO chat_chapters(id,conversation_id,title,summary,end_at,created_at,updated_at) VALUES('chapter','room','海邊',?,?,?,?)",line,now,now,now)
    db.run("INSERT INTO mem_file(id,tab,level,content,scope,created_at,updated_at) VALUES('file','other','normal','僅指定角色',?,?,?)",JSON.stringify(['river']),now,now)
    db.setSetting('mind:ep:room',[{t:line}])
    await __yuwenLocal.flush()
  })
  const reopened=await open('once')
  const before=[1,'',1,'["river"]'],after=[0,'forgot',0,'["river"]']
  assert.deepEqual(await snapshot(),before)
  const result=await page.evaluate(async()=>{
    const res=await fetch('/api/memories/recall?hard=1&characterId=river',{method:'DELETE'})
    return [res.status,(await res.json()).affected]
  })
  assert.deepEqual(result,[200,1])
  const removed=await snapshot()
  console.log('one interruption',reopened.modules,result,removed)
  assert.deepEqual(removed,after)
  assert.deepEqual(reopened,ok)
  counts(2,2,2)
  // Restore a source before simulating failure. Never make the owner
  // permanently forget anything merely by GETting a module.
  await page.evaluate(async()=>{
    const db=YWVecMemApp.db
    db.run("INSERT INTO memories(id,character_id,content,source,created_at) VALUES('recall','river','一筆新的記憶','user',?)",Date.now())
    db.setSetting('mind:ep:room',[{t:'新的摘要'}])
    await __yuwenLocal.flush()
  })
  for(const scenario of ['lost:'+chapters,'lost:'+mind,'lost:'+files,'altered','switched']){
    const closed=await open(scenario)
    assert.deepEqual([closed.ready,closed.app,closed.altered],[false,false,false],mode)
    const msg=await page.locator('#boot .boot-msg[role=alert]').textContent()
    assert.match(msg,/請重新整理/)
    if(scenario!=='switched'){
      assert.match(msg,/記憶元件/)
      assert.equal(await page.locator('#wos-stuck #yw-retry-recall').innerText(),'再試一次')
      assert.equal(await page.locator('#yw-boot-backups').count(),0)
    }
    assert.doesNotMatch(msg,/synthetic-transport-error|u_memory_assets|新的摘要|小河/)
    counts(...assets.map(k=>mode.startsWith('lost:')&&mode!=='lost:'+k?1:2))
  }
  await page.evaluate(()=>localStorage.setItem('warmth.lang','en'))
  assert.equal((await open('lost:'+files)).ready,false)
  assert.match(await page.locator('#boot .boot-msg[role=alert]').textContent(),/memory components/)
  mode='normal'
  visits=new Map()
  await page.locator('#wos-stuck').getByRole('button',{name:'Try again',exact:true}).click()
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&!!window.YWVecMemApp?.db,null,{timeout:45000})
  counts(1,1,1)
  assert.deepEqual(await snapshot(),[1,'forgot',1,'["river"]'])
  assert.deepEqual(await open('cached'),ok)
  counts(2,2,2)
  assert.deepEqual(await snapshot(),[1,'forgot',1,'["river"]'])
  assert.deepEqual(uncaught,[])
  console.log('✓ no baseline duplicates, verified retry, memory deletion includes chapters and episode summaries, interrupted profiles stay intact')
}finally{await browser.close();srv.close()}

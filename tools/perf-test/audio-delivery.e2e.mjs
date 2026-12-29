// Only a local test account, empty track metadata and an in-process SQLite DB.
// Lose the response AFTER the real message handler commits, then explicitly retry.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'

const {base,browser,context,page,srv}=await localBrowser({width:390,height:844},[],{
  persistentWebKit:true,
  serve(req,res,path) {
    if (path!=='test-seed') return
    res.writeHead(200,{'content-type':'text/html;charset=utf-8'})
    res.end('<!doctype html><body><script src="/yw-music-account.js"></script>')
    return true
  }
})
const errors=[]
try {
  page.setDefaultTimeout(18000)
  page.on('pageerror',e=>errors.push(e.name))
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.assign(localStorage,{
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    });
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/test-seed')
  await page.evaluate(async()=>{
    const L=YWMusicAccount
    L.activate("u_test")
    await L.library.put({id:"sample",name:"測試用項目",source:"local"})
    L.write("yw_audio_v1",{currentId:"sample"})
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok &&
    window.YWVecMemApp?.db && window.__ywAudio?.ownerId)
  const route=await page.evaluate(async()=>{
    const app=YWVecMemApp
    app.llm.get=()=>({name:"test",model:"test",stream:async()=>""})
    const create=async(path,body)=>{
      const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})
      if(!r.ok)throw Error("seed "+r.status)
      return r.json()
    }
    const {character:{id}}=await create("/api/characters",{name:"測試者",data:{opening:"測試訊息"}})
    const room=app.db.get("SELECT id FROM conversations WHERE type='direct' AND json_extract(members,'$[0]')=?",id) ||
      await create("/api/conversations",{type:"direct",members:[id]})
    const url="/api/conversations/"+room.id+"/messages"
    const qa=window.receipts={codes:[],keys:[],url,request:window.fetch.bind(window),id:room.id}
    window.fetch=async (path,init)=>{
      if (path!==url || init?.method!=="POST") return qa.request(path,init)
      qa.keys.push(JSON.parse(init.body).operationId)
      const r=await qa.request(path,init)
      const m=await r.clone().json()
      qa.codes.push([r.status,m.id,!!m.dup])
      if (qa.codes.length===1) throw new TypeError("simulated response loss")
      return r
    }
    location.hash="#/chat/"+room.id
    return room.id
  })
  await page.waitForFunction(cid=>__ywAudio.currentChatId()===cid,route)
  await page.evaluate(async()=>{
    await __ywAudio.refreshTracks()
    if (!__ywAudio.current) throw Error("No fixture track: "+__ywAudio.ownerId)
    __ywAudio.openPanel("now")
  })
  await page.locator("#ywAudioRoot .ywm-actions [data-chat]").click()
  const text="回執中斷只寫入一次"
  const field=page.locator("#ywaChatInput")
  const button=page.locator("#ywaChatForm button")
  await field.fill(text)
  await button.click()
  await page.waitForFunction(()=>document.querySelector("#ywaChatForm button")?.textContent==="重送")
  assert.equal(await field.inputValue(),text)
  await button.click()
  await page.waitForFunction(()=>document.querySelector("#ywaChatInput")?.value==="")
  const result=await page.evaluate(async text=>{
    const {codes,keys,url,request,id}=receipts
    const q=YWVecMemApp.db.get("SELECT COUNT(*) n FROM messages WHERE conversation_id=? AND sender='user' AND content=?",id,text)
    const rows=await (await request(url+"?limit=30")).json()
    return {codes,keys,db:q.n,ui:rows.filter(m=>m.content===text).length}
  },text)
  assert.equal(result.db,1)
  assert.equal(result.ui,1)
  assert.equal(result.keys.length,2)
  assert.equal(result.keys[0],result.keys[1])
  assert.ok(result.codes[0][1])
  assert.deepEqual(result.codes,[[200,result.codes[0][1],false],[200,result.codes[0][1],true]])
  assert.equal(await page.locator(".ywa-chat .ywa-line.me",{hasText:text}).count(),1)
  assert.deepEqual(errors,[])
  console.log("✓ real SQLite and /messages: two explicit submissions with a lost acknowledgement, one stored message, one bubble")
} finally {
  await context.close();await browser.close();srv.close()
}

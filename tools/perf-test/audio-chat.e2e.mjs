// Exercise real profile storage with synthetic metadata and empty media only.
// No audio provider, real account, model or third-party service is used.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const {base,page,srv,browser}=await localBrowser({width:390,height:844},[],{
  persistentWebKit:true,
  serve(req,res,path){
    if(!['store','empty'].includes(path))return
    res.writeHead(200,{'content-type':'text/html;charset=utf-8','cache-control':'no-store'})
    res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel=stylesheet href="/yw-audio.css"><body>'+(path==='empty'?'':[
      'yw-music-account','yw-audio'
    ].map(f=>'<script src="/'+f+'.js"></script>').join('')))
    return true
  }
})
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
try{
  page.setDefaultTimeout(8000)
  let imports=0
  page.on("request",r=>{if(r.url().includes("/os/audio-chat.mjs"))imports++})
  await page.addInitScript(()=>{
    window.YowenID={session:()=>({id:"test",mode:"demo"})}
    const handlers=new Set(), later=window.setInterval
    const qa=window.qa={reads:0,posts:[],handlers,polls:0,shares:0,stops:0,
      emit(ev){for(const fn of handlers)fn(ev)},
      rows:Array.from({length:30},(_,i)=>({id:"m"+i,conversationId:"fixture",
        kind:"text",sender:"friend",content:"訊息 "+i+" ".repeat(2)+"文字".repeat(32)}))}
    const timer=window.setTimeout
    window.setTimeout=(fn,ms,...args)=>{
      if (ms===20000 && qa.delay) qa.expire=fn
      return timer(fn,ms,...args)
    }
    window.WarmthOS={subscribe(fn){handlers.add(fn);return ()=>handlers.delete(fn)}}
    window.setInterval=(fn,ms,...args)=>{if(ms===2200)qa.polls++;return later(fn,ms,...args)}
    window.fetch=async(url,init={})=>{
      if (url.endsWith("/action")){
        qa.shares++
        await new Promise(r=>qa.shared=r)
        return Response.json({ok:true})
      }
      if (!url.startsWith("/api/conversations/"))throw Error("unexpected request")
      if (init.method==="POST") {
        const body=JSON.parse(init.body)
        qa.posts.push(body)
        await new Promise(resolve=>qa.reply=resolve)
        if (qa.fail) throw new TypeError("disconnected")
        return Response.json({id:"our",sender:"user",content:body.text,conversationId:"fixture",kind:"text"})
      }
      qa.reads++
      if (qa.pause) await new Promise(resolve=>{
        qa.resume=resolve
        init.signal.addEventListener("abort",()=>{qa.stops++;resolve()},{once:true})
      })
      if (qa.reject) return new Response("",{status:503})
      return Response.json(url.includes("/fixture/")?qa.rows:[])
    }
  })
  await page.goto(base+"/store#/chat/fixture")
  await page.evaluate(async()=>{
    await YWMusicAccount.library.put({id:"stub",name:"離線測試",source:"local"})
    localStorage.setItem("yw_audio_v1:account:test",JSON.stringify({currentId:"stub"}))
  })
  const form="#ywaChatForm",input=page.locator("#ywaChatInput")
  async function start(){
    await page.reload()
    await page.evaluate(async()=>{ await __ywAudio.refreshTracks();__ywAudio.openPanel("now") })
    await page.waitForSelector(".ywm-actions [data-chat]")
  }
  async function open(){
    await page.locator(".ywm-actions [data-chat]").click()
    await input.waitFor()
    await page.waitForFunction(()=>qa.handlers.size===1 && qa.reads>0 && !document.querySelector("[data-reload]").disabled)
  }
  await start()
  assert.equal(imports,0)
  const attempts=[]
  const stop=async route=>{
    const url=new URL(route.request().url())
    attempts.push(url.pathname+url.search)
    await route.fulfill({status:503,headers:{'Cache-Control':'no-store'},body:'offline'})
  }
  await page.route('**/os/audio-chat.mjs*',stop,{times:2})
  for(let i=1;i<=2;i++){
    const btn=page.locator('.ywm-actions [data-chat]')
    await btn.click()
    await page.waitForFunction(()=>!document.querySelector('.ywm-actions [data-chat]').hasAttribute('aria-busy'))
    assert.equal(imports,i)
    assert.equal(await input.count(),0)
    assert.deepEqual(await page.evaluate(()=>[qa.reads,qa.posts.length,qa.handlers.size]),[0,0,0])
  }
  await open()
  assert.equal(imports,3)
  assert.deepEqual(attempts,['/os/audio-chat.mjs','/os/audio-chat.mjs'])
  assert.equal(await page.locator(".ywa-line").count(),30)
  await input.fill("保留我的草稿")
  const basepos=await page.evaluate(async()=>{
    const chat=document.querySelector("#ywaChatBody")
    chat.scrollTop=460
    const el=chat.children[10], before=el.getBoundingClientRect().top
    __ywAudio.audioEl.dispatchEvent(new Event("pause"))
    await __ywAudio.refreshTracks()
    qa.emit({type:"message",message:{conversationId:"unrelated",kind:"text"}})
    for(let i=0;i<60;i++){
      qa.rows[29].content="更新 "+i
      qa.emit({type:"message_update",message:qa.rows[29]})
    }
    return before
  })
  await page.waitForFunction(()=>document.querySelector(".ywa-line:last-child").textContent==="更新 59")
  assert.equal(await input.inputValue(),"保留我的草稿")
  assert.equal(await page.evaluate(()=>qa.reads),1)
  await page.evaluate(()=>{
    qa.rows.shift()
    qa.rows.push({...qa.rows[0],id:"new",content:"<img onerror=bad>"})
    for(let i=0;i<30;i++)qa.emit({type:"message",message:qa.rows.at(-1)})
  })
  await page.waitForFunction(()=>document.querySelector(".ywa-line:last-child").textContent==="<img onerror=bad>")
  assert.equal(await page.locator("#ywaChatBody img").count(),0)
  assert.equal(await page.evaluate(()=>qa.reads),2)
  assert.ok(Math.abs(await page.locator('[data-id="m10"]').evaluate(el=>el.getBoundingClientRect().top)-basepos)<2)
  const submit=()=>page.locator(form).evaluate(el=>{el.requestSubmit();el.requestSubmit()})
  await submit()
  assert.deepEqual(await page.evaluate(()=>[qa.posts.length,qa.polls]),[1,0])
  await page.evaluate(()=>{qa.fail=true;qa.reply()})
  await page.waitForFunction(()=>document.querySelector("#ywaChatForm button").textContent==="重送")
  assert.equal(await input.inputValue(),"保留我的草稿")
  const op=await page.evaluate(()=>qa.posts[0].operationId)
  assert.match(op,/^[\w-]{12,80}$/)
  await start()
  await open()
  assert.equal(await input.inputValue(),"保留我的草稿")
  assert.equal(await page.evaluate(()=>qa.posts.length),0)
  await submit()
  assert.equal(await page.evaluate(()=>qa.posts[0].operationId),op)
  await input.fill("下一則")
  await page.keyboard.press("Escape")
  assert.equal(await page.evaluate(()=>qa.handlers.size),0)
  await open()
  await submit()
  assert.equal(await page.evaluate(()=>qa.posts.length),1)
  await page.evaluate(()=>qa.reply())
  await page.waitForFunction(()=>!document.querySelector("#ywaChatForm button").disabled)
  assert.equal(await input.inputValue(),"下一則")
  await submit()
  assert.notEqual(await page.evaluate(()=>qa.posts.at(-1).operationId),op)
  await input.fill("另一段草稿")
  await page.evaluate(()=>{qa.fail=true;qa.reply()})
  await page.locator("[data-retry]").click()
  assert.equal(await page.evaluate(()=>qa.posts.at(-1).operationId===qa.posts.at(-2).operationId),true)
  await page.evaluate(()=>{qa.fail=false;qa.reply()})
  await page.waitForFunction(()=>!document.querySelector("#ywaChatForm button").disabled)
  assert.equal(await input.inputValue(),"另一段草稿")
  console.log("✓ one initial read, 60 edits without a read, 30-event burst batched, reading anchor and edits preserved, no polling")
  await page.evaluate(()=>{qa.reject=true;qa.emit({type:"refresh",scope:"conversations"})})
  await page.waitForFunction(()=>document.querySelector("[data-read]").textContent.includes("失敗"))
  assert.equal(await page.locator(".ywa-line").count(),30)
  await page.evaluate(()=>{qa.reject=false;qa.pause=true})
  await page.locator("[data-reload]").click()
  await page.waitForFunction(()=>!!qa.resume)
  await page.evaluate(()=>{location.hash="#/chat/other"})
  await input.waitFor({state:"detached"})
  assert.deepEqual(await page.evaluate(()=>[qa.stops,qa.handlers.size]),[1,0])
  await page.evaluate(()=>{qa.pause=false})
  await open()
  assert.equal(await input.inputValue(),"")
  assert.equal(await page.locator(".ywa-line").count(),0)
  await page.evaluate(()=>{location.hash="#/chat/fixture"})
  await input.waitFor({state:"detached"})
  await open()
  assert.equal(await input.inputValue(),"另一段草稿")
  // A transport which ignores cancellation must not leave the form blocked.
  await page.evaluate(()=>{qa.delay=true})
  await submit()
  await page.evaluate(()=>{qa.late=qa.reply;qa.expire()})
  await page.waitForFunction(()=>document.querySelector("#ywaChatForm button").textContent==="重送")
  assert.equal(await input.inputValue(),"另一段草稿")
  await submit()
  await page.evaluate(()=>qa.late())
  assert.equal(await input.inputValue(),"另一段草稿")
  await page.evaluate(()=>qa.reply())
  await page.waitForFunction(()=>document.querySelector("#ywaChatInput").value==="")
  assert.equal(await page.evaluate(()=>qa.posts.at(-1).operationId===qa.posts.at(-2).operationId),true)
  await input.fill("登出測試")
  await page.evaluate(()=>__ywAudio.back())
  assert.equal(await input.count(),0)
  await page.evaluate(()=>{
    const share=document.querySelector("[data-share]")
    share.click();share.click()
    document.dispatchEvent(new Event("yw:owner-leaving"))
    qa.shared()
  })
  assert.deepEqual(await page.evaluate(()=>[qa.shares,qa.polls,qa.handlers.size,sessionStorage.getItem("yw_audio_drafts_v1:test")]),[1,0,0,null])
  // Logging out after a reload also drops drafts before the module is loaded.
  await page.evaluate(()=>sessionStorage.setItem("yw_audio_drafts_v1:test",'[["fixture","unsent",null]]'))
  await start()
  await page.evaluate(()=>document.dispatchEvent(new Event("yowen:logout")))
  assert.equal(await page.evaluate(()=>sessionStorage.getItem("yw_audio_drafts_v1:test")),null)
  assert.deepEqual(errors,[])
  console.log("✓ explicit retry across reload, same operation on lost ack, independent drafts, late reads cancelled, owner cleanup")
}finally{await browser.close();srv.close()}

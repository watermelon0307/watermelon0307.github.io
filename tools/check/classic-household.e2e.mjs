import {localBrowser} from './browser-fixture.mjs'
import assert from 'node:assert/strict'
// Only use this temporary loopback profile. Normal WOS comes first. For
// the fallback routes, detach the shell which otherwise redirects them.
let standalone=false
const errors=[], requests=[]
let release, fail=true
const held=new Promise(done=>{release=done})
const script='yw-cohab.js', style='yw-cohab.css'
const problem=process.env.PANEL_CSS==='1'?style:script
const other=problem===style?script:style
async function serve(req,res,path){
  if(path===script || path===style) {
    requests.push(path)
    if (path===problem && fail) {
      res.writeHead(503,{'cache-control':'no-store'}).end('offline')
      return true
    }
    if (path===other) await held
  }
  if(standalone&&path==='warmth-os.js'){
    res.writeHead(200,{'Content-Type':'text/javascript'}).end(
      'document.documentElement.classList.add("wos-legacy");document.documentElement.classList.remove("wos-boot")')
    return true
  }
  return false
}
const {page,context,browser,srv,base}=await localBrowser(undefined,[],{serve})
page.on('pageerror',e=>errors.push(e.name))
const go=route=>page.evaluate(route=>{location.hash='#'+route},route)
await page.addInitScript(()=>{
  if(window!==top)return
  Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}})
  sessionStorage.setItem('warmth.intro.session','1')
  const data={'warmth.beta.welcome.v1':1,'warmth.intro.v2':1,'warmth.intro.seen':1,
    'warmth.guide.offer.v1':1,'warmth.create.auto':'off','warmth.lang':'zh-Hant','warmth.ost':'{"on":false}',
    yowen_supabase_auth_v1:JSON.stringify({refresh_token:'fixture',user:{id:'classic_fixture'}}),
    yowen_session:JSON.stringify({id:'classic_fixture',login:'fixture',nick:'測試'})}
  for(const [k,v] of Object.entries(data))localStorage.setItem(k,v)
})
try {
  const url=base+'/index.html?from=intro&skipOnboarding'
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok,null,{timeout:30000})

  assert.deepEqual(requests,[])
  const people=await page.evaluate(async()=>{
    const list=[]
    for(const name of ['青杉','楓葉']) {
      const created=await fetch('/api/characters',{method:'POST',
        body:JSON.stringify({name,kind:'custom',data:{age:'28',relation:'同事'}}),
        headers:{'content-type':'application/json'}})
      if(!created.ok) throw Error('character '+created.status)
      const id=(await created.json()).character.id
      const data=await (await fetch('/api/conversations')).json()
      const room=(data.conversations||data).find(row=>row.type==='direct'&&row.members.includes(id))
      list.push({name,id,room:room.id})
    }
    await __yuwenLocal.flush()
    return list
  })
  const [a,b]=people
  standalone=true
  await page.goto(url+'#/me/about',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && document.querySelector('#root>.app')?.textContent.includes('關於與安全'))
  await page.evaluate(()=>{
    const fetchLocal=window.fetch.bind(window)
    const stats=window.stats={reads:[],chat:0,directory:0,writes:0}
    window.fetch=async function(input,init){
      const path=new URL(input.url||input,location.href).pathname
      if (/^\/api\/conversations\/[^/]+$/.test(path)) stats.chat++
      if (path==='/api/characters') stats.directory++
      if (!path.startsWith('/api/cohab/'))return fetchLocal(input,init)
      if(init?.method==='POST') stats.writes++
      stats.reads.push(path)
      if(stats.fail){
        stats.fail=false
        return new Response(JSON.stringify({error:'請重試讀取'}),{status:503})
      }
      // Capture the real result. Deliberately ignore cancellation in the
      // delivery layer, as with an already queued completion on a slow device.
      const reply=await fetchLocal(input,init)
      if(stats.slow) {
        stats.slow=false
        stats.pending=init?.signal
        await new Promise(done=>{stats.resume=done})
      }
      return reply
    }
  })
  const trigger=page.locator('.composer .ywc-chat-btn')
  const root=page.locator('#ywCohabRoot')
  async function visit(who){
    await go('/chat/'+who.room)
    await page.waitForFunction(({room,name})=>{
      const el=document.querySelector('.composer textarea')
      return location.hash.endsWith(room)&&el?.placeholder.includes(name)
    },who)
    await trigger.waitFor()
    assert.equal(await trigger.count(),1)
  }
  await visit(a)
  const field=page.locator('.composer textarea')
  await field.fill('保留草稿')
  assert.deepEqual(requests,[])
  assert.equal(await root.count(),0)
  const before=await page.evaluate(()=>[stats.chat,stats.directory])
  await trigger.click()
  await page.waitForFunction(()=>document.body.innerText.includes('面板暫時無法載入'))
  assert.equal(await field.inputValue(),'保留草稿')
  assert.equal(await root.count(),0)
  assert.deepEqual(await page.evaluate(()=>[stats.chat,stats.directory]),before)
  assert.deepEqual([...requests].sort(),[script,style].sort())
  fail=false
  await trigger.click()
  await page.waitForFunction(()=>window.__ywCohab?.open)
  await trigger.evaluate(button=>button.click())
  await visit(b)
  release()
  await page.waitForFunction(()=>!window.__ywCohab.open)
  assert.equal(await root.count(),0)
  assert.equal(await page.evaluate(()=>stats.reads.length),0)
  console.log('✓ cold desktop and direct chat, single failed asset, retry, navigation during load',problem)
  await page.evaluate(()=>{stats.fail=true})
  await trigger.click()
  const retry=root.locator('[data-act=refresh]')
  await retry.waitFor()
  assert.ok((await root.innerText()).includes('請重試讀取'))
  await retry.click()
  await page.waitForFunction(id=>window.__ywCohab?.snapshot?.character.id===id,b.id)
  assert.ok((await root.innerText()).includes(b.name))
  assert.equal(await page.locator('link[href*="yw-cohab.css"]').count(),1)
  assert.equal(requests.filter(k=>k===problem).length,2)
  assert.equal(requests.filter(k=>k===other).length,1)
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.act),'close')
  await page.keyboard.press('Escape')
  await root.waitFor({state:'detached'})
  assert.equal(await trigger.evaluate(el=>el===document.activeElement),true)
  await visit(a)
  await page.evaluate(()=>{stats.slow=true})
  await trigger.click()
  await page.waitForFunction(()=>!!stats.resume)
  await visit(b)
  assert.ok(await page.evaluate(()=>stats.pending?.aborted))
  await trigger.click()
  await page.waitForFunction(id=>window.__ywCohab.snapshot?.character.id===id,b.id)
  await page.evaluate(async()=>{stats.resume();await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))})
  assert.equal(await page.evaluate(()=>window.__ywCohab.snapshot?.character.id),b.id)
  assert.ok(!(await root.innerText()).includes(a.name))
  await root.locator('[data-act=close]').click()
  console.log('✓ scoped data retry, keyboard focus and late completion rejected')
  await context.setOffline(true)
  const countBefore=requests.length
  for(let i=0;i<6;i++){
    await trigger.click()
    await page.waitForFunction(id=>window.__ywCohab.snapshot?.character.id===id,b.id)
    await root.locator('[data-act=close]').click()
  }
  assert.equal(requests.length,countBefore)
  await page.evaluate(()=>{stats.slow=true;stats.resume=null})
  await trigger.click()
  await page.waitForFunction(()=>!!stats.resume)
  await page.evaluate(()=>{document.dispatchEvent(new Event('yw:owner-leaving'));stats.resume()})
  await root.waitFor({state:'detached'})
  assert.deepEqual(await page.evaluate(()=>[window.__ywCohab.open,window.__ywCohab.snapshot,
    document.body.classList.contains('ywc-open'),stats.pending.aborted,stats.writes]),[false,null,false,true,0])
  assert.deepEqual(errors,[])
  console.log('✓ six offline reopens, account retirement, no duplicate UI or writes')
} finally {
  release()
  await browser.close()
  srv.close()
}

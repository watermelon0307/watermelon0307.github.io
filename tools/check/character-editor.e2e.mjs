import {localBrowser} from './browser-fixture.mjs'
import assert from 'node:assert/strict'
// Only use this temporary loopback profile. Normal WOS comes first. For
// the fallback routes, detach the shell which otherwise redirects them.
let standalone=false
const errors=[], requests=[]
async function serve(req,res,path){
  if(path==='yw-voice-form.js')requests.push(path)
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
    'warmth.guide.offer.v1':1,'warmth.create.auto':'off','warmth.lang':'zh-Hant',
    yowen_supabase_auth_v1:JSON.stringify({refresh_token:'fixture',user:{id:'classic_fixture'}}),
    yowen_session:JSON.stringify({id:'classic_fixture',login:'fixture',nick:'測試'})}
  for(const [k,v] of Object.entries(data))localStorage.setItem(k,v)
})
try {
  const url=base+'/index.html?from=intro&skipOnboarding'
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok,null,{timeout:30000})
  const ids = await page.evaluate(async()=>{
    const created=[]
    for(const name of ['甲','乙']){
      const data={age:'28',relation:'同事',voice:{provider:'browser',pitch:1,rate:1.1,language:'ja',voiceName:name,style:0.4,extra:'保留'}}
      const res=await fetch('/api/characters',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name,kind:'custom',data})})
      if(!res.ok)throw Error('seed '+res.status)
      created.push((await res.json()).character.id)
    }
    await __yuwenLocal.flush()
    return created
  })
  standalone=true
  await page.goto(url+'#/me/about',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && document.querySelector('#root>.app')?.textContent.includes('關於與安全'))
  await page.evaluate(()=>{
    const perform=window.fetch
    window.trials={log:[],fail:true,wait:false,putHold:false,cancelled:false}
    window.fetch=async function(path,options){
      const u=new URL(path.url||path,location.href)
      if(!/^\/api\/characters(?:\/[^/]+)?$/.test(u.pathname))return perform.call(this,path,options)
      const method=options?.method||'GET',t=trials
      const entry={id:u.pathname.slice(16),method,view:u.searchParams.get('view'),body:options?.body&&JSON.parse(options.body)}
      t.log.push(entry)
      if(method==='GET'&&entry.view==='editor'){
        if(t.fail){
          t.fail=false
          return new Response('{"error":"讀取中斷"}',{status:503,headers:{'Content-Type':'application/json'}})
        }
        if(t.wait){
          t.wait=false
          const old=await perform.call(this,path,options)
          options.signal.addEventListener('abort',()=>{t.cancelled=true})
          await new Promise(resolve=>{t.release=resolve})
          return old
        }
      }
      if(method==='PUT'&&entry.view==='editor'&&t.putHold){
        t.putHold=false
        await new Promise(resolve=>{t.submit=resolve})
      }
      const result=await perform.call(this,path,options)
      entry.code=result.status
      return result
    }
  })
  const edit=i=>go('/character/'+ids[i]+'/edit')
  const value=page.locator('#root [data-ywvf-name]')
  const done=page.getByRole('button',{name:'完成',exact:true}).first()
  const read=i=>page.evaluate(async id=>await (await fetch('/api/characters/'+id)).json(),ids[i])
  const put=(i,patch)=>page.evaluate(async([id,patch])=>(await fetch('/api/characters/'+id,{
    method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(patch)})).status,[ids[i],patch])
  const check=word=>page.waitForFunction(s=>document.querySelector('#root [data-ywvf-name]')?.value===s,word)
  await edit(0)
  await page.waitForSelector('#root [role=alert]')
  assert.equal(await done.count(),0)
  assert.equal(await value.count(),0)
  await page.evaluate(()=>trials.wait=true)
  await page.getByRole('button',{name:'重新讀取',exact:true}).click()
  await page.waitForFunction(()=>!!trials.release)
  await edit(1)
  await check('乙')
  await page.evaluate(()=>trials.release())
  assert.equal(await page.evaluate(()=>trials.cancelled),true)
  assert.equal(await value.inputValue(),'乙')
  assert.deepEqual(await page.evaluate(()=>trials.log.map(t=>[t.method,t.view])),Array(3).fill(['GET','editor']))
  console.log('✓ interrupted load, retry, route change aborts old request, one read per editor')
  await value.fill(' 測試聲線 ')
  await page.locator('#root [data-ywvf-lang]').selectOption('en')
  await page.locator('#root [data-ywvf-preview]').fill('Hello')
  const slider=page.locator('#root [data-ywvf-slider=style]')
  await slider.focus()
  await slider.press('ArrowRight')
  assert.equal(await page.locator('#root [data-ywvf-out=style]').textContent(),'0.45')
  assert.equal(await put(0,{data:{occupation:'編輯'}}),200)
  assert.equal((await read(0)).data.voice.voiceName,'甲')
  assert.equal(await put(1,{data:{occupation:'老師'}}),200)
  await page.evaluate(()=>{trials.putHold=true})
  await done.evaluate(el=>{el.click();el.click()})
  await page.waitForFunction(()=>!!trials.submit)
  const writes=await page.evaluate(()=>trials.log.filter(t=>t.method==='PUT'&&t.view==='editor'))
  assert.equal(writes.length,1)
  assert.deepEqual(Object.keys(writes[0].body.patch.data),['voice'])
  await page.evaluate(()=>trials.submit())
  await page.waitForFunction(id=>location.hash==='#/character/'+id,ids[1])
  const role=await read(1)
  assert.equal(role.data.occupation,'老師')
  assert.deepEqual(role.data.voice,{provider:'browser',pitch:1,rate:1.1,language:'en',
    voiceName:'測試聲線',style:0.45,extra:'保留',previewText:'Hello'})
  console.log('✓ one voice-only save, untouched settings preserved, no changes to other character')
  await edit(0)
  await check('甲')
  await value.fill('不應覆寫')
  assert.equal(await put(0,{data:{voice:{...role.data.voice,voiceName:'其他視窗'}}}),200)
  await done.click()
  await page.waitForFunction(()=>trials.log.some(t=>t.code===409))
  await page.waitForFunction(()=>document.querySelector('#root .ve-err')?.textContent.includes('相同欄位'))
  assert.equal((await read(0)).data.voice.voiceName,'其他視窗')
  assert.equal(await value.inputValue(),'不應覆寫')
  console.log('✓ stale changes rejected without losing the current edit')
  await go('/character/new')
  await check('')
  await page.getByPlaceholder('TA 叫什麼名字').fill('第三位')
  await value.fill('新聲音')
  await done.evaluate(el=>{el.click();el.click()})
  await page.waitForFunction(()=>trials.log.some(t=>t.method==='POST'&&t.view==='editor'&&t.code===200))
  const created=await page.evaluate(async()=>{
    const rows=await (await fetch('/api/characters')).json()
    return rows.filter(r=>r.name==='第三位').map(r=>r.data.voice.voiceName)
  })
  assert.deepEqual(created,['新聲音'])
  assert.deepEqual(errors,[])
  const ownerChecks=await page.evaluate(async id=>{
    const url='/api/characters/'+encodeURIComponent(id)+'?view=editor'
    const res=await fetch(url)
    const {scope,character:role}=await res.json()
    async function save(path,method,body,signal){
      const r=await fetch(path,{method,signal,body:JSON.stringify(body),headers:{'Content-Type':'application/json'}})
      return r.status
    }
    const before={id,createdAt:role.createdAt,data:{},name:role.name}
    const patch={name:'過時分頁',data:{}}
    const stale=await save(url,'PUT',{scope,before:{...before,createdAt:role.createdAt-1},patch})
    const invalid=await save(url,'PUT',{scope,before,patch:{...patch,unknown:1}})
    const wrongScope=scope+'-expired'
    const write=await save(url,'PUT',{scope:wrongScope,before,patch})
    const create=await save('/api/characters?view=editor','POST',{scope:wrongScope,name:'過時分頁',data:{}})
    return [res.headers.get('cache-control'),stale,invalid,write,create]
  },ids[0])
  assert.match(ownerChecks[0],/no-store/)
  assert.deepEqual(ownerChecks.slice(1),[409,409,409,409])
  assert.equal((await read(0)).name,'甲')
  console.log('✓ expired edit contexts cannot overwrite, create or write to a replacement')
  assert.deepEqual(requests,[])
  console.log('✓ fresh form, one creation, no polling shim on either shell')
} finally {
  await context.close()
  await browser.close()
  srv.close()
}

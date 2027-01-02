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
      const data={age:'28',relation:'同事',distilled:name+'的初稿',background:'無需傳送'.repeat(4000),emotion:{off:true},voice:{provider:'browser',pitch:1,rate:1.1,language:'ja',voiceName:name,style:0.4,extra:'保留'}}
      const res=await fetch('/api/characters',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name,kind:'custom',data})})
      if(!res.ok)throw Error('seed '+res.status)
      created.push((await res.json()).character.id)
    }
    const db=YWVecMemApp.db
    for(const [n,who] of [created[0],created[0],created[1],null].entries())
      db.run("INSERT INTO rules(id,character_id,content,created_at,source) VALUES(?,?,?,?,'ooc')",'ooc_test_'+n,who,'不應載入的筆記',Date.now())
    await __yuwenLocal.flush()
    return created
  })
  standalone=true
  await page.goto(url+'#/me/about',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && document.querySelector('#root>.app')?.textContent.includes('關於與安全'))
  // Hold only this screen's requests. The real embedded router and SQLite
  // still handle every accepted write and every version comparison.
  await page.evaluate(ids=>{
    const perform=window.fetch.bind(window)
    window.audit={calls:[],history:0,fail:'',hold:'',pending:null,release:null}
    window.role=async(n,method='GET',body,view='')=>{
      const res=await perform('/api/characters/'+encodeURIComponent(ids[n])+view,{
        method,headers:{'content-type':'application/json'},body:body&&JSON.stringify(body)})
      return {status:res.status,body:await res.json()}
    }
    window.fetch=async function(input,init){
      const u=new URL(input.url||input,location.href),m=init?.method||'GET'
      if(u.pathname.endsWith('/memories')&&ids.some(id=>u.pathname.includes(id)))audit.history++
      if(u.searchParams.get('view')!=='persona-editor')return perform(input,init)
      const who=ids.indexOf(decodeURIComponent(u.pathname.split('/').pop()))
      const call={who,method:m,body:init?.body&&JSON.parse(init.body)}
      audit.calls.push(call)
      if(audit.hold===m){
        audit.hold=''
        audit.pending=call
        await new Promise(resolve=>{audit.release=resolve})
        call.aborted=init.signal?.aborted
        audit.pending=null
      }
      if(audit.fail===m){
        audit.fail=''
        return new Response(JSON.stringify({error:'測試：暫時無法連線'}),{status:503})
      }
      const response=await perform(input,init)
      call.status=response.status
      call.cache=response.headers.get('cache-control')
      const data=await response.clone().json()
      call.keys=Object.keys(data).sort()
      call.size=JSON.stringify(data).length
      if(audit.lost && m==='PUT'){
        audit.lost=false
        throw Error('回應中斷')
      }
      return response
    }
  },ids)
  const field=page.locator('#root textarea[aria-label="角色性格"]')
  const state=phase=>page.locator('#root [data-persona-state="'+phase+'"]').waitFor()
  const visit=async(n,phase='ready')=>{
    await go('/character/'+encodeURIComponent(ids[n])+'/persona')
    if(phase){
      await state(phase)
      await page.waitForFunction(name=>document.querySelector('#root .topbar .title')?.textContent.includes(name),['甲 的性格','乙 的性格'][n])
    }
  }
  const set=patch=>page.evaluate(patch=>Object.assign(audit,patch)&&undefined,patch)
  const waiting=()=>page.waitForFunction(()=>!!audit.pending)
  const resume=()=>page.evaluate(()=>audit.release())
  const read=n=>page.evaluate(async n=>(await role(n)).body,n)
  const writes=()=>page.evaluate(()=>audit.calls.filter(c=>c.method==='PUT'))
  const edit=(n,text)=>page.evaluate(async([n,distilled])=>(await role(n,'PUT',{data:{distilled}})).status,[n,text])
  const button=name=>page.getByRole('button',{name,exact:true}).click()
  await set({hold:'GET'})
  await visit(0,null)
  await waiting()
  assert.equal(await field.count(),0,'no writable placeholder')
  await visit(1)
  await resume()
  await page.waitForFunction(()=>!audit.pending)
  assert.equal(await field.inputValue(),'乙的初稿')
  const observed=await page.evaluate(()=>[audit.calls[0].aborted,audit.history,audit.calls[1]])
  assert.deepEqual(observed.slice(0,2),[true,0])
  assert.ok(observed[2].size<512)
  assert.match(observed[2].cache,/no-store/)
  assert.deepEqual(observed[2].keys,['createdAt','emotion','feedbackCount','id','name','scope','text'])
  assert.match(await page.locator('#root .ooc-link').innerText(),/2 則/)
  await set({fail:'GET'})
  await visit(0,null)
  await button('重試')
  await state('ready')
  assert.equal(await field.inputValue(),'甲的初稿')
  assert.match(await page.locator('#root .ooc-link').innerText(),/3 則/)
  console.log('PASS stale load, retry, scoped OOC count without reading the memory timeline')
  await set({hold:'PUT'})
  await field.fill('甲的第一版')
  await waiting()
  await field.fill('甲的最終版')
  await visit(1)
  assert.equal(await field.inputValue(),'乙的初稿')
  await resume()
  await visit(0)
  assert.equal(await field.inputValue(),'甲的最終版')
  const a=await read(0)
  assert.equal(a.data.distilled,'甲的最終版')
  assert.equal(a.data.voice.extra,'保留')
  assert.equal((await read(1)).data.distilled,'乙的初稿')
  const saved=await writes()
  assert.deepEqual(saved.map(c=>[c.who,c.status,c.body.text]),[[0,200,'甲的第一版'],[0,200,'甲的最終版']])
  assert.ok(saved.every(c=>c.size<512&&!c.body.data))
  console.log('PASS serial writes and immediate return, other fields and characters untouched')
  const draftKeys=()=>page.evaluate(()=>Array.from({length:sessionStorage.length},(_,i)=>sessionStorage.key(i))
    .filter(k=>k?.startsWith('warmth.persona.draft.1.')))
  assert.equal((await draftKeys()).length,0)
  await field.fill('這個分頁的草稿')
  assert.equal(await edit(0,'另一個視窗的版本'),200)
  await state('conflict')
  assert.equal(await field.inputValue(),'這個分頁的草稿')
  assert.match(await page.locator('#root details').innerText(),/另一個視窗的版本/)
  const afterConflict=(await writes()).length
  await field.fill('仔細核對後的版本')
  await page.waitForTimeout(920)
  assert.equal((await writes()).length,afterConflict)
  assert.equal((await read(0)).data.distilled,'另一個視窗的版本')
  // A second write may land while the comparison is on screen. The first
  // confirmation covers exactly the version that was shown.
  assert.equal(await edit(0,'稍後又有更動'),200)
  await button('以草稿更新')
  await page.waitForFunction(()=>document.querySelector('#root details')?.textContent.includes('稍後又有更動'))
  assert.equal(await field.inputValue(),'仔細核對後的版本')
  await button('以草稿更新')
  await state('saved')
  assert.equal((await read(0)).data.distilled,'仔細核對後的版本')
  assert.equal((await draftKeys()).length,0)
  console.log('PASS field conflict, draft kept, comparison refreshed before any replacement')
  await set({fail:'PUT'})
  await field.fill('手動重試')
  await state('failed')
  assert.equal(await field.inputValue(),'手動重試')
  assert.equal((await draftKeys()).length,1)
  await visit(1)
  assert.equal(await field.inputValue(),'乙的初稿')
  await visit(0,'recovered')
  assert.equal(await field.inputValue(),'手動重試')
  await button('儲存草稿')
  await state('saved')
  assert.equal((await read(0)).data.distilled,'手動重試')
  assert.equal((await draftKeys()).length,0)
  await set({lost:true})
  await field.fill('已送出但沒有收到確認')
  await state('failed')
  assert.equal((await read(0)).data.distilled,'已送出但沒有收到確認')
  const noChange=await page.evaluate(()=>YWVecMemApp.db.raw.roleRevision)
  await button('重試儲存')
  await state('saved')
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.raw.roleRevision),noChange)
  console.log('PASS failed save, draft recovery and lost acknowledgement without a second write')
  const beforeComposition=(await writes()).length
  await field.dispatchEvent('compositionstart')
  await field.fill('輸入法尚未選字')
  await page.waitForTimeout(920)
  assert.equal((await writes()).length,beforeComposition)
  await field.dispatchEvent('compositionend')
  await state('saved')
  assert.equal((await read(0)).data.distilled,'輸入法尚未選字')
  assert.equal((await writes()).length,beforeComposition+1)
  // Exercise payload validation with a live owner. Once retired, even a
  // well-formed update must stop at the session check and return 409.
  const {results,retry}=await page.evaluate(async()=>{
    const path='?view=persona-editor'
    const info=(await role(0,'GET',undefined,path)).body
    const data={scope:info.scope,createdAt:info.createdAt,previous:info.text,text:'不應寫入'}
    const results=[]
    for(const patch of [{scope:''},{createdAt:data.createdAt+1},{text:'字'.repeat(30001)},{text:[]},{previous:'過期'}]){
      results.push((await role(0,'PUT',{...data,...patch},path)).status)
    }
    return {results,retry:data}
  })
  assert.deepEqual(results,[409,409,400,400,409])
  // Keep the tab open, but revoke the session before a scheduled save.
  await field.fill('切換帳號後不能寫入')
  const prior=await read(0)
  await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')))
  await page.waitForFunction(()=>!document.querySelector('#root [data-persona-state]'))
  await page.waitForTimeout(920)
  assert.equal((await writes()).length,beforeComposition+1)
  assert.equal(await field.count(),0)
  assert.equal(await page.evaluate(async data=>(await role(0,'PUT',data,'?view=persona-editor')).status,retry),409)
  assert.equal((await read(0)).code,'READ_STALE')
  // A new page has a fresh local writer. Do not commit the unfinished IME
  // pre-edit on navigation. The same tab can still recover it after reload.
  await page.reload({waitUntil:'domcontentloaded'})
  await state('ready')
  const restored=await page.evaluate(async id=>(await fetch('/api/characters/'+encodeURIComponent(id))).json(),ids[0])
  assert.deepEqual(restored,prior)
  console.log('PASS IME, account retirement, stale scope, role replacement, invalid input and length limit')
  await field.dispatchEvent('compositionstart')
  await field.fill('還沒選完的字')
  await go('/me/about')
  await page.waitForFunction(()=>document.querySelector('#root>.app')?.textContent.includes('關於與安全'))
  await visit(0,'recovered')
  assert.equal(await field.inputValue(),'還沒選完的字')
  const original=await page.evaluate(async id=>{
    const r=await fetch('/api/characters/'+id+'?view=persona-editor')
    return (await r.json()).text
  },ids[0])
  assert.equal(original,prior.data.distilled)
  await page.reload({waitUntil:'domcontentloaded'})
  await state('recovered')
  assert.equal(await field.inputValue(),'還沒選完的字')
  // This fixture runs without an installed offline cache. Load the lazy
  // write service with a no-op retry before taking the tab offline.
  assert.equal(await page.evaluate(async id=>{
    const path='/api/characters/'+encodeURIComponent(id)+'?view=persona-editor'
    const {scope,createdAt,text}=await (await fetch(path)).json()
    return (await fetch(path,{method:'PUT',headers:{'content-type':'application/json'},
      body:JSON.stringify({scope,createdAt,text,previous:text})})).status
  },ids[0]),200)
  // Exercise a tab without session storage. The live editor and database
  // must remain usable, with a clear warning if both save paths fail.
  await page.evaluate(()=>{
    const original=Storage.prototype.setItem
    const send=fetch
    Storage.prototype.setItem=function(key,value){
      if(String(key).startsWith('warmth.persona.draft.1.'))throw new DOMException('quota','QuotaExceededError')
      return original.apply(this,arguments)
    }
    window.fetch=function(input,init){
      if(init?.method==='PUT'&&String(input).includes('view=persona-editor')){
        return Promise.resolve(new Response('{}',{status:503}))
      }
      return send.call(this,input,init)
    }
    window.allowSave=()=>{window.fetch=send;Storage.prototype.setItem=original}
  })
  await field.fill('保留內容再重試')
  await state('failed')
  assert.match(await page.locator('#root [role="alert"]').innerText(),/無法保留草稿/)
  assert.equal(await field.inputValue(),'保留內容再重試')
  await page.evaluate(()=>window.allowSave())
  await context.setOffline(true)
  try{
    await button('重試儲存')
    await state('saved')
    assert.equal((await draftKeys()).length,0)
    assert.equal(await page.evaluate(async id=>(await (await fetch('/api/characters/'+id+'?view=persona-editor')).json()).text,ids[0]),'保留內容再重試')
  }finally{await context.setOffline(false)}
  console.log('PASS uncommitted composition, same-tab reload, unavailable storage and offline retry')
  // Hold a real write as it leaves the first route. Revoking the writer
  // after the unmount must abort it before the embedded API receives it.
  await page.evaluate(()=>{
    const actual=window.fetch
    window.fetch=async function(input,init){
      if(init?.method==='PUT'&&String(input).includes('view=persona-editor')){
        await new Promise(resolve=>window.passWrite=resolve)
        window.cancelled=init.signal?.aborted
      }
      return actual.call(this,input,init)
    }
  })
  await field.fill('離開畫面後切換存檔')
  await page.waitForFunction(()=>!!window.passWrite)
  await visit(1)
  await page.evaluate(()=>{
    document.dispatchEvent(new Event('yw:writer-paused'))
    window.passWrite()
  })
  await page.waitForFunction(()=>window.cancelled===true)
  assert.equal(await page.evaluate(async id=>(await (await fetch('/api/characters/'+id+'?view=persona-editor')).json()).text,ids[0]),'保留內容再重試')
  console.log('PASS queued write retired after unmount')
  assert.deepEqual(errors,[])
} catch(error) {
  console.error(await page.evaluate(()=>[document.querySelector('#root .topbar')?.textContent,document.querySelector('#root [data-persona-state]')?.dataset.personaState,window.audit?.calls.map(c=>[c.who,c.method,c.status,c.aborted])]).catch(()=>null))
  throw error
} finally {
  await context.close()
  await browser.close()
  srv.close()
}

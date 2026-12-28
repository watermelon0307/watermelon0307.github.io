import {localBrowser} from './browser-fixture.mjs'
import assert from 'node:assert/strict'
const {page,browser,srv,base}=await localBrowser({width:390,height:812},[],{mobileTouch:true})
const errors=[]
page.on('pageerror',e=>errors.push(e.name+':'+e.message.slice(0,120)))
async function boot(){
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_form',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady,null,{timeout:45000})
}

try {
  await boot()
  const id=await page.evaluate(async()=>{
    const res=await fetch('/api/characters',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name:'柏楊',kind:'custom',data:{age:'26',occupation:'編輯',relation:'同事',speech:{callUser:'學友'}}})})
    if (!res.ok) throw Error('seed '+res.status)
    const {character}=await res.json()
    const fetchLocal=window.fetch
    window.records=[]
    window.reads={calls:0,holds:0,cancelled:0}
    window.fetch=async function(path,options){
      const u=new URL(path.url||path,location.href)
      if (window.reads.holds && u.pathname==='/api/characters/'+character.id &&
          u.searchParams.get('view')==='editor' && (!options?.method || options.method==='GET')) {
        const answer=await fetchLocal.call(this,path,options)
        reads.calls++
        if (reads.holds) {
          options.signal.addEventListener('abort',()=>{reads.cancelled++},{once:true})
          await new Promise(resolve=>{reads.resume=resolve})
        }
        return answer
      }
      const tracked=u.pathname==='/api/characters/'+character.id && options?.method==='PUT' && u.searchParams.get('view')==='editor'
      if (tracked && window.pauseEdit) {
        window.pauseEdit=false
        await new Promise(resolve=>window.continueSave=resolve)
      }
      const r=await fetchLocal.call(this,path,options)
      if(tracked)records.push({status:r.status,body:JSON.parse(options.body)})
      return r
    }
    sessionStorage.setItem('warmth.charset.open',JSON.stringify({id:character.id,t:Date.now()}))
    WarmthOS.nav('Create.html')
    return character.id
  })
  const f=page.frameLocator('.wos-win.top.ready iframe[src*="Create.html"]')
  const click=key=>f.locator('[data-act="'+key+'"]').first().click()
  const basic=f.locator('[data-act="csec"][data-v="basic"]')
  const field=f.locator('[data-f="name"]')
  const read=()=>page.evaluate(async id=>await (await fetch('/api/characters/'+id)).json(),id)
  async function outside(patch){
    const res=await page.evaluate(async([id,patch])=>(await fetch('/api/characters/'+id,{method:'PUT',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(patch)})).status,[id,patch])
    assert.equal(res,200)
  }
  const log=()=>page.evaluate(()=>records)
  const flush=()=>field.evaluate(()=>YWCreate.EXT.editDirty(true))
  const save=()=>field.evaluate(()=>YWCreate.EXT.editSave())
  const draft=()=>f.locator('#crroot').evaluate((_,id)=>JSON.parse(localStorage.getItem('warmth.char.src')||'{}')[id],id)
  const wait=async n=>{
    await page.waitForFunction(n=>window.records.length===n,n)
    return (await log())[n-1]
  }
  const reopen=async()=>{
    await f.locator('#crroot').evaluate((_,id)=>{
      sessionStorage.setItem('warmth.charset.open',JSON.stringify({id,t:Date.now()}))
      document.dispatchEvent(new Event('wos:shown'))
    },id)
    await basic.waitFor()
    await basic.click()
  }
  await basic.waitFor()
  await page.waitForFunction(()=>!document.querySelector('.wos-moving'))
  await page.evaluate(()=>{reads.holds=1})
  await basic.evaluate(()=>{
    for(const key of ['wos:shown','wos:uncovered','wos:shown'])
      document.dispatchEvent(new Event(key))
  })
  await page.waitForFunction(()=>!!reads.resume)
  assert.equal(await page.evaluate(()=>reads.calls),1)
  await page.evaluate(()=>{reads.holds=0})
  await reopen()
  assert.equal(await page.evaluate(()=>{reads.resume();return reads.cancelled}),1)
  console.log('✓ one settings refresh, cancelled when replaced')
  await field.fill('柏楊二號')
  await flush()
  const filtered=await field.evaluate(()=>{
    const {S,EXT}=YWCreate
    let serialized=0
    const source={toJSON(){serialized++;return 'do not store'}}
    const old=S.edit.d
    try {
      S.edit.d={...old,history:source,historySource:source,historyNote:source}
      EXT.editDirty(false)
      return [serialized,S.edit.d.history===source]
    } finally { S.edit.d=old }
  })
  assert.deepEqual(filtered,[0,true])
  const first=await draft()
  assert.equal(first.wip.name,'柏楊二號')
  assert.ok(first.wip._warmthEdit.keys.includes('name'))
  assert.ok(!JSON.stringify(first.wip._warmthEdit).includes('學友'))
  await flush()
  assert.equal((await draft()).wipAt,first.wipAt)
  await outside({data:{speech:{callUser:'林同學'},occupation:'老師'}})
  await reopen()
  assert.equal(await field.inputValue(),'柏楊二號')
  await page.evaluate(()=>window.pauseEdit=true)
  await save()
  await page.waitForFunction(()=>!!window.continueSave)
  await save()
  await page.evaluate(()=>window.continueSave())
  const entry=await wait(1)
  assert.equal(entry.status,200)
  assert.deepEqual(entry.body.patch,{name:'柏楊二號',data:{}})
  await basic.waitFor()
  const role=await read()
  assert.equal(role.name,'柏楊二號')
  assert.equal(role.data.occupation,'老師')
  assert.equal(role.data.speech.callUser,'林同學')
  console.log('✓ only the edited name resumed and saved once, unrelated changes retained')
  await outside({name:'第三個名字'})
  await click('cs-undo')
  await click('cs-undo-yes')
  assert.equal((await wait(2)).status,409)
  assert.equal((await read()).name,'第三個名字')
  await reopen()
  assert.equal(await field.inputValue(),'第三個名字')
  await field.fill('草稿新名字')
  await flush()
  await outside({name:'其他人剛改好'})
  await save()
  assert.equal((await wait(3)).status,409)
  assert.equal((await draft()).wip.name,'草稿新名字')
  await reopen()
  assert.equal(await field.inputValue(),'草稿新名字')
  const prompt=page.waitForEvent('dialog')
  const saving=save()
  const dialog=await prompt
  assert.match(dialog.message(),/名字/)
  await dialog.dismiss()
  await saving
  assert.equal((await log()).length,3)
  assert.equal((await draft()).wip.name,'草稿新名字')
  assert.equal((await read()).name,'其他人剛改好')
  console.log('✓ both stale undo and stale save preserve the newer name, cancel retains the draft')
  page.once('dialog',d=>d.accept())
  await save()
  assert.equal((await wait(4)).status,200)
  await basic.waitFor()
  assert.equal((await read()).name,'草稿新名字')
  assert.equal((await draft()).wip,undefined)
  await outside({name:'剛才又改過'})
  await reopen()
  await field.evaluate(()=>YWCreate.EXT.editBack())
  await click('cs-undo')
  await click('cs-undo-yes')
  await f.getByText(/未回復或覆寫/).first().waitFor()
  assert.equal((await log()).length,4)
  assert.equal((await read()).name,'剛才又改過')
  assert.deepEqual(errors,[])
  console.log('✓ explicit resolution, stale undo after reopening blocked')
}finally{await browser.close();srv.close()}

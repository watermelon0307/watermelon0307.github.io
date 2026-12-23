// Two logins to a disposable loopback account. Exercise real messages,
// version history, private downloads, SQL.js, virtual files and the UI.
import assert from 'node:assert/strict'
import {createAccount,withDevices} from './live-devices.mjs'

const mode=process.argv[2]||'copy'
const memories=process.argv.includes('--memories')
const library=process.argv.includes('--library')
assert(!(memories&&library))
const entry=library?'hist-library':memories?'hist-memories':'hist-messages'
const name='小嵐'
const previous=library?'燈塔在每週日的傍晚亮起，迎接從港口回來的船。':'傍晚出發，沿著河岸往南走。'
const local=library?'燈塔現在每天傍晚都會亮。':'明天從車站步行去看展覽。'
const latest=library?'燈塔每週五、六亮燈。':'週五去博物館看特展。'
const hidden='保密的路線'
const api=async(d,path,body,method='POST')=>d.page.evaluate(async({path,body,method})=>{
  const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(!r.ok)throw Error('Local API '+path+' '+r.status)
  return r.json()
},{path,body,method})
const add=async(d,room,text,as='user')=>
  (await api(d,'conversations/'+room+'/insert',{as,text})).message.id
const studio=d=>api(d,'world-studio',undefined,'GET')
const setLibrary=(d,data)=>api(d,'world-studio',data,'PUT')
const editEntry=async(d,id,attrs)=>{
  const data=await studio(d)
  const e=data.books[0].entries.find(e=>e.id===id)
  assert.ok(e)
  Object.assign(e,attrs)
  await setLibrary(d,data)
  return e
}
async function addLibrary(d){
  const data=await studio(d)
  assert.equal(data.books.length,0)
  const id=()=>crypto.randomUUID()
  const row=(title,content,attrs={})=>({id:id(),enabled:true,keys:'PRIVATE_KEY',title,content,...attrs})
  const entries=[row('燈塔亮燈時間',previous),row('封存的路線',hidden,{dreamKind:'city'}),row('北碼頭',hidden+'第二段')]
  data.books.push({id:id(),title:'小嵐的海岸誌',enabled:true,entries})
  await setLibrary(d,data)
  return entries.map(e=>e.id)
}
const change=(d,id,text,opts={})=>library?editEntry(d,id,{content:text,dreamKind:''}):memories?api(d,'memories/'+id,{content:text},'PUT'):api(d,'messages/'+id,{text,...opts},'PUT')
const handwrite=(d,actor,text)=>api(d,'characters/'+actor+'/memories',{content:text,kind:'fact',source:'user'})
const lock=(d,cid,id,field='locks')=>d.page.evaluate(({cid,id,field})=>{
  localStorage.setItem('warmth.mem.meta.'+cid,JSON.stringify({[field]:{[id]:field==='locks'?true:Date.now()+86400000}}))
},{cid,id,field})
const remove=(d,id)=>library?editEntry(d,id,{deleted:true}):api(d,(memories?'memories/':'messages/')+id,{},'DELETE')
const enabled=d=>d.page.evaluate(async()=>{await YWCloud.enable();return YWCloud.status().state})
const disable=d=>d.page.evaluate(()=>YWCloud.disable())
const save=async(d,prior=0)=>{
  const state=await enabled(d)
  // A second login may commit device preferences during the initial pull.
  // Explicitly choose this disposable source if that happened.
  if(prior&&state==='wait'){
    prior=Math.max(prior,(await d.status()).cloud.rev)
    await d.click('use-local')
    await d.click('yes')
  }else assert.ok(['pending','idle','syncing'].includes(state))
  await d.page.waitForFunction(rev=>YWCloud.status().state==='idle'&&YWCloud.status().cloud?.rev>rev,prior,{timeout:36000})
  return (await d.status()).cloud.rev
}
const flush=d=>d.page.evaluate(()=>__yuwenLocal.flush())
const read=d=>d.page.evaluate(()=>{
  const db=YWVecMemApp.db
  const rows=(tbl,cols)=>db.get("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?",tbl)?
    db.all('SELECT '+cols+' FROM '+tbl+' ORDER BY rowid'):[]
  return {
    library:db.getSetting('world.studio',null),
    files:rows('os_documents','id,kind,title,parent,body,rev,removed'),
    chats:rows('messages','id,content,meta,conversation_id,sender,created_at,deleted_at'),
    memories:rows('memories','id,character_id,content,kind,state,source,retracted_at,superseded_by'),
    receipt:localStorage.getItem('warmth.cloud.sync'),review:!!localStorage.getItem('warmth.cloud.review')
  }
})
const writes=d=>d.requests.filter(r=>r.path.includes('warmth_save_commit')||r.method!=='GET'&&r.path.includes('/storage/'))
const downloads=d=>d.requests.filter(r=>r.method==='GET'&&r.path.includes('/storage/v1/object/authenticated/')).length
const dialog=d=>d.page.locator('#ywcm')
const action=(d,key)=>dialog(d).locator('[data-do="'+key+'"]').click()
let revision
const button=d=>d.page.locator('#ywcl.in [data-a='+entry+'][aria-label$=" · r'+revision+'"]')
async function receive(d){
  assert.equal(await enabled(d),'wait')
  const before=await d.page.evaluate(()=>performance.timeOrigin)
  for(let i=0;i<3;i++){
    await d.click('use-cloud')
    await d.click('yes')
    const event=await d.page.waitForFunction(start=>{
      if(performance.timeOrigin!==start)return 'reload'
      if(document.querySelector('#ywcl.in [data-review-changed]'))return 'changed'
      if(window.YWCloud?.status().state==='error')return 'error'
    },before,{timeout:36000})
    const state=await event.jsonValue().catch(()=>'reload')
    if(state==='reload')break
    assert.equal(state,'changed')
  }
  await d.page.waitForFunction(rev=>window.YWCloud?.status().cloud?.rev>=rev&&
    ['idle','pending'].includes(YWCloud.status().state),revision,{timeout:36000})
  await d.ready()
  await disable(d)
}
async function openList(d){
  await d.page.evaluate(()=>YWCloud.open())
  await d.page.locator('#ywcl.in [data-a=hist]').waitFor()
  await d.shot('letters-open')
  await d.click('hist')
  await button(d).waitFor()
  await d.shot('letters-list')
}
async function review(d){
  const before=downloads(d)
  await button(d).click()
  const sheet=dialog(d)
  await sheet.locator('#ywcm-count,[role=alert]').first().waitFor({state:'attached'})
  if(await sheet.locator('[role=alert]').count())throw Error(await sheet.innerText())
  assert.equal(downloads(d)-before,memories?4:2)
  assert.ok((await sheet.locator('header').innerText()).includes('舊版 · r'+revision+' ·'))
  assert.equal(await sheet.locator('input:checked,[data-do=tree],[data-dates],script,img').count(),0)
  assert.ok(await sheet.evaluate(n=>n.scrollWidth<=n.clientWidth+1))
  for(const value of [latest,hidden,'PRIVATE_KEY','角色日記','不可見的悄悄話'])
    assert.ok(!(await sheet.textContent()).includes(value))
  return sheet
}
async function select(d){
  const sheet=await review(d)
  const row=sheet.locator('article')
  assert.equal(await row.count(),1,await sheet.innerText())
  await sheet.locator('input[type=search]').fill(name)
  await sheet.locator('input[type=search]').press('Enter')
  await sheet.locator('[data-do=reset]').waitFor()
  await d.shot('letters-find')
  await row.locator('summary').click()
  await row.locator('.copy').first().waitFor()
  assert.deepEqual(await row.locator('.copy').allTextContents(),[previous,local])
  await row.getByRole('checkbox').check()
  await row.locator('.copy').last().evaluate(n=>n.scrollIntoView({block:'center'}))
  await d.shot('letters-diff')
  await action(d,'review')
  await sheet.locator('[data-do=add]').waitFor()
  assert.match(await sheet.innerText(),library?/觸發規則和聊天設定維持原樣/:memories?/角色記憶維持原狀/:/檔案可被搜尋/)
  assert.ok(await sheet.evaluate(n=>n.scrollWidth<=n.clientWidth+1))
  await d.shot('letters-confirm')
}
async function copy(d,initial){
  const sheet=dialog(d)
  await action(d,'add')
  await sheet.locator('[role=alert],[data-do=back]').first().waitFor()
  if(await sheet.locator('[role=alert]').count())throw Error(await sheet.innerText())
  await sheet.getByText('已儲存到這台裝置').waitFor()
  assert.match(await sheet.innerText(),/自動同步未開啟/)
  await d.shot('letters-done')
  const after=await read(d)
  assert.equal(after.receipt,initial.receipt)
  assert.equal(after.review,true)
  assert.deepEqual(after.chats,initial.chats)
  assert.deepEqual(after.memories,initial.memories)
  if(library)assert.deepEqual(after.library,initial.library)
  assert.deepEqual(after.files.slice(0,-1),initial.files)
  const file=after.files.at(-1)
  assert.match(file.id,/^copy_/)
  assert.equal(file.body,previous)
  if(library)assert.equal(file.title,'Worldbook 001.txt')
  else {
    assert.ok(file.title.startsWith(memories?'Memory ':'Message '))
    assert.match(file.title,/^(Memory|Message) \d{4}-\d{2}-\d{2} \d{2}\.\d{2}\.\d{2}\.txt$/)
  }
  assert.equal(file.parent,'')
  assert.deepEqual(writes(d),[])
  await action(d,'back')
  await button(d).waitFor()
  assert.equal(await d.page.evaluate(()=>document.activeElement?.dataset.a),entry)
  await d.page.reload({waitUntil:'domcontentloaded'})
  await d.ready()
  assert.deepEqual(await read(d),after)
  await openList(d)
  await review(d)
  assert.equal(await dialog(d).locator('article').count(),0)
  assert.deepEqual(writes(d),[])
  console.log('✓ opted-in old text survives reload, no duplicate or upload, no change to the conversation')
}

async function stale(a,b,initial,id,cloudId,cid){
  const sheet=dialog(b)
  const block=Promise.withResolvers(),release=Promise.withResolvers()
  if(mode==='during'){
    b.intercept=async(route,path)=>{
      if(!path.endsWith('/warmth_save_history_list'))return false
      block.resolve()
      await release.promise
      await route.continue()
      return true
    }
    try{
      await action(b,'add')
      await block.promise
      await change(b,id,'這則正在其他視窗編輯')
    }finally{
      b.intercept=null
      release.resolve()
    }
  }else if(mode==='cloud'){
    const rev=(await a.status()).cloud.rev
    await remove(a,cloudId)
    await a.page.evaluate(()=>YWCloud.syncNow())
    await a.page.waitForFunction(r=>YWCloud.status().cloud?.rev>r,rev,{timeout:36000})
    await action(b,'add')
  }else if(mode==='edit'){
    await change(b,id,'新的計畫')
  }else if(memories&&['lock','policy','expiry'].includes(mode)){
    await lock(b,cid,id,mode==='expiry'?'exp':'locks')
    if(mode==='lock')await action(b,'add')
    else await b.page.evaluate(()=>dispatchEvent(new Event('warmth:memory-policy')))
  }else throw Error('Unknown case')
  const alert=sheet.getByRole('alert')
  await alert.waitFor()
  assert.match(await alert.innerText(),/存檔已變更/)
  assert.ok(!(await sheet.textContent()).includes(previous))
  assert.equal(await sheet.locator('[data-do=add],article').count(),0)
  const after=await read(b)
  assert.deepEqual(after.files,initial.files)
  assert.equal(after.review,initial.review)
  assert.equal(after.receipt,initial.receipt)
  if(mode==='cloud'){
    assert.deepEqual(after,initial)
    await action(b,'retry')
    await sheet.locator('#ywcm-count').waitFor({state:'attached'})
    assert.equal(await sheet.locator('article').count(),0)
    assert.ok(!(await sheet.textContent()).includes(previous))
  }
  assert.deepEqual(writes(b),[])
  console.log('✓ revalidated local and cloud data, cleared preview and kept files unchanged:',mode)
}
async function interrupted(b,initial){
  const sheet=dialog(b),warning=sheet.getByRole('alert')
  b.offline=true
  await action(b,'add')
  await warning.waitFor()
  assert.ok(!(await sheet.textContent()).includes(previous))
  assert.deepEqual(await read(b),initial)
  b.offline=false
  await action(b,'retry')
  const row=sheet.locator('article')
  await row.waitFor()
  assert.equal(await row.getByRole('checkbox').isChecked(),false)
  await row.getByRole('checkbox').check()
  await action(b,'review')
  // A successful in-memory transaction is not proof of durable storage.
  await b.page.evaluate(()=>{
    const local=__yuwenLocal,flush=local.flush
    local.flush=function(){
      if(YWVecMemApp.db.get("SELECT 1 FROM sqlite_schema WHERE name='os_merge_receipts'")){
        local.flush=flush
        return Promise.reject(new Error('interrupted'))
      }
      return flush()
    }
  })
  await action(b,'add')
  await warning.waitFor()
  assert.equal(await sheet.locator('[data-do=retry],[data-do=add],article').count(),0)
  assert.doesNotMatch(await sheet.innerText(),/已儲存到這台裝置/)
  await flush(b)
  const after=await read(b)
  assert.equal(after.review,true)
  assert.deepEqual(after.chats,initial.chats)
  assert.deepEqual(after.memories,initial.memories)
  if(library)assert.deepEqual(after.library,initial.library)
  assert.equal(after.files.length,initial.files.length+1)
  assert.equal(after.files.at(-1).body,previous)
  assert.deepEqual(writes(b),[])
  console.log('✓ network loss stops confirmation, retry clears selections and unverified writes have no blind retry')
}
async function held(a,b,initial){
  const rev=(await a.status()).cloud.rev
  await action(b,'add')
  await dialog(b).getByText('已儲存到這台裝置').waitFor()
  await action(b,'back')
  await b.page.locator('#ywcl.in [data-a=compare]').waitFor()
  const after=await read(b)
  assert.deepEqual(after.chats,initial.chats)
  assert.deepEqual(after.memories,initial.memories)
  if(library)assert.deepEqual(after.library,initial.library)
  assert.equal(after.review,true)
  assert.equal(after.receipt,initial.receipt)
  assert.equal(after.files.length,initial.files.length+1)
  await b.click('later')
  await b.page.reload({waitUntil:'domcontentloaded'})
  await b.ready()
  await b.page.waitForFunction(()=>YWCloud.status().state==='wait')
  await b.page.evaluate(()=>YWCloud.syncNow())
  assert.equal((await b.status()).state,'wait')
  assert.deepEqual(await read(b),after)
  assert.equal((await a.status()).cloud.rev,rev)
  assert.deepEqual(writes(b),[])
  console.log('✓ sync held for a separate review, including after reload and manual sync')
}

async function checkLanguages(d,initial){
  const sheet=dialog(d)
  for(const lang of ['zh-Hant','zh-Hans','ja','ko','en']){
    await d.page.evaluate(l=>localStorage.setItem('warmth.lang',l),lang)
    await button(d).click()
    const row=sheet.locator('article')
    await row.waitFor()
    assert.equal(await sheet.getAttribute('lang'),lang)
    await row.locator('summary').click()
    await row.locator('details[open] .copy').nth(1).waitFor()
    assert.deepEqual(await row.locator('.copy').allTextContents(),[previous,local])
    await row.getByRole('checkbox').check()
    for(const stage of ['compare','confirm']){
      if(stage==='confirm')await action(d,'review')
      for(const [width,height] of [[320,568],[740,355],[768,1024],[1240,770]]){
        await d.page.setViewportSize({width,height})
        const overflow=await sheet.evaluate(async node=>{
          await document.fonts.ready
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))
          const errors=[]
          const rect=node.getBoundingClientRect()
          if(rect.left<0||rect.right>innerWidth+1||rect.top<0||rect.bottom>innerHeight+1)errors.push('dialog')
          for(const el of node.querySelectorAll('article,.copy,summary,button,footer,.note-query')){
            if(el.scrollWidth>el.clientWidth+1)errors.push(el.tagName+' '+el.className)
          }
          const action=node.querySelector('footer').getBoundingClientRect()
          if(action.top<rect.top-1||action.bottom>rect.bottom+1)errors.push('actions')
          return errors
        })
        assert.deepEqual(overflow,[],[lang,width,stage].join(' '))
      }
    }
    await action(d,'revise')
    await action(d,'back')
    await button(d).waitFor()
  }
  assert.deepEqual(await read(d),initial)
  assert.deepEqual(writes(d),[])
  console.log('✓ 40 localized comparisons and confirmations, 320–1240px with landscape, no upload or mutation')
}

const account=await createAccount()
await withDevices(async open=>{
  const a=await open(account.first)
  const {conversationId:room,character}=await api(a,'characters',{name,data:{},kind:'custom'})
  assert.ok(room&&character.id)
  await api(a,'core/files',{op:'create',kind:'text',id:'keep_existing_file',title:'展覽',text:'原有資料'})
  let id,privateId,gone
  if(library){
    [id,privateId,gone]=await addLibrary(a)
  }else if(memories){
    id=(await handwrite(a,character.id,previous)).id
  }else if(mode==='typed'){
    await api(a,'conversations/'+room,{settings:{burst:'manual'}},'PUT')
    const message=await api(a,'conversations/'+room+'/messages',{text:previous,operationId:'typed_private_message_00001'})
    id=message.id
    assert.equal(message.content,previous)
  }else id=await add(a,room,previous)
  assert.ok(id)
  if(!library)privateId=memories?(await handwrite(a,character.id,hidden)).id:await add(a,room,hidden)
  if(!library)gone=memories?(await handwrite(a,character.id,hidden+'第二段')).id:await add(a,room,hidden+'第二段')
  if(memories)await lock(a,character.id,privateId,'exp')
  await add(a,room,'角色日記',character.id)
  await flush(a)
  revision=await save(a)
  await disable(a)
  const phone=mode!=='desktop'
  const b=await open(await account.signIn(),{phone,width:phone?390:1100,name:'私人裝置'})
  if(phone)await b.page.setViewportSize(mode==='small'?{width:320,height:568}:{width:390,height:844})
  await receive(b)
  b.requests.length=0
  if(library)assert.equal((await studio(b)).books[0].entries[0].content,previous)
  else assert.equal((await read(b))[memories?'memories':'chats'].find(m=>m.id===id).content,previous)
  const here=await change(b,id,local)
  await change(b,privateId,'新路線',{whisper:'不可見的悄悄話'})
  await change(b,gone,'確認時間')
  await flush(b)
  const there=await change(a,id,latest)
  await remove(a,gone)
  if(memories){
    assert(here.id&&here.id!==id&&there.id&&there.id!==id)
    // Only the older settings restrict this one, independently of
    // the newest copy and this browser.
    for(const d of [a,b])await d.page.evaluate(cid=>localStorage.removeItem('warmth.mem.meta.'+cid),character.id)
  }
  await flush(a)
  await save(a,revision)
  const initial=await read(b)
  if(mode==='sync')assert.equal(await enabled(b),'wait')
  await openList(b)
  if(mode==='layout')return checkLanguages(b,initial)
  if(mode==='cancel'){
    const release=Promise.withResolvers(),reached=Promise.withResolvers(),closed=Promise.withResolvers()
    let count=0
    b.intercept=async(route,path)=>{
      if(route.request().method()!=='GET'||!path.includes('/object/authenticated/')||++count!==(memories?4:2))return false
      const response=await route.fetch()
      reached.resolve()
      await release.promise
      try{await route.fulfill({response})}catch{/* cancellation may close the transport */}
      finally{await response.dispose();closed.resolve()}
      return true
    }
    try{
      await button(b).click()
      await reached.promise
      await action(b,'back')
    }finally{release.resolve()}
    await closed.promise
    b.intercept=null
    await button(b).waitFor()
    assert.equal(await dialog(b).count(),0)
    assert.deepEqual(await read(b),initial)
    await select(b)
    await disable(b)
    await dialog(b).waitFor({state:'detached'})
    assert.deepEqual(await read(b),initial)
    assert.deepEqual(writes(b),[])
    console.log('✓ cancellation discards a delayed download, sync invalidation clears the reviewed contents')
    return
  }
  await select(b)
  if(['during','cloud','edit','lock','policy','expiry'].includes(mode))return stale(a,b,initial,memories?here.id:id,memories?there.id:id,character.id)
  if(mode==='offline')return interrupted(b,initial)
  if(mode==='sync')return held(a,b,initial)
  assert.ok(['copy','desktop','small','typed'].includes(mode))
  await copy(b,initial)
})

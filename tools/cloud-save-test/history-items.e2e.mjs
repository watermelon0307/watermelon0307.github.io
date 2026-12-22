// Disposable Auth, PostgreSQL, PostgREST and Storage. Both browsers use
// real saves and separate logins. live-devices refuses non-loopback hosts.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createAccount,withDevices} from './live-devices.mjs'

const mode=process.argv[2]||'copy'
const account=await createAccount()
const id=randomUUID(),hidden=randomUUID(),folder=randomUUID()
const name='北岸採訪札記',phoneTitle='新版採訪草稿',taskName='整理錄音'
const due='2030-01-31T10:30:00Z'
const privateName='回收站內的採訪名單'
const local='手機補上的第三段。',previous='第一段，從漁港開始寫。'
const api=async(d,path,body,method='POST')=>d.page.evaluate(async({path,body,method})=>{
  const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(!r.ok)throw Error('Local API '+path+' '+r.status)
  return r.json()
},{path,body,method})
const file=(d,data)=>api(d,'core/files',data)
const change=(d,rev,text)=>file(d,{op:'edit',id,rev,text})
const enabled=d=>d.page.evaluate(async()=>{await YWCloud.enable();return YWCloud.status().state})
const disable=d=>d.page.evaluate(()=>YWCloud.disable())
const saved=d=>d.page.waitForFunction(()=>YWCloud.status().state==='idle'&&YWCloud.status().cloud?.rev>=1,null,{timeout:36000})
const flush=d=>d.page.evaluate(()=>__yuwenLocal.flush())
const read=d=>d.page.evaluate(()=>{
  const db=YWVecMemApp.db
  return {
    files:db.all('SELECT id,kind,title,parent,body,rev,removed FROM os_documents ORDER BY id'),
    tasks:db.all('SELECT id,title,note,due_at,done_at FROM todos ORDER BY id'),
    receipt:localStorage.getItem('warmth.cloud.sync'),review:!!localStorage.getItem('warmth.cloud.review')
  }
})
const writes=d=>d.requests.filter(r=>r.path.includes('warmth_save_commit')||r.method!=='GET'&&r.path.includes('/storage/'))
const downloads=d=>d.requests.filter(r=>r.method==='GET'&&r.path.includes('/storage/v1/object/authenticated/')).length
const dialog=d=>d.page.locator('#ywcm')
const action=(d,name)=>dialog(d).locator('[data-do="'+name+'"]').click()
// Initial preference changes can produce more than one valid cloud version.
let revision
const button=d=>d.page.locator('#ywcl.in [data-a=hist-items][aria-label$=" · r'+revision+'"]')
const row=(d,word)=>dialog(d).locator('article').filter({hasText:word})
const select=(d,word)=>row(d,word).getByRole('checkbox').check()
async function ready(d){
  const sheet=dialog(d)
  await sheet.locator('#ywcm-count,[role=alert]').first().waitFor({state:'attached'})
  if(await sheet.locator('[role=alert]').count())throw Error(await sheet.innerText())
  assert.doesNotMatch(await sheet.innerText(),/回收站內|不可讀|最新版限定/)
  assert.equal(await sheet.locator('input:checked').count(),0)
  assert.equal(await sheet.locator('[data-do=tree]').count(),0)
  assert.equal(await sheet.locator('script,img').count(),0)
  assert.ok(await sheet.evaluate(n=>n.scrollWidth<=n.clientWidth+1))
}
async function review(d){
  const before=downloads(d)
  await button(d).click()
  await ready(d)
  assert.equal(downloads(d)-before,2)
  assert.ok((await dialog(d).locator('header').innerText()).includes('舊版 · r'+revision+' ·'))
}
async function makeSource(a){
  await file(a,{op:'create',kind:'text',id,title:name,text:previous})
  await file(a,{op:'create',kind:'folder',id:folder,title:'舊採訪'})
  await file(a,{op:'create',kind:'text',id:hidden,parent:folder,title:privateName,text:'不可讀'})
  const task=await api(a,'todos',{title:taskName,note:'分好左右聲道',due})
  assert.ok(task.id&&task.dueAt)
  await enabled(a);await saved(a)
  revision=(await a.status()).cloud.rev
  assert.ok(revision>=1)
  return task
}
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
  assert.equal((await read(d)).files.find(f=>f.id===id).body,previous)
}
async function publish(a,task){
  await disable(a)
  await change(a,1,'最新版限定')
  await file(a,{op:'trash',id:folder,rev:1})
  await api(a,'todos/'+task.id,{note:'處理背景音'},'PUT')
  await enabled(a);await saved(a)
  assert.ok((await a.status()).cloud.rev>revision)
}
async function openList(d){
  await d.page.evaluate(()=>YWCloud.open())
  await d.page.locator('#ywcl.in [data-a=hist]').waitFor()
  await d.shot('items-open')
  await d.click('hist')
  await button(d).waitFor()
  await d.shot('items-list')
}
async function inspect(d){
  await review(d)
  const sheet=dialog(d)
  assert.equal(await sheet.locator('article').count(),2)
  await d.shot('items-pick')
  await sheet.locator('input[type=search]').fill('新版採訪')
  await sheet.locator('input[type=search]').press('Enter')
  await sheet.locator('[data-do=reset]').waitFor()
  assert.equal(await sheet.locator('article').count(),1)
  await select(d,name)
  await row(d,name).locator('summary').click()
  await row(d,name).locator('.copy').first().waitFor()
  assert.deepEqual(await row(d,name).locator('.copy').allTextContents(),[previous,local])
  await row(d,name).locator('summary').evaluate(n=>n.scrollIntoView({block:'center'}))
  await d.shot('items-diff')
  await action(d,'reset')
  await sheet.locator('[data-filter=task]').click()
  await select(d,taskName)
  await action(d,'review')
  const option=sheet.locator('[data-dates]')
  await option.waitFor()
  assert.equal(await option.isChecked(),false)
  assert.equal(await sheet.locator('article').count(),2)
  await d.shot('items-review')
  await option.check()
  await action(d,'revise')
  await action(d,'review')
  assert.equal(await option.isChecked(),false)
}
async function copied(d,initial,dates){
  const sheet=dialog(d)
  if(dates)await sheet.locator('[data-dates]').check()
  await action(d,'add')
  await sheet.locator('[role=alert],[data-do=back]').first().waitFor()
  if(await sheet.locator('[role=alert]').count())throw Error(await sheet.innerText())
  await sheet.getByText('已儲存到這台裝置').waitFor()
  assert.match(await sheet.innerText(),/自動同步未開啟/)
  await d.shot('items-done')
  const after=await read(d)
  assert.equal(after.receipt,initial.receipt)
  assert.equal(after.review,true)
  assert.deepEqual(after.files.filter(r=>!r.id.startsWith('merge_')),initial.files)
  assert.deepEqual(after.tasks.filter(r=>!r.id.startsWith('td_note_restore_')),initial.tasks)
  const [copy]=after.files.filter(r=>r.id.startsWith('merge_'))
  const [task]=after.tasks.filter(r=>r.id.startsWith('td_note_restore_'))
  assert.equal(copy.body,previous)
  assert.equal(copy.title,name+' (r'+revision+')')
  assert.equal(copy.parent,'')
  assert.equal(task.note,'分好左右聲道')
  assert.equal(task.due_at,dates?Date.parse(due):null)
  assert.equal(task.title,taskName+' (r'+revision+')')
  assert.equal(after.files.length,initial.files.length+1)
  assert.equal(after.tasks.length,initial.tasks.length+1)
  assert.deepEqual(writes(d),[])
  await action(d,'back')
  await button(d).waitFor()
  assert.equal(await d.page.evaluate(()=>document.activeElement?.dataset.a),'hist-items')
  await d.page.reload({waitUntil:'domcontentloaded'})
  await d.ready()
  assert.deepEqual(await read(d),after)
  await openList(d)
  await review(d)
  assert.equal(await sheet.locator('article').count(),0)
  assert.deepEqual(writes(d),[])
  console.log('✓ confirmed copies and deadline choice, no upload or overwrite, durable receipts after reload')
}

async function races(a,b,initial){
  const sheet=dialog(b),warning=sheet.getByRole('alert')
  await change(b,3,'在另一個視窗剛改好的字')
  let changed=await read(b)
  assert.deepEqual(changed.tasks,initial.tasks)
  // The local bus must clear this preview without requiring another click.
  await warning.waitFor()
  assert.match(await warning.innerText(),/存檔已變更/)
  assert.deepEqual(await read(b),changed)
  assert.equal(await sheet.locator('article').count(),0)
  await action(b,'retry')
  await ready(b)
  await select(b,name)
  await action(b,'review')
  // Mutate again while the final remote check is still in flight. The
  // in-transaction re-read must still see the edit with the sheet busy.
  const finish=Promise.withResolvers(),blocked=Promise.withResolvers()
  b.intercept=async(route,path)=>{
    if(!path.endsWith('/warmth_save_history_list'))return false
    blocked.resolve()
    await finish.promise
    await route.continue()
    return true
  }
  await action(b,'add')
  await blocked.promise
  await api(b,'todos/'+initial.tasks.find(t=>t.title===taskName).id,{note:'核對時改了待辦'},'PUT')
  changed=await read(b)
  b.intercept=null
  finish.resolve()
  await warning.waitFor()
  assert.match(await warning.innerText(),/存檔已變更/)
  assert.deepEqual(await read(b),changed)
  assert.equal(changed.review,false)
  await action(b,'retry')
  await ready(b)
  await select(b,name)
  await action(b,'review')
  const rev=(await a.status()).cloud.rev
  await file(a,{op:'trash',id,rev:2})
  await a.page.evaluate(()=>YWCloud.syncNow())
  await a.page.waitForFunction(v=>YWCloud.status().cloud?.rev>v,rev,{timeout:36000})
  await action(b,'add')
  await warning.waitFor()
  assert.match(await warning.innerText(),/存檔已變更/)
  assert.deepEqual(await read(b),changed)
  await action(b,'retry')
  await ready(b)
  assert.equal(await row(b,name).count(),0)
  assert.equal(await row(b,taskName).count(),1)
  await action(b,'back')
  console.log('✓ local edit and cloud trash each invalidate an open review, retry hides the item and forgets selections')

  let once=true
  b.intercept=async(route,path)=>{
    if(once&&route.request().method()==='GET'&&path.includes('/object/authenticated/')){
      once=false
      return route.abort().then(()=>true)
    }
    return false
  }
  const n=downloads(b)
  await button(b).click()
  await warning.waitFor({timeout:45000})
  assert.equal(once,false)
  assert.equal(downloads(b),n+1)
  assert.equal(await sheet.locator('article').count(),0)
  assert.deepEqual(await read(b),changed)
  b.intercept=null
  await action(b,'retry')
  await ready(b)
  await select(b,taskName)
  await action(b,'review')
  await a.page.evaluate(()=>YWCloud.open())
  await a.click('del')
  await a.click('yes')
  await a.page.waitForFunction(()=>!YWCloud.status().cloud&&!YWCloud.status().on)
  await action(b,'add')
  await warning.waitFor()
  const after=downloads(b)
  await action(b,'retry')
  await sheet.getByText(/需要目前的雲端版本/).waitFor()
  assert.equal(downloads(b),after)
  assert.equal(await sheet.locator('article').count(),0)
  assert.deepEqual(await read(b),changed)
  assert.deepEqual(writes(b),[])
  console.log('✓ interrupted download, head removed, no older DB fetched without a current head')
}

async function expired(a,b,initial){
  const scope=await b.page.evaluate(()=>YWIdn.scope||'origin')
  async function history(session,op,args){
    const res=await fetch(b.api+'/rest/v1/rpc/warmth_save_history_'+op,{
      method:'POST',redirect:'error',
      headers:{authorization:'Bearer '+session.access_token,apikey:process.env.LOCAL_ANON_KEY,
        'content-type':'application/json'},
      body:JSON.stringify(args)
    })
    assert.ok(res.ok)
    const text=await res.text()
    return text.trim()?JSON.parse(text):null
  }
  const list=()=>history(account.first,'list',{p_scope:scope})
  const target=(await list()).find(row=>row.rev===revision)
  assert.ok(target)
  const other=await createAccount()
  assert.deepEqual(await history(other.first,'list',{p_scope:scope}),[])
  assert.equal(await history(other.first,'get',{p_id:target.id}),null)
  // Let the retention trigger prune this version during review.
  for(let i=0;i<33;i++){
    await change(a,2+i,'訪談稿第 '+(3+i)+' 版')
    const rev=(await a.status()).cloud.rev
    await a.page.evaluate(()=>YWCloud.syncNow())
    await a.page.waitForFunction(rev=>YWCloud.status().cloud?.rev>rev&&YWCloud.status().state==='idle',rev,{timeout:36000})
  }
  const retained=await list()
  assert.ok(retained.length>=30)
  const pruned=retained.every(row=>row.id!==target.id)
  if(pruned)assert.equal(await history(account.first,'get',{p_id:target.id}),null)
  else{
    // The last snapshot of a Taipei calendar day may be retained separately.
    const day=time=>new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Taipei'}).format(new Date(time))
    assert.ok(retained.every(row=>row.id<=target.id||day(row.created_at)!==day(target.created_at)))
  }
  await action(b,'add')
  const sheet=dialog(b),warning=sheet.getByRole('alert')
  await warning.waitFor()
  assert.match(await warning.innerText(),pruned?/已移除或變更/:/存檔已變更/)
  assert.equal(await sheet.locator('[data-do=retry]').count(),pruned?0:1)
  assert.equal(await sheet.locator('article').count(),0)
  assert.deepEqual(await read(b),initial)
  assert.deepEqual(writes(b),[])
  console.log('✓ separate accounts and 33 revisions while reviewing, refused '+(pruned?'pruned':'outdated')+' save')
}

async function pages(b,initial,ids){
  await review(b)
  const sheet=dialog(b),search=sheet.locator('input[type=search]')
  const cards=sheet.locator('article'),count=sheet.locator('#ywcm-count')
  const searchFor=async value=>{
    await search.fill(value)
    await search.press('Enter')
  }
  // All 21 originals share a title. The renamed local versions are distinct.
  await searchFor('記錄 Ａ')
  assert.equal(await cards.count(),10)
  await action(b,'page')
  assert.match(await count.innerText(),/10 \/ 50/)
  await action(b,'more')
  assert.equal(await sheet.locator('article input:checked').count(),0)
  await action(b,'more')
  assert.equal(await cards.count(),1)
  await action(b,'page')
  assert.match(await count.innerText(),/11 \/ 50/)
  await action(b,'prev')
  await action(b,'prev')
  assert.equal(await sheet.locator('article input:checked').count(),10)
  await searchFor('查無此項')
  assert.match(await sheet.innerText(),/沒有相符的標題/)
  await action(b,'review')
  assert.equal(await cards.count(),11)
  assert.equal(await sheet.locator('[data-dates]').count(),0)
  assert.equal(new Set(await cards.locator('small bdi').allTextContents()).size,11)
  await action(b,'revise')
  await action(b,'reset')
  await action(b,'page')
  await action(b,'back')
  assert.deepEqual(await read(b),initial)
  await review(b)
  await searchFor('修訂 07')
  assert.equal(await cards.count(),1)
  await cards.locator('summary').click()
  await cards.locator('.copy').first().waitFor()
  assert.deepEqual(await cards.locator('.copy').allTextContents(),['稿件 07','批註 07'])
  await action(b,'page')
  await action(b,'review')
  await action(b,'add')
  await sheet.getByText('已儲存到這台裝置').waitFor()
  const after=await read(b)
  assert.ok(after.tasks.some(t=>t.id===ids[7]&&t.note==='批註 07'))
  assert.equal(after.tasks.length,initial.tasks.length+1)
  assert.deepEqual(after.tasks.filter(t=>t.id.startsWith('td_note_restore_')).map(t=>t.note),['稿件 07'])
  assert.deepEqual(writes(b),[])
  console.log('✓ 21 equal titles, 3 pages, full-width search, selections persist across filters, cancel resets and exact copy')
}

async function held(a,b,initial) {
  const sheet=dialog(b)
  const head=(await a.status()).cloud.rev
  assert.ok(head>revision)
  assert.equal((await b.status()).on,true)
  await action(b,'add')
  await sheet.getByText('已儲存到這台裝置').waitFor()
  await action(b,'back')
  await b.page.locator('#ywcl.in [data-a=compare]').waitFor()
  const after=await read(b)
  assert.equal(after.review,true)
  assert.equal(after.receipt,initial.receipt)
  assert.deepEqual(after.files.filter(r=>!r.id.startsWith('merge_')),initial.files)
  assert.deepEqual(after.tasks.filter(r=>!r.id.startsWith('td_note_restore_')),initial.tasks)
  assert.equal(after.files.length,initial.files.length+1)
  assert.equal(after.tasks.length,initial.tasks.length+1)
  assert.equal(await b.page.evaluate(()=>document.activeElement?.dataset.a),'compare')
  await b.click('later')
  await b.page.reload({waitUntil:'domcontentloaded'})
  await b.ready()
  await b.page.waitForFunction(()=>YWCloud.status().state==='wait')
  assert.deepEqual(await read(b),after)
  assert.equal(await b.page.evaluate(async()=>{await YWCloud.syncNow();return YWCloud.status().state}),'wait')
  assert.deepEqual(writes(b),[])
  assert.equal((await b.status()).cloud.rev,head)
  await b.page.evaluate(()=>YWCloud.open())
  await b.click('hist')
  await button(b).waitFor()
  await review(b)
  assert.equal(await sheet.locator('article').count(),0)
  assert.deepEqual(writes(b),[])
  console.log('✓ sync enabled, review hold survives restart and manual sync without uploading either version')
}

async function interrupted(b,initial) {
  // Cancel after the second real download was requested but before the
  // client could read it. A late response cannot re-open a closed picker.
  const start=Promise.withResolvers(),release=Promise.withResolvers(),finished=Promise.withResolvers()
  let n=0
  const sheet=dialog(b)
  b.intercept=async(route,path)=>{
    if(route.request().method()!=='GET'||!path.includes('/object/authenticated/')||++n!==2)return false
    const res=await route.fetch()
    start.resolve()
    await release.promise
    try{await route.fulfill({response:res})}catch{/* already cancelled */}
    finally{await res.dispose();finished.resolve()}
    return true
  }
  await button(b).click()
  await start.promise
  await action(b,'back')
  release.resolve()
  await finished.promise
  b.intercept=null
  await button(b).waitFor()
  assert.equal(await sheet.count(),0)
  assert.deepEqual(await read(b),initial)
  await review(b)
  assert.equal(await sheet.locator('article').count(),2)
  await select(b,taskName)
  await action(b,'review')
  await disable(b)
  await sheet.waitFor({state:'detached'})
  assert.deepEqual(await read(b),initial)
  assert.deepEqual(writes(b),[])
  console.log('✓ late response after explicit cancellation cannot re-open the review, invalidation clears the modal')
}

await withDevices(async open=>{
  const a=await open(account.first)
  const ids=[]
  const tag=i=>String(i).padStart(2,'0')
  if(mode==='pages')for(let i=0;i<21;i++){
    const row=await api(a,'todos',{title:'記錄 A',note:'稿件 '+tag(i)})
    ids.push(row.id)
  }
  const task=await makeSource(a)
  const phone=mode!=='dates'
  const b=await open(await account.signIn(),{phone,width:phone?390:1100,name:'私人裝置'})
  if(phone)await b.page.setViewportSize({width:390,height:844})
  await receive(b)
  await change(b,1,local)
  await file(b,{op:'rename',id,rev:2,title:phoneTitle})
  await api(b,'todos/'+task.id,{note:'試聽第一段'},'PUT')
  for(const [i,tid] of ids.entries()){
    await api(b,'todos/'+tid,{title:'修訂 '+tag(i),note:'批註 '+tag(i)},'PUT')
  }
  await flush(b)
  await publish(a,task)
  const initial=await read(b)
  if(mode==='sync')assert.equal(await enabled(b),'wait')
  await openList(b)
  if(mode==='cancel')return interrupted(b,initial)
  if(mode==='pages')return pages(b,initial,ids)
  await inspect(b)
  await action(b,'revise')
  assert.equal(await dialog(b).locator('article input:checked').count(),1)
  await action(b,'back')
  assert.deepEqual(await read(b),initial)
  assert.deepEqual(writes(b),[])
  await button(b).waitFor()
  assert.equal(await b.page.evaluate(()=>document.activeElement?.dataset.a),'hist-items')
  await inspect(b)
  console.log('✓ same file after rename, three versions, excluded trashed parent, cancellation and retry')
  if(mode==='copy'||mode==='dates')await copied(b,initial,mode==='dates')
  else if(mode==='race')await races(a,b,initial)
  else if(mode==='expiry')await expired(a,b,initial)
  else if(mode==='sync')await held(a,b,initial)
  else throw Error('Unknown test scenario')
})

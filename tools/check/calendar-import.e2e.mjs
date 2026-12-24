import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'
import {verifyCalendarImport, start, choose, input, ics, event, calendar} from './calendar-import-browser.mjs'
import {frame, fit, busyDone} from './calendar-browse.mjs'

const width=Number(process.env.IMPORT_WIDTH)||390,height=Number(process.env.IMPORT_HEIGHT)||844
const touch=width<=430
const click=el=>touch?el.tap():el.click()
const mode=process.env.IMPORT_CASE||'normal'

async function access(page) {
  const net=[]
  page.on('request',r=>{
    if(/PRIVATE-|calendar-import$/.test(r.url()+' '+(r.postData()||'')))net.push(r.method())
  })
  const {stamp,month}=await page.evaluate(async()=>{
    angelAdd('author',{privacyLock:{phone:false}})
    const at=new Date(sim.now+3600000)
    await api('life/share',{todos:true},'PUT')
    await api('todos',{title:'一般清單',due:sim.now})
    return {stamp:at.toISOString().replace(/[-:]/g,'').replace('.000',''),month:at.getFullYear()+'-'+('0'+(at.getMonth()+1)).slice(-2)}
  })
  const text=calendar(event('note','私人畫材',':'+stamp))
  const req=body=>page.evaluate(async b=>{
    const reply=await fetch('/api/core/calendar-import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})
    return {ok:reply.ok,status:reply.status,cache:reply.headers.get('cache-control'),data:await reply.json()}
  },body)
  const send=async b=>{
    const {ok,cache,data}=await req({text,time:'',...b})
    assert.equal(ok,true,JSON.stringify(data.error))
    assert.match(cache,/no-store/)
    assert.doesNotMatch(JSON.stringify(data),/PRIVATE-/)
    return data
  }
  const spec=async()=>{
    const snap=await send({op:'read'})
    return send({op:'review',ticket:snap.ticket,chosen:[0]})
  }
  const commit=({ticket,proof})=>({op:'add',text,time:'',ticket,proof,confirm:true})
  const first=await spec()
  assert.equal((await req({...commit(first),text:text.replace('私人畫材','私人畫筆')})).status,409)
  const {ticket,proof}=await spec()
  assert.equal((await req({op:'add',text,time:'',ticket,proof})).status,400)
  const a=await spec(),b=await spec()
  assert.deepEqual(await send(commit(a)),{created:1,scheduled:1})
  assert.equal((await req(commit(a))).status,409)
  assert.equal((await req(commit(b))).status,409)
  const proofOfAccess=await page.evaluate(async month=>{
    const list=await api('todos')
    const t=list.todos.find(row=>row.title==='私人畫材')
    const phone=await api('characters/author/phone/calendar?month='+month)
    const calendar=await api('life/calendar?src=todo')
    const stream=await fetch(list.calendarUrl)
    return {n:list.todos.length,phone,calendar,t,ics:await stream.text(),status:stream.status,calls:sim.calls}
  },month)
  assert.equal(proofOfAccess.status,200)
  assert.equal(proofOfAccess.n,2)
  assert.match(proofOfAccess.t.id,/^td_note_ics_[0-9a-f]{48}$/)
  assert.equal(proofOfAccess.t.note,'')
  assert.match(JSON.stringify(proofOfAccess.calendar),/私人畫材/)
  assert.match(JSON.stringify(proofOfAccess.phone),/一般清單/)
  assert.doesNotMatch(JSON.stringify(proofOfAccess.phone),/私人畫材/)
  assert.match(proofOfAccess.ics,/一般清單/)
  assert.doesNotMatch(proofOfAccess.ics,/私人畫材/)
  assert.doesNotMatch(JSON.stringify(proofOfAccess),/PRIVATE-/)
  assert.equal(proofOfAccess.calls,0)
  assert.deepEqual(net,[])
  console.log('✓ Local approval, concurrent retry, active task sharing and subscription privacy')
}

async function languages(page) {
  const w=await frame(page)
  const source=calendar(event(0,'海風 <em>圖鑑</em> '+('ABC123'.repeat(14)),':20310409T090005Z'),
    event(1,'書展',';VALUE=DATE:20280601'),event(2,'鐘塔',';TZID=Mars/Island:20310409T110000'),
    event(3,'',';VALUE=DATE:20280602'), event(4,'春季跳時',';TZID=America/New_York:20260308T023000'),
    event(5,'秋季重複',';TZID=America/New_York:20261101T013000'),event(6,'社團',';VALUE=DATE:20280602','RRULE:FREQ=YEARLY;BYWEEKNO=1'))
  for (const lang of ['ja','ko','en','zh-Hans','zh-Hant']) {
    await w.evaluate(lang=>WarmthI18n.setLang(lang),lang)
    const panel=await start(w,touch)
    const words=await w.evaluate(()=>['title','choose','confirm','zone','badTitle','series','gap','ambiguous'].map(k=>WarmthI18n.t('ics.'+k)))
    assert(words.every(k=>k&&!k.startsWith('ics.')))
    assert.equal(await panel.locator('h2').innerText(),words[0])
    assert.equal(await ics(panel,'choose').innerText(),words[1])
    await fit(panel)
    await choose(page,panel,input(source),touch)
    await fit(panel)
    assert.equal(await panel.locator('em').count(),0)
    const search=panel.locator('[type=search]')
    await search.fill(lang==='zh-Hans'?'海风':'海風')
    await panel.locator('[data-slot="0"] input').waitFor()
    assert((await panel.locator('bdi').first().textContent()).includes(lang==='zh-Hans'?'<em>图鉴</em>':'<em>圖鑑</em>'))
    await search.fill('海風')
    await panel.locator('[data-slot="0"] input').waitFor()
    await search.fill('')
    const rendered=await panel.innerText()
    for(const index of [3,4,6,7])assert(rendered.includes(words[index]))
    const filter=panel.locator('select')
    await filter.selectOption('skipped')
    await panel.getByText(words[5],{exact:false}).waitFor()
    await filter.selectOption('readyOnly')
    await panel.locator('[data-slot="0"] input').check()
    await click(ics(panel,'review'))
    await busyDone(panel)
    await fit(panel)
    assert.equal(await panel.locator('h2').innerText(),words[2])
    assert((await panel.locator('bdi').first().textContent()).includes('海風 <em>圖鑑</em>'))
    await click(ics(panel,'reset'))
    await busyDone(panel)
    assert.equal(await panel.locator('input:checked').count(),0)
    await click(ics(panel,'close'))
    await panel.waitFor({state:'detached'})
  }
  assert.equal(await page.evaluate(async()=>(await api('todos')).todos.length),0)
  console.log('✓ Five languages, literal markup, reasons, reset without writes',width)
}
async function selections(page) {
  const w=await frame(page)
  const panel=await start(w,touch)
  for(const [bytes,ext,reason] of [
    [Buffer.from([0xC0,0xFD,0xFF]),'x.ics','UTF-8'],
    [calendar(),'x.txt','iCalendar'],
    [Buffer.alloc(512*1024+1),'x.ics','上限'],
    [calendar(),'x.ics','找不到行程'],
    [calendar('METHOD:CANCEL',event('a','取消',':20260501T160000Z')),'x.ics','通知'],
  ]) {
    await choose(page,panel,input(bytes,ext),touch)
    assert((await panel.locator('.ag-status.ag-bad').innerText()).includes(reason))
    assert.equal(await panel.locator('.ci-card').count(),0)
  }
  const many=Array.from({length:200},(_,i)=>event(i,'散步路線 '+i,':20260911T131500Z'))
  await choose(page,panel,input(calendar(...many)),touch)
  await fit(panel)
  const find=panel.locator('input[type=search]')
  const view=panel.locator('select')
  const card=i=>panel.locator('[data-slot="'+i+'"] input')
  const chosen=panel.locator('input:checked')
  assert.equal(await panel.locator('.ci-card').count(),6)
  await find.fill('１９９')
  await click(card(199))
  await find.fill('')
  for(let i=0;i<19;i++){
    if(i&&i%6===0)await click(ics(panel,'next'))
    await click(card(i))
  }
  assert(await card(19).isDisabled())
  assert.equal(await chosen.count(),1)
  await click(card(18))
  assert.equal(await card(19).isDisabled(),false)
  await click(card(19))
  await view.selectOption('chosen')
  await click(ics(panel,'next'))
  await click(ics(panel,'prev'))
  assert.equal(await chosen.count(),6)
  assert.match(await ics(panel,'review').textContent(),/20/)
  await click(ics(panel,'review'))
  await busyDone(panel)
  await fit(panel)
  assert.equal(await panel.locator('.ci-card').count(),20)
  await panel.getByText('散步路線 199',{exact:true}).waitFor()
  await click(ics(panel,'add'))
  await ics(panel,'show').waitFor()
  const list=await page.evaluate(async()=>(await api('todos')).todos)
  assert.equal(list.length,20)
  assert(!list.some(r=>r.title==='散步路線 18'))
  assert(list.some(r=>r.title==='散步路線 199'))
  console.log('✓ File errors, 200 rows, NFKC, paged selection, capacity and exact 20-task commit',width)
}


async function races(page) {
  const w=await frame(page)
  await page.evaluate(()=>{
    const original=window.fetch
    window.released=0
    window.fetch=async (url,options)=>{
      if (url!=='/api/core/calendar-import')return original(url,options)
      const b=JSON.parse(options.body)
      if (window.hold===b.op) {
        window.hold=''
        await new Promise(r=>{window.resume=()=>{window.resume=null;r()}})
        try {return await original(url,options)}
        finally {window.released++}
      }
      const result=await original(url,options)
      if (window.hold==='late-'+b.op) {
        window.hold=''
        await new Promise(r=>{window.resume=()=>{window.resume=null;r()}})
        window.released++
      }
      return result
    }
  })
  const src=input(calendar(event(1,'私人的閱讀時間',':20281212T120000Z')))
  const hold=op=>page.evaluate(op=>window.hold=op,op)
  const held=()=>page.waitForFunction(()=>!!window.resume)
  const resume=async n=>{
    await page.evaluate(()=>window.resume())
    await page.waitForFunction(n=>window.released===n,n)
  }
  const count=()=>page.evaluate(async()=>(await api('todos')).todos.length)
  const load=async()=>{
    const panel=await start(w,touch)
    await choose(page,panel,src,touch)
    return panel
  }
  const prepare=async()=>{
    const panel=await load()
    await click(panel.locator('.ci-card input'))
    await click(ics(panel,'review'))
    await ics(panel,'add').waitFor()
    return panel
  }
  const late=await load()
  await click(late.locator('.ci-card input'))
  await hold('late-review')
  await click(ics(late,'review'))
  await held()
  await click(ics(late,'close'))
  const next=await start(w,touch)
  await resume(1)
  await ics(next,'choose').waitFor()
  assert.equal(await next.locator('.ci-card').count(),0)
  await click(ics(next,'close'))
  const cancelled=await prepare()
  await hold('add')
  await click(ics(cancelled,'add'))
  await held()
  await click(ics(cancelled,'close'))
  await resume(2)
  assert.equal(await count(),0)
  const stale=await prepare()
  const other=await page.evaluate(()=>api('todos',{title:'私人的閱讀時間',due:Date.parse('2028-12-12T12:00:00Z')}))
  await click(ics(stale,'add'))
  await stale.locator('.ag-status.ag-bad').waitFor()
  assert.equal(await count(),1)
  await click(ics(stale,'close'))
  await page.evaluate(id=>api('todos/'+id,{},'DELETE'),other.id)
  const added=await prepare()
  await hold('late-add')
  await click(ics(added,'add'))
  await held()
  assert.equal(await count(),1)
  await click(ics(added,'close'))
  await resume(3)
  const after=await load()
  await after.locator('[data-state="linked"]').waitFor()
  assert(await ics(after,'review').isDisabled())
  const id=await page.evaluate(async()=>(await api('todos')).todos[0].id)
  await page.evaluate(id=>api('todos/'+id,{},'DELETE'),id)
  await click(ics(after,'close'))
  const removed=await prepare()
  await removed.locator('.ci-card [class*=ag-bad]').waitFor()
  await removed.locator('p.ag-bad').filter({hasText:'曾刪除'}).waitFor()
  await hold('add')
  await click(ics(removed,'add'))
  await held()
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')))
  await removed.waitFor({state:'detached'})
  await resume(4)
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.all('SELECT id FROM todos').length),0)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ Delayed review, cancelled write, intervening edit, lost response, explicit restore and logout',width)
}

await withAngel(async page=>{
  page.setDefaultTimeout(14000)
  if(mode==='normal')await verifyCalendarImport(page,{touch,dir:process.env.IMPORT_SHOTS})
  else if(mode==='access')await access(page)
  else if(mode==='locale')await languages(page)
  else if(mode==='select')await selections(page)
  else if(mode==='races')await races(page)
  else assert.fail('unknown IMPORT_CASE')
},{width,height},undefined,{mobileTouch:touch,timezoneId:process.env.IMPORT_TZ||'Asia/Taipei'})

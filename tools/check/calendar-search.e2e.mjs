import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'
import {verifyCalendarSearch,frame,fit,action,busyDone,status} from './calendar-browse.mjs'

const width=Number(process.env.AGENDA_WIDTH)||390,height=Number(process.env.AGENDA_HEIGHT)||844
const touch=width<=430
const click=el=>touch?el.tap():el.click()
const mode=process.env.AGENDA_CASE||'normal'

async function open(page,onlyToday=false){
  const w=await frame(page)
  const entry=w.locator('[data-a=calendar-search]'+(onlyToday?':not([data-day=""])':'[data-day=""]'))
  const dlg=w.locator('dialog.yw-agenda')
  await click(entry)
  await busyDone(dlg)
  return {w,entry,dlg}
}
async function heavy(page){
  await page.evaluate(()=>{
    const db=YWVecMemApp.db,today=new Date(sim.now),later=new Date(sim.now)
    later.setDate(later.getDate()+6)
    const put=(id,title,due)=>db.run('INSERT INTO todos(id,title,note,due_at,created_at,created_by) VALUES(?,?,?,?,?,?)',
      id,title,'筆記本首頁',due,sim.now,'user')
    db.tx(()=>{
      for(let i=0;i<3027;i++){
        const code=String(i).padStart(4,'0')
        put('td_book_'+code,'書展 '+code,+today)
      }
      put('td_last','手繪海報',+later)
      put('td_delta','閏日看展',new Date(2028,1,29,23,59).getTime())
      put('td_spring','春季手作教室',new Date(2027,2,14,3,1).getTime())
      put('td_autumn','秋季手作教室',new Date(2027,10,7,1,59).getTime())
    })
  })
  const {w,dlg}=await open(page,true)
  const go=async n=>{await click(action(dlg,n));await busyDone(dlg)}
  const keyword=dlg.locator('[name=keyword]'),from=dlg.locator('[name=from]'),to=dlg.locator('[name=to]')
  const list=dlg.locator('.ag-entry')
  await fit(dlg)
  assert.equal(await w.locator('.ws-ev').count(),12)
  assert.match(await w.locator('.ws-day').nth(0).getAttribute('aria-label'),/3027/)
  assert.match(await w.locator('.ws-day').nth(6).getAttribute('aria-label'),/1 個安排/)
  assert.equal(await from.inputValue(),await to.inputValue())
  assert.equal(await list.count(),12)
  await status(dlg,/第 1–12 筆，共 3,?027 筆/)
  assert.equal(await action(dlg,'prev').isDisabled(),true)
  await go('next')
  await status(dlg,/第 13–24 筆/)
  await list.first().getByText('書展 0012').waitFor()
  await go('prev')
  await list.first().getByText('書展 0000').waitFor()
  await keyword.fill('３０２６')
  await keyword.press('Enter')
  await list.getByText('書展 3026').waitFor()
  await keyword.fill('海報')
  await go('today')
  await status(dlg,/沒有符合/)
  await go('week')
  await list.getByText('手繪海報').waitFor()
  await keyword.clear()
  await from.fill('2028-02-01')
  await to.fill('2028-03-03')
  await go('search')
  await status(dlg,/31 天/)
  await to.fill('2028-01-31')
  await go('search')
  await status(dlg,/31 天/)
  for(const [start,end,time,title] of [
    ['2028-02-01','2028-03-02','23:59','閏日看展'],
    ['2027-03-14','2027-03-14','03:01','春季手作教室'],
    ['2027-11-01','2027-11-30','01:59','秋季手作教室']
  ]){
    await from.fill(start)
    await to.fill(end)
    await go('search')
    await list.getByText(title).waitFor()
    assert((await list.innerText()).includes(time))
  }
  await go('month')
  assert((await from.inputValue()).endsWith('-01'))
  assert.equal((await from.inputValue()).slice(0,7),(await to.inputValue()).slice(0,7))
  await click(action(dlg,'close'))
  await click(w.locator('.ws-day').nth(6))
  await w.locator('.ws-ev').filter({hasText:'手繪海報'}).waitFor()
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ 3,028 entries, day counts, next and previous, late day, dates and local time',width)
}
async function privacy(page){
  const seed=await page.evaluate(async()=>{
    const early=await api('todos',{title:'週末作文',due:sim.now,note:'不公開的原稿'})
    await api('todos',{title:'讀書會',due:sim.now})
    window.findOps=[]
    window.releaseRead=null
    window.delivered=0
    const read=window.fetch
    window.fetch=async function(input,options){
      const res=await read.call(window,input,options)
      if(['/api/core/find','/api/todos/query'].includes(String(input))&&options?.body){
        const data=JSON.parse(options.body)
        const op=data.op||data.view
        if(data.op)findOps.push({data,url:String(input)})
        if(window.pauseNext===op){
          window.pauseNext=null
          await new Promise(resolve=>{window.releaseRead=()=>{window.releaseRead=null;resolve()}})
          window.delivered++
        }
      }
      return res
    }
    return early.id
  })
  const hold=op=>page.evaluate(op=>{window.pauseNext=op},op)
  const held=()=>page.waitForFunction(()=>!!window.releaseRead)
  const resume=async n=>{
    await page.evaluate(()=>releaseRead())
    await page.waitForFunction(n=>window.delivered===n,n)
  }
  const {w,dlg,entry}=await open(page)
  const title=dlg.locator('[name=keyword]'),entries=dlg.locator('.ag-entry')
  const find=async q=>{
    await title.fill(q);await title.blur()
    await click(action(dlg,'search'))
  }
  await hold('agenda')
  await find('作文')
  await held()
  await find('讀書會')
  await entries.getByText('讀書會').waitFor()
  await resume(1)
  await page.waitForFunction(()=>findOps.some(o=>o.data.op==='release'))
  await fit(dlg)
  assert.equal(await entries.count(),1)
  assert.equal(await entries.locator('bdi').textContent(),'讀書會')
  assert.doesNotMatch(await dlg.innerText(),/原稿|作文/)
  await find('作文')
  await entries.getByText('週末作文').waitFor()
  await hold('record')
  await click(action(dlg,'edit'))
  await held()
  await page.evaluate(id=>api('todos/'+id,{note:'新的內容'},'PUT'),seed)
  await resume(2)
  await status(dlg,/重新搜尋/)
  assert.equal(await entries.count(),0)
  const editor=w.getByRole('dialog',{name:'編輯待辦'})
  assert.equal(await editor.count(),0)
  await find('作文')
  await entries.getByText('週末作文').waitFor()
  await hold('agenda-open')
  await click(action(dlg,'edit'))
  await held()
  await click(action(dlg,'close'))
  await resume(3)
  await dlg.waitFor({state:'detached'})
  await click(entry)
  await busyDone(dlg)
  assert.equal(await title.inputValue(),'')
  assert.equal(await editor.count(),0)
  await find('作文')
  await entries.getByText('週末作文').waitFor()
  // Direct SQLite write with no refresh broadcast. The visible review
  // must detect it even when immediate invalidation is unavailable.
  await page.evaluate(id=>{YWVecMemApp.db.run('UPDATE todos SET title=? WHERE id=?','週末剪貼簿',id)},seed)
  await dlg.locator('.ag-status').filter({hasText:'重新搜尋'}).waitFor({timeout:20000})
  assert.equal(await entries.count(),0)
  await click(action(dlg,'close'))
  await click(entry)
  await entries.getByText('週末剪貼簿').waitFor()
  const ops=await page.evaluate(()=>findOps)
  assert(ops.some(o=>o.data.op==='check'))
  assert(ops.every(o=>o.url==='/api/core/find'))
  assert(!ops.some(o=>o.data.op!=='agenda'&&JSON.stringify(o).includes('作文')))
  await hold('agenda')
  await find('剪貼')
  await held()
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')))
  await resume(4)
  await dlg.waitFor({state:'detached'})
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ obsolete search, private edit race, cancel, visible freshness, release and logout',width)
}
async function locale(page){
  await page.evaluate(async()=>{
    await api('todos',{title:'海風 <img src=x> '+('ABC123'.repeat(12)),due:sim.now})
  })
  const w=await frame(page)
  const entry=w.locator('[data-a=calendar-search][data-day=""]')
  const dlg=w.locator('dialog.yw-agenda')
  for(const lang of ['ja','ko','en','zh-Hans','zh-Hant']){
    await w.evaluate(lang=>WarmthI18n.setLang(lang),lang)
    await click(entry)
    await busyDone(dlg)
    await fit(dlg)
    const expected=await w.evaluate(()=>['title','all','search','week','todo','dayExport'].map(key=>WarmthI18n.t('agenda.'+key)))
    assert.equal(await dlg.locator('h2').innerText(),expected[0])
    assert.equal(await dlg.locator('select option').first().textContent(),expected[1])
    assert.equal(await action(dlg,'search').textContent(),expected[2])
    assert.equal(await action(dlg,'week').textContent(),expected[3])
    assert.equal(await dlg.locator('select option[value=todo]').textContent(),expected[4])
    assert(!expected.some(s=>!s||s.startsWith('agenda.')))
    await dlg.locator('[name=keyword]').fill('海风')
    await click(action(dlg,'search'))
    await busyDone(dlg)
    const item=dlg.locator('.ag-entry bdi')
    await item.waitFor()
    assert((await item.textContent()).includes(lang==='zh-Hans'?'海风':'海風'))
    assert((await item.textContent()).includes('<img src=x>'))
    assert.equal(await dlg.locator('img').count(),0)
    await click(action(dlg,'choose'))
    await busyDone(dlg)
    await fit(dlg)
    assert.equal(await action(dlg,'dayExport').innerText(),expected[5])
    await dlg.press('Escape')
    await dlg.waitFor({state:'detached'})
  }
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ labels, long titles, no HTML, five languages, touch sizes and Esc',width)
}
async function events(page){
  const info=await page.evaluate(async()=>{
    YWVecMemApp.db.tx(()=>{angelAdd('observer1');angelAdd('observer2')})
    await api('an/tick',{sync:true,syncOnly:true})
    const club=await api('an/community',{name:'星夜朗讀社',topic:'詩歌',members:['observer1','observer2']})
    const begin=new Date(sim.now);begin.setHours(23,30,0,0)
    const ev=await api('an/post',{event:true,community:club.id,vis:'public',startsAt:+begin,
      title:'星光下的朗讀會',text:'朗讀的文章內容',durationMin:90})
    await api('todos',{title:'朗讀會的手冊',due:sim.now+1800000,note:'私人備註'})
    return {club:club.id,event:ev.event}
  })
  const {dlg}=await open(page)
  const filter=async box=>{
    await box.locator('[name=keyword]').fill('朗讀會')
    await box.locator('select').selectOption('event')
    await busyDone(box)
    await status(box,/共 2 筆/)
    const events=box.locator('.ag-entry[data-source=event]')
    assert.equal(await events.count(),2)
    assert.match(await events.nth(1).innerText(),/跨日延續/)
    assert.doesNotMatch(await box.innerText(),/私人備註|手冊|文章內容/)
    await fit(box)
    return events
  }
  // A fresh profile must get the built-in chat pack from Market before
  // following an event. A second visit should go straight to the club.
  for (const installed of [false,true]) {
    const box=installed?(await open(page)).dlg:dlg
    const events=await filter(box)
    await click(action(events.last(),'event'))
    await box.waitFor({state:'detached'})
    if (!installed) {
      const market=page.frameLocator('.wos-win.top.ready iframe[src*="Market.html"]')
      const enter=market.locator('#mk-talkpack .mk-pack-a button').filter({hasText:'ANGEL.NET'})
      await enter.waitFor()
      assert.equal(await enter.isDisabled(),true)
      assert.equal(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('an:open')).event),info.event)
      await click(market.locator('#mk-talkpack [data-bi="get"]'))
      await market.locator('#mk-talkpack [data-bi="del"]').waitFor()
      await click(enter)
    }
    const doc=page.locator('.wos-win.top.ready iframe[src*="Angel.html"]').last()
    const club=await (await doc.elementHandle()).contentFrame()
    await club.locator('[data-evid="'+info.event+'"]').first().waitFor()
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('an:open')),null)
    await page.evaluate(()=>WarmthOS.home())
    await page.waitForFunction(()=>!WarmthOS.depth)
  }
  const current=await open(page)
  const again=await filter(current.dlg)
  await page.evaluate(id=>api('an/community/'+id+'/archive',{on:true}),info.club)
  // A live invalidation may win the race with the click.
  await current.dlg.evaluate(e=>e.querySelector('[data-agenda=event]')?.click())
  await status(current.dlg,/重新搜尋/)
  assert.equal(await again.count(),0)
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('an:open')),null)
  await click(action(current.dlg,'search'))
  await status(current.dlg,/沒有符合/)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ overnight event, source filters, exact ANGEL destination, archive revokes old link',width)
}
async function settings(page){
  const today=await page.evaluate(()=>{
    const db=YWVecMemApp.db,d=new Date(sim.now)
    db.tx(()=>{
      for(let n=0;n<2048;n++){
        const code=String(n).padStart(4,'0')
        db.run('INSERT INTO todos(id,title,due_at,created_at,created_by) VALUES(?,?,?,?,?)',
          'td_list_'+code,'朗讀 '+code,sim.now,sim.now,'user')
      }
    })
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
  })
  const f=await frame(page,'Settings.dc')
  const c=key=>f.locator('[data-life="'+key+'"]')
  const controls=c('day-pages')
  const rows=c('events').locator('.ev')
  const expectPage=async n=>{
    await controls.waitFor()
    await rows.first().filter({hasText:'朗讀 '+String(n).padStart(4,'0')}).waitFor()
    assert.equal(await rows.count(),20)
    assert.equal(await c('day-prev').isDisabled(),n===0)
    assert.equal(await c('day-next').isDisabled(),false)
    const issue=await controls.evaluate(el=>el.clientWidth+1<el.scrollWidth||
      [...el.querySelectorAll('button')].some(b=>b.scrollWidth>b.clientWidth+1||Math.min(b.offsetHeight,b.offsetWidth)<44))
    assert.equal(issue,false)
  }
  await expectPage(0)
  assert.match(await c('week-msg').textContent(),/2048/)
  await click(c('day-next'))
  await expectPage(20)
  await click(c('day-prev'))
  await expectPage(0)
  await click(c('day-next'))
  await expectPage(20)
  await click(f.locator('button[data-day]:not([data-day="'+today+'"])').first())
  await controls.waitFor({state:'detached'})
  await click(f.locator('button[data-day="'+today+'"]'))
  await expectPage(0)
  const button=c('calendar-search')
  assert.match(await button.textContent(),/2048/)
  await click(button)
  const dlg=f.locator('dialog.yw-agenda')
  await busyDone(dlg)
  assert.equal(await dlg.locator('[name=from]').inputValue(),today)
  assert.equal(await dlg.locator('[name=to]').inputValue(),today)
  await dlg.locator('[name=keyword]').fill('2047')
  await click(action(dlg,'search'))
  await dlg.locator('.ag-entry').getByText('朗讀 2047').waitFor()
  await click(action(dlg,'close'))
  await expectPage(0)
  await click(f.locator('button[data-mode=all]'))
  await expectPage(0)
  await click(c('day-next'))
  await expectPage(20)
  await click(f.locator('button[data-mode=mine]'))
  await expectPage(0)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ Settings limits rendering to 20, paging and date reset, 2,048th entry opens',width)
}
await withAngel(async page=>{
  page.setDefaultTimeout(14500)
  if(mode==='normal')await verifyCalendarSearch(page,{touch,dir:process.env.AGENDA_SHOTS})
  else if(mode==='heavy')await heavy(page)
  else if(mode==='privacy')await privacy(page)
  else if(mode==='locale')await locale(page)
  else if(mode==='settings')await settings(page)
  else if(mode==='events')await events(page)
  else assert.fail('unknown AGENDA_CASE')
},{width,height},undefined,{mobileTouch:touch,timezoneId:process.env.AGENDA_TZ||'Asia/Taipei'})

import assert from 'node:assert/strict'
import {mkdir,readFile} from 'node:fs/promises'
import {join} from 'node:path'
export const frame=async(page,name='Workspace')=>{
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'))
  if(await page.evaluate(()=>WarmthOS.depth>0)){
    await page.evaluate(()=>WarmthOS.home())
    await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'))
  }
  await page.evaluate(name=>name==='Settings.dc'?WarmthOS.openApp('#/life/todos'):WarmthOS.nav('Workspace.html',{}),name)
  const doc=page.locator('.wos-win.top.ready iframe[src*="'+name+'.html"]').last()
  const f=await (await doc.elementHandle()).contentFrame()
  await f.waitForFunction(()=>window.WOS?.live&&window.YWTodoCore?.browseCalendar)
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'))
  return f
}
export async function fit(area){
  await area.waitFor()
  // The shared press effect briefly scales a tapped button down. Measure
  // the resting hitbox after finite button animations finish.
  await area.evaluate(async el=>{
    const paint=()=>new Promise(requestAnimationFrame)
    // WebKit can resolve finished before the compositor has applied the
    // final frame. A quick second tap can also replace the first spring.
    // Observe two consecutive frames without an active finite animation.
    let quiet=0
    for(let n=0;n<6&&quiet<2;n++){
      await paint()
      const active=[...el.querySelectorAll('button')].flatMap(b=>b.getAnimations?.()||[])
        .filter(a=>(a.pending||a.playState==='running')&&Number.isFinite(a.effect?.getComputedTiming().endTime))
      if(!active.length){quiet++;continue}
      quiet=0
      await Promise.allSettled(active.map(a=>a.finished))
    }
  })
  const bad=await area.evaluate(el=>{
    const r=el.getBoundingClientRect()
    const out=[]
    if(r.left<-1||r.right>innerWidth+1||r.top<-1||r.bottom>innerHeight+1)out.push(['box',r.left,r.top,r.right,r.bottom])
    for(const e of [el,...el.querySelectorAll('button,input,.ag-day,.ag-info,.ag-row,.ag-filter,.ag-options,select')]){
      if(!e.clientWidth)continue
      const b=e.getBoundingClientRect()
      if(e.scrollWidth>e.clientWidth+2||(e.matches('button,input,select')&&(b.width<43.9||b.height<43.9)))
        out.push([e.className||e.tagName,e.dataset.agenda,e.clientWidth,e.scrollWidth,b.width,b.height])
    }
    return out
  })
  assert.deepEqual(bad,[])
}
export const action=(dialog,k)=>dialog.locator('[data-agenda="'+k+'"]')
export const busyDone=dialog=>dialog.locator('form[aria-busy=false]').waitFor()
export const status=(dlg,re)=>dlg.locator('.ag-status').filter({hasText:re}).waitFor()
export async function verifyCalendarSearch(page,{touch=false,dir,offline=false}={}){
  const width=page.viewportSize().width
  const click=el=>touch?el.tap():el.click()
  if(dir)await mkdir(dir,{recursive:true})
  if(offline)assert.equal(await page.evaluate(()=>navigator.onLine),false)
  const seed=await page.evaluate(async()=>{
    const on=offset=>{const d=new Date(sim.now);d.setDate(d.getDate()+offset);d.setHours(16,30);return d}
    const add=(title,n)=>api('todos',{title,due:on(n).getTime(),note:'私人備註，不列入搜尋'})
    await add('歸還借來的圖鑑',0)
    await add('海岸散策 · 確認公車站',1)
    const t=await add('海岸散策 · 整理潮汐筆記',4)
    await add('掃描植物速寫',4)
    const date=n=>[on(n).getFullYear(),('0'+(on(n).getMonth()+1)).slice(-2),('0'+on(n).getDate()).slice(-2)].join('-')
    return {today:date(0),target:date(4),tomorrow:date(5),next:date(6),id:t.id}
  })
  const w=await frame(page)
  const dlg=w.locator('dialog.yw-agenda')
  const entry=w.locator('[data-a=calendar-search][data-day=""]')
  const shot=async label=>{
    if(!dir)return
    await w.locator('.wos-toast.on').waitFor({state:'hidden'})
    await page.screenshot({path:join(dir,label+'.png'),scale:'css',animations:'disabled'})
  }
  await entry.evaluate(el=>el.scrollIntoView({block:'center'}))
  await shot('entry')
  await click(entry)
  try{
    await busyDone(dlg)
    await fit(dlg)
    assert.equal(await dlg.locator('[name=from]').inputValue(),seed.today)
    assert.equal(await dlg.locator('[name=to]').inputValue(),seed.next)
    await shot('week')
    const keyword=dlg.locator('[name=keyword]')
    const submit=action(dlg,'search')
    const search=async term=>{
      await keyword.fill(term);await keyword.blur()
      await click(submit);await busyDone(dlg)
    }
    await search('私人備註')
    await status(dlg,/沒有符合/)
    await search('公交站')
    await status(dlg,/共 1 筆/)
    await keyword.fill('海岸散策')
    await keyword.blur()
    await dlg.locator('select').selectOption('todo')
    await status(dlg,/共 2 筆/)
    await fit(dlg)
    assert.equal(await dlg.locator('.ag-day').count(),2)
    await shot('filter')
    const day=dlg.locator('.ag-day').filter({hasText:'整理潮汐筆記'})
    await click(action(day,'choose'))
    await status(dlg,/共 1 筆/)
    assert.equal(await dlg.locator('[name=from]').inputValue(),seed.target)
    assert.equal(await dlg.locator('[name=to]').inputValue(),seed.target)
    await fit(dlg)
    await shot('day')
    await click(action(dlg,'dayExport'))
    const panel=w.locator('dialog.yw-ical')
    await panel.locator('.ic-list').waitFor()
    const file=panel.locator('[data-destination=browser]')
    assert.equal(await panel.locator('input:checked').count(),0)
    assert(await file.isDisabled())
    await panel.getByRole('checkbox',{name:/整理潮汐筆記/}).check()
    await shot('export')
    const [d]=await Promise.all([page.waitForEvent('download'),file.click()])
    const data=(await readFile(await d.path(),'utf8')).replace(/\r\n /g,'')
    assert.match(data,/整理潮汐筆記/)
    assert.doesNotMatch(data,/私人備註|掃描植物|確認公車站/)
    assert.equal(data.split('BEGIN:VEVENT').length,2)
    if(await panel.isVisible())await panel.getByRole('button',{name:/關閉|取消/}).last().click()
    await panel.waitFor({state:'detached'})
    await click(action(dlg,'edit'))
    await dlg.waitFor({state:'detached'})
    const editor=w.getByRole('dialog',{name:'編輯待辦'})
    await editor.waitFor()
    const due=editor.locator('[type=datetime-local]')
    assert.equal(await due.inputValue(),seed.target+'T16:30')
    await due.fill(seed.tomorrow+'T17:45')
    await due.blur()
    await click(editor.getByRole('button',{name:'儲存',exact:true}))
    await editor.waitFor({state:'detached'})
    await click(entry)
    await busyDone(dlg)
    await search('潮汐')
    await status(dlg,/共 1 筆/)
    assert.equal(await dlg.locator('.ag-day h3').textContent(),seed.tomorrow)
    assert.match(await dlg.locator('.ag-entry').textContent(),/17:45/)
    await shot('result')
    await click(action(dlg,'close'))
  }catch(e){
    console.log('Calendar diagnostic',await w.locator('dialog').allTextContents().then(list=>list.map(s=>s.slice(0,275))))
    await shot('error')
    throw e
  }
  const prefs=await frame(page,'Settings.dc')
  await click(prefs.locator('[data-life=calendar-search]'))
  const settings=prefs.locator('.yw-agenda')
  await busyDone(settings)
  await fit(settings)
  await click(action(settings,'week'))
  await settings.getByText(/海岸散策 · 整理/).waitFor()
  await page.evaluate(()=>WarmthOS.home())
  if(offline)assert.equal(await page.evaluate(()=>navigator.onLine),false)
  assert.equal(await page.evaluate(()=>sim.calls),0)
  console.log('✓ weekly search, simplified title, note isolation, day restrictions, selected download, edit and Settings',width)
}

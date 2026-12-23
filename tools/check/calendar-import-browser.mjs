import assert from 'node:assert/strict'
import {mkdir, readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {frame, fit, action, busyDone} from './calendar-browse.mjs'

export const ics = (panel, key) => panel.locator('[data-ics="'+key+'"]')
const date = (at, utc) => {
  if (utc) return new Date(at).toISOString().replace(/[-:]/g,'').replace('.000','')
  const d = new Date(at)
  return [d.getFullYear(), ('0'+(d.getMonth()+1)).slice(-2), ('0'+d.getDate()).slice(-2)].join('')
}
export const event = (uid, title, time, more = '') => [
  'BEGIN:VEVENT','UID:PRIVATE-EVENT-'+uid,'SUMMARY:'+title,'DTSTART'+time,
  'LOCATION:PRIVATE-PLACE','DESCRIPTION:PRIVATE-BODY','ATTACH:https://invalid.example/PRIVATE-ATTACH',
  'ATTENDEE:mailto:PRIVATE-ATTENDEE@example.invalid', more,
  'BEGIN:VALARM','TRIGGER:-PT20M','ACTION:DISPLAY','DESCRIPTION:PRIVATE-ALARM','END:VALARM',
  'END:VEVENT',
].filter(Boolean).join('\r\n')
export const calendar = (...events) => ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//WARMTH TEST//EN',
  ...events,'END:VCALENDAR',''].join('\r\n')
export const input = (data, name='sample.ics') => ({name, mimeType:'text/calendar', buffer:Buffer.from(data)})
export async function start(panel, touch=false) {
  const dlg=panel.locator('dialog.yw-agenda:not(.yw-import)')
  const entry=panel.locator('[data-a=calendar-search][data-day=""],[data-life=calendar-search]')
  const click=e=>touch?e.tap():e.click()
  await click(entry)
  await busyDone(dlg)
  await click(action(dlg,'import'))
  const importer=panel.locator('dialog.yw-import')
  await busyDone(importer)
  return importer
}
export async function choose(page, panel, file, touch=false) {
  const [dialog]=await Promise.all([page.waitForEvent('filechooser'),
    touch?ics(panel,'choose').tap():ics(panel,'choose').click()])
  assert.equal(dialog.isMultiple(),false)
  await dialog.setFiles(file)
  await busyDone(panel)
}
export async function verifyCalendarImport(page, {touch = false, dir, offline = false} = {}) {
  if (offline) assert.equal(await page.evaluate(()=>navigator.onLine),false)
  const click=e=>touch?e.tap():e.click()
  const network=[]
  page.on('request', request=>{
    if(request.url().includes('/api/core/calendar-import') ||
       (request.url()+' '+(request.postData()||'')).includes('PRIVATE-')) network.push(request.method())
  })
  const seed=await page.evaluate(async()=>{
    const d=new Date(sim.now)
    d.setMinutes(0,0,0)
    const local=[d.getFullYear(),('0'+(d.getMonth()+1)).slice(-2),('0'+d.getDate()).slice(-2)].join('')
    await api('todos',{title:'手帳裝訂課',due:+d+987,note:'PRIVATE-NOTE'})
    d.setHours(16,30)
    return {start:+d,local,month:local.slice(0,4)+'-'+local.slice(4,6)}
  })
  const w=await frame(page)
  const agenda=w.locator('dialog.yw-agenda:not(.yw-import)')
  const panel=w.locator('dialog.yw-import')
  const go=async key=>{await click(ics(panel,key));await busyDone(panel)}
  const shot=async label=>{
    if(!dir)return
    await mkdir(dir,{recursive:true})
    await w.locator('.wos-toast.on').waitFor({state:'hidden'})
    await page.screenshot({path:join(dir,label+'.png'),scale:'css',animations:'disabled'})
  }
  const box=slot=>panel.locator('[data-slot="'+slot+'"] input')
  const state=async(slot,key)=>panel.locator('[data-slot="'+slot+'"][data-state="'+key+'"]').waitFor()
  try{
    await click(w.locator('[data-a=calendar-search][data-day=""]'))
    await busyDone(agenda)
    await click(action(agenda,'today'))
    await busyDone(agenda)
    await fit(agenda)
    await shot('entry')
    // Use the actual export dialog and the browser download destination.
    await click(action(agenda,'dayExport'))
    const exportSheet=w.locator('dialog.yw-ical')
    await exportSheet.locator('.ic-list').waitFor()
    assert.equal(await exportSheet.locator('input:checked').count(),0)
    await exportSheet.getByRole('checkbox',{name:/手帳裝訂課/}).check()
    const [d]=await Promise.all([page.waitForEvent('download'),
      exportSheet.locator('[data-destination=browser]').click()])
    const bytes=await readFile(await d.path())
    assert.match(bytes.toString('utf8'),/手帳裝訂課/)
    assert.doesNotMatch(bytes.toString('utf8'),/PRIVATE-NOTE/)
    if(await exportSheet.isVisible())await exportSheet.getByRole('button',{name:/關閉|取消/}).last().click()
    await exportSheet.waitFor({state:'detached'})
    await click(action(agenda,'import'))
    await busyDone(panel)
    await fit(panel)
    await shot('file')
    await choose(page,panel,input(bytes,d.suggestedFilename()),touch)
    await state(0,'exists')
    assert.equal(await panel.locator('input[type=checkbox]').count(),0)
    assert(await ics(panel,'review').isDisabled())
    await go('other')
    const text=calendar(
      event('sea','潮間帶速寫',':'+date(seed.start,true)),
      event('day','整理貝殼圖鑑',';VALUE=DATE:'+seed.local),
      event('music','海邊小提琴排練',':'+date(seed.start+3600000,true)),
      event('photo','窗邊攝影課',':'+date(seed.start+7200000,true),'STATUS:CANCELLED'))
    await choose(page,panel,input(text),touch)
    await state(0,'ready');await state(1,'time');await state(3,'cancelled')
    await fit(panel)
    assert.equal(await panel.locator('input:checked').count(),0)
    await click(box(0))
    await panel.locator('[name=time]').fill('19:00')
    assert(await ics(panel,'review').isDisabled())
    await go('time')
    await state(1,'ready')
    assert.equal(await panel.locator('input:checked').count(),0)
    await click(box(0));await click(box(1))
    await fit(panel)
    await shot('pick')
    await go('review')
    assert.equal(await panel.locator('.ci-card').count(),2)
    assert.equal(await page.evaluate(async()=>(await api('todos')).todos.length),1)
    await fit(panel)
    await shot('review')
    await go('add')
    await ics(panel,'show').waitFor()
    await fit(panel)
    await click(ics(panel,'show'))
    await busyDone(agenda)
    assert.equal(await agenda.locator('.ag-entry').count(),3)
    await agenda.getByText('潮間帶速寫').waitFor()
    await fit(agenda)
    await shot('saved')
    await click(action(agenda,'import'))
    await choose(page,panel,input(text),touch)
    await panel.locator('[name=time]').fill('19:00')
    await go('time')
    await state(0,'linked');await state(1,'linked')
    assert(await ics(panel,'review').isDisabled())
    await fit(panel)
    await shot('again')
    await click(ics(panel,'close'))
    await panel.waitFor({state:'detached'})
    const result=await page.evaluate(async()=>{
      const data=await api('todos')
      return {tasks:data.todos,calls:sim.calls,local:JSON.stringify(localStorage)}
    })
    assert.equal(result.tasks.length,3)
    assert.equal(result.tasks.filter(row=>row.id.startsWith('td_note_ics_')&&!row.note).length,2)
    assert.equal(result.tasks.find(row=>row.title==='潮間帶速寫').dueAt,seed.start)
    assert.equal(result.tasks.find(row=>row.title==='整理貝殼圖鑑').dueAt,seed.start+9000000)
    assert.doesNotMatch(JSON.stringify(result),/PRIVATE-(?!NOTE)|小提琴|窗邊攝影/)
    assert.equal(result.calls,0)
    assert.deepEqual(network,[])
    const prefs=await frame(page,'Settings.dc')
    const second=await start(prefs,touch)
    await choose(page,second,input(text),touch)
    await second.locator('[data-state=linked]').waitFor()
    await fit(second)
    await click(ics(second,'close'))
    await page.evaluate(()=>WarmthOS.home())
    if(offline)assert.equal(await page.evaluate(()=>navigator.onLine),false)
    console.log('✓ Export, picker, duplicate, all-day, private confirmation, calendar, Settings',page.viewportSize().width)
  }catch(error){
    console.log('Calendar import diagnostics',await w.locator('dialog').allTextContents().then(list=>list.map(s=>s.slice(0,310))))
    await shot('error')
    throw error
  }
}

export async function offlineImport(page) {
  const w = await frame(page)
  const panel = await start(w)
  assert.equal(await page.evaluate(()=>navigator.onLine), false)
  const text=calendar(event('reopen','森林觀察手冊',':20330430T131000Z'),
    event('skip','沒有勾選的行程',':20330506T213000Z'))
  await choose(page,panel,input(text))
  const records=panel.locator('input[type=checkbox]')
  assert.equal(await records.count(),2)
  await records.first().check()
  await ics(panel,'review').click()
  await ics(panel,'add').click()
  await ics(panel,'show').waitFor()
  await ics(panel,'close').click()
  const reload=await start(w)
  await choose(page,reload,input(text))
  await reload.locator('[data-state="linked"]').waitFor()
  await ics(reload,'close').click()
  if(process.env.OFFLINE_SERIES==='1'){
    const repeat=await start(w)
    const file=calendar(event('observatory','每週星圖',':20330430T203000Z',
      'RRULE:FREQ=WEEKLY;COUNT=4\r\nEXDATE:20330507T203000Z'))
    await choose(page,repeat,input(file))
    await ics(repeat,'range').click()
    await repeat.locator('[name=fromDay]').fill('2033-04-30')
    await repeat.locator('[name=throughDay]').fill('2033-05-31')
    await ics(repeat,'expand').click()
    await repeat.locator('[data-slot="2"][data-state="ready"]').waitFor()
    assert.equal(await repeat.locator('[type=checkbox]').count(),3)
    await repeat.locator('[data-slot="1"] input').check()
    await ics(repeat,'review').click()
    await ics(repeat,'add').click()
    await ics(repeat,'show').waitFor()
    await ics(repeat,'close').click()
  }
  if(process.env.OFFLINE_MONTH==='1'){
    const repeat=await start(w)
    const file=calendar(
      event('monthly','月末整理',':20280131T093000Z','RRULE:FREQ=MONTHLY;COUNT=2'),
      event('yearly','相遇紀念日',':20240229T101000Z','RRULE:FREQ=YEARLY;COUNT=2'),
      event('removed','已取消的讀書會',':20280128T080000Z','RRULE:FREQ=MONTHLY;BYDAY=-1FR\r\nEXDATE:20280225T080000Z,20280331T080000Z'))
    await choose(page,repeat,input(file))
    await ics(repeat,'range').click()
    await repeat.locator('[name=fromDay]').fill('2028-01-31')
    await repeat.locator('[name=throughDay]').fill('2028-03-31')
    await ics(repeat,'expand').click()
    await repeat.locator('[data-slot="3"][data-state="outside"]').waitFor()
    assert.equal(await repeat.locator('[type=checkbox]').count(),3)
    assert.equal(await repeat.locator('input:checked').count(),0)
    for(const slot of [1,2])await repeat.locator('[data-slot="'+slot+'"] input').check()
    await ics(repeat,'review').click()
    await ics(repeat,'add').click()
    await ics(repeat,'show').waitFor()
    await ics(repeat,'close').click()
  }
  if(process.env.OFFLINE_COMPARE==='1'){
    const preview=await start(w)
    const file=calendar(event('compare-skip','撞期場次',':20330430T131042Z'),
      event('compare-keep','晚點再讀',':20330430T134700Z'))
    await choose(page,preview,input(file))
    const fields=preview.locator('input[type=checkbox]')
    for(const i of [0,1])await fields.nth(i).check()
    await ics(preview,'review').click()
    await ics(preview,'compare').click()
    await preview.locator('[data-slot="0"] [data-ics-overlap="1"]').waitFor()
    assert.equal(await preview.locator('[data-slot="1"] [data-ics-overlap="0"]').count(),1)
    assert.doesNotMatch(await preview.innerText(),/森林觀察手冊/)
    await preview.locator('select[name=minutes]').selectOption('60')
    await busyDone(preview)
    // The existing reminder precedes the actual start by 42 seconds.
    assert.equal(await preview.locator('[data-ics-overlap="0"]').count(),2)
    await preview.locator('[data-slot="0"] [data-ics=omit]').click()
    await preview.locator('[data-slot="0"]').waitFor({state:'hidden'})
    assert.match(await ics(preview,'add').innerText(),/1/)
    await ics(preview,'add').click()
    await ics(preview,'show').waitFor()
    await ics(preview,'close').click()
  }
  await page.evaluate(()=>WarmthOS.home())
  assert.equal(await page.evaluate(()=>sim.calls),0)
}
export async function restoredImport(page) {
  const result=await page.evaluate(async()=>{
    const list=(await (await fetch('/api/todos')).json()).todos
    const leaks=[]
    for(const name of await caches.keys()){
      const storage=await caches.open(name)
      for(const req of await storage.keys()){
        if(req.url.includes('/api/core/calendar-import')||req.url.includes('PRIVATE-EVENT-'))leaks.push(name)
      }
    }
    return {comparison:list.filter(t=>['撞期場次','晚點再讀'].includes(t.title)),month:list.filter(t=>['月末整理','相遇紀念日','已取消的讀書會'].includes(t.title)),
      series:list.filter(t=>t.title==='每週星圖'),saved:list.filter(t=>t.title==='森林觀察手冊'),other:list.some(t=>t.title==='沒有勾選的行程'),leaks,online:navigator.onLine}
  })
  if(process.env.OFFLINE_SERIES==='1'){
    assert.equal(result.series.length,1)
    assert.match(result.series[0].id,/^td_note_ics_/)
    assert.equal(result.series[0].dueAt,Date.UTC(2033,4,14,20,30))
    assert.equal(result.series[0].note,'')
    console.log('✓ Reopened offline. Exactly the selected week was saved after EXDATE')
  }
  if(process.env.OFFLINE_MONTH==='1'){
    const expected=[['月末整理',Date.UTC(2028,2,31,9,30)],['相遇紀念日',Date.UTC(2028,1,29,10,10)]]
    assert.deepEqual(result.month.map(t=>[t.title,t.dueAt]).sort(),expected.sort())
    assert(result.month.every(t=>/^td_note_ics_/.test(t.id)&&t.note===''))
    assert.doesNotMatch(JSON.stringify(result.month),/RRULE|PRIVATE-|EXDATE/)
    console.log('✓ Offline update retained March 31 and the leap day without the cancelled sessions or raw calendar')
  }
  if(process.env.OFFLINE_COMPARE==='1'){
    assert.deepEqual(result.comparison.map(t=>[t.title,t.dueAt,t.note]),[['晚點再讀',Date.UTC(2033,3,30,13,47),'']])
    assert.match(result.comparison[0].id,/^td_note_ics_/)
    assert.doesNotMatch(JSON.stringify(result.comparison),/PRIVATE-|overlap|peers/)
    console.log('✓ Checked the existing calendar offline and retained only the remaining occurrence on reload')
  }
  assert.equal(result.saved.length,1)
  assert.match(result.saved[0].id,/^td_note_ics_/)
  assert.equal(result.saved[0].dueAt,Date.UTC(2033,3,30,13,10))
  assert.equal(result.saved[0].note,'')
  assert.equal(result.other,false)
  assert.deepEqual(result.leaks,[])
  assert.equal(result.online,false)
}

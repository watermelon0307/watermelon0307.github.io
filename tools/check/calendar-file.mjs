import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

export async function verifyCalendarFile(page,{offline=false}={}){
  const dir=process.env.ICS_SHOTS;
  if(dir)await mkdir(dir,{recursive:true});
  const home=async()=>{
    await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
    await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
    await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
  };
  const open=async name=>{
    await home();
    await page.evaluate(name=>name==='Settings.dc'?WarmthOS.openApp('#/life/todos'):WarmthOS.nav('Workspace.html',{}),name);
    const doc=page.locator('.wos-win.top.ready iframe[src*="'+name+'.html"]').last();
    const f=await (await doc.elementHandle()).contentFrame();
    await f.waitForFunction(()=>window.WOS?.live&&window.YWTodoCore?.exportCalendar);
    await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
    return f;
  };
  const shot=async(f,name)=>{
    if(!dir)return;
    await f.locator('.wos-toast.on').waitFor({state:'hidden'});
    await page.screenshot({path:join(dir,name+'.png'),animations:'disabled',scale:'css'});
  };
  const download=async(holder,label)=>{
    const [d]=await Promise.all([page.waitForEvent('download',{timeout:8200}),holder.locator('[data-destination="browser"]').click()]);
    assert.match(d.suggestedFilename(),/^warmth-(?:task|\d{4}-\d\d-\d\d)\.ics$/);
    assert.equal(await d.failure(),null);
    const text=await readFile(await d.path(),'utf8');
    if(dir)await writeFile(join(dir,label+'.ics'),text);
    assert(text.startsWith('BEGIN:VCALENDAR\r\n')&&text.endsWith('END:VCALENDAR\r\n'));
    assert.doesNotMatch(text,/\/api\/|@yuwen|ATTENDEE|ORGANIZER|METHOD:|URL:/);
    for(const line of text.split('\r\n'))assert(Buffer.byteLength(line)<=75);
    await holder.getByText(/已交給瀏覽器下載/).waitFor();
    return text.replace(/\r\n /g,'');
  };
  const fit=async panel=>{
    await panel.waitFor();
    assert(await panel.evaluate(el=>{
      const box=el.getBoundingClientRect();
      return el.scrollWidth<=el.clientWidth+1 && box.left>=-1 && box.right<=innerWidth+1 &&
        box.top>=-1 && box.bottom<=innerHeight+1 &&
        [...el.querySelectorAll('button:not([hidden])')].filter(b=>b.offsetWidth).every(b=>b.getBoundingClientRect().height>=43.99);
    }),'export sheet fits phone');
  };
  const seed=await page.evaluate(async offline=>{
    const time=new Date(sim.now);
    time.setHours(19,15,0,0);
    const title='帶三本詩集去讀書會',note='書籤放在第 25 頁，帶兩張空白卡。';
    const task=await api('todos',{title,note,due:time.getTime()});
    time.setHours(17,0,0,0);
    await api('todos',{title:'還書前先整理筆記',note:'不應匯出',due:time.getTime()});
    if(!offline){
      const {db}=YWVecMemApp;
      db.tx(()=>{angelAdd('poet');angelAdd('reader');});
      await api('an/tick',{sync:true,syncOnly:true});
      const club=await api('an/community',{name:'週末詩社',topic:'詩集',members:['reader','poet']});
      time.setHours(20,0,0,0);
      const ev=await api('an/post',{event:true,community:club.id,vis:'public',startsAt:time.getTime(),
        title:'窗邊讀詩夜',text:'每人帶一首詩。',durationMin:90});
      window.calendarClub=club.id;
      window.calendarEvent='an/event/'+ev.event;
    }
    return {task,title,note};
  },offline);
  const w=await open('Workspace'),editor=w.locator('dialog.yw-td-editor:not(.yw-ical)');
  const row=w.locator('.ws-ev[data-src=todo]').filter({hasText:seed.title});
  await row.waitFor();
  await row.evaluate(el=>el.scrollIntoView({block:'center'}));
  await shot(w,'week');
  await row.locator('[data-a=agenda-edit]').click();
  await editor.locator('.td-export').waitFor();
  await shot(w,'task');
  await editor.getByLabel('標題').fill('尚未儲存');
  await editor.locator('.td-export').click();
  await editor.getByText(/請先儲存變更/).waitFor();
  await editor.getByLabel('標題').fill(seed.title);
  await editor.locator('.td-export').click();
  const panel=w.locator('.yw-ical');
  await panel.locator('.ic-card').waitFor();
  assert.equal(await panel.locator('input:checked').count(),0);
  const note=panel.getByRole('checkbox',{name:/備註/}),alarm=panel.getByRole('checkbox',{name:/提醒/});
  await fit(panel);
  await shot(w,'single');
  const plain=await download(panel,'plain');
  assert(plain.includes(seed.title));
  const time=new Date(seed.task.dueAt).toISOString().replace(/[-:]/g,'').replace('.000Z','Z');
  assert(plain.includes('DTSTART:'+time));
  assert.doesNotMatch(plain,/DESCRIPTION|VALARM|空白卡|還書前/);
  await note.check();
  await alarm.check();
  await shot(w,'options');
  const details=await download(panel,'details');
  assert(details.includes('DESCRIPTION:'+seed.note));
  assert(details.includes('TRIGGER:-PT30M'));
  assert.equal(details.match(/^UID:.*$/m)[0],plain.match(/^UID:.*$/m)[0]);
  await panel.getByText('關閉',{exact:true}).click();
  await editor.getByText('取消',{exact:true}).click();
  console.log('✓ Actual downloaded task bytes, default privacy, requested details, local and UTC agree');
  await w.locator('[data-a=calendar-file]').click();
  const list=panel.locator('.ic-list');
  await list.waitFor();
  const save=panel.locator('[data-destination=browser]');
  assert(await save.isDisabled());
  await list.getByRole('checkbox',{name:new RegExp(seed.title)}).check();
  if(!offline)await list.getByRole('checkbox',{name:/窗邊讀詩夜/}).check();
  await fit(panel);
  await shot(w,'select');
  const batch=await download(panel,'selected');
  assert.equal(batch.split('BEGIN:VEVENT').length-1,offline?1:2);
  assert.doesNotMatch(batch,/還書前|不應匯出|DESCRIPTION|VALARM|每人帶一首詩|週末詩社/);
  if(!offline)assert(batch.includes('窗邊讀詩夜'));
  await shot(w,'download');
  await page.evaluate(task=>api('todos/'+task.id,{revision:task.revision,title:'帶四本詩集去讀書會'},'PUT'),seed.task);
  await save.click();
  await panel.locator('.ic-status.is-bad').waitFor();
  assert.equal(await list.count(),0);
  await panel.getByRole('button',{name:'重新讀取',exact:true}).click();
  await list.getByText('帶四本詩集去讀書會').waitFor();
  assert(await save.isDisabled());
  await panel.getByText('關閉',{exact:true}).click();
  if(!offline){
    const settings=await open('Settings.dc');
    await settings.locator('[data-life=calendar-file]').click();
    const week=settings.locator('.yw-ical');
    await week.locator('.ic-list').waitFor();
    await fit(week);
    const event=week.getByRole('checkbox',{name:/窗邊讀詩夜/});
    await event.check();
    await page.evaluate(()=>api('an/community/'+calendarClub+'/archive',{on:true}));
    await week.locator('[data-destination=browser]').click();
    await week.getByText(/行程已變更/).waitFor();
    await week.getByRole('button',{name:'重新讀取',exact:true}).click();
    await week.locator('.ic-list').waitFor();
    assert.equal(await event.count(),0);
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'other-profile'}})));
    await week.waitFor({state:'detached'});
  }else{
    await page.evaluate(()=>window.__yuwenLocal.flush());
    assert(await page.evaluate(()=>!navigator.onLine));
  }
  assert.equal(await page.evaluate(()=>sim.calls),0);
  await home();
  console.log('✓ Weekly selection, stale data, original editor and private lifecycle',offline?'offline':'local');
}

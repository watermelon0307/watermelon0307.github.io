import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/calendar',fixedTime:'2026-12-27T06:00:00Z'});
  p.setDefaultTimeout(45000);
  const b=(name,root=p)=>root.getByRole('button',{name,exact:true}).last();
  const panel=p.locator('.ca-lessons').last(),editor=panel.locator('textarea');
  const start=async()=>{
    await b('更多',p.locator('.cz-ph').filter({has:p.locator('.ca-t')})).click();
    await p.getByText('匯入課表',{exact:true}).last().click();
    await panel.waitFor();
  };
  await p.locator('.ca-t').first().waitFor();
  await p.evaluate(async()=>{
    const [{store},T]=await Promise.all(['store','time'].map(n=>import('/chizu/core/'+n+'.mjs')));
    const day=T.addDays(T.today(),1);
    store.create('event',{title:'歷史',startAt:T.atISO(day,'08:00'),endAt:T.atISO(day,'08:45'),allDay:false,location:'201'});
    store.create('event',{title:'不可顯示行程',secret:true,startAt:T.atISO(day,'09:00'),endAt:T.atISO(day,'09:30'),allDay:false});
  });
  const data='時間\t週一\t週二\t週三\t週五\n08:00-08:45\t歷史 @ 201\t\t美術\t\n09:00-09:50\t語文\t\t\t音樂';
  const courses=()=>p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.all('event').filter(e=>e.recurrence).map(e=>({
    title:e.title,interval:e.recurrence.interval,skipped:e.exceptionDates||[]
  })));
  await start();
  await editor.fill('時間,週二\n第一節,美術');
  await panel.getByRole('alert').waitFor();
  assert.ok(await b('匯入 0 堂課',panel).isDisabled());
  await editor.fill('');
  const chooser=p.waitForEvent('filechooser');
  await b('匯入試算表',panel).click();
  await (await chooser).setFiles({name:'一班.tsv',mimeType:'text/tab-separated-values',buffer:Buffer.from(data)});
  await panel.getByText('已略過 1 次重複課程',{exact:true}).waitFor();
  await panel.getByText('整理成逐行課表',{exact:true}).click();
  assert.match(await editor.inputValue(),/週三,08:00,08:45,美術/);
  await panel.getByRole('tab',{name:'每兩週'}).click();
  await panel.locator('summary').click();
  assert.match(await panel.innerText(),/已有安排/);
  assert.doesNotMatch(await panel.innerText(),/不可顯示/);
  const accept=panel.getByRole('switch',{name:'仍要匯入重疊的課程'});
  await accept.click();
  assert.equal(await b('匯入 4 堂課',panel).isEnabled(),true);
  await p.evaluate(async()=>{
    const [{store},T]=await Promise.all(['store','time'].map(n=>import('/chizu/core/'+n+'.mjs')));
    const day=T.addDays(T.today(),1);
    store.create('event',{title:'臨時行程',startAt:T.atISO(day,'09:20'),endAt:T.atISO(day,'09:55'),allDay:false});
  });
  await panel.getByText(/臨時行程/).waitFor();
  assert.equal(await b('匯入 4 堂課',panel).isEnabled(),false);
  await panel.getByRole('checkbox',{name:/語文/}).press('Space');
  assert.equal(await accept.count(),0);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(await courses(),[]);
  await b('匯入 3 堂課',panel).click();
  await panel.waitFor({state:'detached'});
  const planned=await courses();
  assert.equal(planned.length,3);
  assert.ok(planned.every(x=>x.interval===2));
  assert.deepEqual(planned.find(x=>x.title==='歷史').skipped,['2026-12-28']);
  await start();
  await editor.fill('週一,08:00,08:45,歷史,201');
  await panel.getByRole('tab',{name:'每兩週'}).click();
  await panel.getByText('已重複',{exact:true}).waitFor();
  assert.equal(await b('匯入 0 堂課',panel).isEnabled(),false);
  await p.keyboard.press('Escape');
  await panel.waitFor({state:'detached'});
  await p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.undo());
  assert.deepEqual(await courses(),[]);
  assert.deepEqual(p.errors,[]);
  console.log('每週表格、試算表檔案、教室、隔週課、重複與衝突、略過整門課、私密來源和復原');
});

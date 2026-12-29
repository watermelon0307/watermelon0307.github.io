// 歡迎頁的簡報和輸入列共用同一工具。模擬第一次下載中斷和大型回覆。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/chat',fixedTime:'2026-12-31T10:00:00+08:00',reduced:true});
  p.setDefaultTimeout(40000);
  const requests=[];
  await p.route('**/brief-model/chat/completions', async route=>{
    requests.push(route.request().postDataJSON());
    await route.fulfill({json:{choices:[{message:{role:'assistant',content:'測試連線'},finish_reason:'stop'}]}});
  });
  let downloads=0;
  await p.route('**/modules/today/daily.mjs*',r=> ++downloads===1 ? r.abort() : r.continue());
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  await p.evaluate(async()=>{
    const {store}=await import('./core/store.mjs');
    const {settings}=await import('./core/settings.mjs');
    const {today,addDays,atISO}=await import('./core/time.mjs');
    const day=today(), next=addDays(day,1);
    settings.set('ai.providers',[{id:'qa',name:'測試連線',base:location.origin+'/brief-model',type:'openai',model:'fixture',tools:false}]);
    settings.set('ai.default','qa');
    store.create('event',{title:'晨讀',startAt:atISO(day,'08:00'),endAt:atISO(day,'10:00')});
    store.create('event',{title:'補交作業',startAt:atISO(day,'11:00'),endAt:atISO(day,'12:00')});
    store.create('task',{title:'還書',due:day,dueTime:'15:00'});
    store.create('task',{title:'準備資料',due:next,dueTime:'09:30'});
    store.create('event',{title:'排練',startAt:atISO(next,'14:00'),endAt:atISO(next,'16:00')});
    store.create('task',{title:'保密項目',due:day,locked:true});
  });
  const field=p.locator('.ch-in textarea'), answers=p.locator('.ch-a.is-done');
  const ask=async text=>{
    const n=await answers.count();
    if (text) {
      await field.fill(text);
      await p.locator('.ch-in [aria-label="送出"]').click();
    } else await p.locator('.ch-start').getByRole('button',{name:'今天的安排'}).click();
    const row=answers.nth(n);
    await row.waitFor();
    await p.locator('.ch-in [aria-label="送出"]').waitFor();
    return row.innerText();
  };
  const first=await ask();
  assert.match(first,/11:00–12:00.*補交作業/);
  assert.match(first,/到期 15:00.*還書/);
  assert.doesNotMatch(first,/晨讀|保密項目|準備資料|排練/);
  assert.equal(downloads,2);
  assert.deepEqual(await overflow(p),[]);
  const next=await ask('明天有什麼安排？');
  assert.match(next,/準備資料/);
  assert.match(next,/排練/);
  assert.doesNotMatch(next,/補交作業|還書/);
  await p.evaluate(async()=>{
    const {setKind}=await import('./core/privacy.mjs');
    setKind('task',false);
  });
  const restricted=await ask('今日簡報');
  assert.match(restricted,/只列出已開放的日程/);
  assert.doesNotMatch(restricted,/還書|待辦/);
  console.log('✓ 簡報中斷後自動重試，今明兩天各列出有權限的內容');
  await p.evaluate(async()=>{
    const {store}=await import('./core/store.mjs');
    const {today}=await import('./core/time.mjs');
    const {setKind}=await import('./core/privacy.mjs');
    setKind('task',true);
    const date=today();
    store.tx('長清單',()=>{
      for(let i=0;i<45;i++) store.create('task',{title:'核對每個品項的購買日期和退換期限'+i+' 完整顯示這筆資料的標題'.repeat(11),due:date});
    });
  });
  const long=await ask('今天有哪些待辦？');
  assert.match(long,/今天的待辦有 46 件/);
  assert.match(long,/核對每個品項/);
  const summary=await ask("show me today's events and tasks");
  assert.match(summary,/今天還沒做完的待辦 · 46/);
  assert.match(summary,/只列出前 6 項/);
  assert.doesNotMatch(summary,/保密項目/);
  assert.deepEqual(requests,[]);
  assert.deepEqual(p.errors,[]);
  assert.deepEqual(await overflow(p),[]);
  console.log('✓ 46 項待辦仍有完整回覆，簡報按類別限筆，未送到模型');
});

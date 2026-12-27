import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/travel',size:'phone'});
  p.setDefaultTimeout(24000);
  await p.waitForSelector('.tr-body');
  const btn=(name,r=p)=>r.getByRole('button',{name,exact:true});
  const field=name=>p.getByRole('textbox',{name,exact:true});
  const db=fn=>p.evaluate(`Promise.all(['modules/travel/data','core/store','core/time','modules/travel/tools','core/registry'].map(k=>import('/chizu/'+k+'.mjs'))).then(([D,{store:S},T,A,R])=>(${fn})({D,S,T,A,R,t:D.trips()[0]}))`);
  const done=()=>p.locator('.lv-form').waitFor({state:'detached'});
  await btn('新增旅程',p.locator('.tr-body')).click();
  await field('旅行名稱').fill('台南週末');await field('目的地').fill('台南');
  await btn('建立旅程').click();await p.waitForSelector('.tr-free');
  await btn('新增行程').click();
  await field('行程名稱').fill('台南火車站');await field('地點').fill('前站');
  await btn('加入行程').click();await done();await p.waitForSelector('.tr-stop');
  const d=await db(({t})=>t.from);
  await btn('批量安排').click();await field('行程草稿').fill([
    d+',09:00,10:00,台南火車站',d+',09:15,10:30,時段重疊',d+',12:00,12:40,安平老街',d+',25:00,14:00,錯誤'
  ].join('\n'));
  await btn('本機解析').click();
  await btn('加入行程（1）').click();await done();assert.equal(await db(({t})=>t.stops.length),2);
  await btn('加入日程').click();await btn('加入日程（2）').click();await done();
  assert.deepEqual(await db(({t,D,S})=>[S.all('event').length,D.eventRows(t).filter(x=>x.available).length]),[2,0]);
  const [ics]=await Promise.all([p.waitForEvent('download'),btn('日曆 ICS').click()]);
  assert.equal((await readFile(await ics.path(),'utf8')).match(/BEGIN:VEVENT/g).length,2);
  await btn('行李').click();await btn('新增行李').click();await field('行李清單').fill('衣服 × 3、票卡');
  await btn('加入行李').click();await done();await p.getByRole('checkbox',{name:'衣服'}).click();
  assert.deepEqual(await db(({t,A})=>[t.pack[0].done,t.pack[0].qty,A.run('trip_packing',{id:t.id,pending:true},{}).data[0].title]),[true,3,'票卡']);
  await btn('票券').click();await btn('加入票券').click();
  const f=p.waitForEvent('filechooser');await btn('選擇檔案').click();await(await f).setFiles({name:'車票.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n%%EOF')});
  await btn('儲存',p.locator('.lv-form')).click();await done();await p.getByText('車票',{exact:true}).waitFor();
  assert.deepEqual(await db(({D,t,R})=>{const v=D.voucherList(t)[0];return [v.title,R.canLeave(v),R.canShareWithAI(v,new Set(['plan','money','know']))];}),['車票',false,false]);
  await btn('旅費').click();await btn('設定旅行帳本').click();await field('旅費預算').fill('7500');await btn('建立並連結').click();
  await done();await btn('記下旅費').waitFor();
  const r=await db(async({S})=>{
    const L=await import('/chizu/modules/ledger/data.mjs'),b=S.all('lbook')[0];
    const e=L.save({type:'out',title:'火車票',amount:345,bookId:b.id,date:new Date().toISOString().slice(0,10),currency:'TWD',category:'move'});
    return [b.title,b.budget,L.pick({book:b.id}).length,e.bookId===b.id];
  });
  assert.deepEqual(r,['台南週末 · 旅行帳本',7500,1,true]);
  await p.getByText('火車票',{exact:true}).waitFor();
  assert.match(await p.locator('.lv-stat').innerText(),/7,155/);
  await db(async()=>{(await import('/chizu/core/settings.mjs')).settings.set('ledger.veil',true);});
  assert.doesNotMatch(await p.locator('.lv-body').innerText(),/345|7,155/);
  const edge=await overflow(p);assert.equal(edge.length,0);
  await p.reload();await p.waitForSelector('.lv-stat');
  assert.deepEqual(await db(({S,t})=>[S.all('lbook').length,t.stops.length,S.all('event').length,t.pack.length,S.all('voucher').length]),[1,2,2,2,1]);
  const blocked=await db(async({T})=>{
    const {timetable}=await import('/chizu/modules/calendar/timetable.mjs');
    try{timetable('',T.today(),T.addDays(T.today(),400));return false;}catch{return true;}
  });
  assert.equal(blocked,true);assert.deepEqual(p.errors,[]);
  console.log('✓ 旅程草稿、日程去重、行李、票券、旅行帳本和金額遮蔽');
});

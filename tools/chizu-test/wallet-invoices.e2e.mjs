import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',fixedTime:'2026-12-27T12:00:00+08:00'});
  p.setDefaultTimeout(35000);
  await p.waitForSelector('.le-wallet');
  const batch=p.locator('.le-bat'),btn=name=>batch.getByRole('button',{name,exact:true});
  const page=batch.getByLabel('跳至帳單範圍').first();
  const add=(i,date='1151220',state='開立')=>'M|手機條碼|/ABC1234|'+date+'|12345678|文具中心|AB'+String(i).padStart(8,'0')+'|10|'+state+'|';
  const file=[...Array.from({length:301},(_,i)=>add(i)),add(301,'1151229'),add(302,'1151229','已作廢'),
    add(1),add(303,'1150230')].join('\r\n');
  async function receive(){
    await p.evaluate(async()=>{(await import('/chizu/modules/ledger/capture.mjs')).importInvoices();});
    const event=p.waitForEvent('filechooser');
    await p.locator('.le-inv').getByRole('button',{name:'選檔案'}).click();
    await (await event).setFiles({name:'電子發票.csv',mimeType:'text/csv',buffer:Buffer.from(file)});
    await batch.waitFor();
  }
  await receive();
  const info=batch.locator('.le-batch-choices small');
  assert.match(await batch.innerText(),/作廢 1 · 無效發票 1 · 檔內重複 1/);
  assert.equal(await info.innerText(),'已選 302 / 302 筆');
  assert.equal(await batch.locator('li').count(),20);
  assert.match(await batch.locator('.le-invoice-code').first().innerText(),/AB00000301/);
  assert.match(await batch.innerText(),/1 筆未到期/);
  assert.equal(await batch.locator('button[type=submit]').count(),0);
  assert.deepEqual(await overflow(p),[]);
  await page.selectOption('15');
  const last=batch.getByLabel('第 302 筆名稱',{exact:true});
  await last.fill('資料夾');
  assert.equal(await batch.locator('li').count(),2);
  await page.selectOption('0');
  await btn('取消全選').click();
  assert.equal(await info.innerText(),'已選 0 / 302 筆');
  await btn('選取未重複的交易').click();
  await btn('略過未來的交易').click();
  assert.equal(await info.innerText(),'已選 301 / 302 筆');
  await page.selectOption('15');
  assert.equal(await last.inputValue(),'資料夾');
  await btn('記下 301 筆').click();
  await batch.waitFor({state:'detached'});
  const data=()=>p.evaluate(async()=>{
    const [I,L]=await Promise.all(['io','data'].map(k=>import('/chizu/modules/ledger/'+k+'.mjs')));
    const rows=L.pick({});
    return [rows.length,L.total(rows).out,rows.find(e=>e.invoice==='AB00000300')?.title,
      I.batches().map(b=>[b.count,b.waiting,b.remove.length])];
  });
  assert.deepEqual(await data(),[301,3010,'資料夾',[[301,0,301]]]);
  await receive();
  assert.match(await batch.innerText(),/疑似重複 301 筆/);
  assert.equal(await info.innerText(),'已選 1 / 302 筆');
  await btn('存到待確認').click();
  await batch.waitFor({state:'detached'});
  const undone=await p.evaluate(async()=>{
    const [I,R]=await Promise.all(['io','review-data'].map(k=>import('/chizu/modules/ledger/'+k+'.mjs')));
    const dates=R.pending().map(r=>[r.date,r.invoice,r.origin]);
    const ids=I.batches().sort((a,b)=>a.count-b.count).map(b=>b.id);
    return [dates,ids.map(id=>I.undoBatch(id)),R.pending().length,I.batches().length];
  });
  assert.deepEqual(undone,[[['2026-12-29','AB00000301','invoice']],[1,301],0,0]);
  assert.equal((await data())[0],0);
});

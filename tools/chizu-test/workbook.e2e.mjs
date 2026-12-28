// 工作表選單、隱私切換、交易和模型用量都用隔離的本機測試帳本。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {Book,toXLSX} from '../../chizu/calc/sheet.mjs';

const heading={A1:'交易日期',B1:'名稱',C1:'金額',D1:'交易編號',E1:'收支'};
const sample=new Book({sheets:[
  {name:'使用說明',cells:{A1:'先選工作表'}},
  {name:'十一月',cells:{...heading,A4:'待查',B4:'車站',C4:50,A7:'2026-11-09',B7:'書店',C7:600,D7:'0054',E7:'支出'}},
  {name:'私人明細',hidden:true,cells:{...heading,A2:'2026-12-09',B2:'不公開',C2:300}},
  {name:'十二月',cells:{...heading,F1:'隱藏的備註',A2:'2026-12-16',B2:'博物館門票',C2:150,D2:'00378',E2:'支出',F2:'不公開',
    A3:'2026-12-21',B3:'不公開',C3:500}},
  {name:'專案用量',cells:{A1:'日期',B1:'模型',C1:'輸入 Token',D1:'費用',A2:'2026-12-13',B2:'小模型',C2:200,D2:15}},
  {name:'不同欄位',cells:{...heading,B1:'交易日期',A1:'名稱',A2:'火車票',B2:'2026-12-25',C2:200}},
  {name:'備份 1234567812345678',cells:{A1:'不自動選取'}}
]},{now:'2026-12-27T08:00:00+08:00'});
sample.sheets[3].hide('3:3').hide('F:F');
const file={name:'交易明細.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(toXLSX(sample))};

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',fixedTime:'2026-12-27T10:00:00+08:00'});
  p.setDefaultTimeout(60000);
  const pick=p.locator('.le-workbook'),preview=p.locator('.le-imp'),usage=p.locator('.le-usage');
  const b=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  const page=name=>pick.getByRole('button',{name:new RegExp(name)});
  const fill=async entry=>{
    const [chooser]=await Promise.all([p.waitForEvent('filechooser'),entry.click()]);
    await chooser.setFiles(file);
    await pick.waitFor();
    assert.doesNotMatch(await pick.innerText(),/私人明細|不公開|1234567812345678/);
    assert.equal(await pick.locator('.le-workbook-pages button').count(),6);
  };
  const setting=(name,value)=>p.evaluate(async({name,value})=>(await import('/chizu/core/settings.mjs')).settings.set(name,value),{name,value});
  const counts=()=>p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs'),{blobs}=await import('/chizu/core/blobs.mjs');
    return [store.all('expense').map(e=>[e.title,e.date,e.amount,e.reference]),store.all('moneydraft').length,(await blobs.keys()).length];
  });
  const blank=[[],0,0],home=b('匯入帳單');
  await home.waitFor();
  await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    const {settings}=await import('/chizu/core/settings.mjs');
    const account=L.saveAcc(null,{title:'零錢',type:'cash',now:1000});
    settings.set('ledger.account',account.id);
  });
  await fill(home);
  assert.equal(await b('預覽帳單',pick).isDisabled(),true);
  await page('使用說明').click();
  await pick.getByRole('alert').waitFor();
  assert.equal(await b('預覽帳單',pick).isDisabled(),true);
  await page('十二月').click();
  await pick.getByText('1 筆待預覽',{exact:true}).waitFor();
  assert.doesNotMatch(await pick.innerText(),/隱藏的備註/);
  assert.deepEqual(await overflow(p),[]);
  await b('取消',pick).click();
  await pick.waitFor({state:'detached'});
  assert.deepEqual(await counts(),blank);
  await fill(home);
  await page('十一月').click();
  await setting('ledger.veil',true);
  await pick.waitFor({state:'detached'});
  assert.equal(await preview.count(),0);
  await setting('ledger.veil',false);
  assert.deepEqual(await counts(),blank);
  await fill(home);
  await page('十一月').click();
  await page('十二月').click();
  await b('預覽帳單',pick).click();
  await preview.waitFor();
  assert.match(await preview.innerText(),/博物館門票/);
  assert.match(await preview.innerText(),/十二月 第 2 列/);
  assert.doesNotMatch(await preview.innerText(),/不公開|私人明細|書店|隱藏的備註/);
  assert.deepEqual(await counts(),blank);
  await b('放進 1 筆',preview).click();
  await preview.waitFor({state:'detached'});
  const saved=[[['博物館門票','2026-12-16',150,'00378']],0,0];
  assert.deepEqual(await counts(),saved);
  console.log('✓ 空白頁、取消、隱藏金額、切換月份及指定工作表確認入帳');
  await fill(home);
  await pick.getByRole('tab',{name:'合併多張',exact:true}).click();
  await page('十二月').click();
  await page('不同欄位').click();
  await pick.getByRole('alert').filter({hasText:'順序不同'}).waitFor();
  assert.equal(await b('預覽帳單',pick).isDisabled(),true);
  await page('不同欄位').click();
  await page('十一月').click();
  await pick.getByText('2 張 · 3 筆待預覽',{exact:true}).waitFor();
  assert.deepEqual(await overflow(p),[]);
  await b('預覽帳單',pick).click();
  await preview.getByText('2 筆可預覽 · 疑似重複 1 筆',{exact:true}).waitFor();
  const skipped=preview.getByText('略過 1 列',{exact:true});
  await skipped.click();
  assert.match(await preview.innerText(),/十一月 第 4 列 · 無法判讀日期/);
  assert.deepEqual(await preview.locator('.le-excel-source').allTextContents(),['十一月 第 7 列','十二月 第 2 列']);
  assert.deepEqual(await overflow(p),[]);
  await skipped.click();
  assert.deepEqual(await counts(),saved);
  await b('放進 1 筆',preview).click();
  await preview.waitFor({state:'detached'});
  const after=await counts();
  assert.deepEqual(after[0].map(r=>r[0]).sort(),['博物館門票','書店'].sort());
  assert.doesNotMatch(await p.evaluate(async()=>JSON.stringify((await import('/chizu/core/store.mjs')).store.all('expense'))),/十一月|十二月|excelSource|交易明細\.xlsx/);
  console.log('✓ 多選欄位順序檢查、已入帳的一筆預設排除');
  await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    const {startBook}=await import('/chizu/modules/ledger/project-book.mjs');
    const id=store.create('project',{title:'小金庫設計'}).id;
    startBook(id);location.hash='#/ledger/costs?id='+id;
  });
  await b('匯入模型用量').click();
  await fill(b('選擇檔案',usage));
  await page('十一月').click();
  await pick.getByRole('alert').waitFor();
  await page('專案用量').click();
  await pick.getByText('用量 1 筆',{exact:true}).waitFor();
  await b('預覽用量',pick).click();
  await usage.locator('.le-usage-total').waitFor();
  assert.match(await usage.innerText(),/小模型/);
  assert.deepEqual(await overflow(p),[]);
  await b('取消',usage).click();
  await usage.waitFor({state:'detached'});
  assert.deepEqual(await counts(),after);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 專案用量工作表可獨立預覽及取消');
});

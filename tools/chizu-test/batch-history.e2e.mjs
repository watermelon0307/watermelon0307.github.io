import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/money.html#/ledger',fixedTime:'2026-12-27T10:00:00+08:00'});
  p.setDefaultTimeout(60000);
  await p.waitForSelector('.le-wallet');
  const state=()=>p.evaluate(async()=>{
    const [I,L]=await Promise.all(['io','data'].map(k=>import('/chizu/modules/ledger/'+k+'.mjs')));
    return [I.batches().map(b=>[b.count,b.waiting,b.remove.length]),...window.checkIds.map(id=>L.balance(L.accOf(id)))];
  });
  await p.evaluate(async()=>{
    const [L,R,I]=await Promise.all(['data','review-data','io'].map(k=>import('/chizu/modules/ledger/'+k+'.mjs')));
    const a=L.saveAcc(null,{title:'現金',type:'cash',now:900}),b=L.saveAcc(null,{title:'儲值',type:'epay',now:20});
    window.checkIds=[a.id,b.id];
    const [x]=R.enqueue([{type:'move',date:'2026-12-24',title:'交通卡儲值',account:a.id,to:b.id,currency:L.base(),amount:250,moveFee:15}],'file');
    R.post([x.id],{allowReview:true});
    I.historySheet();
  });
  const history=p.locator('.le-batch-list'),details=p.locator('.le-batch-details');
  const b=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  await history.waitFor();
  assert.deepEqual(await state(),[[[2,0,2]],635,270]);
  assert.match(await history.innerText(),/核對入帳/);
  await history.locator('.le-batch-more').click();
  assert.match(await details.innerText(),/轉帳手續費/);
  assert.match(await details.innerText(),/交通卡儲值/);
  assert.deepEqual(await overflow(p),[]);
  await b('撤回 2 筆',history).click();
  const preview=p.locator('.le-undo-preview');
  assert.match(await preview.innerText(),/交通卡儲值/);
  assert.match(await preview.innerText(),/轉帳手續費/);
  await b('撤銷匯入').click();
  await history.getByText('沒有可撤銷的匯入紀錄',{exact:true}).waitFor();
  assert.deepEqual(await state(),[[],900,20]);

  await p.evaluate(async()=>{
    const I=await import('/chizu/modules/ledger/io.mjs');
    const {store}=await import('/chizu/core/store.mjs');
    const rows=Array.from({length:32},(_,i)=>({title:'車票 '+i,type:'out',date:'2026-12-20',
      amount:10,currency:'TWD',account:window.checkIds[0],category:'trip'}));
    I.saveBatch(rows);
    const first=store.all('expense').find(e=>e.title==='車票 0');
    store.update(first.id,{title:'修改過的車票'});
  });
  await b('撤回 31 筆',history).waitFor();
  await history.locator('.le-batch-more').click();
  await details.locator('div > div').last().scrollIntoViewIfNeeded();
  await details.getByText('保留 · 匯入後已修改').waitFor();
  await b('撤回 31 筆',history).click();
  await b('撤銷匯入').waitFor();
  assert.equal(await preview.locator('b').count(),3);
  assert.match(await preview.innerText(),/還有 28 筆/);
  assert.doesNotMatch(await preview.innerText(),/修改過的車票/);
  const veil=v=>p.evaluate(async hidden=>{
    (await import('/chizu/core/settings.mjs')).settings.set('ledger.veil',hidden);
  },v);
  await veil(true);
  await preview.waitFor({state:'hidden'});
  await veil(false);
  await preview.waitFor();
  await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    const e=store.all('expense').find(e=>e.title==='車票 1');
    store.update(e.id,{note:'其他分頁已編輯'});
  });
  await b('撤銷匯入').click();
  await p.getByText('帳單有變動，請重新核對撤回明細。').first().waitFor();
  assert.deepEqual(await state(),[[[32,0,30]],580,20]);
  await b('撤回 30 筆',history).click();
  await b('撤銷匯入').click();
  await b('撤回 0 筆',history).waitFor();
  assert.deepEqual(await state(),[[[2,0,0]],880,20]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 撤回轉帳與手續費、已修改的保留、跨頁面異動須重新核對');
});

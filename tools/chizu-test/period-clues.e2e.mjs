import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/match',size:'phone',fixedTime:'2026-12-27T12:00:00+08:00'});
  p.setDefaultTimeout(30000);
  const btn=name=>p.getByRole('button',{name,exact:true}).last();
  const box=name=>p.getByRole('textbox',{name,exact:true}).last();
  const db=fn=>p.evaluate(`Promise.all(['modules/ledger/data','core/store','core/settings','modules/ledger/review-data'].map(k=>import('/chizu/'+k+'.mjs'))).then(([L,{store:S},{settings:G},D])=>(${fn})(L,S,G,D))`);
  await p.waitForSelector('.le');
  const before=await db((L,S,G,D)=>{
    G.set('ledger.currency','CNY');
    const a=L.saveAcc(null,{type:'bank',title:'日常儲蓄',now:1000});
    const b=L.saveAcc(null,{type:'cash',title:'其他帳戶',now:500});
    const main={type:'out',title:'素材檔案',category:'study',amount:400,account:a.id,shop:'畫筆工作室',date:'2026-12-09',currency:'CNY'};
    L.save(main);
    const payment=title=>L.save({type:'in',category:'pay',title,amount:20,account:a.id,currency:'CNY',date:'2026-12-05'});
    payment('獎金');
    S.update(payment('已確認款項').id,{checked:{[a.id]:'2026-12-11'}});
    const row=(title,amount,date,account=a.id)=>({title,type:'out',amount,date,category:'food',currency:'CNY',account});
    D.enqueue([{...main,amount:420},row('咖啡',8,'2026-12-24'),row('餅乾',12,'2026-12-24'),
      row('還未到期',20,'2026-12-28'),row('其他期間',20,'2026-11-30'),row('別的帳戶',20,'2026-12-12',b.id)],'bank');
    return [S.all('expense').length,D.pending().length,L.balance(a)];
  });
  assert.deepEqual(before,[3,6,640]);
  await btn('期間對帳').click();
  await box('對帳單期末').fill('620');
  await btn('找差額線索').click();
  const clues=p.locator('.le-gap-clues');
  await clues.getByText('咖啡',{exact:true}).waitFor();
  const text=await clues.innerText();
  for(const label of ['假設期初相符','素材檔案','可能的手續費','餅乾','兩筆合計相符','獎金'])assert.ok(text.includes(label),label);
  assert.doesNotMatch(text,/已確認款項|還未到期|別的帳戶|其他期間/);
  assert.deepEqual(await overflow(p),[]);
  await box('對帳單期初').fill('980');
  await p.locator('.le-period-result').getByText('期間異動相符，差額來自期初。').waitFor();
  assert.equal(await clues.count(),0);
  await box('對帳單期初').fill('1000');
  await btn('找差額線索').click();
  await clues.getByText('咖啡',{exact:true}).waitFor();
  await db((L,S,G,D)=>{S.update(D.pending().find(e=>e.title==='咖啡').id,{amount:10});});
  await clues.getByText('咖啡',{exact:true}).waitFor({state:'hidden'});
  assert.doesNotMatch(await clues.innerText(),/餅乾|咖啡/);
  assert.deepEqual(await db((L,S,G,D)=>[S.all('expense').length,D.pending().length,L.balance(L.accounts()[0])]),before);
  await db((L,S,G)=>G.set('ledger.veil',true));
  await clues.waitFor({state:'hidden'});
  await p.getByText('帳戶或隱私設定已變動，請重新開啟。').waitFor();
  assert.equal(await p.locator('.le-period').count(),0);
  // 眼睛隱藏的是金額。對帳頁底下仍有交易名稱，但面板內的差額、交易及所有草稿線索都必須清空。
  assert.doesNotMatch((await p.locator('[role="dialog"]').allTextContents()).join(' '),/素材檔案|獎金|可能的手續費|620|1000/);
  const body=await p.locator('body').innerText();
  assert.match(body,/¥••••/);
  assert.doesNotMatch(body,/咖啡|餅乾|可能的手續費|¥\s*\d|620|640|1000/);
});

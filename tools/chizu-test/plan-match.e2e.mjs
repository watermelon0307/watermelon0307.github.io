// 固定收支與待確認用同一筆、兩個來源一起復原。相近但不同的帳戶不合併。
import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/review',size:'phone',fixedTime:'2026-12-27T13:20:00+08:00'});
  p.setDefaultTimeout(30000);
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).last();
  const due=p.locator('.le-plan-review');
  await p.locator('.le-review').waitFor();
  const ids=await p.evaluate(async()=>{
    const [L,D]=await Promise.all(['data','review-data'].map(n=>import('/chizu/modules/ledger/'+n+'.mjs')));
    const a=L.saveAcc(null,{type:'cash',title:'日常現金',now:2000});
    const other=L.saveAcc(null,{type:'cash',title:'其他帳戶',now:3000});
    const entry={type:'out',currency:'TWD',date:'2026-12-27',category:'move',title:'通勤月票',account:a.id,amount:650};
    const s=L.saveSub(null,{...entry,start:entry.date,as:'fixed',auto:true,every:{unit:'month',n:1}});
    const [draft]=D.enqueue([entry,{...entry,title:'晚餐',amount:120},{...entry,title:'交通票',amount:48}],'bank');
    const older=L.save({...entry,account:other.id});
    return {account:a.id,plan:s.id,draft:draft.id,old:older.id,n:L.runAuto()};
  });
  assert.equal(ids.n,0);
  const state=()=>p.evaluate(async({plan,account})=>{
    const [L,D,{store:S}]=await Promise.all(['modules/ledger/data','modules/ledger/review-data','core/store'].map(n=>import('/chizu/'+n+'.mjs')));
    const s=S.peek(plan);
    return [L.chargesOf(plan).length,L.balance(S.peek(account)),s.next,D.pending().length,s.autoBlocked];
  },ids);
  const before=[0,2000,'2026-12-27',3,true],after=[1,1350,'2027-01-27',2,false];
  assert.deepEqual(await state(),before);
  await btn('批次確認 2 筆').waitFor();
  await btn('核對固定收支').waitFor();
  // 批次確認開始後才加入的同額安排，也要攔下來。沒有先寫入其他兩筆。
  await btn('批次確認 2 筆').click();
  const add=async(title,amount)=>p.evaluate(async({title,amount,account})=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    L.saveSub(null,{title,amount,category:'move',account,currency:'TWD',type:'out',as:'fixed',
      start:'2026-12-27',every:{unit:'month',n:1}});
  },{title,amount,account:ids.account});
  const undo=()=>p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.undo());
  await add('晚餐',120);
  await btn('批次確認').click();
  await p.getByText('可能是同一筆到期收支',{exact:true}).last().waitFor();
  assert.deepEqual(await state(),before);
  await undo();await btn('批次確認 2 筆').waitFor();
  await add('通勤月票',650);
  const uncertain=p.locator('.le-check-row').filter({hasText:'有多筆相符的收支'});
  await uncertain.waitFor();
  assert.equal(await btn('核對固定收支').count(),0);
  await btn('確認入帳',uncertain).click();await btn('確認新增交易').waitFor();await btn('取消').click();
  await undo();await btn('核對固定收支').waitFor();
  assert.deepEqual(await state(),before);
  const search=p.getByPlaceholder('搜尋商家、名稱、日期').last();
  await search.fill('晚餐');await due.waitFor({state:'hidden'});
  assert.equal(await p.locator('.le-check-row').count(),1);
  await search.fill('');await due.waitFor();
  await btn('帳單來源').click();await p.getByText('到期安排',{exact:true}).last().click();
  await p.locator('.le-check-row').first().waitFor({state:'hidden'});
  assert.match(await due.innerText(),/通勤月票/);
  await btn('帳單來源').click();await p.getByText('全部來源',{exact:true}).last().click();
  await btn('核對',due).click();
  await btn('確認記帳',p.locator('.le-pay-form')).click();
  await btn('另外記一筆').waitFor();
  await btn('取消').click();
  await p.locator('.le-pay-form').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('.le-pay-form').waitFor({state:'detached'});
  assert.deepEqual(await state(),before);
  await btn('核對固定收支').click();await btn('取消').click();
  assert.deepEqual(await state(),before);
  await btn('核對固定收支').click();await btn('配對並入帳').waitFor();
  await p.evaluate(async id=>(await import('/chizu/core/store.mjs')).store.update(id,{note:'另一分頁修改'}),ids.draft);
  await btn('配對並入帳').click();
  await p.getByText('內容已變更，請重新檢查。',{exact:true}).first().waitFor();
  assert.deepEqual(await state(),before);
  await btn('核對固定收支').click();await btn('配對並入帳').click();
  await due.waitFor({state:'hidden'});
  assert.deepEqual(await state(),after);assert.deepEqual(await overflow(p),[]);
  await p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.undo());
  await due.waitFor();assert.deepEqual(await state(),before);
  await p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.redo());
  assert.deepEqual(await state(),after);
  await p.reload();await p.locator('.le-review').waitFor();assert.deepEqual(await state(),after);
  assert.deepEqual(p.errors,[]);
  console.log('同筆草稿暫緩自動入帳、篩選、取消、另一頁變更、合併、復原和重新載入均通過');
});

// 對帳中的數字、欄位提示和原始金額都要跟隨遮罩。相同總額但不同筆的紀錄也不能沿用之前的勾選。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/money.html#/ledger/accounts'});
  p.setDefaultTimeout(30000);
  await p.waitForSelector('.le-bottom');
  await p.evaluate(async()=>{
    const [L,A,{settings},{store}]=await Promise.all(['modules/ledger/data','modules/ledger/accounts','core/settings','core/store']
      .map(x=>import('/chizu/'+x+'.mjs')));
    settings.set('ledger.currency','CNY');
    const a=L.saveAcc(null,{title:'零錢',type:'cash',currency:'CNY',now:1275});
    const e=L.save({type:'out',currency:'CNY',amount:125,title:'車票',account:a.id});
    Object.assign(window,{L,A,settings,S:store,aid:a.id,eid:e.id});
    A.openCheck(a.id);
  });
  const form=p.locator('.cz-sheet .le-form'),sheet=p.locator('.cz-sheet').last();
  const field=form.getByRole('textbox',{name:'實際有多少',exact:true});
  const snapshot=()=>p.evaluate(()=>{
    const a=L.accOf(aid),sum=L.total(L.pick());
    return [L.balance(a),a.checks?.length||0,sum.in,sum.out,L.pick({account:aid}).length];
  });
  const start=[1150,0,0,125,1];
  assert.equal(await field.getAttribute('placeholder'),'1150');
  await field.fill('1e3');
  await form.getByRole('alert').waitFor();
  assert.ok(await form.locator('[type=submit]').isDisabled());
  await field.fill('1,300 - 100');
  await form.getByText('實際多出',{exact:true}).waitFor();
  assert.match(await form.locator('.is-gap dd').innerText(),/¥50$/);
  assert.deepEqual(await overflow(p),[]);
  await p.evaluate(()=>S.update(eid,{title:'車票更名'}));
  await sheet.getByText('帳戶或交易已變動，請重新對帳。',{exact:true}).waitFor();
  assert.deepEqual(await snapshot(),start);
  const esc=async()=>{
    await p.keyboard.press('Escape');await p.locator('.cz-sheet').waitFor({state:'detached'});
  };
  await esc();
  const check=async()=>{await p.evaluate(()=>{A.openCheck(aid);});await sheet.waitFor();};
  await check();
  await field.fill('1290');
  await p.evaluate(()=>settings.set('ledger.veil',true));
  await sheet.getByText('請先顯示帳戶餘額，再對帳。',{exact:true}).waitFor();
  assert.equal(await sheet.locator('input').count(),0);
  assert.doesNotMatch(await sheet.innerText(),/1,?150|1,?290|125/);
  await esc();
  await p.evaluate(()=>{settings.set('ledger.veil',false);S.update(aid,{hide:true});});
  await check();await sheet.getByText('請先顯示帳戶餘額，再對帳。',{exact:true}).waitFor();
  await esc();
  await p.evaluate(()=>{A.openAccount(aid);});
  await form.waitFor();
  assert.equal(await form.getByLabel('現在有多少',{exact:true}).count(),0);
  assert.doesNotMatch(await form.innerText(),/1,?150/);
  await esc();
  await p.evaluate(()=>S.update(aid,{hide:false}));
  await check();
  await field.fill('1,300 - 100');
  await form.getByText('補一筆調整',{exact:true}).click();
  await form.waitFor({state:'detached'});
  assert.deepEqual(await snapshot(),[1200,1,0,125,2]);
  await p.evaluate(()=>{A.openAccount(aid);});
  const now=form.getByRole('textbox',{name:'現在有多少',exact:true});
  await now.fill('1,500 - 320');
  await form.locator('[type=submit]').click();
  await form.waitFor({state:'detached'});
  // 對帳頁、帳戶編輯頁各留下一次校正，支出仍然只有原始的 125。
  assert.deepEqual(await snapshot(),[1180,2,0,125,3]);
  assert.deepEqual(await p.evaluate(()=>L.accOf(aid).checks.map(c=>[c.real,c.diff])),[[1200,50],[1180,-20]]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 盤點算式、無效輸入、餘額遮罩、交易改動拒絕舊確認、餘額校正不影響收支');
});

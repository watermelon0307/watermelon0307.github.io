import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small'});
  p.setDefaultTimeout(18000);
  await p.waitForSelector('.le-wallet');
  const data=await p.evaluate(async()=>{
    const [L,R,U]=await Promise.all(['modules/ledger/data','modules/ledger/read','modules/ledger/tools'].map(n=>import('/chizu/'+n+'.mjs')));
    const a=L.saveAcc(null,{title:'現金',type:'cash',now:1000});
    const original=L.save({title:'筆記本',type:'out',category:'shop',amount:100,account:a.id});
    const pending=['等待退款 200 元','已申請退費 60 元','退款申請 120 元','還沒收到退款 80 元','待付款 45 元','付款失敗 36 元','支付已取消 890元'];
    return {id:original.id,pending:pending.flatMap(t=>R.readMany(t)),
      proposal:await U.ledgerTools.find(x=>x.name==='create_expense').match('收到退款 45 元')};
  });
  assert.deepEqual(data.pending,[]);
  assert.equal(data.proposal,null);
  const state=async()=>p.evaluate(async()=>{
    const [L,{store:S},D]=await Promise.all(['modules/ledger/data','core/store','modules/ledger/review-data'].map(n=>import('/chizu/'+n+'.mjs')));
    const rows=S.all('expense');
    return {count:rows.length,refund:rows.find(r=>r.refundOf),total:L.total(rows),cash:L.balance(L.accounts()[0]),pending:D.pending()};
  });
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  const enter=async text=>{
    const input=p.getByLabel('記一筆，用一句話');
    await input.fill(text);await input.press('Enter');await p.locator('.le-bat').waitFor();
  };
  await enter('收到退款 45 元');
  const form=p.locator('.le-bat');
  assert.match(await form.innerText(),/退款或轉帳需要核對/);
  assert.equal(await form.locator('[type="submit"]').count(),0);
  assert.equal((await state()).cash,900);
  assert.deepEqual(await overflow(p),[]);
  await btn('存到待確認').click();
  await form.waitFor({state:'detached'});
  assert.equal((await state()).pending[0].refundOf,'external');
  await p.evaluate(()=>location.hash='#/ledger/review');
  const draft=p.locator('.le-check-row').first();
  await btn('編輯',draft).click();await btn('配對原消費').click();
  await p.locator('.cz-menu').getByText(/筆記本/).first().click();
  await btn('儲存草稿').click();
  await draft.getByText('已配對原支出').waitFor();await btn('確認入帳',draft).click();
  await draft.waitFor({state:'detached'});
  const s=await state();
  assert.equal(s.total.in,0);assert.equal(s.total.out,55);assert.equal(s.cash,945);
  assert.equal(s.refund.refundOf,data.id);assert.equal(s.refund.category,'shop');
  await p.evaluate(()=>location.hash='#/ledger');
  await enter('轉帳 500 元');
  assert.match(await form.innerText(),/可能是轉帳/);
  await btn('存到待確認').click();await form.waitFor({state:'detached'});
  assert.equal((await state()).count,2);assert.equal((await state()).pending[0].transferHint,true);
  await enter('買書 30、筆 25');
  await btn('第 1 筆幣別').click();
  await p.locator('.le-currency').getByRole('button',{name:/USD/}).first().click();
  await btn('存到待確認').click();await form.waitFor({state:'detached'});
  assert.equal((await state()).pending.find(e=>e.amount===30).currency,'USD');
  assert.deepEqual(p.errors,[]);
});

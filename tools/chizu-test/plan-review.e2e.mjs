import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'phone',fixedTime:'2026-12-27T13:20:00+08:00'});
  p.setDefaultTimeout(35000);
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  await p.locator('.le-assistant').waitFor();
  const auto=await p.evaluate(async()=>{
    const [L,{store},R]=await Promise.all(['modules/ledger/data','core/store','modules/ledger/tools'].map(x=>import('/chizu/'+x+'.mjs')));
    const old=L.saveAcc(null,{type:'cash',title:'舊錢包',now:1250});
    const active=L.saveAcc(null,{type:'cash',title:'隨身現金',now:1000});
    const add=(title,options)=>L.saveSub(null,{title,amount:40,account:active.id,auto:true,type:'out',as:'fixed',start:'2026-12-27',every:{unit:'month',n:1},...options});
    const hold=add('雲端空間',{account:old.id,every:{unit:'day',n:2}});
    L.saveAcc(old.id,{closed:true});
    const recent=add('通勤月票',{});
    add('影印',{end:'2026-12-27',amount:250,auto:false});
    const r=L.runAuto(),twice=L.runAuto();
    const held=store.peek(hold.id),expected=store.peek(recent.id);
    const today=L.waitingPlans().map(x=>x.title).sort();
    const tool=R.ledgerTools.find(t=>t.name==='add_recurring');
    return {r,twice,today,until:expected.next,status:[held.next,held.auto,held.autoBlocked],
      inTwo:L.after(held,held.next),months:L.recurring(L.subs()).year,
      daily:(await tool.match('每天通勤費50元'))?.args.unit,active:active.id,hold:hold.id};
  });
  assert.equal(auto.r,1);assert.equal(auto.twice,0);
  assert.deepEqual(auto.today,['雲端空間','影印'].sort());
  assert.deepEqual(auto.status,['2026-12-27',false,true]);
  assert.equal(auto.until,'2027-01-27');assert.equal(auto.inTwo,'2026-12-29');
  assert.equal(auto.months,480+365*20);
  assert.equal(auto.daily,'day');
  await btn('有 2 筆帳單等待確認').click();
  const due=p.locator('.le-plan-review'),pay=p.locator('.le-pay-form');
  await due.waitFor();
  assert.match(await due.innerText(),/已改為手動核對/);
  await btn('核對',due.locator('.le-due > div').filter({hasText:'雲端空間'})).click();
  await pay.getByRole('alert').waitFor();
  assert.equal(await btn('確認記帳',pay).isDisabled(),true);
  await btn('付款帳戶',pay).click();
  await p.getByText('隨身現金 · TWD',{exact:true}).last().click();
  const keep=pay.getByRole('checkbox',{name:'後續也套用這項帳戶設定'});
  await keep.waitFor();
  assert.equal(await keep.isChecked(),false);
  await keep.click();
  await pay.getByLabel('實付金額',{exact:true}).fill('39');
  await btn('確認記帳',pay).click();await pay.waitFor({state:'detached'});
  const account=await p.evaluate(async({active,hold})=>{
    const [L,{store}]=await Promise.all(['modules/ledger/data','core/store'].map(x=>import('/chizu/'+x+'.mjs')));
    const item=store.peek(hold);
    return [item.account===active,item.next,item.auto,item.autoBlocked,L.balance(store.peek(active)),L.waitingPlans().length,L.chargesOf(hold).length];
  },auto);
  assert.deepEqual(account,[true,'2026-12-29',false,false,921,1,1]);
  assert.deepEqual(await overflow(p),[]);
  await btn('核對',due).click();await btn('跳過這次',pay).click();
  await btn('跳過本期').click();
  await p.getByText('沒有待確認的帳單',{exact:true}).first().waitFor();
  assert.deepEqual(p.errors,[]);
  console.log('單次安排不納入月均、每日週期、封存帳戶停記、其餘補登、核對及選擇是否套用新帳戶通過');
});

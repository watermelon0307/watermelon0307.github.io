import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger/books',size:'small'});
  p.setDefaultTimeout(40000);
  const btn=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  await btn('匯入別人給的').waitFor();
  const id=await p.evaluate(async()=>{
    const [{store},L]=await Promise.all(['core/store','modules/ledger/data'].map(x=>import('/chizu/'+x+'.mjs')));
    const b=store.create('lbook',{title:'共同海邊旅行',currency:'TWD',budget:8000,cycle:'month',members:[{id:'a',name:'小希'},{id:'b',name:'小米'}],me:'a'});
    const a=L.saveAcc(null,{title:'私人旅行卡',type:'bank',now:1900,bank:{last4:'9786'}});
    L.save({bookId:b.id,account:a.id,receipt:'blob_'+'A'.repeat(26),title:'車票',type:'out',payer:'a',split:{mode:'even',parts:{a:1,b:1}},amount:630});
    location.hash='#/ledger/book/'+b.id;
    return b.id;
  });
  await btn('新增願望').click();
  await p.getByRole('textbox',{name:'願望名稱'}).fill('旅行基金');
  await p.getByRole('textbox',{name:'目標金額'}).fill('3000');
  await btn('建立',p.getByRole('dialog')).click();
  await btn('登記存入').click();
  await p.getByRole('textbox',{name:'存入金額'}).fill('300');
  await btn('確認登記').click();
  await p.locator('.le-wishes progress').first().waitFor();
  assert.match(await p.locator('.le-wishes').innerText(),/10%/);
  assert.deepEqual(await overflow(p),[]);
  const r=await p.evaluate(async id=>{
    const [{store},L,F,W,H]=await Promise.all(['core/store','modules/ledger/data','modules/ledger/book-exchange',
      'modules/ledger/shared-goals','modules/ledger/audit-data'].map(x=>import('/chizu/'+x+'.mjs')));
    const original=store.peek(id),ownerCopy=F.packBook(id,'edit','b');
    const bob={...original,owner:'a',role:'edit',me:'b'};
    const wishes=W.changeGoals(bob,bob.wishes[0].id,{mode:'deposit',amount:450});
    const incoming={...structuredClone(ownerCopy),sender:'b',recipient:'a',from:'小米'};
    incoming.book.wishes=wishes;
    incoming.book.budget=10000;
    const x=F.cleanBook(incoming),preview=F.exchangePlan(x,'a');
    const didNotSave=original===store.peek(id);
    const accepted=F.mergeBook(x,'a',preview.signature);
    const another=F.mergeBook(x,'a');
    const denied=[];
    const deny=fn=>{try{fn();denied.push(false);}catch{denied.push(true);}};
    deny(()=>F.mergeBook(x,'a',preview.signature));
    deny(()=>F.mergeBook(x,'b'));
    const foreign=structuredClone(incoming);
    foreign.list.push({...foreign.list[0],id:'expense_other',type:'in',refundOf:'expense_anywhere'});
    deny(()=>F.mergeBook(F.cleanBook(foreign),'a'));
    const overshoot=structuredClone(incoming);
    overshoot.list.push({...overshoot.list[0],id:'expense_other',amount:800,type:'in',refundOf:overshoot.list[0].id});
    deny(()=>F.mergeBook(F.cleanBook(overshoot),'a'));
    await H.pendingHistory();
    const audit=H.history.value.some(r=>r.by==='file'&&r.scope===id&&r.member==='b');
    const c=store.peek(id);
    return {didNotSave,accepted,another,denied,audit,role:W.localRole(c),cash:L.balance(L.accounts()[0]),budget:c.budget,
      pct:W.progressOf(c.wishes[0],'TWD').pct,outbound:JSON.stringify(ownerCopy),incoming};
  },id);
  assert.ok(r.didNotSave);assert.equal(r.accepted.goals,1);assert.equal(r.another.goals,0);
  assert.equal(r.cash,1270);assert.equal(r.budget,8000);assert.equal(r.role,'擁有者');
  assert.deepEqual(r.denied,[true,true,true,true]);assert.equal(r.pct,25);assert.equal(r.audit,true);
  assert.doesNotMatch(r.outbound,/私人旅行卡|9786|blob_|account_/);
  await btn('權限').click();
  await p.getByRole('tab',{name:'只能看'}).click();
  await btn('儲存權限').click();
  const access=await p.evaluate(async({id,incoming})=>{
    const F=await import('/chizu/modules/ledger/book-exchange.mjs');
    let error='';
    try{F.mergeBook(F.cleanBook(incoming),'a');}catch(e){error=e.message;}
    return [F.packBook(id,'edit','b').role,error];
  },{id,incoming:r.incoming});
  assert.equal(access[0],'view');assert.match(access[1],/唯讀/);
  assert.deepEqual(p.errors,[]);
});

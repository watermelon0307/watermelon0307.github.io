import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/money.html#/ledger/match',fixedTime:'2026-12-27T12:00:00+08:00'});
  p.setDefaultTimeout(30000);
  await p.locator('.le-bottom').waitFor();
  const setup=await p.evaluate(async()=>{
    const [L,R,P,{settings},{store:S}]=await Promise.all(['modules/ledger/data','modules/ledger/review-data',
      'modules/ledger/posting-data','core/settings','core/store'].map(k=>import('/chizu/'+k+'.mjs')));
    settings.set('ledger.currency','CNY');
    const a=L.saveAcc(null,{type:'bank',title:'外幣帳戶',currency:'USD',now:100});
    L.setRate('USD',7);
    const e=L.save({title:'筆記本',shop:'星河文具',type:'out',date:'2026-12-12',amount:70,currency:'CNY',account:a.id,
      posting:{paid:70,amount:999,from:'CNY',currency:'USD',exact:true}});
    const before=[L.balance(a),L.worth().n];
    const old=P.quote(e,a);
    L.setRate('USD',8);
    const after=[L.balance(a),L.worth().n];
    let blocked=false;
    try{P.applyPostings([{item:old,n:11}]);}catch{blocked=true;}
    const x=L.save({...e,note:'補上備註'});
    const id=e.id;
    window.moneyFX={L,S,a,R,P,id};
    return {before,after,blocked,posting:x.posting,rows:L.pick().length};
  });
  assert.deepEqual(setup,{before:[90,630],after:[90,720],blocked:true,
    posting:{from:'CNY',currency:'USD',paid:70,amount:10},rows:1});
  const form=p.locator('.le-postings'),btn=name=>p.getByRole('button',{name,exact:true});
  const field=form.getByLabel('第 1 筆實際入帳金額');
  const actual=()=>p.evaluate(()=>{
    const {L,a,S,id}=moneyFX,e=S.get(id);
    return [L.balance(a),e.amount,e.currency,e.posting?.amount,!!e.posting?.exact,L.pick().length,!!e.checked?.[a.id]];
  });
  await btn('核對外幣入帳').click();
  assert.equal(await field.inputValue(),'10');
  await field.fill('12.345');
  assert.ok(await btn('確認 1 筆').isDisabled());
  await field.fill('10.2');
  assert.match(await form.locator('footer').innerText(),/0\.20/);
  assert.deepEqual(await actual(),[90,70,'CNY',10,false,1,false]);
  assert.deepEqual(await overflow(p),[]);
  await btn('取消').click();
  await form.waitFor({state:'detached'});
  assert.deepEqual(await actual(),[90,70,'CNY',10,false,1,false]);
  await btn('核對外幣入帳').click();
  await field.fill('10.2');
  await btn('確認 1 筆').click();
  await form.waitFor({state:'detached'});
  assert.deepEqual(await actual(),[89.8,70,'CNY',10.2,true,1,false]);
  await p.reload();
  await p.waitForSelector('.le-bank-page');
  const result=await p.evaluate(async()=>{
    const [L,R,P,{store:S}]=await Promise.all(['modules/ledger/data','modules/ledger/review-data',
      'modules/ledger/posting-data','core/store'].map(k=>import('/chizu/'+k+'.mjs')));
    const a=L.accounts()[0],id=L.pick()[0].id;
    window.moneyFX={L,S,a,R,P,id};
    const d={type:'out',amount:10.2,currency:'USD',account:a.id,date:'2026-12-12',shop:'星河文具',title:'銀行流水'};
    const {separate}=await import('/chizu/modules/ledger/statements.mjs');
    const other={...d,id:'x',shop:'其他商家'},different=R.review([other]).get('x');
    const scan=separate([d,other],L.pick());
    if(scan.repeats.length!==1||scan.repeats[0]!==d||scan.fresh[0]!==other)throw Error('外幣匯入預覽與對帳結果不一致');
    R.enqueue([d],'bank');
    const entry=R.pending()[0],match=R.review([entry]).get(entry.id),compare=R.reconcilable(entry,match);
    return [different.state,match?.state,match?.match?.id===id,compare&&R.reconcile([compare]),R.pending().length];
  });
  assert.notEqual(result[0],'repeat');
  assert.deepEqual(result.slice(1),['repeat',true,1,0]);
  assert.deepEqual(await actual(),[89.8,70,'CNY',10.2,true,1,true]);
  const reset=await p.evaluate(()=>{
    const {L,a,S,id,P}=moneyFX;
    const old=S.get(id),x=L.save({...old,amount:80});
    const recalculated=[L.balance(a),x.posting.amount,!!x.posting.exact,!!x.checked?.[a.id]];
    L.save({...x,type:'in',currency:'USD',amount:5});
    return [recalculated,L.balance(a),P.postingRows(a).length];
  });
  assert.deepEqual(reset,[[90,10,false,false],105,0]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 原幣與帳戶入帳額、歷史估值、實扣更正、取消、失效拒絕、重開、外幣流水去重及變更重算');
});

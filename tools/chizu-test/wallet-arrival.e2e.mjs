// 轉帳跨月、跨結帳日。目的帳戶只在真正收到時變動，一般帳單仍是一筆轉帳。
import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',fixedTime:'2026-12-27T12:00:00+08:00'});
  p.setDefaultTimeout(30000);
  await p.waitForSelector('.le-wallet');
  const state=await p.evaluate(async()=>{
    const [L,R,{store},A,{settings}]=await Promise.all(['modules/ledger/data','modules/ledger/review-data',
      'core/store','modules/ledger/accounts','core/settings'].map(x=>import('/chizu/'+x+'.mjs')));
    settings.set('ledger.currency','CNY');L.setRate('USD',7);
    const a=L.saveAcc(null,{title:'日常',type:'bank',currency:'CNY',now:5000});
    const b=L.saveAcc(null,{title:'旅行',type:'bank',currency:'USD',now:50});
    const c=L.saveAcc(null,{title:'信用帳單',type:'card',currency:'CNY',close:20,due:10,now:-800});
    window.accounts={a,b,c,L,R,store};
    const f='2026-11-30',t='2026-12-02';
    const balances=()=>[L.balance(a,f),L.balance(b,f),L.balance(b,'2026-12-01'),L.balance(b,t)];
    const empty=balances();
    const fx=L.moveWithFee({type:'move',title:'旅行換匯',currency:'CNY',amount:712,date:f,targetDate:t,account:a.id,to:b.id},
      {received:100,fee:2});
    const saved=balances();
    const flow=A.track(b,f,t).map(x=>x.value);
    const prev=L.pick({account:b.id,to:f}).length;
    const current=L.pick({account:b.id,from:t,to:t});
    const picked=[current.length,current[0]===fx,L.byDay(current,b.id)[0]?.[0],current[0]?.date];
    const record=L.pick({type:'move',from:t,to:t}).length;
    const later=L.save({type:'out',title:'卡片',account:b.id,amount:2,currency:'USD',date:'2026-12-01'});
    const order=L.pick({account:b.id}).map(x=>x.title);
    store.remove(later.id);
    const card=L.moveWithFee({type:'move',title:'還款紀錄',account:a.id,to:c.id,date:'2026-12-20',
      targetDate:'2026-12-21',amount:250,currency:'CNY'});
    const cycle=L.billOf(c);
    const statement=[L.balance(c,'2026-12-20'),L.balance(c,'2026-12-21'),cycle.owed,cycle.left,cycle.paid,cycle.after[0]?.date];
    const total=L.total(L.pick());
    const fee=[total.in,total.out];
    store.update(card.id,{targetDate:'2026-12-20'});
    const rescheduled=L.billOf(c);
    const revised=[rescheduled.owed,rescheduled.paid,rescheduled.lines[0]?.date];
    store.remove(card.id);
    const removed=L.balance(c);
    location.hash='#/ledger/acc/'+b.id;
    return {empty,saved,flow,prev,picked,record,order,statement,fee,revised,removed};
  });
  assert.deepEqual(state,{
    empty:[5000,50,50,50],saved:[4286,50,50,150],flow:[50,50,150],prev:0,picked:[1,true,'2026-12-02','2026-11-30'],
    record:0,order:['旅行換匯','卡片'],statement:[-800,-550,800,550,250,'2026-12-21'],
    fee:[0,2],revised:[550,0,'2026-12-20'],removed:-800
  });
  const row=p.locator('.le-day .le-row').filter({hasText:'旅行換匯'});
  await row.waitFor();
  assert.match(await row.innerText(),/\+.*100/);
  assert.doesNotMatch(await row.innerText(),/712/);
  assert.match(await p.locator('.le-day h2').first().innerText(),/12(?:月|\/)\s*2/);
  assert.deepEqual(await overflow(p),[]);
  await row.click();
  const form=p.locator('.le-add');
  const incoming=form.getByRole('button',{name:'轉入日期',exact:true});
  assert.match(await incoming.innerText(),/12(?:月|\/)\s*2/);
  await incoming.click();
  await p.locator('.cz-mc-g [data-d="2026-12-29"]').click();
  await form.getByText('已入帳的交易不能改到未來。',{exact:true}).waitFor();
  await p.keyboard.press('Escape');await form.waitFor({state:'detached'});
  await p.evaluate(async()=>{
    const {a,c}=accounts;
    (await import('/chizu/modules/ledger/form.mjs')).openEntry({type:'move',title:'跨日轉入',account:a.id,to:c.id,
      amount:50,currency:'CNY',date:'2026-12-27'});
  });
  await incoming.click();
  await p.locator('.cz-mc-g [data-d="2026-12-28"]').click();
  await form.getByText('存到待確認',{exact:true}).click();
  await form.waitFor({state:'detached'});
  assert.deepEqual(await p.evaluate(()=>{
    const {L,R,c}=accounts;
    return [L.balance(c),R.pending().map(x=>[x.amount,x.date,x.targetDate])];
  }),[-800,[[50,'2026-12-27','2026-12-28']]]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 跨月到帳、信用卡結帳前後、轉帳不計收支、實收幣別、歷史餘額、手動轉入日期與未到期草稿');
});

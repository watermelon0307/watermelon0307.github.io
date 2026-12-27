import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/forecast',size:'small',fixedTime:'2026-12-26T12:00:00+08:00'});
  p.setDefaultTimeout(35000);
  await p.waitForSelector('.le-forecast');
  const check=await p.evaluate(async()=>{
    const [L,R,{settings},F,C]=await Promise.all(['modules/ledger/data','modules/ledger/review-data','core/settings',
      'modules/ledger/forecast','modules/ledger/cash-trial'].map(k=>import('/chizu/'+k+'.mjs')));
    settings.set('ledger.currency','CNY');
    const bank=L.saveAcc(null,{type:'bank',title:'生活存款',now:9000});
    const cash=L.saveAcc(null,{type:'cash',title:'現金',now:1000});
    const card=L.saveAcc(null,{type:'card',title:'生活卡',close:20,due:10,now:-1500});
    R.enqueue([
      {title:'委託稿費',amount:2200,type:'in',date:'2027-01-02',account:bank.id,category:'pay'},
      {title:'月票',amount:280,date:'2027-01-03',account:cash.id,category:'trip'},
      {title:'卡費',amount:500,type:'move',moveFee:3,date:'2027-01-04',account:bank.id,to:card.id},
      {title:'取現',amount:200,type:'move',date:'2027-01-08',account:bank.id,to:cash.id},
      {title:'桌墊',amount:140,type:'out',date:'2026-12-29',account:card.id,category:'buy'},
      {title:'茶杯',amount:80,type:'out',date:'2027-01-27',account:cash.id,category:'buy'}
    ],'manual');
    const values=days=>{
      const trials=C.trialOptions(days,'2026-12-26'),events=trials.map(x=>x.event).filter(Boolean);
      const f=F.predict(days,{trial:events});
      return [trials.length,events.length,f.start,f.end,f.in,f.out];
    };
    return [values(30),values(60),F.predict(30).end];
  });
  assert.deepEqual(check,[[5,3,10000,10417,2200,1783],[6,5,10000,10197,2200,2003],8500]);
  const amt=p.locator('.le-forecast .le-big'),read=async()=>Number((await amt.innerText()).replace(/[^\d.-]/g,''));
  const trial=p.locator('.le-trial'),choose=name=>trial.getByRole('checkbox',{name:'試算 '+name,exact:true});
  await trial.locator('summary').click();
  assert.equal(await read(),8500);
  assert.ok(await choose('取現').isDisabled());
  assert.ok(await choose('桌墊').isDisabled());
  await choose('委託稿費').click();
  assert.equal(await read(),10700);
  await choose('月票').click();
  await choose('卡費').click();
  assert.equal(await read(),10417);
  assert.deepEqual(await overflow(p),[]);
  await trial.getByRole('button',{name:'清除試算'}).click();
  assert.equal(await read(),8500);
  await choose('卡費').click();
  assert.equal(await read(),8497);
  await p.getByRole('tab',{name:'60 天',exact:true}).click();
  assert.equal(await read(),8500);
  await choose('桌墊').click();
  assert.equal(await read(),8360);
  await p.evaluate(async()=>{
    const R=await import('/chizu/modules/ledger/review-data.mjs');
    R.saveDraft(R.pending().find(d=>d.title==='桌墊').id,{amount:120});
  });
  await p.waitForFunction(()=>document.querySelector('.le-forecast .le-big')?.textContent.includes('8,500'));
  const noPost=await p.evaluate(async()=>{
    const [L,R]=await Promise.all(['data','review-data'].map(k=>import('/chizu/modules/ledger/'+k+'.mjs')));
    return [L.pick({}).length,R.pending().length,...L.accounts().map(a=>L.balance(a)).sort((a,b)=>a-b)];
  });
  assert.deepEqual(noPost,[0,6,-1500,1000,9000]);
  await choose('月票').click();
  await p.locator('.le-upcoming .le-row').filter({hasText:'月票'}).click();
  await p.waitForSelector('.le-review');
  assert.equal(await p.getByRole('tab',{name:'未到期',exact:true}).getAttribute('aria-selected'),'true');
  assert.deepEqual(p.errors,[]);
  console.log('試算只影響現金流、轉帳不重算、卡費與手續費分開、跨期與草稿改動清除選取');
});

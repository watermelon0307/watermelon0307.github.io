import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/forecast',size:'small',fixedTime:'2026-12-27T12:00:00+08:00'});
  p.setDefaultTimeout(30000);
  await p.waitForSelector('.le-forecast');
  const result=await p.evaluate(async()=>{
    const [L,R,F,C,{settings}]=await Promise.all(['modules/ledger/data','modules/ledger/review-data',
      'modules/ledger/forecast','modules/ledger/cash-trial','core/settings'].map(k=>import('/chizu/'+k+'.mjs')));
    settings.set('ledger.currency','CNY');L.setRate('USD',7);
    const a=L.saveAcc(null,{title:'銀行',type:'bank',currency:'CNY',now:1200});
    const b=L.saveAcc(null,{title:'外幣',type:'fx',currency:'USD',now:0});
    const c=L.saveAcc(null,{title:'現金',type:'cash',currency:'CNY',now:0});
    R.enqueue([
      {type:'move',title:'旅行換匯',account:a.id,to:b.id,amount:710,currency:'CNY',targetAmount:100,targetCur:'USD',
        date:'2026-12-29',targetDate:'2027-01-01',moveFee:2},
      {type:'move',title:'跨期轉入',account:a.id,to:c.id,amount:150,currency:'CNY',date:'2027-01-25',targetDate:'2027-01-27'},
      {type:'move',title:'等待核對',account:a.id,to:c.id,amount:60,currency:'CNY',date:'2026-12-27',targetDate:'2026-12-28'}
    ],'manual');
    const date='2026-12-27';
    function state(days){
      const options=C.trialOptions(days,date);
      const trial=options.flatMap(o=>[o.event,o.arrival]).filter(Boolean);
      const f=F.predict(days,{date,trial});
      return [options.length,trial.length,f.start,f.end,f.low.v,f.low.date,f.line[4].value,f.line[5].value];
    }
    window.facts=()=>[L.balance(a),L.balance(b),L.balance(c),R.pending().length,L.pick().length];
    return [state(30),state(60),facts()];
  });
  assert.deepEqual(result,[
    [3,3,1200,1038,488,'2026-12-29',488,1188],[3,4,1200,1188,488,'2026-12-29',488,1188],[1200,0,0,3,0]
  ]);
  const panel=p.locator('.le-trial');
  await panel.locator('summary').click();
  const choose=title=>panel.getByRole('checkbox',{name:'試算 '+title,exact:true});
  const displayed=async()=>Number((await p.locator('.le-forecast .le-big').innerText()).replace(/[^\d.-]/g,''));
  assert.equal(await displayed(),1200);
  assert.ok(await choose('等待核對').isDisabled());
  await choose('旅行換匯').click();
  assert.equal(await displayed(),1188);
  await p.getByText('旅行換匯 · 轉入',{exact:true}).waitFor();
  await p.getByText('旅行換匯 · 轉出',{exact:true}).waitFor();
  await choose('跨期轉入').click();
  assert.equal(await displayed(),1038);
  assert.match(await panel.innerText(),/到帳日在預估期外/);
  assert.deepEqual(await overflow(p),[]);
  await panel.getByRole('button',{name:'清除試算'}).click();
  assert.equal(await displayed(),1200);
  assert.deepEqual(await p.evaluate(()=>facts()),[1200,0,0,3,0]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 跨年轉帳試算、跨幣別和手續費、期間以外的收入不提前算，清除不動帳目');
});

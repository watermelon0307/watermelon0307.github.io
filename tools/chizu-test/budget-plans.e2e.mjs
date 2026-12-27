import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger/budget',size:'small'});
  p.setDefaultTimeout(35000);
  const btn=name=>p.getByRole('button',{name,exact:true}).first();
  await p.waitForSelector('.le-bud');
  const data=await p.evaluate(async()=>{
    const [L,A,S,T]=await Promise.all(['modules/ledger/data','modules/ledger/allocation','core/store','core/time'].map(n=>import('/chizu/'+n+'.mjs')));
    const store=S.store,date=T.today();
    const b=store.create('lbook',{title:'共同帳本',currency:'TWD',members:[{id:'a',name:'我'},{id:'b',name:'乙'}],me:'a'});
    L.save({type:'out',title:'住宿',amount:1200,date,category:'trip',split:{mode:'even',parts:{a:1,b:1}},payer:'a',bookId:b.id});
    L.save({type:'out',title:'車票',amount:200,date,category:'move'});
    L.save({type:'out',title:'去年',amount:300,date:(+date.slice(0,4)-1)+'-12-31',category:'trip'});
    const year=store.create('envelope',{period:'year',title:'年度',amount:1500});
    const range=store.create('envelope',{title:'旅行',period:'range',amount:2500,from:date,to:date,bookId:b.id});
    const diff=store.create('envelope',{title:'不同時間',period:'range',amount:1000,from:T.addDays(date,-1),to:date,bookId:b.id});
    let caught=false;
    try{A.moveLimit(range.id,diff.id,100);}catch{caught=true;}
    L.setBudget('all',3000);
    return [A.envelopeOf(year).used,A.envelopeOf(range).used,caught];
  });
  assert.deepEqual(data,[800,1200,true]);
  await btn('臨時追加').click();
  await p.getByRole('textbox',{name:'當期追加總額',exact:true}).fill('450');
  await btn('確認追加').click();
  await p.locator('.le-bud-all').getByText(/3,450/).waitFor();
  const b=await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    return [L.budgetOf('all').amount,L.budgetOf('all',L.stepMonth(L.monthKey(),1)).amount];
  });
  assert.deepEqual(b,[3450,3000]);
  await btn('新增信封').click();
  await btn('統計週期').click();
  await p.getByText('旅行或活動',{exact:true}).last().click();
  await btn('開始日').waitFor();
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
});

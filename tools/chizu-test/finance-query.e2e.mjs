import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/desk',size:'phone'});
  p.setDefaultTimeout(45000);
  await p.waitForSelector('.le-desk');
  const model=await p.evaluate(async()=>{
    const [L,D,P,{store},{settings},A]=await Promise.all(['modules/ledger/data','modules/ledger/reports','modules/ledger/ai-access',
      'core/store','core/settings','modules/ledger/analytics'].map(n=>import('/chizu/'+n+'.mjs')));
    settings.set('ledger.currency','CNY');
    const c=L.saveAcc(null,{type:'cash',title:'現金',currency:'CNY',now:2500});
    const a=L.saveAcc(null,{type:'bank',title:'銀行',currency:'CNY',now:0});
    const q={date:'2026-12-10',account:c.id,type:'out',category:'food',tags:['下午茶'],shop:'公園茶室',title:'茶點',amount:200};
    const x=L.save(q);
    L.save({...q,date:'2026-12-15',shop:'小店',amount:110});
    L.save({...q,date:'2026-12-15',shop:'小店',currency:'USD',amount:20,rate:7});
    L.save({...q,shop:'小店',amount:65});
    L.save({...q,date:'2026-12-12',amount:55,type:'in',refundOf:x.id});
    L.save({...q,title:'餐費',currency:'GBP',amount:165});
    L.save({...q,date:'2026-12-24',amount:350});
    L.save({...q,category:'shop',shop:'商店',amount:520});
    L.save({...q,account:a.id,amount:70});
    L.moveWithFee({date:q.date,account:c.id,to:a.id,currency:'CNY',amount:888});
    const b=store.create('lbook',{title:'南島帳本',currency:'CNY',count:false,solo:true,me:'m',members:[{id:'m',name:'我'}]});
    L.save({...q,bookId:b.id,title:'飯店',amount:790});
    const find=(text,ai=false)=>D.report(text,{ai});
    const expr='2026.12 南島帳本 餐飲支出';
    const local=find(expr),before=find(expr,true);
    P.shareWithTools(b,true);
    const allowed=find(expr,true);
    P.shareWithTools(b,false);
    const amounts=['2026.12 在「公園茶室」消費','2026年12月 標籤「下午茶」 依帳戶統計支出',
      '2026年12月 帳戶「現金」 100元以上 200元以下的餐飲支出','2026年12月 退款',
      '2026.12 商家「小店」的支出'].map(text=>find(text).t?.out);
    const invalid=['2026.12 不存在帳本 交通支出','2026/12/32 餐飲支出','帳戶「找不到」支出','最低 500 元以上 200 以下'].map(text=>!!find(text).invalid);
    let rejected=false;
    try{A.analyze('custom-spend',{filter:local.filter},true);}catch{rejected=true;}
    window.qTest={store,L,D,b,c,settings};
    return {amounts,invalid,access:[local.t?.out,before.rows.length,allowed.t?.out,find(expr,true).rows.length],rejected};
  });
  assert.deepEqual(model,{amounts:[565,1400,450,-55,315],invalid:[true,true,true,true],access:[790,0,790,0],rejected:true});
  const btn=name=>p.getByRole('button',{name,exact:true}).first();
  const query='2026.12.01 至 2026.12.20，現金，餐飲支出，單筆 100 元以上，按商家統計';
  await p.getByRole('searchbox',{name:'查帳問題'}).fill(query);
  await btn('查帳').click();
  const totals=p.locator('.le-desk h2[role=status]');
  assert.match(await totals.innerText(),/450/);
  assert.match(await p.locator('.le-query-labels').innerText(),/現金/);
  assert.match(await p.locator('.le-desk').innerText(),/1 筆缺匯率/);
  assert.equal(await p.locator('.le-desk tbody tr').count(),2);
  await btn('調整條件').click();
  const form=p.locator('.le-query-form');
  await form.getByRole('textbox',{name:'單筆上限',exact:true}).fill('50');
  await btn('套用條件').click();
  assert.match(await form.getByRole('alert').innerText(),/金額下限/);
  await form.getByRole('textbox',{name:'單筆上限',exact:true}).fill('160');
  await form.getByRole('textbox',{name:'商家',exact:true}).fill('小店');
  assert.deepEqual(await overflow(p),[]);
  await btn('套用條件').click();
  await form.waitFor({state:'detached'});
  assert.match(await totals.innerText(),/250/);
  assert.equal(await p.locator('.le-desk tbody tr').count(),1);
  await btn('匯出其他格式').click();
  await p.getByText('JSON',{exact:true}).last().click();
  const download=p.waitForEvent('download');
  await btn('匯出').click();
  const raw=await readFile(await (await download).path(),'utf8'),out=JSON.parse(raw);
  assert.deepEqual(out.rows,[['小店',2,250,0,-250,0,'CNY']]);
  assert.match(out.description,/餐飲/);
  assert.doesNotMatch(raw,/茶點|南島|公園茶室|下午茶/);
  assert.doesNotMatch(p.url(),/小店|2026|%/);
  await p.evaluate(()=>window.qTest.settings.set('ledger.veil',true));
  await p.locator('.le-desk').waitFor({state:'detached'});
  assert.doesNotMatch(await p.locator('body').innerText(),/小店|250/);
  assert.deepEqual(await overflow(p),[]);
});

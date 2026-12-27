// 一個無痕環境裡驗證跨頁流程，保留本機索引、復原與權限檢查。
import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger',size:'phone'});
  p.setDefaultTimeout(60000);
  await p.waitForSelector('.le-wallet');
  const button=(name,root=p)=>root.getByRole('button',{name,exact:true});
  const go=async(hash,selector)=>{
    await p.evaluate(x=>{location.hash='#/ledger'+x;},hash);
    await p.waitForSelector(selector);
  };
  const db=async fn=>p.evaluate(`Promise.all(['modules/ledger/data','core/store','core/time','modules/ledger/io','modules/ledger/reports','core/settings','modules/ledger/lock','modules/ledger/possessions'].map(s=>import('/chizu/'+s+'.mjs'))).then(([L,{store:S},T,I,R,{settings:G},K,P])=>(${fn})({L,S,T,I,R,G,K,P}))`);
  const entries=()=>db(({S})=>S.all('expense'));
  assert.equal((await entries()).length,0);
  const fixture=await db(({L,T,S})=>{
    const day=T.today(),cash=L.saveAcc(null,{title:'現金',type:'cash',now:10000}), bank=L.saveAcc(null,{title:'銀行',type:'bank',now:0});
    L.save({amount:300,type:'move',account:cash.id,to:bank.id});
    L.save({amount:18500,type:'in',category:'pay',title:'薪資',account:bank.id});
    L.save({title:'草莓蛋糕',amount:150,category:'drink',account:cash.id,invoice:'AB12345678'});
    const bought=L.save({title:'精華',amount:780,category:'beauty',shop:'小店',account:cash.id});
    L.refund(bought,{amount:50});
    L.save({title:'房租',amount:9200,category:'home',account:bank.id});
    L.setBudget('all',12000);
    const last=L.monthSpan(L.stepMonth(L.monthKey(),-1))[0];
    L.save({title:'襯衫',category:'shop',amount:1200,date:last});
    S.create('fund',{title:'旅行基金',goal:20000,logs:[{at:day,n:8500}]});
    L.saveSub(null,{as:'sub',title:'影像服務',amount:149,type:'out',start:T.addMonths(day,1),every:{unit:'month',n:1},auto:false});
    return {day,last};
  });
  assert.equal(await p.locator('.le-balance dl').isVisible(),false);
  await button('展開收支').click();
  const sum=await p.locator('.le-balance').innerText();
  for(const s of ['$8,420','$18,500','$10,080','$1,920'])assert.ok(sum.includes(s),sum);
  assert.equal(await p.locator('.le-dir nav button').count(),8);
  await button('遮住金額').first().click();
  assert.doesNotMatch(await p.locator('.le-wallet').innerText(),/8,420|10,080|9,200/);
  await button('顯示金額').first().click();
  await button('消費日曆').click();
  await p.waitForSelector('.le-jday');
  await button('寫手帳').click();
  await p.getByRole('textbox',{name:'今天的故事'}).fill('某一天的回憶');
  await button('儲存手帳').click();
  await p.waitForSelector('.le-jday article');
  assert.equal(await db(({S})=>S.all('moneyday')[0].date),fixture.day);
  const [png]=await Promise.all([p.waitForEvent('download'),button('匯出手帳長圖').click()]);
  assert.match(png.suggestedFilename(),/\.png$/);
  await p.locator('.le-row',{hasText:'精華'}).filter({hasNotText:'退款'}).first().click();
  await p.locator('.le-add').getByRole('button',{name:'加入物品',exact:true}).click();
  await button('儲存物品').click();
  await go('/items','.le-shelf');
  await p.locator('.le-shelf button').first().click();
  await button('記一次使用').click();
  await p.getByRole('textbox',{name:'使用心得'}).fill('紀錄使用');
  await button('儲存紀錄').click();
  assert.equal(await db(({P})=>P.usageOf(P.items()[0])),780);
  assert.equal((await entries()).length,7,'物品不重複建立收支');
  await go('/desk','.le-desk');
  const ask=async q=>{
    await p.getByRole('searchbox',{name:'查帳問題'}).fill(q);
    await button('查帳').click();
    return p.locator('.le-desk [role=status]').innerText();
  };
  assert.match(await ask('我這個月花了多少錢？'),/10,080/);
  assert.match(await ask('上個月買了哪些衣服？'),/1,200/);
  assert.match(await ask('下個月有哪些訂閱要扣款？'),/1 筆/);
  assert.match(await ask('這瓶精華上次買多少錢？'),/780/);
  await ask('幫我修改今天的記帳分類');
  await p.getByRole('checkbox',{name:'精華'}).click();
  await button('新分類').click();
  await p.getByText('購物',{exact:true}).last().click();
  assert.equal((await entries()).find(x=>x.title==='精華').category,'beauty');
  await button('確認修改 1 筆').click();
  assert.equal((await entries()).find(x=>x.refundOf).category,'shop');
  assert.deepEqual(await overflow(p),[]);
  await go('','.le-wallet');
  const upload=async()=>{
    const [fc]=await Promise.all([p.waitForEvent('filechooser'),button('匯入帳單').click()]);
    await fc.setFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([
      {date:fixture.day,type:'out',title:'筆記本',amount:99},
      {date:fixture.day,type:'out',title:'筆記本',amount:99},
      {date:fixture.day,type:'refund',title:'退款文具',amount:19},
      {date:'2026-02-30',type:'in',title:'不可能的日子',amount:80},
      {date:fixture.day,type:'out',title:'外幣',amount:100,currency:'JPY',rate:0.2}
    ]))});
    await p.waitForSelector('.le-preview');
  };
  await upload();assert.equal(await p.locator('.le-preview').count(),4);
  await button('放進 3 筆').click();await p.waitForSelector('.le-preview',{state:'detached'});
  const t=await db(({L})=>L.total(L.pick({from:L.monthSpan(L.monthKey())[0]})));
  assert.deepEqual([t.in,t.out],[18500,10180]);
  await upload();assert.equal(await button('放進 0 筆').isDisabled(),true);
  await p.keyboard.press('Escape');await p.waitForSelector('.le-preview',{state:'detached'});
  const undo=await db(({I,S})=>{
    const b=I.batches()[0];
    S.update(b.remove[0],{note:'稍後修改過'});
    return [b.count,I.undoBatch(b.id),I.batches()[0].count];
  });
  assert.deepEqual(undo,[3,2,1]);
  assert.equal(await db(async()=>{const {runTool}=await import('/chizu/core/registry.mjs');return runTool('query_wallet',{question:'哪些退款還沒收到？'},{source:'ai',confirm:async()=>null}).then(()=>true,()=>false);}),false);
  await db(async({K})=>{await K.setPin('4729');K.close();});
  await p.waitForSelector('.le-gate');
  assert.equal(await db(({L})=>L.pick({}).length),0);
  assert.doesNotMatch(await p.locator('.le').innerText(),/精華|10,080/);
  assert.deepEqual(p.errors,[]);assert.deepEqual(await overflow(p),[]);
  console.log('起司錢包跨頁、手帳、物品、查詢、改分類、帳單、權限及上鎖通過');
});

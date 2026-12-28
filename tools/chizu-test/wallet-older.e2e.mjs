import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

// 選較早的消費、換搜尋、換頁，都不應丟失配對。原本的最近 80 筆、300 筆、12 期均不是歷史期限。
await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/money.html#/ledger/review'});
  p.setDefaultTimeout(45000);
  const button=name=>p.getByRole('button',{name,exact:true}).first();
  await p.waitForSelector('html[data-ready] .le');
  const {old,sub,first}=await p.evaluate(async()=>{
    const [L,R,T,{store}]=await Promise.all(['modules/ledger/data','modules/ledger/review-data','core/time','core/store'].map(n=>import('/chizu/'+n+'.mjs')));
    const now=T.today(),first=T.addMonths(now,-15);
    const old=L.save({title:'舊書架',shop:'街角木工',date:T.addDays(now,-550),amount:3400,type:'out',category:'shop'});
    const sub=L.saveSub(null,{as:'sub',title:'繪圖練習',type:'out',amount:90,category:'study',every:{unit:'month',n:1},start:T.addMonths(now,1)});
    store.tx('歷史交易',()=>{
      for(let i=0;i<320;i++)L.save({title:'影印 '+i,date:T.addDays(now,-i),amount:88,type:'out',category:'study'});
      for(let i=0;i<15;i++)L.save({title:sub.title,date:T.addMonths(first,i),amount:90,type:'out',category:'study',fixId:sub.id});
    });
    R.enqueue([{title:'退件',type:'in',amount:50,currency:'TWD',refundOf:'external'}],'bank');
    return {old:old.id,sub:sub.id,first};
  });
  await button('編輯').click();
  const query=p.getByPlaceholder('找原消費、日期、商家或發票');
  await query.fill('不存在的商家');
  await p.getByText('找不到符合的消費',{exact:true}).waitFor();
  await query.fill('旧书架 街角');
  await p.getByText('找不到符合的消費',{exact:true}).waitFor({state:'detached'});
  await button('配對原消費').click();
  await p.locator('.cz-menu').getByText(/舊書架/).first().click();
  await query.fill('');
  await button('下一頁').click();
  assert.match(await button('配對原消費').innerText(),/舊書架/);
  await button('儲存草稿').click();
  await query.waitFor({state:'detached'});
  assert.equal(await p.evaluate(async()=>(await import('/chizu/modules/ledger/review-data.mjs')).pending()[0].refundOf),old);
  await p.evaluate(()=>{location.hash='#/ledger/dues?t=claims';});
  await button('新增報銷').click();
  const range=p.getByLabel('跳至帳單範圍').first();
  await range.selectOption('5');
  await p.locator('.le-pairline').filter({hasText:'舊書架'}).first().waitFor();
  await p.keyboard.press('Escape');
  await range.waitFor({state:'detached'});
  await p.evaluate(async id=>{(await import('/chizu/modules/ledger/subs.mjs')).openOne(id);},sub);
  await p.locator('.le-one').waitFor();
  assert.equal(await p.locator('.le-one .le-ls li').count(),12);
  await button('下一頁').click();
  await p.locator('.le-one').getByText(first,{exact:true}).waitFor();
  assert.equal(await p.locator('.le-one .le-ls li').count(),3);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
});
console.log('✓ 搜尋原消費並翻頁保留退款配對、報銷最早一筆、檢視較早的訂閱扣款');

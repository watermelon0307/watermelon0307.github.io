// 帳單與查詢共享分頁。跨頁要能看完所有舊紀錄，日小計和查詢小計不是當頁的總額。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/list',size:'small',fixedTime:'2026-12-26T15:24:00+08:00'});
  p.setDefaultTimeout(45000);
  await p.locator('html[data-ready] .le').waitFor();
  const result=await p.evaluate(async()=>{
    const [L,{store}]=await Promise.all(['modules/ledger/data','core/store'].map(s=>import('/chizu/'+s+'.mjs')));
    const titles=new Set();
    store.tx('批次測試',()=>{
      for(let i=1;i<=242;i++){
        const title='試算帳單 '+i;
        L.save({title,type:'out',category:'study',amount:60});
        titles.add(title);
      }
    });
    return {names:[...titles],sum:L.fmt(242*60)};
  });
  const pager=p.locator('.le-pager').first();
  const rows=p.locator('.le-day .le-row');
  const step=(which,index=0)=>p.locator('.le-pager').nth(index).getByRole('button',{name:which,exact:true});
  await pager.getByText('1–60 / 242').waitFor();
  assert.equal(await rows.count(),60);
  assert.ok(await step('上一頁').isDisabled());
  assert.ok((await p.locator('.le-day > header').first().innerText()).includes(result.sum));
  await step('下一頁',1).click();
  await pager.getByText('61–120 / 242').waitFor();
  assert.ok(await pager.evaluate(el=>el.getBoundingClientRect().top>=0&&el.getBoundingClientRect().bottom<innerHeight));
  await pager.locator('select').selectOption('4');
  await pager.getByText('241–242 / 242').waitFor();
  assert.equal(await rows.count(),2);
  assert.ok(await step('下一頁').isDisabled());
  assert.ok((await p.locator('.le-day > header').first().innerText()).includes(result.sum));
  await p.getByRole('button',{name:'找收支',exact:true}).click();
  const search=p.getByPlaceholder('名稱、店家、標籤、備註').first();
  await p.getByText('用空格組合條件，例如「2026.12 書店」。',{exact:true}).waitFor();
  await search.fill('試算帳單');
  await pager.getByText('1–60 / 242').waitFor();
  const summary=p.locator('.le-tags').first();
  assert.ok((await summary.innerText()).includes(result.sum));
  assert.ok(await summary.evaluate(el=>el.getBoundingClientRect().top>=el.closest('.cz-pb').getBoundingClientRect().top));
  const seen=[];
  for(let i=0;i<5;i++){
    if(i)await step('下一頁').click();
    await pager.getByText(`${1+60*i}–${Math.min(60*(i+1),242)} / 242`).waitFor();
    seen.push(...await rows.locator('.le-row-t > b').allTextContents());
  }
  assert.deepEqual(seen.sort(),result.names.sort());
  await search.fill('試算帳單 242');
  await pager.waitFor({state:'detached'});
  assert.equal(await rows.count(),1);
  await search.fill('２４２　试算账单');
  await rows.getByText('試算帳單 242',{exact:true}).waitFor();
  assert.equal(await rows.count(),1);

  const probe=await p.evaluate(async()=>{
    const [L,R]=await Promise.all(['data','review-data'].map(n=>import('/chizu/modules/ledger/'+n+'.mjs')));
    const shared={shop:'臺灣書店',category:'study',date:'2026-01-02',type:'out',tags:['語言學習']};
    L.save({...shared,title:'日文書籍',amount:380});
    L.save({...shared,title:'日文雜誌',amount:3,currency:'USD'});
    L.save({...shared,title:'日文課本',amount:90,date:'2026-10-02'});
    L.save({...shared,title:'索引卡',date:'2025-01-02',amount:80});
    const cash=L.saveAcc(null,{title:'隨身現金',type:'cash',currency:'TWD',now:500});
    const draft={...shared,account:cash.id};
    R.enqueue([{...draft,title:'日文筆記本',amount:45},{...draft,title:'繪本',amount:76},
      {...draft,title:'貼紙',shop:'文具行',amount:29}],'bank');
    const query='台湾 书店 2026.1 学习 日文';
    return [L.pick({search:query}).length,L.pick({q:query}).length,L.fmt(380)];
  });
  assert.deepEqual(probe.slice(0,2),[2,0],'跨欄搜尋不會放寬工具的單欄查詢');
  await search.fill('学习 ２０２６．１ 台湾书店 日文');
  await p.getByText('有 1 筆外幣還沒設匯率，沒有算進來',{exact:true}).waitFor();
  assert.deepEqual((await rows.locator('.le-row-t > b').allTextContents()).sort(),['日文書籍','日文雜誌'].sort());
  assert.ok((await summary.innerText()).includes(probe[2]));
  assert.match(await rows.first().innerText(),/臺灣書店・#語言學習/);
  await search.fill('杂志');
  await rows.getByText('日文雜誌',{exact:true}).waitFor();
  assert.equal((await summary.innerText()).trim(),'1 筆','都缺匯率時不能把支出寫成 0');
  await search.fill('2025.1 索引卡');
  await rows.getByText('索引卡',{exact:true}).waitFor();
  assert.match(await rows.first().innerText(),/2025-01-02/);
  await search.fill('2026/1/20 书店');
  await p.getByText('找不到這樣的收支',{exact:true}).waitFor();
  assert.deepEqual(await overflow(p),[]);

  await p.evaluate(()=>{location.hash='#/ledger/review';});
  const review=p.getByPlaceholder('搜尋商家、名稱、日期').first();
  await review.fill('２０２６年１月２日　书店 笔记本');
  await p.getByText('日文筆記本',{exact:true}).first().waitFor();
  assert.equal(await p.getByText('繪本',{exact:true}).count(),0);
  const heading=p.locator('.le-review h2').first();
  assert.equal(await heading.innerText(),'待確認 · 1 / 3 筆');
  assert.ok((await p.locator('.le-check-row').first().innerText()).includes('臺灣書店'));
  assert.deepEqual(await overflow(p),[]);
  await review.fill('找不到的商家');
  await p.getByText('沒有符合的交易',{exact:true}).waitFor();
  assert.equal(await heading.innerText(),'待確認 · 0 / 3 筆');
  await review.fill('');
  await p.getByText('繪本',{exact:true}).first().waitFor();
  assert.equal(await heading.innerText(),'待確認 · 3 筆');
  const pending=()=>p.evaluate(async()=>(await import('/chizu/modules/ledger/review-data.mjs')).pending().map(d=>d.title));
  assert.equal((await pending()).length,3);
  await review.fill('学习 台湾书店');
  await p.getByRole('button',{name:'批次確認 2 筆',exact:true}).click();
  await p.getByRole('button',{name:'批次確認',exact:true}).click();
  await p.getByText('沒有符合的交易',{exact:true}).waitFor();
  assert.deepEqual(await pending(),['貼紙'],'篩掉的草稿不可一起入帳');
  assert.deepEqual(p.errors,[]);
});
console.log('✓ 同一天的 242 筆完整小計和跨頁搜尋，最舊的交易可見，換條件回第一頁，繁簡跨欄、待確認與缺匯率');

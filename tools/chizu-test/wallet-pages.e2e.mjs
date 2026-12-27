// 帳單與查詢共享分頁。跨頁要能看完所有舊紀錄，日小計和查詢小計不是當頁的總額。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/list',size:'small'});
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
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
});
console.log('✓ 同一天的 242 筆完整小計和跨頁搜尋，最舊的交易可見，換條件回第一頁');

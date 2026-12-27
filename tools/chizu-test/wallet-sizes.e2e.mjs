// 平常維持精簡雙欄。到窄螢幕和大字體時要保留完整金額，不拆小數。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/money.html#/ledger',fixedTime:'2026-12-27T12:00:00+08:00'});
  p.setDefaultTimeout(35000);
  const card=p.locator('.le-balance'), btn=name=>card.getByRole('button',{name,exact:true});
  await card.waitFor();
  await p.evaluate(async()=>{
    const [L,{settings}]=await Promise.all(['modules/ledger/data','core/settings'].map(m=>import('/chizu/'+m+'.mjs')));
    settings.set('ledger.currency','CNY');
    const acc=L.saveAcc(null,{title:'主帳戶',type:'bank',now:9260898764.32});
    L.saveAcc(null,{title:'待付',type:'card',now:-150038987.65});
    L.save({type:'out',title:'專案',amount:123456789.12,account:acc.id});
    L.save({type:'in',title:'薪資',amount:76543210,account:acc.id});
    L.setBudget('all',9876543210);
  });
  await card.locator('.le-gross.is-rows').waitFor();
  await btn('展開收支').click();
  await card.locator('dl.is-rows').waitFor();
  for(const [width,scale] of [[390,1],[320,1.3],[820,1.3],[1440,1],[360,1]]){
    await p.setViewportSize({width,height:844});
    await p.evaluate(async s=>{
      const {settings}=await import('/chizu/core/settings.mjs');
      settings.set('theme.scale',s);
      await document.fonts.ready;
    },scale);
    // WebKit 旋轉或收起側欄後，版面更新可能比視窗尺寸晚幾幀。
    const result=await (await p.waitForFunction(w=>{
      const el=document.querySelector('.le-balance');
      if(innerWidth!==w||!el)return false;
      const r=document.createRange(),box=el.getBoundingClientRect();
      const amounts=Array.from(el.querySelectorAll('.le-total-link b,.le-gross b,dl dd'),item=>{
        r.selectNodeContents(item);
        const rects=[...r.getClientRects()];
        const onOneLine=Math.max(...rects.map(t=>t.top))<Math.min(...rects.map(t=>t.bottom));
        return {text:item.textContent,fit:onOneLine&&rects.every(t=>t.right<box.right+1&&t.left>=box.left-1)};
      });
      return amounts.length===6&&amounts.every(i=>i.fit)&&amounts;
    },width,{timeout:4500})).jsonValue();
    assert.deepEqual(result.map(i=>i.text),['¥9,063,946,197.55','¥9,213,985,185.20','¥150,038,987.65','¥76,543,210','¥123,456,789.12','−¥46,913,579.12']);
    assert.ok(result.every(i=>i.fit),width+'px '+JSON.stringify(result));
    assert.deepEqual(await overflow(p),[]);
  }
  await btn('遮住金額').click();
  await card.locator('.le-gross:not(.is-rows)').waitFor();
  assert.doesNotMatch(await card.innerText(),/46,913|150,038|123,456|9,063/);
  await btn('顯示金額').click();
  await card.locator('.le-gross.is-rows').waitFor();
  assert.deepEqual(p.errors,[]);
  console.log('小金庫窄螢幕、變更字級與尺寸、長金額直排和遮罩切換成功');
});

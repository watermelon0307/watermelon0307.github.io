// 手機捷徑不等待整份工具清單。先輸入，切換和返回都不能重送。
import assert from 'node:assert/strict';
import {withBrowser, overflow, SIZES} from './browser.mjs';

function hold(page, module) {
  let allow, requested=false;
  const gate=new Promise(r=>{allow=r;});
  const armed=page.route('**/modules/'+module+'/module.mjs',async route=>{
    requested=true; await gate; await route.continue();
  });
  return {allow,armed,requested:()=>requested};
}

await withBrowser(async({browser,url})=>{
  const {viewport,hasTouch}=SIZES.phone;
  const ctx=await browser.newContext({viewport,hasTouch,locale:'zh-TW',serviceWorkers:'block'});
  const page=await ctx.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(35000);
  const ledger=hold(page,'ledger'), inbox=hold(page,'inbox');
  const cap=page.locator('.sh-cap'), input=cap.locator('textarea'), batch=page.locator('.le-bat');
  const day='今天午餐120元，搭車45元，買了一杯65元的奶茶。';
  const counts=()=>page.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return ['expense','task','event','inbox'].map(kind=>store.count(kind));
  });
  const cleaned=()=>page.evaluate(()=>!new URL(location.href).searchParams.has('capture') && location.hash==='#/today');
  const zero=[0,0,0,0];
  try{
    await Promise.all([ledger.armed,inbox.armed]);
    await page.goto(url+'/chizu/?capture=1#/today',{waitUntil:'domcontentloaded'});
    await page.locator('.cz-page').first().waitFor();
    await input.waitFor();
    assert.ok(await cleaned());
    assert.ok(await page.evaluate(()=>history.state?.ov));
    assert.equal(await page.locator('html[data-ready]').count(),0);
    await input.fill(day);
    await cap.getByText('工具載入中，可先輸入或選擇工具。',{exact:true}).waitFor();
    assert.ok(await cap.locator('footer button').last().isDisabled());
    await input.press('Control+Enter');
    assert.equal(await input.inputValue(),day);
    assert.deepEqual(await counts(),zero);
    ledger.allow();
    await cap.locator('.sh-plan b',{hasText:/3 筆支出.*230/}).waitFor();
    assert.ok(ledger.requested() && inbox.requested());
    assert.equal(await page.locator('html[data-ready]').count(),0);
    assert.deepEqual(await overflow(page),[]);
    await cap.getByRole('button',{name:'核對收支',exact:true}).click();
    await batch.waitFor();
    assert.equal(await batch.locator('li').count(),3);
    assert.deepEqual(await counts(),zero);
    // 第一層剛退場就再返回一次，不等退場動畫，以免慢速裝置掩蓋問題。
    const draft=await page.evaluate(()=>new Promise(resolve=>{
      addEventListener('popstate',()=>setTimeout(()=>{
        resolve(document.querySelector('.sh-cap textarea')?.value);
        history.back();
      },0),{once:true});
      history.back();
    }));
    assert.equal(draft,day);
    await batch.waitFor({state:'detached'});
    await page.waitForFunction(()=>!history.state?.ov);
    await cap.waitFor({state:'detached',timeout:5000});
    assert.ok(await cleaned());
    assert.ok(await page.evaluate(()=>!history.state?.ov));
    inbox.allow();
    await page.locator('html[data-ready]').waitFor({state:'attached'});
    assert.equal(await cap.count(),0);
    assert.deepEqual(await counts(),zero);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('html[data-ready]').waitFor({state:'attached'});
    assert.equal(await cap.count(),0);
    await page.locator('.sh-plus').first().click();
    await input.waitFor();
    assert.equal(await input.inputValue(),day);
    await cap.getByRole('button',{name:'核對收支',exact:true}).click();
    await batch.waitFor();
    await batch.locator('button[type=submit]').click();
    await cap.waitFor({state:'detached'});
    assert.deepEqual(await counts(),[3,0,0,0]);
    assert.deepEqual(errors,[]);
    console.log('✓ 手機捷徑可先輸入，錢包就緒後核對，兩次返回和重新整理不重開、不重複入帳');
  }finally{
    ledger.allow();inbox.allow();await ctx.close();
  }
});

// Verify the guide and actual reviewed-card captures without an external server.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
import {fileURLToPath} from 'node:url';

const browser=process.env.CHECK_WEBKIT==='1'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try{
  for(const width of [320,390,820]){
    const ctx=await browser.newContext({viewport:{width,height:840},hasTouch:true,serviceWorkers:'block'});
    const page=await ctx.newPage();
    const missing=[];
    page.on('requestfailed',r=>missing.push(r.url()));
    await ctx.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(u.origin!=='https://guide.invalid'||!/^\/docs\/(?:warmth-group\.html|warmth-group\/[0-9a-z-]+\.png)$/.test(u.pathname))return r.abort();
      return r.fulfill({path:fileURLToPath(new URL('../..'+u.pathname,import.meta.url))});
    });
    await page.goto('https://guide.invalid/docs/warmth-group.html');
    await page.locator('#p1 .note').filter({hasText:'預設關閉'}).waitFor();
    const screens=page.locator('section');
    assert.equal(await screens.count(),6);
    for(let i=0;i<6;i++){
      await page.locator('nav a').nth(i).tap();
      const step=screens.nth(i);
      await step.locator('h2').waitFor();
      await page.waitForURL('**/warmth-group.html#p'+(i+1));
      for(const summary of await step.locator('summary').all())await summary.tap();
      for(const img of await step.locator('img').all()){
        await img.scrollIntoViewIfNeeded();
        assert(await img.evaluate(async node=>{
          await node.decode();
          return node.naturalWidth>0&&node.alt.trim()&&node.clientWidth>=230;
        }));
      }
      assert(await step.evaluate(el=>el.ownerDocument.documentElement.scrollWidth<=innerWidth+1));
    }
    await page.locator('#p6 details[open] img[src$="06-preview.png"]').waitFor();
    const explanation=await page.locator('#p6').innerText();
    for(const phrase of ['確認啟用代答','確認帶入並啟用代答','核對並更新代答卡','等伺服器確認','斷線時代答可能仍在運作'])assert(explanation.includes(phrase),phrase);
    await page.locator('#p2 a[href="#direct"]').tap();
    await page.waitForURL('**/warmth-group.html#direct');
    const direct=page.locator('#direct');
    for(const phrase of ['只請這位回覆','全群都能看見','發話者的對話額度','取消點名','重選'])
      assert((await direct.innerText()).includes(phrase),phrase);
    await direct.locator('summary').tap();
    assert.equal(await direct.locator('img').count(),3);
    for(const img of await direct.locator('img').all()){
      await img.scrollIntoViewIfNeeded();
      assert(await img.evaluate(async node=>{
        await node.decode();
        return node.naturalWidth===390&&node.naturalHeight===844&&node.alt.trim()&&node.clientWidth>=230;
      }));
    }
    assert(await direct.evaluate(el=>el.ownerDocument.documentElement.scrollWidth<=innerWidth+1));
    await direct.locator('a[href="#p6"]').tap();
    await page.waitForURL('**/warmth-group.html#p6');
    await direct.locator('a[href="#pairs"]').tap();
    await page.waitForURL('**/warmth-group.html#pairs');
    const pairs=page.locator('#pairs');
    for(const label of ['看回覆','回覆這次點名','原問題','阿文','文姐'])
      assert((await pairs.innerText()).includes(label),label);
    assert(await pairs.locator('img').evaluate(async node=>{
      await node.decode();
      return node.naturalWidth===390&&node.naturalHeight===844&&node.alt.trim()&&node.clientWidth>=230&&
        node.ownerDocument.documentElement.scrollWidth<=innerWidth+1;
    }));
    await pairs.locator('a[href="#p3"]').tap();
    await page.waitForURL('**/warmth-group.html#p3');
    assert.deepEqual(missing,[]);
    await ctx.close();
    console.log(width+'px 操作圖可讀，已核對 6 步、點名與所有截圖');
  }
}finally{await browser.close();}

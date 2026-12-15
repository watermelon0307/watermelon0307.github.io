// 房間入口的載入失敗、重試和實際場景。先確認進度畫面可用，再檢查 WebGL。
import assert from 'node:assert/strict';
import {resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=fileURLToPath(new URL('../../',import.meta.url));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
try {
  for (const [width,height,lang,tone] of [[820,1180,'zh-Hant','sakura'],[1280,800,'zh-Hans','mint']]) {
    const page=await browser.newPage({viewport:{width,height},serviceWorkers:'block',hasTouch:width<1000});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(({lang,tone})=>{
      localStorage.setItem('warmth.lang',lang);
      localStorage.setItem('warmth.ui.tone',tone);
    },{lang,tone});
    let offline=width===820;
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      const path=resolve(root,'.'+decodeURIComponent(url.pathname));
      if(url.origin!=='https://warmth.test'||!path.startsWith(resolve(root)+sep))return route.abort();
      if (offline && url.pathname==='/os/space-core.js') return route.abort('internetdisconnected');
      try { await route.fulfill({path}); } catch { await route.abort(); }
    });
    await page.goto('https://warmth.test/os/Space.html',{waitUntil:'domcontentloaded',timeout:25000});
    if(offline) {
      await page.locator('#spfail[role=alert]').waitFor({timeout:12000});
      assert.equal(await page.locator('#spfail button').count(),2);
      offline=false;
      await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#spfail .pri').click()]);
    }
    await page.waitForFunction(()=>window.__space?.stage && document.querySelector('#spstage canvas'),null,{timeout:75000});
    const stats=await page.evaluate(()=>({
      dom:Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd),
      stage:Math.round(performance.now()),objects:window.__space.furn.length
    }));
    assert.ok(stats.objects>0);
    assert.deepEqual(errors,[]);
    console.log('✓',width,lang,tone,stats);
    await page.close();
  }
} finally { await browser.close(); }

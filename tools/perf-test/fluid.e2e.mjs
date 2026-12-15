// 性能設定、跨頁套用與無障礙。
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const url=new URL(req.url,'http://localhost');
  const path = resolve(root, url.pathname==='/'?'index.html':'.'+url.pathname);
  if (!path.startsWith(resolve(root)+'/')) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const page = await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844},locale:'zh-TW'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
  await page.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    localStorage.setItem('warmth.intro.v2','1');
    localStorage.setItem('warmth.intro.seen','1');
    // Returning account. The first-run invitation legitimately captures input.
    localStorage.setItem('warmth.beta.welcome.v1','1');
    localStorage.setItem('warmth.guide.offer.v1','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');

    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'));
  page.setDefaultTimeout(18000);
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#look'));
  const frame=page.frameLocator('iframe[src*="Settings.dc"]');
  const button=frame.locator('[data-wos=fluid]');
  await button.click();
  const panel=frame.locator('.wf-panel');
  await panel.waitFor();
  const config=()=>page.evaluate(()=>WarmthFluid.config);
  const policy=()=>page.evaluate(()=>WarmthFluid.policy);
  for(const mode of ['eco','balanced','ultra','fast']) {
    await panel.locator('[data-mode='+mode+']').click();
    assert.equal((await config()).mode,mode);
    assert.equal((await policy()).motion,mode!=='eco');
    const effective=await policy();
    assert.equal((await config()).glass,['balanced','ultra'].includes(mode));
    assert.equal(effective.glass,mode==='ultra'||(mode==='balanced'&&!effective.limited));
    assert.equal(effective.preload,mode!=='eco'&&!(mode==='balanced'&&effective.limited));
  }
  await panel.locator('select').selectOption('90');
  assert.equal((await policy()).hz,90);
  await panel.locator('[name=preload]').uncheck();
  assert.equal((await policy()).preload,false);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>!WarmthFluid.policy.motion);
  assert.equal((await config()).motion,true);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(()=>WarmthFluid.policy.motion);
  await panel.locator('summary').click();
  await panel.locator('tbody tr').first().waitFor();
  assert.ok(await page.evaluate(()=>WarmthFluid.snapshot().frame.n>0));
  for (const [width,height] of [[390,844],[768,1024],[1440,900],[320,640]]) {
    await page.setViewportSize({width,height});
    await panel.evaluate(d=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
    assert.ok(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1 && d.getBoundingClientRect().width<=innerWidth+1));
    if(process.env.FLUID_CAPTURE)await page.screenshot({path:process.env.FLUID_CAPTURE+'-'+width+'.png'});
  }
  await page.keyboard.press('Escape');
  await panel.waitFor({state:'detached'});
  await button.click();
  await panel.waitFor();
  assert.equal(await panel.locator('select').inputValue(),'90');
  await panel.locator('.wf-x').click();
  // 重新走既有的進站路徑。直接重整會導向真實登入服務。
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthFluid);
  assert.equal((await config()).mode,'fast');
  assert.equal((await config()).preload,false);
  assert.deepEqual(errors,[]);
  console.log('✓ 性能四模式、動態偏好、實際取樣、四種視窗、重新載入保留');
} finally { await browser.close(); srv.close(); }

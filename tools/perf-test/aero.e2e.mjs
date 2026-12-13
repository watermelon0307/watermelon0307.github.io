// 系統配色：從介面工作室切換，桌面及外殼應同步更新。
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const path = resolve(root, '.' + new URL(req.url,'http://localhost').pathname);
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const page = await browser.newPage({serviceWorkers:'block'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
  await page.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    localStorage.setItem('warmth.intro.v2','1');
    localStorage.setItem('warmth.intro.seen','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');

    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'));
  const home = page.frames().find(f=>f.url().includes('Home.dc'));
  await home.waitForSelector('.hroot.wdef.lt');
  await page.evaluate(()=>WarmthOS.nav('Studio.dc.html#tone'));
  const studio = page.frameLocator('iframe[src*="Studio.dc"]');
  await studio.locator('[data-tone="aero"]').waitFor();
  for (const tone of ['aero','lagoon','mist']) {
    // Trigger the card even when the first-run tutorial floats over it.
    await studio.locator('[data-tone="'+tone+'"]').evaluate(button=>button.click());
    await page.waitForFunction(k=>document.documentElement.dataset.wosTone===k,tone,{timeout:5000});
    assert.equal(await page.evaluate(()=>localStorage.getItem('warmth.ui.tone')),tone==='mist'?null:tone);
    await home.waitForFunction(k=>document.documentElement.dataset.wosTone===k,tone,{timeout:5000});
    const sky = await home.evaluate(()=>getComputedStyle(document.querySelector('.hatmo'),'::before').backgroundImage);
    assert.equal(sky.includes('aero-sky.svg'),tone!=='mist');
    if (tone!=='mist') await home.evaluate(async()=>{
      const img=new Image();
      img.src='skin/aero-sky.svg';
      await img.decode();
    });
  }
  assert.deepEqual(errors,[]);
  console.log('Aero / Lagoon / Mist ✓');
} finally { await browser.close(); srv.close(); }

// 桌面分割視窗實際外殼測試
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {".webp":"image/webp",'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const path = resolve(root, '.' + new URL(req.url,'http://localhost').pathname);
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const page = await browser.newPage({viewport:{width:1440,height:960},serviceWorkers:'block'});
  const errors = [];
  page.on('response', r => {
    if (r.url().includes('/os/world-') && !r.ok()) errors.push(r.url());
  });
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  await page.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
  await page.addInitScript(() => {
    if (window !== top || !location.protocol.startsWith('http')) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    localStorage.setItem('warmth.intro.v3','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'gothic'}));
    localStorage.setItem('warmth.intro.seen','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_test',login:'tester',nick:'測試'}));
    if(location.search.includes('opening_test')){
      sessionStorage.removeItem('warmth.intro.session');
      localStorage.setItem('warmth.intro.pick','1');
      localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'christmas',intro:'short'}));
    }else sessionStorage.setItem('warmth.intro.session','1');

    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'));
  page.setDefaultTimeout(8000);
  for(const name of ['Main.dc.html','Notes.dc.html','WorldBook.html','Album.html']){
    if(name==='Main.dc.html') await page.evaluate(name=>WarmthOS.nav(name),name)
    else {
      await page.locator('.wos-win.top .wos-tile-button').click()
      await page.locator('[data-open="'+name.split('.')[0]+'"]').click()
    }
    await page.locator('.wos-win.top.ready iframe[src*="'+name+'"]').waitFor()
    await page.waitForFunction(()=>!document.querySelector('.wos-moving'))
  }
  async function layout(name){
    await page.locator('.wos-win.top .wos-tile-button').click()
    await page.locator('[data-layout="'+name+'"]').click()
  }
  for(const mode of ['cols','rows','grid']){
    await layout(mode)
    const rects=await page.locator('.wos-tiled').evaluateAll(els=>els.map(el=>{
      const {left,top,right,bottom}=el.getBoundingClientRect()
      return {left,top,right,bottom,interactive:getComputedStyle(el.querySelector('iframe')).pointerEvents}
    }))
    assert.equal(rects.length,mode==='grid'?4:2)
    for(const [i,a] of rects.entries()){
      assert.equal(a.interactive,'auto')
      assert.ok(a.left>=0 && a.top>=0 && a.right<=1440 && a.bottom<=960)
      for(const b of rects.slice(i+1))assert.ok(a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top)
    }
    console.log('✓',mode)
  }
  await page.locator('.wos-tiled[data-page=Main] iframe').evaluate(el=>el.contentWindow.focus())
  await page.locator('.wos-tiled.top[data-page=Main]').waitFor()
  await layout('single')
  assert.equal(await page.locator('.wos-tiled').count(),0)
  await layout('cols')
  await page.setViewportSize({width:390,height:844})
  await page.waitForFunction(()=>!document.querySelector('.wos-tiled'))
  assert.deepEqual(errors,[])
  console.log('✓ focus, single, mobile')
}finally{await browser.close();srv.close()}

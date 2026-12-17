// 驗證桌面進出、切頁、低耗電與減少動態效果。
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.wasm':'application/wasm','.json':'application/json'};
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

    // Assert explicit transition choices. Balanced mode may legitimately
    // select a 155ms fade on a busy software renderer (covered by fluid.e2e).
    localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:'ultra'}));
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'));
  const settle = depth => page.waitForFunction(depth=>WarmthOS.depth===depth && !document.querySelector('.wos-moving,.wos-slash'),depth,{timeout:9000});
  const open = (mode,low=false)=>page.evaluate(([mode,low])=>{
    localStorage.setItem('warmth.fx.trans',mode);
    localStorage.setItem('warmth.lowpower',low?'1':'0');
    WarmthOS.nav('Settings.dc.html');
    const veil=document.querySelector('.wos-slash .a');
    const animations=document.querySelector('.wos-win.top').getAnimations();
    return [veil ? getComputedStyle(veil).animationDuration : '',...animations.map(a=>a.effect.getTiming().duration)];
  },[mode,low]);
  const home=async()=>{await page.evaluate(()=>WarmthOS.home());await settle(0);};
  await settle(0);
  assert.deepEqual(await open('veil'),['0.43s',430]);
  await settle(1);
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready iframe')?.contentWindow?.WOS?.root());
  const press=await page.evaluate(()=>{
    const w=document.querySelector('.wos-win.top iframe').contentWindow;
    const b=w.document.createElement('button');
    b.textContent='測試';
    w.WOS.root().appendChild(b);
    const fire=(type,kind,x=0)=>b.dispatchEvent(new w.PointerEvent(type,{bubbles:true,pointerType:kind,clientX:x}));
    fire('pointerdown','touch');
    fire('pointermove','touch',40);
    fire('pointerup','touch',40);
    const noBounce=!b.__wosA;
    fire('pointerdown','mouse');
    const anim=b.__wosA;
    anim.pause();
    anim.currentTime=32;
    const scale=()=>parseFloat(w.getComputedStyle(b).scale);
    const mid=scale();
    fire('pointerup','mouse');
    const release=scale();
    b.__wosA.pause();
    b.__wosA.currentTime=58;
    const before=scale();
    fire('pointerdown','mouse');
    const after=scale();
    fire('pointerup','mouse');
    b.remove();
    return {noBounce,mid,release,before,after};
  });
  assert.ok(press.noBounce && press.mid<1 && Math.abs(press.mid-press.release)<0.001 && Math.abs(press.before-press.after)<0.001,JSON.stringify(press));
  console.log('滑動不誤觸，快速放開和連點接續原本的比例');
  await page.evaluate(()=>WarmthOS.nav('Memory.html',{mode:'tab'}));
  await settle(1);
  assert.ok(await page.locator('.wos-win.top iframe').first().getAttribute('src').then(src=>src.includes('Memory')));
  await home();
  assert.deepEqual(await open('veil',true),['',155]);
  await settle(1);
  await home();
  // The desktop shares the boot artwork, but an entering app must not
  // inherit that layer's full-screen inset, background or stacking context.
  for (const width of [768,1440]) {
    await page.setViewportSize({width,height:960});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const start=await page.evaluate(()=>{
      localStorage.setItem('warmth.lowpower','1');
      WarmthOS.nav('Settings.dc.html');
      const win=document.querySelector('.wos-win.top');
      const r=win.getBoundingClientRect();
      const animation=win.getAnimations()[0];
      return {x:r.left,y:r.top,background:getComputedStyle(win).backgroundColor,
        entering:win.classList.contains('wos-entering'),splash:win.classList.contains('wos-opening'),
        start:animation?.startTime,duration:animation?.effect.getTiming().duration};
    });
    assert.ok(start.entering && !start.splash && start.duration===155 && Number.isFinite(start.start),JSON.stringify(start));
    await settle(1);
    const final=await page.locator('.wos-win.top').evaluate(win=>{
      const r=win.getBoundingClientRect();
      return {x:r.left,y:r.top,background:getComputedStyle(win).backgroundColor};
    });
    assert.deepEqual(final,{x:start.x,y:start.y,background:start.background});
    await home();
  }
  console.log('平板與桌面快取視窗有確定的開始時間，動畫結束時位置和底色保持一致');
  assert.deepEqual(await open('off'),['']);
  await home();
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.deepEqual(await open('veil'),['']);
  await home();
  await page.emulateMedia({reducedMotion:'no-preference'});
  assert.deepEqual(await open('classic'),['',345]);
  await home();
  await page.evaluate(()=>{
    WarmthOS.nav('Settings.dc.html',{from:{x:50,y:80,w:54,h:54}});
    WarmthOS.home();
  });
  await settle(0);
  assert.equal(await page.locator('.wos-win.top').count(),1);
  assert.deepEqual(errors,[]);
  console.log('光幕、分頁切換、快速返回、省電、關閉、減少動態與經典滑動皆通過');
} finally { await browser.close(); srv.close(); }

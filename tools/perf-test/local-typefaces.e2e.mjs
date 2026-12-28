// Real desktop widgets and built-in pages. No remote font traffic or user storage.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser({width:390,height:844});
const errors=[];
try {
  page.setDefaultTimeout(30000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack||e.message);});
  await page.addInitScript(()=>{
    if (top!==window || !location.protocol.startsWith('http')) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_display',login:'fixture',nick:'字型測試'}));
  });
  const requested=[];
  page.on('request',request=>{
    const url=new URL(request.url());
    if (request.resourceType()==='font'||/^fonts\./.test(url.hostname)||url.pathname.includes('/fonts/'))
      requested.push(url);
  });
  const external=()=>requested.filter(u=>u.origin!==base).map(u=>u.hostname);
  const count=path=>requested.filter(u=>u.pathname===path).length;

  // The first round-face stylesheet fails. Typing or repainting must not
  // spin on a broken asset, and reconnecting must be enough to recover.
  let attempts=0;
  await page.route('**/chizu/fonts/huninn.css',async route=>{
    if (++attempts===1) await route.fulfill({status:503,body:''});
    else await route.continue();
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const getFrame=async p=>{
    const el=page.locator('.wos-win.ready.top[data-page="'+p+'"] iframe');
    const frame=await (await el.elementHandle()).contentFrame();
    await frame.waitForFunction(()=>!!window.WOS?.instance()?.state);
    await frame.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    return frame;
  };
  const desktop=await getFrame('Home');
  assert.deepEqual(external(),[]);
  assert.equal(attempts,0);
  for (const p of ['Main','Settings','Notes']) {
    await page.evaluate(p=>WarmthOS.nav(p+'.dc.html'),p);
    await getFrame(p);
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving,.wos-slash'));
  }
  assert.deepEqual(external(),[]);
  assert.equal(count('/chizu/fonts/iansui.css'),0);
  assert.equal(count('/os/fonts/warmth-serif-400.woff2'),0);

  await desktop.evaluate(()=>{
    const i=WOS.instance();
    if(!i.state.wl.length) i.wAdd('clock','s');
  });
  await desktop.waitForFunction(()=>WOS.instance().state.wl.length>0);
  const select=font=>desktop.evaluate(font=>{
    const i=WOS.instance();
    i.wSt(i.state.wl[0].id,{f:font});
  },font);
  const failed=page.waitForResponse(r=>r.url().endsWith('/huninn.css')&&r.status()===503);
  await select('round');
  await failed;
  await desktop.waitForFunction(()=>!document.querySelector('link[href$="/huninn.css"]'));
  for(const f of ['sans','round','round']) await select(f);
  assert.equal(attempts,1);
  await desktop.evaluate(()=>window.dispatchEvent(new Event('online')));
  const check=async(file,font)=>{
    await desktop.waitForFunction(name=>document.querySelector('link[href$="/'+name+'.css"]')?.sheet!=null,file);
    const loaded=await desktop.evaluate(async font=>{
      const faces=await document.fonts.load('16px '+font,'溫暖');
      return faces.length>0&&faces.every(f=>f.status==='loaded');
    },font);
    assert.equal(loaded,true,font);
  };
  await check('huninn','Huninn');
  assert.equal(attempts,2);
  await select('hand');
  await check('iansui','Iansui');
  await select('serif');
  await desktop.waitForFunction(()=>[...document.fonts].some(f=>f.family.includes('Noto Serif TC')));
  await select('hand');
  assert.equal(count('/chizu/fonts/iansui.css'),1);
  await select('round');
  assert.equal(attempts,2);

  for (const p of ['Mood','Letters','Closet','Clock']) {
    await page.evaluate(p=>WarmthOS.nav(p+'.dc.html'),p);
    await getFrame(p);
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving,.wos-slash'));
  }
  assert.deepEqual(external(),[]);
  assert.deepEqual(errors,[]);
  console.log('✓ 桌面等八個頁面不連外讀字型，手寫、圓體按需載入，斷線恢復只重試失敗的字型');
} finally {
  await browser.close();
  srv.close();
}

// Local-only 503s in the real desktop and conversation list. Keep native
// taps available, retry only when appropriate and never replay an old tap.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
let fail=true,attempts=0;
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{
  mobileTouch:true,
  serve(req,res,file){
    if(file!=='os/context-menu.js')return false;
    attempts++;
    res.setHeader('Cache-Control','no-store');
    if(!fail)return false;
    res.writeHead(503,{'content-type':'text/javascript'}).end();
    return true;
  }
});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(40000);
try {
  await page.addInitScript(()=>{
    // Exercise the actual speculative loader also on browser profiles that
    // would normally suppress it because of device memory or connection.
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
    if(window!==top)return;
    localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:'fast',preload:true}));
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.livewall','off');
    localStorage.setItem('warmth.ost','{"on":false}');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_menus',login:'local',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  const online=frame=>frame.evaluate(()=>{
    for(let i=0;i<6;i++)window.dispatchEvent(new Event('online'));
  });
  const loaded=frame=>frame.waitForFunction(()=>window.WOS && document.querySelector('[data-icon-menus=ready]'));
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  const icon=home.locator('[data-app=chat] .app').first();
  await icon.waitFor();
  await page.evaluate(()=>{
    const {db}=YWVecMemApp,stamp=Date.now();
    db.tx(()=>{
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('menu-person','晴河','custom','{}',?,?)",stamp,stamp);
      db.run("INSERT INTO conversations(id,type,members,last_message_at,created_at) VALUES('menu-room','direct',?,?,?)",JSON.stringify(['menu-person']),stamp+1,stamp);
    });
  });
  const initial=attempts;
  assert.ok(initial>=1 && initial<=2,'first request count '+initial);
  await page.waitForTimeout(1800);
  assert.ok(attempts<=2,'unbounded retries while unavailable '+attempts);
  assert.equal(await home.locator('[data-icon-menus=ready]').count(),0);
  // Still enter the chat list with normal touch. Do not reload Home.
  await icon.tap();
  await page.locator('.wos-win.top.ready[data-page="Main"]').waitFor();
  const main=page.frames().find(f=>f.url().includes('/Main.dc.html'));
  await main.waitForFunction(()=>window.WXM?.kit && window.YWQL &&
    window.WOS?.instance()?.__live?.keyOfConv?.['menu-room'] &&
    document.querySelector('[data-wx="open"][data-k]'));
  await page.waitForTimeout(1800);
  assert.deepEqual(errors,[],'an offline module must not reject out of the chat window');
  const before=attempts;
  assert.ok(before>=2 && before<=4,'duplicate module requests '+before);
  const row=main.locator('[data-wx="open"][data-k]').first();
  const key=await row.getAttribute('data-k');
  assert.ok(key);
  assert.ok((await row.innerText()).length);
  // The existing inbox preloads Moments only after the page goes idle.
  // Its code may mount while still hidden. Its menu must wait.
  assert.equal(await page.evaluate(()=>WarmthFluid.policy.preload),true);
  const nested='.wos-nest iframe[title="Moments"]';
  await main.waitForFunction(sel=>document.querySelector(sel)?.contentWindow?.WOS?.instance()?.__live!=null,nested);
  const moments=page.frames().find(f=>f.url().includes('/Moments.dc.html'));
  assert.ok(moments);
  await page.waitForTimeout(1050);
  assert.equal(attempts,before,'no indefinite retries');
  fail=false;
  await online(home);
  await page.waitForTimeout(300);
  assert.equal(attempts,before,'a hidden desktop must not retry');
  await online(main);
  await main.waitForFunction(()=>window.WOS?.contextMenus);
  await main.evaluate(()=>{WOS.contextMenus().then(()=>{window.menuAvailable=true;});});
  await main.waitForFunction(()=>window.menuAvailable);
  assert.equal(attempts,before+1,'duplicate reconnect');
  assert.equal(await main.locator('dialog.warmth-context[open]').count(),0);
  await row.press('Shift+F10');
  const menu=main.getByRole('menu');
  await menu.waitFor();
  assert.equal(await menu.count(),1);
  assert.equal(await row.getAttribute('data-k'),key);
  await main.getByRole('menu').press('Escape');
  await menu.waitFor({state:'hidden'});
  await online(main);
  assert.equal(attempts,before+1,'ready menu fetched again');
  await online(moments);
  await page.waitForTimeout(150);
  assert.equal(attempts,before+1,'speculative frame retried');
  await main.evaluate(()=>WOS.openNested('Moments'));
  await main.locator('.wos-nest.ready.on').waitFor();
  await moments.waitForFunction(()=>typeof WOS.instance()?.unregisterMoment==='function');
  assert.equal(attempts,before+2,'visible feed must acquire its own menu');
  await main.evaluate(()=>WOS.closeNested());
  await main.locator('.wos-nest.ready.on').waitFor({state:'hidden'});
  await page.evaluate(()=>WarmthOS.back());
  await loaded(home);
  await icon.press('Shift+F10');
  await home.getByRole('menu').waitFor();
  assert.equal(await home.getByRole('menu').count(),1);
  assert.equal(attempts,before+3);
  assert.deepEqual(errors,[]);
  console.log('Desktop and chat menus recovered in place',{before,attempts});
} finally {
  await browser.close();
  srv.close();
}

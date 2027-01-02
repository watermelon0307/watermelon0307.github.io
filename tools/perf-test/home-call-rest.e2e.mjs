// Test the Home call sheet, not the provider. Exercise the local incoming
// route without opening the contacts list, calling anybody or using a mic.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,context,page,base,srv}=await localBrowser();
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    }))localStorage.setItem(key,value);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  const wait=fn=>home.waitForFunction(fn,null,{timeout:12000});
  const overlay=home.locator('#dc-root #cvroot');
  await wait(()=>!!window.WOS?.instance()?.wosPhone);
  const resting=()=>overlay.evaluate(el=>{
    const backdrop=el.querySelector('.breathe');
    return {nodes:el.querySelectorAll('*').length,
      controls:el.querySelectorAll('input,button').length,
      animations:backdrop?.getAnimations?.().length||0,
      state:getComputedStyle(backdrop).animationPlayState,
      visibility:el.dataset.callVisibility,phone:!!WOS.instance().state.phone};
  });
  const before=await resting();
  console.log('Idle call sheet',before);
  assert.equal(before.controls,0);
  assert.equal(before.animations,0);
  assert.equal(before.visibility,'hidden');
  assert.equal(before.state,'paused');
  assert.equal(before.phone,false);
  await overlay.evaluate(el=>{
    window.callShell=el;
    WOS.instance().incoming(null);
  });
  const accept=overlay.locator('[aria-label="接聽"]');
  await accept.waitFor();
  assert.equal(await overlay.locator('#qmin').count(),1);
  assert.ok(await overlay.evaluate(el=>el===window.callShell && el.dataset.callVisibility==='visible'));
  const first=await overlay.locator('#qmin').elementHandle();
  // Redial on the first close commit, including under CPU pressure.
  await home.evaluate(()=>new Promise((resolve,reject)=>{
    const root=window.callShell, inst=WOS.instance();
    const observer=new MutationObserver(()=>{
      if(root.dataset.callVisibility!=='hidden')return;
      observer.disconnect();
      if(!root.querySelector('#qmin'))return reject(Error('lost the return transition'));
      inst.incoming(null);
      resolve();
    });
    observer.observe(root,{attributes:true,attributeFilter:['data-call-visibility']});
    root.querySelector('[aria-label="拒絕"]').click();
  }));
  await wait(()=>WOS.instance().state.call?.phase==='ring' &&
    window.callShell.dataset.callVisibility==='visible');
  await accept.evaluate(el=>el.click());
  await wait(()=>WOS.instance().state.call?.phase==='live');
  await page.waitForTimeout(680);
  assert.ok(await first.evaluate(el=>el.isConnected && document.querySelector('#cvroot #qmin')===el));
  await first.dispose();
  await overlay.locator('[aria-label="掛斷"]').evaluate(el=>el.click());
  await wait(()=>!WOS.instance().state.call && !window.callShell.querySelector('#qmin'));
  assert.deepEqual(await resting(),before);
  assert.ok(await overlay.evaluate(el=>el===window.callShell));
  await home.evaluate(()=>WOS.instance().incoming(null));
  await accept.waitFor();
  await overlay.locator('[aria-label="拒絕"]').evaluate(el=>el.click());
  await wait(()=>!WOS.instance().state.call && !window.callShell.querySelector('#qmin'));
  assert.deepEqual(await resting(),before);
  assert.deepEqual(errors,[]);
  console.log('✓ Closed, reopened during transition, answered and reclaimed the Home call controls');
} finally {await context.close();await browser.close();srv.close();}

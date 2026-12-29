// The document clock is fixed during a frame, while performance.now() runs.
// Model one busy tap. A resumed app must already be visible and hit-testable
// on that frame, without throwing away the rest of the transition.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const errors=[];
try {
  page.setDefaultTimeout(30000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'resume',login:'fixture',nick:'視窗切換測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const ready=()=>page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Notes"]') &&
    !document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
  await ready();
  for (const mode of ['auto','off','reduce']) {
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>WarmthOS.depth===0 && document.querySelector('.wos-win.warm[data-page="Notes"]'));
    await page.emulateMedia({reducedMotion:mode==='reduce'?'reduce':'no-preference'});
    const result=await page.evaluate(mode=>new Promise(resolve=>{
      if (mode==='off') localStorage.setItem('warmth.fx.trans','off');
      else localStorage.removeItem('warmth.fx.trans');
      const node=document.querySelector('.wos-win.warm[data-page="Notes"]');
      const frame=node.querySelector('iframe'), doc=frame.contentDocument;
      requestAnimationFrame(()=>{
        const until=performance.now()+28;
        while(performance.now()<until){} // only in this test
        const opened=WarmthOS.nav('Notes.dc.html');
        const style=getComputedStyle(node);
        const alpha=Number(style.opacity);
        const a=node.getAnimations().find(animation=>animation.effect?.getKeyframes()?.[0]?.opacity==='0');
        const top=node.matches('.top.ready:not(.hid,.pre,.warm)');
        const hit=document.elementFromPoint(innerWidth/2,innerHeight/2)===frame;
        const same=doc===frame.contentDocument;
        const phase=a ? a.currentTime/a.effect.getTiming().duration : null;
        resolve({mode,opened,top,hit,same,alpha,phase});
      });
    }),mode);
    console.log(result);
    assert.ok(result.opened && result.top && result.hit && result.same);
    if (mode==='auto') {
      assert.ok(result.phase>0 && result.phase<=.33);
      assert.ok(result.alpha>.5 && result.alpha<1);
    } else {
      assert.equal(result.phase,null);
      assert.equal(result.alpha,1);
    }
    await ready();
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  srv.close();
}

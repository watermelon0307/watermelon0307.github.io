// Start with the real shell, where pointer and keyboard gestures also
// initialize audio. Repeatedly switch pages without synthetic media APIs.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const mode=process.env.NAV_GESTURE||'mouse';
assert.ok(['mouse','tap','key'].includes(mode));
const {srv,browser,page,base}=await localBrowser(undefined,[],{mobileTouch:mode==='tap'});
const errors=[];
try{
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1']) localStorage.setItem(key,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'profile_local',login:'demo',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
  assert.equal(await page.evaluate(()=>WarmthOST.state.on),true);
  // Deliberately keep the pointer inside the mobile viewport after activation.
  // The driver button itself never issues a call or starts a track.
  await page.evaluate(()=>{
    const b=document.createElement('button');
    b.id='activate-test';
    b.textContent='啟動測試';
    b.style='position:fixed;inset:182px auto auto 149px;width:95px;height:49px;z-index:2147483647';
    document.body.appendChild(b);
  });
  const button=page.locator('#activate-test');
  if(mode==='tap')await button.tap();
  if(mode==='mouse')await button.click();
  if(mode==='key')await button.press('Enter');
  await button.evaluate(el=>el.remove());
  const states=[];
  for(const name of ['Settings.dc.html#look','Widgets.html','Main.dc.html','Widgets.html','Main.dc.html']){
    const state=await page.evaluate(target=>{
      WarmthOS.nav(target);
      return target.split('.')[0];
    },name);
    await page.waitForFunction(p=>WarmthOS.current===p&&document.querySelector('.wos-win.top.ready[data-page="'+p+'"] iframe')
      &&!document.querySelector('.wos-moving,.wos-slash'),state,{timeout:30000});
    await page.waitForFunction(p=>{
      const s=WarmthOST.state;
      return s.page===p && s.playing && !s.waiting && s.at>0;
    },state,{timeout:12000});
    states.push(await page.evaluate(()=>{
      const {on,page,waiting,playing,block,at}=WarmthOST.state;
      return {on,page,waiting,playing,block,at:at>0};
    }));
  }
  console.log('Transitions',mode,JSON.stringify(states));
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page=Main] iframe')?.contentWindow?.YWQuickChat);
  assert.deepEqual(states.map(s=>s.page),['Settings','Widgets','Main','Widgets','Main']);
  assert(states.every(s=>s.on&&s.playing&&s.at&&!s.waiting));
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  srv.close();
}

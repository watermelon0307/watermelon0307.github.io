// Layout reads in the real Home frame. No remote services or user data.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,srv,base}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
    for (const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:'ultra'}));
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_motion',login:'local-motion',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  page.setDefaultTimeout(25000);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  const settled=depth=>page.waitForFunction(n=>window.WarmthOS?.depth===n &&
    document.querySelector('.wos-win.ready.top') && !document.querySelector('.wos-moving,.wos-slash'),depth);
  await settled(0);
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  assert.ok(home);
  await home.waitForFunction(()=>window.WOS?.go && document.querySelector('.hl-btn:not(.hl-manor)'));
  const open=async(mode,low='0')=>{
    await home.evaluate(value=>localStorage.setItem('warmth.lowpower',value),low);
    await page.waitForFunction(expected=>WarmthFluid.policy.motion===expected,
      low==='0' && !await page.evaluate(()=>matchMedia('(prefers-reduced-motion:reduce)').matches));
    const info=await home.evaluate(([mode,low])=>{
      const k='warmth.fx.trans';
      if(mode) localStorage.setItem(k,mode); else localStorage.removeItem(k);
      const button=document.querySelector('.hl-btn:not(.hl-manor)');
      const rect=button.getBoundingClientRect;
      let reads=0;
      button.getBoundingClientRect=function(){reads++;return rect.call(this);};
      try {
        WOS.go('Settings',button);
        const win=top.document.querySelector('.wos-win.top');
        const a=win.getAnimations().find(anim=>anim.constructor.name==='Animation');
        return {mode,low,reads,page:win.dataset.page,duration:a?.effect?.getTiming().duration,
          start:a?.startTime,now:top.performance.now()};
      } finally {delete button.getBoundingClientRect;}
    },[mode,low]);
    assert.equal(info.page,'Settings');
    await settled(1);
    await page.evaluate(()=>{WarmthOS.home();});
    await settled(0);
    return info;
  };
  const results=[];
  for (const params of [['off'],['classic'],['classic','1'],['veil'],['']]) results.push(await open(...params));
  await page.emulateMedia({reducedMotion:'reduce'});
  results.push(await open('classic'));
  console.log('Home navigation',JSON.stringify(results));
  assert.deepEqual(results.map(r=>r.reads),[0,1,0,0,0,0]);
  assert.deepEqual(results.map(r=>r.duration),[undefined,410,undefined,430,155,undefined]);
  assert.ok(results.slice(2,5).filter(r=>r.duration===155).every(r=>Number.isFinite(r.start)&&r.start<=r.now+2));
  assert.deepEqual(errors,[]);
  console.log('✓ Only a classic zoom measures the launch control. Fade, reduced motion and explicit effects preserved.');
} finally {
  await browser.close();
  srv.close();
}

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
  const cold=await open('');
  assert.equal(cold.duration,155);
  assert.equal(cold.reads,0);
  const results=[];
  for (const params of [['off'],['classic'],['classic','1'],['veil'],['']]) results.push(await open(...params));
  // The automatic in-place handover shares the same timing. Observe
  // real animations even when a cached tab finishes between two frames.
  await page.evaluate(()=>{
    const animate=Element.prototype.animate;
    window.tabTimings=[];
    Element.prototype.animate=function(frames,options){
      const a=animate.call(this,frames,options);
      if(this.classList.contains('wos-win') && this.classList.contains('wos-entering')){
        const page=this.dataset.page;
        queueMicrotask(()=>window.tabTimings.push({page,duration:a.effect.getTiming().duration,
          start:a.startTime,now:performance.now()}));
      }
      return a;
    };
    window.undoAnimationProbe=()=>{Element.prototype.animate=animate;};
    WarmthOS.nav('Settings.dc.html');
  });
  await settled(1);
  const settings=page.frames().find(f=>f.url().includes('Settings.dc.html'));
  for(const url of ['Forum.dc.html','Settings.dc.html']){
    await page.evaluate(url=>WarmthOS.nav(url,{mode:'tab'}),url);
    await settled(1);
  }
  const timings=await page.evaluate(()=>{
    window.undoAnimationProbe();
    return window.tabTimings;
  });
  assert.equal(page.frames().find(f=>f.url().includes('Settings.dc.html')),settings);
  assert.deepEqual(timings.map(t=>[t.page,t.duration]),[['Settings',68],['Forum',155],['Settings',68]]);
  assert.ok(timings.every(t=>Number.isFinite(t.start) && t.start<=t.now+2));
  await page.evaluate(()=>WarmthOS.home());
  await settled(0);
  await page.emulateMedia({reducedMotion:'reduce'});
  results.push(await open('classic'));
  console.log('Home navigation',JSON.stringify(results));
  assert.deepEqual(results.map(r=>r.reads),[0,1,0,0,0,0]);
  assert.deepEqual(results.map(r=>r.duration),[undefined,410,undefined,430,68,undefined]);
  assert.ok(Number.isFinite(results[4].start)&&results[4].start<=results[4].now+2);
  assert.deepEqual(errors,[]);
  console.log('✓ Only a classic zoom measures the launch control. Fade, reduced motion and explicit effects preserved.');
} finally {
  await browser.close();
  srv.close();
}

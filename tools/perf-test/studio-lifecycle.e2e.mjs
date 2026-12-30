// Exercise the live carousel, keyboard focus and cross-frame storage events.
// Use the actual visibility hooks. No clock scaling or forced CSS states.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,context,page,base,srv}=await localBrowser();
try {
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    if(window===top){
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      sessionStorage.setItem('warmth.intro.session','1');
      for(const [key,value] of Object.entries({
        'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
        'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
        yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
      }))localStorage.setItem(key,value);
    }
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&WarmthOS.visible,null,{timeout:45000});
  const home=page.frames().find(f=>f.url().includes('/Home.dc'));
  await home.waitForSelector('.hroot.wdef');
  await home.evaluate(()=>{
    const start=window.setTimeout, cancel=window.clearTimeout, timers=new Set();
    const animations=Element.prototype.getAnimations;
    const probe=window.ambientProbe={pending:()=>timers.size,reads:0};
    // Keep a reference to the last callback to reproduce a callback already
    // queued by the browser at the point a window becomes covered.
    window.setTimeout=function(fn,ms,...args){
      if(ms!==12000||fn?.name!=='settle')return start(fn,ms,...args);
      probe.late=fn;
      const id=start(()=>{timers.delete(id);fn(...args);},ms);
      timers.add(id);
      return id;
    };
    window.clearTimeout=function(id){timers.delete(id);return cancel(id);};
    Element.prototype.getAnimations=function(...args){
      if(this.matches('.tw'))probe.reads++;
      return animations.apply(this,args);
    };
  });
  const checkHome=async (events,expected)=>{
    const result=await home.evaluate(events=>{
      for(const e of events){
        if(e==='pointerdown')document.dispatchEvent(new PointerEvent(e));
        else if(e.startsWith('page'))window.dispatchEvent(new PageTransitionEvent(e,{persisted:true}));
        else window.dispatchEvent(new CustomEvent(e));
      }
      const p=window.ambientProbe;
      const before=p.reads;
      if(!p.pending())p.late();
      return [p.pending(),p.reads-before];
    },events);
    assert.deepEqual(result,[expected,0],events.join(','));
  };
  await checkHome(['pointerdown','pointerdown'],1);
  await checkHome(['wos:park','pointerdown'],0);
  await checkHome(['wos:unpark'],1);
  await checkHome(['pagehide','pointerdown'],0);
  await checkHome(['pageshow'],1);
  await page.evaluate(()=>WarmthOS.nav('Studio.dc.html#tone'));
  await page.frameLocator('iframe[src*="Studio.dc"]').locator('[data-tone="aero"]').waitFor();
  const studio=page.frames().find(f=>f.url().includes('/Studio.dc'));
  await home.waitForFunction(()=>document.documentElement.classList.contains('wos-covered'));
  await checkHome([],0);
  await checkHome(['pointerdown'],0);
  console.log('Covered, parked and page-hidden Home keep zero pending ambient timers and perform zero stale style reads');

  const hint=page.locator('.ywt-hint [data-h="x"]');
  if(await hint.isVisible())await hint.click();
  const applied=async key=>{
    for(const frame of [studio,page,home])await frame.waitForFunction(
      k=>document.documentElement.dataset.wosTone===k,key);
    assert.equal(await studio.locator('[data-tone][aria-checked=true]').getAttribute('data-tone'),key);
  };
  const events=await studio.evaluate(()=>{
    window.localTones=[];
    window.addEventListener('storage',ev=>{
      if(!ev.isTrusted&&ev.key==='warmth.ui.tone')window.localTones.push(localStorage.getItem(ev.key));
    });
    const select=k=>document.querySelector('[data-tone="'+k+'"]').click();
    for(const k of ['aero','mint','amber','ocean'])select(k);
    return [localStorage.getItem('warmth.ui.tone'),document.querySelector('[data-tone][aria-checked=true]').dataset.tone];
  });
  assert.deepEqual(events,['ocean','ocean']);
  await applied('ocean');
  assert.deepEqual(await studio.evaluate(()=>window.localTones),['ocean']);
  await studio.evaluate(()=>{
    document.querySelector('[data-tone="aero"]').click();
    // Change the preference from a different same-origin document while
    // Studio is still processing this task. The native storage event must win.
    top.localStorage.setItem('warmth.ui.tone','graphite');
    top.dispatchEvent(new StorageEvent('storage',{key:'warmth.ui.tone'}));
  });
  await applied('graphite');
  assert.deepEqual(await studio.evaluate(()=>window.localTones),['ocean']);
  console.log('Four picks saved the final value immediately and sent one local update. An external change won the race.');

  const toggle=()=>studio.locator('#sdsheet > button').first().click();
  const settled=up=>studio.waitForFunction(up=>{
    const pv=document.getElementById('sdpv'), sh=document.getElementById('sdsheet');
    return sh.dataset.expanded===String(up) &&
      !sh.getAnimations().some(a=>a.transitionProperty==='top') &&
      getComputedStyle(pv).visibility===(up?'hidden':'visible') &&
      Array.from(pv.querySelectorAll('.pvf')).every(el=>getComputedStyle(el).contentVisibility===(up?'hidden':'visible'));
  },up,{timeout:6000}).catch(async error=>{
    console.error('Waiting for sheet expansion',up,await studio.evaluate(()=>{
      const pv=document.getElementById('sdpv'), sh=document.getElementById('sdsheet');
      return {expanded:sh.dataset.expanded,covered:pv.dataset.covered,top:sh.getBoundingClientRect().top,
        visible:getComputedStyle(pv).visibility,
        phones:Array.from(pv.querySelectorAll('.pvf'),el=>getComputedStyle(el).contentVisibility),
        animations:sh.getAnimations().map(a=>a.transitionProperty)};
    }));
    throw error;
  });
  for(const width of [390,820,1365]){
    await page.setViewportSize({width,height:width===820?1060:844});
    // WebKit can resize the top viewport one frame before the Studio
    // iframe. The same centred slide has different pixel offsets at
    // phone and tablet widths. Take the baseline in the new layout.
    await studio.waitForFunction(w=>Math.abs(innerWidth-w)<=1,width);
    if(await studio.locator('#sdsheet').getAttribute('data-expanded')==='true')await toggle();
    await settled(false);
    const before=await studio.evaluate(()=>{
      const pv=document.getElementById('sdpv');
      window.livePreview=pv.querySelector('.scr');
      const target=pv.children[1];
      window.liveSlide=target;
      pv.scrollTo({left:target.offsetLeft-(pv.clientWidth-target.offsetWidth)/2,behavior:'instant'});
      return pv.scrollLeft;
    });
    await toggle();
    await settled(true);
    const occluded=await studio.evaluate(()=>{
      const pv=document.getElementById('sdpv'), sh=document.getElementById('sdsheet');
      const a=pv.getBoundingClientRect(), b=sh.getBoundingClientRect();
      const css=getComputedStyle(sh);
      return [b.top<=a.top && b.bottom>=a.bottom && b.left<=a.left && b.right>=a.right,
        css.backgroundColor.startsWith('rgb('),css.backdropFilter==='none',
        !pv.querySelector('.pvf').checkVisibility({visibilityProperty:true})];
    });
    assert.deepEqual(occluded,[true,true,true,true]);
    await toggle();
    await settled(false);
    assert.ok(await studio.evaluate(x=>{
      const pv=document.getElementById('sdpv');
      const slide=pv.children[1];
      const center=slide.offsetLeft-(pv.clientWidth-slide.offsetWidth)/2;
      return window.livePreview===pv.querySelector('.scr') && window.liveSlide===slide &&
        Math.abs(pv.scrollLeft-center)<=1 &&
        pv.querySelector('.pvf').checkVisibility({visibilityProperty:true}) && Math.abs(pv.scrollLeft-x)<=1;
    },before),'same live carousel and scroll position after uncovering at '+width);
    await studio.evaluate(()=>{
      const b=document.querySelector('#sdsheet > button');
      for(let i=0;i<4;i++)b.click();
    });
    await settled(false);
    console.log('Carousel preserved at',width,'px');
  }
  await page.evaluate(()=>WarmthOS.home());
  await home.waitForFunction(()=>!document.documentElement.classList.contains('wos-covered'));
  await checkHome(['pointerdown'],1);
  assert.deepEqual(errors,[]);
} finally {await context.close();await browser.close();srv.close();}

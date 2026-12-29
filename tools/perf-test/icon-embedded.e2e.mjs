// Use the actual shell and local documents. No external accounts or app actions.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
page.setDefaultTimeout(25000);
page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
try{
  await page.addInitScript(()=>{
    if(window===top)return;
    const p=Storage.prototype,set=p.setItem,remove=p.removeItem;
    window.probe={writes:0,removals:0,deny:false,failures:0};
    p.setItem=function(key,val){
      if(key==='warmth.icons.draft'){
        if(probe.deny){probe.failures++;throw new DOMException('storage full','QuotaExceededError');}
        probe.writes++;
      }
      return set.call(this,key,val);
    };
    p.removeItem=function(key){
      if(key==='warmth.icons.draft')probe.removals++;
      return remove.call(this,key);
    };
  });
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.studio.hint.v1','1');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_embedded',login:'local',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const settle=()=>page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  const launch=async (url,name=url.split('.')[0])=>{
    await settle();
    await page.evaluate(u=>WarmthOS.nav(u),url);
    await page.locator('.wos-win.top.ready[data-page='+name+'] iframe').waitFor();
    await settle();
  };
  const frameOf=()=>page.frames().find(f=>f.url().includes('/IconStudio.html'));
  await launch('Studio.dc.html#icons');
  await page.frameLocator('iframe[src*="Studio.dc"]').locator('#sdtool-icons').waitFor();
  const studio=page.frames().find(f=>f.url().includes('Studio.dc.html'));
  const f=frameOf();
  await f.waitForFunction(()=>!!window.WarmthTool);
  const button=f.locator('[data-style][aria-pressed=false]').first();
  await f.evaluate(()=>{probe.deny=true;});
  const style=await button.getAttribute('data-style');
  // Wait for the editor's own icon image refresh and sheet transition.
  await f.evaluate(()=>WarmthIcons.images.all());
  await studio.evaluate(()=>Promise.allSettled(document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations===1).map(a=>a.finished)));
  await f.evaluate(()=>{
    window.firstTarget='';
    document.addEventListener('pointerdown',e=>{window.firstTarget=e.target.closest('[data-style]')?.dataset.style;},{once:true});
  });
  await button.tap();
  assert.equal(await f.evaluate(()=>window.firstTarget),style,'touch reaches the intended icon, not the parent toolbar');
  for (const [frame,id] of [[studio,'sdroot'],[f,'isroot']]) {
    assert.ok(await frame.evaluate(id=>{
      const root=document.getElementById(id);
      return !root.scrollLeft && !root.scrollTop && (!CSS.supports('overflow','clip') || getComputedStyle(root).overflow==='clip');
    },id),'only the inner list may scroll');
  }
  await f.waitForFunction(()=>probe.failures>0,null,{polling:100});
  assert.ok(await studio.evaluate(()=>!!window.__wosKeep?.()));
  await launch('Clock.dc.html');
  await launch('Album.html');
  assert.equal(f.isDetached(),false);
  await f.evaluate(()=>{probe.deny=false;});
  await launch('Studio.dc.html#icons');
  await f.waitForFunction(()=>!!localStorage.getItem('warmth.icons.draft'),null,{polling:100});
  assert.equal(await f.evaluate(()=>JSON.parse(localStorage.getItem('warmth.icons.draft')).cfg.style),style);
  assert.equal(await studio.evaluate(()=>!!window.__wosKeep?.()),false);
  assert.deepEqual(errors,[]);
  console.log('✓ embedded icon draft keeps parent alive during storage failure and releases on recovery');
}finally{
  await browser.close();
  srv.close();
}

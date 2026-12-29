// Use the actual shell and local documents. No external accounts or app actions.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
page.setDefaultTimeout(25000);
page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_multitask',login:'local',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const top=()=>page.evaluate(()=>WarmthOS.current);
  const settle=()=>page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  const launch=async (url,name=url.split('.')[0])=>{
    await settle();
    await page.evaluate(u=>WarmthOS.nav(u),url);
    await page.locator('.wos-win.top.ready[data-page='+name+'] iframe').waitFor();
    await settle();
  };
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  const hint=home.locator('.ywhc.on');
  await hint.waitFor();
  // Count the actual layout and CSS work, not the displayed timer value.
  const instrument=()=> {
    const stats=window.idleStats={scans:0,anchors:0};
    const list=document.getAnimations?.bind(document);
    if (list) document.getAnimations=(...args)=>{stats.scans++;return list(...args);};
    const fromPoint=Document.prototype.elementFromPoint;
    Document.prototype.elementFromPoint=function(...args){stats.anchors++;return fromPoint.apply(this,args);};
  };
  await page.evaluate(instrument);
  await home.evaluate(instrument);
  const sample=async(frame)=>{
    await page.waitForTimeout(1200);
    await Promise.all([frame,page].map(view=>view.evaluate(()=>{idleStats.scans=idleStats.anchors=0;})));
    await page.waitForTimeout(3900);
    return [await frame.evaluate(()=>idleStats.scans),await page.evaluate(()=>idleStats.anchors)];
  };
  const [scans,anchors]=await sample(home);
  console.log('Home: document scans, outer measurements',scans,anchors);
  assert.ok(scans<=1 && anchors<=1);
  await hint.waitFor();
  const layer=await page.evaluateHandle(()=>{
    const box=document.createElement('div');
    box.style.cssText='position:fixed;inset:0;z-index:2147483647';
    document.body.append(box);
    return box;
  });
  await hint.waitFor({state:'hidden'});
  assert.equal(await home.evaluate(()=>localStorage.getItem('warmth.hint.chat.v1')),null);
  await layer.evaluate(box=>box.remove());
  await layer.dispose();
  await hint.waitFor();
  await launch('Settings.dc.html');
  await hint.waitFor({state:'hidden'});
  const settings=page.frames().find(f=>f.url().includes('/Settings.dc.html'));
  await settings.evaluate(instrument);
  await settings.locator('.me-exit').first().waitFor({state:'attached'});
  const [settingsScans]=await sample(settings);
  console.log('Settings: document scans',settingsScans);
  assert.ok(settingsScans<=1);
  assert.equal(await top(),'Settings');
  if(await settings.evaluate(()=>!!(window.CSSAnimation && document.getAnimations))){
    await settings.evaluate(()=>{
      const style=document.createElement('style');
      style.textContent='@keyframes recorePulse{to{color:red}}';
      document.head.append(style);
      const box=document.createElement('div');
      box.id='frame-test';
      box.style.cssText='position:absolute;top:22px;left:10px;opacity:0;pointer-events:none';
      box.innerHTML='<i style="display:block;width:24px;height:16px;animation:recorePulse 2s infinite"></i>';
      document.body.append(box);
    });
    const state=want=>settings.waitForFunction(v=>document.getAnimations().some(a=>a.animationName==='recorePulse'&&a.playState===v),want,{timeout:2500});
    await state('paused');
    await settings.evaluate(()=>{document.getElementById('frame-test').style.opacity='1';});
    await state('running');
    await settings.evaluate(()=>{document.getElementById('frame-test').style.opacity='0';});
    await state('paused');
    await settings.evaluate(()=>document.getElementById('frame-test').remove());
    await settings.waitForFunction(()=>!window.__wosRest.held(),null,{timeout:2500});
  }
  await page.evaluate(()=>WarmthOS.back());
  await hint.waitFor();
  await home.locator('.ywhc.on [data-h=x]').click();
  await hint.waitFor({state:'hidden'});
  assert.ok(await home.evaluate(()=>localStorage.getItem('warmth.hint.chat.v1')));
  assert.deepEqual(errors,[]);
  console.log('✓ No continuous idle scans, overlays suspend an unseen hint, CSS loops react to parent-only changes');
}finally{
  await browser.close();
  srv.close();
}

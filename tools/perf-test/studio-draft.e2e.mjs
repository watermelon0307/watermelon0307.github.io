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
      if(key==='warmth.studio.draft'){
        if(probe.deny){probe.failures++;throw new DOMException('storage full','QuotaExceededError');}
        probe.writes++;
      }
      return set.call(this,key,val);
    };
    p.removeItem=function(key){
      if(key==='warmth.studio.draft')probe.removals++;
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
  await launch('Studio.dc.html#tone');
  const f=page.frames().find(f=>f.url().includes('/Studio.dc.html'));
  await f.waitForFunction(()=>!!window.WOS?.instance()?.state.applied);
  await page.waitForTimeout(750);
  const untouched=await f.evaluate(()=>localStorage.getItem('warmth.tokens'));
  const original=await f.evaluate(()=>WOS.instance().state.tok.btn);
  const style=original==='square'?'pill':'square';
  await f.evaluate(style=>{
    probe.deny=true;
    WOS.instance().edit(t=>{t.btn=style;},'test',{noFork:true});
  },style);
  await f.waitForFunction(()=>probe.failures>0);
  const kept=await f.evaluate(()=>!!window.__wosKeep?.());
  await launch('Clock.dc.html');
  await launch('Album.html');
  console.log('theme storage failure',JSON.stringify({kept,attached:!f.isDetached()}));
  assert.equal(f.isDetached(),false);
  assert.equal(kept,true);
  await f.evaluate(()=>{probe.deny=false;});
  await launch('Studio.dc.html#tone');
  await f.waitForFunction(v=>JSON.parse(localStorage.getItem('warmth.studio.draft'))?.tok?.btn===v,style);
  assert.equal(await f.evaluate(()=>!!window.__wosKeep?.()),false);
  assert.equal(await f.evaluate(()=>localStorage.getItem('warmth.tokens')),untouched);
  assert.equal(await f.evaluate(()=>WOS.instance().state.tok.btn),style);
  // Simulate a different tab editing the device draft after this tab's last successful save.
  const raw=await page.evaluate(()=>{
    const d=JSON.parse(localStorage.getItem('warmth.studio.draft'));
    d.at++;
    d.tok.btn='other-tab';
    const raw=JSON.stringify(d);
    localStorage.setItem('warmth.studio.draft',raw);
    return raw;
  });
  await f.waitForFunction(()=>!!window.__wosKeep?.());
  await f.evaluate(()=>WOS.instance().dropDraft());
  await page.waitForTimeout(850);
  assert.equal(await f.evaluate(()=>WOS.instance().state.tok.btn),original);
  assert.equal(await f.evaluate(()=>localStorage.getItem('warmth.studio.draft')),raw);
  assert.equal(await f.evaluate(()=>!!window.__wosKeep?.()),false);
  assert.deepEqual(errors,[]);
  console.log('✓ theme storage recovery, live preview, discard and stale tab protection');
}finally{
  await browser.close();
  srv.close();
}

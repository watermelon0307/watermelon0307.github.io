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
  const names='warmth.home.labels.v1';
  await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({chat:'<em>Hi</em>'})),names);
  await home.waitForFunction(()=>document.querySelector('.ywhc.on p')?.textContent.includes('<em>Hi</em>'));
  assert.equal(await hint.locator('em').count(),0);
  await page.evaluate(k=>localStorage.removeItem(k),names);
  for (const [locale,name,button,label] of [
    ['en','Chat','Open chat','Dismiss tip'],
    ['ko','채팅','채팅 열기','도움말 닫기'],
    ['ja','チャット','チャットを開く','ヒントを閉じる'],
    ['zh-Hans','聊天','去聊天','关闭提示'],
    ['zh-Hant','聊天','去聊天','關閉提示']
  ]) {
    await page.evaluate(code=>localStorage.setItem('warmth.lang',code),locale);
    await home.waitForFunction(([name,button,label])=>{
      const tip=document.querySelector('.ywhc.on');
      return tip?.querySelector('p').textContent.includes(name) &&
        tip.querySelector('.go').textContent===button && tip.querySelector('.x').getAttribute('aria-label')===label;
    },[name,button,label]);
    await home.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok(true)))));
    assert.ok(await hint.evaluate(el=>{
      const r=el.getBoundingClientRect();return r.x>=0 && r.right<=innerWidth+1 && el.scrollWidth<=el.clientWidth+1;
    }),'no overflow for '+locale);
  }
  console.log('✓ Live hint labels, alias as text and five languages');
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
  assert.ok(await home.evaluate(()=>localStorage.getItem('warmth.hint.chat.offered.v1')));
  await page.waitForTimeout(2600);
  assert.equal(await hint.count(),0,'covering the desktop must not replay the chat prompt');
  assert.equal(await home.locator('.ywhc-pulse').count(),0,'a temporary overlay must not restart the ring');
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
  await page.waitForFunction(()=>WarmthOS.current==='Home');
  await home.evaluate(()=>YWHomeChat.reset());
  await hint.waitFor();
  await home.locator('.ywhc.on [data-h=x]').click();
  await hint.waitFor({state:'hidden'});
  assert.ok(await home.evaluate(()=>localStorage.getItem('warmth.hint.chat.v1')));
  await home.evaluate(()=>YWHomeChat.reset());
  await hint.waitFor();
  const library=home.locator('.hl-btn:not(.hl-manor)');
  const entry=home.locator('.hl-pane.on .hl-app[data-id="chat"]');
  await library.tap();
  await entry.waitFor();
  assert.equal(await home.evaluate(()=>localStorage.getItem('warmth.hint.chat.v1')),null);
  await entry.tap();
  await page.locator('.wos-win.top.ready[data-page="Main"] iframe').waitFor();
  await settle();
  assert.ok(await home.evaluate(()=>localStorage.getItem('warmth.hint.chat.v1')),
    'the library chat button counts, opening the library alone does not');
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>WarmthOS.current==='Home');
  await settle();
  await home.evaluate(()=>{
    const set=Storage.prototype.setItem;
    window.restoreHintWrites=()=>{Storage.prototype.setItem=set;};
    Storage.prototype.setItem=function(k,v){
      if (k==='warmth.hint.chat.v1') throw new DOMException('full','QuotaExceededError');
      return set.call(this,k,v);
    };
    YWHomeChat.reset();
  });
  await hint.waitFor();
  await home.locator('.ywhc.on [data-h=x]').tap();
  await hint.waitFor({state:'hidden'});
  assert.equal(await home.evaluate(()=>localStorage.getItem('warmth.hint.chat.v1')),null);
  await library.tap();
  await home.locator('.hl-pane.on .hl-close').tap();
  // Reopening an overlay schedules the hint after 2.4s on an unseen page.
  await page.waitForTimeout(3100);
  assert.equal(await home.evaluate(()=>YWHomeChat.shown()),false,'quota must not cause a repeated prompt');
  await home.evaluate(()=>{restoreHintWrites();YWHomeChat.reset();});
  await hint.waitFor();
  await home.locator('.ywhc.on [data-h=x]').tap();
  assert.ok(await home.evaluate(()=>localStorage.getItem('warmth.hint.chat.v1')));
  assert.deepEqual(errors,[]);
  console.log('✓ No continuous idle scans, overlays suspend an unseen hint, CSS loops react to parent-only changes');
}finally{
  await browser.close();
  srv.close();
}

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
  const dialog=page.locator('dialog.wos-sw');
  const top=()=>page.evaluate(()=>WarmthOS.current);
  const settle=()=>page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  const launch=async (url,name=url.split('.')[0])=>{
    await settle();
    await page.evaluate(u=>WarmthOS.nav(u),url);
    await page.locator('.wos-win.top.ready[data-page='+name+'] iframe').waitFor();
    await settle();
  };
  const park=async name=>{
    await page.evaluate(()=>WarmthOS.home());
    await page.locator('.wos-win.warm[data-page='+name+']').waitFor({state:'attached'});
    await settle();
  };
  const menu=async()=>{
    await settle();
    await page.locator('.wos-win.top .wos-recents').tap();
    await dialog.waitFor();
  };
  const app=name=>dialog.locator('.wos-sw-card[data-page='+name+']');
  const count=n=>page.waitForFunction(n=>document.querySelectorAll('dialog.wos-sw .wos-sw-card').length===n,n);
  await launch('Notes.dc.html');
  await park('Notes');
  await launch('Album.html');
  await menu();
  const album=app('Album');
  const notes=app('Notes');
  await count(2);
  const monitor=()=>album.evaluate(el=>{
    const h=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'offsetHeight');
    let reads=0;
    Object.defineProperty(el,'offsetHeight',{configurable:true,get(){ reads++; return h.get.call(el); }});
    el.readHeightCount=()=>reads;
  });
  const pull=async()=>{
    const {x,y,width,height}=await album.boundingBox();
    const left=x+width/2,middle=y+height/2;
    await page.mouse.move(left,middle);
    await page.mouse.down();
    for(let d=10;d<46;d+=4)await page.mouse.move(left,middle-d);
    await album.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    assert.ok(await album.evaluate(c=>c.classList.contains('drag')&&!!c.style.transform));
  };
  const finish=()=>page.mouse.up();
  await album.evaluate(c=>Promise.allSettled(c.getAnimations().map(a=>a.finished)));
  // The native pointer is still held when focus / viewport changes.
  for(const change of ['motion','blur','resize']) {
    await pull();
    if(change==='motion'){
      await page.evaluate(()=>{if(!top.WarmthMotion.save({gestures:false}) || !top.WarmthMotion.save({gestures:true}))throw Error('motion setting');});
      assert.equal(await album.evaluate(c=>c.classList.contains('drag')),false,'motion change ended the swipe');
    }else if(change==='blur')await page.evaluate(()=>dispatchEvent(new Event('blur')));
    else await page.setViewportSize({width:370,height:800});
    await page.waitForFunction(()=>!document.querySelector('.wos-sw-card.drag'));
    await finish();
    await count(2);
    assert.equal(await dialog.isVisible(),true);
    assert.equal(await album.evaluate(c=>c.style.transform),'');
    await album.evaluate(c=>Promise.allSettled(c.getAnimations().map(a=>a.finished)));
  }
  await monitor();
  await pull();
  // Freeze an in-flight rebound at a known time, without replacing native animations.
  await album.evaluate(c=>c.addEventListener('pointerup',()=>{
    for(const a of c.getAnimations())if(a.effect?.getTiming().duration===380){a.pause();a.currentTime=50;}
  },{once:true}));
  await finish();
  const first=await album.evaluate(el=>({reads:el.readHeightCount(),held:el.getAnimations().length}));
  await monitor();
  await pull();
  const next=await album.evaluate(el=>({reads:el.readHeightCount(),animations:el.getAnimations().length}));
  await finish();
  console.log(JSON.stringify({first,next}));
  assert.equal(first.held,1,'test interrupted the rebound');
  assert.equal(first.reads,1);
  assert.equal(next.reads,1);
  assert.equal(next.animations,0,'old rebound no longer overrides drag transform');
  assert.equal(await top(),'Album');
  await count(2);
  // A new keyboard command must not be swallowed by the preceding swipe.
  await notes.locator('.wos-sw-open').press('Enter');
  await dialog.waitFor({state:'detached',timeout:4000});
  assert.equal(await top(),'Notes');
  await menu();
  await count(2);
  await app('Notes').locator('.wos-sw-open').focus();
  await page.keyboard.down('Delete');
  await count(1);
  await page.keyboard.down('Delete');
  await page.keyboard.up('Delete');
  await page.waitForTimeout(410);
  assert.equal(await dialog.locator('.wos-sw-card').count(),1,'holding Delete must not close the next app');
  assert.deepEqual(errors,[]);
  console.log('✓ swipe, interrupted rebound, keyboard activation and key repeat');
}finally{
  await browser.close();
  srv.close();
}

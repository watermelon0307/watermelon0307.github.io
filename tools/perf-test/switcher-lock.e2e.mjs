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
  const pin=c=>c.locator('.wos-sw-guard');
  const x=c=>c.locator('.wos-sw-x');
  const notes=app('Notes');
  const press=async c=>{
    await pin(c).tap();
    assert.equal(await pin(c).getAttribute('aria-pressed'),'true');
    assert.equal(await x(c).isDisabled(),true);
  };
  await count(2);
  await press(album);
  assert.equal(await pin(album).evaluate(el=>el.clientWidth>=44&&el.clientHeight>=44),true);
  await pin(album).press('Delete');
  await pin(album).press('Backspace');
  const box=await album.boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width/2,Math.max(15,box.y-20),{steps:10});
  await page.mouse.up();
  await album.evaluate(c=>Promise.allSettled(c.getAnimations().map(a=>a.finished)));
  await count(2);
  assert.equal(await top(),'Album');
  await notes.locator('.wos-sw-open').tap();
  await dialog.waitFor({state:'detached'});
  assert.equal(await top(),'Notes');
  await menu();
  assert.equal(await pin(album).getAttribute('aria-pressed'),'true','lock follows the same window behind Notes');
  assert.equal(await pin(notes).getAttribute('aria-pressed'),'false');
  await pin(album).press('Space');
  assert.equal(await pin(album).getAttribute('aria-pressed'),'false');
  assert.equal(await x(album).isEnabled(),true);
  await x(album).tap();
  await count(1);
  assert.equal(await page.locator('.wos-win[data-page=Album]').count(),0);
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  await launch('Album.html');
  await menu();
  assert.equal(await pin(album).getAttribute('aria-pressed'),'false');
  await press(notes);
  await x(album).tap();
  await count(1);
  assert.equal(await top(),'Notes');
  assert.equal(await notes.getAttribute('data-state'),'current');
  assert.equal(await pin(notes).getAttribute('aria-pressed'),'true');
  await page.setViewportSize({width:320,height:568});
  await notes.scrollIntoViewIfNeeded();
  assert.ok(await notes.evaluate(c=>{
    const guard=c.querySelector('.wos-sw-guard').getBoundingClientRect();
    const x=c.querySelector('.wos-sw-x').getBoundingClientRect();
    return guard.left>=0&&guard.right<x.left&&x.right<=innerWidth;
  }));
  assert.deepEqual(errors,[]);
  console.log('✓ window locks: keyboard, swipe, switch away and back, removal and active card handoff');
}finally{
  await browser.close();
  srv.close();
}

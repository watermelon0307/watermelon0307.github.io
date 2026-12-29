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
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
    localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:'fast',preload:true}));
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
  await park('Album');
  await launch('Clock.dc.html');
  await menu();
  const album=app('Album');
  const notes=app('Notes'),clock=app('Clock');
  const batch=dialog.locator('.wos-sw-batch'), box=dialog.locator('.wos-sw-confirm');
  const confirm=box.locator('.go'), keep=box.locator('.keep');
  const frame=name=>page.locator('.wos-win[data-page='+name+'] iframe');
  const ask=async()=>{
    await batch.tap();
    await box.waitFor({timeout:5000});
    assert.equal(await keep.evaluate(e=>document.activeElement===e),true,'focus on cancel');
    assert.equal(await dialog.locator('.wos-sw-in').evaluate(c=>c.inert),true);
  };
  const approve=async()=>{
    await confirm.tap();
    await box.waitFor({state:'detached',timeout:5000});
    assert.equal(await top(),'Clock');
    assert.equal(await clock.count(),1);
  };
  const summary=()=>dialog.locator('.wos-sw-hint').textContent();
  await count(3);
  await ask();
  await page.keyboard.press('Tab');
  assert.ok(await confirm.evaluate(e=>e===document.activeElement));
  await page.keyboard.press('Escape');
  await box.waitFor({state:'detached'});
  await count(3);
  await album.locator('.wos-sw-guard').tap();
  await ask();
  assert.equal((await box.locator('p').textContent()).includes(await album.locator('b').textContent()),false);
  // A note becomes unsafe after opening the confirmation. Never lose this window.
  await frame('Notes').evaluate(f=>{
    const w=f.contentWindow;
    w.unsafe=e=>e.preventDefault();
    w.addEventListener('beforeunload',w.unsafe);
  });
  await approve();
  console.log('protected:',await summary());
  assert.match(await summary(),/已關閉 0 .*略過 1/);
  await count(3);
  await frame('Notes').evaluate(f=>{
    const w=f.contentWindow;
    w.removeEventListener('beforeunload',w.unsafe);
    w.oldKeep=w.__wosKeep;
  });
  await album.locator('.wos-sw-guard').tap();
  await ask();
  await frame('Notes').evaluate(f=>f.contentWindow.__wosKeep=()=>true);
  await frame('Album').evaluate(f=>{
    const d=f.contentDocument, input=d.createElement('textarea');
    input.id='lateDraft'; input.value='尚未送出'; d.body.append(input);
  });
  await approve();
  assert.match(await summary(),/已關閉 0 .*略過 2/);
  assert.equal(await frame('Album').evaluate(f=>f.contentDocument.querySelector('#lateDraft').value),'尚未送出');
  await frame('Album').evaluate(f=>f.contentDocument.querySelector('#lateDraft').remove());
  await frame('Notes').evaluate(f=>f.contentWindow.__wosKeep=()=>{throw Error('unknown state');});
  await ask();
  await approve();
  console.log('mixed:',await summary());
  assert.match(await summary(),/已關閉 1 .*略過 1/);
  assert.equal(await frame('Album').count(),0);
  assert.equal(await frame('Notes').count(),1);
  await frame('Notes').evaluate(f=>f.contentWindow.__wosKeep=f.contentWindow.oldKeep);
  // Notes keeps the closed panel mounted. Only an open panel should block cleanup.
  await frame('Notes').evaluate(f=>{ f.contentDocument.querySelector('[aria-modal=true]').style.visibility='visible'; });
  await ask();
  await approve();
  await count(2);
  assert.match(await summary(),/已關閉 0 .*略過 1/);
  await frame('Notes').evaluate(f=>{ f.contentDocument.querySelector('[aria-modal=true]').style.visibility='hidden'; });
  await page.setViewportSize({width:320,height:568});
  await ask();
  assert.equal(await box.evaluate(el=>el.clientWidth===el.scrollWidth && el.getBoundingClientRect().bottom<=innerHeight),true);
  await keep.tap();
  await count(2);
  await ask();
  await approve();
  console.log('clean:',await summary());
  assert.equal(await frame('Notes').count(),0);
  assert.equal(await notes.count(),0);
  assert.equal(await batch.isHidden(),true);
  assert.equal(await frame('Clock').count(),1);
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert.equal(await page.locator('.wos-win.top').evaluate(el=>el.inert),false);
  // Switch identity between the real tap (target) and command (bubble).
  // Do this last: the login screen may take focus on the next task.
  await launch('Notes.dc.html');
  await menu();
  await count(2);
  await ask();
  await confirm.evaluate(button=>{
    button.addEventListener('click',()=>{
      localStorage.setItem('yowen_session',JSON.stringify({id:'u_other',login:'other',nick:'另個測試'}));
    },{once:true});
  });
  await confirm.tap();
  await box.waitFor({state:'detached'});
  assert.match(await summary(),/重新開啟/);
  assert.equal(await frame('Clock').count(),1);
  assert.deepEqual(errors,[]);
  console.log('✓ background cleanup rechecks owner, window lock, activity, late input, unsaved state and errors');
}finally{
  await browser.close();
  srv.close();
}

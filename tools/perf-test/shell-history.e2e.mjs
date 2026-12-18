// Real joint session history, browser Back and WARMTH OS back. A deep trim
// should release the child document without adding any navigation steps.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const faults=[];
page.on('pageerror',e=>faults.push(e.message));
try {
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for (const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'test_stack',login:'local',nick:'回到這裡'}));
    window.pops=[];
    addEventListener('popstate',e=>pops.push(e.state?.wos));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady,null,{timeout:45000});
  const start=await page.evaluate(()=>history.length);
  const settle=(name,at)=>page.waitForFunction(([name,at])=>{
    const front=document.querySelector('.wos-win.top.ready');
    return WarmthOS.depth===at && front?.dataset.page===name &&
      (history.state?.wos??0)===at && !!front.querySelector('iframe')?.contentWindow?.WOS &&
      !document.querySelector('.wos-moving,.wos-slash');
  },[name,at],{timeout:12000});
  const go=async(file,name,at)=>{
    await page.evaluate(src=>WarmthOS.nav(src),file);
    await settle(name,at);
  };
  const hash=()=>page.evaluate(()=>document.querySelector('.wos-win.top iframe').contentWindow.location.hash);
  for (let attempt=0;attempt<2;attempt++) {
    await go('Settings.dc.html#device','Settings',1);
    assert.equal(await hash(),'#device');
    await page.evaluate(()=>{
      window.originDoc=document.querySelector('.wos-win.top iframe').contentDocument;
      window.discards=0;
      originDoc.defaultView.addEventListener('wos:discard',()=>window.discards++);
    });
    await go('Universe.html','Universe',2);
    await go('Workspace.html','Workspace',3);
    await page.waitForFunction(()=>discards===1);
    assert.equal(await page.evaluate(()=>history.length),start+3);
    assert.equal(await page.evaluate(()=>!!originDoc.defaultView),false);
    assert.equal(await page.locator('.wos-win[data-page=Settings] iframe').count(),0);
    if (!attempt) {
      await go('Universe.html','Universe',2);
      await page.evaluate(()=>history.back());
      await settle('Settings',1);
      assert.equal(await hash(),'#device');
    } else {
      await go('Settings.dc.html#device','Settings',1);
      assert.equal(await hash(),'#device');
    }
    await page.frameLocator('.wos-win.top iframe').locator('[data-wos=corehub]').waitFor();
    assert.equal(await page.evaluate(()=>originDoc!==document.querySelector('.wos-win.top iframe').contentDocument),true);
    await page.evaluate(()=>WarmthOS.home());
    await settle('Home',0);
  }
  assert.deepEqual(await page.evaluate(()=>pops.map(n=>n??0)),[2,1,0,1,0]);
  assert.deepEqual(faults,[]);
  console.log('✓ 390px deep trim releases a real document, no hidden history step, browser and in-app Back, hash restore',browser.version());
} catch (e) {
  console.error(await page.evaluate(()=>[history.length,history.state?.wos,window.WarmthOS?.depth,window.pops,
    [...document.querySelectorAll('.wos-win')].map(w=>[w.dataset.page,w.className,w.querySelector('iframe')?.contentWindow?.location.hash])]).catch(()=>null));
  throw e;
} finally {await browser.close();srv.close();}

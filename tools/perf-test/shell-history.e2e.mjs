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
  // The renderer's history.length can lag during child-frame commits in
  // Chromium. Use the browser process for the *joint* count and cursor.
  // The top-level Navigation API below checks a different invariant.
  const session=browser.browserType().name()==='chromium'?await page.context().newCDPSession(page):null;
  const historyLog=()=>session?.send('Page.getNavigationHistory');
  const baseline=await historyLog();
  const {start,rootIndex}=await page.evaluate(()=>({
    start:history.length,rootIndex:window.navigation?.currentEntry?.index??null
  }));
  const settle=(name,at)=>page.waitForFunction(([name,at,rootIndex])=>{
    const front=document.querySelector('.wos-win.top.ready');
    return (rootIndex===null||window.navigation?.currentEntry?.index===rootIndex+at) &&
      WarmthOS.depth===at && front?.dataset.page===name &&
      (history.state?.wos??0)===at && !!front.querySelector('iframe')?.contentWindow?.WOS &&
      !document.querySelector('.wos-moving,.wos-slash');
  },[name,at,rootIndex],{timeout:12000});
  const joint=async(depth,length)=>{
    if(!session){
      await page.waitForFunction(n=>history.length===n,start+length,{timeout:4000});
      assert.equal(await page.evaluate(()=>history.length),start+length);
      return;
    }
    const state=await historyLog();
    assert.equal(state.currentIndex,baseline.currentIndex+depth);
    assert.equal(state.entries.length,baseline.entries.length+length);
    assert.equal(state.entries[baseline.currentIndex].id,baseline.entries[baseline.currentIndex].id);
  };
  const go=async(file,name,at)=>{
    await page.evaluate(src=>WarmthOS.nav(src),file);
    await settle(name,at);
  };
  const hash=()=>page.evaluate(()=>document.querySelector('.wos-win.top iframe').contentWindow.location.hash);
  for (let attempt=0;attempt<2;attempt++) {
    await go('Settings.dc.html#device','Settings',1);
    await joint(1,1);
    assert.equal(await hash(),'#device');
    await page.evaluate(()=>{
      window.originDoc=document.querySelector('.wos-win.top iframe').contentDocument;
      window.discards=0;
      originDoc.defaultView.addEventListener('wos:discard',()=>window.discards++);
    });
    await go('Universe.html','Universe',2);
    await joint(2,2);
    await go('Workspace.html','Workspace',3);
    await page.waitForFunction(()=>discards===1);
    await joint(3,3);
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
    await joint(1,3);
    await page.frameLocator('.wos-win.top iframe').locator('[data-wos=corehub]').waitFor();
    assert.equal(await page.evaluate(()=>originDoc!==document.querySelector('.wos-win.top iframe').contentDocument),true);
    await page.evaluate(()=>WarmthOS.home());
    await settle('Home',0);
    await joint(0,3);
  }
  assert.deepEqual(await page.evaluate(()=>pops.map(n=>n??0)),[2,1,0,1,0]);
  // Settings: sheet, category, first page. The edge swipe takes the same steps as Back.
  await go('Settings.dc.html','Settings',1);
  const settings=page.frameLocator('.wos-win.top iframe');
  const swipe=async()=>{
    await page.waitForTimeout(700);
    await page.mouse.move(4,420);await page.mouse.down();
    for(const x of [30,90,170,260])await page.mouse.move(x,422);
    await page.mouse.up();
  };
  const at=()=>page.evaluate(()=>{
    const w=document.querySelector('.wos-win.top iframe').contentWindow;
    return [WarmthOS.current,w.document.querySelector('.sh-mode-cat')?'category':'first',w.WOS.instance().state.sheet];
  });
  const reach=async want=>{
    for(let n=0;n<40&&JSON.stringify(await at())!==JSON.stringify(want);n++)await page.waitForTimeout(100);
    assert.deepEqual(await at(),want);
  };
  await settings.locator('.sh-cat[data-cat=notify]').click();
  await settings.getByText('勿擾時段',{exact:true}).click();
  await reach(['Settings','category','dnd']);
  await swipe();await reach(['Settings','category','']);
  await swipe();await reach(['Settings','first','']);
  // Panels that a row opens on its own (language, sticky notes) close before the category does.
  for(const [cat,row,panel] of [['account','語言','.st-over'],['device','桌面便利貼','.hs-dim']]){
    await settings.locator(`.sh-cat[data-cat=${cat}]`).click();
    await settings.getByText(row,{exact:true}).click();
    await settings.locator(panel).waitFor();
    await swipe();await settings.locator(panel).waitFor({state:'detached'});
    await reach(['Settings','category','']);
    await swipe();await reach(['Settings','first','']);
  }
  // A slow announcement says it is being read instead of looking dead.
  await page.evaluate(()=>{window.__open=YWNotice.open;YWNotice.open=()=>new Promise(done=>{window.__answer=done;});});
  await settings.locator('.sh-cat[data-cat=help]').click();
  await settings.locator('[data-wos=notice]').click();
  await settings.getByText('正在讀取公告…').waitFor();
  await page.evaluate(()=>{YWNotice.open=window.__open;window.__answer();});
  await swipe();await reach(['Settings','first','']);
  await swipe();await settle('Home',0);
  assert.deepEqual(faults,[]);
  console.log('✓ 390px deep trim releases a real document, no hidden history step, browser and in-app Back, hash restore',browser.version());
} catch (e) {
  console.error(await page.evaluate(()=>[history.length,history.state?.wos,window.WarmthOS?.depth,window.pops,
    [...document.querySelectorAll('.wos-win')].map(w=>[w.dataset.page,w.className,w.querySelector('iframe')?.contentWindow?.location.hash])]).catch(()=>null));
  throw e;
} finally {await browser.close();srv.close();}

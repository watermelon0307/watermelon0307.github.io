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
  const bar=page.locator('.wos-win.top .wos-homebar');
  // Synthetic pointer paths let us exercise interruption states on both engines.
  const trace=(steps,type='touch')=>bar.evaluate((bar,{steps,type})=>{
    const r=bar.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
    for(const [name,dx=0,dy=0,extra] of steps){
      if(name==='blur'||name==='resize'){window.dispatchEvent(new Event(name));continue;}
      if(name==='toggle'){if(!top.WarmthMotion.save({gestures:false}) || !top.WarmthMotion.save({gestures:true}))throw Error('motion setting');continue;}
      bar.dispatchEvent(new PointerEvent('pointer'+name,{bubbles:true,cancelable:true,
        pointerType:type,pointerId:47,isPrimary:true,clientX:x+dx,clientY:y+dy,...extra}));
    }
  },{steps,type});
  const owner=()=>page.evaluate(()=>localStorage.getItem('yowen_session'));
  const session=await owner();
  const swipe=async(dx)=>{
    const r=await bar.boundingBox(), x=r.x+r.width/2, y=r.y+r.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y-1,{steps:4});
    await page.mouse.up();
    await settle();
  };
  await launch('Notes.dc.html');
  await park('Notes');
  await launch('Album.html');
  // No card picker, page reload or visit to the desktop between quick switches.
  const album=page.locator('.wos-win[data-page=Album] iframe');
  const albumPage=await album.elementHandle();
  const albumFrame=await albumPage.contentFrame();
  const list=albumFrame.locator('#bar-scroll');
  await albumFrame.evaluate(()=>{
    const el=document.createElement('div');
    el.id='bar-scroll';
    el.style.cssText='width:200px;height:160px;overflow:auto;position:fixed;z-index:9;inset:50px auto auto 60px';
    el.innerHTML='<div style="height:1800px">保留閱讀位置</div>';
    document.body.append(el);el.scrollTop=512;
  });
  const empty=()=>page.evaluate(()=>!document.querySelector('.wos-homebar[data-quick],.wos-homebar i[style*="transform"],dialog.wos-sw'));
  const stay=async name=>{
    await settle();
    assert.equal(await top(),name);
    assert.equal(await empty(),true,'no leftover preview or gesture');
  };
  await trace([['down'],['move',11],['up',11]]);
  await stay('Album');
  await trace([['down'],['move',80],['move',2],['up',2]]);
  await stay('Album');
  await trace([['down'],['move',62],['move',72,-100],['cancel']]);
  await stay('Album');
  await trace([['down'],['move',-70],['blur'],['up',-78]]);
  await stay('Album');
  await trace([['down'],['move',-82],['toggle'],['up',-90]]);
  await stay('Album');
  await trace([['down'],['move',-70],['resize'],['up',-78]]);
  await stay('Album');
  await trace([['down'],['move',56]]);
  await page.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'other'})));
  await trace([['up',72]]);
  await page.evaluate(v=>localStorage.setItem('yowen_session',v),session);
  await stay('Album');
  await swipe(87);
  await stay('Notes');
  await swipe(-79);
  await stay('Album');
  assert.equal(await list.evaluate(el=>el.scrollTop),512);
  await park('Album');
  await launch('Clock.dc.html');
  const row=await page.evaluate(()=>[...document.querySelectorAll('.wos-win.warm')].map(el=>el.dataset.page));
  assert.ok(row.includes('Album')&&row.includes('Notes'),'three active test windows required');
  {
    await trace([['down'],['move',22,-7],['move',75,-74],['up',82,-84]]);
    await stay('Album');
    await swipe(72);await stay('Notes');
    await swipe(-74);await stay('Album');
    await swipe(-74);await stay('Clock');
  }
  await trace([['down'],['move',30],['move',60,-132],['up',59,-130]]);
  await stay('Clock');
  await trace([['down'],['move',58],['move',66,-119],['up',4,-126]]);
  await stay('Clock');
  // Even when the engine omits click after changing iframes, a valid tap works.
  // Blur, drags, keyboard activation and a late duplicate click must stay distinct.
  const chip=page.locator('.wos-win.top .wos-recents');
  const touch=async(action)=>chip.evaluate((b,action)=>{
    const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    const hit=(type,dx=0)=>b.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,
      pointerType:'touch',isPrimary:true,pointerId:53,clientX:x+dx,clientY:y}));
    hit('pointerdown');
    if(action==='drag')hit('pointermove',35);
    hit('pointerup');
    if(action==='blur')window.dispatchEvent(new Event('blur'));
    if(action==='drag')b.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1,clientX:x,clientY:y}));
  },action);
  for(const action of ['blur','drag']){
    await touch(action);await page.waitForTimeout(178);await stay('Clock');
  }
  await touch('tap');
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  await chip.evaluate(b=>b.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1})));
  await page.waitForTimeout(143);
  await stay('Clock');
  await chip.focus();await page.keyboard.press('Enter');
  await dialog.waitFor();
  await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
  await chip.tap();
  await dialog.waitFor();
  await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
  await page.waitForTimeout(132);await stay('Clock');
  assert.deepEqual(errors,[]);
  console.log('✓ recent apps, direction lock, cancellation, account change and preserved scroll',row.length);
}finally{
  await browser.close();
  srv.close();
}

import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
async function boot(viewport,user) {
  const env=await localBrowser(viewport,[],{mobileTouch:true});
  const {page}=env;
  env.errors=[];
  page.on('pageerror',e=>env.errors.push(e.message));
  await page.addInitScript(u=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    sessionStorage.setItem('warmth.intro.session','1');
    for (const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:localStorage.getItem('yowen_nc_test_user')||u,login:'tester',nick:'測試'})
    })) localStorage.setItem(key,value);
  },user);
  await page.goto(env.base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await ready(page);
  return env;
}
async function ready(page) {
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible && window.WarmthNotify && window.WarmthIsland,null,{timeout:60000});
  await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    await __yuwenLocal.flush();
  });
}
const home=page=>page.frames().find(f=>f.url().includes('/Home.dc.html'));
async function pillReady(page) {
  const f=home(page);
  await f.waitForFunction(()=>{const p=document.getElementById('ync');return p && !p.hidden && p.getBoundingClientRect().width>40;},null,{timeout:15000});
  return f;
}
const ncOpen=page=>page.evaluate(()=>!!window.WarmthNotify?.isOpen() && !document.getElementById('wos-nc').hidden);
async function waitOpen(page,view) {
  await page.waitForFunction(v=>WarmthNotify.isOpen() && WarmthNotify.view===v && !document.getElementById('wos-nc').hidden &&
    Math.abs(document.querySelector('.wos-nc-sheet').getBoundingClientRect().top)<2,view,{timeout:8000});
}
async function waitClosed(page) { await page.waitForFunction(()=>!WarmthNotify.isOpen() && document.getElementById('wos-nc').hidden,null,{timeout:8000}); }
const {browser,page,srv,errors}=await boot({width:390,height:844},'u_notify_input');
try{
  const f=await pillReady(page);
  const read=()=>page.evaluate(()=>[WarmthNotify.count(),WarmthNotify.total(),WarmthNotify.isOpen()]);
  const ping=()=>page.evaluate(()=>WarmthNotify.timer());
  const input=(node,steps)=>node.evaluate((handle,steps)=>{
    const r=handle.getBoundingClientRect(), x=r.left+r.width/2, y=r.top+r.height/2;
    for(const [kind,dx=0,dy=0,extra] of steps){
      if(kind==='resize'||kind==='blur'){window.dispatchEvent(new Event(kind));continue;}
      if(kind==='toggle'){if(!top.WarmthMotion.save({gestures:false}) || !top.WarmthMotion.save({gestures:true}))throw Error('motion setting');continue;}
      handle.dispatchEvent(new PointerEvent(kind==='lost'?'lostpointercapture':'pointer'+kind,
        {bubbles:true,cancelable:true,pointerType:'touch',pointerId:33,isPrimary:true,clientX:x+dx,clientY:y+dy,...extra}));
    }
  },steps);
  const bell=f.locator('#ync .ync-n'), controls=f.locator('#ync .ync-c');
  const down=[['down'],['move',0,63],['move',0,220]];
  const aborts=[[['cancel',0,220]],[['blur']],[['resize']],[['lost']],[['down',0,0,{pointerId:34,isPrimary:false}]]];
  await ping();
  const checks={};
  await input(bell,[...down,['cancel',0,220]]);
  await waitClosed(page);
  checks.unread=(await read())[0];
  await input(bell,[...down,['toggle'],['up',0,220]]);
  assert.equal((await read())[2],false,'disabled pull no longer owns the preview');
  await waitClosed(page);
  assert.equal((await read())[0],checks.unread,'disabled pull kept unread status');
  await page.evaluate(()=>WarmthNotify.open('n'));
  await waitOpen(page,'n');
  const card=page.locator('.wos-nc-card').first();
  const over=async()=>{
    // Dismissal uses a finite WAAPI animation and a subsequent microtask.
    await page.evaluate(async()=>{
      await Promise.all(document.getAnimations().filter(a=>a.effect?.target?.classList.contains('wos-nc-card'))
        .map(a=>a.finished.catch(()=>{})));
      await new Promise(requestAnimationFrame);
    });
  };
  const before=await read();
  await input(card,[['down'],['move',-170],['toggle'],['up',-177]]);
  await over();
  assert.deepEqual(await read(),before,'notification survived an interrupted swipe');
  assert.equal(await card.evaluate(c=>c.style.transform),'');
  await card.locator('[data-a=open]').first().evaluate(b=>b.dispatchEvent(new MouseEvent('click',{detail:1,bubbles:true})));
  assert.equal(await ncOpen(page),true,'late click after an interrupted swipe ignored');
  await input(card,[['down'],['move',-170],['cancel',-170]]);
  await over();
  checks.retained=(await read())[1];
  await ping();
  await page.evaluate(()=>{
    document.querySelector('.wos-nc-card [data-a="del"]').click();
    WarmthNotify.timer();
  });
  await page.waitForTimeout(400);
  checks.arrived=(await read())[1];
  await page.evaluate(()=>WarmthNotify.close(true));
  await ping();
  const reads=await page.evaluate(()=>{
    const sheet=document.querySelector('.wos-nc-sheet');
    const rect=sheet.getBoundingClientRect;
    let count=0;
    sheet.getBoundingClientRect=function(){count++;return rect.call(this);};
    try{
      WarmthNotify.drag('start',0,'n');
      for(let i=0;i<50;i++)WarmthNotify.drag('move',40+i,'n');
      WarmthNotify.drag('cancel',80,'n');
      return count;
    }finally{delete sheet.getBoundingClientRect;}
  });
  console.log('cancelled drawer, cancelled swipe, arrival during clear, layout reads',checks,reads);
  assert.deepEqual(checks,{unread:1,retained:1,arrived:1});
  assert.ok(reads<6);
  await waitClosed(page);
  for(const tail of aborts){
    await input(bell,[...down,...tail]);
    await waitClosed(page);
    assert.deepEqual(await read(),[1,1,false],JSON.stringify(tail));
  }
  // Physical input can arrive many times per frame. Programmatic drag calls
  // must still expose the exact position immediately to the motion engine.
  await page.evaluate(()=>{
    const api=window.WarmthNotify;
    window.moves=[];
    window.WarmthNotify=Object.create(api,{drag:{value:(...args)=>{
      if(args[0]==='move')moves.push(args[1]);
      return api.drag(...args);
    }}});
  });
  try {
    await input(bell,[['down'],...Array.from({length:48},(_,i)=>['move',0,90+i])]);
    await f.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
    assert.deepEqual(await page.evaluate(()=>moves.map(dy=>Number(dy.toFixed(2)))),[137]);
    await input(bell,[['move',0,335],['move',0,185],['up',0,185]]);
    await waitClosed(page);
    assert.deepEqual(await read(),[1,1,false],'a reversal above the threshold cancels the preview');
    await f.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
    assert.deepEqual(await page.evaluate(()=>moves.map(dy=>Number(dy.toFixed(2)))),[137,185]);
    // A finger may catch the sheet while it is sliding back. Only this
    // handoff must be applied synchronously in the original input task.
    const interrupted=await controls.evaluate(handle=>{
      const api=top.WarmthNotify
      const sheet=top.document.querySelector('.wos-nc-sheet')
      api.drag('start',0,'c')
      api.drag('move',210,'c')
      api.drag('cancel',210,'c')
      const motion=sheet.getAnimations().find(a=>a.transitionProperty==='transform')
      if(!motion)throw Error('Control centre did not slide back')
      motion.pause()
      motion.currentTime=50
      const before=sheet.getBoundingClientRect().bottom
      const send=(phase,y)=>handle.dispatchEvent(new PointerEvent('pointer'+phase,{
        bubbles:true,cancelable:true,pointerType:'touch',pointerId:33,isPrimary:true,clientX:200,clientY:y
      }))
      send('down',6)
      send('move',32)
      const delta=sheet.getBoundingClientRect().bottom-before
      send('cancel',32)
      return {before,delta}
    })
    assert.ok(interrupted.before>1&&Math.abs(interrupted.delta-26)<.5,JSON.stringify(interrupted))
    await waitClosed(page)
    assert.deepEqual(await read(),[1,1,false])
  } finally {
    await page.evaluate(()=>{ window.WarmthNotify=Object.getPrototypeOf(window.WarmthNotify); delete window.moves; });
  }
  // A control center visit does not read notifications.
  await input(controls,[...down,['up',0,245]]);
  await waitOpen(page,'c');
  assert.deepEqual(await read(),[1,1,true]);
  await page.evaluate(()=>WarmthNotify.close(true));
  await input(bell,down);
  assert.deepEqual(await read(),[1,1,true]);
  await ping();
  assert.deepEqual(await read(),[1,1,true]);
  await input(bell,[['up',0,241]]);
  await waitOpen(page,'n');
  assert.deepEqual(await read(),[0,1,true]);
  for(const tail of aborts){
    await input(card,[['down'],['move',-186],...tail]);
    await over();
    assert.deepEqual(await read(),[0,1,true],JSON.stringify(tail));
    assert.equal(await card.evaluate(el=>el.classList.contains('drag')||!!el.style.transform),false);
  }
  const header=page.locator('#wos-nc [data-pull]').first();
  await input(header,[['down'],['move',0,-206],['cancel',0,-206]]);
  await waitOpen(page,'n');
  await input(card,[['down'],['move',-172],['move',-10],['up',-1]]);
  await over();
  assert.deepEqual(await read(),[0,1,true]);
  await input(card,[['down'],['move',-162],['up',-178]]);
  await page.waitForFunction(()=>WarmthNotify.total()===0);
  await page.evaluate(()=>WarmthNotify.close(true));
  assert.deepEqual(errors,[]);
  console.log('✓ real notification state only changes on committed pulls and dismissals');
}finally{
  await browser.close();
  srv.close();
}

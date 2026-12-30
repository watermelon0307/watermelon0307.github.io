// Run with CHROMIUM_PATH=... or CHECK_WEBKIT=1. Only loopback requests.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,srv,page,base}=await localBrowser({width:390,height:844});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  page.setDefaultTimeout(18000);
  // MOTION_HTML points to the single-file export. Fulfill only this one
  // resource and reject other requests, including same-origin dependencies.
  const demo=process.env.MOTION_HTML, unexpected=[];
  if (demo) {
    await page.route('**/*',route=>{
      const url=route.request().url();
      if (url===base+'/os/Motion.html') return route.fulfill({path:demo,contentType:'text/html'});
      unexpected.push(url);
      return route.abort();
    });
  }
  await page.goto(base+'/os/Motion.html');
  await page.locator('#ball').waitFor();
  const physics=await page.evaluate(()=>{
    const M=WarmthMotion;
    let error=0;
    for(const params of [{stiffness:400,damping:40,mass:1},M.config,{stiffness:80,damping:55,mass:.5},{stiffness:700,damping:5,mass:3}]) {
      const {x,v}=M.solve(.081,50,-14,4,params);
      const a=M.solve(.021,x,v,-20,params);
      const b=M.solve(.010,x,v,-20,params);
      const c=M.solve(.011,b.x,b.v,-20,params);
      error=Math.max(error,Math.abs(a.x-c.x),Math.abs(a.v-c.v));
    }
    return [M.config,error,M.ms('open'),M.ms('close'),M.ms('page'),M.curve(0),M.curve(1)];
  });
  assert.deepEqual(physics[0],{stiffness:340,damping:26,mass:1,speed:1,spring:true,gestures:true});
  assert.ok(physics[1]<1e-8);
  assert.deepEqual(physics.slice(2),[450,400,320,0,1]);
  // The signed-out shell and standalone export must start from the same
  // blue palette. Change tone through each host's real preference hook.
  for (const night of [false,true,false]) {
    if (demo) {
      await page.emulateMedia({colorScheme:night?'dark':'light'});
    } else {
      await page.evaluate(night=>{
        const key='warmth.ui.tone', newValue=night?'night':'mist';
        localStorage.setItem(key,newValue);
        dispatchEvent(new StorageEvent('storage',{key,newValue}));
      },night);
    }
    await page.waitForFunction(night=>document.documentElement.classList.contains('wk-night')===night &&
      document.documentElement.dataset.dmat==='abyss',night);
    const colors=await page.locator('#motion').evaluate(root=>{
      const css=getComputedStyle(root);
      return ['--fill','--ink'].map(k=>css.getPropertyValue(k).trim().toLowerCase());
    });
    assert.deepEqual(colors,night?['#93c6fa','#e3edfa']:['#2c68ac','#182b45']);
    assert.equal(await page.locator('.shore').getAttribute('viewBox'),'0 0 720 400');
  }
  for(const width of [1366,1024,821,820,568,360,320,390]) {
    await page.setViewportSize({width,height:844});
    await page.waitForFunction(w=>innerWidth===w,width);
    assert.ok(await page.locator('#motion').evaluate(el=>el.scrollWidth<=el.clientWidth+1 &&
      [...el.querySelectorAll('button,h1,h2')].every(item=>item.scrollWidth<=item.clientWidth+1)),
      'Label or control overflow at '+width);
  }
  await page.locator('[data-mode=ultra]').click();
  const limits=await page.evaluate(()=>{
    const M=WarmthMotion, values=[];
    M.save({stiffness:700,damping:5,mass:.5,speed:4});
    for(let n=0;n<=100;n++) values.push(M.curve(n/100,0,true));
    const x=M.track(12,()=>{});
    x.to(120,44);x.to(-15);
    const check=[x.x,x.velocity,M.config.speed,values.every((v,i)=>v>=0 && v<=1 && (!i || v>=values[i-1]-1e-7))];
    x.stop();
    M.save(M.defaults);
    return check;
  });
  assert.deepEqual(limits,[12,44,2,true]);
  const scrub=await page.evaluate(async()=>{
    const field=document.querySelector('#stiffness'),out=document.querySelector('output[for=stiffness]');
    // Battery / network changes can trigger policy notifications even
    // when the slider did not commit any new motion settings.
    let updates=0,config=WarmthMotion.config;
    const update=()=>{
      if (config!==WarmthMotion.config) {updates++;config=WarmthMotion.config;}
    };
    const fire=type=>field.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:7,isPrimary:true}));
    const results=[];
    addEventListener('warmth:motion',update);
    fire('pointerdown');
    for (const value of [355,380,430]) {
      field.value=value;field.dispatchEvent(new Event('input'));
      await new Promise(resolve=>requestAnimationFrame(resolve));
      results.push([Number(out.textContent),WarmthMotion.config.stiffness,updates]);
    }
    field.value=450;field.dispatchEvent(new Event('input'));fire('pointerup');
    field.dispatchEvent(new Event('change'));
    results.push([Number(out.textContent),WarmthMotion.config.stiffness,updates]);
    removeEventListener('warmth:motion',update);
    WarmthMotion.save(WarmthMotion.defaults);
    return results;
  });
  assert.deepEqual(scrub,[[355,340,0],[380,340,0],[430,340,0],[450,450,1]]);
  await page.locator('#motion').evaluate(el=>el.scrollTop=0);
  await page.waitForFunction(()=>new DOMMatrix(getComputedStyle(document.querySelector('#ball')).transform).m41===0);
  const center=await page.locator('#ball').boundingBox();
  const x=center.x+55,y=center.y+55;
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+65,y-21,{steps:8});
  const dragged=await page.locator('#ball').boundingBox();
  assert.ok(Math.abs(dragged.x-center.x-65)<1.5,JSON.stringify({center,dragged}));
  await page.mouse.up();
  await page.waitForFunction(()=>new DOMMatrix(getComputedStyle(document.querySelector('#ball')).transform).m41===0);
  await page.locator('#measure').click();
  await page.locator('.playground').click();
  const report=page.locator('#measurement');
  await report.locator('b').waitFor();
  assert.match(await report.innerText(),/FPS · P95 [0-9.]+ ms/);
  assert.match(await report.innerText(),/（1 次）/);
  await page.locator('#measure').click();
  await page.locator('#measure').click();
  await report.waitFor({state:'hidden'});
  console.log('✓ On-demand frame intervals and local input sample, cancellable');
  const set=async(id,value)=>page.locator('#'+id).evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'));},value);
  await set('stiffness',550);await set('mass',1.7);await set('speed',1.25);
  await page.locator('[data-key=gestures]').click();
  await page.reload();
  assert.deepEqual(await page.evaluate(()=>[WarmthMotion.config.mass,WarmthMotion.ms('open'),WarmthMotion.gestures(),WarmthFluid.config.mode]),[1.7,360,false,'ultra']);
  await page.locator('#reset').click();
  assert.deepEqual(await page.evaluate(()=>[WarmthMotion.config.mass,WarmthMotion.config.stiffness,WarmthMotion.config.speed]),[1,340,1.25]);
  await page.locator('[data-key=gestures]').click();
  await page.locator('#normal').click();
  const continuity=await page.evaluate(()=>{
    const q=s=>document.querySelector(s);
    const choose=id=>q('[data-scene='+id+']').click();
    const ball=()=>q('#scene #ball').getBoundingClientRect().left;
    const x=ball();
    choose('desktop');
    const a=q('.scene-out');
    choose('chat');
    const same=q('.scene-out')===a && !!a.querySelector('.playground');
    choose('physics');
    return [same,Number(getComputedStyle(q('#scene')).opacity)>.95,Math.abs(ball()-x)<.25];
  });
  assert.deepEqual(continuity,[true,true,true]);
  const changes=await page.evaluate(()=>{
    const samples=[];
    for(const name of ['desktop','chat','system','guide','physics','chat','physics']) {
      const b=document.querySelector('[data-scene='+name+']');
      b.click();
      const exit=document.querySelector('.scene-out'), entered=document.querySelector('#scene');
      const ids=Array.from(document.querySelectorAll('[id]'),el=>el.id);
      samples.push([document.querySelectorAll('.scene-out').length,exit?.inert,
        +getComputedStyle(exit).opacity + +getComputedStyle(entered).opacity>.95,
        document.querySelector('nav .selection').parentElement===b,new Set(ids).size===ids.length]);
    }
    return samples;
  });
  for (const sample of changes) assert.deepEqual(sample,[1,true,true,true,true]);
  await page.locator('.scene-out').waitFor({state:'detached'});
  assert.equal(await page.locator('#scene #ball').count(),1);
  console.log('✓ Rapid preview changes have one inert outgoing layer, a moving selection and no empty frame');
  await page.locator('[data-scene=desktop]').click();
  await page.locator('.tiles button').last().click();
  await page.locator('.folder').click();
  await page.locator('.folder').waitFor({state:'detached'});
  const buttons=page.locator('.tiles button');
  const positions=await buttons.evaluateAll(items=>items.map(b=>{
    const r=b.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};
  }));
  const [one,two]=positions;
  await page.mouse.move(one.x,one.y);await page.mouse.down();
  await page.locator('.held').waitFor({timeout:2500});
  await page.mouse.move(two.x,two.y,{steps:9});
  assert.equal(await page.locator('.join').count(),1);
  await page.mouse.up();
  const folder=page.locator('.folder');
  await folder.waitFor();
  await folder.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  const r=await folder.boundingBox(),cx=r.x+r.width/2,cy=r.y+r.height/2;
  await page.mouse.move(cx,cy);await page.mouse.down();
  await page.mouse.move(cx+85,cy,{steps:6});
  // Sample center and scale from the same frame. A generic press transition
  // must not lag behind the scale driven by the finger.
  const folderPose=await folder.boundingBox();
  assert.ok(Math.abs(folderPose.x+folderPose.width/2-cx-85)<1.5);
  assert.ok(Math.abs(folderPose.width-(r.width-.08*85))<1,JSON.stringify({r,folderPose}));
  await page.mouse.move(cx+5,cy,{steps:6});await page.mouse.up();
  await folder.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  assert.ok(Math.abs((await folder.boundingBox()).x-r.x)<1);
  await page.mouse.move(cx,cy);await page.mouse.down();
  await page.mouse.move(cx+120,cy,{steps:7});await page.mouse.up();
  await folder.waitFor({state:'detached'});
  assert.equal(await buttons.count(),4);
  await page.locator('[data-scene=system]').click();
  await page.locator('.sky').click();
  const clock=page.locator('.sky b');
  assert.equal(await clock.innerText(),'16:29');
  const sky=await page.locator('.sky').boundingBox();
  const pullClock=async distance=>{
    await page.mouse.move(sky.x+24,sky.y+46);await page.mouse.down();
    await page.mouse.move(sky.x+24,sky.y+46+distance,{steps:8});
    await page.mouse.up();
    await page.locator('.weather').evaluate(e=>Promise.allSettled(e.getAnimations().map(a=>a.finished)));
  };
  await pullClock(16);
  assert.equal(await clock.innerText(),'16:29');
  await pullClock(85);
  assert.equal(await clock.innerText(),'16:30');
  await page.locator('[data-tone]').click();
  assert.equal(await clock.innerText(),'21:30');
  assert.equal(await page.locator('.twilight').count(),1);
  await page.locator('[data-ping]').click();
  await page.locator('.banner').waitFor();
  await page.locator('[data-sheet]').click();
  const drawer=page.locator('.drawer');
  await drawer.evaluate(e=>Promise.allSettled(e.getAnimations().map(a=>a.finished)));
  const bounds=await drawer.boundingBox();
  await page.mouse.move(bounds.x+48,bounds.y+30);await page.mouse.down();
  await page.mouse.move(bounds.x+48,bounds.y+104,{steps:7});
  assert.ok(Math.abs((await drawer.boundingBox()).y-bounds.y-74)<1);
  await page.mouse.up();
  await drawer.waitFor({state:'hidden'});
  await page.locator('[data-sheet]').click();
  await page.keyboard.press('Escape');
  await drawer.waitFor({state:'hidden'});
  console.log('✓ Theme, clock refresh threshold, notification, bottom sheet drag and keyboard dismissal');
  await page.locator('[data-scene=chat]').click();
  const question=page.locator('.ask'), quoteMenu=page.locator('.chat-menu');
  const pos=await question.boundingBox();
  const hold=async()=>{
    await page.mouse.move(pos.x+pos.width*.8,pos.y+16);
    await page.mouse.down();
    await quoteMenu.waitFor({state:'visible',timeout:2500});
    await page.mouse.up();
  };
  await hold();
  await page.keyboard.press('Escape');
  await quoteMenu.waitFor({state:'hidden'});
  const swipe=async end=>{
    await page.mouse.move(pos.x+pos.width*.8,pos.y+16);
    await page.mouse.down();
    await page.mouse.move(pos.x+pos.width*.8-65,pos.y+16,{steps:7});
    await page.mouse.move(pos.x+pos.width*.8-end,pos.y+16,{steps:6});
    await page.mouse.up();
    await question.evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)));
  };
  await swipe(12);
  assert.equal(await page.locator('.compose small').count(),0);
  await swipe(55);
  assert.equal(await page.locator('.compose small').innerText(),'今天過得好嗎？');
  await page.locator('.compose').click();
  await page.getByText('真好，想聽你分享！').waitFor();
  assert.equal(await page.locator('.messages small').innerText(),'今天過得好嗎？');
  assert.equal(await page.locator('.compose small').count(),0);
  await hold();
  await quoteMenu.getByText('引用回覆').click();
  await page.locator('.compose small').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.compose small').waitFor({state:'detached'});
  console.log('✓ Long press, cancel, swipe to quote and local reply');
  await page.locator('[data-scene=guide]').click();
  await page.getByText('開始',{exact:true}).click();
  await page.getByText('跳過',{exact:true}).click();
  await page.getByText('再試一次').waitFor();
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText(){return Promise.reject();}}}));
  await page.locator('#export').click();
  const output=JSON.parse(await page.locator('dialog textarea').inputValue());
  assert.equal(output.engine,'WARMTH Motion Engine');
  assert.equal(output.damping,26);
  await page.locator('dialog button').click();
  for(const mode of ['minimal','eco','balanced','ultra']){
    await page.locator('[data-mode='+mode+']').click();
    assert.equal(await page.evaluate(()=>WarmthMotion.still()),mode==='minimal');
  }
  await page.evaluate(()=>{
    const el=document.querySelector('.guide');
    const anim=WarmthMotion.animate(el,[{opacity:0},{opacity:1}],10000);
    const pos=WarmthMotion.track(1,x=>window.parked=x);
    pos.to(900);
    anim.finished.then(()=>window.finishedMotion=true);
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>document.documentElement.hasAttribute('data-motion-still'));
  assert.strictEqual(await page.evaluate(()=>WarmthMotion.ms('page')),0);
  await page.waitForFunction(()=>window.parked===900 && window.finishedMotion===true);
  await page.emulateMedia({reducedMotion:'no-preference'});
  assert.deepEqual(errors,[]);
  console.log('✓ Spring continuity, direct manipulation, settings, five previews, clipboard fallback and reduced motion');
  if (demo) {
    assert.deepEqual(unexpected,[]);
    assert.ok(await page.evaluate(()=>!localStorage.getItem('warmth.motion.v1') &&
      !!localStorage.getItem('warmth.demo.v1.warmth.motion.v1')));
    console.log('✓ No external resources, preferences isolated from WARMTH');
  } else {
    await verifyPreviousHost();
    await verifyShell();
  }

  async function verifyPreviousHost() {
    // A tab with an older shell can fetch a newer centre after an update.
    // Expose only the older single-axis API to that one page.
    await page.route('**/os/motion-engine.js',async route=>{
      const source=await route.fetch();
      const shim='\nwindow.WarmthMotion=Object.create(window.WarmthMotion,{track2D:{value:undefined}});';
      await route.fulfill({response:source,body:await source.text()+shim});
    },{times:1});
    await page.reload();
    await page.locator('#ball').waitFor();
    assert.equal(await page.evaluate(()=>typeof WarmthMotion.track2D),'undefined');
    await page.locator('#replay').click();
    await page.waitForFunction(()=>!!document.getElementById('ball').style.transform);
    await page.locator('[data-scene="chat"]').click();
    await page.locator('#scene .compose').waitFor();
    await page.locator('[data-scene="physics"]').click();
    await page.locator('#scene #ball').waitFor();
    await page.locator('#damping').fill('18');
    await page.waitForFunction(()=>WarmthMotion.config.damping===18);
    await page.locator('#reset').click();
    assert.deepEqual(errors,[]);
    console.log('✓ A new motion centre remains interactive in a still-open single-axis desktop');
  }

  async function verifyShell() {
    await page.addInitScript(()=>{
      if (window!==top) return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      // Keep the full-motion device independent of Chromium's fluctuating
      // network estimate. The constrained path is checked separately.
      Object.defineProperty(navigator,'deviceMemory',{value:8,configurable:true});
      Object.defineProperty(navigator,'connection',{value:null,configurable:true});
      for (const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1']) localStorage.setItem(key,'1');
      localStorage.setItem('warmth.create.auto','off');
      localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:'ultra'}));
      localStorage.setItem('yowen_session',JSON.stringify({id:'u_motion',login:'local-motion',nick:'測試'}));
      sessionStorage.setItem('warmth.intro.session','1');
      sessionStorage.setItem('warmth.notice.shown','1');
    });
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    const settle=depth=>page.waitForFunction(n=>window.WarmthOS?.depth===n &&
      document.querySelector('.wos-win.ready.top') && !document.querySelector('.wos-moving,.wos-slash'),depth);
    await settle(0);
    // Apply the policy to the active profile after account storage is mounted.
    assert.ok(await page.evaluate(()=>WarmthFluid.save(WarmthFluid.preset('ultra'))));
    await page.waitForFunction(()=>window.WarmthNotify);
    const pull=await page.evaluate(()=>{
      const N=WarmthNotify;
      if (!N.drag('start',0,'c')) return false;
      const sheet=document.querySelector('.wos-nc-sheet'),h=sheet.getBoundingClientRect().height;
      const move=dy=>{
        N.drag('move',dy,'c');
        return [Math.round(sheet.getBoundingClientRect().bottom),parseInt(sheet.style.getPropertyValue('--wm-blur'))];
      };
      const points=[move(80),move(260),move(155)];
      N.drag('end',155,'c',-.7);
      const a=sheet.getAnimations().find(a=>a.transitionProperty==='transform');
      if (!a) throw Error('Missing control-centre return');
      a.pause();a.currentTime=70;
      const before=sheet.getBoundingClientRect().bottom;
      if (!N.drag('start',0,'c')) return false;
      move(28);
      const again=sheet.getBoundingClientRect().bottom-before;
      N.drag('cancel',28,'c',0);
      return {points,h,before,again,open:N.isOpen()};
    });
    assert.ok(pull && !pull.open && pull.before>1 && Math.abs(pull.again-28)<.5,JSON.stringify(pull));
    assert.deepEqual(pull.points,[80,260,155].map(y=>[y,Math.round(y/pull.h*30)]));
    await page.waitForFunction(()=>document.querySelector('#wos-nc').hidden);
    console.log('✓ Control center tracks distance, blur and release direction');
    const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
    const tile=home.locator('[data-app=me] .tile').first();
    await tile.waitFor();
    const open=()=>tile.evaluate(el=>{
      el.closest('a').click();
      const w=top.document.querySelector('.wos-win.top');
      return [w.dataset.page,w.getAnimations()[0]?.effect.getTiming().duration];
    });
    assert.deepEqual(await open(),['Settings',450]);
    await settle(1);
    const settings=page.frames().find(f=>f.url().includes('/Settings.dc.html'));
    await settings.locator('.sh-cat[data-cat=look]').first().waitFor();
    const category=await settings.evaluate(async()=>{
      const sc=document.querySelector('#stmain'),hub=document.querySelector('#sthub');
      const button=hub.querySelector('.sh-cat[data-cat=look]'), header=sc.querySelector('.sh-bar b');
      const stable=async el=>{await Promise.allSettled(el.getAnimations().map(a=>a.finished));};
      const w=top.document.querySelector('.wos-win.top'),edge=w.querySelector('.wos-edge');
      let id=41;
      const send=(kind,x,stamp)=>{
        if(kind==='pointerdown')id++;
        const e=new top.PointerEvent(kind,{pointerId:id,pointerType:'touch',isPrimary:true,clientY:300,clientX:x,bubbles:true});
        Object.defineProperty(e,'timeStamp',{value:stamp});
        edge.dispatchEvent(e);
      };
      await stable(sc);
      hub.scrollTop=38;
      const scroll=hub.scrollTop;
      button.click();
      const time=sc.getAnimations().find(a=>a.transitionProperty==='transform')?.effect.getTiming().duration;
      await stable(sc);
      const live=()=>[sc.getBoundingClientRect().left,hub.getBoundingClientRect().left,sc.inert,hub.inert,top.WarmthOS.depth];
      const shown=live();
      send('pointerdown',6,0);send('pointermove',94,70);
      const dragged=live();
      send('pointercancel',94,79);
      const a=sc.getAnimations().find(a=>a.transitionProperty==='transform');
      if(!a)return {shown,dragged,state:'No settle',time,active:sc.className};
      a.pause();a.currentTime=55;
      const start=live();
      send('pointerdown',5,100);send('pointermove',38,131);
      const again=live();send('pointermove',10,155);send('pointerup',10,169);
      await stable(sc);
      const reversed=live();
      send('pointerdown',5,300);send('pointermove',180,376);
      const moving=live(), title=header.textContent;
      send('pointerup',180,388);
      const fading=live(), sameTitle=title===header.textContent && !!title;
      await stable(sc);
      const hidden=live(),restored=hub.scrollTop;
      const restoredFocus=document.activeElement===button;
      button.click();
      await stable(sc);
      const reopen=live();
      return {time,scroll,shown,dragged,start,again,reversed,moving,fading,sameTitle,hidden,restored,restoredFocus,reopen};
    });
    assert.equal(category.time,320);
    assert.ok(Math.abs(category.dragged[0]-88)<.5);
    assert.ok(category.start[0]>0 && Math.abs(category.again[0]-category.start[0]-33)<.5);
    assert.deepEqual(category.reversed,category.shown);
    assert.ok(category.sameTitle && category.restoredFocus && category.restored===category.scroll);
    assert.deepEqual(category.hidden,[390,0,true,false,1]);
    assert.deepEqual(category.reopen,category.shown);
    console.log('✓ The settings category handles its own swipe, reversal, scroll, focus and re-open');

    const dialogs=await settings.evaluate(async()=>{
      const M=window.WarmthMotion;
      M.save({speed:1.25});
      const wrap=document.createElement('div');
      wrap.className='ms';wrap.hidden=true;document.body.append(wrap);
      const sheet=WOS.ui.sheet(wrap,{prefix:'ms',exitMs:220});
      const opener=document.querySelector('[data-wos=motion]');
      opener.focus({preventScroll:true});
      sheet.open('<button>first</button>','','first');
      const panel=wrap.lastElementChild, enter=panel.getAnimations()[0];
      enter.pause();enter.currentTime=57;
      const from=new DOMMatrixReadOnly(getComputedStyle(panel).transform).m42;
      sheet.close();
      const exit=panel.getAnimations()[0];
      exit.pause();exit.currentTime=0;
      const now=new DOMMatrixReadOnly(getComputedStyle(panel).transform).m42;
      sheet.open('<button>second</button>','','second');
      await Promise.allSettled(wrap.getAnimations({subtree:true}).map(a=>a.finished));
      const present=!wrap.hidden && wrap.textContent==='second' && wrap.lastElementChild===document.activeElement;
      sheet.close();
      await Promise.allSettled(wrap.getAnimations({subtree:true}).map(a=>a.finished));
      await new Promise(ok=>requestAnimationFrame(ok));
      const restored=wrap.hidden && document.activeElement===opener;
      M.save({speed:1});wrap.remove();
      return {present,restored,from,now,enter:enter.effect.getTiming().duration,exit:exit.effect.getTiming().duration};
    });
    assert.equal(dialogs.enter,304);
    assert.equal(dialogs.exit,176);
    assert.ok(dialogs.present && dialogs.restored && dialogs.from>0 && Math.abs(dialogs.from-dialogs.now)<.5,JSON.stringify(dialogs));
    console.log('✓ Shared sheet preserves its pose during close, survives replacement and restores focus');
    await settings.locator('[data-wos=motion]').click();
    await settle(2);
    const centerFrame=page.frames().find(f=>f.url().includes('/Motion.html'));
    await centerFrame.locator('#ball').waitFor();
    assert.ok(await centerFrame.evaluate(()=>WarmthMotion===top.WarmthMotion && WarmthFluid===top.WarmthFluid));
    await centerFrame.locator('[data-mode=ultra]').click();
    await centerFrame.locator('[data-key=glass]').click();
    await home.waitForFunction(()=>document.documentElement.hasAttribute('data-motion-clear'));
    await centerFrame.locator('#back').click();
    await settle(1);
    const closing=await page.evaluate(()=>{
      WarmthOS.home();
      const a=document.querySelector('.wos-win.top').getAnimations()[0];
      return a?.effect.getTiming().duration;
    });
    assert.equal(closing,400);
    await settle(0);
    // Pause halfway between samples, not at a settled endpoint. The first
    // compositor frame in the opposite direction must be the visible pose.
    const continuity=await tile.evaluate(async el=>{
      const doc=top.document, launch=()=>el.closest('a').click();
      const win=()=>doc.querySelector('.wos-win.top');
      const sample=(css)=>{
        const a=new DOMMatrix(css.transform);
        return [a.a,a.d,a.e,a.f,Number(css.opacity)];
      };
      const reverse=async (time,action,duration)=>{
        const w=win(), active=w.getAnimations()[0];
        active.pause();
        active.currentTime=time;
        const expected=sample(top.getComputedStyle(w));
        action();
        // Allow the interrupted stack commit and new transition to run.
        for (let j=0;j<15;j++) await Promise.resolve();
        const animation=win().getAnimations().find(a=>a.effect.getTiming().duration===duration);
        if (!animation) throw new Error('Missing reverse transition '+duration+' ms');
        const actual=sample(animation.effect.getKeyframes()[0]);
        return {expected,actual,same:w===win()};
      };
      launch();
      return [await reverse(47,()=>top.WarmthOS.home(),400),await reverse(65,launch,450)];
    });
    for (const {expected,actual,same} of continuity) {
      assert.ok(same);
      for (let i=0;i<5;i++) assert.ok(Math.abs(expected[i]-actual[i])<.02,JSON.stringify({expected,actual}));
    }
    await settle(1);
    const icon=await settings.evaluate(()=>{
      document.querySelector('[data-wos=motion]').click();
      return top.document.querySelector('.wos-win.top').getAnimations()[0]?.effect.getTiming().duration;
    });
    assert.equal(icon,320);
    await settle(2);
    const toTile=await tile.evaluate(el=>{
      const box=el.getBoundingClientRect();
      top.WarmthOS.home();
      const a=top.document.querySelector('.wos-win.top').getAnimations()[0], m=new DOMMatrix(a.effect.getKeyframes().at(-1).transform);
      return {duration:a.effect.getTiming().duration,x:m.e+innerWidth/2,y:m.f+innerHeight/2,
        iconX:box.left+box.width/2,iconY:box.top+box.height/2};
    });
    assert.equal(toTile.duration,400);
    assert.ok(Math.abs(toTile.x-toTile.iconX)<1 && Math.abs(toTile.y-toTile.iconY)<1,JSON.stringify(toTile));
    await settle(0);
    const handoff=await tile.evaluate(async el=>{
      el.closest('a').click();
      const w=top.document.querySelector('.wos-win.top'),bar=w.querySelector('.wos-homebar');
      const animation=w.getAnimations()[0];
      animation.pause();animation.currentTime=128;
      const before=w.getBoundingClientRect().bottom;
      const send=(kind,y)=>bar.dispatchEvent(new top.PointerEvent(kind,{pointerId:17,pointerType:'touch',isPrimary:true,clientY:y,clientX:205,bubbles:true}));
      send('pointerdown',before-4);
      send('pointermove',before-37);
      await new Promise(ok=>top.requestAnimationFrame(ok));
      const moved=before-w.getBoundingClientRect().bottom;
      send('pointercancel',before-37);
      const spring=w.getAnimations().find(a=>a.effect.getTiming().duration===300);
      spring.pause();spring.currentTime=75;
      const y=w.getBoundingClientRect().bottom;
      send('pointerdown',y-5);send('pointermove',y-33);
      await new Promise(ok=>top.requestAnimationFrame(ok));
      const again=y-w.getBoundingClientRect().bottom;
      send('pointercancel',y-33);
      return {moved,again};
    });
    assert.ok(Math.abs(handoff.moved-33)<.5 && Math.abs(handoff.again-28)<.5,JSON.stringify(handoff));
    await settle(1);
    const slide=await settings.evaluate(async()=>{
      document.querySelector('[data-wos=motion]').click();
      const w=top.document.querySelector('.wos-win.top'),edge=w.querySelector('.wos-edge');
      const a=w.getAnimations()[0];a.pause();a.currentTime=76;
      const before=w.getBoundingClientRect().left;
      const send=(kind,x)=>edge.dispatchEvent(new top.PointerEvent(kind,{pointerId:19,pointerType:'touch',isPrimary:true,clientY:330,clientX:x,bubbles:true}));
      send('pointerdown',before+5);
      send('pointermove',before+49);
      await new Promise(ok=>top.requestAnimationFrame(ok));
      const moved=w.getBoundingClientRect().left-before;
      send('pointercancel',before+49);
      const spring=w.getAnimations().find(a=>a.effect.getTiming().duration===300);
      spring.pause();spring.currentTime=75;
      const x=w.getBoundingClientRect().left;
      send('pointerdown',x+4);send('pointermove',x+34);
      await new Promise(ok=>top.requestAnimationFrame(ok));
      const again=w.getBoundingClientRect().left-x;
      send('pointercancel',x+34);
      return {moved,again};
    });
    assert.ok(Math.abs(slide.moved-44)<.5 && Math.abs(slide.again-30)<.5,JSON.stringify(slide));
    await settle(2);
    // Only the final pointerup carries the turn. Distance alone would pop.
    const pulledBack=await page.evaluate(()=>{
      const w=document.querySelector('.wos-win.top'),edge=w.querySelector('.wos-edge');
      const send=(type,x,t)=>{
        const e=new PointerEvent(type,{pointerId:77,pointerType:'touch',isPrimary:true,clientY:330,clientX:x,bubbles:true});
        Object.defineProperty(e,'timeStamp',{value:t});
        edge.dispatchEvent(e);
      };
      const width=w.getBoundingClientRect().width;
      send('pointerdown',3,0);send('pointermove',width*.72,95);send('pointerup',width*.44,119);
      return w.getAnimations().some(a=>a.effect.getTiming().duration===300);
    });
    assert.equal(pulledBack,true);
    await settle(2);
    assert.ok(await page.evaluate(()=>WarmthOS.switcher()));
    const card=page.locator('.wos-sw-card[data-state=current]').first();
    await card.waitFor();
    const pickedUp=await card.evaluate(async el=>{
      const settled=()=>Promise.allSettled(el.getAnimations().map(a=>a.finished));
      const paint=()=>new Promise(ok=>requestAnimationFrame(ok));
      const send=(type,y)=>el.dispatchEvent(new PointerEvent(type,{pointerId:31,clientX:175,clientY:y,
        pointerType:'touch',isPrimary:true,bubbles:true}));
      await settled();
      send('pointerdown',410);send('pointermove',300);await paint();
      send('pointercancel',300);
      const a=el.getAnimations().find(a=>a.effect.getTiming().duration===380);
      if (!a) throw Error('Missing card return');
      a.pause();a.currentTime=48;
      const before=el.getBoundingClientRect().top;
      send('pointerdown',390);send('pointermove',354);await paint();
      const dy=before-el.getBoundingClientRect().top;
      send('pointercancel',354);await settled();
      return {dy,closed:!el.isConnected || el.classList.contains('gone')};
    });
    assert.ok(!pickedUp.closed && Math.abs(pickedUp.dy-36)<.5,JSON.stringify(pickedUp));
    await page.keyboard.press('Escape');
    await page.locator('dialog.wos-sw').waitFor({state:'detached'});
    await settle(2);
    assert.equal(await page.locator('.wos-win.top').evaluate(el=>getComputedStyle(el).opacity),'1');
    console.log('✓ Re-grab a settling recent card, cancel twice and return to the live app');
    const lift=await page.evaluate(async()=>{
      const w=document.querySelector('.wos-win.top'),bar=w.querySelector('.wos-homebar');
      const send=(type,clientY,stamp)=>{
        const ev=new PointerEvent(type,{pointerId:18,pointerType:'touch',isPrimary:true,clientX:205,clientY,bubbles:true});
        Object.defineProperty(ev,'timeStamp',{value:stamp});
        bar.dispatchEvent(ev);
      };
      const before=w.getBoundingClientRect().bottom;
      send('pointerdown',before-4,500);
      send('pointermove',before-107,542);
      await new Promise(done=>requestAnimationFrame(done));
      const rect=w.getBoundingClientRect(), delta=before-rect.bottom, corner=getComputedStyle(w).clipPath;
      send('pointerup',before-107,564);
      const frames=w.getAnimations().find(a=>a.effect.getTiming().duration===400).effect.getKeyframes();
      const scale=i=>new DOMMatrix(frames[i].transform).d;
      const first=(scale(0)-scale(1))/(scale(0)-scale(frames.length-1));
      return {delta,top:rect.top,first,rest:WarmthMotion.curve(frames[1].offset,0,true),
        rounded:corner.includes('round') && frames.at(-1).clipPath.includes('round')};
    });
    assert.ok(Math.abs(lift.delta-103)<.5 && lift.first>lift.rest,JSON.stringify(lift));
    assert.ok(lift.top>0 && lift.top<32 && lift.rounded,JSON.stringify(lift));
    await settle(0);
    console.log('✓ Home lift keeps the header visible, follows the lower edge and carries velocity to the rounded icon');
    console.log('✓ Direct handoff during launch and slide, re-grab mid-return, cancellation and recovery');
    for(let i=0;i<3;i++) {
      await open();
      await page.evaluate(()=>WarmthOS.home());
      await settle(0);
    }
    assert.equal(await page.locator('.wos-win.top').count(),1);
    await page.evaluate(()=>Object.defineProperty(navigator,'connection',{value:{effectiveType:'3g'},configurable:true}));
    assert.equal(await page.evaluate(()=>WarmthOS.needsLaunchRect),false);
    const [app,fade]=await open();
    assert.equal(app,'Settings');
    assert.ok([68,155].includes(fade),'Expected a lightweight fade, got '+fade);
    await settle(1);await page.evaluate(()=>WarmthOS.home());await settle(0);
    console.log('✓ A constrained network uses the short fallback without a tile layout read');
    assert.deepEqual(errors,[]);
    console.log('✓ Actual tile, 450/320/400 ms transitions, two-way pose continuity, deep return, shared settings and interruptions');
  }
} finally {
  await browser.close();srv.close();
}

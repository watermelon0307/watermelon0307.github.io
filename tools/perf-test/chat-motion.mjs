// ROOM_CASE=motion node tools/perf-test/chat-recovery.e2e.mjs
import assert from 'node:assert/strict';

export async function verifyChatMotion(page,frame) {
  await page.evaluate(()=>WarmthFluid.save(WarmthFluid.preset('ultra')));
  await frame.waitForFunction(()=>WOS.instance().__xmApi && WOS.chatScroll.atLatest());
  // Manual burst mode stores the drafts locally without starting a response.
  await frame.evaluate(async()=>{
    await WOS.api('/api/conversations/room_1',{method:'PUT',body:{settings:{burst:'manual'}}});
    window.flights=[];
    const obs=new MutationObserver(records=>{
      for (const r of records) for (const f of r.addedNodes) {
        if (f.className!=='wm-flight') continue;
        const a=f.getAnimations()[0];
        flights.push({text:f.textContent,aria:f.getAttribute('aria-hidden'),inert:f.inert,
          ms:a.effect.getTiming().duration,count:document.querySelectorAll('.wm-flight').length});
        if (flights.length===2) document.querySelector('#msglist').dispatchEvent(new WheelEvent('wheel'));
      }
    });
    obs.observe(document.body,{childList:true});
    window.detachFlights=()=>obs.disconnect();
  });
  for (const text of ['沿著河堤散步','風很涼']) {
    await frame.locator('#draft').fill(text);
    await frame.locator('.cr-send').click();
    await frame.waitForFunction(t=>flights.at(-1)?.text===t,text,{timeout:3500});
  }
  await frame.evaluate(()=>detachFlights());
  const rows=await frame.evaluate(()=>flights);
  assert.deepEqual(rows.map(r=>r.text),['沿著河堤散步','風很涼']);
  assert.ok(rows.every(r=>r.aria==='true' && r.inert && r.ms===320 && r.count===1));
  assert.equal(await frame.locator('.wm-flight').count(),0);
  assert.equal(await frame.locator('#draft').inputValue(),'');
  console.log('✓ Draft flight, successive sends, inert handoff and wheel interruption');
  // Force a second line wrap while the first growth is still partly visible.
  const growth=await frame.evaluate(async()=>{
    const item=document.createElement('div');
    item.className='cr-row cr-their';
    item.style.cssText='height:54px;min-height:0;flex:none;padding:0;border:0;animation:none;transition:none';
    const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    // Pause at creation. A busy WebKit host can take longer than the entire
    // animation to deliver the first frame following ResizeObserver.
    const animate=item.animate.bind(item);
    item.animate=(...args)=>{const a=animate(...args);a.pause();return a;};
    function animation() {
      return item.getAnimations().find(a=>a.effect.getKeyframes()[0]?.scale);
    }
    async function resize(h) {
      item.style.height=h+'px';
      for (let i=0;i<25;i++) {
        if (+item.dataset.rowSize?.split(':')[1]===h) return;
        await next();
      }
      throw Error('Missing streamed row measurement '+item.dataset.rowSize+' / '+h);
    }
    document.querySelector('#msglist').append(item);
    try {
      await resize(54);
      const errors=[],speeds=[];
      let rate;
      const sample=(a,time)=>{a.currentTime=time;return item.getBoundingClientRect().height;};
      for (const height of [80,106,132]) {
        const before=item.getBoundingClientRect().height;
        await resize(height);
        const a=animation();
        if (!a) throw Error('Missing line animation at '+height);
        a.currentTime=0;
        const start=item.getBoundingClientRect().height;
        errors.push(Math.abs(start-before));
        if (rate!=null) speeds.push(Math.abs(sample(a,1)-start-rate));
        const h=sample(a,33);
        rate=sample(a,34)-h;
      }
      // A completed animation can still be in the engine until its promise
      // handler runs. Its entire height is already visible.
      animation().finish();
      const current=window.WarmthMotion;
      const complete=item.getBoundingClientRect().height;
      const after=current.grow(item,132,158);
      errors.push(Math.abs(sample(after,0)-complete*132/158));
      after.finish();await next();
      // A new chat may share the single-axis engine of a pre-update tab.
      try {
        window.WarmthMotion=Object.create(current,{grow:{value:undefined}});
        await resize(158);
        const legacy=animation();
        if (!legacy) throw Error('Missing previous-host wrap');
        errors.push(Math.abs(sample(legacy,0)-complete));
        legacy.finish();await next();
      } finally {window.WarmthMotion=current;}
      return {errors,speeds,left:!!animation(),following:WOS.chatScroll.atLatest()};
    } finally {item.remove();}
  });
  assert.ok(!growth.left && growth.following && growth.errors.every(e=>e<.5) && growth.speeds.every(e=>e<.04),JSON.stringify(growth));
  console.log('✓ Successive streamed lines preserve height, growth speed and scroll anchor',JSON.stringify(growth));
  // WebKit can deliver scroll, visual viewport resize and window resize
  // separately during one keyboard frame. Exercise all three on a real room.
  const keyboard=await frame.evaluate(async()=>{
    const vv=top.visualViewport, shell=top.document.querySelector('#wos-layer');
    const next=()=>new Promise(r=>top.requestAnimationFrame(()=>top.requestAnimationFrame(r)));
    const changes=[];
    const chip=top.document.querySelector('.wos-win.top .wos-recents b');
    const counter=new MutationObserver(entries=>changes.push(...entries));
    if (chip) counter.observe(chip,{childList:true});
    const result=[];
    const trigger=()=>{
      vv.dispatchEvent(new Event('resize'));
      vv.dispatchEvent(new Event('scroll'));
      top.dispatchEvent(new Event('resize'));
    };
    const draft=document.querySelector('#draft');
    draft.focus({preventScroll:true});
    try {
      for(const [h,y] of [[736,0],[618,12],[514,28],[514,8],[637,0],[844,0]]){
        Object.defineProperty(vv,'height',{configurable:true,value:h});
        Object.defineProperty(vv,'offsetTop',{configurable:true,value:y});
        trigger();await next();
        const surface=shell.getBoundingClientRect(),input=draft.getBoundingClientRect();
        const foot=document.querySelector('.cr-foot').getBoundingClientRect();
        result.push({h,y,height:surface.height,top:surface.top,client:innerHeight,
          input:input.bottom,footer:foot.bottom,focused:document.activeElement===draft});
      }
    } finally {
      counter.disconnect();
      delete vv.height;delete vv.offsetTop;trigger();draft.blur();await next();
    }
    return {result,changes:changes.length};
  });
  assert.equal(keyboard.changes,0);
  for(const s of keyboard.result) {
    assert.ok(Math.abs(s.height-s.h)<1 && Math.abs(s.y-s.top)<1 && Math.abs(s.client-s.h)<1,JSON.stringify(s));
    assert.ok(s.focused && s.input>0 && s.input<=s.h && Math.abs(s.footer-s.h)<2,JSON.stringify(s));
  }
  console.log('✓ Simulated keyboard heights and panning keep the composer focused and aligned without rewriting recents');
  await frame.evaluate(()=>{WarmthMotion.save({speed:1.25});WOS.openNested('Moments');});
  const layer=frame.locator('.wos-nest.on.ready');
  await layer.waitFor();
  await frame.waitForFunction(()=>document.querySelector('.wos-nest.on')?.getBoundingClientRect().left===0);
  const feed=layer.locator('iframe').contentFrame().locator('#mfeed');
  const pull=await feed.evaluate(async el=>{
    const i=WOS.instance(),original=i.refresh;
    const fire=(kind,y)=>el.dispatchEvent(new PointerEvent(kind,{pointerId:5,pointerType:'touch',isPrimary:true,
      clientX:150,clientY:y,bubbles:true}));
    let count=0;
    i.refresh=()=>count++;
    const tick=()=>new Promise(r=>requestAnimationFrame(r));
    try {
      el.scrollTop=0;
      fire('pointerdown',150);
      for(let y=160;y<=350;y+=5)fire('pointermove',y);
      await tick();
      const y=parseFloat(el.style.translate.split(' ')[1]);
      fire('pointercancel',350);
      const cancelled=count;
      const a=el.getAnimations().find(a=>a.effect.getKeyframes()[0].translate);
      if(a) await a.finished;
      fire('pointerdown',150);fire('pointermove',365);await tick();
      fire('pointerup',365);
      return {y,cancelled,count,duration:a?.effect.getTiming().duration,expected:WarmthMotion.rubber(200,126)};
    } finally { i.refresh=original; }
  });
  assert.ok(Math.abs(pull.y-pull.expected)<.1 && !pull.cancelled && pull.count===1 && pull.duration===240,JSON.stringify(pull));
  console.log('✓ Damped pull, cancelled release and one refresh at 1.25×');
  const gesture=await layer.evaluate(el=>{
    const duration=getComputedStyle(el).transitionDuration;
    const width=el.getBoundingClientRect().width;
    const drag=WOS.nestDrag();
    drag.move(.6);
    const x=el.getBoundingClientRect().left;
    drag.move(.09);
    drag.end(.09,-.002);
    return {duration,width,x,open:el.classList.contains('on')};
  });
  assert.ok(gesture.open && Math.abs(gesture.width*.6-gesture.x)<1);
  assert.equal(gesture.duration,'0.256s');
  await frame.waitForFunction(()=>document.querySelector('.wos-nest.on')?.getBoundingClientRect().left===0);
  await frame.evaluate(()=>{
    const d=WOS.nestDrag();d.move(.6);d.end(.6,.002);
  });
  await frame.locator('.wos-nest.off[aria-hidden=true]').waitFor({state:'attached'});
  await frame.evaluate(()=>WarmthMotion.save({speed:1}));
  console.log('✓ Nested page speed, displacement, reversal and close');
  const side=async(closing,type,delta)=>frame.evaluate(async([closing,type,delta])=>{
    const inst=WOS.instance(),list=document.querySelector('#msglist'),panel=document.querySelector('#sidep');
    const target=closing?panel:list, sign=closing?1:-1;
    const fire=(kind,distance)=>target.dispatchEvent(new PointerEvent(kind,{
      bubbles:true,pointerId:24,pointerType:'touch',isPrimary:true,clientX:210+sign*distance,clientY:346}));
    const start=panel.getBoundingClientRect().left;
    fire('pointerdown',0);
    for(let i=1;i<=12;i++) fire('pointermove',i*delta/12);
    const tick=()=>new Promise(r=>requestAnimationFrame(r));
    await tick();await tick();
    const moved=(panel.getBoundingClientRect().left-start)*sign;
    fire(type,delta);
    await tick();await tick();
    const time=getComputedStyle(panel).transitionDuration.split(',')[0];
    await Promise.allSettled(panel.getAnimations().map(a=>a.finished));
    return {moved:Math.round(moved)||0,side:inst.state.side,drag:inst.state.sdrag,time,
      dirty:!!(panel.style.getPropertyValue('--wm-side') || list.style.getPropertyValue('--wm-side'))};
  },[closing,type,delta]);
  for (const closing of [false,true]) {
    for (const type of ['pointercancel','pointerup']) {
      assert.deepEqual(await side(closing,type,142),{moved:142,side:type==='pointercancel'?closing:!closing,
        drag:false,time:'0.32s',dirty:false});
    }
  }
  console.log('✓ One-to-one side panel drag, cancel and settle in both directions');
  // A square tile opens a wide image. The crop expands without stretching
  // the image, even when Back is pressed partway through the first flight.
  const photo=await frame.evaluate(async()=>{
    const button=document.createElement('button');
    button.className='xp-pic';
    button.style.cssText='position:fixed;left:53px;top:260px;width:114px;height:114px';
    document.body.append(button);
    const src='data:image/svg+xml;base64,'+btoa('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="100%" height="100%" fill="teal"/></svg>');
    const viewer=async()=>{
      WOS.instance().__xpViewer({source:button,src});
      const view=document.querySelector('.xp-view:not(.xp-out)'), image=view.querySelector('img');
      if (!image.complete) await new Promise((ok,fail)=>{
        image.addEventListener('load',ok,{once:true});
        image.addEventListener('error',fail,{once:true});
      });
      for(let i=0;i<5 && !image.getAnimations().length;i++) await new Promise(r=>requestAnimationFrame(r));
      return {view,image};
    };
    const {view,image}=await viewer();
    const box=button.getBoundingClientRect();
    const a=image.getAnimations()[0];
    if (!a) throw new Error('Missing shared image transition '+JSON.stringify({
      button:box,still:WarmthMotion.still(),light:WarmthFluid.policy.light,stage:image.parentElement.className,
      rect:image.getBoundingClientRect(),complete:image.complete,width:image.naturalWidth,css:image.style.cssText,
      imgs:document.querySelectorAll('.xp-view img').length}));
    a.pause();
    const first=a.effect.getKeyframes()[0];
    a.currentTime=76;
    const visible=new DOMMatrix(getComputedStyle(image).transform);
    view.querySelector('[data-x=close]').click();
    const back=image.getAnimations().find(x=>x.effect.getTiming().duration===400);
    if (!back) throw new Error('Missing reverse image transition');
    const flip=new DOMMatrix(back.effect.getKeyframes()[0].transform);
    const continuous=['a','d','e','f'].every(k=>Math.abs(flip[k]-visible[k])<.01);
    back.pause();back.currentTime=400;
    const end=image.getBoundingClientRect();
    const landed=Math.abs(end.left+end.width/2-(box.left+box.width/2))<.5 &&
      Math.abs(end.top+end.height/2-(box.top+box.height/2))<.5 && Math.abs(end.height-box.height)<.5;
    back.finish();
    await back.finished;
    const second=await viewer(),stage=second.image.parentElement;
    await Promise.allSettled(second.image.getAnimations().map(a=>a.finished));
    const fire=(type,y)=>stage.dispatchEvent(new PointerEvent(type,{pointerId:37,pointerType:'touch',
      clientX:170,clientY:y,isPrimary:true,bubbles:true,cancelable:true}));
    fire('pointerdown',180);fire('pointermove',340);fire('pointercancel',340);
    await Promise.allSettled(second.image.getAnimations().map(a=>a.finished));
    const cancelled=!second.view.__closing && !second.image.style.transform &&
      !second.view.querySelector('.xp-view-bd').style.opacity;
    button.remove();
    second.view.querySelector('[data-x=close]').click();
    return {duration:a.effect.getTiming().duration,cropped:first.clipPath.includes('inset('),
      landed,continuous,cancelled,unlinked:!second.view.classList.contains('wm-returning')};
  });
  assert.deepEqual(photo,{duration:450,cropped:true,landed:true,continuous:true,cancelled:true,unlinked:true});
  await frame.locator('.xp-view').waitFor({state:'detached'});
  const zoom=await frame.evaluate(()=>{
    const stage=document.createElement('div'), target=document.createElement('div');
    stage.style.cssText='position:fixed;inset:0;touch-action:none';
    target.style.cssText='position:absolute;left:10px;top:80px;width:300px;height:400px';
    const caption=document.createElement('span');
    stage.append(target,caption);document.body.append(stage);
    const handle=YWPinch.attach(stage,target,{zoom:true,fade:[caption]});
    const send=(type,id,x,y,t)=>{
      const e=new PointerEvent(type,{pointerId:id,clientX:x,clientY:y,pointerType:'touch',bubbles:true,cancelable:true});
      Object.defineProperty(e,'timeStamp',{value:t});
      stage.dispatchEvent(e);
    };
    const ty=()=>new DOMMatrixReadOnly(getComputedStyle(target).transform).f;
    try {
      send('pointerdown',1,160,110,0);send('pointermove',1,160,202,60);
      const dy=ty();
      send('pointerup',1,160,202,200);
      const flight=target.getAnimations().find(a=>a.transitionProperty==='transform');
      if (!flight) throw Error('Photo did not start returning');
      flight.pause();flight.currentTime=55;
      const before=ty();
      send('pointerdown',2,160,150,240);send('pointermove',2,160,178,260);
      const again=ty()-before;
      send('pointermove',2,160,150-before,280);
      const centered=[ty(),handle.scale,Number(getComputedStyle(caption).opacity)];
      send('pointercancel',2,160,150-before,290);
      target.getAnimations().forEach(a=>a.finish());
      // A window thumbnail has its own coordinate system. The stationary
      // finger should keep touching the same pixel of the image.
      stage.style.transform='scale(.75)';
      stage.style.transformOrigin='top left';
      const start=target.getBoundingClientRect();
      const ax=(120-start.left)/start.width,ay=(260-start.top)/start.height;
      const rect=stage.getBoundingClientRect.bind(stage);
      let reads=0;
      stage.getBoundingClientRect=()=>{reads++;return rect();};
      send('pointerdown',3,120,260,300);send('pointerdown',4,190,260,305);
      for(let i=1;i<=24;i++)send('pointermove',4,190+i*3,260,305+i*5);
      const zoomed=target.getBoundingClientRect();
      const anchor=Math.hypot(zoomed.left+ax*zoomed.width-120,zoomed.top+ay*zoomed.height-260);
      const result={dy,again,centered,reads,anchor,scale:handle.scale};
      send('pointerup',4,262,260,500);
      send('pointermove',3,120,261,511);
      result.handoff=Math.abs(target.getBoundingClientRect().top-zoomed.top);
      send('pointercancel',3,120,261,520);
      return result;
    } finally {handle.destroy();stage.remove();}
  });
  assert.ok(Math.abs(zoom.dy-92)<.5 && Math.abs(zoom.again-28)<.5 && zoom.scale>1.8 && zoom.reads<=2,JSON.stringify(zoom));
  const [y,scale,opacity]=zoom.centered;
  assert.ok(Math.abs(y)<.5 && Math.abs(scale-1)<.002 && Math.abs(opacity-1)<.01,JSON.stringify(zoom));
  assert.ok(zoom.anchor<.5 && zoom.handoff<=1.1,JSON.stringify(zoom));
  console.log('✓ Constant-aspect image, reversal, cancellation, missing source, re-grab and scaled pinch',JSON.stringify(zoom));
  const bubble=frame.locator('#msglist .cr-their .xp-bub[data-xmid]').last();
  // The reading fixture normally uses read_* IDs. Use the production
  // message prefix for this local row without changing the database.
  const id=await bubble.evaluate(el=>{
    const i=WOS.instance(),m=i.state.threads[i.state.who].find(m=>String(m.id)===el.dataset.xmid);
    m.sid='m_swipe_test';
    return m.sid;
  });
  const swipe=async(dx,type='pointerup')=>bubble.evaluate((el,[dx,type])=>{
    const fire=(kind,x)=>el.dispatchEvent(new PointerEvent(kind,{bubbles:true,pointerId:7,clientX:x,clientY:250,isPrimary:true}));
    const row=el.closest('.cr-row') || el;
    fire('pointerdown',200);
    fire('pointermove',116);
    const moved=el.classList.contains('wm-quote') && row.style.translate!=='';
    fire('pointermove',200-dx);
    fire(type,200-dx);
    return [moved,row.style.translate,el.classList.contains('wm-quote')];
  },[dx,type]);
  assert.deepEqual(await swipe(10),[true,'',false]);
  assert.deepEqual(await swipe(88,'pointercancel'),[true,'',false]);
  assert.ok(!await frame.evaluate(()=>WOS.instance().state.replyTo));
  assert.deepEqual(await swipe(85),[true,'',false]);
  await frame.waitForFunction(id=>WOS.instance().state.replyTo?.sid===id,id);
  await frame.evaluate(()=>{WOS.instance().setState({replyTo:null});WarmthMotion.save({gestures:false});});
  assert.deepEqual(await swipe(85),[false,'',false]);
  assert.ok(!await frame.evaluate(()=>WOS.instance().state.replyTo));
  assert.equal((await side(false,'pointerup',150)).moved,0);
  await frame.evaluate(()=>WarmthMotion.save({gestures:true}));
  await bubble.dispatchEvent('contextmenu');
  await frame.locator('.xm-sheet.in [data-xm=quote]').waitFor();
  assert.equal(await frame.locator('.xm-sheet.in .xm-card').evaluate(el=>getComputedStyle(el).transitionDuration.split(',')[0]),'0.38s');
  const panel=frame.locator('.xm-sheet.in .xm-card');
  const drag=await panel.evaluate(async el=>{
    const handle=el.querySelector('.wm-grip'),sheet=el.parentElement;
    const fire=(type,y)=>handle.dispatchEvent(new PointerEvent(type,{bubbles:true,clientX:137,clientY:y,
      isPrimary:true,pointerType:'touch',pointerId:19}));
    await Promise.allSettled(el.getAnimations().map(a=>a.finished));
    const y=()=>el.getBoundingClientRect().top;
    const top=y();
    fire('pointerdown',top+25);fire('pointermove',top+98);
    const moved=y()-top;
    fire('pointercancel',top+98);
    const a=el.getAnimations().find(a=>a.effect.getTiming().duration===380);
    if (!a) throw Error('Sheet did not start settling');
    a.pause();a.currentTime=40;
    const before=y();
    fire('pointerdown',before+19);fire('pointermove',before+43);
    const again=y()-before;
    fire('pointercancel',before+43);
    await Promise.allSettled(el.getAnimations().map(a=>a.finished));
    return {moved,again,offset:y()-top,active:sheet.classList.contains('in')};
  });
  assert.ok(drag.active && Math.abs(drag.moved-73)<1 && Math.abs(drag.again-24)<1 && Math.abs(drag.offset)<1,JSON.stringify(drag));
  await panel.evaluate(el=>{
    const h=el.querySelector('.wm-grip');
    for(const [type,clientY] of [['pointerdown',201],['pointermove',381],['pointerup',381]])
      h.dispatchEvent(new PointerEvent(type,{clientY,clientX:105,pointerType:'touch',isPrimary:true,pointerId:5,bubbles:true}));
  });
  await frame.locator('.xm-sheet').waitFor({state:'detached'});
  assert.ok(!await frame.evaluate(()=>WOS.instance().state.replyTo));
  console.log('✓ Menu drag, cancellation, mid-spring re-grab and release without selecting an action');
  console.log('✓ Quote swipe, reversal, cancellation, disabled gestures and long-press sheet');

  // Read in the DOM update itself. Waiting for the next animation frame would
  // hide a one-frame delay between mounting the text and making it readable.
  const roomSteps=await frame.evaluate(async()=>{
    const room=document.querySelector('.cr-room');
    const inspect=()=>{
      const css=getComputedStyle(room);
      return {
        visibility:css.visibility,
        ms:room.getAnimations().find(a=>a.transitionProperty==='transform')?.effect.getTiming().duration,
        readable:!!room.querySelector('#msglist').innerText.trim()
      };
    };
    const change=view=>new Promise(resolve=>{
      const obs=new MutationObserver(()=>{obs.disconnect();resolve(inspect());});
      obs.observe(room,{attributes:true,attributeFilter:['data-cr-visibility']});
      WOS.instance().setState({view});
    });
    const finish=async()=>{
      await Promise.allSettled(room.getAnimations().map(a=>a.finished));
      return inspect();
    };
    const exit=await change('inbox'),hidden=await finish();
    const enter=await change('chat');
    await finish();
    WarmthMotion.save({speed:1.25});
    const fast=await change('inbox');
    const reversed=await change('chat');
    const done=await finish();
    WarmthMotion.save({speed:1});
    return {exit,hidden,enter,fast,reversed,done};
  });
  const {exit,hidden,enter,fast,reversed,done}=roomSteps;
  assert.deepEqual([exit.visibility,hidden.visibility,enter.visibility,reversed.visibility,done.visibility],
    ['visible','hidden','visible','visible','visible'],JSON.stringify(roomSteps));
  assert.ok(enter.readable && done.readable,JSON.stringify(roomSteps));
  assert.deepEqual([exit.ms,enter.ms,fast.ms],[320,320,256],JSON.stringify(roomSteps));
  console.log('✓ First-frame chat text, delayed hide, reversal and speed-adjusted room transitions');
}

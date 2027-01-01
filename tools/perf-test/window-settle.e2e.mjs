// Exercise the real browser compositor. Withhold only its completion
// notifications. Navigation, history and the embedded pages are unmodified.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async page=>{
  const done=(app,depth)=>page.waitForFunction(([app,depth])=>
    WarmthOS.current===app && WarmthOS.depth===depth && (history.state?.wos??0)===depth &&
    document.querySelector('.wos-win.top.ready')?.dataset.page===app &&
    !document.querySelector('.wos-moving,.wos-slash'),[app,depth]);
  await page.waitForFunction(()=>WarmthOS.visible && !document.querySelector('#wos-splash'));
  await page.evaluate(()=>{
    const animate=Element.prototype.animate;
    const pending=window.pendingWindows=[];
    window.hold='all';
    window.deliver=()=>{for(const a of pending.splice(0))a.release()};
    Element.prototype.animate=function(steps,opt) {
      const a=animate.apply(this,arguments);
      if (!window.hold || !this.matches('.wos-win,.wos-shade'))return a;
      const delayed=Promise.withResolvers();
      a.finished.catch(()=>{});
      Object.defineProperty(a,'finished',{value:delayed.promise});
      const record={a,release:delayed.resolve};
      pending.push(record);
      // Test the fallback if both the promise and the DOM event arrive
      // late. Other animations and their event listeners are untouched.
      for (const name of ['finish','cancel'])
        a.addEventListener(name,evt=>evt.stopImmediatePropagation(),{capture:true});
      if(window.hold==='pause')queueMicrotask(()=>a.pause());
      if(window.hold==='slow')queueMicrotask(()=>{a.playbackRate=.01});
      return a;
    };
  });
  const start=mode=>page.evaluate(mode=>{
    deliver();
    window.hold=mode;
    WarmthOS.nav('Settings.dc.html#help');
  },mode);
  const settled=async(app,depth)=>{
    await page.waitForFunction(()=>pendingWindows.length>0 &&
      pendingWindows.every(({a})=>['finished','idle'].includes(a.playState)));
    await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'),null,{timeout:3500});
    await done(app,depth);
  };
  const back=async()=>{
    await page.evaluate(()=>{deliver();window.hold='all';WarmthOS.home()});
    await settled('Home',0);
  };
  // Test both the first open and a restored window, in both directions.
  for(const mode of ['classic','veil']){
    await page.evaluate(mode=>localStorage.setItem('warmth.fx.trans',mode),mode);
    await start('all');
    await settled('Settings',1);
    const help=page.frameLocator('.wos-win.top.ready[data-page="Settings"] iframe');
    await help.locator('[data-wos="firstchat"]').waitFor({state:'visible'});
    await back();
  }
  for (const mode of ['pause','slow']) {
    await start(mode);
    await page.waitForFunction(()=>pendingWindows.length>0 && pendingWindows.every(({a})=>!a.pending));
    const held=await page.evaluate(async()=>{
      await new Promise(r=>setTimeout(r,780));
      const state=[!!document.querySelector('.wos-moving'),WarmthOS.depth,
        pendingWindows.every(({a})=>a.playState==='paused' || a.playbackRate===.01)];
      for (const {a} of pendingWindows) {
        a.playbackRate=1;
        if(a.playState==='paused')a.play();
      }
      return state;
    });
    assert.deepEqual(held,[true,1,true]);
    await settled('Settings',1);
    await back();
  }
  // A competing navigation must interrupt immediately, not wait for
  // blocked promises. Their eventual delivery cannot pop the new view.
  await start('pause');
  await page.waitForFunction(()=>pendingWindows.some(({a})=>a.playState==='paused'));
  await page.evaluate(()=>{window.hold=null;WarmthOS.home()});
  await done('Home',0);
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#help'));
  await done('Settings',1);
  await page.evaluate(()=>{deliver();return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
  await done('Settings',1);
  await page.frameLocator('.wos-win.top.ready[data-page="Settings"] iframe').locator('[data-wos="firstchat"]').click();
  await done('FirstChat',2);
  console.log('✓ Delayed shell completion, restored windows, pauses, slow playback, interruption and opening the offline lesson');
},{width:390,height:844},page=>page.addInitScript(()=>{
  if(window!==top)return;
  localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:'ultra'}));
  Object.defineProperty(navigator,'connection',{value:null,configurable:true});
  Object.defineProperty(navigator,'deviceMemory',{value:8,configurable:true});
}));

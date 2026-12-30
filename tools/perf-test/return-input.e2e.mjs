// Reproduce a real tap on a partially revealed chat, during the committed
// return slide. Hold just the moving cards. Do not replay a click in JS.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async page=>{
  const main=page.frameLocator('iframe[src*="Main.dc.html"]').last();
  const sheet=main.locator('.xm-sheet.in');
  const id=await page.evaluate(async()=>{
    const {character}=await api('characters',{name:'晴川',data:{age:25,persona:'老師'}});
    localStorage.setItem('warmth.mem.hint','1');
    WarmthOS.nav('Main.dc.html');
    return character.id;
  });
  await main.locator('.wx-ibody [data-k]').filter({hasText:'晴川'}).first().click();
  await main.locator('button[aria-label$="的資料卡"]:visible').first().click();
  await main.locator('button[aria-label^="聊天設定："]:visible').first().click();
  await sheet.locator('[data-xm=agent]').click();
  const action=k=>sheet.locator('.xm-agent [data-xa="'+k+'"]');
  await action('manage').click();
  await action('log').click();
  const active=page.frameLocator('.wos-win.top.ready iframe[src*="Agent.html"]');
  await active.locator('main').getByText('Link 操作紀錄',{exact:true}).first().waitFor();
  await page.waitForFunction(()=>!document.querySelector('.wos-moving'));
  await page.evaluate(()=>{
    const original=Element.prototype.animate;
    window.slides=[];
    Element.prototype.animate=function(frames,options){
      const a=original.call(this,frames,options);
      if(this.classList.contains('wos-win') && frames[0]?.transform?.includes('translate3d')){
        a.pause();
        a.currentTime=options.duration*.46;
        slides.push(a);
        if(slides.length===2)Element.prototype.animate=original;
      }
      return a;
    };
  });
  await active.locator('#back').click();
  await page.waitForFunction(()=>slides.length===2);
  const box=await action('bell').boundingBox();
  const x=box.x+box.width/2, y=box.y+box.height/2;
  const hits=await page.evaluate(([x,y])=>{
    const card=document.querySelector('.wos-win.top');
    const bounds=card.getBoundingClientRect();
    const target=document.elementFromPoint(x,y);
    const covered=document.elementFromPoint((bounds.left+innerWidth)/2,y);
    return {
      midway:bounds.left>x && bounds.left<innerWidth,
      foreground:card.dataset.page,
      target:target.tagName,
      page:target.closest('.wos-win')?.dataset.page,
      protected:covered.closest('.wos-win')===card && covered.tagName!=='IFRAME'
    };
  },[x,y]);
  assert.deepEqual(hits,{midway:true,foreground:'Agent',target:'IFRAME',page:'Main',protected:true});
  await page.touchscreen.tap(x,y);
  await active.locator('main').getByText('主動通知',{exact:true}).first().waitFor();
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-returning'));
  assert.equal(await active.locator('#actor').inputValue(),id);
  assert.equal(await page.locator('iframe[src*="Agent.html"]').count(),1);
  assert.equal(await page.evaluate(()=>WarmthOS.depth),2);
  await active.locator('#back').click();
  await page.waitForFunction(()=>WarmthOS.depth===1 && WarmthOS.current==='Main' && !document.querySelector('.wos-moving,.wos-returning'));
  console.log('PASS touch on revealed chat, covered area blocked, one navigation and clean return');
  // Set the clock to the middle of entry for deterministic hit testing. A
  // slow CI driver can otherwise miss before pointerdown. Change the rate,
  // not the play state. After down an unpinned button will move out of reach.
  const enter=async()=>{
    await page.evaluate(()=>{
      const original=Element.prototype.animate;
      window.entrySlide=null;
      Element.prototype.animate=function(frames,options){
        if(this.matches('.wos-win.wos-entering[data-page=Agent]') && frames[0]?.transform?.includes('translate3d')){
          Element.prototype.animate=original;
          const slide=original.call(this,frames,{...options,duration:1200,easing:'linear'});
          slide.playbackRate=0;
          slide.currentTime=600;
          return window.entrySlide=slide;
        }
        return original.call(this,frames,options);
      };
    });
    await action('log').click();
    const back=active.locator('#back');
    await back.waitFor();
    await page.waitForFunction(()=>entrySlide && entrySlide.currentTime===600 && entrySlide.playState==='running');
    await active.locator('#actor').focus();
    const r=await back.boundingBox();
    await page.mouse.move(r.x+r.width/2,r.y+r.height/2);
    await page.mouse.down();
    assert.equal(await page.evaluate(()=>entrySlide.playState),'paused');
    return back;
  };
  const back=await enter();
  const start=await back.boundingBox();
  // Hold past the long-press threshold while the underlying card is moving.
  await page.waitForTimeout(480);
  assert(Math.abs((await back.boundingBox()).x-start.x)<2,'stationary press must stay on Back');
  assert.equal(await page.evaluate(()=>entrySlide.playState),'paused');
  await page.mouse.up();
  await page.waitForFunction(()=>WarmthOS.depth===1 && WarmthOS.current==='Main' && !document.querySelector('.wos-moving'));
  const departing=await enter();
  await departing.evaluate(el=>{
    // Window capture runs before document capture. Record the result of
    // the real pointermove rather than sampling an intermediate frame
    // later, when a loaded renderer may already have finished the slide.
    top.dragState=null;
    el.ownerDocument.addEventListener('pointermove',()=>{
      top.dragState=top.entrySlide.playState;
    },{capture:true,once:true});
  });
  await page.mouse.move(310,323);
  assert.equal(await page.evaluate(()=>dragState),'running','drag must release the slide during the move');
  await page.mouse.up();
  await page.waitForFunction(()=>!document.querySelector('.wos-moving'));
  assert.equal(await page.evaluate(()=>WarmthOS.current),'Agent','drag must not click Back');
  await active.locator('#back').click();
  await page.waitForFunction(()=>WarmthOS.depth===1 && !document.querySelector('.wos-moving'));
  console.log('PASS moving Back, stationary press, drag cancellation and clean return');
},{width:390,height:844},page=>page.addInitScript(()=>{
  Object.defineProperty(navigator,'hardwareConcurrency',{value:8});
  Object.defineProperty(navigator,'deviceMemory',{value:8});
  Object.defineProperty(navigator,'connection',{value:null});
  if(top!==window) addEventListener('pointerdown',()=>{
    if(top.entrySlide?.playbackRate===0)top.entrySlide.playbackRate=1;
  },true);
  if(top===window) localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:'ultra',preload:false}));
}),{mobileTouch:true});

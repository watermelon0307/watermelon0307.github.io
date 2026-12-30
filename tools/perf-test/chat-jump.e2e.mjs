// Use the production scroll controller with real native overflow geometry.
// The direct and group panes both use it. No login, messages or API client.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser({width:390,height:844});
const errors=[];
page.on('pageerror',err=>errors.push(err.message));
try {
  await page.route('**/stick-probe',r=>r.fulfill({contentType:'text/html',body:`
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <style>#host{position:relative}#msglist,#group{height:280px;overflow:auto}.item{height:86px}</style>
    <div id="host"></div>
    <script src="/os/motion-engine.js"></script>
    <script src="/os/chat-scroll.js"></script>`}));
  await page.goto(base+'/stick-probe');
  await page.emulateMedia({reducedMotion:'no-preference'});
  const summary=await page.evaluate(async()=>{
    const host=document.getElementById('host');
    const mount=id=>{
      const el=document.createElement('div');
      el.id=id;
      el.innerHTML='<div class="item"></div>'.repeat(54);
      host.prepend(el);
      return el;
    };
    let list=mount('msglist');
    const controller=YWChatStick({find:()=>list,host:()=>host,active:()=>true});
    const {state}=controller;
    const frames=async(n=2)=>{while(n--)await new Promise(r=>requestAnimationFrame(r));};
    const delay=ms=>new Promise(r=>setTimeout(r,ms));
    function press() {
      const btn=host.querySelector('.yw-newmsg:not([hidden])');
      if(!btn)throw Error('missing jump button');
      btn.click();
    }
    async function older(){
      controller.release();
      list.scrollTop=280;
      controller.added(1);
      await frames(3);
    }
    await frames();
    await older();
    const start=list.scrollTop;
    press();
    controller.added(2);
    // Pressing the list must cancel the jump, even before the first frame.
    list.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
    const held=state();
    document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));
    list.append(list.lastElementChild.cloneNode());
    controller.added(1);
    await delay(820);
    const after=state(), offset=list.scrollTop;
    await older();
    press();
    // Let actual frames advance and add a reply partway through the trip.
    await frames(2);
    list.append(list.lastElementChild.cloneNode());
    controller.added(1);
    await delay(840);
    const finished=state();
    await older();
    press();
    controller.release(); // Search, another reader, or a restored bookmark.
    list.scrollTop=510;
    await delay(810);
    const released=state(), at=list.scrollTop;
    await older();
    press();
    const detached=list;
    list.remove();
    list=mount('group');
    controller.release();
    list.scrollTop=520;
    // WebKit can deliver a queued scroll for a discarded room before
    // the next frame binds its replacement. Its zero height isn't a
    // return to the latest message in the new room.
    detached.dispatchEvent(new Event('scroll'));
    const lateFollow=controller.atLatest();
    controller.follow();
    await frames(4);
    if (lateFollow || Math.abs(list.scrollTop-520)>1) throw Error('obsolete scroll pulled the new room to the latest message');
    const groupStart=list.scrollTop;
    controller.added(1);
    await frames();
    press();
    await frames();
    list.dispatchEvent(new WheelEvent('wheel',{bubbles:true,deltaY:-48}));
    list.scrollTop=Math.max(groupStart,list.scrollTop-540);
    const wheel=list.scrollTop;
    await delay(820);
    const group=state(), wheelAfter=list.scrollTop;
    await older();
    press();
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'PageUp',bubbles:true}));
    list.scrollTop=262;
    await delay(450);
    const keyboard=state(), keyTop=list.scrollTop;
    window.stickTest={older,press,state};
    return {held,after,start,offset,finished,released,at,wheel,group,wheelAfter,keyboard,keyTop};
  });
  console.log('Jump',JSON.stringify(summary));
  assert.equal(summary.held.stick,false);
  assert.equal(summary.after.stick,false);
  assert.equal(summary.held.unseen,3);
  assert.equal(summary.after.unseen,4);
  assert.ok(Math.abs(summary.offset-summary.start)<2);
  assert.equal(summary.finished.stick,true);
  assert.equal(summary.finished.unseen,0);
  assert.ok(summary.finished.gap<=1);
  assert.equal(summary.released.stick,false);
  assert.ok(Math.abs(summary.at-510)<2);
  assert.equal(summary.group.stick,false);
  assert.ok(Math.abs(summary.wheelAfter-summary.wheel)<2);
  assert.equal(summary.keyboard.stick,false);
  assert.ok(Math.abs(summary.keyTop-262)<2);
  await page.emulateMedia({reducedMotion:'reduce'});
  const still=await page.evaluate(async()=>{
    await stickTest.older();
    stickTest.press();
    return stickTest.state();
  });
  assert.equal(still.stick,true);
  assert.ok(still.gap<=1);
  assert.deepEqual(errors,[]);
} finally { await browser.close(); srv.close(); }

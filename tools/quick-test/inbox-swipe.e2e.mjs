// Inbox actions must follow a real pointer while late roster notifications
// arrive. Only count reads in a single synchronous burst of move events.
import assert from 'node:assert/strict';
import {start} from '../look-test/rig.mjs';

const fixture=await start(),{page,main:m}=fixture;
try {
  await page.addStyleTag({content:'#wos-island{display:none!important}'});
  await m.waitForFunction(()=>window.WXM?.kit && window.YWQL && window.WOS?.instance()?.__live);
  await m.evaluate(()=>{
    WOS.instance().setState({view:'inbox'});
    document.addEventListener('pointerdown',e=>window.swipeId=e.pointerId,true);
  });
  const row=m.locator('[data-wx="open"].wxm-sw').first();
  const actions=m.locator('.wxm-acts');
  await row.waitFor();
  const frames=()=>m.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  await frames();
  async function drag(from,to) {
    const box=await row.boundingBox();
    const point=x=>[box.x+x*box.width,box.y+box.height/2];
    const key=await row.getAttribute('data-k');
    await page.mouse.move(...point(from));
    await page.mouse.down();
    await page.mouse.move(...point(to));
    await frames();
    return {key,point};
  }
  const {key,point}=await drag(.79,.56);
  const reads=await row.evaluate(el=>{
    const id=window.swipeId;
    if(!el.hasPointerCapture(id))throw Error('pointer not captured');
    const old=Element.prototype.getBoundingClientRect;
    const rect=old.call(el);
    let reads=0;
    try {
      Element.prototype.getBoundingClientRect=function(){
        if(this===el || this===el.parentElement)reads++;
        return old.call(this);
      };
      for(let i=0;i<72;i++)el.dispatchEvent(new PointerEvent('pointermove',{
        bubbles:true,pointerId:id,buttons:1,clientX:rect.left+rect.width*.62-i,clientY:rect.top+rect.height/2
      }));
    }finally{Element.prototype.getBoundingClientRect=old}
    return reads;
  });
  await frames();
  // Another conversation changes after the user has already pressed.
  // Never replace the captured row, even on a forced paint.
  const other=await m.evaluate(key=>{
    const inst=WOS.instance(),other=Object.keys(inst.__live.convOf).find(k=>k!==key);
    if(!other)throw Error('second room required');
    inst.setState({unread:{...inst.state.unread,[other]:7}});
    return other;
  },key);
  await frames();
  const captured=await row.evaluate(el=>{
    const inMotion=el.style.transform!=='';
    WXM.kit.repaint();
    return {inMotion,connected:el.isConnected,capture:el.hasPointerCapture(window.swipeId)};
  });
  await page.mouse.move(...point(.08));
  await page.mouse.up();
  await frames();
  const visible=await actions.count();
  console.log(JSON.stringify({reads,captured,visible}));
  assert.deepEqual(captured,{inMotion:true,connected:true,capture:true});
  assert.equal(visible,1);
  assert.equal(reads,0,'no repeated geometry reads in a move burst');
  assert.equal(await actions.locator('button').count(),3);
  await m.evaluate(()=>WXM.kit.repaint());
  await frames();
  assert.equal(await actions.count(),1);
  assert.equal(await m.evaluate(other=>WXM.kit.find(other).unread,other),7);
  assert.equal(await row.evaluate(el=>!!el.style.transform),true);
  assert.equal(await m.evaluate(key=>[...document.querySelectorAll('[data-wx="open"][data-k]')]
    .filter(r=>r.dataset.k===key).some(r=>r.innerText.includes('7')),other),true,'other badge updated');
  const pin=actions.locator('[data-s=pin]');
  await pin.click();
  await m.waitForFunction(key=>WOS.instance().__live.convOf[key].pinned,key);
  await frames();
  assert.equal(await actions.count(),0);
  // If the target itself changes state the action must not address a stale record.
  await drag(.82,.18);
  await page.mouse.up();
  await frames();
  assert.equal(await actions.count(),1);
  await m.evaluate(key=>{
    const c=WOS.instance().__live.convOf[key];
    c.pinned=false;
    WXM.kit.repaint();
    c.pinned=true;
    WXM.kit.repaint();
  },key);
  await frames();
  assert.equal(await actions.count(),0,'different pin state must close');
  for(const reason of ['lostpointercapture','pointercancel','blur','wos:park']){
    const which=await drag(.8,.46);
    assert.equal(await actions.count(),1,reason);
    await row.evaluate((el,reason)=>{
      if(reason==='blur'||reason==='wos:park')dispatchEvent(new Event(reason));
      else el.dispatchEvent(new PointerEvent(reason,{pointerId:window.swipeId,bubbles:true}));
    },reason);
    await page.mouse.up();
    if(reason==='wos:park')await m.evaluate(()=>dispatchEvent(new Event('wos:unpark')));
    await frames();
    assert.equal(await actions.count(),0,reason);
    assert.equal(await row.evaluate(el=>el.style.transform),'',reason);
    assert.equal(await m.evaluate(()=>WOS.instance().state.view),'inbox',reason);
    assert.equal(which.key,key);
  }
  // Right swipe cancellation must not switch unread state or leave a hint.
  const unread=()=>m.evaluate(key=>!!WXM.kit.find(key).unread,key);
  const initial=await unread();
  await drag(.32,.73);
  assert.equal(await m.locator('.wxm-rh').count(),1);
  await m.evaluate(()=>dispatchEvent(new Event('blur')));
  await page.mouse.up();
  await frames();
  assert.equal(await unread(),initial);
  assert.equal(await m.locator('.wxm-rh').count(),0);
  const active=await drag(.32,.68);
  await m.evaluate(()=>WXM.kit.repaint());
  await page.mouse.move(...active.point(.84));
  await page.mouse.up();
  await m.waitForFunction(({key,initial})=>!!WXM.kit.find(key).unread!==initial,{key,initial});
  assert.equal(await m.locator('.wxm-rh,.wxm-acts').count(),0);
  assert.deepEqual(fixture.errs,[]);
  console.log('✓ inbox swipe, interrupted refresh, pin and unread actions, capture and cancellation');
}finally{await fixture.close()}

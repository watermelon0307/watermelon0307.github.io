// Exercise a parked chat, including actual keyboard input after switching back.
// No conversation is sent. The local profile has no model or account credentials.
import assert from 'node:assert/strict';

export async function verifySwitcher(page,frame) {
  const chat=page.locator('.wos-win[data-page=Main]'),draft=frame.locator('#draft');
  const ready=name=>page.locator('.wos-win.top.ready[data-page='+name+'] iframe').waitFor();
  const settle=()=>page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  const dialog=page.locator('dialog.wos-sw');
  const open=async()=>{
    await settle();
    await page.locator('.wos-win.top .wos-recents').tap();
    await dialog.waitFor();
    assert.equal(await chat.evaluate(el=>el.inert),true,'underlying chat receives no taps');
  };
  const choose=async name=>{
    await open();
    await dialog.locator('[data-page='+name+'] .wos-sw-open').tap();
    await dialog.waitFor({state:'detached'});
    await ready(name);
    await settle();
  };
  const state=()=>chat.evaluate(el=>({inert:el.inert,parked:el.classList.contains('warm')}));
  await draft.fill('未送出的草稿');
  await draft.blur();
  await settle();
  await page.evaluate(()=>WarmthOS.home());
  await page.locator('.wos-win.warm[data-page=Main]').waitFor({state:'attached'});
  assert.deepEqual(await state(),{inert:true,parked:true});
  await settle();
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
  await ready('Notes');
  await choose('Main');
  assert.deepEqual(await state(),{inert:false,parked:false},'active chat accepts input');
  assert.equal(await draft.inputValue(),'未送出的草稿');
  await draft.tap();
  await page.keyboard.press('End');
  await page.keyboard.insertText('＋');
  assert.equal(await draft.inputValue(),'未送出的草稿＋');
  await draft.blur();
  await choose('Notes');
  assert.deepEqual(await state(),{inert:true,parked:true},'parked chat stays inert');
  await choose('Main');
  assert.deepEqual(await state(),{inert:false,parked:false});
  assert.equal(await draft.inputValue(),'未送出的草稿＋');
  assert.equal(await frame.evaluate(()=>WOS.instance().__viewingConv()),'room_1');
  // Switch directly from the home indicator, without loading the card picker again.
  const quick=async(dx,name)=>{
    const r=await page.locator('.wos-win.top .wos-homebar').boundingBox();
    const x=r.x+r.width/2,y=r.y+r.height/2;
    if(page.context().browser().browserType().name()==='chromium'){
      const c=await page.context().newCDPSession(page);
      try{
        for(const d of [0,dx/3,dx]){
          await c.send('Input.dispatchTouchEvent',{type:d?'touchMove':'touchStart',touchPoints:[{x:x+d,y}]});
        }
        await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      }finally{await c.detach();}
    }else{
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x+dx,y,{steps:4});
      await page.mouse.up();
    }
    await settle();
    assert.equal(await page.evaluate(()=>WarmthOS.current),name,'swipe switches only the foreground app');
    await ready(name);
  };
  await quick(96,'Notes');
  assert.deepEqual(await state(),{inert:true,parked:true});
  await quick(-96,'Main');
  assert.deepEqual(await state(),{inert:false,parked:false});
  assert.equal(await draft.inputValue(),'未送出的草稿＋');
  assert.equal(await frame.evaluate(()=>WOS.instance().__viewingConv()),'room_1');
  // A rotation or the system back action may force-close an outgoing dialog.
  // Its animation completing later must not change the replacement's lock.
  await open();
  assert.equal(await page.evaluate(async()=>{
    WarmthSwitcher.close(false);
    WarmthSwitcher.close(true);
    return WarmthOS.switcher();
  }),true);
  await dialog.waitFor();
  await page.waitForTimeout(420);
  assert.deepEqual(await state(),{inert:true,parked:false});
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert.deepEqual(await state(),{inert:false,parked:false});
  assert.equal(await draft.inputValue(),'未送出的草稿＋');
  return {switches:3,typed:true,retained:true};
}

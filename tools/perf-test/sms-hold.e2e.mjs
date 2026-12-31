import assert from 'node:assert/strict';
import {smsFixture} from './sms-fixture.mjs';

// This is the explicitly labelled local simulation. Microphone access, real
// audio and the chat provider are not part of this interaction.
await smsFixture(16,async ({page,launch})=>{
  const f=await launch('Messages');
  await f.evaluate(()=>{
    window.sms=WOS.instance();
    sms.setData(d=>({...d,cfg:{...d.cfg,npc:0,weak:true}}));
    sms.open('ctester0');
    sms.kbPut('未發出的文字',6);
    sms.setState({sheet:'voice'});
    window.msgs=()=>sms.state.data.convs.ctester0.msgs;
  });
  const btn=f.locator('.sms-record');
  await btn.waitFor();
  await f.waitForFunction(()=>!document.documentElement.matches('.wos-covered,.wos-parked'));
  const ping=async type=>btn.evaluate((node,type)=>{
    const rect=node.getBoundingClientRect();
    node.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:48,isPrimary:true,button:0,
      clientX:rect.x+24,clientY:rect.y+28}));
  },type);
  for(const reason of ['pointercancel','lostpointercapture','park','room']){
    await ping('pointerdown');
    await f.waitForFunction(()=>!!sms.state.rec);
    if(reason==='room'){
      await f.evaluate(()=>{sms.open('ctester1');sms.setState({sheet:'voice'})});
    } else if(reason==='park') {
      await f.evaluate(()=>{
        window.dispatchEvent(new Event('wos:park'));
        window.dispatchEvent(new Event('wos:unpark'));
      });
    } else await ping(reason);
    await ping('pointerup');
    assert.deepEqual(await f.evaluate(()=>[msgs().length,sms.state.data.convs.ctester1.msgs.length,
      !!sms._recording,!!sms.state.rec,!!sms._recTick]),[0,0,false,false,false],reason);
  }
  await f.evaluate(()=>{sms.open('ctester0');sms.setState({sheet:'voice'})});
  await btn.focus();
  await page.keyboard.down('Space');
  // The DC runtime can commit the visible clock a frame after setState.
  await f.waitForFunction(()=>sms.state.recSeconds>=1 &&
    /[1-9]\d*″/.test(document.querySelector('.sms-record')?.parentElement?.innerText||''),null,{timeout:5000});
  assert.match(await btn.locator('..').innerText(),/[1-9]\d*″/);
  await page.keyboard.press('Escape');
  await page.keyboard.up('Space');
  assert.equal(await f.evaluate(()=>msgs().length),0);
  // A pointer release outside the button must not send a card.
  await f.evaluate(()=>sms.setState({sheet:'voice'}));
  await btn.hover();
  await page.mouse.down();
  await page.mouse.move(15,15,{steps:4});
  await page.mouse.up();
  await f.waitForFunction(()=>!sms.state.rec);
  assert.equal(await f.evaluate(()=>msgs().length),0);
  await btn.hover();
  await page.mouse.down();
  await f.waitForFunction(()=>!!sms.state.rec);
  await page.mouse.up();
  await f.waitForFunction(()=>msgs().length===1);
  await ping('pointerup');
  await f.waitForFunction(()=>msgs()[0].st==='failed');
  assert.deepEqual(await f.evaluate(()=>[msgs().length,msgs()[0].text,msgs()[0].t,
    sms.conv('ctester0').draft,!!sms.state.rec]),[1,'','voice','未發出的文字',false]);
  await f.evaluate(()=>sms.setState({sheet:''}));
  const play=f.getByRole('button',{name:'模擬播放語音'});
  await play.tap();
  await f.locator('.sms-voice-progress').waitFor();
  const seconds=await f.locator('.sms-voice-progress').evaluate(el=>el.style.animationDuration);
  assert.notEqual(seconds,'');
  await play.waitFor({timeout:4500});
  assert.equal(await f.locator('.sms-voice-progress').count(),0);
  console.log('PASS simulated card cancellation, focus, clock, release outside, single submission, no draft attached, timed playback');
});

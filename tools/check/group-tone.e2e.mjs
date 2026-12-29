// Count attempts to start audio, never play it. Keep the real group
// route, outbox and room settings. No model requests in mention-only mode.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
await withAngel(async page=>{
  const id=await page.evaluate(async()=>{
    angelAdd('pine',{age:27});angelAdd('sky',{age:26});
    const c=await api('conversations',{members:['pine','sky'],title:'散步'});
    await api('conversations/'+c.id,{settings:{speakMode:'mention'}},'PUT');
    WarmthOS.nav('Group.html',{});
    return c.id;
  });
  const win=page.locator('.wos-win.top.ready[data-page="Group"] iframe');
  const f=await (await win.elementHandle({timeout:30000})).contentFrame();
  await f.waitForFunction(id=>window.GR?.S.groups.some(g=>g.id===id),id);
  await f.evaluate(async id=>{
    await GR.openGroup(id);
    const probe=window.probe={player:0,created:0,closed:0,played:0,rejected:false};
    top.YWAudioUnlock=()=>{++probe.player;};
    Object.defineProperty(window,'AudioContext',{value:class{
      state='suspended';
      currentTime=0;
      constructor(){ if(probe.rejected)throw Error('disabled');++probe.created; }
      async resume(){this.state='running';}
      async close(){++probe.closed;this.state='closed';}
      createOscillator(){return {connect(){},frequency:{},start(){++probe.played;},stop(){}};}
      createGain(){return {connect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}};}
    }});
  },id);
  let total=0;
  async function send(){
    const t='散步 '+(++total);
    const d=f.locator('#gdraft');
    await d.fill(t);
    if(total===1){
      await d.dispatchEvent('keydown',{key:'Enter',repeat:true,bubbles:true,cancelable:true});
      await f.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
      assert.equal(await d.inputValue(),t);
    }
    await d.press('Enter');
    await f.waitForFunction(text=>GR.S.msgs.some(m=>!m.local&&m.sender==='user'&&m.content===text),t);
  }
  async function check(created,closed,played){
    const s=await f.evaluate(()=>({...probe,sends:GR.S.msgs.filter(m=>m.sender==='user').length}));
    assert.equal(s.player,0,'sending text must not open the top-level audio graph');
    assert.deepEqual([s.created,s.closed,s.played,s.sends],[created,closed,played,total]);
  }
  const settings=patch=>f.evaluate(value=>GR.saveSettings(value),patch);
  await send();await check(0,0,0);
  await settings({tone:'none'});await send();await check(0,0,0);
  await settings({tone:'soft',dnd:true});await send();await check(0,0,0);
  await settings({dnd:false});await send();await send();await check(1,0,0);
  await f.evaluate(()=>GR.tone('soft'));await check(1,0,2);
  await settings({dnd:true});await check(1,1,2);
  await settings({dnd:false});await send();await check(2,1,2);
  await f.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:park')));
  await check(2,2,2);
  await f.evaluate(()=>{window.dispatchEvent(new CustomEvent('wos:unpark'));probe.rejected=true;});
  await send();await check(2,2,2);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('✓ Silent text, muted tone, do not disturb, one chime context, parking, blocked audio and confirmed messages');
});

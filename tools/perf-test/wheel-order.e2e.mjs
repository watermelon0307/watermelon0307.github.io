// Native input runs in chat-recovery.e2e. Also force the less common
// event orderings without relying on a particular compositor schedule.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,browser,srv}=await localBrowser();
try{
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><main style="position:relative"></main>');
  await page.addScriptTag({path:'os/chat-scroll.js'});
  const samples=await page.evaluate(async()=>{
    const host=document.querySelector('main');
    let box,changes=[];
    const s=YWChatStick({find:()=>box,host:()=>host,active:()=>true,onScroll:v=>changes.push(v)});
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    async function reset(){
      box?.remove();
      box=document.createElement('div');
      box.id='msglist';
      box.style='width:300px;height:300px;overflow:auto';
      box.innerHTML='<div style="height:1200px"></div>';
      // This fixture moves the scroll offset itself. Do not let WebKit
      // scroll a second time as a default action of a synthetic event.
      box.addEventListener('wheel',event=>event.preventDefault(),{passive:false});
      host.prepend(box);
      s.force();
      await frame();
      await frame();
      if(s.state().gap)throw Error('initial alignment failed');
      changes=[];
    }
    const wheel=(data={})=>box.dispatchEvent(new WheelEvent('wheel',{cancelable:true,deltaY:-28,...data}));
    const move=()=>{box.scrollTop-=28;box.dispatchEvent(new Event('scroll'));};
    const samples={};
    for(const order of ['wheel','scroll','frame','resize','queued']){
      await reset();
      if(order==='queued')s.force();
      if(order==='wheel')wheel();
      if(order==='resize'){
        box.scrollTop-=28;
        s.follow();
        await frame();
      } else move();
      if(order==='frame'){s.follow();await frame();}
      if(order!=='wheel')wheel();
      s.follow();
      await frame();
      const start=s.state();
      box.firstElementChild.style.height='1250px';
      s.added(1);
      await frame();
      await frame();
      samples[order]={start,after:s.state(),reader:changes.includes(false)};
    }
    // A new message can be queued between the compositor and the wheel
    // listener. Count it exactly once when the gesture is confirmed.
    await reset();
    move();
    s.added(1);
    box.firstElementChild.style.height='1250px';
    wheel();
    await frame();
    samples.during=s.state();
    // A busy frame can leave the passive event behind a timer. Reproduce
    // that ordering without real sleeps or a device-specific frame rate.
    // Data arriving in this gap still belongs to the reading position.
    for(const arrival of ['late','laterRow','cancelled','latestAgain','switchRoom']){
      await reset();
      const native=window.setTimeout;
      const timers=[];
      window.setTimeout=(fn,ms,...args)=>{
        timers.push(()=>fn(...args));
        return -timers.length;
      };
      try { move(); } finally { window.setTimeout=native; }
      if(!timers.length)throw Error('No position check scheduled');
      if(arrival==='laterRow')s.added(1);
      timers.forEach(run=>run());
      if(arrival==='switchRoom')await reset();
      if(arrival==='cancelled')s.force();
      if(arrival==='latestAgain'){
        box.scrollTop=box.scrollHeight;
        box.dispatchEvent(new Event('scroll'));
      }
      if(arrival!=='cancelled')wheel();
      if(arrival==='laterRow')box.firstElementChild.style.height='1250px';
      await frame();
      await frame();
      samples[arrival]=s.state();
    }
    // Layout re-anchoring or a zoom/horizontal gesture alone does not
    // detach a conversation. The next reply continues to follow.
    for(const order of ['layout','zoom','sideways','reversed','replaced']){
      await reset();
      move();
      if(order==='zoom')wheel({ctrlKey:true});
      if(order==='sideways')wheel({deltaX:40,deltaY:-1});
      if(order==='reversed')wheel({deltaY:12});
      if(order==='replaced')await reset();
      await new Promise(done=>setTimeout(done,175));
      box.firstElementChild.style.height='1300px';
      s.added(1);
      await frame();
      await frame();
      samples[order]=s.state();
    }
    await reset();
    box.firstElementChild.style.height='1260px';
    s.added(1);
    await frame();
    samples.growing=s.state();
    return samples;
  });
  const latest={gap:0,unseen:0,stick:true};
  assert.deepEqual(samples.during,{stick:false,unseen:1,gap:78});
  delete samples.during;
  assert.deepEqual(samples.late,{stick:false,unseen:0,gap:28},'Timer must not erase a pending wheel notch');
  assert.deepEqual(samples.laterRow,{stick:false,unseen:1,gap:78},'Keep the one incoming message');
  delete samples.late;
  delete samples.laterRow;
  for(const [key,value] of Object.entries(samples)){
    const expected='start' in value ? {
      start:{stick:false,unseen:0,gap:28},after:{stick:false,unseen:1,gap:78},reader:true
    }:latest;
    assert.deepEqual(value,expected,key);
  }
  console.log('PASS wheel, scroll, delayed input, automatic alignment and room change');
}finally{await browser.close();srv.close();}

// Exercise a first seek on a fresh recording. Capture the actual media
// clock and ranges if a late waiting event outlives the real seek.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {width,viewport,storyServer} from './story-fixture.mjs';
const service=storyServer();
const cycles=Number(process.env.FM_SEEKS||4);
await withAngel(async page=>{
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const frame=page.frameLocator('iframe[src*="Angel.html"]').last();
  const f=s=>frame.locator(s),a=f('.af-story audio'),phase=f('[data-phase]');
  await f('#annav [data-tab=live]').tap();await f('#anmain [data-sub=fm]').tap();
  for(let i=0;i<cycles;i++){
    await f('#anmain [data-a=fm-narrated]').tap();
    await f('[data-mark="0"]:enabled').waitFor();
    await f('[data-speed]').selectOption('1.15');
    const before=service.requests.length;
    await a.evaluate(el=>{
      let durations=0;
      const trace=window.mediaTrace=[];
      const ranges=r=>Array.from({length:r.length},(_,i)=>[r.start(i),r.end(i)]);
      const started=performance.now();
      function log(name){
        if(name==='durationchange'){durations++;return;}
        const sample=name==='stopped'||name==='test';
        if(trace.length>=80)trace.shift();
        trace.push([name,Math.round(performance.now()-started),Math.round(el.currentTime*1000),
          el.readyState,el.networkState,+el.paused,+el.seeking,+el.muted,document.querySelector('[data-phase]')?.textContent,
          durations,sample?ranges(el.buffered):null,sample?ranges(el.seekable):null,el.error?.code]);
      }
      for(const k of ['waiting','stalled','seeked','seeking','play','playing','pause','durationchange',
        'loadedmetadata','loadeddata','canplay','progress','error','suspend','timeupdate'])el.addEventListener(k,()=>log(k));
      window.mediaMark=log;
    });
    try{
      await f('[data-part="1"]').first().tap();
      await phase.filter({hasText:'播放中'}).waitFor();
      // In every second run, delay delivery of the native timeupdate
      // notification. The real decoder must be allowed to keep advancing.
      await a.evaluate((el,delay)=>{
        window.mediaMark('test');
        if(delay){
          const quiet=e=>e.stopImmediatePropagation();
          el.addEventListener('timeupdate',quiet,true);
          window.resumeClock=()=>el.removeEventListener('timeupdate',quiet,true);
        }
        el.dispatchEvent(new Event('waiting'));
      },i%2);
      await phase.filter({hasText:'播放中'}).waitFor();
      const active=await a.evaluate(el=>({t:el.currentTime,playing:!el.paused,unmuted:!el.muted}));
      assert(active.unmuted&&active.playing&&active.t>=47.9&&active.t<57,JSON.stringify(active));
      const data=await a.evaluate(el=>new Promise(done=>{
        const from=el.currentTime,begin=performance.now();
        function poll(){
          if(el.currentTime>from+.24||performance.now()-begin>6000)
            done([el.currentTime-from,Math.round(performance.now()-begin)]);
          else setTimeout(poll,45);
        }
        poll();
      }));
      assert(data[0]>.24,JSON.stringify(data));
      assert.equal(await a.evaluate(el=>el.playbackRate.toFixed(2)),'1.15');
      await a.evaluate(()=>{window.resumeClock?.();delete window.resumeClock;});
      console.log('First seek',width,i,active.t.toFixed(3),data[1],service.requests.slice(before).length);
    }catch(e){
      console.log('Range requests',service.requests.slice(before));
      console.log('Events',JSON.stringify(await a.evaluate(()=>{mediaMark('stopped');return mediaTrace;})));
      throw e;
    }
    await f('#ansheet .an-sh-h [data-a=close]').tap();
    await a.waitFor({state:'detached'});
  }
  assert.equal(await page.evaluate(()=>sim.calls),0);
},viewport,null,service);

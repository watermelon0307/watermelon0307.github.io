// Warm navigation on local material, separated from network/model latency.
// Use a real local course, one isolated profile, a 360 CSS-pixel viewport.
// Measure both synchronous DOM work and the first frame after the entrance.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,context,page,base,srv}=await localBrowser({width:360,height:740},[],{mobileTouch:true});
const errors=[];
let downloads=0;
page.on('request',r=>{if(new URL(r.url()).pathname==='/os/academy/zh.json')downloads++;});
page.on('pageerror',e=>errors.push(e.message));
try{
  await page.goto(base+'/os/Academy.html#zh');
  await page.locator('.ac-path [data-a=ch][data-v=CY1]').waitFor();
  await context.setOffline(true);
  for(const reducedMotion of ['no-preference','reduce']){
    await page.emulateMedia({reducedMotion});
    const measurements=await page.evaluate(async()=>{
      const frame=()=>new Promise(requestAnimationFrame);
      const root=document.querySelector('#acview');
      const steps=[
        ['[data-a=ch][data-v=CY1]','.ac-chhead'],
        ['[data-a=read]','.ac-gram article'],
        ['[data-a=back]','.ac-chhead'],
        ['[data-a=back]','.ac-path'],
        ['[data-a=book]','#acq'],
        ['[data-a=back]','.ac-path']
      ];
      const sync=[],visible=[],settled=[],shift=[],paths={};
      const compact=matchMedia('(pointer: coarse), (max-width: 740px)').matches;
      await document.fonts.ready;
      for(let n=0;n<5;n++)for(const [from,to] of steps){
        await frame();
        const button=root.querySelector(from);
        if(!button||button.disabled)throw Error(from);
        const start=performance.now();
        button.click();
        sync.push(performance.now()-start);
        const target=root.querySelector(to);
        if(!target)throw Error(to);
        const top=target.closest('#acview > *');
        if(target.clientWidth<1||root.scrollWidth>root.clientWidth+1)throw Error('layout '+to);
        let first=true;
        do{
          await frame();
          const elapsed=performance.now()-start;
          const opacity=Number(getComputedStyle(top).opacity);
          if(first&&opacity>=0.5){visible.push(elapsed);first=false;}
          const entering=root.getAnimations({subtree:true}).some(a=>a.animationName==='acIn'&&a.playState!=='finished');
          if(entering&&(compact||matchMedia('(prefers-reduced-motion: reduce)').matches))throw Error('unnecessary transition '+to);
          if(!entering){
            if(first)throw Error('invisible '+to);
            settled.push(elapsed);break;
          }
          if(elapsed>3000)throw Error('stalled '+to);
        }while(true);
        const targetMs=settled.at(-1);
        (paths[to]??=[]).push(targetMs);
        shift.push(root.scrollTop);
      }
      const summary=arr=>{
        const sorted=arr.slice().sort((a,b)=>a-b);
        const at=p=>+sorted[Math.ceil(arr.length*p)-1].toFixed(1);
        return {p50:at(.5),p95:at(.95),max:at(1)};
      };
      return {samples:settled.length,sync:summary(sync),visible:summary(visible),settled:summary(settled),paths:Object.fromEntries(Object.entries(paths).map(([k,v])=>[k,summary(v)])),reset:shift.every(y=>y===0)};
    });
    console.log(JSON.stringify({browser:browser.browserType().name(),reducedMotion,...measurements}));
    assert.equal(measurements.samples,30);
    assert.equal(measurements.reset,true);
  }
  assert.equal(downloads,1);
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}

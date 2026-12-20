// A large landscape sheet is interactive throughout its entrance. Test
// the live transition as well as the settled layout, including slow frames.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser({width:1180,height:820},
  ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);
const errors=[];
try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/os/Hop.html');
  await page.waitForFunction(()=>window.__hop?.G&&window.__hop?.S,null,{timeout:40000});
  for(const motion of ['no-preference','reduce']){
    await page.emulateMedia({reducedMotion:motion});
    await page.locator('.hop-top [data-a=settings]').waitFor({timeout:20000});
    const result=await page.evaluate(async()=>{
      const sizes=[];
      const root=document.getElementById('hopsheet');
      const sample=()=>{
        const buttons=Array.from(root.querySelectorAll('button,select,input:not([type=checkbox])'))
          .map(el=>el.getBoundingClientRect()).filter(r=>r.width>0&&r.height>0);
        if(buttons.length)sizes.push(Math.min(...buttons.map(r=>Math.min(r.width,r.height))));
      };
      document.querySelector('.hop-top [data-a=settings]').click();
      sample();
      const start=performance.now();
      do{
        await new Promise(resolve=>requestAnimationFrame(resolve));
        sample();
      }while(performance.now()-start<650||sizes.length<3&&performance.now()-start<5000);
      return {min:Math.min(...sizes),first:sizes[0],last:sizes.at(-1),frames:sizes.length};
    });
    console.log('landscape',motion,result);
    assert.ok(result.frames>=2&&result.min>=43.5,'settings hit targets must remain 44px during entrance');
    await page.locator('#hopsheet .hop-x').click();
    await page.waitForFunction(()=>document.getElementById('hopsheet').hidden);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}

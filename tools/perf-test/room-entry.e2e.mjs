// Real W3D startup on a software renderer. A manually requested intro
// should still run while ordinary entry avoids the second warm-up.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

async function inspect(mode){
  const {page,browser,srv,base}=await localBrowser({width:390,height:844},
    ['--use-gl=swiftshader','--enable-unsafe-swiftshader']);
  try{
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.addInitScript(()=>{
      window.entryMeasurements=[];
      const observe=new MutationObserver(rows=>{
        for(const r of rows)if(r.target.id==='sp'&&r.attributeName==='data-mode'){
          window.entryMeasurements.push([r.target.getAttribute('data-mode'),Math.round(performance.now())]);
        }
      });
      observe.observe(document,{attributes:true,subtree:true,attributeFilter:['data-mode']});
    });
    await page.goto(base+'/os/Space.html'+mode,{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(()=>window.__space?.stage?.renderer?.info.render.calls>0&&
      document.querySelector('#sp[data-mode="live"] #spmore')&&
      document.querySelector('#spstage canvas')?.style.visibility!=='hidden',null,{timeout:120000});
    const state=await page.evaluate(()=>{
      const e=window.__space,q=e.W3D.Q;
      return {soft:e.W3D.gpu.soft,tier:q.tier,reduced:e.W3D.reduced,objects:e.furn.length,
        modes:window.entryMeasurements,ready:Math.round(performance.now())};
    });
    assert(state.objects>0);
    assert.equal(state.reduced,false);
    if(mode)assert(state.modes.filter(([k])=>k==='intro').length>=2);
    if(!mode&&state.soft&&state.tier==='low')assert(state.modes.filter(([k])=>k==='intro').length<=1);
    await page.locator('#spmore').click({timeout:20000});
    await page.locator('#spq').waitFor();
    assert.deepEqual(errors,[]);
    console.log(mode||'default',JSON.stringify(state));
    return state;
  }finally{
    await browser.close();srv.close();
  }
}
const a=await inspect('?intro=short'),b=await inspect('');
if(a.soft&&b.soft)console.log('Software entry in this run (ms)',a.ready,b.ready);

// Physical-device FPS is a separate acceptance step. This measures real
// browser draw calls and checks loss of a WebGL context on a local profile.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async page=>{
  const f=page.frameLocator('iframe[src*="Isles.html"]').last(),q=s=>f.locator(s);
  const go=async(act,id)=>{
    const pick=q('[data-act="'+act+'"]'+(id==null?'':'[data-id="'+id+'"]')).first();
    await q('#isles[aria-busy=false]').waitFor();
    await pick.click();
    await q('#isles[aria-busy=false]').waitFor();
  };
  const counts=()=>q('#world').evaluate(el=>el.ownerDocument.defaultView.draws);
  const network=[];
  page.on('request',r=>network.push(r.url()));
  await page.evaluate(()=>WarmthOS.nav('Isles.html',{}));
  await q('[data-act=solo]').waitFor();
  assert.ok(!network.some(path=>path.includes('os/isles/spatial.mjs')||path.includes('os/isles/music.mjs')));
  await go('solo');
  const c=q('#world canvas');
  await c.waitFor();
  assert.equal(await c.evaluate(c=>!!c.getContext('webgl2')),true);
  const scene=c=>q('body').evaluate(c);
  assert.ok((await counts())?.frames>0,'No measured WebGL frames');
  await page.waitForTimeout(450);
  const stable=await counts();
  assert.ok(stable.peakInstances>500);
  assert.ok(stable.peakCalls>0&&stable.peakCalls<=60);
  await page.waitForTimeout(450);
  assert.deepEqual(await counts(),stable,'idle view should not continuously redraw');
  await go('lens','rotate');await go('lens','wide');
  await page.waitForTimeout(105);
  const changed=await counts();
  assert.ok(changed.frames>stable.frames);
  await go('lens','wide');
  await c.evaluate(c=>c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await q('#controls [data-act=mode] .ico').waitFor();
  await q('[data-act=mode][title="切換到立體地圖"]').waitFor();
  assert.ok(await scene(el=>!!el.querySelector('#world canvas')?.getContext('2d')));
  await go('jump',0);await go('light',0);
  assert.equal(await page.evaluate(async()=>(await api('core/isles')).lit),1);
  await go('mode');
  assert.equal(await c.evaluate(c=>!!c.getContext('webgl2')),true);
  await c.evaluate(c=>{window.ctxBeforeLeaving=c.getContext('webgl2');});
  await go('back');
  await q('[data-act=solo]').waitFor();
  assert.ok(await scene(el=>el.ownerDocument.defaultView.ctxBeforeLeaving.isContextLost()));
  assert.equal(await q('#world canvas').count(),0);
  assert.ok(!network.some(p=>p.includes('isles_music')||p.includes('air_voice')));
  console.log('WebGL2 on demand',changed,'idle draws 0, forced GPU loss, continued in 2D, returned to 3D, context released.');
},{width:844,height:390},async page=>{
  await page.addInitScript(()=>{
    if(window===top)return;
    const counters=window.draws={peakCalls:0,peakInstances:0,frames:0};
    const proto=globalThis.WebGL2RenderingContext?.prototype;
    let calls=0,instances=0;
    if(!proto)return;
    const clear=proto.clear;
    proto.clear=function(...args){
      counters.frames++;calls=instances=0;
      return clear.apply(this,args);
    };
    for(const name of ['drawElementsInstanced','drawArraysInstanced']){
      const orig=proto[name];
      proto[name]=function(...args){
        calls++;instances+=args.at(-1);
        counters.peakCalls=Math.max(counters.peakCalls,calls);
        counters.peakInstances=Math.max(counters.peakInstances,instances);
        return orig.apply(this,args);
      };
    }
  });
});

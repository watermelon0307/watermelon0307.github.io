// Real landscape WebGL. Delay only the game's animation callback. The UI,
// simulation, GPU resources, hit targets and preference changes remain live.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser({width:1180,height:820},
  ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);
try{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    const raf=window.requestAnimationFrame.bind(window);
    window.renderSamples=0;
    window.requestAnimationFrame=f=>f.name!=='loop'?raf(f):raf(()=>{
      const scene=window.__hop?.S;
      const delay=scene?.renderer.getPixelRatio()<1?0:140;
      setTimeout(()=>{window.renderSamples++;f(performance.now());},delay);
    });
  });
  await page.goto(base+'/os/Hop.html');
  await page.waitForFunction(()=>window.__hop?.S&&window.__hop?.G,null,{timeout:40000});
  const choice=page.locator('#hopsheet select[data-set="quality"]');
  const choose=async value=>{
    await choice.selectOption(value);
    assert.equal(await choice.inputValue(),value);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.hop.v1')).set.quality),value);
  };
  const now=()=>page.evaluate(()=>{
    const s=__hop.S;
    return {w:s.W,h:s.H,canvas:s.renderer.domElement.width,dpr:s.renderer.getPixelRatio(),level:s.quality,
      setting:__hop.ST.set.quality,shadows:s.renderer.shadowMap.enabled,samples:window.renderSamples};
  });
  const advance=async n=>{
    const last=await page.evaluate(()=>window.renderSamples);
    await page.waitForFunction(end=>window.renderSamples>=end,last+n,{timeout:28000});
  };
  await page.locator('.hop-top [data-a=settings]').click();
  await choose('high');
  await advance(9);
  const manual=await now();
  assert.deepEqual([manual.setting,manual.dpr,manual.level,manual.shadows],['high',1,'high',true]);
  await choose('auto');
  await page.waitForFunction(()=>__hop.S.renderer.getPixelRatio()<1,null,{timeout:28000});
  const auto=await now();
  assert.deepEqual([auto.setting,auto.level,auto.shadows],['auto','low',false]);
  assert.equal(auto.canvas,Math.floor(auto.w*auto.dpr));
  assert.deepEqual([auto.w,auto.h],[manual.w,manual.h]);
  assert.equal(auto.dpr,.65);
  await page.setViewportSize({width:820,height:1180});
  await page.waitForFunction(()=>__hop.S.H>__hop.S.W);
  const rotated=await now();
  assert.equal(rotated.canvas,Math.floor(rotated.w*rotated.dpr));
  await choose('low');
  assert.equal((await now()).dpr,1,'hand-picked quality restores native pixels');
  await choose('mid');
  await advance(9);
  const mid=await now();
  assert.deepEqual([mid.setting,mid.dpr,mid.level,mid.shadows],['mid',1,'mid',true]);
  await choose('auto');
  await page.waitForFunction(()=>__hop.S.renderer.getPixelRatio()<1,null,{timeout:28000});
  await page.locator('#hopsheet .hop-x').click();
  await page.waitForFunction(()=>document.getElementById('hopsheet').hidden);
  await page.locator('.hop-go[data-m=classic]').click();
  await page.waitForFunction(()=>__hop.G.match?.me?.st==='ready'&&!__hop.G.match.attract);
  const canvas=await page.locator('#hop canvas').first().boundingBox();
  assert(canvas);
  await page.mouse.move(canvas.x+canvas.width*.5,canvas.y+canvas.height*.72);
  await page.mouse.down();
  try{
    await page.waitForFunction(()=>{
      const m=__hop.G.match;
      return m.me.st==='charge'&&m.t-m.me.c0>=__hop.E.T_FULL;
    },null,{timeout:12000});
  }finally{await page.mouse.up();}
  await page.waitForFunction(()=>document.getElementById('hop').dataset.screen==='result',null,{timeout:16000});
  assert.equal(await page.evaluate(()=>__hop.play.res.mode),'classic');
  assert.deepEqual(errors,[]);
  console.log({manual,auto,rotated,mid});
  console.log('✓ manual quality, automatic slowdown, rotation, WebGL resolution, full power and settlement');
}finally{await browser.close();srv.close();}

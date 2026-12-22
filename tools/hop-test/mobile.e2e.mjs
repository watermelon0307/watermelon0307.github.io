// Mobile input, lost WebGL, scene swaps during a jump, and independent players.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const kit=process.env.CHECK_WEBKIT==='1', flat=kit || !!process.env.HOP_NO_GL;
const {browser,page:p,base,srv}=await localBrowser({width:390,height:844},
  flat?['--disable-3d-apis']:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],{mobileTouch:true});
p.setDefaultTimeout(24000);
const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
const pad=p.locator('.hop-press');
const ui=id=>p.locator('[data-a="'+id+'"]:visible').first();
const shot=async n=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/hop-'+(flat?'paper-':'3d-')+n+'.png',scale:'css'});};
const ready=()=>p.waitForFunction(()=>!__hop.G.match.frozen && !__hop.G.match.paused && __hop.G.match.me.st==='ready');
const press=(type,id,x,y,el=pad)=>el.dispatchEvent('pointer'+type,{button:0,clientX:x,clientY:y,pointerId:id,pointerType:'touch'});
const state=()=>p.evaluate(()=>{
  const m=__hop.G.match,me=m.me;
  return {mode:m.mode,seed:m.seed,t:m.t,phase:me.st,score:me.run.score,idx:me.run.idx,jumps:me.jumps,partner:m.rival?.st,paused:m.paused};
});
const display=async text=>{
  await p.selectOption('[data-local=display]',text);
  await p.waitForFunction(t=>document.querySelector('#hop').dataset.renderer===t && !document.querySelector('[data-local=display]').disabled,text,{timeout:35000});
};
// A device can expose WebGL2 but flag a severe performance caveat. Auto
// should bypass the large 3D module. The manual 3D override stays available.
async function lowPowerCheck(){
  const sample=await p.context().newPage();
  const downloads=[];
  sample.setDefaultTimeout(30000);
  sample.on('pageerror',e=>errors.push(e.message));
  sample.on('request',r=>{
    const file=new URL(r.url()).pathname;
    if(/\/(?:hop-scene|three\.min)\.js$/.test(file))downloads.push(file);
  });
  try {
    await sample.addInitScript(()=>{
      const original=HTMLCanvasElement.prototype.getContext;
      window.checks=0;
      HTMLCanvasElement.prototype.getContext=function(type,opts){
        if(type==='webgl2'&&opts?.failIfMajorPerformanceCaveat){window.checks++;return null;}
        return original.apply(this,arguments);
      };
    });
    await sample.goto(base+'/os/Hop.html');
    await sample.waitForFunction(()=>window.__hop?.S?.flat);
    assert.deepEqual(downloads,[]);
    assert.equal(await sample.evaluate(()=>checks),1);
    await sample.locator('.hop-top [data-a=settings]').tap();
    const pick=sample.locator('[data-local=display]');
    assert.equal(await pick.inputValue(),'auto');
    if(!flat){
      await pick.selectOption('3d');
      await sample.waitForFunction(()=>!!__hop.S.renderer);
      assert(downloads.some(path=>path.endsWith('/three.min.js')));
      await pick.selectOption('auto');
      await sample.waitForFunction(()=>__hop.S.flat);
      assert.equal(await sample.evaluate(()=>checks),2);
      assert.equal(await sample.locator('#hopc').count(),1);
    }
    console.log('✓ 裝置回報 3D 過慢時自動使用輕量畫面，不預載 3D 資源');
  } finally {await sample.close()}
}
try{
  await lowPowerCheck();
  if(kit)await p.addInitScript(()=>localStorage.setItem('warmth.local.hop.display','flat'));
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.goto(base+'/os/Hop.html');
  await p.waitForFunction(()=>window.__hop?.G && __hop.S,null,{timeout:40000});
  assert.equal(await p.locator('#hop').getAttribute('data-renderer'),flat?'flat':'3d');
  await p.evaluate(()=>__hop.launch('casual'));
  await ready();
  for(const [w,h] of [[320,568],[568,320],[844,390],[390,844],[820,1180]]){
    await p.setViewportSize({width:w,height:h});
    await p.waitForFunction(w=>__hop.S.W===w,w);
    const b=await pad.boundingBox();
    assert.ok(b.width>=120 && b.height>=46 && b.x>w/2-18 && b.x+b.width<=w && b.y+b.height<=h);
    const x=b.x+b.width/2,y=b.y+b.height/2;
    await press('down',14,x,y);
    await p.waitForSelector('.hop-meter.on');
    assert.equal((await state()).phase,'charge');
    const safe=await pad.evaluate(el=>{
      const a=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(a.left+a.width/2,a.top+a.height/2)) &&
        ['.hop-ctl','.hop-meter'].every(q=>{
          const b=document.querySelector(q).getBoundingClientRect();
          return a.bottom<=b.top||b.bottom<=a.top||a.right<=b.left||b.right<=a.left;
        });
    });
    assert.ok(safe,w+' charge, finish, and guidance do not overlap');
    if(w===390||w===568)await shot('control-'+w);
    await press('move',14,x,y-94,p.locator('#hop'));
    await press('up',14,x,y,p.locator('#hop'));
    const m=await state();assert.equal(m.phase,'ready');assert.equal(m.jumps.length,0);
  }
  await p.setViewportSize({width:390,height:844});
  await ui('pause').tap();await ui('settings').tap();
  await p.selectOption('[data-local=hand]','left');
  assert.equal(await p.evaluate(()=>localStorage.getItem('warmth.local.hop.hand')),'left');
  await p.locator('#hopsheet .hop-back').tap();await ui('resume').tap();
  await ready();
  assert.ok((await pad.boundingBox()).x<30);
  // Accessibility activation (detail=0) cannot use pointer capture.
  await pad.evaluate(el=>el.click());
  assert.equal((await state()).phase,'charge');
  await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
  assert.equal((await state()).phase,'ready');
  await p.mouse.move(60,792);await p.mouse.down();
  await p.waitForFunction(()=>__hop.G.match.me.st==='charge');
  await p.mouse.move(60,657,{steps:3});
  await p.mouse.up();
  assert.equal((await state()).jumps.length,0);
  // Deterministically release through the game engine and freeze mid-flight.
  await p.evaluate(()=>{
    const H=__hop,m=H.G.match,r=m.me,from=H.E.where(r.tr,r.run,m.t),to=H.E.plat(r.tr,1);
    document.querySelector('.hop-press').click();
    r.c0=m.t-H.E.holdOf(Math.hypot(to.x-from.x,to.z-from.z)/H.E.D_MAX);
    document.querySelector('.hop-press').click();
    H.G.frame(.08);
    document.querySelector('#hophud [data-a=pause]').click();
  });
  const air=await state();assert.equal(air.phase,'air');assert.equal(air.jumps.length,1);assert.ok(air.paused);
  await ui('settings').tap();
  if(!flat){
    await display('flat');
    assert.deepEqual(await state(),air);
    await display('3d');
    assert.deepEqual(await state(),air);
    await p.evaluate(()=>document.querySelector('#hopc').dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
    await p.waitForFunction(()=>__hop.S.flat);
    assert.deepEqual(await state(),air);
    console.log('✓ 半空切換輕量與 3D，再模擬 iOS 回收 WebGL，保留同一局');
  }
  await p.locator('#hopsheet .hop-back').tap();await ui('resume').tap();await ready();
  const landed=await state();assert.equal(landed.idx,1);assert.equal(landed.jumps.length,1);
  await shot('landed');
  assert.ok(await p.evaluate(()=>{
    const c=__hop.S.snapshot(280);
    return c.width===280 && c.height>0 && c.getContext('2d').getImageData(100,100,1,1).data[3]>0;
  }));
  console.log('✓ 單手蓄力、滑動取消、輔助使用啟用、暫停、落地與分享畫面');
  await p.evaluate(()=>{__hop.act('quit');__hop.ST.ui.race.type='local';__hop.launch('race');});
  await ready();
  assert.equal(await pad.count(),0);
  assert.equal(await p.evaluate(()=>__hop.S.views),2);
  const root=p.locator('#hop');
  await press('down',12,130,162,root);await press('down',13,130,600,root);
  assert.equal((await state()).partner,'charge');assert.equal((await state()).phase,'charge');
  await press('cancel',12,130,162,root);
  assert.equal((await state()).partner,'ready');assert.equal((await state()).phase,'charge');
  await press('cancel',13,130,600,root);
  assert.equal((await state()).phase,'ready');
  await shot('split');
  assert.deepEqual(errors,[]);
  console.log('✓ 同機雙人同時按住，分開取消不誤跳');
}finally{await browser.close();srv.close()}

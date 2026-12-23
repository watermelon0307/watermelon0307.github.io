// Exercise the rooms through their own WebGL entry points. A working 2D
// fallback alone must not satisfy the test for the optimized 3D rendering.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

async function inspect(name, missing=false) {
  const viewport=name==='Atlas'?{width:1280,height:800}:{width:390,height:844};
  const {page,browser,base,srv}=await localBrowser(viewport,
    ['--use-gl=swiftshader','--enable-unsafe-swiftshader']);
  try {
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    // Standalone Persona has no account. Supply only a local character so
    // the real editor and bottle, rather than the empty state, are exercised.
    if(name==='Persona')await page.route('**/os/persona.js*',async r=>{
      const response=await r.fetch();
      const body=`const appApi=window.WOS.api;
        window.WOS.api=(p,...rest)=>p==='/api/characters'
          ? Promise.resolve([{id:'room_fixture',kind:'custom',name:'測試',data:{}}])
          : appApi(p,...rest);
`+await response.text();
      await r.fulfill({response,body});
    });
    let light=0,workers=0;
    page.on('worker',w=>{if(w.url().endsWith('/w3d-light.js'))workers++;});
    await page.route('**/w3d-perfume.bin',r=>{
      ++light;
      return missing ? r.fulfill({status:503,body:''}) : r.continue();
    });
    await page.addInitScript(name=>{
      localStorage.setItem('warmth.lang',name==='Persona'?'zh-Hans':'zh-Hant');
      localStorage.setItem('warmth.ui.tone',name==='Atlas'?'graphite':name==='Manor'?'night':'mint');
      window.peak=0;
      new PerformanceObserver(list=>{
        for (const e of list.getEntries()) window.peak=Math.max(peak,e.duration);
      }).observe({type:'longtask',buffered:true});
      const proto=WebGL2RenderingContext.prototype,bind=proto.bindFramebuffer;
      proto.bindFramebuffer=function(target,buffer) {
        const ret=bind.call(this,target,buffer);
        if(target!==this.READ_FRAMEBUFFER)this.drawingToTexture=!!buffer;
        return ret;
      };
      for(const method of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
        const original=proto[method];
        proto[method]=function(...args) {
          const ret=original.apply(this,args);
          const c=this.canvas;
          if(c.isConnected && !this.drawingToTexture && !this.isContextLost())
            c.draws=(c.draws||0)+1;
          return ret;
        };
      }
    },name);
    // 人格調配在角色的聊天裡打開，是誰由網址決定
    await page.goto(base+'/os/'+name+'.html'+(name==='Persona'?'#c=room_fixture':''),{waitUntil:'domcontentloaded'});
    const selector=name==='Atlas'?'.frame:not([inert]) canvas.room-view':name==='Persona'?'[data-3d].is3d canvas.ps-3d':'#manor.three canvas';
    async function drawn(){
      await page.waitForFunction(sel=>{
        const c=document.querySelector(sel);
        return c?.draws>0 && c.width>2 && c.height>2 && c.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) && c.getBoundingClientRect().width>0;
      },selector,{timeout:90000});
    }
    await drawn();
    const stats=await page.evaluate(sel=>({ready:Math.round(performance.now()),peak:window.peak,
      draws:document.querySelector(sel).draws}),selector);
    console.log(name,JSON.stringify({...stats,missing,light,workers}));
    if(stats.peak>4000)console.warn('::warning::'+name+' 首幀前長任務 '+stats.peak+' ms');
    if(name==='Persona'){
      assert.ok(await page.evaluate(()=>window.PS3D.ok));
      assert.equal(workers,Number(missing));
      assert.equal(light,1);
      await page.locator('[role=tab][data-k=cab]').click({timeout:30000});
      await page.waitForFunction(sel=>!document.querySelector(sel),selector);
      await page.locator('[role=tab][data-k=mix]').click();
      await drawn();
      assert.equal(light,1);
    } else if(name==='Manor') {
      await page.locator('#light').click();
      await page.mouse.move(302,217);
      await page.mouse.down();
      await page.mouse.move(98,219,{steps:3});
      await page.mouse.up();
      await page.waitForFunction(()=>document.querySelectorAll('#views button')[2].getAttribute('aria-pressed')==='true');
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close();srv.close(); }
}
await inspect('Atlas');
await inspect('Manor');
await inspect('Persona');
await inspect('Persona',true);

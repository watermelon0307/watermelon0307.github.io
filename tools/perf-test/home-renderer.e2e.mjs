// Real local worker, renderer and canvases. Hold selected bitmap deliveries
// to exercise backpressure, replacement and deactivation on a slow device.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const scenario = process.env.BOTTLE_RENDER || 'worker';
assert.ok(['worker','blocked','missing','timeout','lost'].includes(scenario));
const workerFile = 'os/weather-bottle/wb-tile-worker.js';
const requests = [];
let unblock;
const stalled = new Promise(resolve => { unblock = resolve; });
const {browser,page,base,srv} = await localBrowser({width:390,height:844},[],{
  mobileTouch:true,
  async serve(req,res,path){
    requests.push(path);
    if (path==='render-tile.html') {
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(
        '<!doctype html><meta name="viewport" content="width=device-width"><style>section{width:110px;height:140px;position:relative}</style>'+
        '<button onclick="this.dataset.pressed=1">搜尋</button><section></section><section></section><section></section>');
      return true;
    }
    if (path===workerFile && scenario==='blocked') { res.writeHead(503).end(); return true; }
    if (path===workerFile && scenario==='timeout') await stalled;
    return false;
  }
});
const errors=[], external=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',req=>{ if (!req.url().startsWith(base+'/')) external.push(new URL(req.url()).origin); });
const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:45000,polling:80});

async function start(){
  if (scenario==='timeout') await page.clock.install();
  await page.goto(base+'/render-tile.html');
  await page.evaluate(mode=>{
    Object.defineProperty(navigator,'onLine',{value:false});
    localStorage.setItem('yowen_session',JSON.stringify({id:'PRIVATE-ACCOUNT'}));
    window.currentProfile=true;
    window.WOS={isCurrentProfile:()=>currentProfile};
    window.traces={sent:[],closed:0,created:0,stopped:0,shown:0,held:[],hold:mode==='worker'};
    const orig=CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage=function(...args){
      if(this.canvas.classList?.contains('wb-canvas') && args[0] instanceof ImageBitmap) ++traces.shown;
      return orig.apply(this,args);
    };
    if(mode==='missing') window.Worker=undefined;
    else {
      window.Worker=class extends Worker{
        constructor(...args){
          super(...args);
          ++traces.created;
          window.dispatchLoss=()=>this.dispatchEvent(new MessageEvent('messageerror'));
          this.addEventListener('message',event=>{
            const {data}=event;
            if(data.type!=='paint')return;
            if(traces.hold){
              event.stopImmediatePropagation();
              traces.held.push(()=>this.dispatchEvent(new MessageEvent('message',{data})));
            }else setTimeout(()=>{if(data.bitmap.width===0)++traces.closed;},0);
          });
        }
        postMessage(data,...other){
          traces.sent.push(structuredClone(data));
          return super.postMessage(data,...other);
        }
        terminate(){ ++traces.stopped; super.terminate(); }
      };
    }
    window.release=()=>{ traces.hold=false; for(const send of traces.held.splice(0))send(); };
    window.mount=(i,extra={})=>WeatherBottle.mount(document.querySelectorAll('section')[i],{
      homeTile:true, maxTier:'eco', reduced:true, city:{name:'PRIVATE-CITY',lat:24.13,lon:122.57},
      skin:'PRIVATE-SKIN', biome:'PRIVATE-BIOME', residents:['bear','PRIVATE-PET'],
      callback:()=>{}, account:'PRIVATE-ACCOUNT', message:'PRIVATE-CHAT', ...extra
    });
    window.drawn=h=>{
      const c=h.canvas,bytes=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let count=0;
      for(let i=3;i<bytes.length;i+=4) if(bytes[i]>20) ++count;
      return count>c.width*c.height*.02;
    };
  },scenario);
  await page.addScriptTag({url:base+'/os/weather-bottle/wb.js'});
  await page.evaluate(async()=>{ window.a=await mount(0); });
}

async function worker(){
  const active=await page.evaluate(()=>a.stats().renderer);
  if (active!=='worker' && browser.browserType().name()==='webkit') {
    await fallback();
    return;
  }
  assert.equal(active,'worker');
  await page.evaluate(async()=>{window.b=await mount(1,{skin:'wish',residents:['house']});});
  await wait(()=>traces.held.length>=2 || a.stats().renderer==='page');
  if (await page.evaluate(()=>a.stats().renderer==='page') && browser.browserType().name()==='webkit'){
    await fallback();
    return;
  }
  assert.equal(requests.filter(p=>p===workerFile).length,1);
  assert.deepEqual(await page.evaluate(()=>{
    let blocked=false;
    try { a.snapshot(); }catch { blocked=true; }
    return [a.stats().mode,b.stats().mode,traces.created,traces.shown,blocked,!!window.WB3D];
  }),['','',1,0,true,false]);
  await page.getByRole('button',{name:'搜尋'}).click();
  assert.equal(await page.locator('button').getAttribute('data-pressed'),'1');

  // The held frames no longer match. Only the final settings should be painted.
  assert.equal(await page.evaluate(()=>{
    for (let i=0;i<40;i++) a.update({dark:!!(i%2),skin:i%2?'bear':'classic'});
    a.preview('rain',60000);
    const box=a.canvas.parentNode; box.style.width='156px';
    a.update({residents:['house','bear'],biome:'forest'});
    b.pause();
    return traces.sent.length;
  }),2);
  await page.evaluate(()=>release());
  await wait(()=>a.stats().mode==='3d' && traces.closed>=3);
  assert.deepEqual(await page.evaluate(()=>[drawn(a),a.canvas.width,b.stats().mode,traces.shown,a.stats().frames,
    a.snapshot(68).startsWith('data:image/'),a.info().preview]),[true,234,'',1,0,true,'rain']);
  await page.evaluate(()=>b.resume());
  await wait(()=>b.stats().mode==='3d');
  assert.ok(await page.evaluate(()=>drawn(b)));
  const sent=await page.evaluate(()=>traces.sent);
  assert.equal(new Set(sent.map(row=>row.id)).size,2);
  assert.ok(!JSON.stringify(sent).match(/PRIVATE|24\.13\b|122\.57\b|account|city|message|callback|locKey|lat|lon|cookie/i));
  for(const row of sent){
    assert.deepEqual(Object.keys(row).sort(),['height','id','look','options','seq','state','type','width']);
    assert.deepEqual(Object.keys(row.options).sort(),['biome','dark','residents','skin']);
    assert.ok(Object.values(row.look).every(v=>Array.isArray(v)?v.length===3 && v.every(Number.isFinite):Number.isFinite(v)));
    assert.equal(row.state.mask,null);
  }
  const last=sent.filter(row=>row.options.skin==='bear').at(-1);
  assert.equal(last.options.biome,'forest');
  assert.equal(last.options.dark,true);
  assert.ok(last.look.rain>0);

  // Keep the previous pixels until a valid result is ready. A late frame
  // must never draw over a covered Home or a different active profile.
  const painted=await page.evaluate(()=>{
    traces.hold=true;
    a.preview('night',60000);
    return traces.shown;
  });
  await wait(()=>traces.held.length);
  const prior=await page.evaluate(()=>{
    dispatchEvent(new Event('wos:cover'));
    release();
    a.preview('snow',60000);
    return traces.sent.length;
  });
  await page.waitForTimeout(250);
  assert.deepEqual(await page.evaluate(()=>[traces.shown,traces.sent.length,a.stats().running,b.stats().running]),[painted,prior,false,false]);
  await page.evaluate(()=>dispatchEvent(new Event('wos:uncover')));
  await wait(n=>traces.shown>=n+2,painted);
  await page.evaluate(()=>{b.destroy();});
  assert.deepEqual(await page.evaluate(()=>[traces.sent.at(-1).type,traces.stopped,WeatherBottle.count()]),['drop',0,1]);
  const after=await page.evaluate(()=>{
    traces.hold=true;
    a.preview('clear',60000);
    return traces.shown;
  });
  await wait(()=>traces.held.length);
  await page.evaluate(()=>{currentProfile=false;release();a.preview('fog',60000);});
  assert.equal(await page.evaluate(()=>traces.shown),after);
  await page.evaluate(()=>{currentProfile=true;a.update({skin:'classic'});});
  await wait(n=>traces.shown>n,after);

  // Adding an interactive bottle must still use the original renderer.
  await page.evaluate(async()=>{window.app=await mount(2,{interactive:true});});
  await wait(()=>app.stats().mode==='3d');
  assert.deepEqual(await page.evaluate(()=>[app.stats().renderer,a.stats().renderer,traces.created,drawn(app)]),['page','worker',1,true]);
  assert.deepEqual(await page.evaluate(()=>{
    const test=WB3D.create({skin:'classic',biome:'forest',residents:['bear'],tier:'eco'});
    const own=test.worldOwn;
    test.setWorld('forest',['bear']);
    const reused=own===test.worldOwn;
    test.setWorld('forest',['rabbit']);
    const changed=own!==test.worldOwn;
    test.dispose();
    return [reused,changed];
  }),[true,true]);
  await page.evaluate(()=>{app.destroy();a.destroy();});
  assert.deepEqual(await page.evaluate(()=>[traces.stopped,WeatherBottle.count()]),[1,0]);
  await page.evaluate(async()=>{window.c=await mount(0);});
  await wait(()=>c.stats().mode==='3d');
  await page.evaluate(()=>dispatchEvent(new Event('wos:discard')));
  assert.deepEqual(await page.evaluate(()=>[traces.created,traces.stopped,WeatherBottle.count()]),[2,2,0]);
  console.log('✓ Shared real worker, first frame, one in flight, private fields, resize, late frames, snapshots, interactive isolation and release');
}

async function fallback(){
  if(scenario==='lost'){
    await wait(()=>a.stats().mode==='3d');
    assert.equal(await page.evaluate(()=>a.stats().renderer),'worker');
    await page.evaluate(()=>dispatchLoss());
  }else if(scenario==='timeout'){
    assert.equal(await page.evaluate(()=>a.stats().renderer),'worker');
    await page.clock.fastForward(19000);
    unblock();
  }
  await wait(()=>a.stats().mode==='3d' && a.stats().renderer==='page');
  assert.equal(await page.evaluate(()=>drawn(a)),true);
  const initial=await page.evaluate(()=>traces.created);
  if(scenario!=='worker')assert.equal(initial,scenario==='missing'?0:1);
  await page.evaluate(async()=>{
    if (!window.b) window.b=await mount(1);
    a.update({biome:'forest'});
  });
  await wait(()=>b.stats().mode==='3d');
  assert.deepEqual(await page.evaluate(()=>[traces.created,traces.stopped,drawn(b),b.stats().renderer,!!window.WB3D]),[initial,initial,true,'page',true]);
  await page.evaluate(()=>{a.destroy();b.destroy();});
  console.log('✓',browser.browserType().name(),scenario,'page renderer, one fallback, both tiles visible');
}

try {
  await start();
  if (scenario==='worker') await worker();
  else await fallback();
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
} catch (error) {
  console.error(await page.evaluate(()=>({mode:window.a?.stats(),second:window.b?.stats(),
    created:window.traces?.created,sent:window.traces?.sent.length,
    closed:window.traces?.closed,held:window.traces?.held.length,shown:window.traces?.shown})).catch(()=>null));
  console.error(errors);
  throw error;
} finally {
  unblock();
  await browser.close();
  srv.close();
}

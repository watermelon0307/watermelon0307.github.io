// Exercise a real 3D module and its lite path against a delayed network
// hint. The fixture never supplies a replacement engine or renderer.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{
  serve(req,res,path) {
    if(path!=='stage.html')return;
    res.writeHead(200,{'content-type':'text/html;charset=utf-8'});
    res.end('<!doctype html><main id="mstage" style="height:360px;width:320px"></main>');
    return true;
  }
});
const errors=[],requests=[];
page.on('pageerror',e=>errors.push(e.name));
page.on('request',r=>{
  const path=new URL(r.url()).pathname.split('/').at(-1);
  if(['w3d.js','core.glb','specimens.glb'].includes(path))requests.push(path);
});
try {
  await page.goto(base+'/stage.html');
  await page.evaluate(async()=>{
    const stage=document.querySelector('main');
    const info=window.Probe={waits:[],active:true,checks:0,states:[]};
    window.WOS={
      isCurrentProfile:()=>info.active,
      memoryIntent:{linkDown:()=>new Promise(resolve=>{info.checks++;info.waits.push(resolve)})}
    };
    await import('/os/memory-3d.js');
    info.start=()=>MM3D.mount(stage,'stars',{nodes:[],edges:[]},{});
    info.end=down=>info.waits.shift()(down);
    new MutationObserver(()=>info.states.push(document.documentElement.getAttribute('data-mm3d'))).observe(
      document.documentElement,{attributes:true,attributeFilter:['data-mm3d']});
    info.start();
    info.end(true);
  });
  await page.waitForFunction(()=>!!window.MM3DLite&&MM3D.backend==='lite');
  for (const hint of [null,true]) {
    assert.equal(await page.evaluate(()=>{
      MM3D.unmount();
      Probe.start();
      return document.documentElement.dataset.mm3d;
    }),'lite:network');
    await page.evaluate(hint=>Probe.end(hint),hint);
    await page.waitForFunction(()=>MM3D.backend==='lite'&&Probe.waits.length===0);
  }
  assert.equal(await page.evaluate(()=>Probe.states.every(x=>x==='lite:network')),true);
  // Leaving the view before an online response must not start a download.
  await page.evaluate(()=>{
    MM3D.unmount(); Probe.start(); MM3D.unmount(); Probe.end(false);
  });
  assert.deepEqual(await page.evaluate(()=>[Probe.checks,MM3D.rt,Probe.waits.length]),[4,null,0]);
  await page.evaluate(()=>{
    Probe.start(); Probe.active=false; Probe.end(false);
  });
  assert.equal(await page.evaluate(()=>Probe.checks),5);
  assert.deepEqual(requests,[]);
  console.log('✓ Late connection hints respect the visible view and the active profile');
  // Leave again while the engine itself is pending. Its module can finish,
  // but it must never build the scene or ask for its two large GLB assets.
  let entered,release;
  const pending=new Promise(ok=>{entered=ok});
  const wait=new Promise(ok=>{release=ok});
  await page.route('**/os/w3d.js',async route=>{
    entered(); await wait; await route.continue().catch(()=>{});
  },{times:1});
  let timer;
  try{
    await page.evaluate(()=>{
      MM3D.unmount(); Probe.active=true; Probe.start(); Probe.end(false);
    });
    await Promise.race([pending,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new Error('engine request missing')),12000);
    })]);
    await page.evaluate(()=>MM3D.unmount());
  } finally {clearTimeout(timer);release();}
  await page.waitForFunction(()=>!!window.W3D);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.deepEqual(requests,['w3d.js']);
  assert.deepEqual(await page.evaluate(()=>[MM3D.rt,document.querySelectorAll('#mstage canvas').length]),[null,0]);
  assert.deepEqual(errors,[]);
  console.log('✓ No scene, renderer or model download after closing during import');
} finally {await browser.close();srv.close();}

// A real WebGL canvas; count completed draws without replacing Three.js.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser({width:390,height:810},[],{
  serve(_req,res,path){
    if(path!=='idle.html')return;
    res.writeHead(200,{'content-type':'text/html;charset=utf-8'});
    res.end('<!doctype html><main id="stage" style="width:240px;height:232px"></main>');
    return true;
  }
});
const large=[],errors=[];
page.on('pageerror',e=>errors.push(e.name));
page.on('request',req=>{
  const path=new URL(req.url()).pathname;
  if(/\/(?:w3d\.js|specimens\.glb|core\.glb)$/.test(path))large.push(path);
});
try {
  await page.goto(base+'/idle.html');
  await page.evaluate(async()=>{
    const T=await import('/vendor/three/three.min.js');
    // WebGLRenderer instances install their own render function; observe
    // the GL calls and camera matrices of the production scene instead.
    const gl=window.WebGL2RenderingContext?.prototype;
    const probe=window.probe={calls:0,frames:0};
    const draw=gl?.drawArrays;
    if (gl) gl.drawArrays=function(...args){probe.calls++;return draw.apply(this,args);};
    const update=T.PerspectiveCamera.prototype.updateMatrixWorld;
    T.PerspectiveCamera.prototype.updateMatrixWorld=function(...args){
      probe.frames++;
      probe.distance=this.position.z;
      return update.apply(this,args);
    };
    const el=document.querySelector('#stage');
    window.WarmthFluid={config:{mode:'balanced'},policy:{motion:false,dataSaver:true}};
    await import('/os/memory-3d.js');
    probe.show=()=>MM3D.mount(el,'stars',{nodes:[],edges:[]},{});
    probe.next=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve()));
    probe.visible=async()=>{
      for(let i=0;i<4;i++)await probe.next();
      const start=probe.calls;
      for(let i=0;i<12;i++)await probe.next();
      return probe.calls-start;
    };
    probe.change=motion=>{
      WarmthFluid.policy.motion=motion;
      dispatchEvent(new CustomEvent('wos:fluid'));
    };
    probe.show();
  });
  await page.waitForFunction(()=>document.documentElement.dataset.mm3d==='lite:resources' && window.MM3DLite);
  if(process.env.CHECK_WEBKIT==='1' && !await page.locator('canvas').count()){
    assert.deepEqual(large,[]);
    console.log('✓ Resource policy avoids heavy engine and models on a device without WebGL');
  }else{
    await page.waitForFunction(()=>probe.calls>0);
    const canvas=page.locator('canvas');
    const result=await page.evaluate(async()=>{
      const first=await probe.visible();
      const before=probe.calls, node=document.querySelector('canvas'), z=probe.distance;
      for(let i=0;i<20;i++)node.dispatchEvent(new WheelEvent('wheel',{deltaY:5,cancelable:true}));
      await probe.next();
      const changes=probe.calls-before;
      const zoom=probe.distance;
      const still=await probe.visible();
      MM3D.unmount();
      const empty=!document.querySelector('canvas');
      const paused=await probe.visible();
      probe.show();
      await probe.next(); await probe.next();
      const restored=probe.distance;
      probe.change(true);
      const moving=await probe.visible();
      probe.change(false);
      const stopped=await probe.visible();
      const prior=probe.calls;
      document.querySelector('main').style.width='225px';
      await probe.next();await probe.next();await probe.next();
      const resized=probe.calls>prior;
      MM3D.unmount();
      probe.change(true);
      const disposed=await probe.visible();
      return {first,z,changes,zoom,still,empty,paused,restored,moving,stopped,resized,disposed};
    });
    console.log('Idle draws',JSON.stringify(result));
    assert.equal(result.first,0);
    assert.ok(result.changes>0 && result.changes<=3);
    assert.ok(result.zoom>result.z);
    assert.equal(result.still,0);
    assert.equal(result.empty,true);
    assert.equal(result.paused,0);
    assert.equal(result.restored,result.zoom);
    assert.ok(result.moving>0);
    assert.equal(result.stopped,0);
    assert.equal(result.resized,true);
    assert.equal(result.disposed,0);
    assert.equal(await canvas.count(),0);
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(large,[]);
  await page.evaluate(()=>{
    MM3D.unmount();
    WarmthFluid.policy={motion:true,lowMemory:true};
    probe.show();
  });
  await page.waitForFunction(()=>MM3D.backend==='lite');
  assert.deepEqual(large,[]);
  console.log('✓ No full renderer or model requests under resource limits');
} finally {await browser.close();srv.close();}

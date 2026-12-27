import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
globalThis.window={HopEngine:require('../../os/hop-engine.js')};
const {qualityMonitor,softwareScene}=await import('../../os/hop-scene.js');
delete globalThis.window;

function fixture(){
  const perf=qualityMonitor();
  let t=0,level='high',reduced=false;
  const actions=[];
  function frame(ms,visible=true){
    t+=ms;
    const result=perf.sample(t,visible,level,reduced);
    if(result){
      if(result==='scale-down'){level='low';reduced=true;}
      else if(result==='scale-up')reduced=false;
      else level=result;
      actions.push(result);
    }
  }
  const batch=(n,ms)=>{for(let i=0;i<n;i++)frame(ms);};
  return {frame,batch,actions,reset:perf.reset};
}

test('six very slow presentation frames reduce the drawing buffer, never further than one step',()=>{
  const p=fixture();
  p.batch(6,400);
  assert.deepEqual(p.actions,[]);
  p.frame(400);
  assert.deepEqual(p.actions,['scale-down']);
  p.batch(100,400);
  assert.deepEqual(p.actions,['scale-down']);
  p.batch(239,1000/60);
  assert.equal(p.actions.length,1);
  p.batch(3,1000/60);
  assert.deepEqual(p.actions,['scale-down','scale-up']);
});

test('one hitch, a long suspension, a manual reset or a paused match cannot complete a severe streak',()=>{
  for(const stop of [p=>p.frame(16),p=>p.frame(30000),p=>p.reset(),p=>p.frame(200,false)]){
    const p=fixture();
    p.batch(6,120);stop(p);p.batch(5,120);
    assert.deepEqual(p.actions,[]);
  }
});

test('stable and moderate frame intervals preserve the existing three-window policy',()=>{
  const p=fixture();
  p.batch(900,1000/120);p.batch(600,1000/60);
  assert.deepEqual(p.actions,[]);
  p.batch(100,40);
  assert.deepEqual(p.actions,['mid']);
  p.batch(200,32);
  assert.deepEqual(p.actions,['mid','low']);
});

test('detect local software drawing without a second context, with redacted or disabled extensions',()=>{
  const gl=name=>({getExtension:()=>null,getParameter:()=>name});
  for (const name of ['SwiftShader Device','llvmpipe','Microsoft Basic Render']) assert.equal(softwareScene(gl(name)),true);
  for (const ctx of [gl('WebGL'),null,{getExtension(){throw Error('blocked');}}]) assert.equal(softwareScene(ctx),false);
});
